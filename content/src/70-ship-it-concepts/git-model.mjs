import { lesson, module_, quiz, reviewEx, branchEx, retrieve } from '../_lib.mjs';
import { carry, explainBack, step, lessonLink, core, withCases } from './_carry.mjs';

// Module 1: git's data model. The real git practice is ship-it steps 1 and 4; these lessons give the model.

const SHAPE = 'A history is an object mapping commit ids to `{ parents: [...] }` (other fields may be present and can be ignored).';

const snapshotsAndRefs = lesson('snapshots-and-refs', 'Commits, branches and HEAD', `
${lessonLink('node-core/workbench/git-basics', 'Git basics in Node.js Core')} introduced a commit as a snapshot with a parent, and a branch as a pointer. This lesson adds the rest of the model: how history forms a graph, what HEAD is, and why committed work is so hard to lose.

## The three kinds of object you need

- A **commit** records a snapshot of every tracked file (as content hashes), the id(s) of its parent commit(s), the author, a date and a message. It never stores "the lines that changed"; a diff is computed by comparing two snapshots.
- A **ref** is a name for a commit id. \`refs/heads/main\` is a file containing one id. Creating a branch writes a new ref; it copies nothing.
- **HEAD** says where you are. Usually it names a branch (\`ref: refs/heads/main\`). When it holds a commit id directly, it is *detached*.

Because every commit points at its parents, history is a directed acyclic graph. A merge commit has two parents: the previous tip of your branch first, then the tip you merged in.

### Worked example: what a commit moves

\`\`\`text
refs/heads/main  = c2
refs/heads/login = c2
HEAD             = ref: refs/heads/login
\`\`\`

You commit \`c3\`. Git builds the commit with parent \`c2\` (what HEAD resolves to), then moves **the branch HEAD names**: \`login\` becomes \`c3\`. \`main\` stays at \`c2\`. If you had a detached HEAD instead, only HEAD would move, and switching away would leave \`c3\` reachable from nothing but the reflog.

\`git log main..login\` lists the commits reachable from \`login\` but not from \`main\`: exactly what a pull request from \`login\` into \`main\` would contain.

### Common mistakes

- Thinking a branch is a folder or a copy of the code. It is a 41-byte file.
- Committing on a detached HEAD, then switching branches and assuming the work is gone (it is still in the reflog for weeks).
- Reading \`git log\` on a merged branch as a straight line. Use \`--first-parent\` to see the main line only.
`, [
  retrieve('node-core/workbench/git-snapshots-pointers', carry('git:branches-refs/refs-head', 'quiz-what-is-branch', {
    options: [
      'A new ref, refs/heads/feature, holding the current commit id',
      'A copy of every commit on the current branch, stored under the new name',
      'A new snapshot of the working tree, saved as the branch\'s first commit',
      'A merge commit pointing at main',
    ],
  })),
  carry('git:commits-snapshots/snapshots-index', 'quiz-commit-contents', {
    options: [
      'A snapshot of the tracked files, the parent commit id(s), author, date, and message',
      'Only the lines that changed since the previous commit, plus the author and the message',
      'A copy of the whole working tree, including untracked and ignored files',
      'The branch name it was created on and a diff against the merge base',
    ],
  }),
  carry('git:commits-snapshots/history-dag', 'quiz-merge-parents', {
    options: [
      'Two: the old tip of the current branch, then feature\'s tip',
      'One: the tip of feature, because the merge records what came in',
      'None: a merge commit starts a fresh line of history on main instead',
      'One for every commit on feature that was not yet on main',
    ],
  }),
  carry('git:commits-snapshots/history-dag', 'output-first-parent'),
  carry('git:branches-refs/refs-head', 'worked-commit-moves-branch'),
  carry('git:branches-refs/refs-head', 'spot-head-moved'),
  carry('git:commits-snapshots/history-dag', 'match-graph-terms'),
  carry('git:branches-refs/refs-head', 'card-detached-head'),
  carry('git:practice-lab/recall-deck', 'card-snapshot'),
  core(carry('git:commits-snapshots/history-dag', 'range-commits', {
    prompt: `${SHAPE} Export \`rangeCommits(commits, base, tip)\` returning the commits reachable from \`tip\` but **not** from \`base\`, sorted by id. This is what \`git log base..tip\` shows, and what a pull request from \`tip\` into \`base\` contains.`,
  })),
  carry('git:branches-refs/refs-head', 'orphaned-commits', {
    prompt: `\`repo\` is \`{ commits, refs, HEAD }\`: ${SHAPE} \`refs\` maps ref names to commit ids, and \`HEAD\` is either \`"ref: <name>"\` or a commit id. Export \`orphanedCommits(repo)\` returning the ids of commits that are **not** reachable from any ref in \`repo.refs\` or from HEAD, sorted. These are the commits you strand by leaving a detached HEAD or deleting an unmerged branch.`,
  }),
  explainBack({
    slug: 'explain-commits-and-refs',
    title: 'Explain: why committed work is hard to lose',
    prompt: 'In 2–3 sentences, explain what a commit and a branch are in git, and why a commit you made is almost never lost even after you switch branches or move a branch away from it.',
    solution: 'A commit is a snapshot of the tracked files plus its parent ids, and a branch is only a ref holding one commit id. Moving a branch or HEAD does not delete commits; the reflog still records where HEAD was, so an unreachable commit can be found and given a new branch until git garbage-collects it.',
    rubric: [
      { id: 'snapshot-parents', label: 'Says a commit is a snapshot with parent pointers, not a diff.' },
      { id: 'branch-is-ref', label: 'Says a branch (and HEAD) is a movable pointer to a commit.' },
      { id: 'reflog-why', label: 'Explains the why: moving refs never deletes commits, and the reflog remembers them for recovery.' },
    ],
    hints: ['What changes on disk when a branch "moves"?'],
    explanation: 'This is what removes git fear: almost every command only moves pointers, so experiments are reversible as long as the work was committed.',
    skills: ['version-control'],
  }),
]);

const focusedCommits = lesson('focused-commits', 'Staging and clean commits', `
## Three areas: HEAD, index, working tree

${lessonLink('node-core/workbench/git-basics', 'Git basics')} introduced staging and small commits. Here is the model behind them. Git keeps three versions of every file. **HEAD** is the snapshot of the current commit. The **index** (staging area) is the snapshot the *next* commit will record. The **working tree** is the files on disk. \`git add\` copies a file from the working tree into the index; \`git commit\` records the index. \`git status\` compares them: *staged* means HEAD and index differ, *unstaged* means index and working tree differ.

That middle area is what lets you make **focused commits**: you choose exactly which changes go into each commit, even when your working tree holds three unrelated edits.

### Worked example: one messy tree, two commits

You fixed a rounding bug in \`src/total.js\`, added a test for it, reformatted \`src/format.js\`, and left a \`console.log\` in \`src/notes.js\`.

\`\`\`bash
git add src/total.js test/total.test.js
git commit -m "Fix rounding of order totals" -m "Totals were rounded per line, so 3 x 0.335 gave 1.01."
git add src/format.js
git commit -m "Format src/format.js"
git restore src/notes.js        # drop the debug line instead of committing it
\`\`\`

Each commit now does one thing. The subject says *what* in the imperative ("Fix", not "Fixed"), stays under about 72 characters and has no period; the body, after a blank line, says *why*.

### Why it matters later

Small commits make every later tool work: review reads one intent at a time, \`git revert\` undoes one change cleanly, and \`git bisect\` points at a commit small enough to understand.

### Common mistakes

- \`git commit -a -m "stuff"\`: everything, including debug lines and \`.env\`, in one commit.
- Committing secrets. \`.env\` belongs in \`.gitignore\`; a committed secret stays in history even after you delete the file.
- Mixing a reformat with a behaviour change, which hides the real change in the diff.
`, [
  retrieve('node-core/workbench/git-snapshots-pointers', quiz({
    slug: 'quiz-what-commit-records',
    prompt: 'You edit `a.js` and `b.js`, then run `git add a.js` and `git commit -m "Fix a"`. What does the new commit contain?',
    options: [
      'The new `a.js`, and `b.js` as it was in the previous commit',
      'Both edited files, because `commit` saves everything in the working tree',
      'Only the lines changed in `a.js`, stored as a diff against the parent',
      'Nothing yet: the commit waits until `b.js` is staged as well',
    ],
    answer: 0,
    hints: ['A commit records the staging area, as a full snapshot.'],
    explanation: 'The commit is a snapshot of the index: the staged `a.js` plus every other tracked file as it already was, so `b.js` keeps its old content and its edit stays in the working tree. That is the mechanism behind focused commits.',
    skills: ['version-control'],
  })),
  carry('git:commits-snapshots/snapshots-index', 'card-three-areas'),
  carry('git:commits-snapshots/snapshots-index', 'worked-add-commit'),
  carry('git:commits-snapshots/snapshots-index', 'spot-status-unstaged'),
  carry('git:commits-snapshots/snapshots-index', 'match-area-commands'),
  carry('git:practice-lab/recall-deck', 'card-unstaged'),
  carry('git:collaboration/commit-messages', 'quiz-good-subject'),
  quiz({
    slug: 'quiz-split-the-work',
    prompt: 'Your working tree has a bug fix in `src/total.js`, its new test, a reformatted `src/format.js`, and a debug `console.log` in `src/notes.js`. Which history should you push?',
    options: [
      'One commit with the fix and its test, one with the reformat; the debug line is never committed',
      'One commit with everything, so the reviewer sees the whole change and the debug line in context',
      'Four commits, one per file, so each file can be reverted on its own later',
      'The fix alone first, then the test in its own commit, then the reformat and the log together',
    ],
    answer: 0,
    hints: ['Group by intent, not by file.'],
    explanation: 'A commit should be one intent: the fix belongs with the test that proves it, the reformat is a separate intent, and a debug line is not part of any intent. Splitting by file separates a fix from its test, so a revert or bisect can land on a commit that is half a change.',
    skills: ['version-control'],
  }),
  carry('git:collaboration/commit-messages', 'card-conventional-format'),
  carry('git:collaboration/commit-messages', 'match-commit-types'),
  core(withCases(carry('git:collaboration/commit-messages', 'lint-message', {
    prompt: `A \`commit-msg\` hook checks each message before the commit is created. Export \`lintMessage(message)\` returning a list of problems, in this order (each at most once):
- \`"empty-subject"\` if the first line is blank;
- \`"subject-too-long"\` if the first line is longer than 72 characters;
- \`"subject-period"\` if the first line ends with \`.\`;
- \`"no-blank-line"\` if there is a second line and it is not empty;
- \`"body-line-too-long"\` if any line after the first is longer than 72 characters.`,
  }), 'lintMessage', [
    // Exactly 72 characters is still allowed, in the subject and in the body.
    { args: [`Fix ${'x'.repeat(68)}\n\n${'y'.repeat(72)}`], expect: [] },
    { args: [`Fix ${'x'.repeat(69)}\n\n${'y'.repeat(73)}`], expect: ['subject-too-long', 'body-line-too-long'] },
  ])),
  core(reviewEx({
    slug: 'review-messy-commit',
    title: 'Review a commit before it is pushed',
    prompt: 'A teammate asks you to look at their commit before they push it. Flag each line that should not be in this commit as it stands, and tag it. The `@@` lines name the commit and each file.',
    diff: [
      '@@ commit 4f2a1c0 "update stuff" @@',
      '@@ .env @@',
      '+DATABASE_URL=postgres://admin:hunter2@db.internal/notes',
      '@@ src/notes.js @@',
      ' export function listNotes(db, userId) {',
      "+  console.log('DEBUG listNotes', userId);",
      "-  return db.all('SELECT * FROM notes WHERE user_id = ?', userId);",
      "+  return db.all('SELECT * FROM notes WHERE user_id = ? ORDER BY id', userId);",
      ' }',
      '@@ src/format.js @@',
      '-export const fmt=(n)=>n.title',
      '+export const fmt = (n) => n.title;',
    ].join('\n'),
    issues: [
      { match: 'update stuff', category: 'naming', note: 'The subject says nothing. Write what changed in the imperative ("List notes in creation order") and why in the body.' },
      { match: 'DATABASE_URL', category: 'security', note: 'A real credential in `.env` is now in history for everyone with the repository. `.env` belongs in `.gitignore`; rotate the password.' },
      { match: 'console.log', category: 'bug', note: 'A debug line ships to production logs (with a user id). Drop it with `git restore -p` before committing.' },
      { match: 'ORDER BY id', category: 'test-gap', note: 'The ordering is a behaviour change with no test; add one that inserts notes out of order and checks the list.' },
      { match: 'fmt = (n)', category: 'naming', note: 'An unrelated reformat hides the real change in the diff; it belongs in its own commit.' },
    ],
    hints: ['Ask of each line: is this part of the one change the subject should describe?'],
    explanation: 'Commit hygiene is mostly about what stays out: secrets, debug output and unrelated edits. Splitting the reformat and testing the behaviour change make the commit something a reviewer, `revert` and `bisect` can all work with.',
    skills: ['version-control', 'secrets-management'],
  })),
  explainBack({
    slug: 'explain-focused-commits',
    title: 'Explain: why focused commits pay off',
    prompt: 'In 2–3 sentences, explain how the staging area lets you turn one messy working tree into focused commits, and why small commits with a clear subject and a "why" body help the team later.',
    solution: 'git add copies chosen changes into the index and git commit records only the index, so you can stage one intent at a time and leave debug lines out. Small commits whose subject says what and whose body says why let reviewers read one change at a time, and make revert and bisect land on a change small enough to understand.',
    rubric: [
      { id: 'index', label: 'Says the commit records the index, so you choose what each commit contains.' },
      { id: 'one-intent', label: 'Says each commit should hold one intent, with a subject (what) and body (why).' },
      { id: 'payoff-why', label: 'Explains the why: review, revert and bisect all work better on small commits.' },
    ],
    hints: ['Which snapshot does `git commit` record?'],
    explanation: 'History is read far more often than it is written. The minute spent splitting a commit is paid back every time someone reviews, reverts or bisects it.',
    skills: ['version-control'],
  }),
]);

const resetAndReflog = lesson('reset-and-reflog', 'Undo safely: reset, revert and the reflog', `
## Naming commits relative to others

\`HEAD~2\` follows the **first** parent twice. \`HEAD^2\` is the **second** parent of HEAD, which only exists for a merge commit. They combine: \`main~1^2\` is "one commit back on main, then into the branch it merged".

## Three ways to undo

- \`git reset <commit>\` moves the current branch to another commit. The mode says what else changes: \`--soft\` only moves the branch (your changes stay staged), \`--mixed\` (the default) also resets the index (changes stay in the files, unstaged), \`--hard\` also overwrites the working tree (uncommitted changes are gone).
- \`git revert <commit>\` makes a **new** commit that undoes an old one. History only grows, so it is the safe undo for commits others already have.
- \`git restore <file>\` throws away uncommitted edits to a file.

## The reflog: your safety net

Every time HEAD moves (commit, reset, checkout, rebase), git appends a line to the **reflog**. \`git reflog\` prints them newest first as \`HEAD@{0}\`, \`HEAD@{1}\`, and so on. A commit that no branch points at any more is still listed there, and still in the object store, until garbage collection prunes it (by default after weeks).

### Worked example: undoing a bad \`reset --hard\`

\`\`\`text
$ git reset --hard HEAD~3        # meant HEAD~1; three commits "gone"
$ git reflog
9c1e2f0 HEAD@{0}: reset: moving to HEAD~3
a7b3d44 HEAD@{1}: commit: Add CSV export
...
$ git branch rescue a7b3d44     # or: git branch rescue HEAD@{1}
\`\`\`

\`HEAD@{1}\` is where HEAD was just before the reset: the old tip. A new branch makes all three commits reachable again. Check with \`git log --oneline main..rescue\`.

### Common mistakes

- Using \`reset\` (or a force push) to undo commits already pushed to a shared branch. Use \`revert\`.
- Panicking and re-cloning: a fresh clone has only what was pushed, while your reflog has everything you committed.
- Running \`git gc --prune=now\` "to clean up" right after losing work.

## Now do it for real

The ship-it project runs these ideas on real repositories: ${step('commit-hygiene', 'Turn a messy working tree into focused commits')} (staging, \`.gitignore\`, focused commits and subjects) and ${step('reflog-rescue', 'Recover lost commits with the reflog')} (find the exact lost commit and give it a branch).
`, [
  carry('git:branches-refs/revisions-reset', 'quiz-tilde-caret', {
    options: [
      '`HEAD~2` is the first parent\'s first parent; `HEAD^2` is the second parent of HEAD',
      'They are the same commit, written two ways for historical reasons',
      '`HEAD~2` is the second parent of HEAD; `HEAD^2` is two commits back on the main line',
      '`HEAD^2` is invalid syntax; only `HEAD^` and `HEAD~n` exist in git',
    ],
  }),
  carry('git:branches-refs/revisions-reset', 'output-reset-modes'),
  carry('git:branches-refs/revisions-reset', 'worked-resolve-revision'),
  carry('git:branches-refs/revisions-reset', 'spot-tilde-index'),
  quiz({
    slug: 'quiz-undo-pushed-commit',
    prompt: 'A commit you pushed to the shared `main` yesterday broke checkout, and teammates have pulled since. What is the safe way to undo it?',
    options: [
      '`git revert <commit>` and push the new commit',
      '`git reset --hard <commit>~1`, then `git push --force` to main',
      '`git reset --soft <commit>~1`, fix the code, and amend the commit',
      'Delete `main` on the remote and push a fresh copy of your branch',
    ],
    answer: 0,
    hints: ['Which of these leaves your teammates\' history valid?'],
    explanation: 'Revert adds a commit that undoes the change, so everyone who already has the bad commit simply pulls one more commit. Resetting and force-pushing rewrites shared history: teammates\' clones still contain the old commits, and their next push can bring them back or fail confusingly.',
    skills: ['version-control'],
  }),
  carry('git:practice-lab/recall-deck', 'card-reset-modes'),
  carry('git:practice-lab/recall-deck', 'card-tilde-caret'),
  carry('git:branches-refs/revisions-reset', 'fill-reset-reflog'),
  carry('git:practice-lab/matching', 'match-undo'),
  core(carry('git:branches-refs/revisions-reset', 'recoverable-commits', {
    prompt: `\`repo\` is \`{ commits, refs }\`: ${SHAPE} \`refs\` maps ref names to commit ids. Export \`recoverable(repo, reflog)\`. \`reflog\` is an array of commit ids, newest first (where HEAD has been). Return the ids from the reflog that are **not** reachable from any ref in \`repo.refs\`, each once, in reflog order (newest first). These are the commits only the reflog can bring back.`,
  })),
  core(branchEx({
    slug: 'branch-lost-commits',
    title: 'Get back three commits after a bad reset',
    prompt: 'On your local branch `feature/export` you meant to drop one bad commit with `git reset --hard HEAD~1` but typed `HEAD~3`. Three commits, including today\'s CSV export, vanished from `git log`. Nothing of today\'s work was pushed. Work the recovery one move at a time.',
    steps: [
      {
        text: '`git log --oneline` now ends at yesterday\'s commit `9c1e2f0`. `git status` is clean.',
        question: 'What do you do first?',
        options: [
          { text: 'Run `git reflog` to see where HEAD was before the reset', correct: true, result: 'The reflog lists `a7b3d44 HEAD@{1}: commit: Add CSV export` right below the reset entry.' },
          { text: 'Run `git reset --hard origin/feature/export`', result: 'The remote only has what you pushed, which is yesterday\'s state. Today\'s commits are still missing, and HEAD moved once more.' },
          { text: 'Re-clone the repository into a new folder', result: 'The clone has only pushed history. Your lost commits live in the old folder\'s object store and reflog, not on the server.' },
          { text: 'Run `git revert HEAD~3..HEAD`', result: 'Revert creates new commits that undo existing ones. It cannot bring back commits that no branch points at.' },
        ],
      },
      {
        text: 'The reflog shows `a7b3d44 HEAD@{1}: commit: Add CSV export`, the tip just before the reset.',
        question: 'How do you make the lost commits reachable again?',
        options: [
          { text: 'Create a branch there: `git branch rescue a7b3d44`', correct: true, result: '`rescue` now points at the old tip, so all three commits are reachable from a ref again.' },
          { text: '`git cherry-pick a7b3d44`', result: 'That copies only the newest commit\'s change. The two commits before it stay lost, and the copy gets a new id.' },
          { text: '`git reset --hard HEAD@{0}`', result: '`HEAD@{0}` is where you are now, after the reset, so nothing changes.' },
          { text: '`git gc` to tidy up the repository first', result: 'Garbage collection prunes unreachable objects: the opposite of what you want while the commits hang only on the reflog.' },
        ],
      },
      {
        text: '`rescue` exists. You want to be sure it holds exactly today\'s three commits before you move your branch back.',
        question: 'Which command checks that?',
        options: [
          { text: '`git log --oneline feature/export..rescue`', correct: true, result: 'It lists the three commits reachable from `rescue` but not from your branch: the work you lost.' },
          { text: '`git diff rescue`', result: 'That compares the working tree with `rescue`, mixing file content with history. It does not tell you which commits are there.' },
          { text: '`git push --force origin rescue:feature/export`', result: 'Pushing before checking is how a recovery turns into a second accident; check locally first.' },
        ],
      },
    ],
    resolution: 'Move the branch back with `git switch feature/export && git reset --hard rescue` (or just keep working on `rescue`), then delete the helper branch. The lesson: committed work hangs on the reflog for weeks, so find the old tip there and give it a name.',
    hints: ['Where does git record every move of HEAD?'],
    explanation: 'Recovery is always the same three moves: find the old position in the reflog, name it with a branch, and verify with a range log before moving anything else.',
    skills: ['version-control'],
  })),
  explainBack({
    slug: 'explain-reset-modes',
    title: 'Explain: reset, revert and the reflog',
    prompt: 'In 2–3 sentences, explain what `git reset --soft`, `--mixed` and `--hard` each change, when you should use `git revert` instead, and how you recover after a bad reset.',
    solution: 'All three modes move the current branch; --soft stops there, --mixed also resets the index, and --hard also overwrites the working tree. For commits others already have, revert adds an undo commit instead of rewriting history. After a bad reset, git reflog shows the old tip, and a new branch there brings the commits back.',
    rubric: [
      { id: 'modes', label: 'Names what each mode touches: branch, then index, then working tree.' },
      { id: 'revert-shared', label: 'Says revert is the undo for shared (pushed) commits because it does not rewrite history.' },
      { id: 'reflog-why', label: 'Explains recovery through the reflog and why it works (the commits still exist).' },
    ],
    hints: ['List what each mode resets, in order: branch, index, files.'],
    explanation: 'Knowing exactly what each undo touches turns "I lost my work" into a two-minute fix, and choosing revert for shared commits keeps teammates\' clones valid.',
    skills: ['version-control'],
  }),
]);

export default module_('git-model', 'Git\'s Model: Snapshots, Refs and Recovery', [snapshotsAndRefs, focusedCommits, resetAndReflog]);
