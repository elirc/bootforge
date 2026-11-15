import { lesson, module_, codeEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// ---------- Lesson: generator-basics ----------

const generatorBasicsLesson = lesson(
  'generator-basics',
  'function*, yield, and yield*',
  `
## Iterators, written as straight-line code

Last module you hand-rolled iterators: closure state, a \`next()\` method, careful \`{ value, done }\` bookkeeping. A **generator function** makes the language write all of that for you. Declare it with \`function*\`, produce values with \`yield\`:

\`\`\`js
function* rangeGen(start, end) {
  let n = start;
  while (n < end) {
    yield n;
    n += 1;
  }
}

const g = rangeGen(1, 4); // NOTHING in the body has run yet
g.next();                 // runs until the first yield → { value: 1, done: false }
g.next();                 // resumes after the yield → { value: 2, done: false }
[...rangeGen(1, 4)];      // [1, 2, 3] — generators are iterable too
\`\`\`

Line by line: calling \`rangeGen(1, 4)\` executes NO body code — it returns a generator object. The first \`next()\` runs the body until it hits \`yield n\`, hands out that value, and **pauses with all local state frozen in place**. Each later \`next()\` resumes exactly where it paused. When the function body returns, the generator reports \`done: true\`.

A generator object is both an iterator (it has \`next()\`) and an iterable (it has \`[Symbol.iterator]\` returning itself) — so spread and \`for...of\` work directly. But because it returns ITSELF, a generator object is one-shot: once drained it stays done. Call the generator function again for a fresh pass.

One more tool: \`yield* other\` delegates to another iterable, yielding each of its values in place — the key to clean recursive generators.

### Common mistakes

- Expecting side effects at call time: \`const g = logThings()\` logs nothing until \`g.next()\`.
- Spreading the same generator object twice — the second spread is empty. The function is reusable; the object is not.
`,
  [
    quiz({
      slug: 'quiz-gen-call',
      prompt: code`
        \`\`\`js
        function* f() {
          console.log('running');
          yield 1;
        }
        const g = f();
        \`\`\`
        What has been logged so far?
      `,
      options: [
        "Nothing — the body does not run until the first next() call",
        "'running'",
        "'running' followed by 1",
        'It throws: generator functions cannot be called directly like this',
      ],
      answer: 0,
      skills: ['generators'],
      explanation:
        "Calling a generator function only constructs the paused generator object; execution of the body is deferred until next() is called. This is the lazy heart of generators — and the trap: any setup or logging inside the body happens later than a reader might expect.",
    }),
    outputEx({
      slug: 'output-pause-resume',
      code: code`
        function* steps() {
          console.log('start');
          yield 1;
          console.log('middle');
          yield 2;
          console.log('end');
        }
        const g = steps();
        console.log('created');
        console.log(g.next().value);
        console.log(g.next().value);
        console.log(g.next().done);
      `,
      difficulty: 2,
      hints: [
        "'created' prints first — constructing the generator runs nothing.",
        'Each next() runs the body up to (and including) the next yield, then pauses.',
      ],
      skills: ['generators'],
      explanation:
        "The log order traces the pausing: 'created' comes first because construction runs no body code. The first next() executes 'start' and yields 1; the second resumes after the first yield, logs 'middle', yields 2; the third resumes, logs 'end', and the body finishes — so done is true.",
    }),
    outputEx({
      slug: 'output-one-shot',
      code: code`
        function* nums() {
          yield 1;
          yield 2;
        }
        const g = nums();
        console.log([...g].join(','));
        console.log([...g].length);
        console.log([...nums()].join(','));
      `,
      difficulty: 2,
      hints: ['A generator OBJECT is one-shot; calling the generator FUNCTION again makes a fresh one.'],
      skills: ['generators'],
      explanation:
        'The first spread drains g completely. The second spread of the same object gets an already-done iterator and collects nothing — length 0, with no error or warning. Calling nums() again builds a brand-new generator, so the final spread sees 1,2 again. Function reusable, object one-shot.',
    }),
    ...variants(
      [
        {
          slug: 'gen-range',
          title: 'range as a generator',
          prompt: 'Export a generator function `rangeGen(start, end)` yielding the integers from `start` up to but not including `end`. Compare how little code this takes versus the hand-rolled iterable from last module.',
          starter: 'export function* rangeGen(start, end) {\n  // your code here\n}\n',
          sol: 'export function* rangeGen(start, end) {\n  let n = start;\n  while (n < end) {\n    yield n;\n    n += 1;\n  }\n}',
          tests: [
            { name: 'yields the range', code: "assert.equal(typeof mod.rangeGen, 'function', 'export rangeGen'); assert.deepStrictEqual([...mod.rangeGen(1, 4)], [1, 2, 3]);" },
            { name: 'empty when start >= end', code: 'assert.deepStrictEqual([...mod.rangeGen(3, 3)], []);' },
            { name: 'fresh generator per call', code: 'assert.deepStrictEqual([...mod.rangeGen(0, 2)], [0, 1]); assert.deepStrictEqual([...mod.rangeGen(0, 2)], [0, 1]);' },
            { name: 'manual next works too', code: 'const g = mod.rangeGen(5, 7); assert.deepStrictEqual(g.next(), { value: 5, done: false }); assert.deepStrictEqual(g.next(), { value: 6, done: false }); assert.equal(g.next().done, true);' },
          ],
          nudge: "In a generator, yield hands out one value at a time; the loop decides when to stop.",
          hint: 'A while loop with a yield inside — the language handles value/done for you.',
          why: "Five lines replace the nested object-with-closure from last module, and the control flow reads top to bottom like ordinary code. The loop LOOKS eager but is not: each iteration runs only when a consumer pulls, because yield suspends the whole function mid-loop.",
        },
        {
          slug: 'gen-repeat',
          title: 'repeatValue',
          prompt: 'Export a generator function `repeatValue(value, times)` yielding `value` exactly `times` times.',
          starter: 'export function* repeatValue(value, times) {\n  // your code here\n}\n',
          sol: 'export function* repeatValue(value, times) {\n  for (let i = 0; i < times; i++) {\n    yield value;\n  }\n}',
          tests: [
            { name: 'repeats', code: "assert.equal(typeof mod.repeatValue, 'function', 'export repeatValue'); assert.deepStrictEqual([...mod.repeatValue('x', 3)], ['x', 'x', 'x']);" },
            { name: 'zero times', code: "assert.deepStrictEqual([...mod.repeatValue('x', 0)], []);" },
            { name: 'same reference each time', code: 'const o = { id: 1 }; const vals = [...mod.repeatValue(o, 2)]; assert.equal(vals[0], o); assert.equal(vals[1], o);' },
          ],
          nudge: "Yield the same value inside a loop that runs times times.",
          hint: 'A counted for loop around one yield.',
          why: 'The generator stores only the loop counter between pulls, never an array of copies — yielding the same reference `times` times costs nothing extra. Where the iterator version needed explicit countdown state, here the paused for-loop IS the state.',
        },
        {
          slug: 'gen-countdown',
          title: 'countdown',
          prompt: 'Export a generator function `countdown(from)` yielding `from`, `from - 1`, ... down to `1`. `countdown(0)` yields nothing.',
          starter: 'export function* countdown(from) {\n  // your code here\n}\n',
          sol: 'export function* countdown(from) {\n  for (let n = from; n >= 1; n--) {\n    yield n;\n  }\n}',
          tests: [
            { name: 'counts down to 1', code: "assert.equal(typeof mod.countdown, 'function', 'export countdown'); assert.deepStrictEqual([...mod.countdown(3)], [3, 2, 1]);" },
            { name: 'countdown(0) is empty', code: 'assert.deepStrictEqual([...mod.countdown(0)], []);' },
            { name: 'countdown(1)', code: 'assert.deepStrictEqual([...mod.countdown(1)], [1]);' },
          ],
          nudge: "Count down from from and stop after 1; from = 0 means the loop never runs.",
          hint: 'Loop from `from` down while n >= 1.',
          why: 'Direction is just a loop detail — the yield pattern is identical to rangeGen. The 0 case needs no special handling: the loop condition fails immediately, the body returns, and the generator is born exhausted.',
        },
        {
          slug: 'gen-entries',
          title: 'entriesOf',
          prompt: "Export a generator function `entriesOf(obj)` yielding `[key, value]` pairs for the object's own keys in `Object.keys` order.",
          starter: 'export function* entriesOf(obj) {\n  // your code here\n}\n',
          sol: 'export function* entriesOf(obj) {\n  for (const key of Object.keys(obj)) {\n    yield [key, obj[key]];\n  }\n}',
          tests: [
            { name: 'yields pairs', code: "assert.equal(typeof mod.entriesOf, 'function', 'export entriesOf'); assert.deepStrictEqual([...mod.entriesOf({ a: 1, b: 2 })], [['a', 1], ['b', 2]]);" },
            { name: 'destructures in for...of', code: "const out = []; for (const [k, v] of mod.entriesOf({ x: 9 })) out.push(k + ':' + v); assert.deepStrictEqual(out, ['x:9']);" },
            { name: 'empty object', code: 'assert.deepStrictEqual([...mod.entriesOf({})], []);' },
          ],
          nudge: "Walk the object's own keys in order and yield one [key, value] pair per key.",
          hint: 'for...of over Object.keys(obj), yielding a two-element array per key.',
          why: 'Compare this three-liner to the pairsOf iterable you hand-built last lesson — same behavior, but the keys snapshot, index, and done bookkeeping all disappear into the paused loop. This is the moment generators earn their syntax.',
        },
        {
          slug: 'gen-interleave',
          title: 'interleave',
          prompt: "Export a generator function `interleave(a, b)` (two arrays) yielding `a[0], b[0], a[1], b[1], ...`. When one array runs out, keep yielding the remaining elements of the other. `[...interleave([1, 2, 3], ['a'])]` → `[1, 'a', 2, 3]`.",
          starter: 'export function* interleave(a, b) {\n  // your code here\n}\n',
          sol: 'export function* interleave(a, b) {\n  const len = Math.max(a.length, b.length);\n  for (let i = 0; i < len; i++) {\n    if (i < a.length) yield a[i];\n    if (i < b.length) yield b[i];\n  }\n}',
          tests: [
            { name: 'alternates equal lengths', code: "assert.equal(typeof mod.interleave, 'function', 'export interleave'); assert.deepStrictEqual([...mod.interleave([1, 2], ['a', 'b'])], [1, 'a', 2, 'b']);" },
            { name: 'first array longer', code: "assert.deepStrictEqual([...mod.interleave([1, 2, 3], ['a'])], [1, 'a', 2, 3]);" },
            { name: 'second array longer', code: "assert.deepStrictEqual([...mod.interleave([1], ['a', 'b', 'c'])], [1, 'a', 'b', 'c']);" },
            { name: 'both empty', code: 'assert.deepStrictEqual([...mod.interleave([], [])], []);' },
          ],
          nudge: "Alternate between the arrays index by index, and keep going until both are used up.",
          hint: 'Loop to the LONGER length; guard each yield with a bounds check.',
          why: 'Multiple yields per loop iteration are perfectly fine — the generator simply pauses twice per lap. Looping to the max length with per-array guards handles the leftovers without a separate cleanup phase, which an index-juggling iterator version would need.',
        },
        {
          slug: 'gen-fib-up-to',
          title: 'Fibonacci up to a bound',
          prompt: 'Export a generator function `fibUpTo(max)` yielding the Fibonacci numbers 1, 1, 2, 3, 5, ... as long as they are `<= max`. `[...fibUpTo(10)]` → `[1, 1, 2, 3, 5, 8]`. The bound guarantees termination.',
          starter: 'export function* fibUpTo(max) {\n  // your code here\n}\n',
          sol: 'export function* fibUpTo(max) {\n  let a = 1;\n  let b = 1;\n  while (a <= max) {\n    yield a;\n    const next = a + b;\n    a = b;\n    b = next;\n  }\n}',
          tests: [
            { name: 'fibs up to 10', code: "assert.equal(typeof mod.fibUpTo, 'function', 'export fibUpTo'); assert.deepStrictEqual([...mod.fibUpTo(10)], [1, 1, 2, 3, 5, 8]);" },
            { name: 'bound is inclusive', code: 'assert.deepStrictEqual([...mod.fibUpTo(8)], [1, 1, 2, 3, 5, 8]);' },
            { name: 'max 1 yields the two ones', code: 'assert.deepStrictEqual([...mod.fibUpTo(1)], [1, 1]);' },
            { name: 'max 0 yields nothing', code: 'assert.deepStrictEqual([...mod.fibUpTo(0)], []);' },
          ],
          nudge: "Keep the last two numbers, yield while the current one is within max, and step the pair forward.",
          hint: 'Keep two locals a and b; yield a, then shift the pair forward.',
          why: 'The two running locals stay frozen across pauses, so the sequence state machine needs no external storage at all. Writing the bound INTO the generator makes every consumer safe — spread cannot hang — which previews the next lesson, where unbounded generators push that responsibility onto the consumer.',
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
          skills: ['generators', ...(p.vocab || [])],
        })
    ),
    codeEx({
      slug: 'walk-tree',
      title: 'Pre-order tree walk with yield*',
      prompt: code`
        A tree node is \`{ value, children }\`, where \`children\` is an array of nodes (possibly empty).
        Export a generator function \`walkTree(node)\` yielding values in PRE-ORDER: the node's own value first,
        then the full subtree of each child, left to right. Use \`yield*\` to delegate to the children.
        The walk must be lazy: a node's children are not read until the consumer asks for the next value.
      `,
      difficulty: 2,
      starter: 'export function* walkTree(node) {\n  // yield this value, then delegate to each child\n}\n',
      solution: code`
        export function* walkTree(node) {
          yield node.value;
          for (const child of node.children) {
            yield* walkTree(child);
          }
        }
      `,
      tests: [
        { name: 'single node', code: "assert.equal(typeof mod.walkTree, 'function', 'export walkTree'); assert.deepStrictEqual([...mod.walkTree({ value: 'root', children: [] })], ['root']);" },
        { name: 'pre-order over a nested tree', code: "const tree = { value: 'a', children: [{ value: 'b', children: [{ value: 'c', children: [] }, { value: 'd', children: [] }] }, { value: 'e', children: [] }] }; assert.deepStrictEqual([...mod.walkTree(tree)], ['a', 'b', 'c', 'd', 'e']);" },
        { name: 'deep single chain', code: "const tree = { value: 1, children: [{ value: 2, children: [{ value: 3, children: [{ value: 4, children: [] }] }] }] }; assert.deepStrictEqual([...mod.walkTree(tree)], [1, 2, 3, 4]);" },
        { name: 'lazy: children read only when needed', code: "let reads = 0; const tree = { value: 'top', get children() { reads += 1; return [{ value: 'kid', children: [] }]; } }; const it = mod.walkTree(tree); assert.deepStrictEqual(it.next(), { value: 'top', done: false }); assert.equal(reads, 0, 'children must not be read before the second pull'); assert.equal(it.next().value, 'kid'); assert.equal(reads, 1);" },
        { name: 'early stop with destructuring', code: "const tree = { value: 1, children: [{ value: 2, children: [] }, { value: 3, children: [] }] }; const [first, second] = mod.walkTree(tree); assert.equal(first, 1); assert.equal(second, 2);" },
      ],
      hints: [
        'Pre-order means: yield node.value before touching the children.',
        'Loop over node.children and yield* walkTree(child) for each one.',
        'An empty children array simply ends the loop — that is the base case.',
      ],
      explanation:
        'yield* splices each child subtree into the parent sequence, so the code mirrors the definition of pre-order exactly. Because the generator pauses at every yield, a consumer that stops early never causes the rest of the tree to be visited — the laziness test proves the children getter is untouched until the second pull. File-system walkers and DOM traversals are written this way.',
      skills: ['generators', 'recursion'],
      reviewOf: 'functional-patterns/generators/generator-basics/flatten-deep-challenge',
    }),
    codeEx({
      slug: 'flatten-deep-challenge',
      title: 'Challenge: recursive flatten with yield*',
      prompt: code`
        Export a generator function \`flattenDeep(value)\`:
        - if \`value\` is an array, recursively yield every value inside it, at any nesting depth, in order;
        - otherwise yield \`value\` itself (once).
        \`[...flattenDeep([1, [2, [3, 4]], 5])]\` → \`[1, 2, 3, 4, 5]\`.
        Use \`yield*\` for the recursive delegation.
      `,
      difficulty: 3,
      starter: 'export function* flattenDeep(value) {\n  // arrays recurse with yield*; everything else yields once\n}\n',
      solution: code`
        export function* flattenDeep(value) {
          if (Array.isArray(value)) {
            for (const item of value) {
              yield* flattenDeep(item);
            }
          } else {
            yield value;
          }
        }
      `,
      tests: [
        { name: 'flattens nested arrays', code: "assert.equal(typeof mod.flattenDeep, 'function', 'export flattenDeep'); assert.deepStrictEqual([...mod.flattenDeep([1, [2, [3, 4]], 5])], [1, 2, 3, 4, 5]);" },
        { name: 'very deep nesting', code: 'assert.deepStrictEqual([...mod.flattenDeep([[[[42]]]])], [42]);' },
        { name: 'empty arrays vanish', code: 'assert.deepStrictEqual([...mod.flattenDeep([[], [1, []], []])], [1]);' },
        { name: 'a non-array value yields itself', code: "assert.deepStrictEqual([...mod.flattenDeep('solo')], ['solo']);" },
        { name: 'order is preserved', code: 'assert.deepStrictEqual([...mod.flattenDeep([[1, 2], [3, [4, 5]], 6])], [1, 2, 3, 4, 5, 6]);' },
      ],
      hints: [
        'Two branches: Array.isArray(value) recurses, everything else yields once.',
        'Inside the array branch, loop the items and `yield* flattenDeep(item)` each one.',
        'yield* forwards every value the inner generator produces, in place.',
      ],
      explanation:
        'yield* splices an entire inner sequence into the outer one, so the recursion reads exactly like the definition: an array flattens to the flattening of its items. Without yield* you would need an inner loop per level, re-yielding values by hand. Compare rec-flatten from Functions Deep Dive, which built the whole result array eagerly — this version produces values one at a time, so a consumer can stop after the first few without ever touching the rest of the structure.',
      skills: ['generators', 'recursion'],
    }),
  ]
);

// ---------- Lesson: lazy-sequences ----------

const lazySequencesLesson = lesson(
  'lazy-sequences',
  'Lazy Pipelines & Bounded Infinity',
  `
## Sequences that outrun arrays

Nothing stops a generator from running forever — and that is a feature:

\`\`\`js
function* naturals() {
  let n = 1;
  while (true) yield n++;
}

function* take(src, count) {
  if (count <= 0) return;
  let taken = 0;
  for (const value of src) {
    yield value;
    taken += 1;
    if (taken >= count) return;
  }
}

[...take(naturals(), 3)]; // [1, 2, 3] — terminates!
\`\`\`

Line by line: \`naturals\` describes ALL positive integers, but describes is the right word — no loop spins until something pulls. \`take\` is a generator that consumes another iterable: its \`for...of\` pulls from \`src\` one value at a time, re-yields it, and **returns** once the quota is reached. Returning from a generator ends it, and crucially stops pulling — the infinite source simply never gets asked for a fourth value.

Note the order inside take's loop: yield first, THEN count, THEN maybe return. Checking after the yield means take pulls exactly \`count\` values — a version that pulls one extra to "see if it should stop" would run one needless (possibly expensive) production step.

This consumer-side bounding is the deal with infinite sequences: the producer promises laziness, and some step in the chain MUST bound the pull. \`[...naturals()]\` honors no such bound — it hangs.

### Common mistakes

- Spreading or \`for...of\`-ing an unbounded generator with no break/take — the program loops forever.
- Forgetting that chained generator wrappers share the SOURCE: two takes from the same generator object continue, they do not restart.
`,
  [
    quiz({
      slug: 'quiz-infinite-spread',
      prompt: 'With `function* naturals() { let n = 1; while (true) yield n++; }` — what does `[...naturals()]` do?',
      options: [
        'It never terminates — spread keeps pulling until done, and done never comes',
        'It returns the first 1000 numbers',
        'It throws a RangeError immediately',
        'It returns an empty array, because the generator is lazy and never starts running',
      ],
      answer: 0,
      skills: ['generators'],
      explanation:
        'Spread is an EAGER consumer: it pulls until the iterator reports done. An infinite generator never does, so the loop spins forever (until memory runs out). Infinite sequences are safe to define and pass around — but every consumption path must be bounded by something like take, a loop break, or a slice quota.',
    }),
    outputEx({
      slug: 'output-lazy-pull',
      code: code`
        function* source() {
          let n = 1;
          while (true) {
            console.log('producing', n);
            yield n;
            n += 1;
          }
        }
        function* take(src, count) {
          if (count <= 0) return;
          let taken = 0;
          for (const value of src) {
            yield value;
            taken += 1;
            if (taken >= count) return;
          }
        }
        console.log('nothing produced yet');
        console.log([...take(source(), 2)].join(','));
      `,
      difficulty: 2,
      hints: [
        "The 'nothing produced yet' line prints before ANY 'producing' line — why?",
        'take pulls exactly 2 values, so the source body runs exactly twice.',
      ],
      skills: ['generators'],
      explanation:
        "Laziness is visible in the log order: constructing source() and take(...) runs nothing, so 'nothing produced yet' comes first. Spread then drives take, which pulls from source exactly twice — two 'producing' lines — before returning at its quota. The infinite while(true) is never a problem because nobody asks for a third value.",
    }),
    ...variants(
      [
        {
          slug: 'lazy-take',
          reviewOf: 'functional-patterns/generators/lazy-sequences/lazy-pipeline-challenge',
          title: 'take',
          prompt: code`
            Export a generator function \`take(iterable, n)\` yielding at most the first \`n\` values of any iterable.
            It must work on INFINITE sources, and must not pull more than \`n\` values from the source
            (yield first, then check the quota — do not pull an extra value just to decide to stop).
          `,
          starter: 'export function* take(iterable, n) {\n  // your code here\n}\n',
          sol: 'export function* take(iterable, n) {\n  if (n <= 0) return;\n  let taken = 0;\n  for (const value of iterable) {\n    yield value;\n    taken += 1;\n    if (taken >= n) return;\n  }\n}',
          tests: [
            { name: 'takes from a finite array', code: "assert.equal(typeof mod.take, 'function', 'export take'); assert.deepStrictEqual([...mod.take([1, 2, 3, 4], 2)], [1, 2]);" },
            { name: 'bounds an infinite generator', code: 'function* nat() { let n = 1; while (true) yield n++; } assert.deepStrictEqual([...mod.take(nat(), 3)], [1, 2, 3]);' },
            { name: 'pulls exactly n from the source', code: 'let produced = 0; function* src() { while (true) { produced += 1; yield produced; } } assert.deepStrictEqual([...mod.take(src(), 2)], [1, 2]); assert.equal(produced, 2, "must not pull a 3rd value just to stop");' },
            { name: 'n = 0 yields nothing', code: 'let produced = 0; function* src() { while (true) { produced += 1; yield produced; } } assert.deepStrictEqual([...mod.take(src(), 0)], []); assert.equal(produced, 0);' },
            { name: 'short source ends early', code: 'assert.deepStrictEqual([...mod.take([1], 5)], [1]);' },
          ],
          nudge: "Pull from the source one value at a time and stop as soon as you have n; never read one extra.",
          hint: 'for...of the source; yield, increment a counter, and return once the counter reaches n.',
          why: 'Take is the universal bound that makes infinite sequences usable. The pull-count test enforces the subtle contract: checking the quota AFTER yielding means the source runs exactly n times — the sloppy pull-then-check version would execute one extra production step, which matters when each value costs a computation or a query.',
        },
        {
          slug: 'lazy-take-while',
          title: 'takeWhile',
          prompt: 'Export a generator function `takeWhile(iterable, pred)` yielding values while `pred(value)` stays truthy, stopping permanently at the FIRST failure (even if later values would pass).',
          starter: 'export function* takeWhile(iterable, pred) {\n  // your code here\n}\n',
          sol: 'export function* takeWhile(iterable, pred) {\n  for (const value of iterable) {\n    if (!pred(value)) return;\n    yield value;\n  }\n}',
          tests: [
            { name: 'stops at the first failure', code: "assert.equal(typeof mod.takeWhile, 'function', 'export takeWhile'); assert.deepStrictEqual([...mod.takeWhile([1, 2, 9, 3], (n) => n < 5)], [1, 2], 'the 3 after the 9 must NOT appear');" },
            { name: 'bounds an infinite source', code: 'function* nat() { let n = 1; while (true) yield n++; } assert.deepStrictEqual([...mod.takeWhile(nat(), (n) => n <= 4)], [1, 2, 3, 4]);' },
            { name: 'all values pass', code: 'assert.deepStrictEqual([...mod.takeWhile([1, 2], (n) => true)], [1, 2]);' },
            { name: 'first value fails → empty', code: 'assert.deepStrictEqual([...mod.takeWhile([9, 1], (n) => n < 5)], []);' },
          ],
          nudge: "Stop for good at the first value that fails, even if later values would pass.",
          hint: 'Check the predicate BEFORE yielding; return (not continue) on failure.',
          why: 'takeWhile is a condition-shaped bound where take is a count-shaped one. The first test pins the semantic people get wrong: it is not filter — one failure ends the sequence for good, which is exactly what makes it safe on infinite sources where filter would search forever after the last match.',
        },
        {
          slug: 'lazy-map',
          vocab: ['data-transformation'],
          title: 'mapLazy',
          prompt: 'Export a generator function `mapLazy(iterable, fn)` yielding `fn(value)` for each value — computing each result only when pulled. Array.prototype.map would try to materialize an infinite source; this must not.',
          starter: 'export function* mapLazy(iterable, fn) {\n  // your code here\n}\n',
          sol: 'export function* mapLazy(iterable, fn) {\n  for (const value of iterable) {\n    yield fn(value);\n  }\n}',
          tests: [
            { name: 'maps values', code: "assert.equal(typeof mod.mapLazy, 'function', 'export mapLazy'); assert.deepStrictEqual([...mod.mapLazy([1, 2, 3], (n) => n * 10)], [10, 20, 30]);" },
            { name: 'computes only what is pulled', code: 'let produced = 0; function* src() { while (true) { produced += 1; yield produced; } } const g = mod.mapLazy(src(), (n) => n * 2); assert.equal(g.next().value, 2); assert.equal(g.next().value, 4); assert.equal(produced, 2, "only two values may have been pulled");' },
            { name: 'empty source', code: 'assert.deepStrictEqual([...mod.mapLazy([], (n) => n)], []);' },
          ],
          nudge: "Do the work only when a value is requested: pull one value from the source, transform it, yield it.",
          hint: 'for...of the source and yield fn(value) — the generator machinery supplies the laziness.',
          why: 'The body is identical in shape to eager map, but yield changes the execution model: each fn call happens at pull time, interleaved with the consumer. The manual-next test proves it — after two pulls, only two source values ever existed. Lazy map over an infinite source is a perfectly ordinary value you can pass around.',
        },
        {
          slug: 'lazy-filter',
          vocab: ['data-transformation'],
          title: 'filterLazy',
          prompt: 'Export a generator function `filterLazy(iterable, pred)` yielding only the values where `pred(value)` is truthy, pulling from the source on demand.',
          starter: 'export function* filterLazy(iterable, pred) {\n  // your code here\n}\n',
          sol: 'export function* filterLazy(iterable, pred) {\n  for (const value of iterable) {\n    if (pred(value)) yield value;\n  }\n}',
          tests: [
            { name: 'filters values', code: "assert.equal(typeof mod.filterLazy, 'function', 'export filterLazy'); assert.deepStrictEqual([...mod.filterLazy([1, 2, 3, 4], (n) => n % 2 === 0)], [2, 4]);" },
            { name: 'lazy over an infinite source', code: 'function* nat() { let n = 1; while (true) yield n++; } const g = mod.filterLazy(nat(), (n) => n % 3 === 0); assert.equal(g.next().value, 3); assert.equal(g.next().value, 6);' },
            { name: 'pulls just enough to find each match', code: 'let produced = 0; function* src() { while (true) { produced += 1; yield produced; } } const g = mod.filterLazy(src(), (n) => n % 5 === 0); assert.equal(g.next().value, 5); assert.equal(produced, 5, "finding the first match needs exactly 5 pulls");' },
            { name: 'nothing matches on a finite source', code: 'assert.deepStrictEqual([...mod.filterLazy([1, 3], (n) => n > 10)], []);' },
          ],
          nudge: "Pull values on demand and yield only those that pass; rejected values are simply skipped.",
          hint: 'for...of with an if around the yield — skipped values just loop again.',
          why: 'A skipped value does not pause the generator — the loop continues pulling until something passes, so one consumer pull may trigger several source pulls (the produced-count test shows 5 pulls for the first multiple of 5). That is lazy filter’s contract: demand flows through it, amplified as needed, but never runs ahead of demand.',
        },
        {
          slug: 'lazy-chunk',
          vocab: ['data-transformation'],
          title: 'chunked',
          prompt: 'Export a generator function `chunked(iterable, size)` grouping values into arrays of `size`, yielding the final partial chunk if one remains. `[...chunked([1, 2, 3, 4, 5], 2)]` → `[[1, 2], [3, 4], [5]]`.',
          starter: 'export function* chunked(iterable, size) {\n  // your code here\n}\n',
          sol: 'export function* chunked(iterable, size) {\n  let chunk = [];\n  for (const value of iterable) {\n    chunk.push(value);\n    if (chunk.length === size) {\n      yield chunk;\n      chunk = [];\n    }\n  }\n  if (chunk.length > 0) yield chunk;\n}',
          tests: [
            { name: 'even split', code: "assert.equal(typeof mod.chunked, 'function', 'export chunked'); assert.deepStrictEqual([...mod.chunked([1, 2, 3, 4], 2)], [[1, 2], [3, 4]]);" },
            { name: 'partial final chunk', code: 'assert.deepStrictEqual([...mod.chunked([1, 2, 3, 4, 5], 2)], [[1, 2], [3, 4], [5]]);' },
            { name: 'size larger than input', code: 'assert.deepStrictEqual([...mod.chunked([1, 2], 10)], [[1, 2]]);' },
            { name: 'empty input yields no chunks', code: 'assert.deepStrictEqual([...mod.chunked([], 3)], []);' },
            { name: 'works on any iterable', code: "assert.deepStrictEqual([...mod.chunked('abcde', 2)], [['a', 'b'], ['c', 'd'], ['e']]);" },
          ],
          nudge: "Collect values into a buffer and yield it whenever it reaches size. Do not forget what is left at the end.",
          hint: 'Accumulate into a buffer array; yield and reset it at size; flush the leftover after the loop.',
          why: 'Chunked buffers at most one chunk at a time, so it can batch a stream far larger than memory — the shape behind paginated API writes and bulk database inserts. The after-loop flush is the classic off-by-one spot: forget it and every input whose length is not a multiple of size silently loses its tail.',
        },
        {
          slug: 'lazy-paginate',
          vocab: ['pagination'],
          title: 'paginate',
          prompt: "Export a generator function `paginate(items, pageSize)` yielding page objects `{ page, items }` with 1-based page numbers. `[...paginate(['a', 'b', 'c'], 2)]` → `[{ page: 1, items: ['a', 'b'] }, { page: 2, items: ['c'] }]`.",
          starter: 'export function* paginate(items, pageSize) {\n  // your code here\n}\n',
          sol: 'export function* paginate(items, pageSize) {\n  let page = 1;\n  for (let i = 0; i < items.length; i += pageSize) {\n    yield { page, items: items.slice(i, i + pageSize) };\n    page += 1;\n  }\n}',
          tests: [
            { name: 'pages with 1-based numbers', code: "assert.equal(typeof mod.paginate, 'function', 'export paginate'); assert.deepStrictEqual([...mod.paginate(['a', 'b', 'c'], 2)], [{ page: 1, items: ['a', 'b'] }, { page: 2, items: ['c'] }]);" },
            { name: 'exact multiple → no empty page', code: 'assert.deepStrictEqual([...mod.paginate([1, 2], 2)], [{ page: 1, items: [1, 2] }]);' },
            { name: 'empty input → no pages', code: 'assert.deepStrictEqual([...mod.paginate([], 3)], []);' },
            { name: 'pulling one page at a time', code: "const g = mod.paginate([1, 2, 3, 4, 5], 2); assert.deepStrictEqual(g.next().value, { page: 1, items: [1, 2] }); assert.deepStrictEqual(g.next().value, { page: 2, items: [3, 4] });" },
          ],
          nudge: "Walk the array in steps of pageSize and number the pages from 1.",
          hint: 'Step an index by pageSize and slice [i, i + pageSize); slice clamps the last page for you.',
          why: 'Yielding pages on demand mirrors how UIs actually consume them — the manual-next test is literally a "load more" button. slice’s clamping makes the partial last page free, and the loop condition makes the no-empty-page rule automatic: exact multiples simply end the loop.',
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
          skills: ['generators', 'iterators', ...(p.vocab || [])],
        })
    ),
    codeEx({
      slug: 'lazy-pipeline-challenge',
      title: 'Challenge: a lazy pipeline engine',
      prompt: code`
        Export \`lazyPipeline(source, ops)\` where \`source\` is any iterable and \`ops\` is an array of steps:
        \`['map', fn]\`, \`['filter', pred]\`, or \`['take', n]\`. Return an iterable that applies the steps
        in order, COMPLETELY lazily — with an infinite source, ops ending in a take must still terminate.
        Example: \`[...lazyPipeline(naturals(), [['filter', isEven], ['map', square], ['take', 3]])]\` → \`[4, 16, 36]\`.
      `,
      difficulty: 3,
      starter: code`
        export function lazyPipeline(source, ops) {
          // wrap source in one lazy layer per op; return the final iterable
        }
      `,
      solution: code`
        function* applyOp(src, kind, arg) {
          if (kind === 'map') {
            for (const value of src) yield arg(value);
          } else if (kind === 'filter') {
            for (const value of src) {
              if (arg(value)) yield value;
            }
          } else if (kind === 'take') {
            if (arg <= 0) return;
            let taken = 0;
            for (const value of src) {
              yield value;
              taken += 1;
              if (taken >= arg) return;
            }
          } else {
            throw new Error('unknown op: ' + kind);
          }
        }

        export function lazyPipeline(source, ops) {
          let current = source;
          for (const [kind, arg] of ops) {
            current = applyOp(current, kind, arg);
          }
          return current;
        }
      `,
      tests: [
        { name: 'single map over a finite source', code: "assert.equal(typeof mod.lazyPipeline, 'function', 'export lazyPipeline'); assert.deepStrictEqual([...mod.lazyPipeline([1, 2, 3], [['map', (n) => n * 2]])], [2, 4, 6]);" },
        { name: 'filter → map → take over an INFINITE source terminates', code: "function* nat() { let n = 1; while (true) yield n++; } assert.deepStrictEqual([...mod.lazyPipeline(nat(), [['filter', (n) => n % 2 === 0], ['map', (n) => n * n], ['take', 3]])], [4, 16, 36]);" },
        { name: 'op order matters', code: "assert.deepStrictEqual([...mod.lazyPipeline([1, 2, 3, 4], [['map', (n) => n * 2], ['filter', (n) => n > 4]])], [6, 8]); assert.deepStrictEqual([...mod.lazyPipeline([1, 2, 3, 4], [['filter', (n) => n > 4], ['map', (n) => n * 2]])], []);" },
        { name: 'empty ops passes the source through', code: "assert.deepStrictEqual([...mod.lazyPipeline([7, 8], [])], [7, 8]);" },
        { name: 'take bounds the pulls', code: "let produced = 0; function* src() { while (true) { produced += 1; yield produced; } } [...mod.lazyPipeline(src(), [['take', 2]])]; assert.equal(produced, 2, 'a bare take must pull exactly n');" },
        { name: 'take then map still terminates', code: "function* nat() { let n = 1; while (true) yield n++; } assert.deepStrictEqual([...mod.lazyPipeline(nat(), [['take', 2], ['map', (n) => n + 100]])], [101, 102]);" },
      ],
      hints: [
        'Fold over ops: start with the source and wrap the current iterable once per step.',
        'Write one helper generator that, given (src, kind, arg), implements the three op kinds — you built each one as a drill already.',
        'Return the final wrapped iterable without consuming it; the CALLER decides when to pull.',
      ],
      explanation:
        'Each op wraps the previous iterable in one more paused generator, building a chain of lazy layers; nothing executes until the caller pulls, and then demand flows backwards through the chain one value at a time. That demand-driven flow is why an infinite source is harmless: the take layer stops asking, so every layer upstream stops producing. The ops array makes the pipeline DATA — it could arrive as JSON from a config file — and this wrap-one-layer-per-stage architecture is precisely how Node streams and Java/Rust-style lazy collection APIs are built.',
      skills: ['generators', 'composition', 'data-transformation'],
    }),
  ]
);

export default module_('generators', 'Generators & Lazy Sequences', [
  generatorBasicsLesson,
  lazySequencesLesson,
]);
