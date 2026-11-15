import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, stepsEx, code } from '../_lib.mjs';
import { drill } from './_kit.mjs';
import { windowExtras, stackExtras } from './w16-key-ideas.mjs';

const C = 'interview-coding/windows-stacks';

// ---------------------------------------------------------------- Lesson 1

const windows = lesson('window-patterns', 'Sliding Window Patterns', `
## Recognizing a window problem

Reach for a sliding window when the problem asks about a **contiguous** subarray or substring, and the answer is "longest", "shortest", "count of", or "all positions" of ranges that satisfy a rule. The window is the range \`[lo, hi]\`. You grow it by moving \`hi\` and shrink it by moving \`lo\`. Both only move forward, so the whole scan is O(n).

- **Fixed size k**: add the new element, remove the element that fell out, check.
- **Variable size**: grow until the window breaks the rule, then shrink from the left until it is valid again. Record the answer whenever the window is valid.

The window works only when the rule is **monotonic**: if a window is valid, every smaller window inside it is valid too (or the reverse for "at least" rules). That is why sums with negative numbers need prefix sums instead.

### Worked example: longest run of 1s with up to k flips

*Given 0s and 1s, you may flip at most k zeros. Return the longest run of 1s.*

**Rephrase out loud:** "Find the longest window containing at most k zeros." That is a variable window with a counter.

\`\`\`js
function longestOnes(nums, k) {
  let lo = 0, zeros = 0, best = 0;
  for (let hi = 0; hi < nums.length; hi++) {
    if (nums[hi] === 0) zeros++;
    while (zeros > k) {
      if (nums[lo] === 0) zeros--;
      lo++;
    }
    best = Math.max(best, hi - lo + 1);
  }
  return best;
}
\`\`\`

Trace \`[1, 1, 0, 0, 1]\` with k = 1: the window grows to \`[1, 1, 0]\` (length 3). Adding the second 0 makes \`zeros = 2\`, so \`lo\` moves past the first 0. The window \`[0, 1]\` ends with length 2, so the answer is 3. Each index enters and leaves once: O(n) time, O(1) space.

### Common mistakes

- Recording the answer **before** shrinking, which counts an invalid window.
- Shrinking with \`if\` instead of \`while\`, so the window can stay invalid.
- Forgetting to undo the outgoing element's contribution (decrement its count, delete a zero count from a Map).
- Using a window when the rule is not monotonic, such as exact sums with negative numbers.
`, [
  quiz({
    slug: 'quiz-window-signal',
    prompt: 'Which problem is the best fit for a **variable** sliding window?',
    options: ['Longest substring that contains at most two distinct letters', 'Number of pairs anywhere in the array that sum to 10, counted in one pass', 'Shortest path between two cells in a maze', 'Sum of every element at an even index'],
    answer: 0,
    hints: ['Look for "contiguous" and a rule that a smaller window keeps satisfying.'],
    explanation: 'A substring is contiguous, and "at most two distinct letters" stays true when you shrink a valid window, so grow-then-shrink works. Pairs anywhere are not contiguous (use a hash map), and a maze is a BFS problem.',
  }),
  outputEx({
    slug: 'output-window-trace',
    prompt: 'This traces the "at most k zeros" window for `[1, 0, 0, 1, 1, 0]` with k = 1. Predict the output.',
    code: code`
      const nums = [1, 0, 0, 1, 1, 0];
      const k = 1;
      let lo = 0, zeros = 0, best = 0;
      for (let hi = 0; hi < nums.length; hi++) {
        if (nums[hi] === 0) zeros++;
        while (zeros > k) {
          if (nums[lo] === 0) zeros--;
          lo++;
        }
        best = Math.max(best, hi - lo + 1);
        console.log(hi, lo, best);
      }`,
    hints: ['When hi reaches the second 0, lo must move past the first 0.'],
    explanation: 'The window grows to `[1, 0]`. At hi = 2 there are two zeros, so lo moves to 2. The window then grows through the 1s to `[0, 1, 1]` (best 3). At hi = 5 another zero forces lo past index 2, leaving `[1, 1, 0]`, still length 3.',
  }),
  stepsEx({
    slug: 'worked-k-distinct',
    title: 'Narrating "longest substring with at most k distinct"',
    prompt: 'Problem: return the length of the longest substring of `s` containing at most `k` distinct characters.',
    steps: [
      { text: '**Clarify.** "k = 0 means the answer is 0. Empty string gives 0. Characters are case-sensitive." **Brute force:** "Check every substring and count its distinct characters: O(n²) substrings, so O(n²) or worse."',
        question: 'What makes this a sliding window problem?', options: ['Substrings are contiguous, and shrinking a valid window keeps it valid', 'The string is sorted', 'We need the k most common letters, and a sliding window can count them incrementally'], answer: 0 },
      { text: '**Optimize.** Keep a window `[lo, hi]` and a Map of character counts. Grow `hi` one character at a time.',
        question: 'When must the window shrink?', options: ['When the Map has more than k keys', 'When the window is longer than k chars', 'When a character repeats'], answer: 0 },
      { text: 'While `counts.size > k`, decrement `s[lo]` and move `lo` right. When a count reaches 0, **delete** that key, otherwise `size` never drops.',
        question: 'For `"eceba"` with k = 2, what is the answer?', options: ['3', '4', '2'], answer: 0 },
      { text: '**Test.** `"eceba"`: the window `"ece"` has 2 distinct (length 3). Adding `b` forces shrinking to `"eb"`, then `"ba"`. Answer 3. `"aa"`, k = 1 → 2.\n\n```js\nfunction longestKDistinct(s, k) {\n  const counts = new Map();\n  let lo = 0, best = 0;\n  for (let hi = 0; hi < s.length; hi++) {\n    counts.set(s[hi], (counts.get(s[hi]) ?? 0) + 1);\n    while (counts.size > k) {\n      const c = counts.get(s[lo]) - 1;\n      if (c === 0) counts.delete(s[lo]); else counts.set(s[lo], c);\n      lo++;\n    }\n    best = Math.max(best, hi - lo + 1);\n  }\n  return best;\n}\n```\n\n**Complexity:** O(n) time, O(k) space for the Map.' },
    ],
    hints: ['The Map size is the number of distinct characters in the window.'],
    explanation: 'Restating the problem as "a contiguous range with a monotonic rule" is what points to the window. The detail interviewers watch for is deleting zero counts so that `Map.size` stays an honest count of distinct characters.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'max-vowels', title: 'Most vowels in a fixed window', difficulty: 1,
    prompt: 'Export `maxVowels(s, k)`. Return the largest number of vowels (`a e i o u`, lowercase) in any substring of length exactly `k`. If `s` is shorter than `k`, count the whole string.',
    fn: 'maxVowels', params: 's, k',
    sol: code`
      export function maxVowels(s, k) {
        const isV = (c) => 'aeiou'.includes(c);
        let count = 0, best = 0;
        for (let i = 0; i < s.length; i++) {
          if (isV(s[i])) count++;
          if (i >= k && isV(s[i - k])) count--;
          best = Math.max(best, count);
        }
        return best;
      }`,
    cases: [
      [['abciiidef', 3], 3],
      [['aeiou', 2], 2],
      [['leetcode', 3], 2],
      [['rhythms', 4], 0],
      [['ab', 5], 1],
      [['', 2], 0],
    ],
    hints: ['Add the entering character, subtract the one that left (index i − k).'],
    why: 'A fixed window keeps a running count: one addition and at most one removal per step. Recounting each window from scratch would cost O(n × k).',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'longest-ones', title: 'Longest 1s with k flips',
    prompt: 'Export `longestOnes(nums, k)`. `nums` holds 0s and 1s. Return the length of the longest contiguous run of 1s you can get by flipping at most `k` zeros.',
    fn: 'longestOnes', params: 'nums, k',
    sol: code`
      export function longestOnes(nums, k) {
        let lo = 0, zeros = 0, best = 0;
        for (let hi = 0; hi < nums.length; hi++) {
          if (nums[hi] === 0) zeros++;
          while (zeros > k) {
            if (nums[lo] === 0) zeros--;
            lo++;
          }
          best = Math.max(best, hi - lo + 1);
        }
        return best;
      }`,
    cases: [
      [[[1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 0], 2], 6],
      [[[0, 0, 1, 1, 0, 0, 1, 1, 1, 0, 1, 1, 0, 0, 0, 1, 1, 1, 1], 3], 10],
      [[[0, 0, 0], 0], 0],
      [[[], 2], 0],
      [[[1, 0, 1], 5], 3],
    ],
    hints: ['Restate it: the longest window with at most k zeros.', 'Count zeros in the window; shrink while there are more than k.'],
    why: 'Rephrasing "flip k zeros" as "a window with at most k zeros" turns a search over flip choices into a single O(n) window scan.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'longest-k-distinct', title: 'At most k distinct characters',
    prompt: 'Export `longestKDistinct(s, k)`. Return the length of the longest substring with at most `k` distinct characters.',
    fn: 'longestKDistinct', params: 's, k',
    sol: code`
      export function longestKDistinct(s, k) {
        const counts = new Map();
        let lo = 0, best = 0;
        for (let hi = 0; hi < s.length; hi++) {
          counts.set(s[hi], (counts.get(s[hi]) ?? 0) + 1);
          while (counts.size > k) {
            const c = counts.get(s[lo]) - 1;
            if (c === 0) counts.delete(s[lo]);
            else counts.set(s[lo], c);
            lo++;
          }
          best = Math.max(best, hi - lo + 1);
        }
        return best;
      }`,
    cases: [
      [['eceba', 2], 3],
      [['aa', 1], 2],
      [['abc', 0], 0],
      [['', 3], 0],
      [['aabbcc', 2], 4],
      [['abaccc', 2], 4],
    ],
    hints: ['A Map of counts; its size is the number of distinct characters.', 'Delete a key when its count drops to 0.'],
    why: 'The Map tracks how many of each character the window holds. Deleting zero counts keeps `size` accurate, which is the condition the window shrinks on.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'character-replacement', title: 'Longest repeating after replacements',
    prompt: 'Export `characterReplacement(s, k)`. You may replace at most `k` characters of `s` (uppercase letters). Return the length of the longest substring that can be made of one repeated letter.',
    fn: 'characterReplacement', params: 's, k',
    sol: code`
      export function characterReplacement(s, k) {
        const counts = {};
        let lo = 0, maxCount = 0, best = 0;
        for (let hi = 0; hi < s.length; hi++) {
          counts[s[hi]] = (counts[s[hi]] ?? 0) + 1;
          maxCount = Math.max(maxCount, counts[s[hi]]);
          while (hi - lo + 1 - maxCount > k) {
            counts[s[lo]]--;
            lo++;
          }
          best = Math.max(best, hi - lo + 1);
        }
        return best;
      }`,
    cases: [
      [['ABAB', 2], 4],
      [['AABABBA', 1], 4],
      [['', 1], 0],
      [['AAAA', 0], 4],
      [['ABCDE', 1], 2],
      [['BAAAB', 2], 5],
    ],
    hints: ['A window is fixable if (window length − count of its most common letter) ≤ k.', 'Track the highest count seen; shrink while the window needs more than k replacements.'],
    why: 'The letters you would replace are everything except the most common one, so the rule is `length - maxCount <= k`. Keeping `maxCount` as a running maximum (never decreasing it) is safe because the answer only grows when a larger `maxCount` appears.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'product-less-than-k', title: 'Subarrays with product below k',
    prompt: 'Export `numSubarrayProductLessThanK(nums, k)`. `nums` holds positive integers. Return how many contiguous subarrays have a product strictly less than `k`.',
    fn: 'numSubarrayProductLessThanK', params: 'nums, k',
    sol: code`
      export function numSubarrayProductLessThanK(nums, k) {
        if (k <= 1) return 0;
        let lo = 0, product = 1, count = 0;
        for (let hi = 0; hi < nums.length; hi++) {
          product *= nums[hi];
          while (product >= k) product /= nums[lo++];
          count += hi - lo + 1;
        }
        return count;
      }`,
    cases: [
      [[[10, 5, 2, 6], 100], 8],
      [[[1, 2, 3], 0], 0],
      [[[1, 1, 1], 2], 6],
      [[[], 10], 0],
      [[[5, 5], 5], 0],
      [[[2, 3, 4], 13], 5],
    ],
    hints: ['Positive numbers make the product grow as the window grows, so a window works.', 'Every valid window ending at hi contributes hi − lo + 1 subarrays (one per start).'],
    why: 'With positive numbers, shrinking always lowers the product, so the rule is monotonic. For each right end, every start from `lo` to `hi` gives a valid subarray, so you add `hi - lo + 1` instead of enumerating them. The `k <= 1` guard avoids shrinking past the right end.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'find-anagrams', title: 'All anagram positions',
    prompt: 'Export `findAnagrams(s, p)`. Return the starting indices (ascending) of every substring of `s` that is an anagram of `p`. Lowercase letters only.',
    fn: 'findAnagrams', params: 's, p',
    sol: code`
      export function findAnagrams(s, p) {
        const out = [];
        if (p.length > s.length) return out;
        const need = new Map();
        for (const c of p) need.set(c, (need.get(c) ?? 0) + 1);
        let missing = p.length;
        for (let hi = 0; hi < s.length; hi++) {
          const c = s[hi];
          if ((need.get(c) ?? 0) > 0) missing--;
          need.set(c, (need.get(c) ?? 0) - 1);
          const lo = hi - p.length;
          if (lo >= 0) {
            const old = s[lo];
            need.set(old, need.get(old) + 1);
            if (need.get(old) > 0) missing++;
          }
          if (missing === 0) out.push(hi - p.length + 1);
        }
        return out;
      }`,
    cases: [
      [['cbaebabacd', 'abc'], [0, 6]],
      [['abab', 'ab'], [0, 1, 2]],
      [['a', 'ab'], []],
      [['aaaa', 'aa'], [0, 1, 2]],
      [['xyz', 'q'], []],
    ],
    hints: ['A fixed window of length `p.length`.', 'Track how many characters are still "missing" from the window instead of comparing two count tables each step.'],
    why: 'Each step adds one character and removes one, updating a single `missing` counter, so the scan is O(n) instead of comparing 26-letter tables at every position. It is the fixed-size cousin of the minimum window problem.',
    skills: ['problem-solving'],
    reviewOf: `${C}/window-patterns/min-window`,
  }),
  parsonsEx({
    slug: 'parsons-longest-ones', title: 'Grow, shrink, record',
    prompt: 'Arrange the lines into the loop of `longestOnes(nums, k)`.',
    lines: [
      'for (let hi = 0; hi < nums.length; hi++) {',
      '  if (nums[hi] === 0) zeros++;',
      '  while (zeros > k) {',
      '    if (nums[lo] === 0) zeros--;',
      '    lo++;',
      '  }',
      '  best = Math.max(best, hi - lo + 1);',
      '}',
    ],
    distractors: ['  if (zeros > k) lo = hi;'],
    hints: ['Record the answer only after the window is valid again.'],
    explanation: 'Each iteration grows the window, shrinks it until it has at most k zeros, then records its length. The distractor jumps `lo` all the way to `hi`, throwing away a valid window that only needed to lose one zero.',
  }),
  spotEx({
    slug: 'spot-record-early', title: 'A window that is too long',
    prompt: '`longestKDistinct("eceba", 2)` should return 3, but it returns 4. Click the line that causes it.',
    code: code`
      function longestKDistinct(s, k) {
        const counts = new Map();
        let lo = 0, best = 0;
        for (let hi = 0; hi < s.length; hi++) {
          counts.set(s[hi], (counts.get(s[hi]) ?? 0) + 1);
          best = Math.max(best, hi - lo + 1);
          while (counts.size > k) {
            const c = counts.get(s[lo]) - 1;
            if (c === 0) counts.delete(s[lo]);
            else counts.set(s[lo], c);
            lo++;
          }
        }
        return best;
      }`,
    bugLines: [6],
    hints: ['Is the window always valid at the moment its length is recorded?'],
    explanation: 'Line 6 records the length right after growing, before the `while` loop fixes the window. For `"eceb"` that records 4 even though the window has three distinct letters. Record after shrinking, as the last statement in the `for` body.',
    skills: ['debugging', 'problem-solving'],
  }),
  fillEx({
    slug: 'fill-fixed-window', title: 'A fixed-size window sum',
    prompt: 'Complete `maxWindowAverage`, which returns the largest average of any `k` consecutive numbers (`nums.length >= k`).',
    template: 'let sum = 0;\nfor (let i = 0; i < k; i++) sum += nums[i];\nlet best = sum;\nfor (let i = k; i < nums.length; i++) {\n  sum += nums[i] - nums[i - ___];\n  best = Math.___(best, sum);\n}\nreturn best / ___;',
    blanks: [['k'], ['max'], ['k']],
    hints: ['Which index just left the window when index i entered?'],
    explanation: 'When index i enters, index i − k leaves, so the sum updates in O(1). The largest sum gives the largest average, and dividing once at the end avoids repeated floating-point work.',
  }),
  ...windowExtras,
  drill({
    slug: 'min-window', title: 'Challenge: minimum window substring', difficulty: 3,
    prompt: 'Export `minWindow(s, t)`. Return the shortest substring of `s` that contains every character of `t` (including repeats). If there are several of the same length, return the leftmost. Return `""` if there is none.',
    fn: 'minWindow', params: 's, t',
    sol: code`
      export function minWindow(s, t) {
        if (!t) return '';
        const need = new Map();
        for (const c of t) need.set(c, (need.get(c) ?? 0) + 1);
        let missing = t.length, lo = 0, bestLo = 0, bestLen = Infinity;
        for (let hi = 0; hi < s.length; hi++) {
          const c = s[hi];
          if ((need.get(c) ?? 0) > 0) missing--;
          need.set(c, (need.get(c) ?? 0) - 1);
          while (missing === 0) {
            if (hi - lo + 1 < bestLen) { bestLen = hi - lo + 1; bestLo = lo; }
            const old = s[lo];
            need.set(old, need.get(old) + 1);
            if (need.get(old) > 0) missing++;
            lo++;
          }
        }
        return bestLen === Infinity ? '' : s.slice(bestLo, bestLo + bestLen);
      }`,
    cases: [
      [['ADOBECODEBANC', 'ABC'], 'BANC'],
      [['a', 'a'], 'a'],
      [['a', 'aa'], ''],
      [['aa', 'aa'], 'aa'],
      [['abcabc', 'cb'], 'bc'],
      [['xyz', ''], ''],
      [['bbaac', 'aba'], 'baa'],
    ],
    hints: ['Grow until the window contains everything in `t`, then shrink from the left while it still does.', 'Keep a `need` count per character and a single `missing` total so the "contains everything" check is O(1).', 'Record the best window inside the shrinking loop, while it is still valid.'],
    why: 'This is the "at least" form of the window: grow until valid, then shrink while valid, recording each valid window. The `missing` counter avoids comparing whole count tables, so each character enters and leaves once and the total is O(|s| + |t|).',
    skills: ['problem-solving'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const stacks = lesson('monotonic-stack', 'Monotonic Stacks & Deques', `
## Waiting for an answer

A **monotonic stack** keeps elements in increasing or decreasing order. It solves "for each element, find the next (or previous) element that is greater or smaller". Elements wait on the stack until the element that answers their question arrives. Then they are popped and resolved.

Signals: "next greater", "next warmer day", "how far until", "span", "largest rectangle", "visible to the right". A deque (double-ended queue) extends the same idea to the **maximum of a sliding window**.

### Worked example: next greater element

*For each number, return the next number to its right that is larger, or -1.*

**Brute force:** for each index, scan right. O(n²) on a falling array. **Optimize:** scan once, keeping a stack of indices still waiting for a larger value.

\`\`\`js
function nextGreater(nums) {
  const out = new Array(nums.length).fill(-1);
  const stack = []; // indices whose answer is unknown, values decreasing
  for (let i = 0; i < nums.length; i++) {
    while (stack.length && nums[stack.at(-1)] < nums[i]) {
      out[stack.pop()] = nums[i];
    }
    stack.push(i);
  }
  return out;
}
\`\`\`

Trace \`[2, 1, 3]\`: push 0 (value 2), push 1 (value 1, smaller, waits). At 3, pop index 1 (answer 3) and index 0 (answer 3). Push 2. Anything left on the stack has no greater element, so it keeps -1.

**Why is it O(n)?** The \`while\` looks nested, but each index is pushed once and popped at most once. Total work is at most 2n operations. Say this out loud: it is the question interviewers always ask about this pattern.

### Common mistakes

- Storing values instead of **indices** when the answer needs a distance or position.
- Getting the comparison direction backward (popping smaller values gives "next greater"; popping larger gives "next smaller").
- Using \`<=\` versus \`<\` carelessly: it decides how equal values are treated.
- Forgetting the leftovers: elements still on the stack at the end have no answer.
`, [
  quiz({
    slug: 'quiz-stack-signal',
    prompt: 'Which question is a monotonic stack built for?',
    options: ['For each bar, the index of the next shorter bar to its right', 'The k most frequent words', 'Whether a graph has a cycle', 'The median of a stream of numbers, updated after each new value'],
    answer: 0,
    hints: ['"Next" plus "shorter/greater" is the signal.'],
    explanation: 'A "next smaller to the right" question is answered by keeping unresolved bars on a stack until a shorter bar pops them. Frequencies use a map and heap, cycles use DFS or topological order, and a running median uses two heaps.',
  }),
  flashcard({
    slug: 'card-amortized',
    front: 'A monotonic stack loop has a `while` inside a `for`. Why is it still O(n)?',
    back: 'Each index is pushed exactly once and popped at most once, so the `while` runs at most n times **in total** across the whole scan, not n times per element.',
    explanation: 'This is amortized analysis: count total operations over the whole run instead of multiplying worst cases per iteration.',
  }),
  outputEx({
    slug: 'output-stack-trace',
    prompt: 'This prints the waiting stack (as values) after each step of a next-greater scan. Predict the output.',
    code: code`
      const nums = [4, 2, 1, 3, 5];
      const out = new Array(nums.length).fill(-1);
      const stack = [];
      for (let i = 0; i < nums.length; i++) {
        while (stack.length && nums[stack.at(-1)] < nums[i]) out[stack.pop()] = nums[i];
        stack.push(i);
        console.log(stack.map((j) => nums[j]).join(','));
      }
      console.log(out.join(' '));`,
    hints: ['The stack stays decreasing from bottom to top.'],
    explanation: 'The stack grows to 4,2,1 while values fall. The 3 pops 1 and 2 (both answered by 3), leaving 4,3. The 5 pops everything. Every element except the last gets an answer: 2 and 1 get 3, while 4 and 3 get 5.',
  }),
  stepsEx({
    slug: 'worked-daily-temperatures',
    title: 'Narrating "daily temperatures"',
    prompt: 'Problem: for each day, return how many days you must wait for a warmer temperature, or 0 if none comes.',
    steps: [
      { text: '**Clarify.** "Strictly warmer, so an equal temperature does not count. Empty input returns an empty array." **Brute force:** "For each day, scan forward. O(n²) when temperatures keep falling."',
        question: 'What is the repeated work in the brute force?', options: ['Rescanning the same later days for many earlier days', 'Sorting the temperatures again before every comparison', 'Computing averages'], answer: 0 },
      { text: '**Optimize.** "Days that are still waiting for a warmer day can wait together on a stack. When a warm day arrives, it answers every cooler day on top of the stack."',
        question: 'What should the stack hold so you can compute the wait?', options: ['Indices of the days', 'Temperatures only', 'The answers computed so far'], answer: 0 },
      { text: 'Store **indices**. When day `i` pops day `j`, the answer for `j` is `i - j`. The stack stays in decreasing temperature order.',
        question: 'For `[73, 74, 75, 71, 69, 72, 76, 73]`, what is the answer for day 2 (75)?', options: ['4', '1', '0'], answer: 0 },
      { text: '**Test.** Day 2 (75) waits until day 6 (76): 6 − 2 = 4. The full answer is `[1, 1, 4, 2, 1, 1, 0, 0]`.\n\n```js\nfunction dailyTemperatures(temps) {\n  const out = new Array(temps.length).fill(0);\n  const stack = [];\n  for (let i = 0; i < temps.length; i++) {\n    while (stack.length && temps[stack.at(-1)] < temps[i]) {\n      const j = stack.pop();\n      out[j] = i - j;\n    }\n    stack.push(i);\n  }\n  return out;\n}\n```\n\n**Complexity:** O(n) time (each index pushed and popped once), O(n) space.' },
    ],
    hints: ['A distance needs positions, not values.'],
    explanation: 'The narration finds the repeated scanning, replaces it with a stack of unresolved days, and justifies storing indices because the answer is a distance. Stating the amortized O(n) argument closes the answer.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'next-greater', title: 'Next greater element',
    prompt: 'Export `nextGreater(nums)`. Return an array where index `i` holds the first value to the right of `nums[i]` that is strictly greater, or -1 if none exists.',
    fn: 'nextGreater', params: 'nums',
    sol: code`
      export function nextGreater(nums) {
        const out = new Array(nums.length).fill(-1);
        const stack = [];
        for (let i = 0; i < nums.length; i++) {
          while (stack.length && nums[stack.at(-1)] < nums[i]) out[stack.pop()] = nums[i];
          stack.push(i);
        }
        return out;
      }`,
    cases: [
      [[[2, 1, 3]], [3, 3, -1]],
      [[[4, 5, 2, 25]], [5, 25, 25, -1]],
      [[[13, 7, 6, 12]], [-1, 12, 12, -1]],
      [[[]], []],
      [[[3, 3, 4]], [4, 4, -1]],
    ],
    hints: ['Keep a stack of indices whose answer is not known yet.', 'When a bigger value arrives, pop and answer everything smaller on top.'],
    why: 'Each element waits on the stack until the first larger value to its right pops it. Equal values do not pop each other (`<`, not `<=`), so `[3, 3, 4]` gives both 3s the answer 4.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'daily-temperatures', title: 'Days until warmer',
    prompt: 'Export `dailyTemperatures(temps)`. Return an array where index `i` is the number of days after day `i` until a strictly warmer temperature, or 0 if there is none.',
    fn: 'dailyTemperatures', params: 'temps',
    sol: code`
      export function dailyTemperatures(temps) {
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
    cases: [
      [[[73, 74, 75, 71, 69, 72, 76, 73]], [1, 1, 4, 2, 1, 1, 0, 0]],
      [[[30, 40, 50, 60]], [1, 1, 1, 0]],
      [[[30, 60, 90]], [1, 1, 0]],
      [[[50, 50, 50]], [0, 0, 0]],
      [[[]], []],
    ],
    hints: ['Same scan as next greater, but store indices and record a distance.', "Keep a stack of indices whose answer is still unknown. While `temps[i]` is warmer than the day on top, pop it and set `out[top] = i - top`. Days left on the stack keep 0."],
    why: 'Recognizing this as "next greater, reported as a distance" is the pattern match. Indices on the stack give both the temperature (by lookup) and the distance (by subtraction).',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'decode-string', title: 'Decode a nested string',
    prompt: 'Export `decodeString(s)`. The encoding `k[text]` means `text` repeated `k` times, and brackets may nest: `"3[a2[c]]"` → `"accaccacc"`. `k` can have several digits. Input is always valid.',
    fn: 'decodeString', params: 's',
    sol: code`
      export function decodeString(s) {
        const stack = [];
        let current = '';
        let num = 0;
        for (const ch of s) {
          if (ch >= '0' && ch <= '9') num = num * 10 + Number(ch);
          else if (ch === '[') {
            stack.push([current, num]);
            current = '';
            num = 0;
          } else if (ch === ']') {
            const [prev, k] = stack.pop();
            current = prev + current.repeat(k);
          } else current += ch;
        }
        return current;
      }`,
    cases: [
      [['3[a]2[bc]'], 'aaabcbc'],
      [['3[a2[c]]'], 'accaccacc'],
      [['2[abc]3[cd]ef'], 'abcabccdcdcdef'],
      [['abc'], 'abc'],
      [['10[x]'], 'xxxxxxxxxx'],
      [[''], ''],
    ],
    hints: ['On `[`, save what you have built so far and the repeat count, then start fresh.', 'On `]`, pop the saved pair and attach the repeated inner text to it.'],
    why: 'Nesting means the innermost bracket finishes first, which is exactly last-in, first-out. Each `[` pushes the outer context; each `]` pops it and folds the finished inner string back in. Building `num` digit by digit handles counts like 10.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'asteroid-collision', title: 'Asteroid collisions',
    prompt: 'Export `asteroidCollision(asteroids)`. Each value is an asteroid: its absolute value is its size, its sign is its direction (positive = right, negative = left). When a right-mover meets a left-mover, the smaller explodes; equal sizes both explode. Return the asteroids left after all collisions, in order.',
    fn: 'asteroidCollision', params: 'asteroids',
    sol: code`
      export function asteroidCollision(asteroids) {
        const stack = [];
        for (const a of asteroids) {
          let alive = true;
          while (alive && a < 0 && stack.length && stack.at(-1) > 0) {
            const top = stack.at(-1);
            if (top < -a) stack.pop();
            else if (top === -a) { stack.pop(); alive = false; }
            else alive = false;
          }
          if (alive) stack.push(a);
        }
        return stack;
      }`,
    cases: [
      [[[5, 10, -5]], [5, 10]],
      [[[8, -8]], []],
      [[[10, 2, -5]], [10]],
      [[[-2, -1, 1, 2]], [-2, -1, 1, 2]],
      [[[1, -2, -2, -2]], [-2, -2, -2]],
      [[[]], []],
    ],
    hints: ['Only a left-mover arriving after a right-mover collides.', 'Keep popping smaller right-movers until the new asteroid dies or nothing is left to hit.'],
    why: 'The stack holds survivors so far. A new left-mover only fights right-movers on top of the stack, and it may destroy several in a row, so the inner loop continues until it is destroyed or the top is no longer a right-mover. Left-movers first and right-movers after never meet.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'sliding-window-max', title: 'Maximum of every window',
    prompt: 'Export `maxSlidingWindow(nums, k)`. Return the maximum of each contiguous window of size `k`, from left to right. Aim for O(n) with a deque of indices. If `nums` is shorter than `k`, return `[]`.',
    fn: 'maxSlidingWindow', params: 'nums, k',
    sol: code`
      export function maxSlidingWindow(nums, k) {
        const out = [];
        const dq = [];
        let head = 0;
        for (let i = 0; i < nums.length; i++) {
          if (head < dq.length && dq[head] <= i - k) head++;
          while (dq.length > head && nums[dq.at(-1)] <= nums[i]) dq.pop();
          dq.push(i);
          if (i >= k - 1) out.push(nums[dq[head]]);
        }
        return out;
      }`,
    cases: [
      [[[1, 3, -1, -3, 5, 3, 6, 7], 3], [3, 3, 5, 5, 6, 7]],
      [[[1], 1], [1]],
      [[[9, 8, 7, 6], 2], [9, 8, 7]],
      [[[1, 2], 3], []],
      [[[4, 4, 4], 2], [4, 4]],
    ],
    hints: ['Keep indices in the deque with values decreasing from front to back.', 'Drop the front when it leaves the window; drop smaller values from the back before pushing.'],
    why: 'A value smaller than a newer value can never be a window maximum again, so it is dropped from the back. The front is always the current maximum, and is dropped once it slides out. Each index enters and leaves once, so the scan is O(n) instead of O(n × k).',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'nearest-smaller', title: 'Nearest smaller on both sides',
    prompt: 'Export `nearestSmaller(heights)`. Return `{ left, right }`: `left[i]` is the index of the nearest bar to the left that is strictly shorter than `heights[i]` (or -1), and `right[i]` is the index of the nearest bar to the right that is strictly shorter (or `heights.length`).',
    fn: 'nearestSmaller', params: 'heights',
    sol: code`
      export function nearestSmaller(heights) {
        const n = heights.length;
        const left = new Array(n).fill(-1);
        const right = new Array(n).fill(n);
        const stack = [];
        for (let i = 0; i < n; i++) {
          while (stack.length && heights[stack.at(-1)] > heights[i]) right[stack.pop()] = i;
          left[i] = stack.length ? stack.at(-1) : -1;
          if (stack.length && heights[stack.at(-1)] === heights[i]) left[i] = left[stack.at(-1)];
          stack.push(i);
        }
        return { left, right };
      }`,
    cases: [
      [[[2, 1, 5, 6, 2, 3]], { left: [-1, -1, 1, 2, 1, 4], right: [1, 6, 4, 4, 6, 6] }],
      [[[]], { left: [], right: [] }],
      [[[3]], { left: [-1], right: [1] }],
      [[[1, 2, 3]], { left: [-1, 0, 1], right: [3, 3, 3] }],
      [[[2, 2, 1]], { left: [-1, -1, -1], right: [2, 2, 3] }],
    ],
    hints: ['One increasing stack can answer both questions in a single pass.', 'When a shorter bar pops an index, that bar is the popped index\'s nearest smaller on the right. After popping, the new top is the current bar\'s nearest smaller on the left (watch out for equal heights).'],
    why: 'An increasing stack holds bars still waiting for a shorter bar on their right. Popping resolves `right`, and what remains below gives `left`. These two arrays are exactly the boundaries each bar can stretch to, which is the core of the largest rectangle problem.',
    skills: ['problem-solving'],
    reviewOf: `${C}/monotonic-stack/largest-rectangle`,
  }),
  parsonsEx({
    slug: 'parsons-next-greater', title: 'Resolve the waiting stack',
    prompt: 'Arrange the lines into `nextGreater(nums)`.',
    lines: [
      'function nextGreater(nums) {',
      '  const out = new Array(nums.length).fill(-1), stack = [];',
      '  for (let i = 0; i < nums.length; i++) {',
      '    while (stack.length && nums[stack.at(-1)] < nums[i]) {',
      '      out[stack.pop()] = nums[i];',
      '    }',
      '    stack.push(i);',
      '  }',
      '  return out;',
      '}',
    ],
    distractors: ['    stack.push(nums[i]);'],
    hints: ['The pop writes into `out` by position.'],
    explanation: 'The stack holds indices, so the pop can write the answer into the right slot of `out`. Pushing the value instead (the distractor) would make `out[stack.pop()]` write to an index equal to some value, which is meaningless.',
  }),
  spotEx({
    slug: 'spot-values-not-indices', title: 'Wrong waiting times',
    prompt: '`dailyTemperatures([73, 74, 75])` should return `[1, 1, 0]`, but it returns an array of length 75 that starts `[0, 0, 0, ...]` and ends with `-72, -72`. Click the line that causes it.',
    code: code`
      function dailyTemperatures(temps) {
        const out = new Array(temps.length).fill(0);
        const stack = [];
        for (let i = 0; i < temps.length; i++) {
          while (stack.length && stack.at(-1) < temps[i]) {
            const j = stack.pop();
            out[j] = i - j;
          }
          stack.push(temps[i]);
        }
        return out;
      }`,
    bugLines: [9],
    hints: ['What does `j` hold after the pop?'],
    explanation: 'Line 9 pushes temperatures, so `j` is a temperature like 73, and `out[73] = i - 73` writes far outside the array. The stack must hold indices: `stack.push(i)`, with the comparison reading `temps[stack.at(-1)]`. The symptom appears on line 7, but the cause is what was pushed.',
    skills: ['debugging', 'problem-solving'],
  }),
  ...stackExtras,
  drill({
    slug: 'largest-rectangle', title: 'Challenge: largest rectangle in a histogram', difficulty: 3,
    prompt: 'Export `largestRectangleArea(heights)`. Bars have width 1. Return the area of the largest rectangle that fits entirely under the histogram. Aim for O(n).',
    fn: 'largestRectangleArea', params: 'heights',
    sol: code`
      export function largestRectangleArea(heights) {
        const stack = [];
        let best = 0;
        for (let i = 0; i <= heights.length; i++) {
          const h = i === heights.length ? 0 : heights[i];
          while (stack.length && heights[stack.at(-1)] > h) {
            const height = heights[stack.pop()];
            const left = stack.length ? stack.at(-1) : -1;
            best = Math.max(best, height * (i - left - 1));
          }
          stack.push(i);
        }
        return best;
      }`,
    cases: [
      [[[2, 1, 5, 6, 2, 3]], 10],
      [[[2, 4]], 4],
      [[[]], 0],
      [[[6, 2, 5, 4, 5, 1, 6]], 12],
      [[[3, 3, 3]], 9],
      [[[1, 2, 3, 4, 5]], 9],
    ],
    hints: ['For each bar, the widest rectangle using its full height stretches until a shorter bar on each side.', 'Keep an increasing stack. When a shorter bar arrives, pop: the popped bar\'s right limit is the current index, its left limit is the new top.', 'Append a virtual bar of height 0 at the end to flush the stack.'],
    why: 'Every candidate rectangle is "some bar\'s height, as wide as it can stretch". The increasing stack finds both stretch limits at the moment a bar is popped, so each bar is processed once. The brute force tries every pair of edges, O(n²).',
    skills: ['problem-solving'],
  }),
]);

export default module_('windows-stacks', 'Sliding Windows & Stacks', [windows, stacks]);
