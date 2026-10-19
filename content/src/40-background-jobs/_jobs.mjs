// Shared helpers for the Background Jobs & Queues course.
// Every queue, worker, and scheduler in this course is plain deterministic JavaScript.
// Time comes from an injected fake clock (or explicit `now` arguments), never real timers,
// so tests run instantly and give the same answer every time. Outbox exercises use real
// SQLite through node:sqlite in an in-memory database.

export const COURSE = 'background-jobs';

/** A code test: name + body (+ optional JSON input for feedback). */
export const t = (name, code, input) => ({ name, code, ...(input === undefined ? {} : { input }) });

/** First assertion of a codeEx test: the export exists. */
export const has = (fn) => `assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');\n`;

/** Full exercise id inside this course (for reviewOf). */
export const ref = (moduleId, lessonId, slug) => `${COURSE}/${moduleId}/${lessonId}/${slug}`;

/** Starter: optional import/helper prelude + a commented signature with a hole. */
export const S = (sig, prelude = '') => `${prelude ? prelude + '\n\n' : ''}export function ${sig} {\n  // your code here\n}\n`;

/** Async starter variant. */
export const SA = (sig, prelude = '') => `${prelude ? prelude + '\n\n' : ''}export async function ${sig} {\n  // your code here\n}\n`;

/** makeClock(start): fake clock with now() / advance(ms) / set(ms). Paste into test code. */
export const CLOCK =
  'const makeClock = (start = 0) => { let t = start; return { now: () => t, advance: (ms) => { t += ms; }, set: (ms) => { t = ms; } }; };';

/** A deferred promise helper for tests that control when async work finishes. */
export const DEFER =
  'const defer = () => { let resolve, reject; const promise = new Promise((res, rej) => { resolve = res; reject = rej; }); return { promise, resolve, reject }; };\nconst flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };';
