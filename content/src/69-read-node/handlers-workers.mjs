import { lesson, module_, quiz, matchEx, stepsEx, code } from '../_lib.mjs';
import { spotFix, fixEx, checkedQuiz, traceViz, annotateViz, fence, has, t } from '../_reading.mjs';

const C = 'read-node';
const M = 'handlers-workers';
const ref = (lessonId, slug) => `${C}/${M}/${lessonId}/${slug}`;

// A small Express-like framework (a simulation: no sockets). Every exercise in the lesson runs on it.
const APP = code`
  function createApp() {
    const stack = [];
    const app = {
      use(path, fn) {
        if (typeof path === 'function') [path, fn] = ['/', path];
        stack.push({ path, fn });
        return app;
      },
      async handle(req) {
        const res = {
          status: 0, body: undefined, sent: false,
          send(status, body) {
            if (this.sent) throw new Error('response already sent');
            Object.assign(this, { sent: true, status, body });
          },
        };
        let i = 0;
        async function next(err) {
          const layer = stack[i++];
          if (!layer) return res.sent || res.send(err ? 500 : 404, { error: err ? err.message : 'not found' });
          if (!req.path.startsWith(layer.path)) return next(err);
          const handlesErrors = layer.fn.length === 4;
          try {
            if (err && handlesErrors) await layer.fn(err, req, res, next);
            else if (!err && !handlesErrors) await layer.fn(req, res, next);
            else await next(err);
          } catch (e) {
            await next(e);
          }
        }
        await next();
        return res;
      },
    };
    return app;
  }
`;

const ROUTES = `${APP}

const app = createApp();
app.use(async (req, res, next) => {
  console.log('-> ' + req.path);
  await next();
  console.log('<- ' + res.status);
});
app.use('/admin', (req, res, next) => {
  if (!req.user) return res.send(401, { error: 'login required' });
  next();
});
app.use('/admin/stats', (req, res) => {
  if (req.user.role !== 'admin') throw new Error('forbidden');
  res.send(200, { users: 42 });
});
app.use((err, req, res, next) => {
  res.send(err.message === 'forbidden' ? 403 : 500, { error: err.message });
});

for (const req of [{ path: '/admin/stats', user: { role: 'admin' } }, { path: '/admin/stats', user: { role: 'member' } }, { path: '/admin/stats' }]) {
  const res = await app.handle(req);
  console.log(res.status, JSON.stringify(res.body));
}`;

const middlewareMd = `
## Middleware is a chain of functions that decide whether to continue

Express-style servers run each request through a **stack** of functions. Each one may:

- **answer** (\`res.send(...)\`) and stop the chain,
- **continue** (\`next()\`) to the next matching layer,
- **fail** (\`throw\`, or \`next(err)\`), which skips ordinary middleware until an **error handler** (a function with **four** parameters) is found.

To read a server, read the stack **in registration order** and follow one request through it. The code below is a ~40-line simulation of Express's core loop, so every behavior is visible.

${annotateViz({
  title: 'mini-express.js',
  code: APP,
  regions: [
    { lines: [4, 8], kind: 'io', label: 'use()', note: 'Registration order is execution order. A path prefix is optional.' },
    { lines: [10, 16], kind: 'state', label: 'The response', note: '`send` refuses a second response, just like "headers already sent".' },
    { lines: [18, 30], kind: 'flow', label: 'next()', note: 'Finds the next layer whose path matches; with no layers left, sends a 404 (or 500 if there was an error).' },
    { lines: [22, 26], kind: 'flow', label: 'Normal vs error layers', note: 'Decided by `fn.length === 4`. With an error, only error handlers run.' },
    { lines: [27, 29], kind: 'risk', label: 'Throws become next(err)', note: 'Works for async handlers **because** of the `await` on lines 24–25.' },
  ],
})}

${await traceViz({
  title: 'Three requests through logger → auth → route → error handler',
  caption: 'Each step pauses inside `next()`, just after `stack[i++]`, so `i` is already the index of the *following* layer.',
  code: ROUTES,
  probes: { 20: ['req.path', 'i', 'err?.message'] },
  notes: { 20: ['Request 1 starts at layer 0, the logger.', 'Layer 1: /admin auth. The user is present.', 'Layer 2: the stats route, which answers 200.', 'Request 2: logger.', 'Auth passes.', 'The route throws "forbidden"…', '…so `next(err)` skips to the error handler (4 parameters).', 'Request 3: logger.', 'No user: auth answers 401 and does **not** call `next`.'] },
  maxSteps: 40,
})}

Notice the logger's second line: \`await next()\` returns only after **everything downstream** has finished, so the logger sees the final status. That is the "onion" shape: code before \`next()\` runs on the way in, and code after it runs on the way out.

### Common mistakes

- Sending a response and then calling \`next()\` anyway (a missing \`return\`), so a later layer sends a second response.
- Registering a route **before** the middleware that should protect it.
- Not awaiting an async call in a handler: its rejection escapes the framework's \`try/catch\`, and the request hangs or crashes.
- Error handlers with three parameters: by arity, they count as ordinary middleware.
`;

const middleware = lesson('middleware', 'Middleware Chains & Error Flow', middlewareMd, [
  await spotFix({
    slug: 'spot-missing-return', title: '"response already sent"', skills: ['code-reading', 'debugging', 'http-semantics'],
    prompt: 'Anonymous requests to `/orders` should get a clean 401. Instead, the server logs `response already sent`, and the error handler can\'t replace the response. With no user, the result is a 401, but an error appears. Click the line that causes it.',
    code: `${APP}

const app = createApp();
app.use('/orders', (req, res, next) => {
  if (!req.user) res.send(401, { error: 'login required' });
  next();
});
app.use('/orders', (req, res) => {
  res.send(200, { orders: [], for: req.user?.name });
});
app.use((err, req, res, next) => {
  console.log('error handler:', err.message);
});`,
    fixed: `${APP}

const app = createApp();
app.use('/orders', (req, res, next) => {
  if (!req.user) return res.send(401, { error: 'login required' });
  next();
});
app.use('/orders', (req, res) => {
  res.send(200, { orders: [], for: req.user?.name });
});
app.use((err, req, res, next) => {
  console.log('error handler:', err.message);
});`,
    check: { driver: `const res = await app.handle({ path: '/orders' });\nconsole.log(res.status, JSON.stringify(res.body));`, buggy: 'error handler: response already sent\n401 {"error":"login required"}', fixed: '401 {"error":"login required"}' },
    hints: ['After the 401 is sent, does the auth middleware stop?'],
    explanation: 'Without `return`, the auth middleware sends 401 **and then** calls `next()`. The route then tries to send a 200, `send` throws "response already sent", and the error is routed to the error handler. In real Express this is the `ERR_HTTP_HEADERS_SENT` error ("Cannot set headers after they are sent to the client") in the logs; the process keeps running. Pattern: whenever a middleware answers, it must also stop (`return res.send(...)`).',
  }),
  await spotFix({
    slug: 'spot-route-before-auth', title: 'The export is public', skills: ['code-reading', 'debugging', 'authorization'],
    prompt: 'A security scan found that `/admin/export` returns data **without** logging in, while `/admin/users` is correctly protected. Click the line that must move.',
    code: `${APP}

const app = createApp();
app.use('/admin/export', (req, res) => res.send(200, 'id,email\\n1,a@x.io'));
app.use('/admin', (req, res, next) => {
  if (!req.user?.admin) return res.send(403, { error: 'admins only' });
  next();
});
app.use('/admin/users', (req, res) => res.send(200, [{ id: 1 }]));`,
    fixed: `${APP}

const app = createApp();
app.use('/admin', (req, res, next) => {
  if (!req.user?.admin) return res.send(403, { error: 'admins only' });
  next();
});
app.use('/admin/export', (req, res) => res.send(200, 'id,email\\n1,a@x.io'));
app.use('/admin/users', (req, res) => res.send(200, [{ id: 1 }]));`,
    check: { driver: `for (const path of ['/admin/export', '/admin/users']) console.log(path, (await app.handle({ path })).status);`, buggy: '/admin/export 200\n/admin/users 403', fixed: '/admin/export 403\n/admin/users 403' },
    hints: ['Layers run in registration order. Which layer handles `/admin/export` first?'],
    explanation: 'The export route is registered before the `/admin` guard, so it answers first and the guard never runs for that path. Middleware order **is** the security model in Express-style apps. Reading tip: for each sensitive route, scan upward for the guards that run before it.',
  }),
  await spotFix({
    slug: 'spot-unawaited-load', title: 'Profiles come back empty', skills: ['code-reading', 'debugging', 'async-control-flow'],
    prompt: '`GET /users/7` returns `200 {}`: no name and no email, and nothing in the logs. The user exists. Click the line that causes it.',
    code: `${APP}

const db = { users: new Map([['7', { name: 'Ada', email: 'ada@x.io', password: 'x' }]]) };
const loadUser = async (id) => db.users.get(id) ?? null;

const app = createApp();
app.use('/users/', async (req, res) => {
  const id = req.path.split('/')[2];
  const user = loadUser(id);
  if (!user) return res.send(404, { error: 'no such user' });
  res.send(200, { name: user.name, email: user.email });
});`,
    fixed: `${APP}

const db = { users: new Map([['7', { name: 'Ada', email: 'ada@x.io', password: 'x' }]]) };
const loadUser = async (id) => db.users.get(id) ?? null;

const app = createApp();
app.use('/users/', async (req, res) => {
  const id = req.path.split('/')[2];
  const user = await loadUser(id);
  if (!user) return res.send(404, { error: 'no such user' });
  res.send(200, { name: user.name, email: user.email });
});`,
    check: { driver: `for (const path of ['/users/7', '/users/9']) { const r = await app.handle({ path }); console.log(r.status, JSON.stringify(r.body)); }`, buggy: '200 {}\n200 {}', fixed: '200 {"name":"Ada","email":"ada@x.io"}\n404 {"error":"no such user"}' },
    hints: ['What is the type of `user`? Is a Promise ever falsy?'],
    explanation: '`loadUser` is async, so without `await`, `user` is a **Promise**. A Promise is truthy, so the 404 check never fires (even for missing users), and `user.name` is `undefined`, which `JSON.stringify` drops: `{}`. One missing `await` breaks both the success and the failure path, silently.',
  }),
  await checkedQuiz({
    slug: 'quiz-onion-order', title: 'The onion: in and out', difficulty: 2, skills: ['code-reading', 'higher-order-functions'],
    prompt: 'Using the lesson\'s mini framework (`createApp` from the code map), what does this print for one request?\n\n' + fence(code`
      const app = createApp();
      app.use(async (req, res, next) => { console.log('A in'); await next(); console.log('A out'); });
      app.use(async (req, res, next) => { console.log('B in'); await next(); console.log('B out'); });
      app.use((req, res) => { console.log('handler'); res.send(200, 'ok'); });
      app.use((req, res) => { console.log('never?'); });
      await app.handle({ path: '/' });
    `),
    run: { title: 'nested next() calls', code: APP + '\n\n' + code`
      const app = createApp();
      app.use(async (req, res, next) => { console.log('A in'); await next(); console.log('A out'); });
      app.use(async (req, res, next) => { console.log('B in'); await next(); console.log('B out'); });
      app.use((req, res) => { console.log('handler'); res.send(200, 'ok'); });
      app.use((req, res) => { console.log('never?'); });
      await app.handle({ path: '/' });
    `, probes: { 20: ['i'] } },
    options: ['A in / B in / handler / B out / A out', 'A in / A out / B in / B out / handler', 'A in / B in / handler / never? / B out / A out', 'A in / B in / handler / A out / B out'],
    answer: 'A in / B in / handler / B out / A out',
    hints: ['`await next()` returns only after everything downstream has finished.', 'The handler does not call `next`, so the chain stops there.'],
    explanation: 'Each `await next()` runs the rest of the chain and then returns, so the code after it runs in **reverse** order on the way out. The handler answers without calling `next`, so the last layer never runs. This is how timing, logging and transaction middleware wrap a request.',
  }),
  fixEx({
    slug: 'fix-framework-async-errors', title: 'Fix the framework: async errors hang requests', difficulty: 3, skills: ['code-reading', 'debugging', 'error-handling', 'async-control-flow'],
    prompt: 'Here is an older version of the mini framework. Async route errors never reach the error handler: the request resolves with **no response** (`status: 0`), and the rejection goes unhandled. Read `next()`, find why, and fix it. Keep the module\'s export (`createApp`) and its behavior:\n\n- sync **and** async throws in any layer go to the next error handler (4 params), which may respond or call `next(err)`;\n- with an error and no error handler left, respond `500 { error: message }`; with no error and nothing left, `404 { error: "not found" }` (only if nothing was sent yet);\n- `next(err)` skips ordinary layers, and without an error, error handlers are skipped;\n- path prefixes still filter layers.',
    buggy: 'export ' + APP.replace('if (err && handlesErrors) await layer.fn(err, req, res, next);', 'if (err && handlesErrors) layer.fn(err, req, res, next);').replace('else if (!err && !handlesErrors) await layer.fn(req, res, next);', 'else if (!err && !handlesErrors) layer.fn(req, res, next);'),
    fixed: 'export ' + APP,
    // The buggy starter leaks unhandled rejections; keep them from crashing the test runner.
    tests: [
      t('async throw reaches the error handler', `process.on('unhandledRejection', () => {});\n` + has('createApp') + `
        const app = mod.createApp();
        app.use(async (req, res) => { await null; throw new Error('db down'); });
        app.use((err, req, res, next) => res.send(503, { error: err.message }));
        const r = await app.handle({ path: '/' });
        assert.equal(r.status, 503); assert.deepStrictEqual(r.body, { error: 'db down' });`),
      t('sync throw still works', `
        const app = mod.createApp();
        app.use(() => { throw new Error('bad'); });
        app.use((err, req, res, next) => res.send(400, { error: err.message }));
        assert.equal((await app.handle({ path: '/' })).status, 400);`),
      t('no error handler → 500', `
        const app = mod.createApp();
        app.use(async () => { await null; throw new Error('boom'); });
        const r = await app.handle({ path: '/' }); assert.equal(r.status, 500); assert.deepStrictEqual(r.body, { error: 'boom' });`),
      t('async middleware chain waits for downstream', `
        const app = mod.createApp(); const log = [];
        app.use(async (req, res, next) => { log.push('in'); await next(); log.push('out:' + res.status); });
        app.use(async (req, res) => { await new Promise((r) => setTimeout(r, 5)); res.send(201, 'ok'); });
        await app.handle({ path: '/' }); assert.deepStrictEqual(log, ['in', 'out:201']);`),
      t('error handler can pass the error on; prefixes filter', `
        const app = mod.createApp(); const seen = [];
        app.use('/api', async () => { throw new Error('x'); });
        app.use((req, res) => res.send(200, 'skipped'));
        app.use((err, req, res, next) => { seen.push('first'); next(err); });
        app.use('/other', (err, req, res, next) => { seen.push('wrong prefix'); });
        app.use((err, req, res, next) => { seen.push('second'); res.send(418, 'teapot'); });
        const r = await app.handle({ path: '/api/x' }); assert.equal(r.status, 418); assert.deepStrictEqual(seen, ['first', 'second']);
        assert.equal((await mod.createApp().handle({ path: '/' })).status, 404);`),
    ],
    hints: ['A `try/catch` only catches a rejected promise if the code inside it **awaits** that promise.', 'Look at the two lines that call `layer.fn`. What do they do with the returned value?'],
    explanation: 'Without `await`, `layer.fn(...)` returns a promise that the `try` block never waits for, so an async throw becomes an unhandled rejection, `next()` resolves immediately, and the request ends with no response. Awaiting the layer makes rejections flow into `catch` → `next(e)` → the error handler, and also lets "onion" middleware wait for downstream work. Express 4 has exactly this limitation for async handlers; Express 5 awaits them.',
  }),
  quiz({
    slug: 'quiz-error-handler-arity', title: 'Why didn\'t my error handler run?', difficulty: 2, skills: ['code-reading', 'error-handling'],
    reviewOf: ref('middleware', 'fix-framework-async-errors'),
    prompt: 'A teammate registers this as the last layer, but errors still produce the default 500 and the log line never appears:\n\n' + fence(`app.use((err, req, res) => {\n  log.error(err);\n  res.send(500, { error: 'Something went wrong' });\n});`) + '\n\nWhy?',
    options: ['It has 3 parameters, so the framework treats it as ordinary middleware and skips it while there is an error', 'Error handlers must be registered first', 'It needs to be an async function', '`res.send` cannot be used inside an error handler'],
    answer: 0,
    hints: ['How does the framework (and Express) tell an error handler apart from ordinary middleware?'],
    explanation: 'Express (and the mini framework, on line 22) identifies error handlers **by arity**: `fn.length === 4`. With three parameters, this is ordinary middleware, which is skipped while an error is propagating. Add the unused `next` parameter. It looks pointless, and it is essential.',
  }),
  matchEx({
    slug: 'match-middleware-bugs', title: 'Middleware symptoms', skills: ['code-reading', 'http-semantics'],
    prompt: 'Match each symptom to the most likely cause in the middleware code.',
    pairs: [
      ['ERR_HTTP_HEADERS_SENT in the logs', 'Missing return after sending'],
      ['A route is reachable without login', 'Registered before the auth guard'],
      ['Requests hang on async errors', 'Handler promise not awaited'],
      ['Custom error page never shows', 'Error handler has 3 parameters'],
      ['Timing middleware reports 0 ms', 'Measures before awaiting next()'],
    ],
    explanation: 'Each one is visible by reading the stack in order and asking, for each layer: does it stop, continue, or fail, and does the framework see that?',
  }),
]);

// ---------------------------------------------------------------- lab: job worker
const WORKER = code`
  import { EventEmitter } from 'node:events';

  function createWorker({ handler, concurrency = 2, maxAttempts = 3, sleep }) {
    const events = new EventEmitter();
    const queue = [];
    let active = 0;

    function add(job) {
      queue.push({ ...job, attempts: 0 });
      pump();
    }

    function pump() {
      while (active < concurrency && queue.length) {
        const job = queue.shift();
        active++;
        run(job).finally(() => {
          active--;
          pump();
          if (active === 0 && queue.length === 0) events.emit('idle');
        });
      }
    }

    async function run(job) {
      job.attempts++;
      try {
        const result = await handler(job);
        events.emit('done', job.id, result);
      } catch (err) {
        if (job.attempts < maxAttempts && !err.permanent) {
          await sleep(100 * job.attempts);
          queue.push(job);
          events.emit('retry', job.id, job.attempts);
        } else {
          events.emit('failed', job.id, err.message);
        }
      }
    }

    return { add, on: (name, fn) => events.on(name, fn), stats: () => ({ active, queued: queue.length }) };
  }
`;
const workerVariant = (from, to) => {
  if (!WORKER.includes(from)) throw new Error('worker variant: missing ' + from);
  return WORKER.replace(from, to);
};
const DEMO = `${WORKER}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let flaky = 0;
const handler = async (job) => {
  await sleep(job.ms);
  if (job.id === 'b' && ++flaky === 1) throw new Error('timeout');
  return job.id.toUpperCase();
};
const w = createWorker({ handler, concurrency: 2, sleep });
w.on('done', (id, r) => console.log('done', id, r));
w.on('retry', (id, n) => console.log('retry', id, 'after attempt', n));
w.on('idle', () => console.log('idle'));
for (const job of [{ id: 'a', ms: 300 }, { id: 'b', ms: 100 }, { id: 'c', ms: 50 }]) w.add(job);`;

const labMd = `
## Bug hunt: a background job worker

Workers combine everything in this course: an emitter for results, a queue, a concurrency limit, async jobs, and retries with backoff. Map it first, then trace one run with a flaky job.

${annotateViz({
  title: 'worker.js',
  code: WORKER,
  regions: [
    { lines: [4, 6], kind: 'state', label: 'State', note: 'Results go out as events; jobs wait in `queue`; `active` counts running jobs.' },
    { lines: [13, 23], kind: 'flow', label: 'pump()', note: 'Start jobs while there is capacity. Each finished job frees a slot and pumps again.' },
    { lines: [20, 20], kind: 'io', label: 'idle', note: 'Emitted only when nothing is running **and** nothing is waiting.' },
    { lines: [25, 39], kind: 'flow', label: 'run(job)', note: 'One attempt: done, or retry with linear backoff, or give up.' },
    { lines: [31, 34], kind: 'risk', label: 'Retry path', note: 'The job goes to the **back** of the queue after a backoff that still occupies a slot.' },
  ],
})}

${await traceViz({
  title: 'Three jobs, two slots, one flaky job',
  code: DEMO,
  probes: { 15: ['queue.map((j) => j.id)', 'active'], 26: ['job.id', 'job.attempts'], 32: ['job.id', 'job.attempts'] },
  notes: {
    15: ['`a` takes the first slot.', '`b` takes the second slot. The next job will have to wait.', 'After `b` failed and slept, its slot frees up: `c` starts.', '`c` is done; the retried `b` is next.'],
    26: ['First attempt of `a` (300 ms).', 'First attempt of `b` (100 ms).', '`c` (50 ms).', 'Second attempt of `b`.'],
    32: '`b` failed at t=100. It sleeps 100 ms while **still holding its slot**, then goes to the back of the queue.',
  },
  maxSteps: 40,
})}

Two things a quick read misses. The backoff sleep happens inside \`run\`, so a retrying job **keeps its concurrency slot** while sleeping. And a retried job goes to the **back** of the queue, so retries never block fresh work.
`;

const lab = lesson('worker-hunt', 'Bug Hunt: A Job Queue Worker', labMd, [
  await spotFix({
    slug: 'spot-concurrency-off-by-one', title: 'Three jobs run at once', skills: ['code-reading', 'debugging', 'background-jobs'],
    prompt: 'The worker is configured with `concurrency: 2` to protect a rate-limited API, but the API sees **3** simultaneous calls. Click the line that causes it.',
    code: workerVariant('while (active < concurrency && queue.length)', 'while (active <= concurrency && queue.length)'),
    fixed: WORKER,
    check: { driver: `let now = 0, peak = 0;\nconst w = createWorker({ concurrency: 2, sleep: async () => {}, handler: async () => { now++; peak = Math.max(peak, now); await new Promise((r) => setTimeout(r, 10)); now--; } });\nfor (const id of ['a', 'b', 'c', 'd']) w.add({ id });\nawait new Promise((r) => setTimeout(r, 50));\nconsole.log('peak', peak);`, buggy: 'peak 3', fixed: 'peak 2' },
    hints: ['With `active` at 2 and concurrency 2, should the loop start another job?'],
    explanation: '`active <= concurrency` lets the loop start a job when `active === concurrency`, so one extra job runs: off by one. "Start while running < limit" is the rule. Off-by-one comparisons around limits (pagination, retries, rate limits) deserve a deliberate check with the exact boundary value.',
  }),
  await spotFix({
    slug: 'spot-attempt-count', title: 'Four attempts instead of three', skills: ['code-reading', 'debugging', 'reliability'],
    prompt: 'A job that always fails should be attempted `maxAttempts` (3) times and then reported as failed. The handler is called **4** times, and `failed` fires after attempt 4. Click the line that causes it.',
    code: workerVariant('if (job.attempts < maxAttempts && !err.permanent)', 'if (job.attempts <= maxAttempts && !err.permanent)'),
    fixed: WORKER,
    check: { driver: `let calls = 0;\nconst w = createWorker({ sleep: async () => {}, handler: async () => { calls++; throw new Error('nope'); } });\nw.on('failed', (id, msg) => console.log('failed', id, msg, 'after', calls, 'calls'));\nw.add({ id: 'x' });\nawait new Promise((r) => setTimeout(r, 20));`, buggy: 'failed x nope after 4 calls', fixed: 'failed x nope after 3 calls' },
    hints: ['`attempts` is incremented **before** the handler runs. After the third failure, what is `job.attempts`?'],
    explanation: '`run` increments `attempts` first, so after the 3rd failure `attempts` is 3, and `3 <= 3` schedules a 4th attempt. With `<`, the 3rd failure is final. When you read retry code, trace the exact boundary: "after the Nth failure, what is the counter, and what does the comparison say?".',
  }),
  await spotFix({
    slug: 'spot-lifo-queue', title: 'Newest jobs jump the line', skills: ['code-reading', 'debugging', 'background-jobs'],
    prompt: 'Support reports that emails are sent in the **wrong order**: with one worker slot, jobs added as `a, b, c, d` finish as `a, d, c, b`. Click the line that causes it.',
    code: workerVariant('const job = queue.shift();', 'const job = queue.pop();'),
    fixed: WORKER,
    check: { driver: `const order = [];\nconst w = createWorker({ concurrency: 1, sleep: async () => {}, handler: async (job) => { await null; order.push(job.id); } });\nfor (const id of ['a', 'b', 'c', 'd']) w.add({ id });\nawait new Promise((r) => setTimeout(r, 20));\nconsole.log(order.join(', '));`, buggy: 'a, d, c, b', fixed: 'a, b, c, d' },
    hints: ['`push` adds to the end. Which end of the array does the worker take from?'],
    explanation: '`push` + `pop` is a stack (last in, first out), so the newest waiting job runs next. `a` ran immediately because the slot was free when it was added. A queue needs `push` + `shift`. One word decides FIFO vs LIFO, which is why reading queue code means checking both ends.',
  }),
  stepsEx({
    slug: 'walk-worker-permanent', title: 'What happens to a permanent failure?', skills: ['code-reading', 'background-jobs', 'error-handling'],
    prompt: 'A handler throws `Object.assign(new Error("invalid email"), { permanent: true })` on its first attempt. Follow it through the original worker.',
    steps: [
      { text: '`run` increments `attempts` to 1 and awaits the handler, which throws, so we land in `catch`.',
        question: 'Does the retry branch run?', options: ['No: `!err.permanent` is false', 'Yes: attempts 1 < 3', 'Only after a backoff', 'It depends on concurrency'], answer: 0 },
      { text: 'The condition needs **both** `attempts < maxAttempts` and `!err.permanent`. A permanent error fails the second part, so we go to `else`.',
        question: 'Which event is emitted, and how long did the job hold its slot after the failure?', options: ['`failed`, with no backoff wait', '`retry`, after 100 ms', '`failed`, after 100 ms', '`done`, with the error'], answer: 0 },
      { text: '`failed` fires immediately, and `run` resolves. Then the `.finally` in `pump` frees the slot, pumps the next job, and emits `idle` if everything is finished. Good design: validation errors should not burn retries or slot time.' },
    ],
    explanation: 'Following one error type through every branch is how you verify a worker\'s retry policy. Permanent vs transient is the most important distinction in any retry loop.',
  }),
]);

export default module_(M, 'Request Handlers & Workers', [middleware, lab]);
