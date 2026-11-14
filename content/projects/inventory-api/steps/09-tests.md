## Before you start

Can you explain these three without looking? If one is shaky, its lesson is a short refresher.

- Why API tests go over real HTTP against a fresh database per test ([Testing the API](/lesson/project-task-api/lists-tests/api-tests))
- Why a suite is judged by the bugs it catches, not by its coverage ([Testing string utilities](/lesson/testing-quality/test-writing/string-suites))
- Why the clock and randomness are passed in, and what that buys a test ([Injecting clocks and loggers](/lesson/testing-quality/testable-design/injected-dependencies))

## Goal

So far the checks told you whether the app works. Now write the tests that would catch someone
breaking it next month. This step grades your tests, not your app, by running them against
implementations with real bugs in them.

The check runs your test files:

1. against your own `src/`: they must pass;
2. against a reference implementation of the same API: they must pass (so they test the promised
   behaviour, not an accident of your code), and there must be at least 8 passing tests;
3. against four copies of the reference with one **announced** bug each: each run must fail;
4. against three copies with bugs this page does **not** name. They break promises made by earlier
   steps. They do not block the step: the check shows your score ("Your suite catches 6 of 7 bugs")
   and names the area of each bug you missed. Test the edges of every step and aim for all seven.

## What to build

Test files in `test/` ending in `.test.js` (`npm test` runs them).

- Import only `createApp` from `../src/app.js`. The other implementations have different internal files.
- Give each test its own app: `createApp({ db: new DatabaseSync(':memory:'), now })` with a clock
  you control, such as `let time = 0; const now = () => time;`.
- Talk to the app over HTTP on a free port (`listen(0, '127.0.0.1')`), give every `fetch` an
  `AbortSignal.timeout(5000)`, and close the server in `finally`.
- Assert on what a client sees: status codes, `error.code`, and the numbers in response bodies.

### The announced bugs

- A shipment can take more than is available.
- Expired reservations still hold stock (move your clock past `expiresAt`).
- A retried reservation (same `orderRef`) reserves a second time.
- Paging through `GET /products` repeats the last product of each page.

## Acceptance criteria

- [ ] `test/` contains at least one `*.test.js` file
- [ ] `npm test` passes against your own app
- [ ] Your tests pass against the reference implementation, and there are at least 8 of them
- [ ] Your tests fail when a shipment can take more than is available
- [ ] Your tests fail when expired reservations still hold stock
- [ ] Your tests fail when a retried reservation reserves twice
- [ ] Your tests fail when paging repeats a product

This check runs your suite nine times, a few at once; expect it to take a minute. The bonus score
appears under the check results.

## If you are stuck

- Tests that pass on your app but fail on the reference depend on something no step promised: an
  exact message, an id you assumed, a field order. Compare status codes, codes and numbers.
- Boundaries find bugs: exactly the on-hand amount, one millisecond before expiry, a page of exactly
  `limit` items, a product exactly at its reorder point.
- Lessons: [Boundaries](/lesson/testing-quality/test-design/boundaries),
  [Injected dependencies](/lesson/testing-quality/testable-design/injected-dependencies),
  [Reviewing suites](/lesson/testing-quality/quality-judgment/reviewing-suites).
