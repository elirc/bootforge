import { fnEx, codeEx } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';

// Shared helpers for the DOM & Browser APIs course.
// The DOM itself is simulated with plain objects (Node has no document), so every exercise
// is deterministic and runs in a bare Node process.

/** Element node in the course's JSON tree model. Strings become text nodes. */
export const el = (tag, attrs = {}, ...children) => ({
  tag,
  attrs,
  children: children.map((c) => (typeof c === 'string' ? { text: c } : c)),
});

export const starterFor = (fn, params) => `export function ${fn}(${params}) {\n  // your code here\n}\n`;

function meta({ skills, reviewOf, format }) {
  return { ...(skills ? { skills } : {}), ...(reviewOf ? { reviewOf } : {}), ...(format ? { format } : {}) };
}

/** fnEx with an auto-generated starter. cases: [[args, expect], ...] */
export function drill({ slug, title, prompt, fn, params = '', starter, sol, cases, hints, why, difficulty = 2, frozen = false, extraTests = [], ...rest }) {
  // frozen: every case's arguments are deep-frozen (pureFnEx), for prompts that promise not to mutate.
  // extraTests: [name, code] pairs appended after the cases.
  const ex = (frozen ? pureFnEx : fnEx)({
    slug, title, prompt, fn, difficulty,
    starter: starter ?? starterFor(fn, params),
    solution: sol,
    cases: cases.map(([args, expect, opts]) => ({ args, expect, ...(opts ?? {}) })),
    hints, explanation: why, ...meta(rest),
  });
  for (const [name, c] of extraTests) ex.tests.push({ name, code: `assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');
${c}` });
  return ex;
}

/**
 * codeEx whose tests are [name, code] pairs. Every test first checks that `fn` is exported.
 * `pre` is setup source prepended to every test (for example the MINI_DOM helpers).
 */
export function tested({ slug, title, prompt, fn, params = '', starter, sol, pre = '', tests, hints, why, difficulty = 2, ...rest }) {
  return codeEx({
    slug, title, prompt, difficulty,
    starter: starter ?? starterFor(fn, params),
    solution: sol,
    tests: tests.map(([name, c]) => ({
      name,
      code: `assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');\n${pre}\n${c}`,
    })),
    hints, explanation: why, ...meta(rest),
  });
}

/**
 * Test-side helpers: a tiny linked DOM (parent pointers, listeners) used by event exercises.
 * mk(tag, attrs, ...kids) builds a node; text kids are { text } nodes with parent links.
 */
export const MINI_DOM = `
const mk = (tag, attrs = {}, ...kids) => {
  const n = { tag, attrs, parent: null, children: [], listeners: [] };
  for (const k of kids) { const c = typeof k === 'string' ? { text: k, parent: null } : k; c.parent = n; n.children.push(c); }
  return n;
};
const on = (node, type, fn, capture = false) => node.listeners.push({ type, fn, capture });
const byId = (root, id) => { if (root.attrs && root.attrs.id === id) return root; for (const c of root.children || []) { const f = byId(c, id); if (f) return f; } return null; };
`;

/** Append real-DOM core items (see _real.mjs) to a lesson built in a module file. */
export const withItems = (l, extra) => {
  const ids = new Set(l.exercises.map((ex) => ex.id));
  for (const ex of extra) if (ids.has(ex.id)) throw new Error(`duplicate exercise slug "${ex.id}" in lesson ${l.id}`);
  return { ...l, exercises: [...l.exercises, ...extra] };
};
