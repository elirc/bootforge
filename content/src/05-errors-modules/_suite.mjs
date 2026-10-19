import { codeEx } from '../_lib.mjs';

/**
 * Test-writing exercise (format: 'test-writing'). The learner exports
 * verify(candidate), which may be sync or async. The grader runs it against
 * correct implementations (verify must finish without throwing/rejecting) and
 * defective ones (verify must throw or reject). Correct candidates make an
 * always-failing suite impossible; defective candidates make an assert-nothing
 * suite impossible. Defective candidates are written to misbehave quietly
 * (wrong values, wrong call counts, wrong order), so detecting them requires
 * the learner's own assertions.
 *
 * candidates: [name, sourceExpression, isCorrect][]
 */
export function suiteEx({ slug, title, contract, solution, candidates, difficulty = 2, skills, reviewOf, hints = [], explanation }) {
  if (candidates.filter((c) => c[2]).length < 2 || candidates.filter((c) => !c[2]).length < 2)
    throw new Error(`${slug}: need at least 2 correct and 2 defective candidates`);
  return codeEx({
    slug,
    title,
    difficulty,
    format: 'test-writing',
    skills,
    reviewOf,
    prompt:
      contract +
      '\n\nExport `verify(candidate)` (it may be `async`). Use `node:assert/strict` inside it to exercise the candidate function. `verify` must finish normally for EVERY correct implementation and must throw (or reject) for EVERY defective one — the defective ones return wrong results quietly, so only your assertions will catch them. Test observable behavior only: never inspect the function source, name, or length. Each grader test names the kind of candidate it supplies.',
    starter:
      "import assert from 'node:assert/strict';\n\nexport async function verify(candidate) {\n  // arrange inputs, act by calling candidate, assert the contract\n}\n",
    solution,
    tests: candidates.map(([name, source, correct]) => ({
      name,
      input: { candidate: source, expected: correct ? 'verify finishes normally' : 'verify throws or rejects' },
      code: `assert.equal(typeof mod.verify, 'function', 'export a function named verify'); const candidate = ${source}; ${
        correct
          ? 'await mod.verify(candidate);'
          : "await assert.rejects(async () => { await mod.verify(candidate); }, 'your suite must reject this defective implementation');"
      }`,
    })),
    hints,
    explanation,
  });
}
