// Shared helpers for Full Mock Loops: SaaS Platform Cases (course 62).
// Code drills are deterministic plain-JS simulations of each case's core mechanism. The two
// storage challenges (resumable import, audit store) run REAL in-memory SQLite via node:sqlite.
// Nothing talks to a real payment provider, broker, CDN, or cluster.
import { isDeepStrictEqual } from 'node:util';

export const COURSE = 'design-mock-loops';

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

/** The note every split-rubric written explanation ends with. */
export const BAR = ' Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items.';

/**
 * Build-time reference: evaluate a solution source (import lines dropped, `export` stripped)
 * and return the named function(s). `deps` supplies anything the import lines provided.
 * This keeps fnEx expectations computed from exactly the code the validator runs.
 */
export function load(src, names, deps = {}) {
  const body = src.replace(/^import .*$/gm, '').replace(/^export /gm, '');
  const list = Array.isArray(names) ? names : [names];
  const keys = Object.keys(deps);
  const out = new Function(...keys, body + '\nreturn { ' + list.join(', ') + ' };')(...keys.map((k) => deps[k]));
  return Array.isArray(names) ? out : out[names];
}

/** fnEx cases from argument lists, expectations computed by `fn` on cloned args (must be JSON-safe). */
export function cases(fn, argLists) {
  return argLists.map((args) => {
    const got = fn(...structuredClone(args));
    const expect = JSON.parse(JSON.stringify(got));
    if (!isDeepStrictEqual(got, expect)) throw new Error('non-JSON-safe expectation for ' + JSON.stringify(args).slice(0, 80));
    return { args, expect };
  });
}

/** Test prelude: a fresh real in-memory SQLite database named `db` (the course 31 pattern). */
export const DB =
  "process.removeAllListeners('warning'); const { DatabaseSync } = await import('node:sqlite'); const db = new DatabaseSync(':memory:');";

/** Turn null-prototype SQLite rows into plain JSON values for deepStrictEqual. */
export const PLAIN = 'const plain = (v) => JSON.parse(JSON.stringify(v));';

/** fnv1a 32-bit hash, copied per course (deterministic placement / jitter). */
export const FNV = `function fnv1a(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}`;

/** mulberry32 seeded PRNG, copied per course. */
export const MULBERRY = `function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}`;

// ---------- Case library (wave 15, c16a) ----------

/** Cases with a timed /mock file (content/mocks/cases/<id>.json). */
export const MOCK_CASES = new Set(['billing', 'metering', 'flag-service', 'bulk-io', 'audit-platform', 'approvals',
  // The nine Case Library cases that /mock also plays (c16b built them into content/mocks/cases).
  'orders', 'bookings', 'ledger', 'tracker', 'webhooks', 'shortener', 'flash-sale', 'notifications', 'presence']);

/**
 * The template block every case lesson prints after its prompt (C R4). The answer itself (hidden requirements,
 * outline, mid/senior deltas, mistakes) lives only in post-attempt reveals: item explanations and model answers (C-05).
 */
export function workTheCase(caseId) {
  const timed = MOCK_CASES.has(caseId)
    ? 'Run it timed: the [mock interview](/mock) plays this case with a 45-minute clock, scripted answers to the questions you ask, and follow-ups injected while you answer.'
    : 'Run the loop timed on any [mock interview](/mock) case once you have worked this one here.';
  return `### Work the case

Every case in this library uses the same 45-minute template. Do each step before you open its reveal: the hidden requirements, the model answer and the mid/senior deltas appear only after your attempt.

1. **Clarify (5 min).** Ask your questions in the *clarifying questions* item; the interviewer answers only what you ask.
2. **Estimate (5 min).** Turn the numbers into the one figure that decides the design.
3. **Draw (10 min).** Boxes and arrows in the *draw the design* item; each requirement is checked by name.
4. **API and data model (5 min).** The tables, keys and endpoints, then the drills that build them.
5. **Deep dive (10 min).** The mechanism interviewers probe hardest, coded as a drill.
6. **Follow-ups (5 min).** Three follow-ups in the [course 61](/course/design-follow-ups) structures: scale, failure, correctness, change, operability, the whale tenant.
7. **Reveal and grade.** Write the whole answer in the mock item, then compare it with the model answer and grade it against the Mid and Senior bars.

${timed}`;
}

/** Reorder a lesson's exercises: the slugs in `order` first, in that order, then the rest as authored. */
export function arrange(l, order) {
  const bySlug = new Map(l.exercises.map((ex) => [ex.id, ex]));
  for (const slug of order) if (!bySlug.has(slug)) throw new Error(`arrange(${l.id}): no exercise ${slug}`);
  const first = order.map((slug) => bySlug.get(slug));
  return { ...l, exercises: [...first, ...l.exercises.filter((ex) => !order.includes(ex.id))] };
}

/**
 * Reuse a tested drill from an archived case course (30, 32) or from 54's fresh prompts, by slug, with overrides.
 * The id is re-derived from its new place at generate time; `reviewOf` (an id in the old course) is dropped.
 */
export function take(mod, slug, { schema = false, note, ...overrides } = {}) {
  const ex = mod.lessons.flatMap((l) => l.exercises).find((e) => e.id === slug);
  if (!ex) throw new Error(`take: ${mod.id} has no exercise ${slug}`);
  const { reviewOf, ...rest } = ex;
  // `schema: true`: the old prompt pointed at a schema shown in its own lesson; print the tests' CREATE statements.
  if (schema) {
    const sql = /CREATE TABLE[^"]*/.exec(ex.tests?.[0]?.code ?? '')?.[0];
    if (!sql) throw new Error(`take: ${slug} has no CREATE TABLE in its first test`);
    const lines = sql.split(/;\s*/).filter((s) => /^CREATE/.test(s)).map((s) => s.trim() + ';');
    rest.prompt = `${ex.prompt.replace(/ and seed (?:data described (?:above|in lesson 1)|rooms from lesson 1)/, '')}\n\nThe schema the tests create:\n\n\`\`\`sql\n${lines.join('\n')}\n\`\`\``;
  }
  if (note) rest.prompt = `${rest.prompt}\n\n${note}`;
  return { ...rest, ...overrides };
}

/**
 * Clarifying questions as a worked example: each checkpoint asks which question to ask next, and the next step shows
 * the question asked and the interviewer's scripted answer, so a hidden requirement appears only after the choice.
 *   asks: [{ question?, options, answer, ask, reply }]; `ask` is the right question, `reply` the interviewer's answer.
 */
export function clarifySteps(intro, asks, wrap) {
  const steps = [];
  asks.forEach((a, i) => {
    const text = i === 0 ? intro : `**You ask:** "${asks[i - 1].ask}"\n\n**Interviewer:** "${asks[i - 1].reply}"`;
    steps.push({ text, question: a.question ?? 'Which question do you ask next?', options: a.options, answer: a.answer });
  });
  const last = asks[asks.length - 1];
  steps.push({ text: `**You ask:** "${last.ask}"\n\n**Interviewer:** "${last.reply}"\n\n${wrap}` });
  return steps;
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
