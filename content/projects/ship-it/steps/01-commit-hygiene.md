## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. Stage deliberately to make small commits that each do one thing, with a subject that says what and a body that says why. [Staging and clean commits](/lesson/ship-it-concepts/git-model/focused-commits)
2. API keys come from config, travel only in headers, never in URLs or logs, and tokens are refreshed before they expire. [Auth headers, API keys and tokens](/lesson/api-integrations/client-design/auth-headers)
3. Keep local secrets in an uncommitted .env, use node --watch for reloads and --inspect with a debugger instead of print-spamming. [The dev loop: .env, --watch and --inspect](/lesson/node-core/workbench/dev-loop)

## Goal

A teammate left a working tree full of uncommitted changes and went on holiday. Some of it is a real
fix, some of it is debris, and one file is a secret. Turn it into a short, clean history that a
reviewer can read commit by commit.

This step and the other git steps happen in small practice repositories, not in your project's own
history. Create the first one from your project folder:

```sh
npm run scenario -- hygiene
cd scenarios/hygiene
git status
git diff
```

The repository has two commits on `main` and these uncommitted changes:

- `src/cart.js`: a real bug fix (a discount could leave fractional cents) **and** a stray
  `console.log('DEBUG ...')` line;
- `test/cart.test.js`: the test that proves the fix;
- `README.md`: a typo fix;
- `.env`: a payment API key (untracked);
- `debug.log`: a log file (untracked).

## What to do

1. Keep secrets and logs out of history for good: add a `.gitignore` that ignores `.env` and every
   `*.log` file, and commit it.
2. Remove the debug line, then commit the fix together with its test, and nothing else. `git add -p`
   lets you stage part of a file; `git diff --staged` shows exactly what the commit will contain.
3. Commit the README typo fix on its own.
4. Write subjects a reader of `git log --oneline` understands: say what changed ("Round order
   discounts to whole cents"), at most 72 characters, no trailing period. "fix", "wip" and
   "changes" say nothing. A body (a blank line, then a paragraph) can say why.

The scenario repos commit as "You <you@example.com>" (set in their own `.git/config`, so your global
git settings are not touched).

## Acceptance criteria

- [ ] `main` keeps the two seeded commits and has at least two new ones
- [ ] No commit ever adds `.env` or a `.log` file
- [ ] `.gitignore` is committed and ignores `.env` and `*.log`
- [ ] `git status` is clean
- [ ] No commit contains the `console.log` debug line
- [ ] The fix and its test are in the same commit, and that commit touches nothing outside `src/` and `test/`
- [ ] The README fix is in a commit without code changes
- [ ] Every new subject says what changed
- [ ] `npm test` passes on `main`

## Working by hand, or with a drill

Work by hand in `scenarios/hygiene`; that is the point. Keep the folder until the project is done:
the checks of later steps re-check this one. If you want to start over, run
`npm run scenario -- hygiene --reset`.

(The reference solution is written as a *drill*: a file `drills/hygiene.mjs` that exports a function
running the same git commands. When `scenarios/hygiene` does not exist, the check seeds a fresh copy
in a temporary folder and runs the drill there. You do not need drills.)

## If you are stuck

- Committed something by mistake in the last commit? `git reset --soft HEAD~1` undoes the commit and
  keeps the changes staged. `git restore --staged <file>` unstages one file.
- `git commit --amend` rewrites the last commit (message or content). Before you push, rewriting your
  own commits is fine; after, it is not.
- `git check-ignore -v .env` tells you which `.gitignore` line ignores a file.
- Lessons: [Staging and clean commits](/lesson/ship-it-concepts/git-model/focused-commits).
