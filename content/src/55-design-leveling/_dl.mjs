// Shared helpers for the Design Interview Leveling course.
// Everything is deterministic plain JS: toy scorers, heuristic linters, planners, and
// calibration statistics. No network, no npm packages, no clocks, no randomness.

export const COURSE = 'design-leveling';

/** A code test: name + body (+ optional JSON input for feedback). */
export const t = (name, code, input) => ({ name, code, ...(input === undefined ? {} : { input }) });

/** First assertion of a codeEx test: the export exists. */
export const has = (fn, kind = 'function') => `assert.equal(typeof mod.${fn}, '${kind}', 'export a ${kind} named ${fn}');\n`;

/** Full exercise id inside this course (for reviewOf). */
export const ref = (moduleId, lessonId, slug) => `${COURSE}/${moduleId}/${lessonId}/${slug}`;

/** Starter: a commented signature with a hole. */
export const S = (sig) => `export function ${sig} {\n  // your code here\n}\n`;

/**
 * Solution source built from the reference functions themselves, so the graded solution and
 * the build-time expectations can never drift apart. `exp` marks exported functions, `local`
 * keeps helpers private, `constant` serializes a data table.
 */
export const exp = (fn) => 'export ' + fn.toString();
export const local = (fn) => fn.toString();
export const constant = (name, value) => 'const ' + name + ' = ' + JSON.stringify(value) + ';';
export const join = (...parts) => parts.join('\n\n') + '\n';

/** fnEx cases whose expectations come from a reference function. */
export const casesFrom = (refFn, argLists) => argLists.map((args) => ({ args, expect: refFn(...JSON.parse(JSON.stringify(args))) }));
