// Wave 17: real Express (the grader's express 4 through `inject`): async handlers and why Express 4 does not
// catch rejected promises, 4-argument error middleware, and what changes in Express 5.
import { lesson, module_, codeEx, quiz, fillEx, spotEx, matchEx, code } from '../_lib.mjs';

const C = 'express-api/async-express';
const t = (name, body) => ({ name, code: body });
const has = (name) => `assert.equal(typeof mod.${name}, 'function', 'export a function named ${name}');\n`;
// A request that never answers would use up the whole run budget; fail it after 1 s with a clear message.
const SEND = `process.on('unhandledRejection', () => {});
const send = (app, req) => Promise.race([
  inject(app, req),
  new Promise((_, reject) => setTimeout(() => reject(new Error('the request never got a response (a rejected promise never reached the error middleware?)')), 1000)),
]);
`;

// ---------------------------------------------------------------- Lesson 1: async handlers in Express 4
const asyncHandlers = lesson('async-route-handlers', 'Async Handlers in Real Express', `
## The promise Express 4 ignores

Until now this course simulated \`req\` and \`res\`. From here on the exercises use the **real \`express\` package** (version 4, as most production apps still run it), driven in-process by the grader's \`inject\` helper, with no network.

Express 4 was designed before \`async\` functions. It calls your handler and looks only at what happens **synchronously**: a \`throw\` is caught and sent to the error middleware. The **promise** an \`async\` handler returns is thrown away. If it rejects, nothing catches it:

~~~js
app.get('/notes/:id', async (req, res) => {
  const note = await db.find(req.params.id);   // 1. db.find rejects
  res.json({ data: note });                     // 2. never runs
});
~~~

Line 1 rejects, so line 2 never runs and no response is sent. Express never hears about the error, Node logs an **unhandled rejection** (recent Node versions exit the process on one by default), and the client waits until it times out.

### The fix: route the rejection to \`next\`

~~~js
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve()
    .then(() => fn(req, res, next))  // 1. also catches a synchronous throw
    .catch(next);                     // 2. rejection -> next(err) -> error middleware
};

app.get('/notes/:id', asyncHandler(async (req, res) => {
  const note = await db.find(req.params.id);
  if (!note) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'note not found' } });
  res.json({ data: note });
}));
~~~

Line 1 runs the handler inside a promise chain, so a synchronous throw becomes a rejection too. Line 2 hands any rejection to \`next(err)\`, which skips the remaining normal middleware and runs the error middleware (next lesson). Packages such as \`express-async-handler\` do the same thing. Writing \`try { ... } catch (err) { next(err); }\` in each handler also works; the wrapper just makes it impossible to forget.

Express 5 forwards rejections itself (lesson 3), but the wrapper is harmless there, which makes it a safe habit while you migrate.

### Common mistakes

- An \`async\` handler with no wrapper and no \`try/catch\` in Express 4: errors hang the request.
- \`.then(...)\` with no rejection handler: the same hang, written without \`async\`.
- Catching the error and only logging it: the client still gets no response.
- Forgetting \`await\`: the handler responds before the write finished, and the write's error is lost.
`, [
  quiz({
    slug: 'quiz-express4-rejection',
    prompt: 'In Express 4, `app.get(\'/notes/:id\', async (req, res) => { const note = await db.find(req.params.id); res.json(note); })` runs and `db.find` rejects. What does the client see?',
    options: [
      'Nothing: the request hangs, and Node reports an unhandled rejection',
      'A 500 from the default error handler, as with a synchronous throw',
      'A 404, because the handler finished without calling res.json',
      'A 200 with an empty body, since the async function did return',
    ],
    answer: 0,
    explanation: 'Express 4 only catches errors thrown synchronously while it calls your function. An `async` function never throws synchronously: it returns a promise, and Express 4 ignores that promise. The rejection goes unhandled (Node logs it, and by default exits on it), and no response is ever written.',
    skills: ['async-control-flow'],
  }),
  quiz({
    slug: 'quiz-sync-vs-async-throw',
    prompt: 'Two Express 4 handlers both do `throw new Error(\'boom\')` as their first line. One is a plain function, the other is `async`. What is the difference?',
    options: [
      'The plain one reaches the error middleware; the async one does not',
      'Both reach the error middleware, because Express wraps every handler',
      'Neither reaches it; a thrown error always crashes the Node process',
      'The async one reaches it first, because promises run before plain code',
    ],
    answer: 0,
    explanation: 'Express 4 calls the plain handler inside a `try/catch`, so its throw becomes `next(err)`. Inside an `async` function the same `throw` becomes a rejected promise, returned to an Express that does not look at it. Same line of code, different outcome, which is why the async wrapper exists.',
    skills: ['error-handling'],
  }),
  codeEx({
    slug: 'async-wrap-real',
    title: 'Wrap async handlers (real Express 4)',
    difficulty: 2,
    prompt:
      'Export `asyncHandler(fn)` and `makeApp(db)`, using the real `express`.\n\n' +
      '- `asyncHandler(fn)` returns a middleware `(req, res, next)` that runs `fn(req, res, next)` and sends a rejection, or a synchronous throw, to `next(err)`.\n' +
      '- `makeApp(db)`: `GET /notes/:id` is an `async` handler wrapped with `asyncHandler`. It awaits `db.find(id)` and answers `200 { data: note }`, or `404 { error: { code: \'NOT_FOUND\', message: \'note <id> not found\' } }` when it resolves to `undefined`.\n' +
      "- After the route, register an error middleware `(err, req, res, next)` that answers `500 { error: { code: 'INTERNAL', message: 'internal server error' } }`.",
    starter: "import express from 'express';\n\nexport function asyncHandler(fn) {\n  // your code here\n}\n\nexport function makeApp(db) {\n  const app = express();\n  // route, then error middleware\n  return app;\n}\n",
    solution: code`
      import express from 'express';

      export function asyncHandler(fn) {
        return (req, res, next) => {
          Promise.resolve()
            .then(() => fn(req, res, next))
            .catch(next);
        };
      }

      export function makeApp(db) {
        const app = express();
        app.get('/notes/:id', asyncHandler(async (req, res) => {
          const note = await db.find(req.params.id);
          if (note === undefined) {
            return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'note ' + req.params.id + ' not found' } });
          }
          res.json({ data: note });
        }));
        app.use((err, req, res, next) => {
          res.status(500).json({ error: { code: 'INTERNAL', message: 'internal server error' } });
        });
        return app;
      }
    `,
    tests: [
      t('found and missing notes', has('makeApp') + SEND + "const db = { find: async (id) => (id === '1' ? { id: '1', text: 'hi' } : undefined) };\nconst app = mod.makeApp(db);\nconst a = await send(app, { method: 'GET', url: '/notes/1' });\nassert.equal(a.status, 200);\nassert.deepStrictEqual(a.json, { data: { id: '1', text: 'hi' } });\nconst b = await send(app, { method: 'GET', url: '/notes/9' });\nassert.equal(b.status, 404);\nassert.deepStrictEqual(b.json, { error: { code: 'NOT_FOUND', message: 'note 9 not found' } });"),
      t('a rejected lookup becomes a JSON 500 instead of a hang', SEND + "const db = { find: async () => { throw new Error('connection refused'); } };\nconst r = await send(mod.makeApp(db), { method: 'GET', url: '/notes/1' });\nassert.equal(r.status, 500);\nassert.deepStrictEqual(r.json, { error: { code: 'INTERNAL', message: 'internal server error' } });\nassert.ok(!r.body.includes('connection refused'), 'do not leak the error message');"),
      t('asyncHandler forwards rejections and synchronous throws to next', has('asyncHandler') + "process.on('unhandledRejection', () => {});\nconst got = [];\nconst next = (e) => got.push(e && e.message);\nconst a = new Error('async');\nconst b = new Error('sync');\nmod.asyncHandler(async () => { throw a; })({}, {}, next);\nmod.asyncHandler(() => { throw b; })({}, {}, next);\nawait new Promise((r) => setTimeout(r, 20));\nassert.deepStrictEqual(got.sort(), ['async', 'sync']);"),
      t('a handler that succeeds never calls next', "let calls = 0;\nmod.asyncHandler(async (req, res) => { res.done = true; })({}, {}, () => { calls++; });\nawait new Promise((r) => setTimeout(r, 20));\nassert.equal(calls, 0, 'next must not be called when the handler resolves');"),
    ],
    hints: [
      'The wrapper returns a new middleware that calls fn and attaches .catch(next) to whatever promise comes out.',
      'Promise.resolve().then(() => fn(req, res, next)).catch(next) catches both a rejection and a synchronous throw, because the throw happens inside .then.',
      "Register app.use((err, req, res, next) => ...) after app.get, with all four parameters, or Express will not treat it as an error handler.",
    ],
    explanation: 'Running `fn` inside `.then` turns a synchronous throw into a rejection too, so one `.catch(next)` covers both. `next(err)` is the only door into the error middleware in Express 4, and the wrapper guarantees every async handler uses it. Passing `next` itself to `.catch` (not `() => next()`) matters: `next()` with no argument would continue to the next route instead of the error middleware.',
    reviewOf: `${C}/async-route-handlers/async-notes-api`,
    skills: ['async-control-flow', 'error-handling'],
  }),
  fillEx({
    slug: 'fill-async-try',
    title: 'Route the error by hand',
    difficulty: 1,
    prompt: 'Without a wrapper, an Express 4 async handler must catch its own errors and hand them to the error middleware. Fill in the two blanks.',
    template: "app.post('/notes', async (req, res, next) => {\n  try {\n    const note = ___ db.create(req.body);\n    res.status(201).json({ data: note });\n  } catch (err) {\n    ___(err);\n  }\n});",
    blanks: [['await'], ['next', 'return next']],
    hints: ['Without the first keyword, the try block finishes before the database answers.'],
    explanation: '`await` makes the rejection surface inside the `try`, where `catch` can see it; without it the promise rejects later, outside the block. `next(err)` then skips to the error middleware. Calling `res.status(500)` in the catch also responds, but every handler would then invent its own error shape.',
    skills: ['async-control-flow'],
  }),
  spotEx({
    slug: 'spot-then-no-catch',
    title: 'Spot the bug: the promise chain with no exit',
    difficulty: 2,
    prompt: 'When the database is down, `GET /users/:id` never answers, and the logs show `UnhandledPromiseRejection`. Which line causes it?',
    code: code`
      app.get('/users/:id', (req, res, next) => {
        db.findUser(req.params.id)
          .then((user) => res.json({ data: user }));
      });

      app.use((err, req, res, next) => {
        res.status(500).json({ error: { code: 'INTERNAL', message: 'internal server error' } });
      });
    `,
    bugLines: [3],
    hints: ['Where does a rejection of db.findUser go?'],
    explanation: 'Line 3 handles only success. A rejection has nowhere to go, so the request hangs and Node reports an unhandled rejection, even though an error middleware is ready on line 6. Pass `next` as the rejection handler: `.then((user) => res.json({ data: user }), next)` (or add `.catch(next)`).',
    skills: ['async-control-flow'],
  }),
  codeEx({
    slug: 'deadline-route',
    title: 'A deadline for a slow dependency',
    difficulty: 2,
    prompt:
      'Using the real `express`, export `makeApp(reports, ms)`. `GET /report` awaits `reports.build()`, but never longer than `ms` milliseconds:\n\n' +
      '- it resolves in time: `200 { data: <result> }`;\n' +
      "- it takes longer: `504 { error: { code: 'TIMEOUT', message: 'report took too long' } }`;\n" +
      "- it rejects: the error goes to `next(err)`, and an error middleware answers `500 { error: { code: 'INTERNAL', message: 'internal server error' } }`.\n\n" +
      'Clear the timer when the build wins, so a finished request leaves nothing pending.',
    starter: "import express from 'express';\n\nexport function makeApp(reports, ms) {\n  const app = express();\n  // your code here\n  return app;\n}\n",
    solution: code`
      import express from 'express';

      const TIMEOUT = Symbol('timeout');

      export function makeApp(reports, ms) {
        const app = express();
        app.get('/report', async (req, res, next) => {
          let timer;
          const deadline = new Promise((resolve) => { timer = setTimeout(() => resolve(TIMEOUT), ms); });
          try {
            const result = await Promise.race([reports.build(), deadline]);
            if (result === TIMEOUT) {
              return res.status(504).json({ error: { code: 'TIMEOUT', message: 'report took too long' } });
            }
            res.json({ data: result });
          } catch (err) {
            next(err);
          } finally {
            clearTimeout(timer);
          }
        });
        app.use((err, req, res, next) => {
          res.status(500).json({ error: { code: 'INTERNAL', message: 'internal server error' } });
        });
        return app;
      }
    `,
    tests: [
      t('a fast build answers 200', has('makeApp') + SEND + "const r = await send(mod.makeApp({ build: async () => ({ rows: 3 }) }, 200), { method: 'GET', url: '/report' });\nassert.equal(r.status, 200);\nassert.deepStrictEqual(r.json, { data: { rows: 3 } });"),
      t('a build that never finishes answers 504 at the deadline', SEND + "const started = Date.now();\nconst r = await send(mod.makeApp({ build: () => new Promise(() => {}) }, 60), { method: 'GET', url: '/report' });\nassert.equal(r.status, 504);\nassert.deepStrictEqual(r.json, { error: { code: 'TIMEOUT', message: 'report took too long' } });\nassert.ok(Date.now() - started < 900, 'answer at the deadline, not later');"),
      t('a failed build reaches the error middleware', SEND + "const r = await send(mod.makeApp({ build: async () => { throw new Error('disk full'); } }, 200), { method: 'GET', url: '/report' });\nassert.equal(r.status, 500);\nassert.deepStrictEqual(r.json, { error: { code: 'INTERNAL', message: 'internal server error' } });"),
      t('the timer is cleared when the build wins', "const real = globalThis.clearTimeout;\nconst cleared = [];\nglobalThis.clearTimeout = (id) => { cleared.push(id); return real(id); };\ntry {\n  const r = await inject(mod.makeApp({ build: async () => 1 }, 5000), { method: 'GET', url: '/report' });\n  assert.equal(r.status, 200);\n  assert.ok(cleared.length >= 1, 'call clearTimeout once the race is decided');\n} finally { globalThis.clearTimeout = real; }"),
    ],
    hints: [
      'Race the build against a promise that resolves with a marker value after ms; a marker (a Symbol) cannot be confused with a real result.',
      'Wrap the await in try/catch/finally: the marker means 504, a normal value means 200, the catch calls next(err), and finally clears the timer.',
    ],
    explanation: "`Promise.race` settles with whichever promise settles first, so the handler answers at the deadline even though the build keeps running in the background (a real implementation would also cancel it with an `AbortSignal`). Resolving the deadline with a unique marker, instead of rejecting, keeps a timeout separate from a real failure: one is a 504, the other a 500 through `next(err)`. Clearing the timer in `finally` stops finished requests from holding timers open.",
    skills: ['async-control-flow', 'reliability'],
  }),
  codeEx({
    slug: 'async-notes-api',
    title: 'Challenge: an async notes router with one error path',
    difficulty: 3,
    prompt:
      'Using the real `express`, export `makeApp(store)`. `store.get(id)` and `store.create(text)` are async (they return promises); `get` resolves to a note or `undefined`, `create` resolves to the new note.\n\n' +
      '- `app.use(express.json())`.\n' +
      '- `GET /notes/:id`: `200 { data: note }`. A missing note is reported by **throwing** an error with `status = 404`, `code = \'NOT_FOUND\'` and message `note <id> not found`.\n' +
      "- `POST /notes`: the body must have a non-empty string `text`, otherwise throw an error with `status = 400`, `code = 'VALIDATION'`, message `text is required`. On success: `201 { data: note }`.\n" +
      '- Both handlers are `async`; route every rejection to `next(err)`.\n' +
      '- One error middleware, registered last, answers:\n' +
      "  - an error with a numeric `status` from 400 to 499: that status and `{ error: { code: err.code, message: err.message } }`;\n" +
      "  - a body that is not valid JSON (express.json gives an error with `type === 'entity.parse.failed'` and `status` 400): `400 { error: { code: 'BAD_JSON', message: 'body is not valid JSON' } }`;\n" +
      "  - anything else: `500 { error: { code: 'INTERNAL', message: 'internal server error' } }`, never the original message.",
    starter: "import express from 'express';\n\nexport function makeApp(store) {\n  const app = express();\n  // your code here\n  return app;\n}\n",
    solution: code`
      import express from 'express';

      const wrap = (fn) => (req, res, next) => {
        Promise.resolve().then(() => fn(req, res, next)).catch(next);
      };

      function httpError(status, code, message) {
        const err = new Error(message);
        err.status = status;
        err.code = code;
        return err;
      }

      export function makeApp(store) {
        const app = express();
        app.use(express.json());
        app.get('/notes/:id', wrap(async (req, res) => {
          const note = await store.get(req.params.id);
          if (note === undefined) throw httpError(404, 'NOT_FOUND', 'note ' + req.params.id + ' not found');
          res.json({ data: note });
        }));
        app.post('/notes', wrap(async (req, res) => {
          const text = req.body?.text;
          if (typeof text !== 'string' || text.trim() === '') throw httpError(400, 'VALIDATION', 'text is required');
          const note = await store.create(text);
          res.status(201).json({ data: note });
        }));
        app.use((err, req, res, next) => {
          if (err.type === 'entity.parse.failed') {
            return res.status(400).json({ error: { code: 'BAD_JSON', message: 'body is not valid JSON' } });
          }
          if (Number.isInteger(err.status) && err.status >= 400 && err.status <= 499) {
            return res.status(err.status).json({ error: { code: err.code, message: err.message } });
          }
          res.status(500).json({ error: { code: 'INTERNAL', message: 'internal server error' } });
        });
        return app;
      }
    `,
    tests: [
      t('create then read a note', has('makeApp') + SEND + "const notes = new Map();\nconst store = { get: async (id) => notes.get(id), create: async (text) => { const n = { id: String(notes.size + 1), text }; notes.set(n.id, n); return n; } };\nconst app = mod.makeApp(store);\nconst c = await send(app, { method: 'POST', url: '/notes', body: { text: 'buy milk' } });\nassert.equal(c.status, 201);\nassert.deepStrictEqual(c.json, { data: { id: '1', text: 'buy milk' } });\nconst g = await send(app, { method: 'GET', url: '/notes/1' });\nassert.equal(g.status, 200);\nassert.deepStrictEqual(g.json, { data: { id: '1', text: 'buy milk' } });"),
      t('a missing note is a 404 from the error middleware', SEND + "const app = mod.makeApp({ get: async () => undefined, create: async () => ({}) });\nconst r = await send(app, { method: 'GET', url: '/notes/77' });\nassert.equal(r.status, 404);\nassert.deepStrictEqual(r.json, { error: { code: 'NOT_FOUND', message: 'note 77 not found' } });"),
      t('validation errors are 400 and never reach the store', SEND + "let created = 0;\nconst app = mod.makeApp({ get: async () => undefined, create: async () => { created++; return {}; } });\nfor (const body of [{}, { text: '' }, { text: '   ' }, { text: 42 }]) {\n  const r = await send(app, { method: 'POST', url: '/notes', body });\n  assert.equal(r.status, 400, JSON.stringify(body));\n  assert.deepStrictEqual(r.json, { error: { code: 'VALIDATION', message: 'text is required' } });\n}\nassert.equal(created, 0);"),
      t('a malformed JSON body is a 400 BAD_JSON', SEND + "const app = mod.makeApp({ get: async () => undefined, create: async () => ({}) });\nconst r = await send(app, { method: 'POST', url: '/notes', headers: { 'content-type': 'application/json' }, body: '{\"text\": ' });\nassert.equal(r.status, 400);\nassert.deepStrictEqual(r.json, { error: { code: 'BAD_JSON', message: 'body is not valid JSON' } });"),
      t('a failing store is a 500 that leaks nothing', SEND + "const app = mod.makeApp({ get: async () => { throw new Error('ECONNRESET at 10.0.0.5:5432'); }, create: async () => { const e = new Error('disk quota'); e.status = 507; throw e; } });\nconst g = await send(app, { method: 'GET', url: '/notes/1' });\nassert.equal(g.status, 500);\nassert.deepStrictEqual(g.json, { error: { code: 'INTERNAL', message: 'internal server error' } });\nconst c = await send(app, { method: 'POST', url: '/notes', body: { text: 'x' } });\nassert.equal(c.status, 500, 'a status outside 400-499 is still a 500');\nassert.ok(!c.body.includes('disk quota'));"),
    ],
    hints: [
      'Give the handlers one shared wrapper that sends rejections to next, and throw errors that carry status and code instead of responding from the handler.',
      "In the error middleware, check err.type === 'entity.parse.failed' first, then a numeric status between 400 and 499, and fall back to the generic 500.",
      'A JSON body that fails to parse never reaches your route: express.json calls next(err) itself, so only the error middleware can shape that response.',
    ],
    explanation: 'Throwing errors that carry their HTTP status keeps the handlers short and puts every response shape in one place. The error middleware must still be careful: only 4xx details are safe to show, and anything else (including a store error that happens to carry an unusual status) becomes a generic 500. Malformed JSON is a good test of the design, because the error comes from `express.json()` before your route runs, and a single error middleware handles it like any other client error.',
    skills: ['error-contracts', 'async-control-flow'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2: error-handling middleware
const errorMw = lesson('error-middleware', 'Error-Handling Middleware', `
## Four parameters, registered last

Express tells an error handler from ordinary middleware by **counting its declared parameters**. \`(req, res, next)\` is ordinary. \`(err, req, res, next)\` is an error handler, even if you never use \`next\`. Express checks \`fn.length === 4\`, so all four must be written.

~~~js
app.get('/notes', listNotes);
app.use((req, res) => {                                    // 1. no route matched
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'no route for ' + req.method + ' ' + req.path } });
});
app.use((err, req, res, next) => {                         // 2. four parameters
  if (res.headersSent) return next(err);                   // 3. too late to answer
  log.error(err);
  res.status(500).json({ error: { code: 'INTERNAL', message: 'internal server error' } });
});
~~~

Middleware runs in registration order. Line 1 is an ordinary middleware after every route, so it only runs when nothing answered: that is your JSON 404. Line 2 is skipped during normal processing. When anything calls \`next(err)\` (or a synchronous handler throws), Express skips every remaining ordinary middleware and runs the next error handler. Line 3 covers a failure in the middle of a streamed response: the status line is already sent, so the only safe move is to hand the error to Express's default handler, which closes the connection.

Where the error handler sits matters. Registered **before** the routes, it never sees their errors, because Express only looks **forward** for error handlers. Without one, Express 4 answers with its built-in HTML error page.

### Common mistakes

- Writing \`(err, req, res) => ...\`: three parameters, so Express treats it as ordinary middleware, with \`err\` holding the request.
- Registering the error handler before the routes.
- Calling \`next()\` instead of \`next(err)\` in a catch: the request continues as if nothing failed.
- Sending \`err.message\` or \`err.stack\` for unexpected errors: internal details leak to clients.
`, [
  quiz({
    slug: 'quiz-three-arg-error',
    prompt: 'A team registers `app.use((err, req, res) => res.status(500).json({ error: \'oops\' }))` after its routes. A route calls `next(new Error(\'x\'))`. What happens?',
    options: [
      'Express skips it, since three parameters make it ordinary middleware',
      'It runs and answers 500, because the first parameter is named err',
      'It runs, but Express passes the error in the third parameter instead',
      'Express refuses to start, since error middleware needs a next argument',
    ],
    answer: 0,
    explanation: "Express decides by `fn.length`: only a function declaring four parameters is an error handler. With three, it is ordinary middleware, which Express skips while an error is being passed along, so the error falls through to the default HTML handler. Parameter names mean nothing to Express; the count is everything.",
    skills: ['error-handling'],
  }),
  quiz({
    slug: 'quiz-next-err-skips',
    prompt: 'The stack is: `logger`, `authenticate`, the route, a JSON 404 middleware, and an error handler. `authenticate` calls `next(err)`. Which of them run after it?',
    options: [
      'Only the error handler; ordinary middleware is skipped',
      'The route and the 404 middleware, then the error handler',
      'The 404 middleware only, because no route answered',
      'All of them, each receiving the error as req.error',
    ],
    answer: 0,
    explanation: '`next(err)` switches Express into error mode: it walks forward through the stack, skipping every function with fewer than four parameters, until it reaches an error handler. The route and the 404 middleware are both ordinary, so neither runs.',
    skills: ['error-handling'],
  }),
  codeEx({
    slug: 'error-mw-real',
    title: 'An error handler with a safe contract (real Express)',
    difficulty: 2,
    prompt:
      'Export `errorHandler(log)` returning an Express **error** middleware (it must declare all four parameters):\n\n' +
      '- If `res.headersSent` is true, call `next(err)` and do nothing else.\n' +
      "- If `err.status` is an integer from 400 to 499: respond with that status and `{ error: { code: err.code ?? 'ERROR', message: err.message } }`.\n" +
      "- Otherwise call `log(err)` and respond `500 { error: { code: 'INTERNAL', message: 'internal server error' } }`.\n\n" +
      'The tests mount it after real `express` routes that throw or call `next(err)`.',
    starter: 'export function errorHandler(log) {\n  // return (err, req, res, next) => { ... }\n}\n',
    solution: code`
      export function errorHandler(log) {
        return (err, req, res, next) => {
          if (res.headersSent) return next(err);
          if (Number.isInteger(err?.status) && err.status >= 400 && err.status <= 499) {
            return res.status(err.status).json({ error: { code: err.code ?? 'ERROR', message: err.message } });
          }
          log(err);
          res.status(500).json({ error: { code: 'INTERNAL', message: 'internal server error' } });
        };
      }
    `,
    tests: [
      t('a client error keeps its status, code and message', has('errorHandler') + "const express = (await import('express')).default;\nconst app = express();\napp.get('/x', (req, res, next) => { const e = new Error('title is required'); e.status = 422; e.code = 'VALIDATION'; next(e); });\napp.get('/y', () => { const e = new Error('nope'); e.status = 403; throw e; });\napp.use(mod.errorHandler(() => {}));\nconst a = await inject(app, { method: 'GET', url: '/x' });\nassert.equal(a.status, 422);\nassert.deepStrictEqual(a.json, { error: { code: 'VALIDATION', message: 'title is required' } });\nconst b = await inject(app, { method: 'GET', url: '/y' });\nassert.equal(b.status, 403);\nassert.deepStrictEqual(b.json, { error: { code: 'ERROR', message: 'nope' } });"),
      t('anything else is a logged, generic 500', "const express = (await import('express')).default;\nconst logged = [];\nconst app = express();\napp.get('/boom', () => { throw new Error('secret db password'); });\napp.get('/weird', (req, res, next) => { const e = new Error('upstream'); e.status = 502; next(e); });\napp.use(mod.errorHandler((e) => logged.push(e.message)));\nfor (const url of ['/boom', '/weird']) {\n  const r = await inject(app, { method: 'GET', url });\n  assert.equal(r.status, 500, url);\n  assert.deepStrictEqual(r.json, { error: { code: 'INTERNAL', message: 'internal server error' } });\n}\nassert.deepStrictEqual(logged, ['secret db password', 'upstream']);"),
      t('it is a real error middleware: four declared parameters', "const mw = mod.errorHandler(() => {});\nassert.equal(typeof mw, 'function');\nassert.equal(mw.length, 4, 'declare (err, req, res, next): Express counts the parameters');"),
      t('after headers are sent it delegates to next(err)', "let passed = null;\nconst err = new Error('mid-stream');\nconst res = { headersSent: true, status() { throw new Error('must not set a status'); }, json() { throw new Error('must not write a body'); } };\nmod.errorHandler(() => { throw new Error('must not log here'); })(err, {}, res, (e) => { passed = e; });\nassert.equal(passed, err);"),
    ],
    hints: [
      'Return an arrow function with exactly four parameters: (err, req, res, next). Express identifies error handlers by that count.',
      'Order the checks: headersSent → next(err); integer status 400-499 → echo it; else log and send the generic 500.',
      "Number.isInteger(err.status) && err.status >= 400 && err.status <= 499 keeps a 502 or a string '404' out of the client branch.",
    ],
    explanation: 'The four-parameter signature is not style: it is how Express finds error handlers, so `mw.length` must be 4. Echoing only 4xx errors is the safety rule. Those describe the client\'s mistake, while anything else (including a 502 thrown by a dependency) is the server\'s problem and gets a generic message, with the details in the log. `res.headersSent` covers the rare failure after a response started; Express\'s default handler then closes the connection.',
    skills: ['error-contracts', 'error-handling'],
  }),
  codeEx({
    slug: 'not-found-and-order',
    title: 'A JSON 404 and the right order (real Express)',
    difficulty: 2,
    prompt:
      'Using the real `express`, export `makeApp()` with, in the right order:\n\n' +
      "- `GET /health` → `200 { ok: true }`;\n" +
      "- `GET /crash` → a handler that throws `new Error('kaboom')`;\n" +
      "- a JSON 404 for anything no route answered: `404 { error: { code: 'NOT_FOUND', message: 'no route for <METHOD> <path>' } }` (use `req.method` and `req.path`);\n" +
      "- an error handler: `500 { error: { code: 'INTERNAL', message: 'internal server error' } }`.",
    starter: "import express from 'express';\n\nexport function makeApp() {\n  const app = express();\n  // your code here\n  return app;\n}\n",
    solution: code`
      import express from 'express';

      export function makeApp() {
        const app = express();
        app.get('/health', (req, res) => res.json({ ok: true }));
        app.get('/crash', () => {
          throw new Error('kaboom');
        });
        app.use((req, res) => {
          res.status(404).json({ error: { code: 'NOT_FOUND', message: 'no route for ' + req.method + ' ' + req.path } });
        });
        app.use((err, req, res, next) => {
          res.status(500).json({ error: { code: 'INTERNAL', message: 'internal server error' } });
        });
        return app;
      }
    `,
    tests: [
      t('the health route still answers', has('makeApp') + "const r = await inject(mod.makeApp(), { method: 'GET', url: '/health' });\nassert.equal(r.status, 200);\nassert.deepStrictEqual(r.json, { ok: true });"),
      t('an unknown route is a JSON 404 naming the method and path', "const app = mod.makeApp();\nconst a = await inject(app, { method: 'DELETE', url: '/nope?x=1' });\nassert.equal(a.status, 404);\nassert.deepStrictEqual(a.json, { error: { code: 'NOT_FOUND', message: 'no route for DELETE /nope' } });\nconst b = await inject(app, { method: 'POST', url: '/health' });\nassert.equal(b.status, 404, 'POST /health has no route either');\nassert.deepStrictEqual(b.json, { error: { code: 'NOT_FOUND', message: 'no route for POST /health' } });"),
      t('a throwing route reaches the JSON error handler', "const r = await inject(mod.makeApp(), { method: 'GET', url: '/crash' });\nassert.equal(r.status, 500);\nassert.deepStrictEqual(r.json, { error: { code: 'INTERNAL', message: 'internal server error' } });\nassert.ok(!r.body.includes('kaboom'));"),
    ],
    hints: [
      'Express runs middleware in the order you register it, and only looks forward for an error handler.',
      'Routes first, then the 404 middleware with two parameters (req, res), then the error handler with four.',
    ],
    explanation: 'Registration order is the whole design. The 404 middleware is ordinary middleware that only runs when no earlier route answered, so it must come after every route. The error handler must come after the routes too, because a `next(err)` only searches forward. `req.path` leaves out the query string, so `/nope?x=1` is reported as `/nope`.',
    skills: ['error-contracts'],
  }),
  fillEx({
    slug: 'fill-error-mw',
    title: 'How Express finds the error handler',
    difficulty: 1,
    mode: 'text',
    prompt: 'Complete the rules Express 4 follows for error-handling middleware.',
    template: 'Express treats a middleware as an error handler when it declares exactly ___ parameters. It must be registered ___ the routes whose errors it should handle. Inside an async handler in Express 4, a rejection only reaches it when the code calls ___ with the error.',
    blanks: [['4', 'four'], ['after'], ['next', 'next()', 'next(err)']],
    hints: ['Express counts the parameters of the function you register.'],
    explanation: 'Four declared parameters mark an error handler; Express searches forward from the failure point, so it must come after the routes; and in Express 4 the only way an async error gets there is an explicit `next(err)` (or a wrapper that calls it).',
    skills: ['error-handling'],
  }),
  spotEx({
    slug: 'spot-three-arg-handler',
    title: 'Spot the bug: the error handler Express never calls',
    difficulty: 2,
    prompt: 'Errors from every route come back as Express\'s HTML error page instead of the JSON shape below, and unknown routes crash with `TypeError: req.status is not a function`. Which line causes both?',
    code: code`
      const app = express();
      app.use(express.json());
      app.use('/notes', notesRouter);

      app.use((err, req, res) => {
        log.error(err);
        res.status(500).json({ error: { code: 'INTERNAL', message: 'internal server error' } });
      });
    `,
    bugLines: [5],
    hints: ['How does Express decide that a function is an error handler?'],
    explanation: "Line 5 declares three parameters, so Express treats it as ordinary middleware. Errors skip it (they fall through to the default HTML handler), and a request that no route answered runs it with the request in `err`, the response in `req` and `next` in `res`, hence `req.status is not a function`. Declare `(err, req, res, next)`.",
    skills: ['error-handling'],
  }),
  quiz({
    slug: 'quiz-headers-sent',
    difficulty: 2,
    prompt: 'Why does a careful error handler start with `if (res.headersSent) return next(err);`?',
    options: [
      'The status line is already sent, so only Express can close it safely',
      'It stops the error from being logged twice by two error handlers',
      'Headers are sent last, so this check makes sure a 500 is possible',
      'Express calls error handlers twice, and this skips the second call',
    ],
    answer: 0,
    explanation: 'If a response failed half-way (say, while streaming a large file), the status and headers are already on the wire. Setting a status now would throw `ERR_HTTP_HEADERS_SENT`. Passing the error on lets Express\'s default handler destroy the connection, which is the only honest signal left to the client.',
    skills: ['error-handling'],
  }),
]);

// ---------------------------------------------------------------- Lesson 3: Express 4 vs 5
const v5 = lesson('express-4-vs-5', 'Express 4 vs Express 5', `
## What changes when you upgrade

Express 5 (version 5.0 shipped in 2024) keeps the same API shape, and the exercises here run on Express 4. These are the differences that change how code behaves:

| | Express 4 | Express 5 |
|---|---|---|
| rejected promise from a handler or middleware | ignored: the request hangs | sent to \`next(err)\` automatically |
| wildcard route | \`'/files/*'\` | must be named: \`'/files/*splat'\` |
| optional parameter | \`'/users/:id?'\` | braces: \`'/users{/:id}'\` |
| \`req.query\` | a plain, writable property | a getter: it cannot be reassigned |
| \`req.body\` without a body parser | \`undefined\` | \`undefined\` (and \`express.json\` leaves it \`undefined\` when there is no body) |
| removed | \`res.send(404)\`, \`res.json(obj, 201)\`, \`req.param('id')\`, \`app.del\` | \`res.sendStatus(404)\`, \`res.status(201).json(obj)\`, \`req.params.id\`, \`app.delete\` |

### Worked example: a route that works on both

~~~js
router.post('/', asyncHandler(async (req, res) => {   // 1. harmless on 5, required on 4
  const { title } = req.body ?? {};                    // 2. no body: undefined on 5
  if (typeof title !== 'string') throw badRequest('title is required');
  res.status(201).json({ data: await store.create(title) }); // 3. status() then json()
}));
~~~

Line 1 keeps the wrapper: on Express 5 it is redundant but harmless, so the same code runs during a migration. Line 2 guards \`req.body\`, which is \`undefined\` when no parser ran. Line 3 uses the chained form, because the two-argument \`res.json(obj, status)\` is gone.

Path syntax changed because Express 5 uses a newer \`path-to-regexp\`: regular-expression characters in string paths are no longer allowed, and a bare \`*\` is an error. Search for \`*\`, \`?\` and \`(\` in your route strings before upgrading.

### Common mistakes

- Assuming async errors are handled because "Express handles errors", while still on Express 4.
- Writing normalized values back with \`req.query = ...\`, which throws on Express 5. Put them on \`res.locals\` or a new property.
- Leaving \`'/assets/*'\` or \`':id?'\` routes in place: Express 5 rejects them at startup.
- Reading \`req.body.title\` without a guard.
`, [
  quiz({
    slug: 'quiz-express5-async',
    prompt: 'You upgrade from Express 4 to Express 5. What changes for an `async` route handler whose `await` rejects?',
    options: [
      'Express 5 passes the rejection to next(err), so the error middleware runs',
      'Nothing: Express 5 still ignores the promise, so the request still hangs',
      'Express 5 retries the handler once before it reports the failure as a 500',
      'Express 5 crashes the process, since a rejected handler is a fatal error',
    ],
    answer: 0,
    explanation: 'Express 5 looks at the value a handler or middleware returns; if it is a promise that rejects, Express calls `next(err)` with the reason. That removes the need for an async wrapper, though keeping one is harmless while code must run on both versions.',
    skills: ['async-control-flow'],
  }),
  matchEx({
    slug: 'match-4-vs-5',
    title: 'Translate Express 4 code to Express 5',
    difficulty: 1,
    prompt: 'Match each Express 4 line with the code that does the same on Express 5.',
    pairs: [
      ["`app.get('/files/*', serve)`", "app.get('/files/*splat', serve)"],
      ["`app.get('/users/:id?', list)`", "app.get('/users{/:id}', list)"],
      ['`res.send(404)`', 'res.sendStatus(404)'],
      ['`res.json(note, 201)`', 'res.status(201).json(note)'],
      ["`req.param('id')`", 'req.params.id'],
      ["`app.del('/notes/:id', remove)`", "app.delete('/notes/:id', remove)"],
    ],
    hints: ['Wildcards need a name in Express 5, and optional parts move into braces.'],
    explanation: 'Each Express 4 form was deprecated during the 4.x line and removed in 5. The path changes come from the newer `path-to-regexp`: a wildcard needs a name (it appears in `req.params.splat`), and optional segments use braces. The response helpers lost their overloaded signatures, so status codes always go through `res.status()` or `res.sendStatus()`.',
    skills: ['http-semantics'],
  }),
  quiz({
    slug: 'quiz-v5-query',
    difficulty: 2,
    prompt: "This Express 4 middleware runs fine: `req.query = { ...req.query, page: 1 }`. What happens to it on Express 5?",
    options: [
      'It throws, because req.query is now a getter that cannot be assigned',
      'It works the same, because req.query is still an ordinary property',
      'It silently does nothing, since Express 5 freezes the request object',
      'It works, but Express 5 parses the new value again as a query string',
    ],
    answer: 0,
    explanation: 'In Express 5, `req.query` is defined as a getter on the request, so assigning to it throws a TypeError in strict-mode code (ES modules are always strict). Store normalized values somewhere you own, such as `res.locals.paging`, and read them from there in the handlers.',
    skills: ['http-semantics'],
  }),
  fillEx({
    slug: 'fill-v5-paths',
    title: 'Express 5 route paths',
    difficulty: 2,
    prompt: 'Rewrite two Express 4 routes for Express 5. The file server reads the rest of the path from `req.params.splat`; the list route should match both `/users` and `/users/42`.',
    template: "app.get('/assets/___', serveAsset);\napp.get('/users___', listOrShow);",
    blanks: [['*splat'], ['{/:id}']],
    hints: ['A wildcard must be named, and the handler tells you the name it reads.'],
    explanation: "`*splat` is a named wildcard; its value is the matched rest of the path. `{/:id}` makes the slash and the parameter optional together, so `/users` matches with `req.params.id` undefined. In Express 4 these were written `'/assets/*'` and `'/users/:id?'`.",
    skills: ['http-semantics'],
  }),
  codeEx({
    slug: 'portable-router',
    title: 'A router that runs on Express 4 and 5',
    difficulty: 2,
    prompt:
      'Export `makeRouter(store)` returning an `express.Router()` that behaves the same on Express 4 and 5. `store.create(title)` is async and resolves to the new item.\n\n' +
      "- `POST /` reads `title` from `req.body`, which may be `undefined` (no body, or no body parser installed). A missing or non-string `title` → `400 { error: { code: 'VALIDATION', message: 'title is required' } }`.\n" +
      '- Otherwise `201 { data: <item> }`, using `res.status(201).json(...)`.\n' +
      "- Route a rejection from `store.create` to `next(err)` yourself (Express 4 will not do it).\n\n" +
      'The tests mount the router on a real Express 4 app, with and without `express.json()`, and add an error middleware.',
    starter: "import express from 'express';\n\nexport function makeRouter(store) {\n  const router = express.Router();\n  // your code here\n  return router;\n}\n",
    solution: code`
      import express from 'express';

      export function makeRouter(store) {
        const router = express.Router();
        router.post('/', (req, res, next) => {
          const { title } = req.body ?? {};
          if (typeof title !== 'string') {
            return res.status(400).json({ error: { code: 'VALIDATION', message: 'title is required' } });
          }
          Promise.resolve()
            .then(() => store.create(title))
            .then((item) => res.status(201).json({ data: item }))
            .catch(next);
        });
        return router;
      }
    `,
    tests: [
      t('creates an item with a JSON body', has('makeRouter') + SEND + "const express = (await import('express')).default;\nconst app = express();\napp.use(express.json());\napp.use('/items', mod.makeRouter({ create: async (title) => ({ id: 1, title }) }));\nconst r = await send(app, { method: 'POST', url: '/items', body: { title: 'a' } });\nassert.equal(r.status, 201);\nassert.deepStrictEqual(r.json, { data: { id: 1, title: 'a' } });"),
      t('no body parser and no body: a 400, not a crash', SEND + "const express = (await import('express')).default;\nconst app = express();\napp.use('/items', mod.makeRouter({ create: async () => ({}) }));\napp.use((err, req, res, next) => res.status(500).json({ error: { code: 'INTERNAL' } }));\nconst r = await send(app, { method: 'POST', url: '/items' });\nassert.equal(r.status, 400);\nassert.deepStrictEqual(r.json, { error: { code: 'VALIDATION', message: 'title is required' } });\nconst express2 = express();\nexpress2.use(express.json());\nexpress2.use('/items', mod.makeRouter({ create: async () => ({}) }));\nconst b = await send(express2, { method: 'POST', url: '/items', body: { title: 7 } });\nassert.equal(b.status, 400);"),
      t('a failing store reaches the error middleware on Express 4', SEND + "const express = (await import('express')).default;\nconst app = express();\napp.use(express.json());\napp.use('/items', mod.makeRouter({ create: async () => { throw new Error('db down'); } }));\napp.use((err, req, res, next) => res.status(500).json({ error: { code: 'INTERNAL', message: err.message } }));\nconst r = await send(app, { method: 'POST', url: '/items', body: { title: 'a' } });\nassert.equal(r.status, 500);\nassert.deepStrictEqual(r.json, { error: { code: 'INTERNAL', message: 'db down' } });"),
    ],
    hints: [
      'Guard the body first: const { title } = req.body ?? {}; then validate the type before calling the store.',
      'Chain the store call and end it with .catch(next), or wrap an async handler; either way a rejection must become next(err) on Express 4.',
    ],
    explanation: '`req.body ?? {}` makes destructuring safe whether or not a body parser ran, which matters most on Express 5 where `express.json()` leaves the body `undefined` for an empty request. Forwarding the rejection explicitly is required on Express 4 and redundant (but harmless) on 5, so the same router can ship before and after the upgrade.',
    skills: ['error-handling', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-v5-query-write',
    title: 'Spot the bug: the middleware that broke on upgrade',
    difficulty: 2,
    prompt: 'After the upgrade to Express 5, every list request fails with a `TypeError` saying `query` has only a getter. Which line has to change?',
    code: code`
      export function paging(req, res, next) {
        const page = Math.max(1, Number.parseInt(req.query.page ?? '1', 10) || 1);
        const perPage = Math.min(100, Number.parseInt(req.query.perPage ?? '20', 10) || 20);
        req.query = { ...req.query, page, perPage };
        next();
      }
    `,
    bugLines: [4],
    hints: ['Reading `req.query` still works on Express 5. What about assigning it?'],
    explanation: 'Line 4 assigns `req.query`, which Express 5 defines as a getter, so the assignment throws. Store the normalized values elsewhere, for example `res.locals.paging = { page, perPage }`, and have the list handlers read them from there; that version works on Express 4 too.',
    skills: ['http-semantics'],
  }),
]);

export default module_('async-express', 'Real Express: Async Errors and Express 5', [asyncHandlers, errorMw, v5]);
