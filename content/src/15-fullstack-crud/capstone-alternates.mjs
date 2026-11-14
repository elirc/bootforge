// Designated review alternates for the capstone-drills challenges. Each one changes the
// context (a repository instead of an HTTP API; owner-scoped cursor paging instead of
// page numbers) while exercising the same competencies as the challenge it reviews.
import { codeEx, code } from '../_lib.mjs';

const MK_RES =
  'const mkRes = () => ({ statusCode: 200, body: undefined, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; } });\n';

const MK_DB =
  "const { DatabaseSync } = await import('node:sqlite');\n" +
  "const db = new DatabaseSync(':memory:');\n" +
  "db.exec('CREATE TABLE todos (id INTEGER PRIMARY KEY, title TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0);');\n";

export const sqlTodoRepo = codeEx({
  slug: 'sql-todo-repo',
  title: 'Review: a SQLite-backed todo repository',
  skills: ['injection-defense', 'repository-pattern'],
  prompt: code`
    Same table as \`makeApi(db)\`, different layer: instead of HTTP routes, export a **repository**
    \`makeTodoRepo(db)\` over \`todos (id INTEGER PRIMARY KEY, title TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0)\`
    (the test creates the table in a real in-memory \`node:sqlite\` database). Return an object with:
    - \`create(title)\` → inserts the row and returns \`{ id, title, done: 0 }\` (id from \`Number(info.lastInsertRowid)\`).
    - \`get(id)\` → the row as a plain object, or \`null\`.
    - \`list({ done } = {})\` → plain-object rows ordered by \`id\`; when \`done\` is \`0\` or \`1\`, only rows with that value.
    - \`setDone(id, done)\` → updates the row and returns \`true\`, or \`false\` when no row has that id.
    - \`remove(id)\` → \`true\` when a row was deleted, else \`false\`.

    Every value goes through a \`?\` parameter. A title such as \`x'); DROP TABLE todos; --\` must be stored as plain text.
  `,
  difficulty: 2,
  starter: code`
    export function makeTodoRepo(db) {
      return {
        create(title) {},
        get(id) {},
        list({ done } = {}) {},
        setDone(id, done) {},
        remove(id) {},
      };
    }
  `,
  solution: code`
    export function makeTodoRepo(db) {
      const plain = (row) => (row ? { ...row } : null);
      return {
        create(title) {
          const info = db.prepare('INSERT INTO todos (title) VALUES (?)').run(title);
          return plain(db.prepare('SELECT id, title, done FROM todos WHERE id = ?').get(Number(info.lastInsertRowid)));
        },
        get(id) {
          return plain(db.prepare('SELECT id, title, done FROM todos WHERE id = ?').get(id));
        },
        list({ done } = {}) {
          const rows = done === 0 || done === 1
            ? db.prepare('SELECT id, title, done FROM todos WHERE done = ? ORDER BY id').all(done)
            : db.prepare('SELECT id, title, done FROM todos ORDER BY id').all();
          return rows.map(plain);
        },
        setDone(id, done) {
          return db.prepare('UPDATE todos SET done = ? WHERE id = ?').run(done, id).changes === 1;
        },
        remove(id) {
          return db.prepare('DELETE FROM todos WHERE id = ?').run(id).changes === 1;
        },
      };
    }
  `,
  tests: [
    {
      name: 'create, get and list return plain rows',
      code:
        "assert.equal(typeof mod.makeTodoRepo, 'function', 'export makeTodoRepo');\n" +
        MK_DB +
        'const repo = mod.makeTodoRepo(db);\n' +
        "assert.deepStrictEqual(repo.create('Write spec'), { id: 1, title: 'Write spec', done: 0 });\n" +
        "repo.create('Ship');\n" +
        "assert.deepStrictEqual(repo.get(2), { id: 2, title: 'Ship', done: 0 });\n" +
        'assert.equal(repo.get(99), null);\n' +
        "assert.deepStrictEqual(repo.list(), [{ id: 1, title: 'Write spec', done: 0 }, { id: 2, title: 'Ship', done: 0 }]);\n" +
        "assert.equal(Object.getPrototypeOf(repo.get(1)), Object.prototype, 'spread rows into plain objects');",
    },
    {
      name: 'setDone and the done filter hit the database',
      code:
        MK_DB +
        'const repo = mod.makeTodoRepo(db);\n' +
        "repo.create('a'); repo.create('b'); repo.create('c');\n" +
        'assert.equal(repo.setDone(2, 1), true);\n' +
        'assert.equal(repo.setDone(42, 1), false);\n' +
        "assert.equal(db.prepare('SELECT done FROM todos WHERE id = 2').get().done, 1, 'the write must reach the table');\n" +
        'assert.deepStrictEqual(repo.list({ done: 1 }).map((t) => t.id), [2]);\n' +
        'assert.deepStrictEqual(repo.list({ done: 0 }).map((t) => t.id), [1, 3]);\n' +
        'assert.deepStrictEqual(repo.list({}).map((t) => t.id), [1, 2, 3]);',
    },
    {
      name: 'remove reports whether a row was deleted',
      code:
        MK_DB +
        'const repo = mod.makeTodoRepo(db);\n' +
        "repo.create('a');\n" +
        'assert.equal(repo.remove(1), true);\n' +
        'assert.equal(repo.remove(1), false);\n' +
        "assert.equal(db.prepare('SELECT COUNT(*) AS n FROM todos').get().n, 0);",
    },
    {
      name: 'hostile titles are stored as data',
      code:
        MK_DB +
        'const repo = mod.makeTodoRepo(db);\n' +
        "const evil = \"x'); DROP TABLE todos; --\";\n" +
        'const row = repo.create(evil);\n' +
        'assert.equal(row.title, evil);\n' +
        "assert.equal(db.prepare('SELECT COUNT(*) AS n FROM todos').get().n, 1, 'the table must still exist with one row');",
    },
    {
      name: 'list keeps id order even when SQLite scans backwards',
      code:
        MK_DB +
        'const repo = mod.makeTodoRepo(db);\n' +
        "repo.create('a'); repo.create('b'); repo.create('c');\n" +
        "db.exec('PRAGMA reverse_unordered_selects = ON;');\n" +
        'assert.deepStrictEqual(repo.list().map((t) => t.id), [1, 2, 3]);\n' +
        'assert.deepStrictEqual(repo.list({ done: 0 }).map((t) => t.id), [1, 2, 3]);',
    },
  ],
  hints: [
    'One prepared statement per operation, each with `?` placeholders.',
    '`run()` returns `{ changes, lastInsertRowid }`: use `changes === 1` for the booleans.',
    'node:sqlite rows have a null prototype; spread them (`{ ...row }`) before returning.',
  ],
  explanation:
    'The SQL is the same as in `makeApi(db)`, but the boundary is different: a repository speaks in rows and booleans, and the HTTP layer turns those into status codes. Keeping every value in a bound parameter makes the hostile title harmless, and returning `changes === 1` lets callers distinguish "updated" from "not found" without another query.',
});

export const listMineHandler = codeEx({
  slug: 'list-mine-handler',
  title: 'Review: owner-scoped list with cursor paging',
  skills: ['authorization', 'pagination'],
  prompt: code`
    Fake-res convention as usual. A variation on the final boss: each user may only list **their own** todos,
    and paging uses a cursor instead of page numbers.

    Export \`makeListMine({ todos, nowMs })\` (todos are \`{ id, title, done, ownerId }\`, ascending ids) returning
    a handler \`(req, res)\`:
    1. **Auth** (same rules as before): \`'Bearer <token>'\`, token = base64url JSON \`{ sub: string, exp: number }\`,
       \`exp > nowMs\`. Failures → 401 \`{ error: 'missing token' | 'invalid token' | 'token expired' }\`.
    2. **Scope**: only todos whose \`ownerId === sub\`. Never take the owner from the query string.
    3. **Cursor**: \`req.query.after\` is an id; only todos with \`id > after\` are returned. Absent → 0.
       Anything that is not a non-negative integer string → 400 \`{ error: 'after must be a non-negative integer' }\`.
    4. **Limit**: \`req.query.limit\` parsed with \`parseInt\`; missing or NaN → 10; clamped to [1, 50].
    5. Respond 200 \`{ data, nextAfter }\`: \`data\` holds copies of up to \`limit\` todos, and \`nextAfter\` is the last
       returned id when more of the user's todos remain after it, else \`null\`.
  `,
  difficulty: 2,
  starter: code`
    export function makeListMine({ todos, nowMs }) {
      return (req, res) => {
        // your code here
      };
    }
  `,
  solution: code`
    function authenticate(req, nowMs) {
      const header = req.headers?.authorization;
      if (typeof header !== 'string' || !header.startsWith('Bearer ') || header.length <= 7) {
        return { ok: false, error: 'missing token' };
      }
      let payload = null;
      try {
        payload = JSON.parse(Buffer.from(header.slice(7), 'base64url').toString());
      } catch {
        payload = null;
      }
      if (payload === null || typeof payload !== 'object' || typeof payload.sub !== 'string' || typeof payload.exp !== 'number') {
        return { ok: false, error: 'invalid token' };
      }
      if (payload.exp <= nowMs) return { ok: false, error: 'token expired' };
      return { ok: true, userId: payload.sub };
    }

    export function makeListMine({ todos, nowMs }) {
      return (req, res) => {
        const auth = authenticate(req, nowMs);
        if (!auth.ok) {
          res.status(401).json({ error: auth.error });
          return;
        }
        const query = req.query ?? {};
        let after = 0;
        if (query.after !== undefined) {
          if (typeof query.after !== 'string' || !/^\\d+$/.test(query.after)) {
            res.status(400).json({ error: 'after must be a non-negative integer' });
            return;
          }
          after = Number(query.after);
        }
        let limit = Number.parseInt(query.limit, 10);
        if (Number.isNaN(limit)) limit = 10;
        limit = Math.min(50, Math.max(1, limit));

        const mine = todos.filter((t) => t.ownerId === auth.userId && t.id > after);
        const data = mine.slice(0, limit).map((t) => ({ ...t }));
        const nextAfter = mine.length > limit ? data[data.length - 1].id : null;
        res.status(200).json({ data, nextAfter });
      };
    }
  `,
  tests: [
    {
      name: 'only the caller\'s todos, paged by cursor',
      code:
        "assert.equal(typeof mod.makeListMine, 'function', 'export makeListMine');\n" +
        'const todos = [];\n' +
        "for (let i = 1; i <= 9; i++) todos.push({ id: i, title: 't' + i, done: false, ownerId: i % 3 === 0 ? 'bob' : 'ada' });\n" +
        'const handle = mod.makeListMine({ todos, nowMs: 1000 });\n' +
        "const token = Buffer.from(JSON.stringify({ sub: 'ada', exp: 5000 })).toString('base64url');\n" +
        MK_RES +
        'let res = mkRes();\n' +
        "handle({ method: 'GET', path: '/todos/mine', headers: { authorization: 'Bearer ' + token }, query: { limit: '4' } }, res);\n" +
        'assert.equal(res.statusCode, 200);\n' +
        'assert.deepStrictEqual(res.body.data.map((t) => t.id), [1, 2, 4, 5]);\n' +
        'assert.equal(res.body.nextAfter, 5);\n' +
        'res = mkRes();\n' +
        "handle({ method: 'GET', path: '/todos/mine', headers: { authorization: 'Bearer ' + token }, query: { limit: '4', after: '5' } }, res);\n" +
        'assert.deepStrictEqual(res.body.data.map((t) => t.id), [7, 8]);\n' +
        "assert.equal(res.body.nextAfter, null, 'no more pages');\n" +
        'const exact = mkRes();\n' +
        "handle({ method: 'GET', path: '/todos/mine', headers: { authorization: 'Bearer ' + token }, query: { limit: '2', after: '5' } }, exact);\n" +
        "assert.deepStrictEqual([exact.body.data.map((t) => t.id), exact.body.nextAfter], [[7, 8], null], 'exactly limit rows left: no next page');\n" +
        "res.body.data[0].title = 'changed';\n" +
        "assert.equal(todos[6].title, 't7', 'return copies, not the stored objects');",
    },
    {
      name: 'the query string cannot widen the scope',
      code:
        "const todos = [{ id: 1, title: 'mine', done: false, ownerId: 'ada' }, { id: 2, title: 'secret', done: false, ownerId: 'bob' }];\n" +
        'const handle = mod.makeListMine({ todos, nowMs: 0 });\n' +
        "const token = Buffer.from(JSON.stringify({ sub: 'ada', exp: 10 })).toString('base64url');\n" +
        MK_RES +
        'const res = mkRes();\n' +
        "handle({ headers: { authorization: 'Bearer ' + token }, query: { ownerId: 'bob' } }, res);\n" +
        "assert.deepStrictEqual(res.body.data.map((t) => t.title), ['mine']);",
    },
    {
      name: '401 trio and 400 for a bad cursor',
      code:
        "const handle = mod.makeListMine({ todos: [{ id: 1, title: 'a', done: false, ownerId: 'ada' }], nowMs: 1000 });\n" +
        MK_RES +
        'let res = mkRes();\n' +
        'handle({ headers: {}, query: {} }, res);\n' +
        "assert.deepStrictEqual([res.statusCode, res.body], [401, { error: 'missing token' }]);\n" +
        'res = mkRes();\n' +
        "handle({ headers: { authorization: 'Bearer %%%' }, query: {} }, res);\n" +
        "assert.deepStrictEqual([res.statusCode, res.body], [401, { error: 'invalid token' }]);\n" +
        "const old = Buffer.from(JSON.stringify({ sub: 'ada', exp: 1000 })).toString('base64url');\n" +
        'res = mkRes();\n' +
        "handle({ headers: { authorization: 'Bearer ' + old }, query: {} }, res);\n" +
        "assert.deepStrictEqual([res.statusCode, res.body], [401, { error: 'token expired' }]);\n" +
        "const ok = Buffer.from(JSON.stringify({ sub: 'ada', exp: 9999 })).toString('base64url');\n" +
        "for (const after of ['-1', 'abc', '2.5']) {\n" +
        '  res = mkRes();\n' +
        "  handle({ headers: { authorization: 'Bearer ' + ok }, query: { after } }, res);\n" +
        "  assert.equal(res.statusCode, 400, 'after=' + after + ' should be rejected');\n" +
        "  assert.deepStrictEqual(res.body, { error: 'after must be a non-negative integer' });\n" +
        '}',
    },
    {
      name: 'limit defaults to 10 and clamps to [1, 50]',
      code:
        'const todos = [];\n' +
        "for (let i = 1; i <= 60; i++) todos.push({ id: i, title: 't' + i, done: false, ownerId: 'ada' });\n" +
        'const handle = mod.makeListMine({ todos, nowMs: 0 });\n' +
        "const token = Buffer.from(JSON.stringify({ sub: 'ada', exp: 10 })).toString('base64url');\n" +
        MK_RES +
        'let res = mkRes();\n' +
        "handle({ headers: { authorization: 'Bearer ' + token }, query: {} }, res);\n" +
        'assert.equal(res.body.data.length, 10);\n' +
        'assert.equal(res.body.nextAfter, 10);\n' +
        'res = mkRes();\n' +
        "handle({ headers: { authorization: 'Bearer ' + token }, query: { limit: '500' } }, res);\n" +
        'assert.equal(res.body.data.length, 50);\n' +
        'res = mkRes();\n' +
        "handle({ headers: { authorization: 'Bearer ' + token }, query: { limit: '0' } }, res);\n" +
        'assert.equal(res.body.data.length, 1);',
    },
  ],
  hints: [
    'Reuse the auth stage from the final boss unchanged; it decides who `sub` is.',
    'Filter by `ownerId === sub` BEFORE paging, so `nextAfter` only considers the caller\'s rows.',
    'Validate `after` with `/^\\d+$/`; `nextAfter` is the last returned id only when more matching rows exist.',
  ],
  explanation:
    'Authorization here is a data filter: the owner comes from the verified token, never from the request, so no query parameter can widen what a user sees. Cursor paging over ascending ids (`id > after`) stays stable when rows are inserted or deleted between requests, unlike page numbers. The `nextAfter` check (more rows than the limit) is the same "is there another page" logic as `hasNextPage`, applied to the scoped list.',
});
