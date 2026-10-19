// Shared helpers for the CRUD System Design Case Studies course.
// Data-layer exercises run real in-memory SQLite (node:sqlite); everything else is a
// deterministic plain-JS simulation with injected clocks and id/token sources.
export const COURSE = 'system-design-crud-cases';

/** A code test: name + test body. */
export const t = (name, code) => ({ name, code });

/** Rubric rows from [id, label] pairs. */
export const rubric = (items) => items.map(([id, label]) => ({ id, label }));

/** Full exercise id inside this course (for reviewOf). */
export const ref = (moduleId, lessonId, slug) => `${COURSE}/${moduleId}/${lessonId}/${slug}`;

/** Test prelude: a fresh real in-memory SQLite database named `db`, plus `plain()` and `count()`. */
export const DB =
  "process.removeAllListeners('warning'); const { DatabaseSync } = await import('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec('PRAGMA foreign_keys = ON'); const plain = (v) => JSON.parse(JSON.stringify(v)); const count = (table, where = '1=1') => db.prepare('SELECT COUNT(*) AS n FROM ' + table + ' WHERE ' + where).get().n;";

/** Proves the connection is not stuck inside an open transaction. */
export const USABLE = "db.exec('BEGIN'); db.exec('ROLLBACK');";

/** Test prelude fragment: run a schema SQL string. */
export const schema = (sql) => `db.exec(${JSON.stringify(sql)});`;

/** A starter with a hole. */
export const S = (sig) => `export function ${sig} {\n  // your code here\n}\n`;
