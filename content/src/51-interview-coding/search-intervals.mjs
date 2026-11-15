import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill } from './_kit.mjs';
import { searchExtras, intervalsExtras } from './w16-key-ideas.mjs';

const C = 'interview-coding/search-intervals';

// ---------------------------------------------------------------- Lesson 1

const search = lesson('binary-search-patterns', 'Binary Search Beyond Lookups', `
## Binary search is about a yes/no boundary

The Algorithms course used binary search to find a value in a sorted array. In interviews it shows up in two less obvious forms:

1. **A sorted array that has been bent**: rotated, or rising then falling. Each step compares \`nums[mid]\` with an end of the range to learn which half is "normal".
2. **Binary search on the answer**: the array is not what you search at all. You search a numeric range of possible answers, using a function \`feasible(x)\` that says yes or no.

Binary search on the answer works when \`feasible\` is **monotonic**: once it says yes for some x, it says yes for every larger x (or every smaller one). Then the answers look like \`no no no yes yes yes\`, and you find the first yes in O(log range) checks.

Signals: "minimum speed / capacity / days such that ...", "maximize the minimum", "smallest largest". These phrases describe a boundary.

### Worked example: minimum eating speed

*Koko has piles of bananas and h hours. At speed k she eats up to k bananas from one pile per hour. Find the smallest k that finishes in time.*

- **Clarify:** "h is at least the number of piles, so an answer always exists."
- **Brute force:** "Try k = 1, 2, 3, ... until it works. Up to max(piles) tries, each O(n)."
- **Optimize:** "If speed k works, any faster speed also works. That is monotonic, so binary search k between 1 and max(piles)."

\`\`\`js
function minEatingSpeed(piles, h) {
  const hours = (k) => piles.reduce((t, p) => t + Math.ceil(p / k), 0);
  let lo = 1, hi = Math.max(...piles);
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (hours(mid) <= h) hi = mid; // mid works: answer is mid or smaller
    else lo = mid + 1;            // too slow: answer is bigger
  }
  return lo;
}
\`\`\`

For \`[3, 6, 7, 11]\` and h = 8: speed 4 takes 1 + 2 + 2 + 3 = 8 hours (works), speed 3 takes 10 (too slow), so the answer is 4. Complexity: O(n log max).

### Common mistakes

- Writing \`hi = mid - 1\` when \`mid\` itself might be the answer. With the \`lo < hi\` template, a "yes" keeps \`mid\`.
- Choosing a search range that does not contain the answer (for example starting \`lo\` at 0 and dividing by zero).
- Using binary search when the predicate is not monotonic.
- Off-by-one loops that never end because \`lo\` and \`hi\` stop changing.
`, [
  quiz({
    slug: 'quiz-monotonic',
    prompt: 'Binary search on the answer needs `feasible(x)` to have which property?',
    options: ['Once it is true for some x, it stays true for every larger x', 'It must run in O(1) time', 'The input array must be sorted', 'It must return the answer directly, without a second comparison'],
    answer: 0,
    hints: ['Picture the results across all x: what pattern lets you halve the range?'],
    explanation: 'A monotonic predicate gives a pattern like `no no yes yes yes`, and binary search finds the boundary. The input array does not need to be sorted; you are searching the range of answers, not the array.',
  }),
  outputEx({
    slug: 'output-rotated-trace',
    prompt: 'Trace the search for the minimum of a rotated array. Predict the output.',
    code: code`
      const nums = [6, 7, 9, 1, 2, 3, 4, 5];
      let lo = 0, hi = nums.length - 1;
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        console.log(lo, mid, hi);
        if (nums[mid] > nums[hi]) lo = mid + 1;
        else hi = mid;
      }
      console.log('min', nums[lo]);`,
    hints: ['If `nums[mid] > nums[hi]`, the drop is to the right of mid.'],
    explanation: 'First mid = 3 holds 1, which is not greater than 5, so the minimum is at 3 or to its left: hi = 3. Then mid = 1 holds 7 > 1, so lo = 2. Then mid = 2 holds 9 > 1, so lo = 3. The range closes on index 3, value 1.',
  }),
  stepsEx({
    slug: 'worked-ship-capacity',
    title: 'Narrating "ship packages within D days"',
    prompt: 'Problem: packages with given weights must ship **in order**. Each day the ship carries a prefix of the remaining packages up to its capacity. Find the smallest capacity that ships everything in `days` days.',
    steps: [
      { text: '**Clarify.** "Order is fixed, and a package cannot be split. So the capacity must be at least the heaviest package." **Brute force:** "Try every capacity from the heaviest package upward and simulate."',
        question: 'What is the largest capacity you would ever need to try?', options: ['The sum of all weights (ship everything in one day)', 'The heaviest package times the number of days allowed', 'The number of packages'], answer: 0 },
      { text: 'So the answer lies in `[max(weights), sum(weights)]`. Simulating one capacity is a greedy O(n) pass: fill each day until the next package would overflow.',
        question: 'If capacity c ships in time, what about capacity c + 1?', options: ['It also ships in time', 'It might fail', 'It always needs more days'], answer: 0 },
      { text: 'More capacity never needs more days, so `feasible(c)` is monotonic: binary search the range for the first capacity that works.',
        question: 'For weights `[1..10]` and 5 days, which capacity is the answer?', options: ['15', '10', '55'], answer: 0 },
      { text: '**Test.** Capacity 15 ships `[1..5] [6,7] [8] [9] [10]`, exactly 5 days. Capacity 14 needs 6 days. So 15.\n\n```js\nfunction shipWithinDays(weights, days) {\n  const daysNeeded = (cap) => {\n    let d = 1, load = 0;\n    for (const w of weights) {\n      if (load + w > cap) { d++; load = 0; }\n      load += w;\n    }\n    return d;\n  };\n  let lo = Math.max(...weights), hi = weights.reduce((a, b) => a + b, 0);\n  while (lo < hi) {\n    const mid = Math.floor((lo + hi) / 2);\n    if (daysNeeded(mid) <= days) hi = mid; else lo = mid + 1;\n  }\n  return lo;\n}\n```\n\n**Complexity:** O(n log(sum)).' },
    ],
    hints: ['Find the range first, then the monotonic check.'],
    explanation: 'The pattern is always the same: bound the answer, write a greedy feasibility check, confirm it is monotonic, then binary search. Saying "more capacity never hurts" out loud is the justification interviewers want.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'find-min-rotated', title: 'Minimum of a rotated array',
    prompt: 'Export `findMin(nums)`. `nums` is an ascending array of distinct numbers that has been rotated (for example `[3, 4, 5, 1, 2]`), possibly by 0. Return the smallest value in O(log n).',
    fn: 'findMin', params: 'nums',
    sol: code`
      export function findMin(nums) {
        let lo = 0, hi = nums.length - 1;
        while (lo < hi) {
          const mid = Math.floor((lo + hi) / 2);
          if (nums[mid] > nums[hi]) lo = mid + 1;
          else hi = mid;
        }
        return nums[lo];
      }`,
    cases: [
      [[[3, 4, 5, 1, 2]], 1],
      [[[4, 5, 6, 7, 0, 1, 2]], 0],
      [[[11, 13, 15, 17]], 11],
      [[[2, 1]], 1],
      [[[5]], 5],
    ],
    hints: ['Compare the middle with the right end.', 'If `nums[mid] > nums[hi]`, the drop (and the minimum) is to the right of mid; otherwise mid could be the minimum.'],
    why: 'Comparing with the right end tells you which side contains the rotation point. When `nums[mid] <= nums[hi]`, the right half is sorted and mid might be the minimum, so `hi = mid` keeps it. Each step halves the range.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'search-rotated', title: 'Search a rotated array',
    prompt: 'Export `searchRotated(nums, target)`. `nums` is a rotated ascending array of distinct numbers. Return the index of `target`, or -1, in O(log n).',
    fn: 'searchRotated', params: 'nums, target',
    sol: code`
      export function searchRotated(nums, target) {
        let lo = 0, hi = nums.length - 1;
        while (lo <= hi) {
          const mid = Math.floor((lo + hi) / 2);
          if (nums[mid] === target) return mid;
          if (nums[lo] <= nums[mid]) {
            if (nums[lo] <= target && target < nums[mid]) hi = mid - 1;
            else lo = mid + 1;
          } else {
            if (nums[mid] < target && target <= nums[hi]) lo = mid + 1;
            else hi = mid - 1;
          }
        }
        return -1;
      }`,
    cases: [
      [[[4, 5, 6, 7, 0, 1, 2], 0], 4],
      [[[4, 5, 6, 7, 0, 1, 2], 3], -1],
      [[[1], 0], -1],
      [[[1, 3], 3], 1],
      [[[5, 1, 3], 5], 0],
      [[[6, 7, 1, 2, 3, 4, 5], 6], 0],
      [[[], 1], -1],
    ],
    hints: ['At every step, at least one half (lo..mid or mid..hi) is sorted.', 'Check whether the target lies inside the sorted half; if so search there, otherwise search the other half.'],
    why: 'A rotation breaks sortedness in only one place, so one half around `mid` is always in order. Testing whether the target fits inside that ordered half tells you which way to go, keeping the search O(log n).',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'peak-index', title: 'Peak of a mountain array',
    prompt: 'Export `peakIndex(arr)`. `arr` strictly increases and then strictly decreases (either part may be empty, but `arr` is not empty). Return the index of the largest value in O(log n).',
    fn: 'peakIndex', params: 'arr',
    sol: code`
      export function peakIndex(arr) {
        let lo = 0, hi = arr.length - 1;
        while (lo < hi) {
          const mid = Math.floor((lo + hi) / 2);
          if (arr[mid] < arr[mid + 1]) lo = mid + 1;
          else hi = mid;
        }
        return lo;
      }`,
    cases: [
      [[[0, 1, 0]], 1],
      [[[0, 2, 1, 0]], 1],
      [[[1, 3, 5, 7, 6]], 3],
      [[[9, 4, 1]], 0],
      [[[1, 2, 3]], 2],
      [[[4]], 0],
    ],
    hints: ['The yes/no question is "is the array still rising at mid?"', 'If `arr[mid] < arr[mid + 1]`, the peak is to the right.'],
    why: 'The predicate "still rising at i" is true up to the peak and false after it, a monotonic boundary even though the array itself is not sorted. Binary search finds the first index where the climb stops.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'search-matrix', title: 'Search a sorted matrix',
    prompt: 'Export `searchMatrix(matrix, target)`. Each row is ascending and each row\'s first value is greater than the previous row\'s last value. Return whether `target` appears, in O(log(rows × cols)).',
    fn: 'searchMatrix', params: 'matrix, target',
    sol: code`
      export function searchMatrix(matrix, target) {
        const rows = matrix.length, cols = rows ? matrix[0].length : 0;
        let lo = 0, hi = rows * cols - 1;
        while (lo <= hi) {
          const mid = Math.floor((lo + hi) / 2);
          const v = matrix[Math.floor(mid / cols)][mid % cols];
          if (v === target) return true;
          if (v < target) lo = mid + 1;
          else hi = mid - 1;
        }
        return false;
      }`,
    cases: [
      [[[[1, 3, 5, 7], [10, 11, 16, 20], [23, 30, 34, 60]], 3], true],
      [[[[1, 3, 5, 7], [10, 11, 16, 20], [23, 30, 34, 60]], 13], false],
      [[[[1, 3, 5, 7], [10, 11, 16, 20], [23, 30, 34, 60]], 60], true],
      [[[], 1], false],
      [[[[5]], 5], true],
    ],
    hints: ['The matrix read row by row is one sorted list.', 'Index `i` of that list is `matrix[Math.floor(i / cols)][i % cols]`.'],
    why: 'Treating the matrix as a flattened sorted array lets one ordinary binary search do the work, with index math instead of copying. Recognizing a familiar problem in disguise is the pattern skill.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'min-eating-speed', title: 'Minimum eating speed',
    prompt: 'Export `minEatingSpeed(piles, h)`. At speed `k`, one pile of size `p` takes `Math.ceil(p / k)` hours. Return the smallest integer `k` that finishes all piles within `h` hours (`h` is at least the number of piles).',
    fn: 'minEatingSpeed', params: 'piles, h',
    sol: code`
      export function minEatingSpeed(piles, h) {
        const hours = (k) => piles.reduce((t, p) => t + Math.ceil(p / k), 0);
        let lo = 1, hi = Math.max(...piles);
        while (lo < hi) {
          const mid = Math.floor((lo + hi) / 2);
          if (hours(mid) <= h) hi = mid;
          else lo = mid + 1;
        }
        return lo;
      }`,
    cases: [
      [[[3, 6, 7, 11], 8], 4],
      [[[30, 11, 23, 4, 20], 5], 30],
      [[[30, 11, 23, 4, 20], 6], 23],
      [[[1, 1, 1], 3], 1],
      [[[1000000], 2], 500000],
    ],
    hints: ['A faster speed never takes more hours.', 'Binary search speeds from 1 to the largest pile.'],
    why: 'The hours needed only go down as speed goes up, so "finishes in time" is monotonic in k. Searching the range 1..max takes O(log max) feasibility checks instead of trying every speed, which matters for piles like 1,000,000.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'ship-within-days', title: 'Ship within D days',
    prompt: 'Export `shipWithinDays(weights, days)`. Packages ship in order; each day carries consecutive packages whose total weight is at most the capacity. Return the smallest capacity that ships everything within `days` days.',
    fn: 'shipWithinDays', params: 'weights, days',
    sol: code`
      export function shipWithinDays(weights, days) {
        const daysNeeded = (cap) => {
          let d = 1, load = 0;
          for (const w of weights) {
            if (load + w > cap) { d++; load = 0; }
            load += w;
          }
          return d;
        };
        let lo = Math.max(...weights), hi = weights.reduce((a, b) => a + b, 0);
        while (lo < hi) {
          const mid = Math.floor((lo + hi) / 2);
          if (daysNeeded(mid) <= days) hi = mid;
          else lo = mid + 1;
        }
        return lo;
      }`,
    cases: [
      [[[1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 5], 15],
      [[[3, 2, 2, 4, 1, 4], 3], 6],
      [[[1, 2, 3, 1, 1], 4], 3],
      [[[10], 1], 10],
      [[[5, 5, 5], 1], 15],
    ],
    hints: ['The answer lies between the heaviest package and the total weight.', 'Write `daysNeeded(cap)` greedily, then binary search for the first capacity that needs at most `days` days.'],
    why: 'The lower bound comes from "no package can be split" and the upper bound from "everything in one day". The greedy simulation is optimal for a fixed capacity, and more capacity never needs more days, so binary search applies.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'min-days-bouquets', title: 'Earliest day for bouquets',
    prompt: 'Export `minDays(bloomDay, m, k)`. Flower `i` blooms on day `bloomDay[i]`. A bouquet needs `k` **adjacent** bloomed flowers, and each flower can be used once. Return the earliest day on which you can make `m` bouquets, or -1 if it is impossible.',
    fn: 'minDays', params: 'bloomDay, m, k',
    sol: code`
      export function minDays(bloomDay, m, k) {
        if (m * k > bloomDay.length) return -1;
        const canMake = (day) => {
          let bouquets = 0, run = 0;
          for (const b of bloomDay) {
            run = b <= day ? run + 1 : 0;
            if (run === k) { bouquets++; run = 0; }
          }
          return bouquets >= m;
        };
        let lo = Math.min(...bloomDay), hi = Math.max(...bloomDay);
        while (lo < hi) {
          const mid = Math.floor((lo + hi) / 2);
          if (canMake(mid)) hi = mid;
          else lo = mid + 1;
        }
        return lo;
      }`,
    cases: [
      [[[1, 10, 3, 10, 2], 3, 1], 3],
      [[[1, 10, 3, 10, 2], 3, 2], -1],
      [[[7, 7, 7, 7, 12, 7, 7], 2, 3], 12],
      [[[1000000000, 1000000000], 1, 1], 1000000000],
      [[[1, 10, 2, 9, 3, 8, 4, 7, 5, 6], 4, 2], 9],
    ],
    hints: ['First rule out the impossible case: you need m × k flowers in total.', 'Waiting longer never makes fewer flowers bloom, so "can make m bouquets by day d" is monotonic in d.'],
    why: 'This is binary search on the answer with a different feasibility check: count runs of k adjacent bloomed flowers. Clarifying the impossible case first (not enough flowers at all) keeps the search from returning a meaningless day.',
    skills: ['problem-solving'],
    reviewOf: `${C}/binary-search-patterns/kth-smallest-matrix`,
  }),
  parsonsEx({
    slug: 'parsons-answer-search', title: 'The first feasible answer',
    prompt: 'Arrange the lines into a generic `firstFeasible(lo, hi, feasible)` that returns the smallest x in `[lo, hi]` with `feasible(x)` true (assume `feasible(hi)` is true).',
    lines: [
      'function firstFeasible(lo, hi, feasible) {',
      '  while (lo < hi) {',
      '    const mid = Math.floor((lo + hi) / 2);',
      '    if (feasible(mid)) hi = mid;',
      '    else lo = mid + 1;',
      '  }',
      '  return lo;',
      '}',
    ],
    distractors: ['    if (feasible(mid)) hi = mid - 1;'],
    hints: ['A feasible mid might be the answer itself.'],
    explanation: 'When `mid` is feasible, the answer is `mid` or smaller, so `hi = mid` keeps it. When it is not, the answer is strictly larger. The distractor discards a feasible `mid`, which can skip the answer.',
  }),
  spotEx({
    slug: 'spot-rotated-min', title: 'Minimum lost in rotation',
    prompt: '`findMin([4, 5, 1, 2, 3])` should return 1, but it returns 4. Click the line that causes it.',
    code: code`
      function findMin(nums) {
        let lo = 0, hi = nums.length - 1;
        while (lo < hi) {
          const mid = Math.floor((lo + hi) / 2);
          if (nums[mid] > nums[hi]) lo = mid + 1;
          else hi = mid - 1;
        }
        return nums[lo];
      }`,
    bugLines: [6],
    hints: ['When `nums[mid] <= nums[hi]`, could `mid` itself be the minimum?'],
    explanation: 'On the first step mid holds 1, the minimum, but line 6 sets `hi = mid - 1` and throws it away. When the right half is sorted, mid may be the minimum, so the update must be `hi = mid`.',
    skills: ['debugging', 'problem-solving'],
  }),
  fillEx({
    slug: 'fill-search-range', title: 'Bounding the answer',
    prompt: 'Complete the search range for "smallest ship capacity that ships all packages in D days".',
    template: 'let lo = Math.___(...weights);\nlet hi = weights.reduce((a, b) => a + b, ___);\nwhile (lo ___ hi) {\n  const mid = Math.floor((lo + hi) / 2);\n  if (daysNeeded(mid) <= days) hi = mid;\n  else lo = mid + 1;\n}',
    blanks: [['max'], ['0'], ['<']],
    hints: ['The ship must at least hold the heaviest package.'],
    explanation: 'The smallest possible answer is the heaviest single package, the largest is the total weight. With `hi = mid` on success, the loop runs while `lo < hi` and ends with both on the first feasible capacity.',
  }),
  ...searchExtras,
  drill({
    slug: 'kth-smallest-matrix', title: 'Challenge: kth smallest in a sorted matrix', difficulty: 3,
    prompt: 'Export `kthSmallest(matrix, k)`. `matrix` is n × n, and every row and every column is ascending. Return the k-th smallest value (1-based, counting duplicates). Do it without flattening and sorting: binary search on the **value**.',
    fn: 'kthSmallest', params: 'matrix, k',
    sol: code`
      export function kthSmallest(matrix, k) {
        const n = matrix.length;
        const countAtMost = (x) => {
          let count = 0, col = n - 1;
          for (let row = 0; row < n; row++) {
            while (col >= 0 && matrix[row][col] > x) col--;
            count += col + 1;
          }
          return count;
        };
        let lo = matrix[0][0], hi = matrix[n - 1][n - 1];
        while (lo < hi) {
          const mid = Math.floor((lo + hi) / 2);
          if (countAtMost(mid) >= k) hi = mid;
          else lo = mid + 1;
        }
        return lo;
      }`,
    cases: [
      [[[[1, 5, 9], [10, 11, 13], [12, 13, 15]], 8], 13],
      [[[[-5]], 1], -5],
      [[[[1, 2], [1, 3]], 2], 1],
      [[[[1, 2], [1, 3]], 4], 3],
      [[[[1, 3, 5], [6, 7, 12], [11, 14, 14]], 6], 11],
      [[[[-4, -2], [-3, 0]], 3], -2],
    ],
    hints: ['The answer is a value between `matrix[0][0]` and the bottom-right corner.', '"How many values are ≤ x?" grows with x, so you can binary search x for the first value with count ≥ k.', 'Count in O(n) with a staircase walk: start at the top-right, move left while the value is too big.'],
    why: 'Searching values instead of positions works because `countAtMost(x)` is monotonic. The smallest x with at least k values ≤ x is always a value present in the matrix. The staircase count is O(n) per check, so the total is O(n log(range)), and `Math.floor` keeps the midpoint correct for negative values.',
    skills: ['problem-solving'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const intervals = lesson('intervals', 'Interval Problems', `
## Sort first, then sweep

Interval questions (meetings, bookings, ranges of numbers) almost always start with **sorting**. Once intervals are ordered by start time, every overlap involves neighbours, so a single left-to-right pass can merge, count, or compare them.

Two facts carry most problems:

- **Overlap test:** intervals \`[a, b]\` and \`[c, d]\` overlap when \`a <= d && c <= b\`. Clarify whether touching endpoints count: in meeting rooms, one meeting ending at 10 and another starting at 10 do not conflict.
- **Sort key:** sort by **start** to merge or insert. Sort by **end** for greedy "keep as many as possible" problems, because finishing early leaves the most room.

### Worked example: merge overlapping intervals

*Given intervals, merge every group that overlaps (touching counts) and return them sorted.*

**Brute force:** repeatedly compare every pair and merge until nothing changes, O(n²) or worse. **Optimize:** sort by start, then each interval either extends the last merged one or starts a new one.

\`\`\`js
function merge(intervals) {
  const sorted = [...intervals].sort((x, y) => x[0] - y[0]);
  const out = [];
  for (const [s, e] of sorted) {
    const last = out.at(-1);
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else out.push([s, e]);
  }
  return out;
}
\`\`\`

Trace \`[[1, 3], [8, 10], [2, 6]]\`: sorted is \`[1, 3], [2, 6], [8, 10]\`. \`[2, 6]\` starts before 3 ends, so the last becomes \`[1, 6]\`. \`[8, 10]\` starts after 6, so it is new. Result \`[[1, 6], [8, 10]]\`. Sorting dominates: O(n log n).

### Common mistakes

- Forgetting to sort, or sorting the caller's array in place without saying so.
- Setting \`last[1] = e\` instead of \`Math.max(last[1], e)\`: a short interval inside a long one would shrink it.
- Mixing up whether touching endpoints overlap. Ask, then write the comparison to match (\`<\` versus \`<=\`).
- Counting meeting rooms by comparing only neighbours. Three meetings can overlap even if no two neighbours share an end.
`, [
  quiz({
    slug: 'quiz-sort-key',
    prompt: 'You want to remove the **fewest** intervals so the rest do not overlap. Which sort makes the greedy choice correct?',
    options: ['Sort by end time and keep each interval that starts after the last kept one ends', 'Sort by start time and keep the longest interval from each group of overlapping ones', 'Sort by length and keep the shortest', 'No sort; compare every pair'],
    answer: 0,
    hints: ['Which interval leaves the most room for the ones after it?'],
    explanation: 'Keeping the interval that ends earliest leaves the most room for the rest, so sorting by end and greedily keeping non-overlapping intervals maximizes the number kept. Removals are the total minus the kept count.',
  }),
  flashcard({
    slug: 'card-overlap-test',
    front: 'Write the test for whether closed intervals `[a, b]` and `[c, d]` overlap.',
    back: '`a <= d && c <= b`: each one starts before the other ends. For half-open intervals (end not included, like meetings), use `a < d && c < b`.',
    explanation: 'Checking the two "starts before the other ends" conditions covers every arrangement, including one interval inside another.',
  }),
  stepsEx({
    slug: 'worked-insert-interval',
    title: 'Narrating "insert an interval"',
    prompt: 'Problem: `intervals` is sorted and non-overlapping. Insert `newInterval` and merge where needed. Example: `[[1, 3], [6, 9]]` plus `[2, 5]` → `[[1, 5], [6, 9]]`.',
    steps: [
      { text: '**Clarify.** "The input is already sorted and non-overlapping. Touching counts as overlapping. Empty input returns just the new interval." **Brute force:** "Append, sort, and run the full merge: O(n log n)."',
        question: 'What does the existing order let you do better?', options: ['One linear pass in three phases', 'Binary search only, with no pass', 'Nothing; sorting is required'], answer: 0 },
      { text: '**Optimize.** Walk once. Phase 1: copy intervals that end **before** the new one starts.',
        question: 'What happens in phase 2?', options: ['Absorb every interval that overlaps the new one, widening it', 'Copy the rest unchanged', 'Sort the remainder'], answer: 0 },
      { text: 'Phase 2: while an interval starts at or before the new one ends, widen the new one to `[min(starts), max(ends)]`. Then push it.',
        question: 'What is left for phase 3?', options: ['Copy every remaining interval as is', 'Merge them pairwise with each other first', 'Drop them'], answer: 0 },
      { text: '**Test.** `[[1, 2], [3, 5], [6, 7], [8, 10], [12, 16]]` plus `[4, 8]`: phase 1 copies `[1, 2]`; phase 2 absorbs `[3, 5]`, `[6, 7]`, `[8, 10]` into `[3, 10]`; phase 3 copies `[12, 16]`.\n\n```js\nfunction insert(intervals, [s, e]) {\n  const out = [];\n  let i = 0;\n  while (i < intervals.length && intervals[i][1] < s) out.push(intervals[i++]);\n  while (i < intervals.length && intervals[i][0] <= e) {\n    s = Math.min(s, intervals[i][0]);\n    e = Math.max(e, intervals[i][1]);\n    i++;\n  }\n  out.push([s, e]);\n  while (i < intervals.length) out.push(intervals[i++]);\n  return out;\n}\n```\n\n**Complexity:** O(n).' },
    ],
    hints: ['Before, overlapping, after.'],
    explanation: 'Using what the input already guarantees (sorted, disjoint) turns a sort-and-merge into three simple linear phases. Saying the phases out loud before coding makes the loop conditions easy to get right.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'merge-intervals', title: 'Merge overlapping intervals',
    prompt: 'Export `merge(intervals)`. Each interval is `[start, end]` (closed). Merge all overlapping intervals (touching endpoints overlap) and return the result sorted by start. Do not modify the input.',
    fn: 'merge', params: 'intervals',
    sol: code`
      export function merge(intervals) {
        const sorted = intervals.map((iv) => [...iv]).sort((x, y) => x[0] - y[0]);
        const out = [];
        for (const [s, e] of sorted) {
          const last = out.at(-1);
          if (last && s <= last[1]) last[1] = Math.max(last[1], e);
          else out.push([s, e]);
        }
        return out;
      }`,
    cases: [
      [[[[1, 3], [2, 6], [8, 10], [15, 18]]], [[1, 6], [8, 10], [15, 18]]],
      [[[[1, 4], [4, 5]]], [[1, 5]]],
      [[[[1, 10], [2, 3]]], [[1, 10]]],
      [[[]], []],
      [[[[5, 6], [1, 2]]], [[1, 2], [5, 6]]],
    ],
    hints: ['Sort a copy by start.', 'Extend the last merged interval with `Math.max`, or start a new one.'],
    why: 'After sorting by start, an interval can only overlap the most recent merged one, so one pass suffices. `Math.max` matters when an interval sits entirely inside the previous one, like `[2, 3]` inside `[1, 10]`.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'insert-interval', title: 'Insert and merge',
    prompt: 'Export `insert(intervals, newInterval)`. `intervals` is sorted by start and non-overlapping. Insert `newInterval`, merging any intervals it overlaps (touching counts), and return the new sorted list in O(n).',
    fn: 'insert', params: 'intervals, newInterval',
    sol: code`
      export function insert(intervals, newInterval) {
        let [s, e] = newInterval;
        const out = [];
        let i = 0;
        while (i < intervals.length && intervals[i][1] < s) out.push(intervals[i++]);
        while (i < intervals.length && intervals[i][0] <= e) {
          s = Math.min(s, intervals[i][0]);
          e = Math.max(e, intervals[i][1]);
          i++;
        }
        out.push([s, e]);
        while (i < intervals.length) out.push(intervals[i++]);
        return out;
      }`,
    cases: [
      [[[[1, 3], [6, 9]], [2, 5]], [[1, 5], [6, 9]]],
      [[[[1, 2], [3, 5], [6, 7], [8, 10], [12, 16]], [4, 8]], [[1, 2], [3, 10], [12, 16]]],
      [[[], [5, 7]], [[5, 7]]],
      [[[[1, 5]], [6, 8]], [[1, 5], [6, 8]]],
      [[[[3, 5]], [1, 2]], [[1, 2], [3, 5]]],
      [[[[1, 5]], [0, 0]], [[0, 0], [1, 5]]],
    ],
    hints: ['Three phases: intervals entirely before, intervals that overlap, intervals entirely after.', "Copy intervals whose end is below the new start; then, while an interval starts at or before the new end, widen the new interval with `Math.min` / `Math.max`; push it; copy the rest. Touching (end === start) counts as overlap."],
    why: 'The input is already sorted and disjoint, so you never need to sort. Intervals ending before the new start are copied, overlapping ones are absorbed into a widened interval, and the rest are copied. Each interval is touched once.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'can-attend', title: 'Can one person attend every meeting?', difficulty: 1,
    prompt: 'Export `canAttendMeetings(meetings)`. Each meeting is `[start, end]`, and a meeting ending at time t does not conflict with one starting at t. Return `true` if no two meetings overlap.',
    fn: 'canAttendMeetings', params: 'meetings',
    sol: code`
      export function canAttendMeetings(meetings) {
        const sorted = [...meetings].sort((a, b) => a[0] - b[0]);
        for (let i = 1; i < sorted.length; i++) {
          if (sorted[i][0] < sorted[i - 1][1]) return false;
        }
        return true;
      }`,
    cases: [
      [[[[0, 30], [5, 10], [15, 20]]], false],
      [[[[7, 10], [2, 4]]], true],
      [[[[1, 5], [5, 8]]], true],
      [[[]], true],
      [[[[3, 9], [1, 2], [8, 10]]], false],
    ],
    hints: ['After sorting by start, compare each meeting with the previous one.'],
    why: 'Sorted by start, any conflict shows up between neighbours: if a meeting starts before the previous one ends, they overlap. The strict `<` encodes the clarified rule that back-to-back meetings are fine.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'erase-overlaps', title: 'Fewest removals for no overlap',
    prompt: 'Export `eraseOverlapIntervals(intervals)`. Return the minimum number of intervals to remove so the rest do not overlap. Intervals that only touch (`[1, 2]` and `[2, 3]`) do not overlap.',
    fn: 'eraseOverlapIntervals', params: 'intervals',
    sol: code`
      export function eraseOverlapIntervals(intervals) {
        const sorted = [...intervals].sort((a, b) => a[1] - b[1]);
        let kept = 0, lastEnd = -Infinity;
        for (const [s, e] of sorted) {
          if (s >= lastEnd) { kept++; lastEnd = e; }
        }
        return intervals.length - kept;
      }`,
    cases: [
      [[[[1, 2], [2, 3], [3, 4], [1, 3]]], 1],
      [[[[1, 2], [1, 2], [1, 2]]], 2],
      [[[[1, 2], [2, 3]]], 0],
      [[[]], 0],
      [[[[1, 100], [11, 22], [1, 11], [2, 12]]], 2],
    ],
    hints: ['Maximize the number you keep instead.', 'Sort by end; keep an interval when it starts at or after the last kept end.'],
    why: 'Always keeping the interval that ends first leaves the most room for later ones, which is the classic exchange argument for interval scheduling. Removals are what is left over.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'interval-intersection', title: 'Intersect two interval lists',
    prompt: 'Export `intervalIntersection(a, b)`. Each list is sorted and non-overlapping, with closed intervals. Return the list of intersections in order. A single shared point counts (`[1, 3]` and `[3, 4]` intersect in `[3, 3]`).',
    fn: 'intervalIntersection', params: 'a, b',
    sol: code`
      export function intervalIntersection(a, b) {
        const out = [];
        let i = 0, j = 0;
        while (i < a.length && j < b.length) {
          const lo = Math.max(a[i][0], b[j][0]);
          const hi = Math.min(a[i][1], b[j][1]);
          if (lo <= hi) out.push([lo, hi]);
          if (a[i][1] < b[j][1]) i++;
          else j++;
        }
        return out;
      }`,
    cases: [
      [[[[0, 2], [5, 10], [13, 23], [24, 25]], [[1, 5], [8, 12], [15, 24], [25, 26]]], [[1, 2], [5, 5], [8, 10], [15, 23], [24, 24], [25, 25]]],
      [[[[1, 3], [5, 9]], []], []],
      [[[[1, 7]], [[3, 10]]], [[3, 7]]],
      [[[[1, 2]], [[3, 4]]], []],
    ],
    hints: ['Two pointers, one per list.', 'After comparing, advance whichever interval ends first: it cannot intersect anything later in the other list.'],
    why: 'This combines interval logic with two pointers. The intersection of two intervals is `[max(starts), min(ends)]` when that is non-empty. The interval that ends first is finished, so advancing it keeps the scan linear.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'busiest-time', title: 'The busiest moment',
    prompt: 'Export `busiestTime(meetings)`. Meetings are `[start, end]` with the end excluded (a meeting ending at 10 is over at 10). Return `[time, count]`: the earliest time at which the most meetings are running, and that count. Return `[null, 0]` for no meetings.',
    fn: 'busiestTime', params: 'meetings',
    sol: code`
      export function busiestTime(meetings) {
        const events = [];
        for (const [s, e] of meetings) { events.push([s, 1]); events.push([e, -1]); }
        events.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
        let running = 0, best = 0, bestTime = null;
        for (const [t, d] of events) {
          running += d;
          if (running > best) { best = running; bestTime = t; }
        }
        return [bestTime, best];
      }`,
    cases: [
      [[[[1, 4], [2, 5], [7, 9]]], [2, 2]],
      [[[[1, 3], [3, 5]]], [1, 1]],
      [[[]], [null, 0]],
      [[[[0, 10], [2, 4], [3, 6], [5, 7]]], [3, 3]],
      [[[[5, 8], [1, 2], [5, 6]]], [5, 2]],
    ],
    hints: ['Turn each meeting into a +1 event at its start and a −1 event at its end.', 'Sort by time, and put −1 before +1 at the same time, since an ending meeting frees its slot first.'],
    why: 'A sweep line replaces "compare every pair" with a sorted list of events and a running counter. Processing ends before starts at equal times encodes the half-open rule, so back-to-back meetings are not counted as overlapping.',
    skills: ['problem-solving'],
    reviewOf: `${C}/intervals/min-meeting-rooms`,
  }),
  parsonsEx({
    slug: 'parsons-merge', title: 'Sort, then extend or start',
    prompt: 'Arrange the lines into `merge(intervals)`.',
    lines: [
      'function merge(intervals) {',
      '  const sorted = [...intervals].sort((x, y) => x[0] - y[0]), out = [];',
      '  for (const [s, e] of sorted) {',
      '    const last = out.at(-1);',
      '    if (last && s <= last[1]) last[1] = Math.max(last[1], e);',
      '    else out.push([s, e]);',
      '  }',
      '  return out;',
      '}',
    ],
    distractors: ['    if (last && s <= last[1]) last[1] = e;'],
    hints: ['What if the current interval fits entirely inside the last one?'],
    explanation: 'Sort first, then each interval either extends the last merged one or starts a new one. The distractor sets the end to `e` even when `e` is smaller, shrinking an interval that contains the current one.',
  }),
  spotEx({
    slug: 'spot-merge-shrink', title: 'An interval that shrinks',
    prompt: '`merge([[1, 10], [2, 3]])` should return `[[1, 10]]`, but it returns `[[1, 3]]`. Click the line that causes it.',
    code: code`
      function merge(intervals) {
        const sorted = [...intervals].sort((x, y) => x[0] - y[0]);
        const out = [];
        for (const [s, e] of sorted) {
          const last = out.at(-1);
          if (last && s <= last[1]) last[1] = e;
          else out.push([s, e]);
        }
        return out;
      }`,
    bugLines: [6],
    hints: ['`[2, 3]` lies entirely inside `[1, 10]`.'],
    explanation: 'Line 6 replaces the end with the current end even when it is smaller, so `[1, 10]` becomes `[1, 3]`. It must keep the larger end: `last[1] = Math.max(last[1], e)`.',
    skills: ['debugging', 'problem-solving'],
  }),
  matchEx({
    slug: 'match-interval-tasks', title: 'Interval task to technique',
    pairs: [
      ['Combine all overlapping ranges', 'Sort by start, extend the last'],
      ['Keep the most non-overlapping bookings', 'Sort by end, greedy keep'],
      ['Most meetings running at once', 'Sweep over start and end events'],
      ['Overlaps between two sorted lists', 'Two pointers, advance the earlier end'],
      ['Add one range to a sorted disjoint list', 'Copy before, absorb overlaps, copy after'],
    ],
    hints: ['Think about what the final answer is: a list, a count, or a maximum.'],
    explanation: 'Merging and inserting rely on start order. Maximizing kept intervals relies on end order. Peak concurrency is a sweep over events, and intersecting two sorted lists is a two-pointer walk.',
  }),
  ...intervalsExtras,
  drill({
    slug: 'min-meeting-rooms', title: 'Challenge: minimum meeting rooms', difficulty: 3,
    prompt: 'Export `minMeetingRooms(meetings)`. Each meeting is `[start, end]`; a room freed at time t can host a meeting starting at t. Return the minimum number of rooms so every meeting gets one.',
    fn: 'minMeetingRooms', params: 'meetings',
    sol: code`
      export function minMeetingRooms(meetings) {
        const starts = meetings.map((m) => m[0]).sort((a, b) => a - b);
        const ends = meetings.map((m) => m[1]).sort((a, b) => a - b);
        let rooms = 0, best = 0, j = 0;
        for (let i = 0; i < starts.length; i++) {
          while (j < ends.length && ends[j] <= starts[i]) { rooms--; j++; }
          rooms++;
          best = Math.max(best, rooms);
        }
        return best;
      }`,
    cases: [
      [[[[0, 30], [5, 10], [15, 20]]], 2],
      [[[[7, 10], [2, 4]]], 1],
      [[[]], 0],
      [[[[1, 5], [5, 10], [10, 15]]], 1],
      [[[[1, 10], [2, 7], [3, 19], [8, 12], [10, 20], [11, 30]]], 4],
      [[[[1, 2], [1, 2], [1, 2]]], 3],
    ],
    hints: ['The answer is the largest number of meetings running at the same moment.', 'Sort starts and ends separately. Walk the starts; before each one, release every meeting that ended at or before it.', 'A min-heap of end times (next module) solves it too.'],
    why: 'Rooms needed equals peak concurrency. Sorting starts and ends separately works because you only care how many meetings are active, not which ones. Releasing ends that are `<=` the next start encodes the "room is free at t" rule. O(n log n) for the sorts.',
    skills: ['problem-solving'],
  }),
]);

export default module_('search-intervals', 'Binary Search & Intervals', [search, intervals]);
