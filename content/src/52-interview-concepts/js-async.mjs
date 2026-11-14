import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, writtenEx, code } from '../_lib.mjs';
import { drill, tested, ref, FAKE_TIMERS, DELAY } from './_kit.mjs';

const M = 'js-async';

// ---------------------------------------------------------------- Lesson 1

const coreJs = lesson('core-js', 'Core JavaScript Questions', `
## What interviewers are really checking

Front-end and full-stack interviews almost always open with JavaScript fundamentals. The questions sound like trivia ("what is a closure?", "how does \`this\` work?"), but the interviewer is listening for two things: a **precise one-sentence definition**, and a **small example** that proves you can use the idea. After that comes an "implement it" task, such as \`curry\`, \`memoize\`, \`flatten\`, or \`deepEqual\`, that uses the same idea in code.

A good answer has a shape you can practice:

1. **Define** it in one sentence.
2. **Show** a three-line example.
3. **Name a pitfall** or a real use.

### Worked example: "What is a closure?"

\`\`\`js
function makeCounter() {
  let count = 0;            // lives in makeCounter's scope
  return () => ++count;     // the arrow keeps a reference to that scope
}
const next = makeCounter();
next(); // 1
next(); // 2
\`\`\`

- Line 2 creates \`count\` inside \`makeCounter\`.
- Line 3 returns a function. That function remembers the scope it was created in, so it can still read and write \`count\` after \`makeCounter\` has returned.
- Each call to \`makeCounter()\` creates a fresh scope, so two counters never share a count.

Spoken answer: "A closure is a function plus the variables from the scope where it was defined. I use them for private state, like this counter, and for factories such as \`memoize\`, where the cache lives in the closure."

### The usual topics

- **Scope and hoisting**: \`var\` is function-scoped and hoisted as \`undefined\`; \`let\`/\`const\` are block-scoped and sit in the temporal dead zone until declared.
- **\`this\`**: decided by *how a function is called* (method call, plain call, \`new\`, \`call/apply/bind\`). Arrow functions have no own \`this\`; they use the surrounding one.
- **Prototypes**: objects delegate missing property lookups up the prototype chain. \`class\` is syntax over this.
- **Equality**: \`===\` compares without coercion; objects compare by reference, which is why \`deepEqual\` is a classic exercise.

### Common mistakes

- Reciting a definition with no example. The example is what proves understanding.
- Saying "arrow functions bind \`this\`". They do the opposite: they never get their own \`this\`.
- Writing \`memoize\` with a cache outside the function, so every memoized function shares one cache.
- Forgetting that \`typeof null === 'object'\` and that arrays are objects when writing recursive comparisons.
`, [
  flashcard({
    slug: 'card-this-rules', title: 'How this is decided',
    front: 'In a regular (non-arrow) function, what decides the value of `this`?',
    back: 'The **call site**: `obj.fn()` sets `this` to `obj`; a plain `fn()` gives `undefined` in strict mode; `new Fn()` gives the new object; `fn.call(x)` / `bind(x)` set it to `x`. Arrow functions ignore all of this and use the enclosing `this`.',
    explanation: 'Interviewers often follow up with "what happens when you pass `obj.method` as a callback?" The method loses its `this` because it is then called as a plain function.',
  }),
  flashcard({
    slug: 'card-prototype-chain', title: 'Prototype lookup',
    front: 'What happens when you read `obj.x` and `obj` has no own property `x`?',
    back: 'JavaScript looks at `obj`\'s prototype, then that object\'s prototype, and so on until it finds `x` or reaches `null`, in which case the result is `undefined`.',
    explanation: 'This delegation is how methods defined on a class are shared by every instance without being copied onto each one.',
  }),
  quiz({
    slug: 'quiz-var-loop', title: 'var in a loop',
    prompt: 'What does this print?\n\n```js\nconst fns = [];\nfor (var i = 0; i < 3; i++) fns.push(() => i);\nconsole.log(fns.map((f) => f()).join(","));\n```',
    options: ['3,3,3', '0,1,2', '0,0,0', 'undefined,undefined,undefined'],
    answer: '3,3,3',
    hints: ['How many `i` variables does a `var` loop create?'],
    explanation: '`var` creates one function-scoped `i` shared by every closure. By the time the functions run, the loop has finished and `i` is 3. With `let`, each iteration gets its own binding and the output is `0,1,2`.',
    skills: ['closures'],
  }),
  outputEx({
    slug: 'output-this-callback', title: 'Losing this',
    code: code`
      'use strict';
      const counter = {
        count: 10,
        regular() { return this === undefined ? 'lost' : this.count; },
        arrowInside() { return [1].map(() => this.count)[0]; },
      };
      const detached = counter.regular;
      console.log(counter.regular());
      console.log(detached());
      console.log(counter.arrowInside());
      console.log(detached.call({ count: 99 }));
    `,
    hints: ['`this` is decided by how the function is called, not where it was defined.'],
    explanation: '`counter.regular()` is a method call, so `this` is `counter` (10). `detached()` is a plain call in strict mode, so `this` is `undefined` ("lost"). The arrow inside `arrowInside` borrows the method\'s `this` (10), and `call` sets `this` explicitly (99).',
  }),
  matchEx({
    slug: 'match-js-terms', title: 'Core terms',
    pairs: [
      ['Closure', 'A function that keeps access to the scope it was created in'],
      ['Hoisting', 'Declarations are processed before the code in their scope runs'],
      ['Temporal dead zone', 'A let or const exists but throws if read before its declaration'],
      ['Prototype chain', 'Missing properties are looked up on linked parent objects'],
      ['Pure function', 'Same inputs give the same output with no side effects'],
      ['Higher-order function', 'Takes a function as an argument or returns one'],
    ],
    hints: ['Start with the ones you can define in a sentence.'],
    explanation: 'These six terms come up in nearly every JavaScript screen. Being able to give each a one-line definition, then an example, is the baseline interviewers check before moving to code.',
  }),
  stepsEx({
    slug: 'worked-curry', title: 'Implementing curry',
    prompt: 'An interviewer asks: "Write `curry(fn)` so `curry(add3)(1)(2)(3)` and `curry(add3)(1, 2)(3)` both return 6." Work through it.',
    steps: [
      { text: 'First, clarify. How many arguments does `fn` need? We can read `fn.length`, the number of declared parameters. For `add3 = (a, b, c) => a + b + c`, that is 3.',
        question: 'What should the curried function do when it has received fewer than 3 arguments so far?',
        options: ['Call `fn` now with the arguments it has so far', 'Return a function that waits for the rest', 'Throw an error about the missing arguments'], answer: 1 },
      { text: 'It returns another function that remembers the arguments collected so far. That memory is a closure. Each call adds its arguments to the collected list.',
        question: 'When should it finally call `fn`?',
        options: ['When the count reaches `fn.length`', 'After exactly three calls, whatever the arity', 'When it is finally called with no arguments'], answer: 0 },
      { text: 'Compare the number of collected arguments with `fn.length`. Counting arguments, not calls, is what makes `(1, 2)(3)` work as well as `(1)(2)(3)`.',
        question: 'Which structure fits best?',
        options: ['A loop that runs `fn.length` times, collecting each argument', 'A recursive helper that carries the collected arguments', 'A module-level array that stores every argument'], answer: 1 },
      { text: 'Final version:\n\n```js\nfunction curry(fn) {\n  const collect = (args) => (...more) => {\n    const all = [...args, ...more];\n    return all.length >= fn.length ? fn(...all) : collect(all);\n  };\n  return collect([]);\n}\n```\n\nEach call builds a new `all` array, so partial applications can be reused safely: `const add1 = curried(1)` works for many later calls.' },
    ],
    hints: ['Think about what the function must remember between calls.'],
    explanation: 'Curry is a closure exercise in disguise: each returned function holds the arguments collected so far. Building a new array per call (instead of pushing into a shared one) is the detail that separates a correct answer from a buggy one.',
    skills: ['closures', 'higher-order-functions'],
  }),
  tested({
    slug: 'curry', title: 'curry',
    prompt: 'Export `curry(fn)`. The curried function accepts arguments in any grouping, collects them, and calls `fn` once it has at least `fn.length` arguments. Partial applications must be reusable: `const add1 = curry(add3)(1)` can be called many times with different later arguments.',
    fn: 'curry', params: 'fn',
    sol: code`
      export function curry(fn) {
        const collect = (args) => (...more) => {
          const all = [...args, ...more];
          return all.length >= fn.length ? fn(...all) : collect(all);
        };
        return collect([]);
      }`,
    tests: [
      ['one argument at a time', `const add3 = (a, b, c) => a + b + c; assert.equal(mod.curry(add3)(1)(2)(3), 6);`],
      ['mixed groupings', `const add3 = (a, b, c) => a * 100 + b * 10 + c; const c = mod.curry(add3); assert.equal(c(1, 2)(3), 123); assert.equal(c(1)(2, 3), 123); assert.equal(c(1, 2, 3), 123);`],
      ['partial applications are reusable', `const add3 = (a, b, c) => a + b + c; const add1 = mod.curry(add3)(1); assert.equal(add1(2)(3), 6); assert.equal(add1(10)(20), 31); assert.equal(add1(2, 2), 5);`],
      ['zero-arity functions run immediately', `let calls = 0; const f = mod.curry(() => ++calls); assert.equal(f(), 1);`],
    ],
    hints: ['Compare the number of collected arguments with `fn.length`.', 'Return a new function that closes over the arguments collected so far.', 'Build a fresh array on each call so reused partials do not share state.'],
    why: 'The closure over `args` is the whole trick. Creating a fresh array per call means a partial like `add1` never remembers arguments from an earlier use, which is the bug most first attempts have when they push into one shared array.',
    skills: ['closures', 'higher-order-functions'],
  }),
  tested({
    slug: 'memoize', title: 'memoize with a key resolver',
    prompt: 'Export `memoize(fn, resolver)`. It returns a function that caches results by key. The key is `resolver(...args)` when a resolver is given, otherwise `JSON.stringify(args)`. Expose the cache as `memoized.cache`, a `Map`. Preserve `this` when calling `fn`.',
    fn: 'memoize', params: 'fn, resolver',
    sol: code`
      export function memoize(fn, resolver) {
        const cache = new Map();
        function memoized(...args) {
          const key = resolver ? resolver(...args) : JSON.stringify(args);
          if (cache.has(key)) return cache.get(key);
          const value = fn.apply(this, args);
          cache.set(key, value);
          return value;
        }
        memoized.cache = cache;
        return memoized;
      }`,
    tests: [
      ['caches by all arguments', `let calls = 0; const add = mod.memoize((a, b) => { calls++; return a + b; }); assert.equal(add(1, 2), 3); assert.equal(add(1, 2), 3); assert.equal(add(1, 3), 4); assert.equal(calls, 2);`],
      ['undefined results are cached too', `let calls = 0; const f = mod.memoize(() => { calls++; return undefined; }); f(1); f(1); assert.equal(calls, 1);`],
      ['a resolver chooses the key', `let calls = 0; const f = mod.memoize((user) => { calls++; return user.name.toUpperCase(); }, (user) => user.id); assert.equal(f({ id: 1, name: 'ada' }), 'ADA'); assert.equal(f({ id: 1, name: 'other' }), 'ADA'); assert.equal(calls, 1); assert.ok(f.cache instanceof Map); assert.equal(f.cache.get(1), 'ADA');`],
      ['this is preserved', `const obj = { base: 10, add: null }; obj.add = mod.memoize(function (n) { return this.base + n; }); assert.equal(obj.add(5), 15);`],
      ['each memoized function has its own cache', `const a = mod.memoize((n) => n * 2); const b = mod.memoize((n) => n * 3); assert.equal(a(2), 4); assert.equal(b(2), 6);`],
    ],
    hints: ['Check `cache.has(key)` rather than the truthiness of the cached value.', 'Use a regular `function` (not an arrow) so `this` can be forwarded with `apply`.'],
    why: 'Checking `has` instead of `get(...) !== undefined` caches falsy and undefined results correctly. The cache is created inside `memoize`, so every memoized function gets its own. The resolver matters in interviews because the default key is a design decision: lodash, for example, keys on the first argument only.',
    skills: ['memoization', 'closures'],
  }),
  tested({
    slug: 'flatten-depth', title: 'flatten to a depth',
    prompt: 'Export `flatten(arr, depth = Infinity)`, which flattens nested arrays up to `depth` levels and returns a new array. Do not use `Array.prototype.flat` (the tests disable it). `depth` of 0 returns a shallow copy.',
    fn: 'flatten', params: 'arr, depth = Infinity',
    pre: `const realFlat = Array.prototype.flat; const noFlat = (f) => { Array.prototype.flat = () => { throw new Error('do not use .flat'); }; try { return f(); } finally { Array.prototype.flat = realFlat; } };`,
    sol: code`
      export function flatten(arr, depth = Infinity) {
        const out = [];
        for (const item of arr) {
          if (Array.isArray(item) && depth > 0) out.push(...flatten(item, depth - 1));
          else out.push(item);
        }
        return out;
      }`,
    tests: [
      ['fully flattens by default', `assert.deepStrictEqual(noFlat(() => mod.flatten([1, [2, [3, [4]], 5]])), [1, 2, 3, 4, 5]);`],
      ['respects depth', `assert.deepStrictEqual(noFlat(() => mod.flatten([1, [2, [3, [4]]]], 1)), [1, 2, [3, [4]]]); assert.deepStrictEqual(noFlat(() => mod.flatten([1, [2, [3, [4]]]], 2)), [1, 2, 3, [4]]);`],
      ['depth 0 is a shallow copy', `const input = [1, [2]]; const out = noFlat(() => mod.flatten(input, 0)); assert.deepStrictEqual(out, [1, [2]]); assert.notStrictEqual(out, input);`],
      ['keeps non-array values, including objects', `assert.deepStrictEqual(noFlat(() => mod.flatten([[{ a: 1 }], 'xy', [[null]]])), [{ a: 1 }, 'xy', null]);`],
    ],
    hints: ['Recurse on array items with `depth - 1`.', 'Stop recursing when `depth` reaches 0 and push the item as-is.'],
    why: 'Each recursive call peels one level and lowers the depth budget, so the recursion stops exactly where the caller asked. `Infinity - 1` is still `Infinity`, which makes the default "flatten everything" fall out for free.',
    skills: ['recursion'],
  }),
  spotEx({
    slug: 'spot-once', title: 'once runs twice',
    prompt: '`const init = once(setup)` should run `setup` the first time and return the cached result afterwards. But when `setup` returns `0`, every call runs `setup` again. Click the buggy line.',
    code: code`
      function once(fn) {
        let result;
        return function (...args) {
          if (!result) {
            result = fn.apply(this, args);
          }
          return result;
        };
      }`,
    bugLines: [4],
    hints: ['Which return values are falsy?'],
    explanation: 'The guard tests the result\'s truthiness, so a falsy result such as `0`, `""`, or `undefined` looks like "not called yet". Track a separate `called` boolean instead and set it before calling `fn`.',
    skills: ['debugging', 'closures'],
  }),
  tested({
    slug: 'deep-equal', title: 'Challenge: deepEqual with dates and cycles', difficulty: 3,
    prompt: [
      'Export `deepEqual(a, b)`:',
      '- Primitives are equal with `===`, except that `NaN` equals `NaN`.',
      '- Two `Date`s are equal when their times are equal.',
      '- Two arrays are equal when they have the same length and equal elements. An array never equals a non-array.',
      '- Two plain objects are equal when they have the same own enumerable keys and equal values for each key.',
      '- It must not loop forever on circular structures: if you are already comparing the same pair `(a, b)` further up the recursion, treat that pair as equal.',
    ].join('\n'),
    fn: 'deepEqual', params: 'a, b',
    sol: code`
      export function deepEqual(a, b, seen = new Map()) {
        if (a === b) return true;
        if (typeof a === 'number' && typeof b === 'number') return Number.isNaN(a) && Number.isNaN(b);
        if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
        if (a instanceof Date || b instanceof Date) return a instanceof Date && b instanceof Date && a.getTime() === b.getTime();
        if (Array.isArray(a) !== Array.isArray(b)) return false;
        if (seen.get(a)?.has(b)) return true;
        if (!seen.has(a)) seen.set(a, new Set());
        seen.get(a).add(b);
        const ka = Object.keys(a);
        const kb = Object.keys(b);
        if (ka.length !== kb.length) return false;
        return ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && deepEqual(a[k], b[k], seen));
      }`,
    tests: [
      ['nested objects and arrays', `assert.equal(mod.deepEqual({ a: [1, { b: 2 }], c: 'x' }, { c: 'x', a: [1, { b: 2 }] }), true); assert.equal(mod.deepEqual({ a: [1, { b: 2 }] }, { a: [1, { b: 3 }] }), false);`],
      ['key counts and undefined values', `assert.equal(mod.deepEqual({ a: 1 }, { a: 1, b: undefined }), false); assert.equal(mod.deepEqual({ a: undefined }, { b: undefined }), false);`],
      ['NaN, null and types', `assert.equal(mod.deepEqual(NaN, NaN), true); assert.equal(mod.deepEqual(null, {}), false); assert.equal(mod.deepEqual(1, '1'), false); assert.equal(mod.deepEqual([], {}), false); assert.equal(mod.deepEqual({ 0: 'a', length: 1 }, ['a']), false);`],
      ['dates compare by time', `assert.equal(mod.deepEqual(new Date(5), new Date(5)), true); assert.equal(mod.deepEqual(new Date(5), new Date(6)), false); assert.equal(mod.deepEqual(new Date(0), {}), false);`],
      ['circular structures terminate', `const a = { name: 'a' }; a.self = a; const b = { name: 'a' }; b.self = b; assert.equal(mod.deepEqual(a, b), true); const c = { name: 'c' }; c.self = c; assert.equal(mod.deepEqual(a, c), false);`],
    ],
    hints: ['Handle the cheap cases first: `===`, NaN, null, and non-objects.', 'Arrays and plain objects can share one key-by-key loop once you check `Array.isArray` on both.', 'Track pairs in progress with a `Map` from `a` to a `Set` of `b` values.'],
    why: 'The order of checks matters: primitives and `null` exit early, dates need their own comparison because they have no own keys, and the array check stops `{0: "a", length: 1}` from matching `["a"]`. Recording the pair before recursing means a cycle meets an "in progress" pair and stops instead of overflowing the stack.',
    skills: ['recursion'],
  }),
  drill({
    slug: 'diff-paths', title: 'List the paths that differ',
    prompt: 'Export `diffPaths(a, b)` for two plain objects (values may be nested objects, arrays, or primitives). Return the sorted list of dotted paths where they differ. Recurse when both sides are objects of the same kind (both arrays or both plain objects). A key present on only one side is a differing path. Array indexes appear as path segments, as in `"tags.1"`.',
    fn: 'diffPaths', params: 'a, b',
    sol: code`
      export function diffPaths(a, b, prefix = '') {
        const out = [];
        const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
        for (const k of keys) {
          const path = prefix ? prefix + '.' + k : k;
          const x = a[k];
          const y = b[k];
          const bothObjects = x && y && typeof x === 'object' && typeof y === 'object' && Array.isArray(x) === Array.isArray(y);
          if (!(k in a) || !(k in b)) out.push(path);
          else if (bothObjects) out.push(...diffPaths(x, y, path));
          else if (x !== y) out.push(path);
        }
        return prefix ? out : out.sort();
      }`,
    cases: [
      [[{ x: 1, y: { z: 2, w: [1, 2] } }, { x: 1, y: { z: 3, w: [1, 5] }, k: 0 }], ['k', 'y.w.1', 'y.z']],
      [[{ a: 1, b: { c: [1, 2] } }, { a: 1, b: { c: [1, 2] } }], []],
      [[{ list: [1, 2, 3] }, { list: [1, 2] }], ['list.2']],
      [[{ v: [1] }, { v: { 0: 1 } }], ['v']],
      [[{ n: null }, { n: {} }], ['n']],
      [[{ deep: { a: { b: { c: 1 } } } }, { deep: { a: { b: { c: 2, d: 1 } } } }], ['deep.a.b.c', 'deep.a.b.d']],
    ],
    hints: ['Walk the union of both key sets.', 'Only recurse when both values are non-null objects of the same kind.'],
    why: 'This is the same structural recursion as `deepEqual`, but it collects every difference instead of stopping at the first. Interviewers like it as a follow-up because it tests whether you understand the recursion or memorized one function. Treating an array versus an object as a single differing path keeps the output meaningful.',
    skills: ['recursion', 'data-transformation'],
    reviewOf: ref(M, 'core-js', 'deep-equal'),
  }),
  writtenEx({
    slug: 'explain-closures', title: 'Explain closures to an interviewer', difficulty: 2,
    prompt: 'An interviewer asks: "What is a closure, and where have you actually used one?" Write the answer you would give out loud: a definition, a short code example, and one real use plus one pitfall.',
    starter: 'Definition:\n\nExample:\n\nReal use:\n\nPitfall:\n',
    solution: 'A closure is a function bundled with the variables of the scope where it was created, so it can keep reading and updating them after that outer function has returned.\n\nExample:\n\nfunction makeCounter() {\n  let count = 0;\n  return () => ++count;\n}\nconst next = makeCounter();\nnext(); // 1\nnext(); // 2\n\nEach call to makeCounter creates a new scope, so separate counters do not share state.\n\nReal use: memoize keeps its cache in a closure so only the memoized function can see it; debounce keeps its pending timer id in a closure; React hooks and event handlers close over props and state.\n\nPitfall: stale closures. A callback created once keeps the values from when it was created, for example a setInterval in a React effect that always sees the first render\'s count. Another classic is var in a loop, where every closure shares one variable.',
    rubric: [
      { id: 'definition', label: 'Defines a closure as a function plus access to the variables of the scope it was created in, still usable after the outer function returns.' },
      { id: 'example', label: 'Gives a small working code example such as a counter factory.' },
      { id: 'real-use', label: 'Names a real use (private state, memoize cache, debounce timer, event handlers or hooks).' },
      { id: 'pitfall', label: 'Names a concrete pitfall such as stale closures or a shared var in a loop.' },
    ],
    hints: ['Use the define, show, apply structure from the lesson.'],
    explanation: 'Interviewers grade this answer on precision and evidence. A definition alone sounds memorized; an example plus a real use and a pitfall shows you have debugged closures in practice.',
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const asyncLesson = lesson('async', 'Async, Promises & the Event Loop', `
## The event loop in one picture

JavaScript runs your code on **one thread**. When something asynchronous finishes (a timer, a network response, a resolved promise), its callback waits in a queue until the current code has finished. There are two queues that matter in interviews:

- the **microtask queue**: promise callbacks (\`.then\`, \`await\` continuations, \`queueMicrotask\`);
- the **task (macrotask) queue**: \`setTimeout\`, \`setInterval\`, I/O callbacks.

After each task, the engine drains **all** microtasks before taking the next task. That rule explains almost every "what order does this print?" question.

### Worked example

\`\`\`js
console.log('A');
setTimeout(() => console.log('B'), 0);
Promise.resolve().then(() => console.log('C'));
console.log('D');
\`\`\`

1. \`A\` prints: synchronous code runs first.
2. The timer callback is queued as a task, even with 0 ms.
3. The \`.then\` callback is queued as a microtask.
4. \`D\` prints: still synchronous.
5. The script (the current task) ends. Microtasks drain first: \`C\`.
6. Then the next task: \`B\`. Output: **A D C B**.

### Implement-it classics

Interviews then ask you to build the tools you use every day: \`Promise.all\`, \`Promise.allSettled\`, \`debounce\`, \`throttle\`, and a **concurrency pool** that runs at most N tasks at once. The patterns repeat:

- **Preserve order by index**, not by finish time: \`results[i] = value\`.
- **Count what is left** to know when you are done; handle the empty input up front.
- For timing utilities, keep the timer id or last-run time in a **closure**. In this course the tests pass fake timers or a fake clock, so time is deterministic. In real code you would use the global \`setTimeout\` and \`Date.now\`.

### Common mistakes

- Thinking \`setTimeout(fn, 0)\` runs "immediately". It runs after the current code and all microtasks.
- Pushing results as promises settle, which scrambles their order.
- Forgetting that \`await\` inside a \`for\` loop runs requests one at a time, while \`map\` plus \`Promise.all\` runs them in parallel.
- Mixing up debounce (wait for quiet, run once at the end) and throttle (run at most once per interval).
`, [
  flashcard({
    slug: 'card-micro-vs-macro', title: 'Microtasks vs tasks',
    front: 'After a task (such as a timer callback) finishes, what does the event loop do before running the next task?',
    back: 'It drains the **entire microtask queue**: every pending promise callback, including microtasks queued by other microtasks. Only then does it take the next task.',
    explanation: 'This is why a resolved promise\'s `.then` always runs before a `setTimeout(fn, 0)` queued at the same moment.',
  }),
  flashcard({
    slug: 'card-debounce-throttle', title: 'Debounce vs throttle',
    front: 'What is the difference between debounce and throttle?',
    back: '**Debounce** waits until calls stop for `wait` ms, then runs once (search-as-you-type). **Throttle** runs at most once per `wait` ms while calls keep coming (scroll or resize handlers).',
    explanation: 'Pick debounce when only the final value matters, and throttle when you want regular updates during continuous activity.',
  }),
  outputEx({
    slug: 'output-event-loop', title: 'Event loop order',
    code: code`
      console.log('1 sync');
      setTimeout(() => console.log('2 timeout'), 0);
      Promise.resolve()
        .then(() => console.log('3 then'))
        .then(() => console.log('4 then-then'));
      queueMicrotask(() => console.log('5 microtask'));
      (async () => {
        console.log('6 async start');
        await null;
        console.log('7 after await');
      })();
      console.log('8 sync end');
    `,
    hints: ['Synchronous lines first, including the part of the async function before `await`.', 'Microtasks run in the order they were queued; a `.then` chained on another `.then` is queued only when the first one runs.'],
    explanation: 'Synchronous output comes first: 1, 6 (an async function runs synchronously until its first `await`), and 8. Then the microtasks queued during the script run in order: 3, 5, 7. Running 3 queues 4, which runs after them. The timer is a task, so 2 is last.',
    skills: ['async-control-flow'],
  }),
  quiz({
    slug: 'quiz-await-loop', title: 'await in a loop',
    prompt: 'Each `fetchUser(id)` takes about 100 ms. Roughly how long does this take for 5 ids?\n\n```js\nfor (const id of ids) {\n  users.push(await fetchUser(id));\n}\n```',
    options: ['About 500 ms: each request waits for the one before', 'About 100 ms, because the five requests run in parallel', 'About 0 ms, because await never blocks the thread', 'It depends on the order the ids arrive in'],
    answer: 0,
    hints: ['When does the second `fetchUser` call start?'],
    explanation: '`await` pauses the loop, so requests run one after another. To run them in parallel, start them all first: `await Promise.all(ids.map(fetchUser))`. Sequential is still right when each request depends on the previous one or you must limit load.',
    skills: ['async-control-flow'],
  }),
  matchEx({
    slug: 'match-promise-combinators', title: 'Promise combinators',
    pairs: [
      ['`Promise.all`', 'Resolves with every value in order, rejects on the first rejection'],
      ['`Promise.allSettled`', 'Waits for all and reports each as fulfilled or rejected'],
      ['`Promise.race`', 'Settles like whichever input settles first'],
      ['`Promise.any`', 'Resolves with the first fulfillment, rejects only if all reject'],
    ],
    hints: ['Think about which one never rejects.'],
    explanation: '`allSettled` is the only one that never rejects. `race` is used for timeouts, `any` for "first mirror that answers", and `all` when you need every result and one failure should fail the whole operation.',
  }),
  tested({
    slug: 'promise-all', title: 'Implement Promise.all',
    prompt: 'Export `promiseAll(items)` that behaves like `Promise.all` for an array: it resolves with all values **in input order**, accepts plain values as well as promises, resolves an empty array to `[]`, and rejects with the first rejection reason. The tests disable the built-in `Promise.all`.',
    fn: 'promiseAll', params: 'items',
    pre: DELAY + `const realAll = Promise.all; const noAll = async (f) => { Promise.all = () => { throw new Error('do not use Promise.all'); }; try { return await f(); } finally { Promise.all = realAll; } };`,
    sol: code`
      export function promiseAll(items) {
        return new Promise((resolve, reject) => {
          const results = new Array(items.length);
          let remaining = items.length;
          if (remaining === 0) return resolve(results);
          items.forEach((item, i) => {
            Promise.resolve(item).then((value) => {
              results[i] = value;
              remaining -= 1;
              if (remaining === 0) resolve(results);
            }, reject);
          });
        });
      }`,
    tests: [
      ['keeps input order, not finish order', `const out = await noAll(() => mod.promiseAll([later(30, 'slow'), later(1, 'fast'), later(10, 'mid')])); assert.deepStrictEqual(out, ['slow', 'fast', 'mid']);`],
      ['accepts plain values', `const out = await noAll(() => mod.promiseAll([1, Promise.resolve(2), 3])); assert.deepStrictEqual(out, [1, 2, 3]);`],
      ['empty input resolves to []', `const out = await noAll(() => mod.promiseAll([])); assert.deepStrictEqual(out, []);`],
      ['rejects with the first rejection', `await noAll(() => assert.rejects(mod.promiseAll([later(20, 'ok'), later(5, 'boom', true), later(10, 'late', true)]), /boom/));`],
    ],
    hints: ['Wrap each item with `Promise.resolve` so plain values work.', 'Store each value at its index and count how many are still pending.', 'Resolve immediately when the input is empty, or you will wait forever.'],
    why: 'Writing to `results[i]` keeps input order regardless of timing, and the counter (not `results.length`, which is fixed) tells you when everything has arrived. Passing `reject` directly means the first failure wins; later rejections are ignored because a promise settles only once.',
    skills: ['async-control-flow'],
  }),
  tested({
    slug: 'debounce', title: 'debounce with cancel',
    prompt: 'Export `debounce(fn, wait, timers = globalThis)`. The returned function delays calling `fn` until `wait` ms have passed with no new calls, then calls it once with the **latest** arguments and the caller\'s `this`. Use `timers.setTimeout` and `timers.clearTimeout` (the tests pass fake timers). Add a `.cancel()` method that drops a pending call.',
    fn: 'debounce', params: 'fn, wait, timers = globalThis',
    pre: FAKE_TIMERS,
    sol: code`
      export function debounce(fn, wait, timers = globalThis) {
        let id = null;
        function debounced(...args) {
          if (id !== null) timers.clearTimeout(id);
          id = timers.setTimeout(() => {
            id = null;
            fn.apply(this, args);
          }, wait);
        }
        debounced.cancel = () => {
          if (id !== null) timers.clearTimeout(id);
          id = null;
        };
        return debounced;
      }`,
    tests: [
      ['runs once after the quiet period with the latest args', `const t = fakeTimers(); const calls = []; const d = mod.debounce((q) => calls.push(q), 100, t); d('r'); t.tick(50); d('re'); t.tick(50); d('rea'); t.tick(99); assert.deepStrictEqual(calls, []); t.tick(1); assert.deepStrictEqual(calls, ['rea']);`],
      ['separate bursts give separate calls', `const t = fakeTimers(); const calls = []; const d = mod.debounce((q) => calls.push(q), 10, t); d(1); t.tick(10); d(2); d(3); t.tick(10); assert.deepStrictEqual(calls, [1, 3]);`],
      ['cancel drops the pending call', `const t = fakeTimers(); let n = 0; const d = mod.debounce(() => n++, 10, t); d(); d.cancel(); t.tick(100); assert.equal(n, 0); d(); t.tick(10); assert.equal(n, 1);`],
      ['keeps this', `const t = fakeTimers(); const box = { v: 7, seen: null }; box.save = mod.debounce(function () { this.seen = this.v; }, 5, t); box.save(); t.tick(5); assert.equal(box.seen, 7);`],
    ],
    hints: ['Keep the pending timer id in the closure.', 'Every call clears the old timer and starts a new one.', 'Use a regular `function` for the returned wrapper so `this` is the caller\'s.'],
    why: 'Each call resets the countdown by clearing the previous timer, so `fn` only runs after a full quiet period, with the arguments of the last call. Capturing `this` and `args` inside the arrow passed to `setTimeout` forwards the caller\'s context. Passing the timer functions in is a common technique for making time-based code testable.',
    skills: ['closures', 'async-control-flow'],
  }),
  drill({
    slug: 'throttle-times', title: 'Which calls does throttle let through?',
    prompt: 'A leading-edge throttle runs the first call immediately, then ignores calls until `wait` ms have passed since the last call that **ran**. Export `throttleRuns(times, wait)`: given call timestamps in ascending order, return the timestamps of the calls that run.',
    fn: 'throttleRuns', params: 'times, wait',
    sol: code`
      export function throttleRuns(times, wait) {
        const ran = [];
        let last = -Infinity;
        for (const t of times) {
          if (t - last >= wait) {
            ran.push(t);
            last = t;
          }
        }
        return ran;
      }`,
    cases: [
      [[[0, 10, 20, 100, 110, 250], 100], [0, 100, 250]],
      [[[0, 99, 100, 199, 200], 100], [0, 100, 200]],
      [[[], 50], []],
      [[[5, 5, 5], 0], [5, 5, 5]],
      [[[0, 30, 60, 90, 120, 150], 50], [0, 60, 120]],
    ],
    hints: ['Track the time of the last call that ran, starting at `-Infinity`.', 'Measure from the last call that ran, not from the last call made.'],
    why: 'Throttle measures from the last executed call, so a steady stream of events produces runs spaced at least `wait` apart. Debounce, by contrast, would run once at the end. Modeling the decision as a pure function of timestamps makes the rule easy to test and explain.',
    skills: ['async-control-flow'],
  }),
  parsonsEx({
    slug: 'parsons-timeout', title: 'Add a timeout to a promise',
    prompt: 'Arrange the lines into `withTimeout(promise, ms)`, which rejects with `Error("timeout")` if `promise` has not settled within `ms`, and clears the timer either way.',
    lines: [
      'function withTimeout(promise, ms) {',
      '  let id;',
      '  const timeout = new Promise((_, reject) => {',
      '    id = setTimeout(() => reject(new Error("timeout")), ms);',
      '  });',
      '  return Promise.race([promise, timeout]).finally(() => clearTimeout(id));',
      '}',
    ],
    distractors: ['  return Promise.all([promise, timeout]);'],
    hints: ['Which combinator settles as soon as the first input settles?'],
    explanation: '`Promise.race` settles with whichever promise settles first, so a slow `promise` loses to the timer. `finally` clears the timer in both outcomes so it does not keep the process alive. `Promise.all` would wait for both, and the timeout would always reject.',
    skills: ['async-control-flow'],
  }),
  tested({
    slug: 'map-limit', title: 'Challenge: a concurrency-limited map', difficulty: 3,
    prompt: [
      'Export `mapLimit(items, limit, worker)`. It calls `worker(item, index)` (which returns a promise) for every item, with **at most `limit` workers running at once**, and resolves with the results in input order.',
      '- Start new work as soon as a running worker finishes.',
      '- If any worker rejects, reject with that error and start no further items.',
      '- An empty array resolves to `[]`.',
    ].join('\n'),
    fn: 'mapLimit', params: 'items, limit, worker',
    pre: DELAY,
    sol: code`
      export function mapLimit(items, limit, worker) {
        return new Promise((resolve, reject) => {
          const results = new Array(items.length);
          let next = 0;
          let active = 0;
          let done = 0;
          let failed = false;
          if (items.length === 0) return resolve(results);
          const launch = () => {
            while (!failed && active < limit && next < items.length) {
              const i = next++;
              active++;
              Promise.resolve()
                .then(() => worker(items[i], i))
                .then((value) => {
                  results[i] = value;
                  active--;
                  done++;
                  if (done === items.length) resolve(results);
                  else launch();
                }, (err) => {
                  failed = true;
                  reject(err);
                });
            }
          };
          launch();
        });
      }`,
    tests: [
      ['results are in input order', `const out = await mod.mapLimit([30, 5, 15, 1], 2, (ms, i) => later(ms, i * 10)); assert.deepStrictEqual(out, [0, 10, 20, 30]);`],
      ['never exceeds the limit, and uses it', `let active = 0, max = 0; const out = await mod.mapLimit([1, 2, 3, 4, 5, 6, 7], 3, async (n) => { active++; max = Math.max(max, active); await later(5); active--; return n * n; }); assert.equal(max, 3); assert.deepStrictEqual(out, [1, 4, 9, 16, 25, 36, 49]);`],
      ['rejects and stops starting work', `const started = []; await assert.rejects(mod.mapLimit(['boom', 'a', 'b', 'c', 'd'], 2, (x) => { started.push(x); return x === 'boom' ? later(1, 'boom', true) : later(10, x); }), /boom/); await later(30); assert.deepStrictEqual(started, ['boom', 'a']);`],
      ['empty input', `assert.deepStrictEqual(await mod.mapLimit([], 4, () => later(1)), []);`],
    ],
    hints: ['Keep counters for the next index to start, how many are active, and how many are done.', 'A `launch` function starts work while `active < limit`; call it again whenever a worker finishes.', 'Set a `failed` flag on rejection so `launch` stops.'],
    why: 'A pool is `Promise.all` with a gate: index-based result slots keep order, the `active` counter enforces the limit, and every completion refills the pool by calling `launch` again. This is how you fetch hundreds of URLs without opening hundreds of connections at once, and it is one of the most common senior-level async interview tasks.',
    skills: ['async-control-flow'],
  }),
  tested({
    slug: 'promise-all-settled', title: 'Implement Promise.allSettled',
    prompt: 'Export `promiseAllSettled(items)`. It resolves (never rejects) with one result per item, in input order: `{ status: "fulfilled", value }` or `{ status: "rejected", reason }`. Plain values count as fulfilled. The tests disable the built-in `Promise.allSettled`.',
    fn: 'promiseAllSettled', params: 'items',
    pre: DELAY + `const realSettled = Promise.allSettled; const noSettled = async (f) => { Promise.allSettled = () => { throw new Error('do not use Promise.allSettled'); }; try { return await f(); } finally { Promise.allSettled = realSettled; } };`,
    sol: code`
      export function promiseAllSettled(items) {
        return Promise.all(items.map((item) =>
          Promise.resolve(item).then(
            (value) => ({ status: 'fulfilled', value }),
            (reason) => ({ status: 'rejected', reason }),
          ),
        ));
      }`,
    tests: [
      ['reports each outcome in order', `const out = await noSettled(() => mod.promiseAllSettled([later(20, 'a'), later(1, 'bad', true), 3])); assert.equal(out.length, 3); assert.deepStrictEqual(out[0], { status: 'fulfilled', value: 'a' }); assert.equal(out[1].status, 'rejected'); assert.equal(out[1].reason.message, 'bad'); assert.deepStrictEqual(out[2], { status: 'fulfilled', value: 3 });`],
      ['never rejects even if all fail', `const out = await noSettled(() => mod.promiseAllSettled([Promise.reject(new Error('x')), Promise.reject(new Error('y'))])); assert.deepStrictEqual(out.map((r) => r.status), ['rejected', 'rejected']);`],
      ['empty input', `assert.deepStrictEqual(await noSettled(() => mod.promiseAllSettled([])), []);`],
    ],
    hints: ['Turn every promise into one that always fulfills with a description of its outcome.', 'Once nothing can reject, `Promise.all` can collect them.'],
    why: 'Mapping each input through `.then(onFulfilled, onRejected)` converts failures into ordinary values, so the combined promise cannot reject. It reviews the same ordering and settlement ideas as the concurrency pool from a different angle: here every outcome is collected, there the first failure stops the work.',
    skills: ['async-control-flow', 'error-handling'],
    reviewOf: ref(M, 'async', 'map-limit'),
  }),
  writtenEx({
    slug: 'explain-event-loop', title: 'Explain the event loop to an interviewer', difficulty: 2,
    prompt: 'An interviewer shows this snippet and asks you to predict the output **and explain why**:\n\n```js\nsetTimeout(() => console.log("timeout"), 0);\nPromise.resolve().then(() => console.log("promise"));\nconsole.log("sync");\n```\n\nWrite your spoken answer, including how the event loop decides the order.',
    starter: 'Output:\n\nWhy:\n',
    solution: 'Output: sync, promise, timeout.\n\nWhy: JavaScript runs one piece of code at a time on a single thread. The whole script is one task, so "sync" prints first. setTimeout schedules its callback as a task (macrotask), even with 0 ms. The .then callback is a microtask. When the current task finishes, the event loop drains all microtasks before taking the next task, so "promise" prints before "timeout".\n\nWhy it matters: a long chain of microtasks can delay timers and rendering, and setTimeout(0) is not "run now", only "run after the current work and its microtasks".',
    rubric: [
      { id: 'output', label: 'Gives the correct order: sync, promise, timeout.' },
      { id: 'queues', label: 'Distinguishes the microtask queue (promise callbacks) from the task queue (timers).' },
      { id: 'drain-rule', label: 'States that all microtasks run after the current task and before the next task.' },
      { id: 'consequence', label: 'Mentions a practical consequence, such as setTimeout(0) not being immediate or microtasks starving rendering.' },
    ],
    hints: ['Name the two queues and the rule that orders them.'],
    explanation: 'The prediction is easy to memorize; the explanation is what earns credit. Naming both queues and the drain rule shows you can predict any variant, not just this one.',
  }),
]);

export default module_(M, 'JavaScript & Async', [coreJs, asyncLesson]);
