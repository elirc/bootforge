import { lesson, quiz, typeEx, retrieve, code } from '../_lib.mjs';
import { compileQuiz } from '../_ts.mjs';

// Wave 15 (c12, rv-reinforce-a gap 5): contract-first types. http-rest owns reading an OpenAPI document
// (rest-and-urls/read-openapi); this lesson derives TypeScript types and a typed request builder from the same
// Tasks API contract, so the compiler rejects a call that the server would answer with 422.

const NO_ESCAPE = ['any', 'as', 'non-null'];

const TASK_TYPES = code`
  export type Priority = 'low' | 'normal' | 'high';
  export type Task = { id: number; title: string; dueDate: string | null; priority: Priority; createdAt: string };
  export type NewTask = { title: string; dueDate?: string | null; priority?: Priority };
`;

const OPERATIONS = code`
  export type ApiError = { error: { code: string; message: string } };

  export type Operations = {
    createTask: { path: '/projects/{projectId}/tasks'; method: 'POST'; params: { projectId: number }; body: NewTask; ok: Task };
    deleteTask: { path: '/tasks/{taskId}'; method: 'DELETE'; params: { taskId: number }; body: undefined; ok: null };
  };

  export const OPERATIONS = {
    createTask: { path: '/projects/{projectId}/tasks', method: 'POST' },
    deleteTask: { path: '/tasks/{taskId}', method: 'DELETE' },
  } as const;
`;

export const openapiTypesLesson = lesson(
  'openapi-types',
  'Contract-first Types from OpenAPI',
  `
## Retrieve first: read the contract

HTTP & REST read an OpenAPI operation in five steps: the path, its parameters, the \`$ref\` body schema with \`required\` and \`additionalProperties: false\`, the auth rule and every response ([Read an OpenAPI document](/lesson/http-rest/rest-and-urls/read-openapi)). Here the same Tasks API document becomes **TypeScript types**, so a call the server would refuse with a 422 does not compile.

## From schema to type

\`\`\`yaml
components:
  schemas:
    Task:
      type: object
      required: [id, title, dueDate, priority, createdAt]
      properties:
        id:        { type: integer, readOnly: true }
        title:     { type: string, maxLength: 100 }
        dueDate:   { type: [string, 'null'], format: date }
        priority:  { type: string, enum: [low, normal, high] }
        createdAt: { type: string, format: date-time, readOnly: true }
\`\`\`

\`\`\`ts
type Priority = 'low' | 'normal' | 'high';
type Task = { id: number; title: string; dueDate: string | null; priority: Priority; createdAt: string };
type NewTask = { title: string; dueDate?: string | null; priority?: Priority };
\`\`\`

Line by line: \`enum\` becomes a union of string literals, so \`'urgent'\` is a compile error; \`integer\` becomes \`number\` (TypeScript has no integer type, the server still checks it); \`type: [string, 'null']\` becomes \`string | null\`, which is not the same as optional: the key is always there in a \`Task\`, sometimes holding \`null\`. Fields in \`required\` are plain; the rest get \`?\`. \`readOnly\` fields (\`id\`, \`createdAt\`) are set by the server, so they appear in the response type \`Task\` and not in the request type \`NewTask\`, where \`priority\` is optional because the schema gives it a default.

| Schema | TypeScript |
|---|---|
| in \`required\` / not in \`required\` | \`title: string\` / \`dueDate?: ...\` |
| \`type: [string, 'null']\` | \`string \\| null\` |
| \`enum: [low, normal, high]\` | \`'low' \\| 'normal' \\| 'high'\` |
| \`readOnly: true\` | in the response type only |
| \`additionalProperties: false\` | an object literal with an extra key is a compile error |

### One map of operations

Generators such as openapi-typescript emit exactly this, plus one type that maps each operation to its path, parameters, body and success response. A client then has one generic request function whose arguments are checked against that map: pass the wrong parameter, or a body without \`title\`, and the editor flags it before anything is sent. Hand-written types drift; types written from (or generated from) the document change when the contract does.

### Common mistakes

- Typing \`dueDate?: string\` for a nullable field: the server sends \`null\`, and \`task.dueDate.length\` crashes at runtime.
- Reusing \`Task\` as the request type: the client is then asked for an \`id\` it cannot know.
- Widening \`priority\` to \`string\`: the compiler can no longer catch \`'urgent'\`.
- Casting the response with \`as Task\`: it compiles and checks nothing; validate or trust the contract, but never pretend.
`,
  [
    retrieve('http-rest/rest-and-urls/read-the-contract', quiz({
      slug: 'retrieve-what-to-send',
      title: 'What the contract accepts',
      prompt: 'In the Tasks API, `NewTask` has `required: [title]`, `additionalProperties: false`, and `priority` with `enum: [low, normal, high]` and `default: normal`. Which body does the contract accept?',
      options: [
        '`{ "title": "Ship it" }`, stored with priority `normal`',
        '`{ "priority": "high" }`, since every field has a default',
        '`{ "title": "Ship it", "owner": 7 }`, the extra field ignored',
        '`{ "title": "Ship it", "priority": "urgent" }`, any string',
      ],
      answer: 0,
      tier: 'core',
      skills: ['api-modeling'],
      explanation:
        '`title` is the only required field and `priority` falls back to its default. Without `title` the body breaks `required`; `owner` breaks `additionalProperties: false`, which means "reject", not "ignore"; and `urgent` is outside the enum. The types in this lesson turn each of those three into a compile error.',
    })),
    compileQuiz({
      slug: 'compile-missing-title',
      title: 'Will it compile? A body without its title',
      tier: 'core',
      code: code`
        type NewTask = { title: string; dueDate?: string | null; priority?: 'low' | 'normal' | 'high' };
        declare function createTask(projectId: number, body: NewTask): Promise<unknown>;
        export const call = createTask(12, { priority: 'high' });
      `,
      answer: 2345,
      line: 3,
      choices: [
        { code: 2345, text: 'Line 3: the body has no `title`, which `NewTask` requires.' },
        { code: 2322, text: 'Line 1: an optional `priority` needs a default value in the type.' },
        { code: 2554, text: 'Line 3: `createTask` expects a third argument, the token.' },
      ],
      skills: ['api-modeling', 'type-narrowing'],
      explanation:
        '`title` is required in the schema, so it is a required property of `NewTask`, and an object literal without it is not assignable to the parameter. The server would have answered 422; the compiler answers first. Defaults live in the schema and the server, not in the type.',
    }),
    compileQuiz({
      slug: 'compile-unknown-priority',
      title: 'Will it compile? A priority outside the enum',
      code: code`
        type NewTask = { title: string; dueDate?: string | null; priority?: 'low' | 'normal' | 'high' };
        declare function createTask(projectId: number, body: NewTask): Promise<unknown>;
        export const call = createTask(12, { title: 'Ship it', priority: 'urgent' });
      `,
      answer: 2322,
      line: 3,
      choices: [
        { code: 2322, text: "Line 3: `'urgent'` is not one of the three priority values." },
        { code: 2345, text: 'Line 3: `projectId` must be passed as a string from the URL.' },
        { code: 2353, text: 'Line 3: `priority` is not a known property of `NewTask`.' },
      ],
      skills: ['api-modeling', 'type-narrowing'],
      explanation:
        'The enum became a union of string literals, so the only strings `priority` accepts are `low`, `normal` and `high`. Widen it to `string` and this call compiles, then fails with a 422 at runtime.',
    }),
    compileQuiz({
      slug: 'compile-readonly-id',
      title: 'Will it compile? Sending the id on create',
      code: code`
        type NewTask = { title: string; dueDate?: string | null; priority?: 'low' | 'normal' | 'high' };
        declare function createTask(projectId: number, body: NewTask): Promise<unknown>;
        export const call = createTask(12, { id: 99, title: 'Ship it' });
      `,
      answer: 2353,
      line: 3,
      choices: [
        { code: 2353, text: 'Line 3: `id` is not a property of `NewTask`.' },
        { code: 2345, text: 'Line 3: `title` must come before `id` in the literal.' },
        { code: 2741, text: 'Line 3: the body is missing the required `priority`.' },
      ],
      skills: ['api-modeling'],
      explanation:
        '`id` is `readOnly` in the schema, so it belongs to `Task` (the response) and not to `NewTask`. An object literal with a property the target type does not list is an excess-property error, the compile-time twin of `additionalProperties: false`.',
    }),
    typeEx({
      slug: 'task-types',
      title: 'Write the types from the schema',
      tier: 'core',
      forbid: NO_ESCAPE,
      prompt: code`
        Translate the lesson's \`Task\` schema into types. Export:

        - \`Priority\`: the enum \`low | normal | high\`.
        - \`Task\`: the response shape: \`id\` (integer), \`title\`, \`dueDate\` (a string or null, always present), \`priority\`, \`createdAt\` (string). All required.
        - \`NewTask\`: the create body: \`title\` required; \`dueDate\` (string or null) and \`priority\` optional; no server-set fields.
        - \`TaskPatch\`: the PATCH body: every \`NewTask\` field optional, still no server-set fields. Derive it from \`NewTask\` instead of retyping it.

        No \`any\`, no \`as\`.
      `,
      starter: code`
        export type Priority = unknown;
        export type Task = unknown;
        export type NewTask = unknown;
        export type TaskPatch = unknown;
      `,
      solution: code`
        export type Priority = 'low' | 'normal' | 'high';
        export type Task = { id: number; title: string; dueDate: string | null; priority: Priority; createdAt: string };
        export type NewTask = { title: string; dueDate?: string | null; priority?: Priority };
        export type TaskPatch = Partial<NewTask>;
      `,
      typeTests: code`
        // test: Priority is exactly the three enum values
        const priority: Expect<Equal<mod.Priority, 'low' | 'normal' | 'high'>> = true;
        // test: a Task carries every field, and dueDate may be null
        const task: mod.Task = { id: 1, title: 'Ship it', dueDate: null, priority: 'low', createdAt: '2026-11-14T09:00:00Z' };
        const due: Expect<Equal<mod.Task['dueDate'], string | null>> = true;
        // test: a Task must have its id and createdAt
        // @ts-expect-error
        const noId: mod.Task = { title: 'x', dueDate: null, priority: 'low', createdAt: 't' };
        // @ts-expect-error
        const noCreated: mod.Task = { id: 1, title: 'x', dueDate: null, priority: 'low' };
        // test: a NewTask needs only a title
        const minimal: mod.NewTask = { title: 'Ship it' };
        const full: mod.NewTask = { title: 'Ship it', dueDate: null, priority: 'high' };
        // @ts-expect-error
        const noTitle: mod.NewTask = { priority: 'high' };
        // test: a NewTask has no server-set fields
        // @ts-expect-error
        const withId: mod.NewTask = { id: 1, title: 'x' };
        // @ts-expect-error
        const withCreated: mod.NewTask = { title: 'x', createdAt: 't' };
        // test: priority is the enum, not any string
        // @ts-expect-error
        const urgent: mod.NewTask = { title: 'x', priority: 'urgent' };
        // test: TaskPatch makes every NewTask field optional
        const empty: mod.TaskPatch = {};
        const patch: Expect<Equal<mod.TaskPatch, Partial<mod.NewTask>>> = true;
        // @ts-expect-error
        const patchId: mod.TaskPatch = { id: 2 };
      `,
      hints: [
        'The enum becomes a union of string literals; reuse Priority in both object types.',
        'Nullable is `string | null`; optional is `?`. A Task\'s dueDate is both required and nullable.',
        '`Partial<NewTask>` derives the PATCH body in one line.',
      ],
      skills: ['api-modeling', 'type-narrowing'],
      explanation:
        'Each schema keyword has one TypeScript spelling: `required` decides `?`, a `null` in the type list adds `| null`, `enum` becomes a literal union and `readOnly` decides which side of the wire a field lives on. Deriving `TaskPatch` with `Partial` mirrors the derived PATCH schema from the previous lesson: one source, no drift.',
    }),
    typeEx({
      slug: 'typed-request',
      title: 'A request builder typed by the contract',
      tier: 'core',
      forbid: NO_ESCAPE,
      prompt: code`
        The starter holds the lesson's types and an \`Operations\` map, the shape a generator emits from the OpenAPI document. Export a generic \`buildRequest(op, params, body)\` where \`op\` is a key of \`Operations\` and \`params\` and \`body\` are checked against that operation's entry. It returns \`{ method, url, body }\`:

        - \`method\` and the URL template come from \`OPERATIONS[op]\`;
        - every \`{name}\` in the template is replaced by \`encodeURIComponent(String(params[name]))\`;
        - \`body\` is \`JSON.stringify(body)\`, or \`undefined\` when the operation's body is \`undefined\`.

        \`buildRequest('createTask', { projectId: 12 }, { title: 'Ship it' })\` → \`{ method: 'POST', url: '/projects/12/tasks', body: '{"title":"Ship it"}' }\`. Also export \`type OkBody<K extends keyof Operations>\`, the success body of operation \`K\`. No \`any\`, no \`as\` (\`as const\` is fine).
      `,
      starter: `${TASK_TYPES}
${OPERATIONS}
export type OkBody = unknown;

export function buildRequest(op, params, body) {
  // your code here
}
`,
      solution: `${TASK_TYPES}
${OPERATIONS}
export type OkBody<K extends keyof Operations> = Operations[K]['ok'];

export function buildRequest<K extends keyof Operations>(
  op: K,
  params: Operations[K]['params'],
  body: Operations[K]['body'],
): { method: string; url: string; body: string | undefined } {
  const values: Record<string, number> = params;
  const url = OPERATIONS[op].path.replace(/\\{(\\w+)\\}/g, (_match: string, name: string) => encodeURIComponent(String(values[name])));
  return { method: OPERATIONS[op].method, url, body: body === undefined ? undefined : JSON.stringify(body) };
}
`,
      typeTests: code`
        // test: a valid create call compiles
        const ok = mod.buildRequest('createTask', { projectId: 12 }, { title: 'Ship it', priority: 'high' });
        const shape: Expect<Equal<typeof ok.url, string>> = true;
        // test: the path parameter must be a number
        // @ts-expect-error
        mod.buildRequest('createTask', { projectId: '12' }, { title: 'Ship it' });
        // test: the body is checked against NewTask
        // @ts-expect-error
        mod.buildRequest('createTask', { projectId: 12 }, { priority: 'high' });
        // @ts-expect-error
        mod.buildRequest('createTask', { projectId: 12 }, { title: 'x', priority: 'urgent' });
        // test: each operation has its own parameters
        // @ts-expect-error
        mod.buildRequest('deleteTask', { projectId: 1 }, undefined);
        mod.buildRequest('deleteTask', { taskId: 7 }, undefined);
        // test: unknown operations are rejected
        // @ts-expect-error
        mod.buildRequest('archiveTask', { taskId: 7 }, undefined);
        // test: OkBody reads the success type from the map
        const created: Expect<Equal<mod.OkBody<'createTask'>, mod.Task>> = true;
        const deleted: Expect<Equal<mod.OkBody<'deleteTask'>, null>> = true;
      `,
      tests: [
        {
          name: 'builds the create request',
          code: "assert.equal(typeof mod.buildRequest, 'function', 'export buildRequest');\nassert.deepStrictEqual(mod.buildRequest('createTask', { projectId: 12 }, { title: 'Ship it' }), { method: 'POST', url: '/projects/12/tasks', body: '{\"title\":\"Ship it\"}' });",
        },
        {
          name: 'builds a request with no body',
          code: "assert.deepStrictEqual(mod.buildRequest('deleteTask', { taskId: 7 }, undefined), { method: 'DELETE', url: '/tasks/7', body: undefined });",
        },
        {
          name: 'encodes the path parameter',
          code: "assert.equal(mod.buildRequest('deleteTask', { taskId: 'a/b' }, undefined).url, '/tasks/a%2Fb');\nassert.equal(mod.buildRequest('createTask', { projectId: 3 }, { title: 'x', dueDate: null }).body, '{\"title\":\"x\",\"dueDate\":null}');",
        },
      ],
      hints: [
        'Declare `<K extends keyof Operations>` and type the arguments as `Operations[K][\'params\']` and `Operations[K][\'body\']`.',
        'A params object of the map is assignable to `Record<string, number>`, which lets you index it by the names found in the template.',
        '`OkBody<K>` is an indexed access type: `Operations[K][\'ok\']`.',
      ],
      skills: ['api-modeling', 'type-narrowing'],
      explanation:
        'The map is the contract in type form, and the generic ties the three arguments to one entry: once `op` is `\'createTask\'`, `params` must be `{ projectId: number }` and `body` a `NewTask`. Generated clients work exactly like this, which is why a contract change shows up as compile errors in every affected call instead of 422s in production.',
    }),
    quiz({
      slug: 'quiz-generate-or-handwrite',
      title: 'Why derive the types',
      prompt: 'The server adds a required `projectRole` field to `NewTask` in the OpenAPI document. Which client setup finds every call that now breaks before it ships?',
      options: [
        'Types regenerated from the document in the build',
        'A hand-written `NewTask` type kept next to the client code',
        'Casting every response with `as Task` so the editor stays quiet',
        'A wiki page that lists the fields the API currently accepts',
      ],
      answer: 0,
      skills: ['api-modeling'],
      explanation:
        'Only types that come from the document change when the document does; then every `createTask` call without `projectRole` is a compile error. A hand-written type silently keeps the old shape, a cast checks nothing, and documentation is read by people, not by the compiler.',
    }),
  ]
);
