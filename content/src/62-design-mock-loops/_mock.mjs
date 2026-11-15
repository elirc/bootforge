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

/**
 * Wave 17 (council roadmap: "reorder the mock loops so the reference answer comes after the attempt").
 * Builds a cold-attempt lesson that goes BEFORE a case's answer lesson: the interviewer prompt alone, and a
 * written mock graded on the same Mid/Senior rubric as the case's `written-<case>-mock`. The model answer,
 * the numbers worked out and the hidden requirements stay in the next lesson, so the learner commits to an
 * answer first and reads the reference second. New ids only (`<case>-cold` / `written-<case>-cold`).
 */
export function coldAttempt(answerLesson, caseTitle) {
  const mock = answerLesson.exercises.find((e) => e.type === 'written' && e.id.endsWith('-mock'));
  if (!mock) throw new Error(`coldAttempt: ${answerLesson.id} has no written-*-mock exercise`);
  const { reviewOf: _ignored, ...rest } = mock;
  const exercise = {
    ...rest,
    id: mock.id.replace(/-mock$/, '-cold'),
    title: `Cold attempt: ${caseTitle}`,
    prompt: mock.prompt + '\n\nThis is a cold attempt: you have not seen this case\'s model answer yet. Write what you would say in the room, then compare it with the rubric.',
    hints: [
      'Start with what you were not told: what must never happen twice, what must stay fast, and what changes over time.',
      'Put a number on the busiest moment before you choose components, then name the one mechanism an interviewer will probe hardest.',
    ],
    explanation: mock.explanation + ' The next lesson walks the full model answer; read it now and note what your attempt missed.',
  };
  const lessonId = answerLesson.id.replace(/-answer$/, '-cold');
  return {
    id: lessonId,
    title: `${caseTitle}: try it cold`,
    explanation: [
      '## Try it before you read the answer',
      '',
      'This case starts the way the interview does: with a prompt and a blank page. The next lesson walks a complete model answer, so attempt it first. You remember a model answer better when you have already tried the problem yourself.',
      '',
      '1. Set a timer for 15 minutes.',
      '2. Write the answer you would give: requirements (including the unstated ones), numbers, data model, the core flow, failure handling, and what you would deep-dive next.',
      '3. Submit and check yourself against the Mid and Senior bars, then open the next lesson and compare.',
      '',
      'No reading ahead: the point is to find out what you would have said.',
    ].join('\n'),
    exercises: [exercise],
  };
}
