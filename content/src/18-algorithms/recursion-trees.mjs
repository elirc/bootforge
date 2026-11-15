import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// ---------- Lesson: recursion & memoization ----------

const recursionLesson = lesson(
  'recursion',
  'Recursion & memoization',
  `
## A function that calls itself — carefully

Every recursive function has two parts: a **base case** that answers the smallest inputs directly, and a **recursive case** that solves the problem in terms of a SMALLER version of itself. Miss the base case, or fail to shrink the input, and the calls never stop — JavaScript throws \`RangeError: Maximum call stack size exceeded\`.

Walk through \`sumTo(3)\`, which adds 1 + 2 + ... + n:

\`\`\`js
function sumTo(n) {
  if (n <= 0) return 0;        // base case: nothing to add
  return n + sumTo(n - 1);     // recursive case: n plus the smaller sum
}
// sumTo(3)
//   = 3 + sumTo(2)
//   = 3 + (2 + sumTo(1))
//   = 3 + (2 + (1 + sumTo(0)))
//   = 3 + (2 + (1 + 0)) = 6
\`\`\`

Each call waits on the call stack for its smaller sub-call to finish, then adds its own \`n\` on the way back up. The input shrinks by 1 every level, so the base case is guaranteed to arrive.

Recursion turns dangerous when the same subproblem is solved repeatedly. Naive \`fib(n)\` calls \`fib(n-1)\` AND \`fib(n-2)\`, and those two repeat each other's work — the call count roughly DOUBLES per level, O(2^n). **Memoization** fixes it: cache each computed answer in a map keyed by the input, and return the cached answer on repeat calls. Same recursion, now O(n), because each distinct input is computed once.

### Common mistakes

- No base case, or a base case the recursion can step over (e.g. checking \`n === 0\` but calling with \`n - 2\`).
- Recursing on the SAME input instead of a smaller one — infinite recursion with no progress.
- Memoizing but forgetting to pass the cache down into the recursive calls, so every level starts a fresh cache.
`,
  [
    quiz({
      slug: 'quiz-base-case',
      prompt: 'What happens when a recursive function in JavaScript has no reachable base case?',
      options: [
        'It quietly returns undefined once the engine gives up on it',
        'It loops forever silently',
        'It throws a RangeError when the call stack overflows',
        'The engine automatically converts it to a loop',
      ],
      answer: 2,
      skills: ['recursion'],
      hints: ['Every pending call occupies a stack frame — and the stack is finite.'],
      explanation:
        'Each unfinished call holds a frame on the call stack. With no base case to stop the descent, frames pile up until the engine hits its stack limit and throws RangeError: Maximum call stack size exceeded. It is a loud crash, not a silent hang — which is actually helpful, because the stack trace points straight at the runaway function.',
    }),
    quiz({
      slug: 'quiz-memo-payoff',
      prompt: 'Naive recursive `fib(n)` is roughly O(2^n). What does memoization change it to, and why?',
      options: [
        'O(n log n), because the cache must be kept sorted',
        'O(n), because each distinct input is computed once and repeats become O(1) cache hits',
        'O(1), because every call becomes a lookup',
        'Still O(2^n) — memoization only saves memory',
      ],
      answer: 1,
      skills: ['recursion', 'memoization', 'big-o'],
      hints: ['How many DISTINCT inputs does fib(n) ever see? What does a repeat call cost with a cache?'],
      explanation:
        'fib(n) only ever needs the n + 1 distinct inputs 0..n. Memoization computes each exactly once and answers every repeat from the cache in O(1), so total work collapses from exponential to linear. The first call still pays real computation; it is the avalanche of REPEATED subproblems that disappears.',
    }),
    outputEx({
      slug: 'output-call-unwind',
      code: code`
        function countdown(n) {
          console.log('enter ' + n);
          if (n > 0) {
            countdown(n - 1);
          }
          console.log('exit ' + n);
        }
        countdown(2);
      `,
      skills: ['recursion'],
      hints: ['All the "enter" lines print on the way DOWN; the "exit" lines print on the way back UP — in reverse.'],
      explanation:
        "The descent prints enter 2, enter 1, enter 0; then the base case is reached and the stack unwinds, printing exit 0, exit 1, exit 2 — exits in REVERSE order of entries, because the deepest call finishes first. Code before the recursive call runs top-down; code after it runs bottom-up. That positioning choice is the whole difference between pre-order and post-order processing.",
    }),
    ...variants(
      [
        {
          slug: 'sum-to',
          fn: 'sumTo',
          desc: 'returns the sum `1 + 2 + ... + n` computed RECURSIVELY (no loops, no formula); `n <= 0` returns 0',
          cases: [
            { args: [0], expect: 0 },
            { args: [1], expect: 1 },
            { args: [5], expect: 15 },
            { args: [100], expect: 5050 },
          ],
          sol: 'export function sumTo(n) {\n  if (n <= 0) return 0;\n  return n + sumTo(n - 1);\n}',
          hint: 'Base case: n <= 0 is 0. Recursive case: n + sumTo(n - 1).',
          why: 'The recursive definition mirrors the math: the sum to n IS n plus the sum to n - 1, bottoming out at 0. Each call shrinks n by exactly 1, so the base case is always reached. Using <= rather than === in the base case is cheap insurance against negative inputs that would otherwise recurse forever.',
        },
        {
          slug: 'factorial',
          fn: 'factorial',
          desc: 'returns `n!` (n factorial) recursively: `factorial(5)` → `120`, and `factorial(0)` → `1` by definition',
          cases: [
            { args: [0], expect: 1 },
            { args: [1], expect: 1 },
            { args: [5], expect: 120 },
            { args: [10], expect: 3628800 },
          ],
          sol: 'export function factorial(n) {\n  if (n <= 1) return 1;\n  return n * factorial(n - 1);\n}',
          hint: 'Base case: 0! and 1! are both 1. Recursive case: n * factorial(n - 1).',
          why: 'factorial has the same skeleton as sumTo with * instead of + — recognizing that shared shape (base value, combine step, shrink step) is the real lesson. The base value differs for a reason: 1 is the identity for multiplication as 0 is for addition, so the base case contributes nothing extra to the combine.',
        },
        {
          slug: 'sum-nested',
          fn: 'sumNested',
          desc: 'takes an array whose elements are numbers OR nested arrays (any depth) and returns the total of every number: `sumNested([1, [2, [3], 4]])` → `10`',
          cases: [
            { args: [[1, [2, [3], 4]]], expect: 10 },
            { args: [[]], expect: 0 },
            { args: [[[], [[]]]], expect: 0 },
            { args: [[5]], expect: 5 },
          ],
          sol: 'export function sumNested(arr) {\n  let total = 0;\n  for (const item of arr) {\n    if (Array.isArray(item)) total += sumNested(item);\n    else total += item;\n  }\n  return total;\n}',
          nudge: "Each element is a number or another array of the same shape, and that second case is where the recursion goes.",
          hint: 'Loop over the items; numbers add directly, arrays add their OWN sumNested result.',
          why: 'The data is recursive (arrays inside arrays), so the cleanest code is too: a number contributes itself, an array contributes its recursive sum. The loop handles breadth, recursion handles depth. No explicit base case line is needed — an empty array simply skips the loop and returns 0, the accumulator\'s start value.',
        },
        {
          slug: 'flatten-deep',
          fn: 'flattenDeep',
          desc: 'fully flattens an arbitrarily nested array into a single-level NEW array, preserving left-to-right order: `flattenDeep([1, [2, [3, [4]]]])` → `[1, 2, 3, 4]`. Write the recursion yourself — no `.flat(Infinity)`',
          cases: [
            { args: [[1, [2, [3, [4]]]]], expect: [1, 2, 3, 4] },
            { args: [[]], expect: [] },
            { args: [[[1], [2], [3]]], expect: [1, 2, 3] },
            { args: [[1, [], 2]], expect: [1, 2] },
          ],
          sol: 'export function flattenDeep(arr) {\n  const out = [];\n  for (const item of arr) {\n    if (Array.isArray(item)) out.push(...flattenDeep(item));\n    else out.push(item);\n  }\n  return out;\n}',
          nudge: "A plain number goes straight into the result; an array has to be flattened first.",
          hint: 'Same shape as sumNested, but the combine step is push/spread instead of +.',
          why: 'flattenDeep and sumNested are the SAME traversal with a different combine: spread-push collects where += accumulated. Left-to-right order is preserved because the loop visits items in order and each recursive result is spliced in before the loop moves on. This structure-walking pattern is exactly what .flat(Infinity) does under the hood.',
        },
        {
          slug: 'fib-calls',
          fn: 'fibCalls',
          desc: 'returns how many function CALLS the naive recursive fibonacci makes for input `n` — counting the initial call — where naive fib is: `fib(n) = n` for `n < 2`, else `fib(n-1) + fib(n-2)`. Each call to fib counts as 1, so `fibCalls(n)` is `1` for `n < 2`, else `1 + fibCalls(n-1) + fibCalls(n-2)`',
          cases: [
            { args: [0], expect: 1 },
            { args: [1], expect: 1 },
            { args: [5], expect: 15 },
            { args: [10], expect: 177 },
          ],
          sol: 'export function fibCalls(n) {\n  if (n < 2) return 1;\n  return 1 + fibCalls(n - 1) + fibCalls(n - 2);\n}',
          nudge: "Count calls, not the Fibonacci value. Work out fibCalls(2) by hand: the call itself plus fib(1) and fib(0).",
          hint: 'The call count satisfies its own recurrence: 1 (for this call) plus the counts of the two sub-calls.',
          why: 'The call count obeys the same recurrence as fib itself, plus one for the current frame — so it GROWS like fib, i.e. exponentially: 15 calls for n=5, 177 for n=10, and over 2.6 billion for n=45. Measuring the explosion is the most convincing argument for memoization you will ever see, and it needed no timers — just counting.',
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
          skills: ['recursion'],
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          reviewOf: p.reviewOf,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'grid-paths',
      title: 'Memoized grid paths',
      prompt: code`
        A robot starts in the top-left cell of a grid with \`rows\` rows and \`cols\` columns and
        must reach the bottom-right cell, moving only RIGHT or DOWN one cell at a time.
        Export \`gridPaths(rows, cols)\` returning how many distinct routes exist.

        - A grid with 0 rows or 0 columns has no cells: return \`0\`.
        - A single row or a single column has exactly \`1\` route.
        - Otherwise the first move is either down (leaving a \`(rows - 1) x cols\` grid) or right
          (leaving a \`rows x (cols - 1)\` grid), so the count is the sum of those two.

        The plain recursion is exponential and will TIME OUT on the 18 x 18 test. Memoize with
        a cache whose key combines BOTH dimensions (for example \`\${rows},\${cols}\`), shared
        across the recursive calls.
      `,
      fn: 'gridPaths',
      cases: [
        { args: [1, 1], expect: 1 },
        { args: [0, 5], expect: 0 },
        { args: [2, 2], expect: 2 },
        { args: [3, 3], expect: 6 },
        { args: [3, 7], expect: 28 },
        { args: [18, 18], expect: 2333606220 },
      ],
      difficulty: 2,
      skills: ['recursion', 'memoization'],
      reviewOf: 'algorithms/recursion-trees/recursion/memo-fib',
      starter: code`
        export function gridPaths(rows, cols, memo = new Map()) {
          // base cases: an empty grid, then a single row or column
          // build a key from BOTH dimensions; return a cached answer if present
          // otherwise compute down + right, store it, return it
          // your code here
        }
      `,
      solution: code`
        export function gridPaths(rows, cols, memo = new Map()) {
          if (rows === 0 || cols === 0) return 0;
          if (rows === 1 || cols === 1) return 1;
          const key = rows + ',' + cols;
          if (memo.has(key)) return memo.get(key);
          const total = gridPaths(rows - 1, cols, memo) + gridPaths(rows, cols - 1, memo);
          memo.set(key, total);
          return total;
        }
      `,
      hints: [
        'Write the plain recursion first: gridPaths(rows - 1, cols) + gridPaths(rows, cols - 1).',
        'Many (rows, cols) pairs are reached by different routes, so the same subproblem is solved again and again.',
        'Key the cache on both numbers, e.g. rows + "," + cols, and pass the same memo into both recursive calls.',
      ],
      explanation:
        'Unlike fib, the subproblems here are identified by TWO numbers, so the cache key must encode both: keying on rows alone would hand a 3 x 7 answer back for a 3 x 2 question. Once every (rows, cols) pair is computed only once, the work drops from exponential to rows x cols cache entries, and 18 x 18 finishes instantly. The 0-row base case is checked before the 1-row case so an empty grid never counts as one route.',
    }),
    fnEx({
      slug: 'memo-fib',
      title: 'Challenge: memoized fibonacci',
      prompt: code`
        Export \`fib(n)\` returning the n-th Fibonacci number (\`fib(0) = 0\`, \`fib(1) = 1\`,
        then each number is the sum of the previous two) — fast enough for \`n = 50\`.

        Naive recursion makes ~2^n calls and will TIME OUT on the n = 50 test. Memoize:
        give the function a cache parameter (\`fib(n, memo = {})\`), store each computed
        result in it, pass the SAME cache into the recursive calls, and return cached
        answers immediately. (An iterative loop also works — but try the memo first.)
      `,
      fn: 'fib',
      cases: [
        { args: [0], expect: 0 },
        { args: [1], expect: 1 },
        { args: [10], expect: 55 },
        { args: [30], expect: 832040 },
        { args: [50], expect: 12586269025 },
      ],
      difficulty: 3,
      skills: ['recursion', 'memoization'],
      starter: code`
        export function fib(n, memo = {}) {
          // base cases, then: check the cache, compute once, store, return
          // your code here
        }
      `,
      solution: code`
        export function fib(n, memo = {}) {
          if (n < 2) return n;
          if (memo[n] !== undefined) return memo[n];
          memo[n] = fib(n - 1, memo) + fib(n - 2, memo);
          return memo[n];
        }
      `,
      hints: [
        'Three steps before computing: base case (n < 2 returns n), then "is memo[n] already filled?".',
        'Pass memo into BOTH recursive calls — a fresh {} per call caches nothing.',
        'Store the result in memo[n] before returning so every later request for n is O(1).',
      ],
      explanation:
        'The cache turns a tree of ~2^n calls into a chain of n distinct computations: fib(k) is computed the first time it is needed and every other request hits memo[k] in O(1). Passing the cache as a default parameter keeps the function self-contained while letting all recursive calls SHARE one cache — the classic bug is creating a new {} at each level, which caches nothing. The n = 50 test is the enforcer: naive recursion makes ~40 billion calls and times out; memoized, it is 51 computations. (fib(50) = 12,586,269,025 still fits safely in a JS number.)',
    }),
  ]
);

// ---------- Lesson: trees as plain objects ----------

// Shared fixture trees for the exercises (JSON-serializable plain objects).
const T1 = {
  value: 1,
  children: [
    { value: 2, children: [{ value: 4, children: [] }, { value: 5, children: [] }] },
    { value: 3, children: [] },
  ],
};
const LEAF = { value: 7, children: [] };
const CHAIN = { value: 1, children: [{ value: 2, children: [{ value: 3, children: [] }] }] };
const TNEG = {
  value: -5,
  children: [
    { value: -9, children: [] },
    { value: -2, children: [{ value: -7, children: [] }] },
  ],
};

const treesLesson = lesson(
  'trees',
  'Trees as plain objects',
  `
## Recursion's natural habitat

A **tree** here is a plain object: \`{ value, children }\`, where \`children\` is an array of more such nodes (empty for a **leaf**). File systems, DOM elements, comment threads, org charts — all this shape. Because the structure is recursive, every tree algorithm is the same two-step: handle THIS node, recurse into the children.

Walk through summing this tree:

\`\`\`js
const tree = {
  value: 1,
  children: [
    { value: 2, children: [{ value: 4, children: [] }, { value: 5, children: [] }] },
    { value: 3, children: [] },
  ],
};

function treeSum(node) {
  let total = node.value;                // 1) count this node
  for (const child of node.children) {
    total += treeSum(child);             // 2) add each subtree's sum
  }
  return total;
}
// treeSum(tree): 1 + (2 + 4 + 5) + 3 = 15
\`\`\`

Line by line: the node contributes its own value, then each child contributes its entire subtree's sum — the recursion treats every child as the root of its own smaller tree. A leaf's loop body never runs, so the leaf returns just its value: the base case is IMPLICIT in the empty children array.

Visiting the node's value BEFORE its children is **pre-order** traversal (the order you read an outline). **Depth** counts levels: a lone leaf has depth 1, and a node's depth is 1 + the deepest child.

### Common mistakes

- Only recursing into \`children[0]\` or forgetting the loop entirely — every child subtree counts.
- Confusing node COUNT with DEPTH: a chain of 3 nodes and a root with 2 children both have 3 nodes, but depths 3 and 2.
- Writing a base case like \`if (!node) return\` and then never needing it — with this shape, the empty \`children\` array ends the recursion naturally.
`,
  [
    quiz({
      slug: 'quiz-depth-vs-count',
      prompt:
        'A tree is a root whose two children are both leaves (3 nodes total). Using "a lone leaf has depth 1", what is its depth?',
      options: ['1', '2', '3', '0'],
      answer: 1,
      skills: ['trees'],
      hints: ['Depth counts LEVELS from root to the deepest leaf, not nodes overall.'],
      explanation:
        'Depth is the longest root-to-leaf path measured in levels: the root is level 1, its leaf children are level 2 — depth 2 regardless of having one child or ten. Node count (3) is a different measurement that happens to be close on small trees, which is exactly why the two get confused.',
    }),
    outputEx({
      slug: 'output-tree-walk',
      code: code`
        const tree = {
          value: 'A',
          children: [
            { value: 'B', children: [{ value: 'D', children: [] }] },
            { value: 'C', children: [] },
          ],
        };
        function walk(node, indent) {
          console.log(indent + node.value);
          for (const child of node.children) {
            walk(child, indent + '-');
          }
        }
        walk(tree, '');
      `,
      skills: ['trees', 'recursion'],
      hints: ["Pre-order: print the node FIRST, then recurse. B's whole subtree prints before C."],
      explanation:
        "Pre-order visits a node before its children, and finishes a child's ENTIRE subtree before moving to the next sibling: A, then B, then B's child D, and only then C. The growing indent string makes the recursion depth visible — each level adds one dash. This is exactly how outlines, file explorers, and JSON pretty-printers linearize trees.",
    }),
    ...variants(
      [
        {
          slug: 'count-nodes',
          fn: 'countNodes',
          desc: 'returns the TOTAL number of nodes in a `{ value, children }` tree (the root counts)',
          cases: [
            { args: [T1], expect: 5 },
            { args: [LEAF], expect: 1 },
            { args: [CHAIN], expect: 3 },
          ],
          sol: 'export function countNodes(tree) {\n  let count = 1;\n  for (const child of tree.children) {\n    count += countNodes(child);\n  }\n  return count;\n}',
          nudge: "A leaf has no children, so its count is just itself. Build up from there.",
          hint: 'This node is 1; add the counts of every child subtree.',
          why: 'The decomposition is "me plus all my subtrees": start the counter at 1 for the current node and add each child\'s recursive total. Leaves return 1 because their loop never runs. Every node is visited exactly once, so the cost is O(n) — true of all the traversals in this lesson.',
        },
        {
          slug: 'tree-sum',
          fn: 'treeSum',
          desc: 'returns the sum of every `value` in a `{ value, children }` tree of numbers',
          cases: [
            { args: [T1], expect: 15 },
            { args: [LEAF], expect: 7 },
            { args: [TNEG], expect: -23 },
          ],
          sol: 'export function treeSum(tree) {\n  let total = tree.value;\n  for (const child of tree.children) {\n    total += treeSum(child);\n  }\n  return total;\n}',
          hint: 'Start from this node\'s value, then add each child subtree\'s sum.',
          why: 'Identical skeleton to countNodes with the seed changed from 1 to node.value — the traversal is a reusable template where only the "combine" varies. The negative-values tree checks that nothing silently filters or clamps: -5 + -9 + -2 + -7 = -23.',
        },
        {
          slug: 'tree-depth',
          fn: 'treeDepth',
          desc: 'returns the depth of a `{ value, children }` tree: a lone leaf has depth 1, and a node\'s depth is 1 + the LARGEST depth among its children',
          cases: [
            { args: [T1], expect: 3 },
            { args: [LEAF], expect: 1 },
            { args: [CHAIN], expect: 3 },
          ],
          sol: 'export function treeDepth(tree) {\n  let deepest = 0;\n  for (const child of tree.children) {\n    const d = treeDepth(child);\n    if (d > deepest) deepest = d;\n  }\n  return deepest + 1;\n}',
          nudge: "Only the deepest child decides this node's depth.",
          hint: 'Take the max over the children\'s depths (0 when there are none) and add 1 for this level.',
          why: 'Unlike sum and count, depth combines children with MAX, not +: only the tallest subtree matters, plus one for the current level. A leaf gets max-of-nothing = 0, plus 1 — satisfying the "lone leaf is depth 1" contract without special-casing. T1 and CHAIN both have depth 3 despite different node counts, which is the depth-vs-count distinction made concrete.',
        },
        {
          slug: 'tree-contains',
          reviewOf: 'algorithms/recursion-trees/trees/path-to',
          fn: 'treeContains',
          desc: 'returns `true` when some node in the `{ value, children }` tree has `value === target`, else `false` (args: tree, target)',
          cases: [
            { args: [T1, 4], expect: true },
            { args: [T1, 99], expect: false },
            { args: [LEAF, 7], expect: true },
            { args: [TNEG, -7], expect: true },
          ],
          sol: 'export function treeContains(tree, target) {\n  if (tree.value === target) return true;\n  for (const child of tree.children) {\n    if (treeContains(child, target)) return true;\n  }\n  return false;\n}',
          nudge: "Either this node holds the target, or one of its subtrees does.",
          hint: 'Check this node first; then return true as soon as ANY child subtree reports a hit.',
          why: 'Search can stop early: returning true the moment a match surfaces aborts the remaining siblings\' subtrees, unlike sum/count which must visit everything. The pattern "if (recurse(child)) return true" propagates a deep hit straight up the call stack. Worst case (absent target) still visits all n nodes — there is no ordering to exploit in a general tree, unlike the sorted arrays binary search needs.',
        },
        {
          slug: 'collect-values',
          fn: 'collectValues',
          desc: 'returns an array of every `value` in the `{ value, children }` tree in PRE-ORDER: the node itself first, then each child\'s subtree left to right',
          cases: [
            { args: [T1], expect: [1, 2, 4, 5, 3] },
            { args: [LEAF], expect: [7] },
            { args: [CHAIN], expect: [1, 2, 3] },
          ],
          sol: 'export function collectValues(tree) {\n  const out = [tree.value];\n  for (const child of tree.children) {\n    out.push(...collectValues(child));\n  }\n  return out;\n}',
          nudge: "Pre-order means the node's own value comes before anything from its children.",
          hint: 'Seed the result with this node\'s value, then append each child\'s collected array in order.',
          why: 'Placing tree.value FIRST in the output array is what makes this pre-order; moving it after the loop would produce post-order. The spread-push splices each child\'s entire flattened subtree before the next sibling starts, matching the printed walk from the output exercise: 1, then all of 2\'s subtree (2, 4, 5), then 3.',
        },
        {
          slug: 'max-value',
          fn: 'maxValue',
          desc: 'returns the LARGEST `value` anywhere in a `{ value, children }` tree of numbers (works when all values are negative — do not seed with 0)',
          cases: [
            { args: [T1], expect: 5 },
            { args: [TNEG], expect: -2 },
            { args: [LEAF], expect: 7 },
          ],
          sol: 'export function maxValue(tree) {\n  let best = tree.value;\n  for (const child of tree.children) {\n    const m = maxValue(child);\n    if (m > best) best = m;\n  }\n  return best;\n}',
          nudge: "Picture a tree whose values are all negative. Which starting value for the maximum is always safe?",
          hint: 'Seed best with THIS node\'s value (not 0), then challenge it with each child subtree\'s max.',
          why: 'Seeding with tree.value instead of 0 (or -Infinity hacks) makes the all-negative tree correct: TNEG\'s answer is -2, which a zero seed would wrongly beat. This is the same "initialize from real data, not a made-up neutral value" lesson as maxWindowSum initializing from the first window.',
        },
        {
          slug: 'count-leaves',
          fn: 'countLeaves',
          desc: 'returns how many LEAF nodes (nodes whose `children` array is empty) the `{ value, children }` tree contains',
          cases: [
            { args: [T1], expect: 3 },
            { args: [LEAF], expect: 1 },
            { args: [CHAIN], expect: 1 },
          ],
          sol: 'export function countLeaves(tree) {\n  if (tree.children.length === 0) return 1;\n  let count = 0;\n  for (const child of tree.children) {\n    count += countLeaves(child);\n  }\n  return count;\n}',
          hint: 'A node with no children IS one leaf; otherwise sum the leaf counts of the children (the node itself contributes 0).',
          why: 'Here the base case is explicit and the recursive case contributes NOTHING for the current node — only leaves score. Contrast with countNodes where every node scored 1. T1 has leaves 4, 5, and 3; the 3-node CHAIN has just one leaf at the bottom. Choosing what each node contributes is how one traversal template yields many different measurements.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}. Trees are plain objects shaped \`{ value, children }\` where \`children\` is an array of child nodes (empty for leaves).`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          skills: ['trees', 'recursion'],
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          reviewOf: p.reviewOf,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'path-to',
      title: 'Challenge: pathTo',
      prompt: code`
        Export \`pathTo(tree, target)\` returning the array of values along the path from the
        ROOT to the first node (in pre-order) whose \`value === target\` — or \`null\` when the
        target is absent. Trees are \`{ value, children }\` objects.

        For the tree 1 → (2 → (4, 5), 3): \`pathTo(tree, 5)\` → \`[1, 2, 5]\`,
        \`pathTo(tree, 1)\` → \`[1]\`, \`pathTo(tree, 99)\` → \`null\`.
      `,
      fn: 'pathTo',
      cases: [
        { args: [T1, 5], expect: [1, 2, 5] },
        { args: [T1, 1], expect: [1] },
        { args: [T1, 3], expect: [1, 3] },
        { args: [T1, 99], expect: null },
      ],
      difficulty: 3,
      skills: ['trees', 'recursion'],
      starter: code`
        export function pathTo(tree, target) {
          // found here? the path is just [tree.value]
          // otherwise: if a child subtree returns a path, prepend this node's value
          // no child found it? null
          // your code here
        }
      `,
      solution: code`
        export function pathTo(tree, target) {
          if (tree.value === target) return [tree.value];
          for (const child of tree.children) {
            const sub = pathTo(child, target);
            if (sub !== null) return [tree.value, ...sub];
          }
          return null;
        }
      `,
      hints: [
        'Base case: this node IS the target — return a one-element path.',
        'Recurse into each child; a non-null result means the target lives in that subtree.',
        'Prepend the current value to the child\'s path on the way back up: [tree.value, ...sub].',
      ],
      explanation:
        'The path is assembled on the UNWIND: each level that hears "found below me" prepends its own value to the partial path bubbling up, so the array builds root-first without any shared mutable state. Returning null for a miss lets the parent cleanly try the next sibling — the null/array distinction doubles as the control flow. Checking the node before its children makes the "first in pre-order" tie-break automatic when duplicate values exist.',
    }),
  ]
);

export default module_('recursion-trees', 'Recursion & Trees', [recursionLesson, treesLesson]);
