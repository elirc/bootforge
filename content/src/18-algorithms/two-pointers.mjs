import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// ---------- Lesson: reversal and rotation ----------

const reverseRotateLesson = lesson(
  'reverse-rotate',
  'Reversal and rotation',
  `
## Reversing with two pointers

The two-pointer reverse walks one index from each end, swapping as the pointers converge:

\`\`\`js
function reverseInPlace(arr) {
  let left = 0;
  let right = arr.length - 1;
  while (left < right) {
    [arr[left], arr[right]] = [arr[right], arr[left]]; // swap
    left++;
    right--;
  }
  return arr;
}
\`\`\`

Line by line: \`left\` starts at the first index, \`right\` at the last. Each pass swaps the pair and moves both pointers inward. The loop stops when they meet (\`left < right\` fails), so a middle element in an odd-length array is never swapped with itself. For \`n\` elements that is exactly \`Math.floor(n / 2)\` swaps — O(n) time, O(1) extra space, because no copy is made.

## Rotation

Rotating \`[1, 2, 3, 4, 5]\` right by 2 gives \`[4, 5, 1, 2, 3]\`: the last 2 elements move to the front. The copying version is two slices glued together; the clever in-place version is **three reversals** (reverse all, reverse the first k, reverse the rest). Either way, first normalize \`k\` with \`k % arr.length\` — rotating by the length is a no-op, and callers will pass k larger than the array.

### Common mistakes

- Forgetting \`k % length\`, so \`rotateRight(arr, 7)\` on 5 elements misbehaves.
- Looping while \`left <= right\`, which swaps the middle element with itself (harmless) or, worse, double-swaps in other pointer patterns.
- Mutating when the contract says copy, or copying when it says mutate — read the contract first.
`,
  [
    quiz({
      slug: 'quiz-swap-count',
      prompt: 'How many swaps does the two-pointer in-place reverse perform on an array of n elements?',
      options: ['n', 'n - 1', 'Math.floor(n / 2)', 'n * (n - 1) / 2'],
      answer: 2,
      skills: ['two-pointers'],
      hints: ['Each swap fixes TWO elements at once.'],
      explanation:
        'Each swap places two elements into their final positions, so n elements need floor(n / 2) swaps; the middle element of an odd-length array is already in place when the pointers meet. This "one pass, both ends" counting argument recurs in every converging two-pointer algorithm.',
    }),
    outputEx({
      slug: 'output-swap-trace',
      code: code`
        const arr = ['a', 'b', 'c', 'd', 'e'];
        let left = 0;
        let right = arr.length - 1;
        while (left < right) {
          [arr[left], arr[right]] = [arr[right], arr[left]];
          console.log(arr.join(''));
          left++;
          right--;
        }
      `,
      skills: ['two-pointers'],
      hints: ['First swap exchanges indexes 0 and 4. What string is printed then?'],
      explanation:
        "Swap 1 exchanges 'a' and 'e' giving 'ebcda'; swap 2 exchanges 'b' and 'd' giving 'edcba'. Then left (2) is no longer < right (2) — the middle 'c' never moves and the loop prints exactly two lines. Note the loop prints after each swap, so you see the array mid-transformation.",
    }),
    codeEx({
      slug: 'reverse-both-ways',
      title: 'Reverse: mutating and copying',
      prompt: code`
        Export two functions:
        - \`reverseInPlace(arr)\` — reverses the array IN PLACE with the two-pointer swap and
          returns the same array (no \`.reverse()\`, no copies).
        - \`reversedCopy(arr)\` — returns a NEW reversed array; the input must be untouched.
      `,
      difficulty: 2,
      skills: ['two-pointers', 'array-manipulation', 'immutability'],
      starter: code`
        export function reverseInPlace(arr) {
          // swap from both ends toward the middle
        }

        export function reversedCopy(arr) {
          // do NOT mutate the input
        }
      `,
      solution: code`
        export function reverseInPlace(arr) {
          let left = 0;
          let right = arr.length - 1;
          while (left < right) {
            [arr[left], arr[right]] = [arr[right], arr[left]];
            left++;
            right--;
          }
          return arr;
        }

        export function reversedCopy(arr) {
          const out = [];
          for (let i = arr.length - 1; i >= 0; i--) out.push(arr[i]);
          return out;
        }
      `,
      tests: [
        { name: 'reverseInPlace mutates and returns the same array', code: "assert.equal(typeof mod.reverseInPlace, 'function', 'export reverseInPlace'); const a = [1, 2, 3, 4]; const r = mod.reverseInPlace(a); assert.strictEqual(r, a, 'must return the SAME array object'); assert.deepStrictEqual(a, [4, 3, 2, 1]);" },
        { name: 'reverseInPlace handles odd length and empty', code: 'const b = [1, 2, 3]; mod.reverseInPlace(b); assert.deepStrictEqual(b, [3, 2, 1]); const e = []; mod.reverseInPlace(e); assert.deepStrictEqual(e, []);' },
        { name: 'reversedCopy returns a new array and leaves input alone', code: "assert.equal(typeof mod.reversedCopy, 'function', 'export reversedCopy'); const c = [1, 2, 3]; const out = mod.reversedCopy(c); assert.deepStrictEqual(out, [3, 2, 1]); assert.deepStrictEqual(c, [1, 2, 3], 'input must not change'); assert.notStrictEqual(out, c);" },
      ],
      hints: [
        'In-place: left and right indexes, swap with destructuring, move inward.',
        'Copy: push elements while walking the input from the last index down to 0.',
      ],
      explanation:
        'The same operation in two memory disciplines: in-place trades safety for O(1) extra space, the copy trades space for leaving the caller\'s data alone. The tests pin both contracts — identity (`r === a`) for the mutating version, non-identity plus unchanged input for the copying one. Knowing which discipline a function promises is as important as the algorithm itself.',
    }),
    ...variants(
      [
        {
          slug: 'rotate-right',
          fn: 'rotateRight',
          desc: 'returns a NEW array rotated RIGHT by `k`: the last k elements move to the front, e.g. `rotateRight([1,2,3,4,5], 2)` → `[4,5,1,2,3]`. `k` may exceed the length (use modulo); empty arrays return `[]`; do not mutate (args: arr, k)',
          cases: [
            { args: [[1, 2, 3, 4, 5], 2], expect: [4, 5, 1, 2, 3] },
            { args: [[1, 2], 5], expect: [2, 1] },
            { args: [[1, 2, 3], 3], expect: [1, 2, 3] },
            { args: [[], 3], expect: [] },
          ],
          sol: 'export function rotateRight(arr, k) {\n  if (arr.length === 0) return [];\n  const shift = k % arr.length;\n  return [...arr.slice(arr.length - shift), ...arr.slice(0, arr.length - shift)];\n}',
          nudge: "Rotating by the array length gives the same array, so only k % length matters. Handle the empty array before using %.",
          hint: 'Normalize k with modulo, then glue slice(length - k) in front of slice(0, length - k).',
          why: 'Right rotation is a cut: the last k elements become the head, the rest the tail. The modulo makes rotation periodic — rotating by the length is the identity — and also neutralizes the k = 0 and k = length cases, since slice(length) is [] and slice(0, length) is the whole array.',
        },
        {
          slug: 'rotate-left-by',
          fn: 'rotateLeftBy',
          desc: 'returns a NEW array rotated LEFT by `k`: the first k elements move to the end, e.g. `rotateLeftBy([1,2,3,4,5], 2)` → `[3,4,5,1,2]`. Handle `k` larger than the length with modulo; do not mutate (args: arr, k)',
          cases: [
            { args: [[1, 2, 3, 4, 5], 2], expect: [3, 4, 5, 1, 2] },
            { args: [[1, 2, 3], 0], expect: [1, 2, 3] },
            { args: [[1], 10], expect: [1] },
            { args: [[1, 2], 3], expect: [2, 1] },
          ],
          sol: 'export function rotateLeftBy(arr, k) {\n  if (arr.length === 0) return [];\n  const shift = k % arr.length;\n  return [...arr.slice(shift), ...arr.slice(0, shift)];\n}',
          hint: 'Left rotation: slice(k) first, then slice(0, k) — the mirror image of rotateRight.',
          why: 'Left and right rotation are mirror images: left-by-k equals right-by-(length - k). The slice boundaries swap sides accordingly. Writing both directions once makes the symmetry stick, so you can always derive one from the other instead of memorizing.',
        },
        {
          slug: 'is-palindrome',
          fn: 'isPalindrome',
          desc: 'returns `true` when the string `str` reads the same forwards and backwards (exact characters, case-sensitive), using two converging indexes rather than building a reversed copy',
          cases: [
            { args: ['racecar'], expect: true },
            { args: ['abba'], expect: true },
            { args: ['abc'], expect: false },
            { args: [''], expect: true },
          ],
          sol: 'export function isPalindrome(str) {\n  let left = 0;\n  let right = str.length - 1;\n  while (left < right) {\n    if (str[left] !== str[right]) return false;\n    left++;\n    right--;\n  }\n  return true;\n}',
          nudge: "Start one index at each end and walk them toward each other until they meet.",
          hint: 'Compare str[left] to str[right]; any mismatch answers false immediately.',
          why: 'The converging comparison can exit on the FIRST mismatch, making the average case fast, and it uses O(1) space where reverse-and-compare copies the whole string. The empty string is vacuously a palindrome: the loop body never runs and true falls out naturally.',
        },
        {
          slug: 'reverse-words',
          fn: 'reverseWords',
          desc: "reverses the WORD order of a space-separated string: `reverseWords('one two three')` → `'three two one'` (words are separated by single spaces; characters inside each word keep their order)",
          cases: [
            { args: ['one two three'], expect: 'three two one' },
            { args: ['solo'], expect: 'solo' },
            { args: ['a b'], expect: 'b a' },
          ],
          sol: "export function reverseWords(str) {\n  return str.split(' ').reverse().join(' ');\n}",
          nudge: "Work on whole words, not characters: turn the string into a list of words first.",
          hint: 'split on spaces, reverse the array of words, join back.',
          why: 'Reversal composes at different granularities: reversing the ARRAY of words flips their order while each word keeps its spelling. Split/reverse/join expresses that in three steps — contrast with reversing the raw characters, which would also mangle every word.',
        },
        {
          slug: 'reverse-section',
          reviewOf: 'algorithms/two-pointers/reverse-rotate/rotate-in-place',
          fn: 'reverseSection',
          desc: 'returns a NEW array with the elements from index `start` through index `end` (both inclusive) reversed and everything else untouched, e.g. `reverseSection([1,2,3,4,5], 1, 3)` → `[1,4,3,2,5]` (args: arr, start, end)',
          cases: [
            { args: [[1, 2, 3, 4, 5], 1, 3], expect: [1, 4, 3, 2, 5] },
            { args: [[1, 2, 3], 0, 2], expect: [3, 2, 1] },
            { args: [[1, 2], 0, 0], expect: [1, 2] },
          ],
          sol: 'export function reverseSection(arr, start, end) {\n  const out = [...arr];\n  let left = start;\n  let right = end;\n  while (left < right) {\n    [out[left], out[right]] = [out[right], out[left]];\n    left++;\n    right--;\n  }\n  return out;\n}',
          nudge: "Only the slice from start to end changes, and the input must stay as it was.",
          hint: 'Copy the array first, then run the two-pointer swap between start and end on the copy.',
          why: 'The two-pointer swap does not care where the ends are — initialize left and right to any window and the same loop reverses just that window. Copying first keeps the function pure. This windowed reverse is the building block of the triple-reversal rotation trick in the challenge.',
        },
        {
          slug: 'swap-ends',
          fn: 'swapEnds',
          desc: 'returns a NEW array with the first and last elements exchanged; arrays with fewer than 2 elements come back as an (unchanged) copy',
          cases: [
            { args: [[1, 2, 3]], expect: [3, 2, 1] },
            { args: [[1, 2, 3, 4]], expect: [4, 2, 3, 1] },
            { args: [[7]], expect: [7] },
            { args: [[]], expect: [] },
          ],
          sol: 'export function swapEnds(arr) {\n  const out = [...arr];\n  if (out.length >= 2) {\n    [out[0], out[out.length - 1]] = [out[out.length - 1], out[0]];\n  }\n  return out;\n}',
          nudge: "Work on a copy, and think about what an empty or one-element array should return.",
          hint: 'Copy, then one destructuring swap of index 0 and index length - 1 — guarded by a length check.',
          why: 'This is a single iteration of the reverse loop, isolated: one swap of the outermost pair. The length guard matters because a one-element "swap" is harmless but an unguarded habit; being explicit about the degenerate case documents the intent.',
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
          skills: ['two-pointers', 'array-manipulation'],
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          reviewOf: p.reviewOf,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'rotate-in-place',
      title: 'Challenge: in-place rotation by triple reversal',
      prompt: code`
        Export \`rotateInPlace(arr, k)\` that rotates the array RIGHT by \`k\` positions IN PLACE
        (no new array — mutate and return the SAME array). Use the triple-reversal trick:
        1. reverse the whole array,
        2. reverse the first \`k % length\` elements,
        3. reverse the remaining elements.
        Handle \`k\` of 0, \`k\` equal to the length, and \`k\` larger than the length. Empty arrays
        are returned as-is.
      `,
      difficulty: 3,
      skills: ['two-pointers', 'array-manipulation'],
      starter: code`
        export function rotateInPlace(arr, k) {
          // helper: reverse arr between two indexes (inclusive), in place
          // then: reverse all, reverse first k, reverse the rest
          // your code here
        }
      `,
      solution: code`
        function reverseRange(arr, left, right) {
          while (left < right) {
            [arr[left], arr[right]] = [arr[right], arr[left]];
            left++;
            right--;
          }
        }

        export function rotateInPlace(arr, k) {
          if (arr.length === 0) return arr;
          const shift = k % arr.length;
          if (shift === 0) return arr;
          reverseRange(arr, 0, arr.length - 1);
          reverseRange(arr, 0, shift - 1);
          reverseRange(arr, shift, arr.length - 1);
          return arr;
        }
      `,
      tests: [
        { name: 'rotates right by 2 in place (same array object)', code: "assert.equal(typeof mod.rotateInPlace, 'function', 'export rotateInPlace'); const a = [1, 2, 3, 4, 5]; const r = mod.rotateInPlace(a, 2); assert.strictEqual(r, a, 'must mutate and return the SAME array'); assert.deepStrictEqual(a, [4, 5, 1, 2, 3]);" },
        { name: 'k = 0 and k = length leave the array unchanged', code: 'const b = [1, 2, 3]; mod.rotateInPlace(b, 0); assert.deepStrictEqual(b, [1, 2, 3]); mod.rotateInPlace(b, 3); assert.deepStrictEqual(b, [1, 2, 3]);' },
        { name: 'k larger than length wraps with modulo', code: 'const c = [1, 2, 3, 4]; mod.rotateInPlace(c, 6); assert.deepStrictEqual(c, [3, 4, 1, 2]);' },
        { name: 'empty and single-element arrays survive', code: 'const e = []; assert.strictEqual(mod.rotateInPlace(e, 5), e); assert.deepStrictEqual(e, []); const s = [9]; mod.rotateInPlace(s, 2); assert.deepStrictEqual(s, [9]);' },
      ],
      hints: [
        'Write a reverseRange(arr, left, right) helper — you will call it three times.',
        'Reverse everything: [1,2,3,4,5] → [5,4,3,2,1]. Now the pieces are in the right halves but each is backwards.',
        'Reverse the first k elements and then the rest: [5,4|3,2,1] → [4,5|1,2,3]. Normalize k with modulo first.',
      ],
      explanation:
        'Reversing the whole array puts the "tail" block at the front and the "head" block at the back — but each block internally backwards. Two more windowed reversals fix the internals, giving an O(n)-time, O(1)-space rotation with no temporary array. The modulo guard is essential: without it, shift - 1 goes out of range for k ≥ length, and the k = 0 early return avoids a useless full pass.',
    }),
  ]
);

// ---------- Lesson: converging and parallel pointers ----------

const pointerPatternsLesson = lesson(
  'pointer-patterns',
  'Converging and parallel pointers',
  `
## Three pointer patterns

**Converging pointers** start at both ends and move toward each other. The classic is two-sum on a SORTED array:

\`\`\`js
function twoSumSorted(arr, target) {
  let lo = 0;
  let hi = arr.length - 1;
  while (lo < hi) {
    const sum = arr[lo] + arr[hi];
    if (sum === target) return [lo, hi];
    if (sum < target) lo++;   // sum too small → need a bigger value
    else hi--;                // sum too big → need a smaller value
  }
  return null;
}
\`\`\`

Walk through \`twoSumSorted([1, 3, 5, 8], 9)\`: \`1 + 8 = 9\` — found immediately, \`[0, 3]\`. Try target 11: \`1 + 8 = 9\` is too small so \`lo++\`; \`3 + 8 = 11\` — found, \`[1, 2]\`... and so on. The key insight: because the array is sorted, a too-small sum can ONLY be fixed by moving \`lo\` right, and a too-big sum only by moving \`hi\` left. Each step discards one element for good, so the whole search is one O(n) pass instead of the O(n²) all-pairs loop.

**Reader/writer pointers** walk the same array at different speeds — the reader scans every element, the writer marks where the next "kept" element lands (dedupe, move-zeroes).

**Parallel pointers** walk two different arrays in step (merging two sorted arrays, subsequence checks).

### Common mistakes

- Using converging two-sum on an UNSORTED array — the directional argument collapses.
- Moving the wrong pointer (or both) after a comparison, skipping valid pairs.
- Writing \`while (lo <= hi)\` in two-sum, which can pair an element with itself.
`,
  [
    quiz({
      slug: 'quiz-why-sorted',
      prompt: 'Why does converging two-pointer two-sum require a SORTED array?',
      options: [
        'Sorting removes duplicate values first',
        'Order is what justifies each pointer move: too-small sums need lo to move right, too-big sums need hi to move left',
        'It only works when the answer uses the first and last elements',
        'JavaScript arrays must be sorted before you may index them from both ends',
      ],
      answer: 1,
      skills: ['two-pointers'],
      hints: ['After comparing the sum to the target, how do you KNOW which pointer to move?'],
      explanation:
        'Each move discards an element permanently, and that is only sound if order guarantees the discarded element cannot be part of any answer: when the sum is too small, no pair using arr[lo] can ever work since even the largest remaining partner was too small. Without sorted order that deduction fails and the algorithm misses valid pairs.',
    }),
    ...variants(
      [
        {
          slug: 'two-sum-sorted',
          reviewOf: 'algorithms/two-pointers/pointer-patterns/three-sum-zero',
          fn: 'twoSumSorted',
          desc: 'takes a SORTED ascending number array and a target; returns `[i, j]` (i < j) such that `arr[i] + arr[j] === target`, or `null` when no pair works. Use converging pointers, one pass (args: arr, target)',
          cases: [
            { args: [[1, 3, 5, 8], 9], expect: [0, 3] },
            { args: [[2, 4, 6], 10], expect: [1, 2] },
            { args: [[1, 2, 3], 100], expect: null },
            { args: [[5], 10], expect: null },
          ],
          sol: 'export function twoSumSorted(arr, target) {\n  let lo = 0;\n  let hi = arr.length - 1;\n  while (lo < hi) {\n    const sum = arr[lo] + arr[hi];\n    if (sum === target) return [lo, hi];\n    if (sum < target) lo++;\n    else hi--;\n  }\n  return null;\n}',
          nudge: "Start with one pointer at each end. A sum that is too small needs a bigger value; a sum that is too big needs a smaller one.",
          hint: 'Compare arr[lo] + arr[hi] to the target; the comparison tells you exactly which pointer to move.',
          why: 'Sorted order turns the O(n²) all-pairs search into one O(n) sweep: every comparison safely eliminates one element from consideration forever. The lo < hi condition guarantees the two indexes are distinct, and returning null (not undefined or [-1,-1]) makes the no-answer case explicit.',
        },
        {
          slug: 'dedupe-sorted',
          fn: 'dedupeSorted',
          desc: 'takes a SORTED array and returns a NEW array with duplicates removed (keep one of each value, order preserved). Because the input is sorted, equal values are always adjacent — compare neighbors, no Set allowed',
          cases: [
            { args: [[1, 1, 2, 2, 3]], expect: [1, 2, 3] },
            { args: [[]], expect: [] },
            { args: [[5, 5, 5]], expect: [5] },
            { args: [[1, 2, 3]], expect: [1, 2, 3] },
          ],
          sol: 'export function dedupeSorted(arr) {\n  const out = [];\n  for (let i = 0; i < arr.length; i++) {\n    if (i === 0 || arr[i] !== arr[i - 1]) out.push(arr[i]);\n  }\n  return out;\n}',
          nudge: "In sorted input, a repeat always sits right after the value it repeats.",
          hint: 'Keep arr[i] only when it differs from arr[i - 1] (the first element is always kept).',
          why: 'Sorting clusters duplicates together, so "is this a duplicate?" collapses to one neighbor comparison instead of a lookup structure — O(n) time, O(1) auxiliary space beyond the output. This neighbor-compare is the reader/writer pattern in its simplest form and is how SQL DISTINCT works on sorted streams.',
        },
        {
          slug: 'merge-sorted',
          fn: 'mergeSorted',
          desc: 'merges two SORTED ascending number arrays into one NEW sorted array in a single parallel pass (no concat-then-sort) (args: a, b)',
          cases: [
            { args: [[1, 3, 5], [2, 4]], expect: [1, 2, 3, 4, 5] },
            { args: [[], [1]], expect: [1] },
            { args: [[1, 1], [1]], expect: [1, 1, 1] },
            { args: [[1, 2], []], expect: [1, 2] },
          ],
          sol: 'export function mergeSorted(a, b) {\n  const out = [];\n  let i = 0;\n  let j = 0;\n  while (i < a.length && j < b.length) {\n    if (a[i] <= b[j]) out.push(a[i++]);\n    else out.push(b[j++]);\n  }\n  while (i < a.length) out.push(a[i++]);\n  while (j < b.length) out.push(b[j++]);\n  return out;\n}',
          nudge: "Both arrays are already sorted, so the next output value is always one of the two current heads.",
          hint: 'One pointer per array; always take the smaller head; drain whichever array has leftovers.',
          why: 'Both arrays being sorted means the overall smallest remaining element is always at one of the two heads, so one comparison per output element suffices: O(n + m) instead of O((n+m) log (n+m)) for concat-and-sort. The two drain loops matter — one array always runs out first and the other\'s tail is already sorted.',
        },
        {
          slug: 'sorted-squares',
          fn: 'sortedSquares',
          desc: 'takes a SORTED array that may contain negatives and returns a NEW array of the squares in ascending order, in one O(n) pass (hint: the largest square is at one of the two ENDS)',
          cases: [
            { args: [[-3, -1, 2]], expect: [1, 4, 9] },
            { args: [[-5, -2]], expect: [4, 25] },
            { args: [[0]], expect: [0] },
            { args: [[1, 2, 3]], expect: [1, 4, 9] },
          ],
          sol: 'export function sortedSquares(arr) {\n  const out = new Array(arr.length);\n  let lo = 0;\n  let hi = arr.length - 1;\n  for (let k = arr.length - 1; k >= 0; k--) {\n    const left = arr[lo] * arr[lo];\n    const right = arr[hi] * arr[hi];\n    if (left > right) {\n      out[k] = left;\n      lo++;\n    } else {\n      out[k] = right;\n      hi--;\n    }\n  }\n  return out;\n}',
          nudge: "With negatives, the biggest squares sit at the two ends of the input, not in the middle.",
          hint: 'Compare the squares at both ends and fill the OUTPUT from its last slot backwards.',
          why: 'Squaring destroys sorted order only because negatives flip — but the biggest square must come from one of the two ends (most-negative or most-positive value). Converging pointers pick the larger end-square and fill the result back-to-front, keeping one pass where the naive map-then-sort costs O(n log n).',
        },
        {
          slug: 'move-zeroes',
          fn: 'moveZeroes',
          desc: 'returns a NEW array with all zeroes moved to the end while every non-zero element keeps its original relative order, e.g. `[0,1,0,3,12]` → `[1,3,12,0,0]`',
          cases: [
            { args: [[0, 1, 0, 3, 12]], expect: [1, 3, 12, 0, 0] },
            { args: [[0, 0]], expect: [0, 0] },
            { args: [[1, 2]], expect: [1, 2] },
            { args: [[]], expect: [] },
          ],
          sol: 'export function moveZeroes(arr) {\n  const out = [];\n  let zeroes = 0;\n  for (const v of arr) {\n    if (v === 0) zeroes++;\n    else out.push(v);\n  }\n  for (let i = 0; i < zeroes; i++) out.push(0);\n  return out;\n}',
          nudge: "Non-zero values keep their order, so you only need to know which values to keep and how many zeroes to add back.",
          hint: 'Collect non-zeroes in order, count the zeroes, append that many zeroes at the end.',
          why: 'This is the reader/writer pattern materialized into a new array: the reader visits everything, the writer (push) only advances for kept elements, and the displaced zeroes are reconstructed by count. "Stable partition" — reorder by a predicate without disturbing relative order — is the general name for this shape.',
        },
        {
          slug: 'intersect-sorted',
          fn: 'intersectSorted',
          desc: 'takes two SORTED ascending arrays and returns a NEW sorted array of values present in BOTH (each value at most once in the result), using parallel pointers (args: a, b)',
          cases: [
            { args: [[1, 2, 2, 3], [2, 2, 4]], expect: [2] },
            { args: [[1, 3, 5], [2, 4]], expect: [] },
            { args: [[1, 2, 3], [1, 2, 3]], expect: [1, 2, 3] },
          ],
          sol: 'export function intersectSorted(a, b) {\n  const out = [];\n  let i = 0;\n  let j = 0;\n  while (i < a.length && j < b.length) {\n    if (a[i] < b[j]) i++;\n    else if (a[i] > b[j]) j++;\n    else {\n      if (out[out.length - 1] !== a[i] || out.length === 0) out.push(a[i]);\n      i++;\n      j++;\n    }\n  }\n  return out;\n}',
          nudge: "Walk both arrays at once. The smaller current value cannot appear in the other array later, so skip it.",
          hint: 'Advance the pointer at the SMALLER value; equal values are a match — push once and advance both.',
          why: 'When heads differ, the smaller one can never match anything later in the other array (everything there is even bigger), so advancing it is safe. On a match, both advance; checking the last pushed value suppresses duplicate matches like the double 2s. One pass, no Set, O(n + m).',
        },
        {
          slug: 'is-subsequence',
          fn: 'isSubsequence',
          desc: "returns `true` when string `small` is a subsequence of string `big` — all of small's characters appear in big in the same order, not necessarily adjacent: `isSubsequence('ace', 'abcde')` → `true` (args: small, big)",
          cases: [
            { args: ['ace', 'abcde'], expect: true },
            { args: ['aec', 'abcde'], expect: false },
            { args: ['', 'xyz'], expect: true },
            { args: ['abc', 'abc'], expect: true },
          ],
          sol: 'export function isSubsequence(small, big) {\n  let i = 0;\n  for (let j = 0; j < big.length && i < small.length; j++) {\n    if (small[i] === big[j]) i++;\n  }\n  return i === small.length;\n}',
          nudge: "Scan big once from left to right and tick off small's characters in order.",
          hint: 'One pointer per string; advance the small pointer only on a match, the big pointer always.',
          why: 'Greedy matching is provably safe here: matching each character of small at its EARLIEST opportunity in big never hurts later characters, because any later match would leave strictly less of big remaining. The small pointer reaching the end is the success condition; the empty string succeeds vacuously (i starts at 0 === length).',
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
          skills: ['two-pointers', 'array-manipulation'],
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          reviewOf: p.reviewOf,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'three-sum-zero',
      title: 'Challenge: threeSumZero',
      prompt: code`
        Export \`threeSumZero(arr)\` returning \`true\` when any THREE elements (three different
        indexes) of the number array sum to exactly 0, else \`false\`. Arrays with fewer than
        3 elements return \`false\`.
        Approach: sort a copy, then for each index \`i\` run the converging two-pointer scan on
        the elements AFTER \`i\` looking for a pair that sums to \`-arr[i]\`.
      `,
      fn: 'threeSumZero',
      cases: [
        { args: [[-1, 0, 1, 2]], expect: true },
        { args: [[1, 2, 3]], expect: false },
        { args: [[0, 0, 0]], expect: true },
        { args: [[-2, 1]], expect: false },
      ],
      difficulty: 3,
      skills: ['two-pointers'],
      starter: code`
        export function threeSumZero(arr) {
          // sort a copy ascending, then: for each i, two-pointer scan the rest
          // your code here
        }
      `,
      solution: code`
        export function threeSumZero(arr) {
          const sorted = [...arr].sort((a, b) => a - b);
          for (let i = 0; i < sorted.length - 2; i++) {
            let lo = i + 1;
            let hi = sorted.length - 1;
            while (lo < hi) {
              const sum = sorted[i] + sorted[lo] + sorted[hi];
              if (sum === 0) return true;
              if (sum < 0) lo++;
              else hi--;
            }
          }
          return false;
        }
      `,
      hints: [
        'Fix the smallest element of the triple with an outer loop over i.',
        'Inside, the problem becomes two-sum-sorted with target -sorted[i] on indexes after i.',
        'Sort a COPY ([...arr].sort((a, b) => a - b)) so the input is untouched, and remember the numeric comparator.',
      ],
      explanation:
        'Fixing one element reduces 3-sum to 2-sum on the remainder, and sorting once up front lets every inner scan use the O(n) converging-pointer technique: O(n²) total instead of the O(n³) triple loop. Starting lo at i + 1 prevents reusing an index twice, and the numeric comparator matters — the default sort would order [-1, 0, 1, 2] as strings. Layering patterns like this (sort + fix-one + two-pointer) is how most interview "k-sum" problems are built.',
    }),
  ]
);

// ---------- Lesson: sliding windows ----------

const slidingWindowLesson = lesson(
  'sliding-window',
  'Sliding windows',
  `
## Slide, don't recompute

A **sliding window** tracks a contiguous run of elements while moving through an array. The naive way to find the best sum of \`k\` consecutive elements recomputes each window from scratch — O(n·k). The window trick updates the running sum in O(1) per step:

\`\`\`js
function maxWindowSum(arr, k) {
  let sum = 0;
  for (let i = 0; i < k; i++) sum += arr[i]; // first window
  let best = sum;
  for (let i = k; i < arr.length; i++) {
    sum += arr[i] - arr[i - k];  // slide: add the new, drop the old
    if (sum > best) best = sum;
  }
  return best;
}
\`\`\`

Line by line on \`[2, 1, 5, 1, 3, 2]\`, \`k = 3\`: the first loop builds \`2+1+5 = 8\`. Then each slide adds the entering element and subtracts the leaving one: \`8 + 1 - 2 = 7\`, \`7 + 3 - 1 = 9\`, \`9 + 2 - 5 = 6\`. The best seen is **9**. One addition and one subtraction per step — O(n) total.

**Variable-size windows** grow the right edge and shrink the left edge on demand (longest substring without repeats, shortest subarray with sum ≥ target). The invariant discipline is the same: know exactly what the window currently contains.

### Common mistakes

- Recomputing the window sum with \`slice(...).reduce(...)\` each step — correct but O(n·k), the exact cost the pattern exists to avoid.
- Off-by-one on the leaving element: when \`arr[i]\` enters, \`arr[i - k]\` leaves.
- Not handling \`k > arr.length\` — there is no window at all; return a sentinel like \`null\`.
`,
  [
    quiz({
      slug: 'quiz-window-advantage',
      prompt: 'For window size k over n elements, what does the running-sum sliding window improve over recomputing each window with slice + reduce?',
      options: [
        'O(n·k) time down to O(n) time',
        'O(n²) space down to O(n) space',
        'It avoids mutating the input array',
        'It finds a better maximum than recomputation does',
      ],
      answer: 0,
      skills: ['sliding-window', 'big-o'],
      hints: ['Both versions give identical answers; the difference is the work per window step.'],
      explanation:
        'Recomputing costs k operations for each of the ~n window positions: O(n·k). The running sum pays k once for the first window, then O(1) per slide (one add, one subtract): O(n) total. For k = 1000 on a million elements that is the difference between a billion operations and about a million.',
    }),
    outputEx({
      slug: 'output-window-trace',
      code: code`
        const arr = [2, 1, 5, 1, 3, 2];
        const k = 3;
        let sum = 0;
        for (let i = 0; i < k; i++) sum += arr[i];
        console.log(sum);
        for (let i = k; i < arr.length; i++) {
          sum += arr[i] - arr[i - k];
          console.log(sum);
        }
      `,
      skills: ['sliding-window'],
      hints: ['First window is 2 + 1 + 5. Each later line adds the entering element and subtracts the leaving one.'],
      explanation:
        'The first window [2,1,5] sums to 8. Sliding: +1 −2 → 7, +3 −1 → 9, +2 −5 → 6. Four windows, four printed sums: 8, 7, 9, 6. Tracking which element leaves (arr[i - k]) is the detail to internalize — it is the one most bugs touch.',
    }),
    fnEx({
      slug: 'max-window-sum',
      title: 'maxWindowSum',
      prompt:
        'Export `maxWindowSum(arr, k)` returning the maximum sum of any `k` CONSECUTIVE elements using the O(n) running-sum slide. Return `null` when `k` is larger than the array length.',
      fn: 'maxWindowSum',
      cases: [
        { args: [[2, 1, 5, 1, 3, 2], 3], expect: 9 },
        { args: [[1, 2], 3], expect: null },
        { args: [[4], 1], expect: 4 },
        { args: [[1, -2, 3, -1, 5], 2], expect: 4 },
      ],
      difficulty: 2,
      skills: ['sliding-window'],
      starter: code`
        export function maxWindowSum(arr, k) {
          // build the first window's sum, then slide: add entering, subtract leaving
          // your code here
        }
      `,
      solution: code`
        export function maxWindowSum(arr, k) {
          if (k > arr.length) return null;
          let sum = 0;
          for (let i = 0; i < k; i++) sum += arr[i];
          let best = sum;
          for (let i = k; i < arr.length; i++) {
            sum += arr[i] - arr[i - k];
            if (sum > best) best = sum;
          }
          return best;
        }
      `,
      hints: [
        'Guard k > arr.length first — there is no window to measure.',
        'When arr[i] enters the window, arr[i - k] leaves it.',
      ],
      explanation:
        'The running sum is an invariant: after each slide it equals the sum of exactly the current k elements, maintained with one add and one subtract. Initializing best to the FIRST window (not 0) matters when every sum is negative — starting at 0 would report a window that does not exist. The k-too-big guard turns an undefined-reads bug into an explicit null.',
    }),
    fnEx({
      slug: 'window-sums',
      title: 'windowSums',
      prompt:
        'Export `windowSums(arr, k)` returning an ARRAY of the sums of every window of `k` consecutive elements, left to right (empty array when `k > arr.length`). Use the running-sum slide, not nested loops.',
      fn: 'windowSums',
      cases: [
        { args: [[2, 1, 5, 1, 3, 2], 3], expect: [8, 7, 9, 6] },
        { args: [[1, 2, 3], 1], expect: [1, 2, 3] },
        { args: [[1, 2], 3], expect: [] },
      ],
      difficulty: 2,
      skills: ['sliding-window'],
      starter: 'export function windowSums(arr, k) {\n  // your code here\n}\n',
      solution: code`
        export function windowSums(arr, k) {
          if (k > arr.length) return [];
          let sum = 0;
          for (let i = 0; i < k; i++) sum += arr[i];
          const out = [sum];
          for (let i = k; i < arr.length; i++) {
            sum += arr[i] - arr[i - k];
            out.push(sum);
          }
          return out;
        }
      `,
      hints: ["Each next window adds one element on the right and drops one on the left.", 'Same slide as maxWindowSum, but push every sum instead of keeping the best.'],
      explanation:
        'There are exactly arr.length - k + 1 windows, which the output length confirms (6 - 3 + 1 = 4). Emitting every window sum instead of reducing to one value shows the pattern\'s general form — moving averages, rate-of-change series, and smoothing filters are all this function with a different final map step.',
    }),
    fnEx({
      slug: 'longest-run',
      title: 'longestRun',
      prompt:
        'Export `longestRun(arr)` returning the length of the longest run of EQUAL consecutive values (`[]` → 0, single element → 1).',
      fn: 'longestRun',
      cases: [
        { args: [[1, 1, 2, 2, 2, 3]], expect: 3 },
        { args: [[]], expect: 0 },
        { args: [[7]], expect: 1 },
        { args: [['a', 'a', 'b', 'b']], expect: 2 },
      ],
      difficulty: 2,
      skills: ['sliding-window', 'array-manipulation'],
      starter: 'export function longestRun(arr) {\n  // your code here\n}\n',
      solution: code`
        export function longestRun(arr) {
          let best = 0;
          let current = 0;
          for (let i = 0; i < arr.length; i++) {
            if (i > 0 && arr[i] === arr[i - 1]) current++;
            else current = 1;
            if (current > best) best = current;
          }
          return best;
        }
      `,
      hints: ["Keep two numbers as you scan: the current run length and the best run seen so far. Mind the empty array.", 'Track the current run length: extend it when arr[i] equals arr[i - 1], otherwise reset to 1.'],
      explanation:
        'This is a variable window whose left edge jumps on every value change: extend on match, reset on mismatch, and record the best along the way. Initializing best to 0 (not 1) makes the empty array correct for free, and the i > 0 guard keeps the first element from reading arr[-1].',
    }),
    fnEx({
      slug: 'first-window-over',
      title: 'firstWindowOver',
      prompt:
        'Export `firstWindowOver(arr, k, limit)` returning the START index of the FIRST window of `k` consecutive elements whose sum is STRICTLY greater than `limit`, or `-1` when none (or when `k > arr.length`).',
      fn: 'firstWindowOver',
      cases: [
        { args: [[2, 1, 5, 1, 3, 2], 3, 8], expect: 2 },
        { args: [[1, 1], 2, 5], expect: -1 },
        { args: [[5], 1, 4], expect: 0 },
      ],
      difficulty: 2,
      skills: ['sliding-window'],
      starter: 'export function firstWindowOver(arr, k, limit) {\n  // your code here\n}\n',
      solution: code`
        export function firstWindowOver(arr, k, limit) {
          if (k > arr.length) return -1;
          let sum = 0;
          for (let i = 0; i < k; i++) sum += arr[i];
          if (sum > limit) return 0;
          for (let i = k; i < arr.length; i++) {
            sum += arr[i] - arr[i - k];
            if (sum > limit) return i - k + 1;
          }
          return -1;
        }
      `,
      hints: [
        'Slide as usual but return as soon as a window qualifies.',
        'When arr[i] just entered, the window STARTS at i - k + 1.',
      ],
      explanation:
        'Early return makes this a search, not a scan — the slide stops at the first qualifying window, so the best case is far cheaper than computing all sums. The index arithmetic is the teaching point: the window ending at i spans [i - k + 1, i], an identity worth memorizing because every fixed-window problem needs it.',
    }),
    fnEx({
      slug: 'longest-unique',
      reviewOf: 'algorithms/two-pointers/sliding-window/smallest-subarray-at-least',
      title: 'longestUnique',
      prompt:
        'Export `longestUnique(str)` returning the length of the longest substring of `str` containing no repeated characters (variable-size window + a Set). `longestUnique("abcabcbb")` → 3 (`"abc"`).',
      fn: 'longestUnique',
      cases: [
        { args: ['abcabcbb'], expect: 3 },
        { args: ['bbbb'], expect: 1 },
        { args: [''], expect: 0 },
        { args: ['pwwkew'], expect: 3 },
      ],
      difficulty: 2,
      skills: ['sliding-window', 'sets'],
      starter: code`
        export function longestUnique(str) {
          // grow the right edge; while the entering char is already in the window,
          // shrink from the left. Track the best window length seen.
          // your code here
        }
      `,
      solution: code`
        export function longestUnique(str) {
          const seen = new Set();
          let left = 0;
          let best = 0;
          for (let right = 0; right < str.length; right++) {
            while (seen.has(str[right])) {
              seen.delete(str[left]);
              left++;
            }
            seen.add(str[right]);
            if (right - left + 1 > best) best = right - left + 1;
          }
          return best;
        }
      `,
      hints: [
        'Keep a Set of exactly the characters currently inside the window.',
        'Before admitting str[right], evict from the left until the duplicate is gone.',
        'Window length is right - left + 1.',
      ],
      explanation:
        'The invariant — the Set contains exactly the window\'s characters, all distinct — is restored before every expansion by evicting from the left. Although there is a nested while, each character enters the Set once and leaves at most once, so the total work is O(n), not O(n²). This grow-right/shrink-left shape is the template for most "longest substring such that..." problems.',
    }),
    fnEx({
      slug: 'smallest-subarray-at-least',
      title: 'Challenge: smallestSubarrayAtLeast',
      prompt: code`
        Export \`smallestSubarrayAtLeast(arr, target)\` for an array of POSITIVE numbers:
        return the length of the SHORTEST contiguous subarray whose sum is greater than or
        equal to \`target\`, or \`0\` when no subarray reaches it.
        Use the variable window: extend the right edge to grow the sum, then shrink from the
        left while the sum still qualifies.
      `,
      fn: 'smallestSubarrayAtLeast',
      cases: [
        { args: [[2, 3, 1, 2, 4, 3], 7], expect: 2 },
        { args: [[1, 1, 1], 5], expect: 0 },
        { args: [[5], 5], expect: 1 },
        { args: [[1, 4, 4], 8], expect: 2 },
      ],
      difficulty: 3,
      skills: ['sliding-window'],
      starter: code`
        export function smallestSubarrayAtLeast(arr, target) {
          // let left = 0, sum = 0, best = Infinity;
          // for each right: add arr[right]; while sum >= target, record and shrink
          // your code here
        }
      `,
      solution: code`
        export function smallestSubarrayAtLeast(arr, target) {
          let left = 0;
          let sum = 0;
          let best = Infinity;
          for (let right = 0; right < arr.length; right++) {
            sum += arr[right];
            while (sum >= target) {
              const len = right - left + 1;
              if (len < best) best = len;
              sum -= arr[left];
              left++;
            }
          }
          return best === Infinity ? 0 : best;
        }
      `,
      hints: [
        'Grow the window by adding arr[right] each iteration.',
        'The moment sum >= target, the window qualifies — record its length, then shrink from the left to look for a shorter one.',
        'Use Infinity as the "nothing found yet" marker and convert it to 0 at the end.',
      ],
      explanation:
        'Positivity is the load-bearing assumption: adding an element always grows the sum and removing one always shrinks it, so the window can be managed greedily — shrink as hard as possible every time it qualifies, because a shorter qualifying window is always better. Each index enters and leaves the window at most once, giving O(n). With negative numbers this monotonicity breaks and the problem needs prefix sums instead; knowing WHY a technique applies is as important as the code.',
    }),
  ]
);

export default module_('two-pointers', 'Arrays & Two Pointers', [
  reverseRotateLesson,
  pointerPatternsLesson,
  slidingWindowLesson,
]);
