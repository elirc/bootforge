## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. A commit is a snapshot with parent pointers; branches and HEAD are movable refs, so committed work is almost never lost (the reflog remembers). [Commits, branches and HEAD](/lesson/ship-it-concepts/git-model/snapshots-and-refs)
2. reset --soft, --mixed and --hard differ in what they touch (ref, index, working tree); after a bad reset, the reflog recovers the commit. [Undo safely: reset, revert and the reflog](/lesson/ship-it-concepts/git-model/reset-and-reflog)
3. A commit is a snapshot with a parent; a branch is a movable pointer to a commit; commit small, focused changes after reading the diff. [Git basics: the model behind the commands](/lesson/node-core/workbench/git-basics)

## Goal

Someone ran `git reset --hard HEAD~2` on the wrong terminal and two commits of CSV export work
vanished from `main`. Then they committed something else on top. The commits are not gone: git's
reflog remembers every place `HEAD` has been. Get the work back without disturbing `main`.

```sh
npm run scenario -- rescue
cd scenarios/rescue
git log --oneline         # the export commits are not here
git reflog                # but here they are
```

## What to do

1. Find the entry `commit: Test the CSV export` in `git reflog`. That commit is the tip of the lost
   work (its parent is "Add CSV export").
2. Put a branch on it: `git branch rescue/csv-export <hash>` (or `HEAD@{n}` from the reflog).
3. Look at it: `git log --oneline rescue/csv-export` shows both lost commits.

Point the branch at the **original** commit. Copying the files and committing them again would
"recover" the code but lose its history: the hash, the author and the date.

## Acceptance criteria

- [ ] A branch `rescue/csv-export` exists
- [ ] It points at the original "Test the CSV export" commit
- [ ] `main` is unchanged and nothing is in progress

## If you are stuck

- `git reflog` lists the newest entry first: `HEAD@{0}` is now, `HEAD@{1}` one move ago.
- `git show <hash>` shows a commit even when no branch points at it.
- The reflog is local and expires (90 days by default). It cannot recover work that was never
  committed; commit early, even on a scratch branch.
- Lessons: [Commits, branches and HEAD](/lesson/ship-it-concepts/git-model/snapshots-and-refs),
  [Undo safely: reset, revert and the reflog](/lesson/ship-it-concepts/git-model/reset-and-reflog).
