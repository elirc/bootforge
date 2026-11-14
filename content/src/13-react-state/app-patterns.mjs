// App patterns module for react-state (wave 15, agent c06): routing with React Router (real components in
// MemoryRouter), server state with TanStack Query (concepts; the result shape is injected as a prop, the library
// is not installed), and React 19 form actions (concepts and a plain action function: the grader runs React 18).
import { lesson, quiz, writtenEx, componentEx, codeEx, fnEx, code } from '../_lib.mjs';

/** Action tests: the export exists, and `form({ title })` builds a FormData. */
const ACTION_PRELUDE = `assert.equal(typeof mod.makeCreateTaskAction, 'function', 'export a function named makeCreateTaskAction');\nconst form = (fields) => { const fd = new FormData(); for (const [k, v] of Object.entries(fields)) fd.append(k, v); return fd; };\n`;

/** First line of every component test: the export exists, plus helpers. */
const need = (name) => `assert.equal(typeof mod.${name}, 'function', 'export a component named ${name}');\nconst h = React.createElement;\nconst absent = (el, msg) => assert.ok(el === null, msg || 'expected no matching element');\nconst user = rtl.userEvent.setup({ delay: null, pointerEventsCheck: 0 });\n`;
/** Router tests: render the learner's component inside a MemoryRouter at a given URL. */
const routed = `const { MemoryRouter } = await import('react-router-dom');\nconst at = (url, el) => rtl.render(h(MemoryRouter, { initialEntries: [url], future: { v7_startTransition: true, v7_relativeSplatPath: true } }, el));\nconst heading = () => rtl.screen.getByRole('heading', { hidden: true, level: 1 }).textContent;\n`;

const core = (spec) => componentEx({ tier: 'core', difficulty: 2, ...spec });
const explain = ({ slug, title, prompt, rubric, solution, hint, explanation, skills }) =>
  writtenEx({ slug, title, prompt, rubric, solution, difficulty: 2, tier: 'core', skills, hints: [hint], explanation });

// ---------------------------------------------------------------- routing-basics

const APP_ROUTES = code`
  import { Routes, Route, Link } from 'react-router-dom';

  export function AppRoutes() {
    return (
      <div>
        <nav aria-label="Main">
          <Link to="/">Tasks</Link> <Link to="/about">About</Link>
        </nav>
        <Routes>
          <Route path="/" element={<h1>Tasks</h1>} />
          <Route path="/about" element={<h1>About</h1>} />
          <Route path="*" element={<h1>Page not found</h1>} />
        </Routes>
      </div>
    );
  }
`;

const TASKS = `[{ id: 't1', title: 'Write tests' }, { id: 't2', title: 'Fix login' }]`;

const routingBasics = lesson(
  'routing-basics',
  'Routes, Params and Links (React Router)',
  `
## One page, many screens

A single-page app shows different screens for different URLs without reloading the page. A **router** reads the
current URL and decides which component to render. React Router is the most common choice; this lesson uses its
version 6 API (\`react-router-dom\`). Version 7 keeps the same components and hooks for everything here and ships them
from the package \`react-router\`.

\`\`\`jsx
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';

function App() {
  return (
    <BrowserRouter>
      <nav>
        <Link to="/">Tasks</Link> <Link to="/tasks/new">New task</Link>
      </nav>
      <Routes>
        <Route path="/" element={<TaskList />} />
        <Route path="/tasks/:taskId" element={<TaskDetail />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
}
\`\`\`

- **\`<Routes>\`** picks the one \`<Route>\` whose \`path\` best matches the URL and renders its \`element\`.
- **\`:taskId\`** is a URL parameter. Inside the matched element, \`useParams()\` returns \`{ taskId: 't1' }\` for
  \`/tasks/t1\`. Parameters are always **strings**, and the id may not exist: the detail screen must handle "not found".
- **\`path="*"\`** matches anything the other routes did not: your 404 screen.
- **\`<Link to>\`** renders an \`<a href>\`, but a click changes the URL through the History API and re-renders, with no
  full page load, so state such as a half-typed search survives. A plain \`<a href="/about">\` reloads the whole app.
- **\`useNavigate()\`** returns a function for navigating from code, for example \`navigate('/tasks/' + id)\` after a
  create form succeeds.
- **\`<NavLink>\`** is a Link that knows when it is active and sets \`aria-current="page"\`, so screen readers announce
  the current section and CSS can style it.

### The URL is state

Anything a user may want to bookmark, share or keep after a reload belongs in the URL: the open record (\`/tasks/t1\`),
the page number, the active filter (\`/tasks?status=done\`). \`useSearchParams()\` reads and writes the query string like
a piece of state: \`const [params, setParams] = useSearchParams(); params.get('status')\`.

### Testing routed components

\`BrowserRouter\` reads the real browser address bar. Tests use **\`MemoryRouter\`**, which keeps the history in memory
and starts wherever you say:

\`\`\`jsx
render(
  <MemoryRouter initialEntries={['/tasks/t2']}>
    <AppRoutes />
  </MemoryRouter>
);
\`\`\`

That is exactly how the exercises below are graded: your component renders \`<Routes>\` and \`<Link>\`s, and the tests wrap
it in a \`MemoryRouter\`, so do **not** put a router inside your component.

### Common mistakes

- Using \`<a href>\` for in-app navigation: every click reloads the app and throws away its state.
- Forgetting the \`*\` route, so a mistyped URL renders a blank page.
- Treating \`useParams()\` values as numbers or as always valid. Look the record up and render a "not found" state.
- Keeping the selected tab or filter only in \`useState\`: the back button and a shared link lose it.
`,
  [
    quiz({
      slug: 'quiz-link-vs-anchor',
      prompt: 'Inside a React Router app, why do you write `<Link to="/about">About</Link>` instead of `<a href="/about">About</a>`?',
      options: [
        'Link changes the URL and re-renders in place; a plain anchor reloads the whole app and loses its state',
        'A plain anchor is ignored by React Router, so the URL changes but the screen stays on the old route',
        'Link prefetches the next screen\'s data, so it opens faster',
        'Anchors cannot point at paths inside the same app',
      ],
      answer: 0,
      explanation:
        'Both render an `<a href>`. Link adds a click handler that calls the History API and lets the router re-render, so nothing reloads and in-memory state survives. A plain anchor does work, it just costs a full page load: the server sends the app again and every piece of state starts over. React Router v6 does not prefetch data on its own.',
    }),
    quiz({
      slug: 'quiz-url-as-state',
      prompt: 'A task list has a "Done / Open / All" filter. Users complain that the back button and shared links forget the filter. Where should the filter live?',
      options: [
        'In useState in the list component',
        'In the URL query string, for example `?status=done`, read with useSearchParams',
        'In localStorage, so it is restored on the next visit',
        'In a context provider at the app root',
      ],
      answer: 1,
      explanation:
        'Bookmarks, shared links and the back button only see the URL. Putting the filter in the query string makes it part of navigation history. useState, context and localStorage all keep it inside one browser tab or device, so a shared link still opens on the default filter.',
    }),
    quiz({
      slug: 'quiz-params-are-strings', tier: 'core',
      prompt: 'The route is `/tasks/:taskId` and the URL is `/tasks/42`. What does `useParams()` return?',
      options: ['`{ taskId: 42 }`', "`{ taskId: '42' }`", "`['42']`", "`{ id: '42' }`"],
      answer: 1,
      explanation:
        'Params come from the URL text, so they are always strings, keyed by the name after the colon. Compare with `String(task.id) === taskId` or convert explicitly, and handle the case where no record has that id.',
    }),
    quiz({
      slug: 'quiz-navlink-current',
      prompt: 'What does `<NavLink to="/settings">Settings</NavLink>` add over a plain Link while the URL is `/settings`?',
      options: [
        'It marks itself `aria-current="page"` and gets an active class, so users and screen readers know where they are',
        'It disables itself so the user cannot navigate to the page they are on',
        'It prevents the route from re-rendering when it is clicked again',
        'Nothing at runtime: NavLink is an alias kept for older versions',
      ],
      answer: 0,
      explanation:
        'NavLink compares its `to` with the current location. When it matches, it sets `aria-current="page"` and an `active` class (or whatever you return from its `className` function), which is how a nav bar highlights the current section accessibly.',
    }),
    core({
      slug: 'app-routes',
      title: 'Routes with a not-found page',
      skills: ['react-rendering'],
      prompt: code`
        Export \`AppRoutes()\` that renders:

        - a \`<nav aria-label="Main">\` with two \`<Link>\`s from \`react-router-dom\`: **Tasks** to \`/\` and **About** to \`/about\`;
        - a \`<Routes>\` block: \`/\` shows \`<h1>Tasks</h1>\`, \`/about\` shows \`<h1>About</h1>\`, and every other URL shows
          \`<h1>Page not found</h1>\`.

        Do not add a router: the tests wrap your component in a \`MemoryRouter\` at different URLs, then click the links.
      `,
      starter: code`
        import { Routes, Route, Link } from 'react-router-dom';

        export function AppRoutes() {
          return (
            <div>
              <h1>Tasks</h1>
            </div>
          );
        }
      `,
      solution: APP_ROUTES,
      tests: [
        {
          name: '/ shows the Tasks heading',
          code: need('AppRoutes') + routed + code`
            at('/', h(mod.AppRoutes));
            assert.equal(heading(), 'Tasks');
          `,
        },
        {
          name: '/about shows the About heading',
          code: need('AppRoutes') + routed + code`
            at('/about', h(mod.AppRoutes));
            assert.equal(heading(), 'About');
          `,
        },
        {
          name: 'an unknown URL shows the not-found page',
          code: need('AppRoutes') + routed + code`
            at('/nope/42', h(mod.AppRoutes));
            assert.equal(heading(), 'Page not found');
          `,
        },
        {
          name: 'the nav links navigate without a reload',
          code: need('AppRoutes') + routed + code`
            at('/', h(mod.AppRoutes));
            const nav = rtl.screen.getByRole('navigation', { hidden: true, name: 'Main' });
            await user.click(rtl.within(nav).getByRole('link', { hidden: true, name: 'About' }));
            assert.equal(heading(), 'About');
            await user.click(rtl.within(nav).getByRole('link', { hidden: true, name: 'Tasks' }));
            assert.equal(heading(), 'Tasks');
          `,
        },
      ],
      hints: [
        'Each screen is one `<Route path="..." element={...} />` inside a single `<Routes>`.',
        '`path="*"` catches every URL that no other route matched.',
        'Put the `<nav>` outside `<Routes>` so it shows on every screen.',
      ],
      explanation: code`
        \`<Routes>\` renders the best match among its \`<Route>\`s, and \`*\` is the fallback, so a typo in the address bar
        lands on a real page instead of a blank one. The nav sits outside \`<Routes>\`, so it stays on every screen, and
        \`<Link>\` changes the URL through the History API: the router re-renders in place. The most common wrong approach
        is wrapping the component in \`<BrowserRouter>\`: in the app that belongs at the root, and in tests it would fight
        the \`MemoryRouter\`.
      `,
    }),
    core({
      slug: 'task-detail-route',
      title: 'A detail route with useParams',
      skills: ['react-rendering'],
      prompt: code`
        Export \`TaskRoutes({ tasks })\`, where \`tasks\` looks like \`${TASKS}\`. Render a \`<Routes>\` block with:

        - \`/tasks\`: \`<h1>Tasks</h1>\` and a \`<ul>\` with one \`<li>\` per task holding a \`<Link>\` to \`/tasks/<id>\` whose
          text is the title;
        - \`/tasks/:taskId\`: look the task up by the \`taskId\` param. Found: \`<h1>{title}</h1>\`. Not found:
          \`<h1>Task not found</h1>\`. Both show a **Back to tasks** link to \`/tasks\`.

        The detail screen is its own component that calls \`useParams()\`. The tests start at \`/tasks\`, \`/tasks/t2\` and
        \`/tasks/zzz\`, and click through.
      `,
      starter: code`
        import { Routes, Route, Link, useParams } from 'react-router-dom';

        function TaskDetail({ tasks }) {
          // read the taskId param and find the task
          return <h1>Task</h1>;
        }

        export function TaskRoutes({ tasks }) {
          return (
            <Routes>
              <Route path="/tasks" element={<h1>Tasks</h1>} />
            </Routes>
          );
        }
      `,
      solution: code`
        import { Routes, Route, Link, useParams } from 'react-router-dom';

        function TaskList({ tasks }) {
          return (
            <div>
              <h1>Tasks</h1>
              <ul>
                {tasks.map((task) => (
                  <li key={task.id}>
                    <Link to={'/tasks/' + task.id}>{task.title}</Link>
                  </li>
                ))}
              </ul>
            </div>
          );
        }

        function TaskDetail({ tasks }) {
          const { taskId } = useParams();
          const task = tasks.find((t) => t.id === taskId);
          return (
            <div>
              <h1>{task ? task.title : 'Task not found'}</h1>
              <Link to="/tasks">Back to tasks</Link>
            </div>
          );
        }

        export function TaskRoutes({ tasks }) {
          return (
            <Routes>
              <Route path="/tasks" element={<TaskList tasks={tasks} />} />
              <Route path="/tasks/:taskId" element={<TaskDetail tasks={tasks} />} />
            </Routes>
          );
        }
      `,
      tests: [
        {
          name: '/tasks lists every task as a link',
          code: need('TaskRoutes') + routed + code`
            at('/tasks', h(mod.TaskRoutes, { tasks: ${TASKS} }));
            assert.equal(heading(), 'Tasks');
            const links = rtl.screen.getAllByRole('link', { hidden: true });
            assert.deepStrictEqual(links.map((a) => [a.textContent, a.getAttribute('href')]), [['Write tests', '/tasks/t1'], ['Fix login', '/tasks/t2']]);
          `,
        },
        {
          name: 'a detail URL shows that task',
          code: need('TaskRoutes') + routed + code`
            at('/tasks/t2', h(mod.TaskRoutes, { tasks: ${TASKS} }));
            assert.equal(heading(), 'Fix login');
          `,
        },
        {
          name: 'an unknown id shows Task not found',
          code: need('TaskRoutes') + routed + code`
            at('/tasks/zzz', h(mod.TaskRoutes, { tasks: ${TASKS} }));
            assert.equal(heading(), 'Task not found');
            assert.equal(rtl.screen.getByRole('link', { hidden: true, name: 'Back to tasks' }).getAttribute('href'), '/tasks');
          `,
        },
        {
          name: 'clicking through: list, detail, back',
          code: need('TaskRoutes') + routed + code`
            at('/tasks', h(mod.TaskRoutes, { tasks: [{ id: 'a', title: 'Alpha' }, { id: 'b', title: 'Beta' }] }));
            await user.click(rtl.screen.getByRole('link', { hidden: true, name: 'Alpha' }));
            assert.equal(heading(), 'Alpha');
            await user.click(rtl.screen.getByRole('link', { hidden: true, name: 'Back to tasks' }));
            assert.equal(heading(), 'Tasks');
          `,
        },
      ],
      hints: [
        'Add a second route `path="/tasks/:taskId"` whose element is a component that calls `useParams()`.',
        'Params are strings: compare `t.id === taskId`, and handle `find` returning `undefined`.',
        'Build each list link with `to={\'/tasks/\' + task.id}`.',
      ],
      explanation: code`
        The route path declares the parameter, and \`useParams()\` reads it inside the matched element, so the detail screen
        needs no props about the URL. Treating the param as untrusted input matters: any string can be typed into the
        address bar, so the lookup can miss and the screen needs a not-found state. The most common wrong approach is
        calling \`useParams()\` in \`TaskRoutes\` itself: it sits outside the matched route, so \`taskId\` is \`undefined\`.
      `,
    }),
    componentEx({
      slug: 'filter-in-url',
      title: 'Keep the filter in the URL',
      difficulty: 2,
      skills: ['react-rendering'],
      prompt: code`
        Export \`FilteredTasks({ tasks })\`, where each task is \`{ id, title, done }\`. Read the filter from the query string
        with \`useSearchParams()\`: \`?status=done\` shows done tasks, \`?status=open\` shows open ones, anything else (or no
        param) shows all. Render three buttons, **All**, **Open** and **Done**, that set the param (All removes it), and a
        \`<ul aria-label="Tasks">\` of titles. The tests start at different URLs and click the buttons.
      `,
      starter: code`
        import { useSearchParams } from 'react-router-dom';

        export function FilteredTasks({ tasks }) {
          return <ul aria-label="Tasks"></ul>;
        }
      `,
      solution: code`
        import { useSearchParams } from 'react-router-dom';

        export function FilteredTasks({ tasks }) {
          const [params, setParams] = useSearchParams();
          const status = params.get('status');
          const visible = tasks.filter((t) => (status === 'done' ? t.done : status === 'open' ? !t.done : true));
          return (
            <div>
              <button onClick={() => setParams({})}>All</button>
              <button onClick={() => setParams({ status: 'open' })}>Open</button>
              <button onClick={() => setParams({ status: 'done' })}>Done</button>
              <ul aria-label="Tasks">
                {visible.map((t) => (
                  <li key={t.id}>{t.title}</li>
                ))}
              </ul>
            </div>
          );
        }
      `,
      tests: [
        {
          name: 'the URL decides the first filter',
          code: need('FilteredTasks') + routed + code`
            const tasks = [{ id: 1, title: 'Plan', done: true }, { id: 2, title: 'Build', done: false }, { id: 3, title: 'Ship', done: false }];
            at('/?status=done', h(mod.FilteredTasks, { tasks }));
            const items = () => rtl.within(rtl.screen.getByRole('list', { hidden: true, name: 'Tasks' })).queryAllByRole('listitem', { hidden: true }).map((li) => li.textContent);
            assert.deepStrictEqual(items(), ['Plan']);
            rtl.cleanup();
            at('/?status=open', h(mod.FilteredTasks, { tasks }));
            assert.deepStrictEqual(items(), ['Build', 'Ship']);
            rtl.cleanup();
            at('/', h(mod.FilteredTasks, { tasks }));
            assert.deepStrictEqual(items(), ['Plan', 'Build', 'Ship']);
          `,
        },
        {
          name: 'the buttons change the filter',
          code: need('FilteredTasks') + routed + code`
            const tasks = [{ id: 1, title: 'Plan', done: true }, { id: 2, title: 'Build', done: false }];
            at('/', h(mod.FilteredTasks, { tasks }));
            const items = () => rtl.within(rtl.screen.getByRole('list', { hidden: true, name: 'Tasks' })).queryAllByRole('listitem', { hidden: true }).map((li) => li.textContent);
            await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Open' }));
            assert.deepStrictEqual(items(), ['Build']);
            await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Done' }));
            assert.deepStrictEqual(items(), ['Plan']);
            await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'All' }));
            assert.deepStrictEqual(items(), ['Plan', 'Build']);
          `,
        },
      ],
      hints: [
        '`const [params, setParams] = useSearchParams();` then `params.get(\'status\')`.',
        '`setParams({ status: \'done\' })` writes the query string; `setParams({})` clears it.',
      ],
      explanation: code`
        \`useSearchParams\` works like \`useState\` whose value lives in the address bar: setting it pushes a history entry,
        so the back button and a shared link restore the filter. The visible list is still derived during render, exactly
        as in the derived-state lesson; only the source of the filter moved. Keeping it in \`useState\` instead would pass
        these tests' clicks but not the first test, which starts from a URL.
      `,
    }),
    explain({
      slug: 'explain-params-not-found',
      title: 'Explain it: params are untrusted input',
      skills: ['react-rendering'],
      prompt: 'In 2–3 sentences, explain where the `taskId` from `useParams()` comes from, and why the detail screen must handle a task that does not exist.',
      rubric: [
        { id: 'from-url', label: 'Says the value is the URL segment matched by `:taskId` in the route path, always a string.' },
        { id: 'anything-typed', label: 'Explains that users can type, bookmark or share any URL, or the record may have been deleted.' },
        { id: 'not-found', label: 'Says the screen looks the record up and renders a not-found state (with a way back) instead of crashing.' },
      ],
      solution:
        'It is the URL text matched by `:taskId` in the route, so it is always a string and can be anything: a stale bookmark, a typo or a deleted record. The detail screen has to look the task up and show a "Task not found" state with a link back, instead of reading `task.title` on `undefined`.',
      hint: 'Who decides what is in the address bar?',
      explanation:
        'Route params are input, like a query string or a form field. The same rule appears on the server: a missing record is a 404, never a crash.',
    }),
  ]
);

// ---------------------------------------------------------------- server-state-queries

const TASK_LIST_VIEW = code`
  export function TaskListView({ query }) {
    if (query.status === 'pending') return <p role="status">Loading tasks...</p>;
    if (query.status === 'error') {
      return (
        <div>
          <p role="alert">Could not load tasks: {query.error.message}</p>
          <button onClick={() => query.refetch()}>Retry</button>
        </div>
      );
    }
    return (
      <div>
        {query.isFetching && <p role="status">Refreshing...</p>}
        {query.data.length === 0 ? (
          <p>No tasks</p>
        ) : (
          <ul aria-label="Tasks">
            {query.data.map((task) => (
              <li key={task.id}>{task.title}</li>
            ))}
          </ul>
        )}
      </div>
    );
  }
`;

const serverState = lesson(
  'server-state-queries',
  'Server State and TanStack Query',
  `
## Two kinds of state

**Client state** belongs to the browser: an open modal, a half-typed draft, the selected tab. **Server state** is a copy
of data the server owns: the task list, the current user, an order. Server state has problems client state does not: it
can be out of date, several components want the same data, requests can fail or race, and a write in one place must
refresh reads elsewhere.

The fetch-lifecycle lesson built one request by hand: a status union, an \`ignore\` flag for stale responses, a retry
button. Doing that for every list and detail screen means re-solving the same problems: caching, deduplicating
identical requests, retrying, refetching stale data when the window regains focus, and refreshing after a write.

## TanStack Query in one screen

TanStack Query (formerly React Query) is a **server-state cache**. You describe a query by a key and a function; the
library fetches, caches, deduplicates and refreshes it.

\`\`\`jsx
const query = useQuery({
  queryKey: ['tasks', { status }],          // identity of the data: resource + every parameter
  queryFn: () => api.listTasks({ status }), // returns a promise
  staleTime: 30_000,                        // fresh for 30 s: no refetch while fresh
});
// query.status: 'pending' | 'error' | 'success'
// query.data, query.error, query.isFetching (a request is in flight, even in the background), query.refetch()
\`\`\`

- **The query key is the cache key.** Two components with the same key share one cache entry and one request. Every
  parameter that changes the result belongs in the key, or one filter's data is shown for another.
- **\`staleTime\`** (default 0) is how long data counts as fresh. Stale data is still shown instantly, then refetched in
  the background (stale-while-revalidate). **\`gcTime\`** (default 5 minutes) is how long an entry no component uses
  stays in memory before it is dropped.
- **\`status\` vs \`isFetching\`.** \`status: 'pending'\` means there is no data yet: show a loader. \`isFetching\` with
  \`status: 'success'\` means a background refresh: keep showing the data, perhaps with a small "Refreshing" hint.
- **Writes are mutations.** After \`useMutation\` succeeds, call
  \`queryClient.invalidateQueries({ queryKey: ['tasks'] })\`. Invalidation matches keys by **prefix**, so
  \`['tasks', { status: 'done' }]\` and \`['tasks', 'detail', 't1']\` are refetched too. Optimistic updates write the
  expected result into the cache in \`onMutate\` and roll back in \`onError\`.

\`\`\`jsx
const queryClient = useQueryClient();
const createTask = useMutation({
  mutationFn: api.createTask,
  onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tasks'] }),
});
\`\`\`

BootForge does not install TanStack Query, so the exercises below hand your component a **query result object** with
the same shape (\`status\`, \`data\`, \`error\`, \`isFetching\`, \`refetch\`) and test the rendering, and you write the key
prefix rule that invalidation uses. SWR and RTK Query follow the same ideas with different names.

### Common mistakes

- Leaving a parameter out of the key (\`['tasks']\` for every filter), so filters show each other's data.
- Showing a full-page spinner on every background refetch: check \`status\`, not \`isFetching\`, for the first load.
- Copying \`query.data\` into \`useState\` "to edit it": the copy stops updating. Keep drafts separate.
- Forgetting to invalidate after a write, so the list shows the old data until the next refetch.
`,
  [
    quiz({
      slug: 'quiz-query-key-params',
      prompt: 'A task list uses `useQuery({ queryKey: [\'tasks\'], queryFn: () => listTasks({ status }) })`. What goes wrong when the user switches the status filter?',
      options: [
        'Every status shares one cache entry, so the screen can show the previous filter\'s tasks',
        'TanStack Query throws because the key must be a string such as "tasks?status=done"',
        'The query refetches on every render, because the queryFn closure is new each time',
        'Nothing: the library compares queryFn bodies and refetches when they differ',
      ],
      answer: 0,
      explanation:
        'The key is the identity of the data. With `[\'tasks\']` for every filter there is one entry, so switching filters serves the cached result of the other filter (and refetches only when it is stale). Put every parameter in the key: `[\'tasks\', { status }]`. Keys are arrays, and the library does not inspect the function.',
    }),
    quiz({
      slug: 'quiz-stale-time',
      prompt: 'A query has `staleTime: 60_000`. A second component with the same key mounts 20 seconds after the first fetch. What happens?',
      options: [
        'It fetches again, because each component owns its own copy of the data',
        'It shows the cached data and makes no request, because the data is still fresh',
        'It shows a loader until a new request completes, then renders',
        'It shows cached data, and the cached entry is deleted after 60 seconds',
      ],
      answer: 1,
      explanation:
        'Within `staleTime` the cached data counts as fresh, so the new component reads it with no request. After 60 s it is stale: still shown at once, then refetched in the background. Deleting unused entries is `gcTime`, a different setting.',
    }),
    quiz({
      slug: 'quiz-pending-vs-fetching',
      prompt: 'A list query has `status: \'success\'` and `isFetching: true`. What should the screen show?',
      options: [
        'A full-screen spinner until the request finishes',
        'An error, because a successful query should not be fetching',
        'The current list, optionally with a small "Refreshing" hint',
        'Nothing until the fresh data arrives, to avoid showing stale rows',
      ],
      answer: 2,
      explanation:
        '`status` says whether there is data; `isFetching` says whether a request is in flight. Success plus fetching is a background refresh, so keep the list on screen. A spinner belongs to `status: \'pending\'`, when there is nothing to show yet.',
    }),
    quiz({
      slug: 'quiz-invalidate-after-write',
      prompt: 'After a "create task" mutation succeeds, which call makes every task list and task detail on screen refresh?',
      options: [
        "`queryClient.invalidateQueries({ queryKey: ['tasks'] })`",
        "`queryClient.setQueryData(['tasks'], [])`",
        "`queryClient.removeQueries({ queryKey: ['tasks', 'list'] })`",
        "`useQuery({ queryKey: ['tasks'], staleTime: 0 })` in the form component",
      ],
      answer: 0,
      explanation:
        'Invalidation marks every query whose key starts with the given prefix as stale and refetches the ones on screen, so lists and details under `[\'tasks\', ...]` all update. `setQueryData` overwrites one entry with a value (here wiping it), and `removeQueries` drops entries without refetching them.',
    }),
    core({
      slug: 'task-list-query-view',
      title: 'Render a query result',
      skills: ['state-management'],
      prompt: code`
        Export \`TaskListView({ query })\`. \`query\` has the shape of a TanStack Query result:
        \`{ status: 'pending' | 'error' | 'success', data, error, isFetching, refetch }\`. Render:

        - pending: \`<p role="status">Loading tasks...</p>\` only;
        - error: \`<p role="alert">Could not load tasks: {error.message}</p>\` and a **Retry** button that calls \`refetch()\`;
        - success with no tasks: \`<p>No tasks</p>\`;
        - success with tasks: \`<ul aria-label="Tasks">\` of titles (key by \`id\`);
        - success while \`isFetching\` is true: the same content plus \`<p role="status">Refreshing...</p>\`, never a
          loader in place of the list.
      `,
      starter: code`
        export function TaskListView({ query }) {
          if (query.isFetching) return <p role="status">Loading tasks...</p>;
          return (
            <ul aria-label="Tasks">
              {query.data.map((task) => (
                <li key={task.id}>{task.title}</li>
              ))}
            </ul>
          );
        }
      `,
      solution: TASK_LIST_VIEW,
      tests: [
        {
          name: 'pending shows only the loader',
          code: need('TaskListView') + code`
            const view = rtl.render(h(mod.TaskListView, { query: { status: 'pending', data: undefined, error: null, isFetching: true, refetch() {} } }));
            assert.equal(view.container.textContent, 'Loading tasks...');
          `,
        },
        {
          name: 'error shows an alert and Retry calls refetch',
          code: need('TaskListView') + code`
            let calls = 0;
            rtl.render(h(mod.TaskListView, { query: { status: 'error', data: undefined, error: new Error('timeout'), isFetching: false, refetch() { calls++; } } }));
            assert.equal(rtl.screen.getByRole('alert', { hidden: true }).textContent, 'Could not load tasks: timeout');
            await user.click(rtl.screen.getByRole('button', { hidden: true, name: 'Retry' }));
            assert.equal(calls, 1);
          `,
        },
        {
          name: 'success renders the list, or No tasks when empty',
          code: need('TaskListView') + code`
            rtl.render(h(mod.TaskListView, { query: { status: 'success', data: [{ id: 1, title: 'Plan' }, { id: 2, title: 'Ship' }], error: null, isFetching: false, refetch() {} } }));
            const items = rtl.within(rtl.screen.getByRole('list', { hidden: true, name: 'Tasks' })).getAllByRole('listitem', { hidden: true });
            assert.deepStrictEqual(items.map((li) => li.textContent), ['Plan', 'Ship']);
            absent(rtl.screen.queryByRole('status', { hidden: true }), 'no status line when nothing is loading');
            rtl.cleanup();
            const empty = rtl.render(h(mod.TaskListView, { query: { status: 'success', data: [], error: null, isFetching: false, refetch() {} } }));
            assert.equal(empty.container.textContent, 'No tasks');
          `,
        },
        {
          name: 'a background refetch keeps the list and adds Refreshing',
          code: need('TaskListView') + code`
            rtl.render(h(mod.TaskListView, { query: { status: 'success', data: [{ id: 1, title: 'Plan' }], error: null, isFetching: true, refetch() {} } }));
            assert.ok(rtl.screen.getByRole('list', { hidden: true, name: 'Tasks' }), 'keep showing the data');
            assert.equal(rtl.screen.getByRole('status', { hidden: true }).textContent, 'Refreshing...');
            absent(rtl.screen.queryByText('Loading tasks...'));
          `,
        },
      ],
      hints: [
        'Branch on `query.status` first: pending, error, then success.',
        '`isFetching` only adds a hint inside the success branch.',
        'Pass a function to onClick: `onClick={() => query.refetch()}`.',
      ],
      explanation: code`
        The status union drives the screen, exactly like the hand-made fetch reducer, and \`isFetching\` is a second,
        independent fact: whether a request is in flight. Keeping them apart is what lets a cached list stay visible
        while it refreshes. The starter's mistake, a loader whenever \`isFetching\` is true, makes every background
        refetch blank the screen, which is the flicker server-state caches exist to remove.
      `,
    }),
    fnEx({
      slug: 'key-prefix-match',
      title: 'Which queries does an invalidation hit?',
      tier: 'core',
      skills: ['caching'],
      prompt: code`
        \`invalidateQueries({ queryKey: prefix })\` refreshes every cached query whose key **starts with** \`prefix\`.
        Export \`matchesPrefix(prefix, key)\`: both are arrays; return \`true\` when \`key\` has at least as many elements as
        \`prefix\` and each prefix element deep-equals the key element at the same index. Elements are strings, numbers or
        plain objects of strings and numbers; objects are equal when they have the same keys with the same values, in any
        key order. An empty prefix matches every key.
      `,
      fn: 'matchesPrefix',
      cases: [
        { args: [['tasks'], ['tasks', { status: 'done' }]], expect: true },
        { args: [['tasks'], ['tasks']], expect: true },
        { args: [['tasks', 'detail'], ['tasks', 'list', { page: 1 }]], expect: false },
        { args: [['tasks', { status: 'done', page: 2 }], ['tasks', { page: 2, status: 'done' }]], expect: true },
        { args: [['tasks', { status: 'done' }], ['tasks', { status: 'open' }]], expect: false },
        { args: [['tasks', { status: 'done' }], ['tasks', { status: 'done', page: 2 }]], expect: false },
        { args: [['tasks', 'detail', 't1'], ['tasks', 'detail']], expect: false },
        { args: [['users'], ['tasks', 'users']], expect: false },
        { args: [[], ['anything', 1]], expect: true },
        { args: [['tasks', 1], ['tasks', '1']], expect: false },
      ],
      starter: 'export function matchesPrefix(prefix, key) {\n  // your code here\n}\n',
      solution: code`
        function same(a, b) {
          if (a === b) return true;
          if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
          const ka = Object.keys(a);
          const kb = Object.keys(b);
          return ka.length === kb.length && ka.every((k) => a[k] === b[k]);
        }

        export function matchesPrefix(prefix, key) {
          if (key.length < prefix.length) return false;
          return prefix.every((part, i) => same(part, key[i]));
        }
      `,
      hints: [
        'A longer prefix can never match a shorter key: check the lengths first.',
        'Compare objects key by key, so `{ a: 1, b: 2 }` equals `{ b: 2, a: 1 }`; `===` alone compares references.',
      ],
      explanation: code`
        Prefix matching is why key design matters: put the resource first (\`'tasks'\`), then the kind (\`'list'\`,
        \`'detail'\`), then the parameters, and one \`invalidateQueries({ queryKey: ['tasks'] })\` refreshes everything about
        tasks while leaving users alone. Object parts compare by value regardless of key order, which is why the library
        hashes keys deterministically instead of comparing references. Note \`1\` and \`'1'\` differ: a route param string
        used as a key will not match a numeric id.
      `,
    }),
    explain({
      slug: 'explain-server-state-cache',
      title: 'Explain it: why a server-state cache',
      skills: ['state-management'],
      prompt: 'In 2–3 sentences, explain what a server-state library such as TanStack Query handles that `useState` plus a `useEffect` fetch in each component does not.',
      rubric: [
        { id: 'shared-cache', label: 'Says components with the same query key share one cached copy and one request (deduplication).' },
        { id: 'freshness', label: 'Mentions staleness: cached data is shown at once and refetched in the background when stale or on focus.' },
        { id: 'writes', label: 'Mentions refreshing after writes (invalidation by key) or retries/race handling done once for every query.' },
      ],
      solution:
        'With `useState` plus an effect, each component fetches and stores its own copy, so two lists make two requests and drift apart. A query cache keys data by its query key: components share one entry and one request, stale data is shown at once and refetched in the background, and a write can invalidate every query under `[\'tasks\']`.',
      hint: 'What happens when three components on one screen all need the task list?',
      explanation:
        'Server state is a cache of someone else\'s data. The hard parts (deduplication, freshness, refresh after writes, races) are the same for every screen, which is why a library solves them once.',
    }),
  ]
);

// ---------------------------------------------------------------- react-19-actions

const react19 = lesson(
  'react-19-actions',
  'React 19: Actions, useActionState and useOptimistic',
  `
## Forms as actions

This course and its grader use **React 18**. React 19 (stable since December 2024) adds APIs that change how forms are
written, and you will meet them in new codebases and in Next.js. This lesson teaches them as concepts, and you write the
one piece that works the same in any version: the **action function**.

### Form actions

In React 19 a \`<form>\` can take a function as its \`action\`. On submit, React calls it with the form's
\`FormData\`, runs it as a transition, and resets uncontrolled fields when it succeeds:

\`\`\`jsx
async function createTask(formData) {
  await api.createTask({ title: formData.get('title') });
}
<form action={createTask}>
  <input name="title" />
  <button type="submit">Add</button>
</form>
\`\`\`

Fields are read by \`name\`, so the inputs can stay **uncontrolled**: no \`useState\` per field.

### useActionState

\`useActionState(action, initialState)\` wraps an action whose result you want to show (an error, a success message):

\`\`\`jsx
const [state, formAction, isPending] = useActionState(async (prevState, formData) => {
  const title = String(formData.get('title') ?? '').trim();
  if (!title) return { ...prevState, error: 'Title is required' };
  await api.createTask({ title });
  return { error: null, saved: prevState.saved + 1 };
}, { error: null, saved: 0 });

<form action={formAction}>
  <input name="title" aria-invalid={state.error ? true : undefined} />
  <button disabled={isPending}>Add</button>
  {state.error && <p role="alert">{state.error}</p>}
</form>
\`\`\`

The action receives the **previous state** first and the form data second, and whatever it returns becomes the next
\`state\`. \`isPending\` is true while it runs. In React 18 you would write the same flow with \`useState\` for the error,
a pending flag, \`event.preventDefault()\` and controlled inputs. \`useFormStatus()\` lets a submit button deep inside the
form read the pending state without props.

### useOptimistic

\`const [optimisticTasks, addOptimistic] = useOptimistic(tasks, (current, newTask) => [...current, newTask])\` shows a
temporary value **while an action is running**. When the action finishes, React drops the optimistic value and renders
the real \`tasks\` again: if the save failed and \`tasks\` never changed, the temporary row simply disappears. You do not
write rollback code, but you still tell the user the save failed.

### ref as a prop

Function components in React 19 receive \`ref\` as an ordinary prop: \`function TextInput({ ref, ...props }) { return
<input ref={ref} {...props} />; }\`. React 18 needs \`forwardRef\` for that. Context can also be rendered as
\`<ThemeContext value="dark">\` instead of \`<ThemeContext.Provider>\`.

### Common mistakes

- Swapping the arguments: a \`useActionState\` action gets \`(prevState, formData)\`; a plain form action gets only \`formData\`.
- Throwing for expected validation errors. Return them as state; reserve throwing for real failures.
- Treating \`useOptimistic\` as permanent state: it only lasts while the action is pending.
- Using these APIs in a React 18 project: they do not exist there (\`useActionState\` was briefly \`useFormState\` in
  react-dom canaries).
`,
  [
    quiz({
      slug: 'quiz-action-state-args',
      prompt: 'With `const [state, formAction, isPending] = useActionState(saveTask, { error: null })`, what arguments does React pass to `saveTask` when the form is submitted?',
      options: [
        'The submit event, so the action can call `preventDefault()`',
        '`(prevState, formData)`: the last returned state, then the FormData of the form',
        '`(formData)` only; the previous state is read from `state` in the closure',
        '`(formData, prevState)`, with the previous state as the optional second argument',
      ],
      answer: 1,
      explanation:
        'A `useActionState` action is a reducer over submissions: previous state first, form data second, and its return value becomes the next `state`. A plain `<form action={fn}>` gets only the FormData. React handles the submit event itself, so there is no `preventDefault()` to call.',
    }),
    quiz({
      slug: 'quiz-optimistic-failure', tier: 'core',
      prompt: 'A comment form uses `useOptimistic` to show the new comment at once. The save request fails and the real `comments` array never changes. What does the list show after the action finishes?',
      options: [
        'The optimistic comment stays, because React cannot know the save failed',
        'The optimistic comment stays until the component unmounts',
        'React throws, because an optimistic value must be confirmed or rejected by hand',
        'The real `comments` again, so the optimistic comment disappears; you still show an error',
      ],
      answer: 3,
      explanation:
        'The optimistic value only lives while the action is pending. When it ends, React renders from the real state, and since the failed save never updated `comments`, the temporary row vanishes on its own. Rollback is free; telling the user is not, so return or set an error message.',
    }),
    quiz({
      slug: 'quiz-ref-as-prop',
      prompt: 'Your team moves from React 18 to React 19. What changes for a `TextInput` component that must give its parent a ref to the inner `<input>`?',
      options: [
        'Nothing: function components still cannot receive refs, so it keeps `forwardRef`',
        'It can read `ref` from its props like any other prop; `forwardRef` is no longer needed',
        'Refs are replaced by `useImperativeHandle`, which every component must call',
        'Refs are passed through context, so the parent wraps the input in a RefProvider',
      ],
      answer: 1,
      explanation:
        'React 19 passes `ref` to function components as a normal prop, so `function TextInput({ ref, ...rest }) { return <input ref={ref} {...rest} /> }` works and `forwardRef` becomes a legacy wrapper. In React 18, which this course grades with, `ref` is stripped from props and you need `forwardRef`.',
    }),
    quiz({
      slug: 'quiz-form-action-uncontrolled',
      prompt: 'Why can the inputs of a React 19 `<form action={createTask}>` usually stay uncontrolled (no `value`/`onChange` state)?',
      options: [
        'React 19 makes every input controlled automatically',
        'The action receives the FormData, so values are read by `name` on submit, and React resets the form after success',
        'Uncontrolled inputs are required: React 19 rejects `value` props inside a form with an action',
        'The browser sends the form to the server, so React never sees the values',
      ],
      answer: 1,
      explanation:
        'The action gets the form\'s FormData, so it reads `formData.get(\'title\')` at submit time and no per-keystroke state is needed. Controlled inputs still work and are the right choice for live validation or formatting as the user types.',
    }),
    codeEx({
      slug: 'create-task-action',
      title: 'Write a useActionState action',
      tier: 'core',
      difficulty: 2,
      skills: ['forms', 'async-control-flow'],
      prompt: code`
        Write the action a React 19 form would pass to \`useActionState\`. It is a plain async function, so it runs the same
        in any React version (and here, without React).

        Export \`makeCreateTaskAction(save)\`. \`save(title)\` returns a promise. Return an async function
        \`(prevState, formData) => nextState\`, where state is \`{ status, message, saved }\` and \`saved\` counts successes:

        - trim \`formData.get('title')\` (treat a missing field as \`''\`). Empty: return
          \`{ status: 'error', message: 'Title is required', saved: prevState.saved }\` without calling \`save\`;
        - otherwise \`await save(title)\`. If it rejects with \`err\`: \`{ status: 'error', message: 'Could not save: ' + err.message, saved: prevState.saved }\`;
        - on success: \`{ status: 'saved', message: 'Saved "' + title + '"', saved: prevState.saved + 1 }\`.

        Never change \`prevState\`. \`FormData\` is a global in Node 22, as in the browser.
      `,
      tests: [
        {
          name: 'a valid title is saved trimmed and the count goes up',
          code: ACTION_PRELUDE + code`
            const calls = [];
            const action = mod.makeCreateTaskAction(async (title) => { calls.push(title); });
            const prev = Object.freeze({ status: 'idle', message: '', saved: 2 });
            const next = await action(prev, form({ title: '  Write tests ' }));
            assert.deepStrictEqual(next, { status: 'saved', message: 'Saved "Write tests"', saved: 3 });
            assert.deepStrictEqual(calls, ['Write tests']);
          `,
        },
        {
          name: 'an empty or missing title is an error and save is not called',
          code: ACTION_PRELUDE + code`
            let calls = 0;
            const action = mod.makeCreateTaskAction(async () => { calls++; });
            const prev = Object.freeze({ status: 'saved', message: 'Saved "x"', saved: 1 });
            assert.deepStrictEqual(await action(prev, form({ title: '   ' })), { status: 'error', message: 'Title is required', saved: 1 });
            assert.deepStrictEqual(await action(prev, form({})), { status: 'error', message: 'Title is required', saved: 1 });
            assert.equal(calls, 0, 'do not call save for an empty title');
          `,
        },
        {
          name: 'a failed save becomes an error state, not a thrown error',
          code: ACTION_PRELUDE + code`
            const action = mod.makeCreateTaskAction(async () => { throw new Error('offline'); });
            const prev = Object.freeze({ status: 'idle', message: '', saved: 4 });
            const next = await action(prev, form({ title: 'Ship' }));
            assert.deepStrictEqual(next, { status: 'error', message: 'Could not save: offline', saved: 4 });
          `,
        },
        {
          name: 'the action waits for save before reporting success',
          code: ACTION_PRELUDE + code`
            let finished = false;
            const action = mod.makeCreateTaskAction(() => new Promise((resolve) => setTimeout(() => { finished = true; resolve(); }, 5)));
            const next = await action(Object.freeze({ status: 'idle', message: '', saved: 0 }), form({ title: 'Plan' }));
            assert.equal(finished, true, 'await save(title) before returning');
            assert.equal(next.saved, 1);
          `,
        },
      ],
      starter: code`
        export function makeCreateTaskAction(save) {
          return async (prevState, formData) => {
            // your code here
          };
        }
      `,
      solution: code`
        export function makeCreateTaskAction(save) {
          return async (prevState, formData) => {
            const title = String(formData.get('title') ?? '').trim();
            if (title === '') return { status: 'error', message: 'Title is required', saved: prevState.saved };
            try {
              await save(title);
            } catch (err) {
              return { status: 'error', message: 'Could not save: ' + err.message, saved: prevState.saved };
            }
            return { status: 'saved', message: 'Saved "' + title + '"', saved: prevState.saved + 1 };
          };
        }
      `,
      hints: [
        '`formData.get(\'title\')` returns `null` for a missing field: `String(x ?? \'\').trim()` covers both.',
        'Wrap only the `await save(title)` call in try/catch, and build a new state object in every branch.',
      ],
      explanation: code`
        An action is a reducer over submissions: previous state plus input in, next state out, with the async work in
        the middle. Expected problems (an empty title, a failed save) come back as state the form can render, while
        \`saved\` carries forward from \`prevState\`. Because it is a plain function of its inputs, the action is easy to
        test without rendering anything, which is also how you would unit-test it in a React 19 app.
      `,
    }),
    explain({
      slug: 'explain-optimistic-vs-state',
      title: 'Explain it: useOptimistic vs setting state early',
      skills: ['state-management'],
      prompt: 'In 2–3 sentences, explain how `useOptimistic` differs from calling `setTasks([...tasks, newTask])` before awaiting the save, especially when the save fails.',
      rubric: [
        { id: 'temporary', label: 'Says the optimistic value only exists while the action is pending, then React renders the real state.' },
        { id: 'rollback', label: 'Explains that setting real state early needs manual rollback code on failure, while useOptimistic reverts by itself.' },
        { id: 'tell-user', label: 'Notes that either way the user must be told the save failed.' },
      ],
      solution:
        '`setTasks` early changes the real state, so on failure you must write code to remove the row again. `useOptimistic` shows a temporary list only while the action runs; when it ends React renders the real `tasks`, so a failed row disappears by itself. In both cases the user still needs an error message.',
      hint: 'What does the screen render from once the action has finished?',
      explanation:
        'Optimistic UI is a display trick layered over real state. Keeping the two apart is what makes rollback automatic instead of a second, error-prone update.',
    }),
  ]
);

export default [routingBasics, serverState, react19];
