import { lesson, quiz, fnEx, variants, code } from '../_lib.mjs';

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
        'remainingCount can be derived from todos, so storing it can drift',
        'The filter choice should also be derived from the todos instead of being stored',
        'Nothing — caching counts in state is required for performance',
        'Todos should be stored as a string for efficiency',
      ],
      answer: 0,
      explanation:
        'Counting a few hundred todos is nanoseconds — the "optimization" buys nothing and costs a synchronization invariant that every future code path must maintain by hand. todos and filter are genuine state (nothing can recompute them); the count never was.',
    }),
    quiz({
      slug: 'quiz-selected-id',
      prompt: 'A list with a detail pane: the user clicks a row and you show its details. What goes in state?',
      options: [
        "The selected item's id; the object is found in the list",
        'A deep copy of the selected object, so it is safe from any later changes to the list',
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
        'The copy is taken once, so a later updated user is ignored',
        'Props are too slow to read on every render',
        'It crashes — props cannot be read inside components',
        'It is fine; React keeps the copy synchronized with the prop automatically on update',
      ],
      answer: 0,
      explanation:
        'Nothing updates the copy — initialization is not synchronization. The component shows old data while its parent has new data: the drift bug in its purest form. Use props directly; state enters only for data the component itself owns (e.g. an edit draft, deliberately snapshotted).',
    }),
    quiz({
      slug: 'quiz-raw-vs-formatted',
      prompt: 'For a price the user can edit and the app must total, which belongs in state?',
      options: [
        "The raw integer cents — '$19.99', the sum, and validity are all derived from it",
        "The display string '$19.99', since that is what the user sees",
        'Both the cents and the formatted string',
        'The formatted string plus a parsed copy for math',
      ],
      answer: 0,
      explanation:
        'Store the canonical form, derive every presentation. A stored "$19.99" must be re-parsed for arithmetic (fragile) or accompanied by a cents copy (drift). One raw value → formatted string, totals, comparisons, all recomputed and all guaranteed consistent.',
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
          slug: 'cart-count',
          fn: 'cartCount',
          desc: 'takes cart items `{ cents, qty }` and returns the total number of units (sum of qty).',
          cases: [
            { args: [[{ cents: 500, qty: 2 }, { cents: 100, qty: 3 }]], expect: 5 },
            { args: [[]], expect: 0 },
            { args: [[{"cents":105,"qty":9},{"cents":504,"qty":7}]], expect: 16, label: 'another input' },
          ],
          sol: code`
            export function cartCount(items) {
              return items.reduce((sum, item) => sum + item.qty, 0);
            }
          `,
          hint: 'reduce with a 0 seed — or a loop.',
          hint2: "return items.reduce((sum, it) => sum + it.qty, 0);",
          why: 'Same source array, different fold. When one array can answer five questions, the design is right; when five stored numbers try to stay in step with one array, it is not.',
        },
        {
          slug: 'remaining-todos',
          fn: 'remainingCount',
          desc: 'takes todos `{ text, done }` and returns how many are not done.',
          cases: [
            { args: [[{ text: 'a', done: false }, { text: 'b', done: true }, { text: 'c', done: false }]], expect: 2 },
            { args: [[]], expect: 0 },
            { args: [[{"text":"c","done":true},{"text":"b2","done":false},{"text":"a","done":true}]], expect: 1, label: 'another input' },
          ],
          sol: code`
            export function remainingCount(todos) {
              return todos.filter((t) => !t.done).length;
            }
          `,
          hint: 'filter + length.',
          hint2: "return todos.filter((t) => !t.done).length;",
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
          hint2: "if (!todos.length) return 0; return Math.round((todos.filter((t) => t.done).length / todos.length) * 100);",
          why: 'Derivations still need edge-case care: the empty-list guard keeps NaN out of your progress bar. 2/3 → 66.67 → 67 via Math.round, computed fresh every render.',
        },
        {
          slug: 'filtered-todos',
          fn: 'visibleTodos',
          desc: "takes `(todos, filter)` where filter is `'all'`, `'active'`, or `'completed'`, returning the todos that filter shows (active = not done). Return a new array; `'all'` may return a copy or the same shape.",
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
          hint2: "filter === 'active' ? todos.filter((t) => !t.done) : filter === 'completed' ? todos.filter((t) => t.done) : [...todos]",
          why: 'THE two-piece state design: the full todos array plus a tiny filter string. The visible list is derived by combining them — storing a separate visibleTodos array would desynchronize on the very first toggle.',
        },
        {
          slug: 'full-name',
          fn: 'fullName',
          desc: "takes a user `{ first, last }` and returns `first + ' ' + last`, trimmed — so a missing (empty-string) last name doesn't leave a trailing space.",
          cases: [
            { args: [{ first: 'Ada', last: 'Lovelace' }], expect: 'Ada Lovelace' },
            { args: [{ first: 'Cher', last: '' }], expect: 'Cher' },
            { args: [{"first":"Grace","last":"Grace"}], expect: "Grace Grace", label: 'another input' },
          ],
          sol: code`
            export function fullName(user) {
              return (user.first + ' ' + user.last).trim();
            }
          `,
          hint: 'Concatenate then trim.',
          hint2: "return (user.first + ' ' + user.last).trim();",
          why: 'The textbook derived field. Apps that STORE fullName alongside first/last inevitably ship the bug where renaming updates two of the three. Derive it and the bug is unrepresentable.',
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
          hint2: "return items.find((it) => it.id === selectedId) ?? null;",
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
          nudge: "Page 1 starts at index 0, so page p starts at (p - 1) * pageSize.",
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
            { args: [[{"done":true},{"done":false},{"done":true}]], expect: {"active":1,"completed":2}, label: 'another input' },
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
          hint2: "const out = { active: 0, completed: 0 }; for (const t of todos) t.done ? out.completed++ : out.active++; return out;",
          why: 'Tab badges ("Active (2) / Completed (1)") read one derived object. A single pass beats two filters when you need both numbers — derivations can still be written well.',
        },
        {
          slug: 'search-items',
          fn: 'searchItems',
          desc: 'takes `(items, query)` with items `{ id, name }` and returns those whose name contains the query, case-insensitively.',
          cases: [
            { args: [[{ id: 1, name: 'Keyboard' }, { id: 2, name: 'Mouse' }], 'key'], expect: [{ id: 1, name: 'Keyboard' }] },
            { args: [[{ id: 1, name: 'Keyboard' }], 'zzz'], expect: [] },
            { args: [[{"id":2,"name":"Alan"},{"id":1,"name":"Margaret"}],"key2"], expect: [], label: 'another input' },
          ],
          sol: code`
            export function searchItems(items, query) {
              const q = query.toLowerCase();
              return items.filter((i) => i.name.toLowerCase().includes(q));
            }
          `,
          hint: 'Lowercase both sides, filter with includes.',
          hint2: "const q = query.toLowerCase(); return items.filter((it) => it.name.toLowerCase().includes(q));",
          why: 'State: the query string the user typed. Derived: the matches. Type a character → state changes → the same derivation reruns on new input. The search "feature" is one stored string and one pure function.',
        },
        {
          slug: 'next-id',
          fn: 'nextId',
          desc: 'takes items `{ id }` and returns the next id: one more than the current maximum, or 1 for an empty array. (Derive it — don\'t store a counter that can drift from the list.)',
          cases: [
            { args: [[{ id: 3 }, { id: 7 }, { id: 2 }]], expect: 8 },
            { args: [[]], expect: 1 },
            { args: [[{"id":2},{"id":7},{"id":3}]], expect: 8, label: 'another input' },
          ],
          sol: code`
            export function nextId(items) {
              if (items.length === 0) return 1;
              return Math.max(...items.map((i) => i.id)) + 1;
            }
          `,
          hint: 'Math.max over the mapped ids, plus one; special-case empty.',
          hint2: "return items.length ? Math.max(...items.map((it) => it.id)) + 1 : 1;",
          why: 'Even id generation can be a derivation in client-side state: max + 1 cannot collide with existing items and cannot drift the way a separately stored counter can. (Server data uses real database ids — this is for local-only lists.)',
        },
        {
          slug: 'all-done',
          fn: 'allDone',
          desc: 'takes todos `{ done }` and returns whether every todo is done. Empty list → `true` (that is what `every` returns, and it reads correctly: nothing is left undone).',
          cases: [
            { args: [[{ done: true }, { done: true }]], expect: true },
            { args: [[{ done: true }, { done: false }]], expect: false },
            { args: [[]], expect: true },
          ],
          sol: code`
            export function allDone(todos) {
              return todos.every((t) => t.done);
            }
          `,
          hint: 'Array.prototype.every.',
          hint2: "return todos.every((t) => t.done);",
          why: 'Drives the "toggle all" checkbox state. The empty-list-is-true convention (vacuous truth) matches both `every`\'s semantics and the UI intuition — with no todos, there is nothing outstanding.',
        },
        {
          slug: 'is-dirty',
          fn: 'isDirty',
          desc: 'takes `(draft, saved)` — two flat objects — and returns whether any value differs (compare with JSON.stringify for this exercise; both objects have the same keys in the same order).',
          cases: [
            { args: [{ name: 'Ada', bio: 'x' }, { name: 'Ada', bio: 'x' }], expect: false },
            { args: [{ name: 'Ada', bio: 'y' }, { name: 'Ada', bio: 'x' }], expect: true },
            { args: [{"name":"Grace","bio":"x2"},{"name":"Linus","bio":"x"}], expect: true, label: 'another input' },
          ],
          sol: code`
            export function isDirty(draft, saved) {
              return JSON.stringify(draft) !== JSON.stringify(saved);
            }
          `,
          hint: 'Stringify both and compare.',
          hint2: "return JSON.stringify(draft) !== JSON.stringify(saved);",
          why: 'The "unsaved changes" indicator and the disabled Save button both derive from draft-vs-saved — no storedIsDirty flag to forget to reset. State: two snapshots. Everything else: comparison.',
        },
        {
          slug: 'order-summary',
          fn: 'orderSummary',
          desc: 'takes `(items, taxRate)` with items `{ cents, qty }` and returns `{ subtotal, tax, total }` in cents, tax rounded with Math.round.',
          cases: [
            { args: [[{ cents: 1000, qty: 2 }], 0.08], expect: { subtotal: 2000, tax: 160, total: 2160 } },
            { args: [[], 0.08], expect: { subtotal: 0, tax: 0, total: 0 } },
            { args: [[{"cents":1004,"qty":7}],0.16], expect: {"subtotal":7028,"tax":1124,"total":8152}, label: 'another input' },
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
          hint2: "subtotal = sum of cents * qty; tax = Math.round(subtotal * taxRate); total = subtotal + tax.",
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
          hint2: "return items.length > 0 && items.every((it) => it.qty > 0);",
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
          hint2: "Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0')",
          why: 'A timer stores ONE number (elapsed seconds); the pretty string is derived at render. Storing the formatted string would mean re-parsing it to add a second — raw data in state, formatting at the edge, always.',
        },
        {
          slug: 'unread-count',
          fn: 'unreadBadge',
          desc: "takes messages `{ read }` and returns the badge string: `''` (empty) when everything is read, the count as a string up to 99, or `'99+'` beyond: `unreadBadge([{read:false}])` → `'1'`.",
          cases: [
            { args: [[{ read: true }, { read: true }]], expect: '' },
            { args: [[{ read: false }, { read: true }, { read: false }]], expect: '2' },
            { args: [[{"read":false},{"read":false}]], expect: "2", label: 'another input' },
          ],
          sol: code`
            export function unreadBadge(messages) {
              const n = messages.filter((m) => !m.read).length;
              if (n === 0) return '';
              return n > 99 ? '99+' : String(n);
            }
          `,
          nudge: "Three display forms: nothing unread, a small count, and a capped count; read the prompt for the cap.",
          hint: 'Count first, then map the count to its display form.',
          why: 'Two derivation layers: a count from the data, then a display policy (hide zero, cap at 99+) from the count. Both recompute from messages — mark-all-as-read updates the badge with no badge-specific code.',
        },
        {
          slug: 'progress-label',
          fn: 'progressLabel',
          desc: "takes todos `{ done }` and returns `'<completed> of <total> done'`, e.g. `'2 of 5 done'` (works for empty: `'0 of 0 done'`).",
          cases: [
            { args: [[{ done: true }, { done: false }, { done: true }]], expect: '2 of 3 done' },
            { args: [[]], expect: '0 of 0 done' },
            { args: [[{"done":false},{"done":true},{"done":false}]], expect: "1 of 3 done", label: 'another input' },
          ],
          sol: code`
            export function progressLabel(todos) {
              const completed = todos.filter((t) => t.done).length;
              return completed + ' of ' + todos.length + ' done';
            }
          `,
          hint: 'Count the done ones; the total is just length.',
          hint2: "todos.filter((t) => t.done).length + ' of ' + todos.length + ' done'",
          why: 'Both numbers in the label derive from one array, so they can never contradict each other — unlike the apps where the header says 2/5 and the list shows 3 items because someone cached a count.',
        },
        {
          slug: 'visible-sorted',
          fn: 'visibleSorted',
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
            { args: [[{"id":3,"name":"Linus","cents":508},{"id":2,"name":"Grace","cents":107},{"id":1,"name":"Barbara","cents":906}],"d2","cents"], expect: [], label: 'another input' },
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
          nudge: "Filter by the query first; then sort the filtered copy by the field sortBy names.",
          hint: 'filter returns a NEW array — sorting that copy is safe. Branch inside the comparator.',
          why: 'State is three small values (items, query, sortBy); the on-screen list is one pipeline over them. Note the trick: filter() already produced a fresh array, so sorting it in place mutates nothing the caller owns.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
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
