import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab for Functions Deep Dive: the whole course reviewed through the
// teaching-method formats (see content/CONTENT_GUIDE.md, "Practice Lab module").

const HOF = 'higher-order-functions';
const js = (src) => '```js\n' + src + '\n```';

// ---------------------------------------------------------------- recall deck
const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about this course: functions as values, callbacks, closures, factories, pure functions, recursion, composition, \`this\`, and the wrappers that keep services healthy. **Answer in your head (or out loud) before you flip.** Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back soon.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *What is the difference between \`run(greet)\` and \`run(greet())\`?*

1. Commit to an answer first, for example "they do the same thing".
2. Flip: \`run(greet)\` passes the function itself, so \`run\` decides when to call it. \`run(greet())\` calls \`greet\` right now and passes whatever it returned.
3. You were wrong, so press **Again**. Seeing the correction right after a wrong guess is one of the strongest ways to learn.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Memorizing the wording of the back. Say the idea in your own words, and picture a tiny code example.
`, [
  flashcard({ slug: 'card-first-class', front: 'What does it mean that functions are *first-class values* in JavaScript?', back: 'A function can be stored in a variable, put in an array or object, passed as an argument, and returned from another function, just like a number or string.', explanation: 'Every pattern in this course, from callbacks to middleware, depends on treating functions as ordinary values.', skills: [HOF] }),
  flashcard({ slug: 'card-reference-vs-call', front: 'What is the difference between `run(greet)` and `run(greet())`?', back: '`run(greet)` passes the function itself, so `run` decides when to call it. `run(greet())` calls `greet` immediately and passes its **return value**.', explanation: 'The parentheses are the call. Leave them off when you want to hand the function to someone else.', skills: [HOF] }),
  flashcard({ slug: 'card-callback', front: 'What is a *callback*?', back: 'A function you pass to another function so that function can call it later, for example the `(n) => n * 2` in `nums.map((n) => n * 2)`.', explanation: 'The receiving function controls when and how often the callback runs, and with which arguments.', skills: [HOF] }),
  flashcard({ slug: 'card-hof', front: 'What makes a function *higher-order*?', back: 'It takes a function as an argument, returns a function, or both. `map`, `filter`, `once`, and `makeAdder` are all higher-order.', explanation: 'Higher-order functions let you separate the general shape of a job (loop, cache, retry) from the specific step.', skills: [HOF] }),
  flashcard({ slug: 'card-map-vs-foreach', front: 'What does `forEach` return, and when should you use `map` instead?', back: '`forEach` always returns `undefined`. Use `map` when you want a **new array** of transformed values; use `forEach` only for side effects.', explanation: 'Returning the result of `forEach` is a classic bug that silently produces `undefined`.', skills: ['data-transformation'] }),
  flashcard({ slug: 'card-reduce-initial', front: 'Why should you almost always pass an initial value to `reduce`?', back: 'Without it, `reduce` uses the first element as the accumulator. That breaks on empty arrays (TypeError) and when the accumulator type differs from the elements, such as summing `item.price` over objects.', explanation: 'An explicit initial value like `0` or `{}` makes the accumulator type clear and handles empty input.', skills: ['data-transformation'] }),
  flashcard({ slug: 'card-closure', front: 'What is a *closure*?', back: 'A function together with the variables from the scope where it was **created**. It can keep reading and updating those variables after the outer function has returned.', explanation: 'Closures are how factories like `makeCounter` keep private state between calls.', skills: ['closures'] }),
  flashcard({ slug: 'card-closure-live', front: 'Does a closure capture a variable\'s **value** or the **variable** itself?', back: 'The variable itself. If the variable changes later, the closure sees the new value.', explanation: 'This is why a callback created in a `var` loop sees the final loop value: all callbacks share one variable.', skills: ['closures'] }),
  flashcard({ slug: 'card-let-loop', front: 'Why does `for (let i = 0; i < 3; i++) fns.push(() => i)` give 0, 1, 2 while `var` gives 3, 3, 3?', back: '`let` creates a fresh binding of `i` for each iteration, so each arrow closes over its own `i`. `var` has one function-scoped `i` shared by all of them.', explanation: 'Block scoping per iteration is one of the main practical reasons to avoid `var`.', skills: ['closures'] }),
  flashcard({ slug: 'card-private-state', front: 'How can a closure make state truly private?', back: 'Declare the variable inside a factory and return only functions that use it. Code outside cannot reach the variable, only the returned functions.', explanation: 'Unlike an object property, a closed-over variable cannot be changed by outside code at all.', skills: ['closures'] }),
  flashcard({ slug: 'card-once', front: 'What does `once(fn)` return, and what state does it keep?', back: 'A wrapper that calls `fn` the first time and returns that same result on every later call. It closes over a "called" flag and the saved result.', explanation: '`once` is useful for one-time setup such as connecting to a database or initializing config.', skills: ['closures', HOF] }),
  flashcard({ slug: 'card-memoize', front: 'What does `memoize(fn)` do, and when is it safe?', back: 'It caches results by argument so repeat calls skip the work. It is safe only for **pure** functions, where the same input always gives the same output.', explanation: 'Memoizing an impure function, such as one reading a balance, returns stale answers.', skills: ['memoization'] }),
  flashcard({ slug: 'card-factory', front: 'What is a *function factory*?', back: 'A function that builds and returns a new, configured function, such as `makeAdder(5)` returning `(y) => 5 + y`.', explanation: 'Factories let you set up configuration once and reuse the configured function many times.', skills: ['closures', HOF] }),
  flashcard({ slug: 'card-partial', front: 'What is *partial application*?', back: 'Fixing some of a function\'s arguments now and getting back a function that takes the rest later: `partial(add, 1)(2)` is `add(1, 2)`.', explanation: 'Partial application is a general-purpose factory: it turns any function into a more specific one.', skills: [HOF] }),
  flashcard({ slug: 'card-pure', front: 'Name the two properties of a *pure* function.', back: '1. Same inputs always give the same output. 2. No side effects: it does not mutate its arguments or outside state, and does no I/O.', explanation: 'Pure functions are easy to test, cache, and reorder because nothing outside them matters.', skills: ['immutability'] }),
  flashcard({ slug: 'card-sorted-copy', front: 'How do you sort an array without mutating the original?', back: 'Copy first, then sort the copy: `[...arr].sort((a, b) => a - b)`. (Newer runtimes also have `arr.toSorted(...)`.)', explanation: '`sort` works in place and returns the same array, so sorting the input directly changes the caller\'s data.', skills: ['immutability'] }),
  flashcard({ slug: 'card-base-case', front: 'What two parts does every recursive function need?', back: 'A **base case** that returns without recursing, and a **recursive case** that calls itself on a smaller problem that moves toward the base case.', explanation: 'Without a reachable base case the calls never stop and you get a stack overflow.', skills: ['recursion'] }),
  flashcard({ slug: 'card-stack-overflow', front: 'What error do you get when recursion never reaches its base case?', back: '`RangeError: Maximum call stack size exceeded`. Each call adds a frame to the call stack until it runs out of room.', explanation: 'The usual causes are a missing base case or a recursive call that does not shrink the input.', skills: ['recursion'] }),
  flashcard({ slug: 'card-pipe-compose', front: 'What is the difference between `pipe(f, g)` and `compose(f, g)`?', back: '`pipe(f, g)(x)` is `g(f(x))`: left to right. `compose(f, g)(x)` is `f(g(x))`: right to left, like math notation.', explanation: '`pipe` reads in the order the steps run, which is why most pipelines use it.', skills: [HOF] }),
  flashcard({ slug: 'card-pipe-reduce', front: 'How is `pipe(...fns)` built with `reduce`?', back: '`(value) => fns.reduce((acc, fn) => fn(acc), value)`. The accumulator is the value flowing through; the starting value is the input.', explanation: 'Using `reduceRight` instead gives you `compose`.', skills: [HOF] }),
  flashcard({ slug: 'card-this-call-site', front: 'For a regular function, what decides the value of `this`?', back: 'How it is **called**, not where it is defined. In `obj.method()`, `this` is `obj`. Called as a plain `f()`, `this` is `undefined` in strict mode.', explanation: 'That is why pulling a method out of its object (`const f = obj.method`) loses `this`.', skills: ['this-binding'] }),
  flashcard({ slug: 'card-arrow-this', front: 'How do arrow functions handle `this`?', back: 'They do not have their own `this`. They use the `this` of the surrounding scope where they were written.', explanation: 'That makes arrows great for callbacks inside methods, and wrong as methods on object literals.', skills: ['this-binding'] }),
  flashcard({ slug: 'card-bind', front: 'What does `fn.bind(obj)` return?', back: 'A new function whose `this` is permanently `obj`, no matter how it is later called.', explanation: 'Bind a method before handing it out as a callback, for example `setTimeout(counter.inc.bind(counter), 0)`.', skills: ['this-binding'] }),
  flashcard({ slug: 'card-inject-clock', front: 'Why do the service wrappers in this course take `now()` as an argument instead of calling `Date.now()`?', back: 'Injecting the clock makes them deterministic: a test can pass a fake clock and "advance time" instantly instead of waiting.', explanation: 'It is the pure-functions idea applied to time: move the side effect to the edge so the logic is testable.', skills: ['system-design'] }),
  flashcard({ slug: 'card-circuit-breaker', front: 'What does a *circuit breaker* do?', back: 'After a number of consecutive failures it "opens" and fails fast without calling the dependency. After a cooldown it lets a trial call through, and closes again if that succeeds.', explanation: 'Failing fast protects both your service and the struggling dependency from a pile-up of slow, doomed calls.', skills: ['reliability'] }),
]);

// ---------------------------------------------------------------- parsons
const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order.
It isolates **program structure**: what is created first, what belongs inside the returned function, and where values are returned. You don't have to recall syntax from scratch.

Some problems include **distractors**: plausible lines that do not belong. Leave them out.

### Worked example

Goal: \`makeAdder(x)\` returns a function that adds \`x\` to its argument. Scrambled:

\`\`\`js
  };
    return x + y;
function makeAdder(x) {
}
  return function (y) {
\`\`\`

Reasoning: the outer signature comes first and its closing brace last. The outer function's only job is to **return** the inner function, so \`return function (y) {\` comes next. The body of the inner function uses both \`x\` (captured) and \`y\` (its own parameter). Then the inner function closes with \`};\`. Indentation tells you the nesting: two levels deep means "inside the returned function".

### Common mistakes

- Ignoring indentation. It is a strong hint about which function a line belongs to.
- Putting state (like \`let count = 0\`) inside the returned function. Then it resets on every call and nothing is remembered.
- Putting a \`return\` before code that still needs to run.
`, [
  parsonsEx({
    slug: 'parsons-my-map', title: 'Reimplement map', difficulty: 1,
    prompt: 'Arrange the lines into `myMap(arr, fn)`, which returns a new array of `fn(item, index)` for each item.',
    lines: ['function myMap(arr, fn) {', '  const out = [];', '  for (let i = 0; i < arr.length; i++) {', '    out.push(fn(arr[i], i));', '  }', '  return out;', '}'],
    hints: ['Create the result array before the loop, and return it after.'],
    explanation: 'The result array is created once, filled inside the loop with the callback\'s return values, and returned after the loop ends. Passing `i` as the second argument matches the real `map` signature.',
    skills: [HOF, 'data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-my-filter', title: 'Reimplement filter',
    prompt: 'Arrange the lines into `myFilter(arr, keep)`, which returns the items for which `keep(item)` is truthy.',
    lines: ['function myFilter(arr, keep) {', '  const out = [];', '  for (const item of arr) {', '    if (keep(item)) out.push(item);', '  }', '  return out;', '}'],
    distractors: ['    if (keep(item)) out.push(keep(item));'],
    hints: ['filter keeps the original items. What does the predicate return?'],
    explanation: 'The predicate only decides yes or no; the item itself is what gets kept. The distractor pushes the predicate\'s boolean result, producing an array of `true` values.',
    skills: [HOF, 'data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-counter-factory', title: 'Counter factory',
    prompt: 'Arrange the lines into `makeCounter()`, which returns a function that returns 1, 2, 3, ... on successive calls. Each counter must be independent.',
    lines: ['function makeCounter() {', '  let count = 0;', '  return function () {', '    count += 1;', '    return count;', '  };', '}'],
    distractors: ['    let count = 0;'],
    hints: ['State that must survive between calls lives in the outer function.', 'The deeper-indented `let` would reset on every call.'],
    explanation: 'The `count` variable lives in the factory\'s scope, so each returned function closes over its own private counter. Declaring it inside the returned function (the distractor) would reset it to 0 on every call.',
    skills: ['closures'],
  }),
  parsonsEx({
    slug: 'parsons-once', title: 'once(fn)',
    prompt: 'Arrange the lines into `once(fn)`: the wrapper calls `fn` the first time and returns the saved result on every later call.',
    lines: ['function once(fn) {', '  let called = false, result;', '  return function (...args) {', '    if (called) return result;', '    called = true;', '    return (result = fn(...args));', '  };', '}'],
    hints: ['Check the flag before doing any work.', 'Set the flag before the final return.'],
    explanation: 'The early `if (called) return result;` short-circuits every call after the first. On the first call the flag flips, then `fn` runs and its result is saved and returned in one expression.',
    skills: ['closures', HOF],
  }),
  parsonsEx({
    slug: 'parsons-memoize', title: 'memoize(fn)',
    prompt: 'Arrange the lines into `memoize(fn)` for a one-argument function, using a `Map` as the cache.',
    lines: ['function memoize(fn) {', '  const cache = new Map();', '  return function (n) {', '    if (!cache.has(n)) cache.set(n, fn(n));', '    return cache.get(n);', '  };', '}'],
    distractors: ['  const cache = {};'],
    hints: ['The cache must outlive each call.', 'Which cache supports `.has`, `.set`, and `.get`?'],
    explanation: 'The `Map` is created once in the factory and shared by every call through the closure. A plain object (the distractor) has no `has`/`set`/`get` methods, so the wrapper would throw.',
    skills: ['memoization', 'closures'],
  }),
  parsonsEx({
    slug: 'parsons-partial', title: 'Partial application', difficulty: 1,
    prompt: 'Arrange the lines into `partial(fn, ...preset)`, which fixes the first arguments: `partial(divide, 10)(2)` is `divide(10, 2)`.',
    lines: ['function partial(fn, ...preset) {', '  return function (...later) {', '    return fn(...preset, ...later);', '  };', '}'],
    distractors: ['    return fn(...later, ...preset);'],
    hints: ['Preset arguments come first in the final call.'],
    explanation: 'The preset arguments are captured in the closure and spread first, followed by whatever arguments arrive later. Reversing the spreads (the distractor) would compute `divide(2, 10)`.',
    skills: [HOF, 'closures'],
  }),
  parsonsEx({
    slug: 'parsons-update-qty', title: 'Pure cart update',
    prompt: 'Arrange the lines into `updateQty(cart, id, qty)`, which returns a new cart where only the matching line has the new quantity. The input must not change.',
    lines: ['function updateQty(cart, id, qty) {', '  return cart.map((line) =>', '    line.id === id ? { ...line, qty } : line', '  );', '}'],
    distractors: ['    line.id === id ? ((line.qty = qty), line) : line'],
    hints: ['Pure updates build new objects instead of assigning into old ones.'],
    explanation: '`map` builds a new array, and the spread builds a new object for the changed line while untouched lines are reused. The distractor assigns `line.qty`, which mutates the caller\'s cart.',
    skills: ['immutability'],
  }),
  parsonsEx({
    slug: 'parsons-factorial', title: 'Recursive factorial', difficulty: 1,
    prompt: 'Arrange the lines into a recursive `factorial(n)`.',
    lines: ['function factorial(n) {', '  if (n <= 1) return 1;', '  return n * factorial(n - 1);', '}'],
    distractors: ['  return n * factorial(n);'],
    hints: ['The base case goes before the recursive call.', 'Each call must move closer to the base case.'],
    explanation: 'The base case stops at 1. The recursive case multiplies `n` by the factorial of a smaller number; calling `factorial(n)` again (the distractor) never shrinks the problem and overflows the stack.',
    skills: ['recursion'],
  }),
  parsonsEx({
    slug: 'parsons-tree-sum', title: 'Sum a tree',
    prompt: 'Arrange the lines into `treeSum(node)`, where each node is `{ value, children: [...] }`. Return the sum of every value in the tree.',
    lines: ['function treeSum(node) {', '  let total = node.value;', '  for (const child of node.children) {', '    total += treeSum(child);', '  }', '  return total;', '}'],
    hints: ['Start the total with this node\'s own value.', 'A leaf has an empty children array, so the loop body never runs. That is the base case.'],
    explanation: 'Each call adds its own value plus the sums of its subtrees. Leaves have no children, so the loop is skipped and the value is returned directly; that empty loop is the implicit base case.',
    skills: ['recursion'],
  }),
  parsonsEx({
    slug: 'parsons-deep-flatten', title: 'Deep flatten',
    prompt: 'Arrange the lines into `flatten(arr)`, which flattens nested arrays to any depth: `flatten([1, [2, [3]]])` is `[1, 2, 3]`.',
    lines: ['function flatten(arr) {', '  const out = [];', '  for (const item of arr) {', '    if (Array.isArray(item)) out.push(...flatten(item));', '    else out.push(item);', '  }', '  return out;', '}'],
    distractors: ['    if (Array.isArray(item)) out.push(flatten(item));'],
    hints: ['A nested array is flattened recursively, then its items are added one by one.'],
    explanation: 'Recursing on nested arrays and spreading the flattened result adds the inner items individually. Without the spread (the distractor), the result would still contain nested arrays.',
    skills: ['recursion'],
  }),
  parsonsEx({
    slug: 'parsons-pipe', title: 'pipe(...fns)',
    prompt: 'Arrange the lines into `pipe(...fns)`, which runs the functions left to right: `pipe(add1, double)(3)` is `8`.',
    lines: ['function pipe(...fns) {', '  return function (value) {', '    return fns.reduce((acc, fn) => fn(acc), value);', '  };', '}'],
    distractors: ['    return fns.reduceRight((acc, fn) => fn(acc), value);'],
    hints: ['Left to right means the first function runs first.'],
    explanation: '`reduce` walks the array from the start, feeding each function the previous result. `reduceRight` (the distractor) runs right to left, which is `compose`, and would give 7.',
    skills: [HOF],
  }),
  parsonsEx({
    slug: 'parsons-all-of', title: 'Combine predicates',
    prompt: 'Arrange the lines into `allOf(...preds)`, which returns a predicate that is true only when **every** predicate passes.',
    lines: ['function allOf(...preds) {', '  return function (value) {', '    return preds.every((p) => p(value));', '  };', '}'],
    distractors: ['    return preds.some((p) => p(value));'],
    hints: ['"Every predicate" maps directly to an array method name.'],
    explanation: '`every` returns true only if each predicate returns true for the value, which is logical AND. `some` (the distractor) would implement `anyOf`.',
    skills: [HOF],
  }),
  parsonsEx({
    slug: 'parsons-chain-counter', title: 'Chainable counter object',
    prompt: 'Arrange the lines into a `counter` object whose `increment()` adds 1 to `count` and supports chaining: `counter.increment().increment()`.',
    lines: ['const counter = {', '  count: 0,', '  increment() {', '    this.count += 1;', '    return this;', '  },', '};'],
    distractors: ['  increment: () => {'],
    hints: ['Arrow functions do not get their own `this`.', 'Chaining works by returning the object itself.'],
    explanation: 'Method shorthand gives `increment` a call-site `this`, so `counter.increment()` updates `counter.count`. Returning `this` lets the next call chain on the same object. An arrow method (the distractor) would not see `counter` as `this`.',
    skills: ['this-binding'],
  }),
  parsonsEx({
    slug: 'parsons-bind-method', title: 'Hand out a bound method',
    prompt: 'Arrange the lines so the last line prints `[app] ready`. The method is passed around as a plain function before it is called.',
    lines: ['const logger = {', '  prefix: "[app]",', '  log(msg) {', '    return this.prefix + " " + msg;', '  },', '};', 'const log = logger.log.bind(logger);', 'console.log(log("ready"));'],
    distractors: ['const log = logger.log;'],
    hints: ['Calling a detached method as `log(...)` leaves `this` undefined.'],
    explanation: '`bind(logger)` returns a function whose `this` is fixed to `logger`, so calling it as a plain function still reads `this.prefix`. The unbound version (the distractor) would throw because `this` is undefined.',
    skills: ['this-binding'],
  }),
  parsonsEx({
    slug: 'parsons-with-timing', title: 'Timing wrapper',
    prompt: 'Arrange the lines into `withTiming(fn, now, record)`. The wrapper calls `fn` with the same arguments and records how long it took, **even if `fn` throws**.',
    lines: ['function withTiming(fn, now, record) {', '  return function (...args) {', '    const start = now();', '    try {', '      return fn(...args);', '    } finally {', '      record(now() - start);', '    }', '  };', '}'],
    hints: ['Read the start time before the work.', 'Which block runs on both success and failure?'],
    explanation: 'The start time is read before calling `fn`, and `finally` records the duration whether `fn` returns or throws. Rest and spread forward any arguments, so callers cannot tell the wrapper from the original.',
    skills: [HOF, 'system-design'],
  }),
]);

// ---------------------------------------------------------------- fill in
const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished program with a few blanks. They sit between reading code and writing it: you focus on the one decision each blank represents. In this course those decisions are usually small but important: pass the function or call it, which variable the closure keeps, which array method to reduce with, where recursion stops.

Type exactly what belongs in each blank. Extra spaces don't matter. Code blanks are case-sensitive; prose blanks are not.

### Worked example

\`\`\`js
const double = (n) => n * 2;
const result = [1, 2, 3].map(___);
\`\`\`

The blank is the callback. \`map\` needs the function itself so it can call it once per element, so the answer is \`double\`. Typing \`double()\` would call it immediately with no argument and pass \`NaN\` to \`map\`, which throws \`TypeError: NaN is not a function\`.

### Common mistakes

- Typing a whole line when the blank is one token or a short expression.
- Adding call parentheses to a function that is being passed as a value.
- Forgetting that JavaScript is case-sensitive: \`Reduce\` is not \`reduce\`.
`, [
  fillEx({
    slug: 'fill-pass-reference', title: 'Pass the function',
    prompt: 'Fill the blank so `shout` is applied to every word. Pass the function, do not call it.',
    template: 'const shout = (word) => word.toUpperCase() + "!";\nconst loud = ["hi", "yo"].map(___);\n// loud is ["HI!", "YO!"]',
    blanks: [['shout']],
    hints: ['`map` calls the function for you.'],
    explanation: '`map` receives the function value `shout` and calls it once per element. Writing `shout()` would call it right away with `undefined` and crash.',
    skills: [HOF],
  }),
  fillEx({
    slug: 'fill-call-callback', title: 'Call the callback',
    prompt: 'Complete `applyTwice(fn, x)`, which applies `fn` to `x` and then applies it again to the result.',
    template: 'function applyTwice(fn, x) {\n  return fn(___);\n}\n// applyTwice((n) => n + 3, 1) is 7',
    blanks: [['fn(x)']],
    hints: ['The inner call produces the value the outer call receives.'],
    explanation: '`fn(fn(x))` applies `fn` once to `x`, then again to that result: 1 + 3 = 4, then 4 + 3 = 7.',
    skills: [HOF],
  }),
  fillEx({
    slug: 'fill-reduce-initial', title: 'reduce with a start value',
    prompt: 'Complete the total so it works for an empty cart too.',
    template: 'const total = cart.reduce((sum, item) => sum + item.price, ___);\n// [] gives 0, [{ price: 5 }, { price: 7 }] gives 12',
    blanks: [['0']],
    hints: ['The accumulator should start as the number you would return for an empty cart.'],
    explanation: 'Starting the accumulator at `0` makes it a number from the first step and handles the empty cart. Without it, `reduce` would start with the first item object and throw on an empty array.',
    skills: ['data-transformation'],
  }),
  fillEx({
    slug: 'fill-my-find', title: 'Reimplement find',
    prompt: 'Complete `myFind(arr, predicate)`, which returns the first matching item, or `undefined` when nothing matches.',
    template: 'function myFind(arr, predicate) {\n  for (const item of arr) {\n    if (___) return item;\n  }\n  return ___;\n}',
    blanks: [['predicate(item)'], ['undefined']],
    hints: ['Ask the callback about the current item.', 'What does the real `find` return when nothing matches?'],
    explanation: 'The callback decides whether the current item matches, and the early return stops at the first one. Reaching the end of the loop means no match, so the function returns `undefined` like the built-in `find`.',
    skills: [HOF],
  }),
  fillEx({
    slug: 'fill-counter-closure', title: 'Counter closure',
    prompt: 'Complete the factory so each returned function counts up from 1.',
    template: 'function makeCounter() {\n  let count = ___;\n  return () => {\n    count += 1;\n    return ___;\n  };\n}',
    blanks: [['0'], ['count']],
    hints: ['The first call should return 1 after adding 1.'],
    explanation: 'Starting at `0` and adding 1 before returning makes the first call return 1. The arrow closes over `count`, so the value survives between calls.',
    skills: ['closures'],
  }),
  fillEx({
    slug: 'fill-make-adder', title: 'makeAdder',
    prompt: 'Complete the arrow-function factory and the call so `result` is `8`.',
    template: 'const makeAdder = (x) => (y) => ___;\nconst add5 = makeAdder(5);\nconst result = add5(___);',
    blanks: [['x + y', 'y + x'], ['3']],
    hints: ['The inner arrow can see both `x` and `y`.'],
    explanation: '`makeAdder(5)` returns `(y) => 5 + y` with `x` captured as 5. Calling it with 3 gives 8.',
    skills: ['closures', HOF],
  }),
  fillEx({
    slug: 'fill-partial-spread', title: 'Partial application',
    prompt: 'Complete `partial` so the preset arguments come before the later ones.',
    template: 'function partial(fn, ...preset) {\n  return (...later) => fn(___, ___);\n}\n// partial(Math.max, 4)(1, 9) is 9',
    blanks: [['...preset'], ['...later']],
    hints: ['Both lists must be spread into the call, preset first.'],
    explanation: 'Spreading `preset` then `later` rebuilds the full argument list in order. The preset values are remembered by the closure until the returned function is called.',
    skills: [HOF, 'closures'],
  }),
  fillEx({
    slug: 'fill-memo-key', title: 'Memoize key',
    prompt: 'Complete the memoizer so `add(1, 2)` and `add(1, 5)` get different cache entries.',
    template: 'function memoize(fn) {\n  const cache = new Map();\n  return (...args) => {\n    const key = ___(args);\n    if (!cache.has(key)) cache.set(key, fn(...args));\n    return cache.get(key);\n  };\n}',
    blanks: [['JSON.stringify']],
    hints: ['You need one string that represents the whole argument list.'],
    explanation: '`JSON.stringify(args)` turns `[1, 2]` into `"[1,2]"`, a key that reflects every argument. Keying on `args[0]` alone would mix up calls that share a first argument.',
    skills: ['memoization'],
  }),
  fillEx({
    slug: 'fill-pure-toggle', title: 'Pure toggle',
    prompt: 'Complete `toggle(todo)` so it returns a new object with `done` flipped and leaves the input unchanged.',
    template: 'function toggle(todo) {\n  return { ___, done: ___ };\n}',
    blanks: [['...todo'], ['!todo.done']],
    hints: ['Copy every field first, then override one.'],
    explanation: 'Spreading `todo` copies every field into a new object, and the later `done` key overrides the copied value. The original object is never assigned to.',
    skills: ['immutability'],
  }),
  fillEx({
    slug: 'fill-sorted-copy', title: 'Sorted copy',
    prompt: 'Complete `sortedDesc(nums)` so it returns the numbers from largest to smallest without changing `nums`.',
    template: 'function sortedDesc(nums) {\n  return [___].sort((a, b) => ___);\n}',
    blanks: [['...nums'], ['b - a']],
    hints: ['`sort` mutates, so sort a copy.', 'A negative result puts `a` first.'],
    explanation: '`[...nums]` makes a shallow copy so the in-place `sort` cannot touch the caller\'s array. `b - a` is negative when `a` is larger, which puts larger numbers first.',
    skills: ['immutability'],
  }),
  fillEx({
    slug: 'fill-factorial', title: 'Recursive factorial',
    prompt: 'Complete the base case and the recursive call.',
    template: 'function factorial(n) {\n  if (n ___ 1) return 1;\n  return n * factorial(___);\n}',
    blanks: [['<='], ['n - 1', 'n-1']],
    hints: ['The base case should also cover 0.', 'Each call must work on a smaller number.'],
    explanation: '`n <= 1` stops the recursion for both 1 and 0. Calling with `n - 1` shrinks the problem each time so the base case is always reached.',
    skills: ['recursion'],
  }),
  fillEx({
    slug: 'fill-sum-array', title: 'Recursive sum',
    prompt: 'Complete `sumArray(arr)` recursively: the sum is the first element plus the sum of the rest.',
    template: 'function sumArray(arr) {\n  if (arr.length === 0) return ___;\n  return arr[0] + sumArray(arr.___(1));\n}',
    blanks: [['0'], ['slice']],
    hints: ['What is the sum of no numbers?', 'Which non-mutating method returns everything from index 1 on?'],
    explanation: 'The sum of an empty array is 0, which is the base case. `arr.slice(1)` returns a new, shorter array without the first element, so every call moves toward the empty case.',
    skills: ['recursion'],
  }),
  fillEx({
    slug: 'fill-pipe-compose', title: 'pipe and compose',
    prompt: 'Fill in the array methods: `pipe` runs left to right, `compose` runs right to left.',
    template: 'const pipe = (...fns) => (x) => fns.___((acc, fn) => fn(acc), x);\nconst compose = (...fns) => (x) => fns.___((acc, fn) => fn(acc), x);',
    blanks: [['reduce'], ['reduceRight']],
    hints: ['One of these methods walks the array from the end.'],
    explanation: '`reduce` processes functions from first to last, which is `pipe`. `reduceRight` processes from last to first, which gives `compose`.',
    skills: [HOF],
  }),
  fillEx({
    slug: 'fill-this-bind', title: 'Keep this',
    prompt: 'Complete the method body and the line that hands the method out, so `inc()` still updates `counter.count`.',
    template: 'const counter = {\n  count: 0,\n  increment() {\n    ___.count += 1;\n  },\n};\nconst inc = counter.increment.___(counter);\ninc();',
    blanks: [['this'], ['bind']],
    hints: ['Inside a method, the object is reached through a keyword.', 'Which method returns a new function with `this` fixed?'],
    explanation: '`this.count` reads the object the method was called on. Because `inc()` is called without an object, `bind(counter)` is needed to fix `this` permanently.',
    skills: ['this-binding'],
  }),
  fillEx({
    slug: 'fill-retry-loop', title: 'Retry wrapper',
    prompt: 'Complete `retry(fn, attempts)`: call `fn` up to `attempts` times, return the first success, and throw the last error if every attempt fails.',
    template: 'function retry(fn, attempts) {\n  let lastError;\n  for (let i = 1; i <= ___; i++) {\n    try {\n      return fn();\n    } catch (err) {\n      lastError = err;\n    }\n  }\n  throw ___;\n}',
    blanks: [['attempts'], ['lastError']],
    hints: ['The loop counts from 1, so the comparison is inclusive.', 'Which variable remembers the most recent failure?'],
    explanation: 'Counting `i` from 1 through `attempts` inclusive makes exactly `attempts` calls. Each failure overwrites `lastError`, and after the loop the function throws it so callers still see why it failed.',
    skills: ['reliability', 'error-handling'],
  }),
  fillEx({
    slug: 'fill-backoff', title: 'Exponential backoff',
    prompt: 'Complete the delay formula so attempts 0, 1, 2, 3 wait 100, 200, 400, 800 ms.',
    template: 'function backoffDelay(attempt, base = 100) {\n  return base * 2 ** ___;\n}',
    blanks: [['attempt']],
    hints: ['Attempt 0 should wait exactly `base`.'],
    explanation: '`2 ** 0` is 1, so attempt 0 waits `base`; each later attempt doubles the wait. Doubling spaces retries out so a struggling service gets time to recover.',
    skills: ['reliability'],
  }),
  fillEx({
    slug: 'fill-vocab-functions', title: 'Function vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A function that takes or returns another function is called a ___-order function. A function passed in to be called later is a ___. A function that remembers variables from the scope where it was created forms a ___.',
    blanks: [['higher'], ['callback'], ['closure']],
    hints: ['These are the three key terms of the Higher-Order Functions module.'],
    explanation: 'Higher-order functions accept or return functions, callbacks are the functions handed to them, and closures are what let returned functions keep their configuration and state.',
    skills: [HOF, 'closures'],
  }),
  fillEx({
    slug: 'fill-vocab-recursion', title: 'Recursion vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Every recursive function needs a ___ case that returns without calling itself. Each call adds a frame to the call ___, and if recursion never stops you get a stack ___ error.',
    blanks: [['base'], ['stack'], ['overflow']],
    hints: ['Think of the error message "Maximum call stack size exceeded".'],
    explanation: 'The base case ends the recursion. Every pending call waits on the call stack, so endless recursion eventually overflows it.',
    skills: ['recursion'],
  }),
  fillEx({
    slug: 'fill-vocab-purity', title: 'Purity vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Mutating an argument, writing a log line, or reading the clock are all side ___. A pure function returns the same output for the same input, so it is ___. Changing data in place instead of making a copy is called ___.',
    blanks: [['effects'], ['deterministic', 'predictable'], ['mutation', 'mutating']],
    hints: ['The Pure Functions lesson uses all three words.'],
    explanation: 'Side effects reach outside the function. Determinism means the inputs fully decide the output. Mutation changes existing data, which is the most common hidden side effect.',
    skills: ['immutability'],
  }),
  fillEx({
    slug: 'fill-vocab-systems', title: 'Service wrapper vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word or abbreviation.',
    template: 'A random spread added to retry delays so clients do not retry in lockstep is called ___. The expiry time on a cache entry is its ___. A circuit breaker that is failing fast without calling the dependency is in the ___ state.',
    blanks: [['jitter'], ['ttl', 'time-to-live', 'time to live'], ['open']],
    hints: ['Think of the systems-view lesson: backoff, memoize with expiry, and the breaker states.'],
    explanation: 'Jitter spreads retries out over time. A TTL keeps a cache from serving stale data forever. An open breaker rejects calls immediately until its cooldown passes.',
    skills: ['reliability', 'system-design'],
  }),
]);

// ---------------------------------------------------------------- spot the bug
const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a description of how it misbehaves. Read the code, trace the example in your head, and click the line that causes the bug. Some snippets have two faulty lines; the prompt says so.

Function bugs are often about **when** and **where** something happens: a function called too early, state created in the wrong scope, a copy that is not really a copy, a \`this\` that depends on how a function was called.

### Worked example

\`\`\`js
function makeCounter() {
  return function () {
    let count = 0;
    count += 1;
    return count;
  };
}
\`\`\`

Symptom: every call returns \`1\`. Trace two calls: each call runs \`let count = 0\` again, then adds 1. The state is recreated on every call, so nothing is remembered. The fix moves the declaration up into \`makeCounter\`, so the buggy line is line 3, the \`let\`, not the \`return\` where the wrong number shows up.

### Common mistakes

- Clicking the line where the wrong value *shows up* instead of where it is *caused*.
- Assuming a function is pure because it returns a value. Check whether it also changes its inputs.
- Forgetting that \`this\` depends on the call site: the same method can work in one place and break in another.
`, [
  spotEx({
    slug: 'spot-called-too-early', title: 'Callback called too early', difficulty: 1,
    prompt: 'The last line throws `TypeError: NaN is not a function` instead of producing `[2, 4, 6]`. Click the buggy line.',
    code: code`
      const double = (n) => n * 2;
      const nums = [1, 2, 3];
      const doubled = nums.map(double());`,
    bugLines: [3],
    hints: ['Look at what is passed to `map`: a function, or the result of calling one?'],
    explanation: '`double()` runs immediately with no argument and returns `NaN`, so `map` receives `NaN` instead of a function. Pass `double` without parentheses.',
    skills: ['debugging', HOF],
  }),
  spotEx({
    slug: 'spot-foreach-return', title: 'Undefined result', difficulty: 1,
    prompt: '`doubleAll([1, 2])` returns `undefined` instead of `[2, 4]`. Click the buggy line.',
    code: code`
      function doubleAll(nums) {
        return nums.forEach((n) => n * 2);
      }`,
    bugLines: [2],
    hints: ['What does `forEach` return?'],
    explanation: '`forEach` ignores the callback\'s return values and always returns `undefined`. Use `map` to build a new array of results.',
    skills: ['debugging', 'data-transformation'],
  }),
  spotEx({
    slug: 'spot-filter-push', title: 'Array of booleans',
    prompt: '`myFilter([1, 2, 3, 4], (n) => n % 2 === 0)` returns `[true, true]` instead of `[2, 4]`. Click the buggy line.',
    code: code`
      function myFilter(arr, keep) {
        const out = [];
        for (const item of arr) {
          if (keep(item)) out.push(keep(item));
        }
        return out;
      }`,
    bugLines: [4],
    hints: ['What should be stored: the item, or the predicate\'s answer?'],
    explanation: 'Line 4 pushes the predicate\'s return value (`true`) instead of the item. The predicate decides whether to keep an item; the item is what gets kept.',
    skills: ['debugging', HOF],
  }),
  spotEx({
    slug: 'spot-reduce-no-initial', title: 'Object Object total',
    prompt: '`cartTotal([{ price: 5 }, { price: 7 }])` returns `"[object Object]7"` instead of `12`. Click the buggy line.',
    code: code`
      function cartTotal(items) {
        const total = items.reduce((sum, item) => sum + item.price);
        return total;
      }`,
    bugLines: [2],
    hints: ['What is `sum` on the first step when no initial value is given?'],
    explanation: 'Without an initial value, `reduce` starts with the first item object as `sum`, and object + number becomes string concatenation. Pass `0` as the second argument: `items.reduce((sum, item) => sum + item.price, 0)`.',
    skills: ['debugging', 'data-transformation'],
  }),
  spotEx({
    slug: 'spot-arrow-braces', title: 'Map of undefined',
    prompt: '`squares([1, 2, 3])` returns `[undefined, undefined, undefined]`. Click the buggy line.',
    code: code`
      function squares(nums) {
        return nums.map((n) => {
          n * n;
        });
      }`,
    bugLines: [3],
    hints: ['An arrow with a `{ }` body needs an explicit keyword to give back a value.'],
    explanation: 'With braces, the arrow body is a block, and line 3 computes `n * n` but never returns it. Write `return n * n;` or drop the braces for an implicit return.',
    skills: ['debugging', HOF],
  }),
  spotEx({
    slug: 'spot-shared-counter', title: 'Counters that leak into each other',
    prompt: 'Two counters from `makeCounter()` should be independent, but `a(); a(); b()` makes `b()` return `3`. Click the buggy line.',
    code: code`
      let count = 0;
      function makeCounter() {
        return function () {
          count += 1;
          return count;
        };
      }`,
    bugLines: [1],
    hints: ['Where should private state live so each factory call gets its own copy?'],
    explanation: '`count` is declared once at the top level, so every counter closes over the same variable. Declaring it inside `makeCounter` gives each call a fresh, private `count`.',
    skills: ['debugging', 'closures'],
  }),
  spotEx({
    slug: 'spot-var-loop', title: 'All threes',
    prompt: 'The code prints `[3, 3, 3]` instead of `[0, 1, 2]`. Click the buggy line.',
    code: code`
      const getters = [];
      for (var i = 0; i < 3; i++) {
        getters.push(() => i);
      }
      console.log(getters.map((get) => get()));`,
    bugLines: [2],
    hints: ['How many `i` variables exist with `var`?'],
    explanation: '`var` creates one function-scoped `i`, and every arrow closes over that same variable, which is 3 after the loop. `let` creates a new binding per iteration.',
    skills: ['debugging', 'closures'],
  }),
  spotEx({
    slug: 'spot-once-forgets', title: 'once runs every time',
    prompt: '`const init = once(setup)` should run `setup` only on the first call, but `setup` runs on every call. Click the buggy line.',
    code: code`
      function once(fn) {
        let result;
        return function (...args) {
          let called = false;
          if (called) return result;
          called = true;
          result = fn(...args);
          return result;
        };
      }`,
    bugLines: [4],
    hints: ['Which variable must survive from one call to the next?'],
    explanation: 'The flag is declared inside the returned function, so it resets to `false` on every call. It must live in `once`\'s scope next to `result` so the closure remembers it.',
    skills: ['debugging', 'closures'],
  }),
  spotEx({
    slug: 'spot-memo-first-arg', title: 'Wrong cached answer',
    prompt: 'With `const fastAdd = memoize(add)`, `fastAdd(1, 2)` returns 3, but then `fastAdd(1, 5)` also returns 3. Click the buggy line.',
    code: code`
      function memoize(fn) {
        const cache = new Map();
        return (...args) => {
          const key = args[0];
          if (!cache.has(key)) cache.set(key, fn(...args));
          return cache.get(key);
        };
      }`,
    bugLines: [4],
    hints: ['Do `(1, 2)` and `(1, 5)` produce different keys?'],
    explanation: 'The key uses only the first argument, so both calls share the key `1`. Build the key from all arguments, for example `JSON.stringify(args)`.',
    skills: ['debugging', 'memoization'],
  }),
  spotEx({
    slug: 'spot-partial-order', title: 'Arguments backwards',
    prompt: '`partial(divide, 10)(2)` should be `divide(10, 2)` = 5, but returns `0.2`. Click the buggy line.',
    code: code`
      const divide = (a, b) => a / b;
      function partial(fn, ...preset) {
        return function (...later) {
          return fn(...later, ...preset);
        };
      }`,
    bugLines: [4],
    hints: ['Which arguments were supplied first?'],
    explanation: 'Line 4 spreads the later arguments before the preset ones, computing `divide(2, 10)`. Partial application fixes the leading arguments, so `...preset` must come first.',
    skills: ['debugging', HOF],
  }),
  spotEx({
    slug: 'spot-alias-sort', title: 'Original array changed',
    prompt: 'After `const s = sortedCopy(scores)`, the caller\'s `scores` array is sorted too. Click the buggy line.',
    code: code`
      function sortedCopy(arr) {
        const copy = arr;
        copy.sort((a, b) => a - b);
        return copy;
      }`,
    bugLines: [2],
    hints: ['Does assigning an array to a new variable copy it?'],
    explanation: 'Line 2 copies only the reference, so `copy` and `arr` are the same array and `sort` mutates it in place. Use `[...arr]` to make a real copy. The mutation happens on line 3, but the cause is line 2.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-mutating-map', title: 'Old state changed',
    prompt: '`completeTodo(todos, 2)` returns the right result, but the original `todos` objects also show `done: true`, so a "previous state" view is wrong. Click the buggy line.',
    code: code`
      function completeTodo(todos, id) {
        return todos.map((todo) => {
          if (todo.id === id) todo.done = true;
          return todo;
        });
      }`,
    bugLines: [3],
    hints: ['`map` makes a new array, but are the objects inside new?'],
    explanation: 'Line 3 assigns into the existing todo object, which the caller still holds. Return a new object instead: `todo.id === id ? { ...todo, done: true } : todo`.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-sumto-base', title: 'Stack overflow at zero',
    prompt: '`sumTo(3)` returns 6, but `sumTo(0)` throws `RangeError: Maximum call stack size exceeded` instead of returning 0. Click the buggy line.',
    code: code`
      function sumTo(n) {
        if (n === 1) return 1;
        return n + sumTo(n - 1);
      }`,
    bugLines: [2],
    hints: ['Trace `sumTo(0)`: which values of n does it visit?'],
    explanation: 'Starting at 0, the calls go to -1, -2, and so on, never hitting `n === 1`. The base case should be `if (n <= 0) return 0;`, which covers 0 and still gives 6 for `sumTo(3)`.',
    skills: ['debugging', 'recursion'],
  }),
  spotEx({
    slug: 'spot-tree-search', title: 'Search never finds deep values',
    prompt: '`contains(tree, 7)` returns `false` even though 7 is in a grandchild node. It finds values in the root correctly. Click the buggy line.',
    code: code`
      function contains(node, target) {
        if (node.value === target) return true;
        for (const child of node.children) {
          contains(child, target);
        }
        return false;
      }`,
    bugLines: [4],
    hints: ['The recursive call returns an answer. What happens to it?'],
    explanation: 'Line 4 makes the recursive call but throws away its result, so a `true` found deeper never reaches the caller. Write `if (contains(child, target)) return true;`.',
    skills: ['debugging', 'recursion'],
  }),
  spotEx({
    slug: 'spot-pipe-reduce-right', title: 'Steps in the wrong order',
    prompt: 'With `add1 = (n) => n + 1` and `double = (n) => n * 2`, `pipe(add1, double)(3)` should be 8 but returns 7. Click the buggy line.',
    code: code`
      function pipe(...fns) {
        return function (value) {
          return fns.reduceRight((acc, fn) => fn(acc), value);
        };
      }`,
    bugLines: [3],
    hints: ['7 is `add1(double(3))`. Which direction did the steps run?'],
    explanation: '`reduceRight` applies the last function first, which is `compose`. `pipe` must use `reduce` so the functions run left to right: `double(add1(3))` = 8.',
    skills: ['debugging', HOF],
  }),
  spotEx({
    slug: 'spot-pipe-no-initial', title: 'Pipeline returns NaN',
    prompt: '`pipe(add1, double)(3)` returns `NaN` instead of 8. Click the buggy line.',
    code: code`
      function pipe(...fns) {
        return function (value) {
          return fns.reduce((acc, fn) => fn(acc));
        };
      }`,
    bugLines: [3],
    hints: ['Where does `value` enter the reduction?'],
    explanation: 'Without `value` as the initial accumulator, `reduce` starts with `add1` (a function) as `acc` and calls `double(add1)`, which is `NaN`. Pass `value` as the second argument to `reduce`.',
    skills: ['debugging', HOF],
  }),
  spotEx({
    slug: 'spot-arrow-method', title: 'Count stays at zero',
    prompt: 'After `counter.increment()` runs twice, `counter.count` is still `0`. Click the buggy line.',
    code: code`
      const counter = {
        count: 0,
        increment: () => {
          this.count += 1;
        },
      };`,
    bugLines: [3],
    hints: ['Does an arrow function get `this` from the call site?'],
    explanation: 'An arrow function has no `this` of its own, so `this` inside it is the surrounding scope\'s, not `counter`. Use method shorthand `increment() { ... }`. The broken update is on line 4, but the cause is the arrow on line 3.',
    skills: ['debugging', 'this-binding'],
  }),
  spotEx({
    slug: 'spot-detached-method', title: 'Detached method',
    prompt: 'Calling `handler("save")` throws `TypeError: Cannot read properties of undefined (reading \'prefix\')`. Click the buggy line.',
    code: code`
      const logger = {
        prefix: "[app]",
        log(msg) {
          return this.prefix + " " + msg;
        },
      };
      const handler = logger.log;
      handler("save");`,
    bugLines: [7],
    hints: ['How is `handler` called: with an object in front of the dot, or alone?'],
    explanation: 'Line 7 pulls the method off the object, so the later plain call has `this` undefined. Bind it: `const handler = logger.log.bind(logger);`. The error appears on line 4, but the cause is line 7.',
    skills: ['debugging', 'this-binding'],
  }),
  spotEx({
    slug: 'spot-retry-two-bugs', title: 'Retry gives up early and swallows errors',
    prompt: 'This wrapper has **two** bugs. `retry(fn, 3)` calls `fn` only twice, and when every attempt fails it returns the error object instead of throwing. Click both buggy lines.',
    code: code`
      function retry(fn, attempts) {
        let lastError;
        for (let i = 1; i < attempts; i++) {
          try {
            return fn();
          } catch (err) {
            lastError = err;
          }
        }
        return lastError;
      }`,
    bugLines: [3, 10],
    hints: ['Count the iterations when `i` starts at 1 and `attempts` is 3.', 'How should a total failure reach the caller?'],
    explanation: 'Line 3 uses `<` with a counter starting at 1, so it runs `attempts - 1` times; it should be `<=`. Line 10 returns the error as if it were a success value; it should `throw lastError` so callers can catch it.',
    skills: ['debugging', 'reliability'],
  }),
  spotEx({
    slug: 'spot-breaker-two-bugs', title: 'Circuit breaker that never recovers',
    prompt: 'This breaker should open after `limit` consecutive failures and reset its count after any success. It has **two** bugs: it opens after scattered failures even with successes in between, and once open it never lets a call through again, even after `cooldown` ms. Click both buggy lines.',
    code: code`
      function makeBreaker(fn, limit, cooldown, now) {
        let failures = 0;
        let openedAt = null;
        return function (...args) {
          if (openedAt !== null && now() - openedAt >= cooldown) failures = 0;
          if (openedAt !== null) throw new Error("circuit open");
          try {
            const result = fn(...args);
            if (failures > 0) failures -= 1;
            return result;
          } catch (err) {
            failures += 1;
            if (failures >= limit) openedAt = now();
            throw err;
          }
        };
      }`,
    bugLines: [5, 9],
    hints: ['What should a success do to the failure count: shrink it, or clear it?', 'When the cooldown passes, which variable must change for calls to flow again?'],
    explanation: 'Line 9 only decrements `failures` on success, so scattered failures still add up to the limit; it should reset with `failures = 0`. Line 5 clears the failure count when the cooldown passes but leaves `openedAt` set, so line 6 keeps throwing forever; it should reset `openedAt = null` to let a trial call through.',
    skills: ['debugging', 'reliability'],
  }),
]);

// ---------------------------------------------------------------- matching
const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas: a term and its meaning, an expression and its result, a problem and the pattern that solves it. This course has several families of look-alike ideas (\`map\` vs \`forEach\`, \`pipe\` vs \`compose\`, \`once\` vs \`memoize\`, the different ways \`this\` gets its value). Seeing them side by side is how you learn to tell them apart.

### Worked example

Match each call style with the value of \`this\` inside a regular function \`f\`:

- \`obj.f()\` → \`obj\`, because the object before the dot is the receiver.
- \`const g = obj.f; g()\` → \`undefined\` in strict mode, because there is no receiver.
- \`f.call(other)\` → \`other\`, because \`call\` sets \`this\` explicitly.

Start with the pair you are surest of. Each one you place removes an option and makes the rest easier.

### Common mistakes

- Guessing early. Do the pairs you are sure of first, then reason about the rest.
- Matching on a shared word instead of the meaning. Read each right-hand option as a complete statement.
`, [
  matchEx({
    slug: 'match-array-returns', title: 'What array methods return',
    prompt: 'Match each method call with what it returns.',
    pairs: [['`arr.map(fn)`', 'A new array of the same length'], ['`arr.filter(fn)`', 'A new array of the items that passed'], ['`arr.find(fn)`', 'The first matching item, or undefined'], ['`arr.some(fn)`', 'true if at least one item passes'], ['`arr.forEach(fn)`', 'Always undefined'], ['`arr.reduce(fn, init)`', 'A single accumulated value']],
    hints: ['Start with `forEach`; it is the odd one out.'],
    explanation: 'Each callback-taking method has a different contract. `map` transforms, `filter` selects, `find` returns one item, `some` answers yes or no, `reduce` folds everything into one value, and `forEach` exists only for side effects.',
    skills: [HOF, 'data-transformation'],
  }),
  matchEx({
    slug: 'match-hof-terms', title: 'Core vocabulary',
    prompt: 'Match each term with its definition.',
    pairs: [['Callback', 'A function handed to another function to be called later'], ['Higher-order function', 'Takes a function as input or returns one'], ['Closure', 'A function plus the variables it captured where it was created'], ['Factory', 'Builds and returns a new configured function'], ['Partial application', 'Fixes some arguments now and takes the rest later']],
    explanation: 'These five terms describe one idea from different angles: functions are values that can be passed in (callbacks), produced (factories), and configured (partial application), and closures are what make the produced functions remember their setup.',
    skills: [HOF, 'closures'],
  }),
  matchEx({
    slug: 'match-wrappers', title: 'Closure-powered wrappers',
    prompt: 'Match each wrapper with what it does.',
    pairs: [['`once(fn)`', 'Runs fn the first time, then repeats that result'], ['`memoize(fn)`', 'Caches a result per distinct argument'], ['`makeLimiter(fn, 3)`', 'Allows only the first three calls through'], ['`spy(fn)`', 'Records every call for a test to inspect'], ['`withTiming(fn, now, record)`', 'Measures how long each call takes']],
    hints: ['Each wrapper keeps different private state: a flag, a cache, a counter, a log, a clock reading.'],
    explanation: 'All five wrappers return a function with the same call shape as `fn`, and each closes over its own state. That is the general recipe for adding behavior around a function without changing it.',
    skills: ['closures', HOF],
  }),
  matchEx({
    slug: 'match-closure-outputs', title: 'Closure outputs', difficulty: 2,
    prompt: 'Assume `makeCounter()` returns a function that counts 1, 2, 3, ... and `makeAdder(x)` returns `(y) => x + y`. Match each snippet with its result.',
    pairs: [['`const c = makeCounter(); c(); c()`', '2'], ['`const a = makeCounter(); const b = makeCounter(); a(); b()`', '1'], ['`makeAdder(10)(5)`', '15'], ['`const add3 = makeAdder(3); add3(add3(0))`', '6']],
    hints: ['Each `makeCounter()` call creates a new, separate count.'],
    explanation: 'The second call on the same counter returns 2. Two counters from separate factory calls have separate state, so `b()` starts at 1. Adders capture `x` and add it to each argument: 10 + 5 = 15, and 3 + (3 + 0) = 6.',
    skills: ['closures'],
  }),
  matchEx({
    slug: 'match-pure-alternatives', title: 'Pure alternatives',
    prompt: 'Match each mutating operation with its non-mutating replacement.',
    pairs: [['`arr.push(x)`', '[...arr, x]'], ['`arr.sort(cmp)`', '[...arr].sort(cmp)'], ['`obj.done = true`', '{ ...obj, done: true }'], ['`arr.splice(i, 1)`', 'arr.filter((_, j) => j !== i)'], ['`arr[i] = v`', 'arr.map((x, j) => (j === i ? v : x))'], ['`delete obj.key`', 'const { key, ...rest } = obj']],
    hints: ['Spread copies; `filter` removes; `map` replaces.'],
    explanation: 'Each replacement builds a new array or object and leaves the original alone. Spread handles adds and copies, `filter` handles removals, `map` handles replacing one element, and rest destructuring removes a property.',
    skills: ['immutability'],
  }),
  matchEx({
    slug: 'match-recursion-parts', title: 'Parts of recursion',
    prompt: 'Match each term with what it means.',
    pairs: [['Base case', 'Returns an answer without calling itself'], ['Recursive case', 'Solves a smaller version of the same problem'], ['Call stack', 'Holds every call that is still waiting to finish'], ['Stack overflow', 'What happens when the calls never stop']],
    explanation: 'A recursive function needs both cases: the base case stops, and the recursive case shrinks the problem toward it. Waiting calls pile up on the call stack, and endless recursion overflows it.',
    skills: ['recursion'],
  }),
  matchEx({
    slug: 'match-base-cases', title: 'Pick the base case', difficulty: 2,
    prompt: 'Match each recursive function with its natural base case.',
    pairs: [['`factorial(n)`', 'n <= 1 returns 1'], ['`sumArray(arr)`', 'An empty array returns 0'], ['`fib(n)`', 'n < 2 returns n'], ['`reverseString(s)`', 'The empty string returns ""'], ['`treeSum(node)`', 'A node with no children returns its value']],
    hints: ['Ask: what is the smallest input whose answer you know without any work?'],
    explanation: 'A base case is the smallest input with an obvious answer. For numbers it is a small n, for arrays and strings it is the empty one, and for trees it is a leaf.',
    skills: ['recursion'],
  }),
  matchEx({
    slug: 'match-pipe-results', title: 'pipe and compose results', difficulty: 2,
    prompt: 'With `add1 = (n) => n + 1` and `double = (n) => n * 2`, match each expression with its result.',
    pairs: [['`pipe(add1, double)(3)`', '8'], ['`compose(add1, double)(3)`', '7'], ['`pipe()(5)`', '5'], ['`pipe(double, add1, double)(1)`', '6'], ['`compose(double, double)(10)`', '40']],
    hints: ['`pipe` runs left to right; `compose` runs right to left.', 'An empty pipe returns its input unchanged.'],
    explanation: '`pipe(add1, double)(3)` is `double(4)` = 8, while `compose` applies `double` first: `add1(6)` = 7. With no functions, `reduce` returns the starting value. The others follow the same left-to-right or right-to-left rule.',
    skills: [HOF],
  }),
  matchEx({
    slug: 'match-this-values', title: 'What is this?', difficulty: 2,
    prompt: 'For a regular (non-arrow) method `f` defined on `obj`, match each way of calling it with the value of `this`. Assume strict mode.',
    pairs: [['`obj.f()`', 'obj'], ['`const g = obj.f; g()`', 'undefined'], ['`obj.f.call(other)`', 'other'], ['`const h = obj.f.bind(cfg); h()`', 'cfg'], ['An arrow function written inside `f`', 'Whatever this is inside f']],
    hints: ['Regular functions take `this` from the call; arrows take it from where they were written.'],
    explanation: 'A regular function gets `this` from the call site: the object before the dot, or nothing at all. `call` and `bind` set it explicitly, and `bind` makes it permanent. Arrow functions have no `this` of their own and use the enclosing one.',
    skills: ['this-binding'],
  }),
  matchEx({
    slug: 'match-bug-fixes', title: 'Bug to fix',
    prompt: 'Match each common function bug with its fix.',
    pairs: [['`map(double())` throws', 'Pass the function without calling it'], ['Loop callbacks all see the last index', 'Declare the loop variable with let'], ['An arrow method cannot see its object', 'Use method shorthand instead'], ['`reduce` over objects returns a string', 'Give reduce an initial value'], ['A method passed as a callback loses this', 'Bind it to its object first'], ['Recursion overflows the stack', 'Add a reachable base case']],
    explanation: 'Each fix targets the cause, not the symptom: pass references not results, give each iteration its own binding, let methods get a call-site `this`, start accumulators explicitly, fix `this` with `bind`, and make recursion terminate.',
    skills: ['debugging'],
  }),
  matchEx({
    slug: 'match-service-wrappers', title: 'Wrappers for healthy services',
    prompt: 'Match each wrapper from the systems-view lesson with the problem it solves.',
    pairs: [['Timing wrapper', 'Find out which calls are slow'], ['Retry with backoff', 'Survive brief, temporary failures'], ['Memoize with a TTL', 'Skip repeat lookups without serving stale data forever'], ['Fixed-window rate limiter', 'Cap how many requests a client makes per minute'], ['Circuit breaker', 'Stop hammering a dependency that is down'], ['Middleware chain', 'Run shared steps like auth on every request']],
    hints: ['Think of the failure each one prevents.'],
    explanation: 'Each wrapper is a higher-order function with a little closure state. Timing records durations, retries absorb transient errors, a TTL cache trades freshness for speed, a rate limiter enforces quotas, a breaker fails fast, and middleware applies shared steps in order.',
    skills: ['system-design', 'reliability'],
  }),
  matchEx({
    slug: 'match-breaker-states', title: 'Circuit breaker states',
    prompt: 'Match each circuit breaker state with its behavior.',
    pairs: [['Closed', 'Calls pass through; failures are counted'], ['Open', 'Calls fail immediately without reaching the dependency'], ['Half-open', 'One trial call is allowed to test recovery']],
    explanation: 'A breaker starts closed, opens after too many consecutive failures, and after a cooldown moves to half-open. A successful trial closes it again; a failed trial reopens it.',
    skills: ['reliability'],
  }),
]);

// ---------------------------------------------------------------- worked examples
const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, and it works best when you stay active.

At each checkpoint, **predict the next step before you reveal it**. Predicting and then checking is far stronger than reading passively. When your prediction is wrong, stop and find the exact idea you missed.

### Worked example

Here is the routine on a tiny problem, "write \`twice(fn)\`, which returns a function that calls \`fn\` two times":

1. Read the step: "\`twice\` must return a function."
2. Checkpoint: *what does the returned function close over?* Predict: \`fn\`.
3. Reveal: the next step shows \`return () => { fn(); fn(); };\`, which confirms the prediction. The closure keeps \`fn\` available after \`twice\` returns.

The examples below follow the course in order: callbacks, closures, factories, pure updates, recursion, composition, \`this\`, and service wrappers.

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you won't learn much from the example.
- Reading the final code only. The reasoning between the steps is the part you will reuse on new problems.
`, [
  stepsEx({
    slug: 'worked-my-map', title: 'Reimplementing map', difficulty: 1,
    prompt: 'Goal: write `myMap(arr, fn)` that behaves like `arr.map(fn)`, including passing the index.',
    steps: [
      { text: '`map` returns a **new** array with one result per element. So start with an empty output array and a loop over the input.',
        question: 'Inside the loop, what do you push onto the output array?', options: ['`arr[i]`', '`fn(arr[i], i)`', '`fn`'], answer: 1 },
      { text: 'Push the callback\'s return value: `out.push(fn(arr[i], i))`. The callback decides what each element becomes; passing `i` matches the real `map`, whose callbacks receive the index as the second argument.',
        question: 'What should `myMap([], fn)` return?', options: ['`undefined`', '`[]`', 'It should throw'], answer: 1 },
      { text: 'An empty input skips the loop, so the function returns the empty `out` array. No special case needed. Final version:\n\n' + js(code`
        function myMap(arr, fn) {
          const out = [];
          for (let i = 0; i < arr.length; i++) {
            out.push(fn(arr[i], i));
          }
          return out;
        }`) },
    ],
    hints: ['A map never changes the length of the array.'],
    explanation: 'The loop owns the iteration and the callback owns the transformation. That split, general shape in the higher-order function and specific step in the callback, is the core idea of the whole first module.',
    skills: [HOF, 'data-transformation'],
  }),
  stepsEx({
    slug: 'worked-counter-factory', title: 'Independent counters',
    prompt: 'Goal: `makeCounter(start = 0)` returns a function that returns `start + 1`, `start + 2`, ... on each call. Two counters must not affect each other.',
    steps: [
      { text: 'The count must survive between calls, so it cannot live inside the function that gets called. Put it in the factory\'s scope: `let count = start;`.',
        question: 'Where does the returned function find `count` when it runs later?', options: ['In the global scope', 'In the closure over makeCounter\'s scope', 'It gets a fresh copy of the count on each call'], answer: 1 },
      { text: 'The returned function closes over the factory\'s variables. Each call to `makeCounter` creates a new scope, so each counter has its own `count`.\n\n' + js(code`
        function makeCounter(start = 0) {
          let count = start;
          return () => {
            count += 1;
            return count;
          };
        }`),
        question: 'With `const a = makeCounter(); const b = makeCounter(10);`, what does `a(); a(); b();` return from the `b()` call?', options: ['3', '11', '13'], answer: 1 },
      { text: '`b` has its own `count`, starting at 10, so its first call returns 11. The two `a()` calls changed only `a`\'s variable. If `count` were declared at the top level instead, both counters would share it and `b()` would return 3.' },
    ],
    hints: ['Each factory call creates a new scope.'],
    explanation: 'State declared inside a factory is private to each returned function. That is the difference between a closure counter and a shared global counter.',
    skills: ['closures'],
  }),
  stepsEx({
    slug: 'worked-once', title: 'Designing once(fn)',
    prompt: 'Goal: `once(fn)` returns a wrapper that calls `fn` the first time and returns that first result on every later call, without calling `fn` again.',
    steps: [
      { text: 'The wrapper needs memory between calls, so it is a closure. Two pieces of state are needed: whether `fn` has run, and what it returned.',
        question: 'Why not just check `if (result !== undefined)` instead of keeping a separate flag?', options: ['It would be slower', '`fn` might legitimately return `undefined`, and then it would run again', 'Closures cannot hold undefined, so the cached result would always be lost'], answer: 1 },
      { text: 'A separate boolean flag is safer: a setup function that returns nothing would otherwise run on every call. Now write the wrapper.\n\n' + js(code`
        function once(fn) {
          let called = false;
          let result;
          return function (...args) {
            if (!called) {
              called = true;
              result = fn(...args);
            }
            return result;
          };
        }`),
        question: 'What does `const f = once((x) => x * 2); f(5); f(100);` return from the second call?', options: ['200', '10', 'undefined'], answer: 1 },
      { text: 'The second call skips `fn` and returns the saved result, 10. Later arguments are ignored. That is exactly what you want for one-time setup such as opening a database connection: everyone gets the same connection.' },
    ],
    hints: ['Think about functions that return nothing.'],
    explanation: '`once` keeps a flag and a saved result in its closure. Using a flag instead of testing the result handles functions that return `undefined`, and `...args` forwards whatever arguments the first call receives.',
    skills: ['closures', HOF],
  }),
  stepsEx({
    slug: 'worked-memoize-multi', title: 'Memoizing a two-argument function',
    prompt: 'Goal: memoize `slowAdd(a, b)` so repeated calls with the same pair skip the slow work.',
    steps: [
      { text: 'A single-argument memoizer uses the argument as the `Map` key. With two arguments you need one key for the whole argument list.',
        question: 'What key does `String([1, 2])` give, and what about `String([{ id: 1 }])` vs `String([{ id: 2 }])`?', options: ['"1,2", and two different strings for the objects', '"1,2", and "[object Object]" for both objects', 'An error for the objects'], answer: 1 },
      { text: '`String` turns every object into `"[object Object]"`, so different objects would collide. `JSON.stringify(args)` keeps the contents, for example `[{"id":1}]`. Use it for plain-data arguments.\n\n' + js(code`
        function memoize(fn) {
          const cache = new Map();
          return (...args) => {
            const key = JSON.stringify(args);
            if (!cache.has(key)) cache.set(key, fn(...args));
            return cache.get(key);
          };
        }`),
        question: 'If `slowAdd` counted its calls, how many real calls happen for `m(1, 2); m(1, 2); m(2, 1);`?', options: ['1', '2', '3'], answer: 1 },
      { text: '`(1, 2)` runs once and is cached; the repeat is a cache hit. `(2, 1)` has a different key, `"[2,1]"`, so it runs too. Total: 2. Remember the limit: memoize only pure functions, or add a TTL when results can change.' },
    ],
    hints: ['Argument order is part of the key.'],
    explanation: 'The cache key must capture every argument. `JSON.stringify` works for plain data, and the `Map` in the closure persists between calls. Caching is only correct when the same inputs really give the same output.',
    skills: ['memoization'],
  }),
  stepsEx({
    slug: 'worked-url-builder', title: 'A URL builder factory',
    prompt: 'Goal: `makeUrlBuilder(base)` returns `(path, params) => string`. `makeUrlBuilder("https://api.dev")("/users", { page: 2 })` gives `"https://api.dev/users?page=2"`, and an empty params object adds no `?`.',
    steps: [
      { text: 'This is a factory: configure the base once, use it many times. The returned function closes over `base`.',
        question: 'How do you turn `{ page: 2, sort: "name" }` into `"page=2&sort=name"`?', options: ['`Object.entries(params).map(([k, v]) => k + "=" + v).join("&")`', '`String(params)`', '`params.join("&")`'], answer: 0 },
      { text: '`Object.entries` gives `[key, value]` pairs, `map` formats each, and `join("&")` glues them. (Real code would also encode values with `encodeURIComponent`.)',
        question: 'With `params = {}`, what does that expression produce, and what should the URL look like?', options: ['"", and the URL should have no "?"', 'undefined, so it throws', '"?", so every such URL ends in a bare "?"'], answer: 0 },
      { text: 'An empty object gives an empty string, so only add `?` when there is a query. Final version:\n\n' + js(code`
        function makeUrlBuilder(base) {
          return (path, params = {}) => {
            const query = Object.entries(params)
              .map(([k, v]) => k + "=" + encodeURIComponent(v))
              .join("&");
            return base + path + (query ? "?" + query : "");
          };
        }`) },
    ],
    hints: ['Handle the empty query separately.'],
    explanation: 'The factory captures configuration (`base`) in a closure, and the returned function does the per-call work. Building the query with `entries`, `map`, and `join` combines the callback skills from module one.',
    skills: ['closures', HOF],
  }),
  stepsEx({
    slug: 'worked-cart-reducer', title: 'A pure cart reducer',
    prompt: 'Goal: `addItem(cart, item)` returns a new cart. If the item id is already present, increase its `qty` by 1; otherwise append the item with `qty: 1`. The input cart must never change.',
    steps: [
      { text: 'First check whether the item is already in the cart: `const exists = cart.some((line) => line.id === item.id);`.',
        question: 'If it exists, which tool builds the new cart with one line changed?', options: ['`cart.find(...)` to get the matching line, and then `line.qty++`', '`cart.map(...)` returning a new object for the matching line', '`cart.push(...)`'], answer: 1 },
      { text: '`map` builds a new array; for the matching line return `{ ...line, qty: line.qty + 1 }`, and return other lines unchanged. `line.qty++` would mutate the caller\'s object.',
        question: 'If it does not exist, which expression appends without mutating?', options: ['`cart.push({ ...item, qty: 1 })`', '`[...cart, { ...item, qty: 1 }]`', '`cart.length += 1`'], answer: 1 },
      { text: 'Spread into a new array. (`concat` would also work; `push` mutates.) Final version:\n\n' + js(code`
        function addItem(cart, item) {
          const exists = cart.some((line) => line.id === item.id);
          if (exists) {
            return cart.map((line) =>
              line.id === item.id ? { ...line, qty: line.qty + 1 } : line
            );
          }
          return [...cart, { ...item, qty: 1 }];
        }`) },
    ],
    hints: ['Every change creates a new array or object.'],
    explanation: 'Both branches return new data: `map` with a spread for updates, array spread for appends. Untouched lines are reused, which is safe because nothing mutates them. This is the reducer style used later for UI state.',
    skills: ['immutability'],
  }),
  stepsEx({
    slug: 'worked-max-depth', title: 'Maximum depth of a tree',
    prompt: 'Goal: `maxDepth(node)` returns the number of levels in a tree of `{ value, children }` nodes. A single node has depth 1.',
    steps: [
      { text: 'Think recursively: the depth of a tree is 1 (this node) plus the depth of its deepest child subtree.',
        question: 'What is the base case?', options: ['A node with no children has depth 1', 'A node with no children has depth 0', 'There is no base case'], answer: 0 },
      { text: 'A leaf has depth 1. For other nodes, compute each child\'s depth recursively and keep the largest.',
        question: 'How do you get the largest child depth from `node.children`?', options: ['`Math.max(...node.children.map(maxDepth))`', '`node.children.length`', '`maxDepth(node.children[0])`'], answer: 0 },
      { text: '`map(maxDepth)` turns each child into its depth, and `Math.max(...)` picks the largest. Only checking the first child or counting children would miss deeper branches. Final version:\n\n' + js(code`
        function maxDepth(node) {
          if (node.children.length === 0) return 1;
          return 1 + Math.max(...node.children.map(maxDepth));
        }`) },
    ],
    hints: ['The answer for a node depends on answers for its children.'],
    explanation: 'Tree recursion follows the shape of the data: answer for a leaf directly, otherwise combine the children\'s answers. Passing `maxDepth` itself to `map` is functions-as-values and recursion working together.',
    skills: ['recursion'],
  }),
  stepsEx({
    slug: 'worked-deep-flatten', title: 'Flattening nested arrays',
    prompt: 'Goal: `flatten([1, [2, [3, [4]]], 5])` returns `[1, 2, 3, 4, 5]` for any depth of nesting.',
    steps: [
      { text: 'Walk the array. Plain values go straight into the output.',
        question: 'What should happen when the current item is itself an array?', options: ['Push it as is', 'Flatten it recursively, then add its items', 'Skip it'], answer: 1 },
      { text: 'A nested array is the same problem, only smaller, so call `flatten(item)` on it. That returns a flat array.',
        question: 'Given `const inner = flatten(item)`, how do you add its items to `out`?', options: ['`out.push(inner)`', '`out.push(...inner)`', '`out = inner`'], answer: 1 },
      { text: 'Spreading pushes each item individually; `out.push(inner)` would keep a nested array. Final version:\n\n' + js(code`
        function flatten(arr) {
          const out = [];
          for (const item of arr) {
            if (Array.isArray(item)) out.push(...flatten(item));
            else out.push(item);
          }
          return out;
        }`) + '\n\nThe base case is implicit: an array with no nested arrays never recurses.' },
    ],
    hints: ['A nested array is a smaller version of the same problem.'],
    explanation: 'Recursion handles unknown depth naturally because each call only deals with one level. The spread turns the recursive result into individual elements.',
    skills: ['recursion'],
  }),
  stepsEx({
    slug: 'worked-pipe', title: 'From pipe2 to pipe(...fns)',
    prompt: 'Goal: generalize `pipe2(f, g)` = `(x) => g(f(x))` to any number of functions.',
    steps: [
      { text: 'With three functions, `pipe(f, g, h)(x)` is `h(g(f(x)))`. Each function receives the previous result.',
        question: 'Which array method threads a value through a list, carrying a result from step to step?', options: ['`map`', '`reduce`', '`filter`'], answer: 1 },
      { text: '`reduce` carries an accumulator: here the accumulator is the value flowing through, and each step applies the next function to it.\n\n' + js('const pipe = (...fns) => (x) => fns.reduce((acc, fn) => fn(acc), x);'),
        question: 'What does `pipe()(42)` return?', options: ['`undefined`', '`42`', 'It throws a TypeError'], answer: 1 },
      { text: 'With no functions, `reduce` returns its initial value, so the empty pipe is the identity function and returns 42. Without `x` as the initial value it would throw on an empty array. To build `compose`, swap `reduce` for `reduceRight`.' },
    ],
    hints: ['The accumulator is the value, not a function.'],
    explanation: '`pipe` is `reduce` over functions: start with the input and apply each function in order. Passing the input as the initial value makes the empty pipe safe and keeps the first function from being treated as data.',
    skills: [HOF],
  }),
  stepsEx({
    slug: 'worked-this-callback', title: 'Keeping this inside a callback',
    prompt: 'Goal: fix `cart.totals()` so it returns each price with the cart\'s discount applied.\n\n' + js(code`
      const cart = {
        discount: 0.1,
        prices: [10, 20],
        totals() {
          return this.prices.map(function (p) {
            return p * (1 - this.discount);
          });
        },
      };`),
    steps: [
      { text: '`cart.totals()` is called with `cart` before the dot, so inside `totals`, `this` is `cart` and `this.prices` works.',
        question: 'What is `this` inside the `function (p) { ... }` callback that `map` calls?', options: ['`cart`', '`undefined` (strict mode), so `this.discount` throws', 'The prices array'], answer: 1 },
      { text: '`map` calls the callback as a plain function, so a regular function gets no receiver: `this` is `undefined` and `this.discount` throws a TypeError.',
        question: 'Which change fixes it most simply?', options: ['Make the callback an arrow function', 'Make `totals` an arrow function', 'Rename `this` to `self` in the callback only'], answer: 0 },
      { text: 'An arrow callback has no `this` of its own, so it uses `totals`\'s `this`, which is `cart`:\n\n' + js(code`
        totals() {
          return this.prices.map((p) => p * (1 - this.discount));
        },`) + '\n\nMaking `totals` itself an arrow would break the outer `this` instead. `cart.totals()` now returns `[9, 18]`.' },
    ],
    hints: ['Who calls the callback, and how?'],
    explanation: 'Regular functions get `this` from how they are called, and `map` calls callbacks without a receiver. Arrow callbacks inherit `this` from the enclosing method, which is exactly what a callback inside a method needs.',
    skills: ['this-binding'],
  }),
  stepsEx({
    slug: 'worked-retry-backoff', title: 'Retry with exponential backoff',
    prompt: 'Goal: compute the waits for a retry schedule. `backoffSchedule(retries, base, max)` returns the delay before each retry: double each time, starting at `base`, never above `max`.',
    steps: [
      { text: 'Retry number `i` (starting at 0) waits `base * 2 ** i`. With `base = 100`: 100, 200, 400, 800, ...',
        question: 'With `max = 500`, what should retry 3 wait?', options: ['800', '500', '0'], answer: 1 },
      { text: 'Cap each delay with `Math.min(max, base * 2 ** i)`, so retry 3 waits 500 instead of 800. A cap keeps a long outage from producing absurd waits.',
        question: 'Why do production systems also add *jitter* (a random spread) to these delays?', options: ['To make every retry slower on purpose, which protects the server', 'So many clients do not all retry at the same instant', 'Because timers are inaccurate'], answer: 1 },
      { text: 'Without jitter, every client that failed at the same moment retries at the same moment and can knock the recovering service over again. Inject `random()` so tests stay deterministic. Final schedule function:\n\n' + js(code`
        function backoffSchedule(retries, base, max) {
          const delays = [];
          for (let i = 0; i < retries; i++) {
            delays.push(Math.min(max, base * 2 ** i));
          }
          return delays;
        }
        // backoffSchedule(5, 100, 500) -> [100, 200, 400, 500, 500]`) },
    ],
    hints: ['`2 ** 0` is 1.'],
    explanation: 'Exponential backoff doubles the wait each retry, a cap bounds it, and jitter spreads clients apart. Keeping the schedule a pure function of its inputs makes it trivial to test.',
    skills: ['reliability'],
  }),
  stepsEx({
    slug: 'worked-rate-limiter', title: 'A fixed-window rate limiter',
    prompt: 'Goal: `makeLimiter(limit, windowMs, now)` returns `allow()`, which returns `true` for at most `limit` calls per window of `windowMs` milliseconds, then `false` until the next window.',
    steps: [
      { text: 'The limiter needs memory: when the current window started, and how many calls it has allowed. Both live in the closure: `let windowStart = now(); let count = 0;`.',
        question: 'On each call, what must be checked first?', options: ['Whether `count` is still below `limit`', 'Whether the current window has ended', 'Nothing; just increment'], answer: 1 },
      { text: 'If `now() - windowStart >= windowMs`, a new window has begun: reset `windowStart = now()` and `count = 0`. Only then compare against the limit.',
        question: 'With `limit = 2` and `windowMs = 1000`, starting at t = 0, what do calls at t = 0, 10, 20, 1000 return?', options: ['true, true, true, true', 'true, true, false, true', 'true, false, false, true'], answer: 1 },
      { text: 'Two calls fit in the first window, the third is rejected, and at t = 1000 a new window starts. Final version:\n\n' + js(code`
        function makeLimiter(limit, windowMs, now) {
          let windowStart = now();
          let count = 0;
          return function allow() {
            if (now() - windowStart >= windowMs) {
              windowStart = now();
              count = 0;
            }
            if (count >= limit) return false;
            count += 1;
            return true;
          };
        }`) },
    ],
    hints: ['Reset the window before checking the limit.'],
    explanation: 'A fixed-window limiter is a closure holding two numbers plus an injected clock. Resetting before checking means the first call in a new window is always allowed. Injecting `now` lets tests jump between windows instantly.',
    skills: ['rate-limiting', 'closures'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
