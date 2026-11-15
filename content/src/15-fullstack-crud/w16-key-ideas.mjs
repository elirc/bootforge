// Wave 16 key-idea carriers: optimistic-updates (optimistic-ui-sync) and async-error-handling (service-layer).
import { codeEx, outputEx, code } from '../_lib.mjs';

const DEFER = `const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const flush = () => new Promise((r) => setTimeout(r, 0));`;

// ---------------------------------------------------------------- integration/optimistic-ui-sync
export const optimisticExtras = [
  codeEx({
    slug: 'optimistic-toggle-snapshot',
    title: 'Optimistic toggle: snapshot, rollback, reconcile',
    skills: ['optimistic-updates', 'immutability'],
    prompt: code`
      This client keeps the visible todo list directly (no op log). Export \`createTodoList(api, initialItems)\` returning \`{ getState, toggle }\`:

      - \`getState()\` returns \`{ items, error }\` (\`error\` starts as \`null\`).
      - \`async toggle(id)\`: if no todo has that id, do nothing. Otherwise remember the todo as it is now (the snapshot), **immediately** replace it with a copy whose \`done\` is flipped, set \`error\` to \`null\`, then \`await api.setDone(id, done)\`.
        - It resolves to the server's row (it may carry extra fields such as \`updatedAt\`): replace the todo with that row.
        - It rejects: put the snapshot back and set \`error\` to the error's message.
        - If a newer \`toggle\` of the same todo started while this one was in flight, ignore this one's outcome entirely (success or failure): the newer edit owns the row.
      - Never mutate: every change builds a new \`items\` array and new todo objects.
    `,
    starter: code`
      export function createTodoList(api, initialItems) {
        let items = initialItems;
        let error = null;
        return {
          getState: () => ({ items, error }),
          async toggle(id) {
            // your code here
          },
        };
      }
    `,
    solution: code`
      export function createTodoList(api, initialItems) {
        let items = initialItems;
        let error = null;
        let seq = 0;
        const latest = new Map();
        const replace = (id, next) => { items = items.map((t) => (t.id === id ? next : t)); };
        return {
          getState: () => ({ items, error }),
          async toggle(id) {
            const snapshot = items.find((t) => t.id === id);
            if (!snapshot) return;
            const mine = ++seq;
            latest.set(id, mine);
            const done = !snapshot.done;
            replace(id, { ...snapshot, done });
            error = null;
            try {
              const row = await api.setDone(id, done);
              if (latest.get(id) === mine) replace(id, row);
            } catch (err) {
              if (latest.get(id) !== mine) return;
              replace(id, snapshot);
              error = err.message;
            }
          },
        };
      }
    `,
    tests: [
      {
        name: 'applies immediately, then reconciles with the server row',
        code: `
          assert.equal(typeof mod.createTodoList, 'function', 'export createTodoList');
          ${DEFER}
          const d = deferred();
          const api = { setDone: () => d.promise };
          const list = mod.createTodoList(api, [{ id: 1, title: 'Ship', done: false }, { id: 2, title: 'Test', done: false }]);
          const p = list.toggle(1);
          assert.deepStrictEqual(list.getState().items[0], { id: 1, title: 'Ship', done: true }, 'the change must show before the server answers');
          d.resolve({ id: 1, title: 'Ship', done: true, updatedAt: '2026-11-13T10:00:00Z' });
          await p;
          assert.deepStrictEqual(list.getState(), { items: [{ id: 1, title: 'Ship', done: true, updatedAt: '2026-11-13T10:00:00Z' }, { id: 2, title: 'Test', done: false }], error: null });
        `,
      },
      {
        name: 'edge: a failure rolls back to the snapshot, without mutation',
        code: `
          const deepFreeze = (v) => { if (v && typeof v === 'object') { Object.freeze(v); Object.values(v).forEach(deepFreeze); } return v; };
          const start = deepFreeze([{ id: 1, title: 'Ship', done: false }, { id: 2, title: 'Test', done: true }]);
          const api = { setDone: async () => { throw new Error('409 Conflict'); } };
          const list = mod.createTodoList(api, start);
          await list.toggle(2);
          assert.deepStrictEqual(list.getState(), { items: [{ id: 1, title: 'Ship', done: false }, { id: 2, title: 'Test', done: true }], error: '409 Conflict' });
          await list.toggle(99);
          assert.equal(list.getState().error, '409 Conflict', 'an unknown id does nothing');
        `,
      },
      {
        name: 'edge: a late failure must not undo a newer edit',
        code: `
          ${DEFER}
          const calls = [];
          const api = { setDone: (id, done) => { const d = deferred(); calls.push({ done, d }); return d.promise; } };
          const list = mod.createTodoList(api, [{ id: 1, title: 'Ship', done: false }]);
          const p1 = list.toggle(1); const p2 = list.toggle(1); const p3 = list.toggle(1);
          assert.deepStrictEqual(calls.map((c) => c.done), [true, false, true]);
          calls[2].d.resolve({ id: 1, title: 'Ship', done: true, updatedAt: 't3' });
          await flush();
          calls[1].d.resolve({ id: 1, title: 'Ship', done: false, updatedAt: 't2' });
          calls[0].d.reject(new Error('timeout'));
          await Promise.all([p1, p2, p3]);
          assert.deepStrictEqual(list.getState(), { items: [{ id: 1, title: 'Ship', done: true, updatedAt: 't3' }], error: null },
            'the oldest request failed last; the newest edit must stay');
        `,
      },
    ],
    hints: [
      'Take the snapshot and apply the flipped copy before the `await`; in the catch, put the snapshot back with a `map`.',
      'Give each toggle a number from a counter and remember the latest number per id; after the await, act only if yours is still the latest.',
    ],
    explanation:
      'The snapshot is the todo exactly as it was before this edit, so rolling back is putting that object back, and reconciling is replacing the optimistic copy with the server\'s row, which carries fields only the server knows. The per-todo sequence number handles the second classic bug: three quick toggles send three requests, and if the first one fails last, blindly restoring its snapshot would undo the newest edit. Each check happens after the await, because that is when the world may have moved on.',
  }),
  codeEx({
    slug: 'optimistic-create-temp-id',
    title: 'Optimistic create with a temporary id',
    skills: ['optimistic-updates'],
    prompt: code`
      Export \`createTodoCreator(api, initialItems)\` returning \`{ getState, create }\`. \`getState()\` returns \`{ items, error }\` (\`error\` starts as \`null\`).

      \`async create(title)\`:
      - Immediately append \`{ id: 'tmp-' + n, title, done: false, pending: true }\`, where \`n\` counts 1, 2, 3, ... per creator.
      - \`await api.create({ title })\`. It resolves to the saved row, which has the real id and may differ from what you sent (the server trims titles and adds \`createdAt\`).
      - On success, replace **that** temporary item, in the same position, with the server row, and return the row.
      - On failure, remove that temporary item, set \`error\` to the error's message, and return \`null\`.
      - Several creates can be in flight at once and finish in any order. Never mutate.
    `,
    starter: code`
      export function createTodoCreator(api, initialItems) {
        // your code here
      }
    `,
    solution: code`
      export function createTodoCreator(api, initialItems) {
        let items = initialItems;
        let error = null;
        let n = 0;
        return {
          getState: () => ({ items, error }),
          async create(title) {
            const tempId = 'tmp-' + ++n;
            items = [...items, { id: tempId, title, done: false, pending: true }];
            try {
              const row = await api.create({ title });
              items = items.map((t) => (t.id === tempId ? row : t));
              return row;
            } catch (err) {
              items = items.filter((t) => t.id !== tempId);
              error = err.message;
              return null;
            }
          },
        };
      }
    `,
    tests: [
      {
        name: 'shows a pending item, then the server row in its place',
        code: `
          assert.equal(typeof mod.createTodoCreator, 'function', 'export createTodoCreator');
          ${DEFER}
          const d = deferred();
          const sent = [];
          const c = mod.createTodoCreator({ create: (body) => { sent.push(body); return d.promise; } }, [{ id: 7, title: 'Old', done: true }]);
          const p = c.create('  Buy milk ');
          assert.deepStrictEqual(c.getState().items, [{ id: 7, title: 'Old', done: true }, { id: 'tmp-1', title: '  Buy milk ', done: false, pending: true }]);
          assert.deepStrictEqual(sent, [{ title: '  Buy milk ' }]);
          d.resolve({ id: 41, title: 'Buy milk', done: false, createdAt: '2026-11-13' });
          assert.deepStrictEqual(await p, { id: 41, title: 'Buy milk', done: false, createdAt: '2026-11-13' });
          assert.deepStrictEqual(c.getState(), { items: [{ id: 7, title: 'Old', done: true }, { id: 41, title: 'Buy milk', done: false, createdAt: '2026-11-13' }], error: null });
        `,
      },
      {
        name: 'edge: a failed create disappears and reports the error',
        code: `
          const start = Object.freeze([Object.freeze({ id: 7, title: 'Old', done: true })]);
          const c = mod.createTodoCreator({ create: async () => { throw new Error('title too long'); } }, start);
          assert.equal(await c.create('x'.repeat(300)), null);
          assert.deepStrictEqual(c.getState(), { items: [{ id: 7, title: 'Old', done: true }], error: 'title too long' });
        `,
      },
      {
        name: 'edge: two creates finish out of order',
        code: `
          ${DEFER}
          const pending = [];
          const c = mod.createTodoCreator({ create: () => { const d = deferred(); pending.push(d); return d.promise; } }, []);
          const pa = c.create('A'); const pb = c.create('B'); const pc = c.create('C');
          pending[1].resolve({ id: 2, title: 'B', done: false });
          await flush();
          pending[2].reject(new Error('offline'));
          pending[0].resolve({ id: 1, title: 'A', done: false });
          await Promise.all([pa, pb, pc]);
          assert.deepStrictEqual(c.getState(), { items: [{ id: 1, title: 'A', done: false }, { id: 2, title: 'B', done: false }], error: 'offline' },
            'each answer replaces or removes its own temporary item');
        `,
      },
    ],
    hints: [
      'Keep the temporary id in a local `const` before the `await`, so the code after it knows which item is its own.',
      'Success: `items.map((t) => (t.id === tempId ? row : t))`; failure: `items.filter((t) => t.id !== tempId)`.',
    ],
    explanation:
      'The temporary item makes the create feel instant, but the server row is the truth: it has the real id other requests will need and the normalized title. Matching on the temporary id, not on position or on "the last pending item", is what keeps several in-flight creates from swapping rows when they finish out of order. Removing the temporary item on failure is the rollback; leaving it would show a todo the server never saved.',
  }),
  outputEx({
    slug: 'output-aliased-snapshot',
    title: 'Predict the output: a snapshot that is not one',
    skills: ['optimistic-updates', 'immutability'],
    difficulty: 2,
    code: code`
      // version 1: optimistic toggle done in place
      const a = { todos: [{ id: 1, title: 'Ship', done: false }] };
      const snapshotA = a.todos;
      a.todos[0].done = true;
      a.todos = snapshotA;              // the server said no: roll back
      console.log('in place: done = ' + a.todos[0].done);

      // version 2: optimistic toggle with a new array and a new object
      const b = { todos: [{ id: 1, title: 'Ship', done: false }] };
      const snapshotB = b.todos;
      b.todos = b.todos.map((t) => (t.id === 1 ? { ...t, done: !t.done } : t));
      b.todos = snapshotB;              // the server said no: roll back
      console.log('immutable: done = ' + b.todos[0].done);
    `,
    hints: [
      '`snapshotA` and `a.todos` are the same array, holding the same todo object.',
      'In version 2 the snapshot still points at the untouched original array.',
    ],
    explanation:
      'In version 1 the "snapshot" is only a second name for the same array, and the toggle changed the todo object inside it, so restoring it restores the edit: the rollback silently fails and prints true. Version 2 builds a new array and a new todo, leaving the snapshot untouched, so restoring it really undoes the optimistic change and prints false. Optimistic rollback only works on top of immutable updates.',
  }),
];

// ---------------------------------------------------------------- integration/service-layer (async-error-handling)
export const serviceExtras = [
  outputEx({
    slug: 'output-all-vs-settled',
    title: 'Predict the output: Promise.all fails fast, the others keep going',
    skills: ['async-error-handling'],
    difficulty: 2,
    code: code`
      const log = [];
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      async function save(name, ms, fail) {
        await wait(ms);
        if (fail) throw new Error(name + ' failed');
        log.push(name);
        return name;
      }

      try {
        await Promise.all([save('a', 60), save('b', 20, true), save('c', 5)]);
        console.log('all saved');
      } catch (err) {
        console.log('caught: ' + err.message + ' | saved so far: ' + log.join(','));
      }
      await wait(100);
      console.log('saved later: ' + log.join(','));

      const results = await Promise.allSettled([save('d', 5), save('e', 1, true)]);
      console.log(results.map((r) => (r.status === 'fulfilled' ? r.value : r.reason.message)).join(' | '));
    `,
    hints: [
      'Promise.all rejects as soon as the first promise rejects, at 20 ms; it does not cancel the others.',
      'allSettled waits for every promise and keeps their order, whatever the timing.',
    ],
    explanation:
      'At 5 ms c is saved; at 20 ms b fails, Promise.all rejects and the catch runs with only c in the log, but a was never cancelled and is saved at 60 ms anyway. That is why "it failed, so nothing was written" is wrong after a Promise.all: some writes may have succeeded and others may still be running. allSettled reports every outcome in input order (d, then the failure of e), which is what a bulk save needs to tell the user exactly what happened.',
  }),
  codeEx({
    slug: 'request-json-checks-ok',
    title: 'A fetch client that checks response.ok',
    skills: ['async-error-handling', 'error-contracts'],
    prompt: code`
      \`fetch\` resolves for ANY HTTP status: a 404 or 500 is still a resolved promise. Export \`async requestJson(fetchImpl, url, init)\` that returns a result object and never rejects:

      - \`fetchImpl(url, init)\` rejects (network down): \`{ ok: false, error: { status: 0, code: 'network', message } }\` with the error's message.
      - Read the body as text. If it is empty, the data is \`null\`; otherwise parse it as JSON.
      - \`!response.ok\`: \`{ ok: false, error: { status, code, message } }\`. Take \`code\` and \`message\` from a JSON body shaped \`{ error: { code, message } }\`; when the body is not that shape (or not JSON at all, like a proxy's HTML page), use \`code: 'http_error'\` and \`message: 'HTTP ' + status\`.
      - A 2xx response whose body is not valid JSON: \`{ ok: false, error: { status, code: 'bad_json', message: 'Response was not valid JSON' } }\`.
      - Otherwise \`{ ok: true, data }\`.

      The tests pass real \`Response\` objects.
    `,
    starter: code`
      export async function requestJson(fetchImpl, url, init) {
        // your code here
      }
    `,
    solution: code`
      export async function requestJson(fetchImpl, url, init) {
        let response;
        try {
          response = await fetchImpl(url, init);
        } catch (err) {
          return { ok: false, error: { status: 0, code: 'network', message: err.message } };
        }
        const text = await response.text();
        let body = null;
        let parsed = true;
        if (text) {
          try { body = JSON.parse(text); } catch { parsed = false; }
        }
        const status = response.status;
        if (!response.ok) {
          const e = parsed && body && typeof body.error === 'object' && body.error !== null ? body.error : null;
          if (e && typeof e.code === 'string' && typeof e.message === 'string') return { ok: false, error: { status, code: e.code, message: e.message } };
          return { ok: false, error: { status, code: 'http_error', message: 'HTTP ' + status } };
        }
        if (!parsed) return { ok: false, error: { status, code: 'bad_json', message: 'Response was not valid JSON' } };
        return { ok: true, data: body };
      }
    `,
    tests: [
      {
        name: 'a 200 returns the data; a 204 returns null',
        code: `
          assert.equal(typeof mod.requestJson, 'function', 'export requestJson');
          const seen = [];
          const ok = await mod.requestJson(async (url, init) => { seen.push([url, init.method]); return new Response(JSON.stringify([{ id: 1 }]), { status: 200 }); }, '/todos', { method: 'GET' });
          assert.deepStrictEqual(ok, { ok: true, data: [{ id: 1 }] });
          assert.deepStrictEqual(seen, [['/todos', 'GET']]);
          assert.deepStrictEqual(await mod.requestJson(async () => new Response(null, { status: 204 }), '/todos/1', { method: 'DELETE' }), { ok: true, data: null });
        `,
      },
      {
        name: 'edge: a 404 with an API error body is a failure, not data',
        code: `
          const r = await mod.requestJson(async () => new Response(JSON.stringify({ error: { code: 'not_found', message: 'todo 9 not found' } }), { status: 404 }), '/todos/9', {});
          assert.deepStrictEqual(r, { ok: false, error: { status: 404, code: 'not_found', message: 'todo 9 not found' } });
        `,
      },
      {
        name: 'edge: a 502 HTML page from a proxy',
        code: `
          const r = await mod.requestJson(async () => new Response('<html>Bad Gateway</html>', { status: 502 }), '/todos', {});
          assert.deepStrictEqual(r, { ok: false, error: { status: 502, code: 'http_error', message: 'HTTP 502' } });
        `,
      },
      {
        name: 'edge: network failure and a broken 200 body never reject',
        code: `
          const net = await mod.requestJson(async () => { throw new TypeError('fetch failed'); }, '/todos', {});
          assert.deepStrictEqual(net, { ok: false, error: { status: 0, code: 'network', message: 'fetch failed' } });
          const bad = await mod.requestJson(async () => new Response('{"id": 1,', { status: 200 }), '/todos/1', {});
          assert.deepStrictEqual(bad, { ok: false, error: { status: 200, code: 'bad_json', message: 'Response was not valid JSON' } });
        `,
      },
    ],
    hints: [
      'Wrap only the `await fetchImpl(...)` call in one try/catch and the `JSON.parse` in another; a `return response.json()` without `await` inside a try lets the rejection escape it.',
      'Check `response.ok` before deciding the body is data; read it as text first so an HTML error page cannot crash the parser.',
    ],
    explanation:
      'fetch only rejects when no response arrives at all, so a client that skips the `response.ok` check hands a 404 error body to the UI as if it were the todo. Reading the text first and parsing inside a try means an HTML error page or a truncated body becomes a typed failure instead of an exception far from the call. Returning a result object for every path gives the caller one place to branch, and the error body\'s code is what lets the UI tell "not found" from "server down".',
  }),
];
