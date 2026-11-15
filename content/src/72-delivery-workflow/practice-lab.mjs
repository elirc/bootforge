import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx } from '../_lib.mjs';
import { spotFix } from '../_reading.mjs';
import { text } from './_local.mjs';

const recall = lesson('recall-deck', 'Recall Deck', `
## Studying with flashcards

Flashcards practise **retrieval**: pulling an idea out of memory, which strengthens it far more than re-reading the lesson. The rule is to answer *before* you flip, out loud or on paper, and then rate yourself honestly. "I sort of knew it" is a miss.

Most of this course is judgement, and judgement rests on a small vocabulary you must be able to produce without looking: the test for a blocking question, the five edge-case families, the parts of an estimate, the three groups of tests, the five sections of a description, the four responses to a review comment.

### Worked example

Front: *"What are the four responses to a review comment, and what does each require?"* Before flipping, say all of it: "Clarify with a question; fix and say where; push back with evidence the reviewer can check; defer with a link to a follow-up ticket." Then flip. If you listed the four but forgot what each requires, rate it lower: the requirement is the part that separates a deferral from "will do later".

### Common mistakes

- Flipping first and then deciding you "knew it".
- Rating generously, so the scheduler stops showing cards you actually miss.
- Memorising the wording instead of the idea. Try each card against the ticket you are working on this week.
- Skipping the cards that feel like common sense. They are the ones that fail under deadline pressure.
`, [
  flashcard({ slug: 'card-lab-blocking', front: 'You have a question about a ticket. What two conditions make it worth asking a person now, and what should the question include?', back: 'Different answers lead to different code, and a wrong guess is expensive to undo. Include a proposed default, so the answer can be one word.', explanation: 'Questions that fail the test are looked up in the code or decided and noted as assumptions.' }),
  flashcard({ slug: 'card-lab-criterion', front: 'What two properties make an acceptance criterion usable?', back: 'It is observable (someone can see it happen) and testable (it has a definite pass or fail).', explanation: '"Fast and intuitive" has neither property. "Lists customers whose name contains the search text, ignoring case" has both.', skills: ['testing'] }),
  flashcard({ slug: 'card-lab-existing-data', front: 'Your feature adds a field to a record. What is the "existing data" question, and the usual safe answer?', back: 'What do records created before the feature hold in that field? Usually nothing, so every read goes through a default rather than assuming the field is there.', explanation: 'Reading with a default changes nothing for old rows or for code that compares whole objects.', skills: ['edge-cases'] }),
  flashcard({ slug: 'card-lab-assumption-breaks', front: 'An assumption behind your estimate turns out to be false on day two. When and how do you say so?', back: 'The same day, with what changed, the effect on the range, the options (cut, extend, follow-up) and your recommendation.', explanation: 'A stated assumption makes this a conversation about a fact, not about whether the estimate was "wrong".' }),
  flashcard({ slug: 'card-lab-old-callers', front: 'You must add a parameter to a function that five existing callers use. How do you keep them safe?', back: 'Make the parameter optional and last, with a default that reproduces today\'s behaviour, and add a test that calls the function the old way.', explanation: 'The old-shape call is the most important test, because every existing call site makes it.', skills: ['testing'] }),
  flashcard({ slug: 'card-lab-production', front: 'Why does a staging check not count as verifying a release?', back: 'Production has different data (including rows older than the feature), different configuration and real traffic. The acceptance criteria must be seen passing there.', explanation: 'Many "works in staging" bugs are existing-data bugs.', skills: ['deployment'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Studying with Parsons problems

A Parsons problem gives you the right lines in the wrong order. It isolates **structure**, the order of decisions, from wording. In this course the order is often the whole lesson: which check comes first, what a message leads with, which step must wait for another.

Before dragging anything, say what must come first and why. Then find the line that depends on nothing else, and build from there.

### Worked example

A scope-change message has four parts: what changed, the effect on the estimate, the options, the recommendation. Given the four sentences shuffled, find the one that states a fact ("the under-10,000-rows assumption is false"): everything else refers to it. The effect ("that adds four days") only makes sense after the fact, the options only after the cost, and "I recommend the cap" only after the options it chooses between. A distractor is usually the weak version of a real line: an apology, a vague "taking longer than expected", or a guard clause with the condition inverted.

### Common mistakes

- Arranging by what looks similar instead of by what depends on what.
- Missing the distractor because it is almost identical to a real line. Read every word of near-duplicates.
- In code, forgetting that the order of guard clauses is behaviour: it decides which error a caller sees.
- In prose, burying the lead. The line the reader must act on goes first.
`, [
  parsonsEx({
    slug: 'parsons-lab-archive-guards',
    title: 'Criteria as guards, in order',
    prompt: 'Arrange the lines into `canArchiveProject`. Criteria, in checking order: only the owner or an admin may archive; an archived project is refused; open invoices block archiving; projects older than invoices have no `invoices` field.',
    lines: [
      'function canArchiveProject(project, user) {',
      "  if (user.id !== project.ownerId && user.role !== 'admin') return { ok: false, reason: 'forbidden' };",
      "  if (project.archivedAt) return { ok: false, reason: 'already-archived' };",
      "  const open = (project.invoices ?? []).filter((invoice) => invoice.status === 'draft' || invoice.status === 'sent');",
      "  if (open.length) return { ok: false, reason: 'open-invoices', count: open.length };",
      '  return { ok: true };',
      '}',
    ],
    distractors: ["  const open = project.invoices.filter((invoice) => invoice.status === 'draft' || invoice.status === 'sent');"],
    hints: ['The permission check goes first, so a stranger learns nothing about the project.', 'One of the two `const open` lines crashes on projects created before invoices existed.'],
    explanation: 'Each criterion is one guard, in the order the criteria were given. The distractor drops the `?? []`, which is the existing-data criterion: without it every old project throws instead of being archived.',
    skills: ['authorization'],
  }),
  parsonsEx({
    slug: 'parsons-lab-scope-message',
    title: 'A scope-change message',
    prompt: 'Arrange the sentences into a scope-change message in the order: what changed, the effect, the options, the recommendation.',
    lines: [
      'Reschedule: my estimate assumed that moving a booking never changes its price, and that is false.',
      'Handling price differences properly takes the work from 2-4 days to 7-10.',
      'Options: allow only same-price slots (2-4 days), or build top-up and refund (7-10 days).',
      'I recommend same-price slots now, with a follow-up ticket for the rest. Can you confirm today?',
    ],
    distractors: ['Reschedule is taking longer than expected, I will update you when I know more.'],
    hints: ['Start with the fact that everything else refers to.'],
    explanation: 'The broken assumption comes first because the cost, the options and the recommendation all depend on it. The distractor is the message people send instead: it reports a feeling, names no cause and gives the reader nothing to decide.',
  }),
  parsonsEx({
    slug: 'parsons-lab-record-payment',
    title: 'A feature beside the legacy code',
    prompt: 'Arrange the lines into `recordPayment` for the legacy invoices module. The status check comes before the amount check, and the invoice passed in must not be modified.',
    lines: [
      'export function recordPayment(invoice, amountCents) {',
      "  if (invoice.status !== 'sent') throw new Error('cannot pay a ' + invoice.status + ' invoice');",
      "  if (!Number.isInteger(amountCents) || amountCents <= 0 || amountCents > balanceDue(invoice)) throw new RangeError('invalid amount');",
      '  var next = {};',
      '  for (var key in invoice) next[key] = invoice[key];',
      '  next.paidCents = paidSoFar(invoice) + amountCents;',
      "  if (next.paidCents === invoiceTotal(invoice)) next.status = 'paid';",
      '  return next;',
      '}',
    ],
    distractors: ['  var next = invoice;'],
    hints: ['Both refusals come before any object is built.', 'An alias is not a copy.'],
    explanation: 'Refuse first, then copy, then change the copy. Checking the status before the amount keeps the error stable when both are wrong. The distractor aliases the invoice, so the "new" invoice would be the caller\'s object with its fields overwritten.',
    skills: ['immutability'],
  }),
  parsonsEx({
    slug: 'parsons-lab-status-update',
    title: 'A status update, most important first',
    prompt: 'Arrange the lines into a status update in the order: ticket, blockers, date change, what is done, what is next.',
    lines: [
      'TSK-61 Task priority',
      'Blocked: staging database is down, so the migration cannot be rehearsed.',
      'ETA: Friday (was Thursday), because of the staging outage.',
      'Done: priority field and validation merged; sort option in review.',
      'Next: rehearse the migration on staging, then deploy.',
    ],
    hints: ['What might the reader need to act on? That goes directly under the ticket.'],
    explanation: 'The blocker and the date change lead, because they are the lines a reader may have to do something about. Progress and plans follow. Reversing the order hides the one sentence that matters under good news.',
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Studying with completion problems

A completion problem shows you a nearly finished artifact with the decisive words removed. It works because the blank sits exactly where the idea lives. In code that is usually a default, a comparison or a guard. In prose it is the term you should be able to produce on demand.

Read the whole thing first. Decide what each blank must accomplish before you think about the exact token, and check your answer by reading the line back with it in place.

### Worked example

    var buffer = bufferMinutes || ___;

The line gives an optional parameter a default. Which default? The one that makes old callers see no difference. The comparison below it adds \`buffer\` to both sides of the overlap test, so the neutral value is \`0\`. Reading it back: "buffer is the argument, or zero" and "start is less than end plus zero" is the original comparison. That reasoning, *which value reproduces today's behaviour?*, is the one to practise; the token itself is trivial.

### Common mistakes

- Filling a blank from habit without reading the lines around it.
- Choosing a default that is convenient for the new feature instead of neutral for old callers.
- In prose blanks, writing a near-synonym that changes the meaning ("deadline" for "time box").
- Not reading the completed line back as a sentence.
`, [
  fillEx({
    slug: 'fill-lab-existing-data',
    prompt: 'Complete the guard so that projects created before invoices existed do not crash.',
    template: "const open = (project.invoices ___ []).filter((invoice) => invoice.status === 'draft' || invoice.status === ___);",
    blanks: [['??', '||'], ["'sent'", '"sent"']],
    hints: ['Old projects have no `invoices` field at all.', 'An invoice is open while it is a draft or has been sent but not paid.'],
    explanation: 'The fallback to an empty array is the existing-data criterion in one operator. Open invoices are the ones not yet settled: drafts and sent invoices.',
    skills: ['edge-cases'],
  }),
  fillEx({
    slug: 'fill-lab-estimate',
    mode: 'text',
    prompt: 'Fill in the blanks.',
    template: 'A usable estimate is a ___ plus the assumptions it depends on. When you cannot estimate because of an unknown, run a time-boxed ___. Order slices so that the biggest risk comes ___.',
    blanks: [['range'], ['spike', 'experiment', 'investigation'], ['first', 'early', 'earliest']],
    hints: ['The first blank is the opposite of a single number.'],
    explanation: 'A range shows the uncertainty a single number hides, a spike buys the knowledge that narrows it, and risk-first ordering makes sure surprises arrive while the plan can still change.',
  }),
  fillEx({
    slug: 'fill-lab-legacy-default',
    prompt: 'Complete the helper so that invoices created before the payments feature count as nothing paid, and invoices closed by the old button owe nothing.',
    template: "function paidSoFar(invoice) {\n  return invoice.paidCents == null ? ___ : invoice.paidCents;\n}\n\nfunction balanceDue(invoice) {\n  if (invoice.status === 'paid' || invoice.status === 'void') return ___;\n  return invoiceTotal(invoice) - ___(invoice);\n}",
    blanks: [['0'], ['0'], ['paidSoFar']],
    hints: ['A missing field means no payment was recorded.', 'Use the helper for the read, not the raw field.'],
    explanation: 'A missing `paidCents` reads as 0, and a paid or void invoice owes 0 whatever was recorded. Routing the read through `paidSoFar` means no code path can meet `undefined` and produce `NaN`.',
    skills: ['edge-cases'],
  }),
  fillEx({
    slug: 'fill-lab-pr',
    mode: 'text',
    prompt: 'Fill in the blanks.',
    template: 'A PR should hold one ___. Its description answers: What, Why, How to ___, Risk and Rollback. A refactor PR should not need to change any test ___.',
    blanks: [['concern', 'change', 'idea', 'purpose', 'thing', 'topic'], ['test'], ['expectations', 'expectation', 'assertions', 'assertion']],
    hints: ['If a refactor changes what a test expects, what else has changed?'],
    explanation: 'One concern means one question for the reviewer. The five sections cover what a reviewer and an on-call engineer need. A changed expectation in a refactor PR is proof that behaviour changed.',
    skills: ['version-control'],
  }),
  fillEx({
    slug: 'fill-lab-review',
    mode: 'text',
    prompt: 'Fill in the blanks with the four responses to a review comment.',
    template: 'If you do not understand the comment: ___. If they are right and it is in scope: ___. If you disagree: push back with ___. If they are right but it belongs elsewhere: ___ with a follow-up ticket.',
    blanks: [['clarify', 'clarify it', 'ask', 'ask a question'], ['fix', 'fix it'], ['evidence', 'proof'], ['defer', 'defer it']],
    hints: ['Three questions decide it: understood, agreed, in scope.'],
    explanation: 'Clarify, fix, push back with evidence, defer with a ticket. Each has a requirement that separates it from its lazy version.',
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Studying with spot-the-bug

Here you are given something that almost works and a description of what goes wrong. In this course the "something" is sometimes code and sometimes a written artifact: a list of criteria, a test plan. The method is the same for both: **start from the symptom and ask which line could produce it**, not from the top hoping something looks odd.

For code, restate the symptom as an input and a wrong output, then trace that one input. For a document, restate the requirement the document must meet ("every step needs an expected result") and test each line against it.

### Worked example

Symptom: *"After the discount feature shipped, the nightly export started showing a new column on every order, even orders with no discount."* The export serialises whole order objects, so something is **adding a field to orders that pass through the new code**. Look for an assignment whose left side is the order itself. A line such as \`order.status = order.status || 'open'\` would be the same kind of culprit in another function: it reads like a harmless default, and it writes to the caller's object. The total it computes is correct, which is why every test of the total passed.

### Common mistakes

- Clicking the line where the wrong value becomes visible instead of the line that causes it.
- Stopping at the first line that looks unusual. Unusual legacy code is often correct.
- Forgetting that a wrong result can come from a side effect on the input, not from the return value.
- For written artifacts, judging style instead of the stated requirement.
`, [
  spotEx({
    slug: 'spot-lab-implementation-criterion',
    format: 'pr-review',
    title: 'One line is not a criterion',
    prompt: 'These are proposed acceptance criteria for "Users can add tags to a task". A reviewer points out that one line describes how to build it, not what a user can observe, so it cannot be accepted or rejected by looking at the product. Click it.',
    code: text(
      '1. A user with edit access can add a tag to a task and sees it on the task immediately.',
      '2. A user with read-only access does not see the Add tag control.',
      '3. Store tags in a `task_tags` join table with a unique index on (task_id, tag_id).',
      '4. Adding a tag that the task already has changes nothing and shows no error.',
      '5. Tasks created before this feature show no tags and can have tags added.',
    ),
    bugLines: [3],
    hints: ['Which line could be true or false without any user noticing a difference?'],
    explanation: 'The join table is a design decision. It may be a good one, but it belongs in the PR, not in the criteria: a tester cannot observe it, and the same behaviour could be built another way. The observable version of what it protects is already line 4.',
    skills: ['testing'],
  }),
  await spotFix({
    slug: 'spot-lab-default-written-back',
    title: 'The export grew a column',
    prompt: 'After the discount feature shipped, totals were correct, but the nightly export (which serialises each order object after pricing it) started showing `discountCents: 0` on every order, including ones that never had a discount. Click the line that causes it.',
    code: `function orderSubtotal(order) {
  var sum = 0;
  for (var i = 0; i < order.lines.length; i++) sum += order.lines[i].cents;
  return sum;
}

function orderTotalCents(order) {
  var discount = order.discountCents || 0;
  order.discountCents = discount;
  var total = orderSubtotal(order) - discount;
  return total < 0 ? 0 : total;
}`,
    fixed: `function orderSubtotal(order) {
  var sum = 0;
  for (var i = 0; i < order.lines.length; i++) sum += order.lines[i].cents;
  return sum;
}

function orderTotalCents(order) {
  var discount = order.discountCents || 0;
  var total = orderSubtotal(order) - discount;
  return total < 0 ? 0 : total;
}`,
    bugLines: [9],
    check: {
      driver: `const order = { id: 'o1', lines: [{ cents: 700 }, { cents: 300 }] };
console.log(orderTotalCents(order));
console.log(JSON.stringify(order));
console.log(orderTotalCents({ id: 'o2', lines: [{ cents: 700 }], discountCents: 200 }));`,
      buggy: '1000\n{"id":"o1","lines":[{"cents":700},{"cents":300}],"discountCents":0}\n500',
      fixed: '1000\n{"id":"o1","lines":[{"cents":700},{"cents":300}]}\n500',
    },
    hints: ['The totals are right. What else does `orderTotalCents` do to the order?', 'Look for an assignment whose target is a property of the argument.'],
    explanation: 'Line 9 writes the default back onto the caller\'s order, so every order that is priced gains a field. The local variable on line 8 already holds everything the calculation needs, so the fix is to delete the write. The return value was always correct, so tests of the total could not see this; only a test that compares the order before and after the call would.',
    skills: ['immutability', 'debugging'],
  }),
  spotEx({
    slug: 'spot-lab-test-plan-step',
    format: 'pr-review',
    title: 'One test step cannot fail',
    prompt: 'A PR description contains this "How to test" section for "voiding an invoice needs a reason". A reviewer says one step proves nothing, because it states no expected result. Click it.',
    code: text(
      '1. Open sent invoice INV-0040 and click Void with the reason empty. Expected: "void needs a reason".',
      '2. Enter the reason "duplicate" and confirm. Expected: status becomes void and the reason is shown.',
      '3. Try voiding a few other invoices in different states and check that it behaves.',
      '4. Open paid invoice INV-0031 and click Void. Expected: "cannot move from paid to void".',
      '5. Mark sent invoice INV-0041 as paid. Expected: it becomes paid, with no reason asked.',
    ),
    bugLines: [3],
    hints: ['For each step: what exactly would you see if the feature were broken?'],
    explanation: 'Step 3 names no invoice, no state and no expected result, so nothing a tester sees could contradict it. The other four each name the data, the action and the result, and step 5 is the old-behaviour check: other transitions still need no reason.',
    skills: ['testing'],
  }),
  await spotFix({
    slug: 'spot-lab-deferral-counts',
    title: '"Ready to merge" with a promise and no ticket',
    prompt: 'A merge-readiness script treats a review comment as handled when it was fixed, or deferred **with a follow-up ticket**. It reported a PR as ready although one deferred comment had no ticket at all, and the promised work was forgotten. Click the line that causes it.',
    code: `function unhandled(comments) {
  var out = [];
  for (var i = 0; i < comments.length; i++) {
    var c = comments[i];
    if (c.state === 'fixed') continue;
    if (c.state === 'deferred' || c.followUp) continue;
    out.push(c.id);
  }
  return out;
}`,
    fixed: `function unhandled(comments) {
  var out = [];
  for (var i = 0; i < comments.length; i++) {
    var c = comments[i];
    if (c.state === 'fixed') continue;
    if (c.state === 'deferred' && c.followUp) continue;
    out.push(c.id);
  }
  return out;
}`,
    check: {
      driver: `console.log(JSON.stringify(unhandled([
  { id: 'c1', state: 'fixed' },
  { id: 'c2', state: 'deferred', followUp: 'BKG-142' },
  { id: 'c3', state: 'deferred' },
  { id: 'c4', state: 'open' },
])));`,
      buggy: '["c4"]',
      fixed: '["c3","c4"]',
    },
    hints: ['Trace comment `c3`: deferred, no ticket. Which line lets it through?', 'Both conditions must hold, not either.'],
    explanation: 'With `||`, being deferred is enough by itself, so a bare "later" counts as handled. The rule needs both: deferred **and** a ticket. The same one-word difference separates an honest deferral from a forgotten promise in a real review thread.',
    skills: ['debugging'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Studying with matching

Matching exercises practise **discrimination**: telling apart ideas that are easy to blur. This course has several such sets. A blocking question, a findable question and a decision of your own look alike until you apply the test. So do a slice and a layer, a refactor and a behaviour change, a push-back and a deferral.

Work from the side you are surest of. Match the pairs you know, then use elimination on the rest, and finally check each pair by saying *why* it fits, not just that nothing else is left.

### Worked example

Left: "A PR that only renames variables". Right options include "Existing tests pass with no edits" and "New tests fail without the change". Both mention tests, which is why they blur. Ask what each proves. Unchanged passing tests prove behaviour is the *same*: that is the evidence for a refactor. New tests that fail without the change prove behaviour is *different in the intended way*: that is the evidence for a feature or fix. The rename gets the first.

### Common mistakes

- Matching on a shared keyword ("tests", "ticket") instead of on meaning.
- Using elimination for everything, so you never check whether the last pair actually fits.
- Treating near-synonyms as identical. "Deferred" and "ignored" differ by exactly one ticket.
- Rushing because the items are short. The short ones are the vocabulary the long exercises assume.
`, [
  matchEx({
    slug: 'match-lab-vocabulary',
    prompt: 'Match each term to its definition.',
    pairs: [
      ['Acceptance criterion', 'Observable statement with a pass or fail'],
      ['Blocking question', 'Its answer changes the code and is costly to undo'],
      ['Spike', 'Time-boxed experiment producing an answer'],
      ['Characterization test', 'Pins what legacy code does today'],
      ['Stacked PR', 'Based on another unmerged branch'],
      ['Follow-up ticket', 'Records work deliberately left out'],
    ],
    hints: ['Two of these are about knowledge you lack, two about protecting what exists, two about scope.'],
    explanation: 'Each term names a tool for one stage of delivery: understanding the ask (criteria, blocking questions), planning under uncertainty (spikes), protecting old behaviour (characterization tests), shaping review (stacks) and keeping promises (follow-up tickets).',
  }),
  matchEx({
    slug: 'match-lab-symptoms',
    prompt: 'Match each bad outcome to the practice that would have prevented it.',
    pairs: [
      ['The demo works; a different screen breaks next week', 'Tests for existing callers'],
      ['The first demo happens on the last day', 'Vertical slices'],
      ['The deadline passes and nobody knew it was at risk', 'Raising a broken assumption early'],
      ['A one-character logic change slips through review', 'Refactor in a separate PR'],
      ['A fix promised in review is never made', 'A linked follow-up ticket'],
      ['The ticket is closed and the feature fails on old data', 'Verifying in production'],
    ],
    hints: ['Find the stage of delivery where each problem started.'],
    explanation: 'Each failure traces back to one skipped practice. Old-behaviour tests protect other screens, slices bring the demo forward, early messages make risk visible, separated refactors expose logic changes, tickets make deferrals real, and production checks meet the data that staging lacks.',
  }),
  matchEx({
    slug: 'match-lab-artifact-contents',
    prompt: 'Match each artifact to the thing it must contain to be useful.',
    pairs: [
      ['Clarifying question', 'A proposed default'],
      ['Estimate', 'The assumptions behind the range'],
      ['Test plan step', 'An expected result'],
      ['Push-back reply', 'Evidence the reviewer can check'],
      ['Help request', 'What you have already tried'],
    ],
    hints: ['For each artifact, think of its lazy version and what that version is missing.'],
    explanation: 'Every written artifact in this course has one ingredient that separates the useful version from the lazy one. A question without a default, an estimate without assumptions, a step without an expected result, a push-back without evidence and a help request without attempts all push the work back onto the reader.',
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Studying with worked examples

A worked example shows an expert's path through a problem, one decision at a time, and asks you to predict each next step before revealing it. The prediction is what makes it work: reading a finished solution feels like understanding, while committing to an answer first shows you where your judgement differs.

The examples in this lab each follow one ticket through several stages of the course, so they also practise the connections between modules: a question asked in the ticket stage decides a test in the code stage and a sentence in the PR description.

### Worked example

Step shown: *"The ticket says 'users can tag tasks'. The codebase has 40,000 tasks."* Checkpoint: *"Which edge-case family should you ask about first?"* Do not scan the options yet. Say your own answer: "Existing data: what do the old tasks show?" Then look. If your answer is not among the options, that is information too; re-read the step for the detail you skipped (the 40,000 tasks were the hint). Then reveal the next step and compare its reasoning with yours, not just its conclusion.

### Common mistakes

- Reading the options before forming your own answer, which turns prediction into recognition.
- Clicking through to the final step to "see the answer". The value is in the checkpoints.
- Agreeing with the conclusion without checking that your reason was the same.
- Skipping the last step. It usually shows the finished artifact, which is the thing to imitate.
`, [
  stepsEx({
    slug: 'worked-lab-ticket-to-plan',
    title: 'From one line to a plan',
    prompt: 'Ticket: "Users can add tags to tasks and filter the task list by tag." Take it from the ticket to a plan.',
    steps: [
      {
        text: 'The ticket has no description. The app has 40,000 existing tasks, and three roles: admin, editor and viewer.',
        question: 'Which question is blocking and should go to the product owner now?',
        options: [
          'Which component renders the task list?',
          'Can viewers add tags, or only editors?',
          'Should the tag chip be rounded or square?',
          'What should the new table be called?',
        ],
        answer: 1,
      },
      {
        text: 'Who may tag changes the permission rule in the API and the UI, and reversing it later means taking an ability away from users. Asked with a default: *"I will assume editors and admins can tag, viewers cannot."* The component is findable, and the chip shape and table name are yours to decide. Next, the existing-data family.',
        question: 'What criterion does the existing data add?',
        options: [
          'All 40,000 tasks get a default tag',
          'Old tasks show no tags and can be tagged',
          'Old tasks are hidden from the tag filter',
          'Tags are only available on new tasks',
        ],
        answer: 1,
      },
      {
        text: 'Tasks that predate the feature simply have no tags; reading them must not fail, and they must be taggable. Now the plan. The feature has two verbs: add a tag, and filter by tag.',
        question: 'What is the smallest shippable slice?',
        options: [
          'The tags table with all its indexes',
          'Add a tag to a task and see it there',
          'Filter the list by several tags at once',
          'A tag management screen for admins',
        ],
        answer: 1,
      },
      {
        text: 'Filtering shows nothing until tags exist, so "add one tag and see it" is first. The plan:\n\n1. Add a tag to a task and see it on the task (editors and admins).\n2. Remove a tag.\n3. Filter the list by one tag.\n4. Filter by several tags.\n\nEstimate: 4 to 6 days, assuming the list endpoint can take one more filter without restructuring. If that assumption fails, it is raised the day it is discovered, with options.',
      },
    ],
    hints: ['Apply the blocking test: different code, and costly to undo?'],
    explanation: 'One blocking question with a default, one criterion from the existing-data family, and a slice order that starts with the smallest visible behaviour. The estimate carries its assumption, so a later scope conversation has something concrete to refer to.',
    skills: ['edge-cases'],
  }),
  stepsEx({
    slug: 'worked-lab-legacy-change',
    title: 'A change inside old code',
    prompt: 'Ticket: "Stock can be reserved with a minimum order quantity." The legacy `reserve(stock, sku, qty)` is called by checkout. Plan the change.',
    steps: [
      {
        text: 'A search shows `reserve` has three callers: checkout, an admin tool and a test helper. All pass three arguments. The function returns `{ ok: true, stock }` with a new array and never modifies the one it is given.',
        question: 'How should the minimum be passed in?',
        options: [
          'As a new required fourth argument',
          'As an optional fourth argument defaulting to none',
          'By reading a global configuration object',
          'By adding a field to every stock item',
        ],
        answer: 1,
      },
      {
        text: 'Optional and last, so the three existing call sites keep working without edits. A teammate drafts the check as `if (qty < options.minQty)`.',
        question: 'What happens when checkout calls `reserve(stock, "mug", 1)`?',
        options: [
          'It reserves one mug as before',
          'It throws, because `options` is undefined',
          'It returns a below-minimum error to the customer',
          'It reserves zero mugs silently',
        ],
        answer: 1,
      },
      {
        text: 'Reading a property of `undefined` throws a `TypeError`, for every existing caller. The fix is to read the minimum defensively: `var minQty = options && options.minQty != null ? options.minQty : 0;`. With a minimum of 0, the new check can never fire for old callers. Now the tests.',
        question: 'Which test protects checkout?',
        options: [
          'Reserve 5 with a minimum of 6: refused',
          'Reserve with three arguments: same as today',
          'Reserve 6 with a minimum of 6: accepted',
          'Reserve with a negative minimum: refused',
        ],
        answer: 1,
      },
      {
        text: 'The three-argument call is the one every existing caller makes, so it is the test that matters most. The full list has three groups:\n\n- **New**: below the minimum is refused with `below-minimum`; at the minimum is accepted; the older `unknown-sku` and `invalid-qty` checks still win.\n- **Old**: three-argument calls return exactly what they did; `release` and `lowStock` are unchanged.\n- **No side effects**: the stock array and its items are frozen in the test and survive the call.',
      },
    ],
    hints: ['Every existing call site passes three arguments.'],
    explanation: 'The change is one optional parameter and one defensive read. What makes it safe is the test list: the old call shape, the old error precedence and the no-mutation promise are all checked alongside the new rule.',
    skills: ['testing'],
  }),
  stepsEx({
    slug: 'worked-lab-self-review',
    title: 'Self-review finds the gap',
    prompt: 'You are about to request review for "Bookings need a 15-minute gap". Run the self-review first.',
    steps: [
      {
        text: 'The ticket has five criteria. Your PR adds four tests: a gap of 10 minutes is refused; a gap of 15 is allowed; no buffer still allows back-to-back; cancelled bookings never block. You map criteria to tests:\n\n1. Closer than the buffer is refused: tested.\n2. Exactly the buffer is allowed: tested.\n3. The buffer applies before as well as after: ?\n4. No buffer means back-to-back is allowed: tested.\n5. Cancelled bookings never block: tested.',
        question: 'What does the gap at criterion 3 most likely mean?',
        options: [
          'The criterion is unnecessary',
          'It may be untested and unimplemented',
          'The reviewer will test it during review instead',
          'The four tests already cover it',
        ],
        answer: 1,
      },
      {
        text: 'A criterion with nothing next to it is either unproven or not done. You write the test: a booking that ends 10 minutes before an existing one. It fails. The code widened only one side of the comparison. You fix it, and the diff now also contains a rename of `b` to `booking` that your editor suggested along the way.',
        question: 'What should happen to the rename?',
        options: [
          'Keep it; it makes the code nicer',
          'Move it to its own PR',
          'Mention it in the description only',
          'Squash it into the feature commit',
        ],
        answer: 1,
      },
      {
        text: 'The rename touches the same lines as the comparison you just fixed, and it would hide that fix among mechanical changes. It goes to a separate PR. Last check: the description\'s "How to test" says "run the tests and try a few bookings".',
        question: 'What is wrong with that test plan?',
        options: [
          'It is too short to be polite',
          'No step has data or an expected result',
          'It should not mention the automated tests',
          'It needs a screenshot of every step',
        ],
        answer: 1,
      },
      {
        text: 'Rewritten, one step per criterion with Room A booked 9:00 to 10:00: 10:10 is refused; 10:15 is accepted; 8:00 to 8:50 is refused; a room with no buffer accepts 10:00; after cancelling the 9:00 booking, 9:30 is accepted. The self-review took twenty minutes and removed one missed criterion, one mixed concern and one untestable plan before the reviewer saw any of them.',
      },
    ],
    hints: ['Put a test name next to every criterion. What is left blank?'],
    explanation: 'Mapping criteria to tests exposed a criterion that was never implemented. Reading the diff as a reviewer exposed a stray rename. Reading the description as a stranger exposed a test plan that could not fail. All three were cheaper to find alone than in review.',
    skills: ['testing'],
  }),
  stepsEx({
    slug: 'worked-lab-review-to-close',
    title: 'From review to a closed ticket',
    prompt: 'Your PR "Order discounts" is in review, behind a flag. Follow it to the end.',
    steps: [
      {
        text: 'A reviewer comments: *"Tax should be computed after the discount."* The ticket\'s criterion 3 says tax is not affected by the discount, and the product owner confirmed that in the ticket.',
        question: 'What kind of response is this?',
        options: ['Clarify', 'Push back with evidence', 'Fix', 'Defer'],
        answer: 1,
      },
      {
        text: 'You understand the comment and disagree, so it is a push-back, and the evidence is the criterion and the owner\'s confirmation. You also point out that the question is about the product rule, and link the reviewer into the ticket. They approve. A second comment asks for discounts as percentages.',
        question: 'What happens to the percentage idea?',
        options: [
          'It is added to this PR',
          'It becomes a linked follow-up ticket',
          'It is declined politely as a bad idea for now',
          'It is left unanswered',
        ],
        answer: 1,
      },
      {
        text: 'It is reasonable and out of scope, so you create ORD-230 and link the thread. The PR merges and deploys with the flag off. You turn the flag on for your own account in production.',
        question: 'What do you check first?',
        options: [
          'That the code looks right in the repository',
          'Each acceptance criterion, on real orders',
          'That the staging tests are still green',
          'Whether the team liked the feature',
        ],
        answer: 1,
      },
      {
        text: 'Each criterion, in production, including an order created before the feature (no `discountCents`): its total and receipt are identical to before. All pass, the error dashboard is quiet, and you enable the flag for everyone. The closing comment on the ticket:\n\n> Shipped in release 412. Verified in production: AC1-AC7, including an order from 2022 with no discount field. Follow-up: ORD-230 (percentage discounts). Flag `order-discounts` is on for all users; removal tracked in ORD-231.\n\nThen you tell support, who asked for it. The loop is closed.',
      },
    ],
    hints: ['Understood? Agreed? In scope?'],
    explanation: 'One push-back with evidence, one deferral with a ticket, then verification against the criteria where the real data lives. The closing comment records what shipped, how it was proven, and what was consciously left for later.',
    skills: ['deployment'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
