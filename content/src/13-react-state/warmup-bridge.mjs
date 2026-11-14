import { lesson, codeEx, fnEx, quiz, outputEx, code } from '../_lib.mjs';
import { pureFnEx, ELEMENT_CONVENTION } from './_shared.mjs';

export default lesson(
  'warmup-bridge',
  'Warmup: what this course builds on',
  `
This course is about how React **state** changes over time: updaters, reducers, derived data, effects and fetch lifecycles. Every one of those topics leans on three skills you practiced earlier. This warmup re-tests them quickly so the rest of the course can focus on new ideas.

1. **Data shaping** (Arrays & Objects): \`map\`, \`filter\` and \`reduce\` to turn a list of records into counts, totals, or a filtered view. Selectors and derived state later in this course are exactly this.
2. **Immutable updates** (Arrays & Objects, React Fundamentals): returning a *new* array or object instead of mutating the old one. React decides whether anything changed by comparing references, so a mutated array looks "unchanged" and the screen never updates.
3. **Rendering element trees** (React Fundamentals): a component is a pure function from props to an element tree, and list items carry a stable \`key\`.

${ELEMENT_CONVENTION}

### Worked example

\`\`\`js
const todos = [{ id: 1, done: false }, { id: 2, done: true }];
const next = todos.map((t) => (t.id === 1 ? { ...t, done: true } : t));
console.log(next === todos, next[0] === todos[0], next[1] === todos[1]);
// false false true
\`\`\`

Line by line: \`map\` always builds a **new array**, so \`next !== todos\`. The callback returns a **new object** for the item it changes (\`{ ...t, done: true }\`), so \`next[0]\` is fresh. Untouched items are returned as-is, so \`next[1]\` is the *same reference* as before. That is the target shape of every update in this course: fresh along the changed path, shared everywhere else.

### Common mistakes

- Calling \`push\`, \`splice\`, \`sort\` or assigning \`item.done = true\` on state: these mutate in place and React cannot see the change.
- Using the array index as a list \`key\` when items can be reordered or removed.
- Storing a value you could compute (a count, a filtered list) instead of deriving it from the data you already have.
`,
  [
    quiz({
      slug: 'quiz-which-is-new',
      prompt: 'Which expression returns a NEW array and leaves `items` untouched?',
      options: ['`items.push(x)`', '`items.sort((a, b) => a - b)`', '`[...items, x]`', '`items.splice(0, 1)`'],
      answer: 2,
      skills: ['immutability'],
      hints: ['Three of these are array methods that change the array they are called on.'],
      explanation:
        '`push`, `sort` and `splice` all mutate `items` in place (push and splice also return something other than the array). Spreading into a new literal copies the elements into a fresh array, so the old reference is unchanged, which is what React needs to notice the update.',
    }),
    outputEx({
      slug: 'output-shared-refs',
      title: 'Predict the output: fresh path, shared rest',
      code: code`
        const todos = [{ id: 1, done: false }, { id: 2, done: true }];
        const next = todos.map((t) => (t.id === 2 ? { ...t, done: false } : t));
        console.log(next === todos);
        console.log(next[0] === todos[0]);
        console.log(next[1] === todos[1]);
        console.log(todos[1].done, next[1].done);
      `,
      difficulty: 1,
      skills: ['immutability'],
      hints: ['map always returns a new array; the callback decides per item whether to copy.'],
      explanation:
        '`map` builds a new array (false). Item 1 is returned unchanged, so it is the same reference (true). Item 2 is replaced by a spread copy (false), and the original keeps `done: true` because spreading never touches the source object.',
    }),
    fnEx({
      slug: 'count-by-status',
      title: 'Data shaping: count by status',
      prompt:
        "Export `countByStatus(tasks)` where each task is `{ id, status }` and status is a string. Return an object mapping each status to how many tasks have it. `countByStatus([{id:1,status:'open'},{id:2,status:'done'},{id:3,status:'open'}])` → `{ open: 2, done: 1 }`. An empty list gives `{}`.",
      fn: 'countByStatus',
      difficulty: 1,
      skills: ['data-transformation'],
      cases: [
        { args: [[{ id: 1, status: 'open' }, { id: 2, status: 'done' }, { id: 3, status: 'open' }]], expect: { open: 2, done: 1 } },
        { args: [[]], expect: {} },
        { args: [[{ id: 1, status: 'blocked' }]], expect: { blocked: 1 } },
      ],
      starter: 'export function countByStatus(tasks) {\n  // your code here\n}\n',
      solution: code`
        export function countByStatus(tasks) {
          return tasks.reduce((acc, t) => ({ ...acc, [t.status]: (acc[t.status] ?? 0) + 1 }), {});
        }
      `,
      hints: ['reduce over the tasks with `{}` as the seed.', 'Read the current count with `acc[t.status] ?? 0` and add one.'],
      explanation:
        'Grouping-and-counting is a fold: start from an empty object and bump one key per record. Later in this course, selectors compute exactly this kind of summary from state on every render instead of storing it.',
    }),
    pureFnEx({
      slug: 'rename-by-id',
      title: 'Immutable update: rename one record',
      prompt:
        "Export `renameById(users, id, name)` returning a NEW array where the user with that `id` has the new `name` (as a new object) and every other user is unchanged. Do not mutate the input. If no user matches, return a new array with the same contents. `renameById([{id:1,name:'Ada'}], 1, 'Grace')` → `[{id:1,name:'Grace'}]`.",
      fn: 'renameById',
      skills: ['immutability'],
      cases: [
        { args: [[{ id: 1, name: 'Ada' }, { id: 2, name: 'Linus' }], 1, 'Grace'], expect: [{ id: 1, name: 'Grace' }, { id: 2, name: 'Linus' }], freshRef: 0 },
        { args: [[{ id: 1, name: 'Ada', role: 'admin' }], 1, 'Ada L.'], expect: [{ id: 1, name: 'Ada L.', role: 'admin' }], freshRef: 0 },
        { args: [[{ id: 1, name: 'Ada' }], 9, 'Nobody'], expect: [{ id: 1, name: 'Ada' }], freshRef: 0 },
      ],
      starter: 'export function renameById(users, id, name) {\n  // your code here\n}\n',
      solution: code`
        export function renameById(users, id, name) {
          return users.map((u) => (u.id === id ? { ...u, name } : u));
        }
      `,
      hints: ['map over the users.', 'For the matching id return `{ ...u, name }`; otherwise return `u` itself.'],
      explanation:
        'map gives a new array, and the spread gives a new object for the one record that changes while keeping its other fields (like `role`). The grader checks the inputs afterwards: assigning `u.name = name` would pass the value check but fail the mutation check.',
    }),
    quiz({
      slug: 'quiz-index-key',
      prompt:
        'A list renders `todos.map((t, i) => <Row key={i} todo={t} />)`. The user deletes the FIRST todo. What goes wrong?',
      options: [
        "Nothing: React notices the shift, re-keys the remaining rows, and moves each row's state with its todo",
        'React matches rows to the wrong items, so per-row state (like an open editor) shifts to the wrong todo',
        'React throws a duplicate-key error',
        'The deleted row stays on screen',
      ],
      answer: 1,
      skills: ['react-rendering'],
      hints: ['After the delete, which todo has key 0?'],
      explanation:
        'Keys tell React which element is which between renders. With index keys, every remaining row gets a different key than before: the todo that used to be key 1 becomes key 0, so React reuses the old first row (and its state) for a different item. A stable id like `key={t.id}` keeps each row attached to its own todo.',
    }),
    codeEx({
      slug: 'todo-list-tree',
      title: 'Render a keyed list',
      prompt: code`
        Export a component \`TodoList(props)\` where \`props.todos\` is an array of \`{ id, text, done }\`.
        Return \`{ type: 'ul', props: {}, children }\` with one item per todo, in order:
        \`{ type: 'li', props: { key: todo.id, className }, children: [todo.text] }\`
        where \`className\` is \`'done'\` for finished todos and \`''\` otherwise.
        With no todos, return a \`p\` element instead: \`{ type: 'p', props: {}, children: ['Nothing to do'] }\`.
      `,
      difficulty: 2,
      skills: ['react-rendering'],
      starter: 'export function TodoList(props) {\n  // your code here\n}\n',
      solution: code`
        export function TodoList({ todos }) {
          if (todos.length === 0) return { type: 'p', props: {}, children: ['Nothing to do'] };
          return {
            type: 'ul',
            props: {},
            children: todos.map((t) => ({
              type: 'li',
              props: { key: t.id, className: t.done ? 'done' : '' },
              children: [t.text],
            })),
          };
        }
      `,
      tests: [
        {
          name: 'renders one keyed li per todo',
          code: code`
            assert.equal(typeof mod.TodoList, 'function', 'export a function named TodoList');
            const tree = mod.TodoList({ todos: [{ id: 7, text: 'Write tests', done: true }, { id: 9, text: 'Ship', done: false }] });
            assert.deepStrictEqual(tree, {
              type: 'ul', props: {}, children: [
                { type: 'li', props: { key: 7, className: 'done' }, children: ['Write tests'] },
                { type: 'li', props: { key: 9, className: '' }, children: ['Ship'] },
              ],
            });
          `,
        },
        {
          name: 'empty list renders the placeholder',
          code: "assert.deepStrictEqual(mod.TodoList({ todos: [] }), { type: 'p', props: {}, children: ['Nothing to do'] });",
        },
        {
          name: 'does not mutate the todos prop',
          code: code`
            const todos = [{ id: 1, text: 'a', done: false }];
            const copy = JSON.parse(JSON.stringify(todos));
            mod.TodoList({ todos });
            assert.deepStrictEqual(todos, copy, 'props are read-only');
          `,
        },
      ],
      hints: ['Handle the empty case first with an early return.', 'Map each todo to an li element; put the id in `props.key`.'],
      explanation:
        'A component is just a pure function of its props. `map` turns data into elements, the stable `id` becomes the key, and the conditional placeholder is an early return. Everything in this course renders from state the same way; only where the state lives and how it changes is new.',
    }),
    outputEx({
      slug: 'output-filter-map-chain',
      title: 'Predict the output: a derived view',
      code: code`
        const products = [
          { name: 'Lamp', price: 30, inStock: true },
          { name: 'Desk', price: 120, inStock: false },
          { name: 'Chair', price: 80, inStock: true },
        ];
        const view = products
          .filter((p) => p.inStock)
          .map((p) => p.name + ':' + p.price);
        const total = products.filter((p) => p.inStock).reduce((sum, p) => sum + p.price, 0);
        console.log(view.join(', '));
        console.log(total, products.length);
      `,
      difficulty: 2,
      skills: ['data-transformation'],
      hints: ['filter keeps Lamp and Chair; the original array is untouched.'],
      explanation:
        'filter keeps the two in-stock products, map formats them, and reduce sums their prices (30 + 80 = 110). `products.length` is still 3: none of these methods change the source array. A "visible list" and a "total" like these are derived values that never need their own state.',
    }),
  ]
);
