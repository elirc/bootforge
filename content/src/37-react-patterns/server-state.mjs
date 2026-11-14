// Server state in components (wave 15 merge of client-state 36 into react-patterns). The cache, optimistic and
// paging ideas from client-state, now practised on real React components in jsdom. Lesson text and the
// worked examples are adapted from client-state's server-cache and mutations-paging modules.
import { lesson, module_, quiz, flashcard, spotEx, stepsEx, outputEx, code } from '../_lib.mjs';
import { drill } from './_kit.mjs';
import { core, explain, need, DEFER } from './real.mjs';

// ---------------------------------------------------------------- Lesson 1: query cache

const CLIENT = code`
  // A tiny query cache (given; do not change it). Entries are keyed by a string hash.
  export function createQueryClient() {
    const entries = new Map();
    const entry = (hash) => {
      if (!entries.has(hash)) entries.set(hash, { snap: { status: 'idle', data: undefined, error: null, isFetching: false, stale: true }, listeners: new Set(), inFlight: null });
      return entries.get(hash);
    };
    const update = (e, patch) => {
      e.snap = { ...e.snap, ...patch };
      for (const listener of [...e.listeners]) listener();
    };
    return {
      getSnapshot: (hash) => entry(hash).snap,
      subscribe(hash, listener) {
        const e = entry(hash);
        e.listeners.add(listener);
        return () => e.listeners.delete(listener);
      },
      fetch(hash, fetcher) {
        const e = entry(hash);
        if (e.inFlight) return e.inFlight;
        update(e, { isFetching: true, status: e.snap.status === 'success' ? 'success' : 'loading' });
        e.inFlight = fetcher().then(
          (data) => { e.inFlight = null; update(e, { status: 'success', data, error: null, isFetching: false, stale: false }); },
          (error) => { e.inFlight = null; update(e, { status: 'error', error, isFetching: false, stale: false }); },
        );
        return e.inFlight;
      },
      invalidate(hash) {
        if (entries.has(hash)) update(entries.get(hash), { stale: true });
      },
    };
  }
`;

const USE_QUERY = code`
  import { useCallback, useEffect, useSyncExternalStore } from 'react';

  export function useQuery(client, key, fetcher) {
    const hash = JSON.stringify(key);
    const subscribe = useCallback((onChange) => client.subscribe(hash, onChange), [client, hash]);
    const snap = useSyncExternalStore(subscribe, () => client.getSnapshot(hash));
    useEffect(() => {
      if (snap.stale && !snap.isFetching) client.fetch(hash, fetcher);
    }, [client, hash, snap.stale, snap.isFetching]);
    return snap;
  }

  export function TaskCount({ client, api, projectId }) {
    const q = useQuery(client, ['tasks', projectId], () => api.listTasks(projectId));
    if (q.status !== 'success') return <p>Counting…</p>;
    return <p>{q.data.length} tasks</p>;
  }

  export function TaskList({ client, api, projectId }) {
    const q = useQuery(client, ['tasks', projectId], () => api.listTasks(projectId));
    if (q.status === 'error') return <p role="alert">Could not load tasks</p>;
    if (q.status !== 'success') return <p>Loading tasks…</p>;
    return (
      <div>
        {q.isFetching ? <p>Refreshing…</p> : null}
        <ul aria-label="Tasks">
          {q.data.map((t) => <li key={t.id}>{t.title}</li>)}
        </ul>
      </div>
    );
  }
`;

const API = DEFER + code`
  const calls = [];
  const replies = {};
  const api = { listTasks: (projectId) => { calls.push(projectId); const d = defer(); (replies[projectId] ??= []).push(d); return d.promise; } };
  const reply = async (projectId, tasks) => { await rtl.act(async () => { replies[projectId].shift().resolve(tasks); }); };
  const T1 = [{ id: 1, title: 'Plan sprint' }, { id: 2, title: 'Fix login' }];
  const T2 = [{ id: 9, title: 'Write docs' }];
  const items = () => rtl.within(rtl.screen.getByRole('list', { hidden: true, name: 'Tasks' })).getAllByRole('listitem', { hidden: true }).map((li) => li.textContent);
  const Page = ({ client, projectId }) => h('div', null, h(mod.TaskCount, { client, api, projectId }), h(mod.TaskList, { client, api, projectId }));
` + '\n';

const queryKeys = lesson('query-cache', 'Server State: Query Keys and a Shared Cache', `
## Server data in the browser is a cache

Data that lives on a server (tasks, users, orders) is not really *your* state: the browser holds a **copy with an age**. Libraries such as TanStack Query and SWR treat it as a cache with three ideas:

- **Query keys.** Each request has a key that describes it, usually an array: \`['tasks', projectId]\`. Equal keys mean "the same data", so every component asking for \`['tasks', 7]\` shares one cache entry and **one request**. Anything the request depends on (ids, filters, page) must be in the key, or two different requests collide.
- **Status versus fetching.** \`status\` says whether there is data (\`loading\`, \`success\`, \`error\`); \`isFetching\` says whether a request is in flight. A background refetch is \`success\` *and* fetching: keep showing the data with a small "Refreshing…" note, not a spinner.
- **Invalidation and stale-while-revalidate.** After a mutation you mark a key **stale**. Components that show it keep the old data on screen while the cache refetches, then re-render with the new data.

### Worked example: what this looks like with TanStack Query

\`\`\`jsx
function TaskList({ projectId }) {
  const q = useQuery({
    queryKey: ['tasks', projectId],              // 1. the cache address
    queryFn: () => api.listTasks(projectId),     // 2. how to fill it
  });
  if (q.isPending) return <p>Loading tasks…</p>; // 3. no data yet
  if (q.isError) return <p role="alert">Could not load tasks</p>;
  return (
    <>
      {q.isFetching && <p>Refreshing…</p>}       {/* 4. data plus a background refetch */}
      <ul>{q.data.map((t) => <li key={t.id}>{t.title}</li>)}</ul>
    </>
  );
}
// after creating a task:
queryClient.invalidateQueries({ queryKey: ['tasks', projectId] });  // 5. mark stale, refetch
\`\`\`

1. The key includes \`projectId\`, so project 7 and project 8 are separate entries.
2. The cache calls \`queryFn\` only when the entry is missing or stale, and never twice at once for one key.
3–4. Two flags, two different UIs.
5. Invalidation is how a mutation tells every screen that its copy is out of date.

### How a component subscribes: \`useSyncExternalStore\`

A cache lives outside React. React's hook for reading an external store is \`useSyncExternalStore(subscribe, getSnapshot)\`: React calls \`subscribe(onChange)\` once, re-renders whenever \`onChange\` fires, and reads the current value with \`getSnapshot()\`. The one rule: \`getSnapshot\` must return the **same object** while nothing changed, or React re-renders forever. TanStack Query, Redux and Zustand all sit on this hook. In this lesson's exercise you write a small \`useQuery\` on top of a given cache.

### Common mistakes

- Leaving a parameter out of the key, so project 8 shows project 7's tasks from the cache.
- Copying server data into \`useState\` in every component, so each one fetches separately and they disagree after a save.
- Showing a full spinner during a background refetch, hiding data the user was reading.
- A \`getSnapshot\` that builds a new object on each call (\`() => ({ ...store.state })\`).
`, [
  quiz({
    slug: 'quiz-key-missing-param',
    prompt: 'A `TaskList` uses `useQuery({ queryKey: [\'tasks\'], queryFn: () => api.listTasks(projectId) })`. The user opens project 7, then switches to project 8. What do they see?',
    options: [
      'Project 7\'s tasks, served from the cache entry for `[\'tasks\']`',
      'Project 8\'s tasks, because `queryFn` changed when the project changed',
      'An error, since the cache cannot hold two projects under one key',
      'A loading spinner forever, because the key never resolves to a value',
    ],
    answer: 0,
    hints: ['The cache looks entries up by key. Did the key change?'],
    explanation: 'The cache address is the key, and `[\'tasks\']` is the same for both projects, so project 8 reads project 7\'s entry. The function is not part of the address. Everything the request depends on, here `projectId`, belongs in the key: `[\'tasks\', projectId]`.',
    skills: ['caching', 'state-management'],
  }),
  stepsEx({
    slug: 'worked-shared-entry',
    title: 'Two components, one cache entry',
    tier: 'core',
    prompt: 'A page renders `<TaskCount projectId={7} />` and `<TaskList projectId={7} />`. Both call `useQuery` with the key `[\'tasks\', 7]`. Follow the cache.',
    steps: [
      { text: 'On mount both components subscribe to the entry for `["tasks",7]`. The entry is empty, so the first effect starts a fetch and marks it `isFetching`.',
        question: 'The second component\'s effect runs a moment later. How many requests are in flight?', options: ['One: the request already running is shared', 'Two: one per component that asked for the key', 'None: the second effect cancels the first request'], answer: 0 },
      { text: 'The cache keeps the in-flight promise per key and hands it to the second caller, so there is one request. Both components show their loading text.',
        question: 'The request resolves with two tasks. Which components re-render?', options: ['Only the component that started the fetch', 'Both, because both subscribed to the entry', 'Neither until the user clicks something'], answer: 1 },
      { text: 'The cache updates the entry and calls every listener; `useSyncExternalStore` re-renders both. `TaskCount` shows **2 tasks**, `TaskList` shows the list.',
        question: 'The user adds a task and the code calls `invalidate(["tasks",7])`. What does `TaskList` show during the refetch?', options: ['A loading spinner instead of the list', 'The old list plus a **Refreshing…** note', 'An empty list until the refetch response arrives'], answer: 1 },
      { text: 'Invalidation marks the entry stale; the refetch sets `isFetching` while `status` stays `success`. Keep the old list, show a small note, and swap in the new data when it arrives.' },
    ],
    hints: ['Think of the cache entry as one object both components are watching.'],
    explanation: 'Sharing by key is what removes duplicate requests and keeps two views of the same data in agreement. Status and fetching are separate flags so a refresh never hides data that is already on screen.',
    skills: ['caching'],
  }),
  flashcard({
    slug: 'card-status-vs-fetching',
    front: 'In a query cache, what is the difference between `status` and `isFetching`?',
    back: '`status` says whether there is data (`loading`, `success`, `error`). `isFetching` says whether a request is in flight right now. A background refetch is `success` and fetching at the same time: keep showing the data, add a small "Refreshing…" note.',
    explanation: 'Mixing the two is why some apps flash a full-page spinner every time they refresh data that is already on screen.',
  }),
  spotEx({
    slug: 'spot-unstable-snapshot',
    title: 'The component that never stops rendering',
    prompt: 'This hook reads a store with `useSyncExternalStore`. As soon as a component uses it, React logs "The result of getSnapshot should be cached" and the page freezes in a render loop. Click the line that causes it.',
    code: code`
      import { useSyncExternalStore } from 'react';

      export function useCart(store) {
        return useSyncExternalStore(
          store.subscribe,
          () => ({ items: store.state.items, total: store.state.total }),
        );
      }`,
    bugLines: [6],
    hints: ['React calls `getSnapshot` on every render and compares the result with the previous one using `Object.is`.'],
    explanation: 'The snapshot function builds a new object on every call, so React sees a "changed" store on every check and renders again, forever. `getSnapshot` must return the same object until the store actually changes: return `store.state` itself (and have the store replace it immutably on updates), or select a primitive.',
    skills: ['debugging', 'state-management'],
  }),
  drill({
    slug: 'hash-key',
    title: 'Hash a query key deterministically',
    prompt: 'Export `hashKey(key)`. Return a JSON string of `key` in which every plain object\'s properties are written in **sorted** key order, at every depth. Arrays keep their order. (This is how query libraries make `{ page: 2, done: false }` and `{ done: false, page: 2 }` the same cache entry.)',
    fn: 'hashKey', params: 'key',
    sol: code`
      export function hashKey(key) {
        return JSON.stringify(key, (_, value) => {
          if (value && typeof value === 'object' && !Array.isArray(value)) {
            return Object.keys(value).sort().reduce((acc, k) => { acc[k] = value[k]; return acc; }, {});
          }
          return value;
        });
      }`,
    cases: [
      [[['todos', { page: 2, done: false }]], '["todos",{"done":false,"page":2}]'],
      [[['todos', { done: false, page: 2 }]], '["todos",{"done":false,"page":2}]'],
      [[['user', 42]], '["user",42]'],
      [[['search', { filters: { z: 1, a: [3, 1] }, q: 'hat' }]], '["search",{"filters":{"a":[3,1],"z":1},"q":"hat"}]'],
      [[[]], '[]'],
    ],
    hints: ['`JSON.stringify` accepts a replacer function called for every value.', 'Return a new object with keys inserted in sorted order.'],
    why: 'Plain `JSON.stringify` writes properties in insertion order, so two components building the same filter object differently would get two cache entries and two requests. Sorting at every depth makes the hash depend only on content. Arrays stay ordered because order is meaningful there.',
    skills: ['caching'],
  }),
  core({
    slug: 'use-query-shared-cache',
    title: 'A useQuery hook on a shared cache',
    format: 'ticket',
    skills: ['caching', 'state-management'],
    prompt: code`
      Real React 18. The starter contains \`createQueryClient()\`, a small cache **you should not change**:
      \`getSnapshot(hash)\`, \`subscribe(hash, listener)\` (returns an unsubscribe), \`fetch(hash, fetcher)\`
      (one request per hash at a time) and \`invalidate(hash)\`. Each snapshot is
      \`{ status: 'idle' | 'loading' | 'success' | 'error', data, error, isFetching, stale }\` and stays the
      **same object** until something changes.

      The starter's \`useQuery\` ignores the cache: every component fetches on its own. Rewrite
      \`useQuery(client, key, fetcher)\` so that it:

      - hashes the key with \`JSON.stringify(key)\` and subscribes with \`useSyncExternalStore\`,
      - asks the client to fetch when the entry is \`stale\` and not already fetching,
      - returns the snapshot.

      \`TaskCount\` and \`TaskList\` (already written) must then share **one** request per project, show cached
      data at once when you switch back to a project, and show **Refreshing…** above the old list after
      \`client.invalidate('["tasks",7]')\`.
    `,
    starter: CLIENT + '\n' + code`
      import { useEffect, useState } from 'react';

      export function useQuery(client, key, fetcher) {
        const [snap, setSnap] = useState({ status: 'loading', data: undefined, error: null, isFetching: true });
        useEffect(() => {
          fetcher().then((data) => setSnap({ status: 'success', data, error: null, isFetching: false }));
        }, [JSON.stringify(key)]);
        return snap;
      }

      export function TaskCount({ client, api, projectId }) {
        const q = useQuery(client, ['tasks', projectId], () => api.listTasks(projectId));
        if (q.status !== 'success') return <p>Counting…</p>;
        return <p>{q.data.length} tasks</p>;
      }

      export function TaskList({ client, api, projectId }) {
        const q = useQuery(client, ['tasks', projectId], () => api.listTasks(projectId));
        if (q.status === 'error') return <p role="alert">Could not load tasks</p>;
        if (q.status !== 'success') return <p>Loading tasks…</p>;
        return (
          <div>
            {q.isFetching ? <p>Refreshing…</p> : null}
            <ul aria-label="Tasks">
              {q.data.map((t) => <li key={t.id}>{t.title}</li>)}
            </ul>
          </div>
        );
      }
    `,
    solution: CLIENT + '\n' + USE_QUERY,
    tests: [
      {
        name: 'two components with the same key share one request',
        code: need('useQuery') + API + code`
          const client = mod.createQueryClient();
          rtl.render(h(Page, { client, projectId: 7 }));
          assert.ok(rtl.screen.getByText('Loading tasks…'));
          assert.deepStrictEqual(calls, [7], 'expected exactly one request for project 7');
          await reply(7, T1);
          assert.ok(rtl.screen.getByText('2 tasks'));
          assert.deepStrictEqual(items(), ['Plan sprint', 'Fix login']);
        `,
      },
      {
        name: 'a different project is a different key',
        code: need('useQuery') + API + code`
          const client = mod.createQueryClient();
          const view = rtl.render(h(Page, { client, projectId: 7 }));
          await reply(7, T1);
          view.rerender(h(Page, { client, projectId: 8 }));
          assert.deepStrictEqual(calls, [7, 8]);
          await reply(8, T2);
          assert.ok(rtl.screen.getByText('1 tasks'));
          assert.deepStrictEqual(items(), ['Write docs']);
        `,
      },
      {
        name: 'switching back shows cached data at once, without a request',
        code: need('useQuery') + API + code`
          const client = mod.createQueryClient();
          const view = rtl.render(h(Page, { client, projectId: 7 }));
          await reply(7, T1);
          view.rerender(h(Page, { client, projectId: 8 }));
          await reply(8, T2);
          view.rerender(h(Page, { client, projectId: 7 }));
          assert.deepStrictEqual(items(), ['Plan sprint', 'Fix login'], 'project 7 should come from the cache');
          assert.deepStrictEqual(calls, [7, 8], 'fresh cached data needs no new request');
        `,
      },
      {
        name: 'invalidation refetches while the old list stays on screen',
        code: need('useQuery') + API + code`
          const client = mod.createQueryClient();
          rtl.render(h(Page, { client, projectId: 7 }));
          await reply(7, T1);
          await rtl.act(async () => { client.invalidate('["tasks",7]'); });
          assert.deepStrictEqual(calls, [7, 7], 'invalidation should trigger exactly one refetch');
          assert.ok(rtl.screen.getByText('Refreshing…'));
          assert.deepStrictEqual(items(), ['Plan sprint', 'Fix login']);
          await reply(7, [...T1, { id: 3, title: 'Deploy' }]);
          absent(rtl.screen.queryByText('Refreshing…'));
          assert.ok(rtl.screen.getByText('3 tasks'));
        `,
      },
      {
        name: 'a page mounted later reads the same cache',
        code: need('useQuery') + API + code`
          const client = mod.createQueryClient();
          const first = rtl.render(h(mod.TaskCount, { client, api, projectId: 7 }));
          await reply(7, T1);
          first.unmount();
          rtl.render(h(mod.TaskList, { client, api, projectId: 7 }));
          assert.deepStrictEqual(items(), ['Plan sprint', 'Fix login']);
          assert.deepStrictEqual(calls, [7]);
        `,
      },
    ],
    hints: [
      'The cache is the source of truth: read it with `useSyncExternalStore(subscribe, () => client.getSnapshot(hash))`.',
      'Wrap `subscribe` in `useCallback` with `[client, hash]`, so React resubscribes only when the key changes.',
      'An effect with `[client, hash, snap.stale, snap.isFetching]` calls `client.fetch(hash, fetcher)` when the entry is stale and not fetching; the client dedupes the rest.',
    ],
    explanation: code`
      Moving server data out of component state and into one cache per key is what makes two components agree
      and share a request. \`useSyncExternalStore\` is React's supported way to read such a store: it subscribes
      once, re-renders on changes, and reads a snapshot that the cache keeps stable between changes. The effect
      only asks for a fetch; the client decides whether one is already running. Invalidation flips \`stale\`,
      the effect fires again, and \`status\` stays \`success\` during the refetch, so the list stays on screen
      with a small note. This is, in miniature, how TanStack Query's \`useQuery\` works.
    `,
  }),
  explain({
    slug: 'explain-query-key',
    title: 'Explain it back: why server state is a cache',
    skills: ['caching'],
    prompt: 'A teammate stores the task list in `useState` inside each of three components and fetches it in each one\'s `useEffect`. Explain what a shared query cache keyed by `[\'tasks\', projectId]` changes, and why `projectId` must be part of the key.',
    model: 'With one cache entry per key, every component asking for the same tasks reads one copy, shares one request, and re-renders together when it changes or is invalidated. The key is the cache address, so anything the request depends on, like projectId, must be in it, or different projects would read the same entry.',
    rubric: [
      ['shared-copy', 'Says components with the same key share one cached copy and one request instead of fetching separately.'],
      ['stay-in-sync', 'Says the components update together (after a refetch or invalidation), so they do not disagree.'],
      ['key-is-address', 'Explains that the key identifies the data, so every request parameter must be in it.'],
    ],
    explanation: 'Server state has an owner elsewhere and an age; client state (an open menu, a draft) does not. Treating the first as a cache and the second as plain state is the main architectural split in a React CRUD app.',
  }),
]);

// ---------------------------------------------------------------- Lesson 2: optimistic updates

const TODOS = `[{ id: 1, title: 'Milk', done: false }, { id: 2, title: 'Bread', done: false }, { id: 3, title: 'Eggs', done: true }]`;
const FROZEN = `const initial = Object.freeze(${TODOS}.map((t) => Object.freeze(t)));\n`;
const SERVER = DEFER + `process.on('unhandledRejection', () => {});
const sent = [];\nconst pending = [];\nconst api = { setDone: (id, done) => { sent.push([id, done]); const d = defer(); pending.push(d); return d.promise; } };\nconst box = (name) => rtl.screen.getByLabelText(name);\n`;

const CHECKLIST = code`
  import { useState } from 'react';

  export function Checklist({ initial, api }) {
    const [todos, setTodos] = useState(initial);
    const [error, setError] = useState(null);
    const setDone = (id, done) => setTodos((list) => list.map((t) => (t.id === id ? { ...t, done } : t)));
    async function toggle(todo) {
      const next = !todo.done;
      setError(null);
      setDone(todo.id, next);
      try {
        await api.setDone(todo.id, next);
      } catch (err) {
        setDone(todo.id, todo.done);
        setError('Could not update ' + todo.title + ': ' + err.message);
      }
    }
    return (
      <div>
        <ul aria-label="Checklist">
          {todos.map((t) => (
            <li key={t.id}>
              <label>
                <input type="checkbox" checked={t.done} onChange={() => toggle(t)} /> {t.title}
              </label>
            </li>
          ))}
        </ul>
        {error ? <p role="alert">{error}</p> : null}
      </div>
    );
  }
`;

const optimistic = lesson('optimistic-updates', 'Optimistic UI and Rollback', `
## Show the result before the server agrees

A **pessimistic** update waits: click the checkbox, show a spinner, tick it when the server answers. An **optimistic** update assumes success: the checkbox ticks at once, the request runs in the background, and if it fails the change is **rolled back** and the user is told. It makes an app feel instant, but only for actions that rarely fail and are easy to undo. Ticking a todo or starring a repo: yes. Paying, sending an email, deleting an account: wait for the server.

### Worked example: an optimistic toggle in React 18

\`\`\`jsx
async function toggle(todo) {
  const next = !todo.done;
  setDone(todo.id, next);                 // 1. apply now
  try {
    await api.setDone(todo.id, next);     // 2. send
  } catch (err) {
    setDone(todo.id, todo.done);          // 3. undo only this item
    setError('Could not update ' + todo.title + ': ' + err.message);
  }
}
// setDone uses a functional update: setTodos((list) => list.map(...))
\`\`\`

1. The UI changes before the request; nothing waits.
2. The request carries the value the user chose, not a "toggle" the server has to guess.
3. The rollback restores **this item's** previous value inside a functional update. Restoring a snapshot of the *whole list* would also erase a second toggle that succeeded in the meantime.

### React 19: \`useOptimistic\`

React 19 adds a hook for exactly this: \`const [optimisticTodos, addOptimistic] = useOptimistic(todos, (state, change) => apply(state, change))\`. Inside an Action (a transition, or a form \`action\`), you call \`addOptimistic(change)\`; React shows the optimistic state while the Action runs and **drops it automatically** when the Action ends, falling back to the real \`todos\` (updated on success, unchanged on failure). The grader here runs React 18, so you write the manual version, which is also what TanStack Query's \`onMutate\` / \`onError\` / \`onSettled\` callbacks do.

### Common mistakes

- Restoring a snapshot of the whole list on failure, wiping out newer successful changes.
- Taking the "before" value after applying the change, so the rollback restores the optimistic value.
- Failing silently: the checkbox flips back and the user never learns why.
- Using optimistic updates for actions that cannot be undone.
`, [
  quiz({
    slug: 'quiz-when-optimistic',
    prompt: 'Which action is the **worst** candidate for an optimistic update?',
    options: [
      'Submitting a payment',
      'Starring a repository the user follows',
      'Reordering items in a personal to-do list',
      'Marking a notification as read in the inbox',
    ],
    answer: 0,
    hints: ['What happens if you show success and the server then says no?'],
    explanation: 'A payment has real consequences and can fail for many reasons (a declined card, a fraud check). Showing "paid" and then reversing it misleads the user. Stars, reorders and read markers rarely fail and are cheap to undo.',
    skills: ['state-management'],
  }),
  stepsEx({
    slug: 'worked-overlapping-toggles',
    title: 'Two optimistic toggles, one failure',
    tier: 'core',
    prompt: 'A checklist shows Milk and Bread, both unticked. The user ticks Milk, then Bread, quickly. Each request takes a while; Bread\'s succeeds first, then Milk\'s fails.',
    steps: [
      { text: 'Ticking Milk applies `done: true` to Milk at once and sends `setDone(1, true)`. Ticking Bread does the same for Bread and sends `setDone(2, true)`. Both boxes show ticked.',
        question: 'Bread\'s request succeeds. What should change on screen?', options: ['Nothing: Bread already shows it', 'Bread is unticked, then ticked again', 'Both boxes are re-fetched from the server'], answer: 0 },
      { text: 'The optimistic value was the server\'s answer, so a success needs no visible change (an app may still refetch to pick up server-side fields).',
        question: 'Milk\'s request now fails. The code restores a snapshot of the whole list taken when Milk was ticked. What does the user see?', options: ['Milk unticked, Bread still ticked as saved', 'Both unticked, though Bread was saved', 'Both still ticked until the next refetch'], answer: 1 },
      { text: 'The snapshot was taken before Bread changed, so restoring it unticks Bread too: the screen now disagrees with the server. Rolling back only Milk, with a functional update, keeps Bread ticked.',
        question: 'What should the user see besides Milk unticking?', options: ['Nothing, the box flipping back is enough', 'A message such as "Could not update Milk"', 'A full-page error screen'], answer: 1 },
      { text: 'Tell the user what failed, near the item or in an alert, so they can retry. Silent rollbacks look like the click did not register.' },
    ],
    hints: ['Ask what each snapshot contains at the moment it was taken.'],
    explanation: 'Optimistic changes overlap in real apps. Undo per item (or keep each pending change as its own layer, as `useOptimistic` and query libraries do) so one failure cannot erase another success.',
    skills: ['state-management'],
  }),
  spotEx({
    slug: 'spot-late-snapshot',
    title: 'The failed like that sticks',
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
  flashcard({
    slug: 'card-use-optimistic',
    front: 'What does React 19\'s `useOptimistic(state, update)` do when the Action it runs in finishes?',
    back: 'It drops the optimistic value and shows `state` again. If the Action succeeded, `state` has been updated with the saved data; if it failed, `state` is unchanged, so the optimistic change disappears by itself.',
    explanation: 'That automatic fallback is the rollback you write by hand in React 18.',
  }),
  core({
    slug: 'checklist-optimistic-rollback',
    title: 'An optimistic checklist with per-item rollback',
    skills: ['state-management', 'error-handling'],
    prompt: code`
      Real React 18. Export \`Checklist({ initial, api })\`: a \`<ul aria-label="Checklist">\` with one checkbox
      per todo, labelled with its title. \`api.setDone(id, done)\` returns a promise.

      - A click ticks or unticks the box **immediately**, then calls \`api.setDone(id, nextDone)\`.
      - If the request fails, put **that todo** back to its previous value and show
        \`<p role="alert">Could not update {title}: {error message}</p>\`. Other todos keep their state, even
        ones toggled after this one.
      - A new click clears the old alert.

      \`initial\` is frozen. The starter waits for the server before changing anything.
    `,
    starter: code`
      import { useState } from 'react';

      export function Checklist({ initial, api }) {
        const [todos, setTodos] = useState(initial);
        async function toggle(todo) {
          await api.setDone(todo.id, !todo.done);
          setTodos(todos.map((t) => (t.id === todo.id ? { ...t, done: !t.done } : t)));
        }
        return (
          <ul aria-label="Checklist">
            {todos.map((t) => (
              <li key={t.id}>
                <label>
                  <input type="checkbox" checked={t.done} onChange={() => toggle(t)} /> {t.title}
                </label>
              </li>
            ))}
          </ul>
        );
      }
    `,
    solution: CHECKLIST,
    tests: [
      {
        name: 'a click ticks at once and sends the chosen value',
        code: need('Checklist') + FROZEN + SERVER + code`
          rtl.render(h(mod.Checklist, { initial, api }));
          await user.click(box('Milk'));
          assert.equal(box('Milk').checked, true, 'the box should tick before the server answers');
          assert.deepStrictEqual(sent, [[1, true]]);
          await rtl.act(async () => { pending[0].resolve(); });
          assert.equal(box('Milk').checked, true);
          absent(rtl.screen.queryByRole('alert', { hidden: true }));
        `,
      },
      {
        name: 'a failure rolls the item back and explains why',
        code: need('Checklist') + FROZEN + SERVER + code`
          rtl.render(h(mod.Checklist, { initial, api }));
          await user.click(box('Eggs'));
          assert.equal(box('Eggs').checked, false);
          assert.deepStrictEqual(sent, [[3, false]]);
          await rtl.act(async () => { pending[0].reject(new Error('offline')); });
          assert.equal(box('Eggs').checked, true);
          assert.equal(rtl.screen.getByRole('alert', { hidden: true }).textContent, 'Could not update Eggs: offline');
        `,
      },
      {
        name: 'one failure does not undo another success',
        code: need('Checklist') + FROZEN + SERVER + code`
          rtl.render(h(mod.Checklist, { initial, api }));
          await user.click(box('Milk'));
          await user.click(box('Bread'));
          await rtl.act(async () => { pending[1].resolve(); });
          await rtl.act(async () => { pending[0].reject(new Error('timeout')); });
          assert.equal(box('Milk').checked, false, 'Milk failed, so it goes back');
          assert.equal(box('Bread').checked, true, 'Bread was saved; the rollback must not touch it');
          assert.equal(box('Eggs').checked, true);
        `,
      },
      {
        name: 'a new click clears the previous alert',
        code: need('Checklist') + FROZEN + SERVER + code`
          rtl.render(h(mod.Checklist, { initial, api }));
          await user.click(box('Milk'));
          await rtl.act(async () => { pending[0].reject(new Error('offline')); });
          assert.ok(rtl.screen.getByRole('alert', { hidden: true }));
          await user.click(box('Bread'));
          absent(rtl.screen.queryByRole('alert', { hidden: true }));
        `,
      },
    ],
    previewEntry: `<mod.Checklist initial={${TODOS}} api={{ setDone: () => Promise.resolve() }} />`,
    hints: [
      'Apply first, then `await` the request inside `try`, and undo in `catch`.',
      'Write both the apply and the undo as functional updates that change one todo by id: `setTodos((list) => list.map(...))`.',
      'The value to restore is `todo.done` from the click, the todo as it was before you changed it.',
    ],
    explanation: code`
      The optimistic toggle changes state before the request and keeps the clicked todo's previous value in the
      handler's closure. Because both the apply and the undo are functional updates on **one** todo, overlapping
      requests cannot interfere: Bread's success stays even though Milk's earlier request fails later. The
      starter is pessimistic (nothing moves until the server answers) and its \`todos.map\` reads the list from
      the render that created the handler, a stale closure. React 19's \`useOptimistic\` gives the same effect
      with less code: the optimistic value disappears when the Action ends.
    `,
  }),
  explain({
    slug: 'explain-optimistic-rollback',
    title: 'Explain it back: rolling back safely',
    skills: ['state-management'],
    prompt: 'Your optimistic checklist restores a snapshot of the whole list when a request fails. A tester finds that a failed toggle sometimes unticks a different item that was saved. Explain why, and how to roll back safely.',
    model: 'The snapshot is the list before this toggle, so it also holds the old values of items changed afterwards. Restoring it on failure erases those newer, successful changes. Roll back only the failed item to its previous value with a functional update (or keep each pending change as its own layer), and tell the user what failed.',
    rubric: [
      ['stale-snapshot', 'Says the whole-list snapshot predates later changes, so restoring it erases them.'],
      ['per-item', 'Proposes undoing only the failed item (functional update by id) or per-change layers.'],
      ['tell-user', 'Mentions informing the user about the failure.'],
    ],
    explanation: 'This is the same reason query libraries model optimistic state as layers on top of server data rather than as snapshots.',
  }),
]);

// ---------------------------------------------------------------- Lesson 3: paginated lists

const FEED = code`
  import { useEffect, useRef, useState } from 'react';

  export function ActivityFeed({ api }) {
    const [items, setItems] = useState([]);
    const [cursor, setCursor] = useState(null);
    const [hasMore, setHasMore] = useState(true);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const busy = useRef(false);

    async function load(after) {
      if (busy.current) return;
      busy.current = true;
      setLoading(true);
      setError(null);
      try {
        const page = await api.listActivity({ after });
        setItems((old) => {
          const seen = new Set(old.map((i) => i.id));
          return [...old, ...page.items.filter((i) => !seen.has(i.id))];
        });
        setCursor(page.nextCursor);
        setHasMore(page.nextCursor !== null);
      } catch (err) {
        setError(err.message);
      } finally {
        busy.current = false;
        setLoading(false);
      }
    }

    useEffect(() => {
      load(null);
    }, []);

    return (
      <div>
        <ul aria-label="Activity">
          {items.map((i) => <li key={i.id}>{i.text}</li>)}
        </ul>
        {error ? <p role="alert">Could not load more: {error}</p> : null}
        {hasMore ? (
          <button onClick={() => load(cursor)} disabled={loading}>
            {loading ? 'Loading…' : 'Load more'}
          </button>
        ) : (
          <p>No more activity</p>
        )}
      </div>
    );
  }
`;

const PAGES = DEFER + code`
  process.on('unhandledRejection', () => {});
  const asked = [];
  const waiting = [];
  const api = { listActivity: ({ after }) => { asked.push(after); const d = defer(); waiting.push(d); return d.promise; } };
  const answer = async (items, nextCursor) => { await rtl.act(async () => { waiting.shift().resolve({ items, nextCursor }); }); };
  const texts = () => rtl.within(rtl.screen.getByRole('list', { hidden: true, name: 'Activity' })).queryAllByRole('listitem', { hidden: true }).map((li) => li.textContent);
  const P1 = [{ id: 'a1', text: 'Ada joined' }, { id: 'a2', text: 'Bo commented' }];
  const P2 = [{ id: 'a2', text: 'Bo commented' }, { id: 'a3', text: 'Cy closed #4' }];
` + '\n';

const paging = lesson('paginated-lists', 'Pagination and Load More', `
## Lists that are bigger than one response

Long lists arrive in **pages**, and the client side of pagination is state you manage: the items loaded so far, the next cursor, whether a load is running, whether there is more, and what went wrong.

**Offset pagination** (\`?offset=20&limit=10\`) is simple, but if a new item is inserted at the top between two requests, everything shifts down by one and the next page repeats an item. **Cursor pagination** (\`?after=<cursor>\`) asks for "items after this one", so inserts above the cursor cannot cause repeats. Servers still sometimes return an item twice (two writes at the same timestamp), so the client **deduplicates by id**.

### Worked example: a safe "Load more"

\`\`\`jsx
async function load(after) {
  if (busy.current) return;                  // 1. one request at a time
  busy.current = true;
  setLoading(true);
  try {
    const page = await api.listActivity({ after });
    setItems((old) => {                      // 2. append, skipping ids we have
      const seen = new Set(old.map((i) => i.id));
      return [...old, ...page.items.filter((i) => !seen.has(i.id))];
    });
    setCursor(page.nextCursor);              // 3. where the next page starts
    setHasMore(page.nextCursor !== null);
  } finally {
    busy.current = false;                    // 4. even when it fails
    setLoading(false);
  }
}
\`\`\`

1. Clicks and scroll events fire faster than responses arrive. A ref flips synchronously, so a second call in the same tick is ignored; \`disabled={loading}\` on the button covers the next renders.
2. The functional update appends to the latest list, and the \`Set\` drops repeats.
3. \`nextCursor: null\` means the end: hide the button and say so.
4. \`finally\` resets the flags, so a failed load can be retried.

With TanStack Query the same state lives in \`useInfiniteQuery\` (\`fetchNextPage\`, \`hasNextPage\`, \`isFetchingNextPage\`), and on invalidation it refetches the loaded pages in order, each with the cursor from the fresh previous page.

### Common mistakes

- No in-flight guard, so a double click requests the same page twice and appends it twice.
- Advancing an offset by 1 instead of by the number of items received.
- Forgetting the end condition, so the button keeps fetching empty pages.
- Replacing the list with each new page instead of appending to it.
`, [
  quiz({
    slug: 'quiz-offset-vs-cursor',
    prompt: 'A feed loads 10 posts per page with offsets. Between loading page 1 and page 2, someone publishes a new post at the top. What does page 2 (`offset=10`) show?',
    options: [
      'Its first post repeats the last post of page 1',
      'Exactly the next 10 posts in order, with nothing repeated or skipped',
      'One post is skipped, so the user never sees it',
      'An error, because offsets are not allowed to move',
    ],
    answer: 0,
    hints: ['Everything shifted down by one position.'],
    explanation: 'The new post pushed every item down one place, so the post that was at position 10 (the last on page 1) is now at position 11, the first item of `offset=10`. A cursor (`after=<last id>`) asks for items after a specific post, which is immune to inserts above it.',
    skills: ['pagination'],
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
    skills: ['pagination'],
  }),
  stepsEx({
    slug: 'worked-load-more',
    title: 'Load more, step by step',
    tier: 'core',
    prompt: 'A feed component mounts and loads page 1 with `after: null`. It gets ids `[a1, a2]` and `nextCursor: "c2"`. Follow what happens next.',
    steps: [
      { text: 'Page 1 is on screen and the **Load more** button is enabled. The user double-clicks it.',
        question: 'With an in-flight guard, how many requests does the double click send?', options: ['One, with `after: "c2"`', 'Two, both with `after: "c2"`', 'Two: `"c2"` and then `null`'], answer: 0 },
      { text: 'The first click sets the guard and disables the button; the second click does nothing. One request with the saved cursor `"c2"` goes out.',
        question: 'Page 2 returns `[a2, a3]` and `nextCursor: null`. What is the list now?', options: ['`a1, a2, a2, a3`', '`a1, a2, a3`', '`a2, a3`'], answer: 1 },
      { text: 'Appending with a `Set` of known ids skips the repeated `a2`, so the list is `a1, a2, a3`. Replacing instead of appending would lose `a1`.',
        question: 'What should replace the button?', options: ['The button, still enabled', 'A **No more activity** note', 'A spinner, until the user scrolls again'], answer: 1 },
      { text: '`nextCursor: null` is the server saying "that was the last page". Hide the button and tell the user the list is complete.' },
    ],
    hints: ['Track three things: the items, the cursor, and whether a request is running.'],
    explanation: 'A load-more list is a small state machine: idle, loading, failed or finished. Guarding against concurrent loads, appending with dedupe and respecting the end cursor cover the bugs users actually hit.',
    skills: ['pagination', 'state-management'],
  }),
  spotEx({
    slug: 'spot-replace-page',
    title: 'Load more hides the first page',
    prompt: 'After clicking **Load more**, the feed shows only the new page; everything loaded before disappears. Click the buggy line.',
    code: code`
      async function loadMore() {
        if (loading) return;
        setLoading(true);
        try {
          const page = await api.listActivity({ after: cursor });
          setItems(page.items);
          setCursor(page.nextCursor);
        } finally {
          setLoading(false);
        }
      }`,
    bugLines: [6],
    hints: ['What should the list contain after the second page arrives?'],
    explanation: 'Line 6 replaces the list with the new page instead of appending to it. Use a functional update that keeps the old items and adds the new ones (skipping ids already present): `setItems((old) => [...old, ...page.items.filter(...)])`.',
    skills: ['debugging', 'pagination'],
  }),
  core({
    slug: 'activity-feed-load-more',
    title: 'A cursor-paginated feed with Load more',
    skills: ['pagination', 'async-control-flow'],
    prompt: code`
      Real React 18. Export \`ActivityFeed({ api })\`. \`api.listActivity({ after })\` resolves to
      \`{ items: [{ id, text }], nextCursor }\`, where \`nextCursor\` is \`null\` on the last page.

      - On mount, load the first page with \`after: null\`.
      - Render \`<ul aria-label="Activity">\` with one \`<li>\` per item (its \`text\`).
      - A **Load more** button loads the next page with the saved cursor and **appends** it, skipping items
        whose \`id\` is already shown. While a load runs, the button reads **Loading…** and is disabled, and a
        second click sends nothing.
      - When \`nextCursor\` is \`null\`, the button is replaced by \`<p>No more activity</p>\`.
      - A failed load shows \`<p role="alert">Could not load more: {message}</p>\` and leaves the button usable,
        so the user can retry.

      The starter replaces the list on every load and has no guard.
    `,
    starter: code`
      import { useEffect, useState } from 'react';

      export function ActivityFeed({ api }) {
        const [items, setItems] = useState([]);
        const [cursor, setCursor] = useState(null);

        async function load(after) {
          const page = await api.listActivity({ after });
          setItems(page.items);
          setCursor(page.nextCursor);
        }

        useEffect(() => {
          load(null);
        }, []);

        return (
          <div>
            <ul aria-label="Activity">
              {items.map((i) => <li key={i.id}>{i.text}</li>)}
            </ul>
            <button onClick={() => load(cursor)}>Load more</button>
          </div>
        );
      }
    `,
    solution: FEED,
    tests: [
      {
        name: 'loads the first page on mount',
        code: need('ActivityFeed') + PAGES + code`
          rtl.render(h(mod.ActivityFeed, { api }));
          assert.deepStrictEqual(asked, [null]);
          await answer(P1, 'c2');
          assert.deepStrictEqual(texts(), ['Ada joined', 'Bo commented']);
        `,
      },
      {
        name: 'Load more appends the next page without repeats',
        code: need('ActivityFeed') + PAGES + code`
          rtl.render(h(mod.ActivityFeed, { api }));
          await answer(P1, 'c2');
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Load more' }));
          assert.deepStrictEqual(asked, [null, 'c2']);
          await answer(P2, 'c3');
          assert.deepStrictEqual(texts(), ['Ada joined', 'Bo commented', 'Cy closed #4']);
        `,
      },
      {
        name: 'a double click sends one request, and the button shows the load',
        code: need('ActivityFeed') + PAGES + code`
          rtl.render(h(mod.ActivityFeed, { api }));
          await answer(P1, 'c2');
          await user.dblClick(rtl.screen.getByRole('button', { hidden: true, name: 'Load more' }));
          assert.deepStrictEqual(asked, [null, 'c2'], 'only one request per page');
          const busy = rtl.screen.getByRole('button', { hidden: true, name: 'Loading…' });
          assert.equal(busy.disabled, true);
          await answer(P2, 'c3');
          assert.equal(rtl.screen.getByRole('button', { hidden: true, name: 'Load more' }).disabled, false);
        `,
      },
      {
        name: 'the last page replaces the button with an end note',
        code: need('ActivityFeed') + PAGES + code`
          rtl.render(h(mod.ActivityFeed, { api }));
          await answer(P1, 'c2');
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Load more' }));
          await answer(P2, null);
          assert.ok(rtl.screen.getByText('No more activity'));
          absent(rtl.screen.queryByRole('button', { hidden: true, name: 'Load more' }));
        `,
      },
      {
        name: 'a failed load can be retried with the same cursor',
        code: need('ActivityFeed') + PAGES + code`
          rtl.render(h(mod.ActivityFeed, { api }));
          await answer(P1, 'c2');
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Load more' }));
          await rtl.act(async () => { waiting.shift().reject(new Error('503')); });
          assert.equal(rtl.screen.getByRole('alert', { hidden: true }).textContent, 'Could not load more: 503');
          assert.deepStrictEqual(texts(), ['Ada joined', 'Bo commented']);
          await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Load more' }));
          assert.deepStrictEqual(asked, [null, 'c2', 'c2']);
          await answer(P2, null);
          absent(rtl.screen.queryByRole('alert', { hidden: true }));
          assert.deepStrictEqual(texts(), ['Ada joined', 'Bo commented', 'Cy closed #4']);
        `,
      },
    ],
    previewEntry: `<mod.ActivityFeed api={{ listActivity: ({ after }) => Promise.resolve(after ? { items: [{ id: 'a3', text: 'Cy closed #4' }], nextCursor: null } : { items: [{ id: 'a1', text: 'Ada joined' }, { id: 'a2', text: 'Bo commented' }], nextCursor: 'c2' }) }} />`,
    hints: [
      'State: the items, the next cursor, `hasMore`, `loading` and `error`. A `useRef` flag blocks a second call in the same tick.',
      'Append with a functional update and a `Set` of the ids you already have.',
      'Reset the flags in `finally`, so a failure leaves the button usable; show the end note when `nextCursor` is `null`.',
    ],
    explanation: code`
      Each load reads the saved cursor, appends only unseen ids, and records the next cursor; \`null\` ends the
      list. The ref guard is checked and set synchronously, so the second click of a double click returns before
      any request, and \`disabled={loading}\` keeps later clicks out until the response arrives. \`finally\`
      clears the flags whether the request worked or not, which is what makes **retry** possible. The starter
      shows the two most common bugs: it replaces instead of appending, and it has no in-flight guard, so a
      double click requests (and would append) the same page twice.
    `,
  }),
  explain({
    slug: 'explain-load-more-guard',
    title: 'Explain it back: guarding Load more',
    skills: ['pagination'],
    prompt: 'A feed\'s Load more button sometimes shows the same page twice after a fast double click. Explain why that happens, and the two pieces of state that prevent it.',
    model: 'Both clicks happen before the first response arrives, so both read the same saved cursor and request the same page, and both responses get appended. An in-flight flag (a ref set synchronously, plus a disabled button) turns the second click into a no-op, and deduplicating by id while appending drops any repeats the server still sends.',
    rubric: [
      ['same-cursor', 'Says both clicks fire before the response, so they use the same cursor and fetch the same page.'],
      ['in-flight-guard', 'Names an in-flight guard (ref or loading flag, disabled button) that blocks the second request.'],
      ['dedupe', 'Mentions deduplicating by id when appending.'],
    ],
    explanation: 'The same guard pattern applies to any action that should not run twice at once: submit buttons, infinite scroll triggers, retries.',
  }),
]);

export default module_('server-state', 'Server State in Components', [queryKeys, optimistic, paging]);
