// Shared helpers for the Deployment & Operations course.
// Everything in this course is a plain-JS simulation: config loaders read plain objects instead of
// a real environment, Dockerfiles are parsed as text, layer caches and pipelines are in-memory data,
// and deploys, health checks, and rollouts run against fake clocks. No real Docker, network, or disk.

export const COURSE = 'deployment-ops';

/** A code test: name + body (+ optional JSON input for feedback). */
export const t = (name, code, input) => ({ name, code, ...(input === undefined ? {} : { input }) });

/** First assertion of a codeEx test: the export exists. */
export const has = (fn) => `assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');\n`;

/** Full exercise id inside this course (for reviewOf). */
export const ref = (moduleId, lessonId, slug) => `${COURSE}/${moduleId}/${lessonId}/${slug}`;

/** Starter: optional prelude + a commented signature with a hole. */
export const S = (sig, prelude = '') => `${prelude ? prelude + '\n\n' : ''}export function ${sig} {\n  // your code here\n}\n`;

/** Async starter variant. */
export const SA = (sig, prelude = '') => `${prelude ? prelude + '\n\n' : ''}export async function ${sig} {\n  // your code here\n}\n`;

/** makeClock(start): fake clock with now() / advance(ms). Paste into test code. */
export const CLOCK =
  'const makeClock = (start = 0) => { let t = start; return { now: () => t, advance: (ms) => { t += ms; } }; };';
