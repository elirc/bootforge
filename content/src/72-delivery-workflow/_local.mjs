// Local authoring helpers for the delivery-workflow course (not shared with other courses).
import { crudHelpers } from '../_crud.mjs';

export const COURSE = 'delivery-workflow';
export const { t, ref, S, has } = crudHelpers(COURSE);

/**
 * Test prelude: `freeze(value)` deep-freezes plain data, and `pure(label, fn)` runs `fn` and turns the
 * TypeError a write to frozen data raises (ESM is strict mode) into a readable "must not modify" failure.
 */
export const PURE =
  "const freeze = (v) => { if (v && typeof v === 'object' && !Object.isFrozen(v)) { Object.freeze(v); Object.values(v).forEach(freeze); } return v; }; " +
  "const pure = (label, fn) => { try { return fn(); } catch (error) { if (error instanceof TypeError && /read.only|frozen|not extensible|Cannot (assign|delete|add|define)/i.test(error.message)) assert.fail(label + ' must not modify its inputs (' + error.message + ')'); throw error; } };";

/** Join lines of a text artifact (ticket, PR description, plan) for spot/steps exercises. */
export const text = (...lines) => lines.join('\n');
