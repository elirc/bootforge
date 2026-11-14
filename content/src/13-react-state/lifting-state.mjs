import { lesson, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import { ELEMENT_CONVENTION } from './_shared.mjs';
import reviewComponentRefactor, { fixPresenceEffect } from './review-checkpoint.mjs';

export default lesson(
  'lifting-state',
  'Lifting State Up & Data Flow',
  `
${ELEMENT_CONVENTION}

## One owner, many readers

When two components need the same changing data, the state moves UP to their closest common parent. The parent owns the state; children receive:

- the **value** as a prop (data flows down), and
- a **callback** prop to request changes (events flow up).

\`\`\`js
function SearchBox({ value, onChange }) {
  return {
    type: 'input',
    props: { value, onInput: (text) => onChange(text) },
    children: [],
  };
}

function Page(state, setQuery) {
  return {
    type: 'div',
    props: {},
    children: [
      SearchBox({ value: state.query, onChange: setQuery }),
      ResultList({ items: visible(state) }),
    ],
  };
}
\`\`\`

Walk it: \`Page\` owns \`query\`. \`SearchBox\` never stores the text — it displays \`value\` and calls \`onChange\` when the user types (a **controlled** component). \`ResultList\` receives an already-derived list. Neither child knows the other exists; they stay in sync because both read the SAME parent state.

Testing this without a DOM is easy: call the component function, inspect the returned tree, then **call the handler functions stored in props** to simulate the user.

### Common mistakes

- Child keeping its own copy of the prop in state — now there are two truths.
- Passing the setter five levels deep when only the leaf needs it (fine at first; extract a reducer/context when it hurts).
- Child mutating a prop object to "save a render" — props are read-only.
`,
  [
    quiz({
      slug: 'quiz-where-state-lives',
      prompt:
        'A `FilterInput` and a `ProductTable` must stay in sync: typing filters the table. Where does the filter text live?',
      options: [
        'In FilterInput — it is the one receiving keystrokes',
        'In ProductTable — it is the one using the filter',
        'In their closest common parent, passed down to both',
        'Duplicated in both, synchronized with an effect',
      ],
      answer: 2,
      explanation:
        'Whoever needs to be consistent must read from one owner, and the only component that can hand the same value to both is a common ancestor. The duplicate-plus-effect version is the canonical anti-pattern: two sources of truth plus glue code to pretend there is one.',
    }),
    quiz({
      slug: 'quiz-controlled',
      prompt: 'What makes an input component "controlled"?',
      options: [
        'It keeps the typed value in its own state and validates every change before saving it',
        'Its value comes from a prop and every change is reported through a callback',
        'It uses a ref to read the current DOM value whenever the parent asks for it',
        'It disables itself while loading',
      ],
      answer: 1,
      explanation:
        'Controlled = the parent owns the value; the child is a pure projection `value in, events out`. The input cannot drift from app state because it HAS no private state. (Uncontrolled inputs keep the value in the DOM or in their own state, and you read it on demand, for example through a ref.)',
    }),
    quiz({
      slug: 'quiz-props-readonly',
      prompt:
        'A child "optimizes" by doing `props.items.push(newItem)` instead of calling `props.onAdd(newItem)`. What breaks?',
      options: [
        'Nothing: the child gets its own copy of the array, so only the child’s list changes',
        'The parent’s state array is mutated behind React’s back, so nothing re-renders',
        'The push throws a TypeError, because React freezes every array passed as a prop',
        'Only TypeScript projects are affected, since readonly props are a type-level rule',
      ],
      answer: 1,
      explanation:
        'Props are references into the OWNER’s state. Mutating them edits the parent’s state without a setter: React schedules nothing now, the smuggled item surfaces whenever something else triggers a render, and memoized components comparing that same array reference skip updates they needed. The child shares the parent’s array (no copy is made), React does not freeze arrays inside props, and plain JavaScript lets the push run. Changes must travel up through callbacks so the owner updates state properly.',
    }),
    outputEx({
      slug: 'output-callback-up',
      title: 'Predict the output: events flow up',
      code: code`
        function Child({ label, onPick }) {
          return { type: 'button', props: { onClick: () => onPick(label) }, children: [label] };
        }
        let picked = [];
        const setPicked = (updater) => { picked = updater(picked); };
        const a = Child({ label: 'red', onPick: (l) => setPicked((p) => [...p, l]) });
        const b = Child({ label: 'blue', onPick: (l) => setPicked((p) => [...p, l]) });
        // simulate clicks: blue, red, blue
        b.props.onClick();
        a.props.onClick();
        b.props.onClick();
        console.log(picked.join(','));
      `,
      difficulty: 2,
      hints: ['Each click calls onPick with that child’s label; the parent appends functionally.'],
      explanation:
        "blue,red,blue — each simulated click invokes the handler stored in that element's props, which calls the parent's callback with the child's label, which appends via a functional update. That loop — props down, callback up, state change, new render — is React's entire data-flow story.",
    }),
    ...variants(
      [
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: `Component: ${p.fn}`,
          prompt: `Export a pure component \`${p.fn}(props)\` that ${p.desc} (Element convention: \`{ type, props, children }\` plain objects; children are strings or elements.)`,
          fn: p.fn,
          cases: p.cases,
          difficulty: p.d,
          starter: `export function ${p.fn}(props) {\n  // return the element tree\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    quiz({
      slug: 'quiz-keys',
      prompt: 'Why does React want a stable `key` on list items (and why is the array INDEX a poor key for reorderable lists)?',
      options: [
        'Keys are only for debugging output',
        'Keys match old and new children by identity; index keys re-match reordered items to the WRONG state (checkboxes, inputs)',
        'Keys only make the diff faster; each item keeps its own checkbox and input state either way',
        'Index keys throw a warning and render nothing',
      ],
      answer: 1,
      explanation:
        'Reconciliation pairs children by key across renders. With index keys, deleting the first row makes every row inherit its predecessor’s key — and its component state (a checked checkbox, a focused input). A stable per-item id keeps identity attached to the DATA, not the position.',
    }),
    codeEx({
      slug: 'todo-item-callback',
      title: 'Row with callbacks up',
      prompt: code`
        Export \`TodoItem({ todo, onToggle, onDelete })\` where todo is \`{ id, text, done }\`. Return:
        \`{ type: 'li', props: { className }, children: [checkbox, textSpan, deleteBtn] }\` with
        - className: 'todo done' when todo.done else 'todo'
        - checkbox = \`{ type: 'input', props: { checked: todo.done, onChange }, children: [] }\` — onChange() calls \`onToggle(todo.id)\`
        - textSpan = \`{ type: 'span', props: {}, children: [todo.text] }\`
        - deleteBtn = \`{ type: 'button', props: { onClick }, children: ['×'] }\` — onClick() calls \`onDelete(todo.id)\`
      `,
      difficulty: 2,
      starter: 'export function TodoItem({ todo, onToggle, onDelete }) {\n  // your code here\n}\n',
      solution: code`
        export function TodoItem({ todo, onToggle, onDelete }) {
          return {
            type: 'li',
            props: { className: todo.done ? 'todo done' : 'todo' },
            children: [
              { type: 'input', props: { checked: todo.done, onChange: () => onToggle(todo.id) }, children: [] },
              { type: 'span', props: {}, children: [todo.text] },
              { type: 'button', props: { onClick: () => onDelete(todo.id) }, children: ['×'] },
            ],
          };
        }
      `,
      tests: [
        {
          name: 'structure and className',
          code: `
            assert.equal(typeof mod.TodoItem, 'function', 'export TodoItem');
            const el = mod.TodoItem({ todo: { id: 1, text: 'ship', done: true }, onToggle: () => {}, onDelete: () => {} });
            assert.equal(el.type, 'li');
            assert.equal(el.props.className, 'todo done');
            assert.equal(el.children[0].props.checked, true);
            assert.deepStrictEqual(el.children[1], { type: 'span', props: {}, children: ['ship'] });
            const el2 = mod.TodoItem({ todo: { id: 1, text: 'x', done: false }, onToggle: () => {}, onDelete: () => {} });
            assert.equal(el2.props.className, 'todo');
          `,
        },
        {
          name: 'callbacks report the todo ID, not the todo object',
          code: `
            const toggled = []; const deleted = [];
            const el = mod.TodoItem({
              todo: { id: 7, text: 'a', done: false },
              onToggle: (id) => toggled.push(id),
              onDelete: (id) => deleted.push(id),
            });
            el.children[0].props.onChange();
            el.children[2].props.onClick();
            assert.deepStrictEqual(toggled, [7]);
            assert.deepStrictEqual(deleted, [7]);
          `,
        },
      ],
      hints: [
        'Each handler is an arrow closing over todo.id and the callback prop.',
        'className is a ternary on todo.done.',
      ],
      explanation:
        'The row renders state it does not own and reports intentions it does not execute: `onToggle(id)` says "the user wants this toggled" and the OWNER decides what that means (probably `dispatch(toggle(id))`). Sending the id instead of the whole todo keeps the contract minimal.',
    }),
    codeEx({
      slug: 'stepper-component',
      title: 'Controlled stepper: value + callbacks',
      prompt: code`
        Export \`Stepper({ value, onChange })\` returning:
        \`{ type: 'div', props: {}, children: [minusBtn, valueSpan, plusBtn] }\` where
        - minusBtn = \`{ type: 'button', props: { onClick }, children: ['-'] }\` — its onClick calls \`onChange(value - 1)\`
        - valueSpan = \`{ type: 'span', props: {}, children: [String(value)] }\`
        - plusBtn = \`{ type: 'button', props: { onClick }, children: ['+'] }\` — its onClick calls \`onChange(value + 1)\`
        The component stores nothing: both buttons report the DESIRED next value to the owner.
      `,
      difficulty: 2,
      starter: 'export function Stepper({ value, onChange }) {\n  // your code here\n}\n',
      solution: code`
        export function Stepper({ value, onChange }) {
          return {
            type: 'div',
            props: {},
            children: [
              { type: 'button', props: { onClick: () => onChange(value - 1) }, children: ['-'] },
              { type: 'span', props: {}, children: [String(value)] },
              { type: 'button', props: { onClick: () => onChange(value + 1) }, children: ['+'] },
            ],
          };
        }
      `,
      tests: [
        {
          name: 'renders the structure',
          code: `
            assert.equal(typeof mod.Stepper, 'function', 'export Stepper');
            const el = mod.Stepper({ value: 5, onChange: () => {} });
            assert.equal(el.type, 'div');
            assert.equal(el.children.length, 3);
            assert.equal(el.children[0].children[0], '-');
            assert.deepStrictEqual(el.children[1], { type: 'span', props: {}, children: ['5'] });
            assert.equal(el.children[2].children[0], '+');
          `,
        },
        {
          name: 'minus reports value - 1',
          code: `
            const got = [];
            const el = mod.Stepper({ value: 5, onChange: (v) => got.push(v) });
            el.children[0].props.onClick();
            assert.deepStrictEqual(got, [4]);
          `,
        },
        {
          name: 'plus reports value + 1',
          code: `
            const got = [];
            const el = mod.Stepper({ value: 5, onChange: (v) => got.push(v) });
            el.children[2].props.onClick();
            el.children[2].props.onClick();
            assert.deepStrictEqual(got, [6, 6], 'both clicks report 6 — the component re-renders with a new value in real React, but THIS element closed over 5');
          `,
        },
      ],
      hints: [
        'Each onClick is an arrow closing over value and onChange.',
        'The span child must be a STRING: String(value).',
      ],
      explanation:
        'Note the last test: clicking + twice on the SAME rendered element reports 6 both times, because the handlers closed over `value = 5`. In the real app the first click updates the owner, which re-renders a fresh Stepper closing over 6 — the stale-closure lesson resurfacing as UI behavior.',
    }),
    codeEx({
      slug: 'temperature-pair',
      title: 'Two inputs, one truth',
      prompt: code`
        The classic lifted-state demo: Celsius and Fahrenheit inputs that always agree. The parent stores ONLY celsius.
        Export \`TempPage(celsius, setCelsius)\` returning
        \`{ type: 'div', props: {}, children: [cInput, fInput] }\` where each input is
        \`{ type: 'input', props: { value, onInput }, children: [] }\`:
        - cInput: value = String(celsius); onInput(text) calls setCelsius(Number(text))
        - fInput: value = String(celsius * 9 / 5 + 32); onInput(text) calls setCelsius((Number(text) - 32) * 5 / 9)
      `,
      difficulty: 2,
      starter: 'export function TempPage(celsius, setCelsius) {\n  // your code here\n}\n',
      solution: code`
        export function TempPage(celsius, setCelsius) {
          return {
            type: 'div',
            props: {},
            children: [
              {
                type: 'input',
                props: { value: String(celsius), onInput: (text) => setCelsius(Number(text)) },
                children: [],
              },
              {
                type: 'input',
                props: {
                  value: String(celsius * 9 / 5 + 32),
                  onInput: (text) => setCelsius((Number(text) - 32) * 5 / 9),
                },
                children: [],
              },
            ],
          };
        }
      `,
      tests: [
        {
          name: 'both inputs derive from the single celsius state',
          code: `
            assert.equal(typeof mod.TempPage, 'function', 'export TempPage');
            const el = mod.TempPage(100, () => {});
            assert.equal(el.children[0].props.value, '100');
            assert.equal(el.children[1].props.value, '212');
          `,
        },
        {
          name: 'typing celsius reports the new celsius',
          code: `
            const got = [];
            const el = mod.TempPage(0, (c) => got.push(c));
            el.children[0].props.onInput('25');
            assert.deepStrictEqual(got, [25]);
          `,
        },
        {
          name: 'typing fahrenheit converts before reporting',
          code: `
            const got = [];
            const el = mod.TempPage(0, (c) => got.push(c));
            el.children[1].props.onInput('32');
            el.children[1].props.onInput('212');
            assert.deepStrictEqual(got, [0, 100]);
          `,
        },
      ],
      hints: [
        'Fahrenheit is DERIVED for display: celsius * 9/5 + 32.',
        'The fahrenheit input converts back to celsius before calling the setter — the owner only ever stores celsius.',
      ],
      explanation:
        'Storing both temperatures would allow them to disagree; storing one makes the other a derivation, and the Fahrenheit input simply converts at the boundary in both directions. Any number of views (Kelvin, a slider, a chart) could join without adding state.',
    }),
    codeEx({
      slug: 'filterable-list-challenge',
      title: 'Challenge: the filterable list, wired end to end',
      prompt: code`
        Build the classic "filterable list" as pure functions, state owned at the top.

        Export TWO functions:
        1. \`appReducer(state, action)\` over \`{ query: string, items: string[] }\`:
           - \`{ type: 'SET_QUERY', query }\` → new state with the query
           - \`{ type: 'ADD_ITEM', item }\` → new state with item appended to items (immutably)
           - unknown → state unchanged
        2. \`App(state, dispatch)\` returning the tree:
           \`{ type: 'div', props: {}, children: [searchInput, list] }\` where
           - searchInput = \`{ type: 'input', props: { value: state.query, onInput }, children: [] }\`; onInput(text) dispatches \`{ type: 'SET_QUERY', query: text }\`
           - list = \`{ type: 'ul', props: {}, children: [...] }\` with one \`{ type: 'li', props: {}, children: [item] }\` per item whose lowercase includes the lowercase query (derived — never stored)
      `,
      difficulty: 3,
      starter: code`
        export function appReducer(state, action) {
          // your code here
        }

        export function App(state, dispatch) {
          // your code here
        }
      `,
      solution: code`
        export function appReducer(state, action) {
          switch (action.type) {
            case 'SET_QUERY':
              return { ...state, query: action.query };
            case 'ADD_ITEM':
              return { ...state, items: [...state.items, action.item] };
            default:
              return state;
          }
        }

        export function App(state, dispatch) {
          const q = state.query.toLowerCase();
          const visible = state.items.filter((i) => i.toLowerCase().includes(q));
          return {
            type: 'div',
            props: {},
            children: [
              {
                type: 'input',
                props: {
                  value: state.query,
                  onInput: (text) => dispatch({ type: 'SET_QUERY', query: text }),
                },
                children: [],
              },
              {
                type: 'ul',
                props: {},
                children: visible.map((item) => ({ type: 'li', props: {}, children: [item] })),
              },
            ],
          };
        }
      `,
      tests: [
        {
          name: 'reducer handles both actions immutably',
          code: `
            assert.equal(typeof mod.appReducer, 'function', 'export appReducer');
            const s0 = { query: '', items: ['Apple'] };
            const s1 = mod.appReducer(s0, { type: 'SET_QUERY', query: 'ap' });
            assert.deepStrictEqual(s1, { query: 'ap', items: ['Apple'] });
            const s2 = mod.appReducer(s1, { type: 'ADD_ITEM', item: 'Banana' });
            assert.deepStrictEqual(s2, { query: 'ap', items: ['Apple', 'Banana'] });
            assert.deepStrictEqual(s0, { query: '', items: ['Apple'] }, 'no mutation');
            assert.deepStrictEqual(s1, { query: 'ap', items: ['Apple'] }, 'ADD_ITEM must not write into the previous state');
            const s3 = mod.appReducer(s2, { type: 'WAT' });
            assert.strictEqual(s3, s2);
          `,
        },
        {
          name: 'renders only matching items (case-insensitive)',
          code: `
            assert.equal(typeof mod.App, 'function', 'export App');
            const state = { query: 'ap', items: ['Apple', 'Banana', 'Grape'] };
            const el = mod.App(state, () => {});
            assert.deepStrictEqual(state.items, ['Apple', 'Banana', 'Grape'], 'rendering must not change state.items');
            const list = el.children[1];
            assert.equal(list.type, 'ul');
            assert.deepStrictEqual(list.children.map((li) => li.children[0]), ['Apple', 'Grape']);
          `,
        },
        {
          name: 'input is controlled and dispatches SET_QUERY',
          code: `
            const actions = [];
            const el = mod.App({ query: 'x', items: [] }, (a) => actions.push(a));
            const input = el.children[0];
            assert.equal(input.props.value, 'x', 'input value must come from state');
            input.props.onInput('yz');
            assert.deepStrictEqual(actions, [{ type: 'SET_QUERY', query: 'yz' }]);
          `,
        },
        {
          name: 'full loop: dispatch through the reducer and re-render',
          code: `
            let state = { query: '', items: ['Apple', 'Banana'] };
            const dispatch = (a) => { state = mod.appReducer(state, a); };
            let el = mod.App(state, dispatch);
            el.children[0].props.onInput('ban');
            el = mod.App(state, dispatch);
            assert.deepStrictEqual(el.children[1].children.map((li) => li.children[0]), ['Banana']);
            assert.equal(el.children[0].props.value, 'ban');
          `,
        },
        {
          name: 'empty query shows everything',
          code: `
            const el = mod.App({ query: '', items: ['a', 'b'] }, () => {});
            assert.equal(el.children[1].children.length, 2);
          `,
        },
      ],
      hints: [
        'Derive `visible` inside App from query + items; it is never in state.',
        'The input echoes state.query (controlled) and dispatches on input.',
        'The last test simulates React’s loop: handler → reducer → new state → render again.',
      ],
      explanation:
        'Everything from the course meets here: the reducer owns transitions (immutably, unknown-safe), the component is a pure projection with a derived visible list, the input is controlled, and events flow up as dispatched actions. The "full loop" test is a hand-cranked React: fire a handler, fold the action, re-render — if your functions are pure, that loop is the whole framework.',
    }),
    quiz({
      slug: 'quiz-lift-how-far',
      prompt: 'How far up should state be lifted?',
      options: [
        'Always to the app root, so any component can reach it later',
        'To the CLOSEST common ancestor of every component that reads or writes it',
        'To the first component that has no props',
        'State should never be lifted; use effects to sync',
      ],
      answer: 1,
      explanation:
        'Lifting too high causes needless re-renders and prop-drilling through components that do not care. The rule is minimal sufficient ownership: the lowest component from which the value can flow down to all its consumers. Going global (context/store) is a later, deliberate step — not the default.',
    }),
    fixPresenceEffect,
    reviewComponentRefactor,
  ]
);
