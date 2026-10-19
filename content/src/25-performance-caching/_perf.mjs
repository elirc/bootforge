// Shared test-harness snippets and a drill builder for the performance-caching course.
// The snippets are plain strings prepended to test code (tests run as new Function('mod', 'assert', code)).
import { codeEx, variants } from '../_lib.mjs';

// counted(arr) -> [proxy, box]; box.reads counts indexed element reads (arr[i]), which every
// array method and for...of performs per element. Linear code reads each element O(1) times.
export const COUNTED =
  "const counted = (arr) => { const box = { reads: 0 }; const proxy = new Proxy(arr, { get(t, k, r) { if (typeof k === 'string' && /^[0-9]+$/.test(k)) box.reads++; return Reflect.get(t, k, r); } }); return [proxy, box]; };\n";

// flush() drains pending microtasks; deferred() exposes resolve/reject for manual control.
export const ASYNC =
  'const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };\n' +
  'const deferred = () => { let resolve, reject; const promise = new Promise((res, rej) => { resolve = res; reject = rej; }); return { promise, resolve, reject }; };\n';

// makeScheduler(): a deterministic fake clock + timer queue. advance(ms) fires due timers in time order.
export const SCHED =
  'const makeScheduler = () => { let now = 0; let nextId = 1; const timers = new Map(); return {' +
  ' now: () => now,' +
  ' setTimeout(fn, ms) { const id = nextId++; timers.set(id, { at: now + ms, fn, id }); return id; },' +
  ' clearTimeout(id) { timers.delete(id); },' +
  ' advance(ms) { const end = now + ms; for (;;) { let next = null; for (const t of timers.values()) if (t.at <= end && (!next || t.at < next.at || (t.at === next.at && t.id < next.id))) next = t; if (!next) break; timers.delete(next.id); now = next.at; next.fn(); } now = end; },' +
  ' pending: () => timers.size }; };\n';

// The same fake scheduler, as readable source for output snippets and lesson text.
export const SCHED_SRC = `function makeScheduler() {
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  return {
    now: () => now,
    setTimeout(fn, ms) { const id = nextId++; timers.set(id, { at: now + ms, fn, id }); return id; },
    clearTimeout(id) { timers.delete(id); },
    advance(ms) {
      const end = now + ms;
      for (;;) {
        let next = null;
        for (const t of timers.values())
          if (t.at <= end && (!next || t.at < next.at)) next = t;
        if (!next) break;
        timers.delete(next.id);
        now = next.at;
        next.fn();
      }
      now = end;
    },
  };
}`;

/** Build difficulty-2 code drills from compact param objects. */
export function drills(list, defaultSkills) {
  return variants(list, (p) => {
    const skills = p.skills === null ? undefined : p.skills ?? defaultSkills;
    return codeEx({
      slug: p.slug,
      title: p.title,
      prompt: p.prompt,
      difficulty: p.difficulty ?? 2,
      starter: p.starter,
      solution: p.sol,
      tests: p.tests,
      hints: p.hints,
      explanation: p.why,
      ...(skills ? { skills } : {}),
      ...(p.reviewOf ? { reviewOf: p.reviewOf } : {}),
    });
  });
}

export const starter = (sig) => `export function ${sig} {\n  // your code here\n}\n`;
