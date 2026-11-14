import { fnEx, codeEx } from '../_lib.mjs';

// Shared helpers for the Coding Interview Patterns course.
// Every drill is plain deterministic JavaScript run in Node.

export const starterFor = (fn, params) => `export function ${fn}(${params}) {\n  // your code here\n}\n`;

function meta({ skills, reviewOf, format, tier, retrieves }) {
  return { ...(skills ? { skills } : {}), ...(reviewOf ? { reviewOf } : {}), ...(format ? { format } : {}), ...(tier ? { tier } : {}), ...(retrieves ? { retrieves } : {}) };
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
 * Case rows [args, expect] computed at build time by running the reference solution (an `export function` source)
 * on each argument list, so the expected values cannot drift from the reference (wave 15, c18).
 */
export function casesFrom(sol, fn, argLists) {
  const f = new Function(`${sol.replace(/^export /gm, '')}\nreturn ${fn};`)();
  return argLists.map((args) => [args, f(...structuredClone(args))]);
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
