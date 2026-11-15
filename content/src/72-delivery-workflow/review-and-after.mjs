import { lesson, module_, fnEx, quiz, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, writtenEx } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';
import { spotFix } from '../_reading.mjs';
import { ref, S, text } from './_local.mjs';

const M = 'review-and-after';

// ---------- Lesson 9: receiving review ----------

const receivingReview = lesson('receiving-review', 'Receiving Review', `
## The other side of the review

Three courses teach you to review someone else's change: "PR reviews" in **Engineering Practice**, "Remotes, Pushes and Pull Requests" in **Git & Collaboration**, and "Reviewing Diffs" in **Reading Unfamiliar Code**. This lesson is the other chair: your PR, their comments.

A review comment is a claim about your code. It is not a verdict on you. Every comment gets **one of four responses**, and "silence" is not among them:

| Response | When | What you write |
|---|---|---|
| **Clarify** | You do not understand the comment, or it could mean two things | Your reading of it, and a question |
| **Fix** | They are right and it is in scope | "Done", plus where (and a test, if it was a bug) |
| **Push back** | You disagree | Their concern restated, your **evidence**, what you propose |
| **Defer** | They are right, but it belongs to a different change | A link to the **follow-up ticket** you just created |

### Evidence, not confidence

"I think it is fine" is not a push-back. Evidence is something the reviewer can check: a test that covers the case, a measurement, a line in the ticket, the place where the existing code already does the same thing. If you cannot produce evidence, consider that the reviewer may be right.

### Deferring honestly

"Will do later" is how things never get done. A deferral is only real when a ticket exists and its link is in the thread. If the comment is **blocking** (a bug, a security problem, a missed criterion), it cannot be deferred at all; it is part of this change being correct.

### Disagreeing productively

1. Restate their point so they know you understood it.
2. Give your evidence.
3. Offer options, including theirs.
4. If two rounds of comments have not converged, stop typing and talk (a call or a walk to their desk), then write the outcome in the thread for everyone else.
5. Know who decides. Conventions differ, but commonly the author decides on style and approach, and the reviewer can block on correctness.

### Worked example

Comment: *"This loop does a query per row. Use a join."*

Weak reply: "It's fine, the list is small."

Strong reply: "You're right that a query per row would be a problem. I checked: \`loadCustomers\` batches ids, so 50 rows run 2 queries in total (test: 'list runs 2 queries for 50 rows'). I would keep the loop for readability. If you see a path that skips the batching, point me at it and I will add a test."

Sentence 1 shows the concern was understood. Sentence 2 is evidence the reviewer can run. Sentence 3 is the proposal. Sentence 4 leaves the door open, and commits to a test rather than to being right.

### Common mistakes

- Resolving a thread without replying, so the reviewer cannot tell what happened.
- Fixing a different thing from the one that was asked, because the comment was never clarified.
- Treating every comment as a demand. A question is a question; answer it.
- Arguing style for ten comments. Pick the team convention, or the reviewer's preference, and move on.
- Pushing a large unrelated rewrite "in response to review", which restarts the review from zero.
`, [
  quiz({
    slug: 'quiz-unclear-comment',
    prompt: 'A reviewer writes on your PR: "This feels fragile." No line is highlighted. What is the best response?',
    options: [
      'Rewrite the function defensively and push, hoping that addresses it',
      'Ask which input or change they expect would break it',
      'Reply "it has tests" and resolve the thread straight away',
      'Wait a few days to see whether they add more detail',
    ],
    answer: 1,
    hints: ['Can you act on the comment as written?'],
    explanation: 'You cannot fix, defend or defer a concern you do not understand, so the response is to clarify, and a good clarifying question asks for the concrete failing case. Rewriting on a guess may change the wrong thing, "it has tests" answers a question nobody asked, and waiting just stalls the PR.',
  }),
  flashcard({
    slug: 'card-four-responses',
    front: 'What are the four responses to a review comment, and what does each require?',
    back: '**Clarify** (a question), **fix** (say where), **push back** (evidence the reviewer can check), **defer** (a link to a follow-up ticket). Every comment gets one of them.',
    explanation: 'The requirement attached to each response is what separates it from its lazy version: "ok", "it\'s fine" and "later".',
  }),
  matchEx({
    slug: 'match-comment-responses',
    prompt: 'Your PR adds partial payments to invoices. Match each review comment to the best kind of response.',
    pairs: [
      ['"What happens for invoices with no paidCents?" (you handled it; there is a test)', 'Answer and point to the test'],
      ['"A negative amount is accepted here." (they are right)', 'Fix it and add a test'],
      ['"This should use the event log instead." (you do not see why)', 'Ask what problem that would solve'],
      ['"The whole module should be converted to classes." (not part of this ticket)', 'Create a follow-up ticket and link it'],
      ['"Rounding per payment loses cents." (your tests show it does not)', 'Push back with the test as evidence'],
    ],
    hints: ['Decide first: do I understand it, do I agree, and is it in scope?'],
    explanation: 'The three questions sort every comment: not understood means clarify; understood, agreed and in scope means fix; agreed but out of scope means defer with a ticket; and disagreement means push back with evidence. A question that already has an answer simply gets the answer.',
  }),
  stepsEx({
    slug: 'worked-review-thread',
    title: 'Worked example: answering a review',
    prompt: 'Your PR "Reschedule a booking" has three comments. Work through each reply.',
    steps: [
      {
        text: 'Comment 1: *"`rescheduleBooking` reports a conflict when I move a booking 30 minutes later in an empty room."* You try it and the reviewer is right: the booking conflicts with its own old slot.',
        question: 'Which reply is best?',
        options: [
          '"Good catch, will fix."',
          '"Fixed in a3f9: own id is excluded; test added."',
          '"That is an edge case, can we handle it in a later PR?"',
          '"Works on my machine with my data."',
        ],
        answer: 1,
      },
      {
        text: 'It is a bug in the feature\'s core behaviour, so it is fixed now, and the reply says where and names the test, which lets the reviewer verify in seconds. "Will fix" says nothing has happened yet. Comment 2: *"Why filter the id here instead of inside `findConflicts`? That would be cleaner."* You had a reason: the audit screen calls `findConflicts` with a stored booking and relies on that booking\'s own id being in the result.',
        question: 'What should the reply contain?',
        options: [
          'An apology and the requested change',
          'The audit caller, with a pointer to its test',
          'A statement that the current way is cleaner',
          'Nothing; resolve the thread silently',
        ],
        answer: 1,
      },
      {
        text: 'This is a push-back, and the evidence is concrete: an existing caller and the test that pins it. *"I considered that. The double-booking audit passes a stored booking and expects its own id back (test: \'audit use of findConflicts\'), so filtering inside would change it. Happy to add a comment in the code saying so."* Comment 3: *"While you are here, `describe` should use the 12-hour clock for US customers."*',
        question: 'How should comment 3 be handled?',
        options: [
          'Implement it in this PR to keep the reviewer happy and moving',
          'Create a ticket, link it, and leave this PR as it is',
          'Ignore it, since it is not about rescheduling',
          'Argue that the 24-hour clock is the better format',
        ],
        answer: 1,
      },
      {
        text: 'It may be a good idea, and it is a different concern with its own product questions (which customers? stored or display only?). *"Good point, and separate from rescheduling: created BKG-142 and linked this thread."* The review now has three closed loops: one fix with a commit and test, one push-back with evidence, and one deferral with a ticket. Nothing was resolved in silence.',
      },
    ],
    hints: ['For each comment ask: understood? agreed? in scope?'],
    explanation: 'The same PR produced a fix, a push-back and a deferral. What they share is that each reply gives the reviewer something to check: a commit and test, an existing caller, or a ticket link.',
  }),
  spotEx({
    slug: 'spot-empty-deferral',
    format: 'pr-review',
    title: 'One reply leaves the reviewer with nothing',
    prompt: 'These are an author\'s replies to five review comments. Four of them close the loop. One leaves the reviewer unable to verify or follow up on anything. Click it.',
    code: text(
      '1. "Fixed in 4c1e: negative amounts now throw RangeError; test added."',
      '2. "Did you mean the label for part-paid invoices, or for all sent invoices?"',
      '3. "Agreed that it needs doing, will look into it at some point."',
      '4. "Out of scope here: created BIL-131 for the currency symbol and linked this thread."',
      '5. "I would keep it: old invoices have no paidCents (see test \'legacy invoice\')."',
    ),
    bugLines: [3],
    hints: ['Match each reply to one of the four responses and check that it carries what that response requires.'],
    explanation: 'Reply 3 is a deferral with no ticket: nothing was fixed, nothing was recorded, and the reviewer has no way to check that it will ever happen. The others are a fix with a commit and test, a clarifying question, a deferral with a ticket link, and a push-back with evidence.',
  }),
  fnEx({
    slug: 'choose-response',
    title: 'The response decision table',
    difficulty: 1,
    prompt: 'Export `chooseResponse(comment)`. A comment is `{ understood, agree, inScope }` (booleans, from the author\'s point of view). Return:\n\n- `"clarify"` when it is not understood (whatever the other fields say),\n- otherwise `"push-back"` when the author does not agree,\n- otherwise `"fix"` when it is in scope,\n- otherwise `"defer"`.',
    fn: 'chooseResponse',
    starter: S('chooseResponse(comment)'),
    solution: `export function chooseResponse(comment) {
  if (!comment.understood) return 'clarify';
  if (!comment.agree) return 'push-back';
  return comment.inScope ? 'fix' : 'defer';
}`,
    cases: [
      { args: [{ understood: true, agree: true, inScope: true }], expect: 'fix' },
      { args: [{ understood: true, agree: true, inScope: false }], expect: 'defer' },
      { args: [{ understood: true, agree: false, inScope: true }], expect: 'push-back' },
      { args: [{ understood: true, agree: false, inScope: false }], expect: 'push-back' },
      { args: [{ understood: false, agree: true, inScope: true }], expect: 'clarify' },
      { args: [{ understood: false, agree: false, inScope: false }], expect: 'clarify' },
      { args: [{ understood: false, agree: true, inScope: false }], expect: 'clarify' },
      { args: [{ understood: false, agree: false, inScope: true }], expect: 'clarify' },
    ],
    hints: ['Three questions, asked in a fixed order: understood, agreed, in scope.'],
    explanation: 'The order of the questions is the lesson. You cannot agree or disagree with something you do not understand, so clarifying comes first. Scope only matters once you agree: a suggestion you disagree with gets a push-back whether or not it is in scope.',
  }),
  pureFnEx({
    slug: 'review-status',
    title: 'Is the PR ready to merge?',
    prompt: 'Export `reviewStatus(comments)`. Each comment is `{ id, blocking, state }` plus optional `followUp`, `evidence` and `accepted`. A comment is **handled** when:\n\n- its `state` is `"fixed"`; or\n- its `state` is `"deferred"`, it is **not** blocking, and `followUp` is a non-blank string (a ticket reference); or\n- its `state` is `"declined"` (the author pushed back), `evidence` is a non-blank string, and, if the comment is blocking, `accepted` is `true` (the reviewer agreed).\n\nAnything else, including `"open"`, is unhandled. Return `{ ready, unhandled }`, where `unhandled` lists the ids in input order and `ready` is `true` when it is empty. Do not modify the input.',
    fn: 'reviewStatus',
    starter: S('reviewStatus(comments)'),
    solution: `export function reviewStatus(comments) {
  const filled = (value) => typeof value === 'string' && value.trim() !== '';
  const handled = (comment) => {
    if (comment.state === 'fixed') return true;
    if (comment.state === 'deferred') return !comment.blocking && filled(comment.followUp);
    if (comment.state === 'declined') return filled(comment.evidence) && (!comment.blocking || comment.accepted === true);
    return false;
  };
  const unhandled = comments.filter((comment) => !handled(comment)).map((comment) => comment.id);
  return { ready: unhandled.length === 0, unhandled };
}`,
    cases: [
      { args: [[{ id: 'c1', blocking: true, state: 'fixed' }, { id: 'c2', blocking: false, state: 'deferred', followUp: 'BKG-142' }, { id: 'c3', blocking: false, state: 'declined', evidence: 'audit test' }]], expect: { ready: true, unhandled: [] } },
      { args: [[{ id: 'c1', blocking: false, state: 'open' }, { id: 'c2', blocking: true, state: 'fixed' }]], expect: { ready: false, unhandled: ['c1'] } },
      { args: [[{ id: 'c1', blocking: false, state: 'deferred' }, { id: 'c2', blocking: false, state: 'deferred', followUp: '   ' }, { id: 'c3', blocking: true, state: 'deferred', followUp: 'BIL-9' }]], expect: { ready: false, unhandled: ['c1', 'c2', 'c3'] } },
      { args: [[{ id: 'c1', blocking: true, state: 'declined', evidence: 'benchmark' }, { id: 'c2', blocking: true, state: 'declined', evidence: 'benchmark', accepted: true }, { id: 'c3', blocking: false, state: 'declined' }]], expect: { ready: false, unhandled: ['c1', 'c3'] } },
      { args: [[]], expect: { ready: true, unhandled: [] } },
      { args: [[{ id: 'c1', blocking: true, state: 'declined', accepted: true }, { id: 'c2', blocking: false, state: 'declined', evidence: '   ' }, { id: 'c3', blocking: true, state: 'declined', evidence: 'benchmark', accepted: 'pending' }, { id: 'c4', blocking: true, state: 'declined', evidence: 'ticket criterion 3', accepted: true }]], expect: { ready: false, unhandled: ['c1', 'c2', 'c3'] } },
    ],
    hints: ['Write a `handled(comment)` helper with one branch per state.', 'A blocking comment has stricter rules in two of the branches: it cannot be deferred, and a push-back needs the reviewer\'s agreement.'],
    explanation: 'The function encodes what "all comments addressed" should mean. A deferral without a ticket and a push-back without evidence do not count, and blocking comments cannot be waved away by the author alone. The exact rules are a team convention; what matters is that "handled" has a definition stricter than "I replied".',
    skills: ['data-transformation'],
  }),
  pureFnEx({
    slug: 'follow-up-tickets',
    title: 'Turn deferred comments into ticket stubs',
    prompt: 'Export `followUpTickets(comments, prNumber)`. For every comment whose `state` is `"deferred"` and whose `text` is not blank, return a stub `{ title, source }` (in input order):\n\n- `title` is `"Follow-up: "` plus a summary: the first line of `text`, trimmed. If the summary is longer than 60 characters, cut it to its first 57 characters, remove trailing whitespace, and add `"..."`.\n- `source` is `"PR #" + prNumber + " comment " + id`.\n\nDo not modify the input.',
    fn: 'followUpTickets',
    starter: S('followUpTickets(comments, prNumber)'),
    solution: `export function followUpTickets(comments, prNumber) {
  return comments
    .filter((comment) => comment.state === 'deferred' && typeof comment.text === 'string' && comment.text.trim() !== '')
    .map((comment) => {
      let summary = comment.text.trim().split('\\n')[0].trim();
      if (summary.length > 60) summary = summary.slice(0, 57).trimEnd() + '...';
      return { title: 'Follow-up: ' + summary, source: 'PR #' + prNumber + ' comment ' + comment.id };
    });
}`,
    cases: [
      { args: [[{ id: 'c1', state: 'fixed', text: 'Negative amounts are accepted.' }, { id: 'c3', state: 'deferred', text: '  Use the 12-hour clock for US customers.\nSee the style guide.  ' }], 88],
        expect: [{ title: 'Follow-up: Use the 12-hour clock for US customers.', source: 'PR #88 comment c3' }] },
      { args: [[{ id: 'c7', state: 'deferred', text: 'The whole invoices module should be converted to classes with private fields' }], 12],
        expect: [{ title: 'Follow-up: The whole invoices module should be converted to classes...', source: 'PR #12 comment c7' }] },
      { args: [[{ id: 'a', state: 'deferred', text: '   ' }, { id: 'b', state: 'deferred', text: 'x'.repeat(60) }, { id: 'c', state: 'open', text: 'later' }], 5],
        expect: [{ title: 'Follow-up: ' + 'x'.repeat(60), source: 'PR #5 comment b' }] },
      { args: [[{ id: 'd', state: 'deferred', text: '\n\nRename b to booking everywhere' }], 5], expect: [{ title: 'Follow-up: Rename b to booking everywhere', source: 'PR #5 comment d' }] },
      { args: [[], 1], expect: [] },
      { args: [[{ id: 'e', state: 'deferred', text: 'Add a currency symbol to the label   \n   and to the export' }], 7], expect: [{ title: 'Follow-up: Add a currency symbol to the label', source: 'PR #7 comment e' }] },
      { args: [[{ id: 'f', state: 'deferred', text: 'x'.repeat(56) + ' tail of a long first line that must be cut' }], 7], expect: [{ title: 'Follow-up: ' + 'x'.repeat(56) + '...', source: 'PR #7 comment f' }] },
    ],
    hints: ['Trim the whole text before taking the first line, so leading blank lines do not produce an empty summary.', 'Exactly 60 characters is not too long; only longer summaries are cut.'],
    explanation: 'A deferral is only honest when a ticket exists, so generating the stub from the comment removes the excuse. The `source` field is the important part: a follow-up that links back to the review thread keeps the context that would otherwise be lost when the PR is merged.',
    skills: ['text-parsing'],
  }),
  parsonsEx({
    slug: 'parsons-push-back',
    title: 'Assemble a push-back',
    prompt: 'A reviewer wrote: "Recomputing the balance on every read is wasteful. Store it on the invoice." Arrange the author\'s reply in the order: acknowledge the concern, give the evidence, state the proposal, leave an opening.',
    lines: [
      'You are right that a stored balance would save work on every read.',
      'I measured it: computing the balance for the 200-invoice list adds under a millisecond.',
      'So I would keep it computed, which also means it can never disagree with the payments.',
      'If the list grows to a size where this shows up in profiling, I am happy to revisit it.',
    ],
    distractors: ['Storing it is premature optimisation, which everyone knows is bad practice.'],
    hints: ['The reply should start by showing the concern was understood.', 'One line contains no evidence at all, only an appeal to authority.'],
    explanation: 'Acknowledge, evidence, proposal, opening. The measurement is something the reviewer can repeat, and the proposal names a benefit (no stale balance). The distractor is the weak version of the same position: a slogan in place of evidence, phrased so that disagreeing with it looks foolish.',
  }),
  fillEx({
    slug: 'fill-review-responses',
    mode: 'text',
    prompt: 'Fill in the blanks.',
    template: 'A push-back needs ___ that the reviewer can check. A deferral needs a link to a follow-up ___. If two rounds of comments have not converged, switch from typing to ___.',
    blanks: [['evidence', 'proof'], ['ticket', 'issue'], ['talking', 'talk', 'a talk', 'a call', 'call', 'calling', 'a conversation', 'conversation', 'speaking', 'voice', 'a meeting', 'meeting', 'in person', 'a chat', 'chat']],
    hints: ['Each response has one thing that makes it real.'],
    explanation: 'Evidence turns disagreement into something that can be settled, a ticket turns "later" into something that will happen, and a conversation ends threads that text alone keeps stretching. Write the outcome back in the thread afterwards.',
  }),
  quiz({
    slug: 'quiz-two-rounds',
    difficulty: 2,
    prompt: 'You and a reviewer have exchanged four comments about whether a validation belongs in the handler or the service. Neither of you has moved. What is the most productive next step?',
    options: [
      'Write a longer comment that restates your position with more force',
      'Suggest a short call, then record the outcome in the thread',
      'Ask a second reviewer to approve so that the PR can merge anyway',
      'Give in silently, although you still think the change is wrong',
    ],
    answer: 1,
    hints: ['The thread has stopped converging. What changes the medium?'],
    explanation: 'After two rounds without movement, more text rarely helps; a few minutes of conversation usually finds the misunderstanding or the real disagreement. Recording the outcome keeps the decision visible to everyone else. Going around the reviewer damages trust, and giving in silently hides a concern that might be right.',
  }),
  writtenEx({
    slug: 'push-back-with-evidence',
    title: 'Push back on one comment',
    difficulty: 2,
    reviewOf: ref(M, 'receiving-review', 'respond-to-review'),
    prompt: 'Your PR adds `discountCents` to orders. The total is subtotal + tax - discount, and tax is calculated on the undiscounted lines. A reviewer comments:\n\n> "Tax should be calculated after the discount. Subtract the discount in `orderSubtotal` so everything downstream is right."\n\nFacts available to you: the ticket\'s criterion 3 says "tax is not affected by the discount" (confirmed by the product owner in the ticket comments); `orderSubtotal` is called directly by the finance CSV export; two characterization tests pin per-line tax rounding.\n\nWrite your reply (under 100 words).',
    starter: 'Reply:\n',
    solution: 'I see the concern: if tax should follow the discounted amount, the total would be wrong. I checked that with product first; criterion 3 on the ticket says tax is not affected by the discount (confirmed in the ticket comments on Tuesday). I also kept the change out of `orderSubtotal` because the finance CSV export calls it directly, so subtracting there would change exported subtotals. Two tests pin the current tax behaviour. If you think the tax rule itself is wrong, that is worth raising with product; I am happy to link you into the ticket thread.',
    rubric: [
      { id: 'acknowledge', label: 'Restates or acknowledges the reviewer\'s concern before disagreeing.' },
      { id: 'evidence-ticket', label: 'Cites the ticket criterion or the product owner\'s confirmation as evidence for the tax rule.' },
      { id: 'evidence-caller', label: 'Names the existing caller (the finance export) that changing `orderSubtotal` would affect.' },
      { id: 'door-open', label: 'Offers a way forward if the reviewer still disagrees (raise it with product, a call, or a follow-up), rather than closing the discussion.' },
      { id: 'tone', label: 'Contains no sarcasm, no "obviously", and no claim that rests only on the author\'s opinion.' },
    ],
    hints: ['Which of your facts can the reviewer check for themselves?', 'The reviewer may be disagreeing with the product decision, not with your code. Where should that disagreement go?'],
    explanation: 'The reply separates two questions: whether the code implements the agreed rule (it does, with a criterion and tests as evidence) and whether the rule is right (a product question, redirected to the ticket). It also explains the choice of seam with a concrete caller, which is the kind of evidence a reviewer can verify in a minute.',
  }),
  writtenEx({
    slug: 'respond-to-review',
    title: 'Senior written: respond to a full review',
    difficulty: 3,
    prompt: 'Your PR "Invoices: voiding needs a reason" received four comments. Write your reply to each, and say what kind of response it is (clarify, fix, push back, defer).\n\n**A (blocking):** "`transition(invoice, \'void\', { reason: 42 })` stores the number 42 as the reason."\n\n**B:** "Shouldn\'t paid invoices be voidable too, if a reason is given?"\n\n**C (nit):** "`meta` is a vague name."\n\n**D:** "Could be more robust."\n\nFacts: A is true in your current code. The ticket says nothing about paid invoices; today `paid` cannot move to `void`, and refunds are handled by a separate credit-note process. You have no strong opinion on the name. You do not know what D refers to.',
    starter: 'A (kind):\n\nB (kind):\n\nC (kind):\n\nD (kind):\n',
    solution: 'A (fix): You are right, a non-string reason was accepted. Fixed in the next commit: the reason must be a string that is not blank after trimming, otherwise "void needs a reason". Added a test with 42, an empty string and spaces.\n\nB (push back, with a deferral offered): Today paid cannot move to void, and the ticket does not ask to change that; refunds for paid invoices go through credit notes. Allowing paid to void would change the money trail, so I do not want to slip it into this PR. If you think it is needed, I have opened BIL-140 with your comment so product can decide, and linked it here.\n\nC (fix): No strong view, so I have renamed it to `details` as you suggest and kept the parameter optional. (Equally fine: keep `meta` and say why in one line. The point is to decide quickly and not debate a name.)\n\nD (clarify): I am not sure which part you mean. Is there an input you expect to break it, or is it about the error handling when `meta` is missing? If you can name a case I will add a test for it.\n\nA is the only blocking comment and it is fixed with a test. Nothing is resolved without a reply.',
    rubric: [
      { id: 'a-fix-test', label: 'A is acknowledged as a real bug and fixed now, and the reply mentions a test or the exact new rule.' },
      { id: 'b-scope', label: 'B is not implemented in this PR; the reply explains why with a fact (ticket scope, existing rule or credit-note process).' },
      { id: 'b-ticket', label: 'B is not dismissed: it is routed somewhere concrete (a follow-up ticket, or a question to product).' },
      { id: 'c-quick', label: 'C is settled in a sentence (accept, or decline with one reason), without a long argument.' },
      { id: 'd-clarify', label: 'D gets a clarifying question that asks for a concrete case, not a speculative rewrite.' },
      { id: 'kinds-named', label: 'Each reply is labelled with the kind of response, and the labels fit.' },
      { id: 'tone', label: 'All four replies are courteous and specific; none is defensive or sarcastic.' },
    ],
    hints: ['Sort the four first: understood? agreed? in scope?', 'Which comment can you not act on as written?', 'The blocking comment is the one that must be fully closed before merge.'],
    explanation: 'A strong answer spends its effort in proportion: the blocking bug gets a fix and a test, the scope question gets a reason and a ticket, the nit gets one sentence, and the vague comment gets a question. Treating all four the same, whether by fixing everything or defending everything, is the mid-level pattern this exercise is designed to move you past.',
    skills: ['senior-signals'],
  }),
]);

// ---------- Lesson 10: status, handoff, closing the loop ----------

const mergeAndAfter = lesson('merge-and-after', 'Status, Handoff and Closing the Loop', `
## Merged is not done

A merged PR is a change to a repository. The ticket asked for a change to what users can do. Between the two are a deploy, a check that it works where it matters, and telling the people who are waiting. This lesson covers the communication around a ticket and the steps after the merge.

### Status updates

A status update answers three questions, most important first: **Is anything blocked or has the date changed? What is done? What is next?** Lead with the change in plan. "Blocked: waiting for the SMS provider key since Tuesday" should not be the last line of a paragraph about progress.

### Asking for help early

A common team convention is a **time box**: if you have been stuck for some agreed time (often 30 to 60 minutes) and have tried something, ask. The trade-off is real: asking too soon costs someone else's focus, and asking too late costs days. What makes a help request cheap to answer is its content:

1. What you are trying to do.
2. What you expected and what happened instead (the exact error).
3. What you have already tried.
4. The smallest way to reproduce it.

### Handoff and demo notes

When someone else will continue, test or present your work, write down what they cannot get from the diff: where the feature is (URL, flag), how to see it working, what is deliberately not done, and anything surprising. A demo is the same information spoken: show the acceptance criteria passing, in the order the ticket lists them.

### After the merge

1. **Confirm the deploy** actually contains your change.
2. **Verify in production** against the acceptance criteria. Staging evidence does not count for this step: production has different data, including the old rows.
3. **Watch** errors and the relevant metrics for a while (the tools are covered in **Deployment & Operations**).
4. If it is wrong, **undo first** (turn the flag off, or roll back), then investigate.
5. **Close the loop**: comment on the ticket with what shipped and how it was verified, create the follow-up tickets you promised, and tell the person who asked.

### Worked example

Weak update: *"Still working on reschedule, should be done soon."*

Strong update:

    BKG-97 Reschedule a booking
    ETA: Thursday (was Wednesday): a review found a self-conflict bug, now fixed.
    Done: backend merged; conflict rules verified with 5 tests.
    Next: UI dialog (PR open), then production check on Thursday morning.

Line 2 leads with the date change and its reason. Line 3 is evidence, not effort. Line 4 says what will happen and when the loop closes. The reader does not need to ask a single follow-up question.

### Common mistakes

- Reporting activity ("worked on X all day") instead of state ("X is merged; Y is blocked").
- Asking for help with "it doesn't work", with no error and no list of what was tried.
- Closing the ticket at merge time, before anyone has seen it work in production.
- Debugging a broken release in production for an hour while it stays switched on.
- Promising a follow-up in a review thread and never creating the ticket.
`, [
  quiz({
    slug: 'quiz-status-update',
    prompt: 'Which status update is the most useful to a lead reading twenty of them?',
    options: [
      'Worked on the export all day yesterday, made good progress, continuing with it today.',
      'Export: ETA Friday, was Wednesday; large files need streaming. Filters done.',
      'Export is going fine. I hit a few problems, but nothing I cannot handle myself.',
      'Lots of meetings yesterday, so not much to report. Should be done fairly soon.',
    ],
    answer: 1,
    hints: ['Which one leads with a change in the plan and gives its reason?'],
    explanation: 'The second update opens with the date change and its cause, then states what is finished. The others report activity or mood: none says what is done, what is blocked or when the work will land, so the reader has to come and ask.',
  }),
  flashcard({
    slug: 'card-help-request',
    front: 'What four things make a request for help cheap to answer?',
    back: 'What you are trying to do; what you expected and what happened (the exact error); what you have already tried; and the smallest way to reproduce it.',
    explanation: 'With those four, a colleague can often answer in one message. Without them, the first reply is always a question.',
  }),
  flashcard({
    slug: 'card-closing-the-loop',
    front: 'After your PR is merged, what does "closing the loop" on the ticket involve?',
    back: 'Confirm the deploy, verify the acceptance criteria in production, then record on the ticket what shipped and how it was verified, create any promised follow-up tickets, and tell the requester.',
    explanation: 'The ticket is done when the person who asked knows it works, not when the code merged.',
    skills: ['deployment'],
  }),
  stepsEx({
    slug: 'worked-stuck-and-status',
    title: 'Worked example: stuck on day two',
    prompt: 'You are implementing "import contacts from CSV". Follow the decisions through a difficult day.',
    steps: [
      {
        text: 'At 10:00 the parser starts failing on one customer\'s file with `Invalid closing quote at line 4012`. By 10:50 you have tried two parser options and read the library\'s documentation on quoting. The team\'s convention is a 45-minute time box.',
        question: 'What should you do now?',
        options: [
          'Keep trying alone until the end of the day',
          'Ask for help, with the error and what you tried',
          'Switch to a different ticket without telling anyone',
          'Rewrite the CSV parser from scratch yourself',
        ],
        answer: 1,
      },
      {
        text: 'The time box has passed and you have made real attempts, so asking is now cheaper than continuing. Two possible messages:\n\n**A:** "The CSV import doesn\'t work, can someone help?"\n\n**B:** "CSV import: `Invalid closing quote at line 4012` on Acme\'s file. Expected the row to parse; line 4012 has a quote inside a quoted field. Tried both quote-related parser options, same error. Three-line repro file attached. Has anyone handled this format?"',
        question: 'Why is message B more likely to be answered quickly?',
        options: [
          'It is longer, so it looks more serious',
          'It gives the error, attempts and a small repro',
          'It names the customer whose file failed',
          'It is addressed to the whole team at once, not one person',
        ],
        answer: 1,
      },
      {
        text: 'A colleague replies in five minutes: the file doubles its quotes, and there is a known option for that. The fix works, but it has cost half a day, and the estimate was 3 to 5 days with today as day 2. A status update is due.',
        question: 'What should the update lead with?',
        options: [
          'A detailed account of the quoting problem',
          'Whether the date or the range has changed',
          'An apology for the lost morning',
          'The list of files you edited today',
        ],
        answer: 1,
      },
      {
        text: 'The reader\'s first question is always "does this change the plan?". Here it does not, so say so:\n\n> **CON-31 CSV import** Still on track for the 3-to-5-day range (day 2). Done: upload and preview; quoted fields with doubled quotes now parse. Next: saving valid rows. No blockers.\n\nThe quoting problem gets one clause, because it is already solved. Had it not been solved, it would have been the first line, starting with "Blocked:".',
      },
    ],
    hints: ['A time box turns "when should I ask?" into a rule you agreed in advance.'],
    explanation: 'Asking at the time box, with the error, the attempts and a reproduction, converted a possible lost day into a five-minute answer. The status update then leads with the plan (unchanged), states what is finished and what is next, and gives the solved problem a single clause.',
  }),
  parsonsEx({
    slug: 'parsons-after-merge',
    title: 'Order the steps after merge',
    prompt: 'Your feature PR has just been approved and the feature is behind a flag that is off. Arrange the steps in this team\'s order: merge, confirm the deploy, turn the flag on for yourself and verify, check errors, release to everyone, record the result, and tell the requester last.',
    lines: [
      'Merge the PR once the checks are green',
      'Confirm that the production deploy includes your commit',
      'Turn the flag on for your own account and check each acceptance criterion',
      'Look at the error dashboard for new errors from the feature',
      'Turn the flag on for all users',
      'Comment on the ticket with what shipped and how it was verified, then close it',
      'Tell the person who requested the feature that it is live',
    ],
    distractors: ['Close the ticket as soon as the PR is merged'],
    hints: ['Nothing can be verified before it is deployed, and nothing should be released to everyone before it is verified.'],
    explanation: 'Each step depends on the one before: you cannot verify what is not deployed, should not release what is not verified, and should not report what is not released. The distractor closes the ticket at merge, before anyone has seen the feature work, which is the habit this lesson is about breaking.',
    skills: ['deployment'],
  }),
  matchEx({
    slug: 'match-artifacts',
    prompt: 'Match each piece of writing to the question it mainly answers.',
    pairs: [
      ['Status update', 'Has the plan changed, and what is next?'],
      ['Help request', 'What did you try, and what happened?'],
      ['Handoff note', 'What must the next person know to continue?'],
      ['Ticket closing comment', 'What shipped, and how was it verified?'],
      ['Follow-up ticket', 'What was deliberately left for later?'],
    ],
    hints: ['Think about who reads each one: a lead, a helper, a successor, the requester, your future self.'],
    explanation: 'Each artifact has one reader and one question. A status update is about the plan, a help request about the problem, a handoff about continuing, a closing comment about proof, and a follow-up ticket about scope that was consciously left out.',
  }),
  fnEx({
    slug: 'help-decision',
    title: 'Ask now, try first, or keep going?',
    difficulty: 1,
    prompt: 'Export `helpDecision(state, timeBoxMinutes)`. `state` is `{ minutesStuck, attempts, blockingOthers }`. Return:\n\n- `"ask-now"` when `blockingOthers` is true;\n- otherwise, when `minutesStuck` has reached `timeBoxMinutes`: `"ask-now"` if `attempts` is greater than 0, else `"try-first"`;\n- otherwise `"keep-going"`.',
    fn: 'helpDecision',
    starter: S('helpDecision(state, timeBoxMinutes)'),
    solution: `export function helpDecision(state, timeBoxMinutes) {
  if (state.blockingOthers) return 'ask-now';
  if (state.minutesStuck >= timeBoxMinutes) return state.attempts > 0 ? 'ask-now' : 'try-first';
  return 'keep-going';
}`,
    cases: [
      { args: [{ minutesStuck: 50, attempts: 2, blockingOthers: false }, 45], expect: 'ask-now' },
      { args: [{ minutesStuck: 45, attempts: 1, blockingOthers: false }, 45], expect: 'ask-now' },
      { args: [{ minutesStuck: 60, attempts: 0, blockingOthers: false }, 45], expect: 'try-first' },
      { args: [{ minutesStuck: 20, attempts: 3, blockingOthers: false }, 45], expect: 'keep-going' },
      { args: [{ minutesStuck: 5, attempts: 0, blockingOthers: true }, 45], expect: 'ask-now' },
      { args: [{ minutesStuck: 44, attempts: 1, blockingOthers: false }, 45], expect: 'keep-going' },
      { args: [{ minutesStuck: 10, attempts: 0, blockingOthers: false }, 45], expect: 'keep-going' },
      { args: [{ minutesStuck: 90, attempts: 0, blockingOthers: true }, 45], expect: 'ask-now' },
    ],
    hints: ['Check `blockingOthers` first: it overrides the clock.'],
    explanation: 'The time box turns a judgement call into a rule. Two details matter: being a blocker for other people overrides the clock, and reaching the box with no attempt made means you have been staring, not trying, so make one real attempt and then ask. The number of minutes is a team choice.',
  }),
  fnEx({
    slug: 'format-status',
    title: 'Format a status update',
    prompt: 'Export `formatStatus(update)`. `update` is `{ ticket, blocked, done, next, eta }`: `blocked`, `done` and `next` are arrays of strings, and `eta` is an optional string. Return the update as one string of lines joined with `"\\n"`:\n\n1. the `ticket` text;\n2. `"Blocked: ..."` if there are blocked items;\n3. `"ETA: " + eta` if `eta` is a non-blank string;\n4. `"Done: ..."` if there are done items;\n5. `"Next: ..."` if there are next items.\n\nIn each list, trim the items, drop blank ones, and join the rest with `"; "`. A missing list counts as empty. If no line follows the ticket line, add the line `"No change"`.',
    fn: 'formatStatus',
    starter: S('formatStatus(update)'),
    solution: `export function formatStatus(update) {
  const items = (list) => (list ?? []).map((item) => item.trim()).filter((item) => item !== '').join('; ');
  const lines = [update.ticket];
  if (items(update.blocked)) lines.push('Blocked: ' + items(update.blocked));
  if (typeof update.eta === 'string' && update.eta.trim() !== '') lines.push('ETA: ' + update.eta.trim());
  if (items(update.done)) lines.push('Done: ' + items(update.done));
  if (items(update.next)) lines.push('Next: ' + items(update.next));
  if (lines.length === 1) lines.push('No change');
  return lines.join('\\n');
}`,
    cases: [
      { args: [{ ticket: 'BKG-97 Reschedule a booking', blocked: [], done: ['backend merged', ' conflict rules verified '], next: ['UI dialog'], eta: 'Thursday (was Wednesday)' }],
        expect: 'BKG-97 Reschedule a booking\nETA: Thursday (was Wednesday)\nDone: backend merged; conflict rules verified\nNext: UI dialog' },
      { args: [{ ticket: 'CON-31 CSV import', blocked: ['waiting for a sample file from Acme'], done: ['upload and preview'], next: [] }],
        expect: 'CON-31 CSV import\nBlocked: waiting for a sample file from Acme\nDone: upload and preview' },
      { args: [{ ticket: 'ORD-212 Discounts', blocked: ['  '], done: [], next: [], eta: '   ' }], expect: 'ORD-212 Discounts\nNo change' },
      { args: [{ ticket: 'BIL-88 Void reason' }], expect: 'BIL-88 Void reason\nNo change' },
      { args: [{ ticket: 'CON-31 CSV import', blocked: ['waiting for the SMS provider key'], done: ['upload'], next: ['save rows'], eta: '  Friday (was Wednesday) ' }],
        expect: 'CON-31 CSV import\nBlocked: waiting for the SMS provider key\nETA: Friday (was Wednesday)\nDone: upload\nNext: save rows' },
      { args: [{ ticket: 'TSK-61 Priority', blocked: ['review', 'staging is down'], next: ['migration', '', 'sort option'] }], expect: 'TSK-61 Priority\nBlocked: review; staging is down\nNext: migration; sort option' },
    ],
    hints: ['Write one helper that cleans and joins a list, treating `undefined` as empty.', 'Build an array of lines and join it at the end; that makes the "No change" rule a length check.'],
    explanation: 'The fixed order is the point: blockers and date changes come before progress, because they are what the reader may need to act on. Dropping empty sections keeps the update short, and "No change" is still information: it says you looked.',
    skills: ['text-parsing'],
  }),
  pureFnEx({
    slug: 'verify-release',
    title: 'Was every criterion verified in production?',
    prompt: 'Export `verifyRelease(criteriaIds, checks)`. Each check is `{ criterion, env, passed }`. Only checks with `env === "production"` count. Return `{ verified, failed, unchecked }`:\n\n- `failed`: criteria with at least one production check where `passed` is `false`;\n- `unchecked`: criteria with no production check at all;\n- `verified`: `true` only when both lists are empty.\n\nBoth lists are in the order of `criteriaIds`. Do not modify the inputs.',
    fn: 'verifyRelease',
    starter: S('verifyRelease(criteriaIds, checks)'),
    solution: `export function verifyRelease(criteriaIds, checks) {
  const production = checks.filter((check) => check.env === 'production');
  const forId = (id) => production.filter((check) => check.criterion === id);
  const failed = criteriaIds.filter((id) => forId(id).some((check) => check.passed === false));
  const unchecked = criteriaIds.filter((id) => forId(id).length === 0);
  return { verified: failed.length === 0 && unchecked.length === 0, failed, unchecked };
}`,
    cases: [
      { args: [['AC1', 'AC2'], [{ criterion: 'AC1', env: 'production', passed: true }, { criterion: 'AC2', env: 'production', passed: true }]], expect: { verified: true, failed: [], unchecked: [] } },
      { args: [['AC1', 'AC2', 'AC3'], [{ criterion: 'AC1', env: 'staging', passed: true }, { criterion: 'AC2', env: 'production', passed: true }, { criterion: 'AC3', env: 'staging', passed: false }]], expect: { verified: false, failed: [], unchecked: ['AC1', 'AC3'] } },
      { args: [['AC2', 'AC1'], [{ criterion: 'AC1', env: 'production', passed: true }, { criterion: 'AC1', env: 'production', passed: false }, { criterion: 'AC2', env: 'production', passed: false }]], expect: { verified: false, failed: ['AC2', 'AC1'], unchecked: [] } },
      { args: [['AC1'], []], expect: { verified: false, failed: [], unchecked: ['AC1'] } },
      { args: [['AC1', 'AC2'], [{ criterion: 'AC1', env: 'production', passed: false }, { criterion: 'AC1', env: 'production', passed: true }, { criterion: 'AC2', env: 'staging', passed: false }, { criterion: 'AC2', env: 'production', passed: true }]], expect: { verified: false, failed: ['AC1'], unchecked: [] } },
      { args: [[], [{ criterion: 'AC9', env: 'production', passed: false }]], expect: { verified: true, failed: [], unchecked: [] } },
    ],
    hints: ['Filter the checks down to production once, before looking at any criterion.', 'One failed production check makes the criterion failed, even if another check for it passed.'],
    explanation: 'Staging checks are ignored on purpose: production holds the old rows, the real configuration and the real traffic that staging lacks. A criterion with mixed results counts as failed, because "it worked once" is not verification. An empty `unchecked` list is what entitles you to write "verified in production" on the ticket.',
    skills: ['deployment', 'testing'],
  }),
  await spotFix({
    slug: 'spot-staging-counts',
    title: 'The release report says "verified" too early',
    prompt: 'A script reports whether every acceptance criterion was verified **in production**. Yesterday it printed `verified` for a release that had only ever been checked on staging, and the ticket was closed before a production-only bug was found. Click the line that causes it.',
    code: `function isVerified(criteriaIds, checks) {
  for (var i = 0; i < criteriaIds.length; i++) {
    var seen = false;
    for (var j = 0; j < checks.length; j++) {
      var check = checks[j];
      if (check.criterion !== criteriaIds[i]) continue;
      if (!check.passed) return false;
      seen = true;
    }
    if (!seen) return false;
  }
  return true;
}`,
    fixed: `function isVerified(criteriaIds, checks) {
  for (var i = 0; i < criteriaIds.length; i++) {
    var seen = false;
    for (var j = 0; j < checks.length; j++) {
      var check = checks[j];
      if (check.criterion !== criteriaIds[i] || check.env !== 'production') continue;
      if (!check.passed) return false;
      seen = true;
    }
    if (!seen) return false;
  }
  return true;
}`,
    check: {
      driver: `const report = (label, checks) => console.log(label, isVerified(['AC1', 'AC2'], checks) ? 'verified' : 'not verified');
report('staging only', [{ criterion: 'AC1', env: 'staging', passed: true }, { criterion: 'AC2', env: 'staging', passed: true }]);
report('production', [{ criterion: 'AC1', env: 'production', passed: true }, { criterion: 'AC2', env: 'production', passed: true }]);
report('one missing', [{ criterion: 'AC1', env: 'production', passed: true }]);`,
      buggy: 'staging only verified\nproduction verified\none missing not verified',
      fixed: 'staging only not verified\nproduction verified\none missing not verified',
    },
    hints: ['Which line decides whether a check counts for a criterion?', 'The function never looks at one of the fields of a check.'],
    explanation: 'The filter matches a check to its criterion but never looks at `env`, so a staging check counts as production evidence. The symptom appears at the final `return true`, but the cause is the line that decides which checks count. After the fix a release checked only on staging reports "not verified", which is the truth.',
    skills: ['debugging', 'deployment'],
  }),
  fnEx({
    slug: 'close-blockers',
    title: 'Can the ticket be closed?',
    prompt: 'Export `closeBlockers(ticket)`. `ticket` is `{ merged, deployed, criteria, followUps }`: `criteria` is a list of `{ id, verified }`, and `followUps` is a list of `{ text, ticket }` for things promised during review. Return the reasons the ticket cannot be closed yet, in this order:\n\n- `"not merged"` when `merged` is false;\n- `"not deployed"` when `deployed` is false;\n- `"unverified: " + ids` listing the ids of criteria whose `verified` is not `true`, joined with `", "`;\n- `"follow-up without ticket: " + count` when some follow-ups have a `ticket` that is missing or blank (count them).\n\nReturn `[]` when the ticket can be closed.',
    fn: 'closeBlockers',
    starter: S('closeBlockers(ticket)'),
    solution: `export function closeBlockers(ticket) {
  const reasons = [];
  if (!ticket.merged) reasons.push('not merged');
  if (!ticket.deployed) reasons.push('not deployed');
  const unverified = ticket.criteria.filter((criterion) => criterion.verified !== true).map((criterion) => criterion.id);
  if (unverified.length) reasons.push('unverified: ' + unverified.join(', '));
  const loose = ticket.followUps.filter((item) => typeof item.ticket !== 'string' || item.ticket.trim() === '').length;
  if (loose) reasons.push('follow-up without ticket: ' + loose);
  return reasons;
}`,
    cases: [
      { args: [{ merged: true, deployed: true, criteria: [{ id: 'AC1', verified: true }, { id: 'AC2', verified: true }], followUps: [{ text: '12-hour clock', ticket: 'BKG-142' }] }], expect: [] },
      { args: [{ merged: true, deployed: false, criteria: [{ id: 'AC1', verified: false }, { id: 'AC2', verified: true }, { id: 'AC3' }], followUps: [] }], expect: ['not deployed', 'unverified: AC1, AC3'] },
      { args: [{ merged: false, deployed: false, criteria: [], followUps: [{ text: 'streaming export' }, { text: 'pdf', ticket: '  ' }, { text: 'limits', ticket: 'ORD-300' }] }], expect: ['not merged', 'not deployed', 'follow-up without ticket: 2'] },
      { args: [{ merged: true, deployed: true, criteria: [{ id: 'AC1', verified: 'yes' }], followUps: [] }], expect: ['unverified: AC1'] },
      { args: [{ merged: true, deployed: true, criteria: [], followUps: [] }], expect: [] },
    ],
    hints: ['Build the list of reasons with one `if` per rule, in the order given.', 'Only the boolean `true` counts as verified; a missing field or any other value does not.'],
    explanation: 'The function is a definition of done for the ticket rather than for the code: merged and deployed are necessary, every criterion needs positive evidence, and promises made in review must exist as tickets. Requiring exactly `true` means "probably fine" and "not checked yet" both keep the ticket open.',
    skills: ['deployment'],
  }),
  fillEx({
    slug: 'fill-after-merge',
    mode: 'text',
    prompt: 'Fill in the blanks.',
    template: 'A status update should lead with anything that is ___ or any change to the date. After merging, verify the acceptance criteria in ___, not only in staging. If the release is broken, ___ first and investigate afterwards.',
    blanks: [['blocked', 'blocking'], ['production', 'prod'], ['undo', 'undo it', 'roll back', 'roll it back', 'rollback', 'revert', 'revert it', 'turn the flag off', 'turn off the flag', 'turn it off', 'switch it off', 'disable', 'disable it']],
    hints: ['The last blank is about stopping the damage before understanding it.'],
    explanation: 'Blockers and date changes are what readers may need to act on, so they come first. Production differs from staging in data and configuration, so it is where verification counts. And restoring the working state first limits the damage while you look for the cause.',
  }),
  quiz({
    slug: 'quiz-prod-check-fails',
    difficulty: 2,
    prompt: 'You turned on your feature flag for all users ten minutes ago. Your production check now shows that invoices created before 2023 display a balance of `NaN`. What do you do first?',
    options: [
      'Start debugging in production to find which old invoices are affected',
      'Turn the flag off, then investigate with the evidence you have',
      'Post in the team channel and wait for someone to tell you what to do',
      'Open a follow-up ticket for the old invoices and close the original',
    ],
    answer: 1,
    hints: ['Users are seeing wrong numbers right now. What stops that fastest?'],
    explanation: 'Undo first: the flag is the rollback plan, and turning it off stops users from seeing wrong balances while you work out the cause calmly. Debugging with the feature live extends the harm, waiting does the same, and closing the ticket would declare done a feature that fails one of its own criteria.',
    skills: ['deployment'],
  }),
  writtenEx({
    slug: 'write-handoff-note',
    title: 'Write a handoff note',
    difficulty: 2,
    prompt: 'You are going on leave tomorrow. Your ticket **"Partial payments on invoices"** is in this state: `balanceDue` and `recordPayment` are merged behind the flag `partial-payments` (off in production, on in staging); the payment form PR is open with one unanswered review comment about a negative amount being accepted; the part-paid label is not started; old invoices marked paid by the "Mark as paid" button have no `paidCents`, and you handled that in `balanceDue`. A colleague takes over.\n\nWrite the handoff note (under 150 words).',
    starter: 'State:\n\nHow to see it:\n\nNext steps:\n\nWatch out for:\n',
    solution: 'State: balanceDue and recordPayment are merged behind the flag partial-payments (on in staging, off in production). The payment form is in an open PR. The part-paid label is not started.\n\nHow to see it: in staging, open a sent invoice and use the payment form from the open PR\'s preview build; the balance updates after each payment.\n\nNext steps: (1) The form PR has one unanswered review comment: a negative amount is accepted. It is a real bug; the function should reject it and needs a test. (2) Build the part-paid label (criterion 6 on the ticket). (3) After both merge: verify each criterion in production with the flag on for your account, then enable it for everyone.\n\nWatch out for: invoices closed with the old "Mark as paid" button have no paidCents. balanceDue returns 0 for them because of the status check; do not remove that check.',
    rubric: [
      { id: 'state', label: 'States what is merged, what is in review and what is not started, without the reader needing to open the tracker.' },
      { id: 'where', label: 'Names the flag and its state in each environment, and how to see the feature working.' },
      { id: 'open-comment', label: 'Mentions the unanswered review comment and what it is about.' },
      { id: 'next-steps', label: 'Lists the remaining steps in order, including production verification before enabling the flag for everyone.' },
      { id: 'gotcha', label: 'Records the legacy "marked paid without paidCents" case and how it is handled.' },
    ],
    hints: ['What would you have to rediscover if you were handed this ticket cold?', 'The surprising fact about old data is the most valuable sentence in the note.'],
    explanation: 'A handoff note is a list of what the diff and the tracker do not say: the true state, where to look, what is waiting on someone, and the one piece of hard-won knowledge about old data. That last item is what saves the next person from reintroducing a bug you already fixed.',
  }),
]);

export default module_(M, 'Review, Merge and After', [receivingReview, mergeAndAfter]);
