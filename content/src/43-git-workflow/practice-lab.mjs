import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole Git & Collaboration course, reviewed through the teaching-method formats.
// Git command syntax appears here as text to recall, order, and complete; nothing is executed.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about this course: snapshots and the staging area, the commit graph, refs and HEAD, revisions and reset, merging and conflicts, rebasing, remotes and reviews, commit messages, and bisect. **Answer in your head, or out loud, before you flip.** Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back tomorrow.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *What does \`git fetch\` change?*

1. Commit to an answer first, for example "it updates my branch with the remote's commits".
2. Flip: it only updates remote-tracking refs such as \`origin/main\`. Your branches and files do not change; that is what a merge or rebase (or \`git pull\`) adds.
3. Your answer described \`git pull\`, so press **Again**. Seeing the correction right after a wrong guess is one of the strongest ways to learn.

### Common mistakes

- Flipping right away. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Skipping cards on topics you "already know". Quick wins keep the knowledge fresh.
`, [
  flashcard({ slug: 'card-snapshot', front: 'Does a commit store a diff or a snapshot?', back: 'A **snapshot** of every tracked file (as blob ids), plus parent ids, author, date, and message. Diffs are computed by comparing snapshots.', explanation: 'Content addressing makes snapshots cheap: unchanged files reuse the same blob.' }),
  flashcard({ slug: 'card-unstaged', front: 'In `git status`, what is an *unstaged* change compared against?', back: 'The **index**. Staged changes compare HEAD with the index; unstaged changes compare the index with the working tree.', explanation: 'That is why one file can appear in both lists after you edit it again following `git add`.' }),
  flashcard({ slug: 'card-branch-ref', front: 'What is a branch, physically?', back: 'A ref: a small file such as `refs/heads/main` holding one commit id. Committing moves the branch that HEAD names to the new commit.', explanation: 'Creating or deleting a branch never copies or deletes commits.' }),
  flashcard({ slug: 'card-tilde-caret', front: 'What do `HEAD~2` and `HEAD^2` mean?', back: '`HEAD~2` follows the first parent twice. `HEAD^2` is the second parent of HEAD, which only exists for a merge commit.', explanation: '`~` walks down the main line; `^` picks which parent.' }),
  flashcard({ slug: 'card-reset-modes', front: 'What do `--soft`, `--mixed`, and `--hard` reset?', back: 'All move the current branch. `--soft` stops there, `--mixed` also resets the index, and `--hard` also resets the working tree, discarding uncommitted changes.', explanation: 'The modes are cumulative, one more area each.' }),
  flashcard({ slug: 'card-merge-base-card', front: 'Why does a three-way merge need the merge base?', back: 'To tell who changed what. If one side still matches the base, the other side made the change and wins. Only changes on both sides can conflict.', explanation: 'Comparing just the two tips cannot distinguish "I added this" from "you deleted this".' }),
  flashcard({ slug: 'card-conflict-sections', front: 'In a conflict block, where are ours, base, and theirs?', back: 'Ours between `<<<<<<<` and `|||||||` (or `=======`), base between `|||||||` and `=======` (diff3 style only), theirs between `=======` and `>>>>>>>`.', explanation: 'Enable `merge.conflictStyle = diff3` to see the base, which often reveals the right resolution.' }),
  flashcard({ slug: 'card-rebase-ids', front: 'Why do rebased commits get new ids?', back: 'A commit id hashes the commit object, which includes the parent id and the tree. Replaying onto a new base changes both.', explanation: 'That is also why rebasing shared commits causes duplicated history for others.' }),
  flashcard({ slug: 'card-codeowners-order', front: 'In CODEOWNERS, which rule applies when several patterns match a file?', back: 'The **last** matching rule. Put general rules such as `*` at the top and specific ones below.', explanation: 'A catch-all placed last silently overrides every specific rule above it.' }),
  flashcard({ slug: 'card-bisect-run-codes', front: 'How does `git bisect run` read the script\'s exit code?', back: '0 is good, 125 is skip, any other code from 1 to 127 is bad, and 128 or more aborts the search.', explanation: 'Exit 125 lets a script say "this commit cannot be tested", for example when it does not build.' }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them back in order. It isolates **structure**: what must happen first, what goes inside a block, and what comes last. In this course the lines are sometimes JavaScript that models git, and sometimes a sequence of git commands, where the order of commands matters just as much.

Some problems include **distractors**: plausible lines that do not belong. Leave them out.

### Worked example

Goal: start a feature branch, commit a change, and publish it. Scrambled:

\`\`\`
git push -u origin search
git commit -m "Add search box"
git switch -c search
git add search.js
\`\`\`

Reasoning: you need the branch before you commit on it, so \`git switch -c\` comes first. A commit records the index, so \`git add\` must come before \`git commit\`. Publishing comes last, and \`-u\` records the upstream for later pushes.

### Common mistakes

- Committing before staging. \`git commit\` only records what is in the index.
- Pushing before the commit exists, which publishes nothing new.
- Ignoring indentation in code problems. Deeper lines live inside blocks.
`, [
  parsonsEx({
    slug: 'parsons-feature-flow', title: 'From branch to pull request', difficulty: 1,
    prompt: 'Arrange the commands to create a branch `search`, commit `search.js`, and publish the branch so you can open a pull request.',
    lines: ['git switch -c search', 'git add search.js', 'git commit -m "Add search box"', 'git push -u origin search'],
    distractors: ['git push --force origin main'],
    hints: ['A commit records the index, so stage first.'],
    explanation: 'The branch must exist before you commit on it, the file must be staged before the commit, and the push comes last with `-u` to set the upstream. Force-pushing main has nothing to do with opening a pull request and could destroy shared history.',
  }),
  parsonsEx({
    slug: 'parsons-rejected-push', title: 'Recover from a rejected push',
    prompt: 'Your push to `main` was rejected because a teammate pushed first. Arrange the commands to integrate their work and push without forcing.',
    lines: ['git fetch origin', 'git rebase origin/main', 'git push origin main'],
    distractors: ['git push --force origin main'],
    hints: ['You need their commit locally before you can build on it.'],
    explanation: 'Fetch updates `origin/main`, rebase replays your commit on top of the teammate\'s, and the push is now a fast-forward. Forcing would have deleted their commit from the remote.',
  }),
  parsonsEx({
    slug: 'parsons-resolve-conflict', title: 'Finish a conflicted merge',
    prompt: 'Arrange the steps to merge `feature`, resolve the conflict it reports in `app.js`, and finish the merge.',
    lines: ['git merge feature', '# edit app.js and remove the conflict markers', 'git add app.js', 'git commit'],
    distractors: ['git merge --continue --force'],
    hints: ['Staging a file is how you tell git its conflict is resolved.'],
    explanation: 'The merge stops at the conflict. You resolve it by editing, stage the resolved file to mark it done, and commit to create the merge commit (`git merge --continue` also works). There is no `--force` for finishing a merge.',
  }),
  parsonsEx({
    slug: 'parsons-is-ancestor', title: 'Is it an ancestor?',
    prompt: 'Arrange the lines into `isAncestor(commits, a, b)`, which reports whether `a` is reachable from `b`.',
    lines: [
      'function isAncestor(commits, a, b) {',
      '  const seen = new Set();',
      '  const stack = [b];',
      '  while (stack.length) {',
      '    const id = stack.pop();',
      '    if (id === a) return true;',
      '    if (seen.has(id)) continue;',
      '    seen.add(id);',
      '    stack.push(...commits[id].parents);',
      '  }',
      '  return false;',
      '}',
    ],
    distractors: ['  const stack = [a];'],
    hints: ['Parents point back in time. Which commit should the walk start from?'],
    explanation: 'The walk starts at the newer commit `b` and follows parents looking for `a`. Starting from `a` (the distractor) would walk away from `b` and never find it.',
  }),
  parsonsEx({
    slug: 'parsons-merge-line', title: 'Three-way merge of one line',
    prompt: 'Arrange the lines into `mergeLine(base, ours, theirs)`, which returns the merged line or `null` for a conflict.',
    lines: [
      'function mergeLine(base, ours, theirs) {',
      '  if (ours === theirs) return ours;',
      '  if (ours === base) return theirs;',
      '  if (theirs === base) return ours;',
      '  return null;',
      '}',
    ],
    hints: ['If both sides made the same change, there is no conflict.'],
    explanation: 'Agreement wins first, then whichever side changed the line, and only a line both sides changed differently is a conflict.',
  }),
  parsonsEx({
    slug: 'parsons-bisect-session', title: 'A manual bisect session',
    prompt: 'Release `v2.4.0` is broken and `v2.3.0` worked. The first midpoint git checks out also fails your test. Arrange the session from start to finish.',
    lines: ['git bisect start v2.4.0 v2.3.0', '# run the tests on the checked-out midpoint: they fail', 'git bisect bad', '# keep testing and marking until git names the first bad commit', 'git bisect reset'],
    distractors: ['git reset --hard v2.3.0'],
    hints: ['Bisect needs one bad and one good mark before it can pick a midpoint.'],
    explanation: '`git bisect start <bad> <good>` marks both ends at once and checks out the midpoint. You test it and mark it, repeating until git names the culprit. `git bisect reset` ends the session; `git reset --hard` would move your branch instead.',
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the command or code

Completion problems show a nearly finished command or program with a few blanks. Each blank is one decision: a subcommand, a flag, an operator, or a short expression.

Type exactly what belongs in each blank. Extra spaces don't matter, and some prose blanks accept several spellings.

### Worked example

\`\`\`
# show commits on feature that main does not have
git log main___feature
\`\`\`

"On feature but not on main" is reachability subtraction, which git writes with **two dots**: \`main..feature\`. Three dots would show commits on either side but not both.

### Common mistakes

- Mixing up \`..\` and \`...\`.
- Typing a whole command when the blank is a single flag.
- Forgetting that flags are case-sensitive: \`git branch -d\` is safe, \`-D\` forces.
`, [
  fillEx({
    slug: 'fill-two-dots', title: 'Commits a branch would add', difficulty: 1,
    prompt: 'Fill in the range operator.',
    template: '# commits on feature that main does not have yet\ngit log main___feature',
    blanks: [['..']],
    hints: ['Two-dot ranges subtract reachability.'],
    explanation: '`A..B` lists commits reachable from B but not from A, which is exactly what merging `feature` into `main` would bring in.',
  }),
  fillEx({
    slug: 'fill-log-views', title: 'Reading history',
    prompt: 'Fill in the `git log` options described by the comments.',
    template: '# one line per commit\ngit log --___\n# draw branches and merges\ngit log --oneline --___\n# only the first parent of each merge\ngit log --___',
    blanks: [['oneline'], ['graph'], ['first-parent']],
    hints: ['All three are long options spelled as plain words.'],
    explanation: '`--oneline` shows the short id and subject, `--graph` draws the DAG, and `--first-parent` follows `parents[0]` only, which shows a main branch as a list of merges.',
  }),
  fillEx({
    slug: 'fill-resolve-head', title: 'Resolve HEAD',
    prompt: 'Complete `resolveHead(repo)`, where HEAD is either `"ref: refs/heads/<name>"` or a commit id.',
    template: "function resolveHead(repo) {\n  if (repo.HEAD.startsWith('ref: ')) {\n    return repo.refs[repo.HEAD.slice(___)] ?? null;\n  }\n  return repo.___;\n}",
    blanks: [['5'], ['HEAD']],
    hints: ['How many characters are in `"ref: "`?'],
    explanation: '`"ref: "` is 5 characters, so `slice(5)` leaves the ref name to look up. A detached HEAD already holds the commit id, so it is returned as is.',
  }),
  fillEx({
    slug: 'fill-undo-commands', title: 'Undo safely',
    prompt: 'Fill in the commands described by the comments.',
    template: '# uncommit the last commit, keeping its changes staged\ngit reset --___ HEAD~1\n# undo a commit that is already pushed, with a new commit\ngit ___ a1b2c3d\n# see where HEAD has been, to find a lost commit\ngit ___',
    blanks: [['soft'], ['revert'], ['reflog']],
    hints: ['Only one of these is safe on a shared branch.'],
    explanation: '`reset --soft` moves the branch and keeps the changes staged. `git revert` adds an inverse commit without rewriting history, so it is safe after a push. `git reflog` lists HEAD movements, including commits no branch points to any more.',
  }),
  fillEx({
    slug: 'fill-merge-flags', title: 'Merge policies',
    prompt: 'Fill in the merge flags described by the comments.',
    template: '# refuse unless main can simply move forward\ngit merge --___ feature\n# always record a merge commit\ngit merge --___ feature\n# bail out of a conflicted merge\ngit merge --___',
    blanks: [['ff-only'], ['no-ff'], ['abort']],
    hints: ['`ff` stands for fast-forward.'],
    explanation: '`--ff-only` keeps history linear by refusing to create merge commits. `--no-ff` does the opposite, always recording where a feature was merged. `--abort` restores the state before the merge started.',
  }),
  fillEx({
    slug: 'fill-apply-patch', title: 'Apply one path of a patch',
    prompt: 'Complete the check that decides whether a `[from, to]` change applies to the current content.',
    template: 'const current = path in tree ? tree[path] : null;\nif (current ___ from) tree[path] = to;\nelse if (current !== ___) conflicts.push(path);',
    blanks: [['===', '=='], ['to']],
    hints: ['A change that is already present is not a conflict.'],
    explanation: 'The change applies when the file still matches `from`. If it already equals `to`, the change landed earlier and nothing needs to happen. Any other content means someone else changed the file, so it conflicts.',
  }),
  fillEx({
    slug: 'fill-rebase-words', title: 'Rebase in words',
    prompt: 'Fill in the blanks about rebasing.',
    mode: 'text',
    template: 'Rebase replays your commits one at a time, ___ first, on top of the new base. Each replayed commit gets a new ___ because its parent changed. You should not rebase commits that are already ___ with others. After fixing a conflict and staging the file, you run git rebase --___.',
    blanks: [['oldest'], ['id', 'hash', 'sha'], ['shared', 'pushed', 'published'], ['continue']],
    hints: ['Each patch was written on top of the previous commit.'],
    explanation: 'Patches are replayed oldest first because each one builds on the previous. New parents mean new ids, which is why the golden rule says to rebase only private commits. `--continue` resumes after a resolved conflict.',
  }),
  fillEx({
    slug: 'fill-conventional', title: 'A conventional commit',
    prompt: 'Complete the commit message for a breaking change to the `api` scope that removes the v1 endpoints.',
    template: 'feat(___)___: remove v1 endpoints\n\nBREAKING ___: clients must call /v2 instead',
    blanks: [['api'], ['!'], ['CHANGE']],
    hints: ['The scope goes in parentheses, and the breaking marker sits before the colon.'],
    explanation: 'The header is `type(scope)!: description`, and the `BREAKING CHANGE:` footer explains the migration. Either marker alone makes the next release a major version.',
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the line that causes the failure

Each problem describes a symptom: an input and the wrong result. Read the code, form a hypothesis about which line produces that result, and click it. The bug is where the wrong behavior is **caused**, which is not always where it shows up.

### Worked example

\`\`\`js
function aheadCount(commits, local, upstream) {
  const theirs = reach(commits, upstream);
  const ours = reach(commits, local);
  return [...theirs].filter((id) => !ours.has(id)).length;
}
\`\`\`

Symptom: a branch with two unpushed commits reports \`ahead = 0\`. "Ahead" means commits on local that upstream lacks. Line 4 filters the upstream set by what local has, which counts the commits you are **behind**. Swap the two sets on line 4.

### Common mistakes

- Clicking the line where the error appears instead of the line that set up the bad state.
- Stopping at the first suspicious line. Check it against the symptom before you commit.
- Forgetting the direction of a relationship (ancestor of, reachable from). Many git bugs are a swapped argument.
`, [
  spotEx({
    slug: 'spot-stage-mutates', title: 'Staging changes HEAD too', difficulty: 1,
    prompt: 'After `stage(state, "a.txt")`, `state.head["a.txt"]` has the new content as well, so `git status` reports nothing staged. `state.index` and `state.head` started as separate objects. Click the buggy line.',
    code: code`
      function stage(state, path) {
        const index = state.head;
        index[path] = state.working[path];
        return { ...state, index };
      }`,
    bugLines: [2],
    hints: ['Which object does `index` refer to?'],
    explanation: 'Line 2 starts from `state.head` instead of `state.index`, so line 3 writes into the HEAD snapshot. It should copy the index: `const index = { ...state.index };`. Line 3 is fine once it writes into a copy.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-ahead-swapped', title: 'Ahead count is zero',
    prompt: 'A branch with two unpushed commits reports `ahead: 0, behind: 2` instead of `ahead: 2, behind: 0`. Click the buggy line.',
    code: code`
      function aheadBehind(commits, local, upstream) {
        const l = reach(commits, local);
        const u = reach(commits, upstream);
        const ahead = [...u].filter((id) => !l.has(id)).length;
        const behind = [...l].filter((id) => !u.has(id)).length;
        return { ahead, behind };
      }`,
    bugLines: [4, 5],
    hints: ['Ahead means commits that only the local branch has.'],
    explanation: 'Lines 4 and 5 compute the two counts from the wrong sets: line 4 counts upstream-only commits (behind) and line 5 counts local-only commits (ahead). Swapping `l` and `u` on both lines fixes the result.',
    skills: ['debugging', 'version-control'],
  }),
  spotEx({
    slug: 'spot-ff-direction', title: 'Every merge fast-forwards backwards',
    prompt: 'On `main` at `b`, merging `feature` at `d` (where `b` is an ancestor of `d`) returns `"three-way"` and creates an unneeded merge commit instead of fast-forwarding. `isAncestor(commits, x, y)` reports whether x is reachable from y. Click the buggy line.',
    code: code`
      function mergeKind(commits, ours, theirs) {
        if (isAncestor(commits, theirs, ours)) return 'up-to-date';
        if (isAncestor(commits, theirs, ours)) return 'fast-forward';
        return 'three-way';
      }`,
    bugLines: [3],
    hints: ['Lines 2 and 3 ask the same question. Which direction should the fast-forward check test?'],
    explanation: 'Line 3 repeats the question on line 2, so it can never be true when line 2 was false, and fast-forwards fall through to three-way. It must check the other direction: `isAncestor(commits, ours, theirs)`, meaning our tip is already in their history. Line 2 is correct.',
    skills: ['debugging', 'version-control'],
  }),
  spotEx({
    slug: 'spot-merge-base-time', title: 'Merge base is too old',
    prompt: 'After merging `feature` into `main` once, merging it again finds the original fork point as the merge base instead of the previously merged commit, causing spurious conflicts. Click the buggy line.',
    code: code`
      function mergeBase(commits, a, b) {
        const fromB = reach(commits, b);
        const common = [...reach(commits, a)].filter((id) => fromB.has(id));
        common.sort((x, y) => commits[x].time - commits[y].time);
        return common[0] ?? null;
      }`,
    bugLines: [4, 5],
    hints: ['Sorting by time ascending and taking the first element picks which common ancestor?'],
    explanation: 'Lines 4 and 5 pick the **oldest** common ancestor, usually the root area of the history. The best merge base is the common ancestor that no other common ancestor descends from, found by structure, not time: filter out every candidate reachable from another candidate.',
    skills: ['debugging', 'version-control'],
  }),
  spotEx({
    slug: 'spot-conflict-separator', title: 'Markdown headings break the parser',
    prompt: 'A README with a heading underlined by `=======` (seven equals signs, no conflict) makes `parseConflicts` return an empty theirs section for a conflict that appears later. Click the buggy line.',
    code: code`
      function parseConflicts(lines) {
        const out = [];
        let block = null;
        let section = null;
        for (const line of lines) {
          if (!block && line.startsWith('<<<<<<<')) { block = { ours: [], theirs: [] }; section = 'ours'; }
          else if (line === '=======') section = 'theirs';
          else if (block && line.startsWith('>>>>>>>')) { out.push(block); block = null; }
          else if (block) block[section].push(line);
        }
        return out;
      }`,
    bugLines: [7],
    hints: ['Should a separator line mean anything outside a conflict block?'],
    explanation: 'Line 7 switches the section even when no block is open, so the README heading sets `section = "theirs"` early. It must only apply inside a block: `else if (block && line === "=======")`. The open and close checks already test `block`.',
    skills: ['debugging', 'version-control'],
  }),
  spotEx({
    slug: 'spot-rebase-parent', title: 'Rebased commits all hang off the base',
    prompt: 'After `rebase`, every new commit has the upstream tip as its parent, so the branch shows only the last replayed commit. Click the buggy line.',
    code: code`
      function replay(commits, todo, upstream, newIds) {
        const created = {};
        let parent = upstream;
        let tree = commits[upstream].tree;
        todo.forEach((id, i) => {
          tree = applyPatch(tree, patchOf(commits, id)).tree;
          created[newIds[i]] = { parents: [parent], message: commits[id].message, tree };
          parent = upstream;
        });
        return { created, tip: newIds[newIds.length - 1] };
      }`,
    bugLines: [8],
    hints: ['After creating a commit, what should the next commit\'s parent be?'],
    explanation: 'Line 8 resets `parent` to the upstream after every commit, so each new commit points straight at the base. It should advance to the commit just created: `parent = newIds[i]`. The tree on line 6 already advances correctly.',
    skills: ['debugging', 'version-control'],
  }),
  spotEx({
    slug: 'spot-codeowners-first', title: 'Specific owners never apply',
    prompt: 'With rules `[*: @team, *.sql: @dba]`, `codeOwners(rules, "db/001.sql")` returns `["@team"]` instead of `["@dba"]`. Click the buggy line.',
    code: code`
      function codeOwners(rules, path) {
        for (const rule of rules) {
          if (matches(rule.pattern, path)) return rule.owners;
        }
        return [];
      }`,
    bugLines: [3],
    hints: ['In CODEOWNERS, does the first or the last match win?'],
    explanation: 'Line 3 returns on the first match, but CODEOWNERS uses the last matching rule. Keep looping and remember the owners of each match, then return the last one after the loop.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-bisect-skip-bad', title: 'Bisect blames a good commit',
    prompt: 'With the bug introduced at index 6 of 9 commits, `firstBad` returns index 7. Click the buggy line.',
    code: code`
      function firstBad(isBad, n) {
        let lo = 0;
        let hi = n - 1;
        while (hi - lo > 1) {
          const mid = Math.floor((lo + hi) / 2);
          if (isBad(mid)) hi = mid + 1;
          else lo = mid;
        }
        return hi;
      }`,
    bugLines: [6],
    hints: ['After a bad midpoint, which index is known bad?'],
    explanation: 'Line 6 moves `hi` past the bad midpoint, so the invariant "hi is bad" now points one commit too far and the culprit at `mid` is lost. A bad midpoint must become `hi` exactly: `hi = mid`.',
    skills: ['debugging', 'problem-solving'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the concepts

Matching problems show two columns. Pair each item on the left with the one that fits it on the right. They train you to tell similar commands and ideas apart, which is where most git confusion lives: \`reset\` versus \`revert\`, \`fetch\` versus \`pull\`, \`squash\` versus \`fixup\`.

### Worked example

Left: \`git fetch\`, \`git pull\`, \`git push\`. Right: "update remote-tracking refs", "fetch, then integrate into your branch", "send commits and move the remote branch".

Start with the item you are surest of. \`git push\` is the only one that changes the remote. \`git fetch\` never touches your branch, so it is "update remote-tracking refs", leaving \`git pull\` for "fetch, then integrate".

### Common mistakes

- Matching on a shared word ("merge", "reset") instead of the actual effect.
- Not using elimination. The last pair is often easiest once the others are placed.
`, [
  matchEx({
    slug: 'match-remote-commands', title: 'Talking to a remote', difficulty: 1,
    prompt: 'Match each command with its effect.',
    pairs: [
      ['`git fetch`', 'Update remote-tracking refs only'],
      ['`git pull`', 'Fetch, then merge or rebase into your branch'],
      ['`git push`', 'Send commits and move the remote branch'],
      ['`git push --force-with-lease`', 'Overwrite the remote only if it has not moved'],
      ['`git fetch --prune`', 'Also delete refs for branches removed on the remote'],
    ],
    hints: ['Only two of these change the remote.'],
    explanation: 'Fetch only updates `origin/*`, pull adds an integration step, and push changes the remote. The lease protects against overwriting commits you have not seen, and prune cleans up stale tracking refs.',
  }),
  matchEx({
    slug: 'match-undo', title: 'Ways to undo',
    prompt: 'Match each command with what it undoes.',
    pairs: [
      ['`git restore file`', 'Unstaged edits to a file'],
      ['`git restore --staged file`', 'Staging of a file'],
      ['`git reset --soft HEAD~1`', 'The last commit, keeping its changes staged'],
      ['`git revert HEAD`', 'The last commit, by adding an inverse commit'],
      ['`git reset --hard HEAD@{1}`', 'The previous HEAD movement, such as a bad reset'],
    ],
    hints: ['Only one of these is safe on a shared branch after pushing.'],
    explanation: 'Each command undoes something at a different level: working tree, index, branch, or published history. `revert` is the only one that leaves existing commits untouched, which makes it safe after pushing.',
  }),
  matchEx({
    slug: 'match-histories', title: 'Shapes of history',
    prompt: 'Match each operation with the history it produces.',
    pairs: [
      ['Fast-forward merge', 'The branch pointer moves; no new commit'],
      ['Three-way merge', 'A new commit with two parents'],
      ['Rebase', 'The branch\'s commits recreated on a new base'],
      ['Squash merge', 'One ordinary commit containing all the branch\'s changes'],
      ['Cherry-pick', 'One commit\'s change copied as a new commit'],
    ],
    hints: ['Only one of these creates no commit at all.'],
    explanation: 'A fast-forward only moves a ref, a true merge adds a commit with two parents, and rebase, squash, and cherry-pick all create new commits with one parent. Knowing the shape tells you what `git log --graph` will show.',
  }),
  matchEx({
    slug: 'match-concepts', title: 'Core ideas',
    prompt: 'Match each term with its definition.',
    pairs: [
      ['Blob', 'Content stored under the hash of its bytes'],
      ['Index', 'The snapshot the next commit will record'],
      ['Detached HEAD', 'HEAD holds a commit id instead of a branch name'],
      ['Merge base', 'Best common ancestor of two commits'],
      ['Reflog', 'A local log of where HEAD has pointed'],
      ['Patch id', 'A fingerprint of a change, used to skip duplicates'],
    ],
    hints: ['Two of these are about storage, two about where you are, two about history.'],
    explanation: 'These ideas cover the whole course: content-addressed storage, the staging area, refs, merge bases, recovery through the reflog, and the patch fingerprint that lets rebase skip changes already upstream.',
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through a solution one step at a time. Before each new step is revealed, you predict what it will show. Predicting forces you to think, and the reveal tells you right away whether your model of git was right.

### How to use them

1. Read the goal and the current step.
2. Answer the checkpoint question **before** continuing. Guessing is fine; not committing to an answer is not.
3. When the next step appears, check it against your prediction. If you were wrong, find the exact point where your reasoning went off.

### Worked example

Goal: find the merge base of \`main\` (\`a <- b <- c\`) and \`feature\` (\`b <- f\`).

- Step 1: reachable from \`c\` is \`{a, b, c}\`; from \`f\` is \`{a, b, f}\`. *Checkpoint: which commits are common?* (\`a\` and \`b\`.)
- Step 2: \`a\` is an ancestor of \`b\`, so it is not the best one. The merge base is \`b\`.

### Common mistakes

- Reading ahead without answering. The checkpoint is where the learning happens.
- Choosing an answer by gut feel when the earlier steps give you everything you need. Trace the data.
`, [
  stepsEx({
    slug: 'worked-status-trace', title: 'Reading git status after a busy session',
    prompt: 'Start: `head = { "a.txt": "1", "b.txt": "1" }`, and the index and working tree are identical to it. Follow the commands and predict `git status`.',
    steps: [
      { text: 'You edit `a.txt` to `"2"` and run `git add a.txt`. Then you edit it again to `"3"`.',
        question: 'Where does a.txt appear in git status?', options: ['Both staged (M) and unstaged (M)', 'Only staged', 'Only unstaged'], answer: 0 },
      { text: 'The index holds `"2"`, which differs from HEAD (`"1"`), so it is staged. The working tree holds `"3"`, which differs from the index, so it is also unstaged. Next you run `git rm --cached b.txt`.',
        question: 'How does b.txt show up now?', options: ['Staged as deleted (D), and listed as untracked', 'Deleted from disk', 'Unchanged'], answer: 0 },
      { text: '`--cached` removes `b.txt` from the index only. HEAD has it and the index does not, so the deletion is staged, while the file on disk is now untracked. You run `git commit -m "Update a, untrack b"`.',
        question: 'What content of a.txt does the new commit record?', options: ['"2"', '"3"', '"1"'], answer: 0 },
      { text: 'The commit records the index: `a.txt = "2"`, with no `b.txt`. Afterwards, `git status` shows `a.txt` modified but not staged (`"3"`), and `b.txt` untracked. Adding `b.txt` to `.gitignore` would stop it from being listed.' },
    ],
    hints: ['Staged compares HEAD with the index; unstaged compares the index with the working tree.'],
    explanation: 'Every status line comes from comparing two of the three areas. A commit always records the index, so edits made after `git add` stay behind until they are added again.',
  }),
  stepsEx({
    slug: 'worked-merge-then-conflict', title: 'A merge with one conflict',
    prompt: 'Base `config.js` is `["port = 80", "debug = off"]`. Main changed it to `["port = 8080", "debug = off"]`. Feature changed it to `["port = 9090", "debug = on"]`. You merge feature into main.',
    steps: [
      { text: 'Main and feature have diverged, so this is a three-way merge. Git merges `config.js` line by line against the base.',
        question: 'What happens to line 2 ("debug")?', options: ['It merges cleanly to "debug = on"', 'It conflicts', 'It stays "debug = off"'], answer: 0 },
      { text: 'Main left line 2 equal to the base, so feature\'s change wins: `debug = on`. Line 1 is different.',
        question: 'What happens to line 1 ("port")?', options: ['It conflicts: both sides changed it differently', 'It takes 9090 because feature is newer', 'It takes 8080 because main is the current branch'], answer: 0 },
      { text: 'Both sides changed line 1 differently, so git writes a conflict block: `<<<<<<< HEAD`, `port = 8080`, `=======`, `port = 9090`, `>>>>>>> feature`. The team decides 8080 is right.',
        question: 'After editing the file to "port = 8080", what are the next commands?', options: ['git add config.js, then git commit', 'git commit -a --force', 'git merge --abort'], answer: 0 },
      { text: 'Staging marks the conflict resolved, and the commit creates the merge commit with parents `[main tip, feature tip]`. Final file: `["port = 8080", "debug = on"]`, keeping both one-sided changes and the human decision.' },
    ],
    hints: ['Compare each side with the base, line by line.'],
    explanation: 'Three-way merging resolves every one-sided change automatically and leaves only real disagreements to a person. Resolving is editing, staging, and committing.',
  }),
  stepsEx({
    slug: 'worked-interactive-cleanup', title: 'Cleaning up a branch before review',
    prompt: 'Your branch has, oldest first: `a1 Add search`, `b2 wip`, `c3 fixup! Add search`, `d4 Add filters`. You run `git rebase -i --autosquash main`.',
    steps: [
      { text: 'Autosquash looks for `fixup!` subjects. `c3` targets `Add search`.',
        question: 'Where does c3 end up in the todo list?', options: ['Right after a1, marked fixup', 'At the end, marked pick', 'Before a1'], answer: 0 },
      { text: 'The todo list becomes `pick a1`, `fixup c3`, `pick b2`, `pick d4`. The `wip` commit is a half-finished part of the filters work.',
        question: 'Which verb folds b2 into the filters commit but keeps its message for editing?', options: ['squash, after moving it below d4', 'drop', 'reword'], answer: 0 },
      { text: 'Move `b2` below `d4` and mark it `squash`: `pick a1`, `fixup c3`, `pick d4`, `squash b2`. Git will open an editor to combine the two messages.',
        question: 'How many commits will the branch have afterwards?', options: ['2', '3', '4'], answer: 0 },
      { text: 'Two commits remain: "Add search" (with the fix folded in) and "Add filters" (with the wip work and a rewritten message). Because these commits were never pushed, rewriting them is safe. If they had been, the golden rule would say merge or add new commits instead.' },
    ],
    hints: ['Folding verbs attach a commit to the one above it in the list.'],
    explanation: 'Interactive rebase turns a messy work log into a few meaningful commits. Autosquash handles fixups automatically, and reordering plus squash handles the rest, as long as the commits are still private.',
  }),
  stepsEx({
    slug: 'worked-release-and-bisect', title: 'A release, a regression, and bisect',
    prompt: 'Version `1.4.2` shipped. Since then: `fix(api): handle empty query`, `feat(search): fuzzy matching`, `docs: options`. Then a user reports search is broken in the new release.',
    steps: [
      { text: 'First, the release. One `feat` and one `fix`; nothing is breaking.',
        question: 'What is the new version?', options: ['1.5.0', '1.4.3', '2.0.0'], answer: 0 },
      { text: 'A feature means a minor bump, which resets the patch: `1.5.0`. Search worked in `1.4.2` and fails in `1.5.0`, with 64 commits in between.',
        question: 'At most how many tests will bisect need?', options: ['6', '32', '64'], answer: 0 },
      { text: '2^6 = 64, so at most 6 tests. You run `git bisect start v1.5.0 v1.4.2` and then `git bisect run npm test`. One commit in the range does not build, so the script exits with a special code.',
        question: 'Which exit code tells bisect to skip a commit?', options: ['125', '1', '0'], answer: 0 },
      { text: 'Exit 125 means skip, so bisect tests a neighbor instead. It reports the first bad commit, the fuzzy-matching feature. You read its diff, write a failing test, fix it as `fix(search): ...`, and run `git bisect reset`. The next release will be `1.5.1`.' },
    ],
    hints: ['Feature beats fix for the version bump; each bisect test halves the range.'],
    explanation: 'Good commit messages drive the version number, and bisect turns "it broke somewhere in 64 commits" into a handful of automated tests. The fix becomes another conventional commit, and the cycle continues.',
    skills: ['version-control', 'debugging'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
