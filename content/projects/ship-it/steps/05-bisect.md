## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. Bisect finds the first bad commit in about log2(n) steps, given a reliable test and small commits. [Find a regression with bisect](/lesson/ship-it-concepts/git-history/bisect)
2. Bisect over commits, inputs, config or data to find the first bad change. [Bisection](/lesson/debugging-craft/logging-bisection/bisection)
3. A commit is a snapshot with parent pointers; branches and HEAD are movable refs, so committed work is almost never lost (the reflog remembers). [Commits, branches and HEAD](/lesson/ship-it-concepts/git-model/snapshots-and-refs)

## Goal

The tests on `main` fail. They passed in the very first commit, and there are twenty commits since.
Reading every diff is slow; `git bisect` finds the first bad commit by binary search, in about five
test runs. Then undo it the safe way, with a revert.

```sh
npm run scenario -- bisect
cd scenarios/bisect
npm test                  # fails: splitCents loses a cent
git log --oneline
```

## What to do

1. Start the search with a bad and a good commit:
   `git bisect start main <hash of "Create the money helpers">`.
2. Let git run the tests at each step: `git bisect run npm test`. (By hand: run `npm test`, then
   `git bisect good` or `git bisect bad`, and repeat.) Git prints "<hash> is the first bad commit".
3. Tag it so the finding is not lost: `git tag first-bad <hash>`.
4. End the session: `git bisect reset` puts you back on `main`.
5. Undo the bad commit with `git revert first-bad`. A revert adds a new commit that undoes the old
   one, so the history everyone already has stays valid. Do not reset `main` backwards.

## Acceptance criteria

- [ ] No bisect is in progress and you are on `main`
- [ ] The tag `first-bad` marks the commit that broke the tests
- [ ] `main` ends with one new commit, `Revert "..."`, that names the reverted commit
- [ ] `git status` is clean and the tests pass on `main`

## If you are stuck

- `git bisect log` shows your answers so far; `git bisect reset` abandons the session.
- A step where the tests cannot run at all (for example the code does not build) can be skipped with
  `git bisect skip`; with `bisect run`, exit code 125 means the same.
- Lessons: [Find a regression with bisect](/lesson/ship-it-concepts/git-history/bisect),
  [Bisection](/lesson/debugging-craft/logging-bisection/bisection).
