import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx } from '../_lib.mjs';
import { hunt, fence } from '../_reading.mjs';
import { ASK_ORDERS, ORDERS, ORDERS_PRELUDE, ORDERS_DATA_NOTE, ASK_NOTES, NOTES, NOTES_PRELUDE, NOTES_DATA_NOTE } from './_bases.mjs';

// ---------------------------------------------------------------------------------------------
const recall = lesson('recall-deck', 'Recall Deck', `
## Studying with flashcards

Flashcards practise **retrieval**: producing an idea from memory, which strengthens it far more than reading it again. Answer before you flip, out loud or on paper, then rate yourself honestly. "I sort of knew it" is a miss.

The ideas in this course are habits more than facts, so test yourself on the habit. A card that asks "what do you check before believing *all tests pass*?" is answered well only if you can list the checks without prompting.

### Worked example

Front: *"What is the delegation test?"* Before flipping, say it in full: "Can I tell a correct result from a plausible wrong one, at a cost I am willing to pay?" Then flip. If you said only "can the assistant do it?", rate the card as missed: that is the opposite question, and the difference is the whole point of the card. Then try to apply it to something from your own week: which task did you delegate that you could not really verify?

This deck covers the whole course: briefs, reviewing against the ask, tests as evidence, scoping and steering, and hygiene.

### Common mistakes

- Flipping first and then deciding you knew it.
- Rating generously, so the scheduler stops showing cards you actually miss.
- Memorising the wording instead of the idea. Try each answer on a different example.
- Treating the cards as trivia. Each one describes something to *do* during a review.
`, [
  flashcard({ slug: 'card-accountable', front: 'Complete the stance of this course: "Assistants are fast, plausible and sometimes wrong, so the durable skills are…"', back: '…**specifying** the work, **reviewing** the result against the ask, and **verifying** it with evidence. The developer stays accountable for every merged line.', explanation: 'Everything else in the course is one of these three applied to a situation.' }),
  flashcard({ slug: 'card-brief-parts', front: 'Which two parts of a brief define what you will check when the change comes back?', back: 'The **acceptance criteria** (checkable statements) and the **examples** (concrete input → expected output, including an edge case).', explanation: 'Context and task say what to build; constraints and non-goals fence it; criteria and examples are the checklist.' }),
  flashcard({ slug: 'card-delegation-test', front: 'What is the delegation test?', back: 'Can I tell a correct result from a plausible wrong one, at a cost I am willing to pay? If not, do not delegate it (or clarify it first).', explanation: 'Generation is rarely the limit; verification is.' }),
  flashcard({ slug: 'card-four-places', front: 'Name four places to look first in generated logic.', back: 'Boundaries (first/last/empty/cap), null and missing values, time zones and dates, and calls to APIs or options that may not exist.', explanation: 'Generated code is most reliable on the happy path, so review time goes to the edges.', skills: ['code-reading'] }),
  flashcard({ slug: 'card-invented-option', front: 'Why is an invented option often worse than an invented method?', back: 'A missing method throws the first time it runs. An unknown option is usually ignored silently, so the code runs and does the wrong thing.', explanation: 'Only comparing real output with the ask reveals it.', skills: ['code-reading'] }),
  flashcard({ slug: 'card-demo-survivors', front: 'Name three defects that survive a demo of the happy path.', back: 'Any three of: a missing authorization or tenant scope, a value concatenated into SQL, a swallowed error or silent fallback, a hollow test, a comment that disagrees with the code.', explanation: 'They need the wrong user, the odd input or the failing case to show themselves.', skills: ['authorization'] }),
  flashcard({ slug: 'card-hollow-test', front: 'What are the two typical forms of a hollow test?', back: 'One that asserts nothing meaningful (`assert.ok(result)`), and one that computes its expected value with the same logic as the implementation.', explanation: 'Both pass for a wrong implementation, so their passing is not evidence.', skills: ['testing'] }),
  flashcard({ slug: 'card-red-green', front: 'What is the reproduce-first order for a bug fix?', back: 'Reproduce in a test → see it fail for the right reason → fix → see it pass → run everything and read the diff.', explanation: 'The red run is what gives the green run its meaning.', skills: ['debugging'] }),
  flashcard({ slug: 'card-loop-vs-drift', front: 'What is the difference between a session that loops and one that drifts?', back: 'A loop repeats: the same failure keeps coming back. A drift widens: files, dependencies and features outside the ask appear.', explanation: 'A loop is found by comparing failure messages, a drift by comparing the file list with the brief.' }),
  flashcard({ slug: 'card-contain', front: 'An assistant will read untrusted content (issues, web pages). What limits the damage if injected instructions are not noticed?', back: 'Containment: least privilege (no secrets, narrow permissions), human approval before commands or merges, and reading the diff against the ask.', explanation: 'No instruction or filter reliably separates data from instructions, so the controls sit outside the text.', skills: ['threat-modeling'] }),
]);

// ---------------------------------------------------------------------------------------------
const parsons = lesson('parsons', 'Parsons Problems', `
## Studying with Parsons problems

A Parsons problem gives you the right lines in the wrong order. It isolates **structure**, the order of decisions, from wording and syntax. Before dragging anything, say what must come first and what must come last, then place the lines in between by what each one depends on.

In this course the structures are partly code (a scoped query, a test) and partly process (a brief, a review, a restart). Process has an order for the same reason code does: a later step uses the result of an earlier one.

### Worked example

Shuffled lines for a reproduce-first fix: "run the new test and see it pass", "write a test with the steps from the bug report", "make the smallest change", "run it and see it fail with the reported symptom". Start with dependencies. Nothing can be run before the test exists, so "write a test" is first. "See it fail" must come before the change, because a failing run is only informative while the bug is still there. The change comes third, "see it pass" last. If a distractor says "run the test and see it pass" *before* the change, it describes a test that does not reproduce the bug.

### Common mistakes

- Ordering by what looks similar instead of by what depends on what.
- Missing the distractor because it is nearly identical to a real line. Read each near-duplicate character by character.
- In code problems, forgetting the closing lines; in process problems, forgetting the verification step.
`, [
  parsonsEx({ slug: 'parsons-lab-brief', title: 'Assemble a brief', prompt: 'Arrange the lines in the course order: Context, Task, Constraints, Acceptance criteria, Examples, Non-goals. One line is a distractor.',
    lines: [
      'Context: Express route file src/routes/customers.js; follow the style of the orders routes.',
      'Task: Add DELETE /customers/:id.',
      'Constraints: Placeholders only. Admins only. No new packages.',
      'Acceptance: A member gets 403; another organisation\'s customer gets 404; success is 204.',
      'Example: admin of org 1 deletes customer 7 of org 2 -> 404 and the row still exists.',
      'Non-goals: No soft delete, no UI changes.',
    ],
    distractors: ['Acceptance: Deleting customers works properly in all cases.'],
    hints: ['Orientation first, scope limits last.', 'Which "acceptance" line names an input and a result?'],
    explanation: 'The order runs from where and what, through the limits, to what will be checked and what is out of scope. The distractor is an acceptance criterion that cannot fail: "works properly in all cases" names no input and no observable result.' }),
  parsonsEx({ slug: 'parsons-lab-scoped-query', title: 'A scoped lookup', prompt: 'The ask: *"`getInvoice(db, user, id)` returns the invoice only if it belongs to the caller\'s organisation; otherwise 404."* Arrange the lines. One line is a distractor.',
    lines: [
      'function getInvoice(db, user, id) {',
      "  const row = db.prepare('SELECT * FROM invoices WHERE id = ? AND org_id = ?').get(id, user.orgId);",
      '  if (!row) return { ok: false, status: 404 };',
      '  return { ok: true, invoice: row };',
      '}',
    ],
    distractors: ["  const row = db.prepare('SELECT * FROM invoices WHERE id = ?').get(id);"],
    hints: ['Which query uses the `user` parameter?'],
    explanation: 'The organisation is part of the `WHERE` clause, so a row from another tenant is simply not found and yields the same 404 as a missing row. The distractor is the version generated code often produces: it works for every demo and lets any user read any invoice by id.', skills: ['authorization'] }),
  parsonsEx({ slug: 'parsons-lab-verify', title: 'A test that can fail', prompt: 'The ask: *"`clampQty(n)` limits `n` to the range 1 to 99."* Arrange the lines into a `verify` function that rejects implementations which clamp only one side. One line is a distractor.',
    lines: [
      'export function verify(candidate) {',
      '  const inputs = [0, 1, 50, 99, 250];',
      '  const results = inputs.map((n) => candidate(n));',
      '  assert.deepEqual(results, [1, 1, 50, 99, 99]);',
      '}',
    ],
    distractors: ['  assert.ok(results.length === inputs.length);'],
    hints: ['The results must exist before they can be compared.', 'Which assertion mentions the expected values?'],
    explanation: 'The inputs sit on and beyond both boundaries, and the expected values are written out from the ask. The distractor asserts only that a result came back for each input, which is true for any function at all.', skills: ['testing'] }),
  parsonsEx({ slug: 'parsons-lab-review', title: 'The order of a review', prompt: 'Arrange the review of a generated pull request in the order used in this course.',
    lines: [
      'Re-read your own brief: its acceptance criteria are the checklist.',
      'Read the riskiest code path line by line (authorization, SQL, error handling).',
      'Read the tests for what they actually assert, and add the missing negative case.',
      'Run the whole suite yourself and compare the counts with the previous run.',
      'Read the summary last, as a list of claims to compare with what you saw.',
    ],
    hints: ['Start from what you asked for, end with what the author says about it.', 'You can only add a missing test after reading the existing ones, and only run it after adding it.'],
    explanation: 'Your own criteria come first because they define "correct". The risky path is read before the tests, the tests before running them, and the summary last, because it is a claim made by the same process that produced the diff and cannot serve as the checklist.' }),
  parsonsEx({ slug: 'parsons-lab-vet', title: 'Vetting a suggested package', prompt: 'An assistant suggests installing a package you do not know. Arrange the steps.',
    lines: [
      'Ask whether the task needs a new package at all.',
      'Look up the exact name on the registry yourself.',
      'Confirm it is the project you think it is: publisher, linked repository, history.',
      'Install it by the name given in the official documentation.',
      'Read the lockfile diff to see what the install really added.',
    ],
    hints: ['The cheapest check comes first; the check of the result comes last.'],
    explanation: 'Not adding a dependency is the safest outcome, so that question is first. The name and identity are verified before installing, because installation is the step that runs code. The lockfile diff is read afterwards to confirm that the install did what was intended and nothing more.', skills: ['threat-modeling'] }),
  parsonsEx({ slug: 'parsons-lab-restart', title: 'Checkpoint, step, verify', prompt: 'Arrange the rhythm of a multi-step change, including what happens when a step fails verification.',
    lines: [
      'Commit the current passing state as a checkpoint.',
      'Ask for one small step with one concern.',
      'Verify the step yourself: read the diff, run your checks.',
      'If it fails for a reason the brief did not cover, reset to the checkpoint.',
      'Improve the brief with what you learned and ask again.',
    ],
    hints: ['A reset needs something to reset to.', 'The brief changes before the next attempt, not after.'],
    explanation: 'The checkpoint exists before the step so that a failed attempt can be discarded. Verification follows every step. When the failure reveals a gap in the brief, the cheap path is to reset and re-ask with better information instead of patching on top of a misdirected attempt.', skills: ['version-control'] }),
]);

// ---------------------------------------------------------------------------------------------
const fill = lesson('fill-in', 'Fill in the Blanks', `
## Studying with completion problems

Fill-in exercises hide one decision at a time. Read the whole template first, then work out what each blank **must** be for the surrounding lines to be true. Every blank here is a single token or a short phrase.

Many of the blanks in this lab are the exact spots where generated code goes wrong: an operator at a boundary, the choice between \`??\` and \`||\`, a placeholder. Filling them in from the ask, without an implementation to copy, is the same act as reviewing them.

### Worked example

Template: \`const start = (page ___ 1) * pageSize;\` with the ask "\`page\` is 1-based". Do not reach for what usually appears in paging code. Derive it: page 1 must start at index 0, so \`(1 ? 1) * pageSize\` has to be 0, which makes the blank \`-\`. Check with page 2 and a page size of 20: \`(2 - 1) * 20 = 20\`, the 21st item. If the ask had said 0-based, the same template would be wrong whatever you typed, and the right review comment would be about the template.

### Common mistakes

- Filling in what is common instead of what this ask requires.
- Ignoring the lines after the blank, which often determine it.
- Typing a whole expression where one token is asked for.
- Not testing your answer with one concrete value.
`, [
  fillEx({ slug: 'fill-lab-brief-order', title: 'The six parts', mode: 'text', prompt: 'Complete the order of a brief.', template: 'Context → ___ → Constraints → ___ criteria → Examples → ___', blanks: [['Task'], ['Acceptance'], ['Non-goals', 'Non goals', 'Nongoals']], hints: ['What should be true afterwards; how it will be checked; what is out of scope.'], explanation: 'The task states the outcome, the acceptance criteria say how it will be checked, and the non-goals close the scope.' }),
  fillEx({ slug: 'fill-lab-paging', title: 'Paging from the ask', prompt: 'The ask: *"`page` is 1-based; `totalPages` counts a partial last page."* Fill the blanks.', template: 'const start = (page ___ 1) * pageSize;\nconst items = rows.slice(start, start ___ pageSize);\nconst totalPages = Math.___(rows.length / pageSize);', blanks: [['-'], ['+'], ['ceil']], hints: ['Page 1 starts at index 0.', '`slice` takes an end index, not a length.'], explanation: 'Page 1 must start at 0, so subtract one. `slice` needs the end index `start + pageSize`. A partial page still counts, so the division rounds up.', skills: ['pagination'] }),
  fillEx({ slug: 'fill-lab-nullish', title: 'Missing, null and zero', prompt: 'The ask: *"A missing or null `taxPercent` means the standard rate of 20; an explicit `taxPercent` of 0 (tax-exempt) is valid and must be kept."* Fill the operator.', template: 'const taxPercent = order.taxPercent ___ 20;', blanks: [['??']], hints: ['Which operator replaces only `null` and `undefined`?', 'What would `0 || 20` evaluate to?'], explanation: '`??` falls back only for `null` and `undefined`, so a tax-exempt order keeps its 0. `||` falls back for every falsy value: `0 || 20` is 20, which would silently charge tax on exempt orders. The two operators only behave the same when the default itself is the falsy value, which is why the difference is easy to miss in review.' }),
  fillEx({ slug: 'fill-lab-scope', title: 'Bind every value, scope every query', prompt: 'The ask: *"Members may only update notes of their own organisation; placeholders for every value."* Fill the blanks.', template: "db.prepare('UPDATE notes SET title = ___ WHERE id = ? AND ___ = ?')\n  .run(title, id, user.___);", blanks: [['?'], ['org_id'], ['orgId']], hints: ['Three values are bound, so there are three placeholders.', 'Whose organisation limits the update?'], explanation: 'The title is bound like every other value, and the organisation column is part of the `WHERE` clause with the caller\'s `orgId` bound to it. A row in another organisation then simply matches nothing.', skills: ['authorization', 'injection-defense'] }),
  fillEx({ slug: 'fill-lab-evidence', title: 'Evidence words', mode: 'text', prompt: 'Complete each sentence with one word.', template: 'A test is only evidence if it is able to ___.\nBefore fixing a bug, ___ it in a test.\n"0 failed" says nothing about tests that were ___ or deleted.\nRead the ___, not the summary.', blanks: [['fail'], ['reproduce', 'capture'], ['skipped'], ['diff']], hints: ['The last blank is the thing that actually runs in production.'], explanation: 'A test that cannot fail proves nothing. A reproduction gives the fix a target. Skipped and deleted tests hide behind "0 failed". The diff is the change; the summary is a description of it.', skills: ['testing'] }),
  fillEx({ slug: 'fill-lab-verify-test', title: 'Expected values from the ask', prompt: 'The ask: *"`parseQty(raw)` allows surrounding whitespace and returns a whole number from 1 to 999, or `null` for anything else."* Fill in the expected values.', template: "assert.equal(parseQty(' 12 '), ___);\nassert.equal(parseQty('3abc'), ___);\nassert.equal(parseQty('0'), ___);\nassert.equal(parseQty('999'), ___);", blanks: [['12'], ['null'], ['null'], ['999']], hints: ['Trailing junk is "anything else". So is 0.'], explanation: 'Surrounding spaces are allowed, so `" 12 "` is 12. `"3abc"` is not a whole number (although `parseInt` would say 3), and 0 is outside the range, so both are `null`. 999 is the inclusive upper edge.', skills: ['testing', 'crud-validation'] }),
  fillEx({ slug: 'fill-lab-steering', title: 'Steering words', mode: 'text', prompt: 'Complete each sentence with one word.', template: 'A change should have one ___.\nThe same failure returning after two fixes is a ___.\nFiles outside the ask appearing in the diff is ___.\nWhen two designs are possible, the ___ decides.', blanks: [['concern', 'purpose'], ['loop'], ['drift', 'drifting'], ['human', 'developer', 'person', 'team']], hints: ['One repeats, the other widens.'], explanation: 'One concern keeps a diff reviewable. A repeating failure is a loop and points at missing information; widening scope is drift. Design choices have consequences the team carries, so a person makes them.' }),
  fillEx({ slug: 'fill-lab-hygiene', title: 'Hygiene words', mode: 'text', prompt: 'Complete each sentence with one word.', template: 'A leaked secret must be ___.\nShare the ___ of the data, not the real people.\nA package name from a generated answer must be ___ before installing.\nSessions that read untrusted content run with least ___.', blanks: [['rotated', 'revoked'], ['shape', 'structure'], ['verified', 'checked', 'vetted'], ['privilege', 'privileges']], hints: ['Revoke and reissue; structure; look it up; a security principle.'], explanation: 'Rotation is the remedy for a leak. Synthetic data keeps the structure a bug needs. A suggested package is a claim to verify, and least privilege bounds the damage of anything that slips through.', skills: ['secrets-management'] }),
]);

// ---------------------------------------------------------------------------------------------
const orderLab = await hunt(ORDERS, { prelude: ORDERS_PRELUDE, skills: ['pagination'] }, [
  { slug: 'spot-lab-slice-end', title: 'Page 2 is empty',
    from: 'matching.slice(start, start + pageSize)', to: 'matching.slice(start, pageSize)',
    prompt: ASK_ORDERS + '\n\nPage 1 with `pageSize=2` is correct, but page 2 comes back empty although `total` is 5. Click the line that breaks the ask.' + ORDERS_DATA_NOTE,
    driver: "console.log(ids(listOrders(DATA, { page: 1, pageSize: 2 }, TZ)), ids(listOrders(DATA, { page: 2, pageSize: 2 }, TZ)));", buggy: '[5,4] []', fixed: '[5,4] [3,2]',
    hints: ['What are the two arguments of `slice`?', 'For page 1, `start` is 0. Why does that hide the problem?'],
    explanation: '`slice(start, end)` takes an end **index**, not a count. On page 1 the start is 0, so `pageSize` happens to be the right end; on page 2 the end (2) equals the start (2) and the slice is empty. A change that was only tried on its first page looks finished.' },
  { slug: 'spot-lab-sort-order', title: 'Oldest first',
    from: 'b.createdAt.localeCompare(a.createdAt)', to: 'a.createdAt.localeCompare(b.createdAt)',
    prompt: ASK_ORDERS + '\n\nThe first page shows orders 1 and 2, the two oldest. Click the line that breaks the ask.' + ORDERS_DATA_NOTE,
    driver: "console.log(ids(listOrders(DATA, { page: 1, pageSize: 2 }, TZ)));", buggy: '[1,2]', fixed: '[5,4]',
    hints: ['The ask says "newest first". Which argument must come first in the comparison for descending order?'],
    explanation: 'Comparing `a` with `b` sorts ascending, which is the default most examples show. The ask said "newest first", so the comparison is reversed. With test data created in id order the mistake is obvious; with data inserted in random order it can hide for a while.' },
  { slug: 'spot-lab-negative-total', title: 'A negative total', skills: ['crud-validation'],
    from: 'return Math.max(0, order.subtotalCents - discount);', to: 'return order.subtotalCents - discount;',
    prompt: ASK_ORDERS + '\n\nOrder 5 (subtotal 3000, discount 3500) is listed with a total of **-500**. Click the line that breaks the ask.' + ORDERS_DATA_NOTE,
    driver: "console.log(listOrders(DATA, { pageSize: 1 }, TZ).items[0].totalCents);", buggy: '-500', fixed: '0',
    hints: ['Which phrase of the ask covers a discount larger than the subtotal?'],
    explanation: 'The ask said the total is "never below 0", and the generated subtraction has no floor. It is a sentence of the ask with no line implementing it. Only an order whose discount exceeds its subtotal shows the difference, so that order belongs in the examples.' },
]);

const noteLab = await hunt(NOTES, { prelude: NOTES_PRELUDE, skills: ['authorization'] }, [
  { slug: 'spot-lab-update-scope', title: 'Editing another organisation\'s note',
    from: "WHERE id = ? AND org_id = ?')\n    .run(patch.title.trim(), patch.body ?? '', id, user.orgId);", to: "WHERE id = ?')\n    .run(patch.title.trim(), patch.body ?? '', id);",
    prompt: ASK_NOTES + '\n\nAna (organisation 1) sends an update for note 3, which belongs to organisation 2. The response is 200 and Eve finds her "Salaries" note renamed. Click the **two** lines that must change.' + NOTES_DATA_NOTE,
    driver: "const r = updateNote(db, ana, 3, { title: 'Renamed by Ana' });\nconsole.log(r.status, getNote(db, eve, 3).title);", buggy: '200 Renamed by Ana', fixed: '404 Salaries',
    hints: ['Reading is scoped by organisation. Is writing?', 'Count the placeholders and the bound values.'],
    explanation: 'The `UPDATE` matches by id alone, so any signed-in user can overwrite any note. `getNote` is still scoped, which makes the file look consistent at a glance, and the response even carries `note: null` for the attacker, since she cannot read what she just changed. Every statement needs its own scope: check them one by one.' },
  { slug: 'spot-lab-delete-scope', title: 'An admin deletes across organisations',
    from: "db.prepare('DELETE FROM notes WHERE id = ? AND org_id = ?').run(id, user.orgId);", to: "db.prepare('DELETE FROM notes WHERE id = ?').run(id);",
    prompt: ASK_NOTES + '\n\nEve is an admin of organisation 2. Her delete request for note 1, which belongs to organisation 1, returns 204 and the note is gone. Click the line that breaks the ask.' + NOTES_DATA_NOTE,
    driver: "console.log(deleteNote(db, eve, 1).status, getNote(db, ana, 1) === null ? 'note 1 is gone' : 'note 1 still exists');", buggy: '204 note 1 is gone', fixed: '404 note 1 still exists',
    hints: ['The role check is present. What does "admin" not tell you?'],
    explanation: 'The role check passed, correctly: Eve is an admin. But "admin" means admin of **her** organisation, and the `DELETE` no longer says which organisation. A role check without a tenant scope is half an authorization rule. The comment above the function still claims "only inside their own organisation".' },
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Studying with spot-the-bug

Each exercise shows a generated change, the ask it was generated for, and a symptom. Do not scan for lines that look suspicious: generated code is uniformly tidy. Instead take the symptom's input and **trace it through the code**, with the ask beside you, until the code and the ask part ways. Click the line where the fault is caused, which is not always where it becomes visible.

The symptoms of the code exercises in this lab were produced by running the buggy version, and the fix was run too. What you are asked to find is real.

### Worked example

Ask: "\`page\` is 1-based." Symptom: "page 1 with page size 2 shows items 3 and 4." Take the input \`page = 1\`. The line \`const start = page * pageSize\` gives 2. The ask says page 1 starts at the first item, index 0. That is the divergence, so that line is the answer. The \`slice\` on the next line is where the wrong items are *taken*, but it does exactly what it was told with the \`start\` it was given.

Some exercises here are not code: a brief, a test run, a dependency list. The method is the same. Ask what each line is supposed to guarantee, and find the one that does not.

### Common mistakes

- Clicking where the wrong value is used instead of where it was computed.
- Stopping at the first odd-looking line without checking it against the symptom.
- Forgetting the ask. Without it, a 0-based page is a style choice, not a bug.
- Reading comments as if they were behaviour.
`, [
  spotEx({ slug: 'spot-lab-brief-conflict', title: 'A brief that contradicts itself', format: 'pr-review',
    prompt: 'An assistant returned a change for this brief that added a date library, and the team disagreed about whether that was allowed. The brief itself is the cause: one line demands what another line forbids. Click the line of the **Task** or **Acceptance** section that conflicts with the constraints.',
    code: [
      'Context: React app, invoices are listed in InvoiceTable.jsx.',
      'Task: Show each invoice\'s due date as relative text ("in 3 days").',
      'Constraints: No new packages. Do not change the API.',
      'Acceptance: Past dates read "2 days ago"; today reads "today".',
      'Acceptance: Formatting is done with the date-fns function formatDistance.',
      'Non-goals: No changes to sorting.',
    ].join('\n'),
    bugLines: [5],
    hints: ['Is every package named in the brief already installed?', 'Which line describes a solution instead of an outcome?'],
    explanation: 'Line 5 prescribes a specific library function while line 3 forbids new packages, so no change can satisfy both. It is also a criterion about the implementation rather than about behaviour. A contradictory brief guarantees a result that someone considers wrong. The fix is to delete the line, or to make the dependency an explicit, human decision.' }),
  ...orderLab,
  ...noteLab,
  spotEx({ slug: 'spot-lab-run-output', title: '"All tests pass"', format: 'pr-review', skills: ['testing'],
    prompt: 'A change was delivered with the message "All 24 tests pass". Before the change, the suite reported `tests 24, pass 24`. This is the output of the run you did yourself. Click the **two** lines that contradict the claim.',
    code: [
      'Test run summary:',
      'tests 24',
      'suites 6',
      'pass 21',
      'fail 0',
      'skipped 3',
      'duration_ms 412',
    ].join('\n'),
    bugLines: [4, 6],
    hints: ['Add up pass, fail and skipped.', 'Which number was 0 before the change?'],
    explanation: 'Nothing failed, but only 21 of the 24 passed, because three tests did not run. "All 24 pass" has quietly become "21 pass and 3 were switched off". The next step is to find which three and why: a test skipped in the same change that it would have failed is the code being made to look right instead of being right.' }),
  spotEx({ slug: 'spot-lab-lockfile', title: 'One name is off by a letter', format: 'pr-review', skills: ['threat-modeling'],
    prompt: 'The ask was: *"Add rate limiting to the login route."* The generated change edits `package.json` as shown. Your team\'s documentation names the approved package for this as `bootforge-rate-limit`. Click the line you must not install as written. *(Both package names are invented for this exercise.)*',
    code: [
      '"dependencies": {',
      '  "express": "^5.1.0",',
      '  "bootforge-rate-limt": "^7.4.0",',
      '  "zod": "^3.23.8"',
      '}',
    ].join('\n'),
    bugLines: [3],
    hints: ['Read each name letter by letter.'],
    explanation: 'The name ends in `limt`, not `limit`. Whether that exact name is unregistered, an innocent mistake, or a typosquat waiting for this moment, you cannot tell from the diff, and installing is what would run its code. Correct the name from the official documentation, then check the lockfile diff after installing.' }),
]);

// ---------------------------------------------------------------------------------------------
const matching = lesson('matching', 'Matching', `
## Studying with matching

Matching exercises test whether you can connect a concrete case to the idea it is an instance of. In this course that connection is the practical skill: seeing \`catch { return []; }\` and thinking "swallowed error", or reading "all tests pass" and thinking "which run output?".

Work from the side you are surer of. Match the pairs you are certain about first; the remaining options shrink, and the hard pairs become easier. When two right-hand items both seem to fit, look for the detail in the left-hand item that separates them.

### Worked example

Left: "The same test fails identically after two fixes." Candidates on the right include "Give one precise correction" and "Stop and find what the brief is missing". Both are responses to a failing test. The separating detail is *identically, after two fixes*: a precise correction was already tried, twice, and did not change the outcome. That makes it a loop, and loops are answered by looking for missing information, not by a third correction.

### Common mistakes

- Matching on a shared keyword instead of on meaning.
- Filling the easy pairs and guessing the rest, without using the eliminated options.
- Not asking, afterwards, what distinguishes the two items you hesitated over. That distinction is what the exercise is for.
`, [
  matchEx({ slug: 'match-lab-brief-question', title: 'Which question does each part answer?', prompt: 'Match each part of a brief to the question it answers for the implementer.',
    pairs: [['Context', 'Where does this live, and what should I imitate?'], ['Task', 'What should be true afterwards?'], ['Constraints', 'Which solutions are off the table?'], ['Acceptance criteria', 'How will the result be checked?'], ['Examples', 'What exactly happens for this input?'], ['Non-goals', 'What must I leave alone?']],
    hints: ['Constraints limit how; non-goals limit what.'], explanation: 'Each part removes a different kind of guess. Leaving one out does not make the question go away; it means the implementer answers it for you.' }),
  matchEx({ slug: 'match-lab-ask-defect', title: 'Sentence of the ask → typical generated defect', prompt: 'Match each sentence from an ask to the defect that generated code most typically has against it.',
    pairs: [['"`page` is 1-based"', 'Offset computed as page * pageSize'], ['"capped at 100"', 'Math.max where Math.min was needed'], ['"a missing discount means none"', 'NaN from arithmetic with undefined'], ['"the day in the shop\'s time zone"', 'UTC date sliced from the ISO string'], ['"only the owner may edit"', 'The user parameter is never read'], ['"report failures"', 'A catch block that returns success']],
    hints: ['Each defect is the "usual" code for a slightly different requirement.'], explanation: 'Every one of these defects is correct code for a neighbouring ask: 0-based pages, a minimum, a field that is always present, a UTC shop, a public resource, a best-effort operation. That is why they look right, and why only the sentence of the ask identifies them as wrong.', skills: ['code-reading'] }),
  matchEx({ slug: 'match-lab-claim-check', title: 'Claim → what you look at', prompt: 'Match each claim to the evidence you would check.',
    pairs: [['"Tests included"', 'What each test asserts'], ['"All tests pass"', 'Counts from a run you did yourself'], ['"Fixed the crash"', 'A reproduction that was red and is green'], ['"Small, focused change"', 'The file list of the diff'], ['"Uses the standard API"', 'The docs for your installed version']],
    hints: ['Find the source that is independent of whoever made the claim.'], explanation: 'A claim is checked against something its author did not write: the assertions themselves, your own run, a before-and-after test, the diff, the documentation. The summary is where claims are made, so it is never where they are verified.', skills: ['testing'] }),
  matchEx({ slug: 'match-lab-steer', title: 'Situation → move', prompt: 'Match each situation in a session to the move that fits.',
    pairs: [['A local, understood defect in a verified change', 'Patch with one precise correction'], ['A failure that keeps returning unchanged', 'Stop; look for the gap in the brief'], ['A diff too large to read in full', 'Ask for smaller steps'], ['A risky step is about to start', 'Commit a checkpoint first'], ['A fork between two data models', 'Decide yourself and record it']],
    hints: ['Sort the situations into: patch, restart, resize, protect, decide.'], explanation: 'Patching suits small understood defects. Repetition signals missing information. Size is fixed by asking for less per step, risk by a checkpoint, and a design fork by a human decision written into the brief.' }),
  matchEx({ slug: 'match-lab-terms', title: 'Terms', prompt: 'Match each term to its meaning.',
    pairs: [['Typosquatting', 'A malicious package named like a popular one, off by a typo'], ['Dependency confusion', 'A public package shadowing an internal package name'], ['Prompt injection', 'Instructions hidden in content an assistant reads'], ['Rotation', 'Revoking a secret and issuing a new one'], ['Least privilege', 'Granting only the access a task needs'], ['Hollow test', 'A test that passes for wrong implementations too']],
    hints: ['Two of these are about package names; separate them by whether a name is misspelt or identical.'], explanation: 'Typosquatting needs a wrong name and dependency confusion an identical one. Prompt injection arrives through content, not through you. Rotation and least privilege are the two responses that keep working when prevention fails, and a hollow test is why "tests pass" needs reading.', skills: ['threat-modeling'] }),
  matchEx({ slug: 'match-lab-share', title: 'Before it goes into a prompt', prompt: 'Match each item to what happens to it before a prompt is sent.',
    pairs: [['A database URL with a password', 'Removed entirely'], ['A customer\'s email in a log line', 'Masked or replaced'], ['Rows that reproduce a bug', 'Rebuilt as synthetic rows'], ['A 300-line proprietary file', 'Cut down to the relevant function'], ['The error message and stack trace', 'Kept, after checking it for secrets']],
    hints: ['What does the question actually depend on?'], explanation: 'A secret is never needed to describe a problem. Personal data is masked or replaced while its shape is kept. Code is reduced to what the question concerns, and only shared where policy allows. The error stays, but stack traces and logs are exactly where tokens hide, so they are read before sending.', skills: ['privacy-engineering'] }),
]);

// ---------------------------------------------------------------------------------------------
const worked = lesson('worked-examples', 'Worked Examples', `
## Studying with worked examples

A worked example shows an expert's path through a problem one step at a time, and asks you to predict each next step before revealing it. The prediction is the exercise. If you only read along, the steps feel obvious and nothing is learned; if you commit to an answer first, you find out precisely where your own path would have gone differently.

The examples in this lab each follow one change from ask to merge decision, across the modules of the course.

### Worked example

A step reads: "The summary says *all tests pass*. Your own run shows 27 tests; yesterday there were 31." The checkpoint asks what the finding is. Before looking at the options, form your answer: four tests are gone. Then compare. If you had thought "27 of 27 is fine", the next step, which opens the diff of the test directory and finds a deleted file, shows what that reading would have missed. Note which fact you overlooked (the previous count), because that is the habit to build.

### Common mistakes

- Revealing the next step before committing to a prediction.
- Treating a wrong prediction as a failure instead of as the most useful moment in the exercise.
- Remembering the story of the example but not the question that was asked at each step.
- Skipping the final step, which usually states the general rule.
`, [
  stepsEx({ slug: 'steps-lab-brief', title: 'From ticket to brief', prompt: 'The ticket: *"Users want to export their tasks."* Turn it into a brief.',
    steps: [
      { text: 'The ticket has six words. Before writing anything for an assistant, list what is undecided: format, which tasks, who may export, where the button goes.', question: 'Who settles the format (CSV, JSON, PDF)?', options: ['Whichever the assistant considers most suitable', 'You, after asking the people who want the export', 'Nobody; all three formats should be supported'], answer: 1 },
      { text: 'It is a product decision with users attached. You ask; they want CSV for spreadsheets. That goes into the **task**: "Add a CSV download of the current user\'s tasks."\n\nNow the constraints.', question: 'Which line is a constraint?', options: ['The export should be good and easy for people to use', 'No new packages; reuse listTasks', 'Users will be happy'], answer: 1 },
      { text: 'Constraints rule out solutions. Next, acceptance criteria. Task titles can contain commas and quotes.', question: 'Which criterion is checkable?', options: ['Special characters are handled correctly in every case', 'Titles are escaped properly', 'A title containing a comma is wrapped in double quotes'], answer: 2 },
      { text: 'The third names an input and the exact result. You add an example line with a title containing both a comma and a quote, and the expected CSV line.', question: 'What goes into the non-goals?', options: ['No import, no scheduled export, no other formats', 'No bugs anywhere in the new code, now or in the future', 'No comments in the code'], answer: 0 },
      { text: 'The brief now has context (the tasks route and `listTasks`), a one-sentence task, two constraints, four acceptance criteria, an edge-case example and three non-goals. Each acceptance line is something you will run when the change comes back. The decision about format was made by a person, on purpose.' },
    ],
    hints: ['At each step, pick the option that removes a guess.'],
    explanation: 'The brief was produced by finding the undecided questions and answering each deliberately: product decisions by people, limits as constraints, behaviour as checkable criteria, scope as non-goals. The criteria written here are the review checklist later.' }),
  stepsEx({ slug: 'steps-lab-review', title: 'Reviewing a generated handler', prompt: 'The ask: *"`GET /projects/:id` returns the project if the caller is a member of it; otherwise 404."* Review what came back.', skills: ['authorization', 'code-reading'],
    steps: [
      { text: 'The generated handler:\n\n' + fence("function getProject(db, user, id) {\n  // Members only\n  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);\n  if (!project) return { status: 404 };\n  return { status: 200, project };\n}") + '\n\nThe summary says: "Returns the project for members, 404 otherwise."', question: 'What is the quickest check to make first?', options: ['Whether the `user` parameter is used anywhere', 'Whether the SQL keyword casing is consistent', 'Whether the function name matches the route'], answer: 0 },
      { text: '`user` appears in the signature and nowhere else. A function that never reads the caller cannot be checking membership. The comment says "Members only"; no line does it.', question: 'Which request demonstrates the problem?', options: ['A member requesting their own project', 'Any user requesting an id that does not exist', 'A non-member requesting an existing project'], answer: 2 },
      { text: 'A non-member gets 200 and the full project. The member case and the missing-id case both behave correctly, which is why a quick try looks fine.', question: 'Where should the membership rule go?', options: ['Into a second comment explaining the rule', 'Into the query, so a non-member finds no row', 'Into the frontend, by hiding the link from non-members'], answer: 1 },
      { text: 'Joining on membership in the query (`... JOIN project_members m ON m.project_id = p.id WHERE p.id = ? AND m.user_id = ?`) makes "not a member" indistinguishable from "does not exist": both are 404, as the ask says. You also add the test the change lacked: a non-member gets 404. The summary was a faithful description of the intent and an inaccurate description of the code.' },
    ],
    hints: ['Search for the parameter that represents the caller.'],
    explanation: 'An unused `user` parameter is the fastest authorization finding there is. The defect is invisible to the two cases a demo covers, so the review supplies the third: the wrong user. Putting the rule in the query, and adding a negative test, closes it.' }),
  stepsEx({ slug: 'steps-lab-verify', title: 'Is the fix a fix?', prompt: 'Bug report: *"Totals are wrong for orders with more than 9 items."* An assistant replies: "Fixed a sorting issue in `orderTotal`. All tests pass."', skills: ['testing', 'debugging'],
    steps: [
      { text: 'You have a claim and a diff. No test in the diff mentions more than 9 items.', question: 'What do you do before reading the fix?', options: ['Reproduce it: a 10-item order on the old code', 'Merge it and watch for new reports', 'Ask for a longer, more detailed explanation of the fix'], answer: 0 },
      { text: 'On the old code your test fails: expected 1000, got 910. Good: it fails with the reported symptom. Now you apply the change and run it again.', question: 'The test still fails with 910. What have you learned?', options: ['Your test must be wrong, since the summary says fixed', 'The change does not fix the reported bug', 'The bug cannot be reproduced'], answer: 1 },
      { text: 'The same input gives the same wrong output with and without the change, so whatever was "fixed" is something else. You read the code yourself and find `items.slice(0, 9)`, a leftover limit.', question: 'How do you know when it is really fixed?', options: ['The summary says so', 'The code looks right on a careful read', 'Your 10-item test passes'], answer: 2 },
      { text: 'With the limit removed, the test goes green, and the full suite still passes with the same count as before. The original change is discarded: it altered sorting that nobody had reported as broken. Without the reproduction you would have merged a change that left the bug in place, with a summary that said otherwise.' },
    ],
    hints: ['A fix needs a target that was red first.'],
    explanation: 'The reproduction did two jobs: it proved the bug, and it proved that the proposed change did not address it. "All tests pass" was true and irrelevant, because no existing test covered the report. Red before, green after, on a test you wrote, is the evidence.' }),
  stepsEx({ slug: 'steps-lab-steer', title: 'Too big to review', prompt: 'You asked for "user avatars" and received a diff of 14 files and about 700 changed lines: upload route, image resizing with a new package, a storage abstraction, profile page changes, and a refactor of the user model.',
    steps: [
      { text: 'You have an hour. The diff cannot be read with care in that time.', question: 'What is the right response?', options: ['Skim everything and test the upload by hand', 'Review only the files that look important', 'Do not review it as one change; split the work'], answer: 2 },
      { text: 'A diff you cannot read fully is one you cannot own. You go back to your last checkpoint and plan steps. The diff contained a new image package and a storage abstraction with two backends.', question: 'What are those two items?', options: ['Design decisions nobody made', 'Formatting changes that can safely be ignored', 'Tests'], answer: 0 },
      { text: 'Which package to depend on and whether storage needs an abstraction are decisions with long-term cost. You decide: no abstraction yet, one storage location, and you choose the image library yourself after reading its documentation.', question: 'Which step comes first?', options: ['The profile page that shows the avatar image', 'The avatar column and the upload route', 'The refactor of the user model'], answer: 1 },
      { text: 'Schema and upload first (with your own tests for an oversized file and a wrong file type), then display, each as its own change. The user-model refactor is not part of avatars at all and is dropped. Four changes of about 80 lines replace one of 700, and the two decisions are now written down as constraints.' },
    ],
    hints: ['Size is fixed by asking for less, not by reading faster.'],
    explanation: 'The oversized diff was a symptom of an underspecified ask: with no constraints, the change grew a dependency, an abstraction and a refactor. Resetting, taking the decisions back, and slicing by dependency produced changes that could each be read completely.', skills: ['version-control'] }),
  stepsEx({ slug: 'steps-lab-hygiene', title: 'An agent, an issue and a token', prompt: 'You plan to let an assistant with terminal access work through issues filed by the public on your open-source project.', skills: ['threat-modeling', 'secrets-management'],
    steps: [
      { text: 'Your shell has a publish token for the package registry and your cloud credentials in its environment.', question: 'What do you change before starting?', options: ['Nothing, as long as you watch the output', 'Run the session without those credentials', 'Add "do not use my credentials" to the prompt'], answer: 1 },
      { text: 'Issue text is written by strangers and will be read by the assistant. A session that holds no secrets cannot leak them, whatever it reads. You also set commands to require your approval.\n\nThe assistant proposes: `npm install bootforge-colour-pro` (an invented name) "to fix the colour parsing issue".', question: 'What do you do?', options: ['Approve; it is needed for the fix', 'Approve, but only as a dev dependency', 'Decline until you have looked the package up yourself'], answer: 2 },
      { text: 'You look it up: the name appears only in the issue text itself, which "helpfully" recommended it. You decline and ask for a fix without new packages.\n\nThe resulting diff fixes the parser, and also edits the release workflow.', question: 'How do you treat the workflow edit?', options: ['As out of scope: remove it, distrust the session', 'As a bonus improvement worth keeping for later review', 'As a formatting change'], answer: 0 },
      { text: 'The ask was a parser fix; a release-workflow edit is outside it and security-relevant. You discard the session\'s changes, redo the small fix in a clean session without the issue text in view, and report the issue. Three controls did the work: no secrets in the session, approval before commands, and the diff read against the ask. None depended on spotting the manipulation in the issue text.' },
    ],
    hints: ['Prefer controls that work even when you miss something.'],
    explanation: 'Untrusted content steered both a package suggestion and an unrelated edit. Each was stopped by a control outside the text: the environment held nothing worth stealing, the install needed approval and was checked independently, and the scope check caught the workflow change.' }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
