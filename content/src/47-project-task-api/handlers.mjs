import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, ref, S, has, RES, REPO, CLOCK, TASK, WITH_SCHEMA, INS } from './_task.mjs';

const M = 'handlers';

const CONVENTION = `*(Simulation: \`req\` is a plain object \`{ method, path, params, query, body, headers, user }\`. \`res\` is a recorder from the tests: \`statusCode\` starts at 200; \`status(code)\`, \`json(body)\`, \`set(name, value)\` and \`end()\` record and return \`res\`; header names are stored lowercase in \`res.headers\`.)*`;

const REPO_NOTE = `*(The fake \`repo\` has \`get(id)\` → task or \`null\`, \`create(task)\` → stored copy with a new \`id\`, \`update(id, changes)\` → merged task or \`null\`, \`remove(id)\` → boolean, \`list(ownerId)\` → array.)*`;

// test-side validators the handlers receive by dependency injection
const VALIDATE = "const validate = (b) => b && typeof b.title === 'string' && b.title.trim() ? { ok: true, value: { ...b, title: b.title.trim() } } : { ok: false, errors: { title: 'title is required' } };";
const VALIDATE_PATCH = "const validatePatch = (b) => { if (!b || typeof b !== 'object' || Object.keys(b).length === 0) return { ok: false, errors: { body: 'nothing to update' } }; if ('title' in b && (typeof b.title !== 'string' || !b.title.trim())) return { ok: false, errors: { title: 'title is required' } }; return { ok: true, value: b }; };";
const SEEDED = `${RES} ${REPO} ${TASK} const repo = mkRepo([task({ id: 1 }), task({ id: 2, title: 'Second', status: 'doing', version: 4 }), task({ id: 3, ownerId: 2, title: 'Bens' })]);`;

// ---------- Lesson 1: create and read ----------

const createRead = lesson('create-read', 'Create & Read Handlers', `
## Handlers are thin

A route handler in this project does three things and nothing more:

1. **Parse** the request (path params, body, the signed-in user).
2. **Call** the domain functions and the repository.
3. **Respond** with a status code and a JSON body.

All the rules already live in the domain module and the repository. Handlers just connect HTTP to them. As in *Express APIs*, these exercises use a **simulation**: \`req\` is a plain object and \`res\` is a recorder the tests inspect. There is no server and no network.

Handlers get their dependencies (\`repo\`, \`clock\`, \`validate\`) from a **factory**:

\`\`\`js
function makeGetTask({ repo }) {
  return (req, res) => { /* uses repo */ };
}
\`\`\`

Tests pass a fake in-memory repo; the real app passes the SQLite repo from the last module. Same handler, different wiring.

## Three layers, three jobs

As the API grows, keep each kind of decision in one layer:

| Layer | Owns | Never does |
|---|---|---|
| route handler | parsing \`req\`, choosing the status code and body | SQL, business rules |
| service | business rules that need one or more repository calls ("complete a task", "only the owner may rename") | read \`req\`/\`res\` or write SQL |
| repository | SQL, placeholders, row-to-object mapping | HTTP status codes |

A handler that calls \`db.prepare(...)\` itself cannot be tested without a database and spreads SQL across the codebase. A service reports "not found" by throwing a domain error such as \`NotFoundError\`; only the handler turns it into \`404\`. Do not add a layer that merely forwards a call: when a handler needs exactly one repository call and no rule, calling the repository directly is fine.

## One error shape

Every error response uses the same body, so clients write one error handler:

\`\`\`js
{ error: { code: 'not_found', message: 'task not found' } }
{ error: { code: 'validation_failed', message: 'invalid task', fields: { title: 'title is required' } } }
\`\`\`

### Worked example: GET /tasks/:id

\`\`\`js
function makeGetTask({ repo }) {
  return (req, res) => {
    const id = parseId(req.params.id);
    if (id === null) {
      return res.status(400).json({ error: { code: 'invalid_id', message: 'id must be a positive integer' } });
    }
    const task = repo.get(id);
    if (!task) {
      return res.status(404).json({ error: { code: 'not_found', message: 'task not found' } });
    }
    res.status(200).json(task);
  };
}
\`\`\`

Line by line: path params always arrive as **strings**, so \`parseId\` turns \`"7"\` into \`7\` and rejects \`"abc"\` or \`"1.5"\`. Each failure \`return\`s right after responding, so the handler cannot respond twice. The success path is last.

### Common mistakes

- Forgetting \`return\` after an error response, so the code keeps going and responds again.
- Passing \`req.params.id\` (a string) to a repository that compares numbers.
- Answering \`200\` for a create. New resources get \`201 Created\` and a \`Location\` header.
- Putting validation rules in the handler instead of calling the validator.
`, [
  quiz({
    slug: 'quiz-create-status',
    prompt: '`POST /tasks` succeeded and created task 12. Which response is most correct?',
    options: [
      '201 Created, header Location: /tasks/12, body: the new task',
      '200 OK, body: { success: true }',
      '204 No Content',
      '302 Found, header Location: /tasks/12, so the client follows it',
    ],
    answer: 0,
    hints: ['A new resource was created, and the client will want to know where it lives.'],
    explanation: '`201` says a resource was created, `Location` says where, and returning the stored task saves the client a follow-up GET (it learns the id, defaults, and timestamps).',
  }),
  flashcard({
    slug: 'card-error-shape',
    front: 'What does every error body in this project look like?',
    back: '`{ error: { code, message } }`, plus `fields` for validation errors. `code` is a stable machine-readable string; `message` is for humans.',
    explanation: 'Clients branch on `code` (which never changes) and show `message`. One shape means one error handler on the client.',
  }),
  stepsEx({
    slug: 'worked-create-handler',
    title: 'Wiring POST /tasks',
    prompt: 'Goal: `makeCreateTask({ repo, clock, validate })` returns a handler that creates a task from `req.body` for the signed-in user `req.user`.',
    steps: [
      { text: 'Recap of what exists: `validateNewTask(body)` returns `{ ok, value | errors }` (domain module), and the repository stores tasks. The handler is the glue. Step one: validate.',
        question: 'Validation failed. Which status and code?',
        options: ['400 with code validation_failed and the field errors', '422 with the raw validator output', '500, because the input broke the server'], answer: 0 },
      { text: 'A bad body is the client\'s mistake: `400` with `{ error: { code: "validation_failed", message: "invalid task", fields: result.errors } }`. Step two: build the task from `result.value`.',
        question: 'Where does `ownerId` come from?',
        options: ['`req.body.ownerId`', '`req.user.id`', 'A query parameter'], answer: 1 },
      { text: 'Identity comes from authentication, never from the body. Build the task with defaults and `clock.now()`, then `const created = repo.create(task)`.',
        question: 'What does the response need besides status 201 and the body?',
        options: ['A Location header pointing at the new task', 'A Set-Cookie header holding the new task id', 'Nothing else'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction makeCreateTask({ repo, clock, validate }) {\n  return (req, res) => {\n    const result = validate(req.body);\n    if (!result.ok) return res.status(400).json({ error: { code: \'validation_failed\', message: \'invalid task\', fields: result.errors } });\n    const now = clock.now();\n    const v = result.value;\n    const created = repo.create({ ownerId: req.user.id, title: v.title, /* defaults... */ createdAt: now, updatedAt: now });\n    res.status(201).set(\'Location\', `/tasks/${created.id}`).json(created);\n  };\n}\n```' },
    ],
    hints: ['Validate, build, store, respond.'],
    explanation: 'The handler adds no rules of its own. It validates with the injected validator, takes identity from `req.user`, takes time from the injected clock, and answers `201` with a `Location` header.',
    skills: ['http-semantics'],
  }),
  fnEx({
    slug: 'parse-id',
    title: 'Parse a path id',
    prompt: 'Export `parseId(raw)`. Path params are strings. Return the number for a positive integer written with plain digits and no leading zero (`"7"` → `7`), otherwise `null` (`"0"`, `"007"`, `"-1"`, `"1.5"`, `"abc"`, `""`, `undefined`). Also return `null` above `Number.MAX_SAFE_INTEGER`.',
    fn: 'parseId',
    starter: S('parseId(raw)'),
    solution: 'export function parseId(raw) {\n  if (typeof raw !== \'string\' || !/^[1-9]\\d*$/.test(raw)) return null;\n  const n = Number(raw);\n  return Number.isSafeInteger(n) ? n : null;\n}',
    cases: [
      { args: ['7'], expect: 7 },
      { args: ['1024'], expect: 1024 },
      { args: ['0'], expect: null },
      { args: ['007'], expect: null },
      { args: ['-1'], expect: null },
      { args: ['1.5'], expect: null },
      { args: ['abc'], expect: null },
      { args: [''], expect: null },
      { args: ['99999999999999999999'], expect: null },
    ],
    hints: ['A regex like `/^[1-9]\\d*$/` checks the shape.', '`Number.isSafeInteger` catches huge values.'],
    explanation: '`Number("1.5")` and `parseInt("7abc")` both accept things an id should not. A strict regex plus a safe-integer check means every id that reaches the repository is a real, exact positive integer.',
    skills: ['crud-validation'],
  }),
  codeEx({
    slug: 'send-error',
    title: 'A sendError helper',
    prompt: `Export \`sendError(res, status, code, message, fields)\`. Respond with \`status\` and body \`{ error: { code, message } }\`. Add \`fields\` inside \`error\` only when it is provided. Return \`res\`.

${CONVENTION}`,
    starter: S('sendError(res, status, code, message, fields)'),
    solution: 'export function sendError(res, status, code, message, fields) {\n  const error = { code, message };\n  if (fields !== undefined) error.fields = fields;\n  return res.status(status).json({ error });\n}',
    tests: [
      t('basic error', `${has('sendError')} ${RES} const res = mkRes(); const out = mod.sendError(res, 404, 'not_found', 'task not found'); assert.equal(out, res); assert.equal(res.statusCode, 404); assert.deepStrictEqual(res.body, { error: { code: 'not_found', message: 'task not found' } });`),
      t('with fields', `${has('sendError')} ${RES} const res = mkRes(); mod.sendError(res, 400, 'validation_failed', 'invalid task', { title: 'title is required' }); assert.deepStrictEqual(res.body, { error: { code: 'validation_failed', message: 'invalid task', fields: { title: 'title is required' } } });`),
      t('no fields key without fields, any status', `${has('sendError')} ${RES} const res = mkRes(); assert.equal(mod.sendError(res, 409, 'version_conflict', 'task was changed'), res); assert.equal(res.statusCode, 409); assert.equal(res.ended, true); assert.deepStrictEqual(res.body, { error: { code: 'version_conflict', message: 'task was changed' } }); assert.equal(Object.hasOwn(res.body.error, 'fields'), false);`),
    ],
    hints: ['Build the inner error object, then add `fields` conditionally.', "`res.status(status).json(...)` already returns `res`, so you can return that chain directly."],
    explanation: 'A single helper guarantees the error shape stays identical across every handler. Leaving `fields` out when there is nothing to report keeps bodies minimal.',
    skills: ['error-contracts'],
  }),
  parsonsEx({
    slug: 'parsons-get-handler',
    title: 'GET /tasks/:id',
    prompt: 'Arrange the lines into the body of the get handler.',
    lines: [
      'return (req, res) => {',
      '  const id = parseId(req.params.id);',
      '  if (id === null) return sendError(res, 400, "invalid_id", "bad id");',
      '  const task = repo.get(id);',
      '  if (!task) return sendError(res, 404, "not_found", "task not found");',
      '  res.status(200).json(task);',
      '};',
    ],
    distractors: ['  const task = repo.get(req.params.id);'],
    hints: ['You need a number before you can look anything up.'],
    explanation: 'Parse, guard, load, guard, respond. The distractor passes the raw string to the repository, which would never find a task stored under the number 7.',
    skills: ['http-semantics'],
  }),
  codeEx({
    slug: 'get-task-handler',
    title: 'GET /tasks/:id',
    prompt: `Export \`makeGetTask({ repo })\` returning a handler for \`GET /tasks/:id\`:

- invalid id (not a positive integer string without leading zeros) → \`400\` \`{ error: { code: 'invalid_id', message: 'id must be a positive integer' } }\`
- no such task → \`404\` \`{ error: { code: 'not_found', message: 'task not found' } }\`
- otherwise \`200\` with the task

${CONVENTION}

${REPO_NOTE}`,
    starter: S('makeGetTask({ repo })'),
    solution: `export function makeGetTask({ repo }) {
  return (req, res) => {
    const raw = req.params.id;
    const id = typeof raw === 'string' && /^[1-9]\\d*$/.test(raw) ? Number(raw) : null;
    if (id === null) return res.status(400).json({ error: { code: 'invalid_id', message: 'id must be a positive integer' } });
    const task = repo.get(id);
    if (!task) return res.status(404).json({ error: { code: 'not_found', message: 'task not found' } });
    res.status(200).json(task);
  };
}`,
    tests: [
      t('200 with the task', `${has('makeGetTask')} ${SEEDED} const res = mkRes(); await mod.makeGetTask({ repo })({ method: 'GET', params: { id: '2' }, headers: {} }, res); assert.equal(res.statusCode, 200); assert.equal(res.body.title, 'Second'); assert.deepStrictEqual(repo.calls, [['get', 2]]);`),
      t('404 for a missing task', `${has('makeGetTask')} ${SEEDED} const res = mkRes(); await mod.makeGetTask({ repo })({ method: 'GET', params: { id: '99' }, headers: {} }, res); assert.equal(res.statusCode, 404); assert.deepStrictEqual(res.body, { error: { code: 'not_found', message: 'task not found' } });`),
      t('400 for bad ids, without touching the repo', `${has('makeGetTask')} ${SEEDED} for (const id of ['abc', '0', '1.5', '01']) { const res = mkRes(); await mod.makeGetTask({ repo })({ method: 'GET', params: { id }, headers: {} }, res); assert.equal(res.statusCode, 400, id); assert.equal(res.body.error.code, 'invalid_id'); } assert.deepStrictEqual(repo.calls, []);`),
    ],
    hints: ['Parse the id first; a bad id should never reach the repo.', 'Return right after each error response.'],
    explanation: 'The handler is a short chain of guards ending in the success response. Rejecting malformed ids before the lookup keeps garbage out of the data layer and gives the client a precise `400` instead of a misleading `404`.',
    skills: ['http-semantics', 'error-contracts'],
  }),
  spotEx({
    slug: 'spot-missing-return',
    title: 'A 404 that is not a 404',
    prompt: '`GET /tasks/99` (no such task) ends with status `200` and body `null`. Click the buggy line.',
    code: code`
      function makeGetTask({ repo }) {
        return (req, res) => {
          const task = repo.get(Number(req.params.id));
          if (!task) {
            res.status(404).json({ error: { code: 'not_found' } });
          }
          res.status(200).json(task);
        };
      }`,
    bugLines: [5],
    hints: ['What runs after the 404 response is recorded?'],
    explanation: 'Line 5 responds but does not stop the function, so line 7 runs next and overwrites the status with 200 and the body with `null`. Real Express would throw "Cannot set headers after they are sent". The fix is `return res.status(404)...` on line 5.',
    skills: ['debugging', 'http-semantics'],
  }),
  codeEx({
    slug: 'list-tasks-handler',
    title: 'GET /tasks',
    prompt: `Export \`makeListTasks({ repo })\` returning a handler for \`GET /tasks\`. Load the signed-in user's tasks with \`repo.list(req.user.id)\`, sort them by \`id\` ascending, and respond \`200\` with \`{ data: tasks, count: <number of tasks> }\`.

${CONVENTION}

${REPO_NOTE}`,
    starter: S('makeListTasks({ repo })'),
    solution: 'export function makeListTasks({ repo }) {\n  return (req, res) => {\n    const data = repo.list(req.user.id).sort((a, b) => a.id - b.id);\n    res.status(200).json({ data, count: data.length });\n  };\n}',
    tests: [
      t('lists only the user\'s tasks', `${has('makeListTasks')} ${RES} ${REPO} ${TASK} const repo = mkRepo([task({ id: 5 }), task({ id: 2 }), task({ id: 3, ownerId: 2 })]); const res = mkRes(); await mod.makeListTasks({ repo })({ method: 'GET', user: { id: 1 }, query: {}, headers: {} }, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body.data.map((x) => x.id), [2, 5]); assert.equal(res.body.count, 2);`),
      t('empty list', `${has('makeListTasks')} ${RES} ${REPO} const repo = mkRepo([]); const res = mkRes(); await mod.makeListTasks({ repo })({ method: 'GET', user: { id: 1 }, query: {}, headers: {} }, res); assert.deepStrictEqual(res.body, { data: [], count: 0 });`),
      t('ids sort as numbers', `${has('makeListTasks')} ${RES} ${REPO} ${TASK} const repo = mkRepo([task({ id: 10, ownerId: 2 }), task({ id: 9, ownerId: 2 }), task({ id: 100, ownerId: 2 }), task({ id: 1 })]); const res = mkRes(); await mod.makeListTasks({ repo })({ method: 'GET', user: { id: 2 }, query: {}, headers: {} }, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body.data.map((x) => x.id), [9, 10, 100]); assert.equal(res.body.count, 3); assert.deepStrictEqual(repo.calls.filter((c) => c[0] === 'list'), [['list', 2]]);`),
    ],
    hints: ['Use `req.user.id`, not a query parameter, to choose whose tasks to list.', "Sort with a comparator, `(a, b) => a.id - b.id`; the default `sort()` compares ids as strings."],
    explanation: 'The list is scoped by the authenticated user, so nobody can list another user\'s tasks by changing a URL. Wrapping the array in `{ data, count }` leaves room for paging fields later without breaking clients.',
    skills: ['http-semantics', 'authorization'],
  }),
  fillEx({
    slug: 'fill-created-response',
    title: 'The 201 response',
    prompt: 'Complete the success response of the create handler.',
    template: 'const created = repo.create(task);\nres.status(___)\n  .set("___", `/tasks/${created.id}`)\n  .json(___);',
    blanks: [['201'], ['Location', 'location'], ['created']],
    hints: ['Which status means "created"? Which header says where it lives?'],
    explanation: '`201 Created` with a `Location` header is the standard answer to a successful POST that creates a resource. The body is the stored task, including the id the repository assigned.',
    skills: ['http-semantics'],
  }),
  codeEx({
    slug: 'extract-task-reader',
    title: 'Move the SQL out of the handler',
    prompt: `This handler mixes HTTP and SQL, so it cannot be tested without a database:

\`\`\`js
app.get('/tasks/:id', (req, res) => {
  const row = db.prepare('SELECT id, title, status FROM tasks WHERE id = ' + req.params.id).get();
  if (!row || row.owner_id !== req.user.id) return res.status(404).json({ error: 'nope' });
  res.json(row);
});
\`\`\`

Split it into two exports:

- \`makeTaskReader(db)\` returns \`{ findForOwner(id, ownerId) }\`, the repository part: ONE parameterized query on the full schema's \`tasks\` table, scoped by owner, returning a plain \`{ id, title, status }\` or \`null\` when the task is missing or belongs to someone else.
- \`makeGetTaskHandler({ tasks })\` returns the handler. It receives only \`tasks\` (anything with a \`findForOwner\` method), never \`db\`. An id that is not a positive integer string answers \`400\` \`{ error: { code: 'invalid_id', message: 'id must be a positive integer' } }\` without calling \`tasks\`. Otherwise it calls \`tasks.findForOwner(id, req.user.id)\` with a NUMBER id: \`null\` → \`404\` \`{ error: { code: 'not_found', message: 'task not found' } }\`, else \`200\` with exactly the object \`findForOwner\` returned.

${CONVENTION}`,
    starter: 'export function makeTaskReader(db) {\n  // return { findForOwner(id, ownerId) { ... } }\n}\n\nexport function makeGetTaskHandler({ tasks }) {\n  // return (req, res) => { ... }\n}\n',
    solution: `export function makeTaskReader(db) {
  return {
    findForOwner(id, ownerId) {
      const row = db.prepare('SELECT id, title, status FROM tasks WHERE id = ? AND owner_id = ?').get(id, ownerId);
      return row ? { id: row.id, title: row.title, status: row.status } : null;
    },
  };
}

export function makeGetTaskHandler({ tasks }) {
  return (req, res) => {
    const raw = req.params.id;
    const id = typeof raw === 'string' && /^[1-9]\\d*$/.test(raw) ? Number(raw) : null;
    if (id === null) return res.status(400).json({ error: { code: 'invalid_id', message: 'id must be a positive integer' } });
    const task = tasks.findForOwner(id, req.user.id);
    if (!task) return res.status(404).json({ error: { code: 'not_found', message: 'task not found' } });
    return res.status(200).json(task);
  };
}`,
    tests: [
      t('the reader runs one owner-scoped, parameterized query on real SQLite', `assert.equal(typeof mod.makeTaskReader, 'function', 'export a function named makeTaskReader'); ${WITH_SCHEMA} ${INS} ins(7, 1, 'Ana task', { status: 'doing' }); ins(8, 2, 'Ben task'); const sqls = []; const prep0 = db.prepare.bind(db); db.prepare = (sql) => { sqls.push(sql); return prep0(sql); }; const tasks = mod.makeTaskReader(db); assert.deepStrictEqual(plain(tasks.findForOwner(7, 1)), { id: 7, title: 'Ana task', status: 'doing' }); assert.equal(tasks.findForOwner(8, 1), null, "Ben's task must look missing to Ana"); assert.equal(tasks.findForOwner(99, 1), null); assert.ok(sqls.every((s) => !/\\b(7|8|99)\\b/.test(s)), 'bind the id and owner with placeholders: ' + sqls.join(' | '));`),
      t('edge: the handler works with a fake reader and no database at all', `assert.equal(typeof mod.makeGetTaskHandler, 'function', 'export a function named makeGetTaskHandler'); ${RES} const calls = []; const found = { id: 7, title: 'From the fake', status: 'todo' }; const tasks = { findForOwner(id, ownerId) { calls.push([id, ownerId]); return id === 7 ? found : null; } }; const handler = mod.makeGetTaskHandler({ tasks }); const ok = mkRes(); await handler({ method: 'GET', params: { id: '7' }, user: { id: 1 }, headers: {} }, ok); assert.equal(ok.statusCode, 200); assert.equal(ok.body, found, 'respond with the object the reader returned; the handler must not query anything itself'); const missing = mkRes(); await handler({ method: 'GET', params: { id: '9' }, user: { id: 1 }, headers: {} }, missing); assert.equal(missing.statusCode, 404); assert.deepStrictEqual(missing.body, { error: { code: 'not_found', message: 'task not found' } }); assert.deepStrictEqual(calls, [[7, 1], [9, 1]], 'call tasks.findForOwner(numberId, req.user.id)');`),
      t('a bad id is a 400 and never reaches the reader', `assert.equal(typeof mod.makeGetTaskHandler, 'function', 'export a function named makeGetTaskHandler'); ${RES} let called = 0; const handler = mod.makeGetTaskHandler({ tasks: { findForOwner() { called++; return null; } } }); for (const id of ['abc', '0', '7 OR 1=1']) { const res = mkRes(); await handler({ method: 'GET', params: { id }, user: { id: 1 }, headers: {} }, res); assert.equal(res.statusCode, 400, id); assert.equal(res.body.error.code, 'invalid_id'); } assert.equal(called, 0);`),
    ],
    hints: ['The reader is the only code that sees SQL: `WHERE id = ? AND owner_id = ?` does the ownership check in the query.', 'The handler only parses, calls `tasks.findForOwner(id, req.user.id)` and picks a status; it never receives `db`.'],
    explanation: 'Splitting along the layer boundary turns one untestable function into two easy ones: the reader is tested against real SQLite, and the handler against a five-line fake with no database. Moving the owner check into the WHERE clause also fixes the original bugs, the concatenated id and the owner comparison against a column the query never selected. The handler test passes a fake and checks it received the call, which a handler that queried the database itself could not satisfy.',
    skills: ['layering', 'injection-defense'],
  }),
  parsonsEx({
    slug: 'parsons-thin-handler',
    title: 'A thin rename handler',
    prompt: 'Arrange the lines into `makeRenameTask({ service })`: parse the id (400 on a bad one), let the service apply the rules and save, then answer 200 with the task it returns. The handler never touches SQL.',
    lines: [
      'function makeRenameTask({ service }) {',
      '  return (req, res) => {',
      '    const id = parseId(req.params.id);',
      '    if (id === null) return res.status(400).json({ error: { code: "invalid_id", message: "id must be a positive integer" } });',
      '    const task = service.rename(req.user.id, id, req.body.title);',
      '    return res.status(200).json(task);',
      '  };',
      '}',
    ],
    distractors: ['    const task = db.prepare("UPDATE tasks SET title = ? WHERE id = ? RETURNING *").get(req.body.title, id);'],
    hints: ['The id must be valid before anything uses it.', 'Which line would put SQL in the route layer?'],
    explanation: 'The handler parses, guards and delegates; the service decides whether this user may rename this task and calls the repository. The distractor writes SQL in the handler and skips the ownership rule entirely, which is exactly what the layer split prevents.',
    skills: ['layering'],
  }),
  codeEx({
    slug: 'create-task-handler',
    title: 'Challenge: POST /tasks',
    difficulty: 3,
    prompt: `Export \`makeCreateTask({ repo, clock, validate })\` returning a handler for \`POST /tasks\`.

- \`validate(req.body)\` returns \`{ ok: true, value }\` or \`{ ok: false, errors }\`. On failure respond \`400\` with \`{ error: { code: 'validation_failed', message: 'invalid task', fields: errors } }\` and do not touch the repo.
- On success build the task: \`ownerId: req.user.id\`, \`title\`, \`description\` (default \`''\`), \`status: 'todo'\`, \`priority\` (default \`'medium'\`), \`dueDate\` (default \`null\`), \`tags\` (default \`[]\`), \`version: 1\`, \`createdAt\` and \`updatedAt\` = \`clock.now()\`, \`completedAt: null\`. Take these only from \`value\`, never \`ownerId\` or \`status\` from the body.
- \`repo.create(task)\` returns the stored task with its \`id\`. Respond \`201\`, header \`Location: /tasks/<id>\`, body = the stored task.

${CONVENTION}

${REPO_NOTE}`,
    starter: S('makeCreateTask({ repo, clock, validate })'),
    solution: `export function makeCreateTask({ repo, clock, validate }) {
  return (req, res) => {
    const result = validate(req.body);
    if (!result.ok) {
      return res.status(400).json({ error: { code: 'validation_failed', message: 'invalid task', fields: result.errors } });
    }
    const v = result.value;
    const now = clock.now();
    const created = repo.create({
      ownerId: req.user.id,
      title: v.title,
      description: v.description ?? '',
      status: 'todo',
      priority: v.priority ?? 'medium',
      dueDate: v.dueDate ?? null,
      tags: v.tags ?? [],
      version: 1,
      createdAt: now,
      updatedAt: now,
      completedAt: null,
    });
    res.status(201).set('Location', \`/tasks/\${created.id}\`).json(created);
  };
}`,
    tests: [
      t('201 with Location and defaults', `${has('makeCreateTask')} ${RES} ${REPO} ${CLOCK} ${VALIDATE} const repo = mkRepo([{ id: 4, ownerId: 1 }]); const res = mkRes(); await mod.makeCreateTask({ repo, clock: makeClock(777), validate })({ method: 'POST', user: { id: 2 }, body: { title: ' Plan ' }, headers: {} }, res); assert.equal(res.statusCode, 201); assert.equal(res.headers.location, '/tasks/5'); assert.deepStrictEqual(res.body, { ownerId: 2, title: 'Plan', description: '', status: 'todo', priority: 'medium', dueDate: null, tags: [], version: 1, createdAt: 777, updatedAt: 777, completedAt: null, id: 5 });`),
      t('keeps validated optional fields', `${has('makeCreateTask')} ${RES} ${REPO} ${CLOCK} ${VALIDATE} const repo = mkRepo(); const res = mkRes(); await mod.makeCreateTask({ repo, clock: makeClock(1), validate })({ method: 'POST', user: { id: 1 }, body: { title: 'A', priority: 'high', dueDate: '2026-12-01', tags: ['x'], description: 'd' }, headers: {} }, res); assert.equal(res.body.priority, 'high'); assert.equal(res.body.dueDate, '2026-12-01'); assert.deepStrictEqual(res.body.tags, ['x']); assert.equal(res.body.description, 'd');`),
      t('ignores ownerId and status from the body', `${has('makeCreateTask')} ${RES} ${REPO} ${CLOCK} const validate = (b) => ({ ok: true, value: b }); const repo = mkRepo(); const res = mkRes(); await mod.makeCreateTask({ repo, clock: makeClock(1), validate })({ method: 'POST', user: { id: 1 }, body: { title: 'A', ownerId: 99, status: 'done', version: 9 }, headers: {} }, res); assert.equal(res.body.ownerId, 1); assert.equal(res.body.status, 'todo'); assert.equal(res.body.version, 1);`),
      t('400 with field errors and no write', `${has('makeCreateTask')} ${RES} ${REPO} ${CLOCK} ${VALIDATE} const repo = mkRepo(); const res = mkRes(); await mod.makeCreateTask({ repo, clock: makeClock(1), validate })({ method: 'POST', user: { id: 1 }, body: { title: '' }, headers: {} }, res); assert.equal(res.statusCode, 400); assert.deepStrictEqual(res.body, { error: { code: 'validation_failed', message: 'invalid task', fields: { title: 'title is required' } } }); assert.deepStrictEqual(repo.calls, []);`),
    ],
    hints: ['Validate first and return on failure.', 'Build the task field by field from `result.value` and `req.user`.', 'Chain `status(201).set("Location", ...).json(created)`.'],
    explanation: 'This handler is the whole create path in miniature: injected validation, identity from authentication, time from the clock, persistence through the repo, and the correct `201` plus `Location`. Building the task field by field is what makes the `ownerId: 99` attack in the tests harmless even with a lax validator.',
    skills: ['http-semantics', 'crud-validation'],
  }),
  codeEx({
    slug: 'signup-handler',
    title: 'POST /users',
    prompt: `Export \`makeSignup({ users, validate })\` returning a handler for \`POST /users\`.

- \`validate(req.body)\` → on failure \`400\` \`{ error: { code: 'validation_failed', message: 'invalid user', fields: errors } }\`.
- \`users.create(value)\` returns \`{ ok: true, user }\` or \`{ ok: false, reason: 'email_taken' }\`. For a taken email respond \`409\` \`{ error: { code: 'email_taken', message: 'email already registered' } }\`.
- Otherwise \`201\`, header \`Location: /users/<id>\`, body = the user.

${CONVENTION}`,
    starter: S('makeSignup({ users, validate })'),
    solution: `export function makeSignup({ users, validate }) {
  return (req, res) => {
    const result = validate(req.body);
    if (!result.ok) return res.status(400).json({ error: { code: 'validation_failed', message: 'invalid user', fields: result.errors } });
    const created = users.create(result.value);
    if (!created.ok) return res.status(409).json({ error: { code: 'email_taken', message: 'email already registered' } });
    res.status(201).set('Location', \`/users/\${created.user.id}\`).json(created.user);
  };
}`,
    tests: [
      t('201 for a new user', `${has('makeSignup')} ${RES} const taken = new Set(['ana@x.com']); const users = { create(v) { if (taken.has(v.email)) return { ok: false, reason: 'email_taken' }; return { ok: true, user: { id: 3, ...v } }; } }; const validate = (b) => b.email ? { ok: true, value: { email: b.email, name: b.name } } : { ok: false, errors: { email: 'email must be a valid address' } }; const res = mkRes(); await mod.makeSignup({ users, validate })({ method: 'POST', body: { email: 'cy@x.com', name: 'Cy' }, headers: {} }, res); assert.equal(res.statusCode, 201); assert.equal(res.headers.location, '/users/3'); assert.deepStrictEqual(res.body, { id: 3, email: 'cy@x.com', name: 'Cy' });`),
      t('409 for a taken email', `${has('makeSignup')} ${RES} const users = { create() { return { ok: false, reason: 'email_taken' }; } }; const validate = (b) => ({ ok: true, value: b }); const res = mkRes(); await mod.makeSignup({ users, validate })({ method: 'POST', body: { email: 'ana@x.com', name: 'A' }, headers: {} }, res); assert.equal(res.statusCode, 409); assert.deepStrictEqual(res.body, { error: { code: 'email_taken', message: 'email already registered' } });`),
      t('400 without calling create', `${has('makeSignup')} ${RES} let called = false; const users = { create() { called = true; } }; const validate = () => ({ ok: false, errors: { email: 'bad' } }); const res = mkRes(); await mod.makeSignup({ users, validate })({ method: 'POST', body: {}, headers: {} }, res); assert.equal(res.statusCode, 400); assert.deepStrictEqual(res.body.error.fields, { email: 'bad' }); assert.equal(called, false);`),
    ],
    hints: ['Same skeleton as POST /tasks, plus one more failure branch from the repository result.', "Check the two failures in order: validation first (400), then the result of `users.create` (409). Only then set `Location` to `/users/<id>` and respond 201."],
    explanation: 'The create pattern transfers to a second resource. The new piece is mapping a repository failure reason to an HTTP status: a uniqueness clash is a `409 Conflict`, not a `400`, because the input was well formed but collides with existing state.',
    skills: ['http-semantics', 'error-contracts'],
    reviewOf: ref(M, 'create-read', 'create-task-handler'),
  }),
]);

// ---------- Lesson 2: update and delete ----------

const updateDelete = lesson('update-delete', 'Update & Delete Handlers', `
## Changing and removing tasks

Two more routes complete the CRUD set:

- \`PATCH /tasks/:id\` sends only the fields to change. It uses \`applyPatch\` from the domain module.
- \`DELETE /tasks/:id\` removes the task and answers \`204 No Content\` (no body).

## Lost updates and If-Match

Ana opens task 7 (version 3) on her laptop. Ben opens it on his phone. Both edit and save. Without a check, the second save silently erases the first. The project uses **optimistic concurrency over HTTP**:

1. Every task response includes its \`version\`, and the handler sets an \`ETag\` header like \`"3"\`.
2. A client sending \`PATCH\` must include \`If-Match: "3"\`, the version it edited.
3. If the stored version is no longer 3, the handler answers \`409 Conflict\` and the client reloads.
4. A \`PATCH\` with no \`If-Match\` at all gets \`428 Precondition Required\`.

### Worked example: the patch pipeline

\`\`\`js
const id = parseId(req.params.id);                  // 400 if bad
const expected = parseIfMatch(req.headers['if-match']); // 428 if missing
const check = validatePatch(req.body);              // 400 if invalid
const task = repo.get(id);                          // 404 if missing
if (task.version !== expected) /* 409 version_conflict */;
const result = applyPatch(task, check.value, clock.now()); // 409 invalid_transition
const saved = result.changed ? repo.update(id, result.task) : task;
res.status(200).set('ETag', \`"\${saved.version}"\`).json(saved);
\`\`\`

Read it top to bottom: each line can end the request with one specific status, and the order goes from cheapest check to most expensive. Nothing is written until every check passes. A no-op patch skips the write and keeps the version.

## Idempotent actions

\`POST /tasks/:id/complete\` is a convenience route. Calling it twice should be harmless: the second call sees the task is already \`done\` and returns it unchanged. Clients and proxies retry requests, so making actions safe to repeat (idempotent) avoids double effects.

### Common mistakes

- Sending a JSON body with \`204\`. A 204 response has no body; use \`res.status(204).end()\`.
- Returning \`404\` for a malformed id. A bad id is a \`400\`; a well-formed id with no task is a \`404\`.
- Comparing the \`If-Match\` string \`"3"\` (with quotes) to the number \`3\`.
- Writing to the repo before all checks pass.
`, [
  quiz({
    slug: 'quiz-patch-vs-put',
    prompt: 'A client wants to change only a task\'s priority. Why does this API use `PATCH` instead of `PUT`?',
    options: [
      'PATCH sends only the changed fields; PUT replaces the whole resource, so every field must be resent',
      'PUT is not allowed in REST APIs, so a strict client library would refuse to send it',
      'PATCH responses are cached by browsers and proxies, while PUT responses never are',
      'PATCH is faster because it skips validation',
    ],
    answer: 0,
    hints: ['What happens to fields a PUT body leaves out?'],
    explanation: 'With `PUT`, a missing field means "set it to empty/default". `PATCH` changes only what is sent, which is what a "change priority" button needs and is less likely to clobber fields edited elsewhere.',
  }),
  outputEx({
    slug: 'output-if-match',
    prompt: 'This helper reads the version from an `If-Match` header. Predict the output.',
    code: code`
      function parseIfMatch(header) {
        const m = /^"(\\d+)"$/.exec(header ?? '');
        return m ? Number(m[1]) : null;
      }
      console.log(parseIfMatch('"3"'), parseIfMatch('3'), parseIfMatch(undefined), parseIfMatch('"12"') + 1);
    `,
    hints: ['The regex requires the double quotes around the digits.'],
    explanation: 'ETags are quoted strings, so `"3"` parses to 3, while the bare `3` does not match and gives `null`. A missing header becomes `""`, which also gives `null`. `"12"` parses to the number 12, so adding 1 gives 13.',
  }),
  stepsEx({
    slug: 'worked-patch-order',
    title: 'Ordering the PATCH checks',
    prompt: 'Goal: decide the order of checks in `PATCH /tasks/:id` so each failure gets the right status and nothing is written early.',
    steps: [
      { text: 'Recap: from the last lesson, `GET /tasks/:id` already does parse id (400) then load (404). PATCH adds three checks: the `If-Match` header (428), the body (400), and the version (409). Start with what needs no database.',
        question: 'Which check should run first?', options: ['Load the task from the repo', 'Parse the id from the path', 'Compare versions'], answer: 1 },
      { text: 'Parsing the id, reading `If-Match`, and validating the body are all free (no I/O), so they go first, in that order. Only then load the task.',
        question: 'The task exists with version 5, but `If-Match` says `"4"`. Which status?', options: ['400 Bad Request', '409 Conflict', '412 Precondition Failed'], answer: 1 },
      { text: 'This API uses `409` with code `version_conflict` and includes `currentVersion: 5` so the client can reload. (Some APIs use `412`; pick one and document it.) Next, `applyPatch` may reject the status move.',
        question: 'The patch changes nothing (`{ title: "same" }`). Should the repo be called?', options: ['Yes, always save', 'No, return the current task unchanged'], answer: 1 },
      { text: 'Final order: id → If-Match → body → load → version → applyPatch → write only if changed → `200` with the saved task and an `ETag`. Each step can stop the request with one status, and the write is last.' },
    ],
    hints: ['Cheap checks first; writes last.'],
    explanation: 'Ordering guards from cheapest to most expensive keeps errors precise and avoids pointless database work. Writing only after every check passes means a rejected request never leaves a partial change.',
    skills: ['http-semantics', 'consistency'],
  }),
  codeEx({
    slug: 'delete-handler',
    title: 'DELETE /tasks/:id',
    prompt: `Export \`makeDeleteTask({ repo })\` returning a handler:

- invalid id → \`400\` \`{ error: { code: 'invalid_id', message: 'id must be a positive integer' } }\`
- \`repo.remove(id)\` returns \`false\` → \`404\` \`{ error: { code: 'not_found', message: 'task not found' } }\`
- deleted → \`204\` with no body (call \`res.status(204).end()\`, not \`json\`)

${CONVENTION}

${REPO_NOTE}`,
    starter: S('makeDeleteTask({ repo })'),
    solution: `export function makeDeleteTask({ repo }) {
  return (req, res) => {
    const raw = req.params.id;
    const id = typeof raw === 'string' && /^[1-9]\\d*$/.test(raw) ? Number(raw) : null;
    if (id === null) return res.status(400).json({ error: { code: 'invalid_id', message: 'id must be a positive integer' } });
    if (!repo.remove(id)) return res.status(404).json({ error: { code: 'not_found', message: 'task not found' } });
    res.status(204).end();
  };
}`,
    tests: [
      t('204 with no body', `${has('makeDeleteTask')} ${SEEDED} const res = mkRes(); await mod.makeDeleteTask({ repo })({ method: 'DELETE', params: { id: '1' }, headers: {} }, res); assert.equal(res.statusCode, 204); assert.equal(res.body, undefined); assert.equal(res.ended, true); assert.equal(repo.get(1), null);`),
      t('404 when missing', `${has('makeDeleteTask')} ${SEEDED} const res = mkRes(); await mod.makeDeleteTask({ repo })({ method: 'DELETE', params: { id: '42' }, headers: {} }, res); assert.equal(res.statusCode, 404); assert.equal(res.body.error.code, 'not_found');`),
      t('400 for a bad id', `${has('makeDeleteTask')} ${SEEDED} const res = mkRes(); await mod.makeDeleteTask({ repo })({ method: 'DELETE', params: { id: 'x1' }, headers: {} }, res); assert.equal(res.statusCode, 400); assert.equal(repo.all().length, 3);`),
    ],
    hints: ['`repo.remove` already tells you whether the task existed.', 'Use `end()` for the 204.'],
    explanation: '`remove` returning a boolean lets one call both delete and decide between `204` and `404`. A `204` carries no body, which is why the handler ends the response instead of sending JSON.',
    skills: ['http-semantics'],
  }),
  fnEx({
    slug: 'parse-if-match',
    title: 'Parse If-Match',
    prompt: 'Export `parseIfMatch(header)`. An `If-Match` header holds a quoted version, like `"3"`. Also accept the weak form `W/"3"`. Return the version as a number, or `null` when the header is missing or malformed.',
    fn: 'parseIfMatch',
    starter: S('parseIfMatch(header)'),
    solution: "export function parseIfMatch(header) {\n  if (typeof header !== 'string') return null;\n  const m = /^(?:W\\/)?\"(\\d+)\"$/.exec(header.trim());\n  return m ? Number(m[1]) : null;\n}",
    cases: [
      { args: ['"3"'], expect: 3 },
      { args: ['W/"12"'], expect: 12 },
      { args: [' "7" '], expect: 7 },
      { args: ['3'], expect: null },
      { args: ['"abc"'], expect: null },
      { args: [null], expect: null },
      { args: ['*'], expect: null },
    ],
    hints: ['One regex with an optional `W/` prefix and a captured digit group.', "Anchor the pattern with `^` and `$` and check `typeof header === 'string'` first, so `undefined`, `3` (no quotes) and `\"3\"x` all give `null`."],
    explanation: 'ETag values are quoted, and some proxies add the weak `W/` prefix. Parsing strictly means a malformed header is treated like a missing one, which the handler answers with `428`.',
    skills: ['http-semantics'],
  }),
  parsonsEx({
    slug: 'parsons-delete-handler',
    title: 'DELETE /tasks/:id',
    prompt: 'Arrange the lines into the delete handler.',
    lines: [
      'return (req, res) => {',
      '  const id = parseId(req.params.id);',
      '  if (id === null) return sendError(res, 400, "invalid_id", "bad id");',
      '  const removed = repo.remove(id);',
      '  if (!removed) return sendError(res, 404, "not_found", "task not found");',
      '  res.status(204).end();',
      '};',
    ],
    distractors: ['  res.status(204).json({ deleted: true });'],
    hints: ['A 204 response has no body.'],
    explanation: 'Parse, remove, branch on the boolean, then end with `204`. The distractor sends a JSON body with `204`, which HTTP forbids; clients and proxies may drop it or misbehave.',
    skills: ['http-semantics'],
  }),
  codeEx({
    slug: 'complete-handler',
    title: 'POST /tasks/:id/complete',
    prompt: `Export \`makeCompleteTask({ repo, clock })\` returning a handler for an idempotent "complete" action:

- invalid id → \`400\` (\`invalid_id\`); missing task → \`404\` (\`not_found\`); same bodies as before.
- task already \`done\` → \`200\` with the task, **without** calling \`repo.update\`.
- otherwise \`repo.update(id, { status: 'done', completedAt: now, updatedAt: now, version: task.version + 1 })\` and respond \`200\` with the result.

${CONVENTION}

${REPO_NOTE}`,
    starter: S('makeCompleteTask({ repo, clock })'),
    solution: `export function makeCompleteTask({ repo, clock }) {
  return (req, res) => {
    const raw = req.params.id;
    const id = typeof raw === 'string' && /^[1-9]\\d*$/.test(raw) ? Number(raw) : null;
    if (id === null) return res.status(400).json({ error: { code: 'invalid_id', message: 'id must be a positive integer' } });
    const task = repo.get(id);
    if (!task) return res.status(404).json({ error: { code: 'not_found', message: 'task not found' } });
    if (task.status === 'done') return res.status(200).json(task);
    const now = clock.now();
    res.status(200).json(repo.update(id, { status: 'done', completedAt: now, updatedAt: now, version: task.version + 1 }));
  };
}`,
    tests: [
      t('completes a doing task', `${has('makeCompleteTask')} ${SEEDED} ${CLOCK} const res = mkRes(); await mod.makeCompleteTask({ repo, clock: makeClock(900) })({ method: 'POST', params: { id: '2' }, headers: {} }, res); assert.equal(res.statusCode, 200); assert.equal(res.body.status, 'done'); assert.equal(res.body.completedAt, 900); assert.equal(res.body.version, 5);`),
      t('second call is a no-op', `${has('makeCompleteTask')} ${SEEDED} ${CLOCK} const h = mod.makeCompleteTask({ repo, clock: makeClock(900) }); await h({ method: 'POST', params: { id: '1' }, headers: {} }, mkRes()); const res = mkRes(); await h({ method: 'POST', params: { id: '1' }, headers: {} }, res); assert.equal(res.statusCode, 200); assert.equal(res.body.version, 2); assert.equal(repo.calls.filter((c) => c[0] === 'update').length, 1);`),
      t('errors', `${has('makeCompleteTask')} ${SEEDED} ${CLOCK} const h = mod.makeCompleteTask({ repo, clock: makeClock() }); const a = mkRes(); await h({ params: { id: '9' }, headers: {} }, a); assert.equal(a.statusCode, 404); const b = mkRes(); await h({ params: { id: 'nine' }, headers: {} }, b); assert.equal(b.statusCode, 400);`),
    ],
    hints: ['Check for `done` before writing anything.', "Read `clock.now()` once and use it for both `completedAt` and `updatedAt`, and bump `version` from the task you loaded."],
    explanation: 'Returning the unchanged task when it is already done makes the action idempotent: a retried request (a double click, a flaky network) does not bump the version again or move `completedAt`. Both calls get the same successful answer.',
    skills: ['idempotency', 'http-semantics'],
  }),
  spotEx({
    slug: 'spot-inverted-remove',
    title: 'Deleting returns 404',
    prompt: '`DELETE /tasks/1` for an existing task answers `404`, and `DELETE /tasks/99` (missing) answers `204`. Click the buggy line.',
    code: code`
      function makeDeleteTask({ repo }) {
        return (req, res) => {
          const id = parseId(req.params.id);
          if (id === null) return sendError(res, 400, 'invalid_id', 'bad id');
          if (repo.remove(id)) return sendError(res, 404, 'not_found', 'task not found');
          res.status(204).end();
        };
      }`,
    bugLines: [5],
    hints: ['What does `repo.remove` return when it deleted something?'],
    explanation: '`repo.remove` returns `true` when a task was deleted. Line 5 sends 404 exactly in that case. The condition must be negated: `if (!repo.remove(id))`. Note the existing task was still deleted, which makes this bug extra confusing for clients.',
    skills: ['debugging'],
  }),
  matchEx({
    slug: 'match-task-statuses',
    title: 'Which status code?',
    prompt: 'Match each task API situation with its status code.',
    pairs: [
      ['Task created', '201'],
      ['Task deleted', '204'],
      ['Body fails validation', '400'],
      ['Well-formed id, no such task', '404'],
      ['If-Match version is stale', '409'],
      ['PATCH sent without If-Match', '428'],
    ],
    hints: ['Only one of these is about a missing header.'],
    explanation: 'Each status tells the client what to do next: 201 and 204 are successes, 400 means fix your input, 404 means it is gone, 409 means reload and retry, and 428 means send `If-Match`.',
  }),
  codeEx({
    slug: 'send-repo-result',
    title: 'Map repository results',
    prompt: `The SQLite repo's \`update\` returns \`{ ok: true, task }\` or \`{ ok: false, reason }\`. Export \`sendRepoResult(res, result)\`:

- \`ok\` → \`200\`, header \`ETag\` = \`"<version>"\` (with the quotes), body = the task
- \`reason: 'not_found'\` → \`404\` \`{ error: { code: 'not_found', message: 'task not found' } }\`
- \`reason: 'conflict'\` → \`409\` \`{ error: { code: 'version_conflict', message: 'task was changed by someone else' } }\`
- any other reason → \`500\` \`{ error: { code: 'internal', message: 'internal error' } }\`

${CONVENTION}`,
    starter: S('sendRepoResult(res, result)'),
    solution: `export function sendRepoResult(res, result) {
  if (result.ok) return res.status(200).set('ETag', \`"\${result.task.version}"\`).json(result.task);
  if (result.reason === 'not_found') return res.status(404).json({ error: { code: 'not_found', message: 'task not found' } });
  if (result.reason === 'conflict') return res.status(409).json({ error: { code: 'version_conflict', message: 'task was changed by someone else' } });
  return res.status(500).json({ error: { code: 'internal', message: 'internal error' } });
}`,
    tests: [
      t('ok', `${has('sendRepoResult')} ${RES} const res = mkRes(); mod.sendRepoResult(res, { ok: true, task: { id: 1, version: 7 } }); assert.equal(res.statusCode, 200); assert.equal(res.headers.etag, '"7"'); assert.deepStrictEqual(res.body, { id: 1, version: 7 });`),
      t('not_found and conflict', `${has('sendRepoResult')} ${RES} const a = mkRes(); mod.sendRepoResult(a, { ok: false, reason: 'not_found' }); assert.equal(a.statusCode, 404); assert.equal(a.body.error.code, 'not_found'); const b = mkRes(); mod.sendRepoResult(b, { ok: false, reason: 'conflict' }); assert.equal(b.statusCode, 409); assert.deepStrictEqual(b.body, { error: { code: 'version_conflict', message: 'task was changed by someone else' } });`),
      t('unknown reason is a 500 without details', `${has('sendRepoResult')} ${RES} const res = mkRes(); mod.sendRepoResult(res, { ok: false, reason: 'disk on fire' }); assert.equal(res.statusCode, 500); assert.deepStrictEqual(res.body, { error: { code: 'internal', message: 'internal error' } });`),
    ],
    hints: ['Three explicit branches plus a fallback.', "Put the quotes into the ETag value, as in `` `\"${result.task.version}\"` ``, and let any unexpected reason fall through to the 500 response."],
    explanation: 'Translating repository reasons in one place keeps every handler consistent. The fallback hides unexpected internal reasons behind a generic `500`, so internal details never leak to clients.',
    skills: ['error-contracts'],
  }),
  codeEx({
    slug: 'patch-handler',
    title: 'Challenge: PATCH /tasks/:id',
    difficulty: 3,
    prompt: `Export \`makePatchTask({ repo, clock, validatePatch })\`. Run these checks in order; each sends \`{ error: { code, message } }\` with the given status and stops:

1. bad id → \`400\` \`invalid_id\`
2. \`If-Match\` header (\`req.headers['if-match']\`, value like \`"3"\`) missing or malformed → \`428\` \`precondition_required\`
3. \`validatePatch(req.body)\` fails → \`400\` \`validation_failed\` (add \`fields: errors\`)
4. task missing → \`404\` \`not_found\`
5. \`task.version\` ≠ If-Match version → \`409\` \`version_conflict\`, and also put \`currentVersion: task.version\` inside \`error\`
6. \`value.status\` present, different, and not an allowed move (\`todo → doing|done\`, \`doing → todo|done\`, \`done → todo\`) → \`409\` \`invalid_transition\`

Then compute the changed fields (values that differ from the task; compare arrays element by element). If none changed, respond \`200\` with the task and **do not** call \`repo.update\`. Otherwise call \`repo.update(id, changes)\` where \`changes\` has the changed fields plus \`version: task.version + 1\`, \`updatedAt: now\`, and \`completedAt\` (now when becoming done, \`null\` when leaving done) only if status changed. Respond \`200\` with the updated task. Every \`200\` sets header \`ETag: "<version>"\`. Messages are up to you.

${CONVENTION}

${REPO_NOTE}`,
    starter: S('makePatchTask({ repo, clock, validatePatch })'),
    solution: `const TRANSITIONS = { todo: ['doing', 'done'], doing: ['todo', 'done'], done: ['todo'] };
const same = (a, b) => Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => x === b[i]) : a === b;
const fail = (res, status, code, message, extra = {}) => res.status(status).json({ error: { code, message, ...extra } });
export function makePatchTask({ repo, clock, validatePatch }) {
  return (req, res) => {
    const raw = req.params.id;
    const id = typeof raw === 'string' && /^[1-9]\\d*$/.test(raw) ? Number(raw) : null;
    if (id === null) return fail(res, 400, 'invalid_id', 'id must be a positive integer');
    const m = /^(?:W\\/)?"(\\d+)"$/.exec(String(req.headers['if-match'] ?? '').trim());
    if (!m) return fail(res, 428, 'precondition_required', 'send If-Match with the task version');
    const expected = Number(m[1]);
    const check = validatePatch(req.body);
    if (!check.ok) return fail(res, 400, 'validation_failed', 'invalid patch', { fields: check.errors });
    const task = repo.get(id);
    if (!task) return fail(res, 404, 'not_found', 'task not found');
    if (task.version !== expected) return fail(res, 409, 'version_conflict', 'task was changed by someone else', { currentVersion: task.version });
    const patch = check.value;
    if ('status' in patch && patch.status !== task.status && !TRANSITIONS[task.status].includes(patch.status)) {
      return fail(res, 409, 'invalid_transition', \`cannot move from \${task.status} to \${patch.status}\`);
    }
    const changes = {};
    for (const [k, v] of Object.entries(patch)) if (!same(task[k], v)) changes[k] = v;
    if (Object.keys(changes).length === 0) return res.status(200).set('ETag', \`"\${task.version}"\`).json(task);
    const now = clock.now();
    if ('status' in changes) changes.completedAt = changes.status === 'done' ? now : null;
    changes.version = task.version + 1;
    changes.updatedAt = now;
    const saved = repo.update(id, changes);
    res.status(200).set('ETag', \`"\${saved.version}"\`).json(saved);
  };
}`,
    tests: [
      t('applies a patch', `${has('makePatchTask')} ${SEEDED} ${CLOCK} ${VALIDATE_PATCH} const res = mkRes(); await mod.makePatchTask({ repo, clock: makeClock(500), validatePatch })({ method: 'PATCH', params: { id: '1' }, headers: { 'if-match': '"1"' }, body: { title: 'New', priority: 'high' } }, res); assert.equal(res.statusCode, 200); assert.equal(res.headers.etag, '"2"'); assert.equal(res.body.title, 'New'); assert.equal(res.body.priority, 'high'); assert.equal(res.body.version, 2); assert.equal(res.body.updatedAt, 500); assert.deepStrictEqual(repo.calls.at(-1), ['update', 1, { title: 'New', priority: 'high', version: 2, updatedAt: 500 }]);`),
      t('status change sets completedAt', `${has('makePatchTask')} ${SEEDED} ${CLOCK} ${VALIDATE_PATCH} const res = mkRes(); await mod.makePatchTask({ repo, clock: makeClock(600), validatePatch })({ params: { id: '2' }, headers: { 'if-match': '"4"' }, body: { status: 'done' } }, res); assert.equal(res.body.status, 'done'); assert.equal(res.body.completedAt, 600); assert.equal(res.headers.etag, '"5"');`),
      t('no-op patch does not write', `${has('makePatchTask')} ${SEEDED} ${CLOCK} ${VALIDATE_PATCH} const res = mkRes(); await mod.makePatchTask({ repo, clock: makeClock(1), validatePatch })({ params: { id: '1' }, headers: { 'if-match': '"1"' }, body: { title: 'Write report', status: 'todo', tags: [] } }, res); assert.equal(res.statusCode, 200); assert.equal(res.body.version, 1); assert.equal(res.headers.etag, '"1"'); assert.equal(repo.calls.some((c) => c[0] === 'update'), false);`),
      t('400, 428 and 404', `${has('makePatchTask')} ${SEEDED} ${CLOCK} ${VALIDATE_PATCH} const h = mod.makePatchTask({ repo, clock: makeClock(1), validatePatch }); const a = mkRes(); await h({ params: { id: 'x' }, headers: { 'if-match': '"1"' }, body: { title: 'A' } }, a); assert.equal(a.statusCode, 400); assert.equal(a.body.error.code, 'invalid_id'); const b = mkRes(); await h({ params: { id: '1' }, headers: {}, body: { title: 'A' } }, b); assert.equal(b.statusCode, 428); assert.equal(b.body.error.code, 'precondition_required'); const c = mkRes(); await h({ params: { id: '1' }, headers: { 'if-match': '"1"' }, body: {} }, c); assert.equal(c.statusCode, 400); assert.equal(c.body.error.code, 'validation_failed'); assert.deepStrictEqual(c.body.error.fields, { body: 'nothing to update' }); const d = mkRes(); await h({ params: { id: '50' }, headers: { 'if-match': '"1"' }, body: { title: 'A' } }, d); assert.equal(d.statusCode, 404);`),
      t('409 version_conflict with currentVersion', `${has('makePatchTask')} ${SEEDED} ${CLOCK} ${VALIDATE_PATCH} const res = mkRes(); await mod.makePatchTask({ repo, clock: makeClock(1), validatePatch })({ params: { id: '2' }, headers: { 'if-match': '"3"' }, body: { title: 'Mine' } }, res); assert.equal(res.statusCode, 409); assert.equal(res.body.error.code, 'version_conflict'); assert.equal(res.body.error.currentVersion, 4); assert.equal(repo.get(2).title, 'Second');`),
      t('409 invalid_transition', `${has('makePatchTask')} ${RES} ${REPO} ${TASK} ${CLOCK} ${VALIDATE_PATCH} const repo = mkRepo([task({ id: 1, status: 'done', completedAt: 5 })]); const res = mkRes(); await mod.makePatchTask({ repo, clock: makeClock(1), validatePatch })({ params: { id: '1' }, headers: { 'if-match': '"1"' }, body: { status: 'doing' } }, res); assert.equal(res.statusCode, 409); assert.equal(res.body.error.code, 'invalid_transition'); assert.equal(repo.calls.some((c) => c[0] === 'update'), false);`),
    ],
    hints: ['Write a tiny `fail(res, status, code, message, extra)` helper first.', 'Follow the numbered order exactly; the tests check which error wins.', 'Build `changes` from the patch entries that differ, then add the bookkeeping fields.'],
    explanation: 'This handler assembles the module: strict parsing, a required precondition header, injected validation, the status rules, change detection, and optimistic concurrency. Because every check runs before the single `repo.update` call, a rejected request never leaves a trace, and a no-op patch never causes a version bump that would make other clients see false conflicts.',
    skills: ['http-semantics', 'consistency'],
  }),
  codeEx({
    slug: 'bulk-complete-handler',
    title: 'POST /tasks/bulk-complete',
    prompt: `Export \`makeBulkComplete({ repo, clock })\` for a "complete these tasks" action. \`req.body\` is \`{ ids: [numbers] }\`.

- If \`ids\` is not a non-empty array of positive integers (at most 50), respond \`400\` \`{ error: { code: 'validation_failed', message: 'ids must be 1-50 positive integers' } }\`.
- For each id, in order: missing → add to \`notFound\`; already \`done\` → add to \`skipped\`; otherwise \`repo.update(id, { status: 'done', completedAt: now, updatedAt: now, version: task.version + 1 })\` and add to \`completed\`.
- Respond \`200\` with \`{ completed, skipped, notFound }\`. Duplicate ids are processed once (the first time).

${CONVENTION}

${REPO_NOTE}`,
    starter: S('makeBulkComplete({ repo, clock })'),
    solution: `export function makeBulkComplete({ repo, clock }) {
  return (req, res) => {
    const ids = req.body?.ids;
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > 50 || !ids.every((x) => Number.isSafeInteger(x) && x > 0)) {
      return res.status(400).json({ error: { code: 'validation_failed', message: 'ids must be 1-50 positive integers' } });
    }
    const out = { completed: [], skipped: [], notFound: [] };
    const now = clock.now();
    for (const id of new Set(ids)) {
      const task = repo.get(id);
      if (!task) out.notFound.push(id);
      else if (task.status === 'done') out.skipped.push(id);
      else {
        repo.update(id, { status: 'done', completedAt: now, updatedAt: now, version: task.version + 1 });
        out.completed.push(id);
      }
    }
    res.status(200).json(out);
  };
}`,
    tests: [
      t('sorts ids into buckets', `${has('makeBulkComplete')} ${RES} ${REPO} ${TASK} ${CLOCK} const repo = mkRepo([task({ id: 1 }), task({ id: 2, status: 'done' }), task({ id: 3, status: 'doing', version: 2 })]); const res = mkRes(); await mod.makeBulkComplete({ repo, clock: makeClock(70) })({ method: 'POST', body: { ids: [3, 9, 2, 1, 3] }, headers: {} }, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { completed: [3, 1], skipped: [2], notFound: [9] }); assert.equal(repo.get(3).version, 3); assert.equal(repo.get(1).completedAt, 70);`),
      t('validation', `${has('makeBulkComplete')} ${RES} ${REPO} ${CLOCK} const repo = mkRepo(); for (const body of [{}, { ids: [] }, { ids: ['1'] }, { ids: [0] }, { ids: Array.from({ length: 51 }, (_, i) => i + 1) }]) { const res = mkRes(); await mod.makeBulkComplete({ repo, clock: makeClock() })({ body, headers: {} }, res); assert.equal(res.statusCode, 400, JSON.stringify(body)); }`),
      t('updates use the clock and the next version; bad ids give the exact error', `${has('makeBulkComplete')} ${RES} ${REPO} ${TASK} ${CLOCK} const repo = mkRepo([task({ id: 4, status: 'doing', version: 7 }), task({ id: 5, status: 'done', version: 2, completedAt: 9 })]); const res = mkRes(); await mod.makeBulkComplete({ repo, clock: makeClock(500) })({ method: 'POST', body: { ids: [5, 4] }, headers: {} }, res); assert.deepStrictEqual(res.body, { completed: [4], skipped: [5], notFound: [] }); const t4 = repo.get(4); assert.deepStrictEqual([t4.status, t4.completedAt, t4.updatedAt, t4.version], ['done', 500, 500, 8]); assert.deepStrictEqual([repo.get(5).version, repo.get(5).completedAt], [2, 9]); assert.equal(repo.calls.filter((c) => c[0] === 'update').length, 1); const bad = mkRes(); await mod.makeBulkComplete({ repo, clock: makeClock() })({ body: { ids: [1.5] }, headers: {} }, bad); assert.equal(bad.statusCode, 400); assert.deepStrictEqual(bad.body, { error: { code: 'validation_failed', message: 'ids must be 1-50 positive integers' } });`),
    ],
    hints: ['Validate the whole array first.', '`new Set(ids)` keeps first-seen order while dropping repeats.'],
    explanation: 'A bulk action reuses the single-task rules (skip what is already done, bump the version when writing) and reports per-item outcomes instead of failing the whole request. Like the single complete action, repeating the request is harmless: everything lands in `skipped` the second time.',
    skills: ['idempotency', 'http-semantics'],
    reviewOf: ref(M, 'update-delete', 'patch-handler'),
  }),
]);

// ---------- Lesson 3: routing and errors ----------

const routingErrors = lesson('routing-errors', 'Routing & Error Mapping', `
## From a request to the right handler

You now have five handlers. The app needs a **router**: given \`GET /tasks/7\`, find the handler for \`GET /tasks/:id\` and set \`req.params = { id: '7' }\`. Express does this for you; building a small one shows exactly what it does, including two status codes people often mix up:

- **404 Not Found**: no route pattern matches the path at all.
- **405 Method Not Allowed**: the path matches a route, but not with this method (\`PUT /tasks/7\` when only GET, PATCH, DELETE exist). The response must include an \`Allow\` header listing the methods that do work.

### Worked example: matching a pattern

\`\`\`js
function matchPath(pattern, path) {
  const p = pattern.split('/');
  const a = path.split('/');
  if (p.length !== a.length) return null;
  const params = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(':')) params[p[i].slice(1)] = decodeURIComponent(a[i]);
    else if (p[i] !== a[i]) return null;
  }
  return params;
}
\`\`\`

Line by line: split both into segments; different lengths can never match. A segment starting with \`:\` captures the actual segment under that name (decoded, so \`%20\` becomes a space). Any literal segment must match exactly. The result is a params object, or \`null\` for "no match". Note \`{}\` (a match with no params) is truthy, which is why the function uses \`null\` for failure.

## One place for errors

Handlers and repositories can throw: a bug, a constraint violation, a lost database connection. A wrapper around every handler catches what escapes and turns it into a response. Errors the code throws on purpose carry a \`status\` and a \`code\`; anything else becomes a generic \`500\` with **no internal details**, because stack traces and SQL messages help attackers and confuse users.

### Common mistakes

- Registering \`/tasks/:id\` before \`/tasks/stats\`, so "stats" is captured as an id.
- Answering 404 when the path exists but the method does not.
- Sending \`err.message\` to the client for unexpected errors.
- Forgetting \`await\` in the wrapper, so rejected promises from async handlers escape it.
`, [
  quiz({
    slug: 'quiz-404-vs-405',
    prompt: 'The API has `GET`, `PATCH` and `DELETE` for `/tasks/:id`. A client sends `PUT /tasks/7`. What should it get?',
    options: [
      '405 Method Not Allowed with header Allow: DELETE, GET, PATCH',
      '404 Not Found',
      '400 Bad Request, with an error body that names the unsupported method',
      '501 Not Implemented with no headers',
    ],
    answer: 0,
    hints: ['The path exists. Only the method is wrong.'],
    explanation: '`405` tells the client the resource exists but this method is not supported, and `Allow` lists what is. A `404` would wrongly suggest the task does not exist.',
  }),
  outputEx({
    slug: 'output-split-path',
    code: code`
      const parts = (s) => s.split('/');
      console.log(JSON.stringify(parts('/tasks/7')));
      console.log(parts('/tasks/7').length === parts('/tasks/:id').length);
      console.log(parts('/tasks/7/').length);
    `,
    hints: ['A leading slash produces an empty first segment.'],
    explanation: 'Splitting `/tasks/7` gives `["", "tasks", "7"]`; the leading slash makes an empty first segment. The pattern has the same length, so segment-by-segment matching works. A trailing slash adds one more empty segment, so `/tasks/7/` has 4 parts and would not match.',
  }),
  stepsEx({
    slug: 'worked-route-table',
    title: 'Dispatching through a route table',
    prompt: 'Goal: given a list of routes `{ method, path, handler }`, pick the right handler for a request or answer 404/405.',
    steps: [
      { text: 'Recap: the handlers from the last two lessons expect `req.params.id`. The router must fill it. Loop over the routes and call `matchPath(route.path, req.path)` for each.',
        question: 'A route\'s path matches but its method differs. Should the loop stop there?',
        options: ['Yes, answer 405 right away', 'No, keep looking; another route may have the same path with the right method'], answer: 1 },
      { text: 'Several routes share a path (`GET /tasks/:id`, `PATCH /tasks/:id`...), so keep going. Remember every method whose path matched in a list, `allowed`.',
        question: 'The loop ends with no full match and `allowed = ["GET", "PATCH"]`. What is the response?',
        options: ['404', '405 with Allow: GET, PATCH'], answer: 1 },
      { text: 'A non-empty `allowed` list means the path exists, so it is a `405` with an `Allow` header. An empty list means no path matched: `404`.',
        question: 'On a full match, what must happen before calling the handler?',
        options: ['Set `req.params` to the matched params', 'Parse the body as JSON'], answer: 0 },
      { text: 'Final shape:\n\n```js\nconst allowed = [];\nfor (const r of routes) {\n  const params = matchPath(r.path, req.path);\n  if (!params) continue;\n  if (r.method !== req.method) { allowed.push(r.method); continue; }\n  req.params = params;\n  return r.handler(req, res);\n}\nif (allowed.length) return res.status(405).set(\'Allow\', allowed.sort().join(\', \'))...;\nres.status(404)...;\n```' },
    ],
    hints: ['Track which methods matched the path even when the method was wrong.'],
    explanation: 'Collecting `allowed` methods during the scan gives you both the 404/405 decision and the `Allow` header for free. Setting `req.params` just before the call is the router\'s whole contract with the handlers.',
    skills: ['http-semantics'],
  }),
  fnEx({
    slug: 'match-path',
    title: 'Match a route pattern',
    prompt: 'Export `matchPath(pattern, path)`. Segments starting with `:` capture the matching path segment (decoded with `decodeURIComponent`). Other segments must match exactly. Return the params object (`{}` when there are none) or `null` when the path does not match. An empty segment can never fill a `:param`.',
    fn: 'matchPath',
    starter: S('matchPath(pattern, path)'),
    solution: "export function matchPath(pattern, path) {\n  const p = pattern.split('/');\n  const a = path.split('/');\n  if (p.length !== a.length) return null;\n  const params = {};\n  for (let i = 0; i < p.length; i++) {\n    if (p[i].startsWith(':')) {\n      if (a[i] === '') return null;\n      params[p[i].slice(1)] = decodeURIComponent(a[i]);\n    } else if (p[i] !== a[i]) return null;\n  }\n  return params;\n}",
    cases: [
      { args: ['/tasks/:id', '/tasks/7'], expect: { id: '7' } },
      { args: ['/tasks', '/tasks'], expect: {} },
      { args: ['/tasks/:id', '/tasks'], expect: null },
      { args: ['/tasks/:id', '/tasks/'], expect: null },
      { args: ['/tasks/:id/complete', '/tasks/3/complete'], expect: { id: '3' } },
      { args: ['/tasks/:id/complete', '/tasks/3/reopen'], expect: null },
      { args: ['/tags/:name', '/tags/to%20do'], expect: { name: 'to do' } },
      { args: ['/users/:userId/tasks/:id', '/users/2/tasks/9'], expect: { userId: '2', id: '9' } },
    ],
    hints: ['Split both strings on `/` and compare segment counts first.', 'Return `null`, not `{}`, for a mismatch.'],
    explanation: 'Segment-by-segment matching is all a basic router needs. Rejecting empty segments stops `/tasks/` from matching with `id: ""`, and decoding lets params contain spaces and other escaped characters.',
  }),
  fnEx({
    slug: 'to-http-error',
    title: 'Map errors to responses',
    prompt: `Export \`toHttpError(err)\` returning \`{ status, body }\` where \`body\` is \`{ error: { code, message } }\`.

- If \`err\` has a string \`code\` in this table, use its status and keep \`err.code\` and \`err.message\`: \`validation_failed\` 400, \`invalid_id\` 400, \`unauthorized\` 401, \`forbidden\` 403, \`not_found\` 404, \`version_conflict\` 409, \`invalid_transition\` 409.
- Anything else (unknown code, plain \`Error\`, a string...) → status 500 with \`{ error: { code: 'internal', message: 'internal error' } }\`. Never copy the original message.`,
    fn: 'toHttpError',
    starter: S('toHttpError(err)'),
    solution: "const STATUS = { validation_failed: 400, invalid_id: 400, unauthorized: 401, forbidden: 403, not_found: 404, version_conflict: 409, invalid_transition: 409 };\nexport function toHttpError(err) {\n  const code = err && typeof err === 'object' ? err.code : undefined;\n  if (typeof code === 'string' && Object.hasOwn(STATUS, code)) {\n    return { status: STATUS[code], body: { error: { code, message: err.message } } };\n  }\n  return { status: 500, body: { error: { code: 'internal', message: 'internal error' } } };\n}",
    cases: [
      { args: [{ code: 'not_found', message: 'task not found' }], expect: { status: 404, body: { error: { code: 'not_found', message: 'task not found' } } } },
      { args: [{ code: 'invalid_transition', message: 'cannot move' }], expect: { status: 409, body: { error: { code: 'invalid_transition', message: 'cannot move' } } } },
      { args: [{ code: 'forbidden', message: 'no' }], expect: { status: 403, body: { error: { code: 'forbidden', message: 'no' } } } },
      { args: [{ code: 'SQLITE_CONSTRAINT', message: 'UNIQUE constraint failed: users.email' }], expect: { status: 500, body: { error: { code: 'internal', message: 'internal error' } } } },
      { args: [{ message: 'Cannot read properties of undefined' }], expect: { status: 500, body: { error: { code: 'internal', message: 'internal error' } } } },
      { args: ['boom'], expect: { status: 500, body: { error: { code: 'internal', message: 'internal error' } } } },
      { args: [{ code: 'constructor', message: 'x' }], expect: { status: 500, body: { error: { code: 'internal', message: 'internal error' } } } },
    ],
    hints: ['A lookup table from code to status.', 'Guard against non-objects and inherited keys like `constructor`.'],
    explanation: 'Known, deliberate errors keep their code and message because they were written for clients. Everything else is a bug or an infrastructure failure, and its message (here, a SQL constraint name) must not reach the client. `Object.hasOwn` avoids treating inherited keys as known codes.',
    skills: ['error-contracts', 'error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-router-loop',
    title: 'The router loop',
    prompt: 'Arrange the lines of the dispatch loop. It must collect methods for a 405 and set params on a match.',
    lines: [
      'const allowed = [];',
      'for (const route of routes) {',
      '  const params = matchPath(route.path, req.path);',
      '  if (params === null) continue;',
      '  if (route.method !== req.method) {',
      '    allowed.push(route.method);',
      '    continue;',
      '  }',
      '  req.params = params;',
      '  return route.handler(req, res);',
      '}',
    ],
    distractors: ['  if (!params.id) continue;'],
    hints: ['A path mismatch skips the route; a method mismatch records it first.'],
    explanation: 'The `null` check skips routes whose path does not match. A method mismatch records the method for the `Allow` header, then continues. The distractor would skip every route without an `:id`, such as `GET /tasks`.',
    skills: ['http-semantics'],
  }),
  codeEx({
    slug: 'make-router',
    title: 'A small router',
    prompt: `Export \`makeRouter(routes)\` where \`routes\` is an array of \`{ method, path, handler }\` (paths may contain \`:param\` segments). Return \`{ handle(req, res) }\`:

- On the first route whose path and method match \`req.path\` and \`req.method\`, set \`req.params\` to the captured params and return \`handler(req, res)\`.
- If no route matches, respond \`404\` \`{ error: { code: 'not_found', message: 'route not found' } }\`.

(405 handling comes in the challenge.)

${CONVENTION}`,
    starter: S('makeRouter(routes)'),
    solution: `function matchPath(pattern, path) {
  const p = pattern.split('/');
  const a = path.split('/');
  if (p.length !== a.length) return null;
  const params = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(':')) {
      if (a[i] === '') return null;
      params[p[i].slice(1)] = decodeURIComponent(a[i]);
    } else if (p[i] !== a[i]) return null;
  }
  return params;
}
export function makeRouter(routes) {
  return {
    handle(req, res) {
      for (const r of routes) {
        if (r.method !== req.method) continue;
        const params = matchPath(r.path, req.path);
        if (params === null) continue;
        req.params = params;
        return r.handler(req, res);
      }
      res.status(404).json({ error: { code: 'not_found', message: 'route not found' } });
    },
  };
}`,
    tests: [
      t('dispatches with params', `${has('makeRouter')} ${RES} const seen = []; const router = mod.makeRouter([{ method: 'GET', path: '/tasks', handler: (req, res) => { seen.push('list'); res.json([]); } }, { method: 'GET', path: '/tasks/:id', handler: (req, res) => { seen.push('get ' + req.params.id); res.json({}); } }, { method: 'DELETE', path: '/tasks/:id', handler: (req, res) => { seen.push('del ' + req.params.id); res.status(204).end(); } }]); await router.handle({ method: 'GET', path: '/tasks/12', headers: {} }, mkRes()); await router.handle({ method: 'DELETE', path: '/tasks/3', headers: {} }, mkRes()); await router.handle({ method: 'GET', path: '/tasks', headers: {} }, mkRes()); assert.deepStrictEqual(seen, ['get 12', 'del 3', 'list']);`),
      t('first match wins', `${has('makeRouter')} ${RES} const router = mod.makeRouter([{ method: 'GET', path: '/tasks/stats', handler: (req, res) => res.json('stats') }, { method: 'GET', path: '/tasks/:id', handler: (req, res) => res.json('task') }]); const res = mkRes(); await router.handle({ method: 'GET', path: '/tasks/stats', headers: {} }, res); assert.equal(res.body, 'stats');`),
      t('404 when nothing matches', `${has('makeRouter')} ${RES} const router = mod.makeRouter([{ method: 'GET', path: '/tasks', handler: (req, res) => res.json([]) }]); const res = mkRes(); await router.handle({ method: 'GET', path: '/nope', headers: {} }, res); assert.equal(res.statusCode, 404); assert.deepStrictEqual(res.body, { error: { code: 'not_found', message: 'route not found' } });`),
      t('returns the handler result (for async handlers)', `${has('makeRouter')} ${RES} const router = mod.makeRouter([{ method: 'GET', path: '/x', handler: async (req, res) => { await null; res.json('late'); } }]); const res = mkRes(); await router.handle({ method: 'GET', path: '/x', headers: {} }, res); assert.equal(res.body, 'late');`),
    ],
    hints: ['Reuse your `matchPath` from the previous exercise inside the module.', 'Return the handler\'s result so callers can await async handlers.'],
    explanation: 'A router is a loop over a table plus a path matcher. Returning the handler result matters: when the handler is async, the caller (and the error wrapper you write next) can `await` it. Route order is significant, which is why `/tasks/stats` must come before `/tasks/:id`.',
    skills: ['http-semantics'],
  }),
  spotEx({
    slug: 'spot-route-order',
    title: 'Stats returns 400',
    prompt: '`GET /tasks/stats` answers `400 invalid_id` instead of the stats. The router uses first match wins. Click the line(s) that must change.',
    code: code`
      const routes = [
        { method: 'GET', path: '/tasks', handler: listTasks },
        { method: 'GET', path: '/tasks/:id', handler: getTask },
        { method: 'GET', path: '/tasks/stats', handler: taskStats },
        { method: 'POST', path: '/tasks', handler: createTask },
      ];`,
    bugLines: [3, 4],
    hints: ['Which pattern does `/tasks/stats` match first?'],
    explanation: '`/tasks/:id` on line 3 also matches `/tasks/stats`, capturing `id: "stats"`, and `getTask` rejects that id with 400. The specific route on line 4 is never reached. Swap lines 3 and 4 so the literal path is checked before the parameterized one.',
    skills: ['debugging', 'http-semantics'],
  }),
  codeEx({
    slug: 'safe-handler',
    title: 'Catch what escapes',
    prompt: `Export \`safeHandler(handler, log)\`. Return an **async** handler that awaits \`handler(req, res)\`. If it throws or rejects:

- call \`log(err)\` once,
- if \`err.status\` is a number from 400 to 499 and \`err.code\` is a string, respond with that status and \`{ error: { code: err.code, message: err.message } }\`,
- otherwise respond \`500\` \`{ error: { code: 'internal', message: 'internal error' } }\`.

${CONVENTION}`,
    starter: S('safeHandler(handler, log)'),
    solution: `export function safeHandler(handler, log) {
  return async (req, res) => {
    try {
      await handler(req, res);
    } catch (err) {
      log(err);
      if (err && typeof err.status === 'number' && err.status >= 400 && err.status <= 499 && typeof err.code === 'string') {
        res.status(err.status).json({ error: { code: err.code, message: err.message } });
      } else {
        res.status(500).json({ error: { code: 'internal', message: 'internal error' } });
      }
    }
  };
}`,
    tests: [
      t('passes through normal responses', `${has('safeHandler')} ${RES} const logs = []; const h = mod.safeHandler((req, res) => res.status(201).json({ ok: 1 }), (e) => logs.push(e)); const res = mkRes(); await h({}, res); assert.equal(res.statusCode, 201); assert.equal(logs.length, 0);`),
      t('sync throw becomes 500 without details', `${has('safeHandler')} ${RES} const logs = []; const h = mod.safeHandler(() => { throw new Error('SQLITE_BUSY: database is locked'); }, (e) => logs.push(e)); const res = mkRes(); await h({}, res); assert.equal(res.statusCode, 500); assert.deepStrictEqual(res.body, { error: { code: 'internal', message: 'internal error' } }); assert.equal(logs.length, 1); assert.match(logs[0].message, /SQLITE_BUSY/);`),
      t('async rejection is caught too', `${has('safeHandler')} ${RES} const h = mod.safeHandler(async () => { await null; throw new Error('late'); }, () => {}); const res = mkRes(); await h({}, res); assert.equal(res.statusCode, 500);`),
      t('deliberate client errors keep status and code', `${has('safeHandler')} ${RES} const h = mod.safeHandler(() => { throw Object.assign(new Error('task not found'), { status: 404, code: 'not_found' }); }, () => {}); const res = mkRes(); await h({}, res); assert.equal(res.statusCode, 404); assert.deepStrictEqual(res.body, { error: { code: 'not_found', message: 'task not found' } }); const h2 = mod.safeHandler(() => { throw Object.assign(new Error('upstream'), { status: 502, code: 'bad_gateway' }); }, () => {}); const r2 = mkRes(); await h2({}, r2); assert.equal(r2.statusCode, 500);`),
    ],
    hints: ['`await` inside `try` catches both sync throws and rejected promises.', 'Only trust 4xx errors that carry a code; everything else is a 500.'],
    explanation: 'Awaiting inside `try` turns both thrown errors and rejected promises into one catch path. The server log gets the full error for debugging, while the client gets either a deliberate 4xx or a generic 500 that reveals nothing about SQLite or the code.',
    skills: ['error-handling', 'error-contracts'],
  }),
  codeEx({
    slug: 'service-not-found',
    title: 'A service that speaks domain errors',
    prompt: `Split "complete a task" into a service and a handler. Export three things:

- \`class NotFoundError extends Error\`, with \`name\` \`'NotFoundError'\` and \`code\` \`'not_found'\`.
- \`makeTaskService({ tasks, clock })\` returning \`{ complete(ownerId, id) }\`. \`tasks\` is a repository with \`findForOwner(id, ownerId)\` (a task or \`null\`) and \`save(task)\` (returns the saved task). When \`findForOwner\` returns \`null\`, throw \`new NotFoundError('task not found')\` and save nothing. A task whose \`status\` is already \`'done'\` is returned as is, without saving. Otherwise return \`tasks.save({ ...task, status: 'done', completedAt: clock.now() })\`. The service knows nothing about HTTP.
- \`makeCompleteHandler({ service })\` returning \`(req, res)\` for \`POST /tasks/:id/complete\`: call \`service.complete(req.user.id, Number(req.params.id))\` and answer \`200\` with the task. If the service throws a \`NotFoundError\` (check with \`instanceof\`), answer \`404\` \`{ error: { code: 'not_found', message: err.message } }\`. Any other error is rethrown unchanged, so the app's error wrapper turns it into a 500.

${CONVENTION}`,
    starter: "export class NotFoundError extends Error {\n  // your code here\n}\n\nexport function makeTaskService({ tasks, clock }) {\n  // your code here\n}\n\nexport function makeCompleteHandler({ service }) {\n  // your code here\n}\n",
    solution: `export class NotFoundError extends Error {
  constructor(message) {
    super(message);
    this.name = 'NotFoundError';
    this.code = 'not_found';
  }
}

export function makeTaskService({ tasks, clock }) {
  return {
    complete(ownerId, id) {
      const task = tasks.findForOwner(id, ownerId);
      if (!task) throw new NotFoundError('task not found');
      if (task.status === 'done') return task;
      return tasks.save({ ...task, status: 'done', completedAt: clock.now() });
    },
  };
}

export function makeCompleteHandler({ service }) {
  return (req, res) => {
    try {
      const task = service.complete(req.user.id, Number(req.params.id));
      return res.status(200).json(task);
    } catch (err) {
      if (err instanceof NotFoundError) return res.status(404).json({ error: { code: 'not_found', message: err.message } });
      throw err;
    }
  };
}`,
    tests: [
      t('the service throws NotFoundError for a missing or foreign task and saves nothing', `assert.equal(typeof mod.makeTaskService, 'function', 'export a function named makeTaskService'); assert.equal(typeof mod.NotFoundError, 'function', 'export a class named NotFoundError'); const saved = []; const tasks = { findForOwner: (id, ownerId) => (id === 1 && ownerId === 1 ? { id: 1, ownerId: 1, status: 'todo', completedAt: null } : null), save: (x) => { saved.push(x); return x; } }; const service = mod.makeTaskService({ tasks, clock: { now: () => 500 } }); for (const [owner, id] of [[1, 9], [2, 1]]) { let caught; try { service.complete(owner, id); } catch (e) { caught = e; } assert.ok(caught instanceof mod.NotFoundError, 'throw a NotFoundError (not return null or a status code) when the repository finds nothing'); assert.ok(caught instanceof Error); assert.equal(caught.code, 'not_found'); assert.equal(caught.message, 'task not found'); } assert.deepStrictEqual(saved, []);`),
      t('the service completes once, using the injected clock', `assert.equal(typeof mod.makeTaskService, 'function', 'export a function named makeTaskService'); const saved = []; const rows = { 1: { id: 1, ownerId: 1, status: 'doing', completedAt: null }, 2: { id: 2, ownerId: 1, status: 'done', completedAt: 40 } }; const tasks = { findForOwner: (id) => rows[id] ?? null, save: (x) => { saved.push(x); return { ...x, version: 2 }; } }; const service = mod.makeTaskService({ tasks, clock: { now: () => 500 } }); assert.deepStrictEqual(service.complete(1, 1), { id: 1, ownerId: 1, status: 'done', completedAt: 500, version: 2 }, 'return what tasks.save returned'); assert.deepStrictEqual(service.complete(1, 2), { id: 2, ownerId: 1, status: 'done', completedAt: 40 }); assert.equal(saved.length, 1, 'an already-done task is returned without saving');`),
      t('edge: only a NotFoundError becomes 404; other errors are rethrown', `assert.equal(typeof mod.makeCompleteHandler, 'function', 'export a function named makeCompleteHandler'); ${RES} const req = (id) => ({ method: 'POST', params: { id }, user: { id: 1 }, headers: {} }); const ok = mkRes(); await mod.makeCompleteHandler({ service: { complete: (o, i) => ({ id: i, ownerId: o, status: 'done' }) } })(req('4'), ok); assert.equal(ok.statusCode, 200); assert.deepStrictEqual(ok.body, { id: 4, ownerId: 1, status: 'done' }); const nf = mkRes(); await mod.makeCompleteHandler({ service: { complete: () => { throw new mod.NotFoundError('task not found'); } } })(req('4'), nf); assert.equal(nf.statusCode, 404); assert.deepStrictEqual(nf.body, { error: { code: 'not_found', message: 'task not found' } }); const other = mkRes(); let thrown; try { await mod.makeCompleteHandler({ service: { complete: () => { throw new Error('task not found in cache'); } } })(req('4'), other); } catch (e) { thrown = e; } assert.ok(thrown && thrown.message === 'task not found in cache', 'an Error that is not a NotFoundError must be rethrown, not turned into 404 by its message'); assert.equal(other.ended, false, 'do not respond for an unexpected error');`),
    ],
    hints: ['Give NotFoundError a constructor that calls `super(message)` and sets `name` and `code`.', 'The handler wraps only the service call in try/catch and checks `err instanceof NotFoundError`; everything else is `throw err`.'],
    explanation: 'The service states the rule ("no task for this owner") in domain terms, so it can be reused from a CLI, a job or a test without HTTP. The handler is the only place that knows NotFoundError means 404. Checking with `instanceof` rather than the message keeps an unrelated error that happens to say "not found" from becoming a misleading 404, and rethrowing lets the central error wrapper log it and answer 500.',
    skills: ['layering', 'error-contracts'],
  }),
  outputEx({
    slug: 'output-layer-trace',
    title: 'Which layers run?',
    code: code`
      class NotFoundError extends Error {}
      const trace = [];
      const rows = new Map([[7, { id: 7, ownerId: 1, title: 'Plan' }]]);
      const repo = { find(id) { trace.push('repo'); return rows.get(id) ?? null; } };
      const service = {
        get(ownerId, id) {
          trace.push('service');
          const task = repo.find(id);
          if (!task || task.ownerId !== ownerId) throw new NotFoundError('task not found');
          return task;
        },
      };
      function handler(req) {
        trace.push('handler');
        const id = /^[1-9][0-9]*$/.test(req.id) ? Number(req.id) : null;
        if (id === null) return 400;
        try { service.get(req.userId, id); return 200; } catch (e) { if (e instanceof NotFoundError) return 404; throw e; }
      }
      for (const req of [{ id: '7', userId: 1 }, { id: '7', userId: 2 }, { id: 'x7', userId: 1 }, { id: '8', userId: 1 }]) {
        trace.length = 0;
        const status = handler(req);
        console.log(status, trace.join('>'));
      }
    `,
    difficulty: 2,
    hints: ['A bad id stops in the handler.', 'Another user\'s task and a missing task both reach the repository, and both come back from the service as the same NotFoundError.'],
    explanation: 'The owner gets 200 after all three layers ran. User 2 asking for user 1\'s task gets 404, the same answer as a missing task, because the service turns both into one NotFoundError and only the handler maps it to a status. The malformed id never leaves the handler, so no service or repository work is wasted on it.',
    skills: ['layering'],
  }),
  fillEx({
    slug: 'fill-405-response',
    title: 'The 405 response',
    prompt: 'Complete the 405 branch. `allowed` holds the methods whose path matched, for example `["PATCH", "GET"]`.',
    template: 'if (allowed.length > 0) {\n  return res.status(___)\n    .set("___", allowed.sort().join(", "))\n    .json({ error: { code: "method_not_allowed", message: "method not allowed" } });\n}\nres.status(___).json({ error: { code: "not_found", message: "route not found" } });',
    blanks: [['405'], ['Allow', 'allow'], ['404']],
    hints: ['The header name is a single word that says what is permitted.'],
    explanation: '`405` with an `Allow` header is required when the path exists but the method does not; `404` is for paths that match nothing. Sorting the methods makes the header stable.',
    skills: ['http-semantics'],
  }),
  codeEx({
    slug: 'make-app',
    title: 'Challenge: the app dispatcher',
    difficulty: 3,
    prompt: `Export \`makeApp(routes, log)\` returning \`{ handle(req, res) }\` where \`handle\` is **async**:

1. Find the first route whose path pattern matches \`req.path\` (\`:param\` segments, decoded, never empty) **and** whose method equals \`req.method\`. Set \`req.params\` and \`await\` its handler.
2. If some routes matched the path but none matched the method, respond \`405\` with header \`Allow\` = those methods, de-duplicated, sorted, joined by \`', '\`, and body \`{ error: { code: 'method_not_allowed', message: 'method not allowed' } }\`.
3. If no path matched, respond \`404\` \`{ error: { code: 'not_found', message: 'route not found' } }\`.
4. If the handler throws or rejects: call \`log(err)\`; if \`err.status\` is 400-499 and \`err.code\` is a string respond with them (\`{ error: { code, message } }\`), else \`500\` \`{ error: { code: 'internal', message: 'internal error' } }\`.

${CONVENTION}`,
    starter: S('makeApp(routes, log)'),
    solution: `function matchPath(pattern, path) {
  const p = pattern.split('/');
  const a = path.split('/');
  if (p.length !== a.length) return null;
  const params = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(':')) {
      if (a[i] === '') return null;
      params[p[i].slice(1)] = decodeURIComponent(a[i]);
    } else if (p[i] !== a[i]) return null;
  }
  return params;
}
export function makeApp(routes, log) {
  return {
    async handle(req, res) {
      const allowed = new Set();
      for (const r of routes) {
        const params = matchPath(r.path, req.path);
        if (params === null) continue;
        if (r.method !== req.method) { allowed.add(r.method); continue; }
        req.params = params;
        try {
          await r.handler(req, res);
        } catch (err) {
          log(err);
          if (err && typeof err.status === 'number' && err.status >= 400 && err.status <= 499 && typeof err.code === 'string') {
            res.status(err.status).json({ error: { code: err.code, message: err.message } });
          } else {
            res.status(500).json({ error: { code: 'internal', message: 'internal error' } });
          }
        }
        return;
      }
      if (allowed.size > 0) {
        return res.status(405).set('Allow', [...allowed].sort().join(', ')).json({ error: { code: 'method_not_allowed', message: 'method not allowed' } });
      }
      res.status(404).json({ error: { code: 'not_found', message: 'route not found' } });
    },
  };
}`,
    tests: [
      t('dispatches with params', `${has('makeApp')} ${RES} const app = mod.makeApp([{ method: 'GET', path: '/tasks/:id', handler: async (req, res) => { await null; res.json({ id: req.params.id }); } }], () => {}); const res = mkRes(); await app.handle({ method: 'GET', path: '/tasks/5', headers: {} }, res); assert.deepStrictEqual(res.body, { id: '5' });`),
      t('405 with sorted, unique Allow', `${has('makeApp')} ${RES} const h = (req, res) => res.json(1); const app = mod.makeApp([{ method: 'PATCH', path: '/tasks/:id', handler: h }, { method: 'GET', path: '/tasks/:id', handler: h }, { method: 'DELETE', path: '/tasks/:id', handler: h }, { method: 'GET', path: '/tasks/:id', handler: h }], () => {}); const res = mkRes(); await app.handle({ method: 'PUT', path: '/tasks/1', headers: {} }, res); assert.equal(res.statusCode, 405); assert.equal(res.headers.allow, 'DELETE, GET, PATCH'); assert.deepStrictEqual(res.body, { error: { code: 'method_not_allowed', message: 'method not allowed' } });`),
      t('404 for unknown paths', `${has('makeApp')} ${RES} const app = mod.makeApp([{ method: 'GET', path: '/tasks', handler: (req, res) => res.json([]) }], () => {}); const res = mkRes(); await app.handle({ method: 'GET', path: '/users', headers: {} }, res); assert.equal(res.statusCode, 404); assert.equal(res.body.error.code, 'not_found'); const r2 = mkRes(); await app.handle({ method: 'GET', path: '/tasks/', headers: {} }, r2); assert.equal(r2.statusCode, 404);`),
      t('errors are mapped and logged', `${has('makeApp')} ${RES} const logs = []; const app = mod.makeApp([{ method: 'GET', path: '/a', handler: async () => { throw new Error('secret db detail'); } }, { method: 'GET', path: '/b', handler: () => { throw Object.assign(new Error('task not found'), { status: 404, code: 'not_found' }); } }], (e) => logs.push(e.message)); const a = mkRes(); await app.handle({ method: 'GET', path: '/a', headers: {} }, a); assert.equal(a.statusCode, 500); assert.deepStrictEqual(a.body, { error: { code: 'internal', message: 'internal error' } }); const b = mkRes(); await app.handle({ method: 'GET', path: '/b', headers: {} }, b); assert.equal(b.statusCode, 404); assert.equal(b.body.error.message, 'task not found'); assert.deepStrictEqual(logs, ['secret db detail', 'task not found']);`),
      t('literal before param when listed first', `${has('makeApp')} ${RES} const app = mod.makeApp([{ method: 'GET', path: '/tasks/stats', handler: (req, res) => res.json('stats') }, { method: 'GET', path: '/tasks/:id', handler: (req, res) => res.json('task ' + req.params.id) }], () => {}); const a = mkRes(); await app.handle({ method: 'GET', path: '/tasks/stats', headers: {} }, a); assert.equal(a.body, 'stats'); const b = mkRes(); await app.handle({ method: 'GET', path: '/tasks/4', headers: {} }, b); assert.equal(b.body, 'task 4');`),
    ],
    hints: ['Combine your router loop with the `allowed` set from the worked example.', 'Wrap only the handler call in try/catch, and await it.', 'Use a `Set` for allowed methods, then sort.'],
    explanation: 'The dispatcher is the outermost layer of the project: it picks the handler, distinguishes 404 from 405 with a correct `Allow` header, and guarantees that no error escapes without a well-formed response. With this, every handler from this module can be mounted and exercised end to end against the fake `req`/`res`.',
    skills: ['http-semantics', 'error-handling'],
  }),
  codeEx({
    slug: 'run-pipeline',
    title: 'A request pipeline',
    prompt: `Before the handler runs, the app applies a few steps (parse auth, check content type...). Export \`runPipeline(steps, req, res)\` (async):

- Call each step as \`await step(req, res)\` in order.
- Stop as soon as a step has ended the response (\`res.ended === true\`).
- If a step throws or rejects, respond \`500\` \`{ error: { code: 'internal', message: 'internal error' } }\` and stop (if the response already ended, do nothing more).
- Return the number of steps that ran (including one that threw).

${CONVENTION}`,
    starter: S('runPipeline(steps, req, res)'),
    solution: `export async function runPipeline(steps, req, res) {
  let ran = 0;
  for (const step of steps) {
    ran++;
    try {
      await step(req, res);
    } catch {
      if (!res.ended) res.status(500).json({ error: { code: 'internal', message: 'internal error' } });
      return ran;
    }
    if (res.ended) return ran;
  }
  return ran;
}`,
    tests: [
      t('runs all steps in order', `${has('runPipeline')} ${RES} const seen = []; const res = mkRes(); const n = await mod.runPipeline([(req) => { seen.push(1); req.user = { id: 1 }; }, async (req) => { await null; seen.push(2); }, (req, res) => { seen.push(3); res.json({ user: req.user.id }); }], {}, res); assert.equal(n, 3); assert.deepStrictEqual(seen, [1, 2, 3]); assert.deepStrictEqual(res.body, { user: 1 });`),
      t('stops when a step responds', `${has('runPipeline')} ${RES} const seen = []; const res = mkRes(); const n = await mod.runPipeline([(req, res) => { seen.push('auth'); res.status(401).json({ error: { code: 'unauthorized', message: 'sign in' } }); }, () => seen.push('handler')], {}, res); assert.equal(n, 1); assert.deepStrictEqual(seen, ['auth']); assert.equal(res.statusCode, 401);`),
      t('a throwing step becomes a 500', `${has('runPipeline')} ${RES} const res = mkRes(); let reached = false; const n = await mod.runPipeline([async () => { throw new Error('x'); }, () => { reached = true; }], {}, res); assert.equal(n, 1); assert.equal(reached, false); assert.equal(res.statusCode, 500); assert.equal(res.body.error.code, 'internal');`),
    ],
    hints: ['Count before calling the step, so a throwing step is counted.', 'Check `res.ended` after each successful step.'],
    explanation: 'This is the dispatcher\'s error handling applied to a chain of steps: each step either passes control on (by not responding) or ends the request. The next module plugs the authentication step into exactly this kind of pipeline.',
    skills: ['higher-order-functions', 'error-handling'],
    reviewOf: ref(M, 'routing-errors', 'make-app'),
  }),
]);

export default module_(M, 'Route Handlers', [createRead, updateDelete, routingErrors]);
