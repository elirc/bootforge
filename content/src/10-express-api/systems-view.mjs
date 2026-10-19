import { lesson, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';

// Systems view lesson (wave 5): Express handlers and middleware running as many
// instances behind a load balancer. Instances, balancers and shared stores are
// plain-JS simulations; req/res use the course's usual recorder convention.

const SD = 'system-design';

const RES =
  'const res = { statusCode: 200, body: undefined, status(c){ this.statusCode = c; return this; }, json(b){ this.body = b; return this; } };';
const MK =
  'const mk = () => ({ statusCode: 200, body: undefined, status(c){ this.statusCode = c; return this; }, json(b){ this.body = b; return this; } });';

const CONV =
  '\n\n*(Simulation convention: `req` is a plain object; `res` is the usual recorder: `statusCode` default 200, `body` default undefined, chainable `status(code)` / `json(body)`. A middleware is `(req, res, next)`. "Instances" are separate handler objects created by the same factory; a "shared store" is a plain object passed to all of them, standing in for Redis or a database.)*';

export default lesson(
  'systems-view',
  'Systems view: Express APIs at scale',
  `
## One app, many copies

When one server is not enough, you do not make it bigger forever. You run **several identical copies** (instances) of the same Express app and put a **load balancer** in front. Each request may land on a different instance:

    client -> load balancer -> instance A | instance B | instance C -> shared database / cache

That only works if the instances are **stateless**: anything that must survive between requests lives in a shared store, not in a variable inside one process. This course already set you up for it. In *CRUD Handlers* you wrote \`makeUserHandlers(store)\` with the store **injected**, and in *Auth Middleware* \`makeAuth(usersByToken)\` received its token map from outside. Swap that plain object for Redis or a database table and every instance sees the same data.

Now look again at two exercises from *The Middleware Chain*:

- \`makeRateLimiter(state, limit)\` counted requests per \`x-client-id\` in a \`state\` object. If each instance creates its own \`state = {}\`, a client spread over three instances gets **three times** the limit. Pass all instances the same shared store and the limit holds again. Add a time window so counts reset.
- \`makeRequestId(state)\` gave each request \`state.last + 1\`. With three instances, three different requests all get id 1. At scale, request ids come from the edge (an \`x-request-id\` header set by the gateway) or from a random or unique generator, so logs from every instance can be joined.

Load balancers also need to know which instances can take traffic. They poll **health endpoints**: a *liveness* probe ("the process is running") and a *readiness* probe ("send me traffic"). During a deploy an instance stops being ready, finishes its in-flight requests (**draining**), and only then exits.

Everything in this lesson is a **simulation**: instances are handler objects, the "network" is a function call and shared stores are plain objects. The control flow is the same as in production.

### Worked example: a limiter that works across instances

\`\`\`js
function makeWindowLimiter(store, { limit, windowMs, now }) {
  return (req, res, next) => {
    const client = req.headers['x-client-id'] ?? 'anonymous';
    const window = Math.floor(now() / windowMs);       // 1
    const key = client + ':' + window;                  // 2
    store[key] = (store[key] ?? 0) + 1;                 // 3
    if (store[key] > limit) {
      return res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'too many requests' } });
    }
    next();
  };
}
const shared = {};
const instanceA = makeWindowLimiter(shared, { limit: 100, windowMs: 60000, now: clock });
const instanceB = makeWindowLimiter(shared, { limit: 100, windowMs: 60000, now: clock });
\`\`\`

Line 1 turns the time into a window number: every request in the same minute shares it. Line 2 builds a key per client per window, so a new minute starts a fresh count without any cleanup code. Line 3 is the familiar \`?? 0\` counting idiom. Because \`instanceA\` and \`instanceB\` receive the **same** \`shared\` object, they enforce one combined limit. The clock is injected (\`now\`) so tests can move time.

### Common mistakes

- Keeping sessions, counters or caches in module-level variables. It works on your laptop and breaks with two instances.
- Making the health check do heavy work (a full table scan). The load balancer calls it every few seconds on every instance.
- Using one endpoint for liveness and readiness. A dependency outage then makes the orchestrator restart healthy processes in a loop.
- Retrying a failed POST on another instance without an idempotency key, creating duplicates.
`,
  [
    quiz({
      slug: 'quiz-in-memory-limiter',
      prompt:
        'Your API runs 3 instances behind a round-robin load balancer. Each instance uses `makeRateLimiter({}, 100)` with its own empty state object. Roughly how many requests per window can one client get through?',
      options: ['100', 'About 300, because each instance counts only the requests it sees', '33', 'Unlimited'],
      answer: 1,
      skills: [SD, 'rate-limiting'],
      hints: ['Round robin spreads one client\'s requests over all instances.'],
      explanation:
        'Each instance sees about a third of the client\'s traffic and allows 100 of it, so the client gets about 300 through. Scaling out silently multiplied the limit. The fix is the one this course already hinted at: inject the store, and give every instance the same shared one (Redis in production).',
    }),
    quiz({
      slug: 'quiz-sticky-sessions',
      prompt:
        'Logged-in sessions are kept in a `Map` inside each Express process. After scaling to 4 instances, users get randomly logged out. What is the most robust fix?',
      options: [
        'Sticky sessions on the load balancer, so a user always hits the same instance',
        'Move sessions to a shared store (or use self-contained signed tokens) so any instance can authenticate any request',
        'Go back to 1 instance',
        'Ask users to log in again more often',
      ],
      answer: 1,
      skills: [SD, 'scalability'],
      hints: ['What happens to sticky users when their instance is redeployed?'],
      explanation:
        'Sticky sessions hide the problem until an instance restarts or is removed, and then all of its users are logged out. They also unbalance load. Putting session data in a shared store makes instances interchangeable, which is what lets you add, remove and redeploy them freely. It is the injected-store pattern from `makeAuth(usersByToken)` with a real store.',
    }),
    quiz({
      slug: 'quiz-liveness-readiness',
      prompt: 'The database is down for 2 minutes. What should the liveness (`/livez`) and readiness (`/readyz`) probes report?',
      options: [
        'Both fail, so the orchestrator restarts every instance',
        'Liveness passes (the process is fine); readiness fails, so the load balancer stops sending traffic until the database is back',
        'Both pass; health checks should never depend on anything',
        'Liveness fails, readiness passes',
      ],
      answer: 1,
      skills: [SD, 'reliability'],
      hints: ['Would restarting the Express process fix a database outage?'],
      explanation:
        'Liveness answers "should this process be restarted?" A restart cannot fix the database, so liveness should stay green. Readiness answers "should this instance get traffic?", and with no database the answer is no. Mixing them causes restart storms during dependency outages.',
    }),
    quiz({
      slug: 'quiz-graceful-drain',
      prompt: 'An instance receives a shutdown signal during a deploy. What is the right order?',
      options: [
        'Exit immediately; the load balancer will retry',
        'Start failing readiness, stop accepting new requests, let in-flight requests finish (with a time limit), then exit',
        'Finish in-flight requests while still reporting ready',
        'Close the database connection first, then finish requests',
      ],
      answer: 1,
      skills: [SD, 'reliability'],
      hints: ['First stop new traffic arriving, then finish what is already running.'],
      explanation:
        'Failing readiness first tells the load balancer to stop routing new requests here. In-flight requests then finish normally instead of being cut off, and a deadline stops one slow request from blocking the deploy. Closing the database first would make every in-flight request fail.',
    }),
    outputEx({
      slug: 'output-per-instance-counts',
      code: code`
        const instances = [{ id: 'a', counts: {} }, { id: 'b', counts: {} }, { id: 'c', counts: {} }];
        const limit = 2;
        let allowed = 0;
        for (let i = 0; i < 6; i++) {
          const inst = instances[i % 3];
          inst.counts.ada = (inst.counts.ada ?? 0) + 1;
          if (inst.counts.ada <= limit) allowed++;
        }
        console.log('allowed ' + allowed + ' of 6 with limit ' + limit);
        console.log(instances.map((x) => x.id + '=' + x.counts.ada).join(' '));
      `,
      skills: [SD, 'rate-limiting'],
      hints: ['Each instance sees requests 0,3 / 1,4 / 2,5.'],
      explanation:
        'Round robin gives each instance two of Ada\'s six requests, and each instance\'s private counter never goes above 2, so all 6 are allowed despite a limit of 2. This is the per-instance state bug in miniature.',
    }),
    outputEx({
      slug: 'output-window-keys',
      code: code`
        const windowMs = 60000;
        const times = [0, 59999, 60000, 125000];
        console.log(times.map((t) => 'ada:' + Math.floor(t / windowMs)).join(' '));
      `,
      skills: [SD, 'rate-limiting'],
      hints: ['Divide by 60000 and round down.'],
      explanation:
        'The first two times fall in window 0, 60000 starts window 1, and 125000 is in window 2. A key per client per window means counts reset by themselves: a new window is simply a new key. The trade-off of fixed windows is that a client can send a burst at the end of one window and another at the start of the next.',
    }),
    outputEx({
      slug: 'output-request-id-chain',
      code: code`
        const logs = [];
        function service(name, req, downstream) {
          logs.push(name + ' ' + req.headers['x-request-id'] + ' ' + req.path);
          if (downstream) downstream({ path: req.path, headers: { 'x-request-id': req.headers['x-request-id'] } });
        }
        const inventory = (req) => service('inventory', req);
        const orders = (req) => service('orders', req, inventory);
        const gateway = (req) => service('gateway', { ...req, headers: { ...req.headers, 'x-request-id': 'req-7' } }, orders);
        gateway({ path: '/orders/9', headers: {} });
        console.log(logs.join('\\n'));
      `,
      skills: [SD, 'observability'],
      hints: ['The gateway sets the id once; each service passes the same header on.'],
      explanation:
        'All three log lines carry `req-7`, so searching the logs for that id shows the full path of one request across services and instances. A per-instance counter like `makeRequestId(state)` could not do this, because two instances would hand out the same numbers.',
    }),
    codeEx({
      slug: 'make-round-robin',
      title: 'Round-robin picker',
      prompt: `A load balancer spreads requests evenly. Export \`makeRoundRobin(instances)\` returning a function \`pick()\` that returns \`instances[0]\`, \`instances[1]\`, ... and wraps back to the start. Each picker keeps its own position in a closure. An empty array makes \`pick()\` return \`null\`.${CONV}`,
      starter: 'export function makeRoundRobin(instances) {\n  // your code here\n}\n',
      solution: code`
        export function makeRoundRobin(instances) {
          let next = 0;
          return function pick() {
            if (instances.length === 0) return null;
            const chosen = instances[next % instances.length];
            next += 1;
            return chosen;
          };
        }
      `,
      tests: [
        {
          name: 'cycles through instances',
          code: `assert.equal(typeof mod.makeRoundRobin, 'function', 'export makeRoundRobin'); const pick = mod.makeRoundRobin(['a', 'b', 'c']); assert.deepStrictEqual([pick(), pick(), pick(), pick(), pick()], ['a', 'b', 'c', 'a', 'b']);`,
        },
        {
          name: 'pickers are independent',
          code: `const p1 = mod.makeRoundRobin(['x', 'y']); const p2 = mod.makeRoundRobin(['x', 'y']); p1(); assert.equal(p2(), 'x'); assert.equal(p1(), 'y');`,
        },
        { name: 'empty list returns null', code: `assert.equal(mod.makeRoundRobin([])(), null);` },
      ],
      skills: [SD, 'scalability'],
      hints: ['Keep a counter in the closure.', 'Use `counter % instances.length` as the index.'],
      explanation:
        'Round robin is the simplest balancing strategy and works well when requests cost about the same. The closure keeps the position private to one picker, the same factory pattern as `makeStaticHandler` and `makeRateLimiter` earlier in the course.',
    }),
    fnEx({
      slug: 'least-connections',
      title: 'Least connections',
      prompt:
        'When some requests are slow, round robin piles work on busy instances. Export `leastConnections(instances)` where each instance is `{ id, active }` (`active` = requests in flight). Return the `id` with the fewest active requests; on a tie, the first one in the array. Empty array → `null`.',
      fn: 'leastConnections',
      cases: [
        { args: [[{ id: 'a', active: 4 }, { id: 'b', active: 1 }, { id: 'c', active: 2 }]], expect: 'b' },
        { args: [[{ id: 'a', active: 2 }, { id: 'b', active: 2 }]], expect: 'a' },
        { args: [[{ id: 'a', active: 3 }, { id: 'b', active: 5 }, { id: 'c', active: 0 }]], expect: 'c' },
        { args: [[]], expect: null },
      ],
      starter: 'export function leastConnections(instances) {\n  // your code here\n}\n',
      solution: code`
        export function leastConnections(instances) {
          let best = null;
          for (const inst of instances) {
            if (best === null || inst.active < best.active) best = inst;
          }
          return best === null ? null : best.id;
        }
      `,
      skills: [SD, 'scalability'],
      hints: ['Track the best instance seen so far.', 'Use strict `<` so the first one wins a tie.'],
      explanation:
        'Least connections adapts to uneven request costs: an instance stuck on slow reports gets fewer new requests. The strict comparison gives a stable tie-break, which makes the choice deterministic and testable.',
    }),
    codeEx({
      slug: 'shared-store-counter',
      title: 'Stateless handler, shared store',
      prompt: `Export \`makeViewHandler(store)\`. The handler reads \`req.params.slug\`, increments \`store[slug]\` (starting from 0), and responds \`200\` with \`{ slug, views }\`. Keep NO counts inside the handler or its closure: the test creates two "instances" from the same store and alternates between them, and the count must continue across both.${CONV}`,
      starter: 'export function makeViewHandler(store) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeViewHandler(store) {
          return (req, res) => {
            const slug = req.params.slug;
            store[slug] = (store[slug] ?? 0) + 1;
            res.status(200).json({ slug, views: store[slug] });
          };
        }
      `,
      tests: [
        {
          name: 'counts continue across instances',
          code: `assert.equal(typeof mod.makeViewHandler, 'function', 'export makeViewHandler'); ${MK} const store = {}; const a = mod.makeViewHandler(store); const b = mod.makeViewHandler(store); const req = { params: { slug: 'intro' } }; const r1 = mk(); a(req, r1); const r2 = mk(); b(req, r2); const r3 = mk(); a(req, r3); assert.deepStrictEqual(r1.body, { slug: 'intro', views: 1 }); assert.deepStrictEqual(r2.body, { slug: 'intro', views: 2 }); assert.deepStrictEqual(r3.body, { slug: 'intro', views: 3 }); assert.equal(r3.statusCode, 200);`,
        },
        {
          name: 'slugs are counted separately and stored in the store',
          code: `${MK} const store = { old: 5 }; const h = mod.makeViewHandler(store); const r = mk(); h({ params: { slug: 'old' } }, r); h({ params: { slug: 'new' } }, mk()); assert.deepStrictEqual(r.body, { slug: 'old', views: 6 }); assert.deepStrictEqual(store, { old: 6, new: 1 });`,
        },
      ],
      skills: [SD, 'scalability'],
      hints: ['All state goes through `store`, nothing else.', '`store[slug] = (store[slug] ?? 0) + 1`.'],
      explanation:
        'Because the handler keeps nothing between calls, any instance can serve any request and the answer is the same. This is what "stateless service" means in practice: the instance holds code and configuration, and data lives in a shared store. It is the injected-store design from `makeUserHandlers(store)`, now carrying the scaling story.',
    }),
    codeEx({
      slug: 'window-limiter-mw',
      title: 'Fixed-window limiter with a shared store',
      prompt: code`
        Upgrade \`makeRateLimiter(state, limit)\` from The Middleware Chain (it counted per \`x-client-id\` and answered 429 once the count passed the limit). Export \`makeWindowLimiter(store, { limit, windowMs, now })\`:

        - the client is \`req.headers['x-client-id']\`, or \`'anonymous'\` when the header is missing;
        - the window number is \`Math.floor(now() / windowMs)\`, and the key is \`client + ':' + window\`;
        - increment \`store[key]\`; if it is now above \`limit\`, respond \`429\` with \`{ error: { code: 'RATE_LIMITED', message: 'too many requests', retryAfterMs } }\`, where \`retryAfterMs\` is the time until the next window starts (\`(window + 1) * windowMs - now()\`);
        - otherwise call \`next()\`.

        Several instances given the same \`store\` must enforce one combined limit.
      ` + CONV,
      starter: 'export function makeWindowLimiter(store, { limit, windowMs, now }) {\n  return (req, res, next) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeWindowLimiter(store, { limit, windowMs, now }) {
          return (req, res, next) => {
            const client = req.headers['x-client-id'] ?? 'anonymous';
            const t = now();
            const window = Math.floor(t / windowMs);
            const key = client + ':' + window;
            store[key] = (store[key] ?? 0) + 1;
            if (store[key] > limit) {
              return res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'too many requests', retryAfterMs: (window + 1) * windowMs - t } });
            }
            next();
          };
        }
      `,
      tests: [
        {
          name: 'two instances share one limit',
          code: `assert.equal(typeof mod.makeWindowLimiter, 'function', 'export makeWindowLimiter'); ${MK} let t = 1000; const store = {}; const opts = { limit: 2, windowMs: 60000, now: () => t }; const a = mod.makeWindowLimiter(store, opts); const b = mod.makeWindowLimiter(store, opts); const req = { headers: { 'x-client-id': 'ada' } }; let passed = 0; a(req, mk(), () => passed++); b(req, mk(), () => passed++); const r = mk(); a(req, r, () => passed++); assert.equal(passed, 2); assert.equal(r.statusCode, 429); assert.deepStrictEqual(r.body, { error: { code: 'RATE_LIMITED', message: 'too many requests', retryAfterMs: 59000 } });`,
        },
        {
          name: 'a new window resets the count',
          code: `${MK} let t = 0; const store = {}; const mw = mod.makeWindowLimiter(store, { limit: 1, windowMs: 1000, now: () => t }); const req = { headers: { 'x-client-id': 'ada' } }; let passed = 0; mw(req, mk(), () => passed++); mw(req, mk(), () => passed++); t = 1000; mw(req, mk(), () => passed++); assert.equal(passed, 2); assert.deepStrictEqual(store, { 'ada:0': 2, 'ada:1': 1 });`,
        },
        {
          name: 'missing header counts as anonymous',
          code: `${MK} const store = {}; const mw = mod.makeWindowLimiter(store, { limit: 5, windowMs: 1000, now: () => 2500 }); let called = false; mw({ headers: {} }, mk(), () => { called = true; }); assert.equal(called, true); assert.deepStrictEqual(store, { 'anonymous:2': 1 });`,
        },
      ],
      skills: [SD, 'rate-limiting'],
      hints: [
        'Read `now()` once per request and reuse the value.',
        'The key combines client and window number; the count logic is the same `?? 0` idiom as before.',
      ],
      explanation:
        'Two changes turn the course\'s limiter into one that works in production: the counts live in a store every instance shares, and keys include a window number so limits reset on their own. `retryAfterMs` gives clients the information a `Retry-After` header carries. Injecting `now` keeps the time logic testable.',
    }),
    codeEx({
      slug: 'health-handler',
      title: 'Health endpoint',
      prompt: `Export \`makeHealthHandler(checks)\` where \`checks\` maps a dependency name to a function returning \`true\` when that dependency is up (for example \`{ db: () => true, cache: () => false }\`). A check that THROWS counts as down. The handler responds \`200\` with \`{ status: 'ok', checks: { db: 'up', ... } }\` when every check is up, otherwise \`503\` with \`{ status: 'unavailable', checks }\`, where each entry is \`'up'\` or \`'down'\`. No checks at all means healthy.${CONV}`,
      starter: 'export function makeHealthHandler(checks) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeHealthHandler(checks) {
          return (req, res) => {
            const report = {};
            let ok = true;
            for (const [name, check] of Object.entries(checks)) {
              let up = false;
              try {
                up = check() === true;
              } catch {
                up = false;
              }
              report[name] = up ? 'up' : 'down';
              if (!up) ok = false;
            }
            res.status(ok ? 200 : 503).json({ status: ok ? 'ok' : 'unavailable', checks: report });
          };
        }
      `,
      tests: [
        {
          name: 'all up -> 200',
          code: `assert.equal(typeof mod.makeHealthHandler, 'function', 'export makeHealthHandler'); ${RES} mod.makeHealthHandler({ db: () => true, cache: () => true })({}, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { status: 'ok', checks: { db: 'up', cache: 'up' } });`,
        },
        {
          name: 'one down -> 503 with details',
          code: `${RES} mod.makeHealthHandler({ db: () => true, cache: () => false })({}, res); assert.equal(res.statusCode, 503); assert.deepStrictEqual(res.body, { status: 'unavailable', checks: { db: 'up', cache: 'down' } });`,
        },
        {
          name: 'a throwing check counts as down',
          code: `${RES} mod.makeHealthHandler({ db: () => { throw new Error('ECONNREFUSED'); } })({}, res); assert.equal(res.statusCode, 503); assert.deepStrictEqual(res.body.checks, { db: 'down' });`,
        },
        { name: 'no checks -> healthy', code: `${RES} mod.makeHealthHandler({})({}, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { status: 'ok', checks: {} });` },
      ],
      skills: [SD, 'reliability'],
      hints: ['Loop over `Object.entries(checks)` and wrap each call in try/catch.', 'Decide the status after the loop.'],
      explanation:
        'Load balancers poll this endpoint and act on the status code alone, so 503 is what actually removes the instance from rotation. The per-dependency report is for humans debugging an incident. Catching errors matters: a health check that crashes is no better than one that hangs.',
    }),
    codeEx({
      slug: 'probe-handlers',
      title: 'Liveness and readiness probes',
      prompt: `Export \`makeProbes(lifecycle)\` where \`lifecycle\` is a shared object \`{ started, draining }\` that the app updates over time. Return \`{ livez, readyz }\`, two handlers:\n\n- \`livez\` always responds \`200\` \`{ status: 'alive' }\`;\n- \`readyz\` responds \`200\` \`{ status: 'ready' }\` only when \`lifecycle.started\` is true and \`lifecycle.draining\` is false; otherwise \`503\` \`{ status: 'not-ready' }\`.\n\nRead \`lifecycle\` on every request (it changes after the probes are created).${CONV}`,
      starter: 'export function makeProbes(lifecycle) {\n  // your code here\n}\n',
      solution: code`
        export function makeProbes(lifecycle) {
          return {
            livez: (req, res) => res.status(200).json({ status: 'alive' }),
            readyz: (req, res) => {
              if (lifecycle.started && !lifecycle.draining) return res.status(200).json({ status: 'ready' });
              return res.status(503).json({ status: 'not-ready' });
            },
          };
        }
      `,
      tests: [
        {
          name: 'starting up: alive but not ready',
          code: `assert.equal(typeof mod.makeProbes, 'function', 'export makeProbes'); ${MK} const lc = { started: false, draining: false }; const p = mod.makeProbes(lc); const l = mk(); p.livez({}, l); const r = mk(); p.readyz({}, r); assert.equal(l.statusCode, 200); assert.deepStrictEqual(l.body, { status: 'alive' }); assert.equal(r.statusCode, 503); assert.deepStrictEqual(r.body, { status: 'not-ready' });`,
        },
        {
          name: 'state changes are seen later',
          code: `${MK} const lc = { started: false, draining: false }; const p = mod.makeProbes(lc); lc.started = true; const r1 = mk(); p.readyz({}, r1); assert.equal(r1.statusCode, 200); assert.deepStrictEqual(r1.body, { status: 'ready' }); lc.draining = true; const r2 = mk(); p.readyz({}, r2); assert.equal(r2.statusCode, 503); const l = mk(); p.livez({}, l); assert.equal(l.statusCode, 200);`,
        },
      ],
      skills: [SD, 'reliability'],
      hints: ['Return an object with two handler functions.', 'Check `lifecycle` inside `readyz`, not when the probes are created.'],
      explanation:
        'Separate probes let the platform tell "restart me" apart from "do not send me traffic yet". During a deploy, setting `draining = true` makes readiness fail first, so the load balancer drains the instance while liveness keeps it from being killed early.',
    }),
    codeEx({
      slug: 'propagate-request-id',
      title: 'Request ids that work across instances',
      prompt: `\`makeRequestId(state)\` from The Middleware Chain numbered requests 1, 2, 3 per process, so two instances produce the same ids. Export \`makeRequestIdMw(genId)\`: if \`req.headers['x-request-id']\` is a string of 1 to 64 characters using only letters, digits and \`-\`, reuse it (the gateway already assigned one); otherwise call \`genId()\` for a fresh id. Store the id on \`req.id\` and call \`next()\`. Call \`genId\` only when needed.${CONV}`,
      starter: 'export function makeRequestIdMw(genId) {\n  return (req, res, next) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeRequestIdMw(genId) {
          return (req, res, next) => {
            const incoming = req.headers['x-request-id'];
            req.id = typeof incoming === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(incoming) ? incoming : genId();
            next();
          };
        }
      `,
      tests: [
        {
          name: 'reuses a valid incoming id without generating',
          code: `assert.equal(typeof mod.makeRequestIdMw, 'function', 'export makeRequestIdMw'); ${RES} let gens = 0; const mw = mod.makeRequestIdMw(() => { gens++; return 'gen-' + gens; }); const req = { headers: { 'x-request-id': 'edge-42-abc' } }; let called = false; mw(req, res, () => { called = true; }); assert.equal(req.id, 'edge-42-abc'); assert.equal(gens, 0); assert.equal(called, true);`,
        },
        {
          name: 'generates when missing',
          code: `${RES} let gens = 0; const mw = mod.makeRequestIdMw(() => 'gen-' + (++gens)); const req = { headers: {} }; mw(req, res, () => {}); assert.equal(req.id, 'gen-1');`,
        },
        {
          name: 'rejects unsafe or oversized ids',
          code: `${RES} const mw = mod.makeRequestIdMw(() => 'fresh'); const a = { headers: { 'x-request-id': 'bad id\\nINJECTED' } }; mw(a, res, () => {}); assert.equal(a.id, 'fresh'); const b = { headers: { 'x-request-id': 'x'.repeat(65) } }; mw(b, res, () => {}); assert.equal(b.id, 'fresh'); const c = { headers: { 'x-request-id': '' } }; mw(c, res, () => {}); assert.equal(c.id, 'fresh');`,
        },
      ],
      skills: [SD, 'observability'],
      hints: ['One regular expression checks both the characters and the length: `/^[A-Za-z0-9-]{1,64}$/`.', 'Use a ternary so `genId()` runs only on the fallback branch.'],
      explanation:
        'Reusing the gateway\'s id is what lets one search find a request in every service\'s logs. Validating it matters because the header is client-controlled: a newline in an id could forge fake log lines, and a megabyte id would bloat every log entry. The generator is injected so production can use a random UUID while tests stay deterministic.',
    }),
    fnEx({
      slug: 'error-rate-by-instance',
      title: 'Error rate per instance',
      prompt:
        'Structured access logs from all instances arrive as `{ instance, status }` objects. Export `errorRateByInstance(logs)` returning an object mapping each instance id to the fraction of its responses with status 500 or above, rounded to 2 decimals (`Math.round(x * 100) / 100`). Instances appear in order of first appearance. A sudden high rate on ONE instance usually means a bad host, not a bad deploy.',
      fn: 'errorRateByInstance',
      cases: [
        { args: [[{ instance: 'a', status: 200 }, { instance: 'b', status: 500 }, { instance: 'a', status: 503 }, { instance: 'b', status: 200 }, { instance: 'a', status: 200 }]], expect: { a: 0.33, b: 0.5 } },
        { args: [[{ instance: 'c', status: 404 }, { instance: 'c', status: 201 }]], expect: { c: 0 } },
        { args: [[]], expect: {} },
      ],
      starter: 'export function errorRateByInstance(logs) {\n  // your code here\n}\n',
      solution: code`
        export function errorRateByInstance(logs) {
          const totals = {};
          for (const { instance, status } of logs) {
            totals[instance] ??= { all: 0, errors: 0 };
            totals[instance].all += 1;
            if (status >= 500) totals[instance].errors += 1;
          }
          const out = {};
          for (const [id, t] of Object.entries(totals)) out[id] = Math.round((t.errors / t.all) * 100) / 100;
          return out;
        }
      `,
      skills: [SD, 'observability'],
      hints: ['Count total and 5xx per instance first.', '404 is a client error, not a server error.'],
      explanation:
        'Aggregating logs per instance turns thousands of lines into one comparable number. Only 5xx counts, because 4xx responses mean the API correctly rejected bad requests. Comparing instances is a standard diagnosis step: one bad instance should be removed from rotation, while all instances failing together points at a deploy or a shared dependency.',
    }),
    codeEx({
      slug: 'session-mw',
      title: 'Sessions from a shared store',
      prompt: `Instances cannot keep sessions in memory. Export \`makeSessionMw(sessions)\`, where \`sessions\` is a shared object mapping session id to \`{ userId }\` (like \`makeAuth(usersByToken)\` from Auth Middleware, but reading a cookie). Parse \`req.headers.cookie\` (\`'theme=dark; sid=abc123'\`: pairs separated by \`;\`, trimmed, \`name=value\`) and look up the \`sid\` value. Found → set \`req.session\` to the stored object and call \`next()\`. Missing cookie, missing \`sid\`, or unknown id → \`401\` with \`{ error: { code: 'UNAUTHORIZED', message: 'session required' } }\`.${CONV}`,
      starter: 'export function makeSessionMw(sessions) {\n  return (req, res, next) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeSessionMw(sessions) {
          return (req, res, next) => {
            const cookies = {};
            for (const part of (req.headers.cookie ?? '').split(';')) {
              const i = part.indexOf('=');
              if (i > 0) cookies[part.slice(0, i).trim()] = part.slice(i + 1).trim();
            }
            const session = cookies.sid === undefined ? undefined : sessions[cookies.sid];
            if (!session) return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'session required' } });
            req.session = session;
            next();
          };
        }
      `,
      tests: [
        {
          name: 'any instance can read a session written by another',
          code: `assert.equal(typeof mod.makeSessionMw, 'function', 'export makeSessionMw'); ${MK} const sessions = {}; const a = mod.makeSessionMw(sessions); const b = mod.makeSessionMw(sessions); sessions.abc123 = { userId: 7 }; const req = { headers: { cookie: 'theme=dark; sid=abc123' } }; let called = false; b(req, mk(), () => { called = true; }); assert.equal(called, true); assert.deepStrictEqual(req.session, { userId: 7 }); const req2 = { headers: { cookie: 'sid=abc123' } }; a(req2, mk(), () => {}); assert.deepStrictEqual(req2.session, { userId: 7 });`,
        },
        {
          name: 'missing or unknown sessions get 401',
          code: `${MK} const mw = mod.makeSessionMw({ good: { userId: 1 } }); for (const headers of [{}, { cookie: 'theme=dark' }, { cookie: 'sid=nope' }]) { const r = mk(); let called = false; mw({ headers }, r, () => { called = true; }); assert.equal(called, false); assert.equal(r.statusCode, 401); assert.deepStrictEqual(r.body, { error: { code: 'UNAUTHORIZED', message: 'session required' } }); }`,
        },
      ],
      skills: [SD, 'scalability'],
      hints: ['Split the cookie header on `;`, then split each part at the first `=`.', 'Look the id up in the injected `sessions` object on every request.'],
      explanation:
        'With sessions in a shared store, a user can log in through instance A and keep working through instance B. The middleware itself is stateless: it parses, looks up and decides. This is the same shape as `makeAuth`, which is why the course injected stores from the start.',
    }),
    codeEx({
      slug: 'idempotent-create',
      title: 'Idempotent POST across instances',
      prompt: `A client retries \`POST /orders\` after a timeout, and the retry lands on a different instance. Export \`makeCreateOrder(store)\` where \`store\` is shared: \`{ nextId: 1, orders: {}, keys: {} }\`. The handler:\n\n- reads \`req.headers['idempotency-key']\`;\n- if the key is in \`store.keys\`, responds with the stored \`{ status, body }\` again (no new order);\n- otherwise needs \`req.body.item\` to be a non-empty string, else \`400\` \`{ error: { code: 'VALIDATION', message: 'item is required' } }\` (not stored);\n- creates \`{ id: store.nextId, item }\` in \`store.orders\` (keyed by id), increments \`nextId\`, responds \`201\` \`{ data: order }\`, and, when a key was sent, saves \`{ status: 201, body: { data: order } }\` in \`store.keys[key]\`.\n\n(This is the Idempotency-Key replay rule from the HTTP & REST course, now stored where every instance can see it.)${CONV}`,
      starter: 'export function makeCreateOrder(store) {\n  return (req, res) => {\n    // your code here\n  };\n}\n',
      solution: code`
        export function makeCreateOrder(store) {
          return (req, res) => {
            const key = req.headers['idempotency-key'];
            if (key && store.keys[key]) {
              const saved = store.keys[key];
              return res.status(saved.status).json(saved.body);
            }
            const item = req.body?.item;
            if (typeof item !== 'string' || item === '') {
              return res.status(400).json({ error: { code: 'VALIDATION', message: 'item is required' } });
            }
            const order = { id: store.nextId, item };
            store.orders[order.id] = order;
            store.nextId += 1;
            const body = { data: order };
            if (key) store.keys[key] = { status: 201, body };
            res.status(201).json(body);
          };
        }
      `,
      tests: [
        {
          name: 'retry on another instance replays instead of duplicating',
          code: `assert.equal(typeof mod.makeCreateOrder, 'function', 'export makeCreateOrder'); ${MK} const store = { nextId: 1, orders: {}, keys: {} }; const a = mod.makeCreateOrder(store); const b = mod.makeCreateOrder(store); const req = { headers: { 'idempotency-key': 'k1' }, body: { item: 'lamp' } }; const r1 = mk(); a(req, r1); const r2 = mk(); b(req, r2); assert.equal(r1.statusCode, 201); assert.equal(r2.statusCode, 201); assert.deepStrictEqual(r2.body, { data: { id: 1, item: 'lamp' } }); assert.equal(Object.keys(store.orders).length, 1); assert.equal(store.nextId, 2);`,
        },
        {
          name: 'no key means every call creates',
          code: `${MK} const store = { nextId: 1, orders: {}, keys: {} }; const h = mod.makeCreateOrder(store); h({ headers: {}, body: { item: 'a' } }, mk()); const r = mk(); h({ headers: {}, body: { item: 'a' } }, r); assert.deepStrictEqual(r.body, { data: { id: 2, item: 'a' } }); assert.deepStrictEqual(store.keys, {});`,
        },
        {
          name: 'validation failures are not stored',
          code: `${MK} const store = { nextId: 1, orders: {}, keys: {} }; const h = mod.makeCreateOrder(store); const bad = mk(); h({ headers: { 'idempotency-key': 'k9' }, body: {} }, bad); assert.equal(bad.statusCode, 400); assert.deepStrictEqual(bad.body, { error: { code: 'VALIDATION', message: 'item is required' } }); const good = mk(); h({ headers: { 'idempotency-key': 'k9' }, body: { item: 'pen' } }, good); assert.equal(good.statusCode, 201); assert.deepStrictEqual(good.body, { data: { id: 1, item: 'pen' } });`,
        },
      ],
      skills: [SD, 'idempotency'],
      hints: ['Check the key store before validating or creating anything.', 'Save the response only after a successful create.'],
      explanation:
        'If the key store lived inside one instance, a retry routed elsewhere would create a second order. Putting it in the shared store makes the replay work no matter which instance answers. Not storing the 400 lets the client fix the body and retry with the same key. (A real system also needs the check-and-insert to be atomic, for example a unique constraint on the key, so two simultaneous retries cannot both create.)',
    }),
    fnEx({
      slug: 'route-to-healthy',
      title: 'Round robin over healthy instances',
      prompt:
        'Export `routeToHealthy(instances, healthById, counter)`: `instances` is an array of ids, `healthById` maps id → `true` when healthy (anything else counts as unhealthy), and `counter` is the balancer\'s request counter. Filter to healthy ids (keeping array order) and return `healthy[counter % healthy.length]`, or `null` when none are healthy.',
      fn: 'routeToHealthy',
      cases: [
        { args: [['a', 'b', 'c'], { a: true, b: true, c: true }, 4], expect: 'b' },
        { args: [['a', 'b', 'c'], { a: true, b: false, c: true }, 1], expect: 'c' },
        { args: [['a', 'b', 'c'], { a: true, c: true }, 2], expect: 'a' },
        { args: [['a', 'b'], { a: false, b: false }, 0], expect: null },
      ],
      starter: 'export function routeToHealthy(instances, healthById, counter) {\n  // your code here\n}\n',
      solution: code`
        export function routeToHealthy(instances, healthById, counter) {
          const healthy = instances.filter((id) => healthById[id] === true);
          if (healthy.length === 0) return null;
          return healthy[counter % healthy.length];
        }
      `,
      skills: [SD, 'scalability'],
      reviewOf: 'express-api/middleware-and-routing/systems-view/load-balancer',
      hints: ['Filter first, then apply the modulo to the filtered list.', 'A missing health entry is not `true`.'],
      explanation:
        'Load balancers combine a strategy (round robin) with health information: unhealthy instances simply drop out of the rotation. Treating anything but an explicit `true` as unhealthy is the safe default, because an instance that has never reported should not get traffic.',
    }),
    codeEx({
      slug: 'load-balancer',
      title: 'Challenge: a load balancer with health and safe retries',
      difficulty: 3,
      prompt: code`
        Simulate a load balancer in front of several Express instances. Export \`createBalancer(instances)\` where each instance is \`{ id, handle(req, res) }\`. All instances start healthy. Return \`{ handle(req, res), markDown(id), markUp(id) }\`.

        **Picking** (the \`routeToHealthy\` rule): keep a counter starting at 0. To pick, list the healthy instances in array order; if none, there is no pick; otherwise take \`healthy[counter % healthy.length]\` and add 1 to the counter.

        **handle(req, res)**:
        1. Pick an instance. No healthy instance → \`503\` \`{ error: { code: 'NO_HEALTHY_UPSTREAM', message: 'no healthy instances' } }\`.
        2. Call \`instance.handle(req, res)\`. If it returns normally, you are done.
        3. If it THROWS: mark that instance down. If the method (any casing) is idempotent (GET, HEAD, OPTIONS, PUT, DELETE), pick again and retry ONCE on that instance. Otherwise, or if no instance is left to pick, or if the retry also throws (mark that one down too), respond \`502\` \`{ error: { code: 'BAD_GATEWAY', message: 'upstream failed' } }\`.

        \`markDown(id)\` / \`markUp(id)\` change an instance's health; they are what a health checker polling \`/readyz\` would call.
      ` + CONV,
      starter: code`
        export function createBalancer(instances) {
          // track health per id and a request counter in this closure
          return {
            handle(req, res) {
              // your code here
            },
            markDown(id) {},
            markUp(id) {},
          };
        }
      `,
      solution: code`
        const IDEMPOTENT = ['GET', 'HEAD', 'OPTIONS', 'PUT', 'DELETE'];

        export function createBalancer(instances) {
          const healthy = new Map(instances.map((i) => [i.id, true]));
          let counter = 0;
          const pick = () => {
            const up = instances.filter((i) => healthy.get(i.id));
            if (up.length === 0) return null;
            const chosen = up[counter % up.length];
            counter += 1;
            return chosen;
          };
          const badGateway = (res) => res.status(502).json({ error: { code: 'BAD_GATEWAY', message: 'upstream failed' } });
          return {
            handle(req, res) {
              const first = pick();
              if (!first) return res.status(503).json({ error: { code: 'NO_HEALTHY_UPSTREAM', message: 'no healthy instances' } });
              try {
                first.handle(req, res);
                return;
              } catch {
                healthy.set(first.id, false);
              }
              if (!IDEMPOTENT.includes(String(req.method).toUpperCase())) return badGateway(res);
              const second = pick();
              if (!second) return badGateway(res);
              try {
                second.handle(req, res);
              } catch {
                healthy.set(second.id, false);
                badGateway(res);
              }
            },
            markDown(id) {
              healthy.set(id, false);
            },
            markUp(id) {
              healthy.set(id, true);
            },
          };
        }
      `,
      tests: [
        {
          name: 'round robin across healthy instances',
          code: `assert.equal(typeof mod.createBalancer, 'function', 'export createBalancer'); ${MK} const seen = []; const inst = (id) => ({ id, handle: (req, res) => { seen.push(id); res.status(200).json({ from: id }); } }); const lb = mod.createBalancer([inst('a'), inst('b'), inst('c')]); for (let i = 0; i < 5; i++) lb.handle({ method: 'GET', headers: {} }, mk()); assert.deepStrictEqual(seen, ['a', 'b', 'c', 'a', 'b']);`,
        },
        {
          name: 'markDown removes and markUp restores an instance',
          code: `${MK} const seen = []; const inst = (id) => ({ id, handle: (req, res) => { seen.push(id); res.json({}); } }); const lb = mod.createBalancer([inst('a'), inst('b'), inst('c')]); lb.markDown('b'); for (let i = 0; i < 4; i++) lb.handle({ method: 'GET' }, mk()); assert.ok(!seen.includes('b'), 'b is down'); assert.equal(seen.length, 4); lb.markUp('b'); for (let i = 0; i < 3; i++) lb.handle({ method: 'GET' }, mk()); assert.ok(seen.slice(4).includes('b'), 'b is back');`,
        },
        {
          name: 'no healthy instances -> 503',
          code: `${RES} const lb = mod.createBalancer([{ id: 'a', handle: () => { throw new Error('should not be called'); } }]); lb.markDown('a'); lb.handle({ method: 'GET' }, res); assert.equal(res.statusCode, 503); assert.deepStrictEqual(res.body, { error: { code: 'NO_HEALTHY_UPSTREAM', message: 'no healthy instances' } });`,
        },
        {
          name: 'idempotent request retried once on another instance; failing instance marked down',
          code: `${MK} const calls = []; const bad = { id: 'bad', handle: () => { calls.push('bad'); throw new Error('crash'); } }; const good = { id: 'good', handle: (req, res) => { calls.push('good'); res.status(200).json({ ok: true }); } }; const lb = mod.createBalancer([bad, good]); const r = mk(); lb.handle({ method: 'get' }, r); assert.deepStrictEqual(calls, ['bad', 'good']); assert.equal(r.statusCode, 200); assert.deepStrictEqual(r.body, { ok: true }); lb.handle({ method: 'GET' }, mk()); lb.handle({ method: 'GET' }, mk()); assert.deepStrictEqual(calls, ['bad', 'good', 'good', 'good'], 'bad stays out of rotation');`,
        },
        {
          name: 'non-idempotent request is not retried',
          code: `${RES} const calls = []; const bad = { id: 'bad', handle: () => { calls.push('bad'); throw new Error('crash'); } }; const good = { id: 'good', handle: (req, r) => { calls.push('good'); r.status(201).json({}); } }; const lb = mod.createBalancer([bad, good]); lb.handle({ method: 'POST' }, res); assert.deepStrictEqual(calls, ['bad']); assert.equal(res.statusCode, 502); assert.deepStrictEqual(res.body, { error: { code: 'BAD_GATEWAY', message: 'upstream failed' } });`,
        },
        {
          name: 'retry that also fails -> 502, both marked down',
          code: `${MK} const boom = (id) => ({ id, handle: () => { throw new Error(id); } }); const lb = mod.createBalancer([boom('a'), boom('b')]); const r = mk(); lb.handle({ method: 'DELETE' }, r); assert.equal(r.statusCode, 502); const r2 = mk(); lb.handle({ method: 'GET' }, r2); assert.equal(r2.statusCode, 503);`,
        },
      ],
      skills: [SD, 'scalability'],
      hints: [
        'Write a `pick()` helper that filters healthy instances and advances the counter.',
        'Wrap the first call in try/catch; on a throw, mark it down and decide whether a retry is allowed.',
        'The retry is a second `pick()` and a second try/catch; any failure path ends in 502.',
      ],
      explanation:
        'This brings the lesson together: a balancing strategy, health state that removes failing instances, and a retry policy that respects HTTP method semantics. Retrying a GET on another instance hides a crash from the user. Retrying a POST could run a side effect twice, so it fails fast unless the API has an idempotency layer like `makeCreateOrder`. Real load balancers add timeouts and active health checks, but they make these same decisions.',
    }),
    writtenEx({
      slug: 'review-scale-out',
      title: 'Design review: scaling the todos API to four instances',
      difficulty: 2,
      format: 'pr-review',
      prompt: code`
        The /todos API from this course is moving from one server to four instances behind a round-robin load balancer. The PR changes only the deployment config. The code still does this:

        - \`const sessions = new Map()\` at module level holds logged-in users (filled at POST /login).
        - \`makeRateLimiter({}, 100)\` is created at startup with its own empty object.
        - \`makeRequestId({ last: 0 })\` numbers requests per process, and logs are written to a local file on each instance.
        - \`GET /health\` runs \`SELECT COUNT(*) FROM todos\` (40 million rows) and returns 200 if it finishes; the load balancer polls it every 5 seconds per instance. The same endpoint is used for liveness and readiness.
        - On deploy, instances are killed immediately.

        Write a review: what breaks or degrades once there are four instances, and what to change before merging.
      `,
      starter: 'Findings (what breaks with 4 instances + fix):\n\n1.\n\nDeploy and health changes:\n\nEvidence to request:\n\nRecommendation:\n',
      solution: code`
        Request changes: the code assumes one process.

        1. Sessions in a module-level Map: a user who logs in on instance A is unknown on B, C and D, so about three quarters of their requests get 401. Move sessions to a shared store (Redis or a sessions table) or use signed tokens, and inject the store as makeAuth already does. Sticky sessions are only a stopgap; every redeploy logs users out.
        2. Rate limiter with a private object per instance: the effective limit becomes about 400 per client. Pass all instances the same shared store, and add a time window so counts reset (key = client + window number).
        3. Request ids from a per-process counter collide across instances, and local log files mean an incident needs four machines searched. Accept the gateway's x-request-id (validated) or generate random ids, and ship structured logs to a central place with instance id and request id fields.
        4. The health check counts 40M rows every 5 seconds on 4 instances, putting constant load on the database, and a slow count marks healthy instances dead. Split probes: /livez returns 200 without touching dependencies; /readyz does a cheap check (SELECT 1 with a short timeout) and fails while starting or draining.
        5. Killing instances immediately drops in-flight requests on every deploy. On shutdown, fail readiness, stop accepting new requests, wait for in-flight requests with a deadline, then exit.

        Evidence: a test where login goes through one instance and a later request through another; a limiter test with two instances sharing a store; a deploy under load showing zero failed requests; database load before and after the health-check change.
      `,
      rubric: [
        { id: 'sessions', label: 'Explains that in-process sessions cause 401s when requests reach other instances, and moves them to a shared store or signed tokens (not only sticky sessions).' },
        { id: 'rate-limit', label: 'Notes that per-instance limiter state multiplies the limit by the instance count, and fixes it with a shared store and a time window.' },
        { id: 'request-ids', label: 'Identifies colliding per-process request ids and scattered local logs, and proposes propagated or unique ids with centralised structured logs.' },
        { id: 'health-checks', label: 'Flags the expensive COUNT(*) health check and the shared liveness/readiness endpoint, and proposes cheap separate probes.' },
        { id: 'graceful-shutdown', label: 'Describes draining on deploy: fail readiness, finish in-flight requests with a deadline, then exit.' },
        { id: 'evidence', label: 'Requests concrete evidence (cross-instance tests, deploy under load) and gives an explicit recommendation.' },
      ],
      skills: [SD, 'scalability'],
      hints: ['For each bullet, ask what happens when two consecutive requests land on different instances.', 'Multiply the health check cost by instances and polling rate.'],
      explanation:
        'Scaling out exposes every hidden piece of per-process state. The pattern behind all the fixes is the same: instances must be interchangeable, so shared data moves to shared stores, ids and logs must work across machines, and the platform needs honest, cheap health signals to route around problems and deploy without dropping traffic.',
    }),
  ]
);
