import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab for React State & Effects: the whole course (useState semantics, immutable updates,
// reducers, derived state, effects and cleanup, fetch lifecycles, lifting state, and the systems view),
// practiced through recall, Parsons problems, completion, spot-the-bug, matching, and worked examples.
// Snippets follow the course's simulation convention: components are pure functions returning
// { type, props, children } element objects, and hook logic is modeled as plain functions.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about this course: how \`setState\` behaves, the immutable update catalog, reducers, derived state, effects and cleanup, fetch state machines, lifting state, and client caches. **Answer it in your head (or out loud) before you flip.** Pulling an answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back soon.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *Count is 5. A handler calls \`setCount(count + 1)\` twice. What is \`count\` on the next render?*

1. Commit to an answer first, for example "7".
2. Flip: the answer is **6**. Both calls read the same render-time \`count\` of 5, so both schedule "become 6". Only the updater form, \`setCount((prev) => prev + 1)\`, builds on the pending value.
3. You said 7, so press **Again**. Being wrong and then seeing why is one of the strongest ways to learn, and this exact mistake is the root of many real stale-state bugs.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Memorizing the rule without the reason. For React state, the "why" (references, closures, render timing) is what lets you debug a case you have never seen.
`, [
  flashcard({ slug: 'card-replace-not-merge', front: "State is `{ name: 'Ada', age: 36 }`. What is the state after `setUser({ age: 37 })`?", back: "Exactly `{ age: 37 }`. The `useState` setter **replaces** the state; it does not merge. Keep other fields with `setUser((prev) => ({ ...prev, age: 37 }))`.", explanation: 'Class components merged with `this.setState`, but the hook does not. Any field you leave out is gone.', skills: ['immutability'] }),
  flashcard({ slug: 'card-batching', front: 'Count is 5. A click handler calls `setCount(count + 1)` twice. What is `count` on the next render?', back: '**6**. Both calls read the same render-time value 5 and schedule "set to 6". React batches them into one re-render.', explanation: 'The handler closes over the `count` of the render it came from. Calling the setter does not change that variable.', skills: ['closures'] }),
  flashcard({ slug: 'card-updater', front: 'Why does `setCount((prev) => prev + 1)` called twice add 2?', back: 'An **updater function** receives the pending value, not the render-time value. React applies queued updaters in order: 5 becomes 6, then 6 becomes 7.', explanation: 'Use the updater form whenever the next state depends on the previous state.', skills: ['closures'] }),
  flashcard({ slug: 'card-not-immediate', front: 'Right after `setCount(10)` in a handler, what does `console.log(count)` print?', back: 'The **old** value. The setter schedules a re-render; the new value arrives as `count` in the next render of the component.', explanation: '`count` is a constant for the whole render. The setter cannot reach back and change it.', skills: ['closures'] }),
  flashcard({ slug: 'card-stale-interval', front: 'An interval set up once runs `setSeconds(seconds + 1)` every second. Why does the display stop at 1?', back: 'The interval callback closed over `seconds` from the first render (0), so it keeps setting 0 + 1. Fix it with `setSeconds((s) => s + 1)`.', explanation: 'A callback created once keeps the values from the render that created it. That is a stale closure.', skills: ['closures'] }),
  flashcard({ slug: 'card-why-new-ref', front: 'Why does `todos.push(item); setTodos(todos)` fail to re-render?', back: 'React compares old and new state with `Object.is`. After `push` it is the **same array reference**, so React sees no change and bails out.', explanation: 'Every update must produce a new object or array along the changed path.', skills: ['immutability'] }),
  flashcard({ slug: 'card-shallow-spread', front: 'After `const next = { ...state }; next.settings.theme = "dark";`, what happened to `state.settings.theme`?', back: 'It changed too. Spread is **shallow**: `next.settings` is the same object as `state.settings`. Spread every level you change: `{ ...state, settings: { ...state.settings, theme } }`.', explanation: 'Shallow copies share nested objects, so mutating a nested field still mutates the old state.', skills: ['immutability'] }),
  flashcard({ slug: 'card-mutating-methods', front: 'Name four array methods that mutate in place, and a safe replacement for each.', back: '`push` → `[...arr, x]`; `splice` → `filter` or `slice` + spread; `sort` → `toSorted` or `[...arr].sort()`; `reverse` → `toReversed` or `[...arr].reverse()`.', explanation: 'The mutating methods change the array React already holds, which breaks reference comparison.', skills: ['immutability'] }),
  flashcard({ slug: 'card-remove-key', front: 'How do you remove key `k` from an object without mutating it?', back: 'Rest destructuring: `const { [k]: _removed, ...rest } = obj;` then use `rest`. `delete obj[k]` mutates.', explanation: 'The rest object is a new object holding every other key.', skills: ['immutability'] }),
  flashcard({ slug: 'card-reducer-contract', front: 'What is the contract of a reducer?', back: 'A pure function `(state, action) => nextState`: no mutation of its inputs, no side effects, and the same inputs always give the same output.', explanation: 'Purity is what makes reducers easy to test and safe to replay from an action log.', skills: ['reducers'] }),
  flashcard({ slug: 'card-unknown-action', front: 'What should a reducer return for an action type it does not recognize?', back: 'The current `state`, unchanged (same reference). Returning `undefined` destroys the state; returning a copy forces a pointless re-render.', explanation: 'The `default` branch of the switch is the safety net for typos and actions meant for other reducers.', skills: ['reducers'] }),
  flashcard({ slug: 'card-action-shape', front: 'What belongs in an action object?', back: "A `type` string naming **what happened** plus the facts of the event, for example `{ type: 'ADD_ITEM', id: 'sku1' }`. Not the computed next state.", explanation: 'Actions describe events; the reducer owns the logic. Fat actions spread that logic across every dispatch site.', skills: ['reducers'] }),
  flashcard({ slug: 'card-lazy-init', front: 'What does the third argument in `useReducer(reducer, arg, init)` do?', back: 'React calls `init(arg)` once, on the first render, to build the initial state. Later renders skip it, so expensive setup (like parsing saved JSON) runs only once.', explanation: 'Passing `init(arg)` directly as the second argument would run it on every render and throw the result away.', skills: ['reducers'] }),
  flashcard({ slug: 'card-when-usereducer', front: 'When is `useReducer` a better fit than several `useState` calls?', back: 'When many events update the same piece of state, or when the next state depends on several fields at once. One reducer keeps every transition in one testable place.', explanation: 'Scattered setters across handlers make it easy for one code path to forget a field.', skills: ['reducers'] }),
  flashcard({ slug: 'card-derived-rule', front: 'What is the redundancy rule for state?', back: 'If a value can be **computed** from props or existing state, do not store it. Store the minimal facts and derive the rest during render.', explanation: 'Stored copies drift when one code path forgets to update them; derived values are recomputed every render.', skills: ['data-transformation'] }),
  flashcard({ slug: 'card-selector', front: 'What is a selector?', back: 'A pure function `(state) => view` that computes derived data, such as `selectCartTotal(state)` or `visibleTodos(todos, filter)`.', explanation: 'Selectors are easy to test and can be shared by every component that needs the same view.', skills: ['data-transformation'] }),
  flashcard({ slug: 'card-usememo', front: 'What is `useMemo`, mechanically?', back: 'A cache of the **last** inputs and result. If every dependency is `Object.is`-equal to last time, it returns the cached result; otherwise it recomputes.', explanation: 'Use it only for genuinely expensive derivations. For cheap ones, the comparison costs more than recomputing.', skills: ['memoization'] }),
  flashcard({ slug: 'card-three-homes', front: 'What are the three homes for code in a component?', back: '**Render** (pure computation of what to show), **event handlers** (side effects caused by a user action), and **effects** (synchronizing with an external system).', explanation: 'Most effect bugs are code in the wrong home, such as deriving state in an effect.' }),
  flashcard({ slug: 'card-deps-semantics', front: 'When does an effect run with no deps array, with `[]`, and with `[a, b]`?', back: 'No array: after every render. `[]`: after the first render only. `[a, b]`: after renders where `a` or `b` changed since the last run.', explanation: 'The deps array decides when the effect re-synchronizes.' }),
  flashcard({ slug: 'card-object-is-deps', front: 'Why does `useEffect(fn, [{ id }])` run after every render?', back: 'Deps are compared with `Object.is`, and `{ id }` is a **new object** each render. Depend on the primitive `id` instead.', explanation: 'The comparison is shallow and by reference, so inline objects, arrays, and functions always look changed.' }),
  flashcard({ slug: 'card-cleanup-when', front: 'When does an effect cleanup function run?', back: 'Before **every** re-run of that effect (when deps changed), and once more when the component unmounts.', explanation: 'Thinking "cleanup only runs at unmount" is how doubled subscriptions happen when deps change.', skills: ['event-driven'] }),
  flashcard({ slug: 'card-cleanup-closure', front: 'Room changes from "a" to "b". Which room does the cleanup that runs before the new setup unsubscribe?', back: '**"a"**. The cleanup was returned by the previous setup, so it closed over the old `roomId`.', explanation: 'Each setup owns its matching teardown through a closure, which is exactly what you want.', skills: ['closures'] }),
  flashcard({ slug: 'card-union-vs-booleans', front: 'Why model a fetch as `{ status: "loading" } | { status: "success", data } | ...` instead of `isLoading`, `data`, and `error`?', back: 'Three independent fields allow nonsense combinations like loading **and** error. One `status` field makes illegal states unrepresentable, and the UI is a single switch.', explanation: 'Each union member carries only the fields that make sense for that state.', skills: ['discriminated-unions'] }),
  flashcard({ slug: 'card-latest-guard', front: 'How do you stop a slow, older response from overwriting newer results?', back: 'Tag each request with an increasing id (`const id = ++latest`), and after the `await`, drop the response if `id !== latest`.', explanation: 'Blocking new requests while one is loading is the wrong fix; ignoring stale responses is the right one.', skills: ['async-control-flow'] }),
  flashcard({ slug: 'card-lifting', front: 'Two sibling components must show the same changing value. Where does the state live?', back: 'In their **closest common parent**. The parent passes the value down as a prop and a callback down so children can request changes.', explanation: 'One owner means one source of truth; data flows down and events flow up.', skills: ['react-rendering'] }),
  flashcard({ slug: 'card-controlled', front: 'What makes a component "controlled"?', back: 'Its displayed value comes from a prop, and every change is reported through a callback prop instead of being stored locally.', explanation: 'A controlled input has no private copy, so it can never drift from the parent state.', skills: ['react-rendering'] }),
  flashcard({ slug: 'card-swr', front: 'What does stale-while-revalidate do with a stale cache entry?', back: 'Shows the cached data **immediately** and starts a background refetch. Fresh entries are shown with no request; expired or missing ones show a spinner and fetch.', explanation: 'It trades a little freshness for a fast screen, and the cache converges a moment later.', skills: ['caching'] }),
  flashcard({ slug: 'card-optimistic-rollback', front: 'An optimistic "like" fails. How should the screen roll back?', back: 'Drop the failed op from the pending list and recompute `view = pending.reduce(applyOp, confirmed)`. Do not subtract 1 by hand.', explanation: 'Other ops may have landed in between, so inverse arithmetic can produce a value that never existed.', skills: ['consistency'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order. It isolates **program structure**: what must happen first, what belongs inside a block, and what is returned. You do not have to recall syntax from scratch.

Some problems include **distractors**: plausible lines that do not belong. In this course the distractors are usually the classic state bugs: a mutation, a stale value, or a cleanup that runs too early. Leave them out.

### Worked example

Goal: an updater factory \`makeAppend(msg)\` that returns \`(prev) => nextArray\`. Scrambled:

\`\`\`js
  return (prev) => [...prev, msg];
}
function makeAppend(msg) {
  return (prev) => { prev.push(msg); return prev; };
\`\`\`

Reasoning: the signature comes first and the closing brace last. Two return lines are offered. The one that pushes into \`prev\` mutates the pending state and returns the same reference, so React would bail out. The spread version builds a new array. Keep it and leave the other out.

### Common mistakes

- Ignoring indentation. It is a strong hint about nesting.
- Picking the mutating line because it "looks simpler". In this course, a line that changes its input is almost always the distractor.
- Putting a guard after the line it is supposed to protect.
`, [
  parsonsEx({
    slug: 'parsons-append-factory', title: 'Updater factory: append', difficulty: 1,
    prompt: 'Arrange the lines into `makeAppend(msg)`, which returns an updater `(prev) => next` that adds `msg` to the end of a messages array without mutating it.',
    lines: ['function makeAppend(msg) {', '  return (prev) => [...prev, msg];', '}'],
    distractors: ['  return (prev) => { prev.push(msg); return prev; };'],
    hints: ['An updater must return a new array, not the one it was given.'],
    explanation: 'The returned updater receives the pending array and builds a new one with spread, so React sees a new reference. The distractor pushes into `prev` and returns the same array, which mutates state and makes React skip the re-render.',
    skills: ['immutability', 'closures'],
  }),
  parsonsEx({
    slug: 'parsons-set-city', title: 'Update a nested field',
    prompt: "Arrange the lines into `setCity(user, city)`, which returns a new user whose `address.city` is `city`. Every other field, including the rest of `address`, must be kept.",
    lines: ['function setCity(user, city) {', '  return {', '    ...user,', '    address: { ...user.address, city },', '  };', '}'],
    distractors: ['    address: { city },'],
    hints: ['Spread is shallow, so each level you change needs its own spread.', 'If `...user` came after `address`, which value would win?'],
    explanation: 'The outer spread copies the user, then `address` overrides that one key with a new object that copies the old address and replaces `city`. The spread must come first because later keys win. The distractor would drop `street`, `zip`, and every other address field.',
    skills: ['immutability'],
  }),
  parsonsEx({
    slug: 'parsons-remove-key', title: 'Remove an object key', difficulty: 1,
    prompt: 'Arrange the lines into `removeKey(obj, key)`, which returns a copy of `obj` without `key` and leaves `obj` untouched.',
    lines: ['function removeKey(obj, key) {', '  const { [key]: _removed, ...rest } = obj;', '  return rest;', '}'],
    distractors: ['  delete obj[key];'],
    hints: ['Rest destructuring collects every key you did not name.'],
    explanation: 'The computed key pulls the unwanted property into `_removed`, and `...rest` collects everything else into a brand new object. `delete obj[key]` would mutate the original state object.',
    skills: ['immutability'],
  }),
  parsonsEx({
    slug: 'parsons-move-item', title: 'Move an item (drag and drop)',
    prompt: 'Arrange the lines into `moveItem(items, from, to)`, which returns a new array with the item at index `from` moved to index `to`. The input array must not change.',
    lines: ['function moveItem(items, from, to) {', '  const next = [...items];', '  const [moved] = next.splice(from, 1);', '  next.splice(to, 0, moved);', '  return next;', '}'],
    distractors: ['  const next = items;'],
    hints: ['`splice` mutates, so it is only safe on a copy you own.', 'You must remove the item before you can insert it.'],
    explanation: 'Copying first makes `next` a private array, so mutating it with `splice` is safe. The first `splice` removes the item and the second inserts it at the new index. The distractor only copies the reference, so both splices would mutate the original state.',
    skills: ['immutability'],
  }),
  parsonsEx({
    slug: 'parsons-cart-add', title: 'Cart reducer: ADD_ITEM',
    prompt: "Arrange the lines into `cartReducer(state, action)`. For `{ type: 'ADD_ITEM', id }`, add `{ id, qty: 1 }` if the item is new, otherwise increase its `qty` by 1. Any other action returns `state` unchanged.",
    lines: [
      'function cartReducer(state, action) {',
      "  if (action.type !== 'ADD_ITEM') return state;",
      '  const existing = state.items.find((i) => i.id === action.id);',
      '  if (!existing) return { ...state, items: [...state.items, { id: action.id, qty: 1 }] };',
      '  return { ...state, items: state.items.map((i) => (i.id === action.id ? { ...i, qty: i.qty + 1 } : i)) };',
      '}',
    ],
    distractors: ['  if (existing) existing.qty++;'],
    hints: ['Handle actions this reducer does not own first.', 'The new-item case returns early; the increment case is the fallthrough.'],
    explanation: 'The guard passes unknown actions through untouched. `find` decides between the two cases: a new item is appended with spread, and an existing one is replaced by a new object inside `map`. The distractor mutates the item object that the previous state still holds.',
    skills: ['reducers', 'immutability'],
  }),
  parsonsEx({
    slug: 'parsons-replay', title: 'Replay an action log',
    prompt: 'Arrange the lines into `replay(reducer, initial, actions)`, which runs every action through the reducer in order and returns the final state.',
    lines: ['function replay(reducer, initial, actions) {', '  let state = initial;', '  for (const action of actions) {', '    state = reducer(state, action);', '  }', '  return state;', '}'],
    distractors: ['    reducer(state, action);'],
    hints: ['A reducer returns the next state. What must you do with that return value?'],
    explanation: 'Each reducer call returns a new state, which becomes the input for the next action. The distractor throws the return value away, so a pure reducer would leave `state` at `initial` forever. This loop is `actions.reduce(reducer, initial)` written out.',
    skills: ['reducers'],
  }),
  parsonsEx({
    slug: 'parsons-visible-todos', title: 'Derived view: visible todos', difficulty: 1,
    prompt: "Arrange the lines into `visibleTodos(todos, filter)`. `filter` is `'all'`, `'done'`, or `'open'`. Return the todos to show, computed from the list, never stored.",
    lines: ['function visibleTodos(todos, filter) {', "  if (filter === 'all') return todos;", "  const wantDone = filter === 'done';", '  return todos.filter((t) => t.done === wantDone);', '}'],
    hints: ['The `all` case needs no work at all.'],
    explanation: 'A selector computes the view from the source list every render, so it can never drift. The `all` case returns the list as-is; otherwise `wantDone` turns the filter name into the boolean each todo is compared with.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-memoize-last', title: 'Build useMemo’s engine',
    prompt: 'Arrange the lines into `memoizeLast(fn)`, which returns a function that recomputes `fn(arg)` only when `arg` differs (by `Object.is`) from the previous call.',
    lines: ['function memoizeLast(fn) {', '  let cache = null;', '  return (arg) => {', '    if (cache && Object.is(cache.arg, arg)) return cache.result;', '    cache = { arg, result: fn(arg) };', '    return cache.result;', '  };', '}'],
    distractors: ['    return fn(arg);'],
    hints: ['The cache must outlive each call, so it lives outside the returned function.', 'Check the cache before computing.'],
    explanation: 'The returned function closes over `cache`, which remembers the last argument and result. A hit returns early; a miss computes, stores, and returns. The distractor calls `fn` every time and makes the cache pointless.',
    skills: ['memoization', 'closures'],
  }),
  parsonsEx({
    slug: 'parsons-deps-equal', title: 'Compare dependency arrays',
    prompt: 'Arrange the lines into `depsEqual(prev, next)`, React-style: `undefined` prev deps (first run) are never equal, different lengths are not equal, and entries are compared with `Object.is`.',
    lines: ['function depsEqual(prev, next) {', '  if (prev === undefined) return false;', '  if (prev.length !== next.length) return false;', '  for (let i = 0; i < prev.length; i++) {', '    if (!Object.is(prev[i], next[i])) return false;', '  }', '  return true;', '}'],
    distractors: ['    if (prev[i] !== next[i]) return true;'],
    hints: ['You cannot read `prev.length` until you know `prev` exists.', 'Return `true` only after every entry matched.'],
    explanation: 'The `undefined` check must come before `prev.length`, or the first run would throw. The loop returns `false` at the first mismatch, and only a full pass returns `true`. `Object.is` also treats `NaN` as equal to itself, which `!==` does not.',
  }),
  parsonsEx({
    slug: 'parsons-subscribe-effect', title: 'Effect with cleanup', difficulty: 1,
    prompt: 'Arrange the lines into the effect body `subscribeEffect(bus, roomId, onMessage)`. It subscribes, and returns a cleanup that unsubscribes later. `bus.subscribe` returns an unsubscribe function.',
    lines: ['function subscribeEffect(bus, roomId, onMessage) {', '  const unsubscribe = bus.subscribe(roomId, onMessage);', '  return () => unsubscribe();', '}'],
    distractors: ['  return unsubscribe();'],
    hints: ['React wants a function it can call later, not the result of calling it now.'],
    explanation: 'An effect returns its cleanup as a function, and React calls it before the next run and at unmount. The distractor calls `unsubscribe` immediately, so the subscription is torn down the moment it is created.',
    skills: ['event-driven', 'closures'],
  }),
  parsonsEx({
    slug: 'parsons-compose-cleanups', title: 'Compose cleanups',
    prompt: 'Arrange the lines into `composeCleanups(cleanups)`, which returns one cleanup function that calls every cleanup in the array in **reverse** order (last set up, first torn down).',
    lines: ['function composeCleanups(cleanups) {', '  return () => {', '    for (let i = cleanups.length - 1; i >= 0; i--) {', '      cleanups[i]();', '    }', '  };', '}'],
    distractors: ['    for (let i = 0; i < cleanups.length; i++) {'],
    hints: ['Reverse order means the loop starts at the last index.'],
    explanation: 'Teardown usually runs in the opposite order of setup, like closing nested resources. The loop walks from the last index down to 0, and the whole loop is wrapped in a function so nothing runs until React calls the cleanup.',
    skills: ['event-driven'],
  }),
  parsonsEx({
    slug: 'parsons-load-dispatch', title: 'Dispatch around an async call',
    prompt: "Arrange the lines into `load(dispatch, fetcher, query)`: dispatch `request`, await the fetcher, then dispatch `success` with the data or `failure` with the error message.",
    lines: ['async function load(dispatch, fetcher, query) {', "  dispatch({ type: 'request' });", '  try {', '    const data = await fetcher(query);', "    dispatch({ type: 'success', data });", '  } catch (err) {', "    dispatch({ type: 'failure', error: err.message });", '  }', '}'],
    hints: ['`request` must be dispatched before the await so the spinner shows at once.', '`success` belongs inside `try`, right after the data arrives.'],
    explanation: 'The request action moves the state to loading before any waiting happens. `success` sits right after the `await` inside `try`, so it only runs when the fetch resolved. A rejection jumps to `catch`, which dispatches `failure`.',
    skills: ['async-control-flow', 'reducers'],
  }),
  parsonsEx({
    slug: 'parsons-latest-guard', title: 'The stale-response guard',
    prompt: 'Arrange the lines into `makeSearch(fetchData, show)`. The returned async function must only `show` the response of the **latest** search, even when an older request resolves later.',
    lines: ['function makeSearch(fetchData, show) {', '  let latest = 0;', '  return async (q) => {', '    const id = ++latest;', '    const data = await fetchData(q);', '    if (id !== latest) return;', '    show(data);', '  };', '}'],
    distractors: ['    if (loading) return;'],
    hints: ['The id must be taken before the await, and checked after it.'],
    explanation: 'Each call takes the next id before waiting. After the `await`, a newer call may have bumped `latest`, so an older response sees `id !== latest` and returns without showing anything. The distractor blocks new searches instead of ignoring stale responses.',
    skills: ['async-control-flow', 'closures'],
  }),
  parsonsEx({
    slug: 'parsons-stepper', title: 'Controlled stepper element',
    prompt: 'Arrange the lines into a controlled `Stepper({ value, onChange })` element tree: a `div` whose children are, in order, a minus button, a `span` showing the value, and a plus button. The stepper keeps no state of its own.',
    lines: [
      'function Stepper({ value, onChange }) {',
      "  return { type: 'div', props: {}, children: [",
      "    { type: 'button', props: { onClick: () => onChange(value - 1) }, children: ['-'] },",
      "    { type: 'span', props: {}, children: [String(value)] },",
      "    { type: 'button', props: { onClick: () => onChange(value + 1) }, children: ['+'] },",
      '  ] };',
      '}',
    ],
    distractors: ['  const [count, setCount] = useState(value);'],
    hints: ['A controlled component reads its value from props and reports changes up.'],
    explanation: 'The stepper is a pure projection: it shows `value` and asks the parent for `value - 1` or `value + 1` through `onChange`. The distractor would give the child its own copy of the value, a second source of truth that drifts from the parent.',
    skills: ['react-rendering'],
  }),
  parsonsEx({
    slug: 'parsons-freshness', title: 'Classify a cache entry',
    prompt: "Arrange the lines into `freshness(entry, now, { staleAfter, expireAfter })`, which returns `'missing'`, `'fresh'`, `'stale'`, or `'expired'`. The clock is passed in as `now` so the function stays pure.",
    lines: ['function freshness(entry, now, { staleAfter, expireAfter }) {', "  if (!entry) return 'missing';", '  const age = now - entry.fetchedAt;', "  if (age < staleAfter) return 'fresh';", "  if (age < expireAfter) return 'stale';", "  return 'expired';", '}'],
    distractors: ['  const age = Date.now() - entry.fetchedAt;'],
    hints: ['Check the smaller threshold first.', 'The time comes from a parameter, not from the system clock.'],
    explanation: 'A missing entry is handled before reading `fetchedAt`. The thresholds are checked from smallest to largest so each early return is correct. The distractor reads the real clock, which makes the function impure and untestable.',
    skills: ['caching'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished program with a few blanks. They sit between reading code and writing it: you focus on the one decision each blank represents.

Type exactly what belongs in each blank. Extra spaces do not matter. Some blanks accept several spellings, such as different parameter names for the same updater.

### Worked example

\`\`\`js
function toggleDone(todos, id) {
  return todos.___((t) => (t.id === id ? { ...t, done: !t.done } : t));
}
\`\`\`

The blank takes a callback and must return a **new array of the same length**, with one item replaced. That is \`map\`. \`filter\` keeps or drops items (and an object is always truthy, so it would keep all of them), and \`forEach\` returns \`undefined\`.

### Common mistakes

- Typing a whole line when the blank is one token or one short expression.
- Choosing a mutating method (\`sort\`, \`push\`) where the code must produce a new value.
- Forgetting the quotes when the blank is a string literal, such as a \`status\` value.
`, [
  fillEx({
    slug: 'fill-updater', title: 'Build on the pending value',
    prompt: 'Count is 0. Fill the blank with an updater so this handler leaves `count` at 2.',
    template: 'function handleClick() {\n  setCount(count + 1);\n  setCount(___);\n}',
    blanks: [['(prev) => prev + 1', 'prev => prev + 1', '(c) => c + 1', 'c => c + 1', '(n) => n + 1', 'n => n + 1', '(count) => count + 1', 'count => count + 1', '(prevCount) => prevCount + 1', 'prevCount => prevCount + 1']],
    hints: ['A function passed to the setter receives the pending value.'],
    explanation: 'The first call schedules "set to 1". The updater then receives that pending 1 and returns 2. Passing `count + 1` again would read the stale render-time 0 and also schedule 1.',
    skills: ['closures'],
  }),
  fillEx({
    slug: 'fill-merge-spread', title: 'Merge by hand',
    prompt: "Keep every other field of the user while changing `age`. useState will not merge for you.",
    template: 'setUser((prev) => ({ ___prev, age: 37 }));',
    blanks: [['...']],
    hints: ['Copy all the old fields first, then override one.'],
    explanation: 'Spreading `prev` copies every existing field into the new object, and `age: 37` after it overrides one key. Without the spread, the setter would replace the whole state with `{ age: 37 }`.',
    skills: ['immutability'],
  }),
  fillEx({
    slug: 'fill-remove-by-id', title: 'Remove an item',
    prompt: 'Complete `removeById` so it returns a new array without the item whose `id` matches.',
    template: 'function removeById(items, id) {\n  return items.___((item) => item.id !== id);\n}',
    blanks: [['filter']],
    hints: ['You want a new array that keeps only some items.'],
    explanation: '`filter` returns a new array with every item for which the callback is true, so the matching id is dropped. `splice` would remove it by mutating the state array.',
    skills: ['immutability'],
  }),
  fillEx({
    slug: 'fill-nested-spread', title: 'Spread the nested level',
    prompt: "Complete `setTheme` so it changes `state.settings.theme` and keeps the other settings, without mutating anything.",
    template: 'function setTheme(state, theme) {\n  return { ...state, settings: { ___, theme } };\n}',
    blanks: [['...state.settings']],
    hints: ['The inner object needs its own copy of the old settings.'],
    explanation: 'Spread is shallow, so the nested `settings` object needs its own spread. `...state.settings` copies the old settings into a new object, and `theme` overrides one key.',
    skills: ['immutability'],
  }),
  fillEx({
    slug: 'fill-rest-destructure', title: 'Drop a key',
    prompt: 'Complete `removeKey` so `rest` holds every key except `key`.',
    template: 'function removeKey(obj, key) {\n  const { [key]: _gone, ___ } = obj;\n  return rest;\n}',
    blanks: [['...rest']],
    hints: ['Three dots in a destructuring pattern collect the leftovers.'],
    explanation: 'A rest element in object destructuring gathers every property that was not named into a new object. The original object is left alone.',
    skills: ['immutability'],
  }),
  fillEx({
    slug: 'fill-to-sorted', title: 'Sort without mutating',
    prompt: 'Complete `byPrice` so it returns a sorted copy and leaves `items` in its original order.',
    template: 'function byPrice(items) {\n  return items.___((a, b) => a.price - b.price);\n}',
    blanks: [['toSorted']],
    hints: ['`sort` mutates. Its newer sibling returns a copy.'],
    explanation: '`toSorted` returns a new sorted array and leaves the original alone. `items.sort(...)` would reorder the array the parent still holds as state.',
    skills: ['immutability'],
  }),
  fillEx({
    slug: 'fill-reducer-default', title: 'The reducer safety net',
    prompt: 'Complete the `default` branch so unknown actions leave the state exactly as it was.',
    template: "function counterReducer(state, action) {\n  switch (action.type) {\n    case 'INCREMENT': return { count: state.count + 1 };\n    case 'RESET': return { count: 0 };\n    default: return ___;\n  }\n}",
    blanks: [['state']],
    hints: ['Return the same reference so React can skip the re-render.'],
    explanation: 'Returning `state` itself keeps the same reference, so React sees no change. `undefined` would wipe the state, and a copy would force a needless re-render.',
    skills: ['reducers'],
  }),
  fillEx({
    slug: 'fill-action-creator', title: 'An action creator',
    prompt: "Complete the action creator so `addItem('sku1')` returns `{ type: 'ADD_ITEM', id: 'sku1' }`.",
    template: "const addItem = (id) => ({ ___: 'ADD_ITEM', id });",
    blanks: [['type']],
    hints: ['Reducers switch on one field of every action.'],
    explanation: 'Every action carries a `type` string that the reducer switches on. Keeping the shape in an action creator means the dispatch sites cannot misspell it.',
    skills: ['reducers'],
  }),
  fillEx({
    slug: 'fill-lazy-init', title: 'Lazy initial state',
    prompt: 'Pass `parseSaved` so React calls it with `savedJson` only on the first render.',
    template: 'function parseSaved(json) {\n  return json ? JSON.parse(json) : { items: [] };\n}\n\nconst [state, dispatch] = useReducer(reducer, savedJson, ___);',
    blanks: [['parseSaved']],
    hints: ['Pass the function itself, not the result of calling it.'],
    explanation: 'The third argument is an init function. React calls `parseSaved(savedJson)` once to build the initial state and skips it on later renders. Writing `parseSaved(savedJson)` as the second argument would parse on every render.',
    skills: ['reducers'],
  }),
  fillEx({
    slug: 'fill-object-is', title: 'The memo comparison',
    prompt: 'Complete the cache check so it uses the same comparison React uses for deps.',
    template: 'if (cache && Object.___(cache.arg, arg)) return cache.result;',
    blanks: [['is']],
    hints: ['It is like `===` but treats `NaN` as equal to itself.'],
    explanation: '`Object.is` is the comparison React uses for state bailouts and dependency arrays. It differs from `===` only for `NaN` and for `+0` versus `-0`.',
    skills: ['memoization'],
  }),
  fillEx({
    slug: 'fill-deps-title', title: 'Honest dependencies',
    prompt: 'Fill the deps array so the title re-syncs exactly when the unread count changes.',
    template: "useEffect(() => {\n  document.title = unread + ' unread';\n}, [___]);",
    blanks: [['unread']],
    hints: ['List every value from the component that the effect reads.'],
    explanation: 'The effect reads `unread`, so `unread` is its only dependency. React re-runs it after renders where `unread` changed and skips it otherwise.',
  }),
  fillEx({
    slug: 'fill-mount-only', title: 'Run once after mount',
    prompt: 'Fill the blank so the page view is tracked once, after the first render only.',
    template: "useEffect(() => {\n  track('page_view');\n}, ___);",
    blanks: [['[]']],
    hints: ['Which deps array can never change?'],
    explanation: 'An empty deps array has nothing that can change, so the effect runs after the first render and never again. Omitting the array entirely would run it after every render.',
  }),
  fillEx({
    slug: 'fill-return-cleanup', title: 'Return the teardown',
    prompt: 'Fill the blank so React can unsubscribe before the next run and at unmount.',
    template: 'useEffect(() => {\n  const unsubscribe = bus.subscribe(roomId, onMessage);\n  return ___;\n}, [roomId]);',
    blanks: [['unsubscribe', '() => unsubscribe()']],
    hints: ['Return a function; do not call it.'],
    explanation: 'The effect must return a function for React to call later. Returning `unsubscribe` (or an arrow that calls it) works. Returning `unsubscribe()` would tear the subscription down immediately.',
    skills: ['event-driven'],
  }),
  fillEx({
    slug: 'fill-success-status', title: 'A union member',
    prompt: 'Complete the `success` case of the fetch reducer.',
    template: "case 'success': return { status: ___, data: action.data };",
    blanks: [["'success'", '"success"']],
    hints: ['The status value is a string literal.'],
    explanation: 'Each case returns a complete union member. The `success` member has `status: \'success\'` and the data, and nothing else, so there is no old error to clear.',
    skills: ['discriminated-unions', 'reducers'],
  }),
  fillEx({
    slug: 'fill-latest-guard', title: 'Ignore stale responses',
    prompt: 'Complete the guard so a response from an older request is dropped.',
    template: 'const id = ++latest;\nconst data = await fetchData(q);\nif (id ___ latest) return;\nshow(data);',
    blanks: [['!==', '!=', '<']],
    hints: ['A newer request has bumped `latest` past this id.'],
    explanation: 'If another request started during the `await`, `latest` is now larger than `id`, so the strict inequality is true and the stale response is ignored.',
    skills: ['async-control-flow'],
  }),
  fillEx({
    slug: 'fill-callback-up', title: 'Events flow up',
    prompt: 'Complete the controlled `SearchBox` so typing reports the new text to the parent.',
    template: "function SearchBox({ value, onChange }) {\n  return {\n    type: 'input',\n    props: { value, onInput: (text) => ___(text) },\n    children: [],\n  };\n}",
    blanks: [['onChange']],
    hints: ['The child does not store the text. Who owns it?'],
    explanation: 'The parent owns the text and passes `onChange` down. The child calls it with the new text, the parent updates its state, and the new `value` flows back down.',
    skills: ['react-rendering'],
  }),
  fillEx({
    slug: 'fill-vocab-usestate', title: 'useState vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'The useState setter ___ the state instead of merging it. Several setter calls in one handler are ___ into a single re-render. A function passed to the setter, such as prev => prev + 1, is called an ___ function.',
    blanks: [['replaces', 'replace'], ['batched'], ['updater']],
    hints: ['These terms come from the useState semantics lesson.'],
    explanation: 'The setter replaces the whole value, React batches updates from one handler into one render, and updater functions receive the pending value so chained updates compose.',
  }),
  fillEx({
    slug: 'fill-vocab-effects', title: 'Effects vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'An effect synchronizes a component with an ___ system. React runs the ___ function returned by an effect before the effect runs again and when the component unmounts. A value that can be computed from existing state should be ___ during render, not stored.',
    blanks: [['external', 'outside'], ['cleanup'], ['derived', 'computed']],
    hints: ['Think about subscriptions, teardown, and the redundancy rule.'],
    explanation: 'Effects exist for external systems such as subscriptions and timers. Their cleanup functions tear down the previous setup. Derived values are recomputed in render so they never drift from the source.',
  }),
  fillEx({
    slug: 'fill-vocab-fetching', title: 'Fetching vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: "A state like { status: 'loading' } | { status: 'success', data } is a ___ union. Showing cached data at once while refetching in the background is called stale-while-___. Showing a write on screen before the server confirms it is an ___ update.",
    blanks: [['discriminated', 'tagged'], ['revalidate'], ['optimistic']],
    hints: ['These terms come from the fetching and systems view lessons.'],
    explanation: 'The `status` field discriminates the union. Stale-while-revalidate shows old data while fetching new data. Optimistic updates show the expected result before the acknowledgement and reconcile later.',
    skills: ['discriminated-unions'],
  }),
  fillEx({
    slug: 'fill-vocab-data-flow', title: 'Data flow vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'When two siblings need the same state, move it to their closest common ___. Data flows down as props, and events flow ___ through callback props. An input whose value comes from props and reports every change through a callback is called ___.',
    blanks: [['parent', 'ancestor'], ['up', 'upward'], ['controlled']],
    hints: ['These terms come from the lifting state lesson.'],
    explanation: 'Lifting state to the common parent gives one owner. Values travel down as props and change requests travel up through callbacks, and a controlled input is the leaf version of that pattern.',
    skills: ['react-rendering'],
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a description of how it misbehaves. Read the code, trace it with the example in your head, and click the line that causes the bug. A few snippets need two lines changed; the prompt says so.

Locating a fault quickly is a separate skill from writing code. State bugs are especially sneaky because the symptom (a screen that does not update, a count that is off by one, a request that fires twice) usually shows up far from the cause.

### Worked example

\`\`\`js
function addTodo(todos, text) {
  const next = todos;
  next.push({ text, done: false });
  return next;
}
\`\`\`

Symptom: after \`setTodos(addTodo(todos, 'milk'))\`, the list on screen does not change. Trace it: line 2 copies the **reference**, not the array, so \`next === todos\`. Line 3 mutates the state array, and line 4 returns the same reference. React compares with \`Object.is\`, sees no change, and skips the render. The cause is line 2 (it should be \`[...todos]\`), even though the mutation happens on line 3.

### Common mistakes

- Clicking the line where the wrong value *shows up* instead of where it is *created*.
- Stopping at the first suspicious line. Trace the whole example; a guard or dependency list further down may be the real fault.
`, [
  spotEx({
    slug: 'spot-replace-not-merge', title: 'The email disappears', difficulty: 1,
    prompt: "`setUser((prev) => withName(prev, 'Grace'))` turns `{ name: 'Ada', email: 'ada@x.io' }` into `{ name: 'Grace' }`. The email is gone. Click the buggy line.",
    code: code`
      function withName(user, name) {
        return { name };
      }`,
    bugLines: [2],
    hints: ['The setter replaces the state with exactly what the updater returns.'],
    explanation: 'Line 2 builds an object with only `name`, and useState replaces rather than merges. It should copy the old fields first: `return { ...user, name };`.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-loop-setter', title: 'Add three adds one', difficulty: 1,
    prompt: 'Count is 0. After `addThree()` runs, the next render shows `1` instead of `3`. Click the buggy line.',
    code: code`
      function addThree() {
        for (let i = 0; i < 3; i++) {
          setCount(count + 1);
        }
      }`,
    bugLines: [3],
    hints: ['What value of `count` does each call read?'],
    explanation: 'Every iteration reads the same render-time `count` of 0 and schedules "set to 1". Line 3 should use an updater, `setCount((c) => c + 1)`, so each call builds on the pending value.',
    skills: ['debugging', 'closures'],
  }),
  spotEx({
    slug: 'spot-stale-interval', title: 'A timer stuck at 1',
    prompt: 'This stopwatch shows 1 after the first second and then never changes. Click the buggy line.',
    code: code`
      useEffect(() => {
        const id = setInterval(() => {
          setSeconds(seconds + 1);
        }, 1000);
        return () => clearInterval(id);
      }, []);`,
    bugLines: [3],
    hints: ['The interval callback was created once, during the first render.'],
    explanation: 'The callback closed over `seconds` from the first render, which is 0, so every tick sets 0 + 1. Line 3 should be `setSeconds((s) => s + 1)`. The empty deps array and the cleanup are both correct.',
    skills: ['debugging', 'closures'],
  }),
  spotEx({
    slug: 'spot-push-same-ref', title: 'A list that never updates',
    prompt: "`setTodos(addTodo(todos, 'milk'))` does not re-render the list. Click the two lines that must change.",
    code: code`
      function addTodo(todos, text) {
        todos.push({ text, done: false });
        return todos;
      }`,
    bugLines: [2, 3],
    hints: ['React compares the old and new state by reference.', 'The function both mutates its input and returns the same reference.'],
    explanation: 'Line 2 mutates the state array and line 3 returns that same reference, so `Object.is` reports no change and React bails out. Both lines become one: `return [...todos, { text, done: false }];`.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-shallow-nested', title: 'Undo history rewritten',
    prompt: 'An undo stack keeps previous states. After `setTheme(state, "dark")`, the **previous** state in the history also shows `theme: "dark"`. Click the buggy line.',
    code: code`
      function setTheme(state, theme) {
        const next = { ...state };
        next.settings.theme = theme;
        return next;
      }`,
    bugLines: [3],
    hints: ['Spread copies one level. Which object does `next.settings` point to?'],
    explanation: '`next` is a new object, but `next.settings` is still the same object as `state.settings`, so line 3 mutates the old state too. Spread the nested level instead: `return { ...state, settings: { ...state.settings, theme } };`.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-sort-mutates', title: 'The parent list reorders itself',
    prompt: "After `SortedList({ items })` renders, the parent's `items` state is now in alphabetical order too, and its \"original order\" view is broken. Click the buggy line.",
    code: code`
      function SortedList({ items }) {
        const sorted = items.sort((a, b) => a.name.localeCompare(b.name));
        return {
          type: 'ul',
          props: {},
          children: sorted.map((i) => ({ type: 'li', props: { key: i.id }, children: [i.name] })),
        };
      }`,
    bugLines: [2],
    hints: ['Which array methods sort in place?'],
    explanation: '`sort` reorders the array it is called on, which is the parent\'s state passed in as a prop. Line 2 should use `items.toSorted(...)` or `[...items].sort(...)`. Props are read-only.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-filter-not-map', title: 'Toggle does nothing',
    prompt: '`toggleDone(todos, 1)` returns a list where todo 1 still has `done: false`. Click the buggy line.',
    code: code`
      function toggleDone(todos, id) {
        return todos.filter((t) => (t.id === id ? { ...t, done: !t.done } : t));
      }`,
    bugLines: [2],
    hints: ['What does `filter` do with the value your callback returns?'],
    explanation: '`filter` only uses the callback result as true or false, and every object is truthy, so it returns all the original todos unchanged. Line 2 needs `map`, which puts the returned value into the new array.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-default-undefined', title: 'A typo crashes the app',
    prompt: "Dispatching a mistyped `{ type: 'ADD' }` makes the next render throw `TypeError: Cannot read properties of undefined (reading 'count')`. Click the buggy line.",
    code: code`
      function reducer(state, action) {
        switch (action.type) {
          case 'add': return { count: state.count + action.amount };
          case 'reset': return { count: 0 };
          default: return;
        }
      }`,
    bugLines: [5],
    hints: ['What should a reducer return for an action it does not recognize?'],
    explanation: 'The `default` branch returns `undefined`, which becomes the new state, so the next read of `state.count` throws. Line 5 should be `default: return state;`.',
    skills: ['debugging', 'reducers'],
  }),
  spotEx({
    slug: 'spot-reducer-mutates', title: 'Cart badge stuck at 0',
    prompt: 'Dispatching `ADD_ITEM` adds the item to the cart array (you can see it in the debugger), but the cart badge never updates. Click the two lines that must change.',
    code: code`
      function cartReducer(state, action) {
        switch (action.type) {
          case 'ADD_ITEM':
            state.items.push({ id: action.id, qty: 1 });
            return state;
          default:
            return state;
        }
      }`,
    bugLines: [4, 5],
    hints: ['The `default` branch is correct. The `ADD_ITEM` branch is not.', 'React sees the same state reference and skips the render.'],
    explanation: 'Line 4 mutates the existing items array and line 5 returns the same state object, so React bails out. The branch should build new objects: `return { ...state, items: [...state.items, { id: action.id, qty: 1 }] };`. Line 7 is fine: unknown actions should return `state`.',
    skills: ['debugging', 'reducers'],
  }),
  spotEx({
    slug: 'spot-case-fallthrough', title: 'The modal never opens',
    prompt: "`modalReducer({ open: false, id: null }, { type: 'open', id: 7 })` returns `{ open: false, id: null }`. Click the buggy line.",
    code: code`
      function modalReducer(state, action) {
        switch (action.type) {
          case 'open':
            state = { open: true, id: action.id };
          case 'close':
            state = { open: false, id: null };
            break;
        }
        return state;
      }`,
    bugLines: [4],
    hints: ['After the `open` case runs, what stops execution from continuing?'],
    explanation: 'Line 4 has no `break` or `return`, so execution falls through into the `close` case and overwrites the new state. Changing line 4 to `return { open: true, id: action.id };` fixes it, and returning from every case is a safer reducer style anyway.',
    skills: ['debugging', 'reducers'],
  }),
  spotEx({
    slug: 'spot-mirrored-prop', title: 'A stale greeting',
    prompt: 'The parent passes a new `user` after the account switches, but the heading still greets the old name. Click the buggy line.',
    code: code`
      function Greeting({ user }) {
        const [name] = useState(user.name);
        return { type: 'h1', props: {}, children: ['Hi ' + name] };
      }`,
    bugLines: [2],
    hints: ['When does a useState initial value get used?'],
    explanation: 'The initial value passed to `useState` is read only on the first render, so the copy never follows the prop. Line 2 should simply derive from props: `const name = user.name;`.',
    skills: ['debugging', 'data-transformation'],
  }),
  spotEx({
    slug: 'spot-memo-never-misses', title: 'A cache that never updates',
    prompt: '`const area = memoizeLast(square)`. `area(5)` returns 25, but `area(6)` also returns 25. Click the buggy line.',
    code: code`
      function memoizeLast(fn) {
        let cache = null;
        return (arg) => {
          if (cache) return cache.result;
          cache = { arg, result: fn(arg) };
          return cache.result;
        };
      }`,
    bugLines: [4],
    hints: ['A cache hit needs two things to be true. Line 4 checks only one.'],
    explanation: 'Line 4 returns the cached result whenever any cache exists, regardless of the argument. It must also compare the inputs: `if (cache && Object.is(cache.arg, arg)) return cache.result;`.',
    skills: ['debugging', 'memoization'],
  }),
  spotEx({
    slug: 'spot-deps-equal-inverted', title: 'Any match counts as equal',
    prompt: '`depsEqual([1, 2], [1, 3])` returns `true`, so an effect that should re-run is skipped. Click the two lines that must change.',
    code: code`
      function depsEqual(prev, next) {
        if (prev === undefined) return false;
        for (let i = 0; i < prev.length; i++) {
          if (Object.is(prev[i], next[i])) return true;
        }
        return false;
      }`,
    bugLines: [4, 6],
    hints: ['Deps are equal only if **every** entry matches.', 'Return early on the first mismatch, and return true only after the loop.'],
    explanation: 'Line 4 declares the arrays equal as soon as one entry matches, and line 6 reports a full match as unequal. The logic must be inverted: `if (!Object.is(prev[i], next[i])) return false;` inside the loop and `return true;` after it.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-missing-dep', title: 'Stuck in the first room',
    prompt: 'The user switches from room "a" to room "b", but messages from room "a" keep arriving and room "b" stays silent. Click the buggy line.',
    code: code`
      useEffect(() => {
        const unsubscribe = chat.subscribe(roomId, onMessage);
        return unsubscribe;
      }, []);`,
    bugLines: [4],
    hints: ['The effect reads `roomId`. When does it re-run?'],
    explanation: 'With an empty deps array the effect runs only once, so it never tears down room "a" or subscribes to room "b". Line 4 should be `}, [roomId]);`. The setup and the returned cleanup are correct.',
    skills: ['debugging', 'event-driven'],
  }),
  spotEx({
    slug: 'spot-cleanup-called', title: 'No messages ever arrive', difficulty: 1,
    prompt: 'The subscription is created, but no messages ever reach `cb`. The bus log shows `subscribe` immediately followed by `unsubscribe`. Click the buggy line.',
    code: code`
      useEffect(() => {
        const unsub = bus.subscribe(room, cb);
        return unsub();
      }, [room]);`,
    bugLines: [3],
    hints: ['Is line 3 returning a function or calling one?'],
    explanation: 'Line 3 calls `unsub` immediately and returns its result, so the subscription is torn down during setup. Return the function itself: `return unsub;`.',
    skills: ['debugging', 'event-driven'],
  }),
  spotEx({
    slug: 'spot-object-dep', title: 'A fetch on every render',
    prompt: 'The network tab shows `fetchResults` firing after every render, even when `query` has not changed. Click the buggy line.',
    code: code`
      function SearchResults({ query }) {
        const options = { query, limit: 20 };
        useEffect(() => {
          fetchResults(options);
        }, [options]);
      }`,
    bugLines: [5],
    hints: ['How are dependencies compared, and what is `options` on each render?'],
    explanation: 'Deps are compared with `Object.is`, and line 2 creates a new `options` object every render, so the dep always looks changed. Line 5 should depend on the primitive, `[query]`. Better still, build the options object inside the effect.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-request-keeps-error', title: 'Spinner next to an old error',
    prompt: 'After a failed load, the user clicks Retry. The UI now shows the spinner **and** the old "timeout" error banner together. Click the buggy line.',
    code: code`
      function fetchReducer(state, action) {
        switch (action.type) {
          case 'request': return { ...state, status: 'loading' };
          case 'success': return { status: 'success', data: action.data };
          case 'failure': return { status: 'error', error: action.error };
          default: return state;
        }
      }`,
    bugLines: [3],
    hints: ['Which fields does the previous error state carry into the new state?'],
    explanation: 'Spreading the old state on line 3 carries `error: "timeout"` into the loading state, which breaks the union. Each case should return a complete member: `case \'request\': return { status: \'loading\' };`.',
    skills: ['debugging', 'discriminated-unions'],
  }),
  spotEx({
    slug: 'spot-guard-no-increment', title: 'Results never show',
    prompt: 'Searches complete, but `show` is never called, not even for the only search. Click the buggy line.',
    code: code`
      function makeSearch(fetchData, show) {
        let latest = 0;
        return async (q) => {
          const id = latest + 1;
          const data = await fetchData(q);
          if (id !== latest) return;
          show(data);
        };
      }`,
    bugLines: [4],
    hints: ['Does anything ever change `latest`?'],
    explanation: 'Line 4 computes the next id but never stores it, so `latest` stays 0 and `id !== latest` is always true. It should be `const id = ++latest;`, which bumps the shared counter.',
    skills: ['debugging', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-guard-before-await', title: 'Old results win the race',
    prompt: 'The user types "re", then "react". The "re" request is slow and resolves last, and its results replace the "react" results. Click the two lines that must change.',
    code: code`
      function makeSearch(fetchData, show) {
        let latest = 0;
        return async (q) => {
          const id = ++latest;
          if (id !== latest) return;
          const data = await fetchData(q);
          show(data);
        };
      }`,
    bugLines: [5, 6],
    hints: ['When can a newer request start: before or during the wait?', 'The check is in the right form but the wrong place.'],
    explanation: 'Line 5 checks for a newer request before any waiting has happened, so it always passes. Newer requests start during the `await` on line 6. Swapping lines 5 and 6 checks `id !== latest` after the response arrives, which drops the stale one.',
    skills: ['debugging', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-handler-called', title: 'Every todo toggles on render',
    prompt: 'Rendering the list toggles every todo once immediately, and clicking a row afterwards does nothing. Click the buggy line.',
    code: code`
      function TodoRow({ todo, onToggle }) {
        return {
          type: 'li',
          props: { onClick: onToggle(todo.id) },
          children: [todo.text],
        };
      }`,
    bugLines: [4],
    hints: ['Is `onClick` being given a function?'],
    explanation: 'Line 4 calls `onToggle` while building the element, so each row toggles during render and `onClick` receives `undefined`. Pass a function instead: `onClick: () => onToggle(todo.id)`.',
    skills: ['debugging', 'react-rendering'],
  }),
  spotEx({
    slug: 'spot-freshness-order', title: 'Everything looks stale',
    prompt: 'With `staleAfter: 60` and `expireAfter: 600`, an entry fetched 5 seconds ago is classified `"stale"`, so every read triggers a background refetch. Click the two lines that must change.',
    code: code`
      function freshness(entry, now, cfg) {
        if (!entry) return 'missing';
        const age = now - entry.fetchedAt;
        if (age < cfg.expireAfter) return 'stale';
        if (age < cfg.staleAfter) return 'fresh';
        return 'expired';
      }`,
    bugLines: [4, 5],
    hints: ['An age of 5 passes both checks. Which one does it reach first?'],
    explanation: 'Any age under 600 stops at line 4, so the `fresh` branch on line 5 can never run. Swapping lines 4 and 5 checks the smaller threshold first, so young entries are `fresh` and only older ones are `stale`.',
    skills: ['debugging', 'caching'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas, such as a mutating method and its safe replacement, or a deps array and when the effect runs. Seeing related concepts side by side helps you tell apart things that are easy to confuse.

### Worked example

Match each deps array with when the effect runs:

- no array → after every render
- \`[]\` → once, after the first render
- \`[roomId]\` → after renders where \`roomId\` changed

Start with the pairs you are sure of. Each one you place narrows the remaining choices, so the last one or two often fall into place on their own.

### Common mistakes

- Guessing early. Place the pairs you are sure of first, then reason about the rest.
- Matching on a shared word instead of the meaning. "Cleanup" and "unmount" are related, but cleanup also runs before every re-run.
`, [
  matchEx({
    slug: 'match-usestate-rules', title: 'useState rules',
    prompt: 'Match each call with what it does.',
    pairs: [
      ['`setUser({ age: 37 })`', 'Replaces the whole state with that object'],
      ['`setCount((prev) => prev + 1)`', 'Builds on the pending value'],
      ['`setCount(count + 1)` twice in one handler', 'Adds only 1 in total'],
      ['`useState(() => loadDraft())`', 'Runs the initializer on the first render only'],
    ],
    hints: ['Only one of these merges nothing and keeps nothing.'],
    explanation: 'The setter replaces rather than merges. Updater functions chain on the pending value, while two `count + 1` calls read the same stale value. A function passed to `useState` is a lazy initializer that runs once.',
    skills: ['closures'],
  }),
  matchEx({
    slug: 'match-safe-replacements', title: 'Mutating vs safe',
    prompt: 'Match each mutating operation with its non-mutating replacement.',
    pairs: [
      ['`arr.push(x)`', '[...arr, x]'],
      ['`arr.splice(i, 1)`', 'arr.filter((_, j) => j !== i)'],
      ['`arr.sort(cmp)`', 'arr.toSorted(cmp)'],
      ['`arr.reverse()`', 'arr.toReversed()'],
      ['`obj.a = 1`', '{ ...obj, a: 1 }'],
      ['`delete obj.k`', 'const { k, ...rest } = obj'],
    ],
    explanation: 'Every replacement returns a new array or object and leaves the original alone, so React sees a new reference. The mutating versions change the value React already holds.',
    skills: ['immutability'],
  }),
  matchEx({
    slug: 'match-update-catalog', title: 'The update catalog', difficulty: 2,
    prompt: 'Match each intent with the update that does it immutably.',
    pairs: [
      ['Update one todo by id', 'todos.map with a spread for the match'],
      ['Insert at index i', '[...a.slice(0, i), x, ...a.slice(i)]'],
      ['Change a nested field', 'Spread every level along the path'],
      ['Remove all completed todos', 'todos.filter((t) => !t.done)'],
      ['Add an item only if it is absent', 'Return the same array when it exists'],
    ],
    hints: ['Copying when nothing changed is wasted work and a needless re-render.'],
    explanation: '`map` replaces one item and keeps the others by reference. Slices around the index insert without `splice`. Nested changes need a spread per level. `filter` removes. When nothing changes, returning the same reference lets React skip the render.',
    skills: ['immutability'],
  }),
  matchEx({
    slug: 'match-reducer-vocab', title: 'Reducer vocabulary',
    prompt: 'Match each term with its meaning.',
    pairs: [
      ['action', 'A plain object describing what happened'],
      ['reducer', 'A pure function from state and action to the next state'],
      ['dispatch', 'Sends an action to the reducer'],
      ['action creator', 'A helper that builds an action object'],
      ['init function', 'Builds the initial state once, on first render'],
    ],
    explanation: 'Actions describe events, dispatch delivers them, and the reducer computes the next state. Action creators keep action shapes in one place, and the init function is the lazy third argument to `useReducer`.',
    skills: ['reducers'],
  }),
  matchEx({
    slug: 'match-code-homes', title: 'Where does it belong?', difficulty: 2,
    prompt: 'Match each piece of work with the place it belongs in a component.',
    pairs: [
      ['Compute `fullName` from first and last name', 'The render body'],
      ['Send a POST when Buy is clicked', 'The click handler'],
      ['Subscribe to the chat room for `roomId`', 'An effect with a cleanup'],
      ['Filter 10,000 rows on every keystroke', 'A memoized derivation'],
    ],
    hints: ['Effects are for external systems, not for reacting to your own events.'],
    explanation: 'Derivations are computed in render. Side effects caused by a user action belong in the handler. Synchronizing with an external system is an effect with cleanup. A genuinely expensive derivation can be memoized.',
  }),
  matchEx({
    slug: 'match-deps-arrays', title: 'Dependency arrays',
    prompt: 'Match each effect setup with when the effect runs.',
    pairs: [
      ['`useEffect(fn)`', 'After every render'],
      ['`useEffect(fn, [])`', 'Once, after the first render'],
      ['`useEffect(fn, [roomId])`', 'When roomId changed since the last run'],
      ['`useEffect(fn, [{ id }])`', 'Every render, because the object is new each time'],
    ],
    explanation: 'React compares each dep with the previous one using `Object.is`. No array means no comparison, an empty array never changes, and an inline object is a new reference every render.',
  }),
  matchEx({
    slug: 'match-lifecycle', title: 'Effect lifecycle', difficulty: 2,
    prompt: 'An effect with `[roomId]` deps subscribes to a room. Match each moment with what React runs.',
    pairs: [
      ['First render with room "a"', 'setup("a")'],
      ['roomId changes to "b"', 'cleanup("a"), then setup("b")'],
      ['Re-render with roomId still "b"', 'Nothing'],
      ['Component unmounts', 'cleanup("b")'],
    ],
    hints: ['The old subscription is torn down before the new one is built.'],
    explanation: 'Cleanup runs before every re-run and once at unmount, and it always belongs to the previous setup. When deps are unchanged, React skips both cleanup and setup.',
    skills: ['event-driven'],
  }),
  matchEx({
    slug: 'match-fetch-states', title: 'Render from the union',
    prompt: 'Match each fetch state with what the UI should show.',
    pairs: [
      ["`{ status: 'idle' }`", 'A prompt to start searching'],
      ["`{ status: 'loading' }`", 'A spinner'],
      ["`{ status: 'success', data }`", 'The list of results'],
      ["`{ status: 'error', error }`", 'The error message and a Retry button'],
    ],
    explanation: 'With a discriminated union, the UI is one switch on `status`, and each branch can only read the fields that member carries.',
    skills: ['discriminated-unions'],
  }),
  matchEx({
    slug: 'match-fetch-actions', title: 'Fetch transitions',
    prompt: 'Match each action with the state the fetch reducer returns.',
    pairs: [
      ["`{ type: 'request' }`", "{ status: 'loading' }"],
      ["`{ type: 'success', data }`", "{ status: 'success', data }"],
      ["`{ type: 'failure', error }`", "{ status: 'error', error }"],
      ["`{ type: 'reset' }`", "{ status: 'idle' }"],
      ["`{ type: 'unknown' }`", 'The same state object'],
    ],
    explanation: 'Each known action returns a complete union member, which is why `request` clears an old error without extra code. Unknown actions pass through unchanged.',
    skills: ['reducers', 'discriminated-unions'],
  }),
  matchEx({
    slug: 'match-data-flow', title: 'Data flow terms',
    prompt: 'Match each term with its meaning.',
    pairs: [
      ['lifting state up', 'Moving state to the closest common parent'],
      ['controlled input', 'Shows a value prop and reports changes up'],
      ['callback prop', 'A function a child calls to request a change'],
      ['props', 'Read-only data passed from parent to child'],
      ['key', 'A stable identity for each item in a list'],
    ],
    explanation: 'These are the pieces of one-way data flow: one owner holds the state, values go down as props, change requests come back up through callbacks, and keys tell React which list item is which.',
    skills: ['react-rendering'],
  }),
  matchEx({
    slug: 'match-freshness', title: 'Cache freshness',
    prompt: 'Match each cache situation with what a stale-while-revalidate client does.',
    pairs: [
      ['No entry yet', 'Show a spinner and fetch'],
      ['Age below staleAfter', 'Show cached data, send no request'],
      ['Age between staleAfter and expireAfter', 'Show cached data and refetch in the background'],
      ['Age at or above expireAfter', 'Treat it as too old to show and fetch'],
    ],
    explanation: 'Fresh data is shown as-is. Stale data is shown at once while a background request refreshes it. Missing and expired entries have nothing safe to show, so the client waits for the fetch.',
    skills: ['caching'],
  }),
  matchEx({
    slug: 'match-systems-terms', title: 'Systems view vocabulary', difficulty: 2,
    prompt: 'Match each client-side technique with the system-design idea it represents.',
    pairs: [
      ['Component state holding fetched rows', 'A replica that lags behind the database'],
      ['The latest-request guard', 'Rejecting out-of-order responses'],
      ['One shared in-flight request for /me', 'Collapsing duplicate requests'],
      ['`pending.reduce(applyOp, confirmed)`', 'A view of confirmed data plus pending writes'],
      ['Invalidating queries by tag after a write', 'Targeted cache invalidation'],
    ],
    hints: ['The systems view lesson maps each course technique onto a system-design name.'],
    explanation: 'The browser holds a lagging copy of server data. The latest guard drops stale responses, deduplication sends one request for many readers, optimistic views project pending writes over confirmed data, and tags let a write invalidate exactly the queries it affects.',
    skills: ['system-design', 'consistency'],
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, as long as you stay active.

At each checkpoint, **predict the next step before you reveal it**. Predicting and then checking is far stronger than reading passively. For React state, the predictions are usually about timing (what value a closure sees), references (is this a new object?), and order (which cleanup runs first).

### Worked example

This lesson's exercises *are* the worked examples. Try this routine on each one:

1. Read the step, and trace any code by hand with the given values.
2. Answer the checkpoint: what will the next step show?
3. Lock it in, then compare with the next step. If you were wrong, find the exact line where your mental model split from the real behavior.

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you will not learn much from the example.
- Reading the final code and assuming you could have written it. Cover it and try to rebuild it from the steps.
`, [
  stepsEx({
    slug: 'worked-update-queue', title: 'Tracing the update queue',
    prompt: 'Goal: predict `count` on the next render. Count is 0 when this handler runs.\n\n```js\nfunction handleClick() {\n  setCount(count + 1);\n  setCount((c) => c + 1);\n  setCount(5);\n  setCount((c) => c * 2);\n}\n```',
    steps: [
      { text: 'React queues four updates and processes them in order after the handler, starting from the current state 0. The first is a plain value: `count + 1`, where `count` is the render-time 0.',
        question: 'What is the pending value after the first update?', options: ['0', '1', '2'], answer: 1 },
      { text: 'The pending value is 1. The second update is an updater, so React calls it with the pending value: `(1) => 1 + 1`.',
        question: 'What is the pending value after the second update?', options: ['1', '2', '6'], answer: 1 },
      { text: 'The pending value is 2. The third update is the plain value 5, which simply replaces whatever is pending.',
        question: 'After `setCount(5)` and then `setCount((c) => c * 2)`, what is the final value?', options: ['5', '10', '4'], answer: 1 },
      { text: 'The updater receives 5 and returns 10. React renders once with `count === 10`.\n\nRule of thumb: plain values replace the pending value, and updaters transform it. Only updaters can see the results of earlier updates in the same batch.' },
    ],
    hints: ['Keep a running "pending" value and apply each update to it in order.'],
    explanation: 'React applies the queue in order to a pending value. Plain values overwrite it and updater functions receive it. The handler\'s `count` variable stays 0 the whole time, which is why only the updaters build on earlier changes.',
    skills: ['closures'],
  }),
  stepsEx({
    slug: 'worked-nested-rename', title: 'Renaming inside a workspace',
    prompt: 'Goal: write `renameProject(ws, projectId, name)` for `ws = { name, projects: [{ id, name, tasks }] }`. Return a new workspace with one project renamed, and reuse every untouched object.',
    steps: [
      { text: 'The path to the change is workspace → projects array → one project. Every object **on that path** must be new. Start at the top: `return { ...ws, projects: ... };`.',
        question: 'Which method builds the new projects array while keeping the other projects as they are?', options: ['`ws.projects.map(...)`', '`ws.projects.filter(...)`', '`ws.projects.forEach(...)`'], answer: 0 },
      { text: '`map` returns a new array with one entry per project. For the matching id, build a new project: `{ ...p, name }`. For the others, return `p` itself.',
        question: "Should the matching project's `tasks` array be copied too?", options: ['Yes, everything inside a changed object must be copied', 'No, tasks did not change, so the same array is reused'], answer: 1 },
      { text: 'The tasks did not change, so the spread reuses the same `tasks` reference. Copying it would only make memoized task rows re-render for nothing.',
        question: 'After the call, is `result.projects[1] === ws.projects[1]` for a project that was not renamed?', options: ['true', 'false'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction renameProject(ws, projectId, name) {\n  return {\n    ...ws,\n    projects: ws.projects.map((p) => (p.id === projectId ? { ...p, name } : p)),\n  };\n}\n```\n\nNew references along the changed path, the same references everywhere else.' },
    ],
    hints: ['List the objects between the root and the field you change. Only those need copies.'],
    explanation: 'Immutable updates copy exactly the objects on the path from the root to the change. Untouched siblings and children keep their references, which is what lets React and memoized components skip work for them.',
    skills: ['immutability'],
  }),
  stepsEx({
    slug: 'worked-move-item', title: 'Drag and drop without mutation',
    prompt: "Goal: `moveItem(items, from, to)` returns a new array with the item at `from` moved to `to`. Example: `moveItem(['a', 'b', 'c', 'd'], 0, 2)` is `['b', 'c', 'a', 'd']`.",
    steps: [
      { text: '`splice` can remove and insert items, but it mutates. The safe pattern is to mutate only a copy you own: `const next = [...items];`.',
        question: "After `const [moved] = next.splice(0, 1)` on `['a', 'b', 'c', 'd']`, what is `next`?", options: ["`['b', 'c', 'd']`", "`['a', 'b', 'c', 'd']`", "`['a']`"], answer: 0 },
      { text: "`splice(0, 1)` removes one item at index 0 and returns it in an array, so `moved` is `'a'` and `next` is `['b', 'c', 'd']`. Now insert with `next.splice(to, 0, moved)`.",
        question: "What does `next.splice(2, 0, 'a')` make `next`?", options: ["`['b', 'c', 'a', 'd']`", "`['b', 'a', 'c', 'd']`", "`['b', 'c', 'd', 'a']`"], answer: 0 },
      { text: "Inserting at index 2 puts `'a'` before `'d'`: `['b', 'c', 'a', 'd']`. The original `items` was never touched.",
        question: 'What does this version return for `moveItem(items, 1, 1)`?', options: ['A new array with the same order', 'The same `items` reference', 'An empty array'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction moveItem(items, from, to) {\n  const next = [...items];\n  const [moved] = next.splice(from, 1);\n  next.splice(to, 0, moved);\n  return next;\n}\n```\n\nA no-op move still returns a new array with the same order, which is correct. Returning the same reference would also be fine if you add a guard for `from === to`, and it saves a re-render.' },
    ],
    hints: ['Remove first, then insert, both on a copy.'],
    explanation: 'Copying first makes `splice` safe, because it only mutates an array no one else holds. Removing and then inserting at the target index moves the item, and the caller\'s array keeps its original order.',
    skills: ['immutability'],
  }),
  stepsEx({
    slug: 'worked-cart-reducer', title: 'Designing a cart reducer',
    prompt: 'Goal: `cartReducer(state, action)` for `state = { items: [{ id, qty }] }` handles `ADD_ITEM` (add or increase qty), `REMOVE_ITEM` (drop by id), and passes unknown actions through.',
    steps: [
      { text: 'Start with the shape: `switch (action.type)` with one case per action and a `default`.',
        question: 'What does the `default` branch return?', options: ['`state`', '`{ ...state }`', '`undefined`'], answer: 0 },
      { text: 'The `default` returns `state` itself, so React can bail out of the re-render. For `ADD_ITEM`, first find out whether the item is already in the cart.',
        question: 'If `state.items.find((i) => i.id === action.id)` returns an item, how should its qty go up?', options: ['`existing.qty++` and return state', 'Map the items, replacing the match with `{ ...i, qty: i.qty + 1 }`'], answer: 1 },
      { text: '`existing.qty++` would mutate an object the previous state still holds. Map instead, and append `{ id: action.id, qty: 1 }` with spread when the item is new. `REMOVE_ITEM` is a `filter`.',
        question: 'What does `REMOVE_ITEM` with `filter` return when the id is not in the cart?', options: ['A new array that happens to contain the same items', 'It throws'], answer: 0 },
      { text: "Final version:\n\n```js\nfunction cartReducer(state, action) {\n  switch (action.type) {\n    case 'ADD_ITEM': {\n      const existing = state.items.find((i) => i.id === action.id);\n      const items = existing\n        ? state.items.map((i) => (i.id === action.id ? { ...i, qty: i.qty + 1 } : i))\n        : [...state.items, { id: action.id, qty: 1 }];\n      return { ...state, items };\n    }\n    case 'REMOVE_ITEM':\n      return { ...state, items: state.items.filter((i) => i.id !== action.id) };\n    default:\n      return state;\n  }\n}\n```\n\nRemoving a missing id returns a harmless copy. A stricter reducer could return `state` when nothing matched, to skip the render." },
    ],
    hints: ['Each case returns a new state; the default returns the old one.'],
    explanation: 'Every transition lives in one pure function. Known actions build new objects along the changed path with `map`, spread, and `filter`, and unknown actions return the same state so nothing re-renders.',
    skills: ['reducers', 'immutability'],
  }),
  stepsEx({
    slug: 'worked-undo-reducer', title: 'Adding undo to any reducer', difficulty: 3,
    prompt: 'Goal: `withUndo(reducer)` returns a new reducer over `{ past: [], present, future: [] }`. `UNDO` and `REDO` move through history; every other action goes to the inner reducer.',
    steps: [
      { text: 'For a normal action, compute `const next = reducer(present, action);`. If the inner reducer returned the same state, nothing happened.',
        question: 'If `next === present`, what should `withUndo` return?', options: ['The same history object, unchanged', 'A history with `present` pushed onto `past`'], answer: 0 },
      { text: 'An unchanged state should not create an undo step, so return the history as-is. Otherwise: `{ past: [...past, present], present: next, future: [] }`.',
        question: 'Why is `future` reset to `[]` after a normal action?', options: ['Redo would replay changes that no longer follow from the new present', 'To save memory'], answer: 0 },
      { text: 'A new action starts a new branch of history, so old redo states no longer apply. For `UNDO`, the last entry of `past` becomes the present.',
        question: 'For `UNDO`, where does the current `present` go?', options: ['To the front of `future`', 'To the end of `past`', 'It is discarded'], answer: 0 },
      { text: 'The current present goes to the front of `future`, so `REDO` can bring it back. If `past` is empty, there is nothing to undo.',
        question: 'Should `UNDO` with an empty `past` throw an error?', options: ['No, return the same history, like an unknown action', 'Yes, so the bug is visible'], answer: 0 },
      { text: "Final version:\n\n```js\nfunction withUndo(reducer) {\n  return (history, action) => {\n    const { past, present, future } = history;\n    if (action.type === 'UNDO') {\n      if (past.length === 0) return history;\n      return { past: past.slice(0, -1), present: past[past.length - 1], future: [present, ...future] };\n    }\n    if (action.type === 'REDO') {\n      if (future.length === 0) return history;\n      return { past: [...past, present], present: future[0], future: future.slice(1) };\n    }\n    const next = reducer(present, action);\n    if (next === present) return history;\n    return { past: [...past, present], present: next, future: [] };\n  };\n}\n```" },
    ],
    hints: ['History is three immutable pieces: what came before, what is now, and what was undone.'],
    explanation: 'Undo works because reducers are pure and states are never mutated, so keeping old state objects in an array is safe. Each history move shifts one state between `past`, `present`, and `future` with slices and spreads, and no-op actions leave history untouched.',
    skills: ['reducers', 'immutability'],
  }),
  stepsEx({
    slug: 'worked-derived-search', title: 'A fully derived search page',
    prompt: 'Goal: a product page with a search box, a sort order, and pages of 10. Decide what to store in state and what to derive.',
    steps: [
      { text: 'Candidates for state: `products`, `query`, `sortBy`, `page`, `filtered`, `sorted`, `visible`, `totalPages`.',
        question: 'Which of these are real facts that cannot be computed from the others?', options: ['`products`, `query`, `sortBy`, `page`', 'All eight', '`filtered`, `sorted`, `visible`'], answer: 0 },
      { text: 'Only the products and the three user choices are facts. Everything else is a pipeline: filter by query, sort a copy, then slice one page.',
        question: 'For `page` 2 with 10 per page (pages start at 1), which slice of the sorted list is shown?', options: ['`slice(10, 20)`', '`slice(20, 30)`', '`slice(2, 12)`'], answer: 0 },
      { text: 'Page 2 starts at `(2 - 1) * 10 = 10` and ends before 20. `totalPages` is `Math.ceil(filtered.length / 10)`, also derived.',
        question: 'The user types a new query while on page 4, and only 12 products match. What should happen to `page`?', options: ['Reset it to 1 in the query change handler', 'Add an effect that watches `filtered` and fixes `page`'], answer: 0 },
      { text: 'Resetting the page belongs in the handler that changes the query, because it is part of that event. An effect would render once with an empty page 4 first.\n\n```js\nconst filtered = products.filter((p) => p.name.toLowerCase().includes(query.toLowerCase()));\nconst sorted = filtered.toSorted((a, b) => (a[sortBy] < b[sortBy] ? -1 : a[sortBy] > b[sortBy] ? 1 : 0));\nconst totalPages = Math.max(1, Math.ceil(sorted.length / 10));\nconst visible = sorted.slice((page - 1) * 10, page * 10);\n```\n\nFour stored values, four derived values, and nothing that can drift.' },
    ],
    hints: ['A value that could be recomputed from other state is not state.'],
    explanation: 'Storing only the facts and deriving the view in one pipeline means no code path can forget to update a copy. Related state changes, like resetting the page when the query changes, belong in the event handler rather than in an effect.',
    skills: ['data-transformation', 'pagination'],
  }),
  stepsEx({
    slug: 'worked-memoize-last', title: 'Building useMemo’s engine',
    prompt: 'Goal: `memoizeLast(fn)` returns a function that returns the cached result when called again with the same argument (by `Object.is`).',
    steps: [
      { text: 'The cache must survive between calls, so it lives in the outer function: `let cache = null;`. The returned function closes over it.',
        question: 'On a call, what should be checked first?', options: ['Whether a cache exists and its `arg` equals the new argument', 'Whether `fn` is expensive'], answer: 0 },
      { text: 'On a hit, return `cache.result` without calling `fn`. On a miss, compute and store `{ arg, result: fn(arg) }`.',
        question: 'With `const f = memoizeLast(heavy)`, how many times does `heavy` run for `f(1); f(1); f(2); f(1);`?', options: ['3', '2', '4'], answer: 0 },
      { text: 'Calls: `f(1)` computes, `f(1)` hits, `f(2)` computes and **replaces** the cache, `f(1)` computes again. That is 3 runs. The cache only remembers the last input, just like `useMemo`.',
        question: 'Why use `Object.is` instead of `===` for the comparison?', options: ['It treats `NaN` as equal to itself, matching React', 'It compares objects deeply'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction memoizeLast(fn) {\n  let cache = null;\n  return (arg) => {\n    if (cache && Object.is(cache.arg, arg)) return cache.result;\n    cache = { arg, result: fn(arg) };\n    return cache.result;\n  };\n}\n```\n\n`Object.is` is still a reference comparison, so passing a fresh object each time would miss every time.' },
    ],
    hints: ['A single-slot cache remembers only the most recent input.'],
    explanation: 'A closure holds one cache slot with the last argument and result. A matching argument returns the stored result; anything else recomputes and overwrites the slot. That is exactly how `useMemo` behaves with its dependency array.',
    skills: ['memoization', 'closures'],
  }),
  stepsEx({
    slug: 'worked-effect-decision', title: 'Should the effect re-run?',
    prompt: 'Goal: decide, render by render, whether an effect with deps `[userId, options]` re-runs, where `options` is written inline as `{ limit: 10 }` in the component body.',
    steps: [
      { text: 'Render 1 is the first run. There are no previous deps, so the effect always runs.',
        question: 'Render 2 has the same `userId` 7. Does the effect run?', options: ['Yes', 'No'], answer: 0 },
      { text: 'Yes. `userId` matches, but `options` is a new object created during render 2, and `Object.is` compares references. One changed entry is enough to re-run.',
        question: 'Which fix stops the needless runs while still reacting to `userId`?', options: ['Move `{ limit: 10 }` into the effect (or outside the component) and use `[userId]`', 'Remove the deps array', 'Use `[]` as the deps'], answer: 0 },
      { text: 'Removing the array would run after every render, and `[]` would ignore `userId` changes. Building `options` inside the effect leaves only the primitive `userId` as a dependency.',
        question: 'With deps `[userId]`, renders go 7, 7, 8, 8. On which renders does the effect run?', options: ['1 and 3', '1, 2, 3, and 4', 'Only 1'], answer: 0 },
      { text: 'Render 1 always runs, render 2 sees 7 again and skips, render 3 sees 8 and runs (after cleaning up the 7 run), and render 4 skips.\n\n```js\nuseEffect(() => {\n  const options = { limit: 10 };\n  return loadPosts(userId, options);\n}, [userId]);\n```' },
    ],
    hints: ['Deps are compared entry by entry with `Object.is`.'],
    explanation: 'React re-runs an effect when any dependency is not `Object.is`-equal to its previous value. Objects created during render are new every time, so they make the effect run after every render. Depend on primitives and build objects inside the effect.',
  }),
  stepsEx({
    slug: 'worked-lifecycle-trace', title: 'Tracing subscribe and cleanup',
    prompt: 'Goal: write the log for this effect as `roomId` goes "a" → "a" → "b", and then the component unmounts.\n\n```js\nuseEffect(() => {\n  log.push("sub " + roomId);\n  return () => log.push("unsub " + roomId);\n}, [roomId]);\n```',
    steps: [
      { text: 'Render 1 (room "a") is the first run, so the setup runs: the log is `["sub a"]`. The returned cleanup closes over `roomId = "a"`.',
        question: 'Render 2 is still room "a". What is added to the log?', options: ['Nothing', '"unsub a", "sub a"', '"sub a"'], answer: 0 },
      { text: 'The deps are unchanged, so React runs neither the cleanup nor the setup. Render 3 switches to room "b".',
        question: 'What is appended for render 3, in order?', options: ['"unsub a", "sub b"', '"sub b", "unsub a"', '"unsub b", "sub b"'], answer: 0 },
      { text: 'The previous cleanup runs first, and it still sees "a" through its closure. Then the new setup subscribes to "b".',
        question: 'What does unmount append?', options: ['"unsub b"', '"unsub a"', 'Nothing'], answer: 0 },
      { text: 'Final log:\n\n```\nsub a\nunsub a\nsub b\nunsub b\n```\n\nEvery `sub` has exactly one matching `unsub`, which is the property a leak detector checks.' },
    ],
    hints: ['A cleanup always belongs to the setup that returned it.'],
    explanation: 'Cleanup runs before a re-run and at unmount, and each cleanup closes over the values of the render that created it. Unchanged deps skip both halves, so subscriptions and unsubscriptions stay paired.',
    skills: ['event-driven', 'closures'],
  }),
  stepsEx({
    slug: 'worked-fetch-race', title: 'Fixing a search race',
    prompt: 'Goal: the user types "re" and then "react". The "re" request takes 900 ms and the "react" request takes 200 ms. Make the screen end up showing the "react" results.',
    steps: [
      { text: 'Without a guard, each response calls `show(data)` when it arrives. "react" arrives at about 200 ms and "re" at about 900 ms.',
        question: 'What is on screen at the end without a guard?', options: ['The "re" results', 'The "react" results'], answer: 0 },
      { text: 'The slow, older response lands last and overwrites the newer one. Add a counter: each call takes `const id = ++latest;` before awaiting.',
        question: 'When the "re" response finally arrives, what are `id` and `latest`?', options: ['id 1, latest 2', 'id 2, latest 2', 'id 1, latest 1'], answer: 0 },
      { text: 'The "re" call took id 1. The "react" call bumped `latest` to 2. So after the await, the guard `if (id !== latest) return;` drops the stale response.',
        question: 'Would `if (loading) return;` at the start of a search fix the race?', options: ['No, it blocks the newer search instead of ignoring the older response', 'Yes, it prevents overlapping requests'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction makeSearch(fetchData, show) {\n  let latest = 0;\n  return async (q) => {\n    const id = ++latest;\n    const data = await fetchData(q);\n    if (id !== latest) return;\n    show(data);\n  };\n}\n```\n\nIn a real effect, the same idea is a cleanup that sets `ignore = true` for the previous run.' },
    ],
    hints: ['Responses can arrive in any order. Decide which one is allowed to win.'],
    explanation: 'Tagging each request with an increasing id and checking it after the `await` lets only the latest request update the screen. Blocking new requests would make the UI ignore what the user typed most recently.',
    skills: ['async-control-flow'],
  }),
  stepsEx({
    slug: 'worked-temperature-pair', title: 'Two inputs, one truth',
    prompt: 'Goal: a Celsius input and a Fahrenheit input that always agree. Typing in either updates both.',
    steps: [
      { text: 'First idea: each input keeps its own state, and an effect copies one into the other.',
        question: 'What is wrong with that design?', options: ['Two sources of truth plus glue code; they can disagree for a render', 'Nothing, effects are made for this'], answer: 0 },
      { text: 'Lift the state to the parent instead, and store **one** fact. Storing both numbers would bring back the drift.',
        question: 'What is the minimal state for the parent?', options: ['The last edited value and which scale it was typed in', 'Both the Celsius and the Fahrenheit numbers'], answer: 0 },
      { text: "Store `{ scale: 'c', value: '100' }`. Each input's displayed value is derived: if `scale` matches the input, show `value`; otherwise convert it.",
        question: "With state `{ scale: 'c', value: '100' }`, what does the Fahrenheit input show?", options: ['212', '100', '38'], answer: 0 },
      { text: "Final version:\n\n```js\nfunction TemperaturePair(state, setState) {\n  const c = state.scale === 'c' ? state.value : String(((Number(state.value) - 32) * 5) / 9);\n  const f = state.scale === 'f' ? state.value : String((Number(state.value) * 9) / 5 + 32);\n  return { type: 'div', props: {}, children: [\n    TempInput({ label: 'C', value: c, onChange: (v) => setState({ scale: 'c', value: v }) }),\n    TempInput({ label: 'F', value: f, onChange: (v) => setState({ scale: 'f', value: v }) }),\n  ] };\n}\n```\n\nBoth inputs are controlled: they display a derived value and report edits up." },
    ],
    hints: ['If one value can be computed from the other, store only one.'],
    explanation: 'Lifting the state to the parent gives one owner, and storing only the last edit avoids redundant state. Each input shows a value derived during render and reports changes through a callback, so the two can never disagree.',
    skills: ['react-rendering'],
  }),
  stepsEx({
    slug: 'worked-optimistic-like', title: 'An optimistic like that can fail',
    prompt: 'Goal: clicking "like" shows the new count at once. The server may confirm or reject each write. The confirmed count is 10.',
    steps: [
      { text: 'Keep `confirmed` (what the server said) and `pending` (ops not yet acknowledged). The screen is `view = pending.reduce(applyOp, confirmed)`.',
        question: 'The user likes twice quickly, so `pending` holds two `+1` ops. What does the screen show?', options: ['12', '11', '10'], answer: 0 },
      { text: 'Two pending ops on top of 10 show 12. Now the server confirms the first op and returns its authoritative count, 11.',
        question: 'How do you reconcile that success?', options: ['Set `confirmed` to 11 and remove that op from `pending`', 'Add 1 to the view'], answer: 0 },
      { text: 'Now `confirmed` is 11 with one pending op, so the view is still 12. Then the second op fails.',
        question: 'How should the failure roll back?', options: ['Remove the failed op from `pending` and recompute the view', 'Subtract 1 from the displayed count'], answer: 0 },
      { text: 'Dropping the op leaves `pending` empty, so the view becomes the confirmed 11 by itself. Hand-written inverse arithmetic could be wrong if other ops or server updates landed in between.\n\n```js\nfunction view(confirmed, pending) {\n  return pending.reduce((count, op) => count + op.delta, confirmed);\n}\n```' },
    ],
    hints: ['The screen is always computed from confirmed data plus pending writes.'],
    explanation: 'An optimistic UI is a derived view: server-confirmed state with pending writes applied on top. Success moves truth into `confirmed`, and failure just removes the op, so the view rolls back without any inverse math.',
    skills: ['consistency', 'reducers'],
    reviewOf: 'react-state/practice-lab/worked-examples/worked-undo-reducer',
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
