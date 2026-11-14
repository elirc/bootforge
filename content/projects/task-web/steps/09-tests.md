## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. Shrink a failure to the smallest input and code that still fail; the minimal repro becomes the regression test. [Minimal reproductions](/lesson/debugging-craft/debugging-loop/minimal-repro)
2. Prefer a simple fake (an in-memory repository) to mocking every call and asserting call order. [Injecting clocks and loggers](/lesson/testing-quality/testable-design/injected-dependencies)
3. Structure each test as arrange, act, assert, with one act and a name that states the behaviour. [Arrange, Act, Assert](/lesson/testing-quality/test-design/arrange-act-assert)

## Goal

So far the checks told you whether the app works. From here on that is your job: write component
tests with `node:test` and Testing Library that would catch the bugs that matter if someone
introduced them next month.

This step checks your tests, not your app. It runs them:

1. against your own `src/`: they must pass;
2. against a reference app with the same contract: they must pass, which shows they test the
   behaviour the steps promised and not an accident of your code;
3. against four copies of the reference that each have one bug: each run must have a failing test;
4. against six more broken copies this page does not describe. They do not decide the step, but
   the check prints a score, such as "Your suite catches 7 of 10 bugs", and names the area of each
   one you missed. Treat the score as the real grade.

## What to build

Create files in `test/` whose names end in `.test.mjs`. `npm test` runs them.

```js
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from '../testing/harness.mjs';

const { renderApp, createClient, screen, within, waitFor, cleanup } = await setup();
afterEach(cleanup);

test('shows the tasks from the API', async () => {
  const api = fakeApi({ tasks: ['Write report'] });          // yours, see below
  renderApp(createClient({ baseUrl: 'http://api.test', fetch: api.fetch }));
  await screen.findByRole('checkbox', { name: 'Write report' });
});
```

`testing/harness.mjs` gives you a jsdom page, Testing Library, `userEvent`, and your `App`,
`createClient` and `ApiError` compiled from `src/`. Test files are plain JavaScript (no JSX);
`renderApp(client)` renders `<App client={client} />` and returns `{ user }` for `userEvent`.

### A fake task-api

Write a small fake in `test/fake-api.mjs`: a `fetch(url, init)` function that keeps tasks in an
array, answers like task-api (`{ items, nextCursor }`, 201, 204, 409 on a stale version, the
`{ "error": { ... } }` body) and records every request, so a test can assert on what was sent.
Give it a way to make the next request fail and a way to hold an answer back. That is the same
dependency injection that made task-api testable: the app gets `fetch` handed in.

### Rules that make the reference run possible

- Find elements the way the steps name them: by role and accessible name ("Tasks" list, "New task"
  form, "Title" field, "Edit Write report" button, "Status" select). The reference app has
  different markup otherwise.
- Import only from `../testing/harness.mjs` and your own test helpers, never from `../src/...`.
- Do not depend on exact wording the steps did not specify; match messages with a regular
  expression, such as `/changed/i`.

### What your tests must catch

Write at least 6 tests. Among them, these four behaviours; each corresponds to a broken app your
suite has to fail on:

- A blank title is caught before any request is sent.
- A toggle the server refuses is rolled back (the checkbox is unchecked again).
- After a 409, saving again sends the new version and succeeds.
- Undo restores the task on the server (`POST /tasks/:id/restore`), not only on screen.

## Acceptance criteria

- [ ] `test/` contains at least one `*.test.mjs` file
- [ ] `npm test` passes against your own app
- [ ] Your tests pass against the reference app, and there are at least 6 of them
- [ ] Your tests fail when a blank title is sent to the server
- [ ] Your tests fail when a refused toggle is not rolled back
- [ ] Your tests fail when the save after a 409 still sends the old version
- [ ] Your tests fail when Undo only puts the task back on screen

This check runs your suite twelve times (four at a time), so it takes a minute or more.

## If you are stuck

- If your tests pass on your app but fail on the reference, they depend on something the steps
  did not promise: a CSS class, an exact sentence, an element type. Query by role and label.
- `await screen.findBy...` waits for something to appear; `await waitFor(() => assert...)` waits
  for an assertion to become true. Use them after every click that starts a request.
- Lessons: [Arrange, act, assert](/lesson/testing-quality/test-design/arrange-act-assert),
  [Injected dependencies](/lesson/testing-quality/testable-design/injected-dependencies),
  [Reviewing a suite](/lesson/testing-quality/quality-judgment/reviewing-suites).
