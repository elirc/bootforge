import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import systemsView from './systems-view.mjs';

// ---------- Lesson: memoization ----------

const memoizationLesson = lesson(
  'memoization',
  'Memoization with Injected Caches',
  `
## Owning the cache

In Functions Deep Dive you wrote \`memoize(fn)\` for single-argument functions with a Map hidden inside. That hidden Map is also the design's limit: the caller cannot inspect it, clear it, share it, or cap its size. The grown-up version **injects** the cache and a key function:

\`\`\`js
function memoizeWith(fn, keyFn, cache) {
  return (...args) => {
    const key = keyFn(...args);
    if (cache.has(key)) return cache.get(key);
    const result = fn(...args);
    cache.set(key, result);
    return result;
  };
}

const cache = new Map();
const slowAdd = (a, b) => a + b;              // pretend this is expensive
const fastAdd = memoizeWith(slowAdd, (a, b) => a + ':' + b, cache);
fastAdd(1, 2);        // computes, stores under '1:2'
fastAdd(1, 2);        // cache hit — slowAdd not called
cache.clear();        // the CALLER controls eviction
\`\`\`

Line by line: \`keyFn\` collapses the whole argument list into one cache key, which is how memoization escapes the single-argument restriction. The wrapper asks \`cache.has(key)\` — not a truthiness check on \`get\` — so cached results of \`0\`, \`''\`, \`false\`, or \`undefined\` still count as hits. Because the Map arrives from outside, tests can pre-seed it, dashboards can measure it, and two functions can share one cache.

Dependency injection is the theme of this whole module: state a function needs (caches now, clocks next lesson) comes in as a parameter instead of being conjured inside — making the function deterministic from the outside and trivially testable.

### Common mistakes

- \`if (cache.get(key)) ...\` — recomputes forever when the legitimate result is falsy. Presence and truthiness are different questions.
- A key function that collides: joining with \`':'\` is fine for numbers, but \`keyFn('a:b')\` and \`keyFn('a', 'b')\` colliding is why libraries let YOU pick the key function per use.
`,
  [
    quiz({
      slug: 'quiz-why-inject',
      prompt: 'Why accept the cache Map as a PARAMETER instead of creating it inside the memoize wrapper?',
      options: [
        'The caller can then inspect, pre-seed, clear, share, or size-limit the cache — none of which a hidden internal Map allows',
        'Maps created inside functions are slower',
        'It is required for the closure to work',
        'It prevents the cache from ever growing',
      ],
      answer: 0,
      skills: ['memoization'],
      explanation:
        'Injection moves control to the caller: tests pre-seed the cache to force hits, production code clears it on deploys or caps its size, and several memoized functions can share one store. A hidden Map gives you none of that — the function works, but its memory is unreachable and ungovernable.',
    }),
    quiz({
      slug: 'quiz-has-not-get',
      prompt: 'A memoize wrapper checks `if (cache.get(key) !== undefined) return cache.get(key);`. When does this go wrong?',
      options: [
        'Whenever a legitimately cached result IS undefined — it recomputes on every call instead of hitting the cache',
        'It never goes wrong; get and has are interchangeable, because a missing key and a stored undefined look the same',
        'Only when the key is a number',
        'When the cache is empty',
      ],
      answer: 0,
      skills: ['memoization'],
      explanation:
        "If fn legitimately returns undefined, the stored value is indistinguishable from 'not stored' under a get-based check, so the expensive function runs every single time — a silent performance bug, not a crash. `cache.has(key)` asks the right question: presence, independent of the stored value.",
    }),
    outputEx({
      slug: 'output-memoize-count',
      code: code`
        function memoize(fn, cache) {
          return (x) => {
            if (cache.has(x)) return cache.get(x);
            const result = fn(x);
            cache.set(x, result);
            return result;
          };
        }
        let calls = 0;
        const square = (n) => {
          calls += 1;
          return n * n;
        };
        const cache = new Map();
        const fast = memoize(square, cache);
        console.log(fast(4), fast(4), fast(5));
        console.log('calls:', calls);
        console.log('cached keys:', [...cache.keys()].join(','));
      `,
      difficulty: 2,
      hints: ['The second fast(4) is a cache hit — does calls increase?'],
      skills: ['memoization'],
      explanation:
        'Three lookups but only two computations: the repeated fast(4) finds its key in the cache and never reaches square, so calls stays 2. The injected Map makes this observable from outside — the final line reads the cache keys directly, something impossible with a cache hidden in the closure.',
    }),
    ...variants(
      [
        {
          slug: 'memoize-with',
          title: 'memoizeWith',
          prompt: code`
            Export \`memoizeWith(fn, keyFn, cache)\` returning a memoized version of the multi-argument \`fn\`:
            compute \`keyFn(...args)\`, return the cached value when the key is present (use \`has\`),
            otherwise call \`fn\`, store the result under the key, and return it.
          `,
          starter: 'export function memoizeWith(fn, keyFn, cache) {\n  // your code here\n}\n',
          sol: 'export function memoizeWith(fn, keyFn, cache) {\n  return (...args) => {\n    const key = keyFn(...args);\n    if (cache.has(key)) return cache.get(key);\n    const result = fn(...args);\n    cache.set(key, result);\n    return result;\n  };\n}',
          tests: [
            { name: 'caches by derived key', code: "assert.equal(typeof mod.memoizeWith, 'function', 'export memoizeWith'); let calls = 0; const add = (a, b) => { calls += 1; return a + b; }; const fast = mod.memoizeWith(add, (a, b) => a + ':' + b, new Map()); assert.equal(fast(1, 2), 3); assert.equal(fast(1, 2), 3); assert.equal(calls, 1, 'second call must be a cache hit');" },
            { name: 'different keys recompute', code: "let calls = 0; const add = (a, b) => { calls += 1; return a + b; }; const fast = mod.memoizeWith(add, (a, b) => a + ':' + b, new Map()); fast(1, 2); fast(2, 1); assert.equal(calls, 2, '1:2 and 2:1 are different keys');" },
            { name: 'a pre-seeded cache short-circuits fn entirely', code: "let calls = 0; const cache = new Map([['5:5', 99]]); const fast = mod.memoizeWith((a, b) => { calls += 1; return a + b; }, (a, b) => a + ':' + b, cache); assert.equal(fast(5, 5), 99, 'must return the seeded value'); assert.equal(calls, 0, 'fn must not run on a seeded hit');" },
            { name: 'results land in the injected cache', code: "const cache = new Map(); const fast = mod.memoizeWith((a, b) => a * b, (a, b) => a + ':' + b, cache); fast(3, 4); assert.equal(cache.get('3:4'), 12);" },
          ],
          nudge: "keyFn turns the arguments into one cache key; the cache passed in stores the results.",
          hint: 'Rest-collect the args, derive the key, then the has/get/set dance against the INJECTED cache.',
          why: 'The pre-seeded-cache test is the proof of injection: the wrapper honors state it did not create, returning 99 for a sum it never computed. keyFn is the other degree of freedom — the caller decides what "same arguments" means, whether that is a joined string, a single id field, or JSON of the whole list.',
        },
        {
          slug: 'limit-calls',
          vocab: ['closures'],
          title: 'limitCalls',
          prompt: 'Export `limitCalls(fn, n)` returning a wrapper: the first `n` calls run `fn` and return its result; every later call returns `undefined` WITHOUT calling `fn`. With `n` of 0, `fn` never runs.',
          starter: 'export function limitCalls(fn, n) {\n  // your code here\n}\n',
          sol: 'export function limitCalls(fn, n) {\n  let calls = 0;\n  return (...args) => {\n    if (calls >= n) return undefined;\n    calls += 1;\n    return fn(...args);\n  };\n}',
          tests: [
            { name: 'first n calls pass through', code: "assert.equal(typeof mod.limitCalls, 'function', 'export limitCalls'); const double = (x) => x * 2; const limited = mod.limitCalls(double, 2); assert.equal(limited(1), 2); assert.equal(limited(2), 4);" },
            { name: 'later calls return undefined and never reach fn', code: 'let runs = 0; const limited = mod.limitCalls(() => { runs += 1; return "ok"; }, 1); assert.equal(limited(), "ok"); assert.equal(limited(), undefined); assert.equal(limited(), undefined); assert.equal(runs, 1);' },
            { name: 'n = 0 blocks everything', code: 'let runs = 0; const limited = mod.limitCalls(() => { runs += 1; }, 0); assert.equal(limited(), undefined); assert.equal(runs, 0);' },
          ],
          nudge: "Count calls in a closure and compare the count with n before calling fn.",
          hint: 'A counter in the closure, checked BEFORE incrementing and calling.',
          why: 'limitCalls generalizes once: once is limitCalls(fn, 1) minus the result caching. The check-before-call ordering matters — increment after the guard, or the count drifts. Wrappers like this gate retries, cap notifications, and protect APIs during incident response.',
        },
        {
          slug: 'once-or-else',
          vocab: ['closures'],
          title: 'onceOrElse',
          prompt: "Export `onceOrElse(first, later)` returning a function: the FIRST call runs `first(...args)`; every subsequent call runs `later(...args)` instead. Both receive the call's arguments.",
          starter: 'export function onceOrElse(first, later) {\n  // your code here\n}\n',
          sol: 'export function onceOrElse(first, later) {\n  let used = false;\n  return (...args) => {\n    if (!used) {\n      used = true;\n      return first(...args);\n    }\n    return later(...args);\n  };\n}',
          tests: [
            { name: 'first call uses first', code: "assert.equal(typeof mod.onceOrElse, 'function', 'export onceOrElse'); const f = mod.onceOrElse((name) => 'welcome ' + name, (name) => 'already met ' + name); assert.equal(f('Ada'), 'welcome Ada');" },
            { name: 'later calls use later, with fresh args', code: "const f = mod.onceOrElse((n) => n + 1, (n) => n - 1); assert.equal(f(10), 11); assert.equal(f(10), 9); assert.equal(f(20), 19);" },
            { name: 'first is never called twice', code: 'let firsts = 0; let laters = 0; const f = mod.onceOrElse(() => { firsts += 1; }, () => { laters += 1; }); f(); f(); f(); assert.equal(firsts, 1); assert.equal(laters, 2);' },
          ],
          nudge: "Remember whether the first call has already happened, and pick first or later from that.",
          hint: 'One boolean flag; flip it before returning the first result.',
          why: "Where once (from Functions Deep Dive) silently replays a cached result, onceOrElse makes the second path EXPLICIT — initialize versus warn, create versus update. Flipping the flag before calling first also pins down reentrancy: even if first itself triggers the wrapper again, the second path runs.",
        },
        {
          slug: 'clearable-memo',
          vocab: ['caching'],
          reviewOf: 'functional-patterns/fp-utilities/memoization/memoize-lru-challenge',
          title: 'A clearable memoizer',
          prompt: code`
            Export \`clearableMemo(fn)\` (fn takes one argument) returning an object with two methods:
            - \`call(arg)\` — memoized invocation of fn,
            - \`clear()\` — empties the cache so the next call recomputes.
          `,
          starter: 'export function clearableMemo(fn) {\n  // return { call(arg) { ... }, clear() { ... } }\n}\n',
          sol: 'export function clearableMemo(fn) {\n  const cache = new Map();\n  return {\n    call(arg) {\n      if (cache.has(arg)) return cache.get(arg);\n      const result = fn(arg);\n      cache.set(arg, result);\n      return result;\n    },\n    clear() {\n      cache.clear();\n    },\n  };\n}',
          tests: [
            { name: 'memoizes calls', code: "assert.equal(typeof mod.clearableMemo, 'function', 'export clearableMemo'); let calls = 0; const m = mod.clearableMemo((n) => { calls += 1; return n * n; }); assert.equal(m.call(3), 9); assert.equal(m.call(3), 9); assert.equal(calls, 1);" },
            { name: 'clear forces recomputation', code: 'let calls = 0; const m = mod.clearableMemo((n) => { calls += 1; return n * n; }); m.call(3); m.clear(); assert.equal(m.call(3), 9); assert.equal(calls, 2, "after clear the value must be recomputed");' },
            { name: 'independent instances', code: 'let calls = 0; const f = (n) => { calls += 1; return n; }; const a = mod.clearableMemo(f); const b = mod.clearableMemo(f); a.call(1); b.call(1); assert.equal(calls, 2, "each memoizer has its own cache");' },
          ],
          nudge: "Both methods need the same cache, so create it once outside them.",
          hint: 'Both methods close over one shared Map — the make-counter-object pattern applied to caching.',
          why: 'The two methods share one closure Map, giving you controlled access to hidden state: callers cannot poke the cache directly, but they get exactly the operations you exported. This sits between the fully hidden cache (uncontrollable) and the fully injected one (caller-managed) — a deliberate API design point, not an accident.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          title: p.title,
          prompt: p.prompt,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          tests: p.tests,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
          reviewOf: p.reviewOf,
          skills: ['memoization', ...(p.vocab || [])],
        })
    ),
    codeEx({
      slug: 'memoize-lru-challenge',
      title: 'Challenge: LRU memoization',
      prompt: code`
        Export \`memoizeLRU(fn, keyFn, maxSize)\` — memoization with a bounded cache:
        - on a MISS: compute, store, and if the cache now exceeds \`maxSize\`, evict the least-recently-used entry;
        - on a HIT: return the cached value AND mark that key as most-recently-used.
        Hint: a Map remembers insertion order — deleting and re-setting a key moves it to the end,
        and \`map.keys().next().value\` is the oldest key.
      `,
      difficulty: 3,
      starter: 'export function memoizeLRU(fn, keyFn, maxSize) {\n  // your code here\n}\n',
      solution: code`
        export function memoizeLRU(fn, keyFn, maxSize) {
          const cache = new Map();
          return (...args) => {
            const key = keyFn(...args);
            if (cache.has(key)) {
              const value = cache.get(key);
              cache.delete(key);
              cache.set(key, value);
              return value;
            }
            const result = fn(...args);
            cache.set(key, result);
            if (cache.size > maxSize) {
              const oldest = cache.keys().next().value;
              cache.delete(oldest);
            }
            return result;
          };
        }
      `,
      tests: [
        { name: 'memoizes within the size limit', code: "assert.equal(typeof mod.memoizeLRU, 'function', 'export memoizeLRU'); let calls = 0; const sq = (n) => { calls += 1; return n * n; }; const f = mod.memoizeLRU(sq, (n) => n, 2); assert.equal(f(2), 4); assert.equal(f(2), 4); assert.equal(calls, 1);" },
        { name: 'evicts the oldest entry past maxSize', code: 'let calls = 0; const sq = (n) => { calls += 1; return n * n; }; const f = mod.memoizeLRU(sq, (n) => n, 2); f(1); f(2); f(3); assert.equal(calls, 3); assert.equal(f(1), 1); assert.equal(calls, 4, "1 was evicted when 3 arrived, so it recomputes");' },
        { name: 'a hit refreshes recency', code: 'let calls = 0; const sq = (n) => { calls += 1; return n * n; }; const f = mod.memoizeLRU(sq, (n) => n, 2); f(1); f(2); f(1); f(3); assert.equal(f(1), 1); assert.equal(calls, 3, "1 was refreshed, so 2 was evicted instead"); assert.equal(f(2), 4); assert.equal(calls, 4);' },
        { name: 'cache never exceeds maxSize', code: 'let calls = 0; const f = mod.memoizeLRU((n) => { calls += 1; return n; }, (n) => n, 1); f(1); f(2); f(3); f(3); assert.equal(calls, 3, "size-1 cache: only the latest key stays hot");' },
      ],
      hints: [
        'Keep an internal Map; its insertion order IS your recency order.',
        'Hit: get the value, delete the key, set it again — now it is newest.',
        'Miss: compute and set; if size exceeds maxSize, delete map.keys().next().value.',
      ],
      explanation:
        'Unbounded memoization is a slow memory leak — every distinct input stays forever. LRU bounds it with the policy that recent inputs predict future ones. Exploiting Map insertion order (delete + re-set to refresh, first key as eviction victim) gives true LRU in a dozen lines with O(1) operations; the hit-refresh test is the one that distinguishes real LRU from plain FIFO, and it is exactly what caching layers like lru-cache implement under the hood.',
      skills: ['memoization', 'caching'],
    }),
  ]
);

// ---------- Lesson: time-state-machines ----------

const timeStateMachinesLesson = lesson(
  'time-state-machines',
  'Debounce & Throttle as Pure State Machines',
  `
## Taming time by injecting it

Real debounce and throttle lean on \`setTimeout\` and \`Date.now()\` — hidden, nondeterministic inputs that make them miserable to test. The functional fix is the same move as the injected cache: **pass time in as a parameter** and model the behavior as a pure step function from (state, now) to (new state, decision):

\`\`\`js
function throttleStep(state, now, interval) {
  if (state.lastRun === null || now - state.lastRun >= interval) {
    return [{ lastRun: now }, true];   // new state, and yes — run
  }
  return [state, false];               // unchanged state, skip
}

let state = { lastRun: null };
const [s1, fire1] = throttleStep(state, 0, 100);   // → run
const [s2, fire2] = throttleStep(s1, 50, 100);     // → skip (only 50ms passed)
\`\`\`

Line by line: the state is a plain object the CALLER holds; the step never mutates it, it returns a replacement. \`now\` arrives as an argument, so a test can replay any timeline it likes — no waiting, no flakiness, no clock at all. The returned pair separates the two outputs: what to remember, and what to do.

This state-machine shape — \`(state, input) → next state\` — is the same one reducers use, and once time is just another input, time-based logic becomes ordinary data transformation: you can fold a whole timeline of events through the step and assert the exact result.

### Common mistakes

- Mutating the state argument (\`state.lastRun = now\`) — callers holding the old state see history rewritten, and time-travel tests break.
- Reading \`Date.now()\` inside the step "just as a fallback" — one hidden read and determinism is gone.
`,
  [
    quiz({
      slug: 'quiz-debounce-vs-throttle',
      prompt: 'A search box fires a request as the user types. What is the difference between debouncing and throttling those keystrokes?',
      options: [
        'Debounce waits for a quiet gap after the LAST event; throttle runs at most once per interval while events keep coming',
        'They are the same technique with different names',
        'Throttle delays every event by the interval; debounce drops every event that arrives while an earlier timer is still pending',
        'Debounce is for clicks, throttle is for keyboards',
      ],
      answer: 0,
      skills: ['state-machines'],
      explanation:
        'Debounce answers "run once things settle down" — ideal for search-as-you-type, where only the final string matters. Throttle answers "run regularly but not too often" — ideal for scroll handlers that must keep up without running thousands of times. Same inputs, different policies about WHEN.',
    }),
    quiz({
      slug: 'quiz-inject-now',
      prompt: 'Why does `throttleStep(state, now, interval)` take `now` as a parameter instead of calling `Date.now()` inside?',
      options: [
        'With time as an explicit input the function is pure — tests can replay any timeline instantly and get identical results every run',
        'Date.now() is too slow to call in a loop',
        'Parameters are hoisted, so it runs faster',
        'Date.now() only works in browsers',
      ],
      answer: 0,
      skills: ['state-machines'],
      explanation:
        'A hidden clock read makes the output depend on when the test happens to run — the definition of flaky. Injected time turns the function into a deterministic mapping from inputs to outputs: feeding the timestamps 0, 50, 120 always produces the same decisions, today, tomorrow, and in CI.',
    }),
    outputEx({
      slug: 'output-throttle-fold',
      code: code`
        function throttleStep(state, now, interval) {
          if (state.lastRun === null || now - state.lastRun >= interval) {
            return [{ lastRun: now }, true];
          }
          return [state, false];
        }
        let state = { lastRun: null };
        for (const t of [0, 50, 120, 130, 260]) {
          const [next, fire] = throttleStep(state, t, 100);
          state = next;
          console.log(t + ':' + (fire ? 'run' : 'skip'));
        }
      `,
      difficulty: 2,
      hints: ['After a run at time t, the next run needs now - t >= 100.'],
      skills: ['state-machines'],
      explanation:
        'Folding the timeline through the step: 0 runs (never ran before), 50 skips (only 50ms since 0), 120 runs (120ms since 0), 130 skips (10ms since 120), 260 runs (140ms since 120). The whole throttle behavior is verified by replaying five numbers — no timers, no waiting.',
    }),
    ...variants(
      [
        {
          slug: 'throttle-step',
          vocab: ['immutability'],
          title: 'throttleStep',
          prompt: code`
            Export \`throttleStep(state, now, interval)\` where state is \`{ lastRun }\` (\`null\` if never run).
            Return a two-element array \`[nextState, shouldRun]\`:
            - run (and record \`now\` as lastRun) when lastRun is null or \`now - lastRun >= interval\`;
            - otherwise skip, returning the state unchanged. NEVER mutate the incoming state.
          `,
          starter: 'export function throttleStep(state, now, interval) {\n  // return [nextState, shouldRun]\n}\n',
          sol: 'export function throttleStep(state, now, interval) {\n  if (state.lastRun === null || now - state.lastRun >= interval) {\n    return [{ lastRun: now }, true];\n  }\n  return [state, false];\n}',
          tests: [
            { name: 'first event always runs', code: "assert.equal(typeof mod.throttleStep, 'function', 'export throttleStep'); const [s, fire] = mod.throttleStep({ lastRun: null }, 5, 100); assert.equal(fire, true); assert.deepStrictEqual(s, { lastRun: 5 });" },
            { name: 'inside the interval skips', code: 'const [s, fire] = mod.throttleStep({ lastRun: 100 }, 150, 100); assert.equal(fire, false); assert.deepStrictEqual(s, { lastRun: 100 });' },
            { name: 'exactly the interval runs again', code: 'const [s, fire] = mod.throttleStep({ lastRun: 100 }, 200, 100); assert.equal(fire, true); assert.deepStrictEqual(s, { lastRun: 200 });' },
            { name: 'never mutates the input state', code: 'const original = { lastRun: null }; mod.throttleStep(original, 10, 100); assert.deepStrictEqual(original, { lastRun: null }, "input state must be left untouched");' },
          ],
          nudge: "Decide whether enough time has passed since lastRun; only a run changes the state, and the state is never mutated.",
          hint: 'Two branches: the run branch returns a NEW object with lastRun: now; the skip branch returns the same state.',
          why: 'Returning [nextState, decision] keeps the two concerns separate: the caller owns the state between events, the step owns the policy. Returning the SAME state object on skip (rather than a copy) is deliberate and cheap — nothing changed, so nothing new is allocated — while the run branch builds a fresh object instead of assigning into the old one.',
        },
        {
          slug: 'debounced-times',
          title: 'When does a debounce fire?',
          fnExercise: true,
          fn: 'debouncedTimes',
          prompt: code`
            Export \`debouncedTimes(events, delay)\`: \`events\` is an ascending array of timestamps at which
            an input event occurred. A debounced action fires at \`t + delay\` for an event at \`t\` — UNLESS
            another event arrives strictly before \`t + delay\`, which cancels that firing (the new event
            starts its own timer). Return the array of times at which the action actually fires.
            Example: events [0, 10, 200], delay 50 → [60, 250].
          `,
          starter: 'export function debouncedTimes(events, delay) {\n  // your code here\n}\n',
          sol: 'export function debouncedTimes(events, delay) {\n  const fires = [];\n  for (let i = 0; i < events.length; i++) {\n    const fireAt = events[i] + delay;\n    if (i === events.length - 1 || events[i + 1] >= fireAt) {\n      fires.push(fireAt);\n    }\n  }\n  return fires;\n}',
          cases: [
            { args: [[0, 10, 200], 50], expect: [60, 250] },
            { args: [[0, 40, 80], 50], expect: [130] },
            { args: [[0, 100, 130], 50], expect: [50, 180] },
            { args: [[0], 100], expect: [100] },
            { args: [[], 50], expect: [] },
          ],
          nudge: "For each event, look at the next one: does it arrive before this event's timer would fire?",
          hint: 'An event fires unless the NEXT event arrives strictly before its timer expires. The last event always fires.',
          why: 'Modeling debounce as array-in, array-out makes the whole policy checkable at a glance: each event either survives its delay window or is cancelled by its successor. This is the same logic a setTimeout/clearTimeout implementation performs — but as a pure function, the burst [0, 40, 80] collapsing to one firing at 130 is a one-line assertion instead of a timed test.',
        },
        {
          slug: 'throttled-events',
          title: 'Which events pass a throttle?',
          fnExercise: true,
          fn: 'throttledEvents',
          prompt: code`
            Export \`throttledEvents(events, interval)\`: given an ascending array of event timestamps,
            return the timestamps the throttle lets through — the first event always passes, and after
            a passed event at \`t\`, the next to pass is the first event with timestamp \`>= t + interval\`.
            Example: events [0, 50, 120, 130, 260], interval 100 → [0, 120, 260].
          `,
          starter: 'export function throttledEvents(events, interval) {\n  // your code here\n}\n',
          sol: 'export function throttledEvents(events, interval) {\n  const passed = [];\n  let lastPassed = null;\n  for (const t of events) {\n    if (lastPassed === null || t - lastPassed >= interval) {\n      passed.push(t);\n      lastPassed = t;\n    }\n  }\n  return passed;\n}',
          cases: [
            { args: [[0, 50, 120, 130, 260], 100], expect: [0, 120, 260] },
            { args: [[0, 100, 200], 100], expect: [0, 100, 200] },
            { args: [[5], 1], expect: [5] },
            { args: [[], 100], expect: [] },
            { args: [[0, 99, 100, 199, 200], 100], expect: [0, 100, 200] },
          ],
          nudge: "Walk the timeline remembering when the last event passed; let an event through only when interval has elapsed.",
          hint: 'Fold over the events carrying lastPassed — exactly the throttleStep logic applied to a whole timeline.',
          why: 'This is throttleStep folded over a timeline: the lastPassed variable is the state, each timestamp is an input, and the output is the filtered schedule. Seeing the fold spelled out shows why the step formulation matters — one pure function serves both the live, one-event-at-a-time use and whole-history analysis like this.',
        },
        {
          slug: 'fetch-machine',
          vocab: ['reducers'],
          reviewOf: 'functional-patterns/fp-utilities/time-state-machines/stopwatch-challenge',
          title: 'A fetch state machine',
          prompt: code`
            Export \`transition(state, action)\` for a fetch lifecycle. State is \`{ status, data, error }\`;
            statuses are 'idle', 'loading', 'success', 'error'. Rules:
            - \`{ type: 'FETCH' }\`: from any status EXCEPT 'loading' → \`{ status: 'loading', data: null, error: null }\`; while loading, ignore.
            - \`{ type: 'RESOLVE', data }\`: only while 'loading' → \`{ status: 'success', data, error: null }\`; otherwise ignore.
            - \`{ type: 'REJECT', error }\`: only while 'loading' → \`{ status: 'error', data: null, error }\`; otherwise ignore.
            - \`{ type: 'RESET' }\`: always → \`{ status: 'idle', data: null, error: null }\`.
            - unknown action types: ignore.
            "Ignore" means: return the SAME state object you were given (===), not a copy.
          `,
          starter: 'export function transition(state, action) {\n  // switch on action.type; invalid transitions return state as-is\n}\n',
          sol: "export function transition(state, action) {\n  switch (action.type) {\n    case 'FETCH':\n      if (state.status === 'loading') return state;\n      return { status: 'loading', data: null, error: null };\n    case 'RESOLVE':\n      if (state.status !== 'loading') return state;\n      return { status: 'success', data: action.data, error: null };\n    case 'REJECT':\n      if (state.status !== 'loading') return state;\n      return { status: 'error', data: null, error: action.error };\n    case 'RESET':\n      return { status: 'idle', data: null, error: null };\n    default:\n      return state;\n  }\n}",
          tests: [
            { name: 'happy path: idle → loading → success', code: "assert.equal(typeof mod.transition, 'function', 'export transition'); const idle = { status: 'idle', data: null, error: null }; const loading = mod.transition(idle, { type: 'FETCH' }); assert.deepStrictEqual(loading, { status: 'loading', data: null, error: null }); const done = mod.transition(loading, { type: 'RESOLVE', data: [1, 2] }); assert.deepStrictEqual(done, { status: 'success', data: [1, 2], error: null });" },
            { name: 'reject path', code: "const err = mod.transition({ status: 'loading', data: null, error: null }, { type: 'REJECT', error: 'boom' }); assert.deepStrictEqual(err, { status: 'error', data: null, error: 'boom' });" },
            { name: 'RESOLVE while idle is ignored (same reference)', code: "const idle = { status: 'idle', data: null, error: null }; assert.equal(mod.transition(idle, { type: 'RESOLVE', data: 1 }), idle, 'ignored actions must return the SAME object');" },
            { name: 'FETCH while loading is ignored', code: "const loading = { status: 'loading', data: null, error: null }; assert.equal(mod.transition(loading, { type: 'FETCH' }), loading);" },
            { name: 'RESET works from anywhere', code: "assert.deepStrictEqual(mod.transition({ status: 'error', data: null, error: 'x' }, { type: 'RESET' }), { status: 'idle', data: null, error: null });" },
            { name: 'unknown actions are ignored', code: "const s = { status: 'success', data: 1, error: null }; assert.equal(mod.transition(s, { type: 'WHATEVER' }), s);" },
          ],
          nudge: "Handle each action type separately, and for each one ask whether the current status allows that move.",
          hint: 'A switch on action.type; each case checks whether the current status allows the transition.',
          why: "Returning the identical state object for ignored actions is not pedantry — frameworks like Redux and React use reference equality to decide whether anything changed, so an unnecessary copy triggers unnecessary re-renders. Encoding which transitions are legal makes impossible states unrepresentable by construction: RESOLVE can never smuggle data into an idle machine.",
        },
      ],
      (p) =>
        p.fnExercise
          ? fnEx({
              slug: p.slug,
              title: p.title,
              prompt: p.prompt,
              fn: p.fn,
              cases: p.cases,
              difficulty: 2,
              starter: p.starter,
              solution: p.sol,
              hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
              explanation: p.why,
              reviewOf: p.reviewOf,
              skills: ['state-machines', ...(p.vocab || [])],
            })
          : codeEx({
              slug: p.slug,
              title: p.title,
              prompt: p.prompt,
              difficulty: 2,
              starter: p.starter,
              solution: p.sol,
              tests: p.tests,
              hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
              explanation: p.why,
              reviewOf: p.reviewOf,
              skills: ['state-machines', ...(p.vocab || [])],
            })
    ),
    codeEx({
      slug: 'stopwatch-challenge',
      title: 'Challenge: a pure stopwatch',
      prompt: code`
        Build a stopwatch as pure functions over an immutable state \`{ running, startedAt, acc }\`
        (acc = milliseconds accumulated across completed runs). Export:
        - \`createStopwatch()\` → \`{ running: false, startedAt: null, acc: 0 }\`
        - \`start(state, now)\` → running state (startedAt: now); if already running, return the SAME state object
        - \`stop(state, now)\` → stopped state with \`now - startedAt\` added to acc (startedAt: null); if not running, return the SAME state
        - \`elapsed(state, now)\` → total ms: acc, plus \`now - startedAt\` when running. Pure — no mutation anywhere.
      `,
      difficulty: 3,
      starter: code`
        export function createStopwatch() {
          // your code here
        }

        export function start(state, now) {
          // your code here
        }

        export function stop(state, now) {
          // your code here
        }

        export function elapsed(state, now) {
          // your code here
        }
      `,
      solution: code`
        export function createStopwatch() {
          return { running: false, startedAt: null, acc: 0 };
        }

        export function start(state, now) {
          if (state.running) return state;
          return { running: true, startedAt: now, acc: state.acc };
        }

        export function stop(state, now) {
          if (!state.running) return state;
          return { running: false, startedAt: null, acc: state.acc + (now - state.startedAt) };
        }

        export function elapsed(state, now) {
          return state.acc + (state.running ? now - state.startedAt : 0);
        }
      `,
      tests: [
        { name: 'full scenario on an injected timeline', code: "assert.equal(typeof mod.createStopwatch, 'function', 'export createStopwatch'); assert.equal(typeof mod.start, 'function', 'export start'); assert.equal(typeof mod.stop, 'function', 'export stop'); assert.equal(typeof mod.elapsed, 'function', 'export elapsed'); let s = mod.createStopwatch(); s = mod.start(s, 100); assert.equal(mod.elapsed(s, 150), 50); s = mod.stop(s, 200); assert.equal(mod.elapsed(s, 999), 100, 'stopped time does not grow');" },
        { name: 'accumulates across runs', code: 'let s = mod.createStopwatch(); s = mod.start(s, 0); s = mod.stop(s, 100); s = mod.start(s, 600); assert.equal(mod.elapsed(s, 650), 150);' },
        { name: 'double start is a no-op returning the same state', code: 'let s = mod.createStopwatch(); s = mod.start(s, 10); const again = mod.start(s, 99); assert.equal(again, s, "starting a running stopwatch must return the SAME state"); assert.equal(mod.elapsed(again, 20), 10);' },
        { name: 'stop when not running is a no-op', code: 'const s = mod.createStopwatch(); assert.equal(mod.stop(s, 50), s);' },
        { name: 'no mutation of previous states', code: 'const s0 = mod.createStopwatch(); const s1 = mod.start(s0, 100); mod.stop(s1, 200); assert.deepStrictEqual(s0, { running: false, startedAt: null, acc: 0 }); assert.deepStrictEqual(s1, { running: true, startedAt: 100, acc: 0 });' },
        { name: 'elapsed is pure — asking twice changes nothing', code: 'let s = mod.createStopwatch(); s = mod.start(s, 0); assert.equal(mod.elapsed(s, 30), 30); assert.equal(mod.elapsed(s, 30), 30);' },
      ],
      hints: [
        'Every function returns a value; none assigns into the state it received.',
        'start/stop guard first: wrong mode → return the state you were given, unchanged.',
        'elapsed needs no new state at all — it is a pure read combining acc and the live run.',
      ],
      explanation:
        'The stopwatch keeps only two facts — accumulated past time and the current run’s start — and derives everything else on demand with an injected now. Because old states are never mutated, the whole history remains valid: the no-mutation test holds s0 and s1 side by side and both still describe their moments accurately, which is what makes undo, logging, and time-travel debugging possible. This is the reducer architecture of the next lesson’s challenge, and of Redux itself, in miniature.',
      skills: ['state-machines', 'immutability', 'reducers'],
    }),
  ]
);

// ---------- Lesson: collection-utils ----------

const collectionUtilsLesson = lesson(
  'collection-utils',
  'groupBy, zip & Friends from Scratch',
  `
## The utilities under every dashboard

Half of data wrangling is reshaping collections: bucket records by a key, pair two lists up, deduplicate by a field. Libraries ship these as one-liners, but each is a small loop you can own. The anchor is \`groupBy\`:

\`\`\`js
function groupBy(arr, keyFn) {
  const out = {};
  for (const item of arr) {
    const key = keyFn(item);
    if (!(key in out)) out[key] = [];
    out[key].push(item);
  }
  return out;
}

groupBy(['one', 'two', 'three'], (w) => w.length);
// { 3: ['one', 'two'], 5: ['three'] }
\`\`\`

Line by line: \`keyFn\` turns each item into a bucket name; the \`in\` check creates a bucket the first time a key appears; push preserves the original order within each bucket. The result shape — object of arrays — is the contract every consumer relies on.

One subtlety worth tattooing somewhere: **object keys are strings**. Grouping by \`w.length\` produces keys \`'3'\` and \`'5'\`, not numbers. The values in the buckets are untouched; only the keys pass through stringification.

These utilities compose: \`mapValues\` from the composition module over a \`groupBy\` result computes per-group aggregates — which is exactly this lesson's challenge.

### Common mistakes

- \`out[key].push(item)\` without creating the bucket first — TypeError on the first item of every group.
- Expecting \`Object.keys(groupBy(...))\` to give back numbers or respect insertion order for numeric-like keys (JavaScript orders integer-like keys numerically, before other keys).
`,
  [
    quiz({
      slug: 'quiz-groupby-shape',
      prompt: "What does `groupBy(users, (u) => u.role)` return for `users = [{ name: 'a', role: 'admin' }, { name: 'b', role: 'user' }, { name: 'c', role: 'admin' }]`?",
      options: [
        "`{ admin: [a-record, c-record], user: [b-record] }` — each key maps to the ARRAY of matching items",
        'An array of [role, user] pairs',
        '`{ admin: 2, user: 1 }`',
        'A Map with role keys',
      ],
      answer: 0,
      skills: ['fp-utilities'],
      explanation:
        'groupBy buckets WHOLE items under their derived key — every item lands in exactly one bucket, order preserved within it. The count-per-key shape ({ admin: 2 }) is a different utility (countBy, which you built in Functions Deep Dive), derivable from groupBy by taking each bucket’s length.',
    }),
    quiz({
      slug: 'quiz-string-keys',
      prompt: 'After `const groups = groupBy(words, (w) => w.length)`, what is `typeof Object.keys(groups)[0]`?',
      options: [
        "`'string'` — object keys are always strings, even when the key function returned a number",
        "`'number'`, because the key function returned numbers and object keys keep their original type",
        "`'undefined'`",
        'It depends on the word lengths',
      ],
      answer: 0,
      skills: ['fp-utilities'],
      explanation:
        "Plain objects stringify every key: out[3] and out['3'] are the same property. The grouped VALUES keep their real types; only the keys pass through String(). When key identity must stay number-, object-, or NaN-safe, you reach for a Map — for JSON-bound grouping, string keys are usually fine.",
    }),
    outputEx({
      slug: 'output-group-sizes',
      code: code`
        function groupBy(arr, keyFn) {
          const out = {};
          for (const item of arr) {
            const key = keyFn(item);
            if (!(key in out)) out[key] = [];
            out[key].push(item);
          }
          return out;
        }
        const words = ['apple', 'avocado', 'banana', 'cherry', 'blueberry'];
        const byLetter = groupBy(words, (w) => w[0]);
        console.log(JSON.stringify(byLetter.a));
        for (const key of Object.keys(byLetter)) {
          console.log(key + ': ' + byLetter[key].length);
        }
      `,
      difficulty: 2,
      hints: ['Buckets keep insertion order; the keys here are letters a, b, c.'],
      skills: ['fp-utilities'],
      explanation:
        "Grouping by first letter buckets apple and avocado under 'a' (in original order), banana and blueberry under 'b', cherry under 'c'. The loop then prints each bucket's size — the groupBy-then-aggregate pattern this lesson's challenge turns into a reusable function.",
    }),
    ...variants(
      [
        {
          slug: 'group-by',
          vocab: ['data-transformation'],
          reviewOf: 'functional-patterns/fp-utilities/collection-utils/summarize-challenge',
          title: 'groupBy',
          codeExercise: true,
          prompt: 'Export `groupBy(arr, keyFn)` returning an object that maps each key (as produced by `keyFn(item)`) to the array of items with that key, preserving the original order within each group.',
          starter: 'export function groupBy(arr, keyFn) {\n  // your code here\n}\n',
          sol: 'export function groupBy(arr, keyFn) {\n  const out = {};\n  for (const item of arr) {\n    const key = keyFn(item);\n    if (!(key in out)) out[key] = [];\n    out[key].push(item);\n  }\n  return out;\n}',
          tests: [
            { name: 'groups words by length', code: "assert.equal(typeof mod.groupBy, 'function', 'export groupBy'); assert.deepStrictEqual(mod.groupBy(['one', 'two', 'three'], (w) => w.length), { 3: ['one', 'two'], 5: ['three'] });" },
            { name: 'groups records by a field', code: "assert.deepStrictEqual(mod.groupBy([{ t: 'a', v: 1 }, { t: 'b', v: 2 }, { t: 'a', v: 3 }], (r) => r.t), { a: [{ t: 'a', v: 1 }, { t: 'a', v: 3 }], b: [{ t: 'b', v: 2 }] });" },
            { name: 'order within groups is preserved', code: 'const g = mod.groupBy([5, 1, 6, 2], (n) => (n < 4 ? "small" : "big")); assert.deepStrictEqual(g.small, [1, 2]); assert.deepStrictEqual(g.big, [5, 6]);' },
            { name: 'empty input → empty object', code: 'assert.deepStrictEqual(mod.groupBy([], (x) => x), {});' },
          ],
          nudge: "Each key needs an array; create it the first time the key appears, then push items in order.",
          hint: 'Create the bucket with an `in` check before pushing.',
          why: 'The bucket-creation guard is the whole trick: the first item of each group finds no array to push into unless you make one. Everything else is a single ordered pass, which is why groupBy is O(n) and why order within buckets mirrors the input — a property reports and tests quietly rely on.',
        },
        {
          slug: 'index-by',
          vocab: ['data-transformation'],
          title: 'indexBy',
          codeExercise: true,
          prompt: 'Export `indexBy(arr, keyFn)` returning an object mapping each key to the SINGLE item that produced it — when several items share a key, the LAST one wins. Use it to turn a list of records into a lookup table.',
          starter: 'export function indexBy(arr, keyFn) {\n  // your code here\n}\n',
          sol: 'export function indexBy(arr, keyFn) {\n  const out = {};\n  for (const item of arr) {\n    out[keyFn(item)] = item;\n  }\n  return out;\n}',
          tests: [
            { name: 'builds a lookup table', code: "assert.equal(typeof mod.indexBy, 'function', 'export indexBy'); assert.deepStrictEqual(mod.indexBy([{ id: 'a', v: 1 }, { id: 'b', v: 2 }], (r) => r.id), { a: { id: 'a', v: 1 }, b: { id: 'b', v: 2 } });" },
            { name: 'last duplicate wins', code: "assert.deepStrictEqual(mod.indexBy([{ id: 'a', v: 1 }, { id: 'a', v: 9 }], (r) => r.id), { a: { id: 'a', v: 9 } });" },
            { name: 'empty input', code: 'assert.deepStrictEqual(mod.indexBy([], (x) => x), {});' },
          ],
          nudge: "Like groupBy, but each key holds one item, and a later item with the same key replaces the earlier one.",
          hint: 'Like groupBy but assign instead of push — no bucket arrays.',
          why: 'indexBy trades groupBy’s arrays for single slots, converting an O(n) scan-per-lookup list into an O(1) lookup table — the natural shape for "find user by id". Last-wins is a real decision you should make consciously: it means later records silently overwrite earlier ones, which is either deduplication or data loss depending on your data.',
        },
        {
          slug: 'zip',
          vocab: ['data-transformation'],
          title: 'zip',
          fnExercise: true,
          fn: 'zip',
          prompt: 'Export `zip(a, b)` returning an array of `[a[i], b[i]]` pairs, up to the length of the SHORTER array. (You built zipWith in Functions Deep Dive — zip is zipWith with the pairing itself as the combine step.)',
          starter: 'export function zip(a, b) {\n  // your code here\n}\n',
          sol: 'export function zip(a, b) {\n  const len = Math.min(a.length, b.length);\n  const out = [];\n  for (let i = 0; i < len; i++) {\n    out.push([a[i], b[i]]);\n  }\n  return out;\n}',
          cases: [
            { args: [[1, 2, 3], ['a', 'b', 'c']], expect: [[1, 'a'], [2, 'b'], [3, 'c']] },
            { args: [[1, 2, 3], ['a']], expect: [[1, 'a']] },
            { args: [[], [1, 2]], expect: [] },
            { args: [['x'], ['y']], expect: [['x', 'y']] },
          ],
          hint: 'Loop to Math.min of the lengths, pushing two-element arrays.',
          why: 'Zip welds two parallel lists into one list of pairs — the step that turns separate names-and-scores arrays into rows you can map, sort, or destructure. Truncating to the shorter input is the convention across languages because fabricating undefined partners creates subtle downstream bugs.',
        },
        {
          slug: 'unzip',
          vocab: ['data-transformation'],
          title: 'unzip',
          fnExercise: true,
          fn: 'unzip',
          prompt: 'Export `unzip(pairs)` — the inverse of zip: given an array of two-element arrays, return `[firsts, seconds]`. `unzip([[1, "a"], [2, "b"]])` → `[[1, 2], ["a", "b"]]`. An empty input returns `[[], []]`.',
          starter: 'export function unzip(pairs) {\n  // your code here\n}\n',
          sol: 'export function unzip(pairs) {\n  const firsts = [];\n  const seconds = [];\n  for (const [first, second] of pairs) {\n    firsts.push(first);\n    seconds.push(second);\n  }\n  return [firsts, seconds];\n}',
          cases: [
            { args: [[[1, 'a'], [2, 'b']]], expect: [[1, 2], ['a', 'b']] },
            { args: [[]], expect: [[], []] },
            { args: [[[true, 0]]], expect: [[true], [0]] },
          ],
          nudge: "Split each pair into two arrays: one for first elements, one for second.",
          hint: 'Two output arrays; destructure each pair in the loop head.',
          why: 'Unzip runs the pairing in reverse, splitting rows back into columns — handy when one function hands you pairs but the next API wants parallel arrays. The empty case returning [[], []] (not []) keeps the contract stable: consumers can always destructure the result into two arrays.',
        },
        {
          slug: 'unique-by',
          vocab: ['data-transformation'],
          title: 'uniqueBy',
          codeExercise: true,
          prompt: 'Export `uniqueBy(arr, keyFn)` returning a new array keeping only the FIRST item for each distinct key, in original order.',
          starter: 'export function uniqueBy(arr, keyFn) {\n  // your code here\n}\n',
          sol: 'export function uniqueBy(arr, keyFn) {\n  const seen = new Set();\n  const out = [];\n  for (const item of arr) {\n    const key = keyFn(item);\n    if (!seen.has(key)) {\n      seen.add(key);\n      out.push(item);\n    }\n  }\n  return out;\n}',
          tests: [
            { name: 'dedupes case-insensitively', code: "assert.equal(typeof mod.uniqueBy, 'function', 'export uniqueBy'); assert.deepStrictEqual(mod.uniqueBy(['Ada', 'ada', 'Bo'], (s) => s.toLowerCase()), ['Ada', 'Bo']);" },
            { name: 'first occurrence wins', code: "assert.deepStrictEqual(mod.uniqueBy([{ id: 1, v: 'first' }, { id: 1, v: 'second' }], (r) => r.id), [{ id: 1, v: 'first' }]);" },
            { name: 'no duplicates → unchanged copy', code: 'const arr = [1, 2, 3]; const out = mod.uniqueBy(arr, (n) => n); assert.deepStrictEqual(out, [1, 2, 3]); assert.notStrictEqual(out, arr, "must return a NEW array");' },
            { name: 'empty input', code: 'assert.deepStrictEqual(mod.uniqueBy([], (x) => x), []);' },
          ],
          nudge: "Remember the keys already seen; an item is kept only when its key is new.",
          hint: 'A Set of seen keys; push only when the key is new.',
          why: 'A Set makes each duplicate check O(1), so deduplication stays a single pass. Note the contrast with indexBy: uniqueBy keeps the FIRST item per key, indexBy the LAST — both are one policy decision away from each other, and picking the wrong one silently keeps the wrong record.',
        },
        {
          slug: 'invert-obj',
          vocab: ['data-transformation'],
          title: 'invert',
          fnExercise: true,
          fn: 'invert',
          prompt: "Export `invert(obj)` returning a new object with keys and values swapped: `invert({ a: 'x', b: 'y' })` → `{ x: 'a', y: 'b' }`. When two keys share a value, the later key wins.",
          starter: 'export function invert(obj) {\n  // your code here\n}\n',
          sol: 'export function invert(obj) {\n  const out = {};\n  for (const key of Object.keys(obj)) {\n    out[obj[key]] = key;\n  }\n  return out;\n}',
          cases: [
            { args: [{ a: 'x', b: 'y' }], expect: { x: 'a', y: 'b' } },
            { args: [{ a: 'x', b: 'x' }], expect: { x: 'b' } },
            { args: [{}], expect: {} },
            { args: [{ one: 1, two: 2 }], expect: { 1: 'one', 2: 'two' } },
          ],
          hint: 'Loop the keys, writing out[value] = key.',
          why: 'Inverting flips a lookup direction — code→label becomes label→code. Values become keys, so they get stringified (1 becomes "1"), and duplicate values collapse with later-wins semantics. Inversion is only lossless when the original values were unique; knowing when that holds is part of using it.',
        },
      ],
      (p) =>
        p.fnExercise
          ? fnEx({
              slug: p.slug,
              title: p.title,
              prompt: p.prompt,
              fn: p.fn,
              cases: p.cases,
              difficulty: 2,
              starter: p.starter,
              solution: p.sol,
              hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
              explanation: p.why,
              reviewOf: p.reviewOf,
              skills: ['fp-utilities', ...(p.vocab || [])],
            })
          : codeEx({
              slug: p.slug,
              title: p.title,
              prompt: p.prompt,
              difficulty: 2,
              starter: p.starter,
              solution: p.sol,
              tests: p.tests,
              hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
              explanation: p.why,
              reviewOf: p.reviewOf,
              skills: ['fp-utilities', ...(p.vocab || [])],
            })
    ),
    codeEx({
      slug: 'summarize-challenge',
      title: 'Challenge: group-then-aggregate',
      prompt: code`
        Export \`summarize(records, keyFn, aggFn)\`: group the records by \`keyFn\`, then map each group
        through \`aggFn\` (which receives the group's ARRAY of records) and return an object of key → aggregate.
        Example: summarize(sales, (s) => s.category, (group) => group.reduce((sum, s) => sum + s.amount, 0))
        gives total sales per category.
      `,
      difficulty: 3,
      starter: 'export function summarize(records, keyFn, aggFn) {\n  // group, then aggregate each group\n}\n',
      solution: code`
        export function summarize(records, keyFn, aggFn) {
          const groups = {};
          for (const record of records) {
            const key = keyFn(record);
            if (!(key in groups)) groups[key] = [];
            groups[key].push(record);
          }
          const out = {};
          for (const key of Object.keys(groups)) {
            out[key] = aggFn(groups[key]);
          }
          return out;
        }
      `,
      tests: [
        { name: 'totals per category', code: "assert.equal(typeof mod.summarize, 'function', 'export summarize'); const sales = [{ cat: 'tea', amount: 5 }, { cat: 'coffee', amount: 7 }, { cat: 'tea', amount: 3 }]; assert.deepStrictEqual(mod.summarize(sales, (s) => s.cat, (g) => g.reduce((sum, s) => sum + s.amount, 0)), { tea: 8, coffee: 7 });" },
        { name: 'counts per key', code: "assert.deepStrictEqual(mod.summarize(['a', 'bb', 'cc', 'd'], (s) => s.length, (g) => g.length), { 1: 2, 2: 2 });" },
        { name: 'aggFn sees the full group array in order', code: "assert.deepStrictEqual(mod.summarize([{ k: 'x', v: 1 }, { k: 'x', v: 2 }], (r) => r.k, (g) => g.map((r) => r.v).join('-')), { x: '1-2' });" },
        { name: 'empty records → empty object', code: 'assert.deepStrictEqual(mod.summarize([], (r) => r, (g) => g), {});' },
        { name: 'min per group', code: 'assert.deepStrictEqual(mod.summarize([4, 1, 8, 2], (n) => (n < 5 ? "small" : "big"), (g) => Math.min(...g)), { small: 1, big: 8 });' },
      ],
      hints: [
        'Phase 1 is exactly your groupBy; phase 2 is mapValues over the buckets.',
        'aggFn receives the whole group ARRAY — do not pre-reduce it yourself.',
        'Keep the phases separate; fusing them complicates aggregates like join or min.',
      ],
      explanation:
        'summarize is the composition the module has been building toward: groupBy shapes the data, mapValues-style iteration folds each bucket, and the aggregation POLICY arrives as a plain function parameter. That inversion — the caller supplies what "summarize" means (sum, count, join, min) — is what makes one 15-line function cover a whole family of reports. SQL speakers will recognize it precisely: keyFn is GROUP BY, aggFn is the aggregate expression.',
      skills: ['fp-utilities', 'composition', 'data-transformation'],
    }),
  ]
);

// ---------- Lesson: immutable-updates ----------

const immutableUpdatesLesson = lesson(
  'immutable-updates',
  'Immutable Deep Updates',
  `
## Copy the path, share the rest

You know the shallow story from Arrays & Objects: spread copies ONE level, so \`{ ...state }\` still shares every nested object with the original. Deep immutable updates fix this surgically — copy the objects ALONG the updated path, and share everything off the path untouched:

\`\`\`js
function setIn(obj, path, value) {
  if (path.length === 0) return value;
  const [head, ...rest] = path;
  const current = obj[head] === undefined ? {} : obj[head];
  return {
    ...obj,
    [head]: rest.length === 0 ? value : setIn(current, rest, value),
  };
}

const state = { user: { name: 'Ada', address: { city: 'London' } }, theme: 'dark' };
const next = setIn(state, ['user', 'address', 'city'], 'Paris');
next.user.address.city; // 'Paris'
state.user.address.city; // 'London' — original intact
next.theme === state.theme; // true — off-path values are SHARED
\`\`\`

Line by line: each recursion level spreads one object and replaces exactly one key. Three objects get copied here (root, user, address) — \`theme\` and everything else off the path are shared by reference. That is **structural sharing**: cheap copies because most of the structure is reused, and safe sharing because nothing is ever mutated.

Why bother? Reference equality becomes a truthful change signal (React re-renders on it), old states stay valid (undo, logging, time travel), and functions that return fresh data are trivially testable.

### Common mistakes

- \`const copy = { ...state }; copy.user.name = 'X'\` — the spread copied the top level only; that line mutates the ORIGINAL user.
- Deep-cloning everything (\`structuredClone\`) per update: correct but wasteful, and it destroys the shared-reference change signals.
`,
  [
    quiz({
      slug: 'quiz-shallow-spread',
      prompt: code`
        \`\`\`js
        const a = { name: 'Ada', address: { city: 'London' } };
        const b = { ...a };
        b.address.city = 'Paris';
        \`\`\`
        What is \`a.address.city\` now?
      `,
      options: [
        "`'Paris'` — the spread copied only the top level, so a and b share the SAME address object",
        "`'London'` — b is a full copy",
        '`undefined`',
        'It throws, because the spread freezes the nested address object so it can be shared safely between a and b',
      ],
      answer: 0,
      skills: ['immutability'],
      explanation:
        'Spread is shallow: b got a new top-level object whose address property points at the very same nested object as a’s. Mutating through either reference changes the one shared address. Fixing this without copying the world is exactly what path-copying updates like setIn are for.',
    }),
    outputEx({
      slug: 'output-shared-nested',
      code: code`
        const original = { name: 'Ada', scores: { math: 90 } };
        const copy = { ...original, name: 'Bo' };
        copy.scores.math = 50;
        console.log(original.name, original.scores.math);
        console.log(copy.name, copy.scores.math);
        console.log('shared:', original.scores === copy.scores);
      `,
      difficulty: 2,
      hints: ['name was replaced at the copied top level; scores was not — so it is shared.'],
      skills: ['immutability'],
      explanation:
        "The spread created a new top-level object, so the two names differ — but scores was carried over by reference, so writing through copy.scores also changed original.scores. The === check prints true, confirming one shared object behind both. Shallow copy protects one level and silently shares the rest.",
    }),
    ...variants(
      [
        {
          slug: 'set-in',
          title: 'setIn',
          prompt: code`
            Export \`setIn(obj, path, value)\` — an immutable deep set. \`path\` is a non-empty array of keys.
            Return a new object with the value placed at the path, copying ONLY the objects along the path:
            untouched branches must keep the same reference. Missing intermediate objects are created as \`{}\`.
            Never mutate the input.
          `,
          starter: 'export function setIn(obj, path, value) {\n  // recursive: spread one level, replace one key\n}\n',
          sol: 'export function setIn(obj, path, value) {\n  const [head, ...rest] = path;\n  if (rest.length === 0) {\n    return { ...obj, [head]: value };\n  }\n  const current = obj[head] === undefined ? {} : obj[head];\n  return { ...obj, [head]: setIn(current, rest, value) };\n}',
          tests: [
            { name: 'sets a deep value', code: "assert.equal(typeof mod.setIn, 'function', 'export setIn'); const state = { user: { name: 'Ada', address: { city: 'London' } } }; assert.deepStrictEqual(mod.setIn(state, ['user', 'address', 'city'], 'Paris'), { user: { name: 'Ada', address: { city: 'Paris' } } });" },
            { name: 'original is untouched', code: "const state = { user: { address: { city: 'London' } } }; mod.setIn(state, ['user', 'address', 'city'], 'Paris'); assert.equal(state.user.address.city, 'London');" },
            { name: 'off-path branches keep the same reference', code: "const state = { a: { x: 1 }, b: { y: 2 } }; const next = mod.setIn(state, ['a', 'x'], 9); assert.equal(next.b, state.b, 'untouched branch must be SHARED, not copied'); assert.notStrictEqual(next.a, state.a);" },
            { name: 'creates missing intermediates', code: "assert.deepStrictEqual(mod.setIn({}, ['a', 'b'], 1), { a: { b: 1 } });" },
            { name: 'single-key path', code: 'assert.deepStrictEqual(mod.setIn({ a: 1, b: 2 }, ["a"], 9), { a: 9, b: 2 });' },
          ],
          nudge: "Copy only the objects along the path. Everything off the path is shared by reference.",
          hint: 'Destructure [head, ...rest]; base case replaces one key, recursive case spreads and recurses into obj[head].',
          why: 'Each level of recursion does one spread and one key replacement, so the copies made equal the path length — never the size of the state. The shared-reference test is the point of the whole technique: consumers comparing next.b === state.b can trust that b truly did not change, which is how React, memoized selectors, and change detection stay honest.',
        },
        {
          slug: 'update-in',
          title: 'updateIn',
          prompt: 'Export `updateIn(obj, path, fn)` — like setIn, but the new leaf value is `fn(currentValue)`; `fn` receives `undefined` when the path does not exist yet. Copy only along the path; never mutate.',
          starter: 'export function updateIn(obj, path, fn) {\n  // your code here\n}\n',
          sol: 'export function updateIn(obj, path, fn) {\n  const [head, ...rest] = path;\n  if (rest.length === 0) {\n    return { ...obj, [head]: fn(obj[head]) };\n  }\n  const current = obj[head] === undefined ? {} : obj[head];\n  return { ...obj, [head]: updateIn(current, rest, fn) };\n}',
          tests: [
            { name: 'transforms a nested value', code: "assert.equal(typeof mod.updateIn, 'function', 'export updateIn'); assert.deepStrictEqual(mod.updateIn({ stats: { visits: 4 } }, ['stats', 'visits'], (n) => n + 1), { stats: { visits: 5 } });" },
            { name: 'fn receives undefined for a missing leaf', code: "assert.deepStrictEqual(mod.updateIn({}, ['count'], (v) => (v === undefined ? 1 : v + 1)), { count: 1 });" },
            { name: 'original untouched, off-path shared', code: "const state = { stats: { visits: 4 }, user: { name: 'Ada' } }; const next = mod.updateIn(state, ['stats', 'visits'], (n) => n + 1); assert.equal(state.stats.visits, 4); assert.equal(next.user, state.user);" },
          ],
          hint: 'Identical skeleton to setIn — the base case calls fn(obj[head]) instead of using a fixed value.',
          why: 'updateIn is setIn with the value computed FROM the old value, which removes a read-then-write round trip: increment, toggle, append happen in one atomic expression. The undefined-leaf convention lets one call site handle both "initialize" and "update" — the counter test does exactly that.',
        },
        {
          slug: 'set-at',
          title: 'setAt (arrays)',
          prompt: 'Export `setAt(arr, i, value)` returning a NEW array with index `i` replaced by `value`. The original array and its other elements are untouched (unchanged elements keep their references).',
          starter: 'export function setAt(arr, i, value) {\n  // your code here\n}\n',
          sol: 'export function setAt(arr, i, value) {\n  return arr.map((item, index) => (index === i ? value : item));\n}',
          tests: [
            { name: 'replaces one element', code: "assert.equal(typeof mod.setAt, 'function', 'export setAt'); assert.deepStrictEqual(mod.setAt([1, 2, 3], 1, 9), [1, 9, 3]);" },
            { name: 'original unchanged', code: 'const arr = [1, 2, 3]; mod.setAt(arr, 0, 9); assert.deepStrictEqual(arr, [1, 2, 3]);' },
            { name: 'other elements keep their references', code: 'const a = { id: 1 }; const b = { id: 2 }; const out = mod.setAt([a, b], 0, { id: 9 }); assert.equal(out[1], b);' },
          ],
          nudge: "Make a new array where only index i differs; the other elements are the same references.",
          hint: 'map with an index comparison — the FP idiom for "copy with one change".',
          why: 'map produces the fresh array and the ternary swaps exactly one slot; every other element is carried over by reference, preserving change signals for anything memoizing on them. This is the array sibling of the spread-one-level object update.',
        },
        {
          slug: 'insert-at',
          title: 'insertAt',
          prompt: 'Export `insertAt(arr, i, value)` returning a NEW array with `value` inserted at index `i` (existing elements from `i` onward shift right). `insertAt([1, 3], 1, 2)` → `[1, 2, 3]`. Never mutate the input.',
          starter: 'export function insertAt(arr, i, value) {\n  // your code here\n}\n',
          sol: 'export function insertAt(arr, i, value) {\n  return [...arr.slice(0, i), value, ...arr.slice(i)];\n}',
          tests: [
            { name: 'inserts in the middle', code: "assert.equal(typeof mod.insertAt, 'function', 'export insertAt'); assert.deepStrictEqual(mod.insertAt([1, 3], 1, 2), [1, 2, 3]);" },
            { name: 'inserts at the start and end', code: 'assert.deepStrictEqual(mod.insertAt([2, 3], 0, 1), [1, 2, 3]); assert.deepStrictEqual(mod.insertAt([1, 2], 2, 3), [1, 2, 3]);' },
            { name: 'original unchanged', code: 'const arr = [1, 3]; mod.insertAt(arr, 1, 2); assert.deepStrictEqual(arr, [1, 3]);' },
          ],
          hint: 'Two slices around the new value, spread into a fresh array.',
          why: 'slice never mutates, so composing before + value + after builds the answer without touching the input — unlike splice, its mutating cousin and a classic source of shared-state bugs. The start/end insertions fall out naturally because slice clamps empty ranges to [].',
        },
        {
          slug: 'update-where',
          reviewOf: 'functional-patterns/fp-utilities/immutable-updates/todos-reducer-challenge',
          title: 'updateWhere',
          prompt: 'Export `updateWhere(arr, pred, fn)` returning a NEW array where each item matching `pred` is replaced by `fn(item)` and every other item is passed through by reference. `fn` should return a new item, not mutate the old one.',
          starter: 'export function updateWhere(arr, pred, fn) {\n  // your code here\n}\n',
          sol: 'export function updateWhere(arr, pred, fn) {\n  return arr.map((item) => (pred(item) ? fn(item) : item));\n}',
          tests: [
            { name: 'updates matching items', code: "assert.equal(typeof mod.updateWhere, 'function', 'export updateWhere'); const todos = [{ id: 1, done: false }, { id: 2, done: false }]; assert.deepStrictEqual(mod.updateWhere(todos, (t) => t.id === 1, (t) => ({ ...t, done: true })), [{ id: 1, done: true }, { id: 2, done: false }]);" },
            { name: 'non-matching items keep their references', code: 'const a = { id: 1 }; const b = { id: 2 }; const out = mod.updateWhere([a, b], (t) => t.id === 1, (t) => ({ ...t })); assert.equal(out[1], b, "untouched items must be the same objects");' },
            { name: 'original array and items unmutated', code: 'const todos = [{ id: 1, done: false }]; mod.updateWhere(todos, (t) => t.id === 1, (t) => ({ ...t, done: true })); assert.equal(todos[0].done, false);' },
            { name: 'no matches → equal contents', code: 'assert.deepStrictEqual(mod.updateWhere([1, 2], (n) => n > 10, (n) => n * 100), [1, 2]);' },
          ],
          nudge: "Map over the array: matching items go through fn, the others are returned as they are.",
          hint: 'map + ternary again; the caller’s fn does the item-level copying.',
          why: 'updateWhere is the list-of-records update: change the matching rows, pass the rest through untouched. The division of labor matters — updateWhere handles WHICH items change, fn handles HOW, and both stay immutable. This exact shape appears in every reducer that toggles one todo.',
        },
        {
          slug: 'deep-merge',
          vocab: ['recursion'],
          title: 'deepMerge',
          prompt: code`
            Export \`deepMerge(a, b)\` returning a new object: keys from both, and when BOTH values are plain
            objects (not arrays, not null) merge them recursively; otherwise b's value wins. Arrays are
            replaced wholesale, not merged. Never mutate either input.
          `,
          starter: 'export function deepMerge(a, b) {\n  // your code here\n}\n',
          sol: 'function isPlainObject(v) {\n  return v !== null && typeof v === \'object\' && !Array.isArray(v);\n}\n\nexport function deepMerge(a, b) {\n  const out = { ...a };\n  for (const key of Object.keys(b)) {\n    if (isPlainObject(out[key]) && isPlainObject(b[key])) {\n      out[key] = deepMerge(out[key], b[key]);\n    } else {\n      out[key] = b[key];\n    }\n  }\n  return out;\n}',
          tests: [
            { name: 'merges nested objects', code: "assert.equal(typeof mod.deepMerge, 'function', 'export deepMerge'); assert.deepStrictEqual(mod.deepMerge({ ui: { theme: 'dark', size: 12 } }, { ui: { size: 14 } }), { ui: { theme: 'dark', size: 14 } });" },
            { name: 'b wins scalar conflicts; new keys added', code: 'assert.deepStrictEqual(mod.deepMerge({ a: 1, b: 2 }, { b: 9, c: 3 }), { a: 1, b: 9, c: 3 });' },
            { name: 'arrays are replaced, not merged', code: 'assert.deepStrictEqual(mod.deepMerge({ tags: [1, 2, 3] }, { tags: [9] }), { tags: [9] });' },
            { name: 'null overwrites an object', code: 'assert.deepStrictEqual(mod.deepMerge({ x: { y: 1 } }, { x: null }), { x: null });' },
            { name: 'neither input mutated', code: "const a = { ui: { theme: 'dark' } }; const b = { ui: { size: 14 } }; mod.deepMerge(a, b); assert.deepStrictEqual(a, { ui: { theme: 'dark' } }); assert.deepStrictEqual(b, { ui: { size: 14 } });" },
          ],
          nudge: "Merge recursively only when both values are plain objects. Arrays and everything else: b's value replaces a's.",
          hint: 'Start from { ...a }; per key of b, recurse only when BOTH sides pass a plain-object check.',
          why: 'The plain-object check is where deep merges live or die: arrays, null, and class instances must NOT be recursed into (typeof null is "object" — the classic trap), so the guard handles them by replacement. This both-sides-are-objects rule is how config systems layer defaults under user settings without user arrays being mangled.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          title: p.title,
          prompt: p.prompt,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          tests: p.tests,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
          reviewOf: p.reviewOf,
          skills: ['immutability', ...(p.vocab || [])],
        })
    ),
    codeEx({
      slug: 'todos-reducer-challenge',
      title: 'Challenge: an immutable reducer',
      prompt: code`
        Export \`todosReducer(state, action)\` where state is \`{ todos }\` (an array of \`{ id, text, done }\`):
        - \`{ type: 'add', id, text }\` → append \`{ id, text, done: false }\`;
        - \`{ type: 'toggle', id }\` → flip \`done\` on the matching todo only; other todos keep their references;
        - \`{ type: 'remove', id }\` → drop the matching todo;
        - any other action → return the SAME state object (===).
        Never mutate the incoming state or its todos.
      `,
      difficulty: 3,
      starter: 'export function todosReducer(state, action) {\n  // switch on action.type, build new state immutably\n}\n',
      solution: code`
        export function todosReducer(state, action) {
          switch (action.type) {
            case 'add':
              return { ...state, todos: [...state.todos, { id: action.id, text: action.text, done: false }] };
            case 'toggle':
              return { ...state, todos: state.todos.map((t) => (t.id === action.id ? { ...t, done: !t.done } : t)) };
            case 'remove':
              return { ...state, todos: state.todos.filter((t) => t.id !== action.id) };
            default:
              return state;
          }
        }
      `,
      tests: [
        { name: 'add appends an undone todo', code: "assert.equal(typeof mod.todosReducer, 'function', 'export todosReducer'); const s = { todos: [] }; assert.deepStrictEqual(mod.todosReducer(s, { type: 'add', id: 1, text: 'learn' }), { todos: [{ id: 1, text: 'learn', done: false }] });" },
        { name: 'toggle flips only the target', code: "const s = { todos: [{ id: 1, text: 'a', done: false }, { id: 2, text: 'b', done: false }] }; const next = mod.todosReducer(s, { type: 'toggle', id: 1 }); assert.equal(next.todos[0].done, true); assert.equal(next.todos[1].done, false);" },
        { name: 'untouched todos keep their references', code: "const s = { todos: [{ id: 1, text: 'a', done: false }, { id: 2, text: 'b', done: false }] }; const next = mod.todosReducer(s, { type: 'toggle', id: 1 }); assert.equal(next.todos[1], s.todos[1], 'non-matching todos must be the same objects');" },
        { name: 'remove drops the target', code: "const s = { todos: [{ id: 1, text: 'a', done: false }, { id: 2, text: 'b', done: false }] }; assert.deepStrictEqual(mod.todosReducer(s, { type: 'remove', id: 1 }), { todos: [{ id: 2, text: 'b', done: false }] });" },
        { name: 'unknown action returns the SAME state', code: "const s = { todos: [] }; assert.equal(mod.todosReducer(s, { type: 'nonsense' }), s);" },
        { name: 'no mutation anywhere', code: "const s = { todos: [{ id: 1, text: 'a', done: false }] }; mod.todosReducer(s, { type: 'toggle', id: 1 }); mod.todosReducer(s, { type: 'remove', id: 1 }); mod.todosReducer(s, { type: 'add', id: 2, text: 'b' }); assert.deepStrictEqual(s, { todos: [{ id: 1, text: 'a', done: false }] }, 'the original state must survive every action untouched');" },
      ],
      hints: [
        'Each case is one of this lesson’s drills: add is an immutable append, toggle is updateWhere, remove is filter.',
        'Spread the state AND build a new todos array — two levels, two copies.',
        'The default case returns state itself, not a copy — unchanged means the same reference.',
      ],
      explanation:
        'A reducer is the module’s patterns assembled: pure function, injected inputs (state and action), immutable updates with structural sharing, and reference equality as the change signal. The two identity tests encode the real contract — unchanged todos keep their references so memoized list items skip re-rendering, and an unknown action returns the very same state so subscribers know nothing happened. Write this fluently and Redux reducers, useReducer hooks, and event-sourced aggregates are all the same muscle.',
      skills: ['immutability', 'state-machines', 'reducers'],
    }),
  ]
);

export default module_('fp-utilities', 'Practical FP Utilities', [
  memoizationLesson,
  timeStateMachinesLesson,
  collectionUtilsLesson,
  immutableUpdatesLesson,
  systemsView,
]);
