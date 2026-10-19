// Systems view: the client-side state of a React app treated as one node in a distributed system.
// All "network" and "server" behavior is SIMULATED with plain data and injected clocks.
import { lesson, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { pureFnEx } from './_shared.mjs';

const SD = 'system-design';

export default lesson(
  'systems-view',
  'Systems view: React state at scale',
  `
## Your component state is a replica

Up to now the server has been a black box that \`fetchData\` talks to. In a real product with thousands of users, the
browser is **one node in a distributed system**: the database is the source of truth, and every open tab holds a
**copy** of a slice of it. That copy is a *replica that lags*. Someone else can change the row a second after you
fetched it. Your own write can fail on the way to the server. Two responses can arrive out of order.

Everything you built in this course already maps onto system-design vocabulary:

| What you built here | System-design name |
|---|---|
| The fetch reducer in **Fetching: States, Reducers, and Races** (\`idle/loading/success/error\`) | a replica's sync state machine |
| The latest-request guard (\`latest-guard\`) | rejecting out-of-order (stale) responses |
| \`dedupe-key\` from the same lesson | collapsing duplicate requests before they reach the origin |
| Immutable updates (**Immutable Updates**) and pure reducers (**Reducers**) | replaying a change log deterministically |
| Derived state (**Derived State**) | a *view* computed from confirmed data plus pending writes |

> **Honest label:** every server, network delay, and clock in this lesson is **simulated** with plain objects and
> numbers you pass in (\`now\`, \`t\`). No real requests are made; the logic is exactly what real client caches run.

## Stale-while-revalidate: trade freshness for latency

A client cache entry has an age. Two thresholds classify it:

- **fresh** (age < \`staleAfter\`): show it, do nothing else.
- **stale** (\`staleAfter\` <= age < \`expireAfter\`): show it **immediately** *and* start a background refetch.
- **expired** or **missing**: there is nothing safe to show; show a spinner and fetch.

That middle state is the whole trick: users see *something* at once, and the cache converges a moment later. It is the
same freshness idea as the HTTP \`Cache-Control: max-age, stale-while-revalidate\` headers from **HTTP & REST**, moved
into JavaScript.

### Worked example

\`\`\`js
function freshness(entry, now, { staleAfter, expireAfter }) {
  if (!entry) return 'missing';              // 1. never fetched
  const age = now - entry.fetchedAt;          // 2. how old is our copy?
  if (age < staleAfter) return 'fresh';       // 3. young enough: trust it
  if (age < expireAfter) return 'stale';      // 4. usable, but refresh in background
  return 'expired';                           // 5. too old to show
}
freshness({ fetchedAt: 100 }, 130, { staleAfter: 60, expireAfter: 600 }); // 'fresh'  (age 30)
freshness({ fetchedAt: 100 }, 400, { staleAfter: 60, expireAfter: 600 }); // 'stale'  (age 300)
\`\`\`

Line 2 is the only place time enters, and \`now\` is a **parameter**, not \`Date.now()\`. Injecting the clock keeps the
function pure (the same lesson as **Effects Thinking**: side effects live at the edges) and makes the system testable.

## Optimistic updates are writes before the acknowledgement

When a user clicks "like", waiting 300 ms for the server feels broken. An **optimistic update** shows the result
immediately and keeps the write in a **pending list**. The screen is a projection:

\`\`\`
view = pending.reduce(applyOp, confirmed)
\`\`\`

When the server answers, **reconcile**: on success, replace your guess with the server's authoritative version and drop the
pending op; on failure, just drop the op and the projection "rolls back" by itself. Never roll back by hand-computing an
inverse (\`likes - 1\`), because other ops may have landed in between.

## Common mistakes

- Treating the client copy as the truth: showing stale data forever because nothing ever triggers revalidation.
- Firing one request per component: fifty components that need \`/me\` should share **one** in-flight request.
- Rolling back optimistic writes with inverse arithmetic instead of recomputing from confirmed state.
- Comparing \`Date.now()\` inside reducers: it makes them impure and untestable. Pass the time in.
- Polling every second regardless of tab visibility: at 20,000 open tabs that is 20,000 requests per second for nothing.
`,
  [
    quiz({
      slug: 'quiz-client-is-replica',
      title: 'The client copy in system terms',
      skills: [SD, 'consistency'],
      prompt: 'In system-design terms, what is the data your React app keeps in state after fetching `/todos`?',
      options: [
        'The source of truth: the server should sync from the client',
        'A replica of server data that can lag behind it (eventually consistent)',
        'A strongly consistent mirror, because HTTP is reliable',
        'A write-ahead log that the database replays',
      ],
      answer: 1,
      hints: ['Who else can change the todos after you fetched them?'],
      explanation:
        'The database stays authoritative; the client holds a copy that is correct only as of the moment it was fetched. Other users and failed writes make it drift, so client code needs a convergence strategy (revalidation, reconciliation) exactly like a read replica does.',
    }),
    quiz({
      slug: 'quiz-swr-tradeoff',
      title: 'What stale-while-revalidate buys',
      skills: [SD, 'caching'],
      prompt: 'A cache entry is stale but not expired. Stale-while-revalidate returns the stale value AND starts a refetch. What tradeoff is it making?',
      options: [
        'It gives up a little freshness to get instant responses, then converges in the background',
        'It gives up correctness forever to save bandwidth',
        'It blocks rendering until the fresh value arrives',
        'It avoids network requests entirely',
      ],
      answer: 0,
      hints: ['What does the user see during the refetch?'],
      explanation:
        'The user sees the slightly old value immediately (low latency) and the cache is refreshed a moment later (eventual freshness). That is the same bounded-staleness bargain that read replicas and CDN `stale-while-revalidate` make.',
    }),
    quiz({
      slug: 'quiz-optimistic-rollback',
      title: 'Rolling back an optimistic write',
      skills: [SD, 'consistency'],
      prompt:
        'Two optimistic ops are pending on a post: like (#1) then add-comment (#2). The server rejects #1. What is the correct way to update the screen?',
      options: [
        'Subtract one like from the current view',
        'Reload the whole page',
        'Drop op #1 from the pending list and recompute the view from confirmed data plus the remaining pending ops',
        'Ignore the rejection; the next poll will fix it',
      ],
      answer: 2,
      hints: ['The view is a projection: confirmed state plus pending ops.'],
      explanation:
        'Recomputing from confirmed state plus the surviving pending ops is always correct, no matter how many other ops interleaved. Inverse arithmetic breaks as soon as ops do not commute or the server changed the value in between; ignoring the rejection leaves the user looking at a lie.',
    }),
    quiz({
      slug: 'quiz-thundering-herd',
      title: 'Fifty components, one request',
      skills: [SD, 'caching'],
      prompt:
        'A dashboard mounts 50 widgets that each call `useQuery("/me")` in the same render. With 10,000 users opening the dashboard at 9:00, what should the client data layer do?',
      options: [
        'Send 50 requests per user; the server can scale',
        'Deduplicate by query key so all 50 widgets share one in-flight request',
        'Make each widget wait a random delay before fetching',
        'Store `/me` in localStorage forever',
      ],
      answer: 1,
      hints: ['Recall `dedupe-key` from the fetch lesson.'],
      explanation:
        'Deduplicating by key turns 500,000 requests into 10,000 at the moment of peak load. Random delays only spread the herd out, and caching forever trades the herd for permanently stale data.',
    }),
    outputEx({
      slug: 'output-swr-trace',
      title: 'Predict the output: a freshness timeline',
      skills: [SD, 'caching'],
      code: code`
        function freshness(entry, now, { staleAfter, expireAfter }) {
          if (!entry) return 'missing';
          const age = now - entry.fetchedAt;
          if (age < staleAfter) return 'fresh';
          if (age < expireAfter) return 'stale';
          return 'expired';
        }
        const opts = { staleAfter: 60, expireAfter: 300 };
        const entry = { fetchedAt: 1000 };
        for (const now of [1000, 1059, 1060, 1299, 1300]) {
          console.log(now, freshness(entry, now, opts));
        }
        console.log('none', freshness(undefined, 1000, opts));
      `,
      hints: ['Compute age = now - 1000 for each line; the comparisons are strict `<`.'],
      explanation:
        'Ages are 0, 59, 60, 299 and 300. Strict `<` means age 60 is already stale and age 300 is already expired. Boundary behavior matters at scale: an off-by-one in the threshold shifts when thousands of clients refetch.',
    }),
    outputEx({
      slug: 'output-reconcile-trace',
      title: 'Predict the output: confirmed plus pending',
      skills: [SD, 'reducers'],
      code: code`
        const apply = (n, op) => (op.type === 'like' ? n + 1 : op.type === 'unlike' ? n - 1 : n);
        let confirmed = 10;
        let pending = [{ id: 1, type: 'like' }, { id: 2, type: 'like' }];
        const view = () => pending.reduce(apply, confirmed);
        console.log('optimistic', view());
        // server rejects op 1
        pending = pending.filter((p) => p.id !== 1);
        console.log('after reject', view());
        // server confirms op 2 and reports the true count (someone else liked too)
        pending = pending.filter((p) => p.id !== 2);
        confirmed = 12;
        console.log('after confirm', view());
      `,
      hints: ['The view is always `confirmed` plus whatever is still pending.'],
      explanation:
        'Optimistic view: 10 + 2 = 12. Rejecting op 1 leaves one pending like, so 11. On confirmation the server reports 12 (another user also liked), and the pending list is empty, so the view shows the authoritative 12. No inverse arithmetic was ever needed.',
    }),
    fnEx({
      slug: 'freshness',
      title: 'Classify a cache entry',
      skills: [SD, 'caching'],
      prompt: code`
        Export \`freshness(entry, now, opts)\` returning \`'missing' | 'fresh' | 'stale' | 'expired'\`.
        - \`entry\` is \`null\` (never fetched) or \`{ data, fetchedAt }\`; \`now\` is a number you are given (simulated clock).
        - \`opts = { staleAfter, expireAfter }\`; age = now - fetchedAt.
        - age < staleAfter: fresh; age < expireAfter: stale; otherwise expired.
      `,
      fn: 'freshness',
      cases: [
        { args: [null, 50, { staleAfter: 10, expireAfter: 100 }], expect: 'missing' },
        { args: [{ data: 1, fetchedAt: 40 }, 45, { staleAfter: 10, expireAfter: 100 }], expect: 'fresh' },
        { args: [{ data: 1, fetchedAt: 40 }, 50, { staleAfter: 10, expireAfter: 100 }], expect: 'stale' },
        { args: [{ data: 1, fetchedAt: 40 }, 139, { staleAfter: 10, expireAfter: 100 }], expect: 'stale' },
        { args: [{ data: 1, fetchedAt: 40 }, 140, { staleAfter: 10, expireAfter: 100 }], expect: 'expired' },
        { args: [{ data: null, fetchedAt: 0 }, 0, { staleAfter: 0, expireAfter: 5 }], expect: 'stale' },
      ],
      starter: code`
        export function freshness(entry, now, { staleAfter, expireAfter }) {
          // your code here
        }
      `,
      solution: code`
        export function freshness(entry, now, { staleAfter, expireAfter }) {
          if (!entry) return 'missing';
          const age = now - entry.fetchedAt;
          if (age < staleAfter) return 'fresh';
          if (age < expireAfter) return 'stale';
          return 'expired';
        }
      `,
      hints: ['Handle the missing entry first.', 'Compute the age once, then compare against each threshold with strict `<`.'],
      explanation:
        'Classifying age into bands is the core of every client cache. The clock is injected, so the function is pure and the boundary cases (exactly staleAfter, exactly expireAfter) are testable.',
    }),
    fnEx({
      slug: 'swr-read',
      title: 'Stale-while-revalidate read',
      skills: [SD, 'caching'],
      prompt: code`
        Export \`swrRead(cache, key, now, opts)\` for a cache object \`{ [key]: { data, fetchedAt } }\`.
        Return \`{ data, revalidate, blocking }\`:
        - fresh: \`{ data, revalidate: false, blocking: false }\`
        - stale: \`{ data, revalidate: true, blocking: false }\` (show old data, refetch in background)
        - expired or missing: \`{ data: null, revalidate: true, blocking: true }\` (spinner)
        Thresholds: age < staleAfter is fresh, age < expireAfter is stale (the \`freshness\` rules from the previous exercise).
      `,
      fn: 'swrRead',
      cases: [
        { args: [{ me: { data: 'Ada', fetchedAt: 0 } }, 'me', 5, { staleAfter: 10, expireAfter: 60 }], expect: { data: 'Ada', revalidate: false, blocking: false } },
        { args: [{ me: { data: 'Ada', fetchedAt: 0 } }, 'me', 30, { staleAfter: 10, expireAfter: 60 }], expect: { data: 'Ada', revalidate: true, blocking: false } },
        { args: [{ me: { data: 'Ada', fetchedAt: 0 } }, 'me', 60, { staleAfter: 10, expireAfter: 60 }], expect: { data: null, revalidate: true, blocking: true } },
        { args: [{ me: { data: 'Ada', fetchedAt: 0 } }, 'todos', 1, { staleAfter: 10, expireAfter: 60 }], expect: { data: null, revalidate: true, blocking: true } },
        { args: [{}, 'me', 0, { staleAfter: 10, expireAfter: 60 }], expect: { data: null, revalidate: true, blocking: true } },
      ],
      starter: code`
        export function swrRead(cache, key, now, { staleAfter, expireAfter }) {
          // your code here
        }
      `,
      solution: code`
        export function swrRead(cache, key, now, { staleAfter, expireAfter }) {
          const entry = cache[key];
          if (!entry) return { data: null, revalidate: true, blocking: true };
          const age = now - entry.fetchedAt;
          if (age < staleAfter) return { data: entry.data, revalidate: false, blocking: false };
          if (age < expireAfter) return { data: entry.data, revalidate: true, blocking: false };
          return { data: null, revalidate: true, blocking: true };
        }
      `,
      hints: ['Look up `cache[key]`; missing behaves like expired.', 'Only the stale band returns data AND revalidate: true.'],
      explanation:
        'The return value is a decision record: what to render and whether to hit the network. Separating the decision from the act of fetching keeps the policy pure; a hook would call this and then trigger the request.',
    }),
    pureFnEx({
      slug: 'query-cache-reducer',
      title: 'A query cache reducer with stale-if-error',
      skills: [SD, 'reducers'],
      prompt: code`
        Reuse the fetch reducer from **Fetching: States, Reducers, and Races**, but keyed: a whole cache of queries.
        Export \`queryCache(state, action)\`. \`state\` is \`{ [key]: { data, fetchedAt, inFlight, error } }\`.
        - \`{ type: 'start', key }\`: set \`inFlight: true\` for key (create \`{ data: null, fetchedAt: null, inFlight: true, error: null }\` if new). Keep other fields.
        - \`{ type: 'success', key, data, at }\`: \`{ data, fetchedAt: at, inFlight: false, error: null }\`.
        - \`{ type: 'failure', key, error }\`: \`inFlight: false\`, \`error\` set, **keep the old data and fetchedAt** (stale-if-error: a flaky network should not blank the screen).
        - Unknown actions return the same state. Never mutate \`state\`.
      `,
      fn: 'queryCache',
      cases: [
        { args: [{}, { type: 'start', key: 'me' }], expect: { me: { data: null, fetchedAt: null, inFlight: true, error: null } }, freshRef: 0 },
        {
          args: [{ me: { data: null, fetchedAt: null, inFlight: true, error: null } }, { type: 'success', key: 'me', data: 'Ada', at: 7 }],
          expect: { me: { data: 'Ada', fetchedAt: 7, inFlight: false, error: null } },
        },
        {
          args: [{ me: { data: 'Ada', fetchedAt: 7, inFlight: true, error: null }, t: { data: [], fetchedAt: 1, inFlight: false, error: null } }, { type: 'failure', key: 'me', error: 'timeout' }],
          expect: { me: { data: 'Ada', fetchedAt: 7, inFlight: false, error: 'timeout' }, t: { data: [], fetchedAt: 1, inFlight: false, error: null } },
        },
        {
          args: [{ me: { data: 'Ada', fetchedAt: 7, inFlight: false, error: 'timeout' } }, { type: 'start', key: 'me' }],
          expect: { me: { data: 'Ada', fetchedAt: 7, inFlight: true, error: 'timeout' } },
        },
        { args: [{ me: { data: 1, fetchedAt: 1, inFlight: false, error: null } }, { type: 'noop' }], expect: { me: { data: 1, fetchedAt: 1, inFlight: false, error: null } } },
      ],
      starter: code`
        export function queryCache(state, action) {
          // your code here
          return state;
        }
      `,
      solution: code`
        const EMPTY = { data: null, fetchedAt: null, inFlight: false, error: null };
        export function queryCache(state, action) {
          switch (action.type) {
            case 'start':
              return { ...state, [action.key]: { ...(state[action.key] ?? EMPTY), inFlight: true } };
            case 'success':
              return { ...state, [action.key]: { data: action.data, fetchedAt: action.at, inFlight: false, error: null } };
            case 'failure':
              return { ...state, [action.key]: { ...(state[action.key] ?? EMPTY), inFlight: false, error: action.error } };
            default:
              return state;
          }
        }
      `,
      hints: ['Each case spreads `state` and replaces exactly one key.', 'For failure, spread the old entry so data and fetchedAt survive.'],
      explanation:
        'A keyed reducer is the core of client query caches. Keeping old data on failure is the client-side version of serving stale content when the origin is down: a degraded but useful screen instead of an empty one.',
    }),
    fnEx({
      slug: 'dedupe-requests',
      title: 'Collapse duplicate requests in one render',
      skills: [SD, 'caching'],
      prompt: code`
        In one render pass, components ask for query keys (in order). Some keys already have a request in flight.
        Export \`planRequests(asked, inFlight)\` returning \`{ send, subscribers }\`:
        - \`send\`: keys that need a NEW request: first-seen order, each key once, excluding keys in \`inFlight\`.
        - \`subscribers\`: an object counting how many components asked for each key (in-flight keys included).
        This is the \`dedupe-key\` idea from the fetch lesson applied to a whole page.
      `,
      fn: 'planRequests',
      cases: [
        { args: [['me', 'todos', 'me', 'me'], []], expect: { send: ['me', 'todos'], subscribers: { me: 3, todos: 1 } } },
        { args: [['me', 'todos', 'me'], ['me']], expect: { send: ['todos'], subscribers: { me: 2, todos: 1 } } },
        { args: [[], ['me']], expect: { send: [], subscribers: {} } },
        { args: [['a', 'b', 'c', 'b', 'a'], ['c']], expect: { send: ['a', 'b'], subscribers: { a: 2, b: 2, c: 1 } } },
      ],
      starter: code`
        export function planRequests(asked, inFlight) {
          // your code here
        }
      `,
      solution: code`
        export function planRequests(asked, inFlight) {
          const busy = new Set(inFlight);
          const send = [];
          const subscribers = {};
          for (const key of asked) {
            subscribers[key] = (subscribers[key] ?? 0) + 1;
            if (!busy.has(key)) {
              busy.add(key);
              send.push(key);
            }
          }
          return { send, subscribers };
        }
      `,
      hints: ['A Set of "busy" keys starts with the in-flight ones.', 'When you decide to send a key, add it to the busy set so later duplicates are skipped.'],
      explanation:
        'The busy set is shared between "already in flight" and "just scheduled", so a key is requested at most once per page no matter how many components ask. At peak traffic this one function is the difference between N and N times widget-count origin requests.',
    }),
    pureFnEx({
      slug: 'project-view',
      title: 'Project confirmed data plus pending writes',
      skills: [SD, 'immutability'],
      prompt: code`
        Export \`projectView(confirmed, pending)\`: \`confirmed\` is an array of \`{ id, title, done }\` from the server;
        \`pending\` is an ordered array of optimistic ops:
        - \`{ type: 'add', item }\`: append the item
        - \`{ type: 'toggle', id }\`: flip done on that item (ignore if missing)
        - \`{ type: 'remove', id }\`: drop that item
        Return the array the UI should show. Do not mutate inputs (immutable updates from **Immutable Updates**).
      `,
      fn: 'projectView',
      cases: [
        {
          args: [[{ id: 1, title: 'a', done: false }], [{ type: 'toggle', id: 1 }, { type: 'add', item: { id: 2, title: 'b', done: false } }]],
          expect: [{ id: 1, title: 'a', done: true }, { id: 2, title: 'b', done: false }],
          freshRef: 0,
        },
        {
          args: [[{ id: 1, title: 'a', done: false }, { id: 2, title: 'b', done: true }], [{ type: 'remove', id: 1 }, { type: 'toggle', id: 2 }]],
          expect: [{ id: 2, title: 'b', done: false }],
        },
        { args: [[{ id: 1, title: 'a', done: false }], [{ type: 'toggle', id: 9 }]], expect: [{ id: 1, title: 'a', done: false }] },
        { args: [[{ id: 1, title: 'a', done: false }], []], expect: [{ id: 1, title: 'a', done: false }], freshRef: 0 },
      ],
      starter: code`
        export function projectView(confirmed, pending) {
          // your code here
          return confirmed;
        }
      `,
      solution: code`
        function applyOp(items, op) {
          switch (op.type) {
            case 'add': return [...items, op.item];
            case 'toggle': return items.map((t) => (t.id === op.id ? { ...t, done: !t.done } : t));
            case 'remove': return items.filter((t) => t.id !== op.id);
            default: return items;
          }
        }
        export function projectView(confirmed, pending) {
          return pending.reduce(applyOp, [...confirmed]);
        }
      `,
      hints: ['Write a small reducer `applyOp(items, op)`.', 'Fold it over pending starting from a COPY of confirmed, so even an empty pending list returns a new array.'],
      explanation:
        'The UI is derived state: confirmed data plus a replay of pending ops. Because confirmed is never touched, rollback is free: remove an op and re-project.',
    }),
    pureFnEx({
      slug: 'reconcile-ack',
      title: 'Reconcile a server acknowledgement',
      skills: [SD, 'consistency'],
      prompt: code`
        State is \`{ confirmed: Item[], pending: { opId, op }[] }\`, items are \`{ id, title, done }\`.
        Export \`reconcile(state, ack)\` where \`ack\` is \`{ opId, ok, item? }\`:
        - If \`ok\`: remove that opId from pending and **upsert the server's \`item\`** into confirmed by id (replace if present, else append). The server's copy wins over your guess.
        - If not ok: remove that opId from pending; confirmed is unchanged (the projection rolls back by itself).
        - An unknown opId (already handled, or a duplicate ack) returns the same \`state\` unchanged.
        Return a new state; never mutate.
      `,
      fn: 'reconcile',
      cases: [
        {
          args: [{ confirmed: [{ id: 1, title: 'a', done: false }], pending: [{ opId: 'x', op: { type: 'toggle', id: 1 } }] }, { opId: 'x', ok: true, item: { id: 1, title: 'a', done: true } }],
          expect: { confirmed: [{ id: 1, title: 'a', done: true }], pending: [] },
          freshRef: 0,
        },
        {
          args: [{ confirmed: [], pending: [{ opId: 'y', op: { type: 'add', item: { id: 'tmp', title: 'b', done: false } } }] }, { opId: 'y', ok: true, item: { id: 42, title: 'b', done: false } }],
          expect: { confirmed: [{ id: 42, title: 'b', done: false }], pending: [] },
        },
        {
          args: [{ confirmed: [{ id: 1, title: 'a', done: false }], pending: [{ opId: 'x', op: { type: 'toggle', id: 1 } }, { opId: 'z', op: { type: 'remove', id: 1 } }] }, { opId: 'x', ok: false }],
          expect: { confirmed: [{ id: 1, title: 'a', done: false }], pending: [{ opId: 'z', op: { type: 'remove', id: 1 } }] },
        },
        {
          args: [{ confirmed: [{ id: 1, title: 'a', done: false }], pending: [] }, { opId: 'x', ok: true, item: { id: 1, title: 'a', done: true } }],
          expect: { confirmed: [{ id: 1, title: 'a', done: false }], pending: [] },
        },
      ],
      starter: code`
        export function reconcile(state, ack) {
          // your code here
          return state;
        }
      `,
      solution: code`
        export function reconcile(state, ack) {
          if (!state.pending.some((p) => p.opId === ack.opId)) return state;
          const pending = state.pending.filter((p) => p.opId !== ack.opId);
          if (!ack.ok) return { confirmed: state.confirmed, pending };
          const exists = state.confirmed.some((t) => t.id === ack.item.id);
          const confirmed = exists
            ? state.confirmed.map((t) => (t.id === ack.item.id ? ack.item : t))
            : [...state.confirmed, ack.item];
          return { confirmed, pending };
        }
      `,
      hints: ['Check for an unknown opId first and return early.', 'Upsert: map-replace when the id exists, otherwise append.'],
      explanation:
        'Acknowledgements can be duplicated or arrive after a retry, so an unknown opId must be a no-op: the client version of an idempotent consumer. On success the server item replaces the guess, which also swaps temporary client ids for real ones.',
    }),
    fnEx({
      slug: 'merge-by-version',
      title: 'Merge a server push by version',
      skills: [SD, 'consistency'],
      prompt: code`
        Real-time pushes and refetch responses can arrive out of order (the race from the fetch lesson, now across many records).
        Every record carries a server-assigned \`version\` number that only increases.
        Export \`mergeByVersion(local, incoming)\`: both are arrays of \`{ id, version, ... }\`.
        Return an array with one record per id: the record with the **higher** version wins; on a tie keep the local one.
        Order: local ids first in their order, then new ids from incoming in their order.
      `,
      fn: 'mergeByVersion',
      cases: [
        {
          args: [[{ id: 1, version: 3, v: 'old' }], [{ id: 1, version: 4, v: 'new' }]],
          expect: [{ id: 1, version: 4, v: 'new' }],
        },
        {
          args: [[{ id: 1, version: 5, v: 'mine' }], [{ id: 1, version: 4, v: 'late' }]],
          expect: [{ id: 1, version: 5, v: 'mine' }],
        },
        {
          args: [[{ id: 1, version: 2, v: 'L' }, { id: 2, version: 1, v: 'x' }], [{ id: 3, version: 1, v: 'n' }, { id: 1, version: 2, v: 'R' }]],
          expect: [{ id: 1, version: 2, v: 'L' }, { id: 2, version: 1, v: 'x' }, { id: 3, version: 1, v: 'n' }],
        },
        { args: [[], [{ id: 'a', version: 1 }]], expect: [{ id: 'a', version: 1 }] },
      ],
      starter: code`
        export function mergeByVersion(local, incoming) {
          // your code here
        }
      `,
      solution: code`
        export function mergeByVersion(local, incoming) {
          const byId = new Map(local.map((r) => [r.id, r]));
          for (const r of incoming) {
            const cur = byId.get(r.id);
            if (!cur || r.version > cur.version) byId.set(r.id, r);
          }
          return [...byId.values()];
        }
      `,
      hints: ['A Map keeps insertion order and setting an existing key keeps its position.', 'Replace only when incoming.version is strictly greater.'],
      explanation:
        'Version numbers make out-of-order delivery harmless: an old message can never overwrite a newer one. This is how replicas apply change streams safely, and it is why servers should return a version or updatedAt with every record.',
    }),
    pureFnEx({
      slug: 'invalidate-by-tag',
      title: 'Invalidate cached queries by tag',
      skills: [SD, 'caching'],
      prompt: code`
        After a mutation succeeds, cached queries that might include the changed data must be marked stale.
        Each cache entry is \`{ data, tags, stale }\`. Export \`invalidate(cache, tags)\` returning a NEW cache where
        every entry whose \`tags\` contains ANY of the given tags has \`stale: true\`. Other entries are returned unchanged
        (same object reference is fine). Do not mutate the input.
      `,
      fn: 'invalidate',
      cases: [
        {
          args: [{ 'todos?page=1': { data: [1], tags: ['todos'], stale: false }, me: { data: 'Ada', tags: ['user:1'], stale: false } }, ['todos']],
          expect: { 'todos?page=1': { data: [1], tags: ['todos'], stale: true }, me: { data: 'Ada', tags: ['user:1'], stale: false } },
          freshRef: 0,
        },
        {
          args: [{ a: { data: 1, tags: ['todo:5', 'todos'], stale: false }, b: { data: 2, tags: ['todo:6'], stale: false } }, ['todo:6', 'todo:5']],
          expect: { a: { data: 1, tags: ['todo:5', 'todos'], stale: true }, b: { data: 2, tags: ['todo:6'], stale: true } },
        },
        { args: [{ a: { data: 1, tags: [], stale: false } }, ['x']], expect: { a: { data: 1, tags: [], stale: false } } },
      ],
      starter: code`
        export function invalidate(cache, tags) {
          // your code here
          return cache;
        }
      `,
      solution: code`
        export function invalidate(cache, tags) {
          const hit = new Set(tags);
          const out = {};
          for (const [key, entry] of Object.entries(cache)) {
            out[key] = entry.tags.some((t) => hit.has(t)) ? { ...entry, stale: true } : entry;
          }
          return out;
        }
      `,
      hints: ['Build a new object; copy each entry.', 'Only the matching entries need a spread with `stale: true`.'],
      explanation:
        'Tag-based invalidation decouples writers from readers: a mutation does not need to know every query key that shows todos, only the tag. Marking entries stale (instead of deleting them) keeps the stale-while-revalidate behavior: old data shows while the refetch runs.',
    }),
    fnEx({
      slug: 'poll-interval',
      title: 'Adaptive polling interval',
      skills: [SD, 'reliability'],
      prompt: code`
        Polling has a cost multiplied by every open tab. Export \`pollInterval(unchanged, hidden, opts)\` with
        \`opts = { base, max }\` (milliseconds):
        - If the tab is \`hidden\`, return \`max\` (background tabs poll rarely).
        - Otherwise double the base for each consecutive poll that returned unchanged data: \`base * 2 ** unchanged\`, capped at \`max\`.
      `,
      fn: 'pollInterval',
      cases: [
        { args: [0, false, { base: 1000, max: 30000 }], expect: 1000 },
        { args: [3, false, { base: 1000, max: 30000 }], expect: 8000 },
        { args: [5, false, { base: 1000, max: 30000 }], expect: 30000 },
        { args: [0, true, { base: 1000, max: 30000 }], expect: 30000 },
        { args: [1, false, { base: 500, max: 600 }], expect: 600 },
      ],
      starter: code`
        export function pollInterval(unchanged, hidden, { base, max }) {
          // your code here
        }
      `,
      solution: code`
        export function pollInterval(unchanged, hidden, { base, max }) {
          if (hidden) return max;
          return Math.min(max, base * 2 ** unchanged);
        }
      `,
      hints: ['Check `hidden` first.', '`Math.min(max, base * 2 ** unchanged)`.'],
      explanation:
        'With 20,000 tabs, a fixed 1 s poll is 20,000 requests per second. Backing off when nothing changes, and slowing hidden tabs to the maximum, cuts that by an order of magnitude with no visible cost to users, the same exponential backoff idea used for retries in Asynchronous JavaScript.',
    }),
    writtenEx({
      slug: 'review-live-likes',
      title: 'Design review: live like counts',
      format: 'pr-review',
      difficulty: 2,
      skills: [SD, 'consistency'],
      prompt: code`
        A teammate proposes this design for the like button on a social feed (about 20,000 concurrently open tabs at peak):

        1. On click, the component does \`setLikes(likes + 1)\` immediately and POSTs \`/posts/:id/like\`.
        2. If the POST fails, it does \`setLikes(likes - 1)\`.
        3. To keep counts live, every \`<Post>\` polls \`GET /posts/:id\` every 1 second, even in background tabs.
        4. Each poll response is written straight into state with \`setLikes(response.likes)\`.
        5. A feed page shows 30 posts.

        Write a review: what breaks at scale or under a flaky network, and what you would change. Name the specific
        techniques from this course (optimistic projection, reconciliation, versions, dedupe, backoff) where they apply.
      `,
      starter: 'Load estimate:\n\nCorrectness problems:\n\nProposed design:\n\nWhat I would test:\n',
      solution: code`
        Load: 20,000 tabs x 30 posts x 1 request/second = 600,000 requests per second just for polling, most returning unchanged data.
        That is the dominant cost of the feature. Batch it into one feed-level request (or a push channel), dedupe by key, poll adaptively
        with exponential backoff when nothing changes, and slow hidden tabs to a long interval.
        Correctness: setLikes(likes + 1) captures a stale likes value (the closure problem from useState semantics), and the rollback
        likes - 1 is inverse arithmetic: if a poll landed in between, it subtracts from the server's number and shows a wrong count.
        Poll responses can also arrive out of order or overwrite a pending optimistic like, so the count flickers back.
        Fix: keep confirmed state plus a pending-ops list and render the projection; on ack, drop the op and take the server's
        value; on failure, drop the op. Have the server return a version and ignore responses with an older version than the one held.
        Tests: a failed POST after an intervening poll still shows the server count; an out-of-order poll does not regress the count;
        a duplicate ack is a no-op; hidden tabs use the max interval.
      `,
      rubric: [
        { id: 'load-math', label: 'Estimates the polling load (about 600,000 requests per second) and proposes batching, dedupe, adaptive or hidden-tab backoff, or push.' },
        { id: 'inverse-rollback', label: 'Explains why rolling back with likes - 1 is wrong when other updates interleave, and replaces it with confirmed state plus pending ops.' },
        { id: 'stale-closure', label: 'Points out that setLikes(likes + 1) uses a captured value and should use an updater or the projection.' },
        { id: 'ordering', label: 'Handles out-of-order poll responses and optimistic ops being overwritten, for example with versions or ignoring older responses.' },
        { id: 'tests', label: 'Names concrete tests for failure-after-poll, out-of-order responses, and duplicate acknowledgements.' },
      ],
      hints: ['Multiply it out: tabs x posts x polls per second.', 'What does `likes - 1` subtract from if a poll changed `likes` in between?'],
      explanation:
        'At scale a small per-component choice is multiplied by every tab and every item on the page. The correctness problems are the same race and stale-closure issues from this course, now amplified by a network that reorders and drops messages. Treating the client as a replica with a pending-ops log and versioned merges fixes both.',
    }),
    fnEx({
      slug: 'plan-fetches',
      title: 'How many requests reach the origin?',
      skills: [SD, 'caching'],
      prompt: code`
        Capacity question: given a stream of component reads, which ones actually send a network request?
        Export \`planFetches(reads, opts)\`. \`reads\` is an array of \`{ t, key }\` sorted by \`t\`; \`opts = { staleAfter, latency }\`.
        Simulate one client cache:
        - A request sent at time \`t\` completes at \`t + latency\`; from then the key has data with \`fetchedAt = t + latency\`.
        - Before handling a read at time \`t\`, complete every in-flight request with completion time <= t.
        - A read sends a request when the key has **no in-flight request** AND (it has no data OR \`t - fetchedAt >= staleAfter\`).
        Return the reads that sent a request, as \`{ t, key }\` objects in order.
      `,
      fn: 'planFetches',
      cases: [
        {
          args: [[{ t: 0, key: 'me' }, { t: 1, key: 'me' }, { t: 5, key: 'me' }, { t: 20, key: 'me' }], { staleAfter: 10, latency: 3 }],
          expect: [{ t: 0, key: 'me' }, { t: 20, key: 'me' }],
        },
        {
          args: [[{ t: 0, key: 'a' }, { t: 0, key: 'b' }, { t: 2, key: 'a' }, { t: 13, key: 'a' }, { t: 14, key: 'b' }], { staleAfter: 10, latency: 4 }],
          expect: [{ t: 0, key: 'a' }, { t: 0, key: 'b' }, { t: 14, key: 'b' }],
        },
        {
          args: [[{ t: 0, key: 'x' }, { t: 5, key: 'x' }, { t: 5, key: 'x' }, { t: 6, key: 'x' }], { staleAfter: 0, latency: 5 }],
          expect: [{ t: 0, key: 'x' }, { t: 5, key: 'x' }],
        },
        { args: [[], { staleAfter: 10, latency: 1 }], expect: [] },
      ],
      starter: code`
        export function planFetches(reads, { staleAfter, latency }) {
          // your code here
        }
      `,
      solution: code`
        export function planFetches(reads, { staleAfter, latency }) {
          const state = new Map(); // key -> { fetchedAt, doneAt }
          const sent = [];
          for (const { t, key } of reads) {
            const s = state.get(key) ?? { fetchedAt: null, doneAt: null };
            if (s.doneAt !== null && s.doneAt <= t) {
              s.fetchedAt = s.doneAt;
              s.doneAt = null;
            }
            const stale = s.fetchedAt === null || t - s.fetchedAt >= staleAfter;
            if (s.doneAt === null && stale) {
              s.doneAt = t + latency;
              sent.push({ t, key });
            }
            state.set(key, s);
          }
          return sent;
        }
      `,
      hints: [
        'Per key, track `fetchedAt` and the completion time of an in-flight request (or null).',
        'At each read: first complete the in-flight request if its time has come, then decide.',
        'Case 1: the t=0 request completes at 3, so data is fresh until 13; t=20 is stale again.',
      ],
      explanation:
        'This is the dedupe and freshness logic seen from the server side: only two of four reads reach the origin in the first case. Multiplying reads per user by users and dividing by what this function sends is exactly the back-of-envelope capacity estimate a backend team needs.',
    }),
    fnEx({
      slug: 'client-timeline-challenge',
      title: 'Challenge: simulate a client cache with optimistic writes',
      difficulty: 3,
      skills: [SD, 'consistency'],
      prompt: code`
        Combine this lesson: freshness, dedupe, stale-if-error, and optimistic overrides with reconciliation.
        Export \`simulateClient(events, opts)\` with \`opts = { staleAfter }\`. Events are sorted by \`t\`. Per key keep
        \`data\` (initially null), \`fetchedAt\` (initially null), \`inFlight\` (false), and an optional optimistic \`override = { opId, data }\`.

        - \`{ t, type: 'read', key }\`: shown = override ? override.data : data. The entry is stale when fetchedAt is null or
          \`t - fetchedAt >= staleAfter\`. \`fetch\` is true when it is stale AND not inFlight; then set inFlight = true.
          **Log** \`{ t, key, data: shown, fetch }\`.
        - \`{ t, type: 'response', key, data }\`: data = data, fetchedAt = t, inFlight = false.
        - \`{ t, type: 'error', key }\`: inFlight = false; keep data and fetchedAt (stale-if-error).
        - \`{ t, type: 'optimistic', key, opId, data }\`: override = { opId, data } (a newer optimistic write replaces an older one).
        - \`{ t, type: 'ack', key, opId, ok, data }\`: if ok, data = ack.data and fetchedAt = t (the server's answer is fresh).
          In both cases, remove the override **only if** its opId equals ack.opId (an ack for a superseded op must not erase the newer guess).

        Return the log (reads only).
      `,
      fn: 'simulateClient',
      cases: [
        {
          args: [
            [
              { t: 0, type: 'read', key: 'p' },
              { t: 1, type: 'read', key: 'p' },
              { t: 3, type: 'response', key: 'p', data: 10 },
              { t: 4, type: 'read', key: 'p' },
              { t: 20, type: 'read', key: 'p' },
              { t: 21, type: 'error', key: 'p' },
              { t: 22, type: 'read', key: 'p' },
            ],
            { staleAfter: 10 },
          ],
          expect: [
            { t: 0, key: 'p', data: null, fetch: true },
            { t: 1, key: 'p', data: null, fetch: false },
            { t: 4, key: 'p', data: 10, fetch: false },
            { t: 20, key: 'p', data: 10, fetch: true },
            { t: 22, key: 'p', data: 10, fetch: true },
          ],
        },
        {
          args: [
            [
              { t: 0, type: 'response', key: 'likes', data: 5 },
              { t: 1, type: 'optimistic', key: 'likes', opId: 'a', data: 6 },
              { t: 2, type: 'read', key: 'likes' },
              { t: 3, type: 'ack', key: 'likes', opId: 'a', ok: false },
              { t: 4, type: 'read', key: 'likes' },
              { t: 5, type: 'optimistic', key: 'likes', opId: 'b', data: 6 },
              { t: 6, type: 'ack', key: 'likes', opId: 'b', ok: true, data: 7 },
              { t: 7, type: 'read', key: 'likes' },
            ],
            { staleAfter: 100 },
          ],
          expect: [
            { t: 2, key: 'likes', data: 6, fetch: false },
            { t: 4, key: 'likes', data: 5, fetch: false },
            { t: 7, key: 'likes', data: 7, fetch: false },
          ],
        },
        {
          args: [
            [
              { t: 0, type: 'response', key: 'n', data: 1 },
              { t: 1, type: 'optimistic', key: 'n', opId: 'a', data: 2 },
              { t: 2, type: 'optimistic', key: 'n', opId: 'b', data: 3 },
              { t: 3, type: 'ack', key: 'n', opId: 'a', ok: true, data: 2 },
              { t: 4, type: 'read', key: 'n' },
              { t: 5, type: 'ack', key: 'n', opId: 'b', ok: true, data: 3 },
              { t: 6, type: 'read', key: 'n' },
              { t: 6, type: 'read', key: 'm' },
              { t: 9, type: 'read', key: 'n' },
            ],
            { staleAfter: 4 },
          ],
          expect: [
            { t: 4, key: 'n', data: 3, fetch: false },
            { t: 6, key: 'n', data: 3, fetch: false },
            { t: 6, key: 'm', data: null, fetch: true },
            { t: 9, key: 'n', data: 3, fetch: true },
          ],
        },
        { args: [[], { staleAfter: 1 }], expect: [] },
      ],
      starter: code`
        export function simulateClient(events, { staleAfter }) {
          const log = [];
          // keep per-key state in a Map
          // your code here
          return log;
        }
      `,
      solution: code`
        export function simulateClient(events, { staleAfter }) {
          const keys = new Map();
          const get = (k) => {
            if (!keys.has(k)) keys.set(k, { data: null, fetchedAt: null, inFlight: false, override: null });
            return keys.get(k);
          };
          const log = [];
          for (const e of events) {
            const s = get(e.key);
            switch (e.type) {
              case 'read': {
                const shown = s.override ? s.override.data : s.data;
                const stale = s.fetchedAt === null || e.t - s.fetchedAt >= staleAfter;
                const fetch = stale && !s.inFlight;
                if (fetch) s.inFlight = true;
                log.push({ t: e.t, key: e.key, data: shown, fetch });
                break;
              }
              case 'response':
                s.data = e.data;
                s.fetchedAt = e.t;
                s.inFlight = false;
                break;
              case 'error':
                s.inFlight = false;
                break;
              case 'optimistic':
                s.override = { opId: e.opId, data: e.data };
                break;
              case 'ack':
                if (e.ok) {
                  s.data = e.data;
                  s.fetchedAt = e.t;
                }
                if (s.override && s.override.opId === e.opId) s.override = null;
                break;
            }
          }
          return log;
        }
      `,
      hints: [
        'Keep one state object per key, created lazily with data null, fetchedAt null, inFlight false, override null.',
        'Only `read` events write to the log; compute `shown` before deciding whether to fetch.',
        'In case 3 the ack for op a must NOT clear op b\'s override, so the t=4 read still shows 3.',
      ],
      explanation:
        'This is a miniature of what client query libraries do: a keyed replica with freshness bands, single-flight fetching, stale-if-error, and an optimistic layer that only the matching acknowledgement can remove. Each rule maps to a system-design idea: bounded staleness, request collapsing, graceful degradation, and idempotent, order-aware reconciliation.',
    }),
  ]
);
