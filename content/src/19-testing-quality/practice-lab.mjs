import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole Testing & Code Quality course, practiced through the wave-7 teaching methods.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from this course. **Answer it in your head (or out loud) before you flip.**
Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back tomorrow.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *Why does \`assert.equal({ id: 1 }, { id: 1 })\` throw?*

1. Commit to an answer first, for example "because the values differ".
2. Flip: it throws because \`assert.equal\` in \`node:assert/strict\` uses \`===\`, and two separately built objects are different references. Their contents are the same.
3. Your answer was vague, so press **Again**. Next time, aim to say the exact rule: *identity, not structure*.

Think of this deck as a test suite for your own memory. A card you can't answer is a failing test, and that is useful information.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Skipping the cards that feel obvious. Quick wins still strengthen the memory.
`, [
  flashcard({ slug: 'card-equal-identity', front: 'With `node:assert/strict`, why does `assert.equal({ id: 1 }, { id: 1 })` throw?', back: '`assert.equal` compares with `===`, which checks **identity** for objects. Two separately created objects are different references even when their contents match. Use `assert.deepStrictEqual` to compare structure.', explanation: 'Choosing between identity and structural comparison is the first decision in every assertion about objects or arrays.', skills: ['testing'] }),
  flashcard({ slug: 'card-deep-strict-types', front: 'Does `assert.deepStrictEqual({ n: 1 }, { n: "1" })` pass?', back: 'No. Deep *strict* equality compares nested values with strict rules, so the number `1` and the string `"1"` differ. It also checks prototypes.', explanation: 'Strict deep equality catches type bugs, such as an API returning numbers as strings, that loose comparison would hide.', skills: ['testing'] }),
  flashcard({ slug: 'card-assertion-error-fields', front: 'Which fields on an `AssertionError` help you diagnose a failure?', back: '`actual` (what the code produced), `expected` (what the test wanted), `operator` (the comparison, such as `"strictEqual"`), and `message`. Its `code` is `"ERR_ASSERTION"`.', explanation: 'Reading `actual` next to `expected` is usually the fastest way to see what went wrong.', skills: ['testing'] }),
  flashcard({ slug: 'card-throws-arrow', front: 'Why must you write `assert.throws(() => parse("x"))` and not `assert.throws(parse("x"))`?', back: 'The second form calls `parse("x")` **before** `assert.throws` runs, so the error escapes and fails the test. The arrow passes a function that `assert.throws` can call inside its own try/catch.', explanation: 'Any assertion about throwing needs a function to call, not the result of calling it.', skills: ['testing', 'error-handling'] }),
  flashcard({ slug: 'card-rejects-await', front: 'How do you assert that `loadUser(0)` rejects, and what is easy to forget?', back: '`await assert.rejects(() => loadUser(0), { name: "NotFoundError" });`. If you forget the `await`, the test finishes before the promise settles, so it passes even when `loadUser` resolves.', explanation: '`assert.rejects` returns a promise. The test only waits for it when you await it.', skills: ['testing', 'async-control-flow'] }),
  flashcard({ slug: 'card-throws-matcher', front: 'What can you pass as the second argument of `assert.throws` to check *which* error was thrown?', back: 'An error class (such as `TypeError`), a regular expression tested against the message, or an object of expected properties, for example `{ name: "RangeError", message: /negative/ }`.', explanation: 'Without a matcher, any error passes, including a typo that throws `ReferenceError`.', skills: ['testing', 'error-handling'] }),
  flashcard({ slug: 'card-boundary-probes', front: 'For an inclusive range `[min, max]`, which four inputs are the classic boundary probes?', back: '`min - 1`, `min`, `max`, and `max + 1`: the last invalid value and the first valid value on each side.', explanation: 'Off-by-one bugs such as `>` written for `>=` change behavior only at these exact values.', skills: ['test-design'] }),
  flashcard({ slug: 'card-distinguishing-input', front: 'A rule says "18 and over may sign up". Which single input tells `age >= 18` apart from the buggy `age > 18`?', back: '`18`. Both versions agree on 17 and 19. Only the boundary value itself gives different answers.', explanation: 'A good test input is one where a correct and a defective implementation disagree.', skills: ['test-design'] }),
  flashcard({ slug: 'card-equivalence-class', front: 'What is an equivalence class in test design?', back: 'A group of inputs the code should treat the same way, such as "negative numbers" for a sign classifier. One representative per class covers that behavior; more from the same class add little.', explanation: 'Thinking in classes helps you spend a small test budget on genuinely different behaviors.', skills: ['test-design'] }),
  flashcard({ slug: 'card-collection-classes', front: 'Which three size classes should almost every test of a collection function include?', back: 'Empty (zero elements), single (exactly one), and many (two or more). Loops and reductions often break on empty or single inputs.', explanation: 'An empty array exposes bugs such as reading `items[0]` or dividing by `length`.', skills: ['test-design'] }),
  flashcard({ slug: 'card-aaa', front: 'What are the three phases of Arrange-Act-Assert?', back: '**Arrange** the inputs and dependencies, **Act** by calling the code under test once, **Assert** on the observable result.', explanation: 'Keeping the phases distinct makes it obvious what a test exercises and what it checks.', skills: ['testing'] }),
  flashcard({ slug: 'card-test-names', front: 'What makes a good test name?', back: 'It states the behavior and the condition, such as `"cartTotal returns 0 for an empty cart"`. When it shows up red in CI, the name alone should tell you what broke.', explanation: 'Names like `"test 3"` force someone to open the file to understand a failure.', skills: ['testing'] }),
  flashcard({ slug: 'card-case-table', front: 'What is a table-driven test?', back: 'A list of cases such as `{ name, args, expect }` run through one loop that calls the function and compares results. Adding a case means adding a row, not writing a new test.', explanation: 'Case tables keep many boundary and class probes readable and consistent.', skills: ['testing'] }),
  flashcard({ slug: 'card-correct-candidates', front: 'Why does the test-writing grader run your `verify` suite against **correct** implementations too?', back: 'To prove your suite does not reject valid code. A suite that always throws would catch every defect but also fail correct implementations, so it is useless.', explanation: 'A good suite must accept every correct implementation and reject every defective one.', skills: ['testing'] }),
  flashcard({ slug: 'card-mutation-check', front: 'How do you test that a function does **not** mutate its input array?', back: 'Copy the input before the call (`const snapshot = [...input]`), call the function, then assert `deepStrictEqual(input, snapshot)`.', explanation: 'Checking only the return value cannot see a mutation of the input.', skills: ['testing', 'immutability'] }),
  flashcard({ slug: 'card-reject-cases', front: 'A suite for `isValidEmail` only asserts that valid addresses return `true`. Which broken implementation passes it?', back: '`() => true`. A validator suite must also assert that invalid inputs return `false`, including inputs just past each rule boundary.', explanation: 'Suites that never say "no" cannot catch a validator that accepts everything.', skills: ['testing', 'crud-validation'] }),
  flashcard({ slug: 'card-integer-cents', front: 'Why do money functions and their tests use integer cents?', back: 'Integer arithmetic is exact, so expected values are exact too. Floating-point dollars produce results like `0.30000000000000004`, which make exact assertions fail.', explanation: 'Exact expected values keep assertions simple and stop tests from relying on fuzzy tolerances.', skills: ['testing'] }),
  flashcard({ slug: 'card-pure-function', front: 'What makes a function pure, and why is that good for testing?', back: 'Same inputs always give the same output, and it has no side effects. A test only needs to pass arguments and check the return value.', explanation: 'Pure functions need no setup, mocks, or cleanup, so their tests are short and never flaky.', skills: ['testing'] }),
  flashcard({ slug: 'card-pure-core', front: 'What does "pure core, imperative shell" mean?', back: 'Put the decisions in pure functions (the core) and keep I/O such as clocks, databases, and logging in a thin outer layer (the shell) that calls them.', explanation: 'Most of the logic then becomes unit-testable without fakes; only the thin shell needs integration tests.', skills: ['testing'] }),
  flashcard({ slug: 'card-inject-clock', front: 'Why pass `now` (or a clock function) into time-dependent code instead of calling `Date.now()` inside it?', back: 'The test controls time. It can set the exact boundary moment, such as `createdAt + ttlMs`, and get the same result on every run.', explanation: 'Hidden clock reads make tests depend on when they run, which is a classic source of flakiness.', skills: ['testing'] }),
  flashcard({ slug: 'card-spy-logger', front: 'What is the standard fake for a `deps.log(message)` dependency?', back: 'A spy: `const calls = []; const log = (m) => calls.push(m);`. After the act step, assert on `calls`, for example `deepStrictEqual(calls, ["saved o1"])`.', explanation: 'Recording calls turns a side effect into data the test can assert on.', skills: ['testing'] }),
  flashcard({ slug: 'card-coverage-myth', front: 'What does 100% line coverage actually guarantee?', back: 'Only that every line **ran** during the tests. It says nothing about whether the results were checked, so a suite with no assertions can still reach 100%.', explanation: 'Coverage finds code that was never run. It cannot tell you whether the tests check the right things.', skills: ['testing'] }),
  flashcard({ slug: 'card-flaky', front: 'What is a flaky test, and what are three common causes?', back: 'A test that both passes and fails on the same code. Common causes: real time or timers, randomness, and shared state or test order.', explanation: 'Flaky tests train a team to ignore red builds, so fix the cause instead of re-running.', skills: ['testing', 'reliability'] }),
  flashcard({ slug: 'card-sleep-wait', front: 'Why is "start the operation, sleep 500ms, then assert" a bad test design?', back: 'It is slow every run and still flaky when the machine is slower than expected. Await the operation itself, or drive time with a fake clock.', explanation: 'A fixed sleep only guesses how long the work takes. Awaiting the work or controlling time removes the guess.', skills: ['testing', 'async-control-flow'] }),
  flashcard({ slug: 'card-behavior-not-internals', front: 'Why is asserting that `sortUsers` calls `compareNames` exactly twice a test smell?', back: 'It tests an implementation detail. A correct refactor to a different algorithm breaks the test even though the sorted output is unchanged. Assert on observable behavior instead.', explanation: 'Tests that pin internals make refactoring expensive without catching more real bugs.', skills: ['testing'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order.
In this course, many solutions are **tests and test helpers**. Their structure follows a rhythm: arrange, act, assert, and try/catch blocks that capture failures.

Some problems include **distractors**: plausible lines that do not belong. Leave them out.

### Worked example

Goal: a test for \`cartTotal\`. Scrambled:

\`\`\`js
  const total = cartTotal(cart);
});
  assert.equal(total, 1200);
test("cartTotal sums price times quantity", () => {
  const cart = [{ priceCents: 500, qty: 2 }, { priceCents: 200, qty: 1 }];
\`\`\`

Reasoning: the \`test(...)\` header opens the block and \`});\` closes it. Inside, Arrange-Act-Assert gives the order: build \`cart\`, call \`cartTotal(cart)\`, then assert on \`total\`. Each line uses a name the previous line created, so the data flow confirms the order.

### Common mistakes

- Asserting before acting. The assertion would read a variable that does not exist yet.
- Ignoring indentation. Deeper lines live inside a block such as \`try\` or \`for\`.
- Choosing a distractor that *looks* stricter but changes the behavior, such as reading \`Date.now()\` instead of the injected \`now\`.
`, [
  parsonsEx({
    slug: 'parsons-same-items', title: 'Flat array equality', difficulty: 1,
    prompt: 'Arrange the lines into `sameItems(a, b)`: return `true` when both arrays have the same length and every element is strictly equal at the same index. Check the length first.',
    lines: ['function sameItems(a, b) {', '  if (a.length !== b.length) return false;', '  for (let i = 0; i < a.length; i++) {', '    if (a[i] !== b[i]) return false;', '  }', '  return true;', '}'],
    hints: ['The length check is the cheapest way to say "different".', '`return true` can only run after every index has been compared.'],
    explanation: 'The length guard rejects arrays of different sizes at once. The loop compares each position with `===` and returns `false` at the first difference. Only when the loop finishes is `true` returned.',
    skills: ['testing'],
  }),
  parsonsEx({
    slug: 'parsons-first-mismatch', title: 'Locate the first difference',
    prompt: 'Arrange the lines into `firstMismatch(a, b)`: return the first index where the arrays differ (comparing with `===`), including positions past the end of the shorter array, or `-1` when they are identical.',
    lines: ['function firstMismatch(a, b) {', '  const n = Math.max(a.length, b.length);', '  for (let i = 0; i < n; i++) {', '    if (a[i] !== b[i]) return i;', '  }', '  return -1;', '}'],
    distractors: ['  const n = Math.min(a.length, b.length);'],
    hints: ['`[1, 2]` and `[1, 2, 3]` differ at index 2. Which bound reaches index 2?'],
    explanation: 'Looping to the longer length means a missing element (`undefined`) is compared too, so `[1, 2]` vs `[1, 2, 3]` reports index 2. The `Math.min` distractor stops early and wrongly returns `-1`.',
    skills: ['testing'],
  }),
  parsonsEx({
    slug: 'parsons-capture-error', title: 'Capture the error object',
    prompt: 'Arrange the lines into `captureError(fn)`: call `fn()` and return the error it throws, or `null` if it returns normally.',
    lines: ['function captureError(fn) {', '  try {', '    fn();', '  } catch (err) {', '    return err;', '  }', '  return null;', '}'],
    hints: ['`err` only exists inside the `catch` block.', 'The `return null` runs only if nothing was thrown.'],
    explanation: 'If `fn()` throws, control jumps to `catch`, which returns the error. If it returns normally, the `catch` is skipped and the function reaches `return null`. Putting `return null` inside `try` after `fn()` would also work, but this layout keeps the "no error" case at the end.',
    skills: ['testing', 'error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-throws-message', title: 'Assert a specific failure message',
    prompt: 'Arrange the lines into `assertThrowsMessage(fn, snippet)`: if `fn` throws an error whose message includes `snippet`, return quietly. If the message is wrong, fail with it. If `fn` does not throw, fail with `"expected fn to throw"`.',
    lines: ['function assertThrowsMessage(fn, snippet) {', '  try {', '    fn();', '  } catch (err) {', '    assert.ok(err.message.includes(snippet), "wrong message: " + err.message);', '    return;', '  }', '  assert.fail("expected fn to throw");', '}'],
    hints: ['The "did not throw" failure must sit where only a normal return reaches it.', 'After checking the message, the function must leave before reaching that failure.'],
    explanation: 'The `catch` checks the message and then returns, so a correct throw never reaches `assert.fail`. If `fn()` returns normally, the catch is skipped and `assert.fail` reports the missing throw. Putting `assert.fail` inside `try` would be caught by your own `catch` block.',
    skills: ['testing', 'error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-capture-rejection', title: 'Capture an async rejection',
    prompt: 'Arrange the lines into `captureRejection(promiseFactory)`: call the factory, await its promise, and return the rejection error, or `null` if it resolves.',
    lines: ['async function captureRejection(promiseFactory) {', '  try {', '    await promiseFactory();', '    return null;', '  } catch (err) {', '    return err;', '  }', '}'],
    distractors: ['    promiseFactory();'],
    hints: ['A rejection only reaches `catch` if the promise is awaited inside the `try`.'],
    explanation: '`await` turns a rejection into a thrown error inside the `try`, so `catch` receives it. Without `await` (the distractor), the function returns `null` immediately and the rejection escapes as an unhandled rejection.',
    skills: ['testing', 'async-control-flow'],
  }),
  parsonsEx({
    slug: 'parsons-aaa-cart', title: 'An Arrange-Act-Assert test', difficulty: 1,
    prompt: 'Arrange the lines into a test that checks `cartTotal` returns 1200 for two 500-cent items and one 200-cent item.',
    lines: ['test("cartTotal sums price times quantity", () => {', '  const cart = [{ priceCents: 500, qty: 2 }, { priceCents: 200, qty: 1 }];', '  const total = cartTotal(cart);', '  assert.equal(total, 1200);', '});'],
    distractors: ['  assert.equal(cartTotal, 1200);'],
    hints: ['Arrange, then act, then assert.', 'Compare the result of the call, not the function itself.'],
    explanation: 'The cart is arranged first, the act step calls `cartTotal` once, and the assertion checks the stored result. The distractor compares the function object to 1200, which always fails.',
    skills: ['testing'],
  }),
  parsonsEx({
    slug: 'parsons-run-suite', title: 'Run a case table',
    prompt: 'Arrange the lines into `runSuite(fn, cases)`: for each `{ name, args, expect }`, call `fn(...args)` and collect the names of cases whose result is not strictly equal to `expect`.',
    lines: ['function runSuite(fn, cases) {', '  const failures = [];', '  for (const c of cases) {', '    const got = fn(...c.args);', '    if (got !== c.expect) failures.push(c.name);', '  }', '  return failures;', '}'],
    distractors: ['    const got = fn(c.args);'],
    hints: ['`args` is an array, but `fn` expects separate arguments.'],
    explanation: 'Spreading `c.args` calls `fn(1, 2)` instead of `fn([1, 2])`. Each mismatch adds the case name, and the list is returned once every row has run.',
    skills: ['testing'],
  }),
  parsonsEx({
    slug: 'parsons-no-mutation-test', title: 'Prove the input is untouched',
    prompt: 'Arrange the lines into a test that fails if `sortedCopy` reorders the array it was given.',
    lines: ['test("sortedCopy leaves its input alone", () => {', '  const input = [3, 1, 2];', '  const snapshot = [...input];', '  sortedCopy(input);', '  assert.deepStrictEqual(input, snapshot);', '});'],
    distractors: ['  const snapshot = input;'],
    hints: ['The snapshot must be taken before the call.', 'A snapshot that points to the same array changes along with it.'],
    explanation: 'Copying with `[...input]` before the call freezes the original order, so any mutation shows up as a difference afterwards. The distractor stores the same reference, so the comparison always passes even when the input is mutated.',
    skills: ['testing', 'immutability'],
  }),
  parsonsEx({
    slug: 'parsons-simulate-bank', title: 'A pure transaction fold',
    prompt: 'Arrange the lines into `simulateBank(start, ops)`: deposits always apply, withdrawals apply only when the balance covers them, and the final balance is returned.',
    lines: ['function simulateBank(start, ops) {', '  let balance = start;', '  for (const op of ops) {', '    if (op.type === "deposit") balance += op.amount;', '    else if (op.amount <= balance) balance -= op.amount;', '  }', '  return balance;', '}'],
    hints: ['The `else if` must directly follow the `if` it belongs to.'],
    explanation: 'The balance starts at `start` and each operation updates a local variable, so nothing outside changes. The withdraw branch checks the balance first, which keeps it from going negative. Because the function is pure, a test can check many scenarios with one line each.',
    skills: ['testing', 'data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-is-expired', title: 'Expiry with an injected clock', difficulty: 1,
    prompt: 'Arrange the lines into `isExpired(session, now)`: a session `{ createdAt, ttlMs }` is expired when `now` is at or after `createdAt + ttlMs`.',
    lines: ['function isExpired(session, now) {', '  const expiresAt = session.createdAt + session.ttlMs;', '  return now >= expiresAt;', '}'],
    distractors: ['  return Date.now() >= expiresAt;'],
    hints: ['Time should come from the caller, not from the system clock.'],
    explanation: 'Using the `now` parameter lets a test pass `createdAt + ttlMs` exactly and check the boundary. Reading `Date.now()` (the distractor) makes the result depend on when the test runs.',
    skills: ['testing'],
  }),
  parsonsEx({
    slug: 'parsons-process-order', title: 'Clock and logger together',
    prompt: 'Arrange the lines into `processOrder(order, deps)`: return a new object with `processedAt` from `deps.now()`, and log `"processed <id> at <time>"` using the new object.',
    lines: ['function processOrder(order, deps) {', '  const at = deps.now();', '  const result = { ...order, processedAt: at };', '  deps.log("processed " + result.id + " at " + result.processedAt);', '  return result;', '}'],
    hints: ['Each line uses a name created by the line before it.'],
    explanation: 'The clock is read once, the new object is built from a copy of `order`, and the log message reads from that object. Both dependencies arrive through `deps`, so a test can pass a fixed clock and a spy logger.',
    skills: ['testing', 'immutability'],
  }),
  parsonsEx({
    slug: 'parsons-spy-test', title: 'Test with a spy logger',
    prompt: 'Arrange the lines into a test that checks `processOrder` logs exactly one message, using a fixed clock of 1000.',
    lines: ['test("processOrder logs once", () => {', '  const messages = [];', '  const deps = { now: () => 1000, log: (m) => messages.push(m) };', '  processOrder({ id: "o1" }, deps);', '  assert.deepStrictEqual(messages, ["processed o1 at 1000"]);', '});'],
    hints: ['The spy needs an array to push into before `deps` can be built.'],
    explanation: 'The array exists first so the spy can record into it. The act step runs `processOrder` with the fakes, and the assertion checks the recorded messages. A fixed clock makes the expected message exact.',
    skills: ['testing'],
  }),
  parsonsEx({
    slug: 'parsons-retry-delays', title: 'Deterministic backoff', difficulty: 1,
    prompt: 'Arrange the lines into `retryDelays(attempts, baseMs)`: delay `k` (0-based) is `baseMs * 2 ** k`, so `retryDelays(3, 100)` is `[100, 200, 400]`.',
    lines: ['function retryDelays(attempts, baseMs) {', '  const delays = [];', '  for (let k = 0; k < attempts; k++) {', '    delays.push(baseMs * 2 ** k);', '  }', '  return delays;', '}'],
    distractors: ['    delays.push(baseMs * 2 * k);'],
    hints: ['For k = 0 the delay must be `baseMs` itself.'],
    explanation: '`2 ** k` doubles the delay each attempt and equals 1 when k is 0. The distractor multiplies by `2 * k`, which gives 0 for the first delay. Computing the schedule as data means tests never wait on a real timer.',
    skills: ['testing', 'reliability'],
  }),
  parsonsEx({
    slug: 'parsons-percentile', title: 'Nearest-rank percentile',
    prompt: 'Arrange the lines into `percentile(samples, p)`: return `null` for an empty array, otherwise sort a **copy** numerically and return the nearest-rank value (rank at least 1).',
    lines: ['function percentile(samples, p) {', '  if (samples.length === 0) return null;', '  const sorted = [...samples].sort((a, b) => a - b);', '  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));', '  return sorted[rank - 1];', '}'],
    distractors: ['  const sorted = samples.sort();'],
    hints: ['The default `sort()` compares as strings and mutates the array.'],
    explanation: 'Copying before sorting leaves the caller\'s samples alone, and the numeric comparator puts 10 after 9. The rank uses the nearest-rank rule and is converted to a 0-based index. The distractor both mutates and sorts lexically.',
    skills: ['observability'],
  }),
  parsonsEx({
    slug: 'parsons-retry-backoff', title: 'Retry with an injected sleep',
    prompt: 'Arrange the lines into `retryWithBackoff(fn, { retries, baseMs, sleep })`: return the first successful result. After a failure, rethrow once `retries` retries are used up; otherwise await `sleep(baseMs * 2 ** attempt)` and try again.',
    lines: ['async function retryWithBackoff(fn, { retries, baseMs, sleep }) {', '  for (let attempt = 0; ; attempt++) {', '    try {', '      return await fn();', '    } catch (err) {', '      if (attempt >= retries) throw err;', '      await sleep(baseMs * 2 ** attempt);', '    }', '  }', '}'],
    hints: ['Decide whether to give up before you sleep.', '`return await` keeps a rejection inside the `try`.'],
    explanation: 'Each attempt awaits `fn()` inside `try`, so a rejection lands in `catch`. The give-up check runs before sleeping, so no time is wasted after the last attempt. Because `sleep` is injected, a test can pass a spy that records delays and resolves at once.',
    skills: ['testing', 'reliability'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished test or helper with a few blanks. Each blank is one decision: which assertion, which boundary value, which keyword makes the test actually wait.

Type exactly what belongs in each blank. Extra spaces don't matter, and code blanks are case-sensitive. Prose blanks (marked as text) ignore case.

### Worked example

\`\`\`js
test("parse rejects empty input", () => {
  assert.___(() => parse(""), { message: /empty/ });
});
\`\`\`

The test passes a function and a matcher for the error. That shape belongs to the assertion that expects a throw, so the blank is \`throws\`. \`equal\` would compare a function to an object, and \`rejects\` is for promises.

### Common mistakes

- Picking \`equal\` for arrays or objects. Two separately built arrays are never \`===\`.
- Choosing a boundary value one step off. Write the rule as a comparison first (\`age >= 18\`), then read off the value where the answer flips.
- Typing a whole line when the blank is a single token.
`, [
  fillEx({
    slug: 'fill-deep-strict', title: 'Compare structure', difficulty: 1,
    prompt: 'The function returns a new object. Fill the blank with the assertion that compares its structure strictly.',
    template: 'const user = makeUser("Ada");\nassert.___(user, { name: "Ada", active: true });',
    blanks: [['deepStrictEqual', 'deepEqual']],
    hints: ['`equal` compares references for objects.'],
    explanation: '`deepStrictEqual` walks both objects and compares every nested value strictly. With `node:assert/strict`, `deepEqual` is the same strict check. `equal` would fail because `user` and the literal are different objects.',
    skills: ['testing'],
  }),
  fillEx({
    slug: 'fill-throws-arrow', title: 'Pass a function, not a call', difficulty: 1,
    prompt: 'Complete the assertion so `assert.throws` can catch the error itself.',
    template: 'assert.throws(___ parse("x"), SyntaxError);',
    blanks: [['() =>', '()=>']],
    hints: ['`assert.throws` needs something it can call later.'],
    explanation: 'Wrapping the call in an arrow defers it, so `assert.throws` runs it inside its own try/catch. Without the arrow, `parse("x")` throws before the assertion starts.',
    skills: ['testing', 'error-handling'],
  }),
  fillEx({
    slug: 'fill-rejects-await', title: 'Wait for the rejection',
    prompt: 'Complete the test so it waits for `loadUser(0)` to reject with a `NotFoundError`.',
    template: 'test("loadUser rejects unknown ids", async () => {\n  ___ assert.___(() => loadUser(0), { name: "NotFoundError" });\n});',
    blanks: [['await'], ['rejects']],
    hints: ['The assertion returns a promise.', 'One assertion is the async counterpart of `throws`.'],
    explanation: '`assert.rejects` returns a promise that settles once the check is done, and `await` makes the test wait for it. Without `await`, the test ends early and passes even if `loadUser` resolves.',
    skills: ['testing', 'async-control-flow'],
  }),
  fillEx({
    slug: 'fill-throws-matcher', title: 'Match the error message',
    prompt: 'Complete the matcher so the test passes only when the thrown error is a `RangeError` whose message mentions "negative".',
    template: 'assert.throws(() => sqrt(-1), { ___: "RangeError", ___: /negative/ });',
    blanks: [['name'], ['message']],
    hints: ['Error objects carry their class name and their text in two standard properties.'],
    explanation: 'A matcher object compares each listed property. `name` checks the error type and `message` (a regex here) checks the text. An unrelated `TypeError` from a typo would now fail the test.',
    skills: ['testing', 'error-handling'],
  }),
  fillEx({
    slug: 'fill-assertion-fields', title: 'Read the diagnosis',
    prompt: 'Complete the logging so it prints what the code produced, then what the test wanted.',
    template: 'try {\n  assert.equal(add(2, 2), 5);\n} catch (err) {\n  console.log(err.___, err.___);\n}',
    blanks: [['actual'], ['expected']],
    hints: ['An `AssertionError` stores both sides of the comparison.'],
    explanation: '`err.actual` is 4 (what `add` returned) and `err.expected` is 5 (what the test asserted). Comparing the two is usually the fastest way to diagnose a failure.',
    skills: ['testing'],
  }),
  fillEx({
    slug: 'fill-boundary-probes', title: 'Boundary probes', difficulty: 1,
    prompt: 'Complete `boundaryProbes(min, max)` so it returns the last invalid and first valid value on each side of an inclusive range.',
    template: 'function boundaryProbes(min, max) {\n  return [min ___ 1, min, max, max ___ 1];\n}',
    blanks: [['-'], ['+']],
    hints: ['One probe sits just below the range, the other just above it.'],
    explanation: '`min - 1` is the last invalid value below the range and `max + 1` the first invalid value above it. Together with `min` and `max`, these four values catch `<` versus `<=` mistakes on both ends.',
    skills: ['test-design'],
  }),
  fillEx({
    slug: 'fill-distinguishing-ages', title: 'Pin the boundary',
    prompt: 'The rule is "18 and over may sign up". Fill in the two ages that pin the boundary exactly.',
    template: 'assert.equal(canSignUp(___), true);\nassert.equal(canSignUp(___), false);',
    blanks: [['18'], ['17']],
    hints: ['The first value is the smallest allowed age.'],
    explanation: '18 is the first valid age and 17 is the last invalid one. A buggy `age > 18` fails the first assertion, and a buggy `age >= 17` fails the second.',
    skills: ['test-design'],
  }),
  fillEx({
    slug: 'fill-pages-needed', title: 'Round up the pages',
    prompt: 'Complete `pagesNeeded` so 21 items at 10 per page needs 3 pages and 20 items needs 2.',
    template: 'function pagesNeeded(total, perPage) {\n  return Math.___(total / perPage);\n}',
    blanks: [['ceil']],
    hints: ['A partly filled last page still counts as a page.'],
    explanation: '`Math.ceil` rounds up, so 2.1 becomes 3 while an exact 2 stays 2. The boundary pair 20 and 21 is exactly what a test should probe here.',
    skills: ['test-design'],
  }),
  fillEx({
    slug: 'fill-aaa-comments', title: 'Name the phases', mode: 'text',
    prompt: 'Fill each blank with the name of the test phase, one word each.',
    template: '// ___\nconst cart = [{ priceCents: 250, qty: 4 }];\n// ___\nconst total = cartTotal(cart);\n// ___\nassert.equal(total, 1000);',
    blanks: [['arrange'], ['act'], ['assert']],
    hints: ['The pattern is often shortened to AAA.'],
    explanation: 'Arrange builds the inputs, Act calls the code under test once, and Assert checks the observable result. Labeling the phases makes a test easy to scan.',
    skills: ['testing'],
  }),
  fillEx({
    slug: 'fill-run-case', title: 'Run one case',
    prompt: 'Complete `runCase` so it spreads the argument array into the call and compares strictly.',
    template: 'function runCase(fn, args, expected) {\n  const got = fn(___args);\n  return got ___ expected;\n}',
    blanks: [['...'], ['===']],
    hints: ['`args` is an array, but `fn` wants separate arguments.', 'Strict comparison does not coerce types.'],
    explanation: 'Spread syntax turns `[2, 3]` into `fn(2, 3)`. Strict equality makes `"5"` and `5` different, so a function returning the wrong type is caught.',
    skills: ['testing'],
  }),
  fillEx({
    slug: 'fill-verify-shape', title: 'The verify suite shape',
    prompt: 'Complete the suite in the shape the test-writing drills use.',
    template: 'export function ___(candidate) {\n  assert.equal(___("hello"), "Hello");\n  assert.equal(candidate(""), "");\n}',
    blanks: [['verify'], ['candidate']],
    hints: ['The grader calls your exported suite with each implementation.'],
    explanation: 'The grader imports `verify` and calls it once per implementation, passing it in as `candidate`. Every assertion exercises that parameter, never a fixed import.',
    skills: ['testing'],
  }),
  fillEx({
    slug: 'fill-mutation-test', title: 'Snapshot the input',
    prompt: 'Complete the test so it fails if `sortedNumbers` mutates its input.',
    template: 'const input = [3, 1, 2];\nconst snapshot = [___input];\nsortedNumbers(input);\nassert.___(input, snapshot);',
    blanks: [['...'], ['deepStrictEqual', 'deepEqual']],
    hints: ['The snapshot must be a separate copy.', 'The comparison is between two arrays.'],
    explanation: 'Spreading into a new array makes an independent copy before the call. A structural comparison afterwards then detects any reordering of `input`.',
    skills: ['testing', 'immutability'],
  }),
  fillEx({
    slug: 'fill-discount-round', title: 'Exact cents',
    prompt: 'Complete `applyDiscount` so it returns whole cents, rounding half up: `applyDiscount(999, 50)` is `500`.',
    template: 'function applyDiscount(totalCents, percent) {\n  return Math.___(totalCents * (100 - percent) / 100);\n}',
    blanks: [['round']],
    hints: ['999 * 50 / 100 is 499.5.'],
    explanation: '`Math.round` turns 499.5 into 500. `Math.floor` would give 499, which is exactly the kind of defect a test at a .5 value catches.',
    skills: ['testing'],
  }),
  fillEx({
    slug: 'fill-copy-with-change', title: 'Return new state',
    prompt: 'Complete both functions so neither mutates its input.',
    template: 'function appendLog(log, entry) {\n  return [___log, entry];\n}\n\nfunction withStatus(order, status) {\n  return { ___order, status };\n}',
    blanks: [['...'], ['...']],
    hints: ['Spread copies the existing items or properties into a new array or object.'],
    explanation: 'Spreading creates a new array or object that contains the old contents plus the change. The caller\'s values stay untouched, so tests can compare before and after safely.',
    skills: ['immutability'],
  }),
  fillEx({
    slug: 'fill-inject-now', title: 'Inject the clock',
    prompt: 'Make time a parameter, then write the exact boundary moment in the test (a session is expired at exactly `createdAt + ttlMs`).',
    template: 'function isExpired(session, ___) {\n  return now >= session.createdAt + session.ttlMs;\n}\n\nassert.equal(isExpired({ createdAt: 0, ttlMs: 1000 }, ___), true);',
    blanks: [['now'], ['1000']],
    hints: ['The body already reads a variable called `now`.', 'Expired "at exactly" means the boundary value itself.'],
    explanation: 'With `now` as a parameter, the test chooses the moment. Passing 1000 checks the exact boundary, which separates `>=` from a buggy `>`.',
    skills: ['testing'],
  }),
  fillEx({
    slug: 'fill-spy', title: 'A spy logger', difficulty: 1,
    prompt: 'Complete the spy so it records every message, then assert on what it recorded.',
    template: 'const calls = [];\nconst log = (msg) => calls.___(msg);\nsaveNote({ id: "n1" }, { log });\nassert.deepStrictEqual(___, ["saved n1"]);',
    blanks: [['push'], ['calls']],
    hints: ['Recording means adding to the array.'],
    explanation: '`calls.push(msg)` keeps every message in order. After the act step, the test asserts on the array, turning a side effect into data.',
    skills: ['testing'],
  }),
  fillEx({
    slug: 'fill-percentile', title: 'Nearest rank',
    prompt: 'Complete the nearest-rank percentile: round the rank up, then convert it to a 0-based index.',
    template: 'const rank = Math.max(1, Math.___((p / 100) * sorted.length));\nreturn sorted[rank ___ 1];',
    blanks: [['ceil'], ['-']],
    hints: ['Nearest rank never rounds down.', 'Ranks start at 1, but indexes start at 0.'],
    explanation: '`Math.ceil` gives the smallest rank that covers p percent of the samples. Subtracting 1 turns that rank into an array index.',
    skills: ['observability'],
  }),
  fillEx({
    slug: 'fill-vocab-coverage', title: 'Coverage vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: '100% line coverage proves that every line ___ during the tests. It does not prove that the results were ___. A test with no assertions can only fail if the code ___ an error.',
    blanks: [['ran', 'executed', 'run'], ['checked', 'asserted', 'verified', 'tested'], ['throws', 'raises']],
    hints: ['Coverage counts lines that executed, not checks that were made.'],
    explanation: 'Coverage measures execution, not verification. A test without assertions passes unless something throws, so it can reach high coverage while checking nothing.',
    skills: ['testing'],
  }),
  fillEx({
    slug: 'fill-vocab-flaky', title: 'Flakiness vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A test that passes and fails on the same code is called ___. A test that passes in the full run but fails alone usually depends on shared ___ left by another test. Replacing a fixed sleep with a fake ___ makes timing tests deterministic.',
    blanks: [['flaky', 'flakey'], ['state', 'data', 'fixtures'], ['clock', 'timer', 'timers']],
    hints: ['Think about the smells lesson and the fake clock from the systems view.'],
    explanation: 'Flaky tests come from non-determinism such as shared state and real time. Isolating state per test and controlling time with a fake clock removes the randomness.',
    skills: ['testing', 'reliability'],
  }),
  fillEx({
    slug: 'fill-vocab-testable', title: 'Testable design vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A function whose output depends only on its inputs, with no side effects, is ___. Passing a clock or logger in as a parameter is called dependency ___. A fake function that records how it was called is a ___.',
    blanks: [['pure'], ['injection'], ['spy']],
    hints: ['These terms come from the Testable Design module.'],
    explanation: 'Pure functions are trivially testable. Dependency injection lets tests swap real clocks and loggers for fakes, and a spy records calls so the test can assert on them.',
    skills: ['testing'],
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a symptom: an input and the wrong result, or a test that passes or fails when it shouldn't. In this course, the bug can be in the code **or in the test**. Trace the example, then click the line that causes the problem.

### Worked example

\`\`\`js
test("isAdult accepts 18", () => {
  const result = isAdult(18);
  assert.equal(result, true);
});

function isAdult(age) {
  return age > 18;
}
\`\`\`

Symptom: the test fails with \`actual: false\`. The test is right, because the rule says 18 and over. Trace the function: \`18 > 18\` is \`false\`. The bug is the \`>\` on line 7, which should be \`>=\`. This is exactly why boundary values make good tests.

### Common mistakes

- Blaming the assertion line because that is where the failure is *reported*. Find where the wrong value is *created*.
- Assuming the test is always right. A test with a wrong expected value or a missing \`await\` is a bug too.
- For two-line bugs, clicking only one. Some fixes need two lines to change, such as two lines that must swap.
`, [
  spotEx({
    slug: 'spot-equal-objects', title: 'Same user, failing test', difficulty: 1,
    prompt: '`makeUser("Ada")` correctly returns `{ name: "Ada" }`, but this test fails with "Values have same structure but are not reference-equal". Click the buggy line.',
    code: code`
      test("makeUser sets the name", () => {
        const user = makeUser("Ada");
        assert.equal(user, { name: "Ada" });
      });`,
    bugLines: [3],
    hints: ['Which comparison does `assert.equal` use?'],
    explanation: '`assert.equal` uses `===`, and the literal on line 3 is a different object from the one `makeUser` built. `assert.deepStrictEqual` compares structure and passes.',
    skills: ['debugging', 'testing'],
  }),
  spotEx({
    slug: 'spot-throws-no-arrow', title: 'The error escapes', difficulty: 1,
    prompt: '`parse("")` throws as designed, but this test fails with that error instead of passing. Click the buggy line.',
    code: code`
      test("parse rejects empty input", () => {
        assert.throws(parse(""), /empty/);
      });`,
    bugLines: [2],
    hints: ['When does `parse("")` run: before or inside `assert.throws`?'],
    explanation: 'Line 2 calls `parse("")` while building the arguments, so the error is thrown before `assert.throws` can catch it. Writing `() => parse("")` hands over a function for it to call.',
    skills: ['debugging', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-rejects-no-await', title: 'A test that cannot fail',
    prompt: 'Someone breaks `loadUser` so it resolves for id 0, yet this test still passes (later, an unhandled rejection warning appears). Click the buggy line.',
    code: code`
      test("loadUser rejects unknown ids", async () => {
        const id = 0;
        assert.rejects(() => loadUser(id), { name: "NotFoundError" });
      });`,
    bugLines: [3],
    hints: ['What does `assert.rejects` return, and does the test wait for it?'],
    explanation: '`assert.rejects` returns a promise. Line 3 does not await it, so the test function finishes and passes before the check runs. Adding `await` makes the test wait for the verdict.',
    skills: ['debugging', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-first-mismatch-min', title: 'Missing extra element',
    prompt: '`firstMismatch([1, 2], [1, 2, 3])` returns `-1` instead of `2`. Click the buggy line.',
    code: code`
      function firstMismatch(a, b) {
        const n = Math.min(a.length, b.length);
        for (let i = 0; i < n; i++) {
          if (a[i] !== b[i]) return i;
        }
        return -1;
      }`,
    bugLines: [2],
    hints: ['How far does the loop go for these two arrays?'],
    explanation: 'With `Math.min`, the loop stops after index 1 and never sees that `b` has an extra element. Using `Math.max` compares `undefined` with `3` at index 2 and reports the difference.',
    skills: ['debugging', 'testing'],
  }),
  spotEx({
    slug: 'spot-capture-error-swapped', title: 'Captured nothing',
    prompt: '`captureError(() => { throw new Error("x"); })` returns `null`, and `captureError(() => 1)` throws `ReferenceError: err is not defined`. Click the buggy lines.',
    code: code`
      function captureError(fn) {
        try {
          fn();
        } catch (err) {
          return null;
        }
        return err;
      }`,
    bugLines: [5, 7],
    hints: ['Which return belongs to the "it threw" path?', '`err` only exists inside the catch block.'],
    explanation: 'The two returns are swapped. Line 5 runs when `fn` throws and should return `err`. Line 7 runs after a normal return and should return `null`, because `err` is out of scope there.',
    skills: ['debugging', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-deep-equal-keys', title: 'Extra keys ignored',
    prompt: '`deepEqual({ a: 1 }, { a: 1, b: 2 })` returns `true`. Click the buggy line.',
    code: code`
      function deepEqual(a, b) {
        if (a === b) return true;
        if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
        const keysA = Object.keys(a);
        const keysB = Object.keys(b);
        if (keysA.length > keysB.length) return false;
        for (const k of keysA) {
          if (!deepEqual(a[k], b[k])) return false;
        }
        return true;
      }`,
    bugLines: [6],
    hints: ['The loop only visits the keys of `a`. What if `b` has more?'],
    explanation: 'Line 6 only rejects when `a` has more keys. When `b` has extra keys, the loop over `keysA` never notices them. The check must be `keysA.length !== keysB.length`.',
    skills: ['debugging', 'testing'],
  }),
  spotEx({
    slug: 'spot-boundary-gt', title: 'Eighteen rejected', difficulty: 1,
    prompt: 'The rule is "18 and over". `canSignUp(18)` returns `false`. Click the buggy line.',
    code: code`
      function canSignUp(age) {
        if (typeof age !== "number") return false;
        return age > 18;
      }`,
    bugLines: [3],
    hints: ['Evaluate the comparison with 18.'],
    explanation: '`18 > 18` is false, so the boundary value is rejected. Line 3 should use `>=`. A boundary probe at exactly 18 catches this bug immediately.',
    skills: ['debugging', 'test-design'],
  }),
  spotEx({
    slug: 'spot-pages-floor', title: 'Last page lost',
    prompt: '`pagesNeeded(21, 10)` returns `2`, so the 21st item never appears. Click the buggy line.',
    code: code`
      function pagesNeeded(total, perPage) {
        if (total === 0) return 0;
        return Math.floor(total / perPage);
      }`,
    bugLines: [3],
    hints: ['21 / 10 is 2.1. Which rounding keeps the partial page?'],
    explanation: '`Math.floor(2.1)` drops the partial last page. Line 3 needs `Math.ceil`. The probe pair 20 and 21 is the boundary that exposes this.',
    skills: ['debugging', 'test-design'],
  }),
  spotEx({
    slug: 'spot-tautology', title: 'Always green',
    prompt: 'A teammate breaks `cartTotal` so it always returns `0`, and this test still passes. Click the buggy line.',
    code: code`
      test("cartTotal sums the cart", () => {
        const cart = [{ priceCents: 500, qty: 2 }];
        const total = cartTotal(cart);
        assert.equal(total, total);
      });`,
    bugLines: [4],
    hints: ['What is the expected value in this assertion?'],
    explanation: 'Line 4 compares the result with itself, which is always true. The expected value must be an independent number, here `1000`.',
    skills: ['debugging', 'testing'],
  }),
  spotEx({
    slug: 'spot-run-suite-spread', title: 'Every case fails',
    prompt: '`runSuite((a, b) => a + b, [{ name: "two", args: [1, 1], expect: 2 }])` returns `["two"]` even though addition is correct. Click the buggy line.',
    code: code`
      function runSuite(fn, cases) {
        const failures = [];
        for (const c of cases) {
          const got = fn(c.args);
          if (got !== c.expect) failures.push(c.name);
        }
        return failures;
      }`,
    bugLines: [4],
    hints: ['What are `a` and `b` when `fn` receives one array?'],
    explanation: 'Line 4 passes the whole array as `a` and leaves `b` undefined, so `[1, 1] + undefined` is the string `"1,1undefined"`. Spreading with `fn(...c.args)` passes the arguments separately.',
    skills: ['debugging', 'testing'],
  }),
  spotEx({
    slug: 'spot-runner-return', title: 'Passing tests reported as failures',
    prompt: 'With this runner, the reporter correctly receives `{ name, pass: true }` for a passing test, but `run` returns `false`. Click the buggy line.',
    code: code`
      function makeRunner(reporter) {
        return function run(name, fn) {
          try {
            fn();
          } catch (err) {
            reporter({ name, pass: false, message: String(err.message) });
            return false;
          }
          reporter({ name, pass: true });
          return false;
        };
      }`,
    bugLines: [10],
    hints: ['Which return runs after a normal call to `fn`?'],
    explanation: 'Line 10 is the success path, reached only when `fn()` did not throw. It must return `true`. The reporter call above it is correct, which is why the bug only shows in the return value.',
    skills: ['debugging', 'testing'],
  }),
  spotEx({
    slug: 'spot-sort-alias', title: 'The caller\'s array moved',
    prompt: 'After `sortedNumbers(prices)`, the caller\'s `prices` array is reordered too. Click the buggy line.',
    code: code`
      function sortedNumbers(items) {
        const out = items;
        out.sort((a, b) => a - b);
        return out;
      }`,
    bugLines: [2],
    hints: ['Does line 2 copy the array?'],
    explanation: 'The mutation happens on line 3, but the cause is line 2: `out` is the same array as `items`, not a copy. `const out = [...items];` makes the sort affect only the copy.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-suite-wrong-expect', title: 'Suite rejects a correct validator',
    prompt: 'Usernames must be 3 to 16 characters. This `verify` suite throws for a **correct** `isValidUsername`. Click the buggy line.',
    code: code`
      export function verify(candidate) {
        assert.equal(candidate("ada"), true);
        assert.equal(candidate("grace_h"), true);
        assert.equal(candidate("ab"), true);
        assert.equal(candidate("a".repeat(17)), false);
      }`,
    bugLines: [4],
    hints: ['How long is "ab"?'],
    explanation: '"ab" is 2 characters, below the minimum of 3, so a correct validator returns `false`. Line 4 expects the wrong value. Fixing it also gives the suite a much-needed rejection case at the lower boundary.',
    skills: ['debugging', 'testing'],
  }),
  spotEx({
    slug: 'spot-discount-floor', title: 'Half a cent short',
    prompt: 'Discounts round half up. `applyDiscount(999, 50)` returns `499` instead of `500`. Click the buggy line.',
    code: code`
      function applyDiscount(totalCents, percent) {
        if (percent < 0 || percent > 100) throw new RangeError("bad percent");
        const raw = totalCents * (100 - percent) / 100;
        return Math.floor(raw);
      }`,
    bugLines: [4],
    hints: ['`raw` is 499.5 here.'],
    explanation: '`Math.floor` always rounds down, so 499.5 becomes 499. Line 4 needs `Math.round`. A suite that tests only round numbers like `applyDiscount(1000, 10)` never notices.',
    skills: ['debugging', 'testing'],
  }),
  spotEx({
    slug: 'spot-hidden-clock', title: 'Passes only on weekends',
    prompt: 'The test `isWeekend(saturdayMs) === true` passes on Saturdays and Sundays but fails every other day. Click the buggy line.',
    code: code`
      function isWeekend(nowMs) {
        const day = new Date().getUTCDay();
        return day === 0 || day === 6;
      }`,
    bugLines: [2],
    hints: ['Where does the date actually come from?'],
    explanation: 'Line 2 ignores the injected `nowMs` and reads the real clock, so the result depends on when the test runs. `new Date(nowMs).getUTCDay()` makes the function pure and the test deterministic.',
    skills: ['debugging', 'testing'],
  }),
  spotEx({
    slug: 'spot-expiry-boundary', title: 'Lives one tick too long',
    prompt: 'A session is expired at exactly `createdAt + ttlMs`. `isExpired({ createdAt: 0, ttlMs: 1000 }, 1000)` returns `false`. Click the buggy line.',
    code: code`
      function isExpired(session, now) {
        const expiresAt = session.createdAt + session.ttlMs;
        return now > expiresAt;
      }`,
    bugLines: [3],
    hints: ['Evaluate the comparison at now = 1000.'],
    explanation: '`1000 > 1000` is false, so the session stays alive at its expiry moment. Line 3 must use `>=`. The injected clock is what lets a test hit this exact moment.',
    skills: ['debugging', 'testing'],
  }),
  spotEx({
    slug: 'spot-with-status-mutates', title: 'Original order changed',
    prompt: 'After `const shipped = withStatus(order, "shipped")`, `order.status` is also `"shipped"` and `shipped === order` is `true`. Click the buggy lines.',
    code: code`
      function withStatus(order, status) {
        order.status = status;
        return order;
      }`,
    bugLines: [2, 3],
    hints: ['The function should build a new object rather than edit the old one.'],
    explanation: 'Line 2 mutates the input and line 3 returns the same object. Both change: drop the assignment and return `{ ...order, status }`, a new object that leaves the original alone.',
    skills: ['debugging', 'immutability'],
  }),
  spotEx({
    slug: 'spot-assert-before-act', title: 'The spy is empty',
    prompt: 'This test fails with `actual: []`, even though `processOrder` logs correctly. Click the buggy lines.',
    code: code`
      test("processOrder logs the id", () => {
        const calls = [];
        const deps = { now: () => 5, log: (m) => calls.push(m) };
        assert.deepStrictEqual(calls, ["processed o1 at 5"]);
        processOrder({ id: "o1" }, deps);
      });`,
    bugLines: [4, 5],
    hints: ['Arrange, act, assert. Which phase is out of place?'],
    explanation: 'The assertion on line 4 runs before the act on line 5, so the spy has recorded nothing yet. Swapping lines 4 and 5 restores Arrange-Act-Assert.',
    skills: ['debugging', 'testing'],
  }),
  spotEx({
    slug: 'spot-shared-fixture', title: 'Passes alone, fails together',
    prompt: '"starts empty" passes when run alone but fails in the full run with `actual: 1`. Click the buggy line.',
    code: code`
      const cart = [];

      test("adds one item", () => {
        cart.push({ sku: "a" });
        assert.equal(cart.length, 1);
      });

      test("starts empty", () => {
        assert.equal(cart.length, 0);
      });`,
    bugLines: [1],
    hints: ['Which state do the two tests share?'],
    explanation: 'Line 1 creates one array shared by every test, so the first test leaves an item behind for the second. Each test should build its own cart, for example `const cart = [];` inside the test or in a fresh setup function.',
    skills: ['debugging', 'testing'],
  }),
  spotEx({
    slug: 'spot-retry-extra', title: 'One retry too many',
    prompt: 'With `retries: 2`, an always-failing `fn` should be called 3 times (1 try + 2 retries). It is called 4 times. Click the buggy line.',
    code: code`
      async function retryWithBackoff(fn, { retries, baseMs, sleep }) {
        for (let attempt = 0; ; attempt++) {
          try {
            return await fn();
          } catch (err) {
            if (attempt > retries) throw err;
            await sleep(baseMs * 2 ** attempt);
          }
        }
      }`,
    bugLines: [6],
    hints: ['Trace attempt = 0, 1, 2. When does it give up?'],
    explanation: 'With `>`, attempt 2 still retries, so a fourth call happens before attempt 3 gives up. Line 6 must use `>=`. A spy `fn` that counts calls makes this easy to test.',
    skills: ['debugging', 'reliability'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas: an assertion and its job, a test smell and its symptom, a defective implementation and the test that catches it. Seeing similar tools side by side helps you tell apart the ones that are easy to confuse.

### Worked example

Match each assertion with its use:

- \`assert.equal\` → the same primitive value or the very same object (\`===\`)
- \`assert.deepStrictEqual\` → two separately built arrays or objects with the same contents
- \`assert.rejects\` → an async function that should fail

Start with the pairs you are sure of. \`rejects\` is the only one about promises, so place it first. That leaves two choices, and "separately built" points to deep equality.

### Common mistakes

- Matching by a shared keyword instead of meaning. "Throws" and "rejects" both describe failure, but only one works with promises.
- Guessing early. Place the certain pairs first. Each one narrows the remaining choices.
`, [
  matchEx({
    slug: 'match-assert-methods', title: 'Assertion methods',
    prompt: 'Match each `node:assert/strict` method with what it checks.',
    pairs: [['`assert.equal`', 'Values are identical with ==='], ['`assert.deepStrictEqual`', 'Nested contents match, types included'], ['`assert.throws`', 'A function throws when called'], ['`assert.rejects`', 'A promise settles with a rejection'], ['`assert.ok`', 'A value is truthy'], ['`assert.notStrictEqual`', 'Two values are not ===']],
    hints: ['Only one method is about promises.'],
    explanation: 'Use `equal` for primitives and identity, `deepStrictEqual` for structure, `throws` for synchronous errors, and `rejects` (awaited) for async failures. `ok` checks truthiness and `notStrictEqual` asserts a difference.',
    skills: ['testing'],
  }),
  matchEx({
    slug: 'match-assertion-error', title: 'Inside an AssertionError',
    prompt: 'A test ran `assert.equal(add(2, 2), 5)` and failed. Match each property of the error with its value.',
    pairs: [['`err.actual`', '4'], ['`err.expected`', '5'], ['`err.operator`', 'strictEqual'], ['`err.code`', 'ERR_ASSERTION'], ['`err.name`', 'AssertionError']],
    hints: ['`actual` is what the code produced.'],
    explanation: '`actual` holds the produced value (4), `expected` the asserted one (5), and `operator` the comparison used. Every assertion failure shares the `code` `"ERR_ASSERTION"` and the name `AssertionError`.',
    skills: ['testing'],
  }),
  matchEx({
    slug: 'match-boundary-probes', title: 'Probes for a range',
    prompt: 'A quantity field accepts whole numbers from 1 to 99 inclusive. Match each probe with its role.',
    pairs: [['`0`', 'Last invalid value below the range'], ['`1`', 'Smallest valid value'], ['`99`', 'Largest valid value'], ['`100`', 'First invalid value above the range']],
    explanation: 'The four probes sit on each side of both edges of the range. `<` versus `<=` mistakes change the result only at these values, so they catch off-by-one bugs that mid-range inputs like 50 never reveal.',
    skills: ['test-design'],
  }),
  matchEx({
    slug: 'match-equivalence-classes', title: 'Classes per function',
    prompt: 'Match each function with the set of equivalence classes that covers its behavior.',
    pairs: [['`classifyNumber(n)`', 'negative, zero, positive'], ['`classifyList(items)`', 'empty, single, many'], ['`classifyString(s)`', 'empty, whitespace only, has text'], ['`isEven(n)`', 'even, odd'], ['`freeShipping(totalCents)`', 'at or below the limit, above the limit']],
    hints: ['Think about which inputs each function treats differently.'],
    explanation: 'Each class groups inputs the function treats the same way, so one representative per class covers that behavior. Pair the classes with boundary probes where they meet, such as exactly at the shipping limit.',
    skills: ['test-design'],
  }),
  matchEx({
    slug: 'match-aaa-lines', title: 'Phases of a test',
    prompt: 'Match each line of a test with its phase.',
    pairs: [['`const cart = [{ priceCents: 500, qty: 2 }];`', 'Arrange'], ['`const total = cartTotal(cart);`', 'Act'], ['`assert.equal(total, 1000);`', 'Assert'], ['`test("cartTotal doubles a qty of 2", () => {`', 'Names the behavior under test']],
    explanation: 'Arrange builds inputs, Act calls the code under test once, and Assert checks the result. The test name states the behavior so a red build explains itself.',
    skills: ['testing'],
  }),
  matchEx({
    slug: 'match-defect-catcher', title: 'Which test catches it?', difficulty: 2,
    prompt: 'Match each defective implementation with the assertion that exposes it.',
    pairs: [['`capitalize` that uppercases the whole string', 'capitalize("hello World") is "Hello World"'], ['`truncate` that cuts one character early', 'a string of exactly max length is unchanged'], ['`unique` that keeps the last duplicate', 'unique(["b", "a", "b"]) keeps order b, a'], ['`sortedNumbers` using default sort()', 'sorting [10, 9, 1] gives [1, 9, 10]'], ['`sortedCopy` that sorts in place', 'the input equals its snapshot after the call']],
    hints: ['For each defect, ask which input makes it disagree with a correct version.'],
    explanation: 'Each assertion targets the one input where the defect and the contract disagree. That is the core skill of the test-writing drills: name the likely defect, then pick the input that exposes it.',
    skills: ['testing', 'test-design'],
  }),
  matchEx({
    slug: 'match-test-doubles', title: 'Test doubles',
    prompt: 'Match each kind of test double with its description.',
    pairs: [['stub', 'Returns a canned answer'], ['spy', 'Records how it was called'], ['fake', 'A working lightweight version, like a fake clock'], ['fault injector', 'Fails on demand to exercise error paths']],
    explanation: 'Stubs feed inputs into the code under test, spies capture outputs it sends to dependencies, and fakes are simplified real implementations. A dependency that fails the first N calls is a fault injector, used to test retries and fallbacks.',
    skills: ['testing'],
  }),
  matchEx({
    slug: 'match-impure-to-injected', title: 'Make it testable',
    prompt: 'Match each hidden dependency with the testable replacement.',
    pairs: [['`Date.now()` inside the function', 'A now parameter or clock function'], ['`Math.random()` inside the function', 'An injected random function'], ['`console.log` inside the function', 'An injected log function'], ['a real `setTimeout` delay', 'A fake clock you advance'], ['a module-level settings object', 'Settings passed in as an argument']],
    hints: ['Each replacement moves the dependency into the parameter list.'],
    explanation: 'Every hidden dependency becomes a parameter. The test then supplies a fixed time, a predictable "random" value, a spy logger, a fake clock, or explicit settings, so results are the same on every run.',
    skills: ['testing'],
  }),
  matchEx({
    slug: 'match-test-smells', title: 'Test smells', difficulty: 2,
    prompt: 'Match each test smell with the problem it causes.',
    pairs: [['A test with no assertions', 'Passes unless the code throws'], ['Sleeping 500ms, then asserting', 'Slow every run and still flaky'], ['Asserting a helper was called twice', 'Breaks on a correct refactor'], ['Tests sharing one module-level array', 'Results depend on test order'], ['Auto-retrying failed tests until green', 'Hides real intermittent bugs']],
    explanation: 'Each smell either lets bugs through (no assertions, auto-retry) or makes tests fail for the wrong reasons (sleep waits, pinned internals, shared state). Good suites assert on behavior, control time, and isolate state.',
    skills: ['testing', 'reliability'],
  }),
  matchEx({
    slug: 'match-flaky-causes', title: 'Diagnose the flake', difficulty: 2,
    prompt: 'Match each symptom with its most likely cause.',
    pairs: [['Fails only between 23:00 and midnight', 'Reads the real clock or time zone'], ['Fails about 1 run in 20 with a different value each time', 'Uses unseeded randomness'], ['Passes in the full suite, fails when run alone', 'Relies on setup done by another test'], ['Fails only on the slower CI machine', 'Waits a fixed time for async work']],
    hints: ['Time of day, randomness, order, and speed are the usual suspects.'],
    explanation: 'Each symptom points to one source of non-determinism. Inject the clock, inject or seed the randomness, give each test its own setup, and await completion instead of sleeping.',
    skills: ['testing', 'reliability'],
  }),
  matchEx({
    slug: 'match-systems-testing', title: 'Testing at scale',
    prompt: 'Match each practice with what it verifies.',
    pairs: [['contract test', 'A provider still returns the fields a consumer reads'], ['load test', 'Latency and errors under expected peak traffic'], ['canary release', 'A new version on a small share of real traffic'], ['fault injection', 'Behavior when a dependency fails'], ['p95 latency', '95% of requests finish within this time']],
    explanation: 'Unit tests cannot see these system properties. Contract tests catch API drift between teams, load tests and percentiles measure performance against an SLO, canaries limit the damage of a bad release, and fault injection proves the failure paths work.',
    skills: ['observability', 'reliability'],
  }),
  matchEx({
    slug: 'match-helper-results', title: 'Helper results', difficulty: 2,
    prompt: 'Match each call (using the helpers from this course) with its result.',
    pairs: [['`boundaryProbes(1, 5)`', '[0, 1, 5, 6]'], ['`retryDelays(3, 100)`', '[100, 200, 400]'], ['`pagesNeeded(21, 10)`', '3'], ['`percentile([5, 1, 9, 3], 75)`', '5'], ['`applyDiscount(999, 50)`', '500']],
    hints: ['Nearest rank for p75 of 4 samples is rank 3 of the sorted list.'],
    explanation: 'Probes surround both edges, delays double from the base, pages round up, and p75 of `[1, 3, 5, 9]` by nearest rank is the 3rd value, 5. `999 * 50 / 100` is 499.5, which rounds half up to 500.',
    skills: ['test-design'],
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, as long as you stay active.

At each checkpoint, **predict the next step before you reveal it**. Predicting and then checking is far stronger than reading passively.

### Worked example

This lesson's exercises *are* the worked examples. They cover the course in order: assertions, test design, writing suites, testable design, and quality at scale. Try this on each one:

1. Read the step.
2. Answer the checkpoint: what should happen next, or what will this test report?
3. Lock it in, then compare with the next step.

When a checkpoint asks what a test reports, run it in your head the way the test runner would: arrange, act, then evaluate the assertion with the real values.

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you won't learn much from the example.
- Reading only the final code. The reasoning in the middle steps is what you need for the next problem.
`, [
  stepsEx({
    slug: 'worked-choose-assertion', title: 'Choosing the right equality', difficulty: 1,
    prompt: 'Goal: test `tagList("a, b")`, which returns a new array `["a", "b"]`.',
    steps: [
      { text: 'First try: `assert.equal(tagList("a, b"), ["a", "b"]);`.',
        question: 'What happens when this runs against a correct `tagList`?', options: ['It passes', 'It throws, because the arrays are different references', 'It throws a TypeError'], answer: 1 },
      { text: '`assert.equal` uses `===`. The returned array and the literal are two separate objects, so the test fails even though the function is correct. Switch to `assert.deepStrictEqual`, which compares contents.',
        question: 'A buggy version returns `["a", " b"]` (it forgot to trim). Does `deepStrictEqual` catch it?', options: ['Yes, `" b"` is not `"b"`', 'No, deep equality ignores whitespace'], answer: 0 },
      { text: 'Deep strict equality compares every element exactly, so the untrimmed `" b"` fails. It also compares types.',
        question: 'Another bug returns `[1, 2]` for the input `"1, 2"`, but the contract says tags are strings. Does `deepStrictEqual(result, ["1", "2"])` catch it?', options: ['Yes, the number 1 is not the string "1"', 'No, `"1"` and `1` count as equal'], answer: 0 },
      { text: 'Final test:\n\n```js\ntest("tagList splits and trims", () => {\n  assert.deepStrictEqual(tagList("a, b"), ["a", "b"]);\n  assert.deepStrictEqual(tagList("1, 2"), ["1", "2"]);\n});\n```\n\nUse `equal` for primitives and identity, and `deepStrictEqual` for structure.' },
    ],
    hints: ['Ask whether you care about identity or contents.'],
    explanation: 'Arrays built separately are never `===`, so structural comparison is required. Strict deep equality also catches whitespace and type bugs that a loose comparison would miss.',
    skills: ['testing'],
  }),
  stepsEx({
    slug: 'worked-test-a-throw', title: 'Testing code that throws',
    prompt: 'Goal: test that `parseAge("abc")` throws a `TypeError` whose message mentions "number".',
    steps: [
      { text: 'A first draft calls the function directly: `assert.throws(parseAge("abc"));`.',
        question: 'What does the test runner report?', options: ['A pass', 'A failure caused by the TypeError itself', 'A pass with a warning'], answer: 1 },
      { text: '`parseAge("abc")` runs while the arguments are evaluated, so the error escapes before `assert.throws` exists. Wrap it: `assert.throws(() => parseAge("abc"));`.',
        question: 'If `parseAge` had a typo and threw `ReferenceError` instead, would this version pass?', options: ['Yes, any error satisfies it', 'No, it requires a TypeError'], answer: 0 },
      { text: 'Without a matcher, any error passes, including bugs. Add a matcher object: `{ name: "TypeError", message: /number/ }`.',
        question: 'Which of these would the final test reject?', options: ['`throw new TypeError("expected a number")`', '`throw new TypeError("bad input")`', 'Both'], answer: 1 },
      { text: 'Final test:\n\n```js\ntest("parseAge rejects non-numeric text", () => {\n  assert.throws(() => parseAge("abc"), { name: "TypeError", message: /number/ });\n});\n```\n\nThe arrow lets `assert.throws` catch the error, and the matcher makes sure it is the right one.' },
    ],
    hints: ['A matcher narrows "some error" to "this error".'],
    explanation: 'The arrow function defers the call so `assert.throws` can catch the error. The matcher checks both type and message, so an accidental error from a typo or a vague message fails the test.',
    skills: ['testing', 'error-handling'],
  }),
  stepsEx({
    slug: 'worked-async-rejection', title: 'A rejection test that really waits',
    prompt: 'Goal: test that `fetchOrder("missing")` rejects with `{ name: "NotFound" }`.',
    steps: [
      { text: 'Draft:\n\n```js\ntest("fetchOrder rejects unknown ids", () => {\n  assert.rejects(() => fetchOrder("missing"), { name: "NotFound" });\n});\n```',
        question: 'If `fetchOrder` is broken and resolves, what does this test report?', options: ['A failure', 'A pass', 'A syntax error'], answer: 1 },
      { text: 'It passes. `assert.rejects` returns a promise, and the test function returns before that promise settles. Make the callback `async` and `await` the assertion.',
        question: 'With `await assert.rejects(...)` and a `fetchOrder` that resolves, what happens now?', options: ['The awaited promise rejects with an AssertionError and the test fails', 'The test still passes'], answer: 0 },
      { text: 'Awaiting turns the assertion\'s verdict into the test\'s verdict. One more trap: passing the promise instead of a function, as in `assert.rejects(fetchOrder("missing"))`, works too, but a **synchronous** throw inside `fetchOrder` would then escape before the assertion runs.',
        question: 'Which form handles both synchronous throws and rejections?', options: ['Passing a function: `() => fetchOrder("missing")`', 'Passing the promise directly'], answer: 0 },
      { text: 'Final test:\n\n```js\ntest("fetchOrder rejects unknown ids", async () => {\n  await assert.rejects(() => fetchOrder("missing"), { name: "NotFound" });\n});\n```' },
    ],
    hints: ['An assertion that returns a promise only counts if the test waits for it.'],
    explanation: 'Without `await`, the test ends before the check runs, so it can never fail. Passing a function lets `assert.rejects` catch both synchronous throws and rejections, and awaiting makes its verdict the test\'s verdict.',
    skills: ['testing', 'async-control-flow'],
  }),
  stepsEx({
    slug: 'worked-free-shipping-boundary', title: 'Probing "over $100"',
    prompt: 'Goal: choose a minimal set of tests for `freeShipping(totalCents)`. The rule: orders **over** $100 ship free.',
    steps: [
      { text: 'Translate the rule into a comparison first. "Over $100" in cents is `totalCents > 10000`. The input classes are "paid" and "free".',
        question: 'Which value is the last one in the paid class?', options: ['9999', '10000', '10001'], answer: 1 },
      { text: 'Exactly $100.00 is not over $100, so 10000 is still paid. The first free value is 10001. These two values pin the boundary.',
        question: 'A buggy version uses `>= 10000`. Which probe catches it?', options: ['10000', '10001', '5000'], answer: 0 },
      { text: 'Only 10000 separates `>` from `>=`: the bug says free, the contract says paid. 10001 catches the opposite mistake, such as `> 10001`. Add one mid-class value per class for readability.',
        question: 'Does adding 20000 as well as 50000 to the free class add much information?', options: ['Yes, more free values are always better', 'No, both are in the same class and far from the boundary'], answer: 1 },
      { text: 'Final case table:\n\n```js\nconst cases = [\n  { name: "small order pays", args: [5000], expect: false },\n  { name: "exactly $100 pays", args: [10000], expect: false },\n  { name: "one cent over is free", args: [10001], expect: true },\n  { name: "large order is free", args: [50000], expect: true },\n];\n```\n\nTwo boundary probes plus one representative per class.' },
    ],
    hints: ['Write the rule as a comparison, then find where its answer flips.'],
    explanation: 'Boundary probes sit on both sides of the exact point where the answer changes, so they catch `>` versus `>=` mistakes. Extra values from the middle of a class rarely find new bugs, so one representative per class is enough.',
    skills: ['test-design'],
  }),
  stepsEx({
    slug: 'worked-clamp-suite', title: 'A minimal clamp suite',
    prompt: 'Goal: write `verify(candidate)` for `clamp(n, min, max)`: it returns `min` below the range, `max` above it, and `n` itself inside (inclusive). It must reject defective versions.',
    steps: [
      { text: 'List the classes: below the range, inside it, above it. Start with one representative each, using the range 0 to 10: `clamp(-5, 0, 10)` is 0, `clamp(5, 0, 10)` is 5, `clamp(15, 0, 10)` is 10.',
        question: 'A version writes `n >= max` where the contract says `n > max`. What does it return for `clamp(10, 0, 10)`?', options: ['10, the same as the contract', '0', 'undefined, since min is exclusive'], answer: 0 },
      { text: 'It returns `max`, which is 10, the same value as `n`. At clamp\'s edges the "inside" and "outside" answers coincide, so that slip is harmless. Still add `clamp(0, 0, 10)` and `clamp(10, 0, 10)`: they pin the inclusive edges and catch defects such as an inside check written with `<` that falls through and returns `undefined` at the edges.',
        question: 'Another defect swaps the arguments: it returns `max` when `n < min`. Which existing case catches it?', options: ['`clamp(-5, 0, 10)` should be 0 but gives 10', '`clamp(5, 0, 10)`'], answer: 0 },
      { text: 'The below-range representative catches the swap. Finally, a defect might ignore `min` and `max` and always use 0 and 10. Add a case with a different range, such as `clamp(1, 2, 4)` which is 2.',
        question: 'Why is a second range needed?', options: ['To catch implementations that hard-code the bounds', 'Because clamp needs at least six tests'], answer: 0 },
      { text: 'Final suite:\n\n```js\nexport function verify(candidate) {\n  assert.equal(candidate(-5, 0, 10), 0);\n  assert.equal(candidate(5, 0, 10), 5);\n  assert.equal(candidate(15, 0, 10), 10);\n  assert.equal(candidate(0, 0, 10), 0);\n  assert.equal(candidate(10, 0, 10), 10);\n  assert.equal(candidate(1, 2, 4), 2);\n}\n```\n\nClasses, boundaries, and a second range to defeat hard-coding.' },
    ],
    hints: ['For each defect you can imagine, ask which case it would fail.'],
    explanation: 'A good suite starts from equivalence classes, adds boundary probes, and then checks each plausible defect against the cases. A second range catches implementations that only work for the example values.',
    skills: ['testing', 'test-design'],
  }),
  stepsEx({
    slug: 'worked-truncate-suite', title: 'Hunting truncate defects',
    prompt: 'Goal: build `verify(candidate)` for `truncate(s, max)`: when `s.length <= max` return `s`; otherwise return the first `max - 1` characters plus `"…"` (so the result has length `max`).',
    steps: [
      { text: 'Start with one case per class: short text `truncate("hi", 5)` is `"hi"`, long text `truncate("hello world", 5)` is `"hell…"`.',
        question: 'A defect uses `s.length < max` instead of `<=`. Which input exposes it?', options: ['A string of exactly `max` characters', 'A very long string of 10,000 characters', 'An empty string'], answer: 0 },
      { text: 'At exactly `max` characters, the contract returns `s` unchanged but the defect truncates it. Add `truncate("hello", 5)` is `"hello"`.',
        question: 'Another defect keeps `max` characters and then adds `"…"`, so the result is too long. Does `truncate("hello world", 5)` catch it?', options: ['Yes, it would return "hello…", not "hell…"', 'No'], answer: 0 },
      { text: 'The long case already catches the off-by-one in the slice. A stronger check also asserts the length: `assert.equal(candidate("hello world", 5).length, 5)`.',
        question: 'Should the suite assert that the implementation uses `slice`?', options: ['Yes, to make sure it is written correctly', 'No, assert only observable behavior'], answer: 1 },
      { text: 'Final suite:\n\n```js\nexport function verify(candidate) {\n  assert.equal(candidate("hi", 5), "hi");\n  assert.equal(candidate("hello", 5), "hello");\n  assert.equal(candidate("hello world", 5), "hell…");\n  assert.equal(candidate("hello world", 5).length, 5);\n}\n```\n\nThe exact-length case pins the boundary, and the long case pins the output format.' },
    ],
    hints: ['Think about where `<` versus `<=` makes a difference.'],
    explanation: 'The exact-length input separates `<` from `<=`, and the long input checks both content and length of the truncated result. Asserting on source code or method names would reject correct implementations written differently.',
    skills: ['testing', 'test-design'],
  }),
  stepsEx({
    slug: 'worked-weekend-refactor', title: 'Making isWeekend testable',
    prompt: 'Goal: refactor this so it can be tested on any day of the week.\n\n```js\nfunction isWeekend() {\n  const day = new Date().getUTCDay();\n  return day === 0 || day === 6;\n}\n```',
    steps: [
      { text: 'The function reads the real clock, so its result depends on when the test runs.',
        question: 'What happens to a test asserting `isWeekend() === true` when CI runs it on a Tuesday?', options: ['It passes', 'It fails', 'It is skipped'], answer: 1 },
      { text: 'The fix is to pass time in: `function isWeekend(nowMs)` and use `new Date(nowMs).getUTCDay()`. Callers in production pass `Date.now()`.',
        question: '`Date.UTC(2026, 0, 3)` is a Saturday. What should `isWeekend(Date.UTC(2026, 0, 3))` return?', options: ['true', 'false', 'It depends on the day the test runs'], answer: 0 },
      { text: 'With time as a parameter, the result depends only on the argument, so the function is now pure. Tests can now pick their own dates.',
        question: 'Which pair of dates best probes the boundary of the weekend?', options: ['Friday and Saturday, plus Sunday and Monday', 'Two Wednesdays'], answer: 0 },
      { text: 'Final version and tests:\n\n```js\nfunction isWeekend(nowMs) {\n  const day = new Date(nowMs).getUTCDay();\n  return day === 0 || day === 6;\n}\n\nassert.equal(isWeekend(Date.UTC(2026, 0, 2)), false); // Friday\nassert.equal(isWeekend(Date.UTC(2026, 0, 3)), true);  // Saturday\nassert.equal(isWeekend(Date.UTC(2026, 0, 4)), true);  // Sunday\nassert.equal(isWeekend(Date.UTC(2026, 0, 5)), false); // Monday\n```' },
    ],
    hints: ['Move the hidden input into the parameter list.'],
    explanation: 'Injecting the time turns a clock-dependent function into a pure one. Tests then choose dates on each side of the weekend boundary and get the same result on every run.',
    skills: ['testing'],
  }),
  stepsEx({
    slug: 'worked-fake-clock-logger', title: 'Testing with a fixed clock and a spy',
    prompt: 'Goal: test `stampRecord(record, deps)`, which returns `{ ...record, savedAt: deps.now() }` and calls `deps.log("saved " + record.id)`.',
    steps: [
      { text: 'Arrange the fakes: a clock that always returns 1700, and a spy logger that pushes into an array.\n\n```js\nconst calls = [];\nconst deps = { now: () => 1700, log: (m) => calls.push(m) };\n```',
        question: 'Act: `const out = stampRecord({ id: "r1" }, deps);`. What should `out` equal?', options: ['`{ id: "r1", savedAt: 1700 }`', '`{ id: "r1" }`', 'It depends on the real clock time'], answer: 0 },
      { text: 'Because the clock is fixed, `savedAt` is exactly 1700, so the test can use `deepStrictEqual`. Next, check the side effect.',
        question: 'What should `calls` contain after the act step?', options: ['`["saved r1"]`', '`[]`', '`["saved r1", "saved r1"]`'], answer: 0 },
      { text: 'Asserting the whole array checks the message **and** that it was logged exactly once. One more property: the input should not be mutated.',
        question: 'How do you check that the original record was left alone?', options: ['Keep a reference `input` and assert `deepStrictEqual(input, { id: "r1" })` after the call', 'Check that `out.id === "r1"`'], answer: 0 },
      { text: 'Final test:\n\n```js\ntest("stampRecord stamps and logs", () => {\n  const calls = [];\n  const deps = { now: () => 1700, log: (m) => calls.push(m) };\n  const input = { id: "r1" };\n  const out = stampRecord(input, deps);\n  assert.deepStrictEqual(out, { id: "r1", savedAt: 1700 });\n  assert.deepStrictEqual(calls, ["saved r1"]);\n  assert.deepStrictEqual(input, { id: "r1" });\n});\n```' },
    ],
    hints: ['Fixed inputs make exact expected values possible.'],
    explanation: 'Injecting a fixed clock makes the timestamp exact, and the spy turns the log side effect into an array the test can compare. A final check on the input proves the function returns new state instead of mutating.',
    skills: ['testing', 'immutability'],
  }),
  stepsEx({
    slug: 'worked-flaky-diagnosis', title: 'Diagnosing a flaky test',
    prompt: 'Goal: `"lists one user"` fails about one CI run in five, always with `actual: 2`. Find and fix the cause.',
    steps: [
      { text: 'The file looks like this:\n\n```js\nconst db = createMemoryDb();\ntest("adds a user", () => { db.add({ id: 1 }); assert.equal(db.count(), 1); });\ntest("lists one user", () => { db.add({ id: 2 }); assert.equal(db.count(), 1); });\n```',
        question: 'Why might the failure appear only sometimes?', options: ['The runner sometimes runs tests in a different order or in combination, and they share `db`', 'Memory databases are random'], answer: 0 },
      { text: 'Both tests write to the same `db`. Whichever runs second sees 2 users. When "lists one user" runs alone or first, it passes. This is order dependence, a classic flake.',
        question: 'Which fix removes the dependence?', options: ['Create a fresh db inside each test (or in a per-test setup)', 'Retry the test up to 3 times', 'Add a sleep before the assertion'], answer: 0 },
      { text: 'Retrying would only hide the bug, and sleeping does not touch shared state. A fresh database per test makes each test independent of the others.',
        question: 'How can you confirm the fix?', options: ['Run each test alone and in shuffled order; all should pass', 'Run the suite once'], answer: 0 },
      { text: 'Fixed version:\n\n```js\ntest("adds a user", () => {\n  const db = createMemoryDb();\n  db.add({ id: 1 });\n  assert.equal(db.count(), 1);\n});\ntest("lists one user", () => {\n  const db = createMemoryDb();\n  db.add({ id: 2 });\n  assert.equal(db.count(), 1);\n});\n```' },
    ],
    hints: ['Look for state that lives outside the tests.'],
    explanation: 'Shared module-level state makes a test\'s result depend on what ran before it. Giving each test its own fixture removes the dependence, while retries and sleeps only hide it.',
    skills: ['testing', 'debugging'],
  }),
  stepsEx({
    slug: 'worked-coverage-mutant', title: 'Green, covered, and still wrong',
    prompt: 'Goal: `applyDiscount(totalCents, percent)` must round half up. Its suite has 100% line coverage with one test: `applyDiscount(1000, 10) === 900`. Decide whether it is enough.',
    steps: [
      { text: 'Imagine small defects (mutants) of the real code `Math.round(totalCents * (100 - percent) / 100)`. One mutant uses `Math.floor` instead of `Math.round`.',
        question: 'Does the existing test catch the `Math.floor` mutant?', options: ['Yes', 'No, 900 is a whole number so both give 900'], answer: 1 },
      { text: 'The mutant survives because the test never produces a fraction. Coverage counted the line as run, but the assertion could not tell rounding modes apart.',
        question: 'Which single new case kills the mutant?', options: ['`applyDiscount(999, 50)` is 500', '`applyDiscount(2000, 10)` is 1800'], answer: 0 },
      { text: '`999 * 50 / 100` is 499.5. `Math.round` gives 500, `Math.floor` gives 499. Now try another mutant: `Math.ceil`.',
        question: 'Does `applyDiscount(999, 50)` also kill the `Math.ceil` mutant?', options: ['Yes', 'No, ceil also gives 500 there'], answer: 1 },
      { text: '`Math.ceil(499.5)` is 500 too. To separate round from ceil, add a fraction below .5: `applyDiscount(999, 10)` is `Math.round(899.1)`, which is 899, while ceil gives 900.\n\nFinal suite:\n\n```js\nassert.equal(applyDiscount(1000, 10), 900);\nassert.equal(applyDiscount(999, 50), 500);\nassert.equal(applyDiscount(999, 10), 899);\n```\n\nCoverage stayed at 100% throughout. Only the new assertions made the suite stronger.' },
    ],
    hints: ['Ask which wrong implementations would still pass.'],
    explanation: 'Line coverage only says the code ran. Thinking in mutants, small plausible defects, shows which inputs a suite is missing: here a .5 fraction to separate round from floor and a smaller fraction to separate round from ceil.',
    skills: ['testing', 'test-design'],
  }),
  stepsEx({
    slug: 'worked-retry-sleep-spy', title: 'Testing retries without waiting',
    prompt: 'Goal: test `retryWithBackoff(fn, { retries: 2, baseMs: 100, sleep })` against a dependency that fails twice and then returns `"ok"`, without any real delays.',
    steps: [
      { text: 'Arrange a fault injector: `let calls = 0; const fn = async () => { calls++; if (calls <= 2) throw new Error("down"); return "ok"; };`.',
        question: 'How should `sleep` be faked?', options: ['A spy that records the delay and resolves immediately', 'The real `setTimeout` wrapped in a promise'], answer: 0 },
      { text: 'Fake sleep: `const delays = []; const sleep = async (ms) => { delays.push(ms); };`. Act: `const result = await retryWithBackoff(fn, { retries: 2, baseMs: 100, sleep });`.',
        question: 'What are `result`, `calls`, and `delays` afterwards?', options: ['`"ok"`, 3, `[100, 200]`', '`"ok"`, 2, `[100]`', 'It throws "down"'], answer: 0 },
      { text: 'Attempt 0 fails and sleeps 100, attempt 1 fails and sleeps 200, attempt 2 succeeds. Three calls, two sleeps. Now the failure path: make `fn` always fail.',
        question: 'With an always-failing `fn` and `retries: 2`, what should the test assert?', options: ['It rejects with "down" after 3 calls and delays `[100, 200]`', 'It resolves with undefined'], answer: 0 },
      { text: 'Final tests:\n\n```js\ntest("retries until success", async () => {\n  let calls = 0;\n  const fn = async () => { calls++; if (calls <= 2) throw new Error("down"); return "ok"; };\n  const delays = [];\n  const sleep = async (ms) => { delays.push(ms); };\n  assert.equal(await retryWithBackoff(fn, { retries: 2, baseMs: 100, sleep }), "ok");\n  assert.equal(calls, 3);\n  assert.deepStrictEqual(delays, [100, 200]);\n});\n```\n\nThe give-up test uses `await assert.rejects(...)` with the same fakes.' },
    ],
    hints: ['Inject both the failing dependency and the sleep.'],
    explanation: 'A fault injector makes the dependency fail on demand, and a spy sleep records the backoff schedule without waiting. The test runs in milliseconds and checks the result, the number of attempts, and the exact delays.',
    skills: ['testing', 'reliability'],
  }),
  stepsEx({
    slug: 'worked-slo-verdict', title: 'Average vs p95 against an SLO',
    prompt: 'Goal: a load test produced latencies (ms) `[80, 90, 95, 100, 110, 120, 130, 140, 150, 900]`. The SLO says 90% of requests must finish under 300ms. Decide pass or fail.',
    steps: [
      { text: 'First, the average: the sum is 1915, so the mean is 191.5ms.',
        question: 'Does an average under 300ms prove the SLO is met?', options: ['Yes', 'No, the SLO is about a percentile, not the mean'], answer: 1 },
      { text: 'An average can hide slow outliers. The SLO needs the 90th percentile. With nearest rank: rank = `Math.ceil(0.9 * 10)` = 9.',
        question: 'What is the 9th value of the sorted samples?', options: ['150', '900', '140'], answer: 0 },
      { text: 'p90 is 150ms, under 300ms, so the SLO passes. Now suppose two requests had taken 900ms: `[80, 90, 95, 100, 110, 120, 130, 140, 900, 900]`.',
        question: 'What is p90 now, and does the SLO pass?', options: ['900ms, fail', '140ms, pass'], answer: 0 },
      { text: 'The 9th value is now 900, so p90 fails the SLO. In code:\n\n```js\nconst p90 = percentile(samples, 90);\nconst verdict = p90 < 300 ? "pass" : "fail";\n```\n\nAlways check the percentile the SLO names. The mean answers a different question.' },
    ],
    hints: ['Nearest rank: sort, then take the value at rank `Math.ceil(p / 100 * n)`.'],
    explanation: 'SLOs are written as percentiles because users feel the slow tail, not the average. Nearest-rank p90 of 10 samples is the 9th sorted value, so two slow requests out of ten are enough to fail the objective.',
    skills: ['observability'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
