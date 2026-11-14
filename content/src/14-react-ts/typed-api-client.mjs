// Typed API client and query hooks sharing DTO types with the server (round 2, agent c06; rv-reinforce-a gap 9).
// One contract module typed once, a client that checks `res.ok` and the response shape at runtime, and a typed
// query hook whose status union the component narrows. The later home for react-ts ideas: typed twins in
// react-patterns retrieve them.
import { lesson, quiz, componentEx, writtenEx, retrieve, code } from '../_lib.mjs';
import { compileQuiz } from '../_ts.mjs';
import { tsCodeEx } from './_shared.mjs';

const NO_ANY = 'Do not use `any` or `as`.';

const SHARED = code`
  // ---- shared/tasks.ts: the server's route handlers import these same types ----
  export interface TaskDto { id: string; title: string; done: boolean }
  export type CreateTaskDto = Pick<TaskDto, 'title'>;
  export interface ApiErrorBody { error: { code: string; message: string } }
`;

const CLIENT_SOLUTION = code`
  ${SHARED}
  // ---- client/api.ts ----
  type FetchLike = (
    url: string,
    init?: { method?: string; headers?: Record<string, string>; body?: string }
  ) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

  export class HttpError extends Error {
    readonly status: number;
    readonly code: string;
    constructor(status: number, code: string, message: string) {
      super(message);
      this.name = 'HttpError';
      this.status = status;
      this.code = code;
    }
  }

  function isObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
  }

  export function isTaskDto(value: unknown): value is TaskDto {
    return isObject(value) && typeof value.id === 'string' && typeof value.title === 'string' && typeof value.done === 'boolean';
  }

  function isApiErrorBody(value: unknown): value is ApiErrorBody {
    if (!isObject(value)) return false;
    const error = value.error;
    return isObject(error) && typeof error.code === 'string' && typeof error.message === 'string';
  }

  function isTaskList(value: unknown): value is TaskDto[] {
    return Array.isArray(value) && value.every(isTaskDto);
  }

  export function createTaskApi(fetchFn: FetchLike) {
    async function request<T>(path: string, init: Parameters<FetchLike>[1], check: (body: unknown) => body is T): Promise<T> {
      const res = await fetchFn(path, init);
      let body: unknown = null;
      try {
        body = await res.json();
      } catch {
        body = null;
      }
      if (!res.ok) {
        if (isApiErrorBody(body)) throw new HttpError(res.status, body.error.code, body.error.message);
        throw new HttpError(res.status, 'http_error', 'HTTP ' + res.status);
      }
      if (!check(body)) throw new HttpError(res.status, 'bad_response', 'unexpected response shape');
      return body;
    }
    return {
      listTasks: () => request('/api/tasks', { method: 'GET' }, isTaskList),
      createTask: (input: CreateTaskDto) =>
        request('/api/tasks', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) }, isTaskDto),
    };
  }
`;

const CLIENT_STARTER = code`
  ${SHARED}
  // ---- client/api.ts ----
  type FetchLike = (
    url: string,
    init?: { method?: string; headers?: Record<string, string>; body?: string }
  ) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

  export class HttpError extends Error {
    readonly status: number;
    readonly code: string;
    constructor(status: number, code: string, message: string) {
      super(message);
      this.name = 'HttpError';
      this.status = status;
      this.code = code;
    }
  }

  export function isTaskDto(value: unknown): boolean {
    // your code here: a type predicate, \`value is TaskDto\`
    return false;
  }

  export function createTaskApi(fetchFn: FetchLike) {
    // your code here: listTasks() and createTask(input)
    return {};
  }
`;

const res = (body, status = 200) => `new Response(${body === null ? 'null' : `JSON.stringify(${body})`}, { status: ${status}, headers: { 'content-type': 'application/json' } })`;

const clientEx = tsCodeEx({
  slug: 'task-api-client',
  title: 'A typed client for the shared task contract',
  tier: 'core',
  difficulty: 2,
  skills: ['type-narrowing', 'http-semantics'],
  forbid: ['any', 'as'],
  prompt: code`
    The server and the client import one contract module, \`shared/tasks.ts\` (at the top of the starter), with
    \`import type\`. Write the client side:

    - \`isTaskDto(value: unknown): value is TaskDto\`: a non-null object with a string \`id\`, a string \`title\` and
      a boolean \`done\`.
    - \`createTaskApi(fetchFn)\` returning \`{ listTasks, createTask }\`:
      - \`listTasks()\` sends \`GET /api/tasks\` and resolves to \`TaskDto[]\`;
      - \`createTask(input: CreateTaskDto)\` sends \`POST /api/tasks\` with header \`content-type: application/json\` and
        the JSON body, and resolves to the created \`TaskDto\`.
    - A response that is not \`ok\` throws \`HttpError(status, code, message)\`: \`code\` and \`message\` come from an
      \`ApiErrorBody\` when the body is one, else \`'http_error'\` and \`'HTTP ' + status\` (the body may not even be JSON).
    - An \`ok\` response whose body does not match (for example a task with a numeric \`id\`) throws
      \`HttpError(status, 'bad_response', 'unexpected response shape')\`.

    ${NO_ANY} \`res.json()\` gives you \`unknown\` here: check it with type predicates.
  `,
  starter: CLIENT_STARTER,
  solution: CLIENT_SOLUTION,
  tests: [
    {
      name: 'listTasks sends GET /api/tasks and returns the tasks',
      code: `assert.equal(typeof mod.createTaskApi, 'function', 'export createTaskApi');\nconst calls = [];\nconst api = mod.createTaskApi(async (url, init) => { calls.push({ url, init }); return ${res("[{ id: 't1', title: 'Write', done: true }]")}; });\nassert.deepStrictEqual(await api.listTasks(), [{ id: 't1', title: 'Write', done: true }]);\nassert.equal(calls[0].url, '/api/tasks');\nassert.equal(calls[0].init?.method ?? 'GET', 'GET');`,
    },
    {
      name: 'createTask posts JSON and returns the created task',
      code: `const calls = [];\nconst api = mod.createTaskApi(async (url, init) => { calls.push({ url, init }); return ${res("{ id: 't2', title: 'Ship', done: false }", 201)}; });\nassert.deepStrictEqual(await api.createTask({ title: 'Ship' }), { id: 't2', title: 'Ship', done: false });\nassert.equal(calls[0].url, '/api/tasks');\nassert.equal(calls[0].init.method, 'POST');\nassert.equal(calls[0].init.headers['content-type'], 'application/json');\nassert.deepStrictEqual(JSON.parse(calls[0].init.body), { title: 'Ship' });`,
    },
    {
      name: 'a 404 with an error body becomes an HttpError with its code and message',
      code: `const api = mod.createTaskApi(async () => ${res("{ error: { code: 'not_found', message: 'no such list' } }", 404)});\nawait assert.rejects(api.listTasks(), (err) => {\n  assert.ok(err instanceof mod.HttpError, 'throw an HttpError');\n  assert.equal(err.status, 404);\n  assert.equal(err.code, 'not_found');\n  assert.equal(err.message, 'no such list');\n  return true;\n});`,
    },
    {
      name: 'a 502 HTML page still becomes an HttpError',
      code: `const api = mod.createTaskApi(async () => new Response('<h1>Bad Gateway</h1>', { status: 502 }));\nawait assert.rejects(api.createTask({ title: 'x' }), (err) => err instanceof mod.HttpError && err.status === 502 && err.code === 'http_error' && err.message === 'HTTP 502');`,
    },
    {
      name: 'an ok response with the wrong shape is rejected, not trusted',
      code: `const api = mod.createTaskApi(async () => ${res("[{ id: 't1', title: 'Write', done: true }, { id: 7, title: 'Bad', done: false }]")});\nawait assert.rejects(api.listTasks(), (err) => err instanceof mod.HttpError && err.code === 'bad_response' && err.status === 200);\nconst api2 = mod.createTaskApi(async () => ${res("{ id: 't3', title: 'No done flag' }", 201)});\nawait assert.rejects(api2.createTask({ title: 'x' }), (err) => err.code === 'bad_response');`,
    },
    {
      name: 'isTaskDto checks every field',
      code: `assert.equal(mod.isTaskDto({ id: 'a', title: 'T', done: false }), true);\nassert.equal(mod.isTaskDto({ id: 'a', title: 'T', done: 'no' }), false);\nassert.equal(mod.isTaskDto({ id: 'a', done: false }), false);\nassert.equal(mod.isTaskDto(null), false);\nassert.equal(mod.isTaskDto('task'), false);`,
    },
  ],
  typeTests: code`
    // test: listTasks resolves to TaskDto[]
    const list: Expect<Equal<Awaited<ReturnType<ReturnType<typeof mod.createTaskApi>['listTasks']>>, mod.TaskDto[]>> = true;

    // test: createTask resolves to TaskDto
    const created: Expect<Equal<Awaited<ReturnType<ReturnType<typeof mod.createTaskApi>['createTask']>>, mod.TaskDto>> = true;

    // test: createTask needs a title
    const api = mod.createTaskApi(async () => ({ ok: true, status: 200, json: async () => [] }));
    // @ts-expect-error a CreateTaskDto has a title
    api.createTask({ done: true });

    // test: isTaskDto narrows unknown to TaskDto
    const raw: unknown = JSON.parse('{}');
    if (mod.isTaskDto(raw)) { const title: string = raw.title; }
  `,
  hints: [
    'Write a small `isObject(value): value is Record<string, unknown>` first; then `typeof value.id === \'string\'` type-checks.',
    'One `request<T>(path, init, check: (body: unknown) => body is T)` helper can serve both calls: T comes from the predicate you pass.',
    'Read the body inside try/catch, because an HTML error page is not JSON. Check `res.ok` before the shape.',
  ],
  explanation:
    'The shared types make the server and the client agree at compile time: rename `title` and both builds fail. They say nothing at runtime, though: `res.json()` is whatever arrived. Checking `res.ok` and the shape at this one boundary means every component downstream can trust `TaskDto` without its own checks.',
});

const HOOK_STARTER = code`
  import { useEffect, useState } from 'react';

  // shared/tasks.ts, and the client from the previous exercise (only the part this component needs)
  export interface TaskDto { id: string; title: string; done: boolean }
  export interface TaskApi { listTasks(): Promise<TaskDto[]> }

  // your code here: export type QueryState<T> = ...

  export function useTaskList(api: TaskApi) {
    // your code here: return { state, reload }
  }

  export function TaskPanel({ api }: { api: TaskApi }) {
    return <p role="status">Loading tasks...</p>;
  }
`;

const HOOK_SOLUTION = code`
  import { useEffect, useState } from 'react';

  export interface TaskDto { id: string; title: string; done: boolean }
  export interface TaskApi { listTasks(): Promise<TaskDto[]> }

  export type QueryState<T> =
    | { status: 'pending' }
    | { status: 'error'; error: Error }
    | { status: 'success'; data: T };

  export function useTaskList(api: TaskApi): { state: QueryState<TaskDto[]>; reload: () => void } {
    const [state, setState] = useState<QueryState<TaskDto[]>>({ status: 'pending' });
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
      let ignore = false;
      setState({ status: 'pending' });
      api.listTasks().then(
        (data) => {
          if (!ignore) setState({ status: 'success', data });
        },
        (error: unknown) => {
          if (!ignore) setState({ status: 'error', error: error instanceof Error ? error : new Error(String(error)) });
        }
      );
      return () => {
        ignore = true;
      };
    }, [api, attempt]);
    return { state, reload: () => setAttempt((n) => n + 1) };
  }

  export function TaskPanel({ api }: { api: TaskApi }) {
    const { state, reload } = useTaskList(api);
    if (state.status === 'pending') return <p role="status">Loading tasks...</p>;
    if (state.status === 'error') {
      return (
        <div>
          <p role="alert">Could not load tasks: {state.error.message}</p>
          <button onClick={reload}>Retry</button>
        </div>
      );
    }
    return (
      <ul aria-label="Tasks">
        {state.data.map((t) => (
          <li key={t.id}>
            {t.title}
            {t.done ? ' (done)' : ''}
          </li>
        ))}
      </ul>
    );
  }
`;

const hookNeed = `assert.equal(typeof mod.TaskPanel, 'function', 'export a component named TaskPanel');\nconst h = React.createElement;\nconst user = rtl.userEvent.setup({ delay: null, pointerEventsCheck: 0 });\nfunction deferred() { let resolve, reject; const promise = new Promise((res, rej) => { resolve = res; reject = rej; }); return { promise, resolve, reject }; }\n`;

const hookEx = componentEx({
  slug: 'typed-task-list-hook',
  title: 'A typed query hook and its status union',
  language: 'tsx',
  tier: 'core',
  difficulty: 2,
  skills: ['react-rendering', 'discriminated-unions'],
  forbid: ['any', 'as'],
  prompt: code`
    Write the hook a query library would give you, typed by hand:

    - \`export type QueryState<T>\`: \`{ status: 'pending' }\`, \`{ status: 'error'; error: Error }\` or
      \`{ status: 'success'; data: T }\`.
    - \`useTaskList(api)\` returns \`{ state: QueryState<TaskDto[]>, reload }\`. It calls \`api.listTasks()\` on mount
      and again on every \`reload()\`, starts each attempt as \`pending\`, and ignores a response that arrives after the
      component unmounted or a newer attempt started (the effect-cleanup guard from course 13).
    - \`TaskPanel({ api })\` narrows on \`state.status\`: \`<p role="status">Loading tasks...</p>\`, or
      \`<p role="alert">Could not load tasks: {message}</p>\` with a **Retry** button that calls \`reload\`, or a
      \`<ul aria-label="Tasks">\` with one \`<li>\` per task: the title, plus \` (done)\` for done tasks.

    ${NO_ANY} The type tests check that \`data\` is only reachable after narrowing.
  `,
  starter: HOOK_STARTER,
  solution: HOOK_SOLUTION,
  tests: [
    {
      name: 'pending first, then the tasks',
      code: hookNeed + `const d = deferred();\nrtl.render(h(mod.TaskPanel, { api: { listTasks: () => d.promise } }));\nassert.equal(rtl.screen.getByRole('status').textContent, 'Loading tasks...');\nd.resolve([{ id: 'a', title: 'Write', done: true }, { id: 'b', title: 'Ship', done: false }]);\nconst list = await rtl.screen.findByRole('list', { name: 'Tasks' });\nassert.deepStrictEqual([...list.querySelectorAll('li')].map((li) => li.textContent), ['Write (done)', 'Ship']);`,
    },
    {
      name: 'an error shows the message, and Retry loads again',
      code: hookNeed + `let calls = 0;\nconst api = { listTasks: () => (++calls === 1 ? Promise.reject(new Error('HTTP 503')) : Promise.resolve([{ id: 'a', title: 'Write', done: false }])) };\nrtl.render(h(mod.TaskPanel, { api }));\nconst alert = await rtl.screen.findByRole('alert');\nassert.equal(alert.textContent, 'Could not load tasks: HTTP 503');\nawait user.click(rtl.screen.getByRole('button', { name: 'Retry' }));\nawait rtl.screen.findByRole('list', { name: 'Tasks' });\nassert.equal(calls, 2);`,
    },
    {
      name: 'a slow first attempt cannot overwrite a newer one',
      code: hookNeed + `const first = deferred();\nlet calls = 0;\nconst api = { listTasks: () => (++calls === 1 ? first.promise : Promise.reject(new Error('down'))) };\nlet hook;\nfunction Probe() { hook = mod.useTaskList(api); return null; }\nrtl.render(h(Probe));\nawait rtl.act(async () => { hook.reload(); });\nawait rtl.waitFor(() => assert.equal(hook.state.status, 'error'));\nawait rtl.act(async () => { first.resolve([{ id: 'old', title: 'Old', done: false }]); await first.promise; });\nassert.equal(hook.state.status, 'error', 'the first response arrived late and must be ignored');`,
    },
    {
      name: 'a non-Error rejection still becomes an Error message',
      code: hookNeed + `rtl.render(h(mod.TaskPanel, { api: { listTasks: () => Promise.reject('offline') } }));\nconst alert = await rtl.screen.findByRole('alert');\nassert.equal(alert.textContent, 'Could not load tasks: offline');`,
    },
  ],
  typeTests: code`
    // test: data only exists after narrowing to success
    const s = { status: 'pending' } as mod.QueryState<number>;
    // @ts-expect-error data is not on every member of the union
    s.data;
    if (s.status === 'success') { const n: number = s.data; }

    // test: useTaskList returns QueryState<TaskDto[]>
    const ok: Expect<Equal<ReturnType<typeof mod.useTaskList>['state'], mod.QueryState<mod.TaskDto[]>>> = true;
  `,
  previewEntry: `<mod.TaskPanel api={{ listTasks: () => Promise.resolve([{ id: 'a', title: 'Write', done: true }, { id: 'b', title: 'Ship', done: false }]) }} />`,
  hints: [
    'Three object types joined with `|`, each with a literal `status`: that is what lets `state.status === \'success\'` narrow.',
    'Keep an `attempt` counter in state; `reload` bumps it, and the effect depends on `[api, attempt]`.',
    'Set `let ignore = false` in the effect and `ignore = true` in its cleanup; check it before every `setState`.',
  ],
  explanation:
    'This is the shape `useQuery<TaskDto[], Error>` gives you: a status union the component must narrow, so `data` cannot be read while loading and `error` cannot be read after success. Typing the hook from the shared `TaskDto` means a contract change surfaces in the component that renders it.',
});

export default lesson(
  'typed-api-client',
  'A Typed API Client and Query Hooks',
  `
> **Retrieve from course 9.** \`fetch\` resolves for every HTTP status, so a client checks \`res.ok\` and turns a
> failure into an error that keeps the status ([A fetch client](/lesson/http-rest/client-and-browser/fetch-client)).
> This lesson types that client from the same DTOs the server uses.

## One contract, two builds

The server's handlers and the React app both need to know what a task looks like. Write it **once**, in a module
both sides import with \`import type\` (a \`shared/\` folder in a monorepo, or a package):

\`\`\`ts
// shared/tasks.ts
export interface TaskDto { id: string; title: string; done: boolean }
export type CreateTaskDto = Pick<TaskDto, 'title'>;
export interface ApiErrorBody { error: { code: string; message: string } }
\`\`\`

Now a rename (\`title\` → \`name\`) breaks the server build **and** the client build, in the same pull request, instead
of a blank column in production. \`import type\` keeps the module type-only, so no server code ends up in the bundle.
OpenAPI generators (course 9 taught reading the document) produce the same kind of file from the contract.

## Types are a promise, the boundary checks it

Types are erased. \`const tasks: TaskDto[] = await res.json()\` compiles because \`json()\` returns \`any\`, and nothing
checks the data. So the client does three things at one boundary:

1. checks \`res.ok\` and turns a failure into an \`HttpError\` with the status and the server's error code;
2. reads the body as \`unknown\`;
3. narrows it with a type predicate (\`isTaskDto(value): value is TaskDto\`) before returning \`TaskDto\`.

\`\`\`ts
async function request<T>(path: string, init: RequestInit, check: (body: unknown) => body is T): Promise<T> {
  const res = await fetchFn(path, init);
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) throw toHttpError(res.status, body);
  if (!check(body)) throw new HttpError(res.status, 'bad_response', 'unexpected response shape');
  return body;            // narrowed to T by the predicate
}
\`\`\`

Every component downstream receives a real \`TaskDto\` and never repeats the checks. (A schema library such as Zod
does the predicate and the type in one declaration: course 7, "Schema-first types".)

## Typed query hooks

A query hook returns a **status union**, so the component must narrow before it reads data:

\`\`\`ts
type QueryState<T> =
  | { status: 'pending' }
  | { status: 'error'; error: Error }
  | { status: 'success'; data: T };
\`\`\`

With TanStack Query the types flow from the query function: \`useQuery({ queryKey: ['tasks'], queryFn: api.listTasks })\`
gives \`data: TaskDto[] | undefined\`, and \`TaskDto[]\` once you have checked \`status === 'success'\`. The exercises
build the hook by hand (the grader has no TanStack Query), with the stale-response guard from course 13.

### Common mistakes

- Copying the DTO interface into the client "for now": the two copies drift, and the compiler cannot see it.
- \`(await res.json()) as TaskDto[]\`: the cast silences the compiler and checks nothing.
- Typing the hook result as \`{ data?: T; error?: Error; loading: boolean }\`: every combination compiles, including
  "loading with data and an error".
- Importing server modules (not just types) into the client, which drags database code into the bundle.
`,
  [
    retrieve('http-rest/client-and-browser/check-response-ok', quiz({
      slug: 'quiz-retrieve-fetch-500',
      title: 'fetch and a 500',
      prompt: 'From course 9: `const res = await fetch(\'/api/tasks\')` and the server answers **500**. What happens?',
      options: [
        '`fetch` resolves with `res.ok === false` and `res.status === 500`',
        '`fetch` rejects with a TypeError, so the `await` throws',
        '`fetch` retries the request once before it resolves',
        '`fetch` resolves, and `res.json()` throws because errors have no body',
      ],
      answer: 0,
      skills: ['http-semantics'],
      hints: ['When does fetch reject at all?'],
      explanation:
        '`fetch` rejects only when no response arrives (offline, DNS, CORS). Any HTTP status resolves, so the client must check `res.ok` itself. Error responses often have a JSON body worth reading for the message.',
    })),
    quiz({
      slug: 'quiz-json-is-any',
      title: 'What did the annotation check?',
      prompt: '`const tasks: TaskDto[] = await res.json();` compiles. What has TypeScript verified about the data?',
      options: [
        'That every item has `id`, `title` and `done`, because the annotation is checked when the promise resolves',
        'Nothing about the data: `json()` returns `any`, so the annotation is a promise the server may break',
        'That the response is an array, but not what the items contain',
        'That the server and the client share the `TaskDto` interface',
      ],
      answer: 1,
      skills: ['type-narrowing'],
      hints: ['What does `res.json()` return in the type declarations?'],
      explanation:
        'Types are erased at runtime, and `json()` is typed `Promise<any>`, which is assignable to anything. The line compiles whatever arrives. A type predicate (or a schema) at this boundary is what turns `unknown` into a checked `TaskDto[]`.',
    }),
    compileQuiz({
      slug: 'compile-shared-dto-rename',
      title: 'The server renamed a field',
      prompt: 'The server team renamed `title` to `name` in the shared `TaskDto` and pushed. Your client code is unchanged. Will it compile?',
      code: code`
        interface TaskDto { id: string; name: string; done: boolean }
        export function rowLabel(task: TaskDto): string {
          return task.title + (task.done ? ' (done)' : '');
        }
      `,
      answer: 2339,
      line: 3,
      choices: [
        { code: 2339, text: "Error: Property 'title' does not exist on type 'TaskDto'." },
        { code: 18048, text: "Error: 'task.title' is possibly 'undefined'." },
        { code: 2322, text: "Error: Type 'string | undefined' is not assignable to 'string'." },
      ],
      tier: 'core',
      skills: ['type-narrowing'],
      explanation:
        'This is the point of one shared contract: the rename fails the client build at the exact line that used the old name, before anything ships. With a copied interface on the client, this would compile and render `undefined (done)`.',
    }),
    quiz({
      slug: 'quiz-usequery-data-type',
      title: 'The type of `data`',
      prompt: 'With TanStack Query, `const q = useQuery({ queryKey: [\'tasks\'], queryFn: api.listTasks })` where `listTasks(): Promise<TaskDto[]>`. What is the type of `q.data` before you check anything?',
      options: [
        '`TaskDto[]`, because the query function always resolves before render',
        '`unknown`, because the cache can hold any value under any key',
        '`TaskDto[] | undefined`: it is undefined until the first success',
        '`any`, because the library cannot infer types from a function',
      ],
      answer: 2,
      skills: ['type-narrowing'],
      hints: ['What does the component render on the very first pass?'],
      explanation:
        'The data type is inferred from what `queryFn` resolves to, and it is `undefined` while there is no data yet. Narrowing on `q.status === \'success\'` (or `q.isSuccess`) gives `TaskDto[]`. Typing the query function well is all it takes.',
    }),
    clientEx,
    hookEx,
    writtenEx({
      slug: 'explain-shared-contract',
      title: 'Explain it: shared types, checked responses',
      difficulty: 2,
      tier: 'core',
      skills: ['type-narrowing'],
      prompt: 'In 2–3 sentences, explain what importing one `TaskDto` on both the server and the client buys you, and why the client still checks each response at runtime.',
      rubric: [
        { id: 'compile-time', label: 'Says a change to the shared type fails both builds, so the two sides cannot drift silently.' },
        { id: 'erased', label: 'Says types are erased and `res.json()` is untyped, so the data that arrives is not checked by the compiler.' },
        { id: 'boundary', label: 'Says the client checks `res.ok` and the shape (a type predicate or schema) once at the boundary, so components can trust the type.' },
      ],
      solution:
        'One shared TaskDto means a rename or a new field breaks the server and the client build together, so they cannot drift. But types are erased: res.json() returns whatever arrived. So the client checks res.ok and narrows the body with a type predicate once, and components can trust TaskDto.',
      hints: ['What does the compiler know about the bytes the server sends?'],
      explanation:
        'Compile-time agreement and runtime checking solve different problems: one stops the code from drifting, the other stops bad data (an old server, a proxy page) from flowing into the UI as if it were typed.',
    }),
  ]
);
