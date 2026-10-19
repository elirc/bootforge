import { fnEx, codeEx, code } from '../_lib.mjs';

// Shared helpers for The Node Toolchain course.
// Everything runs in plain Node as a deterministic simulation: registries, lockfiles,
// file maps, env files, and token streams are in-memory data, never real npm, disk, or network.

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

/** codeEx whose tests are [name, code] pairs. Every test first checks that `fn` is exported. */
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
 * Like `code`, but uses the raw template text: backslashes are kept exactly as typed, so regexes
 * and escapes like '\n' can be written normally. `${...}` still interpolates; avoid it in solutions.
 */
export const rcode = (strings, ...vals) => code(strings.raw, ...vals);
