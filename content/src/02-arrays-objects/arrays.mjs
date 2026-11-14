import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code, traceStateEx } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';
import { explainBack } from '../01-js-fundamentals/_explain.mjs';
import warmupBridge from './warmup.mjs';

// ---------- Lesson: array basics ----------

const arrayBasicsLesson = lesson(
  'array-basics',
  'Indexing, push/pop, slice/splice',
  `
## Arrays: ordered collections

An array holds values in order, indexed from **0**. \`arr.length\` is always one past the last index.

\`\`\`js
const items = ['a', 'b', 'c'];
items[0]              // 'a'
items[items.length - 1]  // 'c' — the last element
items.at(-1)          // 'c' — same thing, modern form
items[5]              // undefined — out of bounds is NOT an error
\`\`\`

### Growing and shrinking (mutating!)

\`\`\`js
const stack = ['a'];
stack.push('b');      // ['a', 'b']       — add to END, returns new length
const top = stack.pop();   // 'b', stack is ['a'] — remove from END, returns the element
stack.unshift('z');   // ['z', 'a']       — add to FRONT
stack.shift();        // removes 'z' from the front and returns it
\`\`\`

Walk it: \`push\`/\`pop\` work the end; \`unshift\`/\`shift\` work the front. All four **mutate** the array in place. Note the return values: push returns the new *length*, pop returns the removed *element* — mixing those up is a classic bug.

### slice vs splice — the big one

- \`slice(start, end)\` — **copy** a range (end exclusive). Does NOT touch the original.
- \`splice(start, deleteCount, ...newItems)\` — **surgically mutate**: remove/insert in place, returns the removed items.

\`\`\`js
const a = [1, 2, 3, 4];
a.slice(1, 3)        // [2, 3]; a unchanged
a.splice(1, 2)       // returns [2, 3]; a is now [1, 4] — mutated!
\`\`\`

### Finding things

\`arr.includes(v)\` → boolean; \`arr.indexOf(v)\` → index or **-1** (check for -1!).

### Common mistakes

- Confusing slice (copy) with splice (mutate).
- Forgetting indexOf returns -1, not null/undefined, when absent.
- Off-by-one: the last index is \`length - 1\`.
`,
  [
    quiz({
      slug: 'quiz-slice-splice',
      prompt: 'Which statement is true about `slice` and `splice`?',
      options: [
        'Both mutate the original array',
        'slice mutates the array; splice returns a copy',
        'slice copies; splice mutates',
        'Neither mutates: both return new arrays',
      ],
      answer: 2,
      explanation:
        'slice returns a copy of the selected range and leaves the original untouched; splice edits the array in place (removing and/or inserting) and returns what it removed. The similar names are a permanent trap — s-l-i-c-e is safe.',
    }),
    outputEx({
      slug: 'output-push-pop',
      code: code`
        const arr = [1, 2];
        const len = arr.push(3);
        const popped = arr.pop();
        console.log(len);
        console.log(popped);
        console.log(arr);
      `,
      explanation:
        'push(3) grows the array to [1, 2, 3] and returns the NEW LENGTH (3). pop() removes and returns the last element (also 3 here), leaving [1, 2]. The two 3s printed have different meanings — length vs element.',
    }),
    ...variants(
      [
        { slug: 'first-and-last', fn: 'firstAndLast', desc: 'returns the two-element array `[first, last]` of a non-empty array', cases: [{ args: [[1, 2, 3]], expect: [1, 3] }, { args: [['solo']], expect: ['solo', 'solo'] }], sol: 'export function firstAndLast(arr) {\n  return [arr[0], arr[arr.length - 1]];\n}', hint: 'Index 0 and index length - 1.', why: 'The last index is always `length - 1` because indexing starts at 0. For a one-element array, first and last are the same element — no special case needed.' },
        { slug: 'nth-from-end', fn: 'nthFromEnd', desc: 'returns the element `n` places from the end (n = 1 means the last element); return `null` when the array is too short (args: arr, n)', cases: [{ args: [[10, 20, 30], 1], expect: 30 }, { args: [[10, 20, 30], 3], expect: 10 }, { args: [[10], 5], expect: null }], sol: 'export function nthFromEnd(arr, n) {\n  if (n > arr.length) return null;\n  return arr[arr.length - n];\n}', hint: 'The index is length - n; guard when n exceeds length.', why: 'Counting from the end is index arithmetic: last is `length - 1`, which is `length - n` with n = 1. The guard converts an out-of-range read (which would quietly give undefined) into an explicit null.' },
        { slug: 'take-first', skills: ['immutability'], fn: 'takeFirst', desc: 'returns a NEW array with the first `n` elements (the whole array if n exceeds length); must not mutate the input (args: arr, n)', cases: [{ args: [[1, 2, 3, 4], 2], expect: [1, 2] }, { args: [[1, 2], 10], expect: [1, 2] }, { args: [[1, 2], 0], expect: [] }], sol: 'export function takeFirst(arr, n) {\n  return arr.slice(0, n);\n}', hint: 'slice(0, n) — slice clamps n to the length automatically.', why: 'slice copies and never mutates, and it forgives out-of-range ends by clamping to the array length — so the "n too big" case needs no code at all.' },
        { slug: 'drop-first', skills: ['immutability'], fn: 'dropFirst', desc: 'returns a NEW array without the first `n` elements (args: arr, n)', cases: [{ args: [[1, 2, 3, 4], 2], expect: [3, 4] }, { args: [[1, 2], 5], expect: [] }, { args: [[1, 2], 0], expect: [1, 2] }], sol: 'export function dropFirst(arr, n) {\n  return arr.slice(n);\n}', hint: 'slice with only a start index runs to the end.', why: 'One-argument slice copies from `n` to the end. take/drop with slice are the building blocks of pagination: page k is `items.slice(k * size, (k + 1) * size)`.' },
        { slug: 'remove-at', skills: ['immutability'], reviewOf: 'arrays-objects/arrays/array-basics/splice-practice', fn: 'removeAt', desc: 'returns a NEW array with the element at index `i` removed, without mutating the input (args: arr, i)', cases: [{ args: [['a', 'b', 'c'], 1], expect: ['a', 'c'] }, { args: [['a'], 0], expect: [] }, { args: [['a', 'b'], 5], expect: ['a', 'b'] }], sol: 'export function removeAt(arr, i) {\n  return [...arr.slice(0, i), ...arr.slice(i + 1)];\n}', hint: 'Glue together the part before i and the part after i.', why: 'Two slices skip exactly index i, and spreading them into a fresh literal makes the copy explicit. (`arr.toSpliced(i, 1)` is the new built-in for this; the slice form works everywhere and shows the mechanics.)' },
        { slug: 'insert-at', skills: ['immutability'], fn: 'insertAt', desc: 'returns a NEW array with `value` inserted at index `i` (existing elements shift right); do not mutate (args: arr, i, value)', cases: [{ args: [['a', 'c'], 1, 'b'], expect: ['a', 'b', 'c'] }, { args: [[], 0, 'x'], expect: ['x'] }, { args: [['a'], 1, 'b'], expect: ['a', 'b'] }], sol: 'export function insertAt(arr, i, value) {\n  return [...arr.slice(0, i), value, ...arr.slice(i)];\n}', hint: 'before-part, the new value, after-part — spread into one literal.', why: 'The insertion point splits the array into before/after slices with NO gap (`slice(0, i)` then `slice(i)`), and the new value sits between them. Compare removeAt: there the second slice starts at i + 1 to skip an element.' },
        { slug: 'index-of-or-null', fn: 'positionOf', desc: 'returns the index of `target` in the array, or `null` (not -1) when absent (args: arr, target)', cases: [{ args: [['a', 'b', 'c'], 'b'], expect: 1 }, { args: [[1, 2], 9], expect: null }, { args: [['x'], 'x'], expect: 0 }], sol: 'export function positionOf(arr, target) {\n  const i = arr.indexOf(target);\n  return i === -1 ? null : i;\n}', hint: 'indexOf gives -1 for missing; translate that sentinel to null.', why: 'indexOf uses -1 as its "not found" sentinel because every real index is >= 0. Translating sentinels into explicit null at module boundaries prevents the classic bug of using a -1 as a real index (arr[-1] is just undefined).' },
        { slug: 'contains-all', skills: ['data-transformation'], fn: 'containsAll', desc: 'returns `true` when the array `arr` includes every value in the array `needles` (args: arr, needles); an empty needles array → true', cases: [{ args: [[1, 2, 3], [1, 3]], expect: true }, { args: [[1, 2], [1, 9]], expect: false }, { args: [[1], []], expect: true }], sol: 'export function containsAll(arr, needles) {\n  return needles.every((n) => arr.includes(n));\n}', hint: 'every needle must pass an includes check.', why: 'includes answers membership for one value; every lifts that to all needles. Empty needles is vacuously true — there is nothing to miss.' },
        { slug: 'middle-slice', fn: 'middleSlice', desc: 'returns a NEW array without the first and last elements, e.g. `[1,2,3,4]` → `[2,3]`; arrays with fewer than 3 elements → `[]`', cases: [{ args: [[1, 2, 3, 4]], expect: [2, 3] }, { args: [[1, 2]], expect: [] }, { args: [[1, 2, 3]], expect: [2] }], sol: 'export function middleSlice(arr) {\n  return arr.slice(1, -1);\n}', hint: 'slice(1, -1): start after the first, stop before the last.', why: 'Negative end indexes count from the end, so `slice(1, -1)` trims one element off each side. For length <= 2 the range is empty or inverted, and slice returns [] rather than erroring — graceful by design.' },
      ],
      (p) =>
        pureFnEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    pureFnEx({
      slug: 'safe-get',
      skills: ['crud-validation'],
      title: 'Safe index access',
      prompt:
        'Export `safeGet(arr, i, fallback)` returning `arr[i]` when `i` is a valid index (0 ≤ i < length), else `fallback`.',
      fn: 'safeGet',
      cases: [
        { args: [[10, 20], 1, -1], expect: 20 },
        { args: [[10, 20], 5, -1], expect: -1 },
        { args: [[10, 20], -1, 'none'], expect: 'none' },
        { args: [[10, 20], 0, -1], expect: 10 },
        { args: [[10, 20], 2, -1], expect: -1 },
      ],
      difficulty: 2,
      starter: 'export function safeGet(arr, i, fallback) {\n  // your code here\n}\n',
      solution: code`
        export function safeGet(arr, i, fallback) {
          if (i < 0 || i >= arr.length) return fallback;
          return arr[i];
        }
      `,
      hints: ['Guard both bounds before indexing.'],
      explanation:
        'Out-of-bounds reads yield `undefined` silently, so the bounds check must be explicit: both below zero and at-or-past length are invalid. Note `?? fallback` alone would be wrong if the array legitimately stores undefined — index arithmetic is the honest check.',
    }),
    codeEx({
      slug: 'mutate-vs-copy',
      skills: ['immutability'],
      title: 'Mutating and non-mutating pop',
      prompt: code`
        Export two functions:
        - \`popInPlace(arr)\` — removes and returns the last element using \`pop\` (mutates the input).
        - \`withoutLast(arr)\` — returns a NEW array missing the last element; the input must be untouched.
      `,
      difficulty: 2,
      starter: code`
        export function popInPlace(arr) {
          // mutate
        }

        export function withoutLast(arr) {
          // do NOT mutate
        }
      `,
      solution: code`
        export function popInPlace(arr) {
          return arr.pop();
        }

        export function withoutLast(arr) {
          return arr.slice(0, -1);
        }
      `,
      tests: [
        { name: 'popInPlace returns last and mutates', code: "assert.equal(typeof mod.popInPlace, 'function', 'export popInPlace'); const a = [1, 2, 3]; assert.equal(mod.popInPlace(a), 3); assert.deepStrictEqual(a, [1, 2]);" },
        { name: 'withoutLast copies', code: "assert.equal(typeof mod.withoutLast, 'function', 'export withoutLast'); const b = [1, 2, 3]; assert.deepStrictEqual(mod.withoutLast(b), [1, 2]); assert.deepStrictEqual(b, [1, 2, 3]);" },
        { name: 'withoutLast on single element', code: 'assert.deepStrictEqual(mod.withoutLast([9]), []);' },
        { name: 'withoutLast works on a frozen input', code: "const b = Object.freeze([1, 2, 3]); assert.deepStrictEqual(mod.withoutLast(b), [1, 2]);" },
      ],
      hints: [
        'pop already does exactly what popInPlace needs.',
        'slice(0, -1) copies everything except the last element.',
      ],
      explanation:
        'The same logical operation in both styles: pop mutates and returns the element; slice(0, -1) leaves the original alone and returns the shortened copy (negative indexes count from the end). Knowing which style you are using — and which one a method gives you — is the core skill of this lesson, and the copying style is what React state will demand later.',
    }),
    pureFnEx({
      slug: 'rotate-left',
      title: 'Rotate left',
      prompt:
        'Export `rotateLeft(arr)` returning a NEW array with the first element moved to the end, e.g. `[1, 2, 3]` → `[2, 3, 1]`. Empty arrays return `[]`. Do not mutate.',
      fn: 'rotateLeft',
      cases: [
        { args: [[1, 2, 3]], expect: [2, 3, 1] },
        { args: [['only']], expect: ['only'] },
        { args: [[]], expect: [] },
      ],
      difficulty: 2,
      starter: 'export function rotateLeft(arr) {\n  // your code here\n}\n',
      solution: code`
        export function rotateLeft(arr) {
          if (arr.length === 0) return [];
          return [...arr.slice(1), arr[0]];
        }
      `,
      hints: ['Everything-after-first, then the first element, in one new literal.'],
      explanation:
        'slice(1) copies the tail; appending `arr[0]` completes the rotation — all without touching the input. The empty guard avoids putting a stray `undefined` (from `[][0]`) into the result.',
    }),
    codeEx({
      slug: 'splice-practice',
      title: 'Challenge: todo list surgery',
      prompt: code`
        Export \`updateTodos(todos, action)\` that MUTATES the \`todos\` array with splice/push and returns it. \`action\` is an object:
        - \`{ type: 'add', text }\` → push \`text\` to the end
        - \`{ type: 'remove', index }\` → remove the one item at that index (ignore out-of-range indexes: no change)
        - \`{ type: 'replace', index, text }\` → replace the item at that index with \`text\` (ignore out-of-range)
        - any other type → no change
      `,
      difficulty: 3,
      starter: 'export function updateTodos(todos, action) {\n  // your code here\n}\n',
      solution: code`
        export function updateTodos(todos, action) {
          const inRange = action.index >= 0 && action.index < todos.length;
          if (action.type === 'add') {
            todos.push(action.text);
          } else if (action.type === 'remove' && inRange) {
            todos.splice(action.index, 1);
          } else if (action.type === 'replace' && inRange) {
            todos.splice(action.index, 1, action.text);
          }
          return todos;
        }
      `,
      tests: [
        { name: 'add pushes', code: "assert.equal(typeof mod.updateTodos, 'function', 'export updateTodos'); const t = ['a']; assert.deepStrictEqual(mod.updateTodos(t, { type: 'add', text: 'b' }), ['a', 'b']);" },
        { name: 'remove splices one', code: "assert.deepStrictEqual(mod.updateTodos(['a', 'b', 'c'], { type: 'remove', index: 1 }), ['a', 'c']);" },
        { name: 'replace swaps in place', code: "assert.deepStrictEqual(mod.updateTodos(['a', 'b'], { type: 'replace', index: 0, text: 'z' }), ['z', 'b']);" },
        { name: 'out-of-range remove ignored', code: "assert.deepStrictEqual(mod.updateTodos(['a'], { type: 'remove', index: 9 }), ['a']);" },
        { name: 'replace at index === length ignored', code: "assert.deepStrictEqual(mod.updateTodos(['a', 'b'], { type: 'replace', index: 2, text: 'z' }), ['a', 'b']);" },
        { name: 'unknown type ignored', code: "assert.deepStrictEqual(mod.updateTodos(['a'], { type: 'nope' }), ['a']);" },
        { name: 'mutates the same array', code: "const arr = ['x']; assert.strictEqual(mod.updateTodos(arr, { type: 'add', text: 'y' }), arr);" },
      ],
      hints: [
        'splice(index, 1) deletes one element; splice(index, 1, newItem) deletes one and inserts one.',
        'Compute the in-range check once — remove and replace both need it.',
        'The function returns the SAME array object it was given.',
      ],
      explanation:
        'splice is the swiss-army mutator: `(i, 1)` deletes, `(i, 1, x)` replaces — delete-count then insertions. The identity test (`strictEqual(result, arr)`) confirms this is in-place surgery, not a copy. Action objects driving a mutation switch is a preview of the reducer pattern — whose immutable version you will meet in the data-shaping module.',
    }),
    explainBack({
      slug: 'explain-slice-splice',
      title: 'Explain it back: slice or splice',
      prompt: 'Explain the difference between `slice` and `splice`, and which one you reach for when the caller\'s array must not change.',
      rubric: [
        ['slice-copies', 'Says `slice` returns a copy of part of the array and leaves the original alone.'],
        ['splice-mutates', 'Says `splice` removes or inserts in place, changes the original and returns the removed items.'],
      ],
      model: 'slice(start, end) copies a section into a new array and never touches the original. splice(start, count, ...items) edits the array in place and returns what it removed. When the caller still holds the array, as with state or a shared list, I use slice or spread, never splice.',
      explanation: 'Knowing which methods mutate is the first half of every immutable update. The mutators to watch for are `push`, `pop`, `shift`, `unshift`, `splice`, `sort` and `reverse`.',
    }),
  ]
);

// ---------- Lesson: iteration methods ----------

const iterationLesson = lesson(
  'iteration-methods',
  'map, filter, find, some/every',
  `
## Declarative iteration

Each method takes a function and applies it to every element — you say *what*, the method handles the loop:

| method | callback answers | returns |
|---|---|---|
| \`map\` | "what does this become?" | new array, same length |
| \`filter\` | "keep this?" (boolean) | new array, ≤ length |
| \`find\` | "is this the one?" | first match or \`undefined\` |
| \`some\` | "does ANY match?" | boolean |
| \`every\` | "do ALL match?" | boolean |

None of them mutate the original.

### Worked example

\`\`\`js
const products = [
  { name: 'pen', price: 2, inStock: true },
  { name: 'book', price: 12, inStock: false },
  { name: 'mug', price: 8, inStock: true },
];

const names = products.map((p) => p.name);             // ['pen', 'book', 'mug']
const cheap = products.filter((p) => p.price < 10);    // pen + mug objects
const book = products.find((p) => p.name === 'book');  // the book object
const anyOut = products.some((p) => !p.inStock);       // true
const allPriced = products.every((p) => p.price > 0);  // true
\`\`\`

Line by line: \`map\` extracts one field from each object — the length never changes. \`filter\` keeps the objects whose callback returned true — whole objects, not just prices. \`find\` stops at the **first** match (or gives \`undefined\`). \`some\`/\`every\` answer yes/no questions and also stop early when the answer is settled.

### Common mistakes

- Using map when you ignore the result (that's a \`for...of\` or \`forEach\`).
- Forgetting \`find\` can return \`undefined\` — guard before using the result.
- \`every\` on an empty array is \`true\`, \`some\` is \`false\` (vacuous truth — usually fine, occasionally surprising).
`,
  [
    quiz({
      slug: 'quiz-pick-method',
      prompt:
        'You have an array of orders and need a boolean: "is at least one order unpaid?" Which method fits best?',
      options: ['`map`', '`filter`', '`some`', '`every`'],
      answer: 2,
      explanation:
        '`some` returns a boolean and short-circuits at the first match — exactly "at least one". `filter(...).length > 0` computes the same answer but builds a throwaway array and scans everything.',
    }),
    quiz({
      slug: 'quiz-empty-every',
      prompt: 'What are `[].every((x) => x > 5)` and `[].some((x) => x > 5)`?',
      options: [
        '`true` and `true`',
        '`false` and `false`',
        '`true` and `false`',
        '`false` and `true`',
      ],
      answer: 2,
      explanation:
        'every on an empty array is vacuously true (no element violates the rule); some is false (no element satisfies it). "All my dragons are green" is true when you own no dragons.',
    }),
    outputEx({
      slug: 'output-map-filter-chain',
      code: code`
        const nums = [1, 2, 3, 4, 5];
        const result = nums.filter((n) => n % 2 === 0).map((n) => n * 10);
        console.log(result);
        console.log(nums.find((n) => n > 3));
        console.log(nums.find((n) => n > 99));
      `,
      difficulty: 2,
      hints: ['filter first ([2, 4]), then map. find returns the first match — or what, if none?'],
      explanation:
        'filter keeps the evens [2, 4]; map scales them to [20, 40]. find returns the FIRST element > 3 (which is 4), and undefined when nothing matches — the most important find fact.',
    }),
    ...variants(
      [
        { slug: 'names-of', skills: ['data-transformation'], fn: 'namesOf', desc: 'maps an array of `{ name, ... }` objects to an array of just the names', cases: [{ args: [[{ name: 'Ada', age: 36 }, { name: 'Bob', age: 20 }]], expect: ['Ada', 'Bob'] }, { args: [[]], expect: [] }], sol: 'export function namesOf(people) {\n  return people.map((p) => p.name);\n}', hint: 'map with an arrow that picks the property.', why: 'Projection — extracting one field from each record — is the single most common map use. Length in equals length out; only the shape of each element changes.' },
        { slug: 'with-tax-map', skills: ['data-transformation'], fn: 'withTax', desc: 'maps an array of net prices (numbers) to gross prices: each multiplied by 1.5 (50% tax)', cases: [{ args: [[100, 10]], expect: [150, 15] }, { args: [[]], expect: [] }, { args: [[0]], expect: [0] }], sol: 'export function withTax(prices) {\n  return prices.map((p) => p * 1.5);\n}', hint: 'One map, one multiplication.', why: 'map applies the transform uniformly and returns the new array; the original prices are untouched. If you catch yourself writing `const out = []; for (...) out.push(f(x))` — that IS map.' },
        { slug: 'active-users', skills: ['data-transformation'], fn: 'activeUsers', desc: 'filters an array of `{ name, active }` users down to the active ones (whole objects)', cases: [{ args: [[{ name: 'a', active: true }, { name: 'b', active: false }]], expect: [{ name: 'a', active: true }] }, { args: [[]], expect: [] }], sol: 'export function activeUsers(users) {\n  return users.filter((u) => u.active);\n}', hint: 'filter with the flag itself as the predicate.', why: 'The property is already a boolean, so it IS the predicate — no `=== true` needed. filter returns the surviving objects whole; pair it with map when you want only some fields.' },
        { slug: 'long-words', fn: 'longWords', desc: 'filters an array of strings to those with more than 4 characters', cases: [{ args: [['hi', 'hello', 'worlds']], expect: ['hello', 'worlds'] }, { args: [['a', 'bb']], expect: [] }, { args: [['tree', 'hello']], expect: ['hello'] }], sol: 'export function longWords(words) {\n  return words.filter((w) => w.length > 4);\n}', hint: 'Predicate on w.length.', why: 'A filter predicate can test anything computable from the element. "More than 4" is strict >, so 4-letter words are excluded — reading the boundary carefully is half of filter correctness.' },
        { slug: 'find-by-id', skills: ['data-transformation'], fn: 'findById', desc: 'finds the object with the given `id` in an array of `{ id, ... }`, returning it, or `null` when absent (args: items, id)', cases: [{ args: [[{ id: 1, v: 'a' }, { id: 2, v: 'b' }], 2], expect: { id: 2, v: 'b' } }, { args: [[{ id: 1 }], 9], expect: null }], sol: 'export function findById(items, id) {\n  return items.find((item) => item.id === id) ?? null;\n}', hint: 'find, then ?? null to normalize the miss.', why: 'find yields the first matching element or undefined; `?? null` converts that into an explicit null so callers get a consistent contract. findById is THE workhorse of every CRUD route handler.' },
        { slug: 'any-overdue', skills: ['data-transformation'], fn: 'anyOverdue', desc: 'returns `true` when ANY task in an array of `{ title, daysLate }` has daysLate > 0', cases: [{ args: [[{ title: 'a', daysLate: 0 }, { title: 'b', daysLate: 3 }]], expect: true }, { args: [[{ title: 'a', daysLate: 0 }]], expect: false }, { args: [[]], expect: false }, { args: [[{ title: 'a', daysLate: 1 }]], expect: true }], sol: 'export function anyOverdue(tasks) {\n  return tasks.some((t) => t.daysLate > 0);\n}', hint: 'some: at least one.', why: 'some evaluates the predicate until the first true, then stops — efficient and reads like the business question. The empty array gives false: nothing can be overdue.' },
        { slug: 'all-complete', skills: ['data-transformation'], fn: 'allComplete', desc: 'returns `true` when EVERY task in an array of `{ done }` objects has `done: true` (empty array → true)', cases: [{ args: [[{ done: true }, { done: true }]], expect: true }, { args: [[{ done: true }, { done: false }]], expect: false }, { args: [[]], expect: true }], sol: 'export function allComplete(tasks) {\n  return tasks.every((t) => t.done);\n}', hint: 'every: all must pass.', why: 'every stops at the first false. The empty-array result (true) is correct for "can we close this project?" — with no tasks, nothing blocks closing. If empty should mean no, guard the length explicitly.' },
        { slug: 'emails-of-admins', skills: ['data-transformation'], reviewOf: 'arrays-objects/arrays/iteration-methods/inventory-report-challenge', fn: 'adminEmails', desc: 'returns the emails of users whose role is `"admin"` from an array of `{ email, role }` (filter then map)', cases: [{ args: [[{ email: 'a@x.io', role: 'admin' }, { email: 'b@x.io', role: 'user' }, { email: 'c@x.io', role: 'admin' }]], expect: ['a@x.io', 'c@x.io'] }, { args: [[]], expect: [] }], sol: "export function adminEmails(users) {\n  return users.filter((u) => u.role === 'admin').map((u) => u.email);\n}", hint: 'Chain: filter picks the rows, map picks the column.', why: 'filter narrows the rows, then map projects the column — the SELECT email WHERE role = admin of JavaScript. Chaining works because filter returns a real array with all the same methods.' },
        { slug: 'label-with-index', fn: 'numberedList', desc: "maps an array of strings to `'N. text'` lines numbered from 1, using map's second (index) argument: `['a','b']` → `['1. a', '2. b']`", cases: [{ args: [['a', 'b']], expect: ['1. a', '2. b'] }, { args: [[]], expect: [] }], sol: 'export function numberedList(items) {\n  return items.map((item, i) => `${i + 1}. ${item}`);\n}', hint: 'The map callback receives (element, index).', why: 'Every iteration callback receives the index as its second argument — no manual counter needed. The +1 converts zero-based indexes to human one-based numbering, the most common use of that argument.' },
      ],
      (p) =>
        pureFnEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    pureFnEx({
      slug: 'first-failing',
      skills: ['data-transformation', 'crud-validation'],
      title: 'find with a reason',
      prompt:
        "Export `firstInvalid(fields)` taking an array of `{ name, value }` and returning the NAME of the first field whose value is an empty string, or `null` if all are filled.",
      fn: 'firstInvalid',
      cases: [
        { args: [[{ name: 'user', value: 'ada' }, { name: 'email', value: '' }, { name: 'bio', value: '' }]], expect: 'email' },
        { args: [[{ name: 'user', value: 'ada' }]], expect: null },
        { args: [[]], expect: null },
      ],
      difficulty: 2,
      starter: 'export function firstInvalid(fields) {\n  // your code here\n}\n',
      solution: code`
        export function firstInvalid(fields) {
          const bad = fields.find((f) => f.value === '');
          return bad ? bad.name : null;
        }
      `,
      hints: [
        'find the offending object first, then extract its name.',
        'Reading .name off undefined throws — guard the miss.',
      ],
      explanation:
        'Two steps on purpose: find returns the whole object (or undefined), and the guard extracts `.name` only when something was found. Writing `fields.find(...).name` directly crashes on valid forms — the undefined-from-find guard is a reflex worth building early.',
    }),
    pureFnEx({
      slug: 'count-matching',
      skills: ['data-transformation'],
      title: 'Count without counting',
      prompt:
        'Export `countWhere(nums, min)` returning how many numbers in the array are >= `min`. Use filter and length (no loop).',
      fn: 'countWhere',
      cases: [
        { args: [[1, 5, 8, 3], 4], expect: 2 },
        { args: [[], 1], expect: 0 },
        { args: [[2, 2], 2], expect: 2 },
      ],
      difficulty: 2,
      starter: 'export function countWhere(nums, min) {\n  // your code here\n}\n',
      solution: 'export function countWhere(nums, min) {\n  return nums.filter((n) => n >= min).length;\n}',
      hints: ['The length of the filtered array IS the count.'],
      explanation:
        'filter produces the matching subset; its length answers "how many". For huge arrays a reduce or loop avoids building the intermediate array, but filter-length is the clearest first spelling of a conditional count.',
    }),
    codeEx({
      slug: 'inventory-report-challenge',
      skills: ['data-transformation'],
      title: 'Challenge: inventory questions',
      prompt: code`
        Export \`inventoryReport(products)\` where each product is \`{ name, price, stock }\`.
        Return an object:
        - \`names\`: array of all product names
        - \`available\`: array of names (not objects) of products with stock > 0
        - \`anyExpensive\`: boolean — is any price > 1000?
        - \`allInStock\`: boolean — do all products have stock > 0?
        Use map / filter / some / every — no manual loops.
      `,
      difficulty: 3,
      starter: 'export function inventoryReport(products) {\n  // your code here\n}\n',
      solution: code`
        export function inventoryReport(products) {
          return {
            names: products.map((p) => p.name),
            available: products.filter((p) => p.stock > 0).map((p) => p.name),
            anyExpensive: products.some((p) => p.price > 1000),
            allInStock: products.every((p) => p.stock > 0),
          };
        }
      `,
      tests: [
        { name: 'mixed inventory', code: "assert.equal(typeof mod.inventoryReport, 'function', 'export inventoryReport'); assert.deepStrictEqual(mod.inventoryReport([{ name: 'pen', price: 2, stock: 5 }, { name: 'laptop', price: 1500, stock: 0 }]), { names: ['pen', 'laptop'], available: ['pen'], anyExpensive: true, allInStock: false });" },
        { name: 'all good', code: "assert.deepStrictEqual(mod.inventoryReport([{ name: 'mug', price: 8, stock: 2 }]), { names: ['mug'], available: ['mug'], anyExpensive: false, allInStock: true });" },
        { name: 'empty inventory', code: 'assert.deepStrictEqual(mod.inventoryReport([]), { names: [], available: [], anyExpensive: false, allInStock: true });' },
        { name: 'boundaries: price exactly 1000, stock exactly 1', code: "assert.deepStrictEqual(mod.inventoryReport([{ name: 'cup', price: 1000, stock: 1 }]), { names: ['cup'], available: ['cup'], anyExpensive: false, allInStock: true });" },
      ],
      hints: [
        'Each answer is one method call (available needs two, chained).',
        'available: filter by stock, then map to names.',
        'The empty-array case follows from the methods themselves — no special-casing.',
      ],
      explanation:
        'Four business questions, four declarative answers — each method matching the question shape: transformation → map, subset → filter+map, existence → some, universality → every. The empty-inventory expectations (some false, every true) come straight from the vacuous-truth rules, for free.',
    }),
    explainBack({
      slug: 'explain-pick-iteration-method',
      title: 'Explain it back: which array method',
      prompt: 'Explain how you choose between `map`, `filter`, `find` and `some` for a list of orders, by what each one returns.',
      rubric: [
        ['map-filter', 'Says `map` returns a same-length array of transformed items and `filter` returns the items that pass, as a new array.'],
        ['find-some', 'Says `find` returns the first matching item (or `undefined`) and `some` returns a boolean.'],
      ],
      model: 'I decide by the result I need. map gives a new array of the same length with each order transformed, filter gives a new array of only the orders that pass, find gives the first matching order or undefined, and some just answers true or false and stops at the first match.',
      explanation: 'Picking by the return type keeps code short and intention-revealing: a `filter(...).length > 0` that should have been `some` reads worse and does more work.',
    }),
  ]
);

// ---------- Lesson: reduce & sort ----------

const reduceSortLesson = lesson(
  'reduce-and-sort',
  'reduce, sort Comparators, reverse',
  `
## reduce: fold an array into one value

\`\`\`js
const total = [5, 10, 20].reduce((acc, n) => acc + n, 0);  // 35
\`\`\`

Trace it: the accumulator starts at the seed \`0\`. Each step runs the callback with (accumulator, element): 0+5 → 5, 5+10 → 15, 15+20 → 35. The final accumulator is the result. **Always pass the seed** — without it, reduce uses the first element as the seed, which crashes on empty arrays and misbehaves when the accumulator has a different shape than the elements (e.g. reducing objects into a number).

reduce can build anything: numbers, strings, objects, arrays. If map is "transform each" and filter is "keep some", reduce is "combine all".

### sort: in place, and alphabetical by default

\`\`\`js
const nums = [10, 2, 33];
nums.sort();                    // [10, 2, 33] — WRONG order!
\`\`\`

Why: with no comparator, sort converts every element to a **string** and compares character by character. \`'10'\` begins with \`'1'\`, which is less than \`'2'\`, so 10 lands before 2. Numbers need a comparator:

\`\`\`js
nums.sort((a, b) => a - b);     // ascending:  [2, 10, 33]
nums.sort((a, b) => b - a);     // descending: [33, 10, 2]
\`\`\`

The comparator returns negative ("a first"), positive ("b first"), or zero. And **sort mutates**: sort a copy — \`[...nums].sort(...)\` — when the original must survive. \`reverse\` also mutates; copy first the same way.

### Common mistakes

- \`.sort()\` on numbers without a comparator — string order: [10, 2, 33].
- Forgetting the reduce seed.
- Sorting state in place (React) instead of sorting a spread copy.
`,
  [
    quiz({
      slug: 'quiz-sort-default',
      prompt: 'What does `[25, 100, 3].sort()` evaluate to?',
      options: ['`[3, 25, 100]`', '`[100, 25, 3]`', '`[100, 3, 25]`', '`[25, 100, 3]` (unchanged)'],
      answer: 1,
      explanation:
        "Without a comparator, sort compares STRING forms character by character: '100' < '25' (because '1' < '2') and '25' < '3' (because '2' < '3'), giving [100, 25, 3]. For numbers, always pass `(a, b) => a - b`.",
    }),
    outputEx({
      slug: 'output-reduce-trace',
      code: code`
        const steps = [];
        const total = [2, 3, 4].reduce((acc, n) => {
          steps.push(acc + '+' + n);
          return acc + n;
        }, 10);
        console.log(steps.join(' | '));
        console.log(total);
      `,
      difficulty: 2,
      hints: ['The seed is 10. Each step returns the next accumulator.'],
      explanation:
        'With seed 10, the callback runs three times: 10+2 → 12, 12+3 → 15, 15+4 → 19. The logged trace makes the invisible accumulator visible — reduce is just a loop with a running variable, formalized.',
    }),
    outputEx({
      slug: 'output-sort-mutates',
      skills: ['immutability'],
      code: code`
        const original = [3, 1, 2];
        const sorted = [...original].sort((a, b) => a - b);
        const sameRef = original.sort((a, b) => b - a);
        console.log(sorted);
        console.log(original);
        console.log(sameRef === original);
      `,
      difficulty: 2,
      hints: ['sort returns the SAME array it mutated, not a copy.'],
      explanation:
        'The spread copy protects the first sort ([1, 2, 3]) — but the second sort mutates `original` in place to [3, 2, 1] AND returns the very same array object, so `sameRef === original` is true. sort returning the array is for chaining, not a sign of copying.',
    }),
    ...variants(
      [
        { slug: 'sum-reduce', tier: 'core', skills: ['data-transformation'], fn: 'sumOf', desc: 'sums an array of numbers with reduce (seed 0)', cases: [{ args: [[5, 10, 20]], expect: 35 }, { args: [[]], expect: 0 }, { args: [[-5, 5]], expect: 0 }], sol: 'export function sumOf(nums) {\n  return nums.reduce((acc, n) => acc + n, 0);\n}', hint: 'Accumulator + element, seeded with 0.', why: 'The seed 0 is the additive identity and the answer for the empty array. Without it, [].reduce throws "Reduce of empty array with no initial value" — the seed is not optional in practice.' },
        { slug: 'product-reduce', fn: 'productOf', desc: 'multiplies all numbers in an array together with reduce (empty array → 1)', cases: [{ args: [[2, 3, 4]], expect: 24 }, { args: [[]], expect: 1 }, { args: [[5, 0]], expect: 0 }], sol: 'export function productOf(nums) {\n  return nums.reduce((acc, n) => acc * n, 1);\n}', hint: 'Same shape as sum; the multiplicative identity is 1.', why: 'Each operation has its own identity seed: 0 for +, 1 for ×, "" for string concat, [] for array building. Choosing the identity makes the empty case automatically correct.' },
        { slug: 'total-cents-reduce', skills: ['data-transformation'], fn: 'cartTotal', desc: 'sums `price * qty` over an array of `{ price, qty }` line items with reduce', cases: [{ args: [[{ price: 100, qty: 2 }, { price: 50, qty: 1 }]], expect: 250 }, { args: [[]], expect: 0 }], sol: 'export function cartTotal(items) {\n  return items.reduce((acc, item) => acc + item.price * item.qty, 0);\n}', hint: 'The elements are objects, the accumulator is a number — the seed declares that.', why: 'The accumulator (number) and elements (objects) have different types, which is exactly when the explicit seed is mandatory: seedless reduce would start with an object as the accumulator and produce garbage.' },
        { slug: 'longest-reduce', skills: ['data-transformation'], fn: 'longestOf', desc: 'returns the longest string in an array using reduce (empty array → empty string; first wins ties)', cases: [{ args: [['ab', 'abcd', 'abc']], expect: 'abcd' }, { args: [[]], expect: '' }, { args: [['xx', 'yy']], expect: 'xx' }], sol: "export function longestOf(words) {\n  return words.reduce((best, w) => (w.length > best.length ? w : best), '');\n}", hint: 'The accumulator is the best-so-far; the ternary decides keep-or-replace.', why: 'Running champion expressed as a fold: the accumulator carries the current winner, and each step returns either the challenger or the champion. Strict > preserves first-wins-ties.' },
        { slug: 'sort-asc', skills: ['immutability'], fn: 'sortAscending', desc: 'returns a NEW array of the numbers sorted ascending — the input must not be mutated', cases: [{ args: [[10, 2, 33]], expect: [2, 10, 33] }, { args: [[]], expect: [] }, { args: [[5]], expect: [5] }], sol: 'export function sortAscending(nums) {\n  return [...nums].sort((a, b) => a - b);\n}', hint: 'Spread-copy first, then sort the copy with a numeric comparator.', why: 'Two defenses in one line: the spread copy keeps the caller’s array intact (sort mutates), and `a - b` forces numeric comparison (default sort would put 10 before 2).' },
        { slug: 'sort-desc', skills: ['immutability'], fn: 'sortDescending', desc: 'returns a NEW array of the numbers sorted descending, without mutating the input', cases: [{ args: [[10, 2, 33]], expect: [33, 10, 2] }, { args: [[1, 1]], expect: [1, 1] }], sol: 'export function sortDescending(nums) {\n  return [...nums].sort((a, b) => b - a);\n}', hint: 'Flip the subtraction: b - a.', why: '`b - a` returns positive when a < b, telling sort to put b first — descending. Swapping the operands of the subtraction is the entire difference between the two directions.' },
        { slug: 'sort-by-key', skills: ['immutability'], fn: 'sortByPrice', desc: 'returns a NEW array of `{ name, price }` objects sorted by price ascending (do not mutate)', cases: [{ args: [[{ name: 'b', price: 30 }, { name: 'a', price: 10 }]], expect: [{ name: 'a', price: 10 }, { name: 'b', price: 30 }] }, { args: [[]], expect: [] }], sol: 'export function sortByPrice(products) {\n  return [...products].sort((a, b) => a.price - b.price);\n}', hint: 'Subtract the KEY, not the objects.', why: 'Objects sort by whatever the comparator computes — here the price difference. The pattern `(a, b) => a.key - b.key` sorts any records by a numeric field; the objects themselves move, the comparator only reads.' },
        { slug: 'sort-strings', fn: 'sortNames', desc: 'returns a NEW array of strings sorted alphabetically using `localeCompare` (do not mutate)', cases: [{ args: [['banana', 'apple', 'cherry']], expect: ['apple', 'banana', 'cherry'] }, { args: [[]], expect: [] }], sol: 'export function sortNames(names) {\n  return [...names].sort((a, b) => a.localeCompare(b));\n}', hint: 'Strings compare with a.localeCompare(b), not subtraction.', why: 'Subtraction only works for numbers; `localeCompare` returns the same negative/zero/positive contract for strings and handles accents and case sensibly. Default no-comparator sort happens to work for plain lowercase ASCII, but localeCompare is the robust habit.' },
        { slug: 'min-reduce', skills: ['data-transformation'], fn: 'minOf', desc: 'returns the smallest number in a non-empty array using reduce with NO seed (the first element serves as the starting accumulator)', cases: [{ args: [[5, 2, 9]], expect: 2 }, { args: [[7]], expect: 7 }, { args: [[-1, -9]], expect: -9 }], sol: 'export function minOf(nums) {\n  return nums.reduce((min, n) => (n < min ? n : min));\n}', hint: 'Omit the seed: reduce starts with nums[0] and begins at index 1.', why: 'Seedless reduce uses the first element as the initial accumulator — exactly right for min/max, where seeding from the data avoids the all-negative bug. The trade-off: it throws on empty arrays, so only omit the seed when emptiness is impossible or already guarded.' },
      ],
      (p) =>
        pureFnEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
          tier: p.tier,
        })
    ),
    await traceStateEx({
      slug: 'trace-reduce-totals',
      tier: 'core',
      title: 'Trace the totals accumulator',
      prompt: 'Trace this reduce by hand. At each checkpoint, type the values listed as they are **just before** that line runs (objects as literals, such as `{ paid: 1200 }`).',
      skills: ['data-transformation'],
      code: code`
        const orders = [
          { status: 'paid', cents: 1200 },
          { status: 'open', cents: 500 },
          { status: 'paid', cents: 800 },
        ];
        const totals = orders.reduce((acc, o) => {
          acc[o.status] = (acc[o.status] ?? 0) + o.cents;
          return acc;
        }, {});
        console.log(totals);
      `,
      probes: { 7: ['o.cents', 'acc'] },
      end: ['totals'],
      ask: [{ line: 7, visit: 2, vars: ['o.cents', 'acc'] }, { line: 7, visit: 3, vars: ['acc'] }, { end: true, vars: ['totals'] }],
      explanation:
        'The seed `{}` is the first accumulator. The first call adds `paid: 1200` and returns the same object, so the second call sees `{ paid: 1200 }` and adds `open`. The third call finds `paid` already there and adds 800 to it. Returning `acc` from every call is what carries the object forward; forget it and the second call receives `undefined`.',
    }),
    codeEx({
      slug: 'sort-does-not-mutate-check',
      tier: 'core',
      skills: ['data-transformation', 'immutability'],
      reviewOf: 'arrays-objects/arrays/reduce-and-sort/leaderboard-challenge',
      title: 'Prove the copy',
      prompt:
        'Export `top3(scores)` returning a NEW array of the three highest numbers in descending order (fewer if the array is shorter). The input array must be completely unchanged afterward.',
      difficulty: 2,
      starter: 'export function top3(scores) {\n  // your code here\n}\n',
      solution: code`
        export function top3(scores) {
          return [...scores].sort((a, b) => b - a).slice(0, 3);
        }
      `,
      tests: [
        { name: 'top three of five', code: "assert.equal(typeof mod.top3, 'function', 'export top3'); assert.deepStrictEqual(mod.top3([10, 50, 20, 40, 30]), [50, 40, 30]);" },
        { name: 'input not mutated', code: 'const input = [3, 1, 2]; mod.top3(input); assert.deepStrictEqual(input, [3, 1, 2]);' },
        { name: 'works on a frozen input', code: 'assert.deepStrictEqual(mod.top3(Object.freeze([10, 50, 20])), [50, 20, 10]);' },
        { name: 'short array', code: 'assert.deepStrictEqual(mod.top3([7, 5]), [7, 5]);' },
        { name: 'empty', code: 'assert.deepStrictEqual(mod.top3([]), []);' },
      ],
      hints: [
        'Copy → sort descending → slice the first three.',
        'The not-mutated test will catch a missing spread.',
      ],
      explanation:
        'A three-step pipeline: spread-copy (protects the input), numeric descending sort, slice (forgiving of short arrays). The dedicated mutation test is how real test suites catch in-place sorts — if you dropped the `[...]`, only that test fails, pointing straight at the bug.',
    }),
    pureFnEx({
      slug: 'reduce-to-object',
      skills: ['data-transformation'],
      title: 'Reduce into an object',
      prompt:
        'Export `tallyVotes(votes)` where `votes` is an array of strings; return an object mapping each option to its count, e.g. `["a", "b", "a"]` → `{ a: 2, b: 1 }`. Use reduce with an object seed.',
      fn: 'tallyVotes',
      cases: [
        { args: [['a', 'b', 'a']], expect: { a: 2, b: 1 } },
        { args: [[]], expect: {} },
        { args: [['x']], expect: { x: 1 } },
      ],
      difficulty: 2,
      starter: 'export function tallyVotes(votes) {\n  // your code here\n}\n',
      solution: code`
        export function tallyVotes(votes) {
          return votes.reduce((acc, v) => {
            acc[v] = (acc[v] ?? 0) + 1;
            return acc;
          }, {});
        }
      `,
      hints: [
        'Seed with {}; each step increments acc[vote].',
        '(acc[v] ?? 0) + 1 handles the first occurrence.',
        'Remember to RETURN acc from the callback.',
      ],
      explanation:
        'The accumulator can be an object: the seed `{}` declares it, each step increments one key, and — the part everyone forgets once — the callback must RETURN the accumulator or the next step receives undefined. This reduce-to-object counting is the bridge to the grouping patterns in the data-shaping module.',
    }),
    codeEx({
      slug: 'leaderboard-challenge',
      skills: ['data-transformation', 'immutability'],
      title: 'Challenge: leaderboard',
      prompt: code`
        Export \`leaderboard(players)\` where each player is \`{ name, score }\`.
        Return an object:
        - \`ranked\`: NEW array of names ordered by score descending (ties: alphabetical by name)
        - \`total\`: sum of all scores (reduce)
        - \`best\`: the top player's name, or \`null\` for an empty array
        Do not mutate the input.
      `,
      difficulty: 3,
      starter: 'export function leaderboard(players) {\n  // your code here\n}\n',
      solution: code`
        export function leaderboard(players) {
          const sorted = [...players].sort(
            (a, b) => b.score - a.score || a.name.localeCompare(b.name)
          );
          return {
            ranked: sorted.map((p) => p.name),
            total: players.reduce((acc, p) => acc + p.score, 0),
            best: sorted.length > 0 ? sorted[0].name : null,
          };
        }
      `,
      tests: [
        { name: 'ranks by score desc', code: "assert.equal(typeof mod.leaderboard, 'function', 'export leaderboard'); assert.deepStrictEqual(mod.leaderboard([{ name: 'ada', score: 10 }, { name: 'bob', score: 30 }]), { ranked: ['bob', 'ada'], total: 40, best: 'bob' });" },
        { name: 'ties break alphabetically', code: "assert.deepStrictEqual(mod.leaderboard([{ name: 'zoe', score: 5 }, { name: 'amy', score: 5 }]).ranked, ['amy', 'zoe']);" },
        { name: 'empty input', code: 'assert.deepStrictEqual(mod.leaderboard([]), { ranked: [], total: 0, best: null });' },
        { name: 'a single player is the best', code: "assert.deepStrictEqual(mod.leaderboard([{ name: 'solo', score: 3 }]), { ranked: ['solo'], total: 3, best: 'solo' });" },
        { name: 'input not mutated', code: "const input = [{ name: 'b', score: 1 }, { name: 'a', score: 2 }]; mod.leaderboard(input); assert.equal(input[0].name, 'b');" },
        { name: 'works on a frozen input', code: "const input = Object.freeze([Object.freeze({ name: 'b', score: 1 }), Object.freeze({ name: 'a', score: 2 })]); assert.deepStrictEqual(mod.leaderboard(input).ranked, ['a', 'b']);" },
      ],
      hints: [
        'Tie-break trick: `b.score - a.score || a.name.localeCompare(b.name)` — the || falls through to the second comparison when the first is 0.',
        'best is just sorted[0], guarded for emptiness.',
        'Sort a spread copy.',
      ],
      explanation:
        'The comparator chain is the star: when scores tie, `b.score - a.score` is 0 (falsy), so `||` falls through to the alphabetical comparison — stacking sort keys with || is the standard multi-key sort idiom. Everything reuses earlier tools: spread-copy before sort, reduce for the total, and a guard for the empty-array best.',
    }),
    explainBack({
      slug: 'explain-sort-comparator',
      title: 'Explain it back: sorting safely',
      prompt: 'Explain why `[25, 100, 3].sort()` gives a surprising order, how a comparator fixes it, and why the course sorts a copy.',
      rubric: [
        ['string-order', 'Says the default sort compares items as strings, so `100` comes before `25`.'],
        ['comparator-sign', 'Says a comparator such as `(a, b) => a - b` returns a negative, zero or positive number to order two items.'],
        ['copy-first', 'Says `sort` mutates the array, so you copy first (`[...arr]` or `toSorted`).'],
      ],
      model: 'Without a comparator, sort turns items into strings and compares them, so 100 sorts before 25. A comparator like (a, b) => a - b returns a negative, zero or positive number and gives numeric order. sort also reorders the array in place, so I sort a copy, [...arr] or arr.toSorted().',
      explanation: 'Two separate facts make sort risky: the string default and the in-place mutation. A comparator fixes the first, and a copy (or ES2023 `toSorted`) fixes the second.',
    }),
  ]
);

// ---------- Lesson: array patterns ----------

const arrayPatternsLesson = lesson(
  'array-patterns',
  'flat, Chaining, unique, chunking',
  `
## Patterns built from the primitives

### Flattening

\`\`\`js
[[1, 2], [3], []].flat()        // [1, 2, 3]
[1, [2, [3, [4]]]].flat(Infinity)  // [1, 2, 3, 4] — any depth
nested.flatMap((x) => f(x))     // map then flat(1), in one pass
\`\`\`

\`flat()\` unwraps one level by default; pass a depth (or \`Infinity\`) for more. \`flatMap\` is map-then-flatten — ideal when each element expands to zero or more results.

### Unique values

\`\`\`js
const unique = [...new Set([1, 2, 2, 3, 1])];   // [1, 2, 3]
\`\`\`

A \`Set\` stores each value once (by \`===\`-like identity), keeps first-seen order, and spreads back into an array. The whole dedupe is one line.

### Chaining pipelines

\`\`\`js
const topNames = users
  .filter((u) => u.active)          // narrow the rows
  .map((u) => u.name)               // project the column
  .sort((a, b) => a.localeCompare(b)) // order (safe: sorts map's new array)
  .slice(0, 5);                     // take the first page
\`\`\`

Read it top to bottom like a recipe. Each step returns a new array feeding the next. Order matters for correctness AND cost: filtering before mapping does less work; sorting here is safe only because it mutates the fresh array map produced, never the source.

### Chunking

Splitting \`[1,2,3,4,5]\` into pairs \`[[1,2],[3,4],[5]]\` has no built-in — it's a loop stepping by the chunk size, slicing as it goes. You will write it below.

### Common mistakes

- flat() when you needed flat(Infinity) on deep nesting.
- Deduping objects with Set — Set compares identity, so two \`{a: 1}\` literals stay distinct.
- Sorting the source array mid-chain instead of a copy.
`,
  [
    quiz({
      slug: 'quiz-set-objects',
      prompt: 'What does `[...new Set([{ id: 1 }, { id: 1 }])].length` evaluate to?',
      options: ['`0`', '`1`, duplicates removed', '`2`', 'It throws'],
      answer: 2,
      explanation:
        'Set deduplicates by identity (like ===). The two object literals are different objects even with identical contents, so both survive. Set-dedupe works for primitives; deduping objects needs a key-based approach (coming in data-shaping).',
    }),
    outputEx({
      slug: 'output-flat',
      code: code`
        const nested = [[1, 2], [3], [4, 5]];
        console.log(nested.flat());
        const deep = [1, [2, [3]]];
        console.log(deep.flat());
        console.log(deep.flat(Infinity));
      `,
      difficulty: 2,
      hints: ['flat() is depth 1: inner arrays one level down get unwrapped, deeper ones survive.'],
      explanation:
        'flat() unwraps exactly one level: the first array fully flattens; `deep` still contains [3] inside, because [3] was two levels down. flat(Infinity) keeps going until nothing is nested.',
    }),
    ...variants(
      [
        { slug: 'flatten-one', skills: ['data-transformation'], reviewOf: 'arrays-objects/arrays/array-patterns/tag-cloud-challenge', fn: 'flattenOrders', desc: 'takes an array of orders, each `{ id, items }` where items is an array of strings, and returns ONE flat array of all item strings in order (use flatMap)', cases: [{ args: [[{ id: 1, items: ['a', 'b'] }, { id: 2, items: ['c'] }]], expect: ['a', 'b', 'c'] }, { args: [[]], expect: [] }, { args: [[{ id: 1, items: [] }]], expect: [] }], sol: 'export function flattenOrders(orders) {\n  return orders.flatMap((o) => o.items);\n}', hint: 'flatMap: map each order to its items array, flatten one level.', why: 'Each order maps to an ARRAY of items, so plain map would give an array of arrays; flatMap flattens that one level in the same pass. Orders with no items contribute nothing — flatMap naturally drops empties.' },
        { slug: 'unique-nums', skills: ['data-transformation'], fn: 'uniqueNumbers', desc: 'returns a NEW array of the distinct numbers in first-seen order (use a Set)', cases: [{ args: [[1, 2, 2, 3, 1]], expect: [1, 2, 3] }, { args: [[]], expect: [] }, { args: [[5, 5, 5]], expect: [5] }], sol: 'export function uniqueNumbers(nums) {\n  return [...new Set(nums)];\n}', hint: 'new Set(array), spread back out.', why: 'Set admits each value once and iterates in insertion order, so spreading it back preserves first appearances. This one-liner replaces a loop with an includes check — and runs faster on large inputs too.' },
        { slug: 'unique-words-ci', skills: ['data-transformation'], fn: 'uniqueWords', desc: 'returns the distinct words of a lower-cased sentence split on spaces, in first-seen order, e.g. `"the cat the hat"` → `["the", "cat", "hat"]`', cases: [{ args: ['the cat the hat'], expect: ['the', 'cat', 'hat'] }, { args: ['one'], expect: ['one'] }], sol: "export function uniqueWords(sentence) {\n  return [...new Set(sentence.split(' '))];\n}", hint: 'split, then Set-dedupe.', why: 'split produces the word array; the Set spread dedupes it. Composing a string method with the dedupe idiom shows how patterns snap together once each is one expression.' },
        { slug: 'double-evens-chain', skills: ['data-transformation'], fn: 'doubleEvens', desc: 'keeps only the even numbers, doubles each, returns them sorted ascending (chain filter → map → sort; do not mutate the input)', cases: [{ args: [[5, 4, 2, 7, 6]], expect: [4, 8, 12] }, { args: [[1, 3]], expect: [] }], sol: 'export function doubleEvens(nums) {\n  return nums.filter((n) => n % 2 === 0).map((n) => n * 2).sort((a, b) => a - b);\n}', hint: 'Three chained calls; sort is safe because map returned a fresh array.', why: 'Each link returns a new array feeding the next, so even the mutating sort is safe — it mutates map’s output, which nothing else references. Filtering first also means map and sort process fewer elements.' },
        { slug: 'word-lengths-chain', skills: ['data-transformation'], fn: 'longWordLengths', desc: 'from an array of words: keep words longer than 3 characters, map to their lengths, return unique lengths in first-seen order', cases: [{ args: [['hi', 'tree', 'bush', 'forest']], expect: [4, 6] }, { args: [['a']], expect: [] }, { args: [['cat', 'tree']], expect: [4] }], sol: 'export function longWordLengths(words) {\n  return [...new Set(words.filter((w) => w.length > 3).map((w) => w.length))];\n}', hint: 'filter → map → Set-dedupe.', why: 'The pipeline reads left to right: narrow, project, dedupe. Wrapping the chain in the Set spread shows the dedupe idiom composing with anything that yields an array.' },
        { slug: 'expand-pairs', fn: 'expandCounts', desc: 'takes an array of `[value, count]` pairs and returns the expanded flat array: `[["a",2],["b",1]]` → `["a","a","b"]` (flatMap + a filler)', cases: [{ args: [[['a', 2], ['b', 1]]], expect: ['a', 'a', 'b'] }, { args: [[['x', 0]]], expect: [] }, { args: [[]], expect: [] }], sol: 'export function expandCounts(pairs) {\n  return pairs.flatMap(([value, count]) => Array(count).fill(value));\n}', hint: 'Array(n).fill(v) builds n copies; flatMap splices each batch in.', why: 'flatMap shines when elements expand to VARIABLE numbers of outputs: each pair becomes count copies (possibly zero), and the per-pair arrays merge into one. `Array(n).fill(v)` is the standard n-copies constructor.' },
        { slug: 'dedupe-keep-last', skills: ['data-transformation'], fn: 'latestValues', desc: 'given an array of values where later duplicates supersede earlier ones, return the distinct values keeping each one at the position of its LAST occurrence: `[1,2,1,3]` → `[2,1,3]`', cases: [{ args: [[1, 2, 1, 3]], expect: [2, 1, 3] }, { args: [['a', 'a']], expect: ['a'] }, { args: [[]], expect: [] }], sol: 'export function latestValues(values) {\n  return values.filter((v, i) => values.lastIndexOf(v) === i);\n}', hint: 'Keep an element only when its index equals its lastIndexOf.', why: 'An element survives the filter only at the position where it last appears (`lastIndexOf(v) === i`), which both dedupes and keeps last-occurrence order. The mirror idiom with indexOf keeps FIRST occurrences — both belong in your toolbox.' },
        { slug: 'flat-sum', fn: 'gridSum', desc: 'sums every number in a 2D array (array of arrays of numbers): `[[1,2],[3]]` → 6', cases: [{ args: [[[1, 2], [3]]], expect: 6 }, { args: [[[]]], expect: 0 }, { args: [[]], expect: 0 }], sol: 'export function gridSum(grid) {\n  return grid.flat().reduce((acc, n) => acc + n, 0);\n}', hint: 'flat() first, then the familiar sum reduce.', why: 'Flattening first turns a 2D problem into the 1D sum you already own. Pattern composition — flatten then fold — beats writing a nested double loop, and generalizes (flat(Infinity) for deeper grids).' },
      ],
      (p) =>
        pureFnEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.hint],
          explanation: p.why,
        })
    ),
    pureFnEx({
      slug: 'chunk-array',
      skills: ['data-transformation'],
      title: 'Chunk an array',
      prompt:
        'Export `chunk(arr, size)` splitting the array into consecutive subarrays of `size` (the last may be shorter): `chunk([1,2,3,4,5], 2)` → `[[1,2],[3,4],[5]]`. For size < 1 return `[]`. Do not mutate.',
      fn: 'chunk',
      cases: [
        { args: [[1, 2, 3, 4, 5], 2], expect: [[1, 2], [3, 4], [5]] },
        { args: [[1, 2], 5], expect: [[1, 2]] },
        { args: [[], 3], expect: [] },
        { args: [[1, 2], 0], expect: [] },
        { args: [[1, 2], 1], expect: [[1], [2]] },
      ],
      difficulty: 2,
      starter: 'export function chunk(arr, size) {\n  // your code here\n}\n',
      solution: code`
        export function chunk(arr, size) {
          if (size < 1) return [];
          const out = [];
          for (let i = 0; i < arr.length; i += size) {
            out.push(arr.slice(i, i + size));
          }
          return out;
        }
      `,
      hints: [
        'Loop i by steps of size; each chunk is arr.slice(i, i + size).',
        'slice clamps past the end — the short last chunk is automatic.',
        'Guard size < 1 first or the loop never advances.',
      ],
      explanation:
        'The loop strides by `size` and slice copies each window; slice’s end-clamping makes the final short chunk work with zero extra code. The size guard prevents the subtle disaster of `i += 0` — an infinite loop. Chunking is how pagination, batch API calls and grid layouts are fed.',
    }),
    pureFnEx({
      slug: 'range-fn',
      title: 'Generate a range',
      prompt:
        'Export `range(start, end)` returning the array of integers from `start` up to but NOT including `end`; empty when start >= end.',
      fn: 'range',
      cases: [
        { args: [2, 6], expect: [2, 3, 4, 5] },
        { args: [0, 3], expect: [0, 1, 2] },
        { args: [5, 5], expect: [] },
        { args: [9, 3], expect: [] },
      ],
      difficulty: 2,
      starter: 'export function range(start, end) {\n  // your code here\n}\n',
      solution: code`
        export function range(start, end) {
          const out = [];
          for (let i = start; i < end; i++) {
            out.push(i);
          }
          return out;
        }
      `,
      hints: ['A counted loop pushing each i; strict < gives the exclusive end.'],
      explanation:
        'Half-open ranges [start, end) are the convention everywhere (slice, substring, Python) because `end - start` is the length and adjacent ranges tile without overlap. The degenerate cases need no code: the loop condition is false immediately.',
    }),
    pureFnEx({
      slug: 'zip-pairs',
      skills: ['data-transformation'],
      title: 'Zip two arrays',
      prompt:
        'Export `zip(a, b)` returning an array of `[a[i], b[i]]` pairs, as long as the SHORTER input: `zip([1,2,3], ["x","y"])` → `[[1,"x"],[2,"y"]]`.',
      fn: 'zip',
      cases: [
        { args: [[1, 2, 3], ['x', 'y']], expect: [[1, 'x'], [2, 'y']] },
        { args: [[], [1]], expect: [] },
        { args: [[1, 2], [3, 4]], expect: [[1, 3], [2, 4]] },
      ],
      difficulty: 2,
      starter: 'export function zip(a, b) {\n  // your code here\n}\n',
      solution: code`
        export function zip(a, b) {
          const len = Math.min(a.length, b.length);
          const out = [];
          for (let i = 0; i < len; i++) {
            out.push([a[i], b[i]]);
          }
          return out;
        }
      `,
      hints: ['Loop to the MIN of the two lengths; push two-element arrays.'],
      explanation:
        'Computing the bound once with Math.min handles mismatched lengths cleanly — iterating to the longer length would mix undefined into the pairs. Zipping parallel arrays into pairs is the first step in building lookup tables from separate column data.',
    }),
    codeEx({
      slug: 'tag-cloud-challenge',
      skills: ['data-transformation'],
      title: 'Challenge: tag pipeline',
      prompt: code`
        Export \`popularTags(posts, minCount)\` where each post is \`{ title, tags }\` (tags: array of strings).
        Return the tags that appear on at least \`minCount\` posts, sorted alphabetically.
        Steps to compose: flatten all tags (flatMap) → count occurrences (reduce or loop) → keep those >= minCount → sort.
        \`popularTags([{tags:['js','web']},{tags:['js']}], 2)\` → \`['js']\`
      `,
      difficulty: 3,
      starter: 'export function popularTags(posts, minCount) {\n  // your code here\n}\n',
      solution: code`
        export function popularTags(posts, minCount) {
          const counts = posts
            .flatMap((p) => p.tags)
            .reduce((acc, tag) => {
              acc[tag] = (acc[tag] ?? 0) + 1;
              return acc;
            }, {});
          return Object.keys(counts)
            .filter((tag) => counts[tag] >= minCount)
            .sort((a, b) => a.localeCompare(b));
        }
      `,
      tests: [
        { name: 'keeps tags meeting minCount', code: "assert.equal(typeof mod.popularTags, 'function', 'export popularTags'); assert.deepStrictEqual(mod.popularTags([{ title: 'a', tags: ['js', 'web'] }, { title: 'b', tags: ['js'] }], 2), ['js']);" },
        { name: 'sorted alphabetically', code: "assert.deepStrictEqual(mod.popularTags([{ title: 'a', tags: ['zeta', 'alpha'] }, { title: 'b', tags: ['zeta', 'alpha'] }], 2), ['alpha', 'zeta']);" },
        { name: 'minCount 1 keeps all unique tags', code: "assert.deepStrictEqual(mod.popularTags([{ title: 'a', tags: ['x', 'x', 'y'] }], 1), ['x', 'y']);" },
        { name: 'no posts', code: 'assert.deepStrictEqual(mod.popularTags([], 1), []);' },
      ],
      hints: [
        'flatMap collapses all tag arrays into one list.',
        'Count into an object: acc[tag] = (acc[tag] ?? 0) + 1.',
        'Object.keys gives you the distinct tags to filter and sort.',
      ],
      explanation:
        'A real aggregation pipeline: flatMap merges the per-post tag lists, the reduce builds a tag→count object (dedupe and counting in one pass), and Object.keys turns the counts back into an array for filtering and sorting. Array→object→array round-trips like this are the bread and butter of the data-shaping module ahead.',
    }),
    explainBack({
      slug: 'explain-chain-order',
      title: 'Explain it back: ordering a chain',
      prompt: 'You need the names of in-stock products, cheapest first. Explain the order you would chain `filter`, `sort` and `map` in, and why.',
      rubric: [
        ['keep-data', 'Says `map` to names comes last because the earlier steps still need the price and stock fields.'],
        ['filter-first', 'Says filtering first means less to sort, and that `sort` on the filtered array does not touch the caller\'s list.'],
      ],
      model: 'filter first, then sort, then map. Filtering first drops the out-of-stock products so there is less to sort, and filter returns a new array, so sorting it is safe. map to names goes last, because once each product is just a name the price is gone and nothing can sort by it.',
      explanation: 'Each step should still have the data it needs. Projecting early (mapping to names or ids) is the most common reason a chain cannot be finished.',
    }),
  ]
);

export default module_('arrays', 'Arrays', [
  warmupBridge,
  arrayBasicsLesson,
  iterationLesson,
  reduceSortLesson,
  arrayPatternsLesson,
]);
