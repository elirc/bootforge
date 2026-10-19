import { fnEx, codeEx } from '../_lib.mjs';

// Shared helpers for the Advanced React Patterns course.
// There is no React or DOM in the grader. Components, hooks, context, memo, error
// boundaries, and suspense are modeled with small plain-JS simulations that follow
// the same rules as React, so every exercise is deterministic and runs in bare Node.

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

/** Element convention blurb used in prompts. */
export const ELEMENTS = 'Elements use this course\'s convention: a plain object `{ type, props, children }`, where `children` is an array of elements or strings.';

/**
 * Test-side hook runtime. `mount(useSomething)` renders a hook (or component) function once,
 * passing a `hooks` object with useState, useReducer, useRef, useMemo, useCallback and useEffect.
 * Setters never re-render on their own; tests call `h.rerender()` to render again.
 * Effects run after each render, in call order; cleanups run before an effect re-runs and on unmount.
 */
export const RUNTIME = `
const __depsChanged = (prev, next) => !prev || !next || prev.length !== next.length || next.some((d, k) => !Object.is(d, prev[k]));
function createRuntime() {
  const slots = [];
  let cursor = 0;
  let pending = [];
  const hooks = {
    useState(initial) {
      const idx = cursor++;
      if (!(idx in slots)) slots[idx] = { kind: 'state', value: typeof initial === 'function' ? initial() : initial };
      const slot = slots[idx];
      return [slot.value, (next) => { slot.value = typeof next === 'function' ? next(slot.value) : next; }];
    },
    useReducer(reducer, initialArg, init) {
      const idx = cursor++;
      if (!(idx in slots)) slots[idx] = { kind: 'reducer', value: init ? init(initialArg) : initialArg };
      const slot = slots[idx];
      slot.reducer = reducer;
      return [slot.value, (action) => { slot.value = slot.reducer(slot.value, action); }];
    },
    useRef(initial) {
      const idx = cursor++;
      if (!(idx in slots)) slots[idx] = { kind: 'ref', value: { current: initial } };
      return slots[idx].value;
    },
    useMemo(compute, deps) {
      const idx = cursor++;
      const prev = slots[idx];
      if (prev && !__depsChanged(prev.deps, deps)) return prev.value;
      slots[idx] = { kind: 'memo', value: compute(), deps };
      return slots[idx].value;
    },
    useCallback(fn, deps) {
      return hooks.useMemo(() => fn, deps);
    },
    useEffect(effect, deps) {
      const idx = cursor++;
      const prev = slots[idx];
      if (prev && !__depsChanged(prev.deps, deps)) return;
      const slot = { kind: 'effect', deps, cleanup: prev ? prev.cleanup : null };
      slots[idx] = slot;
      pending.push(() => {
        if (slot.cleanup) slot.cleanup();
        const c = effect();
        slot.cleanup = typeof c === 'function' ? c : null;
      });
    },
  };
  return {
    hooks,
    render(fn) {
      cursor = 0;
      pending = [];
      const out = fn(hooks);
      const run = pending;
      pending = [];
      for (const e of run) e();
      return out;
    },
    unmount() {
      for (const s of slots) if (s && s.kind === 'effect' && s.cleanup) { s.cleanup(); s.cleanup = null; }
    },
  };
}
function mount(fn) {
  const rt = createRuntime();
  const h = {
    result: undefined,
    renders: 0,
    rerender(next) { if (next) fn = next; h.result = rt.render(fn); h.renders++; return h.result; },
    unmount() { rt.unmount(); },
  };
  h.rerender();
  return h;
}
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const tick = () => new Promise((r) => setImmediate(r));
const fakeTimers = () => {
  let now = 0; let seq = 0; const timers = new Map();
  const api = {
    setTimeout: (fn, ms) => { const id = ++seq; timers.set(id, { fn, at: now + ms }); return id; },
    clearTimeout: (id) => { timers.delete(id); },
    setInterval: (fn, ms) => { const id = ++seq; timers.set(id, { fn, at: now + ms, every: ms }); return id; },
    clearInterval: (id) => { timers.delete(id); },
    advance(ms) {
      const end = now + ms;
      for (;;) {
        let next = null;
        for (const [id, t] of timers) if (t.at <= end && (!next || t.at < next[1].at)) next = [id, t];
        if (!next) break;
        const [id, t] = next;
        now = t.at;
        if (t.every) t.at = now + t.every; else timers.delete(id);
        t.fn();
      }
      now = end;
    },
    pending: () => timers.size,
  };
  return api;
};
`;
