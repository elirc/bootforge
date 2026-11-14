import { lesson, codeEx, fnEx, quiz, outputEx, code } from '../_lib.mjs';

// ---------- Optional lesson: generators and iterators (salvaged from the archived functional-patterns course) ----------
// Lives in the practice-lab module, so every item is optional (see tiers-core.mjs DRILL_MODULES).

export default lesson(
  'generators-iterators',
  'Extra: generators and iterators',
  `
## Functions that pause

Everything in this course so far runs to completion when you call it. A **generator function** (\\\`function*\\\`) can pause in the middle and hand out a value with \\\`yield\\\`, then continue where it stopped the next time someone asks. This is optional material: you will meet generators in streaming APIs, paginated SDK clients (\\\`for await (const page of client.list())\\\`) and test-data builders, but CRUD code rarely needs you to write one.

### Worked example: a range you can spread

\\\`\\\`\\\`js
function* range(start, end) {
  for (let n = start; n < end; n++) {
    yield n;              // hand out n, pause here
  }
}

const it = range(1, 4);   // nothing in the body has run yet
it.next();                // { value: 1, done: false }
[...range(1, 4)];         // [1, 2, 3]
\\\`\\\`\\\`

Line by line: calling \\\`range(1, 4)\\\` returns a **generator object** without running any of the body. Each \\\`next()\\\` runs the body until the next \\\`yield\\\`, returns \\\`{ value, done: false }\\\`, and freezes the local variables (the closure idea again, kept alive between calls). When the body finishes, \\\`next()\\\` returns \\\`{ value: undefined, done: true }\\\`.

### The iterator protocol

\\\`for...of\\\`, spread and destructuring all work on **iterables**: objects with a \\\`[Symbol.iterator]()\\\` method that returns an iterator (an object with \\\`next()\\\`). A generator object is both, which is why \\\`[...range(1, 4)]\\\` works. Your own objects become iterable by defining \\\`*[Symbol.iterator]() { ... }\\\` as a generator method.

### Laziness

A generator computes each value only when asked, so it can describe an endless sequence (all ids, all pages) as long as the consumer stops: \\\`take(ids(), 3)\\\` pulls three values and never asks for a fourth.

### Common mistakes

- Expecting the body to run at call time: \\\`const g = gen()\\\` logs nothing until \\\`g.next()\\\`.
- Spreading the same generator object twice: the second spread is empty, because a generator object is used up. Call the function again for a fresh one.
- Spreading an endless generator: \\\`[...ids()]\\\` never finishes.
`,
  [
    quiz({
      slug: 'quiz-generator-call',
      title: 'When does the body run',
      prompt: "```js\nfunction* steps() {\n  console.log('start');\n  yield 1;\n}\nconst g = steps();\n```\nWhat has been logged once this code has run?",
      options: ['Nothing yet', "`'start'`", "`'start'`, then `1`", 'It throws: `steps` needs `new`'],
      answer: 0,
      explanation: 'Calling a generator function only creates the generator object. The body, including the `console.log`, runs on the first `g.next()`, and pauses at `yield 1`.',
    }),
    outputEx({
      slug: 'output-pause-resume',
      difficulty: 2,
      code: code`
        function* tickets() {
          let n = 100;
          while (true) {
            const skip = yield n;
            n += skip ? 2 : 1;
          }
        }
        const g = tickets();
        console.log(g.next().value);
        console.log(g.next().value);
        console.log(g.next(true).value);
        const again = tickets();
        console.log(again.next().value, g.next().value);
      `,
      hints: ['The value passed to `next(x)` becomes the result of the paused `yield` expression.', 'A second generator object has its own `n`.'],
      explanation:
        'The first `next()` runs to the first `yield` and hands out 100. The second resumes with `skip` undefined, so `n` becomes 101. `next(true)` makes the paused `yield` evaluate to `true`, so `n` jumps by 2 to 103. `again` is a fresh generator with its own `n` (100), while `g` continues from 103 to 104.',
    }),
    fnEx({
      slug: 'gen-countdown',
      title: 'Countdown generator',
      prompt: 'Export a generator function `countdown(n)` that yields `n, n - 1, …, 1` (nothing for n < 1). The tests spread it: `[...countdown(3)]` → `[3, 2, 1]`. Also export `countdownArray(n)` that returns `[...countdown(n)]`.',
      fn: 'countdownArray',
      cases: [
        { args: [3], expect: [3, 2, 1] },
        { args: [1], expect: [1] },
        { args: [0], expect: [] },
      ],
      difficulty: 2,
      starter: 'export function* countdown(n) {\n  // yield n, n - 1, ..., 1\n}\n\nexport function countdownArray(n) {\n  return [...countdown(n)];\n}\n',
      solution: 'export function* countdown(n) {\n  for (let i = n; i >= 1; i--) yield i;\n}\n\nexport function countdownArray(n) {\n  return [...countdown(n)];\n}\n',
      hints: ['A `for` loop with `yield i` inside is all the body needs.'],
      explanation: 'Each `yield` hands one value to the spread and pauses the loop. When the loop ends the generator reports `done`, and the spread stops. For n < 1 the loop never runs, so the generator is empty.',
    }),
    codeEx({
      slug: 'walk-comments',
      title: 'Walk a comment thread',
      prompt: code`
        A comment is \`{ id, replies: [comment, ...] }\`. Export a generator \`walk(comment)\` that yields every id in the thread, depth first: the comment itself, then each reply's whole thread in order. Use \`yield*\` to delegate to the recursive call.
      `,
      difficulty: 2,
      starter: 'export function* walk(comment) {\n  // yield this id, then yield* each reply\n}\n',
      solution: 'export function* walk(comment) {\n  yield comment.id;\n  for (const reply of comment.replies) {\n    yield* walk(reply);\n  }\n}\n',
      tests: [
        { name: 'walks a nested thread depth first', code: "assert.equal(typeof mod.walk, 'function', 'export walk'); const t = { id: 1, replies: [{ id: 2, replies: [{ id: 3, replies: [] }] }, { id: 4, replies: [] }] }; assert.deepStrictEqual([...mod.walk(t)], [1, 2, 3, 4]);" },
        { name: 'a single comment', code: 'assert.deepStrictEqual([...mod.walk({ id: 9, replies: [] })], [9]);' },
        { name: 'is lazy: stops when the consumer stops', code: "let visited = 0; const make = (id, replies = []) => ({ get id() { visited++; return id; }, replies }); const t = make(1, [make(2), make(3), make(4)]); const g = mod.walk(t); g.next(); g.next(); assert.equal(visited, 2);" },
      ],
      hints: ['Base case for free: a comment with no replies yields only its own id.', '`yield* walk(reply)` yields every value of the recursive generator in place.'],
      explanation:
        'The recursion from this course (one node, then the same function on each child) combines with `yield*`, which forwards every value of the inner generator. The consumer pulls ids one at a time, so a huge thread is never collected into an array unless someone spreads it, which is what the laziness test checks.',
    }),
    codeEx({
      slug: 'take-from',
      title: 'Take n from an endless sequence',
      prompt: code`
        Export \`take(iterable, n)\` returning an array of the first \`n\` values of any iterable, without reading a value more than it needs (the tests pass an endless generator). Also export a generator \`ids(start)\` that yields \`start, start + 1, …\` forever.
      `,
      difficulty: 2,
      starter: 'export function* ids(start) {\n  // forever\n}\n\nexport function take(iterable, n) {\n  // your code here\n}\n',
      solution: 'export function* ids(start) {\n  for (let n = start; ; n++) yield n;\n}\n\nexport function take(iterable, n) {\n  const out = [];\n  if (n <= 0) return out;\n  for (const value of iterable) {\n    out.push(value);\n    if (out.length === n) break;\n  }\n  return out;\n}\n',
      tests: [
        { name: 'three ids from 100', code: "assert.equal(typeof mod.take, 'function', 'export take'); assert.deepStrictEqual(mod.take(mod.ids(100), 3), [100, 101, 102]);" },
        { name: 'works on arrays too', code: "assert.deepStrictEqual(mod.take(['a', 'b', 'c'], 2), ['a', 'b']);" },
        { name: 'n of 1 takes exactly one', code: "assert.deepStrictEqual(mod.take(['a', 'b'], 1), ['a']);" },
        { name: 'n of 0 reads nothing', code: "let pulled = 0; function* counting() { for (;;) { pulled++; yield pulled; } } assert.deepStrictEqual(mod.take(counting(), 0), []); assert.equal(pulled, 0);" },
        { name: 'reads exactly n values', code: "let pulled = 0; function* counting() { for (;;) { pulled++; yield pulled; } } mod.take(counting(), 4); assert.equal(pulled, 4);" },
      ],
      hints: ['`for...of` works on any iterable; `break` stops pulling.', 'Check for n <= 0 before the loop, or the first value is read anyway.'],
      explanation:
        'An endless generator is safe as long as the consumer stops: `break` inside `for...of` ends the iteration and tells the generator to finish. Checking `out.length === n` right after the push means the loop never asks for value n + 1, which matters when each value costs a network call (paged APIs).',
    }),
    codeEx({
      slug: 'iterable-cart',
      title: 'Make an object iterable',
      prompt: code`
        Export \`makeCart(lines)\` where lines are \`{ sku, qty }\`. The returned object has \`total()\` (sum of qty) and is **iterable**: \`for (const sku of cart)\` and \`[...cart]\` give each sku once per unit, so \`[{ sku: 'a', qty: 2 }]\` iterates \`'a', 'a'\`. Define \`*[Symbol.iterator]()\` as a generator method.
      `,
      difficulty: 2,
      starter: 'export function makeCart(lines) {\n  return {\n    total() {\n      // your code here\n    },\n    // *[Symbol.iterator]() { ... }\n  };\n}\n',
      solution: 'export function makeCart(lines) {\n  return {\n    total() {\n      return lines.reduce((sum, l) => sum + l.qty, 0);\n    },\n    *[Symbol.iterator]() {\n      for (const line of lines) {\n        for (let i = 0; i < line.qty; i++) yield line.sku;\n      }\n    },\n  };\n}\n',
      tests: [
        { name: 'spreads one sku per unit', code: "assert.equal(typeof mod.makeCart, 'function', 'export makeCart'); const c = mod.makeCart([{ sku: 'a', qty: 2 }, { sku: 'b', qty: 1 }]); assert.deepStrictEqual([...c], ['a', 'a', 'b']);" },
        { name: 'iterates again on a second spread', code: "const c = mod.makeCart([{ sku: 'x', qty: 1 }]); assert.deepStrictEqual([...c], ['x']); assert.deepStrictEqual([...c], ['x']);" },
        { name: 'total sums quantities', code: "assert.equal(mod.makeCart([{ sku: 'a', qty: 2 }, { sku: 'b', qty: 3 }]).total(), 5);" },
        { name: 'an empty cart iterates nothing', code: 'assert.deepStrictEqual([...mod.makeCart([])], []); assert.equal(mod.makeCart([]).total(), 0);' },
      ],
      hints: ['A method named `*[Symbol.iterator]()` is a generator, so `yield` works inside it.', 'Each spread calls `[Symbol.iterator]()` again, so you get a fresh generator every time.'],
      explanation:
        'Spread and `for...of` call `obj[Symbol.iterator]()` and pull values until `done`. Making that method a generator gives you the iterator protocol for free, and because every spread calls it anew, the cart can be iterated any number of times, unlike a single generator object, which is used up after one pass.',
    }),
    quiz({
      slug: 'quiz-spread-twice',
      title: 'Spreading twice',
      prompt: '`const g = range(1, 4);` then `console.log([...g], [...g]);`. What prints?',
      options: ['`[ 1, 2, 3 ] []`', '`[ 1, 2, 3 ] [ 1, 2, 3 ]`', '`[] []`', 'It throws: a generator can be spread only once'],
      answer: 0,
      explanation: 'A generator object remembers its position. The first spread drains it, and the second finds it already `done` and gets nothing, without an error. Call `range(1, 4)` again for a second pass, or make the object iterable as in the cart exercise.',
    }),
  ]
);
