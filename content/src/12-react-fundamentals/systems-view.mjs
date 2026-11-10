import { lesson, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { el, ELEMENT_SPEC, immutEx } from './_react.mjs';

// Systems view lesson (wave 5): the React side of a large system. Paginated feeds,
// client-side caches and list windowing written as pure functions over plain data.
// There is no network, DOM or React here: "fetches" are actions carrying data, and
// caches are plain objects keyed by strings, with time passed in as a number.

const SD = 'system-design';

const INITIAL = { items: [], cursor: null, done: false, status: 'idle', error: null };

export default lesson(
  'systems-view',
  'Systems view: React at scale',
  `
## The client is part of the system

A React app in production rarely has all its data up front. It talks to an API that returns data **one page at a time**, over a network that is sometimes slow and sometimes fails, while thousands of other users change the same data. The front end's job in that system is to:

1. **Render lists that arrive in pages.** APIs send a page of items plus a **cursor** for the next page (the paginated responses you saw in HTTP & REST). The client appends each page to what it already has. Pages can overlap when new items are inserted on the server between requests, so the client **dedupes by id**, the same reason \`renderUniqueTags\` in *Rendering Lists* removed duplicates: duplicate keys among siblings are a bug.
2. **Cache what it already fetched.** Re-fetching the same list every time a user switches tabs wastes their data and your servers' capacity. A **client cache** maps a key built from the request (resource plus parameters) to the data and the time it was fetched. Fresh entries are used directly; stale ones are shown immediately *and* refetched in the background (**stale-while-revalidate**). Multiply one saved request by every user and this is real capacity.
3. **Stay correct when the network misbehaves.** Responses can arrive late or out of order, and requests fail. The *Events & Updates* reducer pattern (\`todosReducer(todos, action)\`) handles this well: every network event becomes an action, and the reducer decides what the new state is, including ignoring a response that no longer matches the current request.
4. **Render only what is visible.** A feed with 10,000 loaded rows should not create 10,000 elements. **Windowing** computes which rows are on screen and renders just those, plus spacers.

Everything in this lesson is **pure logic**, in the course's element convention, with time passed in as a number. A real app wires these functions to \`fetch\`, \`useReducer\` and scroll events; the decisions stay the same.

${ELEMENT_SPEC}

### Worked example: appending a page without duplicates

\`\`\`js
function mergePage(items, pageItems) {
  const seen = new Set(items.map((it) => it.id));   // 1
  const added = [];
  for (const it of pageItems) {
    if (!seen.has(it.id)) {                         // 2
      seen.add(it.id);
      added.push(it);
    }
  }
  return [...items, ...added];                      // 3
}

mergePage([{ id: 9 }, { id: 8 }], [{ id: 8 }, { id: 7 }]);
// [{ id: 9 }, { id: 8 }, { id: 7 }]
\`\`\`

Line 1 records the ids already on screen. Line 2 skips any item already present (here id 8, repeated because a new post shifted the server's pages) and adds new ids to the set, so duplicates inside one page are dropped too. Line 3 returns a **new** array, as every state update in this course does, so React sees the change and the old state stays intact.

### Common mistakes

- Appending pages blindly and getting duplicate keys (and duplicate rows) when pages overlap.
- Cache keys that leave out a parameter: \`'products'\` for every search means page 2 of "lamps" shows page 1 of "chairs".
- Letting a slow, old response overwrite newer state. Check that a response belongs to the current request.
- Rendering every loaded row of a huge list, then wondering why scrolling stutters.
- Caches that grow forever. Bound them and evict the oldest entries.
`,
  [
    quiz({
      slug: 'quiz-page-overlap',
      prompt:
        'A feed loads page 1 (posts 50 to 41). Before the user scrolls, 3 new posts are published. The app requests page 2 with `?offset=10&limit=10`. What happens?',
      options: [
        'Page 2 is exactly posts 40 to 31, because the server applies the offset to the list as it was at page 1',
        'Page 2 starts with posts 43 to 41 again, so those rows appear twice unless you dedupe by id',
        'The API returns an error',
        'React automatically removes the duplicates',
      ],
      answer: 1,
      skills: [SD, 'pagination'],
      hints: ['Count the newest 10 items on the server after the 3 inserts.'],
      explanation:
        'Offset pages are positions, and inserts move everything down: the 3 new posts shift the offsets by 3, and the server does not remember what page 1 looked like. The client must dedupe by id when merging, and the better fix is cursor pagination (`?after=41`), which asks for items after the last one seen rather than "skip 10". React does not dedupe; duplicate keys are a bug it only warns about.',
    }),
    quiz({
      slug: 'quiz-cache-key-params',
      prompt: 'A product page caches API results under the key `\'products\'`, ignoring the search text and page number. What goes wrong?',
      options: [
        'Nothing; one key is the most efficient',
        'Different requests share one entry, so a search for "lamp" can show cached "chair" results',
        'The cache never hits, because each search writes a new entry and evicts the one before it',
        'The browser blocks the request',
      ],
      answer: 1,
      skills: [SD, 'caching'],
      hints: ['Two different requests, one key: which data wins?'],
      explanation:
        'A cache key must contain everything that changes the response: resource, filters, sort and page. Otherwise unrelated requests collide under one entry (a different search, or the wrong page) and users see wrong data, which is worse than a slow page. Sorting the parameters into the key also makes `{ q, page }` and `{ page, q }` hit the same entry.',
    }),
    quiz({
      slug: 'quiz-swr',
      prompt: 'With stale-while-revalidate, what does the user see when they return to a list fetched 5 minutes ago (older than the 1-minute freshness window)?',
      options: [
        'A loading spinner until the refetch finishes, since the entry is past its freshness window',
        'The cached list right away, while a background refetch runs and then updates it',
        'An error, because the data is stale',
        'Nothing until they refresh the page',
      ],
      answer: 1,
      skills: [SD, 'caching'],
      hints: ['"Stale while revalidate": show the stale data while revalidating.'],
      explanation:
        'Stale data shown instantly usually beats a spinner, and the background refetch corrects it a moment later. Only a miss (no entry at all) needs the loading state. Fresh entries skip the network completely, which is where the server-side capacity savings come from.',
    }),
    quiz({
      slug: 'quiz-virtualize',
      prompt: 'A log viewer has loaded 20,000 rows; the viewport shows about 25. What does windowing (virtualization) change?',
      options: [
        'It loads rows from the server in pages of about 25, fetching the next page as the user scrolls',
        'It renders only the rows in or near the viewport, plus spacers for the rest',
        'It compresses each row',
        'It makes keys unnecessary',
      ],
      answer: 1,
      skills: [SD, 'react-rendering'],
      hints: ['How many of the 20,000 rows can the user actually see?'],
      explanation:
        'Rendering cost grows with element count, not data count. Windowing keeps the data but maps only a slice to elements, sized so the scrollbar still matches the full list; the element count stays around 25 to 50 however many rows are loaded. It does not change what is fetched from the server. Keys still matter, because the visible slice changes on every scroll and React must match rows across renders.',
    }),
    outputEx({
      slug: 'output-merge-pages',
      code: code`
        const page1 = [{ id: 50 }, { id: 49 }, { id: 48 }];
        const page2 = [{ id: 48 }, { id: 47 }, { id: 46 }];
        const seen = new Set(page1.map((p) => p.id));
        const merged = [...page1, ...page2.filter((p) => !seen.has(p.id))];
        console.log(merged.map((p) => p.id).join(','));
        console.log(page1.length + page2.length - merged.length + ' duplicate dropped');
        console.log(page1.length);
      `,
      skills: [SD, 'immutability'],
      hints: ['48 is in both pages.'],
      explanation:
        'The merge keeps 50,49,48 from page 1 and only 47,46 from page 2, dropping the overlapping 48. `page1` still has 3 items, because the merge built a new array with spread instead of pushing into it, which is the same immutability rule as every state update in this course.',
    }),
    outputEx({
      slug: 'output-cache-status',
      code: code`
        const cache = { 'posts?page=1': { data: ['a', 'b'], fetchedAt: 1000 } };
        function lookup(key, now, staleMs) {
          const entry = cache[key];
          if (!entry) return 'miss';
          return now - entry.fetchedAt < staleMs ? 'fresh' : 'stale';
        }
        console.log(lookup('posts?page=1', 30000, 60000));
        console.log(lookup('posts?page=1', 61000, 60000));
        console.log(lookup('posts?page=2', 61000, 60000));
      `,
      skills: [SD, 'caching'],
      hints: ['Compare `now - fetchedAt` with 60000.'],
      explanation:
        'At 30000 the entry is 29 seconds old, so it is fresh and no request is needed. At 61000 it is exactly 60 seconds old, which is not less than the window, so it is stale: show it and refetch. Page 2 was never fetched, so it is a miss and the UI shows a loading state.',
    }),
    outputEx({
      slug: 'output-visible-window',
      code: code`
        const rowHeight = 20, viewport = 100, total = 1000;
        for (const scrollTop of [0, 210, 19950]) {
          const start = Math.floor(scrollTop / rowHeight);
          const end = Math.min(total, Math.ceil((scrollTop + viewport) / rowHeight));
          console.log(scrollTop + ': rows ' + start + '-' + (end - 1) + ' (' + (end - start) + ' elements)');
        }
      `,
      skills: [SD, 'react-rendering'],
      hints: ['First visible row = floor(scrollTop / 20); stop at the row that crosses the bottom edge.'],
      explanation:
        'At the top, rows 0 to 4 fill the 100px viewport. At 210px the first row is partly scrolled off (row 10), and the bottom edge at 310px cuts into row 15, so 6 rows are needed. Near the end, the `Math.min` keeps the window inside the list. In every case only a handful of the 1,000 rows become elements.',
    }),
    immutEx({
      slug: 'merge-page',
      title: 'Append a page without duplicates',
      prompt:
        'Export `mergePage(items, pageItems)` returning a NEW array: all of `items`, followed by the items from `pageItems` whose `id` is not already present (also skip repeats inside `pageItems` itself, keeping the first). Do not mutate either input. This is the narrow version of the merge inside this lesson\'s feed reducer challenge.',
      fn: 'mergePage',
      cases: [
        { args: [[{ id: 9, t: 'i' }, { id: 8, t: 'h' }], [{ id: 8, t: 'h' }, { id: 7, t: 'g' }]], expect: [{ id: 9, t: 'i' }, { id: 8, t: 'h' }, { id: 7, t: 'g' }] },
        { args: [[], [{ id: 1 }, { id: 2 }]], expect: [{ id: 1 }, { id: 2 }] },
        { args: [[{ id: 1 }], [{ id: 2 }, { id: 2 }, { id: 3 }]], expect: [{ id: 1 }, { id: 2 }, { id: 3 }] },
        { args: [[{ id: 1 }], []], expect: [{ id: 1 }] },
      ],
      starter: 'export function mergePage(items, pageItems) {\n  // your code here\n}\n',
      solution: code`
        export function mergePage(items, pageItems) {
          const seen = new Set(items.map((it) => it.id));
          const added = [];
          for (const it of pageItems) {
            if (!seen.has(it.id)) {
              seen.add(it.id);
              added.push(it);
            }
          }
          return [...items, ...added];
        }
      `,
      skills: [SD, 'immutability'],
      reviewOf: 'react-fundamentals/lists-and-state-concepts/systems-view/feed-reducer',
      hints: ['Start a Set with the ids you already have.', 'Add each new id to the Set as you accept it, so repeats inside the page are skipped too.'],
      explanation:
        'Pages from a live API can overlap, so the merge must be keyed by identity, not position. The Set gives constant-time "have I seen this id?" checks, which matters once the feed holds thousands of items. Returning a new array is what lets React notice the change.',
    }),
    fnEx({
      slug: 'render-feed-view',
      title: 'Render a paginated feed',
      prompt:
        'Export `FeedView(state)` where `state` is `{ items, status, done }` (`items` are `{ id, title }`, `status` is `\'idle\'`, `\'loading\'` or `\'error\'`).\n\nWhen `items` is empty, return a single `p`:\n- `status === \'loading\'` → `p` with `{ className: \'loading\' }` and child `\'Loading...\'`;\n- `status === \'error\'` → `p` with `{ className: \'error\' }` and child `\'Could not load posts\'`;\n- otherwise → `p` with `{ className: \'empty\' }` and child `\'No posts yet\'`.\n\nOtherwise return a `div` (props `{}`) with two children: a `ul` (props `{}`) of `li` elements (`{ key: id }`, child `title`), then a footer: `status === \'loading\'` → `p` `{ className: \'loading\' }` `[\'Loading more...\']`; else if `done` → `p` `{ className: \'end\' }` `[\'End of feed\']`; else `button` `{ type: \'button\' }` `[\'Load more\']`.\n\n' +
        ELEMENT_SPEC,
      fn: 'FeedView',
      cases: [
        { args: [{ items: [], status: 'loading', done: false }], expect: el('p', { className: 'loading' }, ['Loading...']) },
        { args: [{ items: [], status: 'error', done: false }], expect: el('p', { className: 'error' }, ['Could not load posts']) },
        { args: [{ items: [], status: 'idle', done: true }], expect: el('p', { className: 'empty' }, ['No posts yet']) },
        {
          args: [{ items: [{ id: 2, title: 'B' }, { id: 1, title: 'A' }], status: 'idle', done: false }],
          expect: el('div', {}, [el('ul', {}, [el('li', { key: 2 }, ['B']), el('li', { key: 1 }, ['A'])]), el('button', { type: 'button' }, ['Load more'])]),
        },
        {
          args: [{ items: [{ id: 2, title: 'B' }], status: 'loading', done: false }],
          expect: el('div', {}, [el('ul', {}, [el('li', { key: 2 }, ['B'])]), el('p', { className: 'loading' }, ['Loading more...'])]),
        },
        {
          args: [{ items: [{ id: 2, title: 'B' }], status: 'idle', done: true }],
          expect: el('div', {}, [el('ul', {}, [el('li', { key: 2 }, ['B'])]), el('p', { className: 'end' }, ['End of feed'])]),
        },
      ],
      starter: 'export function FeedView(state) {\n  // your code here\n}\n',
      solution: code`
        const h = (type, props = {}, children = []) => ({ type, props, children });
        export function FeedView({ items, status, done }) {
          if (items.length === 0) {
            if (status === 'loading') return h('p', { className: 'loading' }, ['Loading...']);
            if (status === 'error') return h('p', { className: 'error' }, ['Could not load posts']);
            return h('p', { className: 'empty' }, ['No posts yet']);
          }
          const list = h('ul', {}, items.map((it) => h('li', { key: it.id }, [it.title])));
          let footer;
          if (status === 'loading') footer = h('p', { className: 'loading' }, ['Loading more...']);
          else if (done) footer = h('p', { className: 'end' }, ['End of feed']);
          else footer = h('button', { type: 'button' }, ['Load more']);
          return h('div', {}, [list, footer]);
        }
      `,
      skills: [SD, 'react-rendering'],
      hints: [
        'Handle the empty case first with early returns, like `DataView` in Conditional Rendering.',
        'For a non-empty feed, build the list with `map`, then pick one footer.',
      ],
      explanation:
        'A paginated list has more states than a simple one: first load, empty, failed first load, loading the next page, more available, and finished. Keeping existing items visible while the next page loads ("Loading more...") is a big part of feeling fast. Each state is derived from data, so the component stays pure and testable.',
    }),
    fnEx({
      slug: 'query-key',
      title: 'Build a cache key',
      prompt:
        'Export `queryKey(resource, params)` returning a string key for a client cache: the resource name, then, if any params have a value other than `undefined`, `\'?\'` followed by `name=value` pairs sorted by name and joined with `\'&\'`. Params with value `undefined` are skipped. `queryKey(\'products\', { q: \'lamp\', page: 2 })` → `\'products?page=2&q=lamp\'`.',
      fn: 'queryKey',
      cases: [
        { args: ['products', { q: 'lamp', page: 2 }], expect: 'products?page=2&q=lamp' },
        { args: ['products', { page: 2, q: 'lamp' }], expect: 'products?page=2&q=lamp' },
        { args: ['posts', {}], expect: 'posts' },
        { args: ['users', { sort: 'name' }], expect: 'users?sort=name' },
      ],
      starter: 'export function queryKey(resource, params) {\n  // your code here\n}\n',
      solution: code`
        export function queryKey(resource, params) {
          const pairs = Object.keys(params)
            .filter((k) => params[k] !== undefined)
            .sort()
            .map((k) => k + '=' + params[k]);
          return pairs.length ? resource + '?' + pairs.join('&') : resource;
        }
      `,
      skills: [SD, 'caching'],
      hints: ['`Object.keys(params).sort()` gives a stable order.', 'Filter out undefined values before building pairs.'],
      explanation:
        'Sorting makes the key independent of how the params object was written, so equivalent requests share one entry. Including every defined parameter keeps different requests apart. This is the client-side twin of the CDN cache key from HTTP & REST, built for the same reason.',
    }),
    fnEx({
      slug: 'cache-lookup',
      title: 'Fresh, stale or miss',
      prompt:
        'A client cache is an object mapping key → `{ data, fetchedAt }` (ms). Export `cacheLookup(cache, key, now, staleMs)` returning `{ status: \'miss\' }` when there is no entry, `{ status: \'fresh\', data }` when `now - fetchedAt < staleMs`, and `{ status: \'stale\', data }` otherwise. (Stale data is still returned: the UI shows it while refetching.)',
      fn: 'cacheLookup',
      cases: [
        { args: [{ k: { data: [1], fetchedAt: 1000 } }, 'k', 30000, 60000], expect: { status: 'fresh', data: [1] } },
        { args: [{ k: { data: [1], fetchedAt: 1000 } }, 'k', 61000, 60000], expect: { status: 'stale', data: [1] } },
        { args: [{ k: { data: [1], fetchedAt: 1000 } }, 'other', 2000, 60000], expect: { status: 'miss' } },
        { args: [{}, 'k', 0, 0], expect: { status: 'miss' } },
      ],
      starter: 'export function cacheLookup(cache, key, now, staleMs) {\n  // your code here\n}\n',
      solution: code`
        export function cacheLookup(cache, key, now, staleMs) {
          const entry = cache[key];
          if (!entry) return { status: 'miss' };
          return { status: now - entry.fetchedAt < staleMs ? 'fresh' : 'stale', data: entry.data };
        }
      `,
      skills: [SD, 'caching'],
      hints: ['Check for a missing entry first.', 'Fresh and stale both include `data`.'],
      explanation:
        'Three outcomes drive three UI behaviours: fresh means render and skip the network, stale means render and refetch in the background, miss means show a loading state and fetch. Passing `now` in keeps the function pure, the same reason this course passes data into components instead of reading globals.',
    }),
    immutEx({
      slug: 'cache-store',
      title: 'Store a response immutably',
      prompt:
        'Export `cacheStore(cache, key, data, now)` returning a NEW cache object with `cache[key]` set to `{ data, fetchedAt: now }`, replacing any old entry. Other entries are kept. Do not mutate the input.',
      fn: 'cacheStore',
      cases: [
        { args: [{}, 'posts', ['a'], 5], expect: { posts: { data: ['a'], fetchedAt: 5 } } },
        { args: [{ posts: { data: ['a'], fetchedAt: 5 }, users: { data: [], fetchedAt: 1 } }, 'posts', ['b'], 9], expect: { posts: { data: ['b'], fetchedAt: 9 }, users: { data: [], fetchedAt: 1 } } },
      ],
      starter: 'export function cacheStore(cache, key, data, now) {\n  // your code here\n}\n',
      solution: code`
        export function cacheStore(cache, key, data, now) {
          return { ...cache, [key]: { data, fetchedAt: now } };
        }
      `,
      skills: [SD, 'caching'],
      hints: ['Spread the cache and use a computed key: `[key]: ...`.'],
      explanation:
        'Treating the cache as immutable state means it can live in React state or a reducer, and every component reading it re-renders when it changes. The computed property `[key]` is the same tool as `updateField` in Controlled Forms.',
    }),
    immutEx({
      slug: 'invalidate-prefix',
      title: 'Invalidate after a write',
      prompt:
        'After the user creates a post, every cached `posts...` list may be out of date. Export `invalidatePrefix(cache, prefix)` returning a NEW cache object without the keys that start with `prefix`. Do not mutate the input.',
      fn: 'invalidatePrefix',
      cases: [
        { args: [{ 'posts?page=1': { data: [], fetchedAt: 1 }, 'posts?page=2': { data: [], fetchedAt: 2 }, users: { data: [], fetchedAt: 3 } }, 'posts'], expect: { users: { data: [], fetchedAt: 3 } } },
        { args: [{ users: { data: [], fetchedAt: 3 } }, 'posts'], expect: { users: { data: [], fetchedAt: 3 } } },
        { args: [{}, 'x'], expect: {} },
      ],
      starter: 'export function invalidatePrefix(cache, prefix) {\n  // your code here\n}\n',
      solution: code`
        export function invalidatePrefix(cache, prefix) {
          return Object.fromEntries(Object.entries(cache).filter(([key]) => !key.startsWith(prefix)));
        }
      `,
      skills: [SD, 'caching'],
      hints: ['`Object.entries`, `filter`, `Object.fromEntries`.'],
      explanation:
        'Cache invalidation is the hard half of caching. Invalidating by prefix drops every page and filter of a list in one call, so the next view refetches instead of showing a list without the new post. Removing entries (rather than mutating them) keeps the update a normal immutable state change.',
    }),
    immutEx({
      slug: 'evict-oldest',
      title: 'Bound the cache size',
      prompt:
        'A client cache that grows forever eats the user\'s memory. Export `evictOldest(cache, max)` returning a NEW cache object that keeps only the `max` entries with the largest `fetchedAt` (the most recently fetched). Keep the remaining entries in their original key order. Assume `fetchedAt` values are distinct.',
      fn: 'evictOldest',
      cases: [
        { args: [{ a: { data: 1, fetchedAt: 10 }, b: { data: 2, fetchedAt: 30 }, c: { data: 3, fetchedAt: 20 } }, 2], expect: { b: { data: 2, fetchedAt: 30 }, c: { data: 3, fetchedAt: 20 } } },
        { args: [{ a: { data: 1, fetchedAt: 10 } }, 5], expect: { a: { data: 1, fetchedAt: 10 } } },
        { args: [{ a: { data: 1, fetchedAt: 10 }, b: { data: 2, fetchedAt: 5 } }, 0], expect: {} },
      ],
      starter: 'export function evictOldest(cache, max) {\n  // your code here\n}\n',
      solution: code`
        export function evictOldest(cache, max) {
          const entries = Object.entries(cache);
          const keep = new Set(
            [...entries].sort((x, y) => y[1].fetchedAt - x[1].fetchedAt).slice(0, max).map(([key]) => key)
          );
          return Object.fromEntries(entries.filter(([key]) => keep.has(key)));
        }
      `,
      skills: [SD, 'caching'],
      hints: ['Sort a COPY of the entries newest first and take `max` keys.', 'Then filter the original entries so key order is preserved.'],
      explanation:
        'Bounding a cache trades a few extra fetches for predictable memory. Evicting by age is a simple policy; the LRU caches in later courses evict by last use instead. Sorting a copy (`[...entries].sort`) avoids the sort-mutates trap from Rendering Lists.',
    }),
    fnEx({
      slug: 'plan-requests',
      title: 'Coalesce duplicate requests',
      prompt:
        'Twenty avatars on a page all ask for user data at once. Export `planRequests(inFlight, keys)` where `inFlight` is an array of keys already being fetched and `keys` is what components want now. Return `{ toFetch, inFlight }`: `toFetch` is the keys not already in flight, without duplicates, in first-seen order; the returned `inFlight` is a NEW array of the old in-flight keys followed by `toFetch`. Do not mutate the input.',
      fn: 'planRequests',
      cases: [
        { args: [[], ['user/1', 'user/2', 'user/1']], expect: { toFetch: ['user/1', 'user/2'], inFlight: ['user/1', 'user/2'] } },
        { args: [['user/1'], ['user/1', 'user/3']], expect: { toFetch: ['user/3'], inFlight: ['user/1', 'user/3'] } },
        { args: [['user/1'], ['user/1']], expect: { toFetch: [], inFlight: ['user/1'] } },
      ],
      starter: 'export function planRequests(inFlight, keys) {\n  // your code here\n}\n',
      solution: code`
        export function planRequests(inFlight, keys) {
          const seen = new Set(inFlight);
          const toFetch = [];
          for (const k of keys) {
            if (!seen.has(k)) {
              seen.add(k);
              toFetch.push(k);
            }
          }
          return { toFetch, inFlight: [...inFlight, ...toFetch] };
        }
      `,
      skills: [SD, 'caching'],
      hints: ['Same Set technique as mergePage, applied to keys.'],
      explanation:
        'Request coalescing (deduplication) turns twenty identical requests into one, which matters for both the user\'s connection and the server\'s load. Combined with a cache, components can ask for data freely without knowing whether someone else already asked.',
    }),
    fnEx({
      slug: 'visible-range',
      title: 'Which rows are on screen?',
      prompt:
        'Export `visibleRange(scrollTop, rowHeight, viewportHeight, total, overscan)` returning `{ start, end }` (end exclusive) for a fixed-height list: `start = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan)` and `end = Math.min(total, Math.ceil((scrollTop + viewportHeight) / rowHeight) + overscan)`. Overscan renders a few extra rows above and below so fast scrolling does not show blank space.',
      fn: 'visibleRange',
      cases: [
        { args: [0, 20, 100, 1000, 0], expect: { start: 0, end: 5 } },
        { args: [210, 20, 100, 1000, 2], expect: { start: 8, end: 18 } },
        { args: [0, 20, 100, 1000, 3], expect: { start: 0, end: 8 } },
        { args: [19950, 20, 100, 1000, 3], expect: { start: 994, end: 1000 } },
        { args: [0, 20, 100, 3, 0], expect: { start: 0, end: 3 } },
      ],
      starter: 'export function visibleRange(scrollTop, rowHeight, viewportHeight, total, overscan) {\n  // your code here\n}\n',
      solution: code`
        export function visibleRange(scrollTop, rowHeight, viewportHeight, total, overscan) {
          const start = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
          const end = Math.min(total, Math.ceil((scrollTop + viewportHeight) / rowHeight) + overscan);
          return { start, end };
        }
      `,
      skills: [SD, 'react-rendering'],
      hints: ['Clamp start at 0 and end at total.'],
      explanation:
        'With fixed row heights, the visible slice is simple arithmetic, so the cost of rendering no longer depends on how much data is loaded. The clamps keep the window inside the list at both ends, and overscan hides the moment between a scroll event and the next render.',
    }),
    fnEx({
      slug: 'render-window',
      title: 'Render only the window',
      prompt:
        'Export `ListWindow(items, start, end, rowHeight)` returning a `div` whose props are `{ style: { paddingTop, paddingBottom } }` with `paddingTop = start * rowHeight` and `paddingBottom = (items.length - end) * rowHeight` (the spacers keep the scrollbar the right size). Its children are, for each item in `items.slice(start, end)`, a `div` with props `{ key: item.id, className: \'row\' }` and child `item.label`.\n\n' +
        ELEMENT_SPEC,
      fn: 'ListWindow',
      cases: [
        {
          args: [[{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' }, { id: 'd', label: 'D' }], 1, 3, 20],
          expect: el('div', { style: { paddingTop: 20, paddingBottom: 20 } }, [el('div', { key: 'b', className: 'row' }, ['B']), el('div', { key: 'c', className: 'row' }, ['C'])]),
        },
        {
          args: [[{ id: 1, label: 'one' }, { id: 2, label: 'two' }], 0, 2, 30],
          expect: el('div', { style: { paddingTop: 0, paddingBottom: 0 } }, [el('div', { key: 1, className: 'row' }, ['one']), el('div', { key: 2, className: 'row' }, ['two'])]),
        },
        { args: [[{ id: 1, label: 'x' }], 1, 1, 10], expect: el('div', { style: { paddingTop: 10, paddingBottom: 0 } }, []) },
      ],
      starter: 'export function ListWindow(items, start, end, rowHeight) {\n  // your code here\n}\n',
      solution: code`
        export function ListWindow(items, start, end, rowHeight) {
          return {
            type: 'div',
            props: { style: { paddingTop: start * rowHeight, paddingBottom: (items.length - end) * rowHeight } },
            children: items.slice(start, end).map((it) => ({ type: 'div', props: { key: it.id, className: 'row' }, children: [it.label] })),
          };
        }
      `,
      skills: [SD, 'react-rendering'],
      hints: ['`slice(start, end)` then `map` to row elements.', 'Spacer heights are rows above and below the window times rowHeight.'],
      explanation:
        'The spacers stand in for every row that is not rendered, so the scrollbar and scroll position behave as if the whole list existed. Stable keys from item ids let React reuse row elements as the window slides, the same keys rule from Rendering Lists applied to a moving slice.',
    }),
    immutEx({
      slug: 'feed-reducer',
      title: 'Challenge: a feed reducer for a flaky network',
      difficulty: 3,
      prompt: code`
        Model a paginated feed with the reducer pattern from Events & Updates (\`todosReducer(todos, action)\`). Export \`feedReducer(state, action)\`. State is \`{ items, cursor, done, status, error }\`; the initial state is \`${JSON.stringify(INITIAL)}\`. Never mutate \`state\`. Actions:

        - \`{ type: 'fetchStart' }\`: if \`done\` is true or \`status\` is already \`'loading'\`, return \`state\` unchanged (no duplicate requests). Otherwise status becomes \`'loading'\` and \`error\` becomes \`null\`.
        - \`{ type: 'fetchSuccess', requestCursor, page: { items, nextCursor } }\`: if \`requestCursor !== state.cursor\`, the response is for an old request (it arrived late or twice), so return \`state\` unchanged. Otherwise append the page items, skipping ids already present (the \`mergePage\` rule), set \`cursor\` to \`nextCursor\`, \`done\` to \`nextCursor === null\`, \`status\` to \`'idle'\` and \`error\` to \`null\`.
        - \`{ type: 'fetchError', message }\`: status \`'error'\`, \`error\` is the message, items kept.
        - \`{ type: 'itemUpdated', item }\`: replace the item with the same \`id\` (new array); if no item has that id, return \`state\` unchanged.
        - \`{ type: 'reset' }\`: return a fresh initial state.
        - any other action: return \`state\` unchanged.
      `,
      fn: 'feedReducer',
      cases: [
        { args: [INITIAL, { type: 'fetchStart' }], expect: { ...INITIAL, status: 'loading' } },
        {
          args: [{ ...INITIAL, status: 'loading' }, { type: 'fetchSuccess', requestCursor: null, page: { items: [{ id: 3 }, { id: 2 }], nextCursor: 'c2' } }],
          expect: { items: [{ id: 3 }, { id: 2 }], cursor: 'c2', done: false, status: 'idle', error: null },
        },
        {
          args: [{ items: [{ id: 3 }, { id: 2 }], cursor: 'c2', done: false, status: 'loading', error: null }, { type: 'fetchSuccess', requestCursor: 'c2', page: { items: [{ id: 2 }, { id: 1 }], nextCursor: null } }],
          expect: { items: [{ id: 3 }, { id: 2 }, { id: 1 }], cursor: null, done: true, status: 'idle', error: null },
        },
        {
          args: [{ items: [{ id: 3 }], cursor: 'c2', done: false, status: 'loading', error: null }, { type: 'fetchSuccess', requestCursor: null, page: { items: [{ id: 3 }], nextCursor: 'c2' } }],
          expect: { items: [{ id: 3 }], cursor: 'c2', done: false, status: 'loading', error: null },
          sameRef: true,
        },
        { args: [{ ...INITIAL, done: true }, { type: 'fetchStart' }], expect: { ...INITIAL, done: true }, sameRef: true },
        { args: [{ ...INITIAL, status: 'loading' }, { type: 'fetchStart' }], expect: { ...INITIAL, status: 'loading' }, sameRef: true },
        {
          args: [{ items: [{ id: 1 }], cursor: 'c1', done: false, status: 'loading', error: null }, { type: 'fetchError', message: 'timeout' }],
          expect: { items: [{ id: 1 }], cursor: 'c1', done: false, status: 'error', error: 'timeout' },
        },
        {
          args: [{ items: [{ id: 1 }], cursor: 'c1', done: false, status: 'error', error: 'timeout' }, { type: 'fetchStart' }],
          expect: { items: [{ id: 1 }], cursor: 'c1', done: false, status: 'loading', error: null },
        },
        {
          args: [{ items: [{ id: 1, t: 'old' }, { id: 2, t: 'b' }], cursor: 'c1', done: false, status: 'idle', error: null }, { type: 'itemUpdated', item: { id: 1, t: 'new' } }],
          expect: { items: [{ id: 1, t: 'new' }, { id: 2, t: 'b' }], cursor: 'c1', done: false, status: 'idle', error: null },
        },
        {
          args: [{ items: [{ id: 1 }], cursor: null, done: true, status: 'idle', error: null }, { type: 'itemUpdated', item: { id: 9 } }],
          expect: { items: [{ id: 1 }], cursor: null, done: true, status: 'idle', error: null },
          sameRef: true,
        },
        { args: [{ items: [{ id: 1 }], cursor: 'c', done: false, status: 'error', error: 'x' }, { type: 'reset' }], expect: INITIAL },
        { args: [{ ...INITIAL, cursor: 'c' }, { type: 'mystery' }], expect: { ...INITIAL, cursor: 'c' }, sameRef: true },
      ],
      starter: 'export function feedReducer(state, action) {\n  // your code here\n}\n',
      solution: code`
        export function feedReducer(state, action) {
          switch (action.type) {
            case 'fetchStart':
              if (state.done || state.status === 'loading') return state;
              return { ...state, status: 'loading', error: null };
            case 'fetchSuccess': {
              if (action.requestCursor !== state.cursor) return state;
              const seen = new Set(state.items.map((it) => it.id));
              const added = [];
              for (const it of action.page.items) {
                if (!seen.has(it.id)) {
                  seen.add(it.id);
                  added.push(it);
                }
              }
              return {
                ...state,
                items: [...state.items, ...added],
                cursor: action.page.nextCursor,
                done: action.page.nextCursor === null,
                status: 'idle',
                error: null,
              };
            }
            case 'fetchError':
              return { ...state, status: 'error', error: action.message };
            case 'itemUpdated':
              if (!state.items.some((it) => it.id === action.item.id)) return state;
              return { ...state, items: state.items.map((it) => (it.id === action.item.id ? action.item : it)) };
            case 'reset':
              return { items: [], cursor: null, done: false, status: 'idle', error: null };
            default:
              return state;
          }
        }
      `,
      skills: [SD, 'immutability'],
      hints: [
        'Use a switch on `action.type`, returning `state` itself for every "ignore" case.',
        'For fetchSuccess, check `requestCursor` against `state.cursor` before anything else, then reuse the mergePage logic.',
        'Return a brand-new object literal for reset, not a shared constant someone could mutate.',
      ],
      explanation:
        'Every network event becomes an action, and one pure function decides the next state, so the tricky cases are explicit and testable: duplicate "load more" clicks are ignored, a late response for an old cursor cannot corrupt the list, overlapping pages are deduped, and errors keep what the user already sees. These are the same races a real feed faces, handled with the reducer and immutable updates this course has practised all along.',
    }),
    writtenEx({
      slug: 'review-product-list',
      title: 'Design review: a product list that will not scale',
      difficulty: 2,
      format: 'pr-review',
      prompt: code`
        A PR adds a product browser to a shop with 50,000 products. The implementation:

        - On mount, it fetches \`GET /api/products?limit=50000\` (about 25 MB of JSON) and renders every product as a \`<li key={index}>\`.
        - Search filters the array in the browser on every keystroke and re-renders the full list.
        - Results are cached in a module-level object under the single key \`'products'\`, forever, including results of searches.
        - There is no loading or error state: the list is just empty until the request finishes, and stays empty if it fails.
        - After an admin edits a product in another tab, the list keeps showing the old price until a full page reload.

        Write a review: what will users and the servers experience, and what should change? Use the techniques from this lesson and course.
      `,
      starter: 'Findings (impact + fix):\n\n1.\n\nWhat to keep:\n\nTests to request:\n\nRecommendation:\n',
      solution: code`
        Request changes.

        1. Fetching all 50,000 products at once: a 25 MB download on every visit is slow on mobile and costly for the servers, and most users look at the first screen. Ask the API for pages (limit 20 to 50) with a cursor, append pages with a dedupe-by-id merge, and show "Load more" or infinite scroll.
        2. Rendering every row: tens of thousands of elements make the first render and every keystroke slow. Window the list (render only visible rows plus overscan, with spacers), and in any case paginate so far fewer rows exist.
        3. key={index}: when search changes the list, rows get matched by position, so row state lands on the wrong products. Use the product id as key.
        4. Search: filtering client-side only works because everything was downloaded. Send the search text to the API (debounced), and include it in the cache key.
        5. Cache key 'products' for everything means a search result can be shown for a different query, and data never refreshes. Build keys from the resource and sorted params (products?page=2&q=lamp), store fetchedAt, treat entries as stale after a short window (stale-while-revalidate), bound the cache size, and invalidate product keys after edits.
        6. No loading or error state: users cannot tell "loading" from "no products" or "failed". Render loading, error-with-retry and empty states, and keep existing items visible while loading the next page.
        7. Stale prices: shorter freshness plus refetch on focus, or invalidation when an update event arrives (an itemUpdated action), keeps prices current.

        Keep: the component structure and the idea of caching.
        Tests: a reducer test for overlapping pages and a late response; a key test showing different searches produce different cache keys; render tests for loading, error, empty and end-of-list states.
      `,
      rubric: [
        { id: 'pagination', label: 'Replaces the single 50,000-row fetch with cursor-based pages merged by id, and explains the download and server cost.' },
        { id: 'render-cost', label: 'Identifies the cost of rendering every row and proposes windowing or pagination to bound the element count.' },
        { id: 'keys', label: 'Flags key={index} as causing misattached row state when the list changes, and requires stable ids.' },
        { id: 'cache-design', label: 'Fixes the single cache key (include sorted params), adds freshness or stale-while-revalidate, a size bound, and invalidation after edits.' },
        { id: 'ui-states', label: 'Requires explicit loading, error (with retry) and empty states, keeping items visible while the next page loads.' },
        { id: 'recommendation', label: 'Gives an explicit recommendation and names concrete tests (reducer races, cache keys, render states).' },
      ],
      skills: [SD, 'caching'],
      hints: ['Estimate what a phone on a slow connection experiences on first visit.', 'Check the cache key against two different searches.'],
      explanation:
        'Front-end decisions have system-wide costs: an unbounded fetch is load on every server and every user\'s connection, a bad cache key shows wrong data, and missing states hide failures. The fixes reuse this course\'s core ideas (stable keys, derived UI states, immutable reducers) together with the system patterns from this lesson: pagination, client caching with invalidation, and windowing.',
    }),
  ]
);
