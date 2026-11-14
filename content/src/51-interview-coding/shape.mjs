import { quiz, writtenEx, traceStateEx, retrieve, code } from '../_lib.mjs';
import { drill, tested, casesFrom } from './_kit.mjs';

// Wave 15 core shape for Coding Interview Patterns (c18):
// - the Algorithms (course 18, archived) patterns this course lacked, absorbed into the matching lessons (grouping by
//   a canonical key, three-sum, stacks for nesting and a min stack, first/last position, top-k by frequency; trees are
//   a new lesson in trees.mjs);
// - one "say the plan" explain-back per teaching lesson, placed right before the lesson's first core code item, so
//   the learner narrates the approach before coding (the timed, narrated framing);
// - one core `trace` per pattern module; the timed mixed set (mixed-set.mjs) carries an `estimate`;
// - explicit core code picks (unchanged from the derived ones) so the added items do not shift the core;
// - the performance-caching retrieval (big-O of an includes() inside a loop) at the top of hash-maps;
// - stronger tests for the mutation survivors (opus55review/impl/mutants/interview-coding.json) and frozen inputs
//   where a prompt promises the input stays unchanged;
// - text-mode vocabulary fills deleted.

const explain = ({ slug, title, prompt, solution, rubric, hints, explanation }) =>
  writtenEx({ slug, title, prompt, solution, rubric, hints, explanation, starter: '', difficulty: 2, tier: 'core', skills: ['problem-solving'] });

// ---------------------------------------------------------------- explain-backs ("say the plan")

export const EXPLAIN_BACKS = {
  'hashing-pointers/interview-method': explain({
    slug: 'plan-max-profit',
    title: 'Say the plan: best time to buy and sell',
    prompt: 'Before coding `maxProfit`, write in 3–4 sentences what you would say aloud: a clarifying question, the brute force and its cost, the faster idea, and why narrating matters.',
    solution: 'I would ask whether selling on the buy day is allowed and what an empty list returns (0). The brute force tries every buy and later sell day, O(n²). The repeated work is finding the cheapest earlier price, so I carry the minimum: one pass, O(n) time, O(1) space. Saying each step shows my reasoning even before the code works.',
    rubric: [
      { id: 'clarify-brute', label: 'Asks a clarifying question and states the brute force with its O(n²) cost.' },
      { id: 'optimize', label: 'Names the repeated work (the cheapest earlier price) and the O(n) one-pass fix.' },
      { id: 'why-narrate', label: 'Says why to narrate: the interviewer scores the reasoning, not only the final code.' },
    ],
    hints: ['Which value do you recompute for every sell day in the brute force?'],
    explanation: 'The five steps give you something useful to say at every moment, and the "repeated work" question is what moves you from the brute force to the pattern.',
  }),
  'hashing-pointers/hash-maps': explain({
    slug: 'plan-subarray-sum',
    title: 'Say the plan: subarrays that sum to k',
    prompt: 'Before coding `subarraySum`, write in 3–4 sentences what the map stores, why it makes the solution O(n), and the edge case the map must be seeded for.',
    solution: 'A subarray ending at i sums to k when an earlier prefix equals prefix − k. The map counts how many times each prefix sum has appeared, so each step is one O(1) lookup instead of rescanning earlier starts: O(n) time, O(n) space. It starts with {0: 1}, so a subarray that begins at index 0 is counted.',
    rubric: [
      { id: 'stores', label: 'Says the map counts earlier prefix sums and looks up prefix − k.' },
      { id: 'why-linear', label: 'Says why it is O(n): one lookup replaces a scan of every earlier start (the memory cost is O(n)).' },
      { id: 'seed', label: 'Names the {0: 1} seed for subarrays that start at index 0.' },
    ],
    hints: ['What does "sum of nums[j..i] = k" say about two prefix sums?'],
    explanation: 'Every hash-map answer is the same trade: remember what you have seen so a later question costs O(1). Saying what the key and the value mean is most of the explanation.',
  }),
  'hashing-pointers/two-pointers': explain({
    slug: 'plan-max-area',
    title: 'Say the plan: container with most water',
    prompt: 'Before coding `maxArea`, write in 3–4 sentences where the two pointers start, which one moves and why that move cannot skip the best answer, and the cost.',
    solution: 'Start at both ends, the widest pair. The water is limited by the shorter line, and moving the taller one inward can only shrink the width without raising that limit, so I move the shorter one. Each step discards a line that cannot be in a better pair, so one pass is enough: O(n) time, O(1) space.',
    rubric: [
      { id: 'start', label: 'Starts the pointers at both ends (the widest container).' },
      { id: 'why-move', label: 'Explains why the shorter line moves: moving the taller one can never give more water.' },
      { id: 'cost', label: 'States O(n) time and O(1) space.' },
    ],
    hints: ['What limits the water between two lines?'],
    explanation: 'A two-pointer solution is only correct with an argument for the move rule. Interviewers ask for that argument more than for the code.',
  }),
  'windows-stacks/window-patterns': explain({
    slug: 'plan-find-anagrams',
    title: 'Say the plan: anagram positions',
    prompt: 'Before coding `findAnagrams`, write in 3–4 sentences why this is a fixed-size window, what the window keeps up to date as it slides, and the cost.',
    solution: 'An anagram of p is a contiguous run of exactly p.length letters, so the window size is fixed. As it slides, I add the letter entering on the right and remove the one leaving on the left from a count of 26 letters, then compare with p\'s counts. Each step is O(1) work instead of re-counting the window: O(n) total.',
    rubric: [
      { id: 'fixed', label: 'Says the window has fixed size p.length because an anagram is a contiguous run of that length.' },
      { id: 'update', label: 'Updates the counts with only the entering and leaving letter.' },
      { id: 'why-linear', label: 'Says why it is O(n): each slide costs O(1) instead of re-counting the window.' },
    ],
    hints: ['What changes between two neighbouring windows?'],
    explanation: 'The window invariant is the point: keep exactly the information the question needs and update it in O(1) as the range moves.',
  }),
  'windows-stacks/monotonic-stack': explain({
    slug: 'plan-next-greater',
    title: 'Say the plan: next greater element',
    prompt: 'Before coding `nextGreater`, write in 3–4 sentences what the stack holds, when an element leaves it, and why the nested loop is still O(n).',
    solution: 'The stack holds indices still waiting for a greater value, so their values decrease from bottom to top. When a larger value arrives, I pop every smaller one and record it as their answer. Each index is pushed once and popped at most once, so the inner loop does at most n pops in total: O(n), not O(n²).',
    rubric: [
      { id: 'holds', label: 'Says the stack holds indices still waiting for an answer, in decreasing value order.' },
      { id: 'pop', label: 'Pops (and answers) every waiting element smaller than the new value.' },
      { id: 'why-linear', label: 'Explains O(n) by counting pushes and pops: each index is pushed and popped at most once.' },
    ],
    hints: ['How many times can one index be popped?'],
    explanation: 'The amortized argument is the question interviewers always ask about this pattern, because the nested `while` looks quadratic.',
  }),
  'search-intervals/binary-search-patterns': explain({
    slug: 'plan-bouquets',
    title: 'Say the plan: earliest day for the bouquets',
    prompt: 'Before coding `minDays`, write in 3–4 sentences what you binary search over, the check you run for each candidate, and why the search is valid.',
    solution: 'I search over the answer, a day d between the earliest and latest bloom. For each d, one pass counts runs of k adjacent bloomed flowers to see if m bouquets fit. If day d works, every later day works too, so the yes/no answer flips once and I can halve the range: O(n log(max day)). Impossible cases (m · k > n) return -1 first.',
    rubric: [
      { id: 'space', label: 'Searches over the day (the answer), with sensible bounds.' },
      { id: 'check', label: 'Describes the O(n) feasibility check (count k-runs of bloomed flowers).' },
      { id: 'why-monotone', label: 'Says why it is valid: once a day works, every later day works.' },
    ],
    hints: ['If you can make the bouquets on day 7, can you on day 8?'],
    explanation: 'Binary search on the answer needs a monotone yes/no question. Stating it is the proof; the code is just the halving loop around it.',
  }),
  'search-intervals/intervals': explain({
    slug: 'plan-merge-intervals',
    title: 'Say the plan: merge intervals',
    prompt: 'Before coding `merge`, write in 3–4 sentences why you sort first and by what, how each interval is handled after that, and the cost.',
    solution: 'I sort a copy by start, so any interval that overlaps the current merged one comes right after it. Then I walk once: if the next start is at most the current end, I extend the end to the larger of the two; otherwise I close the current interval and start a new one. Sorting dominates: O(n log n).',
    rubric: [
      { id: 'sort', label: 'Sorts (a copy) by start time.' },
      { id: 'why-sort', label: 'Says why: after sorting, overlapping intervals are adjacent, so one pass merges them.' },
      { id: 'sweep-cost', label: 'Extends with the larger end (or starts a new interval) and states O(n log n).' },
    ],
    hints: ['After sorting by start, where can an overlapping interval be?'],
    explanation: 'Sorting turns an all-pairs comparison into a single sweep. The `max` on the end is the detail that catches nested intervals like `[1, 10]` and `[2, 3]`.',
  }),
  'graphs-grids/grid-search': explain({
    slug: 'plan-shortest-grid-path',
    title: 'Say the plan: shortest path in a grid',
    prompt: 'Before coding `shortestPath`, write in 3–4 sentences which traversal you use and why it finds the shortest path, when a cell is marked visited, and the cost.',
    solution: 'Every move costs 1, so BFS explores cells in order of distance and the first time it reaches the target is the shortest path. I mark a cell visited when it is enqueued, not when it is dequeued, so no cell enters the queue twice. Each cell is processed once: O(rows × cols) time and space.',
    rubric: [
      { id: 'bfs', label: 'Chooses BFS for an unweighted grid.' },
      { id: 'why-bfs', label: 'Says why: BFS reaches cells in order of distance, so the first arrival is shortest.' },
      { id: 'mark', label: 'Marks cells when they are enqueued and states O(rows × cols).' },
    ],
    hints: ['What happens if two neighbours both enqueue the same cell?'],
    explanation: 'BFS is the default for "fewest moves" whenever every move costs the same; marking on enqueue is the detail that keeps it linear.',
  }),
  'graphs-grids/graph-search': explain({
    slug: 'plan-course-order',
    title: 'Say the plan: course order',
    prompt: 'Before coding `findOrder`, write in 3–4 sentences how Kahn\'s algorithm builds the order, how it detects a cycle, and why this matters beyond interviews.',
    solution: 'I count each course\'s prerequisites (its in-degree) and start with every course at 0. Taking a course lowers the count of the courses that depend on it, and any that reach 0 become available. If fewer than n courses come out, the rest wait on each other: a cycle. Build steps, migrations and job pipelines are ordered the same way.',
    rubric: [
      { id: 'indegree', label: 'Uses in-degree counts and starts from the courses with none.' },
      { id: 'cycle', label: 'Detects a cycle when fewer than n courses are output.' },
      { id: 'why-real', label: 'Says why it matters: dependency ordering (builds, migrations, pipelines) is the same problem.' },
    ],
    hints: ['When does a course become available?'],
    explanation: 'Topological order is the one graph algorithm CRUD developers meet at work: migration runners, CI pipelines and task schedulers all do it.',
  }),
  'graphs-grids/trees': explain({
    slug: 'plan-valid-bst',
    title: 'Say the plan: validate a search tree',
    prompt: 'Before coding `isValidBST`, write in 3–4 sentences the base case, what each recursive call receives, and why checking only children is not enough.',
    solution: 'An empty subtree is valid. Each call receives the range its values must stay inside: the left child gets (lo, node.value) and the right child (node.value, hi). Checking only a node\'s children misses a deeper node that breaks an ancestor\'s rule, such as 4 in the right subtree of 5. Each node is visited once: O(n).',
    rubric: [
      { id: 'base', label: 'States the base case (null is valid).' },
      { id: 'range', label: 'Passes the allowed (lo, hi) range down to each child.' },
      { id: 'why-range', label: 'Explains why: a deeper node can break an ancestor\'s range while parent and child look fine.' },
    ],
    hints: ['Which values may appear anywhere in the right subtree of 5?'],
    explanation: 'Every tree answer is base case, recursive call, combine. Saying what the recursive call receives (here, the range) is what makes the recursion trustworthy.',
  }),
  'heaps-dp/heaps': explain({
    slug: 'plan-kth-largest',
    title: 'Say the plan: k-th largest in a stream',
    prompt: 'Before coding `createKthLargest`, write in 3–4 sentences which heap you keep, what its top means, and why it beats sorting.',
    solution: 'I keep a min-heap of the k largest values seen so far, so its top is the k-th largest. Each new value is pushed, and if the heap grows past k I pop the smallest. That is O(log k) per add and O(k) memory, instead of re-sorting everything (O(n log n)) after every value.',
    rubric: [
      { id: 'min-heap', label: 'Keeps a min-heap of size k (the k largest so far).' },
      { id: 'top', label: 'Says the top of the heap is the answer.' },
      { id: 'why-heap', label: 'Explains why: O(log k) per value and O(k) memory beat re-sorting the whole stream.' },
    ],
    hints: ['Which of the k largest values is the one you report?'],
    explanation: 'The counter-intuitive part (a **min**-heap for the **largest** values) is exactly what interviewers probe: the heap holds the survivors, and its top is the weakest survivor.',
  }),
  'heaps-dp/dp-basics': explain({
    slug: 'plan-coin-change',
    title: 'Say the plan: fewest coins',
    prompt: 'Before coding `coinChange`, write in 3–4 sentences the DP state, the recurrence and base case, and why greedy is not enough.',
    solution: 'dp[a] is the fewest coins that make amount a, with dp[0] = 0 and everything else Infinity. Then dp[a] = 1 + min(dp[a − c]) over the coins c ≤ a, filled from small amounts up. Greedy largest-coin-first fails for coins [1, 3, 4] and amount 6 (4+1+1 instead of 3+3). O(amount × coins).',
    rubric: [
      { id: 'state', label: 'Defines the state (fewest coins for amount a) and the base case dp[0] = 0.' },
      { id: 'recurrence', label: 'Gives the recurrence over the coins and the fill order.' },
      { id: 'why-dp', label: 'Shows why greedy is not enough, with a counterexample.' },
    ],
    hints: ['What is the last coin of an optimal answer for amount a?'],
    explanation: 'Saying the state, the recurrence and the base case out loud earns most of the credit for a DP question; the loop is mechanical once those three are right.',
  }),
};

// ---------------------------------------------------------------- absorbed Algorithms patterns

const groupSol = code`
  export function groupAnagrams(words) {
    const groups = new Map();
    for (const w of words) {
      const key = [...w].sort().join('');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(w);
    }
    return [...groups.values()];
  }`;

const threeSumSol = code`
  export function threeSum(nums) {
    const a = [...nums].sort((x, y) => x - y);
    const out = [];
    for (let i = 0; i < a.length - 2; i++) {
      if (i > 0 && a[i] === a[i - 1]) continue;
      let lo = i + 1, hi = a.length - 1;
      while (lo < hi) {
        const sum = a[i] + a[lo] + a[hi];
        if (sum < 0) lo++;
        else if (sum > 0) hi--;
        else {
          out.push([a[i], a[lo], a[hi]]);
          while (lo < hi && a[lo] === a[lo + 1]) lo++;
          while (lo < hi && a[hi] === a[hi - 1]) hi--;
          lo++;
          hi--;
        }
      }
    }
    return out;
  }`;

const balancedSol = code`
  export function isBalanced(s) {
    const pairs = { ')': '(', ']': '[', '}': '{' };
    const stack = [];
    for (const ch of s) {
      if (ch === '(' || ch === '[' || ch === '{') stack.push(ch);
      else if (ch in pairs && stack.pop() !== pairs[ch]) return false;
    }
    return stack.length === 0;
  }`;

const simplifySol = code`
  export function simplifyPath(path) {
    const parts = [];
    for (const part of path.split('/')) {
      if (part === '' || part === '.') continue;
      if (part === '..') parts.pop();
      else parts.push(part);
    }
    return '/' + parts.join('/');
  }`;

const rangeSol = code`
  export function searchRange(nums, target) {
    const lowerBound = (x) => {
      let lo = 0, hi = nums.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (nums[mid] < x) lo = mid + 1;
        else hi = mid;
      }
      return lo;
    };
    const first = lowerBound(target);
    if (first === nums.length || nums[first] !== target) return [-1, -1];
    return [first, lowerBound(target + 1) - 1];
  }`;

const topFreqSol = code`
  export function topKFrequent(nums, k) {
    const counts = new Map();
    for (const x of nums) counts.set(x, (counts.get(x) ?? 0) + 1);
    const buckets = Array.from({ length: nums.length + 1 }, () => []);
    for (const [x, c] of counts) buckets[c].push(x);
    const out = [];
    for (let c = nums.length; c > 0 && out.length < k; c--) {
      for (const x of buckets[c].sort((a, b) => a - b)) {
        if (out.length < k) out.push(x);
      }
    }
    return out;
  }`;

const quadraticRetrieval = retrieve('performance-caching/measuring-cost/accidental-quadratic', quiz({
  slug: 'quiz-includes-in-loop', title: 'Hidden cost in a pair check', difficulty: 2, skills: ['problem-solving'],
  prompt: 'A candidate answers "is there a pair that sums to `target`?" with:\n\n```js\nfor (let i = 0; i < nums.length; i++) {\n  if (nums.slice(i + 1).includes(target - nums[i])) return true;\n}\nreturn false;\n```\n\nWith 100,000 numbers, what do you say about it?',
  options: [
    'It is O(n): includes() is one call per element',
    'O(n²): each check scans the rest; a Set of seen values makes it O(n)',
    'It is O(n log n), because includes() uses binary search on arrays',
    'It is O(1) per element after the first slice is cached by the engine',
  ],
  answer: 1,
  hints: ['What does `includes` do to find a value in an unsorted array?'],
  explanation: 'Both `slice` and `includes` walk the rest of the array, so the loop does about n²/2 steps: 5 billion for n = 100,000. Remembering the values seen so far in a Set turns each check into an O(1) lookup. This is the same "scan inside a loop" cost the Performance course teaches; in an interview, say it before the interviewer does.',
}));

export const ADDED = {
  'hashing-pointers/hash-maps': {
    first: [quadraticRetrieval],
    items: [
      drill({
        slug: 'group-anagrams', title: 'Group the anagrams',
        prompt: 'Export `groupAnagrams(words)`. Return the words grouped so that each group holds words made of exactly the same letters. Groups appear in the order their first word appears in `words`, and words keep their input order inside a group.',
        fn: 'groupAnagrams', params: 'words', sol: groupSol,
        cases: casesFrom(groupSol, 'groupAnagrams', [[['eat', 'tea', 'tan', 'ate', 'nat', 'bat']], [[]], [['']], [['ab', 'ba', 'abc']], [['listen', 'silent', 'enlist', 'google']], [['aab', 'aba', 'abb']]]),
        hints: ['Two words are anagrams when their sorted letters are equal.', 'Use the sorted letters as the map key.'],
        why: 'A canonical key (the sorted letters) turns "which words belong together?" into a map lookup: O(n · L log L) instead of comparing every pair. `aab` and `abb` share letters but not counts, which catches keys built from a Set of letters.',
        skills: ['problem-solving'],
      }),
    ],
  },
  'hashing-pointers/two-pointers': {
    items: [
      drill({
        slug: 'three-sum', title: 'Triples that sum to zero',
        prompt: 'Export `threeSum(nums)`. Return every **distinct** triple `[a, b, c]` of values at three different indices with `a + b + c === 0`. Each triple is sorted ascending and the list is sorted ascending (by first value, then second). Do not modify the input. Aim for O(n²).',
        fn: 'threeSum', params: 'nums', sol: threeSumSol,
        cases: casesFrom(threeSumSol, 'threeSum', [[[-1, 0, 1, 2, -1, -4]], [[]], [[0, 0, 0, 0]], [[1, 2, -2, -1]], [[-2, 0, 1, 1, 2]], [[3, -1, -2, 0, -3, 2, 1]]]),
        hints: ['Sort a copy, fix the first value, then run two pointers over the rest.', 'Skip equal neighbours so a triple is reported once.'],
        why: 'Fixing one value turns the problem into the sorted two-sum you already know, once per index: O(n²) instead of O(n³). `[0, 0, 0, 0]` must give one triple, which is what the duplicate skips are for.',
        skills: ['problem-solving'],
      }),
    ],
  },
  'windows-stacks/monotonic-stack': {
    items: [
      drill({
        slug: 'is-balanced', title: 'Balanced brackets',
        prompt: 'Export `isBalanced(s)`. Return `true` if every `(`, `[` and `{` in `s` is closed by the matching bracket in the right order. Other characters are ignored.',
        fn: 'isBalanced', params: 's', sol: balancedSol,
        cases: casesFrom(balancedSol, 'isBalanced', [['([]){}'], ['([)]'], [''], ['(('], ['))'], ['f(a[0]) { return }'], ['{[}]']]),
        hints: ['Which opening bracket must the next closing bracket match?'],
        why: 'The most recently opened bracket must close first: last in, first out. A counter accepts `([)]`, where the totals balance but the nesting crosses; the stack rejects it.',
        skills: ['problem-solving'],
      }),
      drill({
        slug: 'simplify-path', title: 'Simplify a file path',
        prompt: 'Export `simplifyPath(path)`. `path` is an absolute Unix-style path. Return its canonical form: one `/` between names, no `.` segments, each `..` removes the previous name (`..` at the root stays at the root), and no trailing slash except for the root `/`.',
        fn: 'simplifyPath', params: 'path', sol: simplifySol,
        cases: casesFrom(simplifySol, 'simplifyPath', [['/home/'], ['/a/./b/../../c/'], ['/../'], ['/home//foo/'], ['/a/b/c/../..'], ['/...'], ['/']]),
        hints: ['Split on `/` and keep a stack of names.', '`..` pops, `.` and empty parts are skipped.'],
        why: 'Each `..` undoes the most recent name, which is a stack pop. `/...` is a real directory name, not a parent reference, and `/../` checks that popping an empty stack stays at the root.',
        skills: ['problem-solving'],
      }),
      tested({
        slug: 'min-stack', title: 'A stack that knows its minimum',
        prompt: 'Export `createMinStack()`. It returns `{ push(x), pop(), top(), min() }`, where `pop` removes and returns the top value, `top` returns it without removing it, and `min` returns the smallest value currently on the stack. All four must be O(1). `pop`, `top` and `min` return `undefined` on an empty stack.',
        fn: 'createMinStack',
        sol: code`
          export function createMinStack() {
            const items = [];
            const mins = []; // mins[i] = smallest of items[0..i]
            return {
              push(x) {
                items.push(x);
                mins.push(mins.length ? Math.min(x, mins.at(-1)) : x);
              },
              pop() {
                mins.pop();
                return items.pop();
              },
              top: () => items.at(-1),
              min: () => mins.at(-1),
            };
          }`,
        tests: [
          ['tracks the minimum through pushes and pops', 'const s = mod.createMinStack();\ns.push(5); s.push(3); s.push(7);\nassert.equal(s.min(), 3);\nassert.equal(s.pop(), 7);\nassert.equal(s.min(), 3);\nassert.equal(s.pop(), 3);\nassert.equal(s.min(), 5);\nassert.equal(s.top(), 5);'],
          ['duplicates of the minimum', 'const s = mod.createMinStack();\ns.push(2); s.push(2); s.push(1); s.push(1);\ns.pop();\nassert.equal(s.min(), 1);\ns.pop();\nassert.equal(s.min(), 2);\ns.pop();\nassert.equal(s.min(), 2);'],
          ['empty stack', 'const s = mod.createMinStack();\nassert.equal(s.pop(), undefined);\nassert.equal(s.top(), undefined);\nassert.equal(s.min(), undefined);\ns.push(-4);\nassert.equal(s.min(), -4);\nassert.equal(s.pop(), -4);\nassert.equal(s.min(), undefined);'],
          ['independent instances and a long falling run', 'const a = mod.createMinStack(), b = mod.createMinStack();\nfor (let i = 100; i > 0; i--) a.push(i);\nb.push(50);\nassert.equal(a.min(), 1);\nassert.equal(b.min(), 50);\nfor (let i = 0; i < 60; i++) a.pop();\nassert.equal(a.min(), 61);\nassert.equal(a.top(), 61);'],
        ],
        hints: ['Store, next to each value, the minimum of everything at or below it.'],
        why: 'Recomputing the minimum after a pop would be O(n). Storing the running minimum beside each item makes every operation O(1): the minimum after a pop is simply the one stored one level down. The duplicates test catches versions that keep only the distinct minimums.',
        skills: ['problem-solving'],
      }),
    ],
    section: `
### Plain stacks for nesting

The same structure without the ordering rule solves **nesting**: brackets, HTML-like tags, undo history, and paths with \`..\`. The signal is "the most recent open thing must close first". Push when something opens, pop when it closes, and check that what you pop matches. A counter is not enough: \`([)]\` has balanced counts but crossed nesting.

A stack can also carry extra information per level. A **min stack** stores, beside each value, the minimum of everything at or below it, so \`min()\` stays O(1) after any pop.
`,
  },
  'search-intervals/binary-search-patterns': {
    items: [
      drill({
        slug: 'search-range', title: 'First and last position',
        prompt: 'Export `searchRange(nums, target)`. `nums` is a sorted array of integers (it may repeat values). Return `[first, last]`, the first and last index of `target`, or `[-1, -1]` if it is absent. Aim for O(log n).',
        fn: 'searchRange', params: 'nums, target', sol: rangeSol,
        cases: casesFrom(rangeSol, 'searchRange', [[[5, 7, 7, 8, 8, 10], 8], [[5, 7, 7, 8, 8, 10], 6], [[], 0], [[1], 1], [[2, 2, 2, 2], 2], [[1, 2, 3], 3], [[1, 3, 3, 3, 5], 1]]),
        hints: ['Write `lowerBound(x)`: the first index whose value is at least x.', 'The last position of an integer target is `lowerBound(target + 1) - 1`.'],
        why: 'A lower bound is binary search on the predicate "nums[i] >= x", which is false then true. Two lower bounds give both ends in O(log n); scanning outward from one hit would be O(n) on `[2, 2, 2, 2]`.',
        skills: ['problem-solving'],
      }),
    ],
    section: `
### Lower bound: the building block

Many "search in a sorted array" questions are one helper: \`lowerBound(x)\`, the first index whose value is **at least** x. It is binary search on the predicate \`nums[i] >= x\`, which is false and then true. Use \`lo = 0, hi = nums.length\` (one past the end) and \`while (lo < hi)\`. The count of a value is \`lowerBound(x + 1) - lowerBound(x)\` for integers, and its last position is \`lowerBound(x + 1) - 1\`.
`,
  },
  'heaps-dp/heaps': {
    items: [
      drill({
        slug: 'top-k-frequent', title: 'The k most frequent values',
        prompt: 'Export `topKFrequent(nums, k)`. Return the `k` values that occur most often, most frequent first; values with the same count come in ascending order. If there are fewer than `k` distinct values, return them all. Aim for better than sorting all of `nums`.',
        fn: 'topKFrequent', params: 'nums, k', sol: topFreqSol,
        cases: casesFrom(topFreqSol, 'topKFrequent', [[[1, 1, 1, 2, 2, 3], 2], [[1], 1], [[], 2], [[4, 4, 5, 5, 6], 2], [[3, 1, 2], 5], [[7, 7, 8, 8, 8, 9], 1]]),
        hints: ['Count first.', 'Either a size-k heap over the counts, or buckets indexed by count (a count is at most n).'],
        why: 'Counting is O(n); after that you only rank the distinct values. Buckets by count give O(n), a size-k heap O(m log k). `[4, 4, 5, 5, 6]` checks the tie rule: 4 and 5 both appear twice, so 4 comes first.',
        skills: ['problem-solving'],
      }),
    ],
    section: `
### Top k by frequency

"The k most frequent" is two steps: count with a map, then rank only the distinct values. A size-k heap over the counts is O(m log k) for m distinct values. Because a count can never exceed n, you can also drop each value into a bucket indexed by its count and read the buckets from the top: O(n).
`,
  },
};

// ---------------------------------------------------------------- core traces (one per pattern module)

export const TRACES = {
  'hashing-pointers/hash-maps': await traceStateEx({
    slug: 'trace-prefix-counts', title: 'Trace: prefix sums in a map', tier: 'core', skills: ['problem-solving'],
    code: code`
      const nums = [1, 2, -1, 2];
      const k = 3;
      const seen = new Map([[0, 1]]);
      let prefix = 0, count = 0;
      for (const x of nums) {
        prefix += x;
        count += seen.get(prefix - k) ?? 0;
        seen.set(prefix, (seen.get(prefix) ?? 0) + 1);
      }
      console.log(count);
    `,
    probes: { 8: ['x', 'prefix', 'count'] },
    ask: [{ line: 8, visit: 2 }, { line: 8, visit: 4 }],
    hints: ['Each probe records the state just before line 8 runs, after `count` was updated.', 'A subarray ending here sums to 3 when an earlier prefix equals prefix − 3.'],
    explanation: 'At x = 2 (second pass) the prefix is 3 and the seeded prefix 0 completes the subarray `[1, 2]`. At the last element the prefix is 4, and the earlier prefix 1 completes `[2, -1, 2]`. Each step is one lookup: that is the whole O(n) argument.',
  }),
  'windows-stacks/monotonic-stack': await traceStateEx({
    slug: 'trace-next-greater', title: 'Trace: the waiting stack', tier: 'core', skills: ['problem-solving'],
    code: code`
      const nums = [4, 1, 3, 5];
      const out = [-1, -1, -1, -1];
      const stack = [];
      for (let i = 0; i < nums.length; i++) {
        while (stack.length && nums[stack.at(-1)] < nums[i]) {
          out[stack.pop()] = nums[i];
        }
        stack.push(i);
      }
      console.log(out);
    `,
    probes: { 8: ['i', 'stack'] },
    end: ['out'],
    ask: [{ line: 8, visit: 3 }, { line: 8, visit: 4 }, { end: true }],
    hints: ['The probe on line 8 records the stack after the pops for index i, before i is pushed.', 'The stack holds indices, not values.'],
    explanation: 'At i = 2 (value 3) index 1 (value 1) is popped and answered, while 4 keeps waiting. At i = 3 (value 5) both waiting indices are popped. Every index went on and off the stack once, which is why the nested loop is O(n).',
  }),
  'search-intervals/binary-search-patterns': await traceStateEx({
    slug: 'trace-capacity-search', title: 'Trace: searching over the answer', tier: 'core', skills: ['problem-solving'],
    code: code`
      const weights = [3, 2, 2, 4, 1, 4];
      const days = 3;
      function fits(cap) {
        let used = 1, load = 0;
        for (const w of weights) {
          if (load + w > cap) { used++; load = 0; }
          load += w;
        }
        return used <= days;
      }
      let lo = Math.max(...weights), hi = weights.reduce((a, b) => a + b, 0);
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (fits(mid)) hi = mid;
        else lo = mid + 1;
      }
      console.log(lo);
    `,
    probes: { 14: ['lo', 'hi', 'mid'] },
    end: ['lo'],
    ask: [{ line: 14, visit: 2 }, { line: 14, visit: 4 }, { end: true }],
    hints: ['The search starts between the heaviest package and the total weight.', 'A capacity that fits moves `hi` down to it; one that does not moves `lo` past it.'],
    explanation: 'The range starts at [4, 16]. Capacities 10 and 7 fit in three days, so `hi` falls to 7; 5 does not, so `lo` rises to 6; 6 fits, and the range closes at 6. Each step halves the range of candidate answers, and each check is one O(n) pass.',
  }),
  'graphs-grids/graph-search': await traceStateEx({
    slug: 'trace-bfs-queue', title: 'Trace: the BFS queue', tier: 'core', skills: ['problem-solving'],
    code: code`
      const adj = { A: ['B', 'C'], B: ['D'], C: ['D', 'E'], D: ['F'], E: ['F'], F: [] };
      const dist = { A: 0 };
      const queue = ['A'];
      while (queue.length) {
        const node = queue.shift();
        for (const next of adj[node]) {
          if (next in dist) continue;
          dist[next] = dist[node] + 1;
          queue.push(next);
        }
      }
      console.log(dist.F);
    `,
    probes: { 5: ['queue'] },
    end: ['dist'],
    ask: [{ line: 5, visit: 3 }, { line: 5, visit: 5 }, { end: true }],
    hints: ['A node gets its distance (and is "visited") when it is pushed.', 'D is reachable from both B and C; who sets its distance first?'],
    explanation: 'The queue always holds nodes in order of distance: all distance-1 nodes before any distance-2 node. D is reached first from B and is skipped when C finds it again, because it already has a distance. F ends at distance 3, the shortest path A → B → D → F.',
  }),
  'heaps-dp/dp-basics': await traceStateEx({
    slug: 'trace-rob-states', title: 'Trace: two DP states', tier: 'core', skills: ['problem-solving'],
    code: code`
      const houses = [2, 7, 9, 3, 1];
      let take = 0, skip = 0; // best total if the previous house was robbed / was not
      for (const h of houses) {
        const nextTake = skip + h;
        const nextSkip = Math.max(take, skip);
        take = nextTake;
        skip = nextSkip;
      }
      console.log(Math.max(take, skip));
    `,
    probes: { 6: ['h', 'nextTake', 'nextSkip'] },
    ask: [{ line: 6, visit: 3 }, { line: 6, visit: 5 }],
    hints: ['Robbing this house is only allowed if the previous one was skipped.', 'Skipping this house keeps the better of the two previous states.'],
    explanation: 'At house 9 the best "take" is 2 + 9 = 11 (skip 7) and the best "skip" is 7. At the last house, taking it gives 11 + 1 = 12, which beats skipping (11). Two numbers carry everything the DP table would hold, so the space is O(1).',
  }),
};

// ---------------------------------------------------------------- core picks (the derived picks, made explicit)

export const CORE_CODE = {
  'hashing-pointers/interview-method': ['max-profit', 'missing-number'],
  'hashing-pointers/hash-maps': ['can-construct', 'subarray-sum-k'],
  'hashing-pointers/two-pointers': ['max-area', 'backspace-compare'],
  'windows-stacks/window-patterns': ['max-vowels', 'find-anagrams'],
  'windows-stacks/monotonic-stack': ['next-greater', 'is-balanced'],
  'search-intervals/binary-search-patterns': ['find-min-rotated', 'min-days-bouquets'],
  'search-intervals/intervals': ['merge-intervals', 'busiest-time'],
  'graphs-grids/grid-search': ['num-islands', 'shortest-grid-path'],
  'graphs-grids/graph-search': ['build-graph', 'bfs-distances'],
  'graphs-grids/trees': ['tree-depth', 'is-valid-bst'],
  'heaps-dp/heaps': ['create-heap', 'kth-largest-stream'],
  'heaps-dp/dp-basics': ['count-ways', 'longest-common-subsequence'],
};

// ---------------------------------------------------------------- deletions (text-mode vocabulary fills)

export const CUT = {
  'hashing-pointers/two-pointers': ['fill-pointer-vocab'],
  'heaps-dp/dp-basics': ['fill-dp-vocab'],
  'practice-lab/fill-in': ['fill-lab-graph-words', 'fill-lab-pattern-words'],
};

// ---------------------------------------------------------------- stronger tests (mutation survivors)

/** Extra fnEx-style rows [args, expect] (computed from the reference by c18's kill finder, checked by eye). */
export const EXTRA_CASES = {
  'hashing-pointers/two-pointers/backspace-compare': [[['a', ''], false], [['', 'b'], false]],
  'windows-stacks/window-patterns/product-less-than-k': [[[[1, 1], 1], 0]],
  'windows-stacks/window-patterns/find-anagrams': [[['ab', 'ab'], [0]]],
  'windows-stacks/window-patterns/min-window': [[['baab', 'ab'], 'ba']],
  'windows-stacks/monotonic-stack/decode-string': [[['9[a]'], 'aaaaaaaaa']],
  'windows-stacks/monotonic-stack/asteroid-collision': [[[[0, -1]], [0, -1]], [[[1, 0]], [1, 0]]],
  'search-intervals/binary-search-patterns/search-rotated': [[[[3, 1], 1], 1], [[[5, 1, 3], 3], 2]],
  'search-intervals/binary-search-patterns/min-days-bouquets': [[[[1, 2], 1, 2], 2]],
  'search-intervals/intervals/insert-interval': [[[[[1, 2]], [2, 3]], [[1, 3]]]],
  'graphs-grids/grid-search/count-enclaves': [[[[[0, 0, 0], [0, 1, 0], [0, 1, 0]]], 0]],
  'graphs-grids/grid-search/shortest-path-eliminate': [[[[[0, 1]], 0], -1]],
  // second mutation round (items added this wave)
  'graphs-grids/trees/is-valid-bst': [[[{ value: 2, left: null, right: { value: 2, left: null, right: null } }], false]],
  'graphs-grids/trees/lca-bst': [
    [[{ value: 8, left: { value: 3, left: null, right: null }, right: { value: 10, left: null, right: null } }, 10, 8], 8],
    [[{ value: 8, left: { value: 3, left: null, right: null }, right: { value: 10, left: null, right: null } }, 3, 8], 8],
  ],
  'heaps-dp/heaps/top-k-frequent': [[[[4, 4, 5, 5, 6, 6], 2], [4, 5]]],
  'mixed-set/set-c/problem-c2': [
    [[[{ customer: 'ana', amount: 10 }, { customer: 'bo', amount: 5 }, { customer: 'cy', amount: 7 }], 2], ['ana', 'cy']],
    [[[{ customer: 'ana', amount: 1 }, { customer: 'bo', amount: 5 }], 1], ['bo']],
    [[[{ customer: 'ana', amount: 10 }, { customer: 'bo', amount: 9 }, { customer: 'cy', amount: 8 }, { customer: 'dee', amount: 20 }, { customer: 'eve', amount: 15 }], 2], ['dee', 'eve']],
  ],
};

/** Rows whose inputs are deep-frozen first: the prompt promises the input is not modified. */
export const FROZEN_CASES = {
  'search-intervals/intervals/merge-intervals': [[[[[2, 6], [1, 3], [8, 9]]], [[1, 6], [8, 9]]]],
  'graphs-grids/grid-search/flood-fill': [[[[[1, 1], [1, 0]], 0, 0, 2], [[2, 2], [2, 0]]]],
  'graphs-grids/grid-search/max-island-area': [[[[[1, 1, 0], [0, 1, 0], [0, 0, 1]]], 3]],
  'hashing-pointers/two-pointers/count-pairs-less': [[[[3, 1, 2], 4], 1]],
  'hashing-pointers/two-pointers/three-sum': [[[[0, -1, 1]], [[-1, 0, 1]]]],
  'mixed-set/set-d/problem-d3': [[[[[3, 6, 4], [1, 3, 4]]], 8]],
};

const fnOf = (ex) => (/mod\.(\w+)\(/.exec(ex.tests.map((t) => t.code).join('\n').replace(/typeof mod\.\w+/g, '')) ?? [])[1];
const caseTest = (fn, args, expect) => ({
  name: `${fn}(${args.map((a) => JSON.stringify(a)).join(', ')}) → ${JSON.stringify(expect)}`,
  input: args,
  code: `
      assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');
      const got = mod.${fn}(...${JSON.stringify(args)});
      assert.deepStrictEqual(got, ${JSON.stringify(expect)});
    `,
});
const frozenTest = (fn, args, expect) => ({
  name: `${fn} leaves its (frozen) input unchanged: ${fn}(${args.map((a) => JSON.stringify(a)).join(', ')})`,
  input: args,
  code: `
      assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');
      const deepFreeze = (v) => { if (v && typeof v === 'object') { Object.values(v).forEach(deepFreeze); Object.freeze(v); } return v; };
      const args = deepFreeze(${JSON.stringify(args)});
      let got;
      assert.doesNotThrow(() => { got = mod.${fn}(...args); }, 'do not modify the input: work on a copy');
      assert.deepStrictEqual(got, ${JSON.stringify(expect)});
    `,
});

/** Applies everything above to the built modules (mutates and returns the course). */
export function applyCoreShape(course) {
  const used = new Set();
  for (const m of course.modules) for (const l of m.lessons) {
    const key = `${m.id}/${l.id}`;
    const cut = CUT[key] ?? [];
    for (const slug of cut) if (!l.exercises.some((e) => e.id === slug)) throw new Error(`interview-coding: nothing to cut at ${key}/${slug}`);
    l.exercises = l.exercises.filter((e) => !cut.includes(e.id));
    const add = ADDED[key];
    if (add) {
      l.exercises = [...(add.first ?? []), ...l.exercises, ...(add.items ?? [])];
      if (add.section) l.explanation = `${l.explanation.trimEnd()}\n${add.section}`;
    }
    if (TRACES[key]) l.exercises = [...l.exercises, TRACES[key]];
    for (const slug of CORE_CODE[key] ?? []) {
      const ex = l.exercises.find((e) => e.id === slug);
      if (!ex || ex.type !== 'code') throw new Error(`interview-coding: no code exercise ${key}/${slug} to mark core`);
      ex.tier = 'core';
    }
    const eb = EXPLAIN_BACKS[key];
    if (eb) {
      const at = l.exercises.findIndex((e) => e.type === 'code' && e.tier === 'core');
      l.exercises.splice(at < 0 ? l.exercises.length : at, 0, eb);
    }
    for (const ex of l.exercises) {
      const id = `${key}/${ex.id}`;
      for (const [table, make] of [[EXTRA_CASES, caseTest], [FROZEN_CASES, frozenTest]]) {
        if (!table[id]) continue;
        const fn = fnOf(ex);
        ex.tests = [...ex.tests, ...table[id].map(([args, expect]) => make(fn, args, expect))];
        used.add(id);
      }
    }
  }
  const unused = [...Object.keys(EXTRA_CASES), ...Object.keys(FROZEN_CASES)].filter((k) => !used.has(k));
  if (unused.length) throw new Error(`interview-coding: extra tests for unknown exercises: ${unused.join(', ')}`);
  return course;
}
