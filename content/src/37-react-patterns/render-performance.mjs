import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested, RUNTIME } from './_kit.mjs';

const C = 'react-patterns/render-performance';

// ---------------------------------------------------------------- Lesson 1

const equality = lesson('referential-equality', 'Referential Equality', `
## Same value, or same object?

React makes many decisions with one question: **is this the same thing as last time?** It asks it for dependency lists, memoized components, context values, and state bailouts. The answer always comes from \`Object.is\`, which for objects, arrays, and functions compares **references**, not contents.

That is why render performance problems usually start with an innocent-looking line that creates a new object or function during render.

### Worked example

\`\`\`js
function Parent(hooks, props) {
  const [query, setQuery] = hooks.useState('');
  const options = { sort: 'name' };                       // 1. new object every render
  const onSelect = (id) => props.open(id);                // 2. new function every render
  const stableOptions = hooks.useMemo(() => ({ sort: 'name' }), []);        // 3
  const stableSelect = hooks.useCallback((id) => props.open(id), [props.open]); // 4
  return el(MemoList, { options: stableOptions, onSelect: stableSelect, query });
}
\`\`\`

1. \`options\` has the same contents every time, but \`Object.is(prevOptions, options)\` is false.
2. The same goes for \`onSelect\`: every render builds a new closure.
3. \`useMemo\` with \`[]\` returns the first object forever.
4. \`useCallback\` keeps the same function until \`props.open\` changes.

Passing (1) and (2) to a memoized \`MemoList\` would defeat the memo on every render. Passing (3) and (4) lets it skip work whenever only unrelated state changes.

In real React the same code reads \`useState\`, \`useMemo\` and \`useCallback\` from \`'react'\`; this lesson's extra drills use the course's plain-JS runtime, and its core exercise uses real React 18 with \`memo\` and a render probe.

### The React Compiler does this for you (mostly)

The **React Compiler** (stable since late 2025, enabled as a Babel/SWC plugin) rewrites components and hooks at build time so that values, callbacks and JSX are cached and only recomputed when their inputs change, which is the work of (3) and (4) above, inserted automatically and more finely than people write it by hand. With it on, most hand-written \`useMemo\`, \`useCallback\` and \`memo\` become unnecessary. It does not change the underlying rule: React still compares by reference, which is why you need to understand this lesson to read what the compiler did, to work in codebases without it, and to see when it gives up (next lesson). The grader here runs React 18 without the compiler, so you write the memoization yourself.

### What is stable for free

Primitives (strings, numbers, booleans) compare by value. State setters and \`dispatch\` from \`useReducer\` keep their identity. A \`useRef\` object is the same box forever. Module-level constants never change.

### Common mistakes

- Wrapping everything in \`useMemo\` and \`useCallback\`. It costs memory and comparisons, and it only helps when something downstream compares references.
- Putting an inline object or array into a dependency list, so the memo or effect runs every render.
- Leaving a value out of the dependency list to "keep it stable". That trades a performance problem for a stale-data bug.
`, [
  outputEx({
    slug: 'output-object-is',
    prompt: 'Predict the output. Each line compares values the way React does, or the way `===` does.',
    code: code`
      const a = { theme: 'dark' };
      const b = { theme: 'dark' };
      console.log(a === b, Object.is(a, a));
      console.log(Object.is(NaN, NaN), NaN === NaN);
      console.log(Object.is(0, -0), 0 === -0);
      const makeHandlers = () => [1, 2].map((id) => () => id);
      console.log(makeHandlers()[0] === makeHandlers()[0]);
      const style = { color: 'red' };
      const getStyle = () => style;
      console.log(getStyle() === getStyle());`,
    hints: ['Objects compare by reference.', '`Object.is` differs from `===` only for `NaN` and signed zeros.'],
    explanation: 'Two objects with equal contents are still different references. `Object.is` treats `NaN` as equal to itself and tells `0` from `-0`, unlike `===`. Each call to `makeHandlers` creates new functions, while `getStyle` returns the same module-level object every time.',
  }),
  quiz({
    slug: 'quiz-inline-callback',
    prompt: '`Row` is wrapped in `memo`. A parent renders `el(Row, { item, onDelete: () => remove(item.id) })` for each item. The parent re-renders because a search box changed. Which rows re-render?',
    options: [
      'All of them',
      'None of them, since every `item` object is unchanged',
      'Only the first row, which React compares before the others',
      'Only rows whose `item` changed since the previous render',
    ],
    answer: 0,
    hints: ['How does memo compare the `onDelete` prop?'],
    explanation: '`memo` compares each prop with `Object.is`. The inline arrow is recreated on every parent render, so every row sees a changed prop and re-renders. A stable handler, such as one `useCallback` that takes the id as an argument, lets the memo work.',
  }),
  stepsEx({
    slug: 'worked-stable-handler',
    title: 'Making a memoized list actually skip work',
    prompt: 'A `TodoList` renders 200 memoized `TodoRow`s, each with `onToggle={() => toggle(todo.id)}`. Typing in a filter box re-renders `TodoList`.',
    steps: [
      { text: 'Each keystroke re-renders `TodoList`, which builds 200 new arrow functions. Every `TodoRow` gets a new `onToggle`.',
        question: 'How many rows re-render per keystroke?', options: ['0, since the rows are memoized', '200', '1, only the first row'], answer: 1 },
      { text: 'All 200 re-render, because a new function always fails `Object.is`. First idea: wrap the inline arrow in `useCallback` inside the `map`.',
        question: 'Can you call `useCallback` inside `todos.map(...)`?', options: ['Yes, any number of times', 'No: the call count would change with the list', 'Only if every row in the list has a stable `key` prop'], answer: 1 },
      { text: 'Hooks cannot run in a loop whose length changes. Instead, create one stable handler that takes the id: `const onToggle = useCallback((id) => toggle(id), [toggle]);` and pass `onToggle` plus `id` to each row. The row calls `props.onToggle(props.id)`.',
        question: 'After this change, how many rows re-render per keystroke if no todo changed?', options: ['200', '0', '1'], answer: 1 },
      { text: 'Zero rows re-render: every row gets the same `onToggle` reference and the same `todo` object. Toggling one todo creates one new `todo` object, so exactly one row re-renders. Move per-item data into props and keep functions shared.' },
    ],
    hints: ['A row can receive its id as a prop and pass it back to a shared handler.'],
    explanation: 'Per-item inline closures defeat memoization because each one is new. Passing a single stable handler plus the item id gives every row the same function reference, so only rows whose data actually changed re-render.',
  }),
  drill({
    slug: 'shallow-equal', title: 'Shallow equality', difficulty: 1,
    prompt: 'Export `shallowEqual(a, b)`: `true` when both objects have the same number of own keys and every key of `a` exists in `b` with an `Object.is`-equal value. Nested objects are compared by reference only.',
    fn: 'shallowEqual', params: 'a, b',
    sol: code`
      export function shallowEqual(a, b) {
        if (Object.is(a, b)) return true;
        const ka = Object.keys(a);
        const kb = Object.keys(b);
        if (ka.length !== kb.length) return false;
        return ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && Object.is(a[k], b[k]));
      }`,
    cases: [
      [[{ id: 1, label: 'a' }, { id: 1, label: 'a' }], true],
      [[{ id: 1, label: 'a' }, { id: 1, label: 'b' }], false],
      [[{ id: 1 }, { id: 1, extra: true }], false],
      [[{ a: 1 }, { b: 1 }], false],
      [[{ style: { color: 'red' } }, { style: { color: 'red' } }], false],
      [[{}, {}], true],
    ],
    hints: ['Compare key counts first.', 'Check that each key is really present in `b`, so `{ a: undefined }` and `{ b: undefined }` are not equal even though both reads give `undefined`.'],
    why: 'This is the comparison `memo` uses on props. It is cheap because it never recurses, which is also why a nested object rebuilt on every render always counts as changed, even when its contents match.',
    skills: ['memoization'],
  }),
  drill({
    slug: 'changed-props', title: 'Which props changed?',
    prompt: 'Export `changedProps(prev, next)`: return the sorted list of keys (from either object) whose values are not `Object.is`-equal. A key missing on one side counts as changed if the other side has a value other than `undefined`.',
    fn: 'changedProps', params: 'prev, next',
    sol: code`
      export function changedProps(prev, next) {
        const keys = new Set([...Object.keys(prev), ...Object.keys(next)]);
        return [...keys].filter((k) => !Object.is(prev[k], next[k])).sort();
      }`,
    cases: [
      [[{ id: 1, label: 'a' }, { id: 1, label: 'b' }], ['label']],
      [[{ id: 1 }, { id: 1, selected: true }], ['selected']],
      [[{ id: 1, onClick: null }, { id: 1 }], ['onClick']],
      [[{ z: 1, a: 1 }, { z: 2, a: 2 }], ['a', 'z']],
      [[{ style: { color: 'red' }, n: 1 }, { style: { color: 'red' }, n: 1 }], ['style']],
      [[{ x: 1 }, { x: 1 }], []],
    ],
    hints: ['Collect the union of keys with a `Set`.', 'Reading a missing key gives `undefined`, so one comparison handles added and removed keys.'],
    why: 'This is the first thing to check when a memoized component re-renders unexpectedly. The `style` case shows the classic culprit: an object literal rebuilt in the parent always counts as a change.',
    skills: ['memoization', 'debugging'],
    reviewOf: `${C}/referential-equality/explain-renders`,
  }),
  parsonsEx({
    slug: 'parsons-shallow-equal', title: 'Shallow equality, line by line',
    prompt: 'Arrange the lines into `shallowEqual(a, b)`.',
    lines: [
      'function shallowEqual(a, b) {',
      '  if (Object.is(a, b)) return true;',
      '  const keys = Object.keys(a);',
      '  if (keys.length !== Object.keys(b).length) return false;',
      '  return keys.every((k) => k in b && Object.is(a[k], b[k]));',
      '}',
    ],
    distractors: ['  return JSON.stringify(a) === JSON.stringify(b);'],
    hints: ['The cheapest check, identical references, comes first.', 'The length check needs `keys`, so `keys` must exist before it.'],
    explanation: 'Identical references are equal immediately. Then the key counts must match, and finally every key must be present with an `Object.is`-equal value. The `JSON.stringify` distractor is a deep comparison: slower, sensitive to key order, and blind to functions.',
    skills: ['memoization'],
  }),
  tested({
    slug: 'memoize-one', title: 'memoizeOne',
    prompt: 'Export `memoizeOne(fn, isEqual = Object.is)`. Return a function that remembers only the **latest** arguments and result. When called with the same number of arguments and every argument `isEqual` to the previous one, return the cached result without calling `fn`.',
    fn: 'memoizeOne', params: 'fn, isEqual = Object.is',
    sol: code`
      export function memoizeOne(fn, isEqual = Object.is) {
        let lastArgs = null;
        let lastResult;
        return (...args) => {
          if (lastArgs && lastArgs.length === args.length && args.every((a, i) => isEqual(a, lastArgs[i]))) {
            return lastResult;
          }
          lastResult = fn(...args);
          lastArgs = args;
          return lastResult;
        };
      }`,
    tests: [
      ['caches the latest call', `let calls = 0;
const filter = mod.memoizeOne((items, q) => { calls++; return items.filter((x) => x.includes(q)); });
const items = ['apple', 'pear', 'grape'];
const r1 = filter(items, 'ap');
const r2 = filter(items, 'ap');
assert.deepStrictEqual(r1, ['apple', 'grape']);
assert.equal(r1, r2, 'the same result object comes back');
assert.equal(calls, 1);`],
      ['only one entry is remembered', `let calls = 0;
const f = mod.memoizeOne((n) => { calls++; return n * 2; });
f(1); f(2); f(1);
assert.equal(calls, 3);`],
      ['new array arguments are a miss', `let calls = 0;
const f = mod.memoizeOne((list) => { calls++; return list.length; });
f([1, 2]); f([1, 2]);
assert.equal(calls, 2);`],
      ['custom equality', `let calls = 0;
const f = mod.memoizeOne((p) => { calls++; return p.x; }, (a, b) => a.x === b.x);
f({ x: 1 }); f({ x: 1 });
assert.equal(calls, 1);`],
    ],
    hints: ['Store the last arguments and the last result in the closure.', 'Compare the length first, then each argument.'],
    why: 'A one-entry cache is exactly what `useMemo` keeps per hook call: it is cheap, and it hits whenever a render passes the same inputs as the previous render. Returning the same result object is what lets a downstream memo skip as well.',
    skills: ['memoization', 'closures'],
  }),
  tested({
    slug: 'use-event', title: 'A stable handler that sees fresh values',
    prompt: 'Export `useEvent(hooks, handler)`. Return a function whose identity never changes across renders, but which always calls the `handler` passed on the **most recent** render, forwarding all arguments and returning its result. Keep the latest handler in a ref updated by an effect.',
    fn: 'useEvent', params: 'hooks, handler',
    pre: RUNTIME,
    sol: code`
      export function useEvent(hooks, handler) {
        const latest = hooks.useRef(handler);
        hooks.useEffect(() => {
          latest.current = handler;
        });
        return hooks.useCallback((...args) => latest.current(...args), []);
      }`,
    tests: [
      ['identity is stable', `let n = 0;
const h = mount((hk) => mod.useEvent(hk, () => n));
const first = h.result;
n = 1;
assert.equal(h.rerender(), first);`],
      ['calls the latest handler', `let label = 'a';
const h = mount((hk) => mod.useEvent(hk, (x) => label + x));
const fn = h.result;
assert.equal(fn('!'), 'a!');
label = 'b';
h.rerender();
assert.equal(fn('?'), 'b?');`],
      ['forwards all arguments', `const h = mount((hk) => mod.useEvent(hk, (a, b, c) => [a, b, c]));
assert.deepStrictEqual(h.result(1, 2, 3), [1, 2, 3]);`],
    ],
    hints: ['A ref holds the latest handler; an effect without deps updates it.', 'Return a `useCallback` with `[]` that reads the ref when called.'],
    why: 'Memoized children want a function that never changes; correct code wants a function that sees current props and state. Reading the latest handler from a ref at call time gives both, which is the idea behind React\'s `useEffectEvent`.',
    skills: ['react-hooks', 'closures'],
  }),
  drill({
    slug: 'check-deps', title: 'An exhaustive-deps check',
    prompt: [
      'Export `checkDeps(used, deps, stable = [])`. `used` lists the names a memo or effect callback reads (may repeat). `deps` is its dependency list. `stable` lists names known never to change (setters, refs, dispatch).',
      'Return `{ missing, unnecessary }`: `missing` is every used name that is neither in `deps` nor in `stable`, without repeats, in first-use order. `unnecessary` is every dep that is not used, in `deps` order.',
    ].join('\n'),
    fn: 'checkDeps', params: 'used, deps, stable = []',
    sol: code`
      export function checkDeps(used, deps, stable = []) {
        const missing = [];
        for (const name of used) {
          if (!deps.includes(name) && !stable.includes(name) && !missing.includes(name)) missing.push(name);
        }
        const unnecessary = deps.filter((d) => !used.includes(d));
        return { missing, unnecessary };
      }`,
    cases: [
      [[['query', 'page'], ['query', 'page']], { missing: [], unnecessary: [] }],
      [[['query', 'page', 'query'], ['query']], { missing: ['page'], unnecessary: [] }],
      [[['items', 'setItems'], ['items'], ['setItems']], { missing: [], unnecessary: [] }],
      [[['user'], ['user', 'theme']], { missing: [], unnecessary: ['theme'] }],
      [[['a', 'b', 'ref'], [], ['ref']], { missing: ['a', 'b'], unnecessary: [] }],
    ],
    hints: ['Build `missing` with a loop so you can skip repeats.', '`unnecessary` is a single `filter` over `deps`.'],
    why: 'Missing dependencies cause stale values; unnecessary ones cause extra work. Treating setters, refs, and dispatch as stable mirrors what the React lint rule knows: those identities never change, so listing them is harmless but not required.',
    skills: ['react-hooks'],
  }),
  tested({
    slug: 'handler-cache', title: 'One stable handler per row',
    prompt: [
      'Export `createHandlerCache()` returning `{ get(id, fn), prune(ids) }`.',
      '- `get(id, fn)` returns a wrapper function for `id`. The same `id` always gets the same wrapper object. Calling the wrapper calls the **latest** `fn` given for that id as `fn(id, ...args)`.',
      '- `prune(ids)` forgets every id not in the list.',
    ].join('\n'),
    fn: 'createHandlerCache',
    sol: code`
      export function createHandlerCache() {
        const entries = new Map();
        return {
          get(id, fn) {
            let entry = entries.get(id);
            if (!entry) {
              entry = { fn, wrapper: (...args) => entry.fn(id, ...args) };
              entries.set(id, entry);
            }
            entry.fn = fn;
            return entry.wrapper;
          },
          prune(ids) {
            for (const id of [...entries.keys()]) if (!ids.includes(id)) entries.delete(id);
          },
        };
      }`,
    tests: [
      ['same id, same wrapper', `const cache = mod.createHandlerCache();
const a1 = cache.get('a', () => {});
const a2 = cache.get('a', () => {});
assert.equal(a1, a2);
assert.notEqual(cache.get('b', () => {}), a1);`],
      ['calls the latest fn with the id', `const cache = mod.createHandlerCache();
const log = [];
const w = cache.get(7, (id, x) => log.push('old ' + id + x));
cache.get(7, (id, x) => log.push('new ' + id + x));
w('!');
assert.deepStrictEqual(log, ['new 7!']);`],
      ['prune forgets removed rows', `const cache = mod.createHandlerCache();
const a = cache.get('a', () => 1);
cache.get('b', () => 2);
cache.prune(['b']);
assert.notEqual(cache.get('a', () => 1), a, 'a pruned id gets a new wrapper');`],
    ],
    hints: ['Store `{ fn, wrapper }` per id in a `Map`.', 'The wrapper reads `entry.fn` at call time, so updating `entry.fn` is enough.'],
    why: 'A per-id wrapper gives each memoized row a handler that never changes, while still running current logic. Pruning stops the cache from growing forever as rows come and go.',
    skills: ['memoization', 'closures'],
  }),
  spotEx({
    slug: 'spot-inline-dep', title: 'A memo that never hits',
    prompt: 'A profiler shows `sortItems` running on every render of `ProductList`, even when only an unrelated counter changed. Click the buggy line.',
    code: code`
      function ProductList(hooks, props) {
        const [count, setCount] = hooks.useState(0);
        const sorted = hooks.useMemo(
          () => sortItems(props.items, props.sortKey),
          [props.items, { key: props.sortKey }],
        );
        return { sorted, count, setCount };
      }`,
    bugLines: [5],
    hints: ['Compare each dependency with the previous render using `Object.is`.'],
    explanation: 'Line 5 puts a new object literal in the dependency list, so one dependency is a different reference on every render and the memo always recomputes. List the primitive itself: `[props.items, props.sortKey]`.',
    skills: ['debugging', 'memoization'],
  }),
  matchEx({
    slug: 'match-what-is-cached', title: 'What does each tool keep?',
    prompt: 'Match each tool with what it keeps between calls or renders.',
    pairs: [
      ['`useMemo(fn, deps)`', 'A computed value until deps change'],
      ['`useCallback(fn, deps)`', 'A function identity until deps change'],
      ['`memo(Component)`', 'The last render output while props are shallow-equal'],
      ['`useRef(initial)`', 'A mutable box that never triggers renders'],
      ['`memoizeOne(fn)`', 'The result for only the latest arguments'],
    ],
    hints: ['Two of them differ only in whether the cached thing is a function.'],
    explanation: '`useMemo` and `useCallback` are the same mechanism, caching a value or a function. `memo` caches a component\'s output keyed on shallow prop equality. A ref is plain mutable storage. `memoizeOne` is a one-entry cache like the hooks, but usable outside components.',
  }),
  tested({
    slug: 'explain-renders', title: 'Challenge: why did this render?', difficulty: 3,
    prompt: [
      'Export `explainRenders(history)`. `history` is the list of props objects a component received on successive renders. For every render after the first, return `{ render, changed, wasted }`:',
      '- `render` is its index in `history`.',
      '- `changed` is the sorted list of keys (from either side) whose values are not `Object.is`-equal to the previous render\'s.',
      '- `wasted` is `true` when every changed key is **deeply equal** anyway (true for no changes at all). Deep equality: primitives by `Object.is`; arrays by length and items; plain objects by keys and values; functions are equal when they have the same `name` and the same source text (`String(fn)`), which catches a handler re-created with identical code.',
    ].join('\n'),
    fn: 'explainRenders', params: 'history',
    sol: code`
      function deepEqual(a, b) {
        if (Object.is(a, b)) return true;
        if (typeof a === 'function' && typeof b === 'function') return a.name === b.name && String(a) === String(b);
        if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
        if (Array.isArray(a) !== Array.isArray(b)) return false;
        const ka = Object.keys(a);
        const kb = Object.keys(b);
        if (ka.length !== kb.length) return false;
        return ka.every((k) => k in b && deepEqual(a[k], b[k]));
      }
      export function explainRenders(history) {
        const out = [];
        for (let i = 1; i < history.length; i++) {
          const prev = history[i - 1];
          const next = history[i];
          const keys = [...new Set([...Object.keys(prev), ...Object.keys(next)])].sort();
          const changed = keys.filter((k) => !Object.is(prev[k], next[k]));
          out.push({ render: i, changed, wasted: changed.every((k) => deepEqual(prev[k], next[k])) });
        }
        return out;
      }`,
    tests: [
      ['a real change is not wasted', `const item = { id: 1, title: 'Milk' };
const r = mod.explainRenders([{ item, done: false }, { item, done: true }]);
assert.deepStrictEqual(r, [{ render: 1, changed: ['done'], wasted: false }]);`],
      ['a rebuilt equal object is wasted', `const r = mod.explainRenders([{ style: { color: 'red' }, n: 1 }, { style: { color: 'red' }, n: 1 }]);
assert.deepStrictEqual(r, [{ render: 1, changed: ['style'], wasted: true }]);`],
      ['identical props are wasted', `const p = { id: 1 };
assert.deepStrictEqual(mod.explainRenders([p, { ...p }]), [{ render: 1, changed: [], wasted: true }]);`],
      ['re-created handlers with the same code are wasted', `const make = (id) => function onSelect() { return id; };
const r = mod.explainRenders([{ onSelect: make(1) }, { onSelect: make(1) }, { onSelect: make(1), tags: ['a'] }]);
assert.deepStrictEqual(r, [
  { render: 1, changed: ['onSelect'], wasted: true },
  { render: 2, changed: ['onSelect', 'tags'], wasted: false },
]);`],
      ['nested arrays compare deeply', `const r = mod.explainRenders([{ rows: [[1, 2], [3]] }, { rows: [[1, 2], [3]] }, { rows: [[1, 2], [4]] }]);
assert.deepStrictEqual(r.map((x) => x.wasted), [true, false]);`],
    ],
    hints: ['Reuse the `changedProps` idea for `changed`.', 'Write a recursive `deepEqual` that handles functions, arrays, and plain objects.', '`[].every(...)` is `true`, which covers "nothing changed".'],
    why: 'A render is wasted when its inputs changed identity but not meaning. Separating "changed by reference" from "changed in value" points straight at the fix: stabilize the reference with `useMemo` or `useCallback`, or move the constant out of the component.',
    skills: ['memoization', 'debugging'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const memoRules = lesson('memo-rules', 'Memo, Keys, and the React Compiler', `
## How a render spreads

When a component's state changes, React re-renders **that component and, by default, everything it renders**, all the way down. Props do not need to change for a child to re-render; being rendered by a parent that re-rendered is enough. Most of the time this is fine, because rendering is just calling functions.

\`memo(Component)\` changes the rule for one component: when its parent re-renders, React compares the new props with the previous ones using \`shallowEqual\`. If they are equal, it reuses the previous output and skips the whole subtree below it.

### Worked example

\`\`\`
App (state changed)
  Header            -> re-renders (plain child)
    Logo [memo]     -> skipped: props unchanged
  Feed [memo]       -> re-renders: its "posts" prop changed
    Post            -> re-renders (plain child of Feed)
\`\`\`

1. \`App\` re-renders because its state changed.
2. \`Header\` is a plain component, so it re-renders with its parent.
3. \`Logo\` is memoized and gets the same props, so it and its subtree are skipped.
4. \`Feed\` is memoized, but a prop changed, so it renders, and its plain children follow.

Two things still get through a memo: the component's **own** state changes, and **context** it reads changing.

### Keys decide identity

When a list re-renders, React matches old and new children by \`key\`. A child with the same key keeps its state and its DOM; a new key creates a fresh component. Using the array index as a key ties state to a **position**, so reordering or inserting moves state onto the wrong item.

### Why the compiler memoizes, and when it bails out

The React Compiler inserts the equivalent of \`memo\`, \`useMemo\` and \`useCallback\` because, as above, re-renders spread to children and anything rebuilt during render looks "changed". It can only do that safely for components that follow the **Rules of React**: rendering is pure (same props and state, same output), props and state are never mutated, and hooks are called unconditionally. When it finds code that breaks them, it **skips that component** and leaves it un-optimized rather than risk changing behaviour. Typical bail-outs:

- mutating a prop, state, or a value created in an earlier render during render (\`props.items.sort()\`, \`list.push(x)\` on state);
- reading or writing \`ref.current\` during render;
- side effects in the render body (writing to a module variable, \`document.title = ...\`).

The ESLint rules in \`eslint-plugin-react-hooks\` report these, React DevTools marks optimized components with a "Memo ✨" badge, and a \`'use no memo'\` directive opts one component out while you fix it. What the compiler **cannot** decide for you: keys, how context values are split, where state lives, and whether a list of 10,000 rows should be virtualized.

### Do less work

- Keep state close to where it is used, so fewer components re-render.
- Pass expensive subtrees as \`children\`: they are created by the parent, so a re-render of the wrapper does not re-create them.
- Render only visible rows of long lists (**virtualization**).

### Common mistakes

- Memoizing a component whose props are rebuilt every render. The comparison runs and always fails.
- Using index keys in a list that can be reordered, filtered, or prepended to.
- Assuming one setState call means one render per call. Updates inside one event are **batched** into a single render.
`, [
  flashcard({
    slug: 'card-memo-cost', front: 'When does wrapping a component in `memo` help, and when does it just add cost?',
    back: 'It helps when the parent re-renders often while this component\'s props stay shallow-equal, and its render is not trivial. It only adds cost when its props change every render anyway (new objects or functions) or when the component is cheap to render.',
    explanation: '`memo` trades a props comparison for a possibly skipped render. If the comparison always fails, you pay for both.',
  }),
  quiz({
    slug: 'quiz-children-memo',
    prompt: '`Panel` is wrapped in `memo`. Its parent renders `el(Panel, { title: "Stats" }, [el(Chart, { data })])` on every render. When the parent re-renders with the same `data`, does `Panel` skip?',
    options: [
      'No: `children` is a new prop value each time',
      'Yes, because the `title` prop is the same string as before',
      'Yes, because `memo` leaves `children` out of the props comparison',
      'Only when `Chart` itself is also wrapped in `memo` by its author',
    ],
    answer: 0,
    hints: ['`children` is just another prop.'],
    explanation: 'Children are passed as a prop, and the parent creates new element objects for them on every render. The shallow comparison sees a different `children` reference and re-renders `Panel`. Memoizing the children elements or restructuring the tree is needed for the memo to help.',
  }),
  quiz({
    slug: 'quiz-compiler-bailout',
    prompt: 'A codebase turns on the React Compiler. Which of these components does the compiler **skip**, leaving it un-optimized?',
    options: [
      'One that calls `props.items.sort()` during render',
      'One that passes an inline arrow as `onClick` to a child',
      'One that builds a `style` object literal on every render',
      'One that maps a list to rows, each with a stable `key`',
    ],
    answer: 0,
    hints: ['Which one breaks a Rule of React rather than just creating new values?'],
    explanation: '`sort()` mutates the props array in place during render, which breaks the rule that rendering is pure, so the compiler bails out on that component rather than risk caching a mutated value. Inline arrows and object literals are exactly what it memoizes automatically, and a keyed list is ordinary code. Fix it with `[...props.items].sort()` (or `toSorted()`).',
    skills: ['memoization'],
  }),
  stepsEx({
    slug: 'worked-index-keys',
    title: 'Why index keys move state',
    prompt: 'A list renders three editable rows for `["Milk", "Eggs", "Tea"]` with `key = index`. The user types "2 cartons" into the Milk row\'s note field (local state in that row). Then a new item "Bread" is added at the **top**.',
    steps: [
      { text: 'Before the insert, keys are 0, 1, 2 for Milk, Eggs, Tea. The row with key 0 holds the note "2 cartons".',
        question: 'After inserting Bread at the top, which item has key 0?', options: ['Milk', 'Bread', 'None of them'], answer: 1 },
      { text: 'The new order is Bread, Milk, Eggs, Tea with keys 0, 1, 2, 3. React matches by key, so the component with key 0, the one holding the note, is reused for Bread.',
        question: 'Which item now shows "2 cartons"?', options: ['Milk', 'Bread', 'None'], answer: 1 },
      { text: 'Bread shows the note, because the state stayed with key 0. Key 3 is new, so Tea gets a fresh row, and Milk gets the Eggs row\'s state. Now use `key = item.id` instead.',
        question: 'With id keys, which item shows "2 cartons" after the insert?', options: ['Bread', 'Milk', 'Tea'], answer: 1 },
      { text: 'Milk keeps its note: React matches its old and new row by the same id, and Bread gets a brand-new row. Keys must identify the **item**, not its position, whenever the list can be reordered, filtered, or inserted into.' },
    ],
    hints: ['React matches old and new children by key, nothing else.'],
    explanation: 'Keys are how React decides which component instance, with its state, belongs to which item. Index keys follow positions, so inserting or reordering shifts state onto other items. Stable ids keep each item\'s state attached to that item.',
  }),
  drill({
    slug: 'simulate-renders', title: 'Trace a render through memo',
    prompt: [
      'Export `simulateRenders(tree, startId)`. Each node is `{ id, memo, propsChanged, children }` (`memo` and `propsChanged` may be missing, meaning `false`).',
      'The node with id `startId` re-renders because its state changed. A node re-renders if it is the start node, or its parent re-rendered and it is either not memoized or its props changed. Return the ids that re-render in depth-first (document) order.',
    ].join('\n'),
    fn: 'simulateRenders', params: 'tree, startId',
    sol: code`
      export function simulateRenders(tree, startId) {
        const out = [];
        function visit(node, parentRendered) {
          const renders = node.id === startId || (parentRendered && (!node.memo || Boolean(node.propsChanged)));
          if (renders) out.push(node.id);
          for (const child of node.children ?? []) visit(child, renders);
        }
        visit(tree, false);
        return out;
      }`,
    cases: [
      [[{ id: 'App', children: [
        { id: 'Header', children: [{ id: 'Logo', memo: true, children: [] }] },
        { id: 'Feed', memo: true, propsChanged: true, children: [{ id: 'Post', children: [] }] },
      ] }, 'App'], ['App', 'Header', 'Feed', 'Post']],
      [[{ id: 'App', children: [
        { id: 'Sidebar', memo: true, children: [{ id: 'Menu', children: [] }] },
        { id: 'Main', children: [{ id: 'Editor', children: [{ id: 'Toolbar', children: [] }] }] },
      ] }, 'Editor'], ['Editor', 'Toolbar']],
      [[{ id: 'App', children: [{ id: 'A', memo: true, children: [{ id: 'B', children: [] }] }] }, 'App'], ['App']],
    ],
    hints: ['Recurse with a flag that says whether the parent rendered.', 'A non-rendering node still needs its children visited, because the start node might be below it.'],
    why: 'This is why the React Compiler memoizes at all: without it, renders flow down from the component whose state changed. A plain child follows its parent, and a memoized child with unchanged props cuts the flow for its whole subtree. Ancestors of the start node never re-render.',
    skills: ['react-rendering', 'recursion'],
    reviewOf: `${C}/memo-rules/simulate-context-renders`,
  }),
  tested({
    slug: 'create-memo', title: 'Build memo()',
    prompt: 'Export `memo(component, areEqual)`. Return a function `(props) => output` that calls `component(props)` on the first call, and afterwards returns the previous output without calling `component` when `areEqual(prevProps, nextProps)` is true. Default `areEqual` is a shallow comparison with `Object.is`. The props used for the next comparison are always the latest ones.',
    fn: 'memo', params: 'component, areEqual',
    sol: code`
      function shallowEqual(a, b) {
        const ka = Object.keys(a);
        if (ka.length !== Object.keys(b).length) return false;
        return ka.every((k) => k in b && Object.is(a[k], b[k]));
      }
      export function memo(component, areEqual = shallowEqual) {
        let hasPrev = false;
        let prevProps;
        let prevOutput;
        return (props) => {
          if (hasPrev && areEqual(prevProps, props)) {
            prevProps = props;
            return prevOutput;
          }
          hasPrev = true;
          prevProps = props;
          prevOutput = component(props);
          return prevOutput;
        };
      }`,
    tests: [
      ['skips when props are shallow-equal', `let renders = 0;
const Row = mod.memo((p) => { renders++; return { type: 'li', props: {}, children: [p.label] }; });
const out1 = Row({ label: 'a', id: 1 });
const out2 = Row({ label: 'a', id: 1 });
assert.equal(renders, 1);
assert.equal(out1, out2, 'the previous output is reused');
Row({ label: 'b', id: 1 });
assert.equal(renders, 2);`],
      ['new objects in props are changes', `let renders = 0;
const Box = mod.memo(() => { renders++; return null; });
Box({ style: { color: 'red' } });
Box({ style: { color: 'red' } });
assert.equal(renders, 2);`],
      ['custom areEqual', `let renders = 0;
const Item = mod.memo((p) => { renders++; return p.item.title; }, (a, b) => a.item.id === b.item.id && a.item.v === b.item.v);
Item({ item: { id: 1, v: 1, title: 'x' } });
Item({ item: { id: 1, v: 1, title: 'x' } });
Item({ item: { id: 1, v: 2, title: 'y' } });
assert.equal(renders, 2);`],
      ['an undefined output is still cached', `let renders = 0;
const Empty = mod.memo(() => { renders++; return undefined; });
Empty({}); Empty({});
assert.equal(renders, 1);`],
    ],
    hints: ['Use a separate `hasPrev` flag; the output itself may be `undefined` or `null`.', 'Write a small `shallowEqual` as the default comparison.'],
    why: 'This is the cache the React Compiler inserts around a component for you: memo is a one-entry cache keyed on props, so knowing its rule tells you when the compiled cache hits and why a prop rebuilt every render defeats it. A separate "has rendered" flag matters because a component may legitimately return `null` or `undefined`, and that output must be reusable too.',
    skills: ['memoization', 'closures'],
  }),
  parsonsEx({
    slug: 'parsons-memo', title: 'A memo wrapper',
    prompt: 'Arrange the lines into a minimal `memo(component)` that reuses the last output while props are shallow-equal. `shallowEqual` already exists.',
    lines: [
      'function memo(component) {',
      '  let last = null;',
      '  return (props) => {',
      '    if (last && shallowEqual(last.props, props)) return last.output;',
      '    last = { props, output: component(props) };',
      '    return last.output;',
      '  };',
      '}',
    ],
    distractors: ['    if (last && last.props === props) return last.output;'],
    hints: ['Parents create a new props object on every render.'],
    explanation: 'The closure keeps the previous props and output. The comparison must be shallow, because a parent builds a new props object on every render; comparing the objects with `===` (the distractor) would never hit.',
    skills: ['memoization'],
  }),
  drill({
    slug: 'keyed-diff', title: 'Match children by key',
    prompt: 'Export `keyedDiff(prevKeys, nextKeys)` returning `{ kept, added, removed, moved }`. `kept`: keys in both lists, in next order. `added`: keys only in next, in next order. `removed`: keys only in prev, in prev order. `moved`: kept keys whose index differs between the lists, in next order.',
    fn: 'keyedDiff', params: 'prevKeys, nextKeys',
    sol: code`
      export function keyedDiff(prevKeys, nextKeys) {
        const kept = nextKeys.filter((k) => prevKeys.includes(k));
        const added = nextKeys.filter((k) => !prevKeys.includes(k));
        const removed = prevKeys.filter((k) => !nextKeys.includes(k));
        const moved = kept.filter((k) => prevKeys.indexOf(k) !== nextKeys.indexOf(k));
        return { kept, added, removed, moved };
      }`,
    cases: [
      [[['a', 'b', 'c'], ['a', 'b', 'c']], { kept: ['a', 'b', 'c'], added: [], removed: [], moved: [] }],
      [[['a', 'b', 'c'], ['x', 'a', 'b', 'c']], { kept: ['a', 'b', 'c'], added: ['x'], removed: [], moved: ['a', 'b', 'c'] }],
      [[['a', 'b', 'c'], ['c', 'b']], { kept: ['c', 'b'], added: [], removed: ['a'], moved: ['c'] }],
      [[['a', 'b'], ['a', 'd']], { kept: ['a'], added: ['d'], removed: ['b'], moved: [] }],
    ],
    hints: ['Three `filter` calls with `includes` give kept, added, and removed.', 'For moved, compare `indexOf` in both lists.'],
    why: 'This is the bookkeeping a reconciler does with keys: kept children keep their state, added ones mount fresh, removed ones unmount, and moved ones are repositioned. With stable keys, prepending one item moves the others instead of re-creating all of them.',
    skills: ['react-rendering', 'data-transformation'],
  }),
  drill({
    slug: 'state-after-reorder', title: 'Where does row state go?',
    prompt: [
      'Export `stateAfterReorder(prevIds, states, nextIds, keyBy)`. `states[i]` is the local state of the row rendered for `prevIds[i]`. Return the states the rows for `nextIds` will show:',
      '- `keyBy === "id"`: each id keeps its own state; ids that are new get `""`.',
      '- `keyBy === "index"`: state stays with the position; positions past the old length get `""`.',
    ].join('\n'),
    fn: 'stateAfterReorder', params: 'prevIds, states, nextIds, keyBy',
    sol: code`
      export function stateAfterReorder(prevIds, states, nextIds, keyBy) {
        if (keyBy === 'index') return nextIds.map((_, i) => (i < states.length ? states[i] : ''));
        return nextIds.map((id) => {
          const i = prevIds.indexOf(id);
          return i === -1 ? '' : states[i];
        });
      }`,
    cases: [
      [[['milk', 'eggs'], ['2 cartons', ''], ['bread', 'milk', 'eggs'], 'id'], ['', '2 cartons', '']],
      [[['milk', 'eggs'], ['2 cartons', ''], ['bread', 'milk', 'eggs'], 'index'], ['2 cartons', '', '']],
      [[['a', 'b', 'c'], ['x', 'y', 'z'], ['c', 'b', 'a'], 'id'], ['z', 'y', 'x']],
      [[['a', 'b', 'c'], ['x', 'y', 'z'], ['c', 'b', 'a'], 'index'], ['x', 'y', 'z']],
      [[['a', 'b', 'c'], ['x', 'y', 'z'], ['a', 'c'], 'index'], ['x', 'y']],
    ],
    hints: ['With index keys, the state at position `i` stays at position `i`.', 'With id keys, look each id up in `prevIds`.'],
    why: 'The two answers differ exactly when the list is reordered or something is inserted before existing rows. That difference is the index-key bug: with positions as keys, typed text, focus, and expanded panels stay put while the items move.',
    skills: ['react-rendering'],
  }),
  drill({
    slug: 'visible-range', title: 'Virtualize a long list',
    prompt: 'Export `visibleRange({ scrollTop, rowHeight, viewportHeight, total, overscan })` returning `{ start, end }` (end exclusive): `start` is `floor(scrollTop / rowHeight) - overscan`, not below 0. `end` is `ceil((scrollTop + viewportHeight) / rowHeight) + overscan`, not above `total`.',
    fn: 'visibleRange', params: '{ scrollTop, rowHeight, viewportHeight, total, overscan }',
    sol: code`
      export function visibleRange({ scrollTop, rowHeight, viewportHeight, total, overscan }) {
        const start = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
        const end = Math.min(total, Math.ceil((scrollTop + viewportHeight) / rowHeight) + overscan);
        return { start, end };
      }`,
    cases: [
      [[{ scrollTop: 0, rowHeight: 20, viewportHeight: 100, total: 1000, overscan: 2 }], { start: 0, end: 7 }],
      [[{ scrollTop: 450, rowHeight: 20, viewportHeight: 100, total: 1000, overscan: 2 }], { start: 20, end: 30 }],
      [[{ scrollTop: 19950, rowHeight: 20, viewportHeight: 100, total: 1000, overscan: 3 }], { start: 994, end: 1000 }],
      [[{ scrollTop: 0, rowHeight: 30, viewportHeight: 600, total: 5, overscan: 5 }], { start: 0, end: 5 }],
    ],
    hints: ['The first visible row is the scroll offset divided by the row height, rounded down.', 'Clamp both ends with `Math.max` and `Math.min`.'],
    why: 'Rendering only the rows in view, plus a few extra for smooth scrolling, keeps the work constant no matter how long the list is. Memo cannot help a list of 10,000 rows on its first render; not rendering them can.',
  }),
  tested({
    slug: 'batched-state', title: 'Batch updates into one render',
    prompt: [
      'Export `createBatchedState(initial, onRender)` returning `{ get(), set(update), batch(fn) }`. `update` is a value or an updater function.',
      '- Outside a batch, `set` applies the update and calls `onRender(state)` if the state changed (`Object.is`).',
      '- Inside `batch(fn)`, updates apply to the state right away but do not render. When the **outermost** batch finishes, call `onRender(state)` once if the state differs from when that batch started. Nested batches do not render on their own. The final render must happen even if `fn` throws.',
    ].join('\n'),
    fn: 'createBatchedState', params: 'initial, onRender',
    sol: code`
      export function createBatchedState(initial, onRender) {
        let state = initial;
        let depth = 0;
        let startState = initial;
        const resolve = (update) => (typeof update === 'function' ? update(state) : update);
        return {
          get: () => state,
          set(update) {
            const next = resolve(update);
            if (depth > 0) {
              state = next;
              return;
            }
            if (Object.is(next, state)) return;
            state = next;
            onRender(state);
          },
          batch(fn) {
            if (depth === 0) startState = state;
            depth++;
            try {
              fn();
            } finally {
              depth--;
              if (depth === 0 && !Object.is(state, startState)) onRender(state);
            }
          },
        };
      }`,
    tests: [
      ['unbatched sets render each time', `const renders = [];
const s = mod.createBatchedState(0, (v) => renders.push(v));
s.set(1); s.set((n) => n + 1); s.set(2);
assert.deepStrictEqual(renders, [1, 2]);`],
      ['a batch renders once', `const renders = [];
const s = mod.createBatchedState(0, (v) => renders.push(v));
s.batch(() => { s.set((n) => n + 1); s.set((n) => n + 1); s.set((n) => n + 1); });
assert.deepStrictEqual(renders, [3]);
assert.equal(s.get(), 3);`],
      ['nested batches render at the outermost end; no-op batches do not render', `const renders = [];
const s = mod.createBatchedState('a', (v) => renders.push(v));
s.batch(() => { s.set('b'); s.batch(() => s.set('c')); assert.deepStrictEqual(renders, []); });
s.batch(() => { s.set('x'); s.set('c'); });
assert.deepStrictEqual(renders, ['c']);`],
      ['still renders if the batch throws', `const renders = [];
const s = mod.createBatchedState(0, (v) => renders.push(v));
assert.throws(() => s.batch(() => { s.set(5); throw new Error('handler failed'); }), /handler failed/);
assert.deepStrictEqual(renders, [5]);
s.set(6);
assert.deepStrictEqual(renders, [5, 6], 'the batch depth must be back to 0');`],
    ],
    hints: ['Track batch depth; only depth 0 renders.', 'Remember the state at the start of the outermost batch to compare at the end.', 'Put the depth decrement and the final render in `finally`.'],
    why: 'Batching turns several updates from one event into one render, which is what React does automatically for updates in the same event or task. Comparing against the starting state skips renders for batches that changed nothing in the end.',
    skills: ['state-management', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-memo-identity', title: 'A memo that never skips',
    prompt: 'Rows wrapped in this `memo` re-render on every parent render, even though the parent passes the same `id` and `label` values every time. Click the buggy line.',
    code: code`
      function memo(component) {
        let lastProps = null;
        let lastOutput;
        return (props) => {
          if (lastProps !== null && lastProps === props) return lastOutput;
          lastProps = props;
          lastOutput = component(props);
          return lastOutput;
        };
      }`,
    bugLines: [5],
    hints: ['Does a parent pass the same props object twice?'],
    explanation: 'A parent builds a brand-new props object on every render, so `lastProps === props` on line 5 is never true. The check must compare the props shallowly, key by key: `shallowEqual(lastProps, props)`.',
    skills: ['debugging', 'memoization'],
  }),
  tested({
    slug: 'simulate-context-renders', title: 'Challenge: memo, state, and context together', difficulty: 3,
    prompt: [
      'Export `simulateContextRenders(tree, startId, changedContexts)`. Nodes are `{ id, memo, propsChanged, consumes, children }` (missing fields mean `false` or `[]`). `startId` may be `null`.',
      'A node re-renders when any of these holds: it is the start node; it consumes a context in `changedContexts` (this gets through memo, and even through a parent that did not render); or its parent re-rendered and it is not memoized or its props changed.',
      'Return `{ rendered, skipped }` in depth-first order. `skipped` lists memoized nodes whose parent re-rendered but which did not re-render themselves.',
    ].join('\n'),
    fn: 'simulateContextRenders', params: 'tree, startId, changedContexts',
    sol: code`
      export function simulateContextRenders(tree, startId, changedContexts) {
        const rendered = [];
        const skipped = [];
        function visit(node, parentRendered) {
          const readsChanged = (node.consumes ?? []).some((c) => changedContexts.includes(c));
          const fromParent = parentRendered && (!node.memo || Boolean(node.propsChanged));
          const renders = node.id === startId || readsChanged || fromParent;
          if (renders) rendered.push(node.id);
          else if (parentRendered && node.memo) skipped.push(node.id);
          for (const child of node.children ?? []) visit(child, renders);
        }
        visit(tree, false);
        return { rendered, skipped };
      }`,
    pre: `const tree = { id: 'App', children: [
  { id: 'Header', memo: true, children: [{ id: 'ThemeToggle', consumes: ['theme'], children: [{ id: 'Icon', children: [] }] }] },
  { id: 'Page', children: [
    { id: 'List', memo: true, propsChanged: true, children: [{ id: 'Row', memo: true, children: [] }] },
    { id: 'Footer', consumes: ['locale'], children: [] },
  ] },
] };`,
    tests: [
      ['state change at the root', `assert.deepStrictEqual(mod.simulateContextRenders(tree, 'App', []), {
  rendered: ['App', 'Page', 'List', 'Footer'],
  skipped: ['Header', 'Row'],
});`],
      ['context change alone reaches consumers through memo', `assert.deepStrictEqual(mod.simulateContextRenders(tree, null, ['theme']), {
  rendered: ['ThemeToggle', 'Icon'],
  skipped: [],
});`],
      ['state and context together', `assert.deepStrictEqual(mod.simulateContextRenders(tree, 'Page', ['theme', 'locale']), {
  rendered: ['ThemeToggle', 'Icon', 'Page', 'List', 'Footer'],
  skipped: ['Row'],
});`],
      ['missing fields default sensibly', `assert.deepStrictEqual(mod.simulateContextRenders({ id: 'A', children: [{ id: 'B', memo: true }] }, 'A', []), { rendered: ['A'], skipped: ['B'] });`],
    ],
    hints: ['Start from `simulateRenders` and add a third reason to render.', 'A node is "skipped" only if its parent rendered, it is memoized, and nothing else made it render.', 'Children of a context consumer that re-rendered follow the normal parent rules.'],
    why: 'Three forces drive renders: a component\'s own state, its parent re-rendering, and context it reads. memo only blocks the second. Seeing context updates pass straight through memoized parents explains why splitting contexts and lowering providers matter as much as memo itself.',
    skills: ['react-rendering', 'memoization'],
  }),
]);

export default module_('render-performance', 'Render Performance and the React Compiler', [equality, memoRules]);
