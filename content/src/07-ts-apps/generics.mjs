import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// ---------- Lesson: generic-functions ----------

const genericFunctionsLesson = lesson(
  'generic-functions',
  'Generic Functions',
  `
## Why generics exist

Without generics you have two bad options for a reusable function: write it once per type, or use \`any\` and throw away checking. A **type parameter** lets one function stay type-safe for every type:

\`\`\`ts
function identity<T>(value: T): T {
  return value;
}
const n = identity(42);       // T inferred as number → n: number
const s = identity('hi');     // T inferred as string → s: string
\`\`\`

Line by line: \`<T>\` *declares* a type variable — a placeholder filled in at each call site. \`value: T\` says the parameter has that type, and \`: T\` says the return has the *same* one. At \`identity(42)\` the compiler infers \`T = number\`, so \`n\` is a \`number\` — no cast, no \`any\`.

### The progression you will build

\`\`\`ts
function first<T>(arr: T[]): T | null {
  return arr.length ? arr[0] : null;
}
function pluck<T, K extends keyof T>(items: T[], key: K): T[K][] {
  return items.map((item) => item[key]);
}
\`\`\`

\`first\` relates an *array of T* to a *single T*. \`pluck\` (the end of this lesson's arc) relates two type parameters to each other — the key must belong to the item type.

### Common mistakes

- Reaching for \`any\` — it compiles, but the relationship between input and output is lost.
- Writing \`<T>\` and never using it twice. A type parameter earns its place by appearing in **two** positions (arg ↔ return, or two args).
`,
  [
    quiz({
      slug: 'quiz-type-param',
      prompt: 'In `function identity<T>(value: T): T`, what is `T`?',
      options: [
        'A runtime variable holding the value',
        'A type placeholder filled in (usually by inference) at each call site',
        'A special TypeScript class that wraps whatever value is passed in to it',
        'An alias for `any`',
      ],
      answer: 1,
      explanation:
        '`T` is a type-level variable: each call picks a concrete type for it, usually inferred from the argument. Unlike `any`, it preserves the relationship between parameter and return — `identity(42)` is known to return a `number`.',
    }),
    quiz({
      slug: 'quiz-inference',
      prompt: "Given `function first<T>(arr: T[]): T | null`, what is `T` for the call `first(['a', 'b'])`?",
      options: ['`unknown`', '`string`', '`string[]`', 'You must write `first<string>([...])` or it is an error'],
      answer: 1,
      explanation:
        "The argument is a `string[]`, and the parameter is declared `T[]`, so the compiler unifies them: `T = string`. Explicit type arguments like `first<string>(...)` are legal but almost never needed — inference does it.",
    }),
    quiz({
      slug: 'quiz-vs-any',
      prompt: 'What does `function first(arr: any[]): any` lose compared to `function first<T>(arr: T[]): T | null`?',
      options: [
        'It runs slower at runtime',
        'The link between input element type and return type; callers get back an unchecked `any`',
        'It cannot accept arrays of objects, only arrays of primitives such as numbers or strings',
        'Nothing; they are equivalent',
      ],
      answer: 1,
      explanation:
        'Generics are erased at runtime, so performance is identical. The difference is compile-time safety: with `any`, `first([1,2]).toUpperCase()` compiles and crashes at runtime; with `T`, the result is known to be `number | null` and the mistake is caught while typing.',
    }),
    outputEx({
      slug: 'output-identity',
      language: 'ts',
      code: code`
        function identity<T>(value: T): T {
          return value;
        }
        const n = identity(42);
        const s = identity('forge');
        console.log(n + 1);
        console.log(s.toUpperCase());
        console.log(identity([1, 2, 3]).length);
      `,
      explanation:
        'Generics change nothing at runtime — `identity` just returns its argument. The point is that each call keeps its type: `n + 1` is number math (43), `s.toUpperCase()` is a string method (FORGE), and the array keeps `.length` (3).',
    }),
    ...variants(
      [
        {
          slug: 'identity',
          title: 'identity',
          fn: 'identity',
          desc: 'returns its argument unchanged. Give it a type parameter so the return type matches the argument type: `identity<T>(value: T): T`',
          cases: [{ args: [42], expect: 42 }, { args: ['hi'], expect: 'hi' }, { args: [[1, 2]], expect: [1, 2] }],
          starter: 'export function identity<T>(value: T): T {\n  // your code here\n}\n',
          sol: 'export function identity<T>(value: T): T {\n  return value;\n}',
          hint: 'One line: return the parameter.',
          why: 'The body is trivial — the exercise is the signature. `<T>` declares the placeholder, and using it for both the parameter and the return is what tells the compiler "whatever goes in comes out".',
        },
        {
          slug: 'wrap-value',
          title: 'wrapValue',
          fn: 'wrapValue',
          desc: 'wraps its argument in an object: `wrapValue(5)` → `{ value: 5 }`. Type it `wrapValue<T>(value: T): { value: T }`',
          cases: [{ args: [5], expect: { value: 5 } }, { args: ['x'], expect: { value: 'x' } }, { args: [null], expect: { value: null } }],
          starter: 'export function wrapValue<T>(value: T): { value: T } {\n  // your code here\n}\n',
          sol: 'export function wrapValue<T>(value: T): { value: T } {\n  return { value };\n}',
          hint: 'Return an object literal with one property named value.',
          why: 'The return type `{ value: T }` carries the type parameter *inside* a structure — the standard "box" pattern. `{ value }` is shorthand for `{ value: value }`.',
        },
        {
          slug: 'unwrap-value',
          title: 'unwrapValue',
          fn: 'unwrapValue',
          desc: 'does the opposite of wrapValue: `unwrapValue({ value: 5 })` → `5`. Type it `unwrapValue<T>(box: { value: T }): T`',
          cases: [{ args: [{ value: 5 }], expect: 5 }, { args: [{ value: 'ok' }], expect: 'ok' }, { args: [{ value: [1] }], expect: [1] }],
          starter: 'export function unwrapValue<T>(box: { value: T }): T {\n  // your code here\n}\n',
          sol: 'export function unwrapValue<T>(box: { value: T }): T {\n  return box.value;\n}',
          hint: 'Access the .value property.',
          why: 'Here the type parameter is inferred from *inside* the argument: passing `{ value: 5 }` makes `T = number`, so the return is a number. Inference digs into structure, not just top-level types.',
        },
        {
          slug: 'make-pair',
          title: 'makePair',
          fn: 'makePair',
          desc: 'takes two arguments of possibly different types and returns them as a two-element tuple: `makePair(1, "a")` → `[1, "a"]`. Use two type parameters: `makePair<A, B>(a: A, b: B): [A, B]`',
          cases: [{ args: [1, 'a'], expect: [1, 'a'] }, { args: [true, 0], expect: [true, 0] }, { args: ['k', 'v'], expect: ['k', 'v'] }],
          starter: 'export function makePair<A, B>(a: A, b: B): [A, B] {\n  // your code here\n}\n',
          sol: 'export function makePair<A, B>(a: A, b: B): [A, B] {\n  return [a, b];\n}',
          hint: 'Return an array literal of the two arguments.',
          why: 'Two independent type parameters let the arguments differ: `makePair(1, "a")` infers `A = number, B = string` and the tuple type `[number, string]` remembers which slot is which.',
        },
        {
          slug: 'first-or-null',
          title: 'firstOrNull',
          fn: 'firstOrNull',
          desc: 'returns the first element of an array, or `null` for an empty array: `firstOrNull<T>(arr: T[]): T | null`',
          cases: [{ args: [[7, 8]], expect: 7 }, { args: [[]], expect: null }, { args: [[0]], expect: 0 }, { args: [['only']], expect: 'only' }],
          starter: 'export function firstOrNull<T>(arr: T[]): T | null {\n  // your code here\n}\n',
          sol: 'export function firstOrNull<T>(arr: T[]): T | null {\n  return arr.length ? arr[0] : null;\n}',
          hint: 'Check arr.length before indexing. Why is checking the length safer than checking arr[0] for truthiness?',
          why: 'The length check matters: testing `arr[0]` for truthiness would wrongly return null for `[0]` or `[""]`. The return type `T | null` forces callers to handle the empty case — honest typing.',
        },
        {
          slug: 'last-or-null',
          title: 'lastOrNull',
          fn: 'lastOrNull',
          desc: 'returns the last element of an array, or `null` for an empty array: `lastOrNull<T>(arr: T[]): T | null`',
          cases: [{ args: [[7, 8]], expect: 8 }, { args: [[]], expect: null }, { args: [[false]], expect: false }],
          starter: 'export function lastOrNull<T>(arr: T[]): T | null {\n  // your code here\n}\n',
          sol: 'export function lastOrNull<T>(arr: T[]): T | null {\n  return arr.length ? arr[arr.length - 1] : null;\n}',
          hint: 'The last index is arr.length - 1. Guard the empty case first.',
          why: 'Same shape as firstOrNull with the index flipped. On an empty array `arr[-1]` would be `undefined`, not an error — the explicit guard turns that silent hole into a typed, intentional `null`.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.title,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 1,
          language: 'ts',
          starter: p.starter,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    ...variants(
      [
        {
          slug: 'first-n',
          fn: 'firstN',
          desc: 'returns a new array with the first `n` elements: `firstN<T>(arr: T[], n: number): T[]`. If `n` exceeds the length, return a copy of the whole array',
          cases: [{ args: [[1, 2, 3, 4], 2], expect: [1, 2] }, { args: [['a'], 5], expect: ['a'] }, { args: [[1, 2], 0], expect: [] }],
          starter: 'export function firstN<T>(arr: T[], n: number): T[] {\n  // your code here\n}\n',
          sol: 'export function firstN<T>(arr: T[], n: number): T[] {\n  return arr.slice(0, n);\n}',
          nudge: "The generic T only says the output holds the same kind of element as the input.",
          hint: 'slice already clamps out-of-range indexes for you.',
          why: '`slice(0, n)` returns a new array and clamps `n` to the length, so the overflow case needs no special code. The element type flows through: `T[]` in, `T[]` out.',
        },
        {
          slug: 'repeat-value',
          fn: 'repeatValue',
          desc: 'builds an array containing `value` repeated `n` times: `repeatValue("x", 3)` → `["x", "x", "x"]`. Signature: `repeatValue<T>(value: T, n: number): T[]`',
          cases: [{ args: ['x', 3], expect: ['x', 'x', 'x'] }, { args: [7, 1], expect: [7] }, { args: [true, 0], expect: [] }],
          starter: 'export function repeatValue<T>(value: T, n: number): T[] {\n  // your code here\n}\n',
          sol: 'export function repeatValue<T>(value: T, n: number): T[] {\n  return new Array(n).fill(value);\n}',
          nudge: "The result is an array of length n where every slot holds value.",
          hint: 'new Array(n).fill(value), or a loop that pushes n times.',
          why: '`new Array(n)` makes n empty slots and `fill` writes the value into each. Note this is the *same reference* n times — fine for primitives; for objects you would use `Array.from({ length: n }, () => ({ ...value }))` to clone.',
        },
        {
          slug: 'reverse-copy',
          fn: 'reverseCopy',
          desc: 'returns a reversed **copy** of the array without mutating the original: `reverseCopy<T>(arr: T[]): T[]`',
          cases: [{ args: [[1, 2, 3]], expect: [3, 2, 1] }, { args: [[]], expect: [] }, { args: [['a', 'b']], expect: ['b', 'a'] }],
          starter: 'export function reverseCopy<T>(arr: T[]): T[] {\n  // your code here\n}\n',
          sol: 'export function reverseCopy<T>(arr: T[]): T[] {\n  return [...arr].reverse();\n}',
          hint: 'Array.prototype.reverse mutates — copy first with spread or slice().',
          why: '`reverse()` mutates in place, which would surprise the caller. Spreading into a fresh array first (`[...arr]`) confines the mutation to the copy. `arr.slice().reverse()` and `arr.toReversed()` are equivalent.',
        },
        {
          slug: 'zip',
          fn: 'zip',
          desc: 'pairs up two arrays element-by-element, stopping at the shorter one: `zip([1, 2, 3], ["a", "b"])` → `[[1, "a"], [2, "b"]]`. Signature: `zip<A, B>(a: A[], b: B[]): [A, B][]`',
          cases: [
            { args: [[1, 2, 3], ['a', 'b']], expect: [[1, 'a'], [2, 'b']] },
            { args: [[], [1, 2]], expect: [] },
            { args: [['x'], ['y']], expect: [['x', 'y']] },
          ],
          starter: 'export function zip<A, B>(a: A[], b: B[]): [A, B][] {\n  // your code here\n}\n',
          sol: code`
            export function zip<A, B>(a: A[], b: B[]): [A, B][] {
              const len = Math.min(a.length, b.length);
              const out: [A, B][] = [];
              for (let i = 0; i < len; i++) {
                out.push([a[i], b[i]]);
              }
              return out;
            }
          `,
          nudge: "Pair element i of a with element i of b, and stop when either array runs out.",
          hint: 'Loop up to Math.min of the two lengths, pushing [a[i], b[i]].',
          why: 'Computing the stop index with `Math.min` once, up front, is cleaner than checking bounds inside the loop. Two type parameters keep each tuple slot typed: slot 0 is always an A, slot 1 always a B.',
        },
        {
          slug: 'interleave',
          fn: 'interleave',
          desc: 'alternates elements from two same-type arrays, appending whatever is left of the longer one: `interleave([1, 3], [2, 4, 6, 8])` → `[1, 2, 3, 4, 6, 8]`. Signature: `interleave<T>(a: T[], b: T[]): T[]`',
          cases: [
            { args: [[1, 3], [2, 4, 6, 8]], expect: [1, 2, 3, 4, 6, 8] },
            { args: [['a', 'b'], ['x']], expect: ['a', 'x', 'b'] },
            { args: [[], [1]], expect: [1] },
          ],
          starter: 'export function interleave<T>(a: T[], b: T[]): T[] {\n  // your code here\n}\n',
          sol: code`
            export function interleave<T>(a: T[], b: T[]): T[] {
              const out: T[] = [];
              const len = Math.max(a.length, b.length);
              for (let i = 0; i < len; i++) {
                if (i < a.length) out.push(a[i]);
                if (i < b.length) out.push(b[i]);
              }
              return out;
            }
          `,
          nudge: "Take one from a, then one from b, and keep going until both are used up.",
          hint: 'Loop to the LONGER length and guard each push with a bounds check.',
          why: 'Looping to `Math.max` with per-array bounds checks handles unequal lengths in one pass — once one array runs dry its `if` simply stops firing and the other keeps appending. One type parameter suffices because both arrays share an element type.',
        },
        {
          slug: 'compact',
          fn: 'compact',
          desc: 'removes every `null` from an array: `compact([1, null, 2, null])` → `[1, 2]`. Signature: `compact<T>(arr: (T | null)[]): T[]`',
          cases: [{ args: [[1, null, 2, null]], expect: [1, 2] }, { args: [[null, null]], expect: [] }, { args: [[0, null, '']], expect: [0, ''] }],
          starter: 'export function compact<T>(arr: (T | null)[]): T[] {\n  // your code here\n}\n',
          sol: 'export function compact<T>(arr: (T | null)[]): T[] {\n  return arr.filter((v): v is T => v !== null);\n}',
          nudge: "Only null is removed; every other value, including 0 and empty strings, stays.",
          hint: 'filter with v !== null — NOT truthiness, which would also drop 0 and "".',
          why: 'The strict `!== null` check keeps falsy-but-real values like `0` and `""` — a truthiness filter would silently eat them. The `v is T` type-guard annotation tells the compiler the output array no longer contains null.',
        },
        {
          slug: 'pluck',
          fn: 'pluck',
          desc: 'extracts one property from every object in an array: `pluck([{ id: 1, name: "a" }, { id: 2, name: "b" }], "id")` → `[1, 2]`. Signature: `pluck<T, K extends keyof T>(items: T[], key: K): T[K][]`',
          cases: [
            { args: [[{ id: 1, name: 'a' }, { id: 2, name: 'b' }], 'id'], expect: [1, 2] },
            { args: [[{ id: 1, name: 'a' }, { id: 2, name: 'b' }], 'name'], expect: ['a', 'b'] },
            { args: [[], 'id'], expect: [] },
          ],
          starter: 'export function pluck<T, K extends keyof T>(items: T[], key: K): T[K][] {\n  // your code here\n}\n',
          sol: 'export function pluck<T, K extends keyof T>(items: T[], key: K): T[K][] {\n  return items.map((item) => item[key]);\n}',
          nudge: "The key parameter is typed as keyof T, so item[key] is always allowed.",
          hint: 'map each item to item[key].',
          why: 'This is the destination of the lesson arc: `K extends keyof T` restricts the key to real properties of the item type, and the indexed-access type `T[K]` makes the return element type *the type of that property* — pluck by "id" returns numbers, by "name" returns strings, checked at compile time.',
        },
        {
          slug: 'tail',
          fn: 'tail',
          desc: 'returns a new array with everything EXCEPT the first element (empty in, empty out): `tail([1, 2, 3])` → `[2, 3]`. Signature: `tail<T>(arr: T[]): T[]`',
          cases: [{ args: [[1, 2, 3]], expect: [2, 3] }, { args: [[]], expect: [] }, { args: [['only']], expect: [] }],
          starter: 'export function tail<T>(arr: T[]): T[] {\n  // your code here\n}\n',
          sol: 'export function tail<T>(arr: T[]): T[] {\n  return arr.slice(1);\n}',
          nudge: "Everything except the first element, as a new array.",
          hint: 'slice(1) copies from index 1 to the end.',
          why: '`slice(1)` on an empty array just returns another empty array — no guard needed, because slice clamps. head/tail decomposition (firstOrNull + tail) is the functional way to peel a list apart without mutation.',
        },
        {
          slug: 'chunk',
          fn: 'chunk',
          desc: 'splits an array into consecutive subarrays of length `size` (last chunk may be shorter): `chunk([1, 2, 3, 4, 5], 2)` → `[[1, 2], [3, 4], [5]]`. Signature: `chunk<T>(arr: T[], size: number): T[][]`',
          cases: [
            { args: [[1, 2, 3, 4, 5], 2], expect: [[1, 2], [3, 4], [5]] },
            { args: [[1, 2, 3, 4], 2], expect: [[1, 2], [3, 4]] },
            { args: [[], 3], expect: [] },
            { args: [['a', 'b'], 5], expect: [['a', 'b']] },
          ],
          starter: 'export function chunk<T>(arr: T[], size: number): T[][] {\n  // your code here\n}\n',
          sol: code`
            export function chunk<T>(arr: T[], size: number): T[][] {
              const out: T[][] = [];
              for (let i = 0; i < arr.length; i += size) {
                out.push(arr.slice(i, i + size));
              }
              return out;
            }
          `,
          nudge: "Walk the array in steps of size, taking one slice per step.",
          hint: 'Step the loop index by size, slicing [i, i + size) each time.',
          why: 'Stepping the index by `size` makes each iteration produce exactly one chunk, and slice’s end-clamping handles the short final chunk for free. The nested array type `T[][]` falls straight out of pushing `T[]` slices. You will use chunk for pagination, batch API calls, and grid layouts.',
        },
        {
          slug: 'count-occurrences',
          fn: 'countOccurrences',
          desc: 'counts how many elements strictly equal `target`: `countOccurrences([1, 2, 1, 1], 1)` → `3`. Signature: `countOccurrences<T>(arr: T[], target: T): number`',
          cases: [
            { args: [[1, 2, 1, 1], 1], expect: 3 },
            { args: [['a', 'b'], 'z'], expect: 0 },
            { args: [[], 5], expect: 0 },
          ],
          starter: 'export function countOccurrences<T>(arr: T[], target: T): number {\n  // your code here\n}\n',
          sol: code`
            export function countOccurrences<T>(arr: T[], target: T): number {
              let count = 0;
              for (const item of arr) {
                if (item === target) count++;
              }
              return count;
            }
          `,
          nudge: "Count the elements that are strictly equal to target.",
          hint: 'A counter, a loop, a strict comparison.',
          why: 'Sharing `T` between the array and the target means you cannot count numbers in a string array — the typo is caught before it runs. `arr.filter(x => x === target).length` is the one-liner version at the cost of building a throwaway array.',
        },
        {
          slug: 'flatten-once',
          fn: 'flattenOnce',
          desc: 'flattens an array of arrays by ONE level: `flattenOnce([[1, 2], [3], []])` → `[1, 2, 3]`. Signature: `flattenOnce<T>(arr: T[][]): T[]`',
          cases: [
            { args: [[[1, 2], [3], []]], expect: [1, 2, 3] },
            { args: [[]], expect: [] },
            { args: [[['a'], ['b', 'c']]], expect: ['a', 'b', 'c'] },
          ],
          starter: 'export function flattenOnce<T>(arr: T[][]): T[] {\n  // your code here\n}\n',
          sol: code`
            export function flattenOnce<T>(arr: T[][]): T[] {
              const out: T[] = [];
              for (const inner of arr) {
                for (const item of inner) {
                  out.push(item);
                }
              }
              return out;
            }
          `,
          nudge: "Each element is an array; put all of their elements into one result, one level deep.",
          hint: 'Two nested loops — or arr.flat() if you know it.',
          why: 'The signature tells the story: `T[][]` in, `T[]` out — exactly one level removed, which is why the parameter type is nested arrays rather than a vague any[]. The built-in `arr.flat()` does the same; writing it once by hand makes the depth parameter of flat make sense.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          language: 'ts',
          starter: p.starter,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'map-array',
      title: 'mapArray',
      language: 'ts',
      prompt:
        'Export `mapArray<T, U>(arr: T[], fn: (item: T, index: number) => U): U[]` — your own version of `Array.prototype.map`, built with a plain loop (do not call `.map`). It passes each element and its index to `fn` and collects the results.',
      difficulty: 2,
      starter: 'export function mapArray<T, U>(arr: T[], fn: (item: T, index: number) => U): U[] {\n  // your code here (no .map)\n}\n',
      solution: code`
        export function mapArray<T, U>(arr: T[], fn: (item: T, index: number) => U): U[] {
          const out: U[] = [];
          for (let i = 0; i < arr.length; i++) {
            out.push(fn(arr[i], i));
          }
          return out;
        }
      `,
      tests: [
        { name: 'doubles numbers', code: "assert.equal(typeof mod.mapArray, 'function', 'export mapArray'); assert.deepStrictEqual(mod.mapArray([1, 2, 3], (n) => n * 2), [2, 4, 6]);" },
        { name: 'changes element type', code: "assert.deepStrictEqual(mod.mapArray([1, 2], (n) => 'v' + n), ['v1', 'v2']);" },
        { name: 'receives the index', code: 'assert.deepStrictEqual(mod.mapArray([10, 20], (n, i) => n + i), [10, 21]);' },
        { name: 'empty array', code: 'assert.deepStrictEqual(mod.mapArray([], () => 0), []);' },
      ],
      hints: [
        'Accumulate into a fresh U[] with an index loop.',
        'Call fn with TWO arguments: the element and the loop index.',
      ],
      explanation:
        'Two type parameters express the transformation: `T` is what goes in, `U` is what `fn` produces, and the function returns `U[]` — the compiler infers `U` from the callback you pass. Writing map by hand demystifies it: it is just a loop, a call, and a push.',
    }),
    codeEx({
      slug: 'filter-array',
      title: 'filterArray',
      language: 'ts',
      prompt:
        'Export `filterArray<T>(arr: T[], pred: (item: T) => boolean): T[]` — your own `filter` built with a plain loop (do not call `.filter`). Keep the elements for which `pred` returns `true`, in order.',
      difficulty: 2,
      starter: 'export function filterArray<T>(arr: T[], pred: (item: T) => boolean): T[] {\n  // your code here (no .filter)\n}\n',
      solution: code`
        export function filterArray<T>(arr: T[], pred: (item: T) => boolean): T[] {
          const out: T[] = [];
          for (const item of arr) {
            if (pred(item)) out.push(item);
          }
          return out;
        }
      `,
      tests: [
        { name: 'keeps evens', code: "assert.equal(typeof mod.filterArray, 'function', 'export filterArray'); assert.deepStrictEqual(mod.filterArray([1, 2, 3, 4], (n) => n % 2 === 0), [2, 4]);" },
        { name: 'keeps long strings', code: "assert.deepStrictEqual(mod.filterArray(['a', 'abc', 'ab'], (s) => s.length > 1), ['abc', 'ab']);" },
        { name: 'none match', code: 'assert.deepStrictEqual(mod.filterArray([1, 2], () => false), []);' },
      ],
      hints: ["Build a new array and add the items for which pred returns true.", 'Loop, test, push only when the predicate says true.'],
      explanation:
        'Unlike map, filter never changes the element type — one `T` covers input and output. The predicate type `(item: T) => boolean` is a first-class description of "a yes/no question about a T", which is why the compiler can check the callback you pass against the array you pass.',
    }),
    codeEx({
      slug: 'partition-challenge',
      title: 'Challenge: partition',
      language: 'ts',
      prompt:
        'Export `partition<T>(arr: T[], pred: (item: T) => boolean): [T[], T[]]` that splits an array into `[matching, rest]` in a **single pass** — element order preserved in both halves. Example: `partition([1, 2, 3, 4], n => n % 2 === 0)` → `[[2, 4], [1, 3]]`.',
      difficulty: 3,
      starter: 'export function partition<T>(arr: T[], pred: (item: T) => boolean): [T[], T[]] {\n  // your code here\n}\n',
      solution: code`
        export function partition<T>(arr: T[], pred: (item: T) => boolean): [T[], T[]] {
          const pass: T[] = [];
          const fail: T[] = [];
          for (const item of arr) {
            (pred(item) ? pass : fail).push(item);
          }
          return [pass, fail];
        }
      `,
      tests: [
        { name: 'evens and odds', code: "assert.equal(typeof mod.partition, 'function', 'export partition'); assert.deepStrictEqual(mod.partition([1, 2, 3, 4], (n) => n % 2 === 0), [[2, 4], [1, 3]]);" },
        { name: 'all match', code: 'assert.deepStrictEqual(mod.partition([1, 2], () => true), [[1, 2], []]);' },
        { name: 'none match', code: 'assert.deepStrictEqual(mod.partition([1, 2], () => false), [[], [1, 2]]);' },
        { name: 'objects partitioned by field', code: "assert.deepStrictEqual(mod.partition([{ done: true, id: 1 }, { done: false, id: 2 }], (t) => t.done), [[{ done: true, id: 1 }], [{ done: false, id: 2 }]]);" },
      ],
      hints: [
        'Two accumulator arrays, one loop.',
        'Calling filter twice works but runs the predicate twice per element — the single-pass version chooses which array to push into.',
      ],
      explanation:
        'The tuple return type `[T[], T[]]` promises exactly two arrays in a fixed order — more precise than `T[][]`. The conditional-expression trick `(pred(item) ? pass : fail).push(item)` selects the destination array and pushes once, giving a true single pass; two `.filter` calls would be O(2n) predicate invocations and, worse, wrong for impure predicates.',
    }),
  ]
);

// ---------- Lesson: generic-constraints ----------

const genericConstraintsLesson = lesson(
  'generic-constraints',
  'Constraints: extends and keyof',
  `
## Telling the compiler what T can do

An unconstrained \`T\` could be *anything*, so you can do almost nothing with it — \`value.length\` is an error because a number has no \`.length\`. A **constraint** narrows the universe:

\`\`\`ts
function longer<T extends { length: number }>(a: T, b: T): T {
  return a.length >= b.length ? a : b;
}
longer('hello', 'hi');     // ok — strings have length
longer([1, 2], [3]);       // ok — arrays have length
// longer(5, 10)           // error: number has no length
\`\`\`

Line by line: \`T extends { length: number }\` reads "T can be any type **that at least has** a numeric length". Inside the body, \`.length\` is now legal; at the call site, anything without it is rejected at compile time.

### keyof — the keys of a type, as a type

\`keyof { id: number; name: string }\` is the union \`'id' | 'name'\`. Combined with a constraint it ties two parameters together:

\`\`\`ts
function getProp<T, K extends keyof T>(obj: T, key: K): T[K] {
  return obj[key];
}
getProp({ id: 1, name: 'Ada' }, 'name');   // string
// getProp({ id: 1 }, 'nope')             // error: not a key of the object
\`\`\`

\`K extends keyof T\` means "K is one of T's property names", and the indexed-access type \`T[K]\` is "the type stored at that property". Misspell the key and the *compiler* catches it.

### Common mistakes

- Constraining when you don't need to — \`identity\` needs no constraint at all.
- \`key: string\` instead of \`K extends keyof T\`: it compiles the function but lets every caller pass garbage keys.
`,
  [
    quiz({
      slug: 'quiz-why-extends',
      prompt:
        'This fails to compile:\n```ts\nfunction len<T>(x: T): number {\n  return x.length; // error\n}\n```\nWhat is the idiomatic fix?',
      options: [
        'Change `T` to `any`',
        'Constrain it: `function len<T extends { length: number }>(x: T): number`',
        'Cast instead: `return (x as string).length` works for every argument type',
        'Add a runtime `if` check',
      ],
      answer: 1,
      explanation:
        'The constraint tells the compiler every T will carry a numeric `length`, which both makes the body legal and rejects bad call sites like `len(42)`. `any` and casts silence the compiler instead of informing it — the error moves to runtime.',
    }),
    quiz({
      slug: 'quiz-keyof',
      prompt: 'What type is `keyof { id: number; email: string; active: boolean }`?',
      options: [
        "`string`",
        "`'id' | 'email' | 'active'`",
        "`number | string | boolean`",
        "`['id', 'email', 'active']`",
      ],
      answer: 1,
      explanation:
        "`keyof` produces a union of the property *names* as string-literal types. (The property *value* types — `number | string | boolean` — would be the indexed access `T[keyof T]` instead.)",
    }),
    quiz({
      slug: 'quiz-k-extends-keyof',
      prompt: 'In `getProp<T, K extends keyof T>(obj: T, key: K): T[K]`, what does the constraint buy you over `key: string`?',
      options: [
        'The function runs faster',
        'Misspelled keys become compile errors, and the return type is the type of that property',
        'It allows symbol keys',
        'Nothing — with `key: string` the compiler already checks the key and the return type the same way',
      ],
      answer: 1,
      explanation:
        "With `key: string`, `getProp(user, 'naem')` compiles and returns undefined at runtime. With the constraint, it is a red squiggle, and `getProp(user, 'id')` returns `number`, not a vague `unknown` — the relationship between the two arguments is captured in the types.",
    }),
    outputEx({
      slug: 'output-getprop',
      language: 'ts',
      code: code`
        function getProp<T, K extends keyof T>(obj: T, key: K): T[K] {
          return obj[key];
        }
        const user = { id: 7, name: 'Ada', active: true };
        console.log(getProp(user, 'name'));
        console.log(getProp(user, 'id') + 100);
        console.log(getProp(user, 'active'));
      `,
      explanation:
        'At runtime this is plain property access. The types make each result usable without casts: `name` comes back as a string (Ada), `id` as a number so `+ 100` is arithmetic (107), and `active` as a boolean (true).',
    }),
    ...variants(
      [
        {
          slug: 'get-prop',
          fn: 'getProp',
          desc: 'returns the value stored at `key` in `obj`. Signature: `getProp<T, K extends keyof T>(obj: T, key: K): T[K]`',
          cases: [
            { args: [{ id: 1, name: 'Ada' }, 'name'], expect: 'Ada' },
            { args: [{ id: 1, name: 'Ada' }, 'id'], expect: 1 },
            { args: [{ ok: false }, 'ok'], expect: false },
          ],
          starter: 'export function getProp<T, K extends keyof T>(obj: T, key: K): T[K] {\n  // your code here\n}\n',
          sol: 'export function getProp<T, K extends keyof T>(obj: T, key: K): T[K] {\n  return obj[key];\n}',
          nudge: "K extends keyof T means key is one of the keys of obj, so T[K] is its type.",
          hint: 'The body is one bracket access — the signature is the exercise.',
          why: 'The constraint `K extends keyof T` makes `obj[key]` type-safe: the compiler knows the key exists, and `T[K]` gives back the exact property type instead of a lossy union or `any`.',
        },
        {
          slug: 'set-prop',
          fn: 'setProp',
          desc: 'returns a **new** object with `key` replaced by `value`, leaving the original untouched. Signature: `setProp<T, K extends keyof T>(obj: T, key: K, value: T[K]): T`',
          cases: [
            { args: [{ id: 1, name: 'Ada' }, 'name', 'Grace'], expect: { id: 1, name: 'Grace' } },
            { args: [{ count: 0 }, 'count', 5], expect: { count: 5 } },
            { args: [{ a: 1, b: 2 }, 'a', 0], expect: { a: 0, b: 2 }, label: 'a falsy new value' },
          ],
          starter: 'export function setProp<T, K extends keyof T>(obj: T, key: K, value: T[K]): T {\n  // your code here\n}\n',
          sol: 'export function setProp<T, K extends keyof T>(obj: T, key: K, value: T[K]): T {\n  return { ...obj, [key]: value };\n}',
          nudge: "Build a new object that matches obj except at key.",
          hint: 'Spread the original, then override with a computed property: { ...obj, [key]: value }.',
          why: 'Typing `value: T[K]` closes the loop: you cannot set `name` to a number. The spread-then-override literal is the immutable-update idiom — the original object is never mutated, which every reducer and React state update relies on.',
        },
        {
          slug: 'longer-of',
          fn: 'longer',
          desc: 'returns whichever of its two arguments has the greater `.length` (the first on a tie). Works on strings AND arrays. Signature: `longer<T extends { length: number }>(a: T, b: T): T`',
          cases: [
            { args: ['hello', 'hi'], expect: 'hello' },
            { args: [[1], [2, 3]], expect: [2, 3] },
            { args: ['ab', 'cd'], expect: 'ab' },
          ],
          starter: 'export function longer<T extends { length: number }>(a: T, b: T): T {\n  // your code here\n}\n',
          sol: 'export function longer<T extends { length: number }>(a: T, b: T): T {\n  return a.length >= b.length ? a : b;\n}',
          nudge: "Compare the two length values; on a tie the first argument wins.",
          hint: 'Compare the two lengths; >= makes ties return the first.',
          why: 'The constraint is *structural*: anything with a numeric length qualifies — strings, arrays, typed arrays, even `{ length: 5 }`. That is TypeScript duck typing made explicit, and it is why one function serves both test cases.',
        },
        {
          slug: 'prop-equals',
          fn: 'propEquals',
          desc: 'checks whether `obj[key] === value`. Signature: `propEquals<T, K extends keyof T>(obj: T, key: K, value: T[K]): boolean`',
          cases: [
            { args: [{ status: 'open', id: 3 }, 'status', 'open'], expect: true },
            { args: [{ status: 'open', id: 3 }, 'id', 4], expect: false },
            { args: [{ n: 0 }, 'n', false], expect: false, label: 'strict, not loose, equality' },
          ],
          starter: 'export function propEquals<T, K extends keyof T>(obj: T, key: K, value: T[K]): boolean {\n  // your code here\n}\n',
          sol: 'export function propEquals<T, K extends keyof T>(obj: T, key: K, value: T[K]): boolean {\n  return obj[key] === value;\n}',
          nudge: "Compare obj[key] with value using strict equality.",
          hint: 'Strict-compare the property to the value and return the result directly.',
          why: 'Because `value` is typed `T[K]`, comparing `status` against a number is a compile error rather than an always-false check — the classic `if (user.id === "3")` bug class disappears.',
        },
        {
          slug: 'min-by',
          fn: 'minBy',
          desc: 'returns the item whose numeric property `key` is smallest, or `null` for an empty array. Signature: `minBy<T, K extends keyof T>(items: T[], key: K): T | null`',
          cases: [
            { args: [[{ name: 'a', price: 3 }, { name: 'b', price: 1 }, { name: 'c', price: 2 }], 'price'], expect: { name: 'b', price: 1 } },
            { args: [[], 'price'], expect: null },
            { args: [[{ v: 5 }], 'v'], expect: { v: 5 } },
          ],
          starter: 'export function minBy<T, K extends keyof T>(items: T[], key: K): T | null {\n  // your code here\n}\n',
          sol: code`
            export function minBy<T, K extends keyof T>(items: T[], key: K): T | null {
              if (items.length === 0) return null;
              let best = items[0];
              for (const item of items) {
                if (item[key] < best[key]) best = item;
              }
              return best;
            }
          `,
          nudge: "An empty array gives null; otherwise keep the item with the smallest key value seen so far.",
          hint: 'Guard the empty case, seed with the first item, then scan.',
          why: 'Seeding `best` with the first element (after the empty guard) avoids sentinel values like Infinity that only work for numbers. The scan keeps the *whole item*, not just the key — callers usually want the record, not the minimum value.',
        },
        {
          slug: 'max-by',
          fn: 'maxBy',
          desc: 'returns the item whose numeric property `key` is largest (first wins on ties), or `null` for an empty array. Signature: `maxBy<T, K extends keyof T>(items: T[], key: K): T | null`',
          cases: [
            { args: [[{ n: 'a', score: 3 }, { n: 'b', score: 9 }], 'score'], expect: { n: 'b', score: 9 } },
            { args: [[{ n: 'a', score: 3 }, { n: 'b', score: 3 }], 'score'], expect: { n: 'a', score: 3 } },
            { args: [[], 'score'], expect: null },
          ],
          starter: 'export function maxBy<T, K extends keyof T>(items: T[], key: K): T | null {\n  // your code here\n}\n',
          sol: code`
            export function maxBy<T, K extends keyof T>(items: T[], key: K): T | null {
              if (items.length === 0) return null;
              let best = items[0];
              for (const item of items) {
                if (item[key] > best[key]) best = item;
              }
              return best;
            }
          `,
          hint: 'Mirror minBy with the comparison flipped. Strict > keeps the FIRST of equal items.',
          why: 'Using strict `>` (not `>=`) means later ties never replace the current best, giving the documented first-wins behavior. Tie-breaking rules like this are exactly the kind of edge case worth pinning in a prompt and a test.',
        },
        {
          slug: 'sum-by',
          fn: 'sumBy',
          desc: 'sums a numeric property across the array: `sumBy([{ qty: 2 }, { qty: 3 }], "qty")` → `5` (0 for an empty array). Signature: `sumBy<T, K extends keyof T>(items: T[], key: K): number`',
          cases: [
            { args: [[{ qty: 2 }, { qty: 3 }], 'qty'], expect: 5 },
            { args: [[], 'qty'], expect: 0 },
            { args: [[{ a: 1, b: 10 }, { a: 2, b: 20 }], 'b'], expect: 30 },
          ],
          starter: 'export function sumBy<T, K extends keyof T>(items: T[], key: K): number {\n  // your code here\n}\n',
          sol: code`
            export function sumBy<T, K extends keyof T>(items: T[], key: K): number {
              let total = 0;
              for (const item of items) {
                total += item[key] as number;
              }
              return total;
            }
          `,
          nudge: "Add up item[key] for every item, starting from 0.",
          hint: 'Accumulate item[key] into a running total starting at 0.',
          why: 'Starting the accumulator at 0 makes the empty-array answer fall out for free. The `as number` cast is an honest limitation: `T[K]` is not provably a number without fancier constraints — a spot where pragmatic TypeScript accepts one local cast to keep the call sites clean.',
        },
        {
          slug: 'unique-by',
          fn: 'uniqueBy',
          desc: 'removes later items whose `key` property duplicates an earlier one (first occurrence wins): `uniqueBy([{ id: 1, v: "a" }, { id: 1, v: "b" }, { id: 2, v: "c" }], "id")` → `[{ id: 1, v: "a" }, { id: 2, v: "c" }]`. Signature: `uniqueBy<T, K extends keyof T>(items: T[], key: K): T[]`',
          cases: [
            { args: [[{ id: 1, v: 'a' }, { id: 1, v: 'b' }, { id: 2, v: 'c' }], 'id'], expect: [{ id: 1, v: 'a' }, { id: 2, v: 'c' }] },
            { args: [[], 'id'], expect: [] },
            { args: [[{ tag: 'x' }, { tag: 'y' }], 'tag'], expect: [{ tag: 'x' }, { tag: 'y' }] },
          ],
          starter: 'export function uniqueBy<T, K extends keyof T>(items: T[], key: K): T[] {\n  // your code here\n}\n',
          sol: code`
            export function uniqueBy<T, K extends keyof T>(items: T[], key: K): T[] {
              const seen = new Set();
              const out: T[] = [];
              for (const item of items) {
                if (!seen.has(item[key])) {
                  seen.add(item[key]);
                  out.push(item);
                }
              }
              return out;
            }
          `,
          nudge: "Remember which key values you have seen; keep an item only the first time its value appears.",
          hint: 'Track seen key values in a Set; push only on first sight.',
          why: 'A `Set` gives O(1) membership checks, so deduping stays O(n). Iterating in order and skipping already-seen keys implements first-wins naturally — the common dedupe rule for API results where the first row is the freshest.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          language: 'ts',
          starter: p.starter,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    ...variants(
      [
        {
          slug: 'keys-of',
          fn: 'keysOf',
          desc: 'returns the object’s own keys as an array (use `Object.keys`). Signature: `keysOf<T extends object>(obj: T): string[]`',
          cases: [{ args: [{ a: 1, b: 2 }], expect: ['a', 'b'] }, { args: [{}], expect: [] }, { args: [{}], expect: [], label: 'edge: empty object' }],
          starter: 'export function keysOf<T extends object>(obj: T): string[] {\n  // your code here\n}\n',
          sol: 'export function keysOf<T extends object>(obj: T): string[] {\n  return Object.keys(obj);\n}',
          nudge: "The constraint T extends object rules out primitives; the body is a single call.",
          hint: 'Object.keys does the work; the constraint rules out primitives.',
          why: '`T extends object` rejects calls like `keysOf(5)` at compile time. Note `Object.keys` is deliberately typed `string[]` (not `(keyof T)[]`) by the standard library, because objects can carry extra keys at runtime — a famous soundness compromise worth knowing.',
        },
        {
          slug: 'has-key',
          fn: 'hasKey',
          desc: 'reports whether `key` is an own property of `obj` (use `Object.hasOwn`). Signature: `hasKey(obj: object, key: string): boolean`',
          cases: [
            { args: [{ a: 1 }, 'a'], expect: true },
            { args: [{ a: 1 }, 'b'], expect: false },
            { args: [{}, 'toString'], expect: false },
          ],
          starter: 'export function hasKey(obj: object, key: string): boolean {\n  // your code here\n}\n',
          sol: 'export function hasKey(obj: object, key: string): boolean {\n  return Object.hasOwn(obj, key);\n}',
          nudge: "Only the object own properties count, not inherited ones.",
          hint: 'Object.hasOwn(obj, key) — not the `in` operator. What does `in` do differently?',
          why: "`'toString' in {}` is true because `in` walks the prototype chain; `Object.hasOwn` checks only the object's own properties, which is what config and JSON validation want. In type-guard code, `in` has narrowing powers, but for data checks hasOwn is the safe default.",
        },
        {
          slug: 'sort-by',
          fn: 'sortBy',
          desc: 'returns a copy of the array sorted ascending by the numeric property `key` (do not mutate the input). Signature: `sortBy<T, K extends keyof T>(items: T[], key: K): T[]`',
          cases: [
            { args: [[{ age: 30 }, { age: 10 }, { age: 20 }], 'age'], expect: [{ age: 10 }, { age: 20 }, { age: 30 }] },
            { args: [[], 'age'], expect: [] },
            { args: [[{ n: 10 }, { n: 9 }, { n: 100 }], 'n'], expect: [{ n: 9 }, { n: 10 }, { n: 100 }], label: 'numeric, not text, order' },
          ],
          starter: 'export function sortBy<T, K extends keyof T>(items: T[], key: K): T[] {\n  // your code here\n}\n',
          sol: 'export function sortBy<T, K extends keyof T>(items: T[], key: K): T[] {\n  return [...items].sort((a, b) => (a[key] as number) - (b[key] as number));\n}',
          nudge: "Sort a copy so the input order is not changed.",
          hint: 'Copy first ([...items]) — sort mutates. Comparator: subtract the two key values.',
          why: '`sort` mutates in place, so the spread-copy protects the caller’s array. The numeric comparator `(a, b) => a[key] - b[key]` returns negative/zero/positive, which is the contract sort expects — the default (string) comparison would order 10 before 2.',
        },
        {
          slug: 'count-by',
          fn: 'countBy',
          desc: 'tallies items by the string property `key`: `countBy([{ role: "admin" }, { role: "user" }, { role: "admin" }], "role")` → `{ admin: 2, user: 1 }`. Signature: `countBy<T, K extends keyof T>(items: T[], key: K): Record<string, number>`',
          cases: [
            { args: [[{ role: 'admin' }, { role: 'user' }, { role: 'admin' }], 'role'], expect: { admin: 2, user: 1 } },
            { args: [[], 'role'], expect: {} },
            { args: [[], 'role'], expect: {}, label: 'edge: no items' },
          ],
          starter: 'export function countBy<T, K extends keyof T>(items: T[], key: K): Record<string, number> {\n  // your code here\n}\n',
          sol: code`
            export function countBy<T, K extends keyof T>(items: T[], key: K): Record<string, number> {
              const counts: Record<string, number> = {};
              for (const item of items) {
                const k = String(item[key]);
                counts[k] = (counts[k] ?? 0) + 1;
              }
              return counts;
            }
          `,
          nudge: "Keep a count per value of item[key] in an object.",
          hint: 'counts[k] = (counts[k] ?? 0) + 1 handles the first occurrence.',
          why: 'The return type `Record<string, number>` says "any string key, every value a number" — the honest type for a tally built at runtime. `?? 0` turns the undefined of a first-seen key into a starting count, the same pattern as typeCensus back in course 1.',
        },
        {
          slug: 'rename-key',
          fn: 'renameKey',
          desc: 'returns a new object where property `from` has been renamed to `to`, other properties preserved: `renameKey({ user_name: "Ada", id: 1 }, "user_name", "userName")` → `{ userName: "Ada", id: 1 }`. Signature: `renameKey(obj: Record<string, unknown>, from: string, to: string): Record<string, unknown>` (return the object unchanged — as a copy — if `from` is absent)',
          cases: [
            { args: [{ user_name: 'Ada', id: 1 }, 'user_name', 'userName'], expect: { userName: 'Ada', id: 1 } },
            { args: [{ id: 1 }, 'missing', 'x'], expect: { id: 1 } },
            { args: [{ id: 1 }, 'missing', 'x'], expect: { id: 1 }, label: 'from is absent' },
          ],
          starter: 'export function renameKey(obj: Record<string, unknown>, from: string, to: string): Record<string, unknown> {\n  // your code here\n}\n',
          sol: code`
            export function renameKey(obj: Record<string, unknown>, from: string, to: string): Record<string, unknown> {
              if (!Object.hasOwn(obj, from)) return { ...obj };
              const copy: Record<string, unknown> = {};
              for (const key of Object.keys(obj)) {
                if (key === from) copy[to] = obj[key];
                else copy[key] = obj[key];
              }
              return copy;
            }
          `,
          nudge: "Copy every property, using the new name for from; when from is missing, return a plain copy.",
          hint: 'Copy key by key, substituting the name when it matches. Guard the missing-key case first.',
          why: 'Building the copy key-by-key (instead of spread + delete) keeps it a single pass and avoids the `delete` operator, which deoptimizes objects in V8. `Record<string, unknown>` is the right "any object" type here — unlike `any`, every value you pull out must be checked before use.',
        },
        {
          slug: 'values-equal-at',
          fn: 'valuesEqualAt',
          desc: 'checks whether two objects of the same type hold strictly equal values at `key`. Signature: `valuesEqualAt<T, K extends keyof T>(a: T, b: T, key: K): boolean`',
          cases: [
            { args: [{ id: 1, v: 'x' }, { id: 1, v: 'y' }, 'id'], expect: true },
            { args: [{ id: 1, v: 'x' }, { id: 2, v: 'x' }, 'id'], expect: false },
            { args: [{ v: 0 }, { v: '0' }, 'v'], expect: false, label: 'strict equality' },
          ],
          starter: 'export function valuesEqualAt<T, K extends keyof T>(a: T, b: T, key: K): boolean {\n  // your code here\n}\n',
          sol: 'export function valuesEqualAt<T, K extends keyof T>(a: T, b: T, key: K): boolean {\n  return a[key] === b[key];\n}',
          nudge: "Compare a[key] with b[key] using strict equality.",
          hint: 'One strict comparison of the two property accesses.',
          why: 'Because both parameters share `T`, the compiler guarantees the comparison is between values of the *same property type* — comparing `a.id` with `b.name` cannot be expressed. Sharing a type parameter across arguments is a lightweight way to encode "these belong together".',
        },
        {
          slug: 'avg-by',
          fn: 'avgBy',
          desc: 'returns the mean of a numeric property across the array (0 for an empty array): `avgBy([{ score: 10 }, { score: 20 }], "score")` → `15`. Signature: `avgBy<T, K extends keyof T>(items: T[], key: K): number`',
          cases: [
            { args: [[{ score: 10 }, { score: 20 }], 'score'], expect: 15 },
            { args: [[], 'score'], expect: 0 },
            { args: [[{ v: 7 }], 'v'], expect: 7 },
          ],
          starter: 'export function avgBy<T, K extends keyof T>(items: T[], key: K): number {\n  // your code here\n}\n',
          sol: code`
            export function avgBy<T, K extends keyof T>(items: T[], key: K): number {
              if (items.length === 0) return 0;
              let total = 0;
              for (const item of items) {
                total += item[key] as number;
              }
              return total / items.length;
            }
          `,
          nudge: "The mean is the sum divided by the count; an empty array is a special case.",
          hint: 'Guard the empty case FIRST (0/0 is NaN), then sum and divide.',
          why: 'avgBy composes sumBy with a division, but the empty-array guard must come first: without it the function returns NaN — a value that silently poisons every later computation instead of failing loudly. Same guard, same reason, as the average function back in course 1.',
        },
        {
          slug: 'where-equals',
          fn: 'whereEquals',
          desc: 'keeps the items whose `key` property strictly equals `value` — a typed WHERE clause: `whereEquals(users, "role", "admin")`. Signature: `whereEquals<T, K extends keyof T>(items: T[], key: K, value: T[K]): T[]`',
          cases: [
            { args: [[{ role: 'admin', id: 1 }, { role: 'user', id: 2 }, { role: 'admin', id: 3 }], 'role', 'admin'], expect: [{ role: 'admin', id: 1 }, { role: 'admin', id: 3 }] },
            { args: [[{ n: 1 }], 'n', 9], expect: [] },
            { args: [[{ n: 0 }, { n: false }, { n: 0 }], 'n', 0], expect: [{ n: 0 }, { n: 0 }], label: 'strict equality' },
          ],
          starter: 'export function whereEquals<T, K extends keyof T>(items: T[], key: K, value: T[K]): T[] {\n  // your code here\n}\n',
          sol: 'export function whereEquals<T, K extends keyof T>(items: T[], key: K, value: T[K]): T[] {\n  return items.filter((item) => item[key] === value);\n}',
          nudge: "Keep the items whose key value is strictly equal to value.",
          hint: 'filter with a strict comparison of item[key] against value.',
          why: 'findBy returns the first match; whereEquals returns all of them. The `value: T[K]` typing again prevents the cross-type comparison bug — filtering ids against a string literal is rejected at compile time rather than returning a silent empty array.',
        },
        {
          slug: 'top-n',
          fn: 'topN',
          desc: 'returns the `n` items with the LARGEST numeric `key` values, sorted descending, without mutating the input: `topN([{ s: 1 }, { s: 5 }, { s: 3 }], "s", 2)` → `[{ s: 5 }, { s: 3 }]`. Signature: `topN<T, K extends keyof T>(items: T[], key: K, n: number): T[]`',
          cases: [
            { args: [[{ s: 1 }, { s: 5 }, { s: 3 }], 's', 2], expect: [{ s: 5 }, { s: 3 }] },
            { args: [[{ s: 1 }], 's', 5], expect: [{ s: 1 }] },
            { args: [[], 's', 3], expect: [] },
          ],
          starter: 'export function topN<T, K extends keyof T>(items: T[], key: K, n: number): T[] {\n  // your code here\n}\n',
          sol: code`
            export function topN<T, K extends keyof T>(items: T[], key: K, n: number): T[] {
              return [...items]
                .sort((a, b) => (b[key] as number) - (a[key] as number))
                .slice(0, n);
            }
          `,
          nudge: "Sort a copy from largest to smallest by key, then keep the first n.",
          hint: 'Copy, sort DESCENDING (b − a), slice the first n.',
          why: 'Descending order means flipping the comparator to `b - a` — the single character pair that distinguishes leaderboards from losers. Chaining copy → sort → slice keeps it pure; slice clamps n, so asking for more than exists just returns everything. This is the "top 10" query of every dashboard, minus the SQL.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          language: 'ts',
          starter: p.starter,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'find-by',
      title: 'findBy',
      language: 'ts',
      prompt:
        'Export `findBy<T, K extends keyof T>(items: T[], key: K, value: T[K]): T | null` returning the **first** item whose `key` property strictly equals `value`, or `null` when none matches.',
      fn: 'findBy',
      cases: [
        { args: [[{ id: 1, n: 'a' }, { id: 2, n: 'b' }], 'id', 2], expect: { id: 2, n: 'b' } },
        { args: [[{ id: 1, n: 'a' }], 'id', 9], expect: null },
        { args: [[{ s: 'open' }, { s: 'done' }, { s: 'open' }], 's', 'open'], expect: { s: 'open' } },
      ],
      difficulty: 2,
      starter: 'export function findBy<T, K extends keyof T>(items: T[], key: K, value: T[K]): T | null {\n  // your code here\n}\n',
      solution: code`
        export function findBy<T, K extends keyof T>(items: T[], key: K, value: T[K]): T | null {
          for (const item of items) {
            if (item[key] === value) return item;
          }
          return null;
        }
      `,
      hints: ['Loop and return early on the first match; fall through to null.', 'Array.prototype.find returns undefined — convert with ?? null to honor the signature.'],
      explanation:
        'Early return on the first hit stops the scan as soon as possible. Typing `value: T[K]` chains the third argument to the second: once you pass key "id", the compiler insists value is a number. The explicit `| null` (not undefined) is a deliberate API choice — consistent "missing" values make callers simpler.',
    }),
    fnEx({
      slug: 'group-by-challenge',
      title: 'Challenge: groupBy',
      language: 'ts',
      prompt:
        'Export `groupBy<T, K extends keyof T>(items: T[], key: K): Record<string, T[]>` that buckets items by the string value of their `key` property, preserving order within each bucket. Example: `groupBy([{ t: "bug", id: 1 }, { t: "task", id: 2 }, { t: "bug", id: 3 }], "t")` → `{ bug: [{ t: "bug", id: 1 }, { t: "bug", id: 3 }], task: [{ t: "task", id: 2 }] }`. Empty input → `{}`.',
      fn: 'groupBy',
      cases: [
        {
          args: [[{ t: 'bug', id: 1 }, { t: 'task', id: 2 }, { t: 'bug', id: 3 }], 't'],
          expect: { bug: [{ t: 'bug', id: 1 }, { t: 'bug', id: 3 }], task: [{ t: 'task', id: 2 }] },
        },
        { args: [[], 't'], expect: {} },
        { args: [[{ kind: 'x' }], 'kind'], expect: { x: [{ kind: 'x' }] } },
      ],
      difficulty: 3,
      starter: 'export function groupBy<T, K extends keyof T>(items: T[], key: K): Record<string, T[]> {\n  // your code here\n}\n',
      solution: code`
        export function groupBy<T, K extends keyof T>(items: T[], key: K): Record<string, T[]> {
          const groups: Record<string, T[]> = {};
          for (const item of items) {
            const k = String(item[key]);
            if (!groups[k]) groups[k] = [];
            groups[k].push(item);
          }
          return groups;
        }
      `,
      hints: [
        'Same skeleton as countBy, but the accumulator values are arrays.',
        'Create the bucket lazily: if (!groups[k]) groups[k] = []; then push.',
      ],
      explanation:
        'groupBy is countBy with arrays: lazily create each bucket on first sight, then push. Iterating in input order and always appending preserves relative order inside every bucket — a property dashboards and reports depend on. `Record<string, T[]>` captures the result honestly: unknown keys, each holding a list of the original items.',
    }),
  ]
);

// ---------- Lesson: generic-data-structures ----------

const genericDataStructuresLesson = lesson(
  'generic-data-structures',
  'Generic Data Structures',
  `
## Factories + closures = typed containers

A **factory function** returns an object whose methods close over private state. Add a type parameter and you get a container that works for any element type while staying fully typed:

\`\`\`ts
function createStack<T>() {
  const items: T[] = [];            // private — nothing outside can touch it
  return {
    push(item: T) { items.push(item); },
    pop(): T | null { return items.length ? items.pop()! : null; },
    peek(): T | null { return items.length ? items[items.length - 1] : null; },
    size(): number { return items.length; },
  };
}
const s = createStack<number>();
s.push(1); s.push(2);
s.pop();          // 2 — stacks are LIFO: Last In, First Out
\`\`\`

Line by line: \`items\` lives in the closure — callers can only reach it through the returned methods, so the invariants (LIFO order, accurate size) cannot be corrupted from outside. The explicit \`createStack<number>()\` pins \`T\` because there is no argument to infer from. \`pop\` and \`peek\` return \`T | null\` so the empty case is in the type, not a surprise \`undefined\`.

A **queue** is the same idea with FIFO order: \`enqueue\` pushes to the back, \`dequeue\` shifts from the front.

### Common mistakes

- Exposing the backing array (\`return { items, ... }\`) — now anyone can bypass your methods.
- Returning raw \`undefined\` from pop/peek instead of a deliberate \`T | null\`.
- Forgetting that each factory call makes an **independent** instance with its own state.
`,
  [
    quiz({
      slug: 'quiz-lifo-fifo',
      prompt: 'You push 1, 2, 3 onto a stack and enqueue 1, 2, 3 into a queue. What do the first `pop()` and first `dequeue()` return?',
      options: ['pop → 1, dequeue → 1', 'pop → 3, dequeue → 1', 'pop → 1, dequeue → 3', 'pop → 3, dequeue → 3'],
      answer: 1,
      explanation:
        'Stack = LIFO: the most recently pushed (3) comes off first. Queue = FIFO: the earliest enqueued (1) leaves first. Undo history is a stack; a job/print queue is a queue.',
    }),
    quiz({
      slug: 'quiz-closure-privacy',
      prompt: 'In `createStack<T>()` above, why can no caller corrupt the `items` array directly?',
      options: [
        'TypeScript marks it `private`',
        '`items` is a closure variable — it is only reachable through the returned methods',
        'It is frozen with Object.freeze',
        'They can: `s.items` works fine, since closure variables become properties of the object',
      ],
      answer: 1,
      explanation:
        'The returned object contains only the four methods; `items` is a local variable the methods close over. There is no property to reach — true privacy by scoping, enforced at runtime, not just by a compile-time `private` keyword.',
    }),
    quiz({
      slug: 'quiz-explicit-type-arg',
      prompt: 'Why is the type argument written explicitly in `createStack<number>()` when `identity(42)` needed none?',
      options: [
        'Factories always require explicit type arguments',
        'There is no value argument to infer `T` from, so you must state it, or T falls back to `unknown`',
        'Numbers cannot be inferred',
        'It is only a style preference; `createStack()` without the type argument is checked the same way',
      ],
      answer: 1,
      explanation:
        'Inference reads types from arguments. `identity(42)` has an argument; `createStack()` has none, so without `<number>` the element type would be `unknown` and every push would complain. Explicit type arguments fill the gap inference cannot.',
    }),
    outputEx({
      slug: 'output-stack-queue',
      language: 'ts',
      code: code`
        function createStack<T>() {
          const items: T[] = [];
          return {
            push(item: T) { items.push(item); },
            pop(): T | null { return items.length ? (items.pop() as T) : null; },
            size(): number { return items.length; },
          };
        }
        const s = createStack<string>();
        s.push('a');
        s.push('b');
        s.push('c');
        console.log(s.pop());
        console.log(s.pop());
        console.log(s.size());
      `,
      difficulty: 2,
      hints: ['LIFO: the last push is the first pop.'],
      explanation:
        "Three pushes stack up a, b, c. The first pop removes the top — 'c' — and the second removes 'b'. One item ('a') remains, so size() is 1. Each pop both returns AND removes.",
    }),
    codeEx({
      slug: 'create-stack',
      title: 'createStack',
      language: 'ts',
      prompt:
        'Export `createStack<T>()` returning an object with methods: `push(item: T): void`, `pop(): T | null` (removes and returns the top, `null` when empty), `peek(): T | null` (returns the top without removing), and `size(): number`. The backing array must be private closure state — not a property on the returned object.',
      difficulty: 2,
      starter: code`
        export function createStack<T>() {
          // private state here
          return {
            push(item: T): void { /* your code */ },
            pop(): T | null { /* your code */ },
            peek(): T | null { /* your code */ },
            size(): number { /* your code */ },
          };
        }
      `,
      solution: code`
        export function createStack<T>() {
          const items: T[] = [];
          return {
            push(item: T): void {
              items.push(item);
            },
            pop(): T | null {
              return items.length ? (items.pop() as T) : null;
            },
            peek(): T | null {
              return items.length ? items[items.length - 1] : null;
            },
            size(): number {
              return items.length;
            },
          };
        }
      `,
      tests: [
        { name: 'push/pop is LIFO', code: "assert.equal(typeof mod.createStack, 'function', 'export createStack'); const s = mod.createStack(); s.push(1); s.push(2); s.push(3); assert.equal(s.pop(), 3); assert.equal(s.pop(), 2);" },
        { name: 'peek does not remove', code: 'const s = mod.createStack(); s.push(7); assert.equal(s.peek(), 7); assert.equal(s.size(), 1); assert.equal(s.pop(), 7);' },
        { name: 'empty stack returns null', code: 'const s = mod.createStack(); assert.equal(s.pop(), null); assert.equal(s.peek(), null); assert.equal(s.size(), 0);' },
        { name: 'instances are independent', code: "const a = mod.createStack(); const b = mod.createStack(); a.push('x'); assert.equal(b.size(), 0); assert.equal(a.size(), 1);" },
        { name: 'no items property leaks', code: 'const s = mod.createStack(); assert.equal(s.items, undefined, "backing array must be private");' },
      ],
      hints: [
        'Declare const items: T[] = [] INSIDE the factory, before the return.',
        'pop/peek must check length first and return null, never undefined.',
      ],
      explanation:
        'The array lives in the closure, so the only operations possible are the four you exported — that is encapsulation without classes. `items.pop()` returns `T | undefined`; the length guard plus `as T` (or `?? null`) converts that to the promised `T | null`. The independence test shows why factories beat module-level state: each call creates a fresh closure.',
    }),
    codeEx({
      slug: 'create-queue',
      title: 'createQueue',
      language: 'ts',
      prompt:
        'Export `createQueue<T>()` returning: `enqueue(item: T): void` (add to the back), `dequeue(): T | null` (remove and return the front, `null` when empty), `front(): T | null` (look without removing), `size(): number`. FIFO order; private closure state.',
      difficulty: 2,
      starter: code`
        export function createQueue<T>() {
          // your code here
        }
      `,
      solution: code`
        export function createQueue<T>() {
          const items: T[] = [];
          return {
            enqueue(item: T): void {
              items.push(item);
            },
            dequeue(): T | null {
              return items.length ? (items.shift() as T) : null;
            },
            front(): T | null {
              return items.length ? items[0] : null;
            },
            size(): number {
              return items.length;
            },
          };
        }
      `,
      tests: [
        { name: 'FIFO order', code: "assert.equal(typeof mod.createQueue, 'function', 'export createQueue'); const q = mod.createQueue(); q.enqueue('a'); q.enqueue('b'); q.enqueue('c'); assert.equal(q.dequeue(), 'a'); assert.equal(q.dequeue(), 'b');" },
        { name: 'front peeks without removing', code: 'const q = mod.createQueue(); q.enqueue(5); assert.equal(q.front(), 5); assert.equal(q.size(), 1);' },
        { name: 'empty queue returns null', code: 'const q = mod.createQueue(); assert.equal(q.dequeue(), null); assert.equal(q.front(), null);' },
        { name: 'size tracks both operations', code: 'const q = mod.createQueue(); q.enqueue(1); q.enqueue(2); q.dequeue(); assert.equal(q.size(), 1);' },
      ],
      hints: ['push adds to the back; shift removes from the front — that pair IS a queue.'],
      explanation:
        'Same closure pattern as the stack with one change: removal happens at the opposite end (`shift` instead of `pop`), flipping LIFO into FIFO. For course-sized data `shift` is fine; a production queue would use an index or ring buffer because `shift` is O(n). The typed API means a `createQueue<number>()` cannot be fed strings.',
    }),
    codeEx({
      slug: 'create-pair',
      title: 'createPair',
      language: 'ts',
      prompt:
        'Export `createPair<A, B>(first: A, second: B)` returning an object with: `getFirst(): A`, `getSecond(): B`, `swapped()` which returns a NEW pair object (same API) with the elements swapped, and `toArray(): [A, B]`. The stored values must be closure state.',
      difficulty: 2,
      starter: code`
        export function createPair<A, B>(first: A, second: B) {
          // your code here
        }
      `,
      solution: code`
        export function createPair<A, B>(first: A, second: B) {
          return {
            getFirst(): A {
              return first;
            },
            getSecond(): B {
              return second;
            },
            swapped() {
              return createPair(second, first);
            },
            toArray(): [A, B] {
              return [first, second];
            },
          };
        }
      `,
      tests: [
        { name: 'getters return the stored values', code: "assert.equal(typeof mod.createPair, 'function', 'export createPair'); const p = mod.createPair(1, 'a'); assert.equal(p.getFirst(), 1); assert.equal(p.getSecond(), 'a');" },
        { name: 'swapped returns a new working pair', code: "const p = mod.createPair(1, 'a'); const q = p.swapped(); assert.equal(q.getFirst(), 'a'); assert.equal(q.getSecond(), 1);" },
        { name: 'original pair unchanged after swap', code: "const p = mod.createPair('x', 'y'); p.swapped(); assert.deepStrictEqual(p.toArray(), ['x', 'y']);" },
        { name: 'toArray returns a tuple', code: 'const p = mod.createPair(true, 0); assert.deepStrictEqual(p.toArray(), [true, 0]);' },
      ],
      hints: [
        'The parameters themselves ARE the closure state — no extra variables needed.',
        'swapped() can simply call createPair(second, first).',
      ],
      explanation:
        'The factory parameters are already closed over, so the object needs no stored fields at all. `swapped()` calling `createPair(second, first)` demonstrates recursion at the type level too: the new pair is a `createPair<B, A>` result, types flipped automatically. Returning new objects instead of mutating is the immutable style that makes code easy to reason about.',
    }),
    codeEx({
      slug: 'create-registry',
      title: 'createRegistry',
      language: 'ts',
      prompt:
        'Export `createRegistry<T>()` — a string-keyed store with: `set(key: string, value: T): void` (overwrites existing), `get(key: string): T | null`, `has(key: string): boolean`, `remove(key: string): boolean` (returns whether something was removed), and `keys(): string[]` (insertion order). Use a `Map` in the closure.',
      difficulty: 2,
      starter: code`
        export function createRegistry<T>() {
          // your code here (use a Map<string, T>)
        }
      `,
      solution: code`
        export function createRegistry<T>() {
          const entries = new Map<string, T>();
          return {
            set(key: string, value: T): void {
              entries.set(key, value);
            },
            get(key: string): T | null {
              return entries.has(key) ? (entries.get(key) as T) : null;
            },
            has(key: string): boolean {
              return entries.has(key);
            },
            remove(key: string): boolean {
              return entries.delete(key);
            },
            keys(): string[] {
              return [...entries.keys()];
            },
          };
        }
      `,
      tests: [
        { name: 'set then get', code: "assert.equal(typeof mod.createRegistry, 'function', 'export createRegistry'); const r = mod.createRegistry(); r.set('a', 1); assert.equal(r.get('a'), 1);" },
        { name: 'get missing → null', code: "const r = mod.createRegistry(); assert.equal(r.get('nope'), null); assert.equal(r.has('nope'), false);" },
        { name: 'set overwrites', code: "const r = mod.createRegistry(); r.set('k', 1); r.set('k', 2); assert.equal(r.get('k'), 2); assert.deepStrictEqual(r.keys(), ['k']);" },
        { name: 'remove reports what it did', code: "const r = mod.createRegistry(); r.set('k', 1); assert.equal(r.remove('k'), true); assert.equal(r.remove('k'), false); assert.equal(r.has('k'), false);" },
        { name: 'keys preserve insertion order', code: "const r = mod.createRegistry(); r.set('b', 1); r.set('a', 2); assert.deepStrictEqual(r.keys(), ['b', 'a']);" },
      ],
      hints: [
        'Map already provides set/get/has/delete — your job is the thin typed façade.',
        'Map.get returns undefined for missing keys; translate to null. Map.delete already returns a boolean.',
      ],
      explanation:
        'A `Map` beats a plain object as a store: no prototype-key accidents (try storing under "constructor" in an object), guaranteed insertion-order iteration, and a real `delete` that reports success. The wrapper exists to fix the API edges — `undefined` becomes `null`, and the Map itself stays unreachable so nobody can clear it behind your back.',
    }),
    codeEx({
      slug: 'create-history',
      title: 'createHistory',
      language: 'ts',
      prompt:
        'Export `createHistory<T>(initial: T)` — an undo-able value container: `current(): T`, `set(value: T): void` (pushes the old value onto an undo stack), `undo(): T` (reverts to the previous value and returns it; at the initial value it is a no-op returning the initial value), and `undoCount(): number` (how many undos are available).',
      difficulty: 2,
      starter: code`
        export function createHistory<T>(initial: T) {
          // your code here
        }
      `,
      solution: code`
        export function createHistory<T>(initial: T) {
          const past: T[] = [];
          let value = initial;
          return {
            current(): T {
              return value;
            },
            set(next: T): void {
              past.push(value);
              value = next;
            },
            undo(): T {
              if (past.length) {
                value = past.pop() as T;
              }
              return value;
            },
            undoCount(): number {
              return past.length;
            },
          };
        }
      `,
      tests: [
        { name: 'set changes current', code: "assert.equal(typeof mod.createHistory, 'function', 'export createHistory'); const h = mod.createHistory('a'); h.set('b'); assert.equal(h.current(), 'b');" },
        { name: 'undo reverts in reverse order', code: "const h = mod.createHistory(1); h.set(2); h.set(3); assert.equal(h.undo(), 2); assert.equal(h.undo(), 1);" },
        { name: 'undo at the bottom is a no-op', code: "const h = mod.createHistory('start'); assert.equal(h.undo(), 'start'); assert.equal(h.current(), 'start');" },
        { name: 'undoCount tracks the stack', code: 'const h = mod.createHistory(0); h.set(1); h.set(2); assert.equal(h.undoCount(), 2); h.undo(); assert.equal(h.undoCount(), 1);' },
      ],
      hints: [
        'Two pieces of closure state: the current value and a stack of past values.',
        'set pushes the OLD value before overwriting; undo pops it back.',
      ],
      explanation:
        'Undo is "a stack of past states": every `set` archives the outgoing value, every `undo` pops one back. The empty-stack guard makes over-undoing safe instead of throwing — the pattern editors, canvas apps, and Redux dev tools all use. Notice the stack from two exercises ago reappears as an *implementation detail* of a higher-level structure.',
    }),
    codeEx({
      slug: 'create-toggle',
      title: 'createToggle',
      language: 'ts',
      prompt:
        'Export `createToggle<T>(a: T, b: T)` — flips between two values: `value(): T` (starts at `a`), `toggle(): T` (switches to the other value and returns it), and `reset(): void` (back to `a`).',
      difficulty: 2,
      starter: code`
        export function createToggle<T>(a: T, b: T) {
          // your code here
        }
      `,
      solution: code`
        export function createToggle<T>(a: T, b: T) {
          let current = a;
          return {
            value(): T {
              return current;
            },
            toggle(): T {
              current = current === a ? b : a;
              return current;
            },
            reset(): void {
              current = a;
            },
          };
        }
      `,
      tests: [
        { name: 'starts at a', code: "assert.equal(typeof mod.createToggle, 'function', 'export createToggle'); const t = mod.createToggle('light', 'dark'); assert.equal(t.value(), 'light');" },
        { name: 'toggle flips back and forth', code: "const t = mod.createToggle('on', 'off'); assert.equal(t.toggle(), 'off'); assert.equal(t.toggle(), 'on'); assert.equal(t.toggle(), 'off');" },
        { name: 'reset returns to a', code: "const t = mod.createToggle(1, 2); t.toggle(); t.reset(); assert.equal(t.value(), 1);" },
      ],
      hints: ["Keep the current value in the closure; toggle switches it between a and b.", 'One closure variable holding the current value; toggle compares against a to decide.'],
      explanation:
        'A single mutable closure variable plus a ternary is the whole machine. Generic over `T`, the same factory powers theme toggles ("light"/"dark"), feature switches (true/false), or sort orders ("asc"/"desc") — the payoff of writing the structure once, typed, instead of once per use case.',
    }),
    ...variants(
      [
        {
          slug: 'reverse-with-stack',
          fn: 'reverseWithStack',
          desc: 'reverses an array by pushing every element onto a stack (a plain array used ONLY via push/pop) and popping into the result. Signature: `reverseWithStack<T>(arr: T[]): T[]`',
          cases: [{ args: [[1, 2, 3]], expect: [3, 2, 1] }, { args: [[]], expect: [] }, { args: [['a']], expect: ['a'] }],
          starter: 'export function reverseWithStack<T>(arr: T[]): T[] {\n  // push everything, then pop everything\n}\n',
          sol: code`
            export function reverseWithStack<T>(arr: T[]): T[] {
              const stack: T[] = [];
              for (const item of arr) stack.push(item);
              const out: T[] = [];
              while (stack.length) {
                out.push(stack.pop() as T);
              }
              return out;
            }
          `,
          nudge: "Push everything onto the stack, then pop until it is empty.",
          hint: 'LIFO is reversal: what goes in last comes out first.',
          why: 'Push-all-then-pop-all makes the LIFO property do the reversing for you — no index arithmetic. This is the classic first proof that a stack is not just storage but an *ordering machine*.',
        },
        {
          slug: 'is-balanced',
          fn: 'isBalanced',
          desc: 'checks whether every bracket in a string closes correctly. It must handle `()`, `[]`, and `{}`, ignore all other characters, and reject wrong-order, unopened, and unclosed brackets. Examples: `"([{}])"` → `true`, `"(]"` → `false`, `"(("` → `false`, `"a(b)c"` → `true`. Signature: `isBalanced(s: string): boolean`',
          cases: [
            { args: ['([{}])'], expect: true },
            { args: ['(]'], expect: false },
            { args: ['(('], expect: false },
            { args: ['a(b)c'], expect: true },
            { args: [')('], expect: false },
            { args: [''], expect: true },
          ],
          starter: 'export function isBalanced(s: string): boolean {\n  // use an array as a stack of expected closers\n}\n',
          sol: code`
            export function isBalanced(s: string): boolean {
              const closerFor: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
              const expected: string[] = [];
              for (const ch of s) {
                if (closerFor[ch]) {
                  expected.push(closerFor[ch]);
                } else if (ch === ')' || ch === ']' || ch === '}') {
                  if (expected.pop() !== ch) return false;
                }
              }
              return expected.length === 0;
            }
          `,
          nudge: "Every closing bracket must match the most recent unmatched opening bracket.",
          hint: 'On an opener, push the MATCHING closer. On a closer, pop and compare — any mismatch (or empty stack) fails. At the end the stack must be empty.',
          why: 'Pushing the *expected closer* (rather than the opener) makes the check on close a single equality. The three failure modes map to three spots: wrong-order fails the pop-compare, a stray closer pops from an empty stack (`undefined !== ch`), and unclosed openers leave the stack non-empty at the end.',
        },
        {
          slug: 'eval-rpn',
          fn: 'evalRPN',
          desc: 'evaluates a Reverse Polish Notation expression given as an array of tokens, supporting `+`, `-`, `*`. Numbers are numeric strings. Example: `["2", "3", "+", "4", "*"]` → `(2 + 3) * 4` → `20`. For `-`, the top of the stack is the RIGHT operand: `["5", "2", "-"]` → `3`. Signature: `evalRPN(tokens: string[]): number`',
          cases: [
            { args: [['2', '3', '+', '4', '*']], expect: 20 },
            { args: [['5', '2', '-']], expect: 3 },
            { args: [['7']], expect: 7 },
            { args: [['2', '3', '*', '1', '+']], expect: 7 },
          ],
          starter: 'export function evalRPN(tokens: string[]): number {\n  // stack of numbers; operators pop two and push one\n}\n',
          sol: code`
            export function evalRPN(tokens: string[]): number {
              const stack: number[] = [];
              for (const tok of tokens) {
                if (tok === '+' || tok === '-' || tok === '*') {
                  const b = stack.pop() as number;
                  const a = stack.pop() as number;
                  if (tok === '+') stack.push(a + b);
                  else if (tok === '-') stack.push(a - b);
                  else stack.push(a * b);
                } else {
                  stack.push(Number(tok));
                }
              }
              return stack.pop() as number;
            }
          `,
          nudge: "Numbers go on a stack; an operator takes the top two values and pushes the result.",
          hint: 'The FIRST pop is the right operand, the SECOND is the left — order matters for subtraction.',
          why: 'RPN needs no parentheses because the stack encodes precedence: operands wait on the stack until an operator consumes the top two. The subtle point the test pins down: pops come off in reverse, so for "5 2 -" you pop 2 (right) then 5 (left) and compute 5 − 2.',
        },
        {
          slug: 'rotate-queue',
          fn: 'rotate',
          desc: 'rotates an array left by `n` positions using queue operations (remove from the front, add to the back), without mutating the input. `rotate([1, 2, 3, 4], 1)` → `[2, 3, 4, 1]`. `n` may exceed the length (wrap with modulo); an empty array returns empty. Signature: `rotate<T>(arr: T[], n: number): T[]`',
          cases: [
            { args: [[1, 2, 3, 4], 1], expect: [2, 3, 4, 1] },
            { args: [[1, 2, 3, 4], 5], expect: [2, 3, 4, 1] },
            { args: [[1, 2], 0], expect: [1, 2] },
            { args: [[], 3], expect: [] },
          ],
          starter: 'export function rotate<T>(arr: T[], n: number): T[] {\n  // copy, then shift-and-push n times (mod length)\n}\n',
          sol: code`
            export function rotate<T>(arr: T[], n: number): T[] {
              if (arr.length === 0) return [];
              const queue = [...arr];
              const steps = n % arr.length;
              for (let i = 0; i < steps; i++) {
                queue.push(queue.shift() as T);
              }
              return queue;
            }
          `,
          nudge: "Rotating by the array length brings it back to where it started.",
          hint: 'Each step: shift the front off and push it onto the back. Reduce n with % arr.length first.',
          why: 'Treating the copy as a queue makes rotation mechanical: front-to-back, n times. The modulo guard does double duty — it avoids useless full cycles AND prevents the empty-array division-by-zero style bug (guarded separately since `n % 0` is NaN).',
        },
        {
          slug: 'take-turns',
          fn: 'takeTurns',
          desc: 'simulates round-robin scheduling: given player names and a total number of turns, returns who acts on each turn, cycling through the names in order. `takeTurns(["a", "b"], 5)` → `["a", "b", "a", "b", "a"]`. Empty names → empty result. Signature: `takeTurns(names: string[], turns: number): string[]`',
          cases: [
            { args: [['a', 'b'], 5], expect: ['a', 'b', 'a', 'b', 'a'] },
            { args: [['x', 'y', 'z'], 3], expect: ['x', 'y', 'z'] },
            { args: [[], 4], expect: [] },
            { args: [['solo'], 3], expect: ['solo', 'solo', 'solo'] },
          ],
          starter: 'export function takeTurns(names: string[], turns: number): string[] {\n  // your code here\n}\n',
          sol: code`
            export function takeTurns(names: string[], turns: number): string[] {
              if (names.length === 0) return [];
              const out: string[] = [];
              for (let i = 0; i < turns; i++) {
                out.push(names[i % names.length]);
              }
              return out;
            }
          `,
          nudge: "Turn i goes to the player at position i modulo the number of players.",
          hint: 'Index with i % names.length — or literally rotate a queue each turn.',
          why: 'Round-robin is "dequeue, use, enqueue again" — and `i % length` is that queue compressed into arithmetic. Both implementations pass; the modulo version is O(1) per turn and shows how a data-structure idea can collapse into an index formula once you see the cycle.',
        },
        {
          slug: 'stack-ops',
          fn: 'stackOps',
          desc: "replays a list of textual stack operations and returns what each `'pop'` produced. Ops: `'push:<number>'` pushes the number; `'pop'` pops and RECORDS the value (record `null` if the stack is empty). Example: `stackOps(['push:1', 'push:2', 'pop', 'pop', 'pop'])` → `[2, 1, null]`. Signature: `stackOps(ops: string[]): (number | null)[]`",
          cases: [
            { args: [['push:1', 'push:2', 'pop', 'pop', 'pop']], expect: [2, 1, null] },
            { args: [['pop']], expect: [null] },
            { args: [['push:5', 'push:7']], expect: [] },
          ],
          starter: 'export function stackOps(ops: string[]): (number | null)[] {\n  // parse each op; only pops append to the result\n}\n',
          sol: code`
            export function stackOps(ops: string[]): (number | null)[] {
              const stack: number[] = [];
              const results: (number | null)[] = [];
              for (const op of ops) {
                if (op === 'pop') {
                  results.push(stack.length ? (stack.pop() as number) : null);
                } else if (op.startsWith('push:')) {
                  stack.push(Number(op.slice(5)));
                }
              }
              return results;
            }
          `,
          nudge: "Replay the operations in order; each pop records the value it removed, or null.",
          hint: "startsWith('push:') + slice(5) + Number parses the pushes; pop records the value OR null.",
          why: 'Replaying an operation log against a structure and recording the observable outputs is exactly how property-based and model-based tests exercise real data structures. Parsing `push:5` with slice is deliberately simple — the structure, not the parsing, is the point.',
        },
        {
          slug: 'dedupe-keep-first',
          fn: 'dedupeKeepFirst',
          desc: 'removes duplicate values from an array, keeping the FIRST occurrence of each and preserving order (use a Set to track seen values): `dedupeKeepFirst([3, 1, 3, 2, 1])` → `[3, 1, 2]`. Signature: `dedupeKeepFirst<T>(arr: T[]): T[]`',
          cases: [
            { args: [[3, 1, 3, 2, 1]], expect: [3, 1, 2] },
            { args: [['a', 'a', 'a']], expect: ['a'] },
            { args: [[]], expect: [] },
          ],
          starter: 'export function dedupeKeepFirst<T>(arr: T[]): T[] {\n  // your code here\n}\n',
          sol: code`
            export function dedupeKeepFirst<T>(arr: T[]): T[] {
              const seen = new Set<T>();
              const out: T[] = [];
              for (const item of arr) {
                if (!seen.has(item)) {
                  seen.add(item);
                  out.push(item);
                }
              }
              return out;
            }
          `,
          nudge: "Skip a value when it has already been kept once.",
          hint: 'A Set remembers what you have pushed; only unseen items pass through.',
          why: 'The Set is the third core structure of this lesson (after stack and queue): constant-time membership. `[...new Set(arr)]` is the famous one-liner and also keeps first occurrences — but the explicit loop version is the one you can extend (e.g. into uniqueBy from the previous lesson).',
        },
        {
          slug: 'next-in-cycle',
          fn: 'nextInCycle',
          desc: 'returns the element AFTER `current` in the array, wrapping from the last back to the first. If `current` is not present (or the array is empty) return `null`. `nextInCycle(["red", "green", "yellow"], "yellow")` → `"red"`. Signature: `nextInCycle<T>(items: T[], current: T): T | null`',
          cases: [
            { args: [['red', 'green', 'yellow'], 'green'], expect: 'yellow' },
            { args: [['red', 'green', 'yellow'], 'yellow'], expect: 'red' },
            { args: [['red'], 'red'], expect: 'red' },
            { args: [['a', 'b'], 'z'], expect: null },
          ],
          starter: 'export function nextInCycle<T>(items: T[], current: T): T | null {\n  // indexOf, then wrap with modulo\n}\n',
          sol: code`
            export function nextInCycle<T>(items: T[], current: T): T | null {
              const i = items.indexOf(current);
              if (i === -1) return null;
              return items[(i + 1) % items.length];
            }
          `,
          nudge: "Find where current is, then step one forward, wrapping at the end.",
          hint: '(index + 1) % length wraps the last index to 0. Handle indexOf returning -1 first.',
          why: 'This generalizes the traffic-light machine you will meet in the next lesson: any array becomes a cyclic state machine via `(i + 1) % length`. The −1 guard matters because indexOf’s "not found" is an integer, not an error — unguarded, `items[0]` would be silently returned for garbage input.',
        },
        {
          slug: 'queue-ops',
          fn: 'queueOps',
          desc: "replays textual queue operations: `'enq:<word>'` enqueues the word, `'deq'` dequeues and records the value (or `null` when empty). Example: `queueOps(['enq:a', 'enq:b', 'deq', 'deq', 'deq'])` → `['a', 'b', null]`. Signature: `queueOps(ops: string[]): (string | null)[]`",
          cases: [
            { args: [['enq:a', 'enq:b', 'deq', 'deq', 'deq']], expect: ['a', 'b', null] },
            { args: [['deq', 'enq:x', 'deq']], expect: [null, 'x'] },
            { args: [[]], expect: [] },
          ],
          starter: 'export function queueOps(ops: string[]): (string | null)[] {\n  // your code here\n}\n',
          sol: code`
            export function queueOps(ops: string[]): (string | null)[] {
              const queue: string[] = [];
              const results: (string | null)[] = [];
              for (const op of ops) {
                if (op === 'deq') {
                  results.push(queue.length ? (queue.shift() as string) : null);
                } else if (op.startsWith('enq:')) {
                  queue.push(op.slice(4));
                }
              }
              return results;
            }
          `,
          hint: 'Mirror of stackOps: push + shift instead of push + pop.',
          why: 'Put stackOps and queueOps side by side: the code differs by ONE method call (shift vs pop), and the observable outputs differ completely — [a, b] vs [2, 1]. That is the cleanest demonstration that the removal end, not the storage, defines the structure.',
        },
        {
          slug: 'josephus',
          fn: 'josephus',
          desc: 'solves the Josephus problem with a queue: `n` people stand in a circle numbered 1..n; counting from person 1, every `k`-th person is eliminated until one remains. Return the survivor’s number. `josephus(5, 2)` → `3` (eliminated in order: 2, 4, 1, 5). Simulate with an array used as a queue: rotate k−1 times (shift→push), then shift to eliminate. Signature: `josephus(n: number, k: number): number`',
          cases: [
            { args: [5, 2], expect: 3 },
            { args: [7, 3], expect: 4 },
            { args: [1, 1], expect: 1 },
            { args: [6, 1], expect: 6 },
          ],
          starter: 'export function josephus(n: number, k: number): number {\n  // build [1..n]; while more than one remains: rotate k-1, then eliminate the front\n}\n',
          sol: code`
            export function josephus(n: number, k: number): number {
              const queue: number[] = [];
              for (let i = 1; i <= n; i++) queue.push(i);
              while (queue.length > 1) {
                for (let i = 0; i < k - 1; i++) {
                  queue.push(queue.shift() as number);
                }
                queue.shift();
              }
              return queue[0];
            }
          `,
          nudge: "Model the circle as a queue: people move from the front to the back until the k-th one leaves.",
          hint: 'Skipping a person = moving them from the front to the back. The k-th shift is the elimination (no push).',
          why: 'The circle is a queue biting its own tail: "skip" is shift-then-push (the person survives, rejoining at the back), "eliminate" is a shift with no push. The k=1 case is a nice sanity check — everyone at the front dies in order, so the last-numbered person survives. A famous puzzle, solved by choosing the right structure instead of clever math.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          language: 'ts',
          starter: p.starter,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'min-stack-challenge',
      title: 'Challenge: createMinStack',
      language: 'ts',
      prompt:
        'Export `createMinStack()` — a stack of numbers that can also report its minimum in O(1): `push(n: number): void`, `pop(): number | null`, `min(): number | null` (the smallest value currently on the stack, `null` when empty). `min()` must stay correct as values are pushed AND popped — recomputing by scanning is the easy way, but the classic solution keeps a second "min stack" alongside the main one.',
      difficulty: 3,
      starter: code`
        export function createMinStack() {
          // hint: two parallel stacks — values, and the min "so far" at each depth
        }
      `,
      solution: code`
        export function createMinStack() {
          const values: number[] = [];
          const mins: number[] = [];
          return {
            push(n: number): void {
              values.push(n);
              const currentMin = mins.length ? mins[mins.length - 1] : Infinity;
              mins.push(Math.min(n, currentMin));
            },
            pop(): number | null {
              if (!values.length) return null;
              mins.pop();
              return values.pop() as number;
            },
            min(): number | null {
              return mins.length ? mins[mins.length - 1] : null;
            },
          };
        }
      `,
      tests: [
        { name: 'min tracks pushes', code: "assert.equal(typeof mod.createMinStack, 'function', 'export createMinStack'); const s = mod.createMinStack(); s.push(5); s.push(2); s.push(8); assert.equal(s.min(), 2);" },
        { name: 'min recovers after popping the minimum', code: 'const s = mod.createMinStack(); s.push(5); s.push(2); s.push(8); s.pop(); s.pop(); assert.equal(s.min(), 5);' },
        { name: 'pop returns values LIFO', code: 'const s = mod.createMinStack(); s.push(1); s.push(2); assert.equal(s.pop(), 2); assert.equal(s.pop(), 1); assert.equal(s.pop(), null);' },
        { name: 'empty min is null', code: 'const s = mod.createMinStack(); assert.equal(s.min(), null);' },
        { name: 'duplicated minimums survive one pop', code: 'const s = mod.createMinStack(); s.push(3); s.push(3); s.pop(); assert.equal(s.min(), 3);' },
      ],
      hints: [
        'Keep a second stack where each entry is "the minimum of everything at or below this depth".',
        'On push: push Math.min(n, top of min stack). On pop: pop BOTH stacks.',
        'That way popping automatically "rewinds" the minimum to what it was before.',
      ],
      explanation:
        'The parallel min-stack records, at every depth, the minimum of the stack *up to that point*. Pushing computes the new running min in O(1); popping discards exactly one history entry, so the previous minimum reappears without any rescan. It is a beautiful example of trading a little memory for a lot of time — and of closure state holding two structures that must stay in lock-step, which only works because no outsider can touch either.',
    }),
  ]
);

// ---------- Lesson: built-in-utility-types ----------

const utilityTypesLesson = lesson(
  'built-in-utility-types',
  'Built-in Utility Types',
  `
## Types that compute other types

TypeScript ships a toolbox of **utility types** — type-level functions that transform existing types instead of forcing you to retype them:

\`\`\`ts
type User = { id: number; name: string; email: string };

type UserPatch   = Partial<User>;          // every property optional
type UserPreview = Pick<User, 'id' | 'name'>;   // only those two
type SafeUser    = Omit<User, 'email'>;    // everything BUT email
type RoleMap     = Record<string, User>;   // string keys → User values
type FrozenUser  = Readonly<User>;         // assignment to props is an error
\`\`\`

Line by line: \`Partial\` rewrites each property as optional (\`id?: number; ...\`) — the natural type for a PATCH body. \`Pick\` keeps a listed subset; \`Omit\` removes one — two spellings of "a narrower view of User". \`Record<K, V>\` builds an object type from a key type and value type — the type of lookup tables. \`Readonly\` makes each property \`readonly\` **at compile time only**: it is erased at runtime, which is why \`Object.freeze\` exists separately.

### The runtime halves

The types describe shapes; this lesson also builds the matching *runtime* functions — \`pick(obj, keys)\`, \`omit(obj, keys)\`, \`fillDefaults(partial, defaults)\` — because a type cannot copy an object for you. Knowing both halves, and which half does what, is the real skill.

### Common mistakes

- Expecting \`Readonly<T>\` to stop mutation at runtime — it only stops *compilation* of mutating code.
- \`Partial\` on nested objects: it is shallow. \`Partial<{ a: { b: number } }>\` makes \`a\` optional, not \`b\`.
`,
  [
    quiz({
      slug: 'quiz-partial',
      prompt: 'Given `type User = { id: number; name: string }`, what is `Partial<User>`?',
      options: [
        '`{ id?: number; name?: string }`',
        '`{ id: number | null; name: string | null }`',
        '`{}`',
        'A runtime function that clones part of a user',
      ],
      answer: 0,
      explanation:
        'Partial maps every property to an optional one — present-or-absent, which is different from present-but-null. It is pure type arithmetic: nothing exists at runtime. The classic use is PATCH endpoints and options objects.',
    }),
    quiz({
      slug: 'quiz-pick-omit',
      prompt: "With `type User = { id: number; name: string; email: string }`, which two types are identical?",
      options: [
        "`Pick<User, 'id' | 'name'>` and `Omit<User, 'email'>`",
        "`Pick<User, 'id'>` and `Omit<User, 'id'>`, since both name the id",
        "`Pick<User, 'email'>` and `Partial<User>`",
        'None — Pick and Omit can never coincide',
      ],
      answer: 0,
      explanation:
        'Picking id and name keeps exactly what omitting email keeps — they describe the same two-property shape from opposite directions. Prefer whichever names the *intent*: Omit for "all but the secret field", Pick for "just these columns".',
    }),
    quiz({
      slug: 'quiz-record',
      prompt: 'What does `Record<string, number>` describe?',
      options: [
        'A tuple of a string and a number',
        'An object with any string keys where every value is a number',
        'An array of `{ key, value }` entries, one for each string key',
        'A Map instance',
      ],
      answer: 1,
      explanation:
        'Record<K, V> is the type of lookup tables: keys drawn from K, values all V. With a literal-union key — `Record<"low" | "high", number>` — it additionally requires EVERY listed key to be present, handy for exhaustive config objects.',
    }),
    quiz({
      slug: 'quiz-readonly',
      prompt: 'After `const u: Readonly<{ n: number }> = { n: 1 }`, what does `u.n = 2` do?',
      options: [
        'Throws a TypeError at runtime',
        'Fails to compile; but the same line in plain JS at runtime would succeed',
        'Silently does nothing',
        'Works — Readonly only affects methods, so assigning a data property is still allowed',
      ],
      answer: 1,
      explanation:
        'Readonly is compile-time-only: the assignment is rejected by tsc, but the emitted JavaScript object is an ordinary mutable object. Runtime immutability requires `Object.freeze` — which is exactly why this lesson implements a freeze helper too.',
    }),
    quiz({
      slug: 'quiz-required',
      prompt: 'Which utility type reverses `Partial` — turning `{ id?: number; name?: string }` back into `{ id: number; name: string }`?',
      options: ['`Readonly<T>`', '`Required<T>`', '`NonNullable<T>`', '`Pick<T, keyof T>`'],
      answer: 1,
      explanation:
        'Required strips the `?` from every property. (NonNullable removes null/undefined from a *union*, a different job; Pick<T, keyof T> reproduces T unchanged.) Typical use: after applying defaults, the config object really does have every field — Required<Config> states that.',
    }),
    quiz({
      slug: 'quiz-shallow',
      prompt: 'Is `Partial<{ server: { port: number } }>` allowed to be `{ server: {} }`?',
      options: [
        'Yes — Partial recurses into nested objects, so `server` may also be an empty object here',
        'No — Partial is shallow: `server` may be absent, but if present it needs a full object',
        'Yes, but only with strictNullChecks off',
        'No — Partial rejects nested objects entirely',
      ],
      answer: 1,
      explanation:
        'Partial only rewrites the top level: `server` becomes optional, but its type is untouched, so a present `server` must still carry `port`. Deep-partial requires a recursive mapped type (or a library) — the same shallow/deep distinction you will meet again in deep-merge.',
    }),
    outputEx({
      slug: 'output-pick-runtime',
      language: 'ts',
      code: code`
        function pick<T extends object, K extends keyof T>(obj: T, keys: K[]): Pick<T, K> {
          const out = {} as Pick<T, K>;
          for (const key of keys) {
            out[key] = obj[key];
          }
          return out;
        }
        const user = { id: 1, name: 'Ada', email: 'ada@x.io' };
        const preview = pick(user, ['id', 'name']);
        console.log(JSON.stringify(preview));
        console.log('email' in preview);
        console.log(user.email);
      `,
      difficulty: 2,
      hints: ['pick copies listed keys into a NEW object; the original is untouched.'],
      explanation:
        'The new object gets only id and name, so the JSON shows exactly those, `"email" in preview` is false, and the source object still has its email. The return type `Pick<T, K>` is the compile-time mirror of what the loop does at runtime.',
    }),
    ...variants(
      [
        {
          slug: 'impl-pick',
          fn: 'pick',
          desc: 'copies only the listed keys into a new object — the runtime half of `Pick`. Keys not present on the object are skipped. Signature: `pick<T extends object, K extends keyof T>(obj: T, keys: K[]): Pick<T, K>`',
          cases: [
            { args: [{ id: 1, name: 'Ada', email: 'a@x.io' }, ['id', 'name']], expect: { id: 1, name: 'Ada' } },
            { args: [{ a: 1, b: 2 }, []], expect: {} },
            { args: [{ a: 1 }, ['a', 'zzz']], expect: { a: 1 } },
          ],
          starter: 'export function pick<T extends object, K extends keyof T>(obj: T, keys: K[]): Pick<T, K> {\n  // your code here\n}\n',
          sol: code`
            export function pick<T extends object, K extends keyof T>(obj: T, keys: K[]): Pick<T, K> {
              const out = {} as Pick<T, K>;
              for (const key of keys) {
                if (Object.hasOwn(obj, key as string)) {
                  out[key] = obj[key];
                }
              }
              return out;
            }
          `,
          nudge: "Start with an empty object and copy only the requested keys that the object has.",
          hint: 'Start from {}, copy each requested key that actually exists.',
          why: 'Iterating the *keys* argument (not the object) means the output has at most the requested properties, and the `hasOwn` guard keeps phantom keys from materializing as undefined-valued properties — which would change `"zzz" in result` and JSON output.',
        },
        {
          slug: 'impl-omit',
          fn: 'omit',
          desc: 'copies every property EXCEPT the listed keys into a new object — the runtime half of `Omit`. Signature: `omit<T extends object>(obj: T, keys: string[]): Partial<T>`',
          cases: [
            { args: [{ id: 1, name: 'Ada', email: 'a@x.io' }, ['email']], expect: { id: 1, name: 'Ada' } },
            { args: [{ a: 1, b: 2 }, ['a', 'b']], expect: {} },
            { args: [{ a: 1 }, []], expect: { a: 1 } },
          ],
          starter: 'export function omit<T extends object>(obj: T, keys: string[]): Partial<T> {\n  // your code here\n}\n',
          sol: code`
            export function omit<T extends object>(obj: T, keys: string[]): Partial<T> {
              const exclude = new Set(keys);
              const out: Record<string, unknown> = {};
              for (const key of Object.keys(obj)) {
                if (!exclude.has(key)) {
                  out[key] = (obj as Record<string, unknown>)[key];
                }
              }
              return out as Partial<T>;
            }
          `,
          nudge: "Copy every key of the object except the ones listed.",
          hint: 'Iterate the OBJECT keys this time, skipping the excluded set.',
          why: 'omit inverts pick: you walk the object and skip the listed keys. Loading the exclusions into a Set makes each membership test O(1) — with an array you would re-scan `keys` for every property. This is the function that strips password_hash before a row leaves your API.',
        },
        {
          slug: 'fill-defaults',
          fn: 'fillDefaults',
          desc: 'merges a partial options object over a defaults object, returning a complete new object — the runtime companion of `Partial`: `fillDefaults({ port: 3000 }, { port: 80, host: "localhost" })` → `{ port: 3000, host: "localhost" }`. Signature: `fillDefaults<T extends object>(partial: Partial<T>, defaults: T): T`',
          cases: [
            { args: [{ port: 3000 }, { port: 80, host: 'localhost' }], expect: { port: 3000, host: 'localhost' } },
            { args: [{}, { retries: 3 }], expect: { retries: 3 } },
            { args: [{ a: 2, b: 2 }, { a: 1, b: 1 }], expect: { a: 2, b: 2 } },
          ],
          starter: 'export function fillDefaults<T extends object>(partial: Partial<T>, defaults: T): T {\n  // your code here\n}\n',
          sol: 'export function fillDefaults<T extends object>(partial: Partial<T>, defaults: T): T {\n  return { ...defaults, ...partial };\n}',
          nudge: "Start from the defaults and let the partial options override them.",
          hint: 'Object spread: later spreads win. Which one must come second?',
          why: 'Spread order encodes precedence: defaults first, caller overrides second. The signature tells the whole story — a Partial<T> plus a full T yields a full T — and the compiler would catch swapping the arguments because the return would no longer be provably complete.',
        },
        {
          slug: 'make-record',
          fn: 'makeRecord',
          desc: 'builds a `Record` from keys, all mapped to the same initial value: `makeRecord(["a", "b"], 0)` → `{ a: 0, b: 0 }`. Signature: `makeRecord<V>(keys: string[], value: V): Record<string, V>`',
          cases: [
            { args: [['a', 'b'], 0], expect: { a: 0, b: 0 } },
            { args: [[], 'x'], expect: {} },
            { args: [['one'], true], expect: { one: true } },
          ],
          starter: 'export function makeRecord<V>(keys: string[], value: V): Record<string, V> {\n  // your code here\n}\n',
          sol: code`
            export function makeRecord<V>(keys: string[], value: V): Record<string, V> {
              const out: Record<string, V> = {};
              for (const key of keys) {
                out[key] = value;
              }
              return out;
            }
          `,
          nudge: "Every key in the list maps to the same initial value.",
          hint: 'Loop the keys, assign the value under each.',
          why: 'This is the initializer for counters, flag maps, and vote tallies — start every key at a known value, then update. Note the same caveat as repeatValue: with an object value, every key shares one reference.',
        },
        {
          slug: 'to-record',
          fn: 'toRecord',
          desc: 'converts an array of `[key, value]` pairs into an object (later pairs overwrite earlier ones): `toRecord([["a", 1], ["b", 2], ["a", 3]])` → `{ a: 3, b: 2 }`. Signature: `toRecord<V>(pairs: [string, V][]): Record<string, V>`',
          cases: [
            { args: [[['a', 1], ['b', 2], ['a', 3]]], expect: { a: 3, b: 2 } },
            { args: [[]], expect: {} },
            { args: [[['k', null]]], expect: { k: null } },
          ],
          starter: 'export function toRecord<V>(pairs: [string, V][]): Record<string, V> {\n  // your code here\n}\n',
          sol: code`
            export function toRecord<V>(pairs: [string, V][]): Record<string, V> {
              const out: Record<string, V> = {};
              for (const [key, value] of pairs) {
                out[key] = value;
              }
              return out;
            }
          `,
          nudge: "Each pair becomes one property; a repeated key keeps the last value.",
          hint: 'Destructure each pair in the for...of head: for (const [key, value] of pairs).',
          why: 'This is `Object.fromEntries` by hand. Last-one-wins falls out of plain assignment — each later pair simply overwrites. Tuple destructuring in the loop head keeps the body a single line.',
        },
        {
          slug: 'invert-record',
          fn: 'invertRecord',
          desc: 'swaps keys and values of a string→string record: `invertRecord({ a: "1", b: "2" })` → `{ "1": "a", "2": "b" }` (later entries win on duplicate values). Signature: `invertRecord(rec: Record<string, string>): Record<string, string>`',
          cases: [
            { args: [{ a: '1', b: '2' }], expect: { 1: 'a', 2: 'b' } },
            { args: [{}], expect: {} },
            { args: [{ x: 'same', y: 'same' }], expect: { same: 'y' } },
          ],
          starter: 'export function invertRecord(rec: Record<string, string>): Record<string, string> {\n  // your code here\n}\n',
          sol: code`
            export function invertRecord(rec: Record<string, string>): Record<string, string> {
              const out: Record<string, string> = {};
              for (const key of Object.keys(rec)) {
                out[rec[key]] = key;
              }
              return out;
            }
          `,
          nudge: "Each value becomes a key and each key becomes its value.",
          hint: 'For each key, assign out[value] = key.',
          why: 'Inversion turns a name→id map into an id→name map — constant work in API code. The duplicate-value case is the lurking bug: two keys sharing a value cannot both survive, so the spec (and test) pin down that the later one wins rather than leaving it to chance.',
        },
        {
          slug: 'record-from-items',
          fn: 'indexBy',
          desc: 'indexes an array of objects by one of their properties: `indexBy([{ id: "u1", n: 1 }, { id: "u2", n: 2 }], "id")` → `{ u1: { id: "u1", n: 1 }, u2: { id: "u2", n: 2 } }` (later items win on duplicate keys). Signature: `indexBy<T, K extends keyof T>(items: T[], key: K): Record<string, T>`',
          cases: [
            { args: [[{ id: 'u1', n: 1 }, { id: 'u2', n: 2 }], 'id'], expect: { u1: { id: 'u1', n: 1 }, u2: { id: 'u2', n: 2 } } },
            { args: [[], 'id'], expect: {} },
            { args: [[{ k: 'a', v: 1 }, { k: 'a', v: 2 }], 'k'], expect: { a: { k: 'a', v: 2 } } },
          ],
          starter: 'export function indexBy<T, K extends keyof T>(items: T[], key: K): Record<string, T> {\n  // your code here\n}\n',
          sol: code`
            export function indexBy<T, K extends keyof T>(items: T[], key: K): Record<string, T> {
              const out: Record<string, T> = {};
              for (const item of items) {
                out[String(item[key])] = item;
              }
              return out;
            }
          `,
          hint: 'Each item is stored WHOLE, keyed by String(item[key]).',
          why: 'indexBy converts O(n) array searches into O(1) lookups — fetch a list once, index it, then resolve ids instantly. It differs from groupBy in storing one item per key (last wins) instead of an array; choosing between them is choosing a uniqueness assumption.',
        },
        {
          slug: 'changed-keys',
          fn: 'changedKeys',
          desc: 'compares two objects of the same shape and returns the sorted list of keys whose values differ (strict equality): `changedKeys({ a: 1, b: 2 }, { a: 1, b: 3 })` → `["b"]`. Signature: `changedKeys<T extends object>(before: T, after: T): string[]`',
          cases: [
            { args: [{ a: 1, b: 2 }, { a: 1, b: 3 }], expect: ['b'] },
            { args: [{ a: 1 }, { a: 1 }], expect: [] },
            { args: [{ x: 'p', y: 'q', z: 'r' }, { x: 'P', y: 'q', z: 'R' }], expect: ['x', 'z'] },
          ],
          starter: 'export function changedKeys<T extends object>(before: T, after: T): string[] {\n  // your code here\n}\n',
          sol: code`
            export function changedKeys<T extends object>(before: T, after: T): string[] {
              const out: string[] = [];
              for (const key of Object.keys(before)) {
                const b = (before as Record<string, unknown>)[key];
                const a = (after as Record<string, unknown>)[key];
                if (b !== a) out.push(key);
              }
              return out.sort();
            }
          `,
          nudge: "Collect the keys where a and b hold different values, then sort them.",
          hint: 'Walk the keys of one object (same shape, so either works), compare, collect, sort.',
          why: 'Diffing objects of a shared type is how audit logs and dirty-checking work: the shared `T` guarantees both sides have the same keys, so one key walk suffices. Sorting the result makes the output deterministic — important for tests and for stable log lines.',
        },
        {
          slug: 'entries-of',
          fn: 'entriesOf',
          desc: 'converts a record into an array of `[key, value]` pairs in key order (the inverse of toRecord — `Object.entries` by hand or by call): `entriesOf({ a: 1, b: 2 })` → `[["a", 1], ["b", 2]]`. Signature: `entriesOf<V>(rec: Record<string, V>): [string, V][]`',
          cases: [
            { args: [{ a: 1, b: 2 }], expect: [['a', 1], ['b', 2]] },
            { args: [{}], expect: [] },
            { args: [{ only: 'x' }], expect: [['only', 'x']] },
          ],
          starter: 'export function entriesOf<V>(rec: Record<string, V>): [string, V][] {\n  // your code here\n}\n',
          sol: code`
            export function entriesOf<V>(rec: Record<string, V>): [string, V][] {
              const out: [string, V][] = [];
              for (const key of Object.keys(rec)) {
                out.push([key, rec[key]]);
              }
              return out;
            }
          `,
          nudge: "Each key becomes a [key, value] pair, in the order of the keys.",
          hint: 'Object.entries(rec) is the built-in; building it with a loop over Object.keys also passes.',
          why: 'Records are great for lookup but arrays are what map/filter/sort speak — entriesOf and toRecord are the two directions of that bridge. The tuple type `[string, V][]` is more precise than `(string | V)[][]`, which is what you would get without the annotation.',
        },
        {
          slug: 'merge-all',
          fn: 'mergeAll',
          desc: 'shallow-merges an array of partial records left to right (later records win): `mergeAll([{ a: 1 }, { b: 2 }, { a: 9 }])` → `{ a: 9, b: 2 }`. Empty array → `{}`. Signature: `mergeAll<V>(records: Record<string, V>[]): Record<string, V>`',
          cases: [
            { args: [[{ a: 1 }, { b: 2 }, { a: 9 }]], expect: { a: 9, b: 2 } },
            { args: [[]], expect: {} },
            { args: [[{ x: 1 }]], expect: { x: 1 } },
          ],
          starter: 'export function mergeAll<V>(records: Record<string, V>[]): Record<string, V> {\n  // your code here\n}\n',
          sol: code`
            export function mergeAll<V>(records: Record<string, V>[]): Record<string, V> {
              const out: Record<string, V> = {};
              for (const rec of records) {
                Object.assign(out, rec);
              }
              return out;
            }
          `,
          nudge: "Merge the records one after another, so later ones win.",
          hint: 'Fold Object.assign (or spread) over the list into one accumulator.',
          why: 'fillDefaults merged exactly two layers; mergeAll generalizes to N — the shape of layered configuration (defaults, then file, then env, then CLI flags). Iterating left to right with Object.assign means each later record overwrites earlier keys: precedence by position, stated in one loop.',
        },
        {
          slug: 'has-all-keys',
          fn: 'hasAllKeys',
          desc: 'reports whether an object has ALL the listed keys as own properties — a boolean precheck before treating a Partial as complete: `hasAllKeys({ a: 1, b: 2 }, ["a", "b"])` → `true`. Signature: `hasAllKeys(obj: object, keys: string[]): boolean`',
          cases: [
            { args: [{ a: 1, b: 2 }, ['a', 'b']], expect: true },
            { args: [{ a: 1 }, ['a', 'b']], expect: false },
            { args: [{ a: 1 }, []], expect: true },
          ],
          starter: 'export function hasAllKeys(obj: object, keys: string[]): boolean {\n  // your code here\n}\n',
          sol: 'export function hasAllKeys(obj: object, keys: string[]): boolean {\n  return keys.every((key) => Object.hasOwn(obj, key));\n}',
          nudge: "Every listed key must be an own property of the object.",
          hint: 'keys.every with Object.hasOwn.',
          why: 'This is the runtime question behind the `Required<T>` type: "is this Partial actually complete?" `every` on an empty list is true — zero requirements are trivially satisfied — which is why the third case passes. Pair it with fillDefaults: after defaults are applied, hasAllKeys should always say yes.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          language: 'ts',
          starter: p.starter,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'map-values',
      title: 'mapValues',
      language: 'ts',
      prompt:
        'Export `mapValues<V, U>(rec: Record<string, V>, fn: (value: V, key: string) => U): Record<string, U>` — transforms every value of a record while keeping its keys: `mapValues({ a: 1, b: 2 }, v => v * 10)` → `{ a: 10, b: 20 }`. The callback also receives the key.',
      difficulty: 2,
      starter: 'export function mapValues<V, U>(rec: Record<string, V>, fn: (value: V, key: string) => U): Record<string, U> {\n  // your code here\n}\n',
      solution: code`
        export function mapValues<V, U>(rec: Record<string, V>, fn: (value: V, key: string) => U): Record<string, U> {
          const out: Record<string, U> = {};
          for (const key of Object.keys(rec)) {
            out[key] = fn(rec[key], key);
          }
          return out;
        }
      `,
      tests: [
        { name: 'multiplies values', code: "assert.equal(typeof mod.mapValues, 'function', 'export mapValues'); assert.deepStrictEqual(mod.mapValues({ a: 1, b: 2 }, (v) => v * 10), { a: 10, b: 20 });" },
        { name: 'can change the value type', code: "assert.deepStrictEqual(mod.mapValues({ x: 2 }, (v) => 'n' + v), { x: 'n2' });" },
        { name: 'callback receives the key', code: "assert.deepStrictEqual(mod.mapValues({ a: 1 }, (v, k) => k + v), { a: 'a1' });" },
        { name: 'does not mutate the input', code: 'const src = { a: 1 }; mod.mapValues(src, (v) => v + 1); assert.deepStrictEqual(src, { a: 1 });' },
      ],
      hints: ["Build a new record with the same keys and fn applied to each value.", 'Same shape as mapArray, but iterating Object.keys and writing into a fresh record.'],
      explanation:
        'mapValues is map for records: keys pass through, values transform, and the second type parameter `U` lets the value type change (numbers → labels here). Building into a fresh object keeps it pure — the no-mutation test would catch an in-place version.',
    }),
    codeEx({
      slug: 'freeze-copy',
      title: 'freezeCopy',
      language: 'ts',
      prompt:
        'Export `freezeCopy<T extends object>(obj: T): Readonly<T>` that returns a **frozen shallow copy** of the object (the original must remain unfrozen and unmodified). Use `Object.freeze`. This is the runtime counterpart of the `Readonly<T>` type.',
      difficulty: 2,
      starter: 'export function freezeCopy<T extends object>(obj: T): Readonly<T> {\n  // copy, then freeze the copy\n}\n',
      solution: 'export function freezeCopy<T extends object>(obj: T): Readonly<T> {\n  return Object.freeze({ ...obj });\n}',
      tests: [
        { name: 'result is frozen', code: "assert.equal(typeof mod.freezeCopy, 'function', 'export freezeCopy'); const f = mod.freezeCopy({ n: 1 }); assert.equal(Object.isFrozen(f), true);" },
        { name: 'result has the same data', code: 'assert.deepStrictEqual(mod.freezeCopy({ a: 1, b: 2 }), { a: 1, b: 2 });' },
        { name: 'original stays unfrozen', code: 'const src = { n: 1 }; mod.freezeCopy(src); assert.equal(Object.isFrozen(src), false); src.n = 2; assert.equal(src.n, 2);' },
        { name: 'mutating the copy has no effect (sloppy) or throws (strict)', code: 'const f = mod.freezeCopy({ n: 1 }); try { f.n = 99; } catch {} assert.equal(f.n, 1);' },
      ],
      hints: ["Freeze a copy, never the object you were given.", 'Spread into a new object FIRST — Object.freeze({ ...obj }) — or you freeze the caller’s object.'],
      explanation:
        'The order of operations is the exercise: freeze the *copy*, never the input — freezing a caller’s object is spooky action at a distance. `Readonly<T>` in the signature and `Object.freeze` in the body are the two halves of immutability: the type stops your teammates at compile time, the freeze stops everyone at runtime.',
    }),
    codeEx({
      slug: 'project-rename-challenge',
      title: 'Challenge: projectRows',
      language: 'ts',
      prompt:
        'Export `projectRows(rows: Record<string, unknown>[], mapping: Record<string, string>): Record<string, unknown>[]` that reshapes every row using a mapping of `outputKey: sourceKey`. For each row, build a new object containing each `outputKey` whose `sourceKey` exists on the row (skip pairs whose source key is missing — do not emit undefined). Example: `projectRows([{ user_id: 1, full_name: "Ada", pw: "x" }], { id: "user_id", name: "full_name" })` → `[{ id: 1, name: "Ada" }]`. This is `pick` + `renameKey` fused: the SELECT clause of an API layer.',
      difficulty: 3,
      starter: code`
        export function projectRows(rows: Record<string, unknown>[], mapping: Record<string, string>): Record<string, unknown>[] {
          // your code here
        }
      `,
      solution: code`
        export function projectRows(rows: Record<string, unknown>[], mapping: Record<string, string>): Record<string, unknown>[] {
          return rows.map((row) => {
            const out: Record<string, unknown> = {};
            for (const outKey of Object.keys(mapping)) {
              const srcKey = mapping[outKey];
              if (Object.hasOwn(row, srcKey)) {
                out[outKey] = row[srcKey];
              }
            }
            return out;
          });
        }
      `,
      tests: [
        { name: 'renames and drops unlisted columns', code: "assert.equal(typeof mod.projectRows, 'function', 'export projectRows'); assert.deepStrictEqual(mod.projectRows([{ user_id: 1, full_name: 'Ada', pw: 'x' }], { id: 'user_id', name: 'full_name' }), [{ id: 1, name: 'Ada' }]);" },
        { name: 'handles many rows', code: "assert.deepStrictEqual(mod.projectRows([{ a: 1 }, { a: 2 }], { out: 'a' }), [{ out: 1 }, { out: 2 }]);" },
        { name: 'skips missing source keys entirely', code: "const r = mod.projectRows([{ a: 1 }], { out: 'a', gone: 'zzz' }); assert.deepStrictEqual(r, [{ out: 1 }]); assert.equal('gone' in r[0], false);" },
        { name: 'empty mapping → empty objects', code: 'assert.deepStrictEqual(mod.projectRows([{ a: 1 }], {}), [{}]);' },
        { name: 'does not mutate input rows', code: "const rows = [{ a: 1, b: 2 }]; mod.projectRows(rows, { x: 'a' }); assert.deepStrictEqual(rows, [{ a: 1, b: 2 }]);" },
      ],
      hints: [
        'Outer map over rows; inner loop over Object.keys(mapping).',
        'mapping is outputKey → sourceKey, so read row[mapping[outKey]] and write out[outKey].',
        'Guard with Object.hasOwn so missing sources are skipped, not written as undefined.',
      ],
      explanation:
        'The mapping direction (output ← source) lets one loop do selection AND renaming: iterate the *desired* keys, pull each from its source column. The hasOwn guard matters for JSON hygiene — `{ gone: undefined }` serializes differently from an absent key and breaks `in` checks. This exact function, under various names, sits between the database rows and the API response in most backends you will meet.',
    }),
  ]
);

export default module_('generics', 'Generics', [
  genericFunctionsLesson,
  genericConstraintsLesson,
  genericDataStructuresLesson,
  utilityTypesLesson,
]);
