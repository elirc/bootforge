// Round 2 reinforcement pass for react-state (agent c06): retrieval openers (owner rule) with two-sentence recaps,
// warm-up items mapped to their prerequisite ideas, one new-format core item per module (trace, branch, review),
// and the extra tests for the weak-test findings (mutants, "do not mutate" promises).
// Applied to the built course spec by the course file, after the real-component and explain-back maps.
import { quiz, outputEx, reviewEx, branchEx, traceStateEx, retrieve, code } from '../_lib.mjs';

/** Warm-up items keep their derived tiers; they only name the prerequisite idea they retrieve. */
const WARMUP = {
  'quiz-which-is-new': 'arrays-objects/arrays/mutating-vs-copying',
  'output-shared-refs': 'arrays-objects/objects/shallow-copy-trap',
  'count-by-status': 'arrays-objects/arrays/reduce-with-initial',
  'rename-by-id': 'react-fundamentals/lists-and-state-concepts/new-objects-to-rerender',
  'quiz-index-key': 'react-fundamentals/lists-and-state-concepts/stable-keys',
  'todo-list-tree': 'react-fundamentals/components/pure-function-of-props',
  'output-filter-map-chain': 'arrays-objects/arrays/small-pipelines',
};

const OPENERS = {
  'usestate-semantics': [
    retrieve('functions-deep/higher-order/stale-closure', outputEx({
      slug: 'output-retrieve-render-closures',
      title: 'Each render keeps its own count',
      code: code`
        function render(count) {
          return { onClick: () => console.log('clicked with', count) };
        }
        const first = render(0);
        const second = render(1);
        first.onClick();
        second.onClick();
        first.onClick();
      `,
      skills: ['closures'],
      hints: ['Each call of `render` creates a new closure over its own `count` parameter.'],
      explanation:
        'Each `render` call has its own `count`, and the arrow function closes over that one. So `first.onClick` always sees 0 and `second.onClick` sees 1. A React component works the same way: every render creates new handlers that see that render\'s state, which is why a handler (or a timer it started) can hold an old value.',
    })),
  ],
  'immutable-updates': [
    retrieve('react-fundamentals/lists-and-state-concepts/new-objects-to-rerender', quiz({
      slug: 'quiz-retrieve-same-reference',
      title: 'Why the click "does nothing"',
      prompt: 'From course 12: a handler runs `todos[0].done = true; setTodos(todos);`. Why does the screen not change?',
      options: [
        'React gets the same array reference, sees no change and skips the render',
        '`setTodos` only accepts an updater function, so a plain value is ignored',
        'React re-renders, but the row is memoized and keeps the value it had',
        'Writing to `todos[0]` throws in strict mode, so `setTodos` never runs',
      ],
      answer: 0,
      skills: ['immutability'],
      hints: ['How does React decide whether state changed?'],
      explanation:
        'React compares the new state with the old one by reference (`Object.is`). The array was changed in place, so it is the same object and React bails out. A plain value is a valid argument, and nothing throws: the change is simply invisible until something else renders.',
    })),
    retrieve('arrays-objects/data-shaping/immutable-update-recipes', outputEx({
      slug: 'output-retrieve-nested-copy',
      title: 'Copy every level you change',
      code: code`
        const state = { user: { name: 'Ada', tags: ['admin'] }, theme: 'dark' };
        const next = { ...state, user: { ...state.user, tags: [...state.user.tags, 'owner'] } };
        console.log(state.user.tags.length, next.user.tags.length);
        console.log(next === state, next.user === state.user, next.theme === state.theme);
      `,
      skills: ['immutability'],
      hints: ['Three levels are copied: the state, the user and the tags array.'],
      explanation:
        'The update copies the state object, the `user` object and the `tags` array, so the old state still has one tag. Each copied level is a new reference, while untouched values such as `theme` are shared. This is the course 2 recipe; the lesson below shows the React reason for it.',
    })),
  ],
  reducers: [
    retrieve('arrays-objects/arrays/reduce-with-initial', outputEx({
      slug: 'output-retrieve-replay-actions',
      title: 'Replay actions with reduce',
      code: code`
        function counter(state, action) {
          if (action.type === 'add') return state + action.by;
          if (action.type === 'reset') return 0;
          return state;
        }
        const actions = [{ type: 'add', by: 2 }, { type: 'add', by: 3 }, { type: 'reset' }, { type: 'add', by: 4 }];
        console.log(actions.reduce(counter, 10));
        console.log(actions.slice(0, 2).reduce(counter, 0));
      `,
      skills: ['reducers'],
      hints: ['`reduce(fn, initial)` starts from the initial value and feeds each action through `fn`.'],
      explanation:
        'A reducer has exactly the shape `reduce` expects: `(accumulator, item) => next`. From 10: 12, 15, then reset to 0, then 4. The first two actions from 0 give 5. `useReducer` is this fold, run one action at a time as events arrive.',
    })),
    retrieve('ts-apps/modeling/legal-transitions-only', quiz({
      slug: 'quiz-retrieve-transition-table',
      title: 'Which move does the table refuse?',
      prompt: 'From course 7: an order uses `const next = { draft: [\'submitted\'], submitted: [\'paid\', \'cancelled\'], paid: [\'shipped\'], shipped: [], cancelled: [] }`, and a transition is allowed only when the target is listed. Which request is refused?',
      options: [
        '`submitted` → `cancelled`',
        '`draft` → `submitted`',
        '`paid` → `cancelled`',
        '`paid` → `shipped`',
      ],
      answer: 2,
      skills: ['reducers'],
      hints: ['Read the list for the current status only.'],
      explanation:
        '`paid` lists only `shipped`, so cancelling a paid order is refused. A reducer is a natural home for such a table: for an action that is not allowed in the current state, it returns the state unchanged.',
    })),
  ],
  'derived-state': [
    retrieve('react-fundamentals/lists-and-state-concepts/minimal-state', quiz({
      slug: 'quiz-retrieve-minimal-state',
      title: 'What is the state here?',
      prompt: 'From course 12: a product page shows a list, a search box, the number of matches and a "no results" message. Which values should be state?',
      options: [
        'The products and the search text; everything else is computed while rendering',
        'The search text, the filtered list and the count, so each one is ready when the screen renders',
        'Everything shown on screen, each in its own `useState`, updated together in the change handler',
        'Only the filtered list; the search text can be read back from the input element when needed',
      ],
      answer: 0,
      skills: ['state-management'],
      hints: ['Which values can be recomputed from the others?'],
      explanation:
        'The products (from props or a fetch) and what the user typed are the only facts. Matches, count and the empty message follow from them, so storing them creates copies that can disagree. This lesson turns that rule into selectors.',
    })),
  ],
  'fetch-lifecycle': [
    retrieve('http-rest/client-and-browser/check-response-ok', quiz({
      slug: 'quiz-retrieve-response-ok',
      title: 'A 404 that looks like success',
      prompt: 'From course 9: an effect loads a profile with `const res = await fetch(url); dispatch({ type: \'success\', user: await res.json() })`. The server answers **404** with `{"error": "not found"}`. What does the screen show?',
      options: [
        'The success view, rendering `{ error: "not found" }` as the user',
        'The error view, because `fetch` rejects for 4xx and 5xx statuses',
        'The loading view forever, because `res.json()` never resolves on a 404',
        'Nothing: React catches the failed request and unmounts the component',
      ],
      answer: 0,
      skills: ['http-semantics', 'async-control-flow'],
      hints: ['When does `fetch` reject?'],
      explanation:
        '`fetch` resolves for every HTTP status and rejects only when no response arrives. Without a `res.ok` check, the 404 body is dispatched as a user. Check `res.ok` (or use the course 9 `getJson` wrapper that throws an HttpError) and dispatch the error case.',
    })),
  ],
  'lifting-state': [
    retrieve('functions-deep/higher-order/callback-contract', quiz({
      slug: 'quiz-retrieve-callback-contract',
      title: 'Who decides what the callback receives?',
      prompt: 'From course 3: a `Stepper` child receives `onChange` and calls `onChange(value + 1)`. The parent passes `onChange={setQuantity}`. What defines what `setQuantity` receives?',
      options: [
        'The child: it calls the callback, so it picks the arguments',
        'The parent: React passes the parent\'s current state to every callback prop',
        'React: callback props always receive the click event as their first argument',
        'Nobody: the value is read from the `value` prop when the parent re-renders',
      ],
      answer: 0,
      skills: ['higher-order-functions'],
      hints: ['Who calls the function?'],
      explanation:
        'A higher-order function (here the child component) defines the contract of its callback: which arguments it passes and when. That is why "callbacks up" is a protocol: the child documents `onChange(nextValue)`, and the parent decides what to do with it.',
    })),
  ],
};

const RECAP = {
  'usestate-semantics':
    '> **Retrieve from course 3.** A closure keeps the variables of the call that created it, so a function made during one call never sees a later call\'s values ([Closures](/lesson/functions-deep/higher-order/closures)). Every render is such a call: its handlers see that render\'s state.',
  'immutable-updates':
    '> **Retrieve from courses 2 and 12.** The recipes (spread to add, `filter` to remove, `map` to change one item, copy every nested level) are in [Immutability patterns](/lesson/arrays-objects/data-shaping/immutability-patterns), and [Events and Immutable Updates](/lesson/react-fundamentals/lists-and-state-concepts/events-and-updates) showed that the same reference means no re-render. This lesson is the catalogue for real state shapes.',
  reducers:
    '> **Retrieve from courses 2 and 7.** `reduce(fn, initial)` folds a list into one value ([Reduce and sort](/lesson/arrays-objects/arrays/reduce-and-sort)), and a transition table lists which moves each status allows ([Type-safe state](/lesson/ts-apps/modeling/type-safe-state)). A reducer is that fold, applied one event at a time.',
  'derived-state':
    '> **Retrieve from course 12.** Keep the minimal facts in state and compute the rest while rendering ([State thinking](/lesson/react-fundamentals/lists-and-state-concepts/state-thinking)). This lesson turns the rule into named selectors.',
  'fetch-lifecycle':
    '> **Retrieve from course 9.** `fetch` resolves for every HTTP status, so a client checks `res.ok` and turns a failure into an error that keeps the status ([A fetch client](/lesson/http-rest/client-and-browser/fetch-client)). Here that error becomes the error branch of the request state.',
  'lifting-state':
    '> **Retrieve from course 3.** The function that calls a callback defines its contract: the arguments and when it runs ([Callbacks](/lesson/functions-deep/higher-order/callbacks)). A child component calling `onChange(next)` is exactly that.',
};

const traceReducer = await traceStateEx({
  slug: 'trace-reducer-same-state',
  title: 'Trace it: which actions change the state?',
  prompt: 'The loop replays four actions through the reducer and counts real changes (a new object). Work out each checkpoint. Type values as JavaScript literals: `1`, `"clear"`, `true`.',
  code: code`
    function cart(state, action) {
      switch (action.type) {
        case 'add':
          return { ...state, items: [...state.items, action.item] };
        case 'clear':
          return state.items.length === 0 ? state : { ...state, items: [] };
        default:
          return state;
      }
    }
    const actions = [{ type: 'add', item: 'pen' }, { type: 'clear' }, { type: 'clear' }, { type: 'rename' }];
    let state = { items: [] };
    let changes = 0;
    for (const action of actions) {
      const next = cart(state, action);
      if (next !== state) changes += 1;
      state = next;
    }
    console.log(changes, state.items.length);
  `,
  probes: { 16: ['action.type', 'next === state', 'changes'] },
  end: ['changes', 'state.items.length'],
  ask: [{ line: 16, visit: 2 }, { line: 16, visit: 3 }, { line: 16, visit: 4, vars: ['next === state'] }, { end: true }],
  tier: 'core',
  skills: ['reducers'],
  explanation:
    'Only `add` and the first `clear` build new objects. The second `clear` finds an empty cart and returns `state` itself, and the unknown `rename` falls through to `default`. Returning the same reference is how a reducer says "nothing changed", and React then skips the re-render.',
});

const debugWrongProfile = branchEx({
  slug: 'debug-wrong-profile',
  title: 'Debug it: Grace\'s page shows Ada',
  prompt: 'Support reports: "I clicked **Ada**, then quickly **Grace**, and Grace\'s page shows Ada\'s email." `Profile` loads a user in `useEffect(() => { load(userId).then((u) => dispatch({ type: \'success\', user: u })) }, [userId])`. It happens about one time in ten.',
  steps: [
    {
      text: 'You reproduce it with the network throttled. Two requests go out: `/users/ada` and `/users/grace`.',
      question: 'What do you check first?',
      options: [
        { text: 'The order in which the two responses arrive', correct: true, result: 'Grace\'s response arrives first, then Ada\'s, 300 ms later. The page ends on Ada.' },
        { text: 'Whether the server returns the wrong user for `/users/grace`', result: 'The response body for `/users/grace` is Grace. The server is right.' },
        { text: 'Whether `userId` is in the dependency array', result: 'It is: `[userId]`. The effect does run again for Grace.' },
      ],
    },
    {
      text: 'The older request (Ada) resolves last and its `dispatch` overwrites Grace.',
      question: 'Which fix makes the screen always match `userId`?',
      options: [
        { text: 'Disable the user links while a request is loading', result: 'The race is gone for clicks, but a prop change from the URL still races. And users cannot switch while waiting.' },
        { text: 'An `ignore` flag set in the effect cleanup', correct: true, result: 'When `userId` changes, the cleanup marks the Ada request stale, so its late response is dropped.' },
        { text: 'Cache each user by id so the second visit is instant', result: 'The first visit still races: the cache does not decide which response is current.' },
      ],
    },
    {
      text: 'The fix is in. You want it to stay fixed.',
      question: 'How do you prove it?',
      options: [
        { text: 'A test whose fake `load` resolves out of order', correct: true, result: 'The test resolves Grace, then Ada, and asserts the page shows Grace. It fails on the old code.' },
        { text: 'Click Ada and Grace twenty times on a slow network', result: 'It passes today, but a one-in-ten race can pass twenty manual runs by luck.' },
        { text: 'Add a `console.log` in the effect and watch the order', result: 'It shows the order once; it does not stop the bug from coming back.' },
      ],
    },
  ],
  resolution: 'The effect now sets `let ignore = false`, returns `() => { ignore = true }`, and dispatches only when `!ignore`. A test with an out-of-order fake loader guards it.',
  tier: 'core',
  skills: ['async-control-flow'],
  explanation:
    'A race between requests is not a server or dependency bug: each response is correct, they just arrive in an order nobody planned for. The cleanup of the effect for the old `userId` is the natural place to mark its request stale.',
});

const reviewQueryPr = reviewEx({
  slug: 'review-query-pr',
  title: 'Review: sorting and an instant "create" for the task page',
  prompt: 'This PR adds a sort option and makes new tasks appear without waiting for a refetch. Flag every line that breaks the server-state rules and tag it.',
  lang: 'jsx',
  before: code`
    export function TaskPage({ status }) {
      const tasks = useQuery({
        queryKey: ['tasks', { status }],
        queryFn: () => api.listTasks({ status }),
      });
      const create = useMutation({
        mutationFn: api.createTask,
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tasks'] }),
      });
      if (tasks.status === 'pending') return <Spinner />;
      return <TaskTable rows={tasks.data} onCreate={create.mutate} />;
    }
  `,
  after: code`
    export function TaskPage({ status, sort }) {
      const tasks = useQuery({
        queryKey: ['tasks'],
        queryFn: () => api.listTasks({ status, sort }),
      });
      const [rows, setRows] = useState(tasks.data ?? []);
      const create = useMutation({
        mutationFn: api.createTask,
        onSuccess: (task) => setRows([...rows, task]),
      });
      if (tasks.isFetching) return <Spinner />;
      return <TaskTable rows={rows} onCreate={create.mutate} />;
    }
  `,
  issues: [
    { match: "queryKey: ['tasks'],", category: 'bug', note: 'The key lost `status` and never had `sort`: every filter and sort now shares one cache entry. The key is `[\'tasks\', { status, sort }]`.' },
    { match: 'useState(tasks.data', category: 'bug', note: 'A copy of server data in `useState` is taken once (usually `[]` on the first render) and never follows the cache again.' },
    { match: 'setRows([...rows, task])', category: 'bug', note: 'Updating a local copy skips the cache: other lists and the detail page stay stale. Invalidate `[\'tasks\']` (or write the cache in `onMutate` for an optimistic row).' },
    { match: 'tasks.isFetching', category: 'bug', note: '`isFetching` is also true during background refreshes, so the whole table flashes to a spinner. Check `status === \'pending\'` for the first load.' },
  ],
  tier: 'core',
  skills: ['state-management', 'caching'],
  explanation:
    'Server state lives in the query cache: the key names it, components read it, and writes invalidate it. Each flagged line moves part of that job somewhere else, and each one shows up as stale or flickering data.',
});

const ADDED = {
  reducers: [traceReducer],
  'fetch-lifecycle': [debugWrongProfile],
  'server-state-queries': [reviewQueryPr],
};

/** Extra tests for weak-test findings, by `<lesson>/<slug>`. */
const EXTRA_TESTS = {
  'systems-view/swr-read': [
    { name: 'exactly at staleAfter the entry is stale (show it, revalidate)', code: "assert.deepStrictEqual(mod.swrRead({ me: { data: 'Ada', fetchedAt: 0 } }, 'me', 10, { staleAfter: 10, expireAfter: 60 }), { data: 'Ada', revalidate: true, blocking: false });\nassert.deepStrictEqual(mod.swrRead({ me: { data: 'Ada', fetchedAt: 0 } }, 'me', 59, { staleAfter: 10, expireAfter: 60 }), { data: 'Ada', revalidate: true, blocking: false });" },
  ],
  'reducers/undo-challenge': [
    { name: 'frozen wrapped state: every change copies past', code: "const counter = (s, a) => (a.type === 'ADD' ? s + 1 : s);\nconst r = mod.withUndo(counter, 0);\nconst s = Object.freeze({ past: Object.freeze([0, 1]), present: 2 });\nconst added = r(s, { type: 'ADD' });\nassert.deepStrictEqual(added, { past: [0, 1, 2], present: 3 });\nconst undone = r(s, { type: 'UNDO' });\nassert.deepStrictEqual(undone, { past: [0], present: 1 });\nassert.deepStrictEqual(s, { past: [0, 1], present: 2 }, 'the original wrapped state is unchanged');" },
  ],
  'lifting-state/filterable-list-challenge': [
    { name: 'frozen state: the reducer copies instead of writing', code: "const s0 = Object.freeze({ query: '', items: Object.freeze(['Apple']) });\nconst s1 = mod.appReducer(s0, { type: 'ADD_ITEM', item: 'Pear' });\nassert.deepStrictEqual(s1, { query: '', items: ['Apple', 'Pear'] });\nconst s2 = mod.appReducer(s0, { type: 'SET_QUERY', query: 'p' });\nassert.deepStrictEqual(s2, { query: 'p', items: ['Apple'] });\nassert.notStrictEqual(s1, s0);" },
  ],
};

/** Existing items that already retrieve an earlier course's idea: tagged, tiers unchanged. */
const TAG = {
  'routing-basics': { 'quiz-params-are-strings': 'express-api/handlers/params-are-strings' },
};

export function applyR2(course) {
  const used = new Set();
  for (const m of course.modules) for (const l of m.lessons) {
    for (const [slug, idea] of Object.entries(TAG[l.id] ?? {})) {
      const ex = l.exercises.find((e) => e.id === slug);
      if (!ex) throw new Error(`react-state r2: no exercise ${l.id}/${slug} to tag`);
      ex.retrieves = idea;
      used.add(`g:${l.id}`);
    }
    if (l.id === 'warmup-bridge') for (const ex of l.exercises) {
      if (WARMUP[ex.id]) { ex.retrieves = WARMUP[ex.id]; used.add(`w:${ex.id}`); }
    }
    if (RECAP[l.id]) { l.explanation = `${RECAP[l.id]}\n${l.explanation}`; used.add(`r:${l.id}`); }
    if (OPENERS[l.id]) { l.exercises = [...OPENERS[l.id], ...l.exercises]; used.add(`o:${l.id}`); }
    if (ADDED[l.id]) { l.exercises = [...l.exercises, ...ADDED[l.id]]; used.add(`a:${l.id}`); }
    for (const ex of l.exercises) {
      const extra = EXTRA_TESTS[`${l.id}/${ex.id}`];
      if (extra) { ex.tests = [...ex.tests, ...extra]; used.add(`t:${l.id}/${ex.id}`); }
    }
  }
  const expected = [
    ...Object.keys(WARMUP).map((k) => `w:${k}`), ...Object.keys(RECAP).map((k) => `r:${k}`), ...Object.keys(OPENERS).map((k) => `o:${k}`),
    ...Object.keys(ADDED).map((k) => `a:${k}`), ...Object.keys(EXTRA_TESTS).map((k) => `t:${k}`), ...Object.keys(TAG).map((k) => `g:${k}`),
  ];
  const missing = expected.filter((k) => !used.has(k));
  if (missing.length) throw new Error(`react-state r2: unknown targets ${missing.join(', ')}`);
  return course;
}
