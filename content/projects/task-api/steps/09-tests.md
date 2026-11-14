## Before you start

Recall these first. Each line is an idea this step relies on, with the lesson that teaches it.

1. API tests run over real HTTP against a fresh database per test and assert status, body and side effects. [Testing the API](/lesson/project-task-api/lists-tests/api-tests)
2. Shrink a failure to the smallest input and code that still fail; the minimal repro becomes the regression test. [Minimal reproductions](/lesson/debugging-craft/debugging-loop/minimal-repro)
3. Repositories are tested against a real database (in-memory SQLite or a test Postgres), not mocks of the driver. [A repository over real SQLite](/lesson/data-access/repositories/repository-basics)

## Goal

So far the checks told you whether the app works. From here on that is your job. You write an
automated test suite with `node:test` that would catch the bugs that matter if someone introduced
them next month.

This step checks your tests, not your app. It runs them three ways:

1. against your own `src/`: they must pass;
2. against a reference implementation of the same API: they must pass, which shows they test the
   documented behaviour and not an accident of your code;
3. against four copies of the reference that each have one bug: each run must have at least one
   failing test.

## What to build

Create one or more files in `test/` whose names end in `.test.js`. `npm test` (which runs
`node --test`) finds them.

### Rules that make step 2 and 3 possible

- Import only `createApp` from `../src/app.js`. Do not import your repository or validation modules:
  the other implementations do not have the same internal files.
- Give each test its own app: `createApp({ db: new DatabaseSync(':memory:'), now })` with a clock you
  control. Tests that share a database depend on the order they run in.
- Talk to the app over real HTTP on a free port:

  ```js
  const server = createApp({ db, now }).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  ```

- Always shut down in `finally`, or the test run never ends:

  ```js
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  ```

- Give every `fetch` a time limit, such as `signal: AbortSignal.timeout(20_000)` (generous, because the
  check runs twelve copies of your suite at once), so a handler that never
  answers fails the test instead of hanging it.

Write a small helper that does the setup and teardown and gives the test a function to call the API,
plus a helper that signs a user up and returns a token. Every test then reads as three short parts:
arrange, act, assert.

### What your tests must catch

Write at least 6 tests. Among them, cover these four behaviours; each one corresponds to a broken
implementation your suite has to fail on:

- A blank title is rejected with a 422 (the broken app accepts it).
- A `PATCH` with an old version is a 409 and does not overwrite the newer data (the broken app lets
  the last write win).
- One user cannot read another user's task (the broken app shows everyone's tasks).
- A deleted task is not returned by `GET /tasks` (the broken app still lists it).

Good tests assert on what the client can observe: status codes and response bodies. A test that
passes whatever the server does (no assertions, or only `assert.ok(response)`) will not catch anything.

### The bugs nobody tells you about

The check also runs your suite against six more broken copies that this page does not describe.
They do not decide the step: you pass once the four bugs above are caught. But the check prints a
score, such as "Your suite catches 7 of 10 bugs", and names the area of each one you missed. A real
suite is judged by the bugs nobody listed in advance, so treat the score as the actual grade and
think about what else the earlier steps promised: every rule in steps 3 to 8 is a test you could write.

## Acceptance criteria

- [ ] `test/` contains at least one `*.test.js` file
- [ ] `npm test` passes against your own app
- [ ] Your tests pass against the reference implementation, and there are at least 6 of them
- [ ] Your tests fail when a blank title is accepted
- [ ] Your tests fail when a PATCH with an old version overwrites newer data
- [ ] Your tests fail when one user can read another user's task
- [ ] Your tests fail when a deleted task still shows up in `GET /tasks`

This check takes longer than the others (10 to 20 seconds), because it runs your suite twelve times,
four at a time.

## If you are stuck

- If your tests pass on your app but fail on the reference, they depend on something the step
  descriptions do not promise: an exact error message, an id you assumed, or an internal module.
  Assert on status codes and on `error.code`.
- If the run hangs, a server was not closed. Check that `closeAllConnections()` and `close()` run in
  `finally`, also when an assertion throws.
- `assert.equal(response.status, 409)` and `assert.deepEqual(actual, expected)` from
  `node:assert/strict` cover almost everything you need.
- Lessons: [Testing the API](/lesson/project-task-api/lists-tests/api-tests),
  [Arrange, act, assert](/lesson/testing-quality/test-design/arrange-act-assert),
  [Boundaries](/lesson/testing-quality/test-design/boundaries).
