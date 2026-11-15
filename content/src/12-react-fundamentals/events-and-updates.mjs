import { lesson, quiz, variants, code } from '../_lib.mjs';
import { immutEx } from './_react.mjs';
import { outputShallowCopy } from './outputs.mjs';

export default lesson(
  'events-and-updates',
  'Events and Immutable Updates',
  `
## Next state = f(current state, event)

When the user acts, React calls your handler, and the handler's job is to compute the **next state** from the current one. The cardinal rule: **never mutate — replace.**

\`\`\`js
// WRONG: mutation. The array is still the SAME object...
todos.push({ text, done: false });
// ...so React compares old === new, sees the same reference, and may not re-render.

// RIGHT: a new array containing the old items plus one.
const next = [...todos, { id: nextId, text, done: false }];
\`\`\`

React detects change by **reference comparison** — cheap and reliable, but only if changed data is *new* data. The update toolkit is small:

\`\`\`js
[...arr, item]                               // add
arr.filter((t) => t.id !== id)               // remove
arr.map((t) => t.id === id ? { ...t, done: !t.done } : t)   // change one
{ ...state, count: state.count + 1 }         // change a field
\`\`\`

Read the map line carefully: the one matching todo is rebuilt via object spread, every other todo is reused **as-is**. That is the efficiency model — new containers along the changed path, shared references everywhere else.

These exercises grade both the result **and** the discipline: tests verify your inputs were not mutated and that you returned a new object/array.

### Common mistakes

- \`push\`, \`splice\`, \`sort\`, and \`arr[i] =\` — all in-place. (\`sort\` needs a copy first.)
- Spreading the array but mutating an object inside it: \`[...todos]\` copies the LIST, not the todos. Change a todo → spread that todo too.
- Deriving next state from anything other than the current state passed in.
`,
  [
    quiz({
      slug: 'quiz-why-not-push',
      prompt: 'Why does `todos.push(newTodo)` break React updates while `[...todos, newTodo]` works?',
      options: [
        'React compares references, and push keeps the same array',
        'push is slower than spreading',
        'push cannot add objects to arrays',
        'Both work; the spread is only a style preference, since React compares contents',
      ],
      answer: 0,
      explanation:
        'Deep-comparing every render would be ruinously slow, so React asks one cheap question: same reference? A mutated array answers "same" and the UI silently skips updating — the most classic React bug. New state must be a new object.',
    }),
    quiz({
      slug: 'quiz-shallow-spread',
      prompt: 'To toggle `todos[2].done`, is `const next = [...todos]; next[2].done = !next[2].done;` safe?',
      options: [
        'No: the array was copied, but next[2] is the same todo object',
        'Yes — spread performs a deep copy',
        'Yes, as long as you return next',
        'No, because arrays cannot be spread',
      ],
      answer: 0,
      explanation:
        'Spread is shallow: the new array holds the SAME object references. Mutating next[2] mutates the one shared todo. The correct shape rebuilds the changed element: `todos.map((t, i) => i === 2 ? { ...t, done: !t.done } : t)` — new array AND a new object on the changed path.',
    }),
    quiz({
      slug: 'quiz-handler-payload',
      prompt: 'In this course, a handler like `addTodo(todos, text)` models what part of real React?',
      options: [
        'The update logic: current state and payload in, next state out',
        'The DOM event listener registration that React performs when it mounts the tree',
        'The render function',
        'The browser event loop',
      ],
      answer: 0,
      explanation:
        'In real code: `onClick={() => setTodos(addTodo(todos, text))}`. The wiring (onClick, setTodos) is React plumbing; the interesting, bug-prone part is the pure function computing next state — which is why it is what these exercises grade, and why real teams extract and unit-test exactly these.',
    }),
    quiz({
      slug: 'quiz-update-from-current',
      prompt: 'The "change one item" idiom is `arr.map((t) => t.id === id ? { ...t, done: !t.done } : t)`. What do the unchanged items get?',
      options: [
        'Reused as-is; only the changed item is a new object',
        'Deep copies, for safety',
        'Shallow copies of every item',
        'They are omitted and re-added later',
      ],
      answer: 0,
      explanation:
        'Immutability does not mean copying everything — it means new objects along the changed path only. Reusing untouched references is what keeps this fast and lets React (and memoized children) skip re-rendering rows whose reference did not change.',
    }),
    outputShallowCopy,
    ...variants(
      [
        {
          slug: 'add-todo',
          fn: 'addTodo',
          desc: "takes `(todos, text)` and returns a NEW array with a todo appended: `{ id, text, done: false }` where id is one more than the highest existing id (1 for an empty list).",
          cases: [
            {
              args: [[{ id: 1, text: 'a', done: true }], 'b'],
              expect: [{ id: 1, text: 'a', done: true }, { id: 2, text: 'b', done: false }],
            },
            { args: [[], 'first'], expect: [{ id: 1, text: 'first', done: false }] },
          ],
          sol: code`
            export function addTodo(todos, text) {
              const id = todos.length === 0 ? 1 : Math.max(...todos.map((t) => t.id)) + 1;
              return [...todos, { id, text, done: false }];
            }
          `,
          hint: 'Derive the id (max + 1), then spread-append.',
          why: 'The add idiom: one spread, one fresh object. The id derivation comes from last lesson — handlers routinely combine a derivation with a replacement.',
        },
        {
          slug: 'toggle-todo',
          fn: 'toggleTodo',
          desc: 'takes `(todos, id)` and returns a new array where the matching todo has `done` flipped — rebuilt with object spread — and every other todo is untouched.',
          cases: [
            {
              args: [[{ id: 1, text: 'a', done: false }, { id: 2, text: 'b', done: false }], 1],
              expect: [{ id: 1, text: 'a', done: true }, { id: 2, text: 'b', done: false }],
            },
            {
              args: [[{ id: 1, text: 'a', done: true }], 1],
              expect: [{ id: 1, text: 'a', done: false }],
            },
            { args: [[{"id":2,"text":"b","done":true},{"id":1,"text":"a2","done":true}],1], expect: [{"id":2,"text":"b","done":true},{"id":1,"text":"a2","done":false}], label: 'another input' },
          ],
          sol: code`
            export function toggleTodo(todos, id) {
              return todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
            }
          `,
          hint: 'map; ternary on the id; spread the matching todo with done flipped.',
          hint2: "return todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t));",
          why: 'THE signature immutable update: map rebuilds the array, the ternary rebuilds only the matching element, `...t` preserves its other fields. Memorize this line — you will type it hundreds of times.',
        },
        {
          slug: 'remove-todo',
          fn: 'removeTodo',
          desc: 'takes `(todos, id)` and returns a new array without the matching todo.',
          cases: [
            {
              args: [[{ id: 1, text: 'a', done: false }, { id: 2, text: 'b', done: true }], 1],
              expect: [{ id: 2, text: 'b', done: true }],
            },
            { args: [[{ id: 1, text: 'a', done: false }], 9], expect: [{ id: 1, text: 'a', done: false }] },
          ],
          sol: code`
            export function removeTodo(todos, id) {
              return todos.filter((t) => t.id !== id);
            }
          `,
          hint: 'filter keeps everything whose id does NOT match.',
          why: 'Removal is filtering — no splice, no index hunting. An unknown id harmlessly returns an equal (but new) array; delete-twice bugs simply cannot corrupt anything.',
        },
        {
          slug: 'rename-todo',
          fn: 'renameTodo',
          desc: 'takes `(todos, id, text)` and returns a new array with the matching todo\'s text replaced (other fields intact).',
          cases: [
            {
              args: [[{ id: 1, text: 'old', done: true }, { id: 2, text: 'keep', done: false }], 1, 'new'],
              expect: [{ id: 1, text: 'new', done: true }, { id: 2, text: 'keep', done: false }],
            },
            { args: [[{"id":2,"text":"keep","done":true},{"id":1,"text":"old2","done":false}],1,"new"], expect: [{"id":2,"text":"keep","done":true},{"id":1,"text":"new","done":false}], label: 'another input' },
            { args: [[{"id":1,"text":"old","done":false},{"id":2,"text":"keep2","done":true}],1,"new2"], expect: [{"id":1,"text":"new2","done":false},{"id":2,"text":"keep2","done":true}], label: 'another input' },
          ],
          sol: code`
            export function renameTodo(todos, id, text) {
              return todos.map((t) => (t.id === id ? { ...t, text } : t));
            }
          `,
          hint: 'Same shape as toggle, different field.',
          hint2: "return todos.map((t) => (t.id === id ? { ...t, text } : t));",
          why: 'The map-ternary-spread template parameterizes cleanly: swap which field the spread overrides and you have rename, toggle, assign, star, archive… one pattern, every single-item edit.',
        },
        {
          slug: 'clear-completed',
          fn: 'clearCompleted',
          desc: 'takes todos and returns a new array containing only the not-done ones.',
          cases: [
            {
              args: [[{ id: 1, text: 'a', done: true }, { id: 2, text: 'b', done: false }]],
              expect: [{ id: 2, text: 'b', done: false }],
            },
            { args: [[{ id: 1, text: 'a', done: false }]], expect: [{ id: 1, text: 'a', done: false }] },
            { args: [[{"id":2,"text":"b","done":true},{"id":1,"text":"a2","done":false}]], expect: [{"id":1,"text":"a2","done":false}], label: 'another input' },
          ],
          sol: code`
            export function clearCompleted(todos) {
              return todos.filter((t) => !t.done);
            }
          `,
          hint: 'One filter.',
          hint2: "return todos.filter((t) => !t.done);",
          why: 'Bulk removal is the same filter as single removal with a different predicate. The surviving todos are reused by reference — only the list itself is new.',
        },
        {
          slug: 'toggle-all',
          fn: 'toggleAll',
          desc: 'takes todos and returns a new array where ALL todos are marked done — unless every one is already done, in which case all become not-done (the standard toggle-all checkbox behavior).',
          cases: [
            {
              args: [[{ id: 1, text: 'a', done: true }, { id: 2, text: 'b', done: false }]],
              expect: [{ id: 1, text: 'a', done: true }, { id: 2, text: 'b', done: true }],
            },
            {
              args: [[{ id: 1, text: 'a', done: true }, { id: 2, text: 'b', done: true }]],
              expect: [{ id: 1, text: 'a', done: false }, { id: 2, text: 'b', done: false }],
            },
            { args: [[{"id":2,"text":"b","done":true},{"id":1,"text":"a2","done":false}]], expect: [{"id":2,"text":"b","done":true},{"id":1,"text":"a2","done":true}], label: 'another input' },
          ],
          sol: code`
            export function toggleAll(todos) {
              const target = !todos.every((t) => t.done);
              return todos.map((t) => ({ ...t, done: target }));
            }
          `,
          hint: 'Derive the target boolean first (every), then map everything to it.',
          hint2: "const target = !todos.every((t) => t.done); return todos.map((t) => ({ ...t, done: target }));",
          why: 'Derive-then-update: the target state is computed ONCE from the whole list, then applied uniformly. Flipping each todo individually would be a different (and wrong) feature — mixed lists would stay mixed.',
        },
        {
          slug: 'increment-counter',
          fn: 'increment',
          desc: 'takes a state object `{ count, step }` and returns a NEW state with count increased by step (other fields preserved).',
          cases: [
            { args: [{ count: 5, step: 2 }], expect: { count: 7, step: 2 } },
            { args: [{ count: 0, step: 1 }], expect: { count: 1, step: 1 } },
            { args: [{"count":9,"step":7}], expect: {"count":16,"step":7}, label: 'another input' },
          ],
          sol: code`
            export function increment(state) {
              return { ...state, count: state.count + state.step };
            }
          `,
          hint: 'Spread the state, override count.',
          hint2: "return { ...state, count: state.count + state.step };",
          why: 'Object updates mirror array updates: spread the old, override the changed key. The next value is computed FROM the state argument — the pure-function discipline that makes updates predictable under rapid events.',
        },
        {
          slug: 'update-field',
          fn: 'setStateField',
          desc: "a generic field setter: takes `(state, key, value)` and returns a new object with that one key replaced: `setStateField({ a: 1, b: 2 }, 'b', 9)` → `{ a: 1, b: 9 }`. Use a computed property name.",
          cases: [
            { args: [{ a: 1, b: 2 }, 'b', 9], expect: { a: 1, b: 9 } },
            { args: [{ theme: 'light' }, 'theme', 'dark'], expect: { theme: 'dark' } },
            { args: [{ a: 5, b: 7 }, 'b', 15], expect: { a: 5, b: 15 }, label: 'another input' },
          ],
          sol: code`
            export function setStateField(state, key, value) {
              return { ...state, [key]: value };
            }
          `,
          nudge: "The key is a variable, so the new object needs a computed property name.",
          hint: '{ ...state, [key]: value } — square brackets make the key dynamic.',
          why: 'The computed-property spread is the engine under every generic form handler and setState wrapper: one function updates any field immutably. You will meet it again in the forms lesson as updateField.',
        },
        {
          slug: 'select-item-state',
          fn: 'selectItem',
          desc: 'takes `(state, id)` where state is `{ items, selectedId }` and returns a new state with selectedId set to id — clicking the already-selected item deselects it (selectedId becomes null).',
          cases: [
            { args: [{ items: ['a'], selectedId: null }, 2], expect: { items: ['a'], selectedId: 2 } },
            { args: [{ items: ['a'], selectedId: 2 }, 2], expect: { items: ['a'], selectedId: null } },
            { args: [{"items":["a"],"selectedId":null},7], expect: {"items":["a"],"selectedId":7}, label: 'another input' },
          ],
          sol: code`
            export function selectItem(state, id) {
              return { ...state, selectedId: state.selectedId === id ? null : id };
            }
          `,
          hint: 'A ternary comparing the current selection to the clicked id.',
          hint2: "return { ...state, selectedId: state.selectedId === id ? null : id };",
          why: 'Toggle-on-reclick in one expression — the next selection derives from the current one. Note what is NOT here: no copying of the items or the selected object; the id is the whole selection state (last lesson\'s design, this lesson\'s update).',
        },
        {
          slug: 'add-to-cart',
          fn: 'addToCart',
          desc: 'takes `(cart, product)` where cart items are `{ id, name, cents, qty }` and product is `{ id, name, cents }`. If the product is already in the cart, return a new cart with its qty increased by 1; otherwise append it with qty 1.',
          cases: [
            {
              args: [[{ id: 1, name: 'Pen', cents: 100, qty: 2 }], { id: 1, name: 'Pen', cents: 100 }],
              expect: [{ id: 1, name: 'Pen', cents: 100, qty: 3 }],
            },
            {
              args: [[{ id: 1, name: 'Pen', cents: 100, qty: 1 }], { id: 2, name: 'Pad', cents: 300 }],
              expect: [{ id: 1, name: 'Pen', cents: 100, qty: 1 }, { id: 2, name: 'Pad', cents: 300, qty: 1 }],
            },
            { args: [[{"id":1,"name":"Grace","cents":106,"qty":9}],{"id":1,"name":"Linus","cents":107}], expect: [{"id":1,"name":"Grace","cents":106,"qty":10}], label: 'another input' },
          ],
          sol: code`
            export function addToCart(cart, product) {
              const existing = cart.find((i) => i.id === product.id);
              if (existing) {
                return cart.map((i) => (i.id === product.id ? { ...i, qty: i.qty + 1 } : i));
              }
              return [...cart, { ...product, qty: 1 }];
            }
          `,
          nudge: "Two cases: the product is already in the cart (raise its qty) or it is new (append it with qty 1).",
          hint: 'find decides the branch: map-with-increment, or spread-append with qty 1.',
          why: 'Upsert, immutably: a lookup chooses between the change-one idiom and the append idiom. Note `{ ...product, qty: 1 }` also copies the product — the cart must own its rows, not alias the catalog\'s objects.',
        },
        {
          slug: 'change-qty',
          fn: 'changeQty',
          desc: 'takes `(cart, id, qty)` and returns a new cart with that item\'s qty set — but when qty is 0 or less, the item is removed entirely.',
          cases: [
            {
              args: [[{ id: 1, name: 'Pen', cents: 100, qty: 2 }], 1, 5],
              expect: [{ id: 1, name: 'Pen', cents: 100, qty: 5 }],
            },
            {
              args: [[{ id: 1, name: 'Pen', cents: 100, qty: 2 }, { id: 2, name: 'Pad', cents: 300, qty: 1 }], 1, 0],
              expect: [{ id: 2, name: 'Pad', cents: 300, qty: 1 }],
            },
            { args: [[{"id":1,"name":"Grace","cents":106,"qty":9}],1,11], expect: [{"id":1,"name":"Grace","cents":106,"qty":11}], label: 'another input' },
          ],
          sol: code`
            export function changeQty(cart, id, qty) {
              if (qty <= 0) {
                return cart.filter((i) => i.id !== id);
              }
              return cart.map((i) => (i.id === id ? { ...i, qty } : i));
            }
          `,
          hint: 'Branch first on qty <= 0: filter in that case, map otherwise.',
          hint2: "if (qty <= 0) return cart.filter((it) => it.id !== id); return cart.map((it) => (it.id === id ? { ...it, qty } : it));",
          why: 'One user intent ("set the quantity") maps to two structural updates depending on the value — business rules live in the handler, and both branches stay immutable. Stepper-to-zero removing the row is standard cart UX.',
        },
        {
          slug: 'move-up',
          fn: 'moveUp',
          desc: 'takes `(items, id)` with items `{ id, name }` and returns a new array where the matching item swapped places with the one before it. If it is already first (or not found), return a **new copy** in the same order.',
          cases: [
            {
              args: [[{ id: 1, name: 'a' }, { id: 2, name: 'b' }, { id: 3, name: 'c' }], 3],
              expect: [{ id: 1, name: 'a' }, { id: 3, name: 'c' }, { id: 2, name: 'b' }],
            },
            {
              args: [[{ id: 1, name: 'a' }, { id: 2, name: 'b' }], 1],
              expect: [{ id: 1, name: 'a' }, { id: 2, name: 'b' }],
            },
            { args: [[{"id":3,"name":"c2"},{"id":2,"name":"b"},{"id":1,"name":"a2"}],3], expect: [{"id":3,"name":"c2"},{"id":2,"name":"b"},{"id":1,"name":"a2"}], label: 'another input' },
          ],
          sol: code`
            export function moveUp(items, id) {
              const index = items.findIndex((i) => i.id === id);
              const next = [...items];
              if (index > 0) {
                [next[index - 1], next[index]] = [next[index], next[index - 1]];
              }
              return next;
            }
          `,
          hint: 'Copy first, then swapping inside YOUR copy is fine.',
          hint2: "const i = items.findIndex((it) => it.id === id); if (i <= 0) return [...items]; const out = [...items]; [out[i - 1], out[i]] = [out[i], out[i - 1]]; return out;",
          why: 'Immutability is about ownership, not purity theater: once `[...items]` creates an array you own, index assignment inside it is legal — the caller\'s array is untouched. Copy at the boundary, then work freely.',
        },
        {
          slug: 'mark-all-read',
          fn: 'markAllRead',
          desc: 'takes messages `{ id, read }` and returns a new array with every message\'s read set to true (each message a new object).',
          cases: [
            {
              args: [[{ id: 1, read: false }, { id: 2, read: true }]],
              expect: [{ id: 1, read: true }, { id: 2, read: true }],
            },
            { args: [[]], expect: [] },
            { args: [[{"id":2,"read":false},{"id":1,"read":true}]], expect: [{"id":2,"read":true},{"id":1,"read":true}], label: 'another input' },
          ],
          sol: code`
            export function markAllRead(messages) {
              return messages.map((m) => ({ ...m, read: true }));
            }
          `,
          hint: 'map everything through { ...m, read: true }.',
          hint2: "return messages.map((m) => ({ ...m, read: true }));",
          why: 'Bulk edits map every element through the spread-override — compare toggleAll. Each message object is rebuilt because each one changed; the unread badge (a derivation!) falls to zero on its own.',
        },
        {
          slug: 'append-capped',
          fn: 'appendLog',
          desc: 'takes `(entries, entry, max)` — appends the entry string and keeps only the LAST max entries: `appendLog(["a", "b"], "c", 2)` → `["b", "c"]`.',
          cases: [
            { args: [['a', 'b'], 'c', 2], expect: ['b', 'c'] },
            { args: [['a'], 'b', 5], expect: ['a', 'b'] },
            { args: [["b2","a"],"c2",8], expect: ["b2","a","c2"], label: 'another input' },
          ],
          sol: code`
            export function appendLog(entries, entry, max) {
              return [...entries, entry].slice(-max);
            }
          `,
          hint: 'Append, then slice(-max) keeps the tail.',
          hint2: "return [...entries, entry].slice(-max);",
          why: 'Append-with-eviction in one chain: the spread builds the new list, the negative slice trims history. Activity feeds, undo stacks and chat windows all cap state growth exactly like this.',
        },
        {
          slug: 'toggle-flag',
          fn: 'toggleFlag',
          desc: "takes `(state, key)` and returns a new object with that boolean field flipped: `toggleFlag({ open: false, pinned: true }, 'open')` → `{ open: true, pinned: true }`.",
          cases: [
            { args: [{ open: false, pinned: true }, 'open'], expect: { open: true, pinned: true } },
            { args: [{ open: false, pinned: true }, 'pinned'], expect: { open: false, pinned: false } },
            { args: [{"open":true,"pinned":false},"open"], expect: {"open":false,"pinned":false}, label: 'another input' },
          ],
          sol: code`
            export function toggleFlag(state, key) {
              return { ...state, [key]: !state[key] };
            }
          `,
          hint: 'Computed property + negation of the current value.',
          hint2: "return { ...state, [key]: !state[key] };",
          why: 'setStateField\'s sibling for booleans — the next value is read from the CURRENT state and negated, in the same expression that replaces it. Sidebars, modals, mute buttons: one generic flipper.',
        },
        {
          slug: 'merge-settings',
          fn: 'mergeSettings',
          desc: "takes `(settings, patch)` and returns a new object with the patch's keys overriding the current settings: `mergeSettings({ theme: 'light', lang: 'en' }, { theme: 'dark' })` → `{ theme: 'dark', lang: 'en' }`.",
          cases: [
            { args: [{ theme: 'light', lang: 'en' }, { theme: 'dark' }], expect: { theme: 'dark', lang: 'en' } },
            { args: [{ a: 1 }, {}], expect: { a: 1 } },
          ],
          sol: code`
            export function mergeSettings(settings, patch) {
              return { ...settings, ...patch };
            }
          `,
          hint: 'Two spreads in order — later keys win.',
          why: 'The double spread is the immutable PATCH: unchanged keys flow from the old object, the patch overrides what it names, and spread order decides the winner. This is also exactly how setState-with-objects merged in classic React.',
        },
        {
          slug: 'dismiss-by-id',
          fn: 'dismiss',
          desc: 'takes `(notifications, id)` with items `{ id, text }` and returns a new array without the dismissed one — plus the generic lesson: works for ANY id-keyed list.',
          cases: [
            {
              args: [[{ id: 'a', text: 'Saved' }, { id: 'b', text: 'Error' }], 'a'],
              expect: [{ id: 'b', text: 'Error' }],
            },
            { args: [[{ id: 'a', text: 'Saved' }], 'zzz'], expect: [{ id: 'a', text: 'Saved' }] },
          ],
          sol: code`
            export function dismiss(notifications, id) {
              return notifications.filter((n) => n.id !== id);
            }
          `,
          hint: 'The removal filter, with string ids this time.',
          why: 'Identical to removeTodo with string keys — the idioms are type-agnostic. Toast stacks, alert bars, undo chips: one filter. When you find yourself writing it a third time, extract the generic removeById(list, id).',
        },
        {
          slug: 'undoable-set',
          fn: 'setWithHistory',
          desc: 'takes `(state, value)` where state is `{ value, history }` and returns a new state: the old value pushed onto a NEW history array, and the new value installed. `setWithHistory({ value: 1, history: [] }, 5)` → `{ value: 5, history: [1] }`.',
          cases: [
            { args: [{ value: 1, history: [] }, 5], expect: { value: 5, history: [1] } },
            { args: [{ value: 5, history: [1] }, 9], expect: { value: 9, history: [1, 5] } },
            { args: [{"value":5,"history":[]},10], expect: {"value":10,"history":[5]}, label: 'another input' },
          ],
          sol: code`
            export function setWithHistory(state, value) {
              return { value, history: [...state.history, state.value] };
            }
          `,
          hint: 'The new history is [...old history, old value].',
          hint2: "return { value, history: [...state.history, state.value] };",
          why: 'Undo support falls out of immutability almost for free: because nothing is ever overwritten in place, remembering the past is just keeping references. The nested history array gets its own spread — new containers along every changed path.',
        },
      ],
      (p) =>
        immutEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a handler \`${p.fn}\` that ${p.desc}\n\n**Immutability is graded:** the tests deep-snapshot your arguments before the call, verify them unchanged after, and require the returned value to be a new object/array.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    immutEx({
      slug: 'challenge-todos-reducer',
      title: 'Challenge: the todos reducer',
      prompt: `Unify the handlers into one **reducer** — the (state, action) => nextState shape of useReducer and Redux. Export \`todosReducer(todos, action)\` handling:

- \`{ type: 'add', text }\` → append \`{ id: max+1 (1 if empty), text, done: false }\`
- \`{ type: 'toggle', id }\` → flip that todo's done
- \`{ type: 'remove', id }\` → drop that todo
- \`{ type: 'clearCompleted' }\` → keep only not-done todos
- any other type → return a shallow **copy** of the todos array unchanged

Never mutate the input.\n\n**Immutability is graded:** inputs are snapshotted and compared after the call; the return value must be a new array.`,
      fn: 'todosReducer',
      cases: [
        {
          args: [[{ id: 1, text: 'a', done: false }], { type: 'add', text: 'b' }],
          expect: [{ id: 1, text: 'a', done: false }, { id: 2, text: 'b', done: false }],
        },
        {
          args: [[{ id: 1, text: 'a', done: false }], { type: 'toggle', id: 1 }],
          expect: [{ id: 1, text: 'a', done: true }],
        },
        {
          args: [[{ id: 1, text: 'a', done: false }, { id: 2, text: 'b', done: true }], { type: 'remove', id: 1 }],
          expect: [{ id: 2, text: 'b', done: true }],
        },
        {
          args: [[{ id: 1, text: 'a', done: true }, { id: 2, text: 'b', done: false }], { type: 'clearCompleted' }],
          expect: [{ id: 2, text: 'b', done: false }],
        },
        {
          args: [[{ id: 1, text: 'a', done: false }], { type: 'unknown-event' }],
          expect: [{ id: 1, text: 'a', done: false }],
        },
      ],
      difficulty: 3,
      starter: code`
        export function todosReducer(todos, action) {
          switch (action.type) {
            // case 'add': ...
            default:
              return [...todos];
          }
        }
      `,
      solution: code`
        export function todosReducer(todos, action) {
          switch (action.type) {
            case 'add': {
              const id = todos.length === 0 ? 1 : Math.max(...todos.map((t) => t.id)) + 1;
              return [...todos, { id, text: action.text, done: false }];
            }
            case 'toggle':
              return todos.map((t) => (t.id === action.id ? { ...t, done: !t.done } : t));
            case 'remove':
              return todos.filter((t) => t.id !== action.id);
            case 'clearCompleted':
              return todos.filter((t) => !t.done);
            default:
              return [...todos];
          }
        }
      `,
      hints: [
        'Each case is one of the handlers you already wrote — a reducer is just their switchboard.',
        'The default case still must not return the input array itself here — return a copy.',
      ],
      explanation:
        'A reducer centralizes every legal state transition behind named actions: the component dispatches intent ({ type: "toggle", id }), the reducer owns the how. Each branch is one of this lesson\'s idioms, which is the real insight — "reducers" are nothing but your immutable handlers gathered into one testable function. This exact signature is what React\'s useReducer wants.',
    }),
  ]
);
