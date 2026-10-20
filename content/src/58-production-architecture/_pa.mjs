// Shared helpers for the Production Architecture course (58).
// Everything is deterministic plain JS: calculators, planners, validators, and small simulations
// over injected clocks and tick indexes. Restores and archival run on REAL in-memory SQLite
// (node:sqlite); crypto-shredding uses node:crypto AES-256-GCM with injected keys and IVs.
// Fleets, regions, autoscalers and control planes are simulations.

export const COURSE = 'production-architecture';

/** A code test: name + body (+ optional JSON input for feedback). */
export const t = (name, code, input) => ({ name, code, ...(input === undefined ? {} : { input }) });

/** First assertion of a codeEx test: the export exists. */
export const has = (fn, kind = 'function') => `assert.equal(typeof mod.${fn}, '${kind}', 'export a ${kind} named ${fn}');\n`;

/** Full exercise id inside this course (for reviewOf). */
export const ref = (moduleId, lessonId, slug) => `${COURSE}/${moduleId}/${lessonId}/${slug}`;

/** Starter: a commented signature with a hole. */
export const S = (sig) => `export function ${sig} {\n  // your code here\n}\n`;

/** Rubric rows from [id, label] pairs. */
export const rubric = (items) => items.map(([id, label]) => ({ id, label }));

/** Test prelude: a fresh real in-memory SQLite database named `db` (the _crud.mjs pattern). */
export const DB =
  "process.removeAllListeners('warning'); const { DatabaseSync } = await import('node:sqlite'); const db = new DatabaseSync(':memory:');";

/** Turn null-prototype SQLite rows (or anything) into plain JSON values for deepStrictEqual. */
export const PLAIN = 'const plain = (v) => JSON.parse(JSON.stringify(v));';

/** Prelude + schema. */
export const withSchema = (sql) => `${DB} ${PLAIN} db.exec(${JSON.stringify(sql)});`;

/** Proves the connection is not stuck inside a transaction. */
export const USABLE = "db.exec('BEGIN'); db.exec('ROLLBACK');";

/** FNV-1a 32-bit, copied per course (deterministic hashing for shuffle sharding). */
export function fnv1a(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** The same function as source text, for prompts and solutions. */
export const FNV_SRC = [
  'function fnv1a(str) {',
  '  let h = 2166136261;',
  '  for (let i = 0; i < str.length; i++) {',
  '    h ^= str.charCodeAt(i);',
  '    h = Math.imul(h, 16777619) >>> 0;',
  '  }',
  '  return h >>> 0;',
  '}',
].join('\n');

export const DAY = 86400000;
