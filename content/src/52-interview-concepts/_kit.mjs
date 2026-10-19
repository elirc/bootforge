import { fnEx, codeEx } from '../_lib.mjs';

// Shared helpers for the Web Concepts Interview Drill course.
// Every code exercise runs in plain Node. Timers, clocks, DOM nodes, and React hooks are
// small deterministic simulations; SQL runs against real in-memory SQLite (node:sqlite).

export const COURSE = 'interview-concepts';

/** Full exercise id inside this course (for reviewOf). */
export const ref = (moduleId, lessonId, slug) => `${COURSE}/${moduleId}/${lessonId}/${slug}`;

export const starterFor = (fn, params) => `export function ${fn}(${params}) {\n  // your code here\n}\n`;

function meta({ skills, reviewOf, format }) {
  return { ...(skills ? { skills } : {}), ...(reviewOf ? { reviewOf } : {}), ...(format ? { format } : {}) };
}

/** fnEx with an auto-generated starter. cases: [[args, expect, opts?], ...] */
export function drill({ slug, title, prompt, fn, params = '', starter, sol, cases, hints, why, difficulty = 2, language = 'js', ...rest }) {
  return fnEx({
    slug, title, prompt, fn, difficulty, language,
    starter: starter ?? starterFor(fn, params),
    solution: sol,
    cases: cases.map(([args, expect, opts]) => ({ args, expect, ...(opts ?? {}) })),
    hints, explanation: why, ...meta(rest),
  });
}

/** codeEx whose tests are [name, code] pairs. Every test first checks that `fn` is exported. */
export function tested({ slug, title, prompt, fn, params = '', starter, sol, pre = '', tests, hints, why, difficulty = 2, language = 'js', kind = 'function', ...rest }) {
  return codeEx({
    slug, title, prompt, difficulty, language,
    starter: starter ?? starterFor(fn, params),
    solution: sol,
    tests: tests.map(([name, c]) => ({
      name,
      code: `assert.equal(typeof mod.${fn}, '${kind}', 'export ${kind === 'function' ? 'a function' : 'a ' + kind} named ${fn}');\n${pre}\n${c}`,
    })),
    hints, explanation: why, ...meta(rest),
  });
}

/** Test-side fake timers: setTimeout/clearTimeout plus tick(ms) that runs due callbacks in time order. */
export const FAKE_TIMERS = `
const fakeTimers = () => {
  let now = 0, seq = 0; const q = new Map();
  return {
    now: () => now,
    setTimeout(cb, ms) { const id = ++seq; q.set(id, { at: now + ms, cb }); return id; },
    clearTimeout(id) { q.delete(id); },
    tick(ms) {
      const end = now + ms;
      for (;;) {
        let next = null;
        for (const [id, t] of q) if (t.at <= end && (!next || t.at < next[1].at)) next = [id, t];
        if (!next) break;
        q.delete(next[0]); now = next[1].at; next[1].cb();
      }
      now = end;
    },
  };
};
`;

/** Test-side: a promise that settles after ms with a value (or rejects with an Error). */
export const DELAY = `
const later = (ms, value, fail) => new Promise((res, rej) => setTimeout(() => (fail ? rej(new Error(value)) : res(value)), ms));
`;
