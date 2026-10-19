// Shared helpers for "Project: Blog & CMS".
// Persistence exercises run REAL in-memory SQLite (node:sqlite). Pure functions
// (slugs, markdown rendering, search scoring, feeds) run as plain JavaScript. No server, no network.
export const COURSE = 'project-blog';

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

export const TABLES = {
  users: "CREATE TABLE users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('author','editor','admin')));",
  posts:
    "CREATE TABLE posts(id INTEGER PRIMARY KEY, author_id INTEGER NOT NULL REFERENCES users(id), title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 200), slug TEXT NOT NULL UNIQUE, body_md TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','in_review','scheduled','published','archived')), publish_at INTEGER, published_at INTEGER, updated_at INTEGER NOT NULL, CHECK(status <> 'scheduled' OR publish_at IS NOT NULL));",
  revisions:
    'CREATE TABLE revisions(id INTEGER PRIMARY KEY, post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE, title TEXT NOT NULL, body_md TEXT NOT NULL, saved_at INTEGER NOT NULL);',
  tags: 'CREATE TABLE tags(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);',
  post_tags:
    'CREATE TABLE post_tags(post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE, tag_id INTEGER NOT NULL REFERENCES tags(id), PRIMARY KEY(post_id, tag_id));',
  comments:
    "CREATE TABLE comments(id INTEGER PRIMARY KEY, post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE, parent_id INTEGER REFERENCES comments(id), author_name TEXT NOT NULL, body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','spam')), created_at INTEGER NOT NULL);",
};

const SEED = "INSERT INTO users(id, name, role) VALUES (1, 'Ada', 'author'), (2, 'Ben', 'author'), (3, 'Cleo', 'editor'), (4, 'Dev', 'admin');";

/** Test helpers available after the prelude (only use the ones whose tables exist). */
const HELPERS = [
  'let __n = 0;',
  "const addPost = (o = {}) => Number(db.prepare('INSERT INTO posts(author_id, title, slug, body_md, status, publish_at, published_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(o.author ?? 1, o.title ?? 'Post', o.slug ?? ('post-' + (++__n)), o.body ?? '', o.status ?? 'draft', o.publishAt ?? null, o.publishedAt ?? null, o.updatedAt ?? 1).lastInsertRowid);",
  "const getPost = (id) => plain(db.prepare('SELECT * FROM posts WHERE id = ?').get(id) ?? null);",
  "const tagPost = (postId, ...names) => { for (const n of names) { db.prepare('INSERT OR IGNORE INTO tags(name) VALUES (?)').run(n); db.prepare('INSERT OR IGNORE INTO post_tags(post_id, tag_id) VALUES (?, (SELECT id FROM tags WHERE name = ?))').run(postId, n); } };",
  "const addComment = (postId, o = {}) => Number(db.prepare('INSERT INTO comments(post_id, parent_id, author_name, body, status, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(postId, o.parent ?? null, o.author ?? 'reader', o.body ?? 'Nice post', o.status ?? 'pending', o.at ?? 1).lastInsertRowid);",
  'const count = (table, where = \'1\') => db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`).get().n;',
].join(' ');

/**
 * Prelude: db + every project table except `without`, plus four seeded users
 * (1 Ada author, 2 Ben author, 3 Cleo editor, 4 Dev admin)
 * and helpers addPost, getPost, tagPost, addComment, count.
 */
export const P = (without = []) => {
  const sql = Object.entries(TABLES).filter(([k]) => !without.includes(k)).map(([, v]) => v).join(' ');
  return `${DB} db.exec(${JSON.stringify(sql)}); ${without.includes('users') ? '' : `db.exec(${JSON.stringify(SEED)});`} ${HELPERS}`;
};

/** Full schema prelude with seeded users. */
export const BLOG = P();

// ---- Reusable reference code (solutions include these when a task builds on them) ----

export const SLUGIFY = `export function slugify(title) {
  const s = String(title)
    .normalize('NFD').replace(/[\\u0300-\\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s.slice(0, 60).replace(/-+$/, '') || 'untitled';
}`;

export const UNIQUE_SLUG = `export function uniqueSlug(base, taken) {
  const used = new Set(taken);
  if (!used.has(base)) return base;
  let n = 2;
  while (used.has(base + '-' + n)) n++;
  return base + '-' + n;
}`;

export const TRANSITIONS = `const TRANSITIONS = {
  submit:     { from: ['draft'], to: 'in_review' },
  reject:     { from: ['in_review'], to: 'draft' },
  schedule:   { from: ['draft', 'in_review'], to: 'scheduled' },
  unschedule: { from: ['scheduled'], to: 'draft' },
  publish:    { from: ['draft', 'in_review', 'scheduled'], to: 'published' },
  unpublish:  { from: ['published'], to: 'draft' },
  archive:    { from: ['published'], to: 'archived' },
  restore:    { from: ['archived'], to: 'draft' },
};`;

export const ESCAPE_HTML = `export function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}`;

export const SAFE_URL = `export function safeUrl(url) {
  if (typeof url !== 'string') return null;
  const u = url.trim();
  if (u === '' || /[\\s\\x00-\\x1f]/.test(u)) return null;
  if (/^https?:\\/\\/[^/]/i.test(u) || /^mailto:/i.test(u)) return u;
  if (u.startsWith('/') && !u.startsWith('//')) return u;
  if (u.startsWith('#')) return u;
  return null;
}`;

export const ESCAPE_XML = `export function escapeXml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}`;

export const POSTS_DOC = [
  '```sql',
  'CREATE TABLE posts(',
  '  id           INTEGER PRIMARY KEY,',
  '  author_id    INTEGER NOT NULL REFERENCES users(id),',
  '  title        TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 200),',
  '  slug         TEXT NOT NULL UNIQUE,',
  "  body_md      TEXT NOT NULL DEFAULT '',",
  "  status       TEXT NOT NULL DEFAULT 'draft'",
  "               CHECK(status IN ('draft','in_review','scheduled','published','archived')),",
  '  publish_at   INTEGER,           -- when a scheduled post goes live (ms)',
  '  published_at INTEGER,           -- first time it went live (ms)',
  '  updated_at   INTEGER NOT NULL,',
  "  CHECK(status <> 'scheduled' OR publish_at IS NOT NULL)",
  ');',
  '```',
].join('\n');
