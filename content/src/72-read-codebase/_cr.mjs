// Shared helpers for the Reading a Codebase course (wave 15, c18; copied from course 53, which is archived).
// Snippets shown to learners are real JavaScript. Where a prompt shows "legacy" code,
// the same source is evaluated at build time (see `load`) so test expectations always
// match exactly what the shown code does.

export const COURSE = 'read-codebase';

/** A code test: name + body (+ optional JSON input for feedback). */
export const t = (name, code, input) => ({ name, code, ...(input === undefined ? {} : { input }) });

/** First assertion of a codeEx test: the export exists. */
export const has = (fn, kind = 'function') => `assert.equal(typeof mod.${fn}, '${kind}', 'export a ${kind} named ${fn}');\n`;

/** Full exercise id inside this course (for reviewOf). */
export const ref = (moduleId, lessonId, slug) => `${COURSE}/${moduleId}/${lessonId}/${slug}`;

/** Starter: a commented signature with a hole. */
export const S = (sig) => `export function ${sig} {\n  // your code here\n}\n`;

/** A markdown code fence that needs no backtick escaping. */
export const fence = (src, lang = 'js') => `~~~${lang}\n${src}\n~~~`;

/**
 * Evaluate plain (non-module) source at build time and return the named binding.
 * Used to compute expected values from the exact legacy code a prompt shows.
 */
export function load(src, name) {
  return new Function(`${src}\nreturn ${name};`)();
}

/** Build fnEx cases by running a reference over argument lists (deep-copied, so mutation cannot leak). */
export const casesFrom = (fn, argLists) =>
  argLists.map((args) => ({ args, expect: fn(...structuredClone(args)) }));
