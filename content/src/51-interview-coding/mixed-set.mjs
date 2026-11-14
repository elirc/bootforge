import { lesson, module_, quiz, writtenEx, estimateEx, retrieve, code } from '../_lib.mjs';
import { drill, casesFrom } from './_kit.mjs';

// Timed mixed set (wave 15, c18; rv-reinforce-b 3.10): 12 unlabelled problems drawn from the five pattern modules.
// For each problem the learner first picks the approach (a quiz), then codes it. Every problem item retrieves the key
// idea of the pattern it needs, so this module is the retrieval site for the ideas the lesson titles give away.
// Titles never name the pattern.

const IC = 'interview-coding';
const TIMED = '/practice?mode=timed&course=interview-coding&module=mixed-set';

/** One problem: a "pick the approach" quiz and the code drill, both retrieving `idea`. */
function problem({ id, name, idea, pick, drill: d, coreCode = false, corePick = false }) {
  const pickEx = quiz({ slug: `pick-${id}`, title: `${id.toUpperCase()}: pick the approach`, difficulty: 1, skills: ['problem-solving'], ...pick, ...(corePick ? { tier: 'core' } : {}) });
  if (!d) return [retrieve(`${IC}/${idea}`, pickEx)]; // the code item follows a written plan, built separately
  const codeEx = drill({ slug: `problem-${id}`, title: `Problem ${id.toUpperCase()}: ${name}`, skills: ['problem-solving'], ...d, ...(coreCode ? { tier: 'core' } : {}) });
  return [retrieve(`${IC}/${idea}`, pickEx), retrieve(`${IC}/${idea}`, codeEx)];
}

const explain = ({ slug, title, prompt, solution, rubric, hints, explanation }) =>
  writtenEx({ slug, title, prompt, solution, rubric, hints, explanation, starter: '', difficulty: 2, tier: 'core', skills: ['problem-solving'] });

const intro = (letter, extra = '') => `
## Mixed set ${letter}: three problems, no labels

The pattern lessons tell you the pattern in their title. An interview does not. This set mixes problems from every module of the course, in no particular order, so the first skill you practise is **recognising** what a problem needs.

For each problem:

1. **Read it once and pick the approach** (the "pick the approach" question). Decide from the signals: the input shape (sorted? a grid? intervals?), the question words ("shortest", "next", "at most", "how many ways") and the input size.
2. **Say your plan** before typing: clarify, brute force and its cost, the better approach and why it fits, complexity. One problem per set asks you to write that plan down.
3. **Code it** with a clock running: about 25 minutes per problem. If the better idea has not come by minute 10, code the brute force, then improve it.

Run the whole set as a [timed round](${TIMED}) once you have solved it here: the Practice page puts a clock on each item and shows your time per item.
${extra}`;

// ---------------------------------------------------------------- problem references

const solA1 = code`
  export function countPairs(prices, target) {
    const seen = new Map();
    let pairs = 0;
    for (const p of prices) {
      pairs += seen.get(target - p) ?? 0;
      seen.set(p, (seen.get(p) ?? 0) + 1);
    }
    return pairs;
  }`;

const solA2 = code`
  export function shortestStreak(sales, goal) {
    let lo = 0, sum = 0, best = Infinity;
    for (let hi = 0; hi < sales.length; hi++) {
      sum += sales[hi];
      while (sum >= goal && lo <= hi) {
        best = Math.min(best, hi - lo + 1);
        sum -= sales[lo++];
      }
    }
    return best === Infinity ? 0 : best;
  }`;

const solA3 = code`
  export function fewestMoves(grid) {
    const rows = grid.length, cols = rows ? grid[0].length : 0;
    let start = null;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (grid[r][c] === 'S') start = [r, c];
    if (!start) return -1;
    const seen = new Set([start.join(',')]);
    let frontier = [start];
    for (let steps = 0; frontier.length; steps++) {
      const next = [];
      for (const [r, c] of frontier) {
        if (grid[r][c] === 'E') return steps;
        for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nr = r + dr, nc = c + dc, key = nr + ',' + nc;
          if (nr < 0 || nc < 0 || nr >= rows || nc >= cols || grid[nr][nc] === '#' || seen.has(key)) continue;
          seen.add(key);
          next.push([nr, nc]);
        }
      }
      frontier = next;
    }
    return -1;
  }`;

const solB1 = code`
  export function bestPair(prices, budget) {
    let lo = 0, hi = prices.length - 1, best = -1;
    while (lo < hi) {
      const sum = prices[lo] + prices[hi];
      if (sum > budget) hi--;
      else {
        best = Math.max(best, sum);
        lo++;
      }
    }
    return best;
  }`;

const solB2 = code`
  export function priceSpans(prices) {
    const out = [];
    const stack = []; // indices of earlier days, prices strictly decreasing
    for (let i = 0; i < prices.length; i++) {
      while (stack.length && prices[stack.at(-1)] <= prices[i]) stack.pop();
      out.push(stack.length ? i - stack.at(-1) : i + 1);
      stack.push(i);
    }
    return out;
  }`;

const solB3 = code`
  export function minLargestLoad(tasks, workers) {
    if (!tasks.length) return 0;
    const fits = (cap) => {
      let groups = 1, load = 0;
      for (const t of tasks) {
        if (load + t > cap) {
          groups++;
          load = 0;
        }
        load += t;
      }
      return groups <= workers;
    };
    let lo = Math.max(...tasks), hi = tasks.reduce((a, b) => a + b, 0);
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (fits(mid)) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  }`;

const solC1 = code`
  export function peakSessions(sessions) {
    const events = [];
    for (const [start, end] of sessions) events.push([start, 1], [end, -1]);
    events.sort((a, b) => a[0] - b[0] || a[1] - b[1]); // at a tie, the logout comes first
    let open = 0, peak = 0;
    for (const [, delta] of events) {
      open += delta;
      peak = Math.max(peak, open);
    }
    return peak;
  }`;

const solC2 = code`
  export function topSpenders(orders, k) {
    const totals = new Map();
    for (const { customer, amount } of orders) totals.set(customer, (totals.get(customer) ?? 0) + amount);
    // worse(a, b): entry a ranks below entry b (a smaller total, or the same total and a later name)
    const worse = (a, b) => a[1] < b[1] || (a[1] === b[1] && a[0] > b[0]);
    const heap = []; // a min-heap of the best k so far: heap[0] is the worst of them
    const swap = (i, j) => { [heap[i], heap[j]] = [heap[j], heap[i]]; };
    const up = (i) => {
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (!worse(heap[i], heap[p])) return;
        swap(i, p);
        i = p;
      }
    };
    const down = (i) => {
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < heap.length && worse(heap[l], heap[m])) m = l;
        if (r < heap.length && worse(heap[r], heap[m])) m = r;
        if (m === i) return;
        swap(i, m);
        i = m;
      }
    };
    for (const entry of totals) {
      if (heap.length < k) {
        heap.push(entry);
        up(heap.length - 1);
      } else if (k > 0 && worse(heap[0], entry)) {
        heap[0] = entry;
        down(0);
      }
    }
    return heap.sort((a, b) => (worse(a, b) ? 1 : -1)).map(([name]) => name);
  }`;

const solC3 = code`
  export function minPathCost(grid) {
    if (!grid.length) return 0;
    const cols = grid[0].length;
    const dp = new Array(cols).fill(Infinity); // dp[c] = cheapest cost to reach column c of the current row
    dp[0] = 0;
    for (const row of grid) {
      for (let c = 0; c < cols; c++) {
        const fromLeft = c > 0 ? dp[c - 1] : Infinity;
        dp[c] = row[c] + Math.min(dp[c], fromLeft);
      }
    }
    return dp[cols - 1];
  }`;

const solD1 = code`
  export function countGroups(n, friendships) {
    const adj = Array.from({ length: n }, () => []);
    for (const [a, b] of friendships) {
      adj[a].push(b);
      adj[b].push(a);
    }
    const seen = new Array(n).fill(false);
    let groups = 0;
    for (let start = 0; start < n; start++) {
      if (seen[start]) continue;
      groups++;
      seen[start] = true;
      const stack = [start];
      while (stack.length) {
        for (const next of adj[stack.pop()]) {
          if (!seen[next]) {
            seen[next] = true;
            stack.push(next);
          }
        }
      }
    }
    return groups;
  }`;

const solD2 = code`
  export function tagsBalanced(template) {
    const open = [];
    for (const [, kind, name] of template.matchAll(/\\{\\{([#/])(\\w+)\\}\\}/g)) {
      if (kind === '#') open.push(name);
      else if (open.pop() !== name) return false;
    }
    return open.length === 0;
  }`;

const solD3 = code`
  export function maxRevenue(slots) {
    const s = [...slots].sort((a, b) => a[1] - b[1]);
    const best = new Array(s.length + 1).fill(0); // best[i] = most revenue from the first i slots by end time
    for (let i = 1; i <= s.length; i++) {
      const [start, , revenue] = s[i - 1];
      let j = i - 1;
      while (j > 0 && s[j - 1][1] > start) j--; // the first j slots all end by this start
      best[i] = Math.max(best[i - 1], best[j] + revenue);
    }
    return best[s.length];
  }`;

const O = (customer, amount) => ({ customer, amount });

// ---------------------------------------------------------------- Set A

const setA = lesson('set-a', 'Mixed Set A', intro('A'), [
  ...problem({
    id: 'a1', name: 'Voucher pairs', idea: 'hashing-pointers/hash-map-for-lookups', corePick: true, coreCode: true,
    pick: {
      prompt: 'A voucher is worth exactly `target`. Given an **unsorted** list of item prices (duplicates allowed, up to 100,000 items), count the pairs of different items whose prices add up to `target`. Which approach do you reach for first?',
      options: ['Sort, then pointers from both ends', 'Hash map of counts so far', 'A window that grows and shrinks', 'Binary search on the pair count'],
      answer: 1,
      hints: ['The question is "have I already seen the price that completes this one?"'],
      explanation: 'For each price, the partner it needs is `target - p`, and a map of the counts seen so far answers "how many partners came before me?" in O(1): O(n) total, and duplicates are counted for free. Sorting plus two pointers is O(n log n) and needs careful counting when equal prices form many pairs. A window needs a contiguous range, and there is nothing monotone to binary search.',
    },
    drill: {
      prompt: 'Export `countPairs(prices, target)`. Return how many index pairs `i < j` have `prices[i] + prices[j] === target`. Prices are integers (they may repeat, and refunds make some negative); the list is not sorted. Aim for O(n).',
      fn: 'countPairs', params: 'prices, target', sol: solA1,
      cases: casesFrom(solA1, 'countPairs', [[[1, 5, 7, -1, 5], 6], [[3, 3, 3], 6], [[], 5], [[2, 4], 5], [[1, 1, 1, 1], 2], [[10, -4, 6, 0, 4], 6], [[5], 10]]),
      hints: ['What price would complete the current one?', 'Add the count of earlier partners before you record the current price.'],
      why: 'Adding `seen.get(target - p)` before recording `p` counts each pair once and never pairs an item with itself (`[5]` with target 10 is 0). `[1, 1, 1, 1]` has 6 pairs, which a Set (instead of counts) would miss.',
    },
  }),
  ...problem({
    id: 'a2', name: 'Shortest sales streak', idea: 'windows-stacks/sliding-window-invariant',
    pick: {
      prompt: 'Daily sales are **non-negative** integers. Return the length of the shortest run of **consecutive** days whose total reaches `goal`. Which approach do you reach for first?',
      options: ['Prefix sums with a hash map', 'A window that grows and shrinks', 'Binary search on the window length', 'A min-heap of the daily sales'],
      answer: 1,
      hints: ['"Consecutive days" plus non-negative numbers: what happens to the total when you drop the oldest day?'],
      explanation: 'Consecutive days are a contiguous range, and because sales are non-negative, dropping the oldest day can only lower the total. That is exactly the invariant a variable window needs: grow on the right until the goal is reached, then shrink on the left while it still holds. O(n). Binary search on the length also works (O(n log n)); a prefix-sum map answers "exactly k", not "at least".',
    },
  }),
  explain({
    slug: 'narrate-a2',
    title: 'Say the plan for A2 before you code it',
    prompt: 'Before coding A2, write in 3–4 sentences what you would say aloud: which signals in the statement point to the approach, why the approach is valid here, and its cost.',
    solution: 'The signals are "consecutive days" (a contiguous range) and "shortest run reaching a goal". Because sales are non-negative, dropping the oldest day never raises the total, so a window can grow on the right and shrink on the left. Each day enters and leaves once: O(n) time, O(1) space.',
    rubric: [
      { id: 'signals', label: 'Names the signals in the statement: contiguous days and a "reaches the goal" condition.' },
      { id: 'why-valid', label: 'Says why the window is valid: non-negative sales mean shrinking never raises the total.' },
      { id: 'cost', label: 'States O(n) time because each day enters and leaves the window once.' },
    ],
    hints: ['Which word in the statement would break the approach if it were missing?'],
    explanation: 'Recognising the pattern is only half of the answer; saying which signal you read and why the pattern is valid for this input is what convinces an interviewer you did not just guess. If refunds made some sales negative, the same window would give wrong answers.',
  }),
  retrieve(`${IC}/windows-stacks/sliding-window-invariant`, drill({
    slug: 'problem-a2', title: 'Problem A2: Shortest sales streak', skills: ['problem-solving'], tier: 'core',
    prompt: 'Export `shortestStreak(sales, goal)`. `sales` holds non-negative integers and `goal` is at least 1. Return the length of the shortest run of consecutive days whose total is **at least** `goal`, or 0 if no run reaches it. Aim for O(n).',
    fn: 'shortestStreak', params: 'sales, goal', sol: solA2,
    cases: casesFrom(solA2, 'shortestStreak', [[[2, 3, 1, 2, 4, 3], 7], [[1, 4, 4], 4], [[1, 1, 1, 1], 5], [[], 3], [[5, 0, 0, 5], 10], [[1, 2, 3, 4, 5], 11], [[0, 0, 3], 3]]),
    hints: ['Grow the window on the right; while the total reaches the goal, record its length and drop the left day.'],
    why: 'Recording the length inside the shrinking loop finds the shortest valid window ending at each day. `[5, 0, 0, 5]` needs the whole array; `[0, 0, 3]` checks that zeros do not count as reaching the goal.',
  })),
  ...problem({
    id: 'a3', name: 'Warehouse robot', idea: 'graphs-grids/bfs-shortest-unweighted',
    pick: {
      prompt: 'A warehouse map is a grid of strings: `S` the robot, `E` the exit, `.` floor, `#` shelves. The robot moves up, down, left or right. Return the **fewest** moves to reach `E`. Which approach do you reach for first?',
      options: ['Depth-first search with backtracking', 'Breadth-first search, level by level from S', 'Dynamic programming over the cells', 'Binary search on the move count'],
      answer: 1,
      hints: ['Every move costs the same. Which traversal reaches cells in order of distance?'],
      explanation: 'All moves cost 1, so BFS from S reaches cells in order of distance and the first time it reaches E is the answer. DFS finds *a* path, not the shortest, unless it explores all of them. DP over cells only works when moves go one way (right and down); here the robot can move back.',
    },
    drill: {
      prompt: 'Export `fewestMoves(grid)`. `grid` is an array of equal-length strings containing one `S`, at most one `E`, `.` (floor) and `#` (shelf). Moving up/down/left/right through floor, return the fewest moves from `S` to `E`, or -1 if `E` cannot be reached (or is missing).',
      fn: 'fewestMoves', params: 'grid', sol: solA3,
      cases: casesFrom(solA3, 'fewestMoves', [[['S.#', '..#', '#.E']], [['S#E']], [['SE']], [['S...', '.##.', '...E']], [['S.', '#E']], [['E..', '.#.', '..S']]]),
      hints: ['Mark a cell as seen when you add it to the queue, not when you take it out.'],
      why: 'Level-by-level BFS counts moves exactly. `S#E` is blocked (-1), and the last case starts at the bottom right, which catches solutions that assume S is the top-left cell.',
    },
  }),
]);

// ---------------------------------------------------------------- Set B

const setB = lesson('set-b', 'Mixed Set B', intro('B', `
### Check the precondition before you commit

Every pattern has a condition that makes it correct. Before coding, say it out loud and check the statement for it: sorted input (or a rule that always tells you which side to move) for two pointers; non-negative numbers for a window that shrinks; a yes/no question that flips only once for binary search on the answer.
`), [
  ...problem({
    id: 'b1', name: 'Best pair within budget', idea: 'hashing-pointers/two-pointers',
    pick: {
      prompt: 'Prices are **sorted ascending**. Find the largest total of two different items that does not exceed `budget`. Which approach do you reach for first?',
      options: ['Hash map of the prices seen', 'Pointers at both ends, moving inward', 'A sliding window of two items', "Binary search for each price's partner"],
      answer: 1,
      hints: ['If the cheapest plus the dearest is over budget, which item can never be part of a valid pair?'],
      explanation: 'Sorted input gives two pointers their move rule: when `lo + hi` is over budget, the dearest item cannot pair with anything cheaper either, so move `hi` left; otherwise record the sum and move `lo` right. O(n). Binary search for each partner is a correct O(n log n) alternative; a hash map answers "exactly", not "closest below".',
    },
    drill: {
      prompt: 'Export `bestPair(prices, budget)`. `prices` is sorted ascending. Return the largest sum of two **different** items (different indices) that is at most `budget`, or -1 if no pair fits. Aim for O(n).',
      fn: 'bestPair', params: 'prices, budget', sol: solB1,
      cases: casesFrom(solB1, 'bestPair', [[[1, 3, 5, 8, 12], 10], [[2, 2, 3], 4], [[5, 6], 10], [[], 5], [[4], 8], [[1, 2, 3, 4, 5], 100], [[3, 4, 6, 9], 12]]),
      hints: ['Start with the cheapest and the dearest item.', 'Over budget: drop the dearest. Within budget: record it and try a dearer cheap item.'],
      why: 'Each step discards one item that cannot be in a better pair, so the loop runs at most n times. `[4]` with budget 8 must be -1 (one item cannot pair with itself), and `[3, 4, 6, 9]` hits the budget exactly.',
    },
  }),
  quiz({
    slug: 'quiz-window-negatives', title: 'When the window breaks', difficulty: 2, skills: ['problem-solving'],
    prompt: 'Your solution to "shortest run of days with total at least `goal`" grows and shrinks a window. The product team adds refunds, so some days are **negative**. What goes wrong?',
    options: [
      'Nothing: the window still visits every day exactly once',
      'Dropping an old negative day can raise the total, so shrinking stops too early',
      'Negative numbers make the running total overflow',
      'The loop never ends once the total goes below zero',
    ],
    answer: 1,
    hints: ['The window shrinks while the total still reaches the goal. What if removing a day makes the total larger?'],
    explanation: 'The window is correct only because removing a day can never increase the total. With negatives, a shorter valid run can hide behind a negative day the window refuses to drop. The fix is a different pattern (prefix sums with a monotonic deque). Checking the precondition before coding catches this in the first minute.',
  }),
  ...problem({
    id: 'b2', name: 'Price spans', idea: 'windows-stacks/monotonic-stack', coreCode: true,
    pick: {
      prompt: 'For each day, report how many consecutive days, ending today, had a price **less than or equal to** today\'s price (today counts). Up to 100,000 days. Which approach do you reach for first?',
      options: ['A monotonic stack of earlier days', 'A sliding window of fixed size', 'A prefix maximum array', 'Two pointers from both ends'],
      answer: 0,
      hints: ['Once a higher price arrives, can any earlier lower day ever be the answer for a later day?'],
      explanation: 'The answer for today is the distance back to the previous day with a **higher** price. Days with a lower price than today can never block a later day either, so they are popped for good: a stack of indices with decreasing prices gives O(n). A prefix maximum loses the position of the blocking day, and the window size changes every day.',
    },
    drill: {
      prompt: 'Export `priceSpans(prices)`. Return an array where index `i` holds the number of consecutive days ending at day `i` (including it) whose price is at most `prices[i]`. Aim for O(n).',
      fn: 'priceSpans', params: 'prices', sol: solB2,
      cases: casesFrom(solB2, 'priceSpans', [[[100, 80, 60, 70, 60, 75, 85]], [[]], [[5, 5, 5]], [[1, 2, 3]], [[3, 2, 1]], [[10, 4, 5, 90, 120, 80]]]),
      hints: ['Keep the indices of earlier days that are still higher than everything after them.', 'Pop every day whose price is at most today\'s, then measure the distance to the stack top.'],
      why: 'Each day is pushed once and popped at most once, so the nested loop is O(n). `[5, 5, 5]` gives `[1, 2, 3]`: equal prices are popped (`<=`), which is the "at most" in the statement.',
    },
  }),
  ...problem({
    id: 'b3', name: 'Split the backlog', idea: 'search-intervals/binary-search-on-answer', coreCode: true,
    pick: {
      prompt: 'A backlog of task durations must be split, **in order**, into at most `workers` consecutive groups. Make the largest group total as small as possible. Which approach do you reach for first?',
      options: ['Dynamic programming over the splits', 'Binary search on the largest load', 'Greedy: give each worker an equal count', 'A min-heap of the worker loads'],
      answer: 1,
      hints: ['If a maximum load of 18 is possible, is 19 possible too?'],
      explanation: '"Can we finish with a largest load of at most x?" is answered greedily in O(n), and once it is yes it stays yes for every larger x. So binary search on x between the largest task and the total: O(n log(sum)). DP over the splits is correct but O(n² · workers). An equal count of tasks ignores the durations, and a heap would reorder the tasks.',
    },
  }),
  explain({
    slug: 'narrate-b3',
    title: 'Say the plan for B3 before you code it',
    prompt: 'Before coding B3, write in 3–4 sentences what you would say aloud: what you search over, the precondition that makes the search valid, and the cost.',
    solution: 'I search over the answer: the largest load x, between the biggest task and the total. A greedy pass checks whether x needs at most `workers` groups, and if x works every larger x works too, so the yes/no answer flips once and binary search is valid. That is O(n log(sum)).',
    rubric: [
      { id: 'search-space', label: 'Says the search is over the answer (the largest load), with sensible low and high bounds.' },
      { id: 'why-monotone', label: 'States the precondition: if a load works, every larger load works, so the check flips once.' },
      { id: 'cost', label: 'Gives the cost: an O(n) check times O(log(sum)) iterations.' },
    ],
    hints: ['What happens to the number of groups when the allowed load grows?'],
    explanation: 'Naming the monotone check is the proof that binary search applies. Without it, a candidate who "binary searches" is guessing, and interviewers ask for exactly this sentence.',
  }),
  retrieve(`${IC}/search-intervals/binary-search-on-answer`, drill({
    slug: 'problem-b3', title: 'Problem B3: Split the backlog', skills: ['problem-solving'], tier: 'core',
    prompt: 'Export `minLargestLoad(tasks, workers)`. `tasks` holds positive durations in order and `workers` is at least 1. Split `tasks` into at most `workers` groups of **consecutive** tasks and return the smallest possible value of the largest group total. An empty backlog returns 0.',
    fn: 'minLargestLoad', params: 'tasks, workers', sol: solB3,
    cases: casesFrom(solB3, 'minLargestLoad', [[[7, 2, 5, 10, 8], 2], [[1, 2, 3, 4, 5], 2], [[1, 4, 4], 3], [[], 3], [[5], 1], [[3, 3, 3, 3], 1], [[2, 3, 1, 2, 4, 3], 5]]),
    hints: ['Write `fits(cap)`: walk the tasks and start a new group when the next one would exceed cap.', 'Search between the largest single task and the total.'],
    why: 'The lower bound is the largest task (it must fit somewhere) and the upper bound is one group with everything. `[1, 4, 4]` with 3 workers checks the lower bound; `[3, 3, 3, 3]` with 1 worker checks the upper bound.',
  })),
]);

// ---------------------------------------------------------------- Set C

const setC = lesson('set-c', 'Mixed Set C', intro('C', `
### Let the input size set the bar

Before choosing, look at the limits. A rough rule: plain JavaScript does about 10^8 simple steps per second. With n = 100,000, an O(n²) loop is 10^10 steps (minutes), O(n log n) is about 2 million. With n ≤ 20, even 2^n (about a million subsets) is fine. The limit tells you which complexity the interviewer expects.
`), [
  quiz({
    slug: 'quiz-size-bar', title: 'What does the limit allow?', difficulty: 2, skills: ['problem-solving'],
    prompt: 'A problem asks for the best subset of at most **n = 18** items, and nothing about the items is sorted or monotone. What should you say first?',
    options: [
      'An O(n log n) greedy is required, or the solution will time out',
      'Trying all 2^18 ≈ 262,000 subsets is fast enough, so start there',
      'Only an O(n) single pass is acceptable for an interview',
      'The limit does not matter; choose the pattern from the wording alone',
    ],
    answer: 1,
    hints: ['How many subsets does a set of 18 items have?'],
    explanation: 'With n = 18 there are 2^18 ≈ 262,000 subsets, a fraction of a second even with O(n) work each. A small limit is often the interviewer telling you exhaustive search is the intended answer. A greedy would need an argument that the local choice is safe, which nothing in the statement gives you.',
  }),
  estimateEx({
    slug: 'est-brute-force-time', title: 'How long would the brute force take?', tier: 'core', skills: ['problem-solving'],
    prompt: 'Your brute force for "count pairs that sum to a target" compares every pair, about n²/2 comparisons. The interviewer says **n = 200,000**. At roughly 10^8 simple steps per second, **estimate how many seconds** it would run.',
    unit: 'seconds', answer: 200,
    chain: '- n² / 2 = (2 × 10^5)² / 2 = 2 × 10^10 comparisons\n- 2 × 10^10 / 10^8 per second ≈ 200 s',
    decides: 'Over three minutes: the brute force is only a baseline to mention, and you need the O(n) hash-map pass (about 0.002 s).',
  }),
  ...problem({
    id: 'c1', name: 'Peak concurrent sessions', idea: 'search-intervals/sweep-events', coreCode: true,
    pick: {
      prompt: 'Each session is `[login, logout)`. A session that ends at time t is gone before one that starts at t. Return the **largest number of sessions open at the same time**. Which approach do you reach for first?',
      options: ['Sweep sorted start and end events', 'Merge the overlapping sessions first', 'Binary search on the peak count', 'Two pointers over the raw list'],
      answer: 0,
      hints: ['What changes the number of open sessions, and when?'],
      explanation: 'Only logins and logouts change the count, so sort all events by time (logouts first at a tie, because of the half-open intervals) and keep a running counter: O(n log n). Merging sessions loses how many overlapped, and the raw list is not sorted, so two pointers have no move rule.',
    },
    drill: {
      prompt: 'Export `peakSessions(sessions)`. Each session is `[start, end]` with `start < end`, open on the half-open range `[start, end)`. Return the largest number of sessions open at once (0 for an empty list).',
      fn: 'peakSessions', params: 'sessions', sol: solC1,
      cases: casesFrom(solC1, 'peakSessions', [[[[1, 5], [2, 6], [4, 8]]], [[[1, 3], [3, 5]]], [[]], [[[0, 10], [1, 2], [3, 4], [5, 6]]], [[[5, 9], [1, 4], [2, 6], [8, 10]]], [[[1, 2], [1, 2], [1, 2]]]]),
      hints: ['Turn each session into +1 at start and -1 at end.', 'At the same time, apply the -1 before the +1.'],
      why: '`[[1, 3], [3, 5]]` is 1, not 2: the tie-break puts the logout first. The unsorted case checks that you sort the events rather than trusting the input order.',
    },
  }),
  explain({
    slug: 'narrate-c-limits',
    title: 'Say what the limits allow',
    prompt: 'In 2–3 sentences, explain how you use the input limit (for example n = 200,000 or n = 18) to choose an approach in an interview, and why you say it out loud.',
    solution: 'I turn the limit into a step budget: about 10^8 simple steps per second, so n = 200,000 rules out O(n²) and calls for O(n) or O(n log n), while n = 18 allows trying all 2^n subsets. Saying it shows the interviewer why my approach is fast enough before I write it.',
    rubric: [
      { id: 'budget', label: 'Converts the limit into a number of steps against a rough budget (about 10^8 per second).' },
      { id: 'examples', label: 'Applies it both ways: a large n rules out O(n²); a small n allows exponential search.' },
      { id: 'why-aloud', label: 'Says why: it justifies the chosen complexity before coding, so nobody optimizes blindly.' },
    ],
    hints: ['What is 200,000 squared?'],
    explanation: 'The limit is the cheapest hint in the statement. Candidates who skip it either over-engineer a problem meant for brute force or write an O(n²) loop for n = 10^5.',
  }),
  ...problem({
    id: 'c2', name: 'Top spenders', idea: 'heaps-dp/heap-top-k',
    pick: {
      prompt: 'Given 10 million orders `{ customer, amount }` and a small `k`, return the `k` customers with the largest total spend. Memory for one entry per customer is fine. Which approach do you reach for first?',
      options: ['Sort all orders by amount and take the first k', 'Totals in a map, then a size-k min-heap', 'Two pointers over the sorted totals', 'A sliding window over the orders'],
      answer: 1,
      hints: ['First, the unit is a customer, not an order. Then: do you need every customer sorted?'],
      explanation: 'Sum per customer with a map (O(n)), then keep a min-heap of size k: each customer either beats the smallest of the current top k or is discarded, O(m log k) for m customers. Sorting orders by amount ranks single orders, not totals. Sorting all totals also works, O(m log m), and is a fine first answer when m is small.',
    },
    drill: {
      prompt: 'Export `topSpenders(orders, k)`. `orders` is an array of `{ customer, amount }`. Return the names of the `k` customers with the largest total amount, highest first; break ties by name in ascending order. If there are fewer than `k` customers, return them all. Aim for O(n + m log k) for m customers.',
      fn: 'topSpenders', params: 'orders, k', sol: solC2,
      cases: casesFrom(solC2, 'topSpenders', [
        [[O('ana', 30), O('bo', 50), O('ana', 40), O('cy', 10)], 2],
        [[O('ana', 5), O('bo', 5), O('cy', 5)], 2],
        [[], 3],
        [[O('ana', 1)], 3],
        [[O('dee', 9), O('ana', 2), O('bo', 7), O('cy', 7), O('ana', 6)], 3],
        [[O('ana', 3), O('bo', 4)], 0],
      ]),
      hints: ['Total per customer first.', 'Keep the k best in a min-heap whose top is the weakest of them.'],
      why: 'Ties are where top-k answers fail: `ana`, `bo` and `cy` all have 5, so the name order decides. The heap keeps only k entries, so memory stays small even with many customers.',
    },
  }),
  ...problem({
    id: 'c3', name: 'Cheapest route through the grid', idea: 'heaps-dp/dp-subproblem-recurrence',
    pick: {
      prompt: 'A grid holds the toll of each cell. You start top-left and may only move **right or down**. Return the smallest total toll to reach the bottom-right cell. Which approach do you reach for first?',
      options: ['Dijkstra with a priority queue', 'Dynamic programming over the cells, row by row', 'BFS counting the fewest moves', 'Greedy: step to the cheaper neighbour'],
      answer: 1,
      hints: ['How can you reach a cell? From which one or two cells?'],
      explanation: 'A cell is reached only from above or from the left, so `cost[r][c] = toll[r][c] + min(cost above, cost left)`: overlapping subproblems with a clear order, O(rows × cols). Dijkstra is correct but heavier than needed when moves only go one way. BFS ignores the tolls, and the greedy step can walk into an expensive corridor.',
    },
    drill: {
      prompt: 'Export `minPathCost(grid)`. `grid` is a non-ragged 2D array of non-negative tolls. Moving only right or down from the top-left cell to the bottom-right cell, return the smallest sum of tolls on the path (both end cells included). An empty grid returns 0.',
      fn: 'minPathCost', params: 'grid', sol: solC3,
      cases: casesFrom(solC3, 'minPathCost', [[[[1, 3, 1], [1, 5, 1], [4, 2, 1]]], [[[5]]], [[]], [[[1, 2, 3]]], [[[1], [2], [3]]], [[[1, 9, 1, 1], [1, 1, 1, 9], [9, 9, 1, 1]]], [[[1, 2, 5], [3, 2, 1]]]]),
      hints: ['Define `cost[r][c]` as the cheapest way to reach that cell.', 'One row of the table is enough if you fill it left to right.'],
      why: 'The recurrence takes the cheaper of the two ways in. The first case (answer 7) is the classic counterexample for "step to the cheaper neighbour"; single rows and columns check the edges, where only one way in exists.',
    },
  }),
]);

// ---------------------------------------------------------------- Set D

const setD = lesson('set-d', 'Mixed Set D', intro('D'), [
  ...problem({
    id: 'd1', name: 'Friend groups', idea: 'graphs-grids/dfs-components', corePick: true, coreCode: true,
    pick: {
      prompt: 'People are numbered `0..n-1`. Given a list of friendships (pairs), return how many separate friend groups there are, where friends of friends are in the same group. Which approach do you reach for first?',
      options: ['Traverse from each person not yet visited', 'Sort people by their friend count', 'Topological order of the friendships', 'A sliding window over the pairs'],
      answer: 0,
      hints: ['A group is everything reachable from one person.'],
      explanation: 'Build an adjacency list, then start a DFS or BFS from every person not yet visited; each start is a new group. O(n + e). Friendships are undirected, so there is no dependency order to sort, and counting friends says nothing about who is connected to whom.',
    },
    drill: {
      prompt: 'Export `countGroups(n, friendships)`. People are `0..n-1`; each friendship is a pair `[a, b]` (undirected, and a pair may repeat or name the same person twice). Return the number of friend groups.',
      fn: 'countGroups', params: 'n, friendships', sol: solD1,
      cases: casesFrom(solD1, 'countGroups', [[5, [[0, 1], [1, 2], [3, 4]]], [3, []], [0, []], [4, [[0, 1], [2, 3], [1, 2]]], [6, [[0, 5], [1, 4], [2, 2]]], [3, [[0, 1], [1, 0]]]]),
      hints: ['Store both directions of each friendship.', 'Mark people as visited when you push them, and count how many traversals you start.'],
      why: 'Everyone without friends is a group of one, so `countGroups(3, [])` is 3. `[2, 2]` and the repeated pair check that self-loops and duplicates do not break the visited bookkeeping.',
    },
  }),
  ...problem({
    id: 'd2', name: 'Template blocks', idea: 'windows-stacks/stack-for-nesting', coreCode: true,
    pick: {
      prompt: 'A template uses blocks like `{{#if}}...{{/if}}` and `{{#each}}...{{/each}}`, which may nest. Decide whether every block is closed, by the matching tag, in the right order. Which approach do you reach for first?',
      options: ['Count opens and closes, and compare the totals', 'A stack of the open block names', 'Two pointers from both ends', 'A hash map of counts per tag name'],
      answer: 1,
      hints: ['Which open block must the next closing tag match?'],
      explanation: 'The next closing tag must match the most recently opened block: last in, first out, a stack. Counts (overall or per tag) accept `{{#each}}{{#if}}{{/each}}{{/if}}`, where the totals balance but the nesting crosses.',
    },
    drill: {
      prompt: 'Export `tagsBalanced(template)`. Block tags look like `{{#name}}` (open) and `{{/name}}` (close), where `name` is letters, digits or underscores; any other text is ignored. Return `true` if every block is closed by a tag with the same name, and blocks nest without crossing.',
      fn: 'tagsBalanced', params: 'template', sol: solD2,
      cases: casesFrom(solD2, 'tagsBalanced', [['{{#if}}hi{{/if}}'], ['{{#each}}{{#if}}x{{/each}}{{/if}}'], ['plain text'], ['{{/if}}'], ['{{#if}}{{#if}}{{/if}}'], ['{{#each}}{{#if}}a{{/if}}{{#if}}b{{/if}}{{/each}}'], [''], ['{{name}} and {{#if}}{{/if}}']]),
      hints: ['Push the name on an open tag; on a close tag, pop and compare.', 'At the end, anything still open is an error.'],
      why: 'The crossed case and the unclosed `{{#if}}{{#if}}{{/if}}` are the two failures counting misses. `{{name}}` is a plain variable, not a block, so it is ignored.',
    },
  }),
  ...problem({
    id: 'd3', name: 'Ad slots', idea: 'heaps-dp/greedy-needs-an-argument',
    pick: {
      prompt: 'Each ad slot is `[start, end, revenue]`. Choose slots that do not overlap (one may start when another ends) to **maximise total revenue**. Which approach do you reach for first?',
      options: ['Greedy: always take the highest revenue', 'Greedy: take the slot that ends first', 'DP over slots sorted by end time', 'Binary search on the total revenue'],
      answer: 2,
      hints: ['Try both greedy rules on `[1,4,5], [3,6,20], [5,8,5]`.'],
      explanation: 'Neither greedy is safe. "Ends first" picks `[1,4]` and `[5,8]` for 10 and misses the single slot worth 20; "highest revenue" fails on one big slot that blocks four smaller ones worth more together. Without an argument that the local choice is safe, define a DP state: the best revenue using the first i slots by end time, which either skips slot i or takes it plus the best of the slots that end before it starts.',
    },
  }),
  retrieve(`${IC}/heaps-dp/greedy-needs-an-argument`, explain({
    slug: 'narrate-d3',
    title: 'Say why greedy is not enough for D3',
    prompt: 'Before coding D3, write in 3–4 sentences what you would say aloud: a counterexample to a greedy rule, the DP state and its recurrence, and the cost.',
    solution: '"Take the slot that ends first" fails on [1,4,5], [3,6,20], [5,8,5]: it earns 10 where 20 is possible. So I sort by end time and let best[i] be the most revenue from the first i slots: skip slot i, or take it plus best[j] for the slots ending by its start. O(n²) as written.',
    rubric: [
      { id: 'counterexample', label: 'Gives a concrete input where a greedy rule returns the wrong total.' },
      { id: 'state', label: 'Defines the DP state and the skip-or-take recurrence.' },
      { id: 'why-dp', label: 'Says why: without a proof that the local choice is safe, the DP considers both options.' },
    ],
    hints: ['A counterexample of three slots is enough.'],
    explanation: 'A counterexample is the fastest way to reject a greedy idea in an interview, and the skip-or-take recurrence is the general shape of interval DP. Saying both earns more credit than a silent correct answer.',
  })),
  retrieve(`${IC}/heaps-dp/greedy-needs-an-argument`, drill({
    slug: 'problem-d3', title: 'Problem D3: Ad slots', skills: ['problem-solving'],
    prompt: 'Export `maxRevenue(slots)`. Each slot is `[start, end, revenue]` with `start < end` and a positive revenue. Two chosen slots must not overlap; a slot may start exactly when another ends. Return the largest total revenue (0 for no slots). Do not modify the input.',
    fn: 'maxRevenue', params: 'slots', sol: solD3,
    cases: casesFrom(solD3, 'maxRevenue', [[[[1, 3, 50], [2, 5, 20], [4, 6, 70], [6, 7, 60]]], [[[1, 10, 100], [1, 2, 30], [2, 3, 30], [3, 4, 30], [4, 5, 30]]], [[]], [[[0, 5, 10]]], [[[1, 4, 5], [3, 6, 20], [5, 8, 5]]], [[[6, 9, 5], [1, 3, 4], [3, 6, 4]]]]),
    hints: ['Sort by end time.', '`best[i] = max(best[i - 1], revenue_i + best[j])`, where the first j slots end by slot i\'s start.'],
    why: 'The second case beats "highest revenue first" (four 30s beat one 100) and the fifth beats "ends first" (20 beats 5 + 5). The last case is unsorted and chains three slots end to start, which checks both the sort and the "may start when another ends" rule.',
  })),
]);

export default module_('mixed-set', 'Timed Mixed Set', [setA, setB, setC, setD]);
