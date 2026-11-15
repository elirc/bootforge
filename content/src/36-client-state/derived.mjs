import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested, FAKE_STORE } from './_kit.mjs';

const C = 'client-state/derived';

// ---------------------------------------------------------------- Lesson 1

const selectors = lesson('selectors', 'Selectors and Equality', `
## Read through selectors, not raw paths

A **selector** is a function \`(state) => value\` that reads or computes something from store state. Components call selectors instead of digging into the state shape directly:

\`\`\`js
const selectTodos = (state) => state.todos;
const selectFilter = (state) => state.filter;
const selectVisibleTodos = (state) =>
  selectTodos(state).filter((t) => state.filter === 'all' || (state.filter === 'done') === t.done);
\`\`\`

Selectors give you three things:

1. **One place that knows the state shape.** Rename \`state.todos\` and only the selector changes.
2. **Derived data without storing it.** The visible list, the cart total, and the unread count are computed, so they can never disagree with the data they come from.
3. **A way to tell whether a subscriber cares.** A component subscribes to *its selector's result* and re-renders only when that value changes.

### Equality decides what "changed" means

The store notifies on every action. Each subscriber runs its selector and compares the new result with the previous one:

- \`Object.is(a, b)\` (reference equality) is fast and exact for primitives and for objects that immutable updates left untouched.
- **Shallow equality** compares the top-level keys of two objects with \`Object.is\`. It helps when a selector builds a small new object such as \`{ count, total }\` each time.

### Worked example: why a filter re-renders too often

\`\`\`js
const a = selectVisibleTodos(state);
const b = selectVisibleTodos(state);  // same state!
console.log(a === b);                   // false
\`\`\`

\`filter\` always returns a **new array**, so with \`Object.is\` the subscriber thinks the value changed on every action, even ones that had nothing to do with todos. The next lesson fixes this with memoization. Shallow equality would also work here for arrays of unchanged items, because the elements themselves are the same references.

### Common mistakes

- Storing derived values (totals, counts, filtered lists) in state, then forgetting to update them in one action.
- Comparing selector results with \`===\` when the selector builds a fresh object or array every time.
- Using deep equality everywhere. It is slow on big state and hides accidental mutation.
`, [
  quiz({
    slug: 'quiz-derived-storage',
    prompt: 'A cart stores `items` and also a separate `total` field. Which approach removes a whole class of bugs?',
    options: ['Compute the total from `items` with a selector', 'Update `total` in more places', 'Store the total in the URL', 'Recompute the total only on checkout, when the user clicks Pay'],
    answer: 0,
    hints: ['Can a computed value ever disagree with its source?'],
    explanation: 'A stored total can drift when any action forgets to update it. A selector computes it from the items every time, so it is always right by construction.',
  }),
  outputEx({
    slug: 'output-equality',
    prompt: 'Selectors are compared with different equality checks. Predict the output.',
    code: code`
      const shallowEqual = (a, b) =>
        Object.keys(a).length === Object.keys(b).length &&
        Object.keys(a).every((k) => Object.is(a[k], b[k]));
      const todo = { id: 1, done: false };
      const state = { todos: [todo], filter: 'all' };
      const pick = (s) => s.todos.filter(() => true);
      console.log(pick(state) === pick(state));
      console.log(shallowEqual(pick(state), pick(state)));
      console.log(shallowEqual({ list: [todo] }, { list: [todo] }));
      console.log(Object.is(NaN, NaN), NaN === NaN);`,
    hints: ['Arrays are objects, so `Object.keys` gives their indexes.', 'Shallow equality compares one level only.'],
    explanation: 'Each `filter` call returns a new array, so `===` is false. Shallow equality compares index by index and finds the same todo object, so it is true. The wrapped arrays in the third line are two different arrays, so shallow equality on the outer object is false. `Object.is` treats `NaN` as equal to itself, unlike `===`.',
  }),
  stepsEx({
    slug: 'worked-subscribe-selector',
    title: 'Subscribing to just one value',
    prompt: 'Goal: `subscribeSelector(store, selector, onChange)` that calls `onChange` only when the selected value actually changes.',
    steps: [
      { text: 'The store calls listeners after **every** action. So the wrapper must remember the last selected value: `let current = selector(store.getState())`.',
        question: 'Inside the store listener, what is the next step?', options: ['Call `onChange` right away', 'Compute `next = selector(store.getState())` and compare it with `current`', 'Unsubscribe and resubscribe on every change, so the listener always sees the latest state'], answer: 1 },
      { text: 'Compute the new value and compare it with `Object.is(next, current)`. If they are equal, return without doing anything.',
        question: 'When they differ, what must happen before calling `onChange(next, prev)`?', options: ['Update `current = next`', 'Reset the store to its initial state', 'Nothing'], answer: 0 },
      { text: 'Update `current` first so a re-entrant change during `onChange` compares against the right value. Then call `onChange(next, prev)`.',
        question: 'What should `subscribeSelector` return?', options: ['The current value of the selector', 'The store\'s unsubscribe function', '`undefined`'], answer: 1 },
      { text: 'Final version:\n\n```js\nfunction subscribeSelector(store, selector, onChange, equals = Object.is) {\n  let current = selector(store.getState());\n  return store.subscribe(() => {\n    const next = selector(store.getState());\n    if (equals(next, current)) return;\n    const prev = current;\n    current = next;\n    onChange(next, prev);\n  });\n}\n```' },
    ],
    hints: ['A store listener has no idea what changed; the wrapper must find out.'],
    explanation: 'This is how bindings such as `useSelector` work: run the selector after each action, compare, and only wake the component when its value changed. The equality function is a parameter because some selectors need shallow comparison.',
  }),
  drill({
    slug: 'select-visible-todos', title: 'Visible todos', difficulty: 1,
    prompt: 'Export `selectVisibleTodos(state)`. `state` is `{ todos, filter, search }`. `filter` is `"all"`, `"active"` (not done), or `"done"`. Also keep only todos whose `text` contains `search`, ignoring case (an empty search matches everything). Keep the original order.',
    fn: 'selectVisibleTodos', params: 'state',
    sol: code`
      export function selectVisibleTodos(state) {
        const q = state.search.toLowerCase();
        return state.todos.filter((t) => {
          if (state.filter === 'active' && t.done) return false;
          if (state.filter === 'done' && !t.done) return false;
          return t.text.toLowerCase().includes(q);
        });
      }`,
    cases: [
      [[{ todos: [{ id: 1, text: 'Buy milk', done: false }, { id: 2, text: 'Walk dog', done: true }], filter: 'all', search: '' }], [{ id: 1, text: 'Buy milk', done: false }, { id: 2, text: 'Walk dog', done: true }]],
      [[{ todos: [{ id: 1, text: 'Buy milk', done: false }, { id: 2, text: 'Walk dog', done: true }], filter: 'active', search: '' }], [{ id: 1, text: 'Buy milk', done: false }]],
      [[{ todos: [{ id: 1, text: 'Buy milk', done: true }, { id: 2, text: 'Buy MILK powder', done: true }, { id: 3, text: 'Call mom', done: true }], filter: 'done', search: 'milk' }], [{ id: 1, text: 'Buy milk', done: true }, { id: 2, text: 'Buy MILK powder', done: true }]],
      [[{ todos: [], filter: 'all', search: 'x' }], []],
    ],
    hints: ['Lowercase both the search and each text before `includes`.'],
    why: 'The visible list is derived from three pieces of state, so computing it in a selector means it can never fall out of sync with the todos, the filter, or the search box. Storing it would need updating in every action that touches any of the three.',
    skills: ['state-management', 'data-transformation'],
  }),
  drill({
    slug: 'select-cart-summary', title: 'Cart summary in cents',
    prompt: [
      'Export `selectCartSummary(state)`. `state` is `{ items, products, taxRate }`: `items` is `[{ productId, qty }]`, `products` maps ids to `{ priceCents }`. Skip items whose product is missing.',
      'Return `{ count, subtotalCents, taxCents, totalCents }`: `count` is the total quantity, `taxCents` is `Math.round(subtotalCents * taxRate)`.',
    ].join('\n\n'),
    fn: 'selectCartSummary', params: 'state',
    sol: code`
      export function selectCartSummary(state) {
        let count = 0;
        let subtotalCents = 0;
        for (const { productId, qty } of state.items) {
          const p = state.products[productId];
          if (!p) continue;
          count += qty;
          subtotalCents += p.priceCents * qty;
        }
        const taxCents = Math.round(subtotalCents * state.taxRate);
        return { count, subtotalCents, taxCents, totalCents: subtotalCents + taxCents };
      }`,
    cases: [
      [[{ items: [{ productId: 'a', qty: 2 }, { productId: 'b', qty: 1 }], products: { a: { priceCents: 500 }, b: { priceCents: 1250 } }, taxRate: 0.1 }], { count: 3, subtotalCents: 2250, taxCents: 225, totalCents: 2475 }],
      [[{ items: [], products: {}, taxRate: 0.2 }], { count: 0, subtotalCents: 0, taxCents: 0, totalCents: 0 }],
      [[{ items: [{ productId: 'gone', qty: 4 }, { productId: 'a', qty: 3 }], products: { a: { priceCents: 333 } }, taxRate: 0.0825 }], { count: 3, subtotalCents: 999, taxCents: 82, totalCents: 1081 }],
    ],
    hints: ['Look each product up by id and skip missing ones.', 'Round only the tax, once.'],
    why: 'Every number in the summary is derived from items and prices, so none of them belongs in state. Integer cents keep the arithmetic exact, and skipping missing products keeps a deleted product from turning the total into `NaN`.',
    skills: ['state-management', 'data-transformation'],
  }),
  drill({
    slug: 'shallow-equal', title: 'Shallow equality',
    prompt: 'Export `shallowEqual(a, b)`. Return `true` if `Object.is(a, b)`. Otherwise, if both are non-null objects with the same number of own keys and `Object.is(a[k], b[k])` for every key of `a` (and `b` has that key), return `true`. Return `false` in every other case.',
    fn: 'shallowEqual', params: 'a, b',
    sol: code`
      export function shallowEqual(a, b) {
        if (Object.is(a, b)) return true;
        if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
        const ka = Object.keys(a);
        if (ka.length !== Object.keys(b).length) return false;
        return ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && Object.is(a[k], b[k]));
      }`,
    cases: [
      [[{ a: 1, b: 'x' }, { b: 'x', a: 1 }], true],
      [[{ a: 1 }, { a: 1, b: 2 }], false],
      [[{ a: { x: 1 } }, { a: { x: 1 } }], false],
      [[[1, 2], [1, 2]], true],
      [[3, 3], true],
      [[null, {}], false],
      [[{ a: null }, { b: null }], false],
      [['1', 1], false],
    ],
    hints: ['Handle identical values and non-objects first.', 'Check that `b` actually has each key, or `{ a: undefined }` would equal `{ b: undefined }` (same key count, and both reads give `undefined`).'],
    why: 'Shallow equality is the usual compromise for selector results: fast, and correct whenever nested values are shared references from immutable updates. Note that equal-looking nested objects are *not* equal, which is the point: only references that immutable updates preserved count as unchanged.',
    skills: ['state-management'],
  }),
  drill({
    slug: 'select-status-counts', title: 'Counts by status',
    prompt: 'Export `selectStatusCounts(table)`. `table` is a normalized table `{ byId, allIds }` of tasks with a `status` field. Return an object mapping each status to how many tasks have it. Only count ids listed in `allIds`.',
    fn: 'selectStatusCounts', params: 'table',
    sol: code`
      export function selectStatusCounts(table) {
        const counts = {};
        for (const id of table.allIds) {
          const s = table.byId[id].status;
          counts[s] = (counts[s] ?? 0) + 1;
        }
        return counts;
      }`,
    cases: [
      [[{ byId: { a: { status: 'open' }, b: { status: 'done' }, c: { status: 'open' } }, allIds: ['a', 'b', 'c'] }], { open: 2, done: 1 }],
      [[{ byId: {}, allIds: [] }], {}],
      [[{ byId: { a: { status: 'open' }, z: { status: 'archived' } }, allIds: ['a'] }], { open: 1 }],
    ],
    hints: ['Loop over `allIds` and look each task up in `byId`.', "`counts[task.status] = (counts[task.status] ?? 0) + 1` for each listed task; entities in `byId` that are not in `allIds` are not counted."],
    why: 'Counts are classic derived data: storing them would mean updating them in every add, remove, and status change. Driving the loop from `allIds` matches what is actually displayed.',
    skills: ['data-transformation'],
  }),
  drill({
    slug: 'select-sorted-products', title: 'Sorted without mutating',
    prompt: 'Export `selectSortedProducts(state)`. `state` is `{ products, sort }` with `sort = { key, dir }`, `key` being `"price"` or `"name"` and `dir` `"asc"` or `"desc"`. Return a **new** sorted array (never sort `state.products` in place). Break price ties by name ascending.',
    fn: 'selectSortedProducts', params: 'state',
    sol: code`
      export function selectSortedProducts(state) {
        const { key, dir } = state.sort;
        const sign = dir === 'desc' ? -1 : 1;
        return [...state.products].sort((a, b) => {
          if (key === 'price' && a.price !== b.price) return sign * (a.price - b.price);
          const byName = a.name.localeCompare(b.name);
          return key === 'name' ? sign * byName : byName;
        });
      }`,
    cases: [
      [[{ products: [{ name: 'B', price: 5 }, { name: 'A', price: 9 }, { name: 'C', price: 5 }], sort: { key: 'price', dir: 'asc' } }], [{ name: 'B', price: 5 }, { name: 'C', price: 5 }, { name: 'A', price: 9 }]],
      [[{ products: [{ name: 'B', price: 5 }, { name: 'A', price: 9 }, { name: 'C', price: 5 }], sort: { key: 'price', dir: 'desc' } }], [{ name: 'A', price: 9 }, { name: 'B', price: 5 }, { name: 'C', price: 5 }]],
      [[{ products: [{ name: 'pear', price: 1 }, { name: 'apple', price: 2 }], sort: { key: 'name', dir: 'desc' } }], [{ name: 'pear', price: 1 }, { name: 'apple', price: 2 }]],
      [[{ products: [], sort: { key: 'name', dir: 'asc' } }], []],
    ],
    hints: ['Copy with `[...state.products]` before calling `sort`.', 'Only flip the direction for the primary key; the name tie-break stays ascending.'],
    why: '`Array.prototype.sort` sorts in place, so sorting store state directly would mutate it behind the store\'s back. Copying first keeps the selector pure. A tie-break makes the order deterministic, so equal prices do not shuffle between renders.',
    skills: ['immutability', 'data-transformation'],
  }),
  tested({
    slug: 'subscribe-selector', title: 'Subscribe to a selected value',
    prompt: [
      'Export `subscribeSelector(store, selector, onChange, equals)`. `store` has `getState()` and `subscribe(fn)` (which returns an unsubscribe function). `equals` defaults to `Object.is`.',
      'Remember the current selected value. After each store notification, recompute it; if it is not equal to the current value, update the current value and call `onChange(next, prev)`. Return the unsubscribe function.',
    ].join('\n\n'),
    fn: 'subscribeSelector', params: 'store, selector, onChange, equals = Object.is',
    pre: FAKE_STORE,
    sol: code`
      export function subscribeSelector(store, selector, onChange, equals = Object.is) {
        let current = selector(store.getState());
        return store.subscribe(() => {
          const next = selector(store.getState());
          if (equals(next, current)) return;
          const prev = current;
          current = next;
          onChange(next, prev);
        });
      }`,
    tests: [
      ['notifies only when the value changes', `const s = fakeStore({ count: 0, other: 0 }); const seen = []; mod.subscribeSelector(s, (st) => st.count, (n, p) => seen.push([n, p]));
s.setState({ count: 0, other: 1 }); s.setState({ count: 1, other: 1 }); s.setState({ count: 1, other: 2 }); s.setState({ count: 5, other: 2 }); assert.deepStrictEqual(seen, [[1, 0], [5, 1]]);`],
      ['custom equality', `const s = fakeStore({ a: 1, b: 2 }); let calls = 0; const shallow = (x, y) => x.a === y.a && x.b === y.b; mod.subscribeSelector(s, (st) => ({ a: st.a, b: st.b }), () => calls++, shallow);
s.setState({ a: 1, b: 2, c: 3 }); assert.equal(calls, 0); s.setState({ a: 2, b: 2 }); assert.equal(calls, 1);`],
      ['returns a working unsubscribe', `const s = fakeStore({ n: 0 }); let calls = 0; const off = mod.subscribeSelector(s, (st) => st.n, () => calls++); s.setState({ n: 1 }); off(); s.setState({ n: 2 }); assert.equal(calls, 1); assert.equal(s.listenerCount(), 0);`],
    ],
    hints: ['Compute the initial value when subscribing, not on the first notification.', 'Update `current` before calling `onChange`.'],
    why: 'Store notifications say "something changed", not what. Running the selector and comparing results is how a component finds out whether *its* data changed, which is what keeps a large app from re-rendering everything on every action.',
    skills: ['state-management', 'event-driven'],
    reviewOf: `${C}/selectors/subscribe-many`,
  }),
  parsonsEx({
    slug: 'parsons-compose-selectors', title: 'Compose small selectors',
    prompt: 'Arrange the lines so `selectOverdueCount` is built from smaller selectors. A task is overdue when it is not done and its `due` is before `state.today`.',
    lines: [
      'const selectTasks = (state) => state.tasks;',
      'const selectOpen = (state) => selectTasks(state).filter((t) => !t.done);',
      'const selectOverdueCount = (state) => {',
      '  const today = state.today;',
      '  return selectOpen(state).filter((t) => t.due < today).length;',
      '};',
    ],
    distractors: ['  state.overdueCount = selectOpen(state).length;'],
    hints: ['Build from the bottom up: each selector uses the one defined before it.', 'Selectors never write to state.'],
    explanation: 'Each selector builds on the one before it: tasks, then open tasks, then the overdue count, which reads `today` before filtering. The distractor writes a derived value into state, which turns a selector into a mutation.',
    skills: ['state-management'],
  }),
  spotEx({
    slug: 'spot-stored-total', title: 'The total that lags behind',
    prompt: 'The cart keeps `items` and a stored `total`. Adding items updates the total correctly, but after removing an item, the total still includes it. Click the line that causes it.',
    code: code`
      function cartReducer(state, action) {
        switch (action.type) {
          case 'add': {
            const items = [...state.items, action.item];
            return { items, total: state.total + action.item.price };
          }
          case 'remove': {
            const items = state.items.filter((i) => i.id !== action.id);
            return { ...state, items };
          }
          default:
            return state;
        }
      }`,
    bugLines: [9],
    hints: ['Which case forgets about the second copy of the information?'],
    explanation: 'The `remove` case updates `items` but copies the old `total`. The deeper fix is to stop storing `total` at all and compute it with a selector, so no action can forget it.',
    skills: ['debugging', 'state-management'],
  }),
  matchEx({
    slug: 'match-equality', title: 'Which equality check?',
    pairs: [
      ['`Object.is(a, b)`', 'Same reference or same primitive value'],
      ['Shallow equality', 'Same keys with identical top-level values'],
      ['Deep equality', 'Recursively equal structure, slow on big trees'],
      ['A selector building `{ count, total }`', 'Needs shallow equality to avoid false changes'],
    ],
    hints: ['Think about what each check compares and how far it looks.'],
    explanation: 'Reference checks are the default and the fastest. Shallow checks help selectors that return small fresh objects. Deep checks are rarely worth their cost in a store, and they hide mutation bugs.',
  }),
  tested({
    slug: 'subscribe-many', title: 'Challenge: subscribe to several selectors', difficulty: 3,
    prompt: [
      'Export `subscribeMany(store, selectors, onChange)`. `selectors` maps names to selector functions. Compute every selected value up front.',
      'After each store notification, recompute all of them. A value counts as changed when it is **not shallowly equal** to its previous value (same reference, or same own keys with `Object.is`-equal values). If any changed, call `onChange` **once** with an object holding only the changed names and their new values. Then remember the new values.',
      'Return an unsubscribe function.',
    ].join('\n\n'),
    fn: 'subscribeMany', params: 'store, selectors, onChange',
    pre: FAKE_STORE,
    sol: code`
      function shallowEqual(a, b) {
        if (Object.is(a, b)) return true;
        if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
        const ka = Object.keys(a);
        return ka.length === Object.keys(b).length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && Object.is(a[k], b[k]));
      }
      export function subscribeMany(store, selectors, onChange) {
        const run = () => {
          const state = store.getState();
          const out = {};
          for (const [name, sel] of Object.entries(selectors)) out[name] = sel(state);
          return out;
        };
        let current = run();
        return store.subscribe(() => {
          const next = run();
          const changes = {};
          let any = false;
          for (const name of Object.keys(next)) {
            if (!shallowEqual(next[name], current[name])) { changes[name] = next[name]; any = true; }
          }
          current = next;
          if (any) onChange(changes);
        });
      }`,
    tests: [
      ['reports only the changed names, once', `const s = fakeStore({ user: { name: 'Ada' }, count: 0, theme: 'light' }); const seen = [];
mod.subscribeMany(s, { count: (st) => st.count, theme: (st) => st.theme }, (c) => seen.push(c));
s.setState({ ...s.getState(), count: 1 }); s.setState({ ...s.getState(), user: { name: 'Lin' } }); s.setState({ ...s.getState(), count: 2, theme: 'dark' });
assert.deepStrictEqual(seen, [{ count: 1 }, { count: 2, theme: 'dark' }]);`],
      ['fresh but shallowly equal objects do not count', `const s = fakeStore({ items: [1, 2], tax: 0.1 }); const seen = [];
mod.subscribeMany(s, { summary: (st) => ({ n: st.items.length, tax: st.tax }) }, (c) => seen.push(c));
s.setState({ items: [3, 4], tax: 0.1 }); assert.deepStrictEqual(seen, []); s.setState({ items: [3], tax: 0.1 }); assert.deepStrictEqual(seen, [{ summary: { n: 1, tax: 0.1 } }]);`],
      ['compares against the latest values', `const s = fakeStore({ n: 0 }); const seen = []; mod.subscribeMany(s, { n: (st) => st.n }, (c) => seen.push(c.n));
s.setState({ n: 1 }); s.setState({ n: 1 }); s.setState({ n: 0 }); assert.deepStrictEqual(seen, [1, 0]);`],
      ['unsubscribe', `const s = fakeStore({ n: 0 }); let calls = 0; const off = mod.subscribeMany(s, { n: (st) => st.n }, () => calls++); off(); s.setState({ n: 1 }); assert.equal(calls, 0); assert.equal(s.listenerCount(), 0);`],
    ],
    hints: ['Write a helper that runs every selector into an object.', 'Collect changes in one object and call `onChange` after the loop.', 'Store the new values whether or not anything changed.'],
    why: 'Batching several selectors into one subscription is how a component that reads many values avoids running its update once per value. Shallow comparison lets selectors return small summary objects without causing false updates, while real changes are reported together in a single call.',
    skills: ['state-management', 'event-driven'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const memoized = lesson('memoized-selectors', 'Memoized Selectors', `
## Compute once, return the same reference

A selector that filters, sorts, or maps returns a **new** array every time it runs, even when nothing it depends on changed. That costs CPU, and worse, a fresh reference looks like a change to every subscriber.

A **memoized selector** remembers its inputs and its last result. If the inputs are the same references as last time, it returns the cached result, the very same object.

### Worked example: \`createSelector\`

\`\`\`js
function createSelector(inputSelectors, combiner) {
  let lastInputs = null;
  let lastResult;
  return (...args) => {
    const inputs = inputSelectors.map((sel) => sel(...args));
    const same = lastInputs !== null && inputs.every((v, i) => Object.is(v, lastInputs[i]));
    if (!same) {
      lastResult = combiner(...inputs);
      lastInputs = inputs;
    }
    return lastResult;
  };
}

const selectVisible = createSelector(
  [(s) => s.todos, (s) => s.filter],
  (todos, filter) => todos.filter((t) => filter === 'all' || (filter === 'done') === t.done),
);
\`\`\`

1. **Input selectors** are cheap: they just pick \`s.todos\` and \`s.filter\` out of state.
2. The inputs are compared with \`Object.is\`. Immutable updates guarantee that \`s.todos\` keeps its reference unless a todo changed.
3. Only when an input changed does the expensive **combiner** run.
4. An unrelated action (say, toggling a sidebar) leaves \`s.todos\` and \`s.filter\` untouched, so \`selectVisible\` returns the same array and no subscriber re-renders.

### The cache holds one entry

This cache remembers only the **last** inputs. Two components calling the same selector with different arguments (\`selectTodosByUser(state, 1)\` and \`(state, 2)\`) keep evicting each other's result. The fix is a selector **factory**: each component creates its own memoized instance, or the cache is keyed by argument.

### Common mistakes

- Making the input selector do the expensive work (\`(s) => s.todos.filter(...)\`). It returns a new array every time, so the cache never hits.
- Mutating inside the combiner, for example \`todos.sort(...)\`, which changes store state in place.
- Sharing one single-entry selector across many different arguments.
- Memoizing trivial selectors like \`(s) => s.user\`. They already return a stable reference.
`, [
  quiz({
    slug: 'quiz-when-recompute',
    prompt: 'A memoized selector has input selectors `(s) => s.todos` and `(s) => s.filter`. Which action makes its combiner run again?',
    options: ['Toggling one todo', 'Opening the sidebar (`s.ui.sidebarOpen`)', 'Changing the signed-in user\'s avatar', 'Dispatching an action no reducer handles'],
    answer: 0,
    hints: ['Which action produces a new `s.todos` reference?'],
    explanation: 'Toggling a todo makes the todos reducer return a new array, so the first input changes and the combiner runs. The other actions leave both inputs as the same references, so the cached result is returned.',
  }),
  outputEx({
    slug: 'output-memo-calls',
    prompt: 'A single-entry memoizer is called with alternating arguments. Predict how many times the expensive function runs.',
    code: code`
      let runs = 0;
      function memoizeLast(fn) {
        let lastArg, lastResult, has = false;
        return (arg) => {
          if (has && Object.is(arg, lastArg)) return lastResult;
          has = true; lastArg = arg; lastResult = fn(arg);
          return lastResult;
        };
      }
      const double = memoizeLast((n) => { runs++; return n * 2; });
      double(1); double(1); double(1);
      console.log('same arg:', runs);
      double(1); double(2); double(1); double(2);
      console.log('alternating:', runs);`,
    hints: ['The cache remembers only the most recent argument.'],
    explanation: 'Repeating the same argument hits the cache, so only the first call runs. Alternating arguments evicts the single entry each time: the first `double(1)` of the second batch hits, then each of the remaining three calls misses, bringing the total to 4. This is why shared selectors with different arguments need factories or keyed caches.',
  }),
  stepsEx({
    slug: 'worked-create-selector',
    title: 'Building createSelector',
    prompt: 'Goal: `createSelector(inputs, combiner)` that only reruns `combiner` when one of the input results changes.',
    steps: [
      { text: 'The returned selector receives whatever arguments it is called with (`state`, maybe more). Every input selector runs with those same arguments: `inputs.map((sel) => sel(...args))`.',
        question: 'How should the new input values be compared with the previous ones?', options: ['`JSON.stringify` both arrays', '`Object.is` on each position', 'Compare only the first input'], answer: 1 },
      { text: 'Compare position by position with `Object.is`. Stringifying would be slow and would treat a new-but-equal array as unchanged, hiding real changes in references.',
        question: 'On the very first call there are no previous inputs. What should happen?', options: ['Return `undefined`', 'Run the combiner', 'Throw'], answer: 1 },
      { text: 'Use a `lastInputs = null` sentinel: when it is null, the selector must compute. Otherwise compare and either compute or reuse.',
        question: 'What must be saved after computing?', options: ['Only the result', 'Both the inputs and the result', 'Only the inputs'], answer: 1 },
      { text: 'Both are saved, so the next call has something to compare against and something to return.\n\n```js\nfunction createSelector(inputs, combiner) {\n  let lastInputs = null;\n  let lastResult;\n  return (...args) => {\n    const values = inputs.map((sel) => sel(...args));\n    if (lastInputs && values.every((v, i) => Object.is(v, lastInputs[i]))) return lastResult;\n    lastInputs = values;\n    lastResult = combiner(...values);\n    return lastResult;\n  };\n}\n```' },
    ],
    hints: ['Inputs are cheap; the combiner is the expensive part.'],
    explanation: 'Memoized selectors rely on immutability: an unchanged slice keeps its reference, so a cheap reference check stands in for an expensive deep comparison. Returning the same result object then keeps every subscriber quiet.',
  }),
  tested({
    slug: 'memoize-last', title: 'memoizeLast', difficulty: 1,
    prompt: 'Export `memoizeLast(fn)`. It returns a function that calls `fn` with its arguments and caches the result. If called again with the same number of arguments and every argument `Object.is`-equal to the previous call\'s, return the cached result without calling `fn`.',
    fn: 'memoizeLast', params: 'fn',
    sol: code`
      export function memoizeLast(fn) {
        let lastArgs = null;
        let lastResult;
        return (...args) => {
          if (lastArgs && lastArgs.length === args.length && args.every((a, i) => Object.is(a, lastArgs[i]))) return lastResult;
          lastArgs = args;
          lastResult = fn(...args);
          return lastResult;
        };
      }`,
    tests: [
      ['caches repeated calls', `let runs = 0; const f = mod.memoizeLast((a, b) => { runs++; return a + b; }); assert.equal(f(1, 2), 3); assert.equal(f(1, 2), 3); assert.equal(runs, 1);`],
      ['recomputes when an argument changes', `let runs = 0; const f = mod.memoizeLast((a) => { runs++; return [a]; }); const r1 = f(1); assert.strictEqual(f(1), r1); f(2); f(1); assert.equal(runs, 3);`],
      ['compares by reference, not by content', `let runs = 0; const f = mod.memoizeLast((o) => { runs++; return o.n; }); const o = { n: 1 }; f(o); f(o); f({ n: 1 }); assert.equal(runs, 2);`],
      ['argument count matters', `let runs = 0; const f = mod.memoizeLast((...xs) => { runs++; return xs.length; }); f(1); assert.equal(f(1, undefined), 2); assert.equal(runs, 2);`],
      ['the first call always computes, even with undefined', `let runs = 0; const f = mod.memoizeLast(() => { runs++; return 'v'; }); assert.equal(f(), 'v'); assert.equal(runs, 1);`],
    ],
    hints: ['Store the previous `args` array; `null` means "no previous call".', 'Compare lengths, then each argument with `Object.is`.'],
    why: 'A one-entry cache is the right size for selectors: state usually changes forward, and the previous state is the only one likely to be asked about again. Reference comparison is what makes the check O(number of arguments) instead of O(size of state).',
    skills: ['memoization', 'closures'],
  }),
  drill({
    slug: 'simulate-memo', title: 'Hits and misses of a one-entry cache',
    prompt: 'Export `simulateMemo(calls)`. `calls` is an array of argument lists (arrays of primitives). Simulate a single-entry memoizer that compares every argument with `Object.is` and the argument count. Return an array of `"miss"` or `"hit"`, one per call.',
    fn: 'simulateMemo', params: 'calls',
    sol: code`
      export function simulateMemo(calls) {
        let last = null;
        return calls.map((args) => {
          const hit = last !== null && last.length === args.length && args.every((a, i) => Object.is(a, last[i]));
          last = args;
          return hit ? 'hit' : 'miss';
        });
      }`,
    cases: [
      [[[[1], [1], [2], [2], [1]]], ['miss', 'hit', 'miss', 'hit', 'miss']],
      [[[['a', 1], ['a', 2], ['b', 1], ['a', 1]]], ['miss', 'miss', 'miss', 'miss']],
      [[[[], [], [0], [0]]], ['miss', 'hit', 'miss', 'hit']],
      [[[]], []],
    ],
    hints: ['Remember only the most recent argument list.', "A call is a hit only when the previous list exists, has the same length, and `Object.is` holds for every position. Either way, the current list becomes the remembered one."],
    why: 'Simulating the cache shows the pattern that hurts in practice: alternating between two argument lists never hits. That is the signal to use a selector per component instance or a keyed cache.',
    skills: ['memoization'],
  }),
  tested({
    slug: 'create-selector', title: 'createSelector',
    prompt: 'Export `createSelector(inputSelectors, combiner)`. The returned selector passes all its arguments to every input selector, then calls `combiner(...inputValues)`, but only when at least one input value changed (`Object.is`) since the previous call. Otherwise it returns the previous result.',
    fn: 'createSelector', params: 'inputSelectors, combiner',
    sol: code`
      export function createSelector(inputSelectors, combiner) {
        let lastInputs = null;
        let lastResult;
        return (...args) => {
          const values = inputSelectors.map((sel) => sel(...args));
          if (lastInputs && values.every((v, i) => Object.is(v, lastInputs[i]))) return lastResult;
          lastInputs = values;
          lastResult = combiner(...values);
          return lastResult;
        };
      }`,
    tests: [
      ['unrelated changes reuse the result', `let runs = 0; const sel = mod.createSelector([(s) => s.todos, (s) => s.filter], (todos, f) => { runs++; return todos.filter((t) => f === 'all' || t.done); });
const todos = [{ done: true }, { done: false }]; const s1 = { todos, filter: 'all', ui: 1 }; const r1 = sel(s1); const r2 = sel({ ...s1, ui: 2 }); assert.strictEqual(r2, r1); assert.equal(runs, 1);`],
      ['an input change recomputes', `let runs = 0; const sel = mod.createSelector([(s) => s.todos, (s) => s.filter], (todos, f) => { runs++; return todos.filter((t) => f === 'all' || t.done); });
const todos = [{ done: true }, { done: false }]; sel({ todos, filter: 'all' }); assert.equal(sel({ todos, filter: 'done' }).length, 1); assert.equal(runs, 2);`],
      ['extra arguments reach input selectors', `const sel = mod.createSelector([(s) => s.items, (s, id) => id], (items, id) => items.find((i) => i.id === id)); const items = [{ id: 1 }, { id: 2 }]; assert.deepStrictEqual(sel({ items }, 2), { id: 2 });`],
      ['first call computes', `let runs = 0; const sel = mod.createSelector([() => undefined], () => { runs++; return 'x'; }); assert.equal(sel({}), 'x'); assert.equal(runs, 1);`],
    ],
    hints: ['Run every input selector with `...args`.', 'Use `null` as "never computed".'],
    why: 'Splitting cheap input selectors from an expensive combiner is what makes memoization work: the inputs are just property reads, so comparing their results is nearly free, and immutable updates guarantee a changed reference whenever the data changed.',
    skills: ['memoization', 'state-management'],
  }),
  tested({
    slug: 'select-todos-by-user', title: 'A selector factory per component',
    prompt: [
      'Export `makeSelectTodosByUser()`. Each call returns a **new**, independent memoized selector `(state, userId) => todos`, returning the todos in `state.todos` whose `userId` matches.',
      'Each instance recomputes only when `state.todos` or `userId` differs from its own previous call, and otherwise returns the same array.',
    ].join('\n\n'),
    fn: 'makeSelectTodosByUser',
    sol: code`
      export function makeSelectTodosByUser() {
        let lastTodos = null;
        let lastUser;
        let lastResult;
        return (state, userId) => {
          if (state.todos === lastTodos && Object.is(userId, lastUser)) return lastResult;
          lastTodos = state.todos;
          lastUser = userId;
          lastResult = state.todos.filter((t) => t.userId === userId);
          return lastResult;
        };
      }`,
    tests: [
      ['filters by user', `const sel = mod.makeSelectTodosByUser(); const todos = [{ id: 1, userId: 'a' }, { id: 2, userId: 'b' }, { id: 3, userId: 'a' }]; assert.deepStrictEqual(sel({ todos }, 'a').map((t) => t.id), [1, 3]);`],
      ['two instances do not evict each other', `const forA = mod.makeSelectTodosByUser(); const forB = mod.makeSelectTodosByUser(); const todos = [{ id: 1, userId: 'a' }, { id: 2, userId: 'b' }]; const state = { todos };
const a1 = forA(state, 'a'); const b1 = forB(state, 'b'); assert.strictEqual(forA(state, 'a'), a1); assert.strictEqual(forB(state, 'b'), b1);`],
      ['recomputes when todos change', `const sel = mod.makeSelectTodosByUser(); const r1 = sel({ todos: [{ id: 1, userId: 'a' }] }, 'a'); const r2 = sel({ todos: [{ id: 1, userId: 'a' }, { id: 2, userId: 'a' }] }, 'a'); assert.notStrictEqual(r2, r1); assert.equal(r2.length, 2);`],
      ['each call makes a new instance', `assert.notStrictEqual(mod.makeSelectTodosByUser(), mod.makeSelectTodosByUser());`],
    ],
    hints: ['Every variable that holds cache state must live inside the factory, not at module level.', "Inside the factory, keep `lastTodos`, `lastUserId` and `lastResult`. Recompute with `state.todos.filter((t) => t.userId === userId)` only when either input changed by reference."],
    why: 'A single shared selector called for user A and then user B thrashes its one-entry cache. Giving each component its own instance keeps each cache warm for the one argument that component uses. This is the standard fix for parameterized selectors.',
    skills: ['memoization', 'closures'],
    reviewOf: `${C}/memoized-selectors/selector-with-stats`,
  }),
  tested({
    slug: 'memoize-by-key', title: 'A keyed selector cache with a size limit',
    prompt: [
      'Export `memoizeByKey(compute, maxKeys)`. It returns `select(source, key)`. For each `key` it remembers the last `source` reference and result: if `source` is the same reference as last time for that key, return the cached result; otherwise call `compute(source, key)` and cache it.',
      'Keep at most `maxKeys` keys. When adding a new key would exceed the limit, evict the **least recently used** key (both hits and computes count as use).',
    ].join('\n\n'),
    fn: 'memoizeByKey', params: 'compute, maxKeys',
    sol: code`
      export function memoizeByKey(compute, maxKeys) {
        const cache = new Map();
        return (source, key) => {
          const hit = cache.get(key);
          if (hit && hit.source === source) {
            cache.delete(key);
            cache.set(key, hit);
            return hit.result;
          }
          const result = compute(source, key);
          cache.delete(key);
          cache.set(key, { source, result });
          if (cache.size > maxKeys) cache.delete(cache.keys().next().value);
          return result;
        };
      }`,
    tests: [
      ['caches per key', `let runs = 0; const sel = mod.memoizeByKey((src, k) => { runs++; return src.filter((x) => x.k === k); }, 5); const src = [{ k: 'a' }, { k: 'b' }];
const a = sel(src, 'a'); const b = sel(src, 'b'); assert.strictEqual(sel(src, 'a'), a); assert.strictEqual(sel(src, 'b'), b); assert.equal(runs, 2);`],
      ['a new source recomputes that key', `let runs = 0; const sel = mod.memoizeByKey(() => { runs++; return {}; }, 5); sel([1], 'a'); sel([1], 'a'); assert.equal(runs, 2); const s = [1]; sel(s, 'a'); sel(s, 'a'); assert.equal(runs, 3);`],
      ['evicts the least recently used key', `let runs = 0; const sel = mod.memoizeByKey((s, k) => { runs++; return k; }, 2); const s = {};
sel(s, 'a'); sel(s, 'b'); sel(s, 'a'); sel(s, 'c'); assert.equal(runs, 3); sel(s, 'a'); assert.equal(runs, 3); sel(s, 'b'); assert.equal(runs, 4);`],
    ],
    hints: ['A `Map` keeps insertion order; delete and re-set a key to mark it most recent.', 'The first key from `cache.keys()` is the least recently used.'],
    why: 'Keying the cache by argument fixes the thrashing problem without needing one selector per component. The size limit matters because keys are unbounded (every product id, every user id), and LRU eviction keeps the entries that are actually in use.',
    skills: ['memoization', 'caching'],
  }),
  drill({
    slug: 'evaluation-order', title: 'Order a graph of derived values',
    prompt: 'Export `evaluationOrder(graph)`. `graph` maps each derived value name to the names it depends on (names not in `graph` are raw state and are ignored). Return the names of `graph` in an order where every value comes after its dependencies. When several values are ready at the same time, take them in alphabetical order. Assume there are no cycles.',
    fn: 'evaluationOrder', params: 'graph',
    sol: code`
      export function evaluationOrder(graph) {
        const done = new Set();
        const order = [];
        const names = Object.keys(graph).sort();
        while (order.length < names.length) {
          const ready = names.find((n) => !done.has(n) && graph[n].every((d) => !(d in graph) || done.has(d)));
          done.add(ready);
          order.push(ready);
        }
        return order;
      }`,
    cases: [
      [[{ total: ['subtotal', 'tax'], tax: ['subtotal'], subtotal: ['items'] }], ['subtotal', 'tax', 'total']],
      [[{ visible: ['todos', 'filter'], count: ['visible'], label: ['count', 'user'] }], ['visible', 'count', 'label']],
      [[{ b: [], a: [], c: ['a', 'b'] }], ['a', 'b', 'c']],
      [[{}], []],
    ],
    hints: ['Repeatedly pick the alphabetically first name whose graph dependencies are all done.', "Ignore dependencies that are not keys of `graph` (raw state). Loop while names remain: sort the ready names, take the first, mark it done, and repeat."],
    why: 'Derived state forms a graph: a total depends on a subtotal that depends on items. Computing in dependency order is what selector libraries do implicitly by calling input selectors first. Spelling the order out shows why a cycle between derived values could never be computed.',
  }),
  parsonsEx({
    slug: 'parsons-create-selector', title: 'createSelector body',
    prompt: 'Arrange the lines into the selector returned by `createSelector`, which only reruns `combiner` when an input changed.',
    lines: [
      'return (...args) => {',
      '  const values = inputs.map((sel) => sel(...args));',
      '  const same = last !== null && values.every((v, i) => Object.is(v, last[i]));',
      '  if (same) return result;',
      '  last = values;',
      '  result = combiner(...values);',
      '  return result;',
      '};',
    ],
    distractors: ['  const same = JSON.stringify(values) === JSON.stringify(last);'],
    hints: ['The comparison needs `values`, so `values` comes first.'],
    explanation: 'Input values are computed, compared by reference with the previous ones, and the cached result returned early on a match. Otherwise the inputs are saved and the combiner runs. Stringifying (the distractor) is slow on big state and ignores reference identity.',
    skills: ['memoization'],
  }),
  spotEx({
    slug: 'spot-sort-in-combiner', title: 'The selector that reorders the store',
    prompt: 'After a component calls `selectByPrice(state)` once, `state.products` itself is sorted by price, and the "newest first" list elsewhere shows the wrong order. Click the line that causes it.',
    code: code`
      const selectProducts = (state) => state.products;
      const selectByPrice = createSelector(
        [selectProducts],
        (products) => products.sort((a, b) => a.price - b.price),
      );`,
    bugLines: [4],
    hints: ['Does `sort` return a new array?'],
    explanation: '`Array.prototype.sort` sorts in place and returns the same array, so the combiner reorders the store\'s own `products` array. Copy first: `[...products].sort(...)` (or `products.toSorted(...)`).',
    skills: ['debugging', 'immutability'],
  }),
  fillEx({
    slug: 'fill-selector-inputs', title: 'Cheap inputs, expensive combiner',
    prompt: 'Complete the memoized selector so unrelated actions return the cached array.',
    template: 'const selectOpenTasks = createSelector(\n  [(state) => state.___],\n  (tasks) => tasks.___((t) => !t.done),\n);\n\n// Same reference after an unrelated action?\nselectOpenTasks(s1) ___ selectOpenTasks({ ...s1, sidebarOpen: true }); // true',
    blanks: [['tasks'], ['filter'], ['===', '==']],
    hints: ['The input selector should only read a property.'],
    explanation: 'The input selector reads `state.tasks`, which keeps its reference across unrelated actions, so the combiner\'s `filter` runs only when tasks change. The same cached array comes back, so `===` is true.',
    skills: ['memoization'],
  }),
  tested({
    slug: 'selector-with-stats', title: 'Challenge: an instrumented selector', difficulty: 3,
    prompt: [
      'Export `createSelectorWithStats(inputSelectors, combiner, resultEquals)`. It behaves like `createSelector` (recompute only when some input value changed by `Object.is`), plus:',
      '- `selector.recomputations()` returns how many times `combiner` ran; `selector.resetRecomputations()` sets it to 0.',
      '- `resultEquals` is optional. When given and a recomputed result is `resultEquals`-equal to the previous result, return (and keep) the **previous** result object instead of the new one.',
      'Input selectors may themselves be memoized selectors, so a combined selector built from them must still return the same reference when nothing changed.',
    ].join('\n'),
    fn: 'createSelectorWithStats', params: 'inputSelectors, combiner, resultEquals',
    sol: code`
      export function createSelectorWithStats(inputSelectors, combiner, resultEquals) {
        let lastInputs = null;
        let lastResult;
        let count = 0;
        const selector = (...args) => {
          const values = inputSelectors.map((sel) => sel(...args));
          if (lastInputs && values.every((v, i) => Object.is(v, lastInputs[i]))) return lastResult;
          lastInputs = values;
          count++;
          const next = combiner(...values);
          if (!(resultEquals && count > 1 && resultEquals(next, lastResult))) lastResult = next;
          return lastResult;
        };
        selector.recomputations = () => count;
        selector.resetRecomputations = () => { count = 0; };
        return selector;
      }`,
    tests: [
      ['counts recomputations', `const sel = mod.createSelectorWithStats([(s) => s.a], (a) => a * 2); sel({ a: 1 }); sel({ a: 1 }); sel({ a: 2 }); assert.equal(sel.recomputations(), 2); sel.resetRecomputations(); assert.equal(sel.recomputations(), 0); sel({ a: 3 }); assert.equal(sel.recomputations(), 1);`],
      ['resultEquals keeps the old reference', `const sameIds = (x, y) => x.length === y.length && x.every((t, i) => t.id === y[i].id);
const sel = mod.createSelectorWithStats([(s) => s.todos], (todos) => todos.filter((t) => !t.done), sameIds);
const t1 = { id: 1, done: false, text: 'a' }; const r1 = sel({ todos: [t1, { id: 2, done: true }] }); const r2 = sel({ todos: [t1, { id: 2, done: true, text: 'edited' }] });
assert.strictEqual(r2, r1); assert.equal(sel.recomputations(), 2); const r3 = sel({ todos: [{ id: 3, done: false }] }); assert.notStrictEqual(r3, r1);`],
      ['composes memoized selectors', `const selDone = mod.createSelectorWithStats([(s) => s.todos], (todos) => todos.filter((t) => t.done));
const selCount = mod.createSelectorWithStats([selDone], (done) => ({ n: done.length }));
const todos = [{ done: true }, { done: false }]; const c1 = selCount({ todos, ui: 1 }); const c2 = selCount({ todos, ui: 2 }); assert.strictEqual(c2, c1); assert.equal(selDone.recomputations(), 1); assert.equal(selCount.recomputations(), 1);
selCount({ todos: [...todos, { done: true }], ui: 2 }); assert.equal(selCount.recomputations(), 2); assert.equal(selCount({ todos: [{ done: true }, { done: true }] }).n, 2);`],
      ['works without resultEquals', `const sel = mod.createSelectorWithStats([(s) => s.x], (x) => ({ x })); const r1 = sel({ x: 1 }); const r2 = sel({ x: 2 }); assert.notStrictEqual(r1, r2); assert.deepStrictEqual(r2, { x: 2 });`],
    ],
    hints: ['Attach `recomputations` and `resetRecomputations` as properties of the selector function.', 'Only consult `resultEquals` when there is a previous result to compare with.', 'Composition works automatically if every selector returns a stable reference when its inputs did not change.'],
    why: 'Counting recomputations is how you prove a selector is memoized in tests, and how you find one that is not. `resultEquals` handles the case where inputs changed but the output did not (an edit to a done todo does not change the open list), so downstream selectors and subscribers stay quiet. Composition only works because each layer returns stable references.',
    skills: ['memoization', 'testing'],
  }),
]);

export default module_('derived', 'Derived State & Memoized Selectors', [selectors, memoized]);
