import { lesson, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { cx, ref } from './_h.mjs';

// ---------- Lesson: systems-view (final lesson of the refactoring module) ----------

const M = 'refactoring';
const L = 'systems-view';
const SD = 'system-design';

const DEFERRED =
  'const deferred = () => { let resolve, reject; const promise = new Promise((res, rej) => { resolve = res; reject = rej; }); return { promise, resolve, reject }; };\nconst flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };\n';
const SCHED =
  'const makeScheduler = () => { let now = 0; let nextId = 1; const timers = new Map(); return { setTimeout(fn, ms) { const id = nextId++; timers.set(id, { at: now + ms, fn }); return id; }, clearTimeout(id) { timers.delete(id); }, advance(ms) { now += ms; for (const [id, t] of [...timers]) if (t.at <= now) { timers.delete(id); t.fn(); } }, pending: () => timers.size }; };\n';

const EXPLANATION = `
## The same patterns, one level up

This course built patterns inside one program. Real systems are made of **services** that talk over a network, and the same patterns reappear at that scale with higher stakes:

| In-process (this course) | At service level |
|---|---|
| Adapter (\`payment-adapter\`, \`adapt-weather\`) | **Anti-corruption layer**: translate a third-party API, including its *errors*, into your own vocabulary |
| Strategy (\`shipping-strategy-table\`) | **Routing policy**: which provider, region or replica serves this request |
| Decorator (\`with-retry\`, \`circuit-breaker-challenge\`) | **Resilience wrappers**: timeouts, retries, bulkheads, circuit breakers, idempotency, often in a gateway or sidecar |
| Facade (\`quote-facade\`) | **API gateway / backend-for-frontend**: one call fans out to several services |
| Repository (\`memory-repo\`, \`sql-task-repo-challenge\`) | A repository **behind a cache**, or **across shards** |
| Unit of work (\`sql-uow-challenge\`) | Impossible across services, so you use a **saga** of steps with compensations |
| Observer (\`emitter-challenge\`) | **Domain events** between services, made reliable with an **outbox** |

> Every service in this lesson is **simulated**: plain objects with async methods standing in for HTTP clients, injected schedulers instead of real timers. The patterns are exactly what production code uses.

### Worked example: a saga instead of a transaction

In Data Access, \`sql-uow-challenge\` made a multi-row change atomic with \`BEGIN\`/\`COMMIT\`. Once payment, inventory and shipping live in three services with three databases, there is no shared transaction to roll back. A **saga** runs local steps in order and, if one fails, runs **compensating actions** for the completed steps in reverse:

\`\`\`js
async function runSaga(steps) {
  const done = [];
  for (const step of steps) {
    try {
      await step.action();
      done.push(step);                     // remember what must be undone
    } catch (err) {
      for (const s of done.reverse()) await s.compensate();   // undo newest first
      return { ok: false, failed: step.name };
    }
  }
  return { ok: true };
}
// steps: reserve stock -> charge card -> book courier
// courier fails => refund card, then release stock
\`\`\`

Line by line: each successful step is pushed onto \`done\`. On the first failure we walk \`done\` backwards, because later steps may depend on earlier ones (refund before releasing stock). A compensation is a new business action ("refund"), not a rollback, so other services may briefly see the intermediate state. That is the price of not having a distributed transaction. It is also the command pattern from \`editor-commands\` (execute plus undo) applied to services.

### Common mistakes

- **Leaking a vendor's shape.** If checkout code checks \`err.type === 'card_error'\`, swapping providers means editing checkout. Normalize at the adapter.
- **Retrying non-retryable errors.** Retrying a declined card, or failing over to a second provider after a decline, can charge a customer twice or annoy their bank. Classify errors first.
- **Decorator order.** \`withRetry(withTimeout(call))\` gives each attempt its own timeout. \`withTimeout(withRetry(call))\` caps the total. Choose on purpose.
- **Caching behind a repository without invalidation.** Every write path through the repository must evict or update the cache.
- **Publishing events outside the transaction.** If you commit and then crash before publishing, the event is lost. The outbox records it in the same commit.
`;

const drillsList = [
  cx({
    slug: 'normalize-provider-error',
    title: 'An anti-corruption layer for provider errors',
    fn: 'normalizeProviderError',
    sig: 'normalizeProviderError(provider, err)',
    prompt: code`
      In Structural Patterns, \`payment-adapter\` adapted a second provider's *success* shape. At service level you also have to adapt *failures*, because retry and failover logic needs one vocabulary.

      Export \`normalizeProviderError(provider, err)\` returning \`{ provider, kind, code }\`, where kind is \`'retryable'\`, \`'declined'\`, \`'invalid'\` or \`'unknown'\`:
      - \`'stripe'\`: \`err = { type, code }\`. \`card_error\` is declined. \`api_connection_error\` and \`rate_limit_error\` are retryable. \`invalid_request_error\` is invalid. Any other type is unknown. \`code\` is \`err.code ?? null\`.
      - \`'adyen'\`: \`err = { status, errorCode }\`. Status 429 or 500 and above is retryable, 422 is declined, any other 4xx is invalid, and anything else is unknown. \`code\` is \`err.errorCode ?? null\`.
      - Any other provider: kind \`'unknown'\`, code \`null\`.
    `,
    solution: code`
      export function normalizeProviderError(provider, err) {
        if (provider === 'stripe') {
          const map = { card_error: 'declined', api_connection_error: 'retryable', rate_limit_error: 'retryable', invalid_request_error: 'invalid' };
          return { provider, kind: map[err.type] ?? 'unknown', code: err.code ?? null };
        }
        if (provider === 'adyen') {
          const s = err.status;
          const kind = s === 429 || s >= 500 ? 'retryable' : s === 422 ? 'declined' : s >= 400 && s < 500 ? 'invalid' : 'unknown';
          return { provider, kind, code: err.errorCode ?? null };
        }
        return { provider, kind: 'unknown', code: null };
      }
    `,
    tests: [
      ['stripe', "assert.deepStrictEqual(mod.normalizeProviderError('stripe', { type: 'card_error', code: 'insufficient_funds' }), { provider: 'stripe', kind: 'declined', code: 'insufficient_funds' }); assert.deepStrictEqual(mod.normalizeProviderError('stripe', { type: 'rate_limit_error' }), { provider: 'stripe', kind: 'retryable', code: null }); assert.equal(mod.normalizeProviderError('stripe', { type: 'api_connection_error' }).kind, 'retryable'); assert.equal(mod.normalizeProviderError('stripe', { type: 'invalid_request_error' }).kind, 'invalid'); assert.equal(mod.normalizeProviderError('stripe', { type: 'weird' }).kind, 'unknown');"],
      ['adyen', "assert.deepStrictEqual(mod.normalizeProviderError('adyen', { status: 503, errorCode: '901' }), { provider: 'adyen', kind: 'retryable', code: '901' }); assert.equal(mod.normalizeProviderError('adyen', { status: 429 }).kind, 'retryable'); assert.equal(mod.normalizeProviderError('adyen', { status: 422, errorCode: '051' }).kind, 'declined'); assert.equal(mod.normalizeProviderError('adyen', { status: 401 }).kind, 'invalid'); assert.equal(mod.normalizeProviderError('adyen', { status: 302 }).kind, 'unknown');"],
      ['unknown provider', "assert.deepStrictEqual(mod.normalizeProviderError('paypal', { message: 'x' }), { provider: 'paypal', kind: 'unknown', code: null });"],
    ],
    hint: 'A lookup table handles stripe. Adyen needs status-range checks, in order: retryable, declined, invalid.',
    why: 'An anti-corruption layer is an adapter whose job is to stop a vendor\'s model from leaking into yours. Once errors share one vocabulary, a single retry decorator and a single failover strategy work for every provider. Adding a provider means writing one more branch here, not editing checkout.',
    skills: [SD, 'design-patterns'],
  }),
  cx({
    slug: 'failover-gateway',
    title: 'Failover across providers, with a strategy that respects declines',
    fn: 'createFailoverGateway',
    sig: 'createFailoverGateway(providers, classify)',
    prompt: code`
      Export \`createFailoverGateway(providers, classify)\` returning \`{ charge(req) }\`. \`providers\` is an ordered array of \`{ name, charge: async (req) => result }\`, and \`classify(name, err)\` returns a kind as in \`normalizeProviderError\`.

      \`charge\` tries providers in order and resolves to \`{ provider: name, result }\` from the first one that succeeds. When a provider throws:
      - kind \`'retryable'\`: move on to the next provider.
      - any other kind: rethrow the original error immediately. Never send a declined or invalid charge to another provider.

      If every provider fails with a retryable error, reject with \`new Error('all providers failed')\` that has an \`attempts\` property listing the provider names tried, in order.
    `,
    solution: code`
      export function createFailoverGateway(providers, classify) {
        return {
          async charge(req) {
            const attempts = [];
            for (const p of providers) {
              attempts.push(p.name);
              try {
                return { provider: p.name, result: await p.charge(req) };
              } catch (err) {
                if (classify(p.name, err) !== 'retryable') throw err;
              }
            }
            const e = new Error('all providers failed');
            e.attempts = attempts;
            throw e;
          },
        };
      }
    `,
    tests: [
      ['first healthy provider wins', "const calls = []; const gw = mod.createFailoverGateway([{ name: 'a', charge: async (r) => { calls.push('a'); throw { status: 503 }; } }, { name: 'b', charge: async (r) => { calls.push('b'); return 'ch_' + r.amount; } }, { name: 'c', charge: async () => { calls.push('c'); return 'x'; } }], (n, e) => (e.status >= 500 ? 'retryable' : 'declined')); assert.deepStrictEqual(await gw.charge({ amount: 50 }), { provider: 'b', result: 'ch_50' }); assert.deepStrictEqual(calls, ['a', 'b']);"],
      ['a decline is never failed over', "const calls = []; const declined = { status: 402 }; const gw = mod.createFailoverGateway([{ name: 'a', charge: async () => { calls.push('a'); throw declined; } }, { name: 'b', charge: async () => { calls.push('b'); return 'ok'; } }], (n, e) => (e.status >= 500 ? 'retryable' : 'declined')); await assert.rejects(gw.charge({}), (e) => e === declined); assert.deepStrictEqual(calls, ['a']);"],
      ['all retryable failures', "const gw = mod.createFailoverGateway([{ name: 'a', charge: async () => { throw { status: 500 }; } }, { name: 'b', charge: async () => { throw { status: 503 }; } }], () => 'retryable'); await assert.rejects(gw.charge({}), (e) => e.message === 'all providers failed' && JSON.stringify(e.attempts) === JSON.stringify(['a', 'b']));"],
      ['classify receives the provider name', "const seen = []; const gw = mod.createFailoverGateway([{ name: 'stripe', charge: async () => { throw { type: 'api_connection_error' }; } }, { name: 'adyen', charge: async () => 'ok' }], (n, e) => { seen.push(n); return 'retryable'; }); await gw.charge({}); assert.deepStrictEqual(seen, ['stripe']);"],
    ],
    hint: 'Loop with try/catch around `await p.charge(req)`. Only `continue` when classify says retryable.',
    why: 'This is the strategy and chain-of-responsibility patterns doing reliability work: the provider list is the strategy, and each provider gets a chance to handle the request. The classification step is what makes failover safe. Outages fail over, but a decline is a business answer that another provider must not overrule. Injecting `classify` keeps the gateway independent of any vendor.',
    skills: [SD, 'reliability'],
  }),
  cx({
    slug: 'cached-repository',
    title: 'A repository behind a cache',
    fn: 'createCachedRepository',
    sig: 'createCachedRepository(repo, cache)',
    prompt: code`
      Callers of a repository should not know whether a cache is involved, so wrap one in a decorator with the same interface. This is the cache-aside read from Performance & Caching (\`cache-aside-get\`): check the cache, and on a miss load from the source and fill the cache.

      Export \`createCachedRepository(repo, cache)\`. \`repo\` has synchronous \`findById(id)\` (record or \`undefined\`) and \`update(id, patch)\` (returns the updated record). \`cache\` is Map-like (\`has\`, \`get\`, \`set\`, \`delete\`). Return \`{ findById, update }\`:
      - \`findById\`: on a cache hit, return the cached record without touching the repo. On a miss, read the repo and cache the record only if it exists.
      - \`update\`: write through the repo first, then **delete** the id from the cache, and return the repo's result.
    `,
    solution: code`
      export function createCachedRepository(repo, cache) {
        return {
          findById(id) {
            if (cache.has(id)) return cache.get(id);
            const rec = repo.findById(id);
            if (rec !== undefined) cache.set(id, rec);
            return rec;
          },
          update(id, patch) {
            const rec = repo.update(id, patch);
            cache.delete(id);
            return rec;
          },
        };
      }
    `,
    tests: [
      ['reads hit the cache after the first load', "const rows = { 1: { id: 1, name: 'Ada' } }; let reads = 0; const repo = { findById: (id) => { reads++; return rows[id]; }, update: (id, p) => (rows[id] = { ...rows[id], ...p }) }; const r = mod.createCachedRepository(repo, new Map()); assert.deepStrictEqual(r.findById(1), { id: 1, name: 'Ada' }); r.findById(1); r.findById(1); assert.equal(reads, 1);"],
      ['update invalidates', "const rows = { 1: { id: 1, name: 'Ada' } }; let reads = 0; const repo = { findById: (id) => { reads++; return rows[id]; }, update: (id, p) => (rows[id] = { ...rows[id], ...p }) }; const cache = new Map(); const r = mod.createCachedRepository(repo, cache); r.findById(1); assert.deepStrictEqual(r.update(1, { name: 'Grace' }), { id: 1, name: 'Grace' }); assert.equal(cache.has(1), false); assert.equal(r.findById(1).name, 'Grace'); assert.equal(reads, 2);"],
      ['misses are not cached', "let reads = 0; const r = mod.createCachedRepository({ findById: () => { reads++; return undefined; }, update() {} }, new Map()); assert.equal(r.findById(9), undefined); r.findById(9); assert.equal(reads, 2);"],
      ['a failed update leaves the cache alone', "const cache = new Map([[1, { id: 1 }]]); const r = mod.createCachedRepository({ findById() {}, update() { throw new Error('conflict'); } }, cache); assert.throws(() => r.update(1, {}), /conflict/); assert.equal(cache.has(1), true);"],
    ],
    nudge: "Reads go through the cache; writes go to the repo and then remove the stale cache entry.",
    hint: 'Call `repo.update` before `cache.delete`, so a thrown error skips the delete.',
    why: 'Because the decorator keeps the repository interface, services can add or remove the cache without touching a single caller. Deleting rather than writing the new value into the cache avoids a race where two concurrent updates leave the older value cached. Deleting only after the write succeeds keeps a failed write from evicting a perfectly valid entry.',
    skills: [SD, 'caching'],
  }),
  cx({
    slug: 'with-idempotency',
    title: 'An idempotency-key decorator',
    fn: 'withIdempotency',
    sig: 'withIdempotency(handler, store)',
    prompt: code`
      In Events, Queues & Real-Time Apps, \`idempotent-handler\` skipped jobs it had already processed. At an API boundary the client sends an \`Idempotency-Key\`, and a retry must get the *same* answer without re-running the side effect.

      Export \`withIdempotency(handler, store)\` returning \`async (key, input) => result\`. \`store\` is a Map you own:
      - The first call for a key runs \`handler(input)\`. Concurrent calls with the same key share that one run.
      - Later calls with the key return the stored result without calling the handler.
      - If the handler rejects, forget the key so a retry runs it again. All callers that were waiting on that run reject with the error.
    `,
    solution: code`
      export function withIdempotency(handler, store) {
        return (key, input) => {
          if (store.has(key)) return store.get(key);
          const p = Promise.resolve()
            .then(() => handler(input))
            .catch((err) => {
              store.delete(key);
              throw err;
            });
          store.set(key, p);
          return p;
        };
      }
    `,
    tests: [
      ['retries return the stored answer', "let runs = 0; const pay = mod.withIdempotency(async (i) => { runs++; return { charged: i.amount, n: runs }; }, new Map()); const a = await pay('k1', { amount: 10 }); const b = await pay('k1', { amount: 10 }); assert.deepStrictEqual(a, { charged: 10, n: 1 }); assert.deepStrictEqual(b, a); assert.equal(runs, 1); await pay('k2', { amount: 5 }); assert.equal(runs, 2);"],
      ['concurrent duplicates share one run', DEFERRED + "const d = deferred(); let runs = 0; const pay = mod.withIdempotency(() => { runs++; return d.promise; }, new Map()); const p1 = pay('k', {}); const p2 = pay('k', {}); await flush(); assert.equal(runs, 1); d.resolve('done'); assert.deepStrictEqual(await Promise.all([p1, p2]), ['done', 'done']);"],
      ['failures are forgotten', "let runs = 0; const pay = mod.withIdempotency(async () => { runs++; if (runs === 1) throw new Error('gateway timeout'); return 'ok'; }, new Map()); await assert.rejects(pay('k', {}), /gateway timeout/); assert.equal(await pay('k', {}), 'ok'); assert.equal(runs, 2);"],
    ],
    hint: 'Store the promise, not the resolved value, so concurrent duplicates find it immediately.',
    why: 'Networks retry: proxies, mobile clients and the failover gateway above can all send the same request twice. A decorator that stores the in-flight promise under the client\'s key makes the operation idempotent without changing the handler. Forgetting failures is essential, since a cached timeout would make the key unusable forever. In production the store is a database table with a unique key, so the guarantee survives restarts and spans servers.',
    skills: [SD, 'idempotency'],
  }),
  cx({
    slug: 'with-bulkhead',
    title: 'A bulkhead decorator',
    fn: 'withBulkhead',
    sig: 'withBulkhead(fn, limit)',
    prompt: code`
      A **bulkhead** gives each dependency its own fixed pool of concurrent calls, so a slow recommendations service cannot use up every request slot and take checkout down with it. Unlike the \`limiter\` in Performance & Caching, it does **not** queue: excess calls fail fast.

      Export \`withBulkhead(fn, limit)\` returning an async wrapper with the same arguments as \`fn\`, plus an \`active()\` method on the wrapper:
      - If \`limit\` calls are already in flight, reject immediately with \`new Error('bulkhead full')\` without calling \`fn\`.
      - Otherwise call \`fn\` and resolve or reject as it does. The slot is released when the call settles either way.
    `,
    solution: code`
      export function withBulkhead(fn, limit) {
        let active = 0;
        const wrapped = async (...args) => {
          if (active >= limit) throw new Error('bulkhead full');
          active++;
          try {
            return await fn(...args);
          } finally {
            active--;
          }
        };
        wrapped.active = () => active;
        return wrapped;
      }
    `,
    tests: [
      ['rejects beyond the limit without calling fn', DEFERRED + "const ds = []; let calls = 0; const f = mod.withBulkhead((x) => { calls++; const d = deferred(); ds.push(d); return d.promise; }, 2); const a = f(1); const b = f(2); await assert.rejects(f(3), /bulkhead full/); assert.equal(calls, 2); assert.equal(f.active(), 2); ds[0].resolve('A'); assert.equal(await a, 'A'); assert.equal(f.active(), 1); const c = f(4); assert.equal(calls, 3); ds[1].resolve('B'); ds[2].resolve('C'); assert.deepStrictEqual([await b, await c], ['B', 'C']); assert.equal(f.active(), 0);"],
      ['failures release the slot', "const f = mod.withBulkhead(async () => { throw new Error('boom'); }, 1); await assert.rejects(f(), /boom/); await assert.rejects(f(), /boom/); assert.equal(f.active(), 0);"],
      ['arguments pass through', "const f = mod.withBulkhead(async (a, b) => a + b, 1); assert.equal(await f(2, 3), 5);"],
    ],
    hint: 'Count active calls in a closure, and decrement in a `finally` block.',
    why: 'A bulkhead is named after a ship\'s watertight compartments: flooding one does not sink the ship. Failing fast is the point. A queue in front of a stalled dependency only adds latency and memory pressure, while an immediate error lets the caller degrade (for example, show the page without recommendations). It is a decorator, so it composes with retry, timeout and the circuit breaker from `circuit-breaker-challenge`.',
    skills: [SD, 'reliability'],
  }),
  cx({
    slug: 'with-timeout',
    title: 'A timeout decorator on an injected scheduler',
    fn: 'withTimeout',
    sig: 'withTimeout(fn, ms, scheduler)',
    prompt: code`
      Export \`withTimeout(fn, ms, scheduler)\` returning an async wrapper. \`scheduler\` provides \`setTimeout(cb, ms)\` (returns an id) and \`clearTimeout(id)\`, so tests can use a fake clock instead of real timers.
      - Start a timer for \`ms\` and call \`fn(...args)\`. If \`fn\` settles first, resolve or reject the same way and **clear the timer**.
      - If the timer fires first, reject with \`new Error('timeout after ' + ms + 'ms')\`. A late result from \`fn\` is ignored.
    `,
    solution: code`
      export function withTimeout(fn, ms, scheduler) {
        return (...args) =>
          new Promise((resolve, reject) => {
            let done = false;
            const id = scheduler.setTimeout(() => {
              if (done) return;
              done = true;
              reject(new Error('timeout after ' + ms + 'ms'));
            }, ms);
            Promise.resolve()
              .then(() => fn(...args))
              .then(
                (v) => {
                  if (done) return;
                  done = true;
                  scheduler.clearTimeout(id);
                  resolve(v);
                },
                (e) => {
                  if (done) return;
                  done = true;
                  scheduler.clearTimeout(id);
                  reject(e);
                }
              );
          });
      }
    `,
    tests: [
      ['fast calls resolve and clear their timer', SCHED + "const s = makeScheduler(); const f = mod.withTimeout(async (x) => x * 2, 100, s); assert.equal(await f(21), 42); assert.equal(s.pending(), 0, 'timer cleared');"],
      ['slow calls time out', SCHED + DEFERRED + "const s = makeScheduler(); const d = deferred(); const f = mod.withTimeout(() => d.promise, 100, s); const p = f(); let err; p.catch((e) => { err = e; }); s.advance(99); await flush(); assert.equal(err, undefined); s.advance(1); await flush(); assert.equal(err && err.message, 'timeout after 100ms'); d.resolve('late'); await flush(); await assert.rejects(p, /timeout after 100ms/);"],
      ['errors pass through and clear the timer', SCHED + "const s = makeScheduler(); const f = mod.withTimeout(async () => { throw new Error('refused'); }, 50, s); await assert.rejects(f(), /refused/); assert.equal(s.pending(), 0);"],
    ],
    hint: 'Wrap in `new Promise`, start the timer, and guard both outcomes with a `done` flag so only the first one wins.',
    why: 'Without a timeout, a hung dependency holds a request slot indefinitely, and under load those held slots are how one slow service takes down its callers. Clearing the timer on success matters in a real server, where thousands of leftover timers are a memory leak. Injecting the scheduler is the dependency-injection lesson from Creational Patterns: the decorator is deterministic in tests and real in production.',
    skills: [SD, 'reliability'],
  }),
  cx({
    slug: 'outbox',
    title: 'The transactional outbox',
    fn: 'createOutbox',
    sig: 'createOutbox()',
    prompt: code`
      An observer that calls \`broker.publish\` right after a database commit loses the event if the process crashes in between. The **outbox** pattern writes the event to an outbox table in the same transaction, and a relay publishes it later. (Events, Queues & Real-Time Apps built a sender for such a table in \`outbox-sender\`. Here you build the table side.)

      Export \`createOutbox()\` returning \`{ record(event), pending(), relay(publish) }\`:
      - \`record\` appends \`{ id, event, sent: false }\` with ids 1, 2, 3, and so on, and returns the id.
      - \`pending()\` returns the unsent events (the \`event\` values only), oldest first.
      - \`relay(publish)\` calls \`publish(id, event)\` for each unsent entry, oldest first, marking each as sent when the call returns. It **stops at the first throw**, so later events are not published ahead of an earlier one. It returns how many entries it published this time.
    `,
    solution: code`
      export function createOutbox() {
        const rows = [];
        let nextId = 1;
        return {
          record(event) {
            const id = nextId++;
            rows.push({ id, event, sent: false });
            return id;
          },
          pending: () => rows.filter((r) => !r.sent).map((r) => r.event),
          relay(publish) {
            let count = 0;
            for (const r of rows) {
              if (r.sent) continue;
              try {
                publish(r.id, r.event);
              } catch {
                break;
              }
              r.sent = true;
              count++;
            }
            return count;
          },
        };
      }
    `,
    tests: [
      ['record and relay in order', "const o = mod.createOutbox(); assert.equal(o.record({ type: 'OrderPlaced' }), 1); o.record({ type: 'OrderPaid' }); const got = []; assert.equal(o.relay((id, e) => got.push([id, e.type])), 2); assert.deepStrictEqual(got, [[1, 'OrderPlaced'], [2, 'OrderPaid']]); assert.deepStrictEqual(o.pending(), []); assert.equal(o.relay(() => {}), 0);"],
      ['stops at the first failure, preserving order', "const o = mod.createOutbox(); ['a', 'b', 'c'].forEach((t) => o.record({ t })); const got = []; let down = true; const publish = (id, e) => { if (e.t === 'b' && down) throw new Error('broker down'); got.push(e.t); }; assert.equal(o.relay(publish), 1); assert.deepStrictEqual(o.pending(), [{ t: 'b' }, { t: 'c' }]); down = false; assert.equal(o.relay(publish), 2); assert.deepStrictEqual(got, ['a', 'b', 'c']);"],
    ],
    hint: 'Mark a row as sent only after `publish` returns without throwing, and `break` on a throw.',
    why: 'The outbox turns "commit and publish", two operations that can be split by a crash, into "commit" plus "relay until done". The relay can crash after publishing but before marking a row as sent, so delivery is at-least-once. That is why consumers need the idempotency from `with-idempotency`. Stopping at the first failure preserves per-aggregate ordering: OrderPaid is never seen before OrderPlaced.',
    skills: [SD, 'event-driven'],
  }),
  cx({
    slug: 'read-router',
    title: 'Strategy: routing reads to replicas',
    fn: 'createReadRouter',
    sig: 'createReadRouter({ primary, replicas, strategy, now, lagMs })',
    prompt: code`
      Read replicas lag behind the primary. Which node serves a read is a **strategy** you pick per use case, the same table-of-functions idea as \`shipping-strategy-table\`.

      Export \`createReadRouter({ primary, replicas, strategy, now, lagMs })\` returning \`{ route(op) }\`, where \`op\` is \`{ type: 'read' | 'write', userId }\` and the result is a node name:
      - Writes always go to \`primary\` and record \`now()\` as that user's last write.
      - \`'primary-only'\`: every read goes to the primary.
      - \`'round-robin'\`: reads cycle through \`replicas\` in order (the cursor advances only on reads served by a replica).
      - \`'read-your-writes'\`: if that user wrote less than \`lagMs\` ago, the read goes to the primary. Otherwise it is served round-robin.
      - With an empty \`replicas\` list, every read goes to the primary.
    `,
    solution: code`
      export function createReadRouter({ primary, replicas, strategy, now, lagMs }) {
        const lastWrite = new Map();
        let cursor = 0;
        const nextReplica = () => {
          if (replicas.length === 0) return primary;
          const r = replicas[cursor % replicas.length];
          cursor++;
          return r;
        };
        const strategies = {
          'primary-only': () => primary,
          'round-robin': () => nextReplica(),
          'read-your-writes': (op) => {
            const t = lastWrite.get(op.userId);
            return t !== undefined && now() - t < lagMs ? primary : nextReplica();
          },
        };
        return {
          route(op) {
            if (op.type === 'write') {
              lastWrite.set(op.userId, now());
              return primary;
            }
            return strategies[strategy](op);
          },
        };
      }
    `,
    tests: [
      ['round robin', "const r = mod.createReadRouter({ primary: 'p', replicas: ['r1', 'r2'], strategy: 'round-robin', now: () => 0, lagMs: 0 }); const out = [r.route({ type: 'read' }), r.route({ type: 'read' }), r.route({ type: 'write', userId: 'u' }), r.route({ type: 'read' })]; assert.deepStrictEqual(out, ['r1', 'r2', 'p', 'r1']);"],
      ['primary-only and no replicas', "const a = mod.createReadRouter({ primary: 'p', replicas: ['r1'], strategy: 'primary-only', now: () => 0, lagMs: 0 }); assert.equal(a.route({ type: 'read' }), 'p'); const b = mod.createReadRouter({ primary: 'p', replicas: [], strategy: 'round-robin', now: () => 0, lagMs: 0 }); assert.equal(b.route({ type: 'read' }), 'p');"],
      ['read-your-writes', "let t = 0; const r = mod.createReadRouter({ primary: 'p', replicas: ['r1', 'r2'], strategy: 'read-your-writes', now: () => t, lagMs: 1000 }); r.route({ type: 'write', userId: 'ann' }); t = 500; assert.equal(r.route({ type: 'read', userId: 'ann' }), 'p', 'ann just wrote'); assert.equal(r.route({ type: 'read', userId: 'bob' }), 'r1'); t = 1000; assert.equal(r.route({ type: 'read', userId: 'ann' }), 'r2', 'lag window passed'); assert.equal(r.route({ type: 'read', userId: 'ann' }), 'r1');"],
    ],
    nudge: "Writes behave the same under every strategy; only reads look at the strategy name.",
    hint: 'Keep a Map of userId to last write time, and one shared round-robin cursor.',
    why: 'Replicas scale reads, but a user who just saved their profile and then sees the old version thinks the save failed. Read-your-writes routing sends only that user to the primary, and only for the replication-lag window. Expressing the policies as a strategy table means switching a service from round-robin to read-your-writes is a one-word config change.',
    skills: [SD, 'consistency'],
  }),
  cx({
    slug: 'product-page-facade',
    title: 'A backend-for-frontend facade that degrades gracefully',
    fn: 'createProductPage',
    sig: 'createProductPage({ catalog, pricing, reviews })',
    prompt: code`
      \`quote-facade\` in Structural Patterns orchestrated collaborators inside one process. A backend-for-frontend does the same across services, and it has to decide which failures the page can survive.

      Export \`createProductPage({ catalog, pricing, reviews })\` returning \`{ get(id) }\`. The services expose \`catalog.get(id)\`, \`pricing.get(id)\` and \`reviews.list(id)\`, each returning a promise.
      - Start **all three calls concurrently**.
      - If catalog or pricing rejects, reject with that error (catalog's error wins if both fail).
      - If only reviews rejects, still resolve with \`reviews: []\` and \`degraded: ['reviews']\`.
      - Resolve with \`{ product, price, reviews, degraded }\` (\`degraded\` is \`[]\` when everything succeeded).
    `,
    solution: code`
      export function createProductPage({ catalog, pricing, reviews }) {
        return {
          async get(id) {
            const [c, p, r] = await Promise.allSettled([catalog.get(id), pricing.get(id), reviews.list(id)]);
            if (c.status === 'rejected') throw c.reason;
            if (p.status === 'rejected') throw p.reason;
            const ok = r.status === 'fulfilled';
            return { product: c.value, price: p.value, reviews: ok ? r.value : [], degraded: ok ? [] : ['reviews'] };
          },
        };
      }
    `,
    tests: [
      ['happy path, concurrent calls', DEFERRED + "const started = []; const ds = {}; const svc = (n) => (id) => { started.push(n); ds[n] = deferred(); return ds[n].promise; }; const page = mod.createProductPage({ catalog: { get: svc('catalog') }, pricing: { get: svc('pricing') }, reviews: { list: svc('reviews') } }); const p = page.get(7); await flush(); assert.deepStrictEqual(started, ['catalog', 'pricing', 'reviews'], 'all three start before any resolves'); ds.catalog.resolve({ id: 7 }); ds.pricing.resolve(1999); ds.reviews.resolve([{ stars: 5 }]); assert.deepStrictEqual(await p, { product: { id: 7 }, price: 1999, reviews: [{ stars: 5 }], degraded: [] });"],
      ['reviews outage degrades', "const page = mod.createProductPage({ catalog: { get: async (id) => ({ id }) }, pricing: { get: async () => 500 }, reviews: { list: async () => { throw new Error('reviews 503'); } } }); assert.deepStrictEqual(await page.get(1), { product: { id: 1 }, price: 500, reviews: [], degraded: ['reviews'] });"],
      ['catalog or pricing failure rejects', "const boom = (m) => async () => { throw new Error(m); }; const a = mod.createProductPage({ catalog: { get: boom('catalog down') }, pricing: { get: boom('pricing down') }, reviews: { list: async () => [] } }); await assert.rejects(a.get(1), /catalog down/); const b = mod.createProductPage({ catalog: { get: async () => ({}) }, pricing: { get: boom('pricing down') }, reviews: { list: async () => [] } }); await assert.rejects(b.get(1), /pricing down/);"],
    ],
    nudge: "Call all three services before awaiting any of them, so the calls run at the same time.",
    hint: '`Promise.allSettled` starts nothing by itself: call all three services first, then settle them together.',
    why: 'A facade at the edge decides what a page needs to be useful: a product without a price is useless, but a product without reviews is fine. Making that decision explicit (`degraded`) keeps a non-critical outage from becoming a full outage and gives the UI and monitoring something to show. Running the calls concurrently keeps page latency at the slowest call, not the sum of all three.',
    skills: [SD, 'reliability'],
  }),
  cx({
    slug: 'sharded-repository',
    title: 'One repository interface across shards',
    fn: 'createShardedRepository',
    sig: 'createShardedRepository(shardCount, shardFor)',
    prompt: code`
      \`memory-repo\` in Data Access hid one store behind \`create\` and \`findById\`. When data outgrows one database, the same interface can hide several.

      Export \`createShardedRepository(shardCount, shardFor)\`. Internally keep \`shardCount\` in-memory Maps. \`shardFor(id, shardCount)\` returns a shard index. Return:
      - \`create(record)\`: store a copy in shard \`shardFor(record.id, shardCount)\` and return that shard index.
      - \`findById(id)\`: look only in that id's shard, and return a copy or \`undefined\`.
      - \`findAll()\`: copies of every record from all shards, sorted by \`id\` ascending.
      - \`shardSizes()\`: an array of record counts per shard.
    `,
    solution: code`
      export function createShardedRepository(shardCount, shardFor) {
        const shards = Array.from({ length: shardCount }, () => new Map());
        const shardOf = (id) => shards[shardFor(id, shardCount)];
        return {
          create(record) {
            const i = shardFor(record.id, shardCount);
            shards[i].set(record.id, { ...record });
            return i;
          },
          findById(id) {
            const r = shardOf(id).get(id);
            return r === undefined ? undefined : { ...r };
          },
          findAll() {
            return shards
              .flatMap((s) => [...s.values()])
              .map((r) => ({ ...r }))
              .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
          },
          shardSizes: () => shards.map((s) => s.size),
        };
      }
    `,
    tests: [
      ['routes by shard and merges reads', "const repo = mod.createShardedRepository(3, (id, n) => id % n); assert.equal(repo.create({ id: 4, name: 'd' }), 1); repo.create({ id: 3, name: 'c' }); repo.create({ id: 8, name: 'h' }); repo.create({ id: 1, name: 'a' }); assert.deepStrictEqual(repo.shardSizes(), [1, 2, 1]); assert.deepStrictEqual(repo.findById(8), { id: 8, name: 'h' }); assert.equal(repo.findById(5), undefined); assert.deepStrictEqual(repo.findAll().map((r) => r.id), [1, 3, 4, 8]);"],
      ['looks only in the right shard', "const calls = []; const repo = mod.createShardedRepository(2, (id, n) => { calls.push(id); return id % n; }); repo.create({ id: 2 }); calls.length = 0; repo.findById(2); assert.deepStrictEqual(calls, [2]);"],
      ['defensive copies', "const repo = mod.createShardedRepository(2, (id, n) => id % n); const rec = { id: 1, tags: 'x' }; repo.create(rec); rec.tags = 'mutated'; assert.equal(repo.findById(1).tags, 'x'); repo.findById(1).tags = 'y'; assert.equal(repo.findAll()[0].tags, 'x');"],
    ],
    hint: 'Build an array of Maps. Every method starts by asking `shardFor` which Map to use, except `findAll`, which visits them all.',
    why: 'Point lookups by key touch exactly one shard, which is why sharding scales. Queries without the shard key (`findAll`) must scatter to every shard and gather the results, which gets more expensive as shards are added. The repository hides the routing but not that cost, and noticing which queries carry the shard key is the core design question of partitioning.',
    skills: [SD, 'partitioning'],
  }),
];

const sagaChallenge = cx({
  slug: 'saga-challenge',
  title: 'Challenge: a saga orchestrator with retries and compensation',
  difficulty: 3,
  fn: 'runSaga',
  sig: 'runSaga(steps, { classify, maxRetries })',
  prompt: code`
    Build the orchestrator from the worked example, combining three patterns from this course: **command** (each step has \`action\` and \`compensate\`, like \`editor-commands\`), **retry** as a policy (\`with-retry\`), and error **classification** (\`normalizeProviderError\`).

    Export \`async runSaga(steps, { classify, maxRetries })\`. Each step is \`{ name, action(results), compensate(results) }\`. Both are async, and \`results\` is an object you build that maps each completed step's name to its action result.

    - Run steps in order. Log \`'run:' + name\` before every attempt and \`'done:' + name\` on success, storing the result in \`results[name]\`.
    - If an action throws and \`classify(err) === 'retryable'\`, retry it, up to \`maxRetries\` extra attempts in total for that step, logging \`'retry:' + name\` before each retry.
    - If it still fails (or the error is not retryable), log \`'fail:' + name\` and compensate the **completed** steps in reverse order. Log \`'undo:' + name\` and call \`compensate(results)\`. If a compensation throws, log \`'undo-failed:' + name\`, add the name to \`stuck\`, and keep compensating the rest.
    - Resolve (never reject) with \`{ ok, results, failedStep, compensated, stuck, log }\`. On success, \`failedStep\` is \`null\` and both lists are empty. \`compensated\` lists the successfully compensated names, in the order they were undone.
  `,
  solution: code`
    export async function runSaga(steps, { classify, maxRetries }) {
      const results = {};
      const log = [];
      const done = [];
      for (const step of steps) {
        let attempt = 0;
        for (;;) {
          log.push('run:' + step.name);
          try {
            results[step.name] = await step.action(results);
            log.push('done:' + step.name);
            done.push(step);
            break;
          } catch (err) {
            if (classify(err) === 'retryable' && attempt < maxRetries) {
              attempt++;
              log.push('retry:' + step.name);
              continue;
            }
            log.push('fail:' + step.name);
            const compensated = [];
            const stuck = [];
            for (const s of [...done].reverse()) {
              log.push('undo:' + s.name);
              try {
                await s.compensate(results);
                compensated.push(s.name);
              } catch {
                log.push('undo-failed:' + s.name);
                stuck.push(s.name);
              }
            }
            return { ok: false, results, failedStep: step.name, compensated, stuck, log };
          }
        }
      }
      return { ok: true, results, failedStep: null, compensated: [], stuck: [], log };
    }
  `,
  tests: [
    ['success passes results forward', "const steps = [{ name: 'reserve', action: async () => 'res_1', compensate: async () => {} }, { name: 'charge', action: async (r) => 'ch_for_' + r.reserve, compensate: async () => {} }]; const out = await mod.runSaga(steps, { classify: () => 'invalid', maxRetries: 2 }); assert.deepStrictEqual(out, { ok: true, results: { reserve: 'res_1', charge: 'ch_for_res_1' }, failedStep: null, compensated: [], stuck: [], log: ['run:reserve', 'done:reserve', 'run:charge', 'done:charge'] });"],
    ['failure compensates completed steps in reverse', "const undone = []; const step = (name, fail) => ({ name, action: async () => { if (fail) throw new Error('no courier'); return name; }, compensate: async (r) => { undone.push(name + ':' + r[name]); } }); const out = await mod.runSaga([step('reserve'), step('charge'), step('ship', true), step('email')], { classify: () => 'invalid', maxRetries: 3 }); assert.equal(out.ok, false); assert.equal(out.failedStep, 'ship'); assert.deepStrictEqual(out.compensated, ['charge', 'reserve']); assert.deepStrictEqual(undone, ['charge:charge', 'reserve:reserve']); assert.deepStrictEqual(out.log, ['run:reserve', 'done:reserve', 'run:charge', 'done:charge', 'run:ship', 'fail:ship', 'undo:charge', 'undo:reserve']);"],
    ['retryable errors are retried up to maxRetries', "let n = 0; const flaky = { name: 'charge', action: async () => { n++; if (n < 3) throw { retry: true }; return 'ok'; }, compensate: async () => {} }; const out = await mod.runSaga([flaky], { classify: (e) => (e.retry ? 'retryable' : 'invalid'), maxRetries: 2 }); assert.equal(out.ok, true); assert.deepStrictEqual(out.log, ['run:charge', 'retry:charge', 'run:charge', 'retry:charge', 'run:charge', 'done:charge']); let m = 0; const always = { name: 'charge', action: async () => { m++; throw { retry: true }; }, compensate: async () => {} }; const out2 = await mod.runSaga([always], { classify: () => 'retryable', maxRetries: 1 }); assert.equal(m, 2); assert.equal(out2.failedStep, 'charge');"],
    ['non-retryable errors are not retried', "let n = 0; const out = await mod.runSaga([{ name: 'charge', action: async () => { n++; throw { declined: true }; }, compensate: async () => {} }], { classify: () => 'declined', maxRetries: 5 }); assert.equal(n, 1); assert.deepStrictEqual(out.log, ['run:charge', 'fail:charge']);"],
    ['a failing compensation is recorded and the rest still run', "const undone = []; const ok = (name) => ({ name, action: async () => name, compensate: async () => { undone.push(name); } }); const steps = [ok('a'), { name: 'b', action: async () => 'b', compensate: async () => { throw new Error('refund api down'); } }, ok('c'), { name: 'd', action: async () => { throw new Error('x'); }, compensate: async () => {} }]; const out = await mod.runSaga(steps, { classify: () => 'invalid', maxRetries: 0 }); assert.deepStrictEqual(out.compensated, ['c', 'a']); assert.deepStrictEqual(out.stuck, ['b']); assert.deepStrictEqual(undone, ['c', 'a']); assert.deepStrictEqual(out.log.slice(-4), ['undo:c', 'undo:b', 'undo-failed:b', 'undo:a']);"],
  ],
  hints: [
    'Use an outer loop over steps and an inner `for (;;)` loop for the attempts of one step.',
    'Push a step onto `done` only after its action succeeds. Compensate `[...done].reverse()`.',
    'Wrap each compensation in its own try/catch so one failure does not stop the others.',
  ],
  why: 'A saga is the unit-of-work idea rebuilt for a world without a shared transaction: each step commits locally, and correctness comes from compensations instead of rollback. Retrying only classified-retryable errors keeps transient blips from aborting the saga while never repeating a decline. Recording stuck compensations, instead of throwing, matters operationally: a refund that could not run must reach a human or a retry queue, not disappear in a stack trace. The log is the orchestrator\'s state, which the alternate exercise uses to recover after a crash.',
  skills: [SD, 'reliability'],
});

const pendingCompensations = cx({
  slug: 'pending-compensations',
  title: 'Recover a crashed saga from its log',
  fn: 'pendingCompensations',
  sig: 'pendingCompensations(log)',
  reviewOf: ref(M, L, 'saga-challenge'),
  prompt: code`
    The saga challenge kept its state in memory. A real orchestrator persists every event, because it can crash halfway through compensating. On restart it has to work out what is still owed from the log alone, which is the event-replay idea from \`replay-events\` in Behavioral Patterns.

    Export \`pendingCompensations(log)\`. \`log\` is an array of \`{ step, type }\`, where type is \`'done'\`, \`'failed'\` or \`'compensated'\`, in the order they happened.
    - If no entry has type \`'failed'\`, nothing is owed, so return \`[]\`.
    - Otherwise return the names of steps that are \`'done'\` but have no \`'compensated'\` entry, newest first (reverse order of their \`'done'\` entries).
  `,
  solution: code`
    export function pendingCompensations(log) {
      if (!log.some((e) => e.type === 'failed')) return [];
      const compensated = new Set(log.filter((e) => e.type === 'compensated').map((e) => e.step));
      return log
        .filter((e) => e.type === 'done' && !compensated.has(e.step))
        .map((e) => e.step)
        .reverse();
    }
  `,
  tests: [
    ['crash mid-compensation', "assert.deepStrictEqual(mod.pendingCompensations([{ step: 'reserve', type: 'done' }, { step: 'charge', type: 'done' }, { step: 'invoice', type: 'done' }, { step: 'ship', type: 'failed' }, { step: 'invoice', type: 'compensated' }]), ['charge', 'reserve']);"],
    ['nothing failed, nothing owed', "assert.deepStrictEqual(mod.pendingCompensations([{ step: 'a', type: 'done' }, { step: 'b', type: 'done' }]), []); assert.deepStrictEqual(mod.pendingCompensations([]), []);"],
    ['fully compensated', "assert.deepStrictEqual(mod.pendingCompensations([{ step: 'a', type: 'done' }, { step: 'b', type: 'failed' }, { step: 'a', type: 'compensated' }]), []);"],
    ['failure before any step completed', "assert.deepStrictEqual(mod.pendingCompensations([{ step: 'a', type: 'failed' }]), []);"],
  ],
  nudge: "Work out which steps completed and which were already compensated; what is owed is the difference, newest first.",
  hint: 'Collect compensated step names in a Set, then filter the done entries and reverse them.',
  why: 'Orchestrators survive crashes by making the log the source of truth and deriving state from it, the same replay technique state machines use. Because the derived list only contains what is still owed, re-running recovery after a second crash does no duplicate work, provided each compensation is itself idempotent. This is the operational half of the saga challenge: compensations must eventually all happen, even across restarts.',
  skills: [SD, 'reliability'],
});

const review = writtenEx({
  slug: 'review-checkout-orchestration',
  title: 'Design review: checkout across three services',
  difficulty: 2,
  format: 'pr-review',
  skills: [SD, 'design-patterns'],
  prompt: code`
    A pull request moves checkout from a monolith into services. The new handler looks like this:

        async function checkout(req) {
          const db = await pool.connect();
          await db.query('BEGIN');
          try {
            await db.query('INSERT INTO orders ...');
            await inventoryService.reserve(req.items);          // HTTP
            const charge = await stripe.charges.create(req.pay); // HTTP
            if (charge.type === 'card_error') throw new Error('declined');
            await shippingService.book(req.address);             // HTTP
            await db.query('COMMIT');
            broker.publish('OrderPlaced', { id: req.orderId });
          } catch (e) {
            await db.query('ROLLBACK');
            throw e;
          }
        }

    The author writes: "The transaction keeps everything consistent." Clients retry checkout on timeouts. Review this design using the patterns from this lesson.
  `,
  starter: 'What breaks, and when:\n\nPatterns to apply:\n\nRevised flow:\n\nTests you would want:\n',
  rubric: [
    { id: 'no-distributed-rollback', label: 'Explains that ROLLBACK undoes only the local orders row: if booking shipping fails, the stock reservation and the card charge in other services stay in place.' },
    { id: 'saga', label: 'Proposes a saga with explicit compensations (release stock, refund charge) run in reverse order, with failed compensations recorded for retry or a human.' },
    { id: 'idempotency', label: 'Notes that client retries can double-reserve or double-charge, and proposes idempotency keys passed to each service (the with-idempotency pattern).' },
    { id: 'outbox', label: 'Identifies that publishing after COMMIT can lose OrderPlaced on a crash, and proposes a transactional outbox.' },
    { id: 'acl-and-transaction-scope', label: 'Flags the vendor error shape leaking into checkout (needs an adapter or anti-corruption layer) or the DB transaction held open across slow HTTP calls (locks and connection-pool exhaustion).' },
  ],
  solution:
    'What breaks: the BEGIN/ROLLBACK only covers the local orders insert. If shippingService.book fails, the rollback deletes the order row, but inventory stays reserved and the card stays charged, because those changes were committed inside other services. Client retries on timeout make it worse: a timeout after Stripe succeeded leads to a second reservation and a second charge. The broker.publish after COMMIT is lost if the process dies between the two lines. The handler also holds a database transaction and a pooled connection open across three network calls, so a slow dependency exhausts the pool and holds locks. Finally, checking charge.type === "card_error" leaks Stripe\'s model into checkout. Patterns to apply: a saga (reserve, then charge, then book) with compensations (release stock, refund), run newest-first on failure, with failed compensations recorded and retried from a persisted log. An idempotency key derived from the order id and sent to every service, so retries return the original result instead of charging again. A payment adapter or anti-corruption layer that normalizes errors into retryable, declined and invalid, so only retryable errors are retried and declines are never failed over. Short local transactions only: insert the order as PENDING together with an outbox row in one commit, and use the outbox relay to publish OrderPlaced. Timeouts and a bulkhead around each HTTP client. Tests: inject a shipping failure and assert refund then release; simulate a timeout after a successful charge and assert that the retry does not charge twice; crash between commit and publish and assert that the relay still publishes.',
  hints: ['Which of these changes can ROLLBACK actually undo?', 'Replay the request twice, as a client retry would.'],
  explanation:
    'A database transaction gives atomicity only inside one database. Once a workflow crosses services, consistency has to be designed: sagas for multi-step changes, idempotency for retries, outboxes for events, and adapters to keep vendor details at the edge. Each of these is a pattern from this course applied one level up, which is the main point of this lesson.',
});

export default lesson('systems-view', 'Systems view: design patterns at scale', EXPLANATION, [
  quiz({
    slug: 'quiz-breaker-pattern',
    prompt: 'In Structural Patterns you built `circuit-breaker-challenge`. At service level, a circuit breaker sits between your service and a flaky dependency. Which pattern is it, structurally?',
    options: [
      'A decorator or proxy: same interface as the client it wraps, plus state deciding if calls go through',
      'An adapter, because it changes the dependency\'s interface into one that reports open and closed states',
      'A repository, because it stores failure counts',
      'A facade, because it combines several dependencies',
    ],
    answer: 0,
    hints: ['Does the caller see a different interface?'],
    skills: [SD, 'design-patterns'],
    explanation:
      'A circuit breaker wraps a client with the same method signature and controls access based on recent failures, so it is a decorator, or a proxy if you emphasize the access control. Because it keeps the interface, it can be added in a library, a gateway or a sidecar without callers changing.',
  }),
  quiz({
    slug: 'quiz-saga-vs-transaction',
    prompt: 'Payment and inventory are separate services with separate databases. Why can\'t you just wrap "charge card" and "reserve stock" in one database transaction?',
    options: [
      'Each service commits to its own database. No single transaction spans both, so a saga with compensating actions is used instead.',
      'Transactions are too slow for payments',
      'You can, as long as both services use PostgreSQL',
      'Transactions only work for SELECT queries',
    ],
    answer: 0,
    hints: ['Who owns each database?'],
    skills: [SD, 'consistency'],
    explanation:
      'A transaction is scoped to one database connection. Across services, each step commits locally, and atomicity has to be rebuilt from compensations (refund, release), which is a saga. Distributed two-phase commit exists but is rarely used between services because it couples their availability.',
  }),
  quiz({
    slug: 'quiz-acl',
    prompt: 'You integrate a shipping carrier whose API uses statuses like "PU", "IT" and "DL" and returns errors as HTML pages. Where should translation into your own vocabulary happen?',
    options: [
      'In one adapter (anti-corruption layer) at the boundary, so the rest of the system sees only your statuses',
      'In every service that reads shipment status',
      'In the frontend, close to where statuses are displayed',
      'Nowhere: use the carrier\'s statuses and error codes everywhere in the system, so all services stay consistent',
    ],
    answer: 0,
    hints: ['Think about what happens when you add a second carrier.'],
    skills: [SD, 'design-patterns'],
    explanation:
      'An anti-corruption layer is an adapter positioned at a system boundary. Translating once keeps the carrier\'s quirks out of your domain, so adding a second carrier or handling a format change touches one module. Translating everywhere spreads the coupling across the system.',
  }),
  quiz({
    slug: 'quiz-decorator-order',
    prompt: 'A call has a 2-second timeout and up to 3 retries. Which composition caps the *total* time the caller waits at 2 seconds?',
    options: ['withTimeout(withRetry(call, 3), 2000)', 'withRetry(withTimeout(call, 2000), 3)', 'Both are equivalent', 'Neither: timeouts cannot wrap retries'],
    answer: 0,
    hints: ['The outer decorator sees the inner one as a single call.'],
    skills: [SD, 'reliability'],
    explanation:
      'The outermost decorator measures everything inside it. A timeout outside the retry caps the whole sequence at 2 seconds. A retry outside the timeout gives each attempt 2 seconds, so the caller may wait up to 8. Both are useful, and the choice should be deliberate.',
  }),
  outputEx({
    slug: 'output-wrapper-order',
    difficulty: 2,
    code: code`
      const log = [];
      const named = (name) => (fn) => async (...a) => {
        log.push(name + ' in');
        try { return await fn(...a); } finally { log.push(name + ' out'); }
      };
      const call = async () => { log.push('call'); return 'ok'; };
      const stack = named('breaker')(named('retry')(named('timeout')(call)));
      stack().then((v) => {
        console.log(log.join(' > '));
        console.log(v);
      });
    `,
    hints: ['The outermost wrapper runs first on the way in and last on the way out.'],
    skills: ['system-design', 'design-patterns'],
    explanation:
      'Decorators nest like function calls: breaker wraps retry, which wraps timeout, which wraps the call. Entry order is outermost first, exit order is the reverse. In a service client this order means the breaker counts one failure per *retried* call rather than one per attempt, a design choice you can read straight from the nesting.',
  }),
  outputEx({
    slug: 'output-saga-trace',
    difficulty: 2,
    code: code`
      async function runSaga(steps) {
        const done = [];
        for (const s of steps) {
          try { await s.action(); done.push(s); console.log('done', s.name); }
          catch (e) {
            console.log('fail', s.name, '-', e.message);
            for (const d of done.reverse()) { await d.compensate(); console.log('undo', d.name); }
            return false;
          }
        }
        return true;
      }
      const ok = (name) => ({ name, action: async () => {}, compensate: async () => {} });
      const bad = { name: 'ship', action: async () => { throw new Error('no courier'); }, compensate: async () => {} };
      runSaga([ok('reserve'), ok('charge'), bad, ok('email')]).then((r) => console.log('result', r));
    `,
    hints: ['Steps after the failure never run. Compensations run newest first.'],
    skills: [SD, 'reliability'],
    explanation:
      'reserve and charge complete. ship throws, so the saga logs the failure and compensates the completed steps in reverse: charge (refund) first, then reserve (release stock). email never runs. The function returns false. The reverse order matters because later steps can depend on earlier ones.',
  }),
  ...drillsList,
  sagaChallenge,
  pendingCompensations,
  review,
]);
