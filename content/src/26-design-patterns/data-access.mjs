import { lesson, module_, quiz, outputEx, code } from '../_lib.mjs';
import { cx, ref, SQL } from './_h.mjs';

const M = 'data-access';

const USERS_DDL = 'CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, created_at INTEGER NOT NULL);';
const TASKS_DDL = 'CREATE TABLE tasks (id INTEGER PRIMARY KEY, title TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0, due_at INTEGER);';
const NOTES_DDL =
  'CREATE TABLE notes (id INTEGER PRIMARY KEY, title TEXT NOT NULL); CREATE TABLE note_tags (note_id INTEGER NOT NULL REFERENCES notes(id), tag TEXT NOT NULL CHECK (length(tag) > 0), PRIMARY KEY (note_id, tag));';
const ACCOUNTS_DDL = 'CREATE TABLE accounts (id INTEGER PRIMARY KEY, owner TEXT NOT NULL, balance INTEGER NOT NULL CHECK (balance >= 0));';
const PRODUCTS_DDL =
  'CREATE TABLE products (id INTEGER PRIMARY KEY, sku TEXT NOT NULL UNIQUE, name TEXT NOT NULL, price_cents INTEGER NOT NULL CHECK (price_cents > 0)); CREATE TABLE import_log (id INTEGER PRIMARY KEY, count INTEGER NOT NULL);';

// ---------- Lesson: repositories ----------

const repositories = lesson(
  'repositories',
  'The Repository Pattern',
  `
## One door to the data

A **repository** is an object that looks like an in-memory collection of domain objects (\`create\`, \`findById\`, \`findAll\`, \`update\`, \`remove\`) while hiding *how* they are stored. Services talk to the repository interface. Whether that interface is backed by a \`Map\`, SQLite or Postgres is a wiring decision made once, which is the dependency injection from module one applied to persistence.

Two implementations of the same interface:

\`\`\`js
function createMemoryUserRepo() {
  const rows = new Map();
  let nextId = 1;
  return {
    create(user) { const saved = { id: nextId++, ...user }; rows.set(saved.id, saved); return { ...saved }; },
    findById(id) { const u = rows.get(id); return u ? { ...u } : null; },
  };
}

function createSqlUserRepo(db) {
  const insert = db.prepare('INSERT INTO users (email, name, created_at) VALUES (?, ?, ?)');
  const byId = db.prepare('SELECT id, email, name, created_at FROM users WHERE id = ?');
  const toUser = (r) => ({ id: r.id, email: r.email, name: r.name, createdAt: r.created_at });
  return {
    create(u) { const { lastInsertRowid } = insert.run(u.email, u.name, u.createdAt); return this.findById(Number(lastInsertRowid)); },
    findById(id) { const r = byId.get(id); return r ? toUser(r) : null; },
  };
}
\`\`\`

Walk through the pair. Both return **copies** or freshly mapped objects, so a caller mutating a returned user cannot silently change stored data. The SQL version prepares statements once, binds values through \`?\` placeholders (never string concatenation, which is how SQL injection happens), and **maps** each row from snake_case columns to the camelCase domain shape. In \`node:sqlite\`, \`lastInsertRowid\` is a BigInt, so it is converted with \`Number()\`. Rows also come back with a null prototype, which is another reason to build plain objects in the mapper.

The payoff is contract testing: the same test suite can run against both implementations. Fast unit tests use the memory version, and a smaller set of tests proves the SQL version behaves identically.

### Common mistakes

- **Returning internal references** from an in-memory repo, so callers mutate storage by accident.
- **Leaking rows.** Returning raw SQL rows spreads column names like \`created_at\` and 0/1 booleans across the app.
- **Building SQL with template strings.** Always bind parameters.
- **Repositories that grow business rules.** "Users must be over 18" belongs in a service; the repo only stores and retrieves.
`,
  [
    quiz({
      slug: 'quiz-repo-purpose',
      prompt: 'What is the main benefit of having services depend on a `userRepo` interface instead of calling `db.prepare(...)` directly?',
      options: [
        'Storage can be swapped (in-memory for tests, SQL in production) without changing service code',
        'Queries automatically run faster',
        'SQL injection becomes impossible, even when the repository builds queries with string concatenation',
        'The database no longer needs a schema',
      ],
      answer: 0,
      hints: ['Think about what a unit test of the service needs.'],
      skills: ['repository-pattern'],
      explanation:
        'The repository is a seam: services see a collection-like interface, and the storage technology behind it is injected. Performance, injection safety and schemas still depend on how the repository itself is written.',
    }),
    quiz({
      slug: 'quiz-repo-copy',
      prompt: 'An in-memory repo stores objects in a Map and `findById` returns the stored object itself. What bug can this cause?',
      options: [
        'A caller that mutates the returned object silently changes stored data without calling update',
        'findById will return null for every id',
        'The Map will reorder its keys',
        'Nothing; returning the same object is required so that callers always see the latest stored data',
      ],
      answer: 0,
      hints: ['Who else holds a reference to that object?'],
      explanation:
        'Returning internal references lets any caller bypass the repository, so updates skip validation, timestamps and (with a real database) persistence. The in-memory fake then behaves differently from the SQL repo, where every read produces a fresh object. Return copies.',
    }),
    outputEx({
      slug: 'output-sqlite-row-mapping',
      code: code`
        // values shaped like what node:sqlite hands back
        const info = { changes: 1, lastInsertRowid: 1n };
        const row = Object.assign(Object.create(null), { id: 1, title: 'write tests', done: 0 });
        console.log(typeof info.lastInsertRowid, Number(info.lastInsertRowid));
        console.log(row.done, typeof row.done, Object.getPrototypeOf(row));
        const task = { id: row.id, title: row.title, done: row.done === 1 };
        console.log(JSON.stringify(task));
      `,
      difficulty: 2,
      skills: ['repository-pattern'],
      prompt: 'The values below mimic what node:sqlite returns from run() and get(). Predict exactly what the mapping code prints.',
      hints: ['lastInsertRowid is a BigInt; SQLite has no boolean type; Object.create(null) has no prototype.'],
      explanation:
        'node:sqlite reports lastInsertRowid as a bigint, so repos convert it with Number(). The done column holds the integer 0 because SQLite stores booleans as numbers, and rows have a null prototype. The mapper turns the row into the domain shape with a real boolean, which is exactly the translation a repository owns.',
    }),
    cx({
      slug: 'memory-repo',
      title: 'In-memory repository with defensive copies',
      fn: 'createMemoryRepo',
      sig: 'createMemoryRepo()',
      prompt: code`
        Export \`createMemoryRepo()\` returning:
        - \`create(data)\`: assigns ids 1, 2, 3..., stores \`{ id, ...data }\`, returns a copy
        - \`findById(id)\`: a copy, or null
        - \`findAll()\`: copies of all records sorted by id
        - \`update(id, patch)\`: merges patch (the id cannot be changed), returns the updated copy, or null if missing
        - \`remove(id)\`: returns true if something was removed
        Callers must never be able to change stored data by mutating returned objects or the data they passed in.
      `,
      solution: code`
        export function createMemoryRepo() {
          const rows = new Map();
          let nextId = 1;
          return {
            create(data) {
              const record = { ...data, id: nextId++ };
              rows.set(record.id, record);
              return { ...record };
            },
            findById(id) {
              const r = rows.get(id);
              return r ? { ...r } : null;
            },
            findAll() {
              return [...rows.values()].sort((a, b) => a.id - b.id).map((r) => ({ ...r }));
            },
            update(id, patch) {
              const r = rows.get(id);
              if (!r) return null;
              const next = { ...r, ...patch, id };
              rows.set(id, next);
              return { ...next };
            },
            remove: (id) => rows.delete(id),
          };
        }
      `,
      tests: [
        ['create, find, update, remove', "const r = mod.createMemoryRepo(); assert.deepStrictEqual(r.create({ title: 'a' }), { id: 1, title: 'a' }); r.create({ title: 'b' }); assert.deepStrictEqual(r.update(1, { title: 'A', id: 99 }), { id: 1, title: 'A' }); assert.equal(r.remove(2), true); assert.equal(r.remove(2), false); assert.deepStrictEqual(r.findAll(), [{ id: 1, title: 'A' }]); assert.equal(r.findById(2), null); assert.equal(r.update(2, {}), null);"],
        ['returned objects are copies', "const r = mod.createMemoryRepo(); const created = r.create({ title: 'a' }); created.title = 'hacked'; r.findById(1).title = 'hacked'; r.findAll()[0].title = 'hacked'; assert.equal(r.findById(1).title, 'a');"],
        ['input data is copied', "const r = mod.createMemoryRepo(); const input = { title: 'a' }; r.create(input); input.title = 'changed'; assert.equal(r.findById(1).title, 'a'); assert.equal('id' in input, false);"],
      ],
      nudge: "Copy at every boundary: data coming in and records going out.",
      hint: 'Spread on the way in and on the way out.',
      why: 'A fake repo is only useful if it behaves like the real one, and a database never shares object identity with callers. Copying on every boundary makes the fake faithful, and it means tests that pass against it will not mysteriously fail against SQL.',
      skills: ['repository-pattern', 'immutability'],
    }),
    cx({
      slug: 'find-where',
      title: 'Query by example',
      fn: 'createProductRepo',
      sig: 'createProductRepo(seed = [])',
      prompt:
        'Export `createProductRepo(seed = [])` (seed records already have ids) returning `{ findWhere(criteria), count(criteria) }`. `findWhere({ category: "books", inStock: true })` returns copies of every record whose fields strictly equal ALL criteria values, sorted by id. An empty criteria object matches everything. `count` returns how many match.',
      solution: code`
        export function createProductRepo(seed = []) {
          const rows = seed.map((r) => ({ ...r }));
          const matches = (criteria) => (r) => Object.entries(criteria).every(([k, v]) => r[k] === v);
          return {
            findWhere: (criteria) => rows.filter(matches(criteria)).sort((a, b) => a.id - b.id).map((r) => ({ ...r })),
            count: (criteria) => rows.filter(matches(criteria)).length,
          };
        }
      `,
      tests: [
        ['matches all criteria', "const r = mod.createProductRepo([{ id: 3, category: 'books', inStock: true }, { id: 1, category: 'books', inStock: false }, { id: 2, category: 'books', inStock: true }, { id: 4, category: 'toys', inStock: true }]); assert.deepStrictEqual(r.findWhere({ category: 'books', inStock: true }).map((p) => p.id), [2, 3]); assert.equal(r.count({ inStock: true }), 3);"],
        ['empty criteria and strict equality', "const r = mod.createProductRepo([{ id: 1, qty: 0 }, { id: 2, qty: '0' }]); assert.equal(r.findWhere({}).length, 2); assert.deepStrictEqual(r.findWhere({ qty: 0 }), [{ id: 1, qty: 0 }]);"],
        ['seed is copied', "const seed = [{ id: 1, name: 'a' }]; const r = mod.createProductRepo(seed); seed[0].name = 'changed'; assert.equal(r.findWhere({ id: 1 })[0].name, 'a');"],
      ],
      nudge: "A record matches when every criteria key has the same value on the record.",
      hint: 'Object.entries(criteria).every(([k, v]) => record[k] === v).',
      why: 'Query-by-example gives services a flexible read method without exposing the storage engine. It is also the seed of the specification pattern later in this module: here the criteria are fixed equality checks, and specs generalize them into composable predicates.',
    }),
    cx({
      slug: 'sql-user-repo',
      title: 'SQLite user repository',
      fn: 'createUserRepo',
      sig: 'createUserRepo(db)',
      prompt:
        'The table is `' + USERS_DDL + '`. Export `createUserRepo(db)` (db is a node:sqlite DatabaseSync) returning `{ create({ email, name, createdAt }), findById(id), findByEmail(email) }`. create inserts and returns the new user; finders return `{ id, email, name, createdAt }` (plain objects, camelCase) or null. Use `?` parameters only.',
      solution: code`
        export function createUserRepo(db) {
          const insert = db.prepare('INSERT INTO users (email, name, created_at) VALUES (?, ?, ?)');
          const byId = db.prepare('SELECT id, email, name, created_at FROM users WHERE id = ?');
          const byEmail = db.prepare('SELECT id, email, name, created_at FROM users WHERE email = ?');
          const toUser = (r) => (r ? { id: r.id, email: r.email, name: r.name, createdAt: r.created_at } : null);
          return {
            create({ email, name, createdAt }) {
              const { lastInsertRowid } = insert.run(email, name, createdAt);
              return toUser(byId.get(Number(lastInsertRowid)));
            },
            findById: (id) => toUser(byId.get(id)),
            findByEmail: (email) => toUser(byEmail.get(email)),
          };
        }
      `,
      tests: [
        ['create and find', SQL(USERS_DDL) + "const repo = mod.createUserRepo(db); assert.deepStrictEqual(repo.create({ email: 'ada@x.io', name: 'Ada', createdAt: 1000 }), { id: 1, email: 'ada@x.io', name: 'Ada', createdAt: 1000 }); assert.deepStrictEqual(repo.findByEmail('ada@x.io'), { id: 1, email: 'ada@x.io', name: 'Ada', createdAt: 1000 }); assert.equal(repo.findById(2), null); assert.equal(repo.findByEmail('nope'), null);"],
        ['data really is in SQLite', SQL(USERS_DDL) + "const repo = mod.createUserRepo(db); repo.create({ email: 'b@x.io', name: 'Bo', createdAt: 5 }); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1); assert.equal(db.prepare('SELECT created_at FROM users').get().created_at, 5);"],
        ['hostile input is bound, not executed', SQL(USERS_DDL) + "const repo = mod.createUserRepo(db); repo.create({ email: 'x@x.io', name: 'X', createdAt: 1 }); assert.equal(repo.findByEmail(\"' OR '1'='1\"), null); const evil = repo.create({ email: \"e@x.io'); DROP TABLE users; --\", name: 'E', createdAt: 2 }); assert.equal(evil.id, 2); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 2);"],
        ['unique constraint surfaces as an error', SQL(USERS_DDL) + "const repo = mod.createUserRepo(db); repo.create({ email: 'a@x.io', name: 'A', createdAt: 1 }); assert.throws(() => repo.create({ email: 'a@x.io', name: 'B', createdAt: 2 }));"],
      ],
      hints: ['Prepare the three statements once inside createUserRepo.', 'lastInsertRowid is a BigInt: wrap it in Number().'],
      why: 'The repository is the only place that knows column names, so the mapper is the single translation point between snake_case rows and camelCase domain objects. Parameter binding makes hostile strings inert data, which the injection test proves against a real database.',
      skills: ['repository-pattern', 'injection-defense'],
    }),
    cx({
      slug: 'sql-update-remove',
      title: 'SQLite update and delete that report changes',
      fn: 'createTaskWriter',
      sig: 'createTaskWriter(db)',
      prompt:
        'The table is `' + TASKS_DDL + '`. Export `createTaskWriter(db)` returning `{ rename(id, title), setDone(id, done), remove(id) }`. Each returns true when a row was changed and false when no row has that id (use the `changes` count from `run`). `setDone` takes a boolean and stores 1 or 0.',
      solution: code`
        export function createTaskWriter(db) {
          const rename = db.prepare('UPDATE tasks SET title = ? WHERE id = ?');
          const done = db.prepare('UPDATE tasks SET done = ? WHERE id = ?');
          const del = db.prepare('DELETE FROM tasks WHERE id = ?');
          return {
            rename: (id, title) => rename.run(title, id).changes > 0,
            setDone: (id, value) => done.run(value ? 1 : 0, id).changes > 0,
            remove: (id) => del.run(id).changes > 0,
          };
        }
      `,
      tests: [
        ['changes reported', SQL(TASKS_DDL) + "db.exec(\"INSERT INTO tasks (title) VALUES ('a'), ('b')\"); const w = mod.createTaskWriter(db); assert.equal(w.rename(1, 'A'), true); assert.equal(w.rename(9, 'x'), false); assert.equal(w.setDone(2, true), true); assert.equal(w.remove(1), true); assert.equal(w.remove(1), false);"],
        ['stored values', SQL(TASKS_DDL) + "db.exec(\"INSERT INTO tasks (title) VALUES ('a')\"); const w = mod.createTaskWriter(db); w.setDone(1, true); assert.equal(db.prepare('SELECT done FROM tasks WHERE id = 1').get().done, 1); w.setDone(1, false); assert.equal(db.prepare('SELECT done FROM tasks WHERE id = 1').get().done, 0); w.rename(1, \"it's\"); assert.equal(db.prepare('SELECT title FROM tasks WHERE id = 1').get().title, \"it's\");"],
        ["only the matching row changes", SQL(TASKS_DDL) + "db.exec(\"INSERT INTO tasks (title, due_at) VALUES ('a', 5), ('b', 6)\"); const w = mod.createTaskWriter(db); assert.equal(w.setDone(9, true), false); assert.equal(w.rename(2, 'B'), true); assert.deepStrictEqual(db.prepare('SELECT id, title, done, due_at FROM tasks ORDER BY id').all().map((r) => ({ ...r })), [{ id: 1, title: 'a', done: 0, due_at: 5 }, { id: 2, title: 'B', done: 0, due_at: 6 }]); assert.equal(w.remove(2), true); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n, 1);"],
      ],
      nudge: "Each method is one parameterized UPDATE or DELETE; the run() result tells you whether a row matched.",
      hint: 'statement.run(...) returns { changes, lastInsertRowid }.',
      why: 'Returning a boolean from `changes` lets the service layer turn "no such row" into a 404 without a separate existence query, and without racing against a concurrent delete between the check and the write.',
    }),
    cx({
      slug: 'paged-list',
      title: 'Paged listing in a repository',
      fn: 'listTasks',
      sig: 'listTasks(db, { limit = 10, offset = 0, done } = {})',
      prompt:
        'The table is `' + TASKS_DDL + '`. Export `listTasks(db, { limit = 10, offset = 0, done } = {})` returning `{ items, total }`. items are `{ id, title, done (boolean), dueAt }` ordered by id, paged with LIMIT/OFFSET; when `done` is a boolean, filter by it (both items and total). total is the count of ALL matching rows, not just this page. Clamp limit to 1..100.',
      solution: code`
        export function listTasks(db, { limit = 10, offset = 0, done } = {}) {
          const size = Math.min(100, Math.max(1, limit));
          const where = typeof done === 'boolean' ? ' WHERE done = ?' : '';
          const params = typeof done === 'boolean' ? [done ? 1 : 0] : [];
          const rows = db.prepare('SELECT id, title, done, due_at FROM tasks' + where + ' ORDER BY id LIMIT ? OFFSET ?').all(...params, size, offset);
          const total = db.prepare('SELECT COUNT(*) AS n FROM tasks' + where).get(...params).n;
          return { items: rows.map((r) => ({ id: r.id, title: r.title, done: r.done === 1, dueAt: r.due_at })), total };
        }
      `,
      tests: [
        ['pages and totals', SQL(TASKS_DDL) + "for (let i = 1; i <= 5; i++) db.prepare('INSERT INTO tasks (title, done, due_at) VALUES (?, ?, ?)').run('t' + i, i % 2, i * 10); const page = mod.listTasks(db, { limit: 2, offset: 2 }); assert.deepStrictEqual(page, { items: [{ id: 3, title: 't3', done: true, dueAt: 30 }, { id: 4, title: 't4', done: false, dueAt: 40 }], total: 5 });"],
        ['filter by done', SQL(TASKS_DDL) + "for (let i = 1; i <= 5; i++) db.prepare('INSERT INTO tasks (title, done) VALUES (?, ?)').run('t' + i, i % 2); const page = mod.listTasks(db, { done: false }); assert.deepStrictEqual(page.items.map((t) => t.id), [2, 4]); assert.equal(page.total, 2); assert.equal(page.items[0].dueAt, null);"],
        ['limit clamped', SQL(TASKS_DDL) + "for (let i = 1; i <= 3; i++) db.prepare('INSERT INTO tasks (title) VALUES (?)').run('t' + i); assert.equal(mod.listTasks(db, { limit: 0 }).items.length, 1); assert.equal(mod.listTasks(db, { limit: 1000 }).items.length, 3); assert.equal(mod.listTasks(db).total, 3);"],
      ],
      hints: ['Build the optional WHERE clause and its params together so they stay in sync.', 'Run a second COUNT(*) query with the same WHERE for the total.'],
      why: 'The only dynamic SQL here is a fixed clause chosen by code, never by user text; every value is still bound. Returning the total alongside the page is what pagination UIs need, and computing it with the same filter keeps "page 2 of 3" honest.',
      skills: ['pagination', 'repository-pattern'],
    }),
    cx({
      slug: 'generic-repo-ts',
      title: 'Generic in-memory repository (TS)',
      language: 'ts',
      fn: 'createRepo',
      sig: 'createRepo<T extends { id: string }>()',
      prompt:
        'Export `createRepo<T extends { id: string }>()` returning `{ save(item: T): T, get(id: string): T | undefined, all(): T[], delete(id: string): boolean }`. save inserts or replaces by id and returns a copy; get and all return copies; all is sorted by id (localeCompare).',
      solution: code`
        export function createRepo<T extends { id: string }>() {
          const items = new Map<string, T>();
          return {
            save(item: T): T { items.set(item.id, { ...item }); return { ...item }; },
            get(id: string): T | undefined { const v = items.get(id); return v ? { ...v } : undefined; },
            all(): T[] { return [...items.values()].sort((a, b) => a.id.localeCompare(b.id)).map((v) => ({ ...v })); },
            delete: (id: string): boolean => items.delete(id),
          };
        }
      `,
      tests: [
        ['save, replace, get, all, delete', "const r = mod.createRepo(); r.save({ id: 'b', n: 1 }); r.save({ id: 'a', n: 2 }); r.save({ id: 'b', n: 3 }); assert.deepStrictEqual(r.all(), [{ id: 'a', n: 2 }, { id: 'b', n: 3 }]); assert.deepStrictEqual(r.get('b'), { id: 'b', n: 3 }); assert.equal(r.get('z'), undefined); assert.equal(r.delete('a'), true); assert.equal(r.all().length, 1);"],
        ['copies everywhere', "const r = mod.createRepo(); const item = { id: 'a', n: 1 }; r.save(item); item.n = 99; r.get('a').n = 50; r.all()[0].n = 60; assert.equal(r.get('a').n, 1);"],
        ["missing deletes, localeCompare order, save returns a copy", "const r = mod.createRepo(); assert.equal(r.delete('x'), false); for (const id of ['b10', 'B2', 'a']) r.save({ id }); assert.deepStrictEqual(r.all().map((x) => x.id), ['a', 'b10', 'B2']); const saved = r.save({ id: 'c', v: 1 }); saved.v = 2; assert.equal(r.get('c').v, 1, 'save returns a copy');"],
      ],
      nudge: "Store copies in a Map keyed by id, and copy again on every read.",
      hint: 'A Map<string, T>; spread copies on save and on every read.',
      why: 'The constraint `T extends { id: string }` is exactly what the repository needs to know about entities: they have an id. Everything else stays generic, so one implementation serves users, orders and sessions in tests.',
      skills: ['generics', 'repository-pattern'],
    }),
    cx({
      slug: 'sql-task-repo-challenge',
      title: 'Challenge: a SQLite repo that honors the in-memory contract',
      difficulty: 3,
      fn: 'createSqlTaskRepo',
      sig: 'createSqlTaskRepo(db)',
      prompt: code`
        The table is \`${TASKS_DDL}\`. Export \`createSqlTaskRepo(db)\` with exactly the contract your in-memory repos follow:
        - \`create({ title, dueAt = null })\`: title trimmed; an empty title throws an Error \`'title required'\`; returns \`{ id, title, done: false, dueAt }\`
        - \`findById(id)\`: the task or null
        - \`list({ done } = {})\`: tasks ordered by id; when \`done\` is a boolean, only matching tasks
        - \`update(id, patch)\`: patch may contain \`title\`, \`done\` (boolean) and/or \`dueAt\`; other keys are ignored; an empty title after trimming throws \`'title required'\`; returns the updated task or null if missing
        - \`remove(id)\`: boolean
        - \`overdue(now)\`: not-done tasks with a non-null dueAt strictly less than now, ordered by dueAt then id
        All values must be bound with \`?\`. Returned objects are plain camelCase objects with a real boolean \`done\`.
      `,
      solution: code`
        export function createSqlTaskRepo(db) {
          const toTask = (r) => (r ? { id: r.id, title: r.title, done: r.done === 1, dueAt: r.due_at } : null);
          const cols = 'SELECT id, title, done, due_at FROM tasks';
          const byId = db.prepare(cols + ' WHERE id = ?');
          const cleanTitle = (t) => {
            const s = String(t ?? '').trim();
            if (!s) throw new Error('title required');
            return s;
          };
          return {
            create({ title, dueAt = null }) {
              const { lastInsertRowid } = db.prepare('INSERT INTO tasks (title, done, due_at) VALUES (?, 0, ?)').run(cleanTitle(title), dueAt);
              return toTask(byId.get(Number(lastInsertRowid)));
            },
            findById: (id) => toTask(byId.get(id)),
            list({ done } = {}) {
              const rows = typeof done === 'boolean' ? db.prepare(cols + ' WHERE done = ? ORDER BY id').all(done ? 1 : 0) : db.prepare(cols + ' ORDER BY id').all();
              return rows.map(toTask);
            },
            update(id, patch) {
              const sets = [];
              const params = [];
              if ('title' in patch) { sets.push('title = ?'); params.push(cleanTitle(patch.title)); }
              if ('done' in patch) { sets.push('done = ?'); params.push(patch.done ? 1 : 0); }
              if ('dueAt' in patch) { sets.push('due_at = ?'); params.push(patch.dueAt); }
              if (sets.length) db.prepare('UPDATE tasks SET ' + sets.join(', ') + ' WHERE id = ?').run(...params, id);
              return toTask(byId.get(id));
            },
            remove: (id) => db.prepare('DELETE FROM tasks WHERE id = ?').run(id).changes > 0,
            overdue: (now) => db.prepare(cols + ' WHERE done = 0 AND due_at IS NOT NULL AND due_at < ? ORDER BY due_at, id').all(now).map(toTask),
          };
        }
      `,
      tests: [
        ['create and find', SQL(TASKS_DDL) + "const r = mod.createSqlTaskRepo(db); assert.deepStrictEqual(r.create({ title: '  write docs ' }), { id: 1, title: 'write docs', done: false, dueAt: null }); assert.deepStrictEqual(r.create({ title: 'ship', dueAt: 500 }), { id: 2, title: 'ship', done: false, dueAt: 500 }); assert.deepStrictEqual(r.findById(2), { id: 2, title: 'ship', done: false, dueAt: 500 }); assert.equal(r.findById(3), null); assert.throws(() => r.create({ title: '   ' }), { message: 'title required' });"],
        ['partial updates', SQL(TASKS_DDL) + "const r = mod.createSqlTaskRepo(db); r.create({ title: 'a', dueAt: 10 }); assert.deepStrictEqual(r.update(1, { done: true }), { id: 1, title: 'a', done: true, dueAt: 10 }); assert.deepStrictEqual(r.update(1, { title: ' b ', dueAt: null, id: 77, evil: 'x' }), { id: 1, title: 'b', done: true, dueAt: null }); assert.equal(r.update(42, { done: true }), null); assert.throws(() => r.update(1, { title: '' }), { message: 'title required' }); assert.equal(r.findById(1).title, 'b');"],
        ['list with filter, remove', SQL(TASKS_DDL) + "const r = mod.createSqlTaskRepo(db); ['a', 'b', 'c'].forEach((title) => r.create({ title })); r.update(2, { done: true }); assert.deepStrictEqual(r.list({ done: true }).map((t) => t.id), [2]); assert.deepStrictEqual(r.list({ done: false }).map((t) => t.id), [1, 3]); assert.equal(r.list().length, 3); assert.equal(r.remove(2), true); assert.equal(r.remove(2), false); assert.deepStrictEqual(r.list().map((t) => t.title), ['a', 'c']);"],
        ['overdue', SQL(TASKS_DDL) + "const r = mod.createSqlTaskRepo(db); r.create({ title: 'late2', dueAt: 50 }); r.create({ title: 'late1', dueAt: 20 }); r.create({ title: 'future', dueAt: 200 }); r.create({ title: 'nodue' }); r.create({ title: 'done', dueAt: 10 }); r.update(5, { done: true }); r.create({ title: 'exactly', dueAt: 100 }); assert.deepStrictEqual(r.overdue(100).map((t) => t.title), ['late1', 'late2']);"],
        ['hostile titles stay data', SQL(TASKS_DDL) + "const r = mod.createSqlTaskRepo(db); const t = r.create({ title: \"x'); DELETE FROM tasks; --\" }); r.update(t.id, { title: \"y' WHERE 1=1; --\" }); assert.equal(r.list().length, 1); assert.equal(r.findById(1).title, \"y' WHERE 1=1; --\");"],
        ['rows are plain objects', SQL(TASKS_DDL) + "const r = mod.createSqlTaskRepo(db); r.create({ title: 'a' }); assert.equal(Object.getPrototypeOf(r.list()[0]), Object.prototype); assert.equal(typeof r.findById(1).done, 'boolean');"],
      ],
      hints: [
        'Write one `toTask(row)` mapper and use it for every read.',
        'For update, build the SET list from a whitelist of known keys, pushing a `?` and a param for each.',
        'overdue: WHERE done = 0 AND due_at IS NOT NULL AND due_at < ? ORDER BY due_at, id.',
      ],
      explanation:
        'Everything a service relies on (trimmed titles, boolean done, null for missing rows, copies rather than live objects) is guaranteed by the repository regardless of the storage engine, which is what lets the service be tested against a Map and run against SQLite. Dynamic UPDATEs are safe because the column names come from a fixed whitelist in code, while every value is still a bound parameter. The plain-object check matters with node:sqlite, whose rows have a null prototype.',
      skills: ['repository-pattern', 'injection-defense'],
    }),
    cx({
      slug: 'sql-note-repo',
      title: 'Repository over two tables with a transaction',
      reviewOf: ref(M, 'repositories', 'sql-task-repo-challenge'),
      fn: 'createNoteRepo',
      sig: 'createNoteRepo(db)',
      prompt: code`
        Tables: \`${NOTES_DDL}\`. A note's domain shape is \`{ id, title, tags: string[] }\` with tags sorted and unique.
        Export \`createNoteRepo(db)\` returning:
        - \`create({ title, tags = [] })\`: inserts the note and one note_tags row per unique tag INSIDE A TRANSACTION (BEGIN/COMMIT, ROLLBACK and rethrow on error), so a failing tag insert (for example an empty tag violating the CHECK) leaves no note behind. Returns the note.
        - \`findById(id)\`: the note with its tags, or null
        - \`findByTag(tag)\`: notes having that tag, ordered by id, each with ALL its tags
      `,
      solution: code`
        export function createNoteRepo(db) {
          const tagsFor = db.prepare('SELECT tag FROM note_tags WHERE note_id = ? ORDER BY tag');
          const byId = db.prepare('SELECT id, title FROM notes WHERE id = ?');
          const toNote = (r) => (r ? { id: r.id, title: r.title, tags: tagsFor.all(r.id).map((t) => t.tag) } : null);
          return {
            create({ title, tags = [] }) {
              db.exec('BEGIN');
              try {
                const id = Number(db.prepare('INSERT INTO notes (title) VALUES (?)').run(title).lastInsertRowid);
                const addTag = db.prepare('INSERT INTO note_tags (note_id, tag) VALUES (?, ?)');
                for (const tag of new Set(tags)) addTag.run(id, tag);
                db.exec('COMMIT');
                return toNote(byId.get(id));
              } catch (err) {
                db.exec('ROLLBACK');
                throw err;
              }
            },
            findById: (id) => toNote(byId.get(id)),
            findByTag: (tag) =>
              db.prepare('SELECT n.id, n.title FROM notes n JOIN note_tags t ON t.note_id = n.id WHERE t.tag = ? ORDER BY n.id').all(tag).map(toNote),
          };
        }
      `,
      tests: [
        ['create with sorted unique tags', SQL(NOTES_DDL) + "const r = mod.createNoteRepo(db); assert.deepStrictEqual(r.create({ title: 'Patterns', tags: ['js', 'design', 'js'] }), { id: 1, title: 'Patterns', tags: ['design', 'js'] }); assert.deepStrictEqual(r.findById(1), { id: 1, title: 'Patterns', tags: ['design', 'js'] }); assert.equal(r.findById(2), null);"],
        ['failing tag rolls back the note', SQL(NOTES_DDL) + "const r = mod.createNoteRepo(db); assert.throws(() => r.create({ title: 'Broken', tags: ['ok', ''] })); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM notes').get().n, 0); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM note_tags').get().n, 0); assert.deepStrictEqual(r.create({ title: 'Next' }), { id: 1, title: 'Next', tags: [] });"],
        ['find by tag returns all tags of each note', SQL(NOTES_DDL) + "const r = mod.createNoteRepo(db); r.create({ title: 'a', tags: ['x', 'y'] }); r.create({ title: 'b', tags: ['y'] }); r.create({ title: 'c', tags: ['z'] }); assert.deepStrictEqual(r.findByTag('y'), [{ id: 1, title: 'a', tags: ['x', 'y'] }, { id: 2, title: 'b', tags: ['y'] }]); assert.deepStrictEqual(r.findByTag('none'), []);"],
      ],
      hints: ['Wrap the inserts in BEGIN ... COMMIT with ROLLBACK in a catch block.', 'Deduplicate tags with a Set; read tags back with ORDER BY tag.'],
      why: 'This repeats the single-table repo contract over an aggregate spread across two tables. The repository hides the join table entirely (callers see `tags: string[]`), and the transaction keeps the aggregate consistent: a note never exists with half its tags.',
      skills: ['repository-pattern', 'sql-transactions'],
    }),
  ]
);

// ---------- Lesson: uow-dto-specs ----------

const uowDtoSpecs = lesson(
  'uow-dto-specs',
  'Unit of Work, DTOs & Specifications',
  `
## Shapes at the edges, rules as objects, writes as one unit

Three patterns sit around a repository.

A **DTO (data transfer object)** is the shape data takes when it crosses a boundary: an API response, a request body, a message. It is deliberately *not* your database row. Mappers convert rows to DTOs (dropping \`password_hash\`, renaming \`created_at\`, formatting cents) and DTOs to rows (validating and normalizing input).

A **specification** is a business rule packaged as an object you can combine: \`isActive.and(isPremium.not())\`. The same spec can filter an in-memory list or, with a little more work, compile to a SQL \`WHERE\` clause.

A **unit of work** collects every change made during one business operation and commits them together in a single transaction, or none of them.

\`\`\`js
function inTransaction(db, work) {
  db.exec('BEGIN');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

inTransaction(db, () => {
  db.prepare('UPDATE accounts SET balance = balance - ? WHERE id = ?').run(500, 1);
  db.prepare('UPDATE accounts SET balance = balance + ? WHERE id = ?').run(500, 2);
});
\`\`\`

Walk through it. \`BEGIN\` opens a transaction. The callback performs any number of writes. If it returns normally, \`COMMIT\` makes them all permanent at once. If anything throws (a CHECK constraint like \`balance >= 0\`, a validation error, a bug), \`ROLLBACK\` discards every write since BEGIN, and the error is rethrown so the caller still learns what went wrong. A transfer can therefore never debit one account without crediting the other.

### Common mistakes

- **Returning rows as API responses.** It leaks secrets and couples clients to your schema.
- **Swallowing the error after ROLLBACK.** The caller then believes the operation succeeded.
- **Specs that only work in memory**, so you load a whole table to filter it. Compile them to SQL when the data is large.
- **Building WHERE clauses from field names supplied by users.** Whitelist columns; bind values.
`,
  [
    quiz({
      slug: 'quiz-dto-why',
      prompt: 'Why should a `GET /users/:id` handler return `toUserDto(row)` instead of the database row?',
      options: [
        'The DTO controls exactly which fields leave the server (no password_hash) and decouples clients from column names',
        'Rows cannot be converted to JSON',
        'DTOs make the query faster',
        'The database driver requires it',
      ],
      answer: 0,
      hints: ['What happens to the API when someone adds a column to the users table?'],
      explanation:
        'A DTO is the API contract. Mapping explicitly means a new sensitive column never leaks by accident, and renaming a column does not break every client. Rows serialize fine and the speed is unchanged; the point is control over the boundary.',
    }),
    quiz({
      slug: 'quiz-uow-rollback',
      prompt: 'Inside a unit of work, the second of three INSERTs violates a constraint. What should the database contain afterwards?',
      options: [
        'None of the three rows: the whole unit rolls back',
        'Only the first row',
        'The first and third rows',
        'All three rows, with the second one marked as invalid',
      ],
      answer: 0,
      hints: ['A unit of work is all or nothing.'],
      skills: ['sql-transactions'],
      explanation:
        'The point of a unit of work is atomicity: the business operation either fully happens or does not happen at all. The ROLLBACK discards the first insert, and the third never runs because the error propagates.',
    }),
    outputEx({
      slug: 'output-spec-combinators',
      code: code`
        const spec = (pred) => ({
          test: pred,
          and: (other) => spec((x) => pred(x) && other.test(x)),
          not: () => spec((x) => !pred(x)),
        });
        const active = spec((u) => u.active);
        const admin = spec((u) => u.role === 'admin');
        const users = [
          { name: 'Ada', active: true, role: 'admin' },
          { name: 'Bo', active: true, role: 'user' },
          { name: 'Cy', active: false, role: 'user' },
        ];
        console.log(users.filter(active.and(admin.not()).test).map((u) => u.name).join(','));
      `,
      hints: ['active AND NOT admin.'],
      explanation:
        'Ada is active but an admin, so NOT admin fails; Cy is not active. Only Bo satisfies "active and not admin". Each combinator returns a new spec wrapping the previous predicates, so rules compose like boolean expressions.',
    }),
    cx({
      slug: 'user-dto',
      title: 'Row to response DTO',
      fn: 'toUserDto',
      sig: 'toUserDto(row)',
      prompt:
        "Export `toUserDto(row)`. The row is `{ id, email, display_name, password_hash, role, created_at, deleted_at }` with timestamps in epoch ms (deleted_at may be null). Return `{ id, email, displayName, isAdmin, createdAt, deleted }` where isAdmin is `role === 'admin'`, createdAt is an ISO string, and deleted is a boolean. password_hash must never appear.",
      solution: code`
        export function toUserDto(row) {
          return {
            id: row.id,
            email: row.email,
            displayName: row.display_name,
            isAdmin: row.role === 'admin',
            createdAt: new Date(row.created_at).toISOString(),
            deleted: row.deleted_at !== null && row.deleted_at !== undefined,
          };
        }
      `,
      tests: [
        ['maps every field', "assert.deepStrictEqual(mod.toUserDto({ id: 7, email: 'a@x.io', display_name: 'Ada', password_hash: 'h$', role: 'admin', created_at: 0, deleted_at: null }), { id: 7, email: 'a@x.io', displayName: 'Ada', isAdmin: true, createdAt: '1970-01-01T00:00:00.000Z', deleted: false });"],
        ['no secrets, deleted flag', "const dto = mod.toUserDto({ id: 1, email: 'b', display_name: 'B', password_hash: 'secret', role: 'user', created_at: 86400000, deleted_at: 5 }); assert.equal(JSON.stringify(dto).includes('secret'), false); assert.equal(dto.deleted, true); assert.equal(dto.isAdmin, false); assert.equal(dto.createdAt, '1970-01-02T00:00:00.000Z');"],
        ["exactly six keys; a deleted_at of 0 is still a timestamp", "const dto = mod.toUserDto({ id: 3, email: 'c@x.io', display_name: 'C', password_hash: 'p', role: 'Admin', created_at: 1000, deleted_at: 0 }); assert.equal(dto.deleted, true, 'deleted_at is not null'); assert.equal(dto.isAdmin, false, 'role must be exactly admin'); assert.deepStrictEqual(Object.keys(dto).sort(), ['createdAt', 'deleted', 'displayName', 'email', 'id', 'isAdmin']); assert.equal(dto.createdAt, '1970-01-01T00:00:01.000Z');"],
      ],
      nudge: "List the six output fields explicitly; a field you do not name cannot leak.",
      hint: 'Build the DTO field by field; never spread the row.',
      why: 'Spreading a row into a response is how password hashes end up in API payloads. An explicit mapper is an allow-list: a column added later stays private until someone deliberately maps it.',
    }),
    cx({
      slug: 'create-user-dto',
      title: 'Request DTO to row, with validation',
      fn: 'fromCreateUserDto',
      sig: 'fromCreateUserDto(body)',
      prompt:
        "Export `fromCreateUserDto(body)`. Accept `{ email, displayName, role }` from an untrusted request body. Return `{ ok: true, row: { email, display_name, role } }` with email trimmed and lowercased, displayName trimmed, and role defaulting to `'user'`. Return `{ ok: false, errors }` listing every problem in this order: `'email is required'` (missing, not a string, or no '@'), `'displayName is required'` (missing, not a string, or empty after trimming), `'role is invalid'` (present but not 'user' or 'admin'). Unknown body keys are ignored.",
      solution: code`
        export function fromCreateUserDto(body) {
          const errors = [];
          const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
          if (!email.includes('@')) errors.push('email is required');
          const name = typeof body?.displayName === 'string' ? body.displayName.trim() : '';
          if (!name) errors.push('displayName is required');
          const role = body?.role === undefined ? 'user' : body.role;
          if (role !== 'user' && role !== 'admin') errors.push('role is invalid');
          if (errors.length) return { ok: false, errors };
          return { ok: true, row: { email, display_name: name, role } };
        }
      `,
      tests: [
        ['valid body', "assert.deepStrictEqual(mod.fromCreateUserDto({ email: ' Ada@X.io ', displayName: ' Ada ', isAdmin: true }), { ok: true, row: { email: 'ada@x.io', display_name: 'Ada', role: 'user' } }); assert.deepStrictEqual(mod.fromCreateUserDto({ email: 'b@x', displayName: 'B', role: 'admin' }).row.role, 'admin');"],
        ['collects every error', "assert.deepStrictEqual(mod.fromCreateUserDto({ email: 42, displayName: '   ', role: 'root' }), { ok: false, errors: ['email is required', 'displayName is required', 'role is invalid'] });"],
        ['missing body fields', "assert.deepStrictEqual(mod.fromCreateUserDto({}), { ok: false, errors: ['email is required', 'displayName is required'] });"],
      ],
      nudge: "Check each field's type before calling trim or toLowerCase, and collect errors instead of returning at the first one.",
      hint: 'Normalize defensively (check typeof before calling string methods), then collect errors in order.',
      why: 'The inbound mapper is the validation gate: the row it produces is safe to hand to a repository, and unknown keys like `isAdmin` are dropped instead of being mass-assigned into the database. Reporting all errors at once gives API clients a useful 400 response.',
      skills: ['crud-validation'],
    }),
    cx({
      slug: 'order-dto',
      title: 'Nested DTO with money formatting',
      fn: 'toOrderDto',
      sig: 'toOrderDto(order, items)',
      prompt:
        "Export `toOrderDto(order, items)`. order row: `{ id, customer_id, status, placed_at }`; item rows: `{ order_id, sku, qty, unit_cents }`. Return `{ id, customerId, status, placedAt (ISO), items: [{ sku, qty, unitPrice, lineTotal }], total }` where money values are strings like `'12.50'` (cents / 100 with 2 decimals). Only include items whose order_id matches, sorted by sku.",
      solution: code`
        const money = (cents) => (cents / 100).toFixed(2);
        export function toOrderDto(order, items) {
          const mine = items.filter((i) => i.order_id === order.id).sort((a, b) => a.sku.localeCompare(b.sku));
          const totalCents = mine.reduce((sum, i) => sum + i.qty * i.unit_cents, 0);
          return {
            id: order.id,
            customerId: order.customer_id,
            status: order.status,
            placedAt: new Date(order.placed_at).toISOString(),
            items: mine.map((i) => ({ sku: i.sku, qty: i.qty, unitPrice: money(i.unit_cents), lineTotal: money(i.qty * i.unit_cents) })),
            total: money(totalCents),
          };
        }
      `,
      tests: [
        ['nested mapping', "const dto = mod.toOrderDto({ id: 1, customer_id: 9, status: 'paid', placed_at: 0 }, [{ order_id: 1, sku: 'tea', qty: 2, unit_cents: 450 }, { order_id: 2, sku: 'x', qty: 1, unit_cents: 1 }, { order_id: 1, sku: 'mug', qty: 1, unit_cents: 1250 }]); assert.deepStrictEqual(dto, { id: 1, customerId: 9, status: 'paid', placedAt: '1970-01-01T00:00:00.000Z', items: [{ sku: 'mug', qty: 1, unitPrice: '12.50', lineTotal: '12.50' }, { sku: 'tea', qty: 2, unitPrice: '4.50', lineTotal: '9.00' }], total: '21.50' });"],
        ['no items', "assert.equal(mod.toOrderDto({ id: 5, customer_id: 1, status: 'pending', placed_at: 0 }, []).total, '0.00');"],
        ["cent formatting, and the items array is not reordered", "const items = [{ order_id: 'o1', sku: 'b', qty: 3, unit_cents: 333 }, { order_id: 'o1', sku: 'a', qty: 1, unit_cents: 5 }, { order_id: 'o2', sku: 'a', qty: 1, unit_cents: 999 }]; const dto = mod.toOrderDto({ id: 'o1', customer_id: 'c', status: 'paid', placed_at: 86400000 }, items); assert.deepStrictEqual(dto.items, [{ sku: 'a', qty: 1, unitPrice: '0.05', lineTotal: '0.05' }, { sku: 'b', qty: 3, unitPrice: '3.33', lineTotal: '9.99' }]); assert.equal(dto.total, '10.04'); assert.equal(dto.placedAt, '1970-01-02T00:00:00.000Z'); assert.deepStrictEqual(items.map((i) => i.sku), ['b', 'a', 'a'], 'input array not reordered');"],
      ],
      nudge: "Filter the items to this order, sort them by sku, then map each row to its DTO shape.",
      hint: 'Sum in integer cents first, convert to a string only at the end.',
      why: 'Money stays in integer cents through every calculation and becomes a decimal string only at the boundary, which avoids floating-point drift and gives clients an exact, display-ready value. The DTO also assembles an aggregate from two tables, a shape no single row has.',
    }),
    cx({
      slug: 'spec-objects',
      title: 'Composable specifications',
      fn: 'spec',
      sig: 'spec(predicate)',
      prompt:
        'Export `spec(predicate)` returning `{ isSatisfiedBy(x), and(other), or(other), not() }`, where and/or/not return NEW specs. Also export `filterBy(items, s)` returning the items satisfying spec s. Specs must be reusable: combining them must not change the originals.',
      solution: code`
        export function spec(predicate) {
          return {
            isSatisfiedBy: (x) => Boolean(predicate(x)),
            and: (other) => spec((x) => predicate(x) && other.isSatisfiedBy(x)),
            or: (other) => spec((x) => predicate(x) || other.isSatisfiedBy(x)),
            not: () => spec((x) => !predicate(x)),
          };
        }
        export const filterBy = (items, s) => items.filter((x) => s.isSatisfiedBy(x));
      `,
      tests: [
        ['combinators', "const premium = mod.spec((c) => c.plan === 'premium'); const overdue = mod.spec((c) => c.balance > 0); const items = [{ id: 1, plan: 'premium', balance: 0 }, { id: 2, plan: 'free', balance: 10 }, { id: 3, plan: 'premium', balance: 5 }]; assert.equal(typeof mod.filterBy, 'function', 'export filterBy'); assert.deepStrictEqual(mod.filterBy(items, premium.and(overdue)).map((c) => c.id), [3]); assert.deepStrictEqual(mod.filterBy(items, premium.or(overdue)).map((c) => c.id), [1, 2, 3]); assert.deepStrictEqual(mod.filterBy(items, premium.not()).map((c) => c.id), [2]);"],
        ['originals unchanged and results are booleans', "const even = mod.spec((n) => n % 2 === 0); const big = mod.spec((n) => n > 10); even.and(big); assert.equal(even.isSatisfiedBy(4), true); assert.equal(mod.spec((n) => n).isSatisfiedBy(5), true); assert.equal(mod.spec((n) => n).isSatisfiedBy(0), false);"],
        ["chained combinators", "const pos = mod.spec((n) => n > 0); const even = mod.spec((n) => n % 2 === 0); const s = pos.and(even.not()).or(mod.spec((n) => n === -2)); assert.deepStrictEqual(mod.filterBy([-3, -2, -1, 0, 1, 2, 3, 4], s), [-2, 1, 3]); assert.equal(pos.not().not().isSatisfiedBy(5), true); assert.deepStrictEqual(mod.filterBy([], pos), []);"],
      ],
      nudge: "and, or and not each build a new predicate from the existing ones and wrap it with spec again.",
      hint: 'Each combinator calls spec(...) again with a new predicate that closes over the old ones.',
      why: 'Specifications turn business rules into named, testable values ("premium and overdue") that compose without nested ifs. Each combinator builds a new closure, so the original specs stay reusable building blocks, the same immutability idea applied to logic.',
      skills: ['higher-order-functions', 'closures'],
    }),
    cx({
      slug: 'spec-to-sql',
      title: 'Compile specifications to a parameterized WHERE clause',
      fn: 'toWhere',
      sig: 'toWhere(node, allowed)',
      prompt: code`
        Specs can also be data. Export \`toWhere(node, allowed)\` compiling a spec tree into \`{ sql, params }\`:
        - \`{ op: 'eq' | 'gt' | 'lt', field, value }\` gives \`field = ?\`, \`field > ?\` or \`field < ?\` with value pushed to params
        - \`{ op: 'and' | 'or', specs: [...] }\` joins each child, wrapped in parentheses, with \` AND \` / \` OR \`
        - \`{ op: 'not', spec }\` gives \`NOT (child)\`
        \`allowed\` is an array of column names; any field not in it throws an Error \`'field not allowed: ' + field\`. Unknown ops throw \`'unknown op: ' + op\`. Values are NEVER put into the SQL text.
        Example: and[eq status 'open', gt priority 2] gives \`{ sql: '(status = ?) AND (priority > ?)', params: ['open', 2] }\`.
      `,
      solution: code`
        const CMP = { eq: '=', gt: '>', lt: '<' };
        export function toWhere(node, allowed) {
          if (Object.hasOwn(CMP, node.op)) {
            if (!allowed.includes(node.field)) throw new Error('field not allowed: ' + node.field);
            return { sql: node.field + ' ' + CMP[node.op] + ' ?', params: [node.value] };
          }
          if (node.op === 'and' || node.op === 'or') {
            const parts = node.specs.map((s) => toWhere(s, allowed));
            return { sql: parts.map((p) => '(' + p.sql + ')').join(node.op === 'and' ? ' AND ' : ' OR '), params: parts.flatMap((p) => p.params) };
          }
          if (node.op === 'not') {
            const inner = toWhere(node.spec, allowed);
            return { sql: 'NOT (' + inner.sql + ')', params: inner.params };
          }
          throw new Error('unknown op: ' + node.op);
        }
      `,
      tests: [
        ['compiles nested specs', "const out = mod.toWhere({ op: 'and', specs: [{ op: 'eq', field: 'status', value: 'open' }, { op: 'or', specs: [{ op: 'gt', field: 'priority', value: 2 }, { op: 'not', spec: { op: 'eq', field: 'owner', value: 'bot' } }] }] }, ['status', 'priority', 'owner']); assert.deepStrictEqual(out, { sql: '(status = ?) AND ((priority > ?) OR (NOT (owner = ?)))', params: ['open', 2, 'bot'] });"],
        ['field whitelist and unknown op', "assert.throws(() => mod.toWhere({ op: 'eq', field: 'id; DROP TABLE x', value: 1 }, ['id']), { message: 'field not allowed: id; DROP TABLE x' }); assert.throws(() => mod.toWhere({ op: 'like', field: 'id', value: 1 }, ['id']), { message: 'unknown op: like' });"],
        ['runs against real SQLite', SQL('CREATE TABLE tickets (id INTEGER PRIMARY KEY, status TEXT, priority INTEGER);') + "db.exec(\"INSERT INTO tickets (status, priority) VALUES ('open', 1), ('open', 5), ('closed', 9), ('open', 3)\"); const w = mod.toWhere({ op: 'and', specs: [{ op: 'eq', field: 'status', value: 'open' }, { op: 'gt', field: 'priority', value: 2 }] }, ['status', 'priority']); const ids = db.prepare('SELECT id FROM tickets WHERE ' + w.sql + ' ORDER BY id').all(...w.params).map((r) => r.id); assert.deepStrictEqual(ids, [2, 4]);"],
        ['values never reach the SQL text', "const w = mod.toWhere({ op: 'eq', field: 'name', value: \"x' OR '1'='1\" }, ['name']); assert.equal(w.sql, 'name = ?'); assert.deepStrictEqual(w.params, [\"x' OR '1'='1\"]);"],
      ],
      hints: ['Recurse: leaves produce `field op ?`, branches combine children.', 'Collect params in the same left-to-right order as the placeholders.'],
      why: 'Compiling specs to SQL lets the database do the filtering instead of loading a whole table into memory. Column names cannot be bound as parameters, so they are checked against a whitelist, while every value still travels as a bound parameter. That combination is what makes dynamic filters safe.',
      skills: ['injection-defense', 'recursion'],
    }),
    cx({
      slug: 'memory-uow',
      title: 'In-memory unit of work',
      fn: 'createUnitOfWork',
      sig: 'createUnitOfWork(store)',
      prompt: code`
        \`store\` is a Map from id to record. Export \`createUnitOfWork(store)\` returning \`{ registerNew(record), registerDirty(record), registerDeleted(id), commit(), rollback(), pending() }\`:
        - register* calls only RECORD intent; the store does not change until commit
        - \`commit()\` applies all changes (new and dirty records are set by \`record.id\`, deleted ids removed), then clears the pending lists, and returns \`{ inserted, updated, deleted }\` counts
        - \`commit()\` first validates: a dirty or deleted id that is not in the store throws an Error \`'missing record: ' + id\`, and NOTHING is applied
        - \`rollback()\` clears pending changes; \`pending()\` returns the counts not yet committed
        Store copies of records, so later caller mutations do not leak in.
      `,
      solution: code`
        export function createUnitOfWork(store) {
          let created = [];
          let dirty = [];
          let deleted = [];
          const clear = () => { created = []; dirty = []; deleted = []; };
          return {
            registerNew: (r) => { created.push({ ...r }); },
            registerDirty: (r) => { dirty.push({ ...r }); },
            registerDeleted: (id) => { deleted.push(id); },
            pending: () => ({ inserted: created.length, updated: dirty.length, deleted: deleted.length }),
            rollback: clear,
            commit() {
              for (const id of [...dirty.map((r) => r.id), ...deleted]) {
                if (!store.has(id)) throw new Error('missing record: ' + id);
              }
              for (const r of created) store.set(r.id, r);
              for (const r of dirty) store.set(r.id, r);
              for (const id of deleted) store.delete(id);
              const counts = { inserted: created.length, updated: dirty.length, deleted: deleted.length };
              clear();
              return counts;
            },
          };
        }
      `,
      tests: [
        ['nothing changes until commit', "const store = new Map([[1, { id: 1, n: 1 }], [2, { id: 2, n: 2 }]]); const uow = mod.createUnitOfWork(store); uow.registerNew({ id: 3, n: 3 }); uow.registerDirty({ id: 1, n: 10 }); uow.registerDeleted(2); assert.equal(store.size, 2); assert.equal(store.get(1).n, 1); assert.deepStrictEqual(uow.pending(), { inserted: 1, updated: 1, deleted: 1 }); assert.deepStrictEqual(uow.commit(), { inserted: 1, updated: 1, deleted: 1 }); assert.deepStrictEqual([...store.keys()].sort(), [1, 3]); assert.equal(store.get(1).n, 10); assert.deepStrictEqual(uow.pending(), { inserted: 0, updated: 0, deleted: 0 });"],
        ['validation failure applies nothing', "const store = new Map([[1, { id: 1 }]]); const uow = mod.createUnitOfWork(store); uow.registerNew({ id: 2 }); uow.registerDeleted(99); assert.throws(() => uow.commit(), { message: 'missing record: 99' }); assert.equal(store.has(2), false); assert.equal(store.size, 1);"],
        ['rollback discards; records are copied', "const store = new Map(); const uow = mod.createUnitOfWork(store); uow.registerNew({ id: 1 }); uow.rollback(); assert.deepStrictEqual(uow.commit(), { inserted: 0, updated: 0, deleted: 0 }); const rec = { id: 5, name: 'a' }; uow.registerNew(rec); rec.name = 'changed'; uow.commit(); assert.equal(store.get(5).name, 'a');"],
      ],
      hints: ['Keep three private arrays; commit validates everything first, then applies.', 'Copy records when they are registered.'],
      why: 'Validate-then-apply is the in-memory analogue of a transaction: by checking every precondition before the first write, a failure can never leave the store half-updated. Services register changes as they go and commit once at the end of the business operation.',
    }),
    cx({
      slug: 'in-transaction',
      title: 'Transaction helper over node:sqlite',
      fn: 'inTransaction',
      sig: 'inTransaction(db, work)',
      prompt:
        'Export `inTransaction(db, work)`: run `BEGIN`, call `work(db)`, `COMMIT`, and return work\'s result. If work throws, `ROLLBACK` and rethrow the same error. Also export `transfer(db, fromId, toId, amount)` that uses inTransaction to move money between rows of `' + ACCOUNTS_DDL + '`; if either account does not exist throw an Error `\'no account\'`. (The CHECK constraint rejects overdrafts.)',
      solution: code`
        export function inTransaction(db, work) {
          db.exec('BEGIN');
          try {
            const result = work(db);
            db.exec('COMMIT');
            return result;
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
        export function transfer(db, fromId, toId, amount) {
          return inTransaction(db, () => {
            const debit = db.prepare('UPDATE accounts SET balance = balance - ? WHERE id = ?').run(amount, fromId);
            const credit = db.prepare('UPDATE accounts SET balance = balance + ? WHERE id = ?').run(amount, toId);
            if (debit.changes === 0 || credit.changes === 0) throw new Error('no account');
            return true;
          });
        }
      `,
      tests: [
        ['commits and returns the result', SQL(ACCOUNTS_DDL) + "db.exec(\"INSERT INTO accounts (owner, balance) VALUES ('a', 100), ('b', 0)\"); assert.equal(mod.inTransaction(db, (d) => { d.exec('UPDATE accounts SET balance = 50 WHERE id = 1'); return 'done'; }), 'done'); assert.equal(db.prepare('SELECT balance FROM accounts WHERE id = 1').get().balance, 50);"],
        ['rolls back and rethrows the same error', SQL(ACCOUNTS_DDL) + "db.exec(\"INSERT INTO accounts (owner, balance) VALUES ('a', 100)\"); const err = new Error('stop'); assert.throws(() => mod.inTransaction(db, (d) => { d.exec('UPDATE accounts SET balance = 1 WHERE id = 1'); throw err; }), (e) => e === err); assert.equal(db.prepare('SELECT balance FROM accounts WHERE id = 1').get().balance, 100); assert.equal(mod.inTransaction(db, () => 7), 7);"],
        ['transfer moves money atomically', SQL(ACCOUNTS_DDL) + "db.exec(\"INSERT INTO accounts (owner, balance) VALUES ('a', 100), ('b', 0)\"); assert.equal(typeof mod.transfer, 'function', 'export transfer'); mod.transfer(db, 1, 2, 30); assert.throws(() => mod.transfer(db, 1, 2, 500)); assert.throws(() => mod.transfer(db, 1, 99, 10), { message: 'no account' }); const rows = db.prepare('SELECT id, balance FROM accounts ORDER BY id').all().map((r) => [r.id, r.balance]); assert.deepStrictEqual(rows, [[1, 70], [2, 30]]);"],
      ],
      hints: ['try { work; COMMIT } catch { ROLLBACK; throw }.', 'In transfer, check `changes` on both updates; throwing inside the callback triggers the rollback.'],
      why: 'Centralizing BEGIN/COMMIT/ROLLBACK in one helper means no service can forget the rollback path. The failed transfer to account 99 is the key case: the debit already ran, and only the rollback restores it. Rethrowing the original error keeps its type and message for the caller.',
      skills: ['sql-transactions', 'error-handling'],
    }),
    cx({
      slug: 'sql-uow-challenge',
      title: 'Challenge: a SQLite unit of work for accounts',
      difficulty: 3,
      fn: 'createAccountUow',
      sig: 'createAccountUow(db)',
      prompt: code`
        Table: \`${ACCOUNTS_DDL}\`. Export \`createAccountUow(db)\` returning:
        - \`open(owner, balance)\`, \`adjust(id, delta)\`, \`close(id)\`: each only RECORDS an operation (in call order); nothing touches the database yet
        - \`commit()\`: inside ONE transaction, applies the operations in order (INSERT, \`UPDATE ... SET balance = balance + ?\`, DELETE). If an adjust or close affects 0 rows, throw an Error \`'no account ' + id\`. Any failure (including the CHECK constraint) rolls back everything and rethrows. On success returns \`{ opened: [newIds], applied: n }\` where n is the number of operations. Pending operations are cleared after a commit AND after a failed commit.
        - \`pending()\`: number of recorded operations
        The connection must remain usable after a failure.
      `,
      solution: code`
        export function createAccountUow(db) {
          let ops = [];
          return {
            open: (owner, balance) => { ops.push({ kind: 'open', owner, balance }); },
            adjust: (id, delta) => { ops.push({ kind: 'adjust', id, delta }); },
            close: (id) => { ops.push({ kind: 'close', id }); },
            pending: () => ops.length,
            commit() {
              const batch = ops;
              ops = [];
              const opened = [];
              db.exec('BEGIN');
              try {
                for (const op of batch) {
                  if (op.kind === 'open') {
                    opened.push(Number(db.prepare('INSERT INTO accounts (owner, balance) VALUES (?, ?)').run(op.owner, op.balance).lastInsertRowid));
                  } else if (op.kind === 'adjust') {
                    if (db.prepare('UPDATE accounts SET balance = balance + ? WHERE id = ?').run(op.delta, op.id).changes === 0) throw new Error('no account ' + op.id);
                  } else {
                    if (db.prepare('DELETE FROM accounts WHERE id = ?').run(op.id).changes === 0) throw new Error('no account ' + op.id);
                  }
                }
                db.exec('COMMIT');
                return { opened, applied: batch.length };
              } catch (err) {
                db.exec('ROLLBACK');
                throw err;
              }
            },
          };
        }
      `,
      tests: [
        ['nothing happens before commit', SQL(ACCOUNTS_DDL) + "const u = mod.createAccountUow(db); u.open('ada', 100); u.open('bo', 0); assert.equal(u.pending(), 2); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM accounts').get().n, 0); assert.deepStrictEqual(u.commit(), { opened: [1, 2], applied: 2 }); assert.equal(u.pending(), 0);"],
        ['applies a mixed batch in order', SQL(ACCOUNTS_DDL) + "db.exec(\"INSERT INTO accounts (owner, balance) VALUES ('a', 100), ('b', 50)\"); const u = mod.createAccountUow(db); u.adjust(1, -40); u.adjust(2, 40); u.close(2); u.open('c', 5); assert.deepStrictEqual(u.commit(), { opened: [2], applied: 4 }); const rows = db.prepare('SELECT id, owner, balance FROM accounts ORDER BY id').all().map((r) => [r.id, r.owner, r.balance]); assert.deepStrictEqual(rows, [[1, 'a', 60], [2, 'c', 5]], 'without AUTOINCREMENT SQLite reuses the freed max rowid');"],
        ['CHECK failure mid-batch rolls back earlier operations', SQL(ACCOUNTS_DDL) + "db.exec(\"INSERT INTO accounts (owner, balance) VALUES ('a', 100), ('b', 10)\"); const u = mod.createAccountUow(db); u.open('new', 1); u.adjust(1, 50); u.adjust(2, -11); assert.throws(() => u.commit()); const rows = db.prepare('SELECT id, balance FROM accounts ORDER BY id').all().map((r) => [r.id, r.balance]); assert.deepStrictEqual(rows, [[1, 100], [2, 10]]); assert.equal(u.pending(), 0);"],
        ['missing account rolls back and reports', SQL(ACCOUNTS_DDL) + "db.exec(\"INSERT INTO accounts (owner, balance) VALUES ('a', 100)\"); const u = mod.createAccountUow(db); u.adjust(1, -10); u.close(42); assert.throws(() => u.commit(), { message: 'no account 42' }); assert.equal(db.prepare('SELECT balance FROM accounts WHERE id = 1').get().balance, 100);"],
        ['connection usable after a failure; retry succeeds', SQL(ACCOUNTS_DDL) + "db.exec(\"INSERT INTO accounts (owner, balance) VALUES ('a', 5)\"); const u = mod.createAccountUow(db); u.adjust(1, -6); assert.throws(() => u.commit()); u.adjust(1, -5); assert.deepStrictEqual(u.commit(), { opened: [], applied: 1 }); assert.equal(db.prepare('SELECT balance FROM accounts WHERE id = 1').get().balance, 0);"],
        ['hostile owner names are bound', SQL(ACCOUNTS_DDL) + "const u = mod.createAccountUow(db); u.open(\"x'); DROP TABLE accounts; --\", 1); u.commit(); assert.equal(db.prepare('SELECT owner FROM accounts').get().owner, \"x'); DROP TABLE accounts; --\");"],
      ],
      hints: [
        'Store operations as plain objects ({ kind, ... }) in one array to preserve call order.',
        'Take the batch and reset the pending list BEFORE running SQL, so both success and failure clear it.',
        'Check `changes === 0` for adjust/close and throw inside the try so the catch rolls back.',
      ],
      explanation:
        'The unit of work separates deciding what should change (services call open/adjust/close as they run business logic) from making it durable (one commit, one transaction). Because every write happens between BEGIN and COMMIT, the CHECK violation on the third operation also undoes the insert and the credit that preceded it. That is the guarantee a "transfer plus fee plus audit row" operation needs. Clearing the batch on failure prevents a retry from replaying stale operations, and the final tests prove the connection is not left inside an open transaction.',
      skills: ['sql-transactions', 'design-patterns'],
    }),
    cx({
      slug: 'import-products',
      title: 'Atomic import of validated DTOs',
      reviewOf: ref(M, 'uow-dto-specs', 'sql-uow-challenge'),
      fn: 'importProducts',
      sig: 'importProducts(db, dtos)',
      prompt: code`
        Tables: \`${PRODUCTS_DDL}\`. Export \`importProducts(db, dtos)\` where each DTO is \`{ sku, name, price }\` from a CSV upload (price is a decimal STRING like '4.50').
        - Map each DTO to a row: sku trimmed and uppercased, name trimmed, price_cents = Math.round(Number(price) * 100).
        - Validate BEFORE writing anything: sku and name must be non-empty and price must be a finite number greater than 0, otherwise return \`{ ok: false, index, error: 'invalid row' }\` for the FIRST bad DTO, and write nothing.
        - Then insert every row plus one import_log row \`(count)\` inside a single transaction. If the database rejects any insert (for example a duplicate sku), roll back everything and return \`{ ok: false, index, error: 'conflict' }\` with the index of the failing DTO.
        - On success return \`{ ok: true, count }\`.
      `,
      solution: code`
        export function importProducts(db, dtos) {
          const rows = [];
          for (let i = 0; i < dtos.length; i++) {
            const d = dtos[i];
            const sku = String(d.sku ?? '').trim().toUpperCase();
            const name = String(d.name ?? '').trim();
            const price = Number(d.price);
            if (!sku || !name || !Number.isFinite(price) || price <= 0) return { ok: false, index: i, error: 'invalid row' };
            rows.push({ sku, name, price_cents: Math.round(price * 100) });
          }
          const insert = db.prepare('INSERT INTO products (sku, name, price_cents) VALUES (?, ?, ?)');
          db.exec('BEGIN');
          let i = 0;
          try {
            for (; i < rows.length; i++) insert.run(rows[i].sku, rows[i].name, rows[i].price_cents);
            db.prepare('INSERT INTO import_log (count) VALUES (?)').run(rows.length);
            db.exec('COMMIT');
            return { ok: true, count: rows.length };
          } catch {
            db.exec('ROLLBACK');
            return { ok: false, index: i, error: 'conflict' };
          }
        }
      `,
      tests: [
        ['imports and logs', SQL(PRODUCTS_DDL) + "assert.deepStrictEqual(mod.importProducts(db, [{ sku: ' tea-1 ', name: ' Green Tea ', price: '4.50' }, { sku: 'mug-2', name: 'Mug', price: '19.99' }]), { ok: true, count: 2 }); const rows = db.prepare('SELECT sku, name, price_cents FROM products ORDER BY id').all().map((r) => ({ ...r })); assert.deepStrictEqual(rows, [{ sku: 'TEA-1', name: 'Green Tea', price_cents: 450 }, { sku: 'MUG-2', name: 'Mug', price_cents: 1999 }]); assert.equal(db.prepare('SELECT count FROM import_log').get().count, 2);"],
        ['invalid DTO writes nothing', SQL(PRODUCTS_DDL) + "assert.deepStrictEqual(mod.importProducts(db, [{ sku: 'a', name: 'A', price: '1' }, { sku: 'b', name: 'B', price: 'abc' }, { sku: '', name: 'C', price: '1' }]), { ok: false, index: 1, error: 'invalid row' }); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM products').get().n, 0); assert.deepStrictEqual(mod.importProducts(db, [{ sku: 'z', name: 'Z', price: '0' }]), { ok: false, index: 0, error: 'invalid row' });"],
        ['duplicate sku rolls back the whole import', SQL(PRODUCTS_DDL) + "db.exec(\"INSERT INTO products (sku, name, price_cents) VALUES ('OLD', 'Old', 100)\"); assert.deepStrictEqual(mod.importProducts(db, [{ sku: 'new', name: 'New', price: '2' }, { sku: 'old', name: 'Clash', price: '3' }]), { ok: false, index: 1, error: 'conflict' }); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM products').get().n, 1); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM import_log').get().n, 0); assert.deepStrictEqual(mod.importProducts(db, [{ sku: 'new', name: 'New', price: '2' }]), { ok: true, count: 1 });"],
      ],
      hints: ['Two phases: map and validate everything, then write everything in one transaction.', 'Track the loop index outside the try so the catch can report which DTO failed.'],
      why: 'This applies the unit-of-work idea to a bulk import: DTO mapping and validation happen up front (cheap, no database), and the writes plus the audit row commit as one unit. A half-imported catalog is worse than a rejected file, because the user cannot simply fix the CSV and retry.',
      skills: ['sql-transactions', 'crud-validation'],
    }),
  ]
);

export default module_(M, 'Data Access Patterns', [repositories, uowDtoSpecs]);
