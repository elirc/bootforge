// Shared helpers for the System Design for CRUD Apps course.
// Data-layer exercises run REAL in-memory SQLite (node:sqlite). Everything else (caches,
// replicas, webhook receivers, job runners) is a deterministic plain-JS simulation.
export const COURSE = 'system-design-crud';

/** A code test: name + test body (+ optional JSON-serializable input for feedback). */
export const t = (name, code, input) => ({ name, code, ...(input === undefined ? {} : { input }) });

/** Rubric rows from [id, label] pairs. */
export const rubric = (items) => items.map(([id, label]) => ({ id, label }));

/** Full exercise id inside this course (for reviewOf). */
export const ref = (moduleId, lessonId, slug) => `${COURSE}/${moduleId}/${lessonId}/${slug}`;

/** A starter with a commented signature and a hole. */
export const S = (sig) => `export function ${sig} {\n  // your code here\n}\n`;

/** Test prelude: a fresh real in-memory SQLite database named `db`. */
export const DB =
  "process.removeAllListeners('warning'); const { DatabaseSync } = await import('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec('PRAGMA foreign_keys = ON');";

/** Prelude + schema: `${withSchema(SQL)}` creates db and runs the schema. */
export const withSchema = (sql) => `${DB} ${PLAIN} db.exec(${JSON.stringify(sql)});`;

/** Turn null-prototype SQLite rows (or anything) into plain JSON values for deepStrictEqual. */
export const PLAIN = 'const plain = (v) => JSON.parse(JSON.stringify(v));';

/** Proves the connection is not stuck inside a transaction. */
export const USABLE = "db.exec('BEGIN'); db.exec('ROLLBACK');";

/** makeClock(): an injectable fake clock. clock.now() / clock.advance(ms) / clock.set(ms). */
export const CLOCK =
  'const makeClock = (start = 0) => { let t = start; return { now: () => t, advance: (ms) => { t += ms; }, set: (ms) => { t = ms; } }; };';

/** seqRandom([..]) returns a deterministic "random" function cycling through the given values. */
export const SEQ = 'const seqRandom = (vals) => { let i = 0; return () => vals[i++ % vals.length]; };';
