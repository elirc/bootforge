import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested } from './_kit.mjs';

const C = 'git-workflow/rewriting-history';

// Sample history with trees:  m0 <- m1 <- m2 (main);  m0 <- f1 <- f2 (feature)
const TREES = {
  m0: { parents: [], message: 'Initial commit', tree: { 'app.js': 'v1', 'README.md': 'readme' } },
  m1: { parents: ['m0'], message: 'Update readme', tree: { 'app.js': 'v1', 'README.md': 'readme v2' } },
  m2: { parents: ['m1'], message: 'Add license', tree: { 'app.js': 'v1', 'README.md': 'readme v2', LICENSE: 'MIT' } },
  f1: { parents: ['m0'], message: 'Add search', tree: { 'app.js': 'v1', 'README.md': 'readme', 'search.js': 's1' } },
  f2: { parents: ['f1'], message: 'Wire search into app', tree: { 'app.js': 'v2', 'README.md': 'readme', 'search.js': 's1' } },
};

// ---------------------------------------------------------------- Lesson 1

const replay = lesson('rebase-replay', 'Rebase as Replaying Patches', `
## Moving work onto a new base

\`git rebase main\` (run on \`feature\`) takes the commits that are on feature but not on main and **replays** them, one at a time, on top of main's tip. The result looks as if you had started the feature branch today.

\`\`\`
before:  m0 <- m1 <- m2          main
           \\
            f1 <- f2             feature

after:   m0 <- m1 <- m2 <- f1' <- f2'   feature
\`\`\`

Replaying a commit means: compute its **patch** (the difference between the commit and its parent), then apply that patch to the new base. This is exactly what \`git cherry-pick\` does for a single commit. Rebase is a series of cherry-picks.

The replayed commits \`f1'\` and \`f2'\` are **new commits with new ids**. Their parent is different, so their content hash is different, even if the message and the change are the same. The old \`f1\` and \`f2\` still exist until garbage collection; the branch just stops pointing at them.

### Worked example: apply a patch

A patch in this course maps each changed path to \`[from, to]\`, with \`null\` for "file absent":

\`\`\`js
const patch = { 'app.js': ['v1', 'v2'], 'search.js': [null, 's1'] };
const tree = { 'app.js': 'v1', 'README.md': 'readme v2' };
\`\`\`

1. \`app.js\` is currently \`'v1'\`, which matches \`from\`, so it becomes \`'v2'\`.
2. \`search.js\` is absent, matching \`null\`, so it is created with \`'s1'\`.
3. \`README.md\` is not in the patch, so the new base's version is kept.

If \`app.js\` had been \`'v9'\` on the new base, the patch would not apply cleanly. That path is a conflict, and rebase stops so you can fix it, then \`git rebase --continue\`.

### The golden rule

**Do not rebase commits that other people already have.** Rebasing replaces commits with new ones. If a teammate built on the old ones, their history and yours now disagree, and the next merge will duplicate work. Rebase your own local or private branch freely. For shared branches, merge.

### Common mistakes

- Replaying commits newest first. Each patch assumes the previous one was applied, so replay oldest first.
- Force-pushing a rebased shared branch with plain \`--force\`. Use \`--force-with-lease\` so you cannot overwrite commits you have not seen.
- Expecting the old ids to survive. Any tool that recorded \`f1\`'s id (a review comment, a CI run) now points at a commit no branch contains.
`, [
  quiz({
    slug: 'quiz-new-ids',
    prompt: 'After `git rebase main`, why do the replayed commits have new ids, even when the code change in each one is identical?',
    options: [
      'A commit id hashes its parent id and its tree, and both changed',
      'Git adds a random number to rebased commits',
      'The author date is always reset to now',
      'Rebase renames every changed file',
    ],
    answer: 0,
    hints: ['What does a commit object contain?'],
    explanation: 'A commit id is the hash of the commit object, which includes the parent id and the snapshot. The new parent alone guarantees a new id, and the snapshot also differs because it now includes main\'s changes. The author date is kept by default.',
  }),
  flashcard({
    slug: 'card-golden-rule',
    front: 'What is the golden rule of rebasing?',
    back: 'Do not rebase commits that exist outside your repository (that others may have built on). Rebase private work; merge shared branches.',
    explanation: 'Rebasing replaces commits with new ones. Anyone holding the old ones ends up with diverged, duplicated history.',
  }),
  stepsEx({
    slug: 'worked-rebase',
    title: 'Replaying a feature branch',
    prompt: 'main is `m0 <- m1 <- m2`, and feature is `m0 <- f1 <- f2`. You run `git rebase main` on feature. Follow what git does.',
    steps: [
      { text: 'Git finds the commits to replay: those reachable from feature but not from main.',
        question: 'Which commits are they, in replay order?', options: ['f1 then f2', 'f2 then f1', 'm1, m2, f1, f2'], answer: 0 },
      { text: 'The range `main..feature` is `{f1, f2}`. They are replayed oldest first, because `f2`\'s patch was written on top of `f1`. Git starts from main\'s tip `m2` and applies `f1`\'s patch (it adds `search.js`).',
        question: 'What is the parent of the new commit f1\'?', options: ['m2', 'm0', 'f1'], answer: 0 },
      { text: '`f1\'` is a new commit whose parent is `m2`. Next, `f2`\'s patch changes `app.js` from `v1` to `v2`. On `f1\'` the file is still `v1`, because main never touched it.',
        question: 'Does f2\'s patch apply cleanly?', options: ['Yes, app.js matches the patch\'s "from" value', 'No, it conflicts'], answer: 0 },
      { text: 'It applies, creating `f2\'` with parent `f1\'`. Git moves `feature` to `f2\'`. History is now linear: `m0 <- m1 <- m2 <- f1\' <- f2\'`, and the original `f1`, `f2` are no longer on any branch. Merging feature into main is now a fast-forward.' },
    ],
    hints: ['Rebase is a series of cherry-picks onto a new starting point.'],
    explanation: 'Rebase computes `upstream..branch`, replays those patches oldest first onto the upstream tip, and moves the branch to the last new commit. The result is linear history with new commit ids.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'commit-patch', title: 'Compute a commit\'s patch', difficulty: 1,
    prompt: 'Export `commitPatch(parentTree, tree)` returning a patch object: for every path whose content differs between the two snapshots, map it to `[from, to]`, using `null` when the file is absent on that side. Unchanged paths are left out.',
    fn: 'commitPatch', params: 'parentTree, tree',
    sol: code`
      export function commitPatch(parentTree, tree) {
        const patch = {};
        for (const p of new Set([...Object.keys(parentTree), ...Object.keys(tree)])) {
          const from = p in parentTree ? parentTree[p] : null;
          const to = p in tree ? tree[p] : null;
          if (from !== to) patch[p] = [from, to];
        }
        return patch;
      }`,
    cases: [
      [[TREES.f1.tree, TREES.f2.tree], { 'app.js': ['v1', 'v2'] }],
      [[TREES.m0.tree, TREES.f1.tree], { 'search.js': [null, 's1'] }],
      [[{ 'a.txt': 'x', 'old.txt': 'o' }, { 'a.txt': 'x' }], { 'old.txt': ['o', null] }],
      [[{ 'a.txt': '' }, { 'a.txt': '' }], {}],
    ],
    hints: ['Use `in` to tell "absent" apart from an empty file.'],
    why: 'A commit stores a snapshot, so its patch is derived by comparing it with its parent. Recording both `from` and `to` is what lets the patch be checked against a different base later: it only applies cleanly if the file still looks like `from`.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'apply-patch', title: 'Apply a patch to a new base',
    prompt: [
      'Export `applyPatch(tree, patch)` returning `{ tree, conflicts }` (never mutate the input). For each `[from, to]` in the patch, with `current` the path\'s content in `tree` (or `null` if absent):',
      '- if `current === from`, set the path to `to` (delete it when `to` is `null`);',
      '- else if `current === to`, the change is already there: leave it;',
      '- otherwise it is a conflict: leave the path unchanged and list it.',
      '`conflicts` is sorted.',
    ].join('\n'),
    fn: 'applyPatch', params: 'tree, patch',
    sol: code`
      export function applyPatch(tree, patch) {
        const out = { ...tree };
        const conflicts = [];
        for (const [path, [from, to]] of Object.entries(patch)) {
          const current = path in out ? out[path] : null;
          if (current === from) {
            if (to === null) delete out[path];
            else out[path] = to;
          } else if (current !== to) {
            conflicts.push(path);
          }
        }
        return { tree: out, conflicts: conflicts.sort() };
      }`,
    cases: [
      [[{ 'app.js': 'v1', 'README.md': 'readme v2' }, { 'app.js': ['v1', 'v2'], 'search.js': [null, 's1'] }],
        { tree: { 'app.js': 'v2', 'README.md': 'readme v2', 'search.js': 's1' }, conflicts: [] }],
      [[{ 'app.js': 'v9' }, { 'app.js': ['v1', 'v2'] }], { tree: { 'app.js': 'v9' }, conflicts: ['app.js'] }],
      [[{ 'old.txt': 'o', 'a': '1' }, { 'old.txt': ['o', null] }], { tree: { 'a': '1' }, conflicts: [] }],
      [[{ 'app.js': 'v2' }, { 'app.js': ['v1', 'v2'] }], { tree: { 'app.js': 'v2' }, conflicts: [] }],
      [[{}, { 'z.js': ['z', 'z2'], 'b.js': ['b', 'b2'] }], { tree: {}, conflicts: ['b.js', 'z.js'] }],
    ],
    hints: ['Copy the tree first, then edit the copy.', 'Compare against `from` first, then `to`.'],
    why: 'A patch is safe to apply only where the file still matches what the patch expected. The "already equal to `to`" rule makes applying the same change twice harmless, which is how git skips a commit whose change already landed upstream. Anything else would overwrite someone else\'s edit, so it becomes a conflict.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'commits-to-replay', title: 'Which commits does rebase replay?',
    prompt: 'Export `commitsToReplay(commits, upstream, tip)`. Assume the branch is linear. Walk first parents back from `tip` until you reach a commit that is reachable from `upstream`, and return the walked ids **oldest first**.',
    fn: 'commitsToReplay', params: 'commits, upstream, tip',
    sol: code`
      export function commitsToReplay(commits, upstream, tip) {
        const onUpstream = new Set();
        const stack = [upstream];
        while (stack.length) {
          const id = stack.pop();
          if (onUpstream.has(id)) continue;
          onUpstream.add(id);
          stack.push(...commits[id].parents);
        }
        const out = [];
        let id = tip;
        while (id && !onUpstream.has(id)) {
          out.push(id);
          id = commits[id].parents[0];
        }
        return out.reverse();
      }`,
    cases: [
      [[TREES, 'm2', 'f2'], ['f1', 'f2']],
      [[TREES, 'f2', 'm2'], ['m1', 'm2']],
      [[TREES, 'm2', 'm1'], []],
      [[TREES, 'm0', 'f1'], ['f1']],
    ],
    hints: ['Mark everything reachable from `upstream` first.', 'Collect while walking back, then reverse.'],
    why: 'This is `upstream..tip` in replay order. Oldest first matters because each patch was recorded on top of the previous commit. The third case is empty: `m1` is already part of `m2`\'s history, so there is nothing to rebase.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'skip-upstream', title: 'Skip changes already upstream',
    prompt: [
      'Someone cherry-picked one of your commits into main, so rebasing should skip it. Export `skipUpstream(toReplay, upstreamPatches)`. `toReplay` is `[{ id, patch }]` and `upstreamPatches` is an array of patches already on the upstream.',
      'Two patches are equivalent when they change the same paths with the same `[from, to]` pairs (key order does not matter). Return the ids from `toReplay` whose patch is **not** equivalent to any upstream patch, in the original order.',
    ].join('\n'),
    fn: 'skipUpstream', params: 'toReplay, upstreamPatches',
    sol: code`
      const key = (patch) => Object.keys(patch).sort().map((p) => JSON.stringify([p, patch[p]])).join('|');
      export function skipUpstream(toReplay, upstreamPatches) {
        const seen = new Set(upstreamPatches.map(key));
        return toReplay.filter((c) => !seen.has(key(c.patch))).map((c) => c.id);
      }`,
    cases: [
      [[[{ id: 'f1', patch: { 'a.js': ['1', '2'] } }, { id: 'f2', patch: { 'b.js': [null, 'b'] } }], [{ 'a.js': ['1', '2'] }]], ['f2']],
      [[[{ id: 'f1', patch: { 'x': ['1', '2'], 'y': ['3', '4'] } }], [{ 'y': ['3', '4'], 'x': ['1', '2'] }]], []],
      [[[{ id: 'f1', patch: { 'a.js': ['1', '2'] } }], [{ 'a.js': ['1', '3'] }]], ['f1']],
      [[[{ id: 'f1', patch: { 'a.js': ['1', '2'] } }, { id: 'f2', patch: { 'a.js': ['2', '3'] } }], []], ['f1', 'f2']],
    ],
    hints: ['Turn each patch into a canonical string: sort the paths, then serialize.', "`JSON.stringify(Object.keys(patch).sort().map((p) => [p, patch[p]]))` gives the same string for the same changes in any key order. Put the upstream strings in a Set and keep the commits whose string is missing."],
    why: 'Git compares changes, not ids, using a *patch id* (a hash of the diff). A cherry-picked commit has a different id but the same patch, so rebase can drop it instead of applying it twice or reporting a confusing conflict. Sorting the paths makes the key independent of object key order.',
    skills: ['version-control', 'data-transformation'],
  }),
  drill({
    slug: 'unsafe-to-rewrite', title: 'Golden rule check',
    prompt: 'Export `unsafeToRewrite(commits, toRewrite, remoteRefs)`. `toRewrite` lists the ids a rebase would replace, and `remoteRefs` maps remote-tracking refs (like `"origin/main"`) to commit ids. Return the ids from `toRewrite` that are reachable from **any** remote ref, in their original order. Those commits are already shared.',
    fn: 'unsafeToRewrite', params: 'commits, toRewrite, remoteRefs',
    sol: code`
      export function unsafeToRewrite(commits, toRewrite, remoteRefs) {
        const shared = new Set();
        const stack = Object.values(remoteRefs);
        while (stack.length) {
          const id = stack.pop();
          if (shared.has(id)) continue;
          shared.add(id);
          stack.push(...commits[id].parents);
        }
        return toRewrite.filter((id) => shared.has(id));
      }`,
    cases: [
      [[TREES, ['f1', 'f2'], { 'origin/main': 'm2' }], []],
      [[TREES, ['f1', 'f2'], { 'origin/main': 'm2', 'origin/feature': 'f1' }], ['f1']],
      [[TREES, ['f1', 'f2'], { 'origin/feature': 'f2' }], ['f1', 'f2']],
    ],
    hints: ['One walk from all remote tips marks every shared commit.', "Start the stack with every value of `remoteRefs`, walk parents into a `seen` Set, then `toRewrite.filter((id) => seen.has(id))` keeps the original order."],
    why: 'Once a commit is on the remote, others may have fetched it and built on it. In the second case you pushed `f1` but not `f2`: rewriting `f2` alone is safe, but rebasing both would replace a commit your teammates can see. A check like this is what a cautious pre-rebase hook does.',
    skills: ['version-control'],
  }),
  parsonsEx({
    slug: 'parsons-apply-patch', title: 'Apply a patch',
    prompt: 'Arrange the lines into `applyPatch(tree, patch)`, which applies `[from, to]` changes and records conflicts.',
    lines: [
      'function applyPatch(tree, patch) {',
      '  const out = { ...tree };',
      '  const conflicts = [];',
      '  for (const [path, [from, to]] of Object.entries(patch)) {',
      '    const current = path in out ? out[path] : null;',
      '    if (current === from) out[path] = to;',
      '    else if (current !== to) conflicts.push(path);',
      '  }',
      '  return { tree: out, conflicts };',
      '}',
    ],
    distractors: ['    else conflicts.push(path);'],
    hints: ['What if the file already contains the patch\'s result?'],
    explanation: 'The patch applies where the file still matches `from`, is a no-op where it already equals `to`, and conflicts otherwise. (This version stores `null` for deletions instead of removing the key, to keep it short.) The distractor flags every mismatch as a conflict, so a change that already landed upstream would stop the rebase for nothing.',
  }),
  spotEx({
    slug: 'spot-replay-order', title: 'Rebase conflicts with itself',
    prompt: 'Rebasing a two-commit branch where commit 2 edits a file created by commit 1 always stops with a conflict on that file, even onto an unrelated base. Click the buggy line.',
    code: code`
      function replayAll(commits, ids, baseTree) {
        let tree = baseTree;
        const ordered = ids.slice().reverse();
        for (const id of ordered) {
          const c = commits[id];
          const patch = commitPatch(commits[c.parents[0]].tree, c.tree);
          const result = applyPatch(tree, patch);
          if (result.conflicts.length) return { stoppedAt: id, conflicts: result.conflicts };
          tree = result.tree;
        }
        return { tree };
      }`,
    bugLines: [3],
    hints: ['`ids` already arrives oldest first. What does line 3 do to it?'],
    explanation: 'Line 3 reverses an oldest-first list, so the newest commit is replayed first. Its patch expects the file that commit 1 creates, which is not there yet, so it conflicts. Patches must be applied in the order they were written: iterate `ids` as given.',
    skills: ['debugging', 'version-control'],
  }),
  fillEx({
    slug: 'fill-rebase-commands', title: 'Rebase commands',
    prompt: 'Fill in the commands described by the comments.',
    template: '# replay the current branch on top of main\ngit ___ main\n# after fixing a conflict and staging the file, keep going\ngit rebase --___\n# copy one commit from another branch onto this one\ngit ___ a1b2c3d\n# publish the rewritten branch without clobbering unseen work\ngit push --___',
    blanks: [['rebase'], ['continue'], ['cherry-pick'], ['force-with-lease']],
    hints: ['The safe force push checks the remote still points where you last saw it.'],
    explanation: '`git rebase main` replays the branch. After resolving a conflict you stage the file and run `--continue` (or `--abort` to give up). `git cherry-pick` replays a single commit. `--force-with-lease` refuses to overwrite the remote branch if it moved since your last fetch.',
  }),
  tested({
    slug: 'rebase', title: 'Challenge: rebase a branch', difficulty: 3,
    prompt: [
      'Export `rebase(commits, upstream, tip, newIds)`. Every commit is `{ parents, message, tree }`.',
      '1. Find the commits to replay: walk first parents back from `tip` until a commit reachable from `upstream`; replay them oldest first.',
      '2. Start from `commits[upstream].tree`. For each commit, compute its patch against its first parent\'s tree and apply it (rules from this lesson).',
      '3. On a clean apply, create a new commit with the next id from `newIds`, `parents: [previous new commit or upstream]`, the same message, and the new tree.',
      'Return `{ status: "ok", tip, created }` where `created` maps each new id to its commit, or, at the first conflict, `{ status: "conflict", at: <original id>, conflicts, created }` with the commits created before it.',
    ].join('\n'),
    fn: 'rebase', params: 'commits, upstream, tip, newIds',
    sol: code`
      function patchOf(parentTree, tree) {
        const patch = {};
        for (const p of new Set([...Object.keys(parentTree), ...Object.keys(tree)])) {
          const from = p in parentTree ? parentTree[p] : null;
          const to = p in tree ? tree[p] : null;
          if (from !== to) patch[p] = [from, to];
        }
        return patch;
      }
      function apply(tree, patch) {
        const out = { ...tree };
        const conflicts = [];
        for (const [path, [from, to]] of Object.entries(patch)) {
          const current = path in out ? out[path] : null;
          if (current === from) {
            if (to === null) delete out[path];
            else out[path] = to;
          } else if (current !== to) conflicts.push(path);
        }
        return { tree: out, conflicts: conflicts.sort() };
      }
      export function rebase(commits, upstream, tip, newIds) {
        const onUpstream = new Set();
        const stack = [upstream];
        while (stack.length) {
          const id = stack.pop();
          if (onUpstream.has(id)) continue;
          onUpstream.add(id);
          stack.push(...commits[id].parents);
        }
        const todo = [];
        for (let id = tip; id && !onUpstream.has(id); id = commits[id].parents[0]) todo.unshift(id);
        const created = {};
        let parent = upstream;
        let tree = commits[upstream].tree;
        for (let i = 0; i < todo.length; i++) {
          const c = commits[todo[i]];
          const result = apply(tree, patchOf(commits[c.parents[0]].tree, c.tree));
          if (result.conflicts.length) return { status: 'conflict', at: todo[i], conflicts: result.conflicts, created };
          tree = result.tree;
          created[newIds[i]] = { parents: [parent], message: c.message, tree };
          parent = newIds[i];
        }
        return { status: 'ok', tip: parent, created };
      }`,
    pre: `const T = ${JSON.stringify(TREES)};`,
    tests: [
      ['replays the feature onto main', `const r = mod.rebase(T, 'm2', 'f2', ['n1', 'n2']);
assert.equal(r.status, 'ok'); assert.equal(r.tip, 'n2');
assert.deepStrictEqual(r.created.n1, { parents: ['m2'], message: 'Add search', tree: { 'app.js': 'v1', 'README.md': 'readme v2', LICENSE: 'MIT', 'search.js': 's1' } });
assert.deepStrictEqual(r.created.n2.parents, ['n1']);
assert.deepStrictEqual(r.created.n2.tree, { 'app.js': 'v2', 'README.md': 'readme v2', LICENSE: 'MIT', 'search.js': 's1' });`],
      ['the original commits are untouched', `const before = JSON.stringify(T); mod.rebase(T, 'm2', 'f2', ['n1', 'n2']);
assert.equal(JSON.stringify(T), before);`],
      ['nothing to replay returns the upstream as the tip', `const r = mod.rebase(T, 'm2', 'm1', []);
assert.deepStrictEqual(r, { status: 'ok', tip: 'm2', created: {} });`],
      ['stops at the first conflicting commit', `const C = { ...T,
  x1: { parents: ['m0'], message: 'Edit readme too', tree: { 'app.js': 'v1', 'README.md': 'readme X' } },
  x2: { parents: ['x1'], message: 'More', tree: { 'app.js': 'v3', 'README.md': 'readme X' } } };
const r = mod.rebase(C, 'm2', 'x2', ['n1', 'n2']);
assert.equal(r.status, 'conflict'); assert.equal(r.at, 'x1');
assert.deepStrictEqual(r.conflicts, ['README.md']); assert.deepStrictEqual(r.created, {});`],
      ['commits created before a conflict are reported', `const C = { ...T,
  y1: { parents: ['m0'], message: 'Add notes', tree: { 'app.js': 'v1', 'README.md': 'readme', 'notes.md': 'n' } },
  y2: { parents: ['y1'], message: 'Edit readme', tree: { 'app.js': 'v1', 'README.md': 'readme Y', 'notes.md': 'n' } } };
const r = mod.rebase(C, 'm2', 'y2', ['n1', 'n2']);
assert.equal(r.status, 'conflict'); assert.equal(r.at, 'y2');
assert.deepStrictEqual(Object.keys(r.created), ['n1']);
assert.deepStrictEqual(r.created.n1.parents, ['m2']);`],
    ],
    hints: [
      'Reuse `commitPatch` and `applyPatch` as private helpers.',
      'Build the replay list with `unshift` while walking back, or `push` then `reverse`.',
      'Keep a running `parent` id and `tree`; both advance after every clean commit.',
    ],
    why: 'Rebase is three pieces you have already built: a range, a patch per commit, and a patch application, chained so each new commit sits on the previous one. The new commits carry the same messages and changes but different parents and trees, which is why their ids differ. Stopping at the first conflict with the work done so far mirrors how `git rebase` pauses for you to resolve and continue.',
    skills: ['version-control'],
  }),
  tested({
    slug: 'cherry-pick-all', title: 'Cherry-pick a list of commits',
    prompt: [
      'Export `cherryPickAll(commits, ids, ontoTree)`. Apply each listed commit\'s patch (against its first parent) to the tree, in the order given. Commits are `{ parents, message, tree }`.',
      '- A pick whose patch changes nothing (every path already equals `to`) is **empty**: record it in `skipped`.',
      '- Stop at the first conflict.',
      'Return `{ tree, applied, skipped, conflict }`, where `conflict` is the conflicting id or `null`, and `tree` is the tree after the last successful pick.',
    ].join('\n'),
    fn: 'cherryPickAll', params: 'commits, ids, ontoTree',
    sol: code`
      export function cherryPickAll(commits, ids, ontoTree) {
        let tree = { ...ontoTree };
        const applied = [];
        const skipped = [];
        for (const id of ids) {
          const c = commits[id];
          const parentTree = commits[c.parents[0]].tree;
          const next = { ...tree };
          let changed = false;
          for (const p of new Set([...Object.keys(parentTree), ...Object.keys(c.tree)])) {
            const from = p in parentTree ? parentTree[p] : null;
            const to = p in c.tree ? c.tree[p] : null;
            if (from === to) continue;
            const current = p in next ? next[p] : null;
            if (current === to) continue;
            if (current !== from) return { tree, applied, skipped, conflict: id };
            if (to === null) delete next[p];
            else next[p] = to;
            changed = true;
          }
          tree = next;
          (changed ? applied : skipped).push(id);
        }
        return { tree, applied, skipped, conflict: null };
      }`,
    pre: `const T = ${JSON.stringify(TREES)};`,
    tests: [
      ['picks commits onto another tree', `const r = mod.cherryPickAll(T, ['f1'], T.m2.tree);
assert.deepStrictEqual(r, { tree: { ...T.m2.tree, 'search.js': 's1' }, applied: ['f1'], skipped: [], conflict: null });`],
      ['an already-applied change is skipped as empty', `const r = mod.cherryPickAll(T, ['m1', 'f1'], T.m2.tree);
assert.deepStrictEqual(r.skipped, ['m1']); assert.deepStrictEqual(r.applied, ['f1']);`],
      ['stops at a conflict and keeps the last good tree', `const C = { ...T, z: { parents: ['m0'], message: 'readme', tree: { 'app.js': 'v1', 'README.md': 'other' } } };
const r = mod.cherryPickAll(C, ['f1', 'z', 'f2'], T.m2.tree);
assert.equal(r.conflict, 'z'); assert.deepStrictEqual(r.applied, ['f1']);
assert.equal(r.tree['search.js'], 's1'); assert.equal(r.tree['README.md'], 'readme v2');`],
      ['does not mutate the starting tree', `const start = { ...T.m2.tree }; mod.cherryPickAll(T, ['f1', 'f2'], start);
assert.deepStrictEqual(start, T.m2.tree);`],
    ],
    hints: ['Work on a copy of the tree per pick, and only commit the copy when the pick succeeds.', 'Track whether any path actually changed to detect empty picks.'],
    why: 'Cherry-picking a list is rebase without the range computation: you choose the commits. Detecting empty picks matters because the change may already be on the target branch, and git asks what to do with an empty commit instead of silently recording one. Keeping the last good tree on a conflict is what lets you resolve and continue.',
    skills: ['version-control'],
    reviewOf: `${C}/rebase-replay/rebase`,
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const interactive = lesson('interactive-rebase', 'Interactive Rebase and Clean History', `
## Editing history before you share it

\`git rebase -i main\` opens a **todo list**: one line per commit that will be replayed, oldest first.

\`\`\`
pick a1 Add search box
pick b2 fix typo
pick c3 Wire search to API
pick d4 fixup! Add search box
\`\`\`

You edit the list, save, and git replays it. Each line starts with a verb:

| verb | short | effect |
|---|---|---|
| \`pick\` | \`p\` | keep the commit |
| \`reword\` | \`r\` | keep it, but edit the message |
| \`edit\` | \`e\` | stop after applying it so you can amend |
| \`squash\` | \`s\` | fold into the previous commit and **combine** the messages |
| \`fixup\` | \`f\` | fold into the previous commit and **discard** this message |
| \`drop\` | \`d\` | remove the commit |

Reordering lines reorders the commits. Lines starting with \`#\` are comments.

### Autosquash

While working, you can commit a small fix with \`git commit --fixup=a1\`. That creates a commit whose message is \`fixup! Add search box\`. Later, \`git rebase -i --autosquash main\` moves it right after \`a1\` and marks it \`fixup\` for you.

### Worked example

\`\`\`
pick a1 Add search box
fixup d4 fixup! Add search box
squash b2 fix typo
pick c3 Wire search to API
\`\`\`

1. \`a1\` is replayed.
2. \`d4\` is folded into it; its message is dropped.
3. \`b2\` is folded in too; its message is appended to \`a1\`'s.
4. \`c3\` stays a separate commit.

Four commits become two, each one a meaningful step a reviewer can read.

### Common mistakes

- Putting \`squash\` or \`fixup\` on the first line. There is no previous commit to fold into, and git refuses.
- Dropping a commit that later commits depend on. The next pick then conflicts.
- Interactive-rebasing commits that are already on a shared branch. The golden rule still applies.
`, [
  quiz({
    slug: 'quiz-fixup-vs-squash',
    prompt: 'In an interactive rebase todo list, what is the difference between `squash` and `fixup`?',
    options: [
      'Both fold the commit into the previous one; squash keeps its message, fixup discards it',
      'Squash deletes the commit; fixup keeps it',
      'Fixup edits the code; squash only edits the message',
      'Squash can combine any commits in the list; fixup only works on the first commit after the base',
    ],
    answer: 0,
    hints: ['Think about what happens to the commit message.'],
    explanation: 'Both melt a commit into the one before it. `squash` combines the messages so you can edit them together, and `fixup` throws the small commit\'s message away, which is right for "fix typo"-style commits.',
  }),
  stepsEx({
    slug: 'worked-autosquash',
    title: 'Planning an autosquash',
    prompt: 'The todo list is `pick a1 Add search`, `pick b2 Add filters`, `pick c3 fixup! Add search`, `pick d4 squash! Add filters`. Follow what `--autosquash` does.',
    steps: [
      { text: 'Autosquash scans for subjects starting with `fixup! ` or `squash! `. `c3`\'s subject is `fixup! Add search`.',
        question: 'Where does c3 move?', options: ['Right after a1, with the verb fixup', 'To the end of the list, still marked pick', 'It is dropped'], answer: 0 },
      { text: 'Stripping the prefix gives `Add search`, which is `a1`\'s subject. So `c3` moves directly after `a1` and its verb becomes `fixup`. The list is now `a1`, `c3`, `b2`, `d4`.',
        question: 'What happens to d4?', options: ['It moves after b2 with the verb squash', 'It moves after a1', 'It stays a separate pick'], answer: 0 },
      { text: '`squash! Add filters` targets `b2`, so `d4` follows `b2` as a `squash`. Final list: `pick a1`, `fixup c3`, `pick b2`, `squash d4`.',
        question: 'How many commits will the rebase produce?', options: ['2', '4', '1'], answer: 0 },
      { text: 'Two commits: `a1` with `c3`\'s change folded in silently, and `b2` with `d4` folded in and both messages combined. The fix-up work disappears into the commits it fixes, which is exactly what a reviewer wants to see.' },
    ],
    hints: ['The text after the prefix names the target commit by subject.'],
    explanation: 'Autosquash matches `fixup! <subject>` and `squash! <subject>` to the commit with that subject, moves them after it, and sets the verb. You get a clean history without editing the todo list by hand.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'todo-for', title: 'Write the default todo list', difficulty: 1,
    prompt: 'Export `todoFor(commits)`. `commits` is an array of `{ id, message }`, oldest first. Return the todo text: one line per commit, `"pick <id> <subject>"` (the subject is the first line of the message), joined with `\\n`.',
    fn: 'todoFor', params: 'commits',
    sol: code`
      export function todoFor(commits) {
        return commits.map((c) => 'pick ' + c.id + ' ' + c.message.split('\\n')[0]).join('\\n');
      }`,
    cases: [
      [[[{ id: 'a1', message: 'Add search' }, { id: 'b2', message: 'Fix typo\n\nIn the placeholder.' }]], 'pick a1 Add search\npick b2 Fix typo'],
      [[[{ id: 'c3', message: 'Single' }]], 'pick c3 Single'],
      [[[]], ''],
    ],
    hints: ['Map, then join with a newline.'],
    why: 'Git starts every interactive rebase with all commits marked `pick`, oldest first, which replays them unchanged. Only the subject line is shown, another reason to keep subjects short and meaningful.',
    skills: ['version-control'],
  }),
  tested({
    slug: 'parse-todo', title: 'Parse a todo list',
    prompt: [
      'Export `parseTodo(text)` returning `[{ action, id, subject }]`. Skip blank lines and lines starting with `#`. The first word is the verb, the second the id, and the rest (joined with single spaces) the subject.',
      'Expand short verbs: `p` pick, `r` reword, `e` edit, `s` squash, `f` fixup, `d` drop. Full verbs are kept. Throw an Error that includes the verb for anything else.',
    ].join('\n'),
    fn: 'parseTodo', params: 'text',
    sol: code`
      const SHORT = { p: 'pick', r: 'reword', e: 'edit', s: 'squash', f: 'fixup', d: 'drop' };
      const FULL = new Set(Object.values(SHORT));
      export function parseTodo(text) {
        const out = [];
        for (const raw of text.split('\\n')) {
          const line = raw.trim();
          if (!line || line.startsWith('#')) continue;
          const [verb, id, ...rest] = line.split(/\\s+/);
          const action = SHORT[verb] ?? (FULL.has(verb) ? verb : null);
          if (!action) throw new Error('unknown todo verb: ' + verb);
          out.push({ action, id, subject: rest.join(' ') });
        }
        return out;
      }`,
    tests: [
      ['parses full and short verbs', `assert.deepStrictEqual(mod.parseTodo('pick a1 Add search\\nf d4 fixup! Add search\\ns b2 Tidy up'), [
  { action: 'pick', id: 'a1', subject: 'Add search' },
  { action: 'fixup', id: 'd4', subject: 'fixup! Add search' },
  { action: 'squash', id: 'b2', subject: 'Tidy up' },
]);`],
      ['skips comments and blank lines', `assert.deepStrictEqual(mod.parseTodo('# Rebase m2..f2 onto m2\\n\\n  \\nd c3 Old idea\\n# Commands:'), [{ action: 'drop', id: 'c3', subject: 'Old idea' }]);`],
      ['handles every short verb', `assert.deepStrictEqual(mod.parseTodo('p 1 a\\nr 2 b\\ne 3 c\\ns 4 d\\nf 5 e\\nd 6 f').map((t) => t.action), ['pick', 'reword', 'edit', 'squash', 'fixup', 'drop']);`],
      ['rejects unknown verbs', `assert.throws(() => mod.parseTodo('pikc a1 Typo in verb'), /pikc/);`],
    ],
    hints: ['Split each line on whitespace and destructure `[verb, id, ...rest]`.', 'Keep a map for short verbs and a set of full ones.'],
    why: 'The todo list is a tiny language, and parsing it strictly means a typo like `pikc` stops the rebase instead of silently dropping a commit. Joining the rest of the words keeps subjects with spaces intact.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'squash-all', title: 'Squash a branch into one commit', difficulty: 1,
    prompt: 'Export `squashAll(commits)`. Each commit is `{ message, files }`, oldest first, where `files` holds the contents it wrote. Return one commit: `message` is all messages joined with a blank line (`"\\n\\n"`), and `files` merges every `files` object with later commits winning.',
    fn: 'squashAll', params: 'commits',
    sol: code`
      export function squashAll(commits) {
        return {
          message: commits.map((c) => c.message).join('\\n\\n'),
          files: Object.assign({}, ...commits.map((c) => c.files)),
        };
      }`,
    cases: [
      [[[{ message: 'Add search', files: { 'search.js': 's1' } }, { message: 'Fix typo', files: { 'search.js': 's2' } }]], { message: 'Add search\n\nFix typo', files: { 'search.js': 's2' } }],
      [[[{ message: 'A', files: { a: '1' } }, { message: 'B', files: { b: '2' } }]], { message: 'A\n\nB', files: { a: '1', b: '2' } }],
      [[[{ message: 'Only', files: {} }]], { message: 'Only', files: {} }],
    ],
    hints: ['`Object.assign({}, ...list)` merges left to right.'],
    why: 'A squash keeps the final content and combines the messages so you can rewrite them into one good description. Later commits win because they were written on top of earlier ones.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'autosquash', title: 'Autosquash a todo list',
    prompt: [
      'Export `autosquash(todo)`. `todo` is `[{ action, id, subject }]`. For each entry whose subject starts with `"fixup! "` or `"squash! "`, find the **first earlier** entry whose subject equals the rest of the text (after the prefix). Move the entry to just after that target and any entries already moved behind it, and set its action to `"fixup"` or `"squash"`.',
      'Entries without a matching target stay where they are, unchanged. Return a new array.',
    ].join('\n'),
    fn: 'autosquash', params: 'todo',
    sol: code`
      export function autosquash(todo) {
        const groups = [];
        for (const entry of todo) {
          const m = entry.subject.match(/^(fixup|squash)! (.*)$/);
          const target = m && groups.find((g) => g[0].subject === m[2]);
          if (target) target.push({ ...entry, action: m[1] });
          else groups.push([{ ...entry }]);
        }
        return groups.flat();
      }`,
    cases: [
      [[[{ action: 'pick', id: 'a1', subject: 'Add search' }, { action: 'pick', id: 'b2', subject: 'Add filters' }, { action: 'pick', id: 'c3', subject: 'fixup! Add search' }, { action: 'pick', id: 'd4', subject: 'squash! Add filters' }]],
        [{ action: 'pick', id: 'a1', subject: 'Add search' }, { action: 'fixup', id: 'c3', subject: 'fixup! Add search' }, { action: 'pick', id: 'b2', subject: 'Add filters' }, { action: 'squash', id: 'd4', subject: 'squash! Add filters' }]],
      [[[{ action: 'pick', id: 'a1', subject: 'Add search' }, { action: 'pick', id: 'b2', subject: 'fixup! Add search' }, { action: 'pick', id: 'c3', subject: 'fixup! Add search' }]],
        [{ action: 'pick', id: 'a1', subject: 'Add search' }, { action: 'fixup', id: 'b2', subject: 'fixup! Add search' }, { action: 'fixup', id: 'c3', subject: 'fixup! Add search' }]],
      [[[{ action: 'pick', id: 'a1', subject: 'fixup! Something old' }, { action: 'pick', id: 'b2', subject: 'Add search' }]],
        [{ action: 'pick', id: 'a1', subject: 'fixup! Something old' }, { action: 'pick', id: 'b2', subject: 'Add search' }]],
      [[[{ action: 'pick', id: 'x', subject: 'Add search box' }, { action: 'pick', id: 'y', subject: 'fixup! Add search' }]],
        [{ action: 'pick', id: 'x', subject: 'Add search box' }, { action: 'pick', id: 'y', subject: 'fixup! Add search' }]],
    ],
    hints: ['Build groups: each normal entry starts a group, and a fixup joins the group whose first entry it targets.', 'Flatten the groups at the end.'],
    why: 'Grouping each commit with its fixups keeps them in creation order right after their target, which is how git lays out an autosquashed todo. The match must be exact: `Add search` does not target `Add search box`, so the last case is left alone rather than folded into the wrong commit.',
    skills: ['version-control', 'data-transformation'],
    reviewOf: `${C}/interactive-rebase/apply-todo`,
  }),
  parsonsEx({
    slug: 'parsons-parse-todo', title: 'Parse todo lines',
    prompt: 'Arrange the lines into `parseTodo(text, verbs)`, where `verbs` maps short verbs to full names.',
    lines: [
      'function parseTodo(text, verbs) {',
      '  const out = [];',
      "  for (const line of text.split('\\n')) {",
      "    if (!line.trim() || line.startsWith('#')) continue;",
      "    const [verb, id, ...rest] = line.trim().split(/\\s+/);",
      "    out.push({ action: verbs[verb] ?? verb, id, subject: rest.join(' ') });",
      '  }',
      '  return out;',
      '}',
    ],
    distractors: ["    const [verb, id, subject] = line.trim().split(/\\s+/);"],
    hints: ['Subjects usually contain spaces.'],
    explanation: 'Comments and blank lines are skipped before splitting. A rest element collects every remaining word so the subject can be rejoined. The distractor keeps only the first word of the subject.',
  }),
  spotEx({
    slug: 'spot-autosquash-prefix', title: 'Fixups never find their target',
    prompt: '`autosquash` leaves `fixup! Add search` in place even though `Add search` is earlier in the list. Click the buggy line.',
    code: code`
      function autosquash(todo) {
        const groups = [];
        for (const entry of todo) {
          const m = entry.subject.match(/^(fixup|squash)! (.*)$/);
          const target = m && groups.find((g) => g[0].subject === entry.subject);
          if (target) target.push({ ...entry, action: m[1] });
          else groups.push([{ ...entry }]);
        }
        return groups.flat();
      }`,
    bugLines: [5],
    hints: ['What text should be compared with the target\'s subject?'],
    explanation: 'Line 5 compares the target subject with the whole `fixup! Add search` string, which can never match. It must compare with the captured text after the prefix, `m[2]`. The regex on line 4 is right; its capture is simply never used.',
    skills: ['debugging', 'version-control'],
  }),
  matchEx({
    slug: 'match-todo-verbs', title: 'Todo list verbs',
    prompt: 'Match each todo verb with its effect.',
    pairs: [
      ['`pick`', 'Replay the commit unchanged'],
      ['`reword`', 'Replay it and edit only the message'],
      ['`edit`', 'Stop after it so you can amend the content'],
      ['`squash`', 'Fold into the previous commit, combining messages'],
      ['`fixup`', 'Fold into the previous commit, discarding this message'],
      ['`drop`', 'Leave the commit out'],
    ],
    hints: ['Two verbs fold commits together; they differ in what happens to the message.'],
    explanation: 'These six verbs cover almost every history cleanup: keep, rename, amend, combine, absorb, or remove a commit. Reordering lines handles the rest.',
  }),
  fillEx({
    slug: 'fill-interactive', title: 'Interactive rebase commands',
    prompt: 'Fill in the commands described by the comments.',
    template: '# record a fix that should later fold into commit a1b2c3d\ngit commit --___=a1b2c3d\n# edit the last 3 commits interactively\ngit rebase -i HEAD~___\n# reorder fixup! commits automatically\ngit rebase -i --___ main\n# give up and return to the state before the rebase\ngit rebase --___',
    blanks: [['fixup'], ['3'], ['autosquash'], ['abort']],
    hints: ['`HEAD~n` names the commit just below the ones you want to edit.'],
    explanation: '`--fixup=<id>` writes a `fixup! <subject>` commit. `rebase -i HEAD~3` lists the three newest commits. `--autosquash` moves fixup and squash commits into place. `--abort` restores the branch exactly as it was before the rebase started.',
  }),
  tested({
    slug: 'apply-todo', title: 'Challenge: run a todo list', difficulty: 3,
    prompt: [
      'Export `applyTodo(commits, todo, rewords)`. `commits` maps id to `{ message, files }` (files = contents the commit writes), `todo` is a parsed list `[{ action, id }]`, and `rewords` maps ids to new messages. Return the resulting commits as `[{ message, files, from }]`, where `from` lists the original ids folded into each result.',
      '- `pick`: start a new result commit.',
      '- `reword`: like pick, with the message from `rewords[id]`.',
      '- `squash`: fold into the previous result; merge `files` (later wins) and append `"\\n\\n" + message`.',
      '- `fixup`: fold into the previous result; merge `files` and keep the message unchanged.',
      '- `drop`: skip.',
      'Throw if a squash or fixup has no previous result, if a reword has no new message, or if an id appears twice.',
    ].join('\n'),
    fn: 'applyTodo', params: 'commits, todo, rewords',
    sol: code`
      export function applyTodo(commits, todo, rewords = {}) {
        const out = [];
        const used = new Set();
        for (const { action, id } of todo) {
          if (used.has(id)) throw new Error('commit listed twice: ' + id);
          used.add(id);
          const c = commits[id];
          if (action === 'drop') continue;
          if (action === 'pick' || action === 'reword') {
            let message = c.message;
            if (action === 'reword') {
              if (!rewords[id]) throw new Error('no new message for ' + id);
              message = rewords[id];
            }
            out.push({ message, files: { ...c.files }, from: [id] });
            continue;
          }
          const prev = out[out.length - 1];
          if (!prev) throw new Error('cannot ' + action + ' without a previous commit');
          prev.files = { ...prev.files, ...c.files };
          prev.from.push(id);
          if (action === 'squash') prev.message += '\\n\\n' + c.message;
          else if (action !== 'fixup') throw new Error('unknown action: ' + action);
        }
        return out;
      }`,
    pre: `const CM = {
  a1: { message: 'Add search', files: { 'search.js': 's1' } },
  b2: { message: 'Tidy search', files: { 'search.js': 's2' } },
  c3: { message: 'Wire to API', files: { 'app.js': 'v2' } },
  d4: { message: 'fixup! Add search', files: { 'search.js': 's3' } },
  e5: { message: 'Experiment', files: { 'tmp.js': 'x' } },
};`,
    tests: [
      ['all picks keep every commit', `const r = mod.applyTodo(CM, [{ action: 'pick', id: 'a1' }, { action: 'pick', id: 'c3' }], {});
assert.deepStrictEqual(r, [{ message: 'Add search', files: { 'search.js': 's1' }, from: ['a1'] }, { message: 'Wire to API', files: { 'app.js': 'v2' }, from: ['c3'] }]);`],
      ['fixup and squash fold into the previous commit', `const r = mod.applyTodo(CM, [{ action: 'pick', id: 'a1' }, { action: 'fixup', id: 'd4' }, { action: 'squash', id: 'b2' }, { action: 'pick', id: 'c3' }, { action: 'drop', id: 'e5' }], {});
assert.equal(r.length, 2);
assert.deepStrictEqual(r[0], { message: 'Add search\\n\\nTidy search', files: { 'search.js': 's2' }, from: ['a1', 'd4', 'b2'] });
assert.deepStrictEqual(r[1].from, ['c3']);`],
      ['reword replaces the message', `const r = mod.applyTodo(CM, [{ action: 'reword', id: 'c3' }], { c3: 'Connect search to the API' });
assert.equal(r[0].message, 'Connect search to the API');
assert.throws(() => mod.applyTodo(CM, [{ action: 'reword', id: 'a1' }], {}));`],
      ['a leading squash or fixup is refused', `assert.throws(() => mod.applyTodo(CM, [{ action: 'fixup', id: 'd4' }, { action: 'pick', id: 'a1' }], {}), /previous/);
assert.throws(() => mod.applyTodo(CM, [{ action: 'drop', id: 'e5' }, { action: 'squash', id: 'b2' }], {}), /previous/);`],
      ['duplicate ids are refused and inputs are not mutated', `assert.throws(() => mod.applyTodo(CM, [{ action: 'pick', id: 'a1' }, { action: 'pick', id: 'a1' }], {}), /twice/);
mod.applyTodo(CM, [{ action: 'pick', id: 'a1' }, { action: 'fixup', id: 'd4' }], {});
assert.deepStrictEqual(CM.a1.files, { 'search.js': 's1' }, 'commits must not change');`],
    ],
    hints: [
      'Keep the output list; squash and fixup modify its last element.',
      'Copy `files` when starting a result so later folds do not mutate the input commits.',
      'A drop before a squash means there is still no previous result, so check `out`, not the todo position.',
    ],
    why: 'An interactive rebase is a fold over the todo list: picks start commits, folds extend the last one, drops vanish. The second refusal test shows why "previous" means the previous *result*: after a drop at the top, there is nothing to squash into. Copying file maps keeps the original commits intact, just as git keeps the old commits until garbage collection.',
    skills: ['version-control', 'reducers'],
  }),
]);

export default module_('rewriting-history', 'Rebase & Rewriting History', [replay, interactive]);
