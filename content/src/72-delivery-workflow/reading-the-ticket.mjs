import { lesson, module_, codeEx, fnEx, quiz, flashcard, fillEx, spotEx, matchEx, stepsEx, writtenEx } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';
import { t, ref, S, has, text } from './_local.mjs';

const M = 'reading-the-ticket';

// ---------- Lesson 1: from a vague ticket to the real ask ----------

const decodeTheAsk = lesson('decode-the-ask', 'From a Vague Ticket to the Real Ask', `
## A ticket is a compressed conversation

A ticket is what was left after a longer conversation you did not attend. Somebody had a problem, somebody proposed a fix, and one line made it into the tracker: *"Add export to the orders page."* Your first job is not to code. It is to decompress the ticket back into four things:

- **Who** has the problem (a role, not "the user").
- **The problem** they have today.
- **The outcome** that would make it go away.
- **How we will know** it worked (the acceptance criteria, covered in the next lesson).

A common shorthand for the first three is the **user story**: *As a* (who), *I want* (capability), *so that* (outcome). The "so that" clause is the important one, because it is what lets you judge a design.

### Restate before you build

Write the ticket back in your own words and post it on the ticket. If your restatement is wrong, someone corrects it in minutes instead of in code review.

### Worked example

Ticket: *"Add export to the orders page."*

1. **Who?** The description mentions the finance team, so: finance staff, not shoppers.
2. **Problem?** They copy rows by hand into a spreadsheet every month end.
3. **Outcome?** A file they can open in their spreadsheet with the orders they are looking at.
4. **Restatement:** "Finance staff can download the currently filtered orders as a CSV, so month-end reconciliation stops being copy and paste."

The restatement already raises questions: *filtered* orders or all of them? Which columns?

### Which questions to ask

Not every question deserves a round trip. Sort them:

| Kind | Test | What to do |
|---|---|---|
| **Blocking** | Different answers lead to different code, and guessing wrong is expensive to undo | Ask now, with a proposed default |
| **Findable** | The codebase, the design file or an old ticket answers it | Look it up yourself |
| **Yours to decide** | Any reasonable answer works and it is cheap to change | Decide, and note the assumption |

A good blocking question proposes a default: *"Should the export respect the current filters? I will assume yes unless I hear otherwise by tomorrow."* The asker can reply with one word, and you are not stuck if they are slow.

### Common mistakes

- Starting to code against the title alone. The title is a label, not a specification.
- Asking ten questions at once, most of which you could have answered by reading the code. The two that matter get lost.
- Asking open questions ("how should export work?") instead of offering a concrete default to accept or reject.
- Treating a proposed solution ("add a retry button") as the requirement without asking what problem it solves.
`, [
  quiz({
    slug: 'quiz-blocking-question',
    prompt: 'Ticket: "Let customers cancel a booking from their account page." Which question is **blocking**, meaning you should ask it before writing code?',
    options: [
      'Should the cancel button be red or grey?',
      'Can a booking be cancelled after it has started?',
      'Which file renders the account page at the moment?',
      'Should the handler be named `cancelBooking` or `cancel`?',
    ],
    answer: 1,
    hints: ['Which answer would change the rules the code enforces, and be awkward to undo once customers rely on it?'],
    explanation: 'Whether a started booking can be cancelled changes the business rule and probably the refund logic. The colour is a cheap default you can pick from the design system, the file is findable by reading the code, and the function name is yours to decide.',
    skills: ['edge-cases'],
  }),
  flashcard({
    slug: 'card-user-story',
    front: 'What are the three clauses of the common user-story template, and which one lets you judge a design?',
    back: '*As a* (role), *I want* (capability), *so that* (outcome). The "so that" clause states the outcome, which is what a design is judged against.',
    explanation: 'Two designs can both satisfy "I want an export button". Only the outcome tells you which one actually removes the problem.',
  }),
  stepsEx({
    slug: 'worked-restate-cancel',
    title: 'Worked example: restating a vague ticket',
    prompt: 'A ticket says only: "Customers should be able to cancel bookings." Grade two restatements, then sort the questions it raises.',
    steps: [
      {
        text: 'The ticket body adds one sentence: *"Support gets about 40 emails a week asking to cancel."* A teammate restates it as: **"Add a cancel button."**',
        question: 'What is the main weakness of that restatement?',
        options: [
          'It is too short to post on a ticket',
          'It repeats a solution and drops who and why',
          'It does not name the component that needs changing',
          'It should have been written as a question',
        ],
        answer: 1,
      },
      {
        text: '"Add a cancel button" names a solution. It loses **who** (customers), the **problem** (they must email support) and the **outcome** (fewer support emails). A stronger restatement: *"A customer can cancel their own upcoming booking from the account page without contacting support, so cancellation emails to support stop."*',
        question: 'The stronger restatement says "upcoming". Why is that word useful even if it turns out to be wrong?',
        options: [
          'It makes the sentence sound more precise',
          'It exposes an assumption someone can correct now',
          'It tells the reviewer which file to open',
          'It removes the need for acceptance criteria',
        ],
        answer: 1,
      },
      {
        text: 'Writing "upcoming" turns a hidden assumption into a visible one. If product wants past bookings to be cancellable too, they will say so on the ticket today. Now three questions come up: (a) Is there a cut-off, such as 24 hours before? (b) Does the bookings table already have a status column? (c) Should the confirmation say "Cancel" or "Yes, cancel"?',
        question: 'Which of the three is the blocking question?',
        options: ['(a) the cut-off', '(b) the status column', '(c) the button wording', 'All three equally'],
        answer: 0,
      },
      {
        text: '(a) changes the rule the code enforces and affects refunds, so ask it now with a default: *"I will assume cancellation is allowed until the start time, with no cut-off, unless you tell me otherwise."* (b) is findable: read the schema. (c) is yours to decide: follow the wording the app already uses and mention it in the PR.',
      },
    ],
    hints: ['A restatement should survive the question "why are we doing this?"'],
    explanation: 'A restatement keeps who, problem and outcome, and it makes assumptions visible so they can be corrected cheaply. Of the questions it raises, only the one whose answer changes the code and is costly to reverse goes to a person.',
    skills: ['edge-cases'],
  }),
  matchEx({
    slug: 'match-question-kinds',
    prompt: 'Ticket: "Add CSV export to the orders page." Match each question to what you should do with it.',
    pairs: [
      ['Should refunded orders be included in the export?', 'Ask now and propose a default'],
      ['Which helper does the app already use to format money?', 'Read the code to find out'],
      ['Should the file be named `orders.csv` or `orders-export.csv`?', 'Decide and note it in the PR'],
      ['Will finance later want a PDF version as well?', 'Leave it out of this ticket'],
    ],
    hints: ['Only one of these changes what the code must do today and is awkward to change after finance starts using it.'],
    explanation: 'Refund handling changes the totals finance sees, so it is blocking. The money helper is in the codebase. The file name is a cheap, reversible choice. A possible PDF is future scope: it does not change today\'s code, and building for it now would be guessing.',
  }),
  fillEx({
    slug: 'fill-user-story',
    mode: 'text',
    prompt: 'Complete the user-story template for the export ticket.',
    template: '___ a finance clerk, I ___ to download the filtered orders as a CSV, so ___ month-end reconciliation is no longer copy and paste.',
    blanks: [['As'], ['want', 'need', 'would like'], ['that']],
    hints: ['The template has three fixed openers: one for the role, one for the capability, one for the outcome.'],
    explanation: 'As a (role), I want (capability), so that (outcome). The role stops you designing for the wrong person, and the outcome is the test of whether the capability was the right one.',
  }),
  spotEx({
    slug: 'spot-noise-question',
    format: 'pr-review',
    title: 'One question should not have been asked',
    prompt: 'A developer posted these five questions on the ticket "Add CSV export to the orders page". The product owner answered four and replied to one with "you can see that in the repo". Click the question that the developer should have answered by reading the code.',
    code: text(
      '1. Should the export respect the filters that are currently applied? (I will assume yes.)',
      '2. Should refunded orders be included? (I will assume yes, with a status column.)',
      '3. Does the orders list endpoint already support a `status` filter?',
      '4. Is there a row limit finance needs, or can the first version cap at 10,000 rows?',
      '5. Should amounts be exported in cents or as decimal currency? (I will assume decimal.)',
    ),
    bugLines: [3],
    hints: ['Four of the questions are about what the business wants. One is about what the code currently does.'],
    explanation: 'Whether the endpoint supports a status filter is a fact about the codebase. Nobody in product can answer it faster than a search can. The other four are product decisions, and each one arrives with a default the owner can simply approve.',
    skills: ['code-reading'],
  }),
  fnEx({
    slug: 'missing-ticket-parts',
    title: 'Which parts of the ticket are missing?',
    difficulty: 1,
    prompt: 'Export `missingTicketParts(ticket)`. A ticket is `{ who, problem, outcome, criteria }`. Return the names of the parts that are missing, in that order. `who`, `problem` and `outcome` are missing when they are not strings or are blank after trimming. `criteria` is missing when it is not an array or contains no non-blank string.',
    fn: 'missingTicketParts',
    starter: S('missingTicketParts(ticket)'),
    solution: `export function missingTicketParts(ticket) {
  const filled = (value) => typeof value === 'string' && value.trim() !== '';
  const missing = ['who', 'problem', 'outcome'].filter((key) => !filled(ticket[key]));
  if (!Array.isArray(ticket.criteria) || !ticket.criteria.some(filled)) missing.push('criteria');
  return missing;
}`,
    cases: [
      { args: [{ who: 'finance clerk', problem: 'copies rows by hand', outcome: 'downloads a CSV', criteria: ['respects filters'] }], expect: [] },
      { args: [{ who: 'finance clerk', problem: '   ', outcome: 'downloads a CSV', criteria: [] }], expect: ['problem', 'criteria'] },
      { args: [{ problem: 'slow page' }], expect: ['who', 'outcome', 'criteria'] },
      { args: [{ who: 'admin', problem: 'p', outcome: 'o', criteria: ['  ', ''] }], expect: ['criteria'] },
      { args: [{ who: 7, problem: 'p', outcome: null, criteria: 'works' }], expect: ['who', 'outcome', 'criteria'] },
    ],
    hints: ['Write one helper that says whether a value is a non-blank string, and reuse it for the criteria entries.'],
    explanation: 'The function is the checklist from the lesson as code: who, problem, outcome, criteria. Whitespace-only text and an empty criteria list count as missing, because a field that exists but says nothing does not help the person picking up the ticket.',
    skills: ['crud-validation'],
  }),
  pureFnEx({
    slug: 'triage-questions',
    title: 'Sort questions into ask, look up, or assume',
    prompt: 'Export `triageQuestions(questions)`. Each question is `{ id, findable, changesTheCode, cheapToReverse }` (booleans). Apply the lesson\'s rules in this order: a `findable` question goes to `"look-it-up"`; otherwise a question that `changesTheCode` and is **not** `cheapToReverse` goes to `"ask-now"`; everything else goes to `"assume-and-note"`. Return `{ "ask-now": [...], "look-it-up": [...], "assume-and-note": [...] }` with ids in input order. All three keys are always present. Do not modify the input.',
    fn: 'triageQuestions',
    starter: S('triageQuestions(questions)'),
    solution: `export function triageQuestions(questions) {
  const out = { 'ask-now': [], 'look-it-up': [], 'assume-and-note': [] };
  for (const q of questions) {
    const bucket = q.findable ? 'look-it-up' : q.changesTheCode && !q.cheapToReverse ? 'ask-now' : 'assume-and-note';
    out[bucket].push(q.id);
  }
  return out;
}`,
    cases: [
      { args: [[
        { id: 'refunds', findable: false, changesTheCode: true, cheapToReverse: false },
        { id: 'money-helper', findable: true, changesTheCode: true, cheapToReverse: false },
        { id: 'file-name', findable: false, changesTheCode: true, cheapToReverse: true },
        { id: 'pdf-later', findable: false, changesTheCode: false, cheapToReverse: false },
      ]], expect: { 'ask-now': ['refunds'], 'look-it-up': ['money-helper'], 'assume-and-note': ['file-name', 'pdf-later'] } },
      { args: [[]], expect: { 'ask-now': [], 'look-it-up': [], 'assume-and-note': [] } },
      { args: [[
        { id: 'b', findable: false, changesTheCode: true, cheapToReverse: false },
        { id: 'a', findable: false, changesTheCode: true, cheapToReverse: false },
      ]], expect: { 'ask-now': ['b', 'a'], 'look-it-up': [], 'assume-and-note': [] } },
      { args: [[{ id: 'x', findable: true, changesTheCode: false, cheapToReverse: true }]], expect: { 'ask-now': [], 'look-it-up': ['x'], 'assume-and-note': [] } },
    ],
    hints: ['Create the result object with all three empty arrays first, then push each id into exactly one of them.', 'Check `findable` before anything else: a question you can answer yourself is never worth a round trip, however important it is.'],
    explanation: 'The order of the checks is the point. A findable question never reaches a person, however important. Among the rest, only questions that change the code and are costly to reverse justify interrupting someone. The remainder become written assumptions.',
    skills: ['data-transformation'],
  }),
  quiz({
    slug: 'quiz-ask-with-default',
    prompt: 'You need to know whether the export should respect the current filters. Which message is most likely to get you unblocked quickly?',
    options: [
      'How should the export work? Let me know your thoughts when you have a moment.',
      'Export: I will follow the active filters unless you object by Thursday.',
      'Is it filters or everything? Also columns, limits, naming, formats and encoding?',
      'I am blocked on the export ticket until someone explains the requirements to me.',
    ],
    answer: 1,
    hints: ['Which message can be answered with a single word, and still lets you make progress if nobody answers?'],
    explanation: 'A proposed default with a deadline needs only a yes, and silence still lets you proceed on a stated assumption. The open question pushes the design work onto the reader, the bundled list buries the one question that matters, and "I am blocked" asks nothing answerable.',
  }),
  quiz({
    slug: 'quiz-solution-shaped-ticket',
    difficulty: 2,
    prompt: 'A ticket reads: "Add a Retry button to the payment failed screen." There is no description. What is the most useful first step?',
    options: [
      'Build the button exactly as described, since the ticket is unambiguous about it',
      'Ask what happens today when a payment fails and what the customer does next',
      'Reject the ticket and ask the author to rewrite it in user-story format first',
      'Estimate it as a one-hour task and move it straight into the current sprint',
    ],
    answer: 1,
    hints: ['The ticket names a solution. What is not written down?'],
    explanation: 'The ticket is a solution without a problem. Asking what happens today may reveal that the real issue is, for example, customers being charged twice when they resubmit, which a plain retry button would make worse. Demanding a rewrite is slower than one question, and building or estimating first risks solving the wrong thing.',
  }),
  writtenEx({
    slug: 'write-clarifying-questions',
    title: 'Three questions for a one-line ticket',
    difficulty: 2,
    prompt: 'Ticket: **"Admins should be able to merge duplicate customers."** No description. The app has customers with orders, addresses and notes.\n\nWrite (1) a one-sentence restatement with who, problem and outcome, and (2) the three clarifying questions you would post, each with a proposed default. Then list one question you would deliberately *not* ask, and say why.',
    starter: 'Restatement:\n\nQuestion 1 (default):\nQuestion 2 (default):\nQuestion 3 (default):\n\nNot asking:\n',
    solution: 'Restatement: An admin can merge two customer records that are the same person into one, so order history and contact details are no longer split across duplicates.\n\nQuestion 1: When the two records disagree on a field such as email, which one wins? Default: the record the admin picks as the "primary" keeps its fields; the other record\'s values are discarded except where the primary is empty.\nQuestion 2: What happens to the merged-away record: deleted, or kept and marked as merged? Default: kept with a "merged into" pointer, so the merge can be audited and undone.\nQuestion 3: Do orders, addresses and notes all move to the primary? Default: yes, all three, with duplicate addresses collapsed.\n\nNot asking: "Which table stores addresses?" That is findable in the schema in a minute, so asking would only add noise.\n\nOther good blocking questions: whether a merge can be undone, and whether customers with open orders or active subscriptions can be merged.',
    rubric: [
      { id: 'restatement', label: 'The restatement names who (admin), the problem (data split across duplicates) and the outcome, rather than repeating "merge customers".' },
      { id: 'blocking', label: 'Each of the three questions changes what the code must do (conflict rule, fate of the losing record, related data, undo, or open orders).' },
      { id: 'defaults', label: 'Every question includes a concrete proposed default that could be approved with one word.' },
      { id: 'not-asked', label: 'Names a question left unasked because it is findable in the code or cheap to decide, with that reason.' },
    ],
    hints: ['Merging is destructive. What is lost, and can it come back?', 'For each question, check: would two different answers produce two different implementations?'],
    explanation: 'Merge features hide their hard parts: conflicting fields, related rows and reversibility. Good questions go straight to those and offer defaults, so the product owner is choosing rather than designing. Leaving out findable questions is part of the skill.',
    skills: ['edge-cases'],
  }),
]);

// ---------- Lesson 2: acceptance criteria and unstated edge cases ----------

const acceptanceCriteria = lesson('acceptance-criteria', 'Acceptance Criteria and the Edge Cases Nobody Wrote Down', `
## "Done" has to be checkable

**Acceptance criteria** are the short list of statements that must be true for the ticket to be done. A good criterion is **observable** (someone can see it happen) and **testable** (it has a definite pass or fail). "The export is fast and intuitive" is neither. "Exporting 10,000 orders finishes within 5 seconds" is both.

A common format is **Given / When / Then**:

    Given a project with no open invoices
    When its owner archives it
    Then it disappears from the default project list
    And it appears when "Show archived" is ticked

*Given* sets up state, *When* is one action, *Then* is what can be observed afterwards. The format is a convention, not a law; a plain bulleted list of checkable statements is just as valid. What matters is that each line could become a test.

### The edge cases product did not specify

Tickets describe the happy path. For CRUD features, five families of questions are missing so often that it is worth running them as a checklist:

| Family | Typical question |
|---|---|
| **Empty states** | What does the screen show with zero items? With one? |
| **Permissions** | Who may do this? What does everyone else see? |
| **Concurrency** | What if two people do it at once, or the record changed since it was loaded? |
| **Existing data** | Do old rows have the new field? What do they show? |
| **Undo** | Can it be reversed? For how long? What about things that depended on it? |

### Worked example: criteria as a predicate

Ticket: *"Owners can archive a project."* After the checklist, the criteria become:

1. Only the project owner or an admin can archive (permissions).
2. Archiving an already archived project is refused (concurrency: two tabs).
3. A project with open invoices cannot be archived (undo: invoices would be orphaned).
4. Projects created before this feature have no \`invoices\` field and count as having none (existing data).

Each line maps directly onto code:

~~~js
function canArchiveProject(project, user) {
  if (user.id !== project.ownerId && user.role !== 'admin') return { ok: false, reason: 'forbidden' };
  if (project.archivedAt) return { ok: false, reason: 'already-archived' };
  const open = (project.invoices ?? []).filter((i) => i.status === 'draft' || i.status === 'sent');
  if (open.length) return { ok: false, reason: 'open-invoices', count: open.length };
  return { ok: true };
}
~~~

Line 2 is criterion 1, and it comes first so that a stranger learns nothing about the project's state. Line 3 is criterion 2. Line 4 handles criterion 4 with \`?? []\`, and line 5 is criterion 3. If you cannot write a criterion as a check like this, it is not testable yet.

### Common mistakes

- Criteria that describe the implementation ("add an \`archived_at\` column") instead of observable behaviour.
- One giant criterion joined with "and". Split it, so each part can pass or fail on its own.
- Inventing answers to the edge cases silently. Propose them on the ticket; they are product decisions.
- Skipping "existing data". The feature works on your fresh test rows and breaks on the ten thousand old ones.
`, [
  quiz({
    slug: 'quiz-testable-criterion',
    prompt: 'Which of these is a testable acceptance criterion for "Add search to the customers page"?',
    options: [
      'Search should feel responsive and return relevant customers',
      'Searching "ann" lists customers whose name contains "ann", ignoring case',
      'Use a `LIKE` query with an index on the `name` column for speed',
      'The search experience should match what users generally expect',
    ],
    answer: 1,
    hints: ['Which one could you turn into a test with a definite pass or fail?'],
    explanation: 'Only the second statement names an input and an observable result. "Responsive", "relevant" and "what users expect" have no pass or fail, and the `LIKE` line describes an implementation rather than behaviour.',
    skills: ['testing'],
  }),
  flashcard({
    slug: 'card-given-when-then',
    front: 'In a Given / When / Then criterion, what does each part hold?',
    back: '**Given**: the starting state. **When**: one action. **Then**: what can be observed afterwards. "And" continues the part before it.',
    explanation: 'The shape maps onto a test: arrange, act, assert. If a "When" needs two actions, it is probably two criteria.',
    skills: ['testing'],
  }),
  flashcard({
    slug: 'card-edge-families',
    front: 'Name the five families of edge cases that CRUD tickets most often leave out.',
    back: 'Empty states, permissions, concurrency, existing data, and undo.',
    explanation: 'Running the five as a checklist takes a couple of minutes and regularly finds a question that would otherwise surface in review or in production.',
    skills: ['edge-cases'],
  }),
  fillEx({
    slug: 'fill-gwt',
    mode: 'text',
    prompt: 'Complete the criterion for "members can leave a team".',
    template: '___ a team with exactly one admin\n___ that admin tries to leave the team\n___ the request is refused with "A team needs at least one admin"',
    blanks: [['Given'], ['When'], ['Then']],
    hints: ['State, then action, then observable result.'],
    explanation: 'Given sets up the state (one admin), When is the single action (leaving), Then is the observable outcome (a refusal with a specific message). This criterion came from the "undo" family: what depends on the thing being removed?',
  }),
  matchEx({
    slug: 'match-edge-families',
    prompt: 'Ticket: "Users can add tags to a task." Match each unstated question to its edge-case family.',
    pairs: [
      ['What does the tag filter show before any tag exists?', 'Empty states'],
      ['Can a viewer with read-only access add a tag?', 'Permissions'],
      ['Two people rename the same tag at the same moment. Who wins?', 'Concurrency'],
      ['Tasks created last year have no `tags` field. What do they show?', 'Existing data'],
      ['If a tag is deleted, what happens to tasks that carry it?', 'Undo'],
    ],
    hints: ['Look for the trigger word in each question: "before any", "can a viewer", "same moment", "last year", "deleted".'],
    explanation: 'Each family has a recognisable trigger: nothing there yet, who is allowed, simultaneous actions, rows older than the feature, and removal or reversal. The ticket mentioned none of them, and each one changes the code.',
    skills: ['edge-cases'],
  }),
  stepsEx({
    slug: 'worked-criteria-bulk-archive',
    title: 'Worked example: extracting criteria',
    prompt: 'Ticket: "Add bulk archive to the task list so managers can clean up finished sprints." Turn it into acceptance criteria, grading a weak draft on the way.',
    steps: [
      {
        text: 'A first draft of the criteria:\n\n1. Bulk archive works correctly.\n2. Add checkboxes and an Archive button using the existing `BulkBar` component.\n3. Archived tasks disappear from the list.',
        question: 'Which line is already a usable acceptance criterion?',
        options: ['Line 1', 'Line 2', 'Line 3', 'None of them'],
        answer: 2,
      },
      {
        text: 'Line 3 is observable and has a pass or fail. Line 1 restates the title ("works correctly" cannot fail), and line 2 is an implementation note. Rewrite line 1 as behaviour: *"When a manager selects 3 tasks and clicks Archive, exactly those 3 tasks are archived."* Now run the edge-case checklist, starting with **permissions**.',
        question: 'The ticket says "managers". What criterion does the permissions family add?',
        options: [
          'Managers see a confirmation dialog before archiving',
          'A member who is not a manager cannot bulk archive',
          'Archived tasks are stored with a timestamp column',
          'The Archive button is disabled when nothing is selected',
        ],
        answer: 1,
      },
      {
        text: 'Permissions always has two halves: who can, and what happens for everyone else. So: *"A non-manager does not see the Archive action, and the endpoint refuses them."* Next family: **concurrency**. Suppose the manager selected 3 tasks, and meanwhile a teammate deleted one of them.',
        question: 'Which criterion handles that case in a way a user can observe?',
        options: [
          'The request fails and nothing is archived, with no message',
          'The other 2 are archived and the result reports 1 skipped',
          'The deleted task is silently recreated and then archived',
          'The page reloads automatically before every bulk action',
        ],
        answer: 1,
      },
      {
        text: 'Either "all or nothing with a clear error" or "archive the rest and report what was skipped" is defensible. What is not acceptable is leaving it unspecified. This is a product decision, so propose one on the ticket. Final list:\n\n1. Selecting N tasks and clicking Archive archives exactly those N.\n2. Archived tasks leave the default list and appear under "Archived".\n3. Non-managers do not see the action and the endpoint refuses them.\n4. Tasks that no longer exist are skipped and reported ("2 archived, 1 skipped").\n5. With nothing selected, the Archive action is disabled (empty state).\n6. An archived task can be restored from the Archived view (undo).',
      },
    ],
    hints: ['A usable criterion names something you could watch happen.'],
    explanation: 'The weak draft mixed a restated title, an implementation note and one real criterion. Rewriting for observable behaviour and then walking the five families produced six checkable statements, three of which the ticket never mentioned.',
    skills: ['edge-cases'],
  }),
  spotEx({
    slug: 'spot-untestable-criterion',
    format: 'pr-review',
    title: 'One criterion cannot fail',
    prompt: 'These are the acceptance criteria on the ticket "Customers can save a delivery address". A tester says one of them cannot be checked, because no outcome would count as failing it. Click that line.',
    code: text(
      '1. A saved address appears in the address list on the next page load.',
      '2. Saving with an empty postcode shows "Postcode is required" and saves nothing.',
      '3. The address form is clean, modern and easy to use.',
      '4. A customer cannot see or edit another customer\'s addresses.',
      '5. Customers with no saved address see "No addresses yet" and an Add button.',
    ),
    bugLines: [3],
    hints: ['For each line, ask: what exactly would I observe if this were broken?'],
    explanation: '"Clean, modern and easy to use" has no observable pass or fail, so it cannot be accepted or rejected. It should be replaced by something checkable, such as "the form matches the linked design" or specific keyboard and error behaviour. The other four name a state, an action and a visible result.',
    skills: ['testing'],
  }),
  fnEx({
    slug: 'edge-case-gaps',
    title: 'Which edge-case families have no criterion?',
    difficulty: 1,
    prompt: 'Export `edgeCaseGaps(criteria)`. Each criterion is `{ id, covers }`, where `covers` is an optional array of family names. The checklist is, in order: `"empty"`, `"permissions"`, `"concurrency"`, `"existing-data"`, `"undo"`. Return the families that **no** criterion covers, in checklist order. Ignore names that are not on the checklist, and treat a missing `covers` as an empty list.',
    fn: 'edgeCaseGaps',
    starter: S('edgeCaseGaps(criteria)'),
    solution: `const CHECKLIST = ['empty', 'permissions', 'concurrency', 'existing-data', 'undo'];

export function edgeCaseGaps(criteria) {
  const covered = new Set(criteria.flatMap((criterion) => criterion.covers ?? []));
  return CHECKLIST.filter((family) => !covered.has(family));
}`,
    cases: [
      { args: [[{ id: 'AC1', covers: ['permissions'] }, { id: 'AC2', covers: ['undo', 'empty'] }]], expect: ['concurrency', 'existing-data'] },
      { args: [[]], expect: ['empty', 'permissions', 'concurrency', 'existing-data', 'undo'] },
      { args: [[{ id: 'AC1' }, { id: 'AC2', covers: ['performance', 'existing-data'] }]], expect: ['empty', 'permissions', 'concurrency', 'undo'] },
      { args: [[{ id: 'AC1', covers: ['undo', 'existing-data', 'concurrency', 'permissions', 'empty'] }]], expect: [] },
    ],
    hints: ['Collect every covered family into a `Set`, then filter the checklist against it.'],
    explanation: 'Filtering the fixed checklist, rather than the criteria, gives the answer in checklist order for free and ignores unknown tags. A gap is not automatically a missing criterion, but it is a question to ask before coding.',
    skills: ['edge-cases', 'data-transformation'],
  }),
  fnEx({
    slug: 'can-archive-project',
    title: 'Encode the archive criteria',
    prompt: 'Export `canArchiveProject(project, user)` for these acceptance criteria, checked **in this order**:\n\n1. Only the owner (`user.id === project.ownerId`) or a user with `role: "admin"` may archive. Otherwise return `{ ok: false, reason: "forbidden" }`.\n2. A project whose `archivedAt` is set returns `{ ok: false, reason: "already-archived" }`.\n3. A project with open invoices (status `"draft"` or `"sent"`) returns `{ ok: false, reason: "open-invoices", count }`.\n4. Projects created before invoices existed have no `invoices` field; they count as having none.\n\nOtherwise return `{ ok: true }`.',
    fn: 'canArchiveProject',
    starter: S('canArchiveProject(project, user)'),
    solution: `export function canArchiveProject(project, user) {
  if (user.id !== project.ownerId && user.role !== 'admin') return { ok: false, reason: 'forbidden' };
  if (project.archivedAt) return { ok: false, reason: 'already-archived' };
  const open = (project.invoices ?? []).filter((invoice) => invoice.status === 'draft' || invoice.status === 'sent');
  if (open.length) return { ok: false, reason: 'open-invoices', count: open.length };
  return { ok: true };
}`,
    cases: [
      { args: [{ id: 1, ownerId: 7, archivedAt: null, invoices: [{ status: 'paid' }] }, { id: 7, role: 'member' }], expect: { ok: true } },
      { args: [{ id: 1, ownerId: 7, archivedAt: null, invoices: [] }, { id: 8, role: 'member' }], expect: { ok: false, reason: 'forbidden' } },
      { args: [{ id: 1, ownerId: 7, archivedAt: null, invoices: [] }, { id: 8, role: 'admin' }], expect: { ok: true } },
      { args: [{ id: 1, ownerId: 7, archivedAt: '2026-01-05', invoices: [] }, { id: 7, role: 'member' }], expect: { ok: false, reason: 'already-archived' } },
      { args: [{ id: 1, ownerId: 7, archivedAt: '2026-01-05', invoices: [{ status: 'sent' }] }, { id: 9, role: 'member' }], expect: { ok: false, reason: 'forbidden' } },
      { args: [{ id: 1, ownerId: 7, archivedAt: null, invoices: [{ status: 'draft' }, { status: 'paid' }, { status: 'sent' }, { status: 'void' }] }, { id: 7, role: 'member' }], expect: { ok: false, reason: 'open-invoices', count: 2 } },
      { args: [{ id: 2, ownerId: 7, archivedAt: null }, { id: 7, role: 'member' }], expect: { ok: true } },
      { args: [{ id: 3, ownerId: 7, archivedAt: '2026-02-01', invoices: [{ status: 'sent' }] }, { id: 7, role: 'member' }], expect: { ok: false, reason: 'already-archived' } },
      { args: [{ id: 4, ownerId: 7, archivedAt: null, invoices: [{ status: 'draft' }] }, { id: 8, role: 'member' }], expect: { ok: false, reason: 'forbidden' } },
    ],
    hints: ['Write one early return per criterion, in the order the criteria are listed.', 'Old projects have no `invoices` key at all, so default it to an empty array before filtering.'],
    explanation: 'Each criterion becomes one guard, and their order is part of the contract: checking permission first means a stranger cannot learn whether a project is archived or has invoices. The `?? []` is the "existing data" criterion; without it the function crashes on every project older than the invoices feature.',
    skills: ['authorization', 'crud-validation'],
  }),
  fnEx({
    slug: 'validate-booking-request',
    title: 'Criteria as a validator',
    prompt: 'Export `validateBookingRequest(input, existing)`. Return an array of error codes, in this order, for each criterion that fails:\n\n- `"party-size"`: `input.partySize` must be an integer from 1 to 8 (the string `"2"` is not an integer).\n- `"date"`: `input.date` must be a string of the form `YYYY-MM-DD` (digits only; no calendar check needed).\n- `"notes"`: `input.notes` is optional (`undefined` or `null` are fine), but if present it must be a string of at most 200 characters.\n- `"slot-taken"`: no booking in `existing` with the same `date` and `tableId` may exist, unless its `status` is `"cancelled"`.\n\nReturn `[]` when every criterion passes.',
    fn: 'validateBookingRequest',
    starter: S('validateBookingRequest(input, existing)'),
    solution: `export function validateBookingRequest(input, existing) {
  const errors = [];
  if (!Number.isInteger(input.partySize) || input.partySize < 1 || input.partySize > 8) errors.push('party-size');
  if (typeof input.date !== 'string' || !/^\\d{4}-\\d{2}-\\d{2}$/.test(input.date)) errors.push('date');
  if (input.notes != null && (typeof input.notes !== 'string' || input.notes.length > 200)) errors.push('notes');
  const taken = existing.some((b) => b.status !== 'cancelled' && b.date === input.date && b.tableId === input.tableId);
  if (taken) errors.push('slot-taken');
  return errors;
}`,
    cases: [
      { args: [{ partySize: 4, date: '2026-03-01', tableId: 2 }, []], expect: [] },
      { args: [{ partySize: 8, date: '2026-03-01', tableId: 2, notes: 'x'.repeat(200) }, [{ date: '2026-03-01', tableId: 3, status: 'confirmed' }]], expect: [] },
      { args: [{ partySize: 0, date: '2026-03-01', tableId: 2 }, []], expect: ['party-size'] },
      { args: [{ partySize: 9, date: '01/03/2026', tableId: 2, notes: 'x'.repeat(201) }, []], expect: ['party-size', 'date', 'notes'] },
      { args: [{ partySize: '2', date: '2026-03-01', tableId: 2, notes: null }, []], expect: ['party-size'] },
      { args: [{ partySize: 2.5, date: '2026-03-01x', tableId: 2, notes: 7 }, []], expect: ['party-size', 'date', 'notes'] },
      { args: [{ partySize: 1, date: '12026-03-01', tableId: 2, notes: '' }, []], expect: ['date'] },
      { args: [{ partySize: 2, date: '2026-03-01', tableId: 2 }, [{ date: '2026-03-01', tableId: 2, status: 'confirmed' }]], expect: ['slot-taken'] },
      { args: [{ partySize: 2, date: '2026-03-01', tableId: 2 }, [{ date: '2026-03-01', tableId: 2, status: 'cancelled' }, { date: '2026-03-02', tableId: 2, status: 'confirmed' }]], expect: [] },
    ],
    hints: ['`Number.isInteger` rejects both `2.5` and the string `"2"`.', 'Anchor the date pattern at both ends, or `"2026-03-01x"` will pass.', 'Use `!= null` to let both `undefined` and `null` notes through.'],
    explanation: 'Every criterion is one independent check, so one request can report several failures at once and each can be tested alone. The cancelled-booking exception is the "existing data" family again: rows that are still in the table but no longer count.',
    skills: ['crud-validation', 'edge-cases'],
  }),
  pureFnEx({
    slug: 'visible-projects',
    title: 'Criteria as a list filter',
    prompt: 'Export `visibleProjects(projects, user, options)` for these criteria:\n\n1. An admin (`user.role === "admin"`) sees every project. Anyone else sees only projects whose `memberIds` include `user.id`.\n2. Archived projects (`archivedAt` set) are hidden unless `options.includeArchived` is `true`. `options` may be omitted.\n3. Projects created before archiving existed have no `archivedAt` field and are not archived.\n4. The result is sorted by `name`, ignoring case, with ties broken by ascending `id`.\n5. The input array and its objects are not modified.',
    fn: 'visibleProjects',
    starter: S('visibleProjects(projects, user, options)'),
    solution: `export function visibleProjects(projects, user, options = {}) {
  const key = (project) => project.name.toLowerCase();
  return projects
    .filter((project) => user.role === 'admin' || project.memberIds.includes(user.id))
    .filter((project) => options.includeArchived === true || !project.archivedAt)
    .sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : a.id - b.id));
}`,
    cases: [
      { args: [[{ id: 3, name: 'beta', memberIds: [1] }, { id: 1, name: 'Alpha', memberIds: [1, 2] }, { id: 2, name: 'Gamma', memberIds: [2] }], { id: 1, role: 'member' }],
        expect: [{ id: 1, name: 'Alpha', memberIds: [1, 2] }, { id: 3, name: 'beta', memberIds: [1] }] },
      { args: [[{ id: 3, name: 'beta', memberIds: [1] }, { id: 2, name: 'Gamma', memberIds: [2], archivedAt: '2026-01-01' }, { id: 1, name: 'Alpha', memberIds: [], archivedAt: null }], { id: 9, role: 'admin' }],
        expect: [{ id: 1, name: 'Alpha', memberIds: [], archivedAt: null }, { id: 3, name: 'beta', memberIds: [1] }] },
      { args: [[{ id: 3, name: 'beta', memberIds: [1] }, { id: 2, name: 'Gamma', memberIds: [1], archivedAt: '2026-01-01' }], { id: 1, role: 'member' }, { includeArchived: true }],
        expect: [{ id: 3, name: 'beta', memberIds: [1] }, { id: 2, name: 'Gamma', memberIds: [1], archivedAt: '2026-01-01' }] },
      { args: [[{ id: 5, name: 'Ops', memberIds: [1] }, { id: 4, name: 'ops', memberIds: [1] }, { id: 6, name: 'OPS', memberIds: [1], archivedAt: '2026-02-02' }], { id: 1, role: 'member' }, {}],
        expect: [{ id: 4, name: 'ops', memberIds: [1] }, { id: 5, name: 'Ops', memberIds: [1] }] },
      { args: [[{ id: 1, name: 'Alpha', memberIds: [2] }], { id: 1, role: 'member' }, { includeArchived: true }], expect: [] },
      { args: [[{ id: 1, name: 'Alpha', memberIds: [1] }, { id: 2, name: 'Beta', memberIds: [1], archivedAt: '2026-01-01' }], { id: 1, role: 'member' }, { includeArchived: 'false' }], expect: [{ id: 1, name: 'Alpha', memberIds: [1] }] },
    ],
    hints: ['`filter` returns a new array, so sorting its result does not touch the input.', 'Compare lower-cased names first; only when they are equal fall back to `a.id - b.id`.', 'Give `options` a default value so a two-argument call still works.'],
    explanation: 'The criteria translate into two filters and one comparator. Sorting the filtered copy keeps the caller\'s array untouched, which the frozen inputs in the tests check. The default for `options` and the falsy check on `archivedAt` cover callers and rows that predate the feature.',
    skills: ['authorization', 'immutability'],
  }),
  codeEx({
    slug: 'parse-gwt',
    title: 'Parse Given / When / Then',
    prompt: 'Export `parseGwt(text)`. Each non-blank line (after trimming) starts with `Given`, `When`, `Then`, `And` or `But` (any letter case), followed by whitespace and the rest of the step. Return `{ given: [...], when: [...], then: [...] }` holding the step texts in order. `And` and `But` add to the section of the most recent `Given`/`When`/`Then`.\n\nThrow `new Error("line N: expected Given, When, Then or And")` (N is the 1-based line number, counting blank lines) for a line with any other first word, a keyword with no text after it, or an `And`/`But` before any section has started.',
    starter: S('parseGwt(text)'),
    solution: `export function parseGwt(text) {
  const out = { given: [], when: [], then: [] };
  let current = null;
  text.split('\\n').forEach((raw, index) => {
    const line = raw.trim();
    if (!line) return;
    const match = /^(given|when|then|and|but)\\s+(.+)$/i.exec(line);
    const word = match ? match[1].toLowerCase() : null;
    const continues = word === 'and' || word === 'but';
    if (!match || (continues && !current)) throw new Error('line ' + (index + 1) + ': expected Given, When, Then or And');
    if (!continues) current = word;
    out[current].push(match[2]);
  });
  return out;
}`,
    tests: [
      t('parses one of each', `${has('parseGwt')}
        assert.deepStrictEqual(mod.parseGwt('Given a project with no open invoices\\nWhen its owner archives it\\nThen it leaves the default list'),
          { given: ['a project with no open invoices'], when: ['its owner archives it'], then: ['it leaves the default list'] });`),
      t('And and But continue the most recent section', `${has('parseGwt')}
        assert.deepStrictEqual(mod.parseGwt('Given a team\\nAnd it has one admin\\nWhen the admin leaves\\nThen the request is refused\\nBut the team is unchanged\\nAnd an error is shown'),
          { given: ['a team', 'it has one admin'], when: ['the admin leaves'], then: ['the request is refused', 'the team is unchanged', 'an error is shown'] });`),
      t('keywords are case-insensitive; blank lines and indentation are ignored', `${has('parseGwt')}
        assert.deepStrictEqual(mod.parseGwt('  GIVEN an empty cart\\n\\n   when  the page loads\\n\\tthen "Your cart is empty" is shown\\n'),
          { given: ['an empty cart'], when: ['the page loads'], then: ['"Your cart is empty" is shown'] });`),
      t('the step text is kept exactly as written after the keyword', `${has('parseGwt')}
        assert.deepStrictEqual(mod.parseGwt('Then the message "Saved  twice" is shown'), { given: [], when: [], then: ['the message "Saved  twice" is shown'] });`),
      t('a section can be missing', `${has('parseGwt')}
        assert.deepStrictEqual(mod.parseGwt('When the page loads\\nThen a list is shown'), { given: [], when: ['the page loads'], then: ['a list is shown'] });`),
      t('an unknown first word names its line, counting blank lines', `${has('parseGwt')}
        assert.throws(() => mod.parseGwt('Given a cart\\n\\nWhenever it loads\\nThen ok'), { message: 'line 3: expected Given, When, Then or And' });
        assert.throws(() => mod.parseGwt('Givenx a cart'), { message: 'line 1: expected Given, When, Then or And' });`),
      t('And before any section, or a bare keyword, is an error', `${has('parseGwt')}
        assert.throws(() => mod.parseGwt('And it has one admin\\nGiven a team'), { message: 'line 1: expected Given, When, Then or And' });
        assert.throws(() => mod.parseGwt('Given a team\\nThen'), { message: 'line 2: expected Given, When, Then or And' });`),
    ],
    hints: ['One regular expression can capture the keyword and the rest: anchor it at both ends and use the `i` flag.', 'Keep a `current` variable holding the last of given/when/then; `And` and `But` push into `out[current]`.', 'Use the index from `split("\\n").forEach` for the line number, so blank lines still count.'],
    explanation: 'The parser is a tiny state machine: `Given`, `When` and `Then` switch the current section, and `And`/`But` reuse it. Requiring whitespace after the keyword stops `Givenx` or `Whenever` from being accepted. This is a simplified model of the Gherkin step syntax used by tools such as Cucumber, without scenarios, tables or tags.',
    skills: ['text-parsing', 'error-handling'],
  }),
  quiz({
    slug: 'quiz-concurrency-edge',
    difficulty: 2,
    prompt: 'Ticket: "Support agents can assign a ticket to themselves with a Take button." Which unstated case belongs to the **concurrency** family?',
    options: [
      'A queue with no unassigned tickets shows an empty list',
      'Two agents press Take on the same ticket within a second',
      'An agent from another team should not see the button at all',
      'Tickets imported last year have no assignee field stored',
    ],
    answer: 1,
    hints: ['Concurrency means two actions racing, or acting on a record that changed since it was loaded.'],
    explanation: 'Two agents pressing Take at once is the race the ticket ignores: without a criterion ("the second agent sees that it was already taken"), the last write silently wins. The other options are the empty-state, permissions and existing-data families.',
    skills: ['edge-cases'],
  }),
  writtenEx({
    slug: 'criteria-duplicate-invoice',
    title: 'Edge cases for "Duplicate invoice"',
    difficulty: 2,
    reviewOf: ref(M, 'acceptance-criteria', 'criteria-delete-account'),
    prompt: 'Ticket: **"Add a Duplicate button to an invoice so accountants can reuse last month\'s invoice."** Invoices have a number, a customer, lines, a status (draft, sent, paid, void), a due date and payments.\n\nWrite 5 to 8 acceptance criteria. At least three must come from the unstated edge-case families, and you must say which family each of those belongs to.',
    starter: 'Criteria:\n1.\n2.\n3.\n4.\n5.\n\nFamilies covered:\n',
    solution: '1. Duplicating an invoice creates a new invoice with the same customer and lines and opens it for editing.\n2. The copy always starts as a draft with a new invoice number, whatever the status of the original: a paid or void original must not produce a paid or void copy.\n3. Payments are never copied; the copy has no payments.\n4. The due date is not copied; it is recalculated from today using the customer\'s payment terms.\n5. Only users who can create invoices see the Duplicate button, and the endpoint refuses others (permissions).\n6. Clicking Duplicate twice quickly creates at most one copy, or the second click is clearly a second copy with its own number; the ticket must say which (concurrency).\n7. The original invoice is unchanged, and the copy can be deleted while it is a draft (undo).\n\n8. An invoice created before a field existed (for example an old invoice with no payment terms recorded) can still be duplicated, and the copy gets the current default (existing data).\n\nA line whose product has since been deleted or repriced is another existing-data question worth raising: copy the old price, or the current one? Criteria 2 to 4 belong to no family; they come from walking the invoice field by field.',
    rubric: [
      { id: 'observable', label: 'Every criterion states an observable result with a pass or fail, not an implementation step.' },
      { id: 'status-number', label: 'Specifies the copy\'s status and number (a new number and a draft status, not copied from the original).' },
      { id: 'payments-dates', label: 'Addresses data that must NOT be copied, such as payments or the due date.' },
      { id: 'three-families', label: 'At least three criteria are labelled with an edge-case family (empty, permissions, concurrency, existing data, undo), and the labels fit.' },
      { id: 'original-untouched', label: 'States that the original invoice is unchanged.' },
    ],
    hints: ['Go field by field through the invoice: which fields would be wrong if they were copied as they are?', 'What happens on a double click?'],
    explanation: 'A "duplicate" feature is mostly a list of things not to duplicate: identity, status, payments and dates. Walking the fields and the five families finds them before a paid copy of a paid invoice reaches the accounts.',
    skills: ['edge-cases'],
  }),
  writtenEx({
    slug: 'criteria-delete-account',
    title: 'Senior written: criteria for "Delete my account"',
    difficulty: 3,
    prompt: 'Ticket: **"Users should be able to delete their account from Settings."** The app is a team workspace: users belong to teams, own projects, write comments, and one user per team is the billing owner.\n\nWrite the acceptance criteria you would propose (6 to 9). Cover every one of the five edge-case families at least once, mark which criteria are *your proposal for a product decision* rather than an obvious fact, and name the single question you would insist on having answered before starting.',
    starter: 'Criteria:\n\nProduct decisions I am proposing:\n\nThe one blocking question:\n',
    solution: 'Criteria:\n1. A signed-in user can delete their own account from Settings after re-entering their password; afterwards they are signed out everywhere and cannot sign in.\n2. Nobody can delete another user\'s account through this flow; an admin removing a member is a separate feature (permissions).\n3. A user who is the billing owner of a team cannot delete their account until billing ownership is transferred; the screen says which team blocks it (undo / dependants). [proposal]\n4. Projects the user owns are transferred to the team admin rather than deleted (existing data). [proposal]\n5. The user\'s comments stay, shown as written by "Deleted user" (existing data). [proposal]\n6. Deletion is scheduled, not immediate: for 14 days the user can sign in and cancel it; after that it is permanent (undo). [proposal]\n7. If the user is the last member of a team, the team and its data are deleted with the account, after an explicit warning naming the team (empty state: a team with zero members must not be left behind). [proposal]\n8. Submitting the delete request twice, or from two devices, results in one scheduled deletion and no error (concurrency).\n9. A request made with a stale session after the account was already scheduled shows the existing schedule rather than restarting the 14 days (concurrency).\n\nThe one blocking question: what must happen to content the user created (projects and comments): delete, anonymise or transfer? It determines the data model work, may have legal constraints, and cannot be reversed after it ships.\n\nA strong answer also notes that legal or privacy requirements may dictate retention, and asks who can confirm them rather than guessing.',
    rubric: [
      { id: 'five-families', label: 'Covers all five families: empty state, permissions, concurrency, existing data and undo, each with at least one concrete criterion.' },
      { id: 'dependants', label: 'Handles things that depend on the user: owned projects, comments, and the billing-owner or last-member case.' },
      { id: 'observable', label: 'Criteria are observable outcomes (what the user or another team member sees), not implementation steps.' },
      { id: 'decisions-marked', label: 'Distinguishes proposals for product decisions from facts, instead of presenting guesses as settled.' },
      { id: 'reversibility', label: 'States whether and for how long deletion can be undone.' },
      { id: 'blocking-question', label: 'Names one blocking question and justifies it by cost of reversal or by different answers leading to different code.' },
    ],
    hints: ['List everything in the system that points at a user. Each one needs a sentence.', 'Which of your criteria did you invent? Mark them.', 'Irreversible actions deserve an explicit undo window or an explicit statement that there is none.'],
    explanation: 'What lifts this answer to a senior level is treating deletion as a question about everything that references the user, and being explicit about which answers are proposals. The ticket is one sentence; the real specification is the list of dependants and the reversibility rule.',
    skills: ['edge-cases', 'senior-signals'],
  }),
]);

export default module_(M, 'Reading the Ticket', [decodeTheAsk, acceptanceCriteria]);
