import { lesson, module_, codeEx, fnEx, quiz, flashcard, parsonsEx, fillEx, matchEx, stepsEx, writtenEx } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';
import { spotFix } from '../_reading.mjs';
import { t, ref, S, has, PURE } from './_local.mjs';

const M = 'the-pr';

// ---------- Lesson 7: one concern per PR ----------

const scopingPrs = lesson('scoping-prs', 'One Concern per Pull Request', `
## A PR is a unit of review, not a unit of work

Your ticket may take three days. That does not mean it should arrive as one three-day pull request. A reviewer can check one idea at a time, so the most useful PR holds **one concern**: one thing whose correctness can be judged with one question.

| Kind of change | The reviewer's one question |
|---|---|
| Pure refactor (rename, extract, move) | "Is behaviour identical?" Existing tests pass, unchanged. |
| Behaviour change (feature, fix) | "Is the new behaviour right?" New tests fail without it. |
| Schema migration | "Is it safe to deploy and to roll back?" |
| Formatting-only change | "Is it purely mechanical?" |
| Dependency upgrade | "Does its changelog list anything breaking for us?" |

Mix two kinds and neither question can be answered. A 400-line diff that renames a variable *and* changes one comparison hides the comparison among the renames.

### Separate the refactor from the behaviour change

If the feature is easier after a clean-up, do the clean-up **first, as its own PR**. It should change no test expectations. Then the feature PR is small and every line in it matters.

### Stacking

When PR B needs PR A's code, you do not have to wait for A to merge. Branch B from A's branch and open B *against A*. That is a **stack**. The reviewer sees only B's own diff.

Trade-offs: stacks keep each PR small and keep you moving, but every change to A means updating B (the mechanics of rebasing are in **Git & Collaboration**), and stacks deeper than two or three get expensive to maintain. A stack merges bottom-up: A first, then B is retargeted to the main branch.

### Worked example

You are adding an order discount and you notice \`receiptLines\` duplicates the money formatting. Your working tree contains three kinds of edit:

1. extracting \`formatCents\` and using it in four places (refactor),
2. the discount logic in \`orderTotalCents\` and its tests (behaviour),
3. a reformat of the whole file by your editor (mechanical).

One PR would be about 300 changed lines, of which roughly 25 are the feature. Split:

- **PR 1** "Extract formatCents (no behaviour change)": tests untouched and green.
- **PR 2** stacked on PR 1, "Order discount": the 25 lines and their tests.
- The reformat is **dropped**, or sent as its own PR that says "formatting only".

Now the question for PR 1 is "identical?", and for PR 2 "is the discount right?". Each can be answered in minutes.

### Common mistakes

- "While I was there" changes: an unrelated fix or rename that rides along in a feature PR.
- A refactor PR that also edits test expectations. If an expectation changed, behaviour changed.
- Splitting so finely that no PR makes sense by itself. A PR should still build and pass tests.
- Opening a fourth PR on top of three unreviewed ones instead of asking for review of the first.
`, [
  quiz({
    slug: 'quiz-single-concern',
    prompt: 'Which pull request holds a single concern?',
    options: [
      'Add CSV export, rename `usr` to `user` everywhere, and bump the linter version',
      'Extract `formatCents` and use it in four places, with no test changes',
      'Fix the rounding bug and reformat the three files it happens to touch',
      'Add the discount feature and delete an old endpoint nobody seems to use',
    ],
    answer: 1,
    hints: ['For which PR can the reviewer ask exactly one question?'],
    explanation: 'The extraction is a pure refactor: the reviewer only has to confirm that behaviour is identical, and unchanged passing tests support that. Each of the other three mixes a behaviour change with something mechanical or unrelated, so the important lines are buried.',
    skills: ['version-control'],
  }),
  flashcard({
    slug: 'card-refactor-first',
    front: 'Why send a refactor as its own PR before the feature that needs it?',
    back: 'The reviewer can check "behaviour is identical" (existing tests pass, unchanged) separately from "the new behaviour is right". Mixed together, the few lines that change behaviour hide among the mechanical ones.',
    explanation: 'A refactor PR that needs to change a test expectation is no longer a pure refactor, and that is useful to discover.',
    skills: ['version-control'],
  }),
  flashcard({
    slug: 'card-stacked-pr',
    front: 'What is a stacked PR, and what does it cost?',
    back: 'A PR whose base is another unmerged PR\'s branch, so its diff shows only its own change. Cost: whenever the lower PR changes, the upper ones must be updated, and deep stacks are slow to maintain.',
    explanation: 'Stacks merge from the bottom: the base PR first, after which the next one is retargeted to the main branch.',
    skills: ['version-control'],
  }),
  stepsEx({
    slug: 'worked-split-tangled',
    title: 'Worked example: splitting a tangled change',
    prompt: 'Your branch for "customers can reschedule a booking" has grown. Decide how it should reach review.',
    steps: [
      {
        text: 'The branch contains:\n\n- (a) `rescheduleBooking` and its tests: 60 lines.\n- (b) a rename of `b` to `booking` across `bookings.js`: 45 lines.\n- (c) a fix for a wrong time format in `describe` that you noticed on the way: 4 lines plus a test.\n- (d) the reschedule button and dialog in the UI: 120 lines.',
        question: 'Which item should definitely not travel in the same PR as (a)?',
        options: [
          '(d), since UI always goes separately',
          '(b), the rename across the file',
          'None; they are all in one module',
          '(a) itself should be dropped',
        ],
        answer: 1,
      },
      {
        text: 'The rename touches the same file as the new function, so in one PR the reviewer could not tell which changed lines are "same code, new name" and which are new logic. It becomes **PR 1: rename only, no behaviour change**. Next: the time-format fix (c).',
        question: 'Where does the bug fix (c) belong?',
        options: [
          'In PR 1, with the rename',
          'In its own small PR',
          'In the reschedule PR',
          'Nowhere; leave the bug',
        ],
        answer: 1,
      },
      {
        text: 'It is a behaviour change unrelated to rescheduling, with its own test and its own risk. As its own PR it can be reviewed in two minutes, merged today, and reverted alone if it turns out that something depended on the old format. Now (a) and (d): the backend function and the UI that calls it.',
        question: 'The backend and the UI have different reviewers. Which of these is a reasonable way to send (a) and (d)?',
        options: [
          'Only (a); remove the UI from the ticket',
          '(a) first, then (d) stacked on it',
          '(d) first, with the function mocked forever',
          'Hold both until the whole feature is perfect',
        ],
        answer: 1,
      },
      {
        text: 'Stack them: the two halves have different reviewers and different risks, and the function is reviewable (with its tests) before any UI exists. A single 180-line PR would not be wrong on a team where one person reviews both, which is why the question named the reviewers. Final plan:\n\n1. **PR 1** Rename `b` to `booking` (no behaviour change).\n2. **PR 2** Fix time format in `describe` (independent of the others).\n3. **PR 3** `rescheduleBooking` with tests, based on PR 1.\n4. **PR 4** Reschedule UI, stacked on PR 3.\n\nFour small PRs, each answerable with one question, and only one stack of depth two.',
      },
    ],
    hints: ['For each item, name the single question a reviewer would ask about it.'],
    explanation: 'The rename and the new function fight over the same lines, so they must be separated. The unrelated fix gets its own PR so it can merge and revert independently. The backend and UI can go together or stacked; what decides it is size and who reviews each part.',
    skills: ['version-control'],
  }),
  matchEx({
    slug: 'match-change-kinds',
    prompt: 'Match each kind of change to what its reviewer mainly needs to verify.',
    pairs: [
      ['Pure refactor', 'Existing tests pass with no edits'],
      ['Behaviour change', 'New tests fail without the change'],
      ['Schema migration', 'Old code still runs after it deploys'],
      ['Formatting-only change', 'The diff is purely mechanical'],
      ['Dependency upgrade', 'The changelog has no breaking entry'],
    ],
    hints: ['Each kind has its own proof. Which proof belongs to "nothing should behave differently"?'],
    explanation: 'Different kinds of change are verified in different ways, which is the practical reason to keep them in separate PRs. A reviewer hunting for a breaking changelog entry is not in the right frame of mind to judge a new business rule in the same diff.',
  }),
  parsonsEx({
    slug: 'parsons-stack-order',
    title: 'Order a stack for merging',
    prompt: 'These five PRs deliver "partial payments", each stacked on the one that must merge before it. Arrange them in the order they should merge. Rules: a refactor goes before the behaviour that builds on it; the function that reads `paidCents` with a default must exist before anything writes the field; the UI comes after the function it calls; removing the flag is last.',
    lines: [
      'Extract the `money()` formatting helper in invoices.js (no behaviour change)',
      'Add `balanceDue`, which treats a missing `paidCents` as 0',
      'Add `recordPayment` and the part-paid label, behind a flag',
      'Add the payment form to the invoice screen, behind the same flag',
      'Remove the flag once the feature has been verified in production',
    ],
    hints: ['Which PR reads `paidCents`, and which one is the first to write it?', 'A PR cannot merge before the PR it is stacked on.'],
    explanation: 'The stack merges bottom-up. The refactor is first because everything else is built on the helper, the reader comes before the writer so that no code ever sees a field it cannot handle, the UI follows the function it calls, and the flag is removed only after the feature has proved itself.',
    skills: ['version-control'],
  }),
  await spotFix({
    slug: 'spot-refactor-hides-change',
    format: 'pr-review',
    title: 'A "rename only" PR changed who pays a late fee',
    prompt: `A PR titled **"Rename amt to amountCents (no behaviour change)"** was approved quickly: 60 lines of renames. After it shipped, customers were charged a late fee **on the due date itself**. Before the PR the function read:

~~~js
var amt = invoice.amountCents;
if (invoice.status !== 'sent') return amt;
if (invoice.dueDate >= today) return amt;
~~~

This is the function after the PR. Click the line that is not a pure rename.`,
    code: `function applyLateFee(invoice, today) {
  var amountCents = invoice.amountCents;
  if (invoice.status !== 'sent') return amountCents;
  if (invoice.dueDate > today) return amountCents;
  var feeCents = Math.round(amountCents * 0.02);
  if (feeCents < 500) feeCents = 500;
  return amountCents + feeCents;
}`,
    fixed: `function applyLateFee(invoice, today) {
  var amountCents = invoice.amountCents;
  if (invoice.status !== 'sent') return amountCents;
  if (invoice.dueDate >= today) return amountCents;
  var feeCents = Math.round(amountCents * 0.02);
  if (feeCents < 500) feeCents = 500;
  return amountCents + feeCents;
}`,
    check: {
      driver: `const invoice = { amountCents: 10000, status: 'sent', dueDate: '2026-03-10' };
console.log('day before', applyLateFee(invoice, '2026-03-09'));
console.log('due date', applyLateFee(invoice, '2026-03-10'));
console.log('day after', applyLateFee(invoice, '2026-03-11'));`,
      buggy: 'day before 10000\ndue date 10500\nday after 10500',
      fixed: 'day before 10000\ndue date 10000\nday after 10500',
    },
    hints: ['Compare each line with the "before" version, ignoring the variable name.', 'Look at the comparison operators.'],
    explanation: 'One comparison went from `>=` to `>`, so an invoice due today is now treated as late. Among 60 renamed lines a one-character change is nearly invisible, which is exactly why a refactor PR must contain nothing else. If the due-date rule really had to change, it deserved its own PR with a test that names the due date.',
    skills: ['debugging', 'version-control'],
  }),
  pureFnEx({
    slug: 'plan-prs',
    title: 'Group a working tree by concern',
    difficulty: 1,
    prompt: 'Export `planPrs(changes)`. Each change is `{ file, concern }`. Return one entry per concern, `{ concern, files }`, in the order each concern first appears, with `files` sorted alphabetically and without duplicates. Do not modify the input.',
    fn: 'planPrs',
    starter: S('planPrs(changes)'),
    solution: `export function planPrs(changes) {
  const groups = new Map();
  for (const change of changes) {
    if (!groups.has(change.concern)) groups.set(change.concern, new Set());
    groups.get(change.concern).add(change.file);
  }
  return [...groups].map(([concern, files]) => ({ concern, files: [...files].sort() }));
}`,
    cases: [
      { args: [[{ file: 'orders.js', concern: 'discount' }, { file: 'receipt.js', concern: 'extract-format' }, { file: 'orders.test.js', concern: 'discount' }, { file: 'orders.js', concern: 'extract-format' }]],
        expect: [{ concern: 'discount', files: ['orders.js', 'orders.test.js'] }, { concern: 'extract-format', files: ['orders.js', 'receipt.js'] }] },
      { args: [[]], expect: [] },
      { args: [[{ file: 'b.js', concern: 'fix' }, { file: 'a.js', concern: 'fix' }, { file: 'b.js', concern: 'fix' }]], expect: [{ concern: 'fix', files: ['a.js', 'b.js'] }] },
      { args: [[{ file: 'bookings.js', concern: 'rename' }, { file: 'describe.js', concern: 'fix-time-format' }, { file: 'calendar.js', concern: 'rename' }, { file: 'bookings.js', concern: 'add-reschedule' }]],
        expect: [{ concern: 'rename', files: ['bookings.js', 'calendar.js'] }, { concern: 'fix-time-format', files: ['describe.js'] }, { concern: 'add-reschedule', files: ['bookings.js'] }] },
    ],
    hints: ['A `Map` keeps keys in insertion order, which gives you "first appearance" for free.'],
    explanation: 'Listing your changes by concern before opening a PR shows at a glance whether the branch is one PR or several. A `Map` of `Set`s keeps concerns in the order you met them and removes duplicate file names.',
    skills: ['data-transformation'],
  }),
  pureFnEx({
    slug: 'split-refactor',
    title: 'Which files tie the two PRs together?',
    prompt: 'Export `splitRefactor(hunks)`. Each hunk is `{ file, kind }` with `kind` either `"refactor"` or `"behaviour"`. Return `{ refactor, behaviour, overlap }`: the files with at least one refactor hunk, the files with at least one behaviour hunk, and the files that appear in **both** lists. Each list is sorted alphabetically without duplicates. Do not modify the input.',
    fn: 'splitRefactor',
    starter: S('splitRefactor(hunks)'),
    solution: `export function splitRefactor(hunks) {
  const filesOf = (kind) => [...new Set(hunks.filter((hunk) => hunk.kind === kind).map((hunk) => hunk.file))].sort();
  const refactor = filesOf('refactor');
  const behaviour = filesOf('behaviour');
  return { refactor, behaviour, overlap: refactor.filter((file) => behaviour.includes(file)) };
}`,
    cases: [
      { args: [[{ file: 'orders.js', kind: 'refactor' }, { file: 'receipt.js', kind: 'refactor' }, { file: 'orders.js', kind: 'behaviour' }, { file: 'orders.test.js', kind: 'behaviour' }, { file: 'orders.js', kind: 'refactor' }]],
        expect: { refactor: ['orders.js', 'receipt.js'], behaviour: ['orders.js', 'orders.test.js'], overlap: ['orders.js'] } },
      { args: [[{ file: 'b.js', kind: 'behaviour' }, { file: 'a.js', kind: 'behaviour' }]], expect: { refactor: [], behaviour: ['a.js', 'b.js'], overlap: [] } },
      { args: [[{ file: 'z.js', kind: 'refactor' }, { file: 'a.js', kind: 'refactor' }, { file: 'z.js', kind: 'behaviour' }, { file: 'a.js', kind: 'behaviour' }]], expect: { refactor: ['a.js', 'z.js'], behaviour: ['a.js', 'z.js'], overlap: ['a.js', 'z.js'] } },
      { args: [[]], expect: { refactor: [], behaviour: [], overlap: [] } },
      { args: [[{ file: 'orders.js', kind: 'refactor' }, { file: 'orders.js', kind: 'refactor' }, { file: 'receipt.js', kind: 'behaviour' }, { file: 'receipt.js', kind: 'behaviour' }]], expect: { refactor: ['orders.js'], behaviour: ['receipt.js'], overlap: [] } },
    ],
    hints: ['Write one helper that returns the sorted, de-duplicated files for a kind, and call it twice.', 'The overlap is the refactor files that are also in the behaviour list.'],
    explanation: 'Files in `overlap` are edited by both PRs, so the two cannot be reviewed independently: the behaviour PR must be stacked on the refactor PR, or wait for it. An empty overlap means the PRs can be opened side by side.',
    skills: ['data-transformation', 'version-control'],
  }),
  codeEx({
    slug: 'retarget-stack',
    title: 'Merge the bottom of a stack',
    prompt: 'Export `retargetStack(prs, mergedId)`. Each PR is `{ id, base }`, where `base` is `"main"` or the `id` of another PR in the list. Model merging one PR:\n\n- If no PR has `mergedId`, throw `new Error("unknown PR: " + mergedId)`.\n- A PR can merge only when its own base is `"main"`. Otherwise throw `new Error("merge the base first: " + base)`.\n- Return a **new** list without the merged PR, in which every PR that was based on it now has base `"main"`. Other PRs are returned as the same objects. Do not modify the input.',
    starter: S('retargetStack(prs, mergedId)'),
    solution: `export function retargetStack(prs, mergedId) {
  const merged = prs.find((pr) => pr.id === mergedId);
  if (!merged) throw new Error('unknown PR: ' + mergedId);
  if (merged.base !== 'main') throw new Error('merge the base first: ' + merged.base);
  return prs
    .filter((pr) => pr.id !== mergedId)
    .map((pr) => (pr.base === mergedId ? { ...pr, base: 'main' } : pr));
}`,
    tests: [
      t('merging the bottom PR retargets the PR above it', `${has('retargetStack')} ${PURE}
        const prs = freeze([{ id: 'rename', base: 'main' }, { id: 'reschedule', base: 'rename' }, { id: 'reschedule-ui', base: 'reschedule' }, { id: 'time-fix', base: 'main' }]);
        const next = pure('retargetStack', () => mod.retargetStack(prs, 'rename'));
        assert.deepStrictEqual(next, [{ id: 'reschedule', base: 'main' }, { id: 'reschedule-ui', base: 'reschedule' }, { id: 'time-fix', base: 'main' }]);
        assert.equal(next[1], prs[2], 'PRs that did not change stay the same objects');
        assert.deepStrictEqual(prs[1], { id: 'reschedule', base: 'rename' });`),
      t('two PRs on the same base are both retargeted', `${has('retargetStack')}
        assert.deepStrictEqual(mod.retargetStack([{ id: 'a', base: 'main' }, { id: 'b', base: 'a' }, { id: 'c', base: 'a' }], 'a'), [{ id: 'b', base: 'main' }, { id: 'c', base: 'main' }]);`),
      t('extra fields on a retargeted PR are kept', `${has('retargetStack')}
        assert.deepStrictEqual(mod.retargetStack([{ id: 'a', base: 'main' }, { id: 'b', base: 'a', title: 'Feature' }], 'a'), [{ id: 'b', base: 'main', title: 'Feature' }]);`),
      t('a PR in the middle of a stack cannot merge first', `${has('retargetStack')}
        assert.throws(() => mod.retargetStack([{ id: 'a', base: 'main' }, { id: 'b', base: 'a' }], 'b'), { message: 'merge the base first: a' });`),
      t('an unknown PR is an error', `${has('retargetStack')}
        assert.throws(() => mod.retargetStack([{ id: 'a', base: 'main' }], 'zz'), { message: 'unknown PR: zz' });`),
    ],
    hints: ['Find the merged PR first and handle the two error cases before building anything.', '`filter` then `map`: drop the merged PR, and return a copy with a new base only for PRs that pointed at it.'],
    explanation: 'A stack merges from the bottom. Once the lowest PR is in the main branch, the PRs that were based on it are really based on main, and saying so keeps their diffs showing only their own change. This is a simplified model; hosting services and stacking tools perform the retarget for you or ask you to, depending on the tool.',
    skills: ['version-control', 'immutability'],
  }),
  quiz({
    slug: 'quiz-stack-tradeoff',
    difficulty: 2,
    prompt: 'You have PR A in review and want to start work that depends on it. A reviewer has already asked for a significant restructure of A. What is the most sensible move?',
    options: [
      'Stack PRs B, C and D on A now so that no time is lost waiting',
      'Rework A first, then stack B on the new version',
      'Copy A\'s code into B so that B does not depend on A at all',
      'Merge A without approval, because other work is blocked on it',
    ],
    answer: 1,
    hints: ['Everything stacked on A must be updated whenever A changes.'],
    explanation: 'A is about to change substantially, and every PR stacked on it would have to be rebuilt on the new version. Settling A first costs a little waiting and saves rework. Copying the code creates two diverging versions, and merging without approval gives up the review the restructure request came from.',
    skills: ['version-control'],
  }),
]);

// ---------- Lesson 8: description, test plan, self-review ----------

const descriptionAndSelfReview = lesson('description-and-self-review', 'The Description, the Test Plan and Self-Review', `
## The description is the first thing reviewed

A reviewer opens your PR knowing nothing. The description decides whether the next ten minutes are spent understanding or guessing. A widely used template has five parts:

- **What**: the change, in one or two sentences, in terms of behaviour.
- **Why**: the problem and a link to the ticket. This is what lets a reviewer judge whether the approach fits.
- **How to test**: numbered steps anyone can follow, each with the **expected result**.
- **Risk**: what could go wrong and what you did about it. "None" is rarely true; say what you checked.
- **Rollback**: how to undo it. "Revert this PR" is a fine answer when it is true. It is not true when the PR includes a data migration.

Templates vary between teams; the five questions do not. The cost of writing them is a few minutes, and the benefit is that review comments are about the code and not "what does this do?".

### The test plan maps to the criteria

Take the ticket's acceptance criteria and show how each one was checked: an automated test by name, or a manual step with its expected result. A criterion with nothing next to it is either untested or not done. This is also the best self-check you have: writing the plan is when you notice that criterion 4 was never implemented.

### Worked example

Weak:

    Fixed discount stuff. Tested locally.

Strong:

    ## What
    Orders can carry discountCents. The total is subtotal + tax - discount, never below 0,
    and receipts show a Discount line.

    ## Why
    Support applies goodwill discounts by hand today (ORD-212).

    ## How to test
    1. Open order 1042 in staging and set a discount of 5.00.
       Expected: receipt shows "Discount  -$5.00" and the total drops by 5.00.
    2. Open any order with no discount. Expected: receipt identical to before.
    Automated: AC1-AC6 in orders.test.js ("discount: ..." tests).

    ## Risk
    Totals change for discounted orders only. orderSubtotal and orderTax are untouched,
    so the finance export is unaffected (pinned by two characterization tests).

    ## Rollback
    Revert this PR. No migration; old code ignores discountCents.

Line by line: "What" describes behaviour, not files. "Why" links the ticket. Step 2 of the test plan is the old-behaviour check. "Risk" names the callers that were considered. "Rollback" states why a plain revert is safe.

### Self-review before you ask for review

Read your own diff, top to bottom, in the review tool, as if someone else wrote it. A common checklist:

1. Does every changed line belong to this PR's one concern?
2. Is each acceptance criterion visibly covered?
3. Are there debug leftovers, commented-out code, or a focused test?
4. Are there tests for the old behaviour as well as the new?
5. Would the description let someone test this without asking you anything?

Giving review to others is taught elsewhere (**Engineering Practice**, **Git & Collaboration** and "Reviewing Diffs" in **Reading Unfamiliar Code**). Self-review is those same skills pointed at your own work, before you spend a colleague's time.

### Common mistakes

- A description that lists files ("changed orders.js") instead of behaviour.
- "How to test: run the tests." That is the pipeline's job; say what a human should see.
- Leaving out the rollback section when there is a migration, which is exactly when it matters.
- Requesting review before reading your own diff, so the first round of comments is things you would have caught.
`, [
  quiz({
    slug: 'quiz-why-section',
    prompt: 'What belongs in the **Why** section of a PR description?',
    options: [
      'A list of every file that was changed and how many lines were touched in each',
      'The problem being solved, with a link to the ticket',
      'Step-by-step instructions for checking the change in the staging environment',
      'The command that reverts the change if something goes wrong in production',
    ],
    answer: 1,
    hints: ['Which part lets a reviewer judge whether the approach fits the need?'],
    explanation: 'The Why is the problem and its ticket. Without it a reviewer can check that the code does what it says, but not whether that was the right thing to do. The file list is visible in the diff, and the other two options are the How to test and Rollback sections.',
  }),
  flashcard({
    slug: 'card-rollback',
    front: 'When is "revert this PR" **not** a sufficient rollback plan?',
    back: 'When the change is not undone by reverting code: a data migration ran, data was written in a new format, or other systems already depend on the new behaviour.',
    explanation: 'The Rollback section exists to make you check this before merging, not during an incident.',
    skills: ['deployment'],
  }),
  parsonsEx({
    slug: 'parsons-pr-description',
    title: 'Assemble a PR description',
    prompt: 'Arrange the lines into a PR description that follows the template order: What, Why, How to test, Risk, Rollback. Each heading is followed by its own content line.',
    lines: [
      '## What',
      'Invoices can be voided only with a reason, which is stored as `voidReason`.',
      '## Why',
      'Finance cannot tell why invoices were voided (ticket BIL-88).',
      '## How to test',
      'Void a sent invoice with no reason: expect the error "void needs a reason".',
      '## Risk',
      'Low: two-argument `transition` calls are unchanged and covered by existing tests.',
      '## Rollback',
      'Revert this PR; no migration, and old code ignores `voidReason`.',
    ],
    hints: ['Place the five headings first, then decide which sentence answers each.'],
    explanation: 'What states the behaviour, Why names the problem and ticket, How to test gives a step with its expected result, Risk says what could break and why it should not, and Rollback explains why a revert is safe. Reading the five in this order moves from "what is this?" to "what if it goes wrong?".',
  }),
  stepsEx({
    slug: 'worked-grade-description',
    title: 'Worked example: grading a description',
    prompt: 'A PR implements "partial payments on invoices". Grade its description against the template, then improve it.',
    steps: [
      {
        text: 'The description as submitted:\n\n> **Partial payments**\n> Added recordPayment and balanceDue in invoices.js, updated listLabel. Also updated tests. Tested locally, works.',
        question: 'Which template question does this description answer best?',
        options: ['What', 'Why', 'How to test', 'Rollback'],
        answer: 0,
      },
      {
        text: 'It answers a thin version of **What**, and it does so by listing functions, not behaviour. There is no Why, no steps, no risk and no rollback. Start with How to test. The ticket has a criterion: *"An invoice marked paid by the old button has a balance of 0."*',
        question: 'Which test-plan entry covers that criterion properly?',
        options: [
          'Run the test suite and confirm everything is green',
          'Open INV-0031 (marked paid in March): balance shows $0.00',
          'Check that old invoices still work exactly as they did before this PR',
          'Verified by the author on a local database copy',
        ],
        answer: 1,
      },
      {
        text: 'A usable step names the data, the action and the expected result. "Run the suite" is the pipeline\'s job, "still work" has no expected result, and "verified by the author" cannot be repeated by anyone. Now Risk. The change reads a new field, `paidCents`, that no existing invoice has.',
        question: 'Which sentence is the most useful Risk entry?',
        options: [
          'No risk, the change is small and well tested',
          'Old invoices lack paidCents; every read defaults it to 0',
          'There may be some unknown risks with legacy data',
          'Payments are important, so please review this one especially carefully',
        ],
        answer: 1,
      },
      {
        text: 'It names the specific hazard and what was done about it, so the reviewer knows where to look. The rewritten description:\n\n> **What**: A sent invoice can take part payments. The list shows the balance for part-paid invoices, and a fully paid invoice becomes `paid`.\n> **Why**: Customers pay large invoices in instalments; today finance tracks that in a spreadsheet (BIL-104).\n> **How to test**: (1) Open sent invoice INV-0040 ($125.00), record $50.00: label shows "$75.00 due". (2) Record $75.00: status becomes paid. (3) Open INV-0031, marked paid in March: balance $0.00. Automated: AC1-AC7 in invoices.test.js.\n> **Risk**: Old invoices lack `paidCents`; every read defaults it to 0. `createInvoice` output is unchanged, so the mobile contract snapshot still passes.\n> **Rollback**: Revert. No migration. Invoices that received part payments keep a `paidCents` field that old code ignores.',
      },
    ],
    hints: ['For each sentence of the original, ask which of the five questions it answers.'],
    explanation: 'The original told the reviewer which functions changed, which the diff already shows. The rewrite answers the five questions, ties test steps to named data and expected results, and puts the one real hazard (old data without the new field) where the reviewer will see it.',
  }),
  await spotFix({
    slug: 'spot-criterion-blank-name',
    format: 'pr-review',
    title: 'Which criterion does this diff miss?',
    prompt: `Ticket "Users can create tags" has four acceptance criteria:

1. A missing name is rejected with \`"name is required"\`.
2. A name made only of spaces is rejected with the same message.
3. Names are stored trimmed.
4. A name longer than 50 characters (after trimming) is rejected.

The PR description says all four are covered. In review, creating a tag named \`"   "\` succeeds and stores an empty name. Click the line that fails a criterion.`,
    code: `function validateTag(input) {
  var errors = [];
  if (!input.name) errors.push('name is required');
  else if (input.name.trim().length > 50) errors.push('name is too long');
  return { ok: errors.length === 0, errors: errors, value: { name: (input.name || '').trim() } };
}`,
    fixed: `function validateTag(input) {
  var errors = [];
  if (!input.name || !input.name.trim()) errors.push('name is required');
  else if (input.name.trim().length > 50) errors.push('name is too long');
  return { ok: errors.length === 0, errors: errors, value: { name: (input.name || '').trim() } };
}`,
    check: {
      driver: `const show = (input) => { const r = validateTag(input); console.log(r.ok, JSON.stringify(r.value.name), r.errors.join(',')); };
show({ name: ' urgent ' });
show({});
show({ name: '   ' });
show({ name: 'x'.repeat(51) });`,
      buggy: 'true "urgent" \nfalse "" name is required\ntrue "" \nfalse "' + 'x'.repeat(51) + '" name is too long',
      fixed: 'true "urgent" \nfalse "" name is required\nfalse "" name is required\nfalse "' + 'x'.repeat(51) + '" name is too long',
    },
    hints: ['Take the criteria one at a time and find the line that implements each.', 'A string of three spaces is truthy.'],
    explanation: 'Criterion 2 has no line that implements it: `!input.name` is false for `"   "`, so the blank name passes validation and is then trimmed to an empty string by criterion 3\'s code. Mapping each criterion to a line (and to a test) before requesting review is how the author would have found this, since criterion 2 would have had nothing next to it.',
    skills: ['crud-validation', 'debugging'],
  }),
  await spotFix({
    slug: 'spot-criterion-owner-only',
    format: 'pr-review',
    title: 'The diff passes the demo and misses a criterion',
    prompt: `Ticket "Archive a project" has these acceptance criteria:

1. An unknown project id returns 404.
2. Only the project owner or an admin may archive; anyone else gets 403.
3. Archiving an already archived project returns 409.
4. On success the project gets an \`archivedAt\` timestamp and the response is 200.

The author demonstrated it as the owner and it worked. A tester then signed in as an ordinary member of another team, archived the same kind of project, and got 200. Click the line that fails a criterion. *(The handler runs against a plain-object simulation of a request and response.)*`,
    code: `function archiveProject(req, res, repo) {
  var project = repo.get(req.params.id);
  if (!project) return res.status(404).json({ error: 'not_found' });
  if (!req.user) return res.status(403).json({ error: 'forbidden' });
  if (project.archivedAt) return res.status(409).json({ error: 'already_archived' });
  repo.save({ id: project.id, ownerId: project.ownerId, archivedAt: req.now });
  return res.status(200).json({ ok: true });
}`,
    fixed: `function archiveProject(req, res, repo) {
  var project = repo.get(req.params.id);
  if (!project) return res.status(404).json({ error: 'not_found' });
  if (!req.user || (req.user.id !== project.ownerId && req.user.role !== 'admin')) return res.status(403).json({ error: 'forbidden' });
  if (project.archivedAt) return res.status(409).json({ error: 'already_archived' });
  repo.save({ id: project.id, ownerId: project.ownerId, archivedAt: req.now });
  return res.status(200).json({ ok: true });
}`,
    check: {
      driver: `const attempt = (label, user) => {
  const rows = { p1: { id: 'p1', ownerId: 7, archivedAt: null } };
  const repo = { get: (id) => rows[id], save: (row) => { rows[row.id] = row; } };
  const res = { code: 200, status(c) { this.code = c; return this; }, json() { return this; } };
  archiveProject({ params: { id: 'p1' }, user, now: '2026-03-01' }, res, repo);
  console.log(label, res.code, rows.p1.archivedAt);
};
attempt('owner', { id: 7, role: 'member' });
attempt('admin', { id: 2, role: 'admin' });
attempt('stranger', { id: 9, role: 'member' });
attempt('anonymous', undefined);`,
      buggy: 'owner 200 2026-03-01\nadmin 200 2026-03-01\nstranger 200 2026-03-01\nanonymous 403 null',
      fixed: 'owner 200 2026-03-01\nadmin 200 2026-03-01\nstranger 403 null\nanonymous 403 null',
    },
    hints: ['Which line is supposed to implement criterion 2? Read what it actually checks.', 'Being signed in is not the same as being the owner.'],
    explanation: 'The permission line checks only that somebody is signed in, so criterion 2 is half implemented: anonymous users are refused, but any signed-in user passes. The demo was run as the owner, the one user for whom the missing check makes no difference. A test plan with a row for "signed in as a non-owner: expect 403" would have exposed it before review.',
    skills: ['authorization', 'debugging'],
  }),
  fnEx({
    slug: 'missing-sections',
    title: 'Which description sections are missing?',
    prompt: 'Export `missingPrSections(description)`. The required sections are, in order: `"What"`, `"Why"`, `"How to test"`, `"Risk"`, `"Rollback"`. A section starts at a line of the form `## Name` (two hashes, whitespace, the name; compare names case-insensitively and ignore surrounding whitespace) and runs until the next line that starts with `## `, whatever that heading is called. A heading counts only when its whole name matches: `## Rollback plan` is a different section, not Rollback. Return the required section names that are either absent or have no non-blank line in their body, in the required order.',
    fn: 'missingPrSections',
    starter: S('missingPrSections(description)'),
    solution: `const REQUIRED = ['What', 'Why', 'How to test', 'Risk', 'Rollback'];

export function missingPrSections(description) {
  const filled = new Set();
  let current = null;
  for (const line of description.split('\\n')) {
    const heading = /^##\\s+(.+?)\\s*$/.exec(line);
    if (heading) current = heading[1].toLowerCase();
    else if (current !== null && line.trim() !== '') filled.add(current);
  }
  return REQUIRED.filter((name) => !filled.has(name.toLowerCase()));
}`,
    cases: [
      { args: ['## What\nAdds discounts.\n\n## Why\nORD-212\n\n## How to test\n1. Open order 1042.\n\n## Risk\nLow.\n\n## Rollback\nRevert.'], expect: [] },
      { args: ['Fixed discount stuff. Tested locally.'], expect: ['What', 'Why', 'How to test', 'Risk', 'Rollback'] },
      { args: ['## What\nAdds discounts.\n## Why\n\n   \n## How to test\n1. Open order 1042.\n## Rollback\nRevert.'], expect: ['Why', 'Risk'] },
      { args: ['##   what  \nAdds discounts.\n## WHY\nORD-212\n## how to TEST\nsteps\n## risk\nlow\n## rollback\nrevert'], expect: [] },
      { args: ['## What\n## Why\nORD-212\n## Screenshots\nimage\n## How to test\nsteps\n## Risk\nlow\n## Rollback\n'], expect: ['What', 'Rollback'] },
      { args: ['intro text\n### What\nnot a level-two heading\n## Risk\nlow'], expect: ['What', 'Why', 'How to test', 'Rollback'] },
      { args: ['## What\n## Notes for the reviewer\nPlease look at the tests first.\n## Why\nORD-212\n## How to test\nsteps\n## Risk\nlow\n## Rollback\nrevert'], expect: ['What'] },
      { args: ['## What changed in the tests\nNew cases.\n## Why\nORD-212\n## How to test\nsteps\n## Risk\nlow\n## Rollback plan\nrevert'], expect: ['What', 'Rollback'] },
    ],
    hints: ['Walk the lines once, remembering which section you are in.', 'Record a section as filled only when you meet a non-blank line inside it.', 'A heading immediately followed by another heading has an empty body.'],
    explanation: 'One pass with a "current section" variable is enough: a heading switches the section, and a non-blank line marks the current one as filled. Treating an empty section as missing matters, because a template with untouched headings looks complete at a glance and tells the reviewer nothing.',
    skills: ['text-parsing'],
  }),
  pureFnEx({
    slug: 'check-diff-against-criteria',
    title: 'Check a diff summary against the criteria',
    prompt: 'Export `checkDiffAgainstCriteria(criteriaIds, diff)`. `diff` is `{ testsAdded }`, a list of test names. By team convention a test names the criterion it proves, for example `"AC2: a blank name is rejected"`.\n\nReturn `{ tested, untested, unlinked }`:\n\n- `tested`: criterion ids that appear in at least one test name **as a whole token** (`AC1` must not match inside `AC10` or `XAC1`; a neighbouring letter or digit means no match). Input order.\n- `untested`: the remaining criterion ids, in input order.\n- `unlinked`: test names that mention none of the criterion ids, in input order.\n\nDo not modify the inputs.',
    fn: 'checkDiffAgainstCriteria',
    starter: S('checkDiffAgainstCriteria(criteriaIds, diff)'),
    solution: `export function checkDiffAgainstCriteria(criteriaIds, diff) {
  const mentions = (name, id) => new RegExp('(?<![A-Za-z0-9])' + id + '(?![A-Za-z0-9])').test(name);
  const tested = criteriaIds.filter((id) => diff.testsAdded.some((name) => mentions(name, id)));
  const untested = criteriaIds.filter((id) => !tested.includes(id));
  const unlinked = diff.testsAdded.filter((name) => !criteriaIds.some((id) => mentions(name, id)));
  return { tested, untested, unlinked };
}`,
    cases: [
      { args: [['AC1', 'AC2', 'AC3'], { testsAdded: ['AC1: a missing name is rejected', 'AC3: names are stored trimmed', 'renders the tag list'] }],
        expect: { tested: ['AC1', 'AC3'], untested: ['AC2'], unlinked: ['renders the tag list'] } },
      { args: [['AC1', 'AC10'], { testsAdded: ['AC10: the limit is enforced'] }], expect: { tested: ['AC10'], untested: ['AC1'], unlinked: [] } },
      { args: [['AC1'], { testsAdded: ['XAC1 is not a criterion', 'covers (AC1) and more', 'AC1b is something else'] }], expect: { tested: ['AC1'], untested: [], unlinked: ['XAC1 is not a criterion', 'AC1b is something else'] } },
      { args: [['AC2', 'AC1'], { testsAdded: [] }], expect: { tested: [], untested: ['AC2', 'AC1'], unlinked: [] } },
      { args: [[], { testsAdded: ['adds a helper'] }], expect: { tested: [], untested: [], unlinked: ['adds a helper'] } },
      { args: [['AC1', 'AC2'], { testsAdded: ['AC1 and AC2: create then archive'] }], expect: { tested: ['AC1', 'AC2'], untested: [], unlinked: [] } },
      { args: [['AC1', 'AC2'], { testsAdded: ['test_AC1_blank_name_rejected', 'tags/AC2-trimmed'] }], expect: { tested: ['AC1', 'AC2'], untested: [], unlinked: [] } },
    ],
    hints: ['A plain `includes` finds `AC1` inside `AC10`. You need to check the characters on both sides.', 'A lookbehind and a lookahead for "not a letter or digit" make a whole-token match.', 'Reuse the same "mentions" helper for all three lists.'],
    explanation: 'The result is the self-review question "which criterion does this diff miss?" answered mechanically: `untested` lists criteria with no proof, and `unlinked` lists tests that belong to no criterion, which often means unrelated work rode along. The whole-token match is the detail that matters; with a substring match, a ticket with ten criteria would report AC1 as tested the moment AC10 was. This is a team naming convention, not a feature of any test runner.',
    skills: ['testing', 'regex-basics'],
  }),
  fnEx({
    slug: 'test-plan-gaps',
    title: 'Find the holes in a test plan',
    prompt: 'Export `testPlanGaps(criteriaIds, steps)`. Each step of a manual test plan is `{ action, expected, covers }`, where `covers` is a list of criterion ids. A step is **usable** only when both `action` and `expected` are strings that are not blank after trimming. Return the criterion ids that are not covered by any usable step, in input order.',
    fn: 'testPlanGaps',
    starter: S('testPlanGaps(criteriaIds, steps)'),
    solution: `export function testPlanGaps(criteriaIds, steps) {
  const filled = (value) => typeof value === 'string' && value.trim() !== '';
  const usable = steps.filter((step) => filled(step.action) && filled(step.expected));
  return criteriaIds.filter((id) => !usable.some((step) => step.covers.includes(id)));
}`,
    cases: [
      { args: [['AC1', 'AC2', 'AC3'], [{ action: 'Record $50.00 on INV-0040', expected: 'Label shows "$75.00 due"', covers: ['AC1', 'AC3'] }]], expect: ['AC2'] },
      { args: [['AC1', 'AC2'], [{ action: 'Record a payment', expected: '   ', covers: ['AC1'] }, { action: 'Pay the rest', expected: 'Status becomes paid', covers: ['AC2'] }]], expect: ['AC1'] },
      { args: [['AC1'], [{ action: '', expected: 'Works', covers: ['AC1'] }, { action: 'Open INV-0031', expected: 'Balance shows $0.00', covers: ['AC1'] }]], expect: [] },
      { args: [['AC1', 'AC2'], []], expect: ['AC1', 'AC2'] },
      { args: [['AC1'], [{ action: 'Check it', covers: ['AC1'] }]], expect: ['AC1'] },
      { args: [['AC1', 'AC2'], [{ action: '   ', expected: 'Label shows "$75.00 due"', covers: ['AC1'] }, { expected: 'Status becomes paid', covers: ['AC2'] }]], expect: ['AC1', 'AC2'] },
    ],
    hints: ['First reduce the steps to the usable ones, then check each criterion against those.', 'A step with no `expected` at all must not count; test the type before trimming.'],
    explanation: 'A step without an expected result cannot fail, so it proves nothing, however many criteria it claims to cover. Filtering to usable steps first makes the rule explicit. Whatever this function returns is a list of criteria the PR description cannot yet claim.',
    skills: ['testing'],
  }),
  pureFnEx({
    slug: 'self-review-flags',
    title: 'A self-review checklist as code',
    prompt: 'Export `selfReviewFlags(pr, options)`. `pr.files` is a list of `{ path, added, removed }`. `options` is `{ maxLines, scope }`, where `scope` is a list of path prefixes this PR is supposed to touch. Return the flags that apply, in this order:\n\n- `"no-tests"`: at least one changed file is code (its path ends with `.js` but not `.test.js`), and no changed file ends with `.test.js`.\n- `"too-large"`: the sum of `added + removed` over all files is greater than `options.maxLines`.\n- `"out-of-scope"`: at least one file\'s path starts with none of the `scope` prefixes.\n\nReturn `[]` when nothing applies. Do not modify the inputs.',
    fn: 'selfReviewFlags',
    starter: S('selfReviewFlags(pr, options)'),
    solution: `export function selfReviewFlags(pr, options) {
  const flags = [];
  const isTest = (file) => file.path.endsWith('.test.js');
  const isCode = (file) => file.path.endsWith('.js') && !isTest(file);
  if (pr.files.some(isCode) && !pr.files.some(isTest)) flags.push('no-tests');
  const lines = pr.files.reduce((sum, file) => sum + file.added + file.removed, 0);
  if (lines > options.maxLines) flags.push('too-large');
  if (pr.files.some((file) => !options.scope.some((prefix) => file.path.startsWith(prefix)))) flags.push('out-of-scope');
  return flags;
}`,
    cases: [
      { args: [{ files: [{ path: 'src/orders/orders.js', added: 30, removed: 4 }, { path: 'src/orders/orders.test.js', added: 60, removed: 0 }] }, { maxLines: 400, scope: ['src/orders/'] }], expect: [] },
      { args: [{ files: [{ path: 'src/orders/orders.js', added: 30, removed: 4 }] }, { maxLines: 400, scope: ['src/orders/'] }], expect: ['no-tests'] },
      { args: [{ files: [{ path: 'src/orders/orders.js', added: 300, removed: 90 }, { path: 'src/orders/orders.test.js', added: 11, removed: 0 }, { path: 'src/billing/invoices.js', added: 2, removed: 2 }] }, { maxLines: 400, scope: ['src/orders/'] }], expect: ['too-large', 'out-of-scope'] },
      { args: [{ files: [{ path: 'docs/orders.md', added: 12, removed: 1 }] }, { maxLines: 400, scope: ['docs/', 'src/orders/'] }], expect: [] },
      { args: [{ files: [{ path: 'src/orders/orders.js', added: 100, removed: 100 }, { path: 'README.md', added: 1, removed: 0 }] }, { maxLines: 400, scope: ['src/'] }], expect: ['no-tests', 'out-of-scope'] },
      { args: [{ files: [] }, { maxLines: 0, scope: [] }], expect: [] },
      { args: [{ files: [{ path: 'legacy/src/orders/old.js', added: 3, removed: 0 }, { path: 'src/orders/orders.test.js', added: 5, removed: 0 }] }, { maxLines: 400, scope: ['src/orders/'] }], expect: ['out-of-scope'] },
      { args: [{ files: [{ path: 'src/orders/orders.js', added: 10, removed: 395 }, { path: 'src/orders/orders.test.js', added: 0, removed: 0 }] }, { maxLines: 400, scope: ['src/orders/'] }], expect: ['too-large'] },
    ],
    hints: ['Write two small predicates, `isTest` and `isCode`, before the rules.', 'A documentation-only PR has no code file, so it must not be flagged for missing tests.', 'The size rule is strictly "greater than": exactly `maxLines` is still fine.'],
    explanation: 'Each flag is a question from the self-review checklist made mechanical: did I change code without a test, is this too big to review well, and does every file belong to this PR\'s concern? The thresholds are a team\'s choice, not a universal rule, which is why they arrive as options. A flag is a prompt to look again, not a verdict: a large generated file or a deliberate cross-module change can be fine if the description says so.',
    skills: ['data-transformation'],
  }),
  matchEx({
    slug: 'match-description-sections',
    prompt: 'Match each sentence to the description section it belongs in.',
    pairs: [
      ['"Finance tracks instalments in a spreadsheet today (BIL-104)."', 'Why'],
      ['"A sent invoice can now take part payments."', 'What'],
      ['"Record $50.00 on INV-0040: the label shows $75.00 due."', 'How to test'],
      ['"Old invoices lack paidCents; every read defaults it to 0."', 'Risk'],
      ['"Revert the PR; no migration was run."', 'Rollback'],
    ],
    hints: ['One sentence is the problem, one the change, one a step with a result, one a hazard, one an undo.'],
    explanation: 'The problem and ticket are the Why, the behaviour is the What, an action with an expected result is a test step, a named hazard with its mitigation is the Risk, and the undo procedure is the Rollback.',
  }),
  fillEx({
    slug: 'fill-description',
    mode: 'text',
    prompt: 'Fill in the blanks.',
    template: 'Every step in a test plan needs an ___ result, or it cannot fail. The section that explains how to undo the change is called ___. Before requesting review, read your own ___ from top to bottom.',
    blanks: [['expected'], ['Rollback', 'roll back', 'roll-back', 'rollback plan', 'roll-back plan', 'roll back plan'], ['diff', 'PR', 'pull request', 'changes', 'code']],
    hints: ['The first blank is what you compare the actual result against.'],
    explanation: 'A step with no expected result proves nothing. Rollback is the undo plan. Reading your own diff first means the reviewer\'s time goes to things you could not have caught yourself.',
  }),
  quiz({
    slug: 'quiz-self-review-finding',
    difficulty: 2,
    prompt: 'During self-review of your "partial payments" PR you notice that `isPastDue`, which you did not touch, compares dates as strings and would be wrong for a date written as `2026-3-5`. What should you do?',
    options: [
      'Fix it in this PR, since the file is already open and the fix is small',
      'Open a separate ticket or PR, and mention it in this PR\'s description',
      'Say nothing, because it is outside the scope of the ticket you were given',
      'Block your own PR until someone else has investigated the date issue',
    ],
    answer: 1,
    hints: ['Is the date comparison part of this PR\'s one concern?'],
    explanation: 'It is a real finding and unrelated to partial payments, so it gets its own ticket or PR, with a pointer from this one so it is not lost. Fixing it here mixes a second behaviour change into the review, staying silent wastes what you learned, and blocking your own PR ties an unrelated risk to the feature.',
    skills: ['version-control'],
  }),
  writtenEx({
    slug: 'rewrite-test-plan',
    title: 'Rewrite a weak test plan',
    difficulty: 2,
    reviewOf: ref(M, 'description-and-self-review', 'write-pr-description'),
    prompt: 'A PR for the ticket **"Bookings in the same room need a 15-minute gap"** has this test plan:\n\n> How to test: run the tests. I also tried booking a few rooms and it worked fine.\n\nThe ticket\'s criteria: (1) with a 15-minute buffer, a booking closer than 15 minutes to another in the same room is refused; (2) exactly 15 minutes apart is allowed; (3) the buffer applies before as well as after; (4) rooms with no buffer configured still allow back-to-back bookings; (5) cancelled bookings never block.\n\nRewrite the test plan. Use Room A, which has a confirmed booking from 9:00 to 10:00.',
    starter: 'How to test:\n1.\n2.\n3.\n4.\n5.\n',
    solution: 'How to test (Room A has a 15-minute buffer and a confirmed booking 9:00-10:00; Room B has no buffer and a confirmed booking 9:00-10:00):\n\n1. Room A, book 10:10-11:00. Expected: refused with a conflict naming the 9:00 booking. (criterion 1)\n2. Room A, book 10:15-11:00. Expected: accepted. (criterion 2)\n3. Room A, book 8:00-8:50. Expected: refused, because it ends 10 minutes before the 9:00 booking. (criterion 3)\n4. Room B, book 10:00-11:00. Expected: accepted, back-to-back as before. (criterion 4)\n5. Room A, cancel the 9:00 booking, then book 9:30-10:30. Expected: accepted. (criterion 5)\n\nAutomated: the same five cases are in bookings.test.js under "buffer: ...", and the existing addBooking tests are unchanged.',
    rubric: [
      { id: 'every-criterion', label: 'Each of the five criteria is covered by at least one step, and the mapping is stated or obvious.' },
      { id: 'concrete-data', label: 'Steps name a specific room and specific times, not "book a room near another booking".' },
      { id: 'expected-results', label: 'Every step states an expected result (accepted, or refused and why).' },
      { id: 'boundary', label: 'The exact-15-minute boundary is tested separately from the under-15 case.' },
      { id: 'old-behaviour', label: 'Includes a step or note showing that behaviour without a buffer is unchanged.' },
    ],
    hints: ['Write one step per criterion before polishing any of them.', 'For the boundary, you need two steps that differ by a few minutes.'],
    explanation: 'The original plan could not fail: "it worked fine" has no data and no expected result. Deriving one step per criterion, with exact times on both sides of the 15-minute boundary, produces a plan a reviewer can run in two minutes and that visibly covers the old no-buffer behaviour.',
    skills: ['testing'],
  }),
  writtenEx({
    slug: 'write-pr-description',
    title: 'Senior written: describe a PR with a migration',
    difficulty: 3,
    prompt: 'Write the full PR description (What, Why, How to test, Risk, Rollback) for this change.\n\n**Ticket TSK-61:** "Tasks can have a priority (low, normal, high). The task list can be sorted by priority."\n\n**Your diff:**\n- a migration adding a nullable `priority` column to `tasks` (40,000 existing rows get `NULL`),\n- `taskPriority(task)` returning `task.priority ?? "normal"`, used everywhere priority is read,\n- `PATCH /tasks/:id` accepts `priority` and rejects other values with 400,\n- `GET /tasks?sort=priority` orders high, normal, low, then by id,\n- tests for all of the above; no change to the existing sort options.\n\nAssume a deploy runs migrations before starting the new code, and that the previous version of the code may run briefly against the migrated database.',
    starter: '## What\n\n## Why\n\n## How to test\n\n## Risk\n\n## Rollback\n',
    solution: '## What\nTasks have a priority: low, normal or high. It can be set through PATCH /tasks/:id, and the task list can be sorted with ?sort=priority (high first, then normal, then low; ties by id). Existing tasks behave as "normal".\n\n## Why\nTeams cannot mark urgent work, so the list is sorted by creation date only (TSK-61).\n\n## How to test\n1. In staging, open a task created before this change. Expected: it shows priority "normal".\n2. PATCH that task with {"priority":"high"}. Expected: 200 and the task shows "high".\n3. PATCH with {"priority":"urgent"}. Expected: 400 and the task is unchanged.\n4. GET /tasks?sort=priority. Expected: the task from step 2 is listed before tasks with no priority set.\n5. GET /tasks?sort=created. Expected: the same order as before this change.\nAutomated: tasks.test.js "priority: ..." covers each criterion, including rows where priority is NULL.\n\n## Risk\n- 40,000 existing rows have NULL priority. Every read goes through taskPriority(), which returns "normal" for NULL, and the sort treats NULL as normal; both have tests.\n- The migration only adds a nullable column with no default rewrite, so the previous version of the code keeps working against the migrated table during the deploy.\n- Existing sort options are untouched.\n\n## Rollback\nRevert the code. The new column can stay: old code ignores it, so no down-migration is needed for a rollback. Priorities set while the feature was live remain in the column and reappear if the feature is re-enabled. Dropping the column is a separate, later clean-up if the feature is abandoned.',
    rubric: [
      { id: 'what-behaviour', label: 'What describes behaviour a user or API client can observe, not a list of files or functions.' },
      { id: 'why-ticket', label: 'Why states the problem and references the ticket.' },
      { id: 'steps-expected', label: 'How to test has concrete steps with expected results, including an invalid value and an existing (pre-migration) task.' },
      { id: 'old-behaviour', label: 'The test plan or risk section shows that existing sort options and existing tasks are unaffected.' },
      { id: 'null-rows', label: 'Risk names the 40,000 NULL rows and explains how reads and sorting handle them.' },
      { id: 'deploy-order', label: 'Addresses old code running against the migrated schema (the column is nullable or additive, so old code is unaffected).' },
      { id: 'rollback-honest', label: 'Rollback says what happens to the column and to data written while live, rather than only "revert".' },
    ],
    hints: ['Walk the five headings and write one true sentence under each before expanding.', 'A migration changes the rollback story. What is left behind after a code revert?', 'Which existing rows and which existing callers could notice this change?'],
    explanation: 'What makes this a senior-level description is the handling of time: the moment during deploy when old code meets the new schema, the 40,000 rows that predate the feature, and what remains after a revert. Those are exactly the things a reviewer cannot see in the diff and an on-call engineer will need at a bad moment.',
    skills: ['deployment', 'senior-signals'],
  }),
]);

export default module_(M, 'The Pull Request', [scopingPrs, descriptionAndSelfReview]);
