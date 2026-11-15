// Test preludes shared by the modules added in the wave-14 expansion of crud-relations.
// All SQL runs against REAL in-memory SQLite (node:sqlite), through the `db` created by DB in _crud.mjs.

/**
 * Wraps db.prepare so the test can count statement EXECUTIONS (get/all/run), not prepare calls.
 * After this prelude: `execs()` is the number of executions so far, `sqlLog` holds every prepared SQL text
 * and `prep0` is the unwrapped prepare.
 */
export const COUNT_EXECS =
  "let execCount = 0; const sqlLog = []; const prep0 = db.prepare.bind(db); db.prepare = (sql) => { sqlLog.push(sql); const st = prep0(sql); return { get: (...a) => { execCount++; return st.get(...a); }, all: (...a) => { execCount++; return st.all(...a); }, run: (...a) => { execCount++; return st.run(...a); } }; }; const execs = () => execCount;";

/**
 * Records the ORDER of database actions in `txLog`: 'BEGIN' | 'COMMIT' | 'ROLLBACK' for transaction control
 * (through db.exec or a prepared statement) and 'stmt' for every other statement EXECUTION.
 * Preparing a statement is not an action, so solutions may prepare statements wherever they like.
 * `txRaw` is the unwrapped prepare for the test's own queries.
 */
export const TX_LOG =
  "const txLog = []; const txKind = (sql) => { const w = String(sql).trim().split(/[\\s;]+/)[0].toUpperCase(); return w === 'BEGIN' || w === 'ROLLBACK' ? w : (w === 'COMMIT' || w === 'END' ? 'COMMIT' : 'stmt'); }; const txExec0 = db.exec.bind(db); const txRaw = db.prepare.bind(db); db.exec = (sql) => { txLog.push(txKind(sql)); return txExec0(sql); }; db.prepare = (sql) => { const st = txRaw(sql); const kind = txKind(sql); return new Proxy(st, { get: (target, prop) => { const v = target[prop]; if (typeof v !== 'function') return v; return (...a) => { if (prop === 'get' || prop === 'all' || prop === 'run' || prop === 'iterate') txLog.push(kind); return v.apply(target, a); }; } }); };";

/** Asserts that the call logged by TX_LOG did all its database work inside exactly one transaction ending in `end`. */
export const txWrapped = (end = 'COMMIT') =>
  `assert.ok(txLog.length > 0, 'the call ran no SQL'); assert.equal(txLog[0], 'BEGIN', 'every read and write of this call must happen inside the transaction, but the first database action was a ' + txLog[0] + ' (' + txLog.join(', ') + ')'); assert.equal(txLog.filter((k) => k === 'BEGIN').length, 1, 'use ONE transaction: ' + txLog.join(', ')); assert.equal(txLog.at(-1), '${end}', 'the last database action must be ${end}: ' + txLog.join(', ')); txLog.length = 0;`;

/**
 * Simulates another request writing at the last moment: the FIRST time a statement whose SQL matches `pattern`
 * is EXECUTED (run/get/all, or db.exec of such SQL), `raceSql` runs just before it. Because it hooks execution,
 * it does not matter where or when the solution prepared its statements. `raced()` tells whether it fired;
 * `raceRaw` is the unwrapped prepare.
 */
export const raceBefore = (pattern, raceSql) =>
  `let raceFired = false; const raceExec0 = db.exec.bind(db); const raceRaw = db.prepare.bind(db); const raceRe = ${pattern}; const raceFire = () => { if (!raceFired) { raceFired = true; raceExec0(${JSON.stringify(raceSql)}); } }; db.prepare = (sql) => { const st = raceRaw(sql); if (!raceRe.test(sql)) return st; return new Proxy(st, { get: (target, prop) => { const v = target[prop]; if (typeof v !== 'function') return v; return (...a) => { if (prop === 'get' || prop === 'all' || prop === 'run' || prop === 'iterate') raceFire(); return v.apply(target, a); }; } }); }; db.exec = (sql) => { if (raceRe.test(sql)) raceFire(); return raceExec0(sql); }; const raced = () => raceFired;`;

/** users, teams and a memberships junction with payload (role, joined_at) and a composite key. */
export const TEAM_SQL =
  "db.exec(\"CREATE TABLE users(id INTEGER PRIMARY KEY, name TEXT NOT NULL); CREATE TABLE teams(id INTEGER PRIMARY KEY, name TEXT NOT NULL); CREATE TABLE memberships(team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, role TEXT NOT NULL CHECK (role IN ('owner','editor','viewer')), joined_at TEXT NOT NULL, PRIMARY KEY (team_id, user_id)); CREATE TABLE documents(id INTEGER PRIMARY KEY, team_id INTEGER NOT NULL REFERENCES teams(id), title TEXT NOT NULL); INSERT INTO users VALUES (1,'Ana'),(2,'Ben'),(3,'Cy'),(4,'Di'); INSERT INTO teams VALUES (10,'Web'),(20,'Ops'); INSERT INTO memberships VALUES (10,1,'owner','2026-01-01'),(10,2,'editor','2026-01-02'),(20,2,'owner','2026-01-03'),(20,3,'viewer','2026-01-04'); INSERT INTO documents VALUES (100,10,'Roadmap'),(200,20,'Runbook');\");";

/**
 * posts, tags and a post_tags junction WITH payload (its own id, added_at, added_by), an audit table for link
 * changes, and a write log (wlog) filled by triggers on post_tags.
 */
export const TAG_SQL =
  "db.exec(\"CREATE TABLE posts(id INTEGER PRIMARY KEY, title TEXT NOT NULL); CREATE TABLE tags(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE); CREATE TABLE post_tags(id INTEGER PRIMARY KEY AUTOINCREMENT, post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE, tag_id INTEGER NOT NULL REFERENCES tags(id), added_at TEXT NOT NULL, added_by TEXT NOT NULL, UNIQUE (post_id, tag_id)); CREATE TABLE tag_audit(id INTEGER PRIMARY KEY AUTOINCREMENT, post_id INTEGER NOT NULL, tag_id INTEGER NOT NULL, action TEXT NOT NULL CHECK (action IN ('attach','detach')), actor TEXT NOT NULL, at TEXT NOT NULL); INSERT INTO posts VALUES (1,'Intro'),(2,'Deep dive'),(3,'Draft'); INSERT INTO tags VALUES (1,'sql'),(2,'node'),(3,'css'),(4,'react'); INSERT INTO post_tags(post_id, tag_id, added_at, added_by) VALUES (1,1,'d1','ana'),(1,2,'d1','ana'),(2,1,'d2','ben'); CREATE TABLE wlog(op TEXT NOT NULL); CREATE TRIGGER wlog_i AFTER INSERT ON post_tags BEGIN INSERT INTO wlog VALUES ('insert'); END; CREATE TRIGGER wlog_d AFTER DELETE ON post_tags BEGIN INSERT INTO wlog VALUES ('delete'); END; CREATE TRIGGER wlog_u AFTER UPDATE ON post_tags BEGIN INSERT INTO wlog VALUES ('update'); END;\");";

/** tasks, projects and polymorphic comments addressed by (target_type, target_id). */
export const POLY_SQL =
  "db.exec(\"CREATE TABLE tasks(id INTEGER PRIMARY KEY, title TEXT NOT NULL); CREATE TABLE projects(id INTEGER PRIMARY KEY, name TEXT NOT NULL); CREATE TABLE comments(id INTEGER PRIMARY KEY, target_type TEXT NOT NULL, target_id INTEGER NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL); CREATE INDEX comments_target ON comments(target_type, target_id); INSERT INTO tasks VALUES (1,'Login'),(2,'Signup'),(5,'Billing'); INSERT INTO projects VALUES (1,'Web'),(5,'Mobile'); INSERT INTO comments VALUES (1,'task',1,'t1-a','2026-03-01'),(2,'project',1,'p1-a','2026-03-02'),(3,'task',5,'t5-a','2026-03-03'),(4,'project',5,'p5-a','2026-03-04'),(5,'task',1,'t1-b','2026-03-05');\");";

/**
 * orders (with a version) and their lines; (order_id, sku) is unique and qty must be >= 1.
 * llog records every DELETE and INSERT on order_lines (through triggers), so tests can see row identity churn.
 */
export const ORDER_SQL =
  "db.exec(\"CREATE TABLE orders(id INTEGER PRIMARY KEY, note TEXT NOT NULL, version INTEGER NOT NULL); CREATE TABLE order_lines(id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE, sku TEXT NOT NULL, qty INTEGER NOT NULL CHECK (qty >= 1), UNIQUE (order_id, sku)); INSERT INTO orders VALUES (1,'first',3),(2,'other',1); INSERT INTO order_lines VALUES (11,1,'A',1),(12,1,'B',2),(13,1,'C',3),(21,2,'A',9); CREATE TABLE llog(op TEXT NOT NULL, line_id INTEGER NOT NULL); CREATE TRIGGER llog_d AFTER DELETE ON order_lines BEGIN INSERT INTO llog VALUES ('delete', old.id); END; CREATE TRIGGER llog_i AFTER INSERT ON order_lines BEGIN INSERT INTO llog VALUES ('insert', new.id); END;\");";

/** tasks (with a version) and checklist items that have no identity of their own. */
export const CHECKLIST_SQL =
  "db.exec(\"CREATE TABLE tasks(id INTEGER PRIMARY KEY, title TEXT NOT NULL, version INTEGER NOT NULL); CREATE TABLE checklist_items(task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE, position INTEGER NOT NULL, label TEXT NOT NULL CHECK (length(label) > 0), PRIMARY KEY (task_id, position)); INSERT INTO tasks VALUES (1,'Ship',2),(2,'Other',1); INSERT INTO checklist_items VALUES (1,1,'write'),(1,2,'test'),(2,1,'keep');\");";

/**
 * posts with a denormalised comment_count, and their comments. Counts start correct.
 * ulog records every UPDATE of posts (through a trigger).
 */
export const COUNT_SQL =
  "db.exec(\"CREATE TABLE posts(id INTEGER PRIMARY KEY, title TEXT NOT NULL, comment_count INTEGER NOT NULL DEFAULT 0); CREATE TABLE comments(id INTEGER PRIMARY KEY, post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE, body TEXT NOT NULL); INSERT INTO posts VALUES (1,'Intro',2),(2,'Deep dive',1),(3,'Quiet',0); INSERT INTO comments VALUES (1,1,'a'),(2,1,'b'),(3,2,'c'); CREATE TABLE ulog(post_id INTEGER NOT NULL); CREATE TRIGGER ulog_u AFTER UPDATE ON posts BEGIN INSERT INTO ulog VALUES (new.id); END;\");";

/**
 * posts whose comment_count counts only VISIBLE comments (hidden = 0). Counts start correct:
 * post 1 has two visible comments and one hidden, post 2 has one visible. ulog records every UPDATE of posts.
 */
export const VISIBLE_SQL =
  "db.exec(\"CREATE TABLE posts(id INTEGER PRIMARY KEY, title TEXT NOT NULL, comment_count INTEGER NOT NULL DEFAULT 0); CREATE TABLE comments(id INTEGER PRIMARY KEY, post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE, body TEXT NOT NULL, hidden INTEGER NOT NULL DEFAULT 0 CHECK (hidden IN (0, 1))); INSERT INTO posts VALUES (1,'Intro',2),(2,'Deep dive',1); INSERT INTO comments VALUES (1,1,'a',0),(2,1,'b',0),(3,1,'spam',1),(4,2,'c',0); CREATE TABLE ulog(post_id INTEGER NOT NULL); CREATE TRIGGER ulog_u AFTER UPDATE ON posts BEGIN INSERT INTO ulog VALUES (new.id); END;\");";

/** orders with a denormalised total_cents, and their lines. Totals start correct. olog records every UPDATE of orders. */
export const TOTAL_SQL =
  "db.exec(\"CREATE TABLE orders(id INTEGER PRIMARY KEY, total_cents INTEGER NOT NULL); CREATE TABLE order_lines(id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE, qty INTEGER NOT NULL, unit_cents INTEGER NOT NULL); INSERT INTO orders VALUES (1,1700),(2,900),(3,0); INSERT INTO order_lines VALUES (11,1,2,500),(12,1,1,700),(21,2,3,300); CREATE TABLE olog(order_id INTEGER NOT NULL); CREATE TRIGGER olog_u AFTER UPDATE ON orders BEGIN INSERT INTO olog VALUES (new.id); END;\");";
