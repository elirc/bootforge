import { lesson, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import { pureFnEx, ELEMENT_CONVENTION } from './_shared.mjs';

export default lesson(
  'usestate-semantics',
  'useState Semantics: Replace, Batch, Function',
  `
${ELEMENT_CONVENTION}

## What \`setState\` actually does

Three rules explain 90% of useState bugs:

1. **Replace, not merge.** \`setUser({ name: 'Ada' })\` makes the state exactly \`{ name: 'Ada' }\`. Unlike class-component \`this.setState\`, nothing is merged — any field you leave out is gone.
2. **Updates are scheduled, then batched.** Calling \`setCount(count + 1)\` twice in one handler reads the *same* stale \`count\` both times — you get +1, not +2. React re-renders once, after the handler.
3. **Functional updates see the latest value.** \`setCount(prev => prev + 1)\` receives whatever the pending state is, so two of them really do add 2.

### Worked example

\`\`\`js
// count is 0 when the handler fires
function handleClick() {
  setCount(count + 1);          // schedules "set to 0 + 1"
  setCount(count + 1);          // schedules "set to 0 + 1" again — still reads 0!
  setCount(prev => prev + 1);   // schedules "whatever is pending (1) + 1"
}
// after the batch: count === 2
\`\`\`

Line by line: the first two calls close over the render-time value \`count = 0\`, so both schedule "become 1". The third is a **function**, so React calls it with the pending value \`1\` and it returns \`2\`. One re-render happens at the end with \`count === 2\`.

We model this as pure logic: an **updater** is a function \`prev => next\`. You will write updaters and a tiny scheduler that applies a queue of updates the way React does.

### Common mistakes

- Writing \`setCount(count + 1)\` inside intervals/timeouts and wondering why it only moves once (stale closure).
- Spreading nothing: \`setUser({ age: 31 })\` silently deletes \`name\` — replace, not merge.
- Expecting state to change immediately after calling the setter; the new value arrives on the next render.
`,
  [
    quiz({
      slug: 'quiz-replace-not-merge',
      prompt:
        "State is `{ name: 'Ada', age: 36 }`. The handler calls `setUser({ age: 37 })`. What is the state after the re-render?",
      options: [
        "`{ name: 'Ada', age: 37 }`",
        '`{ age: 37 }`',
        "`{ name: 'Ada', age: 36 }`",
        'It throws because `name` is missing',
      ],
      answer: 1,
      explanation:
        'useState REPLACES the state with exactly what you pass — there is no merging. To keep the other fields you must spread them yourself: `setUser(prev => ({ ...prev, age: 37 }))`. (Class `this.setState` merged; the hook does not.)',
    }),
    quiz({
      slug: 'quiz-double-set',
      prompt:
        'Count is 5. A click handler runs:\n```js\nsetCount(count + 1);\nsetCount(count + 1);\n```\nWhat is `count` on the next render?',
      options: ['7', '6', '5', '11'],
      answer: 1,
      explanation:
        'Both calls read the same render-time `count` (5) from the closure, so both schedule "become 6". To actually add twice, pass functions: `setCount(prev => prev + 1)` twice gives 7.',
    }),
    quiz({
      slug: 'quiz-functional-double',
      prompt:
        'Count is 5. A click handler runs:\n```js\nsetCount(prev => prev + 1);\nsetCount(prev => prev + 1);\n```\nWhat is `count` on the next render?',
      options: ['6', '7', '5', '10'],
      answer: 1,
      explanation:
        'Functional updates form a chain: React feeds each updater the result of the previous one. 5 → 6 → 7. This is why "next state depends on current state" should ALWAYS use the `prev =>` form.',
    }),
    quiz({
      slug: 'quiz-stale-interval',
      prompt:
        'This effect runs once (`[]` deps):\n```js\nuseEffect(() => {\n  setInterval(() => setCount(count + 1), 1000);\n}, []);\n```\nStarting from 0, what does `count` do over time?',
      options: [
        'Climbs 0, 1, 2, 3, …',
        'Goes to 1 and stays there',
        'Stays 0 forever',
        'Throws after the first tick',
      ],
      answer: 1,
      explanation:
        'The interval callback closes over the FIRST render\'s `count` (0) forever — a stale closure. Every tick schedules "become 0 + 1". The fix is a functional update, `setCount(prev => prev + 1)`, which never reads the stale variable.',
    }),
    quiz({
      slug: 'quiz-not-immediate',
      prompt:
        "Count is 0. A handler runs:\n```js\nsetCount(1);\nconsole.log(count);\n```\nWhat does the log print?",
      options: ['`1`', '`0`', '`undefined`', 'Nothing — it throws'],
      answer: 1,
      explanation:
        'The setter schedules a re-render; it does not reassign the local variable. `count` in this closure is still the value from the render that created the handler: 0. The new value is only visible in the NEXT render.',
    }),
    outputEx({
      slug: 'output-stale-closure-sim',
      title: 'Predict the output: stale closure in plain JS',
      code: code`
        let state = 0;
        const pending = [];
        function setState(update) {
          pending.push(update);
        }
        // a "handler" that closed over state === 0
        const count = state;
        setState(count + 1);
        setState(count + 1);
        setState((prev) => prev + 1);
        // "commit" the batch the way React does
        for (const u of pending) {
          state = typeof u === 'function' ? u(state) : u;
        }
        console.log(state);
      `,
      difficulty: 2,
      hints: ['Two value-updates both say "become 1". The function then gets the pending 1.'],
      explanation:
        'The two value updates both evaluated `count + 1` with the captured `count = 0`, so each sets state to 1. The functional update receives the pending value 1 and returns 2. Final answer: 2 — exactly the React batching example, in 15 lines of plain JS.',
    }),
    outputEx({
      slug: 'output-batch-order',
      title: 'Predict the output: last write wins',
      code: code`
        let state = 'idle';
        const queue = ['loading', (prev) => prev + '!', 'done'];
        for (const u of queue) {
          state = typeof u === 'function' ? u(state) : u;
        }
        console.log(state);
      `,
      difficulty: 1,
      hints: ['Apply the queue in order: value, function, value.'],
      explanation:
        "Updates apply in order: 'idle' → 'loading' → 'loading!' (the function sees the pending value) → 'done' (a plain value REPLACES whatever was pending). A later plain-value update wipes out everything before it.",
    }),
    ...variants(
      [
        {
          slug: 'updater-increment',
          title: 'Updater: increment',
          fn: 'increment',
          desc: 'is a useState-style updater: it takes the previous count and returns the next count, one higher. `increment(4)` → `5`.',
          cases: [{ args: [4], expect: 5 }, { args: [0], expect: 1 }, { args: [-1], expect: 0 }],
          sol: 'export function increment(prev) {\n  return prev + 1;\n}',
          hint: 'An updater is just prev => next. Return prev + 1.',
          why: 'This exact function is what you pass to `setCount(increment)`. Because React calls it with the PENDING value, stacking several of them in one handler really does add one each — no stale reads possible.',
          d: 1,
        },
        {
          slug: 'updater-increment-by',
          title: 'Updater: increment by a step',
          fn: 'incrementBy',
          desc: 'takes the previous count and a step, and returns the previous count plus the step. `incrementBy(10, 5)` → `15`. (In a component you would partially apply it: `setCount(prev => incrementBy(prev, 5))`.)',
          cases: [{ args: [10, 5], expect: 15 }, { args: [0, -3], expect: -3 }, { args: [7, 0], expect: 7 }],
          sol: 'export function incrementBy(prev, step) {\n  return prev + step;\n}',
          hint: 'Return prev + step.',
          why: 'Updaters can take extra parameters as long as the component closes over them when calling the setter. Keeping the arithmetic in a named, exported function makes the state transition unit-testable without React.',
          d: 1,
        },
        {
          slug: 'updater-decrement-floor',
          title: 'Updater: decrement with a floor',
          fn: 'decrementToZero',
          desc: 'takes the previous count and returns it minus one, but never below 0. `decrementToZero(1)` → `0`, `decrementToZero(0)` → `0`.',
          cases: [{ args: [3], expect: 2 }, { args: [1], expect: 0 }, { args: [0], expect: 0 }],
          sol: 'export function decrementToZero(prev) {\n  return Math.max(0, prev - 1);\n}',
          hint: 'Math.max(0, prev - 1) clamps the result at zero.',
          why: 'Putting the clamp INSIDE the updater means every caller gets the rule for free — the invariant "count is never negative" lives in one place instead of at every call site.',
          d: 1,
        },
        {
          slug: 'updater-toggle',
          title: 'Updater: toggle a boolean',
          fn: 'toggle',
          desc: 'takes the previous boolean and returns its opposite. Used as `setOpen(toggle)`.',
          cases: [{ args: [true], expect: false }, { args: [false], expect: true }],
          sol: 'export function toggle(prev) {\n  return !prev;\n}',
          hint: 'Return the logical NOT of the previous value.',
          why: '`setOpen(!open)` reads the possibly-stale render value; `setOpen(toggle)` always flips the pending value. When events double-fire (a React StrictMode surprise) the functional form stays correct.',
          d: 1,
        },
        {
          slug: 'updater-wizard-step',
          title: 'Updater: next wizard step',
          fn: 'nextStep',
          desc: 'takes the previous step index and the total number of steps, and returns the previous step plus one, clamped to the last valid index (`total - 1`). `nextStep(0, 3)` → `1`, `nextStep(2, 3)` → `2`.',
          cases: [{ args: [0, 3], expect: 1 }, { args: [2, 3], expect: 2 }, { args: [5, 3], expect: 2 }],
          sol: 'export function nextStep(prev, total) {\n  return Math.min(total - 1, prev + 1);\n}',
          nudge: "The last valid index is total - 1; the next step can never go past it.",
          hint: 'Math.min(total - 1, prev + 1).',
          why: 'The last valid index of `total` steps is `total - 1` (zero-based). Clamping in the updater means a double-clicked "Next" button can never walk past the final step — the transition itself is safe, not just the UI around it.',
          d: 2,
        },
        {
          slug: 'updater-accept-draft',
          title: 'Updater: accept a draft under the limit',
          fn: 'acceptDraft',
          desc: 'models a character-limited input: it takes the previous text and a proposed next text plus a max length, and returns the proposed text when its length is within `max`, otherwise the previous text (the keystroke is rejected). `acceptDraft("ab", "abc", 3)` → `"abc"`, `acceptDraft("abc", "abcd", 3)` → `"abc"`.',
          cases: [
            { args: ['ab', 'abc', 3], expect: 'abc' },
            { args: ['abc', 'abcd', 3], expect: 'abc' },
            { args: ['', 'x', 1], expect: 'x' },
          ],
          sol: 'export function acceptDraft(prev, next, max) {\n  return next.length <= max ? next : prev;\n}',
          nudge: "Either the proposed text is accepted whole, or the previous text stays; never cut the text.",
          hint: 'Return next when next.length <= max, otherwise prev.',
          why: 'Returning `prev` unchanged is how an updater says "reject this transition". React even skips the re-render when the returned value is identical (`Object.is`) to the current state — rejection is free.',
          d: 2,
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.title,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}`,
          fn: p.fn,
          cases: p.cases,
          difficulty: p.d,
          starter: `export function ${p.fn}(prev) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'updater-append-factory',
      title: 'Updater factory: append a message',
      prompt:
        'Export `appendMessage(msg)` that RETURNS AN UPDATER: a function taking the previous array of messages and returning a NEW array with `msg` added at the end. The previous array must not be mutated. Usage: `setMessages(appendMessage("hi"))`. Example: `appendMessage("hi")(["a"])` → `["a", "hi"]`.',
      difficulty: 2,
      starter: 'export function appendMessage(msg) {\n  // return an updater: prev => next\n}\n',
      solution: 'export function appendMessage(msg) {\n  return (prev) => [...prev, msg];\n}',
      tests: [
        {
          name: 'appendMessage("hi") returns a function',
          code: "assert.equal(typeof mod.appendMessage, 'function', 'export appendMessage'); assert.equal(typeof mod.appendMessage('hi'), 'function', 'appendMessage(msg) must RETURN an updater function');",
        },
        {
          name: 'appends without mutating',
          code: "const prev = ['a']; const next = mod.appendMessage('hi')(prev); assert.deepStrictEqual(next, ['a', 'hi']); assert.deepStrictEqual(prev, ['a'], 'previous array was mutated'); assert.notStrictEqual(next, prev, 'must return a NEW array');",
        },
        { name: 'works on an empty array', code: "assert.deepStrictEqual(mod.appendMessage('x')([]), ['x']);" },
      ],
      hints: ['Return a function: prev => [...prev, msg].', 'Spread prev into a new array literal, then add msg.'],
      explanation:
        'This is an updater FACTORY — `setMessages(appendMessage(text))`. The factory captures `msg`; the returned updater copies `prev` with spread so the old array is untouched. React compares references to decide whether anything changed, so the new array is essential.',
    }),
    codeEx({
      slug: 'updater-cap-factory',
      title: 'Updater factory: capped increment',
      prompt:
        'Export `incrementUpTo(max)` that returns an updater `prev => next` adding 1 but never exceeding `max`. Example: `incrementUpTo(3)(2)` → `3`, `incrementUpTo(3)(3)` → `3`.',
      difficulty: 2,
      starter: 'export function incrementUpTo(max) {\n  // return an updater\n}\n',
      solution: 'export function incrementUpTo(max) {\n  return (prev) => Math.min(max, prev + 1);\n}',
      tests: [
        {
          name: 'returns an updater',
          code: "assert.equal(typeof mod.incrementUpTo, 'function', 'export incrementUpTo'); assert.equal(typeof mod.incrementUpTo(3), 'function', 'incrementUpTo(max) must return a function');",
        },
        { name: 'increments below the cap', code: 'assert.equal(mod.incrementUpTo(3)(1), 2);' },
        { name: 'clamps at the cap', code: 'assert.equal(mod.incrementUpTo(3)(3), 3); assert.equal(mod.incrementUpTo(5)(9), 5);' },
      ],
      hints: ["The factory takes max and returns a function; that inner function is what setState receives.", 'Return prev => Math.min(max, prev + 1).'],
      explanation:
        'A closure-captured `max` parameterizes the updater. The pattern: configuration goes in the factory arguments, state flows through the returned function. Reducers and middleware use the same shape.',
    }),
    pureFnEx({
      slug: 'merge-patch',
      title: 'Replace vs merge: write the merge yourself',
      prompt:
        "Export `mergeState(prev, patch)` that returns a NEW object with the patch's fields layered over the previous fields (what class setState did automatically). Neither input may be mutated. `mergeState({a:1,b:2},{b:3})` → `{a:1,b:3}`.",
      fn: 'mergeState',
      cases: [
        { args: [{ name: 'Ada', age: 36 }, { age: 37 }], expect: { name: 'Ada', age: 37 }, freshRef: 0 },
        { args: [{ a: 1 }, {}], expect: { a: 1 }, freshRef: 0 },
        { args: [{}, { x: 9 }], expect: { x: 9 }, freshRef: 1 },
      ],
      starter: 'export function mergeState(prev, patch) {\n  // your code here\n}\n',
      solution: 'export function mergeState(prev, patch) {\n  return { ...prev, ...patch };\n}',
      hints: ['Spread prev first, then patch, into a new object literal.', 'Later spreads win: { ...prev, ...patch }.'],
      explanation:
        'Spread order is the rule: later spreads win, so `{ ...prev, ...patch }` keeps old fields and overwrites patched ones. Because useState replaces, you write this merge explicitly — usually inline as `setUser(prev => ({ ...prev, ...patch }))`.',
    }),
    pureFnEx({
      slug: 'set-field',
      title: 'Updater: set one form field',
      prompt:
        'Export `setField(prev, field, value)` that returns a NEW object identical to `prev` except that `field` (a string key) now holds `value`. `prev` must not be mutated. `setField({email:""}, "email", "a@b.c")` → `{email:"a@b.c"}`.',
      fn: 'setField',
      cases: [
        { args: [{ email: '', pw: '' }, 'email', 'a@b.c'], expect: { email: 'a@b.c', pw: '' }, freshRef: 0 },
        { args: [{ qty: 1 }, 'qty', 5], expect: { qty: 5 }, freshRef: 0 },
        { args: [{ a: 1 }, 'b', 2], expect: { a: 1, b: 2 }, freshRef: 0 },
      ],
      starter: 'export function setField(prev, field, value) {\n  // your code here\n}\n',
      solution: 'export function setField(prev, field, value) {\n  return { ...prev, [field]: value };\n}',
      hints: ['Spread prev into a new object and use a computed key: [field]: value.', "return { ...prev, [field]: value };"],
      explanation:
        'The computed-property syntax `[field]: value` lets one generic updater serve every input in a form. This single function replaces a dozen hand-written `setEmail`/`setPassword` handlers — the standard controlled-form pattern.',
    }),
    quiz({
      slug: 'quiz-lazy-init',
      prompt:
        'What is the difference between `useState(buildBigList())` and `useState(() => buildBigList())`?',
      options: [
        'None — they are equivalent',
        'The first calls `buildBigList` on every render; the second only once',
        'The second stores the function itself in state instead of the list it builds',
        'The first is a syntax error',
      ],
      answer: 1,
      explanation:
        'Arguments are evaluated before the call, so `useState(buildBigList())` recomputes the list every render and throws the result away after the first. Passing the function itself (a lazy initializer) lets React call it exactly once. (To store a function IN state you would need `useState(() => fn)`.)',
    }),
    fnEx({
      slug: 'resolve-update',
      title: 'Resolve one update, React-style',
      prompt:
        'Export `resolveUpdate(current, update)` that models how React interprets one setState argument: if `update` is a function, return `update(current)`; otherwise return `update` itself. (Tests only pass values here; the function case is covered in the challenge.) `resolveUpdate(5, 9)` → `9`.',
      fn: 'resolveUpdate',
      cases: [
        { args: [5, 9], expect: 9 },
        { args: ['idle', 'loading'], expect: 'loading' },
        { args: [0, 0], expect: 0 },
      ],
      difficulty: 2,
      starter: 'export function resolveUpdate(current, update) {\n  // your code here\n}\n',
      solution: "export function resolveUpdate(current, update) {\n  return typeof update === 'function' ? update(current) : update;\n}",
      hints: ["Check `typeof update === 'function'`.", 'Function → call it with current; anything else → return as-is.'],
      explanation:
        "This one ternary IS the useState contract: a function argument is treated as a transition from the current value; anything else replaces the value outright. (It is also why you cannot naively store a function in state — React would call it.)",
    }),
    ...variants(
      [
        {
          slug: 'updater-cycle-theme',
          title: 'Updater: cycle through themes',
          fn: 'cycleTheme',
          desc: "cycles the theme: 'light' → 'dark' → 'system' → 'light' → … Any value outside the cycle returns 'light'.",
          cases: [
            { args: ['light'], expect: 'dark' },
            { args: ['dark'], expect: 'system' },
            { args: ['system'], expect: 'light' },
            { args: ['neon'], expect: 'light' },
          ],
          sol: code`
            export function cycleTheme(prev) {
              if (prev === 'light') return 'dark';
              if (prev === 'dark') return 'system';
              return 'light';
            }
          `,
          hint: "Three-way branch — or find prev's index in an array and take (i + 1) % 3.",
          hint2: "const order = ['light', 'dark', 'system']; const i = order.indexOf(prev); return i === -1 ? 'light' : order[(i + 1) % 3];",
          why: 'Cycling is a transition that MUST read the previous value, so it has to be a functional update: `setTheme(cycleTheme)`. Writing `setTheme(theme === "light" ? ... )` inline at three call sites is how the cycle order drifts apart.',
          d: 2,
        },
        {
          slug: 'updater-mark-seen',
          title: 'Updater: clear the unread badge',
          fn: 'markAllSeen',
          desc: "takes the previous notifications state `{ unread, lastSeenId }` plus a `latestId`, and returns a new object with `unread: 0` and `lastSeenId: latestId`. `markAllSeen({unread:4,lastSeenId:7}, 11)` → `{unread:0,lastSeenId:11}`.",
          cases: [
            { args: [{ unread: 4, lastSeenId: 7 }, 11], expect: { unread: 0, lastSeenId: 11 } },
            { args: [{ unread: 0, lastSeenId: 2 }, 2], expect: { unread: 0, lastSeenId: 2 } },
            { args: [{ unread: 0, lastSeenId: 3 }, 3], expect: {"unread":0,"lastSeenId":3}, label: "already seen: same values, new object" },
          ],
          sol: 'export function markAllSeen(prev, latestId) {\n  return { ...prev, unread: 0, lastSeenId: latestId };\n}',
          hint: 'Spread prev, then overwrite the two fields.',
          hint2: "return { ...prev, unread: 0, lastSeenId: latestId };",
          why: 'Even when you overwrite every current field, keep the spread: the day a third field joins this state object, this updater keeps working instead of silently deleting it — the replace-not-merge lesson, applied defensively.',
          d: 2,
        },
        {
          slug: 'updater-add-points',
          title: 'Updater: add points with a level-up',
          fn: 'addPoints',
          desc: 'takes the previous `{ level, points }` and earned points; returns a new object where points accumulate, and every full 100 points converts into +1 level with the remainder kept (e.g. `{level:1,points:80}` + 50 → `{level:2,points:30}`).',
          cases: [
            { args: [{ level: 1, points: 80 }, 50], expect: { level: 2, points: 30 } },
            { args: [{ level: 3, points: 10 }, 20], expect: { level: 3, points: 30 } },
            { args: [{ level: 1, points: 0 }, 250], expect: { level: 3, points: 50 } },
          ],
          sol: code`
            export function addPoints(prev, earned) {
              const total = prev.points + earned;
              return {
                level: prev.level + Math.floor(total / 100),
                points: total % 100,
              };
            }
          `,
          nudge: "Add the earned points first, then convert whole hundreds into levels.",
          hint: 'total = points + earned; levels gained = Math.floor(total / 100); leftover = total % 100.',
          why: 'Two fields that must change TOGETHER (level and points) are one state object with one updater — splitting them into two useState calls would let a render see "leveled up but points not yet reset".',
          d: 2,
        },
        {
          slug: 'updater-push-recent',
          title: 'Updater: bounded recent-searches list',
          fn: 'pushRecent',
          desc: 'takes the previous array of recent searches and a new term: returns a new array with the term at the FRONT, any existing copy of it removed, and at most 3 entries total. `pushRecent(["a","b","c"], "d")` → `["d","a","b"]`; `pushRecent(["a","b"], "b")` → `["b","a"]`.',
          cases: [
            { args: [['a', 'b', 'c'], 'd'], expect: ['d', 'a', 'b'] },
            { args: [['a', 'b'], 'b'], expect: ['b', 'a'] },
            { args: [[], 'x'], expect: ['x'] },
          ],
          sol: code`
            export function pushRecent(prev, term) {
              return [term, ...prev.filter((t) => t !== term)].slice(0, 3);
            }
          `,
          nudge: "A repeated term moves to the front instead of appearing twice, and the list never grows past three.",
          hint: 'filter the term out, spread it to the front, slice(0, 3).',
          why: 'Three catalog moves fused: dedupe (filter), prepend (spread), cap (slice) — all non-mutating, so the whole policy is one readable expression. Every "recent items" dropdown you have ever seen runs this updater.',
          d: 2,
        },
        {
          slug: 'updater-toggle-selection',
          title: 'Updater: single-or-none selection',
          fn: 'toggleSelection',
          desc: 'models clicking a row that selects it, or deselects when it was already selected: takes the previously selected id (or null) and the clicked id, returns the clicked id — or null when they match. `toggleSelection(null, 3)` → `3`; `toggleSelection(3, 3)` → `null`.',
          cases: [
            { args: [null, 3], expect: 3 },
            { args: [3, 3], expect: null },
            { args: [3, 5], expect: 5 },
          ],
          sol: 'export function toggleSelection(prevId, clickedId) {\n  return prevId === clickedId ? null : clickedId;\n}',
          hint: 'One ternary comparing the two ids.',
          hint2: "return prev === clickedId ? null : clickedId;",
          why: 'Selection state is just "the selected id or null" — not a parallel array of booleans. A single comparison implements select, switch, and deselect at once, and the state cannot contain two selected rows by construction.',
          d: 2,
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.title,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}`,
          fn: p.fn,
          cases: p.cases,
          difficulty: p.d,
          starter: `export function ${p.fn}(prev) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'apply-updaters',
      title: 'Apply a chain of updaters',
      prompt:
        'Export `applyUpdaters(initial, updaters)` where `updaters` is an array of functions `prev => next`. Apply them left to right, starting from `initial`, and return the final value. `applyUpdaters(0, [x => x + 1, x => x * 10])` → `10`.',
      difficulty: 2,
      starter: 'export function applyUpdaters(initial, updaters) {\n  // your code here\n}\n',
      solution: 'export function applyUpdaters(initial, updaters) {\n  return updaters.reduce((state, u) => u(state), initial);\n}',
      tests: [
        {
          name: 'chains left to right',
          code: "assert.equal(typeof mod.applyUpdaters, 'function', 'export applyUpdaters'); assert.equal(mod.applyUpdaters(0, [(x) => x + 1, (x) => x * 10]), 10);",
        },
        { name: 'order matters', code: 'assert.equal(mod.applyUpdaters(0, [(x) => x * 10, (x) => x + 1]), 1);' },
        { name: 'empty chain returns initial', code: 'assert.equal(mod.applyUpdaters(42, []), 42);' },
        {
          name: 'three functional increments add three',
          code: 'const inc = (p) => p + 1; assert.equal(mod.applyUpdaters(5, [inc, inc, inc]), 8);',
        },
      ],
      hints: ['This is a fold: reduce over the updaters.', 'reduce((state, u) => u(state), initial).'],
      explanation:
        'Each updater receives the output of the one before it — exactly how React drains its update queue. `reduce` expresses "thread a value through a list of transformations" in one line, and the empty-array case falls out for free (reduce returns the seed).',
    }),
    codeEx({
      slug: 'simulate-batch-challenge',
      title: 'Challenge: simulate the React update queue',
      prompt: code`
        Export \`simulateBatch(initial, updates)\` that models how React commits one batch:
        - \`updates\` is an array whose entries are either plain VALUES or updater FUNCTIONS.
        - Walk the array in order, keeping a pending state that starts at \`initial\`:
          a function entry becomes \`pending = fn(pending)\`; any other entry becomes \`pending = entry\`.
        - Return \`{ state, renders }\` where \`state\` is the final value and \`renders\` is \`1\`
          when at least one update changed the pending state at some point, else \`0\`
          (React skips the re-render when nothing ever changed — compare with \`Object.is\` after each step).

        Examples: \`simulateBatch(0, [1, p => p + 1])\` → \`{ state: 2, renders: 1 }\`;
        \`simulateBatch(5, [5, p => p])\` → \`{ state: 5, renders: 0 }\`.
      `,
      difficulty: 3,
      starter: 'export function simulateBatch(initial, updates) {\n  // your code here\n}\n',
      solution: code`
        export function simulateBatch(initial, updates) {
          let pending = initial;
          let changed = false;
          for (const u of updates) {
            const next = typeof u === 'function' ? u(pending) : u;
            if (!Object.is(next, pending)) changed = true;
            pending = next;
          }
          return { state: pending, renders: changed ? 1 : 0 };
        }
      `,
      tests: [
        {
          name: 'value then functional update',
          code: "assert.equal(typeof mod.simulateBatch, 'function', 'export simulateBatch'); assert.deepStrictEqual(mod.simulateBatch(0, [1, (p) => p + 1]), { state: 2, renders: 1 });",
        },
        {
          name: 'stale double-set only adds once',
          code: 'const count = 5; assert.deepStrictEqual(mod.simulateBatch(5, [count + 1, count + 1]), { state: 6, renders: 1 });',
        },
        {
          name: 'no-op batch skips the render',
          code: 'assert.deepStrictEqual(mod.simulateBatch(5, [5, (p) => p]), { state: 5, renders: 0 });',
        },
        {
          name: 'change then change back still renders',
          code: 'assert.deepStrictEqual(mod.simulateBatch(1, [2, (p) => p - 1]), { state: 1, renders: 1 });',
        },
        { name: 'empty batch', code: "assert.deepStrictEqual(mod.simulateBatch('x', []), { state: 'x', renders: 0 });" },
      ],
      hints: [
        'Loop over updates keeping `pending`; resolve each entry like resolveUpdate did.',
        'Track a boolean `changed`; set it whenever Object.is(next, pending) is false BEFORE assigning.',
        'A batch that changed and changed back still renders — the flag latches on, it never resets.',
      ],
      explanation:
        'You just rebuilt the useState commit loop: resolve each update against the pending value (functions see the chain, values replace it), and render only if some step produced a different value under `Object.is`. The "changed then changed back" test is the subtle part — React bails out only when NOTHING ever differed, which is why the flag latches rather than comparing first-to-last.',
    }),
  ]
);
