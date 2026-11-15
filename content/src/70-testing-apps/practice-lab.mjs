import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// ---------------------------------------------------------------- Recall deck
const recall = lesson('recall-deck', 'Recall Deck', `
## Studying with flashcards

Flashcards train **retrieval**: pulling an idea out of memory, which strengthens it far more than reading it again. Answer out loud or on paper *before* you flip the card, then rate yourself honestly. "I sort of knew it" is a miss.

### Worked example

Front: *"A handler answers 403 for someone else's note. What must the test check besides the status?"* Before flipping, give the whole answer: "That nothing changed: read the note again as its owner and expect it to still exist, because a handler can delete first and refuse second." If you only said "the error body", you missed the part that catches the dangerous bug, so rate the card lower.

This deck covers the whole course: the four doubles and when they mislead, in-process HTTP tests, database tests and isolation, component queries and async UI, test levels, flakes, coverage and mutants.

### How to use it

Go through the deck once a day for a few days instead of five times in one sitting. When you miss a card, open the lesson it comes from and redo one exercise there; a missed card usually marks an idea you have read but not yet used.

### Common mistakes

- Flipping first and then deciding you knew it.
- Rating generously, so the scheduler stops showing you the cards you actually miss.
- Memorising the card's wording. Explain the idea with a different example instead.
`, [
  flashcard({ slug: 'card-lab-stub-vs-spy', front: 'Stub vs spy: which direction does each one face?', back: 'A **stub** feeds the code under test: it returns canned answers (indirect input). A **spy** observes what the code sends out: it records calls (indirect output). One double can do both, as `vi.fn()` / `jest.fn()` does.', explanation: 'Asking "do I need to feed the code or observe it?" picks the double.', skills: ['testing'] }),
  flashcard({ slug: 'card-lab-fake-vs-mock', front: 'Fake vs mock: what is the difference?', back: 'A **fake** is a small working implementation (a Map-backed repo): tests read its state afterwards. A **mock** is scripted with the calls it expects and fails by itself when the conversation differs. Fakes support state verification; mocks do interaction verification.', explanation: 'Fakes survive refactors better because they do not care how the code talks to them, only what ends up stored.', skills: ['testing'] }),
  flashcard({ slug: 'card-lab-state-vs-interaction', front: 'When is asserting on a recorded call the right primary assertion?', back: 'When the call **is** the outcome and leaves no state to read: sending an email, charging a card, publishing an event. Otherwise assert on the result or the stored state.', explanation: '"save was called once" passes when the wrong data was saved; the stored row does not lie.', skills: ['test-design'] }),
  flashcard({ slug: 'card-lab-fake-drift', front: 'What is fake drift, and what keeps it in check?', back: 'The fake and the real implementation stop agreeing (the real repo gains a unique constraint, the fake does not), so unit tests pass against behaviour production no longer has. A **contract test**, one suite run against both, catches it.', explanation: 'A fake is a second implementation and needs the same tests as the first.', skills: ['testing'] }),
  flashcard({ slug: 'card-lab-inject', front: 'What does an in-process request test (inject / supertest) exercise that a direct handler call does not?', back: 'Everything around the handler: routing and path params, middleware order (auth, validation), body serialisation, and the error middleware. It still skips the real network: TLS, proxies, browser behaviour.', explanation: 'It is the cheapest test that sees the app as wired together.', skills: ['http-semantics'] }),
  flashcard({ slug: 'card-lab-json-round-trip', front: 'Why should an HTTP test assert on the parsed response body and not on the object the handler built?', back: 'The body goes through JSON on the way out: a `Date` becomes a string, `undefined` fields vanish, class instances lose their type. Clients see the serialised form, so that is the contract.', explanation: 'The round trip is where "works in the handler" and "works for the client" diverge.', skills: ['http-semantics'] }),
  flashcard({ slug: 'card-lab-refusal-state', front: 'A handler answers 403 for someone else\'s note. What must the test check besides the status?', back: 'That **nothing changed**: read the note again as its owner and expect it to still be there. A handler that deletes first and checks ownership second returns a perfect 403.', explanation: 'Every refusal has two halves: the response, and unchanged data.', skills: ['authorization'] }),
  flashcard({ slug: 'card-lab-minimal-seed', front: 'What is a minimal seed for a query test?', back: 'One row per rule in the query, each chosen so a query that ignores that rule returns something different: a row to be excluded by each filter, and rows inserted in an order that disagrees with the expected sort.', explanation: 'A row with no reason to exist only makes the test harder to read.', skills: ['test-design'] }),
  flashcard({ slug: 'card-lab-rollback-limit', front: 'When can you not use "wrap the test in a transaction and roll back" for isolation?', back: 'When the code under test manages its own transaction (`BEGIN`/`COMMIT`) or uses a different connection. Use a fresh database per test (or savepoints) instead.', explanation: 'Plain transactions do not nest, and another connection cannot see uncommitted rows.', skills: ['sql-transactions'] }),
  flashcard({ slug: 'card-lab-polluter', front: 'A test passes alone and fails in the suite. What is the "polluter" and how do you find it?', back: 'The earlier test that leaves shared state behind. Find it by running suspect-then-victim pairs on a fresh state (or bisecting the tests that ran before the victim). Fix it with a known state per test.', explanation: 'The two-test reproduction turns an intermittent-looking failure into a deterministic one.', skills: ['debugging'] }),
  flashcard({ slug: 'card-lab-query-priority', front: 'In what order should you prefer component-test queries?', back: 'By **role** (with accessible name) first, then by **label** for form fields, then by **text**; a test id only as a last resort. The order follows what users and assistive technology perceive.', explanation: 'If no user-facing query can find an element, that is often an accessibility gap in the component.', skills: ['aria'] }),
  flashcard({ slug: 'card-lab-snapshot-rot', front: 'Why do large snapshot tests rot?', back: 'They fail on every markup change, relevant or not, and the fix is a one-command update. Large diffs are approved unread, after which the snapshot just records the latest output and can no longer catch a regression.', explanation: 'A test that is routinely regenerated asserts nothing.', skills: ['test-design'] }),
  flashcard({ slug: 'card-lab-find-vs-sleep', front: 'Why wait with `findBy` (or `waitFor`) and not a fixed sleep?', back: 'A sleep guesses a duration: too short on a slow machine (flaky), wasted on a fast one (slow). Waiting for the **condition** finishes as soon as it is true and fails only after a real timeout.', explanation: 'With an injected scheduler the wait takes no real time at all.', skills: ['async-control-flow'] }),
  flashcard({ slug: 'card-lab-cheapest-level', front: 'What single question decides the level a test belongs at?', back: '"What is the **cheapest** level that can catch this bug?" Pure logic: unit. Wiring, queries, rendering: integration. Only what needs the full stack: a few end-to-end journeys.', explanation: 'The pyramid and the trophy are both summaries of this question for different kinds of code.', skills: ['test-design'] }),
  flashcard({ slug: 'card-lab-page-object', front: 'What is a page object and what does it buy an end-to-end suite?', back: 'A small object per screen that hides *how* to operate it (labels, buttons, locators) behind methods named for *what the user does* (`login(email, password)`). A UI change then edits one object instead of every test.', explanation: 'It also makes journey tests read like user stories.', skills: ['design-patterns'] }),
  flashcard({ slug: 'card-lab-mutant-survives', front: 'A mutant survives. What are the two possible explanations?', back: 'Either the suite is missing a test (often a boundary or a branch nobody asserts on), or the mutant is **equivalent**: it changes the code but not the behaviour, so no test could kill it.', explanation: 'Survivors are a reading list, not a score to maximise.', skills: ['test-design'] }),
]);

// ---------------------------------------------------------------- Parsons
const parsons = lesson('parsons', 'Parsons Problems', `
## Studying with Parsons problems

A Parsons problem gives you the right lines in the wrong order. You practise the **structure** of a solution without the cost of typing it, which is ideal for test code: tests have a strong shape (arrange, act, assert) and most mistakes are things in the wrong place.

### Worked example

Scrambled lines for a refusal test:

~~~js
assert.equal(still.status, 200);
const res = await inject(app, { method: 'DELETE', url: '/notes/2', headers: asAna });
const still = await inject(app, { url: '/notes/2', headers: asBen });
assert.equal(res.status, 403);
~~~

Reason about dependencies, not about what "looks first". \`res\` must exist before its status is asserted. \`still\` is the read-back, so it comes after the delete attempt, and its assertion comes last. Order: request, assert 403, read back, assert 200. Say why each line needs the one before it.

Some problems include a **distractor**: a plausible line that does not belong, such as a request without \`await\`. Decide what is wrong with it before you leave it out.

### How to use it

Before dragging anything, find the first line (usually the \`test(\` or \`function\` header) and the last one. Then place the act line, and fit the arrange lines above it and the assertions below.

### Common mistakes

- Arranging by indentation alone without reading the lines.
- Putting an assertion before the action it checks.
- Keeping a distractor because it looks harmless.
`, [
  parsonsEx({
    slug: 'parsons-lab-create-spy',
    title: 'A spy from scratch',
    prompt: 'Arrange the lines into a spy that records each call before delegating.',
    lines: [
      'function createSpy(impl = () => undefined) {',
      '  const spy = (...args) => {',
      '    spy.calls.push(args);',
      '    return impl(...args);',
      '  };',
      '  spy.calls = [];',
      '  return spy;',
      '}',
    ],
    hints: ['Inside the arrow function: record, then delegate.', 'The `calls` array is attached after the function is defined and before it is returned.'],
    explanation: 'Pushing before calling `impl` keeps the record even when the implementation throws. `spy.calls` is attached to the function object once it exists, and only then is the spy returned.',
    skills: ['closures', 'testing'],
  }),
  parsonsEx({
    slug: 'parsons-lab-contract-test',
    title: 'A contract for two implementations',
    prompt: 'Arrange the lines into a contract function for a user repository.',
    lines: [
      'function userRepoContract(makeRepo) {',
      '  const repo = makeRepo();',
      "  const kai = repo.insert({ email: 'kai@example.test', name: 'Kai' });",
      "  assert.deepEqual(repo.findByEmail('kai@example.test'), kai);",
      "  assert.throws(() => repo.insert({ email: 'kai@example.test', name: 'Twin' }));",
      '}',
    ],
    distractors: ['  const repo = makeRepo;'],
    hints: ['The contract receives a factory and must call it.', 'The duplicate insert can only be rejected after the first insert.'],
    explanation: 'The contract creates its own empty repository from the factory, inserts once, reads back, then proves the second insert is refused. The distractor forgets to call the factory, so `repo.insert` would not exist.',
    skills: ['testing'],
  }),
  parsonsEx({
    slug: 'parsons-lab-unauthenticated',
    title: 'An unauthenticated request',
    prompt: 'Arrange the lines into a test that a request without credentials is refused properly.',
    lines: [
      "test('GET /me needs a token', async () => {",
      '  const app = buildApp();',
      "  const res = await inject(app, { url: '/me' });",
      "  assert.deepEqual([res.status, res.headers['www-authenticate']], [401, 'Bearer']);",
      '});',
    ],
    distractors: ["  assert.deepEqual([res.status, res.headers['WWW-Authenticate']], [401, 'Bearer']);"],
    hints: ['Response header names are lowercase.', 'The app is built before the request is sent.'],
    explanation: 'A fresh app, one awaited request, then status and challenge header checked together. The distractor reads the header with capital letters, which is `undefined` on a Node-style response.',
    skills: ['http-semantics', 'testing'],
  }),
  parsonsEx({
    slug: 'parsons-lab-refusal-read-back',
    title: 'Refusal plus read-back',
    prompt: 'Arrange the lines into a test that a member cannot delete someone else\'s note, and that the note survives.',
    lines: [
      "test('a member cannot delete another member\\'s note', async () => {",
      '  const app = buildApp();',
      "  let res = await inject(app, { method: 'DELETE', url: '/notes/2', headers: asAna });",
      '  assert.equal(res.status, 403);',
      "  res = await inject(app, { url: '/notes/2', headers: asBen });",
      '  assert.equal(res.status, 200);',
      '});',
    ],
    hints: ['The read-back happens after the refused delete.', 'Each response is asserted right after it is received.'],
    explanation: 'The first request is the refusal and the second proves the data is intact. Because `res` is reused, each assertion has to sit right after the request it checks: the 403 check before the read-back overwrites `res`, the 200 check after it.',
    skills: ['authorization', 'testing'],
  }),
  parsonsEx({
    slug: 'parsons-lab-with-rollback',
    title: 'Rollback isolation',
    prompt: 'Arrange the lines into a helper that runs a test body inside a transaction and always rolls back.',
    lines: [
      'function withRollback(db, fn) {',
      "  db.exec('BEGIN');",
      '  try {',
      '    return fn(db);',
      '  } finally {',
      "    db.exec('ROLLBACK');",
      '  }',
      '}',
    ],
    distractors: ["    db.exec('COMMIT');"],
    hints: ['The transaction starts before the `try`.', 'The cleanup must run on success and on failure.'],
    explanation: '`BEGIN` comes first, the body runs inside `try`, and `finally` rolls back whether the body returned or threw. A `COMMIT` would keep the test\'s writes, which is the opposite of isolation.',
    skills: ['sql-transactions'],
  }),
  parsonsEx({
    slug: 'parsons-lab-minimal-seed',
    title: 'A query test with a minimal seed',
    prompt: 'Arrange the lines into a test of `listOpenTasks`. The seed order matters: it must not match the expected output order.',
    lines: [
      "test('open tasks of the project, by position', () => {",
      '  const db = newDb(SCHEMA);',
      '  const make = makeFactory(db);',
      '  const project = make.project();',
      "  const later = make.task({ project_id: project.id, title: 'second', position: 2 });",
      "  make.task({ project_id: project.id, title: 'first', position: later.position - 1 });",
      "  assert.deepEqual(listOpenTasks(db, project.id).map((t) => t.title), ['first', 'second']);",
      '});',
    ],
    hints: ['Database, then factory, then the parent row, then its tasks.', 'Which task is inserted first so that a missing ORDER BY would show?'],
    explanation: 'Each line depends on the one before: the factory needs the database, tasks need the project. Inserting `second` before `first` makes insertion order disagree with position order, so a query without `ORDER BY position` fails the test.',
    skills: ['testing', 'test-design'],
  }),
  parsonsEx({
    slug: 'parsons-lab-form-test',
    title: 'Type, submit, assert',
    prompt: 'Arrange the lines into a component test for a task form.',
    lines: [
      "test('submitting calls onAdd with the trimmed title', () => {",
      '  const onAdd = createSpy();',
      '  const ui = render(AddTaskForm, { onAdd });',
      "  ui.type(ui.getByLabelText('Title'), ' Write tests ');",
      "  ui.click(ui.getByRole('button', { name: 'Add task' }));",
      "  assert.deepEqual(onAdd.calls, [['Write tests']]);",
      '});',
    ],
    distractors: ["  ui.click(ui.getByText('.submit-button'));"],
    hints: ['The spy must exist before it is passed as a prop.', 'A user types before submitting.'],
    explanation: 'The spy stands in for the parent, the user events drive the form, and the assertion reads the component\'s output to its parent. The distractor looks for an element whose text is a CSS selector, which no user could do.',
    skills: ['testing', 'forms'],
  }),
  parsonsEx({
    slug: 'parsons-lab-wait-for',
    title: 'Wait for a condition',
    prompt: 'Arrange the lines into a `waitFor` that retries a check on a virtual clock.',
    lines: [
      'async function waitFor(check, { advance, timeout = 1000, interval = 50 }) {',
      '  for (let waited = 0; ; waited += interval) {',
      '    try {',
      '      return await check();',
      '    } catch (error) {',
      '      if (waited >= timeout) throw error;',
      '      await advance(interval);',
      '    }',
      '  }',
      '}',
    ],
    hints: ['The loop header keeps the count of time waited.', 'In the catch block: give up if out of time, otherwise let time pass.'],
    explanation: 'Try the check; on failure either rethrow (deadline reached) or advance the clock, and the loop header adds the interval to the time waited. The timeout test comes before advancing so the final attempt happens exactly at the deadline.',
    skills: ['async-control-flow'],
  }),
]);

// ---------------------------------------------------------------- Fill in
const fillIn = lesson('fill-in', 'Fill in the Blanks', `
## Studying with completion problems

A completion problem shows a nearly finished solution with the decisive pieces removed. You spend your effort on exactly the decisions that matter: which status, which query variant, which assertion. Research on worked examples calls this *fading*: first you read complete examples, then you fill in parts, then you write the whole thing.

### Worked example

~~~js
const res = await inject(app, { url: '/me' });
assert.equal(res.status, ___);
assert.equal(res.headers['___'], 'Bearer');
~~~

Do not guess from the shape of the blank. Reconstruct the scenario: no \`authorization\` header was sent, so the user is unknown, which is **401** (403 would mean "known, but not allowed"). A 401 carries a challenge header, and response header names are lowercase: \`www-authenticate\`. Each blank is one decision you can justify in a sentence.

### How to use it

Read the whole snippet first, including the comments; later lines often determine earlier blanks. After checking your answers, cover the snippet and write it out from memory once. That last step turns recognition into recall.

### Common mistakes

- Filling blanks left to right without reading to the end.
- Typing something that "fits" without being able to say why the alternatives are wrong.
- Ignoring exact spelling: \`queryByRole\` and \`getByRole\` differ by one word and behave very differently.
`, [
  fillEx({
    slug: 'fill-lab-stub-result',
    title: 'Steer with a stub',
    prompt: 'Complete the test so the checkout sees a declined card and no receipt is sent.',
    template: code`
      const charge = () => ({ ok: ___ });
      const sendReceipt = createSpy();
      const result = checkout(cart, { charge, sendReceipt });
      assert.equal(result.status, 'declined');
      assert.deepEqual(sendReceipt.___, []);
    `,
    blanks: ['false', 'calls'],
    hints: ['The stub decides which branch runs; the spy shows what was sent.'],
    explanation: 'The stub returns a failed charge to steer checkout into the declined branch. The spy\'s `calls` array compared with `[]` is the precise form of "was never called".',
    skills: ['testing'],
  }),
  fillEx({
    slug: 'fill-lab-spy-whole-list',
    title: 'Count and arguments in one assertion',
    prompt: 'Assert that exactly one charge of 699 cents was made.',
    template: code`
      checkout(cart, payments);
      assert.___(payments.amounts, [___]);
    `,
    blanks: [['deepEqual', 'deepStrictEqual'], '699'],
    hints: ['Comparing the whole array checks its length too.'],
    explanation: 'A deep comparison with `[699]` fails for no charge, a wrong amount, and a double charge alike. A separate "was called" check would miss two of those three.',
    skills: ['testing'],
  }),
  fillEx({
    slug: 'fill-lab-inject-auth',
    title: 'An authenticated request',
    prompt: 'Send the delete as Ana and assert success with no body.',
    template: code`
      const res = await inject(app, {
        method: 'DELETE',
        url: '/notes/1',
        headers: { ___: 'Bearer tok-ana' },
      });
      assert.equal(res.status, ___);
      assert.equal(res.body, undefined);
    `,
    blanks: [['authorization', 'Authorization', "'authorization'", "'Authorization'", '"authorization"', '"Authorization"'], '204'],
    hints: ['Which header carries a bearer token?', 'Success with nothing to return.'],
    explanation: 'The token travels in the `Authorization` header. 204 No Content is the status for a successful request with an empty body, which is why the test also asserts that `body` is `undefined`.',
    skills: ['http-semantics', 'authentication'],
  }),
  fillEx({
    slug: 'fill-lab-created',
    title: 'A successful create',
    prompt: 'Assert the status and the header that says where the new task lives.',
    template: code`
      const res = await inject(app, { method: 'POST', url: '/tasks', body: { title: 'x' } });
      assert.equal(res.status, ___);
      assert.equal(res.headers.___, '/tasks/' + res.body.id);
    `,
    blanks: ['201', 'location'],
    hints: ['Created, and the header name is lowercase on the response object.'],
    explanation: '201 Created with a `Location` header pointing at the new resource. On the response object header names are lowercased, so the property is `location`.',
    skills: ['http-semantics'],
  }),
  fillEx({
    slug: 'fill-lab-constraint',
    title: 'Prove a constraint exists',
    prompt: 'Complete the test that an orphan task is rejected.',
    template: code`
      const db = newDb(SCHEMA);
      assert.___(() =>
        db.exec("INSERT INTO tasks (project_id, title, position) VALUES (999, 'orphan', 1)")
      );
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n, ___);
    `,
    blanks: ['throws', '0'],
    hints: ['The statement must fail, and leave nothing behind.'],
    explanation: '`assert.throws` fails the test if the insert is accepted, which is exactly the regression to catch. The count confirms the rejected row was not stored.',
    skills: ['schema-design', 'testing'],
  }),
  fillEx({
    slug: 'fill-lab-rollback',
    title: 'Clean up on every path',
    prompt: 'Complete the isolation helper.',
    template: code`
      function withRollback(db, fn) {
        db.exec('___');
        try {
          return fn(db);
        } ___ {
          db.exec('ROLLBACK');
        }
      }
    `,
    blanks: [['BEGIN', 'begin', 'BEGIN TRANSACTION'], 'finally'],
    hints: ['Which keyword runs after both a return and a throw?'],
    explanation: 'The transaction begins before the body and is rolled back in `finally`, so a failing assertion inside `fn` cannot skip the cleanup.',
    skills: ['sql-transactions'],
  }),
  fillEx({
    slug: 'fill-lab-role-and-name',
    title: 'Find the control a user would use',
    prompt: 'Find the save button by what it is and what it says, then click it.',
    template: code`
      const save = ui.getByRole('___', { ___: 'Save' });
      ui.click(save);
    `,
    blanks: ['button', 'name'],
    hints: ['A role plus an accessible name.'],
    explanation: 'Role `button` with the accessible name "Save" identifies the control the way a user or a screen reader does, and keeps working when classes and markup change.',
    skills: ['aria'],
  }),
  fillEx({
    slug: 'fill-lab-absence',
    title: 'Assert that nothing is shown',
    prompt: 'After a successful save no error may be visible.',
    template: code`
      assert.equal(ui.___('alert'), ___);
    `,
    blanks: ['queryByRole', 'null'],
    hints: ['The variant that does not throw when nothing matches.'],
    explanation: '`queryByRole` returns `null` when there is no match, which is the expected value here. `getByRole` would throw on the correct component.',
    skills: ['testing'],
  }),
  fillEx({
    slug: 'fill-lab-find-by',
    title: 'Wait on the virtual clock',
    prompt: 'The alert appears after the fake API rejects. Wait for it.',
    template: code`
      const scheduler = createScheduler();
      const api = { listUsers: () => scheduler.___(100, 'server down') };
      const ui = render(UserList, { api });
      ui.click(ui.getByRole('button', { name: 'Load users' }));
      const alert = await ui.___('alert', undefined, { scheduler });
    `,
    blanks: ['fail', 'findByRole'],
    hints: ['`delay` resolves later; the other one rejects later.', 'The waiting variant of the role query.'],
    explanation: '`scheduler.fail` builds a promise that rejects after 100 virtual milliseconds, and `findByRole` polls, advancing the scheduler, until the alert is rendered.',
    skills: ['async-control-flow'],
  }),
  fillEx({
    slug: 'fill-lab-page-object',
    title: 'A page-object method',
    prompt: 'Complete the login method with Playwright-style locators.',
    template: code`
      async login(email, password) {
        await page.___('Email').fill(email);
        await page.getByLabel('Password').___(password);
        await page.getByRole('button', { name: 'Log in' }).___();
      }
    `,
    blanks: ['getByLabel', 'fill', 'click'],
    hints: ['Fields are found by label; filling and clicking are locator methods.'],
    explanation: 'Fields are located by their labels and filled; the button is located by role and name and clicked last. Tests then call `login(email, password)` and never mention a locator.',
    skills: ['design-patterns'],
  }),
  fillEx({
    slug: 'fill-lab-mutation-terms',
    title: 'Mutation vocabulary',
    mode: 'text',
    prompt: 'Complete the sentences.',
    template: 'A mutant that makes at least one test fail is ___. A mutant that no test notices has ___. A mutant that cannot be noticed because behaviour is unchanged is called ___.',
    blanks: [['killed'], ['survived', 'a survivor'], ['equivalent', 'equivalent mutant', 'an equivalent mutant', 'an equivalent']],
    hints: ['Three words: one for caught, one for missed, one for cannot be caught.'],
    explanation: 'Killed mutants show the suite notices that change; survivors point at missing tests; equivalent mutants are the reason a perfect score is not a sensible goal.',
    skills: ['test-design'],
  }),
]);

// ---------------------------------------------------------------- Spot the bug
const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Studying with bug hunts

Reading broken code is its own skill, and in testing it has a twist: the bug is often in the **test**. A test can be wrong in ways that make it fail (annoying) or in ways that make it unable to fail (dangerous). These problems give you a symptom and ask for the line that causes it.

### Worked example

Symptom: *the create handler answers 400 for everything, yet this test is green.*

~~~js
const res = inject(app, { method: 'POST', url: '/tasks', body: { title: 'x' } });
assert.notEqual(res.status, 400);
~~~

Do not start by scanning for something odd. Start from the symptom and ask what would have to be true for it to happen: for \`notEqual(res.status, 400)\` to pass on a 400 response, \`res.status\` must not be 400, so \`res\` is not the response. It is a promise: the first line lacks \`await\`. The cause is on line 1 even though the assertion on line 2 is where the test should have failed.

### How to use it

Predict before you click: say which line you think it is and why the symptom follows from it. Then read the explanation even when you were right, because it often names a second defence (here: assert the status you expect, not the one you fear).

### Common mistakes

- Clicking where the failure *surfaces* and not where it is *caused*.
- Looking only at the code under test when the symptom says "the test stays green".
- Skipping the symptom text. It usually contains the decisive clue.
`, [
  spotEx({
    slug: 'spot-lab-fake-leaks',
    title: 'The fake that remembers too much',
    prompt: 'A test reads a user from this fake repo, changes `user.name` on the returned object, and a later `findByEmail` in the same test returns the changed name, although nothing was saved. Click the line that causes it.',
    code: code`
      function createFakeUserRepo() {
        const byEmail = new Map();
        return {
          insert(user) {
            byEmail.set(user.email, { ...user });
          },
          findByEmail(email) {
            return byEmail.get(email) ?? null;
          },
        };
      }
    `,
    bugLines: [8],
    hints: ['What exactly does the caller receive from `findByEmail`?'],
    explanation: 'Line 8 hands out the stored object itself, so mutating the result mutates the "database". A real repository returns a fresh row per read. Returning a copy (`{ ...user }`) keeps the fake faithful, and a contract test that mutates a result would have caught the drift.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-lab-count-only',
    title: 'The wrong amount gets through',
    prompt: 'A bug makes checkout charge the price of the first item only. This test still passes. Click the assertion that is too weak to notice.',
    code: code`
      test('checkout charges the customer', () => {
        const payments = makePayments({ ok: true, ref: 'ch_1' });
        const cart = [{ priceCents: 250, qty: 2 }, { priceCents: 199, qty: 1 }];
        const result = checkout(cart, payments);
        assert.equal(payments.amounts.length, 1);
        assert.equal(result.status, 'paid');
      });
    `,
    bugLines: [5],
    hints: ['Which line talks about the charge, and what does it say about it?'],
    explanation: 'Line 5 checks only that one charge was made, never how much. `assert.deepEqual(payments.amounts, [699])` checks the count and the amount together and would fail for the buggy total.',
    skills: ['debugging', 'testing'],
  }),
  spotEx({
    slug: 'spot-lab-shared-app',
    title: 'One app for every test',
    prompt: 'The second test fails with `[{...}] deepEqual []` when the whole file runs, and passes when run alone. Click the line that couples the tests.',
    code: code`
      const app = buildApp();

      test('creating a task answers 201', async () => {
        const res = await inject(app, { method: 'POST', url: '/tasks', body: { title: 'x' } });
        assert.equal(res.status, 201);
      });

      test('a new app has no tasks', async () => {
        const res = await inject(app, { url: '/tasks' });
        assert.deepEqual(res.body, []);
      });
    `,
    bugLines: [1],
    hints: ['Where does the task from the first test live when the second test starts?'],
    explanation: 'Line 1 builds one app, with one in-memory store, for the whole file, so the first test\'s task is still there for the second. Building the app inside each test (or in `beforeEach`) gives each test its own state.',
    skills: ['debugging', 'testing'],
  }),
  spotEx({
    slug: 'spot-lab-header-case',
    title: 'The header that is "missing"',
    prompt: 'The handler does set `Location`, and the response on the wire contains it, but this test fails with `undefined !== "/tasks/1"`. Click the faulty line.',
    code: code`
      test('create sets Location', async () => {
        const app = buildApp();
        const res = await inject(app, { method: 'POST', url: '/tasks', body: { title: 'x' } });
        assert.equal(res.status, 201);
        assert.equal(res.headers['Location'], '/tasks/1');
      });
    `,
    bugLines: [5],
    hints: ['How are header names spelled on the response object?'],
    explanation: 'Response header names are lowercased, so `res.headers["Location"]` is `undefined`. Reading `res.headers.location` fixes it. The handler was right all along; the test was looking in the wrong place.',
    skills: ['debugging', 'http-semantics'],
  }),
  spotEx({
    slug: 'spot-lab-cleanup-skipped',
    title: 'One failure becomes two',
    prompt: 'Whenever the assertion in this test fails, the **next** test in the file fails too, complaining about an unexpected user. When this test passes, the next one passes. Click the line whose position causes that.',
    code: code`
      test('signup stores the user', () => {
        signUp(db, { email: 'kai@example.test', name: 'Kai' });
        const row = db.prepare('SELECT name FROM users WHERE email = ?').get('kai@example.test');
        assert.equal(row.name, 'Kai');
        db.exec('DELETE FROM users');
      });
    `,
    bugLines: [5],
    hints: ['What happens to the rest of a test body after an assertion throws?'],
    explanation: 'The cleanup on line 5 sits after the assertion, so a failing assertion skips it and the row leaks into the next test. Cleanup belongs where it always runs: an `afterEach` hook, a `finally`, a rollback, or a fresh database per test.',
    skills: ['debugging', 'testing'],
  }),
  spotEx({
    slug: 'spot-lab-seed-in-order',
    title: 'The ORDER BY nobody tested',
    prompt: 'Someone deletes `ORDER BY position` from `listOpenTasks`. This test stays green. Click the line that makes the test unable to notice.',
    code: code`
      test('lists open tasks by position', () => {
        const db = newDb(SCHEMA);
        const make = makeFactory(db);
        const project = make.project();
        for (const position of [1, 2, 3]) make.task({ project_id: project.id, position });
        const positions = listOpenTasks(db, project.id).map((task) => task.position);
        assert.deepEqual(positions, [1, 2, 3]);
      });
    `,
    bugLines: [5],
    hints: ['In what order does the database return rows when no order is requested, here?'],
    explanation: 'Line 5 inserts the tasks already sorted by position, so the unsorted query happens to return them in the expected order. Inserting them as `[2, 3, 1]` makes insertion order disagree with position order, and the test then fails without the `ORDER BY`.',
    skills: ['debugging', 'test-design'],
  }),
  spotEx({
    slug: 'spot-lab-get-for-absence',
    title: 'Failing on correct behaviour',
    prompt: 'The banner is correctly removed after "Dismiss" is clicked, but this test fails with "Unable to find an element with the role status". Click the faulty line.',
    code: code`
      test('the banner can be dismissed', () => {
        const ui = render(Banner, { message: 'Trial ends soon' });
        ui.click(ui.getByRole('button', { name: 'Dismiss' }));
        assert.equal(ui.getByRole('status'), null);
      });
    `,
    bugLines: [4],
    hints: ['What does a `getBy` query do when nothing matches?'],
    explanation: '`getByRole` throws when there is no match, so line 4 fails exactly when the component works. `ui.queryByRole("status")` returns `null` for a missing element and lets the assertion pass.',
    skills: ['debugging', 'testing'],
  }),
  spotEx({
    slug: 'spot-lab-real-network',
    title: 'Red whenever the partner is down',
    prompt: 'This suite fails whenever the exchange-rate provider has an outage, although none of the code under test changed. Click the line that lets the outside world into the test.',
    code: code`
      test('converts an invoice total to EUR', async () => {
        const rates = await fetch('https://rates.example.com/latest').then((r) => r.json());
        const invoice = { totalCents: 10000, currency: 'USD' };
        const converted = convert(invoice, 'EUR', rates);
        assert.equal(converted.currency, 'EUR');
        assert.ok(converted.totalCents > 0);
      });
    `,
    bugLines: [2],
    hints: ['Which line depends on something the test does not control?'],
    explanation: 'Line 2 calls a real third-party service, a hidden input from the network family. A fixed stub such as `{ USD: 1, EUR: 0.5 }` makes the test deterministic and also lets it assert an exact amount, which the vague `> 0` on line 6 could never do.',
    skills: ['debugging', 'reliability'],
  }),
  spotEx({
    slug: 'spot-lab-inverted-kill',
    title: 'A perfect suite scores zero',
    prompt: 'A suite that fails for every mutant gets a mutation score of 0 from this runner, and a suite that asserts nothing gets 100. Click the line with the inverted logic.',
    code: code`
      function mutationScore(mutants, tests) {
        let killed = 0;
        for (const mutant of mutants) {
          const failures = tests.filter((test) => fails(test, mutant.impl));
          if (failures.length === 0) killed++;
        }
        return Math.round((killed / mutants.length) * 100);
      }
    `,
    bugLines: [5],
    hints: ['When is a mutant killed: when tests fail, or when none do?'],
    explanation: 'Line 5 counts a mutant as killed when **no** test failed, which is the definition of a survivor. The condition should be `failures.length > 0`. With the logic inverted, the weakest possible suite looks perfect.',
    skills: ['debugging', 'testing'],
  }),
]);

// ---------------------------------------------------------------- Matching
const matching = lesson('matching', 'Matching', `
## Studying with matching

Matching problems build the **connections** between ideas: this kind of double answers that question, this symptom belongs to that flake family, this simulation corresponds to that real library. Connections are what let you move from a situation ("the test fails only in parallel") to a concept ("shared state") quickly.

### Worked example

Left: *Stub, Spy, Fake, Mock.* Right: *records calls; working lightweight implementation; canned answers; scripted expectations, fails by itself.*

Work from the pair you are surest of. "Working lightweight implementation" can only be the fake. "Canned answers" is the stub. That leaves spy and mock for the two call-related descriptions, and the difference between them is who does the checking: the test reads a spy afterwards; a mock checks itself. Elimination did half the work, and the last pair forced you to state the distinction that matters.

### How to use it

After solving, cover the right column and produce each match from memory, then cover the left column and go the other way. Being able to go from "which test double records calls?" to "spy" and from "spy" to its definition are two different skills.

### Common mistakes

- Matching by surface words (the option that repeats a word from the left) without checking the meaning.
- Stopping when everything is matched. The value is in being able to explain each pair.
- Treating near-synonyms as interchangeable; the pairs here are chosen because the differences matter.
`, [
  matchEx({
    slug: 'match-lab-double-questions',
    title: 'Which double answers which question?',
    prompt: 'Match each test double with the question it lets a test answer.',
    pairs: [
      ['Stub', 'What if the collaborator says X?'],
      ['Spy', 'What message did my code send?'],
      ['Fake', 'Does the flow work on real-ish state?'],
      ['Mock', 'Did exactly this conversation happen?'],
    ],
    hints: ['Two are about inputs to your code, two about its outputs.'],
    explanation: 'Stubs and fakes supply behaviour; spies and mocks observe it. Picking the double by the question keeps tests from verifying more than they need.',
    skills: ['testing'],
  }),
  matchEx({
    slug: 'match-lab-status-scenarios',
    title: 'Scenario and status',
    prompt: 'Match each request scenario with the status the test should expect.',
    pairs: [
      ['No Authorization header', '401'],
      ['Valid user, someone else\'s note', '403'],
      ['Valid user, note id does not exist', '404'],
      ['Body fails validation', '400'],
      ['Resource created', '201'],
      ['Deleted, nothing to return', '204'],
    ],
    hints: ['401 is about identity; 403 is about permission.'],
    explanation: 'Each path through an endpoint has its own status, and a test per path pins it down. The 401/403 pair is the one most often confused: unknown caller versus known caller without permission.',
    skills: ['http-semantics'],
  }),
  matchEx({
    slug: 'match-lab-db-problem-cure',
    title: 'Database test problem and cure',
    prompt: 'Match each problem with its cure.',
    pairs: [
      ['Tests see each other\'s rows', 'Fresh database per test'],
      ['Cleanup skipped when a test fails', 'afterEach hook or finally'],
      ['Factory fails on its second call', 'Sequence for unique columns'],
      ['Query test passes without ORDER BY', 'Seed rows out of order'],
      ['Rollback wrapper breaks the code', 'Code commits; use a fresh DB'],
    ],
    hints: ['Three are about isolation, two about test data.'],
    explanation: 'Isolation problems are cured by controlling state per test; data problems by making the seed deliberate. Each cure removes a hidden input that the test did not mean to depend on.',
    skills: ['test-design'],
  }),
  matchEx({
    slug: 'match-lab-query-uses',
    title: 'Query and purpose',
    prompt: 'Match each query with the job it is best for.',
    pairs: [
      ['`getByRole("button", { name })`', 'An interactive control'],
      ['`getByLabelText("Email")`', 'A form field'],
      ['`getByText("No tasks yet")`', 'Non-interactive content'],
      ['`queryByRole("alert")`', 'Asserting absence'],
      ['`findByText("Saved")`', 'Output that appears later'],
    ],
    hints: ['Three choose how to find; two choose what to do when nothing is there yet.'],
    explanation: 'Role, label and text are three handles users perceive. The `query` and `find` prefixes change what happens when the element is missing: `null` now, or wait and retry.',
    skills: ['aria', 'testing'],
  }),
  matchEx({
    slug: 'match-lab-model-to-real',
    title: 'Course model and real tool',
    prompt: 'Match each simplified model used in this course with the real tool it stands for.',
    pairs: [
      ['`createSpy()`', 'vi.fn() / jest.fn()'],
      ['`inject(app, request)`', 'supertest / light-my-request'],
      ['`render` + role queries', 'React Testing Library'],
      ['`ui.click`, `ui.type`', 'user-event'],
      ['`openPage` locators', 'Playwright'],
      ['`createScheduler()`', 'Fake timers'],
    ],
    hints: ['Each model was introduced with a "real thing this maps to" note.'],
    explanation: 'The models keep the ideas and drop the machinery: no network, no DOM, no browser. The test designs you practised transfer directly; the syntax is a small lookup away.',
  }),
  matchEx({
    slug: 'match-lab-flake-cures',
    title: 'Flake family and cure',
    prompt: 'Match each flake family with its cure.',
    pairs: [
      ['Time', 'Inject the clock'],
      ['Order', 'Known state per test'],
      ['Shared state', 'Separate resources per worker'],
      ['Network', 'Fake the external service'],
      ['Randomness', 'Seed the generator, print the seed'],
    ],
    hints: ['Every cure takes control of one hidden input.'],
    explanation: 'A flake is a hidden input changing between runs. Each cure makes that input explicit and controlled by the test: the clock, the starting state, the resources, the remote service, the random source.',
    skills: ['debugging'],
  }),
]);

// ---------------------------------------------------------------- Worked examples
const worked = lesson('worked-examples', 'Worked Examples', `
## Studying with worked examples

A worked example shows an expert's path through a problem, one decision at a time. Reading it passively teaches little, so each step here stops and asks you to **predict the next move**. Predicting, then comparing, is what turns an example into practice.

### Worked example

Problem: test \`transfer(db, from, to, amount)\`.

Step 1 asks which path to test first. You might say "a successful transfer". The example answers "the failure in the middle", because the transaction exists for that path and a version without one passes every success test. Step 2 asks what to assert after the failed call: the error message, and then both balances, unchanged. Step 3 asks what a mutant with a missing rollback would leave behind, which is how you check that your assertions would notice.

Notice the pattern: each step is a decision plus its reason, and the reason is always "which wrong implementation would this catch?"

### How to use it

Commit to an answer at every checkpoint, even when unsure. When your prediction differs from the example, stop and work out why before moving on; that gap is the thing you came to learn. Afterwards, close the example and write the test (or the plan) yourself.

### Common mistakes

- Clicking through to the end and nodding along.
- Remembering the final code instead of the reasons for each choice.
- Treating a different-but-valid answer as wrong. Ask what your choice would catch or miss compared with the example's.
`, [
  stepsEx({
    slug: 'steps-lab-doubles-for-reminders',
    title: 'Doubles for an overdue-reminder job',
    prompt: 'Design the test for `remindOverdue({ invoices, mailer, now })`, which emails every customer whose invoice is overdue.',
    steps: [
      {
        text: 'The job reads overdue invoices from `invoices.findOverdue(date)`, then calls `mailer.send(to, subject)` once per invoice. `now()` supplies the date.\n\nFirst decision: `invoices`. The test wants two overdue invoices to exist.',
        question: 'Which double for `invoices`?',
        options: ['A stub returning two invoices', 'A mock with strict call order', 'The production database', 'A dummy'],
        answer: 0,
      },
      {
        text: 'A **stub**: `{ findOverdue: () => [inv1, inv2] }`. The query itself is tested elsewhere, against a real database.\n\nSecond decision: the emails. Nothing is returned that proves they were sent.',
        question: 'How does the test verify the emails?',
        options: ['It cannot', 'A spy on send', 'By reading the invoices again', 'With a snapshot'],
        answer: 1,
      },
      {
        text: 'A **spy**, compared as a whole list:\n\n~~~js\nassert.deepEqual(send.calls, [\n  ["ana@example.test", "Invoice 12 is overdue"],\n  ["ben@example.test", "Invoice 15 is overdue"],\n]);\n~~~\n\nThis is interaction verification, justified because sending is the outcome. One more case is worth a second test.',
        question: 'Which second scenario adds the most?',
        options: ['Three invoices', 'No overdue invoices: no emails', 'A different subject line', 'The same test rewritten with a mock'],
        answer: 1,
      },
      {
        text: 'The empty case: the stub returns `[]` and the test asserts `send.calls` equals `[]`. It catches a job that sends a "nothing overdue" email to someone, or crashes on an empty list.\n\nTwo tests, a stub, a spy and a fixed `now`. No fake was needed because nothing is read back, and no mock because the order of emails is not part of the contract.',
      },
    ],
    hints: ['Feed with stubs, observe with spies.'],
    explanation: 'The design follows from what each collaborator does for the job: one supplies data, one receives the result. Choosing the simplest double for each keeps the test short and its meaning obvious.',
    skills: ['test-design', 'testing'],
  }),
  stepsEx({
    slug: 'steps-lab-comment-endpoint',
    title: 'Testing POST /posts/:id/comments',
    prompt: 'Plan and order the in-process tests for an endpoint that adds a comment to a post.',
    steps: [
      {
        text: 'Rules: a logged-in user may comment on a published post; `text` must be 1 to 1000 characters; the response is 201 with the comment.\n\nYou write the happy-path test first: 201, body has `id`, `text`, `authorId`.',
        question: 'How does the test prove the comment was stored?',
        options: ['It trusts the 201', 'GET the post\'s comments and find it', 'It inspects the app\'s internal array', 'It checks a log line'],
        answer: 1,
      },
      {
        text: 'Read it back through the API: `GET /posts/1/comments` contains the new comment. Internals stay private, so the test survives a storage rewrite.\n\nNext, the refusals. Start with the request that carries no token.',
        question: 'Expected status?',
        options: ['400', '401', '403', '404'],
        answer: 1,
      },
      {
        text: '**401**, with the challenge header. Then validation: text of 0 and 1001 characters answers 400, text of 1 and 1000 is accepted (the boundary pairs).\n\nThen a logged-in user comments on a post that is still a **draft** owned by someone else.',
        question: 'What must the draft test check besides the status?',
        options: ['The response time', 'That no comment was added', 'The server version header', 'Nothing else'],
        answer: 1,
      },
      {
        text: 'That nothing was stored: the comment list of that post is still empty when its owner reads it. A refusal is response plus unchanged data.\n\nFinal list: success + read-back, 401, four boundary cases, draft refusal + unchanged, unknown post 404. Each is one small test named after its path.',
      },
    ],
    hints: ['Walk the request in the order the server evaluates it.'],
    explanation: 'The plan repeats three habits from the HTTP module: prove writes by reading back through the API, test refusals in the order the server checks them, and give every refusal its "nothing changed" half.',
    skills: ['test-design', 'http-semantics'],
  }),
  stepsEx({
    slug: 'steps-lab-place-order-transaction',
    title: 'Testing a transaction: placeOrder',
    prompt: '`placeOrder(db, productId, qty)` decrements stock and inserts an order row in one transaction. Design its database tests.',
    steps: [
      {
        text: 'Schema: `products(id, stock CHECK (stock >= 0))` and `orders(id, product_id, qty)`.\n\nThe success test is easy: stock 5, order 2, then stock is 3 and one order row exists. The important test is a failure.',
        question: 'Which input makes the function fail halfway?',
        options: ['qty 2 with stock 5', 'qty 6 with stock 5', 'qty 5 with stock 5', 'qty 0'],
        answer: 1,
      },
      {
        text: 'Ordering **6** with stock 5: the stock update violates the CHECK constraint. Depending on the statement order, the order row may already have been inserted.',
        question: 'After the failed call, what does the test assert?',
        options: ['Only that it threw the right error', 'It threw; stock 5; no orders', 'That stock is -1', 'That one order exists'],
        answer: 1,
      },
      {
        text: 'Both tables: `assert.throws(...)`, then stock is 5 and `COUNT(*)` of orders is 0. A version without a transaction that inserts the order first leaves an order row behind and fails here.\n\nNow the boundary.',
        question: 'Which quantity is the boundary case worth a test?',
        options: ['1', '4', '5', '50'],
        answer: 2,
      },
      {
        text: 'Ordering exactly **5**: allowed, stock becomes 0. It catches an implementation that refuses when `stock <= qty`.\n\nLast check after the failure test: the connection still works (`BEGIN`/`ROLLBACK` succeeds), which catches a transaction left open. Three tests: success, failure with both tables unchanged, exact stock.',
      },
    ],
    hints: ['A transaction is tested by making it fail in the middle.'],
    explanation: 'The failure path comes first because it is the reason the transaction exists, and it is asserted on every table the function touches. The boundary case and the idle-connection check each catch one specific wrong implementation.',
    skills: ['sql-transactions', 'test-design'],
  }),
  stepsEx({
    slug: 'steps-lab-search-box',
    title: 'Testing an async search box',
    prompt: 'A `SearchBox({ api })` component: the user types a query and presses Search; results arrive asynchronously. Plan the component test.',
    steps: [
      {
        text: 'The component shows a field labelled "Search", a "Search" button, then "Searching..." (role status), then a list of results or "No results".\n\nThe test starts by rendering with a fake `api.search` built on a scheduler.',
        question: 'How should the test find the input?',
        options: ['By its CSS class', 'getByLabelText("Search")', 'By being the first input', 'By a snapshot'],
        answer: 1,
      },
      {
        text: '`getByLabelText("Search")`, which also proves the field is labelled. The test types "ada" and clicks the button.\n\nRight after the click, before any time passes, there is something to assert.',
        question: 'What is on screen immediately after the click?',
        options: ['The results', 'The "Searching..." status', '"No results"', 'An alert'],
        answer: 1,
      },
      {
        text: 'The loading state: `getByRole("status")` with text "Searching...". The scheduler has not advanced, so the test can inspect this state calmly.\n\nNow the results must appear.',
        question: 'How does the test wait for them?',
        options: ['A 500 ms sleep', 'findByText with the scheduler', 'getByText immediately', 'A retry loop built on real timers'],
        answer: 1,
      },
      {
        text: '`await ui.findByText("Ada Lovelace", { scheduler })`. Then assert the list items, and that the status is **gone** (`queryByRole("status")` is `null`).\n\nTwo more short tests complete the picture: the fake resolves with `[]` and "No results" appears; the fake rejects and an alert appears. Loading, success, empty, error: four states, each asserted through what the user sees.',
      },
    ],
    hints: ['An async component has more states than its success state.'],
    explanation: 'The scheduler lets the test visit each state on purpose: loading before time advances, results after. Queries by label, role and text keep the test independent of markup, and the absence check catches a spinner that never leaves.',
    skills: ['testing', 'async-control-flow'],
  }),
  stepsEx({
    slug: 'steps-lab-surviving-mutant',
    title: 'Hunting a surviving mutant',
    prompt: 'Use mutation thinking to strengthen the suite for `canRefund(order, now)`: refunds are allowed for paid orders within 30 days of payment.',
    steps: [
      {
        text: '~~~js\nconst DAY = 86400000;\nfunction canRefund(order, now) {\n  return order.status === "paid" && now - order.paidAt <= 30 * DAY;\n}\n~~~\n\nCurrent tests: a paid order from 5 days ago is refundable; a paid order from 60 days ago is not.',
        question: 'Mutant A changes `<=` to `<`. Do the current tests kill it?',
        options: ['Yes, both fail', 'No, it survives', 'Only the first fails', 'The code no longer runs'],
        answer: 1,
      },
      {
        text: 'It **survives**: 5 days and 60 days give the same answers under `<` and `<=`. Only an order paid exactly 30 days ago tells them apart.\n\nAdd `assert.equal(canRefund({ status: "paid", paidAt: 0 }, 30 * DAY), true)`. Mutant A is dead.',
        question: 'Mutant B removes `order.status === "paid" &&`. Is it killed?',
        options: ['Yes, by the 60-day test', 'No, every test uses a paid order', 'Yes, by the boundary test', 'It cannot be mutated'],
        answer: 1,
      },
      {
        text: 'It survives too: no test ever passes an order that is not paid. Add a recent order with status `"pending"` and expect `false`.\n\nMutant C changes `30 * DAY` to `31 * DAY`.',
        question: 'Which test kills mutant C?',
        options: ['The 5-day test', '30 days + 1 ms expects false', 'The pending-order test added in step 2', 'None can'],
        answer: 1,
      },
      {
        text: 'The other side of the boundary: `now = 30 * DAY + 1` expects `false`, which a 31-day window would allow. (The 60-day test cannot help: an order paid 60 days ago is refused under a 30-day window and under a 31-day window alike.)\n\nFrom two tests to five, each added because a specific wrong implementation was getting through. Line coverage was 100% from the start and said nothing about any of this.',
      },
    ],
    hints: ['For each operator and constant, ask which input would give a different answer if it changed.'],
    explanation: 'Mutation thinking is a systematic way of finding missing tests: change one thing and look for an input where behaviour would differ. Boundaries and never-false conditions are where mutants survive most often.',
    skills: ['test-design', 'testing'],
  }),
  stepsEx({
    slug: 'steps-lab-flake-triage',
    title: 'Triage: fails only on CI',
    prompt: 'A test called "exports this month\'s invoices" fails on CI now and then and never on your machine. Triage it.',
    steps: [
      {
        text: 'First fact-finding step: you rerun the failed CI job on the **same commit** and it passes.',
        question: 'What does that establish?',
        options: ['The bug is fixed', 'It is flaky, not a regression', 'CI is broken', 'Nothing'],
        answer: 1,
      },
      {
        text: 'Same code, different result: a **flake**, so there is a hidden input. You list when it failed: the 31st of two different months, and once on the 30th, always in runs that started just before 00:00 UTC.',
        question: 'Which family does that pattern point to?',
        options: ['Network', 'Randomness', 'Time', 'Order'],
        answer: 2,
      },
      {
        text: '**Time.** The test creates invoices "today" with the real clock and then asks for "this month". When the run crosses midnight at a month end, the two reads of the clock land in different months.\n\nYou can confirm it without waiting for a month end.',
        question: 'How?',
        options: ['Rerun CI every night until it fails', 'Inject a clock set at a month end', 'Add a retry', 'Increase the timeout'],
        answer: 1,
      },
      {
        text: 'With an injected clock you set "now" to the last millisecond of a month for the arrange step and the first millisecond of the next for the act step, and the failure reproduces every time. The fix is the same injection used permanently: the test passes one fixed `now` to both the factory and the export.\n\nRetries would have turned a real month-end bug (if production reads the clock twice as well) into an invisible one.',
      },
    ],
    hints: ['When does it fail? The pattern of failures is the main evidence.'],
    explanation: 'Triage goes: confirm it is a flake, find the pattern, name the family, reproduce deterministically, fix the hidden input. The reproduction step matters because a fix you cannot demonstrate is a guess.',
    skills: ['debugging', 'test-design'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fillIn, spot, matching, worked]);
