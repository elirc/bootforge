import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested } from './_kit.mjs';

const C = 'interview-coding/heaps-dp';

// ---------------------------------------------------------------- Lesson 1

const heaps = lesson('heaps', 'Heaps and Top-K', `
## The structure for "the best one so far"

A **heap** keeps the smallest (min-heap) or largest (max-heap) item at the top. \`peek\` is O(1), and \`push\` and \`pop\` are O(log n). JavaScript has no built-in heap, so interviewers often expect you to write one, or at least describe it.

A heap is a complete binary tree stored in an array with no pointers:

- the children of index \`i\` are \`2i + 1\` and \`2i + 2\`;
- the parent of \`i\` is \`Math.floor((i - 1) / 2)\`.

**Push** appends at the end and *sifts up*: swap with the parent while the new item is smaller. **Pop** takes the root, moves the last item to the root, and *sifts down*: swap with the **smaller** child while that child is smaller.

Signals: "k largest / k smallest / k closest", "kth largest", "repeatedly take the best remaining", "merge sorted streams", "running median", "schedule by earliest finish".

### Worked example: kth largest with a size-k min-heap

*Return the kth largest number in an unsorted array.*

- **Brute force:** "Sort descending and take index k − 1: O(n log n)."
- **Optimize:** "Keep a min-heap of the k largest seen so far. Its top is the smallest of those k, which is exactly the kth largest. When the heap grows past k, pop the smallest."

\`\`\`js
function kthLargest(nums, k) {
  const heap = createHeap((a, b) => a - b); // min-heap
  for (const x of nums) {
    heap.push(x);
    if (heap.size() > k) heap.pop(); // drop the smallest
  }
  return heap.peek();
}
\`\`\`

For \`[3, 2, 1, 5, 6, 4]\` and k = 2, the heap ends holding \`{5, 6}\`, so the answer is 5. The cost is O(n log k), and the memory is O(k), which matters when the input is a stream too large to sort.

### Common mistakes

- Using a max-heap of everything for "k largest". It works, but costs O(n) memory instead of O(k).
- In sift-down, comparing with the left child only, or comparing the right child with the left child instead of with the current smallest.
- Calling \`array.sort()\` after every insert and calling it a heap: that is O(n log n) per insert.
- Forgetting that \`pop\` on an empty heap needs a defined result.
`, [
  quiz({
    slug: 'quiz-heap-costs',
    prompt: 'What are the costs of the main heap operations?',
    options: ['peek O(log n), push O(log n), pop O(log n)', 'peek O(1), push O(1), pop O(log n)', 'peek O(1), push O(log n), pop O(log n)', 'peek O(1), push O(n), pop O(n)'],
    answer: 2,
    hints: ['Sifting moves along one root-to-leaf path.'],
    explanation: 'The best item is always at index 0, so peeking is constant time. Push and pop each move one item along a single path of a balanced tree, which is O(log n) long.',
  }),
  outputEx({
    slug: 'output-heap-indices',
    prompt: 'A heap lives in an array. Predict the output of the index arithmetic.',
    code: code`
      const heap = [2, 5, 3, 9, 6, 4];
      const parent = (i) => Math.floor((i - 1) / 2);
      const kids = (i) => [2 * i + 1, 2 * i + 2].filter((j) => j < heap.length);
      console.log(kids(0).map((j) => heap[j]).join(','));
      console.log(kids(2).map((j) => heap[j]).join(','));
      console.log(heap[parent(4)], heap[parent(5)]);
      console.log(heap.every((v, i) => i === 0 || heap[parent(i)] <= v));`,
    hints: ['Index 2 has children 5 and 6, but index 6 does not exist.'],
    explanation: 'The root\'s children are indices 1 and 2 (values 5, 3). Index 2 has only child 5 (value 4). The parent of 4 is 1 (value 5) and the parent of 5 is 2 (value 3). Every parent is ≤ its children, so this array is a valid min-heap.',
  }),
  stepsEx({
    slug: 'worked-k-closest',
    title: 'Narrating "k closest points to the origin"',
    prompt: 'Problem: given points `[x, y]`, return the `k` closest to `(0, 0)`.',
    steps: [
      { text: '**Clarify.** "Distance is Euclidean. Ties can be broken any way unless you have a preference. k is at most the number of points." **Brute force:** "Sort all points by distance and take k: O(n log n)."',
        question: 'Do you need the actual square root to compare distances?', options: ['Yes, or points with equal squares would tie', 'No, comparing x² + y² gives the same order', 'Only when some coordinates are negative'], answer: 1 },
      { text: 'Squared distance preserves order and avoids floating-point roots. **Optimize:** "With n large and k small, keep only k candidates."',
        question: 'Which heap keeps the k closest points efficiently?', options: ['A min-heap of all points, then pop k times', 'A size-k max-heap by distance', 'A max-heap of all points, then pop n − k times'], answer: 1 },
      { text: 'A **max**-heap of size k has the farthest of the current candidates on top. A closer point pushes in and the farthest is popped. Cost O(n log k).',
        question: 'For `[[3, 3], [5, -1], [-2, 4]]` with k = 2, which point is dropped?', options: ['[5, -1] (distance² 26)', '[3, 3] (distance² 18)', '[-2, 4] (distance² 20)'], answer: 0 },
      { text: '**Test.** Squared distances 18, 26, 20: keep `[3, 3]` and `[-2, 4]`.\n\n```js\nfunction kClosest(points, k) {\n  const d = ([x, y]) => x * x + y * y;\n  const heap = createHeap((a, b) => d(b) - d(a)); // max-heap by distance\n  for (const p of points) {\n    heap.push(p);\n    if (heap.size() > k) heap.pop();\n  }\n  const out = [];\n  while (heap.size()) out.push(heap.pop());\n  return out.reverse();\n}\n```\n\n**Complexity:** O(n log k) time, O(k) space. Mention quickselect as an average O(n) alternative.' },
    ],
    hints: ['To keep the k smallest, the heap top should be the worst of the kept items.'],
    explanation: 'The counterintuitive part is the heap direction: to keep the k smallest distances you use a max-heap, so the worst kept candidate is always the one you can evict. Squared distances avoid needless square roots.',
    skills: ['problem-solving'],
  }),
  tested({
    slug: 'create-heap', title: 'Build a binary heap',
    prompt: [
      'Export `createHeap(compare)`. `compare(a, b)` returns a negative number when `a` should come out **before** `b` (like a sort comparator). Return an object with:',
      '- `push(item)`: add an item (sift up);',
      '- `pop()`: remove and return the top item, or `undefined` if empty (sift down);',
      '- `peek()`: return the top item without removing it, or `undefined`;',
      '- `size()`: the number of items.',
      'Use an array and index arithmetic, not `sort`.',
    ].join('\n'),
    fn: 'createHeap', params: 'compare',
    sol: code`
      export function createHeap(compare) {
        const a = [];
        const swap = (i, j) => { [a[i], a[j]] = [a[j], a[i]]; };
        return {
          size: () => a.length,
          peek: () => a[0],
          push(item) {
            a.push(item);
            let i = a.length - 1;
            while (i > 0) {
              const p = Math.floor((i - 1) / 2);
              if (compare(a[i], a[p]) >= 0) break;
              swap(i, p);
              i = p;
            }
          },
          pop() {
            if (a.length === 0) return undefined;
            const top = a[0];
            const last = a.pop();
            if (a.length) {
              a[0] = last;
              let i = 0;
              while (true) {
                const l = 2 * i + 1, r = 2 * i + 2;
                let best = i;
                if (l < a.length && compare(a[l], a[best]) < 0) best = l;
                if (r < a.length && compare(a[r], a[best]) < 0) best = r;
                if (best === i) break;
                swap(i, best);
                i = best;
              }
            }
            return top;
          },
        };
      }`,
    tests: [
      ['min-heap pops in ascending order', `const h = mod.createHeap((a, b) => a - b); for (const x of [5, 3, 8, 1, 9, 2, 7]) h.push(x); assert.equal(h.size(), 7); assert.equal(h.peek(), 1); const out = []; while (h.size()) out.push(h.pop()); assert.deepStrictEqual(out, [1, 2, 3, 5, 7, 8, 9]);`],
      ['max-heap with a reversed comparator', `const h = mod.createHeap((a, b) => b - a); for (const x of [4, 10, 1, 10, 6]) h.push(x); const out = []; while (h.size()) out.push(h.pop()); assert.deepStrictEqual(out, [10, 10, 6, 4, 1]);`],
      ['empty heap', `const h = mod.createHeap((a, b) => a - b); assert.equal(h.size(), 0); assert.equal(h.peek(), undefined); assert.equal(h.pop(), undefined);`],
      ['objects by a key, interleaved pushes and pops', `const h = mod.createHeap((a, b) => a.t - b.t); h.push({ t: 5, id: 'e' }); h.push({ t: 2, id: 'b' }); assert.equal(h.pop().id, 'b'); h.push({ t: 1, id: 'a' }); h.push({ t: 9, id: 'z' }); h.push({ t: 3, id: 'c' }); assert.deepStrictEqual([h.pop().id, h.pop().id, h.pop().id, h.pop().id], ['a', 'c', 'e', 'z']); assert.equal(h.size(), 0);`],
      ['many random-order values', `const h = mod.createHeap((a, b) => a - b); const vals = []; for (let i = 0; i < 200; i++) vals.push((i * 37) % 101); for (const v of vals) h.push(v); const out = []; while (h.size()) out.push(h.pop()); assert.deepStrictEqual(out, [...vals].sort((a, b) => a - b));`],
    ],
    hints: ['Push: append, then swap with the parent while the comparator says the child comes first.', 'Pop: save the root, move the last item to index 0, then swap with the better child until neither child is better.'],
    why: 'Taking a comparator makes one implementation serve as a min-heap, a max-heap, or a priority queue of objects. Sift-down must compare both children against the current best, not against each other only, or the heap order breaks.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'kth-largest', title: 'Kth largest element',
    prompt: 'Export `kthLargest(nums, k)`. Return the k-th largest value (counting duplicates; k = 1 is the maximum). Aim for O(n log k) with a size-k min-heap (write a small one inside your solution).',
    fn: 'kthLargest', params: 'nums, k',
    sol: code`
      function minHeap() {
        const a = [];
        return {
          size: () => a.length,
          peek: () => a[0],
          push(x) {
            a.push(x);
            for (let i = a.length - 1; i > 0;) {
              const p = (i - 1) >> 1;
              if (a[p] <= a[i]) break;
              [a[p], a[i]] = [a[i], a[p]];
              i = p;
            }
          },
          pop() {
            const top = a[0], last = a.pop();
            if (a.length) {
              a[0] = last;
              for (let i = 0; ;) {
                const l = 2 * i + 1, r = l + 1;
                let m = i;
                if (l < a.length && a[l] < a[m]) m = l;
                if (r < a.length && a[r] < a[m]) m = r;
                if (m === i) break;
                [a[m], a[i]] = [a[i], a[m]];
                i = m;
              }
            }
            return top;
          },
        };
      }
      export function kthLargest(nums, k) {
        const heap = minHeap();
        for (const x of nums) {
          heap.push(x);
          if (heap.size() > k) heap.pop();
        }
        return heap.peek();
      }`,
    cases: [
      [[[3, 2, 1, 5, 6, 4], 2], 5],
      [[[3, 2, 3, 1, 2, 4, 5, 5, 6], 4], 4],
      [[[7], 1], 7],
      [[[-1, -5, -3], 3], -5],
      [[[2, 2, 2], 2], 2],
    ],
    hints: ['Keep at most k items: push each number, pop when the heap grows past k.', 'The top of a min-heap of the k largest is the kth largest.'],
    why: 'The heap always holds the k largest values seen so far, and its minimum is the kth largest. Each number costs O(log k), so the total is O(n log k) with O(k) memory, better than sorting when k is small or the input is a stream.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'k-closest', title: 'K closest points',
    prompt: 'Export `kClosest(points, k)`. Return the `k` points closest to `(0, 0)`, ordered from closest to farthest. Break distance ties by smaller `x`, then smaller `y`.',
    fn: 'kClosest', params: 'points, k',
    sol: code`
      export function kClosest(points, k) {
        const d = ([x, y]) => x * x + y * y;
        return [...points]
          .sort((p, q) => d(p) - d(q) || p[0] - q[0] || p[1] - q[1])
          .slice(0, k);
      }`,
    cases: [
      [[[[1, 3], [-2, 2]], 1], [[-2, 2]]],
      [[[[3, 3], [5, -1], [-2, 4]], 2], [[3, 3], [-2, 4]]],
      [[[[1, 0], [0, 1], [-1, 0], [0, -1]], 3], [[-1, 0], [0, -1], [0, 1]]],
      [[[[0, 0]], 1], [[0, 0]]],
      [[[[2, 2], [1, 1], [3, 3]], 3], [[1, 1], [2, 2], [3, 3]]],
    ],
    hints: ['Compare squared distances; no square roots needed.', 'Sorting is a fine first answer. Say that a size-k max-heap gives O(n log k).'],
    why: 'The required output order and tie-break make the answer deterministic. In an interview, start with the sort (O(n log n)), then explain the size-k max-heap improvement and when it matters: many points, small k.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'last-stone', title: 'Last stone weight', difficulty: 1,
    prompt: 'Export `lastStoneWeight(stones)`. Repeatedly take the two heaviest stones `x <= y`. If equal, both are destroyed; otherwise a stone of weight `y - x` remains. Return the weight of the last stone, or 0 if none remain.',
    fn: 'lastStoneWeight', params: 'stones',
    sol: code`
      export function lastStoneWeight(stones) {
        const heap = [];
        const push = (v) => {
          heap.push(v);
          for (let i = heap.length - 1; i > 0;) {
            const p = (i - 1) >> 1;
            if (heap[p] >= heap[i]) break;
            [heap[p], heap[i]] = [heap[i], heap[p]];
            i = p;
          }
        };
        const pop = () => {
          const top = heap[0], last = heap.pop();
          if (heap.length) {
            heap[0] = last;
            for (let i = 0; ;) {
              const l = 2 * i + 1, r = l + 1;
              let m = i;
              if (l < heap.length && heap[l] > heap[m]) m = l;
              if (r < heap.length && heap[r] > heap[m]) m = r;
              if (m === i) break;
              [heap[m], heap[i]] = [heap[i], heap[m]];
              i = m;
            }
          }
          return top;
        };
        for (const s of stones) push(s);
        while (heap.length > 1) {
          const y = pop(), x = pop();
          if (y !== x) push(y - x);
        }
        return heap.length ? heap[0] : 0;
      }`,
    cases: [
      [[[2, 7, 4, 1, 8, 1]], 1],
      [[[1]], 1],
      [[[3, 3]], 0],
      [[[]], 0],
      [[[10, 4, 2, 10]], 2],
    ],
    hints: ['"Repeatedly take the largest" is the heap signal.', 'A max-heap: pop two, push the difference if it is not zero.'],
    why: 'Each round needs the two largest current values, and the result goes back into the pool. A max-heap makes each round O(log n); re-sorting every round would cost O(n log n) per round.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'least-interval', title: 'Task scheduler',
    prompt: 'Export `leastInterval(tasks, n)`. `tasks` is an array of letters; each takes one time unit. The same letter must be at least `n` units apart (idle units are allowed). Return the fewest total units to finish every task.',
    fn: 'leastInterval', params: 'tasks, n',
    sol: code`
      export function leastInterval(tasks, n) {
        const counts = {};
        for (const t of tasks) counts[t] = (counts[t] ?? 0) + 1;
        const values = Object.values(counts);
        if (!values.length) return 0;
        const maxCount = Math.max(...values);
        const tied = values.filter((c) => c === maxCount).length;
        return Math.max(tasks.length, (maxCount - 1) * (n + 1) + tied);
      }`,
    cases: [
      [[['A', 'A', 'A', 'B', 'B', 'B'], 2], 8],
      [[['A', 'C', 'A', 'B', 'D', 'B'], 1], 6],
      [[['A', 'A', 'A', 'B', 'B', 'B'], 3], 10],
      [[['A', 'A', 'A', 'A', 'A', 'A', 'B', 'C', 'D', 'E', 'F', 'G'], 2], 16],
      [[[], 2], 0],
      [[['A', 'B', 'C'], 0], 3],
    ],
    hints: ['The most frequent task sets the skeleton: `maxCount - 1` gaps of length `n + 1`.', 'Tasks tied for the maximum each add one slot at the end. The answer can never be less than the number of tasks.'],
    why: 'A max-heap simulation (always run the most frequent available task) works, and is a good first answer. Reasoning about the most frequent task gives a closed form: its copies need `(maxCount - 1) * (n + 1) + tied` slots, and when there are enough other tasks to fill every gap, the answer is just the task count.',
    skills: ['problem-solving'],
  }),
  tested({
    slug: 'reorganize-string', title: 'No two neighbours alike',
    prompt: 'Export `reorganizeString(s)`. Rearrange the letters of `s` so that no two adjacent characters are equal, and return any such arrangement. Return `""` if it is impossible.',
    fn: 'reorganizeString', params: 's',
    sol: code`
      export function reorganizeString(s) {
        const counts = {};
        for (const c of s) counts[c] = (counts[c] ?? 0) + 1;
        const letters = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
        if (letters.length && counts[letters[0]] > Math.ceil(s.length / 2)) return '';
        const out = new Array(s.length);
        let i = 0;
        for (const c of letters) {
          for (let k = 0; k < counts[c]; k++) {
            if (i >= s.length) i = 1;
            out[i] = c;
            i += 2;
          }
        }
        return out.join('');
      }`,
    pre: `const check = (input, out) => {
  assert.equal(typeof out, 'string');
  assert.equal(out.length, input.length, 'use every letter exactly once');
  assert.equal([...out].sort().join(''), [...input].sort().join(''), 'use exactly the input letters');
  for (let i = 1; i < out.length; i++) assert.notEqual(out[i], out[i - 1], 'adjacent letters must differ in ' + out);
};`,
    tests: [
      ['simple case', `check('aab', mod.reorganizeString('aab'));`],
      ['impossible returns empty', `assert.equal(mod.reorganizeString('aaab'), ''); assert.equal(mod.reorganizeString('aa'), '');`],
      ['several letters', `check('aaabbc', mod.reorganizeString('aaabbc')); check('vvvlo', mod.reorganizeString('vvvlo'));`],
      ['edge sizes', `assert.equal(mod.reorganizeString(''), ''); assert.equal(mod.reorganizeString('z'), 'z'); check('abab', mod.reorganizeString('abab'));`],
      ['exactly half plus one', `check('aaabb', mod.reorganizeString('aaabb'));`],
    ],
    hints: ['It is impossible exactly when one letter appears more than `ceil(n / 2)` times.', 'Greedy with a max-heap: place the most frequent letter that differs from the last one. Or fill even indices first, most frequent letter first, then odd indices.'],
    why: 'The feasibility check comes from counting: the most common letter needs a different letter between each of its copies. The even-then-odd fill places the most frequent letter at positions 0, 2, 4, ..., so its copies are never adjacent, and every other letter fills the remaining gaps.',
    skills: ['problem-solving'],
  }),
  tested({
    slug: 'kth-largest-stream', title: 'Kth largest in a stream',
    prompt: 'Export `createKthLargest(k, nums)`. It returns an object with `add(val)`, which adds `val` to the stream and returns the current k-th largest value. `nums` is the initial stream. Every `add` call happens when at least `k` values exist after adding.',
    fn: 'createKthLargest', params: 'k, nums',
    sol: code`
      export function createKthLargest(k, nums) {
        const a = [];
        const push = (x) => {
          a.push(x);
          for (let i = a.length - 1; i > 0;) {
            const p = (i - 1) >> 1;
            if (a[p] <= a[i]) break;
            [a[p], a[i]] = [a[i], a[p]];
            i = p;
          }
        };
        const pop = () => {
          const last = a.pop();
          if (a.length) {
            a[0] = last;
            for (let i = 0; ;) {
              const l = 2 * i + 1, r = l + 1;
              let m = i;
              if (l < a.length && a[l] < a[m]) m = l;
              if (r < a.length && a[r] < a[m]) m = r;
              if (m === i) break;
              [a[m], a[i]] = [a[i], a[m]];
              i = m;
            }
          }
        };
        const add = (x) => { push(x); if (a.length > k) pop(); return a[0]; };
        for (const x of nums) add(x);
        return { add };
      }`,
    tests: [
      ['the classic sequence', `const s = mod.createKthLargest(3, [4, 5, 8, 2]); assert.deepStrictEqual([s.add(3), s.add(5), s.add(10), s.add(9), s.add(4)], [4, 5, 5, 8, 8]);`],
      ['starting short of k', `const s = mod.createKthLargest(2, [0]); assert.deepStrictEqual([s.add(-1), s.add(1), s.add(-2), s.add(-4), s.add(3)], [-1, 0, 0, 0, 1]);`],
      ['k of 1 is the running maximum', `const s = mod.createKthLargest(1, []); assert.deepStrictEqual([s.add(5), s.add(2), s.add(9), s.add(9)], [5, 5, 9, 9]);`],
      ['independent instances', `const a = mod.createKthLargest(1, [1]); const b = mod.createKthLargest(1, [100]); assert.equal(a.add(2), 2); assert.equal(b.add(3), 100);`],
    ],
    hints: ['Keep a min-heap of at most k values.', 'After each add, the heap top is the answer.'],
    why: 'A stream rules out sorting everything on every call. A size-k min-heap answers each `add` in O(log k), and its top is always the k-th largest so far. Keeping the heap inside a closure makes each instance independent.',
    skills: ['problem-solving', 'closures'],
    reviewOf: `${C}/heaps/median-finder`,
  }),
  parsonsEx({
    slug: 'parsons-sift-up', title: 'Sift up after a push',
    prompt: 'Arrange the lines into `push(heap, item)` for a min-heap stored in an array.',
    lines: [
      'function push(heap, item) {',
      '  heap.push(item);',
      '  let i = heap.length - 1;',
      '  while (i > 0) {',
      '    const p = Math.floor((i - 1) / 2);',
      '    if (heap[p] <= heap[i]) break;',
      '    [heap[p], heap[i]] = [heap[i], heap[p]];',
      '    i = p;',
      '  }',
      '}',
    ],
    distractors: ['    const p = Math.floor(i / 2);'],
    hints: ['With 0-based indices, the children of p are 2p + 1 and 2p + 2.'],
    explanation: 'The new item starts at the end and swaps upward while its parent is larger. With 0-based indexing the parent is `Math.floor((i - 1) / 2)`. The distractor uses the 1-based formula, which picks the wrong parent for every even index, such as index 2.',
  }),
  spotEx({
    slug: 'spot-sift-down', title: 'Out of order after a pop',
    prompt: 'Popping every item from the min-heap `[1, 10, 20, 50, 40, 26, 25]` with this `pop` gives `1 10 20 26 25 40 50`: 26 comes out before 25. Click the line that causes it.',
    code: code`
      function pop(heap) {
        const top = heap[0];
        const last = heap.pop();
        if (heap.length) {
          heap[0] = last;
          let i = 0;
          while (true) {
            const l = 2 * i + 1, r = 2 * i + 2;
            let smallest = i;
            if (l < heap.length && heap[l] < heap[smallest]) smallest = l;
            if (r < heap.length && heap[r] < heap[l]) smallest = r;
            if (smallest === i) break;
            [heap[i], heap[smallest]] = [heap[smallest], heap[i]];
            i = smallest;
          }
        }
        return top;
      }`,
    bugLines: [11],
    hints: ['Line 11 should ask "is the right child smaller than the best so far?"'],
    explanation: 'Line 11 compares the right child with the left child instead of with `heap[smallest]`. When both children are larger than the sinking item but the right is smaller than the left, it swaps anyway and pushes a larger value above a smaller one. The fix is `heap[r] < heap[smallest]`.',
    skills: ['debugging', 'problem-solving'],
  }),
  fillEx({
    slug: 'fill-heap-indices', title: 'Heap index arithmetic',
    prompt: 'Complete the index helpers for a 0-based array heap.',
    template: 'const left = (i) => 2 * i + ___;\nconst right = (i) => 2 * i + ___;\nconst parent = (i) => Math.floor((i - ___) / 2);',
    blanks: [['1'], ['2'], ['1']],
    hints: ['The root is index 0 and its children are 1 and 2.'],
    explanation: 'With the root at 0, node i\'s children are 2i + 1 and 2i + 2, and the parent formula inverts both: `Math.floor((i - 1) / 2)` maps 1 and 2 back to 0.',
  }),
  tested({
    slug: 'median-finder', title: 'Challenge: running median', difficulty: 3,
    prompt: [
      'Export `createMedianFinder()`. It returns `{ add(num), median() }`. `median()` returns the median of all numbers added so far (the average of the two middle values for an even count), or `null` if nothing has been added.',
      'Aim for O(log n) per `add` and O(1) per `median`, using two heaps you write yourself.',
    ].join('\n\n'),
    fn: 'createMedianFinder', params: '',
    sol: code`
      function heap(before) {
        const a = [];
        return {
          size: () => a.length,
          peek: () => a[0],
          push(x) {
            a.push(x);
            for (let i = a.length - 1; i > 0;) {
              const p = (i - 1) >> 1;
              if (!before(a[i], a[p])) break;
              [a[p], a[i]] = [a[i], a[p]];
              i = p;
            }
          },
          pop() {
            const top = a[0], last = a.pop();
            if (a.length) {
              a[0] = last;
              for (let i = 0; ;) {
                const l = 2 * i + 1, r = l + 1;
                let m = i;
                if (l < a.length && before(a[l], a[m])) m = l;
                if (r < a.length && before(a[r], a[m])) m = r;
                if (m === i) break;
                [a[m], a[i]] = [a[i], a[m]];
                i = m;
              }
            }
            return top;
          },
        };
      }
      export function createMedianFinder() {
        const low = heap((x, y) => x > y);  // max-heap: smaller half
        const high = heap((x, y) => x < y); // min-heap: larger half
        return {
          add(num) {
            low.push(num);
            high.push(low.pop());
            if (high.size() > low.size()) low.push(high.pop());
          },
          median() {
            if (low.size() === 0) return null;
            return low.size() > high.size() ? low.peek() : (low.peek() + high.peek()) / 2;
          },
        };
      }`,
    tests: [
      ['the classic sequence', `const m = mod.createMedianFinder(); assert.equal(m.median(), null); m.add(1); m.add(2); assert.equal(m.median(), 1.5); m.add(3); assert.equal(m.median(), 2);`],
      ['unsorted input with negatives', `const m = mod.createMedianFinder(); const seen = []; for (const x of [5, -3, 10, 0, 7, 7]) { m.add(x); seen.push(m.median()); } assert.deepStrictEqual(seen, [5, 1, 5, 2.5, 5, 6]);`],
      ['duplicates', `const m = mod.createMedianFinder(); for (const x of [4, 4, 4, 4]) m.add(x); assert.equal(m.median(), 4);`],
      ['matches a sorted reference on a long stream', `const m = mod.createMedianFinder(); const vals = []; for (let i = 0; i < 300; i++) { const v = (i * 7919) % 1009 - 500; vals.push(v); m.add(v); if (i % 37 === 0) { const s = [...vals].sort((a, b) => a - b); const n = s.length; const want = n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; assert.equal(m.median(), want); } }`],
      ['independent instances', `const a = mod.createMedianFinder(); const b = mod.createMedianFinder(); a.add(1); b.add(100); assert.equal(a.median(), 1); assert.equal(b.median(), 100);`],
    ],
    hints: ['Split the numbers into a smaller half and a larger half.', 'Keep the smaller half in a max-heap and the larger half in a min-heap, with sizes equal or the smaller half one bigger.', 'To add: push into the smaller half, move its max to the larger half, then move the larger half\'s min back if it got bigger.'],
    why: 'The median only depends on the middle of the sorted order, and the tops of the two heaps are exactly the middle values. The push-then-rebalance routine keeps every number in the low half ≤ every number in the high half and the sizes balanced, in O(log n) per add. Sorting on each call would be O(n log n).',
    skills: ['problem-solving'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const dp = lesson('dp-basics', 'Dynamic Programming Basics', `
## Remember answers to smaller questions

Dynamic programming (DP) applies when a problem breaks into **overlapping subproblems** (the same smaller question is asked many times) with **optimal substructure** (the best answer is built from best answers to smaller questions). Signals: "number of ways", "minimum cost", "maximum value", "can you reach / form", "longest subsequence".

The interview narration has a reliable shape:

1. **Define the state** in words: "\`dp[i]\` is the best answer for the first i items."
2. **Write the recurrence**: how \`dp[i]\` comes from smaller states.
3. **Base cases**: the smallest states you know directly.
4. **Order**: compute states so every dependency is ready (top-down with memoization, or bottom-up with a table).
5. **Optimize space** if each state only looks back a fixed distance.

### Worked example: house robber

*Houses hold amounts of money. You cannot rob two adjacent houses. Maximize the total.*

- **Brute force:** "Try every subset with no two adjacent: exponential."
- **State:** "\`best(i)\` is the most money from houses 0..i."
- **Recurrence:** "Either skip house i, giving \`best(i - 1)\`, or rob it, giving \`nums[i] + best(i - 2)\`. Take the larger."
- **Space:** each state needs only the previous two, so two variables suffice.

\`\`\`js
function rob(nums) {
  let prev2 = 0; // best up to i - 2
  let prev1 = 0; // best up to i - 1
  for (const x of nums) {
    const cur = Math.max(prev1, prev2 + x);
    prev2 = prev1;
    prev1 = cur;
  }
  return prev1;
}
\`\`\`

Trace \`[2, 7, 9, 3, 1]\`: the running bests are 2, 7, 11, 11, 12. Answer 12 (houses 2, 9, 1). O(n) time, O(1) space.

### Common mistakes

- Starting to code before stating what \`dp[i]\` means. Most DP bugs are a fuzzy state.
- Wrong base cases, such as \`dp[0] = 0\` for "number of ways to make 0", which should be 1 (the empty way).
- Loop order that counts the same combination several times (coin-change ways: coins in the outer loop for combinations).
- Leaving \`Infinity\` in the answer instead of mapping "impossible" to the required value, like -1.
`, [
  quiz({
    slug: 'quiz-dp-signal',
    prompt: 'Which pair of properties tells you dynamic programming will help?',
    options: ['A sorted input and a target sum to reach with two values', 'Overlapping subproblems and optimal substructure', 'A weighted graph with a cycle and a single source', 'Unique values and a fixed window size over the array'],
    answer: 1,
    hints: ['Why would remembering answers save time?'],
    explanation: 'Memoizing only pays off when the same subproblem recurs (overlap), and combining sub-answers only works when the best answer is built from best sub-answers (optimal substructure).',
  }),
  flashcard({
    slug: 'card-top-down-bottom-up',
    front: 'What is the difference between top-down and bottom-up DP?',
    back: '**Top-down**: write the natural recursion and cache results (memoization); only needed states are computed. **Bottom-up**: fill a table from the base cases upward in dependency order; no recursion depth limits and easy space savings.',
    explanation: 'Both compute the same states. Top-down is often quicker to write in an interview; bottom-up makes the space optimization obvious.',
    skills: ['memoization'],
  }),
  stepsEx({
    slug: 'worked-coin-change',
    title: 'Narrating "fewest coins"',
    prompt: 'Problem: given coin values (unlimited supply) and an amount, return the fewest coins that sum to the amount, or -1.',
    steps: [
      { text: '**Clarify.** "Amount 0 needs 0 coins. Coins are positive. If no combination works, return -1." **Brute force:** "Recursively try every coin at every step: exponential, and it recomputes the same remaining amounts over and over."',
        question: 'What should the DP state be?', options: ['`dp[i]` = value of the ith coin in sorted order', '`dp[a]` = fewest coins to make amount a', '`dp[a]` = number of ways to make amount a'], answer: 1 },
      { text: '**State:** `dp[a]` is the fewest coins for amount `a`. **Base:** `dp[0] = 0`. Every other entry starts at `Infinity` (unknown or impossible).',
        question: 'What is the recurrence?', options: ['`dp[a] = dp[a - 1] + 1`, adding one coin at a time', '`dp[a] = min over coins c ≤ a of dp[a - c] + 1`', '`dp[a] = sum over coins c ≤ a of dp[a - c]`'], answer: 1 },
      { text: 'The last coin used is some `c`, and what remains is `a - c`, which should itself use the fewest coins. Fill `a = 1..amount` in order so `dp[a - c]` is always ready.',
        question: 'For coins `[1, 2, 5]` and amount 11, what is the answer?', options: ['3', '4', '11'], answer: 0 },
      { text: '**Test.** 11 = 5 + 5 + 1, three coins. Coins `[2]` and amount 3 leave `dp[3] = Infinity`, so return -1.\n\n```js\nfunction coinChange(coins, amount) {\n  const dp = new Array(amount + 1).fill(Infinity);\n  dp[0] = 0;\n  for (let a = 1; a <= amount; a++) {\n    for (const c of coins) {\n      if (c <= a) dp[a] = Math.min(dp[a], dp[a - c] + 1);\n    }\n  }\n  return dp[amount] === Infinity ? -1 : dp[amount];\n}\n```\n\n**Complexity:** O(amount × coins) time, O(amount) space. Mention that greedy (largest coin first) fails for coins like `[1, 3, 4]` and amount 6.' },
    ],
    hints: ['Think about the last coin you add.'],
    explanation: 'Naming the state, the base case, and the recurrence before coding is the whole DP routine. Mentioning why greedy fails shows you considered the simpler approach and know its limits.',
    skills: ['problem-solving', 'memoization'],
  }),
  drill({
    slug: 'count-ways', title: 'Ways to climb with custom steps', difficulty: 1,
    prompt: 'Export `countWays(n, steps)`. You climb `n` stairs, and each move climbs one of the amounts in `steps` (distinct positive integers). Return the number of distinct ordered sequences of moves that reach exactly `n`. `countWays(0, steps)` is 1.',
    fn: 'countWays', params: 'n, steps',
    sol: code`
      export function countWays(n, steps) {
        const ways = new Array(n + 1).fill(0);
        ways[0] = 1;
        for (let i = 1; i <= n; i++) {
          for (const s of steps) if (s <= i) ways[i] += ways[i - s];
        }
        return ways[n];
      }`,
    cases: [
      [[4, [1, 2]], 5],
      [[5, [1, 2]], 8],
      [[4, [1, 3]], 3],
      [[0, [1, 2]], 1],
      [[3, [2]], 0],
      [[10, [1, 2, 3]], 274],
    ],
    hints: ['The last move was one of the step sizes.', '`ways[i]` is the sum of `ways[i - s]` for every step size s ≤ i.'],
    why: 'Every sequence reaching stair i ends with some step s, coming from stair i − s, so the counts add. With steps `[1, 2]` this is Fibonacci; the general version shows you understand the recurrence rather than a memorized formula.',
    skills: ['problem-solving', 'memoization'],
  }),
  drill({
    slug: 'house-robber', title: 'House robber',
    prompt: 'Export `rob(nums)`. Each house holds `nums[i]` money, and you may not rob two adjacent houses. Return the maximum total. Use O(1) extra space.',
    fn: 'rob', params: 'nums',
    sol: code`
      export function rob(nums) {
        let prev2 = 0, prev1 = 0;
        for (const x of nums) {
          const cur = Math.max(prev1, prev2 + x);
          prev2 = prev1;
          prev1 = cur;
        }
        return prev1;
      }`,
    cases: [
      [[[1, 2, 3, 1]], 4],
      [[[2, 7, 9, 3, 1]], 12],
      [[[]], 0],
      [[[5]], 5],
      [[[2, 1, 1, 2]], 4],
      [[[10, 1, 1, 10, 1]], 20],
    ],
    hints: ['At each house, either skip it or rob it plus the best from two houses back.', 'Only the last two bests are needed.'],
    why: 'The recurrence `best(i) = max(best(i - 1), nums[i] + best(i - 2))` covers both choices. Because it only looks back two steps, two variables replace the table. `[2, 1, 1, 2]` shows that skipping two in a row can be best.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'coin-change', title: 'Fewest coins',
    prompt: 'Export `coinChange(coins, amount)`. With an unlimited supply of each coin value, return the fewest coins that make `amount`, or -1 if it cannot be made.',
    fn: 'coinChange', params: 'coins, amount',
    sol: code`
      export function coinChange(coins, amount) {
        const dp = new Array(amount + 1).fill(Infinity);
        dp[0] = 0;
        for (let a = 1; a <= amount; a++) {
          for (const c of coins) if (c <= a) dp[a] = Math.min(dp[a], dp[a - c] + 1);
        }
        return dp[amount] === Infinity ? -1 : dp[amount];
      }`,
    cases: [
      [[[1, 2, 5], 11], 3],
      [[[2], 3], -1],
      [[[1], 0], 0],
      [[[1, 3, 4], 6], 2],
      [[[186, 419, 83, 408], 6249], 20],
    ],
    hints: ['`dp[a]` = fewest coins for amount a, with `dp[0] = 0`.', 'Try every coin as the last one: `dp[a - c] + 1`.'],
    why: 'Each amount takes the best "last coin" option over all coins, and smaller amounts are already solved. Greedy fails on `[1, 3, 4]` for 6 (it picks 4 + 1 + 1), which is the reason DP is needed.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'coin-combinations', title: 'Ways to make change',
    prompt: 'Export `coinCombos(coins, amount)`. Return the number of **combinations** (order does not matter) of coins that sum to `amount`, with unlimited supply of each coin. `coinCombos(coins, 0)` is 1.',
    fn: 'coinCombos', params: 'coins, amount',
    sol: code`
      export function coinCombos(coins, amount) {
        const ways = new Array(amount + 1).fill(0);
        ways[0] = 1;
        for (const c of coins) {
          for (let a = c; a <= amount; a++) ways[a] += ways[a - c];
        }
        return ways[amount];
      }`,
    cases: [
      [[[1, 2, 5], 5], 4],
      [[[2], 3], 0],
      [[[10], 10], 1],
      [[[1, 2], 4], 3],
      [[[3, 5], 0], 1],
    ],
    hints: ['Put the coins in the **outer** loop so each combination is counted in one order only.'],
    why: 'Processing one coin type at a time means every combination is built in a fixed coin order, so `1 + 2 + 1` and `2 + 1 + 1` are the same count. Putting amounts in the outer loop would count ordered sequences instead.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'longest-increasing', title: 'Longest increasing subsequence',
    prompt: 'Export `lengthOfLIS(nums)`. Return the length of the longest strictly increasing subsequence (elements in order, not necessarily adjacent).',
    fn: 'lengthOfLIS', params: 'nums',
    sol: code`
      export function lengthOfLIS(nums) {
        const dp = new Array(nums.length).fill(1);
        let best = 0;
        for (let i = 0; i < nums.length; i++) {
          for (let j = 0; j < i; j++) {
            if (nums[j] < nums[i]) dp[i] = Math.max(dp[i], dp[j] + 1);
          }
          best = Math.max(best, dp[i]);
        }
        return best;
      }`,
    cases: [
      [[[10, 9, 2, 5, 3, 7, 101, 18]], 4],
      [[[0, 1, 0, 3, 2, 3]], 4],
      [[[7, 7, 7, 7]], 1],
      [[[]], 0],
      [[[4, 10, 4, 3, 8, 9]], 3],
    ],
    hints: ['`dp[i]` = length of the longest increasing subsequence that **ends** at index i.', 'Extend any earlier `j` with `nums[j] < nums[i]`.'],
    why: 'Fixing the end index makes the subproblem well defined: the best subsequence ending at i extends the best one ending at some smaller earlier value. That gives O(n²). Mention the O(n log n) "patience sorting" variant with binary search as a follow-up.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'word-break', title: 'Word break',
    prompt: 'Export `wordBreak(s, words)`. Return `true` if `s` can be split into a sequence of one or more words from the array `words` (words may be reused). An empty string returns `true`.',
    fn: 'wordBreak', params: 's, words',
    sol: code`
      export function wordBreak(s, words) {
        const dict = new Set(words);
        const ok = new Array(s.length + 1).fill(false);
        ok[0] = true;
        for (let i = 1; i <= s.length; i++) {
          for (let j = 0; j < i; j++) {
            if (ok[j] && dict.has(s.slice(j, i))) { ok[i] = true; break; }
          }
        }
        return ok[s.length];
      }`,
    cases: [
      [['leetcode', ['leet', 'code']], true],
      [['applepenapple', ['apple', 'pen']], true],
      [['catsandog', ['cats', 'dog', 'sand', 'and', 'cat']], false],
      [['', ['a']], true],
      [['aaaaaaab', ['a', 'aa', 'aaa']], false],
    ],
    hints: ['`ok[i]` = the first i characters can be split.', '`ok[i]` is true if some `ok[j]` is true and `s.slice(j, i)` is a word.'],
    why: 'Plain recursion re-solves the same suffixes many times, which explodes on inputs like `aaaaaaab`. The table records, for each prefix length, whether it can be split, so each prefix is solved once: O(n²) substring checks.',
    skills: ['problem-solving', 'memoization'],
  }),
  drill({
    slug: 'longest-common-subsequence', title: 'Longest common subsequence',
    prompt: 'Export `lcs(a, b)`. Return the length of the longest subsequence that appears in both strings (in order, not necessarily contiguous).',
    fn: 'lcs', params: 'a, b',
    sol: code`
      export function lcs(a, b) {
        const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
        for (let i = 1; i <= a.length; i++) {
          for (let j = 1; j <= b.length; j++) {
            dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
          }
        }
        return dp[a.length][b.length];
      }`,
    cases: [
      [['abcde', 'ace'], 3],
      [['abc', 'abc'], 3],
      [['abc', 'def'], 0],
      [['', 'abc'], 0],
      [['AGGTAB', 'GXTXAYB'], 4],
    ],
    hints: ['`dp[i][j]` = LCS length of the first i characters of a and the first j of b.', 'Matching last characters extend `dp[i-1][j-1]`; otherwise drop one character from either string.'],
    why: 'Two strings need a two-dimensional state. Comparing the last characters gives two cases: a match extends the diagonal, a mismatch takes the better of dropping a character from either side. O(n × m) time and space.',
    skills: ['problem-solving'],
    reviewOf: `${C}/dp-basics/edit-distance`,
  }),
  parsonsEx({
    slug: 'parsons-coin-change', title: 'Fill the fewest-coins table',
    prompt: 'Arrange the lines into `coinChange(coins, amount)`.',
    lines: [
      'function coinChange(coins, amount) {',
      '  const dp = new Array(amount + 1).fill(Infinity);',
      '  dp[0] = 0;',
      '  for (let a = 1; a <= amount; a++) {',
      '    for (const c of coins) {',
      '      if (c <= a) dp[a] = Math.min(dp[a], dp[a - c] + 1);',
      '    }',
      '  }',
      '  return dp[amount] === Infinity ? -1 : dp[amount];',
      '}',
    ],
    distractors: ['  const dp = new Array(amount + 1).fill(0);'],
    hints: ['Unknown amounts must not look like they need zero coins.'],
    explanation: 'The table starts at `Infinity` (not yet possible) with the base case `dp[0] = 0`, then fills each amount from smaller ones. Filling with 0 (the distractor) makes every `Math.min` return 0.',
  }),
  spotEx({
    slug: 'spot-coin-loop-order', title: 'Too many ways',
    prompt: '`coinCombos([1, 2], 4)` should return 3 (`1+1+1+1`, `1+1+2`, `2+2`), but it returns 5. Click the **two** lines that cause it.',
    code: code`
      function coinCombos(coins, amount) {
        const ways = new Array(amount + 1).fill(0);
        ways[0] = 1;
        for (let a = 1; a <= amount; a++) {
          for (const c of coins) {
            if (c <= a) ways[a] += ways[a - c];
          }
        }
        return ways[amount];
      }`,
    bugLines: [4, 5],
    hints: ['5 is the number of ordered sequences: 1+1+2, 1+2+1, and 2+1+1 are all counted.'],
    explanation: 'With amounts in the outer loop (line 4) and coins inside (line 5), each amount can end with any coin, so different orders are counted separately. Swapping the loops (coins outside, amounts from `c` upward inside) builds each combination in one fixed coin order.',
    skills: ['debugging', 'problem-solving'],
  }),
  fillEx({
    slug: 'fill-dp-vocab', title: 'DP vocabulary', mode: 'text',
    prompt: 'Fill in the missing words.',
    template: 'DP needs overlapping ___ and optimal substructure. Caching the results of a recursive solution is called ___. Filling a table from the base cases upward is the bottom-___ approach.',
    blanks: [['subproblems', 'sub-problems'], ['memoization', 'memoisation'], ['up']],
    hints: ['Top-down versus bottom-up.'],
    explanation: 'Overlapping subproblems are why caching helps. Memoization is the top-down form (recursion plus a cache); the bottom-up form fills a table in dependency order.',
    skills: ['memoization'],
  }),
  drill({
    slug: 'edit-distance', title: 'Challenge: edit distance', difficulty: 3,
    prompt: 'Export `minDistance(a, b)`. Return the minimum number of single-character operations (insert, delete, or replace) needed to turn string `a` into string `b`.',
    fn: 'minDistance', params: 'a, b',
    sol: code`
      export function minDistance(a, b) {
        const m = a.length, n = b.length;
        let prev = Array.from({ length: n + 1 }, (_, j) => j);
        for (let i = 1; i <= m; i++) {
          const cur = [i];
          for (let j = 1; j <= n; j++) {
            cur[j] = a[i - 1] === b[j - 1]
              ? prev[j - 1]
              : 1 + Math.min(prev[j - 1], prev[j], cur[j - 1]);
          }
          prev = cur;
        }
        return prev[n];
      }`,
    cases: [
      [['horse', 'ros'], 3],
      [['intention', 'execution'], 5],
      [['', 'abc'], 3],
      [['abc', ''], 3],
      [['same', 'same'], 0],
      [['kitten', 'sitting'], 3],
    ],
    hints: ['`dp[i][j]` = edits to turn the first i characters of a into the first j of b.', 'Base cases: turning a prefix into the empty string takes i deletions; the empty string into a prefix takes j insertions.', 'If the last characters match, take `dp[i-1][j-1]`; otherwise 1 + the min of replace `dp[i-1][j-1]`, delete `dp[i-1][j]`, insert `dp[i][j-1]`.'],
    why: 'Like LCS, the state is a pair of prefixes, and each operation corresponds to one neighbouring cell. The base row and column encode "all inserts" and "all deletes". Keeping only the previous row cuts space to O(n), a follow-up interviewers often ask for.',
    skills: ['problem-solving'],
  }),
]);

export default module_('heaps-dp', 'Heaps & Dynamic Programming', [heaps, dp]);
