import { lesson, module_, quiz, matchEx, stepsEx, outputEx, writtenEx, retrieve, code } from '../_lib.mjs';
import { testEx } from '../_testing.mjs';
import { fence } from '../_reading.mjs';
import { EXPLAIN_BACKS } from './explain-backs.mjs';

// AI-assisted development (73), module 2: writing a precise task brief (c20, wave 15).

const DUE_PATCH = code`
  export function applyDuePatch(task, body, user) {
    if (!task || task.ownerId !== user.id) return { status: 404 };
    if (!('due' in body)) return { status: 422, error: 'due_required' };
    const due = body.due;
    if (due === null) return { status: 200, task: { ...task, due: null } };
    if (typeof due !== 'string' || !isCalendarDate(due)) return { status: 422, error: 'invalid_due' };
    return { status: 200, task: { ...task, due } };
  }

  export function isCalendarDate(s) {
    const m = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(s);
    if (!m) return false;
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const dt = new Date(Date.UTC(y, mo - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
  }
`;

const lessonMd = `
## Writing a precise task brief

An assistant can only build what the brief says, plus whatever it guesses for everything the brief leaves out. Its guesses are plausible and generic: 403 where your house uses 404, \`Date.parse\` where you need a strict calendar check, a new helper where the module already has one. **Brief quality decides output quality**, and the cheapest review is the one you do before any code exists.

> **Recap.** House conventions decide the answers a brief must state: a record that is not yours answers 404 like a missing one ([Ownership and guards](/lesson/auth-flows/authorization/ownership-and-guards)), and a body that breaks a field rule answers 422. A brief that leaves them out gets the assistant's default instead.

### The five parts of a brief

1. **Goal.** One sentence of behaviour, from the caller's side: "PATCH /tasks/:id accepts \`due\` to set or clear a due date."
2. **Context.** The files involved, one example of the house pattern to copy (an existing PATCH handler), and for a bug the exact error output. The assistant cannot see what you do not give it.
3. **Constraints.** House conventions (404 for not yours, 422 \`{ error }\` codes), no new dependencies, keep the existing function signatures.
4. **Acceptance checks.** The tests that decide "done", edge cases included: \`2026-02-30\` is rejected, \`null\` clears the date, other fields are untouched, another user's task answers 404. Better still, write them as tests first.
5. **Out of scope.** What not to touch: the migration files, the list endpoint, the test helpers.

### Worked example

A vague brief, and the same brief made precise:

${fence(`Vague:   Add due dates to tasks. Validate the date.

Precise: Goal: PATCH /tasks/:id accepts { due: "YYYY-MM-DD" | null } and sets or clears task.due.
         Context: tasks/patch.js (copy the shape of applyTitlePatch); house conventions in docs/api.md.
         Constraints: 404 for missing or not yours; 422 { error: "invalid_due" } for a bad date;
                      no new dependencies (no date library); keep applyTitlePatch unchanged.
         Acceptance: 2026-02-28 accepted; 2026-02-30, 2026-13-01 and "2026-03-01T10:00" rejected with 422;
                     null clears; title and other fields unchanged; another user's task answers 404.
         Out of scope: migrations, the list endpoint, test helpers.`, 'text')}

Read the vague one the way the assistant must: "validate the date" usually becomes \`!Number.isNaN(Date.parse(s))\`, which accepts \`2026-02-30\` (it rolls over to 2 March) and datetime strings. Nothing in the brief says what "not yours" answers, so you get 403, and nothing says what to leave alone, so you may get a date library and a rewritten title patch. Every line of the precise brief removes one of those guesses, and the acceptance line is what you will check the result against.

### When the result fails: feed back the failure

When generated code fails, send back the **exact** failing test output (the test name, expected and actual values, the stack line), not "it does not work". A precise failure gets a precise fix; a vague complaint gets a rewrite that may break what already worked.

### Common mistakes

- Stating the goal but not the acceptance checks, so "done" means "it compiles".
- Leaving out the house example, so the assistant invents a new pattern next to the existing one.
- Forgetting "out of scope", then reviewing changes to files that had nothing to do with the ticket.
- Answering a failure with "still broken" instead of the failing output.
`;

const quizNotYours = retrieve('auth-flows/authorization/not-yours-is-404', quiz({
  slug: 'quiz-brief-not-yours', title: 'What the brief should have said', difficulty: 1, tier: 'core', skills: ['ai-assisted-dev', 'authorization'],
  prompt: 'Your brief said "return an error if the user does not own the task". The generated handler answers `403 Forbidden` for someone else\'s task and `404` for a missing one. Under the house convention, what should the brief have said?',
  options: [
    'Answer 403 for both, so a caller always knows that access was refused',
    'Answer 404 for both, so a caller cannot tell which task ids exist',
    'Answer 401 for both, since the caller is not allowed to see the task',
    'Answer 403 for not yours and 410 Gone for missing, to be more precise',
  ],
  answer: 1,
  hints: ['What could a caller learn by trying ids 1, 2, 3… if the two answers differed?'],
  explanation: 'The house rule is 404 for missing **and** for not yours, so ids do not leak. "Return an error" left the status to the assistant, and 403 is its common default. A brief states the convention ("404 for missing or not yours"), because the assistant cannot know your house rules unless you give them.',
}));

const quizContext = quiz({
  slug: 'quiz-missing-context', title: 'A new pattern next to the old one', difficulty: 1, skills: ['ai-assisted-dev'],
  prompt: 'The generated PATCH handler parses the body by hand and writes SQL inline, while every other handler in the module calls `parseBody(schema)` and the repository. What was most likely missing from the brief?',
  options: [
    'A stricter instruction to follow best practices and keep the code clean',
    'The full database schema and every column type in the tasks table',
    'A request to add comments explaining every design decision it made',
    'The relevant files and one existing handler to copy',
  ],
  answer: 3,
  hints: ['How would the assistant know that `parseBody` and the repository exist?'],
  explanation: 'The assistant writes the most common pattern it knows unless it sees yours. Naming the files and pasting one existing handler as the example ("copy the shape of applyTitlePatch") is the cheapest way to get code in the house style. "Best practices" is not a pattern, and the schema alone does not show how handlers are structured.',
});

const quizFeedBack = quiz({
  slug: 'quiz-feed-back-failure', title: 'The generated fix fails two tests', difficulty: 1, tier: 'core', skills: ['ai-assisted-dev', 'testing'],
  prompt: 'The generated change fails 2 of 9 tests. Which follow-up gets the most precise fix?',
  options: [
    '"Two tests fail, please fix the code until everything passes"',
    '"It is still broken. Please try again and be more careful"',
    'The failing tests\' names with expected and actual values',
    'The whole test file again, with a request to rewrite the module',
  ],
  answer: 2,
  hints: ['What does the assistant need in order to know which behaviour is wrong?'],
  explanation: 'Failing output (`invalid_due expected, got status 200` for `2026-02-30`) names the exact behaviour that is wrong, so the fix can be local. "Still broken" and "fix it" carry no information, and asking for a rewrite risks breaking the seven tests that already pass.',
});

const quizFailureLine = quiz({
  slug: 'quiz-useful-failure-line', title: 'Which part of the output to send back', difficulty: 2, skills: ['ai-assisted-dev', 'testing'],
  prompt: 'The test run prints 60 lines: a banner, 7 passing tests, then `✖ rejects impossible dates`, `AssertionError: Expected values to be strictly deep-equal: + { status: 200, … } - { status: 422, error: \'invalid_due\' }`, a stack trace and a summary. What do you paste into your follow-up?',
  options: [
    'The summary line, "1 failing", which says how many tests need fixing',
    'The banner and every passing test, so it knows what already works',
    'The failing test\'s name, its assertion diff and the top stack line',
    'Nothing from the output: describe in your own words what feels wrong',
  ],
  answer: 2,
  hints: ['Which lines say which behaviour is wrong, and where?'],
  explanation: 'The test name says which acceptance check failed, the assertion diff says what came back instead (200 where 422 was expected), and the top stack line says where. That is everything a precise fix needs. A count of failures, the passing tests or a paraphrase carry none of it.',
});

const quizOutOfScope = quiz({
  slug: 'quiz-out-of-scope', title: 'Why "out of scope" belongs in a brief', difficulty: 1, skills: ['ai-assisted-dev'],
  prompt: 'Why does a precise brief list the files and areas the assistant must **not** touch?',
  options: [
    'Assistants refuse to edit any file that the brief does not mention by name',
    'It keeps the diff to the ticket, so you review only what you asked for',
    'Listing the files makes the generated code run faster once it is in production',
    'It lets the assistant skip writing tests for the untouched files',
  ],
  answer: 1,
  hints: ['What happens to review effort when a diff touches files outside the ticket?'],
  explanation: 'Without limits an assistant "improves" nearby code: it reformats a helper, upgrades a dependency, rewrites a test. Every extra file is more to review and another place for an unrequested behaviour change. Saying what not to touch keeps the change reviewable and on topic.',
});

const outputDateParse = outputEx({
  slug: 'output-vague-date-check', title: 'What "validate the date" became', difficulty: 2, skills: ['ai-assisted-dev', 'crud-validation'],
  prompt: 'The vague brief said only "validate the date". This is the check that came back. Predict exactly what it prints.',
  code: code`
    const isValidDue = (s) => typeof s === 'string' && !Number.isNaN(Date.parse(s));

    for (const s of ['2026-02-28', '2026-02-30', '2026-13-01', '2026-03-01T10:00']) {
      console.log(s, isValidDue(s));
    }
  `,
  hints: ['`Date.parse` accepts any day from 1 to 31 in the date-only ISO format.', 'It also accepts a date with a time.'],
  explanation: 'V8 parses `2026-02-30` as a real instant (it rolls over to 2 March), so it is "valid"; only an impossible month such as 13 gives `NaN`. Datetime strings parse too. That is why the acceptance checks in a brief list the edge cases: `2026-02-30` and `"2026-03-01T10:00"` must be rejected, and only a test or a written check says so.',
});

const testDuePatch = testEx({
  slug: 'test-due-patch-acceptance', title: 'Write the acceptance checks as tests', difficulty: 2, tier: 'core', subject: 'patch.js',
  skills: ['ai-assisted-dev', 'testing', 'crud-validation'],
  implementation: DUE_PATCH,
  bugs: [
    { name: 'accepts 2026-02-30 (rolls over to March)', replace: ['return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;', 'return !Number.isNaN(dt.getTime());'] },
    { name: 'rejects null instead of clearing the date', replace: ['if (due === null) return { status: 200, task: { ...task, due: null } };', "if (due === null) return { status: 422, error: 'invalid_due' };"] },
    { name: 'drops the other fields of the task', replace: ['return { status: 200, task: { ...task, due } };', 'return { status: 200, task: { id: task.id, due } };'] },
    { name: 'lets anyone patch any task', replace: ['if (!task || task.ownerId !== user.id) return { status: 404 };', 'if (!task) return { status: 404 };'] },
    { name: 'accepts a datetime string', replace: ['$/.exec(s);', '/.exec(s);'], hidden: true },
    { name: 'changes the caller\'s task object', replace: ['return { status: 200, task: { ...task, due } };', 'return { status: 200, task: Object.assign(task, { due }) };'], hidden: true },
  ],
  prompt: 'Before you hand the ticket to the assistant, turn the acceptance line of the brief into tests. `applyDuePatch(task, body, user)` answers `{ status, task? , error? }`: 2026-02-28 is accepted; 2026-02-30, 2026-13-01 and `"2026-03-01T10:00"` answer 422 `invalid_due`; `null` clears the date; every other field is kept and the caller\'s `task` object is not changed; another owner\'s task answers 404. The grader runs your tests against the reference version and against plausible generated versions that each miss one check.',
  solution: code`
    import { test } from 'node:test';
    import assert from 'node:assert/strict';
    import { applyDuePatch } from './patch.js';

    const task = Object.freeze({ id: 7, ownerId: 1, title: 'Ship', due: '2026-01-10' });
    const me = { id: 1 };

    test('a real calendar date is accepted and other fields are kept', () => {
      assert.deepEqual(applyDuePatch(task, { due: '2026-02-28' }, me), { status: 200, task: { id: 7, ownerId: 1, title: 'Ship', due: '2026-02-28' } });
    });

    test('impossible dates and datetimes answer 422', () => {
      for (const due of ['2026-02-30', '2026-13-01', '2026-03-01T10:00']) {
        assert.deepEqual(applyDuePatch(task, { due }, me), { status: 422, error: 'invalid_due' }, due);
      }
    });

    test('null clears the due date', () => {
      assert.equal(applyDuePatch(task, { due: null }, me).task.due, null);
    });

    test('another owner gets 404', () => {
      assert.deepEqual(applyDuePatch(task, { due: '2026-02-28' }, { id: 2 }), { status: 404 });
    });
  `,
  hints: ['One test per acceptance line; compare whole results with `deepEqual`, so a dropped field fails.', 'Freeze the input task: `Object.freeze` makes an in-place change throw or show up.', 'Loop over the three rejected strings.'],
  explanation: 'Each acceptance line of the brief becomes one test, and each test is aimed at a plausible way the generated code gets it wrong: a `Date` check that rolls Feb 30 over, `null` treated as invalid, a rebuilt object that drops fields, a missing owner check. Comparing whole results and freezing the input catch the two quiet ones. Tests written before the code are the brief\'s acceptance checks in a form nobody can argue with.',
});

const writeBrief = writtenEx({
  slug: 'write-brief-archive', title: 'Write the brief: archive completed tasks', difficulty: 2, tier: 'core', format: 'ticket', skills: ['ai-assisted-dev'],
  prompt: 'Write the brief you would give an assistant for this ticket: **"Users can archive all their completed tasks at once (POST /tasks/archive-done). Archived tasks disappear from the list but are kept in the database. Record each archived id in the audit log."** The code lives in `tasks/service.js` (it has `list`, `complete` and an injected `auditLog`), routes in `tasks/routes.js`, house rules in `docs/api.md`. Write it in five labelled parts: goal, context, constraints, acceptance checks, out of scope.',
  starter: 'Goal:\n\nContext:\n\nConstraints:\n\nAcceptance checks:\n\nOut of scope:\n',
  solution: 'Goal: POST /tasks/archive-done archives every completed task of the caller and answers 200 { archived: n }.\nContext: tasks/service.js (copy the shape of complete); tasks/routes.js; docs/api.md for statuses; the injected auditLog.write(id) is async.\nConstraints: scoped to req.user.id; await every audit write and archive only after they succeed; soft archive (archived = 1, no DELETE); no new dependencies; keep list and complete signatures.\nAcceptance checks: only the caller\'s done tasks are archived; another user\'s done tasks stay; archived tasks no longer appear in list; a failing audit write answers 500 and archives nothing; calling it twice archives 0 the second time.\nOut of scope: migrations (the archived column exists), the UI, test helpers, other endpoints.',
  rubric: [
    { id: 'goal', label: 'States the goal as caller-visible behaviour, including the response.' },
    { id: 'constraints', label: 'States constraints: owner scoping, awaited audit writes, soft archive, no new dependencies, house statuses.' },
    { id: 'acceptance', label: 'Lists acceptance checks that include edge cases (another user\'s tasks, a failing audit write, a repeat call).' },
    { id: 'out-of-scope', label: 'Says what not to touch (migrations, UI, other endpoints, test helpers).' },
  ],
  hints: ['Which guesses would the assistant make about scope, awaiting the audit log and hard vs soft delete?', 'For acceptance, think about the other user, the failing dependency and the second call.'],
  explanation: 'A good brief removes the guesses that produce plausible wrong code: who the archive applies to, whether audit writes are awaited, whether "archive" means DELETE. Its acceptance checks are the tests you will run, so writing them with edge cases is what makes the result checkable. Compare your out-of-scope list with what an eager assistant might "improve" on the way.',
});

const matchBrief = matchEx({
  slug: 'match-brief-parts', title: 'Brief part to example line', difficulty: 1, skills: ['ai-assisted-dev'],
  prompt: 'Match each part of a brief with the line that belongs in it.',
  pairs: [
    ['Goal', 'PATCH /tasks/:id sets or clears task.due'],
    ['Context', 'Copy the shape of applyTitlePatch in tasks/patch.js'],
    ['Constraints', 'No date library; 404 for missing or not yours'],
    ['Acceptance checks', '2026-02-30 answers 422 invalid_due'],
    ['Out of scope', 'Do not edit migrations or test helpers'],
  ],
  explanation: 'Each part answers a different question the assistant would otherwise guess: what to build, what it looks like here, which rules apply, how "done" is checked, and what to leave alone.',
});

const stepsBrief = stepsEx({
  slug: 'steps-tighten-brief', title: 'Tighten a vague brief, one guess at a time', difficulty: 2, skills: ['ai-assisted-dev'],
  steps: [
    { text: 'The brief reads: **"Add CSV export for tasks."** Read it as the assistant must: every gap is a guess.',
      question: 'Which gap is most likely to produce a data leak?',
      options: ['Which tasks are exported: every task, or only the caller\'s', 'Whether to separate the columns with commas or with semicolons', 'What to call the downloaded file when the user saves it'],
      answer: 0 },
    { text: 'Scope: "export my tasks" in a brief becomes "the caller\'s tasks, `owner_id = req.user.id`" in the constraints. An export that forgets the scope ships every user\'s tasks in one file. Next: what does a cell look like?',
      question: 'Which acceptance check guards the CSV format itself?',
      options: ['The file downloads without an error', 'A title with a comma and a quote round-trips', 'The export finishes in under a second for a thousand tasks'],
      answer: 1 },
    { text: 'A title such as `Fix "login", again` must be quoted and its quotes doubled, or the file splits it into extra columns. That is an edge case the assistant will not test unless the brief names it. Last: the boundaries.',
      question: 'What belongs under "out of scope" here?',
      options: ['The CSV quoting rules for commas', 'The list endpoint and its pagination', 'The owner scope of the export query'],
      answer: 1 },
    { text: 'The list endpoint already works; an export ticket has no reason to touch its pagination, so the brief says so. The brief now reads: goal (GET /tasks/export.csv streams the caller\'s tasks), context (routes file, the existing list query), constraints (owner scope, no new dependencies), acceptance (comma and quote round-trip, another user\'s tasks absent, header row), out of scope (list endpoint, UI).' },
  ],
  hints: ['For each gap, ask what the assistant would most likely choose and whether that choice would be wrong here.'],
  explanation: 'Tightening a brief is the same habit as reviewing a diff, done earlier: find the guesses that lead to plausible wrong code (scope, edge cases, unrelated edits) and close each one with a constraint or an acceptance check.',
});

const precise = lesson('precise-briefs', 'Writing a Precise Task Brief', lessonMd, [
  quizNotYours,
  quizContext,
  outputDateParse,
  quizFeedBack,
  quizFailureLine,
  quizOutOfScope,
  matchBrief,
  stepsBrief,
  testDuePatch,
  writeBrief,
  EXPLAIN_BACKS['task-briefs/precise-briefs'],
]);

export default module_('task-briefs', 'Writing Task Briefs', [precise]);
