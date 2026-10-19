// Shared helpers for the Debugging Craft course.
// Every exercise is deterministic plain JavaScript: no real network, files, or timers that
// depend on wall-clock time. Stack traces, logs, heap summaries, and profiles are given as
// plain strings and objects, so tests give the same answer every run.

export const COURSE = 'debugging-craft';

/** A code test: name + body (+ optional JSON input for feedback). */
export const t = (name, code, input) => ({ name, code, ...(input === undefined ? {} : { input }) });

/** First assertion of a codeEx test: the export exists. */
export const has = (fn) => `assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');\n`;

/** Full exercise id inside this course (for reviewOf). */
export const ref = (moduleId, lessonId, slug) => `${COURSE}/${moduleId}/${lessonId}/${slug}`;

/** Starter: optional prelude + a function signature with a hole. */
export const S = (sig, prelude = '') => `${prelude ? prelude + '\n\n' : ''}export function ${sig} {\n  // your code here\n}\n`;

/** Async starter variant. */
export const SA = (sig, prelude = '') => `${prelude ? prelude + '\n\n' : ''}export async function ${sig} {\n  // your code here\n}\n`;

/** A deferred-promise helper and a microtask flush for async tests. Paste into test code. */
export const DEFER =
  'const defer = () => { let resolve, reject; const promise = new Promise((res, rej) => { resolve = res; reject = rej; }); return { promise, resolve, reject }; };\nconst flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };';
