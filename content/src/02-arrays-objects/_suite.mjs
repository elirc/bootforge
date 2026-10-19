import { codeEx } from '../_lib.mjs';

/**
 * Write-the-test drill: the learner exports verify(candidate). The grader runs
 * verify against several CORRECT implementations (it must return normally) and
 * several DEFECTIVE ones (it must throw an AssertionError from the learner's own
 * assertions). Neither an empty suite nor an always-throwing suite can pass.
 *
 * candidates: [testName, sourceString, isCorrect][]
 */
export function suiteEx({ slug, title, contract, solution, candidates, difficulty = 2, skills, reviewOf, hints = [], explanation }) {
  const good = candidates.filter((c) => c[2]).length;
  const bad = candidates.length - good;
  if (good < 2 || bad < 2) throw new Error(`${slug}: need at least 2 correct and 2 defective candidates`);
  return codeEx({
    slug,
    title,
    difficulty,
    format: 'test-writing',
    skills,
    reviewOf,
    prompt:
      contract +
      '\n\nExport `verify(candidate)`. Inside it, call `candidate` and check the results with `node:assert/strict`. The grader passes in several correct implementations (your verify must return normally for each) and several buggy ones (your verify must throw an assertion error for each). Test only observable behavior: return values and what happens to the inputs. Never inspect the function source, name, or length.',
    starter: "import assert from 'node:assert/strict';\n\nexport function verify(candidate) {\n  // arrange inputs, call candidate, assert the contract\n}\n",
    solution,
    tests: candidates.map(([name, source, correct]) => ({
      name,
      input: { candidate: source, expected: correct ? 'verify returns normally' : 'verify throws AssertionError' },
      code: `assert.equal(typeof mod.verify, 'function', 'export a function named verify'); const candidate = ${source}; ${
        correct
          ? 'mod.verify(candidate);'
          : "assert.throws(() => mod.verify(candidate), { name: 'AssertionError' }, 'your suite must reject this buggy implementation');"
      }`,
    })),
    hints,
    explanation,
  });
}
