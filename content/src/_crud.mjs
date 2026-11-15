// Shared authoring helpers for the "CRUD feature craft" track (courses 63-65).
// Handlers run against a fake req/res recorder (a plain-JS simulation of Express, no server).
// SQL exercises run REAL in-memory SQLite through node:sqlite.
import { codeEx, fnEx } from './_lib.mjs';

export function crudHelpers(course) {
  /** A code test: name + body (+ optional JSON-serializable input for feedback). */
  const t = (name, body, input) => ({ name, code: body, ...(input === undefined ? {} : { input }) });
  /** Full exercise id inside this course (for reviewOf). */
  const ref = (moduleId, lessonId, slug) => `${course}/${moduleId}/${lessonId}/${slug}`;
  /** Starter: an exported function signature with a hole. */
  const S = (sig) => `export function ${sig} {\n  // your code here\n}\n`;
  /** Assert that mod exports a function. */
  const has = (name) => `assert.equal(typeof mod.${name}, 'function', 'export a function named ${name}');`;
  return { t, ref, S, has };
}

/**
 * Kept for existing specs: fnEx now deep-freezes every case's arguments by default, so a solution
 * that mutates its inputs fails (ESM code is strict mode: writing to a frozen object throws).
 */
export function pureFnEx(opts) {
  return fnEx(opts);
}

/** Plain JSON copy (SQLite rows are null-prototype objects) for deepStrictEqual. */
export const PLAIN = 'const plain = (v) => JSON.parse(JSON.stringify(v));';

/** Test prelude: a fresh real in-memory SQLite database named `db` with foreign keys on. */
export const DB =
  "process.removeAllListeners('warning'); const { DatabaseSync } = await import('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec('PRAGMA foreign_keys = ON'); " + PLAIN;

/** Proves the connection is not stuck inside a transaction. */
export const USABLE = "db.exec('BEGIN'); db.exec('ROLLBACK');";

/** Test prelude: a res recorder `mkRes()` (statusCode starts at 200; status/json/set/end record and chain). */
export const RES =
  "const mkRes = () => { const r = { statusCode: 200, body: undefined, headers: {}, ended: false }; r.status = (c) => { r.statusCode = c; return r; }; r.json = (b) => { r.body = b; r.ended = true; return r; }; r.set = (k, v) => { r.headers[String(k).toLowerCase()] = v; return r; }; r.end = () => { r.ended = true; return r; }; return r; };";

/** Simulation note for handler prompts. */
export const RES_NOTE =
  '*(Simulation: `req` is a plain object `{ method, params, query, body, user }`. `res` is a recorder from the tests: `statusCode` starts at 200; `status(code)`, `json(body)`, `set(name, value)` and `end()` record and return `res`.)*';
