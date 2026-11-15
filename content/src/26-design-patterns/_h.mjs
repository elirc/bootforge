import { codeEx } from '../_lib.mjs';

// Shared helpers for the design-patterns course.

export const ref = (moduleId, lessonId, slug) => `design-patterns/${moduleId}/${lessonId}/${slug}`;

/**
 * Code exercise around one exported function `fn`.
 * - `sig` builds the starter: export function <sig> { // your code here }
 * - every test first asserts the export exists (CONTENT_GUIDE rule 7)
 * - tests: [name, code][]
 */
export function cx({ fn, sig, starter, tests, nudge, hint, hint2, hints, why, explanation, ...rest }) {
  const head = `assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');\n`;
  return codeEx({
    ...rest,
    starter: starter ?? `export function ${sig} {\n  // your code here\n}\n`,
    tests: tests.map(([name, c]) => ({ name, code: head + c })),
    hints: hints ?? [nudge, hint, hint2].filter(Boolean),
    explanation: explanation ?? why,
  });
}

/** SQLite setup prefix for test code (real in-memory node:sqlite). */
export const SQL = (ddl) =>
  "const { DatabaseSync } = await import('node:sqlite');\n" +
  "const db = new DatabaseSync(':memory:');\n" +
  `db.exec(${JSON.stringify(ddl)});\n`;

/**
 * Test-writing exercise: learner exports verify(candidate); the grader runs it
 * against correct candidates (must return normally) and faulty ones (must throw
 * an AssertionError from the learner's own assertions).
 * candidates: [name, sourceString, isCorrect][]
 */
export function suiteEx({ slug, title, contract, solution, candidates, difficulty = 2, skills = ['testing'], reviewOf, hints = [], explanation }) {
  return codeEx({
    slug,
    title,
    difficulty,
    format: 'test-writing',
    skills,
    reviewOf,
    prompt:
      contract +
      '\n\nExport `verify(candidate)`. Use node:assert/strict inside it to exercise the candidate. verify must return normally for EVERY correct implementation and throw an AssertionError (raised by your own assertions) for EVERY defective one. Assert only on observable behavior. Each test names the kind of candidate it supplies.',
    starter:
      "import assert from 'node:assert/strict';\n\nexport function verify(candidate) {\n  // arrange inputs, act by calling candidate, assert the contract\n}\n",
    solution,
    tests: candidates.map(([name, source, correct]) => ({
      name,
      input: { candidate: source, expected: correct ? 'verify returns normally' : 'verify throws AssertionError' },
      code: `assert.equal(typeof mod.verify, 'function', 'export a function named verify'); const candidate = ${source}; ${
        correct
          ? 'mod.verify(candidate);'
          : "assert.throws(() => mod.verify(candidate), { name: 'AssertionError' }, 'your suite must reject this defective implementation');"
      }`,
    })),
    hints,
    explanation,
  });
}
