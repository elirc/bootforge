import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';

// The fake-res recorder the tests construct for every handler exercise.
const RES =
  'const res = { statusCode: 200, body: undefined, status(c){ this.statusCode = c; return this; }, json(b){ this.body = b; return this; } };';

// Shared prompt tail restating the simulation convention.
const CONV =
  '\n\n*(Simulation convention: `req` is a plain object `{ method, path, params, query, body, headers }`; `res` is a recorder the tests provide — `statusCode` starts at 200, `body` starts undefined, and `status(code)` / `json(body)` each record their argument and return `res` so calls chain.)*';

// ---------- Lesson: handler-basics ----------

const handlerBasicsLesson = lesson(
  'handler-basics',
  'Handlers & the Fake res',
  `
> **Retrieve from course 9.** A handler's whole job is the answer: a status chosen by scenario (201 for create, 204 with no body, 404 for missing) and the error envelope \`{ error: { code, message } }\`, both owned by [HTTP & REST: status codes](/lesson/http-rest/http/status-codes). The opening items re-ask them; this lesson's new angle is the Express code that sends them.

## Express mechanics, minus the server

An Express route handler is just a function of two arguments:

\`\`\`js
function health(req, res) {
  res.status(200).json({ status: 'ok' });
}
\`\`\`

\`req\` describes the incoming request; \`res\` is how you answer. Most drills in this course run your handler against a **simulated** \`req\` and \`res\`, which is faithful enough that everything you write is real Express muscle memory. The last two exercises of each lesson are the real thing: you export \`createApp(deps)\`, the grader starts your Express app on \`127.0.0.1\` and sends it real HTTP requests, and the tests check status codes, headers and JSON bodies as a client sees them.

**The convention used by every exercise in this course:**

- \`req\` is a plain object: \`{ method, path, params, query, body, headers }\` (exercises tell you which fields matter).
- \`res\` is a **recorder, constructed by the tests**:

\`\`\`js
const res = {
  statusCode: 200,          // default, like Express
  body: undefined,
  status(c) { this.statusCode = c; return this; },
  json(b)   { this.body = b;       return this; },
};
health({ method: 'GET', path: '/health' }, res);
res.statusCode  // 200
res.body        // { status: 'ok' }
\`\`\`

Walk through it: \`status(c)\` records the code **and returns \`res\`** — that return value is the whole trick behind the chain \`res.status(201).json(...)\`. \`json(b)\` records the body. After the handler runs, the test just inspects \`res.statusCode\` and \`res.body\`. Handlers return nothing; **responding IS the output**.

One more convention: a **204 No Content** response calls \`res.status(204)\` and never calls \`json\` — the body stays \`undefined\`.

### 400 or 422?

Two client errors look alike, and this course keeps them apart from the first handler (the same rule as [HTTP & REST: status codes](/lesson/http-rest/http/status-codes) and the CRUD track's [House API Conventions](/lesson/crud-updates/patch-semantics/house-conventions)):

- **400** \`BAD_REQUEST\`: the request cannot be read. Malformed JSON, a body that is not an object, an id or query value that does not parse.
- **422** \`VALIDATION\`: the body was read, and a field breaks a rule. \`name\` is missing, empty or the wrong type.

The client's next move differs: a 400 means "send a request that makes sense", a 422 means "fix this field".

### Common mistakes

- Returning data from a handler instead of calling \`res.json\`. Express ignores your return value; so do our tests.
- Forgetting that \`res.json()\` without \`status()\` means 200 — fine for success, wrong for errors.
`,
  [
    quiz({
      slug: 'quiz-handler-signature',
      prompt: 'What is the signature of a basic Express-style route handler?',
      options: [
        '`(req, res) => void`',
        '`(res, req) => void` — response first',
        '`(req) => response` — return the response object',
        '`(url, body) => json`',
      ],
      answer: 0,
      explanation:
        'Request first, response second, return value ignored — the handler *acts on* `res` rather than returning anything. Getting the argument order backwards is a rite of passage; the bugs it causes (calling `.json` on the request) at least fail loudly.',
    }),
    quiz({
      slug: 'quiz-chaining',
      prompt: 'Why does `res.status(404).json({ ... })` work as a chain?',
      options: [
        '`json` is a static method',
        '`status()` returns `res` itself',
        'JavaScript automatically chains any two method calls',
        'It only works in our simulation, not in real Express',
      ],
      answer: 1,
      explanation:
        '`status(c) { this.statusCode = c; return this; }` — the `return this` is the entire mechanism, in our recorder and in real Express alike. Any method that returns its own object enables fluent chaining; you have met this before with string methods, where each call returns a new string.',
    }),
    quiz({
      slug: 'quiz-default-status',
      prompt: 'A handler calls `res.json({ data: [] })` and never touches `status`. What status goes out?',
      options: ['0 — unset', '200 — the default', '204 — empty-ish body', 'It throws: status is required'],
      answer: 1,
      explanation:
        'Both Express and our recorder start `statusCode` at 200, so plain `res.json(...)` is a 200 response. That default is why success paths look so terse — and why forgetting `status(400)` on an error path silently ships the error as a success.',
    }),
    quiz({
      slug: 'quiz-double-respond',
      prompt: 'In our simulation, a buggy handler calls `res.status(400).json(a)` and then later `res.status(200).json(b)`. What does the test observe?',
      options: [
        'The first response wins: 400 with body `a`, and the later calls are ignored',
        'The last calls win: 200 with body `b`',
        'An exception on the second `json`, because the response is already sent',
        'Both bodies, merged into one object',
      ],
      answer: 1,
      explanation:
        'The recorder has no memory of "already sent" — later writes overwrite earlier ones, so the accidental 200 wins. (Real Express throws `ERR_HTTP_HEADERS_SENT` on the second attempt — louder, but still a bug.) The fix is the same in both worlds: `return` after responding. The next lessons drill that habit.',
    }),
    quiz({
      slug: 'quiz-json-payloads',
      prompt: 'Which values can `res.json(...)` meaningfully carry as a response body?',
      options: [
        'Only objects',
        'Any JSON value: objects, arrays, strings, numbers, booleans, or null',
        'Only objects and arrays, because a JSON text must have one of them at the top level',
        'Only strings',
      ],
      answer: 1,
      explanation:
        '`res.json(42)` or `res.json("ok")` are legal JSON documents. (The old RFC 4627 required an object or array at the top level; RFC 8259, the current standard, allows any value.) APIs still standardize on object envelopes (`{ data: ... }`) because objects can grow fields compatibly — a bare `42` response that later needs metadata becomes a breaking change. Legal ≠ advisable.',
    }),
    outputEx({
      slug: 'output-recorder-basics',
      code: code`
        const res = {
          statusCode: 200,
          body: undefined,
          status(c) { this.statusCode = c; return this; },
          json(b) { this.body = b; return this; },
        };
        function teapot(req, res) {
          res.status(418).json({ error: 'I am a teapot' });
        }
        teapot({ method: 'GET', path: '/brew' }, res);
        console.log(res.statusCode);
        console.log(res.body.error);
      `,
      explanation:
        'The whole testing story in nine lines: build the recorder, run the handler against it, inspect what was recorded. The handler never knows it is talking to a fake — that is what makes handlers testable without a server.',
    }),
    outputEx({
      slug: 'output-chain-return',
      difficulty: 2,
      code: code`
        const res = {
          statusCode: 200,
          body: undefined,
          status(c) { this.statusCode = c; return this; },
          json(b) { this.body = b; return this; },
        };
        const back = res.status(201);
        console.log(back === res);
        res.json({ id: 1 });
        console.log(res.statusCode);
        console.log(res.body.id);
      `,
      hints: ['What does status() return?'],
      explanation:
        '`back === res` is `true` — `status` hands you the same object back, which is why you can keep calling methods on the result. The two calls could equally have been written as the chain `res.status(201).json({ id: 1 })`; it is the same two invocations.',
    }),
    ...variants(
      [
        {
          slug: 'handler-health',
          fn: 'health',
          title: 'Health check',
          desc: 'responds `200` with body `{ status: \'ok\' }` — the endpoint every load balancer polls',
          status: 200,
          bodyJs: "{ status: 'ok' }",
          sol: "export function health(req, res) {\n  res.status(200).json({ status: 'ok' });\n}",
          why: "One chain, no logic — but it is a complete, correct handler. Load balancers call routes like this every few seconds and only look at the status code; the body is a courtesy for humans.",
        },
        {
          slug: 'handler-version',
          fn: 'version',
          title: 'Version endpoint',
          desc: "responds `200` with `{ version: '1.0.0' }`",
          status: 200,
          bodyJs: "{ version: '1.0.0' }",
          sol: "export function version(req, res) {\n  res.status(200).json({ version: '1.0.0' });\n}",
          why: 'Same shape as health — a fixed 200 payload. Version endpoints earn their keep during incident response: "which build is actually running in prod?"',
        },
        {
          slug: 'handler-teapot',
          fn: 'teapot',
          title: 'The teapot',
          desc: "responds `418` with the error envelope `{ error: { code: 'TEAPOT', message: \"I'm a teapot\" } }`",
          status: 418,
          bodyJs: '{ error: { code: \'TEAPOT\', message: "I\'m a teapot" } }',
          sol: 'export function teapot(req, res) {\n  res.status(418).json({ error: { code: \'TEAPOT\', message: "I\'m a teapot" } });\n}',
          why: "418 is a real RFC status (an April Fools RFC, but servers genuinely ship it). More importantly: this is your first non-200 — note that nothing changes structurally, you just pass a different code and an error-shaped body.",
        },
        {
          slug: 'handler-not-found',
          fn: 'notFoundHandler',
          title: 'Fallback 404',
          desc: "responds `404` with `{ error: { code: 'NOT_FOUND', message: 'route not found' } }` — the catch-all when no route matches",
          status: 404,
          bodyJs: "{ error: { code: 'NOT_FOUND', message: 'route not found' } }",
          sol: "export function notFoundHandler(req, res) {\n  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'route not found' } });\n}",
          why: 'Every API needs a terminal "nothing matched" handler, and it should speak the same error envelope as everything else — a client should not be able to tell your 404s from your 400s by SHAPE, only by code.',
        },
        {
          slug: 'handler-ping',
          fn: 'ping',
          title: 'Ping',
          desc: "responds `200` with `{ message: 'pong' }`",
          status: 200,
          bodyJs: "{ message: 'pong' }",
          sol: "export function ping(req, res) {\n  res.status(200).json({ message: 'pong' });\n}",
          why: "The classic connectivity check. Note the body key is `message` — pick response key names deliberately and reuse them; ad-hoc keys (`msg`, `text`, `result`) breed client-side guesswork.",
        },
        {
          slug: 'handler-unauthorized',
          fn: 'mustLogIn',
          title: 'The 401 wall',
          desc: "responds `401` with `{ error: { code: 'UNAUTHORIZED', message: 'authentication required' } }` — what auth middleware sends when no credentials arrive",
          status: 401,
          bodyJs: "{ error: { code: 'UNAUTHORIZED', message: 'authentication required' } }",
          sol: "export function mustLogIn(req, res) {\n  res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'authentication required' } });\n}",
          why: 'You will meet this exact response again in the middleware module — it is the short-circuit an auth middleware fires before any handler runs. The deliberately generic message gives attackers nothing to work with.',
        },
        {
          slug: 'handler-rate-limited',
          fn: 'rateLimited',
          title: 'The 429 response',
          desc: "responds `429` with `{ error: { code: 'RATE_LIMITED', message: 'too many requests' } }`",
          status: 429,
          bodyJs: "{ error: { code: 'RATE_LIMITED', message: 'too many requests' } }",
          sol: "export function rateLimited(req, res) {\n  res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'too many requests' } });\n}",
          why: 'The response a rate limiter sends when a client exceeds its budget (a later challenge has you build the limiter itself). Real ones add a Retry-After header; the envelope stays the standard shape regardless.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          title: p.title,
          prompt: `Export a handler \`${p.fn}(req, res)\` that ${p.desc}.${CONV}`,
          difficulty: 1,
          starter: `export function ${p.fn}(req, res) {\n  // your code here\n}\n`,
          solution: p.sol,
          tests: [
            {
              name: `${p.fn} responds ${p.status}`,
              code: `assert.equal(typeof mod.${p.fn}, 'function', 'export ${p.fn}'); ${RES} mod.${p.fn}({ method: 'GET', path: '/', headers: {}, body: null }, res); assert.equal(res.statusCode, ${p.status}); assert.deepStrictEqual(res.body, ${p.bodyJs});`,
            },
          ],
          hints: ['One statement: chain status(...) and json(...).'],
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'handler-echo-body',
      title: 'Echo the body',
      prompt: `Export \`echoBody(req, res)\` that responds \`200\` with \`req.body\` as the response body, exactly as received.${CONV}`,
      difficulty: 2,
      starter: 'export function echoBody(req, res) {\n  // your code here\n}\n',
      solution: 'export function echoBody(req, res) {\n  res.status(200).json(req.body);\n}',
      tests: [
        {
          name: 'echoes an object body',
          code: `assert.equal(typeof mod.echoBody, 'function', 'export echoBody'); ${RES} mod.echoBody({ method: 'POST', path: '/echo', headers: {}, body: { a: 1, b: 'two' } }, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { a: 1, b: 'two' });`,
        },
        {
          name: 'echoes null',
          code: `${RES} mod.echoBody({ method: 'POST', path: '/echo', headers: {}, body: null }, res); assert.equal(res.statusCode, 200); assert.equal(res.body, null);`,
        },
      ],
      hints: ['The response body argument is just `req.body`.'],
      explanation:
        'Your first handler that READS the request. Echo endpoints look like toys but are real debugging tools (httpbin.org is a whole service of them) — when a client swears it sent something, an echo route settles it.',
    }),
    codeEx({
      slug: 'handler-echo-request-line',
      title: 'Describe the request',
      prompt: `Export \`whoCalled(req, res)\` that responds \`200\` with \`{ method, path }\` taken from the request.${CONV}`,
      difficulty: 2,
      starter: 'export function whoCalled(req, res) {\n  // your code here\n}\n',
      solution: 'export function whoCalled(req, res) {\n  res.status(200).json({ method: req.method, path: req.path });\n}',
      tests: [
        {
          name: 'reports method and path',
          code: `assert.equal(typeof mod.whoCalled, 'function', 'export whoCalled'); ${RES} mod.whoCalled({ method: 'DELETE', path: '/users/9', headers: {}, body: null }, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { method: 'DELETE', path: '/users/9' });`,
        },
        {
          name: 'different request, different answer',
          code: `${RES} mod.whoCalled({ method: 'GET', path: '/health', headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { method: 'GET', path: '/health' });`,
        },
      ],
      hints: ['Build a fresh object from two req fields: `{ method: req.method, path: req.path }`.'],
      explanation:
        'Reading two request fields and shaping a response object — the minimal version of what every real handler does. The response is a NEW object; handlers should never hand pieces of `req` back by reference when they intend a snapshot.',
    }),
    codeEx({
      slug: 'handler-greet',
      title: 'Greet by name',
      prompt: `Export \`greet(req, res)\` that responds \`200\` with \`{ message: 'Hello, <name>!' }\` using \`req.body.name\`. When \`req.body.name\` is missing or not a non-empty string (the body \`{}\` included), respond \`422\` with \`{ error: { code: 'VALIDATION', message: 'name is required' } }\`: the body was read, and a field breaks a rule.${CONV}`,
      difficulty: 2,
      starter: 'export function greet(req, res) {\n  // your code here\n}\n',
      solution: code`
        export function greet(req, res) {
          const name = req.body?.name;
          if (typeof name !== 'string' || name === '') {
            return res.status(422).json({ error: { code: 'VALIDATION', message: 'name is required' } });
          }
          res.status(200).json({ message: \`Hello, \${name}!\` });
        }
      `,
      tests: [
        {
          name: 'greets a valid name',
          code: `assert.equal(typeof mod.greet, 'function', 'export greet'); ${RES} mod.greet({ method: 'POST', path: '/greet', headers: {}, body: { name: 'Ada' } }, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { message: 'Hello, Ada!' });`,
        },
        {
          name: '422 on a body without a name',
          code: `${RES} mod.greet({ method: 'POST', path: '/greet', headers: {}, body: {} }, res); assert.equal(res.statusCode, 422); assert.deepStrictEqual(res.body, { error: { code: 'VALIDATION', message: 'name is required' } });`,
        },
        {
          name: '422 on empty name',
          code: `${RES} mod.greet({ method: 'POST', path: '/greet', headers: {}, body: { name: '' } }, res); assert.equal(res.statusCode, 422);`,
        },
        {
          name: '422 on non-string name',
          code: `${RES} mod.greet({ method: 'POST', path: '/greet', headers: {}, body: { name: 42 } }, res); assert.equal(res.statusCode, 422);`,
        },
      ],
      hints: [
        'Optional chaining `req.body?.name` reads the field without crashing if a body is missing.',
        'Validate first, respond 422 and RETURN, then the happy path below is unconditional.',
      ],
      explanation:
        'The validate-then-respond shape in miniature: the guard clause handles every bad value of `name` in one place, responds 422 (a field broke a rule), and, crucially, `return`s so the success line cannot also run. This early-return discipline is the fix for the double-respond bug from the quiz.',
    }),
    codeEx({
      slug: 'handler-no-content',
      title: '204: say nothing, correctly',
      prompt: `Export \`noContent(req, res)\` that responds \`204\` with NO body — call \`res.status(204)\` and never call \`json\`, so \`res.body\` stays \`undefined\`.${CONV}`,
      difficulty: 1,
      starter: 'export function noContent(req, res) {\n  // your code here\n}\n',
      solution: 'export function noContent(req, res) {\n  res.status(204);\n}',
      tests: [
        {
          name: '204 and no body',
          code: `assert.equal(typeof mod.noContent, 'function', 'export noContent'); ${RES} mod.noContent({ method: 'DELETE', path: '/x', headers: {}, body: null }, res); assert.equal(res.statusCode, 204); assert.equal(res.body, undefined);`,
        },
      ],
      hints: ['Just the status call. json(undefined) would record a body "event" — don\'t.'],
      explanation:
        "204 means 'done, nothing to say' — sending ANY body with it is a protocol violation real servers will strip. In our convention the distinction is visible: `res.body` stays `undefined` because `json` was never called. You will use this for every successful DELETE.",
    }),
    quiz({
      slug: 'quiz-204-convention',
      prompt: 'Per this course\'s convention, how does a handler produce a 204 No Content, and what will the tests see?',
      options: [
        '`res.status(204).json({})` — tests see body `{}`',
        '`res.status(204)` only; `body` stays `undefined`',
        '`res.json(204)`',
        '`res.status(204).json(null)` — tests see body `null`',
      ],
      answer: 1,
      explanation:
        'A 204 carries no body by definition, so the honest simulation is to never call `json` — leaving `res.body` as `undefined` proves no body event happened. `{}` or `null` would both be bodies, and real servers strip bodies from 204s anyway.',
    }),
    codeEx({
      slug: 'fix-missing-return',
      title: 'Fix: the overwritten 400',
      prompt: code`
        This handler is supposed to reject requests without an id — but valid AND invalid requests both come back 200. Fix it **without restructuring** (one keyword is missing).

        \`\`\`js
        export function getItem(req, res) {
          if (!req.params.id) {
            res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'id required' } });
          }
          res.status(200).json({ data: { id: req.params.id } });
        }
        \`\`\`
      ` + CONV,
      difficulty: 2,
      starter: code`
        export function getItem(req, res) {
          if (!req.params.id) {
            res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'id required' } });
          }
          res.status(200).json({ data: { id: req.params.id } });
        }
      `,
      solution: code`
        export function getItem(req, res) {
          if (!req.params.id) {
            return res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'id required' } });
          }
          res.status(200).json({ data: { id: req.params.id } });
        }
      `,
      tests: [
        {
          name: 'valid id → 200',
          code: `assert.equal(typeof mod.getItem, 'function', 'export getItem'); ${RES} mod.getItem({ method: 'GET', path: '/items/7', params: { id: '7' }, headers: {}, body: null }, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { data: { id: '7' } });`,
        },
        {
          name: 'missing id → 400 (not overwritten!)',
          code: `${RES} mod.getItem({ method: 'GET', path: '/items/', params: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 400); assert.deepStrictEqual(res.body, { error: { code: 'BAD_REQUEST', message: 'id required' } });`,
        },
      ],
      hints: [
        'After the 400 is recorded, does the function stop?',
        'Add `return` before the error response (returning the res call expression is the idiomatic one-liner).',
      ],
      explanation:
        'Without `return`, execution falls straight through the `if` and the 200 overwrites the 400 — the exact failure mode from the earlier quiz, now fixed by you. `return res.status(...).json(...)` returns a value nobody reads, and that is fine: the return is for CONTROL FLOW, not data. This missing-return bug is, no exaggeration, one of the most common Express bugs in production code.',
    }),
    codeEx({
      slug: 'make-static-handler',
      title: 'Handler factory',
      prompt: `Export \`makeStaticHandler(status, body)\` — a FACTORY that returns a handler \`(req, res)\` which always responds with that status and body. \`makeStaticHandler(503, { error: { code: 'MAINTENANCE', message: 'back soon' } })\` gives a handler for maintenance mode.${CONV}`,
      difficulty: 2,
      starter: 'export function makeStaticHandler(status, body) {\n  // return a handler\n}\n',
      solution: code`
        export function makeStaticHandler(status, body) {
          return (req, res) => {
            res.status(status).json(body);
          };
        }
      `,
      tests: [
        {
          name: 'returns a function',
          code: "assert.equal(typeof mod.makeStaticHandler, 'function', 'export makeStaticHandler'); assert.equal(typeof mod.makeStaticHandler(200, {}), 'function', 'factory must return a handler function');",
        },
        {
          name: 'maintenance handler',
          code: `${RES} const h = mod.makeStaticHandler(503, { error: { code: 'MAINTENANCE', message: 'back soon' } }); h({ method: 'GET', path: '/', headers: {}, body: null }, res); assert.equal(res.statusCode, 503); assert.deepStrictEqual(res.body, { error: { code: 'MAINTENANCE', message: 'back soon' } });`,
        },
        {
          name: 'two independent handlers',
          code: `${RES} const a = mod.makeStaticHandler(200, { ok: 1 }); const b = mod.makeStaticHandler(410, { gone: true }); a({}, res); assert.equal(res.statusCode, 200); const r2 = { statusCode: 200, body: undefined, status(c){ this.statusCode = c; return this; }, json(b2){ this.body = b2; return this; } }; b({}, r2); assert.equal(r2.statusCode, 410); assert.deepStrictEqual(r2.body, { gone: true });`,
        },
      ],
      hints: [
        'Return an arrow function that closes over status and body.',
        'The factory runs once; the returned handler runs per request.',
      ],
      explanation:
        'A closure: the returned handler remembers `status` and `body` from its creation. Factories-returning-handlers is the central pattern of this whole course — the next lessons use it to close over data stores and configuration. Note the third test: each call to the factory makes an independent handler; the closures do not interfere.',
    }),
    quiz({
      slug: 'quiz-factory-vs-handler',
      prompt: 'In `makeStaticHandler(503, body)`, when does the factory run and when does the returned handler run?',
      options: [
        'Both run once per request',
        'The factory runs once at setup; the handler runs per matching request',
        'The factory runs on every request, building a fresh handler that then runs once',
        'They are the same function',
      ],
      answer: 1,
      explanation:
        'Two lifetimes: setup time (factories, configuration, store injection) and request time (handlers). The factory runs once and captures `503` and `body` in a closure; every request then runs the same returned handler. Confusing them causes real bugs — expensive work accidentally placed in the handler runs on every request; per-request state accidentally placed in the factory is shared by all requests. Every `make...` in this course runs once; everything it returns runs per request.',
    }),
    outputEx({
      slug: 'output-closure-independence',
      difficulty: 2,
      code: code`
        function makeCounterHandler() {
          let count = 0;
          return () => {
            count += 1;
            return count;
          };
        }
        const a = makeCounterHandler();
        const b = makeCounterHandler();
        console.log(a());
        console.log(a());
        console.log(b());
      `,
      hints: ['Each factory call creates a fresh count variable.'],
      explanation:
        'Each call to the factory creates a NEW `count` in a new closure: `a` counts 1, 2 while `b` starts over at 1. This independence is why tests can call `makeUserHandlers(new Map())` per test and never leak state between them — and why a shared store must be passed IN if sharing is what you want.',
    }),
    codeEx({
      slug: 'handler-echo-header',
      title: 'Read a request header',
      prompt: `Export \`echoRequestId(req, res)\` — respond \`200\` with \`{ requestId: <value of the 'x-request-id' header> }\`, or \`{ requestId: 'none' }\` when the header (lowercase key in \`req.headers\`) is absent.${CONV}`,
      difficulty: 2,
      starter: 'export function echoRequestId(req, res) {\n  // your code here\n}\n',
      solution: code`
        export function echoRequestId(req, res) {
          res.status(200).json({ requestId: req.headers['x-request-id'] ?? 'none' });
        }
      `,
      tests: [
        {
          name: 'echoes the header',
          code: `assert.equal(typeof mod.echoRequestId, 'function', 'export echoRequestId'); ${RES} mod.echoRequestId({ method: 'GET', path: '/x', headers: { 'x-request-id': 'req-42' }, body: null }, res); assert.deepStrictEqual(res.body, { requestId: 'req-42' });`,
        },
        {
          name: 'absent header → none',
          code: `${RES} mod.echoRequestId({ method: 'GET', path: '/x', headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { requestId: 'none' });`,
        },
      ],
      hints: ["Bracket access with the lowercase name, defaulted with `??`."],
      explanation:
        'Headers are the third input channel (after params and query), and `x-request-id` is the classic one: clients send it so that your logs and their logs can be correlated across the boundary. The `?? \'none\'` keeps the response shape stable whether or not the client participated.',
    }),
    codeEx({
      slug: 'handler-from-result',
      title: 'Challenge: result → response',
      prompt: code`
        In the HTTP course you built pure functions returning \`{ ok: true, ... }\` / \`{ ok: false, ... }\` results. Bridge them to handlers.

        Export \`respondWith(res, result)\` where \`result\` is either
        - \`{ ok: true, data }\` → respond \`200\` with \`{ data }\`
        - \`{ ok: true, data, status }\` → same but with that status (e.g. 201)
        - \`{ ok: false, status, code, message }\` → respond with that status and \`{ error: { code, message } }\`
      ` + CONV,
      difficulty: 3,
      starter: 'export function respondWith(res, result) {\n  // your code here\n}\n',
      solution: code`
        export function respondWith(res, result) {
          if (result.ok) {
            res.status(result.status ?? 200).json({ data: result.data });
          } else {
            res.status(result.status).json({ error: { code: result.code, message: result.message } });
          }
        }
      `,
      tests: [
        {
          name: 'ok result → 200 envelope',
          code: `assert.equal(typeof mod.respondWith, 'function', 'export respondWith'); ${RES} mod.respondWith(res, { ok: true, data: [1, 2] }); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { data: [1, 2] });`,
        },
        {
          name: 'ok with explicit 201',
          code: `${RES} mod.respondWith(res, { ok: true, data: { id: 1 }, status: 201 }); assert.equal(res.statusCode, 201); assert.deepStrictEqual(res.body, { data: { id: 1 } });`,
        },
        {
          name: 'error result → error envelope',
          code: `${RES} mod.respondWith(res, { ok: false, status: 404, code: 'NOT_FOUND', message: 'user 9 not found' }); assert.equal(res.statusCode, 404); assert.deepStrictEqual(res.body, { error: { code: 'NOT_FOUND', message: 'user 9 not found' } });`,
        },
      ],
      hints: [
        'Branch on result.ok.',
        'Default the success status with `?? 200`.',
        'The error branch re-shapes flat fields into the nested envelope.',
      ],
      explanation:
        'This function is a seam: business logic stays pure (returns results, trivially unit-testable), and ONE adapter translates results into HTTP. Handlers shrink to `respondWith(res, doTheThing(req))`. Teams that build this seam get testable cores; teams that don\'t end up with business rules tangled into `res.status` calls everywhere. `?? 200` keeps the common success case terse while letting 201/204 override.',
    }),
  ]
);

// ---------- Lesson: route-params-and-query ----------

const paramsQueryLesson = lesson(
  'route-params-and-query',
  'Params & Query in Handlers',
  `
## The two input channels (besides the body)

When a router matches \`GET /users/42?fields=name\` against the pattern \`/users/:id\`, your handler receives both pieces, pre-split:

- \`req.params\` — values captured from the **path pattern**: \`{ id: '42' }\`
- \`req.query\` — the parsed **query string**: \`{ fields: 'name' }\`

Both arrive as **strings** (they came from a URL), and query parameters may simply be absent. So every handler that uses them follows the same ritual: **read → parse → validate → default/clamp → only then use.**

### Worked example

\`\`\`js
function getSquare(req, res) {
  const n = Number.parseInt(req.params.n, 10);
  if (Number.isNaN(n)) {
    return res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'n must be a number' } });
  }
  res.status(200).json({ result: n * n });
}
\`\`\`

Line by line: parse the param with an explicit radix; reject garbage with a 400 **and a return**; only the validated number reaches the logic. The 400 is the handler saying "your request, your problem" — precisely what 4xx means.

### Common mistakes

- \`req.params.id === 42\` — never true; params are strings. Compare against \`'42'\` or parse first.
- Using \`req.query.page\` in arithmetic without parsing. \`'2' * 1\` happens to work; \`'2' + 1\` is \`'21'\`. Parse explicitly, every time.
- Forgetting that a missing query param is \`undefined\` — default it before validating.
`,
  [
    quiz({
      slug: 'quiz-params-vs-query',
      prompt: 'Route pattern `/posts/:postId/comments`, actual request `GET /posts/10/comments?page=2`. What does the handler see?',
      options: [
        '`req.params = { postId: \'10\' }`, `req.query = { page: \'2\' }`',
        '`req.params = { postId: 10, page: 2 }`',
        '`req.query = { postId: \'10\', page: \'2\' }`',
        '`req.params = { postId: \'10\', page: \'2\' }`',
      ],
      answer: 0,
      explanation:
        'Pattern captures land in `params`; query-string pairs land in `query` — two separate objects, and every value a string. The router fills `params`; the query parser fills `query`; the handler consumes both.',
    }),
    quiz({
      slug: 'quiz-param-type',
      prompt: 'A user row has `id: 7` (a number). The handler does `users.find(u => u.id === req.params.id)` for the request `/users/7`. What happens?',
      options: [
        'Finds user 7',
        'Finds nothing',
        'Throws a TypeError',
        'Finds user 7 only in strict mode',
      ],
      answer: 1,
      explanation:
        "The silent killer of CRUD lesson one: `req.params.id` is the STRING '7', and strict equality against the number 7 is false, so `find` returns undefined and the handler 404s a user that exists. Either parse the param (`Number.parseInt`) or store string ids — but decide, and be consistent.",
    }),
    outputEx({
      slug: 'output-query-strings',
      code: code`
        const req = { params: { id: '7' }, query: { page: '2' } };
        console.log(typeof req.params.id);
        console.log(req.params.id === 7);
        console.log(req.query.page + 1);
        console.log(Number.parseInt(req.query.page, 10) + 1);
      `,
      explanation:
        "Everything out of a URL is a string: typeof says so, strict equality against a number fails, and `+ 1` concatenates to `'21'`. Only after `parseInt` does arithmetic behave. This four-line snippet is the whole lesson's thesis.",
    }),
    codeEx({
      slug: 'echo-param',
      title: 'Read a path param',
      prompt: `Export \`getUserId(req, res)\` that responds \`200\` with \`{ id: req.params.id }\` — the captured param, still a string.${CONV}`,
      difficulty: 1,
      starter: 'export function getUserId(req, res) {\n  // your code here\n}\n',
      solution: 'export function getUserId(req, res) {\n  res.status(200).json({ id: req.params.id });\n}',
      tests: [
        {
          name: 'echoes the id param',
          code: `assert.equal(typeof mod.getUserId, 'function', 'export getUserId'); ${RES} mod.getUserId({ method: 'GET', path: '/users/42', params: { id: '42' }, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { id: '42' });`,
        },
      ],
      hints: ['One property read, one json call.'],
      explanation:
        'A warmup to fix the mechanics: params live under `req.params`, keyed by the name after the `:` in the pattern. Notice the test passes `id: \'42\'` as a string — the router always does.',
    }),
    codeEx({
      slug: 'get-square',
      title: 'Parse-and-validate a param',
      prompt: `Export \`getSquare(req, res)\`: parse \`req.params.n\` with \`Number.parseInt(..., 10)\`. If the result is \`NaN\`, respond \`400\` with \`{ error: { code: 'BAD_REQUEST', message: 'n must be a number' } }\`; otherwise respond \`200\` with \`{ result: n * n }\`.${CONV}`,
      difficulty: 2,
      starter: 'export function getSquare(req, res) {\n  // your code here\n}\n',
      solution: code`
        export function getSquare(req, res) {
          const n = Number.parseInt(req.params.n, 10);
          if (Number.isNaN(n)) {
            return res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'n must be a number' } });
          }
          res.status(200).json({ result: n * n });
        }
      `,
      tests: [
        {
          name: 'squares a valid n',
          code: `assert.equal(typeof mod.getSquare, 'function', 'export getSquare'); ${RES} mod.getSquare({ method: 'GET', path: '/square/6', params: { n: '6' }, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { result: 36 });`,
        },
        {
          name: '400 on garbage',
          code: `${RES} mod.getSquare({ method: 'GET', path: '/square/banana', params: { n: 'banana' }, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 400); assert.deepStrictEqual(res.body, { error: { code: 'BAD_REQUEST', message: 'n must be a number' } });`,
        },
        {
          name: 'negative numbers square fine',
          code: `${RES} mod.getSquare({ method: 'GET', path: '/square/-3', params: { n: '-3' }, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { result: 9 });`,
        },
      ],
      hints: ['parse → Number.isNaN guard with 400 + return → compute.'],
      explanation:
        'The worked example from the explanation, written by your own hands: parse with a radix, guard with `Number.isNaN` (the reliable check — remember `NaN === NaN` is false), 400-and-return on garbage. The validated number — and only it — flows into the logic.',
    }),
    codeEx({
      slug: 'make-get-user',
      title: 'Look up by param',
      prompt: `Export a factory \`makeGetUser(users)\` taking an ARRAY of user objects \`{ id, name }\` (string ids). It returns a handler that finds the user whose \`id\` equals \`req.params.id\`: found → \`200\` with \`{ data: user }\`; not found → \`404\` with \`{ error: { code: 'NOT_FOUND', message: 'user <id> not found' } }\` (interpolate the requested id).${CONV}`,
      difficulty: 2,
      starter: 'export function makeGetUser(users) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeGetUser(users) {
          return (req, res) => {
            const user = users.find((u) => u.id === req.params.id);
            if (!user) {
              return res.status(404).json({
                error: { code: 'NOT_FOUND', message: \`user \${req.params.id} not found\` },
              });
            }
            res.status(200).json({ data: user });
          };
        }
      `,
      tests: [
        {
          name: 'finds an existing user',
          code: `assert.equal(typeof mod.makeGetUser, 'function', 'export makeGetUser'); const users = [{ id: '1', name: 'Ada' }, { id: '2', name: 'Bob' }]; const h = mod.makeGetUser(users); ${RES} h({ method: 'GET', path: '/users/2', params: { id: '2' }, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { data: { id: '2', name: 'Bob' } });`,
        },
        {
          name: '404 with the id in the message',
          code: `const h = mod.makeGetUser([{ id: '1', name: 'Ada' }]); ${RES} h({ method: 'GET', path: '/users/9', params: { id: '9' }, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 404); assert.deepStrictEqual(res.body, { error: { code: 'NOT_FOUND', message: 'user 9 not found' } });`,
        },
        {
          name: 'empty store always 404s',
          code: `const h = mod.makeGetUser([]); ${RES} h({ method: 'GET', path: '/users/1', params: { id: '1' }, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 404);`,
        },
      ],
      hints: [
        'The factory closes over `users`; the handler uses `.find` with a string comparison.',
        '`find` returns undefined on a miss — that drives the 404 branch.',
      ],
      explanation:
        'The factory pattern meets data: `users` is injected at creation time (the tests construct it; a real app would pass a DB-backed store), so the handler itself stays a pure function of its inputs. String-vs-string comparison sidesteps the type trap from the quiz. The 404 message interpolates the id — specific errors cut debugging time on both sides of the API.',
    }),
    codeEx({
      slug: 'limit-with-default',
      title: 'Query param with default & clamp',
      prompt: `Export \`getLimit(req, res)\`: read \`req.query.limit\`; default \`10\` when absent; parse with \`Number.parseInt(..., 10)\`; non-numeric or < 1 → \`400\` with \`{ error: { code: 'BAD_REQUEST', message: 'limit must be a positive number' } }\`; values over 50 are clamped to 50. Respond \`200\` with \`{ limit: <number> }\`.${CONV}`,
      difficulty: 2,
      starter: 'export function getLimit(req, res) {\n  // your code here\n}\n',
      solution: code`
        export function getLimit(req, res) {
          const raw = req.query.limit;
          if (raw === undefined) {
            return res.status(200).json({ limit: 10 });
          }
          const limit = Number.parseInt(raw, 10);
          if (Number.isNaN(limit) || limit < 1) {
            return res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'limit must be a positive number' } });
          }
          res.status(200).json({ limit: Math.min(limit, 50) });
        }
      `,
      tests: [
        {
          name: 'absent → default 10',
          code: `assert.equal(typeof mod.getLimit, 'function', 'export getLimit'); ${RES} mod.getLimit({ method: 'GET', path: '/items', params: {}, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { limit: 10 });`,
        },
        {
          name: 'valid value passes through',
          code: `${RES} mod.getLimit({ method: 'GET', path: '/items', params: {}, query: { limit: '25' }, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { limit: 25 });`,
        },
        {
          name: 'clamped to 50',
          code: `${RES} mod.getLimit({ method: 'GET', path: '/items', params: {}, query: { limit: '9999' }, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { limit: 50 });`,
        },
        {
          name: '400 on zero',
          code: `${RES} mod.getLimit({ method: 'GET', path: '/items', params: {}, query: { limit: '0' }, headers: {}, body: null }, res); assert.equal(res.statusCode, 400);`,
        },
        {
          name: 'limit=1 is the smallest valid value',
          code: `${RES} mod.getLimit({ method: 'GET', path: '/items', params: {}, query: { limit: '1' }, headers: {}, body: null }, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { limit: 1 });`,
        },
        {
          name: '400 on garbage',
          code: `${RES} mod.getLimit({ method: 'GET', path: '/items', params: {}, query: { limit: 'lots' }, headers: {}, body: null }, res); assert.equal(res.statusCode, 400); assert.deepStrictEqual(res.body, { error: { code: 'BAD_REQUEST', message: 'limit must be a positive number' } });`,
        },
      ],
      hints: [
        'Three distinct cases: absent (default), invalid (400), valid (clamp & respond).',
        'Absent is `undefined` — handle it BEFORE parsing, since the default needs no validation.',
      ],
      explanation:
        'Note the policy split: an ABSENT limit is fine (the API chooses a default), an INVALID limit is the client\'s error (400), and an oversized one is silently capped. Those three behaviors — default, reject, clamp — are deliberate design decisions you should be able to defend per-parameter. Clamping instead of rejecting large limits is kindness + self-protection in one move.',
    }),
    codeEx({
      slug: 'search-handler',
      title: 'Required query param',
      prompt: `Export a factory \`makeSearch(titles)\` (an array of strings). The returned handler reads \`req.query.q\`: when missing or empty → \`400\` with \`{ error: { code: 'BAD_REQUEST', message: 'q is required' } }\`. Otherwise respond \`200\` with \`{ data: matches }\` where matches are the titles containing \`q\` case-insensitively (preserve original order and casing).${CONV}`,
      difficulty: 2,
      starter: 'export function makeSearch(titles) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeSearch(titles) {
          return (req, res) => {
            const q = req.query.q;
            if (typeof q !== 'string' || q === '') {
              return res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'q is required' } });
            }
            const needle = q.toLowerCase();
            const matches = titles.filter((t) => t.toLowerCase().includes(needle));
            res.status(200).json({ data: matches });
          };
        }
      `,
      tests: [
        {
          name: 'case-insensitive matches',
          code: `assert.equal(typeof mod.makeSearch, 'function', 'export makeSearch'); const h = mod.makeSearch(['Clean Code', 'The Pragmatic Programmer', 'Code Complete']); ${RES} h({ method: 'GET', path: '/search', params: {}, query: { q: 'code' }, headers: {}, body: null }, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { data: ['Clean Code', 'Code Complete'] });`,
        },
        {
          name: 'missing q → 400',
          code: `const h = mod.makeSearch(['a']); ${RES} h({ method: 'GET', path: '/search', params: {}, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 400); assert.deepStrictEqual(res.body, { error: { code: 'BAD_REQUEST', message: 'q is required' } });`,
        },
        {
          name: 'no matches → empty data, still 200',
          code: `const h = mod.makeSearch(['Alpha']); ${RES} h({ method: 'GET', path: '/search', params: {}, query: { q: 'zzz' }, headers: {}, body: null }, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { data: [] });`,
        },
      ],
      hints: [
        'Lowercase BOTH sides once; filter with includes.',
        'Zero matches is a successful search — 200 with an empty array, never 404.',
      ],
      explanation:
        'Two API-design points hide in here. First: this endpoint REQUIRES its query param — defaults are not always right, and "search for nothing" is a client error. Second: an empty result set is a 200, not a 404 — the SEARCH succeeded; it found nothing. 404 is for "this route/resource does not exist", not "your query matched zero rows".',
    }),
    codeEx({
      slug: 'todo-filter-handler',
      title: 'Boolean query filter',
      prompt: `Export a factory \`makeTodoFilter(todos)\` (array of \`{ id, title, done }\`). The handler reads \`req.query.done\`: absent → \`200\` with ALL todos in \`{ data }\`; \`'true'\` / \`'false'\` → only todos whose \`done\` matches; any other value → \`400\` with \`{ error: { code: 'BAD_REQUEST', message: "done must be 'true' or 'false'" } }\`.${CONV}`,
      difficulty: 2,
      starter: 'export function makeTodoFilter(todos) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeTodoFilter(todos) {
          return (req, res) => {
            const raw = req.query.done;
            if (raw === undefined) {
              return res.status(200).json({ data: todos });
            }
            if (raw !== 'true' && raw !== 'false') {
              return res.status(400).json({ error: { code: 'BAD_REQUEST', message: "done must be 'true' or 'false'" } });
            }
            const wanted = raw === 'true';
            res.status(200).json({ data: todos.filter((t) => t.done === wanted) });
          };
        }
      `,
      tests: [
        {
          name: 'absent → all todos',
          code: `assert.equal(typeof mod.makeTodoFilter, 'function', 'export makeTodoFilter'); const todos = [{ id: 1, title: 'a', done: true }, { id: 2, title: 'b', done: false }]; const h = mod.makeTodoFilter(todos); ${RES} h({ method: 'GET', path: '/todos', params: {}, query: {}, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { data: todos });`,
        },
        {
          name: 'done=true filters',
          code: `const todos = [{ id: 1, title: 'a', done: true }, { id: 2, title: 'b', done: false }]; const h = mod.makeTodoFilter(todos); ${RES} h({ method: 'GET', path: '/todos', params: {}, query: { done: 'true' }, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { data: [{ id: 1, title: 'a', done: true }] });`,
        },
        {
          name: 'done=false filters',
          code: `const todos = [{ id: 1, title: 'a', done: true }, { id: 2, title: 'b', done: false }]; const h = mod.makeTodoFilter(todos); ${RES} h({ method: 'GET', path: '/todos', params: {}, query: { done: 'false' }, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { data: [{ id: 2, title: 'b', done: false }] });`,
        },
        {
          name: 'done=yes → 400',
          code: `const h = mod.makeTodoFilter([]); ${RES} h({ method: 'GET', path: '/todos', params: {}, query: { done: 'yes' }, headers: {}, body: null }, res); assert.equal(res.statusCode, 400);`,
        },
      ],
      hints: [
        "Three-way split: undefined / 'true' or 'false' / anything else.",
        "Convert once: `const wanted = raw === 'true'` — then compare booleans to booleans.",
      ],
      explanation:
        'The three-state boolean from the HTTP course, now driving a handler: absent means "no filter", and the strict `\'true\'`/`\'false\'` whitelist keeps the contract crisp (silently treating `done=yes` as false would hide client bugs). `t.done === wanted` compares boolean to boolean — the string never touches the data.',
    }),
    quiz({
      slug: 'quiz-pattern-no-match',
      prompt: 'The route is registered as `/users/:id`. A request arrives for `/users`. What happens?',
      options: [
        'The handler runs with `req.params.id` as `undefined`',
        'No match; the router moves on and the request 404s',
        'The handler runs with `req.params.id` as the empty string',
        'The router throws',
      ],
      answer: 1,
      explanation:
        '`/users/:id` has two segments; `/users` has one — no match, so the param handler is never consulted. Listing the collection needs its own route (`/users`). This is why CRUD registers list and get as two separate routes even though both are GETs on "users".',
    }),
    outputEx({
      slug: 'output-destructure-query',
      difficulty: 2,
      code: code`
        const req = { query: { page: '3' } };
        const { page = '1', perPage = '20' } = req.query;
        console.log(page);
        console.log(perPage);
        console.log(typeof page);
      `,
      hints: ['Destructuring defaults fire only for undefined properties.'],
      explanation:
        "Destructuring with defaults is a tidy first step for query handling: `page` was present so it keeps its value `'3'`, `perPage` was absent so the default `'20'` kicks in. But note the types — everything is STILL a string ('3', not 3); destructuring defaults replace the missing, they do not parse.",
    }),
    fnEx({
      slug: 'to-int-or',
      title: 'Tiny parsing helper',
      prompt:
        'Export `toIntOr(raw, fallback)` — `Number.parseInt(raw, 10)`; return the fallback when the result is `NaN`. The workhorse for optional numeric query params.',
      fn: 'toIntOr',
      cases: [
        { args: ['42', 1], expect: 42 },
        { args: [undefined, 1], expect: 1 },
        { args: ['abc', 7], expect: 7 },
        { args: ['-3', 1], expect: -3 },
      ],
      difficulty: 1,
      starter: 'export function toIntOr(raw, fallback) {\n  // your code here\n}\n',
      solution: code`
        export function toIntOr(raw, fallback) {
          const n = Number.parseInt(raw, 10);
          return Number.isNaN(n) ? fallback : n;
        }
      `,
      hints: ['parseInt, then a ternary on Number.isNaN.'],
      explanation:
        'Four lines that delete a dozen from every handler: `toIntOr(req.query.page, 1)` reads as intent. Note it deliberately does NOT clamp or floor — those are per-parameter policies layered on top; the helper does one job. (parseInt of undefined is NaN, so the missing case needs no special branch.)',
    }),
    codeEx({
      slug: 'shout-param',
      title: 'Transform a param',
      prompt: `Export \`shoutWord(req, res)\` for the route \`/shout/:word\` — respond \`200\` with \`{ shout: '<WORD>!' }\`: the param uppercased with \`'!'\` appended.${CONV}`,
      difficulty: 1,
      starter: 'export function shoutWord(req, res) {\n  // your code here\n}\n',
      solution: code`
        export function shoutWord(req, res) {
          res.status(200).json({ shout: req.params.word.toUpperCase() + '!' });
        }
      `,
      tests: [
        {
          name: 'shouts the word',
          code: `assert.equal(typeof mod.shoutWord, 'function', 'export shoutWord'); ${RES} mod.shoutWord({ method: 'GET', path: '/shout/hello', params: { word: 'hello' }, query: {}, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { shout: 'HELLO!' });`,
        },
        {
          name: 'another word',
          code: `${RES} mod.shoutWord({ method: 'GET', path: '/shout/ship', params: { word: 'ship' }, query: {}, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { shout: 'SHIP!' });`,
        },
      ],
      hints: ['Read the param, transform, respond — no validation needed since any string uppercases.'],
      explanation:
        'Not every param needs a 400 branch: a string param used AS a string has no invalid values, so transform-and-respond is the whole handler. Validation effort should track what the value must BE — numbers, ids, and enums earn guards; free text often does not.',
    }),
    codeEx({
      slug: 'echo-all-params',
      title: 'Echo both channels',
      prompt: `Export \`echoInputs(req, res)\` responding \`200\` with \`{ params: req.params, query: req.query }\`.${CONV}`,
      difficulty: 1,
      starter: 'export function echoInputs(req, res) {\n  // your code here\n}\n',
      solution: 'export function echoInputs(req, res) {\n  res.status(200).json({ params: req.params, query: req.query });\n}',
      tests: [
        {
          name: 'reflects params and query',
          code: `assert.equal(typeof mod.echoInputs, 'function', 'export echoInputs'); ${RES} mod.echoInputs({ method: 'GET', path: '/posts/10/comments', params: { postId: '10' }, query: { page: '2' }, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { params: { postId: '10' }, query: { page: '2' } });`,
        },
        {
          name: 'empty objects pass through',
          code: `${RES} mod.echoInputs({ method: 'GET', path: '/', params: {}, query: {}, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { params: {}, query: {} });`,
        },
      ],
      hints: ['Two fields into one response object.'],
      explanation:
        'A debugging endpoint that makes the two input channels visible side by side. When a route mysteriously misbehaves, temporarily pointing it at an echo like this answers "what did the router actually give me?" in one request.',
    }),
    ...variants(
      [
        {
          slug: 'greet-query',
          fn: 'greetQuery',
          title: 'Optional query with default',
          desc: "reads `req.query.name`; absent or empty → use `'world'`. Respond `200` with `{ message: 'Hello, <name>!' }`",
          sol: code`
            export function greetQuery(req, res) {
              const name = req.query.name || 'world';
              res.status(200).json({ message: \`Hello, \${name}!\` });
            }
          `,
          tests: [
            { name: 'uses the query name', code: `assert.equal(typeof mod.greetQuery, 'function', 'export greetQuery'); %RES% mod.greetQuery({ method: 'GET', path: '/greet', params: {}, query: { name: 'Ada' }, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { message: 'Hello, Ada!' });` },
            { name: 'defaults to world', code: `%RES% mod.greetQuery({ method: 'GET', path: '/greet', params: {}, query: {}, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { message: 'Hello, world!' });` },
            { name: 'empty string also defaults', code: `%RES% mod.greetQuery({ method: 'GET', path: '/greet', params: {}, query: { name: '' }, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { message: 'Hello, world!' });` },
          ],
          hint: "`req.query.name || 'world'` — here || is RIGHT because empty string should also fall back.",
          why: "For once truthiness (`||`) beats `??`: the spec says empty string should ALSO default, and `'' || 'world'` delivers exactly that. Choosing between || and ?? is a per-field decision about whether empty-but-present counts as provided.",
        },
        {
          slug: 'sort-whitelist',
          fn: 'getSorted',
          title: 'Whitelisted query value',
          desc: "reads `req.query.sort`; absent → default `'name'`; must be `'name'` or `'date'`, anything else → `400` with `{ error: { code: 'BAD_REQUEST', message: \"sort must be 'name' or 'date'\" } }`. Respond `200` with `{ sort: <value> }`",
          sol: code`
            export function getSorted(req, res) {
              const sort = req.query.sort ?? 'name';
              if (sort !== 'name' && sort !== 'date') {
                return res.status(400).json({ error: { code: 'BAD_REQUEST', message: "sort must be 'name' or 'date'" } });
              }
              res.status(200).json({ sort });
            }
          `,
          tests: [
            { name: 'valid value accepted', code: `assert.equal(typeof mod.getSorted, 'function', 'export getSorted'); %RES% mod.getSorted({ method: 'GET', path: '/items', params: {}, query: { sort: 'date' }, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { sort: 'date' });` },
            { name: 'absent → default', code: `%RES% mod.getSorted({ method: 'GET', path: '/items', params: {}, query: {}, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { sort: 'name' });` },
            { name: 'junk → 400', code: `%RES% mod.getSorted({ method: 'GET', path: '/items', params: {}, query: { sort: 'price; DROP TABLE' }, headers: {}, body: null }, res); assert.equal(res.statusCode, 400);` },
          ],
          hint: 'Default with ??, then validate against the two allowed strings.',
          why: "Sort values eventually reach a database ORDER BY — the whitelist is what stands between `?sort=` and SQL injection. Enum query params should always be validated against an explicit list, and the test's hostile value shows why.",
        },
        {
          slug: 'verbose-flag',
          fn: 'getStatusReport',
          title: 'Lenient boolean flag',
          desc: "reads `req.query.verbose`: exactly `'true'` → respond `200` with `{ status: 'ok', uptime: 'long', memory: 'fine' }`; ANY other value or absent → `200` with just `{ status: 'ok' }` (flags are lenient — no 400s)",
          sol: code`
            export function getStatusReport(req, res) {
              if (req.query.verbose === 'true') {
                return res.status(200).json({ status: 'ok', uptime: 'long', memory: 'fine' });
              }
              res.status(200).json({ status: 'ok' });
            }
          `,
          tests: [
            { name: 'verbose=true expands', code: `assert.equal(typeof mod.getStatusReport, 'function', 'export getStatusReport'); %RES% mod.getStatusReport({ method: 'GET', path: '/status', params: {}, query: { verbose: 'true' }, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { status: 'ok', uptime: 'long', memory: 'fine' });` },
            { name: 'absent → terse', code: `%RES% mod.getStatusReport({ method: 'GET', path: '/status', params: {}, query: {}, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { status: 'ok' });` },
            { name: 'verbose=1 → terse, not 400', code: `%RES% mod.getStatusReport({ method: 'GET', path: '/status', params: {}, query: { verbose: '1' }, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { status: 'ok' });` },
          ],
          hint: "One strict comparison against 'true'; everything else takes the terse path.",
          why: 'Contrast with the strict done-filter earlier: a FILTER changes which data you get (wrong value = wrong answer = 400), while a cosmetic FLAG only changes presentation, so silently ignoring junk is friendlier than failing. Strictness should track the cost of misunderstanding.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          title: p.title,
          prompt: `Export \`${p.fn}(req, res)\` that ${p.desc}.${CONV}`,
          difficulty: 2,
          starter: `export function ${p.fn}(req, res) {\n  // your code here\n}\n`,
          solution: p.sol,
          tests: p.tests.map((t) => ({ name: t.name, code: t.code.replaceAll('%RES%', RES) })),
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'parse-list-query',
      title: 'Normalize a list query (pure)',
      prompt: code`
        Handlers stay slim when query parsing is its own function. Export \`parseListQuery(query)\` taking the raw query object (all strings, possibly missing) and returning \`{ page, perPage, q }\`:
        - \`page\`: parseInt, default 1, floor 1 (NaN or < 1 → 1)
        - \`perPage\`: parseInt, default 20, floor 1, cap 100
        - \`q\`: the trimmed string, or \`null\` when absent or empty after trimming
      `,
      fn: 'parseListQuery',
      cases: [
        { args: [{ page: '2', perPage: '50', q: ' coffee ' }], expect: { page: 2, perPage: 50, q: 'coffee' } },
        { args: [{}], expect: { page: 1, perPage: 20, q: null } },
        { args: [{ page: '-1', perPage: '500', q: '  ' }], expect: { page: 1, perPage: 100, q: null } },
        { args: [{ page: 'x' }], expect: { page: 1, perPage: 20, q: null } },
        { args: [{ page: '0', perPage: '0' }], expect: { page: 1, perPage: 20, q: null } },
        { args: [{ page: '1', perPage: '1', q: 'a' }], expect: { page: 1, perPage: 1, q: 'a' } },
        { args: [{ perPage: '100' }], expect: { page: 1, perPage: 100, q: null } },
      ],
      difficulty: 2,
      starter: 'export function parseListQuery(query) {\n  // your code here\n}\n',
      solution: code`
        export function parseListQuery(query) {
          let page = Number.parseInt(query.page ?? '', 10);
          if (Number.isNaN(page) || page < 1) page = 1;
          let perPage = Number.parseInt(query.perPage ?? '', 10);
          if (Number.isNaN(perPage) || perPage < 1) perPage = 20;
          if (perPage > 100) perPage = 100;
          let q = typeof query.q === 'string' ? query.q.trim() : '';
          return { page, perPage, q: q === '' ? null : q };
        }
      `,
      hints: [
        'Same pagination gauntlet as the HTTP course, plus a trimmed q.',
        'Whitespace-only q becomes null — trim first, then test for empty.',
      ],
      explanation:
        'Pulling parsing out of the handler pays twice: the handler reads like a sentence (`const opts = parseListQuery(req.query)`), and this function is testable without any fake res at all — it is just data in, data out. Notice it never throws and never responds; policy (what to do about bad values) was decided here as defaults, so the handler has no error path for the query at all.',
    }),
    fnEx({
      slug: 'clamp-int',
      title: 'Clamp helper',
      prompt: 'Export `clampInt(n, min, max)` returning `n` forced into the inclusive range — below min → min, above max → max, otherwise unchanged.',
      fn: 'clampInt',
      cases: [
        { args: [5, 1, 10], expect: 5 },
        { args: [-3, 1, 10], expect: 1 },
        { args: [99, 1, 10], expect: 10 },
        { args: [1, 1, 10], expect: 1 },
      ],
      difficulty: 1,
      starter: 'export function clampInt(n, min, max) {\n  // your code here\n}\n',
      solution: 'export function clampInt(n, min, max) {\n  return Math.min(max, Math.max(min, n));\n}',
      hints: ['Math.max enforces the floor, Math.min the ceiling.'],
      explanation:
        'The clamp from the fundamentals course, back in its natural habitat: `clampInt(toIntOr(req.query.perPage, 20), 1, 100)` is the entire perPage policy in one readable line. Small pure helpers composing into policies is the texture of good handler code.',
    }),
    outputEx({
      slug: 'output-multi-params',
      difficulty: 1,
      code: code`
        const req = { params: { from: '3', to: '5' } };
        console.log(Object.keys(req.params).join(','));
        const from = Number.parseInt(req.params.from, 10);
        const to = Number.parseInt(req.params.to, 10);
        console.log(from < to);
        console.log(to - from);
      `,
      explanation:
        'A pattern like `/range/:from/:to` produces MULTIPLE captures in one params object. Each is independently a string, each gets its own parse — and once parsed, real comparisons and arithmetic work (`3 < 5`, `5 - 3`). Cross-field validation (from ≤ to) is the handler\'s next job.',
    }),
    codeEx({
      slug: 'range-handler',
      title: 'Two params, cross-validated',
      prompt: code`
        Export \`getRange(req, res)\` for the route \`/range/:from/:to\`:
        - parse both params with \`Number.parseInt(..., 10)\`; either NaN → \`400\` \`{ error: { code: 'BAD_REQUEST', message: 'from and to must be numbers' } }\`
        - \`from > to\` → \`400\` \`{ error: { code: 'BAD_REQUEST', message: 'from must not exceed to' } }\`
        - otherwise \`200\` with \`{ data: [from, ..., to] }\` — the inclusive integer range.
      ` + CONV,
      difficulty: 2,
      starter: 'export function getRange(req, res) {\n  // your code here\n}\n',
      solution: code`
        export function getRange(req, res) {
          const from = Number.parseInt(req.params.from, 10);
          const to = Number.parseInt(req.params.to, 10);
          if (Number.isNaN(from) || Number.isNaN(to)) {
            return res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'from and to must be numbers' } });
          }
          if (from > to) {
            return res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'from must not exceed to' } });
          }
          const data = [];
          for (let i = from; i <= to; i++) data.push(i);
          res.status(200).json({ data });
        }
      `,
      tests: [
        {
          name: 'builds the inclusive range',
          code: `assert.equal(typeof mod.getRange, 'function', 'export getRange'); ${RES} mod.getRange({ method: 'GET', path: '/range/3/6', params: { from: '3', to: '6' }, query: {}, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { data: [3, 4, 5, 6] });`,
        },
        {
          name: 'single-element range',
          code: `${RES} mod.getRange({ method: 'GET', path: '/range/4/4', params: { from: '4', to: '4' }, query: {}, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { data: [4] });`,
        },
        {
          name: 'reversed bounds → 400',
          code: `${RES} mod.getRange({ method: 'GET', path: '/range/6/3', params: { from: '6', to: '3' }, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 400); assert.deepStrictEqual(res.body.error.message, 'from must not exceed to');`,
        },
        {
          name: 'garbage → 400',
          code: `${RES} mod.getRange({ method: 'GET', path: '/range/x/3', params: { from: 'x', to: '3' }, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 400); assert.deepStrictEqual(res.body.error.message, 'from and to must be numbers');`,
        },
      ],
      hints: [
        'Parse both, reject NaN together, THEN compare them.',
        'Cross-field checks can only run after both fields individually parsed.',
      ],
      explanation:
        'Cross-field validation has a natural ordering: individual validity first (both parse), then the relationship (from ≤ to) — you cannot meaningfully compare a NaN. Distinct messages per failure mode tell the client exactly which rule bit. Date ranges, price ranges, and page spans all follow this two-tier shape.',
    }),
    quiz({
      slug: 'quiz-empty-result',
      prompt: '`GET /users?role=sysadmin` matches zero users (the role exists; nobody has it). Correct response?',
      options: [
        '404 — nothing was found',
        '200 with `{ data: [] }`',
        '204 — no content',
        '400 — probably a typo in the role',
      ],
      answer: 1,
      explanation:
        'A filtered LIST that matches nothing succeeded at its job. 404 belongs to routes/resources that do not exist (`/users/999`), not to empty query results — clients treat 404 as "retry pointless / show error", which is wrong for an empty table. (204 is for responses that deliberately carry no body at all, like DELETE.)',
    }),
    codeEx({
      slug: 'paginated-list-handler',
      title: 'Challenge: paginated list endpoint',
      prompt: code`
        Export a factory \`makeListItems(items)\`. The returned handler supports \`?page\` and \`?perPage\`:
        - parse with the usual rules — page default 1 (floor 1), perPage default 20 (floor 1, cap 100), non-numeric → the default
        - respond \`200\` with \`{ data, meta: { page, perPage, total, totalPages } }\` where data is the correct slice (page 1 = first \`perPage\` items) and \`totalPages = Math.ceil(total / perPage)\`.
        A page past the end returns empty \`data\` with correct meta.
      ` + CONV,
      difficulty: 3,
      starter: 'export function makeListItems(items) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeListItems(items) {
          return (req, res) => {
            let page = Number.parseInt(req.query.page ?? '', 10);
            if (Number.isNaN(page) || page < 1) page = 1;
            let perPage = Number.parseInt(req.query.perPage ?? '', 10);
            if (Number.isNaN(perPage) || perPage < 1) perPage = 20;
            if (perPage > 100) perPage = 100;
            const total = items.length;
            const totalPages = Math.ceil(total / perPage);
            const start = (page - 1) * perPage;
            res.status(200).json({
              data: items.slice(start, start + perPage),
              meta: { page, perPage, total, totalPages },
            });
          };
        }
      `,
      tests: [
        {
          name: 'page 2 of 5 at perPage 2',
          code: `assert.equal(typeof mod.makeListItems, 'function', 'export makeListItems'); const h = mod.makeListItems(['a', 'b', 'c', 'd', 'e']); ${RES} h({ method: 'GET', path: '/items', params: {}, query: { page: '2', perPage: '2' }, headers: {}, body: null }, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { data: ['c', 'd'], meta: { page: 2, perPage: 2, total: 5, totalPages: 3 } });`,
        },
        {
          name: 'defaults when no query',
          code: `const h = mod.makeListItems(['a', 'b']); ${RES} h({ method: 'GET', path: '/items', params: {}, query: {}, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { data: ['a', 'b'], meta: { page: 1, perPage: 20, total: 2, totalPages: 1 } });`,
        },
        {
          name: 'garbage falls back to defaults',
          code: `const h = mod.makeListItems(['a']); ${RES} h({ method: 'GET', path: '/items', params: {}, query: { page: 'x', perPage: '-5' }, headers: {}, body: null }, res); assert.deepStrictEqual(res.body.meta, { page: 1, perPage: 20, total: 1, totalPages: 1 });`,
        },
        {
          name: 'page 0 and perPage 0 fall back to the defaults; perPage 1 is allowed',
          code: `const h = mod.makeListItems(['a', 'b', 'c']); ${RES} h({ method: 'GET', path: '/items', params: {}, query: { page: '0', perPage: '0' }, headers: {}, body: null }, res); assert.deepStrictEqual(res.body.meta, { page: 1, perPage: 20, total: 3, totalPages: 1 }); const res2 = { statusCode: 200, body: undefined, headers: {}, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; }, set(k, v) { this.headers[k] = v; return this; }, end() { return this; } }; h({ method: 'GET', path: '/items', params: {}, query: { page: '2', perPage: '1' }, headers: {}, body: null }, res2); assert.deepStrictEqual(res2.body, { data: ['b'], meta: { page: 2, perPage: 1, total: 3, totalPages: 3 } });`,
        },
        {
          name: 'perPage capped at 100',
          code: `const h = mod.makeListItems([]); ${RES} h({ method: 'GET', path: '/items', params: {}, query: { perPage: '5000' }, headers: {}, body: null }, res); assert.deepStrictEqual(res.body.meta, { page: 1, perPage: 100, total: 0, totalPages: 0 });`,
        },
        {
          name: 'page past the end',
          code: `const h = mod.makeListItems(['a', 'b']); ${RES} h({ method: 'GET', path: '/items', params: {}, query: { page: '7', perPage: '2' }, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { data: [], meta: { page: 7, perPage: 2, total: 2, totalPages: 1 } });`,
        },
      ],
      hints: [
        'This is parseListQuery + paginatedResponse from earlier courses, fused into one handler.',
        'Parse/default/clamp first; the slice math is `(page - 1) * perPage`.',
      ],
      explanation:
        'Everything in one place: the factory closes over the data, the query gauntlet normalizes input (note that here even garbage never 400s — list endpoints conventionally degrade to defaults), and the response carries the full pagination envelope. This handler, with a database call swapped in for `items.slice`, IS the list endpoint of production APIs.',
    }),
  ]
);

// ---------- Lesson: crud-handlers ----------

const crudLesson = lesson(
  'crud-handlers',
  'CRUD Handlers over a Store',
  `
> **Retrieve from course 2.** A handler never sends a database row as it is: it maps the row to the API shape (pick, rename, convert, drop internal fields), the recipe from [Arrays & Objects: transformations](/lesson/arrays-objects/data-shaping/transformations). The first item re-asks it; here the new angle is where that mapping sits in a handler.

## Five handlers, one Map

Real handlers talk to a database. Ours talk to a \`Map\` — same shape, no setup. The **factory pattern** carries the whole lesson:

\`\`\`js
export function makeUserHandlers(store) {   // store: Map of id → user
  return {
    list(req, res)   { res.status(200).json({ data: [...store.values()] }); },
    get(req, res)    { /* 200 or 404 */ },
    create(req, res) { /* validate → 422, else insert → 201 */ },
    update(req, res) { /* 404 or merge → 200 */ },
    remove(req, res) { /* 404 or delete → 204 */ },
  };
}
\`\`\`

The tests construct the store (\`new Map([['1', { id: '1', name: 'Ada' }]])\`), call your factory, and poke the handlers. Status conventions, which you already know from the HTTP course, now become **your** job to emit:

- create: **201** with the new resource; a field that breaks a rule → **422** \`VALIDATION\`, and a body that is not an object → **400** \`BAD_REQUEST\` (nothing is inserted in either case)
- read/update: **200**, or **404** when the id is missing
- delete: **204** with no body, or **404**

### Worked example: generating ids

\`\`\`js
function nextId(store) {
  let max = 0;
  for (const key of store.keys()) max = Math.max(max, Number(key));
  return String(max + 1);
}
\`\`\`

Max-plus-one (not \`store.size + 1\`!): after creating ids 1,2,3 and deleting 2, size-plus-one would mint \`'3'\` — a **collision** with the existing 3. Scanning for the max always moves forward. Real databases solve this with auto-increment sequences for exactly this reason.

### Common mistakes

- Responding 201 before validating — the order is validate, insert, respond.
- Returning the whole store state after a create instead of the created resource.
- update/remove forgetting the 404 branch entirely (works in tests that only try existing ids — breaks in production day one).
`,
  [
    quiz({
      slug: 'quiz-create-status',
      prompt: 'A valid `POST /users` inserts a row. The conventional response?',
      options: [
        '200 with the full user list',
        '201 with the created user',
        '204 — the client knows what it sent',
        '302 redirect to the new user',
      ],
      answer: 1,
      explanation:
        'The client needs the server-assigned id to do anything further with the resource, so 201 + the created object (id included) is the contract. Returning the whole list wastes bandwidth and leaks other rows; 204 would force an immediate follow-up GET just to learn the id.',
    }),
    quiz({
      slug: 'quiz-delete-again',
      prompt: '`DELETE /users/9` returned 204. The client, retrying on a flaky network, sends the exact same DELETE again. What should the second response be, and is this a problem?',
      options: [
        '204 again — the server must pretend it worked',
        '404, and that is fine',
        '409 Conflict — the resource is in a deleted state',
        '500 — deleting a missing row is a server error',
      ],
      answer: 1,
      explanation:
        'From the HTTP course: idempotency is about state, not responses. The second DELETE finds nothing → 404 is the truthful answer, and user 9 is equally gone: the server state is identical either way, which is all DELETE\'s idempotency promises. (Some APIs return 204 for both to simplify clients — a defensible choice — but 404 is not a bug.)',
    }),
    quiz({
      slug: 'quiz-why-factory',
      prompt: 'Why do our CRUD handlers come from a factory (`makeUserHandlers(store)`) instead of importing a shared top-level `store`?',
      options: [
        'Factories run faster, because the store lookup is resolved once at startup',
        'Each test can inject its own store',
        'A `Map` declared at module top level is reset on every import',
        'Express only accepts handlers that are returned from a function',
      ],
      answer: 1,
      explanation:
        'A module-level store is global mutable state: tests would leak data into each other and run-order would matter. Injecting the store makes every dependency visible in the signature — swap a Map for a real repository object with the same methods and the handlers never know. This is dependency injection with zero framework.',
    }),
    quiz({
      slug: 'quiz-fresh-store-per-test',
      prompt: 'Every CRUD test in this lesson builds a FRESH store (`new Map([...])`) rather than sharing one across tests. What does that buy?',
      options: [
        'Faster tests, since a new Map is cheaper than clearing an old one',
        'Isolation: test order stops mattering',
        'Nothing: a shared store gives the same results in any order',
        '`assert.deepStrictEqual` refuses to compare a Map it has seen before',
      ],
      answer: 1,
      explanation:
        'A shared store makes test ORDER part of the test: delete-test runs before get-test and suddenly get-test fails, or worse, passes only because an earlier test seeded data. With a fresh store, each test states its own preconditions and can run alone, in any order, or in parallel. Fresh fixtures per test are the testing twin of the dependency-injection quiz — the same factory design enables both.',
    }),
    outputEx({
      slug: 'output-map-refresher',
      code: code`
        const store = new Map([['1', { id: '1', name: 'Ada' }]]);
        store.set('2', { id: '2', name: 'Bob' });
        console.log(store.size);
        console.log(store.get('1').name);
        console.log(store.has('9'));
        console.log(store.delete('1'));
        console.log(store.delete('1'));
        console.log([...store.values()].map(u => u.name).join(','));
      `,
      explanation:
        'The whole Map API a CRUD store needs: `get` (undefined on miss), `has`, `set`, `delete` — which returns `true` the first time and `false` when there was nothing to delete (that boolean will drive your 404 branch) — and `[...store.values()]` to materialize the list.',
    }),
    fnEx({
      slug: 'next-id',
      title: 'Collision-proof id generation',
      prompt:
        "Export `nextId(ids)` — given an array of existing string ids (decimal numbers), return the next id as a STRING: one more than the numeric maximum, `'1'` for an empty array. `['1', '3']` → `'4'` (NOT `'3'` — size-based schemes collide after deletions).",
      fn: 'nextId',
      cases: [
        { args: [['1', '2', '3']], expect: '4' },
        { args: [['1', '3']], expect: '4' },
        { args: [[]], expect: '1' },
        { args: [['10', '9']], expect: '11' },
      ],
      difficulty: 2,
      starter: 'export function nextId(ids) {\n  // your code here\n}\n',
      solution: code`
        export function nextId(ids) {
          let max = 0;
          for (const id of ids) max = Math.max(max, Number(id));
          return String(max + 1);
        }
      `,
      hints: ['Track the numeric max over the array, then String(max + 1).', 'Why not length + 1? Delete id 2 from [1,2,3] and create — boom.'],
      explanation:
        "The `['1', '3']` case is the whole argument: length-plus-one would mint '3' and silently overwrite an existing row. Max-plus-one never reuses an id, which also matters beyond collisions — reused ids resurrect stale links, caches, and permissions pointing at the dead row. Note `'10'` vs `'9'`: NUMERIC max (10), not string max ('9' > '10' lexicographically!).",
    }),
    codeEx({
      slug: 'crud-list',
      title: 'List from a store',
      prompt: `Export \`makeList(store)\` (a Map of id → object). The handler responds \`200\` with \`{ data: [...store.values()] }\`.${CONV}`,
      difficulty: 1,
      starter: 'export function makeList(store) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeList(store) {
          return (req, res) => {
            res.status(200).json({ data: [...store.values()] });
          };
        }
      `,
      tests: [
        {
          name: 'lists the store values',
          code: `assert.equal(typeof mod.makeList, 'function', 'export makeList'); const store = new Map([['1', { id: '1', name: 'Ada' }], ['2', { id: '2', name: 'Bob' }]]); const h = mod.makeList(store); ${RES} h({ method: 'GET', path: '/users', params: {}, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { data: [{ id: '1', name: 'Ada' }, { id: '2', name: 'Bob' }] });`,
        },
        {
          name: 'empty store → empty data',
          code: `const h = mod.makeList(new Map()); ${RES} h({ method: 'GET', path: '/users', params: {}, query: {}, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { data: [] });`,
        },
        {
          name: 'reflects LIVE store state',
          code: `const store = new Map(); const h = mod.makeList(store); store.set('1', { id: '1', name: 'Late' }); ${RES} h({ method: 'GET', path: '/users', params: {}, query: {}, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { data: [{ id: '1', name: 'Late' }] });`,
        },
      ],
      hints: ['Spread store.values() into an array; Maps are not JSON-serializable directly.'],
      explanation:
        "`store.values()` is an iterator, not an array — spreading materializes it into something `json` can carry. The third test makes the closure's nature visible: the handler holds a reference to the LIVE store, so data added after the factory ran still shows up. That liveness is exactly what you want from an injected dependency.",
    }),
    codeEx({
      slug: 'crud-get',
      title: 'Get one (200 / 404)',
      prompt: `Export \`makeGet(store)\`. The handler looks up \`req.params.id\` with \`store.get\`: found → \`200\` with \`{ data: user }\`; missing → \`404\` with \`{ error: { code: 'NOT_FOUND', message: 'user <id> not found' } }\`.${CONV}`,
      difficulty: 2,
      starter: 'export function makeGet(store) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeGet(store) {
          return (req, res) => {
            const user = store.get(req.params.id);
            if (!user) {
              return res.status(404).json({
                error: { code: 'NOT_FOUND', message: \`user \${req.params.id} not found\` },
              });
            }
            res.status(200).json({ data: user });
          };
        }
      `,
      tests: [
        {
          name: 'found → 200',
          code: `assert.equal(typeof mod.makeGet, 'function', 'export makeGet'); const store = new Map([['1', { id: '1', name: 'Ada' }]]); const h = mod.makeGet(store); ${RES} h({ method: 'GET', path: '/users/1', params: { id: '1' }, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { data: { id: '1', name: 'Ada' } });`,
        },
        {
          name: 'missing → 404 with id in message',
          code: `const h = mod.makeGet(new Map()); ${RES} h({ method: 'GET', path: '/users/9', params: { id: '9' }, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 404); assert.deepStrictEqual(res.body, { error: { code: 'NOT_FOUND', message: 'user 9 not found' } });`,
        },
      ],
      hints: ['store.get returns undefined on a miss — guard, 404, return.'],
      explanation:
        'The guard-respond-return triplet, now against a store. `Map.get` returning `undefined` (instead of throwing) maps perfectly onto the 404 branch. Every read-one endpoint in existence is this function with a fancier store.',
    }),
    codeEx({
      slug: 'crud-create',
      title: 'Create (validate → 201)',
      prompt: code`
        Export \`makeCreate(store)\`. The handler:
        1. A body that is not an object (\`null\`, an array) cannot be read → \`400\` with \`{ error: { code: 'BAD_REQUEST', message: 'body must be a JSON object' } }\`.
        2. Validates \`req.body.name\` is a non-empty string → otherwise \`422\` with \`{ error: { code: 'VALIDATION', message: 'name is required' } }\`. In both failure cases the store stays untouched.
        3. Generates the id: String(numeric max of existing keys + 1), \`'1'\` for an empty store.
        4. Inserts \`{ id, name }\` into the store and responds \`201\` with \`{ data: <the new user> }\`.
      ` + CONV,
      difficulty: 2,
      starter: 'export function makeCreate(store) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeCreate(store) {
          return (req, res) => {
            if (req.body === null || typeof req.body !== 'object' || Array.isArray(req.body)) {
              return res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'body must be a JSON object' } });
            }
            const name = req.body.name;
            if (typeof name !== 'string' || name === '') {
              return res.status(422).json({ error: { code: 'VALIDATION', message: 'name is required' } });
            }
            let max = 0;
            for (const key of store.keys()) max = Math.max(max, Number(key));
            const id = String(max + 1);
            const user = { id, name };
            store.set(id, user);
            res.status(201).json({ data: user });
          };
        }
      `,
      tests: [
        {
          name: 'creates with next id',
          code: `assert.equal(typeof mod.makeCreate, 'function', 'export makeCreate'); const store = new Map([['1', { id: '1', name: 'Ada' }]]); const h = mod.makeCreate(store); ${RES} h({ method: 'POST', path: '/users', params: {}, query: {}, headers: {}, body: { name: 'Bob' } }, res); assert.equal(res.statusCode, 201); assert.deepStrictEqual(res.body, { data: { id: '2', name: 'Bob' } }); assert.deepStrictEqual(store.get('2'), { id: '2', name: 'Bob' });`,
        },
        {
          name: 'empty store starts at 1',
          code: `const store = new Map(); const h = mod.makeCreate(store); ${RES} h({ method: 'POST', path: '/users', params: {}, query: {}, headers: {}, body: { name: 'First' } }, res); assert.deepStrictEqual(res.body, { data: { id: '1', name: 'First' } });`,
        },
        {
          name: 'no collision after delete',
          code: `const store = new Map([['1', { id: '1', name: 'A' }], ['3', { id: '3', name: 'C' }]]); const h = mod.makeCreate(store); ${RES} h({ method: 'POST', path: '/users', params: {}, query: {}, headers: {}, body: { name: 'D' } }, res); assert.equal(res.body.data.id, '4'); assert.equal(store.size, 3);`,
        },
        {
          name: 'a body without a name → 422, store untouched',
          code: `const store = new Map(); const h = mod.makeCreate(store); ${RES} h({ method: 'POST', path: '/users', params: {}, query: {}, headers: {}, body: {} }, res); assert.equal(res.statusCode, 422); assert.deepStrictEqual(res.body, { error: { code: 'VALIDATION', message: 'name is required' } }); assert.equal(store.size, 0);`,
        },
        {
          name: 'null or array body → 400, store untouched',
          code: `const store = new Map(); const h = mod.makeCreate(store); ${RES} h({ method: 'POST', path: '/users', params: {}, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 400); assert.deepStrictEqual(res.body, { error: { code: 'BAD_REQUEST', message: 'body must be a JSON object' } }); const res2 = { statusCode: 200, body: undefined, status(c){ this.statusCode = c; return this; }, json(b){ this.body = b; return this; } }; h({ method: 'POST', path: '/users', params: {}, query: {}, headers: {}, body: ['Ada'] }, res2); assert.equal(res2.statusCode, 400); assert.equal(store.size, 0);`,
        },
      ],
      hints: [
        'Check the body itself first (400), then its field (422). Neither failure may leave a trace in the store.',
        'The id scan is the nextId logic over store.keys().',
        'Build the user object once; set it AND send it.',
      ],
      explanation:
        'The full create choreography: check that the body is an object (400 when it cannot be read), validate its field (422 when it breaks a rule), bail before any mutation (tests 4 and 5 check the store stayed clean), mint a collision-proof id, insert, respond 201 with the stored object. Responding with the SAME object you stored guarantees the client sees exactly what persistence saw; divergence there is a classic source of "it looked saved" bugs.',
    }),
    codeEx({
      slug: 'crud-update',
      title: 'Partial update (PATCH)',
      prompt: code`
        Export \`makeUpdate(store)\`. The handler:
        - Missing id → \`404\` with \`{ error: { code: 'NOT_FOUND', message: 'user <id> not found' } }\`.
        - Otherwise merge ONLY the fields \`name\` and \`email\` from \`req.body\` (each only when not \`undefined\`) into the existing user, store the merged object, and respond \`200\` with \`{ data: merged }\`. Other body fields (like \`id\` or \`isAdmin\`) must be ignored.
      ` + CONV,
      difficulty: 2,
      starter: 'export function makeUpdate(store) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeUpdate(store) {
          return (req, res) => {
            const existing = store.get(req.params.id);
            if (!existing) {
              return res.status(404).json({
                error: { code: 'NOT_FOUND', message: \`user \${req.params.id} not found\` },
              });
            }
            const updated = { ...existing };
            if (req.body.name !== undefined) updated.name = req.body.name;
            if (req.body.email !== undefined) updated.email = req.body.email;
            store.set(req.params.id, updated);
            res.status(200).json({ data: updated });
          };
        }
      `,
      tests: [
        {
          name: 'merges one field',
          code: `assert.equal(typeof mod.makeUpdate, 'function', 'export makeUpdate'); const store = new Map([['1', { id: '1', name: 'Ada', email: 'a@x.io' }]]); const h = mod.makeUpdate(store); ${RES} h({ method: 'PATCH', path: '/users/1', params: { id: '1' }, query: {}, headers: {}, body: { email: 'new@x.io' } }, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { data: { id: '1', name: 'Ada', email: 'new@x.io' } }); assert.deepStrictEqual(store.get('1'), { id: '1', name: 'Ada', email: 'new@x.io' });`,
        },
        {
          name: '404 on missing user',
          code: `const h = mod.makeUpdate(new Map()); ${RES} h({ method: 'PATCH', path: '/users/9', params: { id: '9' }, query: {}, headers: {}, body: { name: 'X' } }, res); assert.equal(res.statusCode, 404); assert.deepStrictEqual(res.body, { error: { code: 'NOT_FOUND', message: 'user 9 not found' } });`,
        },
        {
          name: 'ignores forbidden fields (mass assignment!)',
          code: `const store = new Map([['1', { id: '1', name: 'Ada', email: 'a@x.io' }]]); const h = mod.makeUpdate(store); ${RES} h({ method: 'PATCH', path: '/users/1', params: { id: '1' }, query: {}, headers: {}, body: { id: '999', isAdmin: true, name: 'Ada L' } }, res); assert.deepStrictEqual(store.get('1'), { id: '1', name: 'Ada L', email: 'a@x.io' });`,
        },
      ],
      hints: [
        'Copy the existing user with spread, then conditionally overwrite the two allowed fields.',
        '`Object.assign(existing, req.body)` is the vulnerable version — the allow-list is the point.',
      ],
      explanation:
        'PATCH = merge, and the merge is an ALLOW-LIST: only `name` and `email` may change, so the hostile body in test 3 (`id: \'999\', isAdmin: true`) bounces off — the mass-assignment defense from the validation lesson, now in a handler. The `!== undefined` checks make "field omitted" mean "leave it alone", which is the entire semantic difference between PATCH and PUT.',
    }),
    codeEx({
      slug: 'crud-remove',
      title: 'Delete (204 / 404)',
      prompt: `Export \`makeRemove(store)\`. The handler deletes \`req.params.id\` from the store: existed → \`204\` with no body (never call \`json\`); did not exist → \`404\` with \`{ error: { code: 'NOT_FOUND', message: 'user <id> not found' } }\`. Hint: \`store.delete\` returns a boolean.${CONV}`,
      difficulty: 2,
      starter: 'export function makeRemove(store) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeRemove(store) {
          return (req, res) => {
            const existed = store.delete(req.params.id);
            if (!existed) {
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
          name: 'deletes and 204s',
          code: `assert.equal(typeof mod.makeRemove, 'function', 'export makeRemove'); const store = new Map([['1', { id: '1', name: 'Ada' }]]); const h = mod.makeRemove(store); ${RES} h({ method: 'DELETE', path: '/users/1', params: { id: '1' }, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 204); assert.equal(res.body, undefined); assert.equal(store.size, 0);`,
        },
        {
          name: 'second delete → 404',
          code: `const store = new Map([['1', { id: '1', name: 'Ada' }]]); const h = mod.makeRemove(store); ${RES} h({ method: 'DELETE', path: '/users/1', params: { id: '1' }, query: {}, headers: {}, body: null }, res); const res2 = { statusCode: 200, body: undefined, status(c){ this.statusCode = c; return this; }, json(b){ this.body = b; return this; } }; h({ method: 'DELETE', path: '/users/1', params: { id: '1' }, query: {}, headers: {}, body: null }, res2); assert.equal(res2.statusCode, 404);`,
        },
      ],
      hints: ["`store.delete` both mutates and reports — one call drives both branches.", 'The 204 branch must not call json.'],
      explanation:
        '`Map.delete` returning its success boolean lets one call serve as both the mutation and the existence check — no get-then-delete race. The second test replays the delete and expects 404, codifying the idempotency discussion: same state, truthful response. And per the convention, 204 leaves `res.body` untouched.',
    }),
    quiz({
      slug: 'quiz-put-vs-patch-handler',
      prompt: 'In handler terms, what separates a PUT update from a PATCH update of `/users/1`?',
      options: [
        'Nothing — the method name is cosmetic',
        'PUT replaces the stored object with the body; PATCH changes only the fields provided',
        'PATCH can only change one field per request',
        'PUT merges the body into the stored object; PATCH replaces it with the body',
      ],
      answer: 1,
      explanation:
        'The method is a promise about omitted fields: PUT says "this body is the complete new truth" (so an omitted email DELETES the email); PATCH says "change only what I mention". A handler that merges on PUT or replaces on PATCH is lying to its clients in a way tests rarely catch but integrations always do.',
    }),
    outputEx({
      slug: 'output-merge-vs-replace',
      difficulty: 2,
      code: code`
        const existing = { id: '1', name: 'Ada', email: 'a@x.io' };
        const body = { name: 'Ada L' };
        const patched = { ...existing, ...body };
        const put = { id: existing.id, ...body };
        console.log(patched.email);
        console.log(put.email);
        console.log(patched.name === put.name);
      `,
      hints: ['Which construction keeps fields the body omitted?'],
      explanation:
        'Spread order tells the story: the PATCH shape starts from `existing` so the omitted email survives (`a@x.io`); the PUT shape starts from scratch (only the id is preserved by policy) so the omitted email is `undefined`. Both agree on the field that WAS sent. This is the quiz above, executable.',
    }),
    codeEx({
      slug: 'crud-replace',
      title: 'Full replacement (PUT)',
      prompt: code`
        Export \`makeReplace(store)\` implementing PUT semantics:
        - \`req.body.name\` must be a non-empty string → else \`422\` with \`{ error: { code: 'VALIDATION', message: 'name is required' } }\`
        - missing id → \`404\` with \`{ error: { code: 'NOT_FOUND', message: 'user <id> not found' } }\`
        - otherwise the stored object becomes EXACTLY \`{ id, name }\` plus \`email\` ONLY if the body provided one — fields the body omits are dropped (that is what PUT means). Respond \`200\` with \`{ data }\`.
      ` + CONV,
      difficulty: 2,
      starter: 'export function makeReplace(store) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeReplace(store) {
          return (req, res) => {
            const name = req.body?.name;
            if (typeof name !== 'string' || name === '') {
              return res.status(422).json({ error: { code: 'VALIDATION', message: 'name is required' } });
            }
            const id = req.params.id;
            if (!store.has(id)) {
              return res.status(404).json({
                error: { code: 'NOT_FOUND', message: \`user \${id} not found\` },
              });
            }
            const user = { id, name };
            if (req.body.email !== undefined) user.email = req.body.email;
            store.set(id, user);
            res.status(200).json({ data: user });
          };
        }
      `,
      tests: [
        {
          name: 'replacement drops omitted fields',
          code: `assert.equal(typeof mod.makeReplace, 'function', 'export makeReplace'); const store = new Map([['1', { id: '1', name: 'Ada', email: 'a@x.io' }]]); const h = mod.makeReplace(store); ${RES} h({ method: 'PUT', path: '/users/1', params: { id: '1' }, query: {}, headers: {}, body: { name: 'Ada L' } }, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(store.get('1'), { id: '1', name: 'Ada L' });`,
        },
        {
          name: 'email kept when provided',
          code: `const store = new Map([['1', { id: '1', name: 'Ada' }]]); const h = mod.makeReplace(store); ${RES} h({ method: 'PUT', path: '/users/1', params: { id: '1' }, query: {}, headers: {}, body: { name: 'Ada', email: 'new@x.io' } }, res); assert.deepStrictEqual(store.get('1'), { id: '1', name: 'Ada', email: 'new@x.io' });`,
        },
        {
          name: '404 before mutation',
          code: `const h = mod.makeReplace(new Map()); ${RES} h({ method: 'PUT', path: '/users/9', params: { id: '9' }, query: {}, headers: {}, body: { name: 'X' } }, res); assert.equal(res.statusCode, 404);`,
        },
        {
          name: 'validation first',
          code: `const store = new Map([['1', { id: '1', name: 'Ada' }]]); const h = mod.makeReplace(store); ${RES} h({ method: 'PUT', path: '/users/1', params: { id: '1' }, query: {}, headers: {}, body: {} }, res); assert.equal(res.statusCode, 422); assert.deepStrictEqual(store.get('1'), { id: '1', name: 'Ada' });`,
        },
      ],
      hints: [
        'Contrast with makeUpdate: build the new object from the BODY, not from the existing record.',
        'The id comes from the URL, never the body — keep it authoritative.',
      ],
      explanation:
        'Side by side with `makeUpdate`, the single structural difference is where the object starts: `{ ...existing }` (PATCH) versus `{ id, name }` built fresh (PUT) — and test 1 proves the consequence: the old email vanishes because the body omitted it. The id always comes from the URL; honoring a body-supplied id would let clients overwrite arbitrary rows.',
    }),
    codeEx({
      slug: 'crud-count',
      title: 'Aggregate endpoint',
      prompt: `Export \`makeCount(store)\` — the handler responds \`200\` with \`{ count: store.size }\`.${CONV}`,
      difficulty: 1,
      starter: 'export function makeCount(store) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeCount(store) {
          return (req, res) => {
            res.status(200).json({ count: store.size });
          };
        }
      `,
      tests: [
        {
          name: 'counts the store',
          code: `assert.equal(typeof mod.makeCount, 'function', 'export makeCount'); const store = new Map([['1', {}], ['2', {}]]); const h = mod.makeCount(store); ${RES} h({ method: 'GET', path: '/users/count', params: {}, query: {}, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { count: 2 });`,
        },
        {
          name: 'live count after mutation',
          code: `const store = new Map(); const h = mod.makeCount(store); store.set('1', {}); ${RES} h({ method: 'GET', path: '/users/count', params: {}, query: {}, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { count: 1 });`,
        },
      ],
      hints: ['Map tracks its own size.'],
      explanation:
        'Aggregates (counts, sums, stats) get their own read-only endpoints rather than forcing clients to fetch everything and count locally. `store.size` is the Map version of `SELECT COUNT(*)` — O(1) here, and the shape of the endpoint is identical when a database does the counting.',
    }),
    codeEx({
      slug: 'crud-exists',
      title: 'Existence check (HEAD-style)',
      prompt: `Export \`makeExists(store)\` — the handler checks \`req.params.id\`: present in the store → \`200\` with \`{ exists: true }\`; absent → \`404\` with \`{ exists: false }\` (note: NOT the error envelope — this endpoint's contract is the boolean itself, in both cases).${CONV}`,
      difficulty: 2,
      starter: 'export function makeExists(store) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeExists(store) {
          return (req, res) => {
            if (store.has(req.params.id)) {
              return res.status(200).json({ exists: true });
            }
            res.status(404).json({ exists: false });
          };
        }
      `,
      tests: [
        {
          name: 'existing id → 200 true',
          code: `assert.equal(typeof mod.makeExists, 'function', 'export makeExists'); const h = mod.makeExists(new Map([['1', {}]])); ${RES} h({ method: 'GET', path: '/users/1/exists', params: { id: '1' }, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { exists: true });`,
        },
        {
          name: 'missing id → 404 false',
          code: `const h = mod.makeExists(new Map()); ${RES} h({ method: 'GET', path: '/users/9/exists', params: { id: '9' }, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 404); assert.deepStrictEqual(res.body, { exists: false });`,
        },
      ],
      hints: ['`store.has` — no need to fetch the value you will not send.'],
      explanation:
        '`has` instead of `get` signals intent: existence, not content. The status still tells the truth (404 for absent) while the body carries the answer in both cases — the HTTP-level signal for machines-in-the-middle, the body for the application. Real APIs often expose this as a HEAD request on the item route, where only the status survives.',
    }),
    codeEx({
      slug: 'crud-create-conflict',
      title: 'Create with a uniqueness rule',
      prompt: code`
        Export \`makeCreateUnique(store)\` — like create, plus a conflict check. Users are \`{ id, name, email }\`; \`req.body\` must have non-empty string \`name\` and \`email\` (→ \`422\`, \`{ error: { code: 'VALIDATION', message: 'name and email are required' } }\`). If any existing user already has the same email → \`409\` with \`{ error: { code: 'CONFLICT', message: "email '<email>' is already taken" } }\` and no insert. Otherwise insert with the max+1 id rule and respond \`201\` with \`{ data: user }\`.
      ` + CONV,
      difficulty: 3,
      starter: 'export function makeCreateUnique(store) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeCreateUnique(store) {
          return (req, res) => {
            const name = req.body?.name;
            const email = req.body?.email;
            if (typeof name !== 'string' || name === '' || typeof email !== 'string' || email === '') {
              return res.status(422).json({ error: { code: 'VALIDATION', message: 'name and email are required' } });
            }
            for (const user of store.values()) {
              if (user.email === email) {
                return res.status(409).json({
                  error: { code: 'CONFLICT', message: \`email '\${email}' is already taken\` },
                });
              }
            }
            let max = 0;
            for (const key of store.keys()) max = Math.max(max, Number(key));
            const id = String(max + 1);
            const user = { id, name, email };
            store.set(id, user);
            res.status(201).json({ data: user });
          };
        }
      `,
      tests: [
        {
          name: 'creates when email is free',
          code: `assert.equal(typeof mod.makeCreateUnique, 'function', 'export makeCreateUnique'); const store = new Map(); const h = mod.makeCreateUnique(store); ${RES} h({ method: 'POST', path: '/users', params: {}, query: {}, headers: {}, body: { name: 'Ada', email: 'a@x.io' } }, res); assert.equal(res.statusCode, 201); assert.deepStrictEqual(res.body, { data: { id: '1', name: 'Ada', email: 'a@x.io' } });`,
        },
        {
          name: 'duplicate email → 409, no insert',
          code: `const store = new Map([['1', { id: '1', name: 'Ada', email: 'a@x.io' }]]); const h = mod.makeCreateUnique(store); ${RES} h({ method: 'POST', path: '/users', params: {}, query: {}, headers: {}, body: { name: 'Fake Ada', email: 'a@x.io' } }, res); assert.equal(res.statusCode, 409); assert.deepStrictEqual(res.body, { error: { code: 'CONFLICT', message: "email 'a@x.io' is already taken" } }); assert.equal(store.size, 1);`,
        },
        {
          name: 'validation beats conflict check',
          code: `const store = new Map([['1', { id: '1', name: 'Ada', email: 'a@x.io' }]]); const h = mod.makeCreateUnique(store); ${RES} h({ method: 'POST', path: '/users', params: {}, query: {}, headers: {}, body: { email: 'a@x.io' } }, res); assert.equal(res.statusCode, 422);`,
        },
      ],
      hints: [
        'Order: validate (422) → scan for conflict (409) → insert (201).',
        'Loop store.values() for the email check.',
      ],
      explanation:
        'The check order mirrors the status-code ladder from the HTTP course: invalid input (422) is judged before business-state conflicts (409), and only a fully-approved request mutates. In a real database this scan is a UNIQUE index and the 409 comes from catching its violation — but the handler shape, and the promise that failed requests leave no trace, are identical.',
    }),
    quiz({
      slug: 'quiz-map-vs-object',
      prompt: 'Why is a `Map` a slightly better in-memory store than a plain object (`{}`) keyed by id?',
      options: [
        'Maps keep their keys sorted, so lookups use binary search instead of hashing',
        'Keys cannot collide with inherited names, and `size` is built in',
        'Objects cannot hold other objects',
        'JSON.stringify works on Maps but not objects',
      ],
      answer: 1,
      explanation:
        "A plain object works until an id collides with something on Object.prototype (`'constructor'`, `'__proto__'` — real ids in real incidents) or you need size (Object.keys(o).length every time). Map also has a `delete` that reports whether the key existed, and iterates cleanly in insertion order (it is a hash table that remembers insertion order, not a sorted structure). Map was designed as a dictionary; objects were drafted into the job. For serialization Maps need the `[...map.values()]` step you have been writing — the one Map inconvenience.",
    }),
    outputEx({
      slug: 'output-id-collision',
      difficulty: 2,
      code: code`
        const store = new Map([['1', 'a'], ['2', 'b'], ['3', 'c']]);
        store.delete('2');
        const sizeBased = String(store.size + 1);
        let max = 0;
        for (const key of store.keys()) max = Math.max(max, Number(key));
        const maxBased = String(max + 1);
        console.log(sizeBased);
        console.log(store.has(sizeBased));
        console.log(maxBased);
      `,
      hints: ['After the delete: size is 2, but which ids exist?'],
      explanation:
        "The collision scenario executed: after deleting '2', size-based minting proposes '3' — and `store.has('3')` is `true`, meaning a create would OVERWRITE user 3. Max-based minting proposes '4', safely fresh. One printed `true` is the entire argument for nextId.",
    }),
    pureFnEx({
      slug: 'sort-ids-numerically',
      title: 'Sort string ids correctly',
      prompt:
        "Export `sortIds(ids)` returning a NEW array of the string ids sorted by their NUMERIC value: `['10', '2', '1']` → `['1', '2', '10']` (default `.sort()` would give `['1', '10', '2']`!). Do not mutate the input.",
      fn: 'sortIds',
      cases: [
        { args: [['10', '2', '1']], expect: ['1', '2', '10'] },
        { args: [['3']], expect: ['3'] },
        { args: [[]], expect: [] },
        { args: [['9', '11', '100']], expect: ['9', '11', '100'] },
      ],
      difficulty: 2,
      starter: 'export function sortIds(ids) {\n  // your code here\n}\n',
      solution: 'export function sortIds(ids) {\n  return [...ids].sort((a, b) => Number(a) - Number(b));\n}',
      hints: ['Copy first (sort mutates!), compare with Number(a) - Number(b).'],
      explanation:
        "Two classic traps in one line: `.sort()` with no comparator sorts LEXICOGRAPHICALLY ('10' < '2' because '1' < '2'), and it mutates in place. The spread-copy plus numeric comparator fixes both. Any store listing that should read 1, 2, ..., 10 instead of 1, 10, 2 needs this.",
    }),
    codeEx({
      slug: 'crud-get-fields',
      title: 'Field selection on read',
      prompt: code`
        Export \`makeGetWithFields(store)\` — like a normal get (404 with the usual \`{ error: { code: 'NOT_FOUND', message: 'user <id> not found' } }\`), but supporting \`?fields=name,email\`:
        - no \`fields\` query param → \`200\` with \`{ data: user }\` (everything)
        - \`fields\` present → split on \`','\` and respond with ONLY those properties of the user that exist (unknown names silently skipped; \`id\` is NOT automatically included).
      ` + CONV,
      difficulty: 3,
      starter: 'export function makeGetWithFields(store) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeGetWithFields(store) {
          return (req, res) => {
            const user = store.get(req.params.id);
            if (!user) {
              return res.status(404).json({
                error: { code: 'NOT_FOUND', message: \`user \${req.params.id} not found\` },
              });
            }
            if (req.query.fields === undefined) {
              return res.status(200).json({ data: user });
            }
            const picked = {};
            for (const field of req.query.fields.split(',')) {
              if (field in user) picked[field] = user[field];
            }
            res.status(200).json({ data: picked });
          };
        }
      `,
      tests: [
        {
          name: 'no fields → full object',
          code: `assert.equal(typeof mod.makeGetWithFields, 'function', 'export makeGetWithFields'); const store = new Map([['1', { id: '1', name: 'Ada', email: 'a@x.io' }]]); const h = mod.makeGetWithFields(store); ${RES} h({ method: 'GET', path: '/users/1', params: { id: '1' }, query: {}, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { data: { id: '1', name: 'Ada', email: 'a@x.io' } });`,
        },
        {
          name: 'fields picks a subset',
          code: `const store = new Map([['1', { id: '1', name: 'Ada', email: 'a@x.io' }]]); const h = mod.makeGetWithFields(store); ${RES} h({ method: 'GET', path: '/users/1', params: { id: '1' }, query: { fields: 'name,email' }, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { data: { name: 'Ada', email: 'a@x.io' } });`,
        },
        {
          name: 'unknown fields skipped',
          code: `const store = new Map([['1', { id: '1', name: 'Ada' }]]); const h = mod.makeGetWithFields(store); ${RES} h({ method: 'GET', path: '/users/1', params: { id: '1' }, query: { fields: 'name,password,nope' }, headers: {}, body: null }, res); assert.deepStrictEqual(res.body, { data: { name: 'Ada' } });`,
        },
        {
          name: '404 unchanged',
          code: `const h = mod.makeGetWithFields(new Map()); ${RES} h({ method: 'GET', path: '/users/9', params: { id: '9' }, query: {}, headers: {}, body: null }, res); assert.equal(res.statusCode, 404);`,
        },
      ],
      hints: [
        '404 first, then branch on whether fields was provided.',
        'The picking loop is pickFields from the HTTP course, fed by split(\',\').',
      ],
      explanation:
        'Sparse fieldsets (`?fields=`) let bandwidth-conscious clients request only what they render — a standard REST refinement (JSON:API specifies exactly this parameter). The implementation is your `pickFields` allow-list walking client-chosen names, with `in` guarding against manufacturing undefined keys. Note the 404 still fires first: existence questions precede shaping questions.',
    }),
    quiz({
      slug: 'quiz-store-scan',
      prompt: 'Our conflict check scans every user for a matching email. For a real system with a million users, what replaces the scan?',
      options: [
        'A faster for-loop',
        'A UNIQUE constraint in the database',
        'Caching all emails in a global array',
        'Checking only the 100 most recent users',
      ],
      answer: 1,
      explanation:
        'The scan has a deeper flaw than speed: two simultaneous requests can BOTH pass the check, then both insert (a race condition — check-then-act is not atomic). A database UNIQUE constraint makes the insert itself the check, atomically. The handler pattern survives: attempt, catch the constraint violation, 409.',
    }),
    quiz({
      slug: 'quiz-return-stored',
      prompt: 'After a create or update, the handler responds with the object it just STORED (not the raw request body). Why does the distinction matter?',
      options: [
        'It does not — they are the same object',
        'The stored record has the generated id and defaults, minus stripped fields',
        'Echoing the body sends the client\'s own input back, a security hole in itself',
        'JSON cannot serialize request bodies',
      ],
      answer: 1,
      explanation:
        'Between body and store sit the id generator, defaults, trimming, and the allow-list — the stored record is the TRUTH, and the response should be a receipt for it. Echoing the body instead hides every one of those transformations and produces "but it showed me X!" bugs when the next GET returns Y.',
    }),
    codeEx({
      slug: 'make-user-handlers',
      title: 'Challenge: the whole CRUD module',
      prompt: code`
        Assemble everything. Export \`makeUserHandlers(store)\` returning \`{ list, get, create, update, remove }\` with exactly the behaviors drilled above:
        - \`list\`: 200 \`{ data: [...store.values()] }\`
        - \`get\`: 200 \`{ data }\` / 404 \`{ error: { code: 'NOT_FOUND', message: 'user <id> not found' } }\`
        - \`create\`: body needs non-empty string \`name\` → else 422 \`{ error: { code: 'VALIDATION', message: 'name is required' } }\`; insert \`{ id, name }\` with max+1 id; 201 \`{ data }\`
        - \`update\`: 404 like get; else merge allowed fields \`name\`/\`email\` (when not undefined), store, 200 \`{ data }\`
        - \`remove\`: 404 like get; else delete, 204, no body
      ` + CONV,
      difficulty: 3,
      starter: code`
        export function makeUserHandlers(store) {
          return {
            list(req, res) {
              // your code here
            },
            get(req, res) {
              // your code here
            },
            create(req, res) {
              // your code here
            },
            update(req, res) {
              // your code here
            },
            remove(req, res) {
              // your code here
            },
          };
        }
      `,
      solution: code`
        export function makeUserHandlers(store) {
          const notFound = (res, id) =>
            res.status(404).json({ error: { code: 'NOT_FOUND', message: \`user \${id} not found\` } });
          return {
            list(req, res) {
              res.status(200).json({ data: [...store.values()] });
            },
            get(req, res) {
              const user = store.get(req.params.id);
              if (!user) return notFound(res, req.params.id);
              res.status(200).json({ data: user });
            },
            create(req, res) {
              const name = req.body?.name;
              if (typeof name !== 'string' || name === '') {
                return res.status(422).json({ error: { code: 'VALIDATION', message: 'name is required' } });
              }
              let max = 0;
              for (const key of store.keys()) max = Math.max(max, Number(key));
              const id = String(max + 1);
              const user = { id, name };
              store.set(id, user);
              res.status(201).json({ data: user });
            },
            update(req, res) {
              const existing = store.get(req.params.id);
              if (!existing) return notFound(res, req.params.id);
              const updated = { ...existing };
              if (req.body.name !== undefined) updated.name = req.body.name;
              if (req.body.email !== undefined) updated.email = req.body.email;
              store.set(req.params.id, updated);
              res.status(200).json({ data: updated });
            },
            remove(req, res) {
              if (!store.delete(req.params.id)) return notFound(res, req.params.id);
              res.status(204);
            },
          };
        }
      `,
      tests: [
        {
          name: 'exposes all five handlers',
          code: "assert.equal(typeof mod.makeUserHandlers, 'function', 'export makeUserHandlers'); const h = mod.makeUserHandlers(new Map()); for (const k of ['list', 'get', 'create', 'update', 'remove']) assert.equal(typeof h[k], 'function', 'missing handler: ' + k);",
        },
        {
          name: 'full lifecycle: create → get → update → remove',
          code: `const store = new Map(); const h = mod.makeUserHandlers(store); ${RES} h.create({ method: 'POST', path: '/users', params: {}, query: {}, headers: {}, body: { name: 'Ada' } }, res); assert.equal(res.statusCode, 201); const id = res.body.data.id; assert.equal(id, '1');
const r2 = { statusCode: 200, body: undefined, status(c){ this.statusCode = c; return this; }, json(b){ this.body = b; return this; } }; h.get({ method: 'GET', path: '/users/1', params: { id }, query: {}, headers: {}, body: null }, r2); assert.deepStrictEqual(r2.body, { data: { id: '1', name: 'Ada' } });
const r3 = { statusCode: 200, body: undefined, status(c){ this.statusCode = c; return this; }, json(b){ this.body = b; return this; } }; h.update({ method: 'PATCH', path: '/users/1', params: { id }, query: {}, headers: {}, body: { email: 'a@x.io' } }, r3); assert.deepStrictEqual(r3.body, { data: { id: '1', name: 'Ada', email: 'a@x.io' } });
const r4 = { statusCode: 200, body: undefined, status(c){ this.statusCode = c; return this; }, json(b){ this.body = b; return this; } }; h.remove({ method: 'DELETE', path: '/users/1', params: { id }, query: {}, headers: {}, body: null }, r4); assert.equal(r4.statusCode, 204); assert.equal(store.size, 0);`,
        },
        {
          name: '404s across get/update/remove',
          code: `const h = mod.makeUserHandlers(new Map()); const mk = () => ({ statusCode: 200, body: undefined, status(c){ this.statusCode = c; return this; }, json(b){ this.body = b; return this; } }); const g = mk(); h.get({ params: { id: '9' }, query: {}, body: null }, g); assert.equal(g.statusCode, 404); const u = mk(); h.update({ params: { id: '9' }, query: {}, body: { name: 'X' } }, u); assert.equal(u.statusCode, 404); const d = mk(); h.remove({ params: { id: '9' }, query: {}, body: null }, d); assert.equal(d.statusCode, 404); assert.deepStrictEqual(g.body, { error: { code: 'NOT_FOUND', message: 'user 9 not found' } });`,
        },
        {
          name: 'create validates',
          code: `const store = new Map(); const h = mod.makeUserHandlers(store); ${RES} h.create({ method: 'POST', path: '/users', params: {}, query: {}, headers: {}, body: {} }, res); assert.equal(res.statusCode, 422); assert.equal(store.size, 0);`,
        },
      ],
      hints: [
        'You have written all five bodies already — assemble them into one returned object.',
        'A shared `notFound(res, id)` helper inside the factory removes the triplicated 404.',
        'All five handlers close over the SAME store, so the lifecycle test flows through it.',
      ],
      explanation:
        'The capstone of the module: five handlers over one injected store, with the shared 404 pulled into a local helper (the factory\'s closure is a natural private scope for it). The lifecycle test exercises the handlers AS A SYSTEM — create feeds get feeds update feeds remove — which is exactly how an integration test for a real Express router reads. Swap the Map for a repository backed by SQL and this factory ships.',
    }),
  ]
);

// ---------- Lesson: error-responses ----------

const errorsLesson = lesson(
  'error-responses',
  'Consistent Error Responses',
  `
> **Retrieve from courses 4 and 9.** Every failure answers with one envelope, \`{ error: { code, message } }\` ([HTTP & REST: JSON APIs](/lesson/http-rest/rest-and-urls/json-apis)), and a rejection is caught only where it is awaited inside the \`try\` ([Async JavaScript: async/await](/lesson/async-js/foundations/async-await)). The opening items re-ask both; this lesson builds the Express machinery on top.

## One shape, one mapping, one wrapper

By now every error you have sent looks like \`{ error: { code, message } }\`. This lesson builds the machinery that makes that consistency automatic instead of disciplined:

1. **A mapping** from error KINDS to HTTP statuses. We tag errors with a \`name\` (\`'NotFoundError'\`, \`'ValidationError'\`...) and translate name → status in one table.
2. **A wrapper** that catches whatever a handler throws and sends the mapped response — so individual handlers can just \`throw\`.

\`\`\`js
function toHttpError(err) {                    // err: { name, message }
  const table = {
    ValidationError: { status: 422, code: 'VALIDATION' },
    NotFoundError:   { status: 404, code: 'NOT_FOUND' },
    // ...
  };
  const hit = table[err.name];
  if (hit) return { status: hit.status, body: { error: { code: hit.code, message: err.message } } };
  return { status: 500, body: { error: { code: 'INTERNAL', message: 'internal server error' } } };
}
\`\`\`

Walk the fallback branch carefully: an **unrecognized** error is a bug, and its \`message\` might contain anything — SQL fragments, file paths, stack details. So the 500 branch sends a **generic** message and never echoes \`err.message\`. Expected errors explain themselves; unexpected errors shut up.

### Common mistakes

- Leaking internals: \`res.status(500).json({ error: err.stack })\` is a gift to attackers.
- try/catch in every handler. Write the wrapper once; let handlers throw.
- Inventing a new error shape inside the catch block — the wrapper must speak the same envelope as everything else.
`,
  [
    quiz({
      slug: 'quiz-code-style',
      prompt: "Error codes in this course are SCREAMING_SNAKE_CASE tokens ('NOT_FOUND', 'RATE_LIMITED'). What property matters most about them?",
      options: [
        'The casing itself is required by HTTP',
        'Clients branch on them, so they must not change',
        'They must match the JavaScript error class names',
        'They should be localized per user',
      ],
      answer: 1,
      explanation:
        'The casing is just convention (loud, visibly-a-constant); the CONTRACT is what counts: each code is a promise to every client that wrote `if (error.code === \'CONFLICT\')`. Treat the code list like a public enum — append-only, documented, reviewed: adding a code is fine, but renaming or removing one is a breaking API change. Messages can be reworded freely precisely because codes cannot.',
    }),
    quiz({
      slug: 'quiz-500-message',
      prompt: 'An unexpected exception (`TypeError: Cannot read properties of undefined (reading \'id\')`) escapes a handler. What belongs in the 500 response body?',
      options: [
        'The exception message — clients deserve details',
        'The full stack trace, for easier debugging',
        "A generic error with code `'INTERNAL'`",
        'Nothing — close the connection',
      ],
      answer: 2,
      explanation:
        "Unexpected error messages leak implementation detail (table names, file paths, library versions) that helps attackers and confuses users. The client gets `{ error: { code: 'INTERNAL', message: 'internal server error' } }` and learns 'our fault, not yours'; the real details and the stack trace go to your logs, where YOU can see them. Expected errors (422, 404...) carry real messages because you wrote those messages for clients on purpose.",
    }),
    quiz({
      slug: 'quiz-throw-unhandled',
      prompt: 'In real Express 4, a SYNCHRONOUS throw inside a handler with no error middleware configured results in...',
      options: [
        'The response hangs until the client gives up and closes the socket',
        'The default error handler sends a 500',
        'The process crashes with an uncaught exception and every request fails',
        'A 404, because the route is treated as unmatched',
      ],
      answer: 1,
      explanation:
        'Express wraps synchronous handler calls in try/catch and routes throws to error-handling middleware — the built-in one sends a 500, with the stack trace in development mode. (The historical trap was ASYNC throws: before Express 5, a rejected promise with no .catch skipped this safety net entirely and could crash the process.) Our simulated wrapper plays the role of that safety net.',
    }),
    quiz({
      slug: 'quiz-error-name',
      prompt: 'Why tag errors with a `name` like `\'NotFoundError\'` instead of the handler choosing a status number at the throw site?',
      options: [
        'Names are shorter to type than three-digit status numbers',
        'One central table maps error names to HTTP',
        'A status number thrown at the site is lost when the stack unwinds',
        'It avoids typos in status codes, since the linter checks names',
      ],
      answer: 1,
      explanation:
        "A service function that throws `NotFoundError` can be reused from a CLI, a queue worker, or a test — none of which know what a 404 is. The throw site states WHAT went wrong in domain language, so business logic stays protocol-free; the HTTP layer owns the translation, in exactly one place, so the mapping is consistent. If the team later moves a status (say, 422 instead of 400 for validation, as this course chose), that is a one-line change.",
    }),
    outputEx({
      slug: 'output-error-name',
      code: code`
        const err = new Error('user 9 not found');
        err.name = 'NotFoundError';
        console.log(err.name);
        console.log(err.message);
        console.log(err instanceof Error);
        try {
          throw err;
        } catch (caught) {
          console.log(caught.name === 'NotFoundError');
        }
      `,
      explanation:
        'An `Error` carries two useful strings: `message` (human detail) and `name` (its KIND — reassignable, and the conventional way to tag error types without classes). Throwing and catching preserves the object identity, so the catch block can branch on `caught.name`. That branch is what the wrapper below automates.',
    }),
    fnEx({
      slug: 'status-for-error',
      title: 'Error name → status',
      prompt:
        "Export `statusForError(name)` mapping: `'ValidationError'` → 422, `'AuthError'` → 401, `'ForbiddenError'` → 403, `'NotFoundError'` → 404, `'ConflictError'` → 409, anything else → 500.",
      fn: 'statusForError',
      cases: [
        { args: ['ValidationError'], expect: 422 },
        { args: ['AuthError'], expect: 401 },
        { args: ['ForbiddenError'], expect: 403 },
        { args: ['NotFoundError'], expect: 404 },
        { args: ['ConflictError'], expect: 409 },
        { args: ['TypeError'], expect: 500 },
        { args: ['Error'], expect: 500 },
      ],
      difficulty: 2,
      starter: 'export function statusForError(name) {\n  // your code here\n}\n',
      solution: code`
        export function statusForError(name) {
          const table = {
            ValidationError: 422,
            AuthError: 401,
            ForbiddenError: 403,
            NotFoundError: 404,
            ConflictError: 409,
          };
          return table[name] ?? 500;
        }
      `,
      hints: ['Lookup object with ?? 500 — the shape you used for pickStatus.'],
      explanation:
        'Note what maps to 500: `TypeError`, plain `Error` — the errors NOBODY expected. The table enumerates the errors your domain deliberately throws; everything else is by definition a bug, and 500 is the honest status for bugs. The `??` fallback encodes "unknown = our fault".',
    }),
    fnEx({
      slug: 'to-http-error',
      title: 'The full translation',
      prompt: code`
        Export \`toHttpError(err)\` where \`err\` is \`{ name, message }\`. Return \`{ status, body }\`:
        - Known names map as before, with codes: ValidationError→422 \`'VALIDATION'\`, AuthError→401 \`'UNAUTHORIZED'\`, ForbiddenError→403 \`'FORBIDDEN'\`, NotFoundError→404 \`'NOT_FOUND'\`, ConflictError→409 \`'CONFLICT'\` — and the body keeps \`err.message\`.
        - Any other name → \`{ status: 500, body: { error: { code: 'INTERNAL', message: 'internal server error' } } }\` — the original message is NOT leaked.
        Body shape: \`{ error: { code, message } }\`.
      `,
      fn: 'toHttpError',
      cases: [
        { args: [{ name: 'NotFoundError', message: 'user 9 not found' }], expect: { status: 404, body: { error: { code: 'NOT_FOUND', message: 'user 9 not found' } } } },
        { args: [{ name: 'ValidationError', message: 'name is required' }], expect: { status: 422, body: { error: { code: 'VALIDATION', message: 'name is required' } } } },
        { args: [{ name: 'ConflictError', message: 'email taken' }], expect: { status: 409, body: { error: { code: 'CONFLICT', message: 'email taken' } } } },
        { args: [{ name: 'TypeError', message: "Cannot read properties of undefined (reading 'id')" }], expect: { status: 500, body: { error: { code: 'INTERNAL', message: 'internal server error' } } } },
      ],
      difficulty: 2,
      starter: 'export function toHttpError(err) {\n  // your code here\n}\n',
      solution: code`
        export function toHttpError(err) {
          const table = {
            ValidationError: { status: 422, code: 'VALIDATION' },
            AuthError: { status: 401, code: 'UNAUTHORIZED' },
            ForbiddenError: { status: 403, code: 'FORBIDDEN' },
            NotFoundError: { status: 404, code: 'NOT_FOUND' },
            ConflictError: { status: 409, code: 'CONFLICT' },
          };
          const hit = table[err.name];
          if (!hit) {
            return { status: 500, body: { error: { code: 'INTERNAL', message: 'internal server error' } } };
          }
          return { status: hit.status, body: { error: { code: hit.code, message: err.message } } };
        }
      `,
      hints: [
        'A table of { status, code } per name; the miss branch builds the fixed 500.',
        'Only KNOWN errors keep their message — check the TypeError case.',
      ],
      explanation:
        'The security property lives in the asymmetry: known errors carry messages you authored for clients; the unknown branch substitutes a fixed string because `err.message` of a bug can contain anything (the TypeError case would have leaked code structure). This one function is the single source of truth for your API\'s error contract.',
    }),
    quiz({
      slug: 'quiz-why-one-wrapper',
      prompt: 'What is the strongest argument for ONE shared error wrapper over a try/catch inside each handler?',
      options: [
        'Fewer keystrokes',
        'Every error is formatted in one place',
        'try/catch is slow',
        'Handlers cannot legally contain try/catch',
      ],
      answer: 1,
      explanation:
        'With per-handler catches, every handler is an opportunity to format an error differently, leak a message, or forget a case — and code review is the only defense. With one wrapper, the error contract (shapes, codes, leak protection) lives in one audited place, and divergence is impossible by construction: consistency becomes structural, not a matter of discipline. (Per-handler try/catch still has a place: when a handler can meaningfully RECOVER, not just translate.)',
    }),
    outputEx({
      slug: 'output-catch-branch',
      difficulty: 2,
      code: code`
        function risky(kind) {
          const e = new Error(kind + ' went wrong');
          e.name = kind;
          throw e;
        }
        for (const kind of ['NotFoundError', 'TypeError']) {
          try {
            risky(kind);
          } catch (err) {
            const known = ['NotFoundError', 'ValidationError'].includes(err.name);
            console.log(err.name + ' -> ' + (known ? err.message : 'internal server error'));
          }
        }
      `,
      hints: ['Which of the two names is in the known list?'],
      explanation:
        'The catch block is the whole policy in two lines: known names surface their message (`NotFoundError went wrong`), unknown ones get the fixed string. Running both kinds through the same catch shows the asymmetry side by side — exactly what your wrapper does per request.',
    }),
    fnEx({
      slug: 'is-client-fault',
      title: 'Whose fault was it?',
      prompt:
        "Export `isClientFault(name)` → `true` when the error name maps to a 4xx in our table (ValidationError, AuthError, ForbiddenError, NotFoundError, ConflictError) and `false` for anything else (which maps to 500 — our fault).",
      fn: 'isClientFault',
      cases: [
        { args: ['ValidationError'], expect: true },
        { args: ['NotFoundError'], expect: true },
        { args: ['ConflictError'], expect: true },
        { args: ['TypeError'], expect: false },
        { args: ['RangeError'], expect: false },
      ],
      difficulty: 2,
      starter: 'export function isClientFault(name) {\n  // your code here\n}\n',
      solution: code`
        export function isClientFault(name) {
          return ['ValidationError', 'AuthError', 'ForbiddenError', 'NotFoundError', 'ConflictError'].includes(name);
        }
      `,
      hints: ['Membership in the known-error list IS the 4xx predicate.'],
      explanation:
        'The known/unknown split from toHttpError, reduced to its essence: every error we deliberately throw blames the request (4xx); every error we did not anticipate blames us (500). Monitoring dashboards use this exact predicate — 4xx volume is "clients being clients", 5xx volume pages someone.',
    }),
    fnEx({
      slug: 'should-alert',
      title: 'Page the on-call?',
      prompt:
        "Export `shouldAlert(name)` — the inverse policy: `true` only for error names NOT in the known table (unknown errors are bugs worth waking someone for); the five known names → `false`.",
      fn: 'shouldAlert',
      cases: [
        { args: ['TypeError'], expect: true },
        { args: ['Error'], expect: true },
        { args: ['NotFoundError'], expect: false },
        { args: ['ValidationError'], expect: false },
      ],
      difficulty: 2,
      starter: 'export function shouldAlert(name) {\n  // your code here\n}\n',
      solution: code`
        export function shouldAlert(name) {
          return !['ValidationError', 'AuthError', 'ForbiddenError', 'NotFoundError', 'ConflictError'].includes(name);
        }
      `,
      hints: ['One ! in front of the membership check.'],
      explanation:
        'A thousand 404s before lunch is Tuesday; one TypeError is a defect. Alerting on expected errors trains the team to ignore alerts (the real cost of false positives), so the policy inverts the known-list: only the unexpected pages anyone. Note how having ONE table of known errors lets three different functions (status, fault, alert) stay consistent.',
    }),
    fnEx({
      slug: 'error-log-line',
      title: 'Format an error log line',
      prompt:
        "Export `errorLogLine(err, req)` where `err` is `{ name, message }` and `req` is `{ method, path }`. Return `'<name> on <METHOD> <path>: <message>'` — e.g. `'NotFoundError on GET /users/9: user 9 not found'`.",
      fn: 'errorLogLine',
      cases: [
        { args: [{ name: 'NotFoundError', message: 'user 9 not found' }, { method: 'GET', path: '/users/9' }], expect: 'NotFoundError on GET /users/9: user 9 not found' },
        { args: [{ name: 'TypeError', message: 'x is undefined' }, { method: 'POST', path: '/orders' }], expect: 'TypeError on POST /orders: x is undefined' },
      ],
      difficulty: 1,
      starter: 'export function errorLogLine(err, req) {\n  // your code here\n}\n',
      solution: 'export function errorLogLine(err, req) {\n  return `${err.name} on ${req.method} ${req.path}: ${err.message}`;\n}',
      hints: ['One template literal, four interpolations.'],
      explanation:
        'The message the CLIENT must not see (for 500s) is exactly what the LOG must capture — alongside which request triggered it, or you will be reproducing from guesswork. This line is what the catch block of a production wrapper writes before sending the sanitized response.',
    }),
    codeEx({
      slug: 'make-error-fns',
      title: 'Error constructors',
      prompt: code`
        Export two helpers that BUILD tagged errors (without throwing):
        - \`notFoundError(resource, id)\` → an \`Error\` with \`name = 'NotFoundError'\` and message \`'<resource> <id> not found'\`
        - \`validationError(message)\` → an \`Error\` with \`name = 'ValidationError'\` and that message
        Both must return real \`Error\` instances (\`instanceof Error\`).
      `,
      difficulty: 2,
      starter: 'export function notFoundError(resource, id) {\n  // your code here\n}\n\nexport function validationError(message) {\n  // your code here\n}\n',
      solution: code`
        export function notFoundError(resource, id) {
          const err = new Error(\`\${resource} \${id} not found\`);
          err.name = 'NotFoundError';
          return err;
        }

        export function validationError(message) {
          const err = new Error(message);
          err.name = 'ValidationError';
          return err;
        }
      `,
      tests: [
        {
          name: 'notFoundError builds a tagged Error',
          code: "assert.equal(typeof mod.notFoundError, 'function', 'export notFoundError'); const e = mod.notFoundError('users', 9); assert.ok(e instanceof Error, 'must be an Error instance'); assert.equal(e.name, 'NotFoundError'); assert.equal(e.message, 'users 9 not found');",
        },
        {
          name: 'validationError builds a tagged Error',
          code: "assert.equal(typeof mod.validationError, 'function', 'export validationError'); const e = mod.validationError('name is required'); assert.ok(e instanceof Error); assert.equal(e.name, 'ValidationError'); assert.equal(e.message, 'name is required');",
        },
        {
          name: 'two calls build independent errors',
          code: "const a = mod.notFoundError('todos', 1); const b = mod.notFoundError('users', 2); assert.notEqual(a, b); assert.equal(b.message, 'users 2 not found');",
        },
      ],
      hints: ['new Error(message), then overwrite .name, then return (not throw).'],
      explanation:
        'Real `Error` instances matter: they capture stack traces for your logs, and `instanceof Error` checks in catch-all code keep working. Setting `.name` is the lightweight alternative to subclassing (`class NotFoundError extends Error` is the heavyweight version — same effect). Returning rather than throwing lets the CALLER decide: `throw notFoundError(\'users\', id)` reads like a sentence.',
    }),
    codeEx({
      slug: 'send-validation-details',
      title: 'Error envelope with details',
      prompt: `Export \`sendValidationErrors(res, errors)\` where \`errors\` is an array of \`{ field, message }\`. Respond \`422\` with \`{ error: { code: 'VALIDATION', message: 'validation failed', details: errors } }\` — the standard envelope plus a \`details\` array for the field-level specifics.${CONV}`,
      difficulty: 2,
      starter: 'export function sendValidationErrors(res, errors) {\n  // your code here\n}\n',
      solution: code`
        export function sendValidationErrors(res, errors) {
          res.status(422).json({
            error: { code: 'VALIDATION', message: 'validation failed', details: errors },
          });
        }
      `,
      tests: [
        {
          name: 'wraps the details',
          code: `assert.equal(typeof mod.sendValidationErrors, 'function', 'export sendValidationErrors'); ${RES} mod.sendValidationErrors(res, [{ field: 'name', message: 'name is required' }]); assert.equal(res.statusCode, 422); assert.deepStrictEqual(res.body, { error: { code: 'VALIDATION', message: 'validation failed', details: [{ field: 'name', message: 'name is required' }] } });`,
        },
        {
          name: 'empty details still 422 with the shape',
          code: `${RES} mod.sendValidationErrors(res, []); assert.equal(res.statusCode, 422); assert.deepStrictEqual(res.body.error.details, []);`,
        },
      ],
      hints: ['The envelope grows a third key, details, INSIDE error.'],
      explanation:
        'The envelope is extensible by design: `code` and `message` stay for generic clients, while `details` gives forms the per-field array your `validateBody` produces. Clients that do not know about `details` ignore it — additive evolution, no breakage. This marries the validation lesson to the error lesson.',
    }),
    codeEx({
      slug: 'with-error-handling',
      title: 'Challenge: the catch-all wrapper',
      prompt: code`
        Export \`withErrorHandling(handler)\` returning a new handler that calls \`handler(req, res)\` inside try/catch. On a throw, translate with the toHttpError table (same codes/statuses as before — ValidationError/422/VALIDATION, AuthError/401/UNAUTHORIZED, ForbiddenError/403/FORBIDDEN, NotFoundError/404/NOT_FOUND, ConflictError/409/CONFLICT, anything else → 500 with code 'INTERNAL' and the fixed message 'internal server error') and respond accordingly. Non-throwing handlers behave exactly as before.
      ` + CONV,
      difficulty: 3,
      starter: 'export function withErrorHandling(handler) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function withErrorHandling(handler) {
          const table = {
            ValidationError: { status: 422, code: 'VALIDATION' },
            AuthError: { status: 401, code: 'UNAUTHORIZED' },
            ForbiddenError: { status: 403, code: 'FORBIDDEN' },
            NotFoundError: { status: 404, code: 'NOT_FOUND' },
            ConflictError: { status: 409, code: 'CONFLICT' },
          };
          return (req, res) => {
            try {
              handler(req, res);
            } catch (err) {
              const hit = table[err.name];
              if (!hit) {
                return res.status(500).json({ error: { code: 'INTERNAL', message: 'internal server error' } });
              }
              res.status(hit.status).json({ error: { code: hit.code, message: err.message } });
            }
          };
        }
      `,
      tests: [
        {
          name: 'passes through a clean handler',
          code: `assert.equal(typeof mod.withErrorHandling, 'function', 'export withErrorHandling'); const h = mod.withErrorHandling((req, res) => res.status(200).json({ data: 'fine' })); ${RES} h({ method: 'GET', path: '/', headers: {}, body: null }, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { data: 'fine' });`,
        },
        {
          name: 'maps a thrown NotFoundError',
          code: `const h = mod.withErrorHandling((req, res) => { const e = new Error('user 9 not found'); e.name = 'NotFoundError'; throw e; }); ${RES} h({ method: 'GET', path: '/users/9', headers: {}, body: null }, res); assert.equal(res.statusCode, 404); assert.deepStrictEqual(res.body, { error: { code: 'NOT_FOUND', message: 'user 9 not found' } });`,
        },
        {
          name: 'maps a thrown ValidationError',
          code: `const h = mod.withErrorHandling((req, res) => { const e = new Error('name is required'); e.name = 'ValidationError'; throw e; }); ${RES} h({}, res); assert.equal(res.statusCode, 422); assert.deepStrictEqual(res.body, { error: { code: 'VALIDATION', message: 'name is required' } });`,
        },
        {
          name: 'unknown throw → generic 500, message hidden',
          code: `const h = mod.withErrorHandling((req, res) => { throw new TypeError('secret internal detail'); }); ${RES} h({}, res); assert.equal(res.statusCode, 500); assert.deepStrictEqual(res.body, { error: { code: 'INTERNAL', message: 'internal server error' } });`,
        },
      ],
      hints: [
        'A factory again: return a (req, res) arrow that try/catches the wrapped call.',
        'The catch block is your toHttpError logic, responding instead of returning.',
        'Make sure the unknown branch sends the FIXED message, not err.message.',
      ],
      explanation:
        'The payoff of the whole lesson: handlers wrapped in this can simply `throw notFoundError(\'users\', id)` from any depth and the correct, consistent response happens. One wrapper replaces a try/catch in every handler (and this is literally what Express error middleware does — one function, mounted once). Test 4 proves the leak-protection: the TypeError\'s "secret internal detail" never reaches the client.',
    }),
    codeEx({
      slug: 'throwing-handler',
      title: 'Write a throwing handler',
      prompt: code`
        Now write a handler designed to live INSIDE the wrapper. Export \`makeGetOrThrow(store)\` (Map of id → user). The returned handler:
        - found → \`200\` with \`{ data: user }\`
        - missing → **throw** an \`Error\` with \`name = 'NotFoundError'\` and message \`'user <id> not found'\` — do NOT touch res in that case.
        (The tests call it both directly — expecting the throw — and through a catch wrapper.)
      ` + CONV,
      difficulty: 2,
      starter: 'export function makeGetOrThrow(store) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeGetOrThrow(store) {
          return (req, res) => {
            const user = store.get(req.params.id);
            if (!user) {
              const err = new Error(\`user \${req.params.id} not found\`);
              err.name = 'NotFoundError';
              throw err;
            }
            res.status(200).json({ data: user });
          };
        }
      `,
      tests: [
        {
          name: 'found → responds normally',
          code: `assert.equal(typeof mod.makeGetOrThrow, 'function', 'export makeGetOrThrow'); const h = mod.makeGetOrThrow(new Map([['1', { id: '1', name: 'Ada' }]])); ${RES} h({ params: { id: '1' }, query: {}, body: null }, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { data: { id: '1', name: 'Ada' } });`,
        },
        {
          name: 'missing → throws a tagged error, res untouched',
          code: `const h = mod.makeGetOrThrow(new Map()); ${RES} let thrown = null; try { h({ params: { id: '9' }, query: {}, body: null }, res); } catch (e) { thrown = e; } assert.ok(thrown instanceof Error, 'should throw'); assert.equal(thrown.name, 'NotFoundError'); assert.equal(thrown.message, 'user 9 not found'); assert.equal(res.statusCode, 200); assert.equal(res.body, undefined);`,
        },
      ],
      hints: [
        'The 404 branch becomes: build the tagged error, throw it, done.',
        'Throwing exits the function — no return needed after it.',
      ],
      explanation:
        'Compare this to `makeGet` from the CRUD lesson: the logic is identical, but the error PATH is now a throw instead of a `res` call — which means this handler no longer knows or cares that 404 exists. Pair it with `withErrorHandling` and the behavior matches `makeGet` exactly, with the HTTP knowledge living in one shared place. The test checks `res` stayed untouched on the throw path: throwing AND responding would be the double-respond bug in new clothes.',
    }),
    quiz({
      slug: 'quiz-async-errors',
      prompt: 'Our wrapper try/catches a SYNCHRONOUS handler call. What breaks when handlers become async (`async (req, res) => { ... }`)?',
      options: [
        'Nothing: try/catch catches a rejection as long as the call is inside the `try` block',
        'The handler returns a rejected promise, which a sync try/catch never sees',
        'Async handlers cannot throw',
        'try/catch is not allowed in async code',
      ],
      answer: 1,
      explanation:
        'A sync try/catch only catches what throws DURING the call — an async handler returns its promise instantly and fails later, as a rejection of that promise. Being inside the `try` block is not enough; the wrapper must `await` the call (or `.catch` the promise). The async wrapper is `async (req, res) => { try { await handler(req, res); } catch ... }`. This exact gap was THE classic Express 4 footgun (rejected promises skipping error middleware); Express 5 finally awaits handlers natively.',
    }),
    fnEx({
      slug: 'http-error-builder',
      title: 'Build a {status, body} pair',
      prompt:
        "Export `httpError(status, code, message)` returning `{ status, body: { error: { code, message } } }` — the little constructor every error path can share.",
      fn: 'httpError',
      cases: [
        { args: [404, 'NOT_FOUND', 'user 9 not found'], expect: { status: 404, body: { error: { code: 'NOT_FOUND', message: 'user 9 not found' } } } },
        { args: [429, 'RATE_LIMITED', 'too many requests'], expect: { status: 429, body: { error: { code: 'RATE_LIMITED', message: 'too many requests' } } } },
      ],
      difficulty: 1,
      starter: 'export function httpError(status, code, message) {\n  // your code here\n}\n',
      solution: 'export function httpError(status, code, message) {\n  return { status, body: { error: { code, message } } };\n}',
      hints: ['Three arguments nested into the standard shape.'],
      explanation:
        'With this constructor, `toHttpError` collapses to table lookups feeding one builder, and no code anywhere hand-assembles the envelope — the nesting exists in exactly one line of the codebase. When a `details` field joins the envelope someday, one function changes.',
    }),
    codeEx({
      slug: 'get-or-throw-helper',
      title: 'Store helper that throws',
      prompt: code`
        Export \`getOrThrow(store, id, resource)\` — NOT a handler, a store helper: return \`store.get(id)\` when present; otherwise THROW an \`Error\` with \`name = 'NotFoundError'\` and message \`'<resource> <id> not found'\`. Handlers inside the wrapper then write \`const user = getOrThrow(store, req.params.id, 'user')\` and simply proceed.
      `,
      difficulty: 2,
      starter: 'export function getOrThrow(store, id, resource) {\n  // your code here\n}\n',
      solution: code`
        export function getOrThrow(store, id, resource) {
          const value = store.get(id);
          if (value === undefined) {
            const err = new Error(\`\${resource} \${id} not found\`);
            err.name = 'NotFoundError';
            throw err;
          }
          return value;
        }
      `,
      tests: [
        {
          name: 'returns the value when present',
          code: "assert.equal(typeof mod.getOrThrow, 'function', 'export getOrThrow'); const store = new Map([['1', { id: '1', name: 'Ada' }]]); assert.deepStrictEqual(mod.getOrThrow(store, '1', 'user'), { id: '1', name: 'Ada' });",
        },
        {
          name: 'throws a tagged NotFoundError when absent',
          code: "let thrown = null; try { mod.getOrThrow(new Map(), '9', 'todo'); } catch (e) { thrown = e; } assert.ok(thrown instanceof Error); assert.equal(thrown.name, 'NotFoundError'); assert.equal(thrown.message, 'todo 9 not found');",
        },
      ],
      hints: ['Get, check undefined, throw the tagged error, else return.'],
      explanation:
        'The throwing style pays off at the DATA layer: every lookup in every handler becomes one line with no 404 branch, because the branch lives here and the translation lives in the wrapper. `const user = getOrThrow(...); const post = getOrThrow(...)` — two lookups, zero error plumbing, both correctly 404 on miss. This is the pattern ORMs encourage with methods like findOrFail.',
    }),
    codeEx({
      slug: 'wrap-all-handlers',
      title: 'Challenge: wrap a whole handler object',
      prompt: code`
        CRUD factories return OBJECTS of handlers — wrap them all at once. Export \`wrapAll(handlers)\` taking an object whose values are handler functions and returning a NEW object with the same keys where every handler is wrapped in the standard try/catch translation (same table and 500 behavior as withErrorHandling). The original object must not be modified.
      ` + CONV,
      difficulty: 3,
      starter: 'export function wrapAll(handlers) {\n  // your code here\n}\n',
      solution: code`
        export function wrapAll(handlers) {
          const table = {
            ValidationError: { status: 422, code: 'VALIDATION' },
            AuthError: { status: 401, code: 'UNAUTHORIZED' },
            ForbiddenError: { status: 403, code: 'FORBIDDEN' },
            NotFoundError: { status: 404, code: 'NOT_FOUND' },
            ConflictError: { status: 409, code: 'CONFLICT' },
          };
          const wrap = (handler) => (req, res) => {
            try {
              handler(req, res);
            } catch (err) {
              const hit = table[err.name];
              if (!hit) {
                return res.status(500).json({ error: { code: 'INTERNAL', message: 'internal server error' } });
              }
              res.status(hit.status).json({ error: { code: hit.code, message: err.message } });
            }
          };
          const out = {};
          for (const [key, handler] of Object.entries(handlers)) {
            out[key] = wrap(handler);
          }
          return out;
        }
      `,
      tests: [
        {
          name: 'same keys, all functions, new object',
          code: "assert.equal(typeof mod.wrapAll, 'function', 'export wrapAll'); const original = { a(req, res) { res.json(1); }, b(req, res) { res.json(2); } }; const wrapped = mod.wrapAll(original); assert.deepStrictEqual(Object.keys(wrapped).sort(), ['a', 'b']); assert.notEqual(wrapped, original); assert.equal(typeof wrapped.a, 'function'); assert.notEqual(wrapped.a, original.a, 'handlers must be wrapped, not the same function');",
        },
        {
          name: 'clean handlers pass through',
          code: `const wrapped = mod.wrapAll({ ok(req, res) { res.status(200).json({ data: 1 }); } }); ${RES} wrapped.ok({}, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { data: 1 });`,
        },
        {
          name: 'throwing handler gets translated',
          code: `const wrapped = mod.wrapAll({ boom(req, res) { const e = new Error('todo 3 not found'); e.name = 'NotFoundError'; throw e; } }); ${RES} wrapped.boom({}, res); assert.equal(res.statusCode, 404); assert.deepStrictEqual(res.body, { error: { code: 'NOT_FOUND', message: 'todo 3 not found' } });`,
        },
        {
          name: 'unknown error hidden',
          code: `const wrapped = mod.wrapAll({ bug(req, res) { throw new Error('db password is hunter2'); } }); ${RES} wrapped.bug({}, res); assert.equal(res.statusCode, 500); assert.deepStrictEqual(res.body, { error: { code: 'INTERNAL', message: 'internal server error' } });`,
        },
      ],
      hints: [
        'Write (or reuse) a single-handler wrap function, then map it over Object.entries.',
        'Build a fresh output object — do not assign onto the input.',
      ],
      explanation:
        'Transforming every value of an object through a function is a pattern worth owning (lodash calls it mapValues), and here it operationalizes the "everything is mounted wrapped" discipline: `wrapAll(makeUserHandlers(store))` makes it impossible for one route to forget its safety net. The identity test (`wrapped.a !== original.a`) is how you verify wrapping actually happened.',
    }),
    quiz({
      slug: 'quiz-wrapper-placement',
      prompt: 'Using the wrapper approach, which statement about a new `createOrder` handler is true?',
      options: [
        'It must try/catch its own validation errors and send the 422 itself',
        'It can throw domain errors and never import a status code',
        'It must return error objects instead of throwing',
        'It needs its own copy of the error table',
      ],
      answer: 1,
      explanation:
        'That is the contract the wrapper buys you: `createOrder` can `throw validationError(...)` or `throw conflictError(...)` freely, provided it is mounted wrapped. Handlers speak in domain errors, the wrapper speaks HTTP, and the mounting site (`withErrorHandling(createOrder)`) is where they meet. The discipline to maintain is simply that everything is mounted wrapped — which real apps guarantee by wrapping inside their route-registration helper.',
    }),
  ]
);

export default module_('handlers', 'Handlers', [
  handlerBasicsLesson,
  paramsQueryLesson,
  crudLesson,
  errorsLesson,
]);
