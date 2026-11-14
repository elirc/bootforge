// Client state, ported from the archived Client State & Data Fetching course (36) in round 2 (agent c06):
// where state lives (local, shared, URL, server), normalized entity tables, a store with a pure reducer, and
// selectors. The server-cache, optimistic and paging lessons of 36 already live in this course's server-state module.
// Exercise ids are new (react-patterns/state-kinds/...); the lesson text was edited to fit this course.
import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested } from './_kit.mjs';

const C = 'react-patterns/state-kinds';

/** Test-side helper: a minimal store (getState/dispatch/subscribe) for selector exercises. */
const FAKE_STORE = `
const fakeStore = (initial) => {
  let state = initial; let listeners = [];
  return {
    getState: () => state,
    setState(next) { state = next; for (const l of [...listeners]) l(); },
    subscribe(l) { listeners.push(l); return () => { listeners = listeners.filter((x) => x !== l); }; },
    listenerCount: () => listeners.length,
  };
};
`;

// Test-side reference store and applyMiddleware.
const STORE_PRE = `
const makeStore = (reducer, initial) => {
  let state = initial; const ls = new Set();
  return { getState: () => state, dispatch(a) { state = reducer(state, a); for (const l of [...ls]) l(); return a; }, subscribe(l) { ls.add(l); return () => ls.delete(l); } };
};
const withMiddleware = (store, ...mws) => {
  let dispatch = () => { throw new Error('dispatching while constructing'); };
  const api = { getState: store.getState, dispatch: (a) => dispatch(a) };
  dispatch = mws.map((m) => m(api)).reduceRight((next, mw) => mw(next), store.dispatch);
  return { ...store, dispatch };
};
const counter = (s = 0, a) => (a.type === 'inc' ? s + (a.by ?? 1) : a.type === 'reset' ? 0 : s);
`;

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

Server state is the odd one out. Your app only ever holds a **copy** of it, and that copy can go stale the moment someone else changes the database. So it needs different tools: caching, refetching, and invalidation (the Server State module of this course). Client state is fully yours, and needs only careful updates.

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
        question: 'How should the badge count be held?', options: ['Stored separately in the header and the sidebar', 'Derived from the cached notifications in one place', 'Kept in the URL'], answer: 1 },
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
    hints: ['Decide "edited or not" from the old form before changing anything.'],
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
    options: ['Each author is stored once, so one update reaches every post', 'Posts load faster from the server', 'Authors no longer need ids', 'The feed no longer needs to be sorted'],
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
        question: 'What should the stored post keep in place of the `author` object?', options: ['Nothing', 'The author\'s `id` as `authorId`', 'A copy of the author'], answer: 1 },
      { text: 'Store `{ id, title, authorId: author.id }`. Destructuring helps: `const { author, ...rest } = post`. Then push the post id onto `posts.allIds`.',
        question: 'Two posts share author `u1`. How many times should `u1` be added to `users.allIds`?', options: ['Once', 'Twice', 'Zero'], answer: 0 },
      { text: 'Only add the author when `!(author.id in users.byId)`. Otherwise `allIds` gets duplicates and later code renders the same user twice.',
        question: 'If two copies of `u1` disagree, which should win with this loop?', options: ['The first one seen', 'The last one seen', 'Neither, throw'], answer: 0 },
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
    hints: ['Destructure `authorId` out, then add `author` looked up by it.'],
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
    hints: ['Copy `byId` and `allIds` first, then only touch the copies.'],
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
    hints: ['Rest destructuring with a computed key drops one property: `const { [id]: _, ...rest } = obj`.'],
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

// ---------------------------------------------------------------- Lesson 3

const miniStore = lesson('mini-store', 'Build a Mini Store', `
## A store is three functions and a variable

Shared client state needs one owner that any component can read and update. A **store** is that owner. Libraries such as Redux and Zustand differ in style, but the core is small enough to write yourself:

- \`getState()\` returns the current state.
- \`dispatch(action)\` computes the next state with a **reducer** \`(state, action) => nextState\` and then notifies subscribers.
- \`subscribe(listener)\` registers a callback and returns an **unsubscribe** function.

### Worked example

\`\`\`js
function createStore(reducer, initialState) {
  let state = initialState;
  const listeners = new Set();
  return {
    getState: () => state,
    dispatch(action) {
      state = reducer(state, action);
      for (const listener of [...listeners]) listener();
      return action;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
\`\`\`

1. \`state\` lives in a closure, so nothing outside can assign to it. The only way to change it is to dispatch.
2. The reducer must be **pure**: no mutation, no fetching, no randomness. Given the same state and action it returns the same result, which makes every change replayable and testable.
3. Listeners are copied (\`[...listeners]\`) before looping, so a listener that unsubscribes itself, or another listener, during notification does not disturb the loop.
4. Listeners get no arguments. They call \`getState()\` and pick out what they need (selectors, two lessons on, make that efficient).

Because every change is an action, you also get features almost for free: logging, undo/redo, and time-travel debugging all work by recording actions or states.

### Common mistakes

- Mutating state inside the reducer, then returning it. Subscribers that compare references see nothing.
- Forgetting to return an unsubscribe function, which leaks listeners from components that are gone.
- Putting side effects (API calls, \`localStorage\` writes) inside the reducer. They belong at the edges: in the event handler, an effect, or a middleware that wraps \`dispatch\`.
- Splitting one concept across several stores, recreating the "two sources of truth" problem.
`, [
  quiz({
    slug: 'quiz-subscribe-returns',
    prompt: 'In a typical store, what does `store.subscribe(listener)` return?',
    options: ['A function that removes the listener', 'The current state', 'The listener itself', 'A promise that resolves on the next change'],
    answer: 0,
    hints: ['Components that unmount must stop listening.'],
    explanation: 'Returning an unsubscribe function ties the cleanup to the registration. A component calls it when it goes away, so the store does not keep calling a listener for something that no longer exists.',
  }),
  flashcard({
    slug: 'card-reducer-pure',
    front: 'Why must a store\'s reducer be a pure function?',
    back: 'So the same state and action always give the same next state with no side effects. That makes changes predictable and replayable, and lets the store detect changes by comparing references.',
    explanation: 'Logging, undo, and time travel all rely on being able to recompute or replay states from actions. Side effects inside the reducer would run again on every replay.',
  }),
  stepsEx({
    slug: 'worked-create-store',
    title: 'Writing createStore',
    prompt: 'Goal: build `createStore(reducer, initialState)` with `getState`, `dispatch`, and `subscribe`.',
    steps: [
      { text: 'Keep `let state = initialState` and `const listeners = new Set()` inside the function. `getState` simply returns `state`.',
        question: 'What should `dispatch(action)` do first?', options: ['Call every listener', 'Compute `state = reducer(state, action)`', 'Return the action'], answer: 1 },
      { text: 'The new state must exist before anyone is told about it, so the reducer runs first. Then notify the listeners.',
        question: 'A listener unsubscribes itself while being notified. How do you keep the loop safe?', options: ['Loop over a copy: `[...listeners]`', 'Use a `for` loop with an index', 'Ignore unsubscribes during dispatch'], answer: 0 },
      { text: 'Looping over a snapshot means removals during notification cannot skip or repeat anyone. Finally, `subscribe` adds the listener.',
        question: 'What should `subscribe` return?', options: ['`true`', 'The listener count', '`() => listeners.delete(listener)`'], answer: 2 },
      { text: 'Final version:\n\n```js\nfunction createStore(reducer, initialState) {\n  let state = initialState;\n  const listeners = new Set();\n  return {\n    getState: () => state,\n    dispatch(action) {\n      state = reducer(state, action);\n      for (const l of [...listeners]) l();\n      return action;\n    },\n    subscribe(l) {\n      listeners.add(l);\n      return () => listeners.delete(l);\n    },\n  };\n}\n```' },
    ],
    hints: ['Think about the order: compute, then notify.'],
    explanation: 'The store owns one variable, changes it only through the reducer, and tells subscribers afterwards. Every state library you will meet is an elaboration of these dozen lines.',
  }),
  tested({
    slug: 'create-store', title: 'createStore', difficulty: 1,
    prompt: 'Export `createStore(reducer, initialState)` returning `{ getState, dispatch, subscribe }`. `dispatch(action)` replaces the state with `reducer(state, action)`, calls every listener (with no arguments), and returns the action. `subscribe(listener)` returns an unsubscribe function.',
    fn: 'createStore', params: 'reducer, initialState',
    sol: code`
      export function createStore(reducer, initialState) {
        let state = initialState;
        const listeners = new Set();
        return {
          getState: () => state,
          dispatch(action) {
            state = reducer(state, action);
            for (const l of [...listeners]) l();
            return action;
          },
          subscribe(l) {
            listeners.add(l);
            return () => listeners.delete(l);
          },
        };
      }`,
    tests: [
      ['dispatch runs the reducer', `const s = mod.createStore((n, a) => (a.type === 'inc' ? n + 1 : n), 0); s.dispatch({ type: 'inc' }); s.dispatch({ type: 'inc' }); s.dispatch({ type: 'noop' }); assert.equal(s.getState(), 2);`],
      ['dispatch returns the action', `const s = mod.createStore((n) => n, 0); const a = { type: 'x' }; assert.strictEqual(s.dispatch(a), a);`],
      ['listeners run after the state changes', `const s = mod.createStore((n, a) => n + a.by, 0); const seen = []; s.subscribe(() => seen.push(s.getState())); s.dispatch({ by: 2 }); s.dispatch({ by: 3 }); assert.deepEqual(seen, [2, 5]);`],
      ['unsubscribe stops notifications', `const s = mod.createStore((n) => n + 1, 0); let calls = 0; const off = s.subscribe(() => calls++); s.dispatch({}); off(); s.dispatch({}); assert.equal(calls, 1);`],
    ],
    hints: ['Keep `state` and a `Set` of listeners in the closure.', 'Run the reducer before notifying.'],
    why: 'The closure makes `dispatch` the only way to change state, which is the property that makes stores debuggable: every change has an action you can log. Notifying after the update means listeners always read the new state.',
    skills: ['state-management', 'closures'],
  }),
  tested({
    slug: 'safe-store', title: 'A store that survives tricky listeners',
    prompt: [
      'Export `createSafeStore(reducer, initialState)` with the same API as `createStore`, plus these guarantees:',
      '- Listeners are only called when the reducer returns a **different** state reference.',
      '- A listener added during a notification is not called until the next change; a listener removed during a notification is still called in that round (notify a snapshot).',
      '- Calling an unsubscribe function twice is harmless.',
      '- If a reducer calls `dispatch`, throw an `Error` with the message `"Reducers may not dispatch"`.',
    ].join('\n'),
    fn: 'createSafeStore', params: 'reducer, initialState',
    sol: code`
      export function createSafeStore(reducer, initialState) {
        let state = initialState;
        let reducing = false;
        const listeners = new Set();
        return {
          getState: () => state,
          dispatch(action) {
            if (reducing) throw new Error('Reducers may not dispatch');
            let next;
            try { reducing = true; next = reducer(state, action); } finally { reducing = false; }
            if (next !== state) {
              state = next;
              for (const l of [...listeners]) l();
            }
            return action;
          },
          subscribe(l) {
            listeners.add(l);
            return () => { listeners.delete(l); };
          },
        };
      }`,
    tests: [
      ['same reference means no notification', `const s = mod.createSafeStore((st, a) => (a.type === 'set' ? { v: a.v } : st), { v: 0 }); let calls = 0; s.subscribe(() => calls++); s.dispatch({ type: 'noop' }); s.dispatch({ type: 'set', v: 1 }); assert.equal(calls, 1); assert.deepEqual(s.getState(), { v: 1 });`],
      ['snapshot semantics during notification', `const s = mod.createSafeStore((n) => n + 1, 0); const log = []; let offB; const b = () => log.push('b');
s.subscribe(() => { log.push('a'); offB(); s.subscribe(() => log.push('late')); });
offB = s.subscribe(b);
s.dispatch({}); assert.deepEqual(log, ['a', 'b']);`],
      ['double unsubscribe is harmless', `const s = mod.createSafeStore((n) => n + 1, 0); let x = 0, y = 0; const off = s.subscribe(() => x++); s.subscribe(() => y++); off(); off(); s.dispatch({}); assert.equal(x, 0); assert.equal(y, 1);`],
      ['reducers may not dispatch', `let store; store = mod.createSafeStore((n, a) => { if (a.type === 'bad') store.dispatch({ type: 'x' }); return n; }, 0); assert.throws(() => store.dispatch({ type: 'bad' }), /Reducers may not dispatch/); store.dispatch({ type: 'ok' }); assert.equal(store.getState(), 0);`],
    ],
    hints: ['A `reducing` flag set around the reducer call catches nested dispatches.', 'Use `try/finally` so the flag resets even if the reducer throws.', 'Compare `next !== state` before notifying.'],
    why: 'Real apps hit these cases: a component unmounts while being notified, or a reducer is accidentally written to trigger another action. Snapshotting listeners gives predictable rounds, the reference check avoids pointless notifications, and the reentrancy guard turns a confusing loop into a clear error.',
    skills: ['state-management'],
  }),
  drill({
    slug: 'todos-reducer', title: 'A todos reducer',
    prompt: [
      'Export `todosReducer(state, action)`. `state` is an array of `{ id, text, done }`. Handle:',
      '- `{ type: "added", id, text }`: append a new todo with `done: false`;',
      '- `{ type: "toggled", id }`: flip `done` for that id;',
      '- `{ type: "removed", id }`: remove it;',
      '- `{ type: "clearedDone" }`: remove every done todo.',
      'Return `state` unchanged for any other action. Never mutate the input.',
    ].join('\n'),
    fn: 'todosReducer', params: 'state, action',
    sol: code`
      export function todosReducer(state, action) {
        switch (action.type) {
          case 'added': return [...state, { id: action.id, text: action.text, done: false }];
          case 'toggled': return state.map((t) => (t.id === action.id ? { ...t, done: !t.done } : t));
          case 'removed': return state.filter((t) => t.id !== action.id);
          case 'clearedDone': return state.filter((t) => !t.done);
          default: return state;
        }
      }`,
    cases: [
      [[[], { type: 'added', id: 1, text: 'Milk' }], [{ id: 1, text: 'Milk', done: false }]],
      [[[{ id: 1, text: 'Milk', done: false }, { id: 2, text: 'Eggs', done: false }], { type: 'toggled', id: 2 }], [{ id: 1, text: 'Milk', done: false }, { id: 2, text: 'Eggs', done: true }]],
      [[[{ id: 1, text: 'Milk', done: false }], { type: 'removed', id: 1 }], []],
      [[[{ id: 1, text: 'A', done: true }, { id: 2, text: 'B', done: false }, { id: 3, text: 'C', done: true }], { type: 'clearedDone' }], [{ id: 2, text: 'B', done: false }]],
      [[[{ id: 1, text: 'A', done: false }], { type: 'unknown' }], [{ id: 1, text: 'A', done: false }]],
    ],
    hints: ['`map`, `filter`, and spreads all return new arrays and objects.'],
    why: 'Each case builds a new array, and `toggled` builds a new object only for the changed todo. Unknown actions return the same state, which is important once several reducers share one store: most actions are not meant for most reducers.',
    skills: ['reducers', 'immutability'],
  }),
  tested({
    slug: 'combine-reducers', title: 'combineReducers',
    prompt: [
      'Export `combineReducers(reducers)`. `reducers` maps keys to slice reducers. Return a reducer `(state = {}, action) => next` that calls each slice reducer with `state[key]` and the action, and builds an object of the results.',
      'If **every** slice result is the same reference as before, return the original `state` object.',
    ].join('\n\n'),
    fn: 'combineReducers', params: 'reducers',
    sol: code`
      export function combineReducers(reducers) {
        return (state = {}, action) => {
          let changed = false;
          const next = {};
          for (const [key, reducer] of Object.entries(reducers)) {
            next[key] = reducer(state[key], action);
            if (next[key] !== state[key]) changed = true;
          }
          return changed ? next : state;
        };
      }`,
    tests: [
      ['initializes slices from their defaults', `const root = mod.combineReducers({ count: (s = 0) => s, user: (s = null) => s }); assert.deepStrictEqual(root(undefined, { type: '@init' }), { count: 0, user: null });`],
      ['each slice sees only its own state', `const root = mod.combineReducers({ count: (s = 0, a) => (a.type === 'inc' ? s + 1 : s), log: (s = [], a) => [...s, a.type] });
const s1 = root(undefined, { type: '@init' }); const s2 = root(s1, { type: 'inc' }); assert.deepStrictEqual(s2, { count: 1, log: ['@init', 'inc'] });`],
      ['unchanged slices keep the same root object', `const user = (s = { name: 'Ada' }) => s; const count = (s = 0, a) => (a.type === 'inc' ? s + 1 : s); const root = mod.combineReducers({ user, count });
const s1 = root(undefined, { type: '@init' }); const s2 = root(s1, { type: 'other' }); assert.strictEqual(s2, s1); const s3 = root(s1, { type: 'inc' }); assert.notStrictEqual(s3, s1); assert.strictEqual(s3.user, s1.user);`],
    ],
    hints: ['Track a `changed` flag while building the next object.', 'Default parameters inside slice reducers handle the first call when `state[key]` is undefined.'],
    why: 'Splitting the reducer by key lets each part of the app own its slice. Returning the original root when nothing changed keeps the whole state tree reference-stable, so subscribers comparing references can skip work after an action that no slice cared about.',
    skills: ['reducers', 'higher-order-functions'],
  }),
  tested({
    slug: 'bind-actions', title: 'Bind action creators',
    prompt: 'Export `bindActions(dispatch, creators)`. `creators` maps names to action creator functions. Return an object with the same names, where each function calls the creator with its arguments and dispatches the result, returning whatever `dispatch` returns.',
    fn: 'bindActions', params: 'dispatch, creators',
    sol: code`
      export function bindActions(dispatch, creators) {
        const bound = {};
        for (const [name, create] of Object.entries(creators)) {
          bound[name] = (...args) => dispatch(create(...args));
        }
        return bound;
      }`,
    tests: [
      ['dispatches created actions', `const seen = []; const dispatch = (a) => { seen.push(a); return a; };
const actions = mod.bindActions(dispatch, { add: (text) => ({ type: 'add', text }), move: (from, to) => ({ type: 'move', from, to }) });
actions.add('Milk'); actions.move(1, 3); assert.deepStrictEqual(seen, [{ type: 'add', text: 'Milk' }, { type: 'move', from: 1, to: 3 }]);`],
      ['returns what dispatch returns', `const actions = mod.bindActions(() => 'ok', { ping: () => ({ type: 'ping' }) }); assert.equal(actions.ping(), 'ok');`],
      ['keeps the same names', `const actions = mod.bindActions(() => {}, { a: () => ({}), b: () => ({}) }); assert.deepStrictEqual(Object.keys(actions).sort(), ['a', 'b']);`],
    ],
    hints: ['Loop over `Object.entries(creators)` and wrap each one.'],
    why: 'Components should say what happened (`actions.add("Milk")`), not how actions are shaped or delivered. Binding creators to `dispatch` once hides those details and makes components easy to test with a fake dispatch.',
    skills: ['higher-order-functions'],
  }),
  drill({
    slug: 'history-reducer', title: 'An undo/redo reducer',
    prompt: [
      'Export `historyReducer(state, action)`. `state` is `{ past, present, future }` (arrays of earlier/later values around the current one). Handle:',
      '- `{ type: "set", value }`: push `present` onto `past`, make `value` the present, clear `future`. If `value === present`, return `state` unchanged.',
      '- `{ type: "undo" }`: move the last `past` value into `present`, and put the old present at the **front** of `future`. Do nothing if `past` is empty.',
      '- `{ type: "redo" }`: the mirror image, using the first `future` value.',
    ].join('\n'),
    fn: 'historyReducer', params: 'state, action',
    sol: code`
      export function historyReducer(state, action) {
        const { past, present, future } = state;
        switch (action.type) {
          case 'set':
            if (action.value === present) return state;
            return { past: [...past, present], present: action.value, future: [] };
          case 'undo':
            if (past.length === 0) return state;
            return { past: past.slice(0, -1), present: past[past.length - 1], future: [present, ...future] };
          case 'redo':
            if (future.length === 0) return state;
            return { past: [...past, present], present: future[0], future: future.slice(1) };
          default:
            return state;
        }
      }`,
    cases: [
      [[{ past: [], present: 'a', future: [] }, { type: 'set', value: 'b' }], { past: ['a'], present: 'b', future: [] }],
      [[{ past: ['a', 'b'], present: 'c', future: [] }, { type: 'undo' }], { past: ['a'], present: 'b', future: ['c'] }],
      [[{ past: ['a'], present: 'b', future: ['c', 'd'] }, { type: 'redo' }], { past: ['a', 'b'], present: 'c', future: ['d'] }],
      [[{ past: [], present: 'a', future: ['b'] }, { type: 'undo' }], { past: [], present: 'a', future: ['b'] }],
      [[{ past: ['a'], present: 'b', future: ['c'] }, { type: 'set', value: 'z' }], { past: ['a', 'b'], present: 'z', future: [] }],
      [[{ past: ['a'], present: 'b', future: [] }, { type: 'set', value: 'b' }], { past: ['a'], present: 'b', future: [] }],
    ],
    hints: ['Undo takes from the end of `past`; redo takes from the start of `future`.', 'A new `set` makes the old future unreachable, so clear it.'],
    why: 'Undo is easy when every state is an immutable value: history is just a list of earlier values. Clearing `future` on a new change matches what users expect from every editor, and skipping a no-op `set` keeps pointless entries out of the history.',
    skills: ['reducers', 'immutability'],
    reviewOf: `${C}/mini-store/history-store`,
  }),
  parsonsEx({
    slug: 'parsons-dispatch', title: 'The body of dispatch',
    prompt: 'Arrange the lines into the store\'s `dispatch` method so listeners see the new state and the action is returned.',
    lines: [
      'dispatch(action) {',
      '  const next = reducer(state, action);',
      '  if (next === state) return action;',
      '  state = next;',
      '  for (const l of [...listeners]) l();',
      '  return action;',
      '},',
    ],
    distractors: ['  for (const l of listeners) l(state, action);'],
    hints: ['Listeners should run only after the state variable holds the new value.'],
    explanation: 'The reducer computes the next state, an unchanged result returns early, the store commits the new value, and only then are listeners called over a snapshot. The distractor loops the live set, which misbehaves when listeners unsubscribe during the loop.',
    skills: ['state-management'],
  }),
  spotEx({
    slug: 'spot-unsubscribe-filter', title: 'One unsubscribe silences everyone',
    prompt: 'Three components subscribe to the store. When one of them unmounts and calls its unsubscribe function, the other two stop receiving updates, and the one that left keeps getting them. Click the buggy line.',
    code: code`
      function createStore(reducer, state) {
        let listeners = [];
        return {
          getState: () => state,
          dispatch(action) {
            state = reducer(state, action);
            listeners.forEach((l) => l());
          },
          subscribe(listener) {
            listeners = [...listeners, listener];
            return () => {
              listeners = listeners.filter((l) => l === listener);
            };
          },
        };
      }`,
    bugLines: [12],
    hints: ['What does the filter keep?'],
    explanation: 'The filter keeps only the listener being removed and drops all the others, the exact opposite of what is wanted. It should be `listeners.filter((l) => l !== listener)`.',
    skills: ['debugging', 'state-management'],
  }),
  fillEx({
    slug: 'fill-subscribe', title: 'Subscribe and clean up',
    prompt: 'Complete the code so the header re-renders on store changes and stops listening when it is removed.',
    template: 'const ___ = store.subscribe(() => {\n  renderHeader(store.___());\n});\n\nfunction onHeaderRemoved() {\n  unsubscribe___;\n}',
    blanks: [['unsubscribe'], ['getState'], ['()']],
    hints: ['`subscribe` hands back the cleanup function.'],
    explanation: 'Listeners receive no arguments, so the header reads the current state with `getState()`. Keeping the returned function and calling it on removal prevents a leak where a removed header keeps rendering.',
    skills: ['state-management'],
  }),
  tested({
    slug: 'history-store', title: 'Challenge: a store with undo and redo', difficulty: 3,
    prompt: [
      'Export `createHistoryStore(reducer, initialState, limit)`. It wraps any reducer with history:',
      '- `getState()` returns the present state; `subscribe(fn)` returns an unsubscribe function.',
      '- `dispatch(action)` runs `reducer(present, action)`. If the result is the same reference, do nothing (no history entry, no notification). Otherwise push the old present onto the past, clear the future, and notify.',
      '- Keep at most `limit` past states; drop the oldest when over.',
      '- `undo()` and `redo()` move through history, notify, and return `true`; if there is nothing to move to they return `false` and do not notify.',
      '- `canUndo()` and `canRedo()` return booleans.',
    ].join('\n'),
    fn: 'createHistoryStore', params: 'reducer, initialState, limit',
    sol: code`
      export function createHistoryStore(reducer, initialState, limit) {
        let past = [];
        let present = initialState;
        let future = [];
        const listeners = new Set();
        const notify = () => { for (const l of [...listeners]) l(); };
        return {
          getState: () => present,
          subscribe(l) { listeners.add(l); return () => listeners.delete(l); },
          dispatch(action) {
            const next = reducer(present, action);
            if (next === present) return action;
            past = [...past, present].slice(-limit);
            present = next;
            future = [];
            notify();
            return action;
          },
          undo() {
            if (past.length === 0) return false;
            future = [present, ...future];
            present = past[past.length - 1];
            past = past.slice(0, -1);
            notify();
            return true;
          },
          redo() {
            if (future.length === 0) return false;
            past = [...past, present];
            present = future[0];
            future = future.slice(1);
            notify();
            return true;
          },
          canUndo: () => past.length > 0,
          canRedo: () => future.length > 0,
        };
      }`,
    tests: [
      ['undo and redo walk the history', `const r = (s, a) => (a.type === 'type' ? s + a.ch : s); const s = mod.createHistoryStore(r, '', 10);
s.dispatch({ type: 'type', ch: 'a' }); s.dispatch({ type: 'type', ch: 'b' }); assert.equal(s.getState(), 'ab');
assert.equal(s.undo(), true); assert.equal(s.getState(), 'a'); assert.equal(s.undo(), true); assert.equal(s.getState(), '');
assert.equal(s.undo(), false); assert.equal(s.redo(), true); assert.equal(s.getState(), 'a'); assert.equal(s.canRedo(), true);`],
      ['a new action clears the future', `const r = (s, a) => (a.type === 'set' ? a.v : s); const s = mod.createHistoryStore(r, 0, 10);
s.dispatch({ type: 'set', v: 1 }); s.dispatch({ type: 'set', v: 2 }); s.undo(); s.dispatch({ type: 'set', v: 9 }); assert.equal(s.canRedo(), false); assert.equal(s.redo(), false); assert.equal(s.getState(), 9); s.undo(); assert.equal(s.getState(), 1);`],
      ['no-op actions add no history and do not notify', `const r = (s, a) => (a.type === 'set' ? a.v : s); const s = mod.createHistoryStore(r, 0, 10); let calls = 0; s.subscribe(() => calls++);
s.dispatch({ type: 'noop' }); assert.equal(s.canUndo(), false); assert.equal(calls, 0); s.dispatch({ type: 'set', v: 1 }); s.undo(); s.undo(); assert.equal(calls, 2);`],
      ['history is capped at the limit', `const r = (s, a) => s + 1; const s = mod.createHistoryStore(r, 0, 2); s.dispatch({}); s.dispatch({}); s.dispatch({}); assert.equal(s.getState(), 3);
assert.equal(s.undo(), true); assert.equal(s.undo(), true); assert.equal(s.undo(), false); assert.equal(s.getState(), 1);`],
    ],
    hints: ['Keep three variables: `past`, `present`, `future`.', '`[...past, present].slice(-limit)` adds one entry and trims the oldest.', 'Undo puts the old present at the front of `future`.'],
    why: 'Because the reducer returns new values instead of mutating, history is just a list of old references. Wrapping any reducer this way adds undo to an entire app without touching its logic. The limit keeps memory bounded, and skipping no-op actions keeps undo from stepping through invisible changes.',
    skills: ['state-management', 'reducers'],
  }),
]);

// ---------------------------------------------------------------- Lesson 4

const selectors = lesson('selectors', 'Selectors and Equality', `
## Read through selectors, not raw paths

A **selector** is a function \`(state) => value\` that reads or computes something from store state. Components call selectors instead of digging into the state shape directly:

\`\`\`js
const selectTodos = (state) => state.todos;
const selectFilter = (state) => state.filter;
const selectVisibleTodos = (state) =>
  selectTodos(state).filter((t) => state.filter === 'all' || (state.filter === 'done') === t.done);
\`\`\`

Selectors give you three things:

1. **One place that knows the state shape.** Rename \`state.todos\` and only the selector changes.
2. **Derived data without storing it.** The visible list, the cart total, and the unread count are computed, so they can never disagree with the data they come from.
3. **A way to tell whether a subscriber cares.** A component subscribes to *its selector's result* and re-renders only when that value changes.

### Equality decides what "changed" means

The store notifies on every action. Each subscriber runs its selector and compares the new result with the previous one:

- \`Object.is(a, b)\` (reference equality) is fast and exact for primitives and for objects that immutable updates left untouched.
- **Shallow equality** compares the top-level keys of two objects with \`Object.is\`. It helps when a selector builds a small new object such as \`{ count, total }\` each time.

### Worked example: why a filter re-renders too often

\`\`\`js
const a = selectVisibleTodos(state);
const b = selectVisibleTodos(state);  // same state!
console.log(a === b);                   // false
\`\`\`

\`filter\` always returns a **new array**, so with \`Object.is\` the subscriber thinks the value changed on every action, even ones that had nothing to do with todos. Memoizing the selector fixes this (Memo, Keys, and the React Compiler covers when memoizing is worth it). Shallow equality would also work here for arrays of unchanged items, because the elements themselves are the same references.

### Common mistakes

- Storing derived values (totals, counts, filtered lists) in state, then forgetting to update them in one action.
- Comparing selector results with \`===\` when the selector builds a fresh object or array every time.
- Using deep equality everywhere. It is slow on big state and hides accidental mutation.
`, [
  quiz({
    slug: 'quiz-derived-storage',
    prompt: 'A cart stores `items` and also a separate `total` field. Which approach removes a whole class of bugs?',
    options: ['Compute the total from `items` with a selector', 'Update `total` in more places', 'Store the total in the URL', 'Recompute the total only on checkout'],
    answer: 0,
    hints: ['Can a computed value ever disagree with its source?'],
    explanation: 'A stored total can drift when any action forgets to update it. A selector computes it from the items every time, so it is always right by construction.',
  }),
  outputEx({
    slug: 'output-equality',
    prompt: 'Selectors are compared with different equality checks. Predict the output.',
    code: code`
      const shallowEqual = (a, b) =>
        Object.keys(a).length === Object.keys(b).length &&
        Object.keys(a).every((k) => Object.is(a[k], b[k]));
      const todo = { id: 1, done: false };
      const state = { todos: [todo], filter: 'all' };
      const pick = (s) => s.todos.filter(() => true);
      console.log(pick(state) === pick(state));
      console.log(shallowEqual(pick(state), pick(state)));
      console.log(shallowEqual({ list: [todo] }, { list: [todo] }));
      console.log(Object.is(NaN, NaN), NaN === NaN);`,
    hints: ['Arrays are objects, so `Object.keys` gives their indexes.', 'Shallow equality compares one level only.'],
    explanation: 'Each `filter` call returns a new array, so `===` is false. Shallow equality compares index by index and finds the same todo object, so it is true. The wrapped arrays in the third line are two different arrays, so shallow equality on the outer object is false. `Object.is` treats `NaN` as equal to itself, unlike `===`.',
  }),
  stepsEx({
    slug: 'worked-subscribe-selector',
    title: 'Subscribing to just one value',
    prompt: 'Goal: `subscribeSelector(store, selector, onChange)` that calls `onChange` only when the selected value actually changes.',
    steps: [
      { text: 'The store calls listeners after **every** action. So the wrapper must remember the last selected value: `let current = selector(store.getState())`.',
        question: 'Inside the store listener, what is the next step?', options: ['Call `onChange` right away', 'Compute `next = selector(store.getState())` and compare it with `current`', 'Unsubscribe and resubscribe'], answer: 1 },
      { text: 'Compute the new value and compare it with `Object.is(next, current)`. If they are equal, return without doing anything.',
        question: 'When they differ, what must happen before calling `onChange(next, prev)`?', options: ['Update `current = next`', 'Reset the store', 'Nothing'], answer: 0 },
      { text: 'Update `current` first so a re-entrant change during `onChange` compares against the right value. Then call `onChange(next, prev)`.',
        question: 'What should `subscribeSelector` return?', options: ['The current value', 'The store\'s unsubscribe function', '`undefined`'], answer: 1 },
      { text: 'Final version:\n\n```js\nfunction subscribeSelector(store, selector, onChange, equals = Object.is) {\n  let current = selector(store.getState());\n  return store.subscribe(() => {\n    const next = selector(store.getState());\n    if (equals(next, current)) return;\n    const prev = current;\n    current = next;\n    onChange(next, prev);\n  });\n}\n```' },
    ],
    hints: ['A store listener has no idea what changed; the wrapper must find out.'],
    explanation: 'This is how bindings such as `useSelector` work: run the selector after each action, compare, and only wake the component when its value changed. The equality function is a parameter because some selectors need shallow comparison.',
  }),
  drill({
    slug: 'select-visible-todos', title: 'Visible todos', difficulty: 1,
    prompt: 'Export `selectVisibleTodos(state)`. `state` is `{ todos, filter, search }`. `filter` is `"all"`, `"active"` (not done), or `"done"`. Also keep only todos whose `text` contains `search`, ignoring case (an empty search matches everything). Keep the original order.',
    fn: 'selectVisibleTodos', params: 'state',
    sol: code`
      export function selectVisibleTodos(state) {
        const q = state.search.toLowerCase();
        return state.todos.filter((t) => {
          if (state.filter === 'active' && t.done) return false;
          if (state.filter === 'done' && !t.done) return false;
          return t.text.toLowerCase().includes(q);
        });
      }`,
    cases: [
      [[{ todos: [{ id: 1, text: 'Buy milk', done: false }, { id: 2, text: 'Walk dog', done: true }], filter: 'all', search: '' }], [{ id: 1, text: 'Buy milk', done: false }, { id: 2, text: 'Walk dog', done: true }]],
      [[{ todos: [{ id: 1, text: 'Buy milk', done: false }, { id: 2, text: 'Walk dog', done: true }], filter: 'active', search: '' }], [{ id: 1, text: 'Buy milk', done: false }]],
      [[{ todos: [{ id: 1, text: 'Buy milk', done: true }, { id: 2, text: 'Buy MILK powder', done: true }, { id: 3, text: 'Call mom', done: true }], filter: 'done', search: 'milk' }], [{ id: 1, text: 'Buy milk', done: true }, { id: 2, text: 'Buy MILK powder', done: true }]],
      [[{ todos: [], filter: 'all', search: 'x' }], []],
    ],
    hints: ['Lowercase both the search and each text before `includes`.'],
    why: 'The visible list is derived from three pieces of state, so computing it in a selector means it can never fall out of sync with the todos, the filter, or the search box. Storing it would need updating in every action that touches any of the three.',
    skills: ['state-management', 'data-transformation'],
  }),
  drill({
    slug: 'select-cart-summary', title: 'Cart summary in cents',
    prompt: [
      'Export `selectCartSummary(state)`. `state` is `{ items, products, taxRate }`: `items` is `[{ productId, qty }]`, `products` maps ids to `{ priceCents }`. Skip items whose product is missing.',
      'Return `{ count, subtotalCents, taxCents, totalCents }`: `count` is the total quantity, `taxCents` is `Math.round(subtotalCents * taxRate)`.',
    ].join('\n\n'),
    fn: 'selectCartSummary', params: 'state',
    sol: code`
      export function selectCartSummary(state) {
        let count = 0;
        let subtotalCents = 0;
        for (const { productId, qty } of state.items) {
          const p = state.products[productId];
          if (!p) continue;
          count += qty;
          subtotalCents += p.priceCents * qty;
        }
        const taxCents = Math.round(subtotalCents * state.taxRate);
        return { count, subtotalCents, taxCents, totalCents: subtotalCents + taxCents };
      }`,
    cases: [
      [[{ items: [{ productId: 'a', qty: 2 }, { productId: 'b', qty: 1 }], products: { a: { priceCents: 500 }, b: { priceCents: 1250 } }, taxRate: 0.1 }], { count: 3, subtotalCents: 2250, taxCents: 225, totalCents: 2475 }],
      [[{ items: [], products: {}, taxRate: 0.2 }], { count: 0, subtotalCents: 0, taxCents: 0, totalCents: 0 }],
      [[{ items: [{ productId: 'gone', qty: 4 }, { productId: 'a', qty: 3 }], products: { a: { priceCents: 333 } }, taxRate: 0.0825 }], { count: 3, subtotalCents: 999, taxCents: 82, totalCents: 1081 }],
    ],
    hints: ['Look each product up by id and skip missing ones.', 'Round only the tax, once.'],
    why: 'Every number in the summary is derived from items and prices, so none of them belongs in state. Integer cents keep the arithmetic exact, and skipping missing products keeps a deleted product from turning the total into `NaN`.',
    skills: ['state-management', 'data-transformation'],
  }),
  drill({
    slug: 'shallow-equal', title: 'Shallow equality',
    prompt: 'Export `shallowEqual(a, b)`. Return `true` if `Object.is(a, b)`. Otherwise, if both are non-null objects with the same number of own keys and `Object.is(a[k], b[k])` for every key of `a` (and `b` has that key), return `true`. Return `false` in every other case.',
    fn: 'shallowEqual', params: 'a, b',
    sol: code`
      export function shallowEqual(a, b) {
        if (Object.is(a, b)) return true;
        if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
        const ka = Object.keys(a);
        if (ka.length !== Object.keys(b).length) return false;
        return ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && Object.is(a[k], b[k]));
      }`,
    cases: [
      [[{ a: 1, b: 'x' }, { b: 'x', a: 1 }], true],
      [[{ a: 1 }, { a: 1, b: 2 }], false],
      [[{ a: { x: 1 } }, { a: { x: 1 } }], false],
      [[[1, 2], [1, 2]], true],
      [[3, 3], true],
      [[null, {}], false],
      [[{ a: null }, { b: null }], false],
      [['1', 1], false],
    ],
    hints: ['Handle identical values and non-objects first.', 'Check that `b` actually has each key, or `{ a: undefined }` would equal `{ b: undefined }` (same key count, and both reads give `undefined`).'],
    why: 'Shallow equality is the usual compromise for selector results: fast, and correct whenever nested values are shared references from immutable updates. Note that equal-looking nested objects are *not* equal, which is the point: only references that immutable updates preserved count as unchanged.',
    skills: ['state-management'],
  }),
  drill({
    slug: 'select-status-counts', title: 'Counts by status',
    prompt: 'Export `selectStatusCounts(table)`. `table` is a normalized table `{ byId, allIds }` of tasks with a `status` field. Return an object mapping each status to how many tasks have it. Only count ids listed in `allIds`.',
    fn: 'selectStatusCounts', params: 'table',
    sol: code`
      export function selectStatusCounts(table) {
        const counts = {};
        for (const id of table.allIds) {
          const s = table.byId[id].status;
          counts[s] = (counts[s] ?? 0) + 1;
        }
        return counts;
      }`,
    cases: [
      [[{ byId: { a: { status: 'open' }, b: { status: 'done' }, c: { status: 'open' } }, allIds: ['a', 'b', 'c'] }], { open: 2, done: 1 }],
      [[{ byId: {}, allIds: [] }], {}],
      [[{ byId: { a: { status: 'open' }, z: { status: 'archived' } }, allIds: ['a'] }], { open: 1 }],
    ],
    hints: ['Loop over `allIds` and look each task up in `byId`.'],
    why: 'Counts are classic derived data: storing them would mean updating them in every add, remove, and status change. Driving the loop from `allIds` matches what is actually displayed.',
    skills: ['data-transformation'],
  }),
  drill({
    slug: 'select-sorted-products', title: 'Sorted without mutating',
    prompt: 'Export `selectSortedProducts(state)`. `state` is `{ products, sort }` with `sort = { key, dir }`, `key` being `"price"` or `"name"` and `dir` `"asc"` or `"desc"`. Return a **new** sorted array (never sort `state.products` in place). Break price ties by name ascending.',
    fn: 'selectSortedProducts', params: 'state',
    sol: code`
      export function selectSortedProducts(state) {
        const { key, dir } = state.sort;
        const sign = dir === 'desc' ? -1 : 1;
        return [...state.products].sort((a, b) => {
          if (key === 'price' && a.price !== b.price) return sign * (a.price - b.price);
          const byName = a.name.localeCompare(b.name);
          return key === 'name' ? sign * byName : byName;
        });
      }`,
    cases: [
      [[{ products: [{ name: 'B', price: 5 }, { name: 'A', price: 9 }, { name: 'C', price: 5 }], sort: { key: 'price', dir: 'asc' } }], [{ name: 'B', price: 5 }, { name: 'C', price: 5 }, { name: 'A', price: 9 }]],
      [[{ products: [{ name: 'B', price: 5 }, { name: 'A', price: 9 }, { name: 'C', price: 5 }], sort: { key: 'price', dir: 'desc' } }], [{ name: 'A', price: 9 }, { name: 'B', price: 5 }, { name: 'C', price: 5 }]],
      [[{ products: [{ name: 'pear', price: 1 }, { name: 'apple', price: 2 }], sort: { key: 'name', dir: 'desc' } }], [{ name: 'pear', price: 1 }, { name: 'apple', price: 2 }]],
      [[{ products: [], sort: { key: 'name', dir: 'asc' } }], []],
    ],
    hints: ['Copy with `[...state.products]` before calling `sort`.', 'Only flip the direction for the primary key; the name tie-break stays ascending.'],
    why: '`Array.prototype.sort` sorts in place, so sorting store state directly would mutate it behind the store\'s back. Copying first keeps the selector pure. A tie-break makes the order deterministic, so equal prices do not shuffle between renders.',
    skills: ['immutability', 'data-transformation'],
  }),
  tested({
    slug: 'subscribe-selector', title: 'Subscribe to a selected value',
    prompt: [
      'Export `subscribeSelector(store, selector, onChange, equals)`. `store` has `getState()` and `subscribe(fn)` (which returns an unsubscribe function). `equals` defaults to `Object.is`.',
      'Remember the current selected value. After each store notification, recompute it; if it is not equal to the current value, update the current value and call `onChange(next, prev)`. Return the unsubscribe function.',
    ].join('\n\n'),
    fn: 'subscribeSelector', params: 'store, selector, onChange, equals = Object.is',
    pre: FAKE_STORE,
    sol: code`
      export function subscribeSelector(store, selector, onChange, equals = Object.is) {
        let current = selector(store.getState());
        return store.subscribe(() => {
          const next = selector(store.getState());
          if (equals(next, current)) return;
          const prev = current;
          current = next;
          onChange(next, prev);
        });
      }`,
    tests: [
      ['notifies only when the value changes', `const s = fakeStore({ count: 0, other: 0 }); const seen = []; mod.subscribeSelector(s, (st) => st.count, (n, p) => seen.push([n, p]));
s.setState({ count: 0, other: 1 }); s.setState({ count: 1, other: 1 }); s.setState({ count: 1, other: 2 }); s.setState({ count: 5, other: 2 }); assert.deepStrictEqual(seen, [[1, 0], [5, 1]]);`],
      ['custom equality', `const s = fakeStore({ a: 1, b: 2 }); let calls = 0; const shallow = (x, y) => x.a === y.a && x.b === y.b; mod.subscribeSelector(s, (st) => ({ a: st.a, b: st.b }), () => calls++, shallow);
s.setState({ a: 1, b: 2, c: 3 }); assert.equal(calls, 0); s.setState({ a: 2, b: 2 }); assert.equal(calls, 1);`],
      ['returns a working unsubscribe', `const s = fakeStore({ n: 0 }); let calls = 0; const off = mod.subscribeSelector(s, (st) => st.n, () => calls++); s.setState({ n: 1 }); off(); s.setState({ n: 2 }); assert.equal(calls, 1); assert.equal(s.listenerCount(), 0);`],
    ],
    hints: ['Compute the initial value when subscribing, not on the first notification.', 'Update `current` before calling `onChange`.'],
    why: 'Store notifications say "something changed", not what. Running the selector and comparing results is how a component finds out whether *its* data changed, which is what keeps a large app from re-rendering everything on every action.',
    skills: ['state-management', 'event-driven'],
    reviewOf: `${C}/selectors/subscribe-many`,
  }),
  parsonsEx({
    slug: 'parsons-compose-selectors', title: 'Compose small selectors',
    prompt: 'Arrange the lines so `selectOverdueCount` is built from smaller selectors. A task is overdue when it is not done and its `due` is before `state.today`.',
    lines: [
      'const selectTasks = (state) => state.tasks;',
      'const selectOpen = (state) => selectTasks(state).filter((t) => !t.done);',
      'const selectOverdueCount = (state) => {',
      '  const today = state.today;',
      '  return selectOpen(state).filter((t) => t.due < today).length;',
      '};',
    ],
    distractors: ['  state.overdueCount = selectOpen(state).length;'],
    hints: ['Build from the bottom up: each selector uses the one defined before it.', 'Selectors never write to state.'],
    explanation: 'Each selector builds on the one before it: tasks, then open tasks, then the overdue count, which reads `today` before filtering. The distractor writes a derived value into state, which turns a selector into a mutation.',
    skills: ['state-management'],
  }),
  spotEx({
    slug: 'spot-stored-total', title: 'The total that lags behind',
    prompt: 'The cart keeps `items` and a stored `total`. Adding items updates the total correctly, but after removing an item, the total still includes it. Click the line that causes it.',
    code: code`
      function cartReducer(state, action) {
        switch (action.type) {
          case 'add': {
            const items = [...state.items, action.item];
            return { items, total: state.total + action.item.price };
          }
          case 'remove': {
            const items = state.items.filter((i) => i.id !== action.id);
            return { ...state, items };
          }
          default:
            return state;
        }
      }`,
    bugLines: [9],
    hints: ['Which case forgets about the second copy of the information?'],
    explanation: 'The `remove` case updates `items` but copies the old `total`. The deeper fix is to stop storing `total` at all and compute it with a selector, so no action can forget it.',
    skills: ['debugging', 'state-management'],
  }),
  matchEx({
    slug: 'match-equality', title: 'Which equality check?',
    pairs: [
      ['`Object.is(a, b)`', 'Same reference or same primitive value'],
      ['Shallow equality', 'Same keys with identical top-level values'],
      ['Deep equality', 'Recursively equal structure, slow on big trees'],
      ['A selector building `{ count, total }`', 'Needs shallow equality to avoid false changes'],
    ],
    hints: ['Think about what each check compares and how far it looks.'],
    explanation: 'Reference checks are the default and the fastest. Shallow checks help selectors that return small fresh objects. Deep checks are rarely worth their cost in a store, and they hide mutation bugs.',
  }),
  tested({
    slug: 'subscribe-many', title: 'Challenge: subscribe to several selectors', difficulty: 3,
    prompt: [
      'Export `subscribeMany(store, selectors, onChange)`. `selectors` maps names to selector functions. Compute every selected value up front.',
      'After each store notification, recompute all of them. A value counts as changed when it is **not shallowly equal** to its previous value (same reference, or same own keys with `Object.is`-equal values). If any changed, call `onChange` **once** with an object holding only the changed names and their new values. Then remember the new values.',
      'Return an unsubscribe function.',
    ].join('\n\n'),
    fn: 'subscribeMany', params: 'store, selectors, onChange',
    pre: FAKE_STORE,
    sol: code`
      function shallowEqual(a, b) {
        if (Object.is(a, b)) return true;
        if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
        const ka = Object.keys(a);
        return ka.length === Object.keys(b).length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && Object.is(a[k], b[k]));
      }
      export function subscribeMany(store, selectors, onChange) {
        const run = () => {
          const state = store.getState();
          const out = {};
          for (const [name, sel] of Object.entries(selectors)) out[name] = sel(state);
          return out;
        };
        let current = run();
        return store.subscribe(() => {
          const next = run();
          const changes = {};
          let any = false;
          for (const name of Object.keys(next)) {
            if (!shallowEqual(next[name], current[name])) { changes[name] = next[name]; any = true; }
          }
          current = next;
          if (any) onChange(changes);
        });
      }`,
    tests: [
      ['reports only the changed names, once', `const s = fakeStore({ user: { name: 'Ada' }, count: 0, theme: 'light' }); const seen = [];
mod.subscribeMany(s, { count: (st) => st.count, theme: (st) => st.theme }, (c) => seen.push(c));
s.setState({ ...s.getState(), count: 1 }); s.setState({ ...s.getState(), user: { name: 'Lin' } }); s.setState({ ...s.getState(), count: 2, theme: 'dark' });
assert.deepStrictEqual(seen, [{ count: 1 }, { count: 2, theme: 'dark' }]);`],
      ['fresh but shallowly equal objects do not count', `const s = fakeStore({ items: [1, 2], tax: 0.1 }); const seen = [];
mod.subscribeMany(s, { summary: (st) => ({ n: st.items.length, tax: st.tax }) }, (c) => seen.push(c));
s.setState({ items: [3, 4], tax: 0.1 }); assert.deepStrictEqual(seen, []); s.setState({ items: [3], tax: 0.1 }); assert.deepStrictEqual(seen, [{ summary: { n: 1, tax: 0.1 } }]);`],
      ['compares against the latest values', `const s = fakeStore({ n: 0 }); const seen = []; mod.subscribeMany(s, { n: (st) => st.n }, (c) => seen.push(c.n));
s.setState({ n: 1 }); s.setState({ n: 1 }); s.setState({ n: 0 }); assert.deepStrictEqual(seen, [1, 0]);`],
      ['unsubscribe', `const s = fakeStore({ n: 0 }); let calls = 0; const off = mod.subscribeMany(s, { n: (st) => st.n }, () => calls++); off(); s.setState({ n: 1 }); assert.equal(calls, 0); assert.equal(s.listenerCount(), 0);`],
    ],
    hints: ['Write a helper that runs every selector into an object.', 'Collect changes in one object and call `onChange` after the loop.', 'Store the new values whether or not anything changed.'],
    why: 'Batching several selectors into one subscription is how a component that reads many values avoids running its update once per value. Shallow comparison lets selectors return small summary objects without causing false updates, while real changes are reported together in a single call.',
    skills: ['state-management', 'event-driven'],
  }),
]);

export const lessons = { taxonomy, normalized, miniStore, selectors };
