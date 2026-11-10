// Shared helpers for the react-ts course specs. Code exercises are TypeScript: the grader
// type-checks them under strict, and the tests verify runtime behavior.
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
> **Two kinds of exercises in this course.**
> Most drills use a **simulation**: a "component" is a **pure function** \`(props) => Element\` where an
> element is the plain object \`{ type: string, props: object, children: array }\` (children: strings or
> nested elements), and the tests check run-time behaviour.
> The exercises titled **"Real React: ..."** are real components in TSX, rendered in a DOM and tested
> with Testing Library by role and label.
> Every TypeScript answer is **type-checked** under \`strict\`: an answer that runs but does not compile
> fails. The type-level exercises are graded by the compiler: their type tests are lines that must
> compile, lines marked \`// @ts-expect-error\` that must NOT compile, and \`Expect<Equal<A, B>>\` checks
> that pin a type exactly, so an \`any\` does not pass.
`;
