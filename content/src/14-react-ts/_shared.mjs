// Shared helpers for the react-ts course specs. All code exercises run as TypeScript
// (transpiled by the grader, not type-checked) — tests verify runtime behavior.
import { codeEx, fnEx } from '../_lib.mjs';

/** fnEx preset to TypeScript. */
export function tsFnEx(opts) {
  return fnEx({ language: 'ts', ...opts });
}

/** codeEx preset to TypeScript. */
export function tsCodeEx(opts) {
  return codeEx({ language: 'ts', ...opts });
}

/**
 * TypeScript fnEx that also asserts no argument was mutated, plus optional
 * fresh-reference checks. cases: [{ args, expect, freshRef?: number }]
 */
export function tsPureFnEx({ slug, title, prompt, fn, cases, difficulty = 2, starter, solution, hints = [], explanation, xp, ...meta }) {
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
  return codeEx({ slug, title, prompt, difficulty, language: 'ts', starter, solution, tests, hints, explanation, xp, ...meta });
}

/** The element-tree + TS conventions blurb, restated in lessons. */
export const TS_CONVENTION = `
> **Simulation convention (no real React here):** the grader has no React or DOM.
> A "component" is a **pure function** \`(props) => Element\` where an element is the plain object
> \`{ type: string, props: object, children: array }\` (children: strings or nested elements).
> Exercises are **TypeScript**: your code is transpiled (types are erased, not checked) and the tests
> verify runtime behavior — but the starters give you the real type signatures, and writing the types
> is the point: they make the correct implementation the natural one.
`;
