import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab for Building APIs (Express Patterns): the whole course reviewed through the
// teaching-method formats (see content/CONTENT_GUIDE.md, "Practice Lab module").
// Snippets follow the course conventions: req is a plain object, res is a recorder with
// status()/json(), middleware is (req, res, next), and stores are injected.

const HTTP = 'http-semantics';
const HOF = 'higher-order-functions';
const js = (src) => '```js\n' + src + '\n```';

// ---------------------------------------------------------------- recall deck
const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about this course: handlers and the fake \`res\`, params and query, CRUD over an injected store, consistent errors, middleware chains, auth, routing, the \`/todos\` pipeline, and running many copies of one app. **Answer in your head (or out loud) before you flip.** Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back soon.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *What are the only two things a middleware may do?*

1. Commit to an answer first, for example "log the request and call the handler".
2. Flip: it either calls \`next()\` to pass control on, or responds through \`res\` and does not call \`next\`. Never both.
3. Your answer missed the short-circuit case, so press **Again**. Seeing the correction right after a wrong guess is one of the strongest ways to learn.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Memorizing the wording of the back. Picture the handler or middleware in a few lines of code instead.
`, [
  flashcard({ slug: 'card-handler-shape', front: 'What is the shape of an Express route handler, and what is its "output"?', back: 'A function `(req, res)`. It answers by calling methods on `res`, such as `res.status(200).json(body)`. Its return value is ignored.', explanation: 'Returning data from a handler sends nothing. In real Express the client waits until it times out.', skills: [HTTP] }),
  flashcard({ slug: 'card-res-chain', front: 'Why does `res.status(201).json(todo)` work as a chain?', back: '`status(code)` records the code and **returns `res`**, so `.json(...)` is called on the same object. `json(body)` records the body.', explanation: 'In this course `res` is a recorder built by the tests: `{ statusCode: 200, body: undefined, status(c) {...}, json(b) {...} }`.' }),
  flashcard({ slug: 'card-default-status', front: 'What status does `res.json(body)` send if you never call `status`?', back: '**200**. That is fine for success and wrong for every error, so error paths must always call `status` first.', explanation: 'The recorder starts with `statusCode: 200`, like Express.', skills: [HTTP] }),
  flashcard({ slug: 'card-204', front: 'How does a handler send 204 No Content in this course?', back: 'Call `res.status(204)` and never call `json`, so `res.body` stays `undefined`.', explanation: 'A 204 response has no body by definition. Attaching JSON breaks the contract.', skills: [HTTP] }),
  flashcard({ slug: 'card-return-early', front: 'Why write `return res.status(400).json(...)` instead of just `res.status(400).json(...)`?', back: 'Without `return`, the handler keeps running and a later `res.status(201).json(...)` overwrites the 400.', explanation: 'Responding does not stop the function. The `return` does.', skills: ['crud-validation'] }),
  flashcard({ slug: 'card-factory', front: 'Why build handlers with a factory such as `makeUserHandlers(store)`?', back: 'The store is **injected**. Tests pass a `Map`, production passes a database, and the handlers close over whichever one they got.', explanation: 'Dependency injection through closures keeps handlers testable and makes them stateless at the process level.', skills: ['closures'] }),
  flashcard({ slug: 'card-params-vs-query', front: 'For `GET /users/42?fields=name` matched against `/users/:id`, what are `req.params` and `req.query`?', back: '`req.params` is `{ id: "42" }` (from the path pattern). `req.query` is `{ fields: "name" }` (from the query string). Both hold **strings**.', explanation: '`req.params.id === 42` is never true. Parse or compare to `"42"`.', skills: ['crud-validation'] }),
  flashcard({ slug: 'card-input-ritual', front: 'What ritual should every params or query value go through?', back: 'Read, parse, validate, default or clamp, and only then use it.', explanation: 'A missing query value is `undefined` and a present one is a string, so skipping any step lets bad input reach your logic.', skills: ['crud-validation'] }),
  flashcard({ slug: 'card-crud-statuses', front: 'What statuses do the five CRUD handlers send?', back: 'create: **201** (or 400 on invalid input). get and update: **200**, or **404** if missing. delete: **204**, or **404** if missing. list: **200**.', explanation: 'Every handler that takes an id needs its 404 branch, even if your tests only use existing ids.', skills: [HTTP] }),
  flashcard({ slug: 'card-next-id', front: 'Why generate ids with "max + 1" instead of `store.size + 1`?', back: 'After creating 1, 2, 3 and deleting 2, the size is 2, so size + 1 mints `"3"`, which collides with the existing 3. Max + 1 always moves forward.', explanation: 'Databases use auto-increment sequences for the same reason.', skills: ['data-transformation'] }),
  flashcard({ slug: 'card-put-vs-patch', front: 'How do a PUT handler and a PATCH handler differ?', back: 'PUT **replaces** the resource with the body (fields not sent are gone). PATCH **merges** the body into the existing resource. Both keep the original `id`.', explanation: 'A PATCH is usually `{ ...existing, ...body, id: existing.id }`. A PUT is `{ ...body, id: existing.id }`.', skills: [HTTP, 'immutability'] }),
  flashcard({ slug: 'card-error-table', front: 'How does the course turn thrown errors into HTTP responses?', back: 'Errors carry a `name` such as `NotFoundError`, and **one table** maps names to a status and code: Validation 400, Auth 401, Forbidden 403, NotFound 404, Conflict 409.', explanation: 'A single mapping keeps every endpoint consistent instead of relying on each handler to choose correctly.', skills: ['error-contracts'] }),
  flashcard({ slug: 'card-generic-500', front: 'What should the response be for an error that is not in the table?', back: '**500** with a generic body such as `{ error: { code: "INTERNAL", message: "internal server error" } }`. Never echo `err.message` or the stack.', explanation: 'An unknown error is a bug, and its message may contain SQL, file paths, or other internals.', skills: ['error-contracts', 'error-handling'] }),
  flashcard({ slug: 'card-wrapper', front: 'What does a catch-all wrapper like `withErrorHandling(handler)` buy you?', back: 'Handlers can just `throw`. The wrapper catches (awaiting async handlers), maps the error through the table, and sends the response, so there is no try/catch in every handler.', explanation: 'The wrapper is a higher-order function: it takes a handler and returns a safer handler.', skills: [HOF, 'error-handling'] }),
  flashcard({ slug: 'card-middleware-choice', front: 'What must a middleware do, and what happens if it does neither?', back: 'Either call `next()` to continue, or respond and not call `next`. If it does neither, the request hangs: no response is ever sent.', explanation: 'Doing both is also a bug: downstream code writes over the response.', skills: [HOF] }),
  flashcard({ slug: 'card-middleware-order', front: 'Why does the order of a middleware array matter?', back: 'The array is the execution order. The logger should run before auth, or rejected requests go unlogged. Auth must run before role guards, which read `req.user`.', explanation: 'A short-circuit stops the chain, so anything after it never runs for that request.', skills: [HOF] }),
  flashcard({ slug: 'card-authn-authz', front: 'What do the two auth stations in a chain do, and what does each send on failure?', back: '**Authenticate** finds who is asking and sets `req.user`; failure is **401**. **Authorize** checks whether `req.user` may do this; failure is **403**.', explanation: 'A known user with the wrong role is a 403. Sending 401 would wrongly suggest that logging in again might help.', skills: ['authorization'] }),
  flashcard({ slug: 'card-ownership', front: 'What does an ownership guard check that a role guard does not?', back: 'Whether **this specific resource** belongs to the caller, such as `todo.ownerId === req.user.id`, usually with an admin override.', explanation: 'Role checks alone let any regular user edit any other user\'s data.', skills: ['authorization'] }),
  flashcard({ slug: 'card-match-result', front: 'What do `{}` and `null` mean as results of `matchRoute(pattern, path)`?', back: '`{}`: matched, with no captured params (as in `/health`). `null`: no match. Test with `!== null`.', explanation: 'Mixing them up would treat static routes as non-matches or vice versa.' }),
  flashcard({ slug: 'card-first-match', front: 'Why must `/users/new` be registered before `/users/:id`?', back: 'The router uses **first match wins**. If `/users/:id` comes first, `new` is captured as an id.', explanation: 'Static routes go before parameterized routes with the same shape.' }),
  flashcard({ slug: 'card-404-vs-405', front: 'When should a router answer 405 instead of 404?', back: 'When some route matches the **path** but none matches the **method**. Send 405 with an `Allow` header listing the methods that do exist.', explanation: '404 means no such resource at all. 405 tells the client the resource exists and how it may be used.', skills: [HTTP] }),
  flashcard({ slug: 'card-pipeline', front: 'In what order does `GET /todos` filter, sort, and paginate, and why?', back: '**Filter, then sort, then paginate.** Filtering shrinks the work, and page 2 only means something if the whole list was sorted first.', explanation: 'Databases do the same: `ORDER BY` runs before `LIMIT`/`OFFSET`.', skills: ['data-transformation', 'pagination'] }),
  flashcard({ slug: 'card-sort-copy', front: 'Why does `sortTodos` copy the array before sorting?', back: '`.sort()` sorts **in place**. Sorting the store array directly reorders the server\'s data for every later request. Use `[...items].sort(...)`.', explanation: 'Handlers should never mutate shared state as a side effect of a read.', skills: ['immutability'] }),
  flashcard({ slug: 'card-stateless', front: 'Why must instances behind a load balancer be stateless?', back: 'Each request may land on a different copy. State kept in one process (counters, sessions, rate-limit counts) is invisible to the others, so it belongs in a **shared store**.', explanation: 'A per-instance rate limiter with three instances lets a client through at three times the limit.', skills: ['scalability'] }),
  flashcard({ slug: 'card-probes', front: 'What is the difference between a liveness probe and a readiness probe?', back: '**Liveness**: is the process running at all? **Readiness**: should it receive traffic right now? During a deploy an instance stops being ready, drains in-flight requests, and then exits.', explanation: 'Splitting the two lets the load balancer stop sending traffic without killing a healthy process.', skills: ['reliability', 'scalability'] }),
]);

// ---------------------------------------------------------------- parsons
const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order. It isolates **program structure**: which check runs first, where a handler returns early, and where \`next()\` belongs. You don't have to recall syntax from scratch.

Some problems include **distractors**: plausible lines that do not belong. In this course they usually encode a classic API mistake, such as responding without \`return\`, minting ids with \`size + 1\`, or forgetting to \`await\` an async handler. Leave them out.

### Worked example

Goal: a handler that answers 404 for an unknown id and 200 otherwise. Scrambled:

\`\`\`js
  res.status(200).json({ data: user });
function getUser(req, res) {
  if (!user) return res.status(404).json({ error: { code: "NOT_FOUND", message: "no such user" } });
}
  const user = users.get(req.params.id);
\`\`\`

Reasoning: the signature comes first and the closing brace last. The lookup must happen before the check that uses \`user\`. The 404 branch must \`return\` and come before the success response, or both would run.

### Common mistakes

- Putting the success response before the guard. The guard has to run first.
- Placing \`next()\` before the line that decorates \`req\`. Downstream code would see the old request.
- Keeping a distractor because it works on the happy path. Test it against the edge case in the prompt.
`, [
  parsonsEx({
    slug: 'parsons-get-square', title: 'Parse a path param', difficulty: 1,
    prompt: 'Arrange the lines into `getSquare(req, res)`. `GET /squares/abc` must get 400; `GET /squares/12` gets `{ result: 144 }`.',
    lines: ['function getSquare(req, res) {', '  const n = Number.parseInt(req.params.n, 10);', '  if (Number.isNaN(n)) {', '    return res.status(400).json({ error: { code: "BAD_REQUEST", message: "n must be a number" } });', '  }', '  res.status(200).json({ result: n * n });', '}'],
    distractors: ['  const n = req.params.n;'],
    hints: ['Params are strings. `Number.isNaN("abc")` is false.'],
    explanation: 'The param is parsed first, so `"abc"` becomes `NaN` and the guard catches it. The 400 branch returns, so only valid numbers reach the success line. The distractor keeps the string, and `Number.isNaN` never flags a string.',
    skills: ['crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-static-handler', title: 'A handler factory', difficulty: 1,
    prompt: 'Arrange the lines into `makeStatic(status, body)`, which returns a handler that always responds with that status and body.',
    lines: ['function makeStatic(status, body) {', '  return (req, res) => {', '    res.status(status).json(body);', '  };', '}'],
    distractors: ['  res.status(status).json(body);'],
    hints: ['The factory runs once at setup; the returned handler runs per request.'],
    explanation: 'The factory returns a new handler that closes over `status` and `body`. The response happens inside the returned function, once per request. The distractor tries to respond inside the factory, where no `res` exists yet.',
    skills: ['closures', HOF],
  }),
  parsonsEx({
    slug: 'parsons-get-by-id', title: 'Get one from an injected store',
    prompt: 'Arrange the lines into `makeGetUser(store)`. The store is a `Map` keyed by **string** ids such as `"1"`.',
    lines: ['function makeGetUser(store) {', '  return (req, res) => {', '    const user = store.get(req.params.id);', '    if (!user) return res.status(404).json({ error: { code: "NOT_FOUND", message: "no such user" } });', '    res.status(200).json({ data: user });', '  };', '}'],
    distractors: ['    const user = store.get(Number(req.params.id));'],
    hints: ['What type are the keys in the Map, and what type is `req.params.id`?'],
    explanation: 'Both the keys and `req.params.id` are strings, so a direct `get` works. The 404 branch returns before the success response. The distractor converts to a number, which never matches a string key, so every lookup would 404.',
    skills: ['closures', HTTP],
  }),
  parsonsEx({
    slug: 'parsons-next-id', title: 'Collision-proof ids', difficulty: 1,
    prompt: 'Arrange the lines into `nextId(store)`. With keys `"1"` and `"3"` it returns `"4"`; with an empty store it returns `"1"`.',
    lines: ['function nextId(store) {', '  let max = 0;', '  for (const key of store.keys()) max = Math.max(max, Number(key));', '  return String(max + 1);', '}'],
    distractors: ['  return String(store.size + 1);'],
    hints: ['After deleting `"2"`, what would `size + 1` produce?'],
    explanation: 'Scanning for the numeric maximum always moves forward, so a deleted id never gets reused by accident. The distractor returns `"3"` for keys `"1"` and `"3"`, overwriting an existing record.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-create', title: 'Create: validate, insert, respond',
    prompt: 'Arrange the lines into `createUser(store, req, res)`. Invalid input gets 400 and must not touch the store. Success responds 201 with the created user.',
    lines: ['function createUser(store, req, res) {', '  const name = req.body?.name;', '  if (typeof name !== "string" || name.trim() === "") {', '    return res.status(400).json({ error: { code: "VALIDATION", message: "name is required" } });', '  }', '  const id = nextId(store);', '  store.set(id, { id, name });', '  res.status(201).json({ data: store.get(id) });', '}'],
    distractors: ['  res.status(201).json({ data: [...store.values()] });'],
    hints: ['Validate first, then insert, then respond.', 'What should the 201 body contain: everything, or the new resource?'],
    explanation: 'Validation runs before any write, so a bad request leaves the store untouched. The id is minted, the record stored, and the response carries only the created resource. The distractor returns the whole store instead.',
    skills: ['crud-validation', HTTP],
  }),
  parsonsEx({
    slug: 'parsons-remove', title: 'Delete: 404 or 204',
    prompt: 'Arrange the lines into `removeUser(store, req, res)`. A missing id gets 404; a successful delete gets 204 with no body.',
    lines: ['function removeUser(store, req, res) {', '  if (!store.has(req.params.id)) {', '    return res.status(404).json({ error: { code: "NOT_FOUND", message: "no such user" } });', '  }', '  store.delete(req.params.id);', '  res.status(204);', '}'],
    distractors: ['  res.status(204).json({ deleted: true });'],
    hints: ['A 204 response never calls `json`.'],
    explanation: 'The existence check returns 404 early. After deleting, the handler calls only `res.status(204)`, leaving the body `undefined`. The distractor attaches a body to a No Content response.',
    skills: [HTTP],
  }),
  parsonsEx({
    slug: 'parsons-status-for', title: 'Error name to status', difficulty: 1,
    prompt: 'Arrange the lines into `statusFor(err)`, which maps `err.name` through the table and falls back to 500 for anything unknown.',
    lines: ['const TABLE = { ValidationError: 400, AuthError: 401, NotFoundError: 404, ConflictError: 409 };', 'function statusFor(err) {', '  const status = TABLE[err.name];', '  if (status === undefined) return 500;', '  return status;', '}'],
    distractors: ['  const status = TABLE[err.message];'],
    hints: ['Which field identifies the kind of error, and which one is free text?'],
    explanation: 'The `name` is the stable kind of error, so it is the lookup key. Unknown names produce `undefined` and fall back to 500. The distractor looks up the human message, which never matches a table key.',
    skills: ['error-contracts'],
  }),
  parsonsEx({
    slug: 'parsons-with-errors', title: 'The catch-all wrapper',
    prompt: 'Arrange the lines into `withErrors(handler)`. It must also catch errors from **async** handlers, then send the mapped response from `toHttpError(err)`.',
    lines: ['function withErrors(handler) {', '  return async (req, res) => {', '    try {', '      await handler(req, res);', '    } catch (err) {', '      const { status, body } = toHttpError(err);', '      res.status(status).json(body);', '    }', '  };', '}'],
    distractors: ['      handler(req, res);'],
    hints: ['A rejected promise only lands in `catch` if you wait for it.'],
    explanation: 'Awaiting the handler turns a rejection into a thrown error inside `try`, so the `catch` block can map it. Without `await` (the distractor), an async handler\'s rejection escapes the wrapper and no response is sent.',
    skills: [HOF, 'error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-logger', title: 'A logging middleware', difficulty: 1,
    prompt: 'Arrange the lines into `makeLogger(lines)`. The middleware records `"METHOD path"` **before** passing control on.',
    lines: ['function makeLogger(lines) {', '  return (req, res, next) => {', '    lines.push(req.method + " " + req.path);', '    next();', '  };', '}'],
    hints: ['The prompt says the line is recorded before control moves on.'],
    explanation: 'The factory injects where log lines go, which keeps the middleware testable. It records the request and then calls `next()` exactly once, so the rest of the chain runs.',
    skills: [HOF, 'closures'],
  }),
  parsonsEx({
    slug: 'parsons-run-chain', title: 'Run a middleware chain',
    prompt: 'Arrange the lines into `runChain(middlewares, handler)`. Stop as soon as a middleware does not call `next`; run the handler only if every middleware passed.',
    lines: ['function runChain(middlewares, handler) {', '  return (req, res) => {', '    for (const mw of middlewares) {', '      let nextCalled = false;', '      mw(req, res, () => { nextCalled = true; });', '      if (!nextCalled) return;', '    }', '    handler(req, res);', '  };', '}'],
    distractors: ['      if (nextCalled) return;'],
    hints: ['The flag must be reset for each middleware.', 'A middleware that did not call `next` has responded.'],
    explanation: 'Each middleware gets a fresh `next` that flips its flag. If the flag stayed false, the middleware responded, so the chain stops. Only after the loop finishes does the handler run. The distractor inverts the check and stops whenever a middleware passes.',
    skills: [HOF, 'closures'],
  }),
  parsonsEx({
    slug: 'parsons-make-auth', title: 'Authentication middleware',
    prompt: 'Arrange the lines into `makeAuth(usersByToken)`. Missing, malformed, or unknown tokens get 401. A known token sets `req.user` and continues.',
    lines: ['function makeAuth(usersByToken) {', '  return (req, res, next) => {', '    const [scheme, token] = (req.headers.authorization ?? "").split(" ");', '    const user = scheme === "Bearer" ? usersByToken[token] : undefined;', '    if (!user) return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "authentication required" } });', '    req.user = user;', '    next();', '  };', '}'],
    distractors: ['    if (!user) return res.status(403).json({ error: { code: "FORBIDDEN", message: "authentication required" } });'],
    hints: ['Decorate `req` before handing control on.', 'Which status means "I do not know who you are"?'],
    explanation: 'The header is split into scheme and token, and only a Bearer token is looked up. Unknown callers get 401. `req.user` is set before `next()`, so later middleware and the handler can read it. The distractor sends 403, which is for known users without permission.',
    skills: ['authorization', 'tokens'],
  }),
  parsonsEx({
    slug: 'parsons-require-role', title: 'Role guard',
    prompt: 'Arrange the lines into `requireRole(...roles)`. It runs after authentication and sends 403 unless `req.user.role` is one of the allowed roles.',
    lines: ['function requireRole(...roles) {', '  return (req, res, next) => {', '    if (!roles.includes(req.user.role)) {', '      return res.status(403).json({ error: { code: "FORBIDDEN", message: "insufficient role" } });', '    }', '    next();', '  };', '}'],
    hints: ['The rejection must return so `next()` is not also called.'],
    explanation: 'Rest parameters collect any number of allowed roles. A caller whose role is not in the list gets 403 and the chain stops. Everyone else reaches `next()`.',
    skills: ['authorization', HOF],
  }),
  parsonsEx({
    slug: 'parsons-match-route', title: 'Match a route pattern',
    prompt: 'Arrange the lines into `matchRoute(pattern, path)`. Return captured params (possibly `{}`) on a match and `null` otherwise. Compare segment counts **before** creating the params object.',
    lines: ['function matchRoute(pattern, path) {', '  const [ps, xs] = [pattern, path].map((s) => s.split("/").filter(Boolean));', '  if (ps.length !== xs.length) return null;', '  const params = {};', '  for (let i = 0; i < ps.length; i++) {', '    if (ps[i].startsWith(":")) params[ps[i].slice(1)] = xs[i];', '    else if (ps[i] !== xs[i]) return null;', '  }', '  return params;', '}'],
    distractors: ['    else if (ps[i] !== xs[i]) continue;'],
    hints: ['A `:name` segment captures; any other segment must match literally.'],
    explanation: 'Both strings are split into non-empty segments, and different counts can never match. Parameter segments capture the path value; literal segments must be equal or the match fails. The distractor would ignore literal mismatches, so `/teams/1` would match `/users/:id`.',
  }),
  parsonsEx({
    slug: 'parsons-list-todos', title: 'The /todos pipeline',
    prompt: 'Arrange the lines into `listTodos(todos, query)`: filter by `done` when given (as a string), sort by priority descending without mutating the input, then return one page.',
    lines: ['function listTodos(todos, query) {', '  let result = todos.filter((t) => query.done === undefined || String(t.done) === query.done);', '  result = [...result].sort((a, b) => b.priority - a.priority);', '  const start = (query.page - 1) * query.perPage;', '  return result.slice(start, start + query.perPage);', '}'],
    distractors: ['  todos.sort((a, b) => b.priority - a.priority);'],
    hints: ['Filter, then sort, then paginate.', 'Which line would reorder the caller\'s array?'],
    explanation: 'Filtering first shrinks the list. Sorting a copy keeps the store untouched, and paginating last makes page 2 mean "items 3 and 4 of the sorted list". The distractor sorts the input array in place, reordering the store for every later request.',
    skills: ['data-transformation', 'pagination'],
  }),
  parsonsEx({
    slug: 'parsons-round-robin', title: 'Round-robin picker',
    prompt: 'Arrange the lines into `makeRoundRobin(instances)`. Each call to the returned function picks the next instance in turn, wrapping around at the end.',
    lines: ['function makeRoundRobin(instances) {', '  let i = 0;', '  return () => {', '    const picked = instances[i % instances.length];', '    i += 1;', '    return picked;', '  };', '}'],
    hints: ['The counter must survive between calls.', 'Pick with the current counter, then advance it.'],
    explanation: 'The counter lives in the factory\'s scope, so the returned picker remembers it between calls. The modulo wraps around, and the counter advances after each pick, so instances are used in turn: A, B, C, A, ...',
    skills: ['closures', 'scalability'],
  }),
]);

// ---------------------------------------------------------------- fill in the blanks
const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished handler, middleware, or router with a few blanks. They sit between reading code and writing it: you focus on the one decision each blank represents, such as which status, which \`req\` field, or where \`next()\` goes.

Type exactly what belongs in each blank. Extra spaces don't matter. Code blanks are case-sensitive. Prose blanks (marked as text) are not.

### Worked example

\`\`\`js
function removeTodo(store, req, res) {
  if (!store.has(req.params.id)) return res.status(404).json({ error: { code: "NOT_FOUND", message: "no such todo" } });
  store.delete(req.params.id);
  res.status(___);
}
\`\`\`

The delete succeeded and there is nothing to send back, so the answer is **204**. Notice there is no \`.json(...)\` after it. That is the course convention for No Content: the body stays \`undefined\`.

### Common mistakes

- Typing a whole line when the blank is one token.
- Confusing \`req.params\` (from the path pattern) with \`req.query\` (from the query string).
- Picking 401 where 403 belongs. Ask whether the server knows who the caller is.
`, [
  fillEx({
    slug: 'fill-res-chain', title: 'Respond with a status and body', difficulty: 1,
    prompt: 'Complete the response for a newly created todo.',
    template: 'res.___(201).___({ data: todo });',
    blanks: [['status'], ['json']],
    hints: ['One method records the code; the other records the body.'],
    explanation: '`status` records the code and returns `res`, so `json` can be chained to record the body.',
    skills: [HTTP],
  }),
  fillEx({
    slug: 'fill-handler-output', title: 'How handlers answer', difficulty: 1, mode: 'text',
    prompt: 'Fill in how an Express handler produces its response.',
    template: 'A handler answers by calling methods on the ___ object. Whatever the handler returns is ___.',
    blanks: [['res', 'response'], ['ignored', 'discarded', 'thrown away', 'unused']],
    hints: ['Express does not look at the return value.'],
    explanation: 'Responding is the output: `res.status(...).json(...)`. A returned object is never sent, so in real Express the client would wait until it times out.',
  }),
  fillEx({
    slug: 'fill-return-early', title: 'Stop after the error', difficulty: 1,
    prompt: 'Complete the handler so an invalid body gets 400 and nothing else.',
    template: 'if (typeof req.body.title !== "string") {\n  ___ res.status(400).json({ error: { code: "VALIDATION", message: "title is required" } });\n}\nres.status(201).json({ data: create(req.body) });',
    blanks: [['return']],
    hints: ['What stops the function from reaching the 201 line?'],
    explanation: 'Responding does not end the function. `return` does, so the 201 line never overwrites the 400.',
    skills: ['crud-validation'],
  }),
  fillEx({
    slug: 'fill-no-content', title: 'Delete with no body', difficulty: 1,
    prompt: 'Complete the successful delete.',
    template: 'store.delete(req.params.id);\nres.status(___);',
    blanks: [['204']],
    hints: ['Success, but intentionally nothing to send.'],
    explanation: '204 No Content means success with no body, so the handler calls `status` and never calls `json`.',
    skills: [HTTP],
  }),
  fillEx({
    slug: 'fill-params-query', title: 'Two input channels', difficulty: 1,
    prompt: 'The request `GET /users/42?fields=name` matched the pattern `/users/:id`. Fill in where each value lives.',
    template: 'const id = req.___.id;         // "42"\nconst fields = req.___.fields; // "name"',
    blanks: [['params'], ['query']],
    hints: ['One comes from the path pattern; the other from after the `?`.'],
    explanation: '`req.params` holds values captured by `:name` segments of the pattern. `req.query` holds the parsed query string. Both are strings.',
    skills: ['crud-validation'],
  }),
  fillEx({
    slug: 'fill-parse-param', title: 'Parse before use',
    prompt: 'Complete the parsing of a numeric path param.',
    template: 'const n = Number.___(req.params.n, ___);\nif (Number.isNaN(n)) return res.status(400).json({ error: { code: "BAD_REQUEST", message: "n must be a number" } });',
    blanks: [['parseInt'], ['10']],
    hints: ['Always pass an explicit radix.'],
    explanation: '`Number.parseInt(value, 10)` turns the string into a base-10 integer. Garbage becomes `NaN`, which the next line rejects with 400.',
    skills: ['crud-validation'],
  }),
  fillEx({
    slug: 'fill-whitelist-sort', title: 'Whitelist a query value',
    prompt: 'Complete the line so only known sort fields are accepted, with `"createdAt"` as the fallback.',
    template: 'const ALLOWED = ["title", "priority", "createdAt"];\nconst sort = ALLOWED.___(req.query.sort) ? req.query.sort : ___;',
    blanks: [['includes'], ['"createdAt"', "'createdAt'"]],
    hints: ['Which array method answers "is this value in the list?"'],
    explanation: '`includes` checks the value against the allow-list. Anything unknown, including a missing value, falls back to the default instead of reaching the sort code.',
    skills: ['crud-validation'],
  }),
  fillEx({
    slug: 'fill-crud-codes', title: 'CRUD status codes', difficulty: 1,
    prompt: 'Fill in the status codes.',
    template: '// POST /users with a valid body\nres.status(___).json({ data: user });\n// GET /users/999, no such user\nres.status(___).json({ error: { code: "NOT_FOUND", message: "no such user" } });',
    blanks: [['201'], ['404']],
    hints: ['Creation has its own success code.'],
    explanation: 'A create that inserted something answers 201 with the new resource. A lookup by an unknown id answers 404.',
    skills: [HTTP],
  }),
  fillEx({
    slug: 'fill-next-id', title: 'Max plus one',
    prompt: 'Complete `nextId` so ids never collide after deletions.',
    template: 'let max = 0;\nfor (const key of store.keys()) max = Math.___(max, Number(key));\nreturn String(max + ___);',
    blanks: [['max'], ['1']],
    hints: ['You want the largest existing id.'],
    explanation: 'Tracking the numeric maximum and adding one always produces an unused id, even after records are deleted. `String` matches the store\'s string keys.',
    skills: ['data-transformation'],
  }),
  fillEx({
    slug: 'fill-patch-merge', title: 'Merge a PATCH',
    prompt: 'Complete the merge so body fields override existing ones but the id can never change.',
    template: 'const updated = { ...existing, ...___, id: ___ };',
    blanks: [['req.body'], ['existing.id']],
    hints: ['Later spreads win. What must come last to protect the id?'],
    explanation: 'Spreading `existing` then `req.body` merges the changes over the old values. Setting `id: existing.id` last means a body like `{ id: "99" }` cannot rename the record.',
    skills: ['immutability', 'crud-validation'],
  }),
  fillEx({
    slug: 'fill-error-table', title: 'The error table', difficulty: 1,
    prompt: 'Fill in the statuses in the error mapping table.',
    template: 'const TABLE = {\n  ValidationError: ___,\n  AuthError: ___,\n  ForbiddenError: 403,\n  NotFoundError: 404,\n  ConflictError: ___,\n};',
    blanks: [['400'], ['401'], ['409']],
    hints: ['Bad input, unknown caller, duplicate.'],
    explanation: 'Validation failures are 400, unauthenticated callers 401, and clashes with existing state such as a duplicate email 409. One table keeps every endpoint consistent.',
    skills: ['error-contracts'],
  }),
  fillEx({
    slug: 'fill-generic-500', title: 'Unexpected errors', mode: 'text',
    prompt: 'Fill in how the wrapper handles an error that is not in the table.',
    template: 'For an unrecognized error, respond with status ___ and a ___ message. Never send the error\'s own message or stack to the client.',
    blanks: [['500'], ['generic', 'fixed', 'bland', 'vague']],
    hints: ['An unknown error is a bug. What might its message contain?'],
    explanation: 'Unknown errors are server bugs, so they are 500s. Their messages may include SQL fragments or file paths, so the client gets a fixed, generic message and the details go to the server logs.',
    skills: ['error-contracts'],
  }),
  fillEx({
    slug: 'fill-wrapper', title: 'Catch async errors',
    prompt: 'Complete the wrapper so rejections from async handlers are caught.',
    template: 'return async (req, res) => {\n  try {\n    ___ handler(req, res);\n  } ___ (err) {\n    const { status, body } = toHttpError(err);\n    res.status(status).json(body);\n  }\n};',
    blanks: [['await'], ['catch']],
    hints: ['A rejected promise reaches `catch` only if you wait for it.'],
    explanation: '`await` turns a rejection into an exception inside the `try`, so the `catch` block can map it to a response.',
    skills: ['error-handling', 'async-control-flow'],
  }),
  fillEx({
    slug: 'fill-require-json', title: 'Enforce JSON bodies',
    prompt: 'Complete the middleware: POST bodies must be JSON, otherwise respond with the "unsupported media type" status.',
    template: 'function requireJson(req, res, next) {\n  const ct = req.headers["content-type"] ?? "";\n  if (req.method === "POST" && !ct.startsWith("application/json")) {\n    return res.status(___).json({ error: { code: "UNSUPPORTED_MEDIA_TYPE", message: "content-type must be application/json" } });\n  }\n  ___();\n}',
    blanks: [['415'], ['next']],
    hints: ['The status for "right endpoint, wrong body format" is in the 41x range.'],
    explanation: '415 Unsupported Media Type says the body format is wrong. Valid requests call `next()` so the chain continues. `startsWith` tolerates a `; charset=utf-8` suffix.',
    skills: [HTTP],
  }),
  fillEx({
    slug: 'fill-auth-text', title: 'The two auth stations', mode: 'text',
    prompt: 'Fill in the auth facts.',
    template: 'Authentication middleware attaches the caller to req.___ and then calls next. A request with no valid token gets status ___, while a known user with the wrong role gets 403.',
    blanks: [['user'], ['401']],
    hints: ['Which status means "I do not know who you are"?'],
    explanation: 'Authentication decorates `req.user` so later stations can read it. A missing or invalid token is 401; a known identity without permission is 403.',
    skills: ['authorization'],
  }),
  fillEx({
    slug: 'fill-chain-order', title: 'Order the chain',
    prompt: 'Complete the chain so every request is logged, including rejected ones, and the role guard can read `req.user`. Available: `logger`, `authenticate`.',
    template: 'const deleteRoute = runChain([___, ___, requireRole("admin")], deleteUser);',
    blanks: [['logger'], ['authenticate']],
    hints: ['A middleware placed after a rejection never runs for that request.'],
    explanation: 'The logger goes first so even requests rejected by auth are recorded. Authentication must run before `requireRole`, which reads `req.user`.',
    skills: [HOF, 'authorization'],
  }),
  fillEx({
    slug: 'fill-match-segment', title: 'Capture a param segment',
    prompt: 'Complete the segment check inside `matchRoute`: a segment like `":id"` captures the path value under the name `"id"`.',
    template: 'if (ps[i].___(":")) params[ps[i].___(1)] = xs[i];\nelse if (ps[i] !== xs[i]) return null;',
    blanks: [['startsWith'], ['slice', 'substring']],
    hints: ['Drop the first character to get the name.'],
    explanation: '`startsWith(":")` identifies a parameter segment, and `slice(1)` removes the colon to get the param name. Literal segments must match exactly.',
  }),
  fillEx({
    slug: 'fill-405', title: 'Path found, method not',
    prompt: 'Complete the router\'s fallback decision.',
    template: 'if (pathMatched && !methodMatched) {\n  res.status(___).json({ error: { code: "METHOD_NOT_ALLOWED", message: "method not allowed" } });\n} else if (!pathMatched) {\n  res.status(___).json({ error: { code: "NOT_FOUND", message: "no such route" } });\n}',
    blanks: [['405'], ['404']],
    hints: ['One case means the resource exists but not with this method.'],
    explanation: '405 Method Not Allowed tells the client the path exists and, with an `Allow` header, which methods it supports. 404 means no route matches the path at all.',
    skills: [HTTP],
  }),
  fillEx({
    slug: 'fill-pipeline-text', title: 'Pipeline order', difficulty: 1, mode: 'text',
    prompt: 'Fill in the order of the `GET /todos` pipeline.',
    template: 'First ___ the todos by the query flags, then ___ the whole list, and only then paginate.',
    blanks: [['filter'], ['sort']],
    hints: ['Page 2 only means something if the full list was ordered first.'],
    explanation: 'Filtering first shrinks the work, and sorting before paginating makes each page a stable slice of the ordered result, just like `ORDER BY` before `LIMIT` in SQL.',
    skills: ['data-transformation', 'pagination'],
  }),
  fillEx({
    slug: 'fill-stateless-text', title: 'Many copies of one app', mode: 'text',
    prompt: 'Fill in the scaling rule.',
    template: 'Behind a load balancer, each instance must be ___: counters, sessions, and rate-limit counts live in a ___ store that every instance can reach.',
    blanks: [['stateless'], ['shared', 'central', 'common']],
    hints: ['Any request may land on any copy.'],
    explanation: 'If state lives inside one process, the other instances cannot see it. A shared store (a database, Redis, or in this course a shared object) gives every instance the same view.',
    skills: ['scalability'],
  }),
]);

// ---------------------------------------------------------------- spot the bug
const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a symptom: a request and the wrong response (or wrong store state) it produces. Read the code, trace the request through it, and click the line that causes the bug. A few snippets have two faulty lines; click both.

API bugs often hide on the happy path. A missing \`return\` only shows up when validation fails. A missing 404 branch only shows up for unknown ids. A per-instance counter only shows up once there are several instances. Tracing the exact request from the symptom is how you find them.

### Worked example

\`\`\`js
function createTodo(req, res) {
  if (typeof req.body.title !== "string") {
    res.status(400).json({ error: { code: "VALIDATION", message: "title is required" } });
  }
  res.status(201).json({ data: { title: req.body.title } });
}
\`\`\`

Symptom: \`POST /todos\` with body \`{}\` gets **201** with \`{ data: {} }\`. Trace it: the title check is true, so line 3 records 400 and its error body. But nothing stops the function, so line 5 runs too and overwrites both. The fix is on line 3: \`return res.status(400)...\`.

### Common mistakes

- Clicking the line where the wrong response is finally written (line 5 above) instead of the line that failed to stop the flow.
- Assuming a guard works because it is there. Check that it actually ends the function.
`, [
  spotEx({
    slug: 'spot-missing-return', title: 'The overwritten 400', difficulty: 1,
    prompt: '`POST /todos` with body `{}` responds 201 with `{ data: {} }` instead of 400. Click the buggy line.',
    code: code`
      function createTodo(req, res) {
        if (typeof req.body.title !== "string") {
          res.status(400).json({ error: { code: "VALIDATION", message: "title is required" } });
        }
        res.status(201).json({ data: { title: req.body.title } });
      }`,
    bugLines: [3],
    hints: ['Does recording a 400 stop the function?'],
    explanation: 'Line 3 records the 400 but does not return, so line 5 runs and overwrites it with 201. Writing `return res.status(400)...` ends the handler on the error path.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-returned-data', title: 'A version endpoint that says nothing', difficulty: 1,
    prompt: 'After calling `getVersion(req, res)`, `res.body` is still `undefined`. In real Express the client waits until it times out. Click the buggy line.',
    code: code`
      function getVersion(req, res) {
        return { version: "1.4.0" };
      }`,
    bugLines: [2],
    hints: ['How does a handler send its answer?'],
    explanation: 'Express ignores a handler\'s return value. Line 2 must respond through `res`: `res.status(200).json({ version: "1.4.0" })`.',
    skills: ['debugging', HTTP],
  }),
  spotEx({
    slug: 'spot-query-string-math', title: 'Next page is 21',
    prompt: '`GET /items?page=2` responds with `{ page: "2", next: "21" }`. Click the line where the wrong value is created.',
    code: code`
      function pageInfo(req, res) {
        const page = req.query.page ?? "1";
        res.status(200).json({ page, next: page + 1 });
      }`,
    bugLines: [2],
    hints: ['What type is every query value?'],
    explanation: 'The symptom shows up on line 3, but line 2 is the cause: the query value stays a string, so `+ 1` concatenates. Parse it with `Number.parseInt(req.query.page ?? "1", 10)` (and validate it) before using it.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-number-key', title: 'Every user is missing',
    prompt: 'The store is `new Map([["1", { id: "1", name: "Ada" }]])`. `GET /users/1` responds 404. Click the buggy line.',
    code: code`
      function makeGetUser(store) {
        return (req, res) => {
          const user = store.get(Number(req.params.id));
          if (!user) return res.status(404).json({ error: { code: "NOT_FOUND", message: "no such user" } });
          res.status(200).json({ data: user });
        };
      }`,
    bugLines: [3],
    hints: ['Does `map.get(1)` find a value stored under `"1"`?'],
    explanation: 'Map keys compare by type and value, so the number `1` never matches the string key `"1"`. The param is already a string, so `store.get(req.params.id)` is correct here.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-size-id', title: 'A new user overwrote an old one',
    prompt: 'The store holds ids `"1"` and `"3"` (user 2 was deleted). Creating a user overwrites user 3. Click the buggy line.',
    code: code`
      function nextId(store) {
        return String(store.size + 1);
      }`,
    bugLines: [2],
    hints: ['What is `store.size` here?'],
    explanation: 'The size is 2, so `size + 1` gives `"3"`, which already exists. Scan the keys for the numeric maximum and add one instead, so ids always move forward.',
    skills: ['debugging', 'data-transformation'],
  }),
  spotEx({
    slug: 'spot-insert-before-validate', title: 'Rejected, but saved anyway',
    prompt: '`POST /users` with body `{}` correctly gets 400, but a user with `name: undefined` appears in the store. Two lines are in the wrong place. Click both.',
    code: code`
      function createUser(store, req, res) {
        const id = nextId(store);
        store.set(id, { id, name: req.body.name });
        if (typeof req.body.name !== "string") {
          return res.status(400).json({ error: { code: "VALIDATION", message: "name is required" } });
        }
        res.status(201).json({ data: store.get(id) });
      }`,
    bugLines: [2, 3],
    hints: ['The order should be validate, insert, respond.'],
    explanation: 'Lines 2 and 3 insert the record before validation runs, so a rejected request still writes to the store. Move them below the validation block so only valid bodies are saved.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-204-body', title: 'No Content, with content', difficulty: 1,
    prompt: '`DELETE /todos/3` responds 204, but `res.body` is `{ deleted: true }`. The tests expect no body. Click the buggy line.',
    code: code`
      function removeTodo(store, req, res) {
        if (!store.has(req.params.id)) return res.status(404).json({ error: { code: "NOT_FOUND", message: "no such todo" } });
        store.delete(req.params.id);
        res.status(204).json({ deleted: true });
      }`,
    bugLines: [4],
    hints: ['What does "No Content" promise?'],
    explanation: 'A 204 response has no body by definition. Line 4 should call only `res.status(204)` and never `json`.',
    skills: ['debugging', HTTP],
  }),
  spotEx({
    slug: 'spot-put-merges', title: 'PUT that keeps old fields',
    prompt: 'User 1 is `{ id: "1", name: "Ada", nickname: "countess" }`. `PUT /users/1` with `{ name: "Ada L" }` should replace the user, but the result still has `nickname`. Click the buggy line.',
    code: code`
      function replaceUser(store, req, res) {
        const existing = store.get(req.params.id);
        if (!existing) return res.status(404).json({ error: { code: "NOT_FOUND", message: "no such user" } });
        const replaced = { ...existing, ...req.body, id: existing.id };
        store.set(existing.id, replaced);
        res.status(200).json({ data: replaced });
      }`,
    bugLines: [4],
    hints: ['That line is a PATCH. What should PUT start from?'],
    explanation: 'Spreading `existing` first merges, which is PATCH behavior. A PUT replaces the whole resource: `{ ...req.body, id: existing.id }`, so fields not sent disappear.',
    skills: ['debugging', HTTP],
  }),
  spotEx({
    slug: 'spot-leaky-500', title: 'SQL in the error response',
    prompt: 'A database failure throws an `Error` whose message contains a SQL fragment. The client receives that SQL in `error.message`. Click the buggy line.',
    code: code`
      function toHttpError(err) {
        if (err.name === "NotFoundError") return { status: 404, body: { error: { code: "NOT_FOUND", message: err.message } } };
        if (err.name === "ValidationError") return { status: 400, body: { error: { code: "VALIDATION", message: err.message } } };
        return { status: 500, body: { error: { code: "INTERNAL", message: err.message } } };
      }`,
    bugLines: [4],
    hints: ['Expected errors explain themselves. Should unexpected ones?'],
    explanation: 'Lines 2 and 3 handle expected errors whose messages are written for clients. Line 4 handles everything else, which is a bug by definition, and must send a generic message such as `"internal server error"` instead of `err.message`.',
    skills: ['debugging', 'error-contracts'],
  }),
  spotEx({
    slug: 'spot-wrapper-await', title: 'Async errors slip past the wrapper',
    prompt: 'An `async` handler throws a `NotFoundError`. Instead of a 404, the process reports an unhandled rejection and `res.body` stays `undefined`. Click the buggy line.',
    code: code`
      function withErrors(handler) {
        return async (req, res) => {
          try {
            handler(req, res);
          } catch (err) {
            const { status, body } = toHttpError(err);
            res.status(status).json(body);
          }
        };
      }`,
    bugLines: [4],
    hints: ['An async function does not throw synchronously; it returns a rejected promise.'],
    explanation: 'Without `await`, line 4 just receives a promise and the `try` block finishes immediately. The later rejection never reaches `catch`. `await handler(req, res)` fixes it.',
    skills: ['debugging', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-chain-flag', title: 'Handlers that never run',
    prompt: 'With a chain of one middleware that always calls `next()`, the handler never runs. With a middleware that rejects, the handler runs anyway. Click the buggy line.',
    code: code`
      function runChain(middlewares, handler) {
        return (req, res) => {
          for (const mw of middlewares) {
            let nextCalled = false;
            mw(req, res, () => { nextCalled = true; });
            if (nextCalled) return;
          }
          handler(req, res);
        };
      }`,
    bugLines: [6],
    hints: ['When should the loop stop: when `next` was called, or when it was not?'],
    explanation: 'Line 6 stops the chain when a middleware passed, which is backwards. It must be `if (!nextCalled) return;`: a middleware that did not call `next` has responded, so nothing after it should run.',
    skills: ['debugging', HOF],
  }),
  spotEx({
    slug: 'spot-chain-order', title: 'Every admin request crashes',
    prompt: 'Every request to the delete route throws `TypeError: Cannot read properties of undefined (reading \'role\')`, even with a valid admin token. Click the buggy line.',
    code: code`
      const authenticate = makeAuth(usersByToken);
      const adminOnly = requireRole("admin");
      const deleteRoute = runChain([adminOnly, authenticate], deleteUser);`,
    bugLines: [3],
    hints: ['Which middleware sets `req.user`, and which one reads it?'],
    explanation: 'The role guard runs first and reads `req.user.role` before authentication has set `req.user`. Swap the order: `[authenticate, adminOnly]`.',
    skills: ['debugging', 'authorization'],
  }),
  spotEx({
    slug: 'spot-unknown-token-403', title: 'Unknown token treated as forbidden',
    prompt: 'A request with `Authorization: Bearer nope` (an unknown token) gets 403, so the client shows "access denied" instead of a login screen. Click the buggy line.',
    code: code`
      function makeAuth(usersByToken) {
        return (req, res, next) => {
          const [scheme, token] = (req.headers.authorization ?? "").split(" ");
          if (scheme !== "Bearer" || !token) return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "authentication required" } });
          const user = usersByToken[token];
          if (!user) return res.status(403).json({ error: { code: "FORBIDDEN", message: "invalid token" } });
          req.user = user;
          next();
        };
      }`,
    bugLines: [6],
    hints: ['Does the server know who sent an unknown token?'],
    explanation: 'An unknown token means the caller is not identified, which is 401 just like a missing token. 403 is for a known user who lacks permission, and that check belongs in a later middleware.',
    skills: ['debugging', 'authorization'],
  }),
  spotEx({
    slug: 'spot-next-before-user', title: 'The handler cannot see the user',
    prompt: 'With a valid token, the handler runs but `req.user` is `undefined` inside it. Two lines are in the wrong order. Click both.',
    code: code`
      function makeAuth(usersByToken) {
        return (req, res, next) => {
          const [scheme, token] = (req.headers.authorization ?? "").split(" ");
          const user = scheme === "Bearer" ? usersByToken[token] : undefined;
          if (!user) return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "authentication required" } });
          next();
          req.user = user;
        };
      }`,
    bugLines: [6, 7],
    hints: ['In this course, `next()` runs the rest of the chain immediately.'],
    explanation: 'Calling `next()` on line 6 runs the downstream middleware and handler right away, before line 7 sets `req.user`. Swap them so the request is decorated before control moves on.',
    skills: ['debugging', 'authorization'],
  }),
  spotEx({
    slug: 'spot-ownership', title: 'Owners locked out of their own todos',
    prompt: 'Ada (`{ id: "u1", role: "user" }`) gets 403 when editing her own todo (`ownerId: "u1"`). Admins should also be allowed. Click the buggy line.',
    code: code`
      function canEdit(user, todo) {
        return todo.ownerId === user.id && user.role === "admin";
      }`,
    bugLines: [2],
    hints: ['Should a user need to be both the owner and an admin?'],
    explanation: 'With `&&`, only an admin who also owns the todo may edit it. The rule is "owner **or** admin", so line 2 needs `||`.',
    skills: ['debugging', 'authorization'],
  }),
  spotEx({
    slug: 'spot-match-length', title: 'A route that matches too much',
    prompt: '`matchRoute("/users/:id", "/users/42/posts")` returns `{ id: "42" }` instead of `null`. Click the buggy line.',
    code: code`
      function matchRoute(pattern, path) {
        const [ps, xs] = [pattern, path].map((s) => s.split("/").filter(Boolean));
        if (ps.length > xs.length) return null;
        const params = {};
        for (let i = 0; i < ps.length; i++) {
          if (ps[i].startsWith(":")) params[ps[i].slice(1)] = xs[i];
          else if (ps[i] !== xs[i]) return null;
        }
        return params;
      }`,
    bugLines: [3],
    hints: ['The path has three segments and the pattern two. Does line 3 reject that?'],
    explanation: 'Line 3 only rejects paths that are shorter than the pattern. A longer path passes, and the loop never looks at the extra segment. Different shapes never match, so it must be `ps.length !== xs.length`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-route-order', title: 'The "new" user',
    prompt: '`GET /users/new` calls `getUser` with `req.params.id === "new"` instead of showing the form. Two lines are in the wrong order. Click both.',
    code: code`
      const routes = [
        { method: "GET", pattern: "/users", handler: listUsers },
        { method: "GET", pattern: "/users/:id", handler: getUser },
        { method: "GET", pattern: "/users/new", handler: newUserForm },
      ];`,
    bugLines: [3, 4],
    hints: ['The router uses first match wins.'],
    explanation: '`/users/:id` matches `/users/new` too, and it comes first, so it wins. Lines 3 and 4 must swap so the static route is checked before the parameterized one.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-sort-mutates', title: 'A read that reorders the store',
    prompt: 'After one `GET /todos?sort=-priority`, every later `GET /todos` without a sort comes back in priority order too. Click the buggy line.',
    code: code`
      function sortTodos(todos, sort) {
        const desc = sort.startsWith("-");
        const field = desc ? sort.slice(1) : sort;
        return todos.sort((a, b) => (desc ? b[field] - a[field] : a[field] - b[field]));
      }`,
    bugLines: [4],
    hints: ['Does `.sort()` return a new array?'],
    explanation: '`.sort()` sorts in place, so line 4 reorders the store array itself. Sort a copy instead: `[...todos].sort(...)`.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-paginate-first', title: 'Page 1 is missing the top priority',
    prompt: '`?sort=-priority&page=1&perPage=2` returns two todos sorted by priority, but the todo with the highest priority overall is not among them. Two lines are in the wrong order. Click both.',
    code: code`
      function listTodos(todos, query) {
        const filtered = todos.filter((t) => matches(t, query));
        const page = filtered.slice((query.page - 1) * query.perPage, query.page * query.perPage);
        return sortTodos(page, query.sort);
      }`,
    bugLines: [3, 4],
    hints: ['Which list gets sorted here: the whole filtered list, or just one page?'],
    explanation: 'The code paginates first and then sorts only the two items on the page, so the page is just "the first two in storage order". Sort the whole filtered list first, then slice the page.',
    skills: ['debugging', 'pagination'],
  }),
  spotEx({
    slug: 'spot-per-instance-limiter', title: 'Triple the rate limit',
    prompt: 'The limit is 100 requests per window per client. With three instances behind a round-robin load balancer, one client gets 300 requests through per window. Click the buggy line.',
    code: code`
      function makeInstance() {
        const limiterState = {};
        return runChain([makeRateLimiter(limiterState, 100)], handler);
      }
      const instances = [makeInstance(), makeInstance(), makeInstance()];`,
    bugLines: [2],
    hints: ['How many separate counters exist?'],
    explanation: 'Line 2 creates a fresh counter object per instance, so each instance allows 100 on its own. Create one shared store outside and pass it to every instance so they all count against the same limit.',
    skills: ['debugging', 'rate-limiting'],
  }),
]);

// ---------------------------------------------------------------- matching
const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas: a CRUD situation and its status, a middleware and its job, a common mistake and its consequence. Express code is full of small pieces that look alike (\`req.params\` and \`req.query\`, 401 and 403, PUT and PATCH handlers). Seeing them side by side forces you to name the difference.

### Worked example

Match each \`req\` field to where it comes from: \`req.params\` → "captured from the route pattern", \`req.query\` → "parsed from the query string", \`req.user\` → "set by the auth middleware".

Start with the one you are surest of. \`req.user\` is the odd one out, because the client does not send it: your own middleware creates it. That leaves the two URL channels. \`:id\` segments belong to the pattern, so \`params\` takes that one, and \`query\` gets the rest.

### Common mistakes

- Guessing early. Place the pairs you are sure of first, then reason about the rest.
- Matching on one keyword. "Rejects the request" fits several middlewares. Look at the status code or the condition.
`, [
  matchEx({
    slug: 'match-req-fields', title: 'Where request data comes from', difficulty: 1,
    prompt: 'Match each `req` field with where its value comes from.',
    pairs: [['`req.params`', 'Captured from the route pattern'], ['`req.query`', 'Parsed from the query string'], ['`req.body`', 'The parsed JSON payload'], ['`req.headers`', 'Metadata with lowercase names'], ['`req.user`', 'Set by the auth middleware']],
    explanation: 'Params and query both come from the URL and are strings. The body is the payload, headers are metadata, and `req.user` is not sent by the client at all: authentication middleware attaches it.',
  }),
  matchEx({
    slug: 'match-res-calls', title: 'What each res call does', difficulty: 1,
    prompt: 'Match each response action with its effect on the recorder.',
    pairs: [['`res.status(201)`', 'Records the code and returns res'], ['`res.json(body)`', 'Records the body'], ['`res.json(body)` with no status call', 'Sends the body with status 200'], ['`res.status(204)` alone', 'Success with no body at all'], ['No res call at all', 'The request hangs']],
    explanation: 'The chain works because `status` returns `res`. The default status is 200, a 204 never calls `json`, and a handler that never responds leaves the client waiting.',
    skills: [HTTP],
  }),
  matchEx({
    slug: 'match-crud-status', title: 'CRUD outcomes', difficulty: 2,
    prompt: 'Match each handler outcome with its status code.',
    pairs: [['Create with a valid body', '201'], ['Create with an invalid body', '400'], ['Get or update an unknown id', '404'], ['Delete an existing record', '204'], ['Update an existing record', '200'], ['Create with an email that is already taken', '409']],
    hints: ['Two outcomes are successes with different codes.'],
    explanation: '201 means something new exists and 204 means success with nothing to send. 400 is bad input, 404 an unknown id, and 409 a clash with existing data.',
    skills: [HTTP],
  }),
  matchEx({
    slug: 'match-route-handler', title: 'Routes to CRUD handlers', difficulty: 1,
    prompt: 'Match each route with the handler from `makeUserHandlers(store)` that serves it.',
    pairs: [['GET /users', 'list'], ['GET /users/:id', 'get'], ['POST /users', 'create'], ['PUT /users/:id', 'replace'], ['PATCH /users/:id', 'update'], ['DELETE /users/:id', 'remove']],
    explanation: 'Collection routes list and create; item routes read, replace, partially update, and delete. The method picks the operation and the path picks the resource.',
    skills: [HTTP],
  }),
  matchEx({
    slug: 'match-error-names', title: 'Error names to responses', difficulty: 2,
    prompt: 'Match each thrown error with the response the wrapper sends.',
    pairs: [['`ValidationError`', '400 VALIDATION'], ['`AuthError`', '401 UNAUTHORIZED'], ['`ForbiddenError`', '403 FORBIDDEN'], ['`NotFoundError`', '404 NOT_FOUND'], ['`ConflictError`', '409 CONFLICT'], ['A `TypeError` from a bug', '500 with a generic message']],
    explanation: 'Named errors map through one table to a status and code. Anything not in the table, such as a `TypeError` from a bug, becomes a 500 that reveals nothing about the internals.',
    skills: ['error-contracts'],
  }),
  matchEx({
    slug: 'match-middleware-jobs', title: 'Middleware and what it does', difficulty: 2,
    prompt: 'Match each middleware with its behavior.',
    pairs: [['logger', 'Records the request, then calls next'], ['authenticate', 'Sets req.user, or responds 401'], ['requireRole("admin")', 'Responds 403 unless the role fits'], ['rate limiter', 'Responds 429 once over quota'], ['requireJson', 'Responds 415 for a non-JSON body']],
    hints: ['Look at which status each one can send.'],
    explanation: 'Each middleware either passes control with `next()` or short-circuits with one specific status. Knowing which status belongs to which station tells you where a rejection came from.',
    skills: [HOF],
  }),
  matchEx({
    slug: 'match-auth-concepts', title: 'Auth concepts', difficulty: 2,
    prompt: 'Match each auth concept with the question it answers.',
    pairs: [['Authentication', 'Who is asking?'], ['Authorization', 'May this caller do this action?'], ['Ownership guard', 'Is this record the caller\'s own?'], ['Token expiry check', 'Is this credential still valid?'], ['Masking a token in logs', 'Can someone reading the logs reuse it?']],
    explanation: 'Authentication identifies the caller, authorization checks permissions, and ownership checks the specific resource. Expiry limits how long a stolen token works, and masking keeps credentials out of logs.',
    skills: ['authorization'],
  }),
  matchEx({
    slug: 'match-match-route', title: 'matchRoute results', difficulty: 2,
    prompt: 'Match each call with what `matchRoute(pattern, path)` returns.',
    pairs: [['`matchRoute("/users/:id", "/users/42")`', '{ id: "42" }'], ['`matchRoute("/health", "/health")`', '{} (matched, nothing captured)'], ['`matchRoute("/users/:id", "/users/42/posts")`', 'null: segment counts differ'], ['`matchRoute("/teams/:id", "/users/1")`', 'null: literal segment mismatch'], ['`matchRoute("/users/:id/posts/:pid", "/users/7/posts/9")`', '{ id: "7", pid: "9" }']],
    hints: ['An empty object still means "matched".'],
    explanation: 'Parameter segments capture, literal segments must be equal, and different segment counts never match. `{}` and `null` mean different things, so test the result with `!== null`.',
  }),
  matchEx({
    slug: 'match-router-outcomes', title: 'What the router does', difficulty: 2,
    prompt: 'Match each situation with the router\'s response.',
    pairs: [['Path and method both match a route', 'Set req.params and call the handler'], ['Path matches, method does not', '405 with an Allow header'], ['No route matches the path', '404'], ['Two routes match the same request', 'The first registered one wins'], ['The matched route has middleware', 'Run the chain, then the handler']],
    explanation: 'The router walks its table in order and dispatches the first full match. It distinguishes "no such path" (404) from "no such method on this path" (405), and route-level middleware runs before the handler.',
    skills: [HTTP],
  }),
  matchEx({
    slug: 'match-mistake-consequence', title: 'Mistakes and their consequences', difficulty: 2,
    prompt: 'Match each mistake with what goes wrong.',
    pairs: [['No return after res.status(400)', 'A later 201 overwrites the error'], ['Middleware never calls next or responds', 'The request hangs'], ['Role guard placed before auth', 'req.user is undefined'], ['Paginating before sorting', 'Pages hold the wrong items'], ['Ids minted with size + 1', 'Collisions after a delete'], ['Echoing err.message on a 500', 'Internals leak to clients']],
    explanation: 'Each of these mistakes works fine on the happy path and fails only in a specific situation. That is why tests need error cases, deletions, and rejected requests, not just successes.',
    skills: ['debugging'],
  }),
  matchEx({
    slug: 'match-pipeline-stages', title: 'The /todos building blocks', difficulty: 1,
    prompt: 'Match each stage of the `/todos` API with its job.',
    pairs: [['filter', 'Drops todos that fail the done and q flags'], ['sort', 'Orders the whole list by a field'], ['paginate', 'Slices one page and computes meta'], ['validate', 'Collects body errors before any write'], ['auth chain', 'Decides who may reach the handler']],
    explanation: 'Pure helpers do the data work (filter, sort, paginate, validate), and middleware decides access. Handlers compose them and do only the HTTP work.',
    skills: ['data-transformation'],
  }),
  matchEx({
    slug: 'match-scaling', title: 'Running many instances', difficulty: 2,
    prompt: 'Match each scaling term with its meaning.',
    pairs: [['Round robin', 'Each instance gets the next request in turn'], ['Least connections', 'Pick the instance with the fewest in-flight requests'], ['Liveness probe', 'Is the process running at all?'], ['Readiness probe', 'Should this instance receive traffic now?'], ['Draining', 'Finish in-flight requests before exiting'], ['Shared store', 'State that every instance can see']],
    explanation: 'Load balancers pick instances (round robin, least connections) and use probes to decide which are eligible. Draining makes deploys safe, and a shared store makes the instances interchangeable.',
    skills: ['scalability'],
  }),
]);

// ---------------------------------------------------------------- worked examples
const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, as long as you stay active.

At each checkpoint, **predict the next step before you reveal it**. Predicting and then checking is far stronger than reading passively.

### Worked example

Here is the habit on a tiny Express problem. Goal: what does the recorder hold after \`res.status(404).json({ error: { code: "NOT_FOUND", message: "no such todo" } })\`?

1. Read the step: "\`status(404)\` sets \`statusCode\` to 404 and returns \`res\`."
2. Checkpoint: *What does \`json(...)\` change?* Commit to an answer: it sets \`res.body\` to the error envelope.
3. Reveal: the next step confirms it, and notes that \`statusCode\` stays 404 because \`json\` does not touch it.

The exercises below work the same way, on handlers, CRUD, errors, middleware, auth, routing, the \`/todos\` pipeline, and scaling.

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you won't learn much from the example.
- Reading the final code first. The steps explain *why* each line exists, and that reasoning is what transfers to new problems.
`, [
  stepsEx({
    slug: 'worked-fake-res', title: 'Tracing the fake res', difficulty: 1,
    prompt: 'Goal: trace what the test recorder holds as handlers call it.\n\n```js\nconst res = {\n  statusCode: 200,\n  body: undefined,\n  status(c) { this.statusCode = c; return this; },\n  json(b) { this.body = b; return this; },\n};\n```',
    steps: [
      { text: 'A create handler calls `res.status(201).json({ data: todo })`. First, `status(201)` runs: it sets `statusCode` to 201.',
        question: 'What does `res.status(201)` return?', options: ['`res` itself', 'The number 201', '`undefined`'], answer: 0 },
      { text: 'It returns `this`, which is `res`, so `.json(...)` is called on the same object and sets `body`. Now a different handler calls only `res.json({ ok: true })`.',
        question: 'What is `res.statusCode` afterwards?', options: ['200', '`undefined`', '201'], answer: 0 },
      { text: 'The recorder starts at 200, like Express, and `json` does not change it. Finally, a delete handler calls only `res.status(204)`.',
        question: 'What is `res.body` afterwards?', options: ['`undefined`', '`{ ok: true }`', '`null`'], answer: 0 },
      { text: 'Nothing called `json`, so `body` keeps its initial `undefined`. That is the course\'s 204 convention.\n\n| handler calls | statusCode | body |\n|---|---|---|\n| `status(201).json(x)` | 201 | x |\n| `json(x)` | 200 | x |\n| `status(204)` | 204 | undefined |\n\nThe tests only inspect these two fields after the handler runs.' },
    ],
    hints: ['`return this` is what makes chaining possible.'],
    explanation: 'The recorder is a tiny object whose methods record values and return `res`. Knowing its defaults (status 200, body undefined) explains the 200 fallback and the 204 convention.',
    skills: [HTTP],
  }),
  stepsEx({
    slug: 'worked-param-ritual', title: 'A param handler, step by step', difficulty: 1,
    prompt: 'Goal: write `getSquare(req, res)` for `GET /squares/:n`, answering `{ result: n * n }` or 400.',
    steps: [
      { text: 'Read the param: `req.params.n`. For `GET /squares/12` it holds `"12"`.',
        question: 'What type is `req.params.n`?', options: ['string', 'number', 'It depends on the URL'], answer: 0 },
      { text: 'Params always arrive as strings. Parse explicitly: `const n = Number.parseInt(req.params.n, 10);`.',
        question: 'For `GET /squares/abc`, what is `n`?', options: ['`NaN`', '`0`', '`"abc"`'], answer: 0 },
      { text: '`parseInt` gives `NaN` for garbage. Validate: if `Number.isNaN(n)`, respond 400 **and return**.',
        question: 'What happens if you forget the `return`?', options: ['The success line runs and overwrites the 400', 'Nothing; responding ends the function, like `return` does'], answer: 0 },
      { text: 'Responding does not stop the function, so the `return` is essential. Final version:\n\n' + js(code`
        function getSquare(req, res) {
          const n = Number.parseInt(req.params.n, 10);
          if (Number.isNaN(n)) {
            return res.status(400).json({ error: { code: "BAD_REQUEST", message: "n must be a number" } });
          }
          res.status(200).json({ result: n * n });
        }`) + '\n\nRead, parse, validate, and only then use.' },
    ],
    hints: ['Treat every URL value as an untrusted string.'],
    explanation: 'Every params and query value is a string from the URL, so a handler parses and validates it before use, and rejects bad input with a 400 that returns early.',
    skills: ['crud-validation'],
  }),
  stepsEx({
    slug: 'worked-paginated-list', title: 'A paginated list endpoint',
    prompt: 'Goal: `GET /items?page=2&perPage=500` over 45 items. Defaults are page 1 and perPage 10, and the maximum perPage is 20.',
    steps: [
      { text: 'Parse both values from `req.query` with `parseInt`. `page` is 2 and `perPage` is 500.',
        question: 'What is `perPage` after applying the maximum?', options: ['20', '500', '10'], answer: 0 },
      { text: 'Clamped to 20. Now compute which items belong on page 2: `start = (page - 1) * perPage`.',
        question: 'What is `start`?', options: ['20', '40', '2'], answer: 0 },
      { text: 'Page 2 is `items.slice(20, 40)`, 20 items. The client also needs to know how many pages exist.',
        question: 'With 45 items and 20 per page, what is `totalPages`?', options: ['3', '2', '2.25'], answer: 0 },
      { text: '`Math.ceil(45 / 20)` is 3; the last page has 5 items.\n\n' + js(code`
        function makeListHandler(items) {
          return (req, res) => {
            let page = Number.parseInt(req.query.page ?? "", 10);
            if (Number.isNaN(page) || page < 1) page = 1;
            let perPage = Number.parseInt(req.query.perPage ?? "", 10);
            if (Number.isNaN(perPage) || perPage < 1) perPage = 10;
            perPage = Math.min(perPage, 20);
            const start = (page - 1) * perPage;
            res.status(200).json({
              data: items.slice(start, start + perPage),
              meta: { page, perPage, total: items.length, totalPages: Math.ceil(items.length / perPage) },
            });
          };
        }`) },
    ],
    hints: ['Default, floor, ceiling, then slice.'],
    explanation: 'Query values are parsed, defaulted, and clamped before use. The slice start skips all earlier pages, and `Math.ceil` counts a partial last page as a page.',
    skills: ['pagination', 'closures'],
  }),
  stepsEx({
    slug: 'worked-create-handler', title: 'Create: validate, insert, respond',
    prompt: 'Goal: write the `create` handler for a `Map` store that currently holds ids `"1"` and `"3"`.',
    steps: [
      { text: 'Validate first. A body of `{}` has no `name`, so the handler responds 400 and returns.',
        question: 'After that 400, how many users are in the store?', options: ['2: nothing was inserted', '3: one with name undefined'], answer: 0 },
      { text: 'Validation runs before any write, so a rejected request leaves the store untouched. Next, a valid body `{ name: "Grace" }` arrives and needs an id.',
        question: 'What should `nextId(store)` return?', options: ['`"4"`', '`"3"`', '`"2"`'], answer: 0 },
      { text: 'Max + 1 gives `"4"`. Size + 1 would give `"3"` and overwrite an existing user. Insert `{ id: "4", name: "Grace" }`.',
        question: 'What does the 201 response body contain?', options: ['`{ data: { id: "4", name: "Grace" } }`', 'Every user in the store', '`{ data: { id: "3", name: "Grace" } }`'], answer: 0 },
      { text: 'The response carries the created resource, including its new id, so the client can link to it.\n\n' + js(code`
        function create(store, req, res) {
          const name = req.body?.name;
          if (typeof name !== "string" || name.trim() === "") {
            return res.status(400).json({ error: { code: "VALIDATION", message: "name is required" } });
          }
          const id = nextId(store);
          const user = { id, name };
          store.set(id, user);
          res.status(201).json({ data: user });
        }`) },
    ],
    hints: ['The order is validate, insert, respond.'],
    explanation: 'Validating before writing keeps bad data out of the store. Max + 1 avoids id collisions after deletes, and the 201 body returns the new resource so the client learns its id.',
    skills: ['crud-validation', HTTP],
  }),
  stepsEx({
    slug: 'worked-put-vs-patch', title: 'PATCH merges, PUT replaces',
    prompt: 'Goal: apply updates to the user `{ id: "1", name: "Ada", email: "ada@x.io" }`.',
    steps: [
      { text: 'A PATCH merges: `{ ...existing, ...req.body, id: existing.id }`. The body is `{ email: "ada@y.io" }`.',
        question: 'What is the result?', options: ['`{ id: "1", name: "Ada", email: "ada@y.io" }`', '`{ id: "1", name: "Ada", email: "ada@x.io" }`'], answer: 0 },
      { text: 'Only the email changed. A PUT replaces instead: `{ ...req.body, id: existing.id }`. The body is `{ name: "Ada L" }`.',
        question: 'What is the result of the PUT?', options: ['`{ name: "Ada L", id: "1" }`', '`{ id: "1", name: "Ada L", email: "ada@x.io" }`'], answer: 0 },
      { text: 'Fields not sent are gone, because PUT sends the full new state. Now a malicious PATCH body arrives: `{ id: "99", name: "Eve" }`.',
        question: 'What id does the merged record have?', options: ['`"1"`', '`"99"`'], answer: 0 },
      { text: 'Because `id: existing.id` comes **last** in the object literal, it overrides the body\'s `id`. Both handlers also need a 404 branch for unknown ids:\n\n' + js(code`
        function update(store, req, res) {
          const existing = store.get(req.params.id);
          if (!existing) return res.status(404).json({ error: { code: "NOT_FOUND", message: "no such user" } });
          const updated = { ...existing, ...req.body, id: existing.id };
          store.set(existing.id, updated);
          res.status(200).json({ data: updated });
        }`) },
    ],
    hints: ['In an object literal, later keys win.'],
    explanation: 'PATCH spreads the existing record first, so unsent fields survive. PUT starts from the body alone. In both, writing `id: existing.id` last stops a body from changing the id.',
    skills: [HTTP, 'immutability'],
  }),
  stepsEx({
    slug: 'worked-error-wrapper', title: 'Handlers that just throw',
    prompt: 'Goal: wrap handlers so thrown errors become consistent responses.',
    steps: [
      { text: 'A handler throws `{ name: "NotFoundError", message: "todo 9 not found" }`. The wrapper catches it and looks up `err.name` in the table.',
        question: 'What does the client receive?', options: ['404 with `{ error: { code: "NOT_FOUND", message: "todo 9 not found" } }`', '500 with a generic message', '404 with `{ error: { code: "NOT_FOUND", message: "resource not found" } }`'], answer: 0 },
      { text: 'Known errors keep their message, because it was written for the client. Next, a handler hits a bug: `TypeError: Cannot read properties of undefined`.',
        question: 'What does the client receive?', options: ['500 with a generic `"internal server error"` message', '500 with `"Cannot read properties of undefined"` as the message', '400'], answer: 0 },
      { text: 'Unknown errors get `{ error: { code: "INTERNAL", message: "internal server error" } }`, and the details go to the logs. Last, the handler is `async` and **rejects** instead of throwing synchronously.',
        question: 'What must the wrapper do to catch it?', options: ['`await` the handler inside `try`', 'Nothing different; `try` already catches rejections', 'Call the handler twice'], answer: 0 },
      { text: 'An async handler returns a promise, and its rejection only reaches `catch` if the wrapper awaits it:\n\n' + js(code`
        function withErrors(handler) {
          return async (req, res) => {
            try {
              await handler(req, res);
            } catch (err) {
              const { status, body } = toHttpError(err);
              res.status(status).json(body);
            }
          };
        }`) + '\n\nNow every handler can just `throw`, and every error response has the same shape.' },
    ],
    hints: ['Expected errors explain themselves; unexpected errors say nothing.'],
    explanation: 'The wrapper centralizes error handling: it awaits the handler, maps known error names to their status and code, and turns anything else into a generic 500. Handlers stay short, and responses stay consistent.',
    skills: ['error-handling', 'error-contracts'],
  }),
  stepsEx({
    slug: 'worked-run-chain', title: 'Tracing a middleware chain',
    prompt: 'Goal: trace `runChain([logger, authenticate], getProfile)` for a request with **no** Authorization header.',
    steps: [
      { text: '`logger` runs first. It pushes `"GET /profile"` to the log and calls `next()`, so its flag flips to true.',
        question: 'What runs next?', options: ['`authenticate`', '`getProfile`', 'Nothing; the chain has ended'], answer: 0 },
      { text: '`authenticate` finds no token, responds 401, and does **not** call `next`. Its flag stays false.',
        question: 'Does `getProfile` run?', options: ['No', 'Yes'], answer: 0 },
      { text: 'The chain stops as soon as a flag stays false, so the handler never runs and the 401 stands. The log does contain the request, because the logger ran first.',
        question: 'If the order were `[authenticate, logger]`, would this rejected request be logged?', options: ['No', 'Yes'], answer: 0 },
      { text: 'With auth first, the chain stops before the logger, so rejected requests leave no trace. That is why loggers go at the front.\n\n| order | 401 sent | logged | handler ran |\n|---|---|---|---|\n| logger, authenticate | yes | yes | no |\n| authenticate, logger | yes | no | no |' },
    ],
    hints: ['A middleware that responds without calling `next` ends the chain.'],
    explanation: 'Each middleware either passes control or ends the chain. Array order is execution order, so placement decides what runs for rejected requests.',
    skills: [HOF],
  }),
  stepsEx({
    slug: 'worked-auth-chain', title: 'Three requests, two auth stations',
    prompt: 'Goal: trace `runChain([authenticate, requireRole("admin")], deleteUser)` with `usersByToken = { t1: { id: "u1", role: "admin" }, t2: { id: "u2", role: "viewer" } }`.',
    steps: [
      { text: 'Request A sends `Authorization: Bearer nope`. `authenticate` splits the header and looks up `"nope"`.',
        question: 'What does request A get?', options: ['401', '403', '404'], answer: 0 },
      { text: 'An unknown token means the caller is unidentified: 401, and the chain stops. Request B sends `Bearer t2`.',
        question: 'What does request B get?', options: ['403 from requireRole', '401 from authenticate', '200 from the handler'], answer: 0 },
      { text: '`authenticate` sets `req.user` to the viewer and calls `next()`. The role guard sees `"viewer"`, which is not allowed, and responds 403. Request C sends `Bearer t1`.',
        question: 'What happens to request C?', options: ['`deleteUser` runs', '403 from requireRole', '401 from authenticate'], answer: 0 },
      { text: 'The admin passes both stations and reaches the handler, which can read `req.user`.\n\n| request | authenticate | requireRole | result |\n|---|---|---|---|\n| A: unknown token | 401 | not run | 401 |\n| B: viewer | next | 403 | 403 |\n| C: admin | next | next | handler runs |' },
    ],
    hints: ['401 is "who are you?", 403 is "not you".'],
    explanation: 'Authentication decides identity and sets `req.user`; authorization decides permission using that user. Each station short-circuits with its own status, so the response tells you which check failed.',
    skills: ['authorization'],
  }),
  stepsEx({
    slug: 'worked-match-route', title: 'Matching a pattern by hand',
    prompt: 'Goal: trace `matchRoute("/users/:id/posts/:pid", "/users/7/posts/9")`, then a few near misses.',
    steps: [
      { text: 'Split both on `/` and drop empty strings: `["users", ":id", "posts", ":pid"]` and `["users", "7", "posts", "9"]`. Both have 4 segments.',
        question: 'What happens at segment 0 (`"users"` vs `"users"`)?', options: ['Literal match; continue', 'Capture `params.users = "users"`', 'Return null'], answer: 0 },
      { text: 'Literal segments must be equal, and they are. Segment 1 is `":id"`, which starts with a colon.',
        question: 'What does segment 1 do?', options: ['Captures `params.id = "7"`', 'Compares `":id"` to `"7"` and fails'], answer: 0 },
      { text: 'Parameter segments capture instead of comparing. After all four segments the result is `{ id: "7", pid: "9" }`.',
        question: 'What does `matchRoute("/users/:id", "/users/7/posts")` return?', options: ['`null`', '`{ id: "7" }`', '`{}`'], answer: 0 },
      { text: 'Two segments against three: different shapes never match, so `null`. One last contrast: `matchRoute("/health", "/health")` returns `{}`, which means **matched with no captures**, not "no match". That is why routers test `match !== null`.' },
    ],
    hints: ['A segment starting with `:` captures; any other segment must match exactly.'],
    explanation: 'Matching compares segment counts first, then walks the segments: literals must match, parameters capture. The return value distinguishes `{}` (matched) from `null` (not matched).',
  }),
  stepsEx({
    slug: 'worked-router-decision', title: '404 or 405?',
    prompt: 'Goal: decide the router\'s response for requests against this table:\n\n```js\nconst routes = [\n  { method: "GET", pattern: "/todos" },\n  { method: "POST", pattern: "/todos" },\n  { method: "GET", pattern: "/todos/:id" },\n  { method: "DELETE", pattern: "/todos/:id" },\n];\n```',
    steps: [
      { text: 'Request `GET /todos/5`. The router walks the table in order. Row 3 matches both method and path.',
        question: 'What does the router do?', options: ['Call row 3\'s handler with `id: "5"`', 'Respond 405', 'Call the handler for row 1, `GET /todos`'], answer: 0 },
      { text: 'First full match wins and receives the captured params. Request `PUT /todos/5`: rows 3 and 4 match the path, but neither has PUT.',
        question: 'What does the router respond?', options: ['405', '404', '400'], answer: 0 },
      { text: 'The path exists but the method does not, so 405. The `Allow` header lists the methods that do exist for that path.',
        question: 'What should `Allow` contain?', options: ['`GET, DELETE`', '`GET, POST, DELETE`', '`PUT`'], answer: 0 },
      { text: 'Only rows whose pattern matches `/todos/5` count, so `Allow: GET, DELETE`. Finally, `GET /projects` matches no pattern at all: **404**.\n\nThe decision in order: full match → handler; path-only match → 405 plus `Allow`; nothing → 404.' },
    ],
    hints: ['Separate "does any pattern match the path?" from "does any of those have this method?".'],
    explanation: 'A router distinguishes three outcomes: a full match dispatches, a path match with the wrong method is 405 with an `Allow` header built from the matching rows, and no path match is 404.',
    skills: [HTTP],
  }),
  stepsEx({
    slug: 'worked-todos-pipeline', title: 'Running the /todos pipeline',
    prompt: 'Goal: answer `GET /todos?done=false&sort=-priority&page=2&perPage=2` over:\n\n```js\n[\n  { id: 1, title: "Ship v1", done: false, priority: 5 },\n  { id: 2, title: "Write docs", done: true, priority: 2 },\n  { id: 3, title: "Ship hotfix", done: false, priority: 3 },\n  { id: 4, title: "Plan sprint", done: false, priority: 4 },\n  { id: 5, title: "Fix login", done: false, priority: 1 },\n]\n```',
    steps: [
      { text: 'Filter first: keep todos whose `done` matches `"false"` (the query value is a string, so compare `String(t.done)`).',
        question: 'How many todos remain?', options: ['4', '5', '1'], answer: 0 },
      { text: 'Ids 1, 3, 4, and 5 remain. Next, sort a **copy** by priority, descending, because of the `-` prefix.',
        question: 'Which id comes first after sorting?', options: ['1', '4', '3'], answer: 0 },
      { text: 'The sorted order is 1 (priority 5), 4 (4), 3 (3), 5 (1). Now paginate: page 2 with 2 per page is `slice(2, 4)`.',
        question: 'Which ids are on page 2?', options: ['3 and 5', '4 and 5', '1 and 4'], answer: 0 },
      { text: 'Page 2 holds ids 3 and 5, with `meta: { page: 2, perPage: 2, total: 4, totalPages: 2 }`. Compare the wrong order: paginating the filtered list first gives ids 4 and 5, and sorting those still leaves 3 out of the page, even though its priority is higher than 5\'s. Filter, sort, then paginate.' },
    ],
    hints: ['Filter, then sort the whole list, then slice.'],
    explanation: 'Filtering shrinks the list, sorting the whole filtered list makes positions meaningful, and paginating last takes a stable slice. Paginating before sorting returns a page that does not match the requested order.',
    skills: ['data-transformation', 'pagination'],
  }),
  stepsEx({
    slug: 'worked-shared-limiter', title: 'A rate limit across three instances',
    prompt: 'Goal: enforce a limit of 2 requests per client per window across three instances behind a round-robin load balancer. One client sends 6 requests in one window.',
    steps: [
      { text: 'Version 1: each instance builds its limiter with its own `state = {}`. Round robin sends requests 1 and 4 to A, 2 and 5 to B, 3 and 6 to C.',
        question: 'How many of the 6 requests get through?', options: ['6', '2', '3'], answer: 0 },
      { text: 'Each instance counts only 2 requests, so none of them goes over the limit: all 6 pass, three times the intended limit. Version 2: all three instances share one store object.',
        question: 'How many get through now?', options: ['2', '6', '3'], answer: 0 },
      { text: 'The shared count goes 1, 2, 3, ..., and every request after the second gets 429. Counts must also reset, so the key includes a window number: `client + ":" + Math.floor(now / windowMs)`.',
        question: 'With `windowMs` 60000, do requests at `now` 59000 and 61000 share a key?', options: ['No: windows 0 and 1', 'Yes: both are within a minute of each other'], answer: 0 },
      { text: '`Math.floor(59000 / 60000)` is 0 and `Math.floor(61000 / 60000)` is 1, so the second request starts a fresh count.\n\n' + js(code`
        function makeWindowLimiter(store, { limit, windowMs, now }) {
          return (req, res, next) => {
            const client = req.headers["x-client-id"] ?? "anonymous";
            const key = client + ":" + Math.floor(now() / windowMs);
            store[key] = (store[key] ?? 0) + 1;
            if (store[key] > limit) {
              return res.status(429).json({ error: { code: "RATE_LIMITED", message: "too many requests" } });
            }
            next();
          };
        }`) + '\n\nPass the same `store` to every instance, and the limit holds no matter which instance a request lands on.' },
    ],
    hints: ['Count how many requests each separate counter sees.'],
    explanation: 'State kept per instance multiplies limits by the number of instances. Moving the counter into a shared store, keyed by client and time window, makes the limit global and lets it reset each window.',
    skills: ['rate-limiting', 'scalability'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
