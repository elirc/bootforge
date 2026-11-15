import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole Client State & Data Fetching course, reviewed through six teaching methods.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from this course. **Answer it in your head, or out loud, before you flip.** Pulling the answer out of memory is the practice; rereading builds much weaker memories.

After flipping, rate yourself honestly:

- **Again**: you could not produce the answer, or it was wrong. The card comes back soon.
- **Got it**: you produced it with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *What is the difference between "stale" and "invalid" in a query cache?*

1. Commit to an answer first, for example: "stale means old, invalid means wrong".
2. Flip: stale means the data is older than \`staleTime\` and should be revalidated, but is still shown. Invalidation is you *telling* the cache that matching entries changed, which marks them stale immediately and refetches the active ones.
3. Your answer captured the idea that stale data is still usable, but missed that invalidation also triggers refetches. That is a partial answer, so press **Again**. Seeing the gap is what makes the card stick next time.

### Common mistakes

- Flipping immediately. Without a committed answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Skipping the explanation after a miss. The explanation is where the correction happens.
`, [
  flashcard({ slug: 'card-server-state', front: 'What makes server state different from client state?', back: 'The app only holds a **copy** of server state, owned by a database it does not control, so the copy can go stale at any moment. It needs caching, refetching, and invalidation; client state only needs careful updates.', explanation: 'This distinction decides the tool: a server cache for remote data, a store or local variable for data the browser owns.' }),
  flashcard({ slug: 'card-colocation', front: 'Where should state shared by two components live?', back: 'In their **closest common ancestor** (or a store if many distant components need it), and no higher.', explanation: 'Lifting only as far as needed keeps one source of truth without making unrelated components depend on the state.' }),
  flashcard({ slug: 'card-normalized', front: 'What two parts make up a normalized entity table, and what does each do?', back: '`byId` maps ids to entities for instant lookup; `allIds` keeps the display order. Other entities refer to it by id instead of embedding copies.', explanation: 'Storing each entity once means one update reaches every view that shows it.' }),
  flashcard({ slug: 'card-store-api', front: 'What are the three methods of a minimal store?', back: '`getState()` reads, `dispatch(action)` computes the next state with the reducer and notifies, and `subscribe(listener)` registers a listener and returns an unsubscribe function.', explanation: 'Every state library elaborates on this shape.' }),
  flashcard({ slug: 'card-next-vs-dispatch', front: 'Inside middleware, when do you call `next(action)` and when `api.dispatch(action)`?', back: '`next(action)` passes the **same** action down the chain. `api.dispatch(newAction)` starts a **new** action from the top of the chain. Calling `api.dispatch` with the same action loops forever.', explanation: 'The distinction is between continuing the current action and starting another one.' }),
  flashcard({ slug: 'card-memo-selector', front: 'When does a memoized selector rerun its combiner?', back: 'Only when at least one input selector returns a different reference (`Object.is`) than on the previous call. Otherwise it returns the cached result, the same object.', explanation: 'Immutable updates guarantee changed data gets a new reference, so the cheap check is reliable.' }),
  flashcard({ slug: 'card-swr', front: 'What does stale-while-revalidate do on a read of stale data?', back: 'Returns the stale data immediately and starts a background refetch. When the new data arrives, the cache updates and subscribers re-render.', explanation: 'Users see something instantly instead of a spinner, and the screen corrects itself a moment later.' }),
  flashcard({ slug: 'card-invalidate', front: 'What two things does `invalidateQueries(["todos"])` do?', back: 'It marks every entry whose key starts with `["todos"]` as stale, and refetches the matching entries that are **active** (have observers). Inactive ones refetch the next time they are read.', explanation: 'Mark broadly, refetch narrowly: correct screens without wasted requests.' }),
  flashcard({ slug: 'card-optimistic-steps', front: 'List the four steps of an optimistic update in order.', back: '1. Snapshot the current value. 2. Apply the expected change. 3. Send the request. 4. Settle: replace with the server result on success, restore the snapshot on failure.', explanation: 'Taking the snapshot first is what makes a correct rollback possible.' }),
  flashcard({ slug: 'card-cursor-vs-offset', front: 'Why does cursor pagination avoid repeated items when new rows are inserted?', back: 'A cursor names a position ("after this item"), while an offset counts rows. Inserting rows above shifts every offset, but the item a cursor points to stays the same.', explanation: 'Offsets repeat the last item of the previous page after an insert at the top; cursors continue exactly where you left off.' }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. You put them in order. It isolates **structure**: what must happen first, what goes inside a block, and when to return. In state code, order is often the whole point: snapshot before applying, compute before notifying, guard before fetching.

Some problems include **distractors**: plausible lines that do not belong. Leave them out.

### Worked example

Goal: a store's \`dispatch\`. Scrambled:

\`\`\`js
  return action;
  for (const l of [...listeners]) l();
dispatch(action) {
  state = reducer(state, action);
}
\`\`\`

Reasoning: the method header comes first and the brace last. The new state must exist before anyone is told, so the reducer line comes before the listener loop. The return value is the action, given back at the end. If a distractor like \`for (const l of listeners) l(state)\` appeared, you would leave it out: listeners take no arguments and the live set is unsafe to loop.

### Common mistakes

- Notifying, logging, or saving before the state has changed.
- Ignoring indentation. Deeper lines live inside blocks.
- Putting cleanup outside \`finally\`, where an error would skip it.
`, [
  parsonsEx({
    slug: 'parsons-lab-subscribe', title: 'subscribe with cleanup', difficulty: 1,
    prompt: 'Arrange the lines into a store\'s `subscribe` method, which registers a listener and returns a function that removes it.',
    lines: ['subscribe(listener) {', '  listeners.add(listener);', '  return () => {', '    listeners.delete(listener);', '  };', '},'],
    distractors: ['    listeners.clear();'],
    hints: ['The cleanup removes only this listener.'],
    explanation: 'The listener is added, and the returned closure remembers which listener to remove. `clear()` (the distractor) would silence every other subscriber too.',
    skills: ['state-management', 'closures'],
  }),
  parsonsEx({
    slug: 'parsons-lab-normalize', title: 'Normalize a list',
    prompt: 'Arrange the lines into `normalize(list)`, returning `{ byId, allIds }` with no duplicate ids in `allIds`.',
    lines: ['function normalize(list) {', '  const table = { byId: {}, allIds: [] };', '  for (const item of list) {', '    if (!(item.id in table.byId)) table.allIds.push(item.id);', '    table.byId[item.id] = item;', '  }', '  return table;', '}'],
    distractors: ['    table.allIds.push(item.id);'],
    hints: ['The duplicate check reads `byId`, so it must run before the item is stored.'],
    explanation: 'Checking `byId` before storing the item tells you whether the id is new. Storing first would make every id look already present. The unconditional push (the distractor) would duplicate repeated ids.',
    skills: ['state-management', 'data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-lab-logger', title: 'A logging middleware',
    prompt: 'Arrange the lines into a middleware that records each action type with the state before and after it.',
    lines: ['const logger = (log) => (api) => (next) => (action) => {', '  const prev = api.getState();', '  const result = next(action);', '  log.push({ type: action.type, prev, next: api.getState() });', '  return result;', '};'],
    distractors: ['  const result = api.dispatch(action);'],
    hints: ['Which call passes the same action along without re-entering this middleware?'],
    explanation: 'The previous state is read before the action is passed on, the next state after. `api.dispatch(action)` (the distractor) would send the action through the whole chain again, including this logger, forever.',
    skills: ['higher-order-functions'],
  }),
  parsonsEx({
    slug: 'parsons-lab-subscribe-selector', title: 'Notify only on change',
    prompt: 'Arrange the lines into `subscribeSelector`, which calls `onChange(next, prev)` only when the selected value changes.',
    lines: ['function subscribeSelector(store, selector, onChange) {', '  let current = selector(store.getState());', '  return store.subscribe(() => {', '    const next = selector(store.getState());', '    if (Object.is(next, current)) return;', '    const prev = current;', '    current = next;', '    onChange(next, prev);', '  });', '}'],
    hints: ['`prev` must be saved before `current` is overwritten.'],
    explanation: 'The initial value is computed at subscribe time. On each notification the new value is compared; on a change, the old value is saved in `prev` before `current` moves forward, then the callback runs with both.',
    skills: ['state-management'],
  }),
  parsonsEx({
    slug: 'parsons-lab-query-cache', title: 'Fresh or fetch',
    prompt: 'Arrange the lines into `fetchQuery`, which returns fresh cached data or fetches and stores new data.',
    lines: ['async function fetchQuery(key, fn) {', '  const id = hashKey(key);', '  const entry = cache.get(id);', '  if (entry && now() - entry.updatedAt < staleTime) return entry.data;', '  const data = await fn();', '  cache.set(id, { data, updatedAt: now() });', '  return data;', '}'],
    distractors: ['  cache.set(id, { data, updatedAt: entry.updatedAt });'],
    hints: ['When did this data arrive?'],
    explanation: 'The key is hashed, the entry looked up, and fresh data returned early. Otherwise the fetch runs and its result is stored with the time it arrived. Reusing the old `updatedAt` (the distractor) would make brand-new data look old, and would crash when there was no entry.',
    skills: ['caching', 'async-control-flow'],
  }),
  parsonsEx({
    slug: 'parsons-lab-optimistic', title: 'Optimistic rename',
    prompt: 'Arrange the lines into `rename`, which shows the new name immediately and rolls back if saving fails.',
    lines: ['async function rename(cache, api, id, name) {', '  const before = cache.get(id);', '  cache.set(id, { ...before, name });', '  try {', '    cache.set(id, await api.save(id, { name }));', '  } catch (err) {', '    cache.set(id, before);', '    throw err;', '  }', '}'],
    distractors: ['  const before = { ...cache.get(id), name };'],
    hints: ['The snapshot must hold the value from before the change.'],
    explanation: 'Snapshot, apply, send, settle. The distractor builds the snapshot with the new name already in it, so a rollback would keep the failed rename.',
    skills: ['state-management', 'error-handling'],
  }),
]);

const fillIn = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

A fill-in problem shows almost-finished code with a few blanks. Each blank is **one decision**: an operator, a method name, a property, a keyword. It is a fast way to drill the details that make state code correct, such as which comparison detects a change, or which key holds the timestamp.

Read the whole snippet and its comments first, then decide what each blank must be for the code to do what the comments say.

### Worked example

\`\`\`js
const age = now() - entry.___;
if (age ___ staleTime) return entry.data; // fresh
\`\`\`

- The first blank is the entry's timestamp: \`updatedAt\`.
- The second compares the age with the threshold. Data is fresh while it is younger than \`staleTime\`, so the operator is \`<\`. Using \`<=\` would keep data fresh for one extra millisecond, a small difference, but the exercises follow the course's convention: stale when \`age >= staleTime\`.

Some blanks are prose (\`mode: 'text'\`). Those test vocabulary, such as the name of a pattern, and ignore capitalization.

### Common mistakes

- Filling a blank without reading the comment that says what the line must do.
- Writing a whole expression where one token is asked for.
- Mixing up \`===\` (same reference) with "looks equal".
`, [
  fillEx({
    slug: 'fill-lab-url-state', title: 'Read the page from the URL', difficulty: 1,
    prompt: 'Complete the code so the page number comes from the query string, as a number, defaulting to 1.',
    template: "const params = new ___(location.search);\nconst raw = params.get('page');        // a string, or null when missing\nconst page = raw === ___ ? 1 : Number(raw);",
    blanks: [['URLSearchParams'], ['null']],
    hints: ['Which built-in parses query strings?'],
    explanation: '`URLSearchParams` parses the query string, and `get` returns `null` for a missing parameter. Everything in a URL is a string, so the page is converted with `Number`.',
  }),
  fillEx({
    slug: 'fill-lab-entity-update', title: 'Update one entity',
    prompt: 'Complete the immutable update so only entity `id` gets a new object.',
    template: 'return {\n  ...table,\n  byId: { ...table.byId, [___]: { ...table.byId[id], ...___ } },\n};',
    blanks: [['id'], ['changes']],
    hints: ['The computed key is the entity\'s id.'],
    explanation: 'The table and its `byId` map are copied, and only the entity under `[id]` is rebuilt with the changes merged in. Every other entity keeps its reference.',
    skills: ['immutability'],
  }),
  fillEx({
    slug: 'fill-lab-reducer-name', title: 'Name the pieces', mode: 'text', difficulty: 1,
    prompt: 'Fill in the names of the store concepts.',
    template: 'A pure function (state, action) => nextState is called a ___. A function a store calls after every dispatch is called a ___.',
    blanks: [['reducer'], ['listener', 'subscriber']],
    hints: ['One computes, the other gets notified.'],
    explanation: 'Reducers compute the next state without side effects. Listeners (subscribers) are notified after each dispatch and read the new state with `getState()`.',
    skills: ['reducers'],
  }),
  fillEx({
    slug: 'fill-lab-compose', title: 'Compose the middleware chain',
    prompt: 'Complete `applyMiddleware` so the first middleware is outermost and `api.dispatch` runs the full chain.',
    template: 'const api = { getState: store.getState, dispatch: (a) => dispatch(a) };\nconst chain = middlewares.map((mw) => mw(___));\ndispatch = chain.___((next, mw) => mw(next), store.dispatch);',
    blanks: [['api'], ['reduceRight']],
    hints: ['Wrapping starts from the innermost middleware.'],
    explanation: 'Each middleware receives `api` once. `reduceRight` wraps from the last middleware outward around the real `dispatch`, so the first middleware ends up outermost.',
    skills: ['higher-order-functions'],
  }),
  fillEx({
    slug: 'fill-lab-memo-check', title: 'The memoization check',
    prompt: 'Complete the check that decides whether a memoized selector can return its cached result.',
    template: 'const values = inputs.map((sel) => sel(...args));\nconst same = last !== null && values.___((v, i) => Object.___(v, last[i]));\nif (same) return result;',
    blanks: [['every'], ['is']],
    hints: ['All inputs must be unchanged.'],
    explanation: 'The cached result is valid only if every input value is the same reference as before, which `every` with `Object.is` checks.',
    skills: ['memoization'],
  }),
  fillEx({
    slug: 'fill-lab-swr-word', title: 'Name the caching strategy', mode: 'text',
    prompt: 'Fill in the names.',
    template: 'Returning old data immediately while refetching in the background is called stale-while-___. Telling the cache that entries changed after a mutation is called ___.',
    blanks: [['revalidate'], ['invalidation', 'invalidating']],
    hints: ['The second word comes from `invalidateQueries`.'],
    explanation: 'Stale-while-revalidate serves cached data instantly and refreshes it in the background. Invalidation marks entries stale on purpose and refetches active ones.',
    skills: ['caching'],
  }),
  fillEx({
    slug: 'fill-lab-prefix', title: 'Prefix matching',
    prompt: 'Complete the prefix check used by invalidation (keys are arrays of primitives).',
    template: 'const matches = (key, prefix) =>\n  prefix.length ___ key.length && prefix.every((part, i) => key[___] === part);',
    blanks: [['<='], ['i']],
    hints: ['A prefix cannot be longer than the key.'],
    explanation: 'A filter longer than the key can never be its prefix. Each filter element is compared with the key element at the same index.',
    skills: ['caching'],
  }),
  fillEx({
    slug: 'fill-lab-offset', title: 'Advance the offset',
    prompt: 'Complete the paging code so the next request continues right after the rows already received.',
    template: 'const rows = await api.list({ offset, limit });\noffset = offset + rows.___;\nconst hasMore = rows.length ___ limit;',
    blanks: [['length'], ['===', '==', '>=']],
    hints: ['A short page means the end was reached.'],
    explanation: 'The offset moves by the number of rows actually received. A full page suggests more may follow; a short page means the end.',
    skills: ['pagination'],
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the line that causes it

Each problem describes a symptom: what the user sees, or what a test reports. Click the line that **causes** it. In state code, the line where the symptom shows is often not the line at fault. A stale total shows up in the view, but the bug is the reducer case that forgot it. A rollback that does nothing shows up in the \`catch\`, but the bug is where the snapshot was taken.

### Worked example

Symptom: after a failed save, the edited title stays on screen.

\`\`\`js
async function save(cache, api, id, title) {
  cache.set(id, { ...cache.get(id), title });
  const before = cache.get(id);
  try { cache.set(id, await api.save(id, { title })); }
  catch (err) { cache.set(id, before); throw err; }
}
\`\`\`

The \`catch\` restores \`before\`, which looks right. But \`before\` is read on line 3, *after* line 2 applied the edit. The bug is line 3 (or the ordering of lines 2 and 3): the snapshot must be taken first.

### Common mistakes

- Clicking the line where the wrong value becomes visible instead of where it is produced.
- Not reading the symptom carefully: "never re-renders" points to mutation; "two requests" points to key hashing or a missing guard.
- Assuming the bug is in the most complex line.
`, [
  spotEx({
    slug: 'spot-lab-url-number', title: 'Page 2 shows page 21',
    prompt: 'With `?page=2`, clicking "Next" loads page `"21"` instead of 3. Click the line that causes it.',
    code: code`
      function nextPageUrl(search) {
        const params = new URLSearchParams(search);
        const page = params.get('page') ?? 1;
        params.set('page', page + 1);
        return '?' + params.toString();
      }`,
    bugLines: [3],
    hints: ['What type does `params.get` return?'],
    explanation: '`params.get("page")` returns the string `"2"`, so line 4 concatenates `"2" + 1 = "21"`. Line 3 is where the value should be converted: `Number(params.get("page") ?? 1)`.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-lab-push-state', title: 'The list that never updates',
    prompt: 'Adding a todo really adds it to the array, but subscribers that compare `next !== prev` never notice. Click the buggy line.',
    code: code`
      function todos(state = [], action) {
        switch (action.type) {
          case 'added':
            state.push({ id: action.id, text: action.text, done: false });
            return state;
          default:
            return state;
        }
      }`,
    bugLines: [4],
    hints: ['Does the reducer ever create a new array?'],
    explanation: '`push` mutates the existing array, so the reducer returns the same reference and every reference check says "unchanged". Return a new array instead: `return [...state, { ... }]`.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-lab-notify-before', title: 'Listeners see the old state',
    prompt: 'Every listener renders the state from **before** the action, always one step behind. Click the line that causes it.',
    code: code`
      function createStore(reducer, state) {
        const listeners = new Set();
        return {
          getState: () => state,
          dispatch(action) {
            for (const l of [...listeners]) l();
            state = reducer(state, action);
            return action;
          },
          subscribe(l) { listeners.add(l); return () => listeners.delete(l); },
        };
      }`,
    bugLines: [6],
    hints: ['When do listeners run relative to the reducer?'],
    explanation: 'Line 6 notifies listeners before line 7 computes the new state, so `getState()` inside a listener returns the old value. The loop must run after the reducer.',
    skills: ['debugging', 'state-management'],
  }),
  spotEx({
    slug: 'spot-lab-input-selector', title: 'The memoized selector that never hits',
    prompt: 'Recomputation counters show `selectExpensive` rerunning its combiner on every single action, even unrelated ones. Click the line that causes it.',
    code: code`
      const selectOpen = (state) => state.tasks.filter((t) => !t.done);
      const selectExpensive = createSelector(
        [selectOpen, (state) => state.sort],
        (open, sort) => [...open].sort(byField(sort)),
      );`,
    bugLines: [1],
    hints: ['What does an input selector return on each call?'],
    explanation: '`selectOpen` builds a new array with `filter` on every call, so the memoized selector always sees a changed input. Input selectors should return existing references (`state.tasks`), and the filtering belongs in a memoized combiner.',
    skills: ['debugging', 'memoization'],
  }),
  spotEx({
    slug: 'spot-lab-stale-check', title: 'Fresh data refetched every time',
    prompt: 'With `staleTime: 60000`, every read triggers a request, even one second after the last fetch. Click the buggy line.',
    code: code`
      function decide(entry, now, staleTime) {
        if (!entry) return 'fetch';
        const age = now - entry.updatedAt;
        if (age > staleTime) return 'fresh';
        return 'stale-revalidate';
      }`,
    bugLines: [4],
    hints: ['When is data fresh?'],
    explanation: 'The comparison is inverted: data is fresh while its age is **below** `staleTime`, so line 4 should be `if (age < staleTime) return "fresh";`. As written, young data is treated as stale and old data as fresh.',
    skills: ['debugging', 'caching'],
  }),
  spotEx({
    slug: 'spot-lab-gc-observers', title: 'The screen that goes blank',
    prompt: 'A dashboard left open for ten minutes suddenly shows a loading spinner: its data was garbage-collected while still on screen. Click the buggy line.',
    code: code`
      function collect(entries, now, gcTime) {
        for (const [id, e] of entries) {
          const unused = now - e.lastUsedAt >= gcTime;
          if (unused) entries.delete(id);
        }
      }`,
    bugLines: [4],
    hints: ['Which entries must never be collected?'],
    explanation: 'The deletion only checks age. Entries with observers are on screen and must be kept regardless of age: `if (unused && e.observers === 0) entries.delete(id);`.',
    skills: ['debugging', 'caching'],
  }),
  spotEx({
    slug: 'spot-lab-rollback-wipes', title: 'One failure erases another change',
    prompt: 'The user renames a task (request A) and then stars it (request B). A fails, and the rollback also removes the star, even though B succeeded. Click the line that causes it.',
    code: code`
      async function mutate(cache, id, apply, request) {
        const snapshot = cache.get(id);
        cache.set(id, apply(snapshot));
        try {
          cache.set(id, await request());
        } catch (err) {
          cache.set(id, snapshot);
          throw err;
        }
      }`,
    bugLines: [7],
    hints: ['What did the snapshot contain, and what has changed since it was taken?'],
    explanation: 'The snapshot from before A predates B too, so restoring it on line 7 also erases B\'s change. With overlapping mutations, a rollback should remove only its own change, for example by keeping pending changes as separate layers over the confirmed server value.',
    skills: ['debugging', 'consistency'],
  }),
  spotEx({
    slug: 'spot-lab-double-load', title: 'Every page loads twice',
    prompt: 'Scrolling quickly to the bottom of the feed requests each page two or three times, and the list shows duplicate posts. Click the line that needs to change.',
    code: code`
      async function loadMore(list, fetchPage) {
        if (!list.hasMore) return;
        list.loading = true;
        const page = await fetchPage(list.nextCursor);
        list.items = [...list.items, ...page.items];
        list.nextCursor = page.nextCursor;
        list.hasMore = page.nextCursor !== null;
        list.loading = false;
      }`,
    bugLines: [2],
    hints: ['The function sets `loading`, but does it ever read it?'],
    explanation: 'The guard on line 2 checks `hasMore` but not `loading`, so every scroll event during a pending request starts another one with the same cursor. It should be `if (list.loading || !list.hasMore) return;`. Deduplicating by id when merging, and resetting `loading` in `finally`, would make it sturdier still.',
    skills: ['debugging', 'pagination'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

A matching exercise gives two columns. Pair each item on the left with the one that fits on the right. It practices **discrimination**: telling apart concepts that sound alike, such as \`staleTime\` and \`gcTime\`, or \`next\` and \`dispatch\`.

Work from the items you are surest about, then use elimination for the rest. If two right-hand options both seem to fit, look for the detail that separates them.

### Worked example

Left: *local state*, *URL state*, *server state*. Right: *a cached copy that can go stale*, *survives a shared link*, *owned by one component*.

- "Survives a shared link" can only be URL state.
- "A cached copy that can go stale" can only be server state, because nothing else is owned remotely.
- That leaves "owned by one component" for local state.

### Common mistakes

- Matching on a shared keyword instead of the meaning ("state" appears everywhere).
- Not rereading the pairs at the end. One wrong pair usually forces another.
`, [
  matchEx({
    slug: 'match-lab-tools', title: 'Kind of state to tool',
    pairs: [
      ['Remote data that ages', 'A query cache'],
      ['Shareable filters and page', 'The query string'],
      ['A toggle only one component reads', 'A local variable'],
      ['Data many distant components read', 'A store'],
    ],
    hints: ['Who owns the truth, and who reads it?'],
    explanation: 'Each kind of state has a natural home: caches for remote data, the URL for shareable view settings, local variables for private UI, and a store for widely shared client data.',
  }),
  matchEx({
    slug: 'match-lab-store-parts', title: 'Store and middleware parts',
    pairs: [
      ['Reducer', 'Pure next-state function'],
      ['Middleware', 'Wraps dispatch for side effects'],
      ['Thunk', 'Function action that may run async work'],
      ['Selector', 'Reads or derives a value from state'],
      ['Unsubscribe function', 'Returned by subscribe for cleanup'],
    ],
    hints: ['Which one is the only place allowed side effects?'],
    explanation: 'Reducers compute, middleware and thunks handle effects, selectors read and derive, and the unsubscribe function cleans up a subscription.',
  }),
  matchEx({
    slug: 'match-lab-cache-terms', title: 'Server cache terms',
    pairs: [
      ['Query key', 'Identifies one piece of server data'],
      ['Stale', 'Older than the freshness threshold'],
      ['Invalidation', 'Marking entries changed after a mutation'],
      ['Garbage collection', 'Removing unobserved entries after a while'],
      ['Deduplication', 'Sharing one in-flight request'],
    ],
    hints: ['Two of these are about time, one about identity.'],
    explanation: 'Keys identify data, staleness and garbage collection are timers, invalidation is an explicit signal, and deduplication prevents parallel duplicate requests.',
  }),
  matchEx({
    slug: 'match-lab-mutations', title: 'Mutations and paging',
    pairs: [
      ['Snapshot', 'The value a rollback restores'],
      ['Temporary id', 'Stands in until the server assigns one'],
      ['Optimistic layer', 'One pending change applied over server data'],
      ['Cursor', 'Names the position to continue after'],
      ['Mutation queue', 'Sends changes to one resource in order'],
    ],
    hints: ['Which ones make overlapping requests safe?'],
    explanation: 'Snapshots and layers handle failure, temporary ids handle not-yet-saved items, cursors make paging stable, and a queue keeps the order of changes to one resource.',
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Predict, then reveal

A worked example walks through a solution one step at a time. Before revealing each step, you answer a checkpoint question: **what happens next?** Predicting forces you to run the logic yourself instead of nodding along.

Treat each checkpoint like a small exam question. Answer from what has been shown so far, then read the next step to check yourself. A wrong prediction is useful: it points to the exact idea to review.

### Worked example (in miniature)

A memoized selector has inputs \`(s) => s.items\` and \`(s) => s.filter\`. State changes from \`{ items: A, filter: 'all', ui: 1 }\` to \`{ items: A, filter: 'all', ui: 2 }\`.

- *Checkpoint:* does the combiner run? Predict before reading on.
- *Reveal:* no. Both inputs return the same references (\`A\` and \`'all'\`), so the cached result is returned. Only \`ui\` changed, and no input reads it.

### Common mistakes

- Reading the next step before committing to an answer.
- Answering from intuition instead of tracing the actual values.
- Skipping the final step, which usually shows the complete solution in one piece.
`, [
  stepsEx({
    slug: 'worked-lab-place-state',
    title: 'Placing the state for a checkout page',
    prompt: 'A checkout page has a cart (read by the header badge and the order summary), a promo code input, the shipping options from the API, and the selected step (`?step=payment`). Decide where each lives.',
    steps: [
      { text: 'The component tree is `App → Header → Badge` and `App → Checkout → Summary`. Both `Badge` and `Summary` read the cart.',
        question: 'Where should the cart live?', options: ['In `Badge`', 'In `Summary`', 'In `App` (or a store)'], answer: 2 },
      { text: 'The closest common ancestor of `Badge` and `Summary` is `App`, so the cart lives there or in a store. Next, the promo code input: only the promo field reads its draft text until it is applied.',
        question: 'Where does the promo draft live?', options: ['Local to the promo field', 'In the URL', 'In the server cache'], answer: 0 },
      { text: 'Local. Now the shipping options, fetched from `GET /shipping-options?country=FR`.',
        question: 'What key would you give that query?', options: ['`["shipping-options", { country: "FR" }]`', '`["FR"]`', '`"shipping"`'], answer: 0 },
      { text: 'A hierarchical key starting with the resource name allows prefix invalidation later. Finally, the step comes from `?step=payment`, so Back and reload must work: it is **URL state**.\n\nPlan: cart in `App`/store, promo draft local, shipping options in the query cache under `["shipping-options", { country }]`, step in the URL.' },
    ],
    hints: ['Ask "who owns it?" and "who reads it?" for each piece.'],
    explanation: 'Each piece of state gets the home that matches its owner and readers. Doing this first avoids the common bugs: duplicated carts, lost steps on reload, and server data edited as if it were local.',
  }),
  stepsEx({
    slug: 'worked-lab-dispatch-trace',
    title: 'Tracing a dispatch through middleware',
    prompt: 'A store has middlewares `[thunk, logger]` (thunk outermost). You dispatch `(dispatch) => dispatch({ type: "inc" })` with state `0`.',
    steps: [
      { text: 'The function action reaches `thunk` first, because it is the outermost middleware.',
        question: 'What does `thunk` do with a function action?', options: ['Passes it to `logger`, which logs it twice', 'Calls it with `(dispatch, getState)`', 'Throws'], answer: 1 },
      { text: '`thunk` calls the function with the full-chain `api.dispatch`. The function then dispatches `{ type: "inc" }`.',
        question: 'Where does `{ type: "inc" }` start?', options: ['At `logger`', 'At `thunk`, the top of the chain', 'Directly at the reducer, skipping the chain'], answer: 1 },
      { text: 'It starts at the top: `thunk` sees a plain object and calls `next`, which is `logger`. `logger` reads `prev = 0` and calls `next`, the real dispatch.',
        question: 'What does `logger` record?', options: ['`{ type: "inc", prev: 0, next: 1 }`', 'Nothing, because thunks skip the logger', 'Two entries'], answer: 0 },
      { text: 'The reducer makes the state `1`, then `logger` records `{ type: "inc", prev: 0, next: 1 }`. The function action itself was never logged, because `thunk` handled it before it reached `logger`. Order matters: put `thunk` before middlewares that expect plain objects.' },
    ],
    hints: ['The first middleware in the list is the outermost.'],
    explanation: 'Thunks intercept function actions and dispatch plain ones through the full chain, so plain actions are still seen by every middleware. Tracing the chain step by step explains why middleware order matters.',
  }),
  stepsEx({
    slug: 'worked-lab-swr-timeline',
    title: 'A cache timeline with invalidation',
    prompt: 'A query cache uses `staleTime: 10000`. The todo list `["todos"]` is on screen. Follow the timeline.',
    steps: [
      { text: 'At `t = 0` the list is fetched and stored with `updatedAt: 0`. At `t = 4000` the user opens a second view of the same list.',
        question: 'Does the second view cause a request?', options: ['Yes', 'No, the data is fresh'], answer: 1 },
      { text: '`4000 - 0 < 10000`, so it is fresh: served from the cache with no request. At `t = 5000` the user adds a todo and the app calls `invalidateQueries(["todos"])`.',
        question: 'What happens to `["todos"]`?', options: ['Nothing until `t = 10000`, when the cache entry is stale and refetched', 'It is marked stale and, being on screen, refetched now', 'It is deleted'], answer: 1 },
      { text: 'Invalidation ignores the age: the entry is marked stale and, because it has observers, it refetches immediately. The response at `t = 5200` is stored with `updatedAt: 5200`.',
        question: 'At `t = 12000` a component reads the list again. What happens?', options: ['A spinner, then data', 'Cached data, no request', 'Cached data plus a background refetch'], answer: 1 },
      { text: '`12000 - 5200 = 6800 < 10000`, so the refetched data is still fresh: no request. Invalidation reset the clock by causing a refetch, and the user saw their new todo within 200 ms of adding it.' },
    ],
    hints: ['Recompute the age from the latest `updatedAt` at every read.'],
    explanation: 'Time-based staleness and explicit invalidation work together: the timer catches changes made elsewhere, and invalidation catches changes you made yourself, right away.',
  }),
  stepsEx({
    slug: 'worked-lab-optimistic-layers',
    title: 'Two overlapping optimistic updates',
    prompt: 'Server value: `{ title: "Draft", starred: false }`. The user renames to "Final" (mutation A) and then stars it (mutation B), both optimistically. A layered optimistic store is used.',
    steps: [
      { text: 'Two layers are pending: A sets the title, B sets the star. The visible state is base plus A plus B.',
        question: 'What does the user see now?', options: ['`{ title: "Draft", starred: false }`', '`{ title: "Final", starred: true }`', '`{ title: "Final", starred: false }`'], answer: 1 },
      { text: 'Both changes are visible: `{ title: "Final", starred: true }`. Now B succeeds; the server returns `{ title: "Draft", starred: true }` (it has not seen A yet). That becomes the new base and layer B is removed.',
        question: 'What does the user see after B commits?', options: ['`{ title: "Draft", starred: true }`', '`{ title: "Final", starred: true }`', '`{ title: "Final", starred: false }`'], answer: 1 },
      { text: 'Layer A is still pending, so it is reapplied on top of the new base: `{ title: "Final", starred: true }`. Now A fails.',
        question: 'What does the user see after A is rolled back?', options: ['`{ title: "Draft", starred: false }`', '`{ title: "Draft", starred: true }`', '`{ title: "Final", starred: true }`'], answer: 1 },
      { text: 'Removing layer A leaves the base from B: `{ title: "Draft", starred: true }`. The star survives, and only the failed rename was undone. A single snapshot from before A would have erased the successful star as well.' },
    ],
    hints: ['Visible state is always base plus the layers still pending.'],
    explanation: 'Layers make each optimistic change independent: commits update the base, rollbacks remove one layer, and whatever is still pending is reapplied. That is exactly the case where a snapshot-based rollback goes wrong.',
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fillIn, spot, matching, worked]);
