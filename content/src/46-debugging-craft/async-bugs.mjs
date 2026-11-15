import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, DEFER } from './_kit.mjs';

const M = 'async-bugs';

// ---------- Lesson 1: races and ordering ----------

const races = lesson('races-ordering', 'Races and ordering bugs', `
## When the order of events is the bug

Async bugs are hard because the code looks correct line by line. The problem is *when* each line runs. A few patterns cause most of them:

- **Not waiting.** \`items.forEach(async (item) => await save(item))\` starts every save and returns immediately. \`forEach\` ignores the promises its callback returns. Use \`for...of\` with \`await\`, or \`await Promise.all(items.map(save))\`.
- **Stale responses.** Two requests are in flight; the older one finishes last and overwrites the newer result. Searching "ca" then "cat" shows results for "ca".
- **Check-then-act across an \`await\`.** \`if (!seat.owner) { await db.set(...) }\` reads, waits, then writes. Another request can slip in during the wait, and both see the seat as free.
- **Completion order instead of input order.** Pushing results into an array as promises resolve scrambles their order.

The fix is almost always to make the ordering **explicit**: await in sequence, tag requests and ignore stale ones, serialize access to shared state with a lock or queue, or use \`Promise.all\`, which keeps input order.

### Worked example: a stale search result

\`\`\`js
let latest = 0;
async function onInput(query, search, render) {
  const id = ++latest;               // tag this request
  const results = await search(query);
  if (id !== latest) return;         // a newer request started: drop this one
  render(query, results);
}
\`\`\`

The user types "ca" (id 1) and then "cat" (id 2). "cat" responds first and renders. Then "ca" responds: its \`id\` is 1 but \`latest\` is 2, so it is dropped. The check must come **after** the \`await\`, because that is when the request might have become stale.

To debug races deterministically, control when each promise resolves. In tests, use deferred promises and resolve them in the order that triggers the bug, instead of hoping real timing reproduces it.

### Common mistakes

- Adding \`setTimeout(..., 100)\` "to give it time". That hides the race on your machine and keeps it in production.
- Checking for staleness before the \`await\`, when nothing can have changed yet.
- Assuming two \`await\`s in different functions cannot interleave. Every \`await\` is a point where other code runs.
- Using \`forEach\` with an async callback and expecting the function to wait.
`, [
  outputEx({
    slug: 'output-event-loop-order',
    title: 'Sync, microtasks, then timers',
    prompt: 'Predict the exact order of the printed lines.',
    code: code`
      console.log('sync start');
      setTimeout(() => console.log('timeout'), 0);
      Promise.resolve().then(() => console.log('then'));
      queueMicrotask(() => console.log('queueMicrotask'));
      (async () => {
        console.log('async body');
        await null;
        console.log('after await');
      })();
      console.log('sync end');
    `,
    hints: ['All synchronous code runs first, including the part of the async function before its first `await`.', 'Microtasks run in the order they were queued, before any timer.'],
    explanation: 'Synchronous code runs to completion first: "sync start", "async body", "sync end". Then the microtask queue drains in order: the `.then` callback, the `queueMicrotask` callback, and the continuation after `await null`. Timers run last, even with a delay of 0.',
    skills: ['async-control-flow'],
  }),
  quiz({
    slug: 'quiz-foreach-async',
    prompt: '`async function saveAll(items) { items.forEach(async (item) => { await save(item); }); console.log("done"); }` prints "done" before any save finishes. Why?',
    options: [
      '`forEach` ignores the promises returned by its callback, so nothing waits for them',
      '`await` does not work inside arrow functions',
      '`console.log` is queued as a microtask, so it always runs before any pending save promise resolves',
      'The saves are running in a separate thread',
    ],
    answer: 0,
    hints: ['What does `forEach` do with the return value of its callback?'],
    explanation: '`forEach` calls the async callback, which returns a promise, and throws that promise away. `saveAll` never awaits anything, so it reaches "done" immediately. Use `for (const item of items) await save(item);` or `await Promise.all(items.map(save))`.',
    skills: ['async-control-flow'],
  }),
  stepsEx({
    slug: 'worked-stale-search',
    title: 'Reproducing a stale search result',
    prompt: 'Users report that typing quickly in the search box sometimes shows results for an earlier, shorter query. Reproduce it deterministically.',
    steps: [
      { text: 'The handler is `async function onInput(q) { const results = await search(q); render(q, results); }`. Real network timing makes the bug rare, so in a test replace `search` with a fake that returns a deferred promise per query.',
        question: 'Which order of events triggers the bug?', options: ['Start "ca", start "cat", resolve "cat", then resolve "ca"', 'Start "ca", resolve "ca", then start "cat" and resolve "cat"', 'Start "cat" only'], answer: 0 },
      { text: 'Start both, resolve "cat" first: the screen shows "cat" results. Then resolve "ca": its `render` runs last and overwrites the screen with "ca" results. The test now fails every time.',
        question: 'What is the cause?', options: ['Responses can arrive out of order, and the handler renders whatever finishes last', 'The search API returns results for the previous query because its cache key ignores the text', '`render` is too slow'], answer: 0 },
      { text: 'Nothing ties a response to whether it is still wanted. Tag each call with an increasing id and keep `latest` in an outer variable.',
        question: 'Where must the `id !== latest` check go?', options: ['After the `await`, right before `render`', 'Before calling `search`, when the input event first fires', 'Inside `search`'], answer: 0 },
      { text: 'After the `await` is the only place the request can have become stale. With the check there, the late "ca" response sees `id 1 !== latest 2` and is dropped. The deferred-promise test passes and stays as a regression test.' },
    ],
    hints: ['A race needs the slow response to be the older one.'],
    explanation: 'Controlling promise resolution turned a rare, timing-dependent bug into a test that fails every time. The fix makes ordering explicit: each response is checked against the newest request at the moment it arrives.',
    skills: ['async-control-flow'],
  }),
  codeEx({
    slug: 'save-all-fix',
    title: 'Ticket: "saved" before anything is saved',
    prompt:
      'Ticket #712: the import screen says "All items saved" while saves are still running, and errors from failed saves never reach the screen.\n\n' +
      'Fix `saveAll(items, save)`: save the items **one at a time, in order** (each `save` starts only after the previous one finished), resolve with the number of items saved, and if a save rejects, reject with that error without saving the remaining items.',
    starter: code`
      export async function saveAll(items, save) {
        items.forEach(async (item) => {
          await save(item);
        });
        return items.length;
      }
    `,
    solution: code`
      export async function saveAll(items, save) {
        let count = 0;
        for (const item of items) {
          await save(item);
          count++;
        }
        return count;
      }
    `,
    tests: [
      t('waits for every save, in order', `${has('saveAll')}
        const log = [];
        const save = async (item) => { log.push('start ' + item); await new Promise((r) => setTimeout(r, item === 'a' ? 15 : 1)); log.push('end ' + item); };
        const n = await mod.saveAll(['a', 'b', 'c'], save);
        assert.equal(n, 3);
        assert.deepStrictEqual(log, ['start a', 'end a', 'start b', 'end b', 'start c', 'end c']);`),
      t('a failed save rejects and stops the rest', `${has('saveAll')}
        const saved = [];
        const save = async (item) => { if (item === 2) throw new Error('disk full'); saved.push(item); };
        await assert.rejects(mod.saveAll([1, 2, 3], save), /disk full/);
        assert.deepStrictEqual(saved, [1]);`),
      t('empty list', `${has('saveAll')}
        assert.equal(await mod.saveAll([], async () => { throw new Error('no'); }), 0);`),
    ],
    hints: ['`forEach` never waits for an async callback.', 'A `for...of` loop with `await` inside runs the saves strictly one after another.'],
    explanation: 'The async `forEach` callback\'s promises were discarded, so `saveAll` returned before any save finished and rejections went unhandled. A `for...of` loop with `await` makes each save wait for the previous one, and a rejection propagates out of the loop to the caller.',
    format: 'debugging',
    skills: ['debugging', 'async-control-flow'],
  }),
  codeEx({
    slug: 'latest-only',
    title: 'Drop stale responses',
    prompt:
      'Export `latestOnly(fn)`. It returns an async function `wrapped(...args)` that calls `fn(...args)` and:\n\n' +
      '- resolves `{ stale: false, value }` if no newer call to `wrapped` started before this call\'s promise settled;\n' +
      '- resolves `{ stale: true }` if a newer call started in the meantime (whether this call succeeded or failed);\n' +
      '- rejects with the error if `fn` rejects and the call is not stale.',
    starter: S('latestOnly(fn)'),
    solution: code`
      export function latestOnly(fn) {
        let latest = 0;
        return async (...args) => {
          const id = ++latest;
          try {
            const value = await fn(...args);
            return id === latest ? { stale: false, value } : { stale: true };
          } catch (err) {
            if (id !== latest) return { stale: true };
            throw err;
          }
        };
      }
    `,
    tests: [
      t('an older response that arrives late is stale', `${has('latestOnly')}
        ${DEFER}
        const pending = {};
        const search = mod.latestOnly((q) => { pending[q] = defer(); return pending[q].promise; });
        const first = search('ca');
        const second = search('cat');
        pending.cat.resolve(['cat', 'catalog']);
        assert.deepStrictEqual(await second, { stale: false, value: ['cat', 'catalog'] });
        pending.ca.resolve(['ca', 'cab', 'cat']);
        assert.deepStrictEqual(await first, { stale: true });`),
      t('a single call is never stale', `${has('latestOnly')}
        const f = mod.latestOnly(async (x) => x * 2);
        assert.deepStrictEqual(await f(21), { stale: false, value: 42 });
        assert.deepStrictEqual(await f(5), { stale: false, value: 10 });`),
      t('errors reject unless stale', `${has('latestOnly')}
        ${DEFER}
        const ds = [];
        const f = mod.latestOnly(() => { const d = defer(); ds.push(d); return d.promise; });
        const a = f();
        const b = f();
        ds[0].reject(new Error('old failure'));
        assert.deepStrictEqual(await a, { stale: true });
        ds[1].reject(new Error('network down'));
        await assert.rejects(b, /network down/);`),
    ],
    hints: ['Keep a counter in the closure and give each call its own id.', 'Compare the call\'s id with the counter **after** the await.'],
    explanation: 'Each call captures its own id, and the shared counter records the newest call. The comparison happens after the await because staleness is about what happened while waiting. A stale failure is swallowed too: nobody is waiting for that answer any more.',
    skills: ['async-control-flow', 'closures'],
  }),
  codeEx({
    slug: 'seat-service-fix',
    title: 'Ticket: two people booked the same seat',
    prompt:
      'Ticket #730: two customers who clicked "Reserve" at the same moment both got seat 14C. The service checks the seat, awaits, then writes.\n\n' +
      'Fix `createSeatService(db)` so `reserve(seatId, user)` calls for the **same** seat run one at a time (in call order), while different seats can still proceed concurrently. A reservation for a taken seat rejects with `Error("seat <id> is taken")`. A rejected reservation must not block later ones. `db.get` and `db.set` are async.',
    starter: code`
      export function createSeatService(db) {
        return {
          async reserve(seatId, user) {
            const seat = await db.get(seatId);
            if (seat.owner) throw new Error('seat ' + seatId + ' is taken');
            await db.set(seatId, { owner: user });
            return { seatId, owner: user };
          },
        };
      }
    `,
    solution: code`
      export function createSeatService(db) {
        const tails = new Map();
        const attempt = async (seatId, user) => {
          const seat = await db.get(seatId);
          if (seat.owner) throw new Error('seat ' + seatId + ' is taken');
          await db.set(seatId, { owner: user });
          return { seatId, owner: user };
        };
        return {
          reserve(seatId, user) {
            const previous = tails.get(seatId) ?? Promise.resolve();
            const run = previous.then(() => attempt(seatId, user));
            tails.set(seatId, run.catch(() => {}));
            return run;
          },
        };
      }
    `,
    tests: [
      t('only one of two concurrent reservations wins', `${has('createSeatService')}
        const tick = () => new Promise((r) => setTimeout(r, 1));
        const rows = new Map([['14C', {}], ['14D', {}]]);
        const db = { async get(id) { await tick(); return { ...rows.get(id) }; }, async set(id, v) { await tick(); rows.set(id, v); } };
        const svc = mod.createSeatService(db);
        const results = await Promise.allSettled([svc.reserve('14C', 'ada'), svc.reserve('14C', 'bob')]);
        assert.equal(results[0].status, 'fulfilled');
        assert.deepStrictEqual(results[0].value, { seatId: '14C', owner: 'ada' });
        assert.equal(results[1].status, 'rejected');
        assert.equal(results[1].reason.message, 'seat 14C is taken');
        assert.deepStrictEqual(rows.get('14C'), { owner: 'ada' });`),
      t('different seats run concurrently', `${has('createSeatService')}
        let active = 0, maxActive = 0;
        const rows = new Map([['1A', {}], ['1B', {}]]);
        const db = {
          async get(id) { active++; maxActive = Math.max(maxActive, active); await new Promise((r) => setTimeout(r, 5)); active--; return { ...rows.get(id) }; },
          async set(id, v) { rows.set(id, v); },
        };
        const svc = mod.createSeatService(db);
        await Promise.all([svc.reserve('1A', 'x'), svc.reserve('1B', 'y')]);
        assert.equal(maxActive, 2, 'reservations for different seats should not wait for each other');`),
      t('a failure does not block the queue', `${has('createSeatService')}
        const rows = new Map([['2A', { owner: 'zed' }], ['2B', {}]]);
        const db = { async get(id) { return { ...rows.get(id) }; }, async set(id, v) { rows.set(id, v); } };
        const svc = mod.createSeatService(db);
        await assert.rejects(svc.reserve('2A', 'ada'), /seat 2A is taken/);
        rows.set('2A', {});
        assert.deepStrictEqual(await svc.reserve('2A', 'ada'), { seatId: '2A', owner: 'ada' });`),
    ],
    hints: ['Both requests read the seat before either writes it. Requests for one seat need to wait their turn.', 'Keep a `Map` from seat id to the promise of the last reservation for that seat, and chain onto it.', 'Store a version of the chain that swallows errors, so one failure does not reject every later call.'],
    explanation: 'Check-then-act is only safe if nothing can run between the check and the act, and every `await` lets other code run. Chaining each reservation onto the previous one for the same seat serializes exactly the operations that conflict. In a real database you would use a transaction or a conditional update instead; the race is the same.',
    format: 'debugging',
    skills: ['debugging', 'async-control-flow'],
  }),
  codeEx({
    slug: 'create-mutex',
    title: 'An async mutex',
    prompt:
      'Export `createMutex()` returning `{ runExclusive(fn), isLocked() }`.\n\n' +
      '- `runExclusive(fn)` runs `fn()` (which may be async) only after every previously queued `fn` has settled, and returns a promise for `fn`\'s result. Rejections reach the caller and do not stop later work.\n' +
      '- `isLocked()` is `true` while any queued or running work has not settled.',
    starter: S('createMutex()'),
    solution: code`
      export function createMutex() {
        let tail = Promise.resolve();
        let pending = 0;
        return {
          runExclusive(fn) {
            pending++;
            const run = tail.then(() => fn());
            const done = () => { pending--; };
            tail = run.then(done, done);
            return run;
          },
          isLocked() {
            return pending > 0;
          },
        };
      }
    `,
    tests: [
      t('runs work one at a time in call order', `${has('createMutex')}
        const m = mod.createMutex();
        const log = [];
        const job = (name, ms) => async () => { log.push(name + ' start'); await new Promise((r) => setTimeout(r, ms)); log.push(name + ' end'); return name; };
        const results = await Promise.all([m.runExclusive(job('a', 10)), m.runExclusive(job('b', 1)), m.runExclusive(job('c', 1))]);
        assert.deepStrictEqual(results, ['a', 'b', 'c']);
        assert.deepStrictEqual(log, ['a start', 'a end', 'b start', 'b end', 'c start', 'c end']);`),
      t('rejections propagate and the queue continues', `${has('createMutex')}
        const m = mod.createMutex();
        const failed = m.runExclusive(async () => { throw new Error('boom'); });
        const next = m.runExclusive(() => 'still runs');
        await assert.rejects(failed, /boom/);
        assert.equal(await next, 'still runs');`),
      t('isLocked tracks pending work', `${has('createMutex')}
        const m = mod.createMutex();
        assert.equal(m.isLocked(), false);
        let release;
        const p = m.runExclusive(() => new Promise((r) => { release = r; }));
        assert.equal(m.isLocked(), true);
        await new Promise((r) => setTimeout(r, 1));
        release('ok');
        assert.equal(await p, 'ok');
        await new Promise((r) => setTimeout(r, 1));
        assert.equal(m.isLocked(), false);`),
    ],
    hints: ['Keep a `tail` promise and chain each new job onto it.', 'Advance `tail` with a version that never rejects: `run.then(done, done)`.'],
    explanation: 'A promise chain is a queue: each job starts when the previous link settles. Keeping the stored tail rejection-free is the detail that matters, otherwise one failure would make every later job reject without running. A mutex like this is the general tool behind the seat fix.',
    skills: ['async-control-flow', 'closures'],
  }),
  codeEx({
    slug: 'return-await-fix',
    title: 'Ticket: the fallback profile never shows',
    prompt:
      'Ticket #744: when the profile service is down, the page should show a fallback profile. Instead the error reaches the page and it crashes, even though `loadProfile` has a try/catch.\n\n' +
      'Fix `loadProfile(fetchProfile, id)` so a rejected `fetchProfile(id)` resolves to `{ id, name: "Unknown", fallback: true }`. Successful results pass through unchanged.',
    starter: code`
      export async function loadProfile(fetchProfile, id) {
        try {
          return fetchProfile(id);
        } catch (err) {
          return { id, name: 'Unknown', fallback: true };
        }
      }
    `,
    solution: code`
      export async function loadProfile(fetchProfile, id) {
        try {
          return await fetchProfile(id);
        } catch (err) {
          return { id, name: 'Unknown', fallback: true };
        }
      }
    `,
    tests: [
      t('rejections use the fallback', `${has('loadProfile')}
        const out = await mod.loadProfile(async () => { throw new Error('503'); }, 7);
        assert.deepStrictEqual(out, { id: 7, name: 'Unknown', fallback: true });`),
      t('successes pass through', `${has('loadProfile')}
        assert.deepStrictEqual(await mod.loadProfile(async (id) => ({ id, name: 'Ada' }), 1), { id: 1, name: 'Ada' });`),
      t('late and synchronous failures also fall back', `${has('loadProfile')}
        const late = await mod.loadProfile((id) => new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 5)), 3);
        assert.deepStrictEqual(late, { id: 3, name: 'Unknown', fallback: true });
        const sync = await mod.loadProfile((id) => { throw new TypeError('bad id ' + id); }, 'u9');
        assert.deepStrictEqual(sync, { id: 'u9', name: 'Unknown', fallback: true });`),
    ],
    hints: ['`return promise` inside `try` hands the promise to the caller before it settles.', 'What would make the function wait for the promise while still inside the `try`?'],
    explanation: '`return fetchProfile(id)` returns the pending promise, and the function leaves the `try` block before the rejection happens, so the `catch` never sees it. `return await` keeps the function inside the `try` until the promise settles, which lets the `catch` handle the rejection.',
    format: 'debugging',
    skills: ['debugging', 'async-control-flow'],
  }),
  fnEx({
    slug: 'lost-updates',
    title: 'Find lost updates in an event log',
    prompt:
      'Export `findLostUpdates(events)`. Each event is `{ txn, op, key }` with `op` either `"read"` or `"write"`, listed in the order they happened.\n\n' +
      'A write by transaction A to key K is a **lost update** when A read K earlier, and some other transaction wrote K after A\'s most recent read of K and before this write. A\'s write is based on a stale read and silently overwrites the other write.\n\n' +
      'Return `[{ key, txn, overwrote }]` (one per such write, in the order of the writes), where `overwrote` is the last other transaction that wrote K in between.',
    fn: 'findLostUpdates',
    cases: [
      { args: [[{ txn: 'A', op: 'read', key: 'stock' }, { txn: 'B', op: 'read', key: 'stock' }, { txn: 'A', op: 'write', key: 'stock' }, { txn: 'B', op: 'write', key: 'stock' }]], expect: [{ key: 'stock', txn: 'B', overwrote: 'A' }] },
      { args: [[{ txn: 'A', op: 'read', key: 'x' }, { txn: 'A', op: 'write', key: 'x' }, { txn: 'B', op: 'read', key: 'x' }, { txn: 'B', op: 'write', key: 'x' }]], expect: [] },
      { args: [[{ txn: 'A', op: 'read', key: 'x' }, { txn: 'B', op: 'write', key: 'x' }, { txn: 'C', op: 'write', key: 'x' }, { txn: 'B', op: 'write', key: 'y' }, { txn: 'A', op: 'write', key: 'x' }]], expect: [{ key: 'x', txn: 'A', overwrote: 'C' }] },
      { args: [[{ txn: 'A', op: 'write', key: 'x' }, { txn: 'B', op: 'write', key: 'x' }]], expect: [] },
      { args: [[{ txn: 'A', op: 'read', key: 'x' }, { txn: 'B', op: 'write', key: 'x' }, { txn: 'A', op: 'read', key: 'x' }, { txn: 'A', op: 'write', key: 'x' }]], expect: [] },
    ],
    starter: S('findLostUpdates(events)'),
    solution: code`
      export function findLostUpdates(events) {
        const lastRead = new Map();
        const out = [];
        events.forEach((e, i) => {
          const readKey = e.txn + '|' + e.key;
          if (e.op === 'read') {
            lastRead.set(readKey, i);
            return;
          }
          if (!lastRead.has(readKey)) return;
          let overwrote = null;
          for (let j = lastRead.get(readKey) + 1; j < i; j++) {
            const other = events[j];
            if (other.op === 'write' && other.key === e.key && other.txn !== e.txn) overwrote = other.txn;
          }
          if (overwrote !== null) out.push({ key: e.key, txn: e.txn, overwrote });
        });
        return out;
      }
    `,
    hints: ['Remember the index of each transaction\'s most recent read of each key.', 'For each write, scan the events between that read and the write for another transaction\'s write to the same key.'],
    explanation: 'This is the read-modify-write race written down as data: two transactions read the same value, and the later write wins without knowing about the earlier one. Spotting the pattern in a log of reads and writes is often how a "stock went negative" incident gets explained.',
    skills: ['debugging', 'consistency'],
    reviewOf: ref(M, 'races-ordering', 'find-race'),
  }),
  codeEx({
    slug: 'fetch-all-order-fix',
    title: 'Ticket: prices next to the wrong products',
    prompt:
      'Ticket #751: the product grid sometimes shows a product with another product\'s price. `fetchAll(ids, fetchOne)` is supposed to return results in the same order as `ids`.\n\n' +
      'Fix it so all fetches still run concurrently, the result array matches the order of `ids`, and a rejection rejects `fetchAll`.',
    starter: code`
      export async function fetchAll(ids, fetchOne) {
        const results = [];
        await Promise.all(ids.map(async (id) => {
          results.push(await fetchOne(id));
        }));
        return results;
      }
    `,
    solution: code`
      export async function fetchAll(ids, fetchOne) {
        return Promise.all(ids.map((id) => fetchOne(id)));
      }
    `,
    tests: [
      t('keeps input order when responses arrive out of order', `${has('fetchAll')}
        ${DEFER}
        const ds = {};
        const p = mod.fetchAll(['a', 'b', 'c'], (id) => { ds[id] = defer(); return ds[id].promise; });
        await flush();
        assert.equal(Object.keys(ds).length, 3, 'all fetches should start before any finishes');
        ds.c.resolve({ id: 'c', price: 3 });
        await flush();
        ds.a.resolve({ id: 'a', price: 1 });
        await flush();
        ds.b.resolve({ id: 'b', price: 2 });
        assert.deepStrictEqual(await p, [{ id: 'a', price: 1 }, { id: 'b', price: 2 }, { id: 'c', price: 3 }]);`),
      t('rejections propagate', `${has('fetchAll')}
        await assert.rejects(mod.fetchAll([1, 2], async (id) => { if (id === 2) throw new Error('404'); return id; }), /404/);`),
      t('empty lists and repeated ids', `${has('fetchAll')}
        assert.deepStrictEqual(await mod.fetchAll([], async () => 'never'), []);
        const calls = [];
        const out = await mod.fetchAll([3, 1, 3], async (id) => { calls.push(id); await new Promise((r) => setTimeout(r, 10 - id * 3)); return id * 2; });
        assert.deepStrictEqual(out, [6, 2, 6]);
        assert.deepStrictEqual(calls.sort(), [1, 3, 3], 'fetch each position once');`),
    ],
    hints: ['`push` adds results in the order they finish.', '`Promise.all` already returns results in input order.'],
    explanation: 'Pushing inside the callbacks records completion order, which depends on network timing, so the bug only appeared when a later product happened to respond first. `Promise.all` places each result at the index of its input promise, whatever order they settle in.',
    format: 'debugging',
    skills: ['debugging', 'async-control-flow'],
  }),
  parsonsEx({
    slug: 'parsons-latest-only',
    title: 'Ignore stale responses',
    prompt: 'Arrange a search handler that renders only the response for the most recent query.',
    lines: [
      'let latest = 0;',
      'async function onInput(query, search, render) {',
      '  const id = ++latest;',
      '  const results = await search(query);',
      '  if (id !== latest) return;',
      '  render(query, results);',
      '}',
    ],
    distractors: ['  const id = latest;'],
    hints: ['The counter lives outside the function so every call shares it.', 'Staleness can only be known after waiting.'],
    explanation: 'Each call increments the shared counter and remembers its own value. After the `await`, a mismatch means a newer query started while this one was waiting, so its results are dropped. The distractor never increments, so every call gets the same id and nothing is ever considered stale.',
    skills: ['async-control-flow'],
  }),
  spotEx({
    slug: 'spot-stale-check',
    title: 'Old results still win',
    prompt: 'The user types "ca" and then "cat". The "cat" response arrives first, then the "ca" response. The screen ends up showing the "ca" results. Click the two lines that must change.',
    code: code`
      let latest = 0;
      async function onInput(query, search, render) {
        const id = ++latest;
        if (id !== latest) return;
        const results = await search(query);
        render(query, results);
      }`,
    bugLines: [4, 5],
    hints: ['When can `id !== latest` possibly be true?'],
    explanation: 'Line 4 checks staleness before the `await` on line 5, when nothing has had a chance to change, so the check always passes. The two lines must trade places: await the search first, then compare `id` with `latest` right before rendering.',
    skills: ['debugging', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-foreach-sum',
    title: 'Total stock is always zero',
    prompt: '`await totalStock([1, 2, 3], async () => 5)` returns `0` instead of `15`. Click the line that causes it.',
    code: code`
      async function totalStock(ids, getStock) {
        let total = 0;
        ids.forEach(async (id) => {
          total += await getStock(id);
        });
        return total;
      }`,
    bugLines: [3],
    hints: ['Does anything wait for the async callbacks?'],
    explanation: '`forEach` starts three async callbacks and discards their promises, so `return total` runs while every callback is still waiting on `getStock`. Replace line 3\'s loop with `for (const id of ids)` and `await` inside it, or sum the results of `await Promise.all(ids.map(getStock))`.',
    skills: ['debugging', 'async-control-flow'],
  }),
  codeEx({
    slug: 'find-race',
    title: 'Challenge: search every interleaving',
    difficulty: 3,
    prompt:
      'Races depend on which step runs when, so test every possible order. Export `findRace(taskA, taskB, makeState, invariant)`.\n\n' +
      '- `taskA` and `taskB` are arrays of step functions `(state) => void`. Each task\'s steps must run in their own order, but the two tasks can interleave in any way.\n' +
      '- Explore every interleaving in lexicographic order of its schedule string, where `"A"` comes before `"B"` (for two steps each: `AABB`, `ABAB`, `ABBA`, `BAAB`, `BABA`, `BBAA`).\n' +
      '- For each, create a fresh state with `makeState()`, run the steps in that order, then check `invariant(state)`.\n' +
      '- Return `{ schedule, state }` for the first interleaving that breaks the invariant, or `null` if none does.',
    starter: S('findRace(taskA, taskB, makeState, invariant)'),
    solution: code`
      export function findRace(taskA, taskB, makeState, invariant) {
        const schedules = [];
        const build = (prefix, a, b) => {
          if (a === taskA.length && b === taskB.length) { schedules.push(prefix); return; }
          if (a < taskA.length) build(prefix + 'A', a + 1, b);
          if (b < taskB.length) build(prefix + 'B', a, b + 1);
        };
        build('', 0, 0);
        for (const schedule of schedules) {
          const state = makeState();
          let a = 0;
          let b = 0;
          for (const who of schedule) {
            if (who === 'A') taskA[a++](state);
            else taskB[b++](state);
          }
          if (!invariant(state)) return { schedule, state };
        }
        return null;
      }
    `,
    tests: [
      t('finds the classic lost increment', `${has('findRace')}
        const incr = (slot) => [(s) => { s[slot] = s.count; }, (s) => { s.count = s[slot] + 1; }];
        const out = mod.findRace(incr('a'), incr('b'), () => ({ count: 0 }), (s) => s.count === 2);
        assert.equal(out.schedule, 'ABAB');
        assert.equal(out.state.count, 1);`),
      t('returns null when every interleaving is safe, after exploring all of them', `${has('findRace')}
        let made = 0;
        const atomic = [(s) => { s.count++; }];
        const out = mod.findRace([...atomic, ...atomic], [...atomic, ...atomic], () => { made++; return { count: 0 }; }, (s) => s.count === 4);
        assert.equal(out, null);
        assert.equal(made, 6, 'two steps each give 6 interleavings');`),
      t('uneven tasks and lexicographic order', `${has('findRace')}
        const order = [];
        mod.findRace([(s) => s.push('a1'), (s) => s.push('a2')], [(s) => s.push('b1')], () => { const s = []; order.push(s); return s; }, () => true);
        assert.deepStrictEqual(order.map((s) => s.join(' ')), ['a1 a2 b1', 'a1 b1 a2', 'b1 a1 a2']);`),
      t('check-then-act on a seat', `${has('findRace')}
        const reserve = (who) => [(s) => { s['saw' + who] = s.owner; }, (s) => { if (s['saw' + who] === null) { s.owner = who; s.confirmed.push(who); } }];
        const out = mod.findRace(reserve('A'), reserve('B'), () => ({ owner: null, confirmed: [] }), (s) => s.confirmed.length <= 1);
        assert.equal(out.schedule, 'ABAB');
        assert.deepStrictEqual(out.state.confirmed, ['A', 'B']);`),
    ],
    hints: ['Generate schedules recursively: try adding an `A` step first, then a `B` step.', 'Run each schedule on a fresh state, keeping a separate step index per task.'],
    explanation: 'Instead of hoping real timing hits the bad order, enumerate them all. Small step counts keep this cheap (two steps each give 6 orders), and the first failing schedule is a precise, replayable description of the race. Tools that test concurrent code systematically are built on this idea.',
    skills: ['debugging', 'async-control-flow'],
  }),
]);

// ---------- Lesson 2: lost errors and hangs ----------

const rejections = lesson('rejections-hangs', 'Lost errors, rejections, and hangs', `
## Errors that vanish and promises that never finish

Synchronous errors are loud: they throw at the line that failed. Async errors can disappear in several ways:

- **Fire-and-forget.** Calling an async function without \`await\` or \`.catch\` means a rejection has no handler. Since Node 15, an **unhandled rejection crashes the process** by default, even if the call sits inside a \`try\`.
- **Missing \`return\` in a \`.then\`.** \`.then((cart) => { api.getPrices(cart.ids); })\` returns \`undefined\`, so the next step gets \`undefined\` and the prices promise floats away unobserved.
- **Swallowing \`catch\`.** \`catch (err) { console.log(err) }\` turns a failure into \`undefined\`, and the caller crashes later somewhere unrelated.
- **\`return promise\` instead of \`return await promise\`** inside \`try\`: the function leaves the \`try\` before the rejection arrives.

The opposite problem is a **hang**: a promise that never settles. The usual cause is a code path that never calls \`resolve\` or \`reject\`, such as an error branch in a callback that just returns. Nothing crashes, nothing logs; the request simply never finishes.

### Worked example: a hang

\`\`\`js
function readConfig(readFile) {
  return new Promise((resolve) => {
    readFile('config.json', (err, text) => {
      if (err) return;              // the promise never settles
      resolve(JSON.parse(text));
    });
  });
}
\`\`\`

When the file is missing, the callback returns without settling, so \`await readConfig(...)\` waits forever. The fix is to reject on that path: \`if (err) return reject(err);\`. To *find* hangs, race suspicious promises against a timeout with a clear label, and track which labeled promises are still pending.

### Common mistakes

- Wrapping an un-awaited call in \`try\`/\`catch\` and thinking it is protected.
- Adding a global \`unhandledRejection\` handler that just logs, which hides crashes instead of fixing them.
- A timeout that never clears its timer, keeping the process alive after the work finished.
- Using \`Promise.all\` for a batch of independent checks and losing every result after the first failure; \`Promise.allSettled\` reports all of them.
`, [
  quiz({
    slug: 'quiz-unhandled',
    prompt: 'In a modern Node server, a request handler calls `audit.record(user)` (async) without `await` or `.catch`, and the audit service is down. What happens?',
    options: [
      'The rejection is unhandled, and Node prints it and exits the process with a non-zero code',
      'The rejection is silently ignored',
      'The surrounding try/catch in the handler catches it, because the call was started inside the try block',
      'Node retries the call automatically',
    ],
    answer: 0,
    hints: ['Since Node 15, what is the default behavior for an unhandled rejection?'],
    explanation: 'With no `await` and no `.catch`, nothing handles the rejection, and since Node 15 an unhandled rejection crashes the process by default. A try/catch only catches what is awaited inside it. Either `await` the call or attach a `.catch` that handles the failure deliberately.',
    skills: ['async-control-flow', 'error-handling'],
  }),
  outputEx({
    slug: 'output-missing-return',
    title: 'Where did the value go?',
    prompt: 'Predict exactly what is printed, and in which order.',
    code: code`
      Promise.resolve(2)
        .then((n) => { n * 10; })
        .then((v) => console.log('braces:', v));
      Promise.resolve(2)
        .then((n) => n * 10)
        .then((v) => console.log('no braces:', v));
    `,
    hints: ['An arrow function with a `{ }` body returns `undefined` unless it says `return`.', 'The two chains advance one step per microtask turn, alternating.'],
    explanation: 'The first chain\'s callback has a block body with no `return`, so the next `.then` receives `undefined`. The second chain uses an expression body and passes 20 along. Both chains advance one step at a time, alternating, so the first chain prints first.',
    skills: ['async-control-flow'],
  }),
  flashcard({
    slug: 'card-fire-and-forget',
    front: 'What is a "fire-and-forget" promise, and why is it dangerous?',
    back: 'A promise you start but never `await` or `.catch`. Its result is ignored, and if it rejects nothing handles it: Node reports an unhandled rejection and, by default, exits.',
    explanation: 'If work really should run in the background, attach a `.catch` that logs or records the failure on purpose, so the decision is visible in the code.',
    skills: ['async-control-flow', 'error-handling'],
  }),
  stepsEx({
    slug: 'worked-find-hang',
    title: 'Finding a request that never finishes',
    prompt: 'Some requests to `/report` never respond. There is no error in the logs. Find the hang.',
    steps: [
      { text: 'A hang means some promise never settles. The handler awaits three things: `loadUser`, `loadOrders`, and `renderPdf`. Wrap each in a labeled timeout of 5 seconds.',
        question: 'The logs now show `renderPdf timed out after 5000ms`. What do you know?', options: ['`renderPdf` returns a promise that sometimes never settles', '`renderPdf` is slow but always finishes, so the timeout is just too short', 'The database is down'], answer: 0 },
      { text: 'A timeout cannot tell "slow" from "never", but the same requests stayed stuck for hours before, so it is a hang. Inside, `renderPdf` wraps a callback API in `new Promise((resolve) => ...)`.',
        question: 'What should you look for in that wrapper?', options: ['A code path in the callback that neither resolves nor rejects', 'A missing semicolon', 'A slow loop'], answer: 0 },
      { text: 'The callback does `if (err) { log.warn("pdf failed"); return; }`. On error the promise is left pending forever. Also, the executor only takes `resolve`, so there is no way to reject.',
        question: 'What is the fix?', options: ['Take `reject` in the executor and call `reject(err)` on the error path', 'Increase the timeout to 60 seconds so the slow renders have time to finish', 'Retry `renderPdf` in a loop'], answer: 0 },
      { text: 'Rejecting on the error path turns a silent hang into a normal error, which the route returns as a 500 and logs with its cause. Keep the labeled timeout too: it is cheap insurance that turns any future hang into an error message with a name.' },
    ],
    hints: ['Labeled timeouts tell you which promise is stuck.'],
    explanation: 'Hangs produce no error, so you have to create one: a labeled timeout pinpoints which await never completes. The cause was a callback path that never settled the promise, the most common source of hangs in promise wrappers.',
    skills: ['async-control-flow'],
  }),
  codeEx({
    slug: 'read-config-fix',
    title: 'Ticket: the server hangs at startup',
    prompt:
      'Ticket #760: when `config.json` is missing, the server neither starts nor crashes. It just hangs.\n\n' +
      'Fix `readConfigAsync(readFile)`. `readFile(name, callback)` calls `callback(err, text)` later. The returned promise must reject with `err` when there is an error, reject with the `SyntaxError` when the text is not valid JSON, and otherwise resolve with the parsed object.',
    starter: code`
      export function readConfigAsync(readFile) {
        return new Promise((resolve) => {
          readFile('config.json', (err, text) => {
            if (err) {
              console.log('config read failed');
              return;
            }
            resolve(JSON.parse(text));
          });
        });
      }
    `,
    solution: code`
      export function readConfigAsync(readFile) {
        return new Promise((resolve, reject) => {
          readFile('config.json', (err, text) => {
            if (err) return reject(err);
            try {
              resolve(JSON.parse(text));
            } catch (parseError) {
              reject(parseError);
            }
          });
        });
      }
    `,
    tests: [
      t('read errors reject instead of hanging', `${has('readConfigAsync')}
        const missing = Object.assign(new Error('ENOENT: no such file'), { code: 'ENOENT' });
        const readFile = (name, cb) => setTimeout(() => cb(missing), 1);
        const outcome = await Promise.race([
          mod.readConfigAsync(readFile).then(() => 'resolved', (e) => e),
          new Promise((r) => setTimeout(() => r('still pending after 200ms'), 200)),
        ]);
        assert.equal(outcome, missing, 'expected the read error, got: ' + outcome);`),
      t('bad JSON rejects with a SyntaxError', `${has('readConfigAsync')}
        let escaped = null;
        const onUncaught = (e) => { escaped = e; };
        process.on('uncaughtException', onUncaught);
        try {
          const readFile = (name, cb) => setTimeout(() => cb(null, '{port:'), 1);
          const outcome = await Promise.race([
            mod.readConfigAsync(readFile).then(() => 'resolved', (e) => e),
            new Promise((r) => setTimeout(() => r('still pending after 200ms'), 200)),
          ]);
          assert.equal(escaped, null, 'the parse error escaped the promise as an uncaught exception, which would crash the process');
          assert.ok(outcome instanceof SyntaxError, 'expected a SyntaxError, got: ' + outcome);
        } finally {
          process.off('uncaughtException', onUncaught);
        }`),
      t('valid config resolves', `${has('readConfigAsync')}
        const readFile = (name, cb) => setTimeout(() => cb(null, name === 'config.json' ? '{"port":8080}' : ''), 1);
        assert.deepStrictEqual(await mod.readConfigAsync(readFile), { port: 8080 });`),
    ],
    hints: ['The executor never takes `reject`, so it has no way to fail.', 'A `JSON.parse` error inside a later callback is not caught by the promise; catch it yourself.'],
    explanation: 'Every path through a promise wrapper must settle it. The error branch returned without settling, which is a silent hang, and a parse error thrown inside an asynchronous callback escapes the promise entirely and crashes the process instead of rejecting. Taking `reject` and wrapping the parse covers both paths.',
    format: 'debugging',
    skills: ['debugging', 'error-handling'],
  }),
  codeEx({
    slug: 'with-timeout',
    title: 'A labeled timeout',
    prompt:
      'Export `withTimeout(promise, ms, label, timers = { setTimeout, clearTimeout })`.\n\n' +
      '- Resolve or reject the same way `promise` does if it settles within `ms`.\n' +
      '- Otherwise reject with an `Error` whose `name` is `"TimeoutError"` and whose message is `"<label> timed out after <ms>ms"`.\n' +
      '- Always clear the timer once `promise` settles, using `timers.clearTimeout` with the id returned by `timers.setTimeout`, so a finished operation does not keep the process alive.',
    starter: S('withTimeout(promise, ms, label, timers = { setTimeout, clearTimeout })'),
    solution: code`
      export function withTimeout(promise, ms, label, timers = { setTimeout, clearTimeout }) {
        let id;
        const timeout = new Promise((_, reject) => {
          id = timers.setTimeout(() => {
            const err = new Error(label + ' timed out after ' + ms + 'ms');
            err.name = 'TimeoutError';
            reject(err);
          }, ms);
        });
        return Promise.race([promise, timeout]).finally(() => timers.clearTimeout(id));
      }
    `,
    tests: [
      t('times out with a labeled error', `${has('withTimeout')}
        const never = new Promise(() => {});
        await assert.rejects(mod.withTimeout(never, 20, 'renderPdf'), (e) => e.name === 'TimeoutError' && e.message === 'renderPdf timed out after 20ms');`),
      t('passes through results and errors', `${has('withTimeout')}
        assert.equal(await mod.withTimeout(Promise.resolve(42), 50, 'x'), 42);
        await assert.rejects(mod.withTimeout(Promise.reject(new Error('boom')), 50, 'x'), /boom/);`),
      t('clears its timer', `${has('withTimeout')}
        const cleared = [];
        const timers = { setTimeout: (fn, ms) => ({ fn, ms, id: 'timer-1' }), clearTimeout: (h) => cleared.push(h && h.id) };
        assert.equal(await mod.withTimeout(Promise.resolve('ok'), 1000, 'x', timers), 'ok');
        assert.deepStrictEqual(cleared, ['timer-1']);
        await assert.rejects(mod.withTimeout(Promise.reject(new Error('no')), 1000, 'x', timers));
        assert.deepStrictEqual(cleared, ['timer-1', 'timer-1']);`),
    ],
    hints: ['Race the promise against one that rejects from a timer.', 'Use `.finally` to clear the timer whichever way the race ends.'],
    explanation: 'A timeout converts a silent hang into an error with a name, which is the first step to finding it. Clearing the timer matters: an uncleared timer keeps Node\'s event loop alive and delays shutdown, a small leak that is easy to miss.',
    skills: ['async-control-flow', 'reliability'],
  }),
  codeEx({
    slug: 'cart-total-fix',
    title: 'Ticket: "Cannot read properties of undefined (reading \'reduce\')"',
    prompt:
      'Ticket #771: the cart total fails with `TypeError: Cannot read properties of undefined (reading \'reduce\')`, although `api.getPrices` returns an array.\n\n' +
      'Fix `getCartTotal(api)`: it loads the cart, then the prices for `cart.ids`, and resolves with their sum. Errors from either call must reject the returned promise.',
    starter: code`
      export function getCartTotal(api) {
        return api
          .getCart()
          .then((cart) => {
            api.getPrices(cart.ids);
          })
          .then((prices) => prices.reduce((sum, p) => sum + p, 0));
      }
    `,
    solution: code`
      export function getCartTotal(api) {
        return api
          .getCart()
          .then((cart) => {
            return api.getPrices(cart.ids);
          })
          .then((prices) => prices.reduce((sum, p) => sum + p, 0));
      }
    `,
    tests: [
      t('sums the prices', `${has('getCartTotal')}
        const api = { getCart: async () => ({ ids: [1, 2, 3] }), getPrices: async (ids) => ids.map((id) => id * 100) };
        assert.equal(await mod.getCartTotal(api), 600);`),
      t('price errors reject the total', `${has('getCartTotal')}
        const api = { getCart: async () => ({ ids: [1] }), getPrices: async () => { throw new Error('price service down'); } };
        await assert.rejects(mod.getCartTotal(api), /price service down/);`),
      t('empty carts and cart errors', `${has('getCartTotal')}
        const seen = [];
        const empty = { getCart: async () => ({ ids: [] }), getPrices: async (ids) => { seen.push(ids); return []; } };
        assert.equal(await mod.getCartTotal(empty), 0);
        assert.deepStrictEqual(seen, [[]], 'getPrices receives cart.ids');
        const down = { getCart: async () => { throw new Error('cart service down'); }, getPrices: async () => [1] };
        await assert.rejects(mod.getCartTotal(down), /cart service down/);`),
    ],
    hints: ['What does a `.then` callback with a `{ }` body and no `return` pass to the next step?', 'Return `api.getPrices(cart.ids)` from the first callback, so the next `.then` waits for it and receives the prices (or its error).'],
    explanation: 'Without `return`, the first callback resolves to `undefined`, so the next step tries `undefined.reduce`. The prices promise also floats unobserved, so its errors would become unhandled rejections. Returning it links it into the chain: the next step waits for it and receives its value or its error.',
    format: 'debugging',
    skills: ['debugging', 'async-control-flow'],
  }),
  codeEx({
    slug: 'pending-tracker',
    title: 'Track what is still pending',
    prompt:
      'When a request hangs, the question is "what is it still waiting for?". Export `createPendingTracker()` returning `{ track(label, promise), pending(), settled() }`.\n\n' +
      '- `track` returns the **same** `promise` it was given, and records when it settles.\n' +
      '- `pending()` returns the labels that have not settled yet, in the order they were tracked.\n' +
      '- `settled()` returns `[{ label, status }]` in the order they settled, with `status` `"fulfilled"` or `"rejected"`.\n' +
      '- Tracking must not cause unhandled rejections, and must not swallow the rejection for whoever awaits the returned promise.',
    starter: S('createPendingTracker()'),
    solution: code`
      export function createPendingTracker() {
        const open = [];
        const done = [];
        return {
          track(label, promise) {
            const entry = { label };
            open.push(entry);
            const finish = (status) => {
              open.splice(open.indexOf(entry), 1);
              done.push({ label, status });
            };
            promise.then(() => finish('fulfilled'), () => finish('rejected'));
            return promise;
          },
          pending() {
            return open.map((e) => e.label);
          },
          settled() {
            return done.map((d) => ({ ...d }));
          },
        };
      }
    `,
    tests: [
      t('shows which work is still pending', `${has('createPendingTracker')}
        ${DEFER}
        const tr = mod.createPendingTracker();
        const user = defer(), orders = defer(), pdf = defer();
        tr.track('loadUser', user.promise);
        tr.track('loadOrders', orders.promise);
        tr.track('renderPdf', pdf.promise);
        assert.deepStrictEqual(tr.pending(), ['loadUser', 'loadOrders', 'renderPdf']);
        orders.resolve([]); user.resolve({});
        await flush();
        assert.deepStrictEqual(tr.pending(), ['renderPdf']);
        assert.deepStrictEqual(tr.settled(), [{ label: 'loadOrders', status: 'fulfilled' }, { label: 'loadUser', status: 'fulfilled' }]);`),
      t('returns the same promise and records rejections', `${has('createPendingTracker')}
        ${DEFER}
        const tr = mod.createPendingTracker();
        const d = defer();
        const p = tr.track('charge', d.promise);
        assert.equal(p, d.promise, 'track must return the promise it was given');
        d.reject(new Error('card declined'));
        await assert.rejects(p, /card declined/);
        await flush();
        assert.deepStrictEqual(tr.pending(), []);
        assert.deepStrictEqual(tr.settled(), [{ label: 'charge', status: 'rejected' }]);`),
      t('does not create unhandled rejections', `${has('createPendingTracker')}
        let unhandled = 0;
        const onUnhandled = () => { unhandled++; };
        process.on('unhandledRejection', onUnhandled);
        try {
          const tr = mod.createPendingTracker();
          const p = Promise.reject(new Error('x'));
          tr.track('a', p).catch(() => {});
          await new Promise((r) => setTimeout(r, 10));
          assert.equal(unhandled, 0);
        } finally {
          process.off('unhandledRejection', onUnhandled);
        }`),
    ],
    hints: ['Attach `.then(onFulfilled, onRejected)` for bookkeeping, but return the original promise.', 'Use an object per entry so two promises with the same label are tracked separately.'],
    explanation: 'Returning the original promise keeps the tracker invisible to the code it observes, and the two-handler `.then` records the outcome without swallowing it for anyone else. Dumping `pending()` when a request times out answers "what is it waiting for?" directly.',
    skills: ['async-control-flow', 'observability'],
    reviewOf: ref(M, 'rejections-hangs', 'find-stuck-tasks'),
  }),
  codeEx({
    slug: 'get-profile-fix',
    title: 'Ticket: crash far away from the failure',
    prompt:
      'Ticket #779: when the users API returns 500, the page crashes later in `renderHeader` with `Cannot read properties of undefined (reading \'avatarUrl\')`. The real failure is hidden.\n\n' +
      'Fix `getProfile(api, id)`. `api.get(path)` resolves with the profile or rejects with an error that has a numeric `status`.\n\n' +
      '- A 404 means "no such profile": resolve with `null`.\n' +
      '- Any other failure: reject with `new Error("could not load profile <id>", { cause: err })`.',
    starter: code`
      export async function getProfile(api, id) {
        try {
          return await api.get('/users/' + id);
        } catch (err) {
          console.log('profile error', err.message);
        }
      }
    `,
    solution: code`
      export async function getProfile(api, id) {
        try {
          return await api.get('/users/' + id);
        } catch (err) {
          if (err && err.status === 404) return null;
          throw new Error('could not load profile ' + id, { cause: err });
        }
      }
    `,
    tests: [
      t('success passes through', `${has('getProfile')}
        const api = { get: async (path) => ({ path, avatarUrl: '/a.png' }) };
        assert.deepStrictEqual(await mod.getProfile(api, 3), { path: '/users/3', avatarUrl: '/a.png' });`),
      t('404 means null', `${has('getProfile')}
        const api = { get: async () => { throw Object.assign(new Error('Not Found'), { status: 404 }); } };
        assert.strictEqual(await mod.getProfile(api, 3), null);`),
      t('other failures reject with a cause', `${has('getProfile')}
        const original = Object.assign(new Error('Internal Server Error'), { status: 500 });
        const api = { get: async () => { throw original; } };
        await assert.rejects(mod.getProfile(api, 9), (e) => e.message === 'could not load profile 9' && e.cause === original);`),
    ],
    hints: ['A `catch` that only logs makes the function resolve with `undefined`.', 'Decide which failures are expected (404) and rethrow the rest.'],
    explanation: 'The swallowing `catch` converted a server error into `undefined`, which travelled to `renderHeader` and crashed there, far from the cause. Handling the one expected case (404 means no profile) and rethrowing everything else with a cause keeps failures loud and close to where they happened.',
    format: 'debugging',
    skills: ['debugging', 'error-handling'],
  }),
  codeEx({
    slug: 'run-checks-fix',
    title: 'Ticket: one failing check hides the others',
    prompt:
      'Ticket #785: the deploy health screen shows `failed: unknown` when a check fails, and hides which other checks passed or failed.\n\n' +
      'Fix `runChecks(checks)`. Each check is `{ name, run }` where `run()` returns a promise (or throws synchronously). Run all checks concurrently and resolve with `{ passed, failed }`: `passed` is the list of names that succeeded and `failed` is `[{ name, message }]`, both in input order.',
    starter: code`
      export async function runChecks(checks) {
        try {
          await Promise.all(checks.map((c) => c.run()));
          return { passed: checks.map((c) => c.name), failed: [] };
        } catch (err) {
          return { passed: [], failed: [{ name: 'unknown', message: err.message }] };
        }
      }
    `,
    solution: code`
      export async function runChecks(checks) {
        const results = await Promise.allSettled(checks.map(async (c) => c.run()));
        const passed = [];
        const failed = [];
        results.forEach((r, i) => {
          if (r.status === 'fulfilled') passed.push(checks[i].name);
          else failed.push({ name: checks[i].name, message: r.reason?.message ?? String(r.reason) });
        });
        return { passed, failed };
      }
    `,
    tests: [
      t('reports every check', `${has('runChecks')}
        const checks = [
          { name: 'db', run: async () => 'ok' },
          { name: 'cache', run: async () => { throw new Error('connection refused'); } },
          { name: 'queue', run: async () => 'ok' },
          { name: 'disk', run: async () => { throw new Error('92% full'); } },
        ];
        assert.deepStrictEqual(await mod.runChecks(checks), { passed: ['db', 'queue'], failed: [{ name: 'cache', message: 'connection refused' }, { name: 'disk', message: '92% full' }] });`),
      t('synchronous throws count as failures', `${has('runChecks')}
        const checks = [{ name: 'config', run: () => { throw new Error('missing PORT'); } }, { name: 'db', run: async () => 1 }];
        assert.deepStrictEqual(await mod.runChecks(checks), { passed: ['db'], failed: [{ name: 'config', message: 'missing PORT' }] });`),
      t('runs concurrently', `${has('runChecks')}
        let active = 0, max = 0;
        const slow = (name) => ({ name, run: async () => { active++; max = Math.max(max, active); await new Promise((r) => setTimeout(r, 5)); active--; } });
        await mod.runChecks([slow('a'), slow('b'), slow('c')]);
        assert.equal(max, 3);`),
    ],
    hints: ['`Promise.all` rejects on the first failure and throws away everything else.', '`Promise.allSettled` gives one result per input, in input order.', 'Wrap `c.run()` in an async arrow so synchronous throws become rejections.'],
    explanation: '`Promise.all` is right when one failure makes the whole result useless. For independent checks you want every outcome, which is what `allSettled` reports. Calling `run` inside an async function also turns a synchronous throw into a rejection, so a check that blows up immediately is reported like any other failure.',
    format: 'debugging',
    skills: ['debugging', 'async-control-flow'],
  }),
  parsonsEx({
    slug: 'parsons-with-timeout',
    title: 'Race against a timer',
    prompt: 'Arrange `withTimeout(promise, ms, label)` so it rejects with a labeled error if `promise` takes too long, and always clears its timer.',
    lines: [
      'function withTimeout(promise, ms, label) {',
      '  let timer;',
      '  const timeout = new Promise((_, reject) => {',
      '    timer = setTimeout(() => reject(new Error(label + " timed out")), ms);',
      '  });',
      '  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));',
      '}',
    ],
    distractors: ['  return Promise.all([promise, timeout]);'],
    hints: ['The timer id must be declared outside the executor so the cleanup can see it.', 'Which combinator settles with the first promise to settle?'],
    explanation: '`Promise.race` settles as soon as either the work or the timer does, and `.finally` clears the timer either way. `Promise.all` (the distractor) would wait for both and always end with the timeout rejection.',
    skills: ['async-control-flow'],
  }),
  spotEx({
    slug: 'spot-floating-promise',
    title: 'A crash despite try/catch',
    prompt: 'When the audit service is down, `audit.record` rejects and the whole server crashes with an unhandled rejection, even though the handler has a try/catch. Click the line that causes it.',
    code: code`
      async function handler(req, { audit, save }) {
        try {
          await save(req.body);
          audit.record(req.user, 'saved');
          return { status: 200 };
        } catch (err) {
          return { status: 500 };
        }
      }`,
    bugLines: [4],
    hints: ['Which async call is not awaited?'],
    explanation: 'Line 4 starts `audit.record` and moves on without awaiting it, so its rejection happens after the `try` block has already returned. Nothing handles it, and Node exits. Either `await` it (and decide whether a failed audit should fail the request) or attach an explicit `.catch` that logs the failure.',
    skills: ['debugging', 'async-control-flow'],
  }),
  matchEx({
    slug: 'match-async-symptoms',
    title: 'Async symptom, likely cause',
    prompt: 'Match each symptom with its most likely cause.',
    pairs: [
      ['The request never responds and nothing is logged', 'A promise path that never resolves or rejects'],
      ['The next `.then` receives `undefined`', 'A block-bodied callback with no return'],
      ['The process exits with an unhandled rejection', 'An async call that is neither awaited nor caught'],
      ['A function returns `undefined` after a failure', 'A catch block that only logs'],
      ['Results appear in a different order each run', 'Collecting results in completion order'],
      ['"Done" prints before the work finishes', 'An async callback passed to forEach'],
    ],
    hints: ['Each symptom points at one specific mistake from this module.'],
    explanation: 'Async bugs leave recognizable fingerprints. Matching the symptom to the pattern tells you where to look first: the promise wrapper, the `.then` chain, the un-awaited call, the catch block, or the loop.',
    skills: ['debugging', 'async-control-flow'],
  }),
  fnEx({
    slug: 'find-stuck-tasks',
    title: 'Challenge: explain a hang from a wait graph',
    difficulty: 3,
    prompt:
      'Export `findStuckTasks(waitsOn, resolved)`. `waitsOn` maps each task to the list of ids it waits for; `resolved` lists ids that have already completed.\n\n' +
      '- A task **can complete** when every id it waits for is in `resolved` or is a task that can complete. A task with an empty list can complete. An id that is neither in `resolved` nor a key of `waitsOn` never completes.\n' +
      '- Return `{ stuck, chains }`: `stuck` is the sorted list of tasks that can never complete. `chains` maps each stuck task to its blocking chain: start at the task, repeatedly move to the **first** id in its wait list that cannot complete, and stop after adding an id that is not a task or an id already in the chain.',
    fn: 'findStuckTasks',
    cases: [
      {
        args: [{ render: ['fetchUser', 'fetchPosts'], fetchUser: ['token'], fetchPosts: [], token: ['refresh'], refresh: ['token'] }, []],
        expect: {
          stuck: ['fetchUser', 'refresh', 'render', 'token'],
          chains: { fetchUser: ['fetchUser', 'token', 'refresh', 'token'], refresh: ['refresh', 'token', 'refresh'], render: ['render', 'fetchUser', 'token', 'refresh', 'token'], token: ['token', 'refresh', 'token'] },
        },
      },
      {
        args: [{ report: ['db', 'pdf'], pdf: ['fontsLoaded'] }, ['db']],
        expect: { stuck: ['pdf', 'report'], chains: { pdf: ['pdf', 'fontsLoaded'], report: ['report', 'pdf', 'fontsLoaded'] } },
      },
      { args: [{ a: ['b'], b: ['c'], c: [] }, []], expect: { stuck: [], chains: {} } },
    ],
    starter: S('findStuckTasks(waitsOn, resolved)'),
    solution: code`
      export function findStuckTasks(waitsOn, resolved) {
        const done = new Set(resolved);
        let changed = true;
        while (changed) {
          changed = false;
          for (const [task, deps] of Object.entries(waitsOn)) {
            if (!done.has(task) && deps.every((d) => done.has(d))) {
              done.add(task);
              changed = true;
            }
          }
        }
        const stuck = Object.keys(waitsOn).filter((t) => !done.has(t)).sort();
        const chains = {};
        for (const task of stuck) {
          const chain = [task];
          let current = task;
          while (true) {
            const next = waitsOn[current].find((d) => !done.has(d));
            const seen = chain.includes(next);
            chain.push(next);
            if (seen || !(next in waitsOn)) break;
            current = next;
          }
          chains[task] = chain;
        }
        return { stuck, chains };
      }
    `,
    hints: ['Compute the set of completable ids by repeating passes until nothing new is added.', 'Every stuck task has at least one dependency that cannot complete, so the chain always has a next step.', 'Stop the chain after pushing an id that repeats or is not a task.'],
    explanation: 'A hang is a dependency that will never arrive. Either something waits on an event that never happens (`fontsLoaded`), or two tasks wait on each other (`token` and `refresh`). The chain from a stuck task to that root cause is exactly what you want in a bug report, instead of "the page never loads".',
    skills: ['debugging', 'async-control-flow'],
  }),
]);

export default module_(M, 'Debugging Async Bugs', [races, rejections]);
