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
      options: ['100', 'About 300', '33', 'No limit'],
      answer: 1,
      skills: [SD, 'rate-limiting'],
      hints: ['Round robin spreads one client\'s requests over all instances.'],
      explanation:
        'Each instance sees about a third of the client\'s traffic and allows 100 of it, so the client gets about 300 through. Scaling out silently multiplied the limit. The fix is the one this course already hinted at: inject the store, and give every instance the same shared one (Redis in production).',
    }),
    quiz({
      slug: 'quiz-liveness-readiness',
      prompt: 'The database is down for 2 minutes. What should the liveness (`/livez`) and readiness (`/readyz`) probes report?',
      options: [
        'Both fail, so the orchestrator restarts every instance',
        'Liveness passes, readiness fails',
        'Both pass; health checks should never depend on anything',
        'Liveness fails, readiness passes',
      ],
      answer: 1,
      skills: [SD, 'reliability'],
      hints: ['Would restarting the Express process fix a database outage?'],
      explanation:
        'Liveness answers "should this process be restarted?" A restart cannot fix the database, so liveness should stay green. Readiness answers "should this instance get traffic?", and with no database the answer is no, so the load balancer stops sending traffic until the database is back. Mixing them causes restart storms during dependency outages.',
    }),
    quiz({
      slug: 'quiz-graceful-drain',
      prompt: 'An instance receives a shutdown signal during a deploy. What is the right order?',
      options: [
        'Exit immediately; the load balancer will retry',
        'Fail readiness, finish in-flight requests with a deadline, then exit',
        'Finish in-flight requests while still reporting ready',
        'Close the database connection, finish in-flight requests, then fail readiness',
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
      slug: 'idempotent-create',
      title: 'Idempotent POST across instances',
      prompt: `A client retries \`POST /orders\` after a timeout, and the retry lands on a different instance. Export \`makeCreateOrder(store)\` where \`store\` is shared: \`{ nextId: 1, orders: {}, keys: {} }\`. The handler:\n\n- reads \`req.headers['idempotency-key']\`;\n- if the key is in \`store.keys\`, responds with the stored \`{ status, body }\` again (no new order);\n- otherwise needs \`req.body.item\` to be a non-empty string, else \`422\` \`{ error: { code: 'VALIDATION', message: 'item is required' } }\` (not stored);\n- creates \`{ id: store.nextId, item }\` in \`store.orders\` (keyed by id), increments \`nextId\`, responds \`201\` \`{ data: order }\`, and, when a key was sent, saves \`{ status: 201, body: { data: order } }\` in \`store.keys[key]\`.\n\n(This is the Idempotency-Key replay rule from the HTTP & REST course, now stored where every instance can see it.)${CONV}`,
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
              return res.status(422).json({ error: { code: 'VALIDATION', message: 'item is required' } });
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
          code: `${MK} const store = { nextId: 1, orders: {}, keys: {} }; const h = mod.makeCreateOrder(store); const bad = mk(); h({ headers: { 'idempotency-key': 'k9' }, body: {} }, bad); assert.equal(bad.statusCode, 422); assert.deepStrictEqual(bad.body, { error: { code: 'VALIDATION', message: 'item is required' } }); const good = mk(); h({ headers: { 'idempotency-key': 'k9' }, body: { item: 'pen' } }, good); assert.equal(good.statusCode, 201); assert.deepStrictEqual(good.body, { data: { id: 1, item: 'pen' } });`,
        },
      ],
      skills: [SD, 'idempotency'],
      hints: ['Check the key store before validating or creating anything.', 'Save the response only after a successful create.'],
      explanation:
        'If the key store lived inside one instance, a retry routed elsewhere would create a second order. Putting it in the shared store makes the replay work no matter which instance answers. Not storing the 422 lets the client fix the body and retry with the same key. (A real system also needs the check-and-insert to be atomic, for example a unique constraint on the key, so two simultaneous retries cannot both create.)',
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
