import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, writtenEx, code } from '../_lib.mjs';
import { drill, tested } from './_kit.mjs';
import { methodExtras, hashMapsExtras, twoPointersExtras } from './w16-key-ideas.mjs';

const C = 'interview-coding/hashing-pointers';

// ---------------------------------------------------------------- Lesson 1

const method = lesson('interview-method', 'Talking Through a Problem', `
## The interview is a conversation, not a quiz

In a coding interview, the interviewer is grading **how you think** as much as the final code. A silent candidate who writes a perfect answer gives them little to go on. A candidate who narrates a clear process, even with a small bug, often does better. Use the same five steps every time:

1. **Clarify.** Restate the problem. Ask about input size, empty input, duplicates, negative numbers, and what to return when there is no answer.
2. **Brute force.** Say the simplest correct approach and its cost, even if it is slow. It proves you understand the problem and gives you a baseline.
3. **Optimize.** Ask "what work am I repeating?" The answer usually points to a pattern: a hash map to remember what you have seen, two pointers on sorted data, a window over a contiguous range.
4. **Test.** Walk a small example through your code by hand, then the edge cases you listed in step 1.
5. **Complexity.** State time and space in Big-O, and say where they come from.

### Worked example: best time to buy and sell a stock

*Given daily prices, return the largest profit from one buy followed by one later sell, or 0.*

- **Clarify:** "Can I sell on the same day I buy? Then the profit is 0, so the answer is never negative. Empty array gives 0."
- **Brute force:** "Try every buy day with every later sell day. That is O(n²) time."
- **Optimize:** "For each sell day I only need the cheapest price *before* it. I can carry that minimum as I go."

\`\`\`js
function maxProfit(prices) {
  let minSoFar = Infinity;
  let best = 0;
  for (const p of prices) {
    minSoFar = Math.min(minSoFar, p);   // cheapest buy up to today
    best = Math.max(best, p - minSoFar); // sell today
  }
  return best;
}
\`\`\`

- **Test:** \`[7, 1, 5, 3, 6, 4]\`: the minimum becomes 1 on day two, and the best profit grows to 4 then 5. Falling prices \`[5, 4, 3]\` give 0.
- **Complexity:** "One pass, so O(n) time and O(1) extra space."

### Common mistakes

- Jumping straight into code without clarifying, then solving a different problem.
- Skipping the brute force because it feels "too easy". Saying it takes ten seconds and earns credit.
- Going quiet while stuck. Say what you are trying: "I'm looking for repeated work in this loop."
- Forgetting to test. Interviewers notice when you find your own bug before they do.
`, [
  quiz({
    slug: 'quiz-first-step',
    prompt: 'The interviewer says: "Find the two numbers in this list that add up to a target." What should you do **first**?',
    options: ['Ask clarifying questions: sorted or not, duplicates, what to return if no pair exists', 'Start writing a hash map solution immediately, since that is the optimal approach for pair sums', 'Explain the time complexity of sorting', 'Write test cases for the interviewer to run'],
    answer: 0,
    hints: ['You cannot optimize a problem you have not pinned down.'],
    explanation: 'Clarifying first prevents solving the wrong problem. Whether the list is sorted decides between two pointers and a hash map, and the "no pair" case decides the return value. Code comes after the approach is agreed.',
  }),
  flashcard({
    slug: 'card-five-steps',
    front: 'Name the five steps for talking through an interview problem, in order.',
    back: '1. Clarify. 2. Brute force (with its cost). 3. Optimize (look for repeated work). 4. Test by hand, including edge cases. 5. State time and space complexity.',
    explanation: 'Having a fixed routine means you always have something useful to say, even when the optimal idea has not arrived yet.',
  }),
  outputEx({
    slug: 'output-count-work',
    prompt: 'Brute force versus one pass. This counts how many price comparisons each approach makes for 1,000 days. Predict the output.',
    code: code`
      const n = 1000;
      let brute = 0;
      for (let buy = 0; buy < n; buy++) {
        for (let sell = buy + 1; sell < n; sell++) brute++;
      }
      let onePass = 0;
      for (let day = 0; day < n; day++) onePass++;
      console.log(brute, onePass);
      console.log(Math.round(brute / onePass));`,
    hints: ['The nested loop counts every pair once: n × (n − 1) / 2.'],
    explanation: 'The nested loops visit each pair of days once, 1000 × 999 / 2 = 499500 comparisons. The single pass makes 1000. That 500x gap is what "O(n²) versus O(n)" means in practice, and it grows as n grows.',
  }),
  stepsEx({
    slug: 'worked-missing-number',
    title: 'Narrating "find the missing number"',
    prompt: 'Problem: an array holds `n` distinct numbers taken from `0..n`, so exactly one is missing. Return it. Follow the narration.',
    steps: [
      { text: '**Clarify.** "The array has length n and the range is 0 to n inclusive, so there are n + 1 candidates and one is missing. Could the array be empty? Then n is 0 and the answer is 0."',
        question: 'What is the most natural brute force?', options: ['For each candidate 0..n, scan the array for it', 'Sort, then binary search for each candidate value', 'Recursion over subsets'], answer: 0 },
      { text: '**Brute force.** "For each of the n + 1 candidates, scan the array. That is O(n²) time." A Set would make each lookup O(1) for O(n) time but O(n) space.',
        question: 'Which fact lets you avoid any extra space?', options: ['The numbers are distinct, so the expected total is known', 'The array is sorted, so the missing value is where the gap appears', 'n is always even'], answer: 0 },
      { text: '**Optimize.** "If nothing were missing, the sum would be 0 + 1 + ... + n = n(n + 1) / 2. The missing number is that expected sum minus the actual sum."',
        question: 'For `[3, 0, 1]`, what does the formula give?', options: ['2', '4', '6'], answer: 0 },
      { text: '**Test.** n = 3, expected 3 × 4 / 2 = 6, actual 4, missing 2. Edge cases: `[0]` gives 1, `[1]` gives 0, `[]` gives 0.\n\n```js\nfunction missingNumber(nums) {\n  const n = nums.length;\n  let sum = 0;\n  for (const x of nums) sum += x;\n  return (n * (n + 1)) / 2 - sum;\n}\n```\n\n**Complexity:** O(n) time, O(1) space.' },
    ],
    hints: ['Each step answers "what would I say next?"'],
    explanation: 'The narration moves from a correct but slow idea to a faster one by naming the repeated work (rescanning the array) and a fact that removes it (the expected total is known). Testing the edge cases out loud catches off-by-one errors in n.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'max-profit', title: 'Best time to buy and sell',
    prompt: 'Export `maxProfit(prices)`. Return the largest profit from buying on one day and selling on the same or a later day. Return 0 if no profit is possible or the array is empty.',
    fn: 'maxProfit', params: 'prices',
    sol: code`
      export function maxProfit(prices) {
        let minSoFar = Infinity;
        let best = 0;
        for (const p of prices) {
          minSoFar = Math.min(minSoFar, p);
          best = Math.max(best, p - minSoFar);
        }
        return best;
      }`,
    cases: [
      [[[7, 1, 5, 3, 6, 4]], 5],
      [[[7, 6, 4, 3, 1]], 0],
      [[[]], 0],
      [[[2, 4, 1]], 2],
      [[[3, 8, 1, 9]], 8],
      [[[5]], 0],
    ],
    hints: ['For each day, what is the best price you could have bought at before it?', 'Carry the minimum seen so far and update the best profit every day.'],
    why: 'The brute force compares every pair of days. The repeated work is recomputing "the cheapest earlier price" for each sell day. Carrying that minimum turns O(n²) into one O(n) pass. `[3, 8, 1, 9]` shows why: the new low of 1 later gives a bigger profit than the earlier pair.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'missing-number', title: 'The missing number',
    prompt: 'Export `missingNumber(nums)`. `nums` holds `n` distinct integers from the range `0..n` (inclusive), so exactly one value is missing. Return it.',
    fn: 'missingNumber', params: 'nums',
    sol: code`
      export function missingNumber(nums) {
        const n = nums.length;
        let sum = 0;
        for (const x of nums) sum += x;
        return (n * (n + 1)) / 2 - sum;
      }`,
    cases: [
      [[[3, 0, 1]], 2],
      [[[0, 1]], 2],
      [[[1]], 0],
      [[[]], 0],
      [[[9, 6, 4, 2, 3, 5, 7, 0, 1]], 8],
    ],
    hints: ['If no number were missing, what would the total be?', 'Expected sum is n(n + 1) / 2 where n is the array length.'],
    why: 'Knowing the full range means you know the expected total. Subtracting the actual sum leaves exactly the missing value, in one pass with no extra memory. The empty array is a real edge case: n is 0, the range is just `0`, so 0 is missing.',
    skills: ['problem-solving'],
    reviewOf: `${C}/interview-method/first-missing-positive`,
  }),
  drill({
    slug: 'product-except-self', title: 'Product of everything else',
    prompt: 'Export `productExceptSelf(nums)`. Return an array where index `i` holds the product of every element except `nums[i]`. Do **not** use division (it fails when the array contains 0). Inputs have at least two numbers.',
    fn: 'productExceptSelf', params: 'nums',
    sol: code`
      export function productExceptSelf(nums) {
        const out = new Array(nums.length).fill(1);
        let left = 1;
        for (let i = 0; i < nums.length; i++) {
          out[i] = left;
          left *= nums[i];
        }
        let right = 1;
        for (let i = nums.length - 1; i >= 0; i--) {
          out[i] *= right;
          right *= nums[i];
        }
        return out;
      }`,
    cases: [
      [[[1, 2, 3, 4]], [24, 12, 8, 6]],
      [[[2, 3]], [3, 2]],
      [[[1, 0, 3]], [0, 3, 0]],
      [[[0, 0, 5]], [0, 0, 0]],
      [[[-1, 2, -3, 4]], [-24, 12, -8, 6]],
    ],
    hints: ['The answer at i is (product of everything left of i) × (product of everything right of i).', 'Fill the left products in one pass, then multiply in the right products in a backward pass.'],
    why: 'The brute force multiplies n − 1 numbers for each index, O(n²). The repeated work is the overlapping prefixes and suffixes. A forward pass stores prefix products and a backward pass multiplies suffix products in, O(n) time with no division, so zeros are handled naturally.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'choose-pattern', title: 'Which pattern fits?', difficulty: 1,
    prompt: [
      'Pattern recognition is half the interview. Export `choosePattern(clue)` that maps the main clue in a problem statement to the pattern you would try first:',
      '- `"pair in sorted array"` → `"two-pointers"`',
      '- `"seen before"` → `"hash-map"`',
      '- `"longest contiguous range"` → `"sliding-window"`',
      '- `"next greater element"` → `"monotonic-stack"`',
      '- `"minimum feasible value"` → `"binary-search"`',
      '- `"fewest steps in a grid"` → `"bfs"`',
      '- `"k largest"` → `"heap"`',
      '- `"number of ways"` → `"dynamic-programming"`',
      'Any other clue returns `"brute-force"`.',
    ].join('\n'),
    fn: 'choosePattern', params: 'clue',
    sol: code`
      const PATTERNS = {
        'pair in sorted array': 'two-pointers',
        'seen before': 'hash-map',
        'longest contiguous range': 'sliding-window',
        'next greater element': 'monotonic-stack',
        'minimum feasible value': 'binary-search',
        'fewest steps in a grid': 'bfs',
        'k largest': 'heap',
        'number of ways': 'dynamic-programming',
      };
      export function choosePattern(clue) {
        return Object.hasOwn(PATTERNS, clue) ? PATTERNS[clue] : 'brute-force';
      }`,
    cases: [
      [['pair in sorted array'], 'two-pointers'],
      [['seen before'], 'hash-map'],
      [['longest contiguous range'], 'sliding-window'],
      [['next greater element'], 'monotonic-stack'],
      [['minimum feasible value'], 'binary-search'],
      [['fewest steps in a grid'], 'bfs'],
      [['k largest'], 'heap'],
      [['number of ways'], 'dynamic-programming'],
      [['toString'], 'brute-force'],
      [['something new'], 'brute-force'],
    ],
    hints: ['A lookup object is cleaner than eight `if` statements.', 'Use `Object.hasOwn` so a clue like `"toString"` does not find an inherited property.'],
    why: 'Each clue is a signal that a specific pattern removes the repeated work: sorted data plus a pair suggests two pointers, "seen before" suggests a hash map, and so on. Falling back to brute force is a real interview strategy too: a correct slow answer beats no answer.',
  }),
  matchEx({
    slug: 'match-signals', title: 'Signals to patterns',
    pairs: [
      ['"Return indices of two numbers that sum to target" (unsorted)', 'Hash map of value to index'],
      ['"Longest substring with no more than k distinct letters"', 'Variable sliding window'],
      ['"For each day, how many days until a warmer one"', 'Monotonic stack'],
      ['"Smallest speed that finishes within h hours"', 'Binary search on the answer'],
      ['"Minimum moves for a knight to reach a square"', 'Breadth-first search'],
      ['"How many ways to make change for an amount"', 'Dynamic programming table'],
    ],
    hints: ['Look for the word that describes the shape of the answer: pair, contiguous, next, minimum feasible, fewest steps, how many ways.'],
    explanation: 'Each problem statement carries a signal. Unsorted pairs suggest remembering values in a map; contiguous ranges suggest windows; "next warmer" suggests a stack of unresolved items; a monotonic yes/no question over a numeric range suggests binary search; fewest moves suggests BFS; counting combinations suggests DP.',
  }),
  parsonsEx({
    slug: 'parsons-product', title: 'Prefix and suffix products',
    prompt: 'Arrange the lines into `productExceptSelf(nums)` using a forward pass for left products and a backward pass for right products.',
    lines: [
      'function productExceptSelf(nums) {',
      '  const out = [];',
      '  for (let i = 0, left = 1; i < nums.length; i++) {',
      '    out[i] = left;',
      '    left *= nums[i];',
      '  }',
      '  for (let i = nums.length - 1, right = 1; i >= 0; i--) {',
      '    out[i] *= right;',
      '    right *= nums[i];',
      '  }',
      '  return out;',
      '}',
    ],
    hints: ['Inside each loop, use the running product before you include the current number.'],
    explanation: 'Each output slot first receives the product of everything before it. The backward pass multiplies in the product of everything after it. Updating `left` or `right` after using it is what keeps `nums[i]` itself out of its own slot.',
  }),
  spotEx({
    slug: 'spot-profit-start', title: 'Profit from nothing',
    prompt: '`maxProfit([7, 1, 5])` should return 4, but it returns 7. Click the line that causes it.',
    code: code`
      function maxProfit(prices) {
        let minSoFar = 0;
        let best = 0;
        for (const p of prices) {
          minSoFar = Math.min(minSoFar, p);
          best = Math.max(best, p - minSoFar);
        }
        return best;
      }`,
    bugLines: [2],
    hints: ['What is the cheapest price "seen" before any day is read?'],
    explanation: 'Starting the minimum at 0 pretends there was a free day to buy on, so the profit is just the highest price. The minimum must start at `Infinity` (or the first price) so that the first real price replaces it.',
    skills: ['debugging', 'problem-solving'],
  }),
  writtenEx({
    slug: 'narrate-duplicate', title: 'Narrate: find the duplicate', difficulty: 2,
    prompt: [
      'Write what you would **say** to an interviewer for this problem, using the five steps. You do not need to write full code.',
      '',
      '> An array of length n + 1 holds integers from 1 to n. At least one value appears twice. Return any duplicated value.',
    ].join('\n'),
    starter: 'Clarify:\n\nBrute force:\n\nOptimize:\n\nTest:\n\nComplexity:\n',
    solution: [
      'Clarify: "Length is n + 1 and values are 1..n, so by the pigeonhole principle a duplicate always exists. May I modify the array? Is extra memory allowed? If several values repeat, can I return any of them?"',
      'Brute force: "Compare every pair, O(n²) time, O(1) space." Or: "Sort a copy and look for equal neighbours, O(n log n)."',
      'Optimize: "Walk the array once and keep a Set of values seen. The first value already in the Set is a duplicate. O(n) time, O(n) space." (If asked for O(1) space without modifying the array, mention Floyd\'s cycle detection, treating each value as a pointer to an index.)',
      'Test: "[1, 3, 4, 2, 2] → 2. [3, 1, 3, 4, 2] → 3. Smallest case [1, 1] → 1. A value repeated three times still returns on its second sighting."',
      'Complexity: "With the Set, one pass: O(n) time and O(n) extra space."',
    ].join('\n\n'),
    rubric: [
      { id: 'clarify', label: 'Asks at least two clarifying questions (memory limit, may the array be modified, any duplicate is fine).' },
      { id: 'brute', label: 'States a correct brute force and its time complexity.' },
      { id: 'optimize', label: 'Gives an O(n) approach (Set of seen values) and explains what repeated work it removes.' },
      { id: 'tests', label: 'Walks at least one example and one edge case such as the smallest input.' },
      { id: 'complexity', label: 'States both time and space for the final approach.' },
    ],
    hints: ['Why must a duplicate exist at all?', 'What do you need to remember as you walk the array?'],
    explanation: 'A strong answer is structured: it pins down constraints, offers a baseline, improves it by naming the repeated work, proves it on examples, and ends with complexity. Mentioning a constant-space option shows range, but the Set solution is a complete answer.',
    skills: ['problem-solving'],
  }),
  ...methodExtras,
  drill({
    slug: 'first-missing-positive', title: 'Challenge: first missing positive', difficulty: 3,
    prompt: [
      'Export `firstMissingPositive(nums)`. Return the smallest positive integer (1, 2, 3, ...) that does **not** appear in `nums`. The array may contain negatives, zeros, duplicates, and large values, in any order.',
      'Aim for O(n) time. Narrate to yourself first: what is the largest possible answer for an array of length n?',
    ].join('\n\n'),
    fn: 'firstMissingPositive', params: 'nums',
    sol: code`
      export function firstMissingPositive(nums) {
        const a = [...nums];
        const n = a.length;
        for (let i = 0; i < n; i++) {
          while (a[i] >= 1 && a[i] <= n && a[a[i] - 1] !== a[i]) {
            const j = a[i] - 1;
            [a[i], a[j]] = [a[j], a[i]];
          }
        }
        for (let i = 0; i < n; i++) if (a[i] !== i + 1) return i + 1;
        return n + 1;
      }`,
    cases: [
      [[[1, 2, 0]], 3],
      [[[3, 4, -1, 1]], 2],
      [[[7, 8, 9, 11, 12]], 1],
      [[[]], 1],
      [[[1, 1, 2, 2]], 3],
      [[[2]], 1],
      [[[1, 2, 3]], 4],
    ],
    hints: ['With n numbers, the answer is always between 1 and n + 1.', 'A Set of the values gives O(n) time with O(n) space: check 1, 2, 3, ... in order.', 'For O(1) extra space, place each value v in 1..n at index v − 1 by swapping, then find the first index that does not hold its value.'],
    why: 'The key clarifying insight is the bound: n numbers can cover at most 1..n, so the answer is at most n + 1. That shrinks the search to a fixed range. A Set solves it in linear time; the in-place version uses the array itself as the "seen" table by swapping each value into its home index.',
    skills: ['problem-solving'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const hashMaps = lesson('hash-maps', 'Hash Map Patterns', `
## Trade memory for time

A hash map (\`Map\` or a plain object) answers "have I seen this before, and what did I learn about it?" in O(1) on average. Many O(n²) brute forces exist only because they rescan earlier elements. Remembering those elements in a map removes the rescan.

Three shapes come up again and again:

- **Value to count**: ransom notes, anagram windows, majority checks.
- **Value to index**: "nearby duplicate", first or last position of something.
- **Prefix sum to count or first index**: questions about *contiguous subarrays with a given sum*.

### Worked example: count subarrays that sum to k

*Given integers (negatives allowed) and k, count contiguous subarrays whose sum is k.*

**Brute force:** every start, every end, O(n²). **Optimize:** let \`prefix\` be the running sum. A subarray ending here sums to k exactly when some *earlier* prefix equals \`prefix - k\`. So count how often each prefix has appeared.

\`\`\`js
function subarraySum(nums, k) {
  const seen = new Map([[0, 1]]); // the empty prefix
  let prefix = 0;
  let count = 0;
  for (const x of nums) {
    prefix += x;
    count += seen.get(prefix - k) ?? 0;
    seen.set(prefix, (seen.get(prefix) ?? 0) + 1);
  }
  return count;
}
\`\`\`

Trace \`[1, 2, 3]\`, k = 3. Prefixes are 1, 3, 6. At prefix 3, \`3 - 3 = 0\` was seen once (the empty prefix): the subarray \`[1, 2]\`. At prefix 6, \`6 - 3 = 3\` was seen once: \`[3]\`. Total 2. One pass, O(n) time, O(n) space.

### Common mistakes

- Forgetting to seed the empty prefix \`0 → 1\`, which misses subarrays that start at index 0.
- Updating the map **before** reading it, which lets an element pair with itself.
- Using a sliding window for sums with negative numbers. A window only works when growing it can never decrease the sum.
- Using a plain object with keys like \`"constructor"\`. Prefer \`Map\` for arbitrary keys.
`, [
  quiz({
    slug: 'quiz-why-map',
    prompt: 'A brute force checks, for each element, whether any **earlier** element satisfies some condition. What does adding a hash map usually change?',
    options: ['Time drops from O(n²) to O(n), and space grows to O(n)', 'Time and space both drop to O(1)', 'Time stays O(n²), but the code is shorter and easier to read', 'It only helps if the array is sorted'],
    answer: 0,
    hints: ['What does the map remember, and how fast is a lookup?'],
    explanation: 'The map remembers the earlier elements so each check is an O(1) lookup instead of an O(n) rescan. You pay with O(n) memory. It works on unsorted data, which is exactly when two pointers do not apply.',
  }),
  outputEx({
    slug: 'output-prefix-trace',
    prompt: 'Trace the prefix-sum map for `[2, -1, 1, 2]` with k = 2. Predict the output.',
    code: code`
      const nums = [2, -1, 1, 2];
      const k = 2;
      const seen = new Map([[0, 1]]);
      let prefix = 0;
      let count = 0;
      for (const x of nums) {
        prefix += x;
        count += seen.get(prefix - k) ?? 0;
        seen.set(prefix, (seen.get(prefix) ?? 0) + 1);
        console.log(prefix, count);
      }
      console.log([...seen.entries()].map(([p, c]) => p + ':' + c).join(' '));`,
    hints: ['Prefixes are 2, 1, 2, 4.', 'At each step, look up prefix − 2 before recording the current prefix.'],
    explanation: 'Prefix 2 finds `0` once ([2]). Prefix 1 looks for −1, none. Prefix 2 again finds `0` once ([2, −1, 1]). Prefix 4 finds `2`, seen twice ([−1, 1, 2] and [2]). The map ends with 0:1, 2:2, 1:1, 4:1, and the count is 4.',
  }),
  stepsEx({
    slug: 'worked-longest-consecutive',
    title: 'Narrating "longest consecutive sequence"',
    prompt: 'Problem: given unsorted integers, return the length of the longest run of consecutive values (like 1, 2, 3, 4), in O(n) time.',
    steps: [
      { text: '**Clarify.** "Duplicates may appear and count once. Empty input returns 0. The run does not need to be contiguous in the array; `[100, 4, 200, 1, 3, 2]` has the run 1–4, length 4."',
        question: 'What is the obvious brute force?', options: ['Sort, then count runs of +1 steps', 'Two pointers from both ends of the array', 'A sliding window of size k'], answer: 0 },
      { text: '**Brute force.** "Sort and scan for runs, skipping duplicates. O(n log n)." The interviewer asks for O(n), so sorting is out.',
        question: 'Which structure lets you ask "is x + 1 present?" in O(1)?', options: ['A Set of the values', 'A stack', 'A sorted array'], answer: 0 },
      { text: '**Optimize.** Put every value in a Set. From each value, count upward while `x + 1` is in the Set. But starting from *every* value repeats work: from 2 you recount 3 and 4.',
        question: 'Which values should you start counting from?', options: ['Only values whose `x - 1` is not in the Set', 'Only the largest value', 'Every value, but stop early once a run is long enough'], answer: 0 },
      { text: 'Start only at run starts (no predecessor). Each value is then visited at most twice overall, so the total work is O(n).\n\n```js\nfunction longestConsecutive(nums) {\n  const set = new Set(nums);\n  let best = 0;\n  for (const x of set) {\n    if (set.has(x - 1)) continue;\n    let len = 1;\n    while (set.has(x + len)) len++;\n    best = Math.max(best, len);\n  }\n  return best;\n}\n```\n\n**Test:** `[100, 4, 200, 1, 3, 2]` → starts at 100, 200, 1 → lengths 1, 1, 4 → 4. `[]` → 0. **Complexity:** O(n) time, O(n) space.' },
    ],
    hints: ['A Set answers membership questions instantly.'],
    explanation: 'The Set removes the sort, and the "only start at run starts" rule removes the repeated counting. Saying why the nested `while` is still linear overall (each value is counted once, from its run start) is the part interviewers listen for.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'can-construct', title: 'Ransom note', difficulty: 1,
    prompt: 'Export `canConstruct(note, magazine)`. Return `true` if `note` can be built from the letters of `magazine`, using each magazine letter at most once.',
    fn: 'canConstruct', params: 'note, magazine',
    sol: code`
      export function canConstruct(note, magazine) {
        const counts = new Map();
        for (const ch of magazine) counts.set(ch, (counts.get(ch) ?? 0) + 1);
        for (const ch of note) {
          const left = counts.get(ch) ?? 0;
          if (left === 0) return false;
          counts.set(ch, left - 1);
        }
        return true;
      }`,
    cases: [
      [['a', 'b'], false],
      [['aa', 'ab'], false],
      [['aa', 'aab'], true],
      [['', 'abc'], true],
      [['hello', 'lleoh'], true],
      [['Hi', 'hi'], false],
    ],
    hints: ['Count the magazine letters first.', 'Spend one count per note letter; fail when a count hits zero.'],
    why: 'Counting once and spending counts is O(n + m). The brute force searches and deletes from the magazine for every note letter, O(n × m). Letters are case-sensitive here, so `"H"` is not `"h"`.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'is-isomorphic', title: 'Isomorphic strings',
    prompt: 'Export `isIsomorphic(s, t)`. Two equal-length strings are isomorphic if the characters of `s` can be replaced to get `t`, where each character always maps to the same character and no two characters map to the same one. Return a boolean. Strings of different lengths are not isomorphic.',
    fn: 'isIsomorphic', params: 's, t',
    sol: code`
      export function isIsomorphic(s, t) {
        if (s.length !== t.length) return false;
        const st = new Map();
        const ts = new Map();
        for (let i = 0; i < s.length; i++) {
          const a = s[i], b = t[i];
          if (st.has(a) && st.get(a) !== b) return false;
          if (ts.has(b) && ts.get(b) !== a) return false;
          st.set(a, b);
          ts.set(b, a);
        }
        return true;
      }`,
    cases: [
      [['egg', 'add'], true],
      [['foo', 'bar'], false],
      [['paper', 'title'], true],
      [['badc', 'baba'], false],
      [['', ''], true],
      [['ab', 'a'], false],
    ],
    hints: ['One map is not enough: `"badc"` and `"baba"` pass a one-way check.', 'Keep a map in each direction and check both.'],
    why: 'A one-way map only enforces "same input, same output". The reverse map enforces "different inputs, different outputs". `"badc"` → `"baba"` maps both `b` and `d` to `b`, which only the reverse map catches.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'word-pattern', title: 'Word pattern',
    prompt: 'Export `wordPattern(pattern, text)`. `text` is words separated by single spaces. Return `true` if there is a one-to-one match between the letters of `pattern` and the words, so `"abba"` matches `"dog cat cat dog"`.',
    fn: 'wordPattern', params: 'pattern, text',
    sol: code`
      export function wordPattern(pattern, text) {
        const words = text.split(' ');
        if (words.length !== pattern.length) return false;
        const pw = new Map();
        const wp = new Map();
        for (let i = 0; i < words.length; i++) {
          const p = pattern[i], w = words[i];
          if (pw.has(p) && pw.get(p) !== w) return false;
          if (wp.has(w) && wp.get(w) !== p) return false;
          pw.set(p, w);
          wp.set(w, p);
        }
        return true;
      }`,
    cases: [
      [['abba', 'dog cat cat dog'], true],
      [['abba', 'dog cat cat fish'], false],
      [['aaaa', 'dog cat cat dog'], false],
      [['abba', 'dog dog dog dog'], false],
      [['abc', 'dog cat'], false],
      [['ab', 'constructor toString'], true],
    ],
    hints: ['This is the isomorphic check with words on one side.', 'Check the counts match first.'],
    why: 'Recognizing that this is the same bijection problem as isomorphic strings is the real skill. A `Map` (not a plain object) keeps words like `"constructor"` from colliding with inherited object properties.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'nearby-duplicate', title: 'Duplicate within k',
    prompt: 'Export `containsNearbyDuplicate(nums, k)`. Return `true` if two different indices `i` and `j` hold equal values and `|i - j| <= k`.',
    fn: 'containsNearbyDuplicate', params: 'nums, k',
    sol: code`
      export function containsNearbyDuplicate(nums, k) {
        const lastIndex = new Map();
        for (let i = 0; i < nums.length; i++) {
          if (lastIndex.has(nums[i]) && i - lastIndex.get(nums[i]) <= k) return true;
          lastIndex.set(nums[i], i);
        }
        return false;
      }`,
    cases: [
      [[[1, 2, 3, 1], 3], true],
      [[[1, 0, 1, 1], 1], true],
      [[[1, 2, 3, 1, 2, 3], 2], false],
      [[[], 1], false],
      [[[5, 5], 0], false],
      [[[4, 1, 4, 9, 4], 1], false],
    ],
    hints: ['Remember the **last** index where you saw each value.', 'Only the most recent earlier index can be the closest.'],
    why: 'For each value, the nearest earlier occurrence is the only one that matters, so a value-to-last-index map answers the question in O(n). Updating the index after every check keeps it the most recent one.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'subarray-sum-k', title: 'Count subarrays summing to k',
    prompt: 'Export `subarraySum(nums, k)`. Return how many contiguous, non-empty subarrays have a sum of exactly `k`. Numbers may be negative.',
    fn: 'subarraySum', params: 'nums, k',
    sol: code`
      export function subarraySum(nums, k) {
        const seen = new Map([[0, 1]]);
        let prefix = 0;
        let count = 0;
        for (const x of nums) {
          prefix += x;
          count += seen.get(prefix - k) ?? 0;
          seen.set(prefix, (seen.get(prefix) ?? 0) + 1);
        }
        return count;
      }`,
    cases: [
      [[[1, 1, 1], 2], 2],
      [[[1, 2, 3], 3], 2],
      [[[1, -1, 0], 0], 3],
      [[[], 0], 0],
      [[[3, 4, 7, 2, -3, 1, 4, 2], 7], 4],
      [[[5], 5], 1],
    ],
    hints: ['A subarray sum is the difference of two prefix sums.', 'Count how often each prefix has appeared, and seed the empty prefix: `0 → 1`.'],
    why: 'Sum(i..j) equals prefix[j] − prefix[i − 1], so "sum is k" means "an earlier prefix equals prefix − k". Counting earlier prefixes answers that in O(1) per element. A sliding window fails here because negative numbers break the "growing the window grows the sum" rule.',
    skills: ['problem-solving'],
    reviewOf: `${C}/hash-maps/longest-subarray-k`,
  }),
  drill({
    slug: 'longest-consecutive', title: 'Longest consecutive run',
    prompt: 'Export `longestConsecutive(nums)`. Return the length of the longest sequence of consecutive integers that can be formed from the values (order in the array does not matter, duplicates count once). Aim for O(n).',
    fn: 'longestConsecutive', params: 'nums',
    sol: code`
      export function longestConsecutive(nums) {
        const set = new Set(nums);
        let best = 0;
        for (const x of set) {
          if (set.has(x - 1)) continue;
          let len = 1;
          while (set.has(x + len)) len++;
          best = Math.max(best, len);
        }
        return best;
      }`,
    cases: [
      [[[100, 4, 200, 1, 3, 2]], 4],
      [[[0, 3, 7, 2, 5, 8, 4, 6, 0, 1]], 9],
      [[[]], 0],
      [[[1, 2, 2, 3]], 3],
      [[[-2, -1, 5]], 2],
    ],
    hints: ['Put the values in a Set.', 'Only start counting from a value whose predecessor is missing.'],
    why: 'The Set gives O(1) membership. Starting only at run starts means each run is counted once, so the inner `while` adds O(n) total work, not O(n) per value.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'pairs-with-difference', title: 'Pairs with a given difference',
    prompt: 'Export `countPairsWithDiff(nums, k)`. Return the number of **distinct** value pairs `(a, b)` with `b - a === k`, where both values appear in `nums`. For k = 0 a pair needs the value to appear at least twice. `k` is never negative.',
    fn: 'countPairsWithDiff', params: 'nums, k',
    sol: code`
      export function countPairsWithDiff(nums, k) {
        const counts = new Map();
        for (const x of nums) counts.set(x, (counts.get(x) ?? 0) + 1);
        let pairs = 0;
        for (const [x, c] of counts) {
          if (k === 0 ? c > 1 : counts.has(x + k)) pairs++;
        }
        return pairs;
      }`,
    cases: [
      [[[3, 1, 4, 1, 5], 2], 2],
      [[[1, 2, 3, 4, 5], 1], 4],
      [[[1, 3, 1, 5, 4], 0], 1],
      [[[1, 1, 1], 1], 0],
      [[[], 3], 0],
    ],
    hints: ['Count each value once in a Map.', 'For each distinct value x, check whether x + k is present. Handle k = 0 with the count.'],
    why: 'Iterating over distinct values and looking up `x + k` counts each pair exactly once (from its smaller end). The k = 0 case is the classic clarifying question: a value only pairs with itself when it appears twice.',
    skills: ['problem-solving'],
  }),
  parsonsEx({
    slug: 'parsons-consecutive', title: 'Count from run starts only',
    prompt: 'Arrange the lines into `longestConsecutive(nums)`, which counts runs only from values with no predecessor.',
    lines: [
      'function longestConsecutive(nums) {',
      '  let best = 0, set = new Set(nums);',
      '  for (const x of set) {',
      '    if (set.has(x - 1)) continue;',
      '    let len = 1;',
      '    while (set.has(x + len)) len++;',
      '    best = Math.max(best, len);',
      '  }',
      '  return best;',
      '}',
    ],
    distractors: ['    if (set.has(x + 1)) continue;'],
    hints: ['A run start is a value whose predecessor is missing.'],
    explanation: 'The guard skips values that are inside a run, so counting begins only at run starts. The distractor skips values with a successor, which would skip every run start except single values and break the answer.',
  }),
  spotEx({
    slug: 'spot-prefix-seed', title: 'Missing the first subarrays',
    prompt: '`subarraySum([1, 2, 3], 3)` should return 2 (`[1, 2]` and `[3]`), but it returns 1. Click the line that causes it.',
    code: code`
      function subarraySum(nums, k) {
        const seen = new Map();
        let prefix = 0;
        let count = 0;
        for (const x of nums) {
          prefix += x;
          count += seen.get(prefix - k) ?? 0;
          seen.set(prefix, (seen.get(prefix) ?? 0) + 1);
        }
        return count;
      }`,
    bugLines: [2],
    hints: ['Which subarray was missed, and where does it start?'],
    explanation: 'The missed subarray `[1, 2]` starts at index 0. Its sum equals the prefix itself, so it needs an "empty prefix" of 0 to subtract. Seeding the map with `new Map([[0, 1]])` on line 2 fixes it.',
    skills: ['debugging', 'problem-solving'],
  }),
  fillEx({
    slug: 'fill-isomorphic', title: 'Two maps for a one-to-one match',
    prompt: 'Complete the isomorphic check. Each map must catch a different kind of mismatch.',
    template: 'for (let i = 0; i < s.length; i++) {\n  const a = s[i], b = t[i];\n  if (st.has(a) && st.get(a) ___ b) return false;\n  if (ts.has(___) && ts.get(b) !== a) return false;\n  st.set(a, b);\n  ts.set(b, ___);\n}',
    blanks: [['!==', '!='], ['b'], ['a']],
    hints: ['`ts` maps characters of `t` back to `s`.'],
    explanation: 'The forward map rejects one `s` character mapping to two `t` characters. The reverse map, keyed by `b` and storing `a`, rejects two `s` characters mapping to the same `t` character.',
  }),
  ...hashMapsExtras,
  drill({
    slug: 'longest-subarray-k', title: 'Challenge: longest subarray with sum k', difficulty: 3,
    prompt: 'Export `longestSubarraySum(nums, k)`. Return the length of the **longest** contiguous subarray whose sum is exactly `k`, or 0 if there is none. Numbers may be negative. Aim for O(n).',
    fn: 'longestSubarraySum', params: 'nums, k',
    sol: code`
      export function longestSubarraySum(nums, k) {
        const firstIndex = new Map([[0, -1]]);
        let prefix = 0;
        let best = 0;
        for (let i = 0; i < nums.length; i++) {
          prefix += nums[i];
          if (firstIndex.has(prefix - k)) best = Math.max(best, i - firstIndex.get(prefix - k));
          if (!firstIndex.has(prefix)) firstIndex.set(prefix, i);
        }
        return best;
      }`,
    cases: [
      [[[1, -1, 5, -2, 3], 3], 4],
      [[[-2, -1, 2, 1], 1], 2],
      [[[1, 2, 3], 7], 0],
      [[[], 0], 0],
      [[[0, 0, 0], 0], 3],
      [[[3, 1, 0, 1, 8, 2, 3, 6], 5], 4],
    ],
    hints: ['Same prefix-sum idea as counting, but now you need positions.', 'Store the **first** index where each prefix appears; the earliest start gives the longest subarray.', 'Seed the empty prefix at index −1.'],
    why: 'For a subarray ending at i to be long, its start must be as early as possible, so the map keeps the first index of each prefix and never overwrites it. Seeding `0 → -1` makes a subarray that starts at index 0 have length i + 1.',
    skills: ['problem-solving'],
  }),
]);

// ---------------------------------------------------------------- Lesson 3

const twoPointers = lesson('two-pointers', 'Two Pointer Patterns', `
## Two indices, one pass

Two pointers replace a nested loop with two indices that each move in one direction only. Because neither index ever moves backward, the total work is O(n). There are two common layouts:

- **Opposite ends**: \`lo\` starts at 0, \`hi\` at the end, and they move toward each other. Use it on sorted data, palindromes, and "pick two boundaries" problems.
- **Same direction (read/write)**: a fast pointer reads every element and a slow pointer marks where the next kept element goes. Use it to filter or partition an array in place.

The hard part in an interview is the **argument** for why moving one pointer is safe. You must be able to say why no skipped pair could be better.

### Worked example: container with most water

*Heights stand at each index. Pick two lines that, with the x-axis, hold the most water.*

**Brute force:** try every pair, O(n²). **Optimize:** start with the widest pair. The water is \`width × min(height[lo], height[hi])\`.

\`\`\`js
function maxArea(height) {
  let lo = 0, hi = height.length - 1, best = 0;
  while (lo < hi) {
    const h = Math.min(height[lo], height[hi]);
    best = Math.max(best, h * (hi - lo));
    if (height[lo] < height[hi]) lo++;
    else hi--;
  }
  return best;
}
\`\`\`

Why move the **shorter** line? Every pair that keeps the shorter line is narrower and still limited by that same short height, so none of them can beat the current area. Discarding the short line loses nothing. Moving the taller line could only make things worse. One pass: O(n) time, O(1) space.

### Common mistakes

- Moving a pointer without a reason you can say out loud. If you cannot argue that skipped pairs are no better, the greedy step may be wrong.
- Using \`lo <= hi\` when a pair needs two different indices.
- Using opposite-end pointers on unsorted data for a sum problem. Sort first, or use a hash map.
- In read/write partitions, forgetting that the write pointer only advances when an element is kept.
`, [
  quiz({
    slug: 'quiz-pointer-layout',
    prompt: 'You must remove every `0` from an array **in place**, keeping the other elements in order. Which layout fits?',
    options: ['Same direction: a read pointer scans and a write pointer marks the next kept slot', 'Opposite ends moving toward each other, swapping each zero with the last non-zero value', 'Binary search for each zero', 'A hash map from value to index'],
    answer: 0,
    hints: ['Order must be preserved.'],
    explanation: 'A read/write pair copies each kept element forward to the write position, preserving order in one pass. Opposite-end swaps would scramble the order.',
  }),
  flashcard({
    slug: 'card-shorter-wall',
    front: 'In "container with most water", why is it safe to move the pointer at the **shorter** line?',
    back: 'Every remaining pair that keeps the shorter line is narrower and still capped by that height, so none can hold more water than the current pair. Discarding it loses no better answer.',
    explanation: 'This "no skipped pair could be better" argument is what makes a greedy pointer move correct, and it is what interviewers ask you to justify.',
  }),
  stepsEx({
    slug: 'worked-backspace',
    title: 'Narrating "backspace string compare"',
    prompt: 'Problem: in strings `s` and `t`, `#` means backspace. Return whether they are equal after typing. Example: `"ab#c"` and `"ad#c"` both become `"ac"`.',
    steps: [
      { text: '**Clarify.** "A backspace on empty text does nothing. Only lowercase letters and `#`. Empty strings are allowed."',
        question: 'What is the simplest correct approach?', options: ['Build each final string with a stack, then compare', 'Sort both strings', 'Count the letters in each string and compare the counts'], answer: 0 },
      { text: '**Brute force.** "Push letters onto an array, pop on `#`, join, compare. O(n + m) time and O(n + m) space." That is already linear, so the follow-up is usually O(1) space.',
        question: 'From which end can you tell whether a character survives without building anything?', options: ['From the end, because a `#` only deletes characters before it', 'From the start, deleting the character before each `#` as it is read', 'From the middle'], answer: 0 },
      { text: '**Optimize.** Walk both strings backward. Keep a `skip` counter: on `#` add one, on a letter with `skip > 0` subtract one and skip it. The next surviving letter of each string must match.',
        question: 'When one string runs out of surviving letters and the other does not, what is the answer?', options: ['Not equal', 'Equal', 'Keep going'], answer: 0 },
      { text: '**Test.** `"a##c"` vs `"#a#c"`: both reduce to `"c"`, equal. `"a#c"` vs `"b"`: `"c"` vs `"b"`, not equal. `""` vs `"#"`: both empty, equal.\n\n```js\nfunction backspaceCompare(s, t) {\n  let i = s.length - 1, j = t.length - 1;\n  const next = (str, k) => {\n    let skip = 0;\n    while (k >= 0) {\n      if (str[k] === "#") { skip++; k--; }\n      else if (skip > 0) { skip--; k--; }\n      else break;\n    }\n    return k;\n  };\n  while (true) {\n    i = next(s, i); j = next(t, j);\n    if (i < 0 || j < 0) return i < 0 && j < 0;\n    if (s[i] !== t[j]) return false;\n    i--; j--;\n  }\n}\n```\n\n**Complexity:** O(n + m) time, O(1) space.' },
    ],
    hints: ['A backspace only affects what comes before it.'],
    explanation: 'Starting with the stack solution earns credit and gives a baseline. The optimization comes from noticing that reading backward lets you know immediately whether a character is deleted, so two pointers with skip counters replace the stacks.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'max-area', title: 'Container with most water',
    prompt: 'Export `maxArea(height)`. Choose two indices `i < j`; the water they hold is `(j - i) * Math.min(height[i], height[j])`. Return the largest amount, or 0 for fewer than two lines.',
    fn: 'maxArea', params: 'height',
    sol: code`
      export function maxArea(height) {
        let lo = 0, hi = height.length - 1, best = 0;
        while (lo < hi) {
          best = Math.max(best, (hi - lo) * Math.min(height[lo], height[hi]));
          if (height[lo] < height[hi]) lo++;
          else hi--;
        }
        return best;
      }`,
    cases: [
      [[[1, 8, 6, 2, 5, 4, 8, 3, 7]], 49],
      [[[1, 1]], 1],
      [[[4, 3, 2, 1, 4]], 16],
      [[[1, 2, 1]], 2],
      [[[7]], 0],
      [[[2, 3, 10, 5, 7, 8, 9]], 36],
    ],
    hints: ['Start with the widest pair.', 'Move the pointer at the shorter line inward.'],
    why: 'The widest pair is the best start, and only moving the shorter line can ever find a bigger area. That argument lets one O(n) pass replace checking all O(n²) pairs.',
    skills: ['problem-solving'],
    reviewOf: `${C}/two-pointers/trap-water`,
  }),
  drill({
    slug: 'backspace-compare', title: 'Backspace string compare',
    prompt: 'Export `backspaceCompare(s, t)`. In both strings `#` is a backspace (it deletes the previous typed character, if any). Return `true` if both produce the same text.',
    fn: 'backspaceCompare', params: 's, t',
    sol: code`
      export function backspaceCompare(s, t) {
        const next = (str, k) => {
          let skip = 0;
          while (k >= 0) {
            if (str[k] === '#') { skip++; k--; }
            else if (skip > 0) { skip--; k--; }
            else break;
          }
          return k;
        };
        let i = s.length - 1, j = t.length - 1;
        while (true) {
          i = next(s, i);
          j = next(t, j);
          if (i < 0 || j < 0) return i < 0 && j < 0;
          if (s[i] !== t[j]) return false;
          i--;
          j--;
        }
      }`,
    cases: [
      [['ab#c', 'ad#c'], true],
      [['ab##', 'c#d#'], true],
      [['a#c', 'b'], false],
      [['', '#'], true],
      [['a##c', '#a#c'], true],
      [['bxj##tw', 'bxo#j##tw'], true],
      [['abc', 'ab'], false],
    ],
    hints: ['Building both strings with a stack is a fine first answer.', 'For O(1) space, walk backward and count pending backspaces.'],
    why: 'Either approach is linear. The backward two-pointer version avoids building new strings, because reading from the end tells you at once whether a character has been deleted by a later `#`.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'sort-colors', mutates: true, title: 'Dutch national flag',
    prompt: 'Export `sortColors(nums)`. `nums` contains only 0, 1, and 2. Sort it **in place** in one pass (no counting pass, no `sort`) and return the same array.',
    fn: 'sortColors', params: 'nums',
    sol: code`
      export function sortColors(nums) {
        let lo = 0, mid = 0, hi = nums.length - 1;
        while (mid <= hi) {
          if (nums[mid] === 0) {
            [nums[lo], nums[mid]] = [nums[mid], nums[lo]];
            lo++; mid++;
          } else if (nums[mid] === 2) {
            [nums[mid], nums[hi]] = [nums[hi], nums[mid]];
            hi--;
          } else mid++;
        }
        return nums;
      }`,
    cases: [
      [[[2, 0, 2, 1, 1, 0]], [0, 0, 1, 1, 2, 2]],
      [[[2, 0, 1]], [0, 1, 2]],
      [[[]], []],
      [[[1]], [1]],
      [[[2, 2, 0, 0]], [0, 0, 2, 2]],
    ],
    hints: ['Keep three regions: zeros before `lo`, twos after `hi`, unknown between `mid` and `hi`.', 'After swapping a 2 to the end, do not advance `mid`: the swapped-in value is still unknown.'],
    why: 'Three pointers split the array into known-0, known-1, unknown, and known-2 regions. Each step shrinks the unknown region by one, so it is one pass. Not advancing `mid` after a swap with `hi` is the subtle part: that element has not been looked at yet.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'remove-value', mutates: true, title: 'Remove a value in place', difficulty: 1,
    prompt: 'Export `removeValue(nums, val)`. Move every element not equal to `val` to the front of `nums`, in their original order, using a read pointer and a write pointer. Return `nums.slice(0, k)` where `k` is the number of kept elements.',
    fn: 'removeValue', params: 'nums, val',
    sol: code`
      export function removeValue(nums, val) {
        let write = 0;
        for (let read = 0; read < nums.length; read++) {
          if (nums[read] !== val) nums[write++] = nums[read];
        }
        return nums.slice(0, write);
      }`,
    cases: [
      [[[3, 2, 2, 3], 3], [2, 2]],
      [[[0, 1, 2, 2, 3, 0, 4, 2], 2], [0, 1, 3, 0, 4]],
      [[[], 1], []],
      [[[1, 1], 1], []],
      [[[4, 5], 9], [4, 5]],
    ],
    hints: ['`write` only moves forward when you keep an element.'],
    why: 'The read pointer visits everything; the write pointer marks the end of the kept prefix. Copying each kept element to `write` preserves order without extra arrays, the in-place filter that underlies many array interview questions.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'valid-palindrome-delete', title: 'Palindrome after one deletion',
    prompt: 'Export `validPalindrome(s)`. Return `true` if `s` reads the same forwards and backwards after deleting **at most one** character.',
    fn: 'validPalindrome', params: 's',
    sol: code`
      export function validPalindrome(s) {
        const isPal = (i, j) => {
          while (i < j) { if (s[i] !== s[j]) return false; i++; j--; }
          return true;
        };
        let i = 0, j = s.length - 1;
        while (i < j) {
          if (s[i] !== s[j]) return isPal(i + 1, j) || isPal(i, j - 1);
          i++; j--;
        }
        return true;
      }`,
    cases: [
      [['aba'], true],
      [['abca'], true],
      [['abc'], false],
      [[''], true],
      [['deeee'], true],
      [['cbbcc'], true],
      [['abccdba'], true],
      [['abcdeca'], false],
    ],
    hints: ['Move inward while the ends match.', 'At the first mismatch, try skipping the left character or the right one, and check the rest strictly.'],
    why: 'Only the first mismatch matters: one of its two characters must be the deleted one. Checking both options once keeps the whole thing O(n), where deleting each character and rechecking would be O(n²).',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'count-pairs-less', title: 'Count pairs below a target',
    prompt: 'Export `countPairsBelow(nums, target)`. Return how many index pairs `i < j` have `nums[i] + nums[j] < target`. The input is not sorted; do not modify it. Aim for O(n log n).',
    fn: 'countPairsBelow', params: 'nums, target',
    sol: code`
      export function countPairsBelow(nums, target) {
        const a = [...nums].sort((x, y) => x - y);
        let lo = 0, hi = a.length - 1, count = 0;
        while (lo < hi) {
          if (a[lo] + a[hi] < target) {
            count += hi - lo;
            lo++;
          } else hi--;
        }
        return count;
      }`,
    cases: [
      [[[-1, 1, 2, 3, 1], 2], 3],
      [[[-6, 2, 5, -2, -7, -1, 3], -2], 10],
      [[[], 5], 0],
      [[[1, 1], 3], 1],
      [[[5, 5, 5], 10], 0],
    ],
    hints: ['Sort a copy first. Pairs are unordered, so sorting does not change the count.', 'If `a[lo] + a[hi] < target`, then `a[lo]` pairs with every index from `lo + 1` to `hi`.'],
    why: 'Counting pairs does not depend on order, so sorting is allowed. Once sorted, a passing sum means every element between the pointers also passes with `a[lo]`, so you add `hi - lo` pairs at once instead of checking them one by one.',
    skills: ['problem-solving'],
  }),
  parsonsEx({
    slug: 'parsons-sort-colors', title: 'Three-way partition',
    prompt: 'Arrange the lines into the one-pass `sortColors` loop body.',
    lines: [
      'while (mid <= hi) {',
      '  if (nums[mid] === 0) {',
      '    [nums[lo], nums[mid]] = [nums[mid], nums[lo]];',
      '    lo++; mid++;',
      '  } else if (nums[mid] === 2) {',
      '    [nums[mid], nums[hi]] = [nums[hi], nums[mid]];',
      '    hi--;',
      '  } else mid++;',
      '}',
    ],
    distractors: ['    hi--; mid++;'],
    hints: ['After swapping with `hi`, the value now at `mid` has not been checked.'],
    explanation: 'Zeros swap to the front and both `lo` and `mid` advance, because the swapped-in value is a known 1 (or the same element). Twos swap to the back and only `hi` moves. Advancing `mid` there too (the distractor) would skip an unchecked value.',
  }),
  spotEx({
    slug: 'spot-wrong-wall', title: 'Moving the wrong wall',
    prompt: '`maxArea([1, 8, 6, 2, 5, 4, 8, 3, 7])` should return 49, but it returns 8. Click the line that causes it.',
    code: code`
      function maxArea(height) {
        let lo = 0, hi = height.length - 1, best = 0;
        while (lo < hi) {
          best = Math.max(best, (hi - lo) * Math.min(height[lo], height[hi]));
          if (height[lo] > height[hi]) lo++;
          else hi--;
        }
        return best;
      }`,
    bugLines: [5],
    hints: ['Which line should be discarded: the shorter or the taller?'],
    explanation: 'Line 5 moves the taller line away, so the short line at index 0 stays and caps every later area. The comparison must be `height[lo] < height[hi]`: discard the shorter line, which cannot be part of any better pair.',
    skills: ['debugging', 'problem-solving'],
  }),
  fillEx({
    slug: 'fill-pointer-vocab', title: 'Two-pointer vocabulary', mode: 'text',
    prompt: 'Fill in the missing words.',
    template: 'Two pointers turn an O(n²) pair search into O(___) because neither pointer ever moves ___. Opposite-end pointers on a sum problem require the array to be ___. A read/write pair filters in place while preserving ___.',
    blanks: [['n'], ['backward', 'backwards'], ['sorted'], ['order']],
    hints: ['Think about the total number of pointer moves.'],
    explanation: 'Each pointer moves at most n times in one direction, so the total work is linear. Sorted order is what lets you decide which pointer to move on a sum. The write pointer copies kept elements forward in the same order they were read.',
  }),
  ...twoPointersExtras,
  drill({
    slug: 'trap-water', title: 'Challenge: trapping rain water', difficulty: 3,
    prompt: 'Export `trap(height)`. Bars of width 1 have the given heights. Return how many units of rain water are trapped between them. Aim for O(n) time and O(1) extra space.',
    fn: 'trap', params: 'height',
    sol: code`
      export function trap(height) {
        let lo = 0, hi = height.length - 1;
        let leftMax = 0, rightMax = 0, water = 0;
        while (lo < hi) {
          if (height[lo] < height[hi]) {
            leftMax = Math.max(leftMax, height[lo]);
            water += leftMax - height[lo];
            lo++;
          } else {
            rightMax = Math.max(rightMax, height[hi]);
            water += rightMax - height[hi];
            hi--;
          }
        }
        return water;
      }`,
    cases: [
      [[[0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]], 6],
      [[[4, 2, 0, 3, 2, 5]], 9],
      [[[]], 0],
      [[[1, 2, 3]], 0],
      [[[3, 0, 3]], 3],
      [[[5, 1, 1, 1, 2]], 3],
    ],
    hints: ['Water above bar i is `min(tallest to the left, tallest to the right) - height[i]`.', 'Brute force computes both maxima for every bar: O(n²). Prefix and suffix max arrays make it O(n) with O(n) space.', 'With two pointers, the side with the lower bar is bounded by its own running max, so you can settle it now.'],
    why: 'Each bar holds water up to the lower of the two tallest walls around it. When `height[lo] < height[hi]`, a wall at least that tall exists on the right, so the left side\'s water depends only on `leftMax` and can be added immediately. Narrating the progression (brute force, prefix arrays, two pointers) is the classic way to present this problem.',
    skills: ['problem-solving'],
  }),
]);

export default module_('hashing-pointers', 'Hashing & Two Pointers', [method, hashMaps, twoPointers]);
