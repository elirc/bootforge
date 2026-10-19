import { codeEx } from '../_lib.mjs';

/**
 * Test-writing exercise: the learner exports verify(candidate) and the grader
 * runs that suite against several correct implementations (verify must return
 * normally) and several defective ones (verify must throw an AssertionError
 * raised by the learner's own assertions). A suite that merely exists, or that
 * always throws, can never pass: correct candidates force acceptance and
 * defective candidates force rejection.
 *
 * candidates: [name, sourceString, isCorrect][]
 */
export function suiteEx({
  slug,
  title,
  contract,
  solution,
  candidates,
  difficulty = 2,
  skills = ['testing', 'test-design'],
  reviewOf,
  hints = [],
  explanation,
}) {
  return codeEx({
    slug,
    title,
    difficulty,
    format: 'test-writing',
    skills,
    reviewOf,
    prompt:
      contract +
      '\n\nExport verify(candidate). Use node:assert/strict inside it to exercise the candidate function. verify must return normally for EVERY correct implementation and throw an AssertionError (a failure raised by your own assertions) for EVERY defective one. Assert only on observable behavior — never on the function source, name, or length. Each test below names the kind of candidate it supplies.',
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
