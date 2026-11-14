import { lesson, codeEx, fnEx, quiz, outputEx, writtenEx, reviewEx, code } from '../_lib.mjs';

// Read an OpenAPI document (wave 15, rv-reinforce-a gap 5): find the operation, its parameters, the request body
// schema, the auth rule and every response, then predict what a client must send. The spec is a plain JS object
// (what a YAML parser hands you), so the exercises need no YAML library and no network.

/** The lesson's example contract, also used by the tests (as JSON text so each test gets a fresh copy). */
const TASKS_SPEC = {
  openapi: '3.1.0',
  info: { title: 'Tasks API', version: '1.2.0' },
  security: [{ bearer: [] }],
  paths: {
    '/health': { get: { security: [], responses: { 200: { description: 'ok' } } } },
    '/projects/{projectId}/tasks': {
      parameters: [{ $ref: '#/components/parameters/ProjectId' }],
      get: {
        parameters: [
          { name: 'page', in: 'query', required: false, schema: { type: 'integer', minimum: 1, default: 1 } },
          { name: 'status', in: 'query', required: true, schema: { type: 'string', enum: ['open', 'done'] } },
        ],
        responses: { 200: { description: 'A page of tasks' }, 401: { $ref: '#/components/responses/Unauthorized' }, 404: { $ref: '#/components/responses/NotFound' } },
      },
      post: {
        parameters: [{ name: 'Idempotency-Key', in: 'header', required: false, schema: { type: 'string' } }],
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/NewTask' } } } },
        responses: {
          201: { description: 'Created', headers: { Location: { schema: { type: 'string' } } } },
          401: { $ref: '#/components/responses/Unauthorized' },
          404: { $ref: '#/components/responses/NotFound' },
          422: { $ref: '#/components/responses/ValidationFailed' },
        },
      },
    },
    '/tasks/{taskId}': {
      delete: {
        parameters: [{ name: 'taskId', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 204: { description: 'Deleted' }, 401: { $ref: '#/components/responses/Unauthorized' }, 404: { $ref: '#/components/responses/NotFound' } },
      },
    },
  },
  components: {
    parameters: { ProjectId: { name: 'projectId', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } } },
    schemas: {
      NewTask: {
        type: 'object',
        required: ['title'],
        additionalProperties: false,
        properties: {
          title: { type: 'string', minLength: 1, maxLength: 100 },
          dueDate: { type: 'string', format: 'date' },
          priority: { type: 'string', enum: ['low', 'normal', 'high'], default: 'normal' },
        },
      },
      Error: { type: 'object', required: ['error'], properties: { error: { type: 'object', required: ['code', 'message'] } } },
    },
    responses: {
      Unauthorized: { description: 'Missing or invalid token' },
      NotFound: { description: 'No such project or task' },
      ValidationFailed: { description: 'The body broke a schema rule', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
    },
    securitySchemes: { bearer: { type: 'http', scheme: 'bearer' } },
  },
};
const SPEC_JSON = JSON.stringify(TASKS_SPEC);
const withSpec = (body) => `const spec = JSON.parse(${JSON.stringify(SPEC_JSON)});\n${body}`;

export const openapiLesson = lesson(
  'read-openapi',
  'Read an OpenAPI document',
  `
## The contract, written down

Most APIs you call at work (and many you build) publish an **OpenAPI** document: a YAML or JSON file that lists every route, what it accepts and what it can answer. Docs sites, client generators and request validators are all built from it. Reading one is faster and more reliable than guessing from a single example request, because the example shows the happy path and the contract shows everything.

Here is the part of a tasks API you need to create a task:

\`\`\`yaml
openapi: 3.1.0
security:
  - bearer: []                  # every operation needs a token unless it says otherwise
paths:
  /projects/{projectId}/tasks:
    parameters:
      - $ref: '#/components/parameters/ProjectId'
    post:
      parameters:
        - name: Idempotency-Key
          in: header
          required: false
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: '#/components/schemas/NewTask' }
      responses:
        '201': { description: Created, headers: { Location: ... } }
        '401': { $ref: '#/components/responses/Unauthorized' }
        '404': { $ref: '#/components/responses/NotFound' }
        '422': { $ref: '#/components/responses/ValidationFailed' }
components:
  parameters:
    ProjectId: { name: projectId, in: path, required: true, schema: { type: integer, minimum: 1 } }
  schemas:
    NewTask:
      type: object
      required: [title]
      additionalProperties: false
      properties:
        title:    { type: string, minLength: 1, maxLength: 100 }
        dueDate:  { type: string, format: date }
        priority: { type: string, enum: [low, normal, high], default: normal }
  securitySchemes:
    bearer: { type: http, scheme: bearer }
\`\`\`

### Read it in five steps

1. **Find the operation.** \`paths\` → the URL template → the method. \`{projectId}\` is a path parameter you fill in: \`POST /projects/12/tasks\`.
2. **Collect the parameters.** Parameters on the path item apply to every method under it; the operation adds its own. \`in\` says where each goes (\`path\`, \`query\`, \`header\`, \`cookie\`). Path parameters are always required; the others only when \`required: true\`. Here: \`projectId\` (path, an integer ≥ 1), and an optional \`Idempotency-Key\` header for safe retries.
3. **Follow the \`$ref\` to the body schema.** \`#/components/schemas/NewTask\` is a path inside the same document. \`required\` lists the fields you must send (\`title\`), \`properties\` lists all you may send, and \`additionalProperties: false\` means any other field is a validation error, not ignored.
4. **Check the auth rule.** Top-level \`security\` applies to every operation unless one overrides it (\`security: []\` makes it public, like a health check). \`bearer\` means \`Authorization: Bearer <token>\`, never a token in the URL.
5. **Read every response.** The success status (201, with a \`Location\` header) and each error status with its schema. \`422\` points at \`ValidationFailed\`, which uses the shared \`Error\` schema: the same envelope you built in *JSON APIs*. So the client can plan its branches before it writes a line: 401 → sign in again, 404 → "no such project", 422 → show the field errors.

So the request a client must send is:

\`\`\`http
POST /projects/12/tasks
Authorization: Bearer eyJhbGciOi...
Content-Type: application/json

{ "title": "Ship it", "priority": "high" }
\`\`\`

### Common mistakes

- Copying the example body and missing a required field, or adding one that \`additionalProperties: false\` rejects.
- Treating every 2xx as the same: a 204 has no body to parse.
- Forgetting path-level parameters and global \`security\`, because they are not written under the method.
- Handling only the success response and turning every documented error into "something went wrong".
`,
  [
    quiz({
      slug: 'quiz-what-to-send',
      prompt: 'Using the lesson\'s contract, which request creates a task in project 12?',
      options: [
        '`POST /projects/12/tasks?token=<t>` with body `{"title":"Ship it"}`',
        '`POST /projects/12/tasks`, `Authorization: Bearer <t>`, body `{"title":"Ship it"}`',
        '`PUT /projects/12/tasks`, `Authorization: Bearer <t>`, body `{"name":"Ship it"}`',
        '`POST /projects/12/tasks`, `Authorization: Bearer <t>`, body `{"title":"Ship it","id":5}`',
      ],
      answer: 1,
      skills: ['http-semantics'],
      hints: ['Check four things: method, auth, required fields, and `additionalProperties`.'],
      explanation:
        'The operation is POST, the global `security` asks for a bearer token in the Authorization header, and NewTask requires `title`. The query-string token breaks the auth rule (and leaks into logs), PUT and `name` break the method and the schema, and the extra `id` is rejected because `additionalProperties` is false: the server assigns ids.',
    }),
    quiz({
      slug: 'quiz-422-contract',
      prompt: 'The create operation lists `\'422\': { $ref: \'#/components/responses/ValidationFailed\' }`, and that response uses the shared `Error` schema. What does this tell a client author?',
      options: [
        'A 422 arrives only when the body is not valid JSON, so it never needs field messages',
        'Every 422 body has the Error shape, so one handler can show its field errors',
        'The client must send a `ValidationFailed` header for the server to report errors',
        'A 422 has no body; the client compares its request with the schema to find the field',
      ],
      answer: 1,
      skills: ['error-contracts'],
      hints: ['A `$ref` under a status code points at the description of that response, body included.'],
      explanation:
        'Documented error responses are part of the contract. Because ValidationFailed reuses the shared Error envelope, the client can write one error handler for every endpoint and show `fields` next to the form inputs. Unparseable JSON is usually a 400, and responses are never selected by a header the client sends.',
    }),
    outputEx({
      slug: 'output-follow-ref',
      difficulty: 2,
      code: code`
        const spec = {
          paths: { '/tasks/{id}': { patch: {
            requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/TaskPatch' } } } },
            responses: { 422: {}, 200: {}, 404: {} },
          } } },
          components: { schemas: { TaskPatch: {
            type: 'object', minProperties: 1, additionalProperties: false,
            properties: { title: { type: 'string', maxLength: 100 }, done: { type: 'boolean' } },
          } } },
        };
        const op = spec.paths['/tasks/{id}'].patch;
        const ref = op.requestBody.content['application/json'].schema.$ref;
        const schema = ref.split('/').slice(1).reduce((node, key) => node[key], spec);
        console.log(ref.split('/').pop());
        console.log(Object.keys(schema.properties).join(','));
        console.log(schema.required ?? 'none required');
        console.log(Object.keys(op.responses).join(' '));
      `,
      skills: ['http-semantics'],
      hints: ['`slice(1)` drops the leading `#`; the rest is a path of keys from the top of the document.', 'Object keys that look like integers are listed in ascending order.'],
      explanation:
        'A local `$ref` is a path of keys from the document root, so the reduce walks components → schemas → TaskPatch. That schema lists two optional fields and no `required` array: a PATCH may send either one (and `minProperties: 1` asks for at least one). Status keys are integer-like strings, which JavaScript lists in ascending order: `200 404 422`.',
    }),
    codeEx({
      slug: 'request-contract',
      title: 'What must the client send?',
      prompt: code`
        Export \`requestContract(spec, method, path)\` that reads one operation of an OpenAPI document (a parsed object like the lesson's) and returns what a client needs, or \`null\` when \`spec.paths[path]\` has no such method (any casing):

        - \`params\`: the parameters the client must send, as \`'<in>:<name>'\` strings, sorted. Combine the path item's \`parameters\` with the operation's; a parameter may be a \`{ $ref: '#/components/...' }\` that you resolve first. Path parameters are always required; others only with \`required: true\`.
        - \`body\`: the sorted \`required\` list of the \`application/json\` request body schema (resolve its \`$ref\`; \`[]\` when the schema has no \`required\`), or \`null\` when there is no request body.
        - \`auth\`: \`true\` when the operation's \`security\` (or, if it has none, the top-level \`security\`) is a non-empty array.
        - \`success\`: the lowest 2xx status in \`responses\`, as a number (\`null\` when there is none).
        - \`errors\`: every other status in \`responses\`, as numbers, ascending.

        Write the \`resolveRef(spec, node)\` helper too: it returns \`node\` unchanged unless \`node.$ref\` is a string like \`'#/components/schemas/NewTask'\`, which it follows key by key from the top of \`spec\`.
      `,
      tests: [
        ...[
          ['create task: path param from a $ref, required body field, bearer auth, 201', 'spec', 'post', '/projects/{projectId}/tasks', { params: ['path:projectId'], body: ['title'], auth: true, success: 201, errors: [401, 404, 422] }],
          ['list tasks: a required query param counts, an optional one does not', 'spec', 'GET', '/projects/{projectId}/tasks', { params: ['path:projectId', 'query:status'], body: null, auth: true, success: 200, errors: [401, 404] }],
          ['delete: 204 is the success status', 'spec', 'delete', '/tasks/{taskId}', { params: ['path:taskId'], body: null, auth: true, success: 204, errors: [401, 404] }],
          ['health: an empty security on the operation overrides the global rule', 'spec', 'get', '/health', { params: [], body: null, auth: false, success: 200, errors: [] }],
          ['a method the path does not have is null', 'spec', 'put', '/projects/{projectId}/tasks', null],
          ['an unknown path is null', 'spec', 'get', '/nope', null],
          [
            'required header and query params, sorted body fields, the lowest 2xx wins',
            JSON.stringify({ paths: { '/a': { post: { parameters: [{ name: 'x-trace', in: 'header', required: true }, { name: 'b', in: 'query', required: true }], requestBody: { content: { 'application/json': { schema: { type: 'object', required: ['z', 'a'] } } } }, responses: { 400: {}, 202: {}, 200: {} } } } } }),
            'POST', '/a', { params: ['header:x-trace', 'query:b'], body: ['a', 'z'], auth: false, success: 200, errors: [202, 400] },
          ],
          [
            'a body schema without required gives [], global security applies',
            JSON.stringify({ security: [{ key: [] }], paths: { '/b': { put: { requestBody: { content: { 'application/json': { schema: { type: 'object' } } } }, responses: { 204: {}, 409: {} } } } } }),
            'put', '/b', { params: [], body: [], auth: true, success: 204, errors: [409] },
          ],
          [
            'no 2xx at all: success is null, and a 3xx is not a success',
            JSON.stringify({ paths: { '/old': { get: { responses: { 404: {}, 301: {}, 300: {} } } } } }),
            'get', '/old', { params: [], body: null, auth: false, success: null, errors: [300, 301, 404] },
          ],
        ].map(([name, specExpr, method, path, expect]) => ({
          name,
          code: withSpec(`assert.equal(typeof mod.requestContract, 'function', 'export requestContract');\nassert.deepStrictEqual(mod.requestContract(${specExpr}, ${JSON.stringify(method)}, ${JSON.stringify(path)}), ${JSON.stringify(expect)});`),
        })),
        {
          name: 'resolveRef follows a local reference and passes other nodes through',
          code: withSpec("assert.equal(typeof mod.resolveRef, 'function', 'export resolveRef');\nassert.deepStrictEqual(mod.resolveRef(spec, { $ref: '#/components/parameters/ProjectId' }), spec.components.parameters.ProjectId);\nassert.deepStrictEqual(mod.resolveRef(spec, { $ref: '#/components/schemas/NewTask' }).required, ['title']);\nconst plain = { name: 'page', in: 'query' };\nassert.equal(mod.resolveRef(spec, plain), plain);"),
        },
      ],
      starter: code`
        export function resolveRef(spec, node) {
          // follow '#/a/b/c' from the top of spec
        }

        export function requestContract(spec, method, path) {
          // your code here
        }
      `,
      solution: code`
        export function resolveRef(spec, node) {
          if (!node || typeof node.$ref !== 'string') return node;
          return node.$ref.replace(/^#\\//, '').split('/').reduce((obj, key) => obj?.[key], spec);
        }

        export function requestContract(spec, method, path) {
          const item = spec.paths?.[path];
          const op = item?.[method.toLowerCase()];
          if (!op) return null;
          const params = [...(item.parameters ?? []), ...(op.parameters ?? [])]
            .map((p) => resolveRef(spec, p))
            .filter((p) => p.in === 'path' || p.required === true)
            .map((p) => p.in + ':' + p.name)
            .sort();
          const schema = resolveRef(spec, op.requestBody?.content?.['application/json']?.schema);
          const body = schema ? [...(schema.required ?? [])].sort() : null;
          const security = op.security ?? spec.security ?? [];
          const statuses = Object.keys(op.responses ?? {}).map(Number).sort((a, b) => a - b);
          const success = statuses.find((s) => s >= 200 && s < 300) ?? null;
          return { params, body, auth: security.length > 0, success, errors: statuses.filter((s) => s !== success) };
        }
      `,
      tier: 'core',
      skills: ['http-semantics'],
      hints: [
        'resolveRef: drop the leading `#/`, split on `/`, then reduce over the keys starting from `spec`.',
        'Parameters: spread the path item\'s and the operation\'s arrays, resolve each, filter, map to strings, sort.',
        '`op.security ?? spec.security ?? []`: an explicit empty array on the operation means "public" and must win.',
      ],
      explanation:
        'This is the reading procedure from the lesson, written as code: locate the operation, merge path-level and operation parameters, follow references, apply the auth override rule, and split the responses into the one success the client expects and the errors it must handle. Client generators and request validators start with exactly this walk over the document.',
    }),
    fnEx({
      slug: 'rejected-fields',
      title: 'Which fields will the server reject?',
      prompt:
        'Export `rejectedFields(schema, body)` for an object schema like NewTask. Return the sorted list of problems the server will report: `\'missing:<field>\'` for each `required` field absent from `body` (or `undefined`), and `\'unknown:<field>\'` for each key of `body` that is not in `schema.properties` when `schema.additionalProperties === false`. Return `[]` when the body fits.',
      fn: 'rejectedFields',
      cases: [
        { args: [TASKS_SPEC.components.schemas.NewTask, { title: 'Ship it', priority: 'high' }], expect: [] },
        { args: [TASKS_SPEC.components.schemas.NewTask, { priority: 'high' }], expect: ['missing:title'] },
        { args: [TASKS_SPEC.components.schemas.NewTask, { title: 'x', id: 5, owner: 'me' }], expect: ['unknown:id', 'unknown:owner'] },
        { args: [TASKS_SPEC.components.schemas.NewTask, { name: 'x' }], expect: ['missing:title', 'unknown:name'] },
        { args: [{ type: 'object', required: ['a'], properties: { a: {} } }, { a: 1, extra: true }], expect: [] },
        { args: [{ type: 'object', properties: { a: {} }, additionalProperties: false }, {}], expect: [] },
      ],
      starter: 'export function rejectedFields(schema, body) {\n  // your code here\n}\n',
      solution: code`
        export function rejectedFields(schema, body) {
          const problems = [];
          for (const field of schema.required ?? []) {
            if (body[field] === undefined) problems.push('missing:' + field);
          }
          if (schema.additionalProperties === false) {
            const known = schema.properties ?? {};
            for (const key of Object.keys(body)) {
              if (!Object.hasOwn(known, key)) problems.push('unknown:' + key);
            }
          }
          return problems.sort();
        }
      `,
      skills: ['crud-validation'],
      hints: ['Two loops: required fields over the schema, unknown fields over the body.', 'Without `additionalProperties: false`, extra fields are allowed.'],
      explanation:
        'These are the two schema rules a client most often breaks when it copies an example: a missing required field and a field the contract does not allow. Checking them from the document before sending turns a 422 round trip into a compile-time-like warning, and the same check is what server-side schema validators run first.',
    }),
    reviewEx({
      slug: 'review-client-vs-contract',
      title: 'Review: a client call against the contract',
      prompt: 'A teammate wrote this client for the lesson\'s create-task operation. Compare it with the contract and flag every line that breaks it.',
      code: code`
        export async function createTask(fetchFn, token, projectId, input) {
          const url = '/projects/' + projectId + '/task';
          const res = await fetchFn(url + '?token=' + token, {
            method: 'PUT',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ name: input.title, priority: input.priority }),
          });
          if (res.status === 200) return res.json();
          throw new Error('create failed: ' + res.status);
        }
      `,
      issues: [
        { match: "'/task'", category: 'bug', note: 'The path is `/projects/{projectId}/tasks` (plural): this URL is a 404.' },
        { match: "'?token=' + token", category: 'security', note: 'The contract uses bearer auth: send `Authorization: Bearer <token>`. A token in the query string leaks into logs and history.' },
        { match: "method: 'PUT'", category: 'bug', note: 'The create operation is POST; PUT on the collection is not in the contract.' },
        { match: 'name: input.title', category: 'bug', note: 'NewTask requires `title`, and `additionalProperties: false` rejects `name`: a guaranteed 422.' },
        { match: 'res.status === 200', category: 'bug', note: 'Success is 201 Created, so every successful create would throw here. Check `res.ok` or 201.' },
      ],
      tier: 'core',
      skills: ['http-semantics'],
      hints: ['Walk the five reading steps: operation, parameters, body schema, auth, responses.'],
      explanation:
        'Each flagged line contradicts one part of the document: the path, the auth scheme, the method, the body schema and the success status. Reading the contract first, instead of a single example, would have caught all five before the first request.',
    }),
    writtenEx({
      slug: 'explain-read-contract',
      title: 'Explain: reading an OpenAPI operation',
      prompt: 'In 2–3 sentences, explain how you find in an OpenAPI document what a client must send to an operation and what it can get back, and why that beats copying an example request.',
      starter: '',
      solution:
        'Find the path and method under paths, then collect its parameters, follow the request body $ref to the required fields and allowed properties, and check security for the auth header. The responses list the success status and every error with its schema. An example shows one happy call; the contract shows every rule and failure.',
      rubric: [
        { id: 'steps', label: 'Names the reading steps: operation, parameters, body schema via $ref, security.' },
        { id: 'responses', label: 'Says the responses give the success status and each error with its schema, so the client plans its branches.' },
        { id: 'why-contract', label: 'Says an example shows one happy path while the contract has every required field, rule and error.' },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['http-semantics'],
      hints: ['What does a single example request not tell you?'],
      explanation:
        'OpenAPI turns tribal knowledge into a document every tool can read. A developer who reads it before coding writes a client that handles 401, 404 and 422 on purpose instead of discovering them in production.',
    }),
  ]
);

/** Lets other files (and the tests above) reuse the example contract. */
export { TASKS_SPEC };
