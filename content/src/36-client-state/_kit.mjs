import { fnEx, codeEx } from '../_lib.mjs';

// Shared helpers for the Client State & Data Fetching course.
// Everything runs in plain Node: stores, caches, and fetchers are small deterministic
// simulations (fake clocks, fake fetchers), not a real browser or a real library.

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

/** Test-side helper: a minimal store (getState/dispatch/subscribe) for selector exercises. */
export const FAKE_STORE = `
const fakeStore = (initial) => {
  let state = initial; let listeners = [];
  return {
    getState: () => state,
    setState(next) { state = next; for (const l of [...listeners]) l(); },
    subscribe(l) { listeners.push(l); return () => { listeners = listeners.filter((x) => x !== l); }; },
    listenerCount: () => listeners.length,
  };
};
`;

/** Test-side helper: a deferred promise so tests control when fake requests settle. */
export const DEFER = `
const defer = () => { let resolve, reject; const promise = new Promise((res, rej) => { resolve = res; reject = rej; }); return { promise, resolve, reject }; };
const tick = () => new Promise((r) => setImmediate(r));
`;
