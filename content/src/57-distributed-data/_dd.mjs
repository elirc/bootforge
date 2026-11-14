// Shared helpers for the Distributed Data & Workflows course.
// Clusters, replicas, brokers, partitions and workflow engines are deterministic plain-JS
// simulations over injected state and injected time. SQLite drills run REAL in-memory
// node:sqlite (the _crud.mjs prelude pattern). No network, no fs, no Date.now/Math.random.

export const COURSE = 'distributed-data';

/** A code test: name + body (+ optional JSON input for feedback). */
export const t = (name, code, input) => ({ name, code, ...(input === undefined ? {} : { input }) });

/** First assertion of a codeEx test: the export exists. */
export const has = (fn, kind = 'function') => `assert.equal(typeof mod.${fn}, '${kind}', 'export a ${kind} named ${fn}');\n`;

/** Full exercise id inside this course (for reviewOf). */
export const ref = (moduleId, lessonId, slug) => `${COURSE}/${moduleId}/${lessonId}/${slug}`;

/** Starter: a commented signature with a hole. */
export const S = (sig) => `export function ${sig} {\n  // your code here\n}\n`;

/** Async starter. */
export const SA = (sig) => `export async function ${sig} {\n  // your code here\n}\n`;

/** Rubric rows from [id, label] pairs. */
export const rubric = (items) => items.map(([id, label]) => ({ id, label }));

/**
 * Reference solution text built from real functions defined in the module file, so the
 * build-time reference (used for fnEx expects) and the shipped solution can never drift.
 * `main` is exported; `helpers` are emitted first as plain (non-exported) functions.
 */
export const sol = (main, ...helpers) => [...helpers.map(String), 'export ' + String(main)].join('\n\n') + '\n';

/** Same as sol, with an import line (e.g. node:crypto) on top. */
export const solWith = (importLine, main, ...helpers) => importLine + '\n\n' + sol(main, ...helpers);

/** Turn null-prototype SQLite rows (or anything) into plain JSON values for deepStrictEqual. */
export const PLAIN = 'const plain = (v) => JSON.parse(JSON.stringify(v));';

/** Test prelude: a fresh REAL in-memory SQLite database named `db`. */
export const DB =
  "process.removeAllListeners('warning'); const { DatabaseSync } = await import('node:sqlite'); const db = new DatabaseSync(':memory:'); " + PLAIN + ' ';

/** Prelude + schema. */
export const withSchema = (sql) => DB + 'db.exec(' + JSON.stringify(sql) + '); ';

/** Proves the connection is not stuck inside a transaction. */
export const USABLE = "db.exec('BEGIN'); db.exec('ROLLBACK');";

/**
 * Wave 15 (c17a): append a test that deep-freezes one call's inputs, for exercises whose prompt promises not to
 * mutate them. Writing into a frozen object throws in an ES module, so a mutating solution fails the test.
 */
export function withFrozenInputs(ex, fn, args, { await: awaited = false } = {}) {
  const test = t(`${fn} leaves its inputs untouched`, has(fn) + `
    const deepFreeze = (o) => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o)) deepFreeze(v); } return o; };
    const args = deepFreeze(${JSON.stringify(args)});
    const before = JSON.stringify(args);
    ${awaited ? 'await ' : ''}mod.${fn}(...args);
    assert.equal(JSON.stringify(args), before, 'the inputs are unchanged');`);
  return { ...ex, tests: [...ex.tests, test] };
}
