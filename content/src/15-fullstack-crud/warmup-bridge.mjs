import { lesson, codeEx, quiz, outputEx, code } from '../_lib.mjs';
import { DatabaseSync } from 'node:sqlite';

const MK_RES =
  'const mkRes = () => ({ statusCode: 200, body: undefined, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; } });\n';

const SEED = `
CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE todos (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), title TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0);
INSERT INTO users (id, name) VALUES (1, 'Ada'), (2, 'Grace'), (3, 'Linus');
INSERT INTO todos (id, user_id, title, done) VALUES
  (1, 1, 'Write spec', 1), (2, 1, 'Build API', 0), (3, 2, 'Review PR', 0), (4, 2, 'Deploy', 1), (5, 1, 'Fix bug', 0);
`.trim();

const JOIN_SQL =
  'SELECT todos.id AS id, todos.title AS title, users.name AS owner FROM todos JOIN users ON users.id = todos.user_id WHERE todos.done = ? ORDER BY todos.id';

function expectedRows(params) {
  const db = new DatabaseSync(':memory:');
  db.exec(SEED);
  return db.prepare(JOIN_SQL).all(...params).map((r) => ({ ...r }));
}

export default lesson(
  'warmup-bridge',
  'Warmup: what this course builds on',
  `
This capstone assembles patterns from three earlier courses into request-to-database flows. Before you start, check that these skills are still fresh:

1. **Express middleware and handlers** (Express APIs): a handler is \`(req, res)\`; a middleware is \`(req, res, next)\` that either responds or calls \`next()\`, never both. Status codes carry meaning: 201 for a create, 400 for bad input, 401 for missing credentials, 404 for a missing resource.
2. **SQL joins and parameters** (SQL & Data): \`JOIN ... ON\` connects rows across tables, and every value from a request goes in as a \`?\` parameter, never by string concatenation.
3. **React state** (React State & Effects): UI state changes through pure, non-mutating updates, so the optimistic-UI lessons can apply, confirm and roll back changes safely.

All HTTP code here is a **simulation**: tests call your handler with a plain \`req\` object and a fake \`res\` recorder (\`status(c)\` chains, \`json(b)\` records the body). SQL exercises run **real SQLite** through \`node:sqlite\` in an in-memory database.

### Worked example

\`\`\`js
function requireUser(req, res, next) {
  if (!req.headers['x-user']) {
    res.status(401).json({ error: 'login required' });
    return;                       // stop: do NOT call next()
  }
  req.user = req.headers['x-user'];
  next();                         // hand over to the next middleware or the handler
}
\`\`\`

Line by line: the guard checks the header. On failure it responds with 401 and **returns**, so the route handler never runs. On success it attaches data to \`req\` for later stages and calls \`next()\`. The whole capstone is built from stages like this: auth, validation, service call, response.

### Common mistakes

- Calling \`next()\` after already sending a response (the handler then tries to respond a second time).
- Building SQL by pasting request values into the SQL text (for example a template string containing \`\${title}\`). That is an injection hole; use \`WHERE title = ?\` and pass the value separately.
- Mutating state arrays in place and expecting the UI to notice.
`,
  [
    quiz({
      slug: 'quiz-middleware-contract',
      prompt:
        'A middleware validates `req.body`. When the body is invalid it calls `res.status(400).json(...)`. What should it do next?',
      options: [
        'Call `next()` so that the route handler can log the error and answer the request',
        'Return without calling `next()`: the response is already sent',
        'Throw an error so Express retries the request',
        'Call `next()` and also `res.end()` to be safe',
      ],
      answer: 1,
      skills: ['higher-order-functions'],
      hints: ['How many responses can one request have?'],
      explanation:
        'A middleware either ends the request (by responding) or passes control on with `next()`. Doing both makes the downstream handler try to send a second response, which Express reports as "headers already sent". Respond and return is the pattern every guard in this course follows.',
    }),
    codeEx({
      slug: 'require-json-middleware',
      title: 'Middleware: require a JSON body',
      prompt: code`
        Export \`requireJson(req, res, next)\`, an Express-style middleware. Tests pass a fake \`res\` recorder
        and a \`next\` spy.
        - If \`req.headers['content-type']\` does not start with \`'application/json'\` (missing counts as wrong),
          respond \`415\` with \`{ error: 'expected application/json' }\` and do NOT call \`next\`.
        - Otherwise, if \`req.body\` is not a plain object (null, an array, or not an object at all),
          respond \`400\` with \`{ error: 'body must be a JSON object' }\` and do NOT call \`next\`.
        - Otherwise call \`next()\` exactly once and do not touch \`res\`.
      `,
      difficulty: 2,
      skills: ['higher-order-functions', 'http-semantics'],
      starter: 'export function requireJson(req, res, next) {\n  // your code here\n}\n',
      solution: code`
        export function requireJson(req, res, next) {
          const type = req.headers['content-type'];
          if (typeof type !== 'string' || !type.startsWith('application/json')) {
            res.status(415).json({ error: 'expected application/json' });
            return;
          }
          const body = req.body;
          if (body === null || typeof body !== 'object' || Array.isArray(body)) {
            res.status(400).json({ error: 'body must be a JSON object' });
            return;
          }
          next();
        }
      `,
      tests: [
        {
          name: 'valid JSON object calls next once',
          code:
            "assert.equal(typeof mod.requireJson, 'function', 'export a function named requireJson');\n" +
            MK_RES +
            "const res = mkRes(); let calls = 0;\n" +
            "mod.requireJson({ headers: { 'content-type': 'application/json; charset=utf-8' }, body: { title: 'x' } }, res, () => { calls++; });\n" +
            "assert.equal(calls, 1, 'next must be called exactly once');\n" +
            "assert.equal(res.body, undefined, 'must not respond when passing through');",
        },
        {
          name: 'wrong or missing content type is 415',
          code:
            MK_RES +
            "for (const headers of [{ 'content-type': 'text/plain' }, {}]) {\n" +
            "  const res = mkRes(); let calls = 0;\n" +
            "  mod.requireJson({ headers, body: { a: 1 } }, res, () => { calls++; });\n" +
            "  assert.equal(res.statusCode, 415);\n" +
            "  assert.deepStrictEqual(res.body, { error: 'expected application/json' });\n" +
            "  assert.equal(calls, 0, 'next must not run after responding');\n" +
            '}',
        },
        {
          name: 'null, array and string bodies are 400',
          code:
            MK_RES +
            "for (const body of [null, [1, 2], 'hi', undefined]) {\n" +
            "  const res = mkRes(); let calls = 0;\n" +
            "  mod.requireJson({ headers: { 'content-type': 'application/json' }, body }, res, () => { calls++; });\n" +
            "  assert.equal(res.statusCode, 400, 'body ' + JSON.stringify(body) + ' should be rejected');\n" +
            "  assert.deepStrictEqual(res.body, { error: 'body must be a JSON object' });\n" +
            '  assert.equal(calls, 0);\n' +
            '}',
        },
      ],
      hints: [
        'Check the content type first; `startsWith` allows a `; charset=...` suffix.',
        '`typeof null === "object"` and arrays are objects too, so check both explicitly.',
        'After each `res.status(...).json(...)`, return so `next()` is never reached.',
      ],
      explanation:
        'This is the respond-or-next contract from the Express course. 415 (Unsupported Media Type) and 400 (Bad Request) tell the client two different things: the wrong format versus the wrong shape. The early returns make sure exactly one thing happens per request.',
    }),
    quiz({
      slug: 'quiz-params-safe',
      prompt:
        "A search endpoint receives `q` from the query string. Which query is safe against SQL injection with `node:sqlite`?",
      options: [
        "db.prepare(`SELECT * FROM todos WHERE title LIKE '%${q}%'`).all()",
        "db.prepare(\"SELECT * FROM todos WHERE title LIKE '%\" + q.replace(\"'\", \"''\") + \"%'\").all()",
        "db.prepare('SELECT * FROM todos WHERE title LIKE ?').all('%' + q + '%')",
        'All three are equivalent',
      ],
      answer: 2,
      skills: ['injection-defense'],
      hints: ['In which option does the user text never become part of the SQL source?'],
      explanation:
        'With a `?` placeholder the SQL text is fixed and `q` is sent separately as data, so quotes in it cannot change the query. Hand-escaping is fragile: `replace` with a string pattern only replaces the FIRST quote. The wildcard `%` belongs in the bound value, not in the SQL string.',
    }),
    codeEx({
      slug: 'sql-join-owner-param',
      title: 'JOIN with a parameter',
      prompt:
        "Export `query`, a SQL string with ONE `?` placeholder. It lists todos whose `done` equals the parameter, " +
        "with their owner's name, as columns `id`, `title`, `owner`, ordered by todo `id`.\n" +
        'Tests run it with `[0]` and `[1]` against this real in-memory database:\n\n' +
        '```sql\n' + SEED + '\n```',
      difficulty: 2,
      skills: ['sql-joins', 'injection-defense'],
      starter: "export const query = `\n  -- your SQL here\n`;\n",
      solution: `export const query = \`${JOIN_SQL}\`;`,
      tests: [[0], [1]].map((params) => ({
        name: `query with [${params}] returns the expected rows`,
        code:
          "assert.equal(typeof mod.query, 'string', 'export a SQL string named query');\n" +
          "const { DatabaseSync } = await import('node:sqlite');\n" +
          "const db = new DatabaseSync(':memory:');\n" +
          `db.exec(${JSON.stringify(SEED)});\n` +
          `const rows = db.prepare(mod.query).all(${params.join(', ')}).map((r) => ({ ...r }));\n` +
          `assert.deepStrictEqual(rows, ${JSON.stringify(expectedRows(params))});`,
      })).concat([{
        name: 'the order comes from ORDER BY, not from how SQLite scans the table',
        code:
          "const { DatabaseSync } = await import('node:sqlite');\n" +
          "const db = new DatabaseSync(':memory:');\n" +
          `db.exec(${JSON.stringify(SEED)});\n` +
          "db.exec('PRAGMA reverse_unordered_selects = ON');\n" +
          'const rows = db.prepare(mod.query).all(0).map((r) => ({ ...r }));\n' +
          `assert.deepStrictEqual(rows, ${JSON.stringify(expectedRows([0]))});`,
      }]),
      hints: [
        '`FROM todos JOIN users ON users.id = todos.user_id`.',
        'Alias the name column: `users.name AS owner`, and filter with `WHERE todos.done = ?`.',
      ],
      explanation:
        'The JOIN pairs each todo with exactly one user through the foreign key, the alias gives the API-friendly column name, and the `?` keeps the filter value out of the SQL text. The data-layer lessons build list endpoints from queries shaped exactly like this one.',
    }),
    outputEx({
      slug: 'output-left-join-count',
      title: 'Predict the output: LEFT JOIN keeps everyone',
      prompt: 'This snippet runs real SQLite in memory. Predict exactly what it prints.',
      code: code`
        import { DatabaseSync } from 'node:sqlite';
        process.removeAllListeners('warning'); // hide node:sqlite's experimental notice
        const db = new DatabaseSync(':memory:');
        db.exec(\`
          CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT);
          CREATE TABLE todos (id INTEGER PRIMARY KEY, user_id INTEGER, done INTEGER);
          INSERT INTO users VALUES (1, 'Ada'), (2, 'Grace'), (3, 'Linus');
          INSERT INTO todos VALUES (1, 1, 0), (2, 1, 1), (3, 2, 0), (4, 1, 0);
        \`);
        const rows = db.prepare(\`
          SELECT users.name AS name, COUNT(todos.id) AS open
          FROM users LEFT JOIN todos ON todos.user_id = users.id AND todos.done = 0
          GROUP BY users.id ORDER BY users.id
        \`).all();
        for (const r of rows) console.log(r.name + ': ' + r.open);
      `,
      difficulty: 2,
      skills: ['sql-joins', 'sql-aggregation'],
      hints: ['Count only open todos per user; LEFT JOIN keeps users with no match.', 'COUNT(todos.id) ignores NULLs.'],
      explanation:
        'Ada has todos 1 and 4 open (2), Grace has todo 3 (1), and Linus has none. Because the `done = 0` condition is in the ON clause of a LEFT JOIN, Linus still appears with a NULL todo, and `COUNT(todos.id)` counts that as 0. Moving the condition to WHERE would drop Linus entirely.',
    }),
    codeEx({
      slug: 'toggle-todo-state',
      title: 'React state: toggle without mutating',
      prompt: code`
        The client keeps \`state = { todos: [{ id, title, done }], filter }\`. Export \`toggleTodo(state, id)\`
        returning a NEW state where the matching todo's \`done\` is flipped (as a new object). Everything else
        (other todos, \`filter\`) keeps the same references. When no todo matches, return \`state\` itself.
      `,
      difficulty: 2,
      skills: ['immutability', 'reducers'],
      starter: 'export function toggleTodo(state, id) {\n  // your code here\n}\n',
      solution: code`
        export function toggleTodo(state, id) {
          if (!state.todos.some((t) => t.id === id)) return state;
          return {
            ...state,
            todos: state.todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
          };
        }
      `,
      tests: [
        {
          name: 'flips done on the match and keeps other references',
          code: code`
            assert.equal(typeof mod.toggleTodo, 'function', 'export a function named toggleTodo');
            const a = { id: 1, title: 'a', done: false };
            const b = { id: 2, title: 'b', done: true };
            const filter = { show: 'all' };
            const state = { todos: [a, b], filter };
            const next = mod.toggleTodo(state, 1);
            assert.deepStrictEqual(next, { todos: [{ id: 1, title: 'a', done: true }, b], filter });
            assert.notStrictEqual(next, state, 'return a new state object');
            assert.notStrictEqual(next.todos, state.todos, 'return a new todos array');
            assert.strictEqual(next.todos[1], b, 'untouched todos keep their reference');
            assert.strictEqual(next.filter, filter, 'filter keeps its reference');
            assert.equal(a.done, false, 'the original todo was MUTATED');
          `,
        },
        {
          name: 'unknown id returns the same state',
          code: code`
            const state = { todos: [{ id: 1, title: 'a', done: false }], filter: 'all' };
            assert.strictEqual(mod.toggleTodo(state, 99), state);
          `,
        },
        { name: 'toggling twice flips back, and the input state is never changed', code: "const state = Object.freeze({ filter: 'all', todos: Object.freeze([Object.freeze({ id: 1, title: 'a', done: false }), Object.freeze({ id: 2, title: 'b', done: true })]) }); const once = mod.toggleTodo(state, 2); assert.equal(once.todos[1].done, false); assert.equal(once.todos[0], state.todos[0]); const twice = mod.toggleTodo(once, 2); assert.deepStrictEqual(twice, { filter: 'all', todos: [{ id: 1, title: 'a', done: false }, { id: 2, title: 'b', done: true }] }); assert.equal(state.todos[1].done, true);" },
      ],
      hints: ['Spread the state, then replace `todos` with a mapped copy.', 'Check first whether any todo matches; if none does, return `state`.'],
      explanation:
        'Fresh along the changed path (state, todos array, one todo) and shared everywhere else: that is what lets React skip unchanged rows and lets the optimistic-UI lesson roll back by simply keeping the previous state object.',
    }),
    quiz({
      slug: 'quiz-create-status',
      prompt: '`POST /todos` succeeds and inserts a row. Which response best follows HTTP semantics?',
      options: [
        '`200` with `{ ok: true }`',
        '`201` with the created todo (including its new id)',
        '`204` with no body',
        '`302` redirecting to `/todos`',
      ],
      answer: 1,
      skills: ['http-semantics'],
      hints: ['Which status code literally means "Created"?'],
      explanation:
        '201 Created says a new resource exists, and returning it (with the server-assigned id) saves the client a second request. The capstone routes use 201 for creates, 200 for reads and updates, 204 for deletes, and 400/401/404 for the failure cases.',
    }),
  ]
);
