import { fnEx, codeEx } from '../_lib.mjs';

// Shared helpers for the Forms, Validation & UX course.
// Forms, inputs, and servers are simulated with plain objects and fake async functions,
// so every exercise is deterministic and runs in a bare Node process.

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

/** Test-side helpers: a controllable fake clock and a deferred promise. */
export const ASYNC_KIT = `
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const tick = () => new Promise((r) => setImmediate(r));
const fakeTimers = () => {
  let now = 0; let seq = 0; const timers = new Map();
  return {
    setTimeout: (fn, ms) => { const id = ++seq; timers.set(id, { fn, at: now + ms }); return id; },
    clearTimeout: (id) => { timers.delete(id); },
    advance(ms) {
      const end = now + ms;
      for (;;) {
        let next = null;
        for (const [id, t] of timers) if (t.at <= end && (!next || t.at < next[1].at)) next = [id, t];
        if (!next) break;
        timers.delete(next[0]); now = next[1].at; next[1].fn();
      }
      now = end;
    },
    pending: () => timers.size,
  };
};
`;
