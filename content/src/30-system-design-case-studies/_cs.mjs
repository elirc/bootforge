// Shared helpers for the System Design Case Studies course.
export const COURSE = 'system-design-case-studies';

/** A code test: name + test body (+ optional JSON-serializable input for feedback). */
export const t = (name, code, input) => ({ name, code, ...(input === undefined ? {} : { input }) });

/** Rubric rows from [id, label] pairs. */
export const rubric = (items) => items.map(([id, label]) => ({ id, label }));

/** Full exercise id inside this course (for reviewOf). */
export const ref = (moduleId, lessonId, slug) => `${COURSE}/${moduleId}/${lessonId}/${slug}`;

/** Test prelude: a fresh real in-memory SQLite database named `db`. */
export const DB =
  "process.removeAllListeners('warning'); const { DatabaseSync } = await import('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec('PRAGMA foreign_keys = ON');";

/** Turn null-prototype SQLite rows (or anything) into plain JSON values for deepStrictEqual. */
export const PLAIN = 'const plain = (v) => JSON.parse(JSON.stringify(v));';
