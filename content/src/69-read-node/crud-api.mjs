import { lesson, module_, quiz, matchEx, stepsEx, code } from '../_lib.mjs';
import { hunt, fixEx, checkedQuiz, traceViz, annotateViz, fence, has, t } from '../_reading.mjs';

const C = 'read-node';
const M = 'crud-api';
const ref = (lessonId, slug) => `${C}/${M}/${lessonId}/${slug}`;

// ---------------------------------------------------------------- lesson: repositories (real SQLite)
const REPO = code`
  import { DatabaseSync } from 'node:sqlite';

  function openDb() {
    const db = new DatabaseSync(':memory:');
    db.exec(\`CREATE TABLE tasks (
      id INTEGER PRIMARY KEY,
      owner_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      version INTEGER NOT NULL DEFAULT 1
    )\`);
    return db;
  }

  function createRepo(db) {
    return {
      create(ownerId, title) {
        const r = db.prepare('INSERT INTO tasks (owner_id, title) VALUES (?, ?)').run(ownerId, title);
        return Number(r.lastInsertRowid);
      },
      list(ownerId, { status, after = 0, limit = 2 } = {}) {
        const where = ['owner_id = ?', 'id > ?'];
        const params = [ownerId, after];
        if (status) { where.push('status = ?'); params.push(status); }
        const sql = \`SELECT id, title, status FROM tasks WHERE \${where.join(' AND ')} ORDER BY id LIMIT ?\`;
        const rows = db.prepare(sql).all(...params, limit + 1);
        const items = rows.slice(0, limit).map((r) => ({ ...r }));
        return { items, next: rows.length > limit ? items[items.length - 1].id : null };
      },
      get(ownerId, id) {
        const row = db.prepare('SELECT id, title, status, version FROM tasks WHERE id = ? AND owner_id = ?').get(id, ownerId);
        return row ? { ...row } : null;
      },
      rename(ownerId, id, title, version) {
        const r = db.prepare('UPDATE tasks SET title = ?, version = version + 1 WHERE id = ? AND owner_id = ? AND version = ?').run(title, id, ownerId, version);
        return r.changes === 1;
      },
    };
  }
`;
const SEED = `const db = openDb();
const repo = createRepo(db);
for (const [owner, title] of [[1, 'Write spec'], [1, 'Fix login'], [2, 'Payroll export'], [1, 'Deploy'], [1, 'Retro']]) repo.create(owner, title);
db.prepare("UPDATE tasks SET status = 'done' WHERE id = 2").run();
const show = (x) => console.log(JSON.stringify(x));
const all = (owner, opts = {}) => { const ids = []; let after = 0; for (let i = 0; i < 10 && after !== null; i++) { const page = repo.list(owner, { ...opts, after }); ids.push(...page.items.map((t) => t.id)); after = page.next; } return ids; };`;

const repoMd = `
## Repository code: the SQL behind every CRUD screen

A repository wraps the database so the rest of the app never writes SQL. It is short code with high stakes: one line decides whether users can see each other's data. When you read one, check every statement against four rules:

1. **Every value is a bound parameter (\`?\`).** Values never go into the SQL string by concatenation or template literals. Only *trusted* fragments (column names from a whitelist, \`AND\`) may be joined in.
2. **Every query is scoped to the caller:** \`WHERE ... AND owner_id = ?\` on reads, updates **and** deletes.
3. **Writes report what happened:** \`changes === 1\` tells "updated" apart from "nothing matched" (wrong id, wrong owner, or a stale version).
4. **Pagination is stable:** keyset pagination (\`id > ?\` with \`ORDER BY id\`), fetching **one extra row** to know whether a next page exists.

The snippets in this lesson run against a real in-memory SQLite database (\`node:sqlite\`).

### Worked example

${annotateViz({
  title: 'tasks/repo.js',
  code: REPO,
  regions: [
    { lines: [3, 13], kind: 'state', label: 'Schema', note: 'Every task has an owner and a version for optimistic concurrency.' },
    { lines: [17, 20], kind: 'io', label: 'create', note: 'Bound parameters; returns the new id.' },
    { lines: [21, 29], kind: 'flow', label: 'Keyset pagination', note: 'Only trusted fragments are joined into the SQL; every value is a parameter. It fetches `limit + 1` rows to find out whether another page exists.' },
    { lines: [30, 33], kind: 'risk', label: 'Scoped read', note: 'Another owner\'s id returns `null`, just like a missing id.' },
    { lines: [34, 37], kind: 'state', label: 'Compare-and-set update', note: 'Matches id, owner **and** version. `changes === 1` means it really happened.' },
  ],
})}

${await traceViz({
  title: 'Paging through owner 1\'s tasks, two at a time',
  code: REPO + '\n\n' + SEED + '\nshow(all(1));',
  probes: { 26: ['params', 'sql'], 28: ['rows.map((r) => r.id)', 'limit'] },
  notes: {
    26: ['Page 1: everything after id 0, for owner 1 only.', 'Page 2: after id 2, the last id the client saw.'],
    28: ['Three rows came back for a limit of 2, so there is a next page, starting after id 2.', 'Only two rows (4 and 5) came back for a limit of 2, so this is the last page: `next` is `null`.'],
  },
  maxSteps: 30,
})}

Notice that the second page ends the loop by itself: it asked for three rows, got two, and so knows there is nothing after id 5. Without the extra row, the client would have to request an empty third page to find out.

### Common mistakes

- \`WHERE status = '\${status}'\`: SQL injection, whatever the type annotations say.
- Scoping the \`SELECT\` by owner but not the \`UPDATE\` or \`DELETE\`.
- Ignoring \`changes\`, so a stale or foreign write is reported as success.
- Building the next cursor from the *extra* row instead of the last returned row, which skips one record per page.
`;

const repoHunts = await hunt(REPO, { prelude: SEED, skills: ['injection-defense'] }, [
  { slug: 'spot-sql-injection', title: 'A status filter that leaks other users\' tasks',
    from: "if (status) { where.push('status = ?'); params.push(status); }", to: "if (status) where.push(`status = '${status}'`);",
    prompt: 'A security researcher calls the list endpoint as user 1 with `?status=x\' OR owner_id = 2 OR \'a\'=\'b` and gets back user 2\'s "Payroll export" task. Click the line that causes it.',
    driver: "show(repo.list(1, { status: \"x' OR owner_id = 2 OR 'a'='b\", limit: 5 }).items.map((t) => t.title));\nshow(repo.list(1, { status: 'done' }).items.map((t) => t.id));", buggy: '["Payroll export"]\n[2]', fixed: '[]\n[2]',
    hints: ['Which value ends up inside the SQL text itself instead of being bound?'],
    explanation: 'The status is pasted into the SQL string, so the attacker\'s quote ends the string literal and the rest becomes SQL: `... AND status = \'x\' OR owner_id = 2 OR ...`. Since `AND` binds tighter than `OR`, the owner scope no longer applies. Bind every value with `?`. Joining fixed fragments like `status = ?` is safe; joining values never is.' },
  { slug: 'spot-update-unscoped', title: 'Users can rename other users\' tasks', skills: ['authorization'],
    from: "WHERE id = ? AND owner_id = ? AND version = ?').run(title, id, ownerId, version);", to: "WHERE id = ? AND version = ?').run(title, id, version);",
    prompt: 'User 1 renamed user 2\'s task 3 by guessing its id. `GET` correctly returns 404 for it, but the rename went through. Click the line that causes it.',
    driver: "show([repo.get(1, 3), repo.rename(1, 3, 'pwned', 1), repo.get(2, 3).title]);", buggy: '[null,true,"pwned"]', fixed: '[null,false,"Payroll export"]',
    hints: ['Compare the `WHERE` clause of `get` with the one in `rename`.'],
    explanation: 'The `SELECT` is scoped to the owner, but the `UPDATE` is not, so any user who knows (or guesses) an id can write to it. This is an "insecure direct object reference" (IDOR). Every statement needs its own scope, because handlers do not always read before they write.' },
  { slug: 'spot-cursor-from-extra', title: 'Every page skips a task', skills: ['pagination'],
    from: 'next: rows.length > limit ? items[items.length - 1].id : null', to: 'next: rows.length > limit ? rows[rows.length - 1].id : null',
    prompt: 'Paging through owner 1\'s tasks (ids 1, 2, 4, 5) two at a time returns **1, 2, 5**. Task 4 never appears. Click the line that causes it.',
    driver: 'show(all(1));', buggy: '[1,2,5]', fixed: '[1,2,4,5]',
    hints: ['The query fetches one extra row. Should that row become the cursor?'],
    explanation: 'The extra row exists only to answer "is there more?". It was not returned to the client. Using it as the cursor (`id > 4`) means the next page starts after a row nobody saw, so one record per page is skipped. The cursor must be the last row actually returned.' },
  { slug: 'spot-limit-plus-one', title: 'There is never a second page', skills: ['pagination'],
    from: '.all(...params, limit + 1);', to: '.all(...params, limit);',
    prompt: 'The task list shows the first two tasks and no "Load more" button, even though owner 1 has four tasks. Click the line that causes it.',
    driver: 'show(repo.list(1));\nshow(all(1));', buggy: '{"items":[{"id":1,"title":"Write spec","status":"open"},{"id":2,"title":"Fix login","status":"done"}],"next":null}\n[1,2]', fixed: '{"items":[{"id":1,"title":"Write spec","status":"open"},{"id":2,"title":"Fix login","status":"done"}],"next":2}\n[1,2,4,5]',
    hints: ['How can `rows.length > limit` ever be true?'],
    explanation: 'The "is there more?" check needs one more row than the page size. With `LIMIT limit`, `rows.length > limit` is never true, so `next` is always `null`. The two lines (`limit + 1` in the query, `> limit` in the check) only work as a pair. Read them together.' },
  { slug: 'spot-ignore-changes', title: '"Saved", but nothing changed', skills: ['consistency'],
    from: 'return r.changes === 1;', to: 'return true;',
    prompt: 'Two tabs edit the same task. The second tab\'s save (sent with the old version) shows "Saved", but the title doesn\'t change. The user loses their edit without knowing. Click the line that causes it.',
    driver: "show([repo.rename(1, 1, 'A', 1), repo.rename(1, 1, 'B', 1), repo.get(1, 1)]);", buggy: '[true,true,{"id":1,"title":"A","status":"open","version":2}]', fixed: '[true,false,{"id":1,"title":"A","status":"open","version":2}]',
    hints: ['The `UPDATE` matched no rows the second time. Who checks that?'],
    explanation: 'The version check in the `WHERE` clause did its job: the stale update matched zero rows. But the repository ignores `changes` and reports success, so the handler returns 200 instead of 409/412. Compare-and-set only works if someone reads the result.' },
]);

const repos = lesson('repositories', 'Reading Repository Code (SQLite)', repoMd, [
  ...repoHunts,
  fixEx({
    slug: 'fix-search-like', title: 'Fix: search is injectable and treats % as a wildcard', difficulty: 3, skills: ['code-reading', 'injection-defense', 'sql-transactions'],
    prompt: '`searchTasks(db, ownerId, q)` powers the search box. It must return `{ id, title }` rows of **that owner** whose title contains `q` literally (case-insensitive for ASCII, as SQLite\'s `LIKE` is), ordered by id. Today it pastes `q` into the SQL, so `\' OR 1=1 --` returns everyone\'s tasks, and searching for `100%` matches every title containing "100". Fix it with bound parameters and escaped `LIKE` wildcards (`%`, `_` and the escape character itself). The table is `tasks(id, owner_id, title)`.',
    buggy: code`
      export function searchTasks(db, ownerId, q) {
        const sql = \`SELECT id, title FROM tasks WHERE owner_id = \${ownerId} AND title LIKE '%\${q}%' ORDER BY id\`;
        return db.prepare(sql).all().map((r) => ({ ...r }));
      }
    `,
    fixed: code`
      export function searchTasks(db, ownerId, q) {
        const escaped = String(q).replace(/[\\\\%_]/g, (c) => '\\\\' + c);
        const sql = "SELECT id, title FROM tasks WHERE owner_id = ? AND title LIKE ? ESCAPE '\\\\' ORDER BY id";
        return db.prepare(sql).all(ownerId, '%' + escaped + '%').map((r) => ({ ...r }));
      }
    `,
    tests: [
      t('setup + plain search', has('searchTasks') + `
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(':memory:');
        db.exec('CREATE TABLE tasks (id INTEGER PRIMARY KEY, owner_id INTEGER, title TEXT)');
        for (const [o, t] of [[1, 'Write spec'], [1, 'Hit 100% coverage'], [1, 'Hit 1000 users'], [2, 'Secret spec'], [1, 'snake_case cleanup'], [1, 'snakeXcase'], [1, 'path\\\\to']]) db.prepare('INSERT INTO tasks (owner_id, title) VALUES (?, ?)').run(o, t);
        globalThis.__db = db;
        assert.deepStrictEqual(mod.searchTasks(db, 1, 'SPEC'), [{ id: 1, title: 'Write spec' }]);`),
      t('injection attempt finds nothing', `assert.deepStrictEqual(mod.searchTasks(globalThis.__db, 1, "' OR 1=1 --"), []);`),
      t('% is literal', `assert.deepStrictEqual(mod.searchTasks(globalThis.__db, 1, '100%').map((r) => r.id), [2]);`),
      t('_ is literal', `assert.deepStrictEqual(mod.searchTasks(globalThis.__db, 1, 'snake_case').map((r) => r.id), [5]);`),
      t('backslash is literal and owner scope holds', `assert.deepStrictEqual(mod.searchTasks(globalThis.__db, 1, 'h\\\\t').map((r) => r.id), [7]); assert.deepStrictEqual(mod.searchTasks(globalThis.__db, 2, 'spec').map((r) => r.id), [4]);`),
    ],
    hints: ['Use `?` for both the owner id and the pattern.', 'A bound value is safe from injection, but `LIKE` still interprets `%` and `_` inside it.', 'Escape `\\`, `%` and `_` with a backslash, and add `ESCAPE \'\\\'` to the `LIKE`.'],
    explanation: 'Binding parameters stops injection, but `LIKE` patterns have their own mini-language: `%` and `_` are wildcards even in a bound value. So user input needs escaping **for LIKE** (with an `ESCAPE` clause), on top of binding **for SQL**. Reading search code, check both layers.',
  }),
  quiz({
    slug: 'quiz-bound-like', title: 'Is binding enough?', difficulty: 2, skills: ['code-reading', 'injection-defense'],
    reviewOf: ref('repositories', 'fix-search-like'),
    prompt: '`db.prepare("SELECT * FROM tasks WHERE owner_id = ? AND title LIKE ?").all(userId, "%" + q + "%")`. A user searches for `_`. What happens?',
    options: ['Every task with at least one character in its title matches: `_` is a LIKE wildcard', 'Only titles containing an underscore match', 'An SQL error: `_` must be escaped', 'Nothing matches'],
    answer: 0,
    hints: ['Binding protects the SQL. Does it change what LIKE does with the pattern?'],
    explanation: 'The value is bound, so there is no injection, but `LIKE` still treats `_` as "any single character" and `%` as "anything". The query is safe yet wrong. Escape wildcards and add an `ESCAPE` clause.',
  }),
  await checkedQuiz({
    slug: 'quiz-repo-results', title: 'What does the repository return?', difficulty: 2, skills: ['code-reading', 'authorization'],
    prompt: 'Using the lesson\'s **original** repository and seed data (owner 1 has tasks 1, 2, 4, 5; owner 2 has task 3; task 2 is done), what does this print?\n\n' + fence(code`
      show([
        repo.get(2, 1),
        repo.list(1, { status: 'done' }).items.map((t) => t.id),
        repo.rename(1, 4, 'Ship it', 1),
        repo.rename(1, 4, 'Ship it again', 1),
        repo.list(1, { after: 2 }).next,
      ]);
    `),
    run: { title: 'five calls', code: REPO + '\n\n' + SEED + "\nshow([repo.get(2, 1), repo.list(1, { status: 'done' }).items.map((t) => t.id), repo.rename(1, 4, 'Ship it', 1), repo.rename(1, 4, 'Ship it again', 1), repo.list(1, { after: 2 }).next]);", probes: { 36: ['r.changes'] } },
    options: ['[null,[2],true,false,null]', '[null,[2],true,true,null]', '[{"id":1},[2],true,false,4]', '[null,[2],true,false,4]'],
    answer: '[null,[2],true,false,null]',
    hints: ['After id 2, owner 1 has exactly two tasks, and the page size is 2.'],
    explanation: 'Owner 2 can\'t see task 1 (`null`). Only task 2 is done. The first rename matches version 1; the second uses the now-stale version 1 and changes nothing (`false`). After id 2 there are exactly two rows (4 and 5), no extra row, so `next` is `null`.',
  }),
]);

// ---------------------------------------------------------------- lesson: REST handlers
const HANDLERS = code`
  // tasks/routes.js: handlers return { status, headers, body }; the framework sends them
  const store = new Map([[1, { id: 1, ownerId: 7, title: 'Write spec', version: 3 }]]);
  let nextId = 2;
  const send = (status, body, headers = {}) => ({ status, headers, body });

  function createTask(req) {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    if (!title) return send(422, { errors: { title: 'required' } });
    const task = { id: nextId++, ownerId: req.user.id, title, version: 1 };
    store.set(task.id, task);
    return send(201, task, { location: \`/tasks/\${task.id}\` });
  }

  function getTask(req) {
    const task = store.get(Number(req.params.id));
    if (!task || task.ownerId !== req.user.id) return send(404, { error: 'not found' });
    return send(200, task, { etag: \`"\${task.version}"\` });
  }

  function updateTask(req) {
    const task = store.get(Number(req.params.id));
    if (!task || task.ownerId !== req.user.id) return send(404, { error: 'not found' });
    if (req.headers['if-match'] !== \`"\${task.version}"\`) return send(412, { error: 'stale version', current: task.version });
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : task.title;
    if (!title) return send(422, { errors: { title: 'required' } });
    const next = { ...task, title, version: task.version + 1 };
    store.set(task.id, next);
    return send(200, next, { etag: \`"\${next.version}"\` });
  }

  function deleteTask(req) {
    const task = store.get(Number(req.params.id));
    if (task && task.ownerId !== req.user.id) return send(404, { error: 'not found' });
    store.delete(Number(req.params.id));
    return send(204, null);
  }
`;
const REQS = `const kim = { id: 7 };
const lee = { id: 8 };
const req = (user, params = {}, body, headers = {}) => ({ user, params, body, headers });
const status = (res) => res.status;`;

const restMd = `
## REST handlers: the status code is part of the answer

A CRUD API is a contract, and the status codes are half of it. Clients branch on them: 201 means "created, here is where", 404 means "not there, for you", 412 means "reload, someone else changed it", 401 means "log in again". Reading a handler, check each \`return\` against the convention:

| situation | status |
|---|---|
| created | **201** + \`Location\` header |
| read / updated | **200** (or **204** with no body) |
| validation failed | **422** (or 400) with field errors |
| not found, **or not yours** | **404**: never reveal that someone else's record exists |
| stale write (\`If-Match\` doesn't match the current \`ETag\`) | **412** (or 409) |
| deleted | **204** |
| already gone | **204** in these handlers (a **404** is equally valid; document which) |

A note on that last row: DELETE is **idempotent** because repeating it leaves the server in the same state (the task is gone), not because the response repeats. Idempotency is about server state, never about the status code, so an API that answers the second DELETE with 404 is just as idempotent. These handlers choose 204 for "already gone" so a client retrying after a timeout sees success; that is a contract decision, and the code must apply it consistently.

### Worked example

${annotateViz({
  title: 'tasks/routes.js',
  code: HANDLERS,
  regions: [
    { lines: [6, 12], kind: 'io', label: 'POST /tasks', note: 'Validate, then create with the **server-chosen** id and owner. 201 + Location.' },
    { lines: [14, 18], kind: 'risk', label: 'GET /tasks/:id', note: 'Path params are strings: `Number(...)` before the Map lookup. Not yours → 404. The ETag carries the version.' },
    { lines: [20, 29], kind: 'flow', label: 'PATCH /tasks/:id', note: 'Owner check → version check against `If-Match` → validate → write a new object and return the new ETag.' },
    { lines: [31, 36], kind: 'state', label: 'DELETE /tasks/:id', note: 'Someone else\'s task → 404. A missing task → 204, this API\'s documented choice so retries look like success (404 would be valid too).' },
  ],
})}

${await traceViz({
  title: 'Two tabs edit the same task',
  code: HANDLERS + '\n\n' + REQS + `
const tabA = getTask(req(kim, { id: '1' }));
const tabB = getTask(req(kim, { id: '1' }));
console.log(status(updateTask(req(kim, { id: '1' }, { title: 'Spec v2' }, { 'if-match': tabA.headers.etag }))));
console.log(status(updateTask(req(kim, { id: '1' }, { title: 'Spec v3' }, { 'if-match': tabB.headers.etag }))));
console.log(status(deleteTask(req(lee, { id: '1' }))), status(deleteTask(req(kim, { id: '1' }))), status(deleteTask(req(kim, { id: '1' }))));`,
  probes: { 23: ["req.headers['if-match']", 'task.version'], 33: ['req.user.id', 'task?.ownerId'] },
  notes: {
    23: ['Tab A sends `"3"`, the current version: accepted, and the version becomes 4.', 'Tab B still has `"3"`, but the task is at version 4 now, so 412: tab B must reload instead of overwriting tab A.'],
    33: ['Lee is not the owner: 404, the same as if it did not exist.', 'Kim deletes it: 204.', 'Kim deletes it again: it is already gone, so the state does not change (that is what idempotent means), and this API\'s contract answers 204 again.'],
  },
})}

### Common mistakes

- \`store.get(req.params.id)\`: path params are strings, so a Map keyed by numbers never matches.
- Comparing the \`If-Match\` header (a quoted string) with a number.
- Taking \`ownerId\` (or \`id\`, \`role\`, \`version\`) from the request body.
- Checking ownership only when the record exists and is not yours, but not when deciding whether to delete.
- Treating "invalid value" as "no change" (silently ignoring a bad field instead of returning 422).
`;

const restHunts = await hunt(HANDLERS, { prelude: REQS, skills: ['http-semantics'] }, [
  { slug: 'spot-string-param', title: 'GET /tasks/1 is always 404',
    from: "function getTask(req) {\n  const task = store.get(Number(req.params.id));", to: "function getTask(req) {\n  const task = store.get(req.params.id);",
    prompt: 'Creating and updating tasks works, but `GET /tasks/1` returns 404 for its owner. Click the line that causes it.',
    driver: "console.log(status(getTask(req(kim, { id: '1' }))), status(updateTask(req(kim, { id: '1' }, { title: 'x' }, { 'if-match': '\"3\"' }))));", buggy: '404 200', fixed: '200 200',
    hints: ['What type is `req.params.id`, and what type are the Map\'s keys?'],
    explanation: 'Path parameters are always strings. `Map` keys compare with SameValueZero, so `"1"` and `1` are different keys and the lookup misses. The other handlers convert with `Number(...)`, and this one forgot. When one handler of a set misbehaves, diff it against its siblings.' },
  { slug: 'spot-etag-compare', title: 'Every update fails with 412', skills: ['consistency'],
    from: "if (req.headers['if-match'] !== `\"${task.version}\"`)", to: "if (req.headers['if-match'] != task.version)",
    prompt: 'The client copies the ETag from `GET` into `If-Match`, exactly as documented, yet every `PATCH` returns **412 stale version**. Click the line that causes it.',
    driver: "const etag = getTask(req(kim, { id: '1' })).headers.etag;\nconsole.log(etag, status(updateTask(req(kim, { id: '1' }, { title: 'x' }, { 'if-match': etag }))));", buggy: '"3" 412', fixed: '"3" 200',
    hints: ['ETags are quoted strings. What is `\'"3"\' != 3`?'],
    explanation: 'The ETag is the quoted string `"3"` (quotes included, per HTTP). Even loose `!=` converts `"\\"3\\""` to `NaN`, not 3, so the comparison always says "stale". Compare the header with exactly the format you sent in the ETag.' },
  { slug: 'spot-owner-from-body', title: 'Creating tasks in someone else\'s account', skills: ['authorization', 'crud-validation'],
    from: 'ownerId: req.user.id, title, version: 1', to: 'ownerId: req.body.ownerId ?? req.user.id, title, version: 1',
    prompt: 'A user created a task that appeared in **another user\'s** list, by adding `"ownerId": 8` to the request body. Click the line that causes it.',
    driver: "const res = createTask(req(kim, {}, { title: 'Phish', ownerId: 8 }));\nconsole.log(res.status, res.body.ownerId, res.headers.location);", buggy: '201 8 /tasks/2', fixed: '201 7 /tasks/2',
    hints: ['Where should the owner of a new record come from?'],
    explanation: 'The owner comes from the authenticated session (`req.user`), never from the body. Fields like `ownerId`, `id`, `role` and `version` are the server\'s to decide. Accepting them from clients is mass assignment, the same class of bug as copying a whole body into the stored record.' },
  { slug: 'spot-delete-unscoped', title: 'Any user can delete any task', skills: ['authorization'],
    from: "if (task && task.ownerId !== req.user.id) return send(404, { error: 'not found' });\n  store.delete", to: "if (!task) return send(404, { error: 'not found' });\n  store.delete",
    prompt: 'Lee deleted Kim\'s task with `DELETE /tasks/1`. Also, deleting a task twice now returns 404 the second time, which breaks the client\'s retry logic. Click the line that causes it.',
    driver: "console.log(status(deleteTask(req(lee, { id: '1' }))), store.has(1), status(deleteTask(req(kim, { id: '1' }))));", buggy: '204 false 404', fixed: '404 true 204',
    hints: ['Which question does the guard ask: "does it exist?" or "is it yours?"'],
    explanation: 'The guard checks existence instead of ownership, so anyone can delete anything, and a repeated delete becomes a 404. The original rule covers both: "exists but not yours" → 404, otherwise delete (a no-op if already gone) → 204. A 404 for "already gone" would also be a valid design, but this API documents 204 so clients can treat a retried delete as success; the bug breaks that contract.' },
  { slug: 'spot-silent-ignore', title: 'Blank titles are silently ignored', skills: ['crud-validation'],
    from: "const title = typeof req.body?.title === 'string' ? req.body.title.trim() : task.title;", to: 'const title = req.body?.title?.trim() || task.title;',
    prompt: 'Sending `{ "title": "   " }` to `PATCH /tasks/1` returns **200**, and the title is unchanged. The client thinks the edit worked. The API contract says a blank title is a 422. Click the line that causes it.',
    driver: "const r = updateTask(req(kim, { id: '1' }, { title: '   ' }, { 'if-match': '\"3\"' }));\nconsole.log(r.status, JSON.stringify(r.body));", buggy: '200 {"id":1,"ownerId":7,"title":"Write spec","version":4}', fixed: '422 {"errors":{"title":"required"}}',
    hints: ['What does `"" || task.title` evaluate to?'],
    explanation: 'The `||` fallback turns "present but blank" into "absent", so invalid input silently becomes a no-op that still bumps the version. The original distinguishes the two: absent → keep the title; present → must be a non-blank string. Silent fallbacks hide client bugs; a 422 surfaces them.' },
]);

const rest = lesson('rest-handlers', 'REST Handlers: Status Codes & Contracts', restMd, [
  ...restHunts,
  await checkedQuiz({
    slug: 'quiz-status-script', title: 'Predict the status codes', difficulty: 2, skills: ['code-reading', 'http-semantics'],
    prompt: 'Using the lesson\'s **original** handlers, what does this client script print?\n\n' + fence(code`
      const created = createTask(req(lee, {}, { title: ' Plan ' }));
      console.log([
        created.status,
        status(createTask(req(lee, {}, { title: '' }))),
        status(getTask(req(kim, { id: String(created.body.id) }))),
        status(updateTask(req(lee, { id: '2' }, { title: 'x' }, {}))),
        status(deleteTask(req(lee, { id: '99' }))),
      ].join(' '));
    `),
    run: { title: 'a client script', code: HANDLERS + '\n\n' + REQS + "\nconst created = createTask(req(lee, {}, { title: ' Plan ' }));\nconsole.log([created.status, status(createTask(req(lee, {}, { title: '' }))), status(getTask(req(kim, { id: String(created.body.id) }))), status(updateTask(req(lee, { id: '2' }, { title: 'x' }, {}))), status(deleteTask(req(lee, { id: '99' })))].join(' '));", probes: { 7: ['req.body'] } },
    options: ['201 422 404 412 204', '201 422 403 412 404', '200 422 404 200 204', '201 400 404 412 404'],
    answer: '201 422 404 412 204',
    hints: ['Kim is not the owner of Lee\'s new task.', 'The update has no `If-Match` header at all.'],
    explanation: 'Create → 201. A blank title → 422. Kim reading Lee\'s task → 404 (not 403, which would confirm it exists). The update without `If-Match` fails the version check → 412. Deleting a task that doesn\'t exist → 204, because these handlers only return 404 for a task that exists and belongs to someone else. That is a contract choice, not something idempotency requires: idempotency means repeating the DELETE leaves the same server state, and an API answering 404 here would be just as idempotent.',
  }),
  matchEx({
    slug: 'match-status-codes', title: 'Status code → meaning for the client', skills: ['code-reading', 'http-semantics'],
    prompt: 'Match each status code to what a well-behaved client does when it receives it.',
    pairs: [
      ['201 Created', 'Read the Location header for the new URL'],
      ['401 Unauthorized', 'Send the user to log in again'],
      ['404 Not Found', 'Show "not found" and stop'],
      ['412 Precondition Failed', 'Reload the record and reapply the edit'],
      ['422 Unprocessable', 'Show field errors next to the inputs'],
      ['503 Service Unavailable', 'Retry later with backoff'],
    ],
    explanation: 'Status codes drive client behavior. A wrong code is a functional bug, even when the body looks right.',
  }),
  stepsEx({
    slug: 'walk-404-vs-403', title: '404 or 403 for someone else\'s record?', skills: ['code-reading', 'authorization'],
    prompt: 'A teammate wants `getTask` to return **403** when the task exists but belongs to someone else, "because it is more accurate". Evaluate the change.',
    steps: [
      { text: 'With the change, a user who requests `/tasks/1`, `/tasks/2`, … gets 403 for ids that exist and 404 for ids that don\'t.',
        question: 'What can an attacker learn from that?', options: ['Which ids exist, and so how many records there are and how fast they grow', 'Nothing new', 'The contents of the records', 'Other users\' passwords'], answer: 0 },
      { text: 'Enumerating ids reveals which records exist, how many customers or orders there are, and how fast they grow. With 404 for both cases, the responses are indistinguishable.',
        question: 'When is 403 the right code?', options: ['When the user may know the record exists but may not perform this action on it', 'Never', 'For every authorization failure', 'Only for admins'], answer: 0 },
      { text: '403 fits when the caller can already see the record but may not change it (a team member viewing a task they can\'t edit). For records the caller should not know about at all, 404 is the safer answer. Tenant- and owner-scoped lookups give you that behavior for free.' },
    ],
    explanation: 'Status codes leak information. Choosing between 403 and 404 is a security decision about what a caller is allowed to learn.',
  }),
]);

// ---------------------------------------------------------------- lesson: transactions and N+1
const ORDERS = code`
  import { DatabaseSync } from 'node:sqlite';

  const db = new DatabaseSync(':memory:');
  db.exec(\`
    CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, stock INTEGER NOT NULL CHECK (stock >= 0));
    CREATE TABLE orders (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL);
    CREATE TABLE order_items (order_id INTEGER, product_id INTEGER, qty INTEGER);
    INSERT INTO products (id, name, stock) VALUES (1, 'Pen', 10), (2, 'Ink', 1), (3, 'Pad', 5);
  \`);

  let statements = 0;
  const run = (sql, ...args) => { statements++; return db.prepare(sql).run(...args); };
  const all = (sql, ...args) => { statements++; return db.prepare(sql).all(...args).map((r) => ({ ...r })); };

  function placeOrder(userId, items) {
    db.exec('BEGIN');
    try {
      const orderId = Number(run('INSERT INTO orders (user_id) VALUES (?)', userId).lastInsertRowid);
      for (const { productId, qty } of items) {
        run('UPDATE products SET stock = stock - ? WHERE id = ?', qty, productId);
        run('INSERT INTO order_items (order_id, product_id, qty) VALUES (?, ?, ?)', orderId, productId, qty);
      }
      db.exec('COMMIT');
      return { ok: true, orderId };
    } catch (err) {
      db.exec('ROLLBACK');
      return { ok: false, error: err.message };
    }
  }

  function ordersWithItems(userId) {
    const orders = all('SELECT id FROM orders WHERE user_id = ? ORDER BY id', userId);
    const ids = orders.map((o) => o.id);
    const items = ids.length ? all(\`SELECT order_id, product_id, qty FROM order_items WHERE order_id IN (\${ids.map(() => '?').join(',')})\`, ...ids) : [];
    return orders.map((o) => ({ id: o.id, items: items.filter((i) => i.order_id === o.id).map((i) => \`\${i.qty}x\${i.product_id}\`) }));
  }

  const stock = () => all('SELECT stock FROM products ORDER BY id').map((r) => r.stock).join(',');
`;

const txMd = `
## Transactions and N+1: reading for "all or nothing" and "how many queries?"

Two questions catch most data bugs in CRUD backends.

**1. If this fails halfway, what is left behind?** Placing an order touches several rows: the order, its items, and the stock of each product. If the second product is out of stock, the whole order must disappear, including the stock already taken from the first product. That is what \`BEGIN … COMMIT\` with \`ROLLBACK\` on error guarantees. When you read multi-statement writes, find the transaction boundary and check that **every** failure path rolls back.

**2. How many queries does this run for N records?** A loop that runs a query per record (an "N+1") is fine for 3 records and terrible for 3,000. The usual fix is one query that loads all children at once (\`WHERE order_id IN (?, ?, …)\`) and groups them in memory.

### Worked example

${await traceViz({
  title: 'Order 2 runs out of ink',
  code: ORDERS + `
console.log(JSON.stringify(placeOrder(42, [{ productId: 1, qty: 2 }])), stock());
console.log(JSON.stringify(placeOrder(42, [{ productId: 1, qty: 3 }, { productId: 2, qty: 2 }])), stock());
statements = 0;
console.log(JSON.stringify(ordersWithItems(42)), statements);`,
  probes: { 20: ['productId', 'qty'], 26: ['err.message'], 34: ['ids'] },
  notes: {
    20: ['Order 1: take 2 pens.', 'Order 2: take 3 pens; this succeeds for now…', '…then 2 inks, but only 1 is in stock. The CHECK constraint fails.'],
    26: 'ROLLBACK undoes the 3 pens and the half-inserted order as well.',
    34: 'One query for the orders, one for all their items, whatever the number of orders.',
  },
})}

Stock reads \`8,1,5\` after order 1 and **still** \`8,1,5\` after the failed order 2. Listing the orders took 2 statements, and it would still take 2 for a thousand orders.

### Common mistakes

- No transaction: a failure leaves an order without items, or stock taken for an order that doesn't exist.
- \`ROLLBACK\` in only one of the error paths, or an early \`return\` between \`BEGIN\` and \`COMMIT\`.
- Checking stock with a \`SELECT\` and *then* updating (a race). Let a constraint or a conditional \`UPDATE … WHERE stock >= ?\` do the check.
- A query inside a \`for\`/\`map\` over parent rows (N+1).
`;

const txHunts = await hunt(ORDERS, {}, [
  { slug: 'spot-no-rollback', title: 'Failed orders still take stock', skills: ['sql-transactions'],
    from: "    db.exec('ROLLBACK');\n", to: "    db.exec('COMMIT');\n",
    prompt: 'After a failed order (not enough ink), the pens from that order are gone from stock and an empty order row exists. Click the line that causes it.',
    driver: "console.log(JSON.stringify(placeOrder(7, [{ productId: 1, qty: 3 }, { productId: 2, qty: 2 }])), stock(), all('SELECT COUNT(*) AS n FROM orders')[0].n);", buggy: '{"ok":false,"error":"CHECK constraint failed: stock >= 0"} 7,1,5 1', fixed: '{"ok":false,"error":"CHECK constraint failed: stock >= 0"} 10,1,5 0',
    hints: ['What does the catch block do with the work done so far?'],
    explanation: 'The catch block **commits** the partial work instead of rolling it back: the order row and the pen decrement stay. Inside a transaction, every failure path must `ROLLBACK`. Read the `catch` of a transaction as carefully as the happy path.' },
  { slug: 'spot-wrong-order-id', title: 'Items attached to the wrong order', skills: ['sql-transactions'],
    from: "const orderId = Number(run('INSERT INTO orders (user_id) VALUES (?)', userId).lastInsertRowid);", to: "const orderId = Number(run('INSERT INTO orders (user_id) VALUES (?)', userId).changes);",
    prompt: 'Every order\'s items show up under order 1. User 42\'s second order looks empty, and order 1 lists items from both. Click the line that causes it.',
    driver: "placeOrder(42, [{ productId: 1, qty: 1 }]);\nplaceOrder(42, [{ productId: 3, qty: 2 }]);\nconsole.log(JSON.stringify(ordersWithItems(42)));", buggy: '[{"id":1,"items":["1x1","2x3"]},{"id":2,"items":[]}]', fixed: '[{"id":1,"items":["1x1"]},{"id":2,"items":["2x3"]}]',
    hints: ['What does the result of `run()` contain: the new id, or the number of changed rows?'],
    explanation: '`changes` is the number of rows affected, always 1 for a single insert. The new row\'s id is `lastInsertRowid`. Both are numbers, so nothing fails loudly: the items are attached to order 1. When a value is "always the same" in the data, look for a counter mistaken for an id.' },
  { slug: 'spot-n-plus-one', title: 'The order history page is slow',     from: "  const items = ids.length ? all(`SELECT order_id, product_id, qty FROM order_items WHERE order_id IN (${ids.map(() => '?').join(',')})`, ...ids) : [];\n  return orders.map((o) => ({ id: o.id, items: items.filter((i) => i.order_id === o.id).map((i) => `${i.qty}x${i.product_id}`) }));",
    to: "  return orders.map((o) => ({ id: o.id, items: all('SELECT order_id, product_id, qty FROM order_items WHERE order_id = ?', o.id).map((i) => `${i.qty}x${i.product_id}`) }));",
    prompt: 'A customer with 300 orders waits seconds for their order history. The results are correct, but the statement counter shows **one query per order**. For 3 orders it should be 2 statements; it is 4. Click the line that causes it.',
    driver: "for (let i = 0; i < 3; i++) placeOrder(5, [{ productId: 3, qty: 1 }]);\nstatements = 0;\nconsole.log(JSON.stringify(ordersWithItems(5)), statements);", buggy: '[{"id":1,"items":["1x3"]},{"id":2,"items":["1x3"]},{"id":3,"items":["1x3"]}] 4', fixed: '[{"id":1,"items":["1x3"]},{"id":2,"items":["1x3"]},{"id":3,"items":["1x3"]}] 2',
    hints: ['Count the queries: one for the orders, then how many inside the `map`?'],
    explanation: 'A query inside `orders.map` runs once per order: 1 + N statements. The original loads every item in **one** `IN (...)` query and groups in memory: 2 statements, whatever N is. The data is identical, so tests that only check results never catch an N+1. Reading for "a query inside a loop" does.' },
]);

const tx = lesson('transactions', 'Transactions & N+1 Queries', txMd, [
  ...txHunts,
  fixEx({
    slug: 'fix-transfer-tx', title: 'Fix: a failed transfer loses stock', difficulty: 2, skills: ['code-reading', 'sql-transactions'],
    prompt: '`transferStock(db, fromId, toId, qty)` moves stock between two warehouses (`warehouses(id, stock CHECK (stock >= 0))`). When the source doesn\'t have enough, the second update fails, but the first already ran, so stock is created out of thin air. Make it all-or-nothing:\n\n- run both updates in one transaction;\n- on any error, roll back and return `{ ok: false, error: <message> }`;\n- on success, return `{ ok: true }`;\n- a non-positive or non-integer `qty` returns `{ ok: false, error: "bad qty" }` without touching the database;\n- the connection must be usable afterwards (no transaction left open).',
    buggy: code`
      export function transferStock(db, fromId, toId, qty) {
        try {
          db.prepare('UPDATE warehouses SET stock = stock + ? WHERE id = ?').run(qty, toId);
          db.prepare('UPDATE warehouses SET stock = stock - ? WHERE id = ?').run(qty, fromId);
          return { ok: true };
        } catch (err) {
          return { ok: false, error: err.message };
        }
      }
    `,
    fixed: code`
      export function transferStock(db, fromId, toId, qty) {
        if (!Number.isInteger(qty) || qty <= 0) return { ok: false, error: 'bad qty' };
        db.exec('BEGIN');
        try {
          db.prepare('UPDATE warehouses SET stock = stock + ? WHERE id = ?').run(qty, toId);
          db.prepare('UPDATE warehouses SET stock = stock - ? WHERE id = ?').run(qty, fromId);
          db.exec('COMMIT');
          return { ok: true };
        } catch (err) {
          db.exec('ROLLBACK');
          return { ok: false, error: err.message };
        }
      }
    `,
    tests: [
      t('setup and a valid transfer', has('transferStock') + `
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(':memory:');
        db.exec('CREATE TABLE warehouses (id INTEGER PRIMARY KEY, stock INTEGER NOT NULL CHECK (stock >= 0)); INSERT INTO warehouses VALUES (1, 5), (2, 0);');
        globalThis.__wh = db;
        const stock = () => db.prepare('SELECT stock FROM warehouses ORDER BY id').all().map((r) => r.stock);
        globalThis.__stock = stock;
        assert.deepStrictEqual(mod.transferStock(db, 1, 2, 3), { ok: true }); assert.deepStrictEqual(stock(), [2, 3]);`),
      t('not enough stock rolls everything back', `
        const r = mod.transferStock(globalThis.__wh, 1, 2, 4);
        assert.equal(r.ok, false); assert.match(r.error, /CHECK constraint failed/);
        assert.deepStrictEqual(globalThis.__stock(), [2, 3]);`),
      t('no transaction is left open', `
        mod.transferStock(globalThis.__wh, 1, 2, 99);
        assert.equal(globalThis.__wh.isTransaction, false);
        assert.deepStrictEqual(mod.transferStock(globalThis.__wh, 2, 1, 1), { ok: true }); assert.deepStrictEqual(globalThis.__stock(), [3, 2]);`),
      t('bad qty is rejected without writes', `
        for (const q of [0, -2, 1.5, '2']) assert.deepStrictEqual(mod.transferStock(globalThis.__wh, 1, 2, q), { ok: false, error: 'bad qty' });
        assert.deepStrictEqual(globalThis.__stock(), [3, 2]);`),
    ],
    hints: ['Trace the failing case: which update has already run when the second one throws?', 'Wrap both updates in `BEGIN` … `COMMIT`, and `ROLLBACK` in the `catch`.', 'Validate `qty` before opening the transaction.'],
    explanation: 'Without a transaction, each statement commits on its own, so the "+qty" survives even though the "−qty" failed: the transfer created stock. One transaction makes both updates succeed or neither. Notice that the buggy version even *returned* the right error, which is why reading for "what was left behind?" matters more than the return value.',
  }),
  quiz({
    slug: 'quiz-check-then-update', title: 'Check, then update?', difficulty: 2, skills: ['code-reading', 'sql-transactions', 'consistency'],
    reviewOf: ref('transactions', 'fix-transfer-tx'),
    prompt: 'A reviewer sees this in an async web handler backed by a shared database:\n\n' + fence(code`
      const { stock } = await db.get('SELECT stock FROM products WHERE id = ?', id);
      if (stock < qty) return res.status(409).json({ error: 'out of stock' });
      await db.run('UPDATE products SET stock = stock - ? WHERE id = ?', qty, id);
    `) + '\n\nWhat is the problem?',
    options: ['Two requests can both pass the check before either updates, overselling', 'The 409 status is wrong', 'It should use `>` instead of `<`', 'Nothing, the check prevents negative stock'],
    answer: 0,
    hints: ['What can another request do between the `SELECT` and the `UPDATE`?'],
    explanation: 'Check-then-act across two statements is a race: concurrent requests both read the same stock and both update. Make the database enforce it atomically: `UPDATE … SET stock = stock - ? WHERE id = ? AND stock >= ?` and check `changes`, or rely on a `CHECK` constraint inside a transaction.',
  }),
]);

export default module_(M, 'CRUD APIs: Repositories, Handlers & Transactions', [repos, rest, tx]);
