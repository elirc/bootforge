import { lesson, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';

export default lesson(
  'effects-thinking',
  'What Belongs in an Effect?',
  `
## Three homes for your code

Every line in a component lives in one of three places, and most useEffect bugs are code in the wrong home:

1. **Render** (the component body): computing what to show. Pure. Derivations live here — never in an effect.
2. **Event handlers**: code that runs *because the user did something* — submit, click, type. Side effects caused by an interaction (POST the form, show a toast) belong HERE, not in an effect watching a flag.
3. **Effects** (\`useEffect\`): code that synchronizes the component with an **external system** — subscriptions, timers, manual DOM, analytics on mount, syncing to localStorage. "After render, make the outside world match my state."

\`\`\`js
// smells: effect reacting to an interaction flag
const [submitted, setSubmitted] = useState(false);
useEffect(() => { if (submitted) postOrder(cart); }, [submitted]);  // BAD
// the POST belongs in the submit handler:
function handleSubmit() { postOrder(cart); }                         // GOOD
\`\`\`

## Dependency arrays

The second argument controls **when the effect re-runs**, compared entry-by-entry with \`Object.is\`:

- **no array** — after *every* render.
- **\`[]\`** — after the first render only (no dep can ever change).
- **\`[a, b]\`** — after renders where \`a\` or \`b\` changed since the last run.

React re-runs the effect when **any** entry differs from the previous render's entry. You will implement that exact comparison (\`depsEqual\`) below — it is a shallow, positional, \`Object.is\` walk, which is why inline objects/arrays in deps re-fire every render.

### Common mistakes

- Deriving state in effects (\`setFullName(first + last)\`) — compute in render instead.
- Omitting a dep the effect reads (stale closure) or "fixing" the lint warning by deleting the array.
- Objects/functions recreated each render used as deps — the effect re-fires every time.
`,
  [
    quiz({
      slug: 'quiz-home-post-submit',
      prompt: 'Where should "send the POST request when the user clicks Buy" live?',
      options: [
        'A useEffect watching a `clickedBuy` boolean',
        'Directly in the Buy button’s click handler',
        'In the render body, guarded by an `if (cartReady)` check',
        'In a useMemo keyed on the cart, so it fires once per cart',
      ],
      answer: 1,
      explanation:
        'The POST is caused by an interaction, so it belongs in the handler. Routing it through state + effect adds an extra render, makes the intent invisible, and risks double-firing (e.g. when the flag is never reset). Effects are for synchronizing with external systems, not for reacting to your own events.',
    }),
    quiz({
      slug: 'quiz-home-derive',
      prompt:
        'A component needs `fullName` whenever `firstName` or `lastName` change. Which implementation is right?',
      options: [
        '`useEffect(() => setFullName(first + " " + last), [first, last])` with a fullName state',
        '`const fullName = first + " " + last;` in the render body',
        'A useReducer action SET_FULL_NAME dispatched from both inputs',
        'Store fullName and split it into first/last when needed',
      ],
      answer: 1,
      explanation:
        'This is a derivation, not a synchronization — no external system is involved. The effect version stores redundant state and renders twice (stale, then corrected). One expression in render is always in sync and free.',
    }),
    quiz({
      slug: 'quiz-home-subscription',
      prompt: 'Where does "subscribe to the chat server for room `roomId`, and resubscribe when it changes" belong?',
      options: [
        'The dropdown’s onChange handler, which unsubscribes the old room and subscribes the new one',
        'The render body',
        'A useEffect with `[roomId]` deps (returning an unsubscribe cleanup)',
        'A useMemo keyed on roomId that subscribes and returns the connection',
      ],
      answer: 2,
      explanation:
        'A live connection is an external system that must track state — the definition of an effect. `[roomId]` makes React tear down the old subscription (via cleanup) and set up the new one whenever the room changes, and ALSO handles mount/unmount for free. A handler would miss roomId changes that do not come from that dropdown, and a useMemo runs during render and has no cleanup to unsubscribe.',
    }),
    quiz({
      slug: 'quiz-home-title',
      prompt: 'Where does "keep `document.title` equal to the unread count" belong?',
      options: [
        'In every handler that changes the unread count',
        'A useEffect with `[unreadCount]`',
        'The render body — just assign document.title there',
        'A lazy useState initializer',
      ],
      answer: 1,
      explanation:
        'The browser tab title is outside React — synchronizing it is effect work. Doing it in render is a side effect during a pure phase (breaks under StrictMode/concurrent rendering); doing it in every handler scatters one responsibility across the codebase. One effect, one dep.',
    }),
    quiz({
      slug: 'quiz-deps-none',
      prompt: 'What does `useEffect(() => { log(count); })` — NO second argument — do?',
      options: [
        'Runs once after mount, like an empty dependency array',
        'Runs after every render of the component',
        'Only when a value it reads changes, which React works out for you',
        'Throws at runtime, because the dependency array is a required argument',
      ],
      answer: 1,
      explanation:
        'No array means "no condition": the effect runs after EVERY render. It is rarely what you want but it is valid: the array is optional, and React never works out what the effect reads. Note the difference from `[]`, which runs the effect once — the empty array and the missing array are opposites, a classic interview trap.',
    }),
    quiz({
      slug: 'quiz-deps-empty',
      prompt: 'With `useEffect(() => { fetchProfile(userId).then(setProfile); }, [])` and a `userId` prop that later changes, what happens?',
      options: [
        'The profile re-fetches for the new user, because the component re-rendered with a new prop',
        'The effect never re-runs, so the component shows the OLD user’s profile',
        'React sees that the effect read a changed prop, warns in the console, and re-runs it',
        'The component unmounts',
      ],
      answer: 1,
      explanation:
        '`[]` promises React "I depend on nothing" — so the effect runs once, closing over the first `userId` forever. When the prop changes, the component re-renders but the effect does not re-fire: stale data bug. The honest deps are `[userId]`; the lint rule (`exhaustive-deps`) exists precisely to catch this lie, because React itself does not track what the effect reads.',
    }),
    quiz({
      slug: 'quiz-deps-object-literal',
      prompt:
        'Every render creates `const options = { retries: 3 };` and the component has `useEffect(connect, [options])`. How often does the effect run?',
      options: [
        'Once: React compares the object by its contents',
        'After every render, because each render’s `options` is a new reference',
        'Only when `retries` changes',
        'Never — objects are not allowed in deps',
      ],
      answer: 1,
      explanation:
        'Deps are compared positionally with Object.is — reference equality for objects. A fresh literal every render never equals the previous one, so the effect re-fires every time. Fixes: depend on the primitive (`[options.retries]`), hoist the constant outside the component, or memoize it.',
    }),
    outputEx({
      slug: 'output-objectis-quirks',
      title: 'Predict the output: Object.is vs ===',
      code: code`
        console.log(Object.is(1, 1));
        console.log(Object.is('a', 'a'));
        console.log(Object.is({ x: 1 }, { x: 1 }));
        console.log(Object.is(NaN, NaN));
        console.log(NaN === NaN);
      `,
      difficulty: 1,
      hints: ['Object.is is reference equality for objects, but it treats NaN specially.'],
      explanation:
        'Primitives compare by value (true, true). Two object literals are two different references (false). The deliberate difference from ===: `Object.is(NaN, NaN)` is true while `NaN === NaN` is false — which is why React uses Object.is for deps and state bailouts: a NaN state value would otherwise "change" every render.',
    }),
    fnEx({
      slug: 'deps-equal',
      title: 'Implement the deps comparison',
      prompt: code`
        Export \`depsEqual(prev, next)\` — React's shallow dependency comparison:
        - returns \`true\` when both arrays have the same length AND every position is equal.
        - positions compare like \`Object.is\` (for the JSON-safe values in the tests, strict equality semantics are enough — but remember real deps use Object.is).
        - different lengths → \`false\`.
        (The reference-equality behavior for objects is tested separately in the next exercise.)
      `,
      fn: 'depsEqual',
      cases: [
        { args: [[1, 'a'], [1, 'a']], expect: true },
        { args: [[1, 'a'], [1, 'b']], expect: false },
        { args: [[1], [1, 2]], expect: false },
        { args: [[], []], expect: true },
        { args: [[0], [0]], expect: true },
      ],
      difficulty: 2,
      starter: 'export function depsEqual(prev, next) {\n  // your code here\n}\n',
      solution: code`
        export function depsEqual(prev, next) {
          if (prev.length !== next.length) return false;
          return prev.every((v, i) => Object.is(v, next[i]));
        }
      `,
      hints: ['Length check first.', 'every((v, i) => Object.is(v, next[i])).'],
      explanation:
        'This is the entire algorithm React uses to decide whether your effect re-runs: positional, shallow, Object.is. Nothing recursive — which is exactly why a nested object that was recreated "looks changed" even when its contents are identical.',
    }),
    codeEx({
      slug: 'deps-equal-refs',
      title: 'depsEqual is shallow: prove it',
      prompt:
        'Export `depsEqual(prev, next)` with the same contract as before (same length, positionally `Object.is`-equal). This version is tested with object references and NaN — make sure you use `Object.is`, not `===`.',
      difficulty: 2,
      starter: 'export function depsEqual(prev, next) {\n  // your code here\n}\n',
      solution: code`
        export function depsEqual(prev, next) {
          if (prev.length !== next.length) return false;
          return prev.every((v, i) => Object.is(v, next[i]));
        }
      `,
      tests: [
        {
          name: 'same object reference is equal',
          code: "assert.equal(typeof mod.depsEqual, 'function', 'export depsEqual'); const o = { x: 1 }; assert.equal(mod.depsEqual([o], [o]), true);",
        },
        {
          name: 'structurally equal but different references are NOT equal',
          code: 'assert.equal(mod.depsEqual([{ x: 1 }], [{ x: 1 }]), false, '
            + "'shallow comparison: two fresh objects must differ');",
        },
        {
          name: 'NaN equals NaN (Object.is, not ===)',
          code: 'assert.equal(mod.depsEqual([NaN], [NaN]), true, "Object.is(NaN, NaN) is true — use Object.is");',
        },
        { name: 'mixed deps', code: 'const f = () => {}; assert.equal(mod.depsEqual([1, f], [1, f]), true); assert.equal(mod.depsEqual([1, f], [1, () => {}]), false);' },
      ],
      hints: ['Same code as before works — IF you used Object.is.', 'The NaN test fails with ===; Object.is handles it.'],
      explanation:
        'The function-reference case is the daily-life version: a handler defined inline in the component body is a NEW function each render, so an effect depending on it re-fires every render. That is the problem useCallback exists to solve — it stabilizes the reference so depsEqual (this function!) returns true.',
    }),
    fnEx({
      slug: 'should-run-effect',
      title: 'The full re-run decision',
      prompt: code`
        Export \`shouldRunEffect(prevDeps, nextDeps)\` modeling React's complete decision for one effect:
        - \`nextDeps === null\` (no array passed) → \`true\` (run after every render).
        - \`prevDeps === null\` (first render — nothing to compare) → \`true\`.
        - otherwise → \`true\` only when some position differs (same-length arrays assumed; compare with Object.is).
        Examples: \`shouldRunEffect(null, [1])\` → \`true\`; \`shouldRunEffect([1], [1])\` → \`false\`; \`shouldRunEffect([1], [2])\` → \`true\`; \`shouldRunEffect([], [])\` → \`false\`.
      `,
      fn: 'shouldRunEffect',
      cases: [
        { args: [null, [1]], expect: true },
        { args: [[1], null], expect: true },
        { args: [[1], [1]], expect: false },
        { args: [[1], [2]], expect: true },
        { args: [[], []], expect: false },
        { args: [['a', 1], ['a', 2]], expect: true },
      ],
      difficulty: 2,
      starter: 'export function shouldRunEffect(prevDeps, nextDeps) {\n  // your code here\n}\n',
      solution: code`
        export function shouldRunEffect(prevDeps, nextDeps) {
          if (nextDeps === null || prevDeps === null) return true;
          return !nextDeps.every((v, i) => Object.is(v, prevDeps[i]));
        }
      `,
      hints: [
        'Two null guards first — both mean "must run".',
        'Then: run when NOT all positions are equal.',
      ],
      explanation:
        'Now all three dependency modes are one function: no array → always run; first render → always run; otherwise re-run only on a real change. `[]` falls out of the general rule — every() over an empty array is true, so it never re-runs after mount. No special case needed.',
    }),
    fnEx({
      slug: 'changed-deps',
      title: 'Debug helper: which dep fired?',
      prompt:
        'Export `changedDeps(prev, next)` that returns the array of INDEXES where `prev[i]` and `next[i]` differ (Object.is semantics; same length assumed). `changedDeps([1,"a",true],[1,"b",false])` → `[1,2]`. Great for answering "why did my effect run?".',
      fn: 'changedDeps',
      cases: [
        { args: [[1, 'a', true], [1, 'b', false]], expect: [1, 2] },
        { args: [[1, 2], [1, 2]], expect: [] },
        { args: [[5], [6]], expect: [0] },
      ],
      difficulty: 2,
      starter: 'export function changedDeps(prev, next) {\n  // your code here\n}\n',
      solution: code`
        export function changedDeps(prev, next) {
          const changed = [];
          next.forEach((v, i) => {
            if (!Object.is(v, prev[i])) changed.push(i);
          });
          return changed;
        }
      `,
      hints: ['Walk the indexes, collect the ones where Object.is fails.'],
      explanation:
        'This is a real debugging tool people write as a custom hook (`useWhyDidYouUpdate`): log which dependency index actually changed between renders. Nine times out of ten the culprit index points at an inline object or arrow function.',
    }),
    quiz({
      slug: 'quiz-home-localstorage',
      prompt: 'Where does "persist the settings object to localStorage whenever it changes" belong?',
      options: [
        'In every handler that updates settings',
        'A useEffect with `[settings]` deps',
        'The render body, right after reading the settings',
        'A useMemo over settings that writes the JSON',
      ],
      answer: 1,
      explanation:
        'localStorage is an external system, and "whenever it changes" is a synchronization condition — textbook effect with `[settings]`. Scattering the save across handlers means the one handler someone adds next year will forget it; the effect catches EVERY path that changes the state.',
    }),
    quiz({
      slug: 'quiz-home-analytics',
      prompt: '"Log a `page_view` analytics event once when the screen first appears." Which implementation?',
      options: [
        'useEffect with `[]` deps calling `track("page_view")`',
        'Call `track("page_view")` in the render body',
        'useEffect with no dependency array, which runs only on the first render',
        'In the first button handler the user clicks',
      ],
      answer: 0,
      explanation:
        'Once-per-mount work is `[]`. In the render body it would fire on EVERY render (and during renders React may throw away); with no array, same problem. Note StrictMode will double-fire this in dev — idempotent analytics (or a dev-only dedupe) is the proper response, not removing the array.',
    }),
    quiz({
      slug: 'quiz-home-resize',
      prompt: '"Track the window width in state so the layout can respond." What is the right structure?',
      options: [
        'Read `window.innerWidth` directly in render — no state needed, it re-reads each render',
        'A `[]` effect that adds a resize listener calling `setWidth`, removed in cleanup',
        'An effect with `[width]` that re-reads `window.innerWidth` and calls `setWidth` whenever width changes',
        'A setInterval polling the width every 100ms',
      ],
      answer: 1,
      explanation:
        'Render reads of `window.innerWidth` miss resizes (nothing triggers a re-render), and the `[width]` effect is circular: it only runs after width changes, and nothing changes width. The listener-in-effect is the pattern: subscribe once on mount, push changes into state, unsubscribe on unmount. (Polling works but burns CPU for worse latency.)',
    }),
    quiz({
      slug: 'quiz-two-effects-or-one',
      prompt:
        'One effect currently both (a) subscribes to the chat room from `[roomId]` and (b) sends an analytics event from `[theme]` — so theme changes re-subscribe the chat. What is the fix?',
      options: [
        'Keep one effect with `[roomId, theme]`; it is already correct',
        'Split into two effects: one with `[roomId]`, one with `[theme]`',
        'Remove `theme` from the deps array and keep one effect',
        'Move both into the render body',
      ],
      answer: 1,
      explanation:
        'Effects are grouped by SYNCHRONIZATION CONCERN, not by lifecycle moment. Two unrelated systems → two effects, each with its own minimal deps; now a theme change no longer tears down a chat connection. Removing `theme` from the deps makes the analytics read a stale theme.',
    }),
    fnEx({
      slug: 'classify-code-home',
      title: 'Classify the code home',
      prompt: code`
        Export \`codeHome(description)\` — a rules function for the three homes. Given one of these exact strings, return \`'render'\`, \`'handler'\`, or \`'effect'\`:
        - 'compute the filtered list' → render
        - 'format the title string' → render
        - 'POST the form on submit click' → handler
        - 'show a toast after delete succeeds' → handler
        - 'subscribe to websocket messages' → effect
        - 'sync the document title' → effect
      `,
      fn: 'codeHome',
      cases: [
        { args: ['compute the filtered list'], expect: 'render' },
        { args: ['format the title string'], expect: 'render' },
        { args: ['POST the form on submit click'], expect: 'handler' },
        { args: ['show a toast after delete succeeds'], expect: 'handler' },
        { args: ['subscribe to websocket messages'], expect: 'effect' },
        { args: ['sync the document title'], expect: 'effect' },
      ],
      difficulty: 1,
      starter: 'export function codeHome(description) {\n  // map each case to its home\n}\n',
      solution: code`
        export function codeHome(description) {
          const map = {
            'compute the filtered list': 'render',
            'format the title string': 'render',
            'POST the form on submit click': 'handler',
            'show a toast after delete succeeds': 'handler',
            'subscribe to websocket messages': 'effect',
            'sync the document title': 'effect',
          };
          return map[description];
        }
      `,
      hints: ['A lookup object keyed by the exact strings is fine — the point is the categories.'],
      explanation:
        'The classification itself is the knowledge: derivations → render; interaction-caused side effects → the handler that knows the moment; external-system synchronization → effects. Writing it as a lookup table makes you commit each case to a category explicitly.',
    }),
    fnEx({
      slug: 'deps-for-effect',
      title: 'Choose honest deps',
      prompt: code`
        Export \`depsFor(reads)\` modeling the exhaustive-deps rule: given the array of reactive value names an effect's code reads, return the dependency array — the same names, sorted alphabetically, duplicates removed. Reading nothing returns \`[]\`.
        \`depsFor(['roomId', 'userId', 'roomId'])\` → \`['roomId', 'userId']\`.
      `,
      fn: 'depsFor',
      cases: [
        { args: [['roomId', 'userId', 'roomId']], expect: ['roomId', 'userId'] },
        { args: [[]], expect: [] },
        { args: [['b', 'a']], expect: ['a', 'b'] },
      ],
      difficulty: 1,
      starter: 'export function depsFor(reads) {\n  // your code here\n}\n',
      solution: 'export function depsFor(reads) {\n  return [...new Set(reads)].sort();\n}',
      hints: ['Set for dedupe, spread back to an array, sort.'],
      explanation:
        'The lint rule is exactly this mechanical: the deps array IS the set of reactive values the effect reads — no additions, no omissions, no judgment calls. When the honest array re-runs too often, the fix is restructuring the code (split effects, move values out), never editing the array to lie.',
    }),
    quiz({
      slug: 'quiz-effect-vs-handler-toast',
      prompt:
        '"After a successful save, show a toast." The save happens in `handleSave` (an async handler). Where does the toast go?',
      options: [
        'In `handleSave`, right after `await save()` succeeds',
        'A useEffect watching `saveCount` state incremented by the handler',
        'A useEffect with no deps that checks whether a save just finished',
        'In the render body, whenever the `saved` state is `true`',
      ],
      answer: 0,
      explanation:
        'The toast is a direct consequence of the interaction, and the handler already knows the exact moment of success — `await save()` resolving. The state+effect detour adds indirection and a double-fire risk. (Rendering a BANNER from `saved` state would be fine — that is UI, not an imperative side effect.)',
    }),
    quiz({
      slug: 'quiz-strictmode-double',
      prompt:
        'In development StrictMode, React mounts, unmounts, and remounts each component, so your `[]` effect runs twice. What is this designed to catch?',
      options: [
        'Slow effects, since StrictMode runs every effect twice and doubles their cost in production too',
        'Effects without a cleanup, which double their subscriptions or timers when setup runs twice',
        'Effects that use async functions',
        'Effects that are missing a dependency array, which StrictMode flags by running them a second time',
      ],
      answer: 1,
      explanation:
        'The remount simulates "this component can be set up and torn down at any time". Code that survives it — because every setup has a matching cleanup — is correct; code that double-subscribes reveals a real production bug (the same thing happens on fast route toggles). Fix the cleanup, never suppress the double-run. The remount happens to every effect, with or without a dependency array; it says nothing about which deps you listed. It also runs only in development, so production cost is unchanged.',
    }),
    codeEx({
      slug: 'effects-challenge-scheduler',
      title: 'Challenge: an effect scheduler',
      prompt: code`
        Model a component's effect list across renders. Export \`runEffects(prevState, effects)\`:
        - \`prevState\` is \`null\` on the first render, else the array returned by the previous call (one entry per effect: its last-run deps).
        - \`effects\` is an array of \`{ deps }\` where \`deps\` is an array or \`null\` (no dep array).
        - Return \`{ ran, nextState }\`: \`ran\` = array of effect INDEXES that run this render, \`nextState\` = array of each effect's deps for next time (store the deps as given, including null).
        - Rule per effect (same as shouldRunEffect): run when its deps are null, when there is no previous state, or when any position changed vs the stored deps (Object.is).
        Example: first render, two effects \`[{deps: []}, {deps: [1]}]\` → ran \`[0, 1]\`. Next render with \`[{deps: []}, {deps: [2]}]\` → ran \`[1]\`.
      `,
      difficulty: 3,
      starter: 'export function runEffects(prevState, effects) {\n  // your code here\n}\n',
      solution: code`
        export function runEffects(prevState, effects) {
          const ran = [];
          const nextState = [];
          effects.forEach((e, i) => {
            const prevDeps = prevState === null ? null : prevState[i];
            const run =
              e.deps === null ||
              prevDeps === null ||
              !e.deps.every((v, j) => Object.is(v, prevDeps[j]));
            if (run) ran.push(i);
            nextState.push(e.deps);
          });
          return { ran, nextState };
        }
      `,
      tests: [
        {
          name: 'first render runs everything',
          code: `
            assert.equal(typeof mod.runEffects, 'function', 'export runEffects');
            const r = mod.runEffects(null, [{ deps: [] }, { deps: [1] }, { deps: null }]);
            assert.deepStrictEqual(r.ran, [0, 1, 2]);
            assert.deepStrictEqual(r.nextState, [[], [1], null]);
          `,
        },
        {
          name: 'second render: [] never re-runs, changed dep does, null always does',
          code: `
            const first = mod.runEffects(null, [{ deps: [] }, { deps: [1] }, { deps: null }]);
            const r = mod.runEffects(first.nextState, [{ deps: [] }, { deps: [2] }, { deps: null }]);
            assert.deepStrictEqual(r.ran, [1, 2]);
          `,
        },
        {
          name: 'unchanged deps skip',
          code: `
            const first = mod.runEffects(null, [{ deps: ['a', 5] }]);
            const r = mod.runEffects(first.nextState, [{ deps: ['a', 5] }]);
            assert.deepStrictEqual(r.ran, []);
          `,
        },
        {
          name: 'three renders chain',
          code: `
            let s = mod.runEffects(null, [{ deps: [1] }]).nextState;
            let r = mod.runEffects(s, [{ deps: [1] }]);
            assert.deepStrictEqual(r.ran, []);
            r = mod.runEffects(r.nextState, [{ deps: [9] }]);
            assert.deepStrictEqual(r.ran, [0]);
          `,
        },
      ],
      hints: [
        'Per effect: compute prevDeps (null when prevState is null), apply the shouldRunEffect rule.',
        'nextState just stores this render’s deps verbatim — even null.',
        'Collect indexes with forEach + push.',
      ],
      explanation:
        'You built the bookkeeping React keeps for every component: a stored deps array per effect, refreshed each render, with a three-clause rule deciding what fires. Seeing `[]`, `[x]`, and "no array" fall out of ONE comparison function is the moment dependency arrays stop being folklore and become mechanics.',
    }),
  ]
);
