// Local helpers for course 71 (ai-assisted-dev). Nothing here is shared with other courses.
import { codeEx } from '../_lib.mjs';

export const C = 'ai-assisted-dev';
/** Full exercise id inside this course (for reviewOf). */
export const ref = (moduleId, lessonId, slug) => `${C}/${moduleId}/${lessonId}/${slug}`;
export const rubric = (items) => items.map(([id, label]) => ({ id, label }));
/** A code test: name + body. */
export const t = (name, body) => ({ name, code: body });
/** Assert that mod exports a function. */
export const has = (name) => `assert.equal(typeof mod.${name}, 'function', 'export a function named ${name}');\n`;
/** Starter: an exported function signature with a hole. */
export const S = (sig) => `export function ${sig} {\n  // your code here\n}\n`;

/**
 * "Write the test that exposes the bug": the learner exports verify(candidate).
 * candidates: [name, sourceExpression, isCorrect]. Correct candidates must make verify return
 * normally; defective ones must make it throw an AssertionError. Same harness idea as the
 * test-writing drills in Engineering Practice (course 16).
 */
export function verifyEx({ slug, title, prompt, solution, candidates, hints, explanation, difficulty = 2, skills = ['testing'], reviewOf }) {
  if (!candidates.some((c) => c[2]) || !candidates.some((c) => !c[2])) throw new Error(`verifyEx ${slug}: need correct and defective candidates`);
  return codeEx({
    slug, title, difficulty, format: 'test-writing', skills, reviewOf,
    prompt: prompt + '\n\nWrite and export `verify(candidate)`. Use `node:assert/strict` to call the supplied function. `verify` must return normally for **every** correct implementation and throw (normally an `AssertionError` from one of your assertions) for each defective one. Test behaviour only: do not inspect source text or names. The grader runs your suite against correct implementations and against the generated, subtly wrong ones.',
    starter: "import assert from 'node:assert/strict';\n\nexport function verify(candidate) {\n  // Call candidate with inputs from the spec and assert the results.\n}\n",
    solution,
    tests: candidates.map(([name, source, correct]) => ({
      name: (correct ? 'passes a correct implementation: ' : 'catches: ') + name,
      code: `assert.equal(typeof mod.verify, 'function', 'export a function named verify'); const impl = ${source}; const candidate = (...args) => impl(...args); ${correct ? 'mod.verify(candidate);' : "let caught = false; try { mod.verify(candidate); } catch { caught = true; } assert.ok(caught, 'your suite returned normally, so it did not detect this defective implementation');"}`,
    })),
    hints,
    explanation,
  });
}
