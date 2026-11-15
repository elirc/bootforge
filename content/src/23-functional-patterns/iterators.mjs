import { lesson, module_, codeEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// ---------- Lesson: iterator-protocol ----------

const iteratorProtocolLesson = lesson(
  'iterator-protocol',
  'The Iterator Protocol by Hand',
  `
## One tiny contract

Everything lazy in JavaScript — \`for...of\`, spread, generators, streams of results — rests on one tiny contract. An **iterator** is any object with a \`next()\` method that returns \`{ value, done }\`:

\`\`\`js
function countTo(limit) {
  let n = 0;
  return {
    next() {
      n += 1;
      if (n > limit) return { value: undefined, done: true };
      return { value: n, done: false };
    },
  };
}

const it = countTo(2);
it.next(); // { value: 1, done: false }
it.next(); // { value: 2, done: false }
it.next(); // { value: undefined, done: true }
\`\`\`

Line by line: \`countTo\` is a factory whose closure variable \`n\` is the iterator's private cursor — the same closure-as-state pattern from Functions Deep Dive. Each \`next()\` advances the cursor and reports either a value (\`done: false\`) or exhaustion (\`done: true\`). Nothing is precomputed: values exist only when asked for, which is why iterators can represent sequences too large — or too expensive — to build as arrays.

Iterators are **stateful and one-way**: once exhausted, a well-behaved iterator keeps answering \`{ value: undefined, done: true }\` forever. There is no rewind — you make a fresh iterator instead.

### Common mistakes

- Returning only \`value\` from \`next()\` — consumers check \`done\` to know when to stop, and without it loops never end.
- Expecting \`[...it]\` or \`for...of\` to work on a bare hand-rolled iterator: those need the *iterable* protocol (next lesson). For now, consume with explicit \`next()\` calls or a while loop.
`,
  [
    quiz({
      slug: 'quiz-next-shape',
      prompt: 'What must a well-behaved iterator’s `next()` method return?',
      options: [
        'An object of the shape `{ value, done }`',
        'The next value, or null once it is finished',
        'An array `[value, done]`',
        'A promise resolving to the next value',
      ],
      answer: 0,
      skills: ['iterators'],
      explanation:
        'The protocol is exactly one method returning one object shape: `value` carries the data, and the boolean `done` tells the consumer whether the sequence has ended. Returning the value directly would leave no way to distinguish a legitimate `null` or `undefined` value from exhaustion.',
    }),
    quiz({
      slug: 'quiz-exhausted-iterator',
      prompt: 'An iterator has just returned `{ done: true }`. What should every FURTHER call of `next()` return?',
      options: [
        '`{ value: undefined, done: true }` again — exhaustion is permanent',
        'It should throw an error',
        'It restarts from the first value, as if the iterator were brand new',
        'Whatever the last real value was',
      ],
      answer: 0,
      skills: ['iterators'],
      explanation:
        'Iterators are one-way: once done, a well-behaved iterator stays done no matter how often it is polled. Consumers rely on this — a wrapper that keeps pulling after the end must not suddenly see values again. To iterate the sequence a second time you create a NEW iterator.',
    }),
    outputEx({
      slug: 'output-manual-next',
      code: code`
        function countTo(limit) {
          let n = 0;
          return {
            next() {
              n += 1;
              if (n > limit) return { value: undefined, done: true };
              return { value: n, done: false };
            },
          };
        }
        const it = countTo(2);
        console.log(JSON.stringify(it.next()));
        console.log(JSON.stringify(it.next()));
        console.log(JSON.stringify(it.next()));
      `,
      hints: ['The third call is past the limit — what does the done branch return?'],
      skills: ['iterators'],
      explanation:
        'The first two calls advance the closure cursor and yield values 1 and 2 with done false. The third call finds n past the limit and reports exhaustion. Note the JSON of the done result shows only {"done":true} — JSON.stringify drops the undefined value, but the property is there.',
    }),
    ...variants(
      [
        {
          slug: 'count-to',
          vocab: ['closures'],
          title: 'A counting iterator',
          prompt: 'Export `countTo(limit)` returning a hand-rolled iterator: successive `next()` calls yield `{ value: 1, done: false }` up through `limit`, then `{ value: undefined, done: true }` forever after. `countTo(0)` is immediately done.',
          starter: 'export function countTo(limit) {\n  // return { next() { ... } } with a closure cursor\n}\n',
          sol: 'export function countTo(limit) {\n  let n = 0;\n  return {\n    next() {\n      n += 1;\n      if (n > limit) return { value: undefined, done: true };\n      return { value: n, done: false };\n    },\n  };\n}',
          tests: [
            { name: 'yields 1..limit then done', code: "assert.equal(typeof mod.countTo, 'function', 'export countTo'); const it = mod.countTo(2); assert.deepStrictEqual(it.next(), { value: 1, done: false }); assert.deepStrictEqual(it.next(), { value: 2, done: false }); assert.deepStrictEqual(it.next(), { value: undefined, done: true });" },
            { name: 'stays done forever', code: 'const it = mod.countTo(1); it.next(); it.next(); assert.equal(it.next().done, true); assert.equal(it.next().done, true);' },
            { name: 'countTo(0) is immediately done', code: 'assert.equal(mod.countTo(0).next().done, true);' },
            { name: 'independent iterators', code: 'const a = mod.countTo(3); const b = mod.countTo(3); a.next(); a.next(); assert.equal(b.next().value, 1, "each call of countTo must create fresh state");' },
          ],
          nudge: "An iterator is an object with next(). Keep a counter in a closure and decide between a value and done on each call.",
          hint: 'A closure variable holds the cursor; next() increments it and picks the done or value branch.',
          why: 'The cursor lives in the closure, so each countTo call manufactures an independent iterator — the last test proves two iterators never share position. The permanent-done behavior falls out naturally: once n passes limit, the first branch wins on every later call.',
        },
        {
          slug: 'array-iterator',
          vocab: ['closures'],
          title: 'Iterate an array by hand',
          prompt: 'Export `arrayIterator(arr)` returning an iterator over the array’s elements, implemented by hand with an index in a closure (do not call `arr[Symbol.iterator]`).',
          starter: 'export function arrayIterator(arr) {\n  // your code here\n}\n',
          sol: 'export function arrayIterator(arr) {\n  let i = 0;\n  return {\n    next() {\n      if (i >= arr.length) return { value: undefined, done: true };\n      return { value: arr[i++], done: false };\n    },\n  };\n}',
          tests: [
            { name: 'walks the elements in order', code: "assert.equal(typeof mod.arrayIterator, 'function', 'export arrayIterator'); const it = mod.arrayIterator(['a', 'b']); assert.deepStrictEqual(it.next(), { value: 'a', done: false }); assert.deepStrictEqual(it.next(), { value: 'b', done: false }); assert.equal(it.next().done, true);" },
            { name: 'empty array is immediately done', code: 'assert.equal(mod.arrayIterator([]).next().done, true);' },
            { name: 'does not modify the array', code: "const arr = [1, 2, 3]; const it = mod.arrayIterator(arr); it.next(); it.next(); assert.deepStrictEqual(arr, [1, 2, 3]);" },
          ],
          nudge: "Keep your own index in a closure and return done once it reaches the array length.",
          hint: 'Keep an index i; when i reaches arr.length switch to the done result.',
          why: 'This is essentially what the built-in array iterator does under the hood: a cursor plus bounds check. Writing it once demystifies for...of — the loop is just sugar for calling next() until done, and the array itself is never consumed or changed.',
        },
        {
          slug: 'drain',
          title: 'Drain an iterator',
          prompt: 'Export `drain(iter)`: consume a hand-rolled iterator (an object with only a `next()` method — spread will NOT work) and return an array of every value in order.',
          starter: 'export function drain(iter) {\n  // while loop over iter.next()\n}\n',
          sol: 'export function drain(iter) {\n  const out = [];\n  let result = iter.next();\n  while (!result.done) {\n    out.push(result.value);\n    result = iter.next();\n  }\n  return out;\n}',
          tests: [
            { name: 'collects every value', code: "assert.equal(typeof mod.drain, 'function', 'export drain'); let i = 0; const it = { next: () => (i < 3 ? { value: i++, done: false } : { value: undefined, done: true }) }; assert.deepStrictEqual(mod.drain(it), [0, 1, 2]);" },
            { name: 'empty iterator → empty array', code: 'const it = { next: () => ({ value: undefined, done: true }) }; assert.deepStrictEqual(mod.drain(it), []);' },
            { name: 'stops exactly at done', code: "let calls = 0; const it = { next: () => { calls += 1; return calls <= 2 ? { value: calls, done: false } : { value: undefined, done: true }; } }; assert.deepStrictEqual(mod.drain(it), [1, 2]); assert.equal(calls, 3, 'one final call discovers done; no polling past it');" },
          ],
          nudge: "Without Symbol.iterator, spread and for...of fail. Call next() yourself until it reports done.",
          hint: 'Call next() once before the loop, keep looping while result.done is false.',
          why: 'Drain is the consumer side of the protocol: pull, check done, repeat. The test iterator has no Symbol.iterator, so spread and for...of are unavailable — exactly the situation the while-loop pattern exists for. Note the inherent cost: discovering the end takes one extra next() call that yields no value.',
        },
        {
          slug: 'pull-n',
          reviewOf: 'functional-patterns/iterators/iterator-protocol/peekable-challenge',
          title: 'Pull at most n values',
          prompt: 'Export `pullN(iter, n)`: pull AT MOST `n` values from the iterator into an array (fewer if it ends early). The iterator keeps its position — calling `pullN(iter, 2)` twice returns the first two values, then the next two.',
          starter: 'export function pullN(iter, n) {\n  // your code here\n}\n',
          sol: 'export function pullN(iter, n) {\n  const out = [];\n  for (let i = 0; i < n; i++) {\n    const result = iter.next();\n    if (result.done) break;\n    out.push(result.value);\n  }\n  return out;\n}',
          tests: [
            { name: 'pulls n values', code: "assert.equal(typeof mod.pullN, 'function', 'export pullN'); let i = 0; const it = { next: () => ({ value: i++, done: false }) }; assert.deepStrictEqual(mod.pullN(it, 3), [0, 1, 2]);" },
            { name: 'successive pulls continue where the last stopped', code: 'let i = 0; const it = { next: () => ({ value: i++, done: false }) }; assert.deepStrictEqual(mod.pullN(it, 2), [0, 1]); assert.deepStrictEqual(mod.pullN(it, 2), [2, 3]);' },
            { name: 'stops early when the iterator ends', code: 'let i = 0; const it = { next: () => (i < 2 ? { value: i++, done: false } : { value: undefined, done: true }) }; assert.deepStrictEqual(mod.pullN(it, 5), [0, 1]);' },
            { name: 'n = 0 pulls nothing', code: 'let calls = 0; const it = { next: () => { calls += 1; return { value: 1, done: false }; } }; assert.deepStrictEqual(mod.pullN(it, 0), []); assert.equal(calls, 0, "must not touch the iterator at all");' },
          ],
          nudge: "Stop at n values or when the iterator runs out, whichever comes first. The iterator keeps its own position.",
          hint: 'A counted for-loop; break when a pull comes back done.',
          why: 'Because the iterator owns its own cursor, pullN gets batching for free: the second pull naturally resumes where the first stopped, with no bookkeeping in pullN itself. The test iterator here is INFINITE (never done) — pullN works anyway, something no array-converting approach could do.',
        },
        {
          slug: 'step-range',
          vocab: ['closures'],
          title: 'Range iterator with a step',
          prompt: 'Export `stepRange(start, end, step)` returning an iterator yielding `start`, `start + step`, `start + 2*step`, ... for every value strictly less than `end`. Assume `step` is positive.',
          starter: 'export function stepRange(start, end, step) {\n  // your code here\n}\n',
          sol: 'export function stepRange(start, end, step) {\n  let n = start;\n  return {\n    next() {\n      if (n >= end) return { value: undefined, done: true };\n      const value = n;\n      n += step;\n      return { value, done: false };\n    },\n  };\n}',
          tests: [
            { name: 'steps by 3', code: "assert.equal(typeof mod.stepRange, 'function', 'export stepRange'); const it = mod.stepRange(0, 10, 3); const vals = []; let r = it.next(); while (!r.done) { vals.push(r.value); r = it.next(); } assert.deepStrictEqual(vals, [0, 3, 6, 9]);" },
            { name: 'end is exclusive', code: 'const it = mod.stepRange(0, 6, 3); const vals = []; let r = it.next(); while (!r.done) { vals.push(r.value); r = it.next(); } assert.deepStrictEqual(vals, [0, 3]);' },
            { name: 'empty when start >= end', code: 'assert.equal(mod.stepRange(5, 5, 1).next().done, true);' },
          ],
          nudge: "Return the current value, then move it forward by step; stop before end.",
          hint: 'Capture the current n BEFORE adding step, and return that captured value.',
          why: 'The capture-then-advance ordering inside next() is the detail that trips people: returning n after incrementing skips the first value. The exclusive end bound matches how ranges work across languages and makes empty ranges (start >= end) fall out with no special case.',
        },
        {
          slug: 'repeatedly',
          vocab: ['closures'],
          title: 'Repeat a value n times',
          prompt: 'Export `repeatedly(value, times)` returning an iterator that yields `value` exactly `times` times, then is done.',
          starter: 'export function repeatedly(value, times) {\n  // your code here\n}\n',
          sol: 'export function repeatedly(value, times) {\n  let remaining = times;\n  return {\n    next() {\n      if (remaining <= 0) return { value: undefined, done: true };\n      remaining -= 1;\n      return { value, done: false };\n    },\n  };\n}',
          tests: [
            { name: 'repeats the value', code: "assert.equal(typeof mod.repeatedly, 'function', 'export repeatedly'); const it = mod.repeatedly('x', 2); assert.equal(it.next().value, 'x'); assert.equal(it.next().value, 'x'); assert.equal(it.next().done, true);" },
            { name: 'zero times is immediately done', code: "assert.equal(mod.repeatedly('x', 0).next().done, true);" },
            { name: 'works with object values', code: 'const o = { tag: 1 }; const it = mod.repeatedly(o, 2); assert.equal(it.next().value, o); assert.equal(it.next().value, o, "the SAME reference each time");' },
          ],
          nudge: "Count how many values are left; once none remain, report done.",
          hint: 'Count down a remaining counter in the closure.',
          why: 'The iterator stores a countdown, not a prebuilt array — repeatedly(bigObject, 1000000) costs almost nothing because the value is handed out by reference on demand. That is the core promise of iterators: describe a sequence without materializing it.',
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
          skills: ['iterators', ...(p.vocab || [])],
        })
    ),
    codeEx({
      slug: 'peekable-challenge',
      title: 'Challenge: a peekable iterator',
      prompt: code`
        Export \`peekable(iter)\` wrapping an iterator with one extra power:
        - \`peek()\` returns the result object the NEXT call of \`next()\` will return, WITHOUT consuming it
          (repeated peeks return the same result and pull from the source at most once);
        - \`next()\` behaves normally — if a peek is buffered, it returns that buffered result first.
        Parsers use this constantly: look at the next token to decide, then consume it.
      `,
      difficulty: 3,
      starter: 'export function peekable(iter) {\n  // return { peek() { ... }, next() { ... } }\n}\n',
      solution: code`
        export function peekable(iter) {
          let buffered = false;
          let buffer;
          return {
            peek() {
              if (!buffered) {
                buffer = iter.next();
                buffered = true;
              }
              return buffer;
            },
            next() {
              if (buffered) {
                buffered = false;
                return buffer;
              }
              return iter.next();
            },
          };
        }
      `,
      tests: [
        { name: 'peek does not consume', code: "assert.equal(typeof mod.peekable, 'function', 'export peekable'); let i = 0; const src = { next: () => ({ value: i++, done: false }) }; const p = mod.peekable(src); assert.equal(p.peek().value, 0); assert.equal(p.peek().value, 0); assert.equal(p.next().value, 0); assert.equal(p.next().value, 1);" },
        { name: 'repeated peeks pull from the source only once', code: 'let pulls = 0; const src = { next: () => { pulls += 1; return { value: pulls, done: false }; } }; const p = mod.peekable(src); p.peek(); p.peek(); p.peek(); assert.equal(pulls, 1, "peek must buffer, not re-pull");' },
        { name: 'next without a pending peek passes straight through', code: 'let i = 10; const src = { next: () => ({ value: i++, done: false }) }; const p = mod.peekable(src); assert.equal(p.next().value, 10); assert.equal(p.next().value, 11);' },
        { name: 'peek sees the end', code: 'const src = { next: () => ({ value: undefined, done: true }) }; const p = mod.peekable(src); assert.equal(p.peek().done, true); assert.equal(p.next().done, true);' },
        { name: 'interleaved peek and next stay consistent', code: 'let i = 0; const src = { next: () => (i < 2 ? { value: i++, done: false } : { value: undefined, done: true }) }; const p = mod.peekable(src); assert.equal(p.next().value, 0); assert.equal(p.peek().value, 1); assert.equal(p.next().value, 1); assert.equal(p.peek().done, true); assert.equal(p.next().done, true);' },
      ],
      hints: [
        'Keep two closure variables: a buffered flag and the buffered result object.',
        'peek(): if nothing is buffered, pull once from the source and remember it; always return the buffer.',
        'next(): if something is buffered, clear the flag and return it; otherwise pull directly.',
      ],
      explanation:
        'Peekable adds one slot of lookahead by buffering a single pulled result. The flag-plus-buffer pair is essential — you cannot use the buffer value itself as the signal, because a legitimate result could be anything, including a done marker. This wrapper is how tokenizers implement one-token lookahead, and it composes: peekable(anything-with-next) works on hand-rolled iterators, array iterators, and the generators of the next module alike.',
      skills: ['iterators', 'closures'],
    }),
  ]
);

// ---------- Lesson: custom-iterables ----------

const customIterablesLesson = lesson(
  'custom-iterables',
  'Iterables & Symbol.iterator',
  `
## Teaching for...of about your objects

An **iterable** is any object with a \`[Symbol.iterator]()\` method that returns a fresh iterator. That one method is the key to the whole language: \`for...of\`, spread, \`Array.from\`, and destructuring all call it behind the scenes. Arrays, strings, Maps, and Sets are iterable; your own objects can be too:

\`\`\`js
const range = (start, end) => ({
  [Symbol.iterator]() {
    let n = start;
    return {
      next: () => (n < end ? { value: n++, done: false } : { value: undefined, done: true }),
    };
  },
});

const r = range(1, 4);
[...r];  // [1, 2, 3]
[...r];  // [1, 2, 3] again — each spread gets a FRESH iterator
\`\`\`

Line by line: \`[Symbol.iterator]\` is a computed method name — the well-known symbol the language looks up. The method body creates a NEW cursor \`n\` on every call, then returns a hand-rolled iterator exactly like the last lesson's. Because each call starts a fresh cursor, the iterable is **reusable**: two spreads both see the full range.

That distinction is the heart of this lesson: an *iterator* is a one-shot cursor; an *iterable* is a factory of cursors. One object can be both (generators are), but the roles are different.

### Common mistakes

- Creating the iterator ONCE outside \`[Symbol.iterator]\` and returning the same object every call — the first loop drains it and every later loop sees an empty sequence.
- Writing \`Symbol.iterator()\` without the square brackets: it must be a computed property name, \`[Symbol.iterator]() { ... }\`.
`,
  [
    quiz({
      slug: 'quiz-iterable-vs-iterator',
      prompt: 'What is the difference between an iterable and an iterator?',
      options: [
        'An iterable’s `[Symbol.iterator]()` RETURNS an iterator; an iterator has `next()` and holds one pass’s position',
        'They are two names for the same protocol',
        'An iterator is lazy, an iterable is always an array',
        'An iterable has `next()`; an iterator has `[Symbol.iterator]()` and creates a fresh iterable for every new loop',
      ],
      answer: 0,
      skills: ['iterators'],
      explanation:
        'The iterable is the factory, the iterator is the cursor. for...of and spread take an ITERABLE, call its [Symbol.iterator]() to get a private iterator, and drive that with next() calls. Keeping the two roles straight explains every reuse bug in this lesson.',
    }),
    quiz({
      slug: 'quiz-stale-iterator',
      prompt: 'An object’s `[Symbol.iterator]()` returns the SAME iterator object on every call. What does the second of two consecutive `[...obj]` spreads produce?',
      options: [
        'An empty array — the first spread already exhausted the shared iterator',
        'The same values again',
        'A TypeError',
        'The values in reverse order',
      ],
      answer: 0,
      skills: ['iterators'],
      explanation:
        'Each spread asks for an iterator and pulls until done. If both spreads receive the same cursor, the first drives it to exhaustion and the second starts at done, collecting nothing. Returning a FRESH iterator — with fresh cursor state — from every [Symbol.iterator]() call is what makes an iterable reusable.',
    }),
    outputEx({
      slug: 'output-spread-range',
      code: code`
        const range = (start, end) => ({
          [Symbol.iterator]() {
            let n = start;
            return {
              next: () => (n < end ? { value: n++, done: false } : { value: undefined, done: true }),
            };
          },
        });
        const r = range(1, 4);
        console.log([...r].join(','));
        console.log([...r].join(','));
        let sum = 0;
        for (const x of r) sum += x;
        console.log('sum:', sum);
      `,
      difficulty: 2,
      hints: ['Each spread and the for...of loop each call [Symbol.iterator]() and get a fresh cursor.'],
      skills: ['iterators'],
      explanation:
        'Every consumer — both spreads and the for...of — calls [Symbol.iterator]() and receives a brand-new iterator with its own n starting at 1. So the range yields 1,2,3 all three times, and the loop sums them to 6. Reusability comes from fresh cursors, not from any rewinding.',
    }),
    ...variants(
      [
        {
          slug: 'range-iterable',
          title: 'A reusable range',
          prompt: 'Export `range(start, end)` returning an ITERABLE (not a bare iterator) that yields the integers from `start` up to but not including `end`. It must be reusable: spreading it twice gives the same values both times.',
          starter: 'export function range(start, end) {\n  return {\n    [Symbol.iterator]() {\n      // return a fresh iterator each call\n    },\n  };\n}\n',
          sol: 'export function range(start, end) {\n  return {\n    [Symbol.iterator]() {\n      let n = start;\n      return {\n        next() {\n          if (n >= end) return { value: undefined, done: true };\n          return { value: n++, done: false };\n        },\n      };\n    },\n  };\n}',
          tests: [
            { name: 'spreads to the values', code: "assert.equal(typeof mod.range, 'function', 'export range'); assert.deepStrictEqual([...mod.range(1, 4)], [1, 2, 3]);" },
            { name: 'reusable: second spread sees everything', code: 'const r = mod.range(0, 3); assert.deepStrictEqual([...r], [0, 1, 2]); assert.deepStrictEqual([...r], [0, 1, 2]);' },
            { name: 'works in for...of', code: 'let sum = 0; for (const x of mod.range(1, 5)) sum += x; assert.equal(sum, 10);' },
            { name: 'empty range', code: 'assert.deepStrictEqual([...mod.range(3, 3)], []);' },
          ],
          nudge: "An iterable makes a fresh iterator each time Symbol.iterator is called. Where must the cursor live for that to work?",
          hint: 'Declare the cursor INSIDE [Symbol.iterator]() so every call starts fresh.',
          why: 'The cursor must be born inside [Symbol.iterator]() — that placement is the entire reusability guarantee, which the double-spread test checks. Put `let n = start` outside the method and the object still "works" once, then silently turns into an empty sequence.',
        },
        {
          slug: 'cycle-bounded',
          title: 'Bounded cycle',
          prompt: "Export `cycle(arr, times)` returning a reusable iterable that yields the array's elements in order, repeated `times` full rounds: `[...cycle(['a', 'b'], 2)]` → `['a', 'b', 'a', 'b']`. With `times` 0 or an empty array it yields nothing.",
          starter: 'export function cycle(arr, times) {\n  // your code here\n}\n',
          sol: 'export function cycle(arr, times) {\n  return {\n    [Symbol.iterator]() {\n      let round = 0;\n      let i = 0;\n      return {\n        next() {\n          if (arr.length === 0 || round >= times) return { value: undefined, done: true };\n          const value = arr[i];\n          i += 1;\n          if (i === arr.length) {\n            i = 0;\n            round += 1;\n          }\n          return { value, done: false };\n        },\n      };\n    },\n  };\n}',
          tests: [
            { name: 'two rounds', code: "assert.equal(typeof mod.cycle, 'function', 'export cycle'); assert.deepStrictEqual([...mod.cycle(['a', 'b'], 2)], ['a', 'b', 'a', 'b']);" },
            { name: 'zero times yields nothing', code: "assert.deepStrictEqual([...mod.cycle(['a'], 0)], []);" },
            { name: 'empty array yields nothing (and terminates!)', code: 'assert.deepStrictEqual([...mod.cycle([], 5)], []);' },
            { name: 'reusable', code: "const c = mod.cycle([1, 2], 1); assert.deepStrictEqual([...c], [1, 2]); assert.deepStrictEqual([...c], [1, 2]);" },
          ],
          nudge: "Track your position in the array and how many full rounds are done; an empty array or zero rounds yields nothing.",
          hint: 'Track an index and a completed-rounds counter; reset the index and bump the counter at the end of each round.',
          why: 'Two pieces of cursor state (index within the round, rounds completed) replace what would otherwise be a times-fold copy of the array. The empty-array guard is the sneaky case: without it the index never reaches arr.length, the round counter never advances, and spread hangs forever.',
        },
        {
          slug: 'enumerate',
          title: 'enumerate',
          prompt: "Export `enumerate(iterable)` returning an iterable of `[index, value]` pairs for ANY input iterable (arrays, strings, other custom iterables). `[...enumerate(['a', 'b'])]` → `[[0, 'a'], [1, 'b']]`.",
          starter: 'export function enumerate(iterable) {\n  // wrap iterable[Symbol.iterator]()\n}\n',
          sol: 'export function enumerate(iterable) {\n  return {\n    [Symbol.iterator]() {\n      const inner = iterable[Symbol.iterator]();\n      let i = 0;\n      return {\n        next() {\n          const result = inner.next();\n          if (result.done) return { value: undefined, done: true };\n          return { value: [i++, result.value], done: false };\n        },\n      };\n    },\n  };\n}',
          tests: [
            { name: 'pairs indexes with values', code: "assert.equal(typeof mod.enumerate, 'function', 'export enumerate'); assert.deepStrictEqual([...mod.enumerate(['a', 'b'])], [[0, 'a'], [1, 'b']]);" },
            { name: 'works on strings', code: "assert.deepStrictEqual([...mod.enumerate('hi')], [[0, 'h'], [1, 'i']]);" },
            { name: 'reusable', code: "const e = mod.enumerate(['x']); assert.deepStrictEqual([...e], [[0, 'x']]); assert.deepStrictEqual([...e], [[0, 'x']]);" },
            { name: 'empty input', code: 'assert.deepStrictEqual([...mod.enumerate([])], []);' },
          ],
          nudge: "Wrap the input's own iterator and pair each value with a counter you keep yourself.",
          hint: 'Inside [Symbol.iterator](), grab a fresh inner iterator from the input and keep your own index counter beside it.',
          why: 'Enumerate is an iterator TRANSFORMER: it delegates the pulling to the wrapped iterable and decorates each result with a counter. Acquiring the inner iterator inside [Symbol.iterator]() — not outside — is what keeps the wrapper reusable whenever the source iterable is.',
        },
        {
          slug: 'reversed-view',
          reviewOf: 'functional-patterns/iterators/custom-iterables/linked-list-challenge',
          title: 'A live reversed view',
          prompt: 'Export `reversedView(arr)` returning an iterable that walks the array backwards WITHOUT copying it. It must be a live view: if the array changes between iterations, the next iteration sees the current contents.',
          starter: 'export function reversedView(arr) {\n  // your code here\n}\n',
          sol: 'export function reversedView(arr) {\n  return {\n    [Symbol.iterator]() {\n      let i = arr.length - 1;\n      return {\n        next() {\n          if (i < 0) return { value: undefined, done: true };\n          return { value: arr[i--], done: false };\n        },\n      };\n    },\n  };\n}',
          tests: [
            { name: 'walks backwards', code: "assert.equal(typeof mod.reversedView, 'function', 'export reversedView'); assert.deepStrictEqual([...mod.reversedView([1, 2, 3])], [3, 2, 1]);" },
            { name: 'does not modify or copy the array', code: 'const arr = [1, 2]; const v = mod.reversedView(arr); [...v]; assert.deepStrictEqual(arr, [1, 2]);' },
            { name: 'live: sees later pushes', code: "const arr = [1, 2]; const v = mod.reversedView(arr); assert.deepStrictEqual([...v], [2, 1]); arr.push(3); assert.deepStrictEqual([...v], [3, 2, 1], 'the view must read the array at iteration time');" },
          ],
          nudge: "No copying: read from the array itself, starting at the end, each time an iteration begins.",
          hint: 'Read arr.length when [Symbol.iterator]() is called, not when reversedView is called.',
          why: 'Because the start index is computed inside [Symbol.iterator](), each iteration snapshots the length at that moment — the view stays current without ever copying. Compare arr.slice().reverse(): correct but O(n) memory per call, and frozen at copy time. Views trade isolation for cheapness; both are valid tools once you can build either.',
        },
        {
          slug: 'pairs-of',
          title: 'Iterable object entries',
          prompt: "Export `pairsOf(obj)` returning a reusable iterable of `[key, value]` pairs for the object's own keys, in `Object.keys` order.",
          starter: 'export function pairsOf(obj) {\n  // your code here\n}\n',
          sol: 'export function pairsOf(obj) {\n  return {\n    [Symbol.iterator]() {\n      const keys = Object.keys(obj);\n      let i = 0;\n      return {\n        next() {\n          if (i >= keys.length) return { value: undefined, done: true };\n          const key = keys[i++];\n          return { value: [key, obj[key]], done: false };\n        },\n      };\n    },\n  };\n}',
          tests: [
            { name: 'yields key-value pairs', code: "assert.equal(typeof mod.pairsOf, 'function', 'export pairsOf'); assert.deepStrictEqual([...mod.pairsOf({ a: 1, b: 2 })], [['a', 1], ['b', 2]]);" },
            { name: 'destructures in for...of', code: "const out = []; for (const [k, v] of mod.pairsOf({ x: 10 })) out.push(k + '=' + v); assert.deepStrictEqual(out, ['x=10']);" },
            { name: 'empty object', code: 'assert.deepStrictEqual([...mod.pairsOf({})], []);' },
            { name: 'reusable', code: 'const p = mod.pairsOf({ a: 1 }); [...p]; assert.deepStrictEqual([...p], [["a", 1]]);' },
          ],
          nudge: "Each new iteration should start from the first key again.",
          hint: 'Capture Object.keys(obj) inside [Symbol.iterator]() and walk it with an index.',
          why: 'Plain objects are the one everyday container that is NOT iterable — for...of on an object throws. pairsOf retrofits iteration by snapshotting the keys per pass, which is exactly what Object.entries does eagerly; this version just does it on demand, and the [key, value] pair shape destructures directly in the loop head.',
        },
        {
          slug: 'take-iterable',
          title: 'takeIterable',
          prompt: 'Export `takeIterable(iterable, n)` returning a REUSABLE iterable of at most the first `n` values of the input. Unlike pullN from last lesson (which consumed a shared iterator), every iteration of the result starts over from the beginning of the source iterable.',
          starter: 'export function takeIterable(iterable, n) {\n  // your code here\n}\n',
          sol: 'export function takeIterable(iterable, n) {\n  return {\n    [Symbol.iterator]() {\n      const inner = iterable[Symbol.iterator]();\n      let taken = 0;\n      return {\n        next() {\n          if (taken >= n) return { value: undefined, done: true };\n          const result = inner.next();\n          if (result.done) return { value: undefined, done: true };\n          taken += 1;\n          return { value: result.value, done: false };\n        },\n      };\n    },\n  };\n}',
          tests: [
            { name: 'takes the first n', code: "assert.equal(typeof mod.takeIterable, 'function', 'export takeIterable'); assert.deepStrictEqual([...mod.takeIterable([1, 2, 3, 4], 2)], [1, 2]);" },
            { name: 'n larger than the source → everything', code: 'assert.deepStrictEqual([...mod.takeIterable([1, 2], 10)], [1, 2]);' },
            { name: 'n = 0 → nothing', code: 'assert.deepStrictEqual([...mod.takeIterable([1, 2], 0)], []);' },
            { name: 'reusable — both spreads start over', code: 'const t = mod.takeIterable([7, 8, 9], 2); assert.deepStrictEqual([...t], [7, 8]); assert.deepStrictEqual([...t], [7, 8]);' },
            { name: 'works on strings', code: "assert.deepStrictEqual([...mod.takeIterable('hello', 3)], ['h', 'e', 'l']);" },
          ],
          nudge: "Every iteration of the result starts the input again from the beginning and stops after n values or when the input ends.",
          hint: 'Per pass: fresh inner iterator, fresh taken counter, and TWO done conditions (count reached, or source ended).',
          why: 'Take has two independent stop conditions — the quota and the source ending — and the tests probe both. Making it an iterable-returning wrapper rather than an iterator-consuming function changes its character completely: the same takeIterable value can be iterated, logged, and iterated again, because each pass re-derives everything from the source.',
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
          skills: ['iterators', ...(p.vocab || [])],
        })
    ),
    codeEx({
      slug: 'linked-list-challenge',
      title: 'Challenge: iterable linked list',
      prompt: code`
        A linked list is chained nodes: \`{ value, next }\`, where \`next\` is the following node or \`null\`.
        Export \`fromLinkedList(head)\` returning a REUSABLE iterable of the node values in order.
        \`head\` may be \`null\` (the empty list). Spread, for...of, and destructuring must all work:
        \`const [first] = fromLinkedList(head)\`.
      `,
      difficulty: 3,
      starter: 'export function fromLinkedList(head) {\n  // { value, next } chain → iterable\n}\n',
      solution: code`
        export function fromLinkedList(head) {
          return {
            [Symbol.iterator]() {
              let node = head;
              return {
                next() {
                  if (node === null) return { value: undefined, done: true };
                  const value = node.value;
                  node = node.next;
                  return { value, done: false };
                },
              };
            },
          };
        }
      `,
      tests: [
        { name: 'spreads the chain in order', code: "assert.equal(typeof mod.fromLinkedList, 'function', 'export fromLinkedList'); const head = { value: 1, next: { value: 2, next: { value: 3, next: null } } }; assert.deepStrictEqual([...mod.fromLinkedList(head)], [1, 2, 3]);" },
        { name: 'empty list', code: 'assert.deepStrictEqual([...mod.fromLinkedList(null)], []);' },
        { name: 'single node', code: "assert.deepStrictEqual([...mod.fromLinkedList({ value: 'only', next: null })], ['only']);" },
        { name: 'reusable across passes', code: 'const head = { value: 1, next: { value: 2, next: null } }; const it = mod.fromLinkedList(head); assert.deepStrictEqual([...it], [1, 2]); assert.deepStrictEqual([...it], [1, 2]);' },
        { name: 'destructuring takes the first values', code: 'const head = { value: 9, next: { value: 8, next: null } }; const [first] = mod.fromLinkedList(head); assert.equal(first, 9);' },
        { name: 'does not modify the nodes', code: 'const head = { value: 1, next: null }; [...mod.fromLinkedList(head)]; assert.deepStrictEqual(head, { value: 1, next: null });' },
      ],
      hints: [
        'The cursor is a NODE reference this time, not an index — start it at head inside [Symbol.iterator]().',
        'Each next(): if the cursor is null report done; otherwise capture node.value, advance to node.next, return the value.',
        'head itself must stay untouched so later passes can start from it again.',
      ],
      explanation:
        'The cursor generalizes: an index worked for arrays, a node pointer works for linked structures — the protocol never changes, so every consumer (spread, for...of, destructuring) works on day one. Capturing head in the closure and walking a LOCAL node variable is what makes the iterable reusable and non-destructive; advancing head itself would consume the list. This is the standard recipe for making any custom data structure a first-class citizen of the language.',
      skills: ['iterators'],
    }),
  ]
);

export default module_('iterators', 'Iterators & Iterables', [
  iteratorProtocolLesson,
  customIterablesLesson,
]);
