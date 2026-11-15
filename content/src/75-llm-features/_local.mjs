// Local authoring helpers for course 75 "Shipping LLM Features in a CRUD App".
//
// Every model call in this course goes to a deterministic FAKE client that tests inject. No network,
// no SDK. The client shape is deliberately provider-neutral:
//
//   client.complete({ model, system, messages: [{ role, content }], maxTokens, temperature, signal? })
//     -> Promise<{ text, usage: { inputTokens, outputTokens }, stopReason: 'end' | 'length' | 'tool' }>
//
// Failures are thrown as ModelError objects with an HTTP-like `status` (429, 500, 503, 400, ...) and an
// optional `retryAfterMs`. The FAKE source string below is pasted in front of test bodies, so learner code
// never imports it. It avoids backticks and dollar-brace so it can be embedded anywhere.

export const COURSE = 'llm-features';
export const ref = (moduleId, lessonId, slug) => `${COURSE}/${moduleId}/${lessonId}/${slug}`;
export const t = (name, body) => ({ name, code: body });
export const has = (name) => `assert.equal(typeof mod.${name}, 'function', 'export a function named ${name}');\n`;
export const S = (sig) => `export function ${sig} {\n  // your code here\n}\n`;
export const SA = (sig) => `export async function ${sig} {\n  // your code here\n}\n`;

/**
 * Test prelude.
 * - ModelError(status, message?, retryAfterMs?): what the fake throws.
 * - fakeModel(script): a client whose complete() plays the script one step per call (the last step
 *   repeats). A step is a string (the reply text), a full response object, an Error (thrown), or a
 *   function (request, callNumber) => any of those (or a promise of one). `client.calls` holds every
 *   request object exactly as it was passed in.
 * - HANG: a step that never settles unless the request's `signal` aborts (then it rejects).
 * - sleeper(): an injectable async sleep that records each delay in `sleep.delays` and resolves at once.
 * - reply(text, extra?): a full response object with usage numbers.
 */
export const FAKE = `
class ModelError extends Error {
  constructor(status, message, retryAfterMs) {
    super(message || ('model error ' + status));
    this.name = 'ModelError';
    this.status = status;
    if (retryAfterMs !== undefined) this.retryAfterMs = retryAfterMs;
  }
}
function reply(text, extra) {
  return Object.assign({ text: text, usage: { inputTokens: 100, outputTokens: 20 }, stopReason: 'end' }, extra || {});
}
function fakeModel(script) {
  const steps = Array.isArray(script) ? script : [script];
  const calls = [];
  return {
    calls,
    async complete(request) {
      calls.push(request);
      const n = calls.length;
      let step = steps[Math.min(n - 1, steps.length - 1)];
      if (typeof step === 'function') step = await step(request, n);
      if (step instanceof Error) throw step;
      return typeof step === 'string' ? reply(step) : step;
    },
  };
}
const HANG = (request) => new Promise((resolve, reject) => {
  const signal = request && request.signal;
  if (signal) signal.addEventListener('abort', () => reject(new Error('aborted by caller')));
});
function sleeper() {
  const sleep = async (ms) => { sleep.delays.push(ms); };
  sleep.delays = [];
  return sleep;
}
async function rejects(promise) {
  try { await promise; } catch (error) { return error; }
  assert.fail('expected the promise to reject');
}
`;

/** Real in-memory SQLite for the SQL exercises (node:sqlite; not a simulation). */
export const DB = `
process.removeAllListeners('warning');
const { DatabaseSync } = await import('node:sqlite');
const newDb = (schema) => { const d = new DatabaseSync(':memory:'); if (schema) d.exec(schema); return d; };
const plain = (rows) => rows.map((r) => ({ ...r }));
`;

/** Join lines of a text artifact (a prompt, a log, a plan) for spot/steps exercises. */
export const text = (...lines) => lines.join('\n');

/**
 * Concept tags stay on exercises that practise a concept by doing it (code, quiz, steps, spot, review,
 * diagram, estimate, output). Recall and arrangement formats keep only their module skill, which keeps
 * the course inside the 40-70% concept-tag band (the same rule as course 70).
 */
const MODULE_SKILL_ONLY = new Set(['flashcard', 'match', 'fill', 'parsons']);
export const tagByDoing = (module) => ({
  ...module,
  lessons: module.lessons.map((l) => ({
    ...l,
    exercises: l.exercises.map((exercise) => {
      if (!MODULE_SKILL_ONLY.has(exercise.type)) return exercise;
      const { skills, ...rest } = exercise;
      return rest;
    }),
  })),
});
