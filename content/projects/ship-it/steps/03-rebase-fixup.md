## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. Merge keeps history as it happened; rebase replays commits as new ones, so never rebase commits others already have. [Rebase, fixup and the golden rule](/lesson/ship-it-concepts/git-history/rebase-and-fixup)
2. Stage deliberately to make small commits that each do one thing, with a subject that says what and a body that says why. [Staging and clean commits](/lesson/ship-it-concepts/git-model/focused-commits)
3. A commit is a snapshot with parent pointers; branches and HEAD are movable refs, so committed work is almost never lost (the reflog remembers). [Commits, branches and HEAD](/lesson/ship-it-concepts/git-model/snapshots-and-refs)

## Goal

Before you open a pull request, make your branch easy to review: put it on top of the current `main`
and fold the "oops" commit into the commit it fixes. This is the everyday use of `git rebase -i`.

```sh
npm run scenario -- fixup
cd scenarios/fixup
git log --oneline --graph --all
```

`feature/search` was started from an older `main` and has three commits:

1. "Add search to notes" (with a typo: "serach" in an error message)
2. "Add search tests"
3. "fix typo"

Meanwhile `main` gained "Count notes".

## What to do

1. `git switch feature/search`, then `git rebase -i main`.
2. In the todo list your editor opens, move the line `pick ... fix typo` right below
   `pick ... Add search to notes`, and change its `pick` to `fixup` (or `f`). Save and close.
3. Check the result: `git log --oneline main..feature/search` shows two commits, and
   `git show HEAD~1` shows `src/search.js` without the typo.

Rewrite only your own, unpushed branch. `main` is shared: it must not change.

Next time, make the fix with `git commit --fixup <commit>`; then `git rebase -i --autosquash main`
moves and marks it for you.

## Acceptance criteria

- [ ] No rebase is in progress and `git status` is clean
- [ ] `main` is unchanged
- [ ] `feature/search` starts from the current tip of `main` and has no merge commits
- [ ] It has exactly two commits: "Add search to notes", then "Add search tests"
- [ ] "Add search to notes" already has the corrected message and touches only `src/search.js`
- [ ] The tests pass at the tip of `feature/search`, which includes "Count notes"

## If you are stuck

- Your editor did not open, or git used vim? Set one for this repo:
  `git config core.editor "code --wait"` (or `notepad`). In vim: `i` to edit, `Esc`, then `:wq`.
- `git rebase --abort` returns to where you started. `git reflog` shows every position the branch
  had, so nothing is lost even after the rebase.
- Lessons: [Rebase, fixup and the golden rule](/lesson/ship-it-concepts/git-history/rebase-and-fixup).
