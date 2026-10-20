// Shared helpers for the Security Architecture for Design Interviews course.
// Everything is deterministic plain JS (plus node:crypto with injected keys and IVs):
// analyzers over data-flow diagrams, policy evaluators, schedulers, and small simulations.
// No network, no npm packages, no real KMS.

export const COURSE = 'security-architecture';

/** A code test: name + body (+ optional JSON input for feedback). */
export const t = (name, code, input) => ({ name, code, ...(input === undefined ? {} : { input }) });

/** First assertion of a codeEx test: the export exists. */
export const has = (fn, kind = 'function') => `assert.equal(typeof mod.${fn}, '${kind}', 'export a ${kind} named ${fn}');\n`;

/** Full exercise id inside this course (for reviewOf). */
export const ref = (moduleId, lessonId, slug) => `${COURSE}/${moduleId}/${lessonId}/${slug}`;

/** Starter: a commented signature with a hole. */
export const S = (sig) => `export function ${sig} {\n  // your code here\n}\n`;

/**
 * Build-time reference: turn a solution's source into a callable function, so fnEx
 * expectations always come from the exact code the learner is shown as the solution.
 */
export function fromSrc(src, name) {
  // eslint-disable-next-line no-new-func
  return new Function(src.replace(/^export /gm, '') + '\nreturn ' + name + ';')();
}

/** Cases for fnEx computed from a reference (args are cloned so the reference cannot mutate them). */
export const casesFrom = (refFn, argLists) => argLists.map((args) => ({ args, expect: refFn(...structuredClone(args)) }));
