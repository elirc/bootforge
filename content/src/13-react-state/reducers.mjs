import { lesson, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import { pureFnEx } from './_shared.mjs';
import { reducerExtras } from './w16-key-ideas.mjs';

export default lesson(
  'reducers',
  'Thinking in Reducers (useReducer)',
  `
## One function, every transition

When several updates touch the same state — add to cart, remove, change quantity, clear — scattering them across handlers breeds bugs. \`useReducer\` centralizes them:

\`\`\`js
const [state, dispatch] = useReducer(reducer, initialState);
dispatch({ type: 'ADD_ITEM', id: 'sku1' });
\`\`\`

A **reducer** is a pure function \`(state, action) => nextState\`:

- An **action** is a plain object describing *what happened*: \`{ type: 'ADD_ITEM', id: 'sku1' }\`. The \`type\` string discriminates; the other fields are the payload.
- The reducer **never mutates** \`state\` — it returns a new one using last lesson's catalog.
- **Unknown action types return \`state\` unchanged.** A reducer must never explode or drop state because a typo'd action arrived.

### Worked example

\`\`\`js
function counterReducer(state, action) {
  switch (action.type) {
    case 'INCREMENT': return { count: state.count + 1 };
    case 'SET':       return { count: action.value };
    case 'RESET':     return { count: 0 };
    default:          return state;
  }
}
\`\`\`

Line by line: the \`switch\` dispatches on \`action.type\`. Each case returns a **new state object** built from the old state and the action payload. The \`default\` arm is the safety net — same state back, no re-render.

**Action creators** are small functions that build the action objects (\`setValue(5)\` → \`{ type: 'SET', value: 5 }\`), so the shape lives in one place instead of at every dispatch site.

### Common mistakes

- Mutating state in a case then \`return state\` — same reference, React bails out, UI freezes.
- Throwing on unknown actions (return \`state\` instead).
- Fat actions that contain the next state. Actions describe the *event*; the reducer owns the *logic*.
`,
  [
    quiz({
      slug: 'quiz-reducer-signature',
      prompt: 'What is the correct signature and contract of a reducer?',
      options: [
        '`(action, state) => void` — it applies the action by mutating state',
        '`(state, action) => nextState` — pure, no mutation, returns the next state',
        '`(state) => action` — it derives actions from state',
        '`(dispatch, state) => nextState` — it calls dispatch recursively',
      ],
      answer: 1,
      explanation:
        'A reducer takes the current state and one action and RETURNS the next state. Pure means: no mutation of inputs, no side effects (no fetch, no timers, no random), same inputs → same output. That purity is what makes reducers trivially unit-testable.',
    }),
    quiz({
      slug: 'quiz-unknown-action',
      prompt: 'A reducer receives an action whose `type` it does not recognize. What should it do?',
      options: [
        'Throw an error so the bug is caught',
        'Return `undefined` to signal "no change"',
        'Return the current `state` unchanged',
        'Return a fresh copy of `state` to be safe',
      ],
      answer: 2,
      explanation:
        'Return the same `state` reference: React sees no change and skips the re-render. Returning `undefined` would DESTROY the state, and a needless fresh copy forces a pointless re-render. (Throwing is a style some teams use in dev, but the convention — and what these exercises require — is pass-through.)',
    }),
    outputEx({
      slug: 'output-dispatch-trace',
      title: 'Predict the output: a dispatch trace',
      code: code`
        function reducer(state, action) {
          switch (action.type) {
            case 'ADD': return state + action.amount;
            case 'RESET': return 0;
            default: return state;
          }
        }
        let state = 10;
        for (const action of [
          { type: 'ADD', amount: 5 },
          { type: 'UNDO' },
          { type: 'RESET' },
          { type: 'ADD', amount: 2 },
        ]) {
          state = reducer(state, action);
          console.log(state);
        }
      `,
      difficulty: 1,
      hints: ['UNDO is not a case the reducer knows — what does default do?'],
      explanation:
        'ADD 5 → 15. UNDO hits the default arm, so state stays 15 (printed again). RESET → 0. ADD 2 → 2. Dispatching is just repeatedly folding actions through the reducer — which is why the whole history of a UI can be replayed from its action log.',
    }),
    ...variants(
      [
        {
          slug: 'action-add-item',
          fn: 'addItem',
          desc: "is an ACTION CREATOR: `addItem('sku1', 2)` returns the plain action object `{ type: 'ADD_ITEM', id: 'sku1', qty: 2 }`.",
          cases: [
            { args: ['sku1', 2], expect: { type: 'ADD_ITEM', id: 'sku1', qty: 2 } },
            { args: ['b', 1], expect: { type: 'ADD_ITEM', id: 'b', qty: 1 } },
          ],
          sol: "export function addItem(id, qty) {\n  return { type: 'ADD_ITEM', id, qty };\n}",
          hint: "Return an object literal with a fixed type string plus the two payload fields.",
          why: "Action creators centralize the action's shape: every dispatch site calls `dispatch(addItem(id, qty))` and can never misspell `'ADD_ITEM'` or forget a field. They are plain functions returning plain objects — nothing magical.",
        },
        {
          slug: 'action-remove-item',
          fn: 'removeItem',
          desc: "is an action creator: `removeItem('sku1')` returns `{ type: 'REMOVE_ITEM', id: 'sku1' }`.",
          cases: [
            { args: ['sku1'], expect: { type: 'REMOVE_ITEM', id: 'sku1' } },
            { args: ['x'], expect: { type: 'REMOVE_ITEM', id: 'x' } },
          ],
          sol: "export function removeItem(id) {\n  return { type: 'REMOVE_ITEM', id };\n}",
          hint: 'One fixed type string, one payload field.',
          why: 'Shorthand property syntax (`{ type: ..., id }`) keeps creators one-liners. When the reducer and the creators agree on shapes, the action vocabulary becomes a typed protocol between UI and state.',
        },
        {
          slug: 'action-set-qty',
          fn: 'setQty',
          desc: "is an action creator: `setQty('sku1', 5)` returns `{ type: 'SET_QTY', id: 'sku1', qty: 5 }`.",
          cases: [
            { args: ['sku1', 5], expect: { type: 'SET_QTY', id: 'sku1', qty: 5 } },
            { args: ['a', 0], expect: { type: 'SET_QTY', id: 'a', qty: 0 } },
          ],
          sol: "export function setQty(id, qty) {\n  return { type: 'SET_QTY', id, qty };\n}",
          hint: 'Same pattern: fixed type, two payload fields.',
          why: 'Note what is NOT in the action: the new cart. Actions carry the minimal facts of the event (which line, what quantity); computing the resulting state is the reducer’s job. Keeping that split is what makes action logs replayable.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: `Action creator: ${p.fn}`,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 1,
          starter: `export function ${p.fn}(/* ... */) {\n  // return the action object\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    pureFnEx({
      slug: 'cart-add',
      title: 'Cart reducer: ADD_ITEM',
      prompt: code`
        The cart state is an array of lines \`{ id, qty }\`. Export \`cartReducer(state, action)\` handling ONE action for now:
        - \`{ type: 'ADD_ITEM', id, qty }\`: if a line with that id exists, return a new array where that line's qty is increased by \`action.qty\` (new object); otherwise append \`{ id, qty }\`.
        - Any other action type: return \`state\` unchanged.
        No mutation.
      `,
      fn: 'cartReducer',
      cases: [
        {
          args: [[], { type: 'ADD_ITEM', id: 'a', qty: 2 }],
          expect: [{ id: 'a', qty: 2 }],
          freshRef: 0,
        },
        {
          args: [[{ id: 'a', qty: 1 }], { type: 'ADD_ITEM', id: 'a', qty: 2 }],
          expect: [{ id: 'a', qty: 3 }],
          freshRef: 0,
        },
        {
          args: [[{ id: 'a', qty: 1 }], { type: 'ADD_ITEM', id: 'b', qty: 1 }],
          expect: [{ id: 'a', qty: 1 }, { id: 'b', qty: 1 }],
          freshRef: 0,
        },
      ],
      difficulty: 2,
      starter: "export function cartReducer(state, action) {\n  // handle ADD_ITEM; default: return state\n}\n",
      solution: code`
        export function cartReducer(state, action) {
          switch (action.type) {
            case 'ADD_ITEM': {
              const exists = state.some((l) => l.id === action.id);
              if (!exists) return [...state, { id: action.id, qty: action.qty }];
              return state.map((l) => (l.id === action.id ? { ...l, qty: l.qty + action.qty } : l));
            }
            default:
              return state;
          }
        }
      `,
      hints: [
        'This is the upsert from last lesson, driven by action fields.',
        'some() to detect the existing line, then map+spread or spread-append.',
      ],
      explanation:
        'A reducer case is just an immutable update selected by `action.type` and parameterized by the action payload. The braces around the case body let you declare `const exists` without leaking across cases — a habit worth keeping in every switch-reducer.',
    }),
    pureFnEx({
      slug: 'cart-full',
      title: 'Cart reducer: the full action union',
      prompt: code`
        Export \`cartReducer(state, action)\` (state: array of \`{ id, qty }\`) handling the FULL union:
        - \`{ type: 'ADD_ITEM', id, qty }\` — upsert as before (existing line: qty + action.qty; else append).
        - \`{ type: 'REMOVE_ITEM', id }\` — drop the line.
        - \`{ type: 'SET_QTY', id, qty }\` — set the line's qty to exactly \`action.qty\`; if qty is 0 or less, REMOVE the line instead.
        - \`{ type: 'CLEAR' }\` — empty cart.
        - anything else — return \`state\` unchanged.
        No mutation anywhere.
      `,
      fn: 'cartReducer',
      cases: [
        {
          args: [[{ id: 'a', qty: 1 }], { type: 'ADD_ITEM', id: 'a', qty: 1 }],
          expect: [{ id: 'a', qty: 2 }],
          freshRef: 0,
        },
        {
          args: [[{ id: 'a', qty: 1 }, { id: 'b', qty: 2 }], { type: 'REMOVE_ITEM', id: 'a' }],
          expect: [{ id: 'b', qty: 2 }],
          freshRef: 0,
        },
        {
          args: [[{ id: 'a', qty: 1 }], { type: 'SET_QTY', id: 'a', qty: 5 }],
          expect: [{ id: 'a', qty: 5 }],
          freshRef: 0,
        },
        {
          args: [[{ id: 'a', qty: 3 }], { type: 'SET_QTY', id: 'a', qty: 0 }],
          expect: [],
          freshRef: 0,
        },
        { args: [[{ id: 'a', qty: 1 }], { type: 'CLEAR' }], expect: [], freshRef: 0 },
        { args: [[{ id: 'a', qty: 1 }], { type: 'NONSENSE' }], expect: [{ id: 'a', qty: 1 }] },
      ],
      difficulty: 2,
      starter: code`
        export function cartReducer(state, action) {
          switch (action.type) {
            // your cases here
            default:
              return state;
          }
        }
      `,
      solution: code`
        export function cartReducer(state, action) {
          switch (action.type) {
            case 'ADD_ITEM': {
              const exists = state.some((l) => l.id === action.id);
              if (!exists) return [...state, { id: action.id, qty: action.qty }];
              return state.map((l) => (l.id === action.id ? { ...l, qty: l.qty + action.qty } : l));
            }
            case 'REMOVE_ITEM':
              return state.filter((l) => l.id !== action.id);
            case 'SET_QTY': {
              if (action.qty <= 0) return state.filter((l) => l.id !== action.id);
              return state.map((l) => (l.id === action.id ? { ...l, qty: action.qty } : l));
            }
            case 'CLEAR':
              return [];
            default:
              return state;
          }
        }
      `,
      hints: [
        'One case per action type; each body is a one- or two-line catalog move.',
        'SET_QTY with qty <= 0 is business logic INSIDE the reducer: reuse the REMOVE logic (filter).',
      ],
      explanation:
        'The whole cart domain now lives in one pure function: every rule (upsert, remove, the "qty 0 means remove" policy) is here and nowhere else. Handlers shrink to `dispatch(setQty(id, n))`, and the policy is testable with plain asserts — no component rendering required.',
    }),
    pureFnEx({
      slug: 'wizard-reducer',
      title: 'Form wizard reducer',
      prompt: code`
        A checkout wizard's state is \`{ step, data }\` where \`step\` is 0..2 and \`data\` is an object of collected fields.
        Export \`wizardReducer(state, action)\`:
        - \`{ type: 'NEXT' }\` — step + 1, clamped to 2.
        - \`{ type: 'BACK' }\` — step - 1, clamped to 0.
        - \`{ type: 'SET_FIELD', field, value }\` — merge \`{ [field]: value }\` into \`data\` (new object), step unchanged.
        - \`{ type: 'RESET' }\` — return \`{ step: 0, data: {} }\`.
        - unknown — return \`state\`.
        No mutation.
      `,
      fn: 'wizardReducer',
      cases: [
        { args: [{ step: 0, data: {} }, { type: 'NEXT' }], expect: { step: 1, data: {} }, freshRef: 0 },
        { args: [{ step: 2, data: {} }, { type: 'NEXT' }], expect: { step: 2, data: {} } },
        { args: [{ step: 0, data: {} }, { type: 'BACK' }], expect: { step: 0, data: {} } },
        {
          args: [{ step: 1, data: { name: 'Ada' } }, { type: 'SET_FIELD', field: 'email', value: 'a@b.c' }],
          expect: { step: 1, data: { name: 'Ada', email: 'a@b.c' } },
          freshRef: 0,
        },
        {
          args: [{ step: 2, data: { name: 'Ada' } }, { type: 'RESET' }],
          expect: { step: 0, data: {} },
          freshRef: 0,
        },
        { args: [{ step: 1, data: {} }, { type: 'TELEPORT' }], expect: { step: 1, data: {} } },
      ],
      difficulty: 2,
      starter: 'export function wizardReducer(state, action) {\n  // your code here\n}\n',
      solution: code`
        export function wizardReducer(state, action) {
          switch (action.type) {
            case 'NEXT':
              return { ...state, step: Math.min(2, state.step + 1) };
            case 'BACK':
              return { ...state, step: Math.max(0, state.step - 1) };
            case 'SET_FIELD':
              return { ...state, data: { ...state.data, [action.field]: action.value } };
            case 'RESET':
              return { step: 0, data: {} };
            default:
              return state;
          }
        }
      `,
      hints: [
        'NEXT/BACK are clamped arithmetic on step; spread the rest of state.',
        'SET_FIELD needs two spreads: state AND data (nested update).',
      ],
      explanation:
        'Two shapes of state (a number and a nested object) in one reducer: clamping lives in NEXT/BACK, the nested double-spread in SET_FIELD, and RESET just returns the canonical initial state literal. Wizards are the textbook useReducer case — many related transitions over one small object.',
    }),
    fnEx({
      slug: 'init-state',
      title: 'Lazy init for useReducer',
      prompt:
        "useReducer's third argument is an `init` function: `useReducer(reducer, savedIds, init)` computes the initial state from an argument ONCE. Export `init(savedIds)` that takes an array of ids and returns the cart state `[{ id, qty: 1 }, ...]` — one line per saved id, each with qty 1. `init(['a','b'])` → `[{id:'a',qty:1},{id:'b',qty:1}]`.",
      fn: 'init',
      cases: [
        { args: [['a', 'b']], expect: [{ id: 'a', qty: 1 }, { id: 'b', qty: 1 }] },
        { args: [[]], expect: [] },
        { args: [['z']], expect: [{ id: 'z', qty: 1 }] },
      ],
      difficulty: 2,
      starter: 'export function init(savedIds) {\n  // your code here\n}\n',
      solution: 'export function init(savedIds) {\n  return savedIds.map((id) => ({ id, qty: 1 }));\n}',
      hints: ["init receives the saved ids and must return the whole initial state: one cart line per id.", 'map each id to an object. Wrap the object literal in parentheses: (id) => ({ id, qty: 1 }).'],
      explanation:
        'The init function converts raw persisted data (ids from localStorage, a server snapshot) into real state shape, and React calls it exactly once. The parentheses around the object literal matter: without them the arrow body `{ id, qty: 1 }` parses as a block, not an object.',
    }),
    quiz({
      slug: 'quiz-mutate-return-state',
      prompt:
        "A reducer case does:\n```js\ncase 'TOGGLE':\n  state.open = !state.open;\n  return state;\n```\nThe state really does change in memory. What does the user see?",
      options: [
        'The UI updates normally',
        'The UI does not update: React sees the same reference',
        'React throws "mutation detected" and the component unmounts with an error',
        'The UI updates but one render late',
      ],
      answer: 1,
      explanation:
        'React compares the returned reference with the previous one; they are identical, so it skips the re-render. The in-memory object silently changed, so the NEXT unrelated update suddenly shows the flipped value — the "UI is one step behind" bug. (Option 4 describes a symptom you may see later, but the direct answer is: no update happens.)',
    }),
    codeEx({
      slug: 'fix-broken-reducer',
      title: 'Fix the broken reducer',
      prompt: code`
        This todo reducer has two classic bugs:
        1. \`ADD\` mutates the state array with push.
        2. Unknown actions return \`undefined\` (falls off the end of the switch).
        Fix both. Behavior: \`{ type: 'ADD', todo }\` appends the todo immutably; \`{ type: 'REMOVE', id }\` filters by id; anything else returns the state unchanged.
      `,
      difficulty: 2,
      starter: code`
        export function todoReducer(state, action) {
          switch (action.type) {
            case 'ADD':
              state.push(action.todo);   // bug 1
              return state;
            case 'REMOVE':
              return state.filter((t) => t.id !== action.id);
          }
          // bug 2: falls through, returns undefined
        }
      `,
      solution: code`
        export function todoReducer(state, action) {
          switch (action.type) {
            case 'ADD':
              return [...state, action.todo];
            case 'REMOVE':
              return state.filter((t) => t.id !== action.id);
            default:
              return state;
          }
        }
      `,
      tests: [
        {
          name: 'ADD appends without mutating',
          code: "assert.equal(typeof mod.todoReducer, 'function', 'export todoReducer'); const s = [{ id: 1 }]; const next = mod.todoReducer(s, { type: 'ADD', todo: { id: 2 } }); assert.deepStrictEqual(next, [{ id: 1 }, { id: 2 }]); assert.deepStrictEqual(s, [{ id: 1 }], 'ADD mutated the state'); assert.notStrictEqual(next, s, 'ADD must return a new array');",
        },
        {
          name: 'REMOVE filters by id',
          code: "assert.deepStrictEqual(mod.todoReducer([{ id: 1 }, { id: 2 }], { type: 'REMOVE', id: 1 }), [{ id: 2 }]);",
        },
        {
          name: 'unknown action returns the SAME state',
          code: "const s = [{ id: 1 }]; assert.strictEqual(mod.todoReducer(s, { type: 'WAT' }), s, 'unknown actions must return state itself, not undefined or a copy');",
        },
      ],
      hints: [
        'push → spread-append.',
        'Add a default arm that returns state.',
      ],
      explanation:
        'Both bugs are silent at first: the mutation bug "works" until React bails out of a render, and the missing default only bites when an unexpected action arrives and wipes state to `undefined`. The strictEqual test pins the exact contract: unknown action → the very same reference back.',
    }),
    codeEx({
      slug: 'run-actions',
      title: 'Replay an action log',
      prompt:
        'Export `runActions(reducer, initial, actions)` that folds an array of actions through a reducer, returning the final state. `runActions(r, 0, [a1, a2])` is `r(r(0, a1), a2)`. Also return the initial state untouched for an empty log.',
      difficulty: 2,
      starter: 'export function runActions(reducer, initial, actions) {\n  // your code here\n}\n',
      solution: 'export function runActions(reducer, initial, actions) {\n  return actions.reduce(reducer, initial);\n}',
      tests: [
        {
          name: 'folds actions through the reducer',
          code: `
            assert.equal(typeof mod.runActions, 'function', 'export runActions');
            const r = (s, a) => (a.type === 'ADD' ? s + a.n : s);
            assert.equal(mod.runActions(r, 0, [{ type: 'ADD', n: 2 }, { type: 'SKIP' }, { type: 'ADD', n: 3 }]), 5);
          `,
        },
        {
          name: 'empty log returns initial',
          code: 'const r = (s) => s + 1; assert.equal(mod.runActions(r, 42, []), 42);',
        },
        {
          name: 'order is left to right',
          code: `
            const r = (s, a) => (a.type === 'SET' ? a.v : s + '');
            assert.equal(mod.runActions(r, 'x', [{ type: 'SET', v: 'a' }, { type: 'SET', v: 'b' }]), 'b');
          `,
        },
      ],
      hints: [
        'A reducer has EXACTLY the signature Array.prototype.reduce wants.',
        'actions.reduce(reducer, initial) — one line.',
      ],
      explanation:
        'The name "reducer" comes from this: `(state, action) => state` is literally a `reduce` callback. Folding a log of actions from an initial state reconstructs the current state — the idea behind time-travel debugging, event sourcing, and Redux devtools replay.',
    }),
    ...variants(
      [
        {
          slug: 'counter-reducer',
          fn: 'counterReducer',
          desc: code`
            handles counter state (a number) with:
            \`{type:'INCREMENT'}\` → +1; \`{type:'DECREMENT'}\` → -1 but never below 0;
            \`{type:'SET', value}\` → that value; \`{type:'RESET'}\` → 0; unknown → unchanged.
          `,
          cases: [
            { args: [4, { type: 'INCREMENT' }], expect: 5 },
            { args: [0, { type: 'DECREMENT' }], expect: 0 },
            { args: [3, { type: 'DECREMENT' }], expect: 2 },
            { args: [3, { type: 'SET', value: 42 }], expect: 42 },
            { args: [9, { type: 'RESET' }], expect: 0 },
            { args: [7, { type: 'SPIN' }], expect: 7 },
          ],
          sol: code`
            export function counterReducer(state, action) {
              switch (action.type) {
                case 'INCREMENT': return state + 1;
                case 'DECREMENT': return Math.max(0, state - 1);
                case 'SET': return action.value;
                case 'RESET': return 0;
                default: return state;
              }
            }
          `,
          hint: 'State can be a bare number — the reducer pattern does not require objects.',
          hint2: "switch (action.type) { case 'INCREMENT': return state + 1; case 'DECREMENT': return Math.max(0, state - 1); ... default: return state; }",
          why: 'Reducer state does not have to be an object: a number works, and returning a number IS the new state. The floor rule in DECREMENT shows business invariants living in transitions — no caller can produce a negative count.',
        },
        {
          slug: 'modal-reducer',
          fn: 'modalReducer',
          desc: code`
            manages which modal is open. State: a string modal name or \`null\`. Actions:
            \`{type:'OPEN', name}\` → that name; \`{type:'CLOSE'}\` → null;
            \`{type:'TOGGLE', name}\` → null if that name is already open, else the name; unknown → unchanged.
          `,
          cases: [
            { args: [null, { type: 'OPEN', name: 'settings' }], expect: 'settings' },
            { args: ['settings', { type: 'CLOSE' }], expect: null },
            { args: ['settings', { type: 'TOGGLE', name: 'settings' }], expect: null },
            { args: ['settings', { type: 'TOGGLE', name: 'help' }], expect: 'help' },
            { args: [null, { type: 'NOPE' }], expect: null },
          ],
          sol: code`
            export function modalReducer(state, action) {
              switch (action.type) {
                case 'OPEN': return action.name;
                case 'CLOSE': return null;
                case 'TOGGLE': return state === action.name ? null : action.name;
                default: return state;
              }
            }
          `,
          hint: 'State is "the open modal’s name or null". TOGGLE compares before deciding.',
          hint2: "TOGGLE: return state === action.name ? null : action.name; CLOSE: return null; unknown: return state.",
          why: '"Name-or-null" guarantees at most one modal is ever open — a boolean per modal could open three at once. Choosing a state SHAPE that makes bad states impossible does more than any amount of careful handler code.',
        },
        {
          slug: 'tabs-reducer',
          fn: 'tabsReducer',
          desc: code`
            manages editor tabs. State: \`{ open: string[], active: string }\`. Actions:
            \`{type:'OPEN_TAB', id}\` → append id to \`open\` (unless already there) and make it \`active\`;
            \`{type:'SELECT_TAB', id}\` → set active ONLY if the id is in \`open\`, else unchanged;
            \`{type:'CLOSE_TAB', id}\` → remove it from \`open\`; if it was active, the new active is the LAST remaining tab (or \`''\` if none). Unknown → unchanged. No mutation.
          `,
          cases: [
            {
              args: [{ open: ['a'], active: 'a' }, { type: 'OPEN_TAB', id: 'b' }],
              expect: { open: ['a', 'b'], active: 'b' },
            },
            {
              args: [{ open: ['a', 'b'], active: 'b' }, { type: 'OPEN_TAB', id: 'a' }],
              expect: { open: ['a', 'b'], active: 'a' },
            },
            {
              args: [{ open: ['a', 'b'], active: 'a' }, { type: 'SELECT_TAB', id: 'zzz' }],
              expect: { open: ['a', 'b'], active: 'a' },
            },
            {
              args: [{ open: ['a', 'b'], active: 'b' }, { type: 'CLOSE_TAB', id: 'b' }],
              expect: { open: ['a'], active: 'a' },
            },
            {
              args: [{ open: ['a'], active: 'a' }, { type: 'CLOSE_TAB', id: 'a' }],
              expect: { open: [], active: '' },
            },
            {
              args: [{ open: ['a', 'b'], active: 'a' }, { type: 'CLOSE_TAB', id: 'b' }],
              expect: { open: ['a'], active: 'a' },
            },
          ],
          sol: code`
            export function tabsReducer(state, action) {
              switch (action.type) {
                case 'OPEN_TAB': {
                  const open = state.open.includes(action.id) ? state.open : [...state.open, action.id];
                  return { open, active: action.id };
                }
                case 'SELECT_TAB':
                  return state.open.includes(action.id) ? { ...state, active: action.id } : state;
                case 'CLOSE_TAB': {
                  const open = state.open.filter((id) => id !== action.id);
                  const active =
                    state.active === action.id ? (open.length ? open[open.length - 1] : '') : state.active;
                  return { open, active };
                }
                default:
                  return state;
              }
            }
          `,
          nudge: "Return a new { open, active } object for every handled action; unknown actions return the same state.",
          hint: 'CLOSE_TAB has two concerns: the list (filter) and possibly the active pointer (last survivor or empty string).',
          why: 'Tabs show why reducers beat scattered setters: OPEN, SELECT, and CLOSE all maintain the invariant "active is always an open tab (or empty)". With separate setOpen/setActive calls in handlers, one missed branch leaves active pointing at a closed tab — the ghost-tab bug every editor has shipped at least once.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: `Reducer drill: ${p.fn}`,
          prompt: `Export \`${p.fn}(state, action)\` that ${p.desc}`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(state, action) {\n  switch (action.type) {\n    // your cases\n    default:\n      return state;\n  }\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    quiz({
      slug: 'quiz-action-shape',
      prompt: 'Which action design is best for "the user submitted the quantity form with value 5"?',
      options: [
        "`{ type: 'SET_STATE', newState: { ...wholeNextState } }`",
        "`{ type: 'QTY_SUBMITTED', qty: 5 }`",
        "`{ type: 'UPDATE' }` and the reducer reads the DOM",
        'Dispatch the number 5 directly',
      ],
      answer: 1,
      explanation:
        'Actions carry the minimal FACTS of the event; the reducer owns deriving the next state. A whole-next-state action moves the logic back into every dispatch site (and makes the log useless for replay); reading the DOM in a reducer destroys purity; raw values lose the type tag that routing depends on.',
    }),
    outputEx({
      slug: 'output-reducer-identity',
      title: 'Predict the output: bailout references',
      code: code`
        function reducer(state, action) {
          switch (action.type) {
            case 'SET_NAME': return { ...state, name: action.name };
            default: return state;
          }
        }
        const s0 = { name: 'Ada' };
        const s1 = reducer(s0, { type: 'SET_NAME', name: 'Grace' });
        const s2 = reducer(s1, { type: 'UNKNOWN' });
        console.log(s1 === s0);
        console.log(s2 === s1);
        console.log(s1.name);
      `,
      difficulty: 2,
      hints: ['A handled action builds a new object; an unhandled one returns the input itself.'],
      explanation:
        'false, true, Grace. The handled action produced a NEW object (s1 !== s0 → React re-renders); the unknown action returned the very same reference (s2 === s1 → React bails out). Reference identity is the signaling channel between your reducer and React.',
    }),
    quiz({
      slug: 'quiz-when-usereducer',
      prompt: 'Which situation is the STRONGEST signal to move from useState to useReducer?',
      options: [
        'The state is a boolean toggled in one place',
        'Several handlers apply related changes to the same object state',
        'The state is expensive to compute initially',
        'The component has more than one useState call, whatever the state holds',
      ],
      answer: 1,
      explanation:
        'useReducer shines when MANY transitions share one piece of state: the logic concentrates in a testable pure function and components just dispatch events. A lone boolean is fine as useState; expensive init is solved by lazy initializers; multiple independent states are often better left separate.',
    }),
    ...reducerExtras,
    codeEx({
      slug: 'undo-challenge',
      title: 'Challenge: reducer with undo',
      prompt: code`
        Export \`withUndo(reducer, initial)\` that wraps ANY reducer in undo support. It returns a NEW reducer
        over the wrapped state shape \`{ past: [], present: initial }\`:
        - \`{ type: 'UNDO' }\`: if \`past\` is non-empty, pop the last entry — it becomes \`present\`, and \`past\` loses it. If \`past\` is empty, return the state unchanged (same reference).
        - any other action: delegate to the inner reducer. If the inner reducer returns a DIFFERENT value than \`present\` (compare with \`Object.is\`), push the old present onto \`past\` and store the result as \`present\`. If it returns the same value, return the wrapped state unchanged (same reference).
        No mutation of \`past\` arrays — copy on every change.
        The returned reducer must also expose nothing else; initial wrapped state is built by the caller as \`{ past: [], present: initial }\`.
      `,
      difficulty: 3,
      starter: code`
        export function withUndo(reducer, initial) {
          return function wrapped(state, action) {
            // your code here
          };
        }
      `,
      solution: code`
        export function withUndo(reducer, initial) {
          return function wrapped(state, action) {
            if (action.type === 'UNDO') {
              if (state.past.length === 0) return state;
              return {
                past: state.past.slice(0, -1),
                present: state.past[state.past.length - 1],
              };
            }
            const next = reducer(state.present, action);
            if (Object.is(next, state.present)) return state;
            return { past: [...state.past, state.present], present: next };
          };
        }
      `,
      tests: [
        {
          name: 'delegates and records history',
          code: `
            assert.equal(typeof mod.withUndo, 'function', 'export withUndo');
            const counter = (s, a) => (a.type === 'ADD' ? s + 1 : s);
            const r = mod.withUndo(counter, 0);
            assert.equal(typeof r, 'function', 'withUndo must return a reducer function');
            let s = { past: [], present: 0 };
            s = r(s, { type: 'ADD' });
            s = r(s, { type: 'ADD' });
            assert.deepStrictEqual(s, { past: [0, 1], present: 2 });
          `,
        },
        {
          name: 'UNDO restores the previous present',
          code: `
            const counter = (s, a) => (a.type === 'ADD' ? s + 1 : s);
            const r = mod.withUndo(counter, 0);
            let s = { past: [0, 1], present: 2 };
            s = r(s, { type: 'UNDO' });
            assert.deepStrictEqual(s, { past: [0], present: 1 });
          `,
        },
        {
          name: 'UNDO with empty past is a strict no-op',
          code: `
            const counter = (s, a) => s;
            const r = mod.withUndo(counter, 0);
            const s = { past: [], present: 5 };
            assert.strictEqual(r(s, { type: 'UNDO' }), s);
          `,
        },
        {
          name: 'no-change actions do not pollute history',
          code: `
            const counter = (s, a) => (a.type === 'ADD' ? s + 1 : s);
            const r = mod.withUndo(counter, 0);
            const s = { past: [], present: 3 };
            assert.strictEqual(r(s, { type: 'NOOP' }), s, 'inner no-op must return the SAME wrapped state');
          `,
        },
        {
          name: 'does not mutate past',
          code: `
            const counter = (s, a) => (a.type === 'ADD' ? s + 1 : s);
            const r = mod.withUndo(counter, 0);
            const s = { past: [0], present: 1 };
            r(s, { type: 'ADD' });
            r(s, { type: 'UNDO' });
            assert.deepStrictEqual(s, { past: [0], present: 1 }, 'wrapped state was mutated');
          `,
        },
      ],
      hints: [
        'This is a HIGHER-ORDER reducer: a function returning a reducer that calls the inner one.',
        'UNDO: new past = past.slice(0, -1); new present = last element of old past.',
        'Delegate: const next = reducer(state.present, action). Only record history when Object.is(next, present) is false.',
      ],
      explanation:
        'A higher-order reducer wraps any domain logic with a cross-cutting feature — undo here, logging or persistence elsewhere — without the inner reducer knowing. The two strict no-op tests encode the efficiency contract: when nothing changed, return the SAME state so React can bail out, and never record non-changes in history (otherwise UNDO appears to "do nothing" to users).',
    }),
  ]
);
