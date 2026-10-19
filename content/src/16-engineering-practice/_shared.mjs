import { codeEx } from '../_lib.mjs';

export const ref = (lessonId, slug) => `engineering-practice/practice/${lessonId}/${slug}`;
export const rubric = (items) => items.map(([id, label]) => ({ id, label }));
export const database = `const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys = ON');`;
// Injected ledger failure: any insert into _migrations aborts until the trigger is dropped.
export const failLedger = `db.exec("CREATE TRIGGER fail_ledger BEFORE INSERT ON _migrations BEGIN SELECT RAISE(ABORT, 'injected ledger failure'); END");`;
// Proves the connection has no transaction left open.
export const usable = `db.exec('BEGIN'); db.exec('ROLLBACK');`;

export function testAuthoring({ slug, title, prompt, solution, candidates, reviewOf, skills = ['testing'], hints, explanation }) {
  return codeEx({
    slug, title, format: 'test-writing', skills, reviewOf,
    prompt: prompt + '\n\nWrite and export verify(candidate). Use node:assert/strict to exercise the supplied function. It must return normally for EVERY correct implementation and throw an AssertionError (or an assertion failure propagated from your checks) for each defective implementation. Do not inspect function source, names, or implementation identity. Your tests must test behavior. The grader runs your suite against good implementations and intentionally broken ones.',
    starter: "import assert from 'node:assert/strict';\n\nexport function verify(candidate) {\n  // Arrange examples, call candidate, assert the contract.\n}\n",
    solution,
    tests: candidates.map(([name, source, correct]) => ({ name, input: { candidateImplementation: source, expectedSuiteOutcome: correct ? 'returns normally' : 'throws AssertionError' }, code: `assert.equal(typeof mod.verify, 'function', 'export verify'); const candidate = ${source}; ${correct ? 'mod.verify(candidate);' : "assert.throws(() => mod.verify(candidate), { name: 'AssertionError' }, 'your assertions must detect this defective behavior');"}` })),
    hints: hints ?? ['Start with a happy path so an always-throwing suite cannot pass.', 'Choose examples that separate the contract from each plausible bug; check inputs after calls too.'],
    explanation: explanation ?? 'This reverses the usual exercise: you submit the test suite, and implementations are the test data. Accepting more than one correct implementation discourages testing internal details. Rejecting faulty alternatives demonstrates that the assertions protect behavior rather than merely execute code.',
  });
}
