import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested } from './_kit.mjs';

const C = 'git-workflow/branches-refs';

// Shared sample repository for the revision exercises:
//   a <- b <- c <- m <- d      (m merges f; main = d, feature = f, tag v1 = b)
//         \__ f __/
const REV_COMMITS = {
  a: { parents: [], message: 'Initial commit', time: 1 },
  b: { parents: ['a'], message: 'Add API', time: 2 },
  c: { parents: ['b'], message: 'Add tests', time: 3 },
  f: { parents: ['b'], message: 'Add search', time: 4 },
  m: { parents: ['c', 'f'], message: 'Merge branch feature', time: 5 },
  d: { parents: ['m'], message: 'Update docs', time: 6 },
};
const REV_REPO = {
  commits: REV_COMMITS,
  refs: { 'refs/heads/main': 'd', 'refs/heads/feature': 'f', 'refs/tags/v1': 'b' },
  HEAD: 'ref: refs/heads/main',
};

// ---------------------------------------------------------------- Lesson 1

const refs = lesson('refs-head', 'Branches Are Movable Pointers', `
## A branch is a name for a commit

A branch is not a folder of commits. It is a **ref**: a tiny file, such as \`.git/refs/heads/main\`, that contains one commit id. Creating a branch writes one new ref. Deleting a branch deletes the ref and leaves every commit where it was.

**HEAD** says where you are. Normally it is a *symbolic ref* that names a branch: the file contains \`ref: refs/heads/main\`. When you commit, git creates the commit with the current tip as its parent and then **moves the branch that HEAD names** to the new commit. HEAD itself does not change; it still names \`main\`.

If you check out a commit id or a tag directly, HEAD holds the commit id itself. That is a **detached HEAD**. New commits then move only HEAD. When you switch away, no branch points at them, and they become hard to find.

In this course a repository is plain data:

\`\`\`js
const repo = {
  commits: { c1: { parents: [], message: 'Initial commit' }, c2: { parents: ['c1'], message: 'Add login' } },
  refs: { 'refs/heads/main': 'c2', 'refs/heads/login': 'c2' },
  HEAD: 'ref: refs/heads/main',
};
\`\`\`

### Worked example: resolving HEAD

\`\`\`js
function resolveHead(repo) {
  if (repo.HEAD.startsWith('ref: ')) {
    return repo.refs[repo.HEAD.slice(5)] ?? null;
  }
  return repo.HEAD;
}
\`\`\`

1. \`'ref: refs/heads/main'\` starts with \`'ref: '\`, so look up \`refs['refs/heads/main']\`, which is \`'c2'\`.
2. In a brand-new repository, HEAD names \`main\` but no \`main\` ref exists yet (an *unborn* branch), so the result is \`null\`.
3. A detached HEAD such as \`'c1'\` is already a commit id.

### Common mistakes

- Moving HEAD instead of the branch when committing. HEAD would become detached and the branch would stay behind.
- Believing \`git branch -d\` deletes commits. It deletes a name. Commits on no branch are only cleaned up much later by garbage collection.
- Committing on a detached HEAD and then switching branches. Create a branch first (\`git switch -c rescue\`) to keep that work.
`, [
  quiz({
    slug: 'quiz-what-is-branch',
    prompt: 'What does git store when you run `git branch feature`?',
    options: [
      'A new ref named refs/heads/feature containing the current commit id',
      'A copy of every commit on the current branch, stored under the new name',
      'A new snapshot of the working tree',
      'A merge commit pointing at main',
    ],
    answer: 0,
    hints: ['Creating a branch is instant even in a huge repository. Why?'],
    explanation: 'A branch is a ref: a name holding one commit id. Creating it copies nothing, which is why branching is instant and cheap. The commits it reaches are shared with every other branch that reaches them.',
  }),
  flashcard({
    slug: 'card-detached-head',
    front: 'What is a detached HEAD, and what is the risk?',
    back: 'HEAD holds a commit id directly instead of naming a branch. New commits move only HEAD, so after you switch away no branch points at them. Run `git switch -c <name>` to keep them.',
    explanation: 'Checking out a tag or a commit id detaches HEAD. It is fine for looking around, but work done there needs a branch to stay reachable.',
  }),
  stepsEx({
    slug: 'worked-commit-moves-branch',
    title: 'Which pointer moves on commit?',
    prompt: 'The repository has `refs/heads/main = c2`, `refs/heads/login = c2`, and `HEAD = "ref: refs/heads/login"`. You commit `c3`.',
    steps: [
      { text: 'Git first builds the new commit. Its parent is whatever HEAD resolves to right now.',
        question: 'What is the parent of c3?', options: ['c2', 'c1', 'It has no parent'], answer: 0 },
      { text: 'HEAD names `login`, which points at `c2`, so `c3` gets `parents: ["c2"]`. Next git updates a ref so the new commit is reachable.',
        question: 'Which ref changes?', options: ['refs/heads/login becomes c3', 'HEAD becomes c3', 'refs/heads/main becomes c3 too'], answer: 0 },
      { text: 'Git moves the branch that HEAD names. HEAD still contains `ref: refs/heads/login`, and it now resolves to `c3`. `main` was not checked out, so it stays at `c2`.',
        question: 'Now you run `git switch --detach c2` and commit `c4`. Which ref changes?', options: ['HEAD becomes c4', 'refs/heads/login becomes c4', 'refs/heads/main becomes c4'], answer: 0 },
      { text: 'With a detached HEAD there is no branch to move, so HEAD itself becomes `c4`. If you now switch to `main`, nothing points at `c4` any more. Only the reflog remembers it.' },
    ],
    hints: ['HEAD is usually a pointer to a pointer.'],
    explanation: 'A commit moves exactly one pointer: the branch HEAD names, or HEAD itself when detached. Other branches never move by themselves, which is why two branches can point at the same commit and then diverge.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'resolve-head', title: 'Resolve HEAD', difficulty: 1,
    prompt: 'Export `resolveHead(repo)`. If `repo.HEAD` starts with `"ref: "`, return the commit id stored in the named ref, or `null` if that ref does not exist yet (an unborn branch). Otherwise HEAD is detached: return it as is.',
    fn: 'resolveHead', params: 'repo',
    sol: code`
      export function resolveHead(repo) {
        if (repo.HEAD.startsWith('ref: ')) return repo.refs[repo.HEAD.slice(5)] ?? null;
        return repo.HEAD;
      }`,
    cases: [
      [[{ commits: {}, refs: { 'refs/heads/main': 'c2' }, HEAD: 'ref: refs/heads/main' }], 'c2'],
      [[{ commits: {}, refs: { 'refs/heads/main': 'c2', 'refs/heads/dev': 'c5' }, HEAD: 'ref: refs/heads/dev' }], 'c5'],
      [[{ commits: {}, refs: { 'refs/heads/main': 'c2' }, HEAD: 'c1' }], 'c1'],
      [[{ commits: {}, refs: {}, HEAD: 'ref: refs/heads/main' }], null],
    ],
    hints: ['`"ref: refs/heads/main".slice(5)` is `"refs/heads/main"`.'],
    why: 'Symbolic HEAD is one level of indirection: HEAD names a ref, and the ref holds the commit. The unborn case is real: in a fresh `git init`, HEAD already names `main`, but the ref is only written by the first commit.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'current-branch', title: 'Which branch am I on?', difficulty: 1,
    prompt: 'Export `currentBranch(repo)` returning the short branch name (`"main"` for `ref: refs/heads/main`), or `null` when HEAD is detached.',
    fn: 'currentBranch', params: 'repo',
    sol: code`
      export function currentBranch(repo) {
        const prefix = 'ref: refs/heads/';
        return repo.HEAD.startsWith(prefix) ? repo.HEAD.slice(prefix.length) : null;
      }`,
    cases: [
      [[{ refs: {}, HEAD: 'ref: refs/heads/main' }], 'main'],
      [[{ refs: {}, HEAD: 'ref: refs/heads/feature/login' }], 'feature/login'],
      [[{ refs: {}, HEAD: 'a1b2c3' }], null],
    ],
    hints: ['Strip the `"ref: refs/heads/"` prefix.'],
    why: 'Branch names can contain slashes (`feature/login`), so take everything after the prefix rather than the last path segment. A detached HEAD has no branch, which is exactly what your shell prompt shows as "(HEAD detached at ...)".',
    skills: ['version-control'],
  }),
  tested({
    slug: 'create-branch', title: 'git branch <name>',
    prompt: [
      'Export `createBranch(repo, name, start)` returning a **new** repo with `refs/heads/<name>` pointing at `start` (a commit id), or at the commit HEAD resolves to when `start` is omitted. HEAD does not change.',
      'Throw an Error if the branch already exists, or if the name is invalid. A name is invalid when it is empty, starts with `-`, ends with `/` or `.lock`, contains `..`, or contains a space or any of `~ ^ : ? * [ \\`.',
    ].join('\n'),
    fn: 'createBranch', params: 'repo, name, start',
    sol: code`
      function head(repo) {
        return repo.HEAD.startsWith('ref: ') ? repo.refs[repo.HEAD.slice(5)] ?? null : repo.HEAD;
      }
      export function createBranch(repo, name, start) {
        if (!name || name.startsWith('-') || name.endsWith('/') || name.endsWith('.lock') || name.includes('..') || /[ ~^:?*[\\\\]/.test(name)) {
          throw new Error('invalid branch name: ' + name);
        }
        const ref = 'refs/heads/' + name;
        if (ref in repo.refs) throw new Error('a branch named ' + name + ' already exists');
        const target = start ?? head(repo);
        return { ...repo, refs: { ...repo.refs, [ref]: target } };
      }`,
    pre: `const R = () => ({ commits: { c1: { parents: [] }, c2: { parents: ['c1'] } }, refs: { 'refs/heads/main': 'c2' }, HEAD: 'ref: refs/heads/main' });`,
    tests: [
      ['creates the ref at HEAD without moving HEAD', `const r = R(); const out = mod.createBranch(r, 'login');
assert.equal(out.refs['refs/heads/login'], 'c2');
assert.equal(out.HEAD, 'ref: refs/heads/main');
assert.equal(r.refs['refs/heads/login'], undefined, 'the input must not change');`],
      ['uses an explicit start point', `assert.equal(mod.createBranch(R(), 'hotfix', 'c1').refs['refs/heads/hotfix'], 'c1');`],
      ['allows slashes in names', `assert.equal(mod.createBranch(R(), 'feature/search').refs['refs/heads/feature/search'], 'c2');`],
      ['refuses an existing branch', `assert.throws(() => mod.createBranch(R(), 'main'), /exists/);`],
      ['refuses invalid names', `for (const bad of ['', '-x', 'a..b', 'my branch', 'wip~1', 'x^', 'a:b', 'what?', 'a*', 'a[1]', 'back\\\\slash', 'topic/', 'main.lock']) {
  assert.throws(() => mod.createBranch(R(), bad), undefined, 'should reject ' + JSON.stringify(bad));
}`],
    ],
    hints: ['Validate the name first, then check for an existing ref.', 'A character class like `/[ ~^:?*[\\\\]/` catches the forbidden characters.'],
    why: 'Creating a branch writes one ref and nothing else, which is why it is instant. The forbidden characters are exactly the ones git uses in revision syntax (`~`, `^`, `:`) or as glob patterns, so allowing them would make names ambiguous.',
    skills: ['version-control', 'crud-validation'],
  }),
  drill({
    slug: 'make-commit', title: 'Commit and move the right pointer',
    prompt: [
      'Export `makeCommit(repo, id, message)` returning a **new** repo with commit `id` added as `{ parents, message }`:',
      '- `parents` is `[<current HEAD commit>]`, or `[]` on an unborn branch.',
      '- If HEAD names a branch, move that branch ref to `id` (creating it if unborn). HEAD stays the same.',
      '- If HEAD is detached, set HEAD to `id`.',
    ].join('\n'),
    fn: 'makeCommit', params: 'repo, id, message',
    sol: code`
      export function makeCommit(repo, id, message) {
        const symbolic = repo.HEAD.startsWith('ref: ');
        const ref = symbolic ? repo.HEAD.slice(5) : null;
        const parent = symbolic ? repo.refs[ref] : repo.HEAD;
        const commits = { ...repo.commits, [id]: { parents: parent ? [parent] : [], message } };
        if (symbolic) return { ...repo, commits, refs: { ...repo.refs, [ref]: id } };
        return { ...repo, commits, HEAD: id };
      }`,
    cases: [
      [[{ commits: { c1: { parents: [], message: 'init' } }, refs: { 'refs/heads/main': 'c1' }, HEAD: 'ref: refs/heads/main' }, 'c2', 'Add login'],
        { commits: { c1: { parents: [], message: 'init' }, c2: { parents: ['c1'], message: 'Add login' } }, refs: { 'refs/heads/main': 'c2' }, HEAD: 'ref: refs/heads/main' }],
      [[{ commits: {}, refs: {}, HEAD: 'ref: refs/heads/main' }, 'c1', 'init'],
        { commits: { c1: { parents: [], message: 'init' } }, refs: { 'refs/heads/main': 'c1' }, HEAD: 'ref: refs/heads/main' }],
      [[{ commits: { c1: { parents: [], message: 'init' } }, refs: { 'refs/heads/main': 'c1' }, HEAD: 'c1' }, 'c2', 'Experiment'],
        { commits: { c1: { parents: [], message: 'init' }, c2: { parents: ['c1'], message: 'Experiment' } }, refs: { 'refs/heads/main': 'c1' }, HEAD: 'c2' }],
      [[{ commits: { c1: { parents: [], message: 'init' } }, refs: { 'refs/heads/main': 'c1', 'refs/heads/dev': 'c1' }, HEAD: 'ref: refs/heads/dev' }, 'c2', 'Dev work'],
        { commits: { c1: { parents: [], message: 'init' }, c2: { parents: ['c1'], message: 'Dev work' } }, refs: { 'refs/heads/main': 'c1', 'refs/heads/dev': 'c2' }, HEAD: 'ref: refs/heads/dev' }],
    ],
    hints: ['Work out the parent before you move anything.', 'Return early for the symbolic case; the detached case only changes HEAD.'],
    why: 'The parent comes from the current HEAD, and exactly one pointer moves afterwards. The second case is the first commit in a fresh repository: no parent, and the commit itself creates the `main` ref. The last case shows that other branches pointing at the same commit stay put.',
    skills: ['version-control', 'immutability'],
  }),
  tested({
    slug: 'switch-to', title: 'git switch',
    prompt: [
      'Export `switchTo(repo, target)` returning a new repo with an updated HEAD:',
      '- If `refs/heads/<target>` exists, HEAD becomes `"ref: refs/heads/<target>"`.',
      '- Otherwise, if `refs/tags/<target>` exists, HEAD becomes that tag\'s commit id (detached).',
      '- Otherwise, if `target` is a commit id in `repo.commits`, HEAD becomes that id (detached).',
      '- Otherwise throw an Error that includes the target.',
    ].join('\n'),
    fn: 'switchTo', params: 'repo, target',
    sol: code`
      export function switchTo(repo, target) {
        if ('refs/heads/' + target in repo.refs) return { ...repo, HEAD: 'ref: refs/heads/' + target };
        if ('refs/tags/' + target in repo.refs) return { ...repo, HEAD: repo.refs['refs/tags/' + target] };
        if (target in repo.commits) return { ...repo, HEAD: target };
        throw new Error('invalid reference: ' + target);
      }`,
    pre: `const R = () => ({ commits: { c1: { parents: [] }, c2: { parents: ['c1'] } }, refs: { 'refs/heads/main': 'c2', 'refs/heads/dev': 'c1', 'refs/tags/v1.0': 'c1' }, HEAD: 'ref: refs/heads/main' });`,
    tests: [
      ['a branch name attaches HEAD', `assert.equal(mod.switchTo(R(), 'dev').HEAD, 'ref: refs/heads/dev');`],
      ['a tag detaches HEAD at its commit', `assert.equal(mod.switchTo(R(), 'v1.0').HEAD, 'c1');`],
      ['a commit id detaches HEAD', `assert.equal(mod.switchTo(R(), 'c2').HEAD, 'c2');`],
      ['unknown targets throw; input unchanged', `const r = R(); assert.throws(() => mod.switchTo(r, 'nope'), /nope/);
mod.switchTo(r, 'dev'); assert.equal(r.HEAD, 'ref: refs/heads/main', 'the input must not change');`],
    ],
    hints: ['Check branches first, then tags, then raw commit ids.', "Copy the repo (`{ ...repo, HEAD }`) instead of assigning to it. A branch gives `'ref: refs/heads/' + target`; a tag gives the tag's commit id; a known commit id gives itself; anything else is `throw new Error('unknown target: ' + target)`."],
    why: 'Only a branch name can be attached to, because only a branch moves on commit. A tag is meant to stay fixed, so switching to it detaches HEAD at the tagged commit. Real `git switch` even refuses a tag unless you add `--detach`, to make the detached state explicit.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'branches-containing', title: 'git branch --contains',
    prompt: 'Export `branchesContaining(repo, id)` returning the short names of all branches (`refs/heads/*`) whose tip can reach commit `id` by following parents, sorted. Ignore tags.',
    fn: 'branchesContaining', params: 'repo, id',
    sol: code`
      function reaches(commits, from, target) {
        const seen = new Set();
        const stack = [from];
        while (stack.length) {
          const c = stack.pop();
          if (c === target) return true;
          if (seen.has(c)) continue;
          seen.add(c);
          stack.push(...commits[c].parents);
        }
        return false;
      }
      export function branchesContaining(repo, id) {
        return Object.entries(repo.refs)
          .filter(([ref, tip]) => ref.startsWith('refs/heads/') && reaches(repo.commits, tip, id))
          .map(([ref]) => ref.slice('refs/heads/'.length))
          .sort();
      }`,
    cases: [
      [[REV_REPO, 'f'], ['feature', 'main']],
      [[REV_REPO, 'c'], ['main']],
      [[REV_REPO, 'a'], ['feature', 'main']],
      [[REV_REPO, 'd'], ['main']],
    ],
    hints: ['For each branch, walk back from its tip looking for `id`.', 'Filter out refs that do not start with `refs/heads/`.'],
    why: 'A commit is "on" every branch that can reach it, not just the one it was created on. That is how you check whether a bug fix has landed in a release branch. After `feature` was merged, its commit `f` is contained in `main` too.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'delete-check', title: 'Is git branch -d safe?',
    prompt: [
      'Export `deleteCheck(repo, name)` returning one string:',
      '- `"missing"` if `refs/heads/<name>` does not exist,',
      '- `"current"` if HEAD names that branch (you cannot delete the branch you are on),',
      '- `"unmerged"` if its tip is not reachable from the commit HEAD resolves to (deleting it would strand commits),',
      '- `"ok"` otherwise.',
    ].join('\n'),
    fn: 'deleteCheck', params: 'repo, name',
    sol: code`
      function reaches(commits, from, target) {
        const seen = new Set();
        const stack = [from];
        while (stack.length) {
          const c = stack.pop();
          if (c === target) return true;
          if (seen.has(c)) continue;
          seen.add(c);
          stack.push(...commits[c].parents);
        }
        return false;
      }
      export function deleteCheck(repo, name) {
        const ref = 'refs/heads/' + name;
        if (!(ref in repo.refs)) return 'missing';
        if (repo.HEAD === 'ref: ' + ref) return 'current';
        const head = repo.HEAD.startsWith('ref: ') ? repo.refs[repo.HEAD.slice(5)] : repo.HEAD;
        return reaches(repo.commits, head, repo.refs[ref]) ? 'ok' : 'unmerged';
      }`,
    cases: [
      [[REV_REPO, 'feature'], 'ok'],
      [[REV_REPO, 'main'], 'current'],
      [[REV_REPO, 'nope'], 'missing'],
      [[{ ...REV_REPO, HEAD: 'ref: refs/heads/feature' }, 'main'], 'unmerged'],
      [[{ ...REV_REPO, refs: { ...REV_REPO.refs, 'refs/heads/spike': 'c' }, HEAD: 'f' }, 'spike'], 'unmerged'],
    ],
    hints: ['Check the cases in the order listed.', 'Reuse a reachability helper from the current HEAD commit.'],
    why: 'Deleting a branch only removes a name, but if that name was the only way to reach some commits, they are effectively lost. `git branch -d` refuses in that case and `-D` forces it. The check is plain reachability from where you stand.',
    skills: ['version-control'],
  }),
  parsonsEx({
    slug: 'parsons-make-commit', title: 'Commit on a branch or a detached HEAD',
    prompt: 'Arrange the lines into `makeCommit(repo, id, message)`, which adds the commit and moves the right pointer.',
    lines: [
      'function makeCommit(repo, id, message) {',
      "  const symbolic = repo.HEAD.startsWith('ref: ');",
      '  const ref = symbolic ? repo.HEAD.slice(5) : null;',
      '  const parent = symbolic ? repo.refs[ref] : repo.HEAD;',
      '  const commits = { ...repo.commits, [id]: { parents: parent ? [parent] : [], message } };',
      '  if (symbolic) return { ...repo, commits, refs: { ...repo.refs, [ref]: id } };',
      '  return { ...repo, commits, HEAD: id };',
      '}',
    ],
    distractors: ['  if (symbolic) return { ...repo, commits, HEAD: id };'],
    hints: ['When HEAD names a branch, which pointer should move?'],
    explanation: 'Each line depends on the one before: the ref name, then the parent, then the new commit. On a branch, the branch ref moves and HEAD keeps naming it. The distractor sets HEAD to the id, which would detach HEAD and leave the branch behind.',
  }),
  spotEx({
    slug: 'spot-head-moved', title: 'Committing detaches HEAD',
    prompt: 'After committing `c3` on `main`, `currentBranch(repo)` returns `null` and `refs/heads/main` still points at `c2`. Click the buggy line.',
    code: code`
      function commitOnHead(repo, id, message) {
        const ref = repo.HEAD.startsWith('ref: ') ? repo.HEAD.slice(5) : null;
        const parent = ref ? repo.refs[ref] : repo.HEAD;
        const commits = { ...repo.commits, [id]: { parents: [parent], message } };
        return { ...repo, commits, HEAD: id };
      }`,
    bugLines: [5],
    hints: ['Which pointer should move when HEAD names a branch?'],
    explanation: 'Line 5 always overwrites HEAD with the new id, which detaches it and leaves `main` behind. When `ref` is set, the function must move `refs[ref]` and keep HEAD as `ref: refs/heads/main`. Only a detached HEAD should be replaced by the id.',
    skills: ['debugging', 'version-control'],
  }),
  fillEx({
    slug: 'fill-branch-commands', title: 'Branch commands',
    prompt: 'Fill in the commands described by the comments.',
    template: '# create a branch named login and switch to it\ngit switch ___ login\n# go back to main\ngit ___ main\n# delete login, refusing if it has unmerged commits\ngit branch ___ login\n# look at the v1.0 tag with a detached HEAD\ngit switch --___ v1.0',
    blanks: [['-c', '--create'], ['switch'], ['-d', '--delete'], ['detach']],
    hints: ['Lowercase `-d` is the safe delete; uppercase `-D` forces it.'],
    explanation: '`git switch -c` creates and switches in one step. `git branch -d` refuses to delete a branch whose commits are not merged, while `-D` deletes anyway. `--detach` is required to switch to a tag or commit, so a detached HEAD is never an accident.',
  }),
  tested({
    slug: 'run-session', title: 'Challenge: replay a branching session', difficulty: 3,
    prompt: [
      'Export `runSession(repo, ops)` that applies each operation in order and returns the final repo (never mutate the input). Operations:',
      '- `{ op: "commit", id, message }`: add the commit (parent = current HEAD commit, or none if unborn) and move the branch HEAD names, or HEAD itself when detached.',
      '- `{ op: "branch", name }`: create `refs/heads/<name>` at the current HEAD commit. Throw if it exists.',
      '- `{ op: "switch", target }`: attach HEAD to a branch if `refs/heads/<target>` exists, else detach at a commit id from `repo.commits`. Throw otherwise.',
      '- `{ op: "switch-c", name }`: create the branch at the current commit and attach HEAD to it.',
      '- `{ op: "branch-d", name }`: delete the branch. Throw if it is current, missing, or its tip is not reachable from the current HEAD commit.',
    ].join('\n'),
    fn: 'runSession', params: 'repo, ops',
    sol: code`
      const headId = (r) => (r.HEAD.startsWith('ref: ') ? r.refs[r.HEAD.slice(5)] ?? null : r.HEAD);
      function reaches(commits, from, target) {
        const seen = new Set();
        const stack = from ? [from] : [];
        while (stack.length) {
          const c = stack.pop();
          if (c === target) return true;
          if (seen.has(c)) continue;
          seen.add(c);
          stack.push(...commits[c].parents);
        }
        return false;
      }
      function step(r, o) {
        const head = headId(r);
        switch (o.op) {
          case 'commit': {
            const commits = { ...r.commits, [o.id]: { parents: head ? [head] : [], message: o.message } };
            if (r.HEAD.startsWith('ref: ')) return { ...r, commits, refs: { ...r.refs, [r.HEAD.slice(5)]: o.id } };
            return { ...r, commits, HEAD: o.id };
          }
          case 'branch': {
            const ref = 'refs/heads/' + o.name;
            if (ref in r.refs) throw new Error('branch exists: ' + o.name);
            return { ...r, refs: { ...r.refs, [ref]: head } };
          }
          case 'switch-c':
            return { ...step(r, { op: 'branch', name: o.name }), HEAD: 'ref: refs/heads/' + o.name };
          case 'switch':
            if ('refs/heads/' + o.target in r.refs) return { ...r, HEAD: 'ref: refs/heads/' + o.target };
            if (o.target in r.commits) return { ...r, HEAD: o.target };
            throw new Error('invalid reference: ' + o.target);
          case 'branch-d': {
            const ref = 'refs/heads/' + o.name;
            if (!(ref in r.refs)) throw new Error('no such branch: ' + o.name);
            if (r.HEAD === 'ref: ' + ref) throw new Error('cannot delete the current branch');
            if (!reaches(r.commits, head, r.refs[ref])) throw new Error('branch is not fully merged: ' + o.name);
            const refs = { ...r.refs };
            delete refs[ref];
            return { ...r, refs };
          }
          default:
            throw new Error('unknown op: ' + o.op);
        }
      }
      export function runSession(repo, ops) {
        return ops.reduce(step, repo);
      }`,
    pre: `const EMPTY = () => ({ commits: {}, refs: {}, HEAD: 'ref: refs/heads/main' });`,
    tests: [
      ['first commits create main', `const r = mod.runSession(EMPTY(), [{ op: 'commit', id: 'c1', message: 'init' }, { op: 'commit', id: 'c2', message: 'two' }]);
assert.deepStrictEqual(r.refs, { 'refs/heads/main': 'c2' });
assert.deepStrictEqual(r.commits.c2.parents, ['c1']);
assert.deepStrictEqual(r.commits.c1.parents, []);`],
      ['feature branch diverges from main', `const r = mod.runSession(EMPTY(), [
  { op: 'commit', id: 'c1', message: 'init' },
  { op: 'switch-c', name: 'login' },
  { op: 'commit', id: 'c2', message: 'login form' },
  { op: 'switch', target: 'main' },
  { op: 'commit', id: 'c3', message: 'hotfix' },
]);
assert.deepStrictEqual(r.refs, { 'refs/heads/main': 'c3', 'refs/heads/login': 'c2' });
assert.equal(r.HEAD, 'ref: refs/heads/main');
assert.deepStrictEqual(r.commits.c3.parents, ['c1']);`],
      ['detached commits move only HEAD', `const r = mod.runSession(EMPTY(), [
  { op: 'commit', id: 'c1', message: 'init' }, { op: 'commit', id: 'c2', message: 'two' },
  { op: 'switch', target: 'c1' }, { op: 'commit', id: 'x1', message: 'experiment' },
]);
assert.equal(r.HEAD, 'x1'); assert.equal(r.refs['refs/heads/main'], 'c2');
assert.deepStrictEqual(r.commits.x1.parents, ['c1']);`],
      ['branch -d refuses unmerged and current branches, allows merged ones', `const base = mod.runSession(EMPTY(), [
  { op: 'commit', id: 'c1', message: 'init' }, { op: 'branch', name: 'old' },
  { op: 'switch-c', name: 'wip' }, { op: 'commit', id: 'w1', message: 'wip' }, { op: 'switch', target: 'main' },
]);
assert.throws(() => mod.runSession(base, [{ op: 'branch-d', name: 'wip' }]), /merged/);
assert.throws(() => mod.runSession(base, [{ op: 'branch-d', name: 'main' }]), /current/);
const r = mod.runSession(base, [{ op: 'branch-d', name: 'old' }]);
assert.equal(r.refs['refs/heads/old'], undefined);
assert.equal(base.refs['refs/heads/old'], 'c1', 'the input must not change');`],
      ['invalid operations throw', `const r = mod.runSession(EMPTY(), [{ op: 'commit', id: 'c1', message: 'init' }]);
assert.throws(() => mod.runSession(r, [{ op: 'branch', name: 'main' }]), /exists/);
assert.throws(() => mod.runSession(r, [{ op: 'switch', target: 'ghost' }]), /ghost/);`],
    ],
    hints: ['Write one `step(repo, op)` function and fold the operations with `reduce`.', '`switch-c` is `branch` followed by attaching HEAD.', 'Every branch needs a fresh `refs` object; never assign into `repo.refs`.'],
    why: 'Every branching command is a small edit to `refs` or `HEAD`, which is why they are so fast. Folding immutable steps with `reduce` lets you test long sessions, and the safety checks in `branch-d` are reachability questions answered from the current HEAD.',
    skills: ['version-control', 'reducers'],
  }),
  drill({
    slug: 'orphaned-commits', title: 'Commits no ref can reach',
    prompt: 'Export `orphanedCommits(repo)` returning the ids of commits that are **not** reachable from any ref in `repo.refs` or from HEAD, sorted. These are the commits you strand by leaving a detached HEAD or deleting an unmerged branch.',
    fn: 'orphanedCommits', params: 'repo',
    sol: code`
      export function orphanedCommits(repo) {
        const starts = Object.values(repo.refs);
        const head = repo.HEAD.startsWith('ref: ') ? repo.refs[repo.HEAD.slice(5)] : repo.HEAD;
        if (head) starts.push(head);
        const seen = new Set();
        const stack = [...starts];
        while (stack.length) {
          const id = stack.pop();
          if (seen.has(id)) continue;
          seen.add(id);
          stack.push(...repo.commits[id].parents);
        }
        return Object.keys(repo.commits).filter((id) => !seen.has(id)).sort();
      }`,
    cases: [
      [[{ commits: { c1: { parents: [] }, c2: { parents: ['c1'] }, x1: { parents: ['c1'] }, x2: { parents: ['x1'] } }, refs: { 'refs/heads/main': 'c2' }, HEAD: 'ref: refs/heads/main' }], ['x1', 'x2']],
      [[{ commits: { c1: { parents: [] }, c2: { parents: ['c1'] }, x1: { parents: ['c1'] } }, refs: { 'refs/heads/main': 'c2' }, HEAD: 'x1' }], []],
      [[REV_REPO], []],
      [[{ commits: { c1: { parents: [] }, c2: { parents: ['c1'] } }, refs: { 'refs/tags/v1': 'c1' }, HEAD: 'ref: refs/heads/main' }], ['c2']],
    ],
    hints: ['Start a single walk from every ref value plus the HEAD commit.', 'An unborn HEAD resolves to nothing; skip it.'],
    why: 'Git keeps a commit alive only while something can reach it: a branch, a tag, HEAD, or (for a while) the reflog. In the second case the experiment is safe only as long as HEAD sits on it. Tags count as roots too, which is why the tagged `c1` survives in the last case.',
    skills: ['version-control'],
    reviewOf: `${C}/refs-head/run-session`,
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const revisions = lesson('revisions-reset', 'Revisions, Reset and the Reflog', `
## Naming commits without ids

Typing hashes is slow, so git has a small language for naming commits relative to a ref:

| syntax | meaning |
|---|---|
| \`HEAD~3\` | follow the **first** parent three times |
| \`HEAD^\` or \`HEAD^1\` | the first parent |
| \`HEAD^2\` | the **second** parent (only merges have one) |
| \`HEAD~\` | same as \`HEAD~1\` |
| \`main~2^2\` | two first-parents back from main, then that commit's second parent |

\`~n\` walks *down the main line*; \`^n\` picks *which parent*. They chain from left to right.

### Worked example

History: \`a <- b <- c <- m <- d\`, where merge \`m\` has parents \`[c, f]\` and \`f\` branched from \`b\`. \`main\` points at \`d\`.

1. \`main\` is \`d\`.
2. \`main~1\` is \`m\` (first parent of \`d\`).
3. \`main~1^2\` is \`f\` (second parent of \`m\`).
4. \`main~1^2~1\` is \`b\` (first parent of \`f\`).
5. \`main^2\` does not exist: \`d\` has only one parent.

### Reset moves a branch

\`git reset <target>\` moves the **current branch** to another commit, and then optionally makes the index and working tree match it:

- \`--soft\`: move the branch only. Your changes stay staged.
- \`--mixed\` (default): move the branch and reset the index. Changes stay in your files, unstaged.
- \`--hard\`: move the branch and reset the index **and** the working tree. Uncommitted changes are gone.

### The reflog is your undo history

Every time HEAD moves (commit, reset, switch, rebase), git appends an entry to the **reflog**. \`HEAD@{0}\` is where HEAD is now, \`HEAD@{1}\` where it was one move ago. After a bad \`reset --hard\`, the "lost" commit is still listed there, and \`git reset --hard HEAD@{1}\` brings it back.

### Common mistakes

- Reading \`HEAD^2\` as "two commits back". That is \`HEAD~2\`. \`^2\` is the second parent.
- Using \`--hard\` to "undo a commit" while you have uncommitted edits. They are not in the reflog, because they were never committed.
- Resetting a branch that others have already pulled. The old commits come back the next time they push.
`, [
  quiz({
    slug: 'quiz-tilde-caret',
    prompt: '`HEAD` is a merge commit. What is the difference between `HEAD~2` and `HEAD^2`?',
    options: [
      '`HEAD~2` is the first parent\'s first parent; `HEAD^2` is the second parent of HEAD',
      'They are the same commit',
      '`HEAD~2` is the second parent of HEAD; `HEAD^2` is the first parent\'s first parent',
      '`HEAD^2` is invalid syntax',
    ],
    answer: 0,
    hints: ['`~` walks back; `^` picks a parent.'],
    explanation: '`~n` follows the first parent n times, walking down the main line. `^n` selects the nth parent of one commit, so `^2` is the branch a merge brought in.',
  }),
  outputEx({
    slug: 'output-reset-modes',
    prompt: 'This simulates `git reset` in each mode starting from the same state. Predict the output.',
    code: code`
      const target = { 'a.txt': 'v1' };
      const start = { tip: 'c2', index: { 'a.txt': 'v2' }, working: { 'a.txt': 'v3' } };
      function reset(state, mode) {
        const next = { ...state, tip: 'c1' };
        if (mode !== 'soft') next.index = { ...target };
        if (mode === 'hard') next.working = { ...target };
        return next;
      }
      for (const mode of ['soft', 'mixed', 'hard']) {
        const s = reset(start, mode);
        console.log(mode, s.tip, s.index['a.txt'], s.working['a.txt']);
      }`,
    hints: ['Soft touches one thing, mixed two, hard three.'],
    explanation: 'All three modes move the branch to `c1`. `--soft` leaves the index (`v2`) and working tree (`v3`) alone. `--mixed` also resets the index to the target snapshot (`v1`). `--hard` resets both, so the uncommitted `v3` is gone for good.',
    skills: ['version-control'],
  }),
  stepsEx({
    slug: 'worked-resolve-revision',
    title: 'Resolving main~1^2~1',
    prompt: 'History: `a <- b <- c <- m <- d`, merge `m` has parents `["c", "f"]`, and `f` has parent `b`. `main` points at `d`. Resolve `main~1^2~1` step by step.',
    steps: [
      { text: 'Split the revision into a base and steps: base `main`, then `~1`, `^2`, `~1`. Resolve the base: `refs/heads/main` is `d`.',
        question: 'What is `main~1`?', options: ['m', 'c', 'f'], answer: 0 },
      { text: '`~1` follows the first parent once: `d` has parents `["m"]`, so we are at `m`.',
        question: 'Now apply `^2`. Where are we?', options: ['f, the second parent of m', 'c, two commits back', 'b'], answer: 0 },
      { text: '`^2` picks the second entry of `m.parents`, which is `f`.',
        question: 'Finally apply `~1`. What is the result?', options: ['b', 'c', 'a'], answer: 0 },
      { text: '`f` has one parent, `b`, so `main~1^2~1` resolves to `b`. If any step asked for a parent that does not exist (for example `main^2`, since `d` has one parent), the whole revision is invalid.' },
    ],
    hints: ['Apply the steps strictly from left to right.'],
    explanation: 'A revision is a base ref followed by a chain of parent selections. Resolving it is a loop: `~n` repeats "first parent" n times, and `^n` indexes the parent list once.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'parse-revision', title: 'Parse revision syntax',
    prompt: [
      'Export `parseRevision(rev)` returning `{ base, steps }`.',
      '- `base` is everything before the first `~` or `^`. `"@"` is an alias for `"HEAD"`.',
      '- `steps` is an array of `[op, n]` pairs, where `op` is `"~"` or `"^"`. A missing number means 1, so `HEAD^^` gives two `["^", 1]` steps.',
    ].join('\n'),
    fn: 'parseRevision', params: 'rev',
    sol: code`
      export function parseRevision(rev) {
        const m = rev.match(/^([^~^]*)(.*)$/);
        const base = m[1] === '@' ? 'HEAD' : m[1];
        const steps = [];
        for (const [, op, num] of m[2].matchAll(/([~^])(\\d*)/g)) steps.push([op, num === '' ? 1 : Number(num)]);
        return { base, steps };
      }`,
    cases: [
      [['HEAD~3'], { base: 'HEAD', steps: [['~', 3]] }],
      [['main~1^2~1'], { base: 'main', steps: [['~', 1], ['^', 2], ['~', 1]] }],
      [['HEAD^^'], { base: 'HEAD', steps: [['^', 1], ['^', 1]] }],
      [['@~'], { base: 'HEAD', steps: [['~', 1]] }],
      [['v1.2'], { base: 'v1.2', steps: [] }],
      [['feature/login^0'], { base: 'feature/login', steps: [['^', 0]] }],
      [['HEAD~12'], { base: 'HEAD', steps: [['~', 12]] }],
    ],
    hints: ['Split at the first `~` or `^` with a regex like `/^([^~^]*)(.*)$/`.', 'Then scan the rest with `/([~^])(\\d*)/g`.'],
    why: 'Separating parsing from resolving keeps both simple. The regex reads the base up to the first operator, then each operator with its optional count. `^0` is legal and means "this commit itself", which is useful to turn a branch name into a plain commit.',
    skills: ['version-control', 'regex-basics'],
  }),
  drill({
    slug: 'reset-to', title: 'Soft, mixed and hard reset',
    prompt: [
      'Export `resetTo(state, commits, mode, target)`. `state` is `{ tip, index, working }` (the current branch tip and two snapshots), and `commits[target].tree` is the target commit\'s snapshot. Return a new state:',
      '- `"soft"`: only `tip` becomes `target`.',
      '- `"mixed"`: also replace `index` with a copy of the target tree.',
      '- `"hard"`: also replace `working` with a copy of the target tree.',
    ].join('\n'),
    fn: 'resetTo', params: 'state, commits, mode, target',
    sol: code`
      export function resetTo(state, commits, mode, target) {
        const tree = commits[target].tree;
        const next = { ...state, tip: target };
        if (mode === 'mixed' || mode === 'hard') next.index = { ...tree };
        if (mode === 'hard') next.working = { ...tree };
        return next;
      }`,
    cases: [
      [[{ tip: 'c2', index: { 'a.txt': '2' }, working: { 'a.txt': '3' } }, { c1: { tree: { 'a.txt': '1' } } }, 'soft', 'c1'],
        { tip: 'c1', index: { 'a.txt': '2' }, working: { 'a.txt': '3' } }],
      [[{ tip: 'c2', index: { 'a.txt': '2' }, working: { 'a.txt': '3' } }, { c1: { tree: { 'a.txt': '1' } } }, 'mixed', 'c1'],
        { tip: 'c1', index: { 'a.txt': '1' }, working: { 'a.txt': '3' } }],
      [[{ tip: 'c2', index: { 'a.txt': '2', 'b.txt': 'b' }, working: { 'a.txt': '3', 'b.txt': 'b' } }, { c1: { tree: { 'a.txt': '1' } } }, 'hard', 'c1'],
        { tip: 'c1', index: { 'a.txt': '1' }, working: { 'a.txt': '1' } }],
    ],
    hints: ['Start from `{ ...state, tip: target }` and add more as the mode requires.', "\"mixed\" adds `index: { ...commits[target].tree }`; \"hard\" adds that and `working: { ...commits[target].tree }`. Copy the tree each time so the commit's snapshot is never shared."],
    why: 'The three modes are cumulative: each one resets one more area. That is why `git reset --soft HEAD~1` is the gentle way to "uncommit" and re-commit differently, while `--hard` throws away everything not committed, including `b.txt` in the third case.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'reflog-lines', title: 'Print the reflog',
    prompt: 'Export `reflogLines(moves)`. `moves` lists HEAD movements oldest first as `{ to, action }`. Return the lines `git reflog` would print, newest first: `"<to> HEAD@{<n>}: <action>"`, where the newest entry is `HEAD@{0}`.',
    fn: 'reflogLines', params: 'moves',
    sol: code`
      export function reflogLines(moves) {
        return moves
          .slice()
          .reverse()
          .map((m, n) => m.to + ' HEAD@{' + n + '}: ' + m.action);
      }`,
    cases: [
      [[[{ to: 'c1', action: 'commit (initial): init' }, { to: 'c2', action: 'commit: Add login' }, { to: 'c1', action: 'reset: moving to HEAD~1' }]],
        ['c1 HEAD@{0}: reset: moving to HEAD~1', 'c2 HEAD@{1}: commit: Add login', 'c1 HEAD@{2}: commit (initial): init']],
      [[[{ to: 'a', action: 'checkout: moving from main to dev' }]], ['a HEAD@{0}: checkout: moving from main to dev']],
      [[[]], []],
    ],
    hints: ['Copy before reversing; `reverse()` mutates.', 'The index after reversing is the `n` in `HEAD@{n}`.'],
    why: '`HEAD@{n}` counts moves back from now, so numbering starts at the newest entry. The reset in the first case is the classic rescue: `c2` is gone from the branch, but the reflog still shows it at `HEAD@{1}`.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'recoverable-commits', title: 'What can the reflog rescue?',
    prompt: 'Export `recoverable(repo, reflog)`. `reflog` is an array of commit ids, newest first (where HEAD has been). Return the ids from the reflog that are **not** reachable from any ref in `repo.refs`, each once, in reflog order (newest first).',
    fn: 'recoverable', params: 'repo, reflog',
    sol: code`
      export function recoverable(repo, reflog) {
        const seen = new Set();
        const stack = Object.values(repo.refs);
        while (stack.length) {
          const id = stack.pop();
          if (seen.has(id)) continue;
          seen.add(id);
          stack.push(...repo.commits[id].parents);
        }
        const out = [];
        for (const id of reflog) if (!seen.has(id) && !out.includes(id)) out.push(id);
        return out;
      }`,
    cases: [
      [[{ commits: { c1: { parents: [] }, c2: { parents: ['c1'] }, c3: { parents: ['c2'] } }, refs: { 'refs/heads/main': 'c1' } }, ['c1', 'c3', 'c2', 'c1']], ['c3', 'c2']],
      [[REV_REPO, ['d', 'm', 'c']], []],
      [[{ commits: { c1: { parents: [] }, x: { parents: ['c1'] }, y: { parents: ['c1'] } }, refs: { 'refs/heads/main': 'c1' } }, ['y', 'x', 'y', 'c1']], ['y', 'x']],
    ],
    hints: ['First mark everything reachable from the refs.', 'Then keep reflog ids that were not marked, skipping repeats.'],
    why: 'A commit is only lost when no ref reaches it, and the reflog is the list of places to look. In the first case `git reset --hard c1` stranded `c3` and `c2`, and `git branch rescue c3` would bring both back, because `c2` is an ancestor of `c3`.',
    skills: ['version-control'],
  }),
  parsonsEx({
    slug: 'parsons-apply-steps', title: 'Apply revision steps',
    prompt: 'Arrange the lines into `applySteps(commits, id, steps)`, which walks `[op, n]` steps from commit `id` and returns `null` if a parent is missing.',
    lines: [
      'function applySteps(commits, id, steps) {',
      '  for (const [op, n] of steps) {',
      "    if (op === '~') {",
      '      for (let i = 0; i < n && id; i++) id = commits[id].parents[0] ?? null;',
      '    } else if (n > 0) {',
      '      id = commits[id].parents[n - 1] ?? null;',
      '    }',
      '    if (!id) return null;',
      '  }',
      '  return id;',
      '}',
    ],
    distractors: ['      id = commits[id].parents[n] ?? null;'],
    hints: ['`^1` is the first parent, which lives at index 0.'],
    explanation: '`~n` loops over first parents, and `^n` indexes the parent list once, with `^0` leaving the commit unchanged. The null check after each step stops the walk as soon as a parent is missing. The distractor indexes `parents[n]`, so `^1` would wrongly pick the second parent.',
  }),
  spotEx({
    slug: 'spot-tilde-index', title: 'HEAD~2 lands on a merged branch',
    prompt: 'On a history where `HEAD` is a merge, `resolve(commits, "m", "~", 2)` returns a commit from the merged feature branch instead of two steps down the main line. Click the buggy line.',
    code: code`
      function resolve(commits, id, op, n) {
        if (op === '^') return commits[id].parents[n - 1] ?? null;
        if (op === '~') {
          return commits[id].parents[n - 1] ?? null;
        }
        return null;
      }`,
    bugLines: [4],
    hints: ['`~2` means "first parent, twice". What does line 4 do instead?'],
    explanation: 'Line 4 treats `~n` like `^n` and picks the nth parent, so `~2` on a merge returns the second parent. `~n` must follow `parents[0]` n times in a loop. Line 2 is correct for `^`.',
    skills: ['debugging', 'version-control'],
  }),
  fillEx({
    slug: 'fill-reset-reflog', title: 'Undo commands',
    prompt: 'Fill in the commands described by the comments.',
    template: '# undo the last commit but keep its changes staged\ngit reset --___ HEAD~1\n# list where HEAD has been\ngit ___\n# go back to where HEAD was two moves ago\ngit reset --hard HEAD@{___}\n# undo a pushed commit safely with a new commit\ngit ___ a1b2c3d',
    blanks: [['soft'], ['reflog'], ['2'], ['revert']],
    hints: ['`HEAD@{0}` is now.'],
    explanation: '`--soft` moves only the branch, leaving the changes staged. `git reflog` lists HEAD movements, and `HEAD@{2}` is two moves ago. `git revert` adds an inverse commit, which is safe on branches other people use.',
  }),
  tested({
    slug: 'rev-list', title: 'Challenge: commit ranges', difficulty: 3,
    prompt: [
      'Export `revList(repo, spec)` returning commit ids sorted by `time`, newest first. Revisions inside `spec` use the syntax from this lesson (a base of `HEAD`, a branch, a tag, or a commit id, followed by `~n` / `^n` steps).',
      '- `"X"`: everything reachable from X.',
      '- `"A..B"`: reachable from B but not from A.',
      '- `"A...B"`: reachable from exactly one of A and B (symmetric difference).',
      '- `"^A B"` (space-separated tokens): reachable from every token without `^`, minus everything reachable from tokens with a `^` prefix.',
      'Throw an Error if any revision does not resolve.',
    ].join('\n'),
    fn: 'revList', params: 'repo, spec',
    sol: code`
      function resolve(repo, rev) {
        const m = rev.match(/^([^~^]*)(.*)$/);
        const base = m[1] === '@' ? 'HEAD' : m[1];
        let id = null;
        if (base === 'HEAD') id = repo.HEAD.startsWith('ref: ') ? repo.refs[repo.HEAD.slice(5)] : repo.HEAD;
        else if ('refs/heads/' + base in repo.refs) id = repo.refs['refs/heads/' + base];
        else if ('refs/tags/' + base in repo.refs) id = repo.refs['refs/tags/' + base];
        else if (base in repo.commits) id = base;
        for (const [, op, num] of m[2].matchAll(/([~^])(\\d*)/g)) {
          const n = num === '' ? 1 : Number(num);
          if (!id) break;
          if (op === '~') for (let i = 0; i < n && id; i++) id = repo.commits[id].parents[0] ?? null;
          else if (n > 0) id = repo.commits[id].parents[n - 1] ?? null;
        }
        if (!id) throw new Error('bad revision: ' + rev);
        return id;
      }
      function reach(repo, id) {
        const seen = new Set();
        const stack = [id];
        while (stack.length) {
          const c = stack.pop();
          if (seen.has(c)) continue;
          seen.add(c);
          stack.push(...repo.commits[c].parents);
        }
        return seen;
      }
      export function revList(repo, spec) {
        let include = new Set();
        let exclude = new Set();
        if (spec.includes('...')) {
          const [a, b] = spec.split('...').map((r) => reach(repo, resolve(repo, r)));
          include = new Set([...a].filter((x) => !b.has(x)).concat([...b].filter((x) => !a.has(x))));
        } else if (spec.includes('..')) {
          const [a, b] = spec.split('..');
          exclude = reach(repo, resolve(repo, a));
          include = reach(repo, resolve(repo, b));
        } else {
          for (const token of spec.trim().split(/\\s+/)) {
            const target = token.startsWith('^') ? exclude : include;
            for (const id of reach(repo, resolve(repo, token.replace(/^\\^/, '')))) target.add(id);
          }
        }
        return [...include].filter((id) => !exclude.has(id)).sort((x, y) => repo.commits[y].time - repo.commits[x].time);
      }`,
    pre: `const R = ${JSON.stringify(REV_REPO)};`,
    tests: [
      ['a single revision lists its history', `assert.deepStrictEqual(mod.revList(R, 'feature'), ['f', 'b', 'a']);
assert.deepStrictEqual(mod.revList(R, 'v1'), ['b', 'a']);`],
      ['two dots subtract', `assert.deepStrictEqual(mod.revList(R, 'feature..main'), ['d', 'm', 'c']);
assert.deepStrictEqual(mod.revList(R, 'main..feature'), []);
assert.deepStrictEqual(mod.revList(R, 'HEAD~2..HEAD'), ['d', 'm', 'f']);`],
      ['three dots give the symmetric difference', `assert.deepStrictEqual(mod.revList(R, 'c...f'), ['f', 'c']);`],
      ['caret tokens exclude', `assert.deepStrictEqual(mod.revList(R, '^v1 HEAD~1'), ['m', 'f', 'c']);
assert.deepStrictEqual(mod.revList(R, '^main~1^2 main~1^1'), ['c']);`],
      ['bad revisions throw', `assert.throws(() => mod.revList(R, 'main^2'));
assert.throws(() => mod.revList(R, 'nope..main'));`],
    ],
    hints: [
      'Write `resolve(repo, rev)` (base lookup plus steps) and `reach(repo, id)` first.',
      'Check for `...` before `..`, since a three-dot spec also contains two dots.',
      'A leading `^` on a token means exclude, which is different from a `^` after a name.',
    ],
    why: 'Every range form is set arithmetic on reachability: two dots subtract, three dots take the symmetric difference, and `^` tokens build the exclude set. `HEAD~2..HEAD` includes `f` because the merge brought it in, even though it is not on the first-parent line. Distinguishing a leading `^` (exclude) from a trailing `^2` (second parent) is the subtle part of git\'s syntax.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'resolve-revision', title: 'Resolve a revision to a commit',
    prompt: [
      'Export `resolveRevision(repo, rev)` returning a commit id, or `null` if the revision does not resolve.',
      'Resolve the base in this order: `HEAD` (or `@`), a branch `refs/heads/<base>`, a tag `refs/tags/<base>`, then a commit id in `repo.commits`. Then apply each step: `~n` follows the first parent n times, `^n` takes the nth parent (`^0` is the commit itself). A missing number means 1.',
    ].join('\n'),
    fn: 'resolveRevision', params: 'repo, rev',
    sol: code`
      export function resolveRevision(repo, rev) {
        const m = rev.match(/^([^~^]*)(.*)$/);
        const base = m[1] === '@' ? 'HEAD' : m[1];
        let id = null;
        if (base === 'HEAD') id = repo.HEAD.startsWith('ref: ') ? repo.refs[repo.HEAD.slice(5)] ?? null : repo.HEAD;
        else if ('refs/heads/' + base in repo.refs) id = repo.refs['refs/heads/' + base];
        else if ('refs/tags/' + base in repo.refs) id = repo.refs['refs/tags/' + base];
        else if (base in repo.commits) id = base;
        for (const [, op, num] of m[2].matchAll(/([~^])(\\d*)/g)) {
          if (!id) return null;
          const n = num === '' ? 1 : Number(num);
          if (op === '~') for (let i = 0; i < n && id; i++) id = repo.commits[id].parents[0] ?? null;
          else if (n > 0) id = repo.commits[id].parents[n - 1] ?? null;
        }
        return id;
      }`,
    cases: [
      [[REV_REPO, 'HEAD'], 'd'],
      [[REV_REPO, 'HEAD~2'], 'c'],
      [[REV_REPO, 'HEAD^^'], 'c'],
      [[REV_REPO, 'main~1^2'], 'f'],
      [[REV_REPO, '@~^2~1'], 'b'],
      [[REV_REPO, 'HEAD^2'], null],
      [[REV_REPO, 'v1~1'], 'a'],
      [[REV_REPO, 'v1~5'], null],
      [[REV_REPO, 'feature^0'], 'f'],
      [[REV_REPO, 'c'], 'c'],
      [[REV_REPO, 'zzz'], null],
    ],
    hints: ['Parse with the regex from `parseRevision`, resolve the base, then loop over the steps.', 'Return `null` as soon as `id` becomes null.'],
    why: 'Resolution is a base lookup followed by a walk, and branches win over tags of the same name just as in git. Returning `null` on the first missing parent covers both `HEAD^2` on a non-merge and walking past the root. The range challenge reuses exactly this function for each side.',
    skills: ['version-control'],
    reviewOf: `${C}/revisions-reset/rev-list`,
  }),
]);

export default module_('branches-refs', 'Branches, HEAD & Refs', [refs, revisions]);
