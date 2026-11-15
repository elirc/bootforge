import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested } from './_kit.mjs';

const C = 'client-state/state-kinds';

// ---------------------------------------------------------------- Lesson 1

const taxonomy = lesson('state-taxonomy', 'Local, Shared, URL and Server State', `
## Not all state is the same kind of thing

"State" is any value that can change while the app runs. Treating all of it the same way is the root of many front-end bugs. A useful first question for every piece of state is **who owns the truth?**

| kind | owner | examples | where it lives |
|---|---|---|---|
| **local** | one component | is this menu open, a text input draft | a variable next to the component |
| **shared client** | the app, used by several components | the cart, the signed-in user's preferences | a store or a common parent |
| **URL** | the address bar | search text, current page, sort order | the query string |
| **server** | a database you do not control | the product list, a user's orders | a server cache (a copy with an age) |

Server state is the odd one out. Your app only ever holds a **copy** of it, and that copy can go stale the moment someone else changes the database. So it needs different tools: caching, refetching, and invalidation (module 4). Client state is fully yours, and needs only careful updates.

URL state is worth its own row. If a user should be able to bookmark it, share it, or reach it with the Back button, it belongs in the URL, not in memory.

### Worked example: a product search page

\`\`\`js
const pageState = {
  q: 'red shoes',      // URL: shareable and bookmarkable
  page: 2,             // URL
  products: [/* ... */], // server: a cached copy from GET /products
  filtersOpen: false,  // local: only the sidebar cares
  cartCount: 3,        // shared client: header and checkout both read it
};
\`\`\`

1. \`q\` and \`page\` go in the query string, so reloading keeps the results.
2. \`products\` comes from the server, so it is cached and refetched, never edited as if it were yours.
3. \`filtersOpen\` stays local. Putting it in a global store makes every component that reads the store care about it.
4. \`cartCount\` is **derived** from the shared cart, not stored separately.

**Colocation rule:** keep state as close as possible to the components that use it. When two components need the same state, move it to their closest common parent, and no higher.

### Common mistakes

- Copying server data into local state and editing it there. The copy stops updating when the server data changes.
- Two components each creating their own copy of what should be one shared value.
- Keeping shareable view settings (filters, page) only in memory, so a reload or shared link loses them.
- Lifting everything into one global store "just in case".
`, [
  quiz({
    slug: 'quiz-server-state',
    prompt: 'Which of these is **server state**?',
    options: ['The list of orders shown on the account page', 'Whether the account menu is expanded', 'The text typed into a search box before submitting', 'The current sort order in the URL'],
    answer: 0,
    hints: ['Which value would change if someone else edited the database?'],
    explanation: 'The orders live in a database the app does not own. The page holds a cached copy that can go stale. The others are owned by the browser tab: local UI state, a draft, and URL state.',
  }),
  outputEx({
    slug: 'output-search-params',
    prompt: 'URL state is read and written with `URLSearchParams`. Predict the output.',
    code: code`
      const params = new URLSearchParams('?q=red+shoes&page=2&page=3');
      console.log(params.get('q'));
      console.log(params.get('page'), typeof params.get('page'));
      console.log(params.getAll('page').length, params.get('sort'));
      params.set('sort', 'price');
      params.delete('page');
      console.log(params.toString());`,
    hints: ['`+` in a query string means a space.', '`get` returns the first value, always as a string, or `null` when missing.'],
    explanation: 'The `+` decodes to a space. `get` returns the first value as a string, so the page is `"2"`, not the number 2. A missing key gives `null`. After `set` and `delete`, `toString` re-encodes the space as `+`.',
  }),
  stepsEx({
    slug: 'worked-classify',
    title: 'Classifying the state of a dashboard',
    prompt: 'A team dashboard shows a project list from the API, a "compact view" toggle, a selected tab that users share in links, and an unread-notification badge in the header and sidebar. Classify each piece.',
    steps: [
      { text: 'Start with the project list. It comes from `GET /projects`, and teammates can change it at any time.',
        question: 'What kind of state is the project list?', options: ['Local', 'Shared client', 'Server'], answer: 2 },
      { text: 'It is **server state**: the app holds a copy with an age. Next, the selected tab. Users paste links like `/dashboard?tab=activity` into chat.',
        question: 'Where should the selected tab live?', options: ['In the URL', 'In a component variable', 'In the server cache'], answer: 0 },
      { text: 'Because the tab must survive a shared link and the Back button, it is **URL state**. Now the compact-view toggle, which only changes how the list component draws rows.',
        question: 'What kind is the compact-view toggle?', options: ['Server', 'Local', 'URL'], answer: 1 },
      { text: 'Only the list cares, so it is **local**. The unread badge appears in both the header and the sidebar, and it counts notifications fetched from the API.',
        question: 'How should the badge count be held?', options: ['Stored separately in the header and the sidebar, then kept in sync', 'Derived from the cached notifications in one place', 'Kept in the URL'], answer: 1 },
      { text: 'The count is **derived** from server data that both components read from the same cache. Storing it twice creates two sources of truth that will disagree.\n\nFinal classification: projects = server, tab = URL, compact view = local, badge = derived from shared server data.' },
    ],
    hints: ['Ask who owns the truth, and who needs to read it.'],
    explanation: 'Classifying first tells you which tool to use: a server cache for remote data, the query string for shareable view state, a plain variable for local UI, and a derivation for anything computable from other state.',
  }),
  drill({
    slug: 'classify-state', title: 'Classify a piece of state', difficulty: 1,
    prompt: [
      'Export `classifyState(info)`. `info` has `source` (`"server"` or `"client"`), `shareable` (boolean: should it survive a shared link?), and `readers` (how many components read it).',
      'Return `"server"` if the source is the server, otherwise `"url"` if it is shareable, otherwise `"shared"` if more than one component reads it, otherwise `"local"`.',
    ].join('\n\n'),
    fn: 'classifyState', params: 'info',
    sol: code`
      export function classifyState(info) {
        if (info.source === 'server') return 'server';
        if (info.shareable) return 'url';
        if (info.readers > 1) return 'shared';
        return 'local';
      }`,
    cases: [
      [[{ source: 'server', shareable: true, readers: 4 }], 'server'],
      [[{ source: 'client', shareable: true, readers: 1 }], 'url'],
      [[{ source: 'client', shareable: false, readers: 3 }], 'shared'],
      [[{ source: 'client', shareable: false, readers: 1 }], 'local'],
      [[{ source: 'client', shareable: false, readers: 0 }], 'local'],
    ],
    hints: ['Check the rules in the order given; the first match wins.'],
    why: 'The order encodes priority. Server data needs a cache no matter how many components read it, and shareable view state belongs in the URL even if one component reads it. Only then does the reader count decide between a store and a local variable.',
    skills: ['state-management'],
  }),
  tested({
    slug: 'create-cell', title: 'A local state cell',
    prompt: [
      'Export `createCell(initial)`: the smallest possible local state holder. It returns `{ get, set, subscribe }`.',
      '- `get()` returns the current value.',
      '- `set(next)` accepts a value **or** an updater function `(prev) => next`. If the new value is the same as the old one (`Object.is`), do nothing and return `false`. Otherwise store it, call every listener with the new value, and return `true`.',
      '- `subscribe(fn)` registers a listener and returns an unsubscribe function.',
    ].join('\n'),
    fn: 'createCell', params: 'initial',
    sol: code`
      export function createCell(initial) {
        let value = initial;
        const listeners = new Set();
        return {
          get: () => value,
          set(next) {
            const v = typeof next === 'function' ? next(value) : next;
            if (Object.is(v, value)) return false;
            value = v;
            for (const fn of [...listeners]) fn(value);
            return true;
          },
          subscribe(fn) {
            listeners.add(fn);
            return () => listeners.delete(fn);
          },
        };
      }`,
    tests: [
      ['get and set a value', `const c = mod.createCell(1); assert.equal(c.get(), 1); assert.equal(c.set(5), true); assert.equal(c.get(), 5);`],
      ['updater functions receive the previous value', `const c = mod.createCell(1); c.set((n) => n + 1); c.set((n) => n * 10); assert.equal(c.get(), 20);`],
      ['same value is a no-op', `const c = mod.createCell('a'); const seen = []; c.subscribe((v) => seen.push(v)); assert.equal(c.set('a'), false); assert.deepEqual(seen, []); assert.equal(c.set(NaN), true); assert.equal(c.set(NaN), false);`],
      ['listeners get the new value and can unsubscribe', `const c = mod.createCell(0); const seen = []; const off = c.subscribe((v) => seen.push(v)); c.set(1); off(); c.set(2); assert.deepEqual(seen, [1]);`],
    ],
    hints: ['Check `typeof next === "function"` to support updaters.', 'Compare with `Object.is` before notifying.'],
    why: 'This is the shape every state tool shares: read, write, and notify. Skipping no-op writes matters because every notification can cause work downstream (re-rendering, recomputing). Updater functions avoid reading a stale value when several updates happen in a row.',
    skills: ['state-management', 'closures'],
  }),
  tested({
    slug: 'owner-of', title: 'Find where shared state should live',
    prompt: [
      'Export `ownerOf(parents, users)`. `parents` maps each component name to its parent (the root maps to `null`). `users` is a non-empty array of components that read the same state.',
      'Return the **closest common ancestor** of all users, counting a component as its own ancestor. With one user, return that user.',
    ].join('\n\n'),
    fn: 'ownerOf', params: 'parents, users',
    sol: code`
      export function ownerOf(parents, users) {
        const chain = (n) => { const out = []; for (let c = n; c != null; c = parents[c]) out.push(c); return out; };
        const chains = users.map(chain);
        for (const candidate of chains[0]) {
          if (chains.every((ch) => ch.includes(candidate))) return candidate;
        }
        return null;
      }`,
    tests: [
      ['siblings share their parent', `const p = { App: null, Main: 'App', List: 'Main', Filter: 'Main' }; assert.equal(mod.ownerOf(p, ['List', 'Filter']), 'Main');`],
      ['one user owns its own state', `const p = { App: null, Main: 'App', List: 'Main' }; assert.equal(mod.ownerOf(p, ['List']), 'List');`],
      ['distant cousins meet at the root', `const p = { App: null, Header: 'App', Cart: 'Header', Main: 'App', Item: 'Main' }; assert.equal(mod.ownerOf(p, ['Cart', 'Item']), 'App');`],
      ['an ancestor and its descendant', `const p = { App: null, Main: 'App', List: 'Main', Item: 'List' }; assert.equal(mod.ownerOf(p, ['Item', 'Main']), 'Main');`],
      ['three users', `const p = { App: null, A: 'App', B: 'A', C: 'A', D: 'B' }; assert.equal(mod.ownerOf(p, ['D', 'C', 'B']), 'A');`],
    ],
    hints: ['Build each user\'s chain of ancestors, starting with itself.', 'Walk the first chain from closest to farthest and return the first entry present in every chain.'],
    why: 'Lifting state to the closest common ancestor gives every reader one source of truth while keeping it as low as possible. Lifting higher than needed makes unrelated components re-render and couples parts of the app that do not share anything.',
    skills: ['state-management'],
    reviewOf: `${C}/state-taxonomy/place-state`,
  }),
  drill({
    slug: 'read-url-state', title: 'Read typed state from the URL',
    prompt: [
      'Export `readUrlState(search, defaults)`. `search` is a query string like `"?page=2&q=hat"`. For every key in `defaults`, read the parameter and convert it to the default\'s type:',
      '- number defaults: use `Number(raw)` if it is finite, otherwise the default;',
      '- boolean defaults: `"true"` → `true`, `"false"` → `false`, anything else → the default;',
      '- string defaults: the raw string.',
      'Missing parameters use the default. Ignore keys not in `defaults`.',
    ].join('\n'),
    fn: 'readUrlState', params: 'search, defaults',
    sol: code`
      export function readUrlState(search, defaults) {
        const params = new URLSearchParams(search);
        const out = {};
        for (const [key, def] of Object.entries(defaults)) {
          const raw = params.get(key);
          if (raw === null) out[key] = def;
          else if (typeof def === 'number') out[key] = Number.isFinite(Number(raw)) && raw.trim() !== '' ? Number(raw) : def;
          else if (typeof def === 'boolean') out[key] = raw === 'true' ? true : raw === 'false' ? false : def;
          else out[key] = raw;
        }
        return out;
      }`,
    cases: [
      [['?page=2&q=hat', { page: 1, q: '', inStock: false }], { page: 2, q: 'hat', inStock: false }],
      [['', { page: 1, sort: 'new' }], { page: 1, sort: 'new' }],
      [['?page=abc&inStock=true', { page: 1, inStock: false }], { page: 1, inStock: true }],
      [['?inStock=yes&extra=1', { inStock: false }], { inStock: false }],
      [['?q=red+shoes&page=3', { q: '', page: 1 }], { q: 'red shoes', page: 3 }],
      [['?page=', { page: 1 }], { page: 1 }],
    ],
    hints: ['`new URLSearchParams(search)` accepts the leading `?`.', '`Number("")` is 0, which is finite, so treat an empty value as missing.'],
    why: 'Everything in a URL is a string, and anyone can type anything into it. Driving the conversion from a defaults object gives every value a type and a safe fallback, so `?page=abc` shows page 1 instead of breaking the page.',
    skills: ['crud-validation'],
  }),
  drill({
    slug: 'write-url-state', title: 'Write state back to the URL',
    prompt: 'Export `writeUrlState(state, defaults)`. Return a query string with only the keys whose value differs from the default, in alphabetical key order, encoded by `URLSearchParams`. Return `""` when nothing differs, otherwise the string with a leading `"?"`.',
    fn: 'writeUrlState', params: 'state, defaults',
    sol: code`
      export function writeUrlState(state, defaults) {
        const params = new URLSearchParams();
        for (const key of Object.keys(state).sort()) {
          if (state[key] !== defaults[key]) params.set(key, String(state[key]));
        }
        const s = params.toString();
        return s ? '?' + s : '';
      }`,
    cases: [
      [[{ page: 2, q: 'hat', sort: 'new' }, { page: 1, q: '', sort: 'new' }], '?page=2&q=hat'],
      [[{ page: 1, q: '' }, { page: 1, q: '' }], ''],
      [[{ q: 'red shoes', inStock: true }, { q: '', inStock: false }], '?inStock=true&q=red+shoes'],
      [[{ sort: 'price', page: 1 }, { page: 1, sort: 'new' }], '?sort=price'],
    ],
    hints: ['Sort the keys so the same state always gives the same URL.', 'Let `URLSearchParams` do the encoding.'],
    why: 'Leaving defaults out keeps URLs short and makes `/products` and `/products?page=1` mean the same thing. A stable key order means equal state produces an equal URL, which matters when URLs are compared, cached, or used as keys.',
  }),
  drill({
    slug: 'merge-server-update', title: 'Keep a draft in sync with the server',
    prompt: [
      'An edit form keeps a local `draft` of a server value, plus the `baseline`: the server value the draft started from. Export `mergeServerUpdate(form, serverValue)` for when fresh server data arrives.',
      '- If the user has not edited (`draft === baseline`), take the new server value as both draft and baseline.',
      '- If the user has edited, keep their draft and only move the baseline.',
      'Return `{ draft, baseline, dirty }`, where `dirty` is `draft !== baseline` after the update.',
    ].join('\n'),
    fn: 'mergeServerUpdate', params: 'form, serverValue',
    sol: code`
      export function mergeServerUpdate(form, serverValue) {
        const edited = form.draft !== form.baseline;
        const draft = edited ? form.draft : serverValue;
        return { draft, baseline: serverValue, dirty: draft !== serverValue };
      }`,
    cases: [
      [[{ draft: 'Ada', baseline: 'Ada' }, 'Ada L.'], { draft: 'Ada L.', baseline: 'Ada L.', dirty: false }],
      [[{ draft: 'Ada Lovelace', baseline: 'Ada' }, 'Ada L.'], { draft: 'Ada Lovelace', baseline: 'Ada L.', dirty: true }],
      [[{ draft: 'Grace', baseline: 'Ada' }, 'Grace'], { draft: 'Grace', baseline: 'Grace', dirty: false }],
      [[{ draft: '', baseline: '' }, 'New'], { draft: 'New', baseline: 'New', dirty: false }],
    ],
    hints: ['Decide "edited or not" from the old form before changing anything.', "The form is edited when `draft` differs from `baseline`. An unedited form takes the server value as both draft and baseline; an edited one keeps its draft and moves only the baseline. Compute `dirty` from the result."],
    why: 'Copying server data into local state once is a classic bug: the copy freezes. Tracking the baseline lets untouched fields follow the server while protecting the user\'s unsaved edits. The `dirty` flag drives a "you have unsaved changes" warning.',
    skills: ['state-management', 'consistency'],
  }),
  parsonsEx({
    slug: 'parsons-url-write', title: 'Only non-default values in the URL',
    prompt: 'Arrange the lines into `toSearch(state, defaults)`, which returns `"?page=2"` style strings containing only values that differ from their defaults, or `""`.',
    lines: [
      'function toSearch(state, defaults) {',
      '  const params = new URLSearchParams();',
      '  for (const key of Object.keys(state).sort()) {',
      '    if (state[key] !== defaults[key]) params.set(key, state[key]);',
      '  }',
      '  const s = params.toString();',
      "  return s ? '?' + s : '';",
      '}',
    ],
    distractors: ["  return '?' + params.toString();"],
    hints: ['What should the function return when every value is a default?'],
    explanation: 'The params object is built first, filled inside the loop, and serialized after the loop. The distractor would return a lone `"?"` for default state, so default and non-default URLs would not compare cleanly.',
  }),
  spotEx({
    slug: 'spot-two-carts', title: 'The header that never sees the cart',
    prompt: 'The product page adds a book to the cart, but the header still shows 0 items. Click the line that causes it.',
    code: code`
      function createCart() {
        let items = [];
        return {
          add(item) { items = [...items, item]; },
          count() { return items.length; },
        };
      }
      const cart = createCart();
      const header = { cart };
      const productPage = { cart: createCart() };
      productPage.cart.add('book');
      console.log(header.cart.count()); // 0`,
    bugLines: [10],
    hints: ['How many carts exist?'],
    explanation: 'Line 10 creates a second, independent cart, so the page writes to a different source of truth than the header reads. Shared state needs exactly one owner that both components receive: `const productPage = { cart };`.',
    skills: ['debugging', 'state-management'],
  }),
  matchEx({
    slug: 'match-state-kinds', title: 'Where does it live?',
    pairs: [
      ['Whether a dropdown is open', 'A local variable in that component'],
      ['Search text users paste into chat links', 'The query string'],
      ['The list of invoices from the API', 'A server cache with refetching'],
      ['The signed-in user shown in header and settings', 'A shared store or common parent'],
      ['The number of items in the cart', 'Derived from the cart items'],
    ],
    hints: ['Ask who owns each value and who reads it.'],
    explanation: 'Local UI state stays local, shareable view state goes in the URL, remote data goes in a cache, data many components read goes in one shared place, and computable values are derived instead of stored.',
  }),
  tested({
    slug: 'place-state', title: 'Challenge: a state placement plan', difficulty: 3,
    prompt: [
      'Export `placeState(parents, pieces)`. `parents` maps component names to parents (the root maps to `null`). Each piece is `{ name, kind, usedBy }`, where `kind` is `"client"`, `"server"`, or `"url"` and `usedBy` is an array of component names.',
      'Return an object mapping each piece name to where it should live:',
      '- `"server"` pieces → `"query-cache"`;',
      '- `"url"` pieces → `"url"`;',
      '- `"client"` pieces → the closest common ancestor of `usedBy` (a single user owns its own state), or `null` if `usedBy` is empty.',
      'Throw an `Error` if a component in `usedBy` is not in `parents`.',
    ].join('\n'),
    fn: 'placeState', params: 'parents, pieces',
    sol: code`
      export function placeState(parents, pieces) {
        const chain = (n) => {
          if (!(n in parents)) throw new Error('unknown component: ' + n);
          const out = [];
          for (let c = n; c != null; c = parents[c]) out.push(c);
          return out;
        };
        const lca = (users) => {
          if (users.length === 0) return null;
          const chains = users.map(chain);
          return chains[0].find((c) => chains.every((ch) => ch.includes(c))) ?? null;
        };
        const plan = {};
        for (const p of pieces) {
          if (p.kind === 'server') plan[p.name] = 'query-cache';
          else if (p.kind === 'url') plan[p.name] = 'url';
          else plan[p.name] = lca(p.usedBy);
        }
        return plan;
      }`,
    tests: [
      ['places each kind', `const parents = { App: null, Header: 'App', Cart: 'Header', Main: 'App', List: 'Main', Filter: 'Main', Row: 'List' };
const plan = mod.placeState(parents, [
  { name: 'products', kind: 'server', usedBy: ['List', 'Cart'] },
  { name: 'page', kind: 'url', usedBy: ['List'] },
  { name: 'filters', kind: 'client', usedBy: ['Filter', 'Row'] },
  { name: 'cartOpen', kind: 'client', usedBy: ['Cart'] },
  { name: 'theme', kind: 'client', usedBy: ['Cart', 'Row'] },
]);
assert.deepStrictEqual(plan, { products: 'query-cache', page: 'url', filters: 'Main', cartOpen: 'Cart', theme: 'App' });`],
      ['empty usedBy gives null', `assert.deepStrictEqual(mod.placeState({ App: null }, [{ name: 'x', kind: 'client', usedBy: [] }]), { x: null });`],
      ['unknown components throw', `assert.throws(() => mod.placeState({ App: null }, [{ name: 'x', kind: 'client', usedBy: ['Ghost'] }]), Error);`],
      ['ancestor plus descendant', `const parents = { App: null, Main: 'App', List: 'Main', Row: 'List' }; assert.deepStrictEqual(mod.placeState(parents, [{ name: 's', kind: 'client', usedBy: ['Row', 'List'] }]), { s: 'List' });`],
    ],
    hints: ['Handle `server` and `url` first; only `client` pieces need the tree.', 'Reuse the ancestor-chain idea: the first entry of the first chain that appears in every chain.', 'Validate each name while building its chain.'],
    why: 'A placement plan forces the key decision for every piece of state before any code is written. Remote data goes to a cache because it ages, shareable view state goes to the URL, and client state is lifted only as far as its readers require. Failing loudly on unknown names catches typos in the plan.',
    skills: ['state-management'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const normalized = lesson('normalized-state', 'Normalizing Entity State', `
## One copy of every entity

APIs often return **nested** data: a list of posts, each with an embedded author object. If you keep that shape in client state, the same author is stored many times. Rename the author in one post and the other posts still show the old name.

**Normalized** state stores each entity once, in a table keyed by id, and replaces embedded objects with their ids:

\`\`\`js
const state = {
  users: { byId: { u1: { id: 'u1', name: 'Ada' } }, allIds: ['u1'] },
  posts: {
    byId: {
      p1: { id: 'p1', title: 'Hello', authorId: 'u1' },
      p2: { id: 'p2', title: 'Again', authorId: 'u1' },
    },
    allIds: ['p1', 'p2'],
  },
};
\`\`\`

- \`byId\` gives instant lookup by id.
- \`allIds\` keeps the order, because object key order is not something to rely on for display.
- Renaming Ada touches **one** object, and every post that points at \`u1\` sees the new name.

### Worked example: updating one entity immutably

\`\`\`js
function updateEntity(table, id, changes) {
  return {
    ...table,
    byId: { ...table.byId, [id]: { ...table.byId[id], ...changes } },
  };
}
\`\`\`

1. The outer spread copies the table, so \`allIds\` is reused untouched.
2. \`byId\` is copied, so the old table's map is not mutated.
3. Only the changed entity gets a new object; every other entity keeps its identity. Code that compares references (\`===\`) can tell exactly what changed.

When a component needs the nested shape back, **denormalize** at read time with a selector: look the author up by \`authorId\`.

### Common mistakes

- Mutating \`table.byId[id].done = true\` and returning the same table. Anything comparing references sees no change.
- Forgetting to update \`allIds\` when adding or removing an entity.
- Storing both the nested copy and the normalized copy "for convenience", which brings back the duplication.
- Normalizing tiny, read-only data that is never updated. It adds ceremony for no benefit.
`, [
  quiz({
    slug: 'quiz-why-normalize',
    prompt: 'A feed stores posts with embedded author objects. The user renames themselves and only their newest post shows the new name. What does normalizing fix?',
    options: ['Each author is stored once, so one update reaches every post', 'Posts load faster from the server', 'Authors no longer need ids', 'The feed no longer needs to be sorted by date before every render'],
    answer: 0,
    hints: ['How many copies of the author exist in the nested shape?'],
    explanation: 'With nesting, every post holds its own copy of the author, and the update only reached one copy. A normalized `users` table holds the single copy; posts refer to it by `authorId`.',
  }),
  outputEx({
    slug: 'output-duplicate-copies',
    prompt: 'This shows why duplicated entities drift apart. Predict the output.',
    code: code`
      const fromApi = [
        { id: 'p1', author: { id: 'u1', name: 'Ada' } },
        { id: 'p2', author: { id: 'u1', name: 'Ada' } },
      ];
      const posts = structuredClone(fromApi);
      posts[0].author.name = 'Ada L.';
      console.log(posts.map((p) => p.author.name).join(' | '));

      const users = { u1: { id: 'u1', name: 'Ada' } };
      const refs = [{ id: 'p1', authorId: 'u1' }, { id: 'p2', authorId: 'u1' }];
      users.u1 = { ...users.u1, name: 'Ada L.' };
      console.log(refs.map((p) => users[p.authorId].name).join(' | '));`,
    hints: ['Parsed JSON gives each post its own author object.'],
    explanation: 'Like JSON from a server, the cloned data holds two separate author objects, so editing one leaves the other stale. In the normalized version both posts look the author up by id, so one update is seen everywhere.',
  }),
  stepsEx({
    slug: 'worked-normalize',
    title: 'Normalizing posts with authors',
    prompt: 'Goal: turn `[{ id, title, author: { id, name } }, ...]` into `{ posts: { byId, allIds }, users: { byId, allIds } }`.',
    steps: [
      { text: 'Start with empty tables: `const posts = { byId: {}, allIds: [] }` and the same for `users`. Loop over the API posts.',
        question: 'What should the stored post keep in place of the `author` object?', options: ['Nothing', 'The author\'s `id` as `authorId`', 'A copy of the author object inside the post'], answer: 1 },
      { text: 'Store `{ id, title, authorId: author.id }`. Destructuring helps: `const { author, ...rest } = post`. Then push the post id onto `posts.allIds`.',
        question: 'Two posts share author `u1`. How many times should `u1` be added to `users.allIds`?', options: ['Once', 'Twice', 'Zero'], answer: 0 },
      { text: 'Only add the author when `!(author.id in users.byId)`. Otherwise `allIds` gets duplicates and later code renders the same user twice.',
        question: 'If two copies of `u1` disagree, which should win with this loop?', options: ['The first one seen', 'The last one seen in the list', 'Neither, throw'], answer: 0 },
      { text: 'With the "add if missing" check, the first copy wins. (A merge strategy is a choice; just make it deliberate.)\n\n```js\nfunction normalizePosts(list) {\n  const posts = { byId: {}, allIds: [] };\n  const users = { byId: {}, allIds: [] };\n  for (const { author, ...rest } of list) {\n    posts.byId[rest.id] = { ...rest, authorId: author.id };\n    posts.allIds.push(rest.id);\n    if (!(author.id in users.byId)) {\n      users.byId[author.id] = author;\n      users.allIds.push(author.id);\n    }\n  }\n  return { posts, users };\n}\n```' },
    ],
    hints: ['Each table needs both `byId` and `allIds`.'],
    explanation: 'Normalizing is a single pass: strip each embedded entity into its own table, keep a reference id behind, and guard against adding the same entity twice.',
  }),
  drill({
    slug: 'normalize', title: 'Build an entity table', difficulty: 1,
    prompt: 'Export `normalize(list)`: given an array of objects with an `id`, return `{ byId, allIds }`. `allIds` keeps the array order. If an id repeats, the later object replaces the earlier one but the id appears only once, at its first position.',
    fn: 'normalize', params: 'list',
    sol: code`
      export function normalize(list) {
        const byId = {};
        const allIds = [];
        for (const item of list) {
          if (!(item.id in byId)) allIds.push(item.id);
          byId[item.id] = item;
        }
        return { byId, allIds };
      }`,
    cases: [
      [[[{ id: 'a', n: 1 }, { id: 'b', n: 2 }]], { byId: { a: { id: 'a', n: 1 }, b: { id: 'b', n: 2 } }, allIds: ['a', 'b'] }],
      [[[]], { byId: {}, allIds: [] }],
      [[[{ id: 'a', n: 1 }, { id: 'b', n: 2 }, { id: 'a', n: 3 }]], { byId: { a: { id: 'a', n: 3 }, b: { id: 'b', n: 2 } }, allIds: ['a', 'b'] }],
    ],
    hints: ['Check whether the id is already in `byId` before pushing to `allIds`.'],
    why: 'The table gives constant-time lookup through `byId` and a display order through `allIds`. Guarding the push keeps `allIds` free of duplicates even when the input repeats an entity, which happens when pages of results overlap.',
    skills: ['state-management', 'data-transformation'],
  }),
  drill({
    slug: 'normalize-posts', title: 'Split posts and authors',
    prompt: 'Export `normalizePosts(list)`. Each post is `{ id, title, author: { id, name } }`. Return `{ posts: { byId, allIds }, users: { byId, allIds } }` where stored posts have `authorId` instead of `author`. Each user appears once (first copy wins), in order of first appearance.',
    fn: 'normalizePosts', params: 'list',
    sol: code`
      export function normalizePosts(list) {
        const posts = { byId: {}, allIds: [] };
        const users = { byId: {}, allIds: [] };
        for (const { author, ...rest } of list) {
          posts.byId[rest.id] = { ...rest, authorId: author.id };
          posts.allIds.push(rest.id);
          if (!(author.id in users.byId)) {
            users.byId[author.id] = author;
            users.allIds.push(author.id);
          }
        }
        return { posts, users };
      }`,
    cases: [
      [[[{ id: 'p1', title: 'Hi', author: { id: 'u1', name: 'Ada' } }, { id: 'p2', title: 'Yo', author: { id: 'u2', name: 'Lin' } }, { id: 'p3', title: 'Re', author: { id: 'u1', name: 'Ada' } }]],
        { posts: { byId: { p1: { id: 'p1', title: 'Hi', authorId: 'u1' }, p2: { id: 'p2', title: 'Yo', authorId: 'u2' }, p3: { id: 'p3', title: 'Re', authorId: 'u1' } }, allIds: ['p1', 'p2', 'p3'] },
          users: { byId: { u1: { id: 'u1', name: 'Ada' }, u2: { id: 'u2', name: 'Lin' } }, allIds: ['u1', 'u2'] } }],
      [[[]], { posts: { byId: {}, allIds: [] }, users: { byId: {}, allIds: [] } }],
      [[[{ id: 'p1', title: 'A', author: { id: 'u9', name: 'Old' } }, { id: 'p2', title: 'B', author: { id: 'u9', name: 'New' } }]],
        { posts: { byId: { p1: { id: 'p1', title: 'A', authorId: 'u9' }, p2: { id: 'p2', title: 'B', authorId: 'u9' } }, allIds: ['p1', 'p2'] },
          users: { byId: { u9: { id: 'u9', name: 'Old' } }, allIds: ['u9'] } }],
    ],
    hints: ['`const { author, ...rest } = post` separates the author from the other fields.', 'Add a user only if its id is not in `users.byId` yet.'],
    why: 'After this split every author exists once, so a rename is a single update. Posts keep only the foreign key, the same idea as a database column referencing another table.',
    skills: ['state-management', 'data-transformation'],
    reviewOf: `${C}/normalized-state/normalize-response`,
  }),
  drill({
    slug: 'denormalize-post', title: 'Join a post back together',
    prompt: 'Export `denormalizePost(state, postId)`. `state` has `posts` and `users` tables (`byId`/`allIds`). Return the post with `authorId` replaced by `author` (the user object, or `null` if that user is missing). Return `null` if the post does not exist.',
    fn: 'denormalizePost', params: 'state, postId',
    sol: code`
      export function denormalizePost(state, postId) {
        const post = state.posts.byId[postId];
        if (!post) return null;
        const { authorId, ...rest } = post;
        return { ...rest, author: state.users.byId[authorId] ?? null };
      }`,
    cases: [
      [[{ posts: { byId: { p1: { id: 'p1', title: 'Hi', authorId: 'u1' } }, allIds: ['p1'] }, users: { byId: { u1: { id: 'u1', name: 'Ada' } }, allIds: ['u1'] } }, 'p1'], { id: 'p1', title: 'Hi', author: { id: 'u1', name: 'Ada' } }],
      [[{ posts: { byId: {}, allIds: [] }, users: { byId: {}, allIds: [] } }, 'p1'], null],
      [[{ posts: { byId: { p2: { id: 'p2', title: 'X', authorId: 'gone' } }, allIds: ['p2'] }, users: { byId: {}, allIds: [] } }, 'p2'], { id: 'p2', title: 'X', author: null }],
    ],
    hints: ['Destructure `authorId` out, then add `author` looked up by it.', "Return `null` when `state.posts.byId[postId]` is missing. Otherwise `const { authorId, ...rest } = post;` and return `{ ...rest, author: state.users.byId[authorId] ?? null }`."],
    why: 'Normalized state is for storing; components often want the joined shape. Denormalizing in a read function keeps storage flat while giving the view what it needs, and handling a missing author keeps one deleted user from crashing a whole feed.',
    skills: ['state-management'],
  }),
  drill({
    slug: 'upsert-many', title: 'Upsert into a table without mutating',
    prompt: 'Export `upsertMany(table, items)`. Return a **new** table: existing entities are shallow-merged with the incoming fields, new ids are added and appended to `allIds` in input order. Do not mutate `table`.',
    fn: 'upsertMany', params: 'table, items',
    sol: code`
      export function upsertMany(table, items) {
        const byId = { ...table.byId };
        const allIds = [...table.allIds];
        for (const item of items) {
          if (item.id in byId) byId[item.id] = { ...byId[item.id], ...item };
          else { byId[item.id] = item; allIds.push(item.id); }
        }
        return { ...table, byId, allIds };
      }`,
    cases: [
      [[{ byId: { a: { id: 'a', n: 1, x: true } }, allIds: ['a'] }, [{ id: 'a', n: 2 }, { id: 'b', n: 5 }]], { byId: { a: { id: 'a', n: 2, x: true }, b: { id: 'b', n: 5 } }, allIds: ['a', 'b'] }],
      [[{ byId: {}, allIds: [] }, []], { byId: {}, allIds: [] }],
      [[{ byId: { a: { id: 'a' } }, allIds: ['a'] }, [{ id: 'c' }, { id: 'b' }, { id: 'c', done: true }]], { byId: { a: { id: 'a' }, c: { id: 'c', done: true }, b: { id: 'b' } }, allIds: ['a', 'c', 'b'] }],
    ],
    hints: ['Copy `byId` and `allIds` first, then only touch the copies.', "For each item: if the id exists, store `{ ...byId[id], ...item }`; otherwise store the item and push its id onto the copied `allIds`. Return `{ byId, allIds }` built from the copies."],
    why: 'Upserting is how fresh server data merges into an entity table: some ids are updates, some are new. Copying the containers and merging per entity keeps the old state intact, which is what lets reference checks and undo work.',
    skills: ['immutability', 'state-management'],
  }),
  drill({
    slug: 'remove-entity', title: 'Remove an entity everywhere',
    prompt: 'Export `removeEntity(table, id)`. Return a new table without that entity in `byId` or `allIds`. If the id is not present, return the original table object unchanged (same reference).',
    fn: 'removeEntity', params: 'table, id',
    starter: 'export function removeEntity(table, id) {\n  // your code here\n}\n',
    sol: code`
      export function removeEntity(table, id) {
        if (!(id in table.byId)) return table;
        const { [id]: _removed, ...byId } = table.byId;
        return { ...table, byId, allIds: table.allIds.filter((x) => x !== id) };
      }`,
    cases: [
      [[{ byId: { a: { id: 'a' }, b: { id: 'b' } }, allIds: ['a', 'b'] }, 'a'], { byId: { b: { id: 'b' } }, allIds: ['b'] }],
      [[{ byId: { a: { id: 'a' } }, allIds: ['a'] }, 'zzz'], { byId: { a: { id: 'a' } }, allIds: ['a'] }],
      [[{ byId: { a: { id: 'a' } }, allIds: ['a'] }, 'a'], { byId: {}, allIds: [] }],
    ],
    hints: ["Check `Object.hasOwn(table.byId, id)` first and return `table` itself when it is missing. Otherwise build a new `byId` without the id and `allIds.filter((x) => x !== id)`.", 'Rest destructuring with a computed key drops one property: `const { [id]: _, ...rest } = obj`.'],
    why: 'Removal must touch both halves of the table or the list will render an id with no entity behind it. Returning the same reference for a no-op lets subscribers skip work, because nothing actually changed.',
    skills: ['immutability', 'state-management'],
  }),
  parsonsEx({
    slug: 'parsons-update-entity', title: 'Update one entity immutably',
    prompt: 'Arrange the lines into `updateEntity(table, id, changes)`, which returns a new table where only entity `id` is changed.',
    lines: [
      'function updateEntity(table, id, changes) {',
      '  const current = table.byId[id];',
      '  if (!current) return table;',
      '  const next = { ...current, ...changes };',
      '  return { ...table, byId: { ...table.byId, [id]: next } };',
      '}',
    ],
    distractors: ['  Object.assign(current, changes);'],
    hints: ['Which line would change the existing entity object in place?'],
    explanation: 'The guard returns the original table when there is nothing to update. The new entity is built from a spread, and the table and `byId` are copied around it. `Object.assign(current, changes)` mutates the old entity, which hides the change from reference checks.',
    skills: ['immutability'],
  }),
  spotEx({
    slug: 'spot-mutating-toggle', title: 'The toggle nobody notices',
    prompt: 'After `toggleTodo(state, "t1")`, the stored todo really is `done: true`, but the list never re-renders. The view only re-renders when `next !== prev` for the state or a table. Click the line that causes it.',
    code: code`
      function toggleTodo(state, id) {
        const todo = state.todos.byId[id];
        if (!todo) return state;
        todo.done = !todo.done;
        return state;
      }`,
    bugLines: [4],
    hints: ['Is any new object created anywhere?'],
    explanation: 'Line 4 flips the flag on the existing object, so `state` keeps the same reference and the change is invisible to `!==` checks. Build new objects instead: `return { ...state, todos: { ...state.todos, byId: { ...state.todos.byId, [id]: { ...todo, done: !todo.done } } } };`. The final `return state` is only where the problem shows.',
    skills: ['debugging', 'immutability'],
  }),
  fillEx({
    slug: 'fill-add-entity', title: 'Add an entity to a table',
    prompt: 'Complete `addEntity` so it returns a new table with `item` added at the end, without mutating the old one.',
    template: 'function addEntity(table, item) {\n  return {\n    ...table,\n    byId: { ...table.___, [item.___]: item },\n    allIds: [...table.allIds, ___],\n  };\n}',
    blanks: [['byId'], ['id'], ['item.id']],
    hints: ['Both halves of the table change.'],
    explanation: 'The `byId` map is copied with the new entity under its id, and `allIds` is copied with the id appended. Forgetting the `allIds` half leaves the item stored but never displayed.',
    skills: ['immutability'],
  }),
  tested({
    slug: 'normalize-response', title: 'Challenge: normalize a nested response', difficulty: 3,
    prompt: [
      'Export `normalizeResponse(posts)`. Each post is `{ id, title, author, comments }`, where `author` is `{ id, name }` and each comment is `{ id, text, author }`.',
      'Return `{ result, entities }`:',
      '- `result`: the array of post ids, in order;',
      '- `entities.posts[id]`: `{ id, title, authorId, commentIds }`;',
      '- `entities.comments[id]`: `{ id, text, authorId, postId }`;',
      '- `entities.users[id]`: the user object, once per id (first copy wins). Users come from both post authors and comment authors.',
    ].join('\n'),
    fn: 'normalizeResponse', params: 'posts',
    sol: code`
      export function normalizeResponse(posts) {
        const entities = { posts: {}, comments: {}, users: {} };
        const addUser = (u) => { if (!(u.id in entities.users)) entities.users[u.id] = u; return u.id; };
        const result = [];
        for (const p of posts) {
          result.push(p.id);
          const commentIds = [];
          for (const c of p.comments) {
            entities.comments[c.id] = { id: c.id, text: c.text, authorId: addUser(c.author), postId: p.id };
            commentIds.push(c.id);
          }
          entities.posts[p.id] = { id: p.id, title: p.title, authorId: addUser(p.author), commentIds };
        }
        return { result, entities };
      }`,
    tests: [
      ['normalizes posts, comments and users', `const ada = { id: 'u1', name: 'Ada' }; const lin = { id: 'u2', name: 'Lin' };
const out = mod.normalizeResponse([
  { id: 'p1', title: 'Hi', author: ada, comments: [{ id: 'c1', text: 'Nice', author: lin }, { id: 'c2', text: 'Thanks', author: ada }] },
  { id: 'p2', title: 'Yo', author: lin, comments: [] },
]);
assert.deepStrictEqual(out.result, ['p1', 'p2']);
assert.deepStrictEqual(out.entities.posts, { p1: { id: 'p1', title: 'Hi', authorId: 'u1', commentIds: ['c1', 'c2'] }, p2: { id: 'p2', title: 'Yo', authorId: 'u2', commentIds: [] } });
assert.deepStrictEqual(out.entities.comments, { c1: { id: 'c1', text: 'Nice', authorId: 'u2', postId: 'p1' }, c2: { id: 'c2', text: 'Thanks', authorId: 'u1', postId: 'p1' } });
assert.deepStrictEqual(out.entities.users, { u1: ada, u2: lin });`],
      ['empty input', `assert.deepStrictEqual(mod.normalizeResponse([]), { result: [], entities: { posts: {}, comments: {}, users: {} } });`],
      ['first copy of a user wins', `const out = mod.normalizeResponse([{ id: 'p1', title: 'A', author: { id: 'u1', name: 'First' }, comments: [{ id: 'c1', text: 't', author: { id: 'u1', name: 'Second' } }] }]);
assert.equal(Object.keys(out.entities.users).length, 1);
assert.ok(['First', 'Second'].includes(out.entities.users.u1.name));
const out2 = mod.normalizeResponse([{ id: 'p1', title: 'A', author: { id: 'u1', name: 'First' }, comments: [] }, { id: 'p2', title: 'B', author: { id: 'u1', name: 'Later' }, comments: [] }]);
assert.equal(out2.entities.users.u1.name, 'First');`],
    ],
    hints: ['Write a small `addUser(user)` helper that stores the user if new and returns its id.', 'Collect `commentIds` while you store each comment.', 'The comment needs its `postId`, which is the outer loop\'s post.'],
    why: 'Real responses nest more than one level. Normalizing every entity type into its own table, with ids for every relationship in both directions (`commentIds` on the post, `postId` on the comment), lets any update happen in one place and any view be rebuilt by lookups.',
    skills: ['state-management', 'data-transformation'],
  }),
]);

export default module_('state-kinds', 'Kinds of State', [taxonomy, normalized]);
