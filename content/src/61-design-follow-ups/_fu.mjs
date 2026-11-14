// Shared helpers for The Follow-Up Gauntlet course.
// Every drill is deterministic plain JS: planners, analyzers, rule tables, and small tick
// simulations of the mechanism behind each follow-up answer. Tenant moves, invariant checks
// and repairs run on REAL in-memory SQLite (node:sqlite). Clusters, caches, queues and
// fleets are simulations. No network, no npm packages, no Date.now or Math.random.

export const COURSE = 'design-follow-ups';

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

/**
 * Solution source built from real functions, so fnEx expectations (computed by calling the same
 * functions at build time) can never drift from the reference solution text.
 * exported: functions to `export`; helpers: plain functions included above them.
 */
export const sol = (exported, helpers = []) =>
  [...helpers.map((f) => f.toString()), ...exported.map((f) => 'export ' + f.toString())].join('\n\n') + '\n';

/** Starter that ships given helpers verbatim plus a stub. */
export const SH = (helpers, sig) => helpers.map((f) => f.toString()).join('\n\n') + '\n\n' + S(sig);

/** Test prelude: two fresh real in-memory SQLite databases or one. */
export const DB =
  "process.removeAllListeners('warning'); const { DatabaseSync } = await import('node:sqlite'); const db = new DatabaseSync(':memory:');";
export const PLAIN = 'const plain = (v) => JSON.parse(JSON.stringify(v));';
export const withSchema = (sql) => `${DB} ${PLAIN} db.exec(${JSON.stringify(sql)});`;
export const USABLE = "db.exec('BEGIN'); db.exec('ROLLBACK');";

/** Seeded PRNG (given to learners verbatim). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 32-bit FNV-1a string hash (given to learners verbatim). */
export function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/**
 * Add frozen-input tests to a built code exercise whose prompt promises not to mutate its inputs: each argument
 * list is deep-frozen, so a write into an input throws in the learner's strict-mode module.
 */
export function withFrozen(ex, fnName, refFn, argLists) {
  const tests = argLists.map((args, i) => ({
    name: `${fnName} leaves its inputs unchanged (frozen inputs${argLists.length > 1 ? ', case ' + (i + 1) : ''})`,
    code: `
      const deepFreeze = (o) => { if (o && typeof o === 'object') { Object.freeze(o); for (const v of Object.values(o)) deepFreeze(v); } return o; };
      const args = deepFreeze(${JSON.stringify(args)});
      const got = mod.${fnName}(...args);
      assert.deepStrictEqual(got, ${JSON.stringify(refFn(...structuredClone(args)))});
    `,
  }));
  return { ...ex, tests: [...ex.tests, ...tests] };
}

export const round1 = (x) => Math.round(x * 10) / 10;
export const round2 = (x) => Math.round(x * 100) / 100;
