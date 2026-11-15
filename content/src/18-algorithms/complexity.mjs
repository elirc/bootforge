import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// ---------- Lesson: Big-O reasoning ----------

const bigOLesson = lesson(
  'big-o',
  'Big-O: counting the work',
  `
## Big-O: counting the work, not timing it

Big-O describes **how the number of basic operations grows** as the input size \`n\` grows. It ignores constant factors and lower-order terms because they stop mattering once \`n\` is large: an algorithm doing \`3n + 10\` operations and one doing \`n\` operations are both **O(n)** — double the input, double the work.

Walk through this nested loop that compares every distinct pair:

\`\`\`js
function countPairs(items) {
  let comparisons = 0;
  for (let i = 0; i < items.length; i++) {      // runs n times
    for (let j = i + 1; j < items.length; j++) { // runs n-1, n-2, ... 0 times
      comparisons++;                             // one unit of work
    }
  }
  return comparisons; // n*(n-1)/2
}
\`\`\`

Line by line: the outer loop runs \`n\` times. For \`i = 0\` the inner loop runs \`n - 1\` times, for \`i = 1\` it runs \`n - 2\` times, down to 0. The total is \`(n-1) + (n-2) + ... + 0 = n*(n-1)/2\`. Dropping the constant \`1/2\` and the lower-order \`-n/2\` term leaves **O(n²)** — double the input, roughly quadruple the work.

The other shape to recognize is **halving**: a loop that cuts \`n\` in half each pass runs about \`log2(n)\` times — for a million items, only ~20 passes. That is why binary search and balanced trees are fast.

### Common mistakes

- Thinking O(2n) is different from O(n) — constants are dropped.
- Reporting the best case; Big-O conventionally describes the worst case.
- Forgetting hidden loops: \`arr.includes(x)\` inside a loop over \`arr\` is O(n²), not O(n).
`,
  [
    quiz({
      slug: 'quiz-growth-rank',
      prompt: 'Which list orders these from SLOWEST-growing (best) to FASTEST-growing (worst)?',
      options: [
        'O(n), O(log n), O(n log n), O(n²)',
        'O(log n), O(n), O(n log n), O(n²)',
        'O(log n), O(n log n), O(n), O(n²)',
        'O(n²), O(n log n), O(n), O(log n)',
      ],
      answer: 1,
      skills: ['big-o'],
      hints: ['Logarithms grow slower than any linear function; n² grows fastest of these.'],
      explanation:
        'From best to worst: logarithmic, linear, linearithmic, quadratic. A useful anchor: for n = 1,000,000, log2(n) ≈ 20, n = 1,000,000, n·log2(n) ≈ 20,000,000, and n² = 1,000,000,000,000 — each step is a huge jump in real work.',
    }),
    quiz({
      slug: 'quiz-drop-constants',
      prompt: 'A function performs exactly `3n + 10` basic operations for input size `n`. What is its Big-O?',
      options: ['O(3n)', 'O(n + 10)', 'O(n)', 'O(n²)'],
      answer: 2,
      skills: ['big-o'],
      hints: ['Big-O keeps only the dominant term and drops constant multipliers.'],
      explanation:
        'Big-O classifies the growth SHAPE, not the exact count. The constant multiplier 3 and the constant addend 10 both vanish, leaving O(n). This is also why "O(3n)" is never written — it is the same class as O(n).',
    }),
    quiz({
      slug: 'quiz-hidden-loop',
      prompt: 'For an array `arr` of length n, which of these operations is O(n), not O(1)?',
      options: ['`arr.push(x)`', '`arr[Math.floor(n / 2)]`', '`arr.includes(x)`', '`arr.length`'],
      answer: 2,
      skills: ['big-o'],
      hints: ['Which one has to look at (potentially) every element?'],
      explanation:
        'includes must scan elements one by one until it finds a match or reaches the end — a hidden linear loop. Indexing, reading length, and push (amortized) are constant-time. Calling includes inside a loop over the same array silently produces O(n²).',
    }),
    outputEx({
      slug: 'output-linear-vs-halving',
      code: code`
        function linearOps(n) {
          let ops = 0;
          for (let i = 0; i < n; i++) ops++;
          return ops;
        }
        function halvingOps(n) {
          let ops = 0;
          while (n > 1) {
            n = Math.floor(n / 2);
            ops++;
          }
          return ops;
        }
        console.log(linearOps(16));
        console.log(halvingOps(16));
        console.log(linearOps(1024));
        console.log(halvingOps(1024));
      `,
      skills: ['big-o'],
      hints: ['How many times can you halve 16 before reaching 1? And 1024?'],
      explanation:
        'Linear work equals n itself: 16 and 1024. Halving work is log2(n): 16 → 8 → 4 → 2 → 1 is 4 halvings, and 1024 takes 10. Growing the input 64x grew the linear count 64x but the halving count by only 6 — that gap is the whole story of O(n) vs O(log n).',
    }),
    ...variants(
      [
        {
          slug: 'halving-steps',
          fn: 'halvingSteps',
          desc: 'returns how many times `n` can be halved (integer division, `Math.floor(n / 2)`) before the value is `1` or less. `halvingSteps(8)` is `3` because 8 → 4 → 2 → 1',
          cases: [
            { args: [1], expect: 0 },
            { args: [8], expect: 3 },
            { args: [16], expect: 4 },
            { args: [1000], expect: 9 },
          ],
          sol: 'export function halvingSteps(n) {\n  let steps = 0;\n  while (n > 1) {\n    n = Math.floor(n / 2);\n    steps++;\n  }\n  return steps;\n}',
          nudge: "Trace 8 by hand: how many halvings until the value is 1? That count is the answer, and 1 itself needs none.",
          hint: 'Loop while n > 1, halving with Math.floor and counting each pass.',
          why: 'Counting halvings IS computing floor(log2(n)) without a math library. This is exactly the number of probes binary search makes in the worst case, which is why 1000 items need only about 9-10 probes.',
        },
        {
          slug: 'pair-comparisons',
          fn: 'pairComparisons',
          desc: 'returns how many comparisons a nested loop makes when it compares every DISTINCT pair of `n` items (each pair once, never an item with itself): the formula is n*(n-1)/2',
          cases: [
            { args: [1], expect: 0 },
            { args: [4], expect: 6 },
            { args: [10], expect: 45 },
          ],
          sol: 'export function pairComparisons(n) {\n  return (n * (n - 1)) / 2;\n}',
          nudge: "Item 1 is compared with n - 1 others, item 2 with n - 2 new ones, and so on. Try n = 4 by hand first.",
          hint: 'The sum (n-1) + (n-2) + ... + 1 + 0 has a closed form: n*(n-1)/2.',
          why: 'The inner loop starting at i + 1 produces the arithmetic series (n-1) + (n-2) + ... + 0, whose closed form is n*(n-1)/2. Dropping constants and lower-order terms gives O(n²) — the hallmark of compare-everything-to-everything algorithms.',
        },
        {
          slug: 'linear-scan-ops',
          fn: 'linearScanOps',
          desc: 'returns how many comparisons a left-to-right linear search makes in `arr` looking for `target`: it stops at the FIRST match (so the count is that index + 1), and makes `arr.length` comparisons when the target is absent (args: arr, target)',
          cases: [
            { args: [[5, 3, 9], 9], expect: 3 },
            { args: [[5, 3, 9], 5], expect: 1 },
            { args: [[5, 3, 9], 7], expect: 3 },
            { args: [[], 1], expect: 0 },
          ],
          sol: 'export function linearScanOps(arr, target) {\n  for (let i = 0; i < arr.length; i++) {\n    if (arr[i] === target) return i + 1;\n  }\n  return arr.length;\n}',
          nudge: "A found target at index 0 still costs one comparison. What does an absent target cost?",
          hint: 'Count one comparison per element visited; found at index i means i + 1 comparisons.',
          why: 'Linear search cost depends on WHERE the target sits: first element is 1 comparison (best case), absent is n comparisons (worst case). Big-O reports the worst case, O(n), which is what the absent-target case demonstrates.',
        },
        {
          slug: 'grid-ops',
          fn: 'gridOps',
          desc: 'returns how many cells a doubly nested loop visits when scanning a grid with `rows` rows and `cols` columns, visiting every cell exactly once (args: rows, cols)',
          cases: [
            { args: [3, 4], expect: 12 },
            { args: [0, 5], expect: 0 },
            { args: [7, 1], expect: 7 },
          ],
          sol: 'export function gridOps(rows, cols) {\n  return rows * cols;\n}',
          nudge: "Picture the nested loop: how many inner iterations happen for each outer one?",
          hint: 'The outer loop runs rows times; each pass runs the inner loop cols times.',
          why: 'Nested loops MULTIPLY their counts: rows passes of cols steps each is rows × cols. When both dimensions are n this becomes n², but when one dimension is a small constant (say 3 columns), the whole thing is really O(n) — nesting alone does not automatically mean quadratic.',
        },
        {
          slug: 'double-until',
          reviewOf: 'algorithms/complexity/big-o/ops-for-shape',
          fn: 'doubleUntil',
          desc: 'returns how many times `n` must be doubled before it is greater than or equal to `limit` (0 doublings when it already is) (args: n, limit)',
          cases: [
            { args: [1, 8], expect: 3 },
            { args: [1, 1000], expect: 10 },
            { args: [5, 5], expect: 0 },
            { args: [3, 10], expect: 2 },
          ],
          sol: 'export function doubleUntil(n, limit) {\n  let steps = 0;\n  while (n < limit) {\n    n = n * 2;\n    steps++;\n  }\n  return steps;\n}',
          nudge: "Check the stopping condition before the first doubling, so a value already at or above the limit returns 0.",
          hint: 'Loop while n < limit, doubling and counting.',
          why: 'Doubling is halving in reverse: reaching limit L from n takes about log2(L / n) steps. This is why dynamic arrays that double their capacity only reallocate O(log n) times while growing to n elements — logarithms show up on the way up, too.',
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
          skills: ['big-o'],
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          reviewOf: p.reviewOf,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'ops-for-shape',
      title: 'Challenge: operations by growth shape',
      prompt: code`
        Export \`opsFor(shape, n)\` returning how many basic operations an algorithm of that
        growth shape performs on input size \`n\`:
        - \`'constant'\` → 1
        - \`'logarithmic'\` → the number of times n can be halved (Math.floor) until it is 1 or less
        - \`'linear'\` → n
        - \`'linearithmic'\` → n times the logarithmic count for n
        - \`'quadratic'\` → n * n
        \`shape\` is always one of those five strings.
      `,
      fn: 'opsFor',
      cases: [
        { args: ['constant', 999], expect: 1 },
        { args: ['logarithmic', 1024], expect: 10 },
        { args: ['linear', 12], expect: 12 },
        { args: ['linearithmic', 16], expect: 64 },
        { args: ['quadratic', 9], expect: 81 },
      ],
      difficulty: 3,
      skills: ['big-o'],
      starter: 'export function opsFor(shape, n) {\n  // your code here\n}\n',
      solution: code`
        function halvings(n) {
          let steps = 0;
          while (n > 1) {
            n = Math.floor(n / 2);
            steps++;
          }
          return steps;
        }

        export function opsFor(shape, n) {
          if (shape === 'constant') return 1;
          if (shape === 'logarithmic') return halvings(n);
          if (shape === 'linear') return n;
          if (shape === 'linearithmic') return n * halvings(n);
          return n * n;
        }
      `,
      hints: [
        'Write a helper that counts halvings — two shapes need it.',
        'linearithmic is literally linear × logarithmic: n * halvings(n).',
        'Branch on the shape string and return the right formula.',
      ],
      explanation:
        'Each Big-O class is a concrete formula once you fix how to count: constant ignores n entirely, the halving count is floor(log2(n)), and linearithmic multiplies the two simpler shapes — exactly what merge sort does (log n levels of n work each). Turning the abstract classes into numbers you can print is the fastest way to build intuition for why O(n log n) sorting beats O(n²) so decisively.',
    }),
  ]
);

// ---------- Lesson: linear vs binary search ----------

const searchBasicsLesson = lesson(
  'search-basics',
  'Linear vs binary search',
  `
## Two ways to find a value

**Linear search** checks elements left to right until it finds the target or runs out. It works on ANY array, sorted or not, and costs O(n) in the worst case.

**Binary search** only works on a **sorted** array, but costs O(log n): it checks the middle element and throws away the half that cannot contain the target.

Walk through finding \`11\` in \`[1, 3, 5, 7, 9, 11, 13, 15]\`:

\`\`\`js
let lo = 0, hi = 7;               // the search window: indexes 0..7
// pass 1: mid = Math.floor((0 + 7) / 2) = 3; arr[3] = 7
//         7 < 11, so the target must be RIGHT of mid: lo = mid + 1 = 4
// pass 2: mid = Math.floor((4 + 7) / 2) = 5; arr[5] = 11
//         found at index 5 — two probes instead of six
\`\`\`

Line by line: \`lo\` and \`hi\` are **inclusive** bounds of where the target could still be. Each probe compares \`arr[mid]\` to the target; because the array is sorted, one comparison eliminates half the remaining window. The loop condition \`lo <= hi\` keeps going while the window is non-empty; if it empties, the target is absent and you return \`-1\`.

### Common mistakes

- Running binary search on an unsorted array — it returns garbage with no error.
- Setting \`lo = mid\` or \`hi = mid\` instead of \`mid + 1\` / \`mid - 1\`, which can loop forever on a two-element window.
- Forgetting the not-found contract: return \`-1\` (or null), never \`undefined\` by accident.
`,
  [
    quiz({
      slug: 'quiz-binary-precondition',
      prompt: 'What must be true about an array before binary search can be used on it?',
      options: [
        'It must contain only numbers',
        'It must be sorted',
        'It must have an odd number of elements',
        'It must contain no duplicates',
      ],
      answer: 1,
      skills: ['binary-search'],
      hints: ['Discarding half the array is only safe if the order tells you which half.'],
      explanation:
        'Binary search eliminates half the window based on one comparison — that deduction ("the target cannot be on the left because arr[mid] < target") is only valid when the array is sorted. On unsorted data it silently returns wrong answers, which makes the missing precondition a particularly nasty bug.',
    }),
    quiz({
      slug: 'quiz-million-probes',
      prompt: 'About how many probes does binary search need, worst case, in a SORTED array of 1,000,000 elements?',
      options: ['About 20', 'About 1,000', 'About 500,000', 'About 1,000,000'],
      answer: 0,
      skills: ['binary-search', 'big-o'],
      hints: ['Each probe halves the window: how many halvings does 1,000,000 survive?', '2^20 is a little over a million.'],
      explanation:
        'Each probe halves the remaining window, so the worst case is about log2(1,000,000) ≈ 20 probes, because 2^20 = 1,048,576. Linear search would need up to a million. This is the concrete payoff of O(log n): a 50,000x reduction in work.',
    }),
    outputEx({
      slug: 'output-binary-trace',
      code: code`
        const arr = [1, 3, 5, 7, 9, 11, 13, 15];
        const target = 11;
        let lo = 0;
        let hi = arr.length - 1;
        while (lo <= hi) {
          const mid = Math.floor((lo + hi) / 2);
          console.log('probe index ' + mid + ' -> ' + arr[mid]);
          if (arr[mid] === target) {
            console.log('found at ' + mid);
            break;
          }
          if (arr[mid] < target) lo = mid + 1;
          else hi = mid - 1;
        }
      `,
      skills: ['binary-search'],
      hints: ['First mid is floor((0 + 7) / 2) = 3. Is arr[3] below or above 11?'],
      explanation:
        'Probe 1: mid 3, value 7, too small, so lo becomes 4. Probe 2: mid is floor((4 + 7) / 2) = 5, value 11 — found. Two probes locate the target in an 8-element array; linear search would have taken six. Tracing lo/mid/hi by hand like this is the best defense against off-by-one bugs.',
    }),
    fnEx({
      slug: 'linear-search',
      title: 'linearSearch',
      prompt:
        'Export `linearSearch(arr, target)` returning the index of the FIRST element strictly equal (`===`) to `target`, or `-1` when absent. Do not use `indexOf` — write the loop yourself.',
      fn: 'linearSearch',
      cases: [
        { args: [[4, 2, 7, 2], 2], expect: 1 },
        { args: [['a', 'b'], 'b'], expect: 1 },
        { args: [[1, 2, 3], 9], expect: -1 },
        { args: [[], 5], expect: -1 },
      ],
      difficulty: 2,
      skills: ['linear-search'],
      starter: 'export function linearSearch(arr, target) {\n  // your code here\n}\n',
      solution: code`
        export function linearSearch(arr, target) {
          for (let i = 0; i < arr.length; i++) {
            if (arr[i] === target) return i;
          }
          return -1;
        }
      `,
      hints: ['Loop over indexes; return the first i where arr[i] === target.', 'Return -1 only AFTER the loop finishes.'],
      explanation:
        'Returning from inside the loop stops at the first match, which also makes the "first index" contract automatic. The -1 return must sit after the loop — inside an else branch it would fire on the very first non-matching element. This is the exact algorithm behind indexOf.',
    }),
    fnEx({
      slug: 'linear-search-all',
      title: 'linearSearchAll',
      prompt:
        'Export `linearSearchAll(arr, target)` returning an array of ALL indexes whose element is strictly equal to `target` (ascending order), or `[]` when absent.',
      fn: 'linearSearchAll',
      cases: [
        { args: [[1, 2, 1, 3, 1], 1], expect: [0, 2, 4] },
        { args: [[4, 5], 9], expect: [] },
        { args: [['a'], 'a'], expect: [0] },
      ],
      difficulty: 2,
      skills: ['linear-search'],
      starter: 'export function linearSearchAll(arr, target) {\n  // your code here\n}\n',
      solution: code`
        export function linearSearchAll(arr, target) {
          const hits = [];
          for (let i = 0; i < arr.length; i++) {
            if (arr[i] === target) hits.push(i);
          }
          return hits;
        }
      `,
      hints: ["This is a linear scan that does not stop at the first match.", 'Collect matches instead of returning early.'],
      explanation:
        'Find-all cannot return early — it must scan the whole array every time, so it is Θ(n) in every case, not just the worst one. Collecting into an array and returning it once keeps the single-pass structure; the empty-result case needs no special code because the accumulator starts empty.',
    }),
    fnEx({
      slug: 'binary-search',
      title: 'binarySearch',
      prompt:
        'Export `binarySearch(arr, target)` for a SORTED ascending array of numbers, returning the index of `target` or `-1` when absent. Use the lo/hi/mid window — no `indexOf`.',
      fn: 'binarySearch',
      cases: [
        { args: [[1, 3, 5, 7, 9, 11], 9], expect: 4 },
        { args: [[1, 3, 5], 2], expect: -1 },
        { args: [[42], 42], expect: 0 },
        { args: [[], 5], expect: -1 },
      ],
      difficulty: 2,
      skills: ['binary-search'],
      starter: code`
        export function binarySearch(arr, target) {
          // let lo = 0, hi = arr.length - 1;
          // while the window is non-empty, probe the middle...
          // your code here
        }
      `,
      solution: code`
        export function binarySearch(arr, target) {
          let lo = 0;
          let hi = arr.length - 1;
          while (lo <= hi) {
            const mid = Math.floor((lo + hi) / 2);
            if (arr[mid] === target) return mid;
            if (arr[mid] < target) lo = mid + 1;
            else hi = mid - 1;
          }
          return -1;
        }
      `,
      hints: [
        'Keep inclusive bounds lo and hi; loop while lo <= hi.',
        'After comparing arr[mid], move to mid + 1 or mid - 1 — never to mid itself.',
      ],
      explanation:
        'The invariant is that the target, if present, lies within indexes lo..hi. Each probe either finds it or shrinks the window by at least one (mid + 1 / mid - 1 guarantee progress, preventing the classic infinite loop). When lo passes hi the window is empty, so -1 is the only honest answer. Empty arrays work for free: lo=0 > hi=-1 skips the loop entirely.',
    }),
    fnEx({
      slug: 'binary-steps',
      reviewOf: 'algorithms/complexity/search-basics/search-compare',
      title: 'binarySteps',
      prompt: code`
        Export \`binarySteps(arr, target)\` counting how many PROBES the standard binary search
        makes on the sorted array before stopping. Use exactly this algorithm: \`lo = 0\`,
        \`hi = arr.length - 1\`; while \`lo <= hi\`: \`mid = Math.floor((lo + hi) / 2)\`, inspecting
        \`arr[mid]\` counts as one probe; stop when equal, else move \`lo\` to \`mid + 1\` or \`hi\`
        to \`mid - 1\`. Return the probe count (whether or not the target was found).
      `,
      fn: 'binarySteps',
      cases: [
        { args: [[2, 4, 6, 8, 10], 10], expect: 3 },
        { args: [[2, 4, 6, 8, 10], 2], expect: 2 },
        { args: [[2, 4, 6, 8, 10], 5], expect: 3 },
        { args: [[42], 42], expect: 1 },
      ],
      difficulty: 2,
      skills: ['binary-search', 'big-o'],
      starter: 'export function binarySteps(arr, target) {\n  // your code here\n}\n',
      solution: code`
        export function binarySteps(arr, target) {
          let lo = 0;
          let hi = arr.length - 1;
          let probes = 0;
          while (lo <= hi) {
            const mid = Math.floor((lo + hi) / 2);
            probes++;
            if (arr[mid] === target) return probes;
            if (arr[mid] < target) lo = mid + 1;
            else hi = mid - 1;
          }
          return probes;
        }
      `,
      hints: ["Count a probe every time you read arr[mid], including the probe that finds the target.", 'It is binarySearch with a counter: increment once per mid inspection.'],
      explanation:
        'Instrumenting an algorithm with a counter turns Big-O from theory into measurement: 5 elements never need more than 3 probes because ceil(log2(5 + 1)) = 3. Note the miss case costs the same as a deep hit — binary search does not pay extra for absence, unlike linear search which always pays full price for it.',
    }),
    fnEx({
      slug: 'first-true',
      title: 'firstTrue',
      prompt: code`
        Export \`firstTrue(flags)\` for a boolean array shaped like
        \`[false, false, ..., true, true]\` (every false before every true).
        Return the index of the FIRST \`true\`, or \`-1\` if there are no trues.
        Use a binary search over the boundary, not a linear scan.
      `,
      fn: 'firstTrue',
      cases: [
        { args: [[false, false, true, true]], expect: 2 },
        { args: [[false, false]], expect: -1 },
        { args: [[true]], expect: 0 },
        { args: [[]], expect: -1 },
      ],
      difficulty: 2,
      skills: ['binary-search'],
      starter: 'export function firstTrue(flags) {\n  // your code here\n}\n',
      solution: code`
        export function firstTrue(flags) {
          let lo = 0;
          let hi = flags.length;
          while (lo < hi) {
            const mid = Math.floor((lo + hi) / 2);
            if (flags[mid]) hi = mid;
            else lo = mid + 1;
          }
          return lo === flags.length ? -1 : lo;
        }
      `,
      hints: [
        'You are searching for a boundary, not a value: the first index where the flag flips.',
        'If flags[mid] is true, the boundary is at mid or left of it (hi = mid); if false, it is right of mid (lo = mid + 1).',
      ],
      explanation:
        'This is binary search generalized to a monotonic condition: everything false, then everything true. When flags[mid] is true, mid itself might be the answer, so hi = mid keeps it in the window; a false at mid can never be the answer, so lo = mid + 1 excludes it. The loop ends with lo at the boundary — the same pattern powers "first version that fails" bisection and lowerBound later in this course.',
    }),
    fnEx({
      slug: 'search-compare',
      title: 'Challenge: searchCompare',
      prompt: code`
        Export \`searchCompare(arr, target)\` for a sorted ascending number array. Run BOTH
        searches and return \`{ index, linearOps, binaryOps }\`:
        - \`linearOps\`: comparisons a left-to-right linear search makes (stops at first match;
          \`arr.length\` when absent)
        - \`binaryOps\`: probes of the standard binary search (lo/hi inclusive,
          \`mid = Math.floor((lo + hi) / 2)\`, stop on equal, else mid+1 / mid-1)
        - \`index\`: the target's index, or \`-1\` when absent
      `,
      fn: 'searchCompare',
      cases: [
        { args: [[1, 3, 5, 7, 9, 11, 13, 15], 15], expect: { index: 7, linearOps: 8, binaryOps: 4 } },
        { args: [[1, 3, 5, 7, 9, 11, 13, 15], 1], expect: { index: 0, linearOps: 1, binaryOps: 3 } },
        { args: [[1, 3, 5, 7, 9, 11, 13, 15], 4], expect: { index: -1, linearOps: 8, binaryOps: 3 } },
      ],
      difficulty: 3,
      skills: ['binary-search', 'linear-search', 'big-o'],
      starter: code`
        export function searchCompare(arr, target) {
          // run a counting linear search, then a counting binary search,
          // and return { index, linearOps, binaryOps }
          // your code here
        }
      `,
      solution: code`
        export function searchCompare(arr, target) {
          let linearOps = 0;
          let index = -1;
          for (let i = 0; i < arr.length; i++) {
            linearOps++;
            if (arr[i] === target) {
              index = i;
              break;
            }
          }
          let binaryOps = 0;
          let lo = 0;
          let hi = arr.length - 1;
          while (lo <= hi) {
            const mid = Math.floor((lo + hi) / 2);
            binaryOps++;
            if (arr[mid] === target) break;
            if (arr[mid] < target) lo = mid + 1;
            else hi = mid - 1;
          }
          return { index, linearOps, binaryOps };
        }
      `,
      hints: [
        'Write the two counting searches separately, then combine the results in one object.',
        'Linear: break on first match, counting every comparison including the matching one.',
        'The index can come from either search — the linear one is simplest.',
      ],
      explanation:
        'Side-by-side instrumentation makes the trade-off visible: linear search is cheap near the front (1 op for the first element) but pays n for the back or for misses, while binary search pays about log2(n) every time regardless. Notice the miss case: linear 8, binary 3 — the gap widens dramatically as arrays grow, which is why sorted-plus-binary-search is a standard preprocessing pattern.',
    }),
  ]
);

export default module_('complexity', 'Complexity & Search Basics', [bigOLesson, searchBasicsLesson]);
