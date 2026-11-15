import { lesson, module_, quiz, fnEx, codeEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx } from '../_lib.mjs';
import { ref, rubric, t, has, S } from './_local.mjs';

const M = 'specifying';

// ---------------------------------------------------------------------------------------------
// Lesson 1: task briefs
// ---------------------------------------------------------------------------------------------

const briefMd = `
## From a vague ask to a brief someone can execute

An AI coding assistant produces code that *looks* likely for the words you gave it. It does not know your codebase, your conventions or your customers unless you show it, and it will often guess what "done" means instead of asking. The same is true of a new colleague on their first day. So the first skill of this course is not about the tool at all: it is **writing down the work** precisely enough that someone else can do it, and that you can check the result.

Whatever comes back, **you** are accountable for every line you merge. A clear brief is how you make the later review cheap: each acceptance criterion becomes something you can run or read for.

A workable brief has six parts. This course uses them in this order:

1. **Context**: where the change lives, the stack, the existing code to reuse or imitate.
2. **Task**: one sentence saying what should be true afterwards.
3. **Constraints**: rules the solution must respect (no new dependencies, keep the response shape, parameterised SQL only).
4. **Acceptance criteria**: checkable statements. Each one can be answered yes or no by running something.
5. **Examples**: concrete input → expected output, including at least one edge case.
6. **Non-goals**: what must *not* be touched or built.

### Worked example

The ask in the ticket: *"Add pagination to the orders list."* Read it as the assistant would. Which list: the API or the React table? Page numbers or cursors? What page size? What happens for page 0? None of that is written down, so each will be guessed.

The brief:

~~~text
Context: Express API in src/routes/orders.js. listOrders(db, query) in src/repo/orders.js
  returns every order today. Follow the style of listCustomers in src/repo/customers.js.
Task: Make GET /orders return one page of orders at a time.
Constraints: SQL placeholders only. No new packages. Keep each order's fields unchanged.
Acceptance criteria:
  - page is 1-based; pageSize defaults to 20 and is capped at 100.
  - The response is { items, page, pageSize, total, totalPages }.
  - A non-integer or non-positive page returns 400 with { error: 'invalid_page' }.
  - Orders are sorted by createdAt descending, then id ascending.
Examples: 45 orders, ?page=3&pageSize=20 -> 5 items, totalPages 3.
          45 orders, ?page=4 -> items [], total 45.
Non-goals: no cursor pagination, no changes to the React table, no new filters.
~~~

Line by line: the **context** names files, so the assistant edits the right place and copies an existing pattern. The **task** is one outcome. Each **constraint** removes a plausible but unwanted solution. Every **acceptance criterion** is a test you could write. The **examples** pin down the two boundaries people get wrong (the last partial page, and a page past the end). The **non-goals** stop a helpful rewrite of the table.

### Common mistakes

- Acceptance criteria that cannot fail: "works correctly", "is fast", "handles errors properly".
- Describing the solution ("use a for loop") instead of the outcome, which hides what you actually need.
- Leaving out the existing code, then being surprised that the result ignores your helpers and conventions.
- No edge-case example. The happy path is where generated code is most reliable, so it is the least useful example.
- Treating the brief as optional for "small" changes. Small asks are where unstated assumptions slip through unreviewed.
`;

const BRIEF_ORDER = ['context', 'task', 'constraints', 'acceptance', 'nonGoals'];

const briefs = lesson('task-briefs', 'From Vague Ask to Task Brief', briefMd, [
  quiz({
    slug: 'quiz-what-is-missing', title: 'What is missing?',
    prompt: 'You are about to send an assistant this ask: *"Make the customers page faster."* Which part of a brief is the most damaging thing to leave out here?',
    options: ['A checkable definition of done', 'A request to write clean, idiomatic code', 'The name of the developer who built the page', 'A deadline for when the change is needed'],
    answer: 0,
    hints: ['How would you know the result is finished, or better at all?'],
    explanation: '"Faster" has no finish line: faster for which action, measured how, by how much? Without an acceptance criterion such as "the list request for 5,000 customers returns the first page in one query", any change can be presented as done and you have nothing to check it against.',
  }),
  flashcard({
    slug: 'card-six-parts', front: 'Name the six parts of a task brief used in this course, in order.',
    back: 'Context → Task → Constraints → Acceptance criteria → Examples → Non-goals.',
    explanation: 'Context and task say what to do and where; constraints and non-goals fence off unwanted solutions; acceptance criteria and examples define what you will check.',
  }),
  matchEx({
    slug: 'match-brief-parts', title: 'Which part of the brief is it?',
    prompt: 'Each sentence comes from a brief for a "forgot password" endpoint. Match it to the part of the brief it belongs to.',
    pairs: [
      ['"Routes live in `src/routes/auth.js`; tokens are stored by `tokenRepo`."', 'Context'],
      ['"Add `POST /password-reset` that emails a reset link."', 'Task'],
      ['"Do not add a mail library; call the existing `sendMail` helper."', 'Constraint'],
      ['"An unknown email still returns 202, and no mail is sent."', 'Acceptance criterion'],
      ['"`{ email: \' ANA@X.COM \' }` is treated as `ana@x.com`."', 'Example'],
      ['"Do not build the page where the new password is entered."', 'Non-goal'],
    ],
    hints: ['A constraint limits *how*; a non-goal limits *what*.'],
    explanation: 'The constraint narrows the solution (which helper to use), while the non-goal removes work from scope entirely. The acceptance criterion states a behaviour you can test; the example gives one concrete input and its expected treatment.',
  }),
  parsonsEx({
    slug: 'parsons-brief-order', title: 'Assemble the brief',
    prompt: 'Arrange these lines into a brief using the course order: Context, Task, Constraints, Acceptance criteria, Examples, Non-goals. One line does not belong in a brief at all: leave it out.',
    lines: [
      'Context: React 18 app; the table is src/components/InvoiceTable.jsx and gets its rows as a prop.',
      'Task: Let the user sort the invoice table by due date.',
      'Constraints: No new packages. Do not mutate the rows prop.',
      'Acceptance: Clicking the "Due" header toggles ascending/descending; invoices without a due date sort last in both directions.',
      'Example: due dates [2026-03-02, null, 2026-01-15] ascending -> [2026-01-15, 2026-03-02, null].',
      'Non-goals: No sorting by other columns. No server-side sorting.',
    ],
    distractors: ['Quality: Make sure the code is good and has no bugs.'],
    hints: ['Start with where the change lives, end with what is out of scope.', 'Which line could never be checked?'],
    explanation: 'The order moves from orientation (context, task) through limits (constraints) to what will be checked (acceptance, example) and what is out of scope. "Make sure the code is good" is the distractor: it rules nothing out and cannot be verified, so it adds length without adding information.',
  }),
  fillEx({
    slug: 'fill-brief-labels', title: 'Label the brief', mode: 'text',
    prompt: 'Fill in the label for each part of this brief. Use the names from the lesson (one or two words each).',
    template: '___: Node 22 service, validation helpers are in src/validate.js.\n___: Reject sign-ups whose email is already registered.\n___: Compare emails case-insensitively; use the existing unique index, no extra query.\n___ criteria: A duplicate returns 409 with { error: "email_taken" }.\n___: No changes to the login flow.',
    blanks: [['Context'], ['Task'], ['Constraints', 'Constraint'], ['Acceptance'], ['Non-goals', 'Non-goal', 'Nongoals', 'Non goals']],
    hints: ['The first line orients, the last line removes work from scope.'],
    explanation: 'Context orients, the task states the outcome, constraints limit the solution, acceptance criteria say what will be checked, and non-goals keep the change from spreading into the login flow.',
  }),
  quiz({
    slug: 'quiz-testable-criterion', title: 'Which criterion can be checked?',
    prompt: 'A brief for a product search endpoint needs an acceptance criterion. Which of these could you turn directly into a test?',
    options: [
      'Search should feel responsive and return relevant products for most queries.',
      'A term shorter than 2 characters returns 400.',
      'Search handles edge cases and unusual input gracefully without problems.',
      'The implementation follows best practices for search endpoints.',
    ],
    answer: 1,
    hints: ['Look for a specific input and a specific observable result.'],
    explanation: 'Only the 400 rule names an input (a term shorter than 2 characters) and an observable outcome (status 400). "Responsive", "gracefully" and "best practices" sound like requirements but give a reviewer nothing to run.',
    skills: ['testing'],
  }),
  quiz({
    slug: 'quiz-best-example', title: 'The example worth including',
    prompt: 'You have room for one example in a brief for `formatPrice(cents, currency)`. Which one tells the implementer the most?',
    options: [
      '`formatPrice(1000, "USD")` returns `"$10.00"`',
      '`formatPrice(100, "USD")` returns `"$1.00"`',
      '`formatPrice(-5, "USD")` returns `"-$0.05"`',
      '`formatPrice(2000, "USD")` returns `"$20.00"`',
    ],
    answer: 2,
    hints: ['Which input would two reasonable people format differently?'],
    explanation: 'Everyone agrees on $10.00. A negative amount under a dollar settles three open questions at once: where the minus sign goes, whether the leading zero is kept, and that sub-dollar amounts still show two decimals. Spend examples on the cases people would otherwise guess.',
  }),
  spotEx({
    slug: 'spot-uncheckable-criterion', title: 'The criterion nobody can check', format: 'pr-review',
    prompt: 'An assistant returned a change for this brief and reported "all acceptance criteria met". The team then argued for an hour about whether one of them really was. Click the acceptance criterion that cannot be answered with a yes or a no.',
    code: [
      'Task: Add GET /invoices/:id/pdf that returns the invoice as a PDF.',
      'Acceptance criteria:',
      '  - A user from another organisation gets 404.',
      '  - The response has Content-Type: application/pdf.',
      '  - The PDF layout should look professional and be easy to read.',
      '  - An invoice with 0 line items returns 422 with { error: "empty_invoice" }.',
      'Non-goals: No emailing of PDFs.',
    ].join('\n'),
    bugLines: [5],
    hints: ['For each criterion, ask: what would I run or look at, and what result would count as a failure?'],
    explanation: '"Professional and easy to read" has no failing result, so it can be claimed as met for any output. The other three name a request and an observable response. A checkable replacement would be "matches the attached layout: logo top left, totals right-aligned, one line item per row".',
  }),
  fnEx({
    slug: 'missing-sections', title: 'Lint a brief', fn: 'briefGaps',
    prompt: 'Your team stores task briefs as objects and refuses to hand one to an assistant while it is incomplete.\n\nWrite `briefGaps(brief)`. The required sections, in template order, are `context`, `task`, `constraints`, `acceptance`, `nonGoals`.\n\n- `acceptance` must be an array with at least one string that is not blank.\n- Every other section must be a string that is not blank after trimming.\n\nReturn the names of the sections that fail, in template order (an empty array when the brief is complete).',
    starter: S('briefGaps(brief)'),
    solution: `const ORDER = ${JSON.stringify(BRIEF_ORDER)};

export function briefGaps(brief) {
  const filled = (v) => typeof v === 'string' && v.trim() !== '';
  return ORDER.filter((key) => {
    const value = brief[key];
    if (key === 'acceptance') return !Array.isArray(value) || !value.some(filled);
    return !filled(value);
  });
}
`,
    cases: [
      { args: [{ context: 'Express API', task: 'Add paging', constraints: 'No new packages', acceptance: ['page is 1-based'], nonGoals: 'No cursors' }], expect: [] },
      { args: [{}], expect: BRIEF_ORDER },
      { args: [{ context: 'Express API', task: '   ', constraints: 'None', acceptance: ['a'], nonGoals: 'x' }], expect: ['task'] },
      { args: [{ nonGoals: 'x', acceptance: [], task: 'Add paging', context: 'c', constraints: 'k' }], expect: ['acceptance'] },
      { args: [{ context: 'c', task: 't', constraints: 'k', acceptance: ['  ', ''], nonGoals: '' }], expect: ['acceptance', 'nonGoals'] },
      { args: [{ context: 'c', task: 't', constraints: 'k', acceptance: 'works correctly', nonGoals: 'n' }], expect: ['acceptance'] },
      { args: [{ context: 42, task: 't', constraints: null, acceptance: ['', 'returns 404'], nonGoals: 'n' }], expect: ['context', 'constraints'] },
    ],
    hints: ['Filter a fixed list of section names, so the result comes out in template order whatever the key order of the object.', 'Write one helper `filled(v)` for "a string that is not blank", and use it both for plain sections and inside `acceptance.some(...)`.'],
    explanation: 'Filtering the fixed `ORDER` array gives template order for free. `acceptance` is the one section with a different shape: it must be an array, and at least one entry must be a real sentence, so `["  ", ""]` and the bare string `"works correctly"` both count as missing. The lint cannot judge whether a criterion is *good*, only that it exists. That judgment stays with you.',
  }),
  codeEx({
    slug: 'failing-examples', title: 'Examples are executable', skills: ['testing'],
    prompt: 'The examples in a brief are the cheapest check you have when code comes back: run them.\n\nWrite `failingExamples(fn, examples)`. Each example is `{ name, args, expected }`. Call `fn(...args)` for each one and return the **names** of the examples that fail, in order. An example fails when the result differs from `expected` (compare with `JSON.stringify`) or when the call throws.',
    starter: S('failingExamples(fn, examples)'),
    solution: `export function failingExamples(fn, examples) {
  const failed = [];
  for (const example of examples) {
    try {
      const got = fn(...example.args);
      if (JSON.stringify(got) !== JSON.stringify(example.expected)) failed.push(example.name);
    } catch {
      failed.push(example.name);
    }
  }
  return failed;
}
`,
    tests: [
      t('no failures for a function that meets every example', has('failingExamples') + `
        const slug = (s) => s.trim().toLowerCase().replace(/\\s+/g, '-');
        assert.deepStrictEqual(mod.failingExamples(slug, [
          { name: 'simple', args: ['Hello World'], expected: 'hello-world' },
          { name: 'padded', args: ['  Two  Spaces '], expected: 'two-spaces' },
        ]), []);`),
      t('names the examples a generated function gets wrong, in order', has('failingExamples') + `
        const slug = (s) => s.toLowerCase().replace(' ', '-');
        assert.deepStrictEqual(mod.failingExamples(slug, [
          { name: 'simple', args: ['Hello World'], expected: 'hello-world' },
          { name: 'padded', args: ['  Two  Spaces '], expected: 'two-spaces' },
          { name: 'three words', args: ['a b c'], expected: 'a-b-c' },
        ]), ['padded', 'three words']);`),
      t('a call that throws is a failing example, and later examples still run', has('failingExamples') + `
        const half = (n) => { if (n === 0) throw new Error('boom'); return n / 2; };
        assert.deepStrictEqual(mod.failingExamples(half, [
          { name: 'zero', args: [0], expected: 0 },
          { name: 'four', args: [4], expected: 2 },
          { name: 'five', args: [5], expected: 2 },
        ]), ['zero', 'five']);`),
      t('compares structures, and passes every argument', has('failingExamples') + `
        const page = (items, size) => ({ items: items.slice(0, size), total: items.length });
        assert.deepStrictEqual(mod.failingExamples(page, [
          { name: 'first two', args: [[1, 2, 3], 2], expected: { items: [1, 2], total: 3 } },
          { name: 'wrong total', args: [[1, 2, 3], 2], expected: { items: [1, 2], total: 2 } },
        ]), ['wrong total']);`),
    ],
    hints: ['Loop over the examples and spread `example.args` into the call.', 'Wrap each call in its own `try`/`catch` so one throwing example does not stop the rest; compare `JSON.stringify(got)` with `JSON.stringify(example.expected)`.'],
    explanation: 'Each example is a tiny test: arguments in, expected value out. Catching per example matters, because a generated function that throws on the edge case should be reported as failing that example, not crash the whole check. Examples written in the brief *before* the code exists are also free of one bias: they were not derived from reading the implementation.',
  }),
  stepsEx({
    slug: 'steps-search-brief', title: 'Worked example: briefing a search box',
    prompt: 'The ticket says: *"Add search to the customers page."* Build the brief one part at a time, predicting each next move.',
    steps: [
      { text: 'Start by reading the ask as someone with no access to your head. "Search" could mean a filter over rows already loaded in the browser, or a query sent to the API. The page currently loads all 200 customers at once.',
        question: 'What should the brief settle first?', options: ['Where the filtering happens and which code it touches', 'Which colour the search box border should be', 'How many unit tests the finished change should include, and where', 'Whether to rename the customers page component'], answer: 0 },
      { text: '**Context:** "`CustomersPage.jsx` already holds all customers in state (about 200 rows). Filter in the browser; do not change the API." That one decision removes a whole class of answers (new endpoints, SQL `LIKE`, debounced requests).\n\nNext comes the task, then the acceptance criteria.',
        question: 'Which criterion is checkable?', options: ['Search is intuitive and pleasant for support staff to use', 'Typing "ANA" lists customers containing "ana"', 'Search copes well with any input', 'Results appear quickly enough'], answer: 1 },
      { text: '**Acceptance:** "Matching is case-insensitive on name and email. An empty box shows every customer. When nothing matches, the table is replaced by the text `No customers match`."\n\nEach sentence names an input and what the screen shows.',
        question: 'Which example adds the most information?', options: ['Typing "a" shows every customer whose name contains an "a"', 'Typing "  ana " (with spaces) behaves like "ana"', 'Typing "Ana" shows Ana'], answer: 1 },
      { text: '**Example:** "`  ana ` matches `Ana Lopez` and `joana@x.com`": it settles trimming, case, and matching inside a word, all of which were open.\n\nOne part is left.',
        question: 'What belongs in the non-goals?', options: ['The fact that the code should be readable', 'A reminder to be careful', 'No pagination, sorting or highlighting'], answer: 2 },
      { text: '**Non-goals:** "No pagination, sorting or match highlighting." These are exactly the extras a helpful implementer tends to add to a search feature. The finished brief is six short lines, and every acceptance line is something you will click through when the change comes back.' },
    ],
    hints: ['Each part of the brief removes guesses. Pick the option that removes the most.'],
    explanation: 'The brief was built by asking, for each part, "what would otherwise be guessed?". Deciding client-side versus server-side first matters most because it changes which files are touched. The edge-case example and the non-goals then close the gaps that plausible-looking code usually falls into.',
  }),
  writtenEx({
    slug: 'rewrite-csv-export', title: 'Rewrite a weak prompt: CSV export', difficulty: 2,
    reviewOf: ref(M, 'task-briefs', 'brief-soft-delete'),
    prompt: 'A teammate is about to send an assistant this prompt:\n\n> Add CSV export to the orders page.\n\nWhat you know about the project: a React page `OrdersPage.jsx` shows the orders returned by `GET /orders` (Express, `src/routes/orders.js`). Only admins may export. Customer names can contain commas and double quotes. The team does not add npm packages without discussion. Amounts are stored as integer cents. Nobody has asked for Excel files or scheduled exports.\n\nRewrite the prompt as a brief with the six parts from this lesson. Invent reasonable details where the facts above leave a gap, and mark them as your decisions.',
    starter: 'Context:\n\nTask:\n\nConstraints:\n\nAcceptance criteria:\n\nExamples:\n\nNon-goals:\n',
    solution: 'Context: Express API in src/routes/orders.js; the React page OrdersPage.jsx lists what GET /orders returns. Amounts are integer cents. Role is on req.user.role.\n\nTask: Add GET /orders.csv that returns the same orders as GET /orders as a CSV download, and a "Export CSV" button on OrdersPage that links to it.\n\nConstraints: No new npm packages (write the CSV by hand). Reuse the existing listOrders query, do not duplicate its SQL. Only admins may call the endpoint.\n\nAcceptance criteria:\n- A non-admin gets 403 and no file.\n- The response has Content-Type text/csv and a header row: id,customer,total,created_at (my decision).\n- A field containing a comma, a double quote or a newline is wrapped in double quotes, and inner quotes are doubled.\n- total is written in units with two decimals (1999 -> 19.99).\n- Zero orders returns just the header row.\n\nExamples: the order { id: 7, customer: \'Lopez, "Ana"\', totalCents: 1999 } becomes the line 7,"Lopez, ""Ana""",19.99,2026-03-01T10:00:00Z.\n\nNon-goals: No Excel format, no scheduled or emailed exports, no change to GET /orders or to the table columns.',
    rubric: rubric([
      ['context', 'Names the files or endpoints involved and at least one existing piece of code to reuse.'],
      ['task', 'States the outcome in one or two sentences, including where the export is triggered.'],
      ['constraints', 'Includes the no-new-packages rule and the admin-only rule as constraints.'],
      ['criteria', 'Gives at least three acceptance criteria that each name an input or situation and an observable result.'],
      ['edge-example', 'Gives a concrete example row containing a comma or a double quote together with the exact expected CSV line.'],
      ['non-goals', 'Lists at least two things that must not be built or changed.'],
      ['decisions-marked', 'Marks invented details (such as the column list) as decisions rather than presenting them as given facts.'],
    ]),
    hints: ['Go through the six parts in order and ask what would be guessed if you left each one out.', 'The comma-and-quote customer name is the edge case generated CSV code most often gets wrong. Put it in the example.'],
    explanation: 'The original prompt leaves the format, the permissions, the escaping rules and the scope to chance. The rewrite turns the three risky facts (admin only, commas and quotes, no new packages) into constraints and criteria that can each be checked when the change comes back. Marking your own decisions keeps them reviewable by the teammate who owns the feature.',
  }),
  writtenEx({
    slug: 'brief-soft-delete', title: 'Brief a risky change: soft delete', skills: ['schema-design'],
    prompt: 'Your team wants customers to be **soft deleted** (hidden, recoverable for 30 days) instead of removed. The app: Express + SQLite, a `customers` table with a `UNIQUE(email)` constraint, about fifteen queries that read customers (list, search, order creation, a nightly report), and a React admin screen.\n\nYou will hand the implementation to an assistant, in more than one step. Write:\n\n1. The design decisions **you** make before delegating anything, with one sentence of reasoning each.\n2. A six-part brief for the **first** step only.\n3. How you will verify that first step before starting the next.\n\nThis application cannot inspect your answer; assess it against the rubric honestly.',
    starter: 'Decisions I make myself:\n\nBrief for step 1\nContext:\nTask:\nConstraints:\nAcceptance criteria:\nExamples:\nNon-goals:\n\nVerification before step 2:\n',
    solution: 'Decisions I make myself:\n- Representation: a nullable deleted_at timestamp, not a boolean, because the 30-day recovery window needs the time of deletion.\n- Uniqueness: a deleted customer keeps their email, and a new sign-up with the same email is allowed, so the unique rule becomes "unique among rows where deleted_at IS NULL" (a partial unique index). This is a product decision, not something to let generated code pick.\n- Default visibility: every existing read hides deleted customers unless it explicitly opts in; the nightly report keeps counting historical orders of deleted customers.\n- Order of work: schema and repository first, UI last, so each step is small and can be verified alone.\n\nBrief for step 1\nContext: SQLite schema in db/migrations; customer queries live in src/repo/customers.js (listCustomers, findByEmail, getCustomer). Migrations are numbered SQL files applied in a transaction.\nTask: Add deleted_at to customers and make listCustomers, findByEmail and getCustomer ignore soft-deleted rows.\nConstraints: One new migration file; do not edit old migrations. Placeholders only. No new packages. Do not change function signatures.\nAcceptance criteria:\n- After the migration, existing rows have deleted_at NULL.\n- The three functions never return a row whose deleted_at is set.\n- Two live customers cannot share an email; a live customer may share an email with a deleted one.\n- The migration can be run on a copy of production data without failing.\nExamples: customers ana@x.com (deleted) and ana@x.com (live) can coexist; inserting a second live ana@x.com fails with a constraint error.\nNon-goals: No delete endpoint, no restore, no UI, no purge job, no changes to the other twelve queries yet.\n\nVerification before step 2: read the migration and the three query diffs line by line; run the migration against a copy of real data; write tests for the three criteria myself (including the duplicate-email pair) and see them pass; grep for every other query on customers and list them as the scope of the next step, so none is silently left showing deleted rows.',
    rubric: rubric([
      ['own-decisions', 'Lists at least two design decisions kept by the human (for example timestamp vs boolean, what happens to email uniqueness, default visibility) with a reason for each.'],
      ['uniqueness', 'Addresses the interaction between soft delete and the UNIQUE(email) constraint explicitly.'],
      ['small-first-step', 'The first-step brief covers a deliberately small slice (for example schema plus a few queries) and does not ask for the whole feature.'],
      ['criteria', 'The brief has at least three acceptance criteria that can each be checked by running a query or test.'],
      ['non-goals', 'Non-goals name the later steps (endpoint, restore, UI, remaining queries) so the first change cannot grow into them.'],
      ['verification', 'The verification plan includes reading the diff and running checks the author wrote or chose, not only trusting a report that it works.'],
      ['remaining-readers', 'Recognises that queries not yet updated would still show deleted customers and plans how to find them.'],
    ]),
    hints: ['Which choices would be expensive to reverse once data exists? Those are yours.', 'What does `UNIQUE(email)` mean when a deleted customer signs up again?', 'A good first step can be verified without the UI existing.'],
    explanation: 'Soft delete looks like one column but changes the meaning of every read and of the uniqueness rule. Those are design decisions with product consequences, so the human makes them and writes them into the brief as constraints. Slicing the work so that the first step is only schema plus three queries keeps the diff small enough to read fully, and the verification plan is what turns "it says it works" into evidence.',
  }),
]);

// ---------------------------------------------------------------------------------------------
// Lesson 2: context, non-goals, and what not to delegate
// ---------------------------------------------------------------------------------------------

const delegateMd = `
## Context, non-goals, and what not to delegate

A brief answers "what should be built". Two questions come before it: **what does the implementer need to see**, and **should this be delegated at all**?

### Show, don't describe

An assistant only knows the parts of your codebase that are in front of it. If your project has a \`requireRole\` middleware, a \`Result\` type, or a rule that money is integer cents, the generated code will follow those only when they are shown or stated. Otherwise it produces something generic and plausible: a new helper that duplicates yours, floats for money, a different error shape. Naming one existing function to imitate ("follow \`listCustomers\`") is usually worth more than a paragraph of style rules.

### Non-goals prevent helpful damage

Generated changes tend to grow: a rename here, a "small refactor" there, an extra option nobody asked for. Each addition is more to review and more that can break. Non-goals say where the change stops.

### The delegation test

Before handing work over, ask one thing: **can I verify the result?** Not "can it be generated", since almost anything can, but: will I be able to tell a correct result from a plausible wrong one, at a cost I am willing to pay?

| Situation | Sensible posture |
|---|---|
| Clear spec, cheap to test (a formatter, a mapper, a migration of test fixtures) | Delegate; verify with tests and a read of the diff |
| Clear spec, security or money involved | Delegate a draft; review every line, write the tests yourself |
| The ask is still fuzzy | Clarify first; a vague ask produces a confident guess |
| A design decision (data model, API shape, trade-off) | Decide yourself; ask for options if useful, then delegate the implementation |
| Irreversible action on real data (deleting rows, force-pushing, running a migration in production) | Do it yourself, deliberately |

### Worked example

Three tickets arrive. (1) "Convert the date helpers to accept ISO strings": the spec is clear and there are 40 unit tests, so delegate and let the tests judge. (2) "Decide how refunds are represented": this is a data-model decision that every later feature builds on, so write the decision down yourself, and only then delegate the code. (3) "Clean up the duplicate customer rows in production": the action cannot be undone and nobody can review 3,000 row deletions after the fact, so a human runs it, with a backup, from a query they have read.

Walk through what separates them: ticket 1 has a cheap, trustworthy check; ticket 2 has no "correct" answer to check against, only consequences to own; ticket 3 has a cost of error that review cannot recover.

### Common mistakes

- Delegating a decision by accident: asking for "a refunds feature" and discovering the schema was chosen for you.
- Delegating work you could not review, because it is in a language or area you do not understand. You are still accountable for it.
- Pasting no code and expecting the result to match your conventions.
- Leaving out non-goals, then spending the review separating the requested change from the unrequested ones.
`;

const delegate = lesson('what-to-delegate', 'Context, Non-goals & What Not to Delegate', delegateMd, [
  quiz({
    slug: 'quiz-good-fit', title: 'A good fit for delegation',
    prompt: 'Which of these tasks is the best candidate to hand to an assistant with light supervision? (The project has a thorough test suite.)',
    options: [
      'Choosing whether prices are stored per product or per variant',
      'Running the script that merges duplicate accounts in production',
      'Converting 30 test helpers from callbacks to async/await',
      'Deciding which roles may see salary fields in the HR module',
    ],
    answer: 2,
    hints: ['Which one has a clear spec and a cheap, trustworthy way to check the result?'],
    explanation: 'The helper conversion is mechanical, well specified, and the existing tests tell you whether behaviour changed. The other three are a data-model decision, an irreversible action on real data, and an access-policy decision: each has consequences that someone must own, and none has a test that could say "correct".',
  }),
  quiz({
    slug: 'quiz-delegation-test', title: 'The delegation test',
    prompt: 'What is the single most useful question to ask before delegating a piece of work to an assistant?',
    options: ['Could the assistant produce code for this at all?', 'Can I tell a correct result from a plausible wrong one?', 'Would writing it by hand take longer than ten minutes?', 'Has anyone on the team delegated something like it before?'],
    answer: 1,
    hints: ['Almost anything can be generated. What limits what you can safely merge?'],
    explanation: 'Generation is rarely the bottleneck; verification is. If you cannot distinguish a right answer from a convincing wrong one, the time saved writing is lost (or worse, the wrong answer ships). Speed of typing and precedent do not change who is accountable for the merged code.',
  }),
  matchEx({
    slug: 'match-posture', title: 'Task → posture',
    prompt: 'Match each task to the most sensible way of involving an assistant.',
    pairs: [
      ['Rename a prop across 12 components; type-checker and tests exist', 'Delegate, let tooling verify'],
      ['Implement the password-reset token check from a written spec', 'Delegate a draft, review every line'],
      ['"Improve the dashboard"', 'Clarify the ask first'],
      ['Choose between one `addresses` table or columns on `customers`', 'Decide yourself, then delegate'],
      ['Drop the old `legacy_orders` table in production', 'Do it yourself, deliberately'],
    ],
    hints: ['Sort by: how clear is the ask, how costly is a mistake, can it be undone?'],
    explanation: 'The posture follows from three properties of the task: how clear the spec is, how expensive an undetected mistake would be, and whether the action can be undone. Security-sensitive code can still be drafted by an assistant, but it earns a line-by-line review; a vague ask must be sharpened before anyone implements it.',
  }),
  flashcard({
    slug: 'card-accountability', front: 'An assistant wrote the code and the tests, and you merged the pull request. Who is accountable for the bug it causes?',
    back: 'You are (and your team, under its normal review rules). Authorship by a tool does not move responsibility for merged code.',
    explanation: 'This is the stance of the whole course: assistants are fast and plausible, and sometimes wrong, so the durable skills are specifying, reviewing and verifying.',
  }),
  flashcard({
    slug: 'card-show-code', front: 'Why name an existing function to imitate ("follow `listCustomers`") in a brief?',
    back: 'The assistant only knows the code it is shown. An example from your codebase carries your conventions (error shape, naming, helpers) better than a description of them.',
    explanation: 'Without it, the result is generic: plausible code that ignores your helpers and duplicates what already exists.',
  }),
  fnEx({
    slug: 'triage-task', title: 'One team\'s delegation checklist', fn: 'delegationPosture',
    prompt: 'A team wrote its delegation rule down as a function (this is one team\'s checklist, not a universal law).\n\nWrite `delegationPosture(task)` where `task` is `{ specClear, reversible, verifiable, sensitive }` (all booleans). Return the **first** matching posture:\n\n1. not `reversible` → `"do-it-yourself"`\n2. not `specClear` → `"clarify-first"`\n3. not `verifiable` → `"keep"` (you could not check the result)\n4. `sensitive` (auth, money, personal data) → `"delegate-and-review-every-line"`\n5. otherwise → `"delegate-and-test"`',
    starter: S('delegationPosture(task)'),
    solution: `export function delegationPosture(task) {
  if (!task.reversible) return 'do-it-yourself';
  if (!task.specClear) return 'clarify-first';
  if (!task.verifiable) return 'keep';
  if (task.sensitive) return 'delegate-and-review-every-line';
  return 'delegate-and-test';
}
`,
    cases: [
      { args: [{ specClear: true, reversible: true, verifiable: true, sensitive: false }], expect: 'delegate-and-test' },
      { args: [{ specClear: true, reversible: true, verifiable: true, sensitive: true }], expect: 'delegate-and-review-every-line' },
      { args: [{ specClear: true, reversible: true, verifiable: false, sensitive: true }], expect: 'keep' },
      { args: [{ specClear: false, reversible: true, verifiable: false, sensitive: false }], expect: 'clarify-first' },
      { args: [{ specClear: false, reversible: false, verifiable: true, sensitive: false }], expect: 'do-it-yourself' },
      { args: [{ specClear: true, reversible: false, verifiable: true, sensitive: true }], expect: 'do-it-yourself' },
      { args: [{ specClear: false, reversible: true, verifiable: true, sensitive: true }], expect: 'clarify-first' },
    ],
    hints: ['The rules are ordered: the first one that matches wins, so check them top to bottom with early returns.', 'Irreversibility is checked before everything else: an unclear, irreversible task is still `"do-it-yourself"`, not `"clarify-first"`.'],
    explanation: 'Early returns encode the priority order directly. Irreversibility dominates because no review can undo it; clarity comes next because nothing can be verified against an unclear ask; verifiability decides whether delegation is safe at all; sensitivity only changes *how closely* you review. A sensitive task is not automatically off limits, it just costs a full read.',
  }),
  fillEx({
    slug: 'fill-non-goals', title: 'Fence the change', mode: 'text',
    prompt: 'Complete the sentences about scope.',
    template: 'A ___ limits how the solution may be built ("no new packages").\nA ___ removes work from scope entirely ("no changes to the login page").\nThe question to ask before delegating is whether you can ___ the result.',
    blanks: [['constraint'], ['non-goal', 'nongoal', 'non goal'], ['verify', 'check', 'test']],
    hints: ['One limits *how*, the other limits *what*.'],
    explanation: 'Constraints shape the solution; non-goals bound the change. Both make the returned diff smaller and the review faster. Verification is the test for delegation because a result you cannot check is a result you cannot responsibly merge.',
  }),
  quiz({
    slug: 'quiz-missing-context', title: 'Why did it ignore our helper?',
    prompt: 'You asked an assistant for "an endpoint that returns the current user\'s invoices". The result works, but it parses the session cookie by hand instead of using your `requireUser` middleware. What is the most likely cause?',
    options: ['The middleware was never shown or mentioned in the ask', 'The assistant judged the middleware to be poorly written', 'Hand-parsing cookies is the standard Express approach', 'The middleware has a bug that the assistant detected'],
    answer: 0,
    hints: ['What did the assistant know about your project?'],
    explanation: 'Generated code is built from what the assistant was given plus what is generally likely. A project-specific helper that was never shown does not exist from its point of view, so it writes a generic substitute. The fix is in the brief: include the middleware, or one route that uses it, as context.',
  }),
  quiz({
    slug: 'quiz-prose-vs-example', title: 'When the example disagrees',
    prompt: 'Your brief says "names are sorted alphabetically", and its example shows `["bob", "Ana", "carl"] → ["Ana", "bob", "carl"]`. A plain `.sort()` in JavaScript would give `["Ana", "bob", "carl"]` here, but puts `"Zed"` before `"ana"`. What should you do before sending the brief?',
    options: ['Nothing: one example is always enough to define sorting', 'Delete the example so that it cannot confuse the reader', 'Add an example that separates the two readings', 'Ask for both behaviours behind a configuration flag'],
    answer: 2,
    hints: ['Does the current example distinguish case-sensitive from case-insensitive order?'],
    explanation: 'The existing example passes under both a case-sensitive and a case-insensitive sort, so it does not pin the behaviour down. An example earns its place by separating the intended behaviour from the likely wrong one: `["Zed", "ana"] → ["ana", "Zed"]` does that. Removing examples or adding flags only moves the ambiguity around.',
  }),
  parsonsEx({
    slug: 'parsons-bug-brief', title: 'Assemble a bug-fix brief',
    prompt: 'A bug-fix ask needs slightly different parts. Arrange these lines in the order: Symptom, Reproduction, Expected, Where to look, Constraints, Done when.',
    lines: [
      'Symptom: The invoice total on the PDF is one cent lower than on the screen for some invoices.',
      'Reproduce: Invoice with lines 0.105 x 3 and tax 7.5%; the screen shows 0.34, the PDF shows 0.33.',
      'Expected: Both show 0.34, rounding half up once, on the final total.',
      'Where: src/pdf/invoiceTotals.js rounds each line; src/ui/totals.js rounds only the sum.',
      'Constraints: Do not change src/ui/totals.js or any stored amounts.',
      'Done when: a test with the invoice above passes, and the existing PDF tests still pass.',
    ],
    hints: ['Describe what is wrong before saying where to look.', 'The last line is the check you will run.'],
    explanation: 'A bug brief leads with the observable symptom and an exact reproduction, because a fix that was never run against the failing case is a guess. "Expected" removes the question of which of the two behaviours is right, and "Done when" names the evidence you will ask for: a test that fails before the fix and passes after.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-delegated-decision', title: 'The decision that slipped out', format: 'pr-review',
    prompt: 'This brief looks complete, but one line hands a product decision to whoever implements it. The team later found that refunds had been modelled in a way finance could not reconcile. Click the line that delegates a decision instead of stating one.',
    code: [
      'Context: Express + SQLite. Orders are in the orders table; amounts are integer cents.',
      'Task: Let admins refund an order from the order detail screen.',
      'Constraints: Placeholders only. No new packages.',
      'Data model: Store refunds in whatever way is simplest.',
      'Acceptance: A refunded order shows "Refunded" and the refund date.',
      'Acceptance: A non-admin gets 403.',
      'Non-goals: No partial refunds. No emails.',
    ].join('\n'),
    bugLines: [4],
    hints: ['Which line would two implementers satisfy with incompatible database schemas?'],
    explanation: '"Whatever is simplest" lets the implementer choose between a status flag on the order, a negative order, or a refunds table, and that choice determines what finance can report on later. It is a design decision with long-lived consequences, so the brief should state it ("a refunds table with order_id, amount_cents, created_at, created_by").',
    skills: ['schema-design'],
  }),
  stepsEx({
    slug: 'steps-what-to-show', title: 'Worked example: choosing the context',
    prompt: 'You want an assistant to add a `PATCH /tasks/:id` handler to an existing Express API. Decide what to show it.',
    steps: [
      { text: 'The repository has 400 files. You cannot (and should not) paste all of it. The handler must validate the body, check that the task belongs to the caller\'s team, update it and return it.',
        question: 'Which single file is the most valuable context?', options: ['The project README and its contribution guidelines', 'The existing `PATCH /projects/:id` handler', 'The package lockfile', 'The CSS for the task list'], answer: 1 },
      { text: 'The sibling handler shows, in one file, how this codebase validates, how it scopes by team, what its error responses look like, and how it calls the repository. A request to "follow `patchProject`" transfers all of that at once.\n\nNext: the handler will call `taskRepo`.',
        question: 'What should you include about `taskRepo`?', options: ['Nothing; the assistant can guess its methods', 'The signatures of the functions that exist', 'Every repository file in the project'], answer: 1 },
      { text: 'Signatures (`getTask(db, teamId, id)`, `updateTask(db, teamId, id, fields)`) are enough, and they prevent the most common failure here: calls to plausible methods that **do not exist** in your repository, such as `taskRepo.findByIdAndUpdate`.\n\nLast: the test file.',
        question: 'Why mention how tests are run?', options: ['So "done" means something you can run', 'Because tests make prompts longer', 'So the assistant can skip writing tests'], answer: 0 },
      { text: 'Stating the test command and one existing test as a model means the change arrives with tests in your style, and "done" is defined by something you can run. The context is three small things: one sibling handler, the repository signatures, one test. All of it is your own team\'s code that you are allowed to share with the tool, and none of it contains credentials or customer data.' },
    ],
    hints: ['Prefer the smallest piece of code that demonstrates the convention.'],
    explanation: 'Good context is selective: one sibling that demonstrates the conventions, the real signatures of what will be called, and how success is checked. Showing real signatures matters most, because an assistant that has not seen them will fill the gap with likely-sounding method names.',
  }),
  writtenEx({
    slug: 'rewrite-login-bug', title: 'Rewrite a weak prompt: the login bug', difficulty: 2, format: 'debugging',
    prompt: 'A teammate wants to send this to an assistant:\n\n> Users say login is broken sometimes. Please fix.\n\nFacts from the support channel: it only happens to users whose email was entered with capital letters at sign-up (for example `Ana@Example.com`); they get "invalid credentials" when typing their email in lowercase. The login handler is `src/routes/auth.js`, the lookup is `findByEmail` in `src/repo/users.js`. Sign-up stores the email exactly as typed. Nobody has reproduced it in a test yet.\n\nRewrite the prompt as a bug-fix brief (Symptom, Reproduction, Expected, Where to look, Constraints, Done when).',
    starter: 'Symptom:\n\nReproduction:\n\nExpected:\n\nWhere to look:\n\nConstraints:\n\nDone when:\n',
    solution: 'Symptom: Some users get "invalid credentials" with the correct password.\n\nReproduction: Sign up as Ana@Example.com with password pw. Log in with ana@example.com and pw -> 401 invalid credentials. Logging in with Ana@Example.com works.\n\nExpected: Email matching at login is case-insensitive; both spellings log the user in.\n\nWhere to look: findByEmail in src/repo/users.js compares the email exactly; sign-up in src/routes/auth.js stores it as typed.\n\nConstraints: Do not change password hashing or the session code. Do not rewrite stored emails in this change (existing rows keep their casing; normalising stored data is a separate, reviewed migration). Placeholders only in SQL.\n\nDone when: a new test that signs up with Ana@Example.com and logs in with ana@example.com fails before the change and passes after it, and the existing auth tests pass. Show the test output.',
    rubric: rubric([
      ['symptom', 'States the observable symptom (wrong "invalid credentials") rather than "login is broken".'],
      ['repro', 'Gives exact reproduction steps with the mixed-case email and the lowercase login attempt.'],
      ['expected', 'States the expected behaviour: case-insensitive email matching.'],
      ['where', 'Points at findByEmail / the auth route as the place to look.'],
      ['constraints', 'Includes at least one constraint or non-goal that keeps the fix from spreading (for example: no data rewrite, no changes to hashing).'],
      ['red-green', 'Defines done as a test that fails before the fix and passes after, plus the existing tests.'],
    ]),
    hints: ['"Sometimes" is a symptom of a missing reproduction. What do the affected users have in common?', 'What evidence would convince you the fix works?'],
    explanation: 'The original prompt contains no reproduction, so any change could be offered as the fix. The rewrite carries the one fact that matters (mixed-case sign-up, lowercase login), states which behaviour is correct, and asks for red-then-green evidence. The constraint about stored emails keeps a data migration, which deserves its own review, out of a bug fix.',
  }),
]);

export default module_(M, 'Specifying Work', [briefs, delegate]);
