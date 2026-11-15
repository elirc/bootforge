import { lesson, module_, quiz, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, writtenEx, code } from '../_lib.mjs';
import { drill, tested, ref } from './_kit.mjs';

const M = 'react-browser';

// Test-side DOM simulation: el(tag, { id, classes, listeners }, ...children) builds nodes with parent links.
const DOM = `
const el = (tag, attrs = {}, ...children) => {
  const node = { tag, id: attrs.id ?? null, classes: attrs.classes ?? [], listeners: attrs.listeners ?? [], children, parent: null };
  for (const c of children) c.parent = node;
  return node;
};
const label = (n) => (n.id ? n.tag + '#' + n.id : n.tag);
`;

// ---------------------------------------------------------------- Lesson 1

const reactCore = lesson('react-core', 'React Under the Hood', `
## What React interviews actually probe

React questions split into two kinds. **Usage** questions ("when do you use \`useMemo\`?") and **mechanism** questions ("what does a key do?", "why can't hooks be called conditionally?", "what is reconciliation?"). Mechanism questions separate candidates, and the best way to answer them is to know how a tiny version would work. This lesson builds those tiny versions in plain JavaScript: element trees rendered to strings, a keyed diff, shallow comparison, and a hook runtime. They are simulations that model React's rules, not React itself.

### Rendering and reconciliation

A component returns a tree of plain objects (elements). On each render, React compares the new tree with the previous one and applies the smallest set of DOM changes. Two shortcuts keep this fast:

1. Different element types (\`div\` vs \`span\`) mean "replace the whole subtree".
2. In lists, **keys** identify children across renders, so React can move, keep, or remove the right ones.

### Worked example: why hooks rely on call order

\`\`\`js
function Profile({ showBio }) {
  const [name, setName] = useState('Ada');   // hook slot 0
  if (showBio) {
    const [bio] = useState('');              // slot 1, sometimes
  }
  const [age] = useState(36);                // slot 1 or 2!
}
\`\`\`

- React stores hook state in an array per component instance and hands out slots by **call order**. It never sees variable names.
- On a render where \`showBio\` is true, \`age\` lives in slot 2. If \`showBio\` flips to false, \`age\` reads slot 1, which holds the bio string.
- That is why the rule is "call hooks at the top level, in the same order every render". React detects a changed hook count and throws.

### State updates are snapshots

\`setCount(count + 1)\` uses the \`count\` from *this render*. Calling it twice in one handler still adds 1. Use the updater form, \`setCount((c) => c + 1)\`, when the next value depends on the previous one.

### Common mistakes

- Using array indexes as keys for lists that can be reordered or filtered: state sticks to the wrong rows.
- Mutating state (\`items.push(x); setItems(items)\`): the reference did not change, so React skips the update.
- Missing effect dependencies, which leaves stale values in closures.
- Wrapping everything in \`useMemo\` and \`memo\`. Comparison has a cost, and it only pays off when renders are actually expensive.
`, [
  flashcard({
    slug: 'card-keys', title: 'What keys do',
    front: 'What does the `key` prop do in a list?',
    back: 'It gives each child a stable identity across renders, so React can match old and new children, keeping state and DOM nodes with the right item when the list is reordered, filtered, or inserted into.',
    explanation: 'Index keys break when order changes: the third row\'s state stays with "position 3", not with the item that moved.',
  }),
  flashcard({
    slug: 'card-hook-order', title: 'Rules of hooks',
    front: 'Why must hooks be called in the same order on every render?',
    back: 'React stores each component\'s hook state in a list and matches calls to entries **by position**. A conditional hook shifts every later hook to the wrong entry.',
    explanation: 'This is why hooks cannot go inside `if`, loops, or early returns, and why linters enforce the rule.',
  }),
  quiz({
    slug: 'quiz-double-set', title: 'Two updates in one click',
    prompt: '```jsx\nconst [count, setCount] = useState(0);\nfunction onClick() {\n  setCount(count + 1);\n  setCount(count + 1);\n}\n```\n\nAfter one click, what is `count` on the next render?',
    options: ['1', '2', '0', 'It throws an error'],
    answer: '1',
    hints: ['What is the value of `count` inside this render\'s handler?'],
    explanation: 'Both calls read `count` from the same render, where it is 0, so both schedule "set to 1". React batches them and the next render shows 1. `setCount((c) => c + 1)` twice would give 2, because each updater receives the latest pending value.',
    skills: ['react-rendering'],
  }),
  matchEx({
    slug: 'match-hooks', title: 'Which hook?',
    pairs: [
      ['`useState`', 'A value that should trigger a re-render when it changes'],
      ['`useRef`', 'A mutable box that persists without causing re-renders'],
      ['`useEffect`', 'Synchronize with something outside React after rendering'],
      ['`useMemo`', 'Cache an expensive computed value between renders'],
      ['`useCallback`', 'Keep the same function reference between renders'],
      ['`useContext`', 'Read a value provided higher up the tree'],
    ],
    hints: ['Ask: does changing it need a re-render?'],
    explanation: 'The common confusion is `useState` vs `useRef`: both persist across renders, but only state changes re-render. `useMemo` and `useCallback` are the same idea for values and functions respectively.',
  }),
  drill({
    slug: 'shallow-equal', title: 'shallowEqual, as memo uses it',
    prompt: 'Export `shallowEqual(a, b)`. Return `true` if `a` and `b` are the same value by `Object.is`, or if both are non-null objects with the same own keys whose values are equal by `Object.is`. Otherwise return `false`. Nested objects are compared by reference only.',
    fn: 'shallowEqual', params: 'a, b',
    sol: code`
      export function shallowEqual(a, b) {
        if (Object.is(a, b)) return true;
        if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
        const ka = Object.keys(a);
        const kb = Object.keys(b);
        if (ka.length !== kb.length) return false;
        return ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && Object.is(a[k], b[k]));
      }`,
    cases: [
      [[{ id: 1, label: 'Save' }, { id: 1, label: 'Save' }], true],
      [[{ id: 1, style: { color: 'red' } }, { id: 1, style: { color: 'red' } }], false],
      [[{ a: 1 }, { a: 1, b: 2 }], false],
      [[{ a: 1, b: 2 }, { a: 1, c: 2 }], false],
      [[null, {}], false],
      [['x', 'x'], true],
      [[[1, 2], [1, 2]], true],
    ],
    hints: ['Handle identical values and non-objects first.', 'Compare key counts, then each value with `Object.is`.'],
    why: 'This is exactly the default comparison `React.memo` applies to props. The second case shows the classic trap: an inline object such as `style={{ color: "red" }}` is a new reference every render, so a memoized child re-renders anyway. That is the reason `useMemo` and `useCallback` exist.',
    skills: ['react-rendering'],
  }),
  stepsEx({
    slug: 'worked-index-keys', title: 'How index keys go wrong',
    prompt: 'A todo list renders `items.map((t, i) => <Row key={i} todo={t} />)`. Each `Row` has its own `useState` for a "checked" box. Follow what happens when you delete the first todo.',
    steps: [
      { text: 'Before: items are `[Milk, Eggs, Bread]` with keys `0, 1, 2`. The user checks the box on **Eggs** (key 1), so Row key 1 holds `checked: true`.',
        question: 'The user deletes Milk. The new items are `[Eggs, Bread]`. Which keys does React see now?',
        options: ['0 and 1', '1 and 2', '0, 1 and 2'], answer: 0 },
      { text: 'With index keys, the new rows are key 0 (Eggs) and key 1 (Bread). React matches by key: old row 0 is reused for Eggs, old row 1 for Bread, and old row 2 is removed.',
        question: 'Which item now shows a checked box?',
        options: ['Eggs', 'Bread', 'Nothing'], answer: 1 },
      { text: 'Row key 1 kept its state (`checked: true`), but it now renders **Bread**. The check mark jumped to the wrong item, a real and confusing bug.',
        question: 'What key fixes it?',
        options: ['key={Math.random()}, so every key is unique', 'key={t.id}, a stable id from the data', 'No key at all'], answer: 1 },
      { text: 'With `key={t.id}`, Eggs keeps its own row and state wherever it moves. Random keys would be worse than indexes: every render would destroy and recreate every row. Index keys are only acceptable for static lists that never reorder.' },
    ],
    hints: ['React matches children by key, not by content.'],
    explanation: 'Keys tell React which child is which. When keys follow positions instead of items, component state follows positions too, which is how a check mark ends up on the wrong row.',
    skills: ['react-rendering'],
  }),
  tested({
    slug: 'keyed-diff', title: 'Diff a keyed list the way React does',
    prompt: [
      'Export `keyedDiff(oldKeys, newKeys)` returning `{ removed, added, moved }` (arrays of keys):',
      '- `removed`: keys only in `oldKeys`, in old order.',
      '- `added`: keys only in `newKeys`, in new order.',
      '- `moved`: use React\'s "last placed index" rule. Walk `newKeys` in order, tracking `lastPlaced = 0`. For a key that existed before at old index `i`: if `i < lastPlaced`, it is moved; otherwise set `lastPlaced = i`. Return moved keys in new order.',
    ].join('\n'),
    fn: 'keyedDiff', params: 'oldKeys, newKeys',
    sol: code`
      export function keyedDiff(oldKeys, newKeys) {
        const oldIndex = new Map(oldKeys.map((k, i) => [k, i]));
        const newSet = new Set(newKeys);
        const removed = oldKeys.filter((k) => !newSet.has(k));
        const added = [];
        const moved = [];
        let lastPlaced = 0;
        for (const k of newKeys) {
          if (!oldIndex.has(k)) { added.push(k); continue; }
          const i = oldIndex.get(k);
          if (i < lastPlaced) moved.push(k);
          else lastPlaced = i;
        }
        return { removed, added, moved };
      }`,
    tests: [
      ['insert and remove', `assert.deepStrictEqual(mod.keyedDiff(['a', 'b', 'c'], ['a', 'c', 'd']), { removed: ['b'], added: ['d'], moved: [] });`],
      ['moving the last item to the front moves the others', `assert.deepStrictEqual(mod.keyedDiff(['a', 'b', 'c', 'd'], ['d', 'a', 'b', 'c']), { removed: [], added: [], moved: ['a', 'b', 'c'] });`],
      ['moving the first item to the end moves only it', `assert.deepStrictEqual(mod.keyedDiff(['a', 'b', 'c', 'd'], ['b', 'c', 'd', 'a']), { removed: [], added: [], moved: ['a'] });`],
      ['mixed changes', `assert.deepStrictEqual(mod.keyedDiff(['a', 'b', 'c', 'd'], ['d', 'a', 'c', 'e']), { removed: ['b'], added: ['e'], moved: ['a', 'c'] });`],
    ],
    hints: ['Build a Map from old key to old index.', 'Only keys that existed before can be moved.'],
    why: 'React\'s list reconciliation keeps nodes whose old positions are still increasing and moves the rest. That is why moving the last item to the front costs three moves while moving the first item to the end costs one, a detail that surprises even experienced React developers. Stable keys are what make this matching possible at all.',
    skills: ['react-rendering'],
  }),
  tested({
    slug: 'render-to-string', title: 'Render an element tree to HTML',
    prompt: [
      'Elements are `{ type, props }` objects. Export `renderToString(node)`:',
      '- Strings and numbers render as escaped text (`&`, `<`, `>`, `"`, `\'` become `&amp;`, `&lt;`, `&gt;`, `&quot;`, `&#39;`). `null`, `undefined`, `true`, and `false` render nothing. Arrays render each item.',
      '- If `type` is a function, render the result of `type(props)`.',
      '- Otherwise render `<type attrs>children</type>`. `props.children` holds the children. `className` becomes `class`. An attribute set to `true` renders as just its name; `false`, `null`, and `undefined` are omitted; other values are escaped inside double quotes. Skip props whose names start with `on` followed by an uppercase letter (event handlers).',
      '- `br`, `img`, `input`, and `hr` are void: render `<br>` with attributes and no closing tag or children.',
    ].join('\n'),
    fn: 'renderToString', params: 'node',
    pre: `const h = (type, props, ...children) => ({ type, props: { ...(props ?? {}), children } });`,
    sol: code`
      const VOID = new Set(['br', 'img', 'input', 'hr']);
      const escape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

      export function renderToString(node) {
        if (node === null || node === undefined || typeof node === 'boolean') return '';
        if (typeof node === 'string' || typeof node === 'number') return escape(node);
        if (Array.isArray(node)) return node.map(renderToString).join('');
        const { type, props = {} } = node;
        if (typeof type === 'function') return renderToString(type(props));
        let attrs = '';
        for (const [name, value] of Object.entries(props)) {
          if (name === 'children' || /^on[A-Z]/.test(name)) continue;
          if (value === false || value === null || value === undefined) continue;
          const attr = name === 'className' ? 'class' : name;
          attrs += value === true ? ' ' + attr : ' ' + attr + '="' + escape(value) + '"';
        }
        if (VOID.has(type)) return '<' + type + attrs + '>';
        return '<' + type + attrs + '>' + renderToString(props.children) + '</' + type + '>';
      }`,
    tests: [
      ['nested elements and text', `assert.equal(mod.renderToString(h('ul', { className: 'list' }, h('li', null, 'One'), h('li', null, 2))), '<ul class="list"><li>One</li><li>2</li></ul>');`],
      ['escapes text and attributes', `assert.equal(mod.renderToString(h('p', { title: 'a "quote"' }, '<script>alert(1)</script> & co')), '<p title="a &quot;quote&quot;">&lt;script&gt;alert(1)&lt;/script&gt; &amp; co</p>');`],
      ['booleans, null and handlers', `assert.equal(mod.renderToString(h('input', { disabled: true, readOnly: false, value: null, onChange: () => {} })), '<input disabled>'); assert.equal(mod.renderToString(h('div', null, false, null, 'x', true, undefined)), '<div>x</div>');`],
      ['function components and nested arrays', `const Item = ({ label }) => h('li', null, label); const List = ({ items }) => h('ul', null, items.map((t) => h(Item, { label: t }))); assert.equal(mod.renderToString(h(List, { items: ['a', 'b'] })), '<ul><li>a</li><li>b</li></ul>');`],
      ['void elements', `assert.equal(mod.renderToString(h('p', null, 'a', h('br', null), 'b', h('img', { src: 'x.png', alt: "it's" }))), '<p>a<br>b<img src="x.png" alt="it&#39;s"></p>');`],
    ],
    hints: ['Handle the leaf cases first: nothing, text, arrays.', 'Function components are just a recursive call on `type(props)`.', 'Escape `&` before the other characters.'],
    why: 'This is server-side rendering in miniature. Escaping every text node and attribute by default is why React apps are resistant to XSS unless someone reaches for `dangerouslySetInnerHTML`. Treating booleans and `null` as "render nothing" is what makes `{isOpen && <Menu />}` work.',
    skills: ['react-rendering', 'recursion'],
  }),
  spotEx({
    slug: 'spot-mutated-state', title: 'The list that will not update',
    prompt: 'Clicking "Add" logs the new item, but the list on screen never changes. Click the line that causes it.',
    code: code`
      function Todos() {
        const [items, setItems] = useState([]);
        function add(text) {
          const next = items;
          next.push({ id: crypto.randomUUID(), text });
          console.log('added', text);
          setItems(next);
        }
        return <List items={items} onAdd={add} />;
      }`,
    bugLines: [4],
    hints: ['Does `next` point to a new array?'],
    explanation: '`next` is the same array as `items`, so `push` mutates the current state and `setItems` receives an unchanged reference. React compares with `Object.is`, sees no change, and skips the render. Create a new array instead: `const next = [...items, { id, text }]`.',
    skills: ['debugging', 'immutability'],
  }),
  tested({
    slug: 'hook-runtime', title: 'Challenge: a tiny hook runtime', difficulty: 3,
    prompt: [
      'Export `createRuntime(component)`. The component is called as `component(props, hooks)` and returns any value. Return `{ render(props), isDirty() }`. Hook state is stored by **call order**:',
      '- `hooks.useState(initial)` returns `[value, setState]`. `initial` may be a function, called only on the first render. `setState(next)` accepts a value or an updater `(prev) => next`; if the new value differs by `Object.is`, store it and mark the runtime dirty.',
      '- `hooks.useRef(initial)` returns the same `{ current }` object on every render.',
      '- `hooks.useMemo(compute, deps)` calls `compute()` on the first render or when any dep differs by `Object.is` (or the deps length changes); otherwise it returns the cached value.',
      '- `render(props)` clears the dirty flag and returns the component\'s result. If a render calls a different number of hooks than the first render, throw `Error("Rendered a different number of hooks")`.',
    ].join('\n'),
    fn: 'createRuntime', params: 'component',
    sol: code`
      export function createRuntime(component) {
        const slots = [];
        let index = 0;
        let dirty = false;
        let expected = null;
        const hooks = {
          useState(initial) {
            const i = index++;
            if (!(i in slots)) slots[i] = { value: typeof initial === 'function' ? initial() : initial };
            const slot = slots[i];
            const setState = (next) => {
              const value = typeof next === 'function' ? next(slot.value) : next;
              if (!Object.is(value, slot.value)) {
                slot.value = value;
                dirty = true;
              }
            };
            return [slot.value, setState];
          },
          useRef(initial) {
            const i = index++;
            if (!(i in slots)) slots[i] = { current: initial };
            return slots[i];
          },
          useMemo(compute, deps) {
            const i = index++;
            const prev = slots[i];
            const changed = !prev || prev.deps.length !== deps.length || deps.some((d, k) => !Object.is(d, prev.deps[k]));
            if (changed) slots[i] = { value: compute(), deps };
            return slots[i].value;
          },
        };
        return {
          render(props) {
            index = 0;
            dirty = false;
            const out = component(props, hooks);
            if (expected === null) expected = index;
            else if (index !== expected) throw new Error('Rendered a different number of hooks');
            return out;
          },
          isDirty: () => dirty,
        };
      }`,
    tests: [
      ['state persists by call order', `const rt = mod.createRuntime((p, { useState }) => { const [a, setA] = useState(1); const [b, setB] = useState('x'); return { a, b, setA, setB }; }); let out = rt.render(); out.setA(2); out.setB('y'); out = rt.render(); assert.equal(out.a, 2); assert.equal(out.b, 'y');`],
      ['lazy initial state and updaters', `let inits = 0; const rt = mod.createRuntime((p, { useState }) => { const [n, set] = useState(() => { inits++; return 10; }); return { n, set }; }); let out = rt.render(); out.set((c) => c + 1); out.set((c) => c + 1); out = rt.render(); assert.equal(out.n, 12); assert.equal(inits, 1);`],
      ['dirty only when the value changes', `const rt = mod.createRuntime((p, { useState }) => useState(5)); const [, set] = rt.render(); set(5); assert.equal(rt.isDirty(), false); set(6); assert.equal(rt.isDirty(), true); rt.render(); assert.equal(rt.isDirty(), false);`],
      ['refs are stable and memo respects deps', `let computes = 0; const rt = mod.createRuntime(({ n, label }, { useRef, useMemo }) => { const ref = useRef(0); ref.current++; const sq = useMemo(() => { computes++; return n * n; }, [n]); return { ref, sq, label }; }); const a = rt.render({ n: 3, label: 'a' }); const b = rt.render({ n: 3, label: 'b' }); assert.strictEqual(a.ref, b.ref); assert.equal(b.ref.current, 2); assert.equal(computes, 1); const c = rt.render({ n: 4, label: 'c' }); assert.equal(c.sq, 16); assert.equal(computes, 2);`],
      ['conditional hooks are detected', `const rt = mod.createRuntime(({ show }, { useState }) => { useState(1); if (show) useState(2); return null; }); rt.render({ show: true }); assert.throws(() => rt.render({ show: false }), { message: 'Rendered a different number of hooks' });`],
    ],
    hints: ['Keep a `slots` array and an `index` that resets to 0 at the start of each render.', 'Each hook takes the next slot: `const i = index++`.', 'Record the hook count after the first render and compare on later renders.'],
    why: 'The runtime shows why the rules of hooks exist: state lives in numbered slots, and the only thing linking a call to its slot is the order of calls. Comparing values with `Object.is` before marking dirty is React\'s bail-out rule, and the stale-snapshot behavior from the quiz falls out naturally because each render reads `slot.value` once.',
    skills: ['closures', 'react-rendering'],
  }),
  tested({
    slug: 'deps-changed', title: 'Should the effect run again?',
    prompt: 'Export `depsChanged(prevDeps, nextDeps)`, the check React makes before re-running an effect. Return `true` when `nextDeps` is `undefined` (no dependency array: run after every render), when `prevDeps` is `undefined` (first render), when the lengths differ, or when any position differs by `Object.is`. Otherwise return `false`.',
    fn: 'depsChanged', params: 'prevDeps, nextDeps',
    sol: code`
      export function depsChanged(prevDeps, nextDeps) {
        if (nextDeps === undefined || prevDeps === undefined) return true;
        if (prevDeps.length !== nextDeps.length) return true;
        return nextDeps.some((d, i) => !Object.is(d, prevDeps[i]));
      }`,
    tests: [
      ['first render and missing deps always run', `assert.equal(mod.depsChanged(undefined, [1]), true); assert.equal(mod.depsChanged([1], undefined), true);`],
      ['empty deps run only once', `assert.equal(mod.depsChanged([], []), false);`],
      ['compares with Object.is', `assert.equal(mod.depsChanged([1, 'a'], [1, 'a']), false); assert.equal(mod.depsChanged([NaN], [NaN]), false); assert.equal(mod.depsChanged([0], [-0]), true); assert.equal(mod.depsChanged([1, 'a'], [1, 'b']), true);`],
      ['new object references count as changes', `const o = { id: 1 }; assert.equal(mod.depsChanged([o], [o]), false); assert.equal(mod.depsChanged([{ id: 1 }], [{ id: 1 }]), true); assert.equal(mod.depsChanged([1], [1, 2]), true);`],
    ],
    hints: ['Handle the two `undefined` cases first.', 'Then compare position by position with `Object.is`.'],
    why: 'This is the same comparison as the `useMemo` hook in the challenge, applied to effects. The object case explains a common bug: an effect that depends on an object created during render runs after every render, because a new reference always counts as a change.',
    skills: ['react-rendering'],
    reviewOf: ref(M, 'react-core', 'hook-runtime'),
  }),
  writtenEx({
    slug: 'explain-reconciliation', title: 'Explain the virtual DOM and reconciliation', difficulty: 2,
    prompt: 'An interviewer asks: "What is the virtual DOM, what does React do when state changes, and where do keys fit in?" Write your spoken answer.',
    starter: 'Virtual DOM:\n\nWhen state changes:\n\nKeys:\n\nPerformance notes:\n',
    solution: 'The "virtual DOM" is the tree of plain JavaScript objects that components return, describing what the UI should look like. It is cheap to create compared with real DOM nodes.\n\nWhen state changes, React re-runs the component (and by default its children) to produce a new element tree, then reconciles: it compares the new tree with the previous one and computes the minimal DOM operations, then commits them in one batch. Two heuristics make this fast: if the element type changes (div to span, or ComponentA to ComponentB), React throws away that subtree and builds a new one; and within lists, keys say which child is which.\n\nKeys must be stable and unique among siblings, usually an id from the data. With stable keys React can move, keep, or remove the right children and their state. Index keys break when the list is reordered or filtered, because state follows the position.\n\nPerformance: re-rendering is not the same as touching the DOM; most re-renders produce no DOM changes. When renders are expensive, React.memo with stable props (useMemo/useCallback) can skip subtrees, and long lists can be virtualized.',
    rubric: [
      { id: 'virtual-dom', label: 'Describes the virtual DOM as plain objects (elements) returned by components, not real DOM nodes.' },
      { id: 'reconcile', label: 'Explains that a state change re-renders to a new tree, which React diffs against the old one before committing minimal DOM updates.' },
      { id: 'heuristics', label: 'Mentions at least one diffing heuristic: type changes replace the subtree, or keys match list children.' },
      { id: 'keys', label: 'Explains why keys must be stable (state follows keys; index keys break on reorder).' },
      { id: 'perf', label: 'Distinguishes re-rendering from DOM updates, or names a real optimization such as memo or virtualization.' },
    ],
    hints: ['Describe objects, diff, commit, then keys.'],
    explanation: 'Strong answers avoid the myth that the virtual DOM is "faster than the DOM". Its value is a simple programming model plus a diff that keeps DOM work small, with keys as the developer\'s contribution to that diff.',
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const browser = lesson('browser', 'The Browser: DOM, Events & Rendering', `
## Questions about the platform under every framework

Browser questions check whether you understand what your framework is doing for you. The favorites: **event propagation and delegation**, **the critical rendering path**, **storage options**, and **making long lists fast**. This lesson's code uses a small simulated DOM in plain JavaScript (nodes with \`tag\`, \`id\`, \`classes\`, \`children\`, \`parent\`, and \`listeners\`), not a real browser, so the rules are visible.

### Event propagation

When you click a button inside a \`li\` inside a \`ul\`, the event travels in three phases:

1. **Capture**: from the root down to the target's parent, calling listeners registered with \`{ capture: true }\`.
2. **Target**: listeners on the clicked element itself.
3. **Bubble**: from the target's parent back up to the root, calling normal listeners.

\`stopPropagation()\` lets the current element's listeners finish, then stops the journey. \`stopImmediatePropagation()\` also skips the remaining listeners on the current element. \`preventDefault()\` is unrelated: it cancels the browser's default action (following a link, submitting a form) and does not stop propagation.

### Worked example: event delegation

\`\`\`js
list.addEventListener('click', (event) => {
  const row = event.target.closest('li[data-id]');
  if (!row || !list.contains(row)) return;
  removeTodo(row.dataset.id);
});
\`\`\`

- One listener on the \`ul\` handles clicks for every \`li\`, including rows added later.
- \`event.target\` is the innermost element clicked, perhaps an icon inside the row, so \`closest\` walks up to the row.
- The \`contains\` check ignores matches outside the list.
- This saves memory on long lists and removes the need to attach and detach listeners on every render.

### Rendering in one breath

HTML is parsed into the DOM, CSS into the CSSOM; together they form the render tree, then **layout** (geometry), **paint** (pixels), and **composite** (layers). Changing \`width\` triggers layout; changing \`color\` repaints; \`transform\` and \`opacity\` can often be handled by the compositor alone, which is why they animate smoothly.

### Common mistakes

- Thinking \`preventDefault\` stops bubbling.
- Reading layout (\`offsetHeight\`) right after writing styles in a loop, which forces a layout on every iteration ("layout thrashing").
- Rendering 10,000 rows at once instead of only the visible window (virtualization).
- Storing tokens in \`localStorage\`, where any injected script can read them.
`, [
  flashcard({
    slug: 'card-delegation', title: 'Event delegation',
    front: 'What is event delegation and why use it?',
    back: 'Attaching **one** listener to a common ancestor and using `event.target` (often with `closest`) to work out which child was hit. It handles children added later and avoids one listener per item.',
    explanation: 'It works because most events bubble. Events that do not bubble, like `focus`, need their bubbling cousins (`focusin`) or capture listeners.',
  }),
  flashcard({
    slug: 'card-reflow-repaint', title: 'Layout vs paint',
    front: 'What is the difference between a reflow (layout) and a repaint?',
    back: 'A **reflow** recalculates geometry (sizes and positions), triggered by changes such as `width`, adding elements, or font size. A **repaint** redraws pixels without geometry changes, such as `color` or `background`. Reflows are more expensive and usually cause a repaint too.',
    explanation: 'Animating `transform` and `opacity` avoids both on many browsers, because the compositor can move existing layers.',
  }),
  quiz({
    slug: 'quiz-storage', title: 'Where does data go?',
    prompt: 'Which of these is automatically sent to the server with every matching HTTP request?',
    options: ['Cookies', 'localStorage', 'sessionStorage', 'IndexedDB'],
    answer: 'Cookies',
    hints: ['Only one of these travels in a request header.'],
    explanation: 'The browser attaches matching cookies in the `Cookie` header automatically, which is why they suit sessions (with `HttpOnly`, `Secure`, `SameSite`) and why they add weight to every request. Web Storage and IndexedDB stay in the browser unless your code sends them.',
    skills: ['dom-events'],
  }),
  matchEx({
    slug: 'match-script-loading', title: 'Script loading',
    pairs: [
      ['`<script src>` in the head', 'Blocks HTML parsing while it downloads and runs'],
      ['`<script defer>`', 'Downloads in parallel, runs in order after parsing finishes'],
      ['`<script async>`', 'Downloads in parallel, runs as soon as it arrives'],
      ['`<script type="module">`', 'Deferred by default and supports imports'],
      ['`<link rel="preload">`', 'Fetches a resource early without executing it'],
    ],
    hints: ['Ask: does it block parsing, and when does it run?'],
    explanation: '`defer` suits app scripts that need the DOM and must run in order; `async` suits independent scripts such as analytics. Plain scripts in the head delay first paint, which is why they used to live at the end of `body`.',
  }),
  tested({
    slug: 'get-by-class', title: 'getElementsByClassName on a tree',
    prompt: 'Nodes look like `{ tag, id, classes, children, parent }`. Export `getByClass(root, className)` returning every node (including `root`) whose `classes` include `className`, in document order (depth-first, parent before children, children left to right).',
    fn: 'getByClass', params: 'root, className',
    pre: DOM,
    sol: code`
      export function getByClass(root, className) {
        const out = [];
        const visit = (node) => {
          if (node.classes.includes(className)) out.push(node);
          for (const child of node.children) visit(child);
        };
        visit(root);
        return out;
      }`,
    tests: [
      ['finds matches in document order', `const tree = el('div', { id: 'app', classes: ['card'] }, el('ul', {}, el('li', { id: 'a', classes: ['item', 'card'] }), el('li', { id: 'b', classes: ['item'] }, el('span', { id: 'c', classes: ['card'] }))), el('p', { id: 'd', classes: ['card'] })); assert.deepStrictEqual(mod.getByClass(tree, 'card').map(label), ['div#app', 'li#a', 'span#c', 'p#d']);`],
      ['no matches gives an empty array', `const tree = el('div', {}, el('p', {})); assert.deepStrictEqual(mod.getByClass(tree, 'x'), []);`],
      ['whole class names only', `const tree = el('div', {}, el('p', { id: 'p', classes: ['cardholder'] }), el('p', { id: 'q', classes: ['card'] })); assert.deepStrictEqual(mod.getByClass(tree, 'card').map(label), ['p#q']);`],
    ],
    hints: ['A recursive pre-order walk visits nodes in document order.', "Check the node itself before its children: `if (node.classes.includes(className)) out.push(node)`, then visit each child in order. `root` counts too."],
    why: 'Pre-order depth-first traversal (check the node, then recurse into children left to right) is exactly document order, which is what DOM query methods promise. Checking membership in the `classes` array, rather than a substring of a class string, avoids matching `cardholder` when you asked for `card`.',
    skills: ['dom-events', 'recursion'],
  }),
  drill({
    slug: 'visible-range', title: 'Which rows should a virtual list render?',
    prompt: 'Export `visibleRange({ scrollTop, rowHeight, viewportHeight, total, overscan = 0 })` returning `{ start, end }` (end exclusive) for a list of fixed-height rows. `start` is the first row that is at least partly visible minus `overscan`; `end` is one past the last partly visible row plus `overscan`. Clamp both to `0..total`.',
    fn: 'visibleRange', params: '{ scrollTop, rowHeight, viewportHeight, total, overscan = 0 }',
    sol: code`
      export function visibleRange({ scrollTop, rowHeight, viewportHeight, total, overscan = 0 }) {
        const first = Math.floor(scrollTop / rowHeight);
        const last = Math.ceil((scrollTop + viewportHeight) / rowHeight);
        return {
          start: Math.max(0, first - overscan),
          end: Math.min(total, last + overscan),
        };
      }`,
    cases: [
      [[{ scrollTop: 0, rowHeight: 20, viewportHeight: 100, total: 1000 }], { start: 0, end: 5 }],
      [[{ scrollTop: 30, rowHeight: 20, viewportHeight: 100, total: 1000 }], { start: 1, end: 7 }],
      [[{ scrollTop: 400, rowHeight: 20, viewportHeight: 100, total: 1000, overscan: 3 }], { start: 17, end: 28 }],
      [[{ scrollTop: 19900, rowHeight: 20, viewportHeight: 100, total: 1000, overscan: 5 }], { start: 990, end: 1000 }],
      [[{ scrollTop: 0, rowHeight: 50, viewportHeight: 400, total: 3, overscan: 2 }], { start: 0, end: 3 }],
    ],
    hints: ['The first visible row is `floor(scrollTop / rowHeight)`.', 'The bottom edge is `scrollTop + viewportHeight`; round it up to find the end.'],
    why: 'Virtualization renders only the rows in view plus a small overscan buffer, so a list of 100,000 items costs the same as a list of 20. A spacer element sized `total * rowHeight` keeps the scrollbar honest. Overscan hides blank flashes while the user scrolls fast.',
    skills: ['dom-events'],
  }),
  tested({
    slug: 'propagation-path', title: 'List the propagation path',
    prompt: 'Export `propagationPath(target)` for a simulated DOM node. Return the order in which a bubbling event visits nodes, as labels (`tag#id` when the node has an id, otherwise `tag`): `"capture:<label>"` from the root down to the target\'s parent, then `"target:<label>"`, then `"bubble:<label>"` from the parent back up to the root.',
    fn: 'propagationPath', params: 'target',
    pre: DOM,
    sol: code`
      export function propagationPath(target) {
        const label = (n) => (n.id ? n.tag + '#' + n.id : n.tag);
        const ancestors = [];
        for (let n = target.parent; n; n = n.parent) ancestors.push(n);
        return [
          ...[...ancestors].reverse().map((n) => 'capture:' + label(n)),
          'target:' + label(target),
          ...ancestors.map((n) => 'bubble:' + label(n)),
        ];
      }`,
    tests: [
      ['a nested button', `const btn = el('button', { id: 'save' }); el('body', {}, el('form', { id: 'f' }, el('div', {}, btn))); assert.deepStrictEqual(mod.propagationPath(btn), ['capture:body', 'capture:form#f', 'capture:div', 'target:button#save', 'bubble:div', 'bubble:form#f', 'bubble:body']);`],
      ['the root itself', `const root = el('html', {}); assert.deepStrictEqual(mod.propagationPath(root), ['target:html']);`],
      ['a direct child, labels without ids', `const li = el('li', {}); el('ul', { id: 'todos' }, el('li', { id: 'first' }), li); assert.deepStrictEqual(mod.propagationPath(li), ['capture:ul#todos', 'target:li', 'bubble:ul#todos']);`],
    ],
    hints: ['Collect ancestors by following `parent` links.', 'Capture visits them root-first; bubble visits them in the order collected.'],
    why: 'The path is computed once, before any listener runs, which is why moving an element during dispatch does not change who receives the event. Capture goes outside-in and bubbling inside-out, and that symmetry is the whole model behind delegation and `stopPropagation`.',
    skills: ['dom-events'],
  }),
  parsonsEx({
    slug: 'parsons-delegated-click', title: 'A delegated click handler',
    prompt: 'Arrange the lines so one listener on `list` removes the todo whose delete button (or the icon inside it) was clicked.',
    lines: [
      'list.addEventListener("click", (event) => {',
      '  const button = event.target.closest("button.delete");',
      '  if (!button || !list.contains(button)) return;',
      '  const row = button.closest("li");',
      '  removeTodo(row.dataset.id);',
      '});',
    ],
    distractors: ['  if (event.target.tagName !== "BUTTON") return;'],
    hints: ['The click may land on an icon inside the button.'],
    explanation: '`closest` walks up from the clicked element, so a click on the icon still finds its button. The guard ignores clicks elsewhere and buttons outside the list. The distractor checks only the exact target, so clicks on the icon would be ignored.',
    skills: ['dom-events'],
  }),
  fillEx({
    slug: 'fill-listener-options', title: 'Listener options',
    prompt: 'Fill in the `addEventListener` options: the first listener runs during the capture phase, the second removes itself after one call, and the third promises never to call `preventDefault` so scrolling stays smooth.',
    template: 'root.addEventListener("click", log, { ___: true });\nbutton.addEventListener("click", welcome, { ___: true });\nwindow.addEventListener("touchmove", track, { ___: true });',
    blanks: [['capture'], ['once'], ['passive']],
    hints: ['One option per phase, lifetime, and scrolling.'],
    explanation: '`capture: true` registers for the capture phase. `once: true` removes the listener after its first call. `passive: true` tells the browser the listener will not cancel the event, so it can scroll without waiting for your code.',
    skills: ['dom-events'],
  }),
  tested({
    slug: 'dispatch-event', title: 'Challenge: simulate event dispatch', difficulty: 3,
    prompt: [
      'Each node has `listeners: [{ type, capture, handler }]`. Export `dispatchEvent(target, type, { bubbles = true } = {})`:',
      '- Create an event object `{ type, target, currentTarget, eventPhase, defaultPrevented, stopPropagation(), stopImmediatePropagation(), preventDefault() }`. `eventPhase` is `"capture"`, `"target"`, or `"bubble"`.',
      '- Capture: from the root down to the target\'s parent, call matching listeners with `capture: true`. Target: call the target\'s capture listeners, then its non-capture listeners. Bubble (only if `bubbles`): from the parent up to the root, call matching non-capture listeners.',
      '- Call each handler with the event, with `currentTarget` set to the node whose listener is running. Listeners on a node run in registration order.',
      '- `stopPropagation()` lets the rest of the current node\'s listeners for this phase run, then stops. `stopImmediatePropagation()` stops at once.',
      '- Return `true` unless `preventDefault()` was called, in which case return `false`.',
    ].join('\n'),
    fn: 'dispatchEvent', params: 'target, type, { bubbles = true } = {}',
    pre: DOM + `const on = (node, type, handler, capture = false) => node.listeners.push({ type, capture, handler });`,
    sol: code`
      export function dispatchEvent(target, type, { bubbles = true } = {}) {
        let stopped = false;
        let stoppedNow = false;
        const event = {
          type, target, currentTarget: null, eventPhase: null, defaultPrevented: false,
          stopPropagation() { stopped = true; },
          stopImmediatePropagation() { stopped = true; stoppedNow = true; },
          preventDefault() { event.defaultPrevented = true; },
        };
        const ancestors = [];
        for (let n = target.parent; n; n = n.parent) ancestors.push(n);
        const run = (node, phase, wantCapture) => {
          if (stopped) return;
          event.currentTarget = node;
          event.eventPhase = phase;
          for (const l of [...node.listeners]) {
            if (l.type !== type || l.capture !== wantCapture) continue;
            l.handler(event);
            if (stoppedNow) return;
          }
        };
        for (const node of [...ancestors].reverse()) run(node, 'capture', true);
        run(target, 'target', true);
        run(target, 'target', false);
        if (bubbles) for (const node of ancestors) run(node, 'bubble', false);
        event.currentTarget = null;
        return !event.defaultPrevented;
      }`,
    tests: [
      ['full capture, target and bubble order', `const log = []; const btn = el('button', { id: 'b' }); const div = el('div', { id: 'd' }, btn); const root = el('main', {}, div);
for (const n of [root, div, btn]) { on(n, 'click', (e) => log.push('C ' + label(e.currentTarget) + ' ' + e.eventPhase), true); on(n, 'click', (e) => log.push('B ' + label(e.currentTarget) + ' ' + e.eventPhase)); }
assert.equal(mod.dispatchEvent(btn, 'click'), true);
assert.deepStrictEqual(log, ['C main capture', 'C div#d capture', 'C button#b target', 'B button#b target', 'B div#d bubble', 'B main bubble']);`],
      ['only matching types run, target is the original node', `const log = []; const btn = el('button', {}); const root = el('main', {}, btn); on(root, 'keydown', () => log.push('wrong')); on(root, 'click', (e) => log.push(e.target === btn)); mod.dispatchEvent(btn, 'click'); assert.deepStrictEqual(log, [true]);`],
      ['stopPropagation finishes the current node', `const log = []; const btn = el('button', {}); const div = el('div', {}, btn); el('main', {}, div); on(div, 'click', (e) => { log.push('div1'); e.stopPropagation(); }); on(div, 'click', () => log.push('div2')); on(div.parent, 'click', () => log.push('main')); mod.dispatchEvent(btn, 'click'); assert.deepStrictEqual(log, ['div1', 'div2']);`],
      ['stopImmediatePropagation stops at once', `const log = []; const btn = el('button', {}); el('main', {}, btn); on(btn, 'click', (e) => { log.push('one'); e.stopImmediatePropagation(); }); on(btn, 'click', () => log.push('two')); on(btn.parent, 'click', () => log.push('parent')); mod.dispatchEvent(btn, 'click'); assert.deepStrictEqual(log, ['one']);`],
      ['non-bubbling events skip the bubble phase; preventDefault is reported', `const log = []; const input = el('input', {}); const form = el('form', {}, input); on(form, 'focus', () => log.push('capture form'), true); on(form, 'focus', () => log.push('bubble form')); on(input, 'focus', (e) => { log.push('target'); e.preventDefault(); }); assert.equal(mod.dispatchEvent(input, 'focus', { bubbles: false }), false); assert.deepStrictEqual(log, ['capture form', 'target']);`],
    ],
    hints: ['Collect the ancestors first; the path is fixed before any listener runs.', 'Write one `run(node, phase, wantCapture)` helper and call it for each step.', 'Two flags: one checked between nodes (`stopPropagation`), one checked between listeners (`stopImmediatePropagation`).'],
    why: 'Real dispatch works this way: the path is fixed up front, each node runs its listeners for the current phase, and the two stop methods differ only in where they are checked. Returning `!defaultPrevented` mirrors the real `dispatchEvent` return value, which is how code knows a listener cancelled a form submission. Non-bubbling events like `focus` still capture, which is why capture listeners can observe them.',
    skills: ['dom-events', 'event-driven'],
  }),
  tested({
    slug: 'delegate', title: 'Delegated handler on a simulated tree',
    prompt: 'Export `delegate(container, matches, handler)`. It returns `onEvent(target)`: walk from `target` up through its ancestors, stopping **before** `container`. Call `handler(node, target)` for the first node where `matches(node)` is true and return that node. Return `null` (without calling `handler`) if nothing matches or `target` is not inside `container`.',
    fn: 'delegate', params: 'container, matches, handler',
    pre: DOM,
    sol: code`
      export function delegate(container, matches, handler) {
        return function onEvent(target) {
          for (let n = target; n; n = n.parent) {
            if (n === container) return null;
            if (matches(n)) {
              let inside = false;
              for (let p = n.parent; p; p = p.parent) if (p === container) { inside = true; break; }
              if (!inside) return null;
              handler(n, target);
              return n;
            }
          }
          return null;
        };
      }`,
    tests: [
      ['finds the row from a deep click', `const calls = []; const icon = el('i', {}); const row = el('li', { id: 'r2', classes: ['row'] }, el('button', {}, icon)); const list = el('ul', { id: 'list' }, el('li', { id: 'r1', classes: ['row'] }), row); el('body', {}, list); const onEvent = mod.delegate(list, (n) => n.classes.includes('row'), (n, t) => calls.push([label(n), t.tag])); assert.strictEqual(onEvent(icon), row); assert.deepStrictEqual(calls, [['li#r2', 'i']]);`],
      ['stops at the container', `let calls = 0; const inner = el('span', {}); const list = el('ul', { classes: ['row'] }, inner); el('body', {}, list); const onEvent = mod.delegate(list, (n) => n.classes.includes('row'), () => calls++); assert.equal(onEvent(inner), null); assert.equal(calls, 0);`],
      ['ignores targets outside the container', `let calls = 0; const list = el('ul', {}); const outside = el('li', { classes: ['row'] }); el('body', {}, list, outside); const onEvent = mod.delegate(list, (n) => n.classes.includes('row'), () => calls++); assert.equal(onEvent(outside), null); assert.equal(calls, 0);`],
    ],
    hints: ['Walk up with `n = n.parent`, returning `null` when you reach the container.', 'A match that is never under the container must be rejected.'],
    why: 'This is `event.target.closest(selector)` plus the `container.contains(match)` guard from the lesson. It reviews the dispatch challenge from the listener\'s point of view: dispatch delivers the event to the ancestor, and delegation works backwards from the target to find the element that matters.',
    skills: ['dom-events'],
    reviewOf: ref(M, 'browser', 'dispatch-event'),
  }),
  writtenEx({
    slug: 'explain-long-list', title: 'Make a slow list fast', difficulty: 2,
    prompt: 'An interviewer says: "A page renders a table of 20,000 rows, and scrolling and typing in its filter box are sluggish. How would you diagnose and fix it?" Write your spoken answer.',
    starter: 'Diagnose:\n\nFixes:\n\nTrade-offs:\n',
    solution: 'Diagnose: record a profile in the browser\'s Performance panel (and the React Profiler if it is React) while scrolling and typing. I would look for long tasks, time spent in scripting vs layout vs paint, and how many components re-render on each keystroke.\n\nFixes, roughly in order of impact:\n1. Virtualize the list: render only the rows in the viewport plus a small overscan, with spacers to keep the scrollbar right. That turns 20,000 DOM rows into about 30.\n2. Keep typing responsive: debounce the filter or mark the filtering as low priority (useDeferredValue or startTransition in React), and memoize the filtered result so it is recomputed only when the query or data changes.\n3. Avoid unnecessary row re-renders: stable keys, memoized row components, and stable callback props.\n4. Avoid layout thrashing: do not read layout values like offsetHeight inside loops that also write styles; use fixed row heights where possible.\n5. If filtering itself is slow, move it to a Web Worker or the server with pagination.\n\nTrade-offs: virtualization breaks the browser\'s find-in-page and needs care for accessibility and variable row heights; debouncing adds a small delay to results.',
    rubric: [
      { id: 'profile', label: 'Starts by profiling (Performance panel or React Profiler) to find whether time goes to scripting, layout, or re-renders.' },
      { id: 'virtualize', label: 'Proposes virtualization: render only visible rows plus overscan.' },
      { id: 'input', label: 'Keeps input responsive with debouncing, deferred or transition updates, or memoized filtering.' },
      { id: 'rerenders', label: 'Mentions avoiding unnecessary re-renders or layout thrashing (stable keys, memoized rows, batched DOM reads and writes).' },
      { id: 'tradeoffs', label: 'Names a trade-off such as find-in-page, accessibility, variable heights, or added input delay.' },
    ],
    hints: ['Measure first, then reduce the amount of DOM, then reduce the work per keystroke.'],
    explanation: 'Interviewers want a measured approach rather than a list of tricks. Virtualization is usually the biggest win, and naming its downsides shows you have actually shipped it.',
  }),
]);

export default module_(M, 'React & the Browser', [reactCore, browser]);
