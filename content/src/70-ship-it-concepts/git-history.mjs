import { lesson, module_, quiz, estimateEx, retrieve } from '../_lib.mjs';
import { carry, explainBack, step, core, withOptions, reoption, lessonLink } from './_carry.mjs';

// Module 2: integrating work. Real practice: ship-it steps 2 (merge conflict), 3 (rebase and fixup) and 5 (bisect).

const mergeAndConflicts = lesson('merge-and-conflicts', 'Merges and conflicts', `
## Three outcomes of \`git merge\`

When you run \`git merge feature\` on \`main\`, git compares the two tips:

- If \`feature\`'s tip is already in main's history: **already up to date**.
- If main's tip is an ancestor of \`feature\`'s tip: **fast-forward**; main simply moves forward, no merge commit.
- Otherwise the branches diverged: a **three-way merge** against the **merge base** (their best common ancestor), producing a merge commit with two parents.

## The three-way rule

For each line (really, each region), compare *base*, *ours* and *theirs*. If one side still matches the base, the other side made the change and wins. If both changed it in the same way, take it. If both changed it **differently**, git cannot know who is right: that is a **conflict**.

### Worked example

\`\`\`text
base   port = 80     debug = off
ours   port = 8080   debug = off
theirs port = 9090   debug = on
\`\`\`

\`debug\` merges cleanly to \`on\` (only theirs changed it). \`port\` conflicts, and git writes:

\`\`\`text
<<<<<<< HEAD
port = 8080
=======
port = 9090
>>>>>>> feature
\`\`\`

Resolve by **intent**, not by side: ask what each change was for. Maybe main moved the port for the load balancer and feature changed it for local testing; then 8080 is right and the feature's test setup needs fixing. Edit the file, \`git add\` it to mark it resolved, \`git commit\`, then **run the tests**: a merge can be textually clean and still broken.

### Common mistakes

- "Take mine" for every conflict: it silently drops a teammate's fix.
- Committing leftover \`<<<<<<<\` markers. A pre-commit check (or \`git diff --check\`) catches them.
- Assuming a clean merge means working code. Two clean changes can still contradict each other.
`, [
  carry('git:merging/merge-base-ff', 'quiz-fast-forward', {
    options: [
      'When the tip of main is an ancestor of the tip of feature',
      'When feature has only one commit since it branched off',
      'When no file was changed on both branches since the fork',
      'When feature was rebased onto main by someone else first',
    ],
  }),
  carry('git:merging/merge-base-ff', 'card-merge-base'),
  withOptions(carry('git:merging/merge-base-ff', 'worked-merge-kind'), { 0: ['Only if f2 is newer than d'], 1: ['Yes, so a merge commit is still created'] }),
  carry('git:merging/line-merges', 'quiz-conflict-sections', {
    options: [
      'The branch being merged in (theirs)',
      'The current branch\'s version (ours), which git keeps by default',
      'The original lines from the merge base, for reference',
      'Git\'s suggested resolution, combining both sides',
    ],
  }),
  carry('git:merging/line-merges', 'output-render-conflict'),
  carry('git:merging/line-merges', 'worked-aligned-merge'),
  carry('git:merging/line-merges', 'spot-both-order'),
  carry('git:merging/line-merges', 'match-markers'),
  carry('git:merging/merge-base-ff', 'match-merge-options'),
  quiz({
    slug: 'quiz-resolve-by-intent',
    prompt: 'Merging `feature` into `main` conflicts on one line: main changed `const TAX = 0.2` to `0.21` for a new rate, and feature changed it to `const TAX = rates.current()` to read rates from config. What is the right resolution?',
    options: [
      'Keep feature\'s line, set the configured rate to 0.21, run the tests',
      'Keep main\'s line, because main is the branch everyone deploys from',
      'Keep feature\'s line, because the branch being merged in is always the newer change',
      'Keep both lines in the file and let the later declaration win at run time',
    ],
    answer: 0,
    hints: ['What did each side want to achieve?'],
    explanation: 'Both intents survive only if you combine them: feature moved the rate into config, main changed the rate. Picking a side by branch drops one intent; keeping both lines does not even parse (`const` cannot be declared twice). Rerunning the tests confirms the combination.',
    skills: ['version-control'],
  }),
  core(carry('git:merging/line-merges', 'merge-line')),
  core(carry('git:merging/line-merges', 'find-markers', {
    prompt: 'A pre-commit check refuses commits that still contain conflict markers. Export `findMarkers(text)` returning the 1-based line numbers of conflict marker lines: lines that start with `<<<<<<<`, `|||||||`, or `>>>>>>>`, or that are exactly `=======`. Lines are separated by `\\n`.',
  })),
  explainBack({
    slug: 'explain-resolve-by-intent',
    title: 'Explain: what a conflict is and how to resolve it',
    prompt: 'In 2–3 sentences, explain when git reports a merge conflict, how you should resolve it, and what you do after the file is edited.',
    solution: 'A conflict means both branches changed the same lines differently since the merge base, so the three-way rule cannot pick a winner. Resolve it by reading both changes and keeping both intents, not by taking one side, then stage the file, commit, and rerun the tests, since even a clean merge can break behaviour.',
    rubric: [
      { id: 'cause', label: 'Says a conflict is both sides changing the same lines differently relative to the merge base.' },
      { id: 'intent-why', label: 'Explains resolving by intent, and why: taking one side silently drops the other change.' },
      { id: 'after', label: 'Says to stage, commit and rerun the tests afterwards.' },
    ],
    hints: ['Why does the merge base matter for deciding who changed a line?'],
    explanation: 'Conflict resolution is a code change you author. Treat it like one: understand both sides, combine them, and prove it with the tests.',
    skills: ['version-control'],
  }),
]);

const rebaseAndFixup = lesson('rebase-and-fixup', 'Rebase, fixup and the golden rule', `
## What rebase does

\`git rebase main\` on a feature branch finds the commits reachable from the feature but not from main, then **replays** each one's change on top of main's tip, oldest first. Each replayed commit is a *new* commit: its id hashes its parent and its tree, and both changed. The old commits stay in the object store, unreferenced.

Merge keeps history as it happened (a merge commit joins two lines). Rebase rewrites your branch so it looks as if you started from today's main: a straight line, easy to review and bisect.

## Interactive rebase and fixups

\`git rebase -i main\` opens a todo list of your commits. Verbs: \`pick\` (keep), \`reword\` (edit message), \`squash\` (fold into the previous commit, combining messages), \`fixup\` (fold in, discarding this message), \`drop\`. If you committed with \`git commit --fixup=<commit>\`, \`--autosquash\` moves each \`fixup!\` commit under its target for you.

### Worked example

\`\`\`text
a1 Add search
b2 Add filters
c3 fixup! Add search      (a typo fix for a1)
\`\`\`

\`git rebase -i --autosquash main\` produces the todo \`pick a1\`, \`fixup c3\`, \`pick b2\`: two clean commits, with the typo fix folded into the commit it fixes. Reviewers never see the typo.

## The golden rule

Only rewrite commits **nobody else has**. If \`a1\` is already on \`origin/feature\` and a teammate built on it, your rewritten \`a1'\` and their \`a1\` are different commits, and the next pull or push tangles both histories. Before rebasing a branch you pushed, check what the remote has; if you must update it, use \`git push --force-with-lease\`, which refuses when the remote moved since you last fetched.

### Common mistakes

- Rebasing \`main\` or any shared branch.
- \`git push --force\` instead of \`--force-with-lease\`, overwriting a teammate's push.
- Replaying commits newest first in your head: a later commit's change was written on top of the earlier one.
`, [
  carry('git:rewriting-history/rebase-replay', 'quiz-new-ids', {
    options: [
      'A commit id hashes its parent id and its tree, and both changed',
      'Git adds a random salt to every commit a rebase writes',
      'The author date is always reset to now, so the hash differs',
      'Rebase renames every changed file, so the paths differ',
    ],
  }),
  carry('git:rewriting-history/rebase-replay', 'card-golden-rule'),
  withOptions(carry('git:rewriting-history/rebase-replay', 'worked-rebase'), { 2: ['It applies, but git stops so you can confirm the change'] }),
  carry('git:rewriting-history/interactive-rebase', 'quiz-fixup-vs-squash', {
    options: [
      'Both fold the commit into the previous one; squash keeps its message, fixup discards it',
      'Squash deletes the commit and its change; fixup keeps it as a separate commit',
      'Fixup edits the code of the previous commit; squash only edits its message',
      'Squash works on any commit in the list; fixup only works on the very first one',
    ],
  }),
  carry('git:rewriting-history/interactive-rebase', 'worked-autosquash'),
  carry('git:rewriting-history/interactive-rebase', 'spot-autosquash-prefix'),
  carry('git:rewriting-history/interactive-rebase', 'match-todo-verbs'),
  carry('git:collaboration/remotes-prs', 'card-force-with-lease'),
  carry('git:practice-lab/recall-deck', 'card-rebase-ids'),
  quiz({
    slug: 'quiz-rebase-or-merge',
    prompt: 'Your feature branch has three local commits that you have not pushed, and main moved on since you branched. You want a straight history for review. What do you run?',
    options: [
      '`git rebase main`, then push the branch for the first time',
      '`git merge main`, then `git rebase -i` to remove the merge commit',
      '`git rebase main` on main, so main includes your three commits',
      '`git reset --hard main`, then cherry-pick your commits back by hand',
    ],
    answer: 0,
    hints: ['Has anyone else seen these commits yet?'],
    explanation: 'Unpushed commits are yours alone, so rebasing them onto the new main is safe and gives the straight line you want. Rebasing main itself rewrites a shared branch, and a hard reset plus cherry-picks is a manual, error-prone rebase.',
    skills: ['version-control'],
  }),
  core(carry('git:rewriting-history/rebase-replay', 'unsafe-to-rewrite', {
    prompt: 'Before rebasing, check which commits are already shared. A history maps commit ids to `{ parents: [...] }` (other fields may be present). Export `unsafeToRewrite(commits, toRewrite, remoteRefs)`. `toRewrite` lists the ids a rebase would replace, and `remoteRefs` maps remote-tracking refs (like `"origin/main"`) to commit ids. Return the ids from `toRewrite` that are reachable from **any** remote ref, in their original order. Those commits are already shared.',
  })),
  carry('git:rewriting-history/interactive-rebase', 'todo-for'),
  explainBack({
    slug: 'explain-merge-vs-rebase',
    title: 'Explain: merge versus rebase',
    prompt: 'In 2–3 sentences, explain the difference between merging and rebasing a feature branch, and which commits you must never rebase.',
    solution: 'A merge keeps history as it happened and joins the two lines with a merge commit, while rebase replays your commits on top of the other branch as new commits with new ids. Never rebase commits others already have: their copies stay the old commits, so the next pull or force push tangles or destroys their work.',
    rubric: [
      { id: 'merge', label: 'Says merge preserves history and adds a merge commit.' },
      { id: 'rebase-new-ids', label: 'Says rebase replays commits as new commits (new ids).' },
      { id: 'golden-rule-why', label: 'States the golden rule and why: shared commits diverge from teammates\' copies.' },
    ],
    hints: ['What happens to the ids of rebased commits?'],
    explanation: 'Rebase is a local tidying tool. Once commits are shared, history is a contract with your teammates, and only additive operations (merge, revert) keep it.',
    skills: ['version-control'],
  }),
]);

const bisect = lesson('bisect', 'Find a regression with bisect', `
## Binary search over history

You know a good commit (tag \`v2.3.0\`, tests passed) and a bad one (\`main\`, tests fail). \`git bisect start <bad> <good>\` checks out the commit halfway between. You test it and say \`git bisect good\` or \`git bisect bad\`; git halves the range again. After about log2(n) tests it names the **first bad commit**. 1,000 commits take about 10 tests.

\`git bisect run <script>\` automates it: the script's exit code decides. \`0\` means good, \`125\` means "cannot test this commit, skip it", any other code from 1 to 127 means bad, and 128 or more aborts the whole search.

### Worked example

\`\`\`bash
git bisect start main v2.3.0
git bisect run npm test -- --test-name-pattern="rounds totals"
# ... c3a91f2 is the first bad commit
git show c3a91f2        # read the culprit's diff
git bisect reset        # back to where you started
git revert c3a91f2      # undo it with a new commit
\`\`\`

Bisect needs two things to be useful:

1. **A reliable test.** A flaky test sends the search the wrong way and names an innocent commit.
2. **Small commits.** "First bad commit" is only an answer if the commit is small enough to read. A 2,000-line "misc fixes" commit just moves the search inside one diff.

Commits that do not build (or where the test cannot run) should be skipped with exit code 125, not marked bad.

### Common mistakes

- Forgetting \`git bisect reset\` and continuing work on a detached HEAD.
- Marking an untestable commit bad, which can blame it wrongly.
- Bisecting with a test that does not reproduce the bug reliably at the bad end first.
`, [
  carry('git:collaboration/bisect', 'quiz-bisect-steps'),
  carry('git:collaboration/bisect', 'output-bisect-trace'),
  carry('git:collaboration/bisect', 'worked-bisect-session'),
  carry('git:collaboration/bisect', 'spot-bisect-forever'),
  carry('git:collaboration/bisect', 'match-bisect-commands'),
  carry('git:practice-lab/recall-deck', 'card-bisect-run-codes'),
  carry('git:practice-lab/parsons', 'parsons-bisect-session'),
  quiz({
    slug: 'quiz-bisect-flaky',
    prompt: 'You run `git bisect run npm test` and it names a commit that only edits the README. What is the most likely cause?',
    options: [
      'A flaky test failed on a good commit and sent the search the wrong way',
      'The README change really broke the tests, because bisect is always right',
      'Bisect only looks at code files, so it reports the nearest README commit',
      'The good and bad commits were given in the wrong order to bisect start',
    ],
    answer: 0,
    hints: ['Bisect trusts every answer the test gives it.'],
    explanation: 'Bisect believes each verdict. One spurious failure on a good commit moves the "bad" end before the real culprit, so the search ends at an innocent commit. Make the test reliable (or retry it inside the script) before bisecting. Swapped endpoints make bisect refuse to start rather than blame a README.',
    skills: ['version-control', 'debugging'],
  }),
  core(carry('git:collaboration/bisect', 'classify-exit')),
  carry('git:collaboration/bisect', 'max-bisect-steps'),
  core(estimateEx({
    slug: 'estimate-bisect-time',
    prompt: 'Between the last good release and today\'s broken `main` there are 900 commits. One run of the test you bisect with takes 6 minutes. In the worst case, how many minutes of test time does `git bisect run` need to name the first bad commit?',
    unit: 'minutes',
    answer: 60,
    tolerance: 1.5,
    chain: '- Each test halves the candidates: 900 → 450 → 225 → … → 1.\n- The smallest k with 2^k ≥ 900 is 10 (2^9 = 512 is too few, 2^10 = 1,024).\n- 10 tests × 6 minutes = **60 minutes**.\n- Compare: testing commits one by one from the good end would take up to 900 × 6 = 5,400 minutes (almost four days).',
    decides: 'Whether to bisect now or first make the test faster: an hour is fine for a lunch break, but a 30-minute test would make it a 5-hour job worth trimming down to the one failing test.',
    hints: ['How many halvings take 900 down to 1?'],
    skills: ['version-control', 'debugging'],
  })),
  explainBack({
    slug: 'explain-bisect',
    title: 'Explain: what bisect needs to work',
    prompt: 'In 2–3 sentences, explain how `git bisect` finds the commit that introduced a bug, roughly how many tests it needs, and what makes its answer useful.',
    solution: 'Bisect binary-searches the commits between a known good and a known bad commit, testing the midpoint and halving the range each time, so 1,000 commits need about 10 tests. Its answer is only useful with a reliable test, since one flaky verdict sends it the wrong way, and with small commits, so the first bad commit is small enough to read.',
    rubric: [
      { id: 'binary-search', label: 'Describes halving the range between a good and a bad commit, about log2(n) tests.' },
      { id: 'reliable-test', label: 'Says the test must be reliable, because bisect trusts every verdict.' },
      { id: 'small-commits-why', label: 'Explains why small commits matter: the culprit must be small enough to understand.' },
    ],
    hints: ['What happens to the search if one verdict is wrong?'],
    explanation: 'Bisect turns "something broke in the last month" into one commit in minutes. The investment that makes it work is the same one that makes review work: small commits and trustworthy tests.',
    skills: ['version-control', 'debugging'],
  }),
]);

const pullRequests = lesson('pull-requests', 'Remotes and pull requests', `
${lessonLink('engineering-practice/delivery/authoring-prs', 'Authoring pull requests in Engineering Practice')} covered what a PR description must say: what and why, how to verify it, and the risk. This lesson adds the remote side and why size matters as much as the description.

## Remote-tracking refs

\`git fetch origin\` downloads new commits and moves your **remote-tracking refs** (\`origin/main\`, \`origin/feature\`). It never touches your own branches or files. \`git pull\` is fetch plus a merge (or rebase) into your branch. \`git push\` asks the remote to move its branch to your commit, and the remote only accepts a **fast-forward** unless you force it.

## Small pull requests with context

A pull request is a request for review, and review time is the team's scarcest resource. Pull requests that get reviewed quickly and well share three traits:

- **Small**: one intent, ideally under a few hundred changed lines. Large PRs get skimmed.
- **A description that answers the reviewer's questions**: *why* the change is needed, *how to test it*, and *the risk* (what could break, how to roll back).
- **Green checks before asking**: tests, lint and type checks run in CI, so the reviewer spends time on behaviour.

### Worked example: a description that helps

\`\`\`markdown
## Why
Totals were rounded per line, so 3 x 0.335 showed 1.01 (#482).

## How to test
npm test -- --test-name-pattern=totals; or add three 0.335 items to a cart.

## Risk
Only order totals change. Revert this commit to roll back.
\`\`\`

Branch protection then enforces the rest: required approvals counted from each reviewer's **latest** review, no unresolved "changes requested", passing checks, and an up-to-date branch.

### Common mistakes

- A pushed fix that makes an old approval stale is still treated as approved.
- Review comments that judge the author instead of the code ("did you even test this?").
- One PR that mixes a refactor, a feature and a dependency bump.

## Now do it for real

${step('merge-conflict', 'Merge a branch and resolve the conflict')}, ${step('rebase-fixup', 'Rebase a branch and fold in a fixup')} and ${step('bisect', 'Find the commit that broke the tests with git bisect')} run these on real seeded repositories: a conflict whose "take theirs" resolution fails a test, a rebase with a real \`fixup!\` commit, and a bisect that ends in a revert.
`, [
  retrieve('engineering-practice/delivery/pr-description-evidence', quiz({
    slug: 'quiz-pr-description',
    prompt: 'Which pull request description gives a reviewer what they need?',
    options: [
      '"Fix per-line rounding (#482). Test: npm test -- totals. Risk: totals only."',
      '"Fixed the bug. Please review ASAP, it is blocking the release and should be quick to look at."',
      '"Changes: src/total.js, test/total.test.js, src/format.js, package.json, package-lock.json, README.md."',
      '"Refactor totals, bump express, add CSV export and fix rounding; see the individual commits for details."',
    ],
    answer: 0,
    hints: ['Look for why, how to test, and the risk.'],
    explanation: 'A good description states why the change exists, how to verify it and what could break. A list of files repeats what the diff shows, urgency is not context, and a PR that bundles four intents should be four PRs.',
    skills: ['version-control'],
  })),
  carry('git:collaboration/remotes-prs', 'quiz-fetch', {
    options: [
      'Only remote-tracking refs like origin/main (and new objects)',
      'Your current branch and working tree, merging in what is new on the remote',
      'The remote\'s branches, which it moves to match your local ones',
      'Nothing at all; it only prints a summary of what is new upstream',
    ],
  }),
  reoption(withOptions(carry('git:collaboration/remotes-prs', 'worked-rejected-push'), { 0: ['Yes, but only if x has a later commit date than c'], 2: ['Only after deleting origin/main locally'] }), {
    1: ['Your branch and origin/main have diverged (1 and 1 different commits)', 'Your branch is behind \'origin/main\' by 1 commit, and can be fast-forwarded', 'Your branch is up to date'],
  }),
  carry('git:collaboration/remotes-prs', 'spot-stale-approval'),
  carry('git:collaboration/remotes-prs', 'match-review-labels'),
  carry('git:collaboration/remotes-prs', 'review-comment-rewrite'),
  carry('git:practice-lab/parsons', 'parsons-rejected-push'),
  carry('git:practice-lab/matching', 'match-remote-commands'),
  carry('git:practice-lab/recall-deck', 'card-codeowners-order'),
  core(carry('git:collaboration/remotes-prs', 'pr-blockers')),
  explainBack({
    slug: 'explain-small-prs',
    title: 'Explain: why small pull requests with context',
    prompt: 'In 2–3 sentences, explain what makes a pull request quick and safe to review, and why that matters for a team.',
    solution: 'A good pull request is small, holds one intent, has green checks, and its description says why it is needed, how to test it and what the risk is. Review latency is usually the bottleneck of team delivery, and small described changes get read carefully and merged quickly, while big ones get skimmed and let bugs through.',
    rubric: [
      { id: 'small', label: 'Says the PR should be small and hold one intent.' },
      { id: 'context', label: 'Names the description contents: why, how to test, risk.' },
      { id: 'latency-why', label: 'Explains why: review time is the bottleneck, and large PRs get skimmed.' },
    ],
    hints: ['What does a reviewer need to know that the diff does not show?'],
    explanation: 'Every hour a PR waits blocks the next change. Making PRs easy to review is the highest-leverage habit a team can build.',
    skills: ['version-control'],
  }),
]);

export default module_('git-history', 'Merge, Rebase, Bisect and Review', [mergeAndConflicts, rebaseAndFixup, bisect, pullRequests]);
