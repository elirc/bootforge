// Shared helpers for the react-fundamentals course.
// The grader has no React or DOM, so "React" is simulated with plain data:
// an element is { type, props, children } and a component is a pure function
// (props) => element tree. `el` builds expected trees compactly at spec time.
import { codeEx, fnEx } from '../_lib.mjs';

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
 * Immutable-update exercise: fnEx (arguments deep-frozen, so mutating an input fails) plus, unless
 * a case sets sameRef, a check that a NEW object/array was returned.
 */
export function immutEx({ fn, starter, ...rest }) {
  return fnEx({
    fn,
    starter: starter ?? `export function ${fn}(/* ... */) {\n  // your code here\n}\n`,
    ...rest,
    check: (c) => (c.sameRef ? '' : "assert.notStrictEqual(got, args[0], 'return a NEW object/array, not the (mutated or unmutated) input');"),
  });
}
