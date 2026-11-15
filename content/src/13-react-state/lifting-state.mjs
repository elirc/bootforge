import { lesson, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import { ELEMENT_CONVENTION } from './_shared.mjs';
import { liftingExtras } from './w16-key-ideas.mjs';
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
        'It validates its own value',
        'Its value comes from a prop, and changes go out through a callback',
        'It uses useRef to read the DOM value whenever the parent asks for it',
        'It disables itself while loading',
      ],
      answer: 1,
      explanation:
        'Controlled = the parent owns the value; the child is a pure projection `value in, events out`. The input cannot drift from app state because it HAS no private state. (Uncontrolled inputs keep the value in the DOM and you read it on demand.)',
    }),
    quiz({
      slug: 'quiz-props-readonly',
      prompt:
        'A child "optimizes" by doing `props.items.push(newItem)` instead of calling `props.onAdd(newItem)`. What breaks?',
      options: [
        'Nothing — it is faster',
        'The parent\'s state array is mutated behind React\'s back',
        'The push throws, because React freezes props in production builds as well',
        'Only TypeScript projects are affected',
      ],
      answer: 1,
      explanation:
        'Props are references into the OWNER’s state. Mutating them edits the parent’s state without a setter: React schedules nothing now, and the smuggled item surfaces whenever something else triggers a render. Changes must travel up through callbacks so the owner updates state properly.',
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
    fnEx({
      slug: 'labeled-counter-el',
      title: 'Render a value from props',
      prompt: code`
        Export \`CounterDisplay(props)\` — a pure component. Given \`{ label, count }\`, return the element
        \`{ type: 'p', props: { className: 'counter' }, children: [label + ': ' + count] }\`.
        (Element = \`{ type, props, children }\` plain object.)
      `,
      fn: 'CounterDisplay',
      cases: [
        {
          args: [{ label: 'Clicks', count: 3 }],
          expect: { type: 'p', props: { className: 'counter' }, children: ['Clicks: 3'] },
        },
        {
          args: [{ label: 'Score', count: 0 }],
          expect: { type: 'p', props: { className: 'counter' }, children: ['Score: 0'] },
        },
      ],
      difficulty: 1,
      starter: 'export function CounterDisplay(props) {\n  // return the element object\n}\n',
      solution: code`
        export function CounterDisplay(props) {
          return {
            type: 'p',
            props: { className: 'counter' },
            children: [props.label + ': ' + props.count],
          };
        }
      `,
      hints: ['Return the literal object; the only computed part is the children string.'],
      explanation:
        'A display component is a pure function from props to element — same inputs, same tree, nothing stored. This purity is what lets the tests (and React) call it as often as they like with no setup.',
    }),
    ...variants(
      [
        {
          slug: 'badge-component',
          fn: 'Badge',
          desc: code`
            renders a status badge. Given \`{ text, tone }\` (tone: 'ok' | 'warn' | 'danger'), return
            \`{ type: 'span', props: { className: 'badge badge-' + tone }, children: [text] }\`.
          `,
          cases: [
            {
              args: [{ text: 'Paid', tone: 'ok' }],
              expect: { type: 'span', props: { className: 'badge badge-ok' }, children: ['Paid'] },
            },
            {
              args: [{ text: 'Overdue', tone: 'danger' }],
              expect: { type: 'span', props: { className: 'badge badge-danger' }, children: ['Overdue'] },
            },
          ],
          sol: code`
            export function Badge({ text, tone }) {
              return { type: 'span', props: { className: 'badge badge-' + tone }, children: [text] };
            }
          `,
          hint: 'Build the className from the tone prop; text is the only child.',
          why: 'Mapping a semantic prop (tone) to presentation (className) inside the component keeps call sites declarative: parents say WHAT the badge means, the component decides how that looks.',
          d: 1,
        },
        {
          slug: 'list-view',
          fn: 'ListView',
          desc: code`
            renders a list. Given \`{ items }\` (array of strings), return
            \`{ type: 'ul', props: {}, children: [...] }\` with one \`{ type: 'li', props: { key: item }, children: [item] }\` per item, in order.
          `,
          cases: [
            {
              args: [{ items: ['a', 'b'] }],
              expect: {
                type: 'ul',
                props: {},
                children: [
                  { type: 'li', props: { key: 'a' }, children: ['a'] },
                  { type: 'li', props: { key: 'b' }, children: ['b'] },
                ],
              },
            },
            { args: [{ items: [] }], expect: { type: 'ul', props: {}, children: [] } },
            { args: [{ items: [] }], expect: {"type":"ul","props":{},"children":[]}, label: "edge: empty list" },
          ],
          sol: code`
            export function ListView({ items }) {
              return {
                type: 'ul',
                props: {},
                children: items.map((item) => ({ type: 'li', props: { key: item }, children: [item] })),
              };
            }
          `,
          hint: 'map items into li elements; remember parentheses around the returned object literal.',
          hint2: "return { type: 'ul', props: {}, children: items.map((item) => ({ type: 'li', props: { key: item }, children: [item] })) };",
          why: 'Lists are maps — the array of data becomes an array of elements. The `key` prop is how React matches old and new children across renders; a stable identity per item keeps edits from scrambling sibling state.',
          d: 2,
        },
        {
          slug: 'user-card-conditional',
          fn: 'UserCard',
          desc: code`
            renders conditionally. Given \`{ name, isAdmin }\`, return
            \`{ type: 'div', props: { className: 'card' }, children }\` where children is
            \`[nameEl]\` for regular users and \`[nameEl, badgeEl]\` for admins, with
            nameEl = \`{ type: 'h2', props: {}, children: [name] }\` and
            badgeEl = \`{ type: 'span', props: { className: 'admin' }, children: ['Admin'] }\`.
          `,
          cases: [
            {
              args: [{ name: 'Ada', isAdmin: true }],
              expect: {
                type: 'div',
                props: { className: 'card' },
                children: [
                  { type: 'h2', props: {}, children: ['Ada'] },
                  { type: 'span', props: { className: 'admin' }, children: ['Admin'] },
                ],
              },
            },
            {
              args: [{ name: 'Bob', isAdmin: false }],
              expect: {
                type: 'div',
                props: { className: 'card' },
                children: [{ type: 'h2', props: {}, children: ['Bob'] }],
              },
            },
            { args: [{ name: 'Bo', isAdmin: false }], expect: {"type":"div","props":{"className":"card"},"children":[{"type":"h2","props":{},"children":["Bo"]}]}, label: "regular user, no badge" },
          ],
          sol: code`
            export function UserCard({ name, isAdmin }) {
              const children = [{ type: 'h2', props: {}, children: [name] }];
              if (isAdmin) {
                children.push({ type: 'span', props: { className: 'admin' }, children: ['Admin'] });
              }
              return { type: 'div', props: { className: 'card' }, children };
            }
          `,
          hint: 'Build the children array first; push the badge only for admins.',
          hint2: "const children = [nameEl]; if (isAdmin) children.push(badgeEl); return { type: 'div', props: { className: 'card' }, children };",
          why: 'Conditional rendering without JSX is just conditional array building. Note that the badge is ABSENT for non-admins — not rendered-but-hidden; the tree simply does not contain it, exactly like `{isAdmin && <Badge/>}`.',
          d: 2,
        },
        {
          slug: 'layout-slots',
          fn: 'Layout',
          desc: code`
            composes children it does not create. Given \`{ sidebar, content }\` — both ALREADY-BUILT elements — return
            \`{ type: 'div', props: { className: 'layout' }, children: [asideEl, mainEl] }\` where
            asideEl = \`{ type: 'aside', props: {}, children: [sidebar] }\` and mainEl = \`{ type: 'main', props: {}, children: [content] }\`.
          `,
          cases: [
            {
              args: [{ sidebar: { type: 'nav', props: {}, children: [] }, content: { type: 'p', props: {}, children: ['hi'] } }],
              expect: {
                type: 'div',
                props: { className: 'layout' },
                children: [
                  { type: 'aside', props: {}, children: [{ type: 'nav', props: {}, children: [] }] },
                  { type: 'main', props: {}, children: [{ type: 'p', props: {}, children: ['hi'] }] },
                ],
              },
            },
            { args: [{ sidebar: { type: 'ul', props: {}, children: ['x'] }, content: { type: 'h1', props: {}, children: ['Home'] } }], expect: {"type":"div","props":{"className":"layout"},"children":[{"type":"aside","props":{},"children":[{"type":"ul","props":{},"children":["x"]}]},{"type":"main","props":{},"children":[{"type":"h1","props":{},"children":["Home"]}]}]}, label: "other elements pass through" },
            { args: [{ sidebar: 'text sidebar', content: { type: 'section', props: { id: 's' }, children: [] } }], expect: {"type":"div","props":{"className":"layout"},"children":[{"type":"aside","props":{},"children":["text sidebar"]},{"type":"main","props":{},"children":[{"type":"section","props":{"id":"s"},"children":[]}]}]}, label: "a string child is placed as-is" },
          ],
          sol: code`
            export function Layout({ sidebar, content }) {
              return {
                type: 'div',
                props: { className: 'layout' },
                children: [
                  { type: 'aside', props: {}, children: [sidebar] },
                  { type: 'main', props: {}, children: [content] },
                ],
              };
            }
          `,
          hint: 'Place the received elements inside the wrappers — Layout never looks inside them.',
          hint2: "return { type: 'div', props: { className: 'layout' }, children: [{ type: 'aside', props: {}, children: [sidebar] }, { type: 'main', props: {}, children: [content] }] };",
          why: 'Slot composition: Layout positions elements it treats as opaque values. Because elements are just data, passing them as props is passing any other value — the key to reusable shells (layouts, modals, cards) that know nothing about their contents.',
          d: 2,
        },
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
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    quiz({
      slug: 'quiz-keys',
      prompt: 'Why does React want a stable `key` on list items (and why is the array INDEX a poor key for reorderable lists)?',
      options: [
        'Keys are only for debugging output',
        'Keys match children by identity; index keys move state to the wrong items',
        'Keys make rendering faster but have no correctness impact',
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
        { name: 'a done todo: checked box and done class', code: `const el = mod.TodoItem({ todo: { id: 'k', text: 'ship', done: true }, onToggle() {}, onDelete() {} }); assert.equal(el.props.className, 'todo done'); assert.equal(el.children[0].props.checked, true); assert.deepStrictEqual(el.children[1], { type: 'span', props: {}, children: ['ship'] }); assert.deepStrictEqual(el.children[2].children, ['×']);` },
      ],
      hints: [
        'Each handler is an arrow closing over todo.id and the callback prop.',
        'className is a ternary on todo.done.',
      ],
      explanation:
        'The row renders state it does not own and reports intentions it does not execute: `onToggle(id)` says "the user wants this toggled" and the OWNER decides what that means (probably `dispatch(toggle(id))`). Sending the id instead of the whole todo keeps the contract minimal.',
    }),
    codeEx({
      slug: 'find-first-by-type',
      title: 'Tree search: first match',
      prompt: code`
        Export \`findByType(el, type)\` that depth-first searches an element tree (children before siblings, left to right) and returns the FIRST element whose \`type\` matches — possibly \`el\` itself — or \`null\` if none. Strings in children are skipped.
      `,
      difficulty: 2,
      starter: 'export function findByType(el, type) {\n  // your code here\n}\n',
      solution: code`
        export function findByType(el, type) {
          if (el.type === type) return el;
          for (const child of el.children) {
            if (typeof child === 'object' && child !== null) {
              const found = findByType(child, type);
              if (found) return found;
            }
          }
          return null;
        }
      `,
      tests: [
        {
          name: 'finds a nested element',
          code: `
            assert.equal(typeof mod.findByType, 'function', 'export findByType');
            const tree = {
              type: 'div', props: {}, children: [
                { type: 'p', props: {}, children: ['text'] },
                { type: 'section', props: {}, children: [{ type: 'button', props: { id: 'go' }, children: ['Go'] }] },
              ],
            };
            const btn = mod.findByType(tree, 'button');
            assert.equal(btn.props.id, 'go');
          `,
        },
        {
          name: 'returns the root when it matches',
          code: `
            const tree = { type: 'div', props: {}, children: [{ type: 'div', props: { inner: true }, children: [] }] };
            const found = mod.findByType(tree, 'div');
            assert.strictEqual(found, tree, 'the root itself matches first in depth-first order');
          `,
        },
        {
          name: 'depth-first: children before later siblings',
          code: `
            const tree = {
              type: 'main', props: {}, children: [
                { type: 'div', props: {}, children: [{ type: 'em', props: { which: 'deep' }, children: [] }] },
                { type: 'em', props: { which: 'shallow' }, children: [] },
              ],
            };
            assert.equal(mod.findByType(tree, 'em').props.which, 'deep');
          `,
        },
        {
          name: 'null when absent',
          code: `
            assert.strictEqual(mod.findByType({ type: 'p', props: {}, children: ['x'] }, 'table'), null);
          `,
        },
      ],
      hints: [
        'Check the node itself first, then recurse into element children in order.',
        'Return as soon as a recursive call finds something.',
      ],
      explanation:
        'Depth-first with early return: self, then each child subtree fully before the next sibling — which is why the DEEP em wins over the shallow one. This is `querySelector` for your own element format, and the recursion shape to reuse for any "first match in a tree" problem.',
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
    fnEx({
      slug: 'find-element',
      title: 'Walk an element tree',
      prompt: code`
        Export \`countByType(el, type)\` that walks an element tree \`{ type, props, children }\` (children: strings or elements) and returns how many elements (including \`el\` itself) have the given \`type\`. Strings are not elements.
      `,
      fn: 'countByType',
      cases: [
        {
          args: [
            {
              type: 'div',
              props: {},
              children: [
                { type: 'button', props: {}, children: ['a'] },
                { type: 'div', props: {}, children: [{ type: 'button', props: {}, children: ['b'] }] },
              ],
            },
            'button',
          ],
          expect: 2,
        },
        { args: [{ type: 'p', props: {}, children: ['x'] }, 'p'], expect: 1 },
        { args: [{ type: 'p', props: {}, children: [] }, 'div'], expect: 0 },
      ],
      difficulty: 2,
      starter: 'export function countByType(el, type) {\n  // your code here\n}\n',
      solution: code`
        export function countByType(el, type) {
          let count = el.type === type ? 1 : 0;
          for (const child of el.children) {
            if (typeof child === 'object' && child !== null) {
              count += countByType(child, type);
            }
          }
          return count;
        }
      `,
      hints: [
        'Recursion: count this node, then recurse into object children.',
        'Skip string children — they are text, not elements.',
      ],
      explanation:
        'Element trees are plain recursive data, so tree questions are plain recursion: handle the node, recurse into element children, ignore text. This is exactly what testing-library matchers and React DevTools do under the hood — walk the tree you just built.',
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
            const s3 = mod.appReducer(s2, { type: 'WAT' });
            assert.strictEqual(s3, s2);
          `,
        },
        {
          name: 'renders only matching items (case-insensitive)',
          code: `
            assert.equal(typeof mod.App, 'function', 'export App');
            const el = mod.App({ query: 'ap', items: ['Apple', 'Banana', 'Grape'] }, () => {});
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
        'Always to the app root, for consistency',
        'To the closest common ancestor of every reader and writer',
        'To the first component that has no props',
        'State should never be lifted; use effects to keep the copies in sync instead',
      ],
      answer: 1,
      explanation:
        'Lifting too high causes needless re-renders and prop-drilling through components that do not care. The rule is minimal sufficient ownership: the lowest component from which the value can flow down to all its consumers. Going global (context/store) is a later, deliberate step — not the default.',
    }),
    fixPresenceEffect,
    reviewComponentRefactor,
    ...liftingExtras,
  ]
);
