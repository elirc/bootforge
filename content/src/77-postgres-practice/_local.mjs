// Local authoring helpers for course 77 "Postgres in Practice".
//
// The SQL exercises run against REAL Postgres: PGlite (@electric-sql/pglite), Postgres compiled to
// WebAssembly, running in-process. The grader starts one PGlite instance per submission and exposes it to
// the tests as the global `db`; the test passes it to the learner's function. Learner code never imports
// anything: it receives a client whose `query(text, params)` resolves to `{ rows, affectedRows }`, the
// same call shape as node-postgres's `pool.query`. `db.exec(text)` runs several statements, and
// `db.transaction(async (tx) => ...)` runs a callback in a transaction (rolled back if it throws).
//
// Every test starts from an empty `public` schema: PG(setup) resets it and runs the setup SQL. The comment
// in the prelude is what tells the grader to start PGlite for this exercise.

export const COURSE = 'postgres-practice';
export const ref = (moduleId, lessonId, slug) => `${COURSE}/${moduleId}/${lessonId}/${slug}`;
export const t = (name, body) => ({ name, code: body });
export const has = (name) => `assert.equal(typeof mod.${name}, 'function', 'export a function named ${name}');\n`;
export const SA = (sig) => `export async function ${sig} {\n  // your code here\n}\n`;
export const S = (sig) => `export function ${sig} {\n  // your code here\n}\n`;
export const L = (...lines) => lines.join('\n');

/** Test prelude: start PGlite (the marker comment), reset the schema, run `setup`. Defines `rows(sql, params)`. */
export const PG = (setup = '') => [
  "/* import '@electric-sql/pglite' */",
  `await db.exec(${JSON.stringify(`DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public; ${setup}`)});`,
  'const rows = async (text, params) => (await db.query(text, params)).rows;',
  '',
].join('\n');

/** A PGlite test: prelude plus body. */
export const pgt = (name, setup, body) => t(name, PG(setup) + body);

/**
 * Concept tags stay on exercises that practise a concept by doing it. Recall and arrangement formats keep only
 * their module skill, which keeps the course inside the 40-70% concept-tag band.
 */
const MODULE_SKILL_ONLY = new Set(['flashcard', 'match', 'parsons']);
export const tagByDoing = (module) => ({
  ...module,
  lessons: module.lessons.map((l) => ({
    ...l,
    exercises: l.exercises.map((exercise) => {
      if (!MODULE_SKILL_ONLY.has(exercise.type)) return exercise;
      const { skills, ...rest } = exercise;
      return rest;
    }),
  })),
});
