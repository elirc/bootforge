import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';
import { t, ref, S, has, realThing, DEFER } from './_local.mjs';

const M = 'loaders-actions';

// ---------- Lesson 1: loaders ----------

const NAVIGATOR_SOLUTION = `export function createNavigator(load) {
  let state = { location: '/', data: null, pending: null, error: null };
  let current = null;
  return {
    getState: () => state,
    async navigate(to) {
      if (current) current.aborted = true;
      const signal = { aborted: false };
      current = signal;
      state = { ...state, pending: to };
      try {
        const data = await load(to, signal);
        if (signal.aborted) return false;
        state = { location: to, data, pending: null, error: null };
        return true;
      } catch (error) {
        if (signal.aborted) return false;
        state = { ...state, pending: null, error: error.message };
        return false;
      }
    },
  };
}`;

const loaders = lesson('loaders', 'Loaders: Parallel Loading, Redirects and Races', `
## Data belongs to routes

Once the router knows the matched chain, it also knows **what data the screen needs** before anything renders. A **loader** is a function attached to a route that returns that route's data. This is the difference from "fetch in an effect": an effect runs after a component renders, so a child's request cannot start until its parent has rendered, which cannot happen until the parent's own data has arrived. That is a **waterfall**: three nested components, three round trips in a row.

Loaders are known from the URL alone, so the router can start **all of them at once**:

| loaders take | waterfall | parallel |
|---|---|---|
| 100 ms, 200 ms, 300 ms | 600 ms (the sum) | 300 ms (the slowest) |

**Client State & Data Fetching** owns the cache that sits behind those requests (query keys, stale-while-revalidate, invalidation). This lesson is only about *when* the requests start and what the router does with the results. Exercises use injected fake async functions; there are no real timers or network calls.

### Worked example: running the chain's loaders

~~~js
async function runLoaders(matches, loaders, request) {
  const active = matches.filter((m) => loaders[m.id]);
  const values = await Promise.all(active.map((m) => loaders[m.id]({ params: m.params, request })));
  return Object.fromEntries(active.map((m, i) => [m.id, values[i]]));
}
~~~

Line by line: routes without a loader are skipped. \`active.map(...)\` **calls** every loader immediately, so all requests are in flight before the first \`await\`. \`Promise.all\` waits for all of them and keeps the results in input order, whichever finished first. The result is keyed by route id, so each route reads only its own data.

### Redirects and errors are results too

A loader can decide the user should be somewhere else (not logged in, the record moved) and return a **redirect** instead of data. The router then throws the other results away and navigates again. A loader that throws hands the error to that route's boundary, as the previous module showed.

### Races: the user does not wait

The user clicks "Team A" and then, before it loads, "Team B". If A's response arrives last and the router commits it, the URL says B while the screen shows A. A navigation must only be committed if it is still the **latest** one. The standard tools are a token (or \`AbortSignal\`) per navigation and a check after every \`await\`. The token-based "latest call wins" wrapper itself is built in **Forms, Validation & UX** and **Debugging Craft**; here it is applied to navigations.

${realThing('React Router: a route `loader`, read with `useLoaderData`, and `redirect()` returned or thrown from it; loaders for the matched routes run in parallel. Next.js App Router: `async` server components fetch their own data and `redirect()` from `next/navigation` plays the same role. TanStack Query: a loader typically calls `queryClient.ensureQueryData` or `prefetchQuery` with the same `queryKey` the component will use, so the cache from **Client State & Data Fetching** is filled before render.')}

### Common mistakes

- \`await\`ing loaders one by one in a \`for\` loop: a waterfall written by hand.
- Fetching a child's data inside the parent's loader "to be safe", so it is fetched twice.
- Committing whichever response arrives last instead of the response for the latest navigation.
- Rendering first and redirecting afterwards, which flashes the wrong screen.
`, [
  quiz({
    slug: 'quiz-parallel-time',
    prompt: 'A chain has three loaders taking 100 ms, 200 ms and 300 ms. The router starts them all at once. About how long until all data is ready?',
    options: ['300 ms', '600 ms', '200 ms', '100 ms'],
    answer: 0,
    hints: ['They overlap in time.'],
    explanation: 'Requests started together run concurrently, so the wait is the slowest one: 300 ms. Run one after another (a waterfall) they would take the sum, 600 ms.',
    skills: ['async-control-flow'],
  }),
  fnEx({
    slug: 'load-time',
    title: 'Waterfall vs parallel',
    difficulty: 1,
    prompt: 'Export `loadTime(durations, mode)`. `durations` is an array of milliseconds, one per loader. Return the total wait: the **sum** when `mode` is `"waterfall"`, the **maximum** when it is `"parallel"`. An empty array gives 0 in both modes.',
    fn: 'loadTime',
    starter: S('loadTime(durations, mode)'),
    solution: "export function loadTime(durations, mode) {\n  if (mode === 'waterfall') return durations.reduce((sum, d) => sum + d, 0);\n  return durations.reduce((max, d) => Math.max(max, d), 0);\n}",
    cases: [
      { args: [[100, 200, 300], 'waterfall'], expect: 600 },
      { args: [[100, 200, 300], 'parallel'], expect: 300 },
      { args: [[250], 'parallel'], expect: 250 },
      { args: [[], 'parallel'], expect: 0 },
      { args: [[], 'waterfall'], expect: 0 },
      { args: [[80, 80, 80, 80], 'waterfall'], expect: 320 },
    ],
    hints: ['Sum for sequential, max for concurrent.', '`Math.max()` with no arguments is `-Infinity`, so give the reduction a starting value of 0.'],
    explanation: 'Sequential requests add up; concurrent ones cost as much as the slowest. The gap grows with every level of nesting, which is why moving data fetching from components into route loaders is one of the most effective performance changes for a nested UI.',
  }),
  outputEx({
    slug: 'output-promise-all-order',
    title: 'Start order and result order',
    prompt: 'The fake loaders resolve through microtasks only. What does this print?',
    code: code`
      const log = [];
      const later = (value, ticks) => {
        let p = Promise.resolve();
        for (let i = 0; i < ticks; i++) p = p.then(() => {});
        return p.then(() => { log.push('done ' + value); return value; });
      };
      const loaders = { root: () => later('R', 3), team: () => later('T', 1) };
      const results = await Promise.all(['root', 'team'].map((id) => { log.push('start ' + id); return loaders[id](); }));
      console.log(log.join(', '));
      console.log(results.join(''));
    `,
    hints: ['`map` calls both loaders before anything is awaited.', '`Promise.all` returns results in input order, not in completion order.'],
    explanation: 'Both loaders start before either finishes, so both "start" entries come first. `team` needs fewer microtask hops and finishes first, but `Promise.all` still returns the values in the order of the input array: `R` then `T`.',
    skills: ['async-control-flow'],
  }),
  codeEx({
    slug: 'run-loaders',
    title: 'Run the chain\'s loaders in parallel',
    prompt: `Export \`async runLoaders(matches, loaders, request)\`.

- \`matches\` is the chain \`[{ id, params }, ...]\`; \`loaders\` maps route id → \`async ({ params, request }) => data\`. Routes without a loader are skipped.
- Start **every** loader before awaiting any of them.
- Resolve to an object \`{ [routeId]: data }\` (only routes that have a loader).
- If any loader rejects, \`runLoaders\` rejects with that error.`,
    starter: 'export async function runLoaders(matches, loaders, request) {\n  // your code here\n}\n',
    solution: `export async function runLoaders(matches, loaders, request) {
  const active = matches.filter((m) => loaders[m.id]);
  const values = await Promise.all(active.map((m) => loaders[m.id]({ params: m.params, request })));
  const data = {};
  active.forEach((m, i) => { data[m.id] = values[i]; });
  return data;
}`,
    tests: [
      t('returns data keyed by route id', `${has('runLoaders')} const p = { teamId: '7' }; const data = await mod.runLoaders([{ id: 'root', params: p }, { id: 'team', params: p }, { id: 'members', params: p }], { root: async () => ({ user: 'ana' }), members: async ({ params }) => ['m' + params.teamId] }, { url: '/teams/7/members' }); assert.deepStrictEqual(data, { root: { user: 'ana' }, members: ['m7'] });`),
      t('all loaders start before any finishes', `${has('runLoaders')} ${DEFER} const started = []; const d = { root: defer(), team: defer(), leaf: defer() }; const loaders = Object.fromEntries(Object.keys(d).map((id) => [id, () => { started.push(id); return d[id].promise; }])); const run = mod.runLoaders([{ id: 'root', params: {} }, { id: 'team', params: {} }, { id: 'leaf', params: {} }], loaders, {}); await tick(); assert.deepStrictEqual(started, ['root', 'team', 'leaf'], 'every loader must be called before the first one resolves (no waterfall)'); d.leaf.resolve('L'); d.team.resolve('T'); d.root.resolve('R'); assert.deepStrictEqual(await run, { root: 'R', team: 'T', leaf: 'L' });`),
      t('passes params and request', `${has('runLoaders')} let seen; await mod.runLoaders([{ id: 'a', params: { x: '1' } }], { a: async (arg) => { seen = arg; return 1; } }, { url: '/a' }); assert.deepStrictEqual(seen, { params: { x: '1' }, request: { url: '/a' } });`),
      t('rejects when a loader rejects', `${has('runLoaders')} await assert.rejects(mod.runLoaders([{ id: 'a', params: {} }, { id: 'b', params: {} }], { a: async () => 1, b: async () => { throw new Error('b failed'); } }, {}), /b failed/);`),
      t('no loaders at all', `${has('runLoaders')} assert.deepStrictEqual(await mod.runLoaders([{ id: 'a', params: {} }], {}, {}), {});`),
    ],
    hints: ['Filter the matches down to those with a loader, then `map` them to promises by **calling** each loader.', 'Await the whole array with `Promise.all`; do not `await` inside a loop.', 'Results come back in the same order as the filtered matches, so index `i` pairs them up.'],
    explanation: 'Calling every loader inside `map` puts all requests in flight at once; `Promise.all` then waits for the slowest. The second test holds every promise open and checks that all three loaders have already been called, which a loop with `await` inside cannot satisfy.',
    skills: ['async-control-flow'],
  }),
  spotEx({
    slug: 'spot-await-in-loop',
    title: 'Three 200 ms loaders take 600 ms',
    prompt: 'Each loader takes about 200 ms, yet the page needs 600 ms before it can render. Click the line that causes the waterfall.',
    code: code`
      async function runLoaders(matches, loaders) {
        const data = {};
        for (const match of matches) {
          data[match.id] = await loaders[match.id](match.params);
        }
        return data;
      }
    `,
    bugLines: [4],
    hints: ['When does the second loader get called?'],
    explanation: 'Line 4 awaits each loader before the loop calls the next one, so the requests run one after another. Start them all first (`matches.map(...)`) and await the array with `Promise.all`.',
    skills: ['debugging', 'async-control-flow'],
  }),
  fnEx({
    slug: 'resolve-load',
    title: 'Data, redirect or error?',
    prompt: `Export \`resolveLoad(results)\`. \`results\` lists what each loader of the chain produced, root first: \`{ id, status: 'ok', value }\`, \`{ id, status: 'redirect', to }\` or \`{ id, status: 'error', message }\`.

- If any result is a redirect, return \`{ type: 'redirect', to }\` for the **first** one (closest to the root). Redirects win over errors.
- Otherwise, if any result is an error, return \`{ type: 'error', routeId, message }\` for the first one.
- Otherwise return \`{ type: 'data', data }\` with \`data\` keyed by route id.`,
    fn: 'resolveLoad',
    starter: S('resolveLoad(results)'),
    solution: `export function resolveLoad(results) {
  const redirect = results.find((r) => r.status === 'redirect');
  if (redirect) return { type: 'redirect', to: redirect.to };
  const failed = results.find((r) => r.status === 'error');
  if (failed) return { type: 'error', routeId: failed.id, message: failed.message };
  const data = {};
  for (const r of results) data[r.id] = r.value;
  return { type: 'data', data };
}`,
    cases: [
      { args: [[{ id: 'root', status: 'ok', value: { user: 'ana' } }, { id: 'team', status: 'ok', value: { name: 'Core' } }]], expect: { type: 'data', data: { root: { user: 'ana' }, team: { name: 'Core' } } } },
      { args: [[{ id: 'root', status: 'ok', value: 1 }, { id: 'team', status: 'redirect', to: '/login' }]], expect: { type: 'redirect', to: '/login' } },
      { args: [[{ id: 'root', status: 'error', message: 'down' }, { id: 'team', status: 'redirect', to: '/teams' }]], expect: { type: 'redirect', to: '/teams' } },
      { args: [[{ id: 'root', status: 'redirect', to: '/login' }, { id: 'team', status: 'redirect', to: '/teams' }]], expect: { type: 'redirect', to: '/login' } },
      { args: [[{ id: 'root', status: 'ok', value: 1 }, { id: 'team', status: 'error', message: '404' }, { id: 'leaf', status: 'error', message: '500' }]], expect: { type: 'error', routeId: 'team', message: '404' } },
      { args: [[]], expect: { type: 'data', data: {} } },
    ],
    hints: ['`Array.prototype.find` returns the first element that matches, which is the one closest to the root.', 'Check for a redirect before checking for an error.', 'Only when there is neither do you build the data object.'],
    explanation: 'A navigation ends in exactly one of three ways. A redirect outranks everything because the user is about to leave this URL anyway, so partial data and errors for it do not matter. An error is reported with the route it came from, so the router can find the nearest boundary.',
  }),
  flashcard({
    slug: 'card-loader-vs-effect',
    front: 'Why does fetching in component effects cause waterfalls in a nested UI, and how do route loaders avoid it?',
    back: 'An effect runs only after its component renders, so a child cannot start its request until the parent\'s data has arrived and the parent has rendered it. Loaders are known from the URL, so the router starts all of them at once, before rendering.',
    explanation: 'The waterfall comes from tying the request to rendering. Tying it to the route removes the dependency between parent and child requests.',
    skills: ['async-control-flow'],
  }),
  stepsEx({
    slug: 'steps-race',
    title: 'Worked example: two quick clicks',
    prompt: 'The user clicks Team A, then Team B 50 ms later. A\'s loader takes 400 ms, B\'s takes 100 ms. Each navigation gets a number: A is 1, B is 2, and `latest` holds the newest.',
    steps: [
      { text: 'Click A: `latest = 1`, loader A starts. Click B: `latest = 2`, loader B starts. B finishes first, at 150 ms.', question: 'Should B\'s result be committed?', options: ['Yes: it is navigation 2', 'No: A started first', 'Only after A has finished loading', 'No: B was the second click'], answer: 0 },
      { text: 'B\'s navigation number (2) equals `latest` (2), so its data is committed: the URL and the screen both show Team B. At 400 ms loader A finishes.', question: 'What should happen to A\'s result?', options: ['It replaces B, being newer data', 'It is discarded', 'It is merged with B', 'It triggers a reload of B'], answer: 1 },
      { text: 'A is navigation 1 but `latest` is 2, so the result is stale and is dropped. Without that check the screen would show Team A under Team B\'s URL.', question: 'What else should happen to A\'s request when B starts?', options: ['Nothing more is needed', 'It should be retried', 'It should be aborted', 'It should be cached as B'], answer: 2 },
      { text: 'Discarding the result fixes correctness. Aborting the request (passing an `AbortSignal` to `fetch`) also stops wasting the network and the server on an answer nobody will read. A router does both: it marks the old navigation\'s signal as aborted and ignores anything that arrives for it.' },
    ],
    hints: ['Compare the navigation\'s own number with the latest one.'],
    explanation: 'Arrival order is not click order. The check "is this still the latest navigation?" after every await is what keeps the URL and the screen in agreement, and cancellation is the optimisation on top.',
    skills: ['async-control-flow'],
  }),
  codeEx({
    slug: 'with-abort',
    title: 'Abort the navigation you replaced',
    prompt: `The token-based "ignore stale results" wrapper is built in **Forms, Validation & UX** (async field checks) and **Debugging Craft** (races). A router adds one thing on top: it **tells the old request** it is no longer wanted, so the loader can stop working.

Export \`withAbort(load)\`. \`load(to, signal)\` is an injected async loader. Return an async function \`run(to)\`:

- each call creates a fresh signal object \`{ aborted: false }\` and passes it to \`load\` as the second argument;
- starting a call sets \`aborted = true\` on the **previous** call's signal (a simplified stand-in for \`AbortController\`);
- a call resolves to \`{ aborted: false, value }\` if its signal is still not aborted when \`load\` settles, otherwise to \`{ aborted: true }\`;
- a rejection of an aborted call also resolves to \`{ aborted: true }\`; a rejection of the current call is rethrown.`,
    starter: 'export function withAbort(load) {\n  // your code here\n}\n',
    solution: `export function withAbort(load) {
  let current = null;
  return async function run(to) {
    if (current) current.aborted = true;
    const signal = { aborted: false };
    current = signal;
    try {
      const value = await load(to, signal);
      return signal.aborted ? { aborted: true } : { aborted: false, value };
    } catch (error) {
      if (signal.aborted) return { aborted: true };
      throw error;
    }
  };
}`,
    tests: [
      t('a single call completes and gets a signal', `${has('withAbort')} let seen; const run = mod.withAbort(async (to, signal) => { seen = signal; return 'data:' + to; }); assert.deepStrictEqual(await run('/a'), { aborted: false, value: 'data:/a' }); assert.deepStrictEqual(seen, { aborted: false });`),
      t('a new call aborts the previous signal at once', `${has('withAbort')} ${DEFER} const signals = []; const d = defer(); const run = mod.withAbort((to, signal) => { signals.push(signal); return d.promise; }); const first = run('/a'); assert.equal(signals[0].aborted, false); const second = run('/b'); assert.equal(signals[0].aborted, true, 'the first signal must be aborted as soon as the second call starts'); assert.equal(signals[1].aborted, false); assert.notEqual(signals[0], signals[1]); d.resolve(1); assert.deepStrictEqual(await first, { aborted: true }); assert.deepStrictEqual(await second, { aborted: false, value: 1 });`),
      t('an overtaken call is aborted whatever the arrival order', `${has('withAbort')} ${DEFER} const d = { '/a': defer(), '/b': defer() }; const run = mod.withAbort((to) => d[to].promise); const first = run('/a'); const second = run('/b'); d['/a'].resolve('A'); assert.deepStrictEqual(await first, { aborted: true }); d['/b'].resolve('B'); assert.deepStrictEqual(await second, { aborted: false, value: 'B' });`),
      t('aborted rejection is swallowed, current rejection is thrown', `${has('withAbort')} ${DEFER} const d = { '/a': defer(), '/b': defer() }; const run = mod.withAbort((to) => d[to].promise); const first = run('/a'); const second = run('/b'); d['/a'].reject(new Error('old')); assert.deepStrictEqual(await first, { aborted: true }); d['/b'].reject(new Error('new')); await assert.rejects(second, /new/);`),
      t('sequential calls are not aborted', `${has('withAbort')} const signals = []; const run = mod.withAbort(async (to, signal) => { signals.push(signal); return to; }); assert.deepStrictEqual(await run('/a'), { aborted: false, value: '/a' }); assert.deepStrictEqual(await run('/b'), { aborted: false, value: '/b' }); assert.equal(signals[1].aborted, false);`),
    ],
    hints: ['Keep a reference to the signal of the call in flight in the closure.', 'At the start of each call: abort the stored signal (if any), create a new one, store it, then call `load(to, signal)`.', 'After the `await`, and in a `catch` block, look at **this call\'s own** signal to decide what to return.'],
    explanation: 'The signal object does two jobs. The loader can read it to stop early (a real `AbortSignal` passed to `fetch` cancels the request), and the wrapper reads it after the await to decide whether the result is still wanted. A finished call keeps its own signal, so a later navigation aborting it changes nothing. The plain "latest call wins" token is covered in Forms, Validation & UX and Debugging Craft; the navigator challenge combines it with this abort step.',
    skills: ['async-control-flow', 'closures'],
    reviewOf: ref(M, 'loaders', 'create-navigator'),
  }),
  parsonsEx({
    slug: 'parsons-run-loaders',
    title: 'Arrange runLoaders',
    prompt: 'Arrange the body of `runLoaders(matches, loaders)` so every loader starts before any is awaited.',
    lines: [
      'const active = matches.filter((m) => loaders[m.id]);',
      'const pending = active.map((m) => loaders[m.id](m.params));',
      'const values = await Promise.all(pending);',
      'return Object.fromEntries(active.map((m, i) => [m.id, values[i]]));',
    ],
    distractors: ['const values = await pending;'],
    hints: ['An array of promises is not itself a promise.'],
    explanation: 'Filter, start everything, wait for everything, then key the values by id. The distractor awaits an array, which resolves immediately to the same array of still-pending promises.',
    skills: ['async-control-flow'],
  }),
  fillEx({
    slug: 'fill-latest-check',
    title: 'The stale check',
    prompt: 'Complete the navigation so that only the latest one commits.',
    template: 'async function navigate(to) {\n  const mine = ___token;\n  const data = ___ load(to);\n  if (mine ___ token) return;   // a newer navigation started\n  commit(to, data);\n}',
    blanks: [['++'], ['await'], ['!==', '!=']],
    hints: ['Take a new number before loading.', 'Compare after the wait.'],
    explanation: '`++token` both advances the shared counter and gives this navigation its own number. After the await, a different counter value means the user has navigated again, so this result must not be committed.',
  }),
  codeEx({
    slug: 'create-navigator',
    title: 'Challenge: a race-safe navigator',
    difficulty: 3,
    prompt: `Export \`createNavigator(load)\`. \`load(to, signal)\` is an injected async function that returns the data for a path. Return \`{ getState, navigate }\`.

- State starts as \`{ location: '/', data: null, pending: null, error: null }\`. \`getState()\` returns the current state object.
- \`navigate(to)\` sets \`pending: to\` **synchronously** (location and data stay as they are), then awaits \`load(to, signal)\`, where \`signal\` is a fresh object \`{ aborted: false }\`.
- Starting a navigation sets \`aborted = true\` on the previous navigation's signal.
- When the load of the **latest** navigation resolves: state becomes \`{ location: to, data, pending: null, error: null }\` and \`navigate\` resolves to \`true\`.
- When the latest load rejects: \`pending\` becomes \`null\`, \`error\` becomes the error's message, location and data stay, and \`navigate\` resolves to \`false\`.
- A superseded navigation never changes the state, whether it resolves or rejects. Its \`navigate\` call resolves to \`false\`.`,
    starter: 'export function createNavigator(load) {\n  // your code here\n}\n',
    solution: NAVIGATOR_SOLUTION,
    tests: [
      t('initial state and a simple navigation', `${has('createNavigator')} const nav = mod.createNavigator(async (to) => 'data:' + to); assert.deepStrictEqual(nav.getState(), { location: '/', data: null, pending: null, error: null }); assert.equal(await nav.navigate('/a'), true); assert.deepStrictEqual(nav.getState(), { location: '/a', data: 'data:/a', pending: null, error: null });`),
      t('pending is set synchronously, old screen stays', `${has('createNavigator')} ${DEFER} const d = defer(); const nav = mod.createNavigator(() => d.promise); const p = nav.navigate('/a'); assert.deepStrictEqual(nav.getState(), { location: '/', data: null, pending: '/a', error: null }); d.resolve(1); await p; assert.equal(nav.getState().pending, null);`),
      t('slow first navigation cannot overwrite the second', `${has('createNavigator')} ${DEFER} const d = { '/a': defer(), '/b': defer() }; const nav = mod.createNavigator((to) => d[to].promise); const a = nav.navigate('/a'); const b = nav.navigate('/b'); d['/b'].resolve('B'); assert.equal(await b, true); d['/a'].resolve('A'); assert.equal(await a, false); assert.deepStrictEqual(nav.getState(), { location: '/b', data: 'B', pending: null, error: null });`),
      t('fast first navigation is still stale', `${has('createNavigator')} ${DEFER} const d = { '/a': defer(), '/b': defer() }; const nav = mod.createNavigator((to) => d[to].promise); const a = nav.navigate('/a'); const b = nav.navigate('/b'); d['/a'].resolve('A'); assert.equal(await a, false); assert.deepStrictEqual(nav.getState(), { location: '/', data: null, pending: '/b', error: null }); d['/b'].resolve('B'); await b; assert.equal(nav.getState().location, '/b');`),
      t('aborts the superseded signal', `${has('createNavigator')} ${DEFER} const signals = []; const d = defer(); const nav = mod.createNavigator((to, signal) => { signals.push(signal); return d.promise; }); nav.navigate('/a'); assert.deepStrictEqual(signals[0], { aborted: false }); const b = nav.navigate('/b'); assert.equal(signals[0].aborted, true); assert.equal(signals[1].aborted, false); d.resolve(1); await b; assert.equal(signals[1].aborted, false);`),
      t('failure of the latest navigation keeps the old screen', `${has('createNavigator')} const nav = mod.createNavigator(async (to) => { if (to === '/bad') throw new Error('load failed'); return to; }); await nav.navigate('/a'); assert.equal(await nav.navigate('/bad'), false); assert.deepStrictEqual(nav.getState(), { location: '/a', data: '/a', pending: null, error: 'load failed' }); assert.equal(await nav.navigate('/c'), true); assert.equal(nav.getState().error, null);`),
      t('failure of a superseded navigation is ignored', `${has('createNavigator')} ${DEFER} const d = { '/a': defer(), '/b': defer() }; const nav = mod.createNavigator((to) => d[to].promise); const a = nav.navigate('/a'); const b = nav.navigate('/b'); d['/a'].reject(new Error('old')); assert.equal(await a, false); assert.deepStrictEqual(nav.getState(), { location: '/', data: null, pending: '/b', error: null }); d['/b'].resolve('B'); await b;`),
    ],
    hints: ['Keep `state` and a reference to the current navigation\'s signal in the closure.', 'In `navigate`: abort the previous signal, create a new one, store it, set `pending`, then `await load(to, signal)` inside `try/catch`.', 'After the await (in both the success and the failure path) check `signal.aborted` first and return `false` without touching the state if it is set.'],
    explanation: 'The signal object does two jobs: `load` can read it to stop work early, and the navigator reads it after the await to decide whether the result is still wanted. Because the check runs in both the success and the failure path, a slow or failing old navigation can never overwrite the state of a newer one. Keeping the old location and data while `pending` is set is what lets the UI keep showing the current page with a progress indicator.',
    skills: ['async-control-flow', 'closures'],
  }),
  quiz({
    slug: 'quiz-redirect-before-render',
    prompt: 'A loader finds that the requested invoice now lives at another URL. Where should the redirect happen?',
    options: ['In the loader, before rendering', 'In an effect, after the page has rendered', 'In the error boundary of the route', 'In the link that was clicked'],
    answer: 0,
    hints: ['Which option avoids showing the wrong screen?'],
    explanation: 'A loader runs before rendering, so returning a redirect from it means the user never sees a half-rendered wrong page. Redirecting from an effect renders first and flashes; the link cannot know the invoice has moved.',
  }),
]);

// ---------- Lesson 2: actions, revalidation, navigation state, scroll/focus ----------

const RUN_SUBMISSION_SOLUTION = `export async function runSubmission({ action, revalidate, formData, onState }) {
  onState('submitting');
  let result;
  try {
    result = await action(formData);
  } catch (error) {
    onState('idle');
    return { type: 'error', message: error.message };
  }
  if (result && result.redirect) {
    onState('idle');
    return { type: 'redirect', to: result.redirect };
  }
  onState('loading');
  const data = await revalidate();
  onState('idle');
  return { type: 'done', actionData: result, data };
}`;

const actions = lesson('actions-navigation-state', 'Actions, Revalidation, Pending UI and Scroll/Focus', `
## Writes go through the router too

A loader reads; an **action** writes. When a form is submitted, the router calls the action of the route the form posts to, with the form's data. The important part is what happens **next**: the data on screen was loaded before the write, so it is now stale. The router therefore **revalidates**, which means it runs the loaders of the current chain again, and the UI updates without any hand-written "refetch the list" code. (The UX of the form itself, from validation messages to disabled buttons, is owned by **Forms, Validation & UX**.)

That gives a navigation three states, which is all the UI needs for pending indicators:

| state | meaning | typical UI |
|---|---|---|
| \`idle\` | nothing in flight | normal |
| \`submitting\` | an action is running | disable the submit button, "Saving…" |
| \`loading\` | loaders are running (a navigation, or revalidation after an action) | progress bar, dim the old page |

### Worked example: one submission

~~~js
onState('submitting');
const result = await action(formData);       // the write
if (result?.redirect) return go(result.redirect);
onState('loading');
const data = await revalidate();             // re-run the loaders of the current chain
onState('idle');
~~~

Line by line: the state becomes \`submitting\` before the write starts. If the action answers with a redirect (the usual reply to "create": go to the new record), the target page will load its own data, so the current page is not revalidated. Otherwise the state moves to \`loading\` while the loaders run again, and to \`idle\` when fresh data has arrived. If the action **throws**, this simplified model reports the error and skips revalidation. Do not read that as "nothing was written": a throw can come after part of the write has happened, so a real action should make its write atomic (a transaction), and reloading after a failure is the safe choice when it cannot.

### Optimistic UI from pending state

While a submission is in flight, the router knows the form data. The UI can **derive** what the list will look like (the new row greyed out, the deleted row hidden) from "server data + pending submissions", with no extra store. When the revalidated data arrives, the pending submission is gone and the real row takes its place. **Client State & Data Fetching** covers optimistic updates in a cache; this is the same idea with the router holding the pending write.

### Scroll and focus are part of navigation

A full page load resets scroll and focus, and screen readers announce the new page. A client-side navigation does none of that unless the app does it:

- **Scroll**: on a new navigation (push/replace) go to the top, or to the \`#hash\` target; on back/forward (pop) **restore** the position that entry had.
- **Focus**: move focus to the new page's main heading or main region, and announce the new title. Otherwise a keyboard or screen-reader user is left on a link that may no longer exist, with no sign that anything changed.

${realThing('React Router: a route `action`, the `<Form>` component and `useSubmit`, `useNavigation().state` with exactly the values `idle` / `submitting` / `loading`, `useFetcher` for writes that do not navigate, `shouldRevalidate` to tune revalidation, and `<ScrollRestoration />`. Next.js App Router: server actions passed to a form\'s `action`, `revalidatePath` / `revalidateTag` to refresh data, and the `useFormStatus` and `useOptimistic` hooks from React. TanStack Query: `useMutation` with `invalidateQueries` on success.')}

### Common mistakes

- Updating the list by hand after a write **and** forgetting some other place that shows the same data. Revalidation fixes every loader at once.
- Leaving the button enabled while \`submitting\`, which invites a double submit.
- Scrolling to the top on back/forward, which loses the user's place in a long list.
- Treating focus management as optional polish. For keyboard and screen-reader users it is the navigation.
`, [
  quiz({
    slug: 'quiz-after-action',
    prompt: 'A form\'s action renames a team and returns normally (no redirect). What does the router do next by default?',
    options: ['Re-runs the current chain\'s loaders', 'Reloads the whole document from the server', 'Nothing until the user navigates', 'Clears all cached data in the app'],
    answer: 0,
    hints: ['The data on screen was read before the write.'],
    explanation: 'After an action the loaded data may be stale, so the router revalidates: it runs the loaders for the matched routes again and re-renders with the result. No manual refetch is needed in the component.',
    skills: ['state-management'],
  }),
  pureFnEx({
    slug: 'nav-reducer',
    title: 'The navigation state machine',
    prompt: `Export \`navReducer(state, event)\`. State is \`{ status, location, to }\` with \`status\` one of \`'idle' | 'loading' | 'submitting'\`; \`to\` is \`null\` when idle.

| event | allowed when | next state |
|---|---|---|
| \`{ type: 'navigate', to }\` | any status | \`loading\`, \`to\` set |
| \`{ type: 'submit', to }\` | any status | \`submitting\`, \`to\` set |
| \`{ type: 'action-done' }\` | \`submitting\` | \`loading\` (same \`to\`) |
| \`{ type: 'loaded' }\` | \`loading\` | \`idle\`, \`location\` = old \`to\`, \`to: null\` |
| \`{ type: 'failed' }\` | \`loading\` or \`submitting\` | \`idle\`, \`location\` unchanged, \`to: null\` |

Any other event, or an event that is not allowed in the current status, returns the **same state object**. Never mutate \`state\`.`,
    fn: 'navReducer',
    starter: S('navReducer(state, event)'),
    solution: `export function navReducer(state, event) {
  switch (event.type) {
    case 'navigate':
      return { status: 'loading', location: state.location, to: event.to };
    case 'submit':
      return { status: 'submitting', location: state.location, to: event.to };
    case 'action-done':
      return state.status === 'submitting' ? { ...state, status: 'loading' } : state;
    case 'loaded':
      return state.status === 'loading' ? { status: 'idle', location: state.to, to: null } : state;
    case 'failed':
      return state.status === 'idle' ? state : { status: 'idle', location: state.location, to: null };
    default:
      return state;
  }
}`,
    cases: [
      { args: [{ status: 'idle', location: '/', to: null }, { type: 'navigate', to: '/teams' }], expect: { status: 'loading', location: '/', to: '/teams' } },
      { args: [{ status: 'loading', location: '/', to: '/teams' }, { type: 'loaded' }], expect: { status: 'idle', location: '/teams', to: null } },
      { args: [{ status: 'idle', location: '/teams', to: null }, { type: 'submit', to: '/teams' }], expect: { status: 'submitting', location: '/teams', to: '/teams' } },
      { args: [{ status: 'submitting', location: '/teams', to: '/teams' }, { type: 'action-done' }], expect: { status: 'loading', location: '/teams', to: '/teams' } },
      { args: [{ status: 'submitting', location: '/teams', to: '/teams/new' }, { type: 'failed' }], expect: { status: 'idle', location: '/teams', to: null } },
      { args: [{ status: 'loading', location: '/a', to: '/b' }, { type: 'navigate', to: '/c' }], expect: { status: 'loading', location: '/a', to: '/c' } },
      { args: [{ status: 'idle', location: '/a', to: null }, { type: 'loaded' }], expect: { status: 'idle', location: '/a', to: null } },
      { args: [{ status: 'submitting', location: '/a', to: '/a' }, { type: 'loaded' }], expect: { status: 'submitting', location: '/a', to: '/a' } },
      { args: [{ status: 'loading', location: '/a', to: '/b' }, { type: 'action-done' }], expect: { status: 'loading', location: '/a', to: '/b' } },
      { args: [{ status: 'idle', location: '/a', to: null }, { type: 'nonsense' }], expect: { status: 'idle', location: '/a', to: null } },
    ],
    hints: ['A `switch` on `event.type` with one case per row of the table.', 'For the guarded events, check `state.status` and return `state` itself when the event is not allowed.', '`loaded` is the only event that changes `location`: it becomes the old `to`.'],
    explanation: 'The location only changes when loading finishes, so the old page stays on screen (with a pending indicator) for the whole wait. `submitting` always passes through `loading` on its way back to `idle`, because a successful action is followed by revalidation. Guarding each event against the current status keeps late or duplicate events from corrupting the state.',
    skills: ['reducers', 'state-management'],
    reviewOf: ref(M, 'actions-navigation-state', 'run-submission'),
  }),
  outputEx({
    slug: 'output-nav-states',
    title: 'States of one submission',
    prompt: 'What does this print?',
    code: code`
      const states = [];
      const onState = (s) => states.push(s);
      const action = async (form) => ({ ok: true, name: form.name });
      const revalidate = async () => ['Core', 'Web'];

      onState('submitting');
      const result = await action({ name: 'Web' });
      onState('loading');
      const data = await revalidate();
      onState('idle');
      console.log(states.join(' > '));
      console.log(result.name, data.length);
    `,
    hints: ['Follow the `onState` calls in order.'],
    explanation: 'A successful submission passes through all three states: `submitting` while the action runs, `loading` while the loaders run again, and `idle` when fresh data is in. The UI reads that single value to disable the button and show progress.',
  }),
  codeEx({
    slug: 'run-submission',
    title: 'Challenge: action, then revalidate',
    difficulty: 3,
    prompt: `Export \`async runSubmission({ action, revalidate, formData, onState })\`. \`action(formData)\` and \`revalidate()\` are injected async functions; \`onState(status)\` records each state change.

1. Call \`onState('submitting')\`, then await \`action(formData)\`.
2. If the action **throws**: \`onState('idle')\`, resolve to \`{ type: 'error', message }\`. Do **not** revalidate.
3. If the result has a truthy \`redirect\` property: \`onState('idle')\`, resolve to \`{ type: 'redirect', to: result.redirect }\`. Do **not** revalidate.
4. Otherwise: \`onState('loading')\`, await \`revalidate()\`, \`onState('idle')\`, resolve to \`{ type: 'done', actionData: result, data }\`. This includes results that carry validation errors: the action ran, so the data is reloaded.

The action may resolve to \`undefined\` or \`null\`.`,
    starter: 'export async function runSubmission({ action, revalidate, formData, onState }) {\n  // your code here\n}\n',
    solution: RUN_SUBMISSION_SOLUTION,
    tests: [
      t('success: submitting > loading > idle, with fresh data', `${has('runSubmission')} const states = []; let received; const out = await mod.runSubmission({ action: async (fd) => { received = fd; return { ok: true }; }, revalidate: async () => ['a', 'b'], formData: { name: 'Web' }, onState: (s) => states.push(s) }); assert.deepStrictEqual(states, ['submitting', 'loading', 'idle']); assert.deepStrictEqual(received, { name: 'Web' }); assert.deepStrictEqual(out, { type: 'done', actionData: { ok: true }, data: ['a', 'b'] });`),
      t('revalidation waits for the action', `${has('runSubmission')} ${DEFER} const d = defer(); const order = []; const run = mod.runSubmission({ action: () => { order.push('action'); return d.promise; }, revalidate: async () => { order.push('revalidate'); return 1; }, formData: {}, onState: (s) => order.push(s) }); await tick(); assert.deepStrictEqual(order, ['submitting', 'action'], 'loaders must not re-run before the write finished'); d.resolve({}); await run; assert.deepStrictEqual(order, ['submitting', 'action', 'loading', 'revalidate', 'idle']);`),
      t('stays in loading until revalidation has finished', `${has('runSubmission')} ${DEFER} const d = defer(); const states = []; const run = mod.runSubmission({ action: async () => ({ ok: true }), revalidate: () => d.promise, formData: {}, onState: (s) => states.push(s) }); await tick(); assert.deepStrictEqual(states, ['submitting', 'loading'], 'idle must not be reported while the loaders are still running'); d.resolve('fresh'); assert.deepStrictEqual(await run, { type: 'done', actionData: { ok: true }, data: 'fresh' }); assert.deepStrictEqual(states, ['submitting', 'loading', 'idle']);`),
      t('redirect: no revalidation', `${has('runSubmission')} const states = []; let revalidated = 0; const out = await mod.runSubmission({ action: async () => ({ redirect: '/teams/9' }), revalidate: async () => { revalidated++; }, formData: {}, onState: (s) => states.push(s) }); assert.deepStrictEqual(out, { type: 'redirect', to: '/teams/9' }); assert.equal(revalidated, 0); assert.deepStrictEqual(states, ['submitting', 'idle']);`),
      t('thrown error: no revalidation, back to idle', `${has('runSubmission')} const states = []; let revalidated = 0; const out = await mod.runSubmission({ action: async () => { throw new Error('db down'); }, revalidate: async () => { revalidated++; }, formData: {}, onState: (s) => states.push(s) }); assert.deepStrictEqual(out, { type: 'error', message: 'db down' }); assert.equal(revalidated, 0); assert.deepStrictEqual(states, ['submitting', 'idle']);`),
      t('validation errors are action data and still revalidate', `${has('runSubmission')} let revalidated = 0; const out = await mod.runSubmission({ action: async () => ({ errors: { name: 'required' } }), revalidate: async () => { revalidated++; return 'fresh'; }, formData: {}, onState: () => {} }); assert.deepStrictEqual(out, { type: 'done', actionData: { errors: { name: 'required' } }, data: 'fresh' }); assert.equal(revalidated, 1);`),
      t('an action may return nothing', `${has('runSubmission')} const out = await mod.runSubmission({ action: async () => undefined, revalidate: async () => 1, formData: {}, onState: () => {} }); assert.deepStrictEqual(out, { type: 'done', actionData: undefined, data: 1 });`),
    ],
    hints: ['Wrap only the `action` call in `try/catch`; the catch branch reports `idle` and returns the error result.', 'Check `result && result.redirect` before moving to `loading`.', 'On the normal path the order is: `onState("loading")`, `await revalidate()`, `onState("idle")`, return.'],
    explanation: 'The function is the action half of a router in miniature. Each exit path leaves the state at `idle`, and revalidation happens exactly when a write may have changed the data shown on the current page. A redirect skips it because the destination runs its own loaders; a thrown error skips it in this model, which is only safe when the action\'s write is atomic (a throw after a partial write would leave the screen stale).',
    skills: ['async-control-flow', 'state-management'],
  }),
  fnEx({
    slug: 'loaders-to-run',
    title: 'Which loaders must run?',
    prompt: `Export \`loadersToRun(prev, next, options)\`. \`prev\` and \`next\` are chains \`[{ id, pathname }, ...]\`; \`options\` is \`{ afterAction, searchChanged }\` (booleans). Return the ids of the routes in \`next\` whose loaders must run, in chain order:

- after an action, or when the search string changed: **all** of them;
- otherwise only the routes that are new or changed: every route from the first index where \`prev\` and \`next\` differ in \`id\` **or** \`pathname\` (or where \`prev\` has ended).`,
    fn: 'loadersToRun',
    starter: S('loadersToRun(prev, next, options)'),
    solution: `export function loadersToRun(prev, next, options) {
  if (options.afterAction || options.searchChanged) return next.map((m) => m.id);
  let i = 0;
  while (i < prev.length && i < next.length && prev[i].id === next[i].id && prev[i].pathname === next[i].pathname) i++;
  return next.slice(i).map((m) => m.id);
}`,
    cases: [
      { args: [[{ id: 'root', pathname: '/' }, { id: 'team', pathname: '/teams/7' }, { id: 'members', pathname: '/teams/7/members' }], [{ id: 'root', pathname: '/' }, { id: 'team', pathname: '/teams/7' }, { id: 'settings', pathname: '/teams/7/settings' }], { afterAction: false, searchChanged: false }], expect: ['settings'] },
      { args: [[{ id: 'root', pathname: '/' }, { id: 'team', pathname: '/teams/7' }, { id: 'members', pathname: '/teams/7/members' }], [{ id: 'root', pathname: '/' }, { id: 'team', pathname: '/teams/8' }, { id: 'members', pathname: '/teams/8/members' }], { afterAction: false, searchChanged: false }], expect: ['team', 'members'] },
      { args: [[{ id: 'root', pathname: '/' }, { id: 'team', pathname: '/teams/7' }], [{ id: 'root', pathname: '/' }, { id: 'team', pathname: '/teams/7' }], { afterAction: true, searchChanged: false }], expect: ['root', 'team'] },
      { args: [[{ id: 'root', pathname: '/' }, { id: 'list', pathname: '/items' }], [{ id: 'root', pathname: '/' }, { id: 'list', pathname: '/items' }], { afterAction: false, searchChanged: true }], expect: ['root', 'list'] },
      { args: [[], [{ id: 'root', pathname: '/' }, { id: 'home', pathname: '/' }], { afterAction: false, searchChanged: false }], expect: ['root', 'home'] },
      { args: [[{ id: 'root', pathname: '/' }, { id: 'home', pathname: '/' }], [{ id: 'root', pathname: '/' }, { id: 'home', pathname: '/' }], { afterAction: false, searchChanged: false }], expect: [] },
    ],
    hints: ['Handle the two "run everything" options first.', 'Otherwise find the length of the common prefix, where "common" means same id **and** same pathname.', 'Everything in `next` from that index on needs its loader.'],
    explanation: 'On a plain navigation, layouts that are unchanged keep the data they already have, which is the data-side payoff of persistent layouts. A write can affect any loader, and loaders may read the search string, so those two cases reload the whole chain. This is a simplified default; real routers let a route opt out or in.',
  }),
  spotEx({
    slug: 'spot-no-revalidate',
    title: 'The new team is missing until reload',
    prompt: 'After the "Create team" form is submitted (the action returns `{ ok: true }`), the sidebar and the team list still show the old teams until the user reloads the page. Click the faulty line.',
    code: code`
      async function runSubmission({ action, revalidate, formData, onState }) {
        onState('submitting');
        const result = await action(formData);
        if (result.redirect) return { type: 'redirect', to: result.redirect };
        onState('loading');
        const data = result.errors ? await revalidate() : null;
        onState('idle');
        return { type: 'done', actionData: result, data };
      }
    `,
    bugLines: [6],
    hints: ['Trace the successful result `{ ok: true }`: is `revalidate` called?'],
    explanation: 'Line 6 revalidates only when the action returned validation errors, which is backwards: for a successful write `data` is `null` and no loader runs again. Revalidation must happen after every action that did not redirect (`const data = await revalidate();`).',
    skills: ['debugging', 'state-management'],
  }),
  pureFnEx({
    slug: 'optimistic-items',
    title: 'Derive optimistic rows from pending submissions',
    prompt: `Export \`optimisticItems(items, pending)\`. \`items\` is the loaded list \`[{ id, title }]\`. \`pending\` lists submissions still in flight, in order:

- \`{ intent: 'create', tempId, title }\` → append \`{ id: tempId, title, pending: true }\`;
- \`{ intent: 'rename', id, title }\` → that row gets the new title and \`pending: true\`;
- \`{ intent: 'delete', id }\` → that row is removed.

Submissions for ids that are not in the list are ignored. Return a **new** array. Neither \`items\` nor any of its row objects may be modified.`,
    fn: 'optimisticItems',
    starter: S('optimisticItems(items, pending)'),
    solution: `export function optimisticItems(items, pending) {
  let out = [...items];
  for (const sub of pending) {
    if (sub.intent === 'create') out.push({ id: sub.tempId, title: sub.title, pending: true });
    else if (sub.intent === 'rename') out = out.map((row) => (row.id === sub.id ? { ...row, title: sub.title, pending: true } : row));
    else if (sub.intent === 'delete') out = out.filter((row) => row.id !== sub.id);
  }
  return out;
}`,
    cases: [
      { args: [[{ id: 1, title: 'A' }, { id: 2, title: 'B' }], []], expect: [{ id: 1, title: 'A' }, { id: 2, title: 'B' }] },
      { args: [[{ id: 1, title: 'A' }], [{ intent: 'create', tempId: 'tmp-1', title: 'New' }]], expect: [{ id: 1, title: 'A' }, { id: 'tmp-1', title: 'New', pending: true }] },
      { args: [[{ id: 1, title: 'A' }, { id: 2, title: 'B' }], [{ intent: 'rename', id: 2, title: 'Beta' }]], expect: [{ id: 1, title: 'A' }, { id: 2, title: 'Beta', pending: true }] },
      { args: [[{ id: 1, title: 'A' }, { id: 2, title: 'B' }], [{ intent: 'delete', id: 1 }]], expect: [{ id: 2, title: 'B' }] },
      { args: [[{ id: 1, title: 'A' }], [{ intent: 'create', tempId: 'tmp-1', title: 'New' }, { intent: 'rename', id: 'tmp-1', title: 'Newer' }, { intent: 'delete', id: 1 }]], expect: [{ id: 'tmp-1', title: 'Newer', pending: true }] },
      { args: [[{ id: 1, title: 'A' }], [{ intent: 'rename', id: 99, title: 'X' }, { intent: 'delete', id: 98 }]], expect: [{ id: 1, title: 'A' }] },
    ],
    hints: ['Start from a copy of `items` and apply the submissions in order.', 'Use `map` with a spread for rename and `filter` for delete, so no existing row object is changed.', 'A later submission can target a row that an earlier one created.'],
    explanation: 'The displayed list is a pure function of server data and pending writes. Nothing is stored, so there is nothing to roll back: when a submission settles it leaves `pending`, the revalidated `items` arrive, and the derived list is correct again. The inputs are frozen in the tests, so any in-place edit fails.',
    skills: ['immutability', 'state-management'],
  }),
  fnEx({
    slug: 'scroll-target',
    title: 'Where should the page scroll?',
    prompt: `Export \`scrollTarget(nav, saved)\`. \`nav\` is \`{ type, key, hash }\`: \`type\` is \`'PUSH'\`, \`'REPLACE'\` or \`'POP'\` (back/forward), \`key\` identifies the history entry, \`hash\` is \`''\` or like \`'#pricing'\`. \`saved\` maps entry keys to saved scroll positions.

- \`POP\`: return \`{ kind: 'position', y }\` with the saved position for \`nav.key\`, or 0 when none was saved.
- \`PUSH\` / \`REPLACE\` with a hash: \`{ kind: 'element', id }\` (the hash without \`#\`).
- \`PUSH\` / \`REPLACE\` without a hash: \`{ kind: 'position', y: 0 }\`.`,
    fn: 'scrollTarget',
    starter: S('scrollTarget(nav, saved)'),
    solution: `export function scrollTarget(nav, saved) {
  if (nav.type === 'POP') return { kind: 'position', y: saved[nav.key] ?? 0 };
  if (nav.hash) return { kind: 'element', id: nav.hash.slice(1) };
  return { kind: 'position', y: 0 };
}`,
    cases: [
      { args: [{ type: 'PUSH', key: 'k2', hash: '' }, { k1: 900 }], expect: { kind: 'position', y: 0 } },
      { args: [{ type: 'POP', key: 'k1', hash: '' }, { k1: 900 }], expect: { kind: 'position', y: 900 } },
      { args: [{ type: 'POP', key: 'k9', hash: '' }, { k1: 900 }], expect: { kind: 'position', y: 0 } },
      { args: [{ type: 'PUSH', key: 'k3', hash: '#pricing' }, {}], expect: { kind: 'element', id: 'pricing' } },
      { args: [{ type: 'REPLACE', key: 'k3', hash: '' }, { k3: 400 }], expect: { kind: 'position', y: 0 } },
      { args: [{ type: 'POP', key: 'k1', hash: '#faq' }, { k1: 120 }], expect: { kind: 'position', y: 120 } },
      { args: [{ type: 'POP', key: 'k0', hash: '' }, { k0: 0 }], expect: { kind: 'position', y: 0 } },
    ],
    hints: ['Decide on `nav.type` first: back/forward restores, everything else starts fresh.', 'Use `??` for the default so a saved position of 0 is not confused with "nothing saved".'],
    explanation: 'Back and forward return to a place the user has already been, so the position they left is restored (keyed by history entry, since the same URL can appear twice in the history). A new navigation starts at the top, unless the URL names an element to jump to.',
  }),
  quiz({
    slug: 'quiz-focus-after-nav',
    prompt: 'After a client-side navigation, a screen-reader user hears nothing and their focus is still on the link they activated. What should the app do?',
    options: ['Move focus to the new main heading', 'Reload the document on every navigation', 'Scroll the window to the top of the page', 'Remove focus from the page entirely'],
    answer: 0,
    hints: ['What does a full page load do for free that a client navigation does not?'],
    explanation: 'A document load resets focus and makes assistive technology announce the new page. A client-side navigation only swaps DOM nodes, so the app must move focus (typically to the `h1` or main region) and announce the change. Scrolling alone is invisible to a screen reader.',
  }),
  matchEx({
    slug: 'match-nav-state-ui',
    title: 'State to UI',
    prompt: 'Match each navigation state or situation to the UI it calls for.',
    pairs: [
      ['`submitting`', 'disable the submit button'],
      ['`loading` after a link click', 'show a progress bar over the old page'],
      ['`idle`', 'no pending indicator at all'],
      ['pending "create" submission', 'show the new row greyed out'],
      ['back button pressed', 'restore the saved scroll position'],
    ],
    hints: ['Which state means a write is in flight?'],
    explanation: 'One navigation state value drives all pending UI. The old page stays visible while loading, the button is locked while submitting, and a pending submission can be shown optimistically.',
  }),
  parsonsEx({
    slug: 'parsons-submission',
    title: 'Arrange a submission',
    prompt: 'Arrange the success path of a form submission.',
    lines: [
      "onState('submitting');",
      'const result = await action(formData);',
      "if (result?.redirect) return { type: 'redirect', to: result.redirect };",
      "onState('loading');",
      'const data = await revalidate();',
      "onState('idle');",
      "return { type: 'done', actionData: result, data };",
    ],
    hints: ['The write comes before the re-read.', 'A redirect leaves before revalidation.'],
    explanation: 'Submitting, the write, the redirect check, loading, the re-read, idle, and the result. Revalidating before the action finished would re-read the old data.',
    skills: ['async-control-flow'],
  }),
  flashcard({
    slug: 'card-real-data-apis',
    front: 'Map "read for a route", "write from a form" and "refresh after a write" to React Router, Next.js App Router and TanStack Query names.',
    back: 'React Router: `loader`, `action`, automatic revalidation (`shouldRevalidate`). Next.js: async server components, server actions, `revalidatePath`/`revalidateTag`. TanStack Query: `useQuery` with a `queryKey`, `useMutation`, `invalidateQueries`.',
    explanation: 'Three libraries, one cycle: read data for what is on screen, perform a write, then mark the read data stale so it is fetched again.',
  }),
]);

export default module_(M, 'Loaders, Actions and Navigation State', [loaders, actions]);
