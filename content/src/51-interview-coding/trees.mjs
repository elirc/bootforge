import { lesson, quiz, outputEx, spotEx, stepsEx, retrieve, code } from '../_lib.mjs';
import { drill, casesFrom } from './_kit.mjs';

// Trees and recursion (wave 15, c18): the tree patterns that Algorithms (course 18, archived) taught and this course
// lacked, in interview form. Trees are plain objects { value, left, right } with null for a missing child.

const T = (value, left = null, right = null) => ({ value, left, right });
// A small BST and an unbalanced tree, reused by the cases.
const BST = T(8, T(3, T(1), T(6, T(4), T(7))), T(10, null, T(14, T(13))));
const LINE = T(1, null, T(2, null, T(3, null, T(4))));
const NOT_BST = T(5, T(1), T(6, T(4), T(7))); // 4 sits right of 5's subtree root but is smaller than 5

const depthSol = code`
  export function maxDepth(node) {
    if (!node) return 0;
    return 1 + Math.max(maxDepth(node.left), maxDepth(node.right));
  }`;

const pathSol = code`
  export function pathTo(node, target) {
    if (!node) return [];
    if (node.value === target) return [node.value];
    for (const child of [node.left, node.right]) {
      const rest = pathTo(child, target);
      if (rest.length) return [node.value, ...rest];
    }
    return [];
  }`;

const levelSol = code`
  export function levelOrder(root) {
    const levels = [];
    let queue = root ? [root] : [];
    while (queue.length) {
      levels.push(queue.map((n) => n.value));
      const next = [];
      for (const n of queue) {
        if (n.left) next.push(n.left);
        if (n.right) next.push(n.right);
      }
      queue = next;
    }
    return levels;
  }`;

const bstSol = code`
  export function isValidBST(node, lo = -Infinity, hi = Infinity) {
    if (!node) return true;
    if (node.value <= lo || node.value >= hi) return false;
    return isValidBST(node.left, lo, node.value) && isValidBST(node.right, node.value, hi);
  }`;

const lcaSol = code`
  export function lowestCommonAncestor(root, a, b) {
    let node = root;
    while (node) {
      if (a < node.value && b < node.value) node = node.left;
      else if (a > node.value && b > node.value) node = node.right;
      else return node.value;
    }
    return null;
  }`;

const diameterSol = code`
  export function diameter(root) {
    let best = 0;
    const height = (node) => {
      if (!node) return 0;
      const l = height(node.left);
      const r = height(node.right);
      best = Math.max(best, l + r);
      return 1 + Math.max(l, r);
    };
    height(root);
    return best;
  }`;

export const treesLesson = lesson('trees', 'Trees: Recursion and Traversal', `
## A tree question is a recursion question

Interviewers like binary trees because they test whether you can **trust recursion**. You met recursion in [Functions: recursion](/lesson/functions-deep/applied-patterns/recursion): a base case, and a smaller subproblem on every call. On a binary tree that becomes a base case for an empty subtree (\`null\`), one recursive call per child whose answer you trust, and a **combine** step that builds this node's answer from the two child answers (\`1 + max\`, concatenate, both true).

Trees here are plain objects: \`{ value, left, right }\`, with \`null\` for a missing child.

\`\`\`js
function maxDepth(node) {
  if (!node) return 0;                                    // base case
  return 1 + Math.max(maxDepth(node.left), maxDepth(node.right)); // recurse + combine
}
\`\`\`

### Depth first or breadth first?

- **DFS** (recursion, or an explicit stack) follows one branch to the bottom first. Use it for paths, sums, validation and anything that combines child answers. Pre-order visits the node before its children, in-order between them (a BST in-order walk is sorted), post-order after them.
- **BFS** (a queue) visits the tree **level by level**. Use it for "each level", "the shallowest node that ...", or "the right side view". It is the same BFS as on a grid, without the visited set (a tree has no cycles).

### Binary search trees carry a range

In a BST every value in the left subtree is smaller than the node and every value in the right subtree is larger. Checking only a node's direct children is the classic wrong answer: a grandchild can break an ancestor's rule. Pass the allowed range down instead: the left child inherits \`(lo, node.value)\` and the right child \`(node.value, hi)\`.

The same ordering makes "lowest common ancestor of a and b" a walk from the root: go left while both are smaller, right while both are larger, and stop at the first node that splits them.

### Say the cost

A traversal touches each node once: **O(n) time**. Recursion uses the call stack: **O(h) space**, where h is the height, so O(log n) for a balanced tree and O(n) for a tree that is really a linked list. Mention that a very deep tree can overflow the stack and that an explicit stack avoids it.

### Common mistakes

- Forgetting the \`null\` base case, then reading \`.left\` of null.
- Validating a BST with only parent-child comparisons.
- Returning from the first recursive call when the answer might be in the other subtree.
- Mixing up depth (nodes on the longest root-to-leaf path) and diameter (edges on the longest path between any two nodes).
`, [
  retrieve('functions-deep/applied-patterns/recursion-base-case', outputEx({
    slug: 'output-reply-count', title: 'Count a reply thread', difficulty: 1,
    prompt: 'A comment thread is a tree of replies. Predict the output.',
    code: code`
      const thread = { text: 'root', replies: [{ text: 'a', replies: [] }, { text: 'b', replies: [{ text: 'c', replies: [] }] }] };
      function count(node) {
        let total = 1;
        for (const reply of node.replies) total += count(reply);
        return total;
      }
      console.log(count(thread), count(thread.replies[0]));`,
    hints: ['A comment with no replies is the base case: the loop does not run.'],
    explanation: 'Each call counts its own comment and adds the counts of its replies, so the thread has 4 comments and the reply "a" (no replies) counts 1. The base case needs no `if` here: an empty `replies` array simply ends the loop. Binary trees use the same shape with exactly two children, either of which may be `null`.',
    skills: ['problem-solving'],
  })),
  quiz({
    slug: 'quiz-bst-local-check',
    prompt: 'A candidate validates a BST by checking, at every node, that `left.value < node.value < right.value`. Why does the interviewer push back?',
    options: [
      'It visits every node twice, so it is O(n²) on a balanced tree',
      'A deeper node can break an ancestor\'s range unnoticed',
      'Recursion cannot be used on trees deeper than about 10,000 levels',
      'Equal values must go to the left, and this check sends them right',
    ],
    answer: 1,
    hints: ['Picture a value in the right subtree of the root that is smaller than the root itself.'],
    explanation: 'The BST rule is about whole subtrees, not children. In `5 → right 6 → left 4`, every parent-child pair is in order, yet 4 sits in the right subtree of 5. Passing the allowed `(lo, hi)` range down catches it. The check is still O(n), and the duplicate rule depends on the problem statement.',
    skills: ['problem-solving'],
  }),
  outputEx({
    slug: 'output-tree-orders',
    prompt: 'Three depth-first orders over the same tree. Predict the output.',
    code: code`
      const T = (value, left = null, right = null) => ({ value, left, right });
      const root = T(2, T(1), T(4, T(3), T(5)));
      const pre = [], ino = [], post = [];
      function walk(n) {
        if (!n) return;
        pre.push(n.value);
        walk(n.left);
        ino.push(n.value);
        walk(n.right);
        post.push(n.value);
      }
      walk(root);
      console.log(pre.join(' '));
      console.log(ino.join(' '));
      console.log(post.join(' '));`,
    hints: ['Pre-order records a node before its children, post-order after both.', 'This tree is a BST, so one of the orders comes out sorted.'],
    explanation: 'Pre-order records the root first (2 1 4 3 5), in-order records each node between its subtrees (1 2 3 4 5, sorted, because the tree is a BST), and post-order records it after both subtrees (1 3 5 4 2). Which order you need follows from when the node\'s own work must happen.',
    skills: ['problem-solving'],
  }),
  stepsEx({
    slug: 'worked-path-to',
    title: 'Narrating "path from the root to a value"',
    prompt: 'Problem: return the values on the path from the root to the node holding `target`, or `[]` if it is not in the tree (any binary tree, not a BST). Follow the narration.',
    steps: [
      { text: '**Clarify.** "Values are unique? Then there is at most one path. An empty tree or a missing target gives `[]`."',
        question: 'What should `pathTo(null, target)` return?', options: ['`null`, so the caller can tell it apart from a found path', '`[]`: an empty subtree contains no path', '`[target]`, since the search ended there'], answer: 1 },
      { text: '**Recurse.** "If this node holds the target, the path is just `[node.value]`. Otherwise ask the left child, then the right child."',
        question: 'The left child returns `[]`. What next?', options: ['Return `[]`: the target is not below this node', 'Ask the right child before giving up', 'Return `[node.value]` as a partial path'], answer: 1 },
      { text: '**Combine.** "When a child returns a non-empty path, put this node\'s value in front: `[node.value, ...rest]`."',
        question: 'In `1 → (2 → 4, 5), 3`, what is the path to 5?', options: ['[1, 2, 5]', '[2, 5]', '[1, 2, 4, 5]'], answer: 0 },
      { text: '**Test and cost.** The root itself gives `[root.value]`; a missing value gives `[]`. Each node is visited at most once: O(n) time, O(h) stack for the height h.\n\n```js\nfunction pathTo(node, target) {\n  if (!node) return [];\n  if (node.value === target) return [node.value];\n  for (const child of [node.left, node.right]) {\n    const rest = pathTo(child, target);\n    if (rest.length) return [node.value, ...rest];\n  }\n  return [];\n}\n```' },
    ],
    hints: ['Each step answers "what would I say next?"'],
    explanation: 'The narration fixes the base case first, then trusts the recursive call and only decides how to combine. The bug it avoids is returning the left result unconditionally, which loses every target that lives in a right subtree.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'tree-depth', title: 'Maximum depth', difficulty: 1,
    prompt: 'Export `maxDepth(node)`. Return the number of nodes on the longest path from `node` down to a leaf; an empty tree (`null`) has depth 0. Trees are `{ value, left, right }` objects with `null` children.',
    fn: 'maxDepth', params: 'node', sol: depthSol,
    cases: casesFrom(depthSol, 'maxDepth', [[BST], [null], [T(1)], [LINE], [T(1, T(2, T(3)), T(4))]]),
    hints: ['What is the depth of an empty tree?', 'A node adds 1 to the deeper of its two subtrees.'],
    why: 'The base case (null → 0) and the combine step (1 + the larger child depth) are the whole solution. `LINE`, a tree that only goes right, shows why the answer is the longest path, not the count of left children: it has depth 4.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'path-to', title: 'Path to a value',
    prompt: 'Export `pathTo(node, target)`. Return the array of values from the root down to the node whose value is `target`, or `[]` if no node has it. Values are unique; the tree is **not** necessarily a BST.',
    fn: 'pathTo', params: 'node, target', sol: pathSol,
    cases: casesFrom(pathSol, 'pathTo', [[BST, 7], [BST, 13], [BST, 8], [BST, 99], [null, 1], [T(1, T(2, T(4), T(5)), T(3)), 5], [T(1, T(2), T(3, T(6))), 6]]),
    hints: ['Check this node, then ask each child.', 'Only prepend this node\'s value when a child found the target.'],
    why: 'Recursion returns an empty array for "not here", so the caller can try the other child. The case `[1, 2, 3 → 6]` (target in the right subtree) fails any version that returns the left result without checking it.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'level-order', title: 'Level by level',
    prompt: 'Export `levelOrder(root)`. Return an array of levels, each an array of the values on that level from left to right. An empty tree returns `[]`.',
    fn: 'levelOrder', params: 'root', sol: levelSol,
    cases: casesFrom(levelSol, 'levelOrder', [[BST], [null], [T(1)], [LINE], [T(1, T(2, T(4)), T(3, null, T(5)))]]),
    hints: ['Process the queue one whole level at a time.', 'Collect the next level\'s nodes in a new array, then swap it in.'],
    why: 'BFS with a queue visits nodes in level order; processing one level per loop iteration gives the grouping for free. Unlike a grid BFS, there is no visited set: a tree has no cycles.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'is-valid-bst', title: 'Is it a search tree?',
    prompt: 'Export `isValidBST(node)`. Return `true` if every value in each left subtree is **smaller** than its node and every value in each right subtree is **larger** (no duplicates allowed). An empty tree is valid.',
    fn: 'isValidBST', params: 'node', sol: bstSol,
    cases: casesFrom(bstSol, 'isValidBST', [[BST], [NOT_BST], [null], [T(2, T(2))], [T(2, T(1), T(3))], [T(10, T(5, null, T(12)), T(15))], [LINE]]),
    hints: ['A node in the right subtree of 5 must be larger than 5, however deep it is.', 'Pass the allowed range `(lo, hi)` down the recursion.'],
    why: 'Carrying the range down is what makes the check correct: the left child narrows `hi` to the node\'s value and the right child narrows `lo`. `NOT_BST` and `10 → left 5 → right 12` both pass a parent-child check and fail the range check.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'lca-bst', title: 'Lowest common ancestor in a BST',
    prompt: 'Export `lowestCommonAncestor(root, a, b)`. `root` is a valid BST that contains both values `a` and `b`. Return the value of their lowest common ancestor (a node counts as its own ancestor). Aim for O(h) time.',
    fn: 'lowestCommonAncestor', params: 'root, a, b', sol: lcaSol,
    cases: casesFrom(lcaSol, 'lowestCommonAncestor', [[BST, 4, 7], [BST, 1, 7], [BST, 13, 3], [BST, 6, 4], [BST, 14, 13], [T(2, T(1)), 1, 2]]),
    hints: ['If both values are smaller than the node, where must the answer be?', 'Stop at the first node where the two values split (or one of them is the node).'],
    why: 'The BST ordering tells you which side both values are on, so you walk one path from the root instead of searching the whole tree: O(h). The case `(6, 4)` checks the "a node is its own ancestor" rule.',
    skills: ['problem-solving'],
  }),
  spotEx({
    slug: 'spot-bst-children-only', title: 'A validator that trusts its children',
    prompt: '`isValidBST` returns `true` for the tree `5 → left 1, right 6 → (left 4, right 7)`, which is not a BST. Click the line that causes it.',
    code: code`
      function isValidBST(node) {
        if (!node) return true;
        if (node.left && node.left.value >= node.value) return false;
        if (node.right && node.right.value <= node.value) return false;
        return isValidBST(node.left) && isValidBST(node.right);
      }`,
    bugLines: [5],
    hints: ['Which information does the recursive call lose?'],
    explanation: 'Lines 3 and 4 compare only parent and child, and line 5 recurses without the range the ancestors imposed. When the call reaches 6, it no longer knows that everything below must also be larger than 5, so 4 slips through. Pass `(lo, hi)` into the recursive calls.',
    skills: ['debugging', 'problem-solving'],
  }),
  drill({
    slug: 'tree-diameter', title: 'Diameter of a tree',
    prompt: 'Export `diameter(root)`. Return the number of **edges** on the longest path between any two nodes (the path does not have to pass through the root). An empty tree or a single node has diameter 0.',
    fn: 'diameter', params: 'root', sol: diameterSol,
    cases: casesFrom(diameterSol, 'diameter', [[BST], [null], [T(1)], [LINE], [T(1, T(2, T(4, T(6)), T(5, null, T(7))), T(3))]]),
    hints: ['At each node, the longest path through it is left height + right height.', 'Return the height to the parent, and keep the best path in an outer variable.'],
    why: 'One post-order pass returns each subtree\'s height while updating the best `left + right`. The last case has its longest path (6-4-2-5-7) entirely inside the left subtree, which catches answers that only measure paths through the root.',
    skills: ['problem-solving'],
  }),
]);
