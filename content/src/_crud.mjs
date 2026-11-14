// Shared authoring helpers for the "CRUD feature craft" track (courses 63-65).
// Handlers run against a fake req/res recorder (a plain-JS simulation of Express, no server).
// SQL exercises run REAL in-memory SQLite through node:sqlite.
import { codeEx } from './_lib.mjs';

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
 * Like fnEx, but every case deep-freezes its arguments first, so a solution that mutates its
 * inputs fails (ESM code is strict mode: writing to a frozen object throws a TypeError).
 */
export function pureFnEx({ fn, cases, ...rest }) {
  if (!Array.isArray(cases) || !cases.length) throw new Error(`no cases in ${rest.slug}`);
  const tests = cases.map((c) => ({
    name: `${fn}(${c.args.map((a) => JSON.stringify(a)).join(', ')}) → ${JSON.stringify(c.expect)} (inputs frozen)`,
    input: c.args,
    code: `
      assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');
      const freeze = (v) => { if (v && typeof v === 'object' && !Object.isFrozen(v)) { Object.freeze(v); Object.values(v).forEach(freeze); } return v; };
      const args = freeze(${JSON.stringify(c.args)});
      let got;
      try { got = ${c.await ? 'await ' : ''}mod.${fn}(...args); }
      catch (error) {
        if (error instanceof TypeError && /read.only|frozen|not extensible|Cannot (assign|delete|add|define)/i.test(error.message)) assert.fail('${fn} must not modify its inputs (' + error.message + ')');
        throw error;
      }
      assert.deepStrictEqual(got, ${JSON.stringify(c.expect)});
    `,
  }));
  return codeEx({ ...rest, tests });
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

/**
 * Markdown link to the track's House API Conventions lesson (crud-updates). Lessons that follow the house rule cite
 * it; a lesson or ticket that follows another rule says so in a line starting with "**House note:**".
 */
export const HOUSE_LINK = '[House API Conventions](/lesson/crud-updates/patch-semantics/house-conventions)';

/** Simulation note for handler prompts. */
export const RES_NOTE =
  '*(Simulation: `req` is a plain object `{ method, params, query, body, user }`. `res` is a recorder from the tests: `statusCode` starts at 200; `status(code)`, `json(body)`, `set(name, value)` and `end()` record and return `res`.)*';
