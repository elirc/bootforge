import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested, dag } from './_kit.mjs';

const C = 'git-workflow/commits-snapshots';

// ---------------------------------------------------------------- Lesson 1

const snapshots = lesson('snapshots-index', 'Snapshots, Hashes and the Staging Area', `
## What a commit really is

Many people picture git as a pile of diffs. It is not. **Each commit records a full snapshot** of every tracked file, plus the id of its parent commit(s), an author, a date, and a message. Diffs are computed on demand by comparing two snapshots.

Snapshots stay cheap because of **content addressing**. Git stores each file's content as a *blob* whose id is a SHA-1 hash of the bytes (with a small header). Two files with identical content, in any commit, share one blob. A snapshot is really a table from path to blob id.

In this course git is never run. A snapshot is a plain object such as \`{ 'README.md': '# App', 'src/app.js': 'run()' }\`, and you write the logic git uses.

### The three areas

| area | what it holds |
|---|---|
| **HEAD** | the snapshot of the commit you are on |
| **index** (staging area) | the snapshot your *next* commit will record |
| **working tree** | the files on disk that you edit |

\`git add\` copies a file from the working tree into the index. \`git commit\` turns the index into a new snapshot. \`git status\` compares the areas pairwise.

### Worked example: git status

\`\`\`js
const head    = { 'a.txt': 'one' };
const index   = { 'a.txt': 'two', 'b.txt': 'new' };
const working = { 'a.txt': 'three', 'b.txt': 'new', 'c.txt': 'draft' };
\`\`\`

1. **Staged** changes compare HEAD with the index: \`a.txt\` was modified and \`b.txt\` was added.
2. **Unstaged** changes compare the index with the working tree, for tracked paths only: \`a.txt\` changed again.
3. **Untracked** files exist in the working tree but not in the index: \`c.txt\`.

So \`a.txt\` shows up twice. Its staged version is \`'two'\`, and \`'three'\` will not be committed until you add it again.

### Common mistakes

- Thinking \`git add\` is "start tracking" only. It stages the file's content **as it is right now**. Edits made afterwards need another add.
- Comparing the working tree with HEAD to find unstaged changes. Unstaged means "different from the index".
- Expecting an untracked file to be committed by \`git commit -a\`. The \`-a\` flag only stages files git already tracks.
`, [
  quiz({
    slug: 'quiz-commit-contents',
    prompt: 'What does a git commit object record?',
    options: [
      'A snapshot of the tracked files, the parent commit id(s), author, date, and message',
      'Only the lines that changed since the previous commit',
      'A copy of the whole working tree, including untracked files, compressed into one archive',
      'The branch name it was created on',
    ],
    answer: 0,
    hints: ['Think about how `git checkout <old-commit>` can restore every file instantly.'],
    explanation: 'A commit points at a tree (the snapshot), its parents, and metadata. Diffs are computed by comparing snapshots. Untracked files are never part of a commit, and branch names live in refs, not in commits.',
  }),
  flashcard({
    slug: 'card-three-areas',
    front: 'Name git\'s three areas and what each one holds.',
    back: '**HEAD**: the snapshot of the current commit. **Index** (staging area): the snapshot the next commit will record. **Working tree**: the files you edit on disk.',
    explanation: '`git add` moves content from the working tree into the index, and `git commit` turns the index into a new commit.',
  }),
  stepsEx({
    slug: 'worked-add-commit',
    title: 'Tracing add and commit',
    prompt: 'Start with `head = { "a.txt": "v1" }`, `index = { "a.txt": "v1" }`, `working = { "a.txt": "v1" }`. Follow each command and predict the areas.',
    steps: [
      { text: 'You edit the file on disk: `working["a.txt"]` becomes `"v2"`. HEAD and the index still hold `"v1"`.',
        question: 'You now run `git add a.txt`. Which area changes?', options: ['The index gets "v2"', 'HEAD gets "v2"', 'Nothing changes until you commit'], answer: 0 },
      { text: '`git add` copies the working version into the index, so `index["a.txt"]` is `"v2"`. You keep editing: `working["a.txt"]` becomes `"v3"`.',
        question: 'You run `git commit -m "Update a"` now. What content does the new commit record for a.txt?', options: ['"v2"', '"v3"', '"v1"'], answer: 0 },
      { text: 'The commit records the index, which still holds `"v2"`. HEAD now points at a commit whose snapshot has `"v2"`.',
        question: 'What does `git status` report for a.txt after the commit?', options: ['Modified, not staged (the working tree has "v3")', 'Nothing to commit', 'Staged for commit, because `git add` already ran on "v3"'], answer: 0 },
      { text: 'HEAD and the index both hold `"v2"`, so nothing is staged. The working tree holds `"v3"`, which differs from the index, so the file is *modified, not staged*. Running `git add a.txt` again would stage `"v3"`.' },
    ],
    hints: ['`git add` copies a moment in time, not a live link to the file.'],
    explanation: 'Each command moves content one step: edit changes the working tree, add copies it into the index, and commit snapshots the index. Content edited after an add is not committed until it is added again.',
    skills: ['version-control'],
  }),
  tested({
    slug: 'hash-blob', title: 'Hash a blob like git does', difficulty: 1,
    prompt: [
      'Git names file content by hashing it. The blob id is the SHA-1 (hex) of the header `"blob <size>\\0"` followed by the content, where `<size>` is the content length in **bytes** (UTF-8) and `\\0` is a NUL character.',
      '',
      'Export `hashBlob(content)` returning that 40-character hex id. Use `createHash` from `node:crypto`. (This matches what `git hash-object` prints.)',
    ].join('\n'),
    fn: 'hashBlob',
    starter: "import { createHash } from 'node:crypto';\n\nexport function hashBlob(content) {\n  // your code here\n}\n",
    sol: code`
      import { createHash } from 'node:crypto';

      export function hashBlob(content) {
        const body = Buffer.from(content, 'utf8');
        const header = Buffer.from('blob ' + body.length + '\\0', 'utf8');
        return createHash('sha1').update(Buffer.concat([header, body])).digest('hex');
      }`,
    tests: [
      ['empty content', `assert.equal(mod.hashBlob(''), 'e69de29bb2d1d6434b8b29ae775ad8c2e48c5391');`],
      ['hello with a newline', `assert.equal(mod.hashBlob('hello\\n'), 'ce013625030ba8dba906f756967f9e9ca394464a');`],
      ['hello world', `assert.equal(mod.hashBlob('hello world\\n'), '3b18e512dba79e4c8300dd08aeb37f8e728b8dad');`],
      ['size counts bytes, not characters', `const { createHash } = await import('node:crypto');
const expected = createHash('sha1').update(Buffer.concat([Buffer.from('blob 6\\0'), Buffer.from('café\\n')])).digest('hex');
assert.equal(mod.hashBlob('café\\n'), expected, '"café\\\\n" is 5 characters but 6 bytes in UTF-8');`],
    ],
    hints: ['Build the header and the body as Buffers, then concatenate.', '`Buffer.from(content).length` gives the byte length.'],
    why: 'The blob id depends only on the bytes, so identical content always gets the same id, in any file and any commit. That is why git can store a full snapshot per commit without copying unchanged files. Counting bytes rather than characters matters for any non-ASCII text.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'count-blobs', title: 'How many blobs are stored?', difficulty: 1,
    prompt: 'Export `countBlobs(snapshots)`. `snapshots` is an array of snapshot objects (`{ path: content }`), one per commit. Because blobs are content-addressed, each distinct content string is stored once, no matter how many paths or commits use it. Return the number of distinct contents.',
    fn: 'countBlobs', params: 'snapshots',
    sol: code`
      export function countBlobs(snapshots) {
        const seen = new Set();
        for (const snap of snapshots) for (const content of Object.values(snap)) seen.add(content);
        return seen.size;
      }`,
    cases: [
      [[[{ 'a.txt': 'one', 'b.txt': 'two' }]], 2],
      [[[{ 'a.txt': 'one' }, { 'a.txt': 'one', 'b.txt': 'two' }, { 'a.txt': 'three', 'b.txt': 'two' }]], 3],
      [[[{ 'a.txt': 'same', 'copy.txt': 'same' }]], 1],
      [[[]], 0],
      [[[{ 'x': '' }, { 'y': '' }]], 1],
    ],
    hints: ['Collect every content string in a `Set`.'],
    why: 'Three commits of a two-file project would naively store six file copies, but content addressing stores each distinct version once. Unchanged files cost nothing in a new commit, which is what makes full snapshots practical.',
    skills: ['version-control', 'data-transformation'],
  }),
  drill({
    slug: 'diff-snapshots', title: 'Compare two snapshots',
    prompt: 'Export `diffSnapshots(before, after)`. Return an array of `{ path, change }` where `change` is `"added"`, `"modified"`, or `"deleted"`, sorted by path. Unchanged paths are left out.',
    fn: 'diffSnapshots', params: 'before, after',
    sol: code`
      export function diffSnapshots(before, after) {
        const paths = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
        const out = [];
        for (const path of paths) {
          if (!(path in before)) out.push({ path, change: 'added' });
          else if (!(path in after)) out.push({ path, change: 'deleted' });
          else if (before[path] !== after[path]) out.push({ path, change: 'modified' });
        }
        return out;
      }`,
    cases: [
      [[{ 'a.txt': '1' }, { 'a.txt': '2' }], [{ path: 'a.txt', change: 'modified' }]],
      [[{ 'b.txt': 'x' }, { 'a.txt': 'y', 'b.txt': 'x' }], [{ path: 'a.txt', change: 'added' }]],
      [[{ 'a.txt': '1', 'z.txt': '9' }, { 'z.txt': '8' }], [{ path: 'a.txt', change: 'deleted' }, { path: 'z.txt', change: 'modified' }]],
      [[{ 'a.txt': '' }, { 'a.txt': '' }], []],
      [[{ 'a.txt': '' }, {}], [{ path: 'a.txt', change: 'deleted' }]],
    ],
    hints: ['Visit the union of paths from both sides, sorted.', 'Use `in` rather than truthiness: an empty file has content `""`.'],
    why: 'A diff is derived by comparing two snapshots path by path. Using `in` instead of a truthy check keeps empty files from being mistaken for missing ones, and sorting gives the stable order that `git status` and `git diff --name-status` show.',
    skills: ['version-control', 'data-transformation'],
  }),
  drill({
    slug: 'stage-file', title: 'git add, as a function',
    prompt: 'Export `stageFile(index, working, path)` returning a **new** index. If `path` exists in the working tree, copy its content into the index. If it is missing from the working tree but present in the index, the file was deleted, so remove it from the index (that stages the deletion). If it is in neither, return `null` (git reports "pathspec did not match any files"). Never mutate the inputs.',
    fn: 'stageFile', params: 'index, working, path',
    sol: code`
      export function stageFile(index, working, path) {
        if (path in working) return { ...index, [path]: working[path] };
        if (!(path in index)) return null;
        const next = { ...index };
        delete next[path];
        return next;
      }`,
    cases: [
      [[{ 'a.txt': 'v1' }, { 'a.txt': 'v2' }, 'a.txt'], { 'a.txt': 'v2' }],
      [[{}, { 'new.txt': 'hi' }, 'new.txt'], { 'new.txt': 'hi' }],
      [[{ 'a.txt': 'v1', 'old.txt': 'x' }, { 'a.txt': 'v1' }, 'old.txt'], { 'a.txt': 'v1' }],
      [[{ 'a.txt': 'v1' }, { 'a.txt': 'v1' }, 'ghost.txt'], null],
      [[{ 'a.txt': 'v1', 'b.txt': 'b' }, { 'a.txt': 'v9', 'b.txt': 'changed' }, 'a.txt'], { 'a.txt': 'v9', 'b.txt': 'b' }],
    ],
    hints: ['Check the working tree first, then the index.', 'Copy with spread before deleting a key.'],
    why: '`git add` makes the index match the working tree for one path, and a deleted file is matched by removing it. Only the named path changes: other modified files stay unstaged, which is what lets you build a focused commit.',
    skills: ['version-control', 'immutability'],
  }),
  drill({
    slug: 'git-status', title: 'Compute git status',
    prompt: [
      'Export `status(head, index, working)`, three snapshots. Return `{ staged, unstaged, untracked }`, each an array sorted by path:',
      '- `staged`: differences from HEAD to the index, as `"A path"`, `"M path"`, or `"D path"`.',
      '- `unstaged`: differences from the index to the working tree, **for paths in the index only**, as `"M path"` or `"D path"`.',
      '- `untracked`: paths in the working tree that are not in the index (just the path).',
    ].join('\n'),
    fn: 'status', params: 'head, index, working',
    sol: code`
      export function status(head, index, working) {
        const staged = [];
        const unstaged = [];
        const untracked = [];
        const all = [...new Set([...Object.keys(head), ...Object.keys(index), ...Object.keys(working)])].sort();
        for (const p of all) {
          if (!(p in head) && p in index) staged.push('A ' + p);
          else if (p in head && !(p in index)) staged.push('D ' + p);
          else if (p in head && head[p] !== index[p]) staged.push('M ' + p);
          if (p in index && !(p in working)) unstaged.push('D ' + p);
          else if (p in index && index[p] !== working[p]) unstaged.push('M ' + p);
          if (p in working && !(p in index)) untracked.push(p);
        }
        return { staged, unstaged, untracked };
      }`,
    cases: [
      [[{ 'a.txt': 'one' }, { 'a.txt': 'two', 'b.txt': 'new' }, { 'a.txt': 'three', 'b.txt': 'new', 'c.txt': 'draft' }],
        { staged: ['M a.txt', 'A b.txt'], unstaged: ['M a.txt'], untracked: ['c.txt'] }],
      [[{ 'a.txt': '1' }, { 'a.txt': '1' }, { 'a.txt': '1' }], { staged: [], unstaged: [], untracked: [] }],
      [[{ 'a.txt': '1', 'b.txt': '2' }, { 'a.txt': '1' }, { 'a.txt': '1', 'b.txt': '2' }], { staged: ['D b.txt'], unstaged: [], untracked: ['b.txt'] }],
      [[{ 'a.txt': '1' }, { 'a.txt': '1' }, {}], { staged: [], unstaged: ['D a.txt'], untracked: [] }],
      [[{}, {}, { 'z.txt': 'z', 'm.txt': 'm' }], { staged: [], unstaged: [], untracked: ['m.txt', 'z.txt'] }],
    ],
    hints: ['Walk the union of all paths once, in sorted order.', 'Staged compares HEAD with the index; unstaged compares the index with the working tree.'],
    why: 'Status is two pairwise diffs plus a list of paths the index does not know. The third case is `git rm --cached b.txt`: the deletion is staged, yet the file is still on disk, so it reappears as untracked.',
    skills: ['version-control'],
  }),
  parsonsEx({
    slug: 'parsons-diff-snapshots', title: 'Diff two snapshots',
    prompt: 'Arrange the lines into `diffSnapshots(before, after)`, which reports added, deleted, and modified paths in sorted order.',
    lines: [
      'function diffSnapshots(before, after) {',
      '  const paths = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();',
      '  const out = [];',
      '  for (const path of paths) {',
      "    if (!(path in before)) out.push({ path, change: 'added' });",
      "    else if (!(path in after)) out.push({ path, change: 'deleted' });",
      "    else if (before[path] !== after[path]) out.push({ path, change: 'modified' });",
      '  }',
      '  return out;',
      '}',
    ],
    distractors: ["    if (!before[path]) out.push({ path, change: 'added' });"],
    hints: ['An empty file has the content `""`. Which check treats it as missing?'],
    explanation: 'The union of paths covers files on either side, and the three branches classify each one. The distractor uses a truthy check, so an existing empty file would be reported as "added".',
  }),
  spotEx({
    slug: 'spot-status-unstaged', title: 'Staged change reported as unstaged',
    prompt: 'With `head = { a: "1" }`, `index = { a: "2" }`, and `working = { a: "2" }`, the user staged everything, yet `unstagedChanges` returns `["a"]` instead of `[]`. Click the buggy line.',
    code: code`
      function unstagedChanges(head, index, working) {
        const out = [];
        for (const path of Object.keys(index).sort()) {
          if (!(path in working)) out.push(path);
          else if (working[path] !== head[path]) out.push(path);
        }
        return out;
      }`,
    bugLines: [5],
    hints: ['Unstaged means different from which area?'],
    explanation: 'Line 5 compares the working tree with HEAD, so any committed-but-staged change looks unstaged. Unstaged changes are differences between the working tree and the **index**: `working[path] !== index[path]`.',
    skills: ['debugging', 'version-control'],
  }),
  fillEx({
    slug: 'fill-staging-commands', title: 'Staging commands',
    prompt: 'Fill in the git commands described by each comment.',
    template: '# stage the current content of notes.txt\ngit ___ notes.txt\n# unstage it again, keeping the edits on disk\ngit restore --___ notes.txt\n# throw away unstaged edits to notes.txt\ngit ___ notes.txt\n# record the index as a new commit\ngit ___ -m "Add notes"',
    blanks: [['add'], ['staged'], ['restore'], ['commit']],
    hints: ['`git restore` with no flag restores the working tree from the index.'],
    explanation: '`git add` copies working content into the index. `git restore --staged` copies HEAD\'s version back into the index, undoing the add. Plain `git restore` copies the index version over the working file, discarding unstaged edits. `git commit` snapshots the index.',
  }),
  matchEx({
    slug: 'match-area-commands', title: 'Which area does it change?',
    prompt: 'Match each command with what it changes.',
    pairs: [
      ['`git add file`', 'Index takes the working tree version'],
      ['`git commit`', 'A new commit records the index'],
      ['`git restore --staged file`', 'Index takes the HEAD version'],
      ['`git restore file`', 'Working file takes the index version'],
      ['`git rm --cached file`', 'Removed from the index, kept on disk'],
    ],
    hints: ['`--staged` targets the index; no flag targets the working tree.'],
    explanation: 'Every one of these commands copies content from one area into another, or removes a path from one. Knowing the direction of each copy is how you predict `git status` afterwards.',
  }),
  tested({
    slug: 'apply-command', title: 'Challenge: simulate the staging commands', difficulty: 3,
    prompt: [
      'Export `applyCommand(state, cmd)`. `state` is `{ head, index, working }` (three snapshots). Return a **new** state; never mutate the input.',
      '- `{ op: "add", path }`: copy the working version into the index, or remove the path from the index if it was deleted from the working tree. If it is in neither, throw an Error whose message includes the path.',
      '- `{ op: "restore", path }`: copy the index version over the working file. Throw if the path is not in the index.',
      '- `{ op: "restore-staged", path }`: copy the HEAD version into the index, or remove it from the index if HEAD does not have it.',
      '- `{ op: "rm-cached", path }`: remove the path from the index only.',
      '- `{ op: "commit" }`: set `head` to a copy of the index. Throw `"nothing to commit"` if the index already equals HEAD.',
    ].join('\n'),
    fn: 'applyCommand', params: 'state, cmd',
    sol: code`
      function without(obj, key) {
        const copy = { ...obj };
        delete copy[key];
        return copy;
      }
      function same(a, b) {
        const ka = Object.keys(a);
        return ka.length === Object.keys(b).length && ka.every((k) => k in b && a[k] === b[k]);
      }
      export function applyCommand(state, cmd) {
        const { head, index, working } = state;
        const p = cmd.path;
        switch (cmd.op) {
          case 'add':
            if (p in working) return { ...state, index: { ...index, [p]: working[p] } };
            if (p in index) return { ...state, index: without(index, p) };
            throw new Error('pathspec did not match: ' + p);
          case 'restore':
            if (!(p in index)) throw new Error('not in index: ' + p);
            return { ...state, working: { ...working, [p]: index[p] } };
          case 'restore-staged':
            return { ...state, index: p in head ? { ...index, [p]: head[p] } : without(index, p) };
          case 'rm-cached':
            return { ...state, index: without(index, p) };
          case 'commit':
            if (same(head, index)) throw new Error('nothing to commit');
            return { ...state, head: { ...index } };
          default:
            throw new Error('unknown op: ' + cmd.op);
        }
      }`,
    pre: `const S = () => ({ head: { 'a.txt': '1' }, index: { 'a.txt': '2' }, working: { 'a.txt': '3', 'new.txt': 'n' } });`,
    tests: [
      ['add stages the working version', `const s = S(); const r = mod.applyCommand(s, { op: 'add', path: 'a.txt' });
assert.deepStrictEqual(r.index, { 'a.txt': '3' });
assert.deepStrictEqual(s.index, { 'a.txt': '2' }, 'the input must not change');`],
      ['add of a deleted file stages the deletion; unknown paths throw', `const s = { head: { 'a.txt': '1' }, index: { 'a.txt': '1' }, working: {} };
assert.deepStrictEqual(mod.applyCommand(s, { op: 'add', path: 'a.txt' }).index, {});
assert.throws(() => mod.applyCommand(s, { op: 'add', path: 'ghost.txt' }), /ghost\\.txt/);`],
      ['restore copies index into working; throws for untracked', `const r = mod.applyCommand(S(), { op: 'restore', path: 'a.txt' });
assert.deepStrictEqual(r.working, { 'a.txt': '2', 'new.txt': 'n' });
assert.throws(() => mod.applyCommand(S(), { op: 'restore', path: 'new.txt' }));`],
      ['restore-staged copies HEAD into the index, or unstages a new file', `assert.deepStrictEqual(mod.applyCommand(S(), { op: 'restore-staged', path: 'a.txt' }).index, { 'a.txt': '1' });
const s = { head: {}, index: { 'n.txt': 'x' }, working: { 'n.txt': 'x' } };
assert.deepStrictEqual(mod.applyCommand(s, { op: 'restore-staged', path: 'n.txt' }).index, {});`],
      ['rm-cached keeps the working file', `const r = mod.applyCommand(S(), { op: 'rm-cached', path: 'a.txt' });
assert.deepStrictEqual(r.index, {}); assert.equal(r.working['a.txt'], '3');`],
      ['commit snapshots the index and refuses an empty commit', `const r = mod.applyCommand(S(), { op: 'commit' });
assert.deepStrictEqual(r.head, { 'a.txt': '2' });
assert.notEqual(r.head, r.index, 'head must be a copy, not the same object as the index');
assert.throws(() => mod.applyCommand(r, { op: 'commit' }), /nothing to commit/);`],
    ],
    hints: ['Write a small `without(obj, key)` helper that copies and deletes.', 'Compare HEAD and index by keys and values to detect an empty commit.', 'Each case returns `{ ...state, <one area>: newArea }`.'],
    why: 'Every staging command moves content between exactly two areas, so each branch rebuilds one area and keeps the others. Copying the index into HEAD, rather than sharing it, keeps a later add from silently changing the committed snapshot. Refusing an empty commit mirrors git\'s "nothing to commit" check.',
    skills: ['version-control', 'immutability'],
  }),
  drill({
    slug: 'commit-all', title: 'git commit -a',
    prompt: [
      'Export `commitAll(state)`, simulating `git commit -a`. `state` is `{ head, index, working }`.',
      '1. For every path **already in the index**: if it exists in the working tree, stage its working version; otherwise remove it from the index.',
      '2. Untracked files are ignored.',
      '3. If the resulting index equals HEAD, return `{ ...state, index, committed: false }`. Otherwise return `{ head: <copy of index>, index, working, committed: true }`.',
    ].join('\n'),
    fn: 'commitAll', params: 'state',
    sol: code`
      export function commitAll(state) {
        const { head, working } = state;
        const index = {};
        for (const p of Object.keys(state.index)) if (p in working) index[p] = working[p];
        const keys = Object.keys(index);
        const same = keys.length === Object.keys(head).length && keys.every((k) => k in head && head[k] === index[k]);
        if (same) return { ...state, index, committed: false };
        return { head: { ...index }, index, working, committed: true };
      }`,
    cases: [
      [[{ head: { 'a.txt': '1' }, index: { 'a.txt': '1' }, working: { 'a.txt': '2', 'new.txt': 'n' } }],
        { head: { 'a.txt': '2' }, index: { 'a.txt': '2' }, working: { 'a.txt': '2', 'new.txt': 'n' }, committed: true }],
      [[{ head: { 'a.txt': '1', 'b.txt': 'b' }, index: { 'a.txt': '1', 'b.txt': 'b' }, working: { 'a.txt': '1' } }],
        { head: { 'a.txt': '1' }, index: { 'a.txt': '1' }, working: { 'a.txt': '1' }, committed: true }],
      [[{ head: { 'a.txt': '1' }, index: { 'a.txt': '1' }, working: { 'a.txt': '1', 'draft.txt': 'd' } }],
        { head: { 'a.txt': '1' }, index: { 'a.txt': '1' }, working: { 'a.txt': '1', 'draft.txt': 'd' }, committed: false }],
    ],
    hints: ['Build the new index from the keys of the old one only.', 'Then reuse the "index equals HEAD" check from the challenge.'],
    why: '`-a` stages modifications and deletions of tracked files and then commits, which is why a brand-new file is left out. The third case is the classic surprise: you created a file, ran `git commit -a`, and git said there was nothing to commit.',
    skills: ['version-control'],
    reviewOf: `${C}/snapshots-index/apply-command`,
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const history = lesson('history-dag', 'History as a Commit Graph', `
## Commits form a graph

Every commit stores the ids of its **parents**. A normal commit has one parent, the first commit of a repository (a *root*) has none, and a **merge commit** has two or more. Following parent links from any commit walks back through history. Arrows only point backwards in time, so the structure is a **directed acyclic graph** (DAG).

In this course a history is a plain object keyed by commit id:

\`\`\`js
const commits = {
  a: { parents: [],         message: 'Initial commit',  time: 1 },
  b: { parents: ['a'],      message: 'Add login form',  time: 2 },
  c: { parents: ['a'],      message: 'Fix typo',        time: 3 },
  d: { parents: ['b', 'c'], message: 'Merge branch fix', time: 4 },
};
\`\`\`

A commit is **reachable** from another if you can get there by following parents. \`git log d\` lists every commit reachable from \`d\`: here all four.

### Worked example: collect the ancestors

\`\`\`js
function ancestors(commits, start) {
  const seen = new Set();
  const stack = [start];
  while (stack.length) {
    const id = stack.pop();
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...commits[id].parents);
  }
  return [...seen].sort();
}
\`\`\`

1. Start with \`d\` on the stack.
2. Pop \`d\`, mark it seen, push \`b\` and \`c\`.
3. Pop \`c\`, push \`a\`. Pop \`a\` (no parents). Pop \`b\` and push \`a\` again.
4. The second \`a\` is already in \`seen\`, so it is skipped.

Without the \`seen\` check, \`a\` would be listed twice. In a large history with many merges, the same commits would be revisited over and over.

### First parent

The **first parent** of a merge is the branch you were on when you merged. Following only \`parents[0]\` (\`git log --first-parent\`) gives the main line of a branch and skips the details of merged feature branches.

### Common mistakes

- Forgetting the visited set, so diamond-shaped histories list commits twice.
- Assuming history is a straight line and reading only \`parents[0]\`, which loses everything merged in.
- Sorting log output by id. Ids are hashes, so they carry no time order.
`, [
  quiz({
    slug: 'quiz-merge-parents',
    prompt: 'How many parents does a merge commit created by `git merge feature` (a true merge, not a fast-forward) have?',
    options: ['Two: the previous tip of the current branch and the tip of feature', 'One: the tip of feature', 'None: a merge commit starts a new history that replaces both branches', 'One for every commit on feature'],
    answer: 0,
    hints: ['A merge joins two lines of history.'],
    explanation: 'A merge commit records both tips as parents. The first parent is the branch you were on, and the second is the branch you merged in. A root commit is the only kind with zero parents.',
  }),
  outputEx({
    slug: 'output-first-parent',
    prompt: 'The history below has one merge commit. Predict what the first-parent walk prints.',
    code: code`
      const commits = {
        a: { parents: [] },
        b: { parents: ['a'] },
        f1: { parents: ['b'] },
        f2: { parents: ['f1'] },
        c: { parents: ['b'] },
        m: { parents: ['c', 'f2'] },
      };
      let id = 'm';
      const line = [];
      while (id) {
        line.push(id);
        id = commits[id].parents[0];
      }
      console.log(line.join(' <- '));
      console.log(line.length, 'of', Object.keys(commits).length);`,
    hints: ['At `m`, which parent comes first?'],
    explanation: 'The walk follows `parents[0]` only: `m` to `c` to `b` to `a`. The feature commits `f1` and `f2` are reachable only through the second parent of `m`, so a first-parent walk shows 4 of the 6 commits. This is the view `git log --first-parent` gives of a main branch.',
    skills: ['version-control'],
  }),
  stepsEx({
    slug: 'worked-ancestors',
    title: 'Walking a diamond',
    prompt: 'Trace `ancestors(commits, "d")` for `a <- b`, `a <- c`, and merge `d` with parents `["b", "c"]`, using a stack and a `seen` set.',
    steps: [
      { text: 'The stack starts as `["d"]`. Pop `d`, add it to `seen`, and push its parents. The stack is now `["b", "c"]`.',
        question: 'A stack pops from the end. Which commit is visited next?', options: ['c', 'b', 'a'], answer: 0 },
      { text: 'Pop `c`, mark it seen, push `a`. The stack is `["b", "a"]`. Pop `a`, mark it seen; it has no parents. The stack is `["b"]`.',
        question: 'Pop `b` and push its parent. What is on the stack now, and what happens next?', options: ['["a"], and it is skipped because a is already seen', '["a"], and a is added to the result a second time', 'The stack is empty'], answer: 0 },
      { text: 'Popping `a` again hits the `seen` check, so it is skipped. The stack is empty and the walk ends.',
        question: 'What does the function return after sorting?', options: ['["a", "b", "c", "d"]', '["d", "c", "a", "b", "a"]', '["d", "b", "a"]'], answer: 0 },
      { text: 'Result: `["a", "b", "c", "d"]`. Each commit appears once, even though `a` can be reached along two paths. The `seen` set is what keeps the walk linear in the size of the history.' },
    ],
    hints: ['Merges create more than one path to the same ancestor.'],
    explanation: 'Depth-first search with a visited set visits each commit once regardless of how many paths lead to it. Without the set, every merge would multiply the work and duplicate output.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'root-commits', title: 'Find the root commits', difficulty: 1,
    prompt: 'Export `rootCommits(commits)` returning the ids of every commit with no parents, sorted. (A repository usually has one root, but merging unrelated histories can create more.)',
    fn: 'rootCommits', params: 'commits',
    sol: code`
      export function rootCommits(commits) {
        return Object.keys(commits).filter((id) => commits[id].parents.length === 0).sort();
      }`,
    cases: [
      [[dag([['a', []], ['b', ['a']], ['c', ['b']]])], ['a']],
      [[dag([['x', []], ['a', []], ['m', ['x', 'a']]])], ['a', 'x']],
      [[dag([['only', []]])], ['only']],
    ],
    hints: ['Filter the keys by `parents.length`.'],
    why: 'A root is simply a commit with an empty parent list. Two roots appear when someone merges a separate project with `--allow-unrelated-histories`, which is why the result is a list.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'first-parent-log', title: 'First-parent log', difficulty: 1,
    prompt: 'Export `firstParentLog(commits, start)` returning the ids visited by following only the first parent from `start` back to a root, starting with `start` itself.',
    fn: 'firstParentLog', params: 'commits, start',
    sol: code`
      export function firstParentLog(commits, start) {
        const out = [];
        let id = start;
        while (id !== undefined) {
          out.push(id);
          id = commits[id].parents[0];
        }
        return out;
      }`,
    cases: [
      [[dag([['a', []], ['b', ['a']], ['c', ['b']]]), 'c'], ['c', 'b', 'a']],
      [[dag([['a', []], ['b', ['a']], ['f', ['a']], ['m', ['b', 'f']]]), 'm'], ['m', 'b', 'a']],
      [[dag([['a', []], ['b', ['a']], ['f', ['a']], ['m', ['f', 'b']]]), 'm'], ['m', 'f', 'a']],
      [[dag([['a', []]]), 'a'], ['a']],
    ],
    hints: ['Loop until `parents[0]` is `undefined`.'],
    why: 'The first parent of a merge is the branch that received it, so this walk is the "main line" of a branch. The third case shows why parent order matters: a merge recorded with the parents swapped makes the feature look like the main line.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'ancestors', title: 'All reachable commits',
    prompt: 'Export `ancestors(commits, start)` returning every commit id reachable from `start` by following parents (including `start`), sorted, each id once.',
    fn: 'ancestors', params: 'commits, start',
    sol: code`
      export function ancestors(commits, start) {
        const seen = new Set();
        const stack = [start];
        while (stack.length) {
          const id = stack.pop();
          if (seen.has(id)) continue;
          seen.add(id);
          stack.push(...commits[id].parents);
        }
        return [...seen].sort();
      }`,
    cases: [
      [[dag([['a', []], ['b', ['a']], ['c', ['a']], ['d', ['b', 'c']]]), 'd'], ['a', 'b', 'c', 'd']],
      [[dag([['a', []], ['b', ['a']], ['c', ['a']], ['d', ['b', 'c']]]), 'c'], ['a', 'c']],
      [[dag([['a', []], ['b', ['a']], ['c', ['b']], ['d', ['b']], ['e', ['c', 'd']], ['f', ['e']]]), 'f'], ['a', 'b', 'c', 'd', 'e', 'f']],
    ],
    hints: ['Use a stack for the commits still to visit and a `Set` for those already seen.', "Pop an id; if it is already in `seen`, skip it; otherwise add it and push all of its parents. When the stack is empty, return `[...seen].sort()`."],
    why: 'This is the reachability question behind `git log`, `git branch --contains`, and merge bases. The visited set keeps each commit to one visit even when merges create several paths to it.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'is-ancestor', title: 'Is one commit an ancestor of another?',
    prompt: 'Export `isAncestor(commits, a, b)`: `true` when commit `a` is reachable from `b` by following parents. A commit counts as its own ancestor. (This is `git merge-base --is-ancestor a b`.) Stop as soon as you find `a`.',
    fn: 'isAncestor', params: 'commits, a, b',
    sol: code`
      export function isAncestor(commits, a, b) {
        const seen = new Set();
        const stack = [b];
        while (stack.length) {
          const id = stack.pop();
          if (id === a) return true;
          if (seen.has(id)) continue;
          seen.add(id);
          stack.push(...commits[id].parents);
        }
        return false;
      }`,
    cases: [
      [[dag([['a', []], ['b', ['a']], ['c', ['b']]]), 'a', 'c'], true],
      [[dag([['a', []], ['b', ['a']], ['c', ['b']]]), 'c', 'a'], false],
      [[dag([['a', []], ['b', ['a']], ['c', ['a']]]), 'b', 'c'], false],
      [[dag([['a', []], ['b', ['a']], ['c', ['a']], ['m', ['b', 'c']]]), 'c', 'm'], true],
      [[dag([['a', []]]), 'a', 'a'], true],
    ],
    hints: ['Walk back from `b`, not from `a`.', 'Return `true` the moment you pop `a`.'],
    why: 'Parents point backwards, so the search starts at the newer commit and looks for the older one. Siblings like `b` and `c` are not ancestors of each other. This one check decides whether a merge can fast-forward and whether a push would lose commits.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'log-oneline', title: 'git log --oneline',
    prompt: 'Export `logOneline(commits, start)`. Return one string per commit reachable from `start`, formatted `"<id> <subject>"`, where the subject is the first line of the message. Order newest first by `time` (higher is newer).',
    fn: 'logOneline', params: 'commits, start',
    sol: code`
      export function logOneline(commits, start) {
        const seen = new Set();
        const stack = [start];
        while (stack.length) {
          const id = stack.pop();
          if (seen.has(id)) continue;
          seen.add(id);
          stack.push(...commits[id].parents);
        }
        return [...seen]
          .sort((x, y) => commits[y].time - commits[x].time)
          .map((id) => id + ' ' + commits[id].message.split('\\n')[0]);
      }`,
    cases: [
      [[dag([['a1', [], 'Initial commit'], ['b2', ['a1'], 'Add login\n\nUses the new form.'], ['c3', ['b2'], 'Fix typo']]), 'c3'],
        ['c3 Fix typo', 'b2 Add login', 'a1 Initial commit']],
      [[dag([['a', [], 'Root', 1], ['f', ['a'], 'Feature', 3], ['b', ['a'], 'Main work', 2], ['m', ['b', 'f'], 'Merge feature', 4]]), 'm'],
        ['m Merge feature', 'f Feature', 'b Main work', 'a Root']],
      [[dag([['a', [], 'Root'], ['b', ['a'], 'Second'], ['x', ['a'], 'Other branch']]), 'b'], ['b Second', 'a Root']],
    ],
    hints: ['Collect the reachable set first, then sort it by time.', 'The subject is `message.split("\\n")[0]`.'],
    why: 'A log is "reachable commits, sorted". Sorting by time interleaves commits from merged branches the way default `git log` does, and commits on other branches never appear because they are not reachable. The subject line is why git asks for a short first line.',
    skills: ['version-control', 'data-transformation'],
  }),
  drill({
    slug: 'children-map', title: 'Who points at me?',
    prompt: 'Commits only know their parents. Export `childrenMap(commits)` returning an object that maps **every** commit id to a sorted array of its children (commits that list it as a parent). Commits without children map to `[]`.',
    fn: 'childrenMap', params: 'commits',
    sol: code`
      export function childrenMap(commits) {
        const out = {};
        for (const id of Object.keys(commits)) out[id] = [];
        for (const [id, c] of Object.entries(commits)) for (const p of c.parents) out[p].push(id);
        for (const id of Object.keys(out)) out[id].sort();
        return out;
      }`,
    cases: [
      [[dag([['a', []], ['b', ['a']], ['c', ['a']], ['d', ['b', 'c']]])], { a: ['b', 'c'], b: ['d'], c: ['d'], d: [] }],
      [[dag([['a', []], ['b', ['a']]])], { a: ['b'], b: [] }],
      [[dag([['r', []], ['z', ['r']], ['m', ['r']], ['x', []]])], { r: ['m', 'z'], z: [], m: [], x: [] }],
    ],
    hints: ['Initialize every id with `[]` first, then add an edge for each parent.', 'Loop over `Object.entries(commits)` and push each commit id into `out[parent]` for every parent it lists, then sort each list. A second root with no children still maps to `[]`.'],
    why: 'Reversing the edges lets you walk forward in time, which you need for branch tips (commits with no children) and for topological sorting. Initializing every id first keeps the tips in the map with an empty list.',
    skills: ['version-control', 'data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-ancestors', title: 'Reachable commits',
    prompt: 'Arrange the lines into `ancestors(commits, start)`, which returns every reachable id once.',
    lines: [
      'function ancestors(commits, start) {',
      '  const seen = new Set();',
      '  const stack = [start];',
      '  while (stack.length) {',
      '    const id = stack.pop();',
      '    if (seen.has(id)) continue;',
      '    seen.add(id);',
      '    stack.push(...commits[id].parents);',
      '  }',
      '  return [...seen].sort();',
      '}',
    ],
    distractors: ['    stack.push(commits[id].parents[0]);'],
    hints: ['A merge commit has more than one parent, and all of them are reachable.'],
    explanation: 'The `seen` check must come before marking and expanding, so a commit reached twice is only expanded once. The distractor pushes only the first parent, which would drop every commit that arrived through a merge.',
  }),
  spotEx({
    slug: 'spot-duplicate-log', title: 'Commits listed twice',
    prompt: 'On a history with merges, `countCommits(commits, "m")` returns 7 for a repository that only has 5 commits reachable from `m`. Click the buggy line.',
    code: code`
      function countCommits(commits, start) {
        const seen = [];
        const stack = [start];
        while (stack.length) {
          const id = stack.pop();
          seen.push(id);
          stack.push(...commits[id].parents);
        }
        return seen.length;
      }`,
    bugLines: [6],
    hints: ['What happens when two paths lead to the same commit?'],
    explanation: 'Line 6 records every pop, so a commit reachable through both sides of a merge is counted again, along with all of its ancestors. The fix is to skip ids already seen before recording and expanding them, ideally with a `Set`.',
    skills: ['debugging', 'version-control'],
  }),
  matchEx({
    slug: 'match-graph-terms', title: 'Graph vocabulary',
    prompt: 'Match each term with its meaning in a commit graph.',
    pairs: [
      ['Root commit', 'Has no parents'],
      ['Merge commit', 'Has two or more parents'],
      ['Reachable', 'Can be found by following parent links'],
      ['First parent', 'The branch that was checked out during a merge'],
      ['Branch tip', 'The newest commit a branch name points to'],
    ],
    hints: ['Parent links point back in time.'],
    explanation: 'These terms describe the shape of the DAG. Reachability defines what `git log` shows, the first parent defines the main line of a branch, and the tip is where a branch name currently points.',
  }),
  drill({
    slug: 'topo-order', title: 'Challenge: topological order', difficulty: 3,
    prompt: [
      'Export `topoOrder(commits, tip)`, like `git log --topo-order`. Return every commit reachable from `tip` such that **each commit appears before all of its parents**.',
      'When several commits are ready (all their reachable children already listed), pick the one with the highest `time` first. Times are unique.',
    ].join('\n'),
    fn: 'topoOrder', params: 'commits, tip',
    sol: code`
      export function topoOrder(commits, tip) {
        const seen = new Set();
        const stack = [tip];
        while (stack.length) {
          const id = stack.pop();
          if (seen.has(id)) continue;
          seen.add(id);
          stack.push(...commits[id].parents);
        }
        const pending = {};
        for (const id of seen) pending[id] = 0;
        for (const id of seen) for (const p of commits[id].parents) pending[p]++;
        const ready = [tip];
        const out = [];
        while (ready.length) {
          ready.sort((a, b) => commits[a].time - commits[b].time);
          const id = ready.pop();
          out.push(id);
          for (const p of commits[id].parents) {
            pending[p]--;
            if (pending[p] === 0) ready.push(p);
          }
        }
        return out;
      }`,
    cases: [
      [[dag([['a', [], '', 1], ['b', ['a'], '', 2], ['c', ['b'], '', 3]]), 'c'], ['c', 'b', 'a']],
      [[dag([['a', [], '', 1], ['b', ['a'], '', 2], ['f', ['a'], '', 3], ['m', ['b', 'f'], '', 4]]), 'm'], ['m', 'f', 'b', 'a']],
      [[dag([['a', [], '', 1], ['b', ['a'], '', 5], ['c', ['b'], '', 3], ['d', ['a'], '', 2], ['m', ['c', 'd'], '', 6]]), 'm'],
        ['m', 'c', 'b', 'd', 'a']],
      [[dag([['a', [], '', 1], ['b', ['a'], '', 10], ['c', ['a'], '', 2], ['m', ['b', 'c'], '', 11], ['x', ['a'], '', 12]]), 'm'], ['m', 'b', 'c', 'a']],
    ],
    hints: [
      'First find the reachable set, so commits on other branches do not block anything.',
      'Count, for each reachable commit, how many reachable children still need to be listed.',
      'Repeatedly take the newest ready commit, then decrement its parents\' counts.',
    ],
    why: 'This is Kahn\'s algorithm: a commit is ready once every reachable child is printed, so no commit is listed before something that points at it. The third case has a skewed clock: `c` claims an earlier time than its parent `b`. Sorting by time alone would print `b` before its own child, but the topological rule still puts `c` first. Restricting counts to the reachable set matters: `x` is a child of `a` on another branch, and counting it would block `a` forever.',
    skills: ['version-control'],
  }),
  drill({
    slug: 'range-commits', title: 'What is in base..tip?',
    prompt: 'Export `rangeCommits(commits, base, tip)` returning the commits reachable from `tip` but **not** from `base`, sorted by id. This is what `git log base..tip` shows: the work on `tip` that `base` does not have yet.',
    fn: 'rangeCommits', params: 'commits, base, tip',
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
      export function rangeCommits(commits, base, tip) {
        const exclude = reach(commits, base);
        return [...reach(commits, tip)].filter((id) => !exclude.has(id)).sort();
      }`,
    cases: [
      [[dag([['a', []], ['b', ['a']], ['f1', ['b']], ['f2', ['f1']], ['c', ['b']]]), 'c', 'f2'], ['f1', 'f2']],
      [[dag([['a', []], ['b', ['a']], ['f1', ['b']], ['f2', ['f1']], ['c', ['b']]]), 'f2', 'c'], ['c']],
      [[dag([['a', []], ['b', ['a']], ['c', ['b']]]), 'c', 'a'], []],
      [[dag([['a', []], ['b', ['a']], ['f', ['a']], ['m', ['b', 'f']], ['n', ['m']]]), 'f', 'n'], ['b', 'm', 'n']],
    ],
    hints: ['Compute both reachable sets, then subtract.', "Walk from `tip` and from `base` with the same ancestors walk, then keep the ids from the tip set that are not in the base set, sorted. When `base` is a descendant of `tip`, the answer is `[]`."],
    why: 'Two-dot ranges are set subtraction on reachability. `main..feature` is the list of commits a pull request would add, and swapping the arguments shows what the feature branch is missing from main. The third case is empty because everything reachable from `a` is also reachable from `c`.',
    skills: ['version-control'],
    reviewOf: `${C}/history-dag/topo-order`,
  }),
]);

export default module_('commits-snapshots', 'Commits as Snapshots', [snapshots, history]);
