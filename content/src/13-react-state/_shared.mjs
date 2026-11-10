// Shared helpers for the react-state course specs.
import { codeEx } from '../_lib.mjs';

/**
 * Like fnEx, but every case ALSO asserts that no argument was mutated
 * (deep-equal-after check) and — when `freshRef` is set to an argument
 * index — that the returned value is a NEW reference, not that argument.
 * cases: [{ args, expect, freshRef?: number }]
 */
export function pureFnEx({ slug, title, prompt, fn, cases, difficulty = 2, starter, solution, hints = [], explanation, xp, ...meta }) {
  const tests = cases.map((c) => ({
    name: `${fn}(${c.args.map((a) => JSON.stringify(a)).join(', ')}) → ${JSON.stringify(c.expect)} (inputs untouched)`,
    code: `
      assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');
      const args = ${JSON.stringify(c.args)};
      const snapshot = JSON.parse(JSON.stringify(args));
      const got = mod.${fn}(...args);
      assert.deepStrictEqual(got, ${JSON.stringify(c.expect)}, 'wrong result');
      assert.deepStrictEqual(args, snapshot, 'an input was MUTATED — build a new value instead');
      ${typeof c.freshRef === 'number' ? `assert.notStrictEqual(got, args[${c.freshRef}], 'return a NEW object/array, not the input reference');` : ''}
    `,
  }));
  return codeEx({ slug, title, prompt, difficulty, starter, solution, tests, hints, explanation, xp, ...meta });
}

/** The element-tree convention blurb, restated in lessons that build trees. */
export const ELEMENT_CONVENTION = `
> **Two kinds of practice.** The core exercises marked with JSX use real React: your component is rendered
> and tested by clicking and typing. The extra drills use a simulation with no React or DOM, where
> a "component" is a **pure function** \`(props) => element\` and an element is a plain object
> \`{ type: string, props: object, children: array }\` — children holds strings or more elements.
> Hooks are modeled as **pure state-transition logic**: plain functions over plain data.
`;
