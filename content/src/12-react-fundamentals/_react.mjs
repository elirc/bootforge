// Shared helpers for the react-fundamentals course.
// The grader has no React or DOM, so "React" is simulated with plain data:
// an element is { type, props, children } and a component is a pure function
// (props) => element tree. `el` builds expected trees compactly at spec time.
import { codeEx } from '../_lib.mjs';

export function el(type, props = {}, children = []) {
  return { type, props, children };
}

/** The element convention blurb, embedded into prompts so they stay self-contained. */
export const ELEMENT_SPEC = `
**Element convention (used in every exercise of this course):** an element is a plain object
\`{ type, props, children }\` — \`type\` is a tag string like \`'div'\` or \`'h1'\`, \`props\` is an
object (use \`{}\` when empty; attributes like \`className\` or \`href\` live here), and \`children\`
is an array whose items are elements or strings (use \`[]\` when empty).
`.trim();

/**
 * Immutable-update exercise: like fnEx, but every case also asserts the inputs
 * were not mutated and that a NEW object/array was returned (with `sameRef: true`, that the SAME input
 * object came back, for "return state unchanged" cases).
 */
export function immutEx({
  slug,
  title,
  prompt,
  fn,
  cases,
  difficulty = 2,
  starter,
  solution,
  hints = [],
  explanation,
  xp,
  ...meta
}) {
  const tests = cases.map((c) => ({
    name: `${fn}(${c.args.map((a) => JSON.stringify(a)).join(', ')}) → ${JSON.stringify(c.expect)}`,
    code: `
assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');
const args = ${JSON.stringify(c.args)};
const snapshot = JSON.parse(JSON.stringify(args));
const got = mod.${fn}(...args);
assert.deepStrictEqual(got, ${JSON.stringify(c.expect)});
assert.deepStrictEqual(args, snapshot, 'inputs must not be mutated — build NEW objects/arrays instead');
${c.sameRef ? `assert.strictEqual(got, args[0], 'nothing changed, so return the same object (React then skips the re-render)');` : `assert.notStrictEqual(got, args[0], 'return a NEW object/array, not the (mutated or unmutated) input');`}
`,
  }));
  return codeEx({
    slug,
    title,
    prompt,
    difficulty,
    starter: starter ?? `export function ${fn}(/* ... */) {\n  // your code here\n}\n`,
    solution,
    tests,
    hints,
    explanation,
    xp,
    ...meta,
  });
}
