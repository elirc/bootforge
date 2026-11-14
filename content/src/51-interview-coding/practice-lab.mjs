import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole Coding Interview Patterns course, reviewed through six teaching methods.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from this course. **Answer it in your head, or out loud, before you flip.** Out loud is better here: an interview is spoken, and saying the idea in a sentence is exactly the skill you are building. Pulling the answer out of memory is the practice; rereading notes builds much weaker memories.

After flipping, rate yourself honestly:

- **Again**: you could not produce the answer, or it was wrong. The card comes back soon.
- **Got it**: you produced it with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *Why does a sliding window fail for "count subarrays with sum k" when numbers can be negative?*

1. Commit to an answer first, for example: "because the window gets too big".
2. Flip: a window relies on a monotonic rule. Growing the window must never make the sum smaller. With negatives, adding an element can lower the sum, so you cannot tell whether to grow or shrink. Prefix sums with a hash map are the fix.
3. Your answer sensed a problem but did not name the monotonic rule or the fix. Press **Again**. Next time the phrase "monotonic rule" will come back with it.

### Common mistakes

- Flipping immediately. Without a committed answer there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Memorizing pattern names without the *reason* each one works. Interviewers ask "why".
`, [
  flashcard({ slug: 'card-brute-first', front: 'Why should you state a brute-force solution before optimizing?', back: 'It proves you understand the problem, gives a correct fallback answer, and sets a baseline cost. Optimizing then means naming the repeated work in the brute force and removing it.', explanation: 'A correct slow answer beats a half-finished fast one, and the brute force is usually where the optimization idea comes from.' }),
  flashcard({ slug: 'card-prefix-map', front: 'How do prefix sums and a hash map count subarrays with sum k?', back: 'Keep a running prefix sum and a map of how often each prefix has appeared (seeded with `0 → 1`). At each step, add `count[prefix - k]` to the answer, then record the current prefix.', explanation: 'A subarray sum is the difference of two prefixes, so "sum is k" means "an earlier prefix equals prefix − k".' }),
  flashcard({ slug: 'card-two-pointer-proof', front: 'What must you be able to argue before moving one of two pointers?', back: 'That every pair you skip by moving it cannot be better than an answer you have already seen or will still see. For example, in container-with-most-water, pairs keeping the shorter line are narrower and capped by the same height.', explanation: 'The argument is what makes a greedy pointer move correct instead of a lucky guess.' }),
  flashcard({ slug: 'card-window-rule', front: 'What property must a problem have for a variable sliding window to work?', back: 'A monotonic rule: if a window is valid, every smaller window inside it is also valid (or, for "at least" rules, every larger window). Then grow-then-shrink never misses an answer.', explanation: 'Without monotonicity you cannot decide whether to grow or shrink, which is why exact sums with negatives need prefix sums instead.' }),
  flashcard({ slug: 'card-monotonic-stack', front: 'What does a monotonic stack hold during a "next greater element" scan, and why is the scan O(n)?', back: 'Indices of elements still waiting for a greater value, with values decreasing from bottom to top. Each index is pushed once and popped at most once, so the total work is O(n).', explanation: 'Indices (not values) let you write answers by position and compute distances.' }),
  flashcard({ slug: 'card-answer-search', front: 'What three things do you need for binary search on the answer?', back: 'A range that surely contains the answer, a `feasible(x)` check, and proof that feasibility is monotonic (once true, true for all larger x). Then find the first feasible x.', explanation: 'Phrases like "minimum capacity such that" or "smallest speed that" signal this pattern.' }),
  flashcard({ slug: 'card-interval-sort', front: 'When do you sort intervals by start, and when by end?', back: 'By **start** to merge or insert intervals. By **end** to keep the most non-overlapping intervals (the earliest finish leaves the most room).', explanation: 'Choosing the sort key is usually the whole insight in an interval problem.' }),
  flashcard({ slug: 'card-mark-on-enqueue', front: 'In BFS, why mark a node visited when you **enqueue** it rather than when you dequeue it?', back: 'Otherwise the same node can be added to the queue many times by different neighbours before it is processed, wasting time and memory.', explanation: 'Marking on enqueue guarantees each node enters the queue exactly once, which keeps BFS O(V + E).' }),
  flashcard({ slug: 'card-k-largest-heap', front: 'Which heap keeps the k **largest** values of a stream, and what is at its top?', back: 'A **min**-heap of size k. Its top is the smallest of the k largest, which is the k-th largest. When the heap exceeds k items, pop the top.', explanation: 'The top is the item you would evict, so the heap direction is the opposite of what the name suggests.' }),
  flashcard({ slug: 'card-dp-routine', front: 'What four things do you state before coding a DP solution?', back: '1. The state in words (`dp[i]` means ...). 2. The recurrence. 3. The base cases. 4. The order of computation (and any space optimization).', explanation: 'Most DP bugs come from a fuzzy state definition, so saying it in words first prevents them.' }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. You put them in order. It trains **structure**: which variable must exist first, what goes inside the loop, and where the answer is recorded. In interview patterns the order is often the whole trick: read the map before writing it, shrink the window before recording it, mark a cell before enqueuing it.

Some problems include **distractors**: plausible lines that do not belong. Leave them out.

### Worked example

Goal: the core of "best time to buy and sell", selling on day i. Scrambled:

\`\`\`js
  best = Math.max(best, prices[i] - minSoFar);
for (let i = 1; i < prices.length; i++) {
  minSoFar = Math.min(minSoFar, prices[i - 1]);
}
\`\`\`

Reasoning: the loop header comes first and the brace last. Inside, the cheapest buy must already include yesterday (\`prices[i - 1]\`) before you compute today's sale, so the minimum update comes first. If a distractor like \`minSoFar = prices[i - 1];\` appeared, you would leave it out: it forgets cheaper days before yesterday.

### Common mistakes

- Recording an answer before the state is valid (before shrinking a window, before a node is processed).
- Ignoring indentation. Deeper lines live inside blocks.
- Picking a distractor that "almost" works. Test it on a tiny example in your head.
`, [
  parsonsEx({
    slug: 'parsons-lab-profit', title: 'One-pass best profit', difficulty: 1,
    prompt: 'Arrange the lines into `maxProfit(prices)`, which sells on day `i` after buying on some earlier day.',
    lines: ['function maxProfit(prices) {', '  let minSoFar = Infinity, best = 0;', '  for (let i = 1; i < prices.length; i++) {', '    minSoFar = Math.min(minSoFar, prices[i - 1]);', '    best = Math.max(best, prices[i] - minSoFar);', '  }', '  return best;', '}'],
    distractors: ['    minSoFar = prices[i - 1];'],
    hints: ['Before selling on day i, the cheapest buy must include day i - 1.'],
    explanation: 'Each iteration first lets yesterday join the cheapest-buy candidates, then tries selling today. In the other order, yesterday would never be a buy option for today. Setting `minSoFar = prices[i - 1]` (the distractor) forgets cheaper days before yesterday.',
  }),
  parsonsEx({
    slug: 'parsons-lab-subarray-sum', title: 'Prefix sums with a map',
    prompt: 'Arrange the lines into the loop of `subarraySum(nums, k)`. `seen` starts as `new Map([[0, 1]])`.',
    lines: ['for (const x of nums) {', '  prefix += x;', '  count += seen.get(prefix - k) ?? 0;', '  seen.set(prefix, (seen.get(prefix) ?? 0) + 1);', '}'],
    distractors: ['  count += seen.get(k - prefix) ?? 0;'],
    hints: ['Update the prefix, then read the map, then write the map.'],
    explanation: 'The prefix must include `x` before looking up `prefix - k`, and the lookup must happen before recording the current prefix, or an empty subarray could count when k is 0. The distractor reverses the subtraction.',
  }),
  parsonsEx({
    slug: 'parsons-lab-koko', title: 'Binary search on speed',
    prompt: 'Arrange the lines into `minEatingSpeed(piles, h)`. A helper `hours(piles, k)` already returns the hours needed at speed `k`.',
    lines: ['function minEatingSpeed(piles, h) {', '  let lo = 1, hi = Math.max(...piles);', '  while (lo < hi) {', '    const mid = Math.floor((lo + hi) / 2);', '    if (hours(piles, mid) <= h) hi = mid;', '    else lo = mid + 1;', '  }', '  return lo;', '}'],
    distractors: ['  let lo = 0, hi = Math.max(...piles);'],
    hints: ['What happens if the search ever tries speed 0?'],
    explanation: 'The range comes first, then the standard "first feasible" loop. Starting at 0 (the distractor) would eventually compute `p / 0`, which is `Infinity` hours, and is not a meaningful speed.',
  }),
  parsonsEx({
    slug: 'parsons-lab-meetings', title: 'Back-to-back meetings',
    prompt: 'Arrange the lines into `canAttendMeetings(meetings)`, where a meeting ending at t does not conflict with one starting at t.',
    lines: ['function canAttendMeetings(meetings) {', '  const sorted = [...meetings].sort((a, b) => a[0] - b[0]);', '  for (let i = 1; i < sorted.length; i++) {', '    if (sorted[i][0] < sorted[i - 1][1]) return false;', '  }', '  return true;', '}'],
    hints: ['Sort first, then compare neighbours.'],
    explanation: 'Sorting by start time means any conflict appears between neighbours. The strict `<` lets a meeting start exactly when the previous one ends.',
  }),
  parsonsEx({
    slug: 'parsons-lab-bfs-distances', title: 'Distances by BFS layers',
    prompt: 'Arrange the lines into `bfsDistances(adj, source)`, which returns the fewest edges from `source` to every node (-1 if unreachable).',
    lines: ['function bfsDistances(adj, source) {', '  const queue = [source], dist = new Array(adj.length).fill(-1);', '  dist[source] = 0;', '  for (let head = 0; head < queue.length; head++) {', '    const node = queue[head];', '    for (const next of adj[node]) {', '      if (dist[next] === -1) { dist[next] = dist[node] + 1; queue.push(next); }', '    }', '  }', '  return dist;', '}'],
    distractors: ['      if (dist[next] === -1) { dist[next] = dist[node]; queue.push(next); }'],
    hints: ['A neighbour is one edge farther than the node that discovered it.'],
    explanation: 'The source gets distance 0 before the loop. Each dequeued node gives every undiscovered neighbour its own distance plus one and enqueues it, so `dist` doubles as the visited marker. The distractor forgets the `+ 1`, so every reachable node would report 0.',
  }),
  parsonsEx({
    slug: 'parsons-lab-rob', title: 'Two-variable DP',
    prompt: 'Arrange the lines into `rob(nums)`, the house robber with O(1) space.',
    lines: ['function rob(nums) {', '  let prev2 = 0, prev1 = 0;', '  for (const x of nums) {', '    const cur = Math.max(prev1, prev2 + x);', '    prev2 = prev1;', '    prev1 = cur;', '  }', '  return prev1;', '}'],
    distractors: ['    const cur = Math.max(prev1, prev1 + x);'],
    hints: ['Robbing this house means the previous house was skipped.'],
    explanation: 'The new best is either the previous best (skip this house) or this house plus the best from two back. The variables shift in order: `prev2` takes the old `prev1` before `prev1` takes `cur`. The distractor robs adjacent houses.',
  }),
]);

const fillIn = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

A fill-in problem shows almost-finished code with a few blanks. Each blank is **one decision**: an operator, a bound, an index expression. These small decisions are where interview solutions usually break: \`<\` versus \`<=\`, \`mid\` versus \`mid - 1\`, \`max\` versus a plain assignment.

Read the whole snippet and its comments first, then decide what each blank must be for the code to do what the comments say. Test your choice on the smallest input you can think of.

### Worked example

\`\`\`js
while (lo ___ hi) {
  const mid = Math.floor((lo + hi) / 2);
  if (feasible(mid)) hi = ___;
  else lo = mid + 1;
}
\`\`\`

- When \`mid\` is feasible it could be the answer, so keep it: \`hi = mid\`.
- With \`hi = mid\`, the loop must stop when the range has one value, so the condition is \`lo < hi\`. With \`<=\` the loop would never end once \`lo === hi\` and \`mid\` is feasible.

### Common mistakes

- Filling a blank by pattern-matching on a remembered snippet instead of reasoning about this one.
- Ignoring how two blanks interact (the loop condition and the update must agree).
- Forgetting edge cases like an empty array or a single element.
`, [
  fillEx({
    slug: 'fill-lab-nearby', title: 'Last index wins',
    prompt: 'Complete `containsNearbyDuplicate(nums, k)`: is there a repeated value at indices at most `k` apart?',
    template: 'const last = new Map();\nfor (let i = 0; i < nums.length; i++) {\n  if (last.has(nums[i]) && i - last.get(nums[i]) ___ k) return true;\n  last.___(nums[i], i);\n}\nreturn false;',
    blanks: [['<='], ['set']],
    hints: ['"At most k apart" includes exactly k.'],
    explanation: 'The distance check uses `<=` because a gap of exactly k qualifies. Storing the latest index after the check keeps the map pointing at the nearest earlier occurrence.',
  }),
  fillEx({
    slug: 'fill-lab-trap', title: 'Water above the lower side',
    prompt: 'Complete the left branch of the two-pointer rain water solution.',
    template: 'if (height[lo] < height[hi]) {\n  leftMax = Math.___(leftMax, height[lo]);\n  water += leftMax - height[___];\n  lo++;\n}',
    blanks: [['max'], ['lo']],
    hints: ['Water at a bar is the wall height above it minus the bar itself.'],
    explanation: 'The left side is bounded by the tallest bar seen from the left, because a taller bar is known to exist on the right. The water above bar `lo` is `leftMax - height[lo]`, which is 0 when the bar is itself the new maximum.',
  }),
  fillEx({
    slug: 'fill-lab-product-window', title: 'Shrink while invalid',
    prompt: 'Complete the window that counts subarrays of positive numbers with product below `k`.',
    template: 'for (let hi = 0; hi < nums.length; hi++) {\n  product *= nums[hi];\n  ___ (product >= k) product /= nums[lo++];\n  count += hi - lo + ___;\n}',
    blanks: [['while'], ['1']],
    hints: ['One division may not be enough.', 'How many subarrays end at `hi` and start anywhere from `lo` to `hi`?'],
    explanation: 'The window may need several shrinks to become valid, so it is a `while`. Every start from `lo` to `hi` gives a valid subarray ending at `hi`, which is `hi - lo + 1` subarrays.',
  }),
  fillEx({
    slug: 'fill-lab-stack', title: 'Pop what the new value answers',
    prompt: 'Complete the next-greater scan. `out` starts filled with -1.',
    template: 'for (let i = 0; i < nums.length; i++) {\n  while (stack.length && nums[stack.at(-1)] ___ nums[i]) {\n    out[stack.___()] = nums[i];\n  }\n  stack.push(___);\n}',
    blanks: [['<'], ['pop'], ['i']],
    hints: ['The stack holds positions, not values.'],
    explanation: 'Every waiting index whose value is smaller than `nums[i]` has found its next greater element, so it is popped and answered. The current index is then pushed to wait for its own answer.',
  }),
  fillEx({
    slug: 'fill-lab-merge', title: 'Extend or start',
    prompt: 'Complete the merge step for sorted closed intervals (touching intervals merge).',
    template: 'for (const [s, e] of sorted) {\n  const last = out.at(-1);\n  if (last && s ___ last[1]) last[1] = Math.___(last[1], e);\n  else out.push([s, e]);\n}',
    blanks: [['<='], ['max']],
    hints: ['`[1, 4]` and `[4, 5]` should merge.'],
    explanation: 'Touching endpoints merge, so the start is compared with `<=`. The merged end is the larger of the two ends, which protects intervals that contain the current one.',
  }),
  fillEx({
    slug: 'fill-lab-coin-combos', title: 'Combinations, not orders',
    prompt: 'Complete `coinCombos` so each combination of coins is counted once.',
    template: 'const ways = new Array(amount + 1).fill(0);\nways[0] = ___;\nfor (const c of coins) {\n  for (let a = ___; a <= amount; a++) ways[a] += ways[a - c];\n}',
    blanks: [['1'], ['c']],
    hints: ['How many ways are there to make an amount of 0?'],
    explanation: 'There is exactly one way to make 0: use no coins. The inner loop starts at `c` because smaller amounts cannot use this coin, and putting coins in the outer loop fixes the order in which coins are added.',
  }),
  fillEx({
    slug: 'fill-lab-graph-words', title: 'Graph vocabulary', mode: 'text',
    prompt: 'Fill in the missing words.',
    template: 'Kahn\'s algorithm repeatedly takes nodes whose in-___ is zero. If it takes fewer than n nodes, the graph has a ___. A graph whose nodes can be split into two groups with every edge crossing between them is called ___.',
    blanks: [['degree'], ['cycle'], ['bipartite']],
    hints: ['Count incoming edges.'],
    explanation: 'In-degree counts incoming edges (unfinished prerequisites). Nodes on a cycle never reach in-degree zero, so they are never taken. Two-colourable graphs are bipartite.',
  }),
  fillEx({
    slug: 'fill-lab-pattern-words', title: 'Pattern signals', mode: 'text',
    prompt: 'Fill in the pattern each signal points to.',
    template: '"Fewest steps" in an unweighted grid points to ___. "K largest" points to a ___. "Number of ways" with repeated subproblems points to dynamic ___.',
    blanks: [['bfs', 'breadth-first search', 'breadth first search'], ['heap', 'min-heap', 'priority queue'], ['programming']],
    hints: ['Layers, top items, and remembered sub-answers.'],
    explanation: 'BFS explores in order of distance, a heap keeps the best k items at hand, and dynamic programming reuses answers to overlapping subproblems.',
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the line that breaks it

Each snippet has a described symptom: an input, the expected result, and what actually happens. Your job is to click the line (or lines) that **cause** it. In an interview, this is the "test your code" step: you trace a small input, see a wrong value, and find where it came from.

A reliable method:

1. Read the symptom and pick the smallest input that shows it.
2. Trace the variables line by line, writing down their values.
3. Find the first line where a value differs from what it should be. That is usually the cause, even if the crash or wrong answer appears later.

### Worked example

\`\`\`js
function findMin(nums) {
  let lo = 0, hi = nums.length - 1;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (nums[mid] > nums[hi]) lo = mid;
    else hi = mid;
  }
  return nums[lo];
}
\`\`\`

Symptom: \`findMin([2, 1])\` never returns. Trace: lo = 0, hi = 1, mid = 0. \`nums[0] = 2 > 1\`, so \`lo = mid = 0\`. Nothing changed, so the loop repeats forever. The bug is \`lo = mid\`: when \`nums[mid] > nums[hi]\`, mid cannot be the minimum, so it must be \`lo = mid + 1\`.

### Common mistakes

- Clicking the line where the error appears instead of the line that produced the bad value.
- Guessing from the shape of the code without tracing a concrete input.
- Missing that two lines together form the bug (for example, two statements in the wrong order).
`, [
  spotEx({
    slug: 'spot-lab-missing', title: 'The missing number is never found', difficulty: 1,
    prompt: '`missingNumber([0, 1])` should return 2, but it returns 0. Click the line that causes it.',
    code: code`
      function missingNumber(nums) {
        const n = nums.length - 1;
        let sum = 0;
        for (const x of nums) sum += x;
        return (n * (n + 1)) / 2 - sum;
      }`,
    bugLines: [2],
    hints: ['With 2 numbers, the range is 0..2. What should n be?'],
    explanation: 'The array holds n numbers from `0..n`, so n is the array length itself. Line 2 subtracts 1, so the expected sum is computed for `0..1` instead of `0..2`. It should be `const n = nums.length;`.',
    skills: ['debugging', 'problem-solving'],
  }),
  spotEx({
    slug: 'spot-lab-nearby-order', title: 'Every array has a nearby duplicate',
    prompt: '`containsNearbyDuplicate([1, 2, 3], 1)` should return `false`, but it returns `true`. Click the **two** lines that cause it.',
    code: code`
      function containsNearbyDuplicate(nums, k) {
        const last = new Map();
        for (let i = 0; i < nums.length; i++) {
          last.set(nums[i], i);
          if (last.has(nums[i]) && i - last.get(nums[i]) <= k) return true;
        }
        return false;
      }`,
    bugLines: [4, 5],
    hints: ['When line 5 runs, what index does the map hold for `nums[i]`?'],
    explanation: 'Line 4 records the current index before line 5 checks it, so every element finds itself at distance 0. The check must run first and the update after: swap lines 4 and 5.',
    skills: ['debugging', 'problem-solving'],
  }),
  spotEx({
    slug: 'spot-lab-vowel-window', title: 'Vowel counts drift',
    prompt: '`maxVowels("axax", 2)` should return 1 (every window of 2 has one vowel), but it returns 2. Click the line that causes it.',
    code: code`
      function maxVowels(s, k) {
        const isV = (c) => 'aeiou'.includes(c);
        let count = 0, best = 0;
        for (let i = 0; i < s.length; i++) {
          if (isV(s[i])) count++;
          if (i >= k && isV(s[i - k + 1])) count--;
          best = Math.max(best, count);
        }
        return best;
      }`,
    bugLines: [6],
    hints: ['When index i enters a window of size k, which index leaves?'],
    explanation: 'When index i enters, index `i - k` leaves. At i = 2 the window is `"xa"`, but line 6 checks `s[1]` (the `x`, still inside the window) instead of `s[0]` (the `a` that just left), so the count stays at 2. It should be `s[i - k]`.',
    skills: ['debugging', 'problem-solving'],
  }),
  spotEx({
    slug: 'spot-lab-equal-pop', title: 'Equal is not greater',
    prompt: '`nextGreater([3, 3, 4])` should return `[4, 4, -1]`, but it returns `[3, 4, -1]`. Click the line that causes it.',
    code: code`
      function nextGreater(nums) {
        const out = new Array(nums.length).fill(-1);
        const stack = [];
        for (let i = 0; i < nums.length; i++) {
          while (stack.length && nums[stack.at(-1)] <= nums[i]) {
            out[stack.pop()] = nums[i];
          }
          stack.push(i);
        }
        return out;
      }`,
    bugLines: [5],
    hints: ['Should the second 3 answer the first 3?'],
    explanation: 'With `<=`, an equal value pops and "answers" the waiting index, so the first 3 gets 3. The problem asks for a strictly greater value, so the comparison must be `<`.',
    skills: ['debugging', 'problem-solving'],
  }),
  spotEx({
    slug: 'spot-lab-rotated-equal', title: 'Two elements, one missed',
    prompt: '`searchRotated([3, 1], 1)` should return 1, but it returns -1. Click the line that causes it.',
    code: code`
      function searchRotated(nums, target) {
        let lo = 0, hi = nums.length - 1;
        while (lo <= hi) {
          const mid = Math.floor((lo + hi) / 2);
          if (nums[mid] === target) return mid;
          if (nums[lo] < nums[mid]) {
            if (nums[lo] <= target && target < nums[mid]) hi = mid - 1;
            else lo = mid + 1;
          } else {
            if (nums[mid] < target && target <= nums[hi]) lo = mid + 1;
            else hi = mid - 1;
          }
        }
        return -1;
      }`,
    bugLines: [6],
    hints: ['When `lo === mid`, is the left half `lo..mid` sorted?'],
    explanation: 'With two elements, `mid` equals `lo`, and a one-element half is sorted. Line 6 uses `<`, so `3 < 3` is false and the code wrongly treats the right half as the sorted one, then discards it. The test must be `nums[lo] <= nums[mid]`.',
    skills: ['debugging', 'problem-solving'],
  }),
  spotEx({
    slug: 'spot-lab-endless-flood', title: 'Call stack overflow',
    prompt: '`numIslands(["11"])` throws `RangeError: Maximum call stack size exceeded`. Click the line that causes it.',
    code: code`
      function numIslands(grid) {
        const rows = grid.length, cols = grid[0].length;
        const seen = new Set();
        const flood = (r, c) => {
          if (r < 0 || c < 0 || r >= rows || c >= cols) return;
          if (grid[r][c] !== '1') return;
          seen.add(r * cols + c);
          flood(r + 1, c); flood(r - 1, c); flood(r, c + 1); flood(r, c - 1);
        };
        let count = 0;
        for (let r = 0; r < rows; r++)
          for (let c = 0; c < cols; c++)
            if (grid[r][c] === '1' && !seen.has(r * cols + c)) { count++; flood(r, c); }
        return count;
      }`,
    bugLines: [6],
    hints: ['The Set is written to, but where is it read inside `flood`?'],
    explanation: 'Line 6 stops only on water, never on an already-visited cell, so two adjacent land cells call each other forever. It must also return for visited cells: `if (grid[r][c] !== "1" || seen.has(r * cols + c)) return;`.',
    skills: ['debugging', 'problem-solving'],
  }),
  spotEx({
    slug: 'spot-lab-edge-direction', title: 'A valid schedule rejected',
    prompt: '`findOrder(2, [[1, 0]])` (take 0 before 1) should return `[0, 1]`, but it returns `[]`. Click the line that causes it.',
    code: code`
      function findOrder(n, prereqs) {
        const adj = Array.from({ length: n }, () => []);
        const indegree = new Array(n).fill(0);
        for (const [a, b] of prereqs) { adj[a].push(b); indegree[a]++; }
        const queue = [];
        for (let i = 0; i < n; i++) if (indegree[i] === 0) queue.push(i);
        const order = [];
        for (let head = 0; head < queue.length; head++) {
          const node = queue[head];
          order.push(node);
          for (const next of adj[node]) if (--indegree[next] === 0) queue.push(next);
        }
        return order.length === n ? order : [];
      }`,
    bugLines: [4],
    hints: ['Edges should point from a prerequisite to the course that needs it.'],
    explanation: 'Line 4 stores the edge as `a → b`, so finishing course 0 never lowers the in-degree of course 1. The edge must point from the prerequisite: `adj[b].push(a); indegree[a]++;`. Saying the edge direction out loud while coding prevents exactly this.',
    skills: ['debugging', 'problem-solving'],
  }),
  spotEx({
    slug: 'spot-lab-rob-shift', title: 'Robbing the neighbours',
    prompt: '`rob([2, 7, 9, 3, 1])` should return 12, but it returns 22. Click the **two** lines that cause it.',
    code: code`
      function rob(nums) {
        let prev2 = 0, prev1 = 0;
        for (const x of nums) {
          const cur = Math.max(prev1, prev2 + x);
          prev1 = cur;
          prev2 = prev1;
        }
        return prev1;
      }`,
    bugLines: [5, 6],
    hints: ['After both updates, are `prev1` and `prev2` ever different?'],
    explanation: 'Line 5 overwrites `prev1` before line 6 copies it, so `prev2` becomes the new best instead of the old one, and the next house can be added to its own neighbour\'s total. The shift must save the old value first: `prev2 = prev1;` then `prev1 = cur;`.',
    skills: ['debugging', 'problem-solving'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching problems pair items from two columns. They train **discrimination**: telling apart patterns that look similar. In interviews this is the moment you hear a problem and think "this is a window, not a two-pointer problem" or "this is BFS, not DFS".

Work in two passes. First match the pairs you are sure of. Then use elimination on the rest, and check each remaining pair by asking *why* it fits, not just whether it sounds familiar.

### Worked example

Match each structure with the question it answers fastest:

- **Set** → "Have I seen this value?" (O(1) membership)
- **Monotonic stack** → "What is the next greater element?"
- **Heap** → "What is the best item right now?"

If you are torn between a stack and a heap for "next greater", ask what order you need. A stack resolves items in reverse arrival order as a bigger value appears; a heap only knows the global best, not "next to the right".

### Common mistakes

- Matching on a shared keyword instead of on what the structure actually does.
- Forgetting complexity: two patterns can both be correct, but only one meets the required bound.
- Not rereading the finished set. A single swap usually means two pairs are wrong.
`, [
  matchEx({
    slug: 'match-lab-complexity', title: 'Pattern to typical cost',
    pairs: [
      ['Opposite-end two pointers on a sorted array', 'O(n)'],
      ['Binary search on the answer with an O(n) check', 'O(n log range)'],
      ['Top k with a size-k heap', 'O(n log k)'],
      ['BFS over every cell of a grid', 'O(rows × cols)'],
      ['Fewest-coins DP table', 'O(amount × coins)'],
    ],
    hints: ['Count how many times the core step runs and what each run costs.'],
    explanation: 'Two pointers move n times in total. Binary search runs the O(n) check log(range) times. Each of n heap operations costs log k. BFS touches each cell once. The DP fills `amount + 1` entries, each trying every coin.',
  }),
  matchEx({
    slug: 'match-lab-interview-steps', title: 'Interview step to what you say',
    pairs: [
      ['Clarify', 'Can the array be empty, and are there duplicates?'],
      ['Brute force', 'Checking every pair works in O(n squared)'],
      ['Optimize', 'I keep recomputing this, so I will remember it in a map'],
      ['Test', 'Let me trace three elements and the empty case'],
      ['Complexity', 'One pass with a map: linear time and space'],
    ],
    hints: ['Each step has a distinct job.'],
    explanation: 'Clarifying pins down the input, the brute force gives a correct baseline, optimizing names the repeated work, testing traces examples and edges, and the complexity statement closes the answer.',
  }),
  matchEx({
    slug: 'match-lab-structures', title: 'Structure to question',
    pairs: [
      ['Set', 'Has this value appeared before?'],
      ['Map of counts', 'How many of each letter are in the window?'],
      ['Monotonic stack', 'Where is the next warmer day?'],
      ['Deque of indices', 'What is the maximum of each window?'],
      ['Min-heap', 'Which meeting room frees up first?'],
      ['Queue', 'Which cells are one step farther away?'],
    ],
    hints: ['Think about the order each structure gives items back.'],
    explanation: 'Sets answer membership, count maps describe a window\'s contents, stacks resolve "next greater" items, deques keep window maxima at the front, heaps give the current minimum (the earliest end time), and queues produce BFS layers.',
  }),
  matchEx({
    slug: 'match-lab-dp-states', title: 'DP problem to state',
    pairs: [
      ['House robber', 'Best total using houses 0..i'],
      ['Fewest coins', 'Fewest coins to make amount a'],
      ['Word break', 'Whether the first i characters can be split'],
      ['Longest increasing subsequence', 'Longest increasing run ending at index i'],
      ['Edit distance', 'Edits between a prefix of each string'],
    ],
    hints: ['Each state is "the answer to a smaller version of the same question".'],
    explanation: 'Every DP state describes a smaller version of the original question. Single-sequence problems index by position or amount; two-string problems index by a pair of prefixes.',
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Study a full narration, step by step

A worked example walks through a complete interview answer one step at a time. Before each new step is revealed, you predict what it will show. That prediction is the practice: it forces you to think like the candidate instead of just reading.

These examples use problems that did not appear earlier in the course. Use the same five-step routine on each: clarify, brute force, optimize, test, complexity. Watch for the moment a pattern is recognized, because that is the step you need to make on your own.

### Worked example (how to read one)

Problem: *find the single number in an array where every other number appears twice.*

1. Clarify: "Exactly one value appears once; the array is non-empty." Predict: what is the brute force? (Count with a map.)
2. Brute force: a Map of counts, O(n) time and O(n) space. Predict: can space be O(1)? (Yes, with XOR.)
3. Optimize: \`x ^ x = 0\` and \`x ^ 0 = x\`, so XOR-ing everything cancels the pairs and leaves the single number.
4. Test: \`[4, 1, 2, 1, 2]\` → \`4\`. Complexity: O(n) time, O(1) space.

If your prediction is wrong, stop and reread the step before. Find the clue you missed.

### Common mistakes

- Clicking through checkpoints without committing to an answer first.
- Reading the final code without the reasoning. In an interview, the reasoning is what you say.
- Skipping the test step. Watch how each example checks an edge case.
`, [
  stepsEx({
    slug: 'worked-lab-majority',
    title: 'Majority element in O(1) space',
    prompt: 'Problem: return the value that appears more than `n / 2` times in an array. It is guaranteed to exist.',
    steps: [
      { text: '**Clarify.** "A majority always exists, so I never return a not-found value. The array is non-empty." **Brute force:** "Count each value with a Map and return the one above n / 2: O(n) time, O(n) space."',
        question: 'The interviewer asks for O(1) extra space. Which fact can you use?', options: ['The array is sorted, so the middle element wins', 'The majority outnumbers all other values combined', 'Values are small integers, so a count array fits'], answer: 1 },
      { text: '**Optimize (Boyer–Moore voting).** Keep a `candidate` and a `count`. A matching value votes +1, a different value votes −1. When the count is 0, the next value becomes the candidate.',
        question: 'Trace `[2, 2, 1, 1, 1, 2, 2]`. What is the final candidate?', options: ['2', '1', 'It depends on the order of ties'], answer: 0 },
      { text: 'Trace: 2 (count 1), 2 (2), 1 (1), 1 (0), 1 becomes candidate (1), 2 (0), 2 becomes candidate (1). Final candidate 2. Each non-majority vote cancels one majority vote, and the majority has more votes than everything else, so it survives.',
        question: 'Without the guarantee that a majority exists, what extra step would you need?', options: ['Sorting first, then checking the middle value', 'A second pass counting the candidate', 'Nothing: the vote always finds the majority'], answer: 1 },
      { text: '**Test and complexity.** `[3]` → 3. `[1, 1, 2]` → 1. Without the guarantee, confirm with a second counting pass.\n\n```js\nfunction majorityElement(nums) {\n  let candidate = null, count = 0;\n  for (const x of nums) {\n    if (count === 0) candidate = x;\n    count += x === candidate ? 1 : -1;\n  }\n  return candidate;\n}\n```\n\nO(n) time, O(1) space.' },
    ],
    hints: ['Pair each majority vote with a different vote and cancel them.'],
    explanation: 'Starting from the Map solution and then using the guarantee (more than half) to cancel votes is a classic optimization narration. Mentioning the verification pass when the guarantee is removed shows careful clarification.',
    skills: ['problem-solving'],
  }),
  stepsEx({
    slug: 'worked-lab-jump-game',
    title: 'Jump game: from DP to greedy',
    prompt: 'Problem: `nums[i]` is the farthest jump length from index `i`. Starting at index 0, can you reach the last index?',
    steps: [
      { text: '**Clarify.** "A jump can be any length from 0 to `nums[i]`. A single-element array is already at the end." **Brute force / DP:** "`canReach[i]` is true if some earlier reachable `j` has `j + nums[j] >= i`. That is O(n²)."',
        question: 'What single number summarizes everything the DP table knows so far?', options: ['The number of jumps taken to reach index i', 'The farthest index reachable so far', 'The largest jump length seen in nums so far'], answer: 1 },
      { text: '**Optimize.** Every index up to the farthest reachable index is reachable, so keep `reach`. Walk i from 0; if `i > reach`, you are stuck. Otherwise `reach = max(reach, i + nums[i])`.',
        question: 'For `[3, 2, 1, 0, 4]`, where does the scan get stuck?', options: ['At index 4, because reach stays 3', 'At index 1, where the jump length drops', 'It reaches the end, since 3 + 1 = 4'], answer: 0 },
      { text: 'Reach becomes 3 at index 0 and never grows: index 3 has jump 0. At i = 4, `4 > 3`, so return false. For `[2, 3, 1, 1, 4]`, reach hits 4 at index 1: true.\n\n```js\nfunction canJump(nums) {\n  let reach = 0;\n  for (let i = 0; i < nums.length; i++) {\n    if (i > reach) return false;\n    reach = Math.max(reach, i + nums[i]);\n  }\n  return true;\n}\n```\n\n**Complexity:** O(n) time, O(1) space. Saying how the DP collapsed to one number shows the optimization was reasoned, not memorized.' },
    ],
    hints: ['Reachable indices always form a prefix.'],
    explanation: 'A DP that only ever needs "the farthest point so far" collapses into a greedy scan. Explaining that collapse (reachable indices form a contiguous prefix) is the key sentence in this answer.',
    skills: ['problem-solving'],
  }),
  stepsEx({
    slug: 'worked-lab-rooms-heap',
    title: 'Meeting rooms with a heap',
    prompt: 'Problem: meetings are `[start, end]`, and a room freed at t can host a meeting starting at t. Find the minimum number of rooms, this time using a min-heap of end times.',
    steps: [
      { text: '**Clarify.** "Empty input needs 0 rooms." **Approach:** sort meetings by start. Keep a min-heap of the end times of rooms in use.',
        question: 'When a new meeting starts, which room should you try to reuse?', options: ['The most recently assigned room, still warm', 'The one that frees up earliest (heap top)', 'The room with the most meetings so far'], answer: 1 },
      { text: 'If the earliest end time is `<= start`, that room is free: pop it. Then push the new meeting\'s end time. The heap size is the number of rooms in use.',
        question: 'For `[[0, 30], [5, 10], [15, 20]]`, what is the largest heap size?', options: ['2', '3', '1'], answer: 0 },
      { text: 'Trace: [0, 30] pushes 30. [5, 10]: top 30 > 5, push 10 (size 2). [15, 20]: top 10 ≤ 15, pop it, push 20 (size 2). Answer 2.\n\n```js\nfunction minMeetingRooms(meetings) {\n  const heap = createHeap((a, b) => a - b);\n  let best = 0;\n  for (const [s, e] of [...meetings].sort((a, b) => a[0] - b[0])) {\n    if (heap.size() && heap.peek() <= s) heap.pop();\n    heap.push(e);\n    best = Math.max(best, heap.size());\n  }\n  return best;\n}\n```\n\n**Complexity:** O(n log n). Mention the sorted starts/ends sweep as an equivalent alternative.' },
    ],
    hints: ['A heap tells you the earliest time any room frees up.'],
    explanation: 'The heap models the rooms directly: its top is the room that frees up first, the only one worth checking. Knowing two approaches (heap and sweep) lets you discuss trade-offs, which interviewers value.',
    skills: ['problem-solving'],
  }),
  stepsEx({
    slug: 'worked-lab-decode-ways',
    title: 'Decode ways',
    prompt: 'Problem: letters map to numbers (`A = 1` ... `Z = 26`). Given a digit string, count the ways to decode it. `"12"` → 2 (`AB` or `L`).',
    steps: [
      { text: '**Clarify.** "A `0` cannot stand alone; `10` and `20` are valid, `30` is not. A leading `0` means 0 ways." **Brute force:** "Recursively take one or two digits at each step: exponential, recomputing the same suffixes."',
        question: 'What should `dp[i]` mean?', options: ['The letter that the ith digit decodes to', 'Ways to decode the first i characters', 'Ways to decode the digit at position i alone'], answer: 1 },
      { text: '**State:** `dp[i]` = ways to decode `s.slice(0, i)`, with `dp[0] = 1` (the empty prefix).',
        question: 'When can `dp[i]` add `dp[i - 2]`?', options: ['When the last digit is not 0', 'When the last two digits form 10 to 26', 'Always, because two digits can always pair'], answer: 1 },
      { text: '**Recurrence:** add `dp[i - 1]` if the last digit is 1–9; add `dp[i - 2]` if the last two digits are 10–26.',
        question: 'What is the answer for `"226"`?', options: ['3', '2', '4'], answer: 0 },
      { text: '**Test.** `"226"`: `2 2 6`, `22 6`, `2 26` → 3. `"06"` → 0. `"10"` → 1.\n\n```js\nfunction numDecodings(s) {\n  const dp = new Array(s.length + 1).fill(0);\n  dp[0] = 1;\n  for (let i = 1; i <= s.length; i++) {\n    if (s[i - 1] !== "0") dp[i] += dp[i - 1];\n    const two = Number(s.slice(i - 2, i));\n    if (i >= 2 && two >= 10 && two <= 26) dp[i] += dp[i - 2];\n  }\n  return dp[s.length];\n}\n```\n\n**Complexity:** O(n) time; O(1) space is possible with two variables, as in house robber.' },
    ],
    hints: ['Like climbing stairs, but each step size has a condition.'],
    explanation: 'This is the step-counting recurrence with validity checks on each step. Clarifying the rules for `0` up front is what keeps the recurrence correct, and noticing the house-robber-style space optimization ties it to a pattern you already know.',
    skills: ['problem-solving'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fillIn, spot, matching, worked]);
