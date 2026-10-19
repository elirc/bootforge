// Shared helpers for the Third-Party API Integration course.
// Nothing here touches the network. Providers, transports, clocks, and timers are
// deterministic plain-JS fakes. Build-time reference helpers use node:crypto so expected
// values match exactly what the learner's code computes.
import { createHmac } from 'node:crypto';

export const COURSE = 'api-integrations';

/** A code test: name + body (+ optional JSON input for feedback). */
export const t = (name, code, input) => ({ name, code, ...(input === undefined ? {} : { input }) });

/** First assertion of a codeEx test: the export exists. */
export const has = (fn, kind = 'function') => `assert.equal(typeof mod.${fn}, '${kind}', 'export a ${kind} named ${fn}');\n`;

/** Full exercise id inside this course (for reviewOf). */
export const ref = (moduleId, lessonId, slug) => `${COURSE}/${moduleId}/${lessonId}/${slug}`;

/** Starter: optional import line + a commented signature with a hole. */
export const S = (sig, imports = '') => `${imports ? imports + '\n\n' : ''}export function ${sig} {\n  // your code here\n}\n`;
export const SA = (sig, imports = '') => `${imports ? imports + '\n\n' : ''}export async function ${sig} {\n  // your code here\n}\n`;

// ---- test-side helper source (paste at the top of a test body) ----

/**
 * fakeTransport(script): an async transport that records every request in `.calls` and
 * answers from the script in order. A script entry is a response object, an Error (thrown),
 * or a function (req, opts) => response. When the script runs out it answers 599.
 * res(status, data, headers): a JSON response with lowercase headers and a string body.
 */
export const FAKE = `
const fakeTransport = (script = []) => {
  const calls = []; const queue = [...script];
  const fn = async (req, opts) => {
    calls.push(req);
    const next = queue.length ? queue.shift() : { status: 599, headers: {}, body: 'no scripted response' };
    if (next instanceof Error) throw next;
    return typeof next === 'function' ? next(req, opts) : next;
  };
  fn.calls = calls;
  return fn;
};
const res = (status, data, headers = {}) => ({ status, headers: { 'content-type': 'application/json', ...headers }, body: data === undefined ? '' : JSON.stringify(data) });
`;

/** makeClock(start): fake clock. now(), advance(ms), and sleep(ms) which records and advances. */
export const CLOCK = `
const makeClock = (start = 0) => {
  let now = start; const sleeps = [];
  return { now: () => now, advance: (ms) => { now += ms; }, set: (ms) => { now = ms; }, sleeps, sleep: async (ms) => { sleeps.push(ms); now += ms; } };
};
`;

/** makeTimers(): fake setTimeout/clearTimeout driven by advance(ms). */
export const TIMERS = `
const makeTimers = () => {
  let now = 0; let id = 0; const pending = new Map();
  return {
    setTimeout: (fn, ms) => { id += 1; pending.set(id, { fn, at: now + ms }); return id; },
    clearTimeout: (i) => { pending.delete(i); },
    advance(ms) { now += ms; for (const [i, tm] of [...pending]) if (tm.at <= now) { pending.delete(i); tm.fn(); } },
    pendingCount: () => pending.size,
  };
};
const tick = () => new Promise((r) => setImmediate(r));
`;

// ---- build-time references ----
export const hmacHex = (secret, s) => createHmac('sha256', secret).update(s).digest('hex');
