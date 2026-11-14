import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested, RUNTIME } from './_kit.mjs';

const C = 'react-patterns/hook-runtime';

// ---------------------------------------------------------------- Lesson 1

const slots = lesson('hook-slots', 'How Hooks Remember: Slots and Call Order', `
## A hook is a numbered slot

A component is a function, and functions forget everything when they return. So where does \`useState\` keep the count between renders? React keeps a list of **slots** for each mounted component. During a render, every hook call takes the next slot in order: the first \`useState\` gets slot 0, the next hook gets slot 1, and so on. The only thing that connects a hook call to its stored value is **its position in the call order**.

The extra drills in this lesson build that machinery as a small plain-JS model that follows the same rules. The lesson's core exercise then fixes the bug it explains in **real React 18**, where breaking the order makes React throw "Rendered more hooks than during the previous render".

### Worked example

\`\`\`js
const slots = [];
let cursor = 0;

function useState(initial) {
  const idx = cursor++;                         // 1. claim the next slot
  if (!(idx in slots)) slots[idx] = initial;    // 2. first render only
  return [slots[idx], (next) => { slots[idx] = next; }];  // 3. value + setter
}

function render(component) {
  cursor = 0;                                   // 4. every render starts at slot 0
  return component();
}
\`\`\`

1. \`cursor++\` hands out slot numbers in call order.
2. The initial value is stored only when the slot is empty, so later renders ignore it.
3. The setter closes over \`idx\`, so it always writes to the right slot.
4. Resetting the cursor is what makes render 2 line up with render 1.

### The rules of hooks fall out of this

If a hook runs inside an \`if\`, a loop, or after an early \`return\`, the number of calls can change between renders. Every hook after it then reads **someone else's slot**. That is why React insists on calling hooks at the top level, in the same order, every render. It is also why hook names start with \`use\`: tools can find them and check where they are called.

### Common mistakes

- Thinking state is attached to a variable name. It is attached to a call position.
- Calling a hook after an early return, such as \`if (!user) return null;\`. The first render with a user calls more hooks than the last one.
- Expecting the setter to change the current render's variable. It writes the slot; the new value appears on the **next** render.
`, [
  quiz({
    slug: 'quiz-why-order',
    prompt: 'In a hook runtime that stores state in numbered slots, why must a component call its hooks in the same order on every render?',
    options: [
      'Each call finds its value by position; a skipped call shifts the rest',
      'Hooks run slower in a different order, so React enforces a single order',
      'React sorts hook calls by name, so the order must not vary between renders',
      'The browser caches each component by its hook order and reuses that cache',
    ],
    answer: 0,
    hints: ['What is the only link between a `useState` call and its value?'],
    explanation: 'The runtime has no names to go on, only a cursor that counts calls. If one call is skipped, the next hook reads the skipped hook\'s slot and everything after it is off by one.',
  }),
  outputEx({
    slug: 'output-shifted-slots',
    prompt: 'This is a tiny slot runtime. `Profile` calls a hook inside an `if`. Predict the output.',
    code: code`
      const slots = [];
      let cursor = 0;
      function useState(initial) {
        const idx = cursor++;
        if (!(idx in slots)) slots[idx] = initial;
        return [slots[idx]];
      }
      function Profile(showAge) {
        cursor = 0;
        const [name] = useState('Ada');
        let age = null;
        if (showAge) [age] = useState(36);
        const [theme] = useState('dark');
        return name + ' ' + age + ' ' + theme;
      }
      console.log(Profile(false));
      console.log(Profile(true));
      console.log(slots.join(','));`,
    hints: ['On the first render, which slot does `theme` take?', 'On the second render, `age` takes slot 1. What is already stored there?'],
    explanation: 'Render 1 skips the age hook, so `theme` lands in slot 1. Render 2 calls three hooks: `age` takes slot 1 and reads `"dark"`, and `theme` gets a brand-new slot 2 initialized to `"dark"`. The age of 36 never appears. This is the bug the rules of hooks prevent.',
  }),
  stepsEx({
    slug: 'worked-two-renders',
    title: 'Tracing slots across renders',
    prompt: 'Trace this component through two renders with the slot runtime from the lesson.\n\n```js\nfunction Counter() {\n  const [count, setCount] = useState(0);\n  const [label] = useState("clicks");\n  if (count === 0) setCount(5);\n  return label + ": " + count;\n}\n```',
    steps: [
      { text: 'Render 1: `cursor` resets to 0. `useState(0)` claims slot 0 and stores 0. `useState("clicks")` claims slot 1 and stores `"clicks"`.',
        question: 'Render 1 calls `setCount(5)`. What does render 1 return?', options: ['`"clicks: 0"`', '`"clicks: 5"`', 'It throws'], answer: 0 },
      { text: 'The setter writes 5 into slot 0, but `count` in this render is a local constant that already holds 0. Render 1 returns `"clicks: 0"`.',
        question: 'Render 2: what does `useState(0)` return for `count`?', options: ['`0`, because the initial value is 0', '`5`, read from slot 0', '`undefined`'], answer: 1 },
      { text: 'Slot 0 is no longer empty, so the initial value is ignored and `count` is 5. The `if` is false, so nothing is written.',
        question: 'What does render 2 return?', options: ['`"clicks: 5"`', '`"5: clicks"`', '`"clicks: 0"`'], answer: 0 },
      { text: 'Render 2 returns `"clicks: 5"`. Two lessons in one trace: the initial value only matters for the first render, and a setter changes what the **next** render sees, not the current variable.' },
    ],
    hints: ['A setter writes to a slot. It cannot reach back and change a `const` that already exists.'],
    explanation: 'State lives in the slot, not in the local variable. Each render reads a fresh snapshot from the slots, which is why a setter\'s effect shows up on the following render.',
  }),
  drill({
    slug: 'is-hook-name', title: 'Recognize a hook name', difficulty: 1,
    prompt: 'Export `isHookName(name)`: `true` when `name` is `"use"` followed by an uppercase letter or a digit (`useState`, `useAuth`, `use3D`). Otherwise `false` (`use`, `user`, `useful`, `UseState`).',
    fn: 'isHookName', params: 'name',
    sol: code`
      export function isHookName(name) {
        return /^use[A-Z0-9]/.test(name);
      }`,
    cases: [
      [['useState'], true],
      [['useAuth'], true],
      [['use3D'], true],
      [['use'], false],
      [['user'], false],
      [['useful'], false],
      [['UseState'], false],
    ],
    hints: ['A regular expression anchored at the start does this in one line.', '`/^use[A-Z0-9]/`'],
    why: 'The `use` prefix plus a capital letter is the convention lint tools rely on to find hook calls and check that they run at the top level. Plain words like `user` or `useful` must not match, which is why the next character matters.',
    skills: ['react-hooks'],
  }),
  drill({
    slug: 'deps-changed', title: 'Did the dependencies change?', difficulty: 1,
    prompt: [
      'Export `depsChanged(prev, next)`, the check behind `useMemo` and `useEffect`:',
      '- `true` if `prev` is missing, `null` or `undefined` (first render), or `next` is missing (no dependency list means "every render").',
      '- `true` if the lengths differ.',
      '- `true` if any item differs by `Object.is`.',
      '- otherwise `false`.',
    ].join('\n'),
    fn: 'depsChanged', params: 'prev, next',
    sol: code`
      export function depsChanged(prev, next) {
        if (prev == null || next == null) return true;
        if (prev.length !== next.length) return true;
        return next.some((dep, i) => !Object.is(dep, prev[i]));
      }`,
    cases: [
      [[null, [1]], true],
      [[[1], null], true],
      [[[1, 'a'], [1, 'a']], false],
      [[[1, 'a'], [1, 'b']], true],
      [[[1], [1, 2]], true],
      [[[], []], false],
      [[[1, 2], [2, 1]], true],
    ],
    hints: ['Handle the two missing cases first; `value == null` is true for both `null` and `undefined`.', '`Array.prototype.some` with `Object.is` covers the item check.'],
    why: 'An empty list never changes, so an effect with `[]` runs once. A missing list always counts as changed, so the work runs every render. `Object.is` compares references for objects, which is why a new object or function in the list counts as a change.',
    skills: ['react-hooks', 'memoization'],
  }),
  fillEx({
    slug: 'fill-deps-check', title: 'Complete the dependency check',
    prompt: 'Fill the blanks so `depsChanged` compares dependency lists the way React does, and `render` lines up slots on every render.',
    template: 'function depsChanged(prev, next) {\n  if (prev === undefined || next === undefined) return true;\n  if (prev.length !== next.___) return true;\n  return next.some((dep, i) => !Object.___(dep, prev[i]));\n}\n\nfunction render(component) {\n  cursor = ___;\n  return component();\n}',
    blanks: [['length'], ['is'], ['0']],
    hints: ['React compares each dependency with the same function it uses for state bailouts.', 'Every render must start claiming slots from the first one.'],
    explanation: '`Object.is` is the comparison React uses: it treats `NaN` as equal to itself and compares objects by reference. Resetting `cursor` to 0 at the start of each render is what lets the first hook call find slot 0 again.',
    skills: ['react-hooks'],
  }),
  tested({
    slug: 'state-runtime', title: 'Build useState on slots',
    prompt: [
      'Export `createRuntime()` returning `{ render(component) }`.',
      '- `render` resets the slot cursor, calls `component({ useState })`, and returns its result.',
      '- `useState(initial)` claims the next slot. On the first render it stores `initial`, or calls it when it is a function (lazy initial state).',
      '- It returns `[value, setValue]`. `setValue` accepts a value or an updater function `(prev) => next`, and writes the slot. It does not re-render; the next `render` call sees the new value.',
      '- Each runtime has its own slots.',
    ].join('\n'),
    fn: 'createRuntime',
    sol: code`
      export function createRuntime() {
        const slots = [];
        let cursor = 0;
        function useState(initial) {
          const idx = cursor++;
          if (!(idx in slots)) slots[idx] = typeof initial === 'function' ? initial() : initial;
          const set = (next) => {
            slots[idx] = typeof next === 'function' ? next(slots[idx]) : next;
          };
          return [slots[idx], set];
        }
        return {
          render(component) {
            cursor = 0;
            return component({ useState });
          },
        };
      }`,
    pre: `const Counter = ({ useState }) => { const [n, setN] = useState(0); return { n, setN }; };`,
    tests: [
      ['state survives between renders', `const rt = mod.createRuntime();
const r1 = rt.render(Counter);
assert.equal(r1.n, 0);
r1.setN(r1.n + 1);
assert.equal(rt.render(Counter).n, 1);`],
      ['two hooks keep separate slots', `const rt = mod.createRuntime();
const Form = ({ useState }) => { const [a, setA] = useState('x'); const [b, setB] = useState(10); return { a, b, setA, setB }; };
const r = rt.render(Form);
r.setB(20);
const r2 = rt.render(Form);
assert.deepStrictEqual([r2.a, r2.b], ['x', 20]);`],
      ['updater functions chain', `const rt = mod.createRuntime();
const r = rt.render(Counter);
r.setN((n) => n + 1);
r.setN((n) => n + 1);
assert.equal(rt.render(Counter).n, 2);`],
      ['lazy initial state runs once', `const rt = mod.createRuntime();
let calls = 0;
const Lazy = ({ useState }) => useState(() => { calls++; return 'ready'; })[0];
assert.equal(rt.render(Lazy), 'ready');
rt.render(Lazy);
rt.render(Lazy);
assert.equal(calls, 1, 'the initializer must only run on the first render');`],
      ['runtimes are independent', `const a = mod.createRuntime();
const b = mod.createRuntime();
a.render(Counter).setN(7);
assert.equal(a.render(Counter).n, 7);
assert.equal(b.render(Counter).n, 0);`],
    ],
    hints: ['Keep `slots` and `cursor` inside `createRuntime` so each runtime is separate.', 'Use `idx in slots` to tell "never set" apart from "set to undefined".', 'The setter must capture `idx`, not read `cursor` later.'],
    why: 'The cursor resets at the start of every render, so the first `useState` call always finds slot 0. The setter closes over its own index, which is why it keeps writing to the right slot even after the render that created it has finished.',
    skills: ['react-hooks', 'closures'],
  }),
  parsonsEx({
    slug: 'parsons-use-state', title: 'useState with updater support',
    prompt: 'Arrange the lines into a slot-based `useState` that supports updater functions. `slots` and `cursor` already exist.',
    lines: [
      'function useState(initial) {',
      '  const idx = cursor++;',
      '  if (!(idx in slots)) slots[idx] = initial;',
      '  return [slots[idx], (next) => {',
      "    slots[idx] = typeof next === 'function' ? next(slots[idx]) : next;",
      '  }];',
      '}',
    ],
    distractors: ['  const idx = cursor;'],
    hints: ['The cursor must move forward on every call, or every hook shares slot 0.'],
    explanation: 'Claiming the slot with `cursor++` gives each call its own index. The initial value is stored only once, and the setter applies an updater to the latest slot value. The distractor never advances the cursor, so every hook would read and write the same slot.',
    skills: ['react-hooks'],
  }),
  tested({
    slug: 'memo-runtime', title: 'Build useMemo and useCallback',
    prompt: [
      'Export `createMemoRuntime()` returning `{ render(component) }`. `render` resets the cursor and calls `component({ useMemo, useCallback })`.',
      '- `useMemo(compute, deps)` returns the cached value when the previous deps exist and every dep is `Object.is`-equal with the same length. Otherwise it calls `compute()`, stores the value with the new deps, and returns it. No deps (`undefined`) means compute every render.',
      '- `useCallback(fn, deps)` returns the cached function under the same rule (it is `useMemo(() => fn, deps)`).',
    ].join('\n'),
    fn: 'createMemoRuntime',
    sol: code`
      export function createMemoRuntime() {
        const slots = [];
        let cursor = 0;
        const changed = (prev, next) =>
          !prev || !next || prev.length !== next.length || next.some((d, i) => !Object.is(d, prev[i]));
        function useMemo(compute, deps) {
          const idx = cursor++;
          const prev = slots[idx];
          if (prev && !changed(prev.deps, deps)) return prev.value;
          slots[idx] = { value: compute(), deps };
          return slots[idx].value;
        }
        function useCallback(fn, deps) {
          return useMemo(() => fn, deps);
        }
        return {
          render(component) {
            cursor = 0;
            return component({ useMemo, useCallback });
          },
        };
      }`,
    tests: [
      ['recomputes only when deps change', `const rt = mod.createMemoRuntime();
let computes = 0;
let n = 2;
const C = ({ useMemo }) => useMemo(() => { computes++; return n * n; }, [n]);
assert.equal(rt.render(C), 4);
assert.equal(rt.render(C), 4);
n = 3;
assert.equal(rt.render(C), 9);
assert.equal(computes, 2);`],
      ['no deps means every render', `const rt = mod.createMemoRuntime();
let computes = 0;
const C = ({ useMemo }) => useMemo(() => ++computes);
rt.render(C); rt.render(C); rt.render(C);
assert.equal(computes, 3);`],
      ['empty deps compute once', `const rt = mod.createMemoRuntime();
let computes = 0;
const C = ({ useMemo }) => useMemo(() => ++computes, []);
rt.render(C); rt.render(C);
assert.equal(computes, 1);`],
      ['objects in deps compare by reference', `const rt = mod.createMemoRuntime();
let computes = 0;
let filter = { q: 'a' };
const C = ({ useMemo }) => useMemo(() => ++computes, [filter]);
rt.render(C);
filter = { q: 'a' };
rt.render(C);
assert.equal(computes, 2, 'a new object with the same contents is still a change');`],
      ['useCallback keeps the same function', `const rt = mod.createMemoRuntime();
let id = 1;
const C = ({ useCallback }) => useCallback(() => id, [id]);
const f1 = rt.render(C);
const f2 = rt.render(C);
assert.equal(f1, f2, 'same deps, same function');
id = 2;
const f3 = rt.render(C);
assert.notEqual(f3, f1, 'new deps, new function');`],
    ],
    hints: ['Store `{ value, deps }` in each slot.', 'Write a small `changed(prev, next)` helper and reuse it.', '`useCallback(fn, deps)` is exactly `useMemo(() => fn, deps)`.'],
    why: 'Memo hooks are a slot plus a dependency comparison. Because deps are compared with `Object.is`, a freshly created object or array always counts as changed, which is the root of many "my memo never hits" bugs.',
    skills: ['react-hooks', 'memoization'],
  }),
  tested({
    slug: 'effect-runtime', title: 'Build useEffect with cleanup',
    prompt: [
      'Export `createEffectRuntime()` returning `{ render(component), unmount() }`. `render` calls `component({ useEffect })` and returns its result.',
      '- `useEffect(effect, deps)` does not run during the component call. Effects whose deps changed (same rule as `useMemo`; no deps means every render) are queued and run **after** the component returns, in call order.',
      '- Before an effect runs again, the cleanup function it returned last time runs first.',
      '- `unmount()` runs every outstanding cleanup once.',
    ].join('\n'),
    fn: 'createEffectRuntime',
    sol: code`
      export function createEffectRuntime() {
        const slots = [];
        let cursor = 0;
        let queue = [];
        const changed = (prev, next) =>
          !prev || !next || prev.length !== next.length || next.some((d, i) => !Object.is(d, prev[i]));
        function useEffect(effect, deps) {
          const idx = cursor++;
          const prev = slots[idx];
          if (prev && !changed(prev.deps, deps)) return;
          const slot = { deps, cleanup: prev ? prev.cleanup : null };
          slots[idx] = slot;
          queue.push(() => {
            if (slot.cleanup) slot.cleanup();
            const result = effect();
            slot.cleanup = typeof result === 'function' ? result : null;
          });
        }
        return {
          render(component) {
            cursor = 0;
            queue = [];
            const out = component({ useEffect });
            const run = queue;
            queue = [];
            run.forEach((job) => job());
            return out;
          },
          unmount() {
            for (const slot of slots) {
              if (slot && slot.cleanup) {
                slot.cleanup();
                slot.cleanup = null;
              }
            }
          },
        };
      }`,
    tests: [
      ['effects run after the component returns', `const rt = mod.createEffectRuntime();
const log = [];
rt.render(({ useEffect }) => { useEffect(() => { log.push('effect'); }, []); log.push('render'); });
assert.deepStrictEqual(log, ['render', 'effect']);`],
      ['cleanup runs before the next run and on unmount', `const rt = mod.createEffectRuntime();
const log = [];
let id = 1;
const C = ({ useEffect }) => {
  log.push('render ' + id);
  useEffect(() => { const mine = id; log.push('effect ' + mine); return () => log.push('cleanup ' + mine); }, [id]);
};
rt.render(C); rt.render(C); id = 2; rt.render(C); rt.unmount();
assert.deepStrictEqual(log, ['render 1', 'effect 1', 'render 1', 'render 2', 'cleanup 1', 'effect 2', 'cleanup 2']);`],
      ['no deps runs every render, [] runs once', `const rt = mod.createEffectRuntime();
let every = 0; let once = 0;
const C = ({ useEffect }) => { useEffect(() => { every++; }); useEffect(() => { once++; }, []); };
rt.render(C); rt.render(C); rt.render(C);
assert.deepStrictEqual([every, once], [3, 1]);`],
      ['unmount cleans up only once', `const rt = mod.createEffectRuntime();
let cleanups = 0;
rt.render(({ useEffect }) => { useEffect(() => () => { cleanups++; }, []); });
rt.unmount(); rt.unmount();
assert.equal(cleanups, 1);`],
      ['effects run in call order', `const rt = mod.createEffectRuntime();
const log = [];
rt.render(({ useEffect }) => { useEffect(() => { log.push('a'); }); useEffect(() => { log.push('b'); }); });
assert.deepStrictEqual(log, ['a', 'b']);`],
    ],
    hints: ['Collect effects in a queue during the component call and run the queue afterwards.', 'Keep the previous cleanup in the slot so the next run can call it first.', 'Set `cleanup` to `null` after unmount runs it.'],
    why: 'Effects are deferred work tied to a slot. Running them after the component returns means the render itself stays pure. Pairing each run with the previous cleanup is what keeps subscriptions and timers from piling up when dependencies change.',
    skills: ['react-hooks'],
  }),
  spotEx({
    slug: 'spot-conditional-hook', title: 'Page number jumps into the price filter',
    prompt: 'Render `Filters` with `advanced: false`, call `setPage(3)`, then render again with `advanced: true`. `minPrice` comes back as `3` and `page` resets to `1`. Click the line that causes the bug.',
    code: code`
      function Filters(hooks, props) {
        const [sort] = hooks.useState('name');
        if (props.advanced) {
          const [minPrice] = hooks.useState(0);
          props.onMinPrice(minPrice);
        }
        const [page, setPage] = hooks.useState(1);
        return { sort, page, setPage };
      }`,
    bugLines: [4],
    hints: ['Count the hook calls in each render. Which slot does `page` use in the first render?'],
    explanation: 'Line 4 calls a hook only when `advanced` is true. In the first render `page` uses slot 1, so `setPage(3)` writes 3 there. In the second render the extra call on line 4 claims slot 1 and reads 3, and `page` gets a fresh slot 2. Move the `useState(0)` call above the `if` so every render calls the same hooks.',
    skills: ['debugging', 'react-hooks'],
  }),
  drill({
    slug: 'hook-order-check', title: 'Detect a changed hook order',
    prompt: [
      'Export `checkHookOrder(renders)`. `renders` is a list of renders; each render is the list of hook names it called, in order.',
      'Compare every later render with the first one. Return `null` if all match. Otherwise return the first mismatch as `{ render, index, expected, got }` (render and index are 0-based). Use `null` for `expected` or `got` when one list is shorter.',
    ].join('\n'),
    fn: 'checkHookOrder', params: 'renders',
    sol: code`
      export function checkHookOrder(renders) {
        const first = renders[0] ?? [];
        for (let r = 1; r < renders.length; r++) {
          const current = renders[r];
          const n = Math.max(first.length, current.length);
          for (let i = 0; i < n; i++) {
            if (first[i] !== current[i]) {
              return { render: r, index: i, expected: first[i] ?? null, got: current[i] ?? null };
            }
          }
        }
        return null;
      }`,
    cases: [
      [[[['useState', 'useEffect'], ['useState', 'useEffect']]], null],
      [[[['useState', 'useEffect'], ['useState', 'useRef', 'useEffect']]], { render: 1, index: 1, expected: 'useEffect', got: 'useRef' }],
      [[[['useState', 'useMemo'], ['useState', 'useMemo'], ['useState']]], { render: 2, index: 1, expected: 'useMemo', got: null }],
      [[[['useState'], ['useState', 'useEffect']]], { render: 1, index: 1, expected: null, got: 'useEffect' }],
      [[[['useState']]], null],
    ],
    hints: ['Loop over the longer of the two lists so missing and extra calls are both caught.', '`first[i] ?? null` turns a missing entry into `null`.'],
    why: 'This is the check React performs in development when it warns that hooks were called in a different order. Comparing by position, including length differences, catches skipped calls, extra calls, and early returns.',
    skills: ['react-hooks', 'debugging'],
  }),
  tested({
    slug: 'reducer-runtime', title: 'Build useReducer on slots',
    prompt: [
      'Export `createReducerRuntime()` returning `{ render(component) }`. `render` resets the cursor and calls `component({ useReducer })`.',
      '- `useReducer(reducer, initialArg, init)` stores `init(initialArg)` on the first render when `init` is given, otherwise `initialArg`.',
      '- It returns `[state, dispatch]`. `dispatch(action)` replaces the slot value with `reducer(state, action)`, using the reducer passed in the **most recent** render.',
      '- `dispatch` must be the same function on every render.',
    ].join('\n'),
    fn: 'createReducerRuntime',
    sol: code`
      export function createReducerRuntime() {
        const slots = [];
        let cursor = 0;
        function useReducer(reducer, initialArg, init) {
          const idx = cursor++;
          if (!(idx in slots)) {
            const slot = { state: init ? init(initialArg) : initialArg, reducer };
            slot.dispatch = (action) => { slot.state = slot.reducer(slot.state, action); };
            slots[idx] = slot;
          }
          const slot = slots[idx];
          slot.reducer = reducer;
          return [slot.state, slot.dispatch];
        }
        return {
          render(component) {
            cursor = 0;
            return component({ useReducer });
          },
        };
      }`,
    pre: `const counter = (s, a) => (a.type === 'inc' ? s + 1 : a.type === 'add' ? s + a.by : s);`,
    tests: [
      ['dispatch updates state for the next render', `const rt = mod.createReducerRuntime();
const C = ({ useReducer }) => useReducer(counter, 0);
const [s, dispatch] = rt.render(C);
assert.equal(s, 0);
dispatch({ type: 'inc' });
dispatch({ type: 'add', by: 5 });
assert.equal(rt.render(C)[0], 6);`],
      ['lazy init runs once', `const rt = mod.createReducerRuntime();
let calls = 0;
const C = ({ useReducer }) => useReducer(counter, 10, (n) => { calls++; return n * 2; });
assert.equal(rt.render(C)[0], 20);
rt.render(C);
assert.equal(calls, 1);`],
      ['dispatch is stable', `const rt = mod.createReducerRuntime();
const C = ({ useReducer }) => useReducer(counter, 0);
const d1 = rt.render(C)[1];
const d2 = rt.render(C)[1];
assert.equal(d1, d2, 'dispatch must keep its identity across renders');`],
      ['uses the latest reducer', `const rt = mod.createReducerRuntime();
let factor = 1;
const C = ({ useReducer }) => useReducer((s, a) => s + a * factor, 0);
const dispatch = rt.render(C)[1];
factor = 10;
rt.render(C);
dispatch(2);
assert.equal(rt.render(C)[0], 20, 'dispatch should call the reducer from the most recent render');`],
    ],
    hints: ['Create `dispatch` once, when the slot is created, and store it in the slot.', 'Update `slot.reducer` on every render so dispatch reads the latest one.'],
    why: 'Creating dispatch once per slot is what gives it a stable identity, so it can be passed down or listed in dependency arrays without causing re-runs. Reading the reducer from the slot at dispatch time means props captured in the reducer are always current.',
    skills: ['react-hooks', 'reducers'],
    reviewOf: `${C}/hook-slots/full-runtime`,
  }),
  tested({
    slug: 'full-runtime', title: 'Challenge: a runtime that enforces the rules of hooks', difficulty: 3,
    prompt: [
      'Export `createRuntime()` returning `{ render(component), unmount() }`. `render` calls `component({ useState, useRef, useEffect })` and returns its result.',
      '- `useState` and `useEffect` behave as in the earlier exercises (lazy initial state, updater functions, effects after the component returns, cleanup before re-run and on unmount). `useRef(initial)` returns the same `{ current }` object every render.',
      '- Every slot remembers which kind of hook created it. If a later render calls a different kind at that position, throw an `Error` whose message contains `hook order`.',
      '- After the first render, calling more hooks than the previous render throws an `Error` containing `more hooks`; calling fewer throws one containing `fewer hooks` (check when the component returns).',
    ].join('\n'),
    fn: 'createRuntime',
    sol: code`
      export function createRuntime() {
        const slots = [];
        let cursor = 0;
        let queue = [];
        let mounted = false;
        const changed = (prev, next) =>
          !prev || !next || prev.length !== next.length || next.some((d, i) => !Object.is(d, prev[i]));
        function slotFor(kind, create) {
          const idx = cursor++;
          if (idx >= slots.length) {
            if (mounted) throw new Error('Rendered more hooks than during the previous render');
            slots.push({ kind, ...create() });
          }
          const slot = slots[idx];
          if (slot.kind !== kind) {
            throw new Error('Changed hook order: expected ' + slot.kind + ' at ' + idx + ' but got ' + kind);
          }
          return slot;
        }
        const hooks = {
          useState(initial) {
            const slot = slotFor('state', () => ({ value: typeof initial === 'function' ? initial() : initial }));
            return [slot.value, (next) => { slot.value = typeof next === 'function' ? next(slot.value) : next; }];
          },
          useRef(initial) {
            return slotFor('ref', () => ({ value: { current: initial } })).value;
          },
          useEffect(effect, deps) {
            const slot = slotFor('effect', () => ({ deps: undefined, cleanup: null }));
            if (!changed(slot.deps, deps)) return;
            slot.deps = deps;
            queue.push(() => {
              if (slot.cleanup) slot.cleanup();
              const result = effect();
              slot.cleanup = typeof result === 'function' ? result : null;
            });
          },
        };
        return {
          render(component) {
            cursor = 0;
            queue = [];
            const out = component(hooks);
            if (mounted && cursor < slots.length) throw new Error('Rendered fewer hooks than expected');
            mounted = true;
            const run = queue;
            queue = [];
            run.forEach((job) => job());
            return out;
          },
          unmount() {
            for (const slot of slots) {
              if (slot.kind === 'effect' && slot.cleanup) {
                slot.cleanup();
                slot.cleanup = null;
              }
            }
          },
        };
      }`,
    tests: [
      ['state, refs, and effects work together', `const rt = mod.createRuntime();
const log = [];
const C = ({ useState, useRef, useEffect }) => {
  const [n, setN] = useState(0);
  const renders = useRef(0);
  renders.current++;
  useEffect(() => { log.push('effect ' + n); return () => log.push('cleanup ' + n); }, [n]);
  return { n, setN, renders: renders.current };
};
const r1 = rt.render(C);
r1.setN((x) => x + 1);
const r2 = rt.render(C);
rt.unmount();
assert.deepStrictEqual([r2.n, r2.renders], [1, 2]);
assert.deepStrictEqual(log, ['effect 0', 'cleanup 0', 'effect 1', 'cleanup 1']);`],
      ['a different hook kind at a slot throws', `const rt = mod.createRuntime();
let flip = false;
const C = (h) => { if (flip) h.useRef(0); else h.useState(0); };
rt.render(C);
flip = true;
assert.throws(() => rt.render(C), /hook order/i);`],
      ['more hooks than before throws', `const rt = mod.createRuntime();
let extra = false;
const C = (h) => { h.useState(1); if (extra) h.useState(2); };
rt.render(C);
extra = true;
assert.throws(() => rt.render(C), /more hooks/i);`],
      ['fewer hooks than before throws', `const rt = mod.createRuntime();
let early = false;
const C = (h) => { h.useState(1); if (early) return null; h.useEffect(() => {}, []); return 'ok'; };
assert.equal(rt.render(C), 'ok');
early = true;
assert.throws(() => rt.render(C), /fewer hooks/i);`],
      ['lazy state and stable refs', `const rt = mod.createRuntime();
let inits = 0;
const C = (h) => [h.useState(() => { inits++; return 'x'; })[0], h.useRef({ id: 1 })];
const [a, ref1] = rt.render(C);
const [, ref2] = rt.render(C);
assert.equal(a, 'x');
assert.equal(inits, 1);
assert.equal(ref1, ref2, 'useRef must return the same object every render');`],
    ],
    hints: ['Give every slot a `kind` and route every hook through one `slotFor(kind, create)` helper.', 'Only allow new slots on the first render; after that, a missing slot means "more hooks".', 'After the component returns, compare `cursor` with `slots.length` to catch "fewer hooks".'],
    why: 'Recording the hook kind per slot turns the silent slot-shift bug from the earlier exercises into a loud error, which is exactly what React does in development. Counting calls on both sides catches extra hooks inside conditions and missing hooks after early returns.',
    skills: ['react-hooks', 'error-handling'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const custom = lesson('custom-hooks', 'Writing Custom Hooks', `
## Reuse stateful logic, not state

A **custom hook** is a function whose name starts with \`use\` and that calls other hooks. It lets two components share *logic* (how a toggle flips, how a value is debounced) while each component still gets its **own** state, because each call claims its own slots.

The core exercise is a real hook in real React 18 (\`import { useEffect, useState } from 'react'\`). The extra drills use the previous lesson's plain-JS runtime instead: their hooks take a \`hooks\` object as the first argument (\`{ useState, useReducer, useRef, useMemo, useCallback, useEffect }\`), setters never re-render by themselves, and a test calls \`rerender()\` to see the next render. That model makes each render visible step by step; the shape of the hook is the same in both.

### Worked example

\`\`\`js
export function usePrevious(hooks, value) {
  const ref = hooks.useRef(undefined);       // 1. a box that survives renders
  hooks.useEffect(() => {
    ref.current = value;                     // 3. after render: remember this value
  });
  return ref.current;                        // 2. during render: still the old one
}
\`\`\`

Rendering with 1, then 2, then 3 returns \`undefined\`, 1, 2.

1. \`useRef\` gives a mutable box. Changing \`ref.current\` does not cause a render.
2. The return happens during render, so it reads what the **previous** render stored.
3. The effect runs after the render, so it updates the box for next time.

### Designing a good custom hook

- Return what callers need, in a stable shape: a tuple like \`[on, toggle]\` for two values, an object for more.
- Use **updater functions** (\`setCount((c) => c + 1)\`) so two calls in a row both count.
- Wrap returned functions in \`useCallback\` when callers may pass them to memoized children or list them as dependencies.
- Clean up what you start: timers, intervals, subscriptions.

### Common mistakes

- Expecting two components that call \`useToggle\` to share a value. Each call has its own state; sharing needs context or lifting state up.
- Capturing a stale value: \`useCallback(() => setOn(!on), [])\` reads the first render's \`on\` forever.
- Forgetting a cleanup, so every change starts another timer.
`, [
  flashcard({
    slug: 'card-custom-hook', front: 'What makes a function a custom hook, and what does sharing one between two components share?',
    back: 'A custom hook is a function named `useSomething` that calls other hooks. Two components that call it share the **logic** only. Each call gets its own slots, so each component has its own state.',
    explanation: 'Custom hooks are a way to reuse code, not a way to share data. Shared data needs context, a store, or lifting state up.',
  }),
  quiz({
    slug: 'quiz-two-callers',
    prompt: '`Sidebar` and `Header` both call `const [open, toggle] = useToggle(hooks, false)`. The user toggles the sidebar. What happens to `open` in `Header`?',
    options: [
      'Nothing: each call to the hook has its own state',
      'It becomes true, because the hook\'s state is shared by its callers',
      'It throws, because a custom hook may be used by only one component',
      'It becomes true, but only if both components name the variable `open`',
    ],
    answer: 0,
    hints: ['Where does each `useState` call store its value?'],
    explanation: 'Each component instance has its own list of slots, and each call to `useToggle` claims slots in the component that calls it. The logic is shared; the state is not.',
  }),
  stepsEx({
    slug: 'worked-use-previous',
    title: 'Why usePrevious lags one render behind',
    prompt: 'Trace `usePrevious(hooks, value)` from the lesson as a component renders with `value` = 5, then 8, then 8 again.',
    steps: [
      { text: 'Render 1: `useRef(undefined)` creates `{ current: undefined }`. The function returns `ref.current` right away.',
        question: 'What does render 1 return?', options: ['`undefined`', '`5`', '`null`'], answer: 0 },
      { text: 'Render 1 returns `undefined`. Then the runtime runs effects: `ref.current = 5`. No re-render happens, because writing to a ref never triggers one.',
        question: 'Render 2 has `value = 8`. What does it return?', options: ['`8`', '`5`', '`undefined`'], answer: 1 },
      { text: 'Render 2 returns 5, the value stored after render 1. After render 2, the effect stores 8.',
        question: 'Render 3 has `value = 8` again. What does it return?', options: ['`5`', '`8`', '`undefined`'], answer: 1 },
      { text: 'Render 3 returns 8, because that is what render 2 stored. "Previous" means *the value at the previous render*, not *the last different value*. A version that tracks the last different value would compare first and only update when the value changed.' },
    ],
    hints: ['The return statement runs before the effect does.'],
    explanation: 'The render reads the ref before the effect writes it, so the hook always reports the value from one render earlier. Refs are the right tool because updating them does not cause another render.',
  }),
  tested({
    slug: 'use-toggle', title: 'useToggle', difficulty: 1,
    prompt: 'Export `useToggle(hooks, initial = false)` returning `[on, toggle]`. `toggle()` flips the value with an updater function, so calling it twice before the next render flips twice. `toggle` must keep the same identity across renders (use `hooks.useCallback`).',
    fn: 'useToggle', params: 'hooks, initial = false',
    pre: RUNTIME,
    sol: code`
      export function useToggle(hooks, initial = false) {
        const [on, setOn] = hooks.useState(initial);
        const toggle = hooks.useCallback(() => setOn((v) => !v), []);
        return [on, toggle];
      }`,
    tests: [
      ['starts at initial and flips', `const h = mount((hk) => mod.useToggle(hk));
assert.equal(h.result[0], false);
h.result[1]();
assert.equal(h.rerender()[0], true);`],
      ['respects the initial value', `const h = mount((hk) => mod.useToggle(hk, true));
assert.equal(h.result[0], true);`],
      ['two toggles before a render cancel out', `const h = mount((hk) => mod.useToggle(hk));
h.result[1]();
h.result[1]();
assert.equal(h.rerender()[0], false);`],
      ['toggle is stable and keeps working', `const h = mount((hk) => mod.useToggle(hk));
const t = h.result[1];
t(); h.rerender();
assert.equal(h.result[1], t, 'toggle must keep its identity');
t();
assert.equal(h.rerender()[0], false, 'the original toggle still flips the current value');`],
    ],
    hints: ['`setOn((v) => !v)` reads the latest value, not the one from the render that created `toggle`.', 'Wrap the function in `hooks.useCallback(fn, [])`.'],
    why: 'An updater reads the current slot value, so a stable `toggle` created on the first render keeps flipping the right value forever. That stability is what lets callers pass `toggle` to memoized children without breaking their memoization.',
    skills: ['react-hooks', 'closures'],
  }),
  tested({
    slug: 'use-counter', title: 'useCounter with bounds',
    prompt: [
      'Export `useCounter(hooks, options = {})` with options `{ initial = 0, min = -Infinity, max = Infinity, step = 1 }`.',
      'Return `{ count, inc, dec, reset }`. Every value is clamped to `[min, max]`, including the initial one. `inc` and `dec` use updater functions so repeated calls before a render all count. `reset` returns to the clamped initial value.',
    ].join('\n'),
    fn: 'useCounter', params: 'hooks, options = {}',
    pre: RUNTIME,
    sol: code`
      export function useCounter(hooks, options = {}) {
        const { initial = 0, min = -Infinity, max = Infinity, step = 1 } = options;
        const clamp = (n) => Math.min(max, Math.max(min, n));
        const [count, setCount] = hooks.useState(() => clamp(initial));
        return {
          count,
          inc: () => setCount((c) => clamp(c + step)),
          dec: () => setCount((c) => clamp(c - step)),
          reset: () => setCount(clamp(initial)),
        };
      }`,
    tests: [
      ['increments with updaters', `const h = mount((hk) => mod.useCounter(hk));
h.result.inc(); h.result.inc();
assert.equal(h.rerender().count, 2);`],
      ['clamps to max and min', `const h = mount((hk) => mod.useCounter(hk, { initial: 4, max: 5, min: 3 }));
h.result.inc(); h.result.inc(); h.result.inc();
assert.equal(h.rerender().count, 5);
h.result.dec(); h.result.dec(); h.result.dec();
assert.equal(h.rerender().count, 3);`],
      ['uses step', `const h = mount((hk) => mod.useCounter(hk, { step: 10 }));
h.result.dec();
assert.equal(h.rerender().count, -10);`],
      ['clamps the initial value and resets', `const h = mount((hk) => mod.useCounter(hk, { initial: 50, max: 10 }));
assert.equal(h.result.count, 10);
h.result.dec();
h.rerender();
h.result.reset();
assert.equal(h.rerender().count, 10);`],
    ],
    hints: ['Write a `clamp` helper and run every new value through it.', 'Use a lazy initializer so the clamp runs once.'],
    why: 'Clamping inside the updater means the bound is applied to the latest value, even when several calls happen before a render. Putting the rules in a hook keeps every counter in the app consistent.',
    skills: ['react-hooks'],
  }),
  tested({
    slug: 'use-previous', title: 'usePrevious',
    prompt: 'Export `usePrevious(hooks, value)`: return the `value` passed on the previous render (`undefined` on the first render). Use a ref that an effect updates after each render.',
    fn: 'usePrevious', params: 'hooks, value',
    pre: RUNTIME,
    sol: code`
      export function usePrevious(hooks, value) {
        const ref = hooks.useRef(undefined);
        hooks.useEffect(() => {
          ref.current = value;
        });
        return ref.current;
      }`,
    tests: [
      ['lags one render behind', `let v = 1;
const h = mount((hk) => mod.usePrevious(hk, v));
assert.equal(h.result, undefined);
v = 2;
assert.equal(h.rerender(), 1);
v = 3;
assert.equal(h.rerender(), 2);`],
      ['same value twice reports the previous render', `let v = 'a';
const h = mount((hk) => mod.usePrevious(hk, v));
v = 'b'; h.rerender();
assert.equal(h.rerender(), 'b');`],
      ['works with objects by reference', `const first = { id: 1 };
let v = first;
const h = mount((hk) => mod.usePrevious(hk, v));
v = { id: 2 };
assert.equal(h.rerender(), first);`],
    ],
    hints: ['Return `ref.current` before the effect has a chance to change it.', 'The effect has no dependency list, so it runs after every render.'],
    why: 'The render reads the ref, then the effect overwrites it. That ordering is the whole trick. A ref is used instead of state because updating state would trigger yet another render.',
    skills: ['react-hooks'],
  }),
  parsonsEx({
    slug: 'parsons-debounced', title: 'useDebouncedValue',
    prompt: 'Arrange the lines into `useDebouncedValue(hooks, value, delay, timers)`, which returns `value` only after it has stopped changing for `delay` ms.',
    lines: [
      'function useDebouncedValue(hooks, value, delay, timers) {',
      '  const [debounced, setDebounced] = hooks.useState(value);',
      '  hooks.useEffect(() => {',
      '    const id = timers.setTimeout(() => setDebounced(value), delay);',
      '    return () => timers.clearTimeout(id);',
      '  }, [value, delay]);',
      '  return debounced;',
      '}',
    ],
    distractors: ['  }, []);'],
    hints: ['When should the timer restart?', 'The cleanup cancels the previous timer whenever the value changes again.'],
    explanation: 'Each new `value` re-runs the effect, and the cleanup cancels the previous timer first, so only a value that survives `delay` ms reaches `setDebounced`. With `[]` as dependencies, the effect would run once and later values would never be applied.',
    skills: ['react-hooks', 'closures'],
  }),
  tested({
    slug: 'use-list', title: 'useList with immutable updates',
    prompt: 'Export `useList(hooks, initial = [])` returning `{ items, add(item), removeAt(index), update(index, fn), clear() }`. Every operation uses an updater function and builds a new array, so several calls before a render all apply and `initial` is never mutated.',
    fn: 'useList', params: 'hooks, initial = []',
    pre: RUNTIME,
    sol: code`
      export function useList(hooks, initial = []) {
        const [items, setItems] = hooks.useState(initial);
        return {
          items,
          add: (item) => setItems((list) => [...list, item]),
          removeAt: (index) => setItems((list) => list.filter((_, i) => i !== index)),
          update: (index, fn) => setItems((list) => list.map((x, i) => (i === index ? fn(x) : x))),
          clear: () => setItems([]),
        };
      }`,
    tests: [
      ['adds twice before a render', `const h = mount((hk) => mod.useList(hk));
h.result.add('a'); h.result.add('b');
assert.deepStrictEqual(h.rerender().items, ['a', 'b']);`],
      ['never mutates the initial array', `const start = [1, 2];
const h = mount((hk) => mod.useList(hk, start));
h.result.add(3);
const items = h.rerender().items;
assert.deepStrictEqual(start, [1, 2], 'initial must not change');
assert.notEqual(items, start, 'a new array is required');`],
      ['removes and updates by index', `const h = mount((hk) => mod.useList(hk, ['x', 'y', 'z']));
h.result.removeAt(1);
h.result.update(1, (s) => s.toUpperCase());
assert.deepStrictEqual(h.rerender().items, ['x', 'Z']);`],
      ['clears', `const h = mount((hk) => mod.useList(hk, [1]));
h.result.clear();
assert.deepStrictEqual(h.rerender().items, []);`],
    ],
    hints: ['Spread, `filter`, and `map` all return new arrays.', 'Pass a function to `setItems` so each call sees the result of the previous one.'],
    why: 'New arrays keep the change visible to anything that compares by reference, such as memoized children. Updater functions make the operations compose: `removeAt` then `update` in the same event both apply to the latest list.',
    skills: ['react-hooks', 'immutability'],
  }),
  spotEx({
    slug: 'spot-stale-toggle', title: 'A toggle that only turns on',
    prompt: 'With this `useToggle`, the first click turns the panel on, but every later click leaves it on. Click the buggy line.',
    code: code`
      function useToggle(hooks, initial = false) {
        const [on, setOn] = hooks.useState(initial);
        const toggle = hooks.useCallback(() => setOn(!on), []);
        return [on, toggle];
      }`,
    bugLines: [3],
    hints: ['Which render\'s `on` does the cached function see?'],
    explanation: 'The callback is created once, on the first render, so it captures `on = false` forever and always sets `true`. Line 3 should use an updater, `setOn((v) => !v)`, which reads the latest value. Adding `on` to the dependency list would also work but gives up the stable identity.',
    skills: ['debugging', 'closures'],
  }),
  tested({
    slug: 'use-persistent-state', title: 'usePersistentState',
    prompt: [
      'Export `usePersistentState(hooks, key, initial, storage)` returning `[value, setValue]`. `storage` has `getItem(key)` (returns a string or `null`) and `setItem(key, string)`.',
      '- Read storage only on the first render (lazy initial state). Parse it as JSON. Use `initial` when nothing is stored or the JSON is invalid.',
      '- After a render where `key` or `value` changed, write `JSON.stringify(value)` to storage (an effect with `[key, value]`).',
    ].join('\n'),
    fn: 'usePersistentState', params: 'hooks, key, initial, storage',
    pre: RUNTIME + `
const makeStorage = (init = {}) => {
  const m = new Map(Object.entries(init));
  const s = { reads: 0, writes: [], getItem: (k) => { s.reads++; return m.has(k) ? m.get(k) : null; }, setItem: (k, v) => { s.writes.push([k, v]); m.set(k, String(v)); } };
  return s;
};`,
    sol: code`
      export function usePersistentState(hooks, key, initial, storage) {
        const [value, setValue] = hooks.useState(() => {
          const raw = storage.getItem(key);
          if (raw === null) return initial;
          try {
            return JSON.parse(raw);
          } catch {
            return initial;
          }
        });
        hooks.useEffect(() => {
          storage.setItem(key, JSON.stringify(value));
        }, [key, value]);
        return [value, setValue];
      }`,
    tests: [
      ['reads a stored value', `const s = makeStorage({ theme: '"dark"' });
const h = mount((hk) => mod.usePersistentState(hk, 'theme', 'light', s));
assert.equal(h.result[0], 'dark');`],
      ['falls back to initial and saves it', `const s = makeStorage();
const h = mount((hk) => mod.usePersistentState(hk, 'size', 12, s));
assert.equal(h.result[0], 12);
assert.deepStrictEqual(s.writes, [['size', '12']]);`],
      ['invalid JSON falls back', `const s = makeStorage({ prefs: '{oops' });
const h = mount((hk) => mod.usePersistentState(hk, 'prefs', { a: 1 }, s));
assert.deepStrictEqual(h.result[0], { a: 1 });`],
      ['writes on change only, reads once', `const s = makeStorage({ n: '1' });
const h = mount((hk) => mod.usePersistentState(hk, 'n', 0, s));
h.rerender(); h.rerender();
h.result[1](5);
h.rerender();
assert.equal(s.reads, 1, 'storage should be read once');
assert.deepStrictEqual(s.writes, [['n', '1'], ['n', '5']]);`],
    ],
    hints: ['Pass a function to `useState` so the storage read happens once.', 'Wrap `JSON.parse` in `try/catch`.'],
    why: 'Lazy initial state keeps a synchronous storage read out of every render. Writing in an effect with `[key, value]` means the write happens after the render, only when something changed, and corrupt data can never crash the component.',
    skills: ['react-hooks', 'error-handling'],
  }),
  tested({
    slug: 'use-debounced-value', title: 'useDebouncedValue',
    prompt: 'Export `useDebouncedValue(hooks, value, delay, timers)`. It returns the first `value` immediately. When `value` changes, it only adopts the new value after `delay` ms without another change. Use `timers.setTimeout` and `timers.clearTimeout`, and clear the pending timer on cleanup (including unmount).',
    fn: 'useDebouncedValue', params: 'hooks, value, delay, timers',
    pre: RUNTIME,
    sol: code`
      export function useDebouncedValue(hooks, value, delay, timers) {
        const [debounced, setDebounced] = hooks.useState(value);
        hooks.useEffect(() => {
          const id = timers.setTimeout(() => setDebounced(value), delay);
          return () => timers.clearTimeout(id);
        }, [value, delay]);
        return debounced;
      }`,
    tests: [
      ['only the settled value is adopted', `const t = fakeTimers();
let v = 'a';
const h = mount((hk) => mod.useDebouncedValue(hk, v, 300, t));
assert.equal(h.result, 'a');
v = 'ab'; h.rerender();
t.advance(100);
v = 'abc'; h.rerender();
t.advance(299);
assert.equal(h.rerender(), 'a', 'not settled yet');
t.advance(1);
assert.equal(h.rerender(), 'abc');`],
      ['only one timer is pending at a time', `const t = fakeTimers();
let v = 1;
const h = mount((hk) => mod.useDebouncedValue(hk, v, 50, t));
v = 2; h.rerender();
v = 3; h.rerender();
assert.equal(t.pending(), 1);`],
      ['unmount clears the timer', `const t = fakeTimers();
let v = 'x';
const h = mount((hk) => mod.useDebouncedValue(hk, v, 50, t));
v = 'y'; h.rerender();
h.unmount();
assert.equal(t.pending(), 0);`],
    ],
    hints: ['Start a timer in an effect that depends on `[value, delay]`.', 'Return a cleanup that clears that timer.'],
    why: 'Every change re-runs the effect, and the cleanup cancels the timer from the previous value, so only a value that survives the full delay is applied. The same cleanup runs on unmount, so no timer fires into a component that is gone.',
    skills: ['react-hooks', 'async-control-flow'],
    reviewOf: `${C}/custom-hooks/use-async`,
  }),
  tested({
    slug: 'use-interval', title: 'useInterval with the latest callback',
    prompt: [
      'Export `useInterval(hooks, callback, delay, timers)`.',
      '- Start `timers.setInterval` with `delay` and clear it with `timers.clearInterval` on cleanup.',
      '- Each tick calls the **latest** `callback` (keep it in a ref updated by an effect) without restarting the interval when only the callback changes.',
      '- `delay === null` means paused: no interval. Changing `delay` restarts it.',
    ].join('\n'),
    fn: 'useInterval', params: 'hooks, callback, delay, timers',
    pre: RUNTIME + `
const counted = () => { const t = fakeTimers(); const c = { ...t, started: 0 }; c.setInterval = (f, ms) => { c.started++; return t.setInterval(f, ms); }; return c; };`,
    sol: code`
      export function useInterval(hooks, callback, delay, timers) {
        const saved = hooks.useRef(callback);
        hooks.useEffect(() => {
          saved.current = callback;
        });
        hooks.useEffect(() => {
          if (delay === null) return undefined;
          const id = timers.setInterval(() => saved.current(), delay);
          return () => timers.clearInterval(id);
        }, [delay]);
      }`,
    tests: [
      ['ticks call the callback', `const t = counted();
let ticks = 0;
mount((hk) => mod.useInterval(hk, () => { ticks++; }, 100, t));
t.advance(350);
assert.equal(ticks, 3);`],
      ['a new callback is used without restarting', `const t = counted();
const seen = [];
let label = 'a';
const h = mount((hk) => mod.useInterval(hk, () => seen.push(label), 100, t));
t.advance(100);
label = 'b';
h.rerender();
t.advance(100);
assert.deepStrictEqual(seen, ['a', 'b']);
assert.equal(t.started, 1, 'changing only the callback must not restart the interval');`],
      ['null delay pauses', `const t = counted();
let delay = 100;
let ticks = 0;
const h = mount((hk) => mod.useInterval(hk, () => { ticks++; }, delay, t));
delay = null; h.rerender();
t.advance(500);
assert.equal(ticks, 0);
assert.equal(t.pending(), 0);`],
      ['changing delay restarts; unmount clears', `const t = counted();
let delay = 100;
const h = mount((hk) => mod.useInterval(hk, () => {}, delay, t));
delay = 50; h.rerender();
assert.equal(t.started, 2);
assert.equal(t.pending(), 1);
h.unmount();
assert.equal(t.pending(), 0);`],
    ],
    hints: ['Use two effects: one with no deps that copies `callback` into the ref, one with `[delay]` that owns the interval.', 'The interval calls `saved.current()`, not `callback` directly.'],
    why: 'If the interval called `callback` directly, it would keep calling the first render\'s function, or it would have to restart on every render. Reading the latest callback from a ref separates "what to do" (changes often) from "when to do it" (changes rarely).',
    skills: ['react-hooks', 'closures'],
  }),
  matchEx({
    slug: 'match-hook-jobs', title: 'Which built-in hook?',
    prompt: 'Match each need inside a custom hook with the built-in hook that fits it.',
    pairs: [
      ['A value that should cause a re-render when it changes', 'useState'],
      ['A mutable box that survives renders without re-rendering', 'useRef'],
      ['Start a timer after render and cancel it later', 'useEffect'],
      ['Return the same function object across renders', 'useCallback'],
      ['Cache an expensive derived value until inputs change', 'useMemo'],
      ['Several related transitions driven by actions', 'useReducer'],
    ],
    hints: ['Only one of them is for side effects.'],
    explanation: 'State re-renders, refs do not. Effects run after render and can clean up. `useCallback` and `useMemo` cache by dependencies, one for functions and one for values. `useReducer` centralizes transitions when several actions change related state.',
  }),
  tested({
    slug: 'use-async', title: 'Challenge: useAsync that ignores stale results', difficulty: 3,
    prompt: [
      'Export `useAsync(hooks, asyncFn, deps)` returning `{ status, data, error }`.',
      '- The first render returns `{ status: "pending", data: null, error: null }`.',
      '- An effect with `deps` sets the state to pending and calls `asyncFn()`. On success it sets `{ status: "success", data, error: null }`; on failure `{ status: "error", data: null, error: err.message }`.',
      '- If `deps` change (or the component unmounts) before the promise settles, its result must be ignored. Use a cleanup flag.',
      '- Same deps must not call `asyncFn` again.',
    ].join('\n'),
    fn: 'useAsync', params: 'hooks, asyncFn, deps',
    pre: RUNTIME,
    sol: code`
      export function useAsync(hooks, asyncFn, deps) {
        const [state, setState] = hooks.useState({ status: 'pending', data: null, error: null });
        hooks.useEffect(() => {
          let cancelled = false;
          setState({ status: 'pending', data: null, error: null });
          asyncFn().then(
            (data) => { if (!cancelled) setState({ status: 'success', data, error: null }); },
            (err) => { if (!cancelled) setState({ status: 'error', data: null, error: err.message }); },
          );
          return () => { cancelled = true; };
        }, deps);
        return state;
      }`,
    tests: [
      ['resolves to success', `const d = deferred();
const h = mount((hk) => mod.useAsync(hk, () => d.promise, ['a']));
assert.deepStrictEqual(h.result, { status: 'pending', data: null, error: null });
d.resolve(42); await tick();
assert.deepStrictEqual(h.rerender(), { status: 'success', data: 42, error: null });`],
      ['rejects to error', `const d = deferred();
const h = mount((hk) => mod.useAsync(hk, () => d.promise, []));
d.reject(new Error('boom')); await tick();
assert.deepStrictEqual(h.rerender(), { status: 'error', data: null, error: 'boom' });`],
      ['a stale response is ignored', `const calls = {};
let key = 'a';
const h = mount((hk) => mod.useAsync(hk, () => (calls[key] = deferred()).promise, [key]));
key = 'b'; h.rerender();
calls.b.resolve('B'); await tick();
assert.equal(h.rerender().data, 'B');
calls.a.resolve('A'); await tick();
assert.equal(h.rerender().data, 'B', 'the late response for "a" must be ignored');`],
      ['deps change resets to pending; same deps do not refetch', `let n = 0;
let key = 1;
const h = mount((hk) => mod.useAsync(hk, () => { n++; return Promise.resolve(key * 10); }, [key]));
await tick();
assert.equal(h.rerender().data, 10);
h.rerender();
assert.equal(n, 1, 'same deps must not call asyncFn again');
key = 2; h.rerender();
assert.equal(h.rerender().status, 'pending');
await tick();
assert.equal(h.rerender().data, 20);`],
    ],
    hints: ['Declare `let cancelled = false` inside the effect and set it to `true` in the cleanup.', 'Check the flag in both the success and the failure handler.', 'Pass `deps` straight through as the effect\'s dependency list.'],
    why: 'Each effect run gets its own `cancelled` flag, and the cleanup of the previous run flips it before the next run starts. A slow response for old dependencies then finds its flag set and quietly does nothing, which prevents the classic "results for the wrong query" race.',
    skills: ['react-hooks', 'async-control-flow'],
  }),
]);

export default module_('hook-runtime', 'Custom Hooks and the Rules of Hooks', [slots, custom]);
