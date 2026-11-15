import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill } from './_kit.mjs';
import { gridExtras, graphExtras } from './w16-key-ideas.mjs';

const C = 'interview-coding/graphs-grids';

// ---------------------------------------------------------------- Lesson 1

const grids = lesson('grid-search', 'Grids as Graphs', `
## Every cell is a node

A grid problem is a graph problem in disguise. Each cell is a node, and its neighbours are the cells up, down, left, and right (sometimes diagonals too). You rarely build the graph. You compute neighbours on the fly with a **directions array** and a bounds check.

Pick the traversal by the question:

- **DFS** (recursion or a stack) when you need to visit everything connected: count islands, measure an area, fill a region.
- **BFS** (a queue) when you need the **fewest steps**. BFS visits cells in order of distance, so the first time it reaches the target is the shortest path in an unweighted grid.
- **Multi-source BFS** when many cells spread at once, like rot or fire: put every source in the queue at distance 0.

Always mark a cell visited **when you add it** to the queue or stack, not when you take it out, or the same cell is added many times.

### Worked example: count islands

*\`"1"\` is land, \`"0"\` is water. Count groups of land connected up/down/left/right.*

**Narrate:** "Scan every cell. When I find unvisited land, that is a new island, and I flood the whole island so I never count it again. Each cell is visited once: O(rows × cols)."

\`\`\`js
function numIslands(grid) {
  const rows = grid.length, cols = rows ? grid[0].length : 0;
  const seen = new Set();
  const flood = (r, c) => {
    if (r < 0 || c < 0 || r >= rows || c >= cols) return;
    if (grid[r][c] !== '1' || seen.has(r * cols + c)) return;
    seen.add(r * cols + c);
    flood(r + 1, c); flood(r - 1, c); flood(r, c + 1); flood(r, c - 1);
  };
  let count = 0;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      if (grid[r][c] === '1' && !seen.has(r * cols + c)) { count++; flood(r, c); }
  return count;
}
\`\`\`

The key \`r * cols + c\` turns a cell into one number for the Set. The bounds check comes **first**, before reading \`grid[r][c]\`.

### Common mistakes

- Reading \`grid[r][c]\` before checking bounds, which crashes on \`grid[-1]\` or \`grid[rows]\`.
- Using DFS for a shortest-path question. DFS finds *a* path, not the shortest.
- Marking visited on dequeue in BFS, which lets one cell enter the queue several times.
- Mutating the caller's grid without asking. Say "may I modify the input?" or use a visited Set.
- Very deep recursion on a huge grid can overflow the call stack; mention an explicit stack as the fix.
`, [
  quiz({
    slug: 'quiz-bfs-shortest',
    prompt: 'You need the **fewest moves** from the top-left to the bottom-right of a maze grid. Why is BFS the right choice over DFS?',
    options: ['BFS visits cells in order of distance, so the first arrival is the shortest path', 'BFS uses less memory than DFS on every grid, so it can explore more of the grid before stopping', 'DFS cannot handle walls', 'BFS works only on grids'],
    answer: 0,
    hints: ['Think about the order in which each traversal reaches cells.'],
    explanation: 'BFS explores everything at distance 1, then distance 2, and so on, so the first time it reaches the target is via a shortest path. DFS may wander down a long path first. BFS often uses more memory, not less.',
  }),
  outputEx({
    slug: 'output-neighbours',
    prompt: 'A directions array with a bounds check generates neighbours. Predict the output.',
    code: code`
      const rows = 3, cols = 4;
      const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      function neighbours(r, c) {
        const out = [];
        for (const [dr, dc] of DIRS) {
          const nr = r + dr, nc = c + dc;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) out.push(nr + ',' + nc);
        }
        return out;
      }
      console.log(neighbours(0, 0).join(' '));
      console.log(neighbours(1, 2).join(' '));
      console.log(neighbours(2, 3).length);`,
    hints: ['A corner cell has only two neighbours inside the grid.'],
    explanation: 'The corner (0, 0) keeps only down (1,0) and right (0,1). The inner cell (1, 2) keeps all four, in the order of DIRS: down, up, right, left. The bottom-right corner (2, 3) keeps two.',
  }),
  stepsEx({
    slug: 'worked-rotting',
    title: 'Narrating "rotting oranges"',
    prompt: 'Problem: in a grid, 0 is empty, 1 is a fresh orange, 2 is rotten. Each minute, rot spreads from rotten oranges to fresh neighbours (up/down/left/right). Return the minutes until no fresh orange remains, or -1 if some never rot.',
    steps: [
      { text: '**Clarify.** "If there are no fresh oranges, the answer is 0. A fresh orange cut off by empty cells means -1." **Brute force:** "Simulate minute by minute, rescanning the whole grid each minute: O((rows × cols)²) in the worst case."',
        question: 'Which traversal matches "spreads one step per minute from several places at once"?', options: ['BFS starting from every rotten orange at once', 'DFS from the first rotten orange, then the next one', 'Binary search on minutes'], answer: 0 },
      { text: '**Optimize.** Multi-source BFS: push every rotten cell with minute 0, and count the fresh oranges. Each BFS layer is one minute.',
        question: 'When a fresh orange is reached, what two things happen?', options: ['Mark it rotten and decrement the fresh count', 'Only push it', 'Restart the BFS'], answer: 0 },
      { text: 'Marking it rotten when it is **pushed** prevents pushing it twice, and the fresh counter tells you at the end whether anything was unreachable.',
        question: 'The queue empties with fresh = 1 left. What is returned?', options: ['-1', 'The last minute', '0'], answer: 0 },
      { text: '**Test.** `[[2,1,1],[1,1,0],[0,1,1]]` → 4 minutes. `[[2,1,1],[0,1,1],[1,0,1]]` → -1 (bottom-left is cut off). `[[0,2]]` → 0.\n\n```js\nfunction orangesRotting(grid) {\n  const g = grid.map((row) => [...row]);\n  let queue = [], fresh = 0, minutes = 0;\n  g.forEach((row, r) => row.forEach((v, c) => {\n    if (v === 2) queue.push([r, c]);\n    if (v === 1) fresh++;\n  }));\n  while (queue.length && fresh > 0) {\n    const next = [];\n    for (const [r, c] of queue) {\n      for (const [nr, nc] of [[r+1,c],[r-1,c],[r,c+1],[r,c-1]]) {\n        if (g[nr]?.[nc] === 1) { g[nr][nc] = 2; fresh--; next.push([nr, nc]); }\n      }\n    }\n    queue = next;\n    minutes++;\n  }\n  return fresh === 0 ? minutes : -1;\n}\n```\n\n**Complexity:** O(rows × cols) time and space.' },
    ],
    hints: ['Several starting points spreading at the same speed is one BFS with many sources.'],
    explanation: 'Recognizing "spreads one step per unit of time" as BFS layers is the pattern match. Starting every source in the first layer gives the correct simultaneous spread, and the fresh counter handles the unreachable case without a second scan.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'num-islands', title: 'Count islands',
    prompt: 'Export `numIslands(grid)`. `grid` is an array of equal-length strings of `"1"` (land) and `"0"` (water). Return the number of islands (land connected up, down, left, right).',
    fn: 'numIslands', params: 'grid',
    sol: code`
      export function numIslands(grid) {
        const rows = grid.length, cols = rows ? grid[0].length : 0;
        const seen = new Set();
        const flood = (r0, c0) => {
          const stack = [[r0, c0]];
          seen.add(r0 * cols + c0);
          while (stack.length) {
            const [r, c] = stack.pop();
            for (const [nr, nc] of [[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]]) {
              if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue;
              if (grid[nr][nc] !== '1' || seen.has(nr * cols + nc)) continue;
              seen.add(nr * cols + nc);
              stack.push([nr, nc]);
            }
          }
        };
        let count = 0;
        for (let r = 0; r < rows; r++)
          for (let c = 0; c < cols; c++)
            if (grid[r][c] === '1' && !seen.has(r * cols + c)) { count++; flood(r, c); }
        return count;
      }`,
    cases: [
      [[['11110', '11010', '11000', '00000']], 1],
      [[['11000', '11000', '00100', '00011']], 3],
      [[[]], 0],
      [[['0']], 0],
      [[['101', '010', '101']], 5],
    ],
    hints: ['Scan every cell; unvisited land starts a new island.', 'Flood the whole island (DFS or BFS) so its cells are not counted again.'],
    why: 'Each island is counted at the first cell you find, and flooding marks the rest of it. Every cell is visited a constant number of times, so the total is O(rows × cols). Diagonal cells do not connect, which is why the checkerboard has 5 islands.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'max-island-area', title: 'Largest island',
    prompt: 'Export `maxAreaOfIsland(grid)`. `grid` is a 2D array of 0 (water) and 1 (land). Return the area (cell count) of the largest island, or 0 if there is none. Do not modify the input.',
    fn: 'maxAreaOfIsland', params: 'grid',
    sol: code`
      export function maxAreaOfIsland(grid) {
        const rows = grid.length, cols = rows ? grid[0].length : 0;
        const seen = new Set();
        const area = (r, c) => {
          if (r < 0 || c < 0 || r >= rows || c >= cols) return 0;
          if (grid[r][c] !== 1 || seen.has(r * cols + c)) return 0;
          seen.add(r * cols + c);
          return 1 + area(r + 1, c) + area(r - 1, c) + area(r, c + 1) + area(r, c - 1);
        };
        let best = 0;
        for (let r = 0; r < rows; r++)
          for (let c = 0; c < cols; c++) best = Math.max(best, area(r, c));
        return best;
      }`,
    cases: [
      [[[[0, 0, 1, 0, 0], [0, 1, 1, 0, 0], [0, 0, 0, 1, 1], [0, 0, 0, 1, 1]]], 4],
      [[[[0, 0, 0]]], 0],
      [[[[1, 1], [1, 1]]], 4],
      [[[[1, 0, 1], [1, 0, 1], [1, 1, 1]]], 7],
      [[[]], 0],
    ],
    hints: ['Make the flood return the number of cells it marked.', 'Area = 1 + the areas returned by the four neighbours.'],
    why: 'This is island counting where the flood returns a value. A recursive DFS that returns `1 + sum of neighbours` measures the island, and the visited Set ensures every cell is counted once.',
    skills: ['problem-solving', 'recursion'],
  }),
  drill({
    slug: 'flood-fill', title: 'Flood fill', difficulty: 1,
    prompt: 'Export `floodFill(image, sr, sc, color)`. Starting at `(sr, sc)`, recolor that pixel and every pixel connected to it (up/down/left/right) that has the **same original color**. Return a new image; do not modify the input.',
    fn: 'floodFill', params: 'image, sr, sc, color',
    sol: code`
      export function floodFill(image, sr, sc, color) {
        const out = image.map((row) => [...row]);
        const start = out[sr][sc];
        if (start === color) return out;
        const fill = (r, c) => {
          if (r < 0 || c < 0 || r >= out.length || c >= out[0].length) return;
          if (out[r][c] !== start) return;
          out[r][c] = color;
          fill(r + 1, c); fill(r - 1, c); fill(r, c + 1); fill(r, c - 1);
        };
        fill(sr, sc);
        return out;
      }`,
    cases: [
      [[[[1, 1, 1], [1, 1, 0], [1, 0, 1]], 1, 1, 2], [[2, 2, 2], [2, 2, 0], [2, 0, 1]]],
      [[[[0, 0, 0], [0, 0, 0]], 0, 0, 0], [[0, 0, 0], [0, 0, 0]]],
      [[[[5]], 0, 0, 7], [[7]]],
      [[[[1, 2], [2, 1]], 0, 1, 3], [[1, 3], [2, 1]]],
    ],
    hints: ['Copy the image first.', 'If the new color equals the starting color, return the copy immediately.'],
    why: 'Recoloring a pixel marks it visited, because it no longer matches the original color. That trick fails when the new color equals the old one, which would recurse forever, so the early return is a required edge case, the kind you list while clarifying.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'oranges-rotting', title: 'Rotting oranges',
    prompt: 'Export `orangesRotting(grid)`. Cells are 0 (empty), 1 (fresh), 2 (rotten). Each minute, every fresh orange next to a rotten one (up/down/left/right) becomes rotten. Return the minutes until no fresh orange remains, or -1 if that never happens.',
    fn: 'orangesRotting', params: 'grid',
    sol: code`
      export function orangesRotting(grid) {
        const g = grid.map((row) => [...row]);
        let queue = [], fresh = 0, minutes = 0;
        g.forEach((row, r) => row.forEach((v, c) => {
          if (v === 2) queue.push([r, c]);
          if (v === 1) fresh++;
        }));
        while (queue.length && fresh > 0) {
          const next = [];
          for (const [r, c] of queue) {
            for (const [nr, nc] of [[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]]) {
              if (g[nr]?.[nc] === 1) { g[nr][nc] = 2; fresh--; next.push([nr, nc]); }
            }
          }
          queue = next;
          minutes++;
        }
        return fresh === 0 ? minutes : -1;
      }`,
    cases: [
      [[[[2, 1, 1], [1, 1, 0], [0, 1, 1]]], 4],
      [[[[2, 1, 1], [0, 1, 1], [1, 0, 1]]], -1],
      [[[[0, 2]]], 0],
      [[[[1]]], -1],
      [[[[2, 1, 1, 1, 2]]], 2],
    ],
    hints: ['Start a BFS from **all** rotten oranges at once.', 'Process the queue one layer (minute) at a time and count remaining fresh oranges.'],
    why: 'Multi-source BFS spreads from every rotten orange simultaneously, so each layer is exactly one minute. Counting fresh oranges up front means the answer is known when the queue empties: zero fresh left gives the minutes, otherwise -1.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'shortest-grid-path', title: 'Shortest path through a maze',
    prompt: 'Export `shortestPath(grid)`. `grid` is an array of strings of `"."` (open) and `"#"` (wall). Moving up/down/left/right, return the fewest moves from the top-left cell to the bottom-right cell, or -1 if it cannot be reached (including when either is a wall). A 1 × 1 open grid needs 0 moves.',
    fn: 'shortestPath', params: 'grid',
    sol: code`
      export function shortestPath(grid) {
        const rows = grid.length, cols = grid[0].length;
        if (grid[0][0] === '#' || grid[rows - 1][cols - 1] === '#') return -1;
        const dist = new Map([[0, 0]]);
        const queue = [[0, 0]];
        for (let head = 0; head < queue.length; head++) {
          const [r, c] = queue[head];
          const d = dist.get(r * cols + c);
          if (r === rows - 1 && c === cols - 1) return d;
          for (const [nr, nc] of [[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]]) {
            if (nr < 0 || nc < 0 || nr >= rows || nc >= cols || grid[nr][nc] === '#') continue;
            const key = nr * cols + nc;
            if (dist.has(key)) continue;
            dist.set(key, d + 1);
            queue.push([nr, nc]);
          }
        }
        return -1;
      }`,
    cases: [
      [[['..#', '#..', '#..']], 4],
      [[['.#', '#.']], -1],
      [[['.']], 0],
      [[['#.', '..']], -1],
      [[['....', '.##.', '....']], 5],
      [[['.#...', '.#.#.', '...#.']], 10],
    ],
    hints: ['BFS from the top-left, recording each cell\'s distance when you first add it.', 'Use a head index instead of `shift()` so dequeuing stays O(1).'],
    why: 'BFS reaches cells in order of distance, so the first time it dequeues the target, that distance is the minimum. Recording the distance (and visited status) at enqueue time keeps each cell in the queue once, giving O(rows × cols).',
    skills: ['problem-solving'],
    reviewOf: `${C}/grid-search/shortest-path-eliminate`,
  }),
  drill({
    slug: 'count-enclaves', title: 'Land you cannot walk off',
    prompt: 'Export `numEnclaves(grid)`. `grid` is a 2D array of 0 (sea) and 1 (land). You may walk between adjacent land cells (up/down/left/right) and off the grid from any land cell on its border. Return the number of land cells from which you **cannot** walk off the grid.',
    fn: 'numEnclaves', params: 'grid',
    sol: code`
      export function numEnclaves(grid) {
        const rows = grid.length, cols = rows ? grid[0].length : 0;
        const seen = new Set();
        const stack = [];
        for (let r = 0; r < rows; r++)
          for (let c = 0; c < cols; c++)
            if ((r === 0 || c === 0 || r === rows - 1 || c === cols - 1) && grid[r][c] === 1) {
              seen.add(r * cols + c);
              stack.push([r, c]);
            }
        while (stack.length) {
          const [r, c] = stack.pop();
          for (const [nr, nc] of [[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]]) {
            if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue;
            if (grid[nr][nc] !== 1 || seen.has(nr * cols + nc)) continue;
            seen.add(nr * cols + nc);
            stack.push([nr, nc]);
          }
        }
        let count = 0;
        for (let r = 0; r < rows; r++)
          for (let c = 0; c < cols; c++) if (grid[r][c] === 1 && !seen.has(r * cols + c)) count++;
        return count;
      }`,
    cases: [
      [[[[0, 0, 0, 0], [1, 0, 1, 0], [0, 1, 1, 0], [0, 0, 0, 0]]], 3],
      [[[[0, 1, 1, 0], [0, 0, 1, 0], [0, 0, 1, 0], [0, 0, 0, 0]]], 0],
      [[[[1]]], 0],
      [[[[0, 0, 0], [0, 1, 0], [0, 0, 0]]], 1],
    ],
    hints: ['Flip the question: find every land cell that **can** reach the border.', 'Start a traversal from all border land cells at once; whatever land it never reaches is the answer.'],
    why: 'Checking each cell separately for an escape route repeats the same work. Reversing the direction (start from the border and mark everything reachable) visits each cell once. "Work backward from the boundary" is a reusable grid trick.',
    skills: ['problem-solving'],
  }),
  parsonsEx({
    slug: 'parsons-bfs-grid', title: 'BFS that marks on enqueue',
    prompt: 'Arrange the lines into the BFS loop of a grid shortest-path search. `dist` maps a cell key to its distance and doubles as the visited set.',
    lines: [
      'for (let head = 0; head < queue.length; head++) {',
      '  const [r, c] = queue[head];',
      '  const d = dist.get(r * cols + c);',
      '  if (r === rows - 1 && c === cols - 1) return d;',
      '  for (const [nr, nc] of neighbours(r, c)) {',
      '    if (dist.has(nr * cols + nc)) continue;',
      '    dist.set(nr * cols + nc, d + 1);',
      '    queue.push([nr, nc]);',
      '  }',
      '}',
    ],
    distractors: ['    dist.set(nr * cols + nc, d);'],
    hints: ['A neighbour is one move farther than the current cell.'],
    explanation: 'Each dequeued cell checks for the target, then records every unvisited neighbour at distance `d + 1` before enqueueing it. Recording at distance `d` (the distractor) would report every path as 0 moves.',
  }),
  spotEx({
    slug: 'spot-grid-bounds', title: 'Crash at the bottom edge',
    prompt: '`numIslands(["10", "11"])` throws `TypeError: Cannot read properties of undefined`. Islands that do not touch the bottom row work fine. Click the line that causes it.',
    code: code`
      function numIslands(grid) {
        const rows = grid.length, cols = grid[0].length;
        const seen = new Set();
        const flood = (r, c) => {
          if (r < 0 || c < 0 || r > rows || c >= cols) return;
          if (grid[r][c] !== '1' || seen.has(r * cols + c)) return;
          seen.add(r * cols + c);
          flood(r + 1, c); flood(r - 1, c); flood(r, c + 1); flood(r, c - 1);
        };
        let count = 0;
        for (let r = 0; r < rows; r++)
          for (let c = 0; c < cols; c++)
            if (grid[r][c] === '1' && !seen.has(r * cols + c)) { count++; flood(r, c); }
        return count;
      }`,
    bugLines: [5],
    hints: ['What is the largest valid row index?'],
    explanation: 'Line 5 lets `r === rows` through, so line 6 reads `grid[rows]`, which is `undefined`, and indexing it throws. The check must be `r >= rows`. The error surfaces on line 6, but the faulty bounds test is on line 5.',
    skills: ['debugging', 'problem-solving'],
  }),
  fillEx({
    slug: 'fill-directions', title: 'Four directions',
    prompt: 'Complete the directions array and the bounds check for 4-way grid movement.',
    template: 'const DIRS = [[1, 0], [-1, 0], [0, 1], [0, ___]];\nfor (const [dr, dc] of DIRS) {\n  const nr = r + dr, nc = c + dc;\n  if (nr < 0 || nc < 0 || nr ___ rows || nc >= cols) continue;\n  visit(nr, nc);\n}',
    blanks: [['-1'], ['>=']],
    hints: ['Up, down, right, and one more.'],
    explanation: 'The four moves are down, up, right, and left `[0, -1]`. A row index equal to `rows` is already out of bounds, so the test is `nr >= rows`.',
  }),
  ...gridExtras,
  drill({
    slug: 'shortest-path-eliminate', title: 'Challenge: shortest path with wall breaks', difficulty: 3,
    prompt: 'Export `shortestPathBreaks(grid, k)`. `grid` is a 2D array of 0 (open) and 1 (wall). Moving up/down/left/right, you may pass through at most `k` walls in total. Return the fewest moves from the top-left to the bottom-right, or -1. The start and end cells are always open.',
    fn: 'shortestPathBreaks', params: 'grid, k',
    sol: code`
      export function shortestPathBreaks(grid, k) {
        const rows = grid.length, cols = grid[0].length;
        if (rows === 1 && cols === 1) return 0;
        const best = new Map([[0, k]]);
        let layer = [[0, 0, k]];
        let steps = 0;
        while (layer.length) {
          steps++;
          const next = [];
          for (const [r, c, left] of layer) {
            for (const [nr, nc] of [[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]]) {
              if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue;
              const remain = left - grid[nr][nc];
              if (remain < 0) continue;
              if (nr === rows - 1 && nc === cols - 1) return steps;
              const key = nr * cols + nc;
              if (best.has(key) && best.get(key) >= remain) continue;
              best.set(key, remain);
              next.push([nr, nc, remain]);
            }
          }
          layer = next;
        }
        return -1;
      }`,
    cases: [
      [[[[0, 0, 0], [1, 1, 0], [0, 0, 0], [0, 1, 1], [0, 0, 0]], 1], 6],
      [[[[0, 1, 1], [1, 1, 1], [1, 0, 0]], 1], -1],
      [[[[0]], 0], 0],
      [[[[0, 1], [1, 0]], 0], -1],
      [[[[0, 1], [1, 0]], 1], 2],
      [[[[0, 1, 0, 0], [0, 1, 0, 1], [0, 0, 0, 1], [1, 1, 1, 0]], 1], 6],
    ],
    hints: ['A cell alone is not enough state: reaching it with more breaks left is better.', 'BFS over states `(row, col, breaksLeft)`, layer by layer.', 'Skip a state if this cell was already reached with at least as many breaks left.'],
    why: 'The trick is expanding the node to include the resource you carry. BFS over `(cell, breaks left)` still finds the fewest moves, and remembering the most breaks left per cell prunes states that can never do better. Complexity is O(rows × cols × k).',
    skills: ['problem-solving'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const graphs = lesson('graph-search', 'Graphs: Components and Ordering', `
## From edge list to answers

Interview graphs usually arrive as an **edge list**: \`n\` nodes numbered \`0..n-1\` and pairs \`[a, b]\`. Your first move is almost always to build an **adjacency list**: an array where \`adj[a]\` lists a's neighbours. It takes O(n + e) space and lets a traversal visit each edge once.

Then match the question to a tool:

- **Is there a path / how many groups?** DFS or BFS from each unvisited node (connected components).
- **Fewest edges between two nodes?** BFS.
- **Can tasks with prerequisites all be done, and in what order?** Topological sort. **Kahn's algorithm** repeatedly takes nodes with no remaining prerequisites (in-degree 0). If some nodes are never taken, there is a cycle.
- **Can nodes be split into two groups with every edge crossing?** Two-colour with BFS (bipartite check).

### Worked example: course schedule

*\`[a, b]\` means "take b before a". Can all n courses be finished?*

**Narrate:** "This is cycle detection in a directed graph. I'll use Kahn's algorithm: count incoming edges, start with courses that have none, and 'take' them one by one, lowering the in-degree of courses that depend on them."

\`\`\`js
function canFinish(n, prereqs) {
  const adj = Array.from({ length: n }, () => []);
  const indegree = new Array(n).fill(0);
  for (const [a, b] of prereqs) { adj[b].push(a); indegree[a]++; }
  const queue = [];
  for (let i = 0; i < n; i++) if (indegree[i] === 0) queue.push(i);
  let taken = 0;
  for (let head = 0; head < queue.length; head++) {
    taken++;
    for (const next of adj[queue[head]]) if (--indegree[next] === 0) queue.push(next);
  }
  return taken === n;
}
\`\`\`

With \`[[1, 0], [0, 1]]\` both courses have in-degree 1, nothing starts, \`taken\` is 0: a cycle. Complexity O(n + e).

### Common mistakes

- Adding a directed edge the wrong way round. Say aloud which way "b before a" points.
- Forgetting isolated nodes: nodes with no edges are still components and still courses.
- Detecting cycles with a plain visited set in a **directed** graph. Revisiting a finished node is fine; only reaching a node on the current path is a cycle.
- For undirected graphs, forgetting to add both directions.
`, [
  quiz({
    slug: 'quiz-adjacency',
    prompt: 'A graph has 100,000 nodes and 200,000 edges. Why is an adjacency **list** usually better than a matrix here?',
    options: ['It uses O(n + e) space, while a matrix needs n² = 10 billion cells', 'It answers "is a connected to b?" faster than a matrix, in O(1) time', 'Matrices cannot store directed edges', 'Lists keep the nodes sorted automatically'],
    answer: 0,
    hints: ['Compare the sizes.'],
    explanation: 'Sparse graphs (few edges per node) fit in O(n + e) as lists. A matrix needs a cell for every pair. A matrix does answer a single edge lookup in O(1), which is its one advantage for dense graphs.',
  }),
  flashcard({
    slug: 'card-kahn',
    front: 'How does Kahn\'s algorithm detect a cycle?',
    back: 'It repeatedly removes nodes with in-degree 0. If it finishes having removed fewer than n nodes, the remaining nodes all depend on each other: there is a cycle.',
    explanation: 'Nodes in a cycle never reach in-degree 0, because each waits for another node in the same cycle.',
  }),
  stepsEx({
    slug: 'worked-components',
    title: 'Narrating "number of connected components"',
    prompt: 'Problem: `n` nodes and an undirected edge list. Return how many connected components there are.',
    steps: [
      { text: '**Clarify.** "Nodes are 0 to n − 1. Nodes with no edges count as their own component. No duplicate edges, but self-loops would be harmless."',
        question: 'What should you build first?', options: ['An adjacency list with both directions of each edge', 'A sorted list of edges', 'A matrix of distances'], answer: 0 },
      { text: 'Build `adj` with `adj[a].push(b)` **and** `adj[b].push(a)`, because the edges are undirected.',
        question: 'How do you count components from there?', options: ['Start a traversal from each unvisited node and count the starts', 'Count the edges', 'Count the nodes with exactly one neighbour, the ends of each chain'], answer: 0 },
      { text: 'Loop over all nodes. Each unvisited node begins a new component; a DFS marks everything it reaches.',
        question: 'For n = 5 and edges `[[0,1],[1,2],[3,4]]`, how many components?', options: ['2', '3', '5'], answer: 0 },
      { text: '**Test.** {0,1,2} and {3,4}: 2 components. n = 3 with no edges: 3.\n\n```js\nfunction countComponents(n, edges) {\n  const adj = Array.from({ length: n }, () => []);\n  for (const [a, b] of edges) { adj[a].push(b); adj[b].push(a); }\n  const seen = new Array(n).fill(false);\n  let count = 0;\n  for (let i = 0; i < n; i++) {\n    if (seen[i]) continue;\n    count++;\n    const stack = [i];\n    seen[i] = true;\n    while (stack.length) {\n      for (const next of adj[stack.pop()]) {\n        if (!seen[next]) { seen[next] = true; stack.push(next); }\n      }\n    }\n  }\n  return count;\n}\n```\n\n**Complexity:** O(n + e). A union-find structure is a good alternative to mention.' },
    ],
    hints: ['Every traversal start is a new group.'],
    explanation: 'Components are counted by the number of times you have to start a fresh traversal. Building the undirected adjacency list correctly, and remembering isolated nodes, are the two details to state while clarifying.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'build-graph', title: 'Build an adjacency list', difficulty: 1,
    prompt: 'Export `buildGraph(n, edges)`. Nodes are `0..n-1` and edges are undirected pairs `[a, b]`. Return an array of length `n` where entry `i` lists the neighbours of `i` in ascending order, without duplicates.',
    fn: 'buildGraph', params: 'n, edges',
    sol: code`
      export function buildGraph(n, edges) {
        const adj = Array.from({ length: n }, () => new Set());
        for (const [a, b] of edges) { adj[a].add(b); adj[b].add(a); }
        return adj.map((s) => [...s].sort((x, y) => x - y));
      }`,
    cases: [
      [[4, [[0, 1], [0, 2], [2, 3]]], [[1, 2], [0], [0, 3], [2]]],
      [[3, []], [[], [], []]],
      [[3, [[2, 0], [0, 2], [1, 0]]], [[1, 2], [0], [0]]],
      [[2, [[1, 1]]], [[], [1]]],
    ],
    hints: ['Add each edge in both directions.', 'A Set per node removes duplicate edges.'],
    why: 'Almost every graph question starts here. An undirected edge must appear in both lists, isolated nodes still get an empty list, and deduplicating protects traversals from visiting the same edge twice.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'count-components', title: 'Connected components',
    prompt: 'Export `countComponents(n, edges)`. Return the number of connected components in an undirected graph with nodes `0..n-1`.',
    fn: 'countComponents', params: 'n, edges',
    sol: code`
      export function countComponents(n, edges) {
        const adj = Array.from({ length: n }, () => []);
        for (const [a, b] of edges) { adj[a].push(b); adj[b].push(a); }
        const seen = new Array(n).fill(false);
        let count = 0;
        for (let i = 0; i < n; i++) {
          if (seen[i]) continue;
          count++;
          const stack = [i];
          seen[i] = true;
          while (stack.length) {
            for (const next of adj[stack.pop()]) {
              if (!seen[next]) { seen[next] = true; stack.push(next); }
            }
          }
        }
        return count;
      }`,
    cases: [
      [[5, [[0, 1], [1, 2], [3, 4]]], 2],
      [[5, [[0, 1], [1, 2], [2, 3], [3, 4]]], 1],
      [[3, []], 3],
      [[0, []], 0],
      [[6, [[0, 5], [5, 3], [1, 4]]], 3],
    ],
    hints: ['Each traversal you start from an unvisited node is one component.', "Build an adjacency list with both directions of every edge, then loop over `0..n-1`: each node not yet visited starts a BFS or DFS and adds 1. Isolated nodes count as their own component."],
    why: 'Counting traversal starts counts components, and every node and edge is processed once. Isolated nodes are components too, which is why the loop runs over all n nodes rather than over the edges.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'valid-path', title: 'Is there a path?',
    prompt: 'Export `validPath(n, edges, source, destination)`. Return `true` if an undirected path connects `source` and `destination` (a node always reaches itself).',
    fn: 'validPath', params: 'n, edges, source, destination',
    sol: code`
      export function validPath(n, edges, source, destination) {
        const adj = Array.from({ length: n }, () => []);
        for (const [a, b] of edges) { adj[a].push(b); adj[b].push(a); }
        const seen = new Set([source]);
        const queue = [source];
        for (let head = 0; head < queue.length; head++) {
          const node = queue[head];
          if (node === destination) return true;
          for (const next of adj[node]) if (!seen.has(next)) { seen.add(next); queue.push(next); }
        }
        return false;
      }`,
    cases: [
      [[3, [[0, 1], [1, 2], [2, 0]], 0, 2], true],
      [[6, [[0, 1], [0, 2], [3, 5], [5, 4], [4, 3]], 0, 5], false],
      [[1, [], 0, 0], true],
      [[4, [[0, 1], [2, 3]], 1, 0], true],
    ],
    hints: ['BFS or DFS from the source; stop as soon as you reach the destination.', "Return `true` right away when `source === destination`. Otherwise add both directions of every edge, mark nodes visited when you push them, and return `false` if the queue empties."],
    why: 'Reachability needs only one traversal from the source. Stopping early when the destination appears is a small, worthwhile optimization to mention.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'can-finish', title: 'Course schedule',
    prompt: 'Export `canFinish(numCourses, prerequisites)`. Each pair `[a, b]` means course `b` must be taken before course `a`. Return `true` if every course can be completed (there is no cycle).',
    fn: 'canFinish', params: 'numCourses, prerequisites',
    sol: code`
      export function canFinish(numCourses, prerequisites) {
        const adj = Array.from({ length: numCourses }, () => []);
        const indegree = new Array(numCourses).fill(0);
        for (const [a, b] of prerequisites) { adj[b].push(a); indegree[a]++; }
        const queue = [];
        for (let i = 0; i < numCourses; i++) if (indegree[i] === 0) queue.push(i);
        let taken = 0;
        for (let head = 0; head < queue.length; head++) {
          taken++;
          for (const next of adj[queue[head]]) if (--indegree[next] === 0) queue.push(next);
        }
        return taken === numCourses;
      }`,
    cases: [
      [[2, [[1, 0]]], true],
      [[2, [[1, 0], [0, 1]]], false],
      [[4, [[1, 0], [2, 0], [3, 1], [3, 2]]], true],
      [[3, []], true],
      [[3, [[0, 1], [1, 2], [2, 0]]], false],
      [[1, [[0, 0]]], false],
    ],
    hints: ['Count incoming edges for each course.', 'Take courses with in-degree 0; taking one lowers the in-degree of the courses that need it.'],
    why: 'Kahn\'s algorithm only ever takes courses whose prerequisites are all done. If a cycle exists, its courses never reach in-degree 0, so fewer than `numCourses` are taken. A self-loop like `[0, 0]` is the smallest cycle.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'find-order', title: 'A valid course order',
    prompt: 'Export `findOrder(numCourses, prerequisites)`. `[a, b]` means `b` before `a`. Return an order that takes every course. When several courses are available at once, take the **smallest number** first. Return `[]` if no order exists.',
    fn: 'findOrder', params: 'numCourses, prerequisites',
    sol: code`
      export function findOrder(numCourses, prerequisites) {
        const adj = Array.from({ length: numCourses }, () => []);
        const indegree = new Array(numCourses).fill(0);
        for (const [a, b] of prerequisites) { adj[b].push(a); indegree[a]++; }
        const ready = [];
        for (let i = 0; i < numCourses; i++) if (indegree[i] === 0) ready.push(i);
        const order = [];
        while (ready.length) {
          ready.sort((x, y) => x - y);
          const node = ready.shift();
          order.push(node);
          for (const next of adj[node]) if (--indegree[next] === 0) ready.push(next);
        }
        return order.length === numCourses ? order : [];
      }`,
    cases: [
      [[2, [[1, 0]]], [0, 1]],
      [[4, [[1, 0], [2, 0], [3, 1], [3, 2]]], [0, 1, 2, 3]],
      [[3, [[0, 2]]], [1, 2, 0]],
      [[2, [[0, 1], [1, 0]]], []],
      [[1, []], [0]],
      [[5, [[0, 4], [1, 4], [3, 2]]], [2, 3, 4, 0, 1]],
    ],
    hints: ['Kahn\'s algorithm, but keep the ready courses ordered so you always take the smallest.', 'A heap would make picking the smallest O(log n); sorting a small array is fine here.'],
    why: 'Topological order is usually not unique. The tie-break rule makes the answer deterministic, which is a good clarifying question in its own right ("any valid order, or a specific one?"). If the order is shorter than `numCourses`, a cycle blocked the rest.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'is-bipartite', title: 'Two-colour a graph',
    prompt: 'Export `isBipartite(graph)`. `graph[i]` lists the neighbours of node `i` (undirected; the graph may be disconnected). Return `true` if the nodes can be split into two groups so that every edge connects nodes from different groups.',
    fn: 'isBipartite', params: 'graph',
    sol: code`
      export function isBipartite(graph) {
        const color = new Array(graph.length).fill(-1);
        for (let start = 0; start < graph.length; start++) {
          if (color[start] !== -1) continue;
          color[start] = 0;
          const queue = [start];
          for (let head = 0; head < queue.length; head++) {
            const node = queue[head];
            for (const next of graph[node]) {
              if (color[next] === -1) { color[next] = 1 - color[node]; queue.push(next); }
              else if (color[next] === color[node]) return false;
            }
          }
        }
        return true;
      }`,
    cases: [
      [[[[1, 3], [0, 2], [1, 3], [0, 2]]], true],
      [[[[1, 2, 3], [0, 2], [0, 1, 3], [0, 2]]], false],
      [[[]], true],
      [[[[], [2], [1]]], true],
      [[[[1], [0], [3, 4], [2, 4], [2, 3]]], false],
    ],
    hints: ['BFS from each uncoloured node, giving neighbours the opposite colour.', 'If a neighbour already has the same colour as the current node, it is not bipartite.'],
    why: 'Colouring alternates along every edge, so a conflict means an odd cycle, which makes a two-way split impossible. Starting from every uncoloured node handles disconnected parts, the edge case the last test checks.',
    skills: ['problem-solving'],
  }),
  drill({
    slug: 'bfs-distances', title: 'Distances from a source',
    prompt: 'Export `bfsDistances(n, edges, source)`. In an undirected, unweighted graph with nodes `0..n-1`, return an array where entry `i` is the fewest edges from `source` to `i`, or -1 if unreachable.',
    fn: 'bfsDistances', params: 'n, edges, source',
    sol: code`
      export function bfsDistances(n, edges, source) {
        const adj = Array.from({ length: n }, () => []);
        for (const [a, b] of edges) { adj[a].push(b); adj[b].push(a); }
        const dist = new Array(n).fill(-1);
        dist[source] = 0;
        const queue = [source];
        for (let head = 0; head < queue.length; head++) {
          const node = queue[head];
          for (const next of adj[node]) {
            if (dist[next] === -1) { dist[next] = dist[node] + 1; queue.push(next); }
          }
        }
        return dist;
      }`,
    cases: [
      [[5, [[0, 1], [0, 2], [1, 3], [2, 3]], 0], [0, 1, 1, 2, -1]],
      [[1, [], 0], [0]],
      [[4, [[0, 1], [1, 2], [2, 3], [3, 0]], 1], [1, 0, 1, 2]],
      [[3, [[1, 2]], 2], [-1, 1, 0]],
    ],
    hints: ['The distance array can double as the visited marker: -1 means not yet reached.', "Fill `dist` with -1, set `dist[source] = 0`, and BFS: for each neighbour still at -1, set `dist[next] = dist[node] + 1` and enqueue it. A queue (not a stack) is what makes the first assignment the shortest."],
    why: 'BFS assigns each node its distance the first time it is reached, and that is the shortest because nodes are discovered layer by layer. The same loop powers word ladders, social-network degrees, and grid mazes.',
    skills: ['problem-solving'],
    reviewOf: `${C}/graph-search/word-ladder`,
  }),
  parsonsEx({
    slug: 'parsons-kahn', title: 'Kahn\'s algorithm',
    prompt: 'Arrange the lines into the core loop of Kahn\'s algorithm. `queue` starts with every in-degree-0 node.',
    lines: [
      'const order = [];',
      'for (let head = 0; head < queue.length; head++) {',
      '  const node = queue[head];',
      '  order.push(node);',
      '  for (const next of adj[node]) {',
      '    indegree[next]--;',
      '    if (indegree[next] === 0) queue.push(next);',
      '  }',
      '}',
      'return order.length === n ? order : [];',
    ],
    distractors: ['    queue.push(next);'],
    hints: ['A node is ready only when all of its prerequisites are done.'],
    explanation: 'Each taken node lowers the in-degree of the nodes that depend on it, and a node joins the queue only when its in-degree reaches 0. Pushing every neighbour immediately (the distractor) would take courses before their other prerequisites.',
  }),
  spotEx({
    slug: 'spot-dfs-cycle', title: 'A cycle that is not there',
    prompt: 'This DFS uses three states (0 = new, 1 = on the current path, 2 = done). `canFinish(2, [[1, 0]])` should return `true`, but it returns `false`. Click the line that causes it.',
    code: code`
      function canFinish(n, prereqs) {
        const adj = Array.from({ length: n }, () => []);
        for (const [a, b] of prereqs) adj[b].push(a);
        const state = new Array(n).fill(0);
        const hasCycle = (node) => {
          if (state[node] === 1) return true;
          if (state[node] === 2) return false;
          state[node] = 1;
          for (const next of adj[node]) if (hasCycle(next)) return true;
          state[node] = 1;
          return false;
        };
        for (let i = 0; i < n; i++) if (hasCycle(i)) return false;
        return true;
      }`,
    bugLines: [10],
    hints: ['After exploring a node\'s neighbours, is it still on the current path?'],
    explanation: 'Line 10 should mark the node finished (`state[node] = 2`). Leaving it at 1 makes every later visit look like a return to the current path, so the outer loop\'s second call `hasCycle(1)` reports a cycle. Only nodes on the current path signal a cycle; finished nodes are safe to revisit.',
    skills: ['debugging', 'problem-solving'],
  }),
  matchEx({
    slug: 'match-graph-questions', title: 'Graph question to tool',
    pairs: [
      ['How many separate friend groups are there?', 'Count traversal starts'],
      ['Fewest flights between two airports', 'Breadth-first search'],
      ['Order build steps that depend on each other', 'Topological sort'],
      ['Split players into two teams with no rivals together', 'Two-colouring'],
      ['Can every course be finished?', 'Cycle detection'],
    ],
    hints: ['Groups, fewest, order, two sides, possible at all.'],
    explanation: 'Groups are connected components. Fewest unweighted hops is BFS. Dependency order is a topological sort, and "can it be done at all" is the cycle check built into it. Two teams with conflicts along edges is a bipartite check.',
  }),
  ...graphExtras,
  drill({
    slug: 'word-ladder', title: 'Challenge: word ladder', difficulty: 3,
    prompt: [
      'Export `ladderLength(beginWord, endWord, wordList)`. A ladder changes one letter at a time, and every intermediate word (and `endWord`) must be in `wordList`. All words have the same length.',
      'Return the number of words in the shortest ladder from `beginWord` to `endWord`, counting both ends, or 0 if none exists.',
    ].join('\n\n'),
    fn: 'ladderLength', params: 'beginWord, endWord, wordList',
    sol: code`
      export function ladderLength(beginWord, endWord, wordList) {
        const words = new Set(wordList);
        if (!words.has(endWord)) return 0;
        const patterns = new Map();
        for (const w of words) {
          for (let i = 0; i < w.length; i++) {
            const p = w.slice(0, i) + '*' + w.slice(i + 1);
            if (!patterns.has(p)) patterns.set(p, []);
            patterns.get(p).push(w);
          }
        }
        const dist = new Map([[beginWord, 1]]);
        const queue = [beginWord];
        for (let head = 0; head < queue.length; head++) {
          const w = queue[head];
          if (w === endWord) return dist.get(w);
          for (let i = 0; i < w.length; i++) {
            const p = w.slice(0, i) + '*' + w.slice(i + 1);
            for (const next of patterns.get(p) ?? []) {
              if (!dist.has(next)) { dist.set(next, dist.get(w) + 1); queue.push(next); }
            }
          }
        }
        return 0;
      }`,
    cases: [
      [['hit', 'cog', ['hot', 'dot', 'dog', 'lot', 'log', 'cog']], 5],
      [['hit', 'cog', ['hot', 'dot', 'dog', 'lot', 'log']], 0],
      [['a', 'c', ['a', 'b', 'c']], 2],
      [['hot', 'dog', ['hot', 'dog']], 0],
      [['lost', 'cost', ['most', 'fist', 'lost', 'cost', 'fish']], 2],
      [['cold', 'warm', ['cord', 'card', 'ward', 'word', 'worm', 'wore', 'core']], 0],
      [['cold', 'warm', ['cord', 'card', 'ward', 'warm']], 5],
    ],
    hints: ['Words are nodes; words one letter apart are neighbours. Fewest steps means BFS.', 'Comparing every pair of words is slow. Group words by wildcard patterns like `h*t` so neighbours are a lookup away.', 'Count words, not edges: the start word is 1.'],
    why: 'The interview skill is seeing an implicit graph: nobody gives you edges. BFS finds the shortest ladder, and the wildcard-pattern index builds neighbour lists in O(N × L) instead of comparing all O(N²) pairs. The first clarifying check (is `endWord` even in the list?) handles a whole class of zero answers.',
    skills: ['problem-solving'],
  }),
]);

export default module_('graphs-grids', 'BFS & DFS on Grids and Graphs', [grids, graphs]);
