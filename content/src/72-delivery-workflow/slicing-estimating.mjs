import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, writtenEx, code } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';
import { t, ref, S, has, PURE, text } from './_local.mjs';

const M = 'slicing-estimating';

// ---------- Lesson 3: thin vertical slices ----------

const verticalSlices = lesson('vertical-slices', 'Thin Vertical Slices', `
## Cut the work so every piece can ship

There are two ways to cut a feature into steps.

**Horizontal layers**: all the database tables, then all the API endpoints, then all the screens. Nothing can be shown to anyone until the last layer lands, and the first integration of the three layers happens at the end, which is when surprises are most expensive.

**Vertical slices**: each step goes through every layer it needs, but only as wide as one small behaviour. "Upload a file and see its rows" touches the UI, the API and the parser, and it can be demonstrated on day two.

A good slice is:

- **Demoable**: someone can watch it do something, even if it is ugly.
- **Mergeable**: it can go to the main branch without breaking anything. An unfinished feature is usually hidden behind a *feature flag* (the mechanics are covered in **Deployment & Operations**).
- **Small**: a day or two, so review is quick and a wrong turn is cheap.

The **smallest shippable step** is often embarrassingly small: one field, one happy path, no error handling beyond "refuse everything else". That is the point. It proves the pieces connect. The **Engineering Practice** course builds its project milestones the same way.

### Risk and unknowns first

Order slices so that the thing most likely to surprise you comes early. If you have never talked to the payment provider's API, the first slice should talk to it, even if the only visible result is a line in a log. Leaving the risky part for last means discovering on the final day that the plan does not work.

When you cannot even estimate a slice because you do not know how something behaves, run a **spike**: a short, time-boxed experiment whose output is *knowledge*, not shippable code. Write down the question first ("can the library parse the bank's file format?"), set the box (half a day), and report the answer. Spike code is normally thrown away.

### Worked example

Feature: *"Import contacts from a CSV file."*

Layered plan: (1) contacts import tables, (2) upload endpoint, parser and validation, (3) upload screen, progress and error report. The first demo is at the end of step 3.

Sliced plan:

1. **Spike**: can our CSV library handle the quoted, semicolon-separated files customers actually have? (half a day)
2. Upload a file and show the parsed rows on screen. Nothing is saved.
3. Save valid rows as contacts; reject the whole file if any row is invalid.
4. Report invalid rows by line number and import the rest.
5. Skip rows whose email already exists.

Step 2 is demoable on day two. Steps 4 and 5 can be dropped or postponed if time runs out, and what has shipped is still useful.

### Common mistakes

- Calling a layer a slice: "slice 1: the database schema" cannot be demonstrated to anyone.
- Building the easy 80% first and meeting the unknown in the last week.
- Letting a spike grow into the implementation. If the code is worth keeping, rewrite it properly with tests.
- Slices so thin that each one needs the next before it makes sense. A slice must stand on its own.
`, [
  quiz({
    slug: 'quiz-vertical-plan',
    prompt: 'Feature: "Customers can leave a star rating on an order." Which first step is a vertical slice?',
    options: [
      'Create the `ratings` table with all columns the full design will need',
      'Save a rating from a plain form and show it on the order page',
      'Build the animated five-star widget with hover states in isolation',
      'Write every rating endpoint: create, update, delete, list, average',
    ],
    answer: 1,
    hints: ['Which step could you demonstrate to a product owner on its own?'],
    explanation: 'Saving a rating from a plain form and showing it touches the UI, the API and storage for one narrow behaviour, so it can be demonstrated and merged. The other three are a database layer, a UI layer and an API layer: complete on their own level but invisible until the others exist.',
  }),
  flashcard({
    slug: 'card-vertical-slice',
    front: 'What is a vertical slice, and what three properties make one good?',
    back: 'A step that goes through every layer it needs for one narrow behaviour. A good one is demoable, mergeable (often behind a flag) and small (a day or two).',
    explanation: 'The opposite is a horizontal layer: a whole tier (all tables, all endpoints) that shows nothing until the other tiers exist.',
  }),
  flashcard({
    slug: 'card-spike',
    front: 'What is a spike, and what does it produce?',
    back: 'A short, time-boxed experiment to answer one written-down question. It produces knowledge (an answer and what it changes), not shippable code.',
    explanation: 'Without the written question and the time box, a spike turns into unreviewed implementation work.',
  }),
  parsonsEx({
    slug: 'parsons-slicing-plan',
    title: 'Order a slicing plan',
    prompt: 'Feature: "Import bank transactions from a file." Arrange the plan. Rules: answer the unknown before estimating anything; every later step builds on the one before; duplicate detection comes after the per-row report, because it uses that report to tell the user what was skipped; clean-up is last. One line is a layer, not a slice, and must be left out.',
    lines: [
      'Spike (half a day): can our CSV library read the bank\'s file format?',
      'Slice: upload one file and show its parsed rows on screen, saving nothing',
      'Slice: save the rows as transactions, refusing the whole file if any row is invalid',
      'Slice: report invalid rows by line number and import the valid ones',
      'Slice: skip rows that were already imported and list them in the report',
      'Remove the feature flag and tell finance the import is available',
    ],
    distractors: ['Slice: create every table and column the finished importer could need'],
    hints: ['The spike answers a question the other steps depend on.', 'Which line could not be demonstrated to anyone?'],
    explanation: 'The spike comes first because every estimate after it depends on its answer. Each slice then widens the behaviour of the previous one and is demoable by itself. "Create every table" is a horizontal layer: it shows nothing and guesses at requirements the later slices have not yet revealed.',
  }),
  stepsEx({
    slug: 'worked-slice-saved-filters',
    title: 'Worked example: weak plan, strong plan',
    prompt: 'Feature: "Users can save a set of filters on the orders list and reapply it later, and share it with their team." Grade a plan and rebuild it.',
    steps: [
      {
        text: 'Plan A:\n\n1. Design the `saved_filters` and `saved_filter_shares` tables.\n2. Build the CRUD endpoints for saved filters and shares.\n3. Build the "Saved filters" dropdown, the save dialog and the share dialog.\n4. Test everything together.',
        question: 'When is the first moment a product owner can see anything working in plan A?',
        options: ['After step 1', 'After step 2', 'After step 3', 'After step 4'],
        answer: 2,
      },
      {
        text: 'Nothing is visible until step 3, and nothing is known to work until step 4. Plan A is three horizontal layers and a late integration. Now look for the **smallest shippable step**. The feature has three verbs: save, reapply, share.',
        question: 'Which is the smallest slice that is still useful by itself?',
        options: [
          'Share a filter with the team',
          'Save one filter and reapply it',
          'Rename and delete saved filters',
          'The full save dialog with validation',
        ],
        answer: 1,
      },
      {
        text: 'Saving without reapplying shows nothing, and sharing needs both. So slice 1 is "save the current filters under a name and reapply them from a dropdown", for the current user only. Next, the **risk**. Filters are stored as a URL query string today, and nobody knows whether old saved strings will still work when a filter is renamed next quarter.',
        question: 'Where should that unknown go in the plan?',
        options: [
          'At the end, once the easy parts are finished',
          'Into a time-boxed spike before slice 1',
          'Into a comment in the code for later',
          'Nowhere; it is a future problem',
        ],
        answer: 1,
      },
      {
        text: 'The storage format decides the schema, so it is the riskiest decision and belongs first. Plan B:\n\n1. **Spike (half a day)**: store filters as the raw query string or as structured JSON? Answer with a recommendation.\n2. Save the current filters under a name and reapply them (own filters only).\n3. Rename and delete a saved filter.\n4. Share a saved filter with the team, read-only.\n\nEvery step after the spike is demoable and mergeable, and step 4 can be postponed without making steps 2 and 3 worthless.',
      },
    ],
    hints: ['Ask of each step: could I demonstrate this alone?'],
    explanation: 'Plan A delays both the first demo and the first integration to the end. Plan B puts the unknown first as a spike, makes the smallest useful behaviour the first slice, and orders the rest so that cutting from the end still leaves something shippable.',
  }),
  matchEx({
    slug: 'match-slicing-terms',
    prompt: 'Match each term to its description.',
    pairs: [
      ['Vertical slice', 'One narrow behaviour through every layer'],
      ['Horizontal layer', 'A whole tier built before the others'],
      ['Spike', 'Time-boxed experiment that yields an answer'],
      ['Feature flag', 'Switch that hides merged but unfinished work'],
      ['Smallest shippable step', 'The least behaviour that proves the parts connect'],
    ],
    hints: ['Two of these are ways to cut work, one is an experiment, one is a switch.'],
    explanation: 'Slices cut by behaviour and layers cut by tier. A spike buys knowledge, a flag lets incomplete slices merge safely, and the smallest shippable step is the first slice: thin enough to finish quickly and complete enough to prove the layers connect.',
  }),
  fillEx({
    slug: 'fill-slicing',
    mode: 'text',
    prompt: 'Fill in the blanks.',
    template: 'A spike is ___-boxed and produces knowledge rather than shippable code. Slices should be ordered so that the biggest ___ comes first. A slice that can be shown working to someone is called ___.',
    blanks: [['time'], ['risk', 'unknown', 'risks', 'unknowns'], ['demoable', 'demonstrable']],
    hints: ['The first blank is about a limit on the experiment. The second is what you want to meet early rather than late.'],
    explanation: 'The time box stops a spike from becoming the implementation. Risk-first ordering moves surprises to the point where changing the plan is still cheap. Demoable is the test that separates a slice from a layer.',
  }),
  spotEx({
    slug: 'spot-layer-in-plan',
    format: 'pr-review',
    title: 'One step is not a slice',
    prompt: 'A plan for "Customers can attach photos to a support request" is supposed to consist of vertical slices. Reviewing it, you find one step that cannot be demonstrated to anyone and should be folded into the steps that need it. Click it.',
    code: text(
      '1. Attach one JPEG to a new request and see its file name on the request page.',
      '2. Show a thumbnail of the attached photo on the request page.',
      '3. Build the complete storage service: upload, resize, virus scan, delete, quotas.',
      '4. Allow up to five photos per request, with a remove button for each.',
      '5. Refuse files over 10 MB with a clear message.',
    ),
    bugLines: [3],
    hints: ['Which step is described by what gets built rather than by what a customer can do?'],
    explanation: 'Step 3 is a horizontal layer: a whole service with five capabilities and no visible behaviour. Each capability belongs in the slice that first needs it: upload in step 1, resize in step 2, delete in step 4, and quotas and scanning as their own small slices when they are actually required.',
  }),
  fnEx({
    slug: 'days-to-first-demo',
    title: 'How long until someone sees something?',
    difficulty: 1,
    prompt: 'Export `daysToFirstDemo(steps)`. Each step is `{ name, days, demoable }`. Return the total `days` of all steps up to **and including** the first demoable one, or `null` if no step is demoable.',
    fn: 'daysToFirstDemo',
    starter: S('daysToFirstDemo(steps)'),
    solution: `export function daysToFirstDemo(steps) {
  let total = 0;
  for (const step of steps) {
    total += step.days;
    if (step.demoable) return total;
  }
  return null;
}`,
    cases: [
      { args: [[{ name: 'tables', days: 3, demoable: false }, { name: 'endpoints', days: 4, demoable: false }, { name: 'screens', days: 5, demoable: true }]], expect: 12 },
      { args: [[{ name: 'spike', days: 0.5, demoable: false }, { name: 'upload and show rows', days: 1.5, demoable: true }, { name: 'save rows', days: 2, demoable: true }]], expect: 2 },
      { args: [[{ name: 'first slice', days: 1, demoable: true }]], expect: 1 },
      { args: [[{ name: 'schema', days: 2, demoable: false }, { name: 'api', days: 2, demoable: false }]], expect: null },
      { args: [[]], expect: null },
    ],
    hints: ['Keep a running total and return it as soon as you meet a demoable step.'],
    explanation: 'Days to first demo is a quick measure of a plan. The layered plan in the first case takes 12 days before anyone can react to it; the sliced plan takes 2. A plan that returns `null` has no step anyone could look at, which is a sign it is made only of layers.',
  }),
  pureFnEx({
    slug: 'next-slice',
    title: 'Pick the next slice',
    reviewOf: ref(M, 'vertical-slices', 'order-slices'),
    prompt: 'Export `nextSlice(slices, doneIds)`. Each slice is `{ id, risk, dependsOn }` (`risk` is 1 to 5; `dependsOn` is an array of slice ids). A slice is **ready** when it is not in `doneIds` and every id in its `dependsOn` is. Return the `id` of the ready slice with the highest `risk`; on a tie, the one that appears first in `slices`. Return `null` when no slice is ready. Do not modify the inputs.',
    fn: 'nextSlice',
    starter: S('nextSlice(slices, doneIds)'),
    solution: `export function nextSlice(slices, doneIds) {
  let best = null;
  for (const slice of slices) {
    if (doneIds.includes(slice.id) || !slice.dependsOn.every((id) => doneIds.includes(id))) continue;
    if (best === null || slice.risk > best.risk) best = slice;
  }
  return best === null ? null : best.id;
}`,
    cases: [
      { args: [[{ id: 'show-rows', risk: 2, dependsOn: [] }, { id: 'parse-bank-format', risk: 5, dependsOn: [] }, { id: 'save-rows', risk: 3, dependsOn: ['show-rows'] }], []], expect: 'parse-bank-format' },
      { args: [[{ id: 'show-rows', risk: 2, dependsOn: [] }, { id: 'parse-bank-format', risk: 5, dependsOn: [] }, { id: 'save-rows', risk: 3, dependsOn: ['show-rows'] }], ['parse-bank-format']], expect: 'show-rows' },
      { args: [[{ id: 'a', risk: 3, dependsOn: [] }, { id: 'b', risk: 3, dependsOn: [] }], []], expect: 'a' },
      { args: [[{ id: 'a', risk: 1, dependsOn: [] }, { id: 'b', risk: 5, dependsOn: ['a', 'c'] }, { id: 'c', risk: 2, dependsOn: [] }], ['a']], expect: 'c' },
      { args: [[{ id: 'a', risk: 1, dependsOn: ['b'] }, { id: 'b', risk: 1, dependsOn: ['a'] }], []], expect: null },
      { args: [[{ id: 'a', risk: 1, dependsOn: [] }], ['a']], expect: null },
    ],
    hints: ['Skip slices that are done or that have an unfinished dependency.', 'Use a strict `>` when comparing risk, so that the earlier slice wins a tie.'],
    explanation: 'Among the slices whose dependencies are met, take the riskiest: that is "unknowns first" as a rule. The strict comparison keeps the plan stable on ties. A `null` with work remaining means every remaining slice is waiting on something, which is how a circular dependency shows itself.',
    skills: ['data-transformation'],
  }),
  codeEx({
    slug: 'order-slices',
    title: 'Challenge: order the whole plan, riskiest first',
    difficulty: 3,
    prompt: '*Ordering items so that dependencies come first (a topological order) is taught in **Git & Collaboration** and **Deployment & Operations**. The new part here is the choice among the slices that are ready: the riskiest goes first, and the choice is made again after every single placement.*\n\nExport `orderSlices(slices)`. Each slice is `{ id, risk, dependsOn }`. Return an array of every slice id in the order to build them: repeatedly pick, from the slices that are not yet placed and whose dependencies are all already placed, the one with the highest `risk` (ties: the one that appears first in `slices`).\n\nIf slices remain but none can be picked (a cycle, or a dependency on an id that does not exist), throw `new Error("cannot order: " + ids)`, where `ids` is the remaining ids in input order joined with `", "`. Do not modify the input.',
    starter: S('orderSlices(slices)'),
    solution: `export function orderSlices(slices) {
  const placed = [];
  let remaining = slices.slice();
  while (remaining.length) {
    let best = null;
    for (const slice of remaining) {
      if (!slice.dependsOn.every((id) => placed.includes(id))) continue;
      if (best === null || slice.risk > best.risk) best = slice;
    }
    if (best === null) throw new Error('cannot order: ' + remaining.map((slice) => slice.id).join(', '));
    placed.push(best.id);
    remaining = remaining.filter((slice) => slice !== best);
  }
  return placed;
}`,
    tests: [
      t('riskiest ready slice goes first', `${has('orderSlices')} ${PURE}
        const slices = freeze([{ id: 'show-rows', risk: 2, dependsOn: [] }, { id: 'bank-format', risk: 5, dependsOn: [] }, { id: 'save-rows', risk: 3, dependsOn: ['show-rows'] }]);
        assert.deepStrictEqual(pure('orderSlices', () => mod.orderSlices(slices)), ['bank-format', 'show-rows', 'save-rows']);`),
      t('a risky slice still waits for its dependencies', `${has('orderSlices')} ${PURE}
        const slices = freeze([{ id: 'dedupe', risk: 5, dependsOn: ['save', 'report'] }, { id: 'upload', risk: 1, dependsOn: [] }, { id: 'save', risk: 2, dependsOn: ['upload'] }, { id: 'report', risk: 4, dependsOn: ['upload'] }]);
        assert.deepStrictEqual(pure('orderSlices', () => mod.orderSlices(slices)), ['upload', 'report', 'save', 'dedupe']);`),
      t('a slice that becomes ready is considered at once, not in the next round', `${has('orderSlices')} ${PURE}
        const slices = freeze([{ id: 'a', risk: 3, dependsOn: [] }, { id: 'c', risk: 2, dependsOn: [] }, { id: 'b', risk: 5, dependsOn: ['a'] }]);
        assert.deepStrictEqual(pure('orderSlices', () => mod.orderSlices(slices)), ['a', 'b', 'c'], 'after a is placed, b (risk 5) is ready and outranks c (risk 2)');`),
      t('ties keep input order', `${has('orderSlices')} ${PURE}
        const slices = freeze([{ id: 'b', risk: 3, dependsOn: [] }, { id: 'a', risk: 3, dependsOn: [] }, { id: 'c', risk: 3, dependsOn: ['a'] }]);
        assert.deepStrictEqual(pure('orderSlices', () => mod.orderSlices(slices)), ['b', 'a', 'c']);`),
      t('an empty plan is an empty order', `${has('orderSlices')}
        assert.deepStrictEqual(mod.orderSlices([]), []);`),
      t('a cycle is reported with the slices that are stuck', `${has('orderSlices')} ${PURE}
        const slices = freeze([{ id: 'ok', risk: 1, dependsOn: [] }, { id: 'x', risk: 2, dependsOn: ['y'] }, { id: 'y', risk: 2, dependsOn: ['x'] }]);
        assert.throws(() => pure('orderSlices', () => mod.orderSlices(slices)), { message: 'cannot order: x, y' });`),
      t('an unknown dependency is reported too', `${has('orderSlices')}
        assert.throws(() => mod.orderSlices([{ id: 'ship', risk: 1, dependsOn: ['missing'] }]), { message: 'cannot order: ship' });`),
    ],
    hints: ['Keep a list of placed ids and a list of remaining slices; loop until nothing remains.', 'Each round, scan the remaining slices for those whose `dependsOn` ids are all placed and keep the one with the strictly highest risk.', 'If a round finds no candidate while slices remain, that is the error case.'],
    explanation: 'This is a topological sort with a priority: dependencies decide what is allowed next, and risk decides which allowed slice to take. Re-choosing after each placement matters: a risky slice that has just become ready should jump ahead of safer slices that were ready all along. A round with no candidate means the plan itself is broken (a cycle or a missing slice), and naming the stuck slices makes that fixable. Copying `slices` before removing from it keeps the caller\'s plan intact.',
    skills: ['problem-solving', 'immutability'],
  }),
  quiz({
    slug: 'quiz-spike-output',
    difficulty: 2,
    prompt: 'You ran a one-day spike on "can we generate invoice PDFs in the browser?". Which result is the right thing to hand back?',
    options: [
      'A pull request with the spike code, ready to be merged as slice 1 of the feature',
      'A short note: the answer, what was tried, and how it changes the estimate',
      'A message that the spike needs three more days to be completely certain',
      'Nothing written down; you now know the answer and can start building',
    ],
    answer: 1,
    hints: ['A spike exists to answer a question. Who else needs the answer?'],
    explanation: 'The product of a spike is knowledge the team can use: the answer, the evidence, and its effect on the plan. Merging experiment code skips tests and review, extending the box defeats its purpose, and an answer that lives only in your head cannot inform anyone else\'s estimate.',
  }),
  writtenEx({
    slug: 'slice-recurring-invoices',
    title: 'Slice a feature',
    difficulty: 2,
    prompt: 'Feature: **"Recurring invoices: an accountant can mark an invoice as monthly, and the system creates and emails a new one each month until it is stopped."** The codebase has invoices and a manual "Send" button, but no scheduler and no experience with the email provider\'s rate limits.\n\nWrite a plan of 4 to 6 steps. Say which step is a spike and what question it answers, which step is the smallest shippable slice, and which step you would cut first if time ran out.',
    starter: 'Plan:\n1.\n2.\n3.\n4.\n\nSpike question:\nSmallest shippable slice:\nFirst to cut:\n',
    solution: 'Plan:\n1. Spike (1 day): how will a monthly job run in our deployment, and what happens if it runs twice? Output: a recommendation and the risk it leaves.\n2. Slice: an accountant can mark an invoice as "repeats monthly" and sees that flag on the invoice. Nothing is generated yet.\n3. Slice: a "Generate next now" button creates the next month\'s draft invoice from a recurring one. This proves the copy logic (new number, new dates, no payments) without any scheduling.\n4. Slice: the scheduled job generates drafts automatically for invoices that are due, at most once per invoice per month.\n5. Slice: generated invoices are emailed automatically, respecting the provider\'s rate limit.\n6. Slice: stop a recurrence, and show the history of generated invoices.\n\nSpike question: the scheduler, because it is the part nobody on the team has done and a double run would create duplicate invoices.\nSmallest shippable slice: step 2 together with step 3: mark and generate one by hand. It is useful to accountants even with no automation.\nFirst to cut: step 5. Accountants can press Send on the generated drafts, so automatic emailing can follow later.',
    rubric: [
      { id: 'vertical', label: 'Every non-spike step describes a behaviour someone could see, not a layer such as "build the scheduler tables".' },
      { id: 'spike', label: 'One step is a time-boxed spike with a written question about a real unknown (scheduling or email limits).' },
      { id: 'risk-first', label: 'The riskiest unknown is addressed early in the plan, not in the final step.' },
      { id: 'smallest', label: 'Names a smallest shippable slice that is useful without the later steps.' },
      { id: 'cut', label: 'Names a step to cut first and explains why what remains still works.' },
    ],
    hints: ['Which part has nobody on the team done before?', 'Can the copy logic be proven with a button before any scheduler exists?'],
    explanation: 'Separating "generate one by hand" from "generate on a schedule" pulls the copy rules away from the scheduling risk, so each can be proven alone. A plan that can lose its last step and still deliver value is the practical test of good slicing.',
  }),
]);

// ---------- Lesson 4: estimates and scope ----------

const estimatesAndScope = lesson('estimates-and-scope', 'Estimates as Ranges, and Saying When Scope Changed', `
## An estimate is a range with assumptions

"Three days" on its own is a weak estimate: a single number hides how uncertain it is, and the listener cannot tell a confident three from a hopeful one. A more useful estimate usually has three parts:

- a **range** ("3 to 6 days"),
- the **assumptions** that the range depends on ("assuming the existing CSV library can read the bank format"),
- what would **widen or narrow** it ("a half-day spike on the file format would tell us").

The width of the range is information. A narrow range says "I have done this before". A wide one says "there is an unknown here", and the honest response to an unknown is a spike, not a single confident number.

### A common convention: three-point estimates

Give an optimistic (*o*), most likely (*m*) and pessimistic (*p*) figure. The **PERT** formula weights them:

    expected = (o + 4m + p) / 6
    spread   = (p - o) / 6

### Worked example

Task: add CSV export. Optimistic 2 days, likely 3, pessimistic 10 (if the 50,000-row case needs streaming).

    expected = (2 + 4*3 + 10) / 6 = 24 / 6 = 4
    spread   = (10 - 2) / 6 = 1.33

Line 1: the likely value counts four times, so one frightening worst case moves the expectation from 3 to 4 rather than to 6. Line 2: the spread is a rough measure of uncertainty, and 1.33 on an expected 4 is large. The message to send is not "4 days" but: "3 to 5 days if exports stay under 10,000 rows; up to 10 if we must stream. Which do we need?"

Trade-offs: the formula is a convention, not a law of nature, and its output is only as good as the three inputs. Adding up every task's pessimistic figure overstates the total, because not everything goes wrong at once; adding up only the likely figures understates it.

### Raising a scope change

Scope changes for two reasons: someone **adds** a requirement, or you **discover** that an assumption was false. Either way the rule is the same: say so **as soon as you know**, not at the deadline. A useful message has four parts:

1. What changed (the assumption that broke, or the criterion that was added).
2. The effect on the range.
3. Options: cut something, extend the date, or split the new work into a follow-up ticket.
4. Your recommendation.

### Common mistakes

- Giving a single number because a range "sounds unsure". The single number is the unsure one; it just hides it.
- Padding silently instead of stating assumptions. Nobody can challenge or remove padding they cannot see.
- Absorbing "one small extra thing" five times without mentioning it, then missing the date.
- Reporting a broken assumption only when the original date arrives.
`, [
  quiz({
    slug: 'quiz-best-estimate',
    prompt: 'Your lead asks how long "add two-factor login by SMS" will take. You have never used the SMS provider. Which answer is the most useful?',
    options: [
      'Five days. I am fairly confident in that number.',
      'Four to eight days; a one-day spike on the SMS API would narrow it.',
      'I really cannot say anything until I have finished building it.',
      'Somewhere between a couple of days and a couple of months, roughly.',
    ],
    answer: 1,
    hints: ['Which answer contains a range, the reason for its width, and a way to shrink it?'],
    explanation: 'The second answer gives a range, names the unknown behind its width, and offers a cheap way to narrow it. A single confident number hides the unknown, refusing to estimate gives the lead nothing to plan with, and a range of days to months is too wide to act on.',
  }),
  flashcard({
    slug: 'card-scope-message',
    front: 'What four things belong in a message that says the scope has changed?',
    back: 'What changed, the effect on the estimate, the options (cut, extend, or split into a follow-up), and your recommendation.',
    explanation: 'Options and a recommendation turn bad news into a decision someone can make in one reply.',
  }),
  outputEx({
    slug: 'output-pert',
    prompt: 'A task is estimated at optimistic 1 day, most likely 2 days, pessimistic 9 days. Predict exactly what this prints.',
    code: code`
      const o = 1, m = 2, p = 9;
      const expected = (o + 4 * m + p) / 6;
      const spread = (p - o) / 6;
      console.log(expected);
      console.log(spread.toFixed(2));
      console.log(expected > m ? 'above likely' : 'at or below likely');
    `,
    hints: ['Work out o + 4m + p first, then divide by 6.'],
    explanation: 'The weighted sum is 1 + 8 + 9 = 18, and 18 / 6 is 3. The spread is 8 / 6, which prints as 1.33. The expected value sits above the most likely one because the pessimistic figure is much further from the middle than the optimistic one.',
  }),
  codeEx({
    slug: 'pert-estimate',
    title: 'Three-point estimate',
    prompt: 'Export `pertEstimate(optimistic, likely, pessimistic)`. Return `{ expected, spread }`, where `expected = (o + 4m + p) / 6` and `spread = (p - o) / 6`, each rounded to one decimal place with `Math.round(x * 10) / 10`. If the three numbers are not in order (`optimistic <= likely <= pessimistic`), throw `new RangeError("expected optimistic <= likely <= pessimistic")`.',
    starter: S('pertEstimate(optimistic, likely, pessimistic)'),
    solution: `export function pertEstimate(optimistic, likely, pessimistic) {
  if (!(optimistic <= likely && likely <= pessimistic)) throw new RangeError('expected optimistic <= likely <= pessimistic');
  const round1 = (x) => Math.round(x * 10) / 10;
  return { expected: round1((optimistic + 4 * likely + pessimistic) / 6), spread: round1((pessimistic - optimistic) / 6) };
}`,
    tests: [
      t('the worked example', `${has('pertEstimate')}
        assert.deepStrictEqual(mod.pertEstimate(2, 3, 10), { expected: 4, spread: 1.3 });`),
      t('rounds both values to one decimal', `${has('pertEstimate')}
        assert.deepStrictEqual(mod.pertEstimate(3, 5, 13), { expected: 6, spread: 1.7 });
        assert.deepStrictEqual(mod.pertEstimate(2, 4, 9), { expected: 4.5, spread: 1.2 });`),
      t('no uncertainty means no spread', `${has('pertEstimate')}
        assert.deepStrictEqual(mod.pertEstimate(1, 1, 1), { expected: 1, spread: 0 });`),
      t('the likely value is weighted four times', `${has('pertEstimate')}
        assert.deepStrictEqual(mod.pertEstimate(0, 6, 6), { expected: 5, spread: 1 });`),
      t('out-of-order inputs are rejected', `${has('pertEstimate')}
        assert.throws(() => mod.pertEstimate(5, 3, 10), RangeError);
        assert.throws(() => mod.pertEstimate(2, 9, 8), { message: 'expected optimistic <= likely <= pessimistic' });`),
    ],
    hints: ['Validate the ordering before computing anything.', 'Write a small `round1` helper and apply it to both results.'],
    explanation: 'The likely figure is multiplied by four, so the result leans towards it while still moving when the worst case is far away. Rejecting out-of-order inputs catches the commonest mistake when filling in three numbers: swapping two of them.',
  }),
  pureFnEx({
    slug: 'sum-ranges',
    title: 'Add up a plan of ranges',
    prompt: 'Export `sumRanges(tasks)`. Each task is `{ id, low, high }` in days. Return `{ low, high, widest }`: the sum of the lows, the sum of the highs, and the `id` of the task with the largest `high - low` (the first such task on a tie). For an empty list return `{ low: 0, high: 0, widest: null }`. Do not modify the input.',
    fn: 'sumRanges',
    starter: S('sumRanges(tasks)'),
    solution: `export function sumRanges(tasks) {
  let low = 0;
  let high = 0;
  let widest = null;
  let width = -Infinity;
  for (const task of tasks) {
    low += task.low;
    high += task.high;
    if (task.high - task.low > width) {
      width = task.high - task.low;
      widest = task.id;
    }
  }
  return { low, high, widest };
}`,
    cases: [
      { args: [[{ id: 'spike', low: 1, high: 1 }, { id: 'upload', low: 1, high: 2 }, { id: 'dedupe', low: 2, high: 6 }]], expect: { low: 4, high: 9, widest: 'dedupe' } },
      { args: [[]], expect: { low: 0, high: 0, widest: null } },
      { args: [[{ id: 'a', low: 2, high: 4 }, { id: 'b', low: 1, high: 3 }]], expect: { low: 3, high: 7, widest: 'a' } },
      { args: [[{ id: 'only', low: 3, high: 3 }]], expect: { low: 3, high: 3, widest: 'only' } },
      { args: [[{ id: 'big-but-known', low: 8, high: 10 }, { id: 'small-but-unknown', low: 1, high: 6 }]], expect: { low: 9, high: 16, widest: 'small-but-unknown' } },
    ],
    hints: ['Track the widest width seen so far, and replace it only on a strictly larger width.', 'Start the width at `-Infinity` so a task with `low === high` can still be the widest.'],
    explanation: 'The summed range is the honest outer bound of the plan, and the widest task tells you where a spike would help most. The total high is deliberately pessimistic: it assumes every task hits its worst case, which is rare, so it is a bound and not a forecast.',
    skills: ['data-transformation'],
  }),
  fnEx({
    slug: 'broken-assumptions',
    title: 'Which assumptions no longer hold?',
    prompt: 'Export `brokenAssumptions(assumptions, facts)`. Each assumption is `{ id, key, expected }`. `facts` is an object of what you have learned so far. An assumption is **broken** when `facts` has its `key` as an own property and the value is not strictly equal to `expected`. A key that is not in `facts` is still unknown, not broken. Return the ids of the broken assumptions in input order.',
    fn: 'brokenAssumptions',
    starter: S('brokenAssumptions(assumptions, facts)'),
    solution: `export function brokenAssumptions(assumptions, facts) {
  return assumptions
    .filter((assumption) => Object.hasOwn(facts, assumption.key) && facts[assumption.key] !== assumption.expected)
    .map((assumption) => assumption.id);
}`,
    cases: [
      { args: [[{ id: 'A1', key: 'csvLibraryReadsBankFormat', expected: true }, { id: 'A2', key: 'maxRows', expected: 10000 }], { csvLibraryReadsBankFormat: false }], expect: ['A1'] },
      { args: [[{ id: 'A1', key: 'needsStreaming', expected: false }, { id: 'A2', key: 'maxRows', expected: 10000 }], { needsStreaming: false, maxRows: 50000 }], expect: ['A2'] },
      { args: [[{ id: 'A1', key: 'existingRows', expected: 0 }, { id: 'A2', key: 'hasAuditTable', expected: true }], { existingRows: 0, hasAuditTable: true }], expect: [] },
      { args: [[{ id: 'A1', key: 'existingRows', expected: 0 }, { id: 'A2', key: 'provider', expected: 'acme' }], { existingRows: 12, provider: null }], expect: ['A1', 'A2'] },
      { args: [[{ id: 'A1', key: 'toString', expected: 'x' }], {}], expect: [] },
      { args: [[{ id: 'A1', key: 'maxRows', expected: 10000 }, { id: 'A2', key: 'needsStreaming', expected: false }], { maxRows: '10000', needsStreaming: 0 }], expect: ['A1', 'A2'] },
    ],
    hints: ['A fact of `false` or `0` is still a fact. Test for the key, not for a truthy value.', '`Object.hasOwn(facts, key)` tells you whether you have learned anything about that key yet.'],
    explanation: 'Checking for the key rather than a truthy value matters because the facts that break estimates are often `false` ("no, the library cannot read it") or `0`. `Object.hasOwn` also avoids treating inherited properties such as `toString` as things you have learned. Every id returned is a reason to send a scope message today.',
    skills: ['edge-cases'],
  }),
  pureFnEx({
    slug: 'scope-change',
    title: 'Detect a scope change',
    prompt: 'Export `scopeChange(original, current)`. Both are arrays of acceptance-criterion ids (possibly with duplicates, in any order). Return `{ added, removed, changed }`: ids in `current` but not `original`, ids in `original` but not `current` (each list without duplicates, sorted alphabetically), and `changed`, which is `true` when either list is non-empty. Do not modify the inputs.',
    fn: 'scopeChange',
    starter: S('scopeChange(original, current)'),
    solution: `export function scopeChange(original, current) {
  const before = new Set(original);
  const after = new Set(current);
  const added = [...after].filter((id) => !before.has(id)).sort();
  const removed = [...before].filter((id) => !after.has(id)).sort();
  return { added, removed, changed: added.length > 0 || removed.length > 0 };
}`,
    cases: [
      { args: [['filters', 'columns'], ['columns', 'filters', 'streaming', 'pdf']], expect: { added: ['pdf', 'streaming'], removed: [], changed: true } },
      { args: [['b', 'a'], ['a', 'b']], expect: { added: [], removed: [], changed: false } },
      { args: [['dedupe', 'report', 'upload'], ['upload', 'report']], expect: { added: [], removed: ['dedupe'], changed: true } },
      { args: [['a', 'a', 'b'], ['c', 'c', 'b']], expect: { added: ['c'], removed: ['a'], changed: true } },
      { args: [[], []], expect: { added: [], removed: [], changed: false } },
    ],
    hints: ['Turn both lists into `Set`s first: that removes duplicates and makes membership tests simple.', 'Spread the set into a new array before sorting, so the inputs are never sorted in place.'],
    explanation: 'Comparing sets of criteria turns "this feels bigger than when we started" into a list you can paste into a message. Sorting a fresh array (not the argument) matters: `sort` works in place, and the tests freeze the inputs to catch that.',
    skills: ['immutability', 'data-transformation'],
  }),
  fnEx({
    slug: 'burn-check',
    title: 'Is the estimate still holding?',
    prompt: 'Export `burnCheck(range, spentDays, doneFraction)`. `range` is `{ low, high }`; `doneFraction` is between 0 and 1. Return `{ projected, status }`:\n\n- `projected` is `spentDays / doneFraction` rounded to one decimal (`Math.round(x * 10) / 10`), or `null` when `doneFraction` is 0.\n- `status` is `"raise-now"` when `projected` is a number above `range.high`, and also when nothing is done yet (`projected` is `null`) but `spentDays` is already above `range.high`; `"unknown"` when `projected` is `null` otherwise; and `"on-track"` in every other case.',
    fn: 'burnCheck',
    starter: S('burnCheck(range, spentDays, doneFraction)'),
    solution: `export function burnCheck(range, spentDays, doneFraction) {
  const projected = doneFraction > 0 ? Math.round((spentDays / doneFraction) * 10) / 10 : null;
  if (spentDays > range.high || (projected !== null && projected > range.high)) return { projected, status: 'raise-now' };
  if (projected === null) return { projected, status: 'unknown' };
  return { projected, status: 'on-track' };
}`,
    cases: [
      { args: [{ low: 3, high: 6 }, 2, 0.5], expect: { projected: 4, status: 'on-track' } },
      { args: [{ low: 3, high: 6 }, 3, 0.25], expect: { projected: 12, status: 'raise-now' } },
      { args: [{ low: 3, high: 6 }, 1, 0], expect: { projected: null, status: 'unknown' } },
      { args: [{ low: 3, high: 6 }, 7, 0], expect: { projected: null, status: 'raise-now' } },
      { args: [{ low: 3, high: 6 }, 3, 0.5], expect: { projected: 6, status: 'on-track' } },
      { args: [{ low: 2, high: 4 }, 2, 0.3], expect: { projected: 6.7, status: 'raise-now' } },
      { args: [{ low: 2, high: 4 }, 0, 0], expect: { projected: null, status: 'unknown' } },
    ],
    hints: ['Guard the division: with nothing done there is no projection.', 'Check the "already over the top of the range" rule before the "unknown" rule.'],
    explanation: 'A straight-line projection is crude (work is rarely linear), but it is enough to notice on day 3 that a 3-to-6-day ticket is heading for 12. The time to raise it is when the projection leaves the range, not when the range has run out. With nothing finished there is no projection, unless the time spent has already passed the top of the range.',
    skills: ['edge-cases'],
  }),
  stepsEx({
    slug: 'worked-estimate-breaks',
    title: 'Worked example: an assumption breaks on day two',
    prompt: 'You estimated "CSV export of orders" at 3 to 5 days, assuming exports stay under 10,000 rows. Follow what happens next.',
    steps: [
      {
        text: 'On day 2, while testing with production-like data, you learn that the largest customer has 180,000 orders. Building the file in memory makes the request time out.',
        question: 'What has happened, in the vocabulary of this lesson?',
        options: [
          'The estimate was wrong and should be quietly doubled',
          'A stated assumption has been shown to be false',
          'The product owner has added a new requirement',
          'Nothing yet; the deadline is still three days away',
        ],
        answer: 1,
      },
      {
        text: 'The estimate carried the assumption "under 10,000 rows", and a fact has contradicted it. This is a scope change by discovery. You see three ways forward: (1) stream the file, about 4 extra days; (2) cap the export at 10,000 rows with a clear message, no extra time; (3) generate large exports in a background job and email a link, about 6 extra days.',
        question: 'When should the product owner hear about this?',
        options: [
          'At the next sprint review, with the other updates',
          'Today, as soon as the options are written down',
          'After you have tried streaming for a day or two',
          'On day 5, if the work is still not finished',
        ],
        answer: 1,
      },
      {
        text: 'Today. Every day of silence spends time on a path nobody chose. Now compare two messages.\n\n**A:** "Export is taking longer than expected, will update soon."\n\n**B:** "Export: the under-10,000-rows assumption is false (largest customer: 180,000). Options: stream (+4 days), cap at 10,000 with a message (+0), background job with emailed link (+6). I recommend the cap now and a follow-up ticket for streaming. OK?"',
        question: 'What does message B contain that message A lacks?',
        options: [
          'An apology and a promise to work late',
          'The change, its cost, options and a recommendation',
          'A detailed technical explanation of how streaming works',
          'A request for a meeting to discuss it further',
        ],
        answer: 1,
      },
      {
        text: 'Message B can be answered with "OK". It names what changed, prices each option, and recommends one. The owner picks the cap; you create the follow-up ticket for streaming, link it from the original, and the original ticket still ships inside its 3-to-5-day range.',
      },
    ],
    hints: ['Look for the assumption attached to the original estimate.'],
    explanation: 'Because the assumption was written down, the conversation is about a fact, not about whether the estimate was "wrong". Raising it the same day, with priced options and a recommendation, lets the owner make a real choice while there is still time to act on it.',
  }),
  matchEx({
    slug: 'match-scope-responses',
    prompt: 'Match each situation to the most fitting response.',
    pairs: [
      ['Mid-ticket, the owner asks for one more export column: an hour of work in the same code', 'Agree, and state the effect on the range'],
      ['Your spike shows that the library the plan relies on cannot do the job', 'Send options and a recommendation today'],
      ['A teammate suggests also rewriting the unrelated old import module while you are there', 'Propose a separate follow-up ticket'],
      ['You are asked for a number for work nobody has ever done here', 'Give a wide range and offer a spike'],
    ],
    hints: ['Small additions get acknowledged with their cost; broken assumptions get options; unrelated extras get their own ticket.'],
    explanation: 'A small addition is fine as long as its cost is said out loud. A failed spike breaks the plan and needs a decision from the owner. An unrelated rewrite is a different concern and belongs in its own ticket. Unknown work gets a wide range plus a cheap way to narrow it.',
  }),
  fillEx({
    slug: 'fill-pert',
    prompt: 'Complete the three-point formulas (o = optimistic, m = most likely, p = pessimistic).',
    template: 'const expected = (o + ___ * m + p) / ___;\nconst spread = (p - ___) / 6;',
    blanks: [['4'], ['6'], ['o']],
    hints: ['The weights are 1, 4 and 1, and you divide by their total.'],
    explanation: 'The weights 1 + 4 + 1 add up to 6, which is why the sum is divided by 6. The spread uses the distance between the two extremes over the same 6.',
  }),
  writtenEx({
    slug: 'write-scope-message',
    title: 'Write the scope-change message',
    difficulty: 2,
    prompt: 'You estimated "Customers can reschedule a booking" at **2 to 4 days**, assuming *rescheduling never changes the price*. On day 2 you discover that weekend slots cost more than weekday slots, so moving a booking can change what the customer owes, and there is no refund or top-up flow.\n\nWrite the message you would send to the product owner. Keep it under 120 words.',
    starter: 'What changed:\nEffect:\nOptions:\nRecommendation:\n',
    solution: 'Reschedule: my estimate assumed rescheduling never changes the price. That is false: weekend slots cost more, so a move can change what the customer owes, and we have no top-up or refund flow.\n\nEffect: the full feature is now 7 to 10 days instead of 2 to 4.\n\nOptions:\n1. Allow rescheduling only to slots at the same price (stays within 2 to 4 days).\n2. Allow any slot and build top-up and refund (7 to 10 days).\n3. Allow any slot and ask the customer to contact support when the price differs (3 to 5 days).\n\nI recommend option 1 now, with a follow-up ticket for option 2. Can you confirm today?',
    rubric: [
      { id: 'what-changed', label: 'Names the specific assumption that turned out to be false, not just "it is taking longer".' },
      { id: 'effect', label: 'States the effect on the estimate as a new range or a number of extra days.' },
      { id: 'options', label: 'Offers at least two options, including one that keeps the original range by cutting scope.' },
      { id: 'recommendation', label: 'Recommends one option and asks for a decision.' },
      { id: 'short', label: 'Is short enough to read in under a minute and contains no blame or apology padding.' },
    ],
    hints: ['Start with the assumption, quoted from your estimate.', 'Make at least one option cost nothing extra.'],
    explanation: 'The message works because the original estimate named its assumption: now the news is "this fact turned out differently", with priced choices. Including an option that preserves the date gives the owner a real decision instead of a delay notice.',
  }),
  quiz({
    slug: 'quiz-when-to-raise',
    difficulty: 2,
    prompt: 'On day 1 of a 3-to-5-day ticket the designer adds "and it should also work offline". You think that roughly triples the work. What is the right time to say so?',
    options: [
      'At the end of day 5, when the original range has been used up',
      'Now, before doing any work towards the offline behaviour',
      'After building half of it, so you have a more exact number',
      'Never; added requirements are part of normal ticket work',
    ],
    answer: 1,
    hints: ['When is changing the plan cheapest?'],
    explanation: 'An added requirement that triples the work is a scope change, and the cheapest moment to decide about it is before any time has gone into it. A rough "about three times the work" today is more useful than an exact number after a week spent on a path nobody approved.',
  }),
]);

export default module_(M, 'Slicing and Estimating', [verticalSlices, estimatesAndScope]);
