// Shared helpers for "Project: Task Tracker API".
// Persistence exercises run REAL in-memory SQLite (node:sqlite). Route handlers run against
// a fake req/res recorder and fake repositories: a plain-JS simulation of Express, no server.
export const COURSE = 'project-task-api';

/** A code test: name + body (+ optional JSON-serializable input for feedback). */
export const t = (name, code, input) => ({ name, code, ...(input === undefined ? {} : { input }) });

/** Full exercise id inside this course (for reviewOf). */
export const ref = (moduleId, lessonId, slug) => `${COURSE}/${moduleId}/${lessonId}/${slug}`;

/** Starter: an exported function signature with a hole. */
export const S = (sig) => `export function ${sig} {\n  // your code here\n}\n`;

/** Assert that mod exports a function. */
export const has = (name) => `assert.equal(typeof mod.${name}, 'function', 'export a function named ${name}');`;

/** Plain JSON copy of SQLite rows (null-prototype objects) for deepStrictEqual. */
export const PLAIN = 'const plain = (v) => JSON.parse(JSON.stringify(v));';

/** Test prelude: a fresh real in-memory SQLite database named `db` with foreign keys on. */
export const DB =
  "process.removeAllListeners('warning'); const { DatabaseSync } = await import('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec('PRAGMA foreign_keys = ON'); " + PLAIN;

/** Proves the connection is not stuck inside a transaction. */
export const USABLE = "db.exec('BEGIN'); db.exec('ROLLBACK');";

/** The project schema as one SQL string. */
export const SCHEMA_SQL = [
  'CREATE TABLE users(id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL);',
  'CREATE TABLE tasks(id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,',
  " title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 200), description TEXT NOT NULL DEFAULT '',",
  " status TEXT NOT NULL DEFAULT 'todo' CHECK(status IN ('todo','doing','done')),",
  " priority TEXT NOT NULL DEFAULT 'medium' CHECK(priority IN ('low','medium','high')),",
  ' due_date TEXT, version INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, completed_at INTEGER);',
  'CREATE TABLE task_tags(task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE, tag TEXT NOT NULL, PRIMARY KEY(task_id, tag));',
  'CREATE INDEX tasks_owner_status ON tasks(owner_id, status);',
].join('\n');

/** The same schema formatted for lesson markdown. */
export const SCHEMA_DOC = [
  '```sql',
  'CREATE TABLE users(id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL);',
  'CREATE TABLE tasks(',
  '  id          INTEGER PRIMARY KEY,',
  '  owner_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,',
  '  title       TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 200),',
  "  description TEXT NOT NULL DEFAULT '',",
  "  status      TEXT NOT NULL DEFAULT 'todo' CHECK(status IN ('todo','doing','done')),",
  "  priority    TEXT NOT NULL DEFAULT 'medium' CHECK(priority IN ('low','medium','high')),",
  '  due_date    TEXT,                 -- YYYY-MM-DD or NULL',
  '  version     INTEGER NOT NULL DEFAULT 1,',
  '  created_at  INTEGER NOT NULL,     -- ms from the injected clock',
  '  updated_at  INTEGER NOT NULL,',
  '  completed_at INTEGER',
  ');',
  'CREATE TABLE task_tags(',
  '  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,',
  '  tag     TEXT NOT NULL,',
  '  PRIMARY KEY(task_id, tag)',
  ');',
  'CREATE INDEX tasks_owner_status ON tasks(owner_id, status);',
  '```',
].join('\n');

/** Prelude: db + full schema + two users (1 ana, 2 ben). */
export const WITH_SCHEMA = `${DB} db.exec(${JSON.stringify(SCHEMA_SQL)}); db.exec("INSERT INTO users(id, email, name) VALUES (1, 'ana@x.com', 'Ana'), (2, 'ben@x.com', 'Ben')");`;

/** Insert a task row quickly in tests: ins(id, owner, title, extra) with defaults. */
export const INS =
  "const ins = (id, owner, title, o = {}) => { db.prepare('INSERT INTO tasks(id, owner_id, title, status, priority, due_date, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(id, owner, title, o.status ?? 'todo', o.priority ?? 'medium', o.dueDate ?? null, o.createdAt ?? id * 10, o.createdAt ?? id * 10); for (const tag of o.tags ?? []) db.prepare('INSERT INTO task_tags(task_id, tag) VALUES (?, ?)').run(id, tag); };";

/** Fake res recorder (Express-like): status/json/set/end all chain. */
export const RES =
  'const mkRes = () => ({ statusCode: 200, body: undefined, headers: {}, ended: false, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; this.ended = true; return this; }, set(k, v) { this.headers[String(k).toLowerCase()] = v; return this; }, end() { this.ended = true; return this; } });';

/** Fake in-memory task repository with the same contract as the SQLite repo. */
export const REPO =
  'const mkRepo = (seed = []) => { const m = new Map(seed.map((x) => [x.id, structuredClone(x)])); let next = seed.reduce((a, x) => Math.max(a, x.id), 0) + 1; return { calls: [], create(data) { this.calls.push(["create", data]); const x = { ...structuredClone(data), id: next++ }; m.set(x.id, x); return structuredClone(x); }, get(id) { this.calls.push(["get", id]); const x = m.get(id); return x ? structuredClone(x) : null; }, update(id, changes) { this.calls.push(["update", id, changes]); const x = m.get(id); if (!x) return null; Object.assign(x, structuredClone(changes)); return structuredClone(x); }, remove(id) { this.calls.push(["remove", id]); return m.delete(id); }, list(ownerId) { this.calls.push(["list", ownerId]); return [...m.values()].filter((x) => x.ownerId === ownerId).map((x) => structuredClone(x)); }, all() { return [...m.values()]; } }; };';

/** makeClock(start): injectable fake clock with now()/advance(ms). */
export const CLOCK = 'const makeClock = (start = 0) => { let v = start; return { now: () => v, advance: (ms) => { v += ms; } }; };';

/** A full domain task with overrides. */
export const TASK =
  "const task = (o = {}) => ({ id: 1, ownerId: 1, title: 'Write report', description: '', status: 'todo', priority: 'medium', dueDate: null, tags: [], version: 1, createdAt: 100, updatedAt: 100, completedAt: null, ...o });";
