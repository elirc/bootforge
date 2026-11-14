// Shared helpers for the modules of Production and evolution (58) that came from Architecture Review & Legacy Evolution (60, archived).
// Everything is deterministic plain JS: graph analyzers over topologies and traces, routers,
// diffing and cutover gates, store-move simulators over plain objects, and planners.
// No network, no npm packages, no real clusters.

export const COURSE = 'production-architecture';

/** A code test: name + body (+ optional JSON input for feedback). */
export const t = (name, code, input) => ({ name, code, ...(input === undefined ? {} : { input }) });

/** First assertion of a codeEx test: the export exists. */
export const has = (fn, kind = 'function') => `assert.equal(typeof mod.${fn}, '${kind}', 'export a ${kind} named ${fn}');\n`;

/** Full exercise id inside this course (for reviewOf). */
export const ref = (moduleId, lessonId, slug) => `${COURSE}/${moduleId}/${lessonId}/${slug}`;

/** Starter: a commented signature with a hole. */
export const S = (sig) => `export function ${sig} {\n  // your code here\n}\n`;

/**
 * Build-time reference: evaluate a solution's source (with its `export` keywords stripped)
 * and return the named function, so fnEx expectations come from the exact solution text.
 */
export function load(src, name) {
  const body = src.replace(/^export /gm, '');
  return new Function(body + '\nreturn ' + name + ';')();
}

/** fnEx cases whose expectations are computed by the reference solution on a copy of the args. */
export function casesFrom(src, name, argLists) {
  const f = load(src, name);
  return argLists.map((args) => ({ args, expect: f(...structuredClone(args)) }));
}
