import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab for Data Structures & Algorithms: the whole course reviewed through the
// teaching-method formats (recall, Parsons, fill-in, spot-the-bug, matching, worked examples).

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about data structures and algorithms. **Answer it in your head (or out loud) before you flip.**
Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got part of it wrong. The card comes back in your review queue soon.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *Why does binary search need a sorted array?*

1. Commit to an answer first, for example "because it is faster".
2. Flip: the answer is that each comparison with the middle element tells you which half **cannot** contain the target. That conclusion is only true when the array is sorted.
3. "Because it is faster" describes the result, not the reason, so press **Again**. Algorithm cards usually ask *why* a technique works. The why is what lets you spot when it does not apply.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Memorizing a complexity like "O(n log n)" without the reason behind it. Say the reason out loud too.
`, [
  flashcard({ slug: 'card-big-o-meaning', front: 'What does Big-O describe, and why does it drop constants?', back: 'How the number of basic operations **grows** as the input size n grows. Constants and lower-order terms stop mattering for large n, so `3n + 10` and `n` are both O(n).', explanation: 'Big-O compares growth shapes, not exact timings. Doubling n doubles the work of any O(n) algorithm, whatever its constant.', skills: ['big-o'] }),
  flashcard({ slug: 'card-all-pairs', front: 'How many comparisons does a loop over every distinct pair of n items make, and what is its Big-O?', back: '`n * (n - 1) / 2` comparisons, which is **O(n²)**. Doubling the input roughly quadruples the work.', explanation: 'The inner loop runs n-1, then n-2, down to 0 times. Dropping the constant 1/2 and the lower-order term leaves n².', skills: ['big-o'] }),
  flashcard({ slug: 'card-halving', front: 'A loop cuts n in half on every pass. How many passes does it make for a million items?', back: 'About 20, because it runs about `log2(n)` times. That growth is **O(log n)**.', explanation: 'Halving is why binary search and balanced trees stay fast even on huge inputs.', skills: ['big-o'] }),
  flashcard({ slug: 'card-hidden-loop', front: 'Why is `for (const x of arr) if (arr.includes(x * 2)) ...` O(n²) and not O(n)?', back: '`includes` is itself a loop over the array. A loop inside a loop is O(n²), even when one of them is hidden inside a method call.', explanation: 'Methods like `includes`, `indexOf`, and `find` scan the array. Inside another loop over the same data they multiply the work. A Set lookup is the usual fix.', skills: ['big-o'] }),
  flashcard({ slug: 'card-binary-sorted', front: 'Why does binary search require a sorted array?', back: 'Each comparison with the middle element must prove that one half **cannot** contain the target. That is only true when the array is sorted. On unsorted data it returns wrong answers with no error.', explanation: 'Linear search works on any array in O(n). Binary search trades that flexibility for O(log n).', skills: ['binary-search'] }),
  flashcard({ slug: 'card-binary-updates', front: 'In exact-match binary search with inclusive bounds, why is it `lo = mid + 1` and not `lo = mid`?', back: '`arr[mid]` was already checked, so it can be excluded. With `lo = mid`, a two-element window can stop shrinking and loop forever.', explanation: 'Every pass must shrink the window. Excluding `mid` on both sides (`mid + 1` and `mid - 1`) guarantees progress.', skills: ['binary-search'] }),
  flashcard({ slug: 'card-two-pointer-reverse', front: 'How many swaps does an in-place two-pointer reverse make on n elements, and how much extra space?', back: '`Math.floor(n / 2)` swaps and O(1) extra space. The pointers stop when they meet, so a middle element is never swapped.', explanation: 'In-place algorithms trade safety (the caller\'s array changes) for not allocating a copy.', skills: ['two-pointers'] }),
  flashcard({ slug: 'card-rotate-modulo', front: 'What should a rotation function do with `k` before rotating?', back: 'Normalize it with `k % arr.length`. Rotating by the length is a no-op, and callers will pass k larger than the array.', explanation: 'Without the modulo, `rotateRight(arr, 7)` on 5 elements misbehaves. Also guard the empty array, since `% 0` is `NaN`.', skills: ['two-pointers', 'array-manipulation'] }),
  flashcard({ slug: 'card-converging-sorted', front: 'In two-sum on a sorted array, why is it safe to move `lo` right when the sum is too small?', back: 'Because the array is sorted, the only way to increase the sum is a bigger left value. Each move discards one element for good, so the search is O(n).', explanation: 'The direction argument depends on sorting. On unsorted input, converging pointers skip valid pairs.', skills: ['two-pointers'] }),
  flashcard({ slug: 'card-sliding-window', front: 'How does a fixed-size sliding window update its sum when it moves one step?', back: 'Add the element entering on the right and subtract the one leaving on the left: `sum += arr[i] - arr[i - k]`. That is O(1) per step and O(n) overall, instead of O(n·k).', explanation: 'Recomputing each window with `slice(...).reduce(...)` is correct but repeats the work the pattern exists to avoid.', skills: ['sliding-window'] }),
  flashcard({ slug: 'card-variable-window', front: 'How does a variable-size window move, and why is it still O(n)?', back: 'The right edge grows one step at a time, and the left edge shrinks while the window breaks its rule. Each index enters and leaves the window at most once.', explanation: 'Examples are the longest substring without repeats and the shortest subarray with a sum of at least a target.', skills: ['sliding-window'] }),
  flashcard({ slug: 'card-frequency-map', front: 'Write the one-line update that counts `ch` in a Map called `counts`.', back: '`counts.set(ch, (counts.get(ch) ?? 0) + 1);` The `?? 0` turns the `undefined` of a first sighting into 0.', explanation: 'Without the seed, `undefined + 1` is `NaN`. Each get and set is O(1) on average, so counting n items is O(n).', skills: ['hash-maps'] }),
  flashcard({ slug: 'card-map-vs-object', front: 'Why use a `Map` instead of a plain object for counting arbitrary values?', back: 'Objects convert keys to strings, so `obj[1]` and `obj["1"]` are the same entry. A Map keeps keys as they are and also remembers insertion order.', explanation: 'Insertion order makes tie-breaking rules like "first unique character" easy to implement.', skills: ['hash-maps'] }),
  flashcard({ slug: 'card-canonical-key', front: 'What is a canonical key, and what is the canonical key for anagrams?', back: 'A representative value that is identical for every item that belongs together. For anagrams it is the sorted letters: `eat`, `tea`, and `ate` all become `aet`.', explanation: 'Grouping by a canonical key turns "which items belong together?" into one pass with a Map of arrays.', skills: ['hash-maps', 'sets'] }),
  flashcard({ slug: 'card-stack-lifo', front: 'Which array methods make a JavaScript array behave as a stack, and why those?', back: '`push` and `pop`. Both work on the end of the array in O(1). The newest item leaves first: last in, first out.', explanation: '`shift` and `unshift` work on the front and are O(n), and they would be the wrong end for a stack anyway.', skills: ['stacks'] }),
  flashcard({ slug: 'card-balanced-final', front: 'In a balanced-brackets checker, why must the function end with `return stack.length === 0`?', back: 'Leftover openers mean brackets were never closed. Without the final check, `"(("` would wrongly pass.', explanation: 'A stack algorithm must check both mismatched closers during the loop and unclosed openers after it.', skills: ['stacks'] }),
  flashcard({ slug: 'card-queue-shift', front: 'Why can `shift` make an array-based queue slow, and what fixes it?', back: '`shift` is O(n) because every remaining element moves left one slot. A **two-stack queue** (inbox and outbox) gives amortized O(1) per operation.', explanation: 'Each element moves from the inbox to the outbox at most once, so the occasional flip averages out.', skills: ['queues'] }),
  flashcard({ slug: 'card-undo-redo', front: 'In an undo/redo history built from two stacks, what must happen when a new change arrives after an undo?', back: 'Clear the redo stack. The undone states belong to a branch of history that the new change replaced.', explanation: 'If redo is not cleared, pressing redo would jump back to a state that no longer follows from the current one.', skills: ['stacks', 'queues'] }),
  flashcard({ slug: 'card-recursion-parts', front: 'What two parts does every recursive function need?', back: 'A **base case** that answers the smallest inputs directly, and a **recursive case** that calls itself on a strictly smaller input.', explanation: 'Miss either one and the calls never stop, ending in `RangeError: Maximum call stack size exceeded`.', skills: ['recursion'] }),
  flashcard({ slug: 'card-memoization', front: 'Why is naive recursive `fib(n)` O(2^n), and how does memoization fix it?', back: 'Each call makes two more calls that repeat each other\'s work, so calls roughly double per level. Memoization caches each answer by input, so every distinct n is computed once: O(n).', explanation: 'The cache must be shared by all the recursive calls. A fresh cache per call fixes nothing.', skills: ['recursion', 'memoization'] }),
  flashcard({ slug: 'card-tree-base-case', front: 'In `treeSum(node)` over `{ value, children }` nodes, where is the base case?', back: 'It is implicit: a leaf has an empty `children` array, so the loop body never runs and the function returns just `node.value`.', explanation: 'Every tree algorithm has the same shape: handle this node, then recurse into each child.', skills: ['trees', 'recursion'] }),
  flashcard({ slug: 'card-comparator-contract', front: 'What must a comparator `compare(a, b)` return, and what does `sort()` do with no comparator?', back: 'Negative to put `a` first, positive to put `b` first, 0 to keep their order. With no comparator, `sort` compares elements as **strings**: `[10, 9, 1].sort()` gives `[1, 10, 9]`.', explanation: '`sort` also mutates the array in place. Sort a copy, `[...arr].sort(...)`, when the caller\'s array must stay unchanged.', skills: ['sorting', 'comparators'] }),
  flashcard({ slug: 'card-bounds', front: 'What do `lowerBound(arr, t)` and `upperBound(arr, t)` return on a sorted array, and how do you count copies of t?', back: '`lowerBound` is the first index with a value `>= t`, `upperBound` the first index with a value `> t`. The count of t is `upperBound - lowerBound`.', explanation: 'Both can return `arr.length` when every element is smaller, so never index the result blindly.', skills: ['binary-search'] }),
  flashcard({ slug: 'card-consistent-hashing', front: 'Why do cache clusters use consistent hashing instead of `hash(key) % N`?', back: 'With `% N`, changing N moves almost every key. On a hash ring, adding a node only moves the keys between it and its neighbor. Finding a key\'s owner is a `lowerBound` search with wrap-around.', explanation: 'Losing most cache hits at once on every scale-up is the failure consistent hashing prevents.', skills: ['system-design', 'partitioning'] }),
  flashcard({ slug: 'card-bloom-filter', front: 'What can a Bloom filter answer, and what can it never do?', back: 'It answers "definitely not present" or "maybe present". It never gives a false "no", but a "maybe" can be a false positive, so it can skip work but never confirm it.', explanation: 'Databases use one to skip disk reads for keys that are certainly absent.', skills: ['system-design', 'sets'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order.
For algorithms this is excellent practice, because the hard part is usually the **structure**: which variables exist before the loop, what the loop condition is, and which pointer moves in which branch.

Some problems include **distractors**: plausible lines that do not belong. In this course, a distractor is often a classic off-by-one, such as \`lo = mid\` instead of \`lo = mid + 1\`, or \`<=\` instead of \`<\`. Leave it out.

### Worked example

Goal: return the largest number in a non-empty array. Scrambled:

\`\`\`js
  return best;
    if (x > best) best = x;
function maxOf(arr) {
  for (const x of arr) {
  let best = arr[0];
  }
\`\`\`

Reasoning: the signature comes first. The running answer \`best\` must exist before the loop uses it. Inside the loop, the comparison updates it. The loop closes, and only then is \`best\` final, so \`return best;\` comes after the closing brace of the loop.

### Common mistakes

- Returning inside the loop when the answer depends on every element.
- Picking an off-by-one distractor. Trace a tiny input, like a two-element array, through both versions.
- Ignoring indentation. Deeper lines live inside the loop or branch.
`, [
  parsonsEx({
    slug: 'parsons-binary-search', title: 'Binary search',
    prompt: 'Arrange the lines into `binarySearch(arr, target)` on a sorted array: return the index of `target`, or `-1`. Use inclusive bounds.',
    lines: ['function binarySearch(arr, target) {', '  let lo = 0, hi = arr.length - 1;', '  while (lo <= hi) {', '    const mid = Math.floor((lo + hi) / 2);', '    if (arr[mid] === target) return mid;', '    if (arr[mid] < target) lo = mid + 1;', '    else hi = mid - 1;', '  }', '  return -1;', '}'],
    distractors: ['    if (arr[mid] < target) lo = mid;'],
    hints: ['Every pass must shrink the window.', 'Try the distractor on `[1, 3]` with target 3.'],
    explanation: 'The window `[lo, hi]` holds every index the target could still be at. Each probe either finds it or excludes `mid` and one half. The distractor `lo = mid` does not exclude `mid`, so on `[1, 3]` with target 3 the window stops shrinking and the loop never ends.',
    skills: ['binary-search'],
  }),
  parsonsEx({
    slug: 'parsons-reverse-in-place', title: 'Reverse in place', difficulty: 1,
    prompt: 'Arrange the lines into `reverseInPlace(arr)`, which reverses the array with two pointers, without making a copy, and returns it.',
    lines: ['function reverseInPlace(arr) {', '  let left = 0, right = arr.length - 1;', '  while (left < right) {', '    [arr[left], arr[right]] = [arr[right], arr[left]];', '    left++; right--;', '  }', '  return arr;', '}'],
    hints: ['Swap first, then move both pointers inward.'],
    explanation: 'The pointers start at both ends, swap, and move toward each other until they meet. The swap uses array destructuring, so no temporary variable is needed. The array is returned only after the loop has finished.',
    skills: ['two-pointers'],
  }),
  parsonsEx({
    slug: 'parsons-rotate-right', title: 'Rotate right (copy)',
    prompt: 'Arrange the lines into `rotateRight(arr, k)`, which returns a new array rotated right by `k`: `rotateRight([1, 2, 3, 4, 5], 7)` gives `[4, 5, 1, 2, 3]`.',
    lines: ['function rotateRight(arr, k) {', '  if (arr.length === 0) return [];', '  const shift = k % arr.length;', '  const cut = arr.length - shift;', '  return [...arr.slice(cut), ...arr.slice(0, cut)];', '}'],
    distractors: ['  const shift = k;'],
    hints: ['Rotating 5 elements by 7 is the same as rotating by 2.', 'Why must the empty case come before the modulo?'],
    explanation: 'The guard avoids `k % 0`, which is `NaN`. The modulo normalizes large `k`, and the last `shift` elements move to the front. The distractor skips normalization. With 5 elements and `k = 12`, the cut is -7, and the two slices return the array unrotated instead of rotated by 2.',
    skills: ['two-pointers', 'array-manipulation'],
  }),
  parsonsEx({
    slug: 'parsons-two-sum-sorted', title: 'Two-sum on a sorted array',
    prompt: 'Arrange the lines into `twoSumSorted(arr, target)`: return the indexes `[lo, hi]` of two different elements that add up to `target`, or `null`.',
    lines: ['function twoSumSorted(arr, target) {', '  let lo = 0, hi = arr.length - 1;', '  while (lo < hi) {', '    const sum = arr[lo] + arr[hi];', '    if (sum === target) return [lo, hi];', '    if (sum < target) lo++;', '    else hi--;', '  }', '  return null;', '}'],
    distractors: ['    if (sum < target) hi--;'],
    hints: ['A sum that is too small needs a bigger value. Which pointer can provide one?'],
    explanation: 'Because the array is sorted, a too-small sum can only grow by moving `lo` right, and a too-big sum can only shrink by moving `hi` left. `lo < hi` keeps the two indexes different. The distractor moves the wrong pointer and skips valid pairs.',
    skills: ['two-pointers'],
  }),
  parsonsEx({
    slug: 'parsons-merge-sorted', title: 'Merge two sorted arrays',
    prompt: 'Arrange the lines into `mergeSorted(a, b)`, which merges two sorted arrays into one sorted array with parallel pointers.',
    lines: ['function mergeSorted(a, b) {', '  const out = [];', '  for (let i = 0, j = 0; i < a.length || j < b.length; ) {', '    if (j >= b.length || (i < a.length && a[i] <= b[j])) out.push(a[i++]);', '    else out.push(b[j++]);', '  }', '  return out;', '}'],
    distractors: ['    if (a[i] <= b[j]) out.push(a[i++]);'],
    hints: ['What happens when one array runs out before the other?'],
    explanation: 'The loop continues while either array has elements left. It takes from `a` when `b` is used up, or when `a` still has elements and its next one is smaller or equal. The distractor ignores exhaustion: once `b` runs out, `a[i] <= undefined` is false, so it keeps pushing `undefined` from `b`, never advances `i`, and the loop never ends.',
    skills: ['two-pointers'],
  }),
  parsonsEx({
    slug: 'parsons-max-window-sum', title: 'Best window sum',
    prompt: 'Arrange the lines into `maxWindowSum(arr, k)`, the largest sum of `k` consecutive elements. Assume `1 <= k <= arr.length`.',
    lines: ['function maxWindowSum(arr, k) {', '  let sum = 0;', '  for (let i = 0; i < k; i++) sum += arr[i];', '  let best = sum;', '  for (let i = k; i < arr.length; i++) {', '    sum += arr[i] - arr[i - k];', '    if (sum > best) best = sum;', '  }', '  return best;', '}'],
    distractors: ['    sum += arr[i] - arr[i - k + 1];'],
    hints: ['Build the first window before you start sliding.', 'When `arr[i]` enters a window of size k, which index leaves?'],
    explanation: 'The first loop builds the window `arr[0..k-1]`, and `best` starts at its sum. Each slide adds `arr[i]` and subtracts `arr[i - k]`, the element that just fell out. The distractor subtracts an element that is still inside the window.',
    skills: ['sliding-window'],
  }),
  parsonsEx({
    slug: 'parsons-count-frequencies', title: 'Count frequencies', difficulty: 1,
    prompt: 'Arrange the lines into `countFrequencies(items)`, which returns a Map from each item to how many times it appears.',
    lines: ['function countFrequencies(items) {', '  const counts = new Map();', '  for (const item of items) {', '    counts.set(item, (counts.get(item) ?? 0) + 1);', '  }', '  return counts;', '}'],
    distractors: ['    counts.set(item, counts.get(item) + 1);'],
    hints: ['What does `counts.get(item)` return the first time an item is seen?'],
    explanation: 'On a first sighting `get` returns `undefined`, and `?? 0` turns it into 0 so `+ 1` gives 1. The distractor computes `undefined + 1`, which is `NaN`. One O(1) update per item makes the whole count O(n).',
    skills: ['hash-maps'],
  }),
  parsonsEx({
    slug: 'parsons-group-anagrams', title: 'Group anagrams',
    prompt: 'Arrange the lines into `groupAnagrams(words)`: `["eat", "tea", "tan", "ate"]` gives `[["eat", "tea", "ate"], ["tan"]]`.',
    lines: ['function groupAnagrams(words) {', '  const groups = new Map();', '  for (const w of words) {', '    const key = [...w].sort().join("");', '    if (!groups.has(key)) groups.set(key, []);', '    groups.get(key).push(w);', '  }', '  return [...groups.values()];', '}'],
    distractors: ['    const key = w.sort();'],
    hints: ['Strings have no `sort` method.', 'A bucket must exist before you push into it.'],
    explanation: 'Sorting the letters gives a canonical key shared by all anagrams. Strings have no `sort`, so the word is spread into an array first; the distractor would throw. The bucket is created on first sight of a key, then the word is appended. The Map keeps insertion order, so groups come out in first-seen order.',
    skills: ['hash-maps'],
  }),
  parsonsEx({
    slug: 'parsons-balanced-parens', title: 'Balanced parentheses',
    prompt: 'Arrange the lines into `isBalanced(str)`, which checks that every `(` has a matching `)` in the right order. Other characters are ignored.',
    lines: ['function isBalanced(str) {', '  const stack = [];', '  for (const ch of str) {', '    if (ch === "(") stack.push(ch);', '    else if (ch === ")") {', '      if (stack.pop() !== "(") return false;', '    }', '  }', '  return stack.length === 0;', '}'],
    distractors: ['  return true;'],
    hints: ['What should `"(("` return?'],
    explanation: 'Each opener is pushed, and each closer must pop a matching opener; popping an empty stack gives `undefined`, which fails the check. After the loop, leftover openers mean unclosed parentheses, so the final check is `stack.length === 0`. The distractor would accept `"(("`.',
    skills: ['stacks'],
  }),
  parsonsEx({
    slug: 'parsons-two-stack-dequeue', title: 'Dequeue from two stacks',
    prompt: 'Arrange the lines into `dequeue(inbox, outbox)` for a queue built from two stacks: enqueues push onto `inbox`; dequeue returns the oldest element, or `null` when the queue is empty.',
    lines: ['function dequeue(inbox, outbox) {', '  if (outbox.length === 0) {', '    while (inbox.length > 0) outbox.push(inbox.pop());', '  }', '  return outbox.length > 0 ? outbox.pop() : null;', '}'],
    distractors: ['    while (inbox.length > 0) outbox.push(inbox.shift());'],
    hints: ['Popping everything from one stack onto another reverses the order.'],
    explanation: 'Flipping the inbox onto the outbox reverses it, so the oldest element ends up on top of the outbox. The flip only happens when the outbox is empty, which keeps the order correct and makes each element move once. The distractor copies in the original order, so `pop` would return the newest element.',
    skills: ['queues', 'stacks'],
  }),
  parsonsEx({
    slug: 'parsons-sum-nested', title: 'Sum a nested array',
    prompt: 'Arrange the lines into `sumNested(arr)`: `sumNested([1, [2, [3, 4]], 5])` returns `15`.',
    lines: ['function sumNested(arr) {', '  let total = 0;', '  for (const x of arr) {', '    if (Array.isArray(x)) total += sumNested(x);', '    else total += x;', '  }', '  return total;', '}'],
    distractors: ['    if (Array.isArray(x)) total += sumNested(arr);'],
    hints: ['The recursive call must work on a smaller piece.'],
    explanation: 'Numbers are added directly; nested arrays are summed by a recursive call on that smaller sub-array. The distractor recurses on the same `arr`, so the input never shrinks and the stack overflows.',
    skills: ['recursion'],
  }),
  parsonsEx({
    slug: 'parsons-memo-fib', title: 'Memoized Fibonacci',
    prompt: 'Arrange the lines into a memoized `fib(n)`, where the cache is seeded with the base cases `fib(0) = 0` and `fib(1) = 1`.',
    lines: ['function fib(n, memo = new Map([[0, 0], [1, 1]])) {', '  if (memo.has(n)) return memo.get(n);', '  const result = fib(n - 1, memo) + fib(n - 2, memo);', '  memo.set(n, result);', '  return result;', '}'],
    distractors: ['  const result = fib(n - 1) + fib(n - 2);'],
    hints: ['Every recursive call must share one cache.'],
    explanation: 'Seeding the Map with 0 and 1 makes the cache check double as the base case. Passing `memo` into both recursive calls means each n is computed once. The distractor gives every call a fresh cache, which brings back the O(2^n) behavior.',
    skills: ['recursion', 'memoization'],
  }),
  parsonsEx({
    slug: 'parsons-tree-depth', title: 'Tree depth',
    prompt: 'Arrange the lines into `treeDepth(node)` for `{ value, children }` nodes: a lone leaf has depth 1, and a node\'s depth is 1 plus the deepest child.',
    lines: ['function treeDepth(node) {', '  let deepest = 0;', '  for (const child of node.children) {', '    deepest = Math.max(deepest, treeDepth(child));', '  }', '  return 1 + deepest;', '}'],
    distractors: ['  return deepest;'],
    hints: ['What should a leaf return?'],
    explanation: 'A leaf has no children, so `deepest` stays 0 and the function returns 1. Every other node adds its own level to the deepest subtree. The distractor forgets this node\'s own level and returns 0 for a leaf.',
    skills: ['trees', 'recursion'],
  }),
  parsonsEx({
    slug: 'parsons-sort-players', title: 'Sort players by two keys',
    prompt: 'Arrange the lines into `sortPlayers(players)`: return a **new** array sorted by score (highest first), then by name A to Z for equal scores. The input must not change.',
    lines: ['function sortPlayers(players) {', '  return [...players].sort((a, b) => {', '    if (b.score !== a.score) return b.score - a.score;', '    return a.name.localeCompare(b.name);', '  });', '}'],
    distractors: ['  return players.sort((a, b) => {'],
    hints: ['`sort` mutates the array it is called on.'],
    explanation: 'Spreading into a new array first keeps the caller\'s array unchanged; the distractor sorts it in place. `b.score - a.score` is positive when b scored more, which puts b first. Equal scores fall through to `localeCompare`, which orders names alphabetically.',
    skills: ['sorting', 'comparators'],
  }),
  parsonsEx({
    slug: 'parsons-lower-bound', title: 'Lower bound',
    prompt: 'Arrange the lines into `lowerBound(arr, target)`: the first index whose element is `>= target` in a sorted array (or `arr.length` if there is none).',
    lines: ['function lowerBound(arr, target) {', '  let lo = 0, hi = arr.length;', '  while (lo < hi) {', '    const mid = Math.floor((lo + hi) / 2);', '    if (arr[mid] < target) lo = mid + 1;', '    else hi = mid;', '  }', '  return lo;', '}'],
    distractors: ['    else hi = mid - 1;'],
    hints: ['When `arr[mid] >= target`, could `mid` itself be the answer?'],
    explanation: 'The answer always lies in `[lo, hi]`, with `hi` exclusive so "past the end" is possible. A too-small `mid` is excluded with `lo = mid + 1`. A qualifying `mid` might be the first one, so `hi = mid` keeps it. The distractor throws that candidate away.',
    skills: ['binary-search'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the algorithm

Completion problems show a nearly finished algorithm with a few blanks. In this course most blanks are the decisions that make or break an algorithm: a loop condition, a pointer update, a starting bound, or the seed of a count.

Type exactly what belongs in each blank. Extra spaces don't matter.

### Worked example

\`\`\`js
function binarySearch(arr, target) {
  let lo = 0, hi = arr.length - 1;
  while (lo ___ hi) {
    // ...
  }
  return -1;
}
\`\`\`

The bounds are inclusive: \`hi\` starts at the last valid index. A window with \`lo === hi\` still holds one candidate that must be checked, so the loop must keep running when they are equal. The blank is \`<=\`. With \`<\`, searching \`[5]\` for 5 would skip the only element and return -1.

### Common mistakes

- Filling in a value that "looks right" without tracing a tiny input. Two elements are usually enough to expose an off-by-one.
- Mixing conventions: inclusive bounds pair with \`<=\` and \`mid - 1\`; an exclusive \`hi\` pairs with \`<\` and \`hi = mid\`.
`, [
  fillEx({
    slug: 'fill-pair-count', title: 'Counting pairs',
    prompt: 'Complete `pairCount(n)`, the number of distinct pairs a nested `i < j` loop compares. `pairCount(4)` is 6.',
    template: 'function pairCount(n) {\n  return n * (n - 1) / ___;\n}',
    blanks: [['2']],
    hints: ['Each pair (i, j) is counted once, not twice.'],
    explanation: 'There are `n * (n - 1)` ordered pairs, and each unordered pair appears twice among them, so divide by 2. For n = 4 that is 12 / 2 = 6. The growth is O(n²).',
    skills: ['big-o'],
  }),
  fillEx({
    slug: 'fill-binary-updates', title: 'Binary search updates',
    prompt: 'Complete the window updates in an exact-match binary search with inclusive bounds.',
    template: 'const mid = Math.floor((lo + hi) / 2);\nif (arr[mid] === target) return mid;\nif (arr[mid] < target) lo = ___;\nelse hi = ___;',
    blanks: [['mid + 1', 'mid+1'], ['mid - 1', 'mid-1']],
    hints: ['`arr[mid]` was already checked, so it can be excluded from both sides.'],
    explanation: 'If `arr[mid]` is too small, the target can only be to the right of `mid`, so `lo = mid + 1`. If it is too big, `hi = mid - 1`. Excluding `mid` every time guarantees the window shrinks.',
    skills: ['binary-search'],
  }),
  fillEx({
    slug: 'fill-lower-bound', title: 'Lower bound conventions',
    prompt: 'Complete `lowerBound`, which returns the first index with `arr[i] >= target`, or `arr.length` if there is none.',
    template: 'function lowerBound(arr, target) {\n  let lo = 0, hi = ___;\n  while (lo ___ hi) {\n    const mid = Math.floor((lo + hi) / 2);\n    if (arr[mid] < target) lo = mid + 1;\n    else hi = ___;\n  }\n  return lo;\n}',
    blanks: [['arr.length'], ['<'], ['mid']],
    hints: ['The answer can be "past the end".', 'A qualifying `mid` might be the first one, so keep it.'],
    explanation: 'The boundary form uses an exclusive `hi = arr.length`, loops while `lo < hi`, and keeps a qualifying `mid` with `hi = mid`. When the loop ends, `lo` is the first index whose element is at least the target.',
    skills: ['binary-search'],
  }),
  fillEx({
    slug: 'fill-reverse', title: 'Two-pointer reverse',
    prompt: 'Complete `reverseInPlace` so it swaps pairs from the ends inward and stops when the pointers meet.',
    template: 'function reverseInPlace(arr) {\n  let left = 0, right = arr.length - 1;\n  while (left ___ right) {\n    [arr[left], arr[right]] = [arr[___], arr[___]];\n    left++; right--;\n  }\n  return arr;\n}',
    blanks: [['<'], ['right'], ['left']],
    hints: ['A swap puts each value in the other position.'],
    explanation: 'The loop runs while the pointers have not met, so a middle element is never swapped with itself. The destructuring assignment writes `arr[right]` into the left slot and `arr[left]` into the right slot at the same time.',
    skills: ['two-pointers'],
  }),
  fillEx({
    slug: 'fill-rotate-modulo', title: 'Normalize the rotation',
    prompt: 'Complete the line so `rotateRight(arr, 7)` on 5 elements rotates by 2.',
    template: 'const shift = k ___ arr.length;',
    blanks: [['%']],
    hints: ['Rotating by the length brings every element back to where it started.'],
    explanation: 'The remainder operator removes every full rotation: `7 % 5` is 2. Guard the empty array first, because `k % 0` is `NaN`.',
    skills: ['two-pointers', 'array-manipulation'],
  }),
  fillEx({
    slug: 'fill-two-sum-moves', title: 'Move the right pointer',
    prompt: 'Complete the pointer moves in two-sum on a sorted array.',
    template: 'const sum = arr[lo] + arr[hi];\nif (sum === target) return [lo, hi];\nif (sum < target) ___;\nelse ___;',
    blanks: [['lo++', '++lo', 'lo += 1', 'lo = lo + 1'], ['hi--', '--hi', 'hi -= 1', 'hi = hi - 1']],
    hints: ['A small sum needs a bigger value. Where are the bigger values?'],
    explanation: 'In a sorted array, bigger values are to the right. A sum that is too small can only grow by moving `lo` right, and a sum that is too big can only shrink by moving `hi` left.',
    skills: ['two-pointers'],
  }),
  fillEx({
    slug: 'fill-window-slide', title: 'Slide the window',
    prompt: 'Complete the slide step for a window of size `k`: when `arr[i]` enters, the element that leaves must be subtracted.',
    template: 'for (let i = k; i < arr.length; i++) {\n  sum += arr[i] - arr[i - ___];\n  if (sum > best) best = sum;\n}',
    blanks: [['k']],
    hints: ['The window after the slide covers indexes `i - k + 1` through `i`.'],
    explanation: 'The new window ends at `i` and starts at `i - k + 1`, so the element that just fell out is at `i - k`. Adding one value and subtracting one keeps each step O(1).',
    skills: ['sliding-window'],
  }),
  fillEx({
    slug: 'fill-frequency-seed', title: 'Seed the count',
    prompt: 'Complete the update so the first sighting of a character counts as 1, not `NaN`.',
    template: 'const counts = new Map();\nfor (const ch of text) {\n  counts.set(ch, (counts.get(ch) ___ 0) + 1);\n}',
    blanks: [['??', '||']],
    hints: ['`counts.get(ch)` is `undefined` the first time.'],
    explanation: 'The fallback operator turns the `undefined` from a first sighting into 0, so the count becomes 1. Counts are never 0 once stored, so `||` works here too, but `??` states the intent exactly.',
    skills: ['hash-maps'],
  }),
  fillEx({
    slug: 'fill-set-intersection', title: 'Fast membership',
    prompt: 'Complete `intersection(a, b)` so each membership test is O(1) on average.',
    template: 'function intersection(a, b) {\n  const inB = new ___(b);\n  return a.filter((v) => inB.___(v));\n}',
    blanks: [['Set'], ['has']],
    hints: ['Which structure answers "is this value present?" in constant time?'],
    explanation: 'Building a Set from `b` costs O(m) once, and then each `has` is O(1), so the whole function is O(n + m). Using `b.includes(v)` instead would be O(n·m). (This version keeps duplicates from `a`.)',
    skills: ['sets'],
  }),
  fillEx({
    slug: 'fill-anagram-key', title: 'A canonical key',
    prompt: 'Complete the key so `"eat"`, `"tea"`, and `"ate"` all produce `"aet"`.',
    template: 'const key = [...word].___().join("");',
    blanks: [['sort']],
    hints: ['Anagrams contain the same letters in a different order.'],
    explanation: 'Spreading the word into an array of letters and sorting it gives the same key for every anagram. Strings have no `sort` method, which is why the spread comes first.',
    skills: ['hash-maps'],
  }),
  fillEx({
    slug: 'fill-stack-ops', title: 'Bracket stack',
    prompt: 'Complete the stack operations in a parentheses checker.',
    template: 'for (const ch of str) {\n  if (ch === "(") stack.___(ch);\n  else if (ch === ")") {\n    if (stack.___() !== "(") return false;\n  }\n}\nreturn stack.length === ___;',
    blanks: [['push'], ['pop'], ['0']],
    hints: ['A stack adds and removes at the same end.', 'What does a leftover opener mean?'],
    explanation: '`push` remembers each opener and `pop` removes the most recent one when a closer arrives. After the loop, the stack must be empty, because any leftover opener was never closed.',
    skills: ['stacks'],
  }),
  fillEx({
    slug: 'fill-factorial', title: 'Base and recursive case',
    prompt: 'Complete `factorial(n)` so `factorial(5)` is 120 and `factorial(0)` is 1.',
    template: 'function factorial(n) {\n  if (n <= ___) return 1;\n  return n * factorial(n ___ 1);\n}',
    blanks: [['1', '0'], ['-']],
    hints: ['The recursive call must work on a smaller input.'],
    explanation: 'The base case answers the smallest inputs directly, and each recursive call shrinks n by 1, so the base case is guaranteed to arrive. Using `n <= 0` also works, since `1 * factorial(0)` is still 1.',
    skills: ['recursion'],
  }),
  fillEx({
    slug: 'fill-numeric-comparator', title: 'Numeric sort',
    prompt: 'Complete the comparator so `sortAsc([10, 9, 1])` returns `[1, 9, 10]`.',
    template: 'function sortAsc(nums) {\n  return [...nums].sort((a, b) => ___);\n}',
    blanks: [['a - b']],
    hints: ['The comparator returns a negative number when `a` should come first.'],
    explanation: '`a - b` is negative when `a` is smaller, so smaller numbers come first. Without a comparator, `sort` compares strings and puts 10 before 9.',
    skills: ['sorting', 'comparators'],
  }),
  fillEx({
    slug: 'fill-count-occurrences', title: 'Count with two bounds',
    prompt: 'Complete `countOccurrences` for a sorted array: `countOccurrences([1, 3, 3, 3, 5], 3)` is 3.',
    template: 'function countOccurrences(arr, t) {\n  return upperBound(arr, t) ___ lowerBound(arr, t);\n}',
    blanks: [['-']],
    hints: ['The run of equal values starts at one bound and ends just before the other.'],
    explanation: '`lowerBound` is where the run of t starts (index 1), and `upperBound` is just past its end (index 4). Their difference, 3, is the number of copies. Both searches are O(log n).',
    skills: ['binary-search'],
  }),
  fillEx({
    slug: 'fill-ring-wrap', title: 'Wrap around the ring',
    prompt: 'Complete the last line of a consistent-hashing lookup: when no node position is `>= point`, the key belongs to the first node.',
    template: 'return ring[lo === ring.length ? ___ : lo][1];',
    blanks: [['0']],
    hints: ['A ring has no end.'],
    explanation: 'The lowerBound search returns `ring.length` when the point is past every node position. On a ring, "past the last node" wraps to the first one, index 0.',
    skills: ['system-design', 'binary-search'],
  }),
  fillEx({
    slug: 'fill-memo-ops', title: 'Memo cache operations',
    prompt: 'Complete the cache check and the cache write in a memoized recursive function.',
    template: 'function fib(n, memo = new Map()) {\n  if (n <= 1) return n;\n  if (memo.___(n)) return memo.get(n);\n  const result = fib(n - 1, memo) + fib(n - 2, memo);\n  memo.___(n, result);\n  return result;\n}',
    blanks: [['has'], ['set']],
    hints: ['Map methods: one asks whether a key exists, one stores a value.'],
    explanation: '`has` checks for a cached answer before doing any work, and `set` stores each new answer so later calls can reuse it. With a shared cache, each n is computed once.',
    skills: ['memoization', 'recursion'],
  }),
  fillEx({
    slug: 'fill-vocab-complexity', title: 'Complexity vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Big-O ignores constant ___ and lower-order terms. A loop that halves its input on every pass has ___ growth. Binary search only works on an array that is ___.',
    blanks: [['factors', 'multipliers'], ['logarithmic', 'log'], ['sorted', 'ordered']],
    hints: ['These terms come from the Complexity & Search Basics module.'],
    explanation: 'Constants such as the 3 in `3n` do not change the growth shape. Halving gives O(log n), logarithmic growth. Binary search depends on sorted order to discard half the window per comparison.',
    skills: ['big-o', 'binary-search'],
  }),
  fillEx({
    slug: 'fill-vocab-pointers', title: 'Array technique vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Pointers that start at both ends and move toward each other are called ___ pointers. A technique that adds the entering element and subtracts the leaving one is a ___ window. Before rotating, reduce k with the ___ operator.',
    blanks: [['converging'], ['sliding'], ['remainder', 'modulo', 'modulus', 'mod']],
    hints: ['These terms come from the Arrays & Two Pointers module.'],
    explanation: 'Converging pointers power two-sum on sorted arrays and in-place reversal. Sliding windows update in O(1) per step. The remainder operator `%` removes full rotations from k.',
    skills: ['two-pointers', 'sliding-window'],
  }),
  fillEx({
    slug: 'fill-vocab-structures', title: 'Data structure vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A stack is last in, first ___. A queue built from two stacks has ___ O(1) cost per operation. A value that is identical for every item in a group, such as sorted letters for anagrams, is a ___ key.',
    blanks: [['out'], ['amortized', 'amortised'], ['canonical']],
    hints: ['These terms come from the Maps, Sets & Hashing and Stacks & Queues modules.'],
    explanation: 'Stacks are LIFO. The two-stack queue occasionally does a big flip, but each element moves once, so the cost averages to O(1): amortized. A canonical key makes grouping a one-pass Map operation.',
    skills: ['stacks', 'queues'],
  }),
  fillEx({
    slug: 'fill-vocab-recursion-sorting', title: 'Recursion and sorting vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Every recursive function needs a ___ case that stops the recursion. Caching the results of earlier calls by their input is called ___. A sort that keeps equal elements in their original order is called ___.',
    blanks: [['base'], ['memoization', 'memoisation', 'memoizing'], ['stable']],
    hints: ['These terms come from the Recursion & Trees and Sorting & Searching modules.'],
    explanation: 'The base case answers the smallest input directly. Memoization turns exponential recursion like naive `fib` into linear work. JavaScript\'s `sort` is guaranteed stable, which is what makes multi-key sorting predictable.',
    skills: ['recursion', 'sorting'],
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a symptom: an input and the wrong result, error, or hang it produces. Trace the input through the code by hand, keeping track of every variable, and click the line that causes the bug.

Algorithm bugs hide in small places: a \`<\` that should be \`<=\`, a pointer that moves the wrong way, an index that is off by one, or a recursive call that does not shrink its input. A tiny input, such as one or two elements, is usually enough to expose them.

### Worked example

\`\`\`js
function lastIndex(arr, target) {
  for (let i = arr.length; i >= 0; i--) {
    if (arr[i] === target) return i;
  }
  return -1;
}
\`\`\`

Symptom: \`lastIndex([1, 2], undefined)\` returns \`2\` instead of \`-1\`. Trace it: \`i\` starts at 2, but the last valid index is 1. \`arr[2]\` is \`undefined\`, which equals the target. The bug is on line 2: \`i\` should start at \`arr.length - 1\`.

### Common mistakes

- Clicking the line where the wrong value *shows up*, such as a \`return\`, instead of where it is *caused*.
- Tracing with a big input. Pick the smallest input that shows the symptom.
- Assuming a loop that never ends is caused by its body. Often the bug is in the update of a bound.
`, [
  spotEx({
    slug: 'spot-binary-lo-mid', title: 'Binary search hangs',
    prompt: '`binarySearch([1, 3], 3)` never returns (an infinite loop). Click the buggy line.',
    code: code`
      function binarySearch(arr, target) {
        let lo = 0, hi = arr.length - 1;
        while (lo <= hi) {
          const mid = Math.floor((lo + hi) / 2);
          if (arr[mid] === target) return mid;
          if (arr[mid] < target) lo = mid;
          else hi = mid - 1;
        }
        return -1;
      }`,
    bugLines: [6],
    hints: ['Trace it: lo = 0, hi = 1. What is mid, and what does lo become?'],
    explanation: '`mid` is 0 and `arr[0]` is too small, so line 6 sets `lo = 0` again. The window never shrinks. Since `arr[mid]` was already checked, line 6 should be `lo = mid + 1`.',
    skills: ['debugging', 'binary-search'],
  }),
  spotEx({
    slug: 'spot-binary-loop-condition', title: 'Single element not found',
    prompt: '`binarySearch([5], 5)` returns `-1`, and so does `binarySearch([1, 3, 5], 5)`. Click the buggy line.',
    code: code`
      function binarySearch(arr, target) {
        let lo = 0, hi = arr.length - 1;
        while (lo < hi) {
          const mid = Math.floor((lo + hi) / 2);
          if (arr[mid] === target) return mid;
          if (arr[mid] < target) lo = mid + 1;
          else hi = mid - 1;
        }
        return -1;
      }`,
    bugLines: [3],
    hints: ['With inclusive bounds, how many candidates are left when `lo === hi`?'],
    explanation: 'The bounds are inclusive, so `lo === hi` still leaves one candidate. Line 3 stops the loop before checking it. Inclusive bounds need `while (lo <= hi)`.',
    skills: ['debugging', 'binary-search'],
  }),
  spotEx({
    slug: 'spot-rotate-no-modulo', title: 'Big rotation does nothing',
    prompt: '`rotateRight([1, 2, 3], 7)` returns `[1, 2, 3]` instead of `[3, 1, 2]`. Click the buggy line.',
    code: code`
      function rotateRight(arr, k) {
        if (arr.length === 0) return [];
        const shift = k;
        const cut = arr.length - shift;
        return [...arr.slice(cut), ...arr.slice(0, cut)];
      }`,
    bugLines: [3],
    hints: ['What is `cut` when k is larger than the length?'],
    explanation: 'With k = 7, `cut` is -4, so `slice(-4)` returns the whole array and `slice(0, -4)` returns nothing. The symptom shows up on line 5, but the cause is line 3: it should normalize with `k % arr.length`.',
    skills: ['debugging', 'two-pointers'],
  }),
  spotEx({
    slug: 'spot-two-sum-wrong-moves', title: 'Two-sum misses the pair',
    prompt: '`twoSumSorted([1, 3, 5, 8], 11)` returns `null`, but 3 + 8 is 11. Click the buggy lines.',
    code: code`
      function twoSumSorted(arr, target) {
        let lo = 0, hi = arr.length - 1;
        while (lo < hi) {
          const sum = arr[lo] + arr[hi];
          if (sum === target) return [lo, hi];
          if (sum < target) hi--;
          else lo++;
        }
        return null;
      }`,
    bugLines: [6, 7],
    hints: ['The first sum is 1 + 8 = 9, which is too small. Which pointer should move?'],
    explanation: 'A too-small sum needs a bigger value, which only moving `lo` right can provide. Lines 6 and 7 move the opposite pointers, so the sum keeps shrinking and the pair is skipped. Swap the moves: `lo++` when the sum is too small, `hi--` otherwise.',
    skills: ['debugging', 'two-pointers'],
  }),
  spotEx({
    slug: 'spot-two-sum-same-element', title: 'An element paired with itself',
    prompt: '`twoSumSorted([2, 5], 4)` returns `[0, 0]`. It should return `null`, because there are no two different elements that add up to 4. Click the buggy line.',
    code: code`
      function twoSumSorted(arr, target) {
        let lo = 0, hi = arr.length - 1;
        while (lo <= hi) {
          const sum = arr[lo] + arr[hi];
          if (sum === target) return [lo, hi];
          if (sum < target) lo++;
          else hi--;
        }
        return null;
      }`,
    bugLines: [3],
    hints: ['What happens when `lo` and `hi` point at the same index?'],
    explanation: 'After `hi--`, both pointers are at index 0, and `<=` lets the loop run once more, adding 2 + 2. Two different elements require `while (lo < hi)` on line 3.',
    skills: ['debugging', 'two-pointers'],
  }),
  spotEx({
    slug: 'spot-window-leaving-index', title: 'Best window too small',
    prompt: '`maxWindowSum([2, 1, 5, 1, 3, 2], 3)` returns `8`, but the window `[5, 1, 3]` sums to 9. Click the buggy line.',
    code: code`
      function maxWindowSum(arr, k) {
        let sum = 0;
        for (let i = 0; i < k; i++) sum += arr[i];
        let best = sum;
        for (let i = k; i < arr.length; i++) {
          sum += arr[i] - arr[i - k + 1];
          if (sum > best) best = sum;
        }
        return best;
      }`,
    bugLines: [6],
    hints: ['When `arr[3]` enters a window of size 3, which index leaves?'],
    explanation: 'When `arr[i]` enters, the element that leaves is `arr[i - k]`. Line 6 subtracts `arr[i - k + 1]`, which is still inside the window, so every running sum after the first is wrong.',
    skills: ['debugging', 'sliding-window'],
  }),
  spotEx({
    slug: 'spot-frequency-nan', title: 'Counts are NaN', difficulty: 1,
    prompt: '`countFrequencies(["a", "a", "b"])` returns `Map { "a" => NaN, "b" => NaN }`. Click the buggy line.',
    code: code`
      function countFrequencies(items) {
        const counts = new Map();
        for (const item of items) {
          counts.set(item, counts.get(item) + 1);
        }
        return counts;
      }`,
    bugLines: [4],
    hints: ['What does `counts.get(item)` return the first time?'],
    explanation: 'On a first sighting `get` returns `undefined`, and `undefined + 1` is `NaN`. After that, `NaN + 1` stays `NaN`. Line 4 needs a seed: `(counts.get(item) ?? 0) + 1`.',
    skills: ['debugging', 'hash-maps'],
  }),
  spotEx({
    slug: 'spot-object-key-collision', title: 'Number and string collide',
    prompt: '`countValues([1, "1", 1])` returns `{ "1": 3 }`. The number 1 should be counted twice and the string "1" once, as separate keys. Click the buggy lines.',
    code: code`
      function countValues(values) {
        const counts = {};
        for (const v of values) counts[v] = (counts[v] ?? 0) + 1;
        return counts;
      }`,
    bugLines: [2, 3],
    hints: ['What does a plain object do with a number key?'],
    explanation: 'Object keys are converted to strings, so `counts[1]` and `counts["1"]` are the same entry. Line 2 should create a `Map`, and line 3 should use `counts.set(v, (counts.get(v) ?? 0) + 1)`, because Maps keep keys as they are.',
    skills: ['debugging', 'hash-maps'],
  }),
  spotEx({
    slug: 'spot-anagram-key', title: 'Anagrams in separate groups',
    prompt: '`groupAnagrams(["eat", "tea"])` returns `[["eat"], ["tea"]]` instead of `[["eat", "tea"]]`. Click the buggy line.',
    code: code`
      function groupAnagrams(words) {
        const groups = new Map();
        for (const w of words) {
          const key = w.toLowerCase();
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key).push(w);
        }
        return [...groups.values()];
      }`,
    bugLines: [4],
    hints: ['Do `"eat"` and `"tea"` produce the same key?'],
    explanation: 'Anagrams only share a key if the key ignores letter order. Line 4 keeps the original order, so every word gets its own bucket. The canonical key is the sorted letters: `[...w].sort().join("")`.',
    skills: ['debugging', 'hash-maps'],
  }),
  spotEx({
    slug: 'spot-bucket-init', title: 'Crash on the first word',
    prompt: '`groupByLength(["hi", "yo"])` throws `TypeError: Cannot read properties of undefined (reading \'push\')`. Click the buggy line.',
    code: code`
      function groupByLength(words) {
        const groups = new Map();
        for (const w of words) {
          if (groups.has(w.length)) groups.set(w.length, []);
          groups.get(w.length).push(w);
        }
        return groups;
      }`,
    bugLines: [4],
    hints: ['When is the bucket created? When should it be?'],
    explanation: 'The error is thrown on line 5, but the cause is line 4: its condition is inverted. The bucket is only created when it already exists, so the first word finds no bucket. It should read `if (!groups.has(w.length))`.',
    skills: ['debugging', 'hash-maps'],
  }),
  spotEx({
    slug: 'spot-balanced-final', title: 'Unclosed brackets pass', difficulty: 1,
    prompt: '`isBalanced("((")` returns `true`. Click the buggy line.',
    code: code`
      function isBalanced(str) {
        const stack = [];
        for (const ch of str) {
          if (ch === "(") stack.push(ch);
          else if (ch === ")") {
            if (stack.pop() !== "(") return false;
          }
        }
        return true;
      }`,
    bugLines: [9],
    hints: ['After the loop, what is still on the stack for `"(("`?'],
    explanation: 'The loop only catches closers that do not match. Openers that are never closed stay on the stack, so line 9 must check `return stack.length === 0;`.',
    skills: ['debugging', 'stacks'],
  }),
  spotEx({
    slug: 'spot-queue-pop', title: 'Last come, first served',
    prompt: '`serveAll(["ann", "bob", "cy"])` returns `["cy", "bob", "ann"]`. The queue should serve people in arrival order. Click the buggy line.',
    code: code`
      function serveAll(queue) {
        const served = [];
        while (queue.length > 0) served.push(queue.pop());
        return served;
      }`,
    bugLines: [3],
    hints: ['Which end of the array does `pop` remove from?'],
    explanation: '`pop` removes the newest element from the end, which turns the queue into a stack. Line 3 should dequeue from the front with `queue.shift()`.',
    skills: ['debugging', 'queues'],
  }),
  spotEx({
    slug: 'spot-two-stack-early-flip', title: 'Queue order breaks',
    prompt: 'With empty `inbox` and `outbox`: push 1 and 2 onto `inbox`, `dequeue` returns 1, push 3, and the next `dequeue` returns 3 instead of 2. Click the buggy line.',
    code: code`
      function dequeue(inbox, outbox) {
        while (inbox.length > 0) outbox.push(inbox.pop());
        return outbox.length > 0 ? outbox.pop() : null;
      }`,
    bugLines: [2],
    hints: ['After the first dequeue, the outbox still holds 2. What happens when 3 is flipped on top of it?'],
    explanation: 'Line 2 flips the inbox even when the outbox still holds older elements, so 3 lands on top of 2 and comes out first. The flip must only happen when the outbox is empty: `if (outbox.length === 0) while (...) ...`.',
    skills: ['debugging', 'queues'],
  }),
  spotEx({
    slug: 'spot-recursion-no-shrink', title: 'Maximum call stack', difficulty: 1,
    prompt: '`sumTo(3)` throws `RangeError: Maximum call stack size exceeded`. Click the buggy line.',
    code: code`
      function sumTo(n) {
        if (n <= 0) return 0;
        return n + sumTo(n);
      }`,
    bugLines: [3],
    hints: ['Does the recursive call get closer to the base case?'],
    explanation: 'Line 3 calls `sumTo` with the same `n`, so the input never shrinks and the base case never arrives. It should call `sumTo(n - 1)`.',
    skills: ['debugging', 'recursion'],
  }),
  spotEx({
    slug: 'spot-base-case-skipped', title: 'Odd inputs overflow',
    prompt: '`sumEvensDown(4)` returns `6`, but `sumEvensDown(5)` throws `RangeError: Maximum call stack size exceeded`. Click the buggy line.',
    code: code`
      function sumEvensDown(n) {
        if (n === 0) return 0;
        return n + sumEvensDown(n - 2);
      }`,
    bugLines: [2],
    hints: ['Starting from 5 and subtracting 2, does n ever equal 0?'],
    explanation: 'From 5 the calls go 3, 1, -1, -3 and never hit exactly 0. The recursion is shrinking correctly, but the base case on line 2 can be stepped over. It should be `if (n <= 0) return 0;`.',
    skills: ['debugging', 'recursion'],
  }),
  spotEx({
    slug: 'spot-tree-first-child', title: 'Tree sum too small',
    prompt: 'For a tree with root 1, whose children are 2 (with children 4 and 5) and 3, `treeSum(root)` returns `7` instead of `15`. Click the buggy lines.',
    code: code`
      function treeSum(node) {
        let total = node.value;
        const first = node.children[0];
        if (first) total += treeSum(first);
        return total;
      }`,
    bugLines: [3, 4],
    hints: ['Which subtrees are never visited?'],
    explanation: 'Lines 3 and 4 only recurse into the first child, so 7 is 1 + 2 + 4. Nodes 5 and 3 are skipped. They should be replaced by a loop: `for (const child of node.children) total += treeSum(child);`.',
    skills: ['debugging', 'trees'],
  }),
  spotEx({
    slug: 'spot-sort-no-comparator', title: 'Numbers sorted as text', difficulty: 1,
    prompt: '`sortNumbersAsc([10, 9, 1])` returns `[1, 10, 9]`. Click the buggy line.',
    code: code`
      function sortNumbersAsc(nums) {
        const copy = [...nums];
        return copy.sort();
      }`,
    bugLines: [3],
    hints: ['How does `sort` compare elements when no comparator is given?'],
    explanation: 'Without a comparator, `sort` converts elements to strings, and `"10"` comes before `"9"`. Line 3 needs `copy.sort((a, b) => a - b)`. Line 2 is correct: copying keeps the input unchanged.',
    skills: ['debugging', 'sorting'],
  }),
  spotEx({
    slug: 'spot-sort-mutates', title: 'Caller\'s scores reordered',
    prompt: '`topThree(scores)` returns the right three numbers, but afterwards the caller\'s `scores` array is sorted too, which breaks a table that shows scores in entry order. Click the buggy line.',
    code: code`
      function topThree(scores) {
        const sorted = scores.sort((a, b) => b - a);
        return sorted.slice(0, 3);
      }`,
    bugLines: [2],
    hints: ['Does `sort` return a new array?'],
    explanation: '`sort` sorts the array in place and returns that same array, so line 2 reorders the caller\'s data. Sort a copy instead: `[...scores].sort((a, b) => b - a)`.',
    skills: ['debugging', 'sorting'],
  }),
  spotEx({
    slug: 'spot-lower-bound-hi', title: 'Insert position off by one',
    prompt: '`lowerBound([1, 2, 3], 9)` returns `2` instead of `3` (every element is smaller, so the answer is past the end). Click the buggy line.',
    code: code`
      function lowerBound(arr, target) {
        let lo = 0, hi = arr.length - 1;
        while (lo < hi) {
          const mid = Math.floor((lo + hi) / 2);
          if (arr[mid] < target) lo = mid + 1;
          else hi = mid;
        }
        return lo;
      }`,
    bugLines: [2],
    hints: ['Can this function ever return `arr.length`?'],
    explanation: 'The boundary form must allow the answer "past the end", so `hi` has to start at `arr.length`. Starting at `arr.length - 1` on line 2 means `lo` can never get past the last index.',
    skills: ['debugging', 'binary-search'],
  }),
  spotEx({
    slug: 'spot-ring-no-wrap', title: 'Ring lookup crashes',
    prompt: 'With `ring = [[10, "A"], [40, "B"], [70, "C"]]`, `ringLookup(ring, 35)` returns `"B"`, but `ringLookup(ring, 95)` throws `TypeError: Cannot read properties of undefined (reading \'1\')`. It should return `"A"`. Click the buggy line.',
    code: code`
      function ringLookup(ring, point) {
        let lo = 0, hi = ring.length;
        while (lo < hi) {
          const mid = Math.floor((lo + hi) / 2);
          if (ring[mid][0] < point) lo = mid + 1;
          else hi = mid;
        }
        return ring[lo][1];
      }`,
    bugLines: [8],
    hints: ['What is `lo` when the point is past every node position?'],
    explanation: 'For 95, the search correctly returns `ring.length`, which is past the end. A ring wraps around, so line 8 should use index 0 in that case: `ring[lo === ring.length ? 0 : lo][1]`.',
    skills: ['debugging', 'system-design'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas: a growth rate and the code that has it, a problem and the data structure that fits it, a technique and the situation it is built for. Much of algorithmic skill is **recognition**: seeing "most recent unclosed thing" and thinking "stack", or "sorted array, find a pair" and thinking "converging pointers".

### Worked example

Match each problem to a structure: "count how often each word appears", "check whether brackets are balanced", "serve requests in arrival order".

Start with the one you are surest of. Counting needs a key-to-number lookup, so it is a **Map**. Balanced brackets need the most recent unclosed opener, which is the top of a **stack**. Arrival order is first in, first out, so the last one is a **queue**. Then check the last pair on its own terms: a queue really does serve requests in arrival order, so the elimination was safe.

### Common mistakes

- Guessing early. Do the pairs you are sure of first, then reason about the rest.
- Matching on a shared word, such as "sorted", instead of on what the technique actually needs.
- Forgetting that the same structure can solve several problems. Match on the best fit.
`, [
  matchEx({
    slug: 'match-growth-shapes', title: 'Growth shapes',
    prompt: 'Match each growth rate with an operation that has it.',
    pairs: [['O(1)', 'reading arr[i] by index'], ['O(log n)', 'binary search on a sorted array'], ['O(n)', 'linear search through an array'], ['O(n log n)', 'merge sort'], ['O(n²)', 'comparing every pair of items']],
    hints: ['Halving gives log n. Comparing all pairs gives n².'],
    explanation: 'Index access does not depend on n. Binary search halves the window each step. A linear scan touches every element once. Merge sort does O(n) merging work on each of about log n levels. All-pairs comparison is n(n-1)/2.',
    skills: ['big-o'],
  }),
  matchEx({
    slug: 'match-code-complexity', title: 'Code to complexity', difficulty: 2,
    prompt: 'Match each snippet with its time complexity (n is the array length or the input number).',
    pairs: [['`map.get(key)`', 'O(1) on average'], ['`for (const x of arr) total += x;`', 'O(n)'], ['`while (n > 1) n = Math.floor(n / 2);`', 'O(log n)'], ['`[...arr].sort((a, b) => a - b)`', 'O(n log n)'], ['`for (const x of arr) if (arr.includes(-x)) count++;`', 'O(n²), with a hidden loop']],
    hints: ['`includes` scans the array.'],
    explanation: 'Map lookups are constant time on average. A single pass is linear, and a halving loop is logarithmic. Comparison sorts are O(n log n). The last snippet hides a scan inside a scan, which makes it quadratic.',
    skills: ['big-o'],
  }),
  matchEx({
    slug: 'match-search-tools', title: 'Search tools',
    prompt: 'Match each search tool with what it gives you.',
    pairs: [['linear search', 'works on unsorted arrays in O(n)'], ['exact-match binary search', 'index of the target or -1, in O(log n)'], ['`lowerBound(arr, t)`', 'first index with a value >= t'], ['`upperBound(arr, t)`', 'first index with a value > t'], ['`upperBound - lowerBound`', 'how many copies of t there are']],
    hints: ['The two bounds differ only in `>=` versus `>`.'],
    explanation: 'Linear search needs no ordering. Binary search and the bound searches need sorted data. The bounds answer boundary questions, and their difference counts the run of equal values.',
    skills: ['binary-search', 'linear-search'],
  }),
  matchEx({
    slug: 'match-pointer-patterns', title: 'Array techniques',
    prompt: 'Match each technique with a classic problem it solves.',
    pairs: [['converging pointers', 'find two values with a target sum in a sorted array'], ['reader and writer pointers', 'move all zeroes to the end in place'], ['parallel pointers', 'merge two sorted arrays'], ['fixed sliding window', 'largest sum of k consecutive elements'], ['variable sliding window', 'longest substring without repeated characters']],
    explanation: 'Converging pointers use sorted order to discard elements. Reader and writer pointers compact an array in place. Parallel pointers walk two inputs in step. Windows track a contiguous run, either of fixed size or grown and shrunk on demand.',
    skills: ['two-pointers', 'sliding-window'],
  }),
  matchEx({
    slug: 'match-problem-structure', title: 'Pick the structure',
    prompt: 'Match each problem with the data structure that fits it best.',
    pairs: [['count how often each word appears', 'Map of counts'], ['check whether a value was already seen', 'Set'], ['match each closing bracket to its opener', 'stack'], ['serve requests in arrival order', 'queue'], ['sum the sizes of nested folders', 'recursion over a tree']],
    hints: ['"Most recent unclosed" is a strong hint.'],
    explanation: 'Maps store a value per key, and Sets answer membership. A stack gives the most recent item, and a queue gives the oldest. Nested data has a recursive shape, so recursion handles it naturally.',
    skills: ['hash-maps', 'stacks'],
  }),
  matchEx({
    slug: 'match-map-set-results', title: 'Map and Set results', difficulty: 2,
    prompt: 'Match each expression with its result.',
    pairs: [['`new Set([1, 1, 2]).size`', '2'], ['`new Set("banana").size`', '3'], ['`[...new Set([3, 1, 3])]`', '[3, 1]'], ['`new Map([["a", 1]]).get("b")`', 'undefined'], ['`(new Map().get("x") ?? 0) + 1`', '1']],
    hints: ['A Set built from a string holds its distinct characters.', 'Sets keep first-insertion order.'],
    explanation: 'Sets keep one copy of each value in first-seen order, so `"banana"` gives b, a, n. A missing Map key gives `undefined`, which `?? 0` turns into 0 before adding 1.',
    skills: ['sets', 'hash-maps'],
  }),
  matchEx({
    slug: 'match-stack-queue', title: 'Stacks and queues',
    prompt: 'Match each design with what it gives you.',
    pairs: [['array with push and pop', 'a stack: last in, first out'], ['array with push and shift', 'a queue with O(n) dequeue'], ['inbox and outbox stacks', 'a queue with amortized O(1) dequeue'], ['past and future stacks', 'undo and redo history'], ['dequeue, then enqueue again', 'round-robin turn taking']],
    explanation: 'Arrays are cheap at the end, so push and pop make a fast stack, while shift is O(n). Two stacks fix the queue cost. Two stacks also model undo and redo, and requeueing the front item models taking turns.',
    skills: ['stacks', 'queues'],
  }),
  matchEx({
    slug: 'match-recursion-terms', title: 'Recursion vocabulary',
    prompt: 'Match each term with its meaning.',
    pairs: [['base case', 'answers the smallest input directly'], ['recursive case', 'solves the problem using a smaller input'], ['call stack', 'holds calls that are waiting on sub-calls'], ['memoization', 'caches each result by its input'], ['RangeError: Maximum call stack size exceeded', 'the base case was never reached']],
    explanation: 'Recursion needs a base case and a shrinking recursive case. Waiting calls pile up on the call stack, and when the base case never arrives, the stack overflows. Memoization stops repeated subproblems from being solved twice.',
    skills: ['recursion', 'memoization'],
  }),
  matchEx({
    slug: 'match-tree-terms', title: 'Tree vocabulary',
    prompt: 'Match each tree term with its meaning for `{ value, children }` nodes.',
    pairs: [['leaf', 'a node with an empty children array'], ['depth', '1 plus the depth of the deepest child'], ['pre-order traversal', 'visit a node before its children'], ['node count', '1 plus the counts of every subtree'], ['path to a value', 'the values from the root down to that node']],
    explanation: 'Every tree measure follows the same shape: combine this node with the results of its children. Depth takes the maximum over children, count takes the sum, and a path keeps the one child branch that contains the target.',
    skills: ['trees'],
  }),
  matchEx({
    slug: 'match-sort-results', title: 'What sort returns', difficulty: 2,
    prompt: 'Match each expression with its result.',
    pairs: [['`[10, 9, 1].sort()`', '[1, 10, 9]'], ['`[10, 9, 1].sort((a, b) => a - b)`', '[1, 9, 10]'], ['`[1, 9, 10].sort((a, b) => b - a)`', '[10, 9, 1]'], ['`["bb", "a", "ccc"].sort((a, b) => a.length - b.length)`', '["a", "bb", "ccc"]'], ['`[3, 1, 2].sort(() => 0)`', '[3, 1, 2]']],
    hints: ['No comparator means string comparison.', 'A comparator that always returns 0 says every pair is equal.'],
    explanation: 'Without a comparator, numbers are compared as strings. `a - b` sorts ascending and `b - a` descending. Comparing lengths sorts by length. A comparator that always returns 0 keeps the original order, because the sort is stable.',
    skills: ['sorting', 'comparators'],
  }),
  matchEx({
    slug: 'match-sorting-ideas', title: 'Sorting ideas',
    prompt: 'Match each sorting idea with its description.',
    pairs: [['insertion sort', 'grows a sorted prefix; fast on nearly sorted data'], ['merge sort', 'sorts each half, then merges them in O(n log n)'], ['stable sort', 'equal elements keep their original order'], ['comparator returns a negative number', 'a goes before b'], ['sorting a copy with [...arr]', 'leaves the caller\'s array unchanged']],
    explanation: 'Insertion sort is O(n²) in the worst case but close to O(n) on nearly sorted input. Merge sort guarantees O(n log n). The comparator\'s sign decides the order, and copying first avoids the in-place mutation of `sort`.',
    skills: ['sorting'],
  }),
  matchEx({
    slug: 'match-systems-structures', title: 'Algorithms at scale',
    prompt: 'Match each systems technique with the idea behind it.',
    pairs: [['consistent hashing', 'a sorted ring searched with lowerBound and wrap-around'], ['virtual nodes', 'many ring positions per server to spread load'], ['Bloom filter', 'answers definitely not or maybe'], ['min-heap of size k', 'keeps the top k of a stream in O(k) memory'], ['k-way merge', 'combines sorted results from many shards'], ['timestamp window count', 'two binary searches over sorted times']],
    explanation: 'Each technique reuses a course idea at scale: binary search on a ring, membership with little memory, a heap for top-k, the parallel-pointer merge extended to k inputs, and a sliding window applied to time.',
    skills: ['system-design', 'partitioning'],
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, as long as you stay active.

At each checkpoint, **predict the next step before you reveal it**. For algorithms that usually means tracing by hand: write down the variables (\`lo\`, \`hi\`, the window, the stack) and update them as the code would.

### Worked example

Here is the habit in miniature. Trace \`maxWindowSum([4, 2, 7, 1], 2)\`.

1. Write down the state: the first window is \`[4, 2]\`, so \`sum = 6\` and \`best = 6\`.
2. Predict the next slide before reading on: 7 enters and 4 leaves, so \`sum = 6 + 7 - 4 = 9\`, and \`best = 9\`.
3. One more slide: 1 enters and 2 leaves, so \`sum = 8\`. \`best\` stays 9. Compare with the code's answer, 9.

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you won't learn much from the example.
- Tracing in your head without writing the variables down. Pointer algorithms change several values per step, and a written table catches mistakes.
- Using a large input. Small inputs make each step checkable.
`, [
  stepsEx({
    slug: 'worked-count-pairs', title: 'Counting the work in nested loops', difficulty: 1,
    prompt: 'Goal: find the Big-O of this function.\n\n```js\nfunction countPairs(items) {\n  let comparisons = 0;\n  for (let i = 0; i < items.length; i++) {\n    for (let j = i + 1; j < items.length; j++) comparisons++;\n  }\n  return comparisons;\n}\n```',
    steps: [
      { text: 'Count by hand for n = 4. The outer loop runs for i = 0, 1, 2, 3. The inner loop starts at `i + 1`, so it runs 3, 2, 1, then 0 times.',
        question: 'How many comparisons happen in total for n = 4?', options: ['6', '8', '16'], answer: 0 },
      { text: '3 + 2 + 1 + 0 = 6. In general the total is (n-1) + (n-2) + ... + 0 = `n * (n - 1) / 2`. For n = 4 that is 4 * 3 / 2 = 6.',
        question: 'What is the Big-O of `n * (n - 1) / 2`?', options: ['O(n²)', 'O(n)', 'O(n log n)'], answer: 0 },
      { text: 'Expanding gives `n²/2 - n/2`. Drop the constant 1/2 and the lower-order term, and O(n²) is left.',
        question: 'If n grows from 1,000 to 2,000, the work grows by about how much?', options: ['4 times', '2 times', '8 times'], answer: 0 },
      { text: 'n = 1,000 gives 499,500 comparisons and n = 2,000 gives 1,999,000, about 4 times as many. That is the signature of O(n²): double the input, quadruple the work. When this loop exists only to find matches, a Set or Map usually brings it down to O(n).' },
    ],
    hints: ['Add up how many times the inner loop runs for each value of i.'],
    explanation: 'The inner loop shrinks by one each time, so the total is a triangle number, `n(n-1)/2`. Constants and lower-order terms are dropped, leaving O(n²), which quadruples when the input doubles.',
    skills: ['big-o'],
  }),
  stepsEx({
    slug: 'worked-triple-reversal', title: 'Rotating in place with three reversals',
    prompt: 'Goal: rotate `[1, 2, 3, 4, 5]` right by `k = 7` in place, using O(1) extra space.',
    steps: [
      { text: 'First normalize k, because rotating by the length changes nothing.',
        question: 'What is `7 % 5`?', options: ['2', '7', '1'], answer: 0 },
      { text: 'k = 2, so the goal is `[4, 5, 1, 2, 3]`. Step one: reverse the whole array with the two-pointer reverse, giving `[5, 4, 3, 2, 1]`.',
        question: 'Next, reverse only the first k = 2 elements. What is the array now?', options: ['`[4, 5, 3, 2, 1]`', '`[5, 4, 1, 2, 3]`', '`[4, 5, 1, 2, 3]`'], answer: 0 },
      { text: 'The first two elements become `4, 5`, already in their final order. Finally, reverse the rest (indexes 2 to 4).',
        question: 'What is the result?', options: ['`[4, 5, 1, 2, 3]`', '`[4, 5, 3, 2, 1]`'], answer: 0 },
      { text: 'Reversing `3, 2, 1` gives `1, 2, 3`. Final version:\n\n```js\nfunction reverse(arr, left, right) {\n  while (left < right) {\n    [arr[left], arr[right]] = [arr[right], arr[left]];\n    left++; right--;\n  }\n}\nfunction rotateInPlace(arr, k) {\n  const n = arr.length;\n  if (n === 0) return arr;\n  k = k % n;\n  reverse(arr, 0, n - 1);\n  reverse(arr, 0, k - 1);\n  reverse(arr, k, n - 1);\n  return arr;\n}\n```\n\nEach element is swapped a constant number of times: O(n) time and O(1) extra space.' },
    ],
    hints: ['Reversing everything puts the last k elements at the front, but backwards.'],
    explanation: 'The full reversal moves the last k elements to the front in reverse order. Reversing each part separately fixes the order inside both parts. Normalizing k first handles rotations larger than the array.',
    skills: ['two-pointers', 'array-manipulation'],
  }),
  stepsEx({
    slug: 'worked-two-sum-trace', title: 'Tracing converging pointers',
    prompt: 'Goal: trace `twoSumSorted([1, 2, 4, 7, 11], 9)` and explain why no valid pair is skipped.',
    steps: [
      { text: 'Start with `lo = 0` (value 1) and `hi = 4` (value 11). The sum is 12.',
        question: 'The sum 12 is too big. Which pointer moves?', options: ['`hi` moves left', '`lo` moves right', 'Both move'], answer: 0 },
      { text: 'A smaller sum needs a smaller value, so `hi` becomes 3 (value 7). 11 can be discarded for good: even paired with the smallest value, 1, it was too big. Now the sum is 1 + 7 = 8.',
        question: 'The sum 8 is too small. Which pointer moves?', options: ['`lo` moves right', '`hi` moves left'], answer: 0 },
      { text: '`lo` becomes 1 (value 2). Value 1 can be discarded: even paired with the largest remaining value, 7, it was too small.',
        question: 'What does the function return now?', options: ['`[1, 3]`', '`[0, 3]`', '`null`'], answer: 0 },
      { text: '2 + 7 = 9, so it returns `[1, 3]` after three probes instead of checking all 10 pairs. Each step discards one value that provably cannot be part of any answer, which is why the pass is O(n) and still correct. This argument needs sorted input.' },
    ],
    hints: ['In a sorted array, bigger values are to the right.'],
    explanation: 'Each comparison proves that one end value cannot be part of a solution, so that pointer moves past it. Discarding one element per step gives a single O(n) pass instead of O(n²) pair checks.',
    skills: ['two-pointers'],
  }),
  stepsEx({
    slug: 'worked-longest-unique', title: 'A variable-size window',
    prompt: 'Goal: `longestUnique("abcabcbb")` returns 3, the length of the longest substring with no repeated characters.',
    steps: [
      { text: 'Keep a window `s[left..right]` and a Set of its characters. Grow `right` one step at a time: `a`, `b`, `c`. The window is `"abc"` and the best length is 3.',
        question: 'At `right = 3` the character is `a`, which is already in the window. What must happen?', options: ['Shrink from the left until the old `a` leaves', 'Empty the whole window', 'Skip the new `a`'], answer: 0 },
      { text: 'Remove `s[0]` (`a`) and move `left` to 1, then add the new `a`. The window is `"bca"`, still length 3.',
        question: 'At `right = 4` the character is `b`. After shrinking and adding it, what is the window?', options: ['`"cab"`', '`"bcab"`', '`"b"`'], answer: 0 },
      { text: 'Removing `s[1]` (`b`) makes room, and the window becomes `"cab"`. The pattern continues to the end, and the best stays 3.',
        question: 'What is the time complexity?', options: ['O(n), because each character enters and leaves the window at most once', 'O(n²), because of the inner while loop'], answer: 0 },
      { text: 'The inner loop looks nested, but `left` only ever moves forward, so across the whole run it moves at most n times. Final version:\n\n```js\nfunction longestUnique(s) {\n  const seen = new Set();\n  let left = 0, best = 0;\n  for (let right = 0; right < s.length; right++) {\n    while (seen.has(s[right])) seen.delete(s[left++]);\n    seen.add(s[right]);\n    best = Math.max(best, right - left + 1);\n  }\n  return best;\n}\n```' },
    ],
    hints: ['The window must always contain distinct characters.'],
    explanation: 'The window grows on the right and shrinks on the left only as much as needed to restore the rule. Both pointers only move forward, so the total work is O(n) even with the inner loop.',
    skills: ['sliding-window', 'sets'],
  }),
  stepsEx({
    slug: 'worked-group-anagrams', title: 'Grouping by a canonical key',
    prompt: 'Goal: `groupAnagrams(["eat", "tea", "tan", "ate", "nat"])` returns `[["eat", "tea", "ate"], ["tan", "nat"]]`.',
    steps: [
      { text: 'Choose a key that is identical for all anagrams: the sorted letters. `"eat"` becomes `"aet"`.',
        question: 'What is the key for `"tan"`?', options: ['`"ant"`', '`"tan"`', '`"nta"`'], answer: 0 },
      { text: 'Walk the words once. For each one, compute its key, create the bucket on first sight, and push the word.',
        question: 'After all five words, what does the bucket for `"ant"` hold?', options: ['`["tan", "nat"]`', '`["tan"]`', '`["nat", "tan"]`'], answer: 0 },
      { text: 'Words are appended in input order, so `"tan"` comes before `"nat"`. The result is the Map\'s values.',
        question: 'How many times is each word visited?', options: ['Once', 'Once for every other word'], answer: 0 },
      { text: 'One pass, with a sort of each word\'s letters. Comparing every pair with an `isAnagram` check would be O(n²) comparisons. Final version:\n\n```js\nfunction groupAnagrams(words) {\n  const groups = new Map();\n  for (const w of words) {\n    const key = [...w].sort().join("");\n    if (!groups.has(key)) groups.set(key, []);\n    groups.get(key).push(w);\n  }\n  return [...groups.values()];\n}\n```' },
    ],
    hints: ['Anagrams have the same letters in a different order.'],
    explanation: 'A canonical key turns "which items belong together?" into a single pass with a Map of arrays. Each word is processed once, instead of being compared with every other word.',
    skills: ['hash-maps'],
  }),
  stepsEx({
    slug: 'worked-balanced-brackets', title: 'Tracing a bracket stack',
    prompt: 'Goal: trace `isBalanced` on `"([)]"` and `"([])"`.\n\n```js\nfunction isBalanced(str) {\n  const pairs = { ")": "(", "]": "[", "}": "{" };\n  const stack = [];\n  for (const ch of str) {\n    if (ch === "(" || ch === "[" || ch === "{") stack.push(ch);\n    else if (pairs[ch]) {\n      if (stack.pop() !== pairs[ch]) return false;\n    }\n  }\n  return stack.length === 0;\n}\n```',
    steps: [
      { text: 'For `"([)]"`: `(` is pushed, then `[` is pushed. The stack is `["(", "["]`.',
        question: 'The next character is `)`. What does `stack.pop()` return?', options: ['`"["`', '`"("`', '`undefined`'], answer: 0 },
      { text: 'The top is `[`, but `)` needs `(`. The function returns `false`: the brackets cross instead of nesting.',
        question: 'What does `isBalanced("([])")` return?', options: ['`true`', '`false`'], answer: 0 },
      { text: 'For `"([])"`: push `(`, push `[`, then `]` pops `[` (a match) and `)` pops `(` (a match). The stack ends empty, so the result is `true`.',
        question: 'What does `isBalanced("(()")` return?', options: ['`false`, because one `(` is left on the stack', '`true`, because no closer mismatched'], answer: 0 },
      { text: 'No closer mismatched, but one opener was never closed, and the final `stack.length === 0` check catches it. A stack works here because the most recently opened bracket must always close first: last in, first out.' },
    ],
    hints: ['A closer may only close the most recent unclosed opener.'],
    explanation: 'The stack top is always the most recent unclosed opener, which is the only one a closer may match. Mismatches fail during the loop, and leftover openers fail the final emptiness check.',
    skills: ['stacks'],
  }),
  stepsEx({
    slug: 'worked-two-stack-queue', title: 'Tracing a two-stack queue',
    prompt: 'Goal: trace a queue built from an `inbox` and an `outbox` stack. Enqueue pushes onto `inbox`; dequeue pops from `outbox`, flipping the inbox over only when the outbox is empty.',
    steps: [
      { text: 'Enqueue 1, 2, 3. The inbox is `[1, 2, 3]` and the outbox is empty. Now dequeue: the outbox is empty, so pop everything from the inbox onto it.',
        question: 'What is the outbox after the flip?', options: ['`[3, 2, 1]`', '`[1, 2, 3]`'], answer: 0 },
      { text: 'Popping from the inbox takes 3 first, so the outbox becomes `[3, 2, 1]` with 1 on top. Dequeue pops 1, the oldest element. Now enqueue 4, so the inbox is `[4]`.',
        question: 'What does the next dequeue return?', options: ['2', '4', '3'], answer: 0 },
      { text: 'The outbox `[3, 2]` is not empty, so there is no flip, and pop returns 2. Element 4 waits in the inbox until the outbox runs out.',
        question: 'Over its whole life, how many times is each element moved from the inbox to the outbox?', options: ['At most once', 'Once per dequeue'], answer: 0 },
      { text: 'Each element is pushed once, moved once, and popped once. A single dequeue can be slow when it flips, but the total work over n operations is O(n), so each operation is **amortized** O(1). That beats `shift`, which is O(n) every time.' },
    ],
    hints: ['Moving items from one stack to another reverses their order.'],
    explanation: 'The flip reverses the inbox, putting the oldest element on top of the outbox. Flipping only when the outbox is empty preserves FIFO order and guarantees each element moves once, which gives amortized O(1).',
    skills: ['queues', 'stacks'],
  }),
  stepsEx({
    slug: 'worked-memo-fib', title: 'Counting calls with and without memoization',
    prompt: 'Goal: see why naive recursive Fibonacci is slow and how memoization fixes it.\n\n```js\nfunction fib(n) {\n  if (n <= 1) return n;\n  return fib(n - 1) + fib(n - 2);\n}\n```',
    steps: [
      { text: 'Count the calls. `fib(0)` and `fib(1)` are one call each.',
        question: 'How many calls does `fib(2)` make in total, including itself?', options: ['3', '2', '4'], answer: 0 },
      { text: '`fib(2)` calls `fib(1)` and `fib(0)`: 3 calls. In general, calls(n) = 1 + calls(n-1) + calls(n-2). So calls(3) = 1 + 3 + 1 = 5 and calls(4) = 1 + 5 + 3 = 9.',
        question: 'How many calls does `fib(5)` make?', options: ['15', '10', '9'], answer: 0 },
      { text: 'calls(5) = 1 + 9 + 5 = 15. The count roughly doubles each level: O(2^n). Now add a shared cache: `fib(n, memo = new Map())` checks `memo.has(n)` before recursing and stores each result.',
        question: 'With the shared cache, how many calls does `fib(5)` make?', options: ['9: each n is computed once, plus a few cache hits', '15: the same as before', '1'], answer: 0 },
      { text: 'The first path goes `fib(5)`, `fib(4)`, `fib(3)`, `fib(2)`, `fib(1)`, `fib(0)`. Then `fib(3)` calls `fib(1)`, and the later calls to `fib(2)` and `fib(3)` are cache hits. That is 9 calls, and the count grows about 2 per level: O(n).\n\n```js\nfunction fib(n, memo = new Map()) {\n  if (n <= 1) return n;\n  if (memo.has(n)) return memo.get(n);\n  const result = fib(n - 1, memo) + fib(n - 2, memo);\n  memo.set(n, result);\n  return result;\n}\n```' },
    ],
    hints: ['Write the call count as a formula of the two smaller counts.'],
    explanation: 'Naive Fibonacci recomputes the same subproblems over and over, so its call count grows exponentially. A cache shared by every call computes each n once and turns the work linear.',
    skills: ['recursion', 'memoization'],
  }),
  stepsEx({
    slug: 'worked-path-to', title: 'Finding a path in a tree',
    prompt: 'Goal: `pathTo(tree, 5)` returns `[1, 2, 5]` for a tree with root 1, whose children are 2 (with children 4 and 5) and 3. It returns `null` when the value is absent.',
    steps: [
      { text: 'Base case: if `node.value === target`, the path is just `[node.value]`. A leaf that does not match has no children to search.',
        question: 'What should `pathTo(leaf4, 5)` return?', options: ['`null`', '`[4]`', '`[]`'], answer: 0 },
      { text: 'Recursive case: try each child. If a child returns a path, put this node\'s value in front of it.',
        question: 'At node 2, child 5 returns `[5]`. What does node 2 return?', options: ['`[2, 5]`', '`[5, 2]`', '`[5]`'], answer: 0 },
      { text: 'Node 2 returns `[2, 5]`, and the root puts 1 in front: `[1, 2, 5]`. The search stops at the first child that finds the target, so node 3 is never visited.',
        question: 'What does `pathTo(tree, 9)` return?', options: ['`null`', '`[1]`', '`[]`'], answer: 0 },
      { text: 'No child returns a path, so every level returns `null`. Final version:\n\n```js\nfunction pathTo(node, target) {\n  if (node.value === target) return [node.value];\n  for (const child of node.children) {\n    const sub = pathTo(child, target);\n    if (sub) return [node.value, ...sub];\n  }\n  return null;\n}\n```' },
    ],
    hints: ['Each level only adds its own value to a path a child found.'],
    explanation: 'The recursion treats every child as the root of a smaller tree. A path is built on the way back up: each level prepends its value to the path its child returned, and `null` means "not in this subtree".',
    skills: ['trees', 'recursion'],
  }),
  stepsEx({
    slug: 'worked-merge-sort', title: 'Merge sort step by step',
    prompt: 'Goal: sort `[5, 2, 4, 1]` with merge sort.',
    steps: [
      { text: 'Split the array in half: `[5, 2]` and `[4, 1]`. Sort each half recursively. The base case is an array of length 0 or 1, which is already sorted.',
        question: 'What does sorting `[5, 2]` produce?', options: ['`[2, 5]`', '`[5, 2]`'], answer: 0 },
      { text: '`[5, 2]` splits into `[5]` and `[2]`, which merge into `[2, 5]`. Likewise `[4, 1]` becomes `[1, 4]`. Now merge the two sorted halves with parallel pointers.',
        question: 'Comparing the fronts, 2 and 1, which value is output first?', options: ['1', '2'], answer: 0 },
      { text: 'Take the smaller front each time: 1, then 2, then 4, then 5. The result is `[1, 2, 4, 5]`.',
        question: 'What is the time complexity of merge sort?', options: ['O(n log n)', 'O(n²)', 'O(n)'], answer: 0 },
      { text: 'Halving gives about log n levels, and merging all the pieces on one level is O(n), so the total is O(n log n). Final version, reusing the merge from the two-pointer lesson:\n\n```js\nfunction mergeSort(arr) {\n  if (arr.length <= 1) return arr;\n  const mid = Math.floor(arr.length / 2);\n  const left = mergeSort(arr.slice(0, mid));\n  const right = mergeSort(arr.slice(mid));\n  return mergeSorted(left, right);\n}\n```' },
    ],
    hints: ['Sorting a half is the same problem on a smaller input.'],
    explanation: 'Merge sort combines recursion (sort each half) with the parallel-pointer merge. The work per level is linear and there are about log n levels, which gives O(n log n) in every case.',
    skills: ['sorting', 'recursion'],
  }),
  stepsEx({
    slug: 'worked-search-range', title: 'Counting with two bound searches',
    prompt: 'Goal: in the sorted array `[1, 3, 3, 3, 5]`, find where the run of 3s starts and ends, and how many there are.',
    steps: [
      { text: 'Run `lowerBound` for 3: `lo = 0, hi = 5`. mid 2 holds 3, which is `>= 3`, so `hi = 2`. mid 1 holds 3, so `hi = 1`. mid 0 holds 1, which is too small, so `lo = 1`.',
        question: 'What does `lowerBound` return?', options: ['1', '0', '2'], answer: 0 },
      { text: 'The run starts at index 1. Now `upperBound` for 3, the first index with a value `> 3`: mid 2 holds 3 (not greater), so `lo = 3`. mid 4 holds 5, so `hi = 4`. mid 3 holds 3, so `lo = 4`.',
        question: 'What does `upperBound` return?', options: ['4', '3', '5'], answer: 0 },
      { text: 'The run covers indexes 1 to 3 (upperBound minus 1), and the count is 4 - 1 = 3.',
        question: 'For target 4, which is absent, both bounds return 4. What is the count?', options: ['0', '1', '-1'], answer: 0 },
      { text: 'Equal bounds mean an empty run. Final version:\n\n```js\nfunction searchRange(arr, t) {\n  const first = lowerBound(arr, t);\n  const end = upperBound(arr, t);\n  return end > first ? [first, end - 1] : [-1, -1];\n}\n```\n\nTwo O(log n) searches answer existence, position, and count.' },
    ],
    hints: ['The two bounds differ only in `>=` versus `>`.'],
    explanation: 'lowerBound finds where the run of equal values starts and upperBound finds where it ends. Their difference is the count, and equal bounds mean the value is absent.',
    skills: ['binary-search'],
  }),
  stepsEx({
    slug: 'worked-ring-lookup', title: 'Looking up a key on a hash ring',
    prompt: 'Goal: on the ring `[[10, "A"], [40, "B"], [70, "C"]]` (sorted node positions), find which node owns each key point. A point belongs to the first node at or after it, wrapping past the end.',
    steps: [
      { text: 'For point 35, run `lowerBound` on the positions: the first position `>= 35` is 40.',
        question: 'Which node owns point 35?', options: ['B', 'A', 'C'], answer: 0 },
      { text: 'B owns it. For point 95, no position is `>= 95`, so lowerBound returns 3, which equals `ring.length`.',
        question: 'Which node owns point 95?', options: ['A, because the ring wraps around', 'C, the last node', 'No node'], answer: 0 },
      { text: 'Past the last position, the ring wraps to index 0, so A owns 95. Now add a node D at position 55.',
        question: 'Which points change owner?', options: ['Only points 41 to 55, which move from C to D', 'Most points on the ring', 'Points 56 to 70'], answer: 0 },
      { text: 'Only the keys between B and the new node move. Every other key keeps its owner. With `hash % N`, going from 3 to 4 nodes would move most keys. Final lookup:\n\n```js\nfunction ringLookup(ring, point) {\n  let lo = 0, hi = ring.length;\n  while (lo < hi) {\n    const mid = Math.floor((lo + hi) / 2);\n    if (ring[mid][0] < point) lo = mid + 1;\n    else hi = mid;\n  }\n  return ring[lo === ring.length ? 0 : lo][1];\n}\n```' },
    ],
    hints: ['The lookup is lowerBound plus one extra rule for the end of the ring.'],
    explanation: 'Consistent hashing reuses lowerBound on a sorted ring, with wrap-around for points past the last node. Adding a node only moves the keys in its new arc, which is why caches built this way keep most of their hits when they scale.',
    skills: ['system-design', 'binary-search'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
