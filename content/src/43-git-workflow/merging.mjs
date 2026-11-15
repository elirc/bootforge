import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested, dag } from './_kit.mjs';

const C = 'git-workflow/merging';

// Sample history used by several merge exercises:
//   a <- b <- c <- d        (main)
//         \
//          f1 <- f2         (feature)
const FORK = dag([['a', []], ['b', ['a']], ['c', ['b']], ['d', ['c']], ['f1', ['b']], ['f2', ['f1']]]);
// Criss-cross: two merges that each merged the other side.
const CRISS = dag([['a', []], ['b1', ['a']], ['c1', ['a']], ['b2', ['b1', 'c1']], ['c2', ['c1', 'b1']], ['b3', ['b2']], ['c3', ['c2']]]);

// ---------------------------------------------------------------- Lesson 1

const bases = lesson('merge-base-ff', 'Merge Bases and Fast-Forwards', `
## What a merge compares

When you merge branch \`feature\` into \`main\`, git needs three snapshots:

1. **ours**: the tip of the current branch,
2. **theirs**: the tip of the branch being merged,
3. **base**: the **merge base**, the best common ancestor of the two tips.

The base is what makes merging smart. If a file is the same in ours and base, only *they* changed it, so take theirs. If it is the same in theirs and base, take ours. Only when both sides changed the same thing differently is there a conflict. Without the base, git could not tell "I changed this" from "you changed this".

### Fast-forward or three-way

- If \`theirs\` is an ancestor of \`ours\`, there is nothing new: **already up to date**.
- If \`ours\` is an ancestor of \`theirs\`, the current branch has not moved since the fork. Git can simply move the branch pointer forward: a **fast-forward**. No merge commit is created.
- Otherwise the histories have diverged, and git creates a **merge commit** with two parents.

### Worked example: find the merge base

\`\`\`
a <- b <- c <- d        main
      \\
       f1 <- f2         feature
\`\`\`

\`\`\`js
const fromMain = ancestors(commits, 'd');    // a, b, c, d
const fromFeature = ancestors(commits, 'f2'); // a, b, f1, f2
const common = fromMain.filter((id) => fromFeature.includes(id)); // a, b
\`\`\`

Both \`a\` and \`b\` are common ancestors, but \`a\` is an ancestor of \`b\`, so it is not the *best* one. The merge base is \`b\`: a common ancestor that no other common ancestor descends from.

\`main\` is two commits ahead of the base (\`c\`, \`d\`) and \`feature\` is two ahead (\`f1\`, \`f2\`), so this merge is three-way.

### Common mistakes

- Taking the newest common commit by time. Time is not structure; use reachability.
- Comparing only ours and theirs. A line one side deleted would then look like a line the other side added.
- Expecting a merge commit after every merge. A fast-forward has none unless you ask for \`--no-ff\`.
`, [
  quiz({
    slug: 'quiz-fast-forward',
    prompt: 'You are on `main` and run `git merge feature`. When does git fast-forward instead of creating a merge commit?',
    options: [
      'When the tip of main is an ancestor of the tip of feature',
      'When feature has only one commit',
      'When there are no conflicting files between the two branches',
      'When feature was created today',
    ],
    answer: 0,
    hints: ['A fast-forward only moves a pointer. When is that enough?'],
    explanation: 'If main has not moved since feature branched off, every commit on main is already in feature, so git moves main forward to feature\'s tip. Having no conflicts is not enough: diverged branches still need a merge commit.',
  }),
  flashcard({
    slug: 'card-merge-base',
    front: 'What is the merge base of two commits?',
    back: 'Their best common ancestor: a commit reachable from both that is not an ancestor of another common ancestor. `git merge-base A B` prints it.',
    explanation: 'The merge base is the "before" picture in a three-way merge. It lets git tell which side made each change.',
  }),
  stepsEx({
    slug: 'worked-merge-kind',
    title: 'Up to date, fast-forward, or three-way?',
    prompt: 'History: `a <- b <- c <- d` is main, and feature is `b <- f1 <- f2`. Decide what `git merge` does in each situation.',
    steps: [
      { text: 'You are on `main` at `d` and run `git merge feature` (tip `f2`). First check whether `f2` is already in main\'s history.',
        question: 'Is f2 an ancestor of d?', options: ['No', 'Yes'], answer: 0 },
      { text: '`f2` is not reachable from `d`, so the merge is not a no-op. Next check whether main\'s tip `d` is an ancestor of `f2`.',
        question: 'Is d an ancestor of f2, and what kind of merge is this?', options: ['No, so it is a three-way merge', 'Yes, so it fast-forwards'], answer: 0 },
      { text: 'Neither tip contains the other: the branches diverged at `b`, so git makes a merge commit with parents `[d, f2]`. Now consider a fresh branch `docs` created at `d` with one new commit `e`. You are on `main` at `d` and merge `docs`.',
        question: 'What happens?', options: ['Fast-forward: main moves to e', 'A merge commit is created with two parents', 'Already up to date'], answer: 0 },
      { text: '`d` is an ancestor of `e`, so main simply moves to `e`, with no merge commit. Finally, if you merge `docs` into main a second time, `e` is already reachable from main, so git reports *Already up to date*.' },
    ],
    hints: ['Check both ancestor directions.'],
    explanation: 'Two ancestor checks decide the merge type: theirs in ours means up to date, ours in theirs means fast-forward, and neither means a real three-way merge with a merge commit.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'merge-kind', title: 'Classify a merge', difficulty: 1,
    prompt: 'Export `mergeKind(commits, ours, theirs)` returning `"up-to-date"` if `theirs` is reachable from `ours`, `"fast-forward"` if `ours` is reachable from `theirs`, and `"three-way"` otherwise. A commit is reachable from itself.',
    fn: 'mergeKind', params: 'commits, ours, theirs',
    sol: code`
      function reaches(commits, from, target) {
        const seen = new Set();
        const stack = [from];
        while (stack.length) {
          const id = stack.pop();
          if (id === target) return true;
          if (seen.has(id)) continue;
          seen.add(id);
          stack.push(...commits[id].parents);
        }
        return false;
      }
      export function mergeKind(commits, ours, theirs) {
        if (reaches(commits, ours, theirs)) return 'up-to-date';
        if (reaches(commits, theirs, ours)) return 'fast-forward';
        return 'three-way';
      }`,
    cases: [
      [[FORK, 'd', 'f2'], 'three-way'],
      [[FORK, 'b', 'f2'], 'fast-forward'],
      [[FORK, 'd', 'b'], 'up-to-date'],
      [[FORK, 'f1', 'f1'], 'up-to-date'],
      [[FORK, 'c', 'd'], 'fast-forward'],
    ],
    hints: ['Write one `reaches(from, target)` helper and call it in both directions.', 'Check up-to-date first, so merging a branch into itself is a no-op.'],
    why: 'The merge type depends only on ancestry. Checking "up to date" first matters when both tips are the same commit: that is a no-op, not a fast-forward.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'merge-base', title: 'Find the merge base',
    prompt: 'Export `mergeBase(commits, a, b)` returning the best common ancestor: a commit reachable from both `a` and `b` that is not an ancestor of any other common ancestor. If there are several, return the smallest id. Return `null` if there is no common ancestor.',
    fn: 'mergeBase', params: 'commits, a, b',
    sol: code`
      function reach(commits, start) {
        const seen = new Set();
        const stack = [start];
        while (stack.length) {
          const id = stack.pop();
          if (seen.has(id)) continue;
          seen.add(id);
          stack.push(...commits[id].parents);
        }
        return seen;
      }
      export function mergeBase(commits, a, b) {
        const fromB = reach(commits, b);
        const common = [...reach(commits, a)].filter((id) => fromB.has(id));
        const best = common.filter((c) => !common.some((d) => d !== c && reach(commits, d).has(c)));
        return best.sort()[0] ?? null;
      }`,
    cases: [
      [[FORK, 'd', 'f2'], 'b'],
      [[FORK, 'c', 'f1'], 'b'],
      [[FORK, 'd', 'c'], 'c'],
      [[FORK, 'f2', 'f2'], 'f2'],
      [[dag([['a', []], ['b', ['a']], ['f', ['a']], ['m', ['b', 'f']], ['g', ['f']]]), 'm', 'g'], 'f'],
      [[dag([['x', []], ['y', []]]), 'x', 'y'], null],
    ],
    hints: ['Intersect the two reachable sets.', 'Drop every common ancestor that is reachable from a different common ancestor.'],
    why: 'The intersection holds every shared commit back to the root, and the filter keeps only the newest ones structurally. The fifth case shows why this matters after an earlier merge: `f` was merged into `m`, so the base for merging `g` is `f`, not the original fork point `a`, and git will not replay `f`\'s changes again.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'ahead-behind', title: 'Ahead and behind counts',
    prompt: 'Export `aheadBehind(commits, local, upstream)` returning `{ ahead, behind }`: `ahead` is the number of commits reachable from `local` but not `upstream`, and `behind` the number reachable from `upstream` but not `local`.',
    fn: 'aheadBehind', params: 'commits, local, upstream',
    sol: code`
      function reach(commits, start) {
        const seen = new Set();
        const stack = [start];
        while (stack.length) {
          const id = stack.pop();
          if (seen.has(id)) continue;
          seen.add(id);
          stack.push(...commits[id].parents);
        }
        return seen;
      }
      export function aheadBehind(commits, local, upstream) {
        const l = reach(commits, local);
        const u = reach(commits, upstream);
        return { ahead: [...l].filter((id) => !u.has(id)).length, behind: [...u].filter((id) => !l.has(id)).length };
      }`,
    cases: [
      [[FORK, 'f2', 'd'], { ahead: 2, behind: 2 }],
      [[FORK, 'd', 'b'], { ahead: 2, behind: 0 }],
      [[FORK, 'b', 'd'], { ahead: 0, behind: 2 }],
      [[FORK, 'c', 'c'], { ahead: 0, behind: 0 }],
    ],
    hints: ['This is two range counts: `upstream..local` and `local..upstream`.', "Build the reachable set from each tip once. `ahead` counts ids in the local set that are not in the upstream set; `behind` is the same count the other way round."],
    why: 'These are the numbers in "Your branch is ahead of origin/main by 2 commits". When both are nonzero the branches have diverged, so a plain push will be rejected and you need to merge or rebase first.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'merge-trees', title: 'Three-way merge of whole files',
    prompt: [
      'Export `mergeTrees(base, ours, theirs)`, three snapshots (`{ path: content }`; a missing path means the file does not exist). For every path in any of them, with `b`, `o`, `t` its content on each side (or `undefined`):',
      '- if `o === t`, keep that result (absent if both deleted it);',
      '- else if `o === b`, take `t` (only theirs changed);',
      '- else if `t === b`, take `o` (only ours changed);',
      '- else it is a conflict: leave the path out of the tree and list it.',
      'Return `{ tree, conflicts }` with `conflicts` sorted.',
    ].join('\n'),
    fn: 'mergeTrees', params: 'base, ours, theirs',
    sol: code`
      export function mergeTrees(base, ours, theirs) {
        const tree = {};
        const conflicts = [];
        const paths = new Set([...Object.keys(base), ...Object.keys(ours), ...Object.keys(theirs)]);
        for (const p of paths) {
          const b = base[p];
          const o = ours[p];
          const t = theirs[p];
          let result;
          if (o === t) result = o;
          else if (o === b) result = t;
          else if (t === b) result = o;
          else {
            conflicts.push(p);
            continue;
          }
          if (result !== undefined) tree[p] = result;
        }
        return { tree, conflicts: conflicts.sort() };
      }`,
    cases: [
      [[{ 'a.txt': '1', 'b.txt': '1' }, { 'a.txt': '2', 'b.txt': '1' }, { 'a.txt': '1', 'b.txt': '3' }], { tree: { 'a.txt': '2', 'b.txt': '3' }, conflicts: [] }],
      [[{ 'a.txt': '1' }, { 'a.txt': '2' }, { 'a.txt': '3' }], { tree: {}, conflicts: ['a.txt'] }],
      [[{ 'a.txt': '1' }, {}, { 'a.txt': '1' }], { tree: {}, conflicts: [] }],
      [[{}, { 'new.txt': 'x' }, {}], { tree: { 'new.txt': 'x' }, conflicts: [] }],
      [[{ 'a.txt': '1' }, {}, { 'a.txt': '2' }], { tree: {}, conflicts: ['a.txt'] }],
      [[{}, { 'n.txt': 'same' }, { 'n.txt': 'same' }], { tree: { 'n.txt': 'same' }, conflicts: [] }],
    ],
    hints: ['Visit the union of paths.', 'Treat "missing" as the value `undefined`; the same rules then handle deletions.'],
    why: 'With the base, each path has a clear owner of the change. Using `undefined` for missing files lets the same three rules handle additions and deletions: a file deleted by ours and untouched by theirs stays deleted. The fifth case is a modify/delete conflict, which git also refuses to guess.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'perform-merge', title: 'Run git merge',
    prompt: [
      'Export `performMerge(repo, branch, mergeId, noFf)`. `repo` is `{ commits, refs, HEAD }` with HEAD naming the current branch. Merge `refs/heads/<branch>` into it and return `{ result, repo }`:',
      '- up to date: `result: "up-to-date"`, repo unchanged;',
      '- fast-forward possible and `noFf` is false: move the current branch to the other tip, `result: "fast-forward"`;',
      '- otherwise add commit `mergeId` with `parents: [ourTip, theirTip]` and `message: "Merge branch \'<branch>\'"`, move the current branch to it, `result: "merge"`.',
    ].join('\n'),
    fn: 'performMerge', params: 'repo, branch, mergeId, noFf',
    sol: code`
      function reaches(commits, from, target) {
        const seen = new Set();
        const stack = [from];
        while (stack.length) {
          const id = stack.pop();
          if (id === target) return true;
          if (seen.has(id)) continue;
          seen.add(id);
          stack.push(...commits[id].parents);
        }
        return false;
      }
      export function performMerge(repo, branch, mergeId, noFf) {
        const ref = repo.HEAD.slice(5);
        const ours = repo.refs[ref];
        const theirs = repo.refs['refs/heads/' + branch];
        if (reaches(repo.commits, ours, theirs)) return { result: 'up-to-date', repo };
        if (!noFf && reaches(repo.commits, theirs, ours)) {
          return { result: 'fast-forward', repo: { ...repo, refs: { ...repo.refs, [ref]: theirs } } };
        }
        const commits = { ...repo.commits, [mergeId]: { parents: [ours, theirs], message: "Merge branch '" + branch + "'" } };
        return { result: 'merge', repo: { ...repo, commits, refs: { ...repo.refs, [ref]: mergeId } } };
      }`,
    cases: [
      [[{ commits: { a: { parents: [] }, b: { parents: ['a'] } }, refs: { 'refs/heads/main': 'a', 'refs/heads/f': 'b' }, HEAD: 'ref: refs/heads/main' }, 'f', 'm', false],
        { result: 'fast-forward', repo: { commits: { a: { parents: [] }, b: { parents: ['a'] } }, refs: { 'refs/heads/main': 'b', 'refs/heads/f': 'b' }, HEAD: 'ref: refs/heads/main' } }],
      [[{ commits: { a: { parents: [] }, b: { parents: ['a'] } }, refs: { 'refs/heads/main': 'a', 'refs/heads/f': 'b' }, HEAD: 'ref: refs/heads/main' }, 'f', 'm', true],
        { result: 'merge', repo: { commits: { a: { parents: [] }, b: { parents: ['a'] }, m: { parents: ['a', 'b'], message: "Merge branch 'f'" } }, refs: { 'refs/heads/main': 'm', 'refs/heads/f': 'b' }, HEAD: 'ref: refs/heads/main' } }],
      [[{ commits: { a: { parents: [] }, b: { parents: ['a'] }, c: { parents: ['a'] } }, refs: { 'refs/heads/main': 'c', 'refs/heads/f': 'b' }, HEAD: 'ref: refs/heads/main' }, 'f', 'm', false],
        { result: 'merge', repo: { commits: { a: { parents: [] }, b: { parents: ['a'] }, c: { parents: ['a'] }, m: { parents: ['c', 'b'], message: "Merge branch 'f'" } }, refs: { 'refs/heads/main': 'm', 'refs/heads/f': 'b' }, HEAD: 'ref: refs/heads/main' } }],
      [[{ commits: { a: { parents: [] }, b: { parents: ['a'] } }, refs: { 'refs/heads/main': 'b', 'refs/heads/f': 'a' }, HEAD: 'ref: refs/heads/main' }, 'f', 'm', false],
        { result: 'up-to-date', repo: { commits: { a: { parents: [] }, b: { parents: ['a'] } }, refs: { 'refs/heads/main': 'b', 'refs/heads/f': 'a' }, HEAD: 'ref: refs/heads/main' } }],
    ],
    hints: ['Reuse the two ancestor checks from `mergeKind`.', 'With `noFf`, skip straight from the up-to-date check to creating the merge commit.'],
    why: 'A merge either does nothing, moves one pointer, or adds one commit with two parents. `--no-ff` forces the last form even when a fast-forward is possible, so the history keeps a visible "this feature was merged here" commit. The first parent is always our tip, which is what makes `--first-parent` logs work.',
    skills: ['version-control'],
  }),
  parsonsEx({
    slug: 'parsons-merge-kind', title: 'Decide the merge type',
    prompt: 'Arrange the lines into `mergeKind(reaches, ours, theirs)`, where `reaches(from, target)` reports whether `target` is an ancestor of `from`.',
    lines: [
      'function mergeKind(reaches, ours, theirs) {',
      "  if (reaches(ours, theirs)) return 'up-to-date';",
      "  if (reaches(theirs, ours)) return 'fast-forward';",
      "  return 'three-way';",
      '}',
    ],
    distractors: ["  if (reaches(ours, theirs)) return 'fast-forward';"],
    hints: ['If theirs is already in our history, is there anything to merge?'],
    explanation: 'If theirs is reachable from ours, there is nothing new to bring in. If ours is reachable from theirs, the branch can slide forward. Only when neither holds is a merge commit needed. The distractor confuses the two directions.',
  }),
  spotEx({
    slug: 'spot-merge-tree-owner', title: 'Their edit disappears',
    prompt: 'With `base = { a: "1" }`, `ours = { a: "1" }`, and `theirs = { a: "2" }`, `mergePath` returns `"1"`, losing the other branch\'s change. Click the buggy line.',
    code: code`
      function mergePath(b, o, t) {
        if (o === t) return o;
        if (o === b) return o;
        if (t === b) return o;
        return 'CONFLICT';
      }`,
    bugLines: [3],
    hints: ['If ours still matches the base, who made a change?'],
    explanation: 'When ours equals the base, only theirs changed the file, so the merge must take `t`. Line 3 returns `o`, silently discarding their edit. Line 4 is correct: when theirs is unchanged, ours wins.',
    skills: ['debugging', 'version-control'],
  }),
  matchEx({
    slug: 'match-merge-options', title: 'Merge options',
    prompt: 'Match each command with its behavior.',
    pairs: [
      ['`git merge --ff-only feature`', 'Fails unless a fast-forward is possible'],
      ['`git merge --no-ff feature`', 'Always creates a merge commit'],
      ['`git merge --squash feature`', 'Stages the combined changes without a merge commit'],
      ['`git merge --abort`', 'Stops a conflicted merge and restores the pre-merge state'],
      ['`git merge-base main feature`', 'Prints the best common ancestor'],
    ],
    hints: ['A squash merge records no second parent.'],
    explanation: '`--ff-only` and `--no-ff` are opposite policies about the shape of history. `--squash` puts all of the branch\'s changes in the index for one ordinary commit, so the branch is not recorded as merged. `--abort` gets you out of a conflicted merge.',
  }),
  drill({
    slug: 'merge-bases', title: 'Challenge: all merge bases', difficulty: 3,
    prompt: [
      'In a **criss-cross** history, two commits can have more than one best common ancestor. Export `mergeBases(commits, a, b)` returning **all** best common ancestors, sorted.',
      'A common ancestor is reachable from both `a` and `b`. It is *best* when it is not a proper ancestor of another common ancestor. This is what `git merge-base --all` prints.',
    ].join('\n'),
    fn: 'mergeBases', params: 'commits, a, b',
    sol: code`
      function reach(commits, start) {
        const seen = new Set();
        const stack = [start];
        while (stack.length) {
          const id = stack.pop();
          if (seen.has(id)) continue;
          seen.add(id);
          stack.push(...commits[id].parents);
        }
        return seen;
      }
      export function mergeBases(commits, a, b) {
        const fromB = reach(commits, b);
        const common = [...reach(commits, a)].filter((id) => fromB.has(id));
        const reachOf = new Map(common.map((id) => [id, reach(commits, id)]));
        return common.filter((c) => !common.some((d) => d !== c && reachOf.get(d).has(c))).sort();
      }`,
    cases: [
      [[CRISS, 'b3', 'c3'], ['b1', 'c1']],
      [[CRISS, 'b2', 'c2'], ['b1', 'c1']],
      [[CRISS, 'b3', 'b1'], ['b1']],
      [[FORK, 'd', 'f2'], ['b']],
      [[dag([['x', []], ['y', []]]), 'x', 'y'], []],
    ],
    hints: [
      'Compute the common ancestors as a set intersection.',
      'For each candidate, check whether any *other* candidate can reach it.',
      'Cache each candidate\'s reachable set so you do not recompute it for every pair.',
    ],
    why: 'In a criss-cross, `b1` and `c1` are both common ancestors and neither descends from the other, so both are best. Git\'s default "recursive"/"ort" strategy handles this by first merging the bases into a virtual base. Caching the reachable sets keeps the pairwise check from redoing the same walks.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'merged-branches', title: 'git branch --merged',
    prompt: 'Export `mergedBranches(repo, target)` returning the short names of branches (`refs/heads/*`) whose tip is reachable from `refs/heads/<target>`, excluding `target` itself, sorted. These branches can be deleted safely after a release.',
    fn: 'mergedBranches', params: 'repo, target',
    sol: code`
      export function mergedBranches(repo, target) {
        const seen = new Set();
        const stack = [repo.refs['refs/heads/' + target]];
        while (stack.length) {
          const id = stack.pop();
          if (seen.has(id)) continue;
          seen.add(id);
          stack.push(...repo.commits[id].parents);
        }
        return Object.entries(repo.refs)
          .filter(([ref, tip]) => ref.startsWith('refs/heads/') && ref !== 'refs/heads/' + target && seen.has(tip))
          .map(([ref]) => ref.slice(11))
          .sort();
      }`,
    cases: [
      [[{ commits: FORK, refs: { 'refs/heads/main': 'd', 'refs/heads/feature': 'f2', 'refs/heads/old': 'b', 'refs/tags/v1': 'a' } }, 'main'], ['old']],
      [[{ commits: FORK, refs: { 'refs/heads/main': 'd', 'refs/heads/feature': 'f2', 'refs/heads/wip': 'f1' } }, 'feature'], ['wip']],
      [[{ commits: CRISS, refs: { 'refs/heads/main': 'b3', 'refs/heads/x': 'c1', 'refs/heads/y': 'c2' } }, 'main'], ['x']],
    ],
    hints: ['Walk once from the target tip, then test every branch tip against that set.', "Only keys that start with `refs/heads/` are branches; strip that prefix for the name, skip `target` itself, keep the ones whose tip is in the reachable set, and sort."],
    why: 'A branch is merged when its tip is already in the target\'s history, so deleting it loses nothing. This is the same reachability set the merge-base challenge builds, applied to cleanup. Tags are ignored because they are not branches.',
    skills: ['version-control'],
    reviewOf: `${C}/merge-base-ff/merge-bases`,
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const lines = lesson('line-merges', 'Line Merges and Conflict Markers', `
## Merging inside a file

When both branches change the same file, git merges it **line by line**, using the same three-way rule as for whole files: for each region, if only one side changed it, take that side. If both sides changed the same region differently, write a **conflict** into the file and let a human decide.

A conflict in the file looks like this:

\`\`\`
const timeout = 30;
<<<<<<< HEAD
const retries = 3;
=======
const retries = 5;
>>>>>>> feature
export { timeout, retries };
\`\`\`

- \`<<<<<<< HEAD\` starts the conflict; the lines after it are **ours**.
- \`=======\` separates ours from theirs.
- \`>>>>>>> feature\` ends it; the lines before it are **theirs**.
- With \`merge.conflictStyle = diff3\` (or \`zdiff3\`), a \`||||||| base\` section shows the original lines between ours and theirs. It is often the clue to the right answer.

Resolving means editing the file until no markers remain, then \`git add\` to mark it resolved, then \`git commit\` to finish the merge.

### Worked example: aligned lines

Suppose no lines were inserted or deleted, so line \`i\` of each version lines up:

\`\`\`js
const base   = ['a', 'b', 'c'];
const ours   = ['a', 'B', 'c'];
const theirs = ['a', 'b', 'C'];
\`\`\`

Line 0 is the same everywhere. Line 1: ours changed it and theirs did not, so take \`'B'\`. Line 2: only theirs changed it, so take \`'C'\`. The result \`['a', 'B', 'C']\` is clean. If theirs had also changed line 1 to \`'X'\`, line 1 would become a conflict block.

### Common mistakes

- Deleting the markers and keeping only your side without reading theirs. That silently reverts a teammate's work.
- Leaving a stray \`=======\` in the file. Many teams add a pre-commit check that rejects marker lines.
- Thinking a clean merge means correct code. Two clean edits can still break each other (a renamed function on one side, a new caller on the other). Run the tests.
`, [
  quiz({
    slug: 'quiz-conflict-sections',
    prompt: 'In a conflict block, which lines come between `=======` and `>>>>>>> feature`?',
    options: [
      'The version from the branch being merged in (theirs)',
      'The version from the current branch (ours)',
      'The original lines from the merge base',
      'Git\'s suggested resolution',
    ],
    answer: 0,
    hints: ['The label on the closing marker names the branch.'],
    explanation: 'Ours sits between `<<<<<<<` and `=======`, and theirs sits between `=======` and `>>>>>>>`. The base only appears, in a `|||||||` section, if you enable the diff3 conflict style. Git never suggests a resolution inside the markers.',
  }),
  outputEx({
    slug: 'output-render-conflict',
    prompt: 'This function renders one conflict block in diff3 style. Predict the output.',
    code: code`
      function render(ours, base, theirs) {
        return [
          '<<<<<<< ours',
          ...ours,
          '||||||| base',
          ...base,
          '=======',
          ...theirs,
          '>>>>>>> theirs',
        ];
      }
      const out = render(['retries = 3'], ['retries = 1'], []);
      console.log(out.length);
      console.log(out.join('\\n'));`,
    hints: ['An empty array spreads to nothing.'],
    explanation: 'The block has four marker lines plus one line each for ours and base, and nothing for theirs: 6 lines. An empty theirs section means the other branch **deleted** the line while we edited it. Seeing the base (`retries = 1`) is what makes that clear.',
    skills: ['version-control'],
  }),
  stepsEx({
    slug: 'worked-aligned-merge',
    title: 'Merging aligned lines',
    prompt: 'Merge `base = ["host", "port = 80", "debug = off"]`, `ours = ["host", "port = 8080", "debug = off"]`, and `theirs = ["host", "port = 80", "debug = on"]` line by line.',
    steps: [
      { text: 'Line 0 is `"host"` in all three versions, so it goes straight into the result.',
        question: 'Line 1: ours has "port = 8080", theirs has the base value "port = 80". What does the merge take?', options: ['"port = 8080"', '"port = 80"', 'A conflict'], answer: 0 },
      { text: 'Theirs still equals the base on line 1, so only ours changed it, and the merge takes `"port = 8080"`.',
        question: 'Line 2: ours equals the base, theirs has "debug = on". What does the merge take?', options: ['"debug = on"', '"debug = off"', 'A conflict'], answer: 0 },
      { text: 'Only theirs changed line 2, so take `"debug = on"`. The result is clean: `["host", "port = 8080", "debug = on"]`.',
        question: 'If theirs had changed line 1 to "port = 9090", what would line 1 become?', options: ['A conflict block showing both values', '"port = 9090", because theirs always wins', '"port = 8080" because ours wins'], answer: 0 },
      { text: 'Both sides changed line 1 differently from the base, so git writes `<<<<<<< ours`, `port = 8080`, `=======`, `port = 9090`, `>>>>>>> theirs`. Neither side wins automatically; a person decides.' },
    ],
    hints: ['Compare each side with the base, not with each other.'],
    explanation: 'The base tells you who changed each line. One-sided changes merge cleanly; a line both sides changed differently becomes a conflict.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'merge-line', title: 'Merge one line', difficulty: 1,
    prompt: 'Export `mergeLine(base, ours, theirs)` for three versions of a single line. Return the merged line, or `null` for a conflict (both sides changed it differently).',
    fn: 'mergeLine', params: 'base, ours, theirs',
    sol: code`
      export function mergeLine(base, ours, theirs) {
        if (ours === theirs) return ours;
        if (ours === base) return theirs;
        if (theirs === base) return ours;
        return null;
      }`,
    cases: [
      [['x', 'x', 'x'], 'x'],
      [['x', 'y', 'x'], 'y'],
      [['x', 'x', 'z'], 'z'],
      [['x', 'y', 'y'], 'y'],
      [['x', 'y', 'z'], null],
      [['', 'a', ''], 'a'],
    ],
    hints: ['Check "both sides agree" first.'],
    why: 'Four outcomes cover every case: agreement, one-sided change on either side, or a true conflict. When both sides made the identical change, there is no conflict, which is why the agreement check comes first.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'merge-aligned', title: 'Merge aligned files with markers',
    prompt: [
      'Export `mergeAligned(base, ours, theirs)`, three arrays of lines with the **same length** (no insertions or deletions). Merge each line with the three-way rule. Consecutive conflicting lines form **one** block, written as:',
      '`"<<<<<<< ours"`, the ours lines, `"======="`, the theirs lines, `">>>>>>> theirs"`.',
      'Return `{ lines, conflicts }` where `conflicts` is the number of blocks.',
    ].join('\n'),
    fn: 'mergeAligned', params: 'base, ours, theirs',
    sol: code`
      export function mergeAligned(base, ours, theirs) {
        const lines = [];
        let conflicts = 0;
        let i = 0;
        while (i < base.length) {
          const b = base[i], o = ours[i], t = theirs[i];
          if (o === t || o === b || t === b) {
            lines.push(o === b ? t : o);
            i++;
            continue;
          }
          const os = [];
          const ts = [];
          while (i < base.length && ours[i] !== theirs[i] && ours[i] !== base[i] && theirs[i] !== base[i]) {
            os.push(ours[i]);
            ts.push(theirs[i]);
            i++;
          }
          lines.push('<<<<<<< ours', ...os, '=======', ...ts, '>>>>>>> theirs');
          conflicts++;
        }
        return { lines, conflicts };
      }`,
    cases: [
      [[['a', 'b', 'c'], ['a', 'B', 'c'], ['a', 'b', 'C']], { lines: ['a', 'B', 'C'], conflicts: 0 }],
      [[['a', 'b', 'c'], ['a', 'X', 'c'], ['a', 'Y', 'c']], { lines: ['a', '<<<<<<< ours', 'X', '=======', 'Y', '>>>>>>> theirs', 'c'], conflicts: 1 }],
      [[['1', '2', '3', '4'], ['1', 'a', 'b', '4'], ['1', 'x', 'y', '4']],
        { lines: ['1', '<<<<<<< ours', 'a', 'b', '=======', 'x', 'y', '>>>>>>> theirs', '4'], conflicts: 1 }],
      [[['1', '2', '3'], ['A', '2', 'C'], ['X', '2', 'Z']],
        { lines: ['<<<<<<< ours', 'A', '=======', 'X', '>>>>>>> theirs', '2', '<<<<<<< ours', 'C', '=======', 'Z', '>>>>>>> theirs'], conflicts: 2 }],
      [[[], [], []], { lines: [], conflicts: 0 }],
    ],
    hints: ['When a line conflicts, keep consuming lines while they also conflict.', 'For a clean line, `o === b ? t : o` picks the changed side.'],
    why: 'Grouping consecutive conflicting lines gives one block per disputed region, which is how git presents conflicts and how people resolve them. The fourth case shows that a clean line in between splits the conflicts into two blocks.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'find-markers', title: 'Pre-commit check for markers',
    prompt: 'Export `findMarkers(text)` returning the 1-based line numbers of conflict marker lines: lines that start with `<<<<<<<`, `|||||||`, or `>>>>>>>`, or that are exactly `=======`. Lines are separated by `\\n`.',
    fn: 'findMarkers', params: 'text',
    sol: code`
      export function findMarkers(text) {
        const out = [];
        text.split('\\n').forEach((line, i) => {
          if (line.startsWith('<<<<<<<') || line.startsWith('|||||||') || line.startsWith('>>>>>>>') || line === '=======') out.push(i + 1);
        });
        return out;
      }`,
    cases: [
      [['a\n<<<<<<< HEAD\nb\n=======\nc\n>>>>>>> feature\nd'], [2, 4, 6]],
      [['clean file\nno markers'], []],
      [['title\n=========\nsection'], []],
      [['x = a ======= b\n  =======\n<<<<<<< ours\n||||||| base\n=======\n>>>>>>> theirs'], [3, 4, 5, 6]],
    ],
    hints: ['Split on `\\n` and test each line; remember the index is 0-based.', 'The separator must match exactly, or Markdown underlines would be flagged.'],
    why: 'A merge left with markers in it still compiles in some languages (Markdown, YAML strings), so teams add a check like this to a pre-commit hook or CI. Matching the separator exactly avoids false alarms on Markdown headings underlined with `=` signs and on indented text.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'parse-conflicts', title: 'Parse conflict markers',
    prompt: [
      'Export `parseConflicts(text)`. Split the text on `\\n` and return a list of segments:',
      '- `{ type: "clean", lines }` for runs of normal lines (omit empty runs),',
      '- `{ type: "conflict", ours, base, theirs }` for each conflict block. `base` is `null` unless the block has a `|||||||` section.',
      'Markers: a line starting with `<<<<<<<` opens a block; `|||||||` starts the base section; a line exactly `=======` starts theirs; a line starting with `>>>>>>>` closes the block.',
    ].join('\n'),
    fn: 'parseConflicts', params: 'text',
    sol: code`
      export function parseConflicts(text) {
        const out = [];
        let clean = [];
        let block = null;
        let section = null;
        for (const line of text.split('\\n')) {
          if (!block && line.startsWith('<<<<<<<')) {
            if (clean.length) out.push({ type: 'clean', lines: clean });
            clean = [];
            block = { type: 'conflict', ours: [], base: null, theirs: [] };
            section = 'ours';
          } else if (block && line.startsWith('|||||||')) {
            block.base = [];
            section = 'base';
          } else if (block && line === '=======') {
            section = 'theirs';
          } else if (block && line.startsWith('>>>>>>>')) {
            out.push(block);
            block = null;
          } else if (block) {
            block[section].push(line);
          } else {
            clean.push(line);
          }
        }
        if (clean.length) out.push({ type: 'clean', lines: clean });
        return out;
      }`,
    cases: [
      [['a\n<<<<<<< HEAD\nb\n=======\nc\n>>>>>>> feature\nd'],
        [{ type: 'clean', lines: ['a'] }, { type: 'conflict', ours: ['b'], base: null, theirs: ['c'] }, { type: 'clean', lines: ['d'] }]],
      [['<<<<<<< ours\nx = 1\n||||||| base\nx = 0\n=======\n>>>>>>> theirs'],
        [{ type: 'conflict', ours: ['x = 1'], base: ['x = 0'], theirs: [] }]],
      [['just text\nmore'], [{ type: 'clean', lines: ['just text', 'more'] }]],
      [['<<<<<<< a\n1\n=======\n2\n>>>>>>> b\n<<<<<<< a\n3\n=======\n4\n>>>>>>> b'],
        [{ type: 'conflict', ours: ['1'], base: null, theirs: ['2'] }, { type: 'conflict', ours: ['3'], base: null, theirs: ['4'] }]],
    ],
    hints: ['Track the current block and which section (`ours`, `base`, `theirs`) you are filling.', 'Flush the pending clean lines when a block opens and once more at the end.'],
    why: 'A small state machine is all a conflict parser needs: the marker lines switch sections and every other line is appended to the current one. Merge tools and editors use exactly this structure to offer "accept ours / theirs / both" buttons.',
    skills: ['version-control'],
  }),
  tested({
    slug: 'resolve-conflicts', title: 'Resolve every conflict',
    prompt: [
      'Export `resolveConflicts(text, picks)`. `picks[i]` decides the i-th conflict block: `"ours"`, `"theirs"`, `"base"`, or `"both"` (ours lines, then theirs lines). Return the resolved text joined with `\\n`, with no markers left.',
      'Throw an Error if there are fewer picks than conflicts, or if `"base"` is picked for a block without a base section.',
    ].join('\n'),
    fn: 'resolveConflicts', params: 'text, picks',
    sol: code`
      export function resolveConflicts(text, picks) {
        const out = [];
        let block = null;
        let section = null;
        let n = 0;
        for (const line of text.split('\\n')) {
          if (!block && line.startsWith('<<<<<<<')) {
            block = { ours: [], base: null, theirs: [] };
            section = 'ours';
          } else if (block && line.startsWith('|||||||')) {
            block.base = [];
            section = 'base';
          } else if (block && line === '=======') {
            section = 'theirs';
          } else if (block && line.startsWith('>>>>>>>')) {
            const pick = picks[n++];
            if (pick === undefined) throw new Error('unresolved conflict ' + n);
            if (pick === 'both') out.push(...block.ours, ...block.theirs);
            else if (pick === 'base' && block.base === null) throw new Error('no base section in conflict ' + n);
            else out.push(...block[pick]);
            block = null;
          } else if (block) {
            block[section].push(line);
          } else {
            out.push(line);
          }
        }
        return out.join('\\n');
      }`,
    pre: `const T = 'top\\n<<<<<<< HEAD\\nretries = 3\\n||||||| base\\nretries = 1\\n=======\\nretries = 5\\n>>>>>>> feature\\nmid\\n<<<<<<< HEAD\\nA\\n=======\\nB\\n>>>>>>> feature\\nend';`,
    tests: [
      ['ours and theirs', `assert.equal(mod.resolveConflicts(T, ['ours', 'theirs']), 'top\\nretries = 3\\nmid\\nB\\nend');`],
      ['base and both', `assert.equal(mod.resolveConflicts(T, ['base', 'both']), 'top\\nretries = 1\\nmid\\nA\\nB\\nend');`],
      ['text without conflicts is unchanged', `assert.equal(mod.resolveConflicts('a\\nb', []), 'a\\nb');`],
      ['too few picks throws', `assert.throws(() => mod.resolveConflicts(T, ['ours']));`],
      ['base without a base section throws', `assert.throws(() => mod.resolveConflicts(T, ['ours', 'base']));`],
    ],
    hints: ['Reuse the parser\'s state machine, but write resolved lines straight to the output.', 'Count blocks as they close and look up `picks[n]`.'],
    why: 'Resolution is the parser plus one decision per block. Throwing on a missing pick mirrors git refusing to commit while conflicts remain, and refusing `"base"` without a base section avoids silently deleting both sides.',
    skills: ['version-control'],
  }),
  parsonsEx({
    slug: 'parsons-keep-ours', title: 'Keep our side of every conflict',
    prompt: 'Arrange the lines into `keepOurs(lines)`, which drops the markers and the theirs section of every conflict (no base sections).',
    lines: [
      'function keepOurs(lines) {',
      '  const out = [];',
      "  let section = 'clean';",
      '  for (const line of lines) {',
      "    if (line.startsWith('<<<<<<<')) section = 'ours';",
      "    else if (line === '=======') section = 'theirs';",
      "    else if (line.startsWith('>>>>>>>')) section = 'clean';",
      "    else if (section !== 'theirs') out.push(line);",
      '  }',
      '  return out;',
      '}',
    ],
    distractors: ["    else if (section === 'ours') out.push(line);"],
    hints: ['Clean lines outside any conflict must be kept too.'],
    explanation: 'Marker lines only switch the section and are never copied. Every other line is kept unless it is in the theirs section. The distractor keeps only lines inside the ours section, so all the clean lines around the conflicts would vanish.',
  }),
  spotEx({
    slug: 'spot-both-order', title: '"Accept both" puts theirs first',
    prompt: 'A merge tool\'s "accept both" button should produce ours then theirs, but for `ours = ["a"]` and `theirs = ["b"]` it produces `["b", "a"]`. Click the buggy line.',
    code: code`
      function applyPick(block, pick) {
        if (pick === 'ours') return block.ours;
        if (pick === 'theirs') return block.theirs;
        if (pick === 'both') return [...block.theirs, ...block.ours];
        throw new Error('unknown pick: ' + pick);
      }`,
    bugLines: [4],
    hints: ['Which side should come first?'],
    explanation: 'Line 4 spreads theirs before ours. Accept-both must keep the conflict\'s own order, ours then theirs: `[...block.ours, ...block.theirs]`. Order matters, for example when both sides added an import or a list entry.',
    skills: ['debugging', 'version-control'],
  }),
  matchEx({
    slug: 'match-markers', title: 'Read the markers',
    prompt: 'Match each conflict marker line with what it means.',
    pairs: [
      ['`<<<<<<< HEAD`', 'Start of the block; our lines follow'],
      ['`||||||| base`', 'The original lines from the merge base follow'],
      ['`=======`', 'Separator; their lines follow'],
      ['`>>>>>>> feature`', 'End of the block, labeled with their branch'],
    ],
    hints: ['The base section only appears with the diff3 or zdiff3 style.'],
    explanation: 'The markers split a block into ours, an optional base, and theirs. Labels after the opening and closing markers tell you which ref each side came from.',
  }),
  fillEx({
    slug: 'fill-conflict-commands', title: 'Finishing a conflicted merge',
    prompt: 'Fill in the commands described by the comments.',
    template: '# give up on the merge and go back to before it started\ngit merge --___\n# take their whole version of config.json\ngit restore --___ config.json\n# after editing app.js by hand, mark it resolved\ngit ___ app.js\n# show the base section in future conflicts\ngit config merge.conflictStyle ___',
    blanks: [['abort'], ['theirs'], ['add'], ['diff3', 'zdiff3']],
    hints: ['Resolved files are marked by staging them.'],
    explanation: '`git merge --abort` restores the pre-merge state. `git restore --theirs` (or `--ours`) writes one side\'s version of a conflicted file. Staging a file with `git add` tells git its conflict is resolved, and the `diff3` style adds the base section to future conflict blocks.',
  }),
  drill({
    slug: 'merge-lines', title: 'Challenge: three-way merge with insertions and deletions', difficulty: 3,
    prompt: [
      'Real edits insert and delete lines, so versions no longer line up. Export `mergeLines(base, ours, theirs)` (arrays of lines) using the diff3 idea:',
      '1. Match `base` against `ours` with a longest common subsequence (LCS), and `base` against `theirs` the same way.',
      '2. Base lines matched in **both** are *anchors*. Between consecutive anchors (and before the first and after the last), compare the three chunks: if ours equals base, take theirs; if theirs equals base, take ours; if ours equals theirs, take it; otherwise emit a conflict block (`"<<<<<<< ours"`, ours chunk, `"======="`, theirs chunk, `">>>>>>> theirs"`).',
      '3. Copy each anchor line through.',
      'Return `{ lines, conflicts }`. Test inputs have unique lines, so the LCS is unambiguous.',
    ].join('\n'),
    fn: 'mergeLines', params: 'base, ours, theirs',
    sol: code`
      function lcsPairs(a, b) {
        const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
        for (let i = a.length - 1; i >= 0; i--)
          for (let j = b.length - 1; j >= 0; j--)
            dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
        const pairs = new Map();
        let i = 0, j = 0;
        while (i < a.length && j < b.length) {
          if (a[i] === b[j]) { pairs.set(i, j); i++; j++; }
          else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
          else j++;
        }
        return pairs;
      }
      const same = (x, y) => x.length === y.length && x.every((v, k) => v === y[k]);
      export function mergeLines(base, ours, theirs) {
        const mo = lcsPairs(base, ours);
        const mt = lcsPairs(base, theirs);
        const anchors = [];
        for (let k = 0; k < base.length; k++) if (mo.has(k) && mt.has(k)) anchors.push([k, mo.get(k), mt.get(k)]);
        anchors.push([base.length, ours.length, theirs.length]);
        const lines = [];
        let conflicts = 0;
        let bi = 0, oi = 0, ti = 0;
        for (const [bk, ok, tk] of anchors) {
          const B = base.slice(bi, bk), O = ours.slice(oi, ok), T = theirs.slice(ti, tk);
          if (same(O, B)) lines.push(...T);
          else if (same(T, B)) lines.push(...O);
          else if (same(O, T)) lines.push(...O);
          else {
            lines.push('<<<<<<< ours', ...O, '=======', ...T, '>>>>>>> theirs');
            conflicts++;
          }
          if (bk < base.length) lines.push(base[bk]);
          bi = bk + 1; oi = ok + 1; ti = tk + 1;
        }
        return { lines, conflicts };
      }`,
    cases: [
      [[['a', 'b', 'c'], ['a', 'B', 'c'], ['a', 'b', 'c', 'd']], { lines: ['a', 'B', 'c', 'd'], conflicts: 0 }],
      [[['a', 'c'], ['a', 'x', 'c'], ['a', 'y', 'c']], { lines: ['a', '<<<<<<< ours', 'x', '=======', 'y', '>>>>>>> theirs', 'c'], conflicts: 1 }],
      [[['a', 'b', 'c'], ['a', 'c'], ['a', 'b', 'c']], { lines: ['a', 'c'], conflicts: 0 }],
      [[['a', 'b'], ['a', 'X'], ['a', 'X']], { lines: ['a', 'X'], conflicts: 0 }],
      [[['a', 'b', 'c'], ['a', 'c'], ['a', 'B', 'c']], { lines: ['a', '<<<<<<< ours', '=======', 'B', '>>>>>>> theirs', 'c'], conflicts: 1 }],
      [[['1', '2', '3', '4', '5'], ['0', '1', 'X', '3', '4', '5'], ['1', '2', '3', '4', 'Y', '6']], { lines: ['0', '1', 'X', '3', '4', 'Y', '6'], conflicts: 0 }],
      [[[], ['new'], []], { lines: ['new'], conflicts: 0 }],
    ],
    hints: [
      'Write `lcsPairs(a, b)` returning a Map from base index to matched index, using the classic dynamic-programming table.',
      'Add a sentinel anchor at the end (`[base.length, ours.length, theirs.length]`) so the last chunk is handled like the others.',
      'Each chunk is `slice(previous + 1, anchor)` on all three arrays.',
    ],
    why: 'Anchors are lines nobody touched, so they split the files into independent regions, and each region gets the same three-way rule as a single line. The fifth case is a delete/modify conflict: ours deleted `b` while theirs changed it, so the ours section of the block is empty. Real git uses a smarter diff (Myers or histogram) and merges adjacent regions, but the anchor-and-chunk idea is the same.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'conflict-stats', title: 'Summarize a conflicted file',
    prompt: 'Export `conflictStats(text)` returning `{ conflicts, oursLines, theirsLines, withBase }`: the number of conflict blocks, the total lines in all ours sections, the total in all theirs sections, and how many blocks have a `|||||||` base section. Use the marker rules from this lesson.',
    fn: 'conflictStats', params: 'text',
    sol: code`
      export function conflictStats(text) {
        const s = { conflicts: 0, oursLines: 0, theirsLines: 0, withBase: 0 };
        let section = null;
        for (const line of text.split('\\n')) {
          if (!section && line.startsWith('<<<<<<<')) { section = 'ours'; s.conflicts++; }
          else if (section && line.startsWith('|||||||')) { section = 'base'; s.withBase++; }
          else if (section && line === '=======') section = 'theirs';
          else if (section && line.startsWith('>>>>>>>')) section = null;
          else if (section === 'ours') s.oursLines++;
          else if (section === 'theirs') s.theirsLines++;
        }
        return s;
      }`,
    cases: [
      [['a\n<<<<<<< HEAD\nb\nb2\n=======\nc\n>>>>>>> feature\nd'], { conflicts: 1, oursLines: 2, theirsLines: 1, withBase: 0 }],
      [['<<<<<<< o\n||||||| base\nold\n=======\nnew\n>>>>>>> t\n<<<<<<< o\nx\n=======\n>>>>>>> t'], { conflicts: 2, oursLines: 1, theirsLines: 1, withBase: 1 }],
      [['clean'], { conflicts: 0, oursLines: 0, theirsLines: 0, withBase: 0 }],
    ],
    hints: ['Use the same section state machine; count instead of collecting.', "`<<<<<<<` starts a block (count it), `|||||||` switches to base (mark the block as having a base once), `=======` switches to theirs, `>>>>>>>` ends the block. Count lines into ours or theirs only while in that section."],
    why: 'This is the parser again in a different job: reporting instead of resolving. A summary like this is what a merge tool shows in its file list, and an empty ours or theirs section is a quick signal that one side deleted code, which deserves a careful look.',
    skills: ['version-control'],
    reviewOf: `${C}/line-merges/merge-lines`,
  }),
]);

export default module_('merging', 'Merging & Conflicts', [bases, lines]);
