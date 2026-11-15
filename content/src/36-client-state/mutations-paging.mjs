import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested, DEFER } from './_kit.mjs';

const C = 'client-state/mutations-paging';

// ---------------------------------------------------------------- Lesson 1

const optimistic = lesson('optimistic-updates', 'Optimistic Updates and Rollback', `
## Show the result before the server agrees

A **pessimistic** update waits: click "like", show a spinner, update the count when the server answers. An **optimistic** update assumes success: the count goes up immediately, the request runs in the background, and if it fails, the change is **rolled back**.

Optimistic updates make apps feel instant, but only when failure is rare and reversible. Liking a post: yes. Charging a card or sending an email: no, wait for the server.

### The four steps

1. **Snapshot** the current cached value *before* changing anything.
2. **Apply** the expected change to the cache, so the UI shows it right away.
3. **Send** the request.
4. **Settle**: on failure, restore the snapshot and tell the user. On success (or either way), refetch or replace with the server's version, which is the real truth (it may have a server-assigned id, timestamp, or normalized text).

### Worked example

\`\`\`js
async function toggleLike(cache, api, postId) {
  const key = ['post', postId];
  const before = cache.get(key);                                  // 1. snapshot
  cache.set(key, { ...before, liked: !before.liked,
                   likes: before.likes + (before.liked ? -1 : 1) }); // 2. apply
  try {
    const saved = await api.setLike(postId, !before.liked);       // 3. send
    cache.set(key, saved);                                        // 4a. server truth
  } catch (err) {
    cache.set(key, before);                                       // 4b. roll back
    throw err;
  }
}
\`\`\`

The snapshot must be taken first. Taken after step 2, a rollback would "restore" the optimistic value and the failed change would stick.

### Temporary ids and overlapping mutations

New items do not have a server id yet, so give them a **temporary id** (\`tmp-1\`) and a \`pending\` flag, then swap in the saved item when the response arrives. When several mutations overlap, a rollback must undo only its own change, not newer ones. Keeping pending changes as separate **layers** on top of server data solves this, and the challenge builds it.

### Common mistakes

- Snapshotting after applying the change.
- Rolling back by restoring an old snapshot while a newer mutation is still pending, wiping out the newer change.
- Never replacing the optimistic item with the server version, so temporary ids leak into later requests.
- Using optimistic updates for actions that cannot be undone.
`, [
  quiz({
    slug: 'quiz-when-optimistic',
    prompt: 'Which action is the **worst** candidate for an optimistic update?',
    options: ['Submitting a payment', 'Starring a repository', 'Reordering items in a personal to-do list', 'Marking a notification as read'],
    answer: 0,
    hints: ['What happens if you show success and the server then says no?'],
    explanation: 'A payment has real consequences and can fail for many reasons (declined card, fraud check). Showing "paid" and then reversing it misleads the user. Stars, reorders, and read markers are cheap to undo and rarely fail.',
  }),
  flashcard({
    slug: 'card-snapshot-first',
    front: 'In an optimistic update, why must the snapshot be taken before applying the change?',
    back: 'The snapshot is what a rollback restores. Taken after the optimistic change, it already contains that change, so a failed request would "roll back" to the optimistic value and the error would leave wrong data on screen.',
    explanation: 'Order matters: snapshot, apply, send, then settle with either the server value or the snapshot.',
  }),
  stepsEx({
    slug: 'worked-optimistic-add',
    title: 'Adding a comment optimistically',
    prompt: 'The cached comments are `[{ id: 7, text: "Hi" }]`. The user posts "Nice!", and the request will take 300 ms.',
    steps: [
      { text: 'Snapshot first: `const before = comments`. Then append the new comment so it appears instantly. It has no server id yet.',
        question: 'What id should the new comment get in the cache?', options: ['`undefined`', 'A temporary id like `"tmp-1"`, plus `pending: true`', 'The next number, `8`, taken from the list length'], answer: 1 },
      { text: 'A temporary id gives the list a stable key, and `pending: true` lets the UI grey the comment out. Guessing `8` is dangerous: the server may assign something else. Cache is now `[{ id: 7, ... }, { id: "tmp-1", text: "Nice!", pending: true }]`.',
        question: 'The server responds `{ id: 912, text: "Nice!" }`. What should the cache become?', options: ['Keep both the temporary and the saved comment in the list', 'Replace the `tmp-1` entry with the saved comment', 'Restore the snapshot'], answer: 1 },
      { text: 'Swap the temporary entry for the server version: `[{ id: 7, ... }, { id: 912, text: "Nice!" }]`. The pending flag disappears because the saved object has none.',
        question: 'If instead the request had failed, what should the cache become?', options: ['The snapshot, `[{ id: 7, text: "Hi" }]`', 'The list with `pending: false` on the new comment', 'An empty list'], answer: 0 },
      { text: 'On failure, restore `before` and show an error (often with the typed text kept in the input so the user can retry). The comment list returns to exactly what the server has.' },
    ],
    hints: ['Think about what the cache must look like at each moment.'],
    explanation: 'Temporary ids and a pending flag make the optimistic item honest: visible, but marked as unconfirmed. Replacing it with the server version or restoring the snapshot keeps the cache in line with the server either way.',
  }),
  drill({
    slug: 'apply-optimistic', title: 'Apply an optimistic operation', difficulty: 1,
    prompt: [
      'Export `applyOptimistic(list, op)`. Return a new list:',
      '- `{ type: "add", item }`: append `{ ...item, pending: true }`;',
      '- `{ type: "update", id, changes }`: merge `changes` into that item and set `pending: true`;',
      '- `{ type: "remove", id }`: drop that item.',
      'Unknown types return the list unchanged.',
    ].join('\n'),
    fn: 'applyOptimistic', params: 'list, op',
    sol: code`
      export function applyOptimistic(list, op) {
        switch (op.type) {
          case 'add': return [...list, { ...op.item, pending: true }];
          case 'update': return list.map((x) => (x.id === op.id ? { ...x, ...op.changes, pending: true } : x));
          case 'remove': return list.filter((x) => x.id !== op.id);
          default: return list;
        }
      }`,
    cases: [
      [[[{ id: 1, t: 'a' }], { type: 'add', item: { id: 'tmp-1', t: 'b' } }], [{ id: 1, t: 'a' }, { id: 'tmp-1', t: 'b', pending: true }]],
      [[[{ id: 1, t: 'a' }, { id: 2, t: 'b' }], { type: 'update', id: 2, changes: { t: 'B' } }], [{ id: 1, t: 'a' }, { id: 2, t: 'B', pending: true }]],
      [[[{ id: 1 }, { id: 2 }], { type: 'remove', id: 1 }], [{ id: 2 }]],
      [[[{ id: 1 }], { type: 'rename' }], [{ id: 1 }]],
    ],
    hints: ['Each case is one array method plus a spread.'],
    why: 'Expressing optimistic changes as small operations, rather than ad-hoc edits, means the same operation can be applied, reapplied on fresh server data, or dropped on failure. The `pending` flag lets the UI show what is unconfirmed.',
    skills: ['immutability', 'state-management'],
  }),
  tested({
    slug: 'optimistic-mutation', title: 'Snapshot, apply, send, settle',
    prompt: [
      'Export `async optimisticMutation({ get, set, apply, request })`.',
      '1. Snapshot `get()`.',
      '2. Call `set(apply(snapshot))`.',
      '3. Await `request()`.',
      '4. On success, call `set(result)` with the server result and return it. On failure, call `set(snapshot)` and rethrow the error.',
    ].join('\n'),
    fn: 'optimisticMutation', params: '{ get, set, apply, request }',
    pre: DEFER,
    sol: code`
      export async function optimisticMutation({ get, set, apply, request }) {
        const snapshot = get();
        set(apply(snapshot));
        try {
          const result = await request();
          set(result);
          return result;
        } catch (err) {
          set(snapshot);
          throw err;
        }
      }`,
    tests: [
      ['the optimistic value shows before the request settles', `let value = { likes: 1 }; const g = defer(); const p = mod.optimisticMutation({ get: () => value, set: (v) => { value = v; }, apply: (v) => ({ likes: v.likes + 1 }), request: () => g.promise });
assert.deepStrictEqual(value, { likes: 2 }); g.resolve({ likes: 5 }); assert.deepStrictEqual(await p, { likes: 5 }); assert.deepStrictEqual(value, { likes: 5 });`],
      ['failure restores the snapshot and rethrows', `let value = { likes: 1 }; const original = value; await assert.rejects(mod.optimisticMutation({ get: () => value, set: (v) => { value = v; }, apply: (v) => ({ likes: v.likes + 1 }), request: async () => { throw new Error('nope'); } }), /nope/); assert.strictEqual(value, original);`],
      ['set is called in order', `const calls = []; await mod.optimisticMutation({ get: () => 'a', set: (v) => calls.push(v), apply: (v) => v + '!', request: async () => 'server' }); assert.deepStrictEqual(calls, ['a!', 'server']);`],
    ],
    hints: ['Take the snapshot on the first line.', 'Use `try/catch` around the `await`.'],
    why: 'The order is the whole technique: snapshot before applying, so the rollback has the true previous value, and server result after success, so the cache ends on the server\'s truth (real ids, timestamps) instead of the client\'s guess.',
    skills: ['async-control-flow', 'error-handling'],
  }),
  drill({
    slug: 'reconcile-temp-id', title: 'Swap a temporary item for the saved one',
    prompt: [
      'Export `reconcileTempId(list, tempId, saved)`. `saved` is the server\'s version with a real id.',
      '- If an item with `saved.id` is already in the list (a refetch got there first), just remove the temporary item.',
      '- Otherwise replace the item with id `tempId` by `saved`, in the same position.',
      '- If neither is present, append `saved`.',
    ].join('\n'),
    fn: 'reconcileTempId', params: 'list, tempId, saved',
    sol: code`
      export function reconcileTempId(list, tempId, saved) {
        if (list.some((x) => x.id === saved.id)) return list.filter((x) => x.id !== tempId);
        if (list.some((x) => x.id === tempId)) return list.map((x) => (x.id === tempId ? saved : x));
        return [...list, saved];
      }`,
    cases: [
      [[[{ id: 1 }, { id: 'tmp-1', text: 'Nice', pending: true }, { id: 2 }], 'tmp-1', { id: 99, text: 'Nice' }], [{ id: 1 }, { id: 99, text: 'Nice' }, { id: 2 }]],
      [[[{ id: 'tmp-1', pending: true }, { id: 99, text: 'Nice' }], 'tmp-1', { id: 99, text: 'Nice' }], [{ id: 99, text: 'Nice' }]],
      [[[{ id: 1 }], 'tmp-9', { id: 50 }], [{ id: 1 }, { id: 50 }]],
    ],
    hints: ['Check for the real id first, because that case must not create a duplicate.', "When `list.some((x) => x.id === saved.id)`, return the list without the temporary item. Otherwise map the list and replace the item whose id is `tempId` with `saved`, keeping its position."],
    why: 'A refetch triggered by invalidation can race the mutation response, so the saved item may already be in the list. Checking for the real id first prevents a duplicate, and replacing in place keeps the item where the user saw it appear.',
    skills: ['state-management', 'idempotency'],
  }),
  drill({
    slug: 'rebase-pending', title: 'Reapply pending changes on fresh data',
    prompt: 'Export `rebasePending(serverList, pendingOps)`. Fresh server data has arrived while some optimistic operations are still unconfirmed. Apply each op in order to `serverList` using the same rules as `applyOptimistic` (`add` appends with `pending: true`, `update` merges and sets `pending: true`, `remove` drops). An `add` whose `item.id` is already in the list is skipped (the server already has it).',
    fn: 'rebasePending', params: 'serverList, pendingOps',
    sol: code`
      export function rebasePending(serverList, pendingOps) {
        let list = serverList;
        for (const op of pendingOps) {
          if (op.type === 'add') {
            if (!list.some((x) => x.id === op.item.id)) list = [...list, { ...op.item, pending: true }];
          } else if (op.type === 'update') {
            list = list.map((x) => (x.id === op.id ? { ...x, ...op.changes, pending: true } : x));
          } else if (op.type === 'remove') {
            list = list.filter((x) => x.id !== op.id);
          }
        }
        return list;
      }`,
    cases: [
      [[[{ id: 1, t: 'a' }, { id: 2, t: 'b' }, { id: 3, t: 'c' }], [{ type: 'update', id: 1, changes: { t: 'A' } }, { type: 'remove', id: 3 }]], [{ id: 1, t: 'A', pending: true }, { id: 2, t: 'b' }]],
      [[[{ id: 1 }], [{ type: 'add', item: { id: 'tmp-1', t: 'new' } }]], [{ id: 1 }, { id: 'tmp-1', t: 'new', pending: true }]],
      [[[{ id: 1 }, { id: 'x' }], [{ type: 'add', item: { id: 'x' } }]], [{ id: 1 }, { id: 'x' }]],
      [[[{ id: 1, t: 'server' }], []], [{ id: 1, t: 'server' }]],
      [[[], [{ type: 'update', id: 5, changes: { t: 'gone' } }]], []],
    ],
    hints: ['Start from the server list and fold the ops over it.', "`pendingOps.reduce((list, op) => applyOptimistic(list, op), serverList)` with the same add, update and remove rules, so unconfirmed changes stay visible on top of the fresh data."],
    why: 'If a refetch replaces the cache while mutations are pending, the user\'s optimistic changes would flicker away and come back. Reapplying pending operations on top of fresh server data keeps both: the server\'s latest truth and the user\'s unconfirmed intent.',
    skills: ['state-management', 'consistency'],
    reviewOf: `${C}/optimistic-updates/optimistic-store`,
  }),
  tested({
    slug: 'mutation-queue', title: 'Run mutations one at a time',
    prompt: 'Export `createMutationQueue()` returning `{ enqueue(fn), size() }`. `enqueue` returns a promise for `fn`\'s result, but `fn` only starts after every earlier enqueued function has settled. A failure rejects only that mutation\'s promise; later ones still run. `size()` is the number of enqueued functions that have not settled yet.',
    fn: 'createMutationQueue',
    pre: DEFER,
    sol: code`
      export function createMutationQueue() {
        let tail = Promise.resolve();
        let pending = 0;
        return {
          enqueue(fn) {
            pending++;
            const run = tail.then(() => fn());
            tail = run.catch(() => {}).finally(() => { pending--; });
            return run;
          },
          size: () => pending,
        };
      }`,
    tests: [
      ['runs in order, one at a time', `const q = mod.createMutationQueue(); const log = []; const g1 = defer();
const p1 = q.enqueue(() => { log.push('start 1'); return g1.promise; }); const p2 = q.enqueue(async () => { log.push('start 2'); return 2; });
await tick(); assert.deepStrictEqual(log, ['start 1']); assert.equal(q.size(), 2); g1.resolve(1); assert.equal(await p1, 1); assert.equal(await p2, 2); assert.deepStrictEqual(log, ['start 1', 'start 2']);`],
      ['a failure does not block later mutations', `const q = mod.createMutationQueue(); const p1 = q.enqueue(async () => { throw new Error('bad'); }); const p2 = q.enqueue(async () => 'ok'); await assert.rejects(p1, /bad/); assert.equal(await p2, 'ok');`],
      ['size drops to zero', `const q = mod.createMutationQueue(); await q.enqueue(async () => 1); await q.enqueue(async () => 2); await tick(); assert.equal(q.size(), 0);`],
    ],
    hints: ['Keep a `tail` promise and chain each new mutation onto it.', 'The tail must not reject, or every later mutation would be skipped: chain on a `.catch(() => {})` version.'],
    why: 'Sending "rename to A" and "rename to B" concurrently lets the server apply them in either order. A serial queue per resource guarantees the order the user intended. Swallowing errors only in the internal tail (not in the returned promise) keeps one failure from jamming the queue.',
    skills: ['async-control-flow'],
  }),
  drill({
    slug: 'optimistic-policy', title: 'Optimistic or pessimistic?',
    prompt: 'Export `updatePolicy(action)`. `action` has `involvesMoney`, `reversible` (booleans), and `failureRate` (0 to 1). Return `"pessimistic"` if it involves money, is not reversible, or has a failure rate above `0.05`. Otherwise return `"optimistic"`.',
    fn: 'updatePolicy', params: 'action',
    sol: code`
      export function updatePolicy(action) {
        if (action.involvesMoney || !action.reversible || action.failureRate > 0.05) return 'pessimistic';
        return 'optimistic';
      }`,
    cases: [
      [[{ involvesMoney: false, reversible: true, failureRate: 0.01 }], 'optimistic'],
      [[{ involvesMoney: true, reversible: true, failureRate: 0 }], 'pessimistic'],
      [[{ involvesMoney: false, reversible: false, failureRate: 0 }], 'pessimistic'],
      [[{ involvesMoney: false, reversible: true, failureRate: 0.2 }], 'pessimistic'],
      [[{ involvesMoney: false, reversible: true, failureRate: 0.05 }], 'optimistic'],
    ],
    hints: ['Any one red flag is enough to wait for the server.', "`if (action.involvesMoney || !action.reversible || action.failureRate > 0.05) return 'pessimistic';` A failure rate of exactly 0.05 is still optimistic."],
    why: 'Optimistic UI is a bet that the request will succeed. The bet only pays when losing it is cheap: rare failures, easy rollback, and no real-world consequences such as charging a card.',
  }),
  parsonsEx({
    slug: 'parsons-rollback', title: 'Optimistic toggle with rollback',
    prompt: 'Arrange the lines into `toggleDone`, which flips a todo immediately and restores it if the request fails.',
    lines: [
      'async function toggleDone(cache, api, id) {',
      '  const before = cache.get(id);',
      '  cache.set(id, { ...before, done: !before.done });',
      '  try {',
      '    cache.set(id, await api.update(id, { done: !before.done }));',
      '  } catch (err) {',
      '    cache.set(id, before);',
      '    throw err;',
      '  }',
      '}',
    ],
    distractors: ['    cache.set(id, cache.get(id));'],
    hints: ['The rollback must restore the value from before the optimistic change.'],
    explanation: 'The snapshot comes first, then the optimistic flip, then the request whose result replaces the cache. The `catch` restores the snapshot and rethrows so the caller can show an error. The distractor "restores" the current, already-flipped value, which does nothing.',
    skills: ['error-handling', 'state-management'],
  }),
  spotEx({
    slug: 'spot-late-snapshot', title: 'The failed like that sticks',
    prompt: 'When the like request fails, the heart stays filled and the count stays one too high. Click the line that causes it.',
    code: code`
      async function like(cache, api, postId) {
        const post = cache.get(postId);
        cache.set(postId, { ...post, liked: true, likes: post.likes + 1 });
        const snapshot = cache.get(postId);
        try {
          cache.set(postId, await api.like(postId));
        } catch (err) {
          cache.set(postId, snapshot);
          throw err;
        }
      }`,
    bugLines: [4],
    hints: ['What does `snapshot` contain at the moment it is taken?'],
    explanation: 'The snapshot is read after line 3 already applied the optimistic change, so the rollback on line 8 restores the liked state. The snapshot must be the pre-change value, which line 2 already holds: use `post` in the `catch`, or move the snapshot before line 3.',
    skills: ['debugging', 'state-management'],
  }),
  fillEx({
    slug: 'fill-temp-item', title: 'A temporary item',
    prompt: 'Complete the optimistic add so the new item is visibly unconfirmed, then replaced by the saved version.',
    template: "const tempId = 'tmp-' + nextTemp++;\ncache.set(key, [...list, { id: ___, text, pending: ___ }]);\n\nconst saved = await api.create({ text });\ncache.set(key, cache.get(key).map((x) => (x.id === tempId ? ___ : x)));",
    blanks: [['tempId'], ['true'], ['saved']],
    hints: ['The saved item replaces the temporary one by matching its temporary id.'],
    explanation: 'The temporary id gives the new item a stable identity until the server assigns a real one, and `pending: true` lets the UI mark it. When the response arrives, the item with the temporary id is swapped for the saved object.',
    skills: ['state-management'],
  }),
  tested({
    slug: 'optimistic-store', title: 'Challenge: layered optimistic state', difficulty: 3,
    prompt: [
      'Export `createOptimisticStore(base)`. It keeps the confirmed server state (`base`) and an ordered list of pending optimistic layers.',
      '- `getState()`: `base` with every pending layer\'s `apply` function applied in the order the layers were added.',
      '- `mutate(id, apply)`: add a layer (`apply` is `(state) => nextState`).',
      '- `commit(id, serverState)`: remove that layer; if `serverState` is given (not `undefined`), it becomes the new `base`.',
      '- `rollback(id)`: remove that layer only. Later layers stay and are reapplied.',
      '- `subscribe(fn)`: call `fn()` after every `mutate`, `commit`, or `rollback`; returns an unsubscribe function.',
      '- `pendingCount()`: the number of layers.',
    ].join('\n'),
    fn: 'createOptimisticStore', params: 'base',
    sol: code`
      export function createOptimisticStore(base) {
        let confirmed = base;
        let layers = [];
        const listeners = new Set();
        const notify = () => { for (const l of [...listeners]) l(); };
        return {
          getState: () => layers.reduce((s, layer) => layer.apply(s), confirmed),
          mutate(id, apply) { layers = [...layers, { id, apply }]; notify(); },
          commit(id, serverState) {
            if (serverState !== undefined) confirmed = serverState;
            layers = layers.filter((l) => l.id !== id);
            notify();
          },
          rollback(id) { layers = layers.filter((l) => l.id !== id); notify(); },
          subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
          pendingCount: () => layers.length,
        };
      }`,
    tests: [
      ['layers apply in order', `const s = mod.createOptimisticStore({ likes: 10, title: 'a' }); s.mutate('m1', (st) => ({ ...st, likes: st.likes + 1 })); s.mutate('m2', (st) => ({ ...st, title: 'b' }));
assert.deepStrictEqual(s.getState(), { likes: 11, title: 'b' }); assert.equal(s.pendingCount(), 2);`],
      ['rolling back one layer keeps later ones', `const s = mod.createOptimisticStore([1]); s.mutate('add2', (l) => [...l, 2]); s.mutate('add3', (l) => [...l, 3]); s.rollback('add2'); assert.deepStrictEqual(s.getState(), [1, 3]); assert.equal(s.pendingCount(), 1);`],
      ['commit with server state replaces the base', `const s = mod.createOptimisticStore({ n: 1, v: 0 }); s.mutate('inc', (st) => ({ ...st, n: st.n + 1 })); s.mutate('ver', (st) => ({ ...st, v: 9 }));
s.commit('inc', { n: 2, v: 0, savedAt: 't1' }); assert.deepStrictEqual(s.getState(), { n: 2, v: 9, savedAt: 't1' }); s.commit('ver'); assert.deepStrictEqual(s.getState(), { n: 2, v: 0, savedAt: 't1' });`],
      ['subscribers hear every change', `const s = mod.createOptimisticStore(0); let calls = 0; const off = s.subscribe(() => calls++); s.mutate('a', (x) => x + 1); s.rollback('a'); s.mutate('b', (x) => x + 2); s.commit('b', 2); assert.equal(calls, 4); off(); s.mutate('c', (x) => x); assert.equal(calls, 4); assert.equal(s.getState(), 2);`],
      ['the base is never mutated', `const base = { items: ['a'] }; const s = mod.createOptimisticStore(base); s.mutate('x', (st) => ({ items: [...st.items, 'b'] })); s.getState(); s.rollback('x'); assert.deepStrictEqual(base, { items: ['a'] }); assert.strictEqual(s.getState(), base);`],
    ],
    hints: ['Store layers as `{ id, apply }` in an array and compute `getState` with `reduce`.', 'A commit sets the base first (if given), then drops the layer.', 'Because state is always recomputed from base plus layers, rollback is just removing a layer.'],
    why: 'Snapshots break down when mutations overlap: restoring an old snapshot also erases newer pending changes. Layers fix that. The visible state is always confirmed data plus whatever is still pending, so any single mutation can succeed or fail independently, and server responses update the base without disturbing other pending work.',
    skills: ['state-management', 'consistency'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const paging = lesson('paginated-lists', 'Pagination and Infinite Lists', `
## Lists that are bigger than one response

Long lists arrive in **pages**. The client side of pagination has its own state to manage: which pages are loaded, what the next cursor is, whether a load is already in flight, and how new or deleted items fit in.

**Offset pagination** (\`?offset=20&limit=10\`) is simple, but if a new item is inserted at the top between two requests, everything shifts down by one and the next page repeats an item. **Cursor pagination** (\`?after=<last id seen>\`) asks for "items after this one", so inserts above the cursor cannot cause repeats.

An **infinite list** keeps every loaded page:

\`\`\`js
const state = {
  pages: [
    { items: [/* 10 items */], nextCursor: 'c10' },
    { items: [/* 10 items */], nextCursor: 'c20' },
  ],
  pageParams: [null, 'c10'],   // the cursor used to fetch each page
};
const items = state.pages.flatMap((p) => p.items);
const hasNextPage = state.pages.at(-1).nextCursor !== null;
\`\`\`

### Worked example: a safe \`loadMore\`

\`\`\`js
async function loadMore(list, fetchPage) {
  if (list.loading || !list.hasMore) return;     // guard: no double fetch
  list.loading = true;
  try {
    const page = await fetchPage(list.nextCursor);
    const seen = new Set(list.items.map((i) => i.id));
    list.items = [...list.items, ...page.items.filter((i) => !seen.has(i.id))];
    list.nextCursor = page.nextCursor;
    list.hasMore = page.nextCursor !== null;
  } finally {
    list.loading = false;
  }
}
\`\`\`

1. Scroll events fire many times; the \`loading\` guard turns ten triggers into one request.
2. Deduplicating by id protects against overlapping pages.
3. \`finally\` resets \`loading\` even when the request fails, so the user can retry.

When the list is **refetched** (after invalidation), each page must be fetched again **in order**, using the cursors from the *fresh* responses, because the old cursors may now point to different places.

### Common mistakes

- Advancing an offset by 1 instead of by the number of items received.
- No in-flight guard, so a fast scroll requests the same page several times.
- Forgetting \`hasMore\`, which loops forever on the last page.
- Refetching page 2 with page 2's old cursor after page 1 changed.
`, [
  quiz({
    slug: 'quiz-offset-vs-cursor',
    prompt: 'A feed loads 10 posts per page with offsets. Between loading page 1 and page 2, someone publishes a new post at the top. What does page 2 (`offset=10`) show?',
    options: ['Its first post repeats the last post of page 1', 'Exactly the next 10 posts, with nothing skipped or repeated', 'One post is skipped', 'An error'],
    answer: 0,
    hints: ['Everything shifted down by one position.'],
    explanation: 'The new post pushed every item down one place, so the post that was at position 10 (the last on page 1) is now at position 11, the first item of `offset=10`. A cursor (`after=<last id>`) asks for items after a specific post, which is immune to inserts above it.',
  }),
  outputEx({
    slug: 'output-flatten-pages',
    prompt: 'An infinite list stores pages. Predict the output.',
    code: code`
      const pages = [
        { items: [{ id: 1 }, { id: 2 }, { id: 3 }], nextCursor: 'c3' },
        { items: [{ id: 3 }, { id: 4 }], nextCursor: null },
      ];
      const all = pages.flatMap((p) => p.items);
      console.log(all.length);
      const unique = [...new Map(all.map((i) => [i.id, i])).values()];
      console.log(unique.map((i) => i.id).join(','));
      console.log(pages.at(-1).nextCursor !== null);`,
    hints: ['A `Map` keeps the first insertion position of each key.'],
    explanation: 'Flattening gives five items, including id 3 twice because the pages overlap. Building a `Map` by id keeps one entry per id in first-seen order. The last page has no next cursor, so there is no next page.',
  }),
  stepsEx({
    slug: 'worked-refetch-pages',
    title: 'Refetching an infinite list',
    prompt: 'An infinite list has two loaded pages fetched with cursors `[null, "c3"]`. The list is invalidated after two new posts were published. Walk through the refetch.',
    steps: [
      { text: 'Start with page 1: fetch with cursor `null`. It now returns the two new posts plus the first one of the old page: ids `[12, 11, 10]`, with `nextCursor: "c10"`.',
        question: 'Which cursor should be used for page 2?', options: ['The old `"c3"`', 'The fresh `"c10"` from the new page 1', '`null` again'], answer: 1 },
      { text: 'Use the **fresh** cursor. The old `"c3"` would skip the posts that slid from page 1 into page 2. Page 2 fetched with `"c10"` returns `[9, 8, 7]` with `nextCursor: "c7"`.',
        question: 'Two pages were loaded before. Should the refetch load a third?', options: ['Yes, keep going until the end of the whole list', 'No, refetch only as many pages as were loaded', 'Only if the user is offline'], answer: 1 },
      { text: 'Refetch the same number of pages the user had, so the list keeps its length and scroll position without downloading everything. New page params are `[null, "c10"]`.',
        question: 'Why must the pages be fetched one after another rather than in parallel?', options: ['Each page needs the cursor returned by the previous one', 'Servers reject parallel requests for the same cursor list', 'Parallel requests are slower'], answer: 0 },
      { text: 'Cursor pagination is a chain: each request depends on the previous response. The result is a consistent snapshot of the first two pages as they are **now**.' },
    ],
    hints: ['Cursors describe positions in the data as it was when they were issued.'],
    explanation: 'Refetching each page with its old cursor mixes old and new snapshots, producing gaps or duplicates. Walking the chain again from the first page with fresh cursors yields a consistent list.',
  }),
  drill({
    slug: 'merge-page', title: 'Append a page without duplicates', difficulty: 1,
    prompt: 'Export `mergePage(state, page)`. `state` is `{ items, nextCursor }`, `page` is `{ items, nextCursor }`. Return a new state whose `items` are the old items followed by the page\'s items that are not already present (by `id`), and whose `nextCursor` is the page\'s. Add `hasMore: page.nextCursor !== null`.',
    fn: 'mergePage', params: 'state, page',
    sol: code`
      export function mergePage(state, page) {
        const seen = new Set(state.items.map((i) => i.id));
        return {
          items: [...state.items, ...page.items.filter((i) => !seen.has(i.id))],
          nextCursor: page.nextCursor,
          hasMore: page.nextCursor !== null,
        };
      }`,
    cases: [
      [[{ items: [{ id: 1 }, { id: 2 }], nextCursor: 'c2' }, { items: [{ id: 3 }, { id: 4 }], nextCursor: 'c4' }], { items: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }], nextCursor: 'c4', hasMore: true }],
      [[{ items: [{ id: 1 }, { id: 2 }], nextCursor: 'c2' }, { items: [{ id: 2 }, { id: 3 }], nextCursor: null }], { items: [{ id: 1 }, { id: 2 }, { id: 3 }], nextCursor: null, hasMore: false }],
      [[{ items: [], nextCursor: null }, { items: [], nextCursor: null }], { items: [], nextCursor: null, hasMore: false }],
    ],
    hints: ['Build a `Set` of existing ids first.'],
    why: 'Pages can overlap when data shifts between requests, and a duplicated id breaks list keys and confuses users. Filtering against a `Set` keeps the merge linear. `hasMore` comes straight from the server\'s cursor, so the client never guesses.',
    skills: ['pagination', 'data-transformation'],
  }),
  drill({
    slug: 'page-info', title: 'Summarize loaded pages', difficulty: 1,
    prompt: 'Export `pageInfo(pages)`. `pages` is an array of `{ items, nextCursor }`. Return `{ hasNextPage, nextCursor, itemCount, pageCount }`. With no pages, `hasNextPage` is `true` and `nextCursor` is `null` (the first page has not been loaded).',
    fn: 'pageInfo', params: 'pages',
    sol: code`
      export function pageInfo(pages) {
        if (pages.length === 0) return { hasNextPage: true, nextCursor: null, itemCount: 0, pageCount: 0 };
        const last = pages[pages.length - 1];
        return {
          hasNextPage: last.nextCursor !== null,
          nextCursor: last.nextCursor,
          itemCount: pages.reduce((n, p) => n + p.items.length, 0),
          pageCount: pages.length,
        };
      }`,
    cases: [
      [[[{ items: [1, 2], nextCursor: 'a' }, { items: [3], nextCursor: 'b' }]], { hasNextPage: true, nextCursor: 'b', itemCount: 3, pageCount: 2 }],
      [[[{ items: [1], nextCursor: null }]], { hasNextPage: false, nextCursor: null, itemCount: 1, pageCount: 1 }],
      [[[]], { hasNextPage: true, nextCursor: null, itemCount: 0, pageCount: 0 }],
    ],
    hints: ['Only the last page\'s cursor matters for what comes next.'],
    why: 'Everything an infinite list shows ("Load more" button, item count) derives from the pages array, so none of it needs separate state. The empty case is special: nothing loaded yet means there is a first page to fetch.',
    skills: ['pagination'],
  }),
  drill({
    slug: 'page-slice', title: 'Client-side pages with clamping',
    prompt: 'Export `pageSlice(items, page, size)`. Return `{ items, page, totalPages }` for 1-based `page`. `totalPages` is `Math.ceil(items.length / size)` but at least 1. Clamp `page` into `1..totalPages` (non-integers round down first) before slicing.',
    fn: 'pageSlice', params: 'items, page, size',
    sol: code`
      export function pageSlice(items, page, size) {
        const totalPages = Math.max(1, Math.ceil(items.length / size));
        const p = Math.min(totalPages, Math.max(1, Math.floor(page)));
        return { items: items.slice((p - 1) * size, p * size), page: p, totalPages };
      }`,
    cases: [
      [[[1, 2, 3, 4, 5], 2, 2], { items: [3, 4], page: 2, totalPages: 3 }],
      [[[1, 2, 3, 4, 5], 9, 2], { items: [5], page: 3, totalPages: 3 }],
      [[[1, 2, 3], 0, 10], { items: [1, 2, 3], page: 1, totalPages: 1 }],
      [[[], 3, 10], { items: [], page: 1, totalPages: 1 }],
      [[[1, 2, 3, 4], 1.7, 2], { items: [1, 2], page: 1, totalPages: 2 }],
    ],
    hints: ['Compute `totalPages` first; clamping depends on it.', "`totalPages = Math.max(1, Math.ceil(items.length / size))`, `p = Math.min(totalPages, Math.max(1, Math.floor(page)))`, then slice `(p - 1) * size` to `p * size`."],
    why: 'After a delete or a filter change, the current page can point past the end. Clamping shows the last real page instead of an empty screen. An empty list still has one (empty) page, which keeps "Page 1 of 1" sensible.',
    skills: ['pagination'],
  }),
  drill({
    slug: 'page-range', title: 'Page buttons with gaps',
    prompt: [
      'Export `pageRange(current, total)`. Show page 1, the last page, and the pages next to `current` (`current - 1` to `current + 1`), all within `1..total`, in ascending order.',
      'Between two shown pages, if exactly one page is missing, show that page; if more are missing, insert the string `"…"`.',
    ].join('\n\n'),
    fn: 'pageRange', params: 'current, total',
    sol: code`
      export function pageRange(current, total) {
        const shown = [...new Set([1, total, current - 1, current, current + 1])].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
        const out = [];
        for (const p of shown) {
          const prev = out.length ? out[out.length - 1] : null;
          if (typeof prev === 'number' && p - prev === 2) out.push(prev + 1);
          else if (typeof prev === 'number' && p - prev > 2) out.push('…');
          out.push(p);
        }
        return out;
      }`,
    cases: [
      [[5, 10], [1, '…', 4, 5, 6, '…', 10]],
      [[1, 3], [1, 2, 3]],
      [[2, 10], [1, 2, 3, '…', 10]],
      [[4, 10], [1, 2, 3, 4, 5, '…', 10]],
      [[10, 10], [1, '…', 9, 10]],
      [[1, 1], [1]],
    ],
    hints: ['Build the set of pages to show, sort it, then walk it filling gaps.', 'A gap of exactly one page is cheaper to show than an ellipsis.'],
    why: 'Pagination controls are derived state too: they come entirely from `current` and `total`. Filling one-page gaps avoids the silly "1 … 3" pattern where the ellipsis hides a single page.',
    skills: ['pagination'],
  }),
  drill({
    slug: 'insert-into-pages', title: 'Insert a new item into cached pages',
    prompt: 'Export `insertIntoPages(pages, item)`. A newly created item should appear at the top of the first page. Return new pages where `item` is first in page 0 and any existing copy of the same `id` is removed from every page. With no pages, return `[{ items: [item], nextCursor: null }]`.',
    fn: 'insertIntoPages', params: 'pages, item',
    sol: code`
      export function insertIntoPages(pages, item) {
        if (pages.length === 0) return [{ items: [item], nextCursor: null }];
        return pages.map((p, i) => {
          const rest = p.items.filter((x) => x.id !== item.id);
          return { ...p, items: i === 0 ? [item, ...rest] : rest };
        });
      }`,
    cases: [
      [[[{ items: [{ id: 2 }, { id: 1 }], nextCursor: 'c1' }, { items: [{ id: 0 }], nextCursor: null }], { id: 3 }], [{ items: [{ id: 3 }, { id: 2 }, { id: 1 }], nextCursor: 'c1' }, { items: [{ id: 0 }], nextCursor: null }]],
      [[[{ items: [{ id: 2 }], nextCursor: 'c' }, { items: [{ id: 3, old: true }], nextCursor: null }], { id: 3 }], [{ items: [{ id: 3 }, { id: 2 }], nextCursor: 'c' }, { items: [], nextCursor: null }]],
      [[[], { id: 1 }], [{ items: [{ id: 1 }], nextCursor: null }]],
    ],
    hints: ['Map over the pages; filter the id out of each; prepend to the first.', "`pages.map((page, i) => { const rest = page.filter((x) => x.id !== item.id); return i === 0 ? [item, ...rest] : rest; })`. Every page is a new array."],
    why: 'After creating an item you can update the cached pages directly instead of refetching every page. Removing other copies keeps ids unique, which matters when the item was already returned by a refetch. Page cursors stay untouched; the next invalidation will rebuild exact pages.',
    skills: ['pagination', 'immutability'],
  }),
  drill({
    slug: 'cursor-page', title: 'Keyset pages that survive inserts',
    prompt: [
      'Export `cursorPage(rows, cursor, limit)`. `rows` are `{ id, createdAt }` sorted newest first (by `createdAt` descending, then `id` descending). `cursor` is `null` or `{ createdAt, id }` of the last row already seen.',
      'Return `{ items, nextCursor }`: the first `limit` rows that come strictly **after** the cursor in that order. `nextCursor` is `{ createdAt, id }` of the last returned row, or `null` if no rows remain after it.',
    ].join('\n\n'),
    fn: 'cursorPage', params: 'rows, cursor, limit',
    sol: code`
      export function cursorPage(rows, cursor, limit) {
        const after = cursor === null ? rows : rows.filter((r) => r.createdAt < cursor.createdAt || (r.createdAt === cursor.createdAt && r.id < cursor.id));
        const items = after.slice(0, limit);
        const last = items[items.length - 1];
        const nextCursor = after.length > limit ? { createdAt: last.createdAt, id: last.id } : null;
        return { items, nextCursor };
      }`,
    cases: [
      [[[{ id: 5, createdAt: 50 }, { id: 4, createdAt: 40 }, { id: 3, createdAt: 40 }, { id: 2, createdAt: 20 }], null, 2], { items: [{ id: 5, createdAt: 50 }, { id: 4, createdAt: 40 }], nextCursor: { createdAt: 40, id: 4 } }],
      [[[{ id: 5, createdAt: 50 }, { id: 4, createdAt: 40 }, { id: 3, createdAt: 40 }, { id: 2, createdAt: 20 }], { createdAt: 40, id: 4 }, 2], { items: [{ id: 3, createdAt: 40 }, { id: 2, createdAt: 20 }], nextCursor: null }],
      [[[{ id: 9, createdAt: 90 }, { id: 5, createdAt: 50 }, { id: 4, createdAt: 40 }, { id: 3, createdAt: 40 }], { createdAt: 40, id: 4 }, 2], { items: [{ id: 3, createdAt: 40 }], nextCursor: null }],
      [[[], null, 3], { items: [], nextCursor: null }],
    ],
    hints: ['"After" means older, or the same time with a smaller id.', 'There is a next page only if more rows remain beyond the ones returned.'],
    why: 'A keyset cursor names a position in the sort order, not a count. In the third case a new row (id 9) was inserted at the top, yet the next page continues exactly where the user left off. The id tie-break makes the order total, so rows with equal timestamps are never skipped or repeated.',
    skills: ['pagination'],
  }),
  tested({
    slug: 'refetch-pages', title: 'Refetch loaded pages with fresh cursors',
    prompt: 'Export `async refetchPages(fetchPage, count)`. Fetch pages **one after another**, starting with cursor `null` and then using each fresh response\'s `nextCursor`. Stop after `count` pages, or earlier when a response\'s `nextCursor` is `null`. Return `{ pages, pageParams }`, where `pageParams` lists the cursor used for each page. If a fetch rejects, let the error propagate.',
    fn: 'refetchPages', params: 'fetchPage, count',
    sol: code`
      export async function refetchPages(fetchPage, count) {
        const pages = [];
        const pageParams = [];
        let cursor = null;
        for (let i = 0; i < count; i++) {
          const page = await fetchPage(cursor);
          pages.push(page);
          pageParams.push(cursor);
          if (page.nextCursor === null) break;
          cursor = page.nextCursor;
        }
        return { pages, pageParams };
      }`,
    tests: [
      ['walks the chain with fresh cursors', `const data = { null: { items: [12, 11], nextCursor: 'c11' }, c11: { items: [10, 9], nextCursor: 'c9' }, c9: { items: [8], nextCursor: null } }; const asked = [];
const out = await mod.refetchPages(async (c) => { asked.push(c); return data[c]; }, 2); assert.deepStrictEqual(asked, [null, 'c11']); assert.deepStrictEqual(out.pageParams, [null, 'c11']); assert.deepStrictEqual(out.pages.map((p) => p.items), [[12, 11], [10, 9]]);`],
      ['stops early at the end', `const out = await mod.refetchPages(async () => ({ items: [1], nextCursor: null }), 5); assert.equal(out.pages.length, 1); assert.deepStrictEqual(out.pageParams, [null]);`],
      ['requests are sequential', `let active = 0, maxActive = 0; let n = 0; const fetchPage = async () => { active++; maxActive = Math.max(maxActive, active); await new Promise((r) => setImmediate(r)); active--; n++; return { items: [n], nextCursor: 'c' + n }; };
const out = await mod.refetchPages(fetchPage, 3); assert.equal(maxActive, 1); assert.deepStrictEqual(out.pageParams, [null, 'c1', 'c2']);`],
      ['errors propagate', `await assert.rejects(mod.refetchPages(async (c) => { if (c) throw new Error('page 2 failed'); return { items: [], nextCursor: 'x' }; }, 3), /page 2 failed/);`],
    ],
    hints: ['A plain `for` loop with `await` inside is sequential.', 'Record the cursor you used before replacing it with the next one.'],
    why: 'Each cursor only means something relative to the response that produced it, so a refetch must replay the chain from the start. Limiting to the number of pages the user had loaded keeps the list the same length without downloading everything.',
    skills: ['pagination', 'async-control-flow'],
    reviewOf: `${C}/paginated-lists/infinite-list`,
  }),
  parsonsEx({
    slug: 'parsons-load-more', title: 'A guarded loadMore',
    prompt: 'Arrange the lines into `loadMore`, which fetches the next page only when no load is running and more pages exist, and always clears the loading flag.',
    lines: [
      'async function loadMore(list, fetchPage) {',
      '  if (list.loading || !list.hasMore) return;',
      '  list.loading = true;',
      '  try {',
      '    const page = await fetchPage(list.nextCursor);',
      '    Object.assign(list, { items: [...list.items, ...page.items], nextCursor: page.nextCursor });',
      '    list.hasMore = list.nextCursor !== null;',
      '  } finally {',
      '    list.loading = false;',
      '  }',
      '}',
    ],
    distractors: ['    const page = await fetchPage(null);'],
    hints: ['The guard must come before the flag is set.', 'Where does code go that must run whether or not the request fails?'],
    explanation: 'The guard rejects duplicate triggers, the flag is raised before the request, and `finally` lowers it whether the request succeeds or fails. `hasMore` reads the cursor that was just stored, so it must come after it. The distractor always fetches with `null`, which would load the first page again instead of the next one.',
    skills: ['pagination', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-offset-step', title: 'Page two repeats page one',
    prompt: 'With `limit = 10`, the second batch shows items 2 to 11 instead of 11 to 20, so nine items appear twice. Click the buggy line.',
    code: code`
      async function loadNext(state, api) {
        const limit = 10;
        const rows = await api.list({ offset: state.offset, limit });
        return {
          items: [...state.items, ...rows],
          offset: state.offset + 1,
          done: rows.length < limit,
        };
      }`,
    bugLines: [6],
    hints: ['How far should the offset move after receiving a page?'],
    explanation: 'The offset moves forward by one row instead of by the number of rows received. It should be `state.offset + rows.length`. Using `rows.length` (not `limit`) also handles a short last page correctly.',
    skills: ['debugging', 'pagination'],
  }),
  matchEx({
    slug: 'match-paging', title: 'Pagination terms',
    pairs: [
      ['Offset pagination', 'Skip N rows, can repeat items after inserts'],
      ['Cursor pagination', 'Continue after a specific item'],
      ['`nextCursor: null`', 'There are no more pages'],
      ['`pageParams`', 'The cursor used to fetch each loaded page'],
      ['In-flight guard', 'Stops fast scrolling from fetching a page twice'],
    ],
    hints: ['Which ones describe server behavior and which describe client state?'],
    explanation: 'Offsets count rows, cursors name positions, a null cursor marks the end, `pageParams` let a list be refetched consistently, and the in-flight guard prevents duplicate requests.',
  }),
  tested({
    slug: 'infinite-list', title: 'Challenge: an infinite list controller', difficulty: 3,
    prompt: [
      'Export `createInfiniteList(fetchPage)`. `fetchPage(cursor)` resolves to `{ items, nextCursor }` (items have an `id`). Return an object with:',
      '- `getState()`: `{ items, nextCursor, hasMore, loading, error }`, starting as `{ items: [], nextCursor: null, hasMore: true, loading: false, error: null }`;',
      '- `async loadMore()`: if a load is in flight, return the **same** promise; if `hasMore` is false, return without fetching. Otherwise fetch with the current cursor, append items not already present (by id), update `nextCursor`/`hasMore`, and clear `error`. On failure set `error` to the message (do not throw) and keep everything else;',
      '- `async refresh()`: reset to the initial state and load the first page. A `loadMore` that was in flight when `refresh` started must not change the state when it finishes (its result is discarded).',
      '`loading` is `true` while a fetch is in flight.',
    ].join('\n'),
    fn: 'createInfiniteList', params: 'fetchPage',
    pre: DEFER,
    sol: code`
      export function createInfiniteList(fetchPage) {
        const initial = () => ({ items: [], nextCursor: null, hasMore: true, loading: false, error: null });
        let state = initial();
        let inflight = null;
        let generation = 0;
        const load = () => {
          if (inflight) return inflight;
          if (!state.hasMore) return Promise.resolve();
          const gen = generation;
          state = { ...state, loading: true };
          inflight = (async () => {
            try {
              const page = await fetchPage(state.nextCursor);
              if (gen !== generation) return;
              const seen = new Set(state.items.map((i) => i.id));
              state = {
                items: [...state.items, ...page.items.filter((i) => !seen.has(i.id))],
                nextCursor: page.nextCursor,
                hasMore: page.nextCursor !== null,
                loading: false,
                error: null,
              };
            } catch (err) {
              if (gen !== generation) return;
              state = { ...state, loading: false, error: err.message };
            } finally {
              if (gen === generation) inflight = null;
            }
          })();
          return inflight;
        };
        return {
          getState: () => state,
          loadMore: load,
          refresh() {
            generation++;
            inflight = null;
            state = initial();
            return load();
          },
        };
      }`,
    tests: [
      ['loads pages and stops at the end', `const pages = { null: { items: [{ id: 1 }, { id: 2 }], nextCursor: 'c2' }, c2: { items: [{ id: 2 }, { id: 3 }], nextCursor: null } }; let calls = 0; const l = mod.createInfiniteList(async (c) => { calls++; return pages[c]; });
await l.loadMore(); await l.loadMore(); await l.loadMore(); const s = l.getState(); assert.deepStrictEqual(s.items.map((i) => i.id), [1, 2, 3]); assert.equal(s.hasMore, false); assert.equal(s.loading, false); assert.equal(calls, 2);`],
      ['concurrent calls share one request', `const g = defer(); let calls = 0; const l = mod.createInfiniteList(() => { calls++; return g.promise; }); const p1 = l.loadMore(); const p2 = l.loadMore(); assert.strictEqual(p1, p2); assert.equal(l.getState().loading, true);
g.resolve({ items: [{ id: 1 }], nextCursor: 'c1' }); await p1; assert.equal(calls, 1); assert.equal(l.getState().loading, false); assert.equal(l.getState().nextCursor, 'c1');`],
      ['failures set error without throwing, and retry works', `let fail = true; const l = mod.createInfiniteList(async () => { if (fail) throw new Error('offline'); return { items: [{ id: 1 }], nextCursor: null }; });
await l.loadMore(); assert.equal(l.getState().error, 'offline'); assert.equal(l.getState().loading, false); assert.deepStrictEqual(l.getState().items, []); fail = false; await l.loadMore(); assert.equal(l.getState().error, null); assert.equal(l.getState().items.length, 1);`],
      ['refresh discards an in-flight older load', `const slow = defer(); let first = true; const l = mod.createInfiniteList((c) => { if (first) { first = false; return slow.promise; } return Promise.resolve({ items: [{ id: 'fresh' }], nextCursor: 'f1' }); });
const old = l.loadMore(); const fresh = l.refresh(); await fresh; slow.resolve({ items: [{ id: 'stale' }], nextCursor: 's1' }); await old;
const s = l.getState(); assert.deepStrictEqual(s.items.map((i) => i.id), ['fresh']); assert.equal(s.nextCursor, 'f1'); assert.equal(s.loading, false);`],
      ['refresh starts from the first page', `const asked = []; const l = mod.createInfiniteList(async (c) => { asked.push(c); return { items: [{ id: asked.length }], nextCursor: 'c' + asked.length }; }); await l.loadMore(); await l.loadMore(); await l.refresh(); assert.deepStrictEqual(asked, [null, 'c1', null]); assert.deepStrictEqual(l.getState().items, [{ id: 3 }]);`],
    ],
    hints: ['Keep the in-flight promise and return it from concurrent calls.', 'A generation counter, bumped by `refresh`, lets an old request detect that it is outdated after its `await`.', 'Clear `inflight` and `loading` in every outcome of the current generation.'],
    why: 'An infinite list combines every client-state concern in this course: an in-flight guard (dedupe), id-based merging (normalization), status flags that keep data visible on error, and a generation check so an old response cannot overwrite a refresh (the race-safe cache idea). Each guard prevents a bug users notice at once: duplicate rows, a stuck spinner, or a list that jumps back to stale data.',
    skills: ['pagination', 'async-control-flow'],
  }),
]);

export default module_('mutations-paging', 'Optimistic Updates & Pagination', [optimistic, paging]);
