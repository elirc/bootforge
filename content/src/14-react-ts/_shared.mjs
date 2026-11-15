// Shared helpers for the react-ts course specs. All code exercises run as TypeScript
// (type-checked in strict mode by the grader, then run) — tests verify runtime behavior.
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
 * TypeScript fnEx (arguments deep-frozen, so mutating an input fails) plus optional
 * fresh-reference checks. cases: [{ args, expect, freshRef?: number }]
 */
export function tsPureFnEx(opts) {
  return fnEx({ language: 'ts', ...opts, check: (c) => (typeof c.freshRef === 'number' ? `assert.notStrictEqual(got, args[${c.freshRef}], 'return a NEW object/array, not the input reference');` : '') });
}

/** The element-tree + TS conventions blurb, restated in lessons. */
export const TS_CONVENTION = `
> **Simulation convention (no real React here):** these exercises model React with plain data, without React or a DOM.
> A "component" is a **pure function** \`(props) => Element\` where an element is the plain object
> \`{ type: string, props: object, children: array }\` (children: strings or nested elements).
> Exercises are **TypeScript**: your code is type-checked in strict mode (a type error fails the submission),
> then run, and the tests verify runtime behavior. The starters give you the real type signatures, and writing
> the types is the point: they make the correct implementation the natural one.
`;
