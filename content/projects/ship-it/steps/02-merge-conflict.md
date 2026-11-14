## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. A conflict means both sides changed the same lines since the merge base; resolve by understanding both intents, then rerun the tests. [Merges and conflicts](/lesson/ship-it-concepts/git-history/merge-and-conflicts)
2. A commit is a snapshot with a parent; a branch is a movable pointer to a commit; commit small, focused changes after reading the diff. [Git basics: the model behind the commands](/lesson/node-core/workbench/git-basics)
3. A commit is a snapshot with parent pointers; branches and HEAD are movable refs, so committed work is almost never lost (the reflog remembers). [Commits, branches and HEAD](/lesson/ship-it-concepts/git-model/snapshots-and-refs)

## Goal

Two people changed the same line. Merge their work so that **both** changes survive, which is what
resolving a conflict means: not picking a winner.

```sh
npm run scenario -- conflict
cd scenarios/conflict
git log --oneline --graph --all
```

- `main` has "Round line totals to whole cents": `lineTotal` now rounds, with a test in
  `test/rounding.test.js`.
- `feature/bulk-discount` has "Give 10% off lines of 10 or more units": `lineTotal` applies a
  discount, with tests in `test/bulk.test.js`.

## What to do

1. On `main`, merge the feature branch: `git merge feature/bulk-discount`. Git stops with a conflict
   in `src/price.js`.
2. Open the file. Between `<<<<<<<` and `=======` is main's version, between `=======` and
   `>>>>>>>` the branch's. Write the version that does both: the discount rate **and** the rounding.
   Delete the three marker lines.
3. Run the tests (`npm test`): all three test files must pass. Then `git add src/price.js` and
   `git commit` (git proposes a merge message; keep it).

Do not rebase the branch first and do not fast-forward: this step wants a merge commit whose first
parent is `main` and whose second parent is the branch, exactly as they were seeded.

## Acceptance criteria

- [ ] No merge is in progress and `git status` is clean
- [ ] The tip of `main` is a merge commit with parents `main` and `feature/bulk-discount` (as seeded)
- [ ] `feature/bulk-discount` itself is unchanged
- [ ] No conflict markers are committed
- [ ] All tests from both branches are kept and pass on `main`

## If you are stuck

- `git merge --abort` puts everything back to before the merge; start again.
- `git diff` during a conflict shows both sides; `git log --merge -p src/price.js` shows the commits
  that caused it.
- "Accept theirs" (or "ours") in an editor makes the conflict go away and loses one side's change.
  The tests catch that: one of the rounding or bulk tests fails.
- Lessons: [Merges and conflicts](/lesson/ship-it-concepts/git-history/merge-and-conflicts).
