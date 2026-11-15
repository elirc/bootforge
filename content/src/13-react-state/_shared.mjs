// Shared helpers for the react-state course specs.
import { fnEx } from '../_lib.mjs';

/**
 * fnEx (which deep-freezes every argument, so mutating an input fails) plus, when `freshRef` is set
 * to an argument index, a check that the returned value is a NEW reference, not that argument.
 * cases: [{ args, expect, freshRef?: number }]
 */
export function pureFnEx(opts) {
  return fnEx({ ...opts, check: (c) => (typeof c.freshRef === 'number' ? `assert.notStrictEqual(got, args[${c.freshRef}], 'return a NEW object/array, not the input reference');` : '') });
}

/** The element-tree convention blurb, restated in lessons that build trees. */
export const ELEMENT_CONVENTION = `
> **Simulation convention (no real React here):** these exercises model React with plain data, without React or a DOM.
> A "component" is a **pure function** \`(props) => element\` and an element is a plain object
> \`{ type: string, props: object, children: array }\` — children holds strings or more elements.
> Hooks are modeled as **pure state-transition logic**: plain functions over plain data.
`;
