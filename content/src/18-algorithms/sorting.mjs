import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import systemsLesson from './systems-view.mjs';

// ---------- Lesson: sorting & comparators ----------

const sortingLesson = lesson(
  'sorting',
  'Sorting: comparators & algorithms',
  `
## The comparator contract

\`arr.sort(compare)\` orders elements by repeatedly asking your comparator about pairs. The contract: \`compare(a, b)\` returns a **negative** number to put \`a\` before \`b\`, **positive** to put \`a\` after \`b\`, and **0** for "equal — keep their relative order" (JavaScript's sort is guaranteed **stable**). For numbers, \`(a, b) => a - b\` sorts ascending because the subtraction's sign IS the verdict.

Two traps: called with NO comparator, \`sort\` converts elements to STRINGS — \`[10, 9, 1].sort()\` gives \`[1, 10, 9]\`. And \`sort\` MUTATES the array in place (also returning it); sort a copy when the caller's array must survive: \`[...arr].sort(...)\`.

Under the hood, simple algorithms are worth knowing. **Insertion sort** grows a sorted prefix:

\`\`\`js
function insertionSort(arr) {
  const out = [...arr];
  for (let i = 1; i < out.length; i++) {   // out[0..i-1] is already sorted
    const current = out[i];                 // next value to place
    let j = i - 1;
    while (j >= 0 && out[j] > current) {    // shift bigger values right
      out[j + 1] = out[j];
      j--;
    }
    out[j + 1] = current;                   // drop into the gap
  }
  return out;
}
\`\`\`

Line by line: the invariant is that everything left of \`i\` is sorted. Each pass lifts \`out[i]\` out, shifts larger sorted values one slot right, and inserts it into the gap. Worst case O(n²) (reversed input), but O(n) on nearly-sorted data — which is why real engines use it for small runs. **Merge sort** reaches O(n log n) by splitting in half, sorting each half recursively, and merging two sorted halves with the parallel-pointer merge you already wrote.

### Common mistakes

- \`[10, 9, 1].sort()\` without a comparator — string order, a classic production bug.
- Forgetting \`sort\` mutates; use \`[...arr].sort()\` to stay pure.
- Comparators returning booleans (\`a > b\`): \`true\`/\`false\` coerce to 1/0 — "less than" never gets reported and the sort scrambles.
`,
  [
    quiz({
      slug: 'quiz-default-sort',
      prompt: 'What does `[10, 9, 1].sort()` evaluate to?',
      options: ['[1, 9, 10]', '[10, 9, 1]', '[1, 10, 9]', '[9, 10, 1]'],
      answer: 2,
      skills: ['sorting'],
      hints: ['No comparator means elements are compared as STRINGS.'],
      explanation:
        "Without a comparator, sort converts values to strings and compares them character by character: '1' < '10' < '9' because the comparison never gets past the first character ('1' < '9'). Hence [1, 10, 9]. Any numeric sort needs an explicit comparator: (a, b) => a - b.",
    }),
    quiz({
      slug: 'quiz-comparator-return',
      prompt: 'Inside `arr.sort(compare)`, what must `compare(a, b)` return to place `a` BEFORE `b`?',
      options: ['true', 'Any negative number', '1', 'The string "before"'],
      answer: 1,
      skills: ['sorting', 'comparators'],
      hints: ['Think of (a, b) => a - b on numbers where a is smaller.'],
      explanation:
        'The contract is numeric: negative means a-first, positive means b-first, zero means tie (original order kept, since the sort is stable). Booleans are the classic bug: (a, b) => a > b yields only 1 or 0 — "a comes first" is never communicated, so the result is wrong on many inputs while looking plausible on others.',
    }),
    outputEx({
      slug: 'output-sort-mutates',
      code: code`
        const nums = [3, 1, 2];
        const result = nums.sort((a, b) => a - b);
        console.log(nums.join(','));
        console.log(result === nums);
        const copy = [...nums].sort((a, b) => b - a);
        console.log(copy.join(','));
        console.log(nums.join(','));
      `,
      skills: ['sorting', 'immutability'],
      hints: ['sort works IN PLACE and returns the same array; the spread copy protects the original.'],
      explanation:
        'sort mutates: nums itself becomes 1,2,3 and the returned result IS nums (=== prints true). The spread-then-sort makes a descending copy 3,2,1 while nums stays 1,2,3. Knowing that sort returns the SAME (mutated) array — not a sorted copy — prevents a whole family of aliasing bugs.',
    }),
    ...variants(
      [
        {
          slug: 'sort-numbers-asc',
          fn: 'sortNumbersAsc',
          desc: 'returns a NEW array of the numbers sorted ascending — without mutating the input, and correct for multi-digit values (the default sort is not!)',
          cases: [
            { args: [[10, 9, 1]], expect: [1, 9, 10] },
            { args: [[-2, 5, -10]], expect: [-10, -2, 5] },
            { args: [[]], expect: [] },
            { args: [[3, 3, 1]], expect: [1, 3, 3] },
          ],
          sol: 'export function sortNumbersAsc(arr) {\n  return [...arr].sort((a, b) => a - b);\n}',
          nudge: "Without a comparator, sort compares values as strings, so 10 comes before 9. It also sorts in place.",
          hint: 'Copy with spread, then sort with the numeric comparator (a, b) => a - b.',
          why: 'Two deliberate choices in one line: the spread copy keeps the function pure (sort mutates), and the a - b comparator forces NUMERIC order — the [10, 9, 1] case exists precisely because the comparator-less default would return [1, 10, 9]. Negative inputs confirm subtraction handles sign correctly with no special-casing.',
        },
        {
          slug: 'sort-desc',
          fn: 'sortNumbersDesc',
          desc: 'returns a NEW array of the numbers sorted DESCENDING, input untouched',
          cases: [
            { args: [[1, 9, 10]], expect: [10, 9, 1] },
            { args: [[5]], expect: [5] },
            { args: [[-1, -3, 2]], expect: [2, -1, -3] },
          ],
          sol: 'export function sortNumbersDesc(arr) {\n  return [...arr].sort((a, b) => b - a);\n}',
          hint: 'Flip the subtraction: (a, b) => b - a.',
          why: 'Swapping the operands flips every verdict, reversing the order — cleaner than sorting ascending and calling reverse(), which does a second pass. Reading b - a as "does b deserve to be first?" is a good habit for deciphering unfamiliar comparators in code review.',
        },
        {
          slug: 'insertion-sort',
          reviewOf: 'algorithms/sorting/sorting/merge-sort',
          fn: 'insertionSort',
          desc: 'sorts numbers ascending into a NEW array using the INSERTION SORT algorithm (grow a sorted prefix; shift larger values right to open a gap) — no `.sort()` calls',
          cases: [
            { args: [[5, 2, 4, 1]], expect: [1, 2, 4, 5] },
            { args: [[2, 1, 2]], expect: [1, 2, 2] },
            { args: [[1, 2, 3]], expect: [1, 2, 3] },
            { args: [[]], expect: [] },
            { args: [[9]], expect: [9] },
          ],
          sol: 'export function insertionSort(arr) {\n  const out = [...arr];\n  for (let i = 1; i < out.length; i++) {\n    const current = out[i];\n    let j = i - 1;\n    while (j >= 0 && out[j] > current) {\n      out[j + 1] = out[j];\n      j--;\n    }\n    out[j + 1] = current;\n  }\n  return out;\n}',
          nudge: "Keep the left part sorted. Each new value walks left until it finds its spot.",
          hint: 'For each i from 1 up: save out[i], walk j leftward shifting values bigger than it one slot right, then place it at j + 1.',
          why: 'The invariant — out[0..i-1] is always sorted — is maintained by inserting each new element into its correct slot among the already-sorted ones. The while condition uses STRICT >, which skips over equal values rather than shifting them, making the sort stable. Already-sorted input never enters the while loop: O(n) best case, which is why insertion sort handles "nearly sorted" data so well.',
        },
        {
          slug: 'sort-by-key',
          fn: 'sortByKey',
          desc: "takes an array of objects and a key whose values are numbers; returns a NEW array sorted ascending by that key, e.g. `sortByKey([{name:'b',age:30},{name:'a',age:25}], 'age')` puts age 25 first (args: items, key)",
          cases: [
            {
              args: [
                [
                  { name: 'b', age: 30 },
                  { name: 'a', age: 25 },
                ],
                'age',
              ],
              expect: [
                { name: 'a', age: 25 },
                { name: 'b', age: 30 },
              ],
            },
            {
              args: [
                [
                  { sku: 'x', price: 5 },
                  { sku: 'y', price: 2 },
                  { sku: 'z', price: 9 },
                ],
                'price',
              ],
              expect: [
                { sku: 'y', price: 2 },
                { sku: 'x', price: 5 },
                { sku: 'z', price: 9 },
              ],
            },
            { args: [[], 'n'], expect: [] },
          ],
          sol: 'export function sortByKey(items, key) {\n  return [...items].sort((a, b) => a[key] - b[key]);\n}',
          nudge: "The comparator gets two whole objects, so compare the numbers stored under key.",
          hint: 'Same numeric comparator, but subtract the KEY FIELD of each object: a[key] - b[key].',
          why: 'Sorting objects is sorting numbers once the comparator knows where to look: a[key] - b[key] projects each object onto the field and compares that. The spread copy matters even more with objects — callers rarely expect their source array reordered. This "extract then compare" move generalizes to any derived value: name lengths, dates as timestamps, computed scores.',
        },
        {
          slug: 'sort-by-length',
          fn: 'sortByLength',
          desc: 'returns a NEW array of the strings sorted by LENGTH ascending; strings of equal length keep their input order (the built-in sort is stable — rely on it)',
          cases: [
            { args: [['bb', 'a', 'cccc']], expect: ['a', 'bb', 'cccc'] },
            { args: [['aa', 'b', 'cc']], expect: ['b', 'aa', 'cc'] },
            { args: [['x']], expect: ['x'] },
            { args: [[]], expect: [] },
          ],
          sol: 'export function sortByLength(words) {\n  return [...words].sort((a, b) => a.length - b.length);\n}',
          nudge: "Only length matters to the comparator. Equal-length strings should keep their input order.",
          hint: 'Compare a.length - b.length; do NOT add a tie-breaker — stability handles ties.',
          why: "The comparator returns 0 for equal lengths, and the guaranteed-stable sort then PRESERVES input order for those ties — 'aa' stays before 'cc' in the second case with zero extra code. Before stability was guaranteed (ES2019), code needed explicit index tie-breakers; now leaning on stability is the idiomatic, simpler answer.",
        },
        {
          slug: 'sort-players',
          fn: 'sortPlayers',
          desc: "takes an array of `{ name, score }` objects and returns a NEW array sorted by score DESCENDING; equal scores tie-break by name ascending (plain `<`/`>` string comparison)",
          cases: [
            {
              args: [
                [
                  { name: 'amy', score: 5 },
                  { name: 'zed', score: 9 },
                  { name: 'bob', score: 5 },
                ],
              ],
              expect: [
                { name: 'zed', score: 9 },
                { name: 'amy', score: 5 },
                { name: 'bob', score: 5 },
              ],
            },
            {
              args: [
                [
                  { name: 'c', score: 1 },
                  { name: 'a', score: 1 },
                  { name: 'b', score: 1 },
                ],
              ],
              expect: [
                { name: 'a', score: 1 },
                { name: 'b', score: 1 },
                { name: 'c', score: 1 },
              ],
            },
            { args: [[]], expect: [] },
          ],
          sol: "export function sortPlayers(players) {\n  return [...players].sort((a, b) => {\n    if (b.score !== a.score) return b.score - a.score;\n    if (a.name < b.name) return -1;\n    if (a.name > b.name) return 1;\n    return 0;\n  });\n}",
          nudge: "There are two sort keys: score first, high to low, and name only when the scores are equal.",
          hint: 'Primary key first: if scores differ, return b.score - a.score; otherwise fall through to comparing names.',
          why: 'Multi-key sorting is a comparator with FALLTHROUGH: decide on the primary key when it differs, otherwise let the secondary key decide. The direction mix (score descending, name ascending) lives entirely in the comparator — b - a for one, a-before-b string checks for the other. This structure extends to any number of keys: each level returns early on a difference and defers ties downward.',
        },
        {
          slug: 'is-sorted',
          fn: 'isSorted',
          desc: 'returns `true` when the number array is in NON-DECREASING order (each element ≥ the previous; equal neighbors allowed), `false` otherwise. Empty and single-element arrays are sorted',
          cases: [
            { args: [[1, 2, 2, 3]], expect: true },
            { args: [[2, 1]], expect: false },
            { args: [[]], expect: true },
            { args: [[7]], expect: true },
            { args: [[1, 3, 2]], expect: false },
          ],
          sol: 'export function isSorted(arr) {\n  for (let i = 1; i < arr.length; i++) {\n    if (arr[i] < arr[i - 1]) return false;\n  }\n  return true;\n}',
          nudge: "Equal neighbours are fine; only a step down breaks the order.",
          hint: 'One pass comparing each element to its LEFT neighbor; any decrease answers false.',
          why: 'Sortedness is a purely local property: the whole array is ordered exactly when every adjacent pair is, so n - 1 neighbor checks settle it in O(n). Starting the loop at 1 makes empty and single-element arrays vacuously true with no special cases. This check is also the cheap precondition guard before trusting binary search.',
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
          skills: ['sorting', 'comparators'],
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          reviewOf: p.reviewOf,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'merge-sort',
      title: 'Challenge: merge sort',
      prompt: code`
        Export \`mergeSort(arr)\` sorting a number array ascending into a NEW array (input
        untouched) using the MERGE SORT algorithm:
        1. Base case: arrays of length 0 or 1 are already sorted (return a copy).
        2. Split the array in half.
        3. Recursively mergeSort each half.
        4. MERGE the two sorted halves with the parallel-pointer merge (always take the
           smaller head; drain the leftovers).
        No \`.sort()\` anywhere.
      `,
      difficulty: 3,
      skills: ['sorting', 'recursion', 'big-o'],
      starter: code`
        export function mergeSort(arr) {
          // if (arr.length <= 1) return [...arr];
          // split with slice, recurse on both halves, then merge the two sorted results
          // your code here
        }
      `,
      solution: code`
        export function mergeSort(arr) {
          if (arr.length <= 1) return [...arr];
          const mid = Math.floor(arr.length / 2);
          const left = mergeSort(arr.slice(0, mid));
          const right = mergeSort(arr.slice(mid));
          const out = [];
          let i = 0;
          let j = 0;
          while (i < left.length && j < right.length) {
            if (left[i] <= right[j]) out.push(left[i++]);
            else out.push(right[j++]);
          }
          while (i < left.length) out.push(left[i++]);
          while (j < right.length) out.push(right[j++]);
          return out;
        }
      `,
      tests: [
        {
          name: 'sorts without mutating the input',
          code: "assert.equal(typeof mod.mergeSort, 'function', 'export a function named mergeSort'); const input = [5, 2, 8, 1, 9, 3]; const out = mod.mergeSort(input); assert.deepStrictEqual(out, [1, 2, 3, 5, 8, 9]); assert.deepStrictEqual(input, [5, 2, 8, 1, 9, 3], 'input must not be mutated'); assert.notStrictEqual(out, input, 'must return a NEW array');",
        },
        {
          name: 'edge cases: empty, single, duplicates, negatives',
          code: 'assert.deepStrictEqual(mod.mergeSort([]), []); assert.deepStrictEqual(mod.mergeSort([7]), [7]); assert.deepStrictEqual(mod.mergeSort([3, 1, 3, 1]), [1, 1, 3, 3]); assert.deepStrictEqual(mod.mergeSort([0, -5, 2, -5]), [-5, -5, 0, 2]);',
        },
        {
          name: 'sorts 500 pseudo-random values correctly',
          code: 'let seed = 42; const arr = []; for (let i = 0; i < 500; i++) { seed = (seed * 9301 + 49297) % 233280; arr.push(seed % 1000); } const expected = [...arr].sort((x, y) => x - y); assert.deepStrictEqual(mod.mergeSort(arr), expected);',
        },
      ],
      hints: [
        'The base case returns a COPY ([...arr]) so the no-mutation contract holds at every level.',
        'slice(0, mid) and slice(mid) split without mutating; recurse on both.',
        'The merge is mergeSorted from the two-pointer module: compare heads with <=, push the smaller, then drain whichever half has leftovers.',
      ],
      explanation:
        'Merge sort is divide-and-conquer arithmetic made visible: halving produces about log2(n) levels, and merging every element once per level costs O(n) each, so the total is O(n log n) — the linearithmic shape from the complexity module, now implemented by hand. Using <= when heads tie takes from the LEFT half first, which is what makes merge sort stable. Slices and fresh output arrays keep every level pure, which the no-mutation test enforces; the 500-element pseudo-random test (seeded, so deterministic) catches subtle merge bugs that tiny hand-picked cases miss.',
    }),
  ]
);

// ---------- Lesson: binary search variants ----------

const searchVariantsLesson = lesson(
  'search-variants',
  'Binary search variants',
  `
## Boundaries, not just exact matches

Classic binary search answers "where EXACTLY is this value?" — but most real questions are boundary questions: *where does this value's run start? Where would it be inserted? How many copies are there?* Two boundary searches answer all of them:

- \`lowerBound(arr, t)\`: the FIRST index whose element is \`>= t\`
- \`upperBound(arr, t)\`: the FIRST index whose element is \`> t\`

Walk through \`lowerBound([1, 3, 3, 5], 3)\`:

\`\`\`js
let lo = 0, hi = arr.length;          // hi is EXCLUSIVE: answer lies in [lo, hi]
while (lo < hi) {
  const mid = Math.floor((lo + hi) / 2);
  if (arr[mid] < target) lo = mid + 1; // mid is too small — answer is right of mid
  else hi = mid;                       // arr[mid] >= target — mid COULD be the answer
}
return lo;                             // first index with arr[i] >= target
// pass 1: lo=0 hi=4 mid=2, arr[2]=3 >= 3 → hi=2
// pass 2: lo=0 hi=2 mid=1, arr[1]=3 >= 3 → hi=1
// pass 3: lo=0 hi=1 mid=0, arr[0]=1 < 3  → lo=1 → loop ends, answer 1
\`\`\`

Note the differences from exact-match search: \`hi\` starts at \`arr.length\` (the answer can be "past the end" — insert position n), the loop runs while \`lo < hi\` (not \`<=\`), and a qualifying \`mid\` sets \`hi = mid\` rather than returning — the FIRST qualifier might still be further left. This is the firstTrue boundary pattern from module 1 wearing comparison clothes.

With both bounds: count of \`t\` = \`upperBound - lowerBound\`; \`t\` exists iff that count is > 0; the run of equal values spans \`[lowerBound, upperBound - 1]\`. The same halving even searches ANSWER SPACES — integer square roots, "smallest capacity that works" — anywhere a yes/no condition is monotonic.

### Common mistakes

- Mixing conventions: exact-match uses inclusive \`hi = length - 1\` with \`lo <= hi\`; boundary form uses exclusive \`hi = length\` with \`lo < hi\`. Blending them loops forever or skips answers.
- \`hi = mid - 1\` in the boundary form — \`mid\` might BE the first qualifier; discard it and the answer is lost.
- Forgetting lowerBound can return \`arr.length\` (every element smaller than the target) — index it blindly and you read \`undefined\`.
`,
  [
    quiz({
      slug: 'quiz-bounds-values',
      prompt: 'For `arr = [1, 2, 2, 2, 3]`, what are `lowerBound(arr, 2)` (first index ≥ 2) and `upperBound(arr, 2)` (first index > 2)?',
      options: ['1 and 4', '1 and 3', '2 and 4', '0 and 4'],
      answer: 0,
      skills: ['binary-search'],
      hints: ['The run of 2s occupies indexes 1..3. Where does it start, and where is the first element bigger than 2?'],
      explanation:
        "lowerBound finds the start of the run of 2s: index 1. upperBound finds the first strictly-greater element: the 3 at index 4. The pair brackets the run [1, 4), and their difference 4 - 1 = 3 counts the 2s — three derived answers from two boundary searches, each O(log n).",
    }),
    outputEx({
      slug: 'output-lower-bound-trace',
      code: code`
        const arr = [1, 3, 3, 5];
        const target = 3;
        let lo = 0;
        let hi = arr.length;
        while (lo < hi) {
          const mid = Math.floor((lo + hi) / 2);
          console.log('lo=' + lo + ' hi=' + hi + ' mid=' + mid + ' value=' + arr[mid]);
          if (arr[mid] < target) lo = mid + 1;
          else hi = mid;
        }
        console.log('lowerBound = ' + lo);
      `,
      skills: ['binary-search'],
      hints: ['First mid is floor((0 + 4) / 2) = 2. arr[2] is 3, which is NOT < 3 — so hi moves to mid.'],
      explanation:
        'Pass 1: mid 2, value 3 qualifies (≥ target), so hi = 2 — keeping index 2 as a candidate while searching further left. Pass 2: mid 1, value 3 qualifies, hi = 1. Pass 3: mid 0, value 1 is too small, lo = 1. Now lo === hi and the loop exits with 1: the FIRST index holding ≥ 3. Watching hi clamp down onto the boundary is the best way to trust the lo < hi / hi = mid convention.',
    }),
    ...variants(
      [
        {
          slug: 'lower-bound',
          fn: 'lowerBound',
          desc: 'takes a SORTED ascending number array and returns the FIRST index whose element is `>= target` — or `arr.length` when every element is smaller. Use the exclusive-hi binary search (`hi = arr.length`, loop while `lo < hi`), not a linear scan (args: arr, target)',
          cases: [
            { args: [[1, 2, 2, 2, 3], 2], expect: 1 },
            { args: [[1, 3], 2], expect: 1 },
            { args: [[1, 2], 5], expect: 2 },
            { args: [[], 1], expect: 0 },
            { args: [[5, 6], 1], expect: 0 },
          ],
          sol: 'export function lowerBound(arr, target) {\n  let lo = 0;\n  let hi = arr.length;\n  while (lo < hi) {\n    const mid = Math.floor((lo + hi) / 2);\n    if (arr[mid] < target) lo = mid + 1;\n    else hi = mid;\n  }\n  return lo;\n}',
          nudge: "You want the boundary between values below the target and values at or above it, not any match.",
          hint: 'arr[mid] < target → the boundary is right of mid (lo = mid + 1); otherwise mid might BE it (hi = mid).',
          why: 'The invariant: everything left of lo is < target, everything at hi or right is >= target (or past the end). Each step shrinks the window while preserving that invariant, so when lo meets hi they sit exactly ON the boundary. Returning arr.length for "all smaller" is not an error code — it is the correct insert position, which is why C++ and Rust ship this exact function.',
        },
        {
          slug: 'upper-bound',
          fn: 'upperBound',
          desc: 'takes a SORTED ascending number array and returns the FIRST index whose element is STRICTLY `> target` — or `arr.length` when no element is bigger. Binary search, not a scan (args: arr, target)',
          cases: [
            { args: [[1, 2, 2, 2, 3], 2], expect: 4 },
            { args: [[1, 2], 0], expect: 0 },
            { args: [[1, 2, 3], 3], expect: 3 },
            { args: [[], 4], expect: 0 },
          ],
          sol: 'export function upperBound(arr, target) {\n  let lo = 0;\n  let hi = arr.length;\n  while (lo < hi) {\n    const mid = Math.floor((lo + hi) / 2);\n    if (arr[mid] <= target) lo = mid + 1;\n    else hi = mid;\n  }\n  return lo;\n}',
          hint: 'Identical to lowerBound except the comparison: elements EQUAL to the target also push lo right (<=).',
          why: 'One character separates the bounds: < versus <=. With <=, equal elements are treated as "still too small", pushing lo past the entire run of targets — landing on the first strictly-greater element. Together the bounds bracket the run: [lowerBound, upperBound) is the half-open interval containing every copy of the target.',
        },
        {
          slug: 'count-occurrences',
          reviewOf: 'algorithms/sorting/search-variants/search-range',
          fn: 'countOccurrences',
          desc: 'returns how many times `target` appears in a SORTED ascending number array, in O(log n) — as the difference of the two bounds, never a linear count (args: arr, target)',
          cases: [
            { args: [[1, 2, 2, 2, 3], 2], expect: 3 },
            { args: [[1, 3], 2], expect: 0 },
            { args: [[7, 7, 7], 7], expect: 3 },
            { args: [[], 5], expect: 0 },
          ],
          sol: 'function bound(arr, target, strict) {\n  let lo = 0;\n  let hi = arr.length;\n  while (lo < hi) {\n    const mid = Math.floor((lo + hi) / 2);\n    const goRight = strict ? arr[mid] <= target : arr[mid] < target;\n    if (goRight) lo = mid + 1;\n    else hi = mid;\n  }\n  return lo;\n}\n\nexport function countOccurrences(arr, target) {\n  return bound(arr, target, true) - bound(arr, target, false);\n}',
          nudge: "In a sorted array the copies of target sit in one block. Find where the block starts and where it ends.",
          hint: 'upperBound(arr, t) - lowerBound(arr, t) — write one parameterized bound helper and call it twice.',
          why: 'The run of targets occupies the half-open interval [lowerBound, upperBound), so its length is the subtraction — two O(log n) searches instead of an O(n) scan, a real win when counting inside huge sorted datasets. An absent target makes both bounds land on the same index (where it WOULD be), so the difference is 0 with no special case. The shared helper shows the two bounds are one algorithm with a flipped comparison.',
        },
        {
          slug: 'first-index-of',
          fn: 'firstIndexOf',
          desc: 'returns the index of the FIRST occurrence of `target` in a SORTED ascending number array, or `-1` when absent — in O(log n) even when the array is full of duplicates (plain binary search stops on ANY match; this must find the first) (args: arr, target)',
          cases: [
            { args: [[1, 2, 2, 3], 2], expect: 1 },
            { args: [[2, 2, 2], 2], expect: 0 },
            { args: [[1, 3], 2], expect: -1 },
            { args: [[], 1], expect: -1 },
          ],
          sol: 'export function firstIndexOf(arr, target) {\n  let lo = 0;\n  let hi = arr.length;\n  while (lo < hi) {\n    const mid = Math.floor((lo + hi) / 2);\n    if (arr[mid] < target) lo = mid + 1;\n    else hi = mid;\n  }\n  return lo < arr.length && arr[lo] === target ? lo : -1;\n}',
          nudge: "A plain binary search may stop on any copy. Keep searching left after a match.",
          hint: 'Run lowerBound, then verify: is that index in range AND actually holding the target?',
          why: 'lowerBound plus a verification turns "first index >= target" into "first index === target or -1": if the boundary index is in range and holds the target, it is by construction the FIRST copy; otherwise the target is absent. The in-range check guards the all-smaller case where lowerBound returns arr.length — indexing there yields undefined, and undefined === target is safely false, but the explicit check documents the intent.',
        },
        {
          slug: 'last-index-of',
          fn: 'lastIndexOf',
          desc: 'returns the index of the LAST occurrence of `target` in a SORTED ascending number array, or `-1` when absent — O(log n) (args: arr, target)',
          cases: [
            { args: [[1, 2, 2, 3], 2], expect: 2 },
            { args: [[2, 2, 2], 2], expect: 2 },
            { args: [[1, 3], 2], expect: -1 },
            { args: [[], 1], expect: -1 },
          ],
          sol: 'export function lastIndexOf(arr, target) {\n  let lo = 0;\n  let hi = arr.length;\n  while (lo < hi) {\n    const mid = Math.floor((lo + hi) / 2);\n    if (arr[mid] <= target) lo = mid + 1;\n    else hi = mid;\n  }\n  const i = lo - 1;\n  return i >= 0 && arr[i] === target ? i : -1;\n}',
          nudge: "Find the first index whose value is greater than the target. The last copy, if any, sits just before it.",
          hint: 'upperBound lands just PAST the run — the last occurrence (if any) sits at upperBound - 1; verify it.',
          why: 'upperBound points one slot past the final copy of the target, so stepping back one index lands on it — if the target exists at all, which the verification settles. The i >= 0 guard covers targets smaller than everything (upperBound 0, i = -1). first/lastIndexOf as verified bounds is the pattern behind every "find the range of matching rows" query over sorted storage.',
        },
        {
          slug: 'sqrt-floor',
          fn: 'sqrtFloor',
          desc: 'returns the integer square root of a non-negative integer `n` — the largest integer `r` with `r * r <= n` — by BINARY SEARCHING the answer range 0..n (no `Math.sqrt`)',
          cases: [
            { args: [0], expect: 0 },
            { args: [1], expect: 1 },
            { args: [8], expect: 2 },
            { args: [100], expect: 10 },
            { args: [99], expect: 9 },
          ],
          sol: 'export function sqrtFloor(n) {\n  let lo = 0;\n  let hi = n;\n  while (lo < hi) {\n    const mid = Math.floor((lo + hi + 1) / 2);\n    if (mid * mid <= n) lo = mid;\n    else hi = mid - 1;\n  }\n  return lo;\n}',
          nudge: "The answer is a number in 0..n, and r * r <= n holds up to some point and fails after it. Binary search that point.",
          hint: 'Search candidates 0..n for the LAST one whose square is <= n; bias mid upward (lo + hi + 1) when keeping lo = mid.',
          why: 'Nothing here searches an array — the "sorted data" is the condition r*r <= n, which is true for small r then false forever: monotonic, so halving applies. Finding the LAST true needs the mirror of lowerBound: keep qualifying mids as lo, and round mid UP (the + 1) so a two-candidate window makes progress instead of looping on lo. Binary-searching an answer space solves "largest/smallest value satisfying a monotonic test" problems from shipping capacities to rate limits.',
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
          skills: ['binary-search'],
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          reviewOf: p.reviewOf,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'search-range',
      title: 'Challenge: searchRange',
      prompt: code`
        Export \`searchRange(arr, target)\` for a SORTED ascending number array: return
        \`[first, last]\` — the indexes of the first and last occurrence of \`target\` —
        or \`[-1, -1]\` when it is absent. Must be O(log n): two boundary searches,
        no linear scanning.
        \`searchRange([5, 7, 7, 8, 8, 10], 8)\` → \`[3, 4]\`.
      `,
      fn: 'searchRange',
      cases: [
        { args: [[5, 7, 7, 8, 8, 10], 8], expect: [3, 4] },
        { args: [[5, 7, 7, 8, 8, 10], 6], expect: [-1, -1] },
        { args: [[1], 1], expect: [0, 0] },
        { args: [[2, 2, 2, 2], 2], expect: [0, 3] },
        { args: [[], 3], expect: [-1, -1] },
      ],
      difficulty: 3,
      skills: ['binary-search'],
      starter: code`
        export function searchRange(arr, target) {
          // lowerBound gives the first candidate; upperBound - 1 gives the last.
          // If the lowerBound index is out of range or does not hold the target,
          // the answer is [-1, -1].
          // your code here
        }
      `,
      solution: code`
        function lowerBound(arr, target) {
          let lo = 0;
          let hi = arr.length;
          while (lo < hi) {
            const mid = Math.floor((lo + hi) / 2);
            if (arr[mid] < target) lo = mid + 1;
            else hi = mid;
          }
          return lo;
        }

        function upperBound(arr, target) {
          let lo = 0;
          let hi = arr.length;
          while (lo < hi) {
            const mid = Math.floor((lo + hi) / 2);
            if (arr[mid] <= target) lo = mid + 1;
            else hi = mid;
          }
          return lo;
        }

        export function searchRange(arr, target) {
          const first = lowerBound(arr, target);
          if (first >= arr.length || arr[first] !== target) return [-1, -1];
          return [first, upperBound(arr, target) - 1];
        }
      `,
      hints: [
        'Write lowerBound and upperBound as helpers — they differ by one comparison character.',
        'If arr[lowerBound] is out of range or not the target, it is absent: [-1, -1].',
        'Otherwise the range is [lowerBound, upperBound - 1] — upperBound sits one slot past the run.',
      ],
      explanation:
        'Both ends of the run come from the two boundary searches: lowerBound finds where the run starts, upperBound lands one past where it ends. The single existence check on the lowerBound index covers every absent case — including the empty array and targets beyond either end — because a present target is ALWAYS found exactly at its lowerBound. Two O(log n) searches total, versus the O(n) expand-outward-from-a-match approach that degrades to linear when the whole array is one giant run (the [2,2,2,2] case).',
    }),
  ]
);

export default module_('sorting', 'Sorting & Searching', [sortingLesson, searchVariantsLesson, systemsLesson]);
