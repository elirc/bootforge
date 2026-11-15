// Wave 16 key-idea carriers: big-o, hash-maps, two-pointers.
// (a) Large-n variants of classic problems: the big test is generated inside the test code (about 1e5 to 2e5
//     elements), so an O(n^2) solution runs out of the grader's time budget while the reference takes milliseconds.
// (b) "State the complexity" fill items.
import { fillEx, code } from '../_lib.mjs';
import { tested } from './_kit.mjs';

const TIMED = `const timed = (f) => { const t0 = performance.now(); const r = f(); return [r, performance.now() - t0]; };
const fast = (ms, n, aim) => assert.ok(ms < 6000, 'took ' + Math.round(ms) + ' ms for n = ' + n + ': aim for ' + aim);
const rng = ((s) => () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648)(20261113);`;
const LARGE_NOTE = (n, aim) => `\n\nOne hidden test calls your function on an input of about ${n} elements, built by the test itself. An O(n²) solution does not finish in time; ${aim} does.`;

// ---------------------------------------------------------------- spellings for "state the complexity"
const O = {
  1: ['O(1)'],
  logn: ['O(log n)', 'O(log(n))', 'O(lg n)', 'O(log2 n)', 'O(log_2 n)'],
  n: ['O(n)'],
  nlogn: ['O(n log n)', 'O(n*log n)', 'O(n * log n)', 'O(n log(n))', 'O(n*log(n))', 'O(n·log n)', 'O(n lg n)', 'O(n log2 n)'],
  nlogk: ['O(n log k)', 'O(n*log k)', 'O(n * log k)', 'O(n log(k))', 'O(n*log(k))', 'O(n·log k)', 'O(n lg k)'],
  n2: ['O(n^2)', 'O(n²)', 'O(n*n)', 'O(n**2)', 'O(n * n)'],
  mn: ['O(m*n)', 'O(mn)', 'O(m n)', 'O(n*m)', 'O(nm)', 'O(m × n)', 'O(m x n)', 'O(rows*cols)', 'O(rows * cols)'],
  k: ['O(k)'],
};

// ---------------------------------------------------------------- interview-method
export const methodExtras = [
  tested({
    slug: 'two-sum-large',
    title: 'Two sum at scale',
    skills: ['hash-maps', 'big-o'],
    fn: 'twoSumIndices', params: 'nums, target',
    prompt: 'Export `twoSumIndices(nums, target)`. Return `[i, j]` with `i < j` and `nums[i] + nums[j] === target`, or `null` when no such pair exists. When several pairs exist, return the one whose `j` is smallest, and for that `j` the smallest `i`. Do not use the same element twice.' + LARGE_NOTE('200,000', 'one pass with a Map from value to index'),
    sol: code`
      export function twoSumIndices(nums, target) {
        const seen = new Map();
        for (let j = 0; j < nums.length; j++) {
          const i = seen.get(target - nums[j]);
          if (i !== undefined) return [i, j];
          if (!seen.has(nums[j])) seen.set(nums[j], j);
        }
        return null;
      }`,
    pre: TIMED,
    tests: [
      ['small cases', `assert.deepStrictEqual(mod.twoSumIndices([2, 7, 11, 15], 9), [0, 1]);
assert.deepStrictEqual(mod.twoSumIndices([3, 2, 4], 6), [1, 2], 'an element cannot pair with itself');
assert.deepStrictEqual(mod.twoSumIndices([3, 3], 6), [0, 1]);`],
      ['edge: no pair, and the earliest pair wins', `assert.equal(mod.twoSumIndices([1, 2, 3], 100), null);
assert.equal(mod.twoSumIndices([], 0), null);
assert.deepStrictEqual(mod.twoSumIndices([1, 4, 4, 1, 5], 5), [0, 1]);
assert.deepStrictEqual(mod.twoSumIndices([5, 1, 1, 5], 6), [0, 1]);`],
      ['edge: n = 200,000 with the only pair at the very end', `const n = 200000, target = 1999999999;
const nums = Array.from({ length: n }, (_, i) => 2 * (i + 1));
nums[n - 2] = 3; nums[n - 1] = target - 3;
const [got, ms] = timed(() => mod.twoSumIndices(nums, target));
assert.deepStrictEqual(got, [n - 2, n - 1]);
fast(ms, n, 'O(n) with a Map');`],
    ],
    hints: [
      'For each `nums[j]`, the partner you need is `target - nums[j]`. Have you seen it at an earlier index?',
      'A Map from value to its first index answers that in O(1); store `nums[j]` only after checking, so it cannot pair with itself.',
    ],
    why: 'The nested-loop brute force checks every pair, about n²/2 = 2 x 10^10 comparisons for 200,000 numbers, which is minutes, not milliseconds. Remembering each value\'s first index in a Map turns "have I seen the complement?" into one lookup, so a single pass of 200,000 steps finds the pair. Keeping the first index and checking before inserting also gives the earliest pair and stops an element pairing with itself.',
  }),
];

// ---------------------------------------------------------------- hash-maps
export const hashMapsExtras = [
  tested({
    slug: 'subarray-sum-k-large',
    title: 'Count subarrays summing to k, at scale',
    skills: ['hash-maps', 'big-o'],
    fn: 'countSubarraysWithSum', params: 'nums, k',
    prompt: 'Export `countSubarraysWithSum(nums, k)`: the number of non-empty contiguous subarrays of the integer array `nums` whose sum is exactly `k`. Values may be negative or zero.' + LARGE_NOTE('200,000', 'prefix sums counted in a Map'),
    sol: code`
      export function countSubarraysWithSum(nums, k) {
        const seen = new Map([[0, 1]]);
        let sum = 0;
        let count = 0;
        for (const x of nums) {
          sum += x;
          count += seen.get(sum - k) ?? 0;
          seen.set(sum, (seen.get(sum) ?? 0) + 1);
        }
        return count;
      }`,
    pre: TIMED,
    tests: [
      ['small cases', `assert.equal(mod.countSubarraysWithSum([1, 1, 1], 2), 2);
assert.equal(mod.countSubarraysWithSum([1, 2, 3], 3), 2);
assert.equal(mod.countSubarraysWithSum([], 0), 0);`],
      ['edge: negatives and zeros', `assert.equal(mod.countSubarraysWithSum([1, -1, 0], 0), 3);
assert.equal(mod.countSubarraysWithSum([3, 4, -7, 3, 1, 3, 1, -4, -2, -2], 7), 3);`],
      ['edge: n = 200,000', `const n = 200000;
const zeros = new Array(n).fill(0);
let [got, ms] = timed(() => mod.countSubarraysWithSum(zeros, 0));
assert.equal(got, n * (n + 1) / 2, 'every subarray of zeros sums to 0');
fast(ms, n, 'O(n) with prefix sums in a Map');
const alt = Array.from({ length: n }, (_, i) => (i % 2 ? -1 : 1));
[got, ms] = timed(() => mod.countSubarraysWithSum(alt, 0));
assert.equal(got, 10000000000);
fast(ms, n, 'O(n) with prefix sums in a Map');`],
    ],
    hints: [
      'The sum of `nums[i..j]` is `prefix[j + 1] - prefix[i]`, so you want earlier prefixes equal to `prefix - k`.',
      'Count prefix sums in a Map as you go, seeded with `0 -> 1` for subarrays that start at index 0.',
    ],
    why: 'Trying every start and extending to every end is O(n²): about 2 x 10^10 additions for 200,000 zeros, far beyond the time limit. Each subarray sum is a difference of two prefix sums, so counting how often each prefix value has appeared answers "how many subarrays end here with sum k" in one Map lookup. The `0 -> 1` seed and the negative values are what rule out a sliding window, which only works when all values are positive.',
  }),
  fillEx({
    slug: 'fill-complexity-pair-check',
    title: 'State the complexity: two ways to find a pair',
    skills: ['big-o', 'hash-maps'],
    mode: 'text',
    difficulty: 2,
    prompt:
      'Both functions answer "does any pair in `nums` sum to `target`?" for an array of length n. State the time complexity of each, and the extra space of the second, in big-O notation (for example `O(n)`).\n\n' +
      '```js\nfunction hasPairA(nums, target) {\n  for (let i = 0; i < nums.length; i++) {\n    if (nums.slice(i + 1).includes(target - nums[i])) return true;\n  }\n  return false;\n}\n\nfunction hasPairB(nums, target) {\n  const seen = new Set();\n  for (const x of nums) {\n    if (seen.has(target - x)) return true;\n    seen.add(x);\n  }\n  return false;\n}\n```',
    template: 'hasPairA runs in ___ time in the worst case. hasPairB runs in ___ time and uses ___ extra space.',
    blanks: [O.n2, O.n, O.n],
    hints: [
      '`slice` and `includes` each walk the rest of the array: that is a loop hidden inside a loop.',
      'A Set lookup is about constant time, and the Set can grow to hold every element.',
    ],
    explanation:
      '`includes` (and the `slice` copy) scan up to n elements for each of the n outer iterations, so hasPairA is O(n^2) even though it has only one visible loop. hasPairB does one O(1) Set lookup per element, O(n) in total, and pays for it with O(n) memory for the Set. Spotting a linear method call inside a loop is the everyday version of this analysis.',
  }),
];

// ---------------------------------------------------------------- two-pointers
export const twoPointersExtras = [
  tested({
    slug: 'count-pairs-less-large',
    title: 'Count pairs below a target, at scale',
    skills: ['two-pointers', 'big-o'],
    fn: 'countPairsBelow', params: 'sorted, target',
    prompt: 'Export `countPairsBelow(sorted, target)`. `sorted` is an array of integers in ascending order. Return the number of index pairs `i < j` with `sorted[i] + sorted[j] < target`.' + LARGE_NOTE('200,000', 'two pointers moving toward each other'),
    sol: code`
      export function countPairsBelow(sorted, target) {
        let lo = 0;
        let hi = sorted.length - 1;
        let count = 0;
        while (lo < hi) {
          if (sorted[lo] + sorted[hi] < target) {
            count += hi - lo;
            lo++;
          } else {
            hi--;
          }
        }
        return count;
      }`,
    pre: TIMED,
    tests: [
      ['small cases', `assert.equal(mod.countPairsBelow([-1, 1, 1, 2, 3], 2), 3);
assert.equal(mod.countPairsBelow([2, 2, 2, 2], 5), 6);
assert.equal(mod.countPairsBelow([1, 2, 3], 0), 0);`],
      ['edge: empty, one element, and the strict bound', `assert.equal(mod.countPairsBelow([], 5), 0);
assert.equal(mod.countPairsBelow([1], 5), 0);
assert.equal(mod.countPairsBelow([1, 2, 3, 4], 5), 2, 'pairs summing to exactly 5 do not count');`],
      ['edge: n = 200,000', `const n = 200000;
const sorted = Array.from({ length: n }, (_, i) => i);
const [got, ms] = timed(() => mod.countPairsBelow(sorted, n));
assert.equal(got, (n / 2) * (n / 2));
fast(ms, n, 'O(n) with two pointers');`],
    ],
    hints: [
      'With `lo` at the start and `hi` at the end: if `sorted[lo] + sorted[hi] < target`, what do you know about every element between them?',
      'Then all `hi - lo` pairs `(lo, lo+1..hi)` count at once and `lo` moves right; otherwise `hi` moves left. Each step moves one pointer, so the loop runs at most n times.',
    ],
    why: 'Checking every pair is about 2 x 10^10 additions for 200,000 numbers. Because the array is sorted, when the smallest remaining value plus `sorted[hi]` is below the target, every element between them also works with `sorted[lo]`, so one step counts `hi - lo` pairs. Each step moves exactly one pointer inward, so the whole count is O(n) time and O(1) space.',
  }),
];

// ---------------------------------------------------------------- window-patterns
export const windowExtras = [
  tested({
    slug: 'longest-k-distinct-large',
    title: 'At most k distinct characters, at scale',
    skills: ['two-pointers', 'big-o'],
    fn: 'longestKDistinct', params: 's, k',
    prompt: 'Export `longestKDistinct(s, k)`: the length of the longest substring of `s` that contains at most `k` distinct characters. `k` is a non-negative integer.' + LARGE_NOTE('200,000', 'a sliding window with a Map of counts'),
    sol: code`
      export function longestKDistinct(s, k) {
        const counts = new Map();
        let left = 0;
        let best = 0;
        for (let right = 0; right < s.length; right++) {
          counts.set(s[right], (counts.get(s[right]) ?? 0) + 1);
          while (counts.size > k) {
            const c = s[left++];
            const n = counts.get(c) - 1;
            if (n === 0) counts.delete(c);
            else counts.set(c, n);
          }
          best = Math.max(best, right - left + 1);
        }
        return best;
      }`,
    pre: TIMED,
    tests: [
      ['small cases', `assert.equal(mod.longestKDistinct('eceba', 2), 3);
assert.equal(mod.longestKDistinct('abaccc', 2), 4);
assert.equal(mod.longestKDistinct('aa', 1), 2);`],
      ['edge: k = 0 and the empty string', `assert.equal(mod.longestKDistinct('abc', 0), 0);
assert.equal(mod.longestKDistinct('', 2), 0);
assert.equal(mod.longestKDistinct('abc', 5), 3);`],
      ['edge: n = 200,000', `const s = 'c' + 'ab'.repeat(99999) + 'c';
const [got, ms] = timed(() => mod.longestKDistinct(s, 2));
assert.equal(got, 199998);
fast(ms, s.length, 'O(n) with a sliding window');`],
    ],
    hints: [
      'Grow the window on the right one character at a time and keep a Map of character counts inside it.',
      'While the Map has more than `k` keys, shrink from the left (delete a key when its count reaches 0); record the window length after each step.',
    ],
    why: 'Restarting the scan at every left index rescans almost the whole string for each start when the window stays valid, about n²/2 steps for the 200,000-character test. The window never needs to move backwards: each character enters once on the right and leaves at most once on the left, so the total work is O(n). The Map of counts makes "how many distinct characters are inside?" an O(1) question.',
  }),
];

// ---------------------------------------------------------------- monotonic-stack
export const stackExtras = [
  tested({
    slug: 'daily-temperatures-large',
    title: 'Days until warmer, at scale',
    skills: ['big-o'],
    fn: 'daysUntilWarmer', params: 'temps',
    prompt: 'Export `daysUntilWarmer(temps)`. For each day, return how many days you wait until a strictly warmer temperature, or 0 if none comes. Return a new array of the same length.' + LARGE_NOTE('200,000', 'a stack of waiting days'),
    sol: code`
      export function daysUntilWarmer(temps) {
        const out = new Array(temps.length).fill(0);
        const stack = [];
        for (let i = 0; i < temps.length; i++) {
          while (stack.length && temps[stack.at(-1)] < temps[i]) {
            const j = stack.pop();
            out[j] = i - j;
          }
          stack.push(i);
        }
        return out;
      }`,
    pre: TIMED,
    tests: [
      ['small cases', `assert.deepStrictEqual(mod.daysUntilWarmer([73, 74, 75, 71, 69, 72, 76, 73]), [1, 1, 4, 2, 1, 1, 0, 0]);
assert.deepStrictEqual(mod.daysUntilWarmer([30, 60, 90]), [1, 1, 0]);`],
      ['edge: equal temperatures are not warmer', `assert.deepStrictEqual(mod.daysUntilWarmer([50, 50, 51]), [2, 1, 0]);
assert.deepStrictEqual(mod.daysUntilWarmer([]), []);`],
      ['edge: n = 200,000 getting colder every day', `const n = 200000;
const temps = Array.from({ length: n }, (_, i) => n - i);
const [got, ms] = timed(() => mod.daysUntilWarmer(temps));
assert.equal(got.length, n);
assert.ok(got.every((d) => d === 0), 'no day is followed by a warmer one');
fast(ms, n, 'O(n) with a monotonic stack');
const saw = Array.from({ length: n }, (_, i) => (i % 2 ? 2 : 1));
const [got2] = timed(() => mod.daysUntilWarmer(saw));
assert.equal(got2[0], 1); assert.equal(got2[1], 0); assert.equal(got2[n - 2], 1);`],
    ],
    hints: [
      'Keep the indices of days still waiting for a warmer day on a stack; their temperatures never increase from bottom to top.',
      'When today is warmer than the top, pop it and record `today - thatDay`; keep popping, then push today. Every index is pushed and popped at most once.',
    ],
    why: 'Scanning forward from every day is O(n²) in the worst case: on 200,000 days that only get colder, each scan runs to the end, about 2 x 10^10 comparisons. The stack only holds days still waiting, and each day is pushed once and popped at most once, so the nested `while` does O(n) work in total. That amortized argument is the standard answer to "isn\'t a loop inside a loop quadratic?".',
  }),
  fillEx({
    slug: 'fill-complexity-amortized-stack',
    title: 'State the complexity: a loop inside a loop that is still linear',
    skills: ['big-o'],
    mode: 'text',
    difficulty: 2,
    prompt:
      'State the time and extra space of `nextGreater` for an array of length n, in big-O notation. Look at how many times each index can enter and leave the stack, not only at the shape of the loops.\n\n' +
      '```js\nfunction nextGreater(nums) {\n  const out = new Array(nums.length).fill(-1);\n  const stack = [];\n  for (let i = 0; i < nums.length; i++) {\n    while (stack.length && nums[stack.at(-1)] < nums[i]) {\n      out[stack.pop()] = nums[i];\n    }\n    stack.push(i);\n  }\n  return out;\n}\n```',
    template: 'Each index is pushed once and popped at most ___ time(s), so the total time is ___ and the extra space is ___.',
    blanks: [['once', '1', 'one'], O.n, O.n],
    hints: [
      'Count pushes and pops over the whole run, not per iteration of the outer loop.',
      'The stack and the output array can each hold up to n entries.',
    ],
    explanation:
      'The inner `while` only pops, and an index can be popped only after it was pushed, so across the whole run there are at most n pushes and n pops: O(n) total time, amortized O(1) per element. The stack can hold all n indices (for a decreasing array) and the output has n entries, so the extra space is O(n). Answering O(n^2) because of the nested loops is the classic slip here.',
  }),
];

// ---------------------------------------------------------------- binary-search-patterns
export const searchExtras = [
  fillEx({
    slug: 'fill-complexity-rotated-min',
    title: 'State the complexity: minimum of a rotated array',
    skills: ['big-o'],
    mode: 'text',
    difficulty: 1,
    prompt:
      'State the time and extra space of `findMin` for a rotated sorted array of n distinct numbers, in big-O notation.\n\n' +
      '```js\nfunction findMin(nums) {\n  let lo = 0;\n  let hi = nums.length - 1;\n  while (lo < hi) {\n    const mid = (lo + hi) >> 1;\n    if (nums[mid] > nums[hi]) lo = mid + 1;\n    else hi = mid;\n  }\n  return nums[lo];\n}\n```',
    template: 'Time: ___. Extra space: ___.',
    blanks: [O.logn, O['1']],
    hints: ['How much of the range `lo..hi` is left after each iteration?', 'Only a few number variables are kept, whatever n is.'],
    explanation:
      'Each iteration keeps one half of the range `lo..hi`, so after about log2(n) iterations one element is left: O(log n) time. Only `lo`, `hi` and `mid` are stored, which is O(1) extra space. A linear scan would also find the minimum, in O(n); the sorted halves are what allow the halving.',
  }),
];

// ---------------------------------------------------------------- intervals
export const intervalsExtras = [
  tested({
    slug: 'can-attend-large',
    title: 'Can one person attend every meeting, at scale?',
    skills: ['big-o'],
    fn: 'canAttendAll', params: 'intervals',
    prompt: 'Export `canAttendAll(intervals)`. Each interval is `[start, end]`, a half-open range: a meeting that ends at 10 does not overlap one that starts at 10. Return `true` when no two meetings overlap. Do not modify the input.' + LARGE_NOTE('200,000', 'sorting by start and comparing neighbours'),
    sol: code`
      export function canAttendAll(intervals) {
        const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
        for (let i = 1; i < sorted.length; i++) {
          if (sorted[i][0] < sorted[i - 1][1]) return false;
        }
        return true;
      }`,
    pre: TIMED,
    tests: [
      ['small cases', `assert.equal(mod.canAttendAll([[0, 30], [5, 10], [15, 20]]), false);
assert.equal(mod.canAttendAll([[7, 10], [2, 4]]), true);`],
      ['edge: back-to-back meetings, empty input, no mutation', `const input = Object.freeze([Object.freeze([5, 8]), Object.freeze([1, 5])]);
assert.equal(mod.canAttendAll(input), true, 'ending at 5 and starting at 5 do not overlap');
assert.equal(mod.canAttendAll([]), true);
assert.equal(mod.canAttendAll([[1, 4], [2, 3]]), false, 'one meeting inside another');`],
      ['edge: n = 200,000 shuffled meetings', `const n = 200000;
const list = Array.from({ length: n }, (_, i) => [2 * i, 2 * i + 2]);
for (let i = n - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
const [got, ms] = timed(() => mod.canAttendAll(list));
assert.equal(got, true);
fast(ms, n, 'O(n log n): sort, then compare neighbours');
assert.equal(mod.canAttendAll([...list.slice(0, 2000), [77777, 77778]]), list.slice(0, 2000).every(([a, b]) => b <= 77777 || a >= 77778), 'an overlap hidden among many meetings');`],
    ],
    hints: [
      'After sorting by start time, which meetings can a meeting possibly overlap with?',
      'Only its neighbour in sorted order: compare each start with the previous end, on a copy so the input stays unchanged.',
    ],
    why: 'Comparing every pair of meetings is about 2 x 10^10 checks for 200,000 meetings. Once they are sorted by start, a meeting can only collide with the one just before it, so one O(n) pass after an O(n log n) sort decides the answer. Sorting a copy keeps the caller\'s array intact, and the strict `<` is what lets back-to-back meetings pass.',
  }),
  fillEx({
    slug: 'fill-complexity-merge-intervals',
    title: 'State the complexity: merge intervals',
    skills: ['big-o'],
    mode: 'text',
    difficulty: 2,
    prompt:
      'State the time and extra space of `merge` for n intervals, in big-O notation. Count the output array as extra space.\n\n' +
      '```js\nfunction merge(intervals) {\n  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);\n  const out = [];\n  for (const [start, end] of sorted) {\n    const last = out.at(-1);\n    if (last && start <= last[1]) last[1] = Math.max(last[1], end);\n    else out.push([start, end]);\n  }\n  return out;\n}\n```',
    template: 'The sort costs ___ and the loop costs ___, so the total time is ___. Extra space: ___.',
    blanks: [O.nlogn, O.n, O.nlogn, O.n],
    hints: ['Comparison sorts cost n log n; the loop visits each interval once.', 'Keep the largest term. The sorted copy and the output can each hold n intervals.'],
    explanation:
      'Sorting n intervals by start is O(n log n), and the merge loop touches each interval once, O(n). The total keeps the dominant term, O(n log n). The sorted copy and the output each hold up to n intervals, so the extra space is O(n). Stating the bottleneck (the sort) is the part interviewers listen for.',
  }),
];

// ---------------------------------------------------------------- grid-search
export const gridExtras = [
  fillEx({
    slug: 'fill-complexity-grid-bfs',
    title: 'State the complexity: BFS over a grid',
    skills: ['big-o'],
    mode: 'text',
    difficulty: 2,
    prompt:
      'The grid has m rows and n columns. State the time and extra space of `shortestPath` in big-O notation, in terms of m and n.\n\n' +
      '```js\nfunction shortestPath(grid) {\n  const m = grid.length, n = grid[0].length;\n  const dist = grid.map((row) => row.map(() => -1));\n  const queue = [[0, 0]];\n  dist[0][0] = 0;\n  for (let head = 0; head < queue.length; head++) {\n    const [r, c] = queue[head];\n    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {\n      const nr = r + dr, nc = c + dc;\n      if (nr < 0 || nc < 0 || nr >= m || nc >= n) continue;\n      if (grid[nr][nc] === 1 || dist[nr][nc] !== -1) continue;\n      dist[nr][nc] = dist[r][c] + 1;\n      queue.push([nr, nc]);\n    }\n  }\n  return dist[m - 1][n - 1];\n}\n```',
    template: 'Each cell enters the queue at most once and checks 4 neighbours, so the time is ___. The dist grid and the queue use ___ extra space.',
    blanks: [O.mn, O.mn],
    hints: ['How many times can one cell be pushed, given the `dist !== -1` check?', 'The four directions are a constant factor.'],
    explanation:
      'A cell is pushed only when its distance is still -1 and gets a distance immediately, so each of the m*n cells is processed at most once with 4 constant-time neighbour checks: O(m*n) time. The `dist` grid has m*n entries and the queue can hold up to m*n cells, so the extra space is O(m*n) as well. Marking cells when they are enqueued, not when they are dequeued, is what keeps the bound.',
  }),
];

// ---------------------------------------------------------------- graph-search
export const graphExtras = [
  tested({
    slug: 'count-components-large',
    title: 'Connected components, at scale',
    skills: ['big-o'],
    fn: 'countComponents', params: 'n, edges',
    prompt: 'Export `countComponents(n, edges)`. Nodes are `0..n-1` and `edges` is a list of undirected `[a, b]` pairs. Return the number of connected components (a node with no edges is its own component).' + LARGE_NOTE('100,000 nodes and edges', 'building an adjacency list once and visiting each node and edge once'),
    sol: code`
      export function countComponents(n, edges) {
        const adj = Array.from({ length: n }, () => []);
        for (const [a, b] of edges) {
          adj[a].push(b);
          adj[b].push(a);
        }
        const seen = new Uint8Array(n);
        let count = 0;
        for (let start = 0; start < n; start++) {
          if (seen[start]) continue;
          count++;
          seen[start] = 1;
          const stack = [start];
          while (stack.length) {
            const node = stack.pop();
            for (const next of adj[node]) {
              if (!seen[next]) {
                seen[next] = 1;
                stack.push(next);
              }
            }
          }
        }
        return count;
      }`,
    pre: TIMED,
    tests: [
      ['small cases', `assert.equal(mod.countComponents(5, [[0, 1], [1, 2], [3, 4]]), 2);
assert.equal(mod.countComponents(5, [[0, 1], [1, 2], [2, 3], [3, 4]]), 1);`],
      ['edge: isolated nodes, cycles and repeated edges', `assert.equal(mod.countComponents(4, []), 4);
assert.equal(mod.countComponents(4, [[0, 1], [1, 2], [2, 0], [0, 1]]), 2);
assert.equal(mod.countComponents(1, []), 1);`],
      ['edge: n = 100,000 with chains of 50', `const n = 100000;
const edges = [];
for (let i = 0; i + 1 < n; i++) if ((i + 1) % 50 !== 0) edges.push([i, i + 1]);
for (let i = edges.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [edges[i], edges[j]] = [edges[j], edges[i]]; }
const [got, ms] = timed(() => mod.countComponents(n, edges));
assert.equal(got, 2000);
fast(ms, n, 'O(V + E) with an adjacency list');`],
    ],
    hints: [
      'Scanning the whole edge list to find one node\'s neighbours costs O(E) per node. Build an adjacency list first.',
      'Then start a DFS or BFS from every unvisited node, count each start, and mark nodes when you push them.',
    ],
    why: 'Looking up neighbours by scanning the edge list makes each visit O(E), so the whole search is O(V x E), about 10^10 steps for 100,000 nodes and edges. Building the adjacency list once costs O(E), and then every node and edge is handled a constant number of times: O(V + E). An iterative stack also avoids the call-stack limit that a recursive DFS can hit on long chains.',
  }),
];

// ---------------------------------------------------------------- heaps
export const heapsExtras = [
  fillEx({
    slug: 'fill-complexity-top-k-heap',
    title: 'State the complexity: top k with a small heap',
    skills: ['big-o'],
    mode: 'text',
    difficulty: 2,
    prompt:
      '`topK(nums, k)` keeps a min-heap of at most k elements (`heap.push` and `heap.pop` cost O(log size)). State the time and extra space for n numbers in big-O notation, in terms of n and k.\n\n' +
      '```js\nfunction topK(nums, k) {\n  const heap = new MinHeap();\n  for (const x of nums) {\n    heap.push(x);\n    if (heap.size > k) heap.pop();   // drop the smallest\n  }\n  return heap.toArray();\n}\n```',
    template: 'Each of the n numbers costs at most two heap operations on a heap of size about k, so the time is ___. The heap holds at most k + 1 numbers, so the extra space is ___.',
    blanks: [O.nlogk, O.k],
    hints: ['The heap never grows past k + 1 elements, so each operation costs log k, not log n.', 'Constants such as the "+ 1" disappear in big-O.'],
    explanation:
      'Every number is pushed once and at most one number is popped per push, each costing O(log k) because the heap is capped at about k elements: O(n log k) in total. Sorting everything would be O(n log n), which is worse when k is much smaller than n. The extra space is the heap, O(k), independent of n, which is why this pattern also works on a stream.',
  }),
];

// ---------------------------------------------------------------- dp-basics
export const dpExtras = [
  tested({
    slug: 'longest-increasing-large',
    title: 'Longest increasing subsequence, at scale',
    skills: ['big-o'],
    fn: 'lisLength', params: 'nums',
    prompt: 'Export `lisLength(nums)`: the length of the longest strictly increasing subsequence of `nums` (not necessarily contiguous).' + LARGE_NOTE('200,000', 'keeping the smallest tail of each length and binary searching it, O(n log n),'),
    sol: code`
      export function lisLength(nums) {
        const tails = [];
        for (const x of nums) {
          let lo = 0;
          let hi = tails.length;
          while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if (tails[mid] < x) lo = mid + 1;
            else hi = mid;
          }
          tails[lo] = x;
        }
        return tails.length;
      }`,
    pre: TIMED + `
const ref = (nums) => { const t = []; for (const x of nums) { let lo = 0, hi = t.length; while (lo < hi) { const m = (lo + hi) >> 1; if (t[m] < x) lo = m + 1; else hi = m; } t[lo] = x; } return t.length; };`,
    tests: [
      ['small cases', `assert.equal(mod.lisLength([10, 9, 2, 5, 3, 7, 101, 18]), 4);
assert.equal(mod.lisLength([0, 1, 0, 3, 2, 3]), 4);
assert.equal(mod.lisLength([]), 0);`],
      ['edge: equal values do not increase; 60 random arrays', `assert.equal(mod.lisLength([7, 7, 7]), 1);
assert.equal(mod.lisLength([3, 1, 2, 1, 2, 3]), 3);
for (let run = 0; run < 60; run++) {
  const arr = Array.from({ length: 1 + Math.floor(rng() * 40) }, () => Math.floor(rng() * 20));
  assert.equal(mod.lisLength(arr), ref(arr), 'generated array ' + run);
}`],
      ['edge: n = 200,000', `const n = 200000;
const rising = Array.from({ length: n }, (_, i) => i);
let [got, ms] = timed(() => mod.lisLength(rising));
assert.equal(got, n);
fast(ms, n, 'O(n log n) with tails and binary search');
const noisy = Array.from({ length: n }, () => Math.floor(rng() * 1e9));
[got, ms] = timed(() => mod.lisLength(noisy));
assert.equal(got, ref(noisy));
fast(ms, n, 'O(n log n) with tails and binary search');`],
    ],
    hints: [
      'The O(n²) DP asks every earlier element for each element. Instead keep `tails[len]`: the smallest possible last value of an increasing subsequence of length `len + 1`.',
      '`tails` stays sorted, so for each number binary search the first tail that is `>= x` and replace it (or append when there is none). The answer is `tails.length`.',
    ],
    why: 'The textbook DP compares each element with every earlier one, about 2 x 10^10 comparisons for 200,000 numbers. Keeping only the smallest tail for each subsequence length loses nothing, because a smaller tail can always be extended at least as far, and those tails are sorted, so each number costs one O(log n) binary search. Using `<` in the search (first tail `>= x`) is what makes the subsequence strictly increasing.',
  }),
];
