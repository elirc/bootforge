import { lesson, quiz, fnEx, variants, code } from '../_lib.mjs';
import { immutEx } from './_react.mjs';

export default lesson(
  'state-thinking',
  'State: the Minimal Source of Truth',
  `
## Store little, derive much

State is the data that must survive between renders because nothing else can reproduce it: what the user typed, which tab they chose, what the server sent. Everything computable **from** that does not belong in state — it belongs in plain expressions at render time:

\`\`\`js
// state: the source of truth
const state = { todos: [...], filter: 'active' };

// derived at render — NOT stored:
const visible = todos.filter((t) => !t.done);
const remaining = todos.filter((t) => !t.done).length;
const allDone = todos.every((t) => t.done);
\`\`\`

Why so strict? Because every stored copy of derivable data is a synchronization bug waiting to happen: store \`remaining\` next to \`todos\` and one day a code path updates one but not the other — now the badge says 3 while the list shows 2. Derived values recomputed from the single source **cannot** disagree with it.

The litmus test for every field: *"Can I compute this from something I already store?"* Yes → derive it. The classic applications: store the selected **id**, derive the selected object; store the search **query**, derive the matching rows; store raw **cents**, derive the formatted string.

This lesson is pure derivation practice: given state, compute view data. No elements — just the functions that would sit at the top of your components.

### Common mistakes

- Mirroring props into state "to be safe" — now there are two truths and they drift.
- Storing the whole selected object; after an edit, the list has the new data and your copy has the old.
- Storing formatted strings (\`'$19.99'\`) instead of raw data (\`1999\`) — formatting is derivation too.
`,
  [
    quiz({
      slug: 'quiz-what-is-state',
      prompt: 'A todo app stores: the todos array, the filter choice, AND a `remainingCount` number it updates on every change. What is wrong?',
      options: [
        'remainingCount is derivable from todos; compute it during render',
        'The filter choice should be derived too, from whichever todos are visible',
        'Nothing: storing counts is needed for speed, since recounting each render is slow',
        'Todos should be stored as a string for efficiency',
      ],
      answer: 0,
      explanation:
        'Storing remainingCount creates a second truth that can drift from the first. Counting a few hundred todos is nanoseconds — the "optimization" buys nothing and costs a synchronization invariant that every future code path must maintain by hand. todos and filter are genuine state (nothing can recompute them); the count never was.',
    }),
    quiz({
      slug: 'quiz-selected-id',
      prompt: 'A list with a detail pane: the user clicks a row and you show its details. What goes in state?',
      options: [
        "The selected item's id",
        'A deep copy of the selected object, so it is safe from changes',
        'Both the id and a copy of the object',
        'The index of the clicked row',
      ],
      answer: 0,
      explanation:
        'Store the reference (id), derive the data. A stored copy goes stale the moment the item is edited or refetched; an index breaks when the list is sorted or filtered. `items.find(i => i.id === selectedId)` is always current — and handles deletion by returning undefined, which your render can treat as "nothing selected".',
    }),
    quiz({
      slug: 'quiz-props-to-state',
      prompt: 'A component receives `user` as a prop and copies it into its own state "so it can use it". Why is this an anti-pattern?',
      options: [
        'The copy is taken once, so later updates to the user prop never reach it',
        'Props are too slow to read on every render',
        'It crashes, because a component cannot read the same value from props and state',
        'It is fine: useState re-reads its initial value whenever the prop changes',
      ],
      answer: 0,
      explanation:
        'Nothing updates the copy — initialization is not synchronization. The component shows old data while its parent has new data: the drift bug in its purest form. Use props directly; state enters only for data the component itself owns (e.g. an edit draft, deliberately snapshotted).',
    }),
    quiz({
      slug: 'quiz-raw-vs-formatted',
      prompt: 'For a price the user can edit and the app must total, which belongs in state?',
      options: [
        'The raw integer cents',
        "The display string '$19.99', since that is what the user sees",
        'Both the cents and the formatted string',
        'The formatted string plus a parsed copy for math',
      ],
      answer: 0,
      explanation:
        'Store the canonical form, derive every presentation: the "$19.99" display, the sum, and validity all come from the cents. A stored "$19.99" must be re-parsed for arithmetic (fragile) or accompanied by a cents copy (drift). One raw value → formatted string, totals, comparisons, all recomputed and all guaranteed consistent.',
    }),
    ...variants(
      [
        {
          slug: 'cart-total',
          fn: 'cartTotal',
          desc: 'takes cart items `{ cents, qty }` and returns the total in cents: sum of cents × qty.',
          cases: [
            { args: [[{ cents: 500, qty: 2 }, { cents: 100, qty: 3 }]], expect: 1300 },
            { args: [[]], expect: 0 },
          ],
          sol: code`
            export function cartTotal(items) {
              let total = 0;
              for (const item of items) total += item.cents * item.qty;
              return total;
            }
          `,
          hint: 'Accumulate cents * qty; start at 0 so the empty cart works.',
          why: 'The cart badge, the checkout button, the "free shipping at $50" banner — all read this one derivation. None of them stores a total; the items array is the only truth.',
        },
        {
          slug: 'remaining-todos',
          fn: 'remainingCount',
          desc: 'takes todos `{ text, done }` and returns how many are not done.',
          cases: [
            { args: [[{ text: 'a', done: false }, { text: 'b', done: true }, { text: 'c', done: false }]], expect: 2 },
            { args: [[]], expect: 0 },
          ],
          sol: code`
            export function remainingCount(todos) {
              return todos.filter((t) => !t.done).length;
            }
          `,
          hint: 'filter + length.',
          why: 'The exact counter from the quiz, implemented the right way: recomputed from todos on demand. It is impossible for this number to disagree with the list it summarizes.',
        },
        {
          slug: 'completed-percent',
          fn: 'completedPercent',
          desc: 'takes todos `{ done }` and returns the percentage completed, rounded with Math.round; an empty list is 0 (not NaN!).',
          cases: [
            { args: [[{ done: true }, { done: false }, { done: true }]], expect: 67 },
            { args: [[{ done: false }]], expect: 0 },
            { args: [[]], expect: 0 },
          ],
          sol: code`
            export function completedPercent(todos) {
              if (todos.length === 0) return 0;
              const done = todos.filter((t) => t.done).length;
              return Math.round((done / todos.length) * 100);
            }
          `,
          hint: 'Guard the empty list first — 0/0 is NaN, not an error.',
          why: 'Derivations still need edge-case care: the empty-list guard keeps NaN out of your progress bar. 2/3 → 66.67 → 67 via Math.round, computed fresh every render.',
        },
        {
          slug: 'filtered-todos',
          fn: 'visibleTodos',
          immut: true,
          desc: "takes `(todos, filter)` where filter is `'all'`, `'active'`, or `'completed'`, returning the todos that filter shows (active = not done). Always return a new array (for `'all'` too) and leave the input untouched.",
          cases: [
            {
              args: [[{ text: 'a', done: false }, { text: 'b', done: true }], 'active'],
              expect: [{ text: 'a', done: false }],
            },
            {
              args: [[{ text: 'a', done: false }, { text: 'b', done: true }], 'completed'],
              expect: [{ text: 'b', done: true }],
            },
            {
              args: [[{ text: 'a', done: false }, { text: 'b', done: true }], 'all'],
              expect: [{ text: 'a', done: false }, { text: 'b', done: true }],
            },
          ],
          sol: code`
            export function visibleTodos(todos, filter) {
              if (filter === 'active') return todos.filter((t) => !t.done);
              if (filter === 'completed') return todos.filter((t) => t.done);
              return [...todos];
            }
          `,
          hint: 'Branch on the filter string; two filters and a copy.',
          why: 'THE two-piece state design: the full todos array plus a tiny filter string. The visible list is derived by combining them — storing a separate visibleTodos array would desynchronize on the very first toggle.',
        },
        {
          slug: 'selected-item',
          fn: 'selectedItem',
          desc: 'takes `(items, selectedId)` with items `{ id, name }` and returns the matching item object, or `null` when no id matches (including selectedId null).',
          cases: [
            { args: [[{ id: 1, name: 'a' }, { id: 2, name: 'b' }], 2], expect: { id: 2, name: 'b' } },
            { args: [[{ id: 1, name: 'a' }], 9], expect: null },
            { args: [[], null], expect: null },
          ],
          sol: code`
            export function selectedItem(items, selectedId) {
              return items.find((i) => i.id === selectedId) ?? null;
            }
          `,
          hint: 'find, with ?? null to normalize undefined.',
          why: 'The quiz answer as code: state keeps only the id; this derivation produces the current object every render. Delete the item and it yields null — the detail pane empties itself with zero cleanup code.',
        },
        {
          slug: 'page-slice',
          fn: 'pageItems',
          desc: 'takes `(items, page, pageSize)` (page is 1-based) and returns that page\'s slice of the array.',
          cases: [
            { args: [['a', 'b', 'c', 'd', 'e'], 2, 2], expect: ['c', 'd'] },
            { args: [['a', 'b'], 1, 10], expect: ['a', 'b'] },
            { args: [['a'], 3, 2], expect: [] },
          ],
          sol: code`
            export function pageItems(items, page, pageSize) {
              const start = (page - 1) * pageSize;
              return items.slice(start, start + pageSize);
            }
          `,
          hint: 'start = (page - 1) * pageSize; slice(start, start + pageSize).',
          why: 'Client-side pagination state is just `page` — one number. The visible window derives from it, mirroring exactly what LIMIT/OFFSET did in SQL; past-the-end pages come back [] for free.',
        },
        {
          slug: 'status-counts',
          fn: 'statusCounts',
          desc: 'takes todos `{ done }` and returns `{ active, completed }` counts in one pass.',
          cases: [
            { args: [[{ done: false }, { done: true }, { done: false }]], expect: { active: 2, completed: 1 } },
            { args: [[]], expect: { active: 0, completed: 0 } },
          ],
          sol: code`
            export function statusCounts(todos) {
              const counts = { active: 0, completed: 0 };
              for (const t of todos) {
                if (t.done) counts.completed++;
                else counts.active++;
              }
              return counts;
            }
          `,
          hint: 'One loop, two counters in an object.',
          why: 'Tab badges ("Active (2) / Completed (1)") read one derived object. A single pass beats two filters when you need both numbers — derivations can still be written well.',
        },
        {
          slug: 'search-items',
          fn: 'searchItems',
          desc: 'takes `(items, query)` with items `{ id, name }` and returns those whose name contains the query, case-insensitively.',
          cases: [
            { args: [[{ id: 1, name: 'Keyboard' }, { id: 2, name: 'Mouse' }], 'key'], expect: [{ id: 1, name: 'Keyboard' }] },
            { args: [[{ id: 1, name: 'Keyboard' }], 'zzz'], expect: [] },
          ],
          sol: code`
            export function searchItems(items, query) {
              const q = query.toLowerCase();
              return items.filter((i) => i.name.toLowerCase().includes(q));
            }
          `,
          hint: 'Lowercase both sides, filter with includes.',
          why: 'State: the query string the user typed. Derived: the matches. Type a character → state changes → the same derivation reruns on new input. The search "feature" is one stored string and one pure function.',
        },
        {
          slug: 'is-dirty',
          fn: 'isDirty',
          desc: 'takes `(draft, saved)` — two flat objects — and returns whether any value differs (compare with JSON.stringify for this exercise; both objects have the same keys in the same order).',
          cases: [
            { args: [{ name: 'Ada', bio: 'x' }, { name: 'Ada', bio: 'x' }], expect: false },
            { args: [{ name: 'Ada', bio: 'y' }, { name: 'Ada', bio: 'x' }], expect: true },
          ],
          sol: code`
            export function isDirty(draft, saved) {
              return JSON.stringify(draft) !== JSON.stringify(saved);
            }
          `,
          hint: 'Stringify both and compare.',
          why: 'The "unsaved changes" indicator and the disabled Save button both derive from draft-vs-saved — no storedIsDirty flag to forget to reset. State: two snapshots. Everything else: comparison.',
        },
        {
          slug: 'order-summary',
          fn: 'orderSummary',
          desc: 'takes `(items, taxRate)` with items `{ cents, qty }` and returns `{ subtotal, tax, total }` in cents, tax rounded with Math.round.',
          cases: [
            { args: [[{ cents: 1000, qty: 2 }], 0.08], expect: { subtotal: 2000, tax: 160, total: 2160 } },
            { args: [[], 0.08], expect: { subtotal: 0, tax: 0, total: 0 } },
          ],
          sol: code`
            export function orderSummary(items, taxRate) {
              let subtotal = 0;
              for (const item of items) subtotal += item.cents * item.qty;
              const tax = Math.round(subtotal * taxRate);
              return { subtotal, tax, total: subtotal + tax };
            }
          `,
          hint: 'Sum first; tax and total build on the subtotal.',
          why: 'A chain of derivations: subtotal from items, tax from subtotal, total from both — computed in order, returned together. The checkout screen re-derives all three from the cart on every render, so no step can go stale.',
        },
        {
          slug: 'can-checkout',
          fn: 'canCheckout',
          desc: 'takes cart items `{ cents, qty }` and returns whether checkout is allowed: at least one item AND every qty is greater than 0.',
          cases: [
            { args: [[{ cents: 100, qty: 1 }]], expect: true },
            { args: [[{ cents: 100, qty: 0 }]], expect: false },
            { args: [[]], expect: false },
          ],
          sol: code`
            export function canCheckout(items) {
              return items.length > 0 && items.every((i) => i.qty > 0);
            }
          `,
          hint: 'Two conditions: non-empty, and every qty positive.',
          why: 'Button disabled-ness is derived truth, not stored truth — a `canCheckout` flag in state would need updating from every code path that touches the cart. This recomputes from the cart itself, so it is simply always right.',
        },
        {
          slug: 'format-duration',
          fn: 'formatDuration',
          desc: "takes total seconds and returns `'m:ss'` — minutes, a colon, and zero-padded seconds: `formatDuration(125)` → `'2:05'`.",
          cases: [
            { args: [125], expect: '2:05' },
            { args: [59], expect: '0:59' },
            { args: [600], expect: '10:00' },
          ],
          sol: code`
            export function formatDuration(totalSeconds) {
              const m = Math.floor(totalSeconds / 60);
              const s = totalSeconds % 60;
              return m + ':' + String(s).padStart(2, '0');
            }
          `,
          hint: 'floor-divide for minutes, remainder for seconds, padStart(2, "0").',
          why: 'A timer stores ONE number (elapsed seconds); the pretty string is derived at render. Storing the formatted string would mean re-parsing it to add a second — raw data in state, formatting at the edge, always.',
        },
        {
          slug: 'visible-sorted',
          fn: 'visibleSorted',
          immut: true,
          desc: "a two-step derivation: takes `(items, query, sortBy)` with items `{ id, name, cents }`; filters by case-insensitive name match, then sorts the result by `sortBy` — `'name'` (ascending, use < comparison) or `'cents'` (ascending). Does not mutate the input.",
          cases: [
            {
              args: [[{ id: 1, name: 'Desk', cents: 900 }, { id: 2, name: 'Door', cents: 100 }, { id: 3, name: 'Mat', cents: 500 }], 'd', 'cents'],
              expect: [{ id: 2, name: 'Door', cents: 100 }, { id: 1, name: 'Desk', cents: 900 }],
            },
            {
              args: [[{ id: 1, name: 'b', cents: 2 }, { id: 2, name: 'a', cents: 1 }], '', 'name'],
              expect: [{ id: 2, name: 'a', cents: 1 }, { id: 1, name: 'b', cents: 2 }],
            },
          ],
          sol: code`
            export function visibleSorted(items, query, sortBy) {
              const q = query.toLowerCase();
              const matching = items.filter((i) => i.name.toLowerCase().includes(q));
              matching.sort((a, b) => {
                if (sortBy === 'name') return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
                return a.cents - b.cents;
              });
              return matching;
            }
          `,
          hint: 'filter returns a NEW array — sorting that copy is safe. Branch inside the comparator.',
          why: 'State is three small values (items, query, sortBy); the on-screen list is one pipeline over them. Note the trick: filter() already produced a fresh array, so sorting it in place mutates nothing the caller owns.',
        },
      ],
      (p) =>
        (p.immut ? immutEx : fnEx)({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'challenge-view-model',
      title: 'Challenge: derive the whole view-model',
      prompt: `A todo screen stores ONLY this state: \`{ todos: [{ id, text, done }], filter: 'all' | 'active' | 'completed' }\`.

Export \`deriveView(state)\` returning everything the UI needs, all derived:

- \`visible\`: todos the current filter shows (active = not done), in original order
- \`remaining\`: count of not-done todos (regardless of filter)
- \`allDone\`: whether every todo is done (true when the list is empty)
- \`summary\`: the string \`'<remaining> left'\`, e.g. \`'2 left'\`
- \`emptyMessage\`: \`null\` when \`visible\` is non-empty; otherwise \`'Nothing here'\` for filters \`'active'\`/\`'completed'\` or \`'Add your first todo'\` for \`'all'\``,
      fn: 'deriveView',
      cases: [
        {
          args: [
            {
              todos: [
                { id: 1, text: 'a', done: true },
                { id: 2, text: 'b', done: false },
              ],
              filter: 'active',
            },
          ],
          expect: {
            visible: [{ id: 2, text: 'b', done: false }],
            remaining: 1,
            allDone: false,
            summary: '1 left',
            emptyMessage: null,
          },
        },
        {
          args: [{ todos: [{ id: 1, text: 'a', done: true }], filter: 'active' }],
          expect: { visible: [], remaining: 0, allDone: true, summary: '0 left', emptyMessage: 'Nothing here' },
        },
        {
          args: [{ todos: [], filter: 'all' }],
          expect: { visible: [], remaining: 0, allDone: true, summary: '0 left', emptyMessage: 'Add your first todo' },
        },
        {
          args: [{ todos: [{ id: 1, text: 'a', done: true }, { id: 2, text: 'b', done: false }], filter: 'all' }],
          expect: {
            visible: [{ id: 1, text: 'a', done: true }, { id: 2, text: 'b', done: false }],
            remaining: 1,
            allDone: false,
            summary: '1 left',
            emptyMessage: null,
          },
        },
        {
          args: [{ todos: [{ id: 1, text: 'a', done: true }, { id: 2, text: 'b', done: false }], filter: 'completed' }],
          expect: { visible: [{ id: 1, text: 'a', done: true }], remaining: 1, allDone: false, summary: '1 left', emptyMessage: null },
        },
      ],
      difficulty: 3,
      starter: 'export function deriveView(state) {\n  // compute every field from state.todos and state.filter\n}\n',
      solution: code`
        export function deriveView(state) {
          const { todos, filter } = state;
          let visible;
          if (filter === 'active') visible = todos.filter((t) => !t.done);
          else if (filter === 'completed') visible = todos.filter((t) => t.done);
          else visible = [...todos];
          const remaining = todos.filter((t) => !t.done).length;
          const allDone = todos.every((t) => t.done);
          let emptyMessage = null;
          if (visible.length === 0) {
            emptyMessage = filter === 'all' ? 'Add your first todo' : 'Nothing here';
          }
          return { visible, remaining, allDone, summary: remaining + ' left', emptyMessage };
        }
      `,
      hints: [
        'Each output field is one small derivation — write them one at a time.',
        'remaining counts across ALL todos, not just the visible ones.',
        'emptyMessage depends on both the visible result and which filter produced it.',
      ],
      explanation:
        'Two stored values fan out into five rendered facts, every one recomputed per call, so no combination of toggles and filter switches can ever show contradictory UI. This function is what the body of a real todo component looks like above its return statement — and because it is pure, it tests like this, without rendering anything.',
    }),
  ]
);
