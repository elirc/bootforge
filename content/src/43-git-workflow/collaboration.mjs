import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, writtenEx, code } from '../_lib.mjs';
import { drill, tested, dag } from './_kit.mjs';

const C = 'git-workflow/collaboration';

const FORK = dag([['a', []], ['b', ['a']], ['c', ['b']], ['d', ['c']], ['f1', ['b']], ['f2', ['f1']]]);

// ---------------------------------------------------------------- Lesson 1

const remotes = lesson('remotes-prs', 'Remotes, Pushes and Pull Requests', `
## Two repositories, one history

A **remote** such as \`origin\` is another copy of the repository. Your repository keeps **remote-tracking refs** like \`refs/remotes/origin/main\` that record where the remote's branches were the last time you talked to it.

- \`git fetch\` downloads new commits and updates the remote-tracking refs. It **never** changes your own branches or files.
- \`git pull\` is \`fetch\` followed by a merge (or a rebase with \`--rebase\`) of the upstream into your branch.
- \`git push\` sends your commits and asks the remote to move its branch. The remote accepts only a **fast-forward**: your new tip must contain its current tip. Otherwise it rejects the push, because accepting it would throw away someone else's commits.

### Worked example: a rejected push

\`\`\`
origin/main:  a <- b <- c          (a teammate pushed c)
your main:    a <- b <- x          (you committed x)
\`\`\`

1. \`git push\` is rejected: \`c\` is not reachable from \`x\`.
2. \`git fetch\` updates \`origin/main\` to \`c\`. Your branch is now *1 ahead, 1 behind*: diverged.
3. \`git rebase origin/main\` replays \`x\` as \`x'\` on top of \`c\`.
4. \`git push\` now succeeds, because \`x'\` contains \`c\`.

\`--force\` skips the fast-forward check and would have deleted \`c\` from the remote. \`--force-with-lease\` is the safer version: it only overwrites if the remote branch is still exactly where your remote-tracking ref says it was.

### Pull requests

A pull request (PR) asks to merge a branch, usually after **review** and **checks** (CI). Branch protection rules decide when a PR can merge: required approvals, passing checks, no unresolved "changes requested", and sometimes an approval from the **code owners** of the changed files. Many teams also dismiss approvals when new commits are pushed, so reviewers approve the code that actually merges.

Good review is a skill. Comment on the code, not the person. Say *why*, and label the weight of a comment (\`nit:\`, \`question:\`, \`blocking:\`). Authors keep PRs small and describe what changed, why, and how it was tested.

### Common mistakes

- Thinking \`fetch\` "did nothing" because your files did not change. It updated \`origin/*\`.
- Force-pushing a shared branch with plain \`--force\`.
- Counting a reviewer's old approval after they later requested changes. Only each reviewer's **latest** review counts.
`, [
  quiz({
    slug: 'quiz-fetch',
    prompt: 'What does `git fetch origin` change in your repository?',
    options: [
      'Only the remote-tracking refs such as origin/main (plus the downloaded objects)',
      'Your current branch and working tree, by merging the downloaded commits into them',
      'The remote\'s branches',
      'Nothing, it only prints what is new',
    ],
    answer: 0,
    hints: ['Fetch is always safe to run, even with uncommitted work.'],
    explanation: 'Fetch downloads commits and moves `refs/remotes/origin/*`. Your branches, index, and files stay untouched. Integrating the new commits is a separate merge or rebase, which is what `git pull` adds.',
  }),
  flashcard({
    slug: 'card-force-with-lease',
    front: 'How does `git push --force-with-lease` differ from `--force`?',
    back: 'It only overwrites the remote branch if the remote still points where your remote-tracking ref says. If someone pushed since your last fetch, it refuses instead of deleting their commits.',
    explanation: 'The lease is your last-known remote tip. A mismatch means there is work you have not seen.',
  }),
  stepsEx({
    slug: 'worked-rejected-push',
    title: 'From rejected push to success',
    prompt: 'origin/main is `a <- b <- c` (a teammate pushed `c`). Your main is `a <- b <- x`. Your remote-tracking ref still says origin/main is `b`.',
    steps: [
      { text: 'You run `git push`. The remote compares its tip `c` with your proposed tip `x`.',
        question: 'Is the push accepted?', options: ['No, c is not an ancestor of x, so it is not a fast-forward', 'Yes, x is newer'], answer: 0 },
      { text: 'Rejected: accepting would drop `c`. You run `git fetch`, which moves `origin/main` to `c` and leaves your main at `x`.',
        question: 'What does git status say now?', options: ['Your branch and origin/main have diverged (1 and 1 different commits)', 'Your branch is up to date', 'Your branch is behind origin/main by 1 commit, and can be fast-forwarded'], answer: 0 },
      { text: 'Each side has one commit the other lacks. You run `git rebase origin/main`, which replays `x` as `x\'` on top of `c`.',
        question: 'Will `git push` work now?', options: ['Yes, x\' contains c', 'No, it still needs --force'], answer: 0 },
      { text: 'The remote sees that `c` is an ancestor of `x\'`, so the push is a fast-forward and is accepted. No force was needed, and your teammate\'s commit is preserved.' },
    ],
    hints: ['A push must be a fast-forward of the remote branch.'],
    explanation: 'Remotes accept fast-forwards only. When a push is rejected, fetch, integrate the new commits (rebase or merge), and push again. That keeps everyone\'s commits.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'push-result', title: 'Will the remote accept this push?',
    prompt: [
      'Export `pushResult(commits, remoteTip, localTip, force)` returning:',
      '- `"new-branch"` if `remoteTip` is `null`;',
      '- `"up-to-date"` if `localTip === remoteTip`;',
      '- `"fast-forward"` if `remoteTip` is an ancestor of `localTip`;',
      '- otherwise `"forced"` when `force` is true, or `"rejected"`.',
    ].join('\n'),
    fn: 'pushResult', params: 'commits, remoteTip, localTip, force',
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
      export function pushResult(commits, remoteTip, localTip, force) {
        if (remoteTip === null) return 'new-branch';
        if (localTip === remoteTip) return 'up-to-date';
        if (reaches(commits, localTip, remoteTip)) return 'fast-forward';
        return force ? 'forced' : 'rejected';
      }`,
    cases: [
      [[FORK, 'b', 'd', false], 'fast-forward'],
      [[FORK, 'd', 'f2', false], 'rejected'],
      [[FORK, 'd', 'f2', true], 'forced'],
      [[FORK, 'd', 'c', false], 'rejected'],
      [[FORK, 'c', 'c', false], 'up-to-date'],
      [[FORK, null, 'f2', false], 'new-branch'],
    ],
    hints: ['The key question is whether the remote tip is reachable from your tip.', "Check the cases in the prompt's order: `null` remote, equal tips, then walk the ancestors of `localTip` looking for `remoteTip`. Only when it is not found does `force` decide between \"forced\" and \"rejected\"."],
    why: 'The remote protects its history by accepting only pushes that contain its current tip. The fourth case is a push of an *older* commit: it would move the branch backwards and drop `d`, so it is rejected too. Force overrides the check, which is exactly why it is dangerous.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'tracking-status', title: 'Say it like git status',
    prompt: [
      'Export `trackingStatus(upstream, ahead, behind)` returning git\'s message (use "commit" when the count is 1):',
      '- both 0: `Your branch is up to date with \'<upstream>\'.`',
      '- ahead only: `Your branch is ahead of \'<upstream>\' by <n> commits.`',
      '- behind only: `Your branch is behind \'<upstream>\' by <n> commits, and can be fast-forwarded.`',
      '- both: `Your branch and \'<upstream>\' have diverged,` then a newline, then `and have <ahead> and <behind> different commits each, respectively.`',
    ].join('\n'),
    fn: 'trackingStatus', params: 'upstream, ahead, behind',
    sol: code`
      const plural = (n) => n + (n === 1 ? ' commit' : ' commits');
      export function trackingStatus(upstream, ahead, behind) {
        const u = "'" + upstream + "'";
        if (ahead && behind) return 'Your branch and ' + u + ' have diverged,\\nand have ' + ahead + ' and ' + behind + ' different commits each, respectively.';
        if (ahead) return 'Your branch is ahead of ' + u + ' by ' + plural(ahead) + '.';
        if (behind) return 'Your branch is behind ' + u + ' by ' + plural(behind) + ', and can be fast-forwarded.';
        return 'Your branch is up to date with ' + u + '.';
      }`,
    cases: [
      [['origin/main', 0, 0], "Your branch is up to date with 'origin/main'."],
      [['origin/main', 2, 0], "Your branch is ahead of 'origin/main' by 2 commits."],
      [['origin/dev', 1, 0], "Your branch is ahead of 'origin/dev' by 1 commit."],
      [['origin/main', 0, 3], "Your branch is behind 'origin/main' by 3 commits, and can be fast-forwarded."],
      [['origin/main', 1, 2], "Your branch and 'origin/main' have diverged,\nand have 1 and 2 different commits each, respectively."],
    ],
    hints: ['Handle the diverged case first.', 'A small `plural(n)` helper keeps the wording right.'],
    why: 'These four messages map directly to what you should do next: nothing, push, pull (fast-forward), or integrate with a rebase or merge. Recognizing "diverged" on sight is how you avoid a surprise rejected push.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'fetch-refs', title: 'Simulate git fetch',
    prompt: [
      'Export `fetchRefs(localRefs, remoteHeads, remote, prune)`. `localRefs` holds full ref names (`refs/heads/*`, `refs/remotes/<remote>/*`, ...). `remoteHeads` maps the remote\'s branch names (like `"main"`) to commit ids.',
      'Return `{ refs, updated, pruned }`: set `refs/remotes/<remote>/<name>` for every remote branch; `updated` lists `"<remote>/<name>"` for refs that were new or changed. If `prune` is true, delete remote-tracking refs of this remote whose branch no longer exists and list them in `pruned`. Never touch other refs. Sort both lists.',
    ].join('\n'),
    fn: 'fetchRefs', params: 'localRefs, remoteHeads, remote, prune',
    sol: code`
      export function fetchRefs(localRefs, remoteHeads, remote, prune) {
        const prefix = 'refs/remotes/' + remote + '/';
        const refs = { ...localRefs };
        const updated = [];
        const pruned = [];
        for (const [name, id] of Object.entries(remoteHeads)) {
          if (refs[prefix + name] !== id) updated.push(remote + '/' + name);
          refs[prefix + name] = id;
        }
        if (prune) {
          for (const ref of Object.keys(refs)) {
            if (ref.startsWith(prefix) && !(ref.slice(prefix.length) in remoteHeads)) {
              delete refs[ref];
              pruned.push(remote + '/' + ref.slice(prefix.length));
            }
          }
        }
        return { refs, updated: updated.sort(), pruned: pruned.sort() };
      }`,
    cases: [
      [[{ 'refs/heads/main': 'x', 'refs/remotes/origin/main': 'b' }, { main: 'c' }, 'origin', false],
        { refs: { 'refs/heads/main': 'x', 'refs/remotes/origin/main': 'c' }, updated: ['origin/main'], pruned: [] }],
      [[{ 'refs/remotes/origin/main': 'c', 'refs/remotes/origin/old': 'o' }, { main: 'c', search: 's' }, 'origin', true],
        { refs: { 'refs/remotes/origin/main': 'c', 'refs/remotes/origin/search': 's' }, updated: ['origin/search'], pruned: ['origin/old'] }],
      [[{ 'refs/remotes/origin/old': 'o', 'refs/remotes/upstream/old': 'u' }, {}, 'origin', true],
        { refs: { 'refs/remotes/upstream/old': 'u' }, updated: [], pruned: ['origin/old'] }],
      [[{ 'refs/remotes/origin/old': 'o' }, {}, 'origin', false],
        { refs: { 'refs/remotes/origin/old': 'o' }, updated: [], pruned: [] }],
    ],
    hints: ['Only refs under `refs/remotes/<remote>/` are yours to change.', 'Compare before assigning to know whether a ref was updated.'],
    why: 'Fetch only moves remote-tracking refs, which is why your local `main` stays at `x` in the first case. Without `--prune`, deleted remote branches linger as stale `origin/*` refs forever. Pruning is scoped to one remote, so `upstream/old` survives.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'code-owners', title: 'Who owns this file?',
    prompt: [
      'Export `codeOwners(rules, path)`. `rules` is a CODEOWNERS list `[{ pattern, owners }]`. The **last** matching rule wins; return its owners, or `[]` if none match. Patterns:',
      '- `"*"` matches every path;',
      '- `"*.ext"` matches a file whose name ends with `.ext`, in any folder;',
      '- a pattern ending in `/` matches everything inside that folder (a leading `/` means the repository root; without it the folder may be at any depth);',
      '- anything else must equal the path exactly (ignoring a leading `/`).',
    ].join('\n'),
    fn: 'codeOwners', params: 'rules, path',
    sol: code`
      function matches(pattern, path) {
        if (pattern === '*') return true;
        if (pattern.startsWith('*.')) return path.endsWith(pattern.slice(1));
        if (pattern.endsWith('/')) {
          if (pattern.startsWith('/')) return path.startsWith(pattern.slice(1));
          return path.startsWith(pattern) || path.includes('/' + pattern);
        }
        return path === pattern.replace(/^\\//, '');
      }
      export function codeOwners(rules, path) {
        let owners = [];
        for (const rule of rules) if (matches(rule.pattern, path)) owners = rule.owners;
        return owners;
      }`,
    cases: [
      [[[{ pattern: '*', owners: ['@team'] }, { pattern: '*.sql', owners: ['@dba'] }], 'db/migrations/001.sql'], ['@dba']],
      [[[{ pattern: '*.sql', owners: ['@dba'] }, { pattern: '*', owners: ['@team'] }], 'db/migrations/001.sql'], ['@team']],
      [[[{ pattern: '/docs/', owners: ['@writers'] }], 'docs/intro.md'], ['@writers']],
      [[[{ pattern: '/docs/', owners: ['@writers'] }], 'src/docs/intro.md'], []],
      [[[{ pattern: 'api/', owners: ['@api'] }], 'services/api/routes.js'], ['@api']],
      [[[{ pattern: '/package.json', owners: ['@leads', '@ops'] }], 'package.json'], ['@leads', '@ops']],
      [[[{ pattern: '*.js', owners: ['@js'] }], 'README.md'], []],
    ],
    hints: ['Write a `matches(pattern, path)` helper with one branch per pattern kind.', 'Loop over every rule and remember the owners of the last match.'],
    why: 'CODEOWNERS is read top to bottom and the last match wins, so specific rules go **below** general ones. The second case shows the classic mistake: a catch-all `*` placed last overrides everything above it. Anchoring with a leading `/` is what separates the root `docs/` folder from `src/docs/`.',
    skills: ['version-control'],
  }),
  writtenEx({
    slug: 'review-comment-rewrite', title: 'Rewrite a review comment', difficulty: 2,
    prompt: [
      'You are reviewing a PR that adds a `retry(fn)` helper. The loop retries forever when `fn` keeps failing. A colleague drafted this comment:',
      '',
      '> This is wrong. Why would you write an infinite loop? Did you even test this?',
      '',
      'Rewrite it as a review comment that the author can act on. Then add one short `nit:` comment about the variable name `x` used for the attempt counter.',
    ].join('\n'),
    starter: 'Comment on the retry loop:\n\nnit comment:\n',
    solution: [
      'Comment on the retry loop:',
      '',
      'blocking: If `fn` keeps failing, this loop never exits, so a dead dependency would hang the request forever. Could we cap the attempts (for example `maxAttempts = 3`) and rethrow the last error once they are used up? A test where `fn` always throws would cover this; it currently would not finish. Happy to pair on it if useful.',
      '',
      'nit comment:',
      '',
      'nit: `x` could be `attempt`, which would make the cap check read naturally (`attempt < maxAttempts`). Non-blocking.',
    ].join('\n'),
    rubric: [
      { id: 'about-code', label: 'Talks about the code and its behavior, not the author (no "you didn\'t", "did you even").' },
      { id: 'concrete-impact', label: 'States the concrete failure: the loop never exits when fn keeps failing, and what that causes.' },
      { id: 'suggests-fix', label: 'Suggests a specific fix, such as a maximum number of attempts and rethrowing the last error.' },
      { id: 'labels-weight', label: 'Labels the weight of each comment: the loop issue as blocking, the naming comment as a non-blocking nit.' },
      { id: 'testable', label: 'Mentions a test or check that would demonstrate the problem or the fix.' },
    ],
    hints: ['Describe the behavior and its consequence, then propose a fix.', 'Label each comment so the author knows what must change before merging.'],
    explanation: 'A useful review comment names the problem in the code, explains its impact, and proposes a way forward, so the author can act without guessing. Labels like `blocking:` and `nit:` separate must-fix issues from preferences, which keeps reviews fast and friendly. Questions and offers to help invite discussion instead of defensiveness.',
    format: 'pr-review',
    skills: ['version-control'],
  }),
  drill({
    slug: 'force-with-lease', title: 'Force push with a lease',
    prompt: [
      'Export `leasePush(commits, remoteTip, expected, newTip)` simulating `git push --force-with-lease`. `expected` is where your remote-tracking ref says the remote branch is. Return:',
      '- `"fast-forward"` if `remoteTip` is an ancestor of `newTip` (no force needed);',
      '- otherwise `"forced"` if `remoteTip === expected` (nobody pushed since you last fetched);',
      '- otherwise `"stale-lease"` (the remote moved; the push is refused).',
    ].join('\n'),
    fn: 'leasePush', params: 'commits, remoteTip, expected, newTip',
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
      export function leasePush(commits, remoteTip, expected, newTip) {
        if (reaches(commits, newTip, remoteTip)) return 'fast-forward';
        return remoteTip === expected ? 'forced' : 'stale-lease';
      }`,
    cases: [
      [[FORK, 'd', 'd', 'f2'], 'forced'],
      [[FORK, 'd', 'c', 'f2'], 'stale-lease'],
      [[FORK, 'c', 'b', 'd'], 'fast-forward'],
      [[FORK, 'f1', 'f1', 'd'], 'forced'],
    ],
    hints: ['Check the fast-forward case first, then compare the remote tip with your lease.'],
    why: 'The lease turns "overwrite whatever is there" into "overwrite only what I have seen". In the second case a teammate pushed `d` after your last fetch (you still think the tip is `c`), so the push is refused and their commit survives. A plain `--force` would have deleted it.',
    skills: ['version-control'],
  }),
  parsonsEx({
    slug: 'parsons-push-result', title: 'Decide a push result',
    prompt: 'Arrange the lines into `pushResult(reaches, remoteTip, localTip, force)`, where `reaches(from, target)` reports whether `target` is an ancestor of `from`.',
    lines: [
      'function pushResult(reaches, remoteTip, localTip, force) {',
      "  if (remoteTip === null) return 'new-branch';",
      "  if (localTip === remoteTip) return 'up-to-date';",
      "  if (reaches(localTip, remoteTip)) return 'fast-forward';",
      "  return force ? 'forced' : 'rejected';",
      '}',
    ],
    distractors: ["  if (reaches(remoteTip, localTip)) return 'fast-forward';"],
    hints: ['A fast-forward means your tip already contains the remote tip.'],
    explanation: 'The remote must be an ancestor of what you push, so the reachability check starts from your tip. The distractor checks the opposite direction, which would accept a push that moves the branch backwards.',
  }),
  spotEx({
    slug: 'spot-stale-approval', title: 'Two approvals from one approver',
    prompt: 'Bo approved a PR and later requested changes. Ana approved. With `required = 2`, `hasEnoughApprovals` returns `true`, even though only one reviewer approves right now. Click the buggy line.',
    code: code`
      function hasEnoughApprovals(pr, required) {
        const latest = {};
        for (const r of pr.reviews) latest[r.user] = r.state;
        const approvals = pr.reviews.filter((r) => r.state === 'approved').length;
        return approvals >= required;
      }`,
    bugLines: [4],
    hints: ['Lines 2 and 3 build each reviewer\'s latest state. Does line 4 use it?'],
    explanation: 'Line 4 counts approvals across every review ever submitted, so Bo\'s old approval still counts after he requested changes. It should count over the latest state per reviewer: `Object.values(latest).filter((s) => s === "approved").length`. Lines 2 and 3 are correct; their result is simply never used.',
    skills: ['debugging', 'version-control'],
  }),
  matchEx({
    slug: 'match-review-labels', title: 'Review comment labels',
    prompt: 'Match each comment label with how the author should treat it.',
    pairs: [
      ['`blocking:`', 'Must be addressed before the PR merges'],
      ['`nit:`', 'A small preference the author may skip'],
      ['`question:`', 'The reviewer wants to understand, not demanding a change'],
      ['`suggestion:`', 'An optional alternative the author can adopt'],
      ['`praise:`', 'Something done well that should be kept'],
    ],
    hints: ['Labels tell the author how much weight a comment carries.'],
    explanation: 'Labeling comments removes guesswork. Authors fix blocking items, consider suggestions, answer questions, and are free to skip nits. Pointing out what is good is part of review too.',
  }),
  fillEx({
    slug: 'fill-remote-commands', title: 'Remote commands',
    prompt: 'Fill in the commands described by the comments.',
    template: '# push a new branch and set its upstream\ngit push ___ origin feature\n# update remote-tracking refs and delete stale ones\ngit fetch --___\n# fetch and replay your commits on top of the upstream\ngit pull --___',
    blanks: [['-u', '--set-upstream'], ['prune'], ['rebase']],
    hints: ['After the first push with the upstream flag, plain `git push` and `git status` know where to compare.'],
    explanation: '`-u` records `origin/feature` as the upstream, so later pushes, pulls, and ahead/behind counts work without arguments. `--prune` removes `origin/*` refs whose branches were deleted. `pull --rebase` integrates by rebasing instead of creating a merge commit.',
  }),
  tested({
    slug: 'can-merge', title: 'Challenge: branch protection', difficulty: 3,
    prompt: [
      'Export `canMerge(pr, rules)` returning `{ ok, reasons }`. `pr` is `{ author, files, lastPushAt, checks, reviews, requiredApprovals }` where `checks` maps names to `"success" | "failure" | "pending"` and `reviews` is a chronological list of `{ user, state, at }` (`state` is `"approved"`, `"changes_requested"`, or `"commented"`). `rules` is a CODEOWNERS list (same matching as `codeOwners`).',
      'Use each reviewer\'s **latest** non-comment review, ignoring the author\'s own. An approval with `at < lastPushAt` is stale and does not count. Collect reasons in this order:',
      '1. `"checks"` if any check is not `"success"`;',
      '2. `"changes-requested"` if any latest review requests changes;',
      '3. `"approvals"` if fresh approvals are fewer than `requiredApprovals`;',
      '4. `"owner:<path>"` for each file (in `pr.files` order) that has owners but no fresh approval from one of them.',
      '`ok` is true when there are no reasons.',
    ].join('\n'),
    fn: 'canMerge', params: 'pr, rules',
    sol: code`
      function matches(pattern, path) {
        if (pattern === '*') return true;
        if (pattern.startsWith('*.')) return path.endsWith(pattern.slice(1));
        if (pattern.endsWith('/')) {
          if (pattern.startsWith('/')) return path.startsWith(pattern.slice(1));
          return path.startsWith(pattern) || path.includes('/' + pattern);
        }
        return path === pattern.replace(/^\\//, '');
      }
      function owners(rules, path) {
        let out = [];
        for (const r of rules) if (matches(r.pattern, path)) out = r.owners;
        return out;
      }
      export function canMerge(pr, rules) {
        const latest = {};
        for (const r of pr.reviews) {
          if (r.user === pr.author || r.state === 'commented') continue;
          latest[r.user] = r;
        }
        const reviews = Object.values(latest);
        const fresh = new Set(reviews.filter((r) => r.state === 'approved' && r.at >= pr.lastPushAt).map((r) => r.user));
        const reasons = [];
        if (Object.values(pr.checks).some((s) => s !== 'success')) reasons.push('checks');
        if (reviews.some((r) => r.state === 'changes_requested')) reasons.push('changes-requested');
        if (fresh.size < pr.requiredApprovals) reasons.push('approvals');
        for (const f of pr.files) {
          const o = owners(rules, f);
          if (o.length && !o.some((u) => fresh.has(u))) reasons.push('owner:' + f);
        }
        return { ok: reasons.length === 0, reasons };
      }`,
    pre: `const RULES = [{ pattern: '*', owners: ['ana', 'bo'] }, { pattern: '*.sql', owners: ['dba'] }];
const base = () => ({ author: 'cy', files: ['src/app.js'], lastPushAt: 10, checks: { test: 'success', lint: 'success' }, requiredApprovals: 1,
  reviews: [{ user: 'ana', state: 'approved', at: 12 }] });`,
    tests: [
      ['a fresh owner approval with green checks can merge', `assert.deepStrictEqual(mod.canMerge(base(), RULES), { ok: true, reasons: [] });`],
      ['failing or pending checks block', `const pr = base(); pr.checks.test = 'pending';
assert.deepStrictEqual(mod.canMerge(pr, RULES).reasons, ['checks']);`],
      ['only the latest review per reviewer counts; comments do not reset it', `const pr = base(); pr.reviews = [
  { user: 'ana', state: 'approved', at: 11 }, { user: 'ana', state: 'changes_requested', at: 12 }, { user: 'ana', state: 'commented', at: 13 },
];
assert.deepStrictEqual(mod.canMerge(pr, RULES).reasons, ['changes-requested', 'approvals', 'owner:src/app.js']);`],
      ['approvals before the last push are stale', `const pr = base(); pr.lastPushAt = 20;
assert.deepStrictEqual(mod.canMerge(pr, RULES).reasons, ['approvals', 'owner:src/app.js']);`],
      ['the author cannot approve their own PR', `const pr = base(); pr.reviews = [{ user: 'cy', state: 'approved', at: 15 }];
assert.equal(mod.canMerge(pr, RULES).ok, false);`],
      ['each owned file needs one of its owners', `const pr = base(); pr.files = ['src/app.js', 'db/001.sql']; pr.requiredApprovals = 2;
pr.reviews = [{ user: 'ana', state: 'approved', at: 12 }, { user: 'eve', state: 'approved', at: 12 }];
assert.deepStrictEqual(mod.canMerge(pr, RULES).reasons, ['owner:db/001.sql']);
pr.reviews.push({ user: 'dba', state: 'approved', at: 13 });
assert.deepStrictEqual(mod.canMerge(pr, RULES), { ok: true, reasons: [] });`],
    ],
    hints: [
      'Build a map of each reviewer\'s latest approving or blocking review, skipping comments and the author.',
      'Turn fresh approvals into a `Set` of users; it answers both the count and the owner checks.',
      'Reuse the CODEOWNERS matcher from the previous exercise for each changed file.',
    ],
    why: 'Branch protection combines several independent gates, and each one is a small, testable rule. Taking only the latest real review per person prevents an old approval from outliving a later "changes requested", and dismissing stale approvals means reviewers approved the code that will actually merge. Code-owner checks route risky files, such as SQL migrations, to the people who know them.',
    skills: ['version-control', 'authorization'],
  }),
  drill({
    slug: 'pr-blockers', title: 'List what blocks a PR',
    prompt: [
      'Export `prBlockers(pr)`. `pr` is `{ draft, mergeable, checks, reviews, requiredApprovals }`: `checks` is an array of `"success" | "failure" | "pending"`, and `reviews` is a chronological list of `{ user, state }`. Return blockers in this order:',
      '`"draft"` if it is a draft; `"conflicts"` if `mergeable` is false; `"checks-failing"` if any check failed, else `"checks-pending"` if any is pending; `"changes-requested"` if any reviewer\'s latest review requests changes; `"needs-approval"` if fewer reviewers\' latest reviews are approvals than required. Ignore `"commented"` reviews.',
    ].join('\n'),
    fn: 'prBlockers', params: 'pr',
    sol: code`
      export function prBlockers(pr) {
        const out = [];
        if (pr.draft) out.push('draft');
        if (!pr.mergeable) out.push('conflicts');
        if (pr.checks.includes('failure')) out.push('checks-failing');
        else if (pr.checks.includes('pending')) out.push('checks-pending');
        const latest = {};
        for (const r of pr.reviews) if (r.state !== 'commented') latest[r.user] = r.state;
        const states = Object.values(latest);
        if (states.includes('changes_requested')) out.push('changes-requested');
        if (states.filter((s) => s === 'approved').length < pr.requiredApprovals) out.push('needs-approval');
        return out;
      }`,
    cases: [
      [[{ draft: false, mergeable: true, checks: ['success'], reviews: [{ user: 'ana', state: 'approved' }], requiredApprovals: 1 }], []],
      [[{ draft: true, mergeable: false, checks: ['success', 'failure', 'pending'], reviews: [], requiredApprovals: 1 }], ['draft', 'conflicts', 'checks-failing', 'needs-approval']],
      [[{ draft: false, mergeable: true, checks: ['pending'], reviews: [{ user: 'bo', state: 'approved' }, { user: 'bo', state: 'changes_requested' }], requiredApprovals: 1 }], ['checks-pending', 'changes-requested', 'needs-approval']],
      [[{ draft: false, mergeable: true, checks: [], reviews: [{ user: 'bo', state: 'approved' }, { user: 'bo', state: 'approved' }], requiredApprovals: 2 }], ['needs-approval']],
      [[{ draft: false, mergeable: true, checks: ['success'], reviews: [{ user: 'bo', state: 'changes_requested' }, { user: 'bo', state: 'approved' }, { user: 'bo', state: 'commented' }], requiredApprovals: 1 }], []],
    ],
    hints: ['Keep a map from user to their latest non-comment state.', 'Count approvals over that map, not over the raw review list.'],
    why: 'A merge button needs a clear list of what is still missing. Counting one vote per reviewer stops a person who approved twice from satisfying a two-approval rule (the fourth case), and latest-state semantics let a reviewer lift their own "changes requested" by approving later.',
    skills: ['version-control'],
    reviewOf: `${C}/remotes-prs/can-merge`,
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const messages = lesson('commit-messages', 'Commit Messages and Changelogs', `
## Messages are for future readers

\`git log\`, \`git blame\`, and code review all show commit messages. A good message lets someone months later understand **what** changed and **why** without reading the diff.

The common shape:

\`\`\`
Add retry limit to payment client

Payments hung for minutes when the provider was down, because the
client retried forever. Cap retries at 3 with exponential backoff and
surface the last error to the caller.

Refs: #482
\`\`\`

- A **subject** line, short (about 50 characters, at most 72), in the imperative mood ("Add", not "Added"), with no trailing period.
- A **blank line**.
- A **body** wrapped at 72 characters, explaining why.
- Optional **footers** like \`Refs: #482\` or \`Co-authored-by:\`.

### Conventional Commits

Many teams use the Conventional Commits format so tools can read messages:

\`\`\`
<type>(<optional scope>)<optional !>: <description>
\`\`\`

Types include \`feat\` (a new feature), \`fix\` (a bug fix), \`docs\`, \`refactor\`, \`perf\`, \`test\`, and \`chore\`. A \`!\` after the type, or a footer starting with \`BREAKING CHANGE:\`, marks a breaking change.

### Worked example: from messages to a version

The last release was \`1.4.2\`. Since then:

\`\`\`
fix(api): handle empty search query
feat(search): add fuzzy matching
docs: explain search options
\`\`\`

1. \`fix\` alone would mean a **patch** bump.
2. \`feat\` means a **minor** bump, which outranks a patch.
3. Nothing is breaking, so no major bump.
4. The next version is \`1.5.0\`. Minor bumps reset the patch number.

With a \`feat!:\` anywhere, it would have been \`2.0.0\`.

### Common mistakes

- Subjects like "fix", "wip", or "changes". They say nothing in \`git log --oneline\`.
- Writing what the diff already shows ("change x to 3") instead of why.
- Forgetting the blank line after the subject. Many tools then treat the whole paragraph as the subject.
`, [
  quiz({
    slug: 'quiz-good-subject',
    prompt: 'Which commit subject follows the usual conventions best?',
    options: [
      'Add retry limit to payment client',
      'added a retry limit to the payment client because it hangs.',
      'fix',
      'Changes to payment client, retry stuff, misc cleanup and some tests',
    ],
    answer: 0,
    hints: ['Short, imperative, no trailing period, one topic.'],
    explanation: 'The first subject is short, starts with an imperative verb, has no period, and covers one change. The reason belongs in the body. "fix" says nothing, and the last one mixes several unrelated changes that should be separate commits.',
  }),
  flashcard({
    slug: 'card-conventional-format',
    front: 'What is the Conventional Commits header format, and how is a breaking change marked?',
    back: '`type(scope): description`, for example `fix(api): handle empty query`. A breaking change adds `!` before the colon (`feat!:`) or a `BREAKING CHANGE:` footer.',
    explanation: 'The machine-readable header lets tools pick the next version number and build a changelog.',
  }),
  stepsEx({
    slug: 'worked-parse-header',
    title: 'Reading a conventional header',
    prompt: 'Parse the header `feat(api)!: drop v1 endpoints` with the regex `/^(\\w+)(?:\\(([^)]+)\\))?(!)?: (.+)$/`.',
    steps: [
      { text: 'Group 1, `(\\w+)`, matches word characters from the start: `feat`. That is the type.',
        question: 'What does group 2, inside the optional parentheses, capture?', options: ['api', '(api)', 'Nothing'], answer: 0 },
      { text: 'The outer `(?:\\( ... \\))?` matches the literal parentheses without capturing them, and group 2 captures what is inside: `api`, the scope.',
        question: 'What does group 3 capture?', options: ['"!", marking a breaking change', 'The colon', 'undefined'], answer: 0 },
      { text: 'Group 3 is the optional `!`, present here, so this commit is breaking. Then `: ` (colon and space) must follow.',
        question: 'What does this commit mean for the next version after 1.4.2?', options: ['2.0.0', '1.5.0', '1.4.3'], answer: 0 },
      { text: 'Group 4 is the description, `drop v1 endpoints`. A breaking change forces a **major** bump, so `1.4.2` becomes `2.0.0`, even though the type is only `feat`.' },
    ],
    hints: ['`(?:...)` groups without capturing.'],
    explanation: 'A single regex splits the header into type, optional scope, optional breaking marker, and description. Because each part is optional or fixed in position, tools can parse thousands of messages reliably.',
    skills: ['version-control', 'regex-basics'],
  }),
  drill({
    slug: 'lint-message', title: 'Lint a commit message',
    prompt: [
      'Export `lintMessage(message)` returning a list of problems, in this order (each at most once):',
      '- `"empty-subject"` if the first line is blank;',
      '- `"subject-too-long"` if the first line is longer than 72 characters;',
      '- `"subject-period"` if the first line ends with `.`;',
      '- `"no-blank-line"` if there is a second line and it is not empty;',
      '- `"body-line-too-long"` if any line after the first is longer than 72 characters.',
    ].join('\n'),
    fn: 'lintMessage', params: 'message',
    sol: code`
      export function lintMessage(message) {
        const lines = message.split('\\n');
        const subject = lines[0];
        const out = [];
        if (subject.trim() === '') out.push('empty-subject');
        if (subject.length > 72) out.push('subject-too-long');
        if (subject.endsWith('.')) out.push('subject-period');
        if (lines.length > 1 && lines[1] !== '') out.push('no-blank-line');
        if (lines.slice(1).some((l) => l.length > 72)) out.push('body-line-too-long');
        return out;
      }`,
    cases: [
      [['Add retry limit to payment client\n\nPayments hung when the provider was down.'], []],
      [['Fixed the bug.'], ['subject-period']],
      [['Add retry limit\nPayments hung when the provider was down.'], ['no-blank-line']],
      [['x'.repeat(73)], ['subject-too-long']],
      [['\n\nbody'], ['empty-subject']],
      [['Update docs\n\n' + 'word '.repeat(16)], ['body-line-too-long']],
    ],
    hints: ['Split into lines once and check each rule in order.', "`lines = message.split('\\n')`. The subject rules look at `lines[0]` (blank means `trim() === ''`); \"no-blank-line\" only applies when `lines.length > 1`; the body rule checks `lines.slice(1)` and is reported once."],
    why: 'These rules exist because tools display messages in narrow places: `--oneline` logs, email subjects, PR titles. A missing blank line merges the body into the subject in many of them. Checks like this usually run in a `commit-msg` hook or in CI.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'parse-conventional', title: 'Parse a conventional commit',
    prompt: [
      'Export `parseConventional(message)`. Parse the first line with the pattern `type(scope)!: description` (scope and `!` optional). Return `null` if it does not match. Otherwise return `{ type, scope, breaking, description }`, where `scope` is `null` when absent, and `breaking` is true if `!` is present **or** any later line starts with `BREAKING CHANGE:`.',
    ].join('\n'),
    fn: 'parseConventional', params: 'message',
    sol: code`
      export function parseConventional(message) {
        const [header, ...rest] = message.split('\\n');
        const m = header.match(/^(\\w+)(?:\\(([^)]+)\\))?(!)?: (.+)$/);
        if (!m) return null;
        const breaking = Boolean(m[3]) || rest.some((l) => l.startsWith('BREAKING CHANGE:'));
        return { type: m[1], scope: m[2] ?? null, breaking, description: m[4] };
      }`,
    cases: [
      [['fix(api): handle empty search query'], { type: 'fix', scope: 'api', breaking: false, description: 'handle empty search query' }],
      [['feat!: drop Node 16 support'], { type: 'feat', scope: null, breaking: true, description: 'drop Node 16 support' }],
      [['feat(auth): add SSO\n\nBREAKING CHANGE: sessions now expire after 8 hours'], { type: 'feat', scope: 'auth', breaking: true, description: 'add SSO' }],
      [['docs: explain search options'], { type: 'docs', scope: null, breaking: false, description: 'explain search options' }],
      [['Add retry limit'], null],
      [['fix:missing space'], null],
    ],
    hints: ['Use `/^(\\w+)(?:\\(([^)]+)\\))?(!)?: (.+)$/` on the first line.', 'Check the remaining lines for the footer.'],
    why: 'The header carries type, scope, and the `!` marker, and the footer is a second way to mark a breaking change, often used to explain the migration. Rejecting `fix:missing space` keeps the format strict enough for tools to trust it.',
    skills: ['version-control', 'regex-basics'],
  }),
  drill({
    slug: 'bump-for', title: 'Which version bump?',
    prompt: 'Export `bumpFor(messages)` returning `"major"` if any message is a breaking conventional commit, else `"minor"` if any has type `feat`, else `"patch"` if any has type `fix` or `perf`, else `"none"`. Messages that are not conventional commits are ignored. (A breaking change is a `!` before the colon or a `BREAKING CHANGE:` footer line.)',
    fn: 'bumpFor', params: 'messages',
    sol: code`
      export function bumpFor(messages) {
        let level = 0;
        for (const msg of messages) {
          const [header, ...rest] = msg.split('\\n');
          const m = header.match(/^(\\w+)(?:\\(([^)]+)\\))?(!)?: (.+)$/);
          if (!m) continue;
          if (m[3] || rest.some((l) => l.startsWith('BREAKING CHANGE:'))) level = Math.max(level, 3);
          else if (m[1] === 'feat') level = Math.max(level, 2);
          else if (m[1] === 'fix' || m[1] === 'perf') level = Math.max(level, 1);
        }
        return ['none', 'patch', 'minor', 'major'][level];
      }`,
    cases: [
      [[['fix(api): handle empty query', 'feat(search): add fuzzy matching', 'docs: explain options']], 'minor'],
      [[['fix: a', 'perf: b']], 'patch'],
      [[['docs: a', 'chore: b', 'Merge branch main']], 'none'],
      [[['fix: a', 'refactor!: rename config keys']], 'major'],
      [[['feat: x\n\nBREAKING CHANGE: old flag removed']], 'major'],
      [[[]], 'none'],
    ],
    hints: ['Track the highest level seen as a number from 0 to 3.', "Parse the first line with a regex such as `/^(\\w+)(\\([^)]*\\))?(!)?: /`. Skip messages that do not match. `!` or a `BREAKING CHANGE:` line gives 3, `feat` 2, `fix` or `perf` 1; map the maximum back to a name."],
    why: 'Semantic versioning tells users what to expect: patch for fixes, minor for new features, major for breaking changes. The highest level wins, so one breaking `refactor!` makes the whole release major, whatever its type.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'next-version', title: 'Compute the next version',
    prompt: 'Export `nextVersion(version, messages)`. `version` is `"MAJOR.MINOR.PATCH"`. Apply the bump implied by the messages (rules from `bumpFor`): major resets minor and patch to 0, minor resets patch to 0, patch increments patch, and none returns the version unchanged.',
    fn: 'nextVersion', params: 'version, messages',
    sol: code`
      export function nextVersion(version, messages) {
        let level = 0;
        for (const msg of messages) {
          const [header, ...rest] = msg.split('\\n');
          const m = header.match(/^(\\w+)(?:\\(([^)]+)\\))?(!)?: (.+)$/);
          if (!m) continue;
          if (m[3] || rest.some((l) => l.startsWith('BREAKING CHANGE:'))) level = Math.max(level, 3);
          else if (m[1] === 'feat') level = Math.max(level, 2);
          else if (m[1] === 'fix' || m[1] === 'perf') level = Math.max(level, 1);
        }
        const [maj, min, pat] = version.split('.').map(Number);
        if (level === 3) return maj + 1 + '.0.0';
        if (level === 2) return maj + '.' + (min + 1) + '.0';
        if (level === 1) return maj + '.' + min + '.' + (pat + 1);
        return version;
      }`,
    cases: [
      [['1.4.2', ['fix(api): handle empty query', 'feat(search): add fuzzy matching']], '1.5.0'],
      [['1.4.2', ['fix: typo in error message']], '1.4.3'],
      [['1.4.2', ['feat!: drop v1 endpoints']], '2.0.0'],
      [['1.9.9', ['feat: one more']], '1.10.0'],
      [['0.3.1', ['docs: readme']], '0.3.1'],
    ],
    hints: ['Split the version and convert each part to a number before adding.', "Reuse `bumpFor(messages)`. Major returns `(major + 1) + '.0.0'`, minor `major + '.' + (minor + 1) + '.0'`, patch increments the last part, and \"none\" returns `version` unchanged."],
    why: 'Version parts are numbers, not strings: `1.9.9` plus a feature is `1.10.0`, which string tricks get wrong. Resetting the lower parts tells users that a new minor version starts with no patches.',
    skills: ['version-control'],
    reviewOf: `${C}/commit-messages/changelog`,
  }),
  drill({
    slug: 'parse-trailers', title: 'Read commit trailers',
    prompt: [
      'Footers such as `Refs: #482` or `Co-authored-by: Ana <ana@example.com>` are called *trailers*. Export `parseTrailers(message)` returning `[{ key, value }]`.',
      '- Split the message into paragraphs on blank lines (`"\\n\\n"`). Trailers can only be in the **last** paragraph, and never in the first (the subject).',
      '- Every line of that paragraph must look like `Key: value`, where the key is letters and hyphens, or is `BREAKING CHANGE`. If any line does not, there are no trailers: return `[]`.',
    ].join('\n'),
    fn: 'parseTrailers', params: 'message',
    sol: code`
      export function parseTrailers(message) {
        const paragraphs = message.trim().split('\\n\\n');
        if (paragraphs.length < 2) return [];
        const out = [];
        for (const line of paragraphs[paragraphs.length - 1].split('\\n')) {
          const m = line.match(/^([A-Za-z-]+|BREAKING CHANGE): (.+)$/);
          if (!m) return [];
          out.push({ key: m[1], value: m[2] });
        }
        return out;
      }`,
    cases: [
      [['Add retry limit\n\nPayments hung when the provider was down.\n\nRefs: #482\nCo-authored-by: Ana <ana@example.com>'],
        [{ key: 'Refs', value: '#482' }, { key: 'Co-authored-by', value: 'Ana <ana@example.com>' }]],
      [['feat(auth): add SSO\n\nBREAKING CHANGE: sessions expire after 8 hours'], [{ key: 'BREAKING CHANGE', value: 'sessions expire after 8 hours' }]],
      [['Fix: handle empty query'], []],
      [['Update docs\n\nNote: this is prose,\nnot a trailer block.'], []],
    ],
    hints: ['Look only at the last paragraph, and only when there are at least two.', 'Return `[]` the moment a line fails the pattern.'],
    why: 'Trailers are machine-readable metadata, so the rules are strict: they live in the final paragraph and every line must fit the format. That is why `Fix: handle empty query` on its own is a subject, not a trailer, and why a prose paragraph that happens to contain a colon is ignored. GitHub reads `Co-authored-by` trailers to credit pair programmers.',
    skills: ['version-control', 'regex-basics'],
  }),
  parsonsEx({
    slug: 'parsons-bump-level', title: 'Pick the highest bump',
    prompt: 'Arrange the lines into `bumpLevel(commits)`, where each commit is already parsed as `{ type, breaking }`.',
    lines: [
      'function bumpLevel(commits) {',
      '  let level = 0;',
      '  for (const c of commits) {',
      '    if (c.breaking) level = Math.max(level, 3);',
      "    else if (c.type === 'feat') level = Math.max(level, 2);",
      "    else if (c.type === 'fix') level = Math.max(level, 1);",
      '  }',
      "  return ['none', 'patch', 'minor', 'major'][level];",
      '}',
    ],
    distractors: ["    else if (c.type === 'feat') level = 2;"],
    hints: ['A later `feat` must not lower a level already set by a breaking change.'],
    explanation: 'Checking `breaking` first ensures a breaking `feat!` counts as major. `Math.max` keeps the highest level seen so far. The distractor assigns 2 directly, so a feat after a breaking change would downgrade the release to minor.',
  }),
  spotEx({
    slug: 'spot-breaking-regex', title: 'Breaking changes never detected',
    prompt: '`isBreaking("feat!: drop v1 endpoints")` returns `false`, and the header does not even parse. Click the buggy line.',
    code: code`
      function isBreaking(message) {
        const [header, ...rest] = message.split('\\n');
        const m = header.match(/^(\\w+)(?:\\(([^)]+)\\))?: (.+)$/);
        if (!m) return false;
        return rest.some((l) => l.startsWith('BREAKING CHANGE:'));
      }`,
    bugLines: [3, 5],
    hints: ['Where could a `!` match in the regex on line 3?', 'Even with a working regex, which line ignores the header marker?'],
    explanation: 'Line 3 has no `(!)?` group, so a header like `feat!:` does not match at all. Line 5 only checks the footer, so even a fixed regex would never report the `!` marker. Both must change: add `(!)?` before the colon, and return `Boolean(m[3]) || <footer check>`.',
    skills: ['debugging', 'regex-basics'],
  }),
  matchEx({
    slug: 'match-commit-types', title: 'Conventional commit types',
    prompt: 'Match each type with the change it describes.',
    pairs: [
      ['`feat`', 'A new capability for users'],
      ['`fix`', 'A bug fix'],
      ['`refactor`', 'Restructured code with no behavior change'],
      ['`perf`', 'Faster or leaner, same behavior'],
      ['`docs`', 'Documentation only'],
      ['`chore`', 'Maintenance such as dependency bumps or tooling'],
    ],
    hints: ['Only two of these normally change the version number on their own, plus perf in many setups.'],
    explanation: 'Types tell readers and tools what kind of change a commit is. `feat` and `fix` drive minor and patch releases, while `refactor`, `docs`, and `chore` usually do not trigger a release unless marked breaking.',
  }),
  fillEx({
    slug: 'fill-message-shape', title: 'The shape of a message',
    prompt: 'Fill in the blanks about how a commit message is structured.',
    mode: 'text',
    template: 'The first line is the ___. It is written in the ___ mood, for example "Add", not "Added". It is followed by a ___ line, then the body, wrapped at ___ characters, which explains why the change was made.',
    blanks: [['subject', 'summary', 'title'], ['imperative'], ['blank', 'empty'], ['72']],
    hints: ['Think of the subject as completing "If applied, this commit will ...".'],
    explanation: 'Subject, blank line, body: that structure is what tools rely on. The imperative mood matches git\'s own messages ("Merge branch ..."), and 72 columns keeps the body readable in terminals and emails.',
  }),
  drill({
    slug: 'changelog', title: 'Challenge: generate a changelog', difficulty: 3,
    prompt: [
      'Export `changelog(version, date, messages)` returning Markdown text, lines joined with `\\n`:',
      '- First line `## <version> (<date>)`.',
      '- Then sections, in this order and only if non-empty: `### Breaking Changes`, `### Features`, `### Bug Fixes`. Put a blank line before each section heading.',
      '- Each entry is `- <description>`, or `- **<scope>:** <description>` when there is a scope. Breaking commits go only in Breaking Changes; non-breaking `feat` in Features; non-breaking `fix` in Bug Fixes. Other types and non-conventional messages are left out.',
      '- Keep the input order within each section. If nothing qualifies, return just the first line.',
    ].join('\n'),
    fn: 'changelog', params: 'version, date, messages',
    sol: code`
      export function changelog(version, date, messages) {
        const sections = { 'Breaking Changes': [], Features: [], 'Bug Fixes': [] };
        for (const msg of messages) {
          const [header, ...rest] = msg.split('\\n');
          const m = header.match(/^(\\w+)(?:\\(([^)]+)\\))?(!)?: (.+)$/);
          if (!m) continue;
          const entry = '- ' + (m[2] ? '**' + m[2] + ':** ' : '') + m[4];
          if (m[3] || rest.some((l) => l.startsWith('BREAKING CHANGE:'))) sections['Breaking Changes'].push(entry);
          else if (m[1] === 'feat') sections.Features.push(entry);
          else if (m[1] === 'fix') sections['Bug Fixes'].push(entry);
        }
        const lines = ['## ' + version + ' (' + date + ')'];
        for (const [title, entries] of Object.entries(sections)) {
          if (entries.length) lines.push('', '### ' + title, ...entries);
        }
        return lines.join('\\n');
      }`,
    cases: [
      [['1.5.0', '2026-10-17', ['fix(api): handle empty query', 'feat(search): add fuzzy matching', 'docs: explain options', 'feat: dark mode']],
        '## 1.5.0 (2026-10-17)\n\n### Features\n- **search:** add fuzzy matching\n- dark mode\n\n### Bug Fixes\n- **api:** handle empty query'],
      [['2.0.0', '2026-11-01', ['feat!: drop v1 endpoints', 'fix: null check', 'feat(auth): add SSO\n\nBREAKING CHANGE: sessions expire']],
        '## 2.0.0 (2026-11-01)\n\n### Breaking Changes\n- drop v1 endpoints\n- **auth:** add SSO\n\n### Bug Fixes\n- null check'],
      [['1.0.1', '2026-12-01', ['chore: bump deps', 'Merge branch main']], '## 1.0.1 (2026-12-01)'],
    ],
    hints: [
      'Parse each message with the conventional regex and route it to one of three arrays.',
      'Build the entry text once: add the bold scope prefix only when there is a scope.',
      'Push `""` before each heading to get the blank line.',
    ],
    why: 'A changelog is the same parsed data as the version bump, grouped for humans. Routing breaking commits only to their own section keeps them from being missed among features. Generating it from commit messages is why teams care about the format: good messages become release notes for free.',
    skills: ['version-control', 'data-transformation'],
  }),
]);

// ---------------------------------------------------------------- Lesson 3

const bisect = lesson('bisect', 'Finding Bugs with Bisect', `
## Binary search through history

A test that passed last month fails today, and 300 commits landed in between. Checking each one would take hours. \`git bisect\` uses **binary search** instead: you mark one *good* commit and one *bad* commit, git checks out the commit halfway between, you test it and say \`good\` or \`bad\`, and the range halves. Three hundred commits need at most 9 tests, since 2^9 = 512.

Bisect relies on one assumption: the history is **monotonic** for this bug. Every commit before the culprit is good and every commit after it is bad.

### Worked example (linear history)

\`\`\`js
const history = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8'];
// c0 is known good, c8 is known bad, the bug arrived in c6
\`\`\`

| step | lo | hi | mid | result |
|---|---|---|---|---|
| 1 | 0 | 8 | 4 (\`c4\`) | good, so lo = 4 |
| 2 | 4 | 8 | 6 (\`c6\`) | bad, so hi = 6 |
| 3 | 4 | 6 | 5 (\`c5\`) | good, so lo = 5 |

Now \`hi - lo === 1\`: \`lo\` is the last good commit and \`hi\`, \`c6\`, is the **first bad commit**. Three tests instead of up to seven.

The invariant is what makes this correct: \`history[lo]\` is always good and \`history[hi]\` is always bad. Each step keeps that true while shrinking the gap.

### Skips and automation

If a commit cannot be tested (it does not build), \`git bisect skip\` picks a nearby commit instead. \`git bisect run <script>\` automates the whole search, using the script's exit code: 0 means good, 125 means skip, any other code from 1 to 127 means bad, and anything else aborts the search.

### Common mistakes

- Setting \`hi = mid - 1\` after a bad result. \`mid\` itself might be the first bad commit.
- Testing something other than the original bug, such as an unrelated build failure, which breaks monotonicity. Skip those commits instead.
- Forgetting \`git bisect reset\` at the end, which leaves you on a detached HEAD in the middle of history.
`, [
  quiz({
    slug: 'quiz-bisect-steps',
    prompt: 'There are about 1,000 commits between a known good and a known bad commit. Roughly how many tests does bisect need?',
    options: ['About 10', 'About 500', 'About 100', 'Exactly 1,000'],
    answer: 0,
    hints: ['Each test halves the range.'],
    explanation: 'Halving 1,000 repeatedly reaches 1 after about 10 steps, because 2^10 = 1,024. That logarithmic growth is why bisect stays fast even across thousands of commits.',
  }),
  outputEx({
    slug: 'output-bisect-trace',
    prompt: 'This runs a bisect over 16 commits where the bug arrived in commit 11. Predict the output.',
    code: code`
      const isBad = (i) => i >= 11;
      let lo = 0;
      let hi = 15;
      const tested = [];
      while (hi - lo > 1) {
        const mid = Math.floor((lo + hi) / 2);
        tested.push(mid);
        if (isBad(mid)) hi = mid;
        else lo = mid;
      }
      console.log(tested.join(','));
      console.log('first bad:', hi, 'tests:', tested.length);`,
    hints: ['Start with mid = floor(15 / 2).'],
    explanation: 'mid 7 is good (lo = 7), mid 11 is bad (hi = 11), mid 9 is good (lo = 9), mid 10 is good (lo = 10). Now hi - lo is 1, so the first bad commit is 11 after 4 tests. Notice that 11 was tested once, as a midpoint, and kept as `hi` because a bad midpoint might be the culprit.',
    skills: ['version-control'],
  }),
  stepsEx({
    slug: 'worked-bisect-session',
    title: 'A bisect session',
    prompt: 'History `c0` to `c8`, oldest first. `c0` is good, `c8` is bad, and (unknown to you) the bug arrived in `c3`. You run `git bisect start c8 c0`.',
    steps: [
      { text: 'The range is lo = 0 (good), hi = 8 (bad). Git checks out the midpoint, index 4, which is `c4`. You run the tests.',
        question: 'c4 is after c3, so it has the bug. What do you type, and what is the new range?', options: ['git bisect bad; lo = 0, hi = 4', 'git bisect good; lo = 4, hi = 8', 'git bisect bad; lo = 0, hi = 3'], answer: 0 },
      { text: '`c4` is bad, so it becomes the new `hi`. It might be the first bad commit, so it is not excluded. Next midpoint: floor((0 + 4) / 2) = 2, `c2`.',
        question: 'c2 is before c3. What is the range after you mark it?', options: ['lo = 2, hi = 4', 'lo = 0, hi = 2', 'lo = 3, hi = 4'], answer: 0 },
      { text: '`c2` is good, so lo = 2. Next midpoint: 3, `c3`, which is bad.',
        question: 'After marking c3 bad, what does git report?', options: ['c3 is the first bad commit', 'It tests c2 again', 'It needs to test c4 a second time'], answer: 0 },
      { text: 'Now lo = 2 and hi = 3 are adjacent, so `c3` is the first bad commit: three tests for nine commits. You read its diff, then run `git bisect reset` to return to your branch.' },
    ],
    hints: ['A bad midpoint becomes `hi`; a good one becomes `lo`.'],
    explanation: 'Each answer moves one end of the range to the midpoint while keeping "lo is good, hi is bad" true. When the two ends touch, hi is the first bad commit.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'max-bisect-steps', title: 'How many tests at most?', difficulty: 1,
    prompt: 'Export `maxBisectSteps(candidates)`: the worst-case number of tests to find the first bad commit among `candidates` possibilities, which is the smallest `k` with `2 ** k >= candidates`. One candidate needs 0 tests.',
    fn: 'maxBisectSteps', params: 'candidates',
    sol: code`
      export function maxBisectSteps(candidates) {
        let k = 0;
        while (2 ** k < candidates) k++;
        return k;
      }`,
    cases: [[[1], 0], [[2], 1], [[8], 3], [[9], 4], [[300], 9], [[1000], 10], [[1025], 11]],
    hints: ['Double a counter until it reaches the number of candidates.'],
    why: 'Each test splits the candidates in two, so k tests can tell apart 2^k possibilities. Looping with integers avoids floating-point surprises from `Math.log2` near exact powers of two.',
    skills: ['version-control', 'problem-solving'],
  }),
  drill({
    slug: 'classify-exit', title: 'Read a bisect run exit code', difficulty: 1,
    prompt: 'Export `classifyExit(code)` for `git bisect run`: `0` is `"good"`, `125` is `"skip"`, any other code from 1 to 127 is `"bad"`, and anything else (negative, or 128 and above) is `"abort"`.',
    fn: 'classifyExit', params: 'code',
    sol: code`
      export function classifyExit(code) {
        if (code === 0) return 'good';
        if (code === 125) return 'skip';
        if (code >= 1 && code <= 127) return 'bad';
        return 'abort';
      }`,
    cases: [[[0], 'good'], [[1], 'bad'], [[125], 'skip'], [[127], 'bad'], [[128], 'abort'], [[139], 'abort'], [[-1], 'abort']],
    hints: ['Check the two special values before the range.'],
    why: 'Test runners exit 1 on failure, which bisect reads as bad. A build script can exit 125 to say "cannot test this commit". Codes of 128 and above usually mean the process was killed by a signal, so bisect stops rather than trusting that answer.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'first-bad-linear', title: 'Bisect a linear history',
    prompt: 'Export `firstBadLinear(history, badIds)`. `history` lists ids oldest first; `history[0]` is known good and the last one known bad. `badIds` lists every bad commit (the bug never goes away once introduced). Binary search with `mid = Math.floor((lo + hi) / 2)` until `lo` and `hi` are adjacent. Return `{ firstBad, tested }`, where `tested` lists the ids you tested, in order.',
    fn: 'firstBadLinear', params: 'history, badIds',
    sol: code`
      export function firstBadLinear(history, badIds) {
        const bad = new Set(badIds);
        let lo = 0;
        let hi = history.length - 1;
        const tested = [];
        while (hi - lo > 1) {
          const mid = Math.floor((lo + hi) / 2);
          tested.push(history[mid]);
          if (bad.has(history[mid])) hi = mid;
          else lo = mid;
        }
        return { firstBad: history[hi], tested };
      }`,
    cases: [
      [[['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8'], ['c6', 'c7', 'c8']], { firstBad: 'c6', tested: ['c4', 'c6', 'c5'] }],
      [[['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8'], ['c3', 'c4', 'c5', 'c6', 'c7', 'c8']], { firstBad: 'c3', tested: ['c4', 'c2', 'c3'] }],
      [[['good', 'bad'], ['bad']], { firstBad: 'bad', tested: [] }],
      [[['a', 'b', 'c'], ['b', 'c']], { firstBad: 'b', tested: ['b'] }],
    ],
    hints: ['Keep the invariant: `history[lo]` is good and `history[hi]` is bad.', 'A bad midpoint becomes the new `hi`, not `mid - 1`.'],
    why: 'The invariant does the work: when the good and bad ends are adjacent, the bad end is the first bad commit. Keeping a bad midpoint as `hi` is essential, because it might be the culprit itself. The third case needs no tests at all: good and bad are already neighbors.',
    skills: ['version-control', 'problem-solving'],
    reviewOf: `${C}/bisect/bisect-dag`,
  }),
  drill({
    slug: 'bisect-next', title: 'Next commit to test, with skips',
    prompt: [
      'Export `bisectNext(history, marks)`. `history` lists ids oldest first, and `marks` maps ids to `"good"`, `"bad"`, or `"skip"`. Let `lo` be the highest index marked good and `hi` the lowest index above it marked bad.',
      '- If no index lies strictly between them, return `{ done: history[hi] }`.',
      '- Otherwise start at `mid = Math.floor((lo + hi) / 2)` and try `mid, mid + 1, mid - 1, mid + 2, mid - 2, ...`, staying strictly between `lo` and `hi` and passing over skipped ids. Return `{ next: id }` for the first one found.',
      '- If every commit in between is skipped, return `{ ambiguous: [...] }` with the ids from `lo + 1` through `hi`.',
    ].join('\n'),
    fn: 'bisectNext', params: 'history, marks',
    sol: code`
      export function bisectNext(history, marks) {
        let lo = -1;
        history.forEach((id, i) => { if (marks[id] === 'good') lo = i; });
        let hi = history.findIndex((id, i) => i > lo && marks[id] === 'bad');
        if (hi - lo <= 1) return { done: history[hi] };
        const mid = Math.floor((lo + hi) / 2);
        for (let d = 0; d < hi - lo; d++) {
          for (const i of d === 0 ? [mid] : [mid + d, mid - d]) {
            if (i > lo && i < hi && marks[history[i]] !== 'skip') return { next: history[i] };
          }
        }
        return { ambiguous: history.slice(lo + 1, hi + 1) };
      }`,
    cases: [
      [[['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8'], { c0: 'good', c8: 'bad' }], { next: 'c4' }],
      [[['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8'], { c0: 'good', c8: 'bad', c4: 'skip' }], { next: 'c5' }],
      [[['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8'], { c0: 'good', c8: 'bad', c4: 'skip', c5: 'skip' }], { next: 'c3' }],
      [[['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8'], { c0: 'good', c4: 'bad', c8: 'bad', c2: 'good' }], { next: 'c3' }],
      [[['c0', 'c1', 'c2', 'c3'], { c0: 'good', c1: 'good', c2: 'bad', c3: 'bad' }], { done: 'c2' }],
      [[['c0', 'c1', 'c2', 'c3'], { c0: 'good', c1: 'skip', c2: 'skip', c3: 'bad' }], { ambiguous: ['c1', 'c2', 'c3'] }],
    ],
    hints: ['Find `lo` first, then the first bad index after it.', 'Generate candidate offsets 0, +1, -1, +2, -2, ... and filter by range and skip marks.'],
    why: 'Skipping picks the nearest testable commit so the search stays close to a halving split. When only skipped commits remain, bisect cannot know which of them introduced the bug, so it reports every possibility, including the bad end. That is git\'s "The first bad commit could be any of" message.',
    skills: ['version-control', 'problem-solving'],
  }),
  drill({
    slug: 'parse-bisect-log', title: 'Replay a bisect log',
    prompt: [
      '`git bisect log` prints a session as commands, so it can be saved and replayed. Export `parseBisectLog(text)` returning `{ bad, good, skip }`.',
      '- Ignore blank lines and lines starting with `#`.',
      '- `git bisect start <bad> <good>...` may name the bad commit and any good commits; plain `git bisect start` names none.',
      '- `git bisect bad <id>` sets `bad` (the latest one wins). `git bisect good <id>` and `git bisect skip <id>` append to `good` and `skip`, each id at most once, in first-seen order.',
      '`bad` is `null` if never set.',
    ].join('\n'),
    fn: 'parseBisectLog', params: 'text',
    sol: code`
      export function parseBisectLog(text) {
        const state = { bad: null, good: [], skip: [] };
        const add = (list, id) => { if (!list.includes(id)) list.push(id); };
        for (const raw of text.split('\\n')) {
          const line = raw.trim();
          if (!line || line.startsWith('#')) continue;
          const [, , cmd, ...args] = line.split(/\\s+/);
          if (cmd === 'start') {
            if (args.length) state.bad = args[0];
            for (const id of args.slice(1)) add(state.good, id);
          } else if (cmd === 'bad') state.bad = args[0];
          else if (cmd === 'good') add(state.good, args[0]);
          else if (cmd === 'skip') add(state.skip, args[0]);
        }
        return state;
      }`,
    cases: [
      [['git bisect start\n# bad: [c8] Release\ngit bisect bad c8\ngit bisect good c0\ngit bisect good c4\ngit bisect bad c6'], { bad: 'c6', good: ['c0', 'c4'], skip: [] }],
      [['git bisect start c8 c0 c1\ngit bisect skip c4\ngit bisect skip c4\ngit bisect good c5'], { bad: 'c8', good: ['c0', 'c1', 'c5'], skip: ['c4'] }],
      [['# nothing yet\n\ngit bisect start'], { bad: null, good: [], skip: [] }],
    ],
    hints: ['Split each line on whitespace: the third word is the subcommand.', 'A small `add(list, id)` helper avoids duplicates.'],
    why: 'A bisect session is just a set of marks, so replaying the log rebuilds the state exactly. `git bisect replay` uses this to resume a session after a mistake: you edit the wrong mark out of the saved log and replay the rest. The latest bad mark wins because each one narrows the range further.',
    skills: ['version-control'],
  }),
  parsonsEx({
    slug: 'parsons-bisect-loop', title: 'The bisect loop',
    prompt: 'Arrange the lines into `firstBad(isBad, n)`, where index 0 is known good, index `n - 1` is known bad, and `isBad(i)` tests one commit.',
    lines: [
      'function firstBad(isBad, n) {',
      '  let lo = 0;',
      '  let hi = n - 1;',
      '  while (hi - lo > 1) {',
      '    const mid = Math.floor((lo + hi) / 2);',
      '    if (isBad(mid)) hi = mid;',
      '    else lo = mid;',
      '  }',
      '  return hi;',
      '}',
    ],
    distractors: ['    if (isBad(mid)) hi = mid - 1;'],
    hints: ['Could the midpoint itself be the first bad commit?'],
    explanation: 'The loop keeps `lo` good and `hi` bad until they are adjacent, then returns `hi`. The distractor moves `hi` below a bad midpoint, which can skip right past the first bad commit and point at a good one.',
  }),
  spotEx({
    slug: 'spot-bisect-forever', title: 'Bisect never finishes',
    prompt: '`firstBad(isBad, 9)` with the bug at index 6 never returns: it keeps testing index 7. Click the buggy line.',
    code: code`
      function firstBad(isBad, n) {
        let lo = 0;
        let hi = n - 1;
        while (hi > lo) {
          const mid = Math.floor((lo + hi) / 2);
          if (isBad(mid)) hi = mid;
          else lo = mid;
        }
        return hi;
      }`,
    bugLines: [4],
    hints: ['What happens when `lo = 7` and `hi = 8`?'],
    explanation: 'With `lo` good and `hi` bad, the search is finished once they are adjacent. Line 4 keeps looping while `hi > lo`, so at `lo = 7, hi = 8` the midpoint is 7 again, which is good, and nothing changes. The condition must be `hi - lo > 1`.',
    skills: ['debugging', 'problem-solving'],
  }),
  matchEx({
    slug: 'match-bisect-commands', title: 'Bisect commands',
    prompt: 'Match each command with what it does.',
    pairs: [
      ['`git bisect start`', 'Begin a search session'],
      ['`git bisect bad`', 'Mark the current commit as containing the bug'],
      ['`git bisect good v1.2`', 'Mark a known commit without the bug'],
      ['`git bisect skip`', 'Pick a different commit because this one cannot be tested'],
      ['`git bisect run npm test`', 'Automate the search using a command\'s exit code'],
      ['`git bisect reset`', 'End the session and return to the original branch'],
    ],
    hints: ['`reset` here has nothing to do with `git reset`.'],
    explanation: 'A session starts, gets at least one good and one bad mark, alternates test and mark (or skip), and ends with a reset. `bisect run` replaces the manual loop with a script.',
  }),
  fillEx({
    slug: 'fill-bisect', title: 'A bisect session',
    prompt: 'Fill in the commands described by the comments.',
    template: '# begin\ngit bisect ___\n# the current commit has the bug\ngit bisect ___\n# v2.3.0 did not have it\ngit bisect ___ v2.3.0\n# let the test script decide every step\ngit bisect ___ npm test\n# finish and go back to your branch\ngit bisect ___',
    blanks: [['start'], ['bad'], ['good'], ['run'], ['reset']],
    hints: ['The automated mode reads exit codes.'],
    explanation: 'Start, mark one bad and one good commit, then either test and mark by hand or hand the loop to `git bisect run`. `git bisect reset` returns HEAD to where you started.',
  }),
  drill({
    slug: 'bisect-dag', title: 'Challenge: bisect a history with merges', difficulty: 3,
    prompt: [
      'Real histories have merges, so there is no single "middle". Export `bisectDag(commits, good, bad, badIds)`. `good` is an array of known-good ids, `bad` a known-bad id, and `badIds` lists every bad commit (all descendants of a bad commit are bad).',
      '1. Candidates are commits reachable from `bad` but not from any good commit.',
      '2. While more than one candidate remains: for each candidate `c`, let `n` be how many candidates are reachable from `c` (including itself). Test the candidate with the largest `min(n, total - n)`; break ties by the smallest id.',
      '3. If it is bad, keep only candidates reachable from it. If good, remove every candidate reachable from it.',
      'Return `{ firstBad, tested }`.',
    ].join('\n'),
    fn: 'bisectDag', params: 'commits, good, bad, badIds',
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
      export function bisectDag(commits, good, bad, badIds) {
        const badSet = new Set(badIds);
        const excluded = new Set();
        for (const g of good) for (const id of reach(commits, g)) excluded.add(id);
        let candidates = new Set([...reach(commits, bad)].filter((id) => !excluded.has(id)));
        const tested = [];
        while (candidates.size > 1) {
          const total = candidates.size;
          let best = null;
          let bestScore = -1;
          for (const c of [...candidates].sort()) {
            const n = [...reach(commits, c)].filter((id) => candidates.has(id)).length;
            const score = Math.min(n, total - n);
            if (score > bestScore) { best = c; bestScore = score; }
          }
          tested.push(best);
          const below = reach(commits, best);
          if (badSet.has(best)) candidates = new Set([...candidates].filter((id) => below.has(id)));
          else candidates = new Set([...candidates].filter((id) => !below.has(id)));
        }
        return { firstBad: [...candidates][0], tested };
      }`,
    cases: [
      [[dag([['c0', []], ['c1', ['c0']], ['c2', ['c1']], ['c3', ['c2']], ['c4', ['c3']], ['c5', ['c4']], ['c6', ['c5']], ['c7', ['c6']], ['c8', ['c7']]]), ['c0'], 'c8', ['c6', 'c7', 'c8']],
        { firstBad: 'c6', tested: ['c4', 'c6', 'c5'] }],
      [[dag([['a', []], ['m1', ['a']], ['m2', ['m1']], ['f1', ['a']], ['f2', ['f1']], ['f3', ['f2']], ['m', ['m2', 'f3']], ['n', ['m']]]), ['a'], 'n', ['f2', 'f3', 'm', 'n']],
        { firstBad: 'f2', tested: ['f3', 'f1', 'f2'] }],
      [[dag([['a', []], ['m1', ['a']], ['m2', ['m1']], ['f1', ['a']], ['f2', ['f1']], ['f3', ['f2']], ['m', ['m2', 'f3']], ['n', ['m']]]), ['a'], 'n', ['m1', 'm2', 'm', 'n']],
        { firstBad: 'm1', tested: ['f3', 'm2', 'm1'] }],
      [[dag([['a', []], ['m1', ['a']], ['m2', ['m1']], ['f1', ['a']], ['f2', ['f1']], ['f3', ['f2']], ['m', ['m2', 'f3']], ['n', ['m']]]), ['a', 'f3'], 'n', ['m', 'n']],
        { firstBad: 'm', tested: ['m2', 'm'] }],
    ],
    hints: [
      'Build the candidate set once: reachable from `bad`, minus everything reachable from any good commit.',
      'For each candidate, count only the candidates it can reach.',
      'Sorting candidates before scoring makes "first best score" the smallest id.',
    ],
    why: 'With merges, "halfway" means a commit whose ancestors make up about half of the remaining candidates, so either answer removes about half. This is the idea behind git\'s own bisect algorithm. In the third case the bug is on the main line, so the feature tip `f3` tests good and removes `f1`, `f2`, and `f3` at once. The fourth case shows extra good marks shrinking the search before it starts.',
    skills: ['version-control', 'problem-solving'],
  }),
]);

export default module_('collaboration', 'Remotes, Reviews & Bisect', [remotes, messages, bisect]);
