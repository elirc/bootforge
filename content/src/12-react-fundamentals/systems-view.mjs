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
        'A blank list until they refresh, because stale entries are deleted from the cache',
      ],
      answer: 1,
      skills: [SD, 'caching'],
      hints: ['"Stale while revalidate": show the stale data while revalidating.'],
      explanation:
        'Stale data shown instantly usually beats a spinner, and the background refetch corrects it a moment later. Only a miss (no entry at all) needs the loading state. Fresh entries skip the network completely, which is where the server-side capacity savings come from.',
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
