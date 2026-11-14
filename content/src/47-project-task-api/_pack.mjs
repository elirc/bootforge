import { fnEx, codeEx } from '../_lib.mjs';

// Small helper for the items c18 added to the Task API lesson pack (wave 15).

const starterFor = (fn, params) => `export function ${fn}(${params}) {\n  // your code here\n}\n`;

/**
 * A function drill. `cases: [[args, expect], ...]` become fnEx tests; `extraTests: [{ name, code }]` are appended
 * (each gets the export check). With no cases, the drill is a codeEx made of the extra tests alone.
 */
export function drill({ slug, title, prompt, fn, params = '', starter, sol, cases = [], extraTests = [], hints, why, difficulty = 2, ...rest }) {
  const extra = extraTests.map((t) => ({ name: t.name, code: `assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');\n${t.code}` }));
  const common = { slug, title, prompt, difficulty, starter: starter ?? starterFor(fn, params), solution: sol, hints, explanation: why, ...rest };
  if (cases.length) {
    const ex = fnEx({ ...common, fn, cases: cases.map(([args, expect]) => ({ args, expect })) });
    return { ...ex, tests: [...ex.tests, ...extra] };
  }
  return codeEx({ ...common, tests: extra });
}
