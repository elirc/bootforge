// Real-HTTP exercises for express-api (httpEx): the learner exports `createApp(deps)`, the grader
// starts it on 127.0.0.1 (port 0) and makes real requests. Two per lesson, marked core; within a
// lesson the second exercise starts from the first one's solution.
// Dependencies are injected: `deps.db` is an in-memory node:sqlite database the tests create and
// seed, `deps.now()` a fixed clock. Appended to the end of each lesson by withHttpLabs().
import { httpEx, code } from '../_lib.mjs';
import { wave15, openers } from './wave15.mjs';

const NOW = '2026-03-02T09:00:00.000Z';

/** A deps expression for declarative tests: a seeded in-memory database plus a fixed clock. */
// `reverse_unordered_selects` makes SQLite return the rows of any SELECT without ORDER BY in reverse, so a list
// query that forgot its ORDER BY fails instead of passing on the table's insertion order.
const UNORDERED = 'PRAGMA reverse_unordered_selects = ON;';
const dbDeps = (sql, extra = '') =>
  `await (async () => { const { DatabaseSync } = await import('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec(${JSON.stringify(sql)}); db.exec(${JSON.stringify(UNORDERED)}); return { db, now: () => ${JSON.stringify(NOW)}${extra ? ', ' + extra : ''} }; })()`;

/** Statements that open a raw test: `db` seeded with `sql`, `deps`, `app`, and `client` listening. */
const open = (sql, extra = '') => code`
  assert.equal(typeof mod.createApp, 'function', 'export a function named createApp');
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(':memory:');
  db.exec(${JSON.stringify(sql ?? '')});
  db.exec(${JSON.stringify(UNORDERED)});
  const deps = { db, now: () => ${JSON.stringify(NOW)}${extra ? ', ' + extra : ''} };
  const client = await http.listen(await mod.createApp(deps));
`;

const JSON_TYPE = /^application\/json/;

// ---------------------------------------------------------------- handler-basics
const FIRST_ROUTES = code`
  import express from 'express';

  export function createApp(deps) {
    const app = express();
    app.use(express.json());

    app.get('/health', (req, res) => {
      res.json({ status: 'ok', time: deps.now() });
    });

    app.post('/echo', (req, res) => {
      res.json({ received: req.body });
    });

    return app;
  }
`;

const handlerBasics = [
  httpEx({
    slug: 'http-first-routes',
    title: 'Real Express: your first two routes',
    tier: 'core',
    skills: ['http-semantics'],
    prompt: code`
      From here on the grader starts **your real Express app** on \`127.0.0.1\` and sends it real HTTP requests.

      Export \`createApp(deps)\` that returns an Express app with two routes:

      - \`GET /health\` answers **200** with the JSON body \`{ "status": "ok", "time": <deps.now()> }\`. \`deps.now\` is a function the tests pass in; call it on each request (do not hard-code a time).
      - \`POST /echo\` answers **200** with \`{ "received": <the request's parsed JSON body> }\`.

      Both responses must have \`Content-Type: application/json\`. Any other path is left to Express's default 404.
    `,
    starter: code`
      import express from 'express';

      export function createApp(deps) {
        const app = express();
        // your routes here
        return app;
      }
    `,
    solution: FIRST_ROUTES,
    tests: [
      { name: 'GET /health answers 200 JSON with the injected time', deps: `{ now: () => ${JSON.stringify(NOW)} }`, requests: [
        { method: 'GET', path: '/health', expect: { status: 200, headers: { 'content-type': JSON_TYPE }, json: { status: 'ok', time: NOW } } },
      ] },
      { name: 'the time comes from deps.now on every request', code: code`
        assert.equal(typeof mod.createApp, 'function', 'export a function named createApp');
        let n = 0;
        const app = await mod.createApp({ now: () => 'tick-' + (++n) });
        await http.serve(app, async (client) => {
          const a = await client.get('/health');
          const b = await client.get('/health');
          assert.deepStrictEqual([a.json?.time, b.json?.time], ['tick-1', 'tick-2'], 'call deps.now() inside the handler, once per request');
        });
      ` },
      { name: 'POST /echo returns the parsed JSON body', deps: `{ now: () => ${JSON.stringify(NOW)} }`, requests: [
        { method: 'POST', path: '/echo', json: { title: 'Ship it', tags: ['api', 'v1'] }, expect: { status: 200, headers: { 'content-type': JSON_TYPE }, json: { received: { title: 'Ship it', tags: ['api', 'v1'] } } } },
      ] },
      { name: 'GET /echo is not a route (only POST is)', deps: `{ now: () => ${JSON.stringify(NOW)} }`, requests: [
        { method: 'POST', path: '/echo', json: { n: 1 }, expect: { status: 200 } },
        { method: 'GET', path: '/echo', expect: { status: 404 } },
      ] },
    ],
    hints: [
      'Create the app with `express()`, register one handler per method and path, and return the app. Do not call `listen`: the grader does that.',
      '`req.body` is `undefined` until a body parser runs. Which built-in middleware parses JSON, and where must it be registered?',
      '`app.use(express.json());` before the routes, then `app.post(\'/echo\', (req, res) => { res.json({ received: req.body }); });`',
    ],
    explanation:
      '`express()` builds the app, `app.get`/`app.post` register handlers by method and path, and `res.json` serialises the body and sets `Content-Type: application/json` for you. Returning the app instead of calling `listen` is what makes it testable: the test (or your production `server.js`) decides where it listens. The most common wrong answer leaves out `app.use(express.json())`: the route still answers 200, but `req.body` is `undefined`, so the client gets `{}` back. Express does not parse bodies unless you ask it to.',
  }),
  httpEx({
    slug: 'http-status-and-headers',
    title: 'Real Express: 204, redirects and plain text',
    tier: 'core',
    skills: ['http-semantics'],
    prompt: code`
      Start from your app from the previous exercise (the starter has it) and keep both routes working. Add:

      - \`DELETE /session\`: **204 No Content** with an empty body.
      - \`GET /status\`: a **301** redirect to \`/health\` (the \`Location\` header must be \`/health\`).
      - \`GET /version\`: **200** with the plain-text body \`1.4.0\` and \`Content-Type: text/plain\` (a charset suffix is fine).
    `,
    starter: FIRST_ROUTES,
    solution: code`
      import express from 'express';

      export function createApp(deps) {
        const app = express();
        app.use(express.json());

        app.get('/health', (req, res) => {
          res.json({ status: 'ok', time: deps.now() });
        });

        app.post('/echo', (req, res) => {
          res.json({ received: req.body });
        });

        app.delete('/session', (req, res) => {
          res.status(204).end();
        });

        app.get('/status', (req, res) => {
          res.redirect(301, '/health');
        });

        app.get('/version', (req, res) => {
          res.type('text/plain').send('1.4.0');
        });

        return app;
      }
    `,
    tests: [
      { name: 'DELETE /session answers 204 with no body', code: code`
        assert.equal(typeof mod.createApp, 'function', 'export a function named createApp');
        await http.serve(await mod.createApp({ now: () => ${JSON.stringify(NOW)} }), async (client) => {
          const res = await client.delete('/session', { timeout: 1500 });
          assert.equal(res.status, 204);
          assert.equal(res.text, '', 'a 204 has no body');
        });
      ` },
      { name: 'GET /status redirects permanently to /health', deps: `{ now: () => ${JSON.stringify(NOW)} }`, requests: [
        { method: 'GET', path: '/status', expect: { status: 301, headers: { location: '/health' } } },
      ] },
      { name: 'GET /version is plain text', deps: `{ now: () => ${JSON.stringify(NOW)} }`, requests: [
        { method: 'GET', path: '/version', expect: { status: 200, headers: { 'content-type': /^text\/plain/ } } },
      ] },
      { name: 'GET /version body is exactly 1.4.0', code: code`
        await http.serve(await mod.createApp({ now: () => ${JSON.stringify(NOW)} }), async (client) => {
          const res = await client.get('/version');
          assert.equal(res.text, '1.4.0');
        });
      ` },
      { name: 'the earlier routes still work', deps: `{ now: () => ${JSON.stringify(NOW)} }`, requests: [
        { method: 'GET', path: '/health', expect: { status: 200, json: { status: 'ok', time: NOW } } },
        { method: 'POST', path: '/echo', json: { a: 1 }, expect: { status: 200, json: { received: { a: 1 } } } },
      ] },
    ],
    hints: [
      'Each route needs a status code and something that actually ends the response.',
      '`res.status(204)` only records the code; it sends nothing. Look at `res.end()`, `res.redirect(status, url)` and `res.type(...)` with `res.send(...)`.',
      '`res.status(204).end();`, `res.redirect(301, \'/health\');`, `res.type(\'text/plain\').send(\'1.4.0\');`',
    ],
    explanation:
      '`res.status()` sets the code and returns `res`; it does not send anything. A response is sent by `res.json`, `res.send`, `res.end` or `res.redirect`. `res.redirect(301, url)` sets both the status and the `Location` header, and `res.type(\'text/plain\').send(...)` sends a string with the content type you chose (`res.send` with a string alone defaults to `text/html`). The most common wrong answer is `res.status(204);` on its own: the request never finishes and the client waits until it times out. `res.status(204).json({})` does finish, but sends a body that HTTP says a 204 must not have (Node drops it for you).',
  }),
];

// ---------------------------------------------------------------- route-params-and-query
const BOOKS_SQL = `CREATE TABLE books (id INTEGER PRIMARY KEY, title TEXT NOT NULL, author TEXT NOT NULL, year INTEGER NOT NULL);
INSERT INTO books (id, title, author, year) VALUES
  (1, 'Kindred', 'Octavia Butler', 1979),
  (2, 'Parable of the Sower', 'Octavia Butler', 1993),
  (3, 'The Dispossessed', 'Ursula K. Le Guin', 1974),
  (4, 'Dawn', 'Octavia Butler', 1987),
  (5, 'The Lathe of Heaven', 'Ursula K. Le Guin', 1971);`;
const BOOK = {
  1: { id: 1, title: 'Kindred', author: 'Octavia Butler', year: 1979 },
  2: { id: 2, title: 'Parable of the Sower', author: 'Octavia Butler', year: 1993 },
  3: { id: 3, title: 'The Dispossessed', author: 'Ursula K. Le Guin', year: 1974 },
  4: { id: 4, title: 'Dawn', author: 'Octavia Butler', year: 1987 },
  5: { id: 5, title: 'The Lathe of Heaven', author: 'Ursula K. Le Guin', year: 1971 },
};
const BAD_ID = { error: { code: 'BAD_REQUEST', message: 'id must be a positive integer' } };

const BOOK_BY_ID = code`
  import express from 'express';

  export function createApp(deps) {
    const app = express();
    const byId = deps.db.prepare('SELECT id, title, author, year FROM books WHERE id = ?');

    app.get('/books/:id', (req, res) => {
      if (!/^[1-9][0-9]*$/.test(req.params.id)) {
        return res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'id must be a positive integer' } });
      }
      const id = Number(req.params.id);
      const book = byId.get(id);
      if (!book) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'book ' + id + ' not found' } });
      }
      res.json({ data: book });
    });

    return app;
  }
`;

const paramsQuery = [
  httpEx({
    slug: 'http-book-by-id',
    title: 'Real Express: read one book by id',
    tier: 'core',
    skills: ['crud-validation', 'error-contracts'],
    prompt: code`
      \`deps.db\` is an in-memory SQLite database (\`node:sqlite\`) the tests create with this table:

      \`\`\`sql
      CREATE TABLE books (id INTEGER PRIMARY KEY, title TEXT NOT NULL, author TEXT NOT NULL, year INTEGER NOT NULL);
      \`\`\`

      Export \`createApp(deps)\` with \`GET /books/:id\`:

      - \`:id\` must be a positive integer written with digits only (\`3\`, \`12\`). Anything else (\`abc\`, \`2.5\`, \`0\`, \`3abc\`) answers **400** \`{ "error": { "code": "BAD_REQUEST", "message": "id must be a positive integer" } }\`.
      - No such row: **404** \`{ "error": { "code": "NOT_FOUND", "message": "book 99 not found" } }\` (with the requested id).
      - Found: **200** \`{ "data": { "id", "title", "author", "year" } }\`.

      Query with a bound parameter: \`deps.db.prepare('SELECT ... WHERE id = ?').get(id)\`.
    `,
    starter: code`
      import express from 'express';

      export function createApp(deps) {
        const app = express();

        app.get('/books/:id', (req, res) => {
          // your code here: validate req.params.id, look the book up, answer 200, 400 or 404
          res.status(501).json({ error: { code: 'NOT_IMPLEMENTED', message: 'todo' } });
        });

        return app;
      }
    `,
    solution: BOOK_BY_ID,
    tests: [
      { name: 'GET /books/3 answers 200 with the row', deps: dbDeps(BOOKS_SQL), requests: [
        { method: 'GET', path: '/books/3', expect: { status: 200, headers: { 'content-type': JSON_TYPE }, json: { data: BOOK[3] } } },
      ] },
      { name: 'a missing book is 404 with the error shape', deps: dbDeps(BOOKS_SQL), requests: [
        { method: 'GET', path: '/books/99', expect: { status: 404, json: { error: { code: 'NOT_FOUND', message: 'book 99 not found' } } } },
      ] },
      { name: 'ids that are not positive integers are 400', deps: dbDeps(BOOKS_SQL), requests: [
        { method: 'GET', path: '/books/abc', expect: { status: 400, json: BAD_ID } },
        { method: 'GET', path: '/books/2.5', expect: { status: 400, json: BAD_ID } },
        { method: 'GET', path: '/books/0', expect: { status: 400, json: BAD_ID } },
      ] },
      { name: '/books/3abc is 400, not book 3 (parseInt stops at the first letter)', deps: dbDeps(BOOKS_SQL), requests: [
        { method: 'GET', path: '/books/3abc', expect: { status: 400, json: BAD_ID } },
      ] },
      { name: 'the rows come from deps.db', deps: dbDeps("CREATE TABLE books (id INTEGER PRIMARY KEY, title TEXT NOT NULL, author TEXT NOT NULL, year INTEGER NOT NULL); INSERT INTO books VALUES (7, 'Test Book', 'A. Tester', 2001);"), requests: [
        { method: 'GET', path: '/books/7', expect: { status: 200, json: { data: { id: 7, title: 'Test Book', author: 'A. Tester', year: 2001 } } } },
        { method: 'GET', path: '/books/3', expect: { status: 404 } },
      ] },
    ],
    hints: [
      'Route params are always strings. Validate the string first, then convert it, then query.',
      'A regular expression such as `/^[1-9][0-9]*$/` accepts exactly the positive integers. `parseInt` and `Number` both accept inputs you want to reject.',
      'Use `return res.status(400).json(...)` for each failure so the handler stops there, and `res.json({ data: book })` at the end.',
    ],
    explanation:
      'Everything in `req.params` is a string, so the handler validates the text, converts it, and only then touches the database with a bound `?` parameter. A whole-string regular expression is the strict check: `Number(\'2.5\')` is 2.5 and `Number(\'\')` is 0, while `parseInt(\'3abc\', 10)` is 3. That `parseInt` version is the most common wrong answer, and it serves book 3 for `/books/3abc`, so a typo or a probing client gets real data instead of a 400. Each failure path uses `return res.status(...).json(...)` so exactly one response is sent.',
  }),
  httpEx({
    slug: 'http-book-search',
    title: 'Real Express: filter, sort and limit with the query string',
    tier: 'core',
    skills: ['crud-validation', 'injection-defense'],
    prompt: code`
      Start from your \`GET /books/:id\` app (the starter has it; keep it working) and add \`GET /books\`, driven by optional query parameters:

      - \`author\`: exact match on the author. Given more than once (\`?author=a&author=b\`, which Express turns into an array) → **400** with message \`author must be a single value\`.
      - \`sort\`: one of \`id\`, \`title\`, \`year\` (default \`id\`). Anything else → **400** with message \`sort must be one of id, title, year\`.
      - \`limit\`: digits only, from 1 to 50 (default 10). Anything else → **400** with message \`limit must be an integer from 1 to 50\`.

      Check \`author\`, then \`sort\`, then \`limit\`, and answer with the first problem. Errors use \`{ "error": { "code": "BAD_REQUEST", "message": ... } }\`. Success is **200** \`{ "data": [rows], "meta": { "count": <rows returned>, "limit": <the limit used, a number> } }\`, rows ordered by the sort column (ties by \`id\`). No matches is a 200 with an empty array, not a 404. Bind every value with \`?\`; a column name cannot be bound, so it may only come from your allowlist.
    `,
    starter: BOOK_BY_ID,
    solution: code`
      import express from 'express';

      const SORTS = ['id', 'title', 'year'];

      export function createApp(deps) {
        const app = express();
        const byId = deps.db.prepare('SELECT id, title, author, year FROM books WHERE id = ?');
        const bad = (res, message) => res.status(400).json({ error: { code: 'BAD_REQUEST', message } });

        app.get('/books', (req, res) => {
          const { author, sort = 'id', limit = '10' } = req.query;
          if (Array.isArray(author)) return bad(res, 'author must be a single value');
          if (!SORTS.includes(sort)) return bad(res, 'sort must be one of id, title, year');
          if (!/^[0-9]+$/.test(limit) || Number(limit) < 1 || Number(limit) > 50) {
            return bad(res, 'limit must be an integer from 1 to 50');
          }
          const where = author === undefined ? '' : ' WHERE author = ?';
          const params = author === undefined ? [] : [author];
          const sql = 'SELECT id, title, author, year FROM books' + where + ' ORDER BY ' + sort + ', id LIMIT ?';
          const rows = deps.db.prepare(sql).all(...params, Number(limit));
          res.json({ data: rows, meta: { count: rows.length, limit: Number(limit) } });
        });

        app.get('/books/:id', (req, res) => {
          if (!/^[1-9][0-9]*$/.test(req.params.id)) return bad(res, 'id must be a positive integer');
          const id = Number(req.params.id);
          const book = byId.get(id);
          if (!book) {
            return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'book ' + id + ' not found' } });
          }
          res.json({ data: book });
        });

        return app;
      }
    `,
    tests: [
      { name: 'GET /books with no query lists every book by id', deps: dbDeps(BOOKS_SQL), requests: [
        { method: 'GET', path: '/books', expect: { status: 200, json: { data: [BOOK[1], BOOK[2], BOOK[3], BOOK[4], BOOK[5]], meta: { count: 5, limit: 10 } } } },
      ] },
      { name: 'author filter, sort and limit work together', deps: dbDeps(BOOKS_SQL), requests: [
        { method: 'GET', path: '/books?author=Octavia%20Butler&sort=year', expect: { status: 200, json: { data: [BOOK[1], BOOK[4], BOOK[2]], meta: { count: 3, limit: 10 } } } },
        { method: 'GET', path: '/books?sort=title&limit=2', expect: { status: 200, json: { data: [BOOK[4], BOOK[1]], meta: { count: 2, limit: 2 } } } },
      ] },
      { name: 'no matches is 200 with an empty list', deps: dbDeps(BOOKS_SQL), requests: [
        { method: 'GET', path: '/books?author=Nobody', expect: { status: 200, json: { data: [], meta: { count: 0, limit: 10 } } } },
      ] },
      { name: 'a bad limit is 400', deps: dbDeps(BOOKS_SQL), requests: [
        { method: 'GET', path: '/books?limit=0', expect: { status: 400, json: { error: { code: 'BAD_REQUEST', message: 'limit must be an integer from 1 to 50' } } } },
        { method: 'GET', path: '/books?limit=51', expect: { status: 400 } },
        { method: 'GET', path: '/books?limit=ten', expect: { status: 400 } },
      ] },
      { name: 'limit=1 and limit=50 are both allowed (the range is inclusive)', deps: dbDeps(BOOKS_SQL), requests: [
        { method: 'GET', path: '/books?limit=1', expect: { status: 200, json: { data: [BOOK[1]], meta: { count: 1, limit: 1 } } } },
        { method: 'GET', path: '/books?limit=50', expect: { status: 200, json: { data: [BOOK[1], BOOK[2], BOOK[3], BOOK[4], BOOK[5]], meta: { count: 5, limit: 50 } } } },
      ] },
      { name: 'with several problems, the first rule in the list decides the message', deps: dbDeps(BOOKS_SQL), requests: [
        { method: 'GET', path: '/books?author=a&author=b&sort=nope', expect: { status: 400, json: { error: { code: 'BAD_REQUEST', message: 'author must be a single value' } } } },
        { method: 'GET', path: '/books?sort=nope&limit=0', expect: { status: 400, json: { error: { code: 'BAD_REQUEST', message: 'sort must be one of id, title, year' } } } },
      ] },
      { name: 'sort outside the allowlist and a repeated author are 400', deps: dbDeps(BOOKS_SQL), requests: [
        { method: 'GET', path: '/books?sort=year%20DESC', expect: { status: 400, json: { error: { code: 'BAD_REQUEST', message: 'sort must be one of id, title, year' } } } },
        { method: 'GET', path: '/books?sort=author', expect: { status: 400 } },
        { method: 'GET', path: '/books?author=Octavia%20Butler&author=Dawn', expect: { status: 400, json: { error: { code: 'BAD_REQUEST', message: 'author must be a single value' } } } },
      ] },
      { name: 'GET /books/:id still works', deps: dbDeps(BOOKS_SQL), requests: [
        { method: 'GET', path: '/books/2', expect: { status: 200, json: { data: BOOK[2] } } },
        { method: 'GET', path: '/books/x', expect: { status: 400, json: BAD_ID } },
      ] },
    ],
    hints: [
      'Destructure `req.query` with defaults (`limit = \'10\'`), then check each value in turn and return a 400 at the first problem.',
      'Values go in as `?` parameters. The sort column cannot be a parameter, so check it with `SORTS.includes(sort)` and only then join it into the SQL text.',
      'Build `where` and `params` together: `\' WHERE author = ?\'` with `[author]`, or `\'\'` with `[]`, then `.all(...params, Number(limit))`.',
    ],
    explanation:
      'Query values arrive as strings, as arrays when repeated, or not at all, so each one is checked before use. Values are bound with `?`; the sort column is the one piece of SQL text that comes from the request, and it is safe only because it must equal an entry in a fixed allowlist. The most common wrong answer pastes `req.query.sort` straight into `ORDER BY`: `?sort=year DESC` then works by accident, and a crafted value runs whatever SQL the client sends. An empty result is still a successful answer to "which books match?", so it is a 200 with `[]`.',
  }),
];

// ---------------------------------------------------------------- crud-handlers
const TODOS_SQL = `CREATE TABLE todos (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
INSERT INTO todos (id, title, done, created_at) VALUES
  (1, 'Buy milk', 0, '2026-03-01T08:00:00.000Z'),
  (2, 'File taxes', 1, '2026-03-01T08:30:00.000Z');`;
const TODO1 = { id: 1, title: 'Buy milk', done: false, createdAt: '2026-03-01T08:00:00.000Z' };
const TODO2 = { id: 2, title: 'File taxes', done: true, createdAt: '2026-03-01T08:30:00.000Z' };
const TITLE_RULE = { error: { code: 'VALIDATION', message: 'title must be a non-empty string of at most 100 characters' } };

const TODO_CREATE_READ = code`
  import express from 'express';

  function toTodo(row) {
    return { id: row.id, title: row.title, done: row.done === 1, createdAt: row.created_at };
  }

  export function createApp(deps) {
    const app = express();
    app.use(express.json());
    const fail = (res, status, code, message) => res.status(status).json({ error: { code, message } });
    const getRow = deps.db.prepare('SELECT * FROM todos WHERE id = ?');
    const insert = deps.db.prepare('INSERT INTO todos (title, done, created_at) VALUES (?, 0, ?)');

    app.post('/todos', (req, res) => {
      const title = req.body?.title;
      if (typeof title !== 'string' || title.trim() === '' || title.trim().length > 100) {
        return fail(res, 422, 'VALIDATION', 'title must be a non-empty string of at most 100 characters');
      }
      const { lastInsertRowid } = insert.run(title.trim(), deps.now());
      const todo = toTodo(getRow.get(lastInsertRowid));
      res.status(201).location('/todos/' + todo.id).json({ data: todo });
    });

    app.get('/todos/:id', (req, res) => {
      if (!/^[1-9][0-9]*$/.test(req.params.id)) return fail(res, 400, 'BAD_REQUEST', 'id must be a positive integer');
      const row = getRow.get(Number(req.params.id));
      if (!row) return fail(res, 404, 'NOT_FOUND', 'todo ' + req.params.id + ' not found');
      res.json({ data: toTodo(row) });
    });

    return app;
  }
`;

const crud = [
  httpEx({
    slug: 'http-todo-create-read',
    title: 'Real Express: create with 201 and Location, then read',
    tier: 'core',
    skills: ['http-semantics', 'crud-validation'],
    prompt: code`
      The tests create this table in \`deps.db\` (with rows 1 and 2 already in it) and pass a fixed clock as \`deps.now\`:

      \`\`\`sql
      CREATE TABLE todos (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL,
                          done INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
      \`\`\`

      A todo in a response is \`{ "id", "title", "done", "createdAt" }\`, where \`done\` is a **boolean** (SQLite stores 0 or 1) and \`createdAt\` comes from \`created_at\`. Export \`createApp(deps)\` with:

      - \`POST /todos\` with a JSON body \`{ "title": string }\`. The title is trimmed and must then be 1 to 100 characters; otherwise **422** \`{ "error": { "code": "VALIDATION", "message": "title must be a non-empty string of at most 100 characters" } }\` and nothing is stored. Any other body fields (\`id\`, \`done\`, ...) are ignored. Success: insert with \`done = 0\` and \`created_at = deps.now()\`, answer **201** with a \`Location: /todos/<new id>\` header and \`{ "data": <todo> }\`.
      - \`GET /todos/:id\`: **200** \`{ "data": <todo> }\`; **404** \`{ "error": { "code": "NOT_FOUND", "message": "todo 42 not found" } }\`; an id that is not a positive integer is **400** with code \`BAD_REQUEST\` and message \`id must be a positive integer\`.
    `,
    starter: code`
      import express from 'express';

      export function createApp(deps) {
        const app = express();
        app.use(express.json());

        app.post('/todos', (req, res) => {
          // your code here
          res.status(501).json({ error: { code: 'NOT_IMPLEMENTED', message: 'todo' } });
        });

        app.get('/todos/:id', (req, res) => {
          // your code here
          res.status(501).json({ error: { code: 'NOT_IMPLEMENTED', message: 'todo' } });
        });

        return app;
      }
    `,
    solution: TODO_CREATE_READ,
    tests: [
      { name: 'POST /todos answers 201 with Location and the stored todo', deps: dbDeps(TODOS_SQL), requests: [
        { method: 'POST', path: '/todos', json: { title: '  Write docs  ' }, expect: { status: 201, headers: { location: '/todos/3', 'content-type': JSON_TYPE }, json: { data: { id: 3, title: 'Write docs', done: false, createdAt: NOW } } } },
        { method: 'GET', path: '/todos/3', expect: { status: 200, json: { data: { id: 3, title: 'Write docs', done: false, createdAt: NOW } } } },
      ] },
      { name: 'GET /todos/:id returns done as a boolean', deps: dbDeps(TODOS_SQL), requests: [
        { method: 'GET', path: '/todos/1', expect: { status: 200, json: { data: TODO1 } } },
        { method: 'GET', path: '/todos/2', expect: { status: 200, json: { data: TODO2 } } },
      ] },
      { name: 'invalid titles are 422 and nothing is stored', code: open(TODOS_SQL) + '\n' + code`
        for (const body of [{}, { title: '   ' }, { title: 42 }, { title: 'x'.repeat(101) }]) {
          const res = await client.post('/todos', { json: body });
          assert.equal(res.status, 422, 'POST ' + JSON.stringify(body).slice(0, 40) + ' status');
          assert.deepStrictEqual(res.json, ${JSON.stringify(TITLE_RULE)});
        }
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM todos').get().n, 2, 'no rows were inserted');
        await client.close();
      ` },
      { name: 'the client cannot choose id or done', deps: dbDeps(TODOS_SQL), requests: [
        { method: 'POST', path: '/todos', json: { title: 'Sneaky', id: 99, done: true }, expect: { status: 201, headers: { location: '/todos/3' }, json: { data: { id: 3, title: 'Sneaky', done: false, createdAt: NOW } } } },
      ] },
      { name: 'a title of exactly 100 characters (after trimming) is allowed', deps: dbDeps(TODOS_SQL), requests: [
        { method: 'POST', path: '/todos', json: { title: ' ' + 'x'.repeat(100) + ' ' }, expect: { status: 201, json: { data: { id: 3, title: 'x'.repeat(100), done: false, createdAt: NOW } } } },
      ] },
      { name: 'missing and malformed ids', deps: dbDeps(TODOS_SQL), requests: [
        { method: 'GET', path: '/todos/42', expect: { status: 404, json: { error: { code: 'NOT_FOUND', message: 'todo 42 not found' } } } },
        { method: 'GET', path: '/todos/one', expect: { status: 400, json: BAD_ID } },
      ] },
    ],
    hints: [
      'Validate, insert with bound parameters, read the row back, and answer with what was stored.',
      '`insert.run(...)` returns `{ lastInsertRowid }`. `res.location(url)` sets the `Location` header and returns `res`, so it chains like `status`.',
      'A small `toTodo(row)` that maps `done: row.done === 1` and `createdAt: row.created_at` keeps both routes consistent.',
    ],
    explanation:
      'A create answers **201 Created** with a `Location` header naming the new resource, and with the record as the database stored it: the server chose the id, the timestamp and `done`, and trimmed the title. Reading the row back after the insert guarantees the response matches what a later `GET` returns. The most common wrong answer returns `res.json(req.body)` or a hand-built object with status 200: the client then sees no `Location`, a `done` it may have set itself, and an untrimmed title. Returning the raw row is the other frequent slip: `done: 0` is not `false`, and `created_at` is not the field the API promised.',
  }),
  httpEx({
    slug: 'http-todo-update-delete',
    title: 'Real Express: PATCH that keeps omitted fields, DELETE with 204',
    tier: 'core',
    skills: ['http-semantics', 'crud-validation'],
    prompt: code`
      Start from your create/read app (the starter has it; keep both routes working). Add:

      - \`PATCH /todos/:id\` with a JSON body that may contain \`title\` and/or \`done\`. Fields that are not in the body keep their stored values.
        - Neither field present → **422** \`VALIDATION\` with message \`provide title or done\`.
        - \`title\` present: same rule and message as on create (trimmed, 1 to 100 characters).
        - \`done\` present but not a boolean (\`"true"\`, \`1\`) → **422** \`VALIDATION\` with message \`done must be a boolean\`.
        - Check the rules in this order and answer with the first one that fails. Validate everything before writing anything. Unknown id → **404** as in \`GET\`. Success → **200** \`{ "data": <updated todo> }\`.
      - \`DELETE /todos/:id\`: **204** with no body; an unknown id (including a second delete) → **404**.

      Bad ids are **400** \`BAD_REQUEST\` on both routes, as in \`GET\`.
    `,
    starter: TODO_CREATE_READ,
    solution: code`
      import express from 'express';

      function toTodo(row) {
        return { id: row.id, title: row.title, done: row.done === 1, createdAt: row.created_at };
      }

      const TITLE_RULE = 'title must be a non-empty string of at most 100 characters';
      const validTitle = (t) => typeof t === 'string' && t.trim() !== '' && t.trim().length <= 100;

      export function createApp(deps) {
        const app = express();
        app.use(express.json());
        const fail = (res, status, code, message) => res.status(status).json({ error: { code, message } });
        const getRow = deps.db.prepare('SELECT * FROM todos WHERE id = ?');

        // Shared by the :id routes: answers 400/404 and returns null, or returns the row.
        function load(req, res) {
          if (!/^[1-9][0-9]*$/.test(req.params.id)) { fail(res, 400, 'BAD_REQUEST', 'id must be a positive integer'); return null; }
          const row = getRow.get(Number(req.params.id));
          if (!row) { fail(res, 404, 'NOT_FOUND', 'todo ' + req.params.id + ' not found'); return null; }
          return row;
        }

        app.post('/todos', (req, res) => {
          const title = req.body?.title;
          if (!validTitle(title)) return fail(res, 422, 'VALIDATION', TITLE_RULE);
          const { lastInsertRowid } = deps.db.prepare('INSERT INTO todos (title, done, created_at) VALUES (?, 0, ?)').run(title.trim(), deps.now());
          const todo = toTodo(getRow.get(lastInsertRowid));
          res.status(201).location('/todos/' + todo.id).json({ data: todo });
        });

        app.get('/todos/:id', (req, res) => {
          const row = load(req, res);
          if (row) res.json({ data: toTodo(row) });
        });

        app.patch('/todos/:id', (req, res) => {
          const row = load(req, res);
          if (!row) return;
          const body = req.body ?? {};
          if (body.title === undefined && body.done === undefined) return fail(res, 422, 'VALIDATION', 'provide title or done');
          if (body.title !== undefined && !validTitle(body.title)) return fail(res, 422, 'VALIDATION', TITLE_RULE);
          if (body.done !== undefined && typeof body.done !== 'boolean') return fail(res, 422, 'VALIDATION', 'done must be a boolean');
          const title = body.title === undefined ? row.title : body.title.trim();
          const done = body.done === undefined ? row.done : body.done ? 1 : 0;
          deps.db.prepare('UPDATE todos SET title = ?, done = ? WHERE id = ?').run(title, done, row.id);
          res.json({ data: toTodo(getRow.get(row.id)) });
        });

        app.delete('/todos/:id', (req, res) => {
          const row = load(req, res);
          if (!row) return;
          deps.db.prepare('DELETE FROM todos WHERE id = ?').run(row.id);
          res.status(204).end();
        });

        return app;
      }
    `,
    tests: [
      { name: 'PATCH { done } keeps the title', deps: dbDeps(TODOS_SQL), requests: [
        { method: 'PATCH', path: '/todos/1', json: { done: true }, expect: { status: 200, json: { data: { ...TODO1, done: true } } } },
        { method: 'GET', path: '/todos/1', expect: { status: 200, json: { data: { ...TODO1, done: true } } } },
      ] },
      { name: 'PATCH { title } keeps done and trims', deps: dbDeps(TODOS_SQL), requests: [
        { method: 'PATCH', path: '/todos/2', json: { title: ' Taxes filed ' }, expect: { status: 200, json: { data: { ...TODO2, title: 'Taxes filed' } } } },
        { method: 'PATCH', path: '/todos/2', json: { done: false }, expect: { status: 200, json: { data: { ...TODO2, title: 'Taxes filed', done: false } } } },
        { method: 'PATCH', path: '/todos/2', json: { title: 'y'.repeat(100) }, expect: { status: 200, json: { data: { ...TODO2, title: 'y'.repeat(100), done: false } } } },
      ] },
      { name: 'invalid patches are 422 and change nothing', code: open(TODOS_SQL) + '\n' + code`
        const cases = [
          [{}, 'provide title or done'],
          [{ title: '' }, 'title must be a non-empty string of at most 100 characters'],
          [{ done: 'true' }, 'done must be a boolean'],
          [{ title: 'Valid title', done: 1 }, 'done must be a boolean'],
          [{ title: '   ', done: 'yes' }, 'title must be a non-empty string of at most 100 characters'],
          [{ title: 'x'.repeat(101) }, 'title must be a non-empty string of at most 100 characters'],
        ];
        for (const [body, message] of cases) {
          const res = await client.patch('/todos/1', { json: body });
          assert.equal(res.status, 422, 'PATCH ' + JSON.stringify(body) + ' status');
          assert.deepStrictEqual(res.json, { error: { code: 'VALIDATION', message } });
        }
        const row = { ...db.prepare('SELECT title, done FROM todos WHERE id = 1').get() };
        assert.deepStrictEqual(row, { title: 'Buy milk', done: 0 }, 'validate everything before writing');
        await client.close();
      ` },
      { name: 'DELETE answers 204, then the todo is gone', code: open(TODOS_SQL) + '\n' + code`
        const res = await client.delete('/todos/2', { timeout: 1500 });
        assert.equal(res.status, 204);
        assert.equal(res.text, '');
        assert.equal((await client.get('/todos/2')).status, 404, 'GET after DELETE');
        const again = await client.delete('/todos/2');
        assert.equal(again.status, 404, 'a second DELETE');
        assert.deepStrictEqual(again.json, { error: { code: 'NOT_FOUND', message: 'todo 2 not found' } });
        await client.close();
      ` },
      { name: 'unknown and malformed ids on PATCH and DELETE', deps: dbDeps(TODOS_SQL), requests: [
        { method: 'PATCH', path: '/todos/9', json: { done: true }, expect: { status: 404 } },
        { method: 'PATCH', path: '/todos/x', json: { done: true }, expect: { status: 400, json: BAD_ID } },
        { method: 'DELETE', path: '/todos/0', expect: { status: 400, json: BAD_ID } },
      ] },
      { name: 'create and read still work', deps: dbDeps(TODOS_SQL), requests: [
        { method: 'POST', path: '/todos', json: { title: 'New' }, expect: { status: 201, headers: { location: '/todos/3' } } },
        { method: 'GET', path: '/todos/2', expect: { status: 200, json: { data: TODO2 } } },
      ] },
    ],
    hints: [
      'Load the row first (400/404), validate the whole body, then merge: each field is the body value if present, else the stored value.',
      'Check presence with `body.done !== undefined`, not truthiness: `{ "done": false }` is a real update.',
      'Write once: `UPDATE todos SET title = ?, done = ? WHERE id = ?` with the merged values. For DELETE, `res.status(204).end()`.',
    ],
    explanation:
      'PATCH is a partial update: the stored row is the starting point and only the fields the client sent replace it. Validating every field before the single `UPDATE` means a request that is half valid changes nothing. The most common wrong answer writes `UPDATE ... SET title = ?, done = ?` straight from `req.body`: a `{ "done": true }` patch then binds `undefined` for the title, which fails the `NOT NULL` constraint (a 500) or, with a default, wipes it. The second most common checks `if (body.done)`, which ignores `false`. DELETE answers 204 with `end()`; a second DELETE is a 404, and that is still idempotent because the server state is the same.',
  }),
];

// ---------------------------------------------------------------- error-responses
const ITEMS_SQL = `CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT NOT NULL, stock INTEGER NOT NULL);
INSERT INTO items (id, name, stock) VALUES (1, 'Desk lamp', 3), (2, 'Chair', 0);`;
const INTERNAL = { error: { code: 'INTERNAL', message: 'internal server error' } };
/** Boundary checks for the given reserve route, so "do not change the routes" is actually enforced. */
const STOCK_BOUNDARIES = (extra) => ({ name: 'reserve boundaries: all of the stock is fine, and qty is checked before stock', deps: dbDeps(ITEMS_SQL, extra), requests: [
  { method: 'POST', path: '/items/1/reserve', json: { qty: 1 }, expect: { status: 200, json: { data: { id: 1, name: 'Desk lamp', stock: 2 } } } },
  { method: 'POST', path: '/items/1/reserve', json: { qty: 2 }, expect: { status: 200, json: { data: { id: 1, name: 'Desk lamp', stock: 0 } } } },
  { method: 'POST', path: '/items/2/reserve', json: { qty: 0 }, expect: { status: 422, json: { error: { code: 'VALIDATION', message: 'qty must be a positive integer' } } } },
  // 1.5 is both invalid and more than the stock of 0: the validation error must win.
  { method: 'POST', path: '/items/2/reserve', json: { qty: 1.5 }, expect: { status: 422, json: { error: { code: 'VALIDATION', message: 'qty must be a positive integer' } } } },
] });
/** Raw-test opening for the error lessons: collects deps.logError calls and ignores leaked rejections. */
const openErrors = (extra = '') =>
  "process.on('unhandledRejection', () => {});\nconst logged = [];\n" + open(ITEMS_SQL, 'logError: (err) => logged.push(err)' + (extra ? ', ' + extra : ''));

const ITEM_ROUTES = code`
  const find = deps.db.prepare('SELECT id, name, stock FROM items WHERE id = ?');
  const mustFind = (id) => {
    const item = find.get(Number(id));
    if (!item) throw new HttpError(404, 'NOT_FOUND', 'item ' + id + ' not found');
    return item;
  };

  app.get('/items/:id', (req, res) => {
    res.json({ data: mustFind(req.params.id) });
  });

  app.post('/items/:id/reserve', (req, res) => {
    const item = mustFind(req.params.id);
    const qty = req.body?.qty;
    if (!Number.isInteger(qty) || qty < 1) throw new HttpError(422, 'VALIDATION', 'qty must be a positive integer');
    if (qty > item.stock) throw new HttpError(409, 'CONFLICT', 'only ' + item.stock + ' in stock');
    deps.db.prepare('UPDATE items SET stock = stock - ? WHERE id = ?').run(qty, item.id);
    res.json({ data: find.get(item.id) });
  });

  app.get('/report', (req, res) => {
    // A bug: the table does not exist. The error handler must not leak this message.
    res.json({ data: deps.db.prepare('SELECT * FROM sales_report').all() });
  });
`;
const indent = (text, pad = '  ') => text.split('\n').map((l) => (l ? pad + l : l)).join('\n');
const HTTP_ERROR_CLASS = code`
  export class HttpError extends Error {
    constructor(status, code, message) {
      super(message);
      this.status = status;
      this.code = code;
    }
  }
`;
const ERROR_HANDLER = code`
  app.use((req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'no route for ' + req.method + ' ' + req.originalUrl } });
  });

  app.use((err, req, res, next) => {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: { code: err.code, message: err.message } });
    }
    deps.logError(err);
    res.status(500).json({ error: { code: 'INTERNAL', message: 'internal server error' } });
  });
`;
const ERRORS_SOLUTION = [
  "import express from 'express';",
  '',
  HTTP_ERROR_CLASS,
  '',
  'export function createApp(deps) {',
  '  const app = express();',
  '  app.use(express.json());',
  '',
  indent(ITEM_ROUTES),
  '',
  indent(ERROR_HANDLER),
  '',
  '  return app;',
  '}',
].join('\n');

const errorResponses = [
  httpEx({
    slug: 'http-error-middleware',
    title: 'Real Express: one error handler for every route',
    tier: 'core',
    skills: ['error-contracts', 'error-handling'],
    prompt: code`
      The starter is a small inventory API whose routes \`throw new HttpError(status, code, message)\` when something is wrong, and one route (\`GET /report\`) that has a real bug. There is no error handling yet, so Express answers with its default HTML pages. Add, after the routes:

      1. A catch-all for unknown routes (any method): **404** \`{ "error": { "code": "NOT_FOUND", "message": "no route for GET /nope" } }\` using the method and \`req.originalUrl\`.
      2. One error-handling middleware:
         - an \`HttpError\` → its \`status\` and \`{ "error": { "code", "message" } }\` from the error;
         - anything else → call \`deps.logError(err)\` once and answer **500** \`{ "error": { "code": "INTERNAL", "message": "internal server error" } }\`. The original message must not reach the client.

      Every error response is JSON. Do not change the routes.
    `,
    starter: [
      "import express from 'express';",
      '',
      HTTP_ERROR_CLASS,
      '',
      'export function createApp(deps) {',
      '  const app = express();',
      '  app.use(express.json());',
      '',
      indent(ITEM_ROUTES),
      '',
      '  // your code here: a JSON 404 for unknown routes, then the error-handling middleware',
      '',
      '  return app;',
      '}',
    ].join('\n'),
    solution: ERRORS_SOLUTION,
    tests: [
      { name: 'routes that succeed are unchanged', deps: dbDeps(ITEMS_SQL, 'logError: () => {}'), requests: [
        { method: 'GET', path: '/items/1', expect: { status: 200, json: { data: { id: 1, name: 'Desk lamp', stock: 3 } } } },
        { method: 'POST', path: '/items/1/reserve', json: { qty: 2 }, expect: { status: 200, json: { data: { id: 1, name: 'Desk lamp', stock: 1 } } } },
      ] },
      { name: 'a thrown HttpError becomes its status and JSON body', deps: dbDeps(ITEMS_SQL, 'logError: () => {}'), requests: [
        { method: 'GET', path: '/items/9', expect: { status: 404, headers: { 'content-type': JSON_TYPE }, json: { error: { code: 'NOT_FOUND', message: 'item 9 not found' } } } },
        { method: 'POST', path: '/items/1/reserve', json: { qty: 0 }, expect: { status: 422, json: { error: { code: 'VALIDATION', message: 'qty must be a positive integer' } } } },
        { method: 'POST', path: '/items/1/reserve', json: { qty: 5 }, expect: { status: 409, json: { error: { code: 'CONFLICT', message: 'only 3 in stock' } } } },
      ] },
      { name: 'an unexpected error is a generic 500 and is logged', code: openErrors() + '\n' + code`
        const res = await client.get('/report');
        assert.equal(res.status, 500);
        assert.deepStrictEqual(res.json, ${JSON.stringify(INTERNAL)});
        assert.ok(!res.text.includes('sales_report'), 'the database error message leaked to the client');
        assert.equal(logged.length, 1, 'call deps.logError(err) once');
        assert.match(String(logged[0]?.message), /sales_report/, 'log the original error');
        await client.close();
      ` },
      { name: 'unknown routes are a JSON 404 naming the method and path', deps: dbDeps(ITEMS_SQL, 'logError: () => {}'), requests: [
        { method: 'GET', path: '/nope', expect: { status: 404, json: { error: { code: 'NOT_FOUND', message: 'no route for GET /nope' } } } },
        { method: 'DELETE', path: '/items/1', expect: { status: 404, json: { error: { code: 'NOT_FOUND', message: 'no route for DELETE /items/1' } } } },
      ] },
      STOCK_BOUNDARIES('logError: () => {}'),
      { name: 'expected errors are not logged as failures', code: openErrors() + '\n' + code`
        await client.get('/items/9');
        await client.post('/items/2/reserve', { json: { qty: 1 } });
        assert.equal(logged.length, 0, 'an HttpError is an expected answer, not a server fault');
        await client.close();
      ` },
    ],
    hints: [
      'Express runs middleware in registration order. The 404 catch-all and the error handler go after every route.',
      'Express recognises an error handler by its four parameters: `(err, req, res, next)`. With three it is an ordinary middleware.',
      '`if (err instanceof HttpError) return res.status(err.status).json({ error: { code: err.code, message: err.message } });` then log and send the 500.',
    ],
    explanation:
      'When a route throws, Express skips ordinary middleware and calls the next function that takes four arguments. That handler is the one place where domain errors become HTTP: an `HttpError` already carries its status and code, and anything else is a bug, so it is logged with full detail and answered with a generic 500. A plain `app.use((req, res) => ...)` after the routes catches requests no route matched. The most common wrong answer writes the error handler with three parameters, `(err, req, res)`. Express then treats it as normal middleware: thrown errors skip it and still get the default HTML 500, and unknown routes run it with `err` bound to the request. The second most common registers the handlers before the routes, where nothing has failed yet.',
  }),
  httpEx({
    slug: 'http-async-and-bad-json',
    title: 'Real Express: async errors and malformed JSON',
    tier: 'core',
    skills: ['error-contracts', 'async-control-flow'],
    prompt: code`
      The starter is your error-handling app plus a new async route, \`GET /items/:id/price\`, that awaits \`deps.prices.lookup(id)\`. Two problems remain:

      1. **Async errors.** This course runs Express 4, which does not catch a rejected promise from an async handler. When the lookup fails (or the item is missing) the request hangs. Make every rejection reach your error handler, so an \`HttpError\` gets its own status and anything else is a logged 500. A small wrapper such as \`asyncHandler(fn)\` that calls \`next(err)\` on rejection is the usual fix. (Express 5 forwards a rejected promise to the error handler by itself, so new Express 5 apps drop the wrapper; most running Express 4 codebases still have one, and the grader here runs Express 4.)
      2. **Malformed JSON.** A request body that is not valid JSON makes \`express.json()\` call \`next(err)\` with \`err.type === 'entity.parse.failed'\`. Answer it with **400** \`{ "error": { "code": "BAD_JSON", "message": "request body is not valid JSON" } }\`, without logging it.

      Keep every earlier behaviour: the JSON 404 for unknown routes, \`HttpError\` responses, and the generic logged 500.
    `,
    starter: [
      "import express from 'express';",
      '',
      HTTP_ERROR_CLASS,
      '',
      'export function createApp(deps) {',
      '  const app = express();',
      '  app.use(express.json());',
      '',
      indent(ITEM_ROUTES),
      '',
      "  app.get('/items/:id/price', async (req, res) => {",
      '    const item = mustFind(req.params.id);',
      '    const price = await deps.prices.lookup(item.id);',
      '    res.json({ data: { id: item.id, price } });',
      '  });',
      '',
      indent(ERROR_HANDLER),
      '',
      '  return app;',
      '}',
    ].join('\n'),
    solution: [
      "import express from 'express';",
      '',
      HTTP_ERROR_CLASS,
      '',
      '// Express 4 ignores the promise an async handler returns; pass its rejection to next().',
      'const asyncHandler = (fn) => (req, res, next) => {',
      '  Promise.resolve().then(() => fn(req, res, next)).catch(next);',
      '};',
      '',
      'export function createApp(deps) {',
      '  const app = express();',
      '  app.use(express.json());',
      '',
      indent(ITEM_ROUTES),
      '',
      "  app.get('/items/:id/price', asyncHandler(async (req, res) => {",
      '    const item = mustFind(req.params.id);',
      '    const price = await deps.prices.lookup(item.id);',
      '    res.json({ data: { id: item.id, price } });',
      '  }));',
      '',
      indent(ERROR_HANDLER.replace(
        '  if (err instanceof HttpError) {',
        "  if (err.type === 'entity.parse.failed') {\n    return res.status(400).json({ error: { code: 'BAD_JSON', message: 'request body is not valid JSON' } });\n  }\n  if (err instanceof HttpError) {",
      )),
      '',
      '  return app;',
      '}',
    ].join('\n'),
    tests: [
      { name: 'the async route still answers on success', deps: dbDeps(ITEMS_SQL, 'logError: () => {}, prices: { lookup: async (id) => (id === 1 ? 450 : 1299) }'), requests: [
        { method: 'GET', path: '/items/1/price', expect: { status: 200, json: { data: { id: 1, price: 450 } } } },
        { method: 'GET', path: '/items/2/price', expect: { status: 200, json: { data: { id: 2, price: 1299 } } } },
      ] },
      { name: 'a missing item on the async route is a 404, not a hang', code: openErrors("prices: { lookup: async () => 1 }") + '\n' + code`
        const res = await client.get('/items/9/price', { timeout: 1000 });
        assert.equal(res.status, 404);
        assert.deepStrictEqual(res.json, { error: { code: 'NOT_FOUND', message: 'item 9 not found' } });
        await client.close();
      ` },
      { name: 'a rejected HttpError keeps its status', code: openErrors("prices: { lookup: async () => { throw new mod.HttpError(503, 'UNAVAILABLE', 'price service is down'); } }") + '\n' + code`
        const res = await client.get('/items/1/price', { timeout: 1000 });
        assert.equal(res.status, 503);
        assert.deepStrictEqual(res.json, { error: { code: 'UNAVAILABLE', message: 'price service is down' } });
        await client.close();
      ` },
      { name: 'any other rejection is a logged, generic 500', code: openErrors("prices: { lookup: async () => { throw new Error('ECONNREFUSED 10.0.0.7:8080'); } }") + '\n' + code`
        const res = await client.get('/items/1/price', { timeout: 1000 });
        assert.equal(res.status, 500);
        assert.deepStrictEqual(res.json, ${JSON.stringify(INTERNAL)});
        assert.ok(!res.text.includes('10.0.0.7'), 'the internal address leaked');
        assert.equal(logged.length, 1, 'log the error once');
        await client.close();
      ` },
      { name: 'malformed JSON is a 400 BAD_JSON and is not logged', code: openErrors("prices: { lookup: async () => 1 }") + '\n' + code`
        const res = await client.post('/items/1/reserve', { body: '{"qty": 1,', headers: { 'content-type': 'application/json' } });
        assert.equal(res.status, 400);
        assert.deepStrictEqual(res.json, { error: { code: 'BAD_JSON', message: 'request body is not valid JSON' } });
        assert.equal(logged.length, 0, 'a client mistake is not a server fault');
        await client.close();
      ` },
      STOCK_BOUNDARIES('logError: () => {}, prices: { lookup: async () => 1 }'),
      { name: 'earlier error behaviour is kept', code: openErrors("prices: { lookup: async () => 1 }") + '\n' + code`
        assert.deepStrictEqual((await client.get('/nope')).json, { error: { code: 'NOT_FOUND', message: 'no route for GET /nope' } });
        const conflict = await client.post('/items/2/reserve', { json: { qty: 1 } });
        assert.equal(conflict.status, 409);
        const report = await client.get('/report');
        assert.deepStrictEqual([report.status, report.json], [500, ${JSON.stringify(INTERNAL)}]);
        await client.close();
      ` },
    ],
    hints: [
      'An async function never throws at the caller; it returns a rejected promise. Something has to catch that promise and hand the error to `next`.',
      'Write `asyncHandler(fn)` returning `(req, res, next) => ...` that runs `fn` and attaches `.catch(next)`. Wrap the async route with it.',
      'In the error handler, check `err.type === \'entity.parse.failed\'` first and answer the 400 before the `HttpError` and 500 branches.',
    ],
    explanation:
      'Express 4 calls a handler and ignores what it returns, so a rejected promise from an `async` handler never reaches the error middleware: no response is sent and Node reports an unhandled rejection. Wrapping the handler so the promise\'s rejection goes to `next(err)` routes it through the same error handler as a synchronous `throw`. (Express 5 does this itself.) The body parser reports bad JSON as an error with `type: \'entity.parse.failed\'` and `status: 400`; mapping it to a 400 keeps a client mistake from being logged or answered as a server fault. The most common wrong answer wraps the `await` in `try/catch` and answers 500 for everything, which loses the `HttpError` status (the 404 and 503 here) and duplicates the error contract in every route.',
  }),
];

// ---------------------------------------------------------------- middleware-chain
/** Raw-test opening for the middleware lessons: ids req-1, req-2, ... and a log array. */
const openChain = (extra = '') => code`
  assert.equal(typeof mod.createApp, 'function', 'export a function named createApp');
  let n = 0;
  const log = [];
  const flags = { maintenance: false };
  const deps = { nextId: () => 'req-' + (++n), log, flags, now: () => ${JSON.stringify(NOW)}${extra ? ', ' + extra : ''} };
  const client = await http.listen(await mod.createApp(deps));
  // 'finish' fires when the response is handed to the OS; give it a moment before reading the log.
  const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
`;

const CHAIN_ROUTES = code`
  app.get('/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  app.post('/notes', (req, res) => {
    const text = req.body?.text;
    if (typeof text !== 'string' || text.trim() === '') {
      return res.status(422).json({ error: { code: 'VALIDATION', message: 'text is required' } });
    }
    const note = { id: notes.length + 1, text: text.trim() };
    notes.push(note);
    res.status(201).json({ data: note });
  });
`;
const REQUEST_LOG = code`
  // Runs first for every request: one id per request, and a log line once the status is final.
  app.use((req, res, next) => {
    const id = deps.nextId();
    res.set('X-Request-Id', id);
    res.on('finish', () => {
      deps.log.push(req.method + ' ' + req.path + ' ' + res.statusCode + ' ' + id);
    });
    next();
  });
`;
const CHAIN_SOLUTION = [
  "import express from 'express';",
  '',
  'export function createApp(deps) {',
  '  const app = express();',
  '  const notes = [];',
  '',
  indent(REQUEST_LOG),
  '',
  '  app.use(express.json());',
  '',
  indent(CHAIN_ROUTES),
  '',
  '  return app;',
  '}',
].join('\n');

const middlewareChain = [
  httpEx({
    slug: 'http-request-id-and-log',
    title: 'Real Express: request ids and an access log',
    tier: 'core',
    skills: ['higher-order-functions', 'observability'],
    prompt: code`
      The starter has two routes, \`GET /health\` and \`POST /notes\`. Add one app-level middleware so that:

      - **every** response, including Express's own 404 for unknown paths, carries an \`X-Request-Id\` header whose value is \`deps.nextId()\`, called once per request;
      - after each response is sent, one line is pushed to the array \`deps.log\`: \`"<METHOD> <path> <status> <id>"\`, for example \`"POST /notes 201 req-3"\`. Use \`req.path\` (no query string) and the **final** status code.

      Do not change the routes.
    `,
    starter: [
      "import express from 'express';",
      '',
      'export function createApp(deps) {',
      '  const app = express();',
      '  const notes = [];',
      '  app.use(express.json());',
      '',
      '  // your middleware here',
      '',
      indent(CHAIN_ROUTES),
      '',
      '  return app;',
      '}',
    ].join('\n'),
    solution: CHAIN_SOLUTION,
    tests: [
      { name: 'each response gets its own X-Request-Id', code: openChain() + '\n' + code`
        const a = await client.get('/health');
        const b = await client.post('/notes', { json: { text: 'hi' } });
        assert.deepStrictEqual([a.headers['x-request-id'], b.headers['x-request-id']], ['req-1', 'req-2']);
        assert.equal(b.status, 201);
        await client.close();
      ` },
      { name: 'unknown paths get an id too', code: openChain() + '\n' + code`
        const res = await client.get('/nope');
        assert.equal(res.status, 404);
        assert.equal(res.headers['x-request-id'], 'req-1', 'every response needs the header, including the default 404');
        await client.close();
      ` },
      { name: 'the log records the final status of each request', code: openChain() + '\n' + code`
        await client.get('/health?verbose=1');
        await client.post('/notes', { json: {} });
        await client.post('/notes', { json: { text: 'Buy milk' } });
        await client.get('/nope');
        await settle();
        assert.deepStrictEqual(log, ['GET /health 200 req-1', 'POST /notes 422 req-2', 'POST /notes 201 req-3', 'GET /nope 404 req-4']);
        await client.close();
      ` },
      { name: 'nextId is called once per request', code: openChain() + '\n' + code`
        await client.get('/health');
        await client.get('/health');
        await settle();
        assert.equal(n, 2, 'deps.nextId() should run exactly once per request');
        await client.close();
      ` },
    ],
    hints: [
      'An `app.use((req, res, next) => { ... })` registered before the routes runs for every request, matched or not.',
      'The status is not known when your middleware runs; it is known when the response finishes. `res.on(\'finish\', ...)` runs then.',
      'Inside the middleware: take the id, `res.set(\'X-Request-Id\', id)`, register the `finish` listener that pushes the line, then call `next()`.',
    ],
    explanation:
      'Middleware registered with `app.use` before the routes runs on the way in for every request, so it can stamp a header that every response carries, including the default 404. The log line needs the final status, which only exists after a route (or the 404 handler) has answered; the response\'s `finish` event fires at that point, with `res.statusCode` set. The most common wrong answer pushes the log line before calling `next()`: every line then says 200, because that is the default status before any route runs. Placing the middleware after the routes is the other frequent slip; a route that answers never calls `next`, so the middleware runs only for unknown paths.',
  }),
  httpEx({
    slug: 'http-maintenance-gate',
    title: 'Real Express: a maintenance gate in the right place',
    tier: 'core',
    skills: ['higher-order-functions', 'http-semantics'],
    prompt: code`
      Start from your request-id app (the starter has it). Add a maintenance gate driven by \`deps.flags.maintenance\`, read on every request (the tests flip it while the server runs):

      - While it is \`true\`, every request except \`GET /health\` answers **503** \`{ "error": { "code": "MAINTENANCE", "message": "down for maintenance" } }\` with the header \`Retry-After: 120\`. That includes requests whose body is not valid JSON: the gate answers before the body is parsed.
      - \`GET /health\` keeps answering 200 during maintenance (load balancers call it).
      - Blocked requests still get an \`X-Request-Id\` and a log line.
      - While it is \`false\`, everything behaves as before.

      The order you register middleware in is the whole exercise.
    `,
    starter: CHAIN_SOLUTION,
    solution: [
      "import express from 'express';",
      '',
      'export function createApp(deps) {',
      '  const app = express();',
      '  const notes = [];',
      '',
      indent(REQUEST_LOG),
      '',
      "  app.get('/health', (req, res) => {",
      "    res.json({ status: 'ok' });",
      '  });',
      '',
      '  // Before the body parser, so a blocked request is never parsed.',
      '  app.use((req, res, next) => {',
      '    if (!deps.flags.maintenance) return next();',
      "    res.set('Retry-After', '120');",
      "    res.status(503).json({ error: { code: 'MAINTENANCE', message: 'down for maintenance' } });",
      '  });',
      '',
      '  app.use(express.json());',
      '',
      indent(CHAIN_ROUTES.slice(CHAIN_ROUTES.indexOf("app.post('/notes'"))),
      '',
      '  return app;',
      '}',
    ].join('\n'),
    tests: [
      { name: 'during maintenance requests get 503 with Retry-After', code: openChain() + '\n' + code`
        flags.maintenance = true;
        const res = await client.post('/notes', { json: { text: 'blocked' } });
        assert.equal(res.status, 503);
        assert.equal(res.headers['retry-after'], '120');
        assert.deepStrictEqual(res.json, { error: { code: 'MAINTENANCE', message: 'down for maintenance' } });
        assert.equal((await client.get('/nope')).status, 503, 'unknown paths are blocked too');
        await client.close();
      ` },
      { name: 'GET /health stays up during maintenance', code: openChain() + '\n' + code`
        flags.maintenance = true;
        const res = await client.get('/health');
        assert.equal(res.status, 200);
        assert.deepStrictEqual(res.json, { status: 'ok' });
        await client.close();
      ` },
      { name: 'the gate answers before the body is parsed', code: openChain() + '\n' + code`
        flags.maintenance = true;
        const res = await client.post('/notes', { body: '{"text": ', headers: { 'content-type': 'application/json' } });
        assert.equal(res.status, 503, 'a malformed body during maintenance should get the 503, not a parse error');
        await client.close();
      ` },
      { name: 'blocked requests are stamped and logged; the flag is read per request', code: openChain() + '\n' + code`
        flags.maintenance = true;
        const blocked = await client.post('/notes', { json: { text: 'first' } });
        flags.maintenance = false;
        const created = await client.post('/notes', { json: { text: 'second' } });
        await settle();
        assert.equal(blocked.headers['x-request-id'], 'req-1');
        assert.equal(created.status, 201);
        assert.deepStrictEqual(created.json, { data: { id: 1, text: 'second' } }, 'the blocked request must not have created a note');
        assert.deepStrictEqual(log, ['POST /notes 503 req-1', 'POST /notes 201 req-2']);
        await client.close();
      ` },
      { name: 'with the flag off, earlier behaviour is unchanged', code: openChain() + '\n' + code`
        assert.equal((await client.post('/notes', { json: {} })).status, 422);
        const missing = await client.get('/nope');
        assert.deepStrictEqual([missing.status, missing.headers['x-request-id']], [404, 'req-2']);
        await client.close();
      ` },
    ],
    hints: [
      'Draw the chain: request id and log, then what? Which piece must see `/health` first, and which must run before `express.json()`?',
      'A gate is a middleware that either calls `next()` or answers and stops. Read `deps.flags.maintenance` inside it, not when the app is created.',
      'Order: request-id middleware, `app.get(\'/health\', ...)`, the gate, `app.use(express.json())`, then `POST /notes`.',
    ],
    explanation:
      'Express runs middleware and routes in the order they were registered, and any of them can end the chain by answering. Putting the request-id middleware first means even blocked requests are stamped and logged. Registering `GET /health` before the gate lets it answer without ever reaching the gate, and putting the gate before `express.json()` means a blocked request is rejected before its body is read, so a malformed body cannot turn the 503 into a 400. The most common wrong answer adds the gate at the end with the other `app.use` calls or after the body parser: health checks then fail during maintenance, and bad JSON gets a parse error. Reading the flag once at start-up is the other slip; the flag must be read per request so it can change without a restart.',
  }),
];

// ---------------------------------------------------------------- auth-middleware
const NOTES_SQL = `CREATE TABLE notes (id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL, title TEXT NOT NULL);
INSERT INTO notes (id, owner_id, title) VALUES (1, 1, 'Ada plan'), (2, 2, 'Grace draft'), (3, 1, 'Ada todo');`;
const SESSIONS = "sessions: new Map([['t_ada', { id: 1, name: 'Ada', role: 'member' }], ['t_grace', { id: 2, name: 'Grace', role: 'member' }], ['t_root', { id: 3, name: 'Root', role: 'admin' }]])";
const ADA = { id: 1, name: 'Ada', role: 'member' };
const bearer = (token) => ({ authorization: 'Bearer ' + token });
const MALFORMED = { error: { code: 'UNAUTHORIZED', message: 'missing or malformed Authorization header' } };

const AUTH_CORE = code`
  const unauthorized = (res, message) => {
    res.set('WWW-Authenticate', 'Bearer');
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message } });
  };

  function requireAuth(req, res, next) {
    const parts = (req.headers.authorization ?? '').split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer' || parts[1] === '') {
      return unauthorized(res, 'missing or malformed Authorization header');
    }
    const user = deps.sessions.get(parts[1]);
    if (!user) return unauthorized(res, 'invalid token');
    req.user = user;
    next();
  }
`;
const AUTH_ROUTES = code`
  app.get('/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/me', requireAuth, (req, res) => {
    res.json({ data: req.user });
  });

  app.get('/notes', requireAuth, (req, res) => {
    const rows = deps.db.prepare('SELECT id, title FROM notes WHERE owner_id = ? ORDER BY id').all(req.user.id);
    res.json({ data: rows });
  });
`;
const AUTH_SOLUTION = [
  "import express from 'express';",
  '',
  'export function createApp(deps) {',
  '  const app = express();',
  '',
  indent(AUTH_CORE),
  '',
  indent(AUTH_ROUTES),
  '',
  '  return app;',
  '}',
].join('\n');

const auth = [
  httpEx({
    slug: 'http-bearer-auth',
    title: 'Real Express: a Bearer-token middleware and 401s',
    tier: 'core',
    skills: ['authentication', 'tokens'],
    prompt: code`
      \`deps.sessions\` is a \`Map\` from token to user (\`{ id, name, role }\`); \`deps.db\` has a \`notes(id, owner_id, title)\` table. The starter has three routes and a \`requireAuth\` middleware that lets everyone through. Make \`requireAuth\` real:

      - The \`Authorization\` header must be exactly \`Bearer <token>\`: two parts separated by one space, the scheme exactly \`Bearer\`, a non-empty token. Missing or any other shape → **401** \`{ "error": { "code": "UNAUTHORIZED", "message": "missing or malformed Authorization header" } }\`.
      - A well-formed token that is not in \`deps.sessions\` → **401** with message \`invalid token\`.
      - Every 401 also sends the header \`WWW-Authenticate: Bearer\`.
      - Otherwise set \`req.user\` to the session's user and continue.

      \`GET /health\` stays public; \`GET /me\` answers \`{ "data": <user> }\` and \`GET /notes\` lists the caller's own notes (\`{ id, title }\`, by id).
    `,
    starter: [
      "import express from 'express';",
      '',
      'export function createApp(deps) {',
      '  const app = express();',
      '',
      '  function requireAuth(req, res, next) {',
      '    // your code here: answer 401, or set req.user and call next()',
      '    next();',
      '  }',
      '',
      indent(AUTH_ROUTES.replace('.all(req.user.id)', '.all(req.user?.id ?? 0)').replace('{ data: req.user }', '{ data: req.user ?? null }')),
      '',
      '  return app;',
      '}',
    ].join('\n'),
    solution: AUTH_SOLUTION,
    tests: [
      { name: 'GET /health needs no token', deps: dbDeps(NOTES_SQL, SESSIONS), requests: [
        { method: 'GET', path: '/health', expect: { status: 200, json: { status: 'ok' } } },
      ] },
      { name: 'no Authorization header is 401 with WWW-Authenticate', deps: dbDeps(NOTES_SQL, SESSIONS), requests: [
        { method: 'GET', path: '/me', expect: { status: 401, headers: { 'www-authenticate': 'Bearer', 'content-type': JSON_TYPE }, json: MALFORMED } },
      ] },
      { name: 'malformed headers are 401', deps: dbDeps(NOTES_SQL, SESSIONS), requests: [
        { method: 'GET', path: '/me', headers: { authorization: 'Basic dDphZGE=' }, expect: { status: 401, json: MALFORMED } },
        { method: 'GET', path: '/me', headers: { authorization: 'Bearer' }, expect: { status: 401, json: MALFORMED } },
        { method: 'GET', path: '/me', headers: { authorization: 'bearer t_ada' }, expect: { status: 401, json: MALFORMED } },
        { method: 'GET', path: '/me', headers: { authorization: 'Bearer t_ada extra' }, expect: { status: 401, json: MALFORMED } },
      ] },
      { name: 'an unknown token is 401 invalid token', deps: dbDeps(NOTES_SQL, SESSIONS), requests: [
        { method: 'GET', path: '/notes', headers: bearer('t_expired'), expect: { status: 401, headers: { 'www-authenticate': 'Bearer' }, json: { error: { code: 'UNAUTHORIZED', message: 'invalid token' } } } },
      ] },
      { name: 'a valid token reaches the route as req.user', deps: dbDeps(NOTES_SQL, SESSIONS), requests: [
        { method: 'GET', path: '/me', headers: bearer('t_ada'), expect: { status: 200, json: { data: ADA } } },
        { method: 'GET', path: '/notes', headers: bearer('t_ada'), expect: { status: 200, json: { data: [{ id: 1, title: 'Ada plan' }, { id: 3, title: 'Ada todo' }] } } },
        { method: 'GET', path: '/notes', headers: bearer('t_grace'), expect: { status: 200, json: { data: [{ id: 2, title: 'Grace draft' }] } } },
      ] },
    ],
    hints: [
      'Read the header, split it, check the shape, look the token up, and only then attach the user and call `next()`.',
      'Node lower-cases incoming header names: the value is in `req.headers.authorization` (or `req.get(\'Authorization\')`).',
      '`const parts = (req.headers.authorization ?? \'\').split(\' \');` then `parts.length !== 2 || parts[0] !== \'Bearer\' || parts[1] === \'\'` means malformed.',
    ],
    explanation:
      'Authentication middleware answers one question, "who is calling?", and has two outcomes: a 401 that ends the chain, or `req.user` set and `next()` called. **401 Unauthorized** means "no valid credentials"; the `WWW-Authenticate` header tells the client which scheme to use. Checking the exact shape (`Bearer` and one token) rejects other schemes and stray spaces instead of guessing. The most common wrong answer reads `req.headers.Authorization` with a capital A: Node lower-cases header names, so the value is always `undefined` and every request gets a 401. Answering 403 for a missing token is the other frequent slip; 403 is for a caller the server knows and refuses, which is the next exercise.',
  }),
  httpEx({
    slug: 'http-owner-or-admin',
    title: 'Real Express: 403 for the wrong user, 401 for no user',
    tier: 'core',
    skills: ['authorization', 'http-semantics'],
    prompt: code`
      Start from your Bearer-auth app (the starter has it; keep its routes and 401 rules). Add two routes behind \`requireAuth\`. A note in a response is \`{ "id", "title", "ownerId" }\`.

      - \`GET /notes/:id\`: an id with no row (or one that is not a positive integer) → **404** \`{ "error": { "code": "NOT_FOUND", "message": "note 9 not found" } }\`. The caller is neither the owner nor an \`admin\` → **403** \`{ "error": { "code": "FORBIDDEN", "message": "not your note" } }\`. Otherwise **200** \`{ "data": <note> }\`.
      - \`DELETE /notes/:id\`: only users with role \`admin\`; anyone else → **403** with message \`admin role required\`, checked before the lookup. Then 404 as above, or delete and answer **204**.

      Authentication always comes first: a request with no valid token gets the 401, whatever the id.
    `,
    starter: AUTH_SOLUTION,
    solution: [
      "import express from 'express';",
      '',
      'export function createApp(deps) {',
      '  const app = express();',
      '',
      indent(AUTH_CORE),
      '',
      '  const forbidden = (res, message) => res.status(403).json({ error: { code: \'FORBIDDEN\', message } });',
      '  const requireRole = (role) => (req, res, next) => {',
      "    if (req.user.role !== role) return forbidden(res, role + ' role required');",
      '    next();',
      '  };',
      "  const findNote = deps.db.prepare('SELECT id, owner_id, title FROM notes WHERE id = ?');",
      '  const loadNote = (req, res) => {',
      "    const id = /^[1-9][0-9]*$/.test(req.params.id) ? Number(req.params.id) : 0;",
      '    const row = findNote.get(id);',
      "    if (!row) res.status(404).json({ error: { code: 'NOT_FOUND', message: 'note ' + req.params.id + ' not found' } });",
      '    return row;',
      '  };',
      '',
      indent(AUTH_ROUTES),
      '',
      "  app.get('/notes/:id', requireAuth, (req, res) => {",
      '    const row = loadNote(req, res);',
      '    if (!row) return;',
      "    if (row.owner_id !== req.user.id && req.user.role !== 'admin') return forbidden(res, 'not your note');",
      '    res.json({ data: { id: row.id, title: row.title, ownerId: row.owner_id } });',
      '  });',
      '',
      "  app.delete('/notes/:id', requireAuth, requireRole('admin'), (req, res) => {",
      '    const row = loadNote(req, res);',
      '    if (!row) return;',
      "    deps.db.prepare('DELETE FROM notes WHERE id = ?').run(row.id);",
      '    res.status(204).end();',
      '  });',
      '',
      '  return app;',
      '}',
    ].join('\n'),
    tests: [
      { name: 'the owner reads their note', deps: dbDeps(NOTES_SQL, SESSIONS), requests: [
        { method: 'GET', path: '/notes/3', headers: bearer('t_ada'), expect: { status: 200, json: { data: { id: 3, title: 'Ada todo', ownerId: 1 } } } },
      ] },
      { name: 'another member gets 403; an admin may read', deps: dbDeps(NOTES_SQL, SESSIONS), requests: [
        { method: 'GET', path: '/notes/3', headers: bearer('t_grace'), expect: { status: 403, json: { error: { code: 'FORBIDDEN', message: 'not your note' } } } },
        { method: 'GET', path: '/notes/3', headers: bearer('t_root'), expect: { status: 200, json: { data: { id: 3, title: 'Ada todo', ownerId: 1 } } } },
      ] },
      { name: '401 before 404: no token on a missing note is still 401', deps: dbDeps(NOTES_SQL, SESSIONS), requests: [
        { method: 'GET', path: '/notes/999', expect: { status: 401, headers: { 'www-authenticate': 'Bearer' } } },
        { method: 'GET', path: '/notes/999', headers: bearer('t_ada'), expect: { status: 404, json: { error: { code: 'NOT_FOUND', message: 'note 999 not found' } } } },
        { method: 'DELETE', path: '/notes/1', headers: bearer('nope'), expect: { status: 401 } },
      ] },
      { name: 'only admins delete; a member gets 403 and the note stays', code: open(NOTES_SQL, SESSIONS) + '\n' + code`
        const denied = await client.delete('/notes/1', { headers: { authorization: 'Bearer t_ada' } });
        assert.equal(denied.status, 403, 'the owner is a member, not an admin');
        assert.deepStrictEqual(denied.json, { error: { code: 'FORBIDDEN', message: 'admin role required' } });
        assert.equal((await client.delete('/notes/999', { headers: { authorization: 'Bearer t_grace' } })).status, 403, 'the role is checked before the lookup');
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM notes').get().n, 3, 'nothing was deleted');
        const ok = await client.delete('/notes/1', { headers: { authorization: 'Bearer t_root' }, timeout: 1500 });
        assert.equal(ok.status, 204);
        assert.equal((await client.get('/notes/1', { headers: { authorization: 'Bearer t_root' } })).status, 404, 'gone after DELETE');
        await client.close();
      ` },
      { name: 'the earlier routes keep their rules', deps: dbDeps(NOTES_SQL, SESSIONS), requests: [
        { method: 'GET', path: '/me', expect: { status: 401, json: MALFORMED } },
        { method: 'GET', path: '/notes', headers: bearer('t_grace'), expect: { status: 200, json: { data: [{ id: 2, title: 'Grace draft' }] } } },
        { method: 'GET', path: '/notes', headers: bearer('t_ada'), expect: { status: 200, json: { data: [{ id: 1, title: 'Ada plan' }, { id: 3, title: 'Ada todo' }] } } },
      ] },
    ],
    hints: [
      'Chain middleware per route: `app.delete(\'/notes/:id\', requireAuth, requireRole(\'admin\'), handler)`. Each one either answers or calls `next()`.',
      '`requireRole(role)` is a function that returns a middleware, the same factory shape as other configurable middleware.',
      'In `GET /notes/:id`: load the row (404), then `if (row.owner_id !== req.user.id && req.user.role !== \'admin\')` answer 403.',
    ],
    explanation:
      'Authentication (who are you?) and authorization (may you do this?) are separate steps and separate status codes. With no valid token the server does not know the caller, so it answers 401 before looking anything up; a known caller who lacks the right gets 403. Putting `requireAuth` first in each route\'s chain gives that order for free, and `requireRole(\'admin\')` is a middleware factory configured per route. The ownership check needs the row, so it lives in the handler after the lookup. The most common wrong answer checks only that a user is logged in, so any member can read any note by guessing its id. Using 401 for "not your note" is the second most common; the client would then try to log in again, which cannot help.',
  }),
];

// ---------------------------------------------------------------- routing
const PROJECTS_SQL = `CREATE TABLE projects (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0);
INSERT INTO projects (id, name, archived) VALUES (1, 'Website', 0), (2, 'Legacy app', 1), (3, 'Mobile', 0);
CREATE TABLE tasks (id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER NOT NULL, title TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0);
INSERT INTO tasks (id, project_id, title, done) VALUES (1, 1, 'Draft spec', 1), (2, 1, 'Review spec', 0), (3, 2, 'Old task', 0);`;

const PROJECTS_ROUTER = code`
  const projects = express.Router();
  const toProject = (row) => ({ id: row.id, name: row.name });

  projects.route('/')
    .get((req, res) => {
      const rows = deps.db.prepare('SELECT id, name FROM projects WHERE archived = 0 ORDER BY id').all();
      res.json({ data: rows.map(toProject) });
    })
    .post((req, res) => {
      const name = req.body?.name;
      if (typeof name !== 'string' || name.trim() === '') return fail(res, 422, 'VALIDATION', 'name is required');
      const { lastInsertRowid } = deps.db.prepare('INSERT INTO projects (name) VALUES (?)').run(name.trim());
      res.status(201).location('/api/v1/projects/' + lastInsertRowid).json({ data: { id: Number(lastInsertRowid), name: name.trim() } });
    })
    .all((req, res) => {
      res.set('Allow', 'GET, POST');
      fail(res, 405, 'METHOD_NOT_ALLOWED', req.method + ' not allowed on /api/v1/projects');
    });

  // Static paths before /:id, or "archived" would be read as an id.
  projects.get('/archived', (req, res) => {
    const rows = deps.db.prepare('SELECT id, name FROM projects WHERE archived = 1 ORDER BY id').all();
    res.json({ data: rows.map(toProject) });
  });

  projects.get('/:id', (req, res) => {
    if (!/^[1-9][0-9]*$/.test(req.params.id)) return fail(res, 400, 'BAD_REQUEST', 'id must be a positive integer');
    const row = deps.db.prepare('SELECT id, name FROM projects WHERE id = ?').get(Number(req.params.id));
    if (!row) return fail(res, 404, 'NOT_FOUND', 'project ' + req.params.id + ' not found');
    res.json({ data: toProject(row) });
  });
`;
const NOT_FOUND_ROUTE = code`
  app.use((req, res) => {
    fail(res, 404, 'NOT_FOUND', 'no route for ' + req.method + ' ' + req.originalUrl);
  });
`;
const ARCHIVED_ORDER = { name: 'both project lists are ordered by id', deps: dbDeps(PROJECTS_SQL + "\nINSERT INTO projects (id, name, archived) VALUES (4, 'Old site', 1), (5, 'Admin', 0);"), requests: [
  { method: 'GET', path: '/api/v1/projects', expect: { status: 200, json: { data: [{ id: 1, name: 'Website' }, { id: 3, name: 'Mobile' }, { id: 5, name: 'Admin' }] } } },
  { method: 'GET', path: '/api/v1/projects/archived', expect: { status: 200, json: { data: [{ id: 2, name: 'Legacy app' }, { id: 4, name: 'Old site' }] } } },
] };

const ROUTER_SOLUTION = [
  "import express from 'express';",
  '',
  'export function createApp(deps) {',
  '  const app = express();',
  '  app.use(express.json());',
  '  const fail = (res, status, code, message) => res.status(status).json({ error: { code, message } });',
  '',
  indent(PROJECTS_ROUTER),
  '',
  "  app.use('/api/v1/projects', projects);",
  '',
  indent(NOT_FOUND_ROUTE),
  '',
  '  return app;',
  '}',
].join('\n');

const routing = [
  httpEx({
    slug: 'http-router-mount',
    title: 'Real Express: a mounted router, 405 and a JSON 404',
    tier: 'core',
    skills: ['http-semantics', 'error-contracts'],
    prompt: code`
      \`deps.db\` has \`projects(id, name, archived)\` (\`archived\` is 0 or 1). A project in a response is \`{ "id", "name" }\`. Errors use \`{ "error": { "code", "message" } }\`. Build an \`express.Router()\` mounted at \`/api/v1/projects\` with:

      - \`GET /api/v1/projects\`: **200** \`{ "data": [...] }\`, the projects that are **not** archived, by id.
      - \`GET /api/v1/projects/archived\`: **200** \`{ "data": [...] }\`, the archived ones.
      - \`GET /api/v1/projects/:id\`: **200** \`{ "data": <project> }\` (archived or not); **404** \`NOT_FOUND\` with message \`project 9 not found\`; an id that is not a positive integer is **400** \`BAD_REQUEST\` (\`id must be a positive integer\`).
      - \`POST /api/v1/projects\` with \`{ "name" }\` (trimmed, non-empty, else **422** \`VALIDATION\` \`name is required\`): **201**, \`Location: /api/v1/projects/<id>\`, \`{ "data": <project> }\`.
      - Any other method on \`/api/v1/projects\` → **405** \`METHOD_NOT_ALLOWED\` with message \`DELETE not allowed on /api/v1/projects\` (the method used) and the header \`Allow: GET, POST\`.

      Anything else in the app → **404** \`NOT_FOUND\` with message \`no route for <METHOD> <req.originalUrl>\`.
    `,
    starter: code`
      import express from 'express';

      export function createApp(deps) {
        const app = express();
        app.use(express.json());
        const fail = (res, status, code, message) => res.status(status).json({ error: { code, message } });

        const projects = express.Router();
        // your routes here, on the router, with paths relative to where it is mounted

        app.use('/api/v1/projects', projects);
        // your catch-all 404 here

        return app;
      }
    `,
    solution: ROUTER_SOLUTION,
    tests: [
      { name: 'list and archived list', deps: dbDeps(PROJECTS_SQL), requests: [
        { method: 'GET', path: '/api/v1/projects', expect: { status: 200, json: { data: [{ id: 1, name: 'Website' }, { id: 3, name: 'Mobile' }] } } },
        { method: 'GET', path: '/api/v1/projects/archived', expect: { status: 200, json: { data: [{ id: 2, name: 'Legacy app' }] } } },
      ] },
      ARCHIVED_ORDER,
      { name: 'one project by id, 404 and 400', deps: dbDeps(PROJECTS_SQL), requests: [
        { method: 'GET', path: '/api/v1/projects/2', expect: { status: 200, json: { data: { id: 2, name: 'Legacy app' } } } },
        { method: 'GET', path: '/api/v1/projects/9', expect: { status: 404, json: { error: { code: 'NOT_FOUND', message: 'project 9 not found' } } } },
        { method: 'GET', path: '/api/v1/projects/web', expect: { status: 400, json: BAD_ID } },
      ] },
      { name: 'POST creates with 201 and Location', deps: dbDeps(PROJECTS_SQL), requests: [
        { method: 'POST', path: '/api/v1/projects', json: { name: ' Billing ' }, expect: { status: 201, headers: { location: '/api/v1/projects/4' }, json: { data: { id: 4, name: 'Billing' } } } },
        { method: 'GET', path: '/api/v1/projects/4', expect: { status: 200, json: { data: { id: 4, name: 'Billing' } } } },
        { method: 'POST', path: '/api/v1/projects', json: { name: '  ' }, expect: { status: 422, json: { error: { code: 'VALIDATION', message: 'name is required' } } } },
      ] },
      { name: 'other methods on the collection are 405 with Allow', deps: dbDeps(PROJECTS_SQL), requests: [
        { method: 'DELETE', path: '/api/v1/projects', expect: { status: 405, headers: { allow: 'GET, POST' }, json: { error: { code: 'METHOD_NOT_ALLOWED', message: 'DELETE not allowed on /api/v1/projects' } } } },
        { method: 'PUT', path: '/api/v1/projects', json: {}, expect: { status: 405, headers: { allow: 'GET, POST' } } },
      ] },
      { name: 'unknown routes are a JSON 404', deps: dbDeps(PROJECTS_SQL), requests: [
        { method: 'GET', path: '/api/v2/projects', expect: { status: 404, headers: { 'content-type': JSON_TYPE }, json: { error: { code: 'NOT_FOUND', message: 'no route for GET /api/v2/projects' } } } },
        { method: 'PATCH', path: '/api/v1/projects/1', json: {}, expect: { status: 404, json: { error: { code: 'NOT_FOUND', message: 'no route for PATCH /api/v1/projects/1' } } } },
      ] },
    ],
    hints: [
      'Inside a router, paths are relative to the mount point: the collection is `\'/\'`, one project is `\'/:id\'`.',
      '`projects.route(\'/\').get(...).post(...).all(...)` groups the handlers for one path; `.all` catches the remaining methods for the 405.',
      'Register `/archived` before `/:id`, and the app-level 404 `app.use((req, res) => ...)` after `app.use(\'/api/v1/projects\', projects)`.',
    ],
    explanation:
      'A router is a mini-app with its own middleware and routes; `app.use(prefix, router)` strips the prefix, so inside it the collection is `/` and an item is `/:id`. Routes match in registration order, so the static `/archived` must come before the `/:id` pattern. `router.route(\'/\')` with a final `.all(...)` answers 405 with an `Allow` header for methods the collection does not support, which tells clients what they can do instead of pretending the path does not exist. The app-level catch-all after the router turns Express\'s HTML 404 into the API\'s JSON shape. The most common wrong answer registers `/:id` first: `/archived` then fails the integer check and answers 400.',
  }),
  httpEx({
    slug: 'http-nested-router',
    title: 'Real Express: nested routes with mergeParams',
    tier: 'core',
    skills: ['http-semantics', 'crud-validation'],
    prompt: code`
      Start from your projects router (the starter has it; keep everything working). \`deps.db\` also has \`tasks(id, project_id, title, done)\`. A task in a response is \`{ "id", "title", "done" }\` with \`done\` as a boolean. Add a second router mounted at \`/api/v1/projects/:projectId/tasks\`:

      - For every request on it, the project must exist (any project, archived or not). If it does not, or \`:projectId\` is not a positive integer → **404** \`NOT_FOUND\` with message \`project 9 not found\` (the id as given).
      - \`GET\` → **200** \`{ "data": [...] }\`, that project's tasks by id (an empty list is fine).
      - \`POST\` with \`{ "title" }\` (trimmed, non-empty, else **422** \`VALIDATION\` \`title is required\`) → **201**, \`Location: /api/v1/projects/<projectId>/tasks/<id>\`, \`{ "data": <task> }\` with \`done: false\`.

      A router does not see the params of the path it is mounted on unless you ask for them.
    `,
    starter: ROUTER_SOLUTION,
    solution: [
      "import express from 'express';",
      '',
      'export function createApp(deps) {',
      '  const app = express();',
      '  app.use(express.json());',
      '  const fail = (res, status, code, message) => res.status(status).json({ error: { code, message } });',
      '',
      indent(PROJECTS_ROUTER),
      '',
      '  // mergeParams: without it, req.params.projectId is undefined inside this router.',
      '  const tasks = express.Router({ mergeParams: true });',
      "  const toTask = (row) => ({ id: row.id, title: row.title, done: row.done === 1 });",
      '',
      '  tasks.use((req, res, next) => {',
      '    const raw = req.params.projectId;',
      "    const project = /^[1-9][0-9]*$/.test(raw) ? deps.db.prepare('SELECT id FROM projects WHERE id = ?').get(Number(raw)) : undefined;",
      "    if (!project) return fail(res, 404, 'NOT_FOUND', 'project ' + raw + ' not found');",
      '    req.projectId = project.id;',
      '    next();',
      '  });',
      '',
      "  tasks.route('/')",
      '    .get((req, res) => {',
      "      const rows = deps.db.prepare('SELECT * FROM tasks WHERE project_id = ? ORDER BY id').all(req.projectId);",
      '      res.json({ data: rows.map(toTask) });',
      '    })',
      '    .post((req, res) => {',
      '      const title = req.body?.title;',
      "      if (typeof title !== 'string' || title.trim() === '') return fail(res, 422, 'VALIDATION', 'title is required');",
      "      const { lastInsertRowid } = deps.db.prepare('INSERT INTO tasks (project_id, title) VALUES (?, ?)').run(req.projectId, title.trim());",
      "      const row = deps.db.prepare('SELECT * FROM tasks WHERE id = ?').get(lastInsertRowid);",
      "      res.status(201).location('/api/v1/projects/' + req.projectId + '/tasks/' + row.id).json({ data: toTask(row) });",
      '    });',
      '',
      "  app.use('/api/v1/projects/:projectId/tasks', tasks);",
      "  app.use('/api/v1/projects', projects);",
      '',
      indent(NOT_FOUND_ROUTE),
      '',
      '  return app;',
      '}',
    ].join('\n'),
    tests: [
      { name: 'GET lists one project\'s tasks', deps: dbDeps(PROJECTS_SQL), requests: [
        { method: 'GET', path: '/api/v1/projects/1/tasks', expect: { status: 200, json: { data: [{ id: 1, title: 'Draft spec', done: true }, { id: 2, title: 'Review spec', done: false }] } } },
        { method: 'GET', path: '/api/v1/projects/3/tasks', expect: { status: 200, json: { data: [] } } },
        { method: 'GET', path: '/api/v1/projects/2/tasks', expect: { status: 200, json: { data: [{ id: 3, title: 'Old task', done: false }] } } },
      ] },
      { name: 'an unknown project is 404 for every method', deps: dbDeps(PROJECTS_SQL), requests: [
        { method: 'GET', path: '/api/v1/projects/99/tasks', expect: { status: 404, json: { error: { code: 'NOT_FOUND', message: 'project 99 not found' } } } },
        { method: 'POST', path: '/api/v1/projects/99/tasks', json: { title: 'x' }, expect: { status: 404, json: { error: { code: 'NOT_FOUND', message: 'project 99 not found' } } } },
        { method: 'GET', path: '/api/v1/projects/abc/tasks', expect: { status: 404, json: { error: { code: 'NOT_FOUND', message: 'project abc not found' } } } },
      ] },
      { name: 'POST creates a task with 201 and a nested Location', code: open(PROJECTS_SQL) + '\n' + code`
        const res = await client.post('/api/v1/projects/3/tasks', { json: { title: ' Ship beta ' } });
        assert.equal(res.status, 201);
        assert.equal(res.headers.location, '/api/v1/projects/3/tasks/4');
        assert.deepStrictEqual(res.json, { data: { id: 4, title: 'Ship beta', done: false } });
        const row = { ...db.prepare('SELECT project_id, title FROM tasks WHERE id = 4').get() };
        assert.deepStrictEqual(row, { project_id: 3, title: 'Ship beta' }, 'the task belongs to project 3');
        const bad = await client.post('/api/v1/projects/3/tasks', { json: {} });
        assert.deepStrictEqual([bad.status, bad.json], [422, { error: { code: 'VALIDATION', message: 'title is required' } }]);
        await client.close();
      ` },
      { name: 'the projects routes still work', deps: dbDeps(PROJECTS_SQL), requests: [
        { method: 'GET', path: '/api/v1/projects/archived', expect: { status: 200, json: { data: [{ id: 2, name: 'Legacy app' }] } } },
        { method: 'DELETE', path: '/api/v1/projects', expect: { status: 405, headers: { allow: 'GET, POST' } } },
        { method: 'GET', path: '/api/v1/projects/1', expect: { status: 200, json: { data: { id: 1, name: 'Website' } } } },
        { method: 'GET', path: '/api/v1/nothing', expect: { status: 404, json: { error: { code: 'NOT_FOUND', message: 'no route for GET /api/v1/nothing' } } } },
      ] },
      ARCHIVED_ORDER,
    ],
    hints: [
      'Create the tasks router with an option that lets it read `:projectId` from its mount path, then check the project once in a router-level `tasks.use(...)` middleware.',
      '`express.Router({ mergeParams: true })`. Without it `req.params.projectId` is `undefined` inside the router.',
      'Mount it with `app.use(\'/api/v1/projects/:projectId/tasks\', tasks)` and keep the app-level 404 last.',
    ],
    explanation:
      'A router mounted on a path with a parameter only sees that parameter when it is created with `mergeParams: true`; otherwise its `req.params` holds only its own params. A router-level middleware that loads the project once gives every task route the same 404 rule without repeating it. The `Location` header is built from the full public path, not the router-relative one. The most common wrong answer leaves out `mergeParams`: every request then looks up `project undefined` and answers 404, which is easy to misread as a routing problem. Mounting order between the two routers does not matter here, because `/:id` in the projects router matches exactly one segment, but the app-level 404 must stay last.',
  }),
];

// ---------------------------------------------------------------- rest-integration
const API_SQL = `CREATE TABLE todos (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);
INSERT INTO todos (id, title, done, created_at) VALUES
  (1, 'Buy milk', 0, '2026-03-01T08:00:00.000Z'),
  (2, 'File taxes', 1, '2026-03-01T08:10:00.000Z'),
  (3, 'Call mom', 0, '2026-03-01T08:20:00.000Z'),
  (4, 'Fix bike', 1, '2026-03-01T08:30:00.000Z'),
  (5, 'Book flights', 0, '2026-03-01T08:40:00.000Z');`;
const T = (id, title, done, min) => ({ id, title, done, createdAt: '2026-03-01T08:' + min + ':00.000Z' });
const API_TODOS = [T(1, 'Buy milk', false, '00'), T(2, 'File taxes', true, '10'), T(3, 'Call mom', false, '20'), T(4, 'Fix bike', true, '30'), T(5, 'Book flights', false, '40')];
const API_DEPS = dbDeps(API_SQL, 'logError: () => {}');

const API_HEAD = code`
  import express from 'express';

  class HttpError extends Error {
    constructor(status, code, message) {
      super(message);
      this.status = status;
      this.code = code;
    }
  }

  const toTodo = (row) => ({ id: row.id, title: row.title, done: row.done === 1, createdAt: row.created_at });

  function parseId(raw) {
    if (!/^[1-9][0-9]*$/.test(raw)) throw new HttpError(400, 'BAD_REQUEST', 'id must be a positive integer');
    return Number(raw);
  }

  function checkTitle(title) {
    if (typeof title !== 'string' || title.trim() === '' || title.trim().length > 100) {
      throw new HttpError(422, 'VALIDATION', 'title must be a non-empty string of at most 100 characters');
    }
    return title.trim();
  }

  export function createApp(deps) {
    const app = express();
    app.use(express.json());
    const { db } = deps;
    const find = (id) => {
      const row = db.prepare('SELECT * FROM todos WHERE id = ?').get(id);
      if (!row) throw new HttpError(404, 'NOT_FOUND', 'todo ' + id + ' not found');
      return row;
    };
`;
const API_LIST_STUB = code`
  app.get('/todos', (req, res) => {
    // your code here
    throw new HttpError(501, 'NOT_IMPLEMENTED', 'GET /todos is not built yet');
  });
`;
const API_LIST = code`
  app.get('/todos', (req, res) => {
    const { done, limit = '20', offset = '0' } = req.query;
    if (done !== undefined && done !== 'true' && done !== 'false') throw new HttpError(400, 'BAD_REQUEST', 'done must be true or false');
    if (!/^[0-9]+$/.test(limit) || Number(limit) < 1 || Number(limit) > 100) {
      throw new HttpError(400, 'BAD_REQUEST', 'limit must be an integer from 1 to 100');
    }
    if (!/^[0-9]+$/.test(offset)) throw new HttpError(400, 'BAD_REQUEST', 'offset must be a non-negative integer');
    const where = done === undefined ? '' : ' WHERE done = ?';
    const params = done === undefined ? [] : [done === 'true' ? 1 : 0];
    const { total } = db.prepare('SELECT COUNT(*) AS total FROM todos' + where).get(...params);
    const rows = db.prepare('SELECT * FROM todos' + where + ' ORDER BY id LIMIT ? OFFSET ?').all(...params, Number(limit), Number(offset));
    res.set('X-Total-Count', String(total));
    res.json({ data: rows.map(toTodo), meta: { total, limit: Number(limit), offset: Number(offset) } });
  });
`;
const API_ITEM_ROUTES = code`
  app.post('/todos', (req, res) => {
    const title = checkTitle(req.body?.title);
    const { lastInsertRowid } = db.prepare('INSERT INTO todos (title, created_at) VALUES (?, ?)').run(title, deps.now());
    const todo = toTodo(find(lastInsertRowid));
    res.status(201).location('/todos/' + todo.id).json({ data: todo });
  });

  app.get('/todos/:id', (req, res) => {
    res.json({ data: toTodo(find(parseId(req.params.id))) });
  });

  app.patch('/todos/:id', (req, res) => {
    const row = find(parseId(req.params.id));
    const body = req.body ?? {};
    if (body.title === undefined && body.done === undefined) throw new HttpError(422, 'VALIDATION', 'provide title or done');
    const title = body.title === undefined ? row.title : checkTitle(body.title);
    if (body.done !== undefined && typeof body.done !== 'boolean') throw new HttpError(422, 'VALIDATION', 'done must be a boolean');
    const done = body.done === undefined ? row.done : body.done ? 1 : 0;
    db.prepare('UPDATE todos SET title = ?, done = ?, version = version + 1 WHERE id = ?').run(title, done, row.id);
    res.json({ data: toTodo(find(row.id)) });
  });

  app.delete('/todos/:id', (req, res) => {
    const row = find(parseId(req.params.id));
    db.prepare('DELETE FROM todos WHERE id = ?').run(row.id);
    res.status(204).end();
  });
`;
const API_TAIL = code`
    app.use((req, res) => {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'no route for ' + req.method + ' ' + req.originalUrl } });
    });

    app.use((err, req, res, next) => {
      if (err.type === 'entity.parse.failed') {
        return res.status(400).json({ error: { code: 'BAD_JSON', message: 'request body is not valid JSON' } });
      }
      if (err instanceof HttpError) {
        return res.status(err.status).json({ error: { code: err.code, message: err.message } });
      }
      deps.logError?.(err);
      res.status(500).json({ error: { code: 'INTERNAL', message: 'internal server error' } });
    });

    return app;
  }
`;
const apiModule = (list, items) => [API_HEAD, '', indent(list), '', indent(items), '', API_TAIL].join('\n');
const API_SOLUTION = apiModule(API_LIST, API_ITEM_ROUTES);

const ETAG_ITEM_ROUTES = code`
  // The version column is the ETag: a quoted string that changes on every write.
  const etag = (row) => '"' + row.version + '"';

  app.post('/todos', (req, res) => {
    const title = checkTitle(req.body?.title);
    const { lastInsertRowid } = db.prepare('INSERT INTO todos (title, created_at) VALUES (?, ?)').run(title, deps.now());
    const todo = toTodo(find(lastInsertRowid));
    res.status(201).location('/todos/' + todo.id).json({ data: todo });
  });

  app.get('/todos/:id', (req, res) => {
    const row = find(parseId(req.params.id));
    res.set('ETag', etag(row)).json({ data: toTodo(row) });
  });

  app.patch('/todos/:id', (req, res) => {
    const row = find(parseId(req.params.id));
    const ifMatch = req.get('If-Match');
    if (ifMatch === undefined) throw new HttpError(428, 'PRECONDITION_REQUIRED', 'If-Match header required');
    if (ifMatch !== etag(row)) throw new HttpError(412, 'PRECONDITION_FAILED', 'todo was modified');
    const body = req.body ?? {};
    if (body.title === undefined && body.done === undefined) throw new HttpError(422, 'VALIDATION', 'provide title or done');
    const title = body.title === undefined ? row.title : checkTitle(body.title);
    if (body.done !== undefined && typeof body.done !== 'boolean') throw new HttpError(422, 'VALIDATION', 'done must be a boolean');
    const done = body.done === undefined ? row.done : body.done ? 1 : 0;
    // Compare-and-set: the version check is part of the write, so a concurrent change cannot slip in.
    const result = db.prepare('UPDATE todos SET title = ?, done = ?, version = version + 1 WHERE id = ? AND version = ?')
      .run(title, done, row.id, row.version);
    if (result.changes !== 1) throw new HttpError(412, 'PRECONDITION_FAILED', 'todo was modified');
    const updated = find(row.id);
    res.set('ETag', etag(updated)).json({ data: toTodo(updated) });
  });

  app.delete('/todos/:id', (req, res) => {
    const row = find(parseId(req.params.id));
    db.prepare('DELETE FROM todos WHERE id = ?').run(row.id);
    res.status(204).end();
  });
`;

const integration = [
  httpEx({
    slug: 'http-todos-list',
    title: 'Real Express: the list endpoint of a full /todos API',
    tier: 'core',
    skills: ['pagination', 'crud-validation'],
    prompt: code`
      The starter is a working /todos API: create, read, PATCH, DELETE, a JSON 404, and one error handler that maps \`HttpError\`, bad JSON and unexpected errors. \`GET /todos\` is a stub. Build it, without changing anything else:

      - Optional \`done\`: \`true\` or \`false\` filters on it; any other value → **400** \`BAD_REQUEST\` \`done must be true or false\` (a query value that does not parse is a 400; field errors in a body are 422).
      - Optional \`limit\`: digits only, 1 to 100, default 20; else **400** \`BAD_REQUEST\` \`limit must be an integer from 1 to 100\`.
      - Optional \`offset\`: digits only, default 0; else **400** \`BAD_REQUEST\` \`offset must be a non-negative integer\`.
      - Rows by id. **200** \`{ "data": [todos], "meta": { "total", "limit", "offset" } }\`, where \`total\` counts every row matching the filter (not only this page), and the same number in an \`X-Total-Count\` header.

      Check \`done\`, then \`limit\`, then \`offset\`, and answer with the first problem. Throwing an \`HttpError\` from the route is enough: the error handler formats it.
    `,
    starter: apiModule(API_LIST_STUB, API_ITEM_ROUTES),
    solution: API_SOLUTION,
    tests: [
      { name: 'GET /todos lists everything with meta and X-Total-Count', deps: API_DEPS, requests: [
        { method: 'GET', path: '/todos', expect: { status: 200, headers: { 'x-total-count': '5' }, json: { data: API_TODOS, meta: { total: 5, limit: 20, offset: 0 } } } },
      ] },
      { name: 'done filter with limit and offset; total ignores paging', deps: API_DEPS, requests: [
        { method: 'GET', path: '/todos?done=false&limit=2', expect: { status: 200, headers: { 'x-total-count': '3' }, json: { data: [API_TODOS[0], API_TODOS[2]], meta: { total: 3, limit: 2, offset: 0 } } } },
        { method: 'GET', path: '/todos?done=false&limit=2&offset=2', expect: { status: 200, json: { data: [API_TODOS[4]], meta: { total: 3, limit: 2, offset: 2 } } } },
        { method: 'GET', path: '/todos?done=true', expect: { status: 200, json: { data: [API_TODOS[1], API_TODOS[3]], meta: { total: 2, limit: 20, offset: 0 } } } },
        { method: 'GET', path: '/todos?offset=10', expect: { status: 200, headers: { 'x-total-count': '5' }, json: { data: [], meta: { total: 5, limit: 20, offset: 10 } } } },
      ] },
      { name: 'bad query values are 400 BAD_REQUEST', code: open(API_SQL, 'logError: () => {}') + '\n' + code`
        const cases = [
          ['/todos?done=yes', 'done must be true or false'],
          ['/todos?limit=0', 'limit must be an integer from 1 to 100'],
          ['/todos?limit=101', 'limit must be an integer from 1 to 100'],
          ['/todos?limit=5.5', 'limit must be an integer from 1 to 100'],
          ['/todos?offset=-1', 'offset must be a non-negative integer'],
          ['/todos?limit=0&offset=-1', 'limit must be an integer from 1 to 100'],
          ['/todos?done=maybe&limit=0', 'done must be true or false'],
        ];
        for (const [path, message] of cases) {
          const res = await client.get(path);
          assert.equal(res.status, 400, path + ' status');
          assert.deepStrictEqual(res.json, { error: { code: 'BAD_REQUEST', message } }, path);
        }
        await client.close();
      ` },
      { name: 'the list follows creates and deletes', code: open(API_SQL, 'logError: () => {}') + '\n' + code`
        const created = await client.post('/todos', { json: { title: 'Water plants' } });
        assert.equal(created.status, 201);
        assert.equal(created.headers.location, '/todos/6');
        assert.equal((await client.delete('/todos/1')).status, 204);
        const list = await client.get('/todos?limit=1');
        assert.equal(list.headers['x-total-count'], '5');
        assert.deepStrictEqual(list.json?.data?.map((t) => t.id), [2]);
        const last = await client.get('/todos?offset=4');
        assert.deepStrictEqual(last.json?.data, [{ id: 6, title: 'Water plants', done: false, createdAt: ${JSON.stringify(NOW)} }]);
        await client.close();
      ` },
      { name: 'the rest of the API is unchanged', deps: API_DEPS, requests: [
        { method: 'PATCH', path: '/todos/3', json: { done: true }, expect: { status: 200, json: { data: { ...API_TODOS[2], done: true } } } },
        { method: 'GET', path: '/todos/9', expect: { status: 404, json: { error: { code: 'NOT_FOUND', message: 'todo 9 not found' } } } },
        { method: 'POST', path: '/todos', headers: { 'content-type': 'application/json' }, body: '{"title":', expect: { status: 400, json: { error: { code: 'BAD_JSON', message: 'request body is not valid JSON' } } } },
        { method: 'GET', path: '/todo', expect: { status: 404, json: { error: { code: 'NOT_FOUND', message: 'no route for GET /todo' } } } },
      ] },
    ],
    hints: [
      'Validate the three query values first (each one throws an `HttpError`), then run two queries with the same `WHERE`: one `COUNT(*)` and one page.',
      'Build the filter once: `where` is `\'\'` or `\' WHERE done = ?\'`, and `params` is `[]` or `[1]`/`[0]`. Append `LIMIT ? OFFSET ?` only to the page query.',
      '`res.set(\'X-Total-Count\', String(total));` before `res.json({ data: rows.map(toTodo), meta: { total, limit: Number(limit), offset: Number(offset) } })`.',
    ],
    explanation:
      'A list endpoint is validation, a filter, and a page. Running a `COUNT(*)` with the same `WHERE` as the page query gives the total a client needs to draw "page 2 of 3", and `X-Total-Count` exposes it to clients that only read headers. Every value is bound with `?`, and the route throws `HttpError`s so the one error handler keeps the error shape consistent with the rest of the API. The most common wrong answer computes `total` as `rows.length`: it then equals the page size, so a client can never tell there is another page. Comparing `done` to `true` instead of the string `\'true\'` is the other frequent slip; query values are always strings.',
  }),
  httpEx({
    slug: 'http-todos-etag',
    title: 'Preview: ETag and If-Match for safe concurrent edits',
    skills: ['consistency', 'http-semantics'],
    prompt: code`
      *Optional preview.* Optimistic concurrency with ETags is taught in full in Full-Stack CRUD; this exercise is a first look on the API you just built, not part of this lesson's core.

      Start from your full /todos API (the starter has it). Two people editing the same todo can overwrite each other. Use the \`version\` column (already incremented on every PATCH) for optimistic concurrency:

      - \`GET /todos/:id\` sends \`ETag: "<version>"\` (with the double quotes, for example \`"1"\`).
      - \`PATCH /todos/:id\` (after the 400/404 id checks) requires an \`If-Match\` header:
        - missing → **428** \`{ "error": { "code": "PRECONDITION_REQUIRED", "message": "If-Match header required" } }\`;
        - not equal to the current ETag → **412** \`{ "error": { "code": "PRECONDITION_FAILED", "message": "todo was modified" } }\`, nothing written;
        - equal → validate the body as before, update, answer **200** with the new \`ETag\`.
      - Make the version check part of the \`UPDATE\` itself (\`WHERE id = ? AND version = ?\`) and answer 412 if it changed no row.

      Everything else stays as it is. Note that Express already adds its own weak ETag (a hash of the body) to JSON responses; yours must replace it.
    `,
    starter: API_SOLUTION,
    solution: apiModule(API_LIST, ETAG_ITEM_ROUTES),
    tests: [
      { name: 'GET /todos/:id sends the version as a strong ETag', deps: API_DEPS, requests: [
        { method: 'GET', path: '/todos/1', expect: { status: 200, headers: { etag: '"1"' }, json: { data: API_TODOS[0] } } },
      ] },
      { name: 'PATCH without If-Match is 428 and changes nothing', code: open(API_SQL, 'logError: () => {}') + '\n' + code`
        const res = await client.patch('/todos/1', { json: { done: true } });
        assert.equal(res.status, 428);
        assert.deepStrictEqual(res.json, { error: { code: 'PRECONDITION_REQUIRED', message: 'If-Match header required' } });
        assert.equal(db.prepare('SELECT done FROM todos WHERE id = 1').get().done, 0, 'nothing was written');
        await client.close();
      ` },
      { name: 'a matching If-Match updates and returns the next ETag; a stale one is 412', code: open(API_SQL, 'logError: () => {}') + '\n' + code`
        const first = await client.patch('/todos/1', { json: { title: 'Buy oat milk' }, headers: { 'if-match': '"1"' } });
        assert.equal(first.status, 200);
        assert.equal(first.headers.etag, '"2"');
        assert.equal(first.json?.data?.title, 'Buy oat milk');
        const stale = await client.patch('/todos/1', { json: { title: 'Buy cow milk' }, headers: { 'if-match': '"1"' } });
        assert.equal(stale.status, 412);
        assert.deepStrictEqual(stale.json, { error: { code: 'PRECONDITION_FAILED', message: 'todo was modified' } });
        const now = await client.get('/todos/1');
        assert.deepStrictEqual([now.headers.etag, now.json?.data?.title], ['"2"', 'Buy oat milk'], 'the stale write was refused');
        await client.close();
      ` },
      { name: 'the version check is part of the UPDATE', code: open(API_SQL, 'logError: () => {}') + '\n' + code`
        // Simulate another request committing between this request's read and its write.
        const prepare = db.prepare.bind(db);
        db.prepare = (sql) => {
          const stmt = prepare(sql);
          if (!/^\\s*UPDATE/i.test(sql)) return stmt;
          return { run: (...args) => { prepare('UPDATE todos SET version = version + 1 WHERE id = 2').run(); return stmt.run(...args); } };
        };
        const res = await client.patch('/todos/2', { json: { done: false }, headers: { 'if-match': '"1"' } });
        db.prepare = prepare;
        assert.equal(res.status, 412, 'a write that matched no row (the version moved on) must be refused');
        assert.equal(db.prepare('SELECT done FROM todos WHERE id = 2').get().done, 1, 'the concurrent change wins; this write is not applied');
        await client.close();
      ` },
      { name: 'id checks, validation and the list still work', deps: API_DEPS, requests: [
        { method: 'PATCH', path: '/todos/9', json: { done: true }, headers: { 'if-match': '"1"' }, expect: { status: 404 } },
        { method: 'PATCH', path: '/todos/3', json: { done: 'yes' }, headers: { 'if-match': '"1"' }, expect: { status: 422, json: { error: { code: 'VALIDATION', message: 'done must be a boolean' } } } },
        { method: 'GET', path: '/todos?done=true&limit=1', expect: { status: 200, headers: { 'x-total-count': '2' }, json: { data: [API_TODOS[1]], meta: { total: 2, limit: 1, offset: 0 } } } },
        { method: 'GET', path: '/todos?limit=0', expect: { status: 400, json: { error: { code: 'BAD_REQUEST', message: 'limit must be an integer from 1 to 100' } } } },
        { method: 'POST', path: '/todos', json: { title: 'z'.repeat(100) }, expect: { status: 201, json: { data: { id: 6, title: 'z'.repeat(100), done: false, createdAt: NOW } } } },
      ] },
    ],
    hints: [
      'The ETag is the version in double quotes. Compare the `If-Match` header to it before validating the body.',
      'Set the header yourself with `res.set(\'ETag\', ...)` before `res.json`; Express only adds its own when none is set. Read the request header with `req.get(\'If-Match\')`.',
      'Write with `... WHERE id = ? AND version = ?` and check `result.changes !== 1`: zero changed rows means someone else wrote first.',
    ],
    explanation:
      'An ETag names one version of a resource. The client sends it back in `If-Match`, and the server applies the change only if the resource is still at that version: 412 tells the client to reload, and 428 tells a client that forgot the header that this endpoint requires it. Checking the version in JavaScript is not enough on its own, because another request can commit between the `SELECT` and the `UPDATE`; putting `version = ?` in the `UPDATE`\'s `WHERE` makes the check and the write one step, and `changes` reports whether it happened. The most common wrong answer compares the header and then runs the old `UPDATE ... WHERE id = ?`, which passes every single-user test and still loses one edit under concurrency (the fourth test simulates that). Relying on Express\'s automatic ETag is the other slip: it is a weak hash of the body, so it cannot be compared to the version.',
  }),
];

/** Appends each lesson's real-HTTP exercises to the end of that lesson. */
export const httpLabs = {
  'handler-basics': handlerBasics,
  'route-params-and-query': paramsQuery,
  'crud-handlers': crud,
  'error-responses': errorResponses,
  'middleware-chain': middlewareChain,
  'auth-middleware': auth,
  routing,
  'rest-integration': integration,
};

export function withHttpLabs(mod) {
  return {
    ...mod,
    lessons: mod.lessons.map((l) => {
      const extra = [...(httpLabs[l.id] ?? []), ...(wave15[l.id] ?? [])];
      const first = openers[l.id] ?? [];
      if (!extra.length && !first.length) return l;
      const ids = new Set(l.exercises.map((ex) => ex.id));
      for (const ex of [...first, ...extra]) if (ids.has(ex.id)) throw new Error(`express-api http lab: duplicate slug ${l.id}/${ex.id}`);
      // Retrieval openers go first (the owner rule: a lesson opens by re-asking what it builds on).
      return { ...l, exercises: [...first, ...l.exercises, ...extra] };
    }),
  };
}
