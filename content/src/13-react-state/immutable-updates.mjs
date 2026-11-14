import { lesson, codeEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import { pureFnEx } from './_shared.mjs';

export default lesson(
  'immutable-updates',
  'The Immutable Update Catalog',
  `
## Why mutation breaks React

React decides "did state change?" by comparing **references** (\`Object.is\`). If you \`push\` into the array you already hold, the reference is identical — React sees "no change" and skips the re-render, or memoized children keep rendering stale props. The rule: **every update produces a new object/array along the changed path**; untouched branches are reused as-is.

### Worked example: update one todo in a list

\`\`\`js
function toggleDone(todos, id) {
  return todos.map(t =>
    t.id === id ? { ...t, done: !t.done } : t
  );
}
\`\`\`

Line by line: \`map\` always returns a **new array** (new outer reference). For the matching todo we build a **new object** with spread, flipping \`done\`. Every other todo is returned **unchanged** — same reference, so memoized rows for them can skip re-rendering. New references exactly along the changed path, old references everywhere else: that is the whole discipline.

### The catalog (learn these cold)

| intent | tool |
|---|---|
| add to array | \`[...arr, item]\` / \`[item, ...arr]\` |
| remove from array | \`arr.filter(...)\` |
| update item in array | \`arr.map(...)\` with spread |
| insert at index | \`[...arr.slice(0, i), item, ...arr.slice(i)]\` |
| update object field | \`{ ...obj, field: value }\` |
| update nested field | spread **each level**: \`{ ...o, a: { ...o.a, b: v } }\` |
| remove object key | \`const { gone, ...rest } = obj\` |

### Common mistakes

- \`push\`, \`splice\`, \`sort\`, \`reverse\` mutate. Use spread/\`filter\`/\`map\`/\`toSorted\`/\`toReversed\`.
- Spreading only the top level and mutating a nested object — spread is **shallow**.
- Copying when nothing changed. If the item is not the target, return it as-is.
`,
  [
    quiz({
      slug: 'quiz-why-new-ref',
      prompt:
        'A handler runs `todos.push(newTodo); setTodos(todos);`. Why does the list on screen not update?',
      options: [
        '`push` is asynchronous, so `setTodos` runs too early',
        'The array reference is unchanged, so React bails out of the re-render',
        '`setTodos` only accepts functions',
        'The new todo is missing an `id`',
      ],
      answer: 1,
      explanation:
        '`push` is synchronous: the todo is in the array immediately. But after `push`, `todos` is the SAME array object React already has in state. `Object.is(old, new)` is true, so React skips the update entirely. `setTodos([...todos, newTodo])` creates a new reference and fixes it.',
    }),
    quiz({
      slug: 'quiz-mutators',
      prompt: 'Which of these array methods does NOT mutate the array it is called on?',
      options: ['`sort`', '`splice`', '`filter`', '`reverse`'],
      answer: 2,
      explanation:
        '`filter` (like `map`, `slice`, `concat`, `toSorted`, `toReversed`) returns a new array. `sort`, `splice`, and `reverse` rearrange the array in place — never call them directly on React state; copy first or use the `to*` variants.',
    }),
    outputEx({
      slug: 'output-shallow-spread',
      title: 'Predict the output: spread is shallow',
      code: code`
        const user = { name: 'Ada', address: { city: 'London' } };
        const copy = { ...user };
        copy.name = 'Grace';
        copy.address.city = 'Paris';
        console.log(user.name);
        console.log(user.address.city);
        console.log(copy.address === user.address);
      `,
      difficulty: 2,
      hints: ['Spread copies one level deep. Which parts are shared?'],
      explanation:
        "Spread copied the top level, so reassigning `copy.name` leaves `user.name` as 'Ada'. But `address` was copied BY REFERENCE — both objects point at the same nested object, so mutating `copy.address.city` also changes `user.address.city` to 'Paris', and the identity check prints true. This is why nested updates must spread every level.",
    }),
    pureFnEx({
      slug: 'add-item',
      title: 'Add an item',
      prompt:
        'Export `addItem(list, item)` returning a NEW array with `item` appended at the end. The input array must not be mutated. `addItem([1,2], 3)` → `[1,2,3]`.',
      fn: 'addItem',
      cases: [
        { args: [[1, 2], 3], expect: [1, 2, 3], freshRef: 0 },
        { args: [[], 'a'], expect: ['a'], freshRef: 0 },
        { args: [[{ id: 1 }], { id: 2 }], expect: [{ id: 1 }, { id: 2 }], freshRef: 0 },
      ],
      starter: 'export function addItem(list, item) {\n  // your code here\n}\n',
      solution: 'export function addItem(list, item) {\n  return [...list, item];\n}',
      hints: ['Spread the old list into a new array literal and add the item.'],
      explanation:
        '`[...list, item]` builds a brand-new array: a new outer reference (so React re-renders) whose elements are the SAME references as before plus the new one. Copying the container without cloning the contents is exactly right — and cheap.',
    }),
    pureFnEx({
      slug: 'remove-by-id',
      title: 'Remove an item by id',
      prompt:
        'Export `removeById(list, id)` where `list` is an array of objects with an `id` field. Return a NEW array without the matching item (unchanged list contents otherwise, same order). Do not mutate. If no item matches, return a new array with the same items.',
      fn: 'removeById',
      cases: [
        { args: [[{ id: 1, t: 'a' }, { id: 2, t: 'b' }], 1], expect: [{ id: 2, t: 'b' }], freshRef: 0 },
        { args: [[{ id: 1 }], 99], expect: [{ id: 1 }], freshRef: 0 },
        { args: [[], 1], expect: [], freshRef: 0 },
      ],
      starter: 'export function removeById(list, id) {\n  // your code here\n}\n',
      solution: 'export function removeById(list, id) {\n  return list.filter((item) => item.id !== id);\n}',
      hints: ['filter keeps what the predicate says yes to — keep everything whose id is NOT the target.'],
      explanation:
        '`filter` returns a new array of the SURVIVORS, so the predicate is `item.id !== id` (note the NOT — a classic off-by-logic bug is filtering `===` and deleting everything else). The kept items are the same object references, which is ideal.',
    }),
    pureFnEx({
      slug: 'update-by-id',
      title: 'Patch an item by id',
      prompt:
        'Export `updateById(list, id, patch)` returning a NEW array where the object whose `id` matches gets the fields of `patch` merged over it (new object), and every other element is passed through unchanged. Do not mutate anything. `updateById([{id:1,qty:1}], 1, {qty:2})` → `[{id:1,qty:2}]`.',
      fn: 'updateById',
      cases: [
        {
          args: [[{ id: 1, qty: 1 }, { id: 2, qty: 5 }], 1, { qty: 2 }],
          expect: [{ id: 1, qty: 2 }, { id: 2, qty: 5 }],
          freshRef: 0,
        },
        { args: [[{ id: 1, a: 1 }], 1, { b: 2 }], expect: [{ id: 1, a: 1, b: 2 }], freshRef: 0 },
        { args: [[{ id: 3 }], 7, { x: 1 }], expect: [{ id: 3 }], freshRef: 0 },
      ],
      starter: 'export function updateById(list, id, patch) {\n  // your code here\n}\n',
      solution: code`
        export function updateById(list, id, patch) {
          return list.map((item) => (item.id === id ? { ...item, ...patch } : item));
        }
      `,
      hints: ['map over the list; for the match return { ...item, ...patch }, otherwise return item as-is.'],
      explanation:
        'The map-with-ternary shape is the single most common immutable update in React code. New array, new object for the one changed row, identical references for the rest — memoized row components skip re-rendering untouched rows.',
    }),
    pureFnEx({
      slug: 'update-nested',
      title: 'Update a nested field',
      prompt:
        'Export `setCity(user, city)` where `user` looks like `{ name, address: { city, zip } }`. Return a NEW user object whose `address` is ALSO a new object with `city` replaced and `zip` kept. Do not mutate `user` or `user.address`.',
      fn: 'setCity',
      cases: [
        {
          args: [{ name: 'Ada', address: { city: 'London', zip: 'N1' } }, 'Paris'],
          expect: { name: 'Ada', address: { city: 'Paris', zip: 'N1' } },
          freshRef: 0,
        },
        {
          args: [{ name: 'Bo', address: { city: 'Oslo', zip: '0150' } }, 'Bergen'],
          expect: { name: 'Bo', address: { city: 'Bergen', zip: '0150' } },
          freshRef: 0,
        },
      ],
      starter: 'export function setCity(user, city) {\n  // your code here\n}\n',
      solution: code`
        export function setCity(user, city) {
          return { ...user, address: { ...user.address, city } };
        }
      `,
      hints: ['Spread twice: once for user, once for user.address.', '{ ...user, address: { ...user.address, city } }.'],
      explanation:
        'Spread is shallow, so every level along the changed path needs its own spread: new user object, new address object, new city value. `name` is carried by the outer spread and the inner object reuses `zip`. Deeper nesting than two levels is a hint to flatten your state or use a reducer.',
    }),
    pureFnEx({
      slug: 'move-item',
      title: 'Move an item (drag and drop)',
      prompt:
        'Export `moveItem(list, from, to)` returning a NEW array where the element at index `from` has been removed and re-inserted so it ends up at index `to` (indexes refer to positions in the ORIGINAL list for `from`, and in the list-after-removal for `to` — the standard drag-and-drop convention). No mutation. `moveItem(["a","b","c"], 0, 2)` → `["b","c","a"]`.',
      fn: 'moveItem',
      cases: [
        { args: [['a', 'b', 'c'], 0, 2], expect: ['b', 'c', 'a'], freshRef: 0 },
        { args: [['a', 'b', 'c'], 2, 0], expect: ['c', 'a', 'b'], freshRef: 0 },
        { args: [['a', 'b'], 1, 1], expect: ['a', 'b'], freshRef: 0 },
      ],
      starter: 'export function moveItem(list, from, to) {\n  // your code here\n}\n',
      solution: code`
        export function moveItem(list, from, to) {
          const copy = [...list];
          const [moved] = copy.splice(from, 1);
          copy.splice(to, 0, moved);
          return copy;
        }
      `,
      hints: [
        'Copy first, then you may use mutating methods ON THE COPY.',
        'splice(from, 1) removes and returns the element; splice(to, 0, el) inserts it.',
      ],
      explanation:
        'The copy-then-mutate-the-copy idiom: `splice` is fine as long as its target is a fresh array you own. Two splices (remove, insert) read far clearer than nested slice arithmetic, and the original state array is never touched — which the tests verify.',
    }),
    pureFnEx({
      slug: 'toggle-tag',
      title: 'Toggle set membership',
      prompt:
        'Export `toggleTag(tags, tag)` for an array of unique strings: return a NEW array with `tag` removed if present, or appended at the end if absent. No mutation. `toggleTag(["a","b"], "b")` → `["a"]`; `toggleTag(["a"], "b")` → `["a","b"]`.',
      fn: 'toggleTag',
      cases: [
        { args: [['a', 'b'], 'b'], expect: ['a'], freshRef: 0 },
        { args: [['a'], 'b'], expect: ['a', 'b'], freshRef: 0 },
        { args: [[], 'x'], expect: ['x'], freshRef: 0 },
      ],
      starter: 'export function toggleTag(tags, tag) {\n  // your code here\n}\n',
      solution: code`
        export function toggleTag(tags, tag) {
          return tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag];
        }
      `,
      hints: ['Check membership with includes, then branch: filter it out, or spread it in.'],
      explanation:
        'Checkbox groups, multi-select filters, and favorite buttons are all this one function. Both branches return a new array — even the "remove" branch — so React always sees a fresh reference when the selection changed.',
    }),
    pureFnEx({
      slug: 'increment-qty',
      title: 'Cart: increment a quantity',
      prompt:
        'Export `incrementQty(cart, id)` where `cart` is an array of `{ id, qty }`. Return a NEW array where the matching line has `qty + 1` (new object) and other lines pass through. If no line matches, append `{ id, qty: 1 }`. No mutation.',
      fn: 'incrementQty',
      cases: [
        { args: [[{ id: 'a', qty: 1 }], 'a'], expect: [{ id: 'a', qty: 2 }], freshRef: 0 },
        {
          args: [[{ id: 'a', qty: 1 }], 'b'],
          expect: [{ id: 'a', qty: 1 }, { id: 'b', qty: 1 }],
          freshRef: 0,
        },
        { args: [[], 'z'], expect: [{ id: 'z', qty: 1 }], freshRef: 0 },
      ],
      starter: 'export function incrementQty(cart, id) {\n  // your code here\n}\n',
      solution: code`
        export function incrementQty(cart, id) {
          const exists = cart.some((line) => line.id === id);
          if (!exists) return [...cart, { id, qty: 1 }];
          return cart.map((line) => (line.id === id ? { ...line, qty: line.qty + 1 } : line));
        }
      `,
      hints: [
        'Two cases: the line exists (map + spread) or it does not (spread + append).',
        'some() answers "is it already in the cart?".',
      ],
      explanation:
        'Upsert = update-or-insert, and each arm uses the catalog entry you already know: map-with-spread for update, spread-append for insert. Deciding WHICH arm first (via `some`) keeps each branch simple instead of one clever unreadable expression.',
    }),
    pureFnEx({
      slug: 'rename-project',
      title: 'Nested update: rename inside a workspace',
      prompt:
        'Export `renameProject(workspace, projectId, name)` where workspace is `{ name, projects: [{ id, name }] }`. Return a new workspace whose `projects` is a new array with the matching project renamed (new object). Workspace name and non-matching projects unchanged. No mutation.',
      fn: 'renameProject',
      cases: [
        {
          args: [{ name: 'W', projects: [{ id: 1, name: 'old' }, { id: 2, name: 'keep' }] }, 1, 'new'],
          expect: { name: 'W', projects: [{ id: 1, name: 'new' }, { id: 2, name: 'keep' }] },
          freshRef: 0,
        },
        {
          args: [{ name: 'W', projects: [] }, 9, 'x'],
          expect: { name: 'W', projects: [] },
          freshRef: 0,
        },
      ],
      starter: 'export function renameProject(workspace, projectId, name) {\n  // your code here\n}\n',
      solution: code`
        export function renameProject(workspace, projectId, name) {
          return {
            ...workspace,
            projects: workspace.projects.map((p) =>
              p.id === projectId ? { ...p, name } : p
            ),
          };
        }
      `,
      hints: ['Object spread outside, map-with-spread inside — two catalog entries composed.'],
      explanation:
        'Array-inside-object is the most common nesting in app state, and the update composes mechanically: new workspace (spread), new projects array (map), new project object (spread). Three new references, one per level of the changed path.',
    }),
    pureFnEx({
      slug: 'merge-server-items',
      title: 'Merge a server refresh by id',
      prompt:
        'Export `mergeById(local, server)` — both arrays of `{ id, ... }`. Return a new array with every local item REPLACED by the server item of the same id when one exists (the server object itself is fine), otherwise kept; then any server items whose id is not in `local` appended in server order. No mutation of either input. Order: local order first, then new server items.',
      fn: 'mergeById',
      cases: [
        {
          args: [
            [{ id: 1, v: 'old' }, { id: 2, v: 'mine' }],
            [{ id: 1, v: 'fresh' }, { id: 3, v: 'new' }],
          ],
          expect: [{ id: 1, v: 'fresh' }, { id: 2, v: 'mine' }, { id: 3, v: 'new' }],
          freshRef: 0,
        },
        { args: [[], [{ id: 1 }]], expect: [{ id: 1 }], freshRef: 0 },
        { args: [[{ id: 1 }], []], expect: [{ id: 1 }], freshRef: 0 },
      ],
      starter: 'export function mergeById(local, server) {\n  // your code here\n}\n',
      solution: code`
        export function mergeById(local, server) {
          const updated = local.map((item) => {
            const fresh = server.find((s) => s.id === item.id);
            return fresh ? fresh : item;
          });
          const localIds = new Set(local.map((i) => i.id));
          const added = server.filter((s) => !localIds.has(s.id));
          return [...updated, ...added];
        }
      `,
      hints: [
        'Two passes: map local (replace when the server has the id), then append server items with unseen ids.',
        'A Set of local ids makes the "is it new?" check O(1).',
      ],
      explanation:
        'Reconciling a server response with local state is a daily task in data-heavy UIs (and the heart of what react-query does). The map keeps local ORDER stable — users hate rows jumping — while content refreshes, and genuinely new rows land at the end. All with non-mutating tools.',
    }),
    codeEx({
      slug: 'spot-the-mutation',
      title: 'Fix the mutating reducer helpers',
      prompt: code`
        This module exports three cart helpers, and ALL THREE mutate their input. Fix them so each
        returns a new array/object without touching the input, with identical results:
        - \`addLine(cart, line)\` — currently uses push
        - \`clearCart(cart)\` — currently uses length = 0
        - \`setNote(order, note)\` — currently assigns a property
      `,
      difficulty: 2,
      starter: code`
        export function addLine(cart, line) {
          cart.push(line);      // mutates!
          return cart;
        }
        export function clearCart(cart) {
          cart.length = 0;      // mutates!
          return cart;
        }
        export function setNote(order, note) {
          order.note = note;    // mutates!
          return order;
        }
      `,
      solution: code`
        export function addLine(cart, line) {
          return [...cart, line];
        }
        export function clearCart(cart) {
          return [];
        }
        export function setNote(order, note) {
          return { ...order, note };
        }
      `,
      tests: [
        {
          name: 'addLine returns a new array, input untouched',
          code: "assert.equal(typeof mod.addLine, 'function', 'export addLine'); const cart = [{ id: 1 }]; const next = mod.addLine(cart, { id: 2 }); assert.deepStrictEqual(next, [{ id: 1 }, { id: 2 }]); assert.deepStrictEqual(cart, [{ id: 1 }], 'addLine mutated the cart'); assert.notStrictEqual(next, cart);",
        },
        {
          name: 'clearCart leaves the old cart intact',
          code: "assert.equal(typeof mod.clearCart, 'function', 'export clearCart'); const cart = [1, 2]; const next = mod.clearCart(cart); assert.deepStrictEqual(next, []); assert.deepStrictEqual(cart, [1, 2], 'clearCart mutated the cart');",
        },
        {
          name: 'setNote copies the order',
          code: "assert.equal(typeof mod.setNote, 'function', 'export setNote'); const order = { id: 7 }; const next = mod.setNote(order, 'gift'); assert.deepStrictEqual(next, { id: 7, note: 'gift' }); assert.deepStrictEqual(order, { id: 7 }, 'setNote mutated the order'); assert.notStrictEqual(next, order);",
        },
      ],
      hints: [
        'Each fix is one line from the catalog.',
        'Empty state is just a fresh empty literal — [] — not a gutted old array.',
      ],
      explanation:
        'Three mutations, three catalog entries: append → spread-append, clear → return a NEW empty array (the old one may still be rendered somewhere), set field → object spread. Notice `clearCart` needs no input data at all; returning `[]` is both correct and the cheapest possible update.',
    }),
    quiz({
      slug: 'quiz-memo-skip',
      prompt:
        'In `toggleDone` built with `map` + spread, non-matching todos are returned as the SAME object references. Why is that a feature, not laziness?',
      options: [
        'It saves memory, because React can reuse the old array instead of allocating a new one',
        'Memoized rows (React.memo) see identical props and skip re-rendering',
        'React compares the new array to the old one item by item and needs unchanged references to find the edited todo',
        'It lets `Object.is` see the same array, so React skips re-rendering the list itself',
      ],
      answer: 1,
      explanation:
        'Reference stability is information: a row component wrapped in `React.memo` compares its `todo` prop by reference, so unchanged rows bail out instantly. Deep-cloning everything would be "safe" but would destroy that signal and force the whole list to re-render. React itself does not diff the array item by item; the payoff is in the memoized children. The array itself is still new (`map` always allocates one), which is exactly why the list re-renders and finds the edited row.',
    }),
    codeEx({
      slug: 'immutable-challenge',
      title: 'Challenge: normalized board update',
      prompt: code`
        A kanban board is stored as:
        \`{ columns: { [colId]: { id, title, cardIds: [...] } }, cards: { [cardId]: { id, text } } }\`

        Export \`moveCard(board, cardId, fromCol, toCol)\` returning a NEW board where \`cardId\` is
        removed from \`columns[fromCol].cardIds\` and APPENDED to \`columns[toCol].cardIds\`.
        Requirements:
        - \`board\`, \`board.columns\`, both affected column objects, and both cardIds arrays must all be fresh along the changed path; \`board.cards\` and unaffected columns must be the SAME references.
        - No input mutation anywhere.
        - If \`fromCol === toCol\`, return the board unchanged (same reference is fine).
      `,
      difficulty: 3,
      starter: 'export function moveCard(board, cardId, fromCol, toCol) {\n  // your code here\n}\n',
      solution: code`
        export function moveCard(board, cardId, fromCol, toCol) {
          if (fromCol === toCol) return board;
          const from = board.columns[fromCol];
          const to = board.columns[toCol];
          return {
            ...board,
            columns: {
              ...board.columns,
              [fromCol]: { ...from, cardIds: from.cardIds.filter((id) => id !== cardId) },
              [toCol]: { ...to, cardIds: [...to.cardIds, cardId] },
            },
          };
        }
      `,
      tests: [
        {
          name: 'moves the card between columns',
          code: `
            assert.equal(typeof mod.moveCard, 'function', 'export moveCard');
            const board = {
              columns: {
                todo: { id: 'todo', title: 'Todo', cardIds: ['c1', 'c2'] },
                done: { id: 'done', title: 'Done', cardIds: ['c3'] },
              },
              cards: { c1: { id: 'c1', text: 'a' }, c2: { id: 'c2', text: 'b' }, c3: { id: 'c3', text: 'c' } },
            };
            const next = mod.moveCard(board, 'c1', 'todo', 'done');
            assert.deepStrictEqual(next.columns.todo.cardIds, ['c2']);
            assert.deepStrictEqual(next.columns.done.cardIds, ['c3', 'c1']);
          `,
        },
        {
          name: 'no mutation of the original board',
          code: `
            const board = {
              columns: {
                todo: { id: 'todo', title: 'Todo', cardIds: ['c1'] },
                done: { id: 'done', title: 'Done', cardIds: [] },
              },
              cards: { c1: { id: 'c1', text: 'a' } },
            };
            const snapshot = JSON.parse(JSON.stringify(board));
            mod.moveCard(board, 'c1', 'todo', 'done');
            assert.deepStrictEqual(board, snapshot, 'the original board was mutated');
          `,
        },
        {
          name: 'fresh references along the changed path, stable elsewhere',
          code: `
            const board = {
              columns: {
                todo: { id: 'todo', title: 'Todo', cardIds: ['c1'] },
                doing: { id: 'doing', title: 'Doing', cardIds: ['c9'] },
                done: { id: 'done', title: 'Done', cardIds: [] },
              },
              cards: { c1: { id: 'c1', text: 'a' }, c9: { id: 'c9', text: 'z' } },
            };
            const next = mod.moveCard(board, 'c1', 'todo', 'done');
            assert.notStrictEqual(next, board, 'board must be a new object');
            assert.notStrictEqual(next.columns, board.columns, 'columns must be a new object');
            assert.notStrictEqual(next.columns.todo, board.columns.todo, 'source column must be new');
            assert.notStrictEqual(next.columns.done, board.columns.done, 'target column must be new');
            assert.strictEqual(next.columns.doing, board.columns.doing, 'untouched column must be the SAME reference');
            assert.strictEqual(next.cards, board.cards, 'cards must be the SAME reference');
          `,
        },
        {
          name: 'same column is a no-op',
          code: `
            const board = { columns: { a: { id: 'a', title: 'A', cardIds: ['c1'] } }, cards: { c1: { id: 'c1', text: '' } } };
            assert.strictEqual(mod.moveCard(board, 'c1', 'a', 'a'), board);
          `,
        },
      ],
      hints: [
        'Spread the board, spread columns, rebuild exactly two column entries.',
        'Source column: filter the id out. Target column: spread-append the id.',
        'Do NOT touch board.cards — reuse the reference by just spreading the board.',
      ],
      explanation:
        'This is the full discipline on a realistic normalized store: fresh objects on the changed path (board → columns → two columns → two arrays), untouched references everywhere else (cards, other columns). The reference-identity test is exactly what React.memo and useSyncExternalStore-based selectors rely on in production apps.',
    }),
  ]
);
