// Authoring helpers for the web-a11y-html course (not learner-facing).
import { codeEx, fnEx } from '../_lib.mjs';

/** Build a tree node at authoring time: h('p', { id: 'x' }, 'text', h('b', {}, 'bold')). */
export function h(tag, attrs = {}, ...children) {
  return { tag, attrs, children };
}

/** JSON literal of a value, for embedding authoring-time trees in test code. */
export const J = (v) => JSON.stringify(v);

/** Convention reminder appended to tree-based prompts. */
export const TREE =
  '\n\n*(Tree convention for this course: an element is `{ tag, attrs, children }` — `attrs` is always an object of string values (a boolean attribute such as `required` or `hidden` is present with the value `""`), and `children` is always an array whose items are elements or plain text strings. There is no browser or DOM here; trees are plain objects.)*';

const starterFor = (fn, params) => `export function ${fn}(${params}) {\n  // your code here\n}\n`;

/** Code drill. tests: [[name, code], ...]; an export check is prepended to every test. */
export function drill({ slug, title, prompt, fn, params = '', starter, sol, tests, hints, why, difficulty = 2, skills, reviewOf, format }) {
  return codeEx({
    slug,
    title,
    prompt,
    difficulty,
    starter: starter ?? starterFor(fn, params),
    solution: sol,
    tests: tests.map(([name, c]) => ({
      name,
      code: `assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');\n${c}`,
    })),
    hints,
    explanation: why,
    ...(skills ? { skills } : {}),
    ...(reviewOf ? { reviewOf } : {}),
    ...(format ? { format } : {}),
  });
}

/** fnEx with an auto-generated starter. cases: [[args, expect], ...] */
export function cases({ slug, title, prompt, fn, params = '', starter, sol, cases: cs, hints, why, difficulty = 2, skills, reviewOf }) {
  return fnEx({
    slug,
    title,
    prompt,
    fn,
    difficulty,
    starter: starter ?? starterFor(fn, params),
    solution: sol,
    cases: cs.map(([args, expect, label]) => ({ args, expect, ...(label ? { label } : {}) })),
    hints,
    explanation: why,
    ...(skills ? { skills } : {}),
    ...(reviewOf ? { reviewOf } : {}),
  });
}

/**
 * Test-writing exercise: learner exports verify(candidate). It must return for every
 * correct candidate and throw an AssertionError for every defective one.
 * candidates: [name, sourceString, isCorrect][]
 */
export function suite({ slug, title, contract, solution, candidates, difficulty = 2, skills, reviewOf, hints, why }) {
  return codeEx({
    slug,
    title,
    difficulty,
    format: 'test-writing',
    skills,
    ...(reviewOf ? { reviewOf } : {}),
    prompt:
      contract +
      '\n\nExport `verify(candidate)`. Use `node:assert/strict` inside it to exercise the candidate function. `verify` must return normally for EVERY correct implementation and throw an AssertionError (raised by your own assertions) for EVERY defective one. Assert only on observable behavior — never on the function source, name, or length. Each test names the kind of candidate it supplies.',
    starter:
      "import assert from 'node:assert/strict';\n\nexport function verify(candidate) {\n  // arrange inputs, call candidate, assert the contract\n}\n",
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
    explanation: why,
  });
}
