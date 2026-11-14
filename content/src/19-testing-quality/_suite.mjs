import { testEx } from '../_testing.mjs';

/**
 * Test-writing exercise from a contract (wave 15: real node:test). The learner writes a `node:test` file that
 * imports the function from `./<fn>.js`; the grader runs it against every correct implementation (all tests
 * must pass) and every defective one (at least one test must fail). The learner sees the contract, not the code:
 * this is black-box testing from a spec. Built on testEx (content/src/_testing.mjs).
 *
 * candidates: [name, arrowSourceString, isCorrect][]; the first correct one is the implementation, the other
 * correct ones are `alsoCorrect`, and each defective one is a named bug ("detects X" is shown as "catches: X").
 * `solution` is a complete node:test file.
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
  tier,
}) {
  const fn = /Candidate signature: ([A-Za-z_$][\w$]*)\(/.exec(contract)?.[1];
  if (!fn) throw new Error(`suiteEx ${slug}: the contract must start with "Candidate signature: name(...)"`);
  const mod = (source) => `export const ${fn} = ${source};\n`;
  const correct = candidates.filter(([, , ok]) => ok).map(([, source]) => mod(source));
  const bugs = candidates.filter(([, , ok]) => !ok).map(([name, source]) => ({ name: name.replace(/^detects /, ''), source: mod(source) }));
  if (!correct.length || !bugs.length) throw new Error(`suiteEx ${slug}: needs correct and defective candidates`);
  if (/export function verify/.test(solution)) throw new Error(`suiteEx ${slug}: the solution must be a node:test file, not verify(candidate)`);
  return testEx({
    slug,
    title,
    difficulty,
    skills,
    ...(reviewOf ? { reviewOf } : {}),
    ...(tier ? { tier } : {}),
    subject: `${fn}.js`,
    implementation: correct[0],
    alsoCorrect: correct.slice(1),
    bugs,
    showSource: false,
    prompt:
      contract.replace(/^Candidate signature: /, 'Contract: ') +
      `\n\nYou see the contract, not the code. ${correct.length > 1 ? `${correct.length} different correct implementations` : 'A correct implementation'} must pass every test you write, so assert only what the contract promises. Assert on behaviour (return values, thrown errors, the input after the call), never on the source text.`,
    hints,
    explanation,
    solution,
  });
}
