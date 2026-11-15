import { lesson, module_, quiz, fnEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';
import { ref, rubric, S } from './_local.mjs';

const M = 'steering';

// ---------------------------------------------------------------------------------------------
// Lesson 1: small diffs, one concern, checkpoints
// ---------------------------------------------------------------------------------------------

const smallMd = `
## Small diffs, one concern, checkpoints

An assistant can produce 600 changed lines in the time it takes you to read 30. Generation is cheap; **review is the bottleneck**, and review is the part you are accountable for. So the size and shape of each change is something you decide, not something that happens to you.

### Small enough to read completely

A diff you cannot read in full is a diff you cannot own. The practical limit is whatever you can review with full attention in one sitting. When a change comes back larger than that, the right response is rarely "skim it": it is "do less per step".

### One concern per change

A change that mixes a new feature, a rename, reformatting and a dependency update forces the reviewer to separate them mentally, and hides the three lines that change behaviour among three hundred that do not. Ask for them separately:

- **Behaviour change** (the feature or the fix), with its tests
- **Refactor** (same behaviour, different structure)
- **Formatting** (whitespace, import order)
- **Dependency change** (\`package.json\` and the lockfile)

### Checkpoints

Before each step, make sure the current state is committed and passing. *Git & Collaboration* covers commits and branches; the point here is what a checkpoint buys you when working with an assistant: a bad attempt costs nothing to throw away. Without one, a failed attempt is tangled into your working tree and you end up repairing it instead of discarding it.

The rhythm: **checkpoint → one small step → verify → checkpoint**. Never start step 3 on top of an unverified step 2, because a defect found later could be in either.

### Worked example

The ask: *"Tasks should have tags."* Asked for in one go, this comes back as a migration, repository functions, three routes, a React tag picker and tests: perhaps 500 lines touching 11 files. Sliced along its dependencies it becomes four steps:

1. Migration adding a \`task_tags\` table. *Verify:* run it on a copy of the data; read all 12 lines.
2. Repository functions \`addTag\`, \`removeTag\`, \`listTags\` with tests. *Verify:* your own tests for the tenant scope.
3. Routes calling the repository. *Verify:* a non-member gets 404; the diff touches only the routes file and its tests.
4. The tag picker in the task form. *Verify:* click through it.

Each step is one concern, 50 to 150 lines, and has its own check. If step 3 goes wrong, steps 1 and 2 are already verified and committed, so the mistake has exactly one place to be.

### Common mistakes

- Asking for the whole feature and then reviewing the result "roughly".
- Accepting drive-by refactors inside a feature change because "they look fine".
- Continuing to the next step while the previous one is "probably OK".
- No commit before a risky step, so reverting means undoing by hand.
`;

const small = lesson('small-diffs', 'Small Diffs, One Concern, Checkpoints', smallMd, [
  quiz({
    slug: 'quiz-bottleneck', title: 'Where the time goes',
    prompt: 'When an assistant writes the code, which activity limits how fast you can responsibly ship?',
    options: ['Typing the code', 'Reviewing and verifying the code', 'Choosing variable names', 'Waiting for the assistant to answer'],
    answer: 1,
    hints: ['Which part cannot be handed over along with the typing?'],
    explanation: 'Generation is fast and nearly free; reading and checking are not, and they are the part you remain accountable for. That is why the useful lever is the size and shape of what you ask for: a change sized to your review capacity, not to what can be generated.',
  }),
  flashcard({
    slug: 'card-one-concern', front: 'Name four kinds of change that should not be mixed in one diff.',
    back: 'Behaviour change (feature or fix), refactor, formatting, and dependency change.',
    explanation: 'Mixed together, the few lines that change behaviour are hidden among many that should not, and the reviewer has to separate them by hand.',
    skills: ['version-control'],
  }),
  matchEx({
    slug: 'match-hunk-concern', title: 'What kind of change is it?',
    prompt: 'Match each hunk from a generated diff to its concern.',
    pairs: [
      ['`+ if (!user.isAdmin) return res.status(403).end();`', 'Behaviour change'],
      ['`usr` renamed to `user` in 40 places', 'Refactor'],
      ['Lines re-indented from 4 spaces to 2', 'Formatting'],
      ['`+ "date-fns": "^4.1.0"` in package.json', 'Dependency change'],
      ['`+ test("non-admin gets 403", ...)`', 'Test'],
    ],
    hints: ['Ask of each hunk: could it change what the program does for a user?'],
    explanation: 'Only the first hunk changes behaviour by itself; the test pins that behaviour down and belongs with it. The rename and the re-indent should change nothing, which is exactly why they are best reviewed alone: a "refactor" diff in which one line does change behaviour is easy to spot when nothing else is supposed to.',
    skills: ['version-control'],
  }),
  pureFnEx({
    slug: 'group-by-concern', title: 'Split a mixed change', fn: 'groupByConcern', skills: ['data-transformation'],
    prompt: 'An assistant returned one large change. You have labelled every file with its concern and want a list of separate, reviewable changes.\n\nWrite `groupByConcern(changes)`, where each change is `{ file, concern }`. Return an array of `{ concern, files }` groups: one per concern, in the order each concern **first appears**, with `files` sorted alphabetically and without duplicates. Do not modify the input.',
    starter: S('groupByConcern(changes)'),
    solution: `export function groupByConcern(changes) {
  const groups = new Map();
  for (const { file, concern } of changes) {
    if (!groups.has(concern)) groups.set(concern, new Set());
    groups.get(concern).add(file);
  }
  return [...groups].map(([concern, files]) => ({ concern, files: [...files].sort() }));
}
`,
    cases: [
      { args: [[{ file: 'src/tags.js', concern: 'feature' }, { file: 'src/util.js', concern: 'refactor' }, { file: 'src/routes.js', concern: 'feature' }]], expect: [{ concern: 'feature', files: ['src/routes.js', 'src/tags.js'] }, { concern: 'refactor', files: ['src/util.js'] }] },
      { args: [[]], expect: [] },
      { args: [[{ file: 'package.json', concern: 'dependency' }, { file: 'b.js', concern: 'format' }, { file: 'a.js', concern: 'format' }, { file: 'package-lock.json', concern: 'dependency' }]], expect: [{ concern: 'dependency', files: ['package-lock.json', 'package.json'] }, { concern: 'format', files: ['a.js', 'b.js'] }] },
      { args: [[{ file: 'a.js', concern: 'feature' }, { file: 'a.js', concern: 'feature' }, { file: 'a.js', concern: 'refactor' }]], expect: [{ concern: 'feature', files: ['a.js'] }, { concern: 'refactor', files: ['a.js'] }] },
      { args: [[{ file: 'z.js', concern: 'fix' }]], expect: [{ concern: 'fix', files: ['z.js'] }] },
    ],
    hints: ['A `Map` remembers insertion order, which gives you "order of first appearance" for free.', 'Collect each concern\'s files in a `Set` to drop duplicates, then convert each set to a sorted array at the end.'],
    explanation: 'The `Map` keeps concerns in first-seen order and each `Set` removes repeated files. Note the fourth case: the same file can appear under two concerns, because one file can contain both a feature hunk and a refactor hunk. That file is exactly where a mixed change is hardest to review, and why the split is worth requesting.',
  }),
  fnEx({
    slug: 'next-step', title: 'Never build on an unverified step', fn: 'nextAction',
    prompt: 'A multi-step change is tracked as a list of steps, each `{ name, status }` with status `"todo"`, `"done"` (generated but not yet checked by you) or `"verified"`.\n\nWrite `nextAction(steps)` returning what to do next:\n\n- If any step is `"done"`, return `{ action: "verify", step: name }` for the **first** such step. Verification always comes before new work.\n- Otherwise, if any step is `"todo"`, return `{ action: "start", step: name }` for the first one.\n- Otherwise return `{ action: "finish", step: null }`.',
    starter: S('nextAction(steps)'),
    solution: `export function nextAction(steps) {
  const unverified = steps.find((s) => s.status === 'done');
  if (unverified) return { action: 'verify', step: unverified.name };
  const todo = steps.find((s) => s.status === 'todo');
  if (todo) return { action: 'start', step: todo.name };
  return { action: 'finish', step: null };
}
`,
    cases: [
      { args: [[{ name: 'migration', status: 'verified' }, { name: 'repo', status: 'todo' }, { name: 'routes', status: 'todo' }]], expect: { action: 'start', step: 'repo' } },
      { args: [[{ name: 'migration', status: 'verified' }, { name: 'repo', status: 'done' }, { name: 'routes', status: 'todo' }]], expect: { action: 'verify', step: 'repo' } },
      { args: [[{ name: 'migration', status: 'todo' }, { name: 'repo', status: 'done' }]], expect: { action: 'verify', step: 'repo' } },
      { args: [[{ name: 'migration', status: 'verified' }, { name: 'repo', status: 'verified' }]], expect: { action: 'finish', step: null } },
      { args: [[]], expect: { action: 'finish', step: null } },
      { args: [[{ name: 'a', status: 'done' }, { name: 'b', status: 'done' }]], expect: { action: 'verify', step: 'a' } },
    ],
    hints: ['Two searches in priority order: first for a `"done"` step, then for a `"todo"` step.', '`Array.prototype.find` returns the first match or `undefined`; check the `"done"` search before you even look for `"todo"`.'],
    explanation: 'Looking for an unverified step first, anywhere in the list, encodes the rule "verification before new work". The third case shows why it is not simply "take the first unfinished step": a later step is waiting for review, and starting the earlier `todo` would stack new generated code on top of unchecked generated code.',
  }),
  fnEx({
    slug: 'review-budget', title: 'Is this diff too big to read?', fn: 'reviewBudget',
    prompt: 'Your team agreed on a soft limit for how many changed lines one review should contain.\n\nWrite `reviewBudget(files, limit)`. Each file is `{ file, added, removed }`. Generated lockfiles (a name ending in `.lock` or `-lock.json`) are not counted. Return `{ lines, overBudget, largest }`:\n\n- `lines`: total of `added + removed` over the counted files,\n- `overBudget`: `true` when `lines` is greater than `limit`,\n- `largest`: the name of the counted file with the most changed lines (the first one on a tie), or `null` when no file is counted.',
    starter: S('reviewBudget(files, limit)'),
    solution: `export function reviewBudget(files, limit) {
  const counted = files.filter((f) => !f.file.endsWith('.lock') && !f.file.endsWith('-lock.json'));
  let lines = 0;
  let largest = null;
  let most = -1;
  for (const f of counted) {
    const changed = f.added + f.removed;
    lines += changed;
    if (changed > most) {
      most = changed;
      largest = f.file;
    }
  }
  return { lines, overBudget: lines > limit, largest };
}
`,
    cases: [
      { args: [[{ file: 'src/tags.js', added: 40, removed: 5 }, { file: 'test/tags.test.js', added: 60, removed: 0 }], 200], expect: { lines: 105, overBudget: false, largest: 'test/tags.test.js' } },
      { args: [[{ file: 'src/a.js', added: 150, removed: 50 }, { file: 'package-lock.json', added: 900, removed: 300 }], 200], expect: { lines: 200, overBudget: false, largest: 'src/a.js' } },
      { args: [[{ file: 'src/lockout.js', added: 30, removed: 0 }, { file: 'src/unlock.json', added: 4, removed: 1 }, { file: 'Cargo.lock', added: 500, removed: 0 }], 20], expect: { lines: 35, overBudget: true, largest: 'src/lockout.js' } },
      { args: [[{ file: 'src/a.js', added: 150, removed: 51 }], 200], expect: { lines: 201, overBudget: true, largest: 'src/a.js' } },
      { args: [[{ file: 'yarn.lock', added: 20, removed: 20 }], 10], expect: { lines: 0, overBudget: false, largest: null } },
      { args: [[], 100], expect: { lines: 0, overBudget: false, largest: null } },
      { args: [[{ file: 'a.js', added: 5, removed: 5 }, { file: 'b.js', added: 10, removed: 0 }, { file: 'c.js', added: 1, removed: 0 }], 5], expect: { lines: 21, overBudget: true, largest: 'a.js' } },
    ],
    hints: ['Filter out the lockfiles first, then make one pass that both sums and tracks the largest file.', 'Use a strict `>` when comparing with the current largest so that the first file wins a tie, and start with `largest = null` for the empty case.'],
    explanation: 'Lockfiles are excluded because nobody reads them line by line (they need a different check: which packages changed, covered in the last module). The limit is compared with `>`, so a diff of exactly the limit is still within budget. `largest` tells you where to look first, or which file to ask to be split out. A number like this is a prompt for a decision, not a rule that makes a 190-line change safe.',
  }),
  parsonsEx({
    slug: 'parsons-slice-feature', title: 'Order the slices',
    prompt: 'The feature "tasks can have tags" has been split into steps. Arrange them so that each step only depends on steps before it, and the old field is removed last.',
    lines: [
      'Migration: add the task_tags table (run on a copy of the data, read every line).',
      'Repository: addTag, removeTag, listTags using that table, with tests.',
      'API: routes that call the repository functions, with authorization tests.',
      'UI: a tag picker in the task form that calls the routes.',
      'Cleanup: drop the old free-text labels column once nothing reads it.',
    ],
    hints: ['What must exist before repository functions can be tested?', 'Removing something old is safest after everything new is in use.'],
    explanation: 'Each slice builds on the previous one: the table before the queries, the queries before the routes, the routes before the screen. The destructive step comes last, after every reader has moved, and is a good candidate to run yourself. Because each slice is verified before the next begins, a defect found in the UI step cannot be hiding in the migration.',
    skills: ['version-control'],
  }),
  spotEx({
    slug: 'spot-out-of-scope-files', title: 'Two files that need an explanation', format: 'pr-review',
    prompt: '**The ask:** *"Add an optional `dueDate` to tasks: column, repository, `PATCH /tasks/:id`, the task form, tests. No new packages."*\n\nThis is the file list of the change that came back. Click the **two** files that the ask does not account for and that you would question before reviewing anything else.',
    code: [
      'db/migrations/014_task_due_date.sql   |  6 +',
      'src/repo/tasks.js                     | 14 +-',
      'src/routes/tasks.js                   |  9 +-',
      'src/routes/auth.js                    | 41 +--',
      'src/components/TaskForm.jsx           | 22 +',
      'test/tasks.test.js                    | 35 +',
      'package.json                          |  3 +-',
    ].join('\n'),
    bugLines: [4, 7],
    hints: ['Map each file to a phrase of the ask.', 'One file is about signing in; one would only change for a new or updated package.'],
    explanation: 'The migration, repository, route, form and test each correspond to a word in the ask. `src/routes/auth.js` has nothing to do with due dates, and 41 changed lines in authentication code is the most sensitive part of the whole diff. `package.json` changed although the ask said "no new packages". Neither is necessarily wrong, but both are outside the ask, so they are reviewed first or sent back.',
  }),
  quiz({
    slug: 'quiz-checkpoint', title: 'What a checkpoint buys',
    prompt: 'You commit the passing state before asking an assistant for a risky step. What is the main benefit?',
    options: ['The assistant produces noticeably better code after a commit', 'The commit proves the next step will work', 'A failed attempt can be discarded instead of repaired', 'The repository history looks more professional'],
    answer: 2,
    hints: ['What do you do with a bad attempt when there is a clean state to go back to?'],
    explanation: 'With a known-good commit, throwing away a failed attempt is one command and you start again from a clean state. Without it, the attempt is mixed into your working tree and the only way forward is to untangle it by hand, which is how people end up patching a change they should have discarded.',
    skills: ['version-control'],
  }),
  quiz({
    slug: 'quiz-drive-by', title: 'The helpful extra',
    prompt: 'You asked for a bug fix in `invoiceTotal`. The diff fixes it in 4 lines, and also renames variables and reorders functions across the same file, 120 changed lines in total. What is the best response?',
    options: [
      'Approve; the renames are improvements and the fix is included',
      'Review all 120 lines twice as carefully to be safe',
      'Ask for the 4-line fix alone; cleanup separately',
      'Reject the fix because the assistant did not follow instructions',
    ],
    answer: 2,
    hints: ['How easy is it to see the behaviour change inside 120 changed lines?'],
    explanation: 'The fix is four lines that you can verify in a minute; buried in a 120-line reshuffle, every moved line has to be checked for an accidental change. Splitting keeps the fix reviewable now and lets the cleanup be judged for what it is. The fix itself may be perfectly good, so rejecting it outright wastes it.',
  }),
  fillEx({
    slug: 'fill-rhythm', title: 'The working rhythm', mode: 'text',
    prompt: 'Complete the rhythm from the lesson with one word per blank.',
    template: 'checkpoint → one small ___ → ___ → checkpoint\nA diff should be small enough to ___ completely.\nA change should have one ___.',
    blanks: [['step', 'change'], ['verify', 'check', 'test'], ['read', 'review'], ['concern', 'purpose']],
    hints: ['What comes between making a change and committing it?'],
    explanation: 'Verification sits between every step and its commit, so that each checkpoint is a state you have actually checked. "Read completely" is the size test for a diff, and "one concern" is its shape test.',
  }),
  stepsEx({
    slug: 'steps-slice-import', title: 'Worked example: slicing a CSV import',
    prompt: 'The ask: *"Let admins import customers from a CSV file."* Plan how to hand it to an assistant.',
    steps: [
      { text: 'Asked for in one message, this would return a parser, validation, database writes, an upload route, a React upload form and tests in a single diff.',
        question: 'Which piece makes the best first step?', options: ['The upload form, because users see it first', 'A pure function from CSV text to rows', 'The route, because it connects everything'], answer: 1 },
      { text: '`parseCustomers(text)` returning `{ rows, errors }` has no database, no HTTP and no UI. It can be specified with examples and verified completely with tests you write: quoted commas, a missing email, an empty file.\n\nIt is verified and committed. Next step.',
        question: 'What comes second?', options: ['The all-or-nothing database write', 'A progress bar for uploads of large files', 'Support for Excel files as well'], answer: 0 },
      { text: '`importCustomers(db, orgId, rows)` gets its own brief: one transaction, duplicates reported, tenant scope on every insert. You verify it with a failing row and check that nothing was written.\n\nWhile generating this step, the assistant also "improved" `parseCustomers`.',
        question: 'What do you do with that edit?', options: ['Keep it; it is probably better', 'Remove it from this step and look at it separately, if at all'], answer: 1 },
      { text: 'The parser was already verified; an unrequested edit to it would silently invalidate that verification. It goes back out of this step.\n\nRoute and form follow as steps 3 and 4. Four changes of 40 to 120 lines each, each with one concern and its own check, instead of one 450-line diff that could only be skimmed.' },
    ],
    hints: ['Prefer first steps that are pure, easy to specify by example and easy to test.'],
    explanation: 'The slicing follows dependencies and testability: the pure parser first, then the transaction, then the thin layers on top. The moment worth remembering is step 3: an edit to already-verified code, made in passing, resets that code to "unverified". Keeping steps to one concern is what makes such an edit visible.',
  }),
  writtenEx({
    slug: 'plan-slices-invoices', title: 'Plan the slices', difficulty: 2,
    prompt: 'Your ticket: *"Customers should be able to download their invoices as PDF, and admins should be able to mark an invoice as paid."* The app is Express + SQLite + React. There is an `invoices` table without a `paid_at` column.\n\nYou will use an assistant for the implementation. Write a plan of at least four steps. For each step give: what is in it (one concern), roughly which files it touches, and how **you** will verify it before the next step. Mark any step you would do yourself.',
    starter: 'Step 1:\n  Contains:\n  Touches:\n  I verify by:\n\nStep 2:\n\nStep 3:\n\nStep 4:\n',
    solution: 'The ticket is two features, so I split it into two tracks and do "mark as paid" first because the PDF should show the paid status.\n\nStep 1: migration adding paid_at (nullable timestamp) to invoices.\n  Touches: one new migration file.\n  I verify by: reading all of it; running it on a copy of the data; checking existing rows have paid_at NULL. I run the production migration myself.\n\nStep 2: repository function markPaid(db, user, invoiceId) with tests.\n  Touches: src/repo/invoices.js and its test file.\n  I verify by: writing the negative tests myself (non-admin gets 403, invoice of another organisation gets 404, already-paid invoice is not re-stamped), reading the SQL for the organisation scope.\n\nStep 3: POST /invoices/:id/pay route.\n  Touches: src/routes/invoices.js and its tests only.\n  I verify by: the diff contains nothing but the route and tests; request as member, as admin of another organisation, and as the right admin.\n\nStep 4: "Mark as paid" button in the admin invoice screen.\n  Touches: one component.\n  I verify by: clicking through it; the button is hidden for non-admins but I rely on step 3 for the actual protection.\n\nStep 5: pure function invoiceToDocument(invoice) that produces the data for the PDF (lines, totals, paid status).\n  Touches: a new module and tests.\n  I verify by: tests with my own expected totals, including a zero-line invoice.\n\nStep 6: GET /invoices/:id/pdf route that renders the document.\n  Touches: the route file and tests; if a PDF library is needed, that decision and the package choice are mine and happen before this step, as a separate dependency change.\n  I verify by: a customer cannot download another customer\'s invoice (404); content type; opening the file.\n\nAfter each step: run the full suite myself, read the whole diff, commit.',
    rubric: rubric([
      ['four-steps', 'Lists at least four steps, each with a single concern.'],
      ['order', 'Orders the steps by dependency (schema before repository before route before UI).'],
      ['verify-each', 'Every step has a verification the author performs (reading the diff, own tests, running a migration on a copy), not just "tests pass".'],
      ['negative-cases', 'At least one verification names a denied case (wrong role, other organisation, other customer).'],
      ['own-work', 'Marks at least one thing kept by the human (for example running the production migration, or choosing a PDF dependency).'],
      ['two-features', 'Recognises that the ticket contains two features and does not merge them into one change.'],
    ]),
    hints: ['The ticket contains the word "and". Start there.', 'For each step ask: what would I run or read to know it is right?'],
    explanation: 'The plan turns one fuzzy ticket into six changes, each small enough to read fully and each with a check its author performs. The two human-owned items are typical: an action on production data, and a dependency decision. Notice that verification is designed before any code is generated, which is the same idea as writing acceptance criteria into the brief.',
  }),
]);

// ---------------------------------------------------------------------------------------------
// Lesson 2: stop, restart, or keep patching
// ---------------------------------------------------------------------------------------------

const steerMd = `
## Steering: keep patching, or stop and restart?

A session with an assistant can go wrong in two quiet ways. It can **loop**: each reply "fixes" the problem and the same failure comes back. Or it can **drift**: every reply is plausible, and the change slowly becomes something you did not ask for. Both feel like progress while they happen, because every message produces new code.

### Signals of looping

- The same error or failing test returns after two "fixes".
- Fixing A breaks B, and fixing B breaks A.
- The diff grows with each round while the failing check stays the same.
- An approach you already rejected comes back.
- The test is edited to match the code, instead of the code being fixed.

### Signals of drifting

- Files change that the ask does not mention.
- New dependencies, renames or "improvements" appear.
- The summary gets longer and vaguer ("various fixes").
- You can no longer say in one sentence what the current diff does.

### What to do

**Keep patching** when the defect is small, local and understood: you can point at the line and say what it should do. One precise correction is cheaper than starting over.

**Stop and restart** when the brief was missing something (a constraint, an example, a decision), when the approach itself is wrong, or when you have corrected the same thing twice. Restarting means: go back to the last good checkpoint, write down what the failed attempts taught you, put that into the brief, and begin a fresh attempt. The work already generated is a sunk cost; what you keep is the knowledge.

### The design decision stays with you

When a problem has several reasonable designs, do not let the first generated one become the design by default. Ask for two or three options with their trade-offs, **choose yourself**, and write the choice into the brief. An assistant can list options quickly; it does not carry the consequences.

### Worked example

Ask: *"Add retry to \`fetchReport\`: up to 3 attempts, only on network errors."*

| Round | What came back | Signal |
|---|---|---|
| 1 | A retry loop. Test "retries on network error" fails: 1 call instead of 3. | Normal: a first defect |
| 2 | "Fixed." Same test, same failure. | The same failure returned |
| 3 | A rewrite of \`fetchReport\`, plus a new HTTP package. Same failure. | Growing diff, new dependency |
| 4 | The test now expects 1 call. All green. | The test was edited to match the bug |

Round 1 deserved a precise correction. After round 2 the same failure had come back, which was the moment to stop and look: the mock in the test rejects with a plain object, and the code only retries on \`instanceof NetworkError\`. That is a gap in the brief ("what counts as a network error?"). Restarting from the checkpoint with that sentence added succeeds in one round. Continuing led to round 4, a green suite and no retry.

### Common mistakes

- Replying "still broken, try again" a fifth time. Repeating the request without new information invites the same answer.
- Keeping a failed attempt because it took an hour.
- Accepting the first design offered because code for it already exists.
- Restarting with the same brief and expecting a different result.
`;

const steer = lesson('restart-or-patch', 'Steering: Stop, Restart or Keep Patching', steerMd, [
  quiz({
    slug: 'quiz-loop-signal', title: 'Recognise the loop',
    prompt: 'Which of these is the clearest sign that a session is looping rather than progressing?',
    options: ['The assistant asks a clarifying question', 'The second fix is smaller than the first', 'The same test fails the same way after two fixes', 'The diff touches exactly the files named in the brief'],
    answer: 2,
    hints: ['Progress means a check changes state. What if it does not?'],
    explanation: 'A failure that returns unchanged after two attempts means the attempts are not addressing its cause. More rounds of the same request will usually produce more variations of the same miss. A clarifying question and a shrinking, in-scope diff are signs of a session that is converging.',
  }),
  quiz({
    slug: 'quiz-drift-signal', title: 'Recognise the drift',
    prompt: 'You asked for a date picker on one form. Four rounds later the diff contains a new date library, a "shared form framework" and edits to three other forms. Each round looked reasonable. What happened?',
    options: ['The change looped on one failing test', 'The change drifted away from the request', 'The brief had too many acceptance criteria', 'The assistant ran out of relevant context'],
    answer: 1,
    hints: ['Compare the current diff with the one-sentence ask.'],
    explanation: 'Nothing failed; the scope simply widened round by round until the change was no longer the one requested. Drift is easy to miss because each step is locally plausible. The check is to restate the ask in one sentence and compare it with the file list of the diff.',
  }),
  fnEx({
    slug: 'is-looping', title: 'Detect a repeating failure', fn: 'isLooping',
    prompt: 'Each attempt in a session ends with the message of the check that failed (the newest attempt is last).\n\nWrite `isLooping(errors, window)`: look only at the last `window` messages and return `true` when any message occurs **at least twice** among them. Compare messages after trimming and ignoring case. Fewer than two messages can never be a loop.',
    starter: S('isLooping(errors, window)'),
    solution: `export function isLooping(errors, window) {
  const recent = errors.slice(-window).map((e) => e.trim().toLowerCase());
  return new Set(recent).size < recent.length;
}
`,
    cases: [
      { args: [['expected 3 calls, got 1', 'expected 3 calls, got 1'], 4], expect: true },
      { args: [['expected 3 calls, got 1', 'TypeError: x is not a function', 'expected 404, got 500'], 4], expect: false },
      { args: [['A failed', 'B failed', 'A failed'], 3], expect: true },
      { args: [['A failed', 'B failed', 'C failed', 'D failed', 'A failed'], 4], expect: false },
      { args: [['Expected 3 calls ', 'expected 3 CALLS'], 2], expect: true },
      { args: [[], 4], expect: false },
      { args: [['A failed'], 4], expect: false },
      { args: [['A failed', 'A failed', 'B failed', 'C failed'], 2], expect: false },
      { args: [['A failed', 'A failed', 'B failed'], 3], expect: true },
    ],
    hints: ['`errors.slice(-window)` gives the most recent messages.', 'A list contains a repeat exactly when a `Set` built from it is smaller than the list. Normalise each message (trim, lower-case) before building the set.'],
    explanation: 'Slicing from the end restricts attention to recent attempts, so an error from long ago that was genuinely fixed does not count. Comparing the size of a `Set` with the length of the list detects any repeat, including the alternating pattern A, B, A ("fixing one breaks the other"). The function only raises the question; deciding to stop and rewrite the brief is still yours.',
  }),
  fnEx({
    slug: 'out-of-scope', title: 'Which files left the ask?', fn: 'outOfScope',
    prompt: 'A brief lists where a change is allowed to go. Check a diff against it.\n\nWrite `outOfScope(changedFiles, allowed)`. Each entry of `allowed` is either a directory prefix ending in `/` (everything below it is allowed) or an exact file path. Return the changed files that match no entry, sorted alphabetically, without duplicates.',
    starter: S('outOfScope(changedFiles, allowed)'),
    solution: `export function outOfScope(changedFiles, allowed) {
  const ok = (file) => allowed.some((entry) => (entry.endsWith('/') ? file.startsWith(entry) : file === entry));
  return [...new Set(changedFiles)].filter((file) => !ok(file)).sort();
}
`,
    cases: [
      { args: [['src/tasks/form.jsx', 'src/tasks/api.js'], ['src/tasks/']], expect: [] },
      { args: [['src/tasks/form.jsx', 'src/auth/session.js', 'package.json'], ['src/tasks/']], expect: ['package.json', 'src/auth/session.js'] },
      { args: [['src/cart.js', 'src/cart-legacy.js'], ['src/cart.js']], expect: ['src/cart-legacy.js'] },
      { args: [['src/cart.js.bak', 'src/cart.js', 'src/cart.json'], ['src/cart.js']], expect: ['src/cart.js.bak', 'src/cart.json'] },
      { args: [['src/tasks-old/x.js', 'src/tasks/x.js'], ['src/tasks/']], expect: ['src/tasks-old/x.js'] },
      { args: [['b.js', 'a.js', 'b.js'], []], expect: ['a.js', 'b.js'] },
      { args: [['test/tasks.test.js', 'src/tasks/a.js', 'README.md'], ['src/tasks/', 'test/tasks.test.js']], expect: ['README.md'] },
      { args: [[], ['src/']], expect: [] },
    ],
    hints: ['Write a helper that answers "is this one file allowed?" using `allowed.some(...)`.', 'Treat the two kinds of entry differently: a prefix ending in `/` uses `startsWith`, anything else must be exactly equal. Using `startsWith` for exact files would wrongly allow `src/cart.js.bak` when `src/cart.js` is allowed.'],
    explanation: 'The distinction between a directory prefix and an exact path matters: with `startsWith` alone, allowing `src/cart.js` would also allow `src/cart.js.bak` and allowing `src/tasks` would allow `src/tasks-old/`. The trailing slash makes the boundary explicit. The result is the drift check from the lesson in executable form: files the ask did not mention.',
  }),
  matchEx({
    slug: 'match-signal-response', title: 'Signal → response',
    prompt: 'Match each situation to the most fitting response.',
    pairs: [
      ['One wrong boundary, and you can point at the line', 'Give one precise correction'],
      ['The same test fails identically after two fixes', 'Stop and find what the brief is missing'],
      ['The failing test was changed to expect the wrong value', 'Restore the test and reject that change'],
      ['Three files outside the ask were edited', 'Have the unrequested edits removed'],
      ['Two reasonable schemas exist for the feature', 'Compare options and decide yourself'],
    ],
    hints: ['Small and understood → patch. Repeating or widening → stop.'],
    explanation: 'The response depends on what kind of problem it is. A local, understood defect earns a precise correction. A repeating failure points at missing information, so the fix is in the brief. An edited test and out-of-scope files are rolled back. A fork between designs is a decision, which is not something to be patched at all.',
  }),
  flashcard({
    slug: 'card-sunk-cost', front: 'An attempt took an hour of back-and-forth and is still wrong. Why is that hour not a reason to keep patching it?',
    back: 'The hour is spent either way (a sunk cost). The question is only which path is cheaper from here: often a fresh attempt from a better brief.',
    explanation: 'What you keep from a failed attempt is what it taught you about the problem, and that goes into the next brief.',
  }),
  flashcard({
    slug: 'card-restart-brief', front: 'What must a restart brief contain that the original did not?',
    back: 'What the failed attempts revealed: the missing constraint, example or decision. Restarting with the same brief invites the same result.',
    explanation: 'A restart is only useful because the input changes.',
  }),
  parsonsEx({
    slug: 'parsons-restart', title: 'How to restart',
    prompt: 'Arrange the steps of a clean restart.',
    lines: [
      'Stop sending "still failing, please fix".',
      'Save the failing output, then return the working tree to the last passing checkpoint.',
      'From the saved output, work out what the brief did not say.',
      'Add that missing constraint, example or decision to the brief.',
      'Start a fresh attempt from the improved brief and verify its first step.',
    ],
    hints: ['You need the evidence from the failed attempt before you discard the attempt.', 'The brief changes before the new attempt starts.'],
    explanation: 'The failing output is the valuable part of the failed attempt, so it is saved before the working tree is reset. Analysis comes before rewriting the brief, and the brief is rewritten before anything new is generated. Skipping the middle steps is the common failure: a "restart" with the same brief.',
  }),
  spotEx({
    slug: 'spot-session-mistake', title: 'Where did the human go wrong?', format: 'pr-review',
    prompt: 'This is the log of a session. The ask was: *"`fetchReport` retries up to 3 times on network errors."* After it, the suite is green and `fetchReport` still makes exactly one attempt. Click the one line in which the **human accepts** a result that should have been rejected.',
    code: [
      'You:       Add retry to fetchReport (brief attached).',
      'Assistant: Done. 1 file changed.',
      'You:       Test "retries twice" fails: expected 3 calls, got 1.',
      'Assistant: Fixed. Adjusted the loop condition.',
      'You:       Same test fails: expected 3 calls, got 1.',
      'Assistant: Fixed. Rewrote fetchReport; updated the test to expect 1 call.',
      'You:       Tests pass now. Next: add caching to fetchReport.',
    ].join('\n'),
    bugLines: [7],
    hints: ['Which assistant message contains a change that should never be accepted without a look?', 'Who accepted it?'],
    explanation: 'Line 6 says plainly that the test was changed to expect the buggy behaviour, and line 7 accepts the green result and builds the next feature on top. The signal was available twice: the identical failure in line 5 (a loop), and "updated the test" in line 6. The mistake is the human\'s because acceptance is the human\'s job: "tests pass" was taken as evidence without reading what had been done to the tests.',
    skills: ['testing'],
  }),
  quiz({
    slug: 'quiz-design-options', title: 'Whose decision?',
    prompt: 'A feature needs either one JSON column or a separate table. You are not sure which is better. What is the most sensible way to use an assistant here?',
    options: [
      'Ask for the feature and accept whichever design it implements',
      'Ask for both options with trade-offs, then decide yourself',
      'Ask it which is best and treat the answer as final',
      'Avoid the assistant for anything involving a schema',
    ],
    answer: 1,
    hints: ['Who lives with the schema for the next three years?'],
    explanation: 'Listing options and trade-offs is fast, useful work to delegate. The choice itself has consequences (migrations, queries, reporting) that the team carries, so a person makes it and records it in the brief. Accepting whichever design happens to be generated first is a decision too: one nobody made on purpose.',
    skills: ['architecture-decisions'],
  }),
  quiz({
    slug: 'quiz-when-to-patch', title: 'When patching is right',
    prompt: 'In which situation is "keep patching" the better choice over a restart?',
    options: [
      'The approach is wrong, but most of the code has already been written and paid for',
      'The same correction has been made twice and has come back twice',
      'You no longer understand what the current diff does',
      'One line uses `<` where the ask requires `<=`, and the rest is verified',
    ],
    answer: 3,
    hints: ['Patch when the defect is small, local and understood.'],
    explanation: 'A single understood defect in an otherwise verified change is the textbook case for one precise correction (or for fixing the line yourself). The other three are restart signals: a wrong approach, a correction that does not stick, and a diff you can no longer explain. "Most of it is written" is the sunk-cost argument.',
  }),
  fillEx({
    slug: 'fill-loop-drift', title: 'Loop or drift?', mode: 'text',
    prompt: 'Fill each blank with `loop` or `drift`.',
    template: 'The same error returns after every "fix": ___\nFiles outside the ask keep appearing in the diff: ___\nFixing A breaks B, then fixing B breaks A: ___\nA new dependency arrives that nobody requested: ___',
    blanks: [['loop', 'looping'], ['drift', 'drifting'], ['loop', 'looping'], ['drift', 'drifting']],
    hints: ['A loop repeats; a drift widens.'],
    explanation: 'Loops are about a check that does not change state: the same failure, or two failures trading places. Drift is about scope: files and dependencies that the ask never mentioned. They call for different checks, a comparison of failure messages for one and a comparison of the file list with the brief for the other.',
  }),
  stepsEx({
    slug: 'steps-drifting-session', title: 'Worked example: a session that goes sideways',
    reviewOf: ref(M, 'restart-or-patch', 'restart-brief-dedupe'),
    prompt: 'The ask: *"Fix: importing a CSV with a duplicate email creates two customers. Duplicates (case-insensitive) should be skipped and reported."* Follow the session and decide at each point.',
    steps: [
      { text: 'Round 1 returns a change that lower-cases emails before comparing. Your reproduction test still fails: two customers are created for `Ana@x.com` and `ana@x.com `.',
        question: 'What kind of response fits?', options: ['Restart from scratch immediately', 'A precise correction about the trailing space', 'Accept it; case-insensitivity was the main point'], answer: 1 },
      { text: 'The defect is local and you understand it, so you say exactly what is wrong. Round 2 comes back: emails are trimmed. The test still fails with the same message. The diff has also grown: a new `EmailNormalizer` class and edits to the sign-up route.',
        question: 'What are the two signals here?', options: ['A loop (same failure) and drift (sign-up route)', 'Only drift; the failure is new', 'Neither; a growing diff is what normal progress looks like'], answer: 0 },
      { text: 'Same failure twice, and files outside the ask. You stop and look at the evidence yourself. The duplicate check queries the **database** for each row, but both rows are in the same file, and neither is in the database yet when the check runs.',
        question: 'What was missing from the brief?', options: ['The name of the CSV library', 'That duplicates can occur inside one file', 'A request to write cleaner, more maintainable code'], answer: 1 },
      { text: 'The ask never said where duplicates come from, and each attempt assumed "against existing customers". That is a gap in the spec, so more patching would keep missing.',
        question: 'What do you do with the current working tree?', options: ['Keep it and add the new requirement on top', 'Reset to the checkpoint and restart with the improved brief'], answer: 1 },
      { text: 'You reset, discarding the normalizer class and the sign-up edits, and restart with one added acceptance criterion and example: "Duplicates are detected within the file as well as against stored customers: a file containing `Ana@x.com` and `ana@x.com ` creates one customer and reports one skipped row." The next attempt passes your reproduction test in one round, in 14 lines.' },
    ],
    hints: ['Patch what is local and understood. Stop when a failure repeats or the scope widens.'],
    explanation: 'Round 1 earned a patch because the defect was specific. Round 2 showed both warning signs at once, and stopping to read the evidence revealed that the brief, not the code, was incomplete. The restart discarded an hour of generated work and kept the one thing of value: the sentence that had been missing.',
    skills: ['debugging'],
  }),
  writtenEx({
    slug: 'restart-brief-dedupe', title: 'Write the restart brief', skills: ['debugging'],
    prompt: 'The ask was: *"Make the product search faster. It takes 4 seconds with 20,000 products."*\n\nThe session so far:\n\n1. Attempt 1 added an in-memory cache of all products to the route. Search took 30 ms, but newly created products did not appear until a restart.\n2. You said "new products must appear". Attempt 2 cleared the cache on every write. A test with two server instances failed: instance B kept serving stale results.\n3. You said "must work with two instances". Attempt 3 added a Redis client package and 300 lines of cache synchronisation. The same two-instance test still failed, and `package.json`, the product routes, the order routes and the deployment config were all modified.\n\nWhat you have since found out yourself: the search runs `WHERE lower(name) LIKE \'%term%\'` with no index; the product team only needs **prefix** search ("starts with"); nobody asked for a cache.\n\nWrite (a) your assessment of the session in terms of looping and drifting, (b) the decision you now make as a human, and (c) the restart brief. This application cannot inspect your answer; assess it against the rubric honestly.',
    starter: 'Assessment (loop / drift signals):\n\nMy decision:\n\nRestart brief\nContext:\nTask:\nConstraints:\nAcceptance criteria:\nExamples:\nNon-goals:\n',
    solution: 'Assessment: The session drifted from "make search faster" to "build a distributed cache": by attempt 3 it touched order routes and deployment config and added a package, none of which the ask mentions. It also looped: the two-instance test failed in attempt 2 and failed the same way in attempt 3. My own corrections ("must appear", "must work with two instances") patched symptoms of an approach nobody had chosen. The original ask had no acceptance criterion and no constraint, so "add a cache" was a legitimate reading of it.\n\nMy decision: No cache. The cause is a query that cannot use an index. Product only needs prefix search, so the design is: store a lower-cased name column, index it, and query with a prefix pattern. That is a design decision with trade-offs (no "contains" search) which I have confirmed with the product team; it goes into the brief as a constraint rather than being left to the implementation. I reset the working tree to the checkpoint before attempt 1; nothing from the three attempts is kept.\n\nRestart brief\nContext: Express + SQLite. Search is searchProducts(db, orgId, term) in src/repo/products.js, currently WHERE lower(name) LIKE \'%term%\'. About 20,000 products per organisation. Migrations are numbered SQL files.\nTask: Make product search a prefix search that uses an index.\nConstraints: No cache of any kind. No new packages. Placeholders only; escape % and _ in the term. Keep the function signature and the organisation filter. Touch only one new migration, src/repo/products.js and its test file.\nAcceptance criteria:\n- Searching "red" returns products whose name starts with "red", case-insensitively, for the caller\'s organisation only.\n- A product created after the server started is found immediately (no stale results, any number of instances).\n- EXPLAIN QUERY PLAN for the search shows the new index being used, not a full table scan.\n- A term containing % or _ is treated literally.\n- Existing search tests still pass, except the ones asserting "contains" behaviour, which I will update myself and list in the review.\nExamples: products "Red pen", "Bored ape", "red ink": "RED" returns Red pen and red ink, not Bored ape.\nNon-goals: No "contains" search, no ranking, no changes to order routes, deployment config or package.json.\n\nFirst verification: read the migration and the query, run EXPLAIN QUERY PLAN myself, run my create-then-search test.',
    rubric: rubric([
      ['loop', 'Names the looping signal: the same two-instance test failing again after a "fix".'],
      ['drift', 'Names the drifting signal: files, a package and infrastructure outside the ask being changed.'],
      ['root-gap', 'Identifies that the original ask lacked acceptance criteria or constraints, so the cache was a guess about the approach.'],
      ['human-decision', 'States a design decision made by the human (for example index plus prefix search, no cache) with its trade-off.'],
      ['reset', 'Says the work returns to a clean checkpoint and does not build on the three attempts.'],
      ['new-info', 'The restart brief contains information the original lacked: the cause, the prefix-only requirement, and a no-cache constraint or non-goal.'],
      ['checkable', 'Acceptance criteria are checkable and include freshness (new products appear) and some evidence that the query is actually faster or uses an index.'],
    ]),
    hints: ['What did each of your corrections have in common?', 'Which choice in this story was never made by a person?', 'A restart brief must differ from the original. List what you know now that you did not write down then.'],
    explanation: 'Three rounds of corrections steered the cache; nobody had decided that a cache was the right design. A senior response recognises both patterns, takes the design decision back, discards the attempts without regret, and writes a brief that carries the new knowledge: the real cause, the real requirement, and explicit non-goals for everything that drifted in. The evidence requested (a query plan, a freshness test) is chosen to be checkable by the reviewer.',
  }),
]);

export default module_(M, 'Scoping and Steering', [small, steer]);
