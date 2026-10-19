import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab for Iterators, Generators & Functional Patterns: the whole course
// reviewed through the teaching-method formats (see content/CONTENT_GUIDE.md, "Practice Lab module").

const HOF = 'higher-order-functions';
const CLO = 'closures';
const DATA = 'data-transformation';
const IMM = 'immutability';

// Checkpoint options are shown in the order they are written, so rotate them per
// checkpoint to vary where the correct answer sits. Answers are kept by value.
function varied(ex) {
  let n = 0;
  return stepsEx({
    ...ex,
    steps: ex.steps.map((s) => {
      if (!s.options) return s;
      const correct = typeof s.answer === 'number' ? s.options[s.answer] : s.answer;
      const shift = (n++ + ex.slug.length) % s.options.length;
      return { ...s, options: s.options.map((_, i) => s.options[(i + shift) % s.options.length]), answer: correct };
    }),
  });
}

// ---------------------------------------------------------------- recall deck
const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about this course: currying and partial application, pipeline combinators, point-free record helpers, the iterator and iterable protocols, generators and lazy sequences, injected caches and clocks, collection utilities, immutable deep updates, and the streaming systems built from them. **Answer in your head (or out loud) before you flip.** Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back soon.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *What is the difference between an iterator and an iterable?*

1. Commit to an answer first, for example "they are the same thing; both have \`next()\`".
2. Flip: an iterator is a one-shot cursor with \`next()\`. An iterable has a \`[Symbol.iterator]()\` method that hands out a **fresh** iterator each time it is called.
3. You were wrong, so press **Again**. Seeing the correction right after a wrong guess is one of the strongest ways to learn.

A good habit for this course: after flipping, picture the tiny piece of code the card describes, such as \`(a) => (b) => a * b\` for currying, or \`{ value, done }\` for the iterator protocol.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Memorizing the wording of the back. Say the idea in your own words.
`, [
  flashcard({ slug: 'card-curried', front: 'What does it mean for a function to be **curried**?', back: 'It takes its arguments one at a time. Each call returns a new function that remembers the arguments so far, until the last one arrives: `const multiply = (a) => (b) => a * b; multiply(3)(4)` is `12`.', explanation: 'Currying splits a function into a configure step and a use step, and closures hold the configuration between calls.', skills: [CLO] }),
  flashcard({ slug: 'card-data-last', front: 'Why do curried helpers take configuration first and data **last**?', back: 'So the configured function is a one-argument function that slots straight into `map`, `filter`, and `pipe`: `words.map(truncate(10))`.', explanation: 'Pipelines and array methods call each step with one value, the data. Putting data last lets partial configuration produce exactly that shape.', skills: [HOF] }),
  flashcard({ slug: 'card-curry-vs-partial', front: 'What is the difference between currying and partial application?', back: '**Currying** restructures a function into a chain of one-argument calls. **Partial application** fixes some arguments of an ordinary function now and leaves the rest to be passed later, all at once.', explanation: '`curry2(sub)(10)` and `partial(sub, 10)` both give a one-argument function, but by different routes.', skills: [HOF] }),
  flashcard({ slug: 'card-map-parseint', front: 'Why does `["1", "2", "3"].map(parseInt)` return `[1, NaN, NaN]`, and what fixes it?', back: '`map` passes `(value, index)`, so `parseInt` receives the index as its radix. Wrap it with `unary(parseInt)`, which forwards only the first argument.', explanation: 'Radix 1 is invalid and `"3"` is not a digit in base 2, hence the `NaN`s. `unary` is the standard adapter for callbacks that take more parameters than you want.', skills: [HOF] }),
  flashcard({ slug: 'card-validator-contract', front: 'What return contract do the course\'s curried validator rules use?', back: '`null` when the value is fine, or a human-readable message string when it is not: `minLength(3)("ab")` is `"must be at least 3 characters"`.', explanation: 'Returning `true`/`false` would lose the reason. The null-or-message contract carries both "valid?" and "why not" in one call.', skills: ['crud-validation'] }),
  flashcard({ slug: 'card-tap', front: 'What does `tap(fn)` return, and why must it return its input?', back: 'A pipeline step `(x) => { fn(x); return x; }`. It runs `fn` only for its side effect, such as logging, and passes the **original** value on, so `fn`\'s return value cannot corrupt the pipeline.', explanation: 'A tap that returned `fn(x)` would usually hand `undefined` to the next step.', skills: [HOF] }),
  flashcard({ slug: 'card-when-unless', front: 'What do `when(pred, fn)` and `unless(pred, fn)` do with a value?', back: '`when` applies `fn` only if `pred(x)` is true; `unless` applies it only if `pred(x)` is false. Otherwise the value passes through **unchanged**.', explanation: 'Both keep a pipeline linear while adding a branch, because every path returns a value of the same kind.', skills: [HOF] }),
  flashcard({ slug: 'card-juxt-converge', front: 'How do `juxt` and `converge` differ?', back: '`juxt(f, g)(x)` returns the array `[f(x), g(x)]`. `converge(combine, [f, g])(x)` computes the same results and then returns `combine(f(x), g(x))`.', explanation: 'Both fan one input out to several functions. `converge` adds a final step that joins the branches, such as computing an average from a sum and a count.', skills: [HOF] }),
  flashcard({ slug: 'card-point-free', front: 'What is **point-free** style?', back: 'Defining a function without naming its data argument, by composing other functions: `const publicUser = pick(["id", "name"]);` instead of `(u) => pick(["id", "name"])(u)`.', explanation: 'Point-free definitions read as declarations of intent. Use them where they are clearer, not to avoid naming an argument at any cost.', skills: [HOF] }),
  flashcard({ slug: 'card-evolve', front: 'What does `evolve({ age: (n) => n + 1 })(record)` do?', back: 'Returns a **new** object where `age` has been passed through its transform. Keys without a transform are copied unchanged, and the input is not mutated.', explanation: '`evolve` is `mapValues` with a different function per key, which makes per-field cleanup declarative.', skills: [DATA, IMM] }),
  flashcard({ slug: 'card-iterator-protocol', front: 'What is the iterator protocol?', back: 'An object with a `next()` method that returns `{ value, done }`. `done: false` carries a value; `done: true` means the sequence is exhausted.', explanation: 'Everything lazy in JavaScript, including `for...of`, spread, and generators, is built on this one small contract.' }),
  flashcard({ slug: 'card-exhausted', front: 'What should an iterator return from `next()` after it is exhausted?', back: '`{ value: undefined, done: true }`, on every later call, forever. Iterators are one-way: there is no rewind, so you create a fresh one instead.', explanation: 'Consumers rely on `done` staying true; an iterator that restarts or throws after exhaustion breaks loops that call `next()` once too often.' }),
  flashcard({ slug: 'card-iterable', front: 'What makes an object **iterable**?', back: 'A method under the computed key `[Symbol.iterator]` that returns a **fresh** iterator each time it is called. `for...of`, spread, `Array.from`, and destructuring all call it.', explanation: 'An iterator is a one-shot cursor; an iterable is a factory of cursors. That is why an array can be looped over many times.' }),
  flashcard({ slug: 'card-shared-iterator', front: 'Your iterable returns the **same** iterator object from every `[Symbol.iterator]()` call. What goes wrong?', back: 'The first loop drains it, and every later loop or spread sees an empty sequence. Create the cursor state **inside** `[Symbol.iterator]()`.', explanation: 'Reusability comes from making new cursor state on every call.' }),
  flashcard({ slug: 'card-generator-call', front: 'What runs when you call a generator function, as in `const g = rangeGen(1, 4)`?', back: '**Nothing** in its body. You get a generator object. The body runs up to the first `yield` only when `g.next()` is called.', explanation: 'Generators are lazy from the very first line, which is why a generator that logs prints nothing until someone pulls.' }),
  flashcard({ slug: 'card-generator-one-shot', front: 'Why is the second `[...g]` on the same generator object empty?', back: 'A generator object\'s `[Symbol.iterator]()` returns **itself**, so it is one-shot. Call the generator function again for a fresh pass.', explanation: 'The generator function is reusable; each object it returns is a single cursor.' }),
  flashcard({ slug: 'card-yield-star', front: 'What does `yield* other` do inside a generator?', back: 'Delegates to another iterable, yielding each of its values in place, one at a time. It makes recursive generators (tree walks, flatten) short and clean.', explanation: '`yield other` would yield the iterable itself as one value. `yield*` unpacks it.', skills: ['recursion'] }),
  flashcard({ slug: 'card-infinite-bound', front: 'An infinite generator like `naturals()` is safe to use under what condition?', back: 'Some step must **bound the pull**, such as `take(naturals(), 3)` or a loop with `break`. Spreading it or looping without a bound hangs forever.', explanation: 'The producer promises laziness; the consumer promises to stop asking.' }),
  flashcard({ slug: 'card-memo-has', front: 'Why does `memoizeWith` check `cache.has(key)` instead of `if (cache.get(key))`?', back: 'A legitimate cached result may be falsy: `0`, `""`, `false`, or `undefined`. A truthiness check would treat those as misses and recompute every time.', explanation: 'Presence and truthiness are different questions. `has` answers presence.', skills: ['memoization'] }),
  flashcard({ slug: 'card-inject-cache', front: 'What do you gain by **injecting** a memoizer\'s cache instead of hiding a Map inside?', back: 'The caller can inspect it, clear it, pre-seed it in tests, share it between functions, or swap in a size-capped (LRU) cache.', explanation: 'Dependency injection moves state a function needs into its parameters, which makes the behavior visible and testable.', skills: ['memoization', 'caching'] }),
  flashcard({ slug: 'card-inject-time', front: 'How does this course make throttle and debounce testable?', back: 'It models them as **pure step functions** with time passed in: `throttleStep(state, now, interval)` returns `[newState, shouldRun]`. No `Date.now()`, no `setTimeout`.', explanation: 'Once time is an argument, a test can replay any timeline instantly and assert exact decisions.', skills: ['reducers'] }),
  flashcard({ slug: 'card-debounce-vs-throttle', front: 'In one sentence each: when does a debounce fire, and when does a throttle fire?', back: '**Debounce** fires once the events have been quiet for the wait period (after the burst ends). **Throttle** fires at most once per interval, starting with the first event of a burst.', explanation: 'Debounce suits "search after typing stops"; throttle suits "update at most every 100 ms while scrolling".' }),
  flashcard({ slug: 'card-groupby-keys', front: '`groupBy(words, (w) => w.length)` produces keys like `3` and `5`. What type are they?', back: '**Strings**: `"3"` and `"5"`. Object keys are always strings (or symbols), so numeric keys are stringified.', explanation: 'This matters when you compare keys later: `key === 3` is false. Use a `Map` when keys must keep their type.', skills: [DATA] }),
  flashcard({ slug: 'card-structural-sharing', front: 'What is **structural sharing** in an immutable deep update like `setIn`?', back: 'Only the objects **along the updated path** are copied; everything off the path is reused by reference. `next.theme === state.theme` stays true.', explanation: 'Copying the path keeps the original intact, and sharing the rest keeps updates cheap and makes reference equality a reliable change signal.', skills: [IMM] }),
  flashcard({ slug: 'card-snapshot-log', front: 'In the systems view, how do you rebuild a replica\'s state from a snapshot and an event log?', back: 'Start from the snapshot and fold only the events **after** the snapshot\'s position through the same pure reducer. Snapshot plus tail equals full replay.', explanation: 'Because the reducer is pure, replaying from any saved state gives the same answer as replaying from the beginning.', skills: ['reducers', 'system-design'] }),
]);

// ---------------------------------------------------------------- parsons
const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order. It isolates **program structure**: which function wraps which, where state lives, what is checked before what. You don't have to recall syntax from scratch.

Some problems include **distractors**: plausible lines that do not belong. In this course they usually encode a classic functional-programming mistake, such as a \`tap\` that returns the logger's result, cursor state created in the wrong scope, or a truthiness check on a cache.

### Worked example

Goal: \`tap(fn)\` returns a pipeline step that calls \`fn\` and passes its input on. Scrambled:

\`\`\`js
    return x;
function tap(fn) {
  };
    fn(x);
  return (x) => {
}
\`\`\`

Reasoning: the outer function comes first and its closing brace last. It returns an arrow, so \`return (x) => {\` opens the inner body and \`};\` closes it. Inside, \`fn(x)\` runs first for its side effect, then \`return x;\` hands the **original** value on. A distractor such as \`return fn(x);\` would leak the logger's \`undefined\` into the pipeline.

### Common mistakes

- Ignoring where state lives. A variable that must survive between calls belongs in the outer function, not the inner one.
- Ignoring indentation. Deeper lines live inside a nested function or block.
- Keeping a distractor because it "also works" on the happy path. Test it against the edge case in the prompt.
`, [
  parsonsEx({
    slug: 'parsons-curry3', title: 'curry3 by hand', difficulty: 1,
    prompt: 'Arrange the lines into `curry3(fn)`, so `curry3((a, b, c) => a + b + c)(1)(2)(3)` is `6`.',
    lines: ['function curry3(fn) {', '  return (a) => (b) => (c) =>', '    fn(a, b, c);', '}'],
    distractors: ['  return (a, b, c) =>'],
    hints: ['A curried function takes one argument per call.'],
    explanation: 'Three nested one-parameter arrows collect `a`, `b`, and `c` across three calls, and the innermost body finally calls `fn` with all of them. The distractor takes all three at once, which is just the original function shape again.',
    skills: [HOF, CLO],
  }),
  parsonsEx({
    slug: 'parsons-partial', title: 'partial application', difficulty: 1,
    prompt: 'Arrange the lines into `partial(fn, ...preset)`, so `partial(greet, "Hello")("Ada")` calls `greet("Hello", "Ada")`.',
    lines: ['function partial(fn, ...preset) {', '  return (...rest) =>', '    fn(...preset, ...rest);', '}'],
    distractors: ['    fn(...rest, ...preset);'],
    hints: ['Preset arguments are the leading ones.'],
    explanation: '`preset` is captured when `partial` runs, and later arguments are appended after it. The distractor puts the preset values at the end, which is `partialRight`, a different helper.',
    skills: [HOF],
  }),
  parsonsEx({
    slug: 'parsons-in-range-rule', title: 'A range rule factory',
    prompt: 'Arrange the lines into `inRange(min, max)`, which returns a rule: `null` for values from `min` to `max`, otherwise `"must be between MIN and MAX"`.',
    lines: ['function inRange(min, max) {', '  return (n) => {', '    if (n >= min && n <= max) return null;', '    return "must be between " + min + " and " + max;', '  };', '}'],
    distractors: ['    if (n >= min && n <= max) return true;'],
    hints: ['Remember the validator contract: what does a passing rule return?'],
    explanation: 'The factory captures `min` and `max`, and the returned rule takes only the value. A passing value returns `null`, a failing one returns the message. The distractor breaks the null-or-message contract that `allErrors` relies on.',
    skills: [CLO, 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-all-errors', title: 'Collect every rule failure',
    prompt: 'Arrange the lines into `allErrors(...rules)`, which returns a function that runs every rule on a value and returns the array of messages (empty when all pass).',
    lines: ['function allErrors(...rules) {', '  return (value) => {', '    const messages = [];', '    for (const rule of rules) {', '      const message = rule(value);', '      if (message !== null) messages.push(message);', '    }', '    return messages;', '  };', '}'],
    hints: ['The array must be created fresh for each value checked, so it lives inside the inner function.', 'Return only after every rule has run.'],
    explanation: 'Creating `messages` inside the returned function gives each call its own array. Each rule result is kept only when it is a message, and the array is returned after the loop so every failure is reported, not just the first.',
    skills: [HOF, 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-tap', title: 'tap', difficulty: 1,
    prompt: 'Arrange the lines into `tap(fn)`: a pipeline step that calls `fn(x)` for its side effect and returns `x` unchanged.',
    lines: ['function tap(fn) {', '  return (x) => {', '    fn(x);', '    return x;', '  };', '}'],
    distractors: ['    return fn(x);'],
    hints: ['What does `console.log` return?'],
    explanation: 'The side effect runs first, then the original value is returned so the next step receives it. The distractor returns the logger\'s result, usually `undefined`, which destroys the pipeline.',
    skills: [HOF],
  }),
  parsonsEx({
    slug: 'parsons-converge', title: 'converge: fan out, then combine',
    prompt: 'Arrange the lines into `converge(combiner, fns)`, so `converge((s, n) => s / n, [sum, count])([2, 4])` is `3`.',
    lines: ['function converge(combiner, fns) {', '  return (x) => {', '    const results = fns.map((fn) => fn(x));', '    return combiner(...results);', '  };', '}'],
    distractors: ['    return combiner(results);'],
    hints: ['The combiner takes each branch result as a separate argument.'],
    explanation: 'Every branch function receives the same input, and their results are spread into the combiner as separate arguments. The distractor passes the whole array as one argument, so `s / n` would divide an array by `undefined`.',
    skills: [HOF],
  }),
  parsonsEx({
    slug: 'parsons-omit', title: 'omit without mutation',
    prompt: 'Arrange the lines into `omit(keys)`, which returns a function that copies an object without the listed keys. The input must not change.',
    lines: ['function omit(keys) {', '  return (obj) => {', '    const out = {};', '    for (const k of Object.keys(obj)) {', '      if (!keys.includes(k)) out[k] = obj[k];', '    }', '    return out;', '  };', '}'],
    distractors: ['      if (keys.includes(k)) delete obj[k];'],
    hints: ['Build a new object rather than changing the one you were given.'],
    explanation: 'The helper builds a fresh object and copies only the keys not on the list, so callers holding the original see no change. The `delete` distractor mutates the input, which is exactly what point-free record helpers must never do.',
    skills: [IMM, DATA],
  }),
  parsonsEx({
    slug: 'parsons-count-to', title: 'A counting iterator',
    prompt: 'Arrange the lines into `countTo(limit)`, an iterator whose `next()` returns 1, 2, ... up to `limit`, then `{ value: undefined, done: true }` forever.',
    lines: ['function countTo(limit) {', '  let n = 0;', '  return {', '    next() {', '      n += 1;', '      if (n > limit) return { value: undefined, done: true };', '      return { value: n, done: false };', '    },', '  };', '}'],
    distractors: ['      let n = 0;'],
    hints: ['The cursor must survive between `next()` calls.'],
    explanation: '`n` lives in the factory, so the closure keeps it between calls. Each `next()` advances it and reports either a value or exhaustion. Declaring `n` inside `next()` (the distractor) would reset the cursor and return 1 forever.',
    skills: [CLO],
  }),
  parsonsEx({
    slug: 'parsons-drain', title: 'Drain an iterator',
    prompt: 'Arrange the lines into `drain(iter)`, which calls `next()` until `done` and returns every value in an array.',
    lines: ['function drain(iter) {', '  const out = [];', '  let result = iter.next();', '  while (!result.done) {', '    out.push(result.value);', '    result = iter.next();', '  }', '  return out;', '}'],
    hints: ['Pull once before the loop so the condition has something to check.', 'Inside the loop, store the value before pulling the next result.'],
    explanation: 'The first pull happens before the loop so `result.done` can be tested. Each pass stores the current value and then pulls the next result. When `done` turns true the loop stops, and the final `{ done: true }` value is never pushed.',
  }),
  parsonsEx({
    slug: 'parsons-range-iterable', title: 'A reusable range',
    prompt: 'Arrange the lines into `range(start, end)`, an iterable that can be spread more than once: `[...r]` gives `[start, ..., end - 1]` every time.',
    lines: ['function range(start, end) {', '  return {', '    [Symbol.iterator]() {', '      let n = start;', '      return {', '        next: () => (n < end ? { value: n++, done: false } : { value: undefined, done: true }),', '      };', '    },', '  };', '}'],
    distractors: ['    Symbol.iterator() {'],
    hints: ['Where must the cursor be created so each loop gets its own?', 'The method name is a symbol, so it needs a computed key.'],
    explanation: 'The cursor `n` is created inside `[Symbol.iterator]()`, so every spread gets a fresh one and the range is reusable. The method name must be the computed key `[Symbol.iterator]`; the distractor without brackets is a syntax error.',
  }),
  parsonsEx({
    slug: 'parsons-generator-range', title: 'range as a generator', difficulty: 1,
    prompt: 'Arrange the lines into the generator `rangeGen(start, end)`, which yields `start` up to but not including `end`.',
    lines: ['function* rangeGen(start, end) {', '  let n = start;', '  while (n < end) {', '    yield n;', '    n += 1;', '  }', '}'],
    distractors: ['    return n;'],
    hints: ['Which keyword hands out a value and pauses, instead of ending the function?'],
    explanation: '`yield n` hands out the current value and pauses with `n` frozen; the next pull resumes and increments. A `return` (the distractor) would end the generator after the first value.',
  }),
  parsonsEx({
    slug: 'parsons-tree-walk', title: 'Pre-order tree walk with yield*',
    prompt: 'Arrange the lines into `walk(node)`, which yields each node\'s `value`, then the values of its `children` in order (pre-order). A node is `{ value, children }`.',
    lines: ['function* walk(node) {', '  yield node.value;', '  for (const child of node.children) {', '    yield* walk(child);', '  }', '}'],
    distractors: ['    yield walk(child);'],
    hints: ['Pre-order means the parent comes before its children.', 'You want the child\'s values, not the child generator object.'],
    explanation: 'The node\'s own value is yielded first, then each child subtree is delegated to with `yield*`, which re-yields every value the recursive call produces. Plain `yield` (the distractor) would hand out generator objects instead of values.',
    skills: ['recursion'],
  }),
  parsonsEx({
    slug: 'parsons-take', title: 'take from an infinite source',
    prompt: 'Arrange the lines into `take(src, count)`, which yields the first `count` values of `src` and pulls exactly `count` values, never one extra.',
    lines: ['function* take(src, count) {', '  if (count <= 0) return;', '  let taken = 0;', '  for (const value of src) {', '    yield value;', '    taken += 1;', '    if (taken >= count) return;', '  }', '}'],
    hints: ['Check whether to stop **after** yielding, not before pulling.', 'A count of 0 should not pull anything at all.'],
    explanation: 'The guard handles `count <= 0` without touching the source. Inside the loop the value is yielded first, then counted, then the generator returns once the quota is met. Returning stops the `for...of`, so an infinite source is never asked for one more value.',
  }),
  parsonsEx({
    slug: 'parsons-memoize-with', title: 'memoizeWith an injected cache',
    prompt: 'Arrange the lines into `memoizeWith(fn, keyFn, cache)`. Cached results of `0` or `false` must still count as hits.',
    lines: ['function memoizeWith(fn, keyFn, cache) {', '  return (...args) => {', '    const key = keyFn(...args);', '    if (cache.has(key)) return cache.get(key);', '    const result = fn(...args);', '    cache.set(key, result);', '    return result;', '  };', '}'],
    distractors: ['    if (cache.get(key)) return cache.get(key);'],
    hints: ['Which Map method asks "is this key present?" rather than "is the value truthy?"'],
    explanation: 'The key function collapses all arguments into one key. `cache.has` detects a stored result even when it is falsy, and a miss computes, stores, then returns. The `get` distractor recomputes forever when the real answer is `0`.',
    skills: ['memoization'],
  }),
  parsonsEx({
    slug: 'parsons-group-by', title: 'groupBy',
    prompt: 'Arrange the lines into `groupBy(arr, keyFn)`, which returns an object of arrays, keeping the original order inside each bucket.',
    lines: ['function groupBy(arr, keyFn) {', '  const out = {};', '  for (const item of arr) {', '    const key = keyFn(item);', '    if (!(key in out)) out[key] = [];', '    out[key].push(item);', '  }', '  return out;', '}'],
    distractors: ['    out[key] = [item];'],
    hints: ['A bucket must exist before you push into it, but must not be replaced once it exists.'],
    explanation: 'The `in` check creates a bucket only the first time a key appears, and `push` appends in input order. The distractor replaces the bucket on every item, so each group would keep only its last member.',
    skills: [DATA],
  }),
  parsonsEx({
    slug: 'parsons-set-in', title: 'setIn with structural sharing', difficulty: 3,
    prompt: 'Arrange the lines into `setIn(obj, path, value)`, which returns a new object with the value at `path` replaced, copying only the objects along the path. Missing levels become `{}`.',
    lines: ['function setIn(obj, path, value) {', '  if (path.length === 0) return value;', '  const [head, ...rest] = path;', '  const current = obj[head] === undefined ? {} : obj[head];', '  return { ...obj, [head]: setIn(current, rest, value) };', '}'],
    distractors: ['  obj[head] = setIn(current, rest, value);'],
    hints: ['The empty path is the base case: the new value replaces the whole thing.', 'Each level spreads one object and replaces exactly one key.'],
    explanation: 'The base case returns the value when the path is used up. Each level splits off the first key, recurses into the existing child (or `{}`), and spreads a copy of the current object with that one key replaced. The distractor assigns into `obj`, mutating the original state.',
    skills: [IMM, 'recursion'],
  }),
]);

// ---------------------------------------------------------------- fill in
const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished program with a few blanks. They sit between reading code and writing it: you focus on the one decision each blank represents, such as which array method a combinator uses, which keyword makes a function a generator, or which comparison makes a throttle fire.

Type exactly what belongs in each blank. Extra spaces don't matter, and a trailing semicolon is ignored. A few blanks are prose: those ask for one vocabulary word from the course and are not case-sensitive.

### Worked example

\`\`\`js
const pipe = (...fns) => (x) => fns.___((acc, fn) => fn(acc), x);
\`\`\`

The blank receives a callback with an accumulator and a starting value \`x\`, and it must thread the value through the functions **left to right**. That is \`reduce\`. \`reduceRight\` would run the functions right to left, which is \`compose\`. \`map\` would call every function on the original \`x\` instead of chaining them.

### Common mistakes

- Typing a whole line when the blank is one token or a short expression.
- Forgetting that code blanks are case-sensitive: \`Symbol.Iterator\` is not \`Symbol.iterator\`.
- Picking an answer that works for the example but breaks the contract, such as returning \`fn(x)\` from \`tap\`.
`, [
  fillEx({
    slug: 'fill-curried-add', title: 'Curry by hand', difficulty: 1,
    prompt: 'Complete `add` so that `add(2)(3)` is `5` and `add(2)` alone is a function waiting for the second number.',
    template: 'const add = (a) => ___ a + b;',
    blanks: [['(b) =>', 'b =>']],
    hints: ['The outer arrow returns another arrow.'],
    explanation: 'A curried function returns a new function for each remaining argument. `(a) => (b) => a + b` takes `a`, returns an arrow that closes over it, and only adds once `b` arrives.',
    skills: [CLO],
  }),
  fillEx({
    slug: 'fill-curry2', title: 'curry2', difficulty: 1,
    prompt: 'Complete `curry2` so `curry2((a, b) => a - b)(10)(4)` is `6`.',
    template: 'const curry2 = (fn) => (a) => (b) => ___;',
    blanks: [['fn(a, b)', 'fn(a,b)']],
    hints: ['The innermost body finally calls the original function.'],
    explanation: '`curry2` changes how arguments arrive, not what the function does. Once both `a` and `b` have been collected, the innermost arrow calls `fn(a, b)`.',
    skills: [HOF],
  }),
  fillEx({
    slug: 'fill-uncurry2', title: 'uncurry2',
    prompt: 'Complete `uncurry2` so that, for a curried `f = (a) => (b) => a * b`, `uncurry2(f)(3, 4)` is `12`.',
    template: 'const uncurry2 = (fn) => (a, b) => fn___;',
    blanks: [['(a)(b)']],
    hints: ['A curried function needs one call per argument.'],
    explanation: 'Uncurrying goes the other way: it accepts both arguments at once and feeds them to the curried function one call at a time, `fn(a)(b)`.',
    skills: [HOF],
  }),
  fillEx({
    slug: 'fill-unary', title: 'Fix map(parseInt)',
    prompt: 'Complete the line so it returns `[1, 2, 3]` instead of `[1, NaN, NaN]`. Use the adapter from the course that forwards only the first argument.',
    template: 'const unary = (fn) => (x) => fn(x);\nconst nums = ["1", "2", "3"].map(___(parseInt));',
    blanks: [['unary']],
    hints: ['`map` passes `(value, index)`. Which adapter throws the index away?'],
    explanation: '`map` calls its callback with the value and the index, and `parseInt` treats the index as a radix. `unary(parseInt)` wraps it in a function of exactly one parameter, so the index never reaches `parseInt`.',
    skills: [HOF],
  }),
  fillEx({
    slug: 'fill-currency', title: 'A configured formatter',
    prompt: 'Complete the formatter factory so `currency("$")(1999)` returns `"$19.99"` and `currency("€")(500)` returns `"€5.00"`.',
    template: 'const currency = (symbol) => (cents) =>\n  symbol + (cents / ___).___(2);',
    blanks: [['100'], ['toFixed']],
    hints: ['Cents to whole units, then exactly two decimals.'],
    explanation: 'The symbol is configuration captured once; the cents arrive later as data. Dividing by 100 converts to whole units, and `toFixed(2)` always shows two decimals, so 5 becomes `"5.00"`.',
    skills: [CLO],
  }),
  fillEx({
    slug: 'fill-pipe-compose', title: 'pipe and compose',
    prompt: '`pipe` runs functions left to right; `compose` runs them right to left. Fill in the array method each one uses.',
    template: 'const pipe = (...fns) => (x) => fns.___((acc, fn) => fn(acc), x);\nconst compose = (...fns) => (x) => fns.___((acc, fn) => fn(acc), x);',
    blanks: [['reduce'], ['reduceRight']],
    hints: ['One of the two methods walks the array from the end.'],
    explanation: '`reduce` threads the value from the first function to the last, which is pipe order. `reduceRight` starts from the last function, so `compose(f, g)(x)` is `f(g(x))`, matching mathematical composition.',
    skills: [HOF],
  }),
  fillEx({
    slug: 'fill-when', title: 'when',
    prompt: 'Complete `when` so values that pass the predicate are transformed and all others pass through unchanged.',
    template: 'const when = (pred, fn) => (x) => (pred(x) ? ___ : ___);',
    blanks: [['fn(x)'], ['x']],
    hints: ['What should the step return when the predicate fails? Not `undefined`.'],
    explanation: 'A conditional step must always return a value of the same kind, or it breaks the pipeline. Passing values get `fn(x)`; failing values are returned as `x`, untouched.',
    skills: [HOF],
  }),
  fillEx({
    slug: 'fill-juxt', title: 'juxt', difficulty: 1,
    prompt: 'Complete `juxt` so `juxt((s) => s.length, (s) => s.toUpperCase())("hi")` returns `[2, "HI"]`.',
    template: 'const juxt = (...fns) => (x) => fns.___((fn) => fn(x));',
    blanks: [['map']],
    hints: ['One result per function, in the same order.'],
    explanation: '`juxt` fans a single input out to every function and collects the results in order, which is exactly what `map` over the function list does.',
    skills: [HOF],
  }),
  fillEx({
    slug: 'fill-pick', title: 'pick only existing keys',
    prompt: 'Complete `pick` so `pick(["id", "email"])({ id: 1 })` returns `{ id: 1 }`, with no `email: undefined` key.',
    template: 'const pick = (keys) => (obj) => {\n  const out = {};\n  for (const k of keys) {\n    if (k ___ obj) out[k] = obj[k];\n  }\n  return out;\n};',
    blanks: [['in']],
    hints: ['Which operator asks whether an object has a key?'],
    explanation: 'The `in` check copies a key only when the object actually has it. Without it, `pick` would create `email: undefined`, which then shows up in `Object.keys` and in JSON-shaped comparisons.',
    skills: [DATA],
  }),
  fillEx({
    slug: 'fill-defaults', title: 'defaults without mutation',
    prompt: 'Complete `defaults` so it returns a new object with any missing keys filled from `defs`, leaving the input unchanged and keeping keys the input already has.',
    template: 'const defaults = (defs) => (obj) => {\n  const out = { ___obj };\n  for (const k of Object.keys(defs)) {\n    if (!(k ___ out)) out[k] = defs[k];\n  }\n  return out;\n};',
    blanks: [['...'], ['in']],
    hints: ['Start from a shallow copy of the input.', 'Only fill keys the copy does not have.'],
    explanation: 'Spreading `obj` into a new object means the writes below never touch the caller\'s record. The `in` check fills only missing keys, so an explicit `0` or `null` from the input is kept.',
    skills: [IMM, DATA],
  }),
  fillEx({
    slug: 'fill-iterator-done', title: 'The exhausted result', difficulty: 1,
    prompt: 'Complete the iterator over an array so it reports exhaustion correctly once every element has been returned.',
    template: 'function arrayIterator(arr) {\n  let i = 0;\n  return {\n    next() {\n      if (i >= arr.length) return { value: ___, done: ___ };\n      return { value: arr[i++], done: false };\n    },\n  };\n}',
    blanks: [['undefined'], ['true']],
    hints: ['An exhausted iterator has no value to give.'],
    explanation: 'The protocol signals the end with `done: true`, and the conventional value is `undefined`. Consumers such as `drain` loop while `done` is false, so this result is what stops them.',
  }),
  fillEx({
    slug: 'fill-symbol-iterator', title: 'Make it iterable', difficulty: 1,
    prompt: 'Complete the computed method name so `for...of` and spread work on the object returned by `fromLinkedList(head)`.',
    template: 'function fromLinkedList(head) {\n  return {\n    [Symbol.___]() {\n      let node = head;\n      return {\n        next() {\n          if (node === null) return { value: undefined, done: true };\n          const value = node.value;\n          node = node.next;\n          return { value, done: false };\n        },\n      };\n    },\n  };\n}',
    blanks: [['iterator']],
    hints: ['It is the well-known symbol that `for...of` looks up.'],
    explanation: '`for...of`, spread, and `Array.from` all call the method stored under `Symbol.iterator`. Because the cursor `node` is created inside that method, each loop starts at the head again.',
  }),
  fillEx({
    slug: 'fill-generator-syntax', title: 'An infinite generator', difficulty: 1,
    prompt: 'Make `naturals` a generator that produces 1, 2, 3, ... forever, one value per pull.',
    template: 'function___ naturals() {\n  let n = 1;\n  while (true) ___ n++;\n}',
    blanks: [['*'], ['yield']],
    hints: ['A generator function is marked with one character after `function`.', 'Which keyword hands out a value and pauses?'],
    explanation: '`function*` declares a generator, and `yield` hands out a value and pauses. The `while (true)` loop is safe because the body only advances when a consumer pulls.',
  }),
  fillEx({
    slug: 'fill-yield-star', title: 'Recursive flatten',
    prompt: 'Complete `flattenDeep` so `[...flattenDeep([1, [2, [3, [4]]]])]` is `[1, 2, 3, 4]`.',
    template: 'function* flattenDeep(value) {\n  if (Array.isArray(value)) {\n    for (const item of value) {\n      ___ flattenDeep(item);\n    }\n  } else {\n    yield value;\n  }\n}',
    blanks: [['yield*']],
    hints: ['You want the values the recursive call produces, not the generator object it returns.'],
    explanation: '`yield*` delegates to the recursive generator and re-yields each of its values in place. Plain `yield` would hand out the inner generator objects themselves.',
    skills: ['recursion'],
  }),
  fillEx({
    slug: 'fill-throttle-step', title: 'throttleStep',
    prompt: 'Complete the pure throttle step: the first call runs, and later calls run only once at least `interval` ms have passed since the last run.',
    template: 'function throttleStep(state, now, interval) {\n  if (state.lastRun === null || now - state.lastRun ___ interval) {\n    return [{ lastRun: ___ }, true];\n  }\n  return [state, false];\n}',
    blanks: [['>='], ['now']],
    hints: ['A call exactly `interval` ms later should run.', 'The new state records when this run happened.'],
    explanation: '`>=` lets a call exactly one interval later run. The returned state is a new object recording `now`, and the input state is never mutated, so any timeline can be replayed in a test.',
    skills: ['reducers'],
  }),
  fillEx({
    slug: 'fill-update-in', title: 'updateIn',
    prompt: 'Complete `updateIn(obj, path, fn)`, which applies `fn` to the value at `path` and returns a new object, copying only the objects along the path. `updateIn({ a: { n: 1 } }, ["a", "n"], (x) => x + 1)` is `{ a: { n: 2 } }`.',
    template: 'function updateIn(obj, path, fn) {\n  if (path.length === 0) return ___(obj);\n  const [head, ...rest] = path;\n  return { ___obj, [head]: updateIn(obj[head] ?? {}, rest, fn) };\n}',
    blanks: [['fn'], ['...']],
    hints: ['At the end of the path, the current value is transformed.', 'Each level copies one object and replaces one key.'],
    explanation: 'When the path runs out, the value there is passed through `fn`. Every level above spreads a copy of its object and replaces only the key on the path, so off-path values are shared and the original is never mutated.',
    skills: [IMM, 'recursion'],
    reviewOf: 'functional-patterns/practice-lab/parsons/parsons-set-in',
  }),
  fillEx({
    slug: 'fill-vocab-currying', title: 'Currying vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Fixing some arguments of an ordinary function now and passing the rest later is called ___ application. Defining a function by composing other functions, without naming its data argument, is called point-___ style. A function that takes a function as an argument or returns one is a ___-order function.',
    blanks: [['partial'], ['free'], ['higher']],
    hints: ['These terms come from the first two modules.'],
    explanation: 'Partial application presets leading arguments. Point-free style defines functions like `const publicUser = pick(["id"])` without mentioning the user. Higher-order functions such as `curry2`, `tap`, and `memoizeWith` take or return functions.',
    skills: [HOF],
  }),
  fillEx({
    slug: 'fill-vocab-iteration', title: 'Iteration vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'An object with a next() method that returns value and done is an ___. An object whose Symbol.iterator method returns a fresh cursor each time is an ___. A sequence whose values are computed only when a consumer pulls them is called ___.',
    blanks: [['iterator'], ['iterable'], ['lazy']],
    hints: ['One word is the cursor, one is the cursor factory.'],
    explanation: 'An iterator is a one-shot cursor; an iterable hands out fresh iterators, which is why arrays can be looped over many times. Generators make lazy sequences easy, because nothing runs until `next()` is called.',
  }),
  fillEx({
    slug: 'fill-vocab-utilities', title: 'Utilities vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Caching a function\'s results keyed by its arguments is called ___. Copying only the objects along an updated path and reusing everything else by reference is called structural ___. A step function that takes time as an argument and never reads a hidden clock is ___, so the same inputs always give the same output.',
    blanks: [['memoization', 'memoisation', 'memoizing'], ['sharing'], ['pure', 'deterministic']],
    hints: ['These terms come from the Practical FP Utilities module.'],
    explanation: 'Memoization trades memory for repeated work. Structural sharing keeps immutable updates cheap. Injecting time makes a step function pure and deterministic, which is what lets a test replay a whole timeline instantly.',
    skills: ['memoization', IMM],
  }),
  fillEx({
    slug: 'fill-vocab-streams', title: 'Streaming vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A consumer that can receive the same event twice and still ends in the same state is ___. Fixed, back-to-back time buckets that never overlap are called ___ windows. A replica can be rebuilt from a saved ___ plus the events logged after it.',
    blanks: [['idempotent'], ['tumbling'], ['snapshot']],
    hints: ['These terms come from the systems view lesson.'],
    explanation: 'Message systems redeliver, so consumers drop events they have already applied, which makes them idempotent. Tumbling windows split a stream into fixed, non-overlapping buckets. A snapshot plus the log tail equals a full replay, because the reducer is pure.',
    skills: ['idempotency', 'system-design'],
  }),
]);

// ---------------------------------------------------------------- spot the bug
const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a symptom: an input and the wrong output or error it produces. Read the code, trace the example in your head, and click the line that causes the bug. A few snippets have **two** faulty lines; the prompt says so.

Functional code fails in recognizable ways. A configured function gets called with its data in the wrong slot. A combinator returns the wrong thing and poisons every later step. Cursor state lives in a scope that is shared, or reset, when it should not be. A "pure" helper quietly mutates its input. Learning these shapes makes you fast at debugging pipelines, iterators, and reducers.

### Worked example

\`\`\`js
const tap = (fn) => (x) => fn(x);
const clean = pipe(
  (s) => s.trim(),
  tap(console.log),
  (s) => s.toUpperCase(),
);
\`\`\`

Symptom: \`clean(" hi ")\` logs \`hi\` and then throws \`TypeError: Cannot read properties of undefined (reading 'toUpperCase')\`. The error surfaces in the third step, but that step is fine. Trace backwards: the second step returned \`console.log("hi")\`, which is \`undefined\`. The cause is line 1: \`tap\` must return \`x\`, not \`fn(x)\`.

### Common mistakes

- Clicking the line where the error *surfaces* instead of the line that *creates* the bad value.
- Assuming a helper is pure because its name sounds pure. Check whether it writes into its argument.
`, [
  spotEx({
    slug: 'spot-curried-two-args', title: 'Every age is a teenager', difficulty: 1,
    prompt: '`ages.filter(isTeen)` returns every age, including 4 and 40. `between` is curried: `between(min)(max)(n)`. Click the buggy line.',
    code: code`
      const between = (min) => (max) => (n) => n >= min && n <= max;
      const isTeen = between(13, 19);
      const teens = ages.filter(isTeen);`,
    bugLines: [2],
    hints: ['How many arguments does the outer arrow accept?'],
    explanation: 'The outer arrow takes only `min`, so the `19` on line 2 is silently ignored and `isTeen` is the function `(max) => ...`. `filter` calls it, gets back a function (truthy), and keeps every element. It should be `between(13)(19)`.',
    skills: ['debugging', CLO],
  }),
  spotEx({
    slug: 'spot-data-first', title: 'An array of functions', difficulty: 1,
    prompt: '`titles.map(truncate(10))` returns an array of functions instead of shortened strings. Click the buggy line.',
    code: code`
      const truncate = (s) => (max) =>
        s.length <= max ? s : s.slice(0, max) + "...";
      const short = titles.map(truncate(10));`,
    bugLines: [1],
    hints: ['Which argument is configuration, and which is data?'],
    explanation: 'The usage on line 3 is the course convention: configure first, then let `map` supply the data. But line 1 takes the string first, so `truncate(10)` treats 10 as the string and returns a function waiting for `max`. Swapping the parameters to `(max) => (s) =>` fixes it.',
    skills: ['debugging', HOF],
  }),
  spotEx({
    slug: 'spot-partial-order', title: 'Backwards greeting',
    prompt: 'With `greet = (greeting, name) => greeting + ", " + name + "!"`, `partial(greet, "Hello")("Ada")` returns `"Ada, Hello!"`. Click the buggy line.',
    code: code`
      function partial(fn, ...preset) {
        return (...rest) => {
          return fn(...rest, ...preset);
        };
      }`,
    bugLines: [3],
    hints: ['Preset arguments are supposed to come first.'],
    explanation: 'Line 3 appends the preset arguments after the later ones, which is `partialRight`. For `partial`, the call must be `fn(...preset, ...rest)` so `"Hello"` lands in the `greeting` slot.',
    skills: ['debugging', HOF],
  }),
  spotEx({
    slug: 'spot-rule-boolean', title: 'A passing rule reports an error',
    prompt: '`allErrors(minLength(3))("ada")` returns `[true]` instead of `[]`. `allErrors` keeps every rule result that is not `null`. Click the buggy line.',
    code: code`
      const minLength = (n) => (s) =>
        s.length >= n ? true : "must be at least " + n + " characters";

      const allErrors = (...rules) => (value) =>
        rules.map((rule) => rule(value)).filter((m) => m !== null);`,
    bugLines: [2],
    hints: ['What is the validator contract for a value that passes?'],
    explanation: 'The course contract is `null` for a valid value and a message string for an invalid one. Line 2 returns `true` on success, so `allErrors` treats it as a message. It should return `null`.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-tap-returns-result', title: 'Logging breaks the pipeline',
    prompt: '`normalize("  Hi ")` logs `Hi` and then throws `TypeError: Cannot read properties of undefined (reading \'toLowerCase\')`. Click the buggy line.',
    code: code`
      const pipe = (...fns) => (x) => fns.reduce((acc, fn) => fn(acc), x);
      const tap = (fn) => (x) => fn(x);
      const normalize = pipe(
        (s) => s.trim(),
        tap((s) => console.log(s)),
        (s) => s.toLowerCase(),
      );`,
    bugLines: [2],
    hints: ['What does `console.log` return, and what does `tap` pass on?'],
    explanation: 'The error appears in the last step, but the cause is line 2. `tap` returns the logger\'s result, `undefined`, so the next step receives `undefined`. A tap must call `fn(x)` and then return `x`.',
    skills: ['debugging', HOF],
  }),
  spotEx({
    slug: 'spot-pipe-order', title: 'Steps run backwards',
    prompt: '`pipe(addOne, double)(3)` should be `(3 + 1) * 2 = 8`, but it returns `7`. Click the buggy line.',
    code: code`
      const addOne = (n) => n + 1;
      const double = (n) => n * 2;
      const pipe = (...fns) => (x) => fns.reduceRight((acc, fn) => fn(acc), x);`,
    bugLines: [3],
    hints: ['Which direction does `pipe` promise to run its functions?'],
    explanation: '`reduceRight` starts with the last function, so `double` runs first and `addOne` second: `3 * 2 + 1 = 7`. That is `compose` order. `pipe` must use `reduce`, which runs left to right.',
    skills: ['debugging', HOF],
  }),
  spotEx({
    slug: 'spot-converge-array', title: 'Average is NaN',
    prompt: '`average([2, 4])` returns `NaN` instead of `3`. Click the buggy line.',
    code: code`
      const converge = (combiner, fns) => (x) => {
        const results = fns.map((fn) => fn(x));
        return combiner(results);
      };
      const sum = (xs) => xs.reduce((a, b) => a + b, 0);
      const average = converge((s, n) => s / n, [sum, (xs) => xs.length]);`,
    bugLines: [3],
    hints: ['The combiner expects two separate arguments.'],
    explanation: 'Line 3 passes the whole results array as one argument, so `s` is `[6, 2]` and `n` is `undefined`. Dividing gives `NaN`. Spreading the results, `combiner(...results)`, passes each branch result as its own argument.',
    skills: ['debugging', HOF],
  }),
  spotEx({
    slug: 'spot-omit-mutates', title: 'The password disappears from the database row',
    prompt: 'After `const safe = stripSecrets(user);`, the original `user` object has also lost its `password`, and a later login check fails. Click the buggy line.',
    code: code`
      const omit = (keys) => (obj) => {
        for (const k of keys) {
          delete obj[k];
        }
        return obj;
      };
      const stripSecrets = omit(["password"]);`,
    bugLines: [3],
    hints: ['Does `omit` build a new object or change the one it was given?'],
    explanation: 'Line 3 deletes keys from the caller\'s object, so `safe` and `user` are the same mutated object. A record helper must build a fresh object and copy only the keys not on the list.',
    skills: ['debugging', IMM],
  }),
  spotEx({
    slug: 'spot-iterator-no-done', title: 'drain never returns',
    prompt: '`drain(arrayIterator([1, 2]))` never returns: it loops forever pushing `undefined`. `drain` loops while `result.done` is falsy. Click the buggy line.',
    code: code`
      function arrayIterator(arr) {
        let i = 0;
        return {
          next() {
            if (i >= arr.length) return { value: undefined };
            return { value: arr[i++], done: false };
          },
        };
      }`,
    bugLines: [5],
    hints: ['What does a consumer check to know when to stop?'],
    explanation: 'Line 5 never says `done: true`, so `result.done` is `undefined`, which is falsy, and the loop keeps going. The exhausted result must be `{ value: undefined, done: true }`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-step-range-order', title: 'The first value is skipped',
    prompt: '`stepRange(0, 6, 2)` should produce 0, 2, 4 but produces 2, 4, 6. Click the two buggy lines.',
    code: code`
      function stepRange(start, end, step) {
        let n = start;
        return {
          next() {
            if (n >= end) return { value: undefined, done: true };
            n += step;
            const value = n;
            return { value, done: false };
          },
        };
      }`,
    bugLines: [6, 7],
    hints: ['Which should happen first: remembering the current value, or advancing?', 'Two lines need to trade places.'],
    explanation: 'Line 6 advances the cursor before line 7 captures the value, so the starting value is never returned and the end value slips through. Swapping them captures `n` first and then advances. The exhaustion check on line 5 is correct.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-shared-cursor', title: 'The second spread is empty',
    prompt: 'With `const r = range(1, 4)`, the first `[...r]` gives `[1, 2, 3]` but the second gives `[]`. Click the buggy line.',
    code: code`
      function range(start, end) {
        let n = start;
        return {
          [Symbol.iterator]() {
            return {
              next: () => (n < end ? { value: n++, done: false } : { value: undefined, done: true }),
            };
          },
        };
      }`,
    bugLines: [2],
    hints: ['Where must cursor state be created so each loop starts fresh?'],
    explanation: 'Line 2 creates one cursor shared by every iterator, so the first spread drains it for good. Moving `let n = start;` inside `[Symbol.iterator]()` gives each loop its own fresh cursor, which is what makes an iterable reusable.',
    skills: ['debugging', CLO],
  }),
  spotEx({
    slug: 'spot-generator-reused', title: 'An empty second report',
    prompt: 'This prints `3` and then an empty line, but the second line should be `2,4,6`. Click the buggy line.',
    code: code`
      function* evensUpTo(max) {
        for (let n = 2; n <= max; n += 2) yield n;
      }
      const evens = evensUpTo(6);
      console.log([...evens].length);
      console.log([...evens].join(","));`,
    bugLines: [6],
    hints: ['What does a generator object\'s `[Symbol.iterator]()` return?'],
    explanation: 'A generator object is one-shot: its iterator is itself, and line 5 drained it. The spread on line 6 finds it already done. Calling the generator function again, `[...evensUpTo(6)]`, starts a fresh pass. Line 4 is fine for a single use.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-yield-not-star', title: 'Flatten yields generators',
    prompt: '`[...flattenDeep([1, [2, 3]])]` returns two generator objects instead of `[1, 2, 3]`. Click the buggy line.',
    code: code`
      function* flattenDeep(value) {
        if (Array.isArray(value)) {
          for (const item of value) {
            yield flattenDeep(item);
          }
        } else {
          yield value;
        }
      }`,
    bugLines: [4],
    hints: ['Is the code handing out the recursive call\'s values, or the call itself?'],
    explanation: 'Line 4 yields the generator object returned by the recursive call, so the outer level sees it as one value. `yield*` delegates to it and re-yields each of its values instead. Even the `1` goes through a recursive call, so neither item comes out as a plain value.',
    skills: ['debugging', 'recursion'],
  }),
  spotEx({
    slug: 'spot-take-extra-pull', title: 'One fetch too many',
    prompt: '`[...take(fetchPages(), 2)]` returns the right two pages, but the log shows that **three** pages were fetched from the server. Click the buggy line.',
    code: code`
      function* take(src, count) {
        let taken = 0;
        for (const value of src) {
          if (taken >= count) return;
          yield value;
          taken += 1;
        }
      }`,
    bugLines: [4],
    hints: ['When does the loop notice the quota is full: before or after pulling another value?'],
    explanation: 'The quota check on line 4 only runs after `for...of` has already pulled the next value, so a third page is fetched just to be thrown away. Moving the check after `taken += 1` stops right after the second yield (with a separate guard for `count <= 0`).',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-memo-falsy', title: 'Memoized, but recomputed every time',
    prompt: '`fastScore` wraps an expensive `score` function. For inputs whose score is `0`, every call still runs `score` again. Click the buggy line.',
    code: code`
      function memoizeWith(fn, keyFn, cache) {
        return (...args) => {
          const key = keyFn(...args);
          if (cache.get(key)) return cache.get(key);
          const result = fn(...args);
          cache.set(key, result);
          return result;
        };
      }`,
    bugLines: [4],
    hints: ['Is `0` truthy?'],
    explanation: 'Line 4 asks whether the cached value is truthy, not whether it exists. A stored `0` fails that test, so the function recomputes. `cache.has(key)` checks presence and treats falsy results as hits.',
    skills: ['debugging', 'memoization'],
    reviewOf: 'functional-patterns/practice-lab/worked-examples/worked-lru-memo',
  }),
  spotEx({
    slug: 'spot-throttle-mutates', title: 'History rewritten',
    prompt: 'A test keeps `s0 = { lastRun: null }`, calls `throttleStep(s0, 0, 100)`, and then finds `s0.lastRun` is `0`. The step is supposed to be pure. Click the two buggy lines.',
    code: code`
      function throttleStep(state, now, interval) {
        if (state.lastRun === null || now - state.lastRun >= interval) {
          state.lastRun = now;
          return [state, true];
        }
        return [state, false];
      }`,
    bugLines: [3, 4],
    hints: ['A pure step never writes into its arguments.', 'What should the "run" branch return instead of the old object?'],
    explanation: 'Line 3 writes into the caller\'s state and line 4 returns that same object, so the old state is rewritten. Both lines become one: `return [{ lastRun: now }, true];`. The skip branch on line 6 may return the unchanged state because nothing was modified.',
    skills: ['debugging', 'reducers'],
  }),
  spotEx({
    slug: 'spot-group-key-type', title: 'No groups of length 3',
    prompt: '`groupBy(["one", "two", "three"], (w) => w.length)` gives `{ 3: ["one", "two"], 5: ["three"] }`, but `lengthsOf3` below returns `[]`. Click the buggy line.',
    code: code`
      function lengthsOf3(words) {
        const groups = groupBy(words, (w) => w.length);
        const keys = Object.keys(groups).filter((k) => k === 3);
        return keys.map((k) => groups[k]);
      }`,
    bugLines: [3],
    hints: ['What type does `Object.keys` return?'],
    explanation: 'Object keys are always strings, so `Object.keys(groups)` returns `["3", "5"]` and `"3" === 3` is false. Line 3 should compare with `"3"` or convert with `Number(k) === 3`.',
    skills: ['debugging', DATA],
  }),
  spotEx({
    slug: 'spot-shallow-copy', title: 'The old state changed too',
    prompt: '`renameUser(state, "Grace")` returns the right new state, but the old `state.user.name` is now `"Grace"` as well, and undo is broken. Click the buggy line.',
    code: code`
      function renameUser(state, name) {
        const next = { ...state };
        next.user.name = name;
        return next;
      }`,
    bugLines: [3],
    hints: ['How many levels does a spread copy?'],
    explanation: 'The spread on line 2 copies only the top level, so `next.user` is the same object as `state.user`. Line 3 writes through that shared reference. Copy along the path instead: `return { ...state, user: { ...state.user, name } };`.',
    skills: ['debugging', IMM],
    reviewOf: 'functional-patterns/practice-lab/spot-the-bug/spot-update-in-mutates',
  }),
  spotEx({
    slug: 'spot-update-in-mutates', title: 'React never re-renders', difficulty: 3,
    prompt: '`const next = updateIn(state, ["cart", "count"], (n) => n + 1)` computes the right count, but `next === state` is `true`, so the UI never sees a change. Click the two buggy lines.',
    code: code`
      function updateIn(obj, path, fn) {
        if (path.length === 0) return fn(obj);
        const [head, ...rest] = path;
        obj[head] = updateIn(obj[head] ?? {}, rest, fn);
        return obj;
      }`,
    bugLines: [4, 5],
    hints: ['Which lines write into, and then hand back, the caller\'s object?', 'Each level should return a new object with one key replaced.'],
    explanation: 'Line 4 assigns into the existing object and line 5 returns that same object, so every level is mutated in place and reference equality reports "no change". Replace both with `return { ...obj, [head]: updateIn(obj[head] ?? {}, rest, fn) };` to copy along the path.',
    skills: ['debugging', IMM],
  }),
  spotEx({
    slug: 'spot-replay-double', title: 'A replica counts one order twice',
    prompt: 'A snapshot was taken after event `seq: 5`. Rebuilding with `rebuild(snapshot, log)` gives an order count one higher than a full replay from the start. Click the buggy line.',
    code: code`
      function rebuild(snapshot, log) {
        const tail = log.filter((e) => e.seq >= snapshot.seq);
        return tail.reduce(apply, snapshot.state);
      }`,
    bugLines: [2],
    hints: ['Is event 5 already included in the snapshot\'s state?'],
    explanation: 'The snapshot state already includes event 5, but `>=` replays it again. The tail must be only the events strictly after the snapshot: `e.seq > snapshot.seq`. Then snapshot plus tail equals a full replay.',
    skills: ['debugging', 'reducers'],
  }),
]);

// ---------------------------------------------------------------- matching
const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas: a helper and what it does, an expression and its result, a term and its meaning. This course has many small helpers with similar shapes (\`pick\` and \`omit\`, \`when\` and \`unless\`, \`juxt\` and \`converge\`, \`take\` and \`takeWhile\`). Seeing them side by side is the fastest way to stop mixing them up.

### Worked example

Match each helper with its behavior:

- \`curry2\` → turns \`fn(a, b)\` into \`fn(a)(b)\`
- \`uncurry2\` → turns \`fn(a)(b)\` back into \`fn(a, b)\`
- \`unary\` → forwards only the first argument

Start with the pair you are surest of. \`unary\` is the only one about **dropping** arguments, so place it first. Then \`curry2\` and \`uncurry2\` are mirror images: one produces a chain of calls, the other consumes one. Each pair you place narrows the remaining choices.

To check yourself afterward, say a one-line example for each pair out loud, such as "\`unary(parseInt)\` fixes \`map(parseInt)\`".

### Common mistakes

- Guessing early. Do the pairs you are sure of first, then reason about the rest.
- Matching on a shared word instead of the meaning. Several right-hand items mention "function"; read the whole phrase.
`, [
  matchEx({
    slug: 'match-adapters', title: 'Function adapters',
    prompt: 'Match each adapter with what it does.',
    pairs: [['`curry2(fn)`', 'Turns fn(a, b) into fn(a)(b)'], ['`uncurry2(fn)`', 'Turns fn(a)(b) back into fn(a, b)'], ['`partial(fn, x)`', 'Presets the first argument now'], ['`partialRight(fn, x)`', 'Presets the last argument now'], ['`unary(fn)`', 'Forwards only the first argument'], ['`flipC(fn)`', 'Swaps the order of two curried arguments']],
    hints: ['`partial` and `partialRight` differ only in where the preset values go.'],
    explanation: '`curry2` and `uncurry2` convert between call shapes. `partial` and `partialRight` preset leading or trailing arguments of an ordinary function. `unary` drops extra arguments (the `map(parseInt)` fix), and `flipC` swaps the order a curried function expects.',
    skills: [HOF],
  }),
  matchEx({
    slug: 'match-curried-calls', title: 'Calling a curried function', difficulty: 2,
    prompt: 'Given `const multiply = (a) => (b) => a * b;`, match each expression with its result.',
    pairs: [['`multiply(2)`', 'A function waiting for b'], ['`multiply(2)(5)`', '10'], ['`multiply(2, 5)`', 'A function; the 5 is ignored'], ['`[1, 2].map(multiply(3))`', '[3, 6]']],
    hints: ['Each call supplies exactly one argument.'],
    explanation: 'The outer arrow takes one argument and returns the inner arrow. Calling it with two arguments silently drops the second. A configured `multiply(3)` is a one-argument function, so it slots straight into `map`.',
    skills: [CLO],
  }),
  matchEx({
    slug: 'match-combinators', title: 'Pipeline combinators',
    prompt: 'Match each combinator with what its step does to a value `x`.',
    pairs: [['`tap(fn)`', 'Calls fn(x) for a side effect and returns x'], ['`when(pred, fn)`', 'Transforms x only if the predicate holds'], ['`unless(pred, fn)`', 'Transforms x only if the predicate fails'], ['`juxt(f, g)`', 'Returns the array [f(x), g(x)]'], ['`converge(c, [f, g])`', 'Returns c(f(x), g(x))'], ['`applyTimes(fn, 3)`', 'Returns fn(fn(fn(x)))']],
    hints: ['Two of these fan out; one of them adds a final combining step.'],
    explanation: '`tap` observes without changing the value. `when` and `unless` are mirror-image conditionals that pass the value through otherwise. `juxt` collects branch results in an array; `converge` feeds them into a combiner. `applyTimes` repeats a step.',
    skills: [HOF],
  }),
  matchEx({
    slug: 'match-record-helpers', title: 'Record helpers',
    prompt: 'Match each curried record helper with the new object it returns.',
    pairs: [['`pick(keys)`', 'Only the listed keys that exist'], ['`omit(keys)`', 'Every key except the listed ones'], ['`mapValues(fn)`', 'Same keys, every value passed through fn'], ['`renameKeys(map)`', 'Same values under new key names'], ['`defaults(defs)`', 'Missing keys filled in, existing ones kept'], ['`evolve(spec)`', 'A different transform per listed key']],
    hints: ['`mapValues` uses one function for every key; `evolve` uses one per key.'],
    explanation: 'All six helpers take configuration first and the record last, and all build a new object instead of mutating. They chain with `pipe`, for example `pipe(defaults(...), renameKeys(...), pick([...]))` to shape a database row for an API response.',
    skills: [DATA, IMM],
  }),
  matchEx({
    slug: 'match-protocol-terms', title: 'Iteration vocabulary',
    prompt: 'Match each term with its meaning.',
    pairs: [['iterator', 'A one-shot cursor with a next() method'], ['iterable', 'Hands out a fresh cursor on request'], ['`Symbol.iterator`', 'The key that for...of looks up'], ['`{ value, done }`', 'What each next() call returns'], ['generator function', 'Declared with function* and yield'], ['generator object', 'Both a cursor and its own cursor factory']],
    hints: ['A generator object\'s `[Symbol.iterator]()` returns itself.'],
    explanation: 'The iterator protocol is `next()` returning `{ value, done }`; the iterable protocol is a `[Symbol.iterator]()` method that returns an iterator. A generator function produces generator objects, which are iterators whose iterable method returns themselves, making them one-shot.',
  }),
  matchEx({
    slug: 'match-spread-outcomes', title: 'What does the spread do?', difficulty: 2,
    prompt: 'Match each expression with what happens.',
    pairs: [['`[...countTo(3)]` (a bare iterator with only next)', 'TypeError: not iterable'], ['`[...range(1, 4)]` run twice', '[1, 2, 3] both times'], ['`[...g]` twice on one generator object', 'The second result is empty'], ['`[...naturals()]`', 'Never finishes'], ['`[...take(naturals(), 3)]`', '[1, 2, 3]']],
    hints: ['Spread needs the iterable protocol, not just `next()`.'],
    explanation: 'Spread calls `[Symbol.iterator]()`, so a bare iterator fails. A proper iterable creates a fresh cursor each time; a generator object returns itself and is drained after one pass. An infinite generator hangs unless something like `take` bounds the pull.',
  }),
  matchEx({
    slug: 'match-generator-keywords', title: 'Generator mechanics',
    prompt: 'Match each piece of generator syntax with what it does.',
    pairs: [['`function*`', 'Declares a generator function'], ['`yield x`', 'Hands out one value and pauses'], ['`yield* other`', 'Re-yields every value of another iterable'], ['`return` inside a generator', 'Ends the sequence with done: true'], ['calling the generator function', 'Returns an object; runs no body code yet']],
    hints: ['Only one of these runs no body code at all.'],
    explanation: 'Generators are lazy: calling one just creates the generator object. Each `next()` runs to the next `yield`, which pauses with local state frozen. `yield*` delegates to another iterable, and `return` (or reaching the end) finishes the sequence.',
  }),
  matchEx({
    slug: 'match-lazy-helpers', title: 'Lazy sequence helpers',
    prompt: 'Match each lazy helper with what it yields.',
    pairs: [['`take(src, n)`', 'The first n values, then stops pulling'], ['`takeWhile(src, pred)`', 'Values until the first one that fails the test'], ['`mapLazy(src, fn)`', 'Each value transformed, one at a time'], ['`filterLazy(src, pred)`', 'Only values that pass, pulled on demand'], ['`chunked(src, size)`', 'Arrays of up to size values'], ['`paginate(items, size)`', 'Objects with a page number and its items']],
    hints: ['`takeWhile` stops at the first failure; `filterLazy` skips failures and keeps going.'],
    explanation: 'Each helper is a generator that pulls from its source only as needed. `take` and `takeWhile` bound a sequence, `mapLazy` and `filterLazy` transform it without building arrays, and `chunked` and `paginate` group values for batch work.',
    skills: [DATA],
  }),
  matchEx({
    slug: 'match-fp-utilities', title: 'Practical FP utilities',
    prompt: 'Match each utility with its behavior.',
    pairs: [['`memoizeWith(fn, keyFn, cache)`', 'Caches results in a Map the caller owns'], ['`memoizeLRU(fn, keyFn, max)`', 'Evicts the least recently used entry'], ['`limitCalls(fn, n)`', 'Returns undefined after n calls'], ['`onceOrElse(first, later)`', 'Runs one function the first time, another after'], ['`throttleStep(state, now, ms)`', 'Allows at most one run per interval'], ['debounce', 'Fires once the events go quiet']],
    hints: ['Two of these are about time; two are about counting calls.'],
    explanation: 'Memoizers trade memory for repeated work, and the LRU version caps memory by evicting the oldest-used key. `limitCalls` and `onceOrElse` use closure counters. Throttle and debounce are time policies, modeled in this course as pure steps with time injected.',
    skills: ['memoization', CLO],
  }),
  matchEx({
    slug: 'match-collection-utils', title: 'Collection utilities', difficulty: 2,
    prompt: 'Match each call with its result.',
    pairs: [['`groupBy(["a", "bb", "cc"], (s) => s.length)`', '{ 1: ["a"], 2: ["bb", "cc"] }'], ['`indexBy([{ id: 1 }, { id: 2 }], (u) => u.id)`', '{ 1: { id: 1 }, 2: { id: 2 } }'], ['`zip([1, 2, 3], ["a", "b"])`', '[[1, "a"], [2, "b"]]'], ['`unzip([[1, "a"], [2, "b"]])`', '[[1, 2], ["a", "b"]]'], ['`uniqueBy([1, 2, 3, 4], (n) => n % 2)`', '[1, 2]'], ['`invert({ a: "x", b: "y" })`', '{ x: "a", y: "b" }']],
    hints: ['`zip` stops at the shorter array.', '`uniqueBy` keeps the first item for each key.'],
    explanation: '`groupBy` collects arrays per key while `indexBy` keeps one item per key. `zip` pairs elements up to the shorter length and `unzip` reverses it. `uniqueBy` keeps the first item for each key, so only 1 (odd) and 2 (even) survive. `invert` swaps keys and values.',
    skills: [DATA],
  }),
  matchEx({
    slug: 'match-immutable-updates', title: 'Immutable updates',
    prompt: 'Match each helper with the new value it returns (the input is never changed).',
    pairs: [['`setIn(obj, path, v)`', 'A copy with v at the nested path'], ['`updateIn(obj, path, fn)`', 'A copy with fn applied at the nested path'], ['`setAt(arr, i, v)`', 'A copy of the array with index i replaced'], ['`insertAt(arr, i, v)`', 'A longer array with v added at i'], ['`updateWhere(arr, pred, fn)`', 'A copy with matching elements transformed'], ['`deepMerge(a, b)`', 'Nested objects combined, b winning on conflicts']],
    hints: ['Two helpers work on nested paths; three work on arrays.'],
    explanation: 'Each helper copies only what changes and shares the rest. `setIn` and `updateIn` copy along a path, the array helpers use `map` or `slice` with spread, and `deepMerge` recurses into plain objects so nested settings combine instead of being replaced wholesale.',
    skills: [IMM],
  }),
  matchEx({
    slug: 'match-stream-systems', title: 'Pipelines at scale',
    prompt: 'Match each streaming technique from the systems view with the problem it solves.',
    pairs: [['Snapshot plus log tail', 'Rebuild a replica without a full replay'], ['Idempotent consumer', 'Survive redelivered events'], ['Tumbling window', 'Count events per fixed time bucket'], ['Merging sorted streams', 'Combine time-ordered logs from two shards'], ['Batching with chunked', 'Turn many single writes into bulk writes'], ['Lazy cursor-paged walk', 'Fetch the next page only when needed']],
    hints: ['Each technique is a lesson tool (reducers, generators, Sets) applied to a system problem.'],
    explanation: 'A pure reducer makes snapshot-plus-tail equal to a full replay. A Set of seen ids makes a consumer idempotent. Generators give lazy page walks, merges, and windows without loading everything, and `chunked` groups items for bulk writes.',
    skills: ['system-design'],
  }),
]);

// ---------------------------------------------------------------- worked examples
const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, and it works best when you stay active.

At each checkpoint, **predict the next step before you reveal it**. Predicting and then checking is far stronger than reading passively. Each example in this lesson rebuilds one of the course's larger tools: a curried validator, a point-free transformer, a peekable iterator, a recursive generator, a lazy pipeline, an LRU memoizer, a pure debounce, and an immutable reducer.

### Worked example

Here is how to approach the first checkpoint of a lazy pipeline example. The code is \`take(mapLazy(naturals(), double), 2)\`, and the question is how many values \`naturals\` produces when you spread it.

1. Read the step: every stage is a generator, and nothing runs until something pulls.
2. Commit to a prediction: \`take\` asks for 2 values, so \`naturals\` produces exactly 2.
3. Reveal the next step and compare. If you guessed "infinitely many", the explanation shows why laziness bounds the work.

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you won't learn much from the example.
- Reading the final code first. The steps explain why each line exists; the finished code alone hides those decisions.
`, [
  varied({
    slug: 'worked-make-validator', title: 'Assembling a validator from curried rules',
    prompt: 'Goal: `makeValidator(rules)` takes `{ field: [rule, ...] }` and returns a function of an object that reports `{ valid, errors }`, with the **first** failing message per field. Rules use the null-or-message contract.',
    steps: [
      { text: 'Start with the rules. `minLength(3)` and `oneOf(["admin", "member"])` are factories: configuration first, the value last. Each configured rule returns `null` or a message.',
        question: 'What does `minLength(3)("ab")` return?', options: ['`false`', '`"must be at least 3 characters"`', '`null`'], answer: 1 },
      { text: 'A failing rule returns its message. Now `makeValidator(rules)` must return a function `(obj) => ...` so the schema is configured once and reused for every request body.',
        question: 'For one field with two rules, both failing, how many messages does this validator report for it?', options: ['Both messages', 'Only the first message'], answer: 1 },
      { text: 'The spec wants the first failure per field, so the loop over a field\'s rules stops with `break` as soon as one returns a message.',
        question: 'How should `valid` be computed?', options: ['`Object.keys(errors).length === 0`', '`errors !== {}`'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction makeValidator(rules) {\n  return (obj) => {\n    const errors = {};\n    for (const field of Object.keys(rules)) {\n      for (const rule of rules[field]) {\n        const message = rule(obj[field]);\n        if (message !== null) { errors[field] = message; break; }\n      }\n    }\n    return { valid: Object.keys(errors).length === 0, errors };\n  };\n}\n```\n\n`errors !== {}` would always be true, because two different objects are never equal.' },
    ],
    hints: ['Configuration (the rules) is captured once; data (the object) arrives per call.'],
    explanation: 'Curried rule factories make each rule a reusable one-argument function, and `makeValidator` is itself curried: rules first, object last. `break` keeps the first failure per field, and counting keys is the correct emptiness test for an object.',
    skills: [CLO, 'crud-validation'],
  }),
  varied({
    slug: 'worked-normalize-pipeline', title: 'A normalizing pipeline with tap and when',
    prompt: 'Goal: build `normalizeTag` with `pipe` so `"  Hello World  "` becomes `"hello-wor"`: trim, log for debugging, lowercase, replace spaces with dashes, and cut anything longer than 9 characters.',
    steps: [
      { text: 'Start with `pipe(...fns)`, which threads the value left to right with `reduce`. The first steps are plain functions: `(s) => s.trim()` and `(s) => s.toLowerCase()`.',
        question: 'Where can a debug log go without changing the value that flows on?', options: ['`tap((s) => console.log(s))`', '`(s) => console.log(s)`'], answer: 0 },
      { text: '`tap` runs the logger and returns the original string. A bare logging step would return `undefined` and break every later step. Next, replace spaces: `(s) => s.replaceAll(" ", "-")` gives `"hello-world"`.',
        question: 'Which step cuts only strings longer than 9 characters and leaves shorter ones alone?', options: ['`when((s) => s.length > 9, (s) => s.slice(0, 9))`', '`unless((s) => s.length > 9, (s) => s.slice(0, 9))`'], answer: 0 },
      { text: '`when` applies the transform only when the predicate holds; otherwise it passes the value through. `unless` would do the reverse and cut only the short strings, which does nothing useful.',
        question: 'What does `normalizeTag("  Hi There ")` return?', options: ['`"hi-there"`', '`"hi-ther"`', '`"Hi-There"`'], answer: 0 },
      { text: 'Final version:\n\n```js\nconst normalizeTag = pipe(\n  (s) => s.trim(),\n  tap((s) => console.log("trimmed:", s)),\n  (s) => s.toLowerCase(),\n  (s) => s.replaceAll(" ", "-"),\n  when((s) => s.length > 9, (s) => s.slice(0, 9)),\n);\n```\n\n`"hi-there"` is 8 characters, so `when` passes it through untouched.' },
    ],
    hints: ['Every step must return a string, even the logging and conditional ones.'],
    explanation: 'Combinators let a pipeline log and branch without breaking its one-value-in, one-value-out shape. `tap` returns its input, and `when` returns either the transformed or the original value, so the chain stays linear.',
    skills: [HOF],
  }),
  varied({
    slug: 'worked-record-transform', title: 'Shaping a database row point-free',
    prompt: 'Goal: turn rows like `{ id: 1, full_name: "Ada", password_hash: "x" }` into API records `{ id, fullName, role }`, where `role` defaults to `"member"`. Use the curried record helpers and `pipe`.',
    steps: [
      { text: 'Three helpers do the work: `defaults({ role: "member" })`, `renameKeys({ full_name: "fullName" })`, and `pick(["id", "fullName", "role"])`. Each returns a new object.',
        question: 'If `pick` runs **first**, what happens to `full_name`?', options: ['It is dropped, because "full_name" is not in the pick list', 'It is renamed automatically'], answer: 0 },
      { text: 'Order matters: `pick` uses the **new** names, so renaming must happen before picking. Defaults can run first so `role` is present when `pick` looks for it.',
        question: 'Which order is correct?', options: ['defaults, renameKeys, pick', 'pick, renameKeys, defaults', 'renameKeys, pick, defaults'], answer: 0 },
      { text: 'With `defaults` then `renameKeys` then `pick`, the row gains a role, its name key is renamed, and finally only allowed keys survive. `password_hash` is never in the pick list, so it cannot leak.',
        question: 'Is the input row changed by this pipeline?', options: ['No, each helper builds a new object', 'Yes, renameKeys edits it in place'], answer: 0 },
      { text: 'Final version:\n\n```js\nconst toApiUser = pipe(\n  defaults({ role: "member" }),\n  renameKeys({ full_name: "fullName" }),\n  pick(["id", "fullName", "role"]),\n);\nrows.map(toApiUser);\n```\n\nThe definition never names a row: that is point-free style. Because `toApiUser` takes one argument, it slots straight into `map`.' },
    ],
    hints: ['`pick` only knows the names you give it, so think about what the keys are called at that point.'],
    explanation: 'Point-free helpers turn a hand-written mapping loop into three declarative lines. The order follows the data: fill defaults, rename to the public names, then allow-list the result, which also keeps secrets out of responses.',
    skills: [DATA, HOF],
  }),
  varied({
    slug: 'worked-peekable', title: 'A peekable iterator',
    prompt: 'Goal: `peekable(iter)` wraps an iterator and adds `peek()`, which returns the next result **without consuming it**. `next()` must then return that same result.',
    steps: [
      { text: 'An iterator cannot un-read a value. So `peek()` has to call `iter.next()` and **remember** the result in closure state: `let buffered = false; let buffer;`.',
        question: 'If `peek()` is called twice in a row, how many times should it call `iter.next()`?', options: ['Once; the second peek returns the buffer', 'Twice'], answer: 0 },
      { text: '`peek()` only pulls when nothing is buffered: `if (!buffered) { buffer = iter.next(); buffered = true; } return buffer;`.',
        question: 'What should `next()` do when a result is buffered?', options: ['Return the buffer and clear the flag', 'Call `iter.next()` and drop the buffer'], answer: 0 },
      { text: '`next()` hands out the buffered result and sets `buffered = false`, so the following call pulls from the source again. With nothing buffered it just forwards to `iter.next()`.',
        question: 'Why use a separate `buffered` flag instead of checking `buffer !== undefined`?', options: ['A real result object could be falsy', 'After the buffer is handed out it still holds the old result, so only the flag says whether it is still unread'], answer: 1 },
      { text: 'Final version:\n\n```js\nfunction peekable(iter) {\n  let buffered = false;\n  let buffer;\n  return {\n    peek() {\n      if (!buffered) { buffer = iter.next(); buffered = true; }\n      return buffer;\n    },\n    next() {\n      if (buffered) { buffered = false; return buffer; }\n      return iter.next();\n    },\n  };\n}\n```' },
    ],
    hints: ['Looking ahead means pulling early and holding on to what you pulled.'],
    explanation: 'Closure state holds one result pulled ahead of time. The flag tracks whether that result is still unread, so `peek` never pulls twice and `next` never skips or repeats a value.',
    skills: [CLO],
  }),
  varied({
    slug: 'worked-linked-list-iterable', title: 'Making a linked list iterable',
    prompt: 'Goal: `fromLinkedList(head)` returns an object that works with `for...of` and spread, more than once. Nodes look like `{ value, next }`, and the last node\'s `next` is `null`.',
    steps: [
      { text: 'To work with `for...of`, the object needs a method under the computed key `[Symbol.iterator]`.',
        question: 'Where should the cursor variable `let node = head;` be declared?', options: ['Inside `[Symbol.iterator]()`', 'At the top of `fromLinkedList`'], answer: 0 },
      { text: 'Declaring the cursor inside `[Symbol.iterator]()` gives every loop its own fresh cursor that starts at the head, so the list can be spread twice.',
        question: 'What should `next()` return when `node` is `null`?', options: ['`{ value: undefined, done: true }`', '`{ value: null, done: false }`'], answer: 0 },
      { text: 'A `null` node means the end of the list. Otherwise, `next()` must read the current value **before** moving the cursor: `const value = node.value; node = node.next;`.',
        question: 'What would `[...fromLinkedList(null)]` give?', options: ['`[]`', '`[null]`', 'A TypeError'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction fromLinkedList(head) {\n  return {\n    [Symbol.iterator]() {\n      let node = head;\n      return {\n        next() {\n          if (node === null) return { value: undefined, done: true };\n          const value = node.value;\n          node = node.next;\n          return { value, done: false };\n        },\n      };\n    },\n  };\n}\n```\n\nAn empty list is just `head === null`, which the first check handles.' },
    ],
    hints: ['An iterable is a factory of cursors.'],
    explanation: 'Putting the cursor inside `[Symbol.iterator]()` makes the object reusable, the `null` check signals the end, and reading the value before advancing keeps every node in order with no skips.',
  }),
  varied({
    slug: 'worked-flatten-generator', title: 'Flattening with a recursive generator',
    prompt: 'Goal: `flattenDeep(value)` lazily yields every non-array value inside any depth of nested arrays: `[...flattenDeep([1, [2, [3]], 4])]` is `[1, 2, 3, 4]`.',
    steps: [
      { text: 'Think recursively. A non-array value is the base case: `yield value`. An array means "flatten each item".',
        question: 'Inside the array branch, which line yields every value from flattening `item`?', options: ['`yield* flattenDeep(item);`', '`yield flattenDeep(item);`', '`return flattenDeep(item);`'], answer: 0 },
      { text: '`yield*` delegates to the recursive generator and re-yields each of its values. Plain `yield` would hand out the generator object, and `return` would end the whole sequence after the first item.',
        question: 'When you call `flattenDeep([1, [2]])` and do nothing else, how many values have been computed?', options: ['None', 'All of them', 'Just the first'], answer: 0 },
      { text: 'Calling a generator function runs no body code. Values are produced only as a consumer pulls, so a huge nested structure can be scanned until you find what you need.',
        question: 'What does `flattenDeep(5)` (not an array) yield?', options: ['Just `5`', 'Nothing'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction* flattenDeep(value) {\n  if (Array.isArray(value)) {\n    for (const item of value) {\n      yield* flattenDeep(item);\n    }\n  } else {\n    yield value;\n  }\n}\n```\n\nA bare value is the base case, so it is yielded as a one-item sequence.' },
    ],
    hints: ['`yield*` is to generators what spreading is to arrays.'],
    explanation: 'The recursion mirrors the data: arrays recurse, everything else is yielded. `yield*` stitches the recursive sequences together lazily, so no intermediate arrays are built.',
    skills: ['recursion'],
  }),
  varied({
    slug: 'worked-lazy-who-runs', title: 'Who runs when in a lazy pipeline',
    prompt: 'Goal: predict how much work this pipeline does.\n\n```js\nconst seen = [];\nconst src = mapLazy(naturals(), (n) => { seen.push(n); return n * 10; });\nconst result = [...take(filterLazy(src, (n) => n % 20 === 0), 2)];\n```',
    steps: [
      { text: 'Nothing runs when `src` is created. Work starts only when the spread pulls from `take`, which pulls from `filterLazy`, which pulls from `mapLazy`, which pulls from `naturals`.',
        question: 'What is the first value that passes the filter?', options: ['`20`', '`10`', '`2`'], answer: 0 },
      { text: 'Values flow one at a time: 1 maps to 10 and fails the filter, 2 maps to 20 and passes, so `take` gets its first value. The pipeline then pulls again.',
        question: 'What is `result`?', options: ['`[20, 40]`', '`[10, 20]`', '`[2, 4]`'], answer: 0 },
      { text: '3 maps to 30 (fails), 4 maps to 40 (passes). `take` now has 2 values and returns, which stops every stage above it.',
        question: 'What does `seen` contain afterwards?', options: ['`[1, 2, 3, 4]`', '`[1, 2, 3, 4, 5]`', 'It never finishes, because `naturals` is infinite'], answer: 0 },
      { text: 'Answer: `result` is `[20, 40]` and `seen` is `[1, 2, 3, 4]`. Because `take` checks its quota right after yielding, it stops without pulling a fifth value. An infinite source is safe because the consumer bounds the pull, and no stage ever builds an intermediate array.' },
    ],
    hints: ['Trace one value at a time through every stage before pulling the next.'],
    explanation: 'Lazy pipelines are pull-based and process one value end to end before the next. `take` bounds the work, so the mapper runs only for the values needed to fill the quota: four, not infinity.',
    skills: [DATA],
  }),
  varied({
    slug: 'worked-lru-memo', title: 'LRU memoization with a Map', difficulty: 3,
    prompt: 'Goal: `memoizeLRU(fn, keyFn, maxSize)` caches results but keeps at most `maxSize` entries, evicting the **least recently used** key when full.',
    steps: [
      { text: 'A `Map` remembers insertion order, and `cache.keys().next().value` is the oldest key. That ordering can represent "least recently used" if every use moves a key to the end.',
        question: 'On a cache hit, how do you mark the key as most recently used?', options: ['Delete it and set it again', 'Call `cache.set(key, value)` without deleting', 'Nothing; reading updates the order'], answer: 0 },
      { text: 'Setting an existing key keeps its old position, and reading does not reorder a Map. So a hit must `delete` the key and `set` it again to move it to the end.',
        question: 'When should eviction happen on a miss?', options: ['After inserting, if `cache.size > maxSize`', 'Before every insert, always'], answer: 0 },
      { text: 'After inserting a new result, check the size. If it exceeds `maxSize`, delete the first key in iteration order, the one used least recently.',
        question: 'With maxSize 2: call a, b, a, c. Which key is evicted?', options: ['`b`', '`a`', '`c`'], answer: 0 },
      { text: 'The hit on `a` moved it behind `b`, so when `c` arrives, `b` is the oldest. Final version:\n\n```js\nfunction memoizeLRU(fn, keyFn, maxSize) {\n  const cache = new Map();\n  return (...args) => {\n    const key = keyFn(...args);\n    if (cache.has(key)) {\n      const value = cache.get(key);\n      cache.delete(key);\n      cache.set(key, value);\n      return value;\n    }\n    const result = fn(...args);\n    cache.set(key, result);\n    if (cache.size > maxSize) cache.delete(cache.keys().next().value);\n    return result;\n  };\n}\n```' },
    ],
    hints: ['A Map iterates keys in insertion order.'],
    explanation: 'Map insertion order doubles as recency order when every hit re-inserts its key. Eviction deletes the first key once the size exceeds the cap, and `has` keeps falsy results counting as hits.',
    skills: ['memoization', 'caching'],
  }),
  varied({
    slug: 'worked-debounce-times', title: 'When does a debounce fire?',
    prompt: 'Goal: `debouncedTimes(events, delay)` takes sorted event timestamps (ms) and returns the times a debounced handler fires. Example: events `[0, 50, 100, 400]`, delay `200`.',
    steps: [
      { text: 'A debounce waits until events have been quiet for `delay` ms. Each event schedules a fire at `t + delay`, and the next event cancels it if it arrives first.',
        question: 'The event at 0 schedules a fire at 200. Does it happen?', options: ['No, the event at 50 arrives first', 'Yes, at 200'], answer: 0 },
      { text: 'The events at 0, 50, and 100 each cancel the previous timer. The event at 100 schedules a fire at 300, and the next event is at 400.',
        question: 'Does the fire at 300 happen?', options: ['Yes, because 400 >= 300', 'No, because 400 cancels it'], answer: 0 },
      { text: 'The rule for event `i` is: it fires at `t + delay` if it is the last event, or if the next event comes at or after that time. The event at 400 is the last one, so it fires at 600.',
        question: 'What is the full result?', options: ['`[300, 600]`', '`[200, 600]`', '`[600]`'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction debouncedTimes(events, delay) {\n  const fires = [];\n  for (let i = 0; i < events.length; i++) {\n    const fireAt = events[i] + delay;\n    if (i === events.length - 1 || events[i + 1] >= fireAt) fires.push(fireAt);\n  }\n  return fires;\n}\n```\n\nTime arrives as data, so the function is pure: a test replays any timeline instantly with no timers.' },
    ],
    hints: ['Each event either survives until its timer fires or is cancelled by the next event.'],
    explanation: 'Modeling debounce over a list of timestamps turns timer behavior into a plain loop. An event fires only when nothing follows within the delay, and injecting time makes the result deterministic and easy to test.',
    skills: ['reducers'],
  }),
  varied({
    slug: 'worked-group-aggregate', title: 'Group, then aggregate',
    prompt: 'Goal: from orders like `{ region: "eu", cents: 500 }`, compute total cents per region: `{ eu: 1200, us: 300 }`. Reuse `groupBy` and `mapValues`.',
    steps: [
      { text: 'First, bucket the orders: `groupBy(orders, (o) => o.region)` gives `{ eu: [order, order], us: [order] }`.',
        question: 'What shape does `mapValues` need to turn that into totals?', options: ['A function from an array of orders to a number', 'A function from one order to a number'], answer: 0 },
      { text: '`mapValues(fn)` calls `fn` on each bucket, and each bucket is an array. So the function sums the bucket: `(list) => list.reduce((sum, o) => sum + o.cents, 0)`.',
        question: 'Why pass `0` as the starting value of `reduce`?', options: ['So the sum starts as a number for every bucket', 'It is optional and changes nothing'], answer: 0 },
      { text: 'Without a starting value, `reduce` uses the first order **object** as the accumulator, and `object + 500` produces a string like `"[object Object]500"`.',
        question: 'If orders also had numeric `storeId` keys and you grouped by them, what type would the result keys be?', options: ['Strings', 'Numbers'], answer: 0 },
      { text: 'Final version:\n\n```js\nconst totalsByRegion = (orders) =>\n  mapValues((list) => list.reduce((sum, o) => sum + o.cents, 0))(\n    groupBy(orders, (o) => o.region),\n  );\n```\n\nObject keys are always strings, so grouping by a number gives keys like `"7"`.' },
    ],
    hints: ['After grouping, every value is an array.'],
    explanation: 'Group-then-aggregate splits the problem in two: `groupBy` decides the buckets and `mapValues` reduces each bucket. The `0` seed keeps sums numeric, and remembering that keys are strings avoids comparison bugs later.',
    skills: [DATA],
  }),
  varied({
    slug: 'worked-immutable-reducer', title: 'An immutable cart reducer',
    prompt: 'Goal: `reducer(state, action)` handles `{ type: "rename", name }` and `{ type: "addItem", item }` for state `{ user: { name }, cart: { items: [] }, theme }`, without mutating anything.',
    steps: [
      { text: 'For `rename`, only `state.user.name` changes. `setIn(state, ["user", "name"], action.name)` copies the root and `user`, and shares `cart` and `theme`.',
        question: 'After a rename, is `next.cart === state.cart`?', options: ['Yes, it is off the updated path and shared', 'No, everything is copied'], answer: 0 },
      { text: 'Off-path values are shared by reference: that is structural sharing. For `addItem`, the items array must become a **new** array with the item at the end.',
        question: 'Which update adds an item without mutating?', options: ['`updateIn(state, ["cart", "items"], (items) => [...items, action.item])`', '`state.cart.items.push(action.item)`'], answer: 0 },
      { text: '`updateIn` copies along the path and the spread builds a new array. `push` would change the array the old state still points to.',
        question: 'What should the reducer return for an unknown action type?', options: ['The same `state` object', 'A deep copy of the state'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction reducer(state, action) {\n  switch (action.type) {\n    case "rename":\n      return setIn(state, ["user", "name"], action.name);\n    case "addItem":\n      return updateIn(state, ["cart", "items"], (items) => [...items, action.item]);\n    default:\n      return state;\n  }\n}\n```\n\nReturning the same object for an unknown action tells reference-equality checks that nothing changed.' },
    ],
    hints: ['Copy the path you change; share everything else.'],
    explanation: 'Path-copying helpers make each case one line and keep old states valid for undo and logging. Returning the untouched state for unknown actions preserves reference equality, which is how UIs decide whether to re-render.',
    skills: [IMM, 'reducers'],
  }),
  varied({
    slug: 'worked-snapshot-replay', title: 'Rebuilding a replica from a snapshot',
    prompt: 'Goal: `rebuild(snapshot, log, apply)` returns the current state, where `snapshot` is `{ seq, state }` and `log` is every event `{ seq, ... }` in order. It must equal a full replay from the start.',
    steps: [
      { text: 'A full replay is `log.reduce(apply, initialState)`. That works, but on a long log it means reprocessing years of events at every restart.',
        question: 'The snapshot was taken after event 5. Which events still need applying?', options: ['Events with `seq > 5`', 'Events with `seq >= 5`', 'All of them'], answer: 0 },
      { text: 'The snapshot state already includes event 5, so applying it again would double-count. The tail is `log.filter((e) => e.seq > snapshot.seq)`.',
        question: 'Why does snapshot plus tail give exactly the same result as a full replay?', options: ['Because `apply` is a pure reducer, so the same state and events give the same result', 'Because the log is sorted'], answer: 0 },
      { text: 'Purity is the whole trick: `apply` depends only on its inputs, so the state after event 5 is the same whether you computed it just now or saved it last week.',
        question: 'What should `rebuild` return when no events came after the snapshot?', options: ['`snapshot.state` unchanged', '`undefined`'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction rebuild(snapshot, log, apply) {\n  return log\n    .filter((e) => e.seq > snapshot.seq)\n    .reduce(apply, snapshot.state);\n}\n```\n\n`reduce` on an empty tail returns its seed, so an up-to-date snapshot comes back as is.' },
    ],
    hints: ['A snapshot is a saved accumulator.'],
    explanation: 'A snapshot is a saved reducer accumulator. Because the reducer is pure, folding only the events after the snapshot reproduces a full replay, which is how replicas restart quickly.',
    skills: ['reducers', 'system-design'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
