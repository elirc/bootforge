// Round 2 pass for react-patterns (agent c06): retrieval openers and tags (owner rule; the five ideas taught once
// now come back in a later module), typed twins that retrieve react-ts ideas, explain-backs and a real store item
// for the ported state-kinds lessons, one new-format core item per module (r2-formats.mjs), and extra tests for the
// weak-test findings. Applied to the built course spec after withReal.
import { quiz, outputEx, componentEx, retrieve, code } from '../_lib.mjs';
import { need, explain } from './real.mjs';
import formats from './r2-formats.mjs';
import { TWINS } from './r2-twins.mjs';

const q = (ideaId, spec) => retrieve(ideaId, quiz({ difficulty: 1, ...spec }));

const OPENERS = {
  'hook-slots': [
    retrieve('react-state/state-mechanics/state-is-a-snapshot', outputEx({
      slug: 'output-retrieve-snapshot',
      title: 'A handler reads its own render',
      code: code`
        const renders = [];
        function Counter(count) {
          const onClick = () => count + 1;
          renders.push(onClick);
          return count;
        }
        Counter(0);
        Counter(1);
        console.log(renders[0](), renders[1]());
      `,
      skills: ['closures'],
      hints: ['Each call of `Counter` has its own `count`.'],
      explanation:
        'Each render is a call with its own `count`, and the handler made in that call keeps it: 1 and 2. Course 13 called this "state is a snapshot". Hooks add the missing piece: React keeps the state between those calls in slots, matched by call order.',
    })),
  ],
  'custom-hooks': [
    q('react-state/effects-and-data/cleanup-everything', {
      slug: 'quiz-retrieve-cleanup',
      title: 'What the cleanup must undo',
      prompt: 'From course 13: an effect runs `const id = setInterval(tick, 1000)` and subscribes with `socket.on(\'msg\', onMsg)`. What should its cleanup do?',
      options: [
        'Clear the interval and remove the `msg` listener: undo each setup step',
        'Nothing: React clears timers and listeners when the component unmounts',
        'Clear the interval only; event listeners are removed with the component',
        'Set a `cancelled` flag, so the next tick and message are ignored',
      ],
      answer: 0,
      skills: ['react-rendering'],
      hints: ['Who created the timer and the listener?'],
      explanation:
        'React knows nothing about the timer or the socket, so the cleanup undoes exactly what the setup did. A flag alone leaves the timer running and the listener attached. Custom hooks wrap these effects, so the same rule travels with them.',
    }),
  ],
  'context-lookup': [
    q('react-patterns/hook-runtime/call-order', {
      slug: 'quiz-retrieve-hook-order',
      title: 'A context read behind a condition',
      prompt: 'From the Hook Runtime module: `function Price({ show }) { if (!show) return null; const currency = useContext(CurrencyContext); ... }`. What goes wrong when `show` flips?',
      options: [
        'Nothing, because `useContext` is a lookup and does not use a hook slot',
        'Some renders skip the hook, so later hooks land in the wrong slots',
        'React throws only in production, where hook checks are stricter',
        'The context value is cached from the first render and never updates',
      ],
      answer: 1,
      skills: ['react-rendering'],
      hints: ['Count the hook calls in each render.'],
      explanation:
        'Every hook, `useContext` included, must run on every render in the same order. The early return skips it on some renders, so later hooks shift to the wrong slots (React warns "Rendered fewer hooks than expected"). Read the context first, then return.',
    }),
  ],
  'provider-design': [
    q('react-state/effects-and-data/lift-shared-state', {
      slug: 'quiz-retrieve-lift-state',
      title: 'Lift first, context second',
      prompt: 'From course 13: a `CartBadge` in the header and a `CartPage` both need the cart. What is the first design to reach for, before a context provider?',
      options: [
        'Lift the cart to their closest common parent and pass it down as props',
        'Give each component its own `useState` and sync them in an effect',
        'Keep the cart in a module-level variable that both components import',
        'Store it in `localStorage` and have both components read it on render',
      ],
      answer: 0,
      skills: ['state-management'],
      hints: ['Where does shared state live in plain React?'],
      explanation:
        'One owner (the closest common parent) and props down, callbacks up is the base design. Context is for when that parent is far away and many layers would only pass the props through. Two synced copies drift, and a module variable or storage never triggers a render.',
    }),
  ],
  'state-taxonomy': [
    q('react-state/app-patterns/url-holds-navigable-state', {
      slug: 'quiz-retrieve-url-state',
      title: 'Which state belongs in the URL?',
      prompt: 'From course 13: a task list has a search box, a status filter, a "compact rows" toggle and an open/closed menu. Which belong in the URL?',
      options: [
        'The search text and the status filter, which a link should restore',
        'All four, so a reload restores the whole screen',
        'Only the menu state, since it changes most often',
        'None: the URL is for routes, and state lives in components',
      ],
      answer: 0,
      skills: ['state-management'],
      hints: ['What should survive a shared link or the Back button?'],
      explanation:
        'Search and filter define what the user is looking at, so a link or Back should restore them. A display preference and an open menu are local UI state; putting them in the URL pollutes history.',
    }),
    q('react-patterns/component-apis/compound-components', {
      slug: 'quiz-retrieve-compound-state',
      title: 'Where the selected tab lives',
      prompt: 'From the Component APIs module: in compound `<Tabs>`, `<Tab>` and `<TabPanel>`, which kind of state is the selected tab, and where does it live?',
      options: [
        'Shared client state, owned by `Tabs` and passed by context',
        'Local state inside every `Tab`, synced with its siblings on click',
        'Server state, refetched whenever the selected tab changes',
        'URL state, because each `TabPanel` reads it from the query string',
      ],
      answer: 0,
      skills: ['state-management'],
      hints: ['How many components read it, and who is their common parent?'],
      explanation:
        'Several parts need one value, so it lives in their common parent (`Tabs`) and context passes it down without prop drilling. That is the colocation rule from this lesson. It can move to the URL when tabs must be shareable, but then `Tabs` becomes controlled.',
    }),
  ],
  'normalized-state': [
    q('react-ts/typed-logic/type-api-at-boundary', {
      slug: 'quiz-retrieve-boundary-mapper',
      title: 'Where to normalize',
      prompt: 'From course 14: the API returns posts with nested authors. Where should the app turn that into `{ byId, allIds }` tables?',
      options: [
        'Once, where the response arrives, next to the DTO mapper',
        'In every component that reads posts, so each takes only what it needs',
        'In the server, so the client never sees nested data at all',
        'In a `useEffect` that rewrites the cached response after each render',
      ],
      answer: 0,
      skills: ['data-transformation'],
      hints: ['How many places should know the wire format?'],
      explanation:
        'The wire format is decided by the server; the store shape is decided by the UI. One function at the fetch boundary converts between them, as the DTO mapper does. Components then read tables by id and never see the nesting.',
    }),
  ],
  'mini-store': [
    q('react-state/state-mechanics/reducers-describe-events', {
      slug: 'quiz-retrieve-reducer-events',
      title: 'What the action describes',
      prompt: 'From course 13: which action is the better fit for a reducer?',
      options: [
        '`{ type: \'itemAdded\', item }`: it says what happened',
        '`{ type: \'setItems\', items: [...items, item] }`: the caller computes the result',
        '`{ type: \'fetchAndAdd\', url }`: the reducer loads the item itself',
        '`{ type: \'update\', path: \'items\', value }`: one action for every change',
      ],
      answer: 0,
      skills: ['reducers'],
      hints: ['Which one keeps the logic in the reducer and the reducer pure?'],
      explanation:
        'Actions describe events; the reducer decides the next state. `setItems` moves the logic to every caller, a generic `update` hides intent, and fetching inside a reducer breaks purity. A store is the same reducer with a subscription list.',
    }),
  ],
  selectors: [
    q('react-state/state-mechanics/compute-dont-store', {
      slug: 'quiz-retrieve-compute',
      title: 'Store the total?',
      prompt: 'From course 13: a store holds `items`. A teammate adds `total` to the state and updates it in every reducer case. What is wrong?',
      options: [
        'It can be computed from `items`, so a stored copy can disagree with them',
        'Numbers cannot be stored in a reducer state without a middleware',
        'Nothing; storing derived values is required for selectors to work',
        'It must be stored, but in `localStorage` rather than the store',
      ],
      answer: 0,
      skills: ['state-management'],
      hints: ['What happens when a new reducer case forgets to update it?'],
      explanation:
        'Derived values belong in selectors: computed from the minimal state when read. A stored total is one more thing every reducer case must keep in sync, and the first one that forgets shows a wrong number.',
    }),
    q('react-patterns/render-performance/measure-then-memo', {
      slug: 'quiz-retrieve-measure',
      title: 'Memoize this selector?',
      prompt: 'From the Render Performance module: `selectOpenCount = (s) => s.todos.filter((t) => !t.done).length` runs on every store change. When should you memoize it?',
      options: [
        'When profiling shows a real cost, or it builds fresh objects or arrays',
        'Always: every selector should be wrapped in a memoizer by default',
        'Never: React memoizes every function passed to a hook automatically',
        'Only in production builds, where the profiler is turned off',
      ],
      answer: 0,
      skills: ['memoization'],
      hints: ['It returns a number. What does a number compare as?'],
      explanation:
        'A count is a primitive, so subscribers compare it by value and nothing re-renders needlessly; memoizing a cheap filter buys nothing. Memoize when measuring shows the work matters, or when a selector builds a new array or object each time and defeats the equality check.',
    }),
  ],
  'query-cache': [
    q('react-state/app-patterns/server-state-is-a-cache', {
      slug: 'quiz-retrieve-server-cache',
      title: 'Why a cache, not useState',
      prompt: 'From course 13: why does server state belong in a query cache instead of each screen\'s `useState`?',
      options: [
        'It is an aging copy: one shared entry per key, refreshed when stale',
        'Because `useState` cannot hold arrays larger than a few hundred items',
        'Because a cache keeps the data on the server, so nothing is copied',
        'Because `useState` resets on every render, losing the fetched data',
      ],
      answer: 0,
      skills: ['caching'],
      hints: ['What happens to two screens that each fetched the same list?'],
      explanation:
        'The data belongs to the server and can change behind your back. A cache keyed by query gives every screen the same entry, knows how old it is, and can be invalidated after a write. Per-screen copies duplicate requests and disagree.',
    }),
  ],
  'optimistic-updates': [
    q('fullstack-crud/integration/optimistic-then-reconcile', {
      slug: 'quiz-retrieve-reconcile',
      title: 'After the optimistic write',
      prompt: 'From course 15: the UI has already shown a renamed task before the server answered. The server replies **409** (someone else changed it). What should the client do?',
      options: [
        'Roll back (or refetch) and tell the user the rename failed',
        'Keep the new name, because the user has already seen it succeed',
        'Retry the same request until the server finally accepts it',
        'Reload the page so the server state wins everywhere',
      ],
      answer: 0,
      skills: ['state-management'],
      hints: ['Which version is true now?'],
      explanation:
        'An optimistic write is a guess. When the server disagrees, the client reconciles: restore the snapshot or refetch, and say what happened. Retrying a 409 repeats the conflict, and a reload throws away everything else on the page.',
    }),
  ],
  'paginated-lists': [
    q('fullstack-crud/api-patterns/cursor-over-offset', {
      slug: 'quiz-retrieve-cursor',
      title: 'Offset pages under inserts',
      prompt: 'From course 15: the feed loads page 2 with `?offset=20&limit=20` right after 3 new items were added at the top. What does the user see?',
      options: [
        'Three items from page 1 again, because every row shifted down by 3',
        'Three items skipped, because the server drops rows added since page 1',
        'Exactly the next 20 items, because offsets are stable',
        'An error, because the total count changed since page 1',
      ],
      answer: 0,
      skills: ['pagination'],
      hints: ['Where are the old rows 18 to 20 now?'],
      explanation:
        'New rows at the top push everything down, so offset 20 now starts at the old row 17: duplicates. A cursor (the last id or sort key seen) asks for "after this row" and is not affected. The client side of that is merging pages by id, below.',
    }),
  ],
  'actions-forms': [
    q('react-state/app-patterns/actions-and-optimistic', {
      slug: 'quiz-retrieve-action-state',
      title: 'useActionState in one line',
      prompt: 'From course 13: what does `useActionState(action, initialState)` give a form?',
      options: [
        'The last returned state, a form action for `<form action>`, a pending flag',
        'A controlled value and onChange for every input in the form',
        'A mutation object with `mutate`, `isPending` and automatic retries',
        'A server-side session that keeps the form state between page loads',
      ],
      answer: 0,
      skills: ['react-rendering'],
      hints: ['What does the hook return as an array?'],
      explanation:
        '`[state, formAction, isPending]`: the action runs with `(prevState, formData)` and its return value becomes `state`. Inputs can stay uncontrolled, and the pending flag disables the button. This lesson builds the same lifecycle on React 18.',
    }),
    q('react-patterns/state-kinds/pure-reducers-effects-at-edges', {
      slug: 'quiz-retrieve-pure-edges',
      title: 'Where the save goes',
      prompt: 'From the Client State module: an action for `useActionState` validates the form, saves it to the server and returns the next state. How do you keep the testable part pure?',
      options: [
        'Keep the next-state logic in a pure function; save afterwards',
        'Move the save into the reducer, so one function holds all the logic',
        'Do the save in render, so the state is always up to date',
        'Wrap the whole action in `useMemo` so it runs only once',
      ],
      answer: 0,
      skills: ['reducers'],
      hints: ['Which part needs the network, and which does not?'],
      explanation:
        'The decision (is it valid, what is the next state) is a pure function you can test with plain values; the save is a side effect at the edge. The action is the edge: it calls the pure part, then the server. A reducer that fetches, or a save during render, breaks both.',
    }),
  ],
};

/** Practice lab: the last module, so it can retrieve the final module's idea. */
const LAB = {
  'spot-the-bug': [
    q('react-patterns/react-19-server/server-client-boundary', {
      slug: 'quiz-retrieve-client-boundary',
      title: 'A click handler in a Server Component',
      prompt: 'From the React 19 module: `export default async function TaskPage() { const tasks = await db.tasks.list(); return <TaskList tasks={tasks} onSelect={(id) => select(id)} /> }` in a Server Component, with `TaskList` marked `\'use client\'`. What is wrong?',
      options: [
        'A function prop cannot cross the boundary; move the handler client-side',
        'A Server Component cannot be `async`, so `await db.tasks.list()` fails',
        'Client components cannot receive arrays from the server, only strings',
        'Nothing: React serializes the arrow function and runs it on the server',
      ],
      answer: 0,
      skills: ['react-rendering'],
      hints: ['What can be serialized and sent to the browser?'],
      explanation:
        'Props from a Server Component to a client component must be serializable: data, not functions (Server Functions marked "use server" are the exception). Keep `onSelect` inside `TaskList`, which runs in the browser. Async Server Components and arrays of plain data are fine.',
    }),
  ],
};

/** Existing items that already retrieve an earlier idea: tagged, tiers unchanged. */
const TAG = {
  'custom-hooks': { 'use-previous': 'react-state/effects-and-data/refs-hold-without-render' },
  'compound-components': { 'roving-focus': 'react-state/effects-and-data/focus-after-change' },
  'state-taxonomy': { 'quiz-server-state': 'react-state/app-patterns/server-state-is-a-cache' },
  'memo-rules': { 'worked-index-keys': 'react-fundamentals/lists-and-state-concepts/stable-keys' },
};

const RECAP = {
  'hook-slots': '> **Retrieve from course 13.** Each render is a call with its own state values, a snapshot ([useState semantics](/lesson/react-state/state-mechanics/usestate-semantics)). This lesson shows where React keeps those values between calls.',
  'custom-hooks': '> **Retrieve from course 13.** Every effect setup has a cleanup that undoes it ([Cleanup and lifecycle](/lesson/react-state/effects-and-data/cleanup-and-lifecycle)). A custom hook packages that pair so callers cannot forget it.',
  'context-lookup': '> **Retrieve from the Hook Runtime module.** Hooks run in the same order on every render ([Slots and call order](/lesson/react-patterns/hook-runtime/hook-slots)); `useContext` is a hook too.',
  'provider-design': '> **Retrieve from course 13.** Shared state lives in the closest common parent, passed down as props ([Lifting state up](/lesson/react-state/effects-and-data/lifting-state)). A provider is that parent when the readers are far apart.',
  'state-taxonomy': '> **Retrieve from course 13 and the Component APIs module.** View settings a link should restore live in the URL ([Routing basics](/lesson/react-state/app-patterns/routing-basics)), and compound components share one owner\'s state through context ([Compound components](/lesson/react-patterns/component-apis/compound-components)). This lesson names every kind of state and where it lives.',
  'normalized-state': '> **Retrieve from course 14.** The wire shape is converted once at the fetch boundary ([API data types](/lesson/react-ts/typed-logic/api-data-types)). Normalizing is one more step of that conversion.',
  'mini-store': '> **Retrieve from course 13.** A reducer turns an event into the next state and stays pure ([Thinking in reducers](/lesson/react-state/state-mechanics/reducers)). A store is that reducer plus a list of subscribers.',
  selectors: '> **Retrieve from course 13 and the Render Performance module.** Derived values are computed, not stored ([Derived state](/lesson/react-state/state-mechanics/derived-state)), and memoizing pays only where measuring shows it does ([Memo, keys and the Compiler](/lesson/react-patterns/render-performance/memo-rules)).',
  'query-cache': '> **Retrieve from course 13.** Server state is a cached copy keyed by its query, refreshed after writes ([Server state and TanStack Query](/lesson/react-state/app-patterns/server-state-queries)). Here you build that cache\'s client side.',
  'optimistic-updates': '> **Retrieve from course 15.** An optimistic change is applied locally first, then reconciled with the server response or rolled back ([Optimistic UI sync](/lesson/fullstack-crud/integration/optimistic-ui-sync)). This lesson builds the client side on a query cache.',
  'paginated-lists': '> **Retrieve from course 15.** Cursor pagination asks for rows after the last one seen, so inserts do not shift pages ([Pagination](/lesson/fullstack-crud/api-patterns/pagination)). This lesson is the client half: merging pages by id.',
  'actions-forms': '> **Retrieve from course 13 and the Client State module.** `useActionState` runs `(prevState, formData)` and keeps the result ([React 19 actions](/lesson/react-state/app-patterns/react-19-actions)), and the testable logic stays pure while the save happens at the edge ([A mini store](/lesson/react-patterns/state-kinds/mini-store)).',
};

// ---------------------------------------------------------------- state-kinds: explain-backs and the real store item

const STORE_PRE = `const createStore = (reducer, initial) => { let state = initial; const listeners = new Set(); return { getState: () => state, dispatch(a) { state = reducer(state, a); for (const l of [...listeners]) l(); }, subscribe(l) { listeners.add(l); return () => listeners.delete(l); }, listenerCount: () => listeners.size }; };
const reducer = (s, a) => a.type === 'toggle' ? { ...s, todos: s.todos.map((t) => (t.id === a.id ? { ...t, done: !t.done } : t)) } : a.type === 'theme' ? { ...s, theme: a.theme } : s;
const initial = { theme: 'light', todos: [{ id: 1, title: 'Write', done: false }, { id: 2, title: 'Ship', done: false }, { id: 3, title: 'Rest', done: true }] };
`;

const useStoreItem = componentEx({
  slug: 'use-store-selector',
  title: 'Subscribe to a store with useSyncExternalStore',
  tier: 'core',
  difficulty: 2,
  skills: ['state-management', 'react-rendering'],
  prompt: code`
    Real React 18. A store from this lesson (\`getState\`, \`dispatch\`, \`subscribe\` returning an unsubscribe) holds
    \`{ theme, todos }\`. Write:

    - \`useStore(store, selector)\`: returns \`selector(store.getState())\` and re-renders when that selected value
      changes. Use \`useSyncExternalStore(store.subscribe, () => selector(store.getState()))\`.
    - \`OpenCount({ store, onRender })\`: selects the number of todos that are not done, calls \`onRender()\` (if given)
      on every render, and shows \`<p>{n} open</p>\`.
    - \`ThemeLabel({ store })\`: selects \`theme\` and shows \`<p>Theme: {theme}</p>\`.

    A theme change must **not** re-render \`OpenCount\`: select a number, not the filtered list itself. The starter copies the
    state into \`useState\` once and never updates.
  `,
  starter: code`
    import { useState } from 'react';

    export function useStore(store, selector) {
      const [value] = useState(() => selector(store.getState()));
      return value;
    }

    export function OpenCount({ store, onRender }) {
      const open = useStore(store, (s) => s.todos.filter((t) => !t.done));
      onRender?.();
      return <p>{open.length} open</p>;
    }

    export function ThemeLabel({ store }) {
      const theme = useStore(store, (s) => s.theme);
      return <p>Theme: {theme}</p>;
    }
  `,
  solution: code`
    import { useSyncExternalStore } from 'react';

    export function useStore(store, selector) {
      return useSyncExternalStore(store.subscribe, () => selector(store.getState()));
    }

    export function OpenCount({ store, onRender }) {
      const open = useStore(store, (s) => s.todos.filter((t) => !t.done).length);
      onRender?.();
      return <p>{open} open</p>;
    }

    export function ThemeLabel({ store }) {
      const theme = useStore(store, (s) => s.theme);
      return <p>Theme: {theme}</p>;
    }
  `,
  tests: [
    {
      name: 'shows the open count and follows dispatches',
      code: need('OpenCount') + STORE_PRE + code`
        const store = createStore(reducer, initial);
        rtl.render(h(mod.OpenCount, { store }));
        assert.ok(rtl.screen.getByText('2 open'));
        await rtl.act(async () => { store.dispatch({ type: 'toggle', id: 1 }); });
        assert.ok(rtl.screen.getByText('1 open'));
      `,
    },
    {
      name: 'a theme change re-renders ThemeLabel but not OpenCount',
      code: need('OpenCount') + STORE_PRE + code`
        const store = createStore(reducer, initial);
        let renders = 0;
        rtl.render(h('div', null, h(mod.OpenCount, { store, onRender: () => { renders += 1; } }), h(mod.ThemeLabel, { store })));
        const before = renders;
        await rtl.act(async () => { store.dispatch({ type: 'theme', theme: 'dark' }); });
        assert.ok(rtl.screen.getByText('Theme: dark'));
        assert.equal(renders, before, 'OpenCount re-rendered although its selected value did not change');
      `,
    },
    {
      name: 'unmounting unsubscribes',
      code: need('OpenCount') + STORE_PRE + code`
        const store = createStore(reducer, initial);
        const view = rtl.render(h(mod.OpenCount, { store }));
        assert.ok(store.listenerCount() >= 1, 'subscribe to the store');
        view.unmount();
        assert.equal(store.listenerCount(), 0, 'the subscription must be removed on unmount');
      `,
    },
  ],
  previewEntry: '<mod.ThemeLabel store={{ getState: () => ({ theme: "light", todos: [] }), subscribe: () => () => {} }} />',
  hints: [
    '`useSyncExternalStore(subscribe, getSnapshot)` re-renders only when `getSnapshot()` returns a different value (`Object.is`).',
    'A `filter` returns a new array every time, so it always looks different. Return its `length` instead.',
    '`store.subscribe` already returns the unsubscribe function React needs.',
  ],
  explanation:
    'useSyncExternalStore is how React reads a store that lives outside it: subscribe for changes, read a snapshot, compare snapshots with `Object.is`. Selecting a primitive (or a memoized object) is what keeps unrelated changes from re-rendering a component. Redux, Zustand and TanStack Query all build on this hook.',
});

const STATE_KINDS_EXPLAIN = {
  'state-taxonomy': explain({
    slug: 'explain-state-placement',
    title: 'Explain it: where each kind of state lives',
    prompt: 'Explain how you decide where a piece of state lives: local, shared client, URL or a server cache.',
    model: 'I ask who owns the truth. Data from the server is a copy that ages, so it goes in a query cache. Anything a link or Back should restore goes in the URL. The rest is client state, kept in the lowest component that needs it, or lifted to the common parent when several do.',
    rubric: [
      ['server', 'Server data goes in a cache because it is a copy that can go stale.'],
      ['url', 'State a link, reload or Back should restore goes in the URL.'],
      ['colocate', 'Client state is kept as low as possible and lifted only to the closest common parent of its readers.'],
    ],
    explanation: 'Placing state by owner prevents the two classic bugs: copies of server data that stop updating, and global state that every component has to care about.',
    skills: ['state-management'],
  }),
  'normalized-state': explain({
    slug: 'explain-normalize',
    title: 'Explain it: tables by id',
    prompt: 'Explain why a client store keeps entities in tables keyed by id (`byId` plus `allIds`) instead of nested arrays from the API.',
    model: 'Nested responses copy the same user into every post, so an update must find and change every copy, and some get missed. In tables by id each entity is stored once and others refer to it by id. An update touches one entry, lookups are direct, and allIds keeps the order.',
    rubric: [
      ['one-copy', 'Each entity is stored once, so an update cannot leave stale copies behind.'],
      ['lookup', 'Lookups and updates by id are direct instead of searching nested arrays.'],
      ['order', 'Mentions that `allIds` (or a list of ids) keeps the display order.'],
    ],
    explanation: 'Normalized state is a small database in memory: one row per entity, references by id, and selectors that join them for display.',
    skills: ['state-management', 'data-transformation'],
  }),
  'mini-store': explain({
    slug: 'explain-store-purity',
    title: 'Explain it: a pure reducer, effects at the edges',
    prompt: 'Explain why a store\'s reducer must stay pure, and where side effects such as saving to the server go instead.',
    model: 'Every change goes through the reducer, so if it is pure the same state and action always give the same result: it can be tested, replayed for undo, and logged. A fetch or a localStorage write inside it would run on every replay. Side effects go at the edges: the event handler, an effect, or middleware.',
    rubric: [
      ['pure', 'A pure reducer gives the same result for the same state and action, so it can be tested and replayed (undo, logging).'],
      ['edges', 'Side effects belong in handlers, effects or middleware around `dispatch`, not in the reducer.'],
    ],
    explanation: 'Purity is what makes a store more than a global variable: changes become a list of events you can inspect, undo and test.',
    skills: ['reducers', 'state-management'],
  }),
  selectors: explain({
    slug: 'explain-selector-equality',
    title: 'Explain it: why the selector returns a number',
    prompt: 'Explain why `OpenCount` selects `todos.filter(...).length` rather than the filtered array, and when a selector needs memoizing.',
    model: 'useSyncExternalStore re-renders when the selected value is not Object.is-equal to the last one. A filtered array is new on every store change, so the component would re-render for unrelated actions. A number compares by value. Memoize a selector when it must return an object or array, or measuring shows it is slow.',
    rubric: [
      ['equality', 'The hook compares the selected value with `Object.is` and re-renders when it differs.'],
      ['new-array', 'A `filter` returns a new array every time, so it always looks changed; a number compares by value.'],
      ['memo', 'Memoize when the selector must return an object or array, or when measuring shows the work is costly.'],
    ],
    explanation: 'A selector is both a query and an equality contract: what it returns decides how often its component renders.',
    skills: ['memoization', 'state-management'],
  }),
};

const ADDED = {
  ...Object.fromEntries(Object.entries(formats).map(([lesson, items]) => [lesson, [...items]])),
};
for (const [lesson, item] of Object.entries(STATE_KINDS_EXPLAIN)) ADDED[lesson] = [...(ADDED[lesson] ?? []), item];
ADDED.selectors = [useStoreItem, ...(ADDED.selectors ?? [])];
for (const [lesson, items] of Object.entries(TWINS)) ADDED[lesson] = [...(ADDED[lesson] ?? []), ...items];

/** Code items that must be marked core because the lesson also gains an author-marked review. */
const CORE = { 'mini-store': ['create-store'] };

// ---------------------------------------------------------------- extra tests

const runtimeOf = (ex) => {
  const code = ex.tests[0].code;
  const cut = code.lastIndexOf('const h = mount(');
  if (cut < 0) throw new Error(`react-patterns r2: no runtime prelude in ${ex.id}`);
  return code.slice(0, cut);
};
const queryPreludeOf = (ex) => {
  const code = ex.tests[0].code;
  const cut = code.indexOf('const client = mod.createQueryClient();');
  if (cut < 0) throw new Error(`react-patterns r2: no query prelude in ${ex.id}`);
  return code.slice(0, cut);
};
const deepFreeze = 'const deepFreeze = (o) => { if (o && typeof o === \'object\') { Object.freeze(o); Object.values(o).forEach(deepFreeze); } return o; };\n';

const EXTRA_TESTS = {
  'custom-hooks/use-list': (ex) => [
    { name: 'frozen initial list: every operation builds a new array', code: runtimeOf(ex) + "const start = Object.freeze(['a', 'b', 'c']);\nconst h = mount((hk) => mod.useList(hk, start));\nh.result.add('d');\nh.result.removeAt(0);\nh.result.update(0, (s) => s.toUpperCase());\nassert.deepStrictEqual(h.rerender().items, ['B', 'c', 'd']);\nassert.deepStrictEqual(start, ['a', 'b', 'c'], 'the original list is unchanged');" },
    { name: 'removeAt and update on the untouched initial list copy it', code: runtimeOf(ex) + "const start = Object.freeze(['a', 'b', 'c']);\nconst h1 = mount((hk) => mod.useList(hk, start));\nh1.result.removeAt(1);\nassert.deepStrictEqual(h1.rerender().items, ['a', 'c']);\nconst h2 = mount((hk) => mod.useList(hk, start));\nh2.result.update(2, (s) => s + '!');\nassert.deepStrictEqual(h2.rerender().items, ['a', 'b', 'c!']);\nassert.deepStrictEqual(start, ['a', 'b', 'c'], 'the original list is unchanged');" },
  ],
  'state-taxonomy/classify-state': () => [
    { name: 'shareable state shared by several readers still goes in the URL', code: "assert.equal(mod.classifyState({ source: 'client', shareable: true, readers: 3 }), 'url');" },
  ],
  'state-taxonomy/read-url-state': () => [
    { name: 'a "false" parameter overrides a true default; junk keeps it', code: "assert.deepStrictEqual(mod.readUrlState('?inStock=false', { inStock: true }), { inStock: false });\nassert.deepStrictEqual(mod.readUrlState('?inStock=yes', { inStock: true }), { inStock: true });" },
  ],
  'context-lookup/resolve-nested': () => [
    { name: 'frozen inputs: the default and the provider values are copied, not written', code: deepFreeze + "const stack = deepFreeze([{ context: 'theme', value: { color: 'navy' } }]);\nconst dflt = deepFreeze({ color: 'black', size: 14 });\nconst got = mod.resolveNested(stack, 'theme', dflt);\nassert.deepStrictEqual(got, { color: 'navy', size: 14 });\nassert.notStrictEqual(got, dflt);\nassert.deepStrictEqual(mod.resolveNested([], 'theme', dflt), { color: 'black', size: 14 });\nassert.notStrictEqual(mod.resolveNested([], 'theme', dflt), dflt, 'return a copy even with no providers');" },
  ],
  'compound-components/assign-indexes': () => [
    { name: 'frozen children: the elements are copied, never written', code: deepFreeze + "const kids = deepFreeze([{ type: 'Tab', props: { id: 'a' }, children: ['A'] }, 'x', { type: 'TabPanel', props: {}, children: [] }]);\nconst got = mod.assignIndexes(kids);\nassert.deepStrictEqual(got, [{ type: 'Tab', props: { id: 'a', index: 0 }, children: ['A'] }, 'x', { type: 'TabPanel', props: { index: 0 }, children: [] }]);\nassert.notStrictEqual(got, kids);\nassert.deepStrictEqual(kids[0].props, { id: 'a' }, 'the original props are unchanged');" },
  ],
  'compound-components/roving-focus': () => [
    { name: 'Home and End with every item disabled keep the current index', code: "assert.equal(mod.nextFocus(1, 'Home', [{ disabled: true }, { disabled: true }]), 1);\nassert.equal(mod.nextFocus(1, 'End', [{ disabled: true }, { disabled: true }]), 1);" },
    { name: 'End finds an enabled first item', code: "assert.equal(mod.nextFocus(2, 'End', [{ disabled: false }, { disabled: true }, { disabled: true }]), 0);" },
  ],
  'normalized-state/upsert-many': () => [
    { name: 'frozen table: merges into copies, never into the original', code: deepFreeze + `const table = deepFreeze({ byId: { a: { id: 'a', n: 1 } }, allIds: ['a'] });
const got = mod.upsertMany(table, [{ id: 'a', n: 2 }, { id: 'b', n: 3 }]);
assert.deepStrictEqual(got, { byId: { a: { id: 'a', n: 2 }, b: { id: 'b', n: 3 } }, allIds: ['a', 'b'] });
assert.deepStrictEqual(table.byId.a, { id: 'a', n: 1 }, 'the original entity is unchanged');` },
  ],
  'mini-store/todos-reducer': () => [
    { name: 'frozen state: every action copies instead of writing', code: deepFreeze + `const s = deepFreeze([{ id: 1, text: 'a', done: true }, { id: 2, text: 'b', done: false }]);
assert.equal(mod.todosReducer(s, { type: 'added', id: 3, text: 'c' }).length, 3);
assert.deepStrictEqual(mod.todosReducer(s, { type: 'toggled', id: 2 })[1], { id: 2, text: 'b', done: true });
assert.deepStrictEqual(mod.todosReducer(s, { type: 'removed', id: 1 }), [{ id: 2, text: 'b', done: false }]);
assert.deepStrictEqual(mod.todosReducer(s, { type: 'clearedDone' }), [{ id: 2, text: 'b', done: false }]);
assert.strictEqual(mod.todosReducer(s, { type: 'other' }), s);` },
  ],
  'hook-slots/full-runtime': () => [
    { name: 'an effect with unchanged deps runs once across renders', code: "const rt = mod.createRuntime();\nconst log = [];\nconst C = ({ useEffect }) => { useEffect(() => { log.push('run'); }, [1, 'a']); return null; };\nrt.render(C);\nrt.render(C);\nrt.render(C);\nassert.deepStrictEqual(log, ['run'], 'same deps: the effect must not run again');" },
  ],
  'query-cache/use-query-shared-cache': (ex) => [
    { name: 'a failed request shows the error, not the loader', code: queryPreludeOf(ex) + "const client = mod.createQueryClient();\nrtl.render(h(mod.TaskList, { client, api, projectId: 4 }));\nawait rtl.act(async () => { replies[4].shift().reject(new Error('boom')); });\nassert.ok(rtl.screen.getByRole('alert', { hidden: true }));\nabsent(rtl.screen.queryByText('Loading tasks…'));" },
  ],
};

export function applyR2(course) {
  const used = new Set();
  for (const m of course.modules) for (const l of m.lessons) {
    if (RECAP[l.id]) { l.explanation = `${RECAP[l.id]}\n${l.explanation}`; used.add(`r:${l.id}`); }
    for (const [slug, idea] of Object.entries(TAG[l.id] ?? {})) {
      const ex = l.exercises.find((e) => e.id === slug);
      if (!ex) throw new Error(`react-patterns r2: no exercise ${l.id}/${slug} to tag`);
      ex.retrieves = idea;
    }
    if (TAG[l.id]) used.add(`g:${l.id}`);
    for (const slug of CORE[l.id] ?? []) {
      const ex = l.exercises.find((e) => e.id === slug);
      if (!ex) throw new Error(`react-patterns r2: no exercise ${l.id}/${slug} to mark core`);
      ex.tier = 'core';
    }
    if (CORE[l.id]) used.add(`c:${l.id}`);
    for (const ex of l.exercises) {
      const make = EXTRA_TESTS[`${l.id}/${ex.id}`];
      if (make) { ex.tests = [...ex.tests, ...make(ex)]; used.add(`t:${l.id}/${ex.id}`); }
    }
    const openers = m.id === 'practice-lab' ? LAB[l.id] : OPENERS[l.id];
    if (openers) { l.exercises = [...openers, ...l.exercises]; used.add(`o:${l.id}`); }
    if (ADDED[l.id] && m.id !== 'practice-lab') { l.exercises = [...l.exercises, ...ADDED[l.id]]; used.add(`a:${l.id}`); }
  }
  const expected = [
    ...Object.keys(RECAP).map((k) => `r:${k}`), ...Object.keys(TAG).map((k) => `g:${k}`), ...Object.keys(CORE).map((k) => `c:${k}`),
    ...Object.keys(EXTRA_TESTS).map((k) => `t:${k}`), ...Object.keys(OPENERS).map((k) => `o:${k}`), ...Object.keys(LAB).map((k) => `o:${k}`),
    ...Object.keys(ADDED).map((k) => `a:${k}`),
  ];
  const missing = expected.filter((k) => !used.has(k));
  if (missing.length) throw new Error(`react-patterns r2: unknown targets ${missing.join(', ')}`);
  return course;
}
