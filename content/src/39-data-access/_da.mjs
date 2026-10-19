// Shared helpers and the seed database for the Data Access Layers course.
// Every database exercise runs against REAL SQLite (node:sqlite, in memory).
// Expected rows are computed at BUILD TIME with the same engine (see `q()`),
// then baked into the test code as literals.
// node:sqlite rows have a null prototype, so tests spread rows into plain objects.
import { DatabaseSync } from 'node:sqlite';

export const COURSE = 'data-access';

/** A code test: name + body. */
export const t = (name, code, input) => ({ name, code, ...(input === undefined ? {} : { input }) });

/** First assertion of a codeEx test: the export exists. */
export const has = (fn) => `assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');\n`;

/** Full exercise id inside this course (for reviewOf). */
export const ref = (moduleId, lessonId, slug) => `${COURSE}/${moduleId}/${lessonId}/${slug}`;

/** Starter: optional import line + a commented signature with a hole. */
export const S = (sig, imports = '') => `${imports ? imports + '\n\n' : ''}export function ${sig} {\n  // your code here\n}\n`;

export const SCHEMA = `
CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  is_admin INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE TABLE posts (
  id INTEGER PRIMARY KEY,
  author_id INTEGER NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  tags TEXT NOT NULL DEFAULT '[]',
  views INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE TABLE comments (
  id INTEGER PRIMARY KEY,
  post_id INTEGER NOT NULL REFERENCES posts(id),
  author_id INTEGER NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  deleted_at TEXT
);
`;

export const SEED = `
INSERT INTO users (id, email, display_name, is_admin, created_at, deleted_at) VALUES
  (1, 'ada@example.com', 'Ada Lovelace', 1, '2026-01-05T10:00:00Z', NULL),
  (2, 'grace@example.com', 'Grace Hopper', 0, '2026-02-11T09:30:00Z', NULL),
  (3, 'linus@example.com', 'Linus T', 0, '2026-03-20T14:15:00Z', '2026-06-01T00:00:00Z'),
  (4, 'margaret@example.com', 'Margaret Hamilton', 0, '2026-04-02T08:00:00Z', NULL);
INSERT INTO posts (id, author_id, title, status, tags, views, created_at, deleted_at) VALUES
  (1, 1, 'Notes on the Engine', 'published', '["history","math"]', 120, '2026-01-10T12:00:00Z', NULL),
  (2, 2, 'Compilers for Everyone', 'published', '["compilers"]', 300, '2026-02-15T12:00:00Z', NULL),
  (3, 1, 'Draft: Loops', 'draft', '[]', 0, '2026-03-01T12:00:00Z', NULL),
  (4, 4, 'Apollo Guidance', 'published', '["space","history"]', 250, '2026-04-10T12:00:00Z', NULL),
  (5, 3, 'Old Kernel Post', 'published', '["kernels"]', 90, '2026-05-01T12:00:00Z', '2026-06-01T00:00:00Z'),
  (6, 2, 'Debugging Moths', 'draft', '["history"]', 15, '2026-05-20T12:00:00Z', NULL);
INSERT INTO comments (id, post_id, author_id, body, deleted_at) VALUES
  (1, 1, 2, 'Fascinating', NULL),
  (2, 1, 4, 'Great read', NULL),
  (3, 2, 1, 'Agreed', NULL),
  (4, 4, 2, 'Inspiring', NULL),
  (5, 4, 1, 'Wow', '2026-06-02T00:00:00Z'),
  (6, 2, 4, 'Bookmarked', NULL);
`;

/** Markdown description of the seed, for prompts. */
export const SEED_MD = `The tests hand you a real in-memory SQLite database (\`node:sqlite\`) with this schema:

\`\`\`sql
users(id, email UNIQUE, display_name, is_admin 0/1, created_at, deleted_at)
posts(id, author_id -> users, title, status 'draft'|'published', tags JSON text, views, created_at, deleted_at)
comments(id, post_id -> posts, author_id -> users, body, deleted_at)
\`\`\`

Seed: users 1 Ada (admin), 2 Grace, 3 Linus (soft-deleted), 4 Margaret. Posts 1-6 (post 5 by Linus is soft-deleted; posts 3 and 6 are drafts). Six comments (comment 5 is soft-deleted).`;

/** Test preamble: `fresh()` makes a seeded database, `db` is one, `plain` copies a row. */
export const DB = `
const { DatabaseSync } = await import('node:sqlite');
const fresh = (seed = true) => { const d = new DatabaseSync(':memory:'); d.exec('PRAGMA foreign_keys = ON;'); d.exec(${JSON.stringify(SCHEMA)}); if (seed) d.exec(${JSON.stringify(SEED)}); return d; };
const db = fresh();
const plain = (r) => (r == null ? r : { ...r });
`;

/** Test helper: spy(db) wraps a database and logs every statement execution. */
export const SPY = `
const spy = (inner) => { const log = []; return { log, exec: (s) => inner.exec(s), prepare(sql) { const st = inner.prepare(sql); const wrap = (m) => (...a) => { log.push(sql); return st[m](...a); }; return { all: wrap('all'), get: wrap('get'), run: wrap('run'), iterate: wrap('iterate') }; } }; };
`;

/** Build-time: run SQL against a fresh seeded database and return plain rows. */
export function q(sql, params = []) {
  const d = new DatabaseSync(':memory:');
  d.exec('PRAGMA foreign_keys = ON;');
  d.exec(SCHEMA);
  d.exec(SEED);
  return d.prepare(sql).all(...params).map((r) => ({ ...r }));
}

export const J = (v) => JSON.stringify(v);
