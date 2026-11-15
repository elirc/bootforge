import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, SA } from './_ops.mjs';

const M = 'health-deploys';

const DEFER =
  'const defer = () => { let resolve, reject; const promise = new Promise((res, rej) => { resolve = res; reject = rej; }); return { promise, resolve, reject }; };';

// ---------- Lesson 1: health, readiness, and load balancers ----------

const health = lesson('health-checks', 'Health, readiness, and load balancers', `
## Two different questions

Platforms ask a running service two separate questions, usually through two HTTP endpoints:

- **Liveness** (\`/livez\`): *is this process stuck?* If the answer is no for long enough, the platform **restarts** the container. A liveness check should be cheap and local: can the event loop answer at all?
- **Readiness** (\`/readyz\`): *should this instance get traffic right now?* If not, the load balancer **stops routing** to it but leaves it running. Readiness is false while the app warms up, while it shuts down, and while a critical dependency is unreachable.

Many platforms add a **startup** check that gives slow-booting apps a longer budget before liveness takes over.

The classic mistake is putting dependency checks in liveness. When the database blips, every instance fails liveness at once and gets restarted, and the restarts make the outage longer. Dependencies belong in readiness.

### Flapping and hysteresis

One failed probe should not pull an instance out of rotation, and one success should not put it back. Load balancers use **consecutive thresholds**: mark unhealthy after, say, 3 failures in a row; healthy again after 2 successes in a row. A reset happens whenever the streak breaks.

### Worked example: a health response

\`\`\`js
function aggregateHealth(checks, timeoutMs) {
  const failing = checks
    .filter((c) => !c.ok || c.ms > timeoutMs)
    .map((c) => ({ name: c.name, reason: c.ms > timeoutMs ? 'timeout' : 'error' }));
  const critical = checks.some((c) => c.critical && (!c.ok || c.ms > timeoutMs));
  const status = critical ? 'fail' : failing.length ? 'degraded' : 'pass';
  return { status, httpStatus: critical ? 503 : 200, failing };
}
\`\`\`

A slow check counts as a failure. A failing **critical** dependency (the main database) makes the instance not ready (503). A failing optional one (a recommendations service) only marks it \`degraded\`, still 200, so the app keeps serving with reduced features. In this lesson, probes, checks, and load balancers are simulated with plain data and fake clocks.

### Common mistakes

- Checking the database in liveness, causing restart storms during dependency outages.
- No timeout on checks, so a hung dependency hangs the health endpoint too.
- Treating every dependency as critical, so a minor service outage takes the whole site down.
- Reacting to a single probe result, which makes instances flap in and out of rotation.
`, [
  quiz({
    slug: 'quiz-liveness-db',
    prompt: 'A service\'s **liveness** probe pings the database. The database has a 2-minute failover. What happens to the service?',
    options: [
      'Every instance fails liveness and is restarted, possibly repeatedly, making recovery slower',
      'Instances are removed from the load balancer and added back automatically when the database returns',
      'Nothing; liveness probes ignore dependency errors',
      'Only one instance restarts at a time, so the impact is small',
    ],
    answer: 0,
    hints: ['What action does a failing liveness probe trigger?'],
    explanation: 'Failing liveness means "restart me". All instances share the same database, so all of them restart, then boot into a database that is still failing over, and restart again. Readiness was the right place for that check: instances would simply stop getting traffic until the database came back.',
    skills: ['reliability'],
  }),
  flashcard({
    slug: 'card-liveness-vs-readiness',
    front: 'What does the platform do when a liveness check fails, and when a readiness check fails?',
    back: 'Failing **liveness**: restart the container. Failing **readiness**: stop sending it traffic, but keep it running.',
    explanation: 'That difference decides what each check should test: liveness checks the process itself, readiness checks whether it can serve right now.',
    skills: ['reliability'],
  }),
  outputEx({
    slug: 'output-hysteresis',
    prompt: 'A load balancer marks an instance unhealthy after 3 failed probes in a row and healthy after 2 successes in a row. Predict the printed states (H = healthy, U = unhealthy).',
    code: code`
      const results = [true, false, true, false, false, false, true, true];
      let healthy = true;
      let streak = 0;
      const states = [];
      for (const ok of results) {
        if (ok === healthy) streak = 0;
        else if (++streak >= (healthy ? 3 : 2)) {
          healthy = !healthy;
          streak = 0;
        }
        states.push(healthy ? 'H' : 'U');
      }
      console.log(states.join(''));
    `,
    hints: ['The single failure at index 1 is reset by the success after it.', 'The third consecutive failure flips the state.'],
    explanation: 'The lone failure never reaches 3 in a row. Failures at indexes 3, 4, and 5 flip the instance to unhealthy on the third. The first success after that is only a streak of 1, and the second success brings it back. Thresholds stop a single blip from moving traffic.',
  }),
  stepsEx({
    slug: 'worked-health-endpoint',
    title: 'Designing a readiness endpoint',
    prompt: 'Decide what an order service\'s `/readyz` should report.',
    steps: [
      { text: 'The service depends on Postgres (orders are stored there), Redis (a cache of product data that can be rebuilt), and a recommendations API (shown under the cart). Each check has a 300 ms timeout.',
        question: 'Which dependencies should be critical for readiness?', options: ['Only Postgres', 'Postgres and Redis', 'All three'], answer: 0 },
      { text: 'Without Postgres no order can be placed, so it is critical. Without Redis, reads are slower but correct. Without recommendations, one widget is empty. Those two are non-critical.',
        question: 'Redis answers in 800 ms. What does the endpoint return?', options: ['200 with status degraded', '503 with status fail and no body', '200 with status pass'], answer: 0 },
      { text: 'A check slower than its timeout counts as failing, with reason `timeout`. Redis is non-critical, so the response is 200 `degraded`, and the instance keeps receiving traffic. Monitoring can still alert on `degraded`.',
        question: 'Postgres fails and Redis is fine. What happens to this instance?', options: ['503: the load balancer stops sending it traffic', 'It gets restarted', '200 degraded'], answer: 0 },
      { text: 'A critical failure returns 503, so the load balancer removes the instance from rotation. It is not restarted, because readiness is not liveness. When Postgres recovers, consecutive successful probes bring it back.' },
    ],
    hints: ['Ask: can the service still do its main job without this dependency?'],
    explanation: 'Classifying dependencies as critical or optional is a product decision expressed in code. It decides whether a partial outage degrades gracefully or takes the whole service down.',
    skills: ['reliability'],
  }),
  fnEx({
    slug: 'aggregate-health',
    title: 'Aggregate dependency checks',
    prompt:
      'Export `aggregateHealth(checks, timeoutMs)` for checks `{ name, critical, ok, ms }`. A check fails if `ok` is false or `ms > timeoutMs` (reason `"timeout"` when too slow, otherwise `"error"`). Return `{ status, httpStatus, failing }`:\n\n' +
      '- `failing`: `{ name, reason }` for each failing check, in input order.\n' +
      '- Any critical failure: status `"fail"`, HTTP 503.\n' +
      '- Only non-critical failures: `"degraded"`, 200.\n' +
      '- Nothing failing: `"pass"`, 200.',
    fn: 'aggregateHealth',
    cases: [
      { args: [[{ name: 'postgres', critical: true, ok: true, ms: 12 }, { name: 'redis', critical: false, ok: true, ms: 800 }, { name: 'recs', critical: false, ok: false, ms: 40 }], 300],
        expect: { status: 'degraded', httpStatus: 200, failing: [{ name: 'redis', reason: 'timeout' }, { name: 'recs', reason: 'error' }] } },
      { args: [[{ name: 'postgres', critical: true, ok: false, ms: 5 }, { name: 'redis', critical: false, ok: true, ms: 3 }], 300], expect: { status: 'fail', httpStatus: 503, failing: [{ name: 'postgres', reason: 'error' }] } },
      { args: [[{ name: 'postgres', critical: true, ok: true, ms: 300 }], 300], expect: { status: 'pass', httpStatus: 200, failing: [] } },
      { args: [[{ name: 'postgres', critical: true, ok: true, ms: 301 }], 300], expect: { status: 'fail', httpStatus: 503, failing: [{ name: 'postgres', reason: 'timeout' }] } },
    ],
    starter: S('aggregateHealth(checks, timeoutMs)'),
    solution: code`
      export function aggregateHealth(checks, timeoutMs) {
        const fails = (c) => !c.ok || c.ms > timeoutMs;
        const failing = checks.filter(fails).map((c) => ({ name: c.name, reason: c.ms > timeoutMs ? 'timeout' : 'error' }));
        const critical = checks.some((c) => c.critical && fails(c));
        const status = critical ? 'fail' : failing.length ? 'degraded' : 'pass';
        return { status, httpStatus: critical ? 503 : 200, failing };
      }
    `,
    hints: ['Write one `fails(check)` helper and use it twice.', 'A check that took exactly `timeoutMs` is not a timeout.'],
    explanation: 'Separating "fail" from "degraded" lets the load balancer act only on what matters (503) while dashboards still show partial problems. Treating slowness as failure keeps a hung dependency from hiding behind a check that never answers.',
    skills: ['reliability'],
  }),
  codeEx({
    slug: 'health-tracker',
    title: 'Consecutive-threshold health tracking',
    prompt:
      'Export `createHealthTracker({ unhealthyAfter, healthyAfter, initial = "healthy" })` returning `{ record(ok), state(), transitions() }`:\n\n' +
      '- While healthy, count consecutive failures; reaching `unhealthyAfter` flips to `"unhealthy"`. A success resets the count.\n' +
      '- While unhealthy, count consecutive successes; reaching `healthyAfter` flips to `"healthy"`. A failure resets the count.\n' +
      '- The count restarts at 0 after each flip. `record` returns the state after the probe.\n' +
      '- `transitions()` returns a copy of the list of states flipped to, in order.',
    starter: S('createHealthTracker({ unhealthyAfter, healthyAfter, initial = "healthy" })'),
    solution: code`
      export function createHealthTracker({ unhealthyAfter, healthyAfter, initial = 'healthy' }) {
        let current = initial;
        let streak = 0;
        const flips = [];
        return {
          record(ok) {
            const healthy = current === 'healthy';
            if (ok === healthy) {
              streak = 0;
            } else {
              streak += 1;
              if (streak >= (healthy ? unhealthyAfter : healthyAfter)) {
                current = healthy ? 'unhealthy' : 'healthy';
                streak = 0;
                flips.push(current);
              }
            }
            return current;
          },
          state() {
            return current;
          },
          transitions() {
            return [...flips];
          },
        };
      }
    `,
    tests: [
      t('needs consecutive results to flip', `${has('createHealthTracker')}
        const h = mod.createHealthTracker({ unhealthyAfter: 3, healthyAfter: 2 });
        const seq = [true, false, true, false, false, false, true, true].map((ok) => h.record(ok));
        assert.deepStrictEqual(seq, ['healthy', 'healthy', 'healthy', 'healthy', 'healthy', 'unhealthy', 'unhealthy', 'healthy']);
        assert.deepStrictEqual(h.transitions(), ['unhealthy', 'healthy']);
        assert.equal(h.state(), 'healthy');`),
      t('a failure resets recovery', `${has('createHealthTracker')}
        const h = mod.createHealthTracker({ unhealthyAfter: 1, healthyAfter: 3, initial: 'unhealthy' });
        for (const ok of [true, true, false, true, true]) h.record(ok);
        assert.equal(h.state(), 'unhealthy', 'the failure restarted the success streak');
        assert.equal(h.record(true), 'healthy');
        assert.equal(h.record(false), 'unhealthy');
        const list = h.transitions(); list.push('junk');
        assert.deepStrictEqual(h.transitions(), ['healthy', 'unhealthy']);`),
      t("starting unhealthy, and transitions() returns a copy", "const t = mod.createHealthTracker({ unhealthyAfter: 2, healthyAfter: 2, initial: 'unhealthy' }); assert.equal(t.state(), 'unhealthy'); assert.equal(t.record(true), 'unhealthy'); assert.equal(t.record(false), 'unhealthy'); assert.equal(t.record(true), 'unhealthy'); assert.equal(t.record(true), 'healthy'); const tr = t.transitions(); tr.push('x'); assert.deepStrictEqual(t.transitions(), ['healthy']);"),
    ],
    hints: ['One streak counter is enough: it counts results that disagree with the current state.', 'Reset the streak whenever a result agrees with the current state, and after a flip.'],
    explanation: 'Hysteresis (different thresholds in each direction, consecutive results only) is what keeps a borderline instance from flapping in and out of rotation every few seconds. Requiring more successes to recover than failures to eject is a common, deliberately cautious choice.',
    skills: ['reliability'],
  }),
  fnEx({
    slug: 'readiness',
    title: 'Is this instance ready?',
    difficulty: 1,
    prompt:
      'Export `readiness({ now, startedAt, warmupMs, shuttingDown, deps })` where `deps` is `[{ name, critical, ok }]`. Check in order and return the first match:\n\n' +
      '1. Shutting down: `{ ready: false, reason: "shutting down" }`.\n' +
      '2. Fewer than `warmupMs` since `startedAt`: `{ ready: false, reason: "warming up" }`.\n' +
      '3. The first critical dependency that is not ok: `{ ready: false, reason: "dependency down: <name>" }`.\n' +
      '4. Otherwise `{ ready: true, reason: "ok" }`.',
    fn: 'readiness',
    cases: [
      { args: [{ now: 5000, startedAt: 0, warmupMs: 10000, shuttingDown: false, deps: [] }], expect: { ready: false, reason: 'warming up' } },
      { args: [{ now: 20000, startedAt: 0, warmupMs: 10000, shuttingDown: false, deps: [{ name: 'cache', critical: false, ok: false }, { name: 'db', critical: true, ok: false }] }], expect: { ready: false, reason: 'dependency down: db' } },
      { args: [{ now: 20000, startedAt: 0, warmupMs: 10000, shuttingDown: true, deps: [{ name: 'db', critical: true, ok: false }] }], expect: { ready: false, reason: 'shutting down' } },
      { args: [{ now: 10000, startedAt: 0, warmupMs: 10000, shuttingDown: false, deps: [{ name: 'cache', critical: false, ok: false }] }], expect: { ready: true, reason: 'ok' } },
    ],
    starter: S('readiness({ now, startedAt, warmupMs, shuttingDown, deps })'),
    solution: code`
      export function readiness({ now, startedAt, warmupMs, shuttingDown, deps }) {
        if (shuttingDown) return { ready: false, reason: 'shutting down' };
        if (now - startedAt < warmupMs) return { ready: false, reason: 'warming up' };
        const down = deps.find((d) => d.critical && !d.ok);
        if (down) return { ready: false, reason: 'dependency down: ' + down.name };
        return { ready: true, reason: 'ok' };
      }
    `,
    hints: ['Return early in the stated order.', '`find` returns the first critical dependency that is down.'],
    explanation: 'Readiness has three common reasons to say no: warming caches or connections at startup, draining at shutdown, and a critical dependency outage. Reporting the reason makes the health endpoint useful during an incident.',
    skills: ['reliability'],
  }),
  codeEx({
    slug: 'check-with-timeout',
    title: 'A health check with a timeout',
    prompt:
      'Export `async function checkWithTimeout(check, ms, sleep)`. `check` is a function that may return a value, return a promise, or throw. `sleep(ms)` returns a promise that resolves after `ms` (tests pass a fake). Resolve to the first of:\n\n' +
      '- `{ ok: true, value }` when the check succeeds,\n' +
      '- `{ ok: false, reason: "error", message }` when it throws or rejects (`message` is the error\'s message),\n' +
      '- `{ ok: false, reason: "timeout" }` when `sleep(ms)` resolves first.\n\n' +
      'Never let the returned promise reject.',
    starter: SA('checkWithTimeout(check, ms, sleep)'),
    solution: code`
      export async function checkWithTimeout(check, ms, sleep) {
        const timeout = sleep(ms).then(() => ({ ok: false, reason: 'timeout' }));
        const run = Promise.resolve()
          .then(check)
          .then(
            (value) => ({ ok: true, value }),
            (err) => ({ ok: false, reason: 'error', message: String(err?.message ?? err) }),
          );
        return Promise.race([run, timeout]);
      }
    `,
    tests: [
      t('success and errors', `${has('checkWithTimeout')}
        const never = () => new Promise(() => {});
        assert.deepStrictEqual(await mod.checkWithTimeout(async () => 'pong', 300, never), { ok: true, value: 'pong' });
        assert.deepStrictEqual(await mod.checkWithTimeout(() => 42, 300, never), { ok: true, value: 42 });
        assert.deepStrictEqual(await mod.checkWithTimeout(async () => { throw new Error('ECONNREFUSED'); }, 300, never), { ok: false, reason: 'error', message: 'ECONNREFUSED' });
        assert.deepStrictEqual(await mod.checkWithTimeout(() => { throw new Error('sync boom'); }, 300, never), { ok: false, reason: 'error', message: 'sync boom' });`),
      t('times out when sleep wins', `${has('checkWithTimeout')}
        ${DEFER}
        const timer = defer(); let asked = null;
        const sleep = (ms) => { asked = ms; return timer.promise; };
        const pending = mod.checkWithTimeout(() => new Promise(() => {}), 250, sleep);
        assert.equal(asked, 250, 'sleep is called with the timeout');
        timer.resolve();
        assert.deepStrictEqual(await pending, { ok: false, reason: 'timeout' });`),
      t('a check that finishes first wins the race', `${has('checkWithTimeout')}
        ${DEFER}
        const timer = defer(); const work = defer();
        const pending = mod.checkWithTimeout(() => work.promise, 100, () => timer.promise);
        work.resolve('fast');
        assert.deepStrictEqual(await pending, { ok: true, value: 'fast' });
        timer.resolve();`),
    ],
    hints: ['`Promise.race` settles with whichever promise settles first.', 'Start from `Promise.resolve().then(check)` so a synchronous throw becomes a rejection.', 'Turn both success and failure of the check into plain result objects, so the race never rejects.'],
    explanation: 'A health endpoint that waits forever on a hung dependency is worse than none: the probe itself times out with no explanation. Racing each check against a timer bounds the endpoint\'s latency, and injecting `sleep` keeps the test instant and deterministic.',
    skills: ['reliability', 'async-control-flow'],
  }),
  fnEx({
    slug: 'startup-budget',
    title: 'Does the startup probe allow slow boots?',
    difficulty: 1,
    prompt:
      'Export `startupBudget({ initialDelayS, periodS, failureThreshold }, bootTimesS)`. A startup probe gives an app `initialDelayS + periodS * failureThreshold` seconds before the platform kills it. Return `{ budgetS, killed }`, where `killed` counts the observed boot times (in seconds) that exceed the budget.',
    fn: 'startupBudget',
    cases: [
      { args: [{ initialDelayS: 5, periodS: 5, failureThreshold: 6 }, [12, 20, 34, 36, 41]], expect: { budgetS: 35, killed: 2 } },
      { args: [{ initialDelayS: 0, periodS: 10, failureThreshold: 30 }, [45, 90]], expect: { budgetS: 300, killed: 0 } },
      { args: [{ initialDelayS: 10, periodS: 2, failureThreshold: 3 }, [16, 17]], expect: { budgetS: 16, killed: 1 } },
    ],
    starter: S('startupBudget({ initialDelayS, periodS, failureThreshold }, bootTimesS)'),
    solution: code`
      export function startupBudget({ initialDelayS, periodS, failureThreshold }, bootTimesS) {
        const budgetS = initialDelayS + periodS * failureThreshold;
        return { budgetS, killed: bootTimesS.filter((s) => s > budgetS).length };
      }
    `,
    hints: ['Compute the budget once, then count the boots above it.'],
    explanation: 'If the budget is shorter than real boot times (say, when a cache warm-up grows), instances get killed mid-boot and the deploy never finishes. Comparing the budget with observed boot times, especially the slow tail, catches this before it becomes a crash loop.',
    skills: ['reliability'],
  }),
  parsonsEx({
    slug: 'parsons-readyz',
    title: 'A readiness handler',
    prompt: 'Arrange the lines into a `/readyz` handler: return 503 while shutting down, otherwise ping the database with a timeout and return 200 only if the ping succeeded.',
    lines: [
      'async function readyz(state, db, withTimeout) {',
      '  if (state.shuttingDown) return { status: 503, body: "draining" };',
      '  const result = await withTimeout(() => db.ping(), 300);',
      '  if (!result.ok) return { status: 503, body: result.reason };',
      '  return { status: 200, body: "ok" };',
      '}',
    ],
    distractors: ['  await db.ping();'],
    hints: ['The cheap shutdown check comes before any network call.', 'A bare `await db.ping()` could hang or throw.'],
    explanation: 'Draining instances answer 503 immediately, without touching the database. The ping runs with a timeout and its result object decides between 503 and 200. A bare `await db.ping()` (the distractor) could hang the endpoint or crash it with an exception.',
    skills: ['reliability', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-liveness-deps',
    title: 'Restart loop during a database failover',
    prompt: 'During a 90-second database failover, every instance of the service was restarted over and over, and the site stayed down for 6 minutes instead of 90 seconds. Click the line that causes the restarts.',
    code: code`
      function healthRoutes(app, db) {
        app.get('/livez', async () => {
          await db.ping();
          return { status: 200 };
        });
        app.get('/readyz', async () => {
          const ok = await db.ping().then(() => true, () => false);
          return { status: ok ? 200 : 503 };
        });
      }`,
    bugLines: [3],
    hints: ['Which probe triggers restarts?'],
    explanation: 'The liveness handler depends on the database, so a database outage fails liveness on every instance and the platform restarts them all. Liveness should only prove the process responds; remove the ping from `/livez` and leave dependency checks in `/readyz`.',
    skills: ['debugging', 'reliability'],
  }),
  fillEx({
    slug: 'fill-probe-types',
    title: 'Which probe does what?',
    mode: 'text',
    prompt: 'Fill in the probe names.',
    template: 'When a ___ probe keeps failing, the platform restarts the container. When a ___ probe fails, the load balancer stops sending traffic to the instance but leaves it running. A ___ probe gives slow-booting apps extra time before the other probes begin.',
    blanks: [['liveness', 'live'], ['readiness', 'ready'], ['startup', 'start-up', 'start up']],
    hints: ['Restart, stop routing, boot time.'],
    explanation: 'Each probe maps to one action. Picking the right one for each check (process health, ability to serve, boot progress) prevents both restart storms and traffic sent to instances that cannot handle it.',
    skills: ['reliability'],
  }),
  codeEx({
    slug: 'lb-simulation',
    title: 'Challenge: simulate a load balancer',
    difficulty: 3,
    prompt:
      'Export `simulateLoadBalancer({ instances, unhealthyAfter, healthyAfter }, ticks)`. `instances` is a list of ids, all starting healthy. Each tick is `{ probes, requests }`:\n\n' +
      '1. **Probes**: for each instance with an entry in `probes` (`true`/`false`), apply the consecutive-threshold rules (flip to unhealthy after `unhealthyAfter` failures in a row, back after `healthyAfter` successes in a row; the streak resets on an agreeing result and after a flip). Instances without an entry are unchanged.\n' +
      '2. Record the list of healthy ids (in instance order) for this tick.\n' +
      '3. **Requests**: send each of the `requests` to the next healthy instance in round-robin order. The round-robin position persists across ticks and moves past the instance just used; unhealthy instances are skipped. With no healthy instance, the request is dropped.\n\n' +
      'Return `{ served, dropped, timeline }`: `served` maps every id to its request count, `dropped` is a number, and `timeline` lists the healthy ids per tick.',
    starter: S('simulateLoadBalancer({ instances, unhealthyAfter, healthyAfter }, ticks)'),
    solution: code`
      export function simulateLoadBalancer({ instances, unhealthyAfter, healthyAfter }, ticks) {
        const st = Object.fromEntries(instances.map((id) => [id, { healthy: true, streak: 0 }]));
        const served = Object.fromEntries(instances.map((id) => [id, 0]));
        const timeline = [];
        let dropped = 0;
        let rr = 0;
        for (const tick of ticks) {
          for (const id of instances) {
            if (!(id in tick.probes)) continue;
            const s = st[id];
            if (tick.probes[id] === s.healthy) {
              s.streak = 0;
            } else {
              s.streak += 1;
              if (s.streak >= (s.healthy ? unhealthyAfter : healthyAfter)) {
                s.healthy = !s.healthy;
                s.streak = 0;
              }
            }
          }
          const healthy = instances.filter((id) => st[id].healthy);
          timeline.push(healthy);
          for (let i = 0; i < (tick.requests ?? 0); i++) {
            if (!healthy.length) {
              dropped += 1;
              continue;
            }
            for (let k = 0; k < instances.length; k++) {
              const idx = (rr + k) % instances.length;
              if (st[instances[idx]].healthy) {
                served[instances[idx]] += 1;
                rr = (idx + 1) % instances.length;
                break;
              }
            }
          }
        }
        return { served, dropped, timeline };
      }
    `,
    tests: [
      t('ejects, recovers, and drops when nothing is healthy', `${has('simulateLoadBalancer')}
        const all = (v) => ({ a: v, b: v, c: v });
        const ticks = [
          { probes: all(true), requests: 3 },
          { probes: { a: true, b: false, c: true }, requests: 3 },
          { probes: { a: true, b: false, c: true }, requests: 4 },
          { probes: all(true), requests: 2 },
          { probes: all(true), requests: 3 },
          { probes: all(false), requests: 2 },
          { probes: all(false), requests: 5 },
        ];
        const out = mod.simulateLoadBalancer({ instances: ['a', 'b', 'c'], unhealthyAfter: 2, healthyAfter: 2 }, ticks);
        assert.deepStrictEqual(out.timeline, [['a', 'b', 'c'], ['a', 'b', 'c'], ['a', 'c'], ['a', 'c'], ['a', 'b', 'c'], ['a', 'b', 'c'], []]);
        assert.deepStrictEqual(out.served, { a: 7, b: 4, c: 6 });
        assert.equal(out.dropped, 5);`),
      t('missing probes leave state unchanged', `${has('simulateLoadBalancer')}
        const out = mod.simulateLoadBalancer({ instances: ['x', 'y'], unhealthyAfter: 1, healthyAfter: 1 }, [
          { probes: { x: false }, requests: 3 },
          { probes: {}, requests: 2 },
          { probes: { x: true }, requests: 2 },
        ]);
        assert.deepStrictEqual(out.timeline, [['y'], ['y'], ['x', 'y']]);
        assert.deepStrictEqual(out.served, { x: 1, y: 6 });
        assert.equal(out.dropped, 0);`),
      t("no healthy instance drops requests; an unprobed instance keeps its state", "const r = mod.simulateLoadBalancer({ instances: ['a', 'b'], unhealthyAfter: 1, healthyAfter: 1 }, [{ probes: { a: false, b: false }, requests: 2 }, { probes: { a: true }, requests: 3 }]); assert.deepStrictEqual(r, { served: { a: 3, b: 0 }, dropped: 2, timeline: [[], ['a']] });"),
    ],
    hints: ['Keep `{ healthy, streak }` per instance and apply all probes before routing any requests.', 'For round-robin, scan forward from the current position for the next healthy instance, then move the position just past it.'],
    explanation: 'This combines hysteresis with routing: an instance is only ejected after consecutive failures, traffic shifts to the survivors, and it returns gradually. The final ticks show why health checks are not a substitute for capacity: when every instance fails, requests are dropped no matter how smart the balancer is.',
    skills: ['reliability', 'scalability'],
  }),
  fnEx({
    slug: 'outage-windows',
    title: 'When was an instance out of rotation?',
    reviewOf: ref(M, 'health-checks', 'lb-simulation'),
    prompt:
      'Export `outageWindows(samples, unhealthyAfter, healthyAfter)` for one instance\'s probe history `[{ at, ok }]` (in time order). Apply the consecutive-threshold rules starting healthy. Return the windows when it was considered unhealthy: `{ from, to }` where `from` is the `at` of the probe that flipped it to unhealthy and `to` is the `at` of the probe that flipped it back, or `null` if it never recovered.',
    fn: 'outageWindows',
    cases: [
      { args: [[{ at: 0, ok: true }, { at: 10, ok: false }, { at: 20, ok: false }, { at: 30, ok: false }, { at: 40, ok: true }, { at: 50, ok: true }, { at: 60, ok: false }], 2, 2], expect: [{ from: 20, to: 50 }] },
      { args: [[{ at: 0, ok: false }, { at: 5, ok: true }, { at: 10, ok: false }, { at: 15, ok: true }, { at: 20, ok: false }], 1, 2], expect: [{ from: 0, to: null }] },
      { args: [[{ at: 0, ok: false }, { at: 1, ok: true }, { at: 2, ok: false }, { at: 3, ok: true }], 1, 1], expect: [{ from: 0, to: 1 }, { from: 2, to: 3 }] },
      { args: [[], 3, 2], expect: [] },
    ],
    starter: S('outageWindows(samples, unhealthyAfter, healthyAfter)'),
    solution: code`
      export function outageWindows(samples, unhealthyAfter, healthyAfter) {
        let healthy = true;
        let streak = 0;
        const windows = [];
        for (const { at, ok } of samples) {
          if (ok === healthy) {
            streak = 0;
            continue;
          }
          streak += 1;
          if (streak >= (healthy ? unhealthyAfter : healthyAfter)) {
            healthy = !healthy;
            streak = 0;
            if (!healthy) windows.push({ from: at, to: null });
            else windows[windows.length - 1].to = at;
          }
        }
        return windows;
      }
    `,
    hints: ['Reuse the tracker logic; open a window on a flip to unhealthy and close it on a flip back.', "Push `{ from: at, to: null }` when the instance flips to unhealthy and set `to` on the last window when it flips back. A window still open at the end keeps `to: null`."],
    explanation: 'Outage windows from the balancer\'s point of view are what users actually felt for that instance. Comparing them with the raw probe failures shows how much the thresholds delay both ejection and recovery.',
    skills: ['reliability', 'observability'],
  }),
]);

// ---------- Lesson 2: rolling, blue-green, and canary ----------

const rollouts = lesson('rollout-strategies', 'Rolling, blue-green, and canary deploys', `
## Replacing running code without downtime

The simplest deploy, **recreate**, stops every old instance and starts new ones. It is easy and causes an outage. Three strategies avoid that:

- **Rolling**: replace instances a few at a time. Two knobs control it. \`maxSurge\` is how many *extra* instances may exist during the rollout; \`maxUnavailable\` is how many below the desired count you can drop to. \`maxSurge: 1, maxUnavailable: 0\` never loses capacity but needs room for one extra instance.
- **Blue-green**: run a full second environment (green) next to the live one (blue), deploy and test there, then switch the router. Rollback is another switch, which takes seconds, because blue is still running.
- **Canary**: send a small share of traffic (1%, then 5%, then 25%...) to the new version, compare its error rate and latency with the old version, and promote or roll back based on the numbers.

All three run **two versions at once** for a while, so the versions must be compatible: the database schema must work for both, and so must message formats and caches. Schema changes use **expand and contract**: first add new columns (old code ignores them), deploy code that uses them, and only later drop the old columns once no running version needs them.

### Worked example: one rolling step

\`\`\`js
// replicas 3, maxSurge 1, maxUnavailable 0, state { old: 3, new: 0 }
const add = Math.min(replicas - state.new, replicas + maxSurge - (state.old + state.new)); // 1
state.new += add;                                                                          // { old: 3, new: 1 }
const remove = Math.min(state.old, state.old + state.new - (replicas - maxUnavailable));   // 1
state.old -= remove;                                                                       // { old: 2, new: 1 }
\`\`\`

The surge budget allows one extra instance, so one new instance starts. Once it is ready, there are 4 available and at least 3 must stay, so one old instance can stop. Repeating this reaches \`{ old: 0, new: 3 }\` in three steps, never below 3 available. Everything in this lesson simulates instances and routers as plain data.

### Common mistakes

- Terminating an old instance **before** its replacement is ready, quietly turning a zero-downtime config into a capacity dip.
- Renaming or dropping a column in the same deploy that stops using it, which breaks the old version still running mid-rollout.
- Judging a canary on too few requests; 3 errors in 50 requests is noise or disaster depending on luck.
- Blue-green without a smoke test on green before switching, so the "safe" switch sends everyone to a broken build.
`, [
  quiz({
    slug: 'quiz-blue-green-rollback',
    prompt: 'Why is rolling back a blue-green deploy usually so fast?',
    options: [
      'The previous version is still running in the other environment, so rollback is just switching the router back',
      'Blue-green deploys skip the build step entirely',
      'The database automatically reverts to the previous schema',
      'Rollbacks only affect a small percentage of users',
    ],
    answer: 0,
    hints: ['What happens to blue after traffic moves to green?'],
    explanation: 'After the switch, blue keeps running with the old version. If green misbehaves, pointing the router back takes seconds and needs no rebuild or redeploy. The cost is running two full environments, and the database still has to be compatible with both.',
  }),
  flashcard({
    slug: 'card-surge-unavailable',
    front: 'In a rolling deploy, what do `maxSurge` and `maxUnavailable` control?',
    back: '`maxSurge`: how many instances above the desired count may exist during the rollout. `maxUnavailable`: how many below the desired count you may drop to. Both 0 means the rollout cannot make progress.',
    explanation: 'Surge trades extra resources for safety; unavailability trades capacity for speed when resources are tight.',
  }),
  outputEx({
    slug: 'output-rolling-steps',
    prompt: 'This loop models a rolling deploy with 3 replicas, one surge instance, and no unavailability. Predict the output.',
    code: code`
      let old = 3;
      let fresh = 0;
      while (old > 0) {
        fresh += 1;
        console.log('start new -> total ' + (old + fresh));
        old -= 1;
        console.log('stop old  -> old ' + old + ', new ' + fresh);
      }
    `,
    hints: ['Each round starts one new instance before stopping one old one.'],
    explanation: 'The total peaks at 4 (one surge instance) right after each new instance starts and returns to 3 after an old one stops. Capacity never drops below 3, which is exactly what `maxSurge: 1, maxUnavailable: 0` promises.',
  }),
  stepsEx({
    slug: 'worked-canary-decision',
    title: 'Reading a canary',
    prompt: 'Decide whether to promote a canary using real numbers.',
    steps: [
      { text: 'Baseline (old version): 10,000 requests, 50 errors (0.5%), p95 latency 200 ms. Canary at 5% traffic: 120 requests, 2 errors, p95 230 ms. Policy: at least 200 canary requests; roll back if the error rate rises by more than 1 percentage point or p95 exceeds 1.2× baseline.',
        question: 'What is the right call right now?', options: ['Wait for more requests', 'Roll back: 1.7% errors', 'Promote: latency is within 1.2×'], answer: 0 },
      { text: '120 requests is below the 200 minimum. With so few, 2 errors could easily be noise. Ten minutes later the canary has 600 requests, 6 errors (1.0%), p95 250 ms.',
        question: 'Does the error rate breach the policy?', options: ['No: 1.0% is only 0.5 points above 0.5%', 'Yes: it doubled', 'Cannot tell without p99'], answer: 0 },
      { text: 'The rule is about absolute increase: 1.0% - 0.5% = 0.5 points, under the 1-point limit. Doubling sounds alarming, but on tiny rates relative changes swing wildly.',
        question: 'What about latency?', options: ['Breach: 250 ms is above 240 ms (1.2 × 200)', 'Fine: 250 ms is under 300 ms', 'Latency is not part of the rollback policy'], answer: 0 },
      { text: '1.2 × 200 ms = 240 ms, and 250 ms exceeds it. Verdict: **roll back** and investigate the latency regression. The canary did its job: only 5% of users saw slower responses, for a few minutes.' },
    ],
    hints: ['Check the sample size before anything else.'],
    explanation: 'A canary decision is a small statistics problem: enough samples first, then compare against thresholds written down in advance. Fixed rules prevent "it looks fine to me" promotions during a stressful deploy.',
    skills: ['deployment', 'observability'],
  }),
  codeEx({
    slug: 'rolling-plan',
    title: 'Plan a rolling deploy',
    reviewOf: ref(M, 'rollout-strategies', 'simulate-rolling-deploy'),
    prompt:
      'Export `rollingPlan(replicas, maxSurge, maxUnavailable)`. Start at `{ old: replicas, new: 0 }` and assume new instances are ready immediately. Repeat until `old` is 0 and `new` is `replicas`:\n\n' +
      '1. `add = min(replicas - new, replicas + maxSurge - (old + new))`; start that many new instances.\n' +
      '2. `remove = min(old, (old + new) - (replicas - maxUnavailable))`; stop that many old ones.\n' +
      '3. Record the state.\n\n' +
      'Return the list of states including the starting one. If a step can neither add nor remove, throw an `Error` (the settings make progress impossible).',
    starter: S('rollingPlan(replicas, maxSurge, maxUnavailable)'),
    solution: code`
      export function rollingPlan(replicas, maxSurge, maxUnavailable) {
        let old = replicas;
        let fresh = 0;
        const steps = [{ old, new: fresh }];
        while (old > 0 || fresh < replicas) {
          const add = Math.max(0, Math.min(replicas - fresh, replicas + maxSurge - (old + fresh)));
          fresh += add;
          const remove = Math.max(0, Math.min(old, old + fresh - (replicas - maxUnavailable)));
          old -= remove;
          if (add === 0 && remove === 0) throw new Error('rollout cannot make progress');
          steps.push({ old, new: fresh });
        }
        return steps;
      }
    `,
    tests: [
      t('surge without unavailability', `${has('rollingPlan')}
        assert.deepStrictEqual(mod.rollingPlan(3, 1, 0), [{ old: 3, new: 0 }, { old: 2, new: 1 }, { old: 1, new: 2 }, { old: 0, new: 3 }]);`),
      t('unavailability without surge', `${has('rollingPlan')}
        assert.deepStrictEqual(mod.rollingPlan(3, 0, 1), [{ old: 3, new: 0 }, { old: 2, new: 0 }, { old: 1, new: 1 }, { old: 0, new: 2 }, { old: 0, new: 3 }]);`),
      t('bigger steps and impossible settings', `${has('rollingPlan')}
        assert.deepStrictEqual(mod.rollingPlan(4, 2, 1), [{ old: 4, new: 0 }, { old: 1, new: 2 }, { old: 0, new: 4 }]);
        assert.deepStrictEqual(mod.rollingPlan(2, 2, 0), [{ old: 2, new: 0 }, { old: 0, new: 2 }]);
        assert.throws(() => mod.rollingPlan(3, 0, 0));`),
    ],
    hints: ['Track `old` and `new` as two numbers and push a copy after each step.', 'If both `add` and `remove` are 0, the loop would spin forever.'],
    explanation: 'The two formulas are the whole rolling-update contract: never exceed `replicas + maxSurge` instances, never drop below `replicas - maxUnavailable` available. Seeing the steps makes trade-offs concrete: surge keeps capacity, unavailability saves resources, and larger values finish in fewer steps.',
    skills: ['deployment'],
  }),
  codeEx({
    slug: 'blue-green',
    title: 'A blue-green switch',
    prompt:
      'Export `createBlueGreen({ version })`. Blue starts live with `version`; green is idle with `null`. Methods:\n\n' +
      '- `deploy(v)`: put `v` on the idle color; stage becomes `"staged"`. This also discards the rollback target.\n' +
      '- `smokeTest(ok)`: only from `"staged"` (otherwise throw); stage becomes `"verified"` or `"failed"`.\n' +
      '- `switchTraffic()`: only from `"verified"` (otherwise throw). The idle color becomes live, stage becomes `"live"`, and rollback becomes possible.\n' +
      '- `rollback()`: if possible, make the other color live again and set stage `"rolled-back"`; rollback is then no longer possible. Otherwise throw.\n' +
      '- `status()`: `{ live, liveVersion, idle, idleVersion, stage }`. The initial stage is `"live"`.',
    starter: S('createBlueGreen({ version })'),
    solution: code`
      export function createBlueGreen({ version }) {
        const versions = { blue: version, green: null };
        let live = 'blue';
        let stage = 'live';
        let canRollback = false;
        const idle = () => (live === 'blue' ? 'green' : 'blue');
        return {
          deploy(v) {
            versions[idle()] = v;
            stage = 'staged';
            canRollback = false;
          },
          smokeTest(ok) {
            if (stage !== 'staged') throw new Error('nothing staged to test');
            stage = ok ? 'verified' : 'failed';
          },
          switchTraffic() {
            if (stage !== 'verified') throw new Error('idle environment is not verified');
            live = idle();
            stage = 'live';
            canRollback = true;
          },
          rollback() {
            if (!canRollback) throw new Error('nothing to roll back to');
            live = idle();
            stage = 'rolled-back';
            canRollback = false;
          },
          status() {
            return { live, liveVersion: versions[live], idle: idle(), idleVersion: versions[idle()], stage };
          },
        };
      }
    `,
    tests: [
      t('deploy, verify, switch, roll back', `${has('createBlueGreen')}
        const bg = mod.createBlueGreen({ version: 'v1' });
        assert.deepStrictEqual(bg.status(), { live: 'blue', liveVersion: 'v1', idle: 'green', idleVersion: null, stage: 'live' });
        assert.throws(() => bg.switchTraffic());
        bg.deploy('v2');
        assert.throws(() => bg.switchTraffic(), 'not verified yet');
        bg.smokeTest(true);
        bg.switchTraffic();
        assert.deepStrictEqual(bg.status(), { live: 'green', liveVersion: 'v2', idle: 'blue', idleVersion: 'v1', stage: 'live' });
        bg.rollback();
        assert.deepStrictEqual(bg.status(), { live: 'blue', liveVersion: 'v1', idle: 'green', idleVersion: 'v2', stage: 'rolled-back' });
        assert.throws(() => bg.rollback());`),
      t('failed smoke tests block the switch', `${has('createBlueGreen')}
        const bg = mod.createBlueGreen({ version: 'v1' });
        assert.throws(() => bg.smokeTest(true), 'nothing staged');
        bg.deploy('v2'); bg.smokeTest(false);
        assert.equal(bg.status().stage, 'failed');
        assert.throws(() => bg.switchTraffic());
        bg.deploy('v3'); bg.smokeTest(true); bg.switchTraffic();
        assert.equal(bg.status().liveVersion, 'v3');
        bg.deploy('v4');
        assert.throws(() => bg.rollback(), 'deploying over the old color removes the rollback target');
        assert.equal(bg.status().idleVersion, 'v4');`),
      t("guards, a failed smoke test, and a single rollback", "const bg = mod.createBlueGreen({ version: 'v1' }); assert.throws(() => bg.smokeTest(true)); assert.throws(() => bg.rollback()); bg.deploy('v2'); assert.throws(() => bg.switchTraffic()); bg.smokeTest(false); assert.equal(bg.status().stage, 'failed'); assert.throws(() => bg.switchTraffic()); bg.deploy('v3'); bg.smokeTest(true); bg.switchTraffic(); assert.deepStrictEqual(bg.status(), { live: 'green', liveVersion: 'v3', idle: 'blue', idleVersion: 'v1', stage: 'live' }); bg.rollback(); assert.deepStrictEqual(bg.status(), { live: 'blue', liveVersion: 'v1', idle: 'green', idleVersion: 'v3', stage: 'rolled-back' }); assert.throws(() => bg.rollback());"),
    ],
    hints: ['Derive the idle color from the live one instead of storing both.', 'Track whether a rollback target exists with a boolean that `switchTraffic` sets and `deploy` and `rollback` clear.'],
    explanation: 'The state machine encodes the safety rules: no switch without a passing smoke test, and rollback only while the previous version still sits on the idle color. Deploying the next version overwrites that color, which is why teams keep it untouched until they trust the new release.',
  }),
  fnEx({
    slug: 'canary-verdict',
    title: 'Promote, wait, or roll back?',
    prompt:
      'Export `canaryVerdict(baseline, canary, { maxErrorRateIncrease, maxLatencyRatio, minRequests })`. Each side is `{ requests, errors, p95Ms }`.\n\n' +
      '- If `canary.requests < minRequests`: `{ verdict: "wait", reasons: ["need <min> requests, have <n>"] }`.\n' +
      '- Otherwise collect reasons: if the canary error rate minus the baseline rate exceeds `maxErrorRateIncrease`, add `"error rate <c> vs <b>"` with both rates as percentages with 2 decimals (`"4.00%"`). If `canary.p95Ms > baseline.p95Ms * maxLatencyRatio`, add `"p95 <c>ms vs <b>ms"`.\n' +
      '- Any reasons: verdict `"rollback"`; none: `"promote"` with `reasons: []`.',
    fn: 'canaryVerdict',
    cases: [
      { args: [{ requests: 10000, errors: 50, p95Ms: 200 }, { requests: 500, errors: 20, p95Ms: 210 }, { maxErrorRateIncrease: 0.01, maxLatencyRatio: 1.2, minRequests: 200 }], expect: { verdict: 'rollback', reasons: ['error rate 4.00% vs 0.50%'] } },
      { args: [{ requests: 10000, errors: 50, p95Ms: 200 }, { requests: 100, errors: 0, p95Ms: 190 }, { maxErrorRateIncrease: 0.01, maxLatencyRatio: 1.2, minRequests: 200 }], expect: { verdict: 'wait', reasons: ['need 200 requests, have 100'] } },
      { args: [{ requests: 10000, errors: 50, p95Ms: 200 }, { requests: 1000, errors: 6, p95Ms: 260 }, { maxErrorRateIncrease: 0.01, maxLatencyRatio: 1.2, minRequests: 200 }], expect: { verdict: 'rollback', reasons: ['p95 260ms vs 200ms'] } },
      { args: [{ requests: 10000, errors: 50, p95Ms: 200 }, { requests: 1000, errors: 7, p95Ms: 230 }, { maxErrorRateIncrease: 0.01, maxLatencyRatio: 1.2, minRequests: 200 }], expect: { verdict: 'promote', reasons: [] } },
      { args: [{ requests: 10000, errors: 50, p95Ms: 200 }, { requests: 400, errors: 40, p95Ms: 500 }, { maxErrorRateIncrease: 0.01, maxLatencyRatio: 1.2, minRequests: 200 }], expect: { verdict: 'rollback', reasons: ['error rate 10.00% vs 0.50%', 'p95 500ms vs 200ms'] } },
    ],
    starter: S('canaryVerdict(baseline, canary, { maxErrorRateIncrease, maxLatencyRatio, minRequests })'),
    solution: code`
      const pct = (x) => (x * 100).toFixed(2) + '%';

      export function canaryVerdict(baseline, canary, { maxErrorRateIncrease, maxLatencyRatio, minRequests }) {
        if (canary.requests < minRequests) return { verdict: 'wait', reasons: ['need ' + minRequests + ' requests, have ' + canary.requests] };
        const base = baseline.requests ? baseline.errors / baseline.requests : 0;
        const rate = canary.errors / canary.requests;
        const reasons = [];
        if (rate - base > maxErrorRateIncrease) reasons.push('error rate ' + pct(rate) + ' vs ' + pct(base));
        if (canary.p95Ms > baseline.p95Ms * maxLatencyRatio) reasons.push('p95 ' + canary.p95Ms + 'ms vs ' + baseline.p95Ms + 'ms');
        return { verdict: reasons.length ? 'rollback' : 'promote', reasons };
      }
    `,
    hints: ['Check the sample size first and return early.', 'Compare the absolute difference of the two rates, not their ratio.'],
    explanation: 'Automated canary analysis is this function plus a loop. Writing thresholds down before the deploy removes judgment calls under pressure, and the reasons list tells the on-call engineer exactly why a rollout stopped.',
    skills: ['deployment', 'observability'],
  }),
  fnEx({
    slug: 'next-canary-weight',
    title: 'Step the canary weight',
    difficulty: 1,
    prompt:
      'Export `nextCanaryWeight(current, verdict, steps = [1, 5, 25, 50, 100])`. For `"promote"`, return the first step greater than `current` (stay at `current` if none). For `"rollback"`, return `0`. For `"wait"`, return `current`.',
    fn: 'nextCanaryWeight',
    cases: [
      { args: [0, 'promote'], expect: 1 },
      { args: [5, 'promote'], expect: 25 },
      { args: [50, 'promote', [10, 50, 100]], expect: 100 },
      { args: [100, 'promote'], expect: 100 },
      { args: [25, 'rollback'], expect: 0 },
      { args: [25, 'wait'], expect: 25 },
    ],
    starter: S('nextCanaryWeight(current, verdict, steps = [1, 5, 25, 50, 100])'),
    solution: code`
      export function nextCanaryWeight(current, verdict, steps = [1, 5, 25, 50, 100]) {
        if (verdict === 'rollback') return 0;
        if (verdict === 'wait') return current;
        return steps.find((s) => s > current) ?? current;
      }
    `,
    hints: ['`find` returns `undefined` when nothing matches; `??` supplies the fallback.'],
    explanation: 'Progressive steps limit the blast radius: at 1% a bad release hurts few users, and each later step only happens after the previous one looked healthy. Rollback goes straight to 0, never back one step.',
    skills: ['deployment'],
  }),
  fnEx({
    slug: 'check-migration',
    title: 'Is this migration safe mid-rollout?',
    prompt:
      'During a rolling deploy, the old and new app versions run against the migrated schema at the same time. Export `checkMigration({ schema, oldApp, newApp, migration })`. `schema` lists column names, each app is `{ version, uses }`, and `migration` is `{ adds, drops }`. Build the problem list in this order:\n\n' +
      '1. `"column <c> already exists"` for each add already in the schema.\n' +
      '2. `"column <c> does not exist"` for each drop not in the schema.\n' +
      '3. Compute the new schema (schema plus adds, minus drops). For the old app, then the new app, add `"<version> needs column <c>"` for each used column missing from it.\n\n' +
      'Return `{ ok, schema, problems }` with the new schema sorted and `ok` true when there are no problems.',
    fn: 'checkMigration',
    cases: [
      { args: [{ schema: ['id', 'name', 'email'], oldApp: { version: 'v1', uses: ['id', 'name'] }, newApp: { version: 'v2', uses: ['id', 'full_name'] }, migration: { adds: ['full_name'], drops: ['name'] } }],
        expect: { ok: false, schema: ['email', 'full_name', 'id'], problems: ['v1 needs column name'] } },
      { args: [{ schema: ['id', 'name', 'email'], oldApp: { version: 'v1', uses: ['id', 'name'] }, newApp: { version: 'v2', uses: ['id', 'name', 'full_name'] }, migration: { adds: ['full_name'], drops: [] } }],
        expect: { ok: true, schema: ['email', 'full_name', 'id', 'name'], problems: [] } },
      { args: [{ schema: ['email', 'full_name', 'id', 'name'], oldApp: { version: 'v2', uses: ['id', 'name', 'full_name'] }, newApp: { version: 'v3', uses: ['id', 'full_name'] }, migration: { adds: [], drops: ['name'] } }],
        expect: { ok: false, schema: ['email', 'full_name', 'id'], problems: ['v2 needs column name'] } },
      { args: [{ schema: ['id', 'full_name'], oldApp: { version: 'v3', uses: ['id', 'full_name'] }, newApp: { version: 'v4', uses: ['id', 'full_name'] }, migration: { adds: ['id'], drops: ['nickname'] } }],
        expect: { ok: false, schema: ['full_name', 'id'], problems: ['column id already exists', 'column nickname does not exist'] } },
    ],
    starter: S('checkMigration({ schema, oldApp, newApp, migration })'),
    solution: code`
      export function checkMigration({ schema, oldApp, newApp, migration }) {
        const problems = [];
        for (const c of migration.adds) if (schema.includes(c)) problems.push('column ' + c + ' already exists');
        for (const c of migration.drops) if (!schema.includes(c)) problems.push('column ' + c + ' does not exist');
        const next = new Set([...schema, ...migration.adds]);
        for (const c of migration.drops) next.delete(c);
        for (const app of [oldApp, newApp]) {
          for (const c of app.uses) if (!next.has(c)) problems.push(app.version + ' needs column ' + c);
        }
        return { ok: problems.length === 0, schema: [...next].sort(), problems };
      }
    `,
    hints: ['A `Set` makes adding and removing columns easy.', 'Check both app versions against the schema after the migration.'],
    explanation: 'The first case is a rename done in one step: v1 is still running and needs `name`. The fix is expand and contract: add `full_name` first (case 2), deploy code that writes both, backfill, and drop `name` only once no running version uses it. Case 3 shows that the contract step is still unsafe while v2 runs.',
    skills: ['deployment', 'schema-design'],
  }),
  parsonsEx({
    slug: 'parsons-switch-traffic',
    title: 'Switch the router',
    prompt: 'Arrange the lines into `switchTraffic(router, env)`: refuse unless the idle environment is verified, then make it live, keep the old live color as the new idle (for rollback), and return the old color.',
    lines: [
      'function switchTraffic(router, env) {',
      "  if (env.stage !== 'verified') {",
      "    throw new Error('smoke tests have not passed');",
      '  }',
      '  const previous = router.live;',
      '  router.live = env.idle;',
      '  env.idle = previous;',
      '  return previous;',
      '}',
    ],
    distractors: ['  router.live = previous;'],
    hints: ['Save the current live color before overwriting it.'],
    explanation: 'This is a swap, so the old value must be saved before `router.live` changes. Keeping the old color as idle is what makes rollback a single switch. The distractor would leave traffic exactly where it was.',
  }),
  spotEx({
    slug: 'spot-terminate-first',
    title: 'Capacity dips during rollouts',
    prompt: 'The rollout is configured with `maxUnavailable: 0`, yet during each step the service runs one instance short and its error rate spikes for about 20 seconds (the boot time of a new instance). Click the line that causes it.',
    code: code`
      async function rollingStep(pool, version) {
        const oldest = pool.oldest();
        await pool.terminate(oldest);
        const fresh = await pool.start(version);
        await fresh.waitUntilReady();
        return fresh;
      }`,
    bugLines: [3],
    hints: ['When is the replacement ready, compared to when the old instance stops?'],
    explanation: 'The old instance is terminated before the new one even starts, so for the whole boot time there is one instance fewer than desired. Terminate after `waitUntilReady()` resolves; that ordering is what `maxUnavailable: 0` with a surge of 1 means.',
    skills: ['debugging', 'deployment'],
  }),
  matchEx({
    slug: 'match-rollout-strategies',
    prompt: 'Match each deployment strategy with its defining trait.',
    pairs: [
      ['Recreate', 'Stops everything, then starts the new version; simple but causes downtime'],
      ['Rolling', 'Replaces instances a few at a time within surge and unavailability limits'],
      ['Blue-green', 'Runs a full second environment and switches the router in one move'],
      ['Canary', 'Sends a small share of traffic to the new version and compares metrics'],
      ['Feature flag', 'Ships code turned off and enables it per user without redeploying'],
    ],
    hints: ['Which strategy needs twice the infrastructure?'],
    explanation: 'Each strategy trades cost and complexity for safety. Feature flags complement all of them by separating "deployed" from "released".',
  }),
  fnEx({
    slug: 'weighted-round-robin',
    title: 'Smooth weighted traffic split',
    prompt:
      'Load balancers split traffic between versions by weight without long runs of one backend. Export `weightedRoundRobin(weights, n)` implementing smooth weighted round-robin. Keep a `current` score per backend (starting at 0). For each of `n` picks:\n\n' +
      '1. Add each backend\'s weight to its score.\n' +
      '2. Pick the backend with the highest score (the first in `weights` order on ties).\n' +
      '3. Subtract the total weight from the picked backend\'s score.\n\n' +
      'Return the list of picked names.',
    fn: 'weightedRoundRobin',
    cases: [
      { args: [{ a: 5, b: 1, c: 1 }, 7], expect: ['a', 'a', 'b', 'a', 'c', 'a', 'a'] },
      { args: [{ blue: 9, green: 1 }, 10], expect: ['blue', 'blue', 'blue', 'blue', 'blue', 'green', 'blue', 'blue', 'blue', 'blue'] },
      { args: [{ old: 1, new: 1 }, 4], expect: ['old', 'new', 'old', 'new'] },
      { args: [{ a: 1, b: 0 }, 3], expect: ['a', 'a', 'a'] },
    ],
    starter: S('weightedRoundRobin(weights, n)'),
    solution: code`
      export function weightedRoundRobin(weights, n) {
        const names = Object.keys(weights);
        const total = names.reduce((sum, k) => sum + weights[k], 0);
        const current = Object.fromEntries(names.map((k) => [k, 0]));
        const picks = [];
        for (let i = 0; i < n; i++) {
          let best = names[0];
          for (const k of names) {
            current[k] += weights[k];
          }
          for (const k of names) if (current[k] > current[best]) best = k;
          current[best] -= total;
          picks.push(best);
        }
        return picks;
      }
    `,
    hints: ['Update every score first, then pick the maximum with `>` so ties keep the earlier backend.', "After picking, subtract the total of all weights from the winner's score only. With weights `{ a: 5, b: 1 }` the picks spread out (`a a a b a a`), instead of five `a` in a row."],
    explanation: 'This is the algorithm nginx uses for weighted upstreams. Over each cycle every backend gets exactly its share, and the picks are spread out, so a 10% canary sees a steady trickle instead of a burst of ten requests in a row.',
    skills: ['deployment', 'scalability'],
  }),
  codeEx({
    slug: 'simulate-rolling-deploy',
    title: 'Challenge: a rolling deploy that can roll back',
    difficulty: 3,
    prompt:
      'Export `simulateRollingDeploy({ replicas, maxSurge, maxUnavailable, newHealthy })`. Follow the `rollingPlan` step rules, but new instances are started one at a time and checked: `newHealthy(i)` says whether the i-th new instance started (0-based, counting every start) passes readiness.\n\n' +
      '- In each step, compute `add` as before and start that many instances. A healthy one increases `new`.\n' +
      '- If an instance is unhealthy, stop immediately: push `{ old: replicas, new: 0 }` (old capacity restored, new instances removed) and return `{ outcome: "rolled-back", failedPod: i, steps }`.\n' +
      '- Otherwise compute `remove` as before, stop that many old instances, and push the state.\n' +
      '- If a step can neither add nor remove, throw an `Error`.\n\n' +
      'On success return `{ outcome: "complete", failedPod: null, steps }`. `steps` always starts with `{ old: replicas, new: 0 }`.',
    starter: S('simulateRollingDeploy({ replicas, maxSurge, maxUnavailable, newHealthy })'),
    solution: code`
      export function simulateRollingDeploy({ replicas, maxSurge, maxUnavailable, newHealthy }) {
        let old = replicas;
        let fresh = 0;
        let started = 0;
        const steps = [{ old, new: fresh }];
        while (old > 0 || fresh < replicas) {
          const add = Math.max(0, Math.min(replicas - fresh, replicas + maxSurge - (old + fresh)));
          for (let k = 0; k < add; k++) {
            const i = started++;
            if (!newHealthy(i)) {
              steps.push({ old: replicas, new: 0 });
              return { outcome: 'rolled-back', failedPod: i, steps };
            }
            fresh += 1;
          }
          const remove = Math.max(0, Math.min(old, old + fresh - (replicas - maxUnavailable)));
          old -= remove;
          if (add === 0 && remove === 0) throw new Error('rollout cannot make progress');
          steps.push({ old, new: fresh });
        }
        return { outcome: 'complete', failedPod: null, steps };
      }
    `,
    tests: [
      t('a healthy rollout completes', `${has('simulateRollingDeploy')}
        const seen = [];
        const out = mod.simulateRollingDeploy({ replicas: 3, maxSurge: 1, maxUnavailable: 0, newHealthy: (i) => { seen.push(i); return true; } });
        assert.deepStrictEqual(out, { outcome: 'complete', failedPod: null, steps: [{ old: 3, new: 0 }, { old: 2, new: 1 }, { old: 1, new: 2 }, { old: 0, new: 3 }] });
        assert.deepStrictEqual(seen, [0, 1, 2], 'each new instance is checked once');`),
      t('an unhealthy instance rolls the deploy back', `${has('simulateRollingDeploy')}
        const out = mod.simulateRollingDeploy({ replicas: 3, maxSurge: 1, maxUnavailable: 0, newHealthy: (i) => i !== 1 });
        assert.deepStrictEqual(out, { outcome: 'rolled-back', failedPod: 1, steps: [{ old: 3, new: 0 }, { old: 2, new: 1 }, { old: 3, new: 0 }] });
        const big = mod.simulateRollingDeploy({ replicas: 4, maxSurge: 2, maxUnavailable: 1, newHealthy: (i) => i < 3 });
        assert.deepStrictEqual(big, { outcome: 'rolled-back', failedPod: 3, steps: [{ old: 4, new: 0 }, { old: 1, new: 2 }, { old: 4, new: 0 }] });`),
      t('impossible settings throw', `${has('simulateRollingDeploy')}
        assert.throws(() => mod.simulateRollingDeploy({ replicas: 2, maxSurge: 0, maxUnavailable: 0, newHealthy: () => true }));
        const first = mod.simulateRollingDeploy({ replicas: 2, maxSurge: 0, maxUnavailable: 1, newHealthy: (i) => i > 0 });
        assert.deepStrictEqual(first, { outcome: 'rolled-back', failedPod: 0, steps: [{ old: 2, new: 0 }, { old: 1, new: 0 }, { old: 2, new: 0 }] });`),
    ],
    hints: ['Start from your rolling plan loop and replace `fresh += add` with a loop that checks each new instance.', 'Keep a counter of every instance started so `newHealthy` gets a unique index.'],
    explanation: 'Real rollouts gate each step on readiness: a new instance that never becomes ready halts the rollout before it replaces more old capacity. Restoring the old version immediately keeps the blast radius to the instances started so far. In the last test, `maxUnavailable: 1` removed an old instance before any new one existed, which is why that setting trades safety for speed.',
    skills: ['deployment', 'reliability'],
  }),
]);

export default module_(M, 'Health Checks & Zero-Downtime Deploys', [health, rollouts]);
