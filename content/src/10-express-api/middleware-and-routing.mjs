import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, fillEx, variants, code } from '../_lib.mjs';

const RES =
  'const res = { statusCode: 200, body: undefined, status(c){ this.statusCode = c; return this; }, json(b){ this.body = b; return this; } };';

const CONV =
  '\n\n*(Simulation convention: `req` is a plain object; `res` is the usual recorder — `statusCode` default 200, `body` default undefined, chainable `status(code)` / `json(body)`. A middleware is `(req, res, next)`: it either calls `next()` exactly once to pass control on, or responds via `res` and does NOT call `next`. Middleware here is synchronous; real Express also allows `next()` to be called later, from async code.)*';

// ---------- Lesson: middleware-chain ----------

const middlewareChainLesson = lesson(
  'middleware-chain',
  'The Middleware Chain',
  `
## Functions standing in a row

Everything that should happen to *every* request — logging, auth, body checks, rate limits — would bloat every handler. Express's answer is **middleware**: functions that run *before* the handler, each shaped like

\`\`\`js
function logger(req, res, next) {
  console.log(req.method + ' ' + req.path);
  next();                       // pass control to the next function in line
}
\`\`\`

The third argument, \`next\`, is the baton. A middleware does exactly one of two things:

1. **calls \`next()\`** — "I'm done, continue" (possibly after decorating \`req\`, e.g. attaching \`req.user\`), or
2. **responds** via \`res\` and does **not** call \`next\` — the chain **short-circuits** and the handler never runs. This is how auth rejects a request before any handler sees it.

### Worked example: running a chain by hand

\`\`\`js
function runChain(middlewares, handler) {
  return (req, res) => {
    for (const mw of middlewares) {
      let nextCalled = false;
      mw(req, res, () => { nextCalled = true; });
      if (!nextCalled) return;      // middleware responded → stop
    }
    handler(req, res);              // every middleware passed → handler
  };
}
\`\`\`

Line by line: for each middleware we hand in a tiny \`next\` that just flips a flag. If the flag never flipped, the model assumes the middleware responded instead — stop the loop, send nothing more. Only when EVERY middleware called \`next\` does the handler run. **Order matters**: the array is the execution order, so the logger should sit before auth (or rejected requests go unlogged).

**Where this model stops matching Express.** \`runChain\` only works for **synchronous** middleware. In real Express, \`next\` may be called later: after an \`await\`, a database lookup or a timer. An auth middleware that awaits a session lookup returns before it calls \`next\`, so this loop would wrongly decide "it responded" and stop. Real Express does not check a flag after each middleware returns; calling \`next()\` is what *starts* the next function in the stack, whenever that happens. Every middleware in this course's exercises is synchronous, so the simple loop is enough here.

## Async handlers: where does a rejection go?

Real handlers \`await\` a database. Express sends an error to the **error middleware** (the one with four parameters, \`(err, req, res, next)\`) only when someone calls \`next(err)\` (or, for synchronous code, throws). Express 4 does **not** look at the promise an \`async\` handler returns: if it rejects, nobody calls \`next(err)\`, the client waits until it times out, and Node reports an unhandled rejection (since Node 15 that crashes the process by default). Express 5 forwards rejected promises itself, but code written for Express 4 still needs a wrapper:

\`\`\`js
function asyncHandler(fn) {
  return (req, res, next) => {
    try {
      return Promise.resolve(fn(req, res, next)).catch(next); // 1. rejection -> next(err)
    } catch (err) {
      next(err);                                              // 2. synchronous throw -> next(err)
      return Promise.resolve();
    }
  };
}
\`\`\`

Line 1 turns whatever \`fn\` returns into a promise and routes a rejection to \`next\`. The \`try\` covers a plain function that throws before returning anything. The other half of the rule is inside the handler: \`try/catch\` only catches a rejection you **await** inside it. \`res.status(201)\` after an un-awaited \`store.insert(...)\` reports success for a write that may still fail.

### Common mistakes

- Calling \`next()\` AND responding — downstream code then writes over your response.
- Calling an async function without \`await\` inside \`try\`, then responding as if it had worked.
- Forgetting \`next()\` entirely: in real Express the request hangs forever (no response, client times out).
- Registering middleware after the routes it was supposed to protect.
`,
  [
    quiz({
      slug: 'quiz-mw-signature',
      prompt: 'What distinguishes a middleware from a handler, mechanically?',
      options: [
        'Middleware cannot touch res',
        'The third parameter: middleware gets `next` and decides whether to continue',
        'Middleware must be async',
        'Nothing — the two words are interchangeable names for exactly the same function',
      ],
      answer: 1,
      explanation:
        'Same `req`/`res`, plus the baton: `(req, res, next)`. A middleware is a gatekeeper-or-decorator that usually passes control on; a handler terminates the pipeline by responding. (In Express they are literally the same function type — the handler just never uses its third argument.)',
    }),
    quiz({
      slug: 'quiz-mw-hang',
      prompt: 'A middleware runs its logic and then neither responds nor calls `next()`. In real Express, the client experiences...',
      options: [
        'A 500',
        'A 404',
        'A hang: nothing is sent and nothing more runs, until the client gives up',
        'An automatic 200 with an empty body, sent by Express once the chain ends',
      ],
      answer: 2,
      explanation:
        'Express does not time out requests on its own: with the baton dropped, no later middleware runs and no response is written — the socket just stays open. These bugs are maddening because nothing ERRORS; things merely never finish. Our runChain simulation models it as "chain stops, res untouched".',
    }),
    quiz({
      slug: 'quiz-mw-order',
      prompt: 'Chain A: `[auth, logger]`. Chain B: `[logger, auth]`. A request with a bad token arrives. What differs?',
      options: [
        'Nothing — both reject it',
        'Both send 401, but in chain A the rejected request is never logged',
        'Chain B leaks the token into the logs',
        'Chain A is faster, so it is always preferable whatever the logging needs are',
      ],
      answer: 1,
      explanation:
        'Short-circuiting means everything AFTER the rejecting middleware is skipped — including the logger in chain A. Since failed auth attempts are precisely the traffic you want visibility into, loggers conventionally go first. The array order is a real design decision, reviewed like code.',
    }),
    outputEx({
      slug: 'output-chain-trace',
      code: code`
        const trace = [];
        const mw1 = (req, res, next) => { trace.push('mw1'); next(); };
        const mw2 = (req, res, next) => { trace.push('mw2'); /* no next! */ };
        const mw3 = (req, res, next) => { trace.push('mw3'); next(); };
        const handler = (req, res) => { trace.push('handler'); };
        for (const fn of [mw1, mw2, mw3]) {
          let called = false;
          fn({}, {}, () => { called = true; });
          if (!called) break;
        }
        console.log(trace.join(' -> '));
      `,
      explanation:
        "mw1 passes the baton, mw2 drops it, so the loop breaks before mw3 — the trace reads `mw1 -> mw2`. Neither mw3 nor the handler ever ran (the handler isn't even in the loop here). Seeing the short-circuit as a plain loop-and-break demystifies the whole mechanism.",
    }),
    quiz({
      slug: 'quiz-next-twice',
      prompt: 'A buggy middleware calls `next()` in BOTH branches of an if/else AND falls through to a final unconditional `next()`. In real Express, calling next twice causes...',
      options: [
        'Nothing — extra calls are ignored',
        'The rest of the chain runs again: double work and "headers already sent"',
        'A compile-time error',
        'The request restarts from the first middleware, so every check runs a second time',
      ],
      answer: 1,
      explanation:
        'Each `next()` resumes the pipeline from this middleware\'s successor — twice means everything downstream executes twice, and the second response attempt explodes. The fix is the discipline you have been practicing since the handlers lesson: `return next()` or early-return after responding, so exactly one exit executes.',
    }),
    quiz({
      slug: 'quiz-test-both-sides',
      prompt: 'A complete test for a GATEKEEPER middleware (like requireBody) asserts... (pick the fullest correct set)',
      options: [
        'Only that the reject branch sends the right status code and the error body',
        'Reject: right status and next not called. Pass: next called, res untouched',
        'Only that next is called for good input',
        'That the middleware returns true or false',
      ],
      answer: 1,
      explanation:
        'The middleware contract is respond-XOR-next, so each branch needs BOTH assertions: a middleware that responds 400 and then also calls next passes any status-only test while corrupting the pipeline. Every gatekeeper test in this course asserts the negative space (`called === false`, `res.body === undefined`) for exactly this reason.',
    }),
    codeEx({
      slug: 'make-logger-mw',
      title: 'Logger middleware',
      prompt: `Export \`makeLogger(log)\` — a factory taking an ARRAY. The returned middleware pushes \`'<METHOD> <path>'\` onto that array and calls \`next()\`.${CONV}`,
      difficulty: 2,
      starter: 'export function makeLogger(log) {\n  return (req, res, next) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeLogger(log) {
          return (req, res, next) => {
            log.push(\`\${req.method} \${req.path}\`);
            next();
          };
        }
      `,
      tests: [
        {
          name: 'logs and passes on',
          code: `assert.equal(typeof mod.makeLogger, 'function', 'export makeLogger'); const log = []; const mw = mod.makeLogger(log); ${RES} let called = false; mw({ method: 'GET', path: '/users', headers: {}, body: null }, res, () => { called = true; }); assert.deepStrictEqual(log, ['GET /users']); assert.equal(called, true, 'must call next()'); assert.equal(res.body, undefined, 'must not respond');`,
        },
        {
          name: 'accumulates across requests',
          code: `const log = []; const mw = mod.makeLogger(log); const next = () => {}; mw({ method: 'GET', path: '/a', headers: {}, body: null }, {}, next); mw({ method: 'POST', path: '/b', headers: {}, body: null }, {}, next); assert.deepStrictEqual(log, ['GET /a', 'POST /b']);`,
        },
        { name: 'only observes: no response, next called once', code: `const log = []; let calls = 0; ${RES} mod.makeLogger(log)({ method: 'PUT', path: '/x', headers: {}, body: null }, res, () => { calls++; }); assert.deepStrictEqual(log, ['PUT /x']); assert.equal(calls, 1); assert.equal(res.statusCode, 200); assert.equal(res.body, undefined);` },
      ],
      hints: ["The factory closes over the array; each call of the returned middleware adds one line and passes control on.", 'Push the formatted string, then next() — observe-and-pass, never respond.'],
      explanation:
        'The purest middleware personality: pure observation. It decorates nothing and blocks nothing — push, next, done. Injecting the log array (instead of console.log) is what makes it testable; a real logger injected the same way could write anywhere.',
    }),
    codeEx({
      slug: 'require-body-mw',
      title: 'Gatekeeper middleware',
      prompt: `Export \`requireBody(req, res, next)\` — when \`req.body\` is \`null\` or \`undefined\`, respond \`400\` with \`{ error: { code: 'BAD_REQUEST', message: 'body required' } }\` and do NOT call next. Otherwise call \`next()\` and leave res alone.${CONV}`,
      difficulty: 2,
      starter: 'export function requireBody(req, res, next) {\n  // your code here\n}\n',
      solution: code`
        export function requireBody(req, res, next) {
          if (req.body === null || req.body === undefined) {
            return res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'body required' } });
          }
          next();
        }
      `,
      tests: [
        {
          name: 'blocks a missing body',
          code: `assert.equal(typeof mod.requireBody, 'function', 'export requireBody'); ${RES} let called = false; mod.requireBody({ method: 'POST', path: '/users', headers: {}, body: null }, res, () => { called = true; }); assert.equal(res.statusCode, 400); assert.deepStrictEqual(res.body, { error: { code: 'BAD_REQUEST', message: 'body required' } }); assert.equal(called, false, 'must NOT call next after responding');`,
        },
        {
          name: 'passes a present body',
          code: `${RES} let called = false; mod.requireBody({ method: 'POST', path: '/users', headers: {}, body: { name: 'Ada' } }, res, () => { called = true; }); assert.equal(called, true); assert.equal(res.body, undefined);`,
        },
        {
          name: 'empty object body counts as present',
          code: `${RES} let called = false; mod.requireBody({ method: 'POST', path: '/users', headers: {}, body: {} }, res, () => { called = true; }); assert.equal(called, true);`,
        },
      ],
      hints: ["== null catches both null and undefined; anything else, even {} or '', is a body.", 'Respond-or-next, never both. `return` after the 400 enforces it.'],
      explanation:
        'The gatekeeper personality: one check, two mutually exclusive exits. The tests pin BOTH sides of the contract — the reject path must respond AND withhold next; the pass path must call next AND not respond. Every protective middleware you write will be this shape with a different predicate.',
    }),
    codeEx({
      slug: 'request-id-mw',
      title: 'Decorator middleware',
      prompt: `Export \`makeRequestId(state)\` where \`state\` is \`{ last: 0 }\`. The returned middleware increments \`state.last\`, assigns the new value to \`req.id\`, and calls \`next()\`. Each request gets a unique, increasing id.${CONV}`,
      difficulty: 2,
      starter: 'export function makeRequestId(state) {\n  return (req, res, next) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeRequestId(state) {
          return (req, res, next) => {
            state.last += 1;
            req.id = state.last;
            next();
          };
        }
      `,
      tests: [
        {
          name: 'stamps increasing ids',
          code: `assert.equal(typeof mod.makeRequestId, 'function', 'export makeRequestId'); const state = { last: 0 }; const mw = mod.makeRequestId(state); const next = () => {}; const r1 = { method: 'GET', path: '/a', headers: {}, body: null }; const r2 = { method: 'GET', path: '/b', headers: {}, body: null }; mw(r1, {}, next); mw(r2, {}, next); assert.equal(r1.id, 1); assert.equal(r2.id, 2); assert.equal(state.last, 2);`,
        },
        {
          name: 'continues from existing state',
          code: `const state = { last: 41 }; const mw = mod.makeRequestId(state); const r = { method: 'GET', path: '/x', headers: {}, body: null }; let called = false; mw(r, {}, () => { called = true; }); assert.equal(r.id, 42); assert.equal(called, true);`,
        },
        { name: 'each request object gets its own id and next is called', code: `const state = { last: 0 }; const mw = mod.makeRequestId(state); const a = {}; const b = {}; let calls = 0; ${RES} mw(a, res, () => { calls++; }); mw(b, res, () => { calls++; }); assert.equal(a.id, 1); assert.equal(b.id, 2); assert.equal(state.last, 2); assert.equal(calls, 2);` },
      ],
      hints: ['Mutate the shared state, decorate req, pass on.', "state.last += 1; req.id = state.last; next();"],
      explanation:
        'The decorator personality: enrich `req` so everything downstream gets the data for free — handlers can log `req.id`, return it in error responses, and correlate a user bug report with the exact server log line. Real systems use the same pattern with UUIDs and call it a correlation id.',
    }),
    codeEx({
      slug: 'block-methods-mw',
      title: 'Method blocker',
      prompt: `Export \`blockMethods(blocked)\` — factory over an array of method names. The middleware: when \`req.method\` is in the list, respond \`405\` with \`{ error: { code: 'METHOD_NOT_ALLOWED', message: '<METHOD> is not allowed' } }\`; otherwise \`next()\`.${CONV}`,
      difficulty: 2,
      starter: 'export function blockMethods(blocked) {\n  return (req, res, next) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function blockMethods(blocked) {
          return (req, res, next) => {
            if (blocked.includes(req.method)) {
              return res.status(405).json({
                error: { code: 'METHOD_NOT_ALLOWED', message: \`\${req.method} is not allowed\` },
              });
            }
            next();
          };
        }
      `,
      tests: [
        {
          name: 'blocks a listed method',
          code: `assert.equal(typeof mod.blockMethods, 'function', 'export blockMethods'); const mw = mod.blockMethods(['TRACE', 'OPTIONS']); ${RES} let called = false; mw({ method: 'TRACE', path: '/x', headers: {}, body: null }, res, () => { called = true; }); assert.equal(res.statusCode, 405); assert.deepStrictEqual(res.body, { error: { code: 'METHOD_NOT_ALLOWED', message: 'TRACE is not allowed' } }); assert.equal(called, false);`,
        },
        {
          name: 'passes other methods',
          code: `const mw = mod.blockMethods(['TRACE']); ${RES} let called = false; mw({ method: 'GET', path: '/x', headers: {}, body: null }, res, () => { called = true; }); assert.equal(called, true); assert.equal(res.body, undefined);`,
        },
        { name: 'the message names the blocked method, and next is not called', code: `let calls = 0; ${RES} mod.blockMethods(['DELETE', 'PUT'])({ method: 'PUT', path: '/x', headers: {}, body: null }, res, () => { calls++; }); assert.equal(res.statusCode, 405); assert.deepStrictEqual(res.body, { error: { code: 'METHOD_NOT_ALLOWED', message: 'PUT is not allowed' } }); assert.equal(calls, 0);` },
      ],
      hints: ['Gatekeeper shape again; the factory bakes in the blocklist.', "if (blocked.includes(req.method)) return the 405 with the method in the message; otherwise next()."],
      explanation:
        'Configuration-by-closure: the factory captures WHICH methods to block, so one implementation serves any policy (`blockMethods([\'TRACE\'])` is a real hardening move — TRACE echoes requests and has been used in attacks). 405 with the offending method named keeps the error self-explanatory.',
    }),
    codeEx({
      slug: 'require-json-mw',
      title: 'Content-type enforcement',
      prompt: `Export \`requireJson(req, res, next)\`: for body-carrying methods (POST, PUT, PATCH), the \`content-type\` header (lowercase key in \`req.headers\`) must START WITH \`'application/json'\` — otherwise respond \`415\` with \`{ error: { code: 'UNSUPPORTED_MEDIA_TYPE', message: 'content-type must be application/json' } }\`. Other methods (GET, DELETE, ...) always pass. Valid requests → \`next()\`.${CONV}`,
      difficulty: 2,
      starter: 'export function requireJson(req, res, next) {\n  // your code here\n}\n',
      solution: code`
        export function requireJson(req, res, next) {
          if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
            const ct = req.headers['content-type'];
            if (typeof ct !== 'string' || !ct.startsWith('application/json')) {
              return res.status(415).json({
                error: { code: 'UNSUPPORTED_MEDIA_TYPE', message: 'content-type must be application/json' },
              });
            }
          }
          next();
        }
      `,
      tests: [
        {
          name: 'blocks a POST without content-type',
          code: `assert.equal(typeof mod.requireJson, 'function', 'export requireJson'); ${RES} let called = false; mod.requireJson({ method: 'POST', path: '/users', headers: {}, body: {} }, res, () => { called = true; }); assert.equal(res.statusCode, 415); assert.equal(called, false);`,
        },
        {
          name: 'passes a JSON POST (with charset)',
          code: `${RES} let called = false; mod.requireJson({ method: 'POST', path: '/users', headers: { 'content-type': 'application/json; charset=utf-8' }, body: {} }, res, () => { called = true; }); assert.equal(called, true);`,
        },
        {
          name: 'GET passes with no content-type at all',
          code: `${RES} let called = false; mod.requireJson({ method: 'GET', path: '/users', headers: {}, body: null }, res, () => { called = true; }); assert.equal(called, true);`,
        },
        {
          name: 'blocks a form-encoded PUT',
          code: `${RES} let called = false; mod.requireJson({ method: 'PUT', path: '/users/1', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: {} }, res, () => { called = true; }); assert.equal(res.statusCode, 415); assert.equal(called, false);`,
        },
      ],
      hints: [
        'Two nested conditions: body-carrying method, then the startsWith check from the HTTP course.',
        'GET/DELETE must pass unconditionally — they carry no body to type-check.',
      ],
      explanation:
        'HTTP-course knowledge operationalized: `startsWith` (not `===`) tolerates the charset parameter, 415 is the precise "right endpoint, wrong body format" status, and the method gate keeps bodiless requests out of the check entirely. Mounted once, this guarantees every handler downstream can assume parsed JSON.',
    }),
    quiz({
      slug: 'quiz-global-vs-route',
      prompt: 'Which split of middleware between GLOBAL (every request) and PER-ROUTE is conventional?',
      options: [
        'Everything global — simpler',
        'Global: logging, request ids, body checks. Per route: auth and role guards',
        'Everything per-route — more explicit',
        'Global for every GET route, and per-route for all writes, whatever they check',
      ],
      answer: 1,
      explanation:
        'The dividing question is "does the policy vary by endpoint?" Observability and hygiene apply uniformly → global. WHO may do WHAT is inherently per-endpoint (public /health, authenticated /me, admin-only /users DELETE) → attached per route. Making a per-route concern global either locks everyone out or protects nothing.',
    }),
    quiz({
      slug: 'quiz-mw-personalities',
      prompt: 'Logger, auth, request-id stamper, rate limiter — which are DECORATORS (enrich req, always pass) and which are GATEKEEPERS (may short-circuit)?',
      options: [
        'All four are gatekeepers',
        'Decorators: request-id stamper and logger. Gatekeepers: auth and rate limiter',
        'Decorators: auth and rate limiter',
        'The distinction has no practical consequence for how the middleware must be tested',
      ],
      answer: 1,
      explanation:
        'Classifying a middleware by its exits clarifies its tests: a decorator/observer must ALWAYS call next and never touch res; a gatekeeper has both branches and each needs a test. Auth is interestingly both — it decorates req.user on success — but having any reject branch makes it a gatekeeper for ordering purposes.',
    }),
    codeEx({
      slug: 'query-defaults-mw',
      title: 'Query-normalizing middleware',
      prompt: `Export \`pagingDefaults(req, res, next)\` — middleware that NORMALIZES instead of rejecting: parse \`req.query.page\` / \`req.query.perPage\` (default 1 / 20, floor 1, perPage cap 100, non-numeric → default), write the resulting NUMBERS back onto \`req.query.page\` and \`req.query.perPage\`, call \`next()\`. Handlers downstream then use them without parsing.${CONV}`,
      difficulty: 2,
      starter: 'export function pagingDefaults(req, res, next) {\n  // your code here\n}\n',
      solution: code`
        export function pagingDefaults(req, res, next) {
          let page = Number.parseInt(req.query.page ?? '', 10);
          if (Number.isNaN(page) || page < 1) page = 1;
          let perPage = Number.parseInt(req.query.perPage ?? '', 10);
          if (Number.isNaN(perPage) || perPage < 1) perPage = 20;
          if (perPage > 100) perPage = 100;
          req.query.page = page;
          req.query.perPage = perPage;
          next();
        }
      `,
      tests: [
        {
          name: 'normalizes and passes on',
          code: `assert.equal(typeof mod.pagingDefaults, 'function', 'export pagingDefaults'); const req = { method: 'GET', path: '/items', query: { page: '3', perPage: '5000' }, headers: {}, body: null }; ${RES} let called = false; mod.pagingDefaults(req, res, () => { called = true; }); assert.equal(called, true); assert.equal(req.query.page, 3); assert.equal(req.query.perPage, 100); assert.equal(res.body, undefined);`,
        },
        {
          name: 'defaults when absent or garbage',
          code: `const req = { method: 'GET', path: '/items', query: { page: 'x' }, headers: {}, body: null }; let called = false; mod.pagingDefaults(req, {}, () => { called = true; }); assert.equal(req.query.page, 1); assert.equal(req.query.perPage, 20);`,
        },
        { name: 'caps perPage at 100 and keeps a valid page', code: `const req = { method: 'GET', path: '/todos', query: { page: '3', perPage: '500' }, headers: {}, body: null }; let calls = 0; ${RES} mod.pagingDefaults(req, res, () => { calls++; }); assert.equal(req.query.page, 3); assert.equal(req.query.perPage, 100); assert.equal(calls, 1);` },
      ],
      hints: ['The familiar gauntlet, but the OUTPUT is written back onto req.query.', "Number.parseInt(value ?? '', 10), then fall back on NaN or values below 1, then cap perPage with a separate if."],
      explanation:
        'A decorator that moves the parsing gauntlet out of every list handler: downstream code reads `req.query.page` and gets a validated NUMBER. The cost is an implicit contract (handlers must know this ran) — which is why such middleware is mounted globally, making the contract universal.',
    }),
    codeEx({
      slug: 'normalize-path-mw',
      title: 'Path normalizer',
      prompt: `Export \`normalizePath(req, res, next)\`: rewrite \`req.path\` — lowercase it and strip ONE trailing slash unless the path is exactly \`'/'\` — then \`next()\`. \`'/Users/42/'\` → \`'/users/42'\`; \`'/'\` stays \`'/'\`.${CONV}`,
      difficulty: 2,
      starter: 'export function normalizePath(req, res, next) {\n  // your code here\n}\n',
      solution: code`
        export function normalizePath(req, res, next) {
          let path = req.path.toLowerCase();
          if (path.length > 1 && path.endsWith('/')) {
            path = path.slice(0, -1);
          }
          req.path = path;
          next();
        }
      `,
      tests: [
        {
          name: 'lowercases and strips the slash',
          code: `assert.equal(typeof mod.normalizePath, 'function', 'export normalizePath'); const req = { method: 'GET', path: '/Users/42/', headers: {}, body: null }; let called = false; mod.normalizePath(req, {}, () => { called = true; }); assert.equal(req.path, '/users/42'); assert.equal(called, true);`,
        },
        {
          name: 'root path untouched',
          code: `const req = { method: 'GET', path: '/', headers: {}, body: null }; mod.normalizePath(req, {}, () => {}); assert.equal(req.path, '/');`,
        },
        {
          name: 'already-clean path unchanged',
          code: `const req = { method: 'GET', path: '/users', headers: {}, body: null }; mod.normalizePath(req, {}, () => {}); assert.equal(req.path, '/users');`,
        },
      ],
      hints: ['Lowercase, then the conditional slice — guard the bare "/" case.', "let p = req.path.toLowerCase(); if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1); req.path = p; next();"],
      explanation:
        'Mounted before the router, this makes `/Users/42/` and `/users/42` hit the same route — one middleware instead of normalization logic smeared across matchers. The `length > 1` guard protects the root path from becoming an empty string. (Real APIs often 301-redirect instead of silently rewriting; the normalize-early principle is the same.)',
    }),
    codeEx({
      slug: 'deny-paths-mw',
      title: 'Path denylist',
      prompt: `Export \`denyPaths(blocked)\` — factory over an array of exact paths. The middleware: \`req.path\` in the list → \`403\` with \`{ error: { code: 'FORBIDDEN', message: 'access to <path> is blocked' } }\`; otherwise \`next()\`.${CONV}`,
      difficulty: 2,
      starter: 'export function denyPaths(blocked) {\n  return (req, res, next) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function denyPaths(blocked) {
          return (req, res, next) => {
            if (blocked.includes(req.path)) {
              return res.status(403).json({
                error: { code: 'FORBIDDEN', message: \`access to \${req.path} is blocked\` },
              });
            }
            next();
          };
        }
      `,
      tests: [
        {
          name: 'blocks a listed path',
          code: `assert.equal(typeof mod.denyPaths, 'function', 'export denyPaths'); const mw = mod.denyPaths(['/internal/metrics']); ${RES} let called = false; mw({ method: 'GET', path: '/internal/metrics', headers: {}, body: null }, res, () => { called = true; }); assert.equal(res.statusCode, 403); assert.equal(called, false); assert.deepStrictEqual(res.body, { error: { code: 'FORBIDDEN', message: 'access to /internal/metrics is blocked' } });`,
        },
        {
          name: 'passes unlisted paths',
          code: `const mw = mod.denyPaths(['/internal/metrics']); ${RES} let called = false; mw({ method: 'GET', path: '/users', headers: {}, body: null }, res, () => { called = true; }); assert.equal(called, true);`,
        },
      ],
      hints: ['Gatekeeper shape; includes over the closed-over list.'],
      explanation:
        'The same gatekeeper skeleton as blockMethods, keyed on path — proof that once you own the shape, new policies are parameter changes. Edge proxies run exactly such lists to keep internal endpoints (metrics, debug, admin) off the public internet even when the app ships them.',
    }),
    codeEx({
      slug: 'daily-quota-mw',
      title: 'Plan-based quota middleware',
      prompt: code`
        A different kind of limiter: quotas per authenticated USER and PLAN, not per raw client header. Export \`makeQuota(usage, quotas)\`:
        - \`usage\` is a \`Map\` of user id → requests already used this period (missing = 0)
        - \`quotas\` is a plain object of plan name → allowed requests, e.g. \`{ free: 2, pro: 5 }\`

        The returned middleware:
        1. no \`req.user\` → \`401\` \`{ error: { code: 'UNAUTHORIZED', message: 'authentication required' } }\` (auth must run first)
        2. the limit is \`quotas[req.user.plan]\`, falling back to \`quotas.free\` for unknown plans
        3. if the user has ALREADY used \`>= limit\` requests → \`429\` \`{ error: { code: 'QUOTA_EXCEEDED', message: 'quota of <limit> requests used' } }\`, and the rejected request is NOT counted
        4. otherwise record one more use, set \`req.quotaRemaining\` to how many requests are left after this one, and call \`next()\`
      ` + CONV,
      difficulty: 2,
      starter: 'export function makeQuota(usage, quotas) {\n  return (req, res, next) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeQuota(usage, quotas) {
          return (req, res, next) => {
            if (!req.user) {
              return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'authentication required' } });
            }
            const limit = quotas[req.user.plan] ?? quotas.free;
            const used = usage.get(req.user.id) ?? 0;
            if (used >= limit) {
              return res.status(429).json({ error: { code: 'QUOTA_EXCEEDED', message: 'quota of ' + limit + ' requests used' } });
            }
            usage.set(req.user.id, used + 1);
            req.quotaRemaining = limit - (used + 1);
            next();
          };
        }
      `,
      tests: [
        {
          name: 'free plan: two pass, the third is rejected and not counted',
          code: `assert.equal(typeof mod.makeQuota, 'function', 'export makeQuota'); const usage = new Map(); const mw = mod.makeQuota(usage, { free: 2, pro: 5 }); const mk = () => ({ statusCode: 200, body: undefined, status(c){ this.statusCode = c; return this; }, json(b){ this.body = b; return this; } }); const seen = []; for (let i = 0; i < 3; i++) { const req = { headers: {}, user: { id: 'u1', plan: 'free' } }; const r = mk(); let passed = false; mw(req, r, () => { passed = true; }); seen.push(passed ? 'next:' + req.quotaRemaining : r.statusCode); if (!passed) assert.deepStrictEqual(r.body, { error: { code: 'QUOTA_EXCEEDED', message: 'quota of 2 requests used' } }); } assert.deepStrictEqual(seen, ['next:1', 'next:0', 429]); assert.equal(usage.get('u1'), 2, 'rejected requests must not be counted');`,
        },
        {
          name: 'plans and users are independent',
          code: `const usage = new Map([['p1', 4]]); const mw = mod.makeQuota(usage, { free: 1, pro: 5 }); const mk = () => ({ statusCode: 200, body: undefined, status(c){ this.statusCode = c; return this; }, json(b){ this.body = b; return this; } }); const pro = { headers: {}, user: { id: 'p1', plan: 'pro' } }; let ok = false; mw(pro, mk(), () => { ok = true; }); assert.equal(ok, true); assert.equal(pro.quotaRemaining, 0); const other = { headers: {}, user: { id: 'f1', plan: 'free' } }; let ok2 = false; mw(other, mk(), () => { ok2 = true; }); assert.equal(ok2, true); assert.equal(usage.get('f1'), 1); assert.equal(usage.get('p1'), 5);`,
        },
        {
          name: 'unknown plan falls back to free',
          code: `const usage = new Map([['x', 1]]); const mw = mod.makeQuota(usage, { free: 1, pro: 9 }); ${RES} let called = false; mw({ headers: {}, user: { id: 'x', plan: 'legacy' } }, res, () => { called = true; }); assert.equal(called, false); assert.equal(res.statusCode, 429); assert.deepStrictEqual(res.body, { error: { code: 'QUOTA_EXCEEDED', message: 'quota of 1 requests used' } });`,
        },
        {
          name: 'no req.user → 401, nothing counted',
          code: `const usage = new Map(); const mw = mod.makeQuota(usage, { free: 3 }); ${RES} let called = false; mw({ headers: {} }, res, () => { called = true; }); assert.equal(called, false); assert.equal(res.statusCode, 401); assert.deepStrictEqual(res.body, { error: { code: 'UNAUTHORIZED', message: 'authentication required' } }); assert.equal(usage.size, 0);`,
        },
      ],
      hints: [
        'Compare BEFORE incrementing: `used >= limit` rejects without touching the Map.',
        '`quotas[plan] ?? quotas.free` handles unknown plans in one expression.',
        'Remaining after this request is `limit - (used + 1)`.',
      ],
      explanation:
        'Compare this with the rate limiter: that one counts every request, rejected ones included, keyed on a header the client controls. A quota is keyed on authenticated identity, so it has to run after auth (hence the 401 guard), and it is usually billed, so rejected requests should not use up the allowance. Decorating `req.quotaRemaining` lets a later handler send a header such as `X-Quota-Remaining` without recomputing anything.',
    }),
    codeEx({
      slug: 'async-handler-wrapper',
      title: 'Send async failures to the error middleware',
      prompt:
        'Express 4 ignores the promise an `async` handler returns, so a rejected database call never reaches the error middleware. Export `asyncHandler(fn)` returning a middleware `(req, res, next)` that:\n\n- calls `fn(req, res, next)` once;\n- calls `next(err)` exactly once when `fn` returns a promise that REJECTS, and also when `fn` THROWS synchronously (a plain, non-async function can throw before returning anything);\n- does not call `next` at all when `fn` succeeds;\n- returns a promise that resolves after that has happened (so tests, and you, can `await` it). The returned promise never rejects.' +
        CONV,
      starter: 'export function asyncHandler(fn) {\n  // return (req, res, next) => { ... }\n}\n',
      solution: code`
        export function asyncHandler(fn) {
          return (req, res, next) => {
            try {
              return Promise.resolve(fn(req, res, next)).catch(next);
            } catch (err) {
              next(err);
              return Promise.resolve();
            }
          };
        }
      `,
      tests: [
        {
          name: 'a rejected promise reaches next(err)',
          code: `assert.equal(typeof mod.asyncHandler, 'function', 'export a function named asyncHandler');
${RES}
const errors = [];
const boom = new Error('db down');
const mw = mod.asyncHandler(async () => { await null; throw boom; });
const out = mw({}, res, (e) => errors.push(e));
assert.ok(out && typeof out.then === 'function', 'return the promise so callers can await it');
await out;
assert.deepStrictEqual(errors, [boom], 'the rejection must be passed to next exactly once, as the same Error object');`,
        },
        {
          name: 'edge: a synchronous throw also reaches next(err)',
          code: `assert.equal(typeof mod.asyncHandler, 'function', 'export a function named asyncHandler');
${RES}
const errors = [];
const bad = new TypeError('cannot read id');
let threw = false;
try { await mod.asyncHandler(() => { throw bad; })({}, res, (e) => errors.push(e)); } catch { threw = true; }
assert.equal(threw, false, 'a synchronous throw escaped the wrapper');
assert.deepStrictEqual(errors, [bad]);`,
        },
        {
          name: 'success responds and does not call next',
          code: `assert.equal(typeof mod.asyncHandler, 'function', 'export a function named asyncHandler');
${RES}
const errors = [];
let calls = 0;
await mod.asyncHandler(async (req, r) => { calls++; await null; r.status(201).json({ id: req.id }); })({ id: 7 }, res, (e) => errors.push(e === undefined ? 'next()' : e));
assert.equal(calls, 1, 'call fn exactly once');
assert.equal(res.statusCode, 201);
assert.deepStrictEqual(res.body, { id: 7 });
assert.deepStrictEqual(errors, [], 'next must not be called when the handler succeeds');`,
        },
      ],
      hints: ['`Promise.resolve(fn(...))` turns any return value, promise or not, into a promise you can `.catch(next)`.', 'Wrap the call itself in `try/catch` too: a non-async function throws before any promise exists.'],
      explanation:
        'Express 4 calls your handler and ignores what it returns, so the wrapper is the piece that connects a rejected promise to `next(err)` and from there to the error middleware. `.catch(next)` handles the asynchronous case, and the surrounding `try` handles a synchronous throw, which `.catch` never sees because the error happens before a promise exists. Without the wrapper the request hangs and Node reports an unhandled rejection; Express 5 builds this behaviour in.',
      skills: ['async-error-handling', 'error-handling'],
    }),
    codeEx({
      slug: 'await-before-201',
      title: 'Do not report success before the write',
      prompt:
        'This create handler answers `201` before the database write has finished. When the insert fails, the client has already been told it worked and the error becomes an unhandled rejection:\n\n```js\nfunction makeCreateNote({ store }) {\n  return async (req, res, next) => {\n    const note = store.insert({ title: req.body.title });\n    res.status(201).json(note);\n  };\n}\n```\n\nExport a fixed `makeCreateNote({ store })`. `store.insert(data)` is ASYNC: it resolves to the saved note (with its new `id`) or rejects. Respond `201` with the saved note only after the insert has resolved. If it rejects with an error whose `code` is `\'DUPLICATE\'`, respond `409` `{ error: \'duplicate title\' }`. Any other rejection goes to `next(err)` with no response sent.' +
        CONV,
      starter: code`
        export function makeCreateNote({ store }) {
          return async (req, res, next) => {
            const note = store.insert({ title: req.body.title });
            res.status(201).json(note);
          };
        }
      `,
      solution: code`
        export function makeCreateNote({ store }) {
          return async (req, res, next) => {
            try {
              const note = await store.insert({ title: req.body.title });
              res.status(201).json(note);
            } catch (err) {
              if (err && err.code === 'DUPLICATE') return res.status(409).json({ error: 'duplicate title' });
              next(err);
            }
          };
        }
      `,
      tests: [
        {
          name: '201 with the saved note, after the insert resolves',
          code: `assert.equal(typeof mod.makeCreateNote, 'function', 'export a function named makeCreateNote');
${RES}
const store = { insert: async (data) => { await null; return { id: 41, ...data }; } };
const errors = [];
await mod.makeCreateNote({ store })({ body: { title: 'Plan' } }, res, (e) => errors.push(e));
assert.equal(res.statusCode, 201);
assert.deepStrictEqual(res.body, { id: 41, title: 'Plan' }, 'respond with the resolved note, not the pending promise');
assert.deepStrictEqual(errors, []);`,
        },
        {
          name: 'edge: a duplicate is a 409, never a 201',
          code: `assert.equal(typeof mod.makeCreateNote, 'function', 'export a function named makeCreateNote');
${RES}
const store = { insert: async () => { await null; throw Object.assign(new Error('UNIQUE constraint failed: notes.title'), { code: 'DUPLICATE' }); } };
const seen = [];
const recording = { ...res, status(c) { seen.push(c); return res.status(c); }, json(b) { res.json(b); return recording; } };
await mod.makeCreateNote({ store })({ body: { title: 'Plan' } }, recording, () => {});
assert.deepStrictEqual(seen, [409], 'the handler must wait for the insert: it answered ' + seen.join(', '));
assert.deepStrictEqual(res.body, { error: 'duplicate title' });`,
        },
        {
          name: 'edge: any other failure goes to next(err) and nothing is sent',
          code: `assert.equal(typeof mod.makeCreateNote, 'function', 'export a function named makeCreateNote');
${RES}
const dbDown = new Error('SQLITE_BUSY');
const store = { insert: async () => { await null; throw dbDown; } };
const errors = [];
await mod.makeCreateNote({ store })({ body: { title: 'Plan' } }, res, (e) => errors.push(e));
assert.deepStrictEqual(errors, [dbDown]);
assert.equal(res.body, undefined, 'do not respond when passing the error on');
assert.equal(res.statusCode, 200);`,
        },
      ],
      hints: ['`await` the insert inside a `try`; only then is there a saved note to send.', 'In the `catch`, answer 409 for `err.code === \'DUPLICATE\'` and call `next(err)` for everything else.'],
      explanation:
        'Without `await`, `note` is a pending promise: the client gets 201 (with an empty object, because a promise serialises to `{}`) and the later rejection has no handler at all. Awaiting inside `try` makes the response depend on the real outcome. Mapping only the known DUPLICATE error to 409 and passing everything else to `next` keeps the error middleware in charge of unexpected failures.',
      skills: ['async-error-handling', 'error-contracts'],
    }),
    outputEx({
      slug: 'output-unhandled-rejection',
      title: 'Which failure is caught?',
      code: code`
        process.on('unhandledRejection', (err) => console.log('unhandledRejection:', err.message));
        async function save(name) {
          throw new Error(name + ' failed');
        }
        function handlerA() {
          try {
            save('A');
            console.log('A: responded 201');
          } catch (err) {
            console.log('A caught:', err.message);
          }
        }
        async function handlerB() {
          try {
            await save('B');
            console.log('B: responded 201');
          } catch (err) {
            console.log('B caught:', err.message);
          }
        }
        handlerA();
        await handlerB();
        console.log('after both handlers');
      `,
      difficulty: 2,
      hints: ['Calling an async function never throws at the call site: it returns a promise, rejected or not.', 'Node reports a rejection nobody handled only after the current code and its pending microtasks have run.'],
      explanation:
        '`save(\'A\')` returns a rejected promise instead of throwing, so A\'s `try` catches nothing and A reports success. B awaits the call, so the rejection is thrown at the `await` and B\'s `catch` runs. Node notices that A\'s promise was never handled only once the queue of pending work has drained, after the last line, and emits `unhandledRejection`; without a listener, Node 15 and later crash the process at that point.',
      skills: ['async-error-handling'],
    }),
    fillEx({
      slug: 'fill-async-errors',
      title: 'Three async error rules',
      prompt: 'Fill each blank so that: the wrapper routes a rejected handler promise to the error middleware, the handler waits for the database before responding, and the dashboard still answers when the optional news load fails.',
      template: "const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).___(next);\n\napp.get('/orders/:id', asyncHandler(async (req, res) => {\n  const order = ___ repo.find(req.params.id);\n  res.json(order);\n}));\n\nconst [stats, news] = await Promise.___([loadStats(userId), loadNews(userId)]);",
      blanks: [['catch'], ['await'], ['allSettled']],
      hints: ['A promise method that receives the rejection reason.', 'Promise.all rejects as soon as one input rejects; its sibling waits for every result.'],
      explanation: '`.catch(next)` hands a rejection to `next(err)`, which is how Express 4 reaches the error middleware. Without `await`, `order` would be a pending promise and the client would get `{}` before the lookup failed or finished. `Promise.allSettled` reports each result as fulfilled or rejected, so the handler can degrade the news panel instead of failing the whole response.',
      skills: ['async-error-handling'],
    }),
    codeEx({
      slug: 'compose-two-mw',
      title: 'Compose two middlewares into one',
      prompt: code`
        Export \`composeMw(m1, m2)\` returning a SINGLE middleware \`(req, res, next)\` that runs \`m1\`; if (and only if) m1 called its next, runs \`m2\`; if m2 also called its next, calls the OUTER \`next()\`. Short-circuits propagate: if either inner middleware responds without next, the composed middleware must not call the outer next.
      ` + CONV,
      difficulty: 3,
      starter: 'export function composeMw(m1, m2) {\n  return (req, res, next) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function composeMw(m1, m2) {
          return (req, res, next) => {
            let firstPassed = false;
            m1(req, res, () => {
              firstPassed = true;
            });
            if (!firstPassed) return;
            m2(req, res, next);
          };
        }
      `,
      tests: [
        {
          name: 'both pass → outer next called once',
          code: `assert.equal(typeof mod.composeMw, 'function', 'export composeMw'); const order = []; const m1 = (req, res, next) => { order.push('m1'); next(); }; const m2 = (req, res, next) => { order.push('m2'); next(); }; const combined = mod.composeMw(m1, m2); let outer = 0; combined({}, {}, () => { outer++; }); assert.deepStrictEqual(order, ['m1', 'm2']); assert.equal(outer, 1);`,
        },
        {
          name: 'm1 short-circuit blocks m2 and outer next',
          code: `const order = []; const m1 = (req, res, next) => { order.push('m1'); res.status(401).json({}); }; const m2 = (req, res, next) => { order.push('m2'); next(); }; const combined = mod.composeMw(m1, m2); ${RES} let outer = 0; combined({}, res, () => { outer++; }); assert.deepStrictEqual(order, ['m1']); assert.equal(outer, 0);`,
        },
        {
          name: 'm2 short-circuit blocks outer next',
          code: `const m1 = (req, res, next) => next(); const m2 = (req, res, next) => { res.status(403).json({}); }; const combined = mod.composeMw(m1, m2); ${RES} let outer = 0; combined({}, res, () => { outer++; }); assert.equal(outer, 0); assert.equal(res.statusCode, 403);`,
        },
      ],
      hints: [
        'Give m1 a private flag-next; only on the flag do you run m2.',
        'm2 can receive the OUTER next directly — its pass IS the composition passing.',
      ],
      explanation:
        'Middleware form a monoid-ish algebra: two compose into one that behaves like both, so `composeMw(logger, composeMw(auth, guard))` flattens any stack into a single middleware. The elegant detail is handing m2 the outer `next` directly — no second flag needed, because m2 passing and the composition passing are the same event. runChain is this composition applied in a loop.',
    }),
    codeEx({
      slug: 'run-chain',
      title: 'Challenge: implement runChain',
      prompt: code`
        Build the engine. Export \`runChain(middlewares, handler)\` returning a composed handler \`(req, res)\` that:
        1. Runs each middleware in array order, giving each a fresh \`next\` function.
        2. If a middleware does NOT call its \`next\` (i.e. it responded — short-circuit), STOP: later middlewares and the handler must not run.
        3. If all middlewares called next, run \`handler(req, res)\`.
        An empty middleware array means the handler runs immediately.
      ` + CONV,
      difficulty: 3,
      starter: 'export function runChain(middlewares, handler) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function runChain(middlewares, handler) {
          return (req, res) => {
            for (const mw of middlewares) {
              let nextCalled = false;
              mw(req, res, () => {
                nextCalled = true;
              });
              if (!nextCalled) return;
            }
            handler(req, res);
          };
        }
      `,
      tests: [
        {
          name: 'runs middlewares then handler, in order',
          code: `assert.equal(typeof mod.runChain, 'function', 'export runChain'); const order = []; const mw1 = (req, res, next) => { order.push('mw1'); next(); }; const mw2 = (req, res, next) => { order.push('mw2'); next(); }; const handler = (req, res) => { order.push('handler'); res.status(200).json({ ok: true }); }; const composed = mod.runChain([mw1, mw2], handler); ${RES} composed({ method: 'GET', path: '/x', headers: {}, body: null }, res); assert.deepStrictEqual(order, ['mw1', 'mw2', 'handler']); assert.deepStrictEqual(res.body, { ok: true });`,
        },
        {
          name: 'short-circuits when a middleware responds',
          code: `const order = []; const gate = (req, res, next) => { order.push('gate'); res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'authentication required' } }); }; const late = (req, res, next) => { order.push('late'); next(); }; const handler = (req, res) => { order.push('handler'); }; const composed = mod.runChain([gate, late], handler); ${RES} composed({ method: 'GET', path: '/x', headers: {}, body: null }, res); assert.deepStrictEqual(order, ['gate']); assert.equal(res.statusCode, 401);`,
        },
        {
          name: 'empty chain runs the handler',
          code: `const composed = mod.runChain([], (req, res) => res.status(204)); ${RES} composed({ method: 'DELETE', path: '/x', headers: {}, body: null }, res); assert.equal(res.statusCode, 204);`,
        },
        {
          name: 'decorations flow downstream',
          code: `const stamp = (req, res, next) => { req.user = { id: '7' }; next(); }; const handler = (req, res) => res.status(200).json({ userId: req.user.id }); const composed = mod.runChain([stamp], handler); ${RES} composed({ method: 'GET', path: '/me', headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { userId: '7' });`,
        },
      ],
      hints: [
        'Loop the array; for each middleware create a flag and a next that sets it.',
        'Flag not set after the call → return immediately.',
        'The handler call goes AFTER the loop, so it only runs when the loop completes.',
      ],
      explanation:
        'You just implemented a synchronous model of an Express dispatcher. The fresh flag-plus-closure per middleware is the key move here: `next` is not magic, just a callback whose invocation you observe. Real Express works differently in one important way: `next` may be called asynchronously, after an `await` or a timer, long after the middleware returned. So Express never checks a flag when a middleware returns; each `next()` call is what starts the following layer, and `next(err)` jumps to the error middleware instead (the async-express module of this course uses the real library). Test 4 shows why the same `req` object flows through everything — decorations made upstream are visible downstream because it is literally the same object.',
    }),
    codeEx({
      slug: 'rate-limiter-mw',
      title: 'Challenge: rate limiter',
      prompt: code`
        Export \`makeRateLimiter(state, limit)\` where \`state\` is a plain object used as a counter map. The middleware identifies the caller by the \`x-client-id\` header (lowercase key):
        - no such header → \`400\` with \`{ error: { code: 'BAD_REQUEST', message: 'x-client-id header required' } }\`
        - increment that client's count in \`state\` (first request = 1)
        - if the count AFTER incrementing exceeds \`limit\`, respond \`429\` with \`{ error: { code: 'RATE_LIMITED', message: 'too many requests' } }\`
        - otherwise \`next()\`.
        So with limit 2, a client's 3rd request is rejected.
      ` + CONV,
      difficulty: 3,
      starter: 'export function makeRateLimiter(state, limit) {\n  return (req, res, next) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeRateLimiter(state, limit) {
          return (req, res, next) => {
            const client = req.headers['x-client-id'];
            if (typeof client !== 'string' || client === '') {
              return res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'x-client-id header required' } });
            }
            state[client] = (state[client] ?? 0) + 1;
            if (state[client] > limit) {
              return res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'too many requests' } });
            }
            next();
          };
        }
      `,
      tests: [
        {
          name: 'allows up to the limit, then 429',
          code: `assert.equal(typeof mod.makeRateLimiter, 'function', 'export makeRateLimiter'); const state = {}; const mw = mod.makeRateLimiter(state, 2); const req = { method: 'GET', path: '/x', headers: { 'x-client-id': 'abc' }, body: null }; const mk = () => ({ statusCode: 200, body: undefined, status(c){ this.statusCode = c; return this; }, json(b){ this.body = b; return this; } }); let passes = 0; for (let i = 0; i < 3; i++) { const r = mk(); mw(req, r, () => { passes++; }); if (i < 2) { assert.equal(r.body, undefined, 'request ' + (i + 1) + ' should pass'); } else { assert.equal(r.statusCode, 429, 'third request must be limited'); } } assert.equal(passes, 2);`,
        },
        {
          name: 'clients are counted separately',
          code: `const state = {}; const mw = mod.makeRateLimiter(state, 1); const mk = () => ({ statusCode: 200, body: undefined, status(c){ this.statusCode = c; return this; }, json(b){ this.body = b; return this; } }); let aPassed = false; let bPassed = false; mw({ headers: { 'x-client-id': 'a' } }, mk(), () => { aPassed = true; }); mw({ headers: { 'x-client-id': 'b' } }, mk(), () => { bPassed = true; }); assert.equal(aPassed, true); assert.equal(bPassed, true); assert.deepStrictEqual(state, { a: 1, b: 1 });`,
        },
        {
          name: 'missing client id → 400',
          code: `const mw = mod.makeRateLimiter({}, 5); ${RES} let called = false; mw({ method: 'GET', path: '/x', headers: {}, body: null }, res, () => { called = true; }); assert.equal(res.statusCode, 400); assert.equal(called, false);`,
        },
      ],
      hints: [
        'The count-into-an-object pattern: `state[client] = (state[client] ?? 0) + 1`.',
        'Three exits: 400 (unidentified), 429 (over limit), next() — in that order.',
      ],
      explanation:
        'A stateful gatekeeper: per-key counting (the `?? 0` idiom yet again) combined with the respond-or-next contract. Real limiters add time windows (counts reset every minute) and distributed storage, but the control flow — identify, count, compare, reject-or-pass — is exactly this. Note 429 still consumes a count: rejected requests are load too.',
    }),
  ]
);

// ---------- Lesson: auth-middleware ----------

const authLesson = lesson(
  'auth-middleware',
  'Auth Middleware',
  `
## Who are you, and may you?

Authentication answers *who is asking*; authorization answers *may they do this*. In middleware terms that is two stations on the chain:

\`\`\`js
runChain([authenticate, requireRole('admin')], deleteUserHandler)
\`\`\`

**Station 1 — authenticate.** Parse the Bearer token, look it up, and attach the user to the request:

\`\`\`js
function makeAuth(usersByToken) {
  return (req, res, next) => {
    const value = req.headers.authorization;
    const parts = typeof value === 'string' ? value.split(' ') : [];
    if (parts.length !== 2 || parts[0] !== 'Bearer' || parts[1] === '') {
      return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'authentication required' } });
    }
    const user = usersByToken[parts[1]];
    if (!user) {
      return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'invalid token' } });
    }
    req.user = user;
    next();
  };
}
\`\`\`

Walk it: malformed-or-missing header → 401; well-formed but unknown token → 401; success decorates \`req.user\` and passes on. The token-to-user map is injected (tests pass a plain object; production passes a session store).

**Station 2 — authorize.** By the time a role guard runs, \`req.user\` exists (auth ran first!). Wrong role → **403**, not 401 — identity was fine, permission was not.

### Common mistakes

- Role guard before auth in the chain → \`req.user\` is undefined and everyone gets 403 (or a crash).
- Returning 403 for a missing token (should be 401) or 401 for a known-but-unprivileged user (should be 403).
- Telling attackers too much: auth failures should be bland; "token expired 3 days ago for user ada" is a reconnaissance gift.
`,
  [
    quiz({
      slug: 'quiz-auth-then-role',
      prompt: 'The chain is `[requireRole(\'admin\'), authenticate]` — guard first, auth second. What actually happens to an admin with a valid token?',
      options: [
        'Works fine — order is cosmetic',
        'The role guard runs first, finds no `req.user`, and rejects the valid admin',
        'The role guard waits for authenticate to finish, so the order makes no difference',
        'Express reorders them automatically',
      ],
      answer: 1,
      explanation:
        'Middleware run strictly in order and communicate only through `req`. The guard reads `req.user` before anything wrote it — undefined — and must reject (a guard that passes on missing users is a guard that fails open). Dependencies between middlewares ARE their order in the array.',
    }),
    quiz({
      slug: 'quiz-401-messages',
      prompt: 'Which pair of 401 messages is the best practice for (a) missing/malformed header and (b) well-formed but unknown token?',
      options: [
        "(a) 'authentication required' (b) 'invalid token' — distinct but both bland",
        "(a) 'no Authorization header found' (b) 'token abc123 not in session table'",
        "(a) 'authentication required' (b) 'user ada's token expired at 10:31'",
        'Both should be empty bodies',
      ],
      answer: 0,
      explanation:
        'Two blandly distinct messages help honest clients (one says "you forgot the header", the other "re-login") without helping attackers (no echoed tokens, no usernames, no expiry intel, no hints about which tokens are close to valid). Option b echoes the attacker\'s own probe back with database context — never.',
    }),
    quiz({
      slug: 'quiz-token-in-query',
      prompt: 'A teammate suggests accepting tokens as `?token=abc123` "for easier testing". The main objection?',
      options: [
        'Query strings have length limits',
        'URLs end up in logs, history, referrers and shared links, with the token',
        'Tokens contain characters that URLs cannot carry, even after percent-encoding',
        'It would be slower to parse',
      ],
      answer: 1,
      explanation:
        'The Authorization header exists precisely because headers are NOT routinely logged, cached, bookmarked, or pasted into chat. URLs are. A token in the query string will end up in an access log within the hour and in a screenshot within the week. (This is the same reason the HTTP course had you scrub Authorization from logs.)',
    }),
    outputEx({
      slug: 'output-token-lookup',
      code: code`
        const usersByToken = {
          t_ada: { id: '1', name: 'Ada', role: 'admin' },
          t_bob: { id: '2', name: 'Bob', role: 'user' },
        };
        const header = 'Bearer t_ada';
        const [scheme, token] = header.split(' ');
        const user = usersByToken[token];
        console.log(scheme);
        console.log(user.name);
        console.log(user.role === 'admin');
        console.log(usersByToken['t_mallory']);
      `,
      explanation:
        'The full authentication lookup in four lines: split the header, index into the token map, and an unknown token simply yields `undefined` — which the middleware converts into a 401. The map IS the session store; everything else is plumbing around this lookup.',
    }),
    fnEx({
      slug: 'token-of-request',
      title: 'Extract the request token',
      prompt:
        "Export `tokenOf(req)` returning the Bearer token from `req.headers.authorization`, or `null` when the header is missing, not `'Bearer <token>'` shaped (exactly two parts, scheme exactly `'Bearer'`), or the token is empty.",
      fn: 'tokenOf',
      cases: [
        { args: [{ headers: { authorization: 'Bearer t_1' } }], expect: 't_1' },
        { args: [{ headers: {} }], expect: null },
        { args: [{ headers: { authorization: 'Basic dXNlcg==' } }], expect: null },
        { args: [{ headers: { authorization: 'Bearer' } }], expect: null },
        { args: [{ headers: { authorization: 'Bearer a b' } }], expect: null },
      ],
      difficulty: 2,
      starter: 'export function tokenOf(req) {\n  // your code here\n}\n',
      solution: code`
        export function tokenOf(req) {
          const value = req.headers.authorization;
          if (typeof value !== 'string') return null;
          const parts = value.split(' ');
          if (parts.length !== 2 || parts[0] !== 'Bearer' || parts[1] === '') return null;
          return parts[1];
        }
      `,
      hints: ["Read req.headers.authorization, which may be missing entirely.", 'Same strict parse you wrote in the HTTP course, reading from req this time.'],
      explanation:
        'Deliberately strict and deliberately a pure function: the middleware that uses it stays four lines, and THIS part — the part attackers probe with malformed input — is testable with a plain object. Every `null` collapses into one 401 upstream.',
    }),
    codeEx({
      slug: 'make-auth-mw',
      title: 'The authentication middleware',
      prompt: code`
        Export \`makeAuth(usersByToken)\` (a plain object mapping token → user object). The middleware:
        - missing/malformed Authorization (not exactly \`'Bearer <token>'\`) → \`401\` with \`{ error: { code: 'UNAUTHORIZED', message: 'authentication required' } }\`
        - well-formed but unknown token → \`401\` with \`{ error: { code: 'UNAUTHORIZED', message: 'invalid token' } }\`
        - known token → set \`req.user\` to the user and call \`next()\`.
      ` + CONV,
      difficulty: 2,
      starter: 'export function makeAuth(usersByToken) {\n  return (req, res, next) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeAuth(usersByToken) {
          return (req, res, next) => {
            const value = req.headers.authorization;
            const parts = typeof value === 'string' ? value.split(' ') : [];
            if (parts.length !== 2 || parts[0] !== 'Bearer' || parts[1] === '') {
              return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'authentication required' } });
            }
            const user = usersByToken[parts[1]];
            if (!user) {
              return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'invalid token' } });
            }
            req.user = user;
            next();
          };
        }
      `,
      tests: [
        {
          name: 'valid token attaches the user',
          code: `assert.equal(typeof mod.makeAuth, 'function', 'export makeAuth'); const mw = mod.makeAuth({ t_ada: { id: '1', name: 'Ada', role: 'admin' } }); const req = { method: 'GET', path: '/me', headers: { authorization: 'Bearer t_ada' }, body: null }; ${RES} let called = false; mw(req, res, () => { called = true; }); assert.equal(called, true); assert.deepStrictEqual(req.user, { id: '1', name: 'Ada', role: 'admin' }); assert.equal(res.body, undefined);`,
        },
        {
          name: 'missing header → authentication required',
          code: `const mw = mod.makeAuth({}); ${RES} let called = false; mw({ method: 'GET', path: '/me', headers: {}, body: null }, res, () => { called = true; }); assert.equal(res.statusCode, 401); assert.deepStrictEqual(res.body, { error: { code: 'UNAUTHORIZED', message: 'authentication required' } }); assert.equal(called, false);`,
        },
        {
          name: 'unknown token → invalid token',
          code: `const mw = mod.makeAuth({ t_real: { id: '1' } }); ${RES} let called = false; mw({ method: 'GET', path: '/me', headers: { authorization: 'Bearer t_fake' }, body: null }, res, () => { called = true; }); assert.equal(res.statusCode, 401); assert.deepStrictEqual(res.body, { error: { code: 'UNAUTHORIZED', message: 'invalid token' } }); assert.equal(called, false);`,
        },
        {
          name: 'wrong scheme → authentication required',
          code: `const mw = mod.makeAuth({ x: { id: '1' } }); ${RES} let called = false; mw({ method: 'GET', path: '/me', headers: { authorization: 'Basic x' }, body: null }, res, () => { called = true; }); assert.equal(res.statusCode, 401); assert.deepStrictEqual(res.body.error.message, 'authentication required'); assert.equal(called, false);`,
        },
      ],
      hints: [
        'Two failure tiers with two messages; success decorates req.user and passes on.',
        'Parse strictly: exactly two parts, scheme exactly Bearer.',
      ],
      explanation:
        'The explanation\'s worked example, from your own hands. The design beats: injected token map (testable, swappable), strict parsing, two bland-but-distinct 401s, and the all-important decoration `req.user = user` — the single line the entire authorization story downstream depends on.',
    }),
    codeEx({
      slug: 'require-role-mw',
      title: 'The authorization guard',
      prompt: code`
        Export \`requireRole(role)\` — a factory returning middleware:
        - \`req.user\` missing (no auth ran, or it failed open) → \`401\` with \`{ error: { code: 'UNAUTHORIZED', message: 'authentication required' } }\`
        - \`req.user.role !== role\` → \`403\` with \`{ error: { code: 'FORBIDDEN', message: 'requires role <role>' } }\`
        - matching role → \`next()\`.
      ` + CONV,
      difficulty: 2,
      starter: "export function requireRole(role) {\n  return (req, res, next) => {\n    // your code here\n  };\n}\n",
      solution: code`
        export function requireRole(role) {
          return (req, res, next) => {
            if (!req.user) {
              return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'authentication required' } });
            }
            if (req.user.role !== role) {
              return res.status(403).json({ error: { code: 'FORBIDDEN', message: \`requires role \${role}\` } });
            }
            next();
          };
        }
      `,
      tests: [
        {
          name: 'matching role passes',
          code: `assert.equal(typeof mod.requireRole, 'function', 'export requireRole'); const mw = mod.requireRole('admin'); ${RES} let called = false; mw({ user: { id: '1', role: 'admin' }, headers: {}, body: null }, res, () => { called = true; }); assert.equal(called, true); assert.equal(res.body, undefined);`,
        },
        {
          name: 'wrong role → 403 with role in message',
          code: `const mw = mod.requireRole('admin'); ${RES} let called = false; mw({ user: { id: '2', role: 'user' }, headers: {}, body: null }, res, () => { called = true; }); assert.equal(res.statusCode, 403); assert.deepStrictEqual(res.body, { error: { code: 'FORBIDDEN', message: 'requires role admin' } }); assert.equal(called, false);`,
        },
        {
          name: 'no user at all → 401, not 403',
          code: `const mw = mod.requireRole('admin'); ${RES} let called = false; mw({ headers: {}, body: null }, res, () => { called = true; }); assert.equal(res.statusCode, 401); assert.equal(called, false);`,
        },
      ],
      hints: [
        'Two guards in order: identity missing (401), then permission missing (403).',
        'The factory makes `requireRole(\'admin\')`, `requireRole(\'editor\')` etc. from one definition.',
      ],
      explanation:
        'The 401-then-403 ladder encodes the distinction the HTTP course drilled: no identity → 401 (authenticate and retry makes sense); known identity, insufficient role → 403 (retrying changes nothing). The defensive 401 branch also makes the guard safe even when someone mounts it without auth — it fails CLOSED.',
    }),
    codeEx({
      slug: 'require-any-role-mw',
      title: 'Multiple acceptable roles',
      prompt: `Export \`requireAnyRole(roles)\` (an array) — like requireRole but passing when \`req.user.role\` is ANY of the listed roles. Missing user → \`401\` (same body as before); role not in the list → \`403\` with \`{ error: { code: 'FORBIDDEN', message: 'requires one of: <roles joined by ", ">' } }\`.${CONV}`,
      difficulty: 2,
      starter: 'export function requireAnyRole(roles) {\n  return (req, res, next) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function requireAnyRole(roles) {
          return (req, res, next) => {
            if (!req.user) {
              return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'authentication required' } });
            }
            if (!roles.includes(req.user.role)) {
              return res.status(403).json({
                error: { code: 'FORBIDDEN', message: \`requires one of: \${roles.join(', ')}\` },
              });
            }
            next();
          };
        }
      `,
      tests: [
        {
          name: 'any listed role passes',
          code: `assert.equal(typeof mod.requireAnyRole, 'function', 'export requireAnyRole'); const mw = mod.requireAnyRole(['admin', 'moderator']); ${RES} let called = false; mw({ user: { role: 'moderator' }, headers: {} }, res, () => { called = true; }); assert.equal(called, true);`,
        },
        {
          name: 'unlisted role → 403 listing the options',
          code: `const mw = mod.requireAnyRole(['admin', 'moderator']); ${RES} let called = false; mw({ user: { role: 'user' }, headers: {} }, res, () => { called = true; }); assert.equal(res.statusCode, 403); assert.deepStrictEqual(res.body, { error: { code: 'FORBIDDEN', message: 'requires one of: admin, moderator' } });`,
        },
        {
          name: 'no user → 401',
          code: `const mw = mod.requireAnyRole(['admin']); ${RES} let called = false; mw({ headers: {} }, res, () => { called = true; }); assert.equal(res.statusCode, 401);`,
        },
      ],
      hints: ["Same two rejections as requireRole: no user is 401, a user without a listed role is 403.", 'Swap the equality for roles.includes; join the list into the message.'],
      explanation:
        'The generalization costs two tokens (`includes` for `===`) because the single-role version was already well-factored. Role lists appear the moment real orgs do ("admins OR moderators can delete comments") — and note `requireRole(r)` could now be defined as `requireAnyRole([r])`.',
    }),
    quiz({
      slug: 'quiz-www-authenticate',
      prompt: 'Strictly by the HTTP spec, a 401 response SHOULD also carry which header?',
      options: [
        '`Retry-After`',
        "`WWW-Authenticate`, naming the scheme the server expects (e.g. Bearer)",
        '`Authorization`, echoing back the scheme the client should send next time',
        '`Location`',
      ],
      answer: 1,
      explanation:
        '401 is formally a challenge: "authenticate like THIS and retry", with WWW-Authenticate naming the scheme. Browser Basic-auth popups are triggered by exactly this header. JSON APIs are often lax about it (clients know the scheme from the docs), but spec-complete APIs — and some strict clients — care.',
    }),
    fnEx({
      slug: 'public-session-view',
      title: 'Serialize a session safely',
      prompt:
        "Export `sessionToPublic(session)` — given `{ token, userId, role, expiresAt }`, return ONLY `{ userId, role, expiresAt }`. The token must never appear (this is what `GET /me/session` may show).",
      fn: 'sessionToPublic',
      cases: [
        { args: [{ token: 'SECRET', userId: 'u1', role: 'admin', expiresAt: 999 }], expect: { userId: 'u1', role: 'admin', expiresAt: 999 } },
        { args: [{ token: 't2', userId: 'u2', role: 'viewer', expiresAt: 5 }], expect: { userId: 'u2', role: 'viewer', expiresAt: 5 } },
      ],
      difficulty: 1,
      starter: 'export function sessionToPublic(session) {\n  // your code here\n}\n',
      solution: code`
        export function sessionToPublic(session) {
          return { userId: session.userId, role: session.role, expiresAt: session.expiresAt };
        }
      `,
      hints: ['Allow-list projection — three explicit reads.'],
      explanation:
        'The userToPublic discipline applied to auth data: an endpoint that shows "your session expires at..." must never echo the credential itself (the viewer already HAS it; a cross-site leak of the page must not). Allow-list serializers around every sensitive record, no exceptions for "internal" endpoints.',
    }),
    codeEx({
      slug: 'optional-auth-mw',
      title: 'Optional authentication',
      prompt: `Export \`makeOptionalAuth(usersByToken)\`: like makeAuth, but NEVER rejects. Valid known token → \`req.user\` = the user; anything else (missing header, malformed, unknown token) → \`req.user = null\`. ALWAYS calls \`next()\`. For endpoints that personalize when possible but work for everyone.${CONV}`,
      difficulty: 2,
      starter: 'export function makeOptionalAuth(usersByToken) {\n  return (req, res, next) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeOptionalAuth(usersByToken) {
          return (req, res, next) => {
            req.user = null;
            const value = req.headers.authorization;
            if (typeof value === 'string') {
              const parts = value.split(' ');
              if (parts.length === 2 && parts[0] === 'Bearer' && parts[1] !== '') {
                const user = usersByToken[parts[1]];
                if (user) req.user = user;
              }
            }
            next();
          };
        }
      `,
      tests: [
        {
          name: 'valid token → user attached',
          code: `assert.equal(typeof mod.makeOptionalAuth, 'function', 'export makeOptionalAuth'); const mw = mod.makeOptionalAuth({ t1: { id: '1', name: 'Ada' } }); const req = { headers: { authorization: 'Bearer t1' } }; ${RES} let called = false; mw(req, res, () => { called = true; }); assert.equal(called, true); assert.deepStrictEqual(req.user, { id: '1', name: 'Ada' });`,
        },
        {
          name: 'no header → user null, still next',
          code: `const mw = mod.makeOptionalAuth({}); const req = { headers: {} }; ${RES} let called = false; mw(req, res, () => { called = true; }); assert.equal(called, true); assert.equal(req.user, null); assert.equal(res.body, undefined);`,
        },
        {
          name: 'bad token → user null, still next, no 401',
          code: `const mw = mod.makeOptionalAuth({ t1: { id: '1' } }); const req = { headers: { authorization: 'Bearer wrong' } }; ${RES} let called = false; mw(req, res, () => { called = true; }); assert.equal(called, true); assert.equal(req.user, null); assert.equal(res.statusCode, 200);`,
        },
      ],
      hints: [
        'Default req.user to null FIRST, then upgrade it if everything checks out.',
        'There is no res call anywhere in this middleware.',
      ],
      explanation:
        'Same parsing, inverted policy: failure becomes `req.user = null` instead of a 401, and `next()` is unconditional. Setting the null default first means downstream code can rely on `req.user` EXISTING (as user-or-null) rather than sometimes-undefined — an explicit contract beats an implicit one. Public pages with a "logged in as..." corner run exactly this.',
    }),
    fnEx({
      slug: 'session-expired',
      title: 'Token expiry check',
      prompt:
        'Real tokens expire. Export `isExpired(session, now)` where `session` is `{ token, expiresAt }` (expiresAt: a timestamp number) and `now` is the current timestamp — `true` when `now` is at or past `expiresAt`. (The caller injects `now` — no `Date.now()` inside, which is what keeps this testable.)',
      fn: 'isExpired',
      cases: [
        { args: [{ token: 't1', expiresAt: 1000 }, 999], expect: false },
        { args: [{ token: 't1', expiresAt: 1000 }, 1000], expect: true },
        { args: [{ token: 't1', expiresAt: 1000 }, 2000], expect: true },
      ],
      difficulty: 1,
      starter: 'export function isExpired(session, now) {\n  // your code here\n}\n',
      solution: 'export function isExpired(session, now) {\n  return now >= session.expiresAt;\n}',
      hints: ['One comparison. The design content is in the signature.'],
      explanation:
        'The comparison is trivial; the SIGNATURE is the lesson: by taking `now` as a parameter instead of calling `Date.now()`, the function is pure and the boundary case (`now === expiresAt`) is testable without clock mocking. Auth middleware would call it with the real clock: `if (isExpired(session, Date.now())) return unauthorized(res)` — the impurity stays at the edge.',
    }),
    fnEx({
      slug: 'can-access-resource',
      title: 'Ownership predicate',
      prompt:
        "Export `canAccess(user, ownerId)` → `true` when the user may touch a resource owned by `ownerId`: either `user.role === 'admin'` or `user.id === ownerId`. `user` may be `null` → `false`.",
      fn: 'canAccess',
      cases: [
        { args: [{ id: '1', role: 'user' }, '1'], expect: true },
        { args: [{ id: '2', role: 'user' }, '1'], expect: false },
        { args: [{ id: '2', role: 'admin' }, '1'], expect: true },
        { args: [null, '1'], expect: false },
      ],
      difficulty: 2,
      starter: 'export function canAccess(user, ownerId) {\n  // your code here\n}\n',
      solution: code`
        export function canAccess(user, ownerId) {
          if (!user) return false;
          return user.role === 'admin' || user.id === ownerId;
        }
      `,
      hints: ['Null guard, then admin-or-owner in one || expression.', "return user != null && (user.role === 'admin' || user.id === ownerId);"],
      explanation:
        'Admin-or-owner is the most common authorization rule in CRUD apps ("you can edit YOUR profile; admins can edit any"). Keeping it a pure predicate — no req, no res — means the same rule guards the API, filters lists, and decides whether the UI shows an Edit button.',
    }),
    quiz({
      slug: 'quiz-optional-auth-usecase',
      prompt: 'Which endpoint genuinely wants OPTIONAL auth (attach the user if possible, never reject)?',
      options: [
        '`DELETE /users/:id`',
        'A public article page that shows "liked by you" to a logged-in viewer',
        '`GET /admin/reports`',
        'The login endpoint itself, which must accept anonymous and signed-in callers alike',
      ],
      answer: 1,
      explanation:
        'Public content with personalization sprinkled on top is the optional-auth habitat: anonymous visitors get the article, authenticated ones get it personalized. Anything that MUTATES or exposes private data wants mandatory auth — optional auth on a DELETE would mean "delete things, logged in or not".',
    }),
    quiz({
      slug: 'quiz-least-privilege',
      prompt: 'A new `/reports` endpoint could be guarded with `requireAnyRole([\'admin\'])` or `requireAnyRole([\'admin\', \'editor\', \'viewer\'])` — nobody is sure who needs it yet. Which default is right, and why?',
      options: [
        'The broad list — it avoids blocking colleagues while the requirements settle',
        "The narrow list: granting access later is easy, revoking it is slow",
        'No guard until requirements are clear',
        'Whichever is alphabetically first',
      ],
      answer: 1,
      explanation:
        'The failure modes are asymmetric: too-narrow produces a support ticket and a one-line PR; too-broad produces quiet data exposure you may never detect. Start closed, open on demand. (Option 3 — shipping unguarded "temporarily" — is how most real data leaks start.)',
    }),
    outputEx({
      slug: 'output-role-rank',
      difficulty: 2,
      code: code`
        const rank = { viewer: 1, editor: 2, admin: 3 };
        const user = { name: 'Bob', role: 'editor' };
        console.log(rank[user.role]);
        console.log(rank[user.role] >= rank.viewer);
        console.log(rank[user.role] >= rank.admin);
        console.log(rank['intruder'] >= rank.viewer);
      `,
      hints: ['What does rank of an unknown role evaluate to, and how does >= treat it?'],
      explanation:
        'Hierarchical roles become numbers so "at least editor" is a `>=`. The last line is the security-relevant one: an unknown role looks up `undefined`, and `undefined >= 1` is `false` — the comparison fails CLOSED. Accidental, but worth making deliberate with an explicit check, as the next exercise does.',
    }),
    fnEx({
      slug: 'has-at-least-role',
      title: 'Role hierarchy predicate',
      prompt:
        "Export `hasAtLeastRole(user, required)` with hierarchy viewer(1) < editor(2) < admin(3): `true` when the user's role ranks at or above the required role. `null` user, unknown user role, or unknown required role → `false`.",
      fn: 'hasAtLeastRole',
      cases: [
        { args: [{ role: 'editor' }, 'viewer'], expect: true },
        { args: [{ role: 'editor' }, 'admin'], expect: false },
        { args: [{ role: 'admin' }, 'admin'], expect: true },
        { args: [null, 'viewer'], expect: false },
        { args: [{ role: 'superuser' }, 'viewer'], expect: false },
      ],
      difficulty: 2,
      starter: 'export function hasAtLeastRole(user, required) {\n  // your code here\n}\n',
      solution: code`
        export function hasAtLeastRole(user, required) {
          const rank = { viewer: 1, editor: 2, admin: 3 };
          if (!user) return false;
          const have = rank[user.role];
          const need = rank[required];
          if (have === undefined || need === undefined) return false;
          return have >= need;
        }
      `,
      hints: [
        'A rank table plus explicit undefined checks for both lookups.',
        'Unknown roles must fail closed — explicitly, not by luck.',
      ],
      explanation:
        "The output exercise showed unknown roles failing closed by accident of NaN-ish comparison; this version makes the policy explicit and readable. Hierarchies ('editor can do everything a viewer can') beat enumerating role lists on every route — `requireAnyRole(['admin','editor','viewer'])` becomes `atLeast('viewer')` — but only when the hierarchy is genuinely linear.",
    }),
    fnEx({
      slug: 'mask-token',
      title: 'Mask a token for logs',
      prompt:
        "Export `maskToken(token)` — keep the first 4 characters and replace the rest with `'***'`: `'t_abc123xyz'` → `'t_ab***'`. Tokens of length 4 or less → `'***'` entirely. Not a string → `'***'`.",
      fn: 'maskToken',
      cases: [
        { args: ['t_abc123xyz'], expect: 't_ab***' },
        { args: ['abcd'], expect: '***' },
        { args: ['ab'], expect: '***' },
        { args: [null], expect: '***' },
      ],
      difficulty: 2,
      starter: 'export function maskToken(token) {\n  // your code here\n}\n',
      solution: code`
        export function maskToken(token) {
          if (typeof token !== 'string' || token.length <= 4) return '***';
          return token.slice(0, 4) + '***';
        }
      `,
      hints: ['Type/length guard first, then slice(0, 4) + the mask.', "if (typeof token !== 'string' || token.length <= 4) return '***'; return token.slice(0, 4) + '***';"],
      explanation:
        'A 4-character prefix is enough to tell WHICH token appeared in a debug log ("was it the staging key or the prod key?") while being useless for replay. Masking short tokens entirely avoids the degenerate case where the prefix IS most of the secret. This belongs in any logging path that touches credentials.',
    }),
    codeEx({
      slug: 'api-key-auth-mw',
      title: 'API-key authentication',
      prompt: code`
        Not everything is Bearer. Export \`makeApiKeyAuth(validKeys)\` (an array of accepted key strings). The middleware reads the \`x-api-key\` header (lowercase key):
        - missing or not in the list → \`401\` \`{ error: { code: 'UNAUTHORIZED', message: 'valid api key required' } }\`
        - valid → set \`req.apiKey\` to the key and call \`next()\`.
      ` + CONV,
      difficulty: 2,
      starter: 'export function makeApiKeyAuth(validKeys) {\n  return (req, res, next) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeApiKeyAuth(validKeys) {
          return (req, res, next) => {
            const key = req.headers['x-api-key'];
            if (typeof key !== 'string' || !validKeys.includes(key)) {
              return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'valid api key required' } });
            }
            req.apiKey = key;
            next();
          };
        }
      `,
      tests: [
        {
          name: 'valid key passes and is attached',
          code: `assert.equal(typeof mod.makeApiKeyAuth, 'function', 'export makeApiKeyAuth'); const mw = mod.makeApiKeyAuth(['k_live_1', 'k_test_2']); const req = { method: 'GET', path: '/v1/data', headers: { 'x-api-key': 'k_test_2' }, body: null }; ${RES} let called = false; mw(req, res, () => { called = true; }); assert.equal(called, true); assert.equal(req.apiKey, 'k_test_2');`,
        },
        {
          name: 'missing key → 401',
          code: `const mw = mod.makeApiKeyAuth(['k1']); ${RES} let called = false; mw({ method: 'GET', path: '/v1/data', headers: {}, body: null }, res, () => { called = true; }); assert.equal(res.statusCode, 401); assert.equal(called, false);`,
        },
        {
          name: 'unknown key → 401',
          code: `const mw = mod.makeApiKeyAuth(['k1']); ${RES} let called = false; mw({ method: 'GET', path: '/v1/data', headers: { 'x-api-key': 'k_wrong' }, body: null }, res, () => { called = true; }); assert.equal(res.statusCode, 401); assert.equal(called, false);`,
        },
      ],
      hints: ["Read req.headers['x-api-key'] and check it against the list with includes.", 'Same gatekeeper shape as makeAuth with a different header and lookup.'],
      explanation:
        'API keys are the machine-to-machine sibling of Bearer tokens: no user, no session — the KEY is the identity (of a client application), which is why the decoration is `req.apiKey` rather than `req.user`. Stripe, SendGrid, and most data APIs authenticate exactly this way. Note how little changed from makeAuth: header name, lookup, decoration. The shape is the knowledge.',
    }),
    codeEx({
      slug: 'require-verified-mw',
      title: 'Attribute-based guard',
      prompt: `Export \`requireVerified(req, res, next)\` — roles are not the only gate. No \`req.user\` → \`401\` (standard body \`{ error: { code: 'UNAUTHORIZED', message: 'authentication required' } }\`); user present but \`req.user.verified !== true\` → \`403\` \`{ error: { code: 'FORBIDDEN', message: 'email verification required' } }\`; verified → \`next()\`.${CONV}`,
      difficulty: 2,
      starter: 'export function requireVerified(req, res, next) {\n  // your code here\n}\n',
      solution: code`
        export function requireVerified(req, res, next) {
          if (!req.user) {
            return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'authentication required' } });
          }
          if (req.user.verified !== true) {
            return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'email verification required' } });
          }
          next();
        }
      `,
      tests: [
        {
          name: 'verified user passes',
          code: `assert.equal(typeof mod.requireVerified, 'function', 'export requireVerified'); ${RES} let called = false; mod.requireVerified({ user: { id: '1', verified: true }, headers: {} }, res, () => { called = true; }); assert.equal(called, true);`,
        },
        {
          name: 'unverified → 403',
          code: `${RES} let called = false; mod.requireVerified({ user: { id: '1', verified: false }, headers: {} }, res, () => { called = true; }); assert.equal(res.statusCode, 403); assert.deepStrictEqual(res.body, { error: { code: 'FORBIDDEN', message: 'email verification required' } });`,
        },
        {
          name: 'missing verified field treated as unverified',
          code: `${RES} let called = false; mod.requireVerified({ user: { id: '1' }, headers: {} }, res, () => { called = true; }); assert.equal(res.statusCode, 403);`,
        },
        {
          name: 'no user → 401',
          code: `${RES} let called = false; mod.requireVerified({ headers: {} }, res, () => { called = true; }); assert.equal(res.statusCode, 401);`,
        },
      ],
      hints: [
        'The 401/403 ladder again; the permission predicate is an attribute, not a role.',
        '`!== true` makes a MISSING flag fail closed — test 3 checks exactly that.',
      ],
      explanation:
        'Authorization is any predicate over the authenticated identity: role, ownership, a verified flag, plan tier, feature flag. The strict `!== true` (rather than falsy-checking or `=== false`) means an absent field denies — new user objects are locked until something explicitly verifies them. Guards that fail closed survive schema drift; guards that fail open become incident reports.',
    }),
    codeEx({
      slug: 'ownership-guard-mw',
      title: 'Challenge: ownership guard',
      prompt: code`
        Export \`requireSelfOrAdmin(req, res, next)\` guarding routes like \`PATCH /users/:id\`:
        - no \`req.user\` → \`401\` \`{ error: { code: 'UNAUTHORIZED', message: 'authentication required' } }\`
        - \`req.user.role === 'admin'\` → \`next()\` (admins touch anything)
        - otherwise \`req.user.id === req.params.id\` → \`next()\`; else \`403\` \`{ error: { code: 'FORBIDDEN', message: 'you may only modify your own account' } }\`.
      ` + CONV,
      difficulty: 3,
      starter: 'export function requireSelfOrAdmin(req, res, next) {\n  // your code here\n}\n',
      solution: code`
        export function requireSelfOrAdmin(req, res, next) {
          if (!req.user) {
            return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'authentication required' } });
          }
          if (req.user.role === 'admin' || req.user.id === req.params.id) {
            return next();
          }
          res.status(403).json({ error: { code: 'FORBIDDEN', message: 'you may only modify your own account' } });
        }
      `,
      tests: [
        {
          name: 'owner passes',
          code: `assert.equal(typeof mod.requireSelfOrAdmin, 'function', 'export requireSelfOrAdmin'); ${RES} let called = false; mod.requireSelfOrAdmin({ user: { id: '7', role: 'user' }, params: { id: '7' }, headers: {} }, res, () => { called = true; }); assert.equal(called, true); assert.equal(res.body, undefined);`,
        },
        {
          name: 'admin passes for anyone',
          code: `${RES} let called = false; mod.requireSelfOrAdmin({ user: { id: '1', role: 'admin' }, params: { id: '7' }, headers: {} }, res, () => { called = true; }); assert.equal(called, true);`,
        },
        {
          name: 'other user → 403',
          code: `${RES} let called = false; mod.requireSelfOrAdmin({ user: { id: '2', role: 'user' }, params: { id: '7' }, headers: {} }, res, () => { called = true; }); assert.equal(res.statusCode, 403); assert.deepStrictEqual(res.body, { error: { code: 'FORBIDDEN', message: 'you may only modify your own account' } }); assert.equal(called, false);`,
        },
        {
          name: 'unauthenticated → 401',
          code: `${RES} let called = false; mod.requireSelfOrAdmin({ params: { id: '7' }, headers: {} }, res, () => { called = true; }); assert.equal(res.statusCode, 401); assert.equal(called, false);`,
        },
      ],
      hints: [
        'Three-rung ladder: 401 (no identity), pass (admin or owner), 403.',
        'The owner check compares req.user.id to req.params.id — both strings.',
      ],
      explanation:
        'The canAccess predicate wearing its middleware uniform: identity from `req.user` (upstream auth), target from `req.params.id` (the router), decision by comparing the two. This is the guard whose ABSENCE is the #1 API vulnerability class (IDOR / broken object-level authorization): without it, any logged-in user can PATCH any `/users/:id` by changing the number.',
    }),
    codeEx({
      slug: 'protected-endpoint',
      title: 'Challenge: assemble a protected endpoint',
      prompt: code`
        Compose the whole stack WITHOUT runChain — by hand. Export \`makeAdminOnlyDelete(usersByToken, store)\`:
        a single handler \`(req, res)\` for \`DELETE /users/:id\` that performs, in order:
        1. Authentication (same rules/bodies as makeAuth: malformed → 401 'authentication required'; unknown token → 401 'invalid token').
        2. Authorization: the authenticated user's role must be \`'admin'\` → else \`403\` \`{ error: { code: 'FORBIDDEN', message: 'requires role admin' } }\`.
        3. The delete: \`store.delete(req.params.id)\` — deleted → \`204\` (no body); missing → \`404\` \`{ error: { code: 'NOT_FOUND', message: 'user <id> not found' } }\`.
      ` + CONV,
      difficulty: 3,
      starter: 'export function makeAdminOnlyDelete(usersByToken, store) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeAdminOnlyDelete(usersByToken, store) {
          return (req, res) => {
            const value = req.headers.authorization;
            const parts = typeof value === 'string' ? value.split(' ') : [];
            if (parts.length !== 2 || parts[0] !== 'Bearer' || parts[1] === '') {
              return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'authentication required' } });
            }
            const user = usersByToken[parts[1]];
            if (!user) {
              return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'invalid token' } });
            }
            if (user.role !== 'admin') {
              return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'requires role admin' } });
            }
            if (!store.delete(req.params.id)) {
              return res.status(404).json({
                error: { code: 'NOT_FOUND', message: \`user \${req.params.id} not found\` },
              });
            }
            res.status(204);
          };
        }
      `,
      tests: [
        {
          name: 'admin deletes successfully',
          code: `assert.equal(typeof mod.makeAdminOnlyDelete, 'function', 'export makeAdminOnlyDelete'); const store = new Map([['7', { id: '7' }]]); const h = mod.makeAdminOnlyDelete({ t_admin: { id: '1', role: 'admin' } }, store); ${RES} h({ method: 'DELETE', path: '/users/7', params: { id: '7' }, headers: { authorization: 'Bearer t_admin' }, body: null }, res); assert.equal(res.statusCode, 204); assert.equal(res.body, undefined); assert.equal(store.size, 0);`,
        },
        {
          name: 'no token → 401, nothing deleted',
          code: `const store = new Map([['7', { id: '7' }]]); const h = mod.makeAdminOnlyDelete({}, store); ${RES} h({ method: 'DELETE', path: '/users/7', params: { id: '7' }, headers: {}, body: null }, res); assert.equal(res.statusCode, 401); assert.equal(store.size, 1);`,
        },
        {
          name: 'non-admin → 403, nothing deleted',
          code: `const store = new Map([['7', { id: '7' }]]); const h = mod.makeAdminOnlyDelete({ t_bob: { id: '2', role: 'user' } }, store); ${RES} h({ method: 'DELETE', path: '/users/7', params: { id: '7' }, headers: { authorization: 'Bearer t_bob' }, body: null }, res); assert.equal(res.statusCode, 403); assert.equal(store.size, 1);`,
        },
        {
          name: 'admin, missing target → 404',
          code: `const h = mod.makeAdminOnlyDelete({ t_admin: { id: '1', role: 'admin' } }, new Map()); ${RES} h({ method: 'DELETE', path: '/users/9', params: { id: '9' }, headers: { authorization: 'Bearer t_admin' }, body: null }, res); assert.equal(res.statusCode, 404);`,
        },
      ],
      hints: [
        'Four early-return gates: malformed auth, unknown token, wrong role, missing target — then the 204.',
        'Every rejection must leave the store untouched; only the final gate mutates.',
      ],
      explanation:
        'Authenticate → authorize → act, flattened into one function so you can SEE the full gauntlet a protected request walks: 401, 401, 403, 404, then finally 204. Writing it inline once makes the middleware version (`runChain([auth, requireRole(\'admin\')], removeHandler)`) feel earned rather than magical — it is this exact function, factored into reusable pieces. Note every rejecting branch leaves the store untouched: guards precede mutations, always.',
    }),
  ]
);

// ---------- Lesson: routing ----------

const routingLesson = lesson(
  'routing',
  'Routing: Patterns to Handlers',
  `
## The dispatcher

A router answers one question per request: *which handler, and with which params?* Patterns like \`/users/:id\` make that a segment-matching problem:

\`\`\`js
function matchRoute(pattern, path) {
  const ps = pattern.split('/').filter(Boolean);   // ['users', ':id']
  const xs = path.split('/').filter(Boolean);      // ['users', '42']
  if (ps.length !== xs.length) return null;        // different shapes → no match
  const params = {};
  for (let i = 0; i < ps.length; i++) {
    if (ps[i].startsWith(':')) {
      params[ps[i].slice(1)] = xs[i];              // capture ':id' → { id: '42' }
    } else if (ps[i] !== xs[i]) {
      return null;                                 // literal mismatch → no match
    }
  }
  return params;                                   // {} means "matched, no captures"
}
\`\`\`

Walk through \`matchRoute('/users/:id', '/users/42')\`: both split to two segments; \`'users'\` matches literally; \`':id'\` is a parameter segment so it **captures** instead of comparing — \`params.id = '42'\`. Return value semantics matter: an object (possibly empty!) means **matched**; \`null\` means **no match**. Never confuse \`{}\` with \`null\` here — \`'/health'\` vs \`'/health'\` matches with zero captures.

The router itself is then just: walk a route table in order, first match wins, set \`req.params\`, call the handler; nothing matched → 404.

### Common mistakes

- Checking \`if (match)\` — \`{}\` is truthy so this works, but \`if (match !== null)\` says what you mean.
- Forgetting first-match-wins: register \`/users/new\` BEFORE \`/users/:id\`, or \`new\` becomes an id.
- Comparing paths with the query string still attached — strip it before matching.
`,
  [
    quiz({
      slug: 'quiz-route-order',
      prompt: 'Routes registered in order: `/users/:id`, then `/users/new`. A request for `/users/new` arrives. What happens?',
      options: [
        'The router picks the more specific route automatically, wherever it is defined',
        "`/users/:id` matches first with `id = 'new'`; the other route is unreachable",
        'An ambiguity error at startup',
        'Both handlers run',
      ],
      answer: 1,
      explanation:
        "Simple routers (including Express) walk the table top-down and stop at the first match; `:id` happily captures the string 'new'. The rule of thumb: register literal routes before parameterized ones that could swallow them. (The handler then 404s looking up a user with id 'new' — a confusing bug to trace.)",
    }),
    quiz({
      slug: 'quiz-empty-params',
      prompt: 'What should `matchRoute(\'/health\', \'/health\')` return, and why does it matter?',
      options: [
        '`null` — nothing was captured, so there is nothing to put in params',
        '`true`',
        '`{}`: it matched with no captures; `null` means "did not match"',
        "`{ health: 'health' }`",
      ],
      answer: 2,
      explanation:
        'The return value carries two signals: matched-or-not, and the captures. `{}` vs `null` keeps them distinct — a route with no parameters still matches. Collapsing both into falsy values is how routers break on exactly the simplest routes.',
    }),
    outputEx({
      slug: 'output-segment-match',
      code: code`
        const pattern = ['users', ':id', 'posts'];
        const path = ['users', '42', 'posts'];
        const params = {};
        let matched = pattern.length === path.length;
        for (let i = 0; i < pattern.length && matched; i++) {
          if (pattern[i].startsWith(':')) {
            params[pattern[i].slice(1)] = path[i];
          } else if (pattern[i] !== path[i]) {
            matched = false;
          }
        }
        console.log(matched);
        console.log(params.id);
        console.log(Object.keys(params).length);
      `,
      explanation:
        'The matching loop over pre-split segments: literals must equal, `:`-segments capture. Here everything lines up — matched is true, `:id` captured `\'42\'`, and exactly one capture exists. Change `\'posts\'` to `\'comments\'` in either array and matched flips to false.',
    }),
    fnEx({
      slug: 'is-param-segment',
      title: 'Spot the parameter',
      prompt: "Export `isParamSegment(segment)` → `true` when the segment starts with `':'` (like `':id'`), else `false`.",
      fn: 'isParamSegment',
      cases: [
        { args: [':id'], expect: true },
        { args: ['users'], expect: false },
        { args: [':userId'], expect: true },
        { args: [''], expect: false },
      ],
      difficulty: 1,
      starter: 'export function isParamSegment(segment) {\n  // your code here\n}\n',
      solution: "export function isParamSegment(segment) {\n  return segment.startsWith(':');\n}",
      hints: ['One startsWith call.'],
      explanation:
        'Trivial alone, but naming the predicate pays in the matcher: `if (isParamSegment(ps[i]))` reads as the rule it implements. Tiny named predicates are how non-trivial algorithms stay legible.',
    }),
    fnEx({
      slug: 'segments-of-pattern',
      title: 'Split a pattern',
      prompt: "Export `segmentsOf(pathOrPattern)` splitting on `'/'` and dropping empty strings: `'/users/:id/'` → `['users', ':id']`; `'/'` → `[]`.",
      fn: 'segmentsOf',
      cases: [
        { args: ['/users/:id/'], expect: ['users', ':id'] },
        { args: ['/'], expect: [] },
        { args: ['/a/b/c'], expect: ['a', 'b', 'c'] },
      ],
      difficulty: 1,
      starter: 'export function segmentsOf(pathOrPattern) {\n  // your code here\n}\n',
      solution: "export function segmentsOf(pathOrPattern) {\n  return pathOrPattern.split('/').filter((s) => s !== '');\n}",
      hints: ['split + filter — leading AND trailing slashes produce empties.'],
      explanation:
        'Filtering empties makes the matcher immune to trailing-slash differences for free: `/users/` and `/users` produce identical segment arrays, so they match the same routes. One normalization, placed early, deletes a whole category of 404 bug reports.',
    }),
    fnEx({
      slug: 'match-route',
      title: 'The matcher',
      prompt: code`
        Export \`matchRoute(pattern, path)\`:
        - Split both into non-empty segments; different lengths → \`null\`.
        - Walk the segments: a pattern segment starting with \`':'\` captures the path segment under its name (without the colon); any other segment must be equal, else \`null\`.
        - Matched → return the params object (\`{}\` when the pattern had no captures).
        \`matchRoute('/users/:id', '/users/42')\` → \`{ id: '42' }\`; \`matchRoute('/health', '/health')\` → \`{}\`; \`matchRoute('/users/:id', '/posts/42')\` → \`null\`.
      `,
      fn: 'matchRoute',
      cases: [
        { args: ['/users/:id', '/users/42'], expect: { id: '42' } },
        { args: ['/health', '/health'], expect: {} },
        { args: ['/users/:id', '/posts/42'], expect: null },
        { args: ['/users/:id', '/users'], expect: null },
        { args: ['/posts/:postId/comments/:id', '/posts/10/comments/5'], expect: { postId: '10', id: '5' } },
        { args: ['/users/:id', '/users/42/posts'], expect: null },
        { args: ['/users/:id/', '/users/42'], expect: { id: '42' } },
      ],
      difficulty: 3,
      starter: 'export function matchRoute(pattern, path) {\n  // your code here\n}\n',
      solution: code`
        export function matchRoute(pattern, path) {
          const ps = pattern.split('/').filter((s) => s !== '');
          const xs = path.split('/').filter((s) => s !== '');
          if (ps.length !== xs.length) return null;
          const params = {};
          for (let i = 0; i < ps.length; i++) {
            if (ps[i].startsWith(':')) {
              params[ps[i].slice(1)] = xs[i];
            } else if (ps[i] !== xs[i]) {
              return null;
            }
          }
          return params;
        }
      `,
      hints: [
        'Length check first — it rules out most non-matches instantly.',
        'Inside the loop: capture or compare, nothing else.',
        'Return the object even when empty; null ONLY for a failed match.',
      ],
      explanation:
        'The core algorithm of every router you have ever used, in a dozen lines: length gate, then capture-or-compare per segment. The two-signal return (object = matched + captures, null = no) is the function\'s real design content. Express compiles patterns to regexes for speed, but the SEMANTICS are exactly these segments.',
    }),
    fnEx({
      slug: 'path-for-pattern',
      title: 'The reverse: build a path',
      prompt:
        "Export `pathFor(pattern, params)` substituting params INTO a pattern: `pathFor('/users/:id/posts/:postId', { id: '4', postId: '9' })` → `'/users/4/posts/9'`. A parameter missing from `params` → return `null`. Extra params are ignored.",
      fn: 'pathFor',
      cases: [
        { args: ['/users/:id/posts/:postId', { id: '4', postId: '9' }], expect: '/users/4/posts/9' },
        { args: ['/health', {}], expect: '/health' },
        { args: ['/users/:id', {}], expect: null },
        { args: ['/users/:id', { id: '7', extra: 'x' }], expect: '/users/7' },
      ],
      difficulty: 2,
      starter: 'export function pathFor(pattern, params) {\n  // your code here\n}\n',
      solution: code`
        export function pathFor(pattern, params) {
          const segments = pattern.split('/').filter((s) => s !== '');
          const out = [];
          for (const seg of segments) {
            if (seg.startsWith(':')) {
              const value = params[seg.slice(1)];
              if (value === undefined) return null;
              out.push(value);
            } else {
              out.push(seg);
            }
          }
          return '/' + out.join('/');
        }
      `,
      hints: [
        'Walk the pattern segments, substituting the : ones from params.',
        'A missing param is a hard null — half-built paths are worse than none.',
      ],
      explanation:
        'matchRoute run backwards: patterns are a two-way street (parse paths in, generate links out), and client code uses exactly this to build URLs without string concatenation typos. Failing hard (null) on a missing param beats emitting `/users/undefined` — a string you WILL otherwise meet in production logs.',
    }),
    fnEx({
      slug: 'strip-prefix',
      title: 'Mount-point prefix',
      prompt:
        "Routers get mounted under prefixes (all API routes under `/api`). Export `stripPrefix(prefix, path)`: when `path` starts with the prefix at a segment boundary, return the rest (at least `'/'`); otherwise `null`. `stripPrefix('/api', '/api/users')` → `'/users'`; `stripPrefix('/api', '/api')` → `'/'`; `stripPrefix('/api', '/apiary')` → `null`.",
      fn: 'stripPrefix',
      cases: [
        { args: ['/api', '/api/users'], expect: '/users' },
        { args: ['/api', '/api'], expect: '/' },
        { args: ['/api', '/apiary'], expect: null },
        { args: ['/api', '/users'], expect: null },
      ],
      difficulty: 2,
      starter: 'export function stripPrefix(prefix, path) {\n  // your code here\n}\n',
      solution: code`
        export function stripPrefix(prefix, path) {
          if (path === prefix) return '/';
          if (path.startsWith(prefix + '/')) {
            return path.slice(prefix.length);
          }
          return null;
        }
      `,
      hints: [
        "Two positive cases: exact equality, or startsWith(prefix + '/').",
        "The '/apiary' trap is why you must NOT just use startsWith(prefix).",
      ],
      explanation:
        'The `\'/apiary\'` case is the teeth: naive `startsWith(\'/api\')` matches it, leaking unrelated routes into your API router. Requiring the prefix to end at a segment boundary (`prefix + \'/\'` or exact match) is the correct rule — the same one Express applies when you `app.use(\'/api\', router)`.',
    }),
    fnEx({
      slug: 'route-decision',
      title: '404 or 405?',
      prompt: code`
        Export \`routeDecision(routes, method, path)\` where \`routes\` is an array of \`{ method, pattern }\` (no handlers — just the table). Walk IN ORDER:
        - First route whose method AND pattern match → \`{ index, params }\` (its array index and the captures).
        - Otherwise, if some route's PATTERN matches but with a different method → \`{ status: 405 }\` (the path exists, the verb is wrong).
        - Nothing matches at all → \`{ status: 404 }\`.
        Use matchRoute's rules for patterns (you may re-implement it internally).
      `,
      fn: 'routeDecision',
      cases: [
        { args: [[{ method: 'GET', pattern: '/users/:id' }], 'GET', '/users/4'], expect: { index: 0, params: { id: '4' } } },
        { args: [[{ method: 'GET', pattern: '/users' }, { method: 'POST', pattern: '/users' }], 'POST', '/users'], expect: { index: 1, params: {} } },
        { args: [[{ method: 'GET', pattern: '/users/:id' }], 'DELETE', '/users/4'], expect: { status: 405 } },
        { args: [[{ method: 'GET', pattern: '/users' }], 'GET', '/posts'], expect: { status: 404 } },
      ],
      difficulty: 3,
      starter: 'export function routeDecision(routes, method, path) {\n  // your code here\n}\n',
      solution: code`
        function match(pattern, path) {
          const ps = pattern.split('/').filter((s) => s !== '');
          const xs = path.split('/').filter((s) => s !== '');
          if (ps.length !== xs.length) return null;
          const params = {};
          for (let i = 0; i < ps.length; i++) {
            if (ps[i].startsWith(':')) params[ps[i].slice(1)] = xs[i];
            else if (ps[i] !== xs[i]) return null;
          }
          return params;
        }

        export function routeDecision(routes, method, path) {
          let sawPathMatch = false;
          for (let i = 0; i < routes.length; i++) {
            const params = match(routes[i].pattern, path);
            if (params === null) continue;
            if (routes[i].method === method) return { index: i, params };
            sawPathMatch = true;
          }
          return { status: sawPathMatch ? 405 : 404 };
        }
      `,
      hints: [
        'Track a boolean: did ANY pattern match the path (regardless of method)?',
        'Full match → return immediately (first match wins). Pattern-only match → remember and keep looking.',
      ],
      explanation:
        'The 404/405 distinction requires remembering partial evidence: a pattern that matched under the wrong method proves the PATH exists, so if the walk ends without a full match, 405 beats 404. One boolean carries that memory through the loop. APIs that always 404 instead are merely less helpful — this is the polish difference.',
    }),
    fnEx({
      slug: 'allowed-methods',
      title: 'The Allow header',
      prompt: code`
        A 405 response should say which methods WOULD work, in an \`Allow\` header. Export \`allowedMethods(routes, path)\` where \`routes\` is an array of \`{ method, pattern }\`. Return the methods of every route whose pattern matches \`path\` (matchRoute rules: same number of non-empty segments, \`:name\` matches any segment, literals must be equal), **deduplicated and sorted alphabetically**. Additionally, whenever \`'GET'\` is allowed, \`'HEAD'\` is allowed too (servers answer HEAD with GET's headers). No matching pattern → \`[]\`.
      `,
      fn: 'allowedMethods',
      cases: [
        { args: [[{ method: 'GET', pattern: '/users/:id' }, { method: 'DELETE', pattern: '/users/:id' }, { method: 'POST', pattern: '/users' }], '/users/4'], expect: ['DELETE', 'GET', 'HEAD'] },
        { args: [[{ method: 'POST', pattern: '/users' }, { method: 'PUT', pattern: '/users/:id' }], '/users'], expect: ['POST'] },
        { args: [[{ method: 'PATCH', pattern: '/users/:id' }, { method: 'PATCH', pattern: '/users/me' }], '/users/me'], expect: ['PATCH'] },
        { args: [[{ method: 'GET', pattern: '/health' }], '/users'], expect: [] },
        { args: [[{ method: 'GET', pattern: '/a/:x' }, { method: 'GET', pattern: '/a/:x/b' }], '/a/1/'], expect: ['GET', 'HEAD'] },
      ],
      difficulty: 2,
      starter: 'export function allowedMethods(routes, path) {\n  // your code here\n}\n',
      solution: code`
        function matches(pattern, path) {
          const ps = pattern.split('/').filter((s) => s !== '');
          const xs = path.split('/').filter((s) => s !== '');
          return ps.length === xs.length && ps.every((p, i) => p.startsWith(':') || p === xs[i]);
        }

        export function allowedMethods(routes, path) {
          const methods = new Set();
          for (const r of routes) if (matches(r.pattern, path)) methods.add(r.method);
          if (methods.has('GET')) methods.add('HEAD');
          return [...methods].sort();
        }
      `,
      hints: [
        'Only the pattern matters here, not the request method.',
        'A Set removes duplicates. Spread it into an array and call sort().',
      ],
      explanation:
        'routeDecision only needed to know that some pattern matched. The Allow header needs the full list, so you collect every method instead of stopping at the first match. Deduplicating matters because overlapping patterns (`/users/:id` and `/users/me`) can both permit PATCH. The answer for a path depends only on the route table, so the same function can serve 405 responses and `OPTIONS` requests.',
    }),
    outputEx({
      slug: 'output-pathfor-roundtrip',
      difficulty: 2,
      code: code`
        function matchIt(pattern, path) {
          const ps = pattern.split('/').filter(Boolean);
          const xs = path.split('/').filter(Boolean);
          if (ps.length !== xs.length) return null;
          const params = {};
          for (let i = 0; i < ps.length; i++) {
            if (ps[i].startsWith(':')) params[ps[i].slice(1)] = xs[i];
            else if (ps[i] !== xs[i]) return null;
          }
          return params;
        }
        const params = matchIt('/users/:id/posts/:postId', '/users/4/posts/9');
        console.log(params.id);
        console.log(params.postId);
        console.log(matchIt('/users/:id', '/users') === null);
        console.log(JSON.stringify(matchIt('/ping', '/ping')));
      `,
      hints: ['Two captures, one length mismatch, one match-with-no-captures.'],
      explanation:
        'Three behaviors of the matcher on display: multi-param capture (4 and 9), the length-mismatch null (true), and the matched-but-empty `{}` — which stringifies to `{}`, visibly distinct from null. Keep that last distinction sacred when you implement it yourself.',
    }),
    fnEx({
      slug: 'count-params',
      title: 'Count a pattern\'s captures',
      prompt: "Export `countParams(pattern)` — how many `:param` segments the pattern has: `'/posts/:postId/comments/:id'` → 2, `'/health'` → 0.",
      fn: 'countParams',
      cases: [
        { args: ['/posts/:postId/comments/:id'], expect: 2 },
        { args: ['/health'], expect: 0 },
        { args: ['/users/:id'], expect: 1 },
      ],
      difficulty: 1,
      starter: 'export function countParams(pattern) {\n  // your code here\n}\n',
      solution: "export function countParams(pattern) {\n  return pattern.split('/').filter((s) => s.startsWith(':')).length;\n}",
      hints: ['Filter the :segments, take the length.'],
      explanation:
        'A one-line metric with a design use: route tables where some pattern has 4+ captures are usually over-nested (remember the deep-nesting quiz from the REST course). Counting captures per route is a lint for URL design.',
    }),
    fnEx({
      slug: 'param-names-of',
      title: 'List a pattern\'s parameters',
      prompt: "Export `paramNames(pattern)` returning the parameter names in order: `'/posts/:postId/comments/:id'` → `['postId', 'id']`; a pattern with none → `[]`.",
      fn: 'paramNames',
      cases: [
        { args: ['/posts/:postId/comments/:id'], expect: ['postId', 'id'] },
        { args: ['/health'], expect: [] },
        { args: ['/users/:id'], expect: ['id'] },
      ],
      difficulty: 2,
      starter: 'export function paramNames(pattern) {\n  // your code here\n}\n',
      solution: code`
        export function paramNames(pattern) {
          return pattern
            .split('/')
            .filter((s) => s.startsWith(':'))
            .map((s) => s.slice(1));
        }
      `,
      hints: ['split → filter the :segments → map off the colon.', "pattern.split('/').filter((s) => s.startsWith(':')).map((s) => s.slice(1))"],
      explanation:
        'A split-filter-map pipeline answering "what will this route capture?" — useful for documentation generators and for validating that `pathFor` received every needed param before dispatch. (Empty segments need no special handling here: `\'\'` does not start with `\':\'`.)',
    }),
    fnEx({
      slug: 'is-static-pattern',
      title: 'Static or parameterized?',
      prompt: "Export `isStaticPattern(pattern)` → `true` when the pattern captures nothing (no `':'` segments): `'/users/new'` → `true`, `'/users/:id'` → `false`.",
      fn: 'isStaticPattern',
      cases: [
        { args: ['/users/new'], expect: true },
        { args: ['/users/:id'], expect: false },
        { args: ['/'], expect: true },
      ],
      difficulty: 1,
      starter: 'export function isStaticPattern(pattern) {\n  // your code here\n}\n',
      solution: "export function isStaticPattern(pattern) {\n  return !pattern.split('/').some((s) => s.startsWith(':'));\n}",
      hints: ['No segment starts with a colon — some() negated.'],
      explanation:
        'The predicate behind the route-ordering rule: static patterns should be registered (or sorted) before parameterized ones so `/users/new` is not swallowed by `/users/:id`. The next exercise turns that rule into code.',
    }),
    fnEx({
      slug: 'sort-routes-static-first',
      title: 'Order routes safely',
      prompt: code`
        Export \`sortRoutesStaticFirst(patterns)\` — given an array of pattern strings, return a NEW array with all static patterns (no ':' segments) first, then the parameterized ones, preserving the original relative order within each group (a stable partition). Do not mutate the input.
      `,
      fn: 'sortRoutesStaticFirst',
      cases: [
        { args: [['/users/:id', '/users/new', '/users', '/users/:id/posts']], expect: ['/users/new', '/users', '/users/:id', '/users/:id/posts'] },
        { args: [['/a', '/b']], expect: ['/a', '/b'] },
        { args: [[]], expect: [] },
      ],
      difficulty: 2,
      starter: 'export function sortRoutesStaticFirst(patterns) {\n  // your code here\n}\n',
      solution: code`
        export function sortRoutesStaticFirst(patterns) {
          const isStatic = (p) => !p.split('/').some((s) => s.startsWith(':'));
          return [...patterns.filter(isStatic), ...patterns.filter((p) => !isStatic(p))];
        }
      `,
      hints: ['Two filters concatenated IS a stable partition — simpler than sort with a comparator.', "[...patterns.filter((p) => !p.includes(':')), ...patterns.filter((p) => p.includes(':'))]"],
      explanation:
        'Two filter passes spliced together guarantee stability trivially (each group keeps its internal order), which `.sort` only promises if you trust the engine\'s stability and write the comparator carefully. Run your route table through this before building the router and the `/users/new`-shadowing class of bug is structurally gone.',
    }),
    fnEx({
      slug: 'patterns-overlap',
      title: 'Do two patterns collide?',
      prompt: code`
        Export \`patternsOverlap(a, b)\` → \`true\` when some concrete path could match BOTH patterns: same non-empty-segment count, and at every position the segments are compatible (equal literals, or at least one of the two is a \`:param\`).
        \`('/users/:id', '/users/new')\` → \`true\` (the path '/users/new' matches both); \`('/users/:id', '/posts/:id')\` → \`false\`; different lengths → \`false\`.
      `,
      fn: 'patternsOverlap',
      cases: [
        { args: ['/users/:id', '/users/new'], expect: true },
        { args: ['/users/:id', '/posts/:id'], expect: false },
        { args: ['/users', '/users/:id'], expect: false },
        { args: ['/a/:x/c', '/a/b/:y'], expect: true },
        { args: ['/health', '/health'], expect: true },
      ],
      difficulty: 3,
      starter: 'export function patternsOverlap(a, b) {\n  // your code here\n}\n',
      solution: code`
        export function patternsOverlap(a, b) {
          const as = a.split('/').filter((s) => s !== '');
          const bs = b.split('/').filter((s) => s !== '');
          if (as.length !== bs.length) return false;
          for (let i = 0; i < as.length; i++) {
            const aParam = as[i].startsWith(':');
            const bParam = bs[i].startsWith(':');
            if (!aParam && !bParam && as[i] !== bs[i]) return false;
          }
          return true;
        }
      `,
      hints: [
        'Mirror matchRoute, but comparing pattern to PATTERN.',
        'A position only disqualifies when BOTH sides are literals and they differ.',
      ],
      explanation:
        'A static analysis over your route table: two overlapping patterns mean registration order silently decides winners — sometimes intended (`/users/new` before `/users/:id`), sometimes a bug (two teams both claiming `/items/:id`). Running this across all pattern pairs at startup and warning on unexpected overlaps is cheap insurance frameworks like Fastify actually implement.',
    }),
    quiz({
      slug: 'quiz-router-linear',
      prompt: 'Our router checks routes one by one — O(n) per request. When does this actually matter, and what do big frameworks do?',
      options: [
        'It always matters; linear routers are unusable',
        'Irrelevant for tens of routes; huge tables use prefix trees keyed by segment',
        'Frameworks sort routes alphabetically and binary-search them on each request',
        'Routers cache every URL ever seen',
      ],
      answer: 1,
      explanation:
        'Linear scan over 40 routes is nanoseconds next to one database query — optimize it never. At hundreds of routes (large APIs, API gateways), radix/prefix trees walk the path segment by segment, eliminating whole subtrees per step; that is what Fastify\'s find-my-way does. Knowing WHERE the naive version stops being fine is the actual engineering skill.',
    }),
    quiz({
      slug: 'quiz-strip-query-first',
      prompt: 'A request URL is `/users/42?fields=name`. What must happen before `matchRoute` sees it?',
      options: [
        'Nothing — patterns account for query strings',
        "The router matches the path only; `?fields=name` is parsed into req.query",
        'The route must be registered as `/users/:id?fields=:fields` for the match to work',
        'Query strings are forbidden on parameterized routes',
      ],
      answer: 1,
      explanation:
        'Routing and query parsing are separate stages on separate components of the URL: the path picks the handler, the query parameterizes it. Feeding the raw URL to the matcher would make `\'42?fields=name\'` the captured id — a bug you can now spot on sight.',
    }),
    codeEx({
      slug: 'build-router',
      title: 'Challenge: buildRouter',
      prompt: code`
        Export \`buildRouter(routes)\` where routes is an array of \`{ method, pattern, handler }\`. Return a single dispatcher handler \`(req, res)\` that:
        1. Walks the table in order; the first route where \`route.method === req.method\` AND the pattern matches \`req.path\` wins.
        2. Sets \`req.params\` to the captured params, then calls \`route.handler(req, res)\`.
        3. No match → \`404\` with \`{ error: { code: 'NOT_FOUND', message: 'no route for <METHOD> <path>' } }\`.
        (Matching rules as in matchRoute; implement it internally or inline.)
      ` + CONV,
      difficulty: 3,
      starter: 'export function buildRouter(routes) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        function match(pattern, path) {
          const ps = pattern.split('/').filter((s) => s !== '');
          const xs = path.split('/').filter((s) => s !== '');
          if (ps.length !== xs.length) return null;
          const params = {};
          for (let i = 0; i < ps.length; i++) {
            if (ps[i].startsWith(':')) params[ps[i].slice(1)] = xs[i];
            else if (ps[i] !== xs[i]) return null;
          }
          return params;
        }

        export function buildRouter(routes) {
          return (req, res) => {
            for (const route of routes) {
              if (route.method !== req.method) continue;
              const params = match(route.pattern, req.path);
              if (params === null) continue;
              req.params = params;
              return route.handler(req, res);
            }
            res.status(404).json({
              error: { code: 'NOT_FOUND', message: \`no route for \${req.method} \${req.path}\` },
            });
          };
        }
      `,
      tests: [
        {
          name: 'dispatches with params',
          code: `assert.equal(typeof mod.buildRouter, 'function', 'export buildRouter'); const router = mod.buildRouter([
  { method: 'GET', pattern: '/users/:id', handler: (req, res) => res.status(200).json({ got: req.params.id }) },
]); ${RES} router({ method: 'GET', path: '/users/42', headers: {}, body: null }, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { got: '42' });`,
        },
        {
          name: 'method must match too',
          code: `const router = mod.buildRouter([
  { method: 'GET', pattern: '/users', handler: (req, res) => res.status(200).json({ which: 'list' }) },
  { method: 'POST', pattern: '/users', handler: (req, res) => res.status(201).json({ which: 'create' }) },
]); ${RES} router({ method: 'POST', path: '/users', headers: {}, body: null }, res); assert.equal(res.statusCode, 201); assert.deepStrictEqual(res.body, { which: 'create' });`,
        },
        {
          name: 'first match wins',
          code: `const router = mod.buildRouter([
  { method: 'GET', pattern: '/users/new', handler: (req, res) => res.status(200).json({ which: 'literal' }) },
  { method: 'GET', pattern: '/users/:id', handler: (req, res) => res.status(200).json({ which: 'param', id: req.params.id }) },
]); ${RES} router({ method: 'GET', path: '/users/new', headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { which: 'literal' });`,
        },
        {
          name: 'no match → 404 envelope',
          code: `const router = mod.buildRouter([{ method: 'GET', pattern: '/users', handler: () => {} }]); ${RES} router({ method: 'GET', path: '/nope', headers: {}, body: null }, res); assert.equal(res.statusCode, 404); assert.deepStrictEqual(res.body, { error: { code: 'NOT_FOUND', message: 'no route for GET /nope' } });`,
        },
        {
          name: 'params are fresh per dispatch',
          code: `const seen = []; const router = mod.buildRouter([{ method: 'GET', pattern: '/items/:id', handler: (req) => seen.push(req.params.id) }]); const mk = () => ({ statusCode: 200, body: undefined, status(c){ this.statusCode = c; return this; }, json(b){ this.body = b; return this; } }); router({ method: 'GET', path: '/items/1', headers: {}, body: null }, mk()); router({ method: 'GET', path: '/items/2', headers: {}, body: null }, mk()); assert.deepStrictEqual(seen, ['1', '2']);`,
        },
      ],
      hints: [
        'Method gate first (cheap), pattern match second.',
        'On a hit: assign req.params, call the handler, RETURN.',
        'The 404 sits after the loop — it runs only when nothing claimed the request.',
      ],
      explanation:
        'buildRouter + matchRoute + runChain is a working web framework core — you have now written all three. The dispatcher is just linear search with first-match-wins (test 3 proves the ordering rule from the quiz), and setting `req.params` before the handler call is the hand-off that makes every params exercise from earlier lessons work. The post-loop 404 speaks the standard envelope, so even "no route" looks like every other error.',
    }),
    codeEx({
      slug: 'router-with-chain',
      title: 'Challenge: routes with middleware',
      prompt: code`
        Real route tables attach middleware per route. Export \`buildRouterWithMiddleware(routes)\` where each route is \`{ method, pattern, middlewares, handler }\` (middlewares: possibly-empty array of \`(req, res, next)\`). Dispatch as in buildRouter, but on a match run the route's middlewares in order first — a middleware that does not call \`next\` short-circuits (the handler must not run). No route matched → the same 404 envelope as buildRouter.
      ` + CONV,
      difficulty: 3,
      starter: 'export function buildRouterWithMiddleware(routes) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        function match(pattern, path) {
          const ps = pattern.split('/').filter((s) => s !== '');
          const xs = path.split('/').filter((s) => s !== '');
          if (ps.length !== xs.length) return null;
          const params = {};
          for (let i = 0; i < ps.length; i++) {
            if (ps[i].startsWith(':')) params[ps[i].slice(1)] = xs[i];
            else if (ps[i] !== xs[i]) return null;
          }
          return params;
        }

        export function buildRouterWithMiddleware(routes) {
          return (req, res) => {
            for (const route of routes) {
              if (route.method !== req.method) continue;
              const params = match(route.pattern, req.path);
              if (params === null) continue;
              req.params = params;
              for (const mw of route.middlewares) {
                let nextCalled = false;
                mw(req, res, () => {
                  nextCalled = true;
                });
                if (!nextCalled) return;
              }
              return route.handler(req, res);
            }
            res.status(404).json({
              error: { code: 'NOT_FOUND', message: \`no route for \${req.method} \${req.path}\` },
            });
          };
        }
      `,
      tests: [
        {
          name: 'middlewares run before the handler, in order',
          code: `assert.equal(typeof mod.buildRouterWithMiddleware, 'function', 'export buildRouterWithMiddleware'); const order = []; const router = mod.buildRouterWithMiddleware([
  { method: 'GET', pattern: '/a', middlewares: [(req, res, next) => { order.push('m1'); next(); }, (req, res, next) => { order.push('m2'); next(); }], handler: (req, res) => { order.push('h'); res.status(200).json({ ok: 1 }); } },
]); ${RES} router({ method: 'GET', path: '/a', headers: {}, body: null }, res); assert.deepStrictEqual(order, ['m1', 'm2', 'h']); assert.deepStrictEqual(res.body, { ok: 1 });`,
        },
        {
          name: 'short-circuit blocks the handler',
          code: `let handlerRan = false; const router = mod.buildRouterWithMiddleware([
  { method: 'GET', pattern: '/secret', middlewares: [(req, res, next) => { res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'authentication required' } }); }], handler: (req, res) => { handlerRan = true; } },
]); ${RES} router({ method: 'GET', path: '/secret', headers: {}, body: null }, res); assert.equal(res.statusCode, 401); assert.equal(handlerRan, false);`,
        },
        {
          name: 'params are set before middlewares run',
          code: `let seen = null; const router = mod.buildRouterWithMiddleware([
  { method: 'GET', pattern: '/users/:id', middlewares: [(req, res, next) => { seen = req.params.id; next(); }], handler: (req, res) => res.status(200).json({}) },
]); ${RES} router({ method: 'GET', path: '/users/9', headers: {}, body: null }, res); assert.equal(seen, '9');`,
        },
        {
          name: 'empty middleware list goes straight to the handler',
          code: `const router = mod.buildRouterWithMiddleware([{ method: 'GET', pattern: '/x', middlewares: [], handler: (req, res) => res.status(200).json({ direct: true }) }]); ${RES} router({ method: 'GET', path: '/x', headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { direct: true });`,
        },
      ],
      hints: [
        'buildRouter + the runChain loop, inlined at the match site.',
        'Set req.params BEFORE the middlewares — guards like requireSelfOrAdmin read them.',
      ],
      explanation:
        'The two engines you built, fused: dispatch finds the route, then the chain loop runs its guards, then the handler. The ordering subtlety test 3 pins down — params must be set before middleware run — is exactly what lets an ownership guard compare `req.user.id` to `req.params.id`. This is, at honest scale, how `app.get(\'/users/:id\', auth, guard, handler)` works.',
    }),
  ]
);

// ---------- Lesson: rest-integration ----------

const integrationLesson = lesson(
  'rest-integration',
  'Integration: a Real /todos API',
  `
## Everything, at once

This lesson is the final assembly: a \`/todos\` API with validation, auth, filtering, sorting, and pagination — built from the parts you now own. Todos look like \`{ id, title, done, priority }\` (id: number, done: boolean, priority: 1-5), and the store is a plain ARRAY the tests construct.

The query pipeline for \`GET /todos\` is worth staring at:

\`\`\`js
// ?done=true&q=ship&sort=-priority&page=2&perPage=5
let result = todos;
result = filterTodos(result, query);       // done flag + q substring
result = sortTodos(result, query.sort);    // field, '-' prefix = desc
const page = paginate(result, p, pp);      // slice + meta
\`\`\`

**Filter → sort → paginate, in that order.** Filtering first shrinks the work; sorting before pagination is *mandatory for correctness* — page 2 of a sorted list is meaningless unless the WHOLE list was sorted first. (This is also why databases do ORDER BY before LIMIT/OFFSET.)

Two more rules carried in from earlier lessons:

- Pure helpers do the data work; handlers do the HTTP work. You will build \`filterTodos\`/\`sortTodos\` as plain functions and then compose them inside handlers.
- Treat the inputs as hostile: every query param defaulted/clamped/whitelisted, every body validated with accumulated errors, every mutation behind the guards.

### Common mistakes

- Paginating before sorting (page contents change as data mutates — and differ from what any SQL implementation would return).
- Sorting the original array in place: \`.sort()\` MUTATES — copy first (\`[...items].sort(...)\`).
- Validating the body but forgetting to default optional fields (\`done: false\`) on create.

### Loading several things at once

A dashboard endpoint often needs several independent lookups. Start them together and wait once: \`await Promise.all([a(), b()])\` takes as long as the slowest one, not the sum. \`Promise.all\` rejects as soon as ONE input rejects (the others keep running, their results are thrown away), which is right for data the response cannot do without. For optional parts, \`Promise.allSettled\` waits for every input and reports each as \`{ status: 'fulfilled', value }\` or \`{ status: 'rejected', reason }\`, so one failing widget does not take the whole page down.
`,
  [
    quiz({
      slug: 'quiz-pipeline-order',
      prompt: 'For `GET /todos?q=ship&sort=title&page=2`, why must sorting happen BEFORE pagination?',
      options: [
        'Sorting is faster on the full array',
        'Page 2 is items 21-40 of the sorted order; slicing first shows wrong items',
        'Pagination removes the sort key',
        'It does not matter for arrays under 1000 items, since both orders are then equal',
      ],
      answer: 1,
      explanation:
        '"Page 2 sorted by title" means: sort everything, THEN take the second window. Slice-then-sort gives you a tidy-looking page of the wrong items — a bug users report as "my item disappears when I sort". Filter→sort→paginate mirrors SQL\'s WHERE → ORDER BY → LIMIT for the same reason.',
    }),
    quiz({
      slug: 'quiz-sort-mutates',
      prompt: 'Your list handler does `todos.sort((a, b) => ...)` directly on the injected store array. What goes wrong?',
      options: [
        'Nothing — sort returns a new sorted array and leaves the original untouched',
        '`.sort()` sorts in place, so a read endpoint rewrites the store\'s order',
        'It throws on frozen arrays only',
        'The sort is lost after the response',
      ],
      answer: 1,
      explanation:
        'Array.prototype.sort mutates its receiver (one of the classic JS surprises). A GET handler that reorders the shared store violates the safe-method promise from the HTTP course — reads must not write. The fix is one spread: `[...todos].sort(...)` sorts a copy.',
    }),
    quiz({
      slug: 'quiz-which-layer',
      prompt: 'In the finished /todos API, where does each concern live? Pick the correct mapping.',
      options: [
        'Everything in the handler — that is what handlers are for',
        'Auth in middleware, parsing in pure functions, statuses in the handler shell',
        'Everything in middleware',
        'Validation in the store, auth in the handler, and sorting in a middleware layer',
      ],
      answer: 1,
      explanation:
        'The layering is the course: each concern sits where it is most testable and most reusable. The handler ends up as a thin translator — orchestrating pure pieces and speaking HTTP — which is why the capstones read as composition rather than fresh logic. When a new endpoint fits this map without debate, the architecture is doing its job.',
    }),
    fnEx({
      slug: 'filter-todos',
      title: 'Filter stage',
      prompt: code`
        Export \`filterTodos(todos, query)\` (query: raw strings object):
        - \`query.done\` is \`'true'\` or \`'false'\` → keep todos whose \`done\` matches (other values of done: ignore the filter)
        - \`query.q\` is a non-empty string → keep todos whose \`title\` contains it case-insensitively
        - both filters can combine; no filters → all todos (same order). Return a new array; never mutate.
      `,
      fn: 'filterTodos',
      cases: [
        { args: [[{ id: 1, title: 'Ship API', done: false, priority: 3 }, { id: 2, title: 'Write docs', done: true, priority: 1 }], {}], expect: [{ id: 1, title: 'Ship API', done: false, priority: 3 }, { id: 2, title: 'Write docs', done: true, priority: 1 }] },
        { args: [[{ id: 1, title: 'Ship API', done: false, priority: 3 }, { id: 2, title: 'Write docs', done: true, priority: 1 }], { done: 'true' }], expect: [{ id: 2, title: 'Write docs', done: true, priority: 1 }] },
        { args: [[{ id: 1, title: 'Ship API', done: false, priority: 3 }, { id: 2, title: 'Write docs', done: true, priority: 1 }], { q: 'ship' }], expect: [{ id: 1, title: 'Ship API', done: false, priority: 3 }] },
        { args: [[{ id: 1, title: 'Ship API', done: false, priority: 3 }, { id: 2, title: 'Ship docs', done: true, priority: 1 }], { q: 'ship', done: 'true' }], expect: [{ id: 2, title: 'Ship docs', done: true, priority: 1 }] },
      ],
      difficulty: 2,
      starter: 'export function filterTodos(todos, query) {\n  // your code here\n}\n',
      solution: code`
        export function filterTodos(todos, query) {
          let result = todos;
          if (query.done === 'true' || query.done === 'false') {
            const wanted = query.done === 'true';
            result = result.filter((t) => t.done === wanted);
          }
          if (typeof query.q === 'string' && query.q !== '') {
            const needle = query.q.toLowerCase();
            result = result.filter((t) => t.title.toLowerCase().includes(needle));
          }
          return result === todos ? [...todos] : result;
        }
      `,
      hints: [
        'Two independent, optional filter stages over a running result.',
        'filter already returns new arrays; only the no-filter path needs an explicit copy.',
      ],
      explanation:
        'Composable filtering: each optional stage narrows `result`, and stages stack naturally (the combined case applies both). Returning a copy even when nothing filtered keeps the contract uniform — callers may mutate the result (sort it!) without touching the store. This is the WHERE clause of your API.',
    }),
    fnEx({
      slug: 'sort-todos',
      title: 'Sort stage',
      prompt: code`
        Export \`sortTodos(todos, sortValue)\` — sortValue like \`'title'\`, \`'-priority'\`, or absent:
        - \`null\`/\`undefined\`/\`''\` → return a COPY in the original order
        - field \`'title'\` (strings: compare with \`<\`/\`>\`) or \`'priority'\` / \`'id'\` (numbers) — \`'-'\` prefix means descending
        - unknown field → copy in original order.
        Never mutate the input.
      `,
      fn: 'sortTodos',
      cases: [
        { args: [[{ id: 2, title: 'b', done: false, priority: 1 }, { id: 1, title: 'a', done: false, priority: 3 }], 'title'], expect: [{ id: 1, title: 'a', done: false, priority: 3 }, { id: 2, title: 'b', done: false, priority: 1 }] },
        { args: [[{ id: 2, title: 'b', done: false, priority: 1 }, { id: 1, title: 'a', done: false, priority: 3 }], '-priority'], expect: [{ id: 1, title: 'a', done: false, priority: 3 }, { id: 2, title: 'b', done: false, priority: 1 }] },
        { args: [[{ id: 2, title: 'b', done: false, priority: 1 }, { id: 1, title: 'a', done: false, priority: 3 }], null], expect: [{ id: 2, title: 'b', done: false, priority: 1 }, { id: 1, title: 'a', done: false, priority: 3 }] },
        { args: [[{ id: 2, title: 'b', done: false, priority: 1 }, { id: 1, title: 'a', done: false, priority: 3 }], 'banana'], expect: [{ id: 2, title: 'b', done: false, priority: 1 }, { id: 1, title: 'a', done: false, priority: 3 }] },
      ],
      difficulty: 3,
      starter: 'export function sortTodos(todos, sortValue) {\n  // your code here\n}\n',
      solution: code`
        export function sortTodos(todos, sortValue) {
          const copy = [...todos];
          if (typeof sortValue !== 'string' || sortValue === '') return copy;
          const desc = sortValue.startsWith('-');
          const field = desc ? sortValue.slice(1) : sortValue;
          if (!['title', 'priority', 'id'].includes(field)) return copy;
          copy.sort((a, b) => {
            if (a[field] < b[field]) return desc ? 1 : -1;
            if (a[field] > b[field]) return desc ? -1 : 1;
            return 0;
          });
          return copy;
        }
      `,
      hints: [
        'Copy FIRST — then every path can share it.',
        'Parse the - prefix exactly like parseSort from the HTTP course.',
        'One comparator handles both directions by flipping the sign when desc.',
      ],
      explanation:
        'All the sort hygiene in one place: copy before sorting (the mutation quiz made the case), whitelist the sortable fields (an unknown field must not crash — and remember the injection quiz: this value came off the URL), and the `-` prefix flips the comparator\'s sign rather than reversing afterwards (reversal would also flip the order of EQUAL elements — a subtle stability bug).',
    }),
    fnEx({
      slug: 'paginate-items',
      title: 'Pagination stage',
      prompt:
        'Export `paginate(items, page, perPage)` (numbers, already validated) returning `{ data, meta: { page, perPage, total, totalPages } }` — the standard envelope math: `data` is the 1-based page slice, `totalPages` is `Math.ceil(total / perPage)`.',
      fn: 'paginate',
      cases: [
        { args: [['a', 'b', 'c', 'd', 'e'], 2, 2], expect: { data: ['c', 'd'], meta: { page: 2, perPage: 2, total: 5, totalPages: 3 } } },
        { args: [[], 1, 20], expect: { data: [], meta: { page: 1, perPage: 20, total: 0, totalPages: 0 } } },
        { args: [['a'], 5, 10], expect: { data: [], meta: { page: 5, perPage: 10, total: 1, totalPages: 1 } } },
      ],
      difficulty: 2,
      starter: 'export function paginate(items, page, perPage) {\n  // your code here\n}\n',
      solution: code`
        export function paginate(items, page, perPage) {
          const total = items.length;
          return {
            data: items.slice((page - 1) * perPage, (page - 1) * perPage + perPage),
            meta: { page, perPage, total, totalPages: Math.ceil(total / perPage) },
          };
        }
      `,
      hints: ['Same math as paginatedResponse from the HTTP course.', "start = (page - 1) * perPage; data = items.slice(start, start + perPage); totalPages = Math.ceil(total / perPage)."],
      explanation:
        'Third rehearsal of the pagination math, now as the last stage of the pipeline — by the time data reaches `paginate`, it is filtered and sorted, so the slice is finally meaningful. Repetition is the point: this envelope should come out of your hands without thought.',
    }),
    codeEx({
      slug: 'list-todos-handler',
      title: 'Challenge: GET /todos',
      prompt: code`
        Assemble the read side. Export \`makeListTodos(todos)\` (array store). The handler processes \`req.query\`:
        1. Filter: \`done\` (\`'true'\`/\`'false'\`, else ignored), \`q\` (non-empty → case-insensitive title substring).
        2. Sort: \`sort\` value with fields \`title\`/\`priority\`/\`id\`, \`'-'\` prefix descending; absent/unknown → original order. NEVER mutate the store.
        3. Paginate: \`page\` (default 1, floor 1), \`perPage\` (default 20, floor 1, cap 100), non-numeric → defaults.
        Respond \`200\` with \`{ data, meta: { page, perPage, total, totalPages } }\` where \`total\` counts the FILTERED set.
      ` + CONV,
      difficulty: 3,
      starter: 'export function makeListTodos(todos) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeListTodos(todos) {
          return (req, res) => {
            const query = req.query;
            let result = todos;
            if (query.done === 'true' || query.done === 'false') {
              const wanted = query.done === 'true';
              result = result.filter((t) => t.done === wanted);
            }
            if (typeof query.q === 'string' && query.q !== '') {
              const needle = query.q.toLowerCase();
              result = result.filter((t) => t.title.toLowerCase().includes(needle));
            }
            result = [...result];
            if (typeof query.sort === 'string' && query.sort !== '') {
              const desc = query.sort.startsWith('-');
              const field = desc ? query.sort.slice(1) : query.sort;
              if (['title', 'priority', 'id'].includes(field)) {
                result.sort((a, b) => {
                  if (a[field] < b[field]) return desc ? 1 : -1;
                  if (a[field] > b[field]) return desc ? -1 : 1;
                  return 0;
                });
              }
            }
            let page = Number.parseInt(query.page ?? '', 10);
            if (Number.isNaN(page) || page < 1) page = 1;
            let perPage = Number.parseInt(query.perPage ?? '', 10);
            if (Number.isNaN(perPage) || perPage < 1) perPage = 20;
            if (perPage > 100) perPage = 100;
            const total = result.length;
            res.status(200).json({
              data: result.slice((page - 1) * perPage, (page - 1) * perPage + perPage),
              meta: { page, perPage, total, totalPages: Math.ceil(total / perPage) },
            });
          };
        }
      `,
      tests: [
        {
          name: 'plain list with defaults',
          code: `assert.equal(typeof mod.makeListTodos, 'function', 'export makeListTodos'); const todos = [{ id: 1, title: 'Ship API', done: false, priority: 3 }, { id: 2, title: 'Write docs', done: true, priority: 1 }]; const h = mod.makeListTodos(todos); ${RES} h({ method: 'GET', path: '/todos', params: {}, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body.meta, { page: 1, perPage: 20, total: 2, totalPages: 1 }); assert.deepStrictEqual(res.body.data, todos);`,
        },
        {
          name: 'filter + sort + paginate combined',
          code: `const todos = [
  { id: 1, title: 'Ship API', done: false, priority: 3 },
  { id: 2, title: 'Ship docs', done: false, priority: 5 },
  { id: 3, title: 'Ship tests', done: false, priority: 1 },
  { id: 4, title: 'Nap', done: true, priority: 2 },
]; const h = mod.makeListTodos(todos); ${RES} h({ method: 'GET', path: '/todos', params: {}, query: { done: 'false', q: 'ship', sort: '-priority', page: '1', perPage: '2' }, headers: {}, body: null }, res); assert.deepStrictEqual(res.body.data.map(t => t.id), [2, 1]); assert.deepStrictEqual(res.body.meta, { page: 1, perPage: 2, total: 3, totalPages: 2 });`,
        },
        {
          name: 'store order is never mutated',
          code: `const todos = [{ id: 2, title: 'b', done: false, priority: 1 }, { id: 1, title: 'a', done: false, priority: 2 }]; const h = mod.makeListTodos(todos); ${RES} h({ method: 'GET', path: '/todos', params: {}, query: { sort: 'id' }, headers: {}, body: null }, res); assert.deepStrictEqual(res.body.data.map(t => t.id), [1, 2]); assert.deepStrictEqual(todos.map(t => t.id), [2, 1], 'the store array must keep its original order');`,
        },
        {
          name: 'total reflects the filtered set',
          code: `const todos = [{ id: 1, title: 'a', done: true, priority: 1 }, { id: 2, title: 'b', done: false, priority: 1 }, { id: 3, title: 'c', done: true, priority: 1 }]; const h = mod.makeListTodos(todos); ${RES} h({ method: 'GET', path: '/todos', params: {}, query: { done: 'true' }, headers: {}, body: null }, res); assert.equal(res.body.meta.total, 2);`,
        },
        {
          name: 'unknown sort field ignored, perPage clamped',
          code: `const todos = [{ id: 1, title: 'a', done: false, priority: 1 }]; const h = mod.makeListTodos(todos); ${RES} h({ method: 'GET', path: '/todos', params: {}, query: { sort: 'hack', perPage: '99999' }, headers: {}, body: null }, res); assert.equal(res.statusCode, 200); assert.equal(res.body.meta.perPage, 100);`,
        },
      ],
      hints: [
        'Filter → copy → sort → parse page/perPage → slice. Keep the stages in order.',
        'total is measured AFTER filtering, BEFORE slicing.',
        'The copy before sort is what test 3 checks.',
      ],
      explanation:
        'The flagship read endpoint, whole: hostile query inputs tamed stage by stage, the store protected from mutation, meta measured at the right point (after filter, before slice). Every real list endpoint — products, orders, posts — is this handler with different field names. If you can write this from a blank starter, the read half of REST is yours.',
    }),
    codeEx({
      slug: 'create-todo-handler',
      title: 'Challenge: POST /todos',
      prompt: code`
        The write side. Export \`makeCreateTodo(todos)\` (array store). Validate \`req.body\` accumulating ALL errors (strings, in this order):
        - \`title\`: required non-empty string, max 100 chars → \`'title is required'\` / \`'title must be a string'\` / \`'title must be at most 100 characters'\` (empty string counts as required-missing)
        - \`priority\`: optional; when present must be an integer 1-5 → \`'priority must be an integer between 1 and 5'\`
        Errors → \`400\` with \`{ error: { code: 'VALIDATION', message: 'validation failed', details: errors } }\`, store untouched.
        Valid → push \`{ id, title, done: false, priority }\` (id = numeric max of existing ids + 1, or 1; priority defaults to 3) and respond \`201\` with \`{ data: todo }\`. Treat a null/undefined body as \`{}\`.
      ` + CONV,
      difficulty: 3,
      starter: 'export function makeCreateTodo(todos) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeCreateTodo(todos) {
          return (req, res) => {
            const body = req.body ?? {};
            const errors = [];
            if (body.title === undefined || body.title === '') {
              errors.push('title is required');
            } else if (typeof body.title !== 'string') {
              errors.push('title must be a string');
            } else if (body.title.length > 100) {
              errors.push('title must be at most 100 characters');
            }
            if (body.priority !== undefined) {
              if (!Number.isInteger(body.priority) || body.priority < 1 || body.priority > 5) {
                errors.push('priority must be an integer between 1 and 5');
              }
            }
            if (errors.length > 0) {
              return res.status(400).json({
                error: { code: 'VALIDATION', message: 'validation failed', details: errors },
              });
            }
            let max = 0;
            for (const t of todos) max = Math.max(max, t.id);
            const todo = { id: max + 1, title: body.title, done: false, priority: body.priority ?? 3 };
            todos.push(todo);
            res.status(201).json({ data: todo });
          };
        }
      `,
      tests: [
        {
          name: 'creates with defaults',
          code: `assert.equal(typeof mod.makeCreateTodo, 'function', 'export makeCreateTodo'); const todos = [{ id: 1, title: 'a', done: false, priority: 2 }]; const h = mod.makeCreateTodo(todos); ${RES} h({ method: 'POST', path: '/todos', params: {}, query: {}, headers: {}, body: { title: 'Ship it' } }, res); assert.equal(res.statusCode, 201); assert.deepStrictEqual(res.body, { data: { id: 2, title: 'Ship it', done: false, priority: 3 } }); assert.equal(todos.length, 2);`,
        },
        {
          name: 'explicit priority honored',
          code: `const todos = []; const h = mod.makeCreateTodo(todos); ${RES} h({ method: 'POST', path: '/todos', params: {}, query: {}, headers: {}, body: { title: 'Urgent', priority: 5 } }, res); assert.deepStrictEqual(res.body.data, { id: 1, title: 'Urgent', done: false, priority: 5 });`,
        },
        {
          name: 'all errors accumulated',
          code: `const todos = []; const h = mod.makeCreateTodo(todos); ${RES} h({ method: 'POST', path: '/todos', params: {}, query: {}, headers: {}, body: { priority: 9 } }, res); assert.equal(res.statusCode, 400); assert.deepStrictEqual(res.body.error.details, ['title is required', 'priority must be an integer between 1 and 5']); assert.equal(todos.length, 0);`,
        },
        {
          name: 'priority 2.5 rejected (not an integer)',
          code: `const h = mod.makeCreateTodo([]); ${RES} h({ method: 'POST', path: '/todos', params: {}, query: {}, headers: {}, body: { title: 'x', priority: 2.5 } }, res); assert.equal(res.statusCode, 400);`,
        },
        {
          name: 'null body treated as empty',
          code: `const h = mod.makeCreateTodo([]); ${RES} h({ method: 'POST', path: '/todos', params: {}, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 400); assert.deepStrictEqual(res.body.error.details, ['title is required']);`,
        },
      ],
      hints: [
        'Validation ladder per field, accumulate, bail before any mutation.',
        'Number.isInteger catches both non-numbers and 2.5 in one check.',
        'Defaults are applied at CONSTRUCTION: done always false, priority ?? 3.',
      ],
      explanation:
        'The full write choreography with every convention this course taught: errors accumulated (not first-only), the details array riding inside the standard envelope, the store untouched on any failure, defaults applied when building the stored object (never trusted from the client — `done` is ALWAYS false on create), and the 201 receipt showing the stored truth. Set this side by side with makeListTodos and you have a resource\'s full lifecycle.',
    }),
    outputEx({
      slug: 'output-pipeline-stages',
      difficulty: 2,
      code: code`
        const todos = [
          { id: 1, title: 'Ship API', done: false, priority: 3 },
          { id: 2, title: 'Ship docs', done: false, priority: 5 },
          { id: 3, title: 'Nap', done: true, priority: 1 },
        ];
        const filtered = todos.filter((t) => t.done === false);
        const sorted = [...filtered].sort((a, b) => b.priority - a.priority);
        const page = sorted.slice(0, 1);
        console.log(filtered.length);
        console.log(sorted.map((t) => t.id).join(','));
        console.log(page[0].title);
        console.log(todos[0].id);
      `,
      hints: ['Follow filter → sort (desc by priority) → slice, then check the original array.'],
      explanation:
        'The pipeline, inspectable at each stage: filter keeps 2, descending priority orders them 2,1, page one holds the priority-5 todo. The last line confirms the original array is untouched — filter and the spread-copy each produced new arrays, so the "store" still starts with id 1.',
    }),
    fnEx({
      slug: 'validate-todo-body',
      title: 'Extract the create validation',
      prompt: code`
        Pull the create-validation into a pure function. Export \`validateTodoBody(body)\` (body may be \`null\`/\`undefined\` → treat as \`{}\`) returning the error-string array, same rules and order as the create handler:
        - \`title\`: \`'title is required'\` (undefined or ''), \`'title must be a string'\`, \`'title must be at most 100 characters'\`
        - \`priority\` (optional): \`'priority must be an integer between 1 and 5'\`
      `,
      fn: 'validateTodoBody',
      cases: [
        { args: [{ title: 'ok' }], expect: [] },
        { args: [null], expect: ['title is required'] },
        { args: [{ title: '', priority: 0 }], expect: ['title is required', 'priority must be an integer between 1 and 5'] },
        { args: [{ title: 7 }], expect: ['title must be a string'] },
        { args: [{ title: 'ok', priority: 5 }], expect: [] },
      ],
      difficulty: 2,
      starter: 'export function validateTodoBody(body) {\n  // your code here\n}\n',
      solution: code`
        export function validateTodoBody(body) {
          const b = body ?? {};
          const errors = [];
          if (b.title === undefined || b.title === '') {
            errors.push('title is required');
          } else if (typeof b.title !== 'string') {
            errors.push('title must be a string');
          } else if (b.title.length > 100) {
            errors.push('title must be at most 100 characters');
          }
          if (b.priority !== undefined) {
            if (!Number.isInteger(b.priority) || b.priority < 1 || b.priority > 5) {
              errors.push('priority must be an integer between 1 and 5');
            }
          }
          return errors;
        }
      `,
      hints: ["Start with const b = body ?? {} so every rule can read fields without crashing.", 'Same ladders as the handler — minus every res call.'],
      explanation:
        'Extracting validation from the handler makes it testable at fnEx speed (no fake res) and reusable by the update endpoint, a CLI importer, or a message-queue consumer. The handler shrinks to: `const errors = validateTodoBody(req.body); if (errors.length) return sendValidationErrors(...)`. Pure core, thin HTTP shell — the architecture this whole course has been sneaking up on.',
    }),
    fnEx({
      slug: 'apply-list-query',
      title: 'The pure pipeline',
      prompt: code`
        Export \`applyListQuery(todos, query)\` composing filter and sort (no pagination) as pure data flow:
        - filter by \`query.done\` ('true'/'false', else ignore) and \`query.q\` (non-empty → case-insensitive title substring)
        - then sort by \`query.sort\` (fields title/priority/id, '-' prefix desc, absent/unknown → keep order)
        Return a new array; never mutate.
      `,
      fn: 'applyListQuery',
      cases: [
        { args: [[{ id: 1, title: 'b', done: false, priority: 1 }, { id: 2, title: 'a', done: false, priority: 2 }], { sort: 'title' }], expect: [{ id: 2, title: 'a', done: false, priority: 2 }, { id: 1, title: 'b', done: false, priority: 1 }] },
        { args: [[{ id: 1, title: 'Ship', done: true, priority: 1 }, { id: 2, title: 'Ship more', done: false, priority: 2 }], { done: 'false', q: 'ship' }], expect: [{ id: 2, title: 'Ship more', done: false, priority: 2 }] },
        { args: [[{ id: 2, title: 'x', done: false, priority: 1 }, { id: 1, title: 'y', done: false, priority: 2 }], {}], expect: [{ id: 2, title: 'x', done: false, priority: 1 }, { id: 1, title: 'y', done: false, priority: 2 }] },
      ],
      difficulty: 3,
      starter: 'export function applyListQuery(todos, query) {\n  // your code here\n}\n',
      solution: code`
        export function applyListQuery(todos, query) {
          let result = todos;
          if (query.done === 'true' || query.done === 'false') {
            const wanted = query.done === 'true';
            result = result.filter((t) => t.done === wanted);
          }
          if (typeof query.q === 'string' && query.q !== '') {
            const needle = query.q.toLowerCase();
            result = result.filter((t) => t.title.toLowerCase().includes(needle));
          }
          result = [...result];
          if (typeof query.sort === 'string' && query.sort !== '') {
            const desc = query.sort.startsWith('-');
            const field = desc ? query.sort.slice(1) : query.sort;
            if (['title', 'priority', 'id'].includes(field)) {
              result.sort((a, b) => {
                if (a[field] < b[field]) return desc ? 1 : -1;
                if (a[field] > b[field]) return desc ? -1 : 1;
                return 0;
              });
            }
          }
          return result;
        }
      `,
      hints: ["Filter first, then sort a copy; the input array must not change.", 'filterTodos then sortTodos, fused — copy before the sort.'],
      explanation:
        'The list handler minus HTTP: same stages, same order, pure data in and out. With this extracted, `makeListTodos` becomes parse-paginate-respond around one call — and the pipeline itself is testable with table-driven cases like these, no recorder in sight. When logic and transport separate this cleanly, both get simpler.',
    }),
    fnEx({
      slug: 'todo-stats',
      title: 'Completion stats',
      prompt:
        'Export `todoStats(todos)` returning `{ total, done, open, pctDone }` — counts plus the percentage of done todos, rounded with `Math.round` (0 for an empty list). `[done, open, open]`-ish input → `{ total: 3, done: 1, open: 2, pctDone: 33 }`.',
      fn: 'todoStats',
      cases: [
        { args: [[{ id: 1, done: true }, { id: 2, done: false }, { id: 3, done: false }]], expect: { total: 3, done: 1, open: 2, pctDone: 33 } },
        { args: [[]], expect: { total: 0, done: 0, open: 0, pctDone: 0 } },
        { args: [[{ id: 1, done: true }]], expect: { total: 1, done: 1, open: 0, pctDone: 100 } },
      ],
      difficulty: 2,
      starter: 'export function todoStats(todos) {\n  // your code here\n}\n',
      solution: code`
        export function todoStats(todos) {
          const total = todos.length;
          const done = todos.filter((t) => t.done).length;
          const open = total - done;
          const pctDone = total === 0 ? 0 : Math.round((done / total) * 100);
          return { total, done, open, pctDone };
        }
      `,
      hints: ['Count done with filter().length; guard the division by zero.', "pctDone = total === 0 ? 0 : Math.round((done / total) * 100)"],
      explanation:
        'The empty-list guard protects against `0/0` → `NaN` — the same silent-NaN lesson from the numbers course, resurfacing in an API aggregate (a dashboard happily renders "NaN%"). Deriving `open` as `total - done` instead of a second filter keeps the two counts incapable of disagreeing.',
    }),
    codeEx({
      slug: 'stats-handler',
      title: 'GET /todos/stats',
      prompt: `Export \`makeStatsHandler(todos)\` responding \`200\` with \`{ data: { total, done, open, pctDone } }\` — the todoStats shape computed over the live store.${CONV}`,
      difficulty: 2,
      starter: 'export function makeStatsHandler(todos) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeStatsHandler(todos) {
          return (req, res) => {
            const total = todos.length;
            const done = todos.filter((t) => t.done).length;
            const open = total - done;
            const pctDone = total === 0 ? 0 : Math.round((done / total) * 100);
            res.status(200).json({ data: { total, done, open, pctDone } });
          };
        }
      `,
      tests: [
        {
          name: 'reports the stats',
          code: `assert.equal(typeof mod.makeStatsHandler, 'function', 'export makeStatsHandler'); const todos = [{ id: 1, done: true }, { id: 2, done: false }]; const h = mod.makeStatsHandler(todos); ${RES} h({ method: 'GET', path: '/todos/stats', params: {}, query: {}, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { data: { total: 2, done: 1, open: 1, pctDone: 50 } });`,
        },
        {
          name: 'live view of the store',
          code: `const todos = []; const h = mod.makeStatsHandler(todos); todos.push({ id: 1, done: false }); ${RES} h({ method: 'GET', path: '/todos/stats', params: {}, query: {}, headers: {}, body: null }, res); assert.deepStrictEqual(res.body.data, { total: 1, done: 0, open: 1, pctDone: 0 });`,
        },
        {
          name: 'empty store → zeros, not NaN',
          code: `const h = mod.makeStatsHandler([]); ${RES} h({ method: 'GET', path: '/todos/stats', params: {}, query: {}, headers: {}, body: null }, res); assert.deepStrictEqual(res.body.data, { total: 0, done: 0, open: 0, pctDone: 0 });`,
        },
      ],
      hints: ["The factory receives the live store; compute the numbers inside the handler, at request time, not in the factory.", 'todoStats logic inside a factory-made handler, wrapped in the data envelope.'],
      explanation:
        'An aggregate endpoint registered as `/todos/stats` — remember to order it BEFORE `/todos/:id` in the route table, or `:id` captures the string "stats" (the shadowing bug from the routing lesson, in the wild). The empty-store test pins the NaN guard at the API boundary where it matters.',
    }),
    codeEx({
      slug: 'toggle-todo-handler',
      title: 'PATCH /todos/:id/toggle',
      prompt: code`
        Export \`makeToggleTodo(todos)\` (array store). The handler parses \`req.params.id\` with \`Number.parseInt(..., 10)\`:
        - NaN → \`400\` \`{ error: { code: 'BAD_REQUEST', message: 'id must be a number' } }\`
        - no todo with that id → \`404\` \`{ error: { code: 'NOT_FOUND', message: 'todo <id> not found' } }\`
        - found → flip its \`done\` flag IN the store and respond \`200\` with \`{ data: todo }\`.
      ` + CONV,
      difficulty: 2,
      starter: 'export function makeToggleTodo(todos) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeToggleTodo(todos) {
          return (req, res) => {
            const id = Number.parseInt(req.params.id, 10);
            if (Number.isNaN(id)) {
              return res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'id must be a number' } });
            }
            const todo = todos.find((t) => t.id === id);
            if (!todo) {
              return res.status(404).json({ error: { code: 'NOT_FOUND', message: \`todo \${id} not found\` } });
            }
            todo.done = !todo.done;
            res.status(200).json({ data: todo });
          };
        }
      `,
      tests: [
        {
          name: 'toggles false → true',
          code: `assert.equal(typeof mod.makeToggleTodo, 'function', 'export makeToggleTodo'); const todos = [{ id: 1, title: 'a', done: false, priority: 3 }]; const h = mod.makeToggleTodo(todos); ${RES} h({ method: 'PATCH', path: '/todos/1/toggle', params: { id: '1' }, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 200); assert.equal(res.body.data.done, true); assert.equal(todos[0].done, true);`,
        },
        {
          name: 'toggles back true → false',
          code: `const todos = [{ id: 1, title: 'a', done: true, priority: 3 }]; const h = mod.makeToggleTodo(todos); ${RES} h({ method: 'PATCH', path: '/todos/1/toggle', params: { id: '1' }, query: {}, headers: {}, body: null }, res); assert.equal(todos[0].done, false);`,
        },
        {
          name: 'bad id → 400',
          code: `const h = mod.makeToggleTodo([]); ${RES} h({ method: 'PATCH', path: '/todos/x/toggle', params: { id: 'x' }, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 400);`,
        },
        {
          name: 'missing todo → 404',
          code: `const h = mod.makeToggleTodo([{ id: 1, title: 'a', done: false, priority: 1 }]); ${RES} h({ method: 'PATCH', path: '/todos/9/toggle', params: { id: '9' }, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 404); assert.deepStrictEqual(res.body, { error: { code: 'NOT_FOUND', message: 'todo 9 not found' } });`,
        },
      ],
      hints: [
        'parse → 400, find (number vs number now!) → 404, flip, respond.',
        'Note the param string must be parsed because todo ids are NUMBERS here.',
      ],
      explanation:
        'A focused action endpoint: because todo ids are numbers, the string param MUST be parsed before `find` — the exact string-vs-number trap from the params lesson, resolved by design this time. Toggle routes (a verb-ish sub-resource) are a pragmatic REST compromise for single-field flips; the alternative is PATCH with `{ done: true }`.',
    }),
    codeEx({
      slug: 'get-todo-handler',
      title: 'GET /todos/:id',
      prompt: code`
        Export \`makeGetTodo(todos)\` (array store). Parse \`req.params.id\` with \`Number.parseInt(..., 10)\`:
        - NaN → \`400\` \`{ error: { code: 'BAD_REQUEST', message: 'id must be a number' } }\`
        - not found → \`404\` \`{ error: { code: 'NOT_FOUND', message: 'todo <id> not found' } }\`
        - found → \`200\` with \`{ data: todo }\`.
      ` + CONV,
      difficulty: 2,
      starter: 'export function makeGetTodo(todos) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeGetTodo(todos) {
          return (req, res) => {
            const id = Number.parseInt(req.params.id, 10);
            if (Number.isNaN(id)) {
              return res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'id must be a number' } });
            }
            const todo = todos.find((t) => t.id === id);
            if (!todo) {
              return res.status(404).json({ error: { code: 'NOT_FOUND', message: \`todo \${id} not found\` } });
            }
            res.status(200).json({ data: todo });
          };
        }
      `,
      tests: [
        {
          name: 'found → 200',
          code: `assert.equal(typeof mod.makeGetTodo, 'function', 'export makeGetTodo'); const todos = [{ id: 7, title: 'a', done: false, priority: 1 }]; const h = mod.makeGetTodo(todos); ${RES} h({ method: 'GET', path: '/todos/7', params: { id: '7' }, query: {}, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { data: { id: 7, title: 'a', done: false, priority: 1 } });`,
        },
        {
          name: 'missing → 404',
          code: `const h = mod.makeGetTodo([]); ${RES} h({ method: 'GET', path: '/todos/9', params: { id: '9' }, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 404);`,
        },
        {
          name: 'garbage id → 400 (before any lookup)',
          code: `const h = mod.makeGetTodo([]); ${RES} h({ method: 'GET', path: '/todos/stats', params: { id: 'stats' }, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 400);`,
        },
      ],
      hints: ['400 for unparseable identity, 404 for parseable-but-absent — two different failures.'],
      explanation:
        "Notice test 3: the garbage id is the string 'stats' — exactly what this handler receives if `/todos/stats` was registered AFTER `/todos/:id`. The 400 makes the misrouting visible instead of a mysterious 404. Status discipline is also a debugging aid.",
    }),
    codeEx({
      slug: 'dashboard-all-settled',
      title: 'Required and optional loads in parallel',
      prompt:
        'Export `makeDashboard({ loadStats, loadAlerts, loadNews })` returning an async handler `(req, res, next)`. Each loader takes `req.user.id` and returns a promise.\n\n- Start all three loads at once (do not await one before starting the next).\n- `stats` and `alerts` are required: if either rejects, call `next(err)` with that error and send nothing.\n- `news` is optional: if it rejects, still answer, with `news: null` and `degraded: [\'news\']`.\n- Otherwise respond `200` `{ stats, alerts, news, degraded: [] }`.' +
        CONV,
      starter: 'export function makeDashboard({ loadStats, loadAlerts, loadNews }) {\n  return async (req, res, next) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeDashboard({ loadStats, loadAlerts, loadNews }) {
          return async (req, res, next) => {
            const id = req.user.id;
            const [stats, alerts, news] = await Promise.allSettled([loadStats(id), loadAlerts(id), loadNews(id)]);
            if (stats.status === 'rejected') return next(stats.reason);
            if (alerts.status === 'rejected') return next(alerts.reason);
            const ok = news.status === 'fulfilled';
            res.status(200).json({ stats: stats.value, alerts: alerts.value, news: ok ? news.value : null, degraded: ok ? [] : ['news'] });
          };
        }
      `,
      tests: [
        {
          name: 'all three succeed',
          code: `assert.equal(typeof mod.makeDashboard, 'function', 'export a function named makeDashboard');
${RES}
const h = mod.makeDashboard({ loadStats: async (id) => ({ open: id * 2 }), loadAlerts: async () => ['disk'], loadNews: async () => ['v2 shipped'] });
await h({ user: { id: 3 } }, res, () => { throw new Error('next must not be called'); });
assert.equal(res.statusCode, 200);
assert.deepStrictEqual(res.body, { stats: { open: 6 }, alerts: ['disk'], news: ['v2 shipped'], degraded: [] });`,
        },
        {
          name: 'edge: a failing optional load degrades instead of failing the request',
          code: `assert.equal(typeof mod.makeDashboard, 'function', 'export a function named makeDashboard');
${RES}
const errors = [];
const h = mod.makeDashboard({ loadStats: async () => ({ open: 1 }), loadAlerts: async () => [], loadNews: async () => { throw new Error('news service timeout'); } });
await h({ user: { id: 1 } }, res, (e) => errors.push(e));
assert.deepStrictEqual(errors, [], 'one optional widget failing must not turn the whole dashboard into an error (Promise.all rejects on the first failure)');
assert.deepStrictEqual(res.body, { stats: { open: 1 }, alerts: [], news: null, degraded: ['news'] });`,
        },
        {
          name: 'edge: a failing required load goes to next(err)',
          code: `assert.equal(typeof mod.makeDashboard, 'function', 'export a function named makeDashboard');
${RES}
const errors = [];
const down = new Error('alerts db down');
const h = mod.makeDashboard({ loadStats: async () => ({ open: 1 }), loadAlerts: async () => { throw down; }, loadNews: async () => [] });
await h({ user: { id: 1 } }, res, (e) => errors.push(e));
assert.deepStrictEqual(errors, [down]);
assert.equal(res.body, undefined, 'send nothing when a required part failed');`,
        },
        {
          name: 'the three loads run at the same time',
          code: `assert.equal(typeof mod.makeDashboard, 'function', 'export a function named makeDashboard');
${RES}
const started = [];
const gates = [];
const gate = (name, value) => () => { started.push(name); return new Promise((resolve) => gates.push(() => resolve(value))); };
const h = mod.makeDashboard({ loadStats: gate('stats', {}), loadAlerts: gate('alerts', []), loadNews: gate('news', []) });
const done = h({ user: { id: 1 } }, res, () => {});
await null; await null;
assert.deepStrictEqual(started, ['stats', 'alerts', 'news'], 'start every load before awaiting any of them; started so far: ' + started.join(', '));
gates.forEach((open) => open());
await done;
assert.equal(res.statusCode, 200);`,
        },
      ],
      hints: ['Call all three loaders first, then await `Promise.allSettled([...])` once.', 'Check the two required results first and call `next(result.reason)` for a rejected one; only the news result may be missing.'],
      explanation:
        '`Promise.allSettled` waits for every load and tells you which ones failed, so the handler can decide per part: required failures go to the error middleware, an optional one degrades the response. `Promise.all` would reject on the news timeout and lose the stats and alerts that did arrive, and awaiting the loaders one by one would make the endpoint as slow as the sum of the three. Reporting `degraded` lets the client show "news unavailable" instead of guessing.',
      skills: ['async-error-handling', 'async-control-flow'],
    }),
    quiz({
      slug: 'quiz-test-strategy',
      prompt: 'Having built list/create/get/toggle/remove as factory-made handlers over plain arrays, which testing claim is TRUE?',
      options: [
        'These tests prove the API works end to end, network and framework included',
        'They check the HTTP-free core fast; a few real-server tests cover wiring',
        'Testing with fake res objects proves nothing',
        'Only manual testing with curl counts',
      ],
      answer: 1,
      explanation:
        'The fake-res tests ARE the bulk of a healthy pyramid: they pin every branch of your logic at microsecond speed. What they cannot see — real body parsing, header casing, the actual Express router — needs a handful of integration tests against a running server. The factory pattern is what made the bottom of the pyramid this wide and cheap.',
    }),
    codeEx({
      slug: 'remove-todo-handler',
      title: 'DELETE /todos/:id',
      prompt: code`
        Export \`makeRemoveTodo(todos)\` (array store). Parse the id (NaN → \`400\` as in toggle). Find the todo's INDEX:
        - not found → \`404\` \`{ error: { code: 'NOT_FOUND', message: 'todo <id> not found' } }\`
        - found → remove it from the array (splice) and respond \`204\` with no body.
      ` + CONV,
      difficulty: 2,
      starter: 'export function makeRemoveTodo(todos) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeRemoveTodo(todos) {
          return (req, res) => {
            const id = Number.parseInt(req.params.id, 10);
            if (Number.isNaN(id)) {
              return res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'id must be a number' } });
            }
            const index = todos.findIndex((t) => t.id === id);
            if (index === -1) {
              return res.status(404).json({ error: { code: 'NOT_FOUND', message: \`todo \${id} not found\` } });
            }
            todos.splice(index, 1);
            res.status(204);
          };
        }
      `,
      tests: [
        {
          name: 'removes and 204s',
          code: `assert.equal(typeof mod.makeRemoveTodo, 'function', 'export makeRemoveTodo'); const todos = [{ id: 1, title: 'a', done: false, priority: 1 }, { id: 2, title: 'b', done: false, priority: 2 }]; const h = mod.makeRemoveTodo(todos); ${RES} h({ method: 'DELETE', path: '/todos/1', params: { id: '1' }, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 204); assert.equal(res.body, undefined); assert.deepStrictEqual(todos.map(t => t.id), [2]);`,
        },
        {
          name: '404 on absent id',
          code: `const h = mod.makeRemoveTodo([]); ${RES} h({ method: 'DELETE', path: '/todos/5', params: { id: '5' }, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 404);`,
        },
        {
          name: '400 on garbage id',
          code: `const h = mod.makeRemoveTodo([]); ${RES} h({ method: 'DELETE', path: '/todos/x', params: { id: 'x' }, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 400);`,
        },
      ],
      hints: [
        'findIndex (not find) — splice needs the position.',
        '-1 is the miss sentinel, and the 404 branch.',
      ],
      explanation:
        'Array stores need `findIndex` + `splice` where the Map had `delete` — same semantics, clunkier tool (one more argument for Maps keyed by id, or a real database). The response discipline holds: 400 for unparseable identity, 404 for absent, 204 with silence for success.',
    }),
    codeEx({
      slug: 'secured-stats-handler',
      title: 'GET /todos/stats, scoped to the caller',
      prompt: code`
        Export \`makeSecuredStats(todos, usersByToken)\` returning a handler for \`GET /todos/stats\`. Todos look like \`{ id, title, done, createdBy }\`.
        1. Authentication: \`Authorization\` must be exactly \`'Bearer <token>'\` with a token present in \`usersByToken\` → else \`401\` \`{ error: { code: 'UNAUTHORIZED', message: 'authentication required' } }\`.
        2. Scope: an \`'admin'\` sees stats over ALL todos; anyone else only over todos whose \`createdBy\` equals their \`user.id\`.
        3. Respond \`200\` with \`{ data: { total, done, open } }\` for that scope.

        A query parameter must NOT widen the scope: \`?all=true\` from a non-admin is ignored.
      ` + CONV,
      difficulty: 2,
      starter: 'export function makeSecuredStats(todos, usersByToken) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeSecuredStats(todos, usersByToken) {
          return (req, res) => {
            const value = req.headers.authorization;
            const parts = typeof value === 'string' ? value.split(' ') : [];
            const user = parts.length === 2 && parts[0] === 'Bearer' && parts[1] !== '' ? usersByToken[parts[1]] : undefined;
            if (!user) {
              return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'authentication required' } });
            }
            const scope = user.role === 'admin' ? todos : todos.filter((t) => t.createdBy === user.id);
            const done = scope.filter((t) => t.done).length;
            res.status(200).json({ data: { total: scope.length, done, open: scope.length - done } });
          };
        }
      `,
      tests: [
        {
          name: 'missing or malformed auth → 401',
          code: `assert.equal(typeof mod.makeSecuredStats, 'function', 'export makeSecuredStats'); const h = mod.makeSecuredStats([], { t1: { id: 'u1', role: 'viewer' } }); for (const authorization of [undefined, 'Bearer', 'Basic t1', 'Bearer nope', 'bearer t1']) { ${RES} h({ method: 'GET', path: '/todos/stats', params: {}, query: {}, headers: authorization === undefined ? {} : { authorization }, body: null }, res); assert.equal(res.statusCode, 401, String(authorization)); assert.deepStrictEqual(res.body, { error: { code: 'UNAUTHORIZED', message: 'authentication required' } }); }`,
        },
        {
          name: 'non-admin sees only their own todos, even with ?all=true',
          code: `const todos = [{ id: 1, title: 'a', done: true, createdBy: 'u1' }, { id: 2, title: 'b', done: false, createdBy: 'u2' }, { id: 3, title: 'c', done: false, createdBy: 'u1' }]; const h = mod.makeSecuredStats(todos, { t1: { id: 'u1', role: 'editor' } }); ${RES} h({ method: 'GET', path: '/todos/stats', params: {}, query: { all: 'true' }, headers: { authorization: 'Bearer t1' }, body: null }, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { data: { total: 2, done: 1, open: 1 } });`,
        },
        {
          name: 'admin sees everything',
          code: `const todos = [{ id: 1, title: 'a', done: true, createdBy: 'u1' }, { id: 2, title: 'b', done: false, createdBy: 'u2' }, { id: 3, title: 'c', done: true, createdBy: 'u3' }]; const h = mod.makeSecuredStats(todos, { ta: { id: 'boss', role: 'admin' } }); ${RES} h({ method: 'GET', path: '/todos/stats', params: {}, query: {}, headers: { authorization: 'Bearer ta' }, body: null }, res); assert.deepStrictEqual(res.body, { data: { total: 3, done: 2, open: 1 } });`,
        },
        {
          name: 'user with no todos gets zeros; store untouched',
          code: `const todos = [{ id: 1, title: 'a', done: true, createdBy: 'u1' }]; const snap = JSON.stringify(todos); const h = mod.makeSecuredStats(todos, { t9: { id: 'u9', role: 'viewer' } }); ${RES} h({ method: 'GET', path: '/todos/stats', params: {}, query: {}, headers: { authorization: 'Bearer t9' }, body: null }, res); assert.deepStrictEqual(res.body, { data: { total: 0, done: 0, open: 0 } }); assert.equal(JSON.stringify(todos), snap);`,
        },
      ],
      hints: [
        'Authenticate first. No user means stop with 401.',
        'Pick the scope from the authenticated role only. Never read it from req.query.',
        'Then count done in that scope; open is total minus done.',
      ],
      explanation:
        'The capstone gates an action (create) by role. This handler instead uses role to scope the data: everyone may call it, but the rows they can see differ. The scope comes only from the authenticated identity. A client-controlled `?all=true` that widened the scope would be a textbook broken-object-level-authorization bug, and the second test checks exactly that.',
    }),
    codeEx({
      slug: 'todos-api-capstone',
      title: 'Capstone: the secured /todos API',
      prompt: code`
        The final assembly. Export \`makeTodosApi(todos, usersByToken)\` returning \`{ list, create }\` where BOTH handlers require authentication, and creation additionally requires a role.

        Auth (both handlers, first): Authorization must be exactly \`'Bearer <token>'\` with a token in \`usersByToken\` → else \`401\` \`{ error: { code: 'UNAUTHORIZED', message: 'authentication required' } }\` (one message for all auth failures here).

        \`list\`: after auth, respond \`200\` with \`{ data }\` — the todos filtered to \`done: false\` ONLY when \`req.query.open\` is \`'true'\`, else all todos. (No pagination here.)

        \`create\`: after auth, the user's \`role\` must be \`'editor'\` or \`'admin'\` → else \`403\` \`{ error: { code: 'FORBIDDEN', message: 'requires one of: editor, admin' } }\`. Then \`title\` must be a non-empty string → else \`400\` \`{ error: { code: 'VALIDATION', message: 'title is required' } }\`. Then push \`{ id: max+1 (or 1), title, done: false, priority: 3, createdBy: user.id }\` and respond \`201\` \`{ data: todo }\`.
      ` + CONV,
      difficulty: 3,
      starter: code`
        export function makeTodosApi(todos, usersByToken) {
          // return { list, create }
        }
      `,
      solution: code`
        export function makeTodosApi(todos, usersByToken) {
          const authenticate = (req) => {
            const value = req.headers.authorization;
            const parts = typeof value === 'string' ? value.split(' ') : [];
            if (parts.length !== 2 || parts[0] !== 'Bearer' || parts[1] === '') return null;
            return usersByToken[parts[1]] ?? null;
          };
          const unauthorized = (res) =>
            res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'authentication required' } });
          return {
            list(req, res) {
              const user = authenticate(req);
              if (!user) return unauthorized(res);
              const data =
                req.query.open === 'true' ? todos.filter((t) => t.done === false) : todos;
              res.status(200).json({ data });
            },
            create(req, res) {
              const user = authenticate(req);
              if (!user) return unauthorized(res);
              if (!['editor', 'admin'].includes(user.role)) {
                return res.status(403).json({
                  error: { code: 'FORBIDDEN', message: 'requires one of: editor, admin' },
                });
              }
              const title = req.body?.title;
              if (typeof title !== 'string' || title === '') {
                return res.status(400).json({ error: { code: 'VALIDATION', message: 'title is required' } });
              }
              let max = 0;
              for (const t of todos) max = Math.max(max, t.id);
              const todo = { id: max + 1, title, done: false, priority: 3, createdBy: user.id };
              todos.push(todo);
              res.status(201).json({ data: todo });
            },
          };
        }
      `,
      tests: [
        {
          name: 'unauthenticated list → 401',
          code: `assert.equal(typeof mod.makeTodosApi, 'function', 'export makeTodosApi'); const api = mod.makeTodosApi([], {}); ${RES} api.list({ method: 'GET', path: '/todos', params: {}, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 401); assert.deepStrictEqual(res.body, { error: { code: 'UNAUTHORIZED', message: 'authentication required' } });`,
        },
        {
          name: 'authenticated list, open filter',
          code: `const todos = [{ id: 1, title: 'a', done: true, priority: 1 }, { id: 2, title: 'b', done: false, priority: 2 }]; const api = mod.makeTodosApi(todos, { t1: { id: 'u1', role: 'viewer' } }); ${RES} api.list({ method: 'GET', path: '/todos', params: {}, query: { open: 'true' }, headers: { authorization: 'Bearer t1' }, body: null }, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body.data.map(t => t.id), [2]);`,
        },
        {
          name: 'viewer cannot create → 403',
          code: `const api = mod.makeTodosApi([], { t1: { id: 'u1', role: 'viewer' } }); ${RES} api.create({ method: 'POST', path: '/todos', params: {}, query: {}, headers: { authorization: 'Bearer t1' }, body: { title: 'x' } }, res); assert.equal(res.statusCode, 403); assert.deepStrictEqual(res.body, { error: { code: 'FORBIDDEN', message: 'requires one of: editor, admin' } });`,
        },
        {
          name: 'editor creates with audit field',
          code: `const todos = [{ id: 4, title: 'old', done: false, priority: 1 }]; const api = mod.makeTodosApi(todos, { t2: { id: 'u2', role: 'editor' } }); ${RES} api.create({ method: 'POST', path: '/todos', params: {}, query: {}, headers: { authorization: 'Bearer t2' }, body: { title: 'Ship the course' } }, res); assert.equal(res.statusCode, 201); assert.deepStrictEqual(res.body.data, { id: 5, title: 'Ship the course', done: false, priority: 3, createdBy: 'u2' }); assert.equal(todos.length, 2);`,
        },
        {
          name: 'editor with bad body → 400, store clean',
          code: `const todos = []; const api = mod.makeTodosApi(todos, { t2: { id: 'u2', role: 'editor' } }); ${RES} api.create({ method: 'POST', path: '/todos', params: {}, query: {}, headers: { authorization: 'Bearer t2' }, body: {} }, res); assert.equal(res.statusCode, 400); assert.equal(todos.length, 0);`,
        },
        {
          name: 'unknown token on create → 401 before any other check',
          code: `const api = mod.makeTodosApi([], { t1: { id: 'u1', role: 'admin' } }); ${RES} api.create({ method: 'POST', path: '/todos', params: {}, query: {}, headers: { authorization: 'Bearer wrong' }, body: { title: 'x' } }, res); assert.equal(res.statusCode, 401);`,
        },
      ],
      hints: [
        'Write authenticate(req) → user-or-null ONCE inside the factory; both handlers call it.',
        'Gauntlet order in create: 401 → 403 → 400 → mutate → 201.',
        'createdBy comes from the TOKEN (req.user equivalent), never from the body.',
      ],
      explanation:
        'The whole course in one factory: shared auth as a private closure helper, the 401→403→400→201 gauntlet in canonical order (identity before permission before validity — each check meaningless without the previous), the viewer/editor split showing role granularity, and `createdBy` sourced from the authenticated identity rather than the body (clients do not get to claim authorship). You have now built every layer of a backend web API as pure, tested functions — Express will feel like familiar furniture when you meet the real thing.',
    }),
    writtenEx({
      slug: 'review-todo-update',
      title: 'Checkpoint: review a PATCH /todos/:id pull request',
      format: 'pr-review',
      prompt: code`
        A teammate opens PR #57, "Add todo editing". The app already has the pieces from this course: \`makeAuth\` sets \`req.user = { id, role }\` from a Bearer token, todos are \`{ id, title, done, priority, createdBy }\`, and every other endpoint uses the error envelope \`{ error: { code, message } }\`.

        **Product contract:** the creator of a todo or an \`admin\` may edit it. Only \`title\` (non-empty string, at most 100 chars), \`done\` (boolean) and \`priority\` (integer 1-5) are editable. \`id\` and \`createdBy\` never change. Unknown ids → 404.

        \`\`\`diff
        --- a/src/todos/routes.js
        +++ b/src/todos/routes.js
        @@ -40,6 +40,24 @@ router.post('/todos', auth, requireAnyRole(['editor', 'admin']), createTodo);
         router.delete('/todos/:id', auth, removeTodo);
        +
        +router.patch('/todos/:id', auth, (req, res) => {
        +  const todo = todos.find((t) => t.id == req.params.id);
        +  if (!todo) {
        +    return res.status(200).json({ ok: false, message: 'no such todo' });
        +  }
        +  try {
        +    if (req.body.title.length > 100) {
        +      return res.status(400).json({ message: 'title too long' });
        +    }
        +    Object.assign(todo, req.body);
        +    res.json({ data: todo });
        +  } catch (err) {
        +    res.status(500).json({ error: { code: 'INTERNAL', message: err.stack } });
        +  }
        +});
        \`\`\`

        **PR description:** "Tested manually: editing my own todo's title works and returns 200."

        Write the review: your merge recommendation, each blocking finding tied to a line of the diff (with a concrete request that shows the problem), the corrected handler logic in prose or code, and the regression tests you would require.
      `,
      starter: 'Recommendation:\n\nFindings (line → problem → example request):\n\nCorrected logic:\n\nRegression tests:\n',
      solution: code`
        Request changes. The happy path works, but the handler breaks the authorization, validation, and error contracts that every other endpoint follows.

        1. Authorization is missing. The route runs auth but never compares req.user.id with todo.createdBy. Any logged-in viewer can PATCH /todos/3 and edit another user's todo. Add: if (todo.createdBy !== req.user.id && req.user.role !== 'admin') respond 403 FORBIDDEN (or 404 if we decide to hide existence). That check goes after the lookup and before any write.
        2. Mass assignment. Object.assign(todo, req.body) copies every field, so { "createdBy": "me", "id": 99 } reassigns ownership and identity. Build the update from an allowlist (title, done, priority) and reject or ignore id and createdBy consistently.
        3. Validation is incomplete and crashes. req.body.title.length throws a TypeError when title is absent, so a valid { "done": true } request returns 500, and a null body does too. Validate each provided field: title is a trimmed non-empty string of at most 100 chars, done is a boolean (false must stay allowed), and priority is an integer from 1 to 5. Collect the errors and answer 400 VALIDATION before mutating anything.
        4. The error contract is broken. Not-found returns 200 with { ok: false } instead of 404 NOT_FOUND, the 400 body lacks the { error: { code, message } } envelope, and the 500 leaks err.stack to the client. Use the shared error helpers or wrapper: 404 NOT_FOUND, 400 VALIDATION, and a generic 500 'internal error' with the stack only in the server logs.
        5. Minor: t.id == req.params.id relies on loose equality. Parse the id with Number.parseInt and answer 400 for NaN, as the other /todos/:id handlers do.

        Required tests: a non-owner viewer gets 403 and the todo is unchanged; an admin may edit; { createdBy, id } in the body cannot change them; { done: true } alone succeeds (no 500); { done: false } is accepted; an empty title, a 101-char title, priority 0 or 2.5 each give 400 with no mutation; an unknown id gives 404 with the envelope; a forced internal error gives 500 without a stack in the body.
      `,
      rubric: [
        { id: 'ownership-check', label: 'Identifies that any authenticated user can edit any todo and adds a creator-or-admin check before the write, with a cross-user example request.' },
        { id: 'mass-assignment', label: 'Flags Object.assign(todo, req.body) as mass assignment that can change createdBy/id and replaces it with an allowlist of title, done and priority.' },
        { id: 'field-validation', label: 'Notes that req.body.title.length crashes when title is absent and specifies per-field validation (title length, boolean done including false, integer priority 1-5) that runs before mutation.' },
        { id: 'error-envelope', label: 'Points out the 200-for-not-found, the missing { error: { code, message } } envelope on 400, and the stack trace leaked in the 500, and gives the correct statuses and codes.' },
        { id: 'regression-tests', label: 'Lists at least four concrete regression tests, including a non-owner rejection and a protected-field attempt, each asserting that the stored todo is unchanged.' },
        { id: 'recommendation', label: 'Gives an explicit request-changes recommendation grounded in the findings, not in style preferences.' },
      ],
      hints: [
        'Who is allowed to change this todo, and where does the handler check it?',
        'Read Object.assign(todo, req.body) as an attacker who controls every key in the body.',
        'Compare every response in the diff with the error contract used by the rest of the API.',
      ],
      explanation:
        'This checkpoint combines the three concerns the course drilled separately. Authentication answers who is calling; the object-level check answers whether they may touch this row. Mass assignment turns a valid session into control over fields the client should never set. A consistent error contract (correct status, stable code, no internal detail) is what lets clients and monitoring rely on the API. The PR\'s manual test covered only the one path where none of these problems show up, which is why a review should ask for tests aimed at the trust boundaries.',
    }),
  ]
);

export default module_('middleware-and-routing', 'Middleware & Routing', [
  middlewareChainLesson,
  authLesson,
  routingLesson,
  integrationLesson,
]);
