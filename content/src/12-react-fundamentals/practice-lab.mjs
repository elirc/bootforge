import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab for React Fundamentals: the whole course reviewed through the
// teaching-method formats (see content/CONTENT_GUIDE.md, "Practice Lab module").
// Snippets use the course's conventions: JSX where the course shows JSX, and the
// plain element object { type, props, children } that JSX compiles to. Nothing executes.

const RR = 'react-rendering';
const IMM = 'immutability';

// ---------------------------------------------------------------- recall deck
const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about this course: elements and JSX, components and props, composition, conditional rendering, lists and keys, minimal state, immutable updates, controlled forms, and how a React client behaves at scale. **Answer in your head (or out loud) before you flip.** Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back soon.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *What does \`{count && <Pill />}\` render when \`count\` is \`0\`?*

1. Commit to an answer first, for example "nothing, because 0 is falsy".
2. Flip: \`0 && anything\` evaluates to \`0\`, and \`0\` is a renderable child, so a stray "0" appears on screen. Use \`count > 0 && ...\` instead.
3. You were wrong, so press **Again**. Seeing the correction right after a wrong guess is one of the strongest ways to learn.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Memorizing the wording of the back. Say the idea in your own words, and picture the element tree it produces.
`, [
  flashcard({ slug: 'card-element-object', front: 'In this course, what is a React element?', back: 'A plain object `{ type, props, children }` describing what should be on screen. `type` is a tag string like `\'div\'`, `props` holds attributes, and `children` is an array of elements or strings.', explanation: 'Treating the UI as plain data is React\'s core idea; components are just functions that return this data.', skills: [RR] }),
  flashcard({ slug: 'card-jsx-compiles', front: 'What does `<div className="row"><h1>Hi</h1></div>` compile to?', back: "A nested call: `h('div', { className: 'row' }, h('h1', {}, 'Hi'))`, which returns `{ type: 'div', props: { className: 'row' }, children: [{ type: 'h1', props: {}, children: ['Hi'] }] }`.", explanation: 'JSX is only syntax for building element objects. React calls the factory `createElement` or the JSX runtime.', skills: [RR] }),
  flashcard({ slug: 'card-one-root', front: 'Why must a component\'s JSX have exactly one root element?', back: 'The JSX compiles to one function call, which returns one value. Two siblings would be two return values. Wrap them in a parent element or a fragment.', explanation: 'Once you see JSX as function calls, the one-root rule stops being arbitrary.', skills: [RR] }),
  flashcard({ slug: 'card-classname', front: 'Why is it `className` and `onClick` in JSX, not `class` and `onclick`?', back: 'JSX attributes are JavaScript props, written in camelCase. `class` is a reserved word in JavaScript, so the prop is `className`.', explanation: 'JSX looks like HTML but follows JavaScript naming rules.' }),
  flashcard({ slug: 'card-capitalized', front: 'What is the difference between `<badge />` and `<Badge />`?', back: "A lowercase tag becomes a host element with type `'badge'`. A capitalized tag calls your `Badge` function with the props object.", explanation: 'Capitalization is how the compiler tells your components apart from built-in tags.', skills: [RR] }),
  flashcard({ slug: 'card-props-readonly', front: 'May a component change the props it receives?', back: 'No. Props are read-only. A component computes a new tree from its props and never modifies them, for example never `props.items.push(...)`.', explanation: 'Mutating a prop changes the caller\'s data behind its back and breaks the same-props-same-tree rule.', skills: [IMM] }),
  flashcard({ slug: 'card-pure-component', front: 'What does it mean that rendering should be pure?', back: 'Given the same props (and state), a component returns the same tree, with no side effects while rendering. Anything that changes over time enters as state, not by mutation.', explanation: 'Pure rendering is what lets React call your components whenever it needs to without surprises.', skills: [RR] }),
  flashcard({ slug: 'card-default-props', front: 'Why prefer `function Badge({ color = \'gray\' })` over `const c = color || \'gray\'`?', back: 'The destructuring default applies only when the prop is `undefined`. `||` also replaces valid falsy values like `0` and `\'\'`.', explanation: 'A count of 0 or an intentionally empty label should survive; only missing props should get the default.' }),
  flashcard({ slug: 'card-children-prop', front: 'What does a component receive as `children` in this course?', back: 'An array of already-built elements and strings: whatever the caller nested between the opening and closing tags. The component places them; it does not rebuild them.', explanation: 'Layout components like Card stay generic because the caller decides what goes inside.', skills: [RR] }),
  flashcard({ slug: 'card-zero-trap', front: 'What does `{count && <Pill />}` render when `count` is `0`?', back: 'A stray "0". `0 && x` evaluates to `0`, and `0` is a renderable child, unlike `false` or `null`. Use `count > 0 && <Pill />` or a ternary.', explanation: 'This is the most famous conditional-rendering bug; make the left side a real boolean.', skills: [RR] }),
  flashcard({ slug: 'card-return-null', front: 'How does a component render nothing?', back: 'It returns `null`, usually from an early guard such as `if (!user) return null;`.', explanation: 'An explicit `return null` makes "nothing" a deliberate result rather than a forgotten branch that returns `undefined`.', skills: [RR] }),
  flashcard({ slug: 'card-map-lists', front: 'How do you render a list of data in React, given there is no loop syntax in JSX?', back: 'Use `.map()` to turn each data item into an element, for example `users.map((u) => <li key={u.id}>{u.name}</li>)`. The resulting array becomes the parent\'s children.', explanation: 'Filtering, sorting, and slicing happen before the map; the map is the last step that creates elements.', skills: [RR] }),
  flashcard({ slug: 'card-keys', front: 'What is a `key` for, and what two rules must it follow?', back: 'It gives each list element an identity across renders so React can match old and new children. Keys must be **unique among siblings** and **stable**: the same item gets the same key every render.', explanation: 'Database ids are ideal keys because they never change and never repeat.', skills: [RR] }),
  flashcard({ slug: 'card-index-key', front: 'Why is the array index a bad key for a list where rows can be inserted?', back: 'Inserting at the top shifts every index, so React matches the wrong old and new rows. Input text and checkbox state visibly attach to the wrong items.', explanation: 'Index keys only work for lists that never reorder, insert, or delete.', skills: [RR] }),
  flashcard({ slug: 'card-sort-copy', front: 'Why write `[...items].sort(...)` instead of `items.sort(...)` in a component?', back: '`sort` reorders the array in place, which would mutate the caller\'s props. Copying first sorts a new array and leaves the original alone.', explanation: 'The same rule applies to `reverse` and `splice`: copy before you use an in-place method.', skills: [IMM] }),
  flashcard({ slug: 'card-what-is-state', front: 'What belongs in state?', back: 'Only data that must survive between renders and cannot be computed from anything else: what the user typed, which tab they picked, what the server sent.', explanation: 'Keeping state minimal means fewer things that can get out of sync.' }),
  flashcard({ slug: 'card-derive-test', front: 'What question decides whether a value should be stored in state or derived?', back: '"Can I compute this from something I already store?" If yes, compute it at render time instead of storing it.', explanation: 'A stored copy of derivable data is a synchronization bug waiting to happen, like a badge that says 3 while the list shows 2.' }),
  flashcard({ slug: 'card-selected-id', front: 'For a selectable list, should state hold the selected item or its id?', back: 'The **id**. Derive the item with `items.find((it) => it.id === selectedId)`. A stored object copy goes stale when the item is edited.', explanation: 'Storing the id keeps a single source of truth: the items array.' }),
  flashcard({ slug: 'card-reference-compare', front: 'Why does `todos.push(newTodo)` fail to update the screen reliably?', back: 'React detects change by comparing references. After `push`, the array is still the same object, so `old === new` and React may skip the re-render. Build a new array: `[...todos, newTodo]`.', explanation: 'Immutable updates make "did it change?" a cheap reference check.', skills: [IMM] }),
  flashcard({ slug: 'card-change-one', front: 'How do you change one item in an array of objects without mutating anything?', back: '`arr.map((t) => t.id === id ? { ...t, done: !t.done } : t)`. The matching item is rebuilt with spread; every other item is reused as-is.', explanation: 'New containers along the changed path, shared references everywhere else: that is the efficient immutable update.', skills: [IMM] }),
  flashcard({ slug: 'card-controlled-input', front: 'What makes an input *controlled*?', back: 'Its displayed value always comes from state (`value={form.email}`), and every change goes through a handler that computes the next state. State is the single source of truth.', explanation: 'The loop is state, then input, then change event, then new state, then re-render.', skills: ['forms'] }),
  flashcard({ slug: 'card-errors-derived', front: 'Should form validation errors be stored in state?', back: 'No. Compute them from the form values on every render with `validate(form)`. Track only which fields were **touched**, to decide which errors to show.', explanation: 'Derived errors can never go stale; stored errors drift out of sync with the values.', skills: ['forms'] }),
  flashcard({ slug: 'card-reducer', front: 'What is a reducer?', back: 'A pure function `(state, action) => nextState` that handles every kind of update in one place, for example `todosReducer(todos, { type: \'toggle\', id: 3 })`.', explanation: 'Reducers are the shape behind `useReducer` and Redux, and they make every state change easy to test.', skills: ['reducers'] }),
  flashcard({ slug: 'card-swr', front: 'What does stale-while-revalidate mean for a client cache?', back: 'When cached data is older than the freshness limit, show it immediately **and** refetch in the background, then replace it when the new data arrives.', explanation: 'Users see something instantly, and the data still catches up to the server.', skills: ['caching'] }),
  flashcard({ slug: 'card-windowing', front: 'What is windowing (virtualization) for a long list?', back: 'Rendering only the rows currently on screen (plus a few extra), instead of an element for every loaded row. A 10,000-row feed renders perhaps 20 rows.', explanation: 'Fewer elements means faster renders and less memory, no matter how long the list grows.', skills: ['scalability'] }),
]);

// ---------------------------------------------------------------- parsons
const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order. It isolates **structure**: what must exist before it is used, which guard comes first, and what a function finally returns.

The problems use this course's conventions: components are plain functions that take a props object and return element objects \`{ type, props, children }\`, and state updates return new objects instead of changing old ones. Some problems include **distractors**: plausible lines that do not belong, often because they mutate data, use a bad key, or drop a valid value like \`0\`. Leave them out.

### Worked example

Goal: \`renderNames(names)\` returns a \`ul\` of \`li\` elements. Scrambled:

\`\`\`js
  return { type: 'ul', props: {}, children: items };
function renderNames(names) {
}
  const items = names.map((n) => ({ type: 'li', props: { key: n }, children: [n] }));
\`\`\`

Reasoning: the signature comes first and the closing brace last. \`items\` is used by the return, so it must be built first. Note the parentheses around the object literal in the arrow: without them, the braces would be read as a function body.

### Common mistakes

- Returning before building the value the return uses.
- Choosing a distractor that mutates (\`push\`, \`sort\` on props) when a copying line is offered.
`, [
  parsonsEx({
    slug: 'parsons-hflat', title: 'hFlat: flatten and drop', difficulty: 2,
    prompt: 'Arrange the lines into `hFlat(type, props, ...children)`: flatten nested child arrays, drop `null`, `undefined`, `true`, and `false`, but keep `0` and `\'\'`.',
    lines: ['function hFlat(type, props, ...children) {', '  const flat = children.flat(Infinity);', '  const kept = flat.filter((c) => c !== null && c !== undefined && c !== true && c !== false);', '  return { type, props: props ?? {}, children: kept };', '}'],
    distractors: ['  const kept = flat.filter(Boolean);'],
    hints: ['Flatten before filtering, so nested leftovers are filtered too.', 'Which values does `filter(Boolean)` throw away?'],
    explanation: 'Flattening first exposes nested `false` and `null` children so the filter can remove them. The explicit filter keeps `0` and `\'\'`, which React renders. `filter(Boolean)` would drop them too, which is why it is the distractor.',
    skills: [RR],
  }),
  parsonsEx({
    slug: 'parsons-badge', title: 'Badge with a default color', difficulty: 1,
    prompt: "Arrange the lines into `Badge({ label, color })`, which returns `{ type: 'span', props: { className: 'badge badge-<color>' }, children: [label] }`, with `color` defaulting to `'gray'`.",
    lines: ["function Badge({ label, color = 'gray' }) {", "  const className = 'badge badge-' + color;", "  return { type: 'span', props: { className }, children: [label] };", '}'],
    distractors: ["  return { type: 'span', props: { className }, children: label };"],
    hints: ['Children are always an array in this course.'],
    explanation: 'The destructuring default supplies `gray` only when `color` is missing. The class name is computed before the return that uses it. The distractor passes `label` directly instead of wrapping it in an array.',
    skills: [RR],
  }),
  parsonsEx({
    slug: 'parsons-greeting-guard', title: 'Render nothing without a user', difficulty: 1,
    prompt: "Arrange the lines into `Greeting({ user })`: render nothing when there is no user, otherwise `{ type: 'p', props: {}, children: ['Hello, ' + user.name] }`.",
    lines: ['function Greeting({ user }) {', '  if (!user) return null;', "  return { type: 'p', props: {}, children: ['Hello, ' + user.name] };", '}'],
    distractors: ['  if (!user) return;'],
    hints: ['The guard must run before anything reads `user.name`.', 'How does a component say "nothing" explicitly?'],
    explanation: 'The early return handles the guard case before `user.name` is read, which would throw for null. Returning `null` makes "render nothing" explicit; a bare `return` gives `undefined`, which looks like a forgotten branch.',
    skills: [RR],
  }),
  parsonsEx({
    slug: 'parsons-card-children', title: 'Card places its children',
    prompt: "Arrange the lines into `Card({ title, children })`: a `div.card` whose children are an `h2` with the title, then a `div.card-body` holding the caller's children.",
    lines: [
      'function Card({ title, children }) {',
      "  return { type: 'div', props: { className: 'card' }, children: [",
      "    { type: 'h2', props: {}, children: [title] },",
      "    { type: 'div', props: { className: 'card-body' }, children },",
      '  ] };',
      '}',
    ],
    distractors: ["    { type: 'div', props: { className: 'card-body' }, children: [children] },"],
    hints: ['`children` is already an array.', 'The heading comes before the body.'],
    explanation: 'The caller\'s `children` array is used directly as the body\'s children. The distractor wraps it in another array, nesting the whole list as a single child. The prompt fixes the order: heading first, then body.',
    skills: [RR],
  }),
  parsonsEx({
    slug: 'parsons-render-users', title: 'A keyed list',
    prompt: "Arrange the lines into `renderUsers(users)`, which returns a `ul` with one `li` per user showing the name, keyed by the user's id.",
    lines: ['function renderUsers(users) {', "  const items = users.map((u) => ({ type: 'li', props: { key: u.id }, children: [u.name] }));", "  return { type: 'ul', props: {}, children: items };", '}'],
    distractors: ["  const items = users.map((u, i) => ({ type: 'li', props: { key: i }, children: [u.name] }));"],
    hints: ['Which key stays attached to the same user when the list changes?'],
    explanation: 'The id is a stable, unique key, so each `li` keeps its identity when users are inserted or reordered. The index-key distractor would shift on every insertion and attach state to the wrong rows.',
    skills: [RR],
  }),
  parsonsEx({
    slug: 'parsons-render-by-price', title: 'Sorted without mutating',
    prompt: "Arrange the lines into `renderByPrice(products)`: a `ul` of product names ordered by price (cheapest first), keyed by id, without changing the caller's array.",
    lines: ['function renderByPrice(products) {', '  const sorted = [...products].sort((a, b) => a.price - b.price);', "  const rows = sorted.map((p) => ({ type: 'li', props: { key: p.id }, children: [p.name] }));", "  return { type: 'ul', props: {}, children: rows };", '}'],
    distractors: ['  const sorted = products.sort((a, b) => a.price - b.price);'],
    hints: ['`sort` works in place.'],
    explanation: 'Copying with spread before sorting leaves the props untouched. The distractor sorts the caller\'s array in place, which mutates props. The map runs on the sorted copy, and the return uses its result.',
    skills: [RR, IMM],
  }),
  parsonsEx({
    slug: 'parsons-top-active', title: 'Filter, cap, then map',
    prompt: "Arrange the lines into `renderTopActive(users, n)`: keep only active users, take the first `n`, and render them as keyed `li` elements in a `ul`.",
    lines: ['function renderTopActive(users, n) {', '  const active = users.filter((u) => u.active);', '  const top = active.slice(0, n);', "  const items = top.map((u) => ({ type: 'li', props: { key: u.id }, children: [u.name] }));", "  return { type: 'ul', props: {}, children: items };", '}'],
    hints: ['Each line uses the result of the line before it.', 'Capping before filtering would return fewer than n active users.'],
    explanation: 'Data transformations come before the map: filter drops inactive users, slice caps the list, and map turns the final data into elements. Capping first would count inactive users toward the limit.',
    skills: [RR, 'data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-order-summary', title: 'Derived order summary',
    prompt: 'Arrange the lines into `orderSummary(cart)`: compute the subtotal in cents from `price * qty`, free shipping from 5000 cents up (otherwise 500), and return `{ subtotal, shipping, total }`.',
    lines: ['function orderSummary(cart) {', '  const subtotal = cart.reduce((sum, it) => sum + it.price * it.qty, 0);', '  const shipping = subtotal >= 5000 ? 0 : 500;', '  return { subtotal, shipping, total: subtotal + shipping };', '}'],
    distractors: ['  const subtotal = cart.reduce((sum, it) => sum + it.price * it.qty);'],
    hints: ['Shipping depends on the subtotal.', 'What happens to `reduce` on an empty cart without a starting value?'],
    explanation: 'All three numbers are derived from the cart, so none of them belong in state. Shipping needs the subtotal, so it comes second. The distractor has no initial value, which throws on an empty cart and starts the sum from an object for a full one.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-add-todo', title: 'Add a todo immutably', difficulty: 1,
    prompt: 'Arrange the lines into `addTodo(todos, text)`: append `{ id, text, done: false }` where `id` is one more than the largest id (1 for an empty list), returning a new array.',
    lines: ['function addTodo(todos, text) {', '  const id = todos.length === 0 ? 1 : Math.max(...todos.map((t) => t.id)) + 1;', '  return [...todos, { id, text, done: false }];', '}'],
    distractors: ['  todos.push({ id, text, done: false });'],
    hints: ['React compares references. Which line produces a new array?'],
    explanation: 'The id is computed from the existing todos, then spread builds a new array with the old items plus one. `push` would mutate the input and keep the same reference, so React could miss the change.',
    skills: [IMM],
  }),
  parsonsEx({
    slug: 'parsons-toggle-todo', title: 'Toggle one todo',
    prompt: 'Arrange the lines into `toggleTodo(todos, id)`, which flips `done` on the matching todo and reuses every other todo unchanged.',
    lines: ['function toggleTodo(todos, id) {', '  return todos.map((t) =>', '    t.id === id ? { ...t, done: !t.done } : t', '  );', '}'],
    distractors: ['    t.id === id ? ((t.done = !t.done), t) : t'],
    hints: ['Change the one matching todo by building a new object.'],
    explanation: '`map` builds a new array, the matching todo is rebuilt with spread, and the others keep their references. The distractor flips `done` on the original object, mutating the previous state.',
    skills: [IMM],
  }),
  parsonsEx({
    slug: 'parsons-update-address', title: 'Update a nested field',
    prompt: 'Arrange the lines into `updateAddress(form, field, value)`, which sets one field inside `form.address` and returns a new form without mutating the old one.',
    lines: ['function updateAddress(form, field, value) {', '  const address = { ...form.address, [field]: value };', '  return { ...form, address };', '}'],
    distractors: ['  form.address[field] = value;'],
    hints: ['Every object on the path to the change needs a fresh copy.'],
    explanation: 'Spread copies one level, so the nested address gets its own copy with the computed key, and then the form is copied with the new address. The distractor mutates the shared address object.',
    skills: [IMM, 'forms'],
  }),
  parsonsEx({
    slug: 'parsons-email-error', title: 'Email error message',
    prompt: "Arrange the lines into `emailError(value)`: return `'Required'` for blank or whitespace-only input, `'Enter a valid email'` when there is no `@`, otherwise `null`.",
    lines: ['function emailError(value) {', '  const v = value.trim();', "  if (v === '') return 'Required';", "  if (!v.includes('@')) return 'Enter a valid email';", '  return null;', '}'],
    distractors: ["  if (value === '') return 'Required';"],
    hints: ['An empty string also has no `@`. Which message should it get?', 'Whitespace-only input counts as blank.'],
    explanation: 'Trimming first treats spaces as blank. The Required check must come before the `@` check, because an empty string would also fail the `@` test and get the wrong message. The distractor checks the untrimmed value, so `"  "` would get the email message.',
    skills: ['forms', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-can-submit', title: 'The submit gate',
    prompt: "Arrange the lines into `canSubmit(form, status)`: allow submitting only when `validate(form)` returns no errors and `status` is not `'submitting'`.",
    lines: ['function canSubmit(form, status) {', '  const errors = validate(form);', '  const hasErrors = Object.keys(errors).length > 0;', "  return !hasErrors && status !== 'submitting';", '}'],
    distractors: ['  const hasErrors = errors.length > 0;'],
    hints: ['`errors` is an object keyed by field name.'],
    explanation: 'Errors are derived from the form on demand, then counted with `Object.keys`. Blocking while submitting prevents double submits. The distractor reads `.length` on a plain object, which is `undefined`, so it would never see errors.',
    skills: ['forms'],
  }),
  parsonsEx({
    slug: 'parsons-cache-lookup', title: 'Fresh, stale, or miss',
    prompt: "Arrange the lines into `cacheLookup(cache, key, now, staleMs)`: return `{ status: 'miss' }` when there is no entry, otherwise `'fresh'` or `'stale'` together with the cached data.",
    lines: ['function cacheLookup(cache, key, now, staleMs) {', '  const entry = cache[key];', "  if (!entry) return { status: 'miss' };", '  const fresh = now - entry.fetchedAt < staleMs;', "  return { status: fresh ? 'fresh' : 'stale', data: entry.data };", '}'],
    distractors: ["  if (!entry || now - entry.fetchedAt >= staleMs) return { status: 'miss' };"],
    hints: ['Reading `entry.fetchedAt` before the miss check would throw.', 'Stale data is still shown while refetching.'],
    explanation: 'The miss check must come before any read of `entry`. Stale entries still return their data so the UI can show it while it revalidates. The distractor treats stale data as a miss and throws it away.',
    skills: ['caching'],
  }),
  parsonsEx({
    slug: 'parsons-merge-page', title: 'Append a page without duplicates',
    prompt: 'Arrange the lines into `mergePage(items, pageItems)`, which appends the new page but skips any item whose id is already loaded.',
    lines: ['function mergePage(items, pageItems) {', '  const seen = new Set(items.map((it) => it.id));', '  const added = pageItems.filter((it) => !seen.has(it.id));', '  return [...items, ...added];', '}'],
    distractors: ['  return [...items, ...pageItems];'],
    hints: ['Pages can overlap when the server inserts new items between requests.'],
    explanation: 'A Set of loaded ids makes the duplicate check fast, and only unseen items are appended. Appending the raw page would produce duplicate ids, which become duplicate keys among siblings.',
    skills: [RR, 'pagination'],
  }),
]);

// ---------------------------------------------------------------- fill in
const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished component or update function with a few blanks. They sit between reading and writing: you focus on the one decision each blank represents.

Type exactly what belongs in each blank. Extra spaces don't matter. Code blanks are case-sensitive, so \`className\` is not \`classname\`.

### Worked example

\`\`\`js
function toggleTodo(todos, id) {
  return todos.map((t) => (t.id === id ? { ___t, done: !t.done } : t));
}
\`\`\`

The blank must copy every existing field of the todo into the new object, then \`done\` overrides one of them. That is object spread: \`...\`. Leaving it out would produce an object with only \`done\`, losing the text and id.

### Common mistakes

- Reaching for a mutating method (\`push\`, \`sort\`) when the blank sits inside an immutable update.
- Quoting an expression. In JSX, \`src="{url}"\` is the literal text; \`src={url}\` is the variable.
`, [
  fillEx({
    slug: 'fill-element-object', title: 'An element by hand', difficulty: 1,
    prompt: 'Complete the element object for `<h1>Hello</h1>`.',
    template: 'const heading = { type: ___, props: ___, children: ___ };',
    blanks: [["'h1'", '"h1"'], ['{}'], ["['Hello']", '["Hello"]']],
    hints: ['Use `{}` for empty props and an array for children.'],
    explanation: 'The tag name is a string, empty props are `{}`, and children are always an array, here holding one string.',
    skills: [RR],
  }),
  fillEx({
    slug: 'fill-jsx-attrs', title: 'JSX attribute names', difficulty: 1,
    prompt: 'Complete the JSX so the button gets the CSS class `primary` and calls `save` when clicked.',
    template: '<button ___="primary" ___={save}>Save</button>',
    blanks: [['className'], ['onClick']],
    hints: ['JSX attributes are camelCase JavaScript props.'],
    explanation: '`class` is a reserved word in JavaScript, so the prop is `className`. Event props are camelCase, so `onclick` becomes `onClick`.',
  }),
  fillEx({
    slug: 'fill-curly-braces', title: 'Back into JavaScript', difficulty: 1,
    prompt: 'Complete the JSX so the image uses the `url` variable and the paragraph shows one more than `count`.',
    template: '<img src=___ alt="Logo" />\n<p>___</p>',
    blanks: [['{url}'], ['{count + 1}', '{1 + count}']],
    hints: ['Curly braces switch from markup to JavaScript.'],
    explanation: '`src={url}` passes the variable\'s value, while `src="{url}"` would pass the literal text. `{count + 1}` embeds the computed number as a child.',
    skills: [RR],
  }),
  fillEx({
    slug: 'fill-compiles-to-h', title: 'What JSX compiles to',
    prompt: 'Complete the call that `<a href="/home">Home</a>` compiles to.',
    template: "h(___, ___, 'Home')",
    blanks: [["'a'", '"a"'], ["{ href: '/home' }", '{ href: "/home" }']],
    hints: ['The first argument is the tag; the second is the props object.'],
    explanation: 'Each JSX element becomes one `h(type, props, ...children)` call. The attributes are gathered into a props object, and the text between the tags becomes a child.',
    skills: [RR],
  }),
  fillEx({
    slug: 'fill-default-prop', title: 'A default prop', difficulty: 1,
    prompt: "Make `size` default to `'md'` only when the prop is missing.",
    template: "function Avatar({ src, size ___ 'md' }) {\n  return { type: 'img', props: { src, className: 'avatar-' + size }, children: [] };\n}",
    blanks: [['=']],
    hints: ['Destructuring defaults use the assignment symbol.'],
    explanation: 'A destructuring default applies when the prop is `undefined`, so a caller who passes a size keeps it. Using `||` instead would also replace values like an empty string.',
  }),
  fillEx({
    slug: 'fill-children-placement', title: 'Placing children',
    prompt: "Complete `Panel` so it receives the caller's nested content and places it after the heading.",
    template: "function Panel({ title, ___ }) {\n  return { type: 'section', props: {}, children: [{ type: 'h2', props: {}, children: [title] }, ...___] };\n}",
    blanks: [['children'], ['children']],
    hints: ['Nested JSX arrives as a prop with a special name.', 'Spread the array so its items sit next to the heading.'],
    explanation: 'Nested content arrives as the `children` prop, already built. Spreading it puts each child beside the heading instead of nesting the whole array as one child.',
    skills: [RR],
  }),
  fillEx({
    slug: 'fill-zero-trap', title: 'No stray zero',
    prompt: 'Complete the condition so the pill is left out when `count` is 0, instead of rendering a stray "0".',
    template: 'const pill = count ___ 0 && makePill(count);\nreturn hFlat(\'div\', {}, \'Inbox\', pill);',
    blanks: [['>', '!==', '!=']],
    hints: ['Make the left side of `&&` a real boolean.'],
    explanation: 'With `count > 0`, the left side is `false` when count is 0, and `false` children are dropped. Plain `count && ...` would evaluate to 0, which renders as text.',
    skills: [RR],
  }),
  fillEx({
    slug: 'fill-ternary-render', title: 'Either or', difficulty: 1,
    prompt: "Complete the ternary so the status reads `'Online'` or `'Offline'`.",
    template: "function Status({ online }) {\n  return { type: 'span', props: {}, children: [online ___ 'Online' ___ 'Offline'] };\n}",
    blanks: [['?'], [':']],
    hints: ['condition ? valueIfTrue : valueIfFalse'],
    explanation: 'A ternary is an expression, so it can sit directly in the children array and pick one of two renderings.',
    skills: [RR],
  }),
  fillEx({
    slug: 'fill-map-list', title: 'Map data to elements',
    prompt: 'Complete the list so each user becomes an `li` with a stable key.',
    template: "const items = users.___((u) => ({ type: 'li', props: { key: ___ }, children: [u.name] }));",
    blanks: [['map'], ['u.id']],
    hints: ['Which array method returns one new item per input item?', 'Use the value that never changes for a user.'],
    explanation: '`map` turns each user into one element. The database id is unique and stable, which is exactly what a key needs.',
    skills: [RR],
  }),
  fillEx({
    slug: 'fill-sort-copy', title: 'Top n by score',
    prompt: 'Complete the code so it sorts a copy of `players` by score (highest first) and keeps the first `n`.',
    template: 'const top = [___players].sort((a, b) => b.score - a.score).slice(0, ___);',
    blanks: [['...'], ['n']],
    hints: ['Copy before an in-place method.'],
    explanation: 'Spreading into a new array means `sort` reorders the copy, not the caller\'s props. `slice(0, n)` keeps the first n entries of the sorted copy.',
    skills: [IMM],
  }),
  fillEx({
    slug: 'fill-derive-selected', title: 'Derive the selection',
    prompt: 'State stores only `selectedId`. Complete the line that derives the selected item.',
    template: 'const selected = items.___((it) => it.id ___ selectedId);',
    blanks: [['find'], ['===', '==']],
    hints: ['You want the first item that matches, not an array.'],
    explanation: '`find` returns the matching item (or `undefined`). Deriving it from the id means it always reflects the latest version of the item.',
  }),
  fillEx({
    slug: 'fill-toggle-one', title: 'Change one item',
    prompt: 'Complete the update so the matching todo gets a flipped `done` and keeps its other fields.',
    template: 'return todos.map((t) => (t.id === id ? { ___t, done: ___t.done } : t));',
    blanks: [['...'], ['!']],
    hints: ['Copy the fields, then override one.'],
    explanation: 'Spreading `t` copies its fields into a new object, and `done: !t.done` overrides one of them. Non-matching todos are returned as-is.',
    skills: [IMM],
  }),
  fillEx({
    slug: 'fill-update-field', title: 'One handler for every field',
    prompt: 'Complete `updateField` so it sets whichever field `name` refers to.',
    template: 'function updateField(form, name, value) {\n  return { ...form, ___: value };\n}',
    blanks: [['[name]']],
    hints: ['A key written plainly would literally be called "name".'],
    explanation: 'Square brackets make a computed property, so the key is the value of `name`, such as `email`. That lets one function serve every input.',
    skills: [IMM, 'forms'],
  }),
  fillEx({
    slug: 'fill-remove-item', title: 'Remove by id',
    prompt: 'Complete `removeTodo` so it returns a new array without the todo whose id matches.',
    template: 'function removeTodo(todos, id) {\n  return todos.___((t) => t.id ___ id);\n}',
    blanks: [['filter'], ['!==', '!=']],
    hints: ['Keep every todo except the matching one.'],
    explanation: '`filter` returns a new array of the items whose test is true, so keeping `t.id !== id` drops exactly the matching todo.',
    skills: [IMM],
  }),
  fillEx({
    slug: 'fill-cache-fresh', title: 'Fresh or stale',
    prompt: 'Complete the check: an entry is fresh while its age is below `staleMs`.',
    template: "const status = now - entry.fetchedAt ___ staleMs ? 'fresh' : 'stale';",
    blanks: [['<']],
    hints: ['Age is now minus the fetch time.'],
    explanation: 'The age of the entry is `now - fetchedAt`. While that is below the limit, the data is fresh; once it reaches the limit, it is stale and should be refetched in the background.',
    skills: ['caching'],
  }),
  fillEx({
    slug: 'fill-visible-range', title: 'First visible row',
    prompt: 'Complete the windowing math so `start` is the first row on screen, minus a few overscan rows, never below 0.',
    template: 'const start = Math.___(0, Math.___(scrollTop / rowHeight) - overscan);',
    blanks: [['max'], ['floor']],
    hints: ['A partly scrolled row is still on screen.', 'Clamp so the index is not negative.'],
    explanation: '`Math.floor(scrollTop / rowHeight)` is the index of the row at the top edge, even if it is partly hidden. Subtracting overscan adds a buffer, and `Math.max(0, ...)` keeps the index valid.',
    skills: ['scalability'],
  }),
  fillEx({
    slug: 'fill-vocab-elements', title: 'Element vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'JSX compiles to function calls that return plain ___. A component is a function from ___ to an element tree. A JSX tag that starts with a ___ letter calls your component instead of creating a host element.',
    blanks: [['objects', 'object'], ['props'], ['capital', 'uppercase', 'capitalized', 'upper-case']],
    hints: ['These terms come from the first two lessons.'],
    explanation: 'Elements are plain objects describing the UI. Components take one props object and return a tree. Capitalization tells the compiler to call your function.',
    skills: [RR],
  }),
  fillEx({
    slug: 'fill-vocab-lists', title: 'List vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Each element in a rendered list needs a ___ that is unique among its siblings and ___ across renders. Using the array ___ for it breaks when rows are inserted at the top.',
    blanks: [['key'], ['stable'], ['index']],
    hints: ['These terms come from the lists lesson.'],
    explanation: 'Keys give list items their identity. They must not repeat among siblings and must stay the same for the same item, which is why shifting indexes make poor keys.',
    skills: [RR],
  }),
  fillEx({
    slug: 'fill-vocab-state', title: 'State vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A value that can be computed from existing state should be ___ at render time, not stored. Updating state by building new objects instead of changing old ones is called an ___ update. React notices a change by comparing ___.',
    blanks: [['derived', 'computed'], ['immutable'], ['references', 'reference']],
    hints: ['These terms come from the state and events lessons.'],
    explanation: 'Derived values cannot drift from their source. Immutable updates produce new objects, so a reference comparison is enough to detect the change.',
    skills: [IMM],
  }),
  fillEx({
    slug: 'fill-vocab-forms-scale', title: 'Forms and scale vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'In a ___ input, the displayed value always comes from state. A cache that shows old data while fetching new data uses stale-while-___. Rendering only the rows that are on screen is called ___.',
    blanks: [['controlled'], ['revalidate'], ['windowing', 'virtualization', 'virtualizing']],
    hints: ['These terms come from the forms and systems view lessons.'],
    explanation: 'Controlled inputs make state the single source of truth. Stale-while-revalidate shows cached data instantly and refreshes it in the background. Windowing keeps long lists fast by rendering only visible rows.',
  }),
]);

// ---------------------------------------------------------------- spot the bug
const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a description of how it misbehaves: the tree it produces, the warning React prints, or the data that changed when it should not have. Read the code, trace it with the example in your head, and click the line that causes the bug.

React bugs are often quiet. A mutated prop or a bad key does not throw; the screen just shows the wrong thing later. Reasoning backwards from the symptom to the cause is the skill.

### Worked example

\`\`\`js
function InboxLine({ count }) {
  const pill = count && makePill(count);
  return hFlat('div', {}, 'Inbox', pill);
}
\`\`\`

Symptom: \`InboxLine({ count: 0 })\` renders "Inbox0". Trace it: \`0 && makePill(0)\` evaluates to \`0\`. \`hFlat\` drops \`false\` and \`null\` but keeps \`0\`, so the children are \`['Inbox', 0]\`. The bug is line 2. The condition should be \`count > 0\`.

### Common mistakes

- Clicking the line where the wrong output *appears* (the return) instead of the line where the bad value is *created*.
- Missing mutations. Any \`push\`, \`sort\`, or assignment to a property of an input is a suspect.
`, [
  spotEx({
    slug: 'spot-class-attr', title: 'Invalid DOM property', difficulty: 1,
    prompt: "React logs `Invalid DOM property 'class'. Did you mean 'className'?` when rendering this card. Click the buggy line.",
    code: code`
      function Card({ title }) {
        return (
          <div class="card">
            <h2>{title}</h2>
          </div>
        );
      }`,
    bugLines: [3],
    hints: ['JSX attributes are JavaScript prop names.'],
    explanation: '`class` is a reserved word in JavaScript, so JSX uses `className`. Line 3 should be `<div className="card">`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-quoted-expression', title: 'An image named {url}', difficulty: 1,
    prompt: "`Logo({ url: '/acme.png', name: 'Acme' })` produces props `{ src: '{url}', alt: 'Acme' }`, and the browser requests a file literally named `{url}`. Click the buggy line.",
    code: code`
      function Logo({ url, name }) {
        return <img src="{url}" alt={name} />;
      }`,
    bugLines: [2],
    hints: ['Compare how `src` and `alt` are written.'],
    explanation: 'Quotes make a JSX attribute a literal string, so `src="{url}"` is the text `{url}`. Curly braces without quotes, `src={url}`, pass the variable.',
    skills: ['debugging', RR],
  }),
  spotEx({
    slug: 'spot-lowercase-component', title: 'An unknown badge tag',
    prompt: "The compiled header contains `{ type: 'badge', props: { label: 'New' }, children: [] }` instead of the badge's `span`. Click the buggy line.",
    code: code`
      function Badge({ label }) {
        return <span className="badge">{label}</span>;
      }

      function Header() {
        return <div className="header"><badge label="New" /></div>;
      }`,
    bugLines: [6],
    hints: ['How does JSX decide whether a tag is a component or a host element?'],
    explanation: 'A lowercase tag compiles to a host element whose type is the string `\'badge\'`. Line 6 must use `<Badge label="New" />` so the compiler calls the `Badge` function.',
    skills: ['debugging', RR],
  }),
  spotEx({
    slug: 'spot-h-no-rest', title: 'Lost children',
    prompt: "`h('ul', {}, itemA, itemB)` returns an element whose `children` is `itemA` itself (not an array), and `itemB` is gone. Click the buggy line.",
    code: code`
      function h(type, props, children) {
        return { type, props: props ?? {}, children };
      }`,
    bugLines: [1],
    hints: ['How many child arguments can a caller pass?'],
    explanation: 'The wrong value appears in the return, but the cause is line 1: a plain `children` parameter receives only the third argument. A rest parameter, `...children`, gathers every remaining argument into an array.',
    skills: ['debugging', RR],
  }),
  spotEx({
    slug: 'spot-hflat-filter-boolean', title: 'A score of nothing',
    prompt: "`hFlat('p', {}, 'Score: ', 0)` returns children `['Score: ']`, so a score of zero disappears. Click the buggy line.",
    code: code`
      function hFlat(type, props, ...children) {
        const kept = children.flat(Infinity).filter(Boolean);
        return { type, props: props ?? {}, children: kept };
      }`,
    bugLines: [2],
    hints: ['Which values does `filter(Boolean)` remove?'],
    explanation: '`filter(Boolean)` removes every falsy value, including `0` and `\'\'`, which React renders. Line 2 should drop only `null`, `undefined`, `true`, and `false`.',
    skills: ['debugging', RR],
  }),
  spotEx({
    slug: 'spot-default-or', title: 'Zero errors shown as a dash',
    prompt: "`Stat({ label: 'Errors', value: 0 })` renders `Errors: -` instead of `Errors: 0`. Click the buggy line.",
    code: code`
      function Stat({ label, value }) {
        const shown = value || '-';
        return { type: 'div', props: { className: 'stat' }, children: [label + ': ' + shown] };
      }`,
    bugLines: [2],
    hints: ['`||` falls back for every falsy value.'],
    explanation: '`0 || \'-\'` is `\'-\'`, so line 2 hides a real zero. Use `value ?? \'-\'`, or a destructuring default `{ value = \'-\' }`, which only applies to `undefined`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-mutate-props', title: 'The tag list keeps growing',
    prompt: "Each time `TagList` renders, the parent's `tags` array gains another `'all'`, and React warns about duplicate keys. Click the buggy line.",
    code: code`
      function TagList({ tags }) {
        tags.push('all');
        const items = tags.map((t) => ({ type: 'li', props: { key: t }, children: [t] }));
        return { type: 'ul', props: {}, children: items };
      }`,
    bugLines: [2],
    hints: ['Props are read-only. Which line changes one?'],
    explanation: 'Line 2 mutates the caller\'s array, so every render adds another entry. Build a new array instead: `const all = [...tags, \'all\'];` and map over that.',
    skills: ['debugging', IMM],
  }),
  spotEx({
    slug: 'spot-children-nested', title: 'Children nested one level too deep',
    prompt: "When a `Card` is given two paragraphs, the body's children come out as `[[p, p]]` instead of `[p, p]`. Click the buggy line.",
    code: code`
      function Card({ title, children }) {
        const heading = { type: 'h2', props: {}, children: [title] };
        const body = { type: 'div', props: { className: 'card-body' }, children: [children] };
        return { type: 'div', props: { className: 'card' }, children: [heading, body] };
      }`,
    bugLines: [3],
    hints: ['`children` is already an array.'],
    explanation: 'Line 3 wraps the children array in another array. Use `children` directly (or spread it into a larger array) so each paragraph is a direct child of the body.',
    skills: ['debugging', RR],
  }),
  spotEx({
    slug: 'spot-zero-and', title: 'Inbox0',
    prompt: '`InboxLine({ count: 0 })` renders "Inbox0" because its children are `[\'Inbox\', 0]`. Click the buggy line.',
    code: code`
      function InboxLine({ count }) {
        const pill = count && { type: 'span', props: { className: 'pill' }, children: [String(count)] };
        return hFlat('div', {}, 'Inbox', pill);
      }`,
    bugLines: [2],
    hints: ['What does `0 && anything` evaluate to?'],
    explanation: '`0 && x` is `0`, and `hFlat`, like React, keeps `0` as a renderable child. Line 2 needs a real boolean on the left: `count > 0 && ...`.',
    skills: ['debugging', RR],
  }),
  spotEx({
    slug: 'spot-guard-order', title: 'Guard after the crash',
    prompt: "`Profile({ user: null })` throws `TypeError: Cannot read properties of null (reading 'name')` instead of rendering nothing. Click the buggy lines.",
    code: code`
      function Profile({ user }) {
        const name = user.name.toUpperCase();
        if (!user) return null;
        return { type: 'h2', props: {}, children: [name] };
      }`,
    bugLines: [2, 3],
    hints: ['A guard only protects the code after it.', 'Two lines need to trade places.'],
    explanation: 'Line 2 reads `user.name` before line 3 checks that `user` exists. Swapping them puts the early `return null` first, so a missing user renders nothing.',
    skills: ['debugging', RR],
  }),
  spotEx({
    slug: 'spot-index-key', title: 'The checkbox jumps rows',
    prompt: 'The user ticks the checkbox on "Write report". A new task is then inserted at the top, and the tick now shows on the new task instead. Click the buggy line.',
    code: code`
      function TaskList({ tasks }) {
        const items = tasks.map((t, i) => ({ type: 'li', props: { key: i }, children: [t.title] }));
        return { type: 'ul', props: {}, children: items };
      }`,
    bugLines: [2],
    hints: ['What identifies each row across renders?'],
    explanation: 'With index keys, inserting at the top gives the new task key 0, which used to belong to "Write report", so React reuses that row\'s state. Line 2 should use the stable `t.id` as the key.',
    skills: ['debugging', RR],
  }),
  spotEx({
    slug: 'spot-sort-mutates', title: 'The parent list reordered',
    prompt: "After `PriceList` renders, the parent's `products` array is sorted by price, and another table that uses the same array changed order too. Click the buggy line.",
    code: code`
      function PriceList({ products }) {
        const sorted = products.sort((a, b) => a.price - b.price);
        const rows = sorted.map((p) => ({ type: 'li', props: { key: p.id }, children: [p.name] }));
        return { type: 'ul', props: {}, children: rows };
      }`,
    bugLines: [2],
    hints: ['Does `sort` return a new array?'],
    explanation: '`sort` reorders the array in place and returns the same array, so line 2 mutates the prop. Sort a copy instead: `[...products].sort(...)`.',
    skills: ['debugging', IMM],
  }),
  spotEx({
    slug: 'spot-key-on-child', title: 'Keys in the wrong place',
    prompt: 'React warns "Each child in a list should have a unique key prop", even though every `span` has a key. Click the buggy lines.',
    code: code`
      function UserList({ users }) {
        const items = users.map((u) => ({
          type: 'li',
          props: {},
          children: [{ type: 'span', props: { key: u.id }, children: [u.name] }],
        }));
        return { type: 'ul', props: {}, children: items };
      }`,
    bugLines: [4, 5],
    hints: ['Which elements are siblings in the list?'],
    explanation: 'The key belongs on the elements that sit side by side in the array, the `li`s. Line 4 should be `props: { key: u.id }`, and the key on line 5 should be removed, because each span is an only child.',
    skills: ['debugging', RR],
  }),
  spotEx({
    slug: 'spot-stored-derived', title: 'The badge that never updates',
    prompt: '`toggleTodo` marks "Write" as done, and the list shows it checked, but the badge still says 2 remaining. `toggleTodo` only updates `todos`. Click the buggy lines.',
    code: code`
      const initialState = {
        todos: [{ id: 1, text: 'Write', done: false }, { id: 2, text: 'Ship', done: false }],
        remaining: 2,
      };

      function RemainingBadge(state) {
        return { type: 'span', props: {}, children: [String(state.remaining)] };
      }`,
    bugLines: [3, 7],
    hints: ['Can `remaining` be computed from something already stored?'],
    explanation: 'Line 3 stores a value that can be derived, and line 7 reads that stored copy, which drifts when only `todos` changes. Remove `remaining` from state and compute it in the badge: `state.todos.filter((t) => !t.done).length`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-push-state', title: 'Same array back',
    prompt: "After `addTodo`, the screen does not update, and the check `addTodo(todos, 'x') !== todos` fails. Click the buggy lines.",
    code: code`
      function addTodo(todos, text) {
        const id = nextId(todos);
        todos.push({ id, text, done: false });
        return todos;
      }`,
    bugLines: [3, 4],
    hints: ['React compares the old and new references.'],
    explanation: 'Line 3 mutates the existing array and line 4 returns that same reference, so `old === new` and React sees no change. Both lines become `return [...todos, { id, text, done: false }];`.',
    skills: ['debugging', IMM],
  }),
  spotEx({
    slug: 'spot-shallow-toggle', title: 'Undo shows the change too',
    prompt: 'After `toggleTodo(todos, 1)`, the undo history shows todo 1 flipped in the **previous** state as well. Click the buggy line.',
    code: code`
      function toggleTodo(todos, id) {
        const next = [...todos];
        const todo = next.find((t) => t.id === id);
        todo.done = !todo.done;
        return next;
      }`,
    bugLines: [4],
    hints: ['`[...todos]` copies the list. Does it copy the todos inside it?'],
    explanation: 'The spread copies the array but not the objects in it, so `todo` is the same object the previous state holds. Line 4 mutates it. Rebuild the one todo instead: `todos.map((t) => t.id === id ? { ...t, done: !t.done } : t)`.',
    skills: ['debugging', IMM],
  }),
  spotEx({
    slug: 'spot-literal-key', title: 'A field called name',
    prompt: "`updateField({ email: '' }, 'email', 'a@b.co')` returns `{ email: '', name: 'a@b.co' }`. Click the buggy line.",
    code: code`
      function updateField(form, name, value) {
        return { ...form, name: value };
      }`,
    bugLines: [2],
    hints: ['Is the key the word "name" or the value of `name`?'],
    explanation: 'A plain key in an object literal is taken literally. Line 2 needs a computed key, `[name]: value`, so the field named by the argument is updated.',
    skills: ['debugging', 'forms'],
  }),
  spotEx({
    slug: 'spot-visible-errors', title: 'Shouting at a blank form',
    prompt: 'A brand-new signup form shows "Required" under every field before the user has typed anything. Click the buggy line.',
    code: code`
      function visibleErrors(errors, touched) {
        const out = {};
        for (const key of Object.keys(errors)) {
          if (errors[key]) out[key] = errors[key];
        }
        return out;
      }`,
    bugLines: [4],
    hints: ['The function receives `touched`. Is it used?'],
    explanation: 'Line 4 keeps every error that exists, so pristine fields show errors too. The condition should be `touched[key]`, so only fields the user has visited show their message.',
    skills: ['debugging', 'forms'],
  }),
  spotEx({
    slug: 'spot-cache-reversed', title: 'Fresh data refetched',
    prompt: 'With `staleMs` of 30000, data fetched 1 second ago is reported `stale` and refetched, while 5-minute-old data is reported `fresh`. Click the buggy line.',
    code: code`
      function cacheLookup(cache, key, now, staleMs) {
        const entry = cache[key];
        if (!entry) return { status: 'miss' };
        const fresh = now - entry.fetchedAt > staleMs;
        return { status: fresh ? 'fresh' : 'stale', data: entry.data };
      }`,
    bugLines: [4],
    hints: ['Fresh means the age is still below the limit.'],
    explanation: 'Line 4 calls an entry fresh when its age is **above** the limit, which inverts the rule. It should be `now - entry.fetchedAt < staleMs`.',
    skills: ['debugging', 'caching'],
  }),
  spotEx({
    slug: 'spot-merge-no-dedupe', title: 'The same item twice',
    prompt: 'After page 2 loads, one product appears twice and React warns about two children with the same key. The server inserted an item between the two requests, so the pages overlap. Click the buggy line.',
    code: code`
      function mergePage(items, pageItems) {
        const next = [...items, ...pageItems];
        return next;
      }`,
    bugLines: [2],
    hints: ['Overlapping pages share some ids.'],
    explanation: 'Line 2 appends every page item, including ones already loaded. Skip ids you have already seen: build a Set of loaded ids and append only `pageItems.filter((it) => !seen.has(it.id))`.',
    skills: ['debugging', 'pagination'],
  }),
  spotEx({
    slug: 'spot-stale-response', title: 'The feed that never grows',
    prompt: 'Responses for the current request are ignored, so the feed never grows, while a late response for an old request does get appended. Click the buggy line.',
    code: code`
      function feedReducer(state, action) {
        switch (action.type) {
          case 'fetchSuccess':
            if (action.requestCursor === state.cursor) return state;
            return { ...state, items: mergePage(state.items, action.page.items), cursor: action.page.nextCursor };
          default:
            return state;
        }
      }`,
    bugLines: [4],
    hints: ['Which responses should be thrown away?'],
    explanation: 'A response belongs to the current request when its `requestCursor` equals `state.cursor`. Line 4 discards exactly those and accepts the stale ones. It should be `!==`.',
    skills: ['debugging', 'reducers'],
  }),
]);

// ---------------------------------------------------------------- matching
const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas: a piece of JSX and the element it compiles to, a requirement and the update that meets it, a value and whether it belongs in state. Seeing related concepts side by side helps you tell apart things that are easy to confuse, such as \`false\` and \`0\` as children, or \`[...arr]\` and a deep copy.

### Worked example

Match each conditional-rendering idiom with its job: a ternary chooses between two trees; \`return null\` renders nothing; \`cond && <X />\` renders X only when the condition holds.
Start with the pairs you are sure of. Each one you place narrows the remaining choices.

### Common mistakes

- Guessing early. Do the pairs you are sure of first, then reason about the rest.
- Matching on a familiar word instead of the meaning. Read the whole right-hand item before you pick it.
`, [
  matchEx({
    slug: 'match-jsx-to-element', title: 'JSX and its element',
    prompt: 'Match each piece of JSX with what it compiles to.',
    pairs: [['`<h1>Hi</h1>`', "{ type: 'h1', props: {}, children: ['Hi'] }"], ['`<img src={url} />`', "{ type: 'img', props: { src: url }, children: [] }"], ['`<div className="row" />`', "{ type: 'div', props: { className: 'row' }, children: [] }"], ['`<Badge label="New" />`', "a call to Badge({ label: 'New' })"], ['`<p>{count + 1}</p>`', 'a p whose child is the computed number']],
    explanation: 'Lowercase tags become element objects with a string type, attributes become props, and nested content becomes children. A capitalized tag calls your component with the props object, and curly braces embed a computed value.',
    skills: [RR],
  }),
  matchEx({
    slug: 'match-jsx-mistakes', title: 'JSX mistakes and their effect',
    prompt: 'Match each mistake with what goes wrong.',
    pairs: [['`<div class="x">`', 'React warns: use className'], ['`<img src="{url}" />`', 'passes the literal text {url}'], ['`<badge />` for your component', "creates a host tag named 'badge'"], ['two sibling roots in one return', 'syntax error: wrap them in one parent'], ['`onclick={save}`', 'unknown prop: events are camelCase']],
    explanation: 'JSX follows JavaScript naming: `className` and camelCase events. Quotes make literal strings, capitalization decides component versus tag, and one expression can only return one root.',
    skills: [RR],
  }),
  matchEx({
    slug: 'match-default-props', title: 'When defaults apply', difficulty: 2,
    prompt: "The component is `function Avatar({ size = 'md' })`. Match each call with the value of `size`.",
    pairs: [['`Avatar({})`', "'md' (prop missing)"], ['`Avatar({ size: undefined })`', "'md' (undefined counts as missing)"], ['`Avatar({ size: null })`', 'null (defaults ignore null)'], ["`Avatar({ size: '' })`", 'the empty string is kept'], ["`Avatar({ size: 'lg' })`", "'lg'"]],
    hints: ['Destructuring defaults only react to undefined.'],
    explanation: 'A destructuring default applies only when the value is `undefined`, whether the prop is missing or passed as `undefined`. `null` and `\'\'` are real values and are kept, unlike with `||`.',
  }),
  matchEx({
    slug: 'match-composition-terms', title: 'Composition vocabulary',
    prompt: 'Match each term with its meaning.',
    pairs: [['`children` prop', 'content nested between the opening and closing tags'], ['slot prop such as `footer`', 'a named place for caller-built elements'], ['component passed as a prop', 'a function the receiver calls to render'], ['layout component', 'places content without inspecting it'], ['composition', 'building big UIs from small single-job parts']],
    explanation: 'Children and slot props carry already-built elements into a layout component, which only decides where they go. Passing components as props and combining small parts is what composition means.',
    skills: [RR],
  }),
  matchEx({
    slug: 'match-conditional-idioms', title: 'Conditional rendering idioms',
    prompt: 'Match each idiom with its job.',
    pairs: [["`online ? 'On' : 'Off'`", 'choose between two renderings'], ['`if (!user) return null;`', 'render nothing for a guard case'], ['`isAdmin && <Panel />`', 'render the panel only when true'], ['`count > 0 && <Pill />`', 'avoid a stray 0 on screen'], ['early-returning helper component', 'replace a deeply nested ternary']],
    explanation: 'Ternaries pick one of two trees, early returns handle guard cases, and `&&` renders something only when its left side is truthy. Comparing explicitly avoids the zero trap, and extracting a helper keeps complex branching readable.',
    skills: [RR],
  }),
  matchEx({
    slug: 'match-child-values', title: 'What children render', difficulty: 2,
    prompt: 'Match each child value with what React (and `hFlat`) does with it.',
    pairs: [['`false`', 'dropped: the leftover of a false &&'], ['`null`', 'dropped: the explicit nothing'], ['`0`', 'rendered as the text 0'], ["`'Hi'`", 'rendered as text'], ['`[a, [b]]`', 'flattened into a and b']],
    hints: ['Only booleans, null, and undefined disappear.'],
    explanation: 'Booleans, `null`, and `undefined` are dropped, which is what makes `cond && <X />` render nothing. Numbers, including `0`, and strings are rendered, and nested arrays from `map` are flattened.',
    skills: [RR],
  }),
  matchEx({
    slug: 'match-list-tools', title: 'Building a list',
    prompt: 'Match each step with its role when rendering a list.',
    pairs: [['`items.filter(...)`', 'drop rows before rendering'], ['`[...items].sort(...)`', 'order rows without touching props'], ['`.slice(0, n)`', 'cap how many rows show'], ['`.map(...)`', 'turn data into elements'], ['`key: item.id`', 'stable identity for each row']],
    explanation: 'Transform the data first (filter, sorted copy, slice), then map it into elements as the last step. Each element gets a stable key from its data.',
    skills: [RR, 'data-transformation'],
  }),
  matchEx({
    slug: 'match-key-choices', title: 'Choosing a key', difficulty: 2,
    prompt: 'Match each key choice with its outcome.',
    pairs: [['database id', 'stable and unique: the right choice'], ['index in a list that never changes', 'acceptable, nothing ever shifts'], ['index in a list with inserts', 'row state attaches to the wrong items'], ['`Math.random()`', 'a new key every render remounts every row'], ['a name that two users share', 'duplicate keys among siblings']],
    explanation: 'Keys must be unique among siblings and stable across renders. Ids satisfy both. Indexes are only stable when the list never changes, random keys are never stable, and non-unique fields collide.',
    skills: [RR],
  }),
  matchEx({
    slug: 'match-state-or-derived', title: 'Store it or derive it?',
    prompt: 'Match each piece of screen data with how it should be handled.',
    pairs: [['text typed in the search box', 'store: only the user knows it'], ['rows matching the search', 'derive: filter items by the query'], ['which row the user picked', 'store the id of the row'], ['the picked row object', 'derive: find it by the stored id'], ['the price label $19.99', 'derive: format the stored cents']],
    explanation: 'Store only what nothing else can reproduce: user input and choices. Everything computable from that, such as matches, the selected object, and formatted labels, is derived at render time so it can never drift.',
  }),
  matchEx({
    slug: 'match-immutable-updates', title: 'Immutable update recipes',
    prompt: 'Match each change with the update that makes it without mutating.',
    pairs: [['add an item', '[...arr, item]'], ['remove the item with id', 'arr.filter((t) => t.id !== id)'], ['change the item with id', 'arr.map((t) => t.id === id ? { ...t, done: true } : t)'], ['increment a counter field', '{ ...state, count: state.count + 1 }'], ['set a nested city', '{ ...form, address: { ...form.address, city } }']],
    explanation: 'Each recipe builds new containers along the path to the change and reuses everything else. Nested data needs a spread at every level, because spread only copies one level.',
    skills: [IMM],
  }),
  matchEx({
    slug: 'match-form-pieces', title: 'Pieces of a controlled form',
    prompt: 'Match each piece with its role.',
    pairs: [['`value={form.email}`', 'the input displays what state holds'], ['`onChange` handler', 'computes the next form object'], ['`validate(form)`', 'errors derived on every render'], ['`touched`', 'which fields the user has visited'], ['`canSubmit`', 'no errors and not already submitting']],
    explanation: 'State drives the input, change events produce the next state, and errors are derived from the values. The touched map decides which errors to show, and the submit gate combines validity with the submission status.',
    skills: ['forms'],
  }),
  matchEx({
    slug: 'match-client-scale', title: 'A client at scale', difficulty: 2,
    prompt: 'Match each technique with the problem it solves.',
    pairs: [['a query key from resource and params', 'identifies one cached request'], ['stale-while-revalidate', 'show cached data while refetching'], ['dedupe pages by id', 'overlapping pages create duplicates'], ['windowing', 'thousands of rows would be too many elements'], ['checking requestCursor in the reducer', 'a late response for an old request'], ['invalidate keys by prefix', 'cached lists are wrong after a write']],
    explanation: 'Cache keys and stale-while-revalidate cut repeat requests while keeping data current. Deduping and cursor checks keep the list correct on an unreliable network, windowing keeps rendering cheap, and invalidation clears lists a write has made out of date.',
    skills: ['caching'],
  }),
]);

// ---------------------------------------------------------------- worked examples
const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem. It works best when you stay active.

At each checkpoint, **predict the next step before you reveal it**. Predicting and then checking is far stronger than reading passively.

### Worked example

Every exercise in this lesson is a worked example. For each one:

1. Read the step and the data it describes.
2. Answer the checkpoint: what tree will this produce, or what should the next change be?
3. Lock it in, then compare with the next step.

For instance, a step might show \`hFlat('div', {}, 'Inbox', count && pill)\` and ask what the children are when \`count\` is 0. Commit to an answer before you look. The next step explains why it is \`['Inbox', 0]\`.

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you won't learn much from the example.
- Reading only the final code. The value is in the wrong turns along the way, because those are the bugs you will write yourself.
`, [
  stepsEx({
    slug: 'worked-jsx-to-tree', title: 'From JSX to an element tree', difficulty: 1,
    prompt: "Goal: write the element object for this JSX when `user.name` is `'Ada'`.\n\n```jsx\n<ul className=\"nav\">\n  <li>Home</li>\n  <li>{user.name}</li>\n</ul>\n```",
    steps: [
      { text: "The root tag is `ul` with one attribute, so the root is `{ type: 'ul', props: { className: 'nav' }, children: [...] }`.",
        question: 'How many children does the `ul` have?', options: ['2', '1', '3'], answer: 0 },
      { text: "Two `li` elements, so the children array holds two element objects. The first is `{ type: 'li', props: {}, children: ['Home'] }`.",
        question: 'What is the child of the second `li`?', options: ["'Ada', the value of user.name", "the text '{user.name}'", "the text 'user.name'"], answer: 0 },
      { text: "Curly braces evaluate the expression, so the child is `'Ada'`. Final tree:\n\n```js\n{\n  type: 'ul',\n  props: { className: 'nav' },\n  children: [\n    { type: 'li', props: {}, children: ['Home'] },\n    { type: 'li', props: {}, children: ['Ada'] },\n  ],\n}\n```\n\nEvery tag becomes an object, every attribute a prop, and every nested thing a child." },
    ],
    hints: ['Each tag is one object; its attributes are props and its contents are children.'],
    explanation: 'JSX maps one-to-one onto element objects. Attributes go into props, nested elements and text go into the children array, and curly braces insert the value of a JavaScript expression.',
    skills: [RR],
  }),
  stepsEx({
    slug: 'worked-hflat', title: 'Growing h into hFlat',
    prompt: 'Goal: extend `h(type, props, ...children)` so it handles children from `map` and from conditional `&&` expressions.',
    steps: [
      { text: "Start with `h`: `return { type, props: props ?? {}, children };`. A list component calls `h('ul', {}, items)` where `items` came from `map`.",
        question: 'What is `children` in that call?', options: ['`[items]`, an array holding one array', '`items` itself'], answer: 0 },
      { text: 'The rest parameter wraps the array in another array, and maps can nest further. Flatten with `children.flat(Infinity)`. Next, a call like `h(\'div\', {}, isAdmin && panel)` with `isAdmin` false passes `false` as a child.',
        question: 'Which child values should be removed?', options: ['`false`, `true`, `null`, and `undefined`', 'every falsy value, including `0` and `\'\'`'], answer: 0 },
      { text: 'React drops booleans, null, and undefined, but renders numbers and strings. So the filter must be explicit, not `filter(Boolean)`.',
        question: "What children does `hFlat('p', {}, 'Score: ', 0)` produce?", options: ["`['Score: ', 0]`", "`['Score: ']`"], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction hFlat(type, props, ...children) {\n  const kept = children\n    .flat(Infinity)\n    .filter((c) => c !== null && c !== undefined && c !== true && c !== false);\n  return { type, props: props ?? {}, children: kept };\n}\n```\n\nKeeping `0` is why `{count && <Pill />}` shows a stray zero in real React too.' },
    ],
    hints: ['Think about what a map and a false condition each pass in as children.'],
    explanation: 'Flattening handles arrays produced by `map`, and the explicit filter removes exactly the leftovers of conditional expressions. Numbers and strings, including `0`, are real content and must stay.',
    skills: [RR],
  }),
  stepsEx({
    slug: 'worked-badge-props', title: 'A badge with careful defaults',
    prompt: "Goal: `Badge({ label, color, count })` returns a `span` with class `badge badge-<color>` (color defaults to `gray`). When `count` is given, the text is `label (count)`.",
    steps: [
      { text: "Start with the signature `function Badge({ label, color = 'gray', count })`.",
        question: "What is `color` for `Badge({ label: 'New', color: undefined })`?", options: ["'gray'", 'undefined'], answer: 0 },
      { text: "Destructuring defaults apply when the value is `undefined`, missing or explicit. A teammate suggests `const c = color || 'gray'` instead.",
        question: "With `||`, what is the color for `Badge({ label: 'X', color: '' })`?", options: ["'gray'", "'' (kept)"], answer: 0 },
      { text: "`||` replaces any falsy value, so `''` becomes gray. Keep the destructuring default. For the count, test for `undefined` explicitly: `count !== undefined ? label + ' (' + count + ')' : label`.",
        question: "What text does `Badge({ label: 'Inbox', count: 0 })` show?", options: ["'Inbox (0)'", "'Inbox'"], answer: 0 },
      { text: "Final version:\n\n```js\nfunction Badge({ label, color = 'gray', count }) {\n  const text = count !== undefined ? label + ' (' + count + ')' : label;\n  return { type: 'span', props: { className: 'badge badge-' + color }, children: [text] };\n}\n```\n\nA count of 0 is real information, so it is shown. Only a missing count is left out." },
    ],
    hints: ['Decide which values count as "missing" before you choose an operator.'],
    explanation: 'Destructuring defaults and explicit `undefined` checks treat only missing props as missing. `||` and plain truthiness checks would wrongly hide valid values like `0` and the empty string.',
    skills: [RR],
  }),
  stepsEx({
    slug: 'worked-card-slots', title: 'A card with a body and an optional footer',
    prompt: "Goal: `Card({ title, footer, children })` returns a `div.card` with an `h2`, a `div.card-body` holding the children, and a `div.card-footer` holding `footer` only when one is given.",
    steps: [
      { text: "Children arrive already built as an array, so the body is `{ type: 'div', props: { className: 'card-body' }, children }`.",
        question: 'If the caller nests two paragraphs, what is the body\'s `children`?', options: ['`[p, p]`', '`[[p, p]]`'], answer: 0 },
      { text: 'Using the array directly gives `[p, p]`. `footer` is a **slot prop**: the caller passes an element, and the card decides where it goes.',
        question: 'How should the card leave the footer out when none is given?', options: ['Build the children array with or without the footer element', 'Always include a footer div, even if it is empty'], answer: 0 },
      { text: 'Including an empty footer div would leave a stray element in the tree. Build the list conditionally.',
        question: 'Should `Card` inspect what kind of elements are in `children`?', options: ['No, it only places them', 'Yes, to validate them'], answer: 0 },
      { text: "Final version:\n\n```js\nfunction Card({ title, footer, children }) {\n  const parts = [\n    { type: 'h2', props: {}, children: [title] },\n    { type: 'div', props: { className: 'card-body' }, children },\n  ];\n  if (footer) parts.push({ type: 'div', props: { className: 'card-footer' }, children: [footer] });\n  return { type: 'div', props: { className: 'card' }, children: parts };\n}\n```\n\n`parts` is a new local array, so pushing to it mutates nothing the caller owns." },
    ],
    hints: ['Children and slots are already-built elements; the card only decides placement.'],
    explanation: 'Layout components place the elements they receive without rebuilding or inspecting them. Optional slots are added only when present, and pushing to a local array the component created is not a mutation of props.',
    skills: [RR],
  }),
  stepsEx({
    slug: 'worked-zero-trap', title: 'The inbox pill and the number zero',
    prompt: 'Goal: `InboxLine({ count })` renders `Inbox` plus a pill showing the count, but only when there is at least one message. It builds its tree with `hFlat`.',
    steps: [
      { text: "First try: `return hFlat('div', {}, 'Inbox', count && pill(count));`. With `count` 3, the children are `['Inbox', <pill>]`.",
        question: 'What are the children when `count` is 0?', options: ["`['Inbox', 0]`", "`['Inbox']`"], answer: 0 },
      { text: "`0 && x` evaluates to `0`, and `hFlat` keeps `0`, just as React renders it. The screen shows \"Inbox0\". Make the left side a real boolean: `count > 0 && pill(count)`.",
        question: 'What are the children for `count` 0 now?', options: ["`['Inbox']`, because false is dropped", "`['Inbox', false]`"], answer: 0 },
      { text: "Final version:\n\n```js\nfunction InboxLine({ count }) {\n  return hFlat('div', {}, 'Inbox', count > 0 && pill(count));\n}\n```\n\nA ternary works too: `count > 0 ? pill(count) : null`. Both give the renderer `false` or `null`, which are dropped, never `0`." },
    ],
    hints: ['`&&` returns its left operand when that operand is falsy.'],
    explanation: '`&&` returns the left value when it is falsy, and `0` is a renderable child, so the stray zero appears. Comparing with `> 0` turns the left side into `false`, which is dropped.',
    skills: [RR],
  }),
  stepsEx({
    slug: 'worked-leaderboard', title: 'A top-three leaderboard',
    prompt: "Goal: `renderLeaderboard(players)` returns an `ol` of the 3 highest scorers, each `li` reading like `1. Ada (90)`, keyed by player id, without changing `players`.",
    steps: [
      { text: 'Sort a copy so props stay untouched: `[...players].sort((a, b) => b.score - a.score)`.',
        question: 'Why `b.score - a.score` rather than `a.score - b.score`?', options: ['It puts the highest score first', 'It puts the lowest score first'], answer: 0 },
      { text: 'A negative result puts `a` first, so `b - a` sorts from high to low. Then `.slice(0, 3)` keeps the top three, and `.map((p, i) => ...)` builds each `li`.',
        question: 'What should the key be?', options: ['`p.id`', '`i`, the position'], answer: 0 },
      { text: 'Ranks change as scores change, so the position is not a stable identity. The index is still fine for the **text**: the rank shown is `i + 1`.',
        question: 'If only 2 players exist, how many `li` elements are rendered?', options: ['2', '3, with one empty'], answer: 0 },
      { text: "Final version:\n\n```js\nfunction renderLeaderboard(players) {\n  const top = [...players].sort((a, b) => b.score - a.score).slice(0, 3);\n  const items = top.map((p, i) => ({\n    type: 'li',\n    props: { key: p.id },\n    children: [(i + 1) + '. ' + p.name + ' (' + p.score + ')'],\n  }));\n  return { type: 'ol', props: {}, children: items };\n}\n```\n\n`slice` never invents rows, so a short list simply renders fewer items." },
    ],
    hints: ['Copy, sort, slice, then map.'],
    explanation: 'The data pipeline runs before the map: a sorted copy, then a slice. The id is the key because it follows the player wherever they move, and the index is used only to display the rank.',
    skills: [RR, IMM],
  }),
  stepsEx({
    slug: 'worked-index-keys', title: 'Why index keys misplace state',
    prompt: 'Goal: trace what React does with index keys. A task list shows a checkbox per row, and React keeps each row\'s checkbox state by key. The list is `[Write, Ship]`, and the user has ticked Write.',
    steps: [
      { text: 'Render 1 uses index keys: key 0 is Write (ticked), key 1 is Ship. Now "Plan" is inserted at the top. Render 2: key 0 is Plan, key 1 is Write, key 2 is Ship.',
        question: 'Which row shows the tick after render 2?', options: ['Plan, because it now has key 0', 'Write'], answer: 0 },
      { text: 'React matched old and new rows by key, and key 0 now belongs to Plan, so the tick moves there. Switch to ids: Write is 7, Ship is 8, Plan is 9.',
        question: 'After the insert, which key carries the tick?', options: ['7, which is still Write', '9'], answer: 0 },
      { text: 'With ids, Write keeps key 7 wherever it sits, so its state stays with it. Plan arrives as a new key and gets fresh state.',
        question: 'When is an index key acceptable?', options: ['For a static list that never inserts, deletes, or reorders', 'For a sortable table'], answer: 0 },
      { text: 'Summary: a key is the row\'s identity across renders. Index keys describe **position**, so any insert, delete, or reorder makes React pair the wrong old and new rows. Data ids describe the **item**, so state follows the item.' },
    ],
    hints: ['React pairs old and new rows by key, not by content.'],
    explanation: 'React reuses state for the element with the same key. Index keys change meaning when rows shift, so state lands on the wrong item; stable ids keep each item\'s state attached to it.',
    skills: [RR],
  }),
  stepsEx({
    slug: 'worked-minimal-state', title: 'Choosing the minimal state',
    prompt: 'Goal: a todo screen shows the list, filter tabs (all, active, done), an "N left" badge, and a "Clear completed" button only when something is done. Decide what to store.',
    steps: [
      { text: 'Candidates: `todos`, `filter`, `visibleTodos`, `remaining`, `hasCompleted`.',
        question: 'Which must be stored in state?', options: ['`todos` and `filter`', 'All five'], answer: 0 },
      { text: 'Only the todos and the chosen tab cannot be computed. The rest derive from them. Suppose someone stores `remaining` anyway and updates it in `toggle` but forgets in `remove`.',
        question: 'After removing an unfinished todo, what does the badge show?', options: ['One too many, a stale number', 'The correct number'], answer: 0 },
      { text: 'Every stored copy is another place to forget an update. Derived values cannot drift. Now add editing: the user clicks a todo to edit it.',
        question: 'What should state hold for the todo being edited?', options: ['Its id', 'A copy of the todo object'], answer: 0 },
      { text: "Final view-model, computed on every render:\n\n```js\nfunction todoView(state) {\n  const { todos, filter, editingId } = state;\n  const visible = filter === 'all' ? todos : todos.filter((t) => (filter === 'done' ? t.done : !t.done));\n  return {\n    visible,\n    remaining: todos.filter((t) => !t.done).length,\n    hasCompleted: todos.some((t) => t.done),\n    editing: todos.find((t) => t.id === editingId) ?? null,\n  };\n}\n```" },
    ],
    hints: ['Ask of each value: can I compute it from what I already store?'],
    explanation: 'Minimal state is the user\'s data plus their choices. Everything else is derived on each render, so it always agrees with the source. Storing an id rather than an object copy keeps edits visible everywhere.',
  }),
  stepsEx({
    slug: 'worked-toggle-immutable', title: 'Toggling a todo the immutable way',
    prompt: 'Goal: `toggleTodo(todos, id)` flips one todo\'s `done` and returns the next state without mutating the current one.',
    steps: [
      { text: 'First try: find the index, run `todos[i].done = !todos[i].done`, and `return todos`.',
        question: 'Will React see the change?', options: ['No, the array reference is the same', 'Yes, the data changed'], answer: 0 },
      { text: 'React compares references, and `old === new`. Second try: `const next = [...todos];`, then find the todo in `next` and flip `done`.',
        question: 'Is the previous state unchanged now?', options: ['No, the todo object is shared by both arrays', 'Yes, the array was copied'], answer: 0 },
      { text: 'Spread copies one level: a new list holding the same todo objects. Flipping `done` mutates an object the old state still holds. Instead, rebuild only the changed todo with `map` and object spread.',
        question: 'With 3 todos, toggling id 2 creates how many new objects?', options: ['A new array plus 1 new todo; the other 2 are reused', 'A new array plus 3 new todos'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction toggleTodo(todos, id) {\n  return todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t));\n}\n```\n\nNew containers along the changed path, shared references everywhere else. That is cheap and keeps the old state intact for undo.' },
    ],
    hints: ['Spread copies one level only.'],
    explanation: 'Immutable updates must copy every object on the path to the change. `map` creates the new array, and spreading the matching todo creates its replacement, while unchanged todos are safely shared.',
    skills: [IMM],
  }),
  stepsEx({
    slug: 'worked-todos-reducer', title: 'One reducer for every todo update',
    prompt: "Goal: `todosReducer(todos, action)` handles `{ type: 'add', text }`, `{ type: 'toggle', id }`, and `{ type: 'remove', id }` without mutating `todos`.",
    steps: [
      { text: "Switch on `action.type`. For `'add'`, the new id is one more than the largest: `Math.max(...todos.map((t) => t.id)) + 1`.",
        question: 'What does that expression give for an empty list?', options: ['`-Infinity`, so the empty list needs a special case', '1, automatically'], answer: 0 },
      { text: '`Math.max()` with no arguments is `-Infinity`, so guard it: `todos.length === 0 ? 1 : ...`. `toggle` reuses the map-and-spread update, and `remove` is a `filter`.',
        question: 'What should an unknown action type return?', options: ['The todos without changes', 'An empty array'], answer: 0 },
      { text: 'An unknown action must not destroy state. This course\'s reducer returns a shallow copy for unknown types.',
        question: 'Why is a reducer easy to test?', options: ['The same state and action always give the same next state', 'It talks to the server'], answer: 0 },
      { text: "Final version:\n\n```js\nfunction todosReducer(todos, action) {\n  switch (action.type) {\n    case 'add': {\n      const id = todos.length === 0 ? 1 : Math.max(...todos.map((t) => t.id)) + 1;\n      return [...todos, { id, text: action.text, done: false }];\n    }\n    case 'toggle':\n      return todos.map((t) => (t.id === action.id ? { ...t, done: !t.done } : t));\n    case 'remove':\n      return todos.filter((t) => t.id !== action.id);\n    default:\n      return [...todos];\n  }\n}\n```" },
    ],
    hints: ['Each case returns a new array built from the current one.'],
    explanation: 'A reducer gathers every update into one pure `(state, action) => nextState` function. Each case reuses an immutable recipe, the empty list needs its own id rule, and unknown actions leave the data intact.',
    skills: ['reducers', IMM],
  }),
  stepsEx({
    slug: 'worked-signup-form', title: 'The signup form brain',
    prompt: 'Goal: a signup form with `email`, `password`, and `confirm`. Errors should appear only after a field is visited, and Submit must be blocked while the form is invalid or already submitting.',
    steps: [
      { text: 'State holds `form` (the three strings), `touched` (which fields were visited), and `status`. Typing calls `updateField(form, name, value)`, which returns `{ ...form, [name]: value }`.',
        question: 'Where should the error messages come from?', options: ['`validate(form)`, computed on every render', 'An `errors` object in state, updated in onChange'], answer: 0 },
      { text: 'Derived errors can never be stale. For a blank form, `validate` returns an error for every field.',
        question: 'Should a brand-new blank form show those errors?', options: ['Only for fields in `touched`', 'Yes, all of them'], answer: 0 },
      { text: 'Blurring a field marks it touched. Pressing Submit marks **every** field touched, so all remaining errors become visible at once.',
        question: "What is `canSubmit` when `validate` returns `{}` and status is `'submitting'`?", options: ['false', 'true'], answer: 0 },
      { text: "Final logic:\n\n```js\nconst errors = validate(form);\nconst shown = visibleErrors(errors, touched);\nconst canSubmit = Object.keys(errors).length === 0 && status !== 'submitting';\n```\n\nThree derived values from three pieces of state. Blocking while submitting prevents double submissions." },
    ],
    hints: ['Separate what the user typed from what you compute from it.'],
    explanation: 'The form values are the source of truth, errors are derived from them, and `touched` controls only visibility. The submit gate combines validity with the request status so a slow network cannot cause duplicate submits.',
    skills: ['forms'],
  }),
  stepsEx({
    slug: 'worked-client-cache', title: 'A small client cache',
    prompt: 'Goal: cache API responses on the client so switching tabs does not refetch everything, while data still stays current.',
    steps: [
      { text: "Each request gets a key from its resource and params, with params sorted: `queryKey('products', { page: 2, q: 'lamp' })` is `'products?page=2&q=lamp'`.",
        question: "What does `queryKey('products', { q: 'lamp', page: 2 })` give?", options: ['The same string', 'A different string'], answer: 0 },
      { text: 'Sorting makes the key independent of param order, so the same request always finds the same entry. Entries are `{ data, fetchedAt }`, and `staleMs` is 30000. An entry was fetched at time 1000.',
        question: 'At time 20000, what does `cacheLookup` report?', options: ['fresh', 'stale', 'miss'], answer: 0 },
      { text: 'The age is 19000 ms, under the limit, so the data is used as-is. At time 40000 the age is 39000: the entry is **stale**, so the UI shows it and refetches in the background.',
        question: 'The user creates a new product. What should happen to cached product lists?', options: ["Invalidate every key that starts with 'products'", 'Keep them until they go stale'], answer: 0 },
      { text: 'Summary: keys identify requests, freshness decides between using the data and revalidating it, and writes invalidate the keys they made wrong. Each saved request is small, but multiplied by every user it is real server capacity.' },
    ],
    hints: ['A cache needs three decisions: how to name an entry, when it is too old, and when a write makes it wrong.'],
    explanation: 'Sorted query keys make identical requests share an entry. Comparing the age with `staleMs` decides fresh or stale, and stale data is shown while it revalidates. Invalidating by prefix after a write keeps lists from showing outdated results.',
    skills: ['caching'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
