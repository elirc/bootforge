import { lesson, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import { derivedExtras } from './w16-key-ideas.mjs';

export default lesson(
  'derived-state',
  'Derived State: Compute, Don’t Store',
  `
## The redundancy rule

If a value can be **computed** from props or existing state, do not store it in state. Store the minimal facts; derive everything else during render:

\`\`\`js
// BAD: three states that can disagree
const [todos, setTodos] = useState([]);
const [doneCount, setDoneCount] = useState(0);     // redundant!
const [visible, setVisible] = useState([]);        // redundant!

// GOOD: one source of truth, two derivations
const [todos, setTodos] = useState([]);
const [filter, setFilter] = useState('all');
const doneCount = todos.filter(t => t.done).length;        // derived
const visible = filter === 'all' ? todos : todos.filter(t => t.done === (filter === 'done'));
\`\`\`

Why the "bad" version is a bug factory: every code path that changes \`todos\` must ALSO remember to update \`doneCount\` and \`visible\`. Miss one and the UI contradicts itself. Derived values can never drift — they are recomputed from the source every render.

The functions that compute derived values are called **selectors**: pure functions \`(state) => view\`. They are trivially testable and shareable.

### When computing is expensive

Recompute-every-render is the default. When a derivation is genuinely heavy, memoize it: cache the last inputs and the last result, recompute only when an input changed. That is all \`useMemo\` is — you will build the mechanism (\`memoizeLast\`) yourself below.

### Common mistakes

- Mirroring a prop into state (\`useState(props.user)\`) — the copy goes stale when the prop changes.
- Storing a filtered/sorted copy of a list you also store.
- Reaching for \`useMemo\` on cheap derivations — the cache costs more than the recompute.
`,
  [
    quiz({
      slug: 'quiz-redundant-state',
      prompt:
        'A component stores `items` in state AND stores `itemCount` in state, updating both in every handler. What is the idiomatic fix?',
      options: [
        'Move `itemCount` into a useEffect that calls `setItemCount(items.length)`',
        'Delete the state; compute `items.length` during render',
        'Combine both into one useReducer',
        'Memoize `itemCount` with useMemo',
      ],
      answer: 1,
      explanation:
        '`items.length` is a derivation — just compute it in render; it can never be out of sync. The useEffect version "works" but renders twice (once stale, once synced) and adds a whole effect for what one expression does. This effect-to-sync-state pattern is the #1 useEffect anti-pattern.',
    }),
    quiz({
      slug: 'quiz-prop-mirror',
      prompt:
        'A child does `const [user, setUser] = useState(props.user)` so it can display the user. The parent later passes a different `props.user`. What does the child show?',
      options: [
        'The new user — state follows props',
        'The OLD user — the initializer only ran on the first render',
        'Nothing — it crashes',
        'The new user, but one render late',
      ],
      answer: 1,
      explanation:
        'useState reads its initializer ONLY on mount; later prop changes never touch that state. The child is frozen on the first user — the classic prop-mirroring bug. If you only display it, use `props.user` directly; copy into state only when the child intentionally forks the value (e.g. an editable draft).',
    }),
    outputEx({
      slug: 'output-derive-every-render',
      title: 'Predict the output: derivations never drift',
      code: code`
        function render(todos) {
          const doneCount = todos.filter((t) => t.done).length;
          const left = todos.length - doneCount;
          return doneCount + ' done, ' + left + ' left';
        }
        let todos = [{ text: 'a', done: false }];
        console.log(render(todos));
        todos = [...todos, { text: 'b', done: true }];
        console.log(render(todos));
        todos = todos.map((t) => ({ ...t, done: true }));
        console.log(render(todos));
      `,
      difficulty: 1,
      hints: ['Just run the selector against each successive state.'],
      explanation:
        'Each "render" recomputes the counts from the single source of truth, so they are correct by construction: 0/1, then 1/1, then 2/0. There is no second copy that could have been forgotten — the whole argument for deriving.',
    }),
    ...variants(
      [
        {
          slug: 'select-done-count',
          fn: 'selectDoneCount',
          desc: 'takes an array of todos `{ text, done }` and returns how many are done.',
          cases: [
            { args: [[{ text: 'a', done: true }, { text: 'b', done: false }]], expect: 1 },
            { args: [[]], expect: 0 },
            { args: [[{ text: 'x', done: true }]], expect: 1 },
          ],
          sol: 'export function selectDoneCount(todos) {\n  return todos.filter((t) => t.done).length;\n}',
          hint: 'filter by done, take length (or reduce a counter).',
          why: 'A selector is nothing but a pure read over state. filter+length reads naturally; `todos.reduce((n, t) => n + (t.done ? 1 : 0), 0)` avoids the intermediate array if you care.',
          d: 1,
        },
        {
          slug: 'select-cart-total',
          fn: 'selectCartTotal',
          desc: 'takes cart lines `{ id, priceCents, qty }` and returns the order total in cents.',
          cases: [
            { args: [[{ id: 'a', priceCents: 500, qty: 2 }, { id: 'b', priceCents: 100, qty: 1 }]], expect: 1100 },
            { args: [[]], expect: 0 },
            { args: [[]], expect: 0, label: "edge: empty cart" },
          ],
          sol: 'export function selectCartTotal(lines) {\n  return lines.reduce((sum, l) => sum + l.priceCents * l.qty, 0);\n}',
          hint: 'reduce: sum += priceCents * qty.',
          hint2: "return lines.reduce((sum, l) => sum + l.priceCents * l.qty, 0); the 0 start value covers an empty cart.",
          why: 'Storing the total in state alongside the lines is the classic drift bug (change a qty, forget the total). As a selector the total is always right, and the same function serves the cart badge, the checkout page, and the tests.',
          d: 2,
        },
        {
          slug: 'select-full-name',
          fn: 'selectFullName',
          desc: "takes a user `{ firstName, lastName }` and returns `'firstName lastName'`, trimmed so a missing/empty part leaves no stray space. `{firstName:'Ada',lastName:''}` → `'Ada'`.",
          cases: [
            { args: [{ firstName: 'Ada', lastName: 'Lovelace' }], expect: 'Ada Lovelace' },
            { args: [{ firstName: 'Ada', lastName: '' }], expect: 'Ada' },
            { args: [{ firstName: '', lastName: 'Hopper' }], expect: 'Hopper' },
          ],
          sol: "export function selectFullName(user) {\n  return (user.firstName + ' ' + user.lastName).trim();\n}",
          hint: 'Concatenate with a space, then trim.',
          why: 'Formatting belongs in derivations, not in state. `trim()` quietly handles the empty-part edge cases that an interpolation would render as " Hopper" — a tiny selector earning its unit test.',
          d: 1,
        },
        {
          slug: 'select-overdue',
          fn: 'selectOverdue',
          desc: 'takes an array of tasks `{ title, dueDay }` and a number `today`, and returns the TITLES of tasks whose `dueDay` is strictly before `today`, in input order.',
          cases: [
            {
              args: [[{ title: 'a', dueDay: 3 }, { title: 'b', dueDay: 9 }, { title: 'c', dueDay: 1 }], 5],
              expect: ['a', 'c'],
            },
            { args: [[{ title: 'x', dueDay: 5 }], 5], expect: [] },
            { args: [[{ title: 'a', dueDay: 5 }, { title: 'b', dueDay: 4 }], 5], expect: ["b"], label: "due today is not overdue" },
          ],
          sol: 'export function selectOverdue(tasks, today) {\n  return tasks.filter((t) => t.dueDay < today).map((t) => t.title);\n}',
          hint: 'filter, then map to the title.',
          hint2: "tasks.filter((t) => t.dueDay < today).map((t) => t.title); strictly before, so due today is not overdue.",
          why: 'filter→map chains ARE the selector language. Note the strict `<`: a task due today is not overdue. Parameterized selectors (state + an argument like `today`) are still pure — same inputs, same output.',
          d: 2,
        },
        {
          slug: 'select-group-by-status',
          fn: 'selectByStatus',
          desc: "takes an array of tickets `{ id, status }` and returns an object counting tickets per status, e.g. `[{id:1,status:'open'},{id:2,status:'open'}]` → `{ open: 2 }`.",
          cases: [
            {
              args: [[{ id: 1, status: 'open' }, { id: 2, status: 'open' }, { id: 3, status: 'closed' }]],
              expect: { open: 2, closed: 1 },
            },
            { args: [[]], expect: {} },
            { args: [[]], expect: {}, label: "edge: no tickets" },
          ],
          sol: code`
            export function selectByStatus(tickets) {
              const counts = {};
              for (const t of tickets) {
                counts[t.status] = (counts[t.status] ?? 0) + 1;
              }
              return counts;
            }
          `,
          nudge: "Start from an empty object; each ticket adds one to its status's count.",
          hint: 'Loop and count into an object: counts[status] = (counts[status] ?? 0) + 1.',
          why: 'Dashboards are selectors all the way down: the tickets array is the state; every widget (counts, percentages, worst-offender lists) derives from it on render. `?? 0` seeds each first occurrence.',
          d: 2,
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: `Selector: ${p.fn}`,
          prompt: `Export a selector \`${p.fn}\` that ${p.desc}`,
          fn: p.fn,
          cases: p.cases,
          difficulty: p.d,
          starter: `export function ${p.fn}(/* state */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    ...variants(
      [
        {
          slug: 'select-max-price',
          fn: 'selectMaxPrice',
          desc: 'takes products `{ name, price }` and returns the highest price, or 0 for an empty array.',
          cases: [
            { args: [[{ name: 'a', price: 3 }, { name: 'b', price: 9 }, { name: 'c', price: 5 }]], expect: 9 },
            { args: [[]], expect: 0 },
          ],
          sol: 'export function selectMaxPrice(products) {\n  return products.reduce((max, p) => Math.max(max, p.price), 0);\n}',
          hint: 'reduce with Math.max, seeded with 0 — or Math.max(0, ...products.map(p => p.price)).',
          why: 'Price-slider bounds are a derivation of the catalog, not state. Seeding reduce with 0 makes the empty case safe; `Math.max(...[])` alone would give -Infinity.',
          d: 1,
        },
        {
          slug: 'select-ids',
          fn: 'selectIds',
          desc: 'takes an array of objects with `id` fields and returns just the array of ids, in order.',
          cases: [
            { args: [[{ id: 3, x: 'a' }, { id: 1, x: 'b' }]], expect: [3, 1] },
            { args: [[]], expect: [] },
          ],
          sol: 'export function selectIds(items) {\n  return items.map((i) => i.id);\n}',
          hint: 'One map.',
          why: 'Projections this small still earn a name: `selectIds(items)` reads better than an inline map at six call sites, and when the id field is renamed there is one place to change.',
          d: 1,
        },
        {
          slug: 'select-completion',
          fn: 'selectCompletionPct',
          desc: 'takes todos `{ done }` and returns the completed percentage as a whole number (Math.round), with 0 for an empty list. `[{done:true},{done:false}]` → `50`.',
          cases: [
            { args: [[{ done: true }, { done: false }]], expect: 50 },
            { args: [[{ done: true }, { done: true }, { done: false }]], expect: 67 },
            { args: [[]], expect: 0 },
          ],
          sol: code`
            export function selectCompletionPct(todos) {
              if (todos.length === 0) return 0;
              const done = todos.filter((t) => t.done).length;
              return Math.round((done / todos.length) * 100);
            }
          `,
          hint: 'Guard empty first (0/0 is NaN), then round done/total * 100.',
          hint2: "return todos.length === 0 ? 0 : Math.round((todos.filter((t) => t.done).length / todos.length) * 100);",
          why: 'Progress bars are pure derivations. The empty-list guard matters because `0 / 0` is NaN — and a NaN silently poisons every calculation downstream instead of throwing.',
          d: 2,
        },
        {
          slug: 'select-unread',
          fn: 'selectUnreadCount',
          desc: 'takes messages `{ id, readAt }` (readAt is a timestamp number or null) and returns how many have `readAt === null`.',
          cases: [
            { args: [[{ id: 1, readAt: null }, { id: 2, readAt: 123 }, { id: 3, readAt: null }]], expect: 2 },
            { args: [[]], expect: 0 },
          ],
          sol: 'export function selectUnreadCount(messages) {\n  return messages.filter((m) => m.readAt === null).length;\n}',
          hint: 'filter on readAt === null, take length.',
          why: 'The badge number in every inbox UI. Storing `unreadCount` next to `messages` is double bookkeeping; deriving it means marking a message read is ONE state change, not two that can be forgotten separately.',
          d: 1,
        },
        {
          slug: 'select-totals-by-cat',
          fn: 'selectTotalsByCategory',
          desc: "takes expenses `{ category, amount }` and returns an object mapping each category to the summed amount. `[{category:'food',amount:10},{category:'food',amount:5}]` → `{ food: 15 }`.",
          cases: [
            {
              args: [[{ category: 'food', amount: 10 }, { category: 'rent', amount: 800 }, { category: 'food', amount: 5 }]],
              expect: { food: 15, rent: 800 },
            },
            { args: [[]], expect: {} },
            { args: [[{ category: 'fun', amount: 0 }, { category: 'fun', amount: 7 }]], expect: {"fun":7}, label: "a zero amount still creates the category" },
          ],
          sol: code`
            export function selectTotalsByCategory(expenses) {
              const totals = {};
              for (const e of expenses) {
                totals[e.category] = (totals[e.category] ?? 0) + e.amount;
              }
              return totals;
            }
          `,
          nudge: "Start from an empty object and add each expense's amount under its category.",
          hint: 'Accumulate into an object: totals[cat] = (totals[cat] ?? 0) + amount.',
          why: 'Group-and-aggregate is the chart-feeding selector: the pie chart, the per-category list, and the "top category" headline all derive from this one function over the raw expense rows.',
          d: 2,
        },
        {
          slug: 'select-has-errors',
          fn: 'selectCanSubmit',
          desc: 'takes a form-errors object (field → error string or null) and returns true only when EVERY value is null. `{email: null, pw: null}` → `true`; `{email: "bad", pw: null}` → `false`. An empty object → `true`.',
          cases: [
            { args: [{ email: null, pw: null }], expect: true },
            { args: [{ email: 'bad', pw: null }], expect: false },
            { args: [{}], expect: true },
          ],
          sol: 'export function selectCanSubmit(errors) {\n  return Object.values(errors).every((e) => e === null);\n}',
          hint: 'Object.values + every.',
          hint2: "return Object.values(errors).every((v) => v === null);",
          why: 'The submit button’s disabled state is derived from the errors object — never a separate `canSubmit` boolean kept in sync by hand. `every` on an empty array is true, which gives the right answer for a form with no validated fields yet.',
          d: 2,
        },
        {
          slug: 'select-breadcrumbs',
          fn: 'selectBreadcrumb',
          desc: "takes a path string like '/shop/books/scifi' and returns the segment array ['shop', 'books', 'scifi'] (empty segments removed; '/' → []).",
          cases: [
            { args: ['/shop/books/scifi'], expect: ['shop', 'books', 'scifi'] },
            { args: ['/'], expect: [] },
            { args: ['/a//b/'], expect: ['a', 'b'] },
          ],
          sol: "export function selectBreadcrumb(path) {\n  return path.split('/').filter((s) => s !== '');\n}",
          hint: "split('/') produces empty strings around slashes — filter them out.",
          hint2: "return path.split('/').filter(Boolean);",
          why: 'The breadcrumb trail derives from the route — UI state you never store. split-then-filter handles leading, trailing, and doubled slashes in one pass, all edge cases the naive split leaves as empty crumbs.',
          d: 2,
        },
        {
          slug: 'select-cheapest-in-stock',
          fn: 'selectCheapestInStock',
          desc: 'takes products `{ name, price, stock }` and returns the NAME of the cheapest product with `stock > 0`, or null when nothing is in stock. First wins on price ties.',
          cases: [
            {
              args: [[{ name: 'a', price: 5, stock: 0 }, { name: 'b', price: 9, stock: 2 }, { name: 'c', price: 7, stock: 1 }]],
              expect: 'c',
            },
            { args: [[{ name: 'x', price: 1, stock: 0 }]], expect: null },
            { args: [[{ name: 'p', price: 3, stock: 1 }, { name: 'q', price: 3, stock: 5 }]], expect: 'p' },
          ],
          sol: code`
            export function selectCheapestInStock(products) {
              let best = null;
              for (const p of products) {
                if (p.stock > 0 && (best === null || p.price < best.price)) {
                  best = p;
                }
              }
              return best ? best.name : null;
            }
          `,
          nudge: "Ignore products with stock 0; among the rest pick the lowest price, or return null when none are in stock.",
          hint: 'One pass: track the best candidate; strict < keeps the first on ties.',
          why: 'Filter-then-min in one loop. The strict `<` is what makes ties stable (first stays best), and returning null — not undefined, not throwing — gives the UI an explicit "sold out" case to render.',
          d: 2,
        },
        {
          slug: 'select-week-max',
          fn: 'selectBusiestDay',
          desc: "takes an object mapping day names to visit counts and returns the day with the most visits (first key wins ties; assume at least one entry). `{mon: 5, tue: 9}` → `'tue'`.",
          cases: [
            { args: [{ mon: 5, tue: 9, wed: 2 }], expect: 'tue' },
            { args: [{ mon: 4, tue: 4 }], expect: 'mon' },
            { args: [{ fri: 0 }], expect: 'fri' },
          ],
          sol: code`
            export function selectBusiestDay(visits) {
              let bestDay = null;
              for (const [day, count] of Object.entries(visits)) {
                if (bestDay === null || count > visits[bestDay]) {
                  bestDay = day;
                }
              }
              return bestDay;
            }
          `,
          nudge: "Walk the entries in key order and remember the best day so far; only a strictly larger count replaces it.",
          hint: 'Object.entries + a running best; strict > keeps the first on ties.',
          why: 'Headline stats ("busiest day: Tuesday") are object-shaped derivations. Object.entries turns the map into iterable pairs; the tie rule falls out of using strict > rather than >=.',
          d: 2,
        },
        {
          slug: 'select-stale-redundant',
          fn: 'auditState',
          desc: code`
            is a design-review helper: given an object describing a component's stored state fields as \`{ field: 'source' | 'derived' }\`, return the array of field names marked 'derived' — the ones that should NOT be stored. \`{todos: 'source', doneCount: 'derived'}\` → \`['doneCount']\`.
          `,
          cases: [
            { args: [{ todos: 'source', doneCount: 'derived', filter: 'source', visible: 'derived' }], expect: ['doneCount', 'visible'] },
            { args: [{ a: 'source' }], expect: [] },
            { args: [{ a: 'source', b: 'source' }], expect: [], label: "nothing derived" },
          ],
          sol: code`
            export function auditState(fields) {
              return Object.entries(fields)
                .filter(([, kind]) => kind === 'derived')
                .map(([name]) => name);
            }
          `,
          hint: 'Object.entries, filter on the value, map to the key.',
          hint2: "return Object.entries(fields).filter(([, kind]) => kind === 'derived').map(([name]) => name);",
          why: 'A toy, but the audit it encodes is real: walk your useState calls and ask of each, "could I compute this from the others?" Every yes is a field to delete. Destructuring in the callbacks (`[, kind]`, `[name]`) picks the tuple halves cleanly.',
          d: 2,
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: `Selector: ${p.fn}`,
          prompt: `Export a selector \`${p.fn}\` that ${p.desc}`,
          fn: p.fn,
          cases: p.cases,
          difficulty: p.d,
          starter: `export function ${p.fn}(/* state */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'visible-todos',
      title: 'Filtered view',
      prompt:
        "Export `visibleTodos(todos, filter)` where `filter` is `'all'`, `'active'`, or `'done'`. Return the todos to display: all of them, only `done: false`, or only `done: true` respectively. Input order preserved.",
      fn: 'visibleTodos',
      cases: [
        {
          args: [[{ text: 'a', done: true }, { text: 'b', done: false }], 'all'],
          expect: [{ text: 'a', done: true }, { text: 'b', done: false }],
        },
        {
          args: [[{ text: 'a', done: true }, { text: 'b', done: false }], 'active'],
          expect: [{ text: 'b', done: false }],
        },
        {
          args: [[{ text: 'a', done: true }, { text: 'b', done: false }], 'done'],
          expect: [{ text: 'a', done: true }],
        },
      ],
      difficulty: 2,
      starter: 'export function visibleTodos(todos, filter) {\n  // your code here\n}\n',
      solution: code`
        export function visibleTodos(todos, filter) {
          if (filter === 'active') return todos.filter((t) => !t.done);
          if (filter === 'done') return todos.filter((t) => t.done);
          return todos;
        }
      `,
      hints: ["Branch on the three filter values; 'all' returns the input as-is."],
      explanation:
        "State stores `todos` + the tiny string `filter`; the visible list is derived fresh each render. Storing the filtered copy instead would mean re-filtering on every toggle AND every todo edit — in two places. Note 'all' returns the same reference: a valid derivation does not need to copy.",
    }),
    fnEx({
      slug: 'sorted-filtered-view',
      title: 'Filtered + sorted view',
      prompt:
        "Export `productView(products, minPrice)` where products are `{ name, price }`: keep only products with `price >= minPrice`, sorted by ascending price, WITHOUT mutating the input array. Ties keep input order.",
      fn: 'productView',
      cases: [
        {
          args: [[{ name: 'b', price: 30 }, { name: 'a', price: 10 }, { name: 'c', price: 20 }], 15],
          expect: [{ name: 'c', price: 20 }, { name: 'b', price: 30 }],
        },
        { args: [[{ name: 'x', price: 5 }], 10], expect: [] },
        {
          args: [[{ name: 'p', price: 10 }, { name: 'q', price: 10 }], 10],
          expect: [{ name: 'p', price: 10 }, { name: 'q', price: 10 }],
        },
      ],
      difficulty: 2,
      starter: 'export function productView(products, minPrice) {\n  // your code here\n}\n',
      solution: code`
        export function productView(products, minPrice) {
          return products
            .filter((p) => p.price >= minPrice)
            .sort((a, b) => a.price - b.price);
        }
      `,
      hints: [
        'filter first — it already returns a fresh array you own.',
        'Then sorting that fresh array is safe: you never touch the input.',
      ],
      explanation:
        'Order of operations doubles as the mutation-safety argument: `filter` produces a brand-new array, so chaining `.sort()` onto it mutates only the derived copy, never the state. (Filtering fewer items before sorting is also cheaper.) If you sort FIRST you must copy first: `[...products].sort(...)`.',
    }),
    quiz({
      slug: 'quiz-usememo-is-cache',
      prompt: 'What does `useMemo(() => heavyCalc(data), [data])` actually do?',
      options: [
        'Runs heavyCalc in a background thread',
        'Caches the result and recomputes only when `data` changes',
        'Prevents the component from re-rendering at all when `data` changes later',
        'Runs heavyCalc after the render is committed',
      ],
      answer: 1,
      explanation:
        'useMemo is a per-component cache of ONE previous result keyed by the dependency array. Same deps (compared with Object.is) → return the cached value; changed deps → call the function again. It affects neither threading nor whether the component re-renders.',
    }),
    codeEx({
      slug: 'memoize-last',
      title: 'Build useMemo’s engine: memoizeLast',
      prompt: code`
        Export \`memoizeLast(fn)\` that wraps a single-argument function with a last-call cache:
        - The first call invokes \`fn\` and remembers the argument and result.
        - A call with the SAME argument (\`Object.is\`) returns the cached result WITHOUT calling \`fn\`.
        - A call with a different argument invokes \`fn\` again and replaces the cache (cache size: 1 — calling with A, then B, then A calls \`fn\` three times).
      `,
      difficulty: 2,
      starter: code`
        export function memoizeLast(fn) {
          // remember exactly one { arg, result }
          return function (arg) {
            // your code here
          };
        }
      `,
      solution: code`
        export function memoizeLast(fn) {
          let has = false;
          let lastArg;
          let lastResult;
          return function (arg) {
            if (has && Object.is(arg, lastArg)) return lastResult;
            lastResult = fn(arg);
            lastArg = arg;
            has = true;
            return lastResult;
          };
        }
      `,
      tests: [
        {
          name: 'computes once for a repeated argument',
          code: `
            assert.equal(typeof mod.memoizeLast, 'function', 'export memoizeLast');
            let calls = 0;
            const square = mod.memoizeLast((n) => { calls++; return n * n; });
            assert.equal(square(4), 16);
            assert.equal(square(4), 16);
            assert.equal(square(4), 16);
            assert.equal(calls, 1, 'fn must run only once for the same argument');
          `,
        },
        {
          name: 'recomputes when the argument changes',
          code: `
            let calls = 0;
            const square = mod.memoizeLast((n) => { calls++; return n * n; });
            square(2); square(3);
            assert.equal(calls, 2);
            assert.equal(square(3), 9);
            assert.equal(calls, 2, 'repeat of the LATEST argument must hit the cache');
          `,
        },
        {
          name: 'cache size is exactly one',
          code: `
            let calls = 0;
            const f = mod.memoizeLast((n) => { calls++; return n; });
            f(1); f(2); f(1);
            assert.equal(calls, 3, 'A, B, A must call fn three times — only the LAST call is cached');
          `,
        },
        {
          name: 'object arguments compare by reference',
          code: `
            let calls = 0;
            const f = mod.memoizeLast((o) => { calls++; return o.x; });
            const a = { x: 1 };
            f(a); f(a);
            assert.equal(calls, 1);
            f({ x: 1 });
            assert.equal(calls, 2, 'a structurally-equal but NEW object must recompute');
          `,
        },
      ],
      hints: [
        'Closure variables: lastArg, lastResult, and a has-run flag.',
        'Compare with Object.is — reference equality for objects, exactly like React deps.',
        'Why the flag? The very first call must compute even if the argument is undefined.',
      ],
      explanation:
        'This IS useMemo: one slot, Object.is comparison, recompute on change. The object-argument test demonstrates the deep consequence — a parent that recreates `{x: 1}` every render defeats the cache even though the data "looks" equal. That is why immutable updates that PRESERVE references for unchanged branches matter so much.',
    }),
    quiz({
      slug: 'quiz-memo-defeated',
      prompt:
        'Inside a component: `const view = useMemo(() => filter(items, opts), [items, opts]);` where `opts = { min: 5 }` is created fresh in the same component body each render. How often does `filter` run?',
      options: [
        'Only when items change',
        'Every render: the fresh `opts` object fails the comparison',
        'Once, on mount',
        'Never — useMemo is lazy and only runs when its value is read for the first time',
      ],
      answer: 1,
      explanation:
        'Deps compare by Object.is. A new `{ min: 5 }` object every render is never the same reference, so the memo misses every time. Fixes: hoist the constant out of the component, memoize `opts` itself, or depend on the primitive `opts.min`.',
    }),
    ...derivedExtras,
    codeEx({
      slug: 'derived-challenge',
      title: 'Challenge: the search page, fully derived',
      prompt: code`
        One state object drives a product search page:
        \`{ products: [{ id, name, price }], query: '', sortDir: 'asc' | 'desc', page: 1, perPage: 2 }\`

        Export \`searchView(state)\` returning the fully derived view:
        \`{ items, total, pageCount, page }\` where:
        - matching = products whose \`name\` contains \`query\` case-insensitively (empty query matches all)
        - \`total\` = number of matching products
        - sorted by price according to \`sortDir\` (no input mutation; ties keep order)
        - \`pageCount\` = ceil(total / perPage), minimum 1
        - \`page\` = state.page clamped into [1, pageCount]
        - \`items\` = the slice of sorted matches for that (clamped) page
      `,
      difficulty: 3,
      starter: 'export function searchView(state) {\n  // your code here\n}\n',
      solution: code`
        export function searchView(state) {
          const q = state.query.toLowerCase();
          const matching = state.products.filter((p) => p.name.toLowerCase().includes(q));
          const sorted = [...matching].sort((a, b) =>
            state.sortDir === 'desc' ? b.price - a.price : a.price - b.price
          );
          const total = sorted.length;
          const pageCount = Math.max(1, Math.ceil(total / state.perPage));
          const page = Math.min(pageCount, Math.max(1, state.page));
          const start = (page - 1) * state.perPage;
          return { items: sorted.slice(start, start + state.perPage), total, pageCount, page };
        }
      `,
      tests: [
        {
          name: 'filters, sorts, paginates',
          code: `
            assert.equal(typeof mod.searchView, 'function', 'export searchView');
            const state = {
              products: [
                { id: 1, name: 'Red Mug', price: 12 },
                { id: 2, name: 'Blue Mug', price: 8 },
                { id: 3, name: 'Red Shirt', price: 20 },
                { id: 4, name: 'red sticker', price: 2 },
              ],
              query: 'red', sortDir: 'asc', page: 1, perPage: 2,
            };
            const v = mod.searchView(state);
            assert.equal(v.total, 3);
            assert.equal(v.pageCount, 2);
            assert.equal(v.page, 1);
            assert.deepStrictEqual(v.items.map((p) => p.id), [4, 1]);
          `,
        },
        {
          name: 'second page and desc sort',
          code: `
            const state = {
              products: [
                { id: 1, name: 'a', price: 1 }, { id: 2, name: 'b', price: 2 },
                { id: 3, name: 'c', price: 3 },
              ],
              query: '', sortDir: 'desc', page: 2, perPage: 2,
            };
            const v = mod.searchView(state);
            assert.deepStrictEqual(v.items.map((p) => p.id), [1]);
            assert.equal(v.page, 2);
          `,
        },
        {
          name: 'page out of range is clamped',
          code: `
            const state = { products: [{ id: 1, name: 'x', price: 1 }], query: '', sortDir: 'asc', page: 99, perPage: 2 };
            const v = mod.searchView(state);
            assert.equal(v.page, 1);
            assert.deepStrictEqual(v.items.map((p) => p.id), [1]);
          `,
        },
        {
          name: 'no matches: empty items but pageCount 1',
          code: `
            const state = { products: [{ id: 1, name: 'x', price: 1 }], query: 'zzz', sortDir: 'asc', page: 1, perPage: 2 };
            assert.deepStrictEqual(mod.searchView(state), { items: [], total: 0, pageCount: 1, page: 1 });
          `,
        },
        {
          name: 'state.products is not mutated by sorting',
          code: `
            const products = [{ id: 2, name: 'b', price: 9 }, { id: 1, name: 'a', price: 1 }];
            const state = { products, query: '', sortDir: 'asc', page: 1, perPage: 10 };
            mod.searchView(state);
            assert.deepStrictEqual(products.map((p) => p.id), [2, 1], 'searchView must not reorder state.products');
          `,
        },
      ],
      hints: [
        'Pipeline: filter → copy+sort → count → clamp page → slice.',
        'pageCount must be at least 1 even with zero matches, or clamping breaks.',
        'slice window: start = (page - 1) * perPage, end = start + perPage.',
      ],
      explanation:
        'Five UI facts (list, total, page count, current page, ordering) all fall out of ONE stored state via a pipeline of derivations — including the subtle rule that changing the query can force the current page back into range, which "stored page + stored results" designs always get wrong. The mutation test enforces the copy-before-sort discipline inside a derivation.',
    }),
  ]
);
