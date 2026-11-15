import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole Advanced React Patterns course, reviewed through different teaching methods.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about this course. **Answer it in your head (or out loud) before you flip.** Pulling the answer out of memory is the practice; rereading feels productive but builds much weaker memories.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong.
- **Got it**: you produced it with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *Why must hooks be called in the same order on every render?*

1. Commit to an answer first, for example "because React tracks them by name".
2. Flip: hooks are tracked by **call position**. Each call claims the next slot, so skipping one shifts every later hook onto the wrong slot.
3. Your answer was wrong, so press **Again**. Being wrong and then seeing the correction is one of the strongest ways to learn.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Memorizing the wording of the back instead of the idea. Try explaining it in your own words, with a tiny example, before you rate.
`, [
  flashcard({ slug: 'card-hook-slots', front: 'Where does a hook\'s state live between renders?', back: 'In a per-component list of **slots**. Each hook call claims the next slot in call order, and the setter writes to that slot. The new value is read on the next render.', explanation: 'Because position is the only link between a call and its slot, hooks must run unconditionally and in the same order.' }),
  flashcard({ slug: 'card-effect-timing', front: 'When does a `useEffect` callback run, and when does its cleanup run?', back: 'After the render that scheduled it, never during it. The previous cleanup runs right before the effect runs again (its deps changed) and when the component unmounts.', explanation: 'Deferring effects keeps rendering pure; pairing each run with a cleanup stops timers and subscriptions from piling up.' }),
  flashcard({ slug: 'card-custom-hook-sharing', front: 'Two components call the same custom hook. Do they share state?', back: 'No. They share the **logic**. Each call claims its own slots, so each component has its own state. Sharing data needs context, a store, or lifting state up.', explanation: 'Custom hooks are code reuse, not data sharing.' }),
  flashcard({ slug: 'card-context-default', front: 'When does a consumer get a context\'s default value?', back: 'Only when there is **no provider** for that context above it. A provider whose value is `null` or `undefined` still wins over the default.', explanation: 'The default is a "no provider" fallback, not a fallback for empty values.' }),
  flashcard({ slug: 'card-provider-rerender', front: 'What makes every consumer of a context re-render?', back: 'The provider\'s `value` changing by `Object.is`. An inline object like `value={{ user }}` is new on every provider render, so it re-renders all consumers even when `user` is unchanged.', explanation: 'Memoize the value, and split stable actions into their own context.' }),
  flashcard({ slug: 'card-compound', front: 'How do the parts of a compound component (like `Tab` and `TabPanel`) know which one is selected?', back: 'The parent owns the state and shares `{ selected, select }` through **context**. Each part reads it, derives its own view, and calls `select` to request a change.', explanation: 'One source of truth in the parent means the parts can never disagree.' }),
  flashcard({ slug: 'card-controllable', front: 'How does a component support both controlled and uncontrolled use?', back: 'If the caller passes `value` (not `undefined`), render it and only call `onChange`. Otherwise keep internal state seeded from `defaultValue`, update it, and still call `onChange`.', explanation: 'The mode is decided from props on every render, so the parent always wins when it provides a value.' }),
  flashcard({ slug: 'card-memo-children', front: 'Why does a `memo` component that receives `children` usually re-render anyway?', back: '`children` is a prop, and the parent creates new element objects for it on every render, so the shallow comparison sees a changed `children` reference.', explanation: 'memo compares every prop by reference, children included.' }),
  flashcard({ slug: 'card-index-keys', front: 'What goes wrong with `key={index}` when you insert an item at the top of a list?', back: 'State stays with the **position**: the new first item inherits the old first row\'s state (typed text, focus, open panels), and every row below gets its neighbor\'s state.', explanation: 'Keys identify items to React; use a stable id, not the position.' }),
  flashcard({ slug: 'card-suspense-vs-boundary', front: 'How do Suspense boundaries and error boundaries split the work?', back: 'Both catch something thrown during render. A Suspense boundary handles a thrown **promise** (show a loading fallback, retry later); an error boundary handles a thrown **error** (show an error fallback).', explanation: 'A Suspense boundary must rethrow real errors so the nearest error boundary can handle them.' }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. You put them in order. It isolates **program structure**: what has to happen first, what belongs inside a block, and where values are returned, without recalling syntax from scratch. Some problems include **distractors**, plausible lines that do not belong.

### Worked example

Goal: a hook that returns the previous render's value. Scrambled:

\`\`\`js
  return ref.current;
function usePrevious(hooks, value) {
  hooks.useEffect(() => { ref.current = value; });
  const ref = hooks.useRef(undefined);
}
\`\`\`

Reasoning: the signature comes first and the brace last. The ref must exist before the effect or the return can use it. The effect is scheduled during render but runs after it, so the \`return\` can come after the \`useEffect\` line and still read the old value. Order: signature, \`useRef\`, \`useEffect\`, \`return\`, brace.

### Common mistakes

- Ignoring indentation. Deeper lines live inside a block.
- Forgetting that hook calls must happen before any early \`return\`.
- Picking a distractor that "almost works", such as a dependency list that is missing a value.
`, [
  parsonsEx({
    slug: 'parsons-use-memo-slot', title: 'useMemo on slots',
    prompt: 'Arrange the lines into a slot-based `useMemo`. `slots`, `cursor`, and `changed(prev, next)` already exist.',
    lines: [
      'function useMemo(compute, deps) {',
      '  const idx = cursor++;',
      '  const prev = slots[idx];',
      '  if (prev && !changed(prev.deps, deps)) return prev.value;',
      '  slots[idx] = { value: compute(), deps };',
      '  return slots[idx].value;',
      '}',
    ],
    distractors: ['  if (prev && prev.deps === deps) return prev.value;'],
    hints: ['A dependency list is a new array on every render.'],
    explanation: 'Claim the slot, read what is stored, and return the cached value when the deps match item by item. Otherwise compute and store. Comparing the arrays with `===` (the distractor) never matches, because each render passes a new array.',
    skills: ['react-hooks', 'memoization'],
  }),
  parsonsEx({
    slug: 'parsons-use-toggle', title: 'A stable toggle',
    prompt: 'Arrange the lines into `useToggle(hooks, initial)` whose `toggle` never changes identity and always flips the latest value.',
    lines: [
      'function useToggle(hooks, initial = false) {',
      '  const [on, setOn] = hooks.useState(initial);',
      '  const toggle = hooks.useCallback(() => setOn((v) => !v), []);',
      '  return [on, toggle];',
      '}',
    ],
    distractors: ['  const toggle = hooks.useCallback(() => setOn(!on), []);'],
    hints: ['A callback cached with `[]` sees the first render\'s variables forever.'],
    explanation: 'The updater form reads the current slot value at call time, so a callback cached once keeps working. The distractor captures the first render\'s `on` and can only ever set `true`.',
    skills: ['react-hooks', 'closures'],
  }),
  parsonsEx({
    slug: 'parsons-read-context', title: 'Nearest provider',
    prompt: 'Arrange the lines into `readContext(stack, context)`, returning the innermost provided value or the default.',
    lines: [
      'function readContext(stack, context) {',
      '  for (let i = stack.length - 1; i >= 0; i--) {',
      '    if (stack[i].context === context.id) return stack[i].value;',
      '  }',
      '  return context.defaultValue;',
      '}',
    ],
    distractors: ['  for (let i = 0; i < stack.length; i++) {'],
    hints: ['Which end of the stack holds the innermost provider?'],
    explanation: 'Searching from the end finds the innermost provider first, and the default applies only after the loop finds nothing. The forward loop would return the outermost provider instead.',
    skills: ['react-rendering'],
  }),
  parsonsEx({
    slug: 'parsons-memo-value', title: 'A memoized provider value',
    prompt: 'Arrange the lines into an `AuthProvider` body whose context value only changes when `user` changes.',
    lines: [
      'function AuthProvider(hooks, props) {',
      '  const [user, setUser] = hooks.useState(null);',
      '  const login = hooks.useCallback((u) => setUser(u), []);',
      '  const value = hooks.useMemo(() => ({ user, login }), [user, login]);',
      '  return provide(AuthContext, value, props.children);',
      '}',
    ],
    distractors: ['  const value = { user, login };'],
    hints: ['`login` is used inside `value`, so it must exist first.'],
    explanation: 'The state comes first, then a stable `login`, then the value memoized on both. An inline object (the distractor) would be new on every render and re-render every consumer.',
    skills: ['memoization', 'state-management'],
  }),
  parsonsEx({
    slug: 'parsons-memo-wrapper', title: 'memo with a shallow check',
    prompt: 'Arrange the lines into `memo(component)`. `shallowEqual` already exists.',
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
    hints: ['The cache check must come before the component is called.'],
    explanation: 'The closure holds the previous props and output. On each call, shallow-equal props return the cached output; otherwise the component renders and the cache is replaced.',
    skills: ['memoization', 'closures'],
  }),
  parsonsEx({
    slug: 'parsons-resource-cache-read', title: 'Read from a resource cache',
    prompt: 'Arrange the lines into `read(key)` for a suspense cache. `load(key)` returns an entry `{ status, result, promise }`, creating it if needed.',
    lines: [
      'function read(key) {',
      '  const entry = load(key);',
      "  if (entry.status === 'pending') throw entry.promise;",
      "  if (entry.status === 'error') throw entry.result;",
      '  return entry.result;',
      '}',
    ],
    distractors: ["  if (entry.status === 'pending') return null;"],
    hints: ['How does a component tell a Suspense boundary to wait?'],
    explanation: 'The entry is loaded (or reused) first. A pending entry throws its promise so the boundary can wait and retry; a failed one throws its error for an error boundary; a ready one returns the value. Returning `null` would render an empty component instead of suspending.',
    skills: ['async-control-flow', 'caching'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished program with a few blanks. Each blank is one decision: a hook name, a comparison, a dependency. They sit between reading code and writing it, so they are a quick way to check that you know *which* tool fits *where*.

Type exactly what belongs in each blank. Extra spaces do not matter.

### Worked example

\`\`\`js
const onSelect = hooks.___((id) => props.open(id), [props.open]);
\`\`\`

The blank takes a function and a dependency list, and the goal is to keep the **same function** across renders so a memoized child can skip work. That is \`useCallback\`. \`useMemo\` would also work if written as \`useMemo(() => fn, deps)\`, but with a function passed directly, \`useCallback\` is the fit. \`useRef\` takes no dependency list.

### Common mistakes

- Typing a whole line when the blank is one token.
- Case: \`usecallback\` is not \`useCallback\`.
- Choosing a hook that "also works" but needs a different call shape than the one shown.
`, [
  fillEx({
    slug: 'fill-effect-cleanup', title: 'Clean up a timer',
    prompt: 'Fill the blanks so the effect restarts the timer when `value` changes and cancels the previous one.',
    template: 'hooks.useEffect(() => {\n  const id = timers.setTimeout(() => setDebounced(value), delay);\n  ___ () => timers.clearTimeout(id);\n}, [___, delay]);',
    blanks: [['return'], ['value']],
    hints: ['An effect hands back its cleanup function.', 'Which value should restart the timer?'],
    explanation: 'Returning a function from an effect registers it as the cleanup, which runs before the next run and on unmount. Listing `value` in the deps re-runs the effect, and so restarts the debounce, on every change.',
    skills: ['react-hooks'],
  }),
  fillEx({
    slug: 'fill-use-previous', title: 'usePrevious',
    prompt: 'Fill the blanks so the hook returns the value from the previous render.',
    template: 'function usePrevious(hooks, value) {\n  const ref = hooks.___(undefined);\n  hooks.useEffect(() => {\n    ref.___ = value;\n  });\n  return ref.current;\n}',
    blanks: [['useRef'], ['current']],
    hints: ['You need a box that survives renders without triggering one.'],
    explanation: '`useRef` gives a stable `{ current }` box. The effect writes it after render, so during the next render `ref.current` still holds the previous value.',
    skills: ['react-hooks'],
  }),
  fillEx({
    slug: 'fill-required-context', title: 'Fail loudly without a provider',
    prompt: 'Fill the blanks so the hook throws when no provider exists and the context has no default.',
    template: 'function useAuth(stack) {\n  const entry = stack.findLast((e) => e.context === AuthContext.id);\n  if (entry) return entry.___;\n  if (AuthContext.defaultValue === ___) {\n    ___ new Error(\'useAuth must be used inside <AuthProvider>\');\n  }\n  return AuthContext.defaultValue;\n}',
    blanks: [['value'], ['undefined'], ['throw']],
    hints: ['A context with no sensible default is created with no default value at all.'],
    explanation: 'A found provider wins, whatever its value. Only when there is no provider and the default is `undefined` does the hook throw, with a message that names the missing provider.',
    skills: ['error-handling'],
  }),
  fillEx({
    slug: 'fill-controlled-check', title: 'Controlled or not?',
    prompt: 'Fill the blanks in `useControllableState` so a provided `value` always wins and internal state is only written when uncontrolled.',
    template: 'const [inner, setInner] = hooks.useState(defaultValue);\nconst controlled = value !== ___;\nconst current = controlled ? ___ : inner;\nconst setValue = (next) => {\n  if (!controlled) setInner(next);\n  onChange?.(next);\n};',
    blanks: [['undefined'], ['value']],
    hints: ['An empty string is a valid controlled value, so do not test truthiness.'],
    explanation: 'Comparing with `undefined` treats `""`, `0`, and `false` as real controlled values. When controlled, the component renders the prop, so the parent stays the single source of truth.',
    skills: ['forms'],
  }),
  fillEx({
    slug: 'fill-shallow-equal', title: 'Shallow equality',
    prompt: 'Fill the blanks so `shallowEqual` compares the same keys with the comparison React uses.',
    template: 'function shallowEqual(a, b) {\n  const keys = Object.keys(a);\n  if (keys.length !== Object.keys(b).___) return false;\n  return keys.___((k) => k in b && Object.is(a[k], b[k]));\n}',
    blanks: [['length'], ['every']],
    hints: ['All keys must match, not just one.'],
    explanation: 'Equal key counts plus every key present and `Object.is`-equal means shallow equality. `some` would accept objects that match on only one key.',
    skills: ['memoization'],
  }),
  fillEx({
    slug: 'fill-list-key', title: 'Keys that follow the item',
    prompt: 'Fill the blank so each row keeps its own state when the list is reordered or an item is inserted at the top.',
    template: 'const rows = todos.map((todo) =>\n  el(TodoRow, { key: todo.___, todo, onToggle }),\n);',
    blanks: [['id']],
    hints: ['The key must identify the item, not its position.'],
    explanation: 'A stable id keeps each row\'s component instance, and its state, attached to the same todo. An index would tie state to positions and move it onto other items.',
    skills: ['react-rendering'],
  }),
  fillEx({
    slug: 'fill-patterns-vocab', title: 'Pattern vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Passing data through many components that do not use it is called prop ___. A component whose value is owned by its parent is ___. A function like getToggleProps that merges caller props with required ones is a prop ___.',
    blanks: [['drilling'], ['controlled'], ['getter']],
    hints: ['These terms come from the context and component API modules.'],
    explanation: 'Prop drilling is what context avoids. Controlled components show the value the parent passes. Prop getters merge the caller\'s props and handlers with the ones the component needs.',
  }),
  fillEx({
    slug: 'fill-boundary-vocab', title: 'Boundary vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'An error boundary shows a ___ when a child throws during render. Errors thrown in event ___ are not caught by boundaries. To suspend, a component throws a ___.',
    blanks: [['fallback'], ['handlers', 'handler'], ['promise', 'thenable']],
    hints: ['These terms come from the last module.'],
    explanation: 'Boundaries replace a failed subtree with a fallback. Handlers run after rendering, so they need their own try/catch. Suspense waits on a pending promise: app code hands it over with `use(promise)` or a Suspense-enabled library, and internally (as the course model shows) it travels to the boundary like a thrown value.',
    skills: ['error-handling'],
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a symptom: what the user sees, or what a test reports. Read the code, trace the symptom through it, and click the line that **causes** the bug. In React code the cause is often far from the symptom: a dependency list, a missing cleanup, a key, or an object created during render.

### Worked example

\`\`\`js
function Search(hooks, props) {
  const [q, setQ] = hooks.useState('');
  const options = { limit: 10 };
  const results = hooks.useMemo(() => search(q, options), [q, options]);
  return results;
}
\`\`\`

Symptom: \`search\` runs on every render, even when \`q\` did not change. The memo on line 4 looks right, but one of its dependencies is created fresh on line 3 every render, so the deps always differ. The cause is line 3: move the constant outside the component or memoize it.

### Common mistakes

- Clicking where the symptom appears (the memo) instead of where the unstable value is created.
- Assuming a dependency list compares contents. It compares references with \`Object.is\`.
- Forgetting that code which runs later (handlers, promises, timers) is not inside a render.
`, [
  spotEx({
    slug: 'spot-early-return-hook', title: 'Fewer hooks than expected',
    prompt: 'When `user` goes from `null` to a real user, the runtime throws "Rendered more hooks than during the previous render". Click the line that causes it.',
    code: code`
      function Profile(hooks, props) {
        if (!props.user) return null;
        const [tab, setTab] = hooks.useState('posts');
        const posts = hooks.useMemo(() => sortPosts(props.user.posts), [props.user]);
        return { tab, setTab, posts };
      }`,
    bugLines: [2],
    hints: ['How many hooks run when `user` is null?'],
    explanation: 'The early return on line 2 skips both hooks when there is no user, so the next render with a user calls two more hooks than before. Call the hooks first (guarding inside the memo) and return `null` after them.',
    skills: ['debugging', 'react-hooks'],
  }),
  spotEx({
    slug: 'spot-missing-cleanup', title: 'Intervals pile up',
    prompt: 'Every time `delay` changes, the clock ticks faster: old intervals keep running alongside the new one. Click the buggy line.',
    code: code`
      function useTick(hooks, delay, timers, onTick) {
        hooks.useEffect(() => {
          const id = timers.setInterval(onTick, delay);
          timers.clearInterval;
        }, [delay]);
      }`,
    bugLines: [4],
    hints: ['What does the effect return?'],
    explanation: 'Line 4 only mentions `clearInterval` and returns nothing, so no cleanup is registered and every old interval survives. It should be `return () => timers.clearInterval(id);`.',
    skills: ['debugging', 'react-hooks'],
  }),
  spotEx({
    slug: 'spot-default-shadow', title: 'Guest even when signed in',
    prompt: 'Inside `<Provider value={null}>` (the user explicitly signed out), `readUser` returns the default `{ name: "Guest" }` as expected. But inside `<Provider value={{ name: "" }}>` (a user with an empty display name) it also returns Guest. Click the buggy line.',
    code: code`
      function readUser(stack) {
        for (let i = stack.length - 1; i >= 0; i--) {
          if (stack[i].context === 'user' && stack[i].value) return stack[i].value;
        }
        return { name: 'Guest' };
      }`,
    bugLines: [3],
    hints: ['Should the provided value\'s truthiness matter?'],
    explanation: 'Line 3 skips providers whose value is falsy, so a provided `null` falls through by accident and other providers are skipped too. The nearest matching provider should win regardless of its value: drop the `&& stack[i].value` check. (A provided `null` would then return `null`, which the caller must handle.)',
    skills: ['debugging', 'react-rendering'],
  }),
  spotEx({
    slug: 'spot-stale-memo-value', title: 'Theme toggle does nothing',
    prompt: 'Clicking the theme toggle updates the provider\'s state to `"dark"`, but consumers keep reading `"light"`. Click the buggy line.',
    code: code`
      function ThemeProvider(hooks, props) {
        const [theme, setTheme] = hooks.useState('light');
        const toggle = hooks.useCallback(() => setTheme((t) => (t === 'light' ? 'dark' : 'light')), []);
        const value = hooks.useMemo(() => ({ theme, toggle }), []);
        return provide(ThemeContext, value, props.children);
      }`,
    bugLines: [4],
    hints: ['When does the memoized object get rebuilt?'],
    explanation: 'Line 4 memoizes the value with `[]`, so the first object, holding `theme: "light"`, is returned forever. The dependency list must be `[theme, toggle]`.',
    skills: ['debugging', 'memoization'],
  }),
  spotEx({
    slug: 'spot-overwritten-handler', title: 'Analytics click lost',
    prompt: 'A caller passes `{ onClick: trackClick }` to `getToggleProps`. The switch toggles, but `trackClick` never runs. Click the buggy line.',
    code: code`
      function getToggleProps({ on, toggle }, userProps = {}) {
        return {
          'aria-checked': on,
          role: 'switch',
          ...userProps,
          onClick: () => toggle(),
        };
      }`,
    bugLines: [6],
    hints: ['Which `onClick` ends up in the returned object?'],
    explanation: 'Line 6 comes after the spread, so it replaces the caller\'s `onClick` instead of composing with it. It should call both: `onClick: (e) => { userProps.onClick?.(e); if (!e.defaultPrevented) toggle(); }`.',
    skills: ['debugging', 'design-patterns'],
  }),
  spotEx({
    slug: 'spot-index-key', title: 'Notes jump between rows',
    prompt: 'After deleting the first todo, the note typed into the second todo appears on the third one. Click the buggy line.',
    code: code`
      function TodoList(props) {
        return el('ul', {}, props.todos.map((todo, index) =>
          el(TodoRow, { key: index, todo, onDelete: props.onDelete }),
        ));
      }`,
    bugLines: [3],
    hints: ['After the delete, which component instance does each todo get?'],
    explanation: 'Line 3 keys rows by position. Deleting the first item shifts every todo up one position, so each todo is rendered by the component that used to belong to its neighbor, state included. Key by `todo.id`.',
    skills: ['debugging', 'react-rendering'],
  }),
  spotEx({
    slug: 'spot-boundary-fallback-inside', title: 'A broken fallback is swallowed',
    prompt: 'When the widget fallback itself throws, the page shows a blank widget instead of the app-level error screen from the outer boundary. Click the buggy line.',
    code: code`
      function renderBoundary(boundary, renderChildren) {
        try {
          return renderChildren(boundary.children);
        } catch (error) {
          try { return boundary.props.fallback(error.message); } catch { return []; }
        }
      }`,
    bugLines: [5],
    hints: ['Where should an error thrown by the fallback go?'],
    explanation: 'Line 5 wraps the fallback in its own `try/catch` and silently returns nothing, so the error never escalates to the outer boundary. Render the fallback without catching: `return boundary.props.fallback(error.message);`.',
    skills: ['debugging', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-suspense-swallows', title: 'A bug hidden behind a spinner',
    prompt: 'A component throws `TypeError: cannot read "name" of undefined`, but instead of the error screen the page shows "Loading..." forever. Click the buggy line.',
    code: code`
      function renderSuspense(boundary, renderChildren, pending) {
        try {
          return renderChildren(boundary.children);
        } catch (thrown) {
          pending.push(thrown);
          return boundary.props.fallback;
        }
      }`,
    bugLines: [5],
    hints: ['Is every thrown value a promise?'],
    explanation: 'Line 5 treats every thrown value as "still loading". A Suspense boundary must only handle thenables and rethrow anything else: add `if (typeof thrown?.then !== "function") throw thrown;` before recording it.',
    skills: ['debugging', 'async-control-flow'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Map ideas to each other

Matching exercises ask you to connect a symptom to its cause, or a tool to its job. They train **discrimination**: telling apart patterns that look similar, such as \`useMemo\` versus \`useCallback\`, or an error boundary versus a Suspense boundary.

Read every item on the left before choosing anything. Then match the pairs you are sure about first; the remaining choices get easier by elimination.

### Worked example

Left: *"A memoized row re-renders on every keystroke."* The candidate causes on the right include "an inline arrow function prop" and "an index key". An index key affects which state goes with which item, not whether a row re-renders on a keystroke. An inline arrow is a new function on every render, which defeats \`memo\`. So the match is the inline arrow.

### Common mistakes

- Matching on a shared word ("memo" appears on both sides) instead of the meaning.
- Guessing early. Leave unsure items for last, when fewer options remain.
- Choosing a fix that would work but does not address the named symptom.
`, [
  matchEx({
    slug: 'match-symptom-cause', title: 'Symptom to cause',
    prompt: 'Match each symptom with its most likely cause.',
    pairs: [
      ['A memoized row re-renders on every parent render', 'An inline arrow function passed as a prop'],
      ['A hook reads another hook\'s value after a toggle', 'A hook called inside a condition'],
      ['Every context consumer re-renders on unrelated updates', 'An inline object as the provider value'],
      ['Typed text moves to another row after an insert', 'Index keys in a reorderable list'],
      ['A search shows results for an older query', 'A missing cancelled flag in the effect cleanup'],
    ],
    hints: ['Each cause produces exactly one of these symptoms.'],
    explanation: 'New function props defeat memo. Conditional hooks shift slots. Inline provider values fail `Object.is` on every render. Index keys tie state to positions. Without a cancelled flag, a slow response for an old query can overwrite a newer one.',
  }),
  matchEx({
    slug: 'match-pattern-purpose', title: 'Pattern to purpose',
    prompt: 'Match each pattern with what it is for.',
    pairs: [
      ['Custom hook', 'Reuse stateful logic across components'],
      ['Context provider', 'Pass a value deep into the tree without props'],
      ['Compound components', 'Let callers arrange parts that share parent state'],
      ['State reducer', 'Let callers override each proposed state change'],
      ['Error boundary', 'Replace a crashed subtree with a fallback'],
      ['Suspense boundary', 'Show a loading fallback while data is pending'],
    ],
    hints: ['Two of these are both "boundaries" but catch different things.'],
    explanation: 'Each pattern moves one responsibility to the right place: logic into hooks, deep values into context, structure to callers, policy to callers, failures and waiting to boundaries.',
  }),
  matchEx({
    slug: 'match-stable-values', title: 'Stable or new each render?',
    prompt: 'Match each value created inside a component with how it behaves across renders.',
    pairs: [
      ['`const opts = { sort: "name" }`', 'A new object on every render'],
      ['`useMemo(() => ({ sort }), [sort])`', 'Same object until sort changes'],
      ['`useRef(0)`', 'The same box for the component\'s whole life'],
      ['The `dispatch` from useReducer', 'A stable function React guarantees'],
      ['`(id) => remove(id)` written inline', 'A new function on every render'],
    ],
    hints: ['Two items behave the same way, but their right-hand wording differs.'],
    explanation: 'Literals written in the component body (objects and arrow functions) are recreated every render. `useMemo` keeps identity until its deps change, refs never change, and `dispatch` is guaranteed stable.',
  }),
  matchEx({
    slug: 'match-where-errors-go', title: 'Where does it go?',
    prompt: 'Match each thrown value or failure with what handles it.',
    pairs: [
      ['A component throws a promise during render', 'The nearest Suspense boundary'],
      ['A component throws an Error during render', 'The nearest error boundary'],
      ['A click handler rejects', 'A try/catch or .catch inside the handler'],
      ['A fallback throws while rendering', 'The next boundary further up'],
    ],
    hints: ['Only throws during render reach boundaries.'],
    explanation: 'Thrown promises go to Suspense, thrown errors go to error boundaries, a failing fallback escalates one level, and anything outside rendering needs its own error handling.',
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, as long as you stay active. At each checkpoint, **predict the next step before you reveal it**. Predicting and then checking is far stronger than reading passively.

### Worked example

Try this routine on each exercise in this lesson:

1. Read the goal and the first step.
2. Answer the checkpoint: what should happen next, and why?
3. Lock in your answer, then compare it with the next step.
4. After the last step, close the example and write the final code from memory.

For instance, in a hook example, a checkpoint might ask "what does this render return?". Before revealing, trace the slots: which values did the previous render store, and which effects ran after it?

### Common mistakes

- Clicking through without predicting. Skipping the predictions skips most of the learning.
- Reading the final code without asking why each line is there. The earlier steps exist to explain those lines.
- Not trying the final step from memory afterwards.
`, [
  stepsEx({
    slug: 'worked-search-hook', title: 'Designing useSearch',
    prompt: 'Goal: `useSearch(hooks, query, api, timers)` debounces `query` by 300 ms, then fetches results, and never shows results for an older query.',
    steps: [
      { text: 'Start with the debounce: `const debounced = useDebouncedValue(hooks, query, 300, timers);`. Custom hooks compose, because each call simply claims more slots.',
        question: 'What should the fetch effect depend on?', options: ['`[query]`', '`[debounced]`', '`[]`'], answer: 1 },
      { text: 'The fetch depends on `[debounced]`, so it runs only after typing pauses. Inside: `let cancelled = false; api(debounced).then((r) => { if (!cancelled) setResults(r); }); return () => { cancelled = true; };`.',
        question: 'The user types "re", pauses, then types "react" and pauses. The "re" response arrives last. What is shown?', options: ['Results for "re"', 'Results for "react"'], answer: 1 },
      { text: 'The "react" run\'s effect started after the "re" run\'s cleanup set its `cancelled` flag, so the late "re" response is ignored. Results for "react" are shown.',
        question: 'Should `useSearch` return the setter for results?', options: ['Yes, callers may need to overwrite results', 'No, results are derived from the query; expose only the data and status'], answer: 1 },
      { text: 'Final shape:\n\n```js\nfunction useSearch(hooks, query, api, timers) {\n  const debounced = useDebouncedValue(hooks, query, 300, timers);\n  const [results, setResults] = hooks.useState([]);\n  hooks.useEffect(() => {\n    let cancelled = false;\n    api(debounced).then((r) => { if (!cancelled) setResults(r); });\n    return () => { cancelled = true; };\n  }, [debounced]);\n  return results;\n}\n```\n\nSmall hooks compose into bigger ones, and the API stays as small as the caller needs.' },
    ],
    hints: ['Each effect run gets its own `cancelled` flag.'],
    explanation: 'Composing `useDebouncedValue` with a cancellable fetch effect gives debouncing and race safety with no shared mutable state. Keeping the setter private keeps results derived from the query, so callers cannot put the two out of sync.',
    skills: ['react-hooks', 'async-control-flow'],
  }),
  stepsEx({
    slug: 'worked-split-provider', title: 'Splitting a slow provider',
    prompt: 'Goal: a `CartProvider` with 60 consumers re-renders all of them on every cart change, including 40 "Add to cart" buttons that never read the items. Fix it.',
    steps: [
      { text: 'The provider value is `useMemo(() => ({ items, add, remove }), [items, add, remove])`. It is memoized correctly, so unrelated renders are fine. The cost comes from real item changes.',
        question: 'Why do the 40 buttons re-render when items change?', options: ['Because the value object changes, and every consumer of a context re-renders', 'Because the buttons are not memoized'], answer: 0 },
      { text: 'Any change of the value re-renders every consumer of that context, and memo on the button would not stop it. The buttons only need `add`, so move the actions into their own context.',
        question: 'What should the actions value depend on?', options: ['`[items]`', 'Nothing that changes: `add` and `remove` use updater functions, so build it once'], answer: 1 },
      { text: 'With updater functions (`setItems((list) => [...list, item])`), the actions never read `items`, so `useMemo(() => ({ add, remove }), [])` builds a value that never changes.',
        question: 'After the split, how many consumers re-render when an item is added?', options: ['60', '20', '0'], answer: 1 },
      { text: 'Only the 20 components that read the items context re-render; the 40 buttons read only the actions context, whose value never changes. Final structure: `CartStateContext` holds `items`, `CartActionsContext` holds `{ add, remove }`, and each consumer reads only what it needs.' },
    ],
    hints: ['Context consumers re-render when the value they read changes, and only then.'],
    explanation: 'Splitting by rate of change is the core provider design move: data changes often, actions almost never. Updater functions remove the actions\' dependency on the data, so their context value can be created once.',
    skills: ['state-management', 'memoization'],
  }),
  stepsEx({
    slug: 'worked-controllable-select', title: 'Making a Select support both modes',
    prompt: 'Goal: a `Select` currently copies its `value` prop into state with `useState(props.value)`. Parents report that clearing the form does not clear the select. Make it support controlled and uncontrolled use.',
    steps: [
      { text: 'The copy is made once, on the first render. When the parent later passes `value: ""`, the select keeps rendering its stale internal copy.',
        question: 'Which value should the select render when the parent passes `value`?', options: ['The prop', 'The internal state'], answer: 0 },
      { text: 'When `value !== undefined`, render the prop. Otherwise render internal state seeded from `defaultValue`. This is `useControllableState`.',
        question: 'When the user picks an option in controlled mode, what should the select do?', options: ['Update internal state and call onChange', 'Only call onChange'], answer: 1 },
      { text: 'In controlled mode it only reports the choice with `onChange`; the parent decides. In uncontrolled mode it updates internal state and also reports.',
        question: 'A parent first passes `value: undefined` (data not loaded), then `value: "fr"`. What should happen?', options: ['Silently switch modes', 'Warn that the component switched from uncontrolled to controlled'], answer: 1 },
      { text: 'Switching modes is almost always a bug (the parent should start with `""`), so warn in development. Final logic:\n\n```js\nconst [current, setValue] = useControllableState(hooks, {\n  value: props.value,\n  defaultValue: props.defaultValue,\n  onChange: props.onChange,\n});\n```\n\nplus a `controlModeWarning(prevProps, props)` check.' },
    ],
    hints: ['Copying a prop into state once is a classic source of stale UI.'],
    explanation: 'Rendering the prop whenever it is provided makes the parent the source of truth, so resets work. Falling back to internal state keeps simple callers simple, and the warning catches the common mistake of starting with `undefined`.',
    skills: ['forms', 'react-hooks'],
  }),
  stepsEx({
    slug: 'worked-dashboard-boundaries', title: 'Placing boundaries on a dashboard',
    prompt: 'Goal: a dashboard has a header, three independent widgets (sales, traffic, alerts), and a footer. Widgets load data with suspense and sometimes fail. Decide where Suspense and error boundaries go.',
    steps: [
      { text: 'Start with one Suspense boundary and one error boundary around the whole page.',
        question: 'The traffic widget fails. What does the user see?', options: ['Only the traffic widget shows an error', 'The whole page shows the error fallback'], answer: 1 },
      { text: 'One boundary means one failure replaces everything. Wrap each widget in its own error boundary so a failure stays local. Keep a top-level boundary as the last line of defense.',
        question: 'With one Suspense boundary around all three widgets, when does the user see any widget?', options: ['When the fastest widget is ready', 'When the slowest widget is ready'], answer: 1 },
      { text: 'A shared Suspense boundary waits for every widget inside it. Give each widget its own Suspense boundary so each appears when ready, or group widgets that should appear together.',
        question: 'Where should the widget data requests start?', options: ['When each widget renders', 'When the dashboard route is entered, all at once'], answer: 1 },
      { text: 'Preloading every widget\'s data on navigation avoids waterfalls, and a keyed cache lets each widget\'s `read()` find its request. Final layout:\n\n```\nAppErrorBoundary\n  Header\n  for each widget: ErrorBoundary > Suspense(skeleton) > Widget\n  Footer\n```\n\nFailures and loading states stay local, and the header and footer are always visible.' },
    ],
    hints: ['Boundaries decide which parts of the page fail and wait together.'],
    explanation: 'Boundary placement is a product decision: what should fail together, and what should appear together. Per-widget boundaries keep one slow or broken widget from taking the page down, and preloading keeps the widgets from waiting on each other.',
    skills: ['error-handling', 'async-control-flow'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
