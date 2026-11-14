// Each migration runs once, in order. Never edit a migration that has already run somewhere:
// add a new one to the end instead.
const migrations = [
  `CREATE TABLE tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER,
    title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'doing', 'done')),
    priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
    due_date TEXT,
    tags TEXT NOT NULL DEFAULT '[]',
    version INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    completed_at INTEGER
  )`,
  `ALTER TABLE tasks ADD COLUMN deleted_at INTEGER`,
  `CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    expires_at INTEGER NOT NULL
  )`,
  // Projects own tasks. A task keeps working through /tasks; inside a project it also has a rank, the
  // string its project's list is sorted by. The unique index stops two tasks sharing a place, and its
  // first column, project_id, makes "the tasks of project 7" an index lookup.
  `CREATE TABLE projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL REFERENCES users(id),
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX projects_owner ON projects (owner_id);
  ALTER TABLE tasks ADD COLUMN project_id INTEGER REFERENCES projects(id) ON DELETE RESTRICT;
  ALTER TABLE tasks ADD COLUMN rank TEXT;
  CREATE UNIQUE INDEX tasks_project_rank ON tasks (project_id, rank) WHERE project_id IS NOT NULL`,
];

/** Brings the database up to the newest schema. Safe to call on every start. */
export function migrate(db) {
  // SQLite ignores REFERENCES until this is on, per connection. With it on, ON DELETE RESTRICT is a
  // second line of defence behind the app's own "project_not_empty" check.
  db.exec('PRAGMA foreign_keys = ON');
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY)');
  const { applied } = db.prepare('SELECT COALESCE(MAX(version), 0) AS applied FROM schema_migrations').get();
  for (let version = applied + 1; version <= migrations.length; version++) {
    // A migration and its bookkeeping row succeed or fail together.
    db.exec('BEGIN');
    try {
      db.exec(migrations[version - 1]);
      db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(version);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
}
