import { fnEx, codeEx } from '../_lib.mjs';

// Shared helpers for the Git & Collaboration course.
// Git itself is never run. Repositories, commits, refs, merges, and bisect sessions are
// modeled as plain JS data, so every exercise is deterministic and runs in a bare Node process.

export const starterFor = (fn, params) => `export function ${fn}(${params}) {\n  // your code here\n}\n`;

function meta({ skills, reviewOf, format }) {
  return { ...(skills ? { skills } : {}), ...(reviewOf ? { reviewOf } : {}), ...(format ? { format } : {}) };
}

/** fnEx with an auto-generated starter. cases: [[args, expect, opts?], ...] */
export function drill({ slug, title, prompt, fn, params = '', starter, sol, cases, hints, why, difficulty = 2, ...rest }) {
  return fnEx({
    slug, title, prompt, fn, difficulty,
    starter: starter ?? starterFor(fn, params),
    solution: sol,
    cases: cases.map(([args, expect, opts]) => ({ args, expect, ...(opts ?? {}) })),
    hints, explanation: why, ...meta(rest),
  });
}

/**
 * codeEx whose tests are [name, code] pairs. Every test first checks that `fn` is exported.
 * `pre` is setup source prepended to every test.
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

/** Build a commits map from compact rows: [id, parents[], message?, time?]. Used in specs to keep cases short. */
export function dag(rows) {
  const out = {};
  rows.forEach(([id, parents, message, time], i) => {
    out[id] = { parents, message: message ?? `commit ${id}`, time: time ?? i + 1 };
  });
  return out;
}
