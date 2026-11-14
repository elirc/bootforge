// Code design module (wave 15, B CUT): the dependency-injection, adapter/facade, strategy/observer and
// state-machine lessons, copied from design-patterns (course 26, now archived) and trimmed. Repository and
// unit of work went to data-access (39) instead. Exercise ids are new (engineering-practice/code-design/...).
import { lesson, module_, quiz, outputEx, code } from '../_lib.mjs';
import { cx, suiteEx } from './_code-design-helpers.mjs';

const M = 'code-design';
const ref = (moduleId, lessonId, slug) => `engineering-practice/${moduleId}/${lessonId}/${slug}`;


const di = lesson(
  'dependency-injection',
  'Dependency Injection via Parameters',
  `
## Pass in what you use

**Dependency injection (DI)** sounds like a framework feature, but in JavaScript it is just a habit: a function receives the collaborators it needs (a repository, a clock, a logger, a random source) as parameters instead of reaching for globals or importing singletons. No container or decorators are needed.

Compare two versions of the same service:

\`\`\`js
// Hard-wired: impossible to test deterministically
import { db } from './db.js';
export function register(name) {
  const user = { name, createdAt: Date.now() };
  db.users.push(user);
  return user;
}

// Injected: every collaborator is a parameter
export function createUserService({ repo, clock, logger }) {
  return {
    register(name) {
      const user = repo.save({ name, createdAt: clock() });
      logger.info('registered ' + name);
      return user;
    },
  };
}
\`\`\`

Walk through the second version. \`createUserService\` is a factory whose parameters are its **dependencies**. \`register\` asks \`clock()\` for the time instead of calling \`Date.now()\`, so a test can pass \`() => 1700000000000\` and assert an exact \`createdAt\`. \`repo\` can be an in-memory fake with a \`save\` method, and \`logger\` can push into an array. Production code wires the real implementations once, at startup, in a "composition root". The service never knows the difference.

### Why module singletons hurt tests

A module-level \`const db = new Map()\` is created once per process and shared by every importer. Test A inserts a row and test B sees it. Order-dependent failures appear, and you start writing \`resetDb()\` helpers that production never needs. A factory that receives its store as a parameter gives each test a clean instance for free.

### Common mistakes

- **Injecting too much.** Pass what the function uses, not a giant \`context\` object; narrow dependencies make the contract readable.
- **Calling the dependency at wiring time.** Inject the clock function \`clock\`, not its value \`clock()\`, or every call sees the same timestamp.
- **Defaulting to a real global.** \`clock = Date.now\` as a default is convenient but silently makes forgotten injections non-deterministic.
`,
  [
    quiz({
      slug: 'quiz-singleton-tests',
      prompt: 'A module exports `const sessions = new Map()` and functions that read and write it. Why do tests of those functions become flaky?',
      options: ["Every test shares the one Map, so data written by one test leaks into the next", "The test runner reloads the module for each test, so the Map starts empty and loses fixtures", "The Map is garbage-collected between tests when no test holds a reference to it", "Module exports are frozen in ES modules, so writes to the Map fail at random"],
      answer: 0,
      hints: ['How many times is a module evaluated per process?'],
      skills: ['dependency-injection'],
      explanation:
        'An ES module is evaluated once per process, so its top-level Map is a singleton shared by every importer, including every test. Results start depending on test order. Creating the store inside a factory, or passing it in, gives each test its own instance.',
    }),
    quiz({
      slug: 'quiz-inject-clock',
      prompt: 'Which signature makes `isExpired` easiest to test deterministically?',
      options: ["`isExpired(session, now)`, with the caller passing the time", "`isExpired(session)`, calling `Date.now()` inside and rounding to seconds", "`isExpired(session)`, reading a global `CURRENT_TIME` that tests can overwrite", "`isExpired()`, reading the session and the time from module-level variables"],
      answer: 0,
      hints: ['Which version lets a test choose what now means?'],
      explanation:
        'When time is an argument (or an injected clock), a test can pin it to any instant and check the boundary exactly. Calling Date.now() inside makes the result depend on when the test runs, and globals reintroduce shared state.',
    }),
    outputEx({
      slug: 'output-fake-clock',
      difficulty: 2,
      code: code`
        function createStamper(clock) {
          return (label) => label + '@' + clock();
        }
        let t = 1000;
        const fakeClock = () => (t += 500);
        const stamp = createStamper(fakeClock);
        console.log(stamp('a'));
        console.log(stamp('b'));
        const frozen = createStamper(() => 42);
        console.log(frozen('c'), frozen('d'));
      `,
      skills: ['dependency-injection', 'closures'],
      hints: ['fakeClock adds 500 BEFORE returning. The frozen clock always returns 42.'],
      explanation:
        'Each call to `fakeClock` advances `t` by 500 and returns it, giving a@1500 then b@2000. The second stamper gets a constant clock, so both labels carry 42. Because the stamper calls whatever clock it was given, tests decide what "now" means.',
    }),
    cx({
      slug: 'greeting-clock',
      title: 'Greeting with an injected clock',
      fn: 'greeting',
      sig: 'greeting(name, clock)',
      prompt:
        "Export `greeting(name, clock)`. `clock()` returns epoch milliseconds. Using the UTC hour (`new Date(clock()).getUTCHours()`), return `'Good morning, ' + name` for hours 5-11, `'Good afternoon, '` for 12-17, and `'Good evening, '` otherwise. Never call Date.now.",
      solution: code`
        export function greeting(name, clock) {
          const hour = new Date(clock()).getUTCHours();
          const part = hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 18 ? 'afternoon' : 'evening';
          return 'Good ' + part + ', ' + name;
        }
      `,
      tests: [
        ['morning at 05:00 UTC', "assert.equal(mod.greeting('Ada', () => Date.UTC(2024, 0, 1, 5, 0)), 'Good morning, Ada');"],
        ['afternoon boundary at 12:00', "assert.equal(mod.greeting('Ada', () => Date.UTC(2024, 0, 1, 12, 0)), 'Good afternoon, Ada');"],
        ['evening at 18:00 and at 04:59', "assert.equal(mod.greeting('Bo', () => Date.UTC(2024, 0, 1, 18, 0)), 'Good evening, Bo'); assert.equal(mod.greeting('Bo', () => Date.UTC(2024, 0, 1, 4, 59)), 'Good evening, Bo');"],
        ['11:59 is still morning', "assert.equal(mod.greeting('Cy', () => Date.UTC(2024, 0, 1, 11, 59)), 'Good morning, Cy');"],
      ],
      hint: 'Read the hour from `new Date(clock())` with getUTCHours, then compare against the boundaries.',
      why: 'With the clock injected, every boundary (04:59, 05:00, 11:59, 12:00, 18:00) can be tested in milliseconds instead of waiting for the right time of day. Using UTC getters keeps the result independent of the machine\'s time zone.',
    }),
    cx({
      slug: 'user-service',
      title: 'User service with a fake repository',
      fn: 'createUserService',
      sig: 'createUserService({ repo, clock })',
      prompt: code`
        Export \`createUserService({ repo, clock })\`. \`repo\` has \`findByEmail(email)\` (returns a user or null) and \`save(user)\` (returns the saved user, with an \`id\` added).
        Return \`{ register(email, name) }\`:
        - trim and lowercase the email; if it is empty or has no '@', throw an Error \`'invalid email'\`
        - if \`repo.findByEmail(email)\` finds a user, throw an Error \`'email taken'\`
        - otherwise return \`repo.save({ email, name, createdAt: clock() })\`
      `,
      solution: code`
        export function createUserService({ repo, clock }) {
          return {
            register(email, name) {
              const normalized = String(email).trim().toLowerCase();
              if (!normalized || !normalized.includes('@')) throw new Error('invalid email');
              if (repo.findByEmail(normalized)) throw new Error('email taken');
              return repo.save({ email: normalized, name, createdAt: clock() });
            },
          };
        }
      `,
      tests: [
        ['saves a normalized user with the clock time', "const saved = []; const repo = { findByEmail: () => null, save: (u) => { saved.push(u); return { id: 1, ...u }; } }; const svc = mod.createUserService({ repo, clock: () => 123 }); assert.deepStrictEqual(svc.register('  Ada@Example.COM ', 'Ada'), { id: 1, email: 'ada@example.com', name: 'Ada', createdAt: 123 }); assert.equal(saved.length, 1);"],
        ['duplicate email', "const repo = { findByEmail: (e) => (e === 'ada@x.io' ? { id: 9 } : null), save: () => { throw new Error('save must not be called'); } }; const svc = mod.createUserService({ repo, clock: () => 0 }); assert.throws(() => svc.register('ADA@x.io', 'A'), { message: 'email taken' });"],
        ['invalid email checked before the repo', "let looked = false; const repo = { findByEmail: () => { looked = true; return null; }, save: (u) => u }; const svc = mod.createUserService({ repo, clock: () => 0 }); assert.throws(() => svc.register('   ', 'A'), { message: 'invalid email' }); assert.throws(() => svc.register('nope', 'A'), { message: 'invalid email' }); assert.equal(looked, false);"],
      ],
      hints: ['Normalize first, validate, then ask the repo.', 'The test fakes are plain objects; call exactly the methods the prompt names.'],
      why: 'The tests never touch a database: each one builds a two-method fake that returns exactly what the scenario needs and records what was called. That is the payoff of injection: business rules (normalize, validate, uniqueness) are tested in isolation and in microseconds, and the "save must not be called" fake proves the guard short-circuits.',
      skills: ['dependency-injection', 'error-handling'],
    }),
    cx({
      slug: 'session-checker',
      title: 'Session validity with injected time and TTL',
      fn: 'createSessionChecker',
      sig: 'createSessionChecker({ clock, ttlMs })',
      prompt:
        'Export `createSessionChecker({ clock, ttlMs })` returning `{ isValid(session), remainingMs(session) }`. A session is `{ startedAt, revoked }`. It is valid while `clock() - startedAt < ttlMs` and it is not revoked. `remainingMs` returns `max(0, startedAt + ttlMs - clock())`, or 0 for revoked sessions. Read the clock on every call, never once at creation.',
      solution: code`
        export function createSessionChecker({ clock, ttlMs }) {
          const remainingMs = (s) => (s.revoked ? 0 : Math.max(0, s.startedAt + ttlMs - clock()));
          return { isValid: (s) => remainingMs(s) > 0, remainingMs };
        }
      `,
      tests: [
        ['valid inside the window', 'const c = mod.createSessionChecker({ clock: () => 1500, ttlMs: 1000 }); assert.equal(c.isValid({ startedAt: 1000 }), true); assert.equal(c.remainingMs({ startedAt: 1000 }), 500);'],
        ['expires exactly at the TTL', 'const c = mod.createSessionChecker({ clock: () => 2000, ttlMs: 1000 }); assert.equal(c.isValid({ startedAt: 1000 }), false); assert.equal(c.remainingMs({ startedAt: 1000 }), 0);'],
        ['revoked sessions are invalid', 'const c = mod.createSessionChecker({ clock: () => 1000, ttlMs: 1000 }); assert.equal(c.isValid({ startedAt: 1000, revoked: true }), false); assert.equal(c.remainingMs({ startedAt: 1000, revoked: true }), 0);'],
        ['reads the clock on every call', 'let now = 0; const c = mod.createSessionChecker({ clock: () => now, ttlMs: 100 }); const s = { startedAt: 0 }; assert.equal(c.isValid(s), true); now = 100; assert.equal(c.isValid(s), false);'],
        ['one millisecond left is still valid', 'const c = mod.createSessionChecker({ clock: () => 1999, ttlMs: 1000 }); assert.equal(c.remainingMs({ startedAt: 1000 }), 1); assert.equal(c.isValid({ startedAt: 1000 }), true);'],
      ],
      hint: 'Implement remainingMs first; isValid is just "remaining > 0".',
      why: 'Deriving isValid from remainingMs guarantees the two never disagree at the boundary. The last test is the important DI lesson: a checker that captured `clock()` once at construction would freeze time, so the clock function itself is injected and called per request.',
      skills: ['dependency-injection', 'closures'],
    }),
    suiteEx({
      slug: 'tw-overdue',
      title: 'Write the tests: overdue tasks with an injected clock',
      skills: ['testing', 'dependency-injection'],
      contract:
        'Candidate signature: isOverdue(task, clock). `task` is `{ dueAt, done }` (dueAt in epoch ms, done boolean); `clock()` returns the current epoch ms. Returns true exactly when the task is not done AND clock() is strictly greater than dueAt. A task due exactly now is not overdue yet.',
      solution: code`
        import assert from 'node:assert/strict';
        export function verify(candidate) {
          const at = (t) => () => t;
          assert.equal(candidate({ dueAt: 100, done: false }, at(101)), true);
          assert.equal(candidate({ dueAt: 100, done: false }, at(100)), false);
          assert.equal(candidate({ dueAt: 100, done: false }, at(50)), false);
          assert.equal(candidate({ dueAt: 100, done: true }, at(500)), false);
        }
      `,
      candidates: [
        ['accepts the straightforward implementation', '(task, clock) => !task.done && clock() > task.dueAt', true],
        ['accepts an implementation that reads the clock first', '(task, clock) => { const now = clock(); if (task.done) return false; return now - task.dueAt > 0; }', true],
        ['detects >= at the boundary', '(task, clock) => !task.done && clock() >= task.dueAt', false],
        ['detects ignoring the done flag', '(task, clock) => clock() > task.dueAt', false],
        ['detects reversed comparison', '(task, clock) => !task.done && clock() < task.dueAt', false],
        ['detects an implementation that ignores the injected clock', '(task, clock) => !task.done && 1700000000000 > task.dueAt', false],
      ],
      hints: [
        'Make a tiny helper that builds a fixed clock: `const at = (t) => () => t;`.',
        'Probe one millisecond after, exactly at, and before the due time.',
        'A done task far past its due date must still be false.',
      ],
      explanation:
        'Because the clock is injected, the suite can place "now" at the exact boundary that separates > from >=, which a real clock could never do reliably. The done-but-late case catches the implementation that forgets the flag, and the before-due case catches both the reversed comparison and the one that hard-codes a timestamp instead of calling clock().',
    }),
    cx({
      slug: 'checkout-challenge',
      title: 'Challenge: checkout service with four injected collaborators',
      difficulty: 3,
      fn: 'createCheckout',
      sig: 'createCheckout({ carts, orders, payments, clock, logger })',
      prompt: code`
        Export \`createCheckout({ carts, orders, payments, clock, logger })\` returning \`{ placeOrder(cartId) }\`. Collaborators:
        - \`carts.get(cartId)\` returns \`{ items: [{ sku, priceCents, qty }] }\` or null
        - \`payments.charge(amountCents)\` returns \`{ chargeId }\` or THROWS on decline
        - \`orders.save(order)\` stores an order
        - \`logger.info(msg)\` / \`logger.error(msg)\`
        Rules for \`placeOrder(cartId)\`:
        1. Missing cart: throw an Error \`'cart not found'\`. Cart with no items: throw \`'empty cart'\`. Neither case charges anything.
        2. Compute total = sum of priceCents * qty and call \`payments.charge(total)\`.
        3. If charge throws: call \`logger.error('payment failed for ' + cartId + ': ' + err.message)\`, save NOTHING, and return \`{ ok: false, error: 'payment failed' }\`.
        4. On success: build \`{ id: 'o-' + n, cartId, totalCents, chargeId, placedAt: clock() }\` where n counts successful orders from 1 for this checkout instance, save it, log \`'order ' + id + ' placed'\` with logger.info, and return \`{ ok: true, order }\`.
      `,
      solution: code`
        export function createCheckout({ carts, orders, payments, clock, logger }) {
          let placed = 0;
          return {
            placeOrder(cartId) {
              const cart = carts.get(cartId);
              if (!cart) throw new Error('cart not found');
              if (!cart.items.length) throw new Error('empty cart');
              const totalCents = cart.items.reduce((sum, i) => sum + i.priceCents * i.qty, 0);
              let charge;
              try {
                charge = payments.charge(totalCents);
              } catch (err) {
                logger.error('payment failed for ' + cartId + ': ' + err.message);
                return { ok: false, error: 'payment failed' };
              }
              placed += 1;
              const order = { id: 'o-' + placed, cartId, totalCents, chargeId: charge.chargeId, placedAt: clock() };
              orders.save(order);
              logger.info('order ' + order.id + ' placed');
              return { ok: true, order };
            },
          };
        }
      `,
      tests: [
        [
          'happy path wires every collaborator',
          "const saved = [], logs = [], charged = []; const deps = { carts: { get: (id) => (id === 'c1' ? { items: [{ sku: 'a', priceCents: 500, qty: 2 }, { sku: 'b', priceCents: 250, qty: 1 }] } : null) }, orders: { save: (o) => saved.push(o) }, payments: { charge: (amt) => { charged.push(amt); return { chargeId: 'ch_1' }; } }, clock: () => 999, logger: { info: (m) => logs.push('I ' + m), error: (m) => logs.push('E ' + m) } }; const co = mod.createCheckout(deps); const res = co.placeOrder('c1'); const order = { id: 'o-1', cartId: 'c1', totalCents: 1250, chargeId: 'ch_1', placedAt: 999 }; assert.deepStrictEqual(res, { ok: true, order }); assert.deepStrictEqual(charged, [1250]); assert.deepStrictEqual(saved, [order]); assert.deepStrictEqual(logs, ['I order o-1 placed']);",
        ],
        [
          'declined payment saves nothing and logs an error',
          "const saved = [], logs = []; const deps = { carts: { get: () => ({ items: [{ sku: 'a', priceCents: 100, qty: 1 }] }) }, orders: { save: (o) => saved.push(o) }, payments: { charge: () => { throw new Error('card declined'); } }, clock: () => 1, logger: { info: (m) => logs.push('I ' + m), error: (m) => logs.push('E ' + m) } }; const res = mod.createCheckout(deps).placeOrder('c9'); assert.deepStrictEqual(res, { ok: false, error: 'payment failed' }); assert.deepStrictEqual(saved, []); assert.deepStrictEqual(logs, ['E payment failed for c9: card declined']);",
        ],
        [
          'missing and empty carts never charge',
          "let charges = 0; const deps = { carts: { get: (id) => (id === 'empty' ? { items: [] } : null) }, orders: { save: () => {} }, payments: { charge: () => { charges++; return { chargeId: 'x' }; } }, clock: () => 1, logger: { info() {}, error() {} } }; const co = mod.createCheckout(deps); assert.throws(() => co.placeOrder('nope'), { message: 'cart not found' }); assert.throws(() => co.placeOrder('empty'), { message: 'empty cart' }); assert.equal(charges, 0);",
        ],
        [
          'order numbers count only successes, per instance',
          "let fail = true; const mk = () => ({ carts: { get: () => ({ items: [{ sku: 'a', priceCents: 1, qty: 1 }] }) }, orders: { save() {} }, payments: { charge: () => { if (fail) { fail = false; throw new Error('x'); } return { chargeId: 'k' }; } }, clock: () => 5, logger: { info() {}, error() {} } }); const co = mod.createCheckout(mk()); co.placeOrder('a'); assert.equal(co.placeOrder('a').order.id, 'o-1'); assert.equal(co.placeOrder('a').order.id, 'o-2'); const other = mod.createCheckout(mk()); assert.equal(other.placeOrder('a').order.id, 'o-1');",
        ],
        [
          'the clock is read at placement time',
          "let now = 10; const deps = { carts: { get: () => ({ items: [{ sku: 'a', priceCents: 1, qty: 1 }] }) }, orders: { save() {} }, payments: { charge: () => ({ chargeId: 'k' }) }, clock: () => now, logger: { info() {}, error() {} } }; const co = mod.createCheckout(deps); now = 20; assert.equal(co.placeOrder('a').order.placedAt, 20); now = 30; assert.equal(co.placeOrder('a').order.placedAt, 30);",
        ],
      ],
      hints: [
        'Validate the cart before touching payments; compute the total with reduce.',
        'Wrap ONLY the charge call in try/catch so a bug elsewhere is not reported as a declined card.',
        'Keep the success counter inside createCheckout and increment it only after a charge succeeds.',
      ],
      explanation:
        'Every source of nondeterminism or side effect (storage, money, time, logs) arrives as a parameter, so the tests can stage a declined card, an empty cart or a frozen clock with three-line fakes and then assert precisely what was charged, saved and logged. Narrowing the try/catch to the charge call keeps the error contract honest: a payment decline becomes `{ ok: false }`, while a programming error still throws loudly. The per-instance counter shows why the factory shape matters; two checkouts (or two tests) never share order numbers.',
      skills: ['dependency-injection', 'error-handling'],
    }),
    cx({
      slug: 'subscription-renewer',
      title: 'Subscription renewer with injected billing',
      reviewOf: ref(M, 'dependency-injection', 'checkout-challenge'),
      fn: 'createRenewer',
      sig: 'createRenewer({ subscriptions, billing, clock, logger })',
      prompt: code`
        Export \`createRenewer({ subscriptions, billing, clock, logger })\` returning \`{ renewDue() }\`.
        - \`subscriptions.all()\` returns \`[{ id, status, renewsAt, periodMs, priceCents }]\`; \`subscriptions.update(id, patch)\` applies a patch
        - \`billing.charge(id, priceCents)\` returns normally or THROWS
        \`renewDue()\` reads \`clock()\` once, then for each subscription with status \`'active'\` and \`renewsAt <= now\` (in the order given):
        - charge it; on success update \`{ renewsAt: renewsAt + periodMs }\`
        - on failure update \`{ status: 'past_due' }\` and call \`logger.error('renewal failed: ' + id)\`
        Return \`{ renewed: [ids], failed: [ids] }\`. Subscriptions that are not due or not active are untouched.
      `,
      solution: code`
        export function createRenewer({ subscriptions, billing, clock, logger }) {
          return {
            renewDue() {
              const now = clock();
              const renewed = [];
              const failed = [];
              for (const s of subscriptions.all()) {
                if (s.status !== 'active' || s.renewsAt > now) continue;
                try {
                  billing.charge(s.id, s.priceCents);
                } catch {
                  subscriptions.update(s.id, { status: 'past_due' });
                  logger.error('renewal failed: ' + s.id);
                  failed.push(s.id);
                  continue;
                }
                subscriptions.update(s.id, { renewsAt: s.renewsAt + s.periodMs });
                renewed.push(s.id);
              }
              return { renewed, failed };
            },
          };
        }
      `,
      tests: [
        [
          'renews due subscriptions and marks failures',
          "const subs = [{ id: 'a', status: 'active', renewsAt: 100, periodMs: 50, priceCents: 900 }, { id: 'b', status: 'active', renewsAt: 90, periodMs: 50, priceCents: 900 }, { id: 'c', status: 'active', renewsAt: 500, periodMs: 50, priceCents: 900 }, { id: 'd', status: 'cancelled', renewsAt: 10, periodMs: 50, priceCents: 900 }]; const updates = [], logs = [], charges = []; const r = mod.createRenewer({ subscriptions: { all: () => subs, update: (id, p) => updates.push([id, p]) }, billing: { charge: (id, amt) => { charges.push([id, amt]); if (id === 'b') throw new Error('declined'); } }, clock: () => 100, logger: { error: (m) => logs.push(m) } }); assert.deepStrictEqual(r.renewDue(), { renewed: ['a'], failed: ['b'] }); assert.deepStrictEqual(updates, [['a', { renewsAt: 150 }], ['b', { status: 'past_due' }]]); assert.deepStrictEqual(charges, [['a', 900], ['b', 900]]); assert.deepStrictEqual(logs, ['renewal failed: b']);",
        ],
        [
          'nothing due',
          "const r = mod.createRenewer({ subscriptions: { all: () => [{ id: 'a', status: 'active', renewsAt: 200, periodMs: 1, priceCents: 1 }], update: () => { throw new Error('no update expected'); } }, billing: { charge: () => { throw new Error('no charge expected'); } }, clock: () => 199, logger: { error() {} } }); assert.deepStrictEqual(r.renewDue(), { renewed: [], failed: [] });",
        ],
        [
          'clock read once per run',
          "let calls = 0; const r = mod.createRenewer({ subscriptions: { all: () => [{ id: 'a', status: 'active', renewsAt: 1, periodMs: 1, priceCents: 1 }, { id: 'b', status: 'active', renewsAt: 1, periodMs: 1, priceCents: 1 }], update() {} }, billing: { charge() {} }, clock: () => { calls++; return 5; }, logger: { error() {} } }); assert.deepStrictEqual(r.renewDue().renewed, ['a', 'b']); assert.equal(calls, 1);",
        ],
      ],
      hints: ['Read `now` once at the start of renewDue.', 'Skip inactive and not-yet-due subscriptions with `continue`; wrap only the charge in try/catch.'],
      why: 'This revisits the checkout design with a batch job instead of a single request: the same injected repository, billing and clock let tests stage a mixed batch where one customer\'s decline must not stop the others. Reading the clock once per run gives every subscription in a batch the same notion of "now", which avoids subtle drift at boundaries.',
      skills: ['dependency-injection', 'error-handling'],
    }),
  ]
);

const adapterFacade = lesson(
  'adapter-facade',
  'Adapters & Facades',
  `
## Translating at the boundary

Web apps are full of interfaces you do not control: a legacy database returns \`user_id\` and \`'Y'\`/\`'N'\` flags, a payment provider calls it \`makeCharge\`, and a browser storage API only stores strings. Two structural patterns keep that mess at the edge of your code.

An **adapter** wraps one thing so it matches the interface your code expects. It changes the *shape*, not the behavior. A **facade** wraps *several* things behind one simpler interface, so callers make one call instead of orchestrating five subsystems.

\`\`\`js
// Adapter: provider B's API -> the { charge(amount, currency) } interface we use everywhere
function adaptProviderB(client) {
  return {
    async charge(amount, currency) {
      const res = await client.makeCharge({ amountCents: amount, currencyCode: currency });
      return { ok: res.status === 'OK', id: res.ref };
    },
  };
}

// Facade: one call hides three subsystems
function createQuoteFacade({ pricing, shipping, tax }) {
  return {
    quote(items, zip) {
      const subtotal = pricing.subtotal(items);
      const ship = shipping.cost(items, zip);
      return { subtotal, total: subtotal + ship + tax.forZip(zip, subtotal) };
    },
  };
}
\`\`\`

Walk through the adapter. Our app speaks \`charge(amount, currency)\` and expects \`{ ok, id }\`. Provider B wants a single options object and answers with \`status\` and \`ref\`. The adapter renames on the way in, translates on the way out, and exposes exactly our interface. Swapping providers later means writing a new adapter. Nothing else changes.

The facade does not translate anything. It sequences calls and combines results, so a route handler calls \`quote(items, zip)\` instead of knowing that tax depends on the subtotal.

### Common mistakes

- **Leaking the foreign shape.** Returning the provider's raw response "just this once" spreads \`status === 'OK'\` checks through the codebase.
- **Adding business rules to an adapter.** Adapters translate. If it starts deciding discounts, it has become a service.
- **God facades.** A facade with 40 methods is just the whole subsystem again; keep it focused on one use case.
`,
  [
    quiz({
      slug: 'quiz-adapter-vs-facade',
      prompt: 'Your app expects `storage.load(key)` but the only API available is `localStorage.getItem(key)` returning JSON strings. Which pattern fits best?',
      options: ["Adapter: wrap the API so it matches the interface your code expects", "Facade: put one simple call in front of localStorage, sessionStorage and cookies", "Observer: notify every listener when a stored key changes, so callers can reload", "Singleton: make one global storage object that the whole app imports and shares"],
      answer: 0,
      hints: ['Is the problem a wrong shape, or too many subsystems?'],
      skills: ['design-patterns'],
      explanation:
        'One existing interface has the wrong shape (names, string-only values), and an adapter translates it. A facade simplifies several collaborators at once, which is not the problem here.',
    }),
    quiz({
      slug: 'quiz-adapter-location',
      prompt: 'Where should the code that converts a third-party API response into your domain shape usually live?',
      options: ["In one adapter module at the boundary, so the app only sees your shape", "Inline in each component that needs the data, so the conversion sits next to its use", "In the database layer, converting rows as they are written so reads need no mapping", "Nowhere: use the third-party shape everywhere, since converting it costs time on each call"],
      answer: 0,
      hints: ['How many places should change when the provider renames a field?'],
      explanation:
        'Concentrating translation at the boundary means a provider change touches exactly one module. Inline conversions duplicate the knowledge, and using the foreign shape everywhere couples the whole app to someone else\'s API.',
    }),
    outputEx({
      slug: 'output-adapter',
      code: code`
        const legacy = { user_id: 7, full_name: 'Ada Lovelace', is_active: 'N' };
        const adapt = (u) => ({ id: u.user_id, name: u.full_name, active: u.is_active === 'Y' });
        const user = adapt(legacy);
        console.log(user.id, user.name, user.active);
        console.log(Object.keys(user).join(','));
      `,
      hints: ["Compare 'N' with 'Y'."],
      explanation:
        'The adapter renames keys and converts the Y/N flag into a real boolean, so `active` is false for "N". Only the three domain keys exist on the result; the legacy names never leak past the adapter.',
    }),
    cx({
      slug: 'adapt-legacy-user',
      title: 'Adapt a legacy user row',
      fn: 'adaptLegacyUser',
      sig: 'adaptLegacyUser(row)',
      prompt:
        "Export `adaptLegacyUser(row)`. The legacy row is `{ user_id, full_name, email_addr, is_active, signup_ts }` where `is_active` is `'Y'` or `'N'` and `signup_ts` is epoch SECONDS. Return `{ id, name, email, active, signedUpAt }` with `email` trimmed and lowercased, `active` a boolean, and `signedUpAt` an ISO string (`new Date(seconds * 1000).toISOString()`).",
      solution: code`
        export function adaptLegacyUser(row) {
          return {
            id: row.user_id,
            name: row.full_name,
            email: row.email_addr.trim().toLowerCase(),
            active: row.is_active === 'Y',
            signedUpAt: new Date(row.signup_ts * 1000).toISOString(),
          };
        }
      `,
      tests: [
        ['active user', "assert.deepStrictEqual(mod.adaptLegacyUser({ user_id: 1, full_name: 'Ada', email_addr: ' ADA@X.IO ', is_active: 'Y', signup_ts: 0 }), { id: 1, name: 'Ada', email: 'ada@x.io', active: true, signedUpAt: '1970-01-01T00:00:00.000Z' });"],
        ['inactive user', "const u = mod.adaptLegacyUser({ user_id: 2, full_name: 'Bo', email_addr: 'bo@x.io', is_active: 'N', signup_ts: 1700000000 }); assert.equal(u.active, false); assert.equal(u.signedUpAt, '2023-11-14T22:13:20.000Z');"],
        ['no legacy keys leak', "const u = mod.adaptLegacyUser({ user_id: 3, full_name: 'C', email_addr: 'c@x', is_active: 'Y', signup_ts: 1, extra: 'x' }); assert.deepStrictEqual(Object.keys(u).sort(), ['active', 'email', 'id', 'name', 'signedUpAt']);"],
      ],
      hint: 'Build a brand-new object literal with exactly the five domain keys.',
      why: 'Building the output explicitly (rather than spreading the row and deleting keys) guarantees that only domain fields exist downstream. Converting Y/N and seconds at the boundary means no other module ever has to remember the legacy encodings.',
    }),
    cx({
      slug: 'payment-adapter',
      title: 'Adapt a second payment provider',
      fn: 'adaptProviderB',
      sig: 'adaptProviderB(client)',
      prompt: code`
        Your app's payment interface is \`charge(amountCents, currency)\` resolving to \`{ ok: true, id }\` or \`{ ok: false, reason }\`.
        Provider B's client has \`async makeCharge({ amount, currencyCode })\` where amount is in WHOLE UNITS (dollars, as a number with 2 decimals) and currencyCode is uppercase.
        It resolves \`{ status: 'OK', ref }\` or \`{ status: 'DECLINED', message }\`.
        Export \`adaptProviderB(client)\` returning \`{ charge }\` that converts cents to units (\`amountCents / 100\`), uppercases the currency, and maps the response.
      `,
      solution: code`
        export function adaptProviderB(client) {
          return {
            async charge(amountCents, currency) {
              const res = await client.makeCharge({ amount: amountCents / 100, currencyCode: currency.toUpperCase() });
              return res.status === 'OK' ? { ok: true, id: res.ref } : { ok: false, reason: res.message };
            },
          };
        }
      `,
      tests: [
        ['translates request and success', "const calls = []; const client = { makeCharge: async (req) => { calls.push(req); return { status: 'OK', ref: 'b_42' }; } }; assert.deepStrictEqual(await mod.adaptProviderB(client).charge(1999, 'usd'), { ok: true, id: 'b_42' }); assert.deepStrictEqual(calls, [{ amount: 19.99, currencyCode: 'USD' }]);"],
        ['maps declines', "const client = { makeCharge: async () => ({ status: 'DECLINED', message: 'insufficient funds' }) }; assert.deepStrictEqual(await mod.adaptProviderB(client).charge(500, 'eur'), { ok: false, reason: 'insufficient funds' });"],
      ],
      hint: 'await the provider call, then build your own result object from status/ref/message.',
      why: 'With this adapter in place, checkout code written against `charge(amountCents, currency)` works with provider B unchanged. Unit and casing conversions are classic adapter work; they belong here, not sprinkled through checkout code.',
    }),
    cx({
      slug: 'quote-facade',
      title: 'A checkout quote facade',
      fn: 'createQuoteFacade',
      sig: 'createQuoteFacade({ pricing, shipping, tax })',
      prompt: code`
        Export \`createQuoteFacade({ pricing, shipping, tax })\` returning \`{ quote(items, zip) }\`. Subsystems:
        - \`pricing.unitPrice(sku)\` returns cents
        - \`shipping.cost(totalQty, zip)\` returns cents
        - \`tax.rate(zip)\` returns a fraction like 0.08
        quote returns \`{ subtotal, shipping, tax, total }\` (all cents) where subtotal = sum of unitPrice * qty for \`items: [{ sku, qty }]\`, tax = Math.round(subtotal * rate) (shipping is not taxed), total = subtotal + shipping + tax.
      `,
      solution: code`
        export function createQuoteFacade({ pricing, shipping, tax }) {
          return {
            quote(items, zip) {
              const subtotal = items.reduce((sum, i) => sum + pricing.unitPrice(i.sku) * i.qty, 0);
              const totalQty = items.reduce((sum, i) => sum + i.qty, 0);
              const ship = shipping.cost(totalQty, zip);
              const taxCents = Math.round(subtotal * tax.rate(zip));
              return { subtotal, shipping: ship, tax: taxCents, total: subtotal + ship + taxCents };
            },
          };
        }
      `,
      tests: [
        ['combines three subsystems', "const f = mod.createQuoteFacade({ pricing: { unitPrice: (s) => ({ a: 1000, b: 250 })[s] }, shipping: { cost: (q, zip) => (zip === '10001' ? q * 100 : 0) }, tax: { rate: () => 0.08 } }); assert.deepStrictEqual(f.quote([{ sku: 'a', qty: 1 }, { sku: 'b', qty: 2 }], '10001'), { subtotal: 1500, shipping: 300, tax: 120, total: 1920 });"],
        ['tax rounds and ignores shipping', "const f = mod.createQuoteFacade({ pricing: { unitPrice: () => 333 }, shipping: { cost: () => 500 }, tax: { rate: () => 0.075 } }); assert.deepStrictEqual(f.quote([{ sku: 'x', qty: 1 }], '1'), { subtotal: 333, shipping: 500, tax: 25, total: 858 });"],
        ['passes total quantity and zip to shipping', "const seen = []; const f = mod.createQuoteFacade({ pricing: { unitPrice: () => 1 }, shipping: { cost: (q, z) => { seen.push([q, z]); return 0; } }, tax: { rate: () => 0 } }); f.quote([{ sku: 'a', qty: 2 }, { sku: 'b', qty: 3 }], '94110'); assert.deepStrictEqual(seen, [[5, '94110']]);"],
      ],
      hint: 'Compute subtotal and total quantity with reduce, then call shipping and tax.',
      why: 'The facade owns the orchestration knowledge (shipping needs the total quantity, tax applies to the subtotal only) so route handlers and UI code make one call. Each subsystem stays independently testable, and the facade itself is tested with tiny fakes.',
      skills: ['design-patterns', 'dependency-injection'],
    }),
    cx({
      slug: 'notification-facade-challenge',
      title: 'Challenge: notification facade over three adapters',
      difficulty: 3,
      fn: 'createNotifier',
      sig: 'createNotifier({ email, sms, push, contacts })',
      prompt: code`
        Export \`createNotifier({ email, sms, push, contacts })\` returning \`{ notify(userId, message) }\`. The channel clients all have DIFFERENT interfaces:
        - \`email.send({ to, subject, body })\`, where subject is the first 30 characters of message
        - \`sms.text(phone, body)\`
        - \`push.publish(deviceToken, { title: 'Update', body })\`
        \`contacts.get(userId)\` returns \`{ channels: ['email', 'sms', ...], email, phone, deviceToken }\` or null.
        notify must:
        - throw an Error \`'unknown user: ' + userId\` when contacts returns null
        - try each listed channel in order; a channel whose send throws, or that is not one of the three, goes in \`failed\`; others go in \`sent\`
        - return \`{ sent: [...], failed: [...] }\`. One failing channel must not stop the others.
      `,
      solution: code`
        export function createNotifier({ email, sms, push, contacts }) {
          const senders = {
            email: (c, message) => email.send({ to: c.email, subject: message.slice(0, 30), body: message }),
            sms: (c, message) => sms.text(c.phone, message),
            push: (c, message) => push.publish(c.deviceToken, { title: 'Update', body: message }),
          };
          return {
            notify(userId, message) {
              const contact = contacts.get(userId);
              if (!contact) throw new Error('unknown user: ' + userId);
              const sent = [];
              const failed = [];
              for (const channel of contact.channels) {
                const send = Object.hasOwn(senders, channel) ? senders[channel] : null;
                try {
                  if (!send) throw new Error('unsupported channel');
                  send(contact, message);
                  sent.push(channel);
                } catch {
                  failed.push(channel);
                }
              }
              return { sent, failed };
            },
          };
        }
      `,
      tests: [
        [
          'adapts each channel interface',
          "const log = []; const n = mod.createNotifier({ email: { send: (m) => log.push(['email', m]) }, sms: { text: (p, b) => log.push(['sms', p, b]) }, push: { publish: (t, p) => log.push(['push', t, p]) }, contacts: { get: () => ({ channels: ['email', 'sms', 'push'], email: 'a@x.io', phone: '+1555', deviceToken: 'dev1' }) } }); const msg = 'Your order has shipped and will arrive Tuesday'; assert.deepStrictEqual(n.notify('u1', msg), { sent: ['email', 'sms', 'push'], failed: [] }); assert.deepStrictEqual(log, [['email', { to: 'a@x.io', subject: 'Your order has shipped and wil', body: msg }], ['sms', '+1555', msg], ['push', 'dev1', { title: 'Update', body: msg }]]);",
        ],
        [
          'one failing channel does not stop the rest',
          "const log = []; const n = mod.createNotifier({ email: { send: () => { throw new Error('smtp down'); } }, sms: { text: () => log.push('sms') }, push: { publish: () => log.push('push') }, contacts: { get: () => ({ channels: ['email', 'sms', 'push'], email: 'a', phone: 'p', deviceToken: 't' }) } }); assert.deepStrictEqual(n.notify('u1', 'hi'), { sent: ['sms', 'push'], failed: ['email'] }); assert.deepStrictEqual(log, ['sms', 'push']);",
        ],
        [
          'unsupported channels fail without crashing',
          "const n = mod.createNotifier({ email: { send() {} }, sms: { text() {} }, push: { publish() {} }, contacts: { get: () => ({ channels: ['carrier-pigeon', 'sms', 'toString'], phone: 'p' }) } }); assert.deepStrictEqual(n.notify('u', 'x'), { sent: ['sms'], failed: ['carrier-pigeon', 'toString'] });",
        ],
        [
          'unknown user',
          "const n = mod.createNotifier({ email: {}, sms: {}, push: {}, contacts: { get: () => null } }); assert.throws(() => n.notify('ghost', 'x'), { message: 'unknown user: ghost' });",
        ],
        [
          'respects the user channel order and selection',
          "const log = []; const n = mod.createNotifier({ email: { send: () => log.push('email') }, sms: { text: () => log.push('sms') }, push: { publish: () => log.push('push') }, contacts: { get: () => ({ channels: ['push', 'email'], email: 'a', deviceToken: 't' }) } }); n.notify('u', 'x'); assert.deepStrictEqual(log, ['push', 'email']);",
        ],
      ],
      hints: [
        'Build a table of tiny adapter functions, one per channel, that all take (contact, message).',
        'Loop over contact.channels with a try/catch around each send.',
        "Use Object.hasOwn on the table so names like 'toString' count as unsupported.",
      ],
      explanation:
        'Inside the facade, each channel gets a small adapter with the same `(contact, message)` signature, which turns three incompatible client APIs into one uniform loop. The facade then adds the policy callers care about: honor the user\'s channel preferences, isolate failures per channel, and report a summary. Callers write `notify(userId, msg)` and never learn that SMS takes positional arguments while push wants a payload object.',
      skills: ['design-patterns', 'error-handling'],
    }),
    cx({
      slug: 'search-facade',
      title: 'Search facade over two differently shaped sources',
      reviewOf: ref(M, 'adapter-facade', 'notification-facade-challenge'),
      fn: 'createSearch',
      sig: 'createSearch({ books, movies })',
      prompt: code`
        Export \`createSearch({ books, movies })\` returning \`{ async search(term) }\`. Sources:
        - \`await books.query(term)\` resolves \`{ items: [{ volumeInfo: { title, publishedDate } }] }\` (publishedDate like '1999-05-01')
        - \`await movies.find({ q: term })\` resolves \`{ results: [{ name, year }] }\` (year a number)
        Adapt both into \`{ kind: 'book' | 'movie', title, year }\` (book year = Number of the first 4 chars of publishedDate).
        Query both sources; return \`{ results, errors }\` where results are ALL adapted items sorted by year ascending, then title (localeCompare); errors lists the names (\`'books'\`, \`'movies'\`) of sources that rejected. A failing source must not hide the other's results.
      `,
      solution: code`
        export function createSearch({ books, movies }) {
          const sources = [
            ['books', async (term) => (await books.query(term)).items.map((i) => ({ kind: 'book', title: i.volumeInfo.title, year: Number(i.volumeInfo.publishedDate.slice(0, 4)) }))],
            ['movies', async (term) => (await movies.find({ q: term })).results.map((r) => ({ kind: 'movie', title: r.name, year: r.year }))],
          ];
          return {
            async search(term) {
              const settled = await Promise.allSettled(sources.map(([, run]) => run(term)));
              const results = [];
              const errors = [];
              settled.forEach((s, i) => (s.status === 'fulfilled' ? results.push(...s.value) : errors.push(sources[i][0])));
              results.sort((a, b) => a.year - b.year || a.title.localeCompare(b.title));
              return { results, errors };
            },
          };
        }
      `,
      tests: [
        [
          'merges and sorts both sources',
          "const s = mod.createSearch({ books: { query: async (t) => ({ items: [{ volumeInfo: { title: 'Dune', publishedDate: '1965-08-01' } }, { volumeInfo: { title: 'Dune Messiah', publishedDate: '1969' } }] }) }, movies: { find: async ({ q }) => ({ results: [{ name: 'Dune', year: 2021 }, { name: 'Dune', year: 1984 }] }) } }); assert.deepStrictEqual(await s.search('dune'), { results: [{ kind: 'book', title: 'Dune', year: 1965 }, { kind: 'book', title: 'Dune Messiah', year: 1969 }, { kind: 'movie', title: 'Dune', year: 1984 }, { kind: 'movie', title: 'Dune', year: 2021 }], errors: [] });",
        ],
        [
          'a failing source is reported, not fatal',
          "const s = mod.createSearch({ books: { query: async () => { throw new Error('quota'); } }, movies: { find: async () => ({ results: [{ name: 'Up', year: 2009 }] }) } }); assert.deepStrictEqual(await s.search('up'), { results: [{ kind: 'movie', title: 'Up', year: 2009 }], errors: ['books'] });",
        ],
        [
          'passes the term in each source shape, ties sort by title',
          "const seen = []; const s = mod.createSearch({ books: { query: async (t) => { seen.push(['b', t]); return { items: [{ volumeInfo: { title: 'Beta', publishedDate: '2000-01-01' } }] }; } }, movies: { find: async (o) => { seen.push(['m', o]); return { results: [{ name: 'Alpha', year: 2000 }] }; } } }); const r = await s.search('x'); assert.deepStrictEqual(seen, [['b', 'x'], ['m', { q: 'x' }]]); assert.deepStrictEqual(r.results.map((i) => i.title), ['Alpha', 'Beta']);",
        ],
      ],
      hints: ['Write one adapter per source that returns already-unified items.', 'Promise.allSettled keeps one rejection from losing the other source.'],
      why: 'This is the notification facade turned around: instead of fanning one message out to many adapters, it fans one query out and merges adapted results back. The same two ideas carry it: per-source adapters produce one uniform shape, and the facade isolates failures so partial results still reach the user.',
      skills: ['design-patterns', 'async-control-flow'],
    }),
  ]
);

// ---------- Lesson: decorator-proxy ----------

const strategyObserver = lesson(
  'strategy-observer',
  'Strategy & Observer',
  `
## Swappable behavior and change notifications

The **strategy** pattern packages each variant of an algorithm (a discount rule, a sort order, a shipping calculator) as an interchangeable function or object. The caller picks one at runtime and the code that *uses* it never branches on which one it got. In JavaScript a strategy is usually just a function stored in an object.

The **observer** pattern lets an object (the subject) notify any number of listeners when something happens, without knowing who they are. DOM events, Node's EventEmitter, Redux's \`subscribe\` and React state libraries are all observers. The non-negotiable detail is **unsubscribe**: every \`subscribe\` must hand back a way to stop listening, or long-lived pages leak listeners.

\`\`\`js
const DISCOUNTS = {
  none: (total) => total,
  percent10: (total) => total * 0.9,
  bulk: (total, qty) => (qty >= 10 ? total - 500 : total),
};
const price = (total, qty, name) => DISCOUNTS[name](total, qty);

function createEmitter() {
  const listeners = new Map();              // event -> Set of functions
  return {
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(fn);
      return () => listeners.get(event).delete(fn);   // unsubscribe
    },
    emit(event, payload) {
      for (const fn of [...(listeners.get(event) ?? [])]) fn(payload);
    },
  };
}
\`\`\`

Walk through it. \`DISCOUNTS\` is a strategy table: each entry has the same signature, so \`price\` simply looks one up and calls it. Adding a new promotion means adding an entry, not editing \`price\`. In the emitter, each event name maps to a \`Set\` of listeners. \`on\` returns a closure that deletes exactly that listener, which is the unsubscribe handle. \`emit\` iterates over a *copy* (\`[...set]\`), so a listener that unsubscribes itself mid-emit cannot disturb the loop.

### Common mistakes

- **Strategy lookups without a fallback or error.** \`DISCOUNTS[name]\` is \`undefined\` for a typo, and calling it throws a confusing TypeError.
- **Not returning an unsubscribe function**, or returning one that removes *all* listeners for the event.
- **Mutating the listener collection while iterating it.**
- **Letting one throwing listener stop the others** when the subject should be resilient.
`,
  [
    quiz({
      slug: 'quiz-strategy-benefit',
      prompt: 'A checkout has `if (method === "standard") {...} else if (method === "express") {...} else if ...` repeated in three functions. What does the strategy pattern change?',
      options: ["Each method becomes one function with a shared interface, picked once, so the three functions stop branching", "All the methods merge into one large function with a switch, so there is only one place that branches", "The branching moves into a lookup in the database, so adding a method needs a migration and no code", "Each method runs in its own worker thread, so a slow shipping quote no longer blocks the other two"],
      answer: 0,
      hints: ['Where would a new shipping method be added after the change?'],
      skills: ['strategy-pattern'],
      explanation:
        'Strategy replaces scattered conditionals with interchangeable implementations behind one interface. The choice happens once (a lookup), and every consumer just calls the chosen strategy. A new method is a new entry instead of edits in three places.',
    }),
    quiz({
      slug: 'quiz-unsubscribe',
      prompt: 'A component subscribes to a store when it mounts but never unsubscribes. What happens after it is shown and hidden 50 times?',
      options: ["The store keeps 50 stale listeners that still run and hold the old components in memory", "Nothing: the garbage collector removes a listener as soon as its component is hidden", "The store throws on the second subscription, because each function may subscribe only once", "Only the most recent listener is kept, because subscribing again replaces the previous listener"],
      answer: 0,
      hints: ['Who still holds a reference to each listener function?'],
      skills: ['observer-pattern'],
      explanation:
        'The subject keeps a reference to every listener until it is removed, so each mount adds one more. All 50 run on every change, and everything they close over stays reachable. That is the classic observer leak, and the reason subscribe returns an unsubscribe function.',
    }),
    outputEx({
      slug: 'output-emitter-unsubscribe',
      difficulty: 2,
      code: code`
        const listeners = new Set();
        const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
        const emit = (v) => { for (const fn of [...listeners]) fn(v); };

        const offA = subscribe((v) => console.log('A', v));
        subscribe((v) => console.log('B', v));
        emit(1);
        offA();
        emit(2);
        console.log(listeners.size);
      `,
      hints: ['After offA() only B remains.'],
      explanation:
        'Both listeners hear the first emit (A 1, B 1). Calling offA removes only A, so the second emit prints just B 2, and one listener remains. The unsubscribe closure targets exactly the function it was created for.',
    }),
    cx({
      slug: 'pricer',
      title: 'Discount strategies',
      fn: 'createPricer',
      sig: 'createPricer(strategies)',
      prompt:
        "Export `createPricer(strategies)` where strategies maps a name to `(subtotalCents, cart) => discountCents`. Return `{ price(cart, name) }` where cart is `{ items: [{ priceCents, qty }] }`. price computes the subtotal, asks the named strategy for a discount, clamps the discount to the range [0, subtotal], and returns `{ subtotal, discount, total }`. Unknown names throw an Error `'unknown strategy: ' + name`.",
      solution: code`
        export function createPricer(strategies) {
          return {
            price(cart, name) {
              if (!Object.hasOwn(strategies, name)) throw new Error('unknown strategy: ' + name);
              const subtotal = cart.items.reduce((sum, i) => sum + i.priceCents * i.qty, 0);
              const raw = strategies[name](subtotal, cart);
              const discount = Math.min(Math.max(raw, 0), subtotal);
              return { subtotal, discount, total: subtotal - discount };
            },
          };
        }
      `,
      tests: [
        ['applies the chosen strategy', "const p = mod.createPricer({ none: () => 0, tenOff: (s) => Math.round(s * 0.1) }); const cart = { items: [{ priceCents: 1000, qty: 2 }, { priceCents: 500, qty: 1 }] }; assert.deepStrictEqual(p.price(cart, 'tenOff'), { subtotal: 2500, discount: 250, total: 2250 }); assert.deepStrictEqual(p.price(cart, 'none'), { subtotal: 2500, discount: 0, total: 2500 });"],
        ['strategies can read the cart', "const p = mod.createPricer({ bulk: (s, cart) => (cart.items.reduce((q, i) => q + i.qty, 0) >= 10 ? 1000 : 0) }); assert.equal(p.price({ items: [{ priceCents: 300, qty: 10 }] }, 'bulk').total, 2000); assert.equal(p.price({ items: [{ priceCents: 300, qty: 9 }] }, 'bulk').total, 2700);"],
        ['discount is clamped', "const p = mod.createPricer({ huge: () => 99999, negative: () => -50 }); const cart = { items: [{ priceCents: 100, qty: 1 }] }; assert.deepStrictEqual(p.price(cart, 'huge'), { subtotal: 100, discount: 100, total: 0 }); assert.deepStrictEqual(p.price(cart, 'negative'), { subtotal: 100, discount: 0, total: 100 });"],
        ['unknown strategy', "assert.throws(() => mod.createPricer({}).price({ items: [] }, 'bogo'), { message: 'unknown strategy: bogo' });"],
      ],
      hint: 'Look the strategy up with Object.hasOwn, compute the subtotal, then clamp with Math.min/Math.max.',
      why: 'The pricer owns the invariants (a discount can never be negative or exceed the subtotal) while strategies own only the business rule. That split means a buggy promotion can never produce a negative total, and new promotions are pure additions to the table.',
      skills: ['strategy-pattern'],
    }),
    cx({
      slug: 'validate-with-rules',
      title: 'Validation rule strategies',
      fn: 'validateWith',
      sig: 'validateWith(value, rules)',
      prompt:
        "Export `validateWith(value, rules)` where rules is an array of strategy functions `(value) => string | null`. Run every rule in order and return the array of non-null messages. Also export rule factories `minLength(n)` (message `'must be at least ' + n + ' characters'`) and `matches(regex, message)`, which return rules.",
      solution: code`
        export function validateWith(value, rules) {
          return rules.map((rule) => rule(value)).filter((m) => m !== null);
        }
        export const minLength = (n) => (v) => (v.length >= n ? null : 'must be at least ' + n + ' characters');
        export const matches = (regex, message) => (v) => (regex.test(v) ? null : message);
      `,
      tests: [
        ['collects every failing message', "const rules = [mod.minLength(8), mod.matches(/[0-9]/, 'needs a digit'), mod.matches(/[A-Z]/, 'needs an uppercase letter')]; assert.deepStrictEqual(mod.validateWith('abc', rules), ['must be at least 8 characters', 'needs a digit', 'needs an uppercase letter']);"],
        ['valid value', "assert.deepStrictEqual(mod.validateWith('Secret123', [mod.minLength(8), mod.matches(/[0-9]/, 'needs a digit')]), []);"],
        ['exactly the minimum length passes', "assert.deepStrictEqual(mod.validateWith('abcdefgh', [mod.minLength(8)]), []); assert.deepStrictEqual(mod.validateWith('abcdefg', [mod.minLength(8)]), ['must be at least 8 characters']);"],
        ['custom inline rules mix with factories', "assert.equal(typeof mod.minLength, 'function', 'export minLength'); assert.deepStrictEqual(mod.validateWith('admin', [(v) => (v === 'admin' ? 'reserved name' : null), mod.minLength(3)]), ['reserved name']);"],
      ],
      hint: 'map every rule over the value, then filter out the nulls.',
      why: 'Each rule is a strategy with the same `(value) => message | null` contract, so rule lists compose freely and new rules never touch validateWith. The factories are closures that capture configuration, so building a rule list is itself a small factory job.',
      skills: ['strategy-pattern', 'crud-validation'],
    }),
    cx({
      slug: 'observable-store',
      title: 'Observable store with unsubscribe',
      fn: 'createStore',
      sig: 'createStore(initial)',
      prompt:
        'Export `createStore(initial)` returning `{ getState(), setState(updater), subscribe(listener) }`. `setState` takes a function `(state) => newState`; if the new state is `!==` the old one, store it and call every listener with `(newState, oldState)`; if it is the same reference, notify nobody. `subscribe` returns an unsubscribe function that removes just that listener (calling it twice is harmless).',
      solution: code`
        export function createStore(initial) {
          let state = initial;
          const listeners = new Set();
          return {
            getState: () => state,
            setState(updater) {
              const prev = state;
              const next = updater(prev);
              if (next === prev) return;
              state = next;
              for (const fn of [...listeners]) fn(next, prev);
            },
            subscribe(listener) {
              listeners.add(listener);
              return () => { listeners.delete(listener); };
            },
          };
        }
      `,
      tests: [
        ['notifies with new and old state', "const s = mod.createStore({ n: 0 }); const seen = []; s.subscribe((next, prev) => seen.push([prev.n, next.n])); s.setState((st) => ({ n: st.n + 1 })); assert.deepStrictEqual(seen, [[0, 1]]); assert.deepStrictEqual(s.getState(), { n: 1 });"],
        ['same reference means no notification', 'const s = mod.createStore({ n: 0 }); let calls = 0; s.subscribe(() => calls++); s.setState((st) => st); assert.equal(calls, 0);'],
        ['unsubscribe removes only that listener', "const s = mod.createStore(0); const log = []; const offA = s.subscribe((v) => log.push('a' + v)); s.subscribe((v) => log.push('b' + v)); s.setState(() => 1); offA(); offA(); s.setState(() => 2); assert.deepStrictEqual(log, ['a1', 'b1', 'b2']);"],
      ],
      hint: 'Compare the updater result to the previous state with `===` before notifying.',
      why: 'This is the core of Redux, Zustand and every React external store: an observer subject whose change detection is reference equality, which is exactly why reducers must return new objects instead of mutating. Returning a per-listener unsubscribe closure is what lets components clean up on unmount.',
      skills: ['observer-pattern', 'immutability'],
    }),
    cx({
      slug: 'emitter-challenge',
      title: 'Challenge: a robust event emitter',
      difficulty: 3,
      fn: 'createEmitter',
      sig: 'createEmitter()',
      prompt: code`
        Export \`createEmitter()\` returning:
        - \`on(event, fn)\`: subscribe; returns an unsubscribe function (idempotent: calling it again does nothing)
        - \`once(event, fn)\`: like on, but the listener is removed before its first call; also returns an unsubscribe function
        - \`emit(event, payload)\`: calls listeners in subscription order and returns the NUMBER of listeners called
        - \`listenerCount(event)\`
        Snapshot semantics: listeners added during an emit are NOT called in that emit; listeners removed during an emit (by an earlier listener) are NOT called if they have not run yet. The same function subscribed twice is called twice.
      `,
      solution: code`
        export function createEmitter() {
          const map = new Map();
          const listFor = (event) => {
            if (!map.has(event)) map.set(event, []);
            return map.get(event);
          };
          function add(event, fn, once) {
            const entry = { fn, once, active: true };
            listFor(event).push(entry);
            return () => {
              if (!entry.active) return;
              entry.active = false;
              const list = listFor(event);
              list.splice(list.indexOf(entry), 1);
            };
          }
          return {
            on: (event, fn) => add(event, fn, false),
            once: (event, fn) => add(event, fn, true),
            emit(event, payload) {
              let called = 0;
              for (const entry of [...listFor(event)]) {
                if (!entry.active) continue;
                if (entry.once) {
                  entry.active = false;
                  const list = listFor(event);
                  list.splice(list.indexOf(entry), 1);
                }
                called += 1;
                entry.fn(payload);
              }
              return called;
            },
            listenerCount: (event) => listFor(event).length,
          };
        }
      `,
      tests: [
        ['on, emit count and order', "const e = mod.createEmitter(); const log = []; e.on('x', (p) => log.push('a' + p)); e.on('x', (p) => log.push('b' + p)); assert.equal(e.emit('x', 1), 2); assert.deepStrictEqual(log, ['a1', 'b1']); assert.equal(e.emit('nothing'), 0);"],
        ['once fires a single time', "const e = mod.createEmitter(); let n = 0; e.once('ready', () => n++); assert.equal(e.listenerCount('ready'), 1); e.emit('ready'); e.emit('ready'); assert.equal(n, 1); assert.equal(e.listenerCount('ready'), 0);"],
        ['unsubscribe is idempotent and precise', "const e = mod.createEmitter(); const log = []; const fn = () => log.push('f'); const off1 = e.on('x', fn); e.on('x', fn); off1(); off1(); assert.equal(e.listenerCount('x'), 1); e.emit('x'); assert.deepStrictEqual(log, ['f']);"],
        ['listeners added during emit wait for the next emit', "const e = mod.createEmitter(); const log = []; e.on('x', () => { log.push('first'); e.on('x', () => log.push('late')); }); e.emit('x'); assert.deepStrictEqual(log, ['first']); e.emit('x'); assert.deepStrictEqual(log, ['first', 'first', 'late']);"],
        ['listeners removed during emit are skipped', "const e = mod.createEmitter(); const log = []; let offB; e.on('x', () => { log.push('a'); offB(); }); offB = e.on('x', () => log.push('b')); assert.equal(e.emit('x'), 1); assert.deepStrictEqual(log, ['a']);"],
        ['once can be cancelled before it fires; reentrant emit runs once listener only once', "const e = mod.createEmitter(); let n = 0; const off = e.once('x', () => n++); off(); e.emit('x'); assert.equal(n, 0); let m = 0; e.once('y', () => { m++; e.emit('y'); }); e.emit('y'); assert.equal(m, 1);"],
      ],
      hints: [
        'Store an entry object per subscription ({ fn, once, active }) rather than the bare function.',
        'Iterate over a copy of the list for snapshot semantics, but skip entries whose `active` flag was cleared mid-emit.',
        'For once, deactivate and remove the entry BEFORE calling it, so a reentrant emit cannot call it again.',
      ],
      explanation:
        'Entry objects make each subscription individually addressable, which gives you duplicate subscriptions, idempotent unsubscribes and cheap "is it still active?" checks. The copy-then-check loop is the standard answer to mutation during iteration: the snapshot freezes who might be called, and the active flag honors removals that happen mid-emit. Removing once-listeners before invoking them closes the reentrancy hole where a listener emits the same event.',
      skills: ['observer-pattern', 'event-driven'],
    }),
    cx({
      slug: 'price-watcher',
      title: 'Threshold watcher that fires on crossings',
      reviewOf: ref(M, 'strategy-observer', 'emitter-challenge'),
      fn: 'createPriceWatcher',
      sig: 'createPriceWatcher()',
      prompt: code`
        Export \`createPriceWatcher()\` returning \`{ watch(symbol, { above, below }, fn), update(symbol, price) }\`.
        - \`watch\` registers an observer and returns an unsubscribe function. Either threshold may be omitted.
        - \`update\` records the latest price and notifies watchers of that symbol only on a CROSSING: call \`fn({ symbol, price, direction: 'above' })\` when the price moves from \`<= above\` (or no previous price) to \`> above\`, and \`fn({ symbol, price, direction: 'below' })\` when it moves from \`>= below\` (or no previous price) to \`< below\`. Staying past a threshold does not notify again.
        - Each watcher remembers the last price it saw, so a watcher added later starts with no previous price.
      `,
      solution: code`
        export function createPriceWatcher() {
          const watchers = new Set();
          return {
            watch(symbol, { above, below }, fn) {
              const w = { symbol, above, below, fn, last: undefined };
              watchers.add(w);
              return () => { watchers.delete(w); };
            },
            update(symbol, price) {
              for (const w of [...watchers]) {
                if (w.symbol !== symbol) continue;
                const prev = w.last;
                w.last = price;
                if (w.above !== undefined && price > w.above && (prev === undefined || prev <= w.above)) w.fn({ symbol, price, direction: 'above' });
                if (w.below !== undefined && price < w.below && (prev === undefined || prev >= w.below)) w.fn({ symbol, price, direction: 'below' });
              }
            },
          };
        }
      `,
      tests: [
        ['fires once per crossing', "const w = mod.createPriceWatcher(); const log = []; w.watch('ACME', { above: 100 }, (e) => log.push(e.direction + e.price)); w.update('ACME', 90); w.update('ACME', 101); w.update('ACME', 105); w.update('ACME', 99); w.update('ACME', 120); assert.deepStrictEqual(log, ['above101', 'above120']);"],
        ['below threshold and first price', "const w = mod.createPriceWatcher(); const log = []; w.watch('X', { below: 10 }, (e) => log.push(e)); w.update('X', 5); w.update('X', 4); assert.deepStrictEqual(log, [{ symbol: 'X', price: 5, direction: 'below' }]);"],
        ['other symbols and unsubscribe', "const w = mod.createPriceWatcher(); let n = 0; const off = w.watch('A', { above: 1 }, () => n++); w.update('B', 50); assert.equal(n, 0); off(); w.update('A', 50); assert.equal(n, 0);"],
        ['late watcher has no previous price', "const w = mod.createPriceWatcher(); w.update('A', 200); const log = []; w.watch('A', { above: 100 }, (e) => log.push(e.price)); w.update('A', 210); assert.deepStrictEqual(log, [210]);"],
        ['touching a threshold is not a crossing; leaving it is', "const w = mod.createPriceWatcher(); const log = []; w.watch('A', { above: 100 }, (e) => log.push(e.direction + e.price)); w.watch('B', { below: 10 }, (e) => log.push(e.direction + e.price)); w.update('A', 100); w.update('A', 101); w.update('B', 10); w.update('B', 9); assert.deepStrictEqual(log, ['above101', 'below9']);"],
      ],
      hints: ['Keep `last` per watcher, compare previous and current against each threshold.', 'A crossing needs BOTH: the new price is past the threshold, and the previous one was not (or there was none).'],
      why: 'Same observer skeleton as the emitter (subscribe, unsubscribe handle, iterate a snapshot) but with edge-triggered notification: observers care about state CHANGES, not every update. Per-watcher memory is what makes late subscribers behave predictably.',
      skills: ['observer-pattern'],
    }),
  ]
);

// ---------- Lesson: command-chain ----------

const ORDER_TABLE_TEXT =
  "`pending` --pay--> `paid`, `pending` --cancel--> `cancelled`, `paid` --ship--> `shipped`, `paid` --refund--> `refunded`, `shipped` --deliver--> `delivered`";

const stateMachines = lesson(
  'state-machines',
  'State Machines: the Order Lifecycle',
  `
## Make illegal transitions impossible

An order is \`pending\`, then \`paid\`, then \`shipped\`, then \`delivered\`. Or it is cancelled, or refunded. When that lifecycle lives in scattered booleans (\`isPaid\`, \`isShipped\`, \`isCancelled\`), nothing stops an order from being shipped *and* cancelled. The **state pattern**, in its most practical JavaScript form a **finite state machine**, replaces the booleans with a single \`status\` and a table of allowed transitions.

\`\`\`js
const TRANSITIONS = {
  pending: { pay: 'paid', cancel: 'cancelled' },
  paid: { ship: 'shipped', refund: 'refunded' },
  shipped: { deliver: 'delivered' },
  delivered: {},
  cancelled: {},
  refunded: {},
};

function transition(status, event) {
  const next = TRANSITIONS[status]?.[event];
  if (!next) throw new Error('cannot ' + event + ' when ' + status);
  return next;
}

transition('pending', 'pay');   // 'paid'
transition('shipped', 'cancel'); // throws: cannot cancel when shipped
\`\`\`

Walk through it. The table is the whole business policy in one screen: each state lists the events it accepts and the state each event leads to. \`transition\` looks up the current state's row, then the event. A missing entry means the move is illegal, and it throws with a message that names both. Terminal states (\`delivered\`, \`cancelled\`, \`refunded\`) have empty rows, so they accept nothing.

Because the table is data, other questions become one-liners: "which buttons should the UI show?" is \`Object.keys(TRANSITIONS[status])\`. Real machines add **guards** (ship only if an address exists) and **side effects** (send an email on \`shipped\`), but the table stays the single source of truth.

### Common mistakes

- **Plain-object lookups without own-property checks.** \`TRANSITIONS.pending['constructor']\` is a function, not undefined. Use \`Object.hasOwn\` for untrusted event names.
- **Mutating the order in place** so a failed transition leaves it half-updated. Compute the next state first, then commit.
- **Encoding state in several booleans** that can contradict each other.
`,
  [
    quiz({
      slug: 'quiz-booleans-vs-status',
      prompt: 'An order record has `isPaid`, `isShipped` and `isCancelled` booleans. What is the main risk compared to a single `status` field driven by a transition table?',
      options: ["Impossible combinations (shipped and cancelled) can be stored, and every rule is re-checked everywhere", "Three boolean columns use more storage and need more indexes than one short status string", "SQL has no boolean type, so each flag needs its own lookup table and a join to read it", "No real risk: three booleans describe exactly the same states as a status field with a table"],
      answer: 0,
      hints: ['Count the possible combinations of three booleans, then count the valid ones.'],
      explanation:
        'Three booleans allow eight combinations, most of them meaningless. A single status with a transition table makes invalid states unrepresentable and puts every allowed move in one place.',
    }),
    quiz({
      slug: 'quiz-terminal-state',
      prompt: 'With the table ' + ORDER_TABLE_TEXT + ', which events can a `shipped` order accept?',
      options: ['Only `deliver`', '`deliver` and `refund`', '`cancel` and `deliver`', 'None, because it is terminal'],
      answer: 0,
      hints: ['Read the shipped row only.'],
      explanation:
        'The shipped row lists a single event, deliver. Refund is allowed only from paid in this table, and shipped is not terminal: delivered, cancelled and refunded are.',
    }),
    outputEx({
      slug: 'output-machine-replay',
      code: code`
        const T = { pending: { pay: 'paid', cancel: 'cancelled' }, paid: { ship: 'shipped' }, shipped: { deliver: 'delivered' } };
        let status = 'pending';
        for (const event of ['pay', 'cancel', 'ship', 'deliver']) {
          const next = T[status]?.[event];
          if (!next) { console.log('rejected ' + event + ' in ' + status); continue; }
          status = next;
        }
        console.log('final:', status);
      `,
      hints: ['After pay the order is paid; does paid accept cancel?'],
      explanation:
        'pay moves pending to paid; cancel is not in the paid row, so it is rejected and the status stays paid; ship and deliver then succeed. The machine simply refuses illegal events instead of corrupting state.',
    }),
    cx({
      slug: 'order-transition',
      title: 'Table-driven transitions',
      fn: 'transition',
      sig: 'transition(status, event)',
      prompt:
        'Export `transition(status, event)` for the order lifecycle ' + ORDER_TABLE_TEXT + '. Return the next status; for an illegal move throw an Error `\'cannot \' + event + \' when \' + status`. Use a transition table and own-property checks, so names like `constructor` are illegal events. Also export `availableEvents(status)` returning the allowed events sorted alphabetically (an empty array for terminal or unknown states).',
      solution: code`
        const TRANSITIONS = {
          pending: { pay: 'paid', cancel: 'cancelled' },
          paid: { ship: 'shipped', refund: 'refunded' },
          shipped: { deliver: 'delivered' },
          delivered: {},
          cancelled: {},
          refunded: {},
        };
        export function transition(status, event) {
          const row = Object.hasOwn(TRANSITIONS, status) ? TRANSITIONS[status] : null;
          if (!row || !Object.hasOwn(row, event)) throw new Error('cannot ' + event + ' when ' + status);
          return row[event];
        }
        export function availableEvents(status) {
          return Object.hasOwn(TRANSITIONS, status) ? Object.keys(TRANSITIONS[status]).sort() : [];
        }
      `,
      tests: [
        ['legal moves', "assert.equal(mod.transition('pending', 'pay'), 'paid'); assert.equal(mod.transition('paid', 'refund'), 'refunded'); assert.equal(mod.transition('shipped', 'deliver'), 'delivered');"],
        ['illegal moves', "assert.throws(() => mod.transition('shipped', 'cancel'), { message: 'cannot cancel when shipped' }); assert.throws(() => mod.transition('delivered', 'pay'), { message: 'cannot pay when delivered' }); assert.throws(() => mod.transition('pending', 'constructor'), { message: 'cannot constructor when pending' }); assert.throws(() => mod.transition('lost', 'pay'), { message: 'cannot pay when lost' });"],
        ['available events', "assert.equal(typeof mod.availableEvents, 'function', 'export availableEvents'); assert.deepStrictEqual(mod.availableEvents('pending'), ['cancel', 'pay']); assert.deepStrictEqual(mod.availableEvents('paid'), ['refund', 'ship']); assert.deepStrictEqual(mod.availableEvents('cancelled'), []); assert.deepStrictEqual(mod.availableEvents('nope'), []);"],
      ],
      hint: 'Check Object.hasOwn for the state row and for the event inside it.',
      why: 'One table answers both "is this move legal?" and "what can the user do next?", so the API and the UI can never disagree. The own-property checks matter because event names often come straight from request bodies, and inherited keys like `constructor` must not look like transitions.',
      skills: ['design-patterns'],
    }),
    cx({
      slug: 'replay-events',
      title: 'Replay an event log',
      fn: 'replay',
      sig: 'replay(events, initial = "pending")',
      prompt:
        "Export `replay(events, initial = 'pending')` that applies events with the lifecycle " + ORDER_TABLE_TEXT + ". Stop at the first illegal event. Return `{ status, applied, rejected }` where applied is how many events succeeded and rejected is the first illegal event (or null if all succeeded).",
      solution: code`
        const T = { pending: { pay: 'paid', cancel: 'cancelled' }, paid: { ship: 'shipped', refund: 'refunded' }, shipped: { deliver: 'delivered' } };
        export function replay(events, initial = 'pending') {
          let status = initial;
          let applied = 0;
          for (const event of events) {
            const row = Object.hasOwn(T, status) ? T[status] : {};
            if (!Object.hasOwn(row, event)) return { status, applied, rejected: event };
            status = row[event];
            applied += 1;
          }
          return { status, applied, rejected: null };
        }
      `,
      tests: [
        ['full happy path', "assert.deepStrictEqual(mod.replay(['pay', 'ship', 'deliver']), { status: 'delivered', applied: 3, rejected: null });"],
        ['stops at the first illegal event', "assert.deepStrictEqual(mod.replay(['pay', 'cancel', 'ship']), { status: 'paid', applied: 1, rejected: 'cancel' });"],
        ['custom initial and empty log', "assert.deepStrictEqual(mod.replay(['refund'], 'paid'), { status: 'refunded', applied: 1, rejected: null }); assert.deepStrictEqual(mod.replay([]), { status: 'pending', applied: 0, rejected: null }); assert.deepStrictEqual(mod.replay(['pay'], 'cancelled'), { status: 'cancelled', applied: 0, rejected: 'pay' });"],
      ],
      hint: 'Loop with a running status; return early on the first missing transition.',
      why: 'Replaying an event log through the machine is how event-sourced systems rebuild state and how you audit a suspicious record. Returning where and why replay stopped turns a corrupted history into a diagnosable one.',
    }),
    cx({
      slug: 'guarded-transition',
      title: 'Transitions with guards',
      fn: 'applyEvent',
      sig: 'applyEvent(order, event)',
      prompt: code`
        Orders are objects \`{ status, total, paidCents, address }\`. Export \`applyEvent(order, event)\` where event is \`{ type, ... }\`. Return a NEW order (never mutate):
        - \`pay\` (from pending): requires \`event.amountCents === order.total\`, else throw \`'amount mismatch'\`; sets status 'paid' and paidCents
        - \`ship\` (from paid): requires a non-empty \`order.address\`, else throw \`'missing address'\`; sets status 'shipped'
        - \`cancel\` (from pending): sets status 'cancelled'
        - \`refund\` (from paid): sets status 'refunded' and paidCents 0
        Any other combination throws \`'cannot ' + event.type + ' when ' + order.status\` (checked BEFORE guards).
      `,
      solution: code`
        const RULES = {
          pending: {
            pay: (o, e) => {
              if (e.amountCents !== o.total) throw new Error('amount mismatch');
              return { ...o, status: 'paid', paidCents: e.amountCents };
            },
            cancel: (o) => ({ ...o, status: 'cancelled' }),
          },
          paid: {
            ship: (o) => {
              if (!o.address) throw new Error('missing address');
              return { ...o, status: 'shipped' };
            },
            refund: (o) => ({ ...o, status: 'refunded', paidCents: 0 }),
          },
        };
        export function applyEvent(order, event) {
          const row = Object.hasOwn(RULES, order.status) ? RULES[order.status] : {};
          if (!Object.hasOwn(row, event.type)) throw new Error('cannot ' + event.type + ' when ' + order.status);
          return row[event.type](order, event);
        }
      `,
      tests: [
        ['pay then ship', "const o = { status: 'pending', total: 500, paidCents: 0, address: '1 Main St' }; const paid = mod.applyEvent(o, { type: 'pay', amountCents: 500 }); assert.deepStrictEqual(paid, { status: 'paid', total: 500, paidCents: 500, address: '1 Main St' }); assert.equal(mod.applyEvent(paid, { type: 'ship' }).status, 'shipped'); assert.equal(o.status, 'pending');"],
        ['guards', "assert.throws(() => mod.applyEvent({ status: 'pending', total: 500, paidCents: 0, address: 'x' }, { type: 'pay', amountCents: 499 }), { message: 'amount mismatch' }); assert.throws(() => mod.applyEvent({ status: 'paid', total: 5, paidCents: 5, address: '' }, { type: 'ship' }), { message: 'missing address' });"],
        ['illegal event is reported before guards', "assert.throws(() => mod.applyEvent({ status: 'shipped', total: 5, paidCents: 5, address: '' }, { type: 'pay', amountCents: 1 }), { message: 'cannot pay when shipped' });"],
        ['refund and cancel', "assert.deepStrictEqual(mod.applyEvent({ status: 'paid', total: 5, paidCents: 5, address: 'a' }, { type: 'refund' }), { status: 'refunded', total: 5, paidCents: 0, address: 'a' }); assert.equal(mod.applyEvent({ status: 'pending', total: 5, paidCents: 0, address: '' }, { type: 'cancel' }).status, 'cancelled');"],
        ['frozen orders: every transition returns a new object', "const f = Object.freeze; const pending = f({ status: 'pending', total: 5, paidCents: 0, address: 'a' }); const paid = mod.applyEvent(pending, f({ type: 'pay', amountCents: 5 })); assert.equal(mod.applyEvent(f(paid), f({ type: 'ship' })).status, 'shipped'); assert.equal(mod.applyEvent(f(paid), f({ type: 'refund' })).paidCents, 0); assert.equal(mod.applyEvent(pending, f({ type: 'cancel' })).status, 'cancelled'); assert.equal(pending.status, 'pending');"],
      ],
      hint: 'Make the table values functions `(order, event) => newOrder` that can throw for guard failures.',
      why: 'Putting guard logic inside the table entries keeps each transition self-contained: legality is checked by the table shape, business preconditions by the entry. Returning new objects means a failed guard can never leave a half-updated order behind.',
      skills: ['immutability', 'reducers'],
    }),
    cx({
      slug: 'order-machine-challenge',
      title: 'Challenge: an order machine with guards, hooks and snapshots',
      difficulty: 3,
      fn: 'createOrderMachine',
      sig: 'createOrderMachine({ total, clock, onTransition })',
      prompt: code`
        Export \`createOrderMachine({ total, clock, onTransition })\` returning \`{ dispatch(event, payload = {}), snapshot(), can(event) }\`. Lifecycle: ${ORDER_TABLE_TEXT}.
        - Initial snapshot: \`{ status: 'pending', paidCents: 0, trackingId: null, history: [] }\`.
        - Guards: \`pay\` requires \`payload.amountCents === total\` (else throw \`'amount mismatch'\`); \`ship\` requires a non-empty \`payload.trackingId\` (else throw \`'tracking id required'\`).
        - Effects: pay sets paidCents; ship sets trackingId; refund sets paidCents to 0.
        - Illegal events throw \`'cannot ' + event + ' when ' + status\`, checked before guards.
        - Each successful transition appends \`{ from, to, at: clock() }\` to history, THEN calls \`onTransition({ from, to, event })\` (if provided). If onTransition throws, the transition still stands (it is already committed) and dispatch does not throw.
        - A failed dispatch changes nothing.
        - \`snapshot()\` returns a deep copy, so callers cannot mutate internal state. \`can(event)\` reports whether the event is legal right now (ignoring guards).
        - dispatch returns the new snapshot.
      `,
      solution: code`
        const T = { pending: { pay: 'paid', cancel: 'cancelled' }, paid: { ship: 'shipped', refund: 'refunded' }, shipped: { deliver: 'delivered' } };
        export function createOrderMachine({ total, clock, onTransition }) {
          let state = { status: 'pending', paidCents: 0, trackingId: null, history: [] };
          const copy = (s) => ({ ...s, history: s.history.map((h) => ({ ...h })) });
          const can = (event) => Object.hasOwn(T, state.status) && Object.hasOwn(T[state.status], event);
          const EFFECTS = {
            pay: (s, p) => {
              if (p.amountCents !== total) throw new Error('amount mismatch');
              return { ...s, paidCents: p.amountCents };
            },
            ship: (s, p) => {
              if (!p.trackingId) throw new Error('tracking id required');
              return { ...s, trackingId: p.trackingId };
            },
            refund: (s) => ({ ...s, paidCents: 0 }),
          };
          return {
            can,
            snapshot: () => copy(state),
            dispatch(event, payload = {}) {
              if (!can(event)) throw new Error('cannot ' + event + ' when ' + state.status);
              const from = state.status;
              const to = T[from][event];
              const effect = Object.hasOwn(EFFECTS, event) ? EFFECTS[event] : (s) => s;
              const next = effect(state, payload);
              state = { ...next, status: to, history: [...state.history, { from, to, at: clock() }] };
              if (onTransition) {
                try { onTransition({ from, to, event }); } catch { /* hook failures do not undo a committed transition */ }
              }
              return copy(state);
            },
          };
        }
      `,
      tests: [
        ['full lifecycle with history and hook', "let t = 100; const seen = []; const m = mod.createOrderMachine({ total: 2500, clock: () => t++, onTransition: (e) => seen.push(e.event + ':' + e.from + '>' + e.to) }); m.dispatch('pay', { amountCents: 2500 }); m.dispatch('ship', { trackingId: 'TRK1' }); const snap = m.dispatch('deliver'); assert.deepStrictEqual(snap, { status: 'delivered', paidCents: 2500, trackingId: 'TRK1', history: [{ from: 'pending', to: 'paid', at: 100 }, { from: 'paid', to: 'shipped', at: 101 }, { from: 'shipped', to: 'delivered', at: 102 }] }); assert.deepStrictEqual(seen, ['pay:pending>paid', 'ship:paid>shipped', 'deliver:shipped>delivered']);"],
        ['guards reject and change nothing', "const m = mod.createOrderMachine({ total: 100, clock: () => 1 }); assert.throws(() => m.dispatch('pay', { amountCents: 99 }), { message: 'amount mismatch' }); assert.deepStrictEqual(m.snapshot(), { status: 'pending', paidCents: 0, trackingId: null, history: [] }); m.dispatch('pay', { amountCents: 100 }); assert.throws(() => m.dispatch('ship', {}), { message: 'tracking id required' }); assert.equal(m.snapshot().status, 'paid'); assert.equal(m.snapshot().history.length, 1);"],
        ['illegal events checked before guards', "const m = mod.createOrderMachine({ total: 100, clock: () => 1 }); assert.throws(() => m.dispatch('ship', {}), { message: 'cannot ship when pending' }); m.dispatch('cancel'); assert.throws(() => m.dispatch('pay', { amountCents: 100 }), { message: 'cannot pay when cancelled' }); assert.equal(m.can('pay'), false);"],
        ['refund resets paidCents; can() reflects the table', "const m = mod.createOrderMachine({ total: 50, clock: () => 0 }); assert.equal(m.can('pay'), true); assert.equal(m.can('ship'), false); assert.equal(m.can('constructor'), false); m.dispatch('pay', { amountCents: 50 }); const s = m.dispatch('refund'); assert.equal(s.status, 'refunded'); assert.equal(s.paidCents, 0);"],
        ['a throwing hook does not undo the transition', "const m = mod.createOrderMachine({ total: 1, clock: () => 0, onTransition: () => { throw new Error('email down'); } }); const s = m.dispatch('pay', { amountCents: 1 }); assert.equal(s.status, 'paid'); assert.equal(m.snapshot().status, 'paid');"],
        ['snapshots are deep copies', "const m = mod.createOrderMachine({ total: 1, clock: () => 7 }); const s = m.dispatch('pay', { amountCents: 1 }); s.status = 'hacked'; s.history[0].to = 'hacked'; s.history.push({}); const fresh = m.snapshot(); assert.equal(fresh.status, 'paid'); assert.deepStrictEqual(fresh.history, [{ from: 'pending', to: 'paid', at: 7 }]);"],
      ],
      hints: [
        'Order of operations: legality check, guard/effect computing the next state, commit, then hook.',
        'Compute the whole next state object before assigning it, so a guard throw leaves `state` untouched.',
        'Copy the history entries in snapshot(), not just the outer object.',
      ],
      explanation:
        'The structure mirrors production order services: the table decides legality, per-event effects enforce preconditions and compute data changes, and only after a complete new state exists is it committed. Hooks run after commit because notifications (emails, webhooks) must never be able to undo a payment that already happened; they report failures through other channels. Deep-copied snapshots keep the machine the only writer of its own state.',
      skills: ['design-patterns', 'immutability'],
    }),
    cx({
      slug: 'ticket-machine',
      title: 'A generic machine interpreter for support tickets',
      reviewOf: ref(M, 'state-machines', 'order-machine-challenge'),
      fn: 'createMachine',
      sig: 'createMachine(config)',
      prompt: code`
        Instead of hard-coding one lifecycle, interpret a config. Export \`createMachine(config)\` where config is
        \`{ initial, states: { [name]: { on: { [EVENT]: target }, final?: true } } }\`.
        Return \`{ state(), send(event), done(), visited() }\`:
        - \`send\` moves to the target state, or returns false (changing nothing) if the event is not accepted; it returns true on success. Final states accept nothing.
        - \`done()\` is true when the current state has \`final: true\`.
        - \`visited()\` is the list of states entered so far, starting with initial.
        Also throw an Error \`'invalid config: ' + target\` at creation time if any transition targets a state that is not defined.
        Example ticket config: open --START--> in_progress --RESOLVE--> resolved --CLOSE--> closed (final), resolved --REOPEN--> open.
      `,
      solution: code`
        export function createMachine(config) {
          for (const def of Object.values(config.states)) {
            for (const target of Object.values(def.on ?? {})) {
              if (!Object.hasOwn(config.states, target)) throw new Error('invalid config: ' + target);
            }
          }
          let current = config.initial;
          const visited = [current];
          const def = () => config.states[current];
          return {
            state: () => current,
            done: () => def().final === true,
            visited: () => [...visited],
            send(event) {
              const d = def();
              if (d.final) return false;
              const on = d.on ?? {};
              if (!Object.hasOwn(on, event)) return false;
              current = on[event];
              visited.push(current);
              return true;
            },
          };
        }
      `,
      tests: [
        ['ticket lifecycle with reopen', "const cfg = { initial: 'open', states: { open: { on: { START: 'in_progress' } }, in_progress: { on: { RESOLVE: 'resolved' } }, resolved: { on: { CLOSE: 'closed', REOPEN: 'open' } }, closed: { final: true } } }; const m = mod.createMachine(cfg); assert.equal(m.send('START'), true); m.send('RESOLVE'); m.send('REOPEN'); m.send('START'); m.send('RESOLVE'); m.send('CLOSE'); assert.equal(m.state(), 'closed'); assert.equal(m.done(), true); assert.deepStrictEqual(m.visited(), ['open', 'in_progress', 'resolved', 'open', 'in_progress', 'resolved', 'closed']);"],
        ['rejected events change nothing', "const m = mod.createMachine({ initial: 'a', states: { a: { on: { GO: 'b' } }, b: { final: true, on: { BACK: 'a' } } } }); assert.equal(m.send('NOPE'), false); assert.equal(m.send('toString'), false); assert.equal(m.state(), 'a'); m.send('GO'); assert.equal(m.send('BACK'), false); assert.equal(m.state(), 'b'); assert.deepStrictEqual(m.visited(), ['a', 'b']);"],
        ['invalid config detected up front', "assert.throws(() => mod.createMachine({ initial: 'a', states: { a: { on: { GO: 'ghost' } } } }), { message: 'invalid config: ghost' });"],
        ['visited() is a copy', "const m = mod.createMachine({ initial: 'a', states: { a: {} } }); m.visited().push('x'); assert.deepStrictEqual(m.visited(), ['a']); assert.equal(m.done(), false);"],
      ],
      hints: ['Validate every target against Object.hasOwn(config.states, target) before returning the machine.', 'send: reject when the current state is final or its `on` map lacks the event.'],
      why: 'The order machine hard-coded one table; this one interprets any table, which is the idea behind libraries like XState. Validating the config at creation turns a typo in a state name into an immediate, descriptive failure instead of a ticket stuck in a nonexistent state months later.',
      skills: ['design-patterns'],
    }),
  ]
);


export default module_(M, 'Code design: wiring, adapters, strategies, state machines', [di, adapterFacade, strategyObserver, stateMachines]);
