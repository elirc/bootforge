import { lesson, quiz, outputEx, writtenEx, retrieve, code } from '../_lib.mjs';
import { testEx } from '../_testing.mjs';

// Wave 15 (c13a): the warm-up, the node:test runner lesson and the mock.fn / mock.timers lesson.
// Every graded test-writing item is a real node:test file (testEx, content/src/_testing.mjs).

const explain = ({ slug, title, prompt, solution, rubric, hints = [], explanation, skills = ['testing'] }) =>
  writtenEx({ slug, title, prompt, solution, rubric: rubric.map(([id, label]) => ({ id, label })), hints, explanation, skills, starter: '', difficulty: 2, tier: 'core' });

// ---------------------------------------------------------------- warm-up

export const warmupLesson = lesson(
  'warmup-bridge',
  'Warm-up: what this course builds on',
  `
## Retrieve before you build

This course turns three earlier ideas into a daily habit. Each item below re-asks one of them; if one feels shaky, its lesson is linked in the explanation.

1. **A test is only as good as the bug it catches** ([Engineering Practice: testing](/lesson/engineering-practice/practice/testing)): choose inputs where the correct version and a plausible buggy version disagree.
2. **Test the contract** ([Functions Deep: testing functions](/lesson/functions-deep/applied-patterns/testing-functions)): call the function, then assert on what it returns or throws, with \`deepStrictEqual\` for objects.
3. **A rejection is caught only when it is awaited** ([Async JavaScript: async/await](/lesson/async-js/foundations/async-await)): the same rule decides whether an async test can fail at all.

Reproduce-then-fix ties them together: the first thing you write for a bug report is the test that fails.
`,
  [
    retrieve('engineering-practice/practice/tests-that-catch-defects', quiz({
      slug: 'quiz-catching-input',
      title: 'Which assertion catches the bug?',
      prompt: 'The contract is `pageCount(total, perPage) = Math.ceil(total / perPage)`. A teammate wrote `Math.floor(total / perPage) + 1`. Which single assertion passes against the contract but fails against the bug?',
      options: ['assert.equal(pageCount(25, 10), 3)', 'assert.equal(pageCount(20, 10), 2)', 'assert.equal(pageCount(5, 10), 1)', 'assert.equal(pageCount(1, 10), 1)'],
      answer: 1,
      skills: ['testing', 'edge-cases'],
      hints: ['Compute both formulas for each input. Where do they disagree?'],
      explanation: 'The two formulas agree whenever `total` is not an exact multiple of `perPage` (25 → 3, 5 → 1, 1 → 1). At an exact multiple they split: `Math.ceil(20 / 10)` is 2 but `Math.floor(20 / 10) + 1` is 3. A test earns its place by sitting where correct and buggy versions disagree ([Engineering Practice: testing](/lesson/engineering-practice/practice/testing)).',
    })),
    retrieve('functions-deep/applied-patterns/test-the-contract', outputEx({
      slug: 'output-equal-vs-deep',
      title: 'Which assertion holds?',
      code: code`
        import assert from 'node:assert/strict';
        function toDto(row) {
          return { id: row.id, name: row.name.trim() };
        }
        const got = toDto({ id: 7, name: ' Ada ', password: 'x' });
        try {
          assert.equal(got, { id: 7, name: 'Ada' });
          console.log('equal passed');
        } catch (err) {
          console.log('equal failed: ' + err.name);
        }
        assert.deepStrictEqual(got, { id: 7, name: 'Ada' });
        console.log('deepStrictEqual passed');
        assert.throws(() => toDto(null), TypeError);
        console.log('throws passed');
      `,
      skills: ['testing', 'assertions'],
      hints: ['`assert.equal` compares references; the DTO is a new object.', 'What does `null.id` throw?'],
      explanation: '`assert.equal` in strict mode is `strictEqual`, so two different objects fail even with the same contents. `deepStrictEqual` compares structure and passes; note that it also proves `password` was dropped, because an extra key would fail it. Reading `null.id` throws a TypeError, which `assert.throws` expects. ([Functions Deep: testing functions](/lesson/functions-deep/applied-patterns/testing-functions))',
    })),
    retrieve('async-js/foundations/await-inside-try', quiz({
      slug: 'quiz-await-in-test',
      title: 'An async test that can fail',
      prompt: '`loadUser(0)` is async and rejects with "not found". Inside `test("rejects", async () => { try { ...; assert.fail("expected a rejection"); } catch (err) { assert.equal(err.message, "not found"); } })`, which line belongs in the try for the test to check the rejection?',
      options: ['loadUser(0);', 'await loadUser(0);', 'return loadUser(0);', 'setTimeout(() => loadUser(0), 0);'],
      answer: 1,
      skills: ['testing', 'async-control-flow'],
      hints: ['A rejection reaches a catch block only when it is awaited inside the try.'],
      explanation: 'Only `await` turns the rejection into a throw inside the `try`. Without it, `assert.fail` runs first and the rejection escapes unhandled; `return` leaves the try before the promise settles; a timer runs after the test is over. In tests, `await assert.rejects(() => loadUser(0), { message: "not found" })` says the same thing in one line. ([Async JavaScript: async/await](/lesson/async-js/foundations/async-await))',
    })),
    retrieve('engineering-practice/practice/reproduce-then-fix', testEx({
      slug: 'test-reproduce-price-bug',
      title: 'Write the failing test from the ticket',
      subject: 'price.js',
      implementation: code`
        export function formatPrice(cents) {
          const dollars = Math.floor(cents / 100);
          const rest = String(cents % 100).padStart(2, '0');
          return '$' + dollars + '.' + rest;
        }
      `,
      bugs: [
        { name: 'the shipped bug: no zero padding ($0.5)', replace: [".padStart(2, '0')", ''] },
        { name: 'rounds the dollars ($20.99 for 1999)', replace: ['Math.floor(cents / 100)', 'Math.round(cents / 100)'] },
      ],
      prompt: 'Ticket #412: "A 5-cent fee shows as **$0.5**." The fixed `formatPrice(cents)` is below. Write the test that reproduces the ticket (it must fail against the shipped bug), plus one ordinary price so a rounding mistake cannot slip in during the fix.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { formatPrice } from './price.js';

        test('pads single-digit cents (ticket #412)', () => {
          assert.equal(formatPrice(5), '$0.05');
        });
        test('formats an ordinary price', () => {
          assert.equal(formatPrice(1999), '$19.99');
        });
      `,
      hints: ['Use the exact input from the ticket.', 'A second, ordinary price guards the dollars part.'],
      explanation: 'The reproduction is the ticket itself turned into an assertion: `formatPrice(5)` must be `"$0.05"`. It fails before the fix and passes after, so it stays in the suite as the regression test. The ordinary price catches a fix that breaks something else ([Engineering Practice: debugging](/lesson/engineering-practice/practice/debugging)).',
    })),
  ]
);

// ---------------------------------------------------------------- node:test runner

const TODO_LIST = code`
  export function createTodoList() {
    const items = [];
    let nextId = 1;
    return {
      add(title) {
        const clean = String(title ?? '').trim();
        if (clean === '') throw new TypeError('title is required');
        const todo = { id: nextId++, title: clean, done: false };
        items.push(todo);
        return { ...todo };
      },
      toggle(id) {
        const todo = items.find((t) => t.id === id);
        if (!todo) return false;
        todo.done = !todo.done;
        return true;
      },
      remaining() {
        return items.filter((t) => !t.done).length;
      },
      list() {
        return items.map((t) => ({ ...t }));
      },
    };
  }
`;

export const nodeTestLesson = lesson(
  'node-test-runner',
  'Test structure: describe, it and fresh fixtures',
  `
## Retrieve first: node:test basics

[Node.js Core: node:test](/lesson/node-core/workbench/node-test) introduced the built-in runner: \`test()\` with \`node:assert/strict\`, one behaviour per test, run with \`node --test\`. The first two items check that you still have it; this lesson adds structure for real suites: \`describe\`, hooks and fresh fixtures, and async tests.

## Structure: describe, it and a fresh fixture per test

~~~js
// todo-list.test.js
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createTodoList } from './todo-list.js';

describe('createTodoList', () => {
  let list;
  beforeEach(() => {
    list = createTodoList();          // a fresh fixture for every test
  });

  it('adds a trimmed todo', () => {
    assert.deepStrictEqual(list.add('  milk '), { id: 1, title: 'milk', done: false });
  });

  it('rejects a blank title', () => {
    assert.throws(() => list.add('   '), TypeError);
  });
});
~~~

- \`test(name, fn)\` registers one test; \`it\` is the same function. \`describe(name, fn)\` groups tests, and the group name prefixes each test name in the report.
- \`beforeEach\` runs before every test in its \`describe\`, \`afterEach\` after each one; \`before\` and \`after\` run once. A fresh fixture from \`beforeEach\` means no test can see another test's leftovers, so the tests pass in any order.
- An async test is an \`async\` function: the runner waits for its promise, so \`await\` every async call and every \`assert.rejects\`.
- \`test.skip\` and \`test.todo\` keep a test visible without running it. \`test.only\` runs only marked tests when you pass \`--test-only\`.
- \`node --test\` with no file names runs files matching patterns such as \`**/*.test.js\`, \`**/*-test.js\` and \`**/test/**/*.js\` (skipping \`node_modules\`). \`node --test --watch\` reruns on save, and \`--test-name-pattern="rejects"\` runs only matching tests.
- A failing test makes the process exit with a non-zero code. That exit code is how CI and \`npm test\` (with \`"test": "node --test"\` in package.json) know the build is red.

### One behaviour per test

Each \`it\` checks one behaviour and is named after it, so a red line in CI says what broke. Several assertions about one behaviour are fine; five behaviours want five tests, because the first failing assertion stops the test.

### Common mistakes

- A fixture built once at the top of the file and changed by tests: results then depend on run order.
- A forgotten \`await\` on \`assert.rejects\`: the test ends before the check runs.
- Names like \`'works'\` or \`'test 2'\` that say nothing when they turn red.
`,
  [
    retrieve('node-core/workbench/node-test-basics', quiz({
      slug: 'quiz-node-test-discovery',
      title: 'What does node --test run?',
      prompt: 'You run `node --test` with no file names in a project. Which files does it run?',
      options: [
        'Every .js file in the project, including the src folder and node_modules',
        'Files matching patterns such as **/*.test.js and files under test/ folders',
        'Only the files listed in the "tests" field of package.json',
        'Only a file named test.js in the folder you run it from',
      ],
      answer: 1,
      skills: ['testing'],
      hints: ['Test files are found by naming convention.'],
      explanation: 'With no arguments, `node --test` searches for files named like tests: `*.test.js`, `*-test.js`, `*_test.js`, `test-*.js`, `test.js`, and any `.js` file inside a `test` directory (also `.mjs`/`.cjs`), and it skips `node_modules`. Naming your files `something.test.js` is the whole configuration. ([Node.js Core: node:test](/lesson/node-core/workbench/node-test))',
    })),
    quiz({
      slug: 'quiz-hook-order',
      title: 'Hook order',
      prompt: 'A `describe` block has `beforeEach(() => log("setup"))`, `afterEach(() => log("teardown"))` and two tests that log "A" and "B". What is logged?',
      options: [
        'setup, setup, A, B, teardown, teardown',
        'setup, A, teardown, setup, B, teardown',
        'setup, A, B, teardown',
        'A, B, setup, teardown',
      ],
      answer: 1,
      skills: ['testing'],
      hints: ['"Each" means around every single test.'],
      explanation: '`beforeEach` runs before every test in its block and `afterEach` after every test, so each test is wrapped in its own setup and teardown. That is what makes a fresh fixture per test: test B never sees what test A did. `before` and `after` are the run-once versions.',
    }),
    retrieve('node-core/workbench/node-test-basics', quiz({
      slug: 'quiz-exit-code',
      title: 'How CI knows the tests failed',
      prompt: 'Your CI job runs `npm test`, and package.json has `"test": "node --test"`. One test fails. How does the CI job know?',
      options: [
        'CI scans the output for the word "fail" and marks the job red when it finds it',
        'node --test exits with a non-zero code, so npm test does too',
        'node --test writes a results file that every CI system reads automatically',
        'CI compares the number of tests with the previous run and flags any drop',
      ],
      answer: 1,
      skills: ['testing', 'operations'],
      hints: ['Every command reports success or failure the same way.'],
      explanation: 'Like every Unix command, `node --test` reports failure through its exit code: 0 when everything passed, non-zero when anything failed. `npm test` passes that code on, and CI fails the step. Reporters (`--test-reporter=spec`, `junit`) change only what is printed or written. ([Node.js Core: node:test](/lesson/node-core/workbench/node-test))',
    })),
    testEx({
      slug: 'test-todo-list',
      title: 'Write the todo-list tests with describe and beforeEach',
      tier: 'core',
      subject: 'todo-list.js',
      implementation: TODO_LIST,
      bugs: [
        { name: 'accepts a blank title', replace: ["if (clean === '') throw new TypeError('title is required');", ''] },
        { name: 'stores the title untrimmed', replace: ['title: clean, done: false', 'title: String(title), done: false'] },
        { name: 'remaining() counts finished todos', replace: ['filter((t) => !t.done)', 'filter((t) => t.done)'] },
        { name: 'list() hands out the stored objects', replace: ['return items.map((t) => ({ ...t }));', 'return items;'] },
        { name: 'ids continue across lists', source: TODO_LIST.replace('const items = [];\n  let nextId = 1;', 'const items = [];').replace('export function createTodoList', 'let nextId = 1;\nexport function createTodoList') },
        { name: 'toggling an unknown id throws', replace: ['if (!todo) return false;', ''], hidden: true },
      ],
      prompt: 'Write the tests for `createTodoList()`. Use `describe` for the group, `it` for each behaviour, and `beforeEach` to create a fresh list for every test. Five regressions are listed below; a sixth is hidden, so cover the whole contract: `add` trims and rejects blanks, `toggle` returns `false` for an unknown id, `remaining()` counts unfinished todos, `list()` returns copies, and every new list starts its ids at 1.',
      starter: code`
        import { describe, it, beforeEach } from 'node:test';
        import assert from 'node:assert/strict';
        import { createTodoList } from './todo-list.js';

        describe('createTodoList', () => {
          let list;
          beforeEach(() => {
            list = createTodoList();
          });

          it('adds a trimmed todo with id 1', () => {
            // act on list, then assert the exact result
          });
        });
      `,
      solution: code`
        import { describe, it, beforeEach } from 'node:test';
        import assert from 'node:assert/strict';
        import { createTodoList } from './todo-list.js';

        describe('createTodoList', () => {
          let list;
          beforeEach(() => {
            list = createTodoList();
          });

          it('adds a trimmed todo with id 1', () => {
            assert.deepStrictEqual(list.add('  milk '), { id: 1, title: 'milk', done: false });
          });
          it('rejects a blank title', () => {
            assert.throws(() => list.add('   '), TypeError);
          });
          it('counts only unfinished todos', () => {
            const first = list.add('a');
            list.add('b');
            list.add('c');
            list.toggle(first.id);
            assert.equal(list.remaining(), 2);
          });
          it('returns false for an unknown id', () => {
            assert.equal(list.toggle(99), false);
          });
          it('hands out copies from list()', () => {
            list.add('a');
            list.list()[0].title = 'changed';
            assert.equal(list.list()[0].title, 'a');
          });
          it('starts ids at 1 for every new list', () => {
            list.add('x');
            assert.equal(createTodoList().add('y').id, 1);
          });
        });
      `,
      hints: [
        'Each `it` should check one behaviour, with a literal expected value.',
        'The id bug only shows when two lists exist in the same test run.',
        'Change an item you got from `list()`, then call `list()` again.',
      ],
      explanation: 'The fresh list from `beforeEach` keeps the tests independent, and each `it` names one behaviour, so the runner says exactly which rule broke. Two bugs need deliberate tests: the shared id counter shows only when a second list exists, and the leaked internal objects show only when you change a returned item and read again. Every expected value is a literal.',
    }),
    testEx({
      slug: 'test-load-profile-async',
      title: 'Write async tests that can fail',
      subject: 'profile.js',
      implementation: code`
        export async function loadProfile(id, fetchUser) {
          if (!Number.isInteger(id) || id < 1) throw new RangeError('id must be a positive integer');
          const user = await fetchUser(id);
          if (!user) throw new Error('user ' + id + ' not found');
          return { id: user.id, name: user.name };
        }
      `,
      bugs: [
        { name: 'resolves null for a missing user', replace: ["if (!user) throw new Error('user ' + id + ' not found');", 'if (!user) return null;'] },
        { name: 'accepts id 0', replace: ['id < 1', 'id < 0'] },
        { name: 'returns every field of the user', replace: ['return { id: user.id, name: user.name };', 'return user;'] },
      ],
      prompt: '`loadProfile(id, fetchUser)` is async. Write tests that inject a fake `fetchUser` (an async function you write in the test) and check: the profile has only `id` and `name`; a missing user rejects with a message containing "not found"; id `0` rejects with a `RangeError`. Every async assertion must be awaited, or the test cannot fail.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { loadProfile } from './profile.js';

        const users = { 1: { id: 1, name: 'Ada', email: 'ada@example.com' } };
        const fetchUser = async (id) => users[id] ?? null;

        test('returns only id and name', async () => {
          assert.deepStrictEqual(await loadProfile(1, fetchUser), { id: 1, name: 'Ada' });
        });
        test('rejects a missing user', async () => {
          await assert.rejects(() => loadProfile(2, fetchUser), { message: /not found/ });
        });
        test('rejects id 0 with a RangeError', async () => {
          await assert.rejects(() => loadProfile(0, fetchUser), RangeError);
        });
      `,
      hints: ['`await assert.rejects(() => loadProfile(...), matcher)`', 'An object with an extra `email` field catches the third bug through deepStrictEqual.'],
      explanation: 'Each async test awaits its assertion, so its verdict is the test\'s verdict. The fake `fetchUser` is one line and returns a user with an extra `email`, so `deepStrictEqual` proves the profile drops it. The matchers pin the error: `RangeError` for the bad id, a message for the missing user.',
    }),
    explain({
      slug: 'explain-fresh-fixtures',
      title: 'Explain: one behaviour per test, fresh fixtures',
      prompt: 'In 2–3 sentences, explain why each `it` should check one behaviour and get a fresh fixture from `beforeEach`, and what goes wrong when tests share one fixture.',
      solution: 'Each it checks one named behaviour, so a red test says what broke, and beforeEach builds a fresh fixture for every test. Tests that share one object see each other\'s changes, so a result depends on run order: a test passes alone and fails in the suite. Independent tests pass in any order and can run in parallel.',
      rubric: [
        ['one-behaviour', 'Says each test checks one behaviour and its name says which, so a failure points at it.'],
        ['fresh-fixture', 'Says beforeEach gives every test its own fixture.'],
        ['why-order', 'Says shared fixtures make results depend on test order (pass alone, fail together).'],
      ],
      hints: ['What happens to test B if test A pushes into a shared array?'],
      explanation: 'Order-dependent tests are the most common source of "flaky" suites. A fresh fixture per test is the cheapest cure, and one behaviour per test is what makes the report readable.',
    }),
  ]
);

// ---------------------------------------------------------------- mock.fn and mock.timers

const AUTOSAVE = code`
  export function createAutosave(save, delayMs) {
    let timer = null;
    return {
      change(value) {
        clearTimeout(timer);
        timer = setTimeout(() => save(value), delayMs);
      },
      flush(value) {
        clearTimeout(timer);
        timer = null;
        save(value);
      },
    };
  }
`;

const SESSIONS = code`
  export function createSessionStore({ ttlMs }) {
    const sessions = new Map();
    let next = 1;
    return {
      create(userId) {
        const id = 's' + next++;
        sessions.set(id, { userId, expiresAt: Date.now() + ttlMs });
        return id;
      },
      get(id) {
        const session = sessions.get(id);
        if (!session) return null;
        if (Date.now() >= session.expiresAt) {
          sessions.delete(id);
          return null;
        }
        return session.userId;
      },
    };
  }
`;

export const mocksLesson = lesson(
  'mock-fn-and-timers',
  'mock.fn and mock.timers',
  `
## Spies and a clock you control, built into node:test

Injecting a hand-written fake (the previous lesson) is still the simplest design. When the code under test calls a callback or reads the real clock, \`node:test\` gives you two tools.

### mock.fn: a function that records its calls

~~~js
import { mock } from 'node:test';
const save = mock.fn();                 // or mock.fn((v) => v.length) with an implementation
save('a'); save('ab');
save.mock.callCount();                  // 2
save.mock.calls[1].arguments;           // ['ab']
~~~

\`mock.method(object, 'name', impl)\` replaces a method and records its calls; \`mock.restoreAll()\` puts the originals back. Inside a real \`node --test\` run, \`t.mock\` (from the test context) does the same and restores itself when the test ends. Spy on **boundaries** (the email sender, the save callback), and assert on what was sent, not on internal helper calls.

### mock.timers: move time without waiting

~~~js
import { test, beforeEach, afterEach, mock } from 'node:test';
beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 }));
afterEach(() => mock.timers.reset());

test('saves once, 500 ms after the last change', () => {
  const save = mock.fn();
  const autosave = createAutosave(save, 500);
  autosave.change('a');
  autosave.change('ab');
  mock.timers.tick(499);
  assert.equal(save.mock.callCount(), 0);      // not yet
  mock.timers.tick(1);
  assert.deepStrictEqual(save.mock.calls.map((c) => c.arguments), [['ab']]);
});
~~~

\`enable\` swaps the listed APIs for fakes; \`tick(ms)\` moves the fake clock and runs every timer that became due, instantly. With \`'Date'\` in the list, \`Date.now()\` starts at \`now\` and advances with \`tick\`. \`reset()\` in \`afterEach\` restores the real timers, so one test cannot leave the clock frozen for the next.

### Common mistakes

- Forgetting \`mock.timers.reset()\` (or \`mock.restoreAll()\`): the next test runs with a frozen clock or a stubbed method.
- Asserting only that a spy was called. Assert **what** it was called with and **how often**.
- Mocking your own helper functions: the test then pins the implementation and breaks on every refactor.
`,
  [
    retrieve('functions-deep/higher-order/closure-per-instance-state', quiz({
      slug: 'quiz-fake-keeps-own-calls',
      title: 'Two fakes from one factory',
      prompt: '`function makeFakeSender() { const sent = []; return { send: (m) => sent.push(m), sent }; }` Then `const a = makeFakeSender(); const b = makeFakeSender(); a.send("hi");`. What is `b.sent.length`?',
      options: ['0', '1', 'undefined', 'It throws a TypeError'],
      answer: 0,
      skills: ['testing', 'closures'],
      hints: ['Each call of the factory runs `const sent = []` again.'],
      explanation: 'Every call of a factory creates a fresh closure with its own `sent` array, so `a` and `b` record separately and `b.sent` is still empty. That is why a fake made per test (in `beforeEach`) cannot leak calls into another test. ([Functions Deep: closures](/lesson/functions-deep/higher-order/closures))',
    })),
    outputEx({
      slug: 'output-mock-fn-calls',
      title: 'What a mock.fn records',
      code: code`
        import { mock } from 'node:test';
        const double = mock.fn((n) => n * 2);
        double(3);
        double(5);
        console.log(double.mock.callCount());
        console.log(JSON.stringify(double.mock.calls[1].arguments));
        console.log(double.mock.calls[1].result);
        double.mock.resetCalls();
        console.log(double.mock.callCount());
      `,
      skills: ['testing'],
      hints: ['calls[1] is the second call.', 'resetCalls() empties the record but keeps the implementation.'],
      explanation: 'A `mock.fn` runs its implementation and records each call: `calls[i].arguments` holds what was passed and `calls[i].result` what came back. Two calls give a count of 2; the second call got `[5]` and returned 10. `resetCalls()` clears the record, which is what a `beforeEach` does when one spy is shared by several tests.',
    }),
    quiz({
      slug: 'quiz-timers-tick',
      title: 'Ticking a fake clock',
      prompt: 'With `mock.timers.enable({ apis: ["setTimeout"] })`, the code schedules `setTimeout(a, 100)` and `setTimeout(b, 50)`. The test calls `mock.timers.tick(60)`. What has run?',
      options: [
        'Nothing yet: tick only moves the clock, and timers run on the next real tick',
        'Only b, the 50 ms timer',
        'Both a and b, because enable() runs every scheduled timer on the first tick',
        'Only a, because timers run in the order they were scheduled',
      ],
      answer: 1,
      skills: ['testing'],
      hints: ['After tick(60) the fake clock reads 60.'],
      explanation: '`tick(60)` advances the fake clock to 60 ms and runs, synchronously and in due-time order, every timer due by then: only `b` (50 ms). `a` runs after another `tick(40)`. No real time passes, so a test of a 30-second timeout takes microseconds.',
    }),
    quiz({
      slug: 'quiz-reset-timers',
      title: 'The clock that stayed frozen',
      prompt: 'Test 1 calls `mock.timers.enable({ apis: ["setTimeout"] })` and never resets it. Test 2, later in the same file, awaits a real 10 ms `setTimeout`. What happens to test 2?',
      options: [
        'It runs normally, because each test gets its own copy of the global timers',
        'It hangs until it times out, because nothing ticks the fake clock',
        'It fails at once with an error saying mock timers are still enabled',
        'It runs faster, because fake timers fire immediately when nothing ticks them',
      ],
      answer: 1,
      skills: ['testing'],
      hints: ['`setTimeout` is a global. Who replaced it, and who put it back?'],
      explanation: 'The fake `setTimeout` stays installed until `mock.timers.reset()`, and a fake timer fires only when something calls `tick`. Test 2 waits forever (until the runner\'s timeout). Put `enable` in `beforeEach` and `reset` in `afterEach`, or use `t.mock.timers` inside a real `node --test` run, which resets itself.',
    }),
    testEx({
      slug: 'test-autosave-timers',
      title: 'Test a debounced autosave with mock.fn and mock.timers',
      tier: 'core',
      subject: 'autosave.js',
      implementation: AUTOSAVE,
      bugs: [
        { name: 'saves on every change (no debounce)', replace: ['change(value) {\n      clearTimeout(timer);', 'change(value) {'] },
        { name: 'saves immediately instead of after the delay', replace: ['timer = setTimeout(() => save(value), delayMs);', 'save(value);'] },
        { name: 'flush leaves the pending save running', replace: ['flush(value) {\n      clearTimeout(timer);', 'flush(value) {'] },
        { name: 'waits twice as long as asked', replace: ['save(value), delayMs);', 'save(value), delayMs * 2);'], hidden: true },
      ],
      prompt: '`createAutosave(save, delayMs)` calls `save(value)` once, `delayMs` after the **last** `change(value)`. `flush(value)` saves right away and cancels any pending save. Write tests with `mock.fn()` as the `save` spy and `mock.timers` to move time: enable the fake `setTimeout` in `beforeEach` and reset it in `afterEach`. Assert exact call counts and arguments, including at `delayMs - 1`.',
      starter: code`
        import { describe, it, beforeEach, afterEach, mock } from 'node:test';
        import assert from 'node:assert/strict';
        import { createAutosave } from './autosave.js';

        describe('createAutosave', () => {
          beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
          afterEach(() => mock.timers.reset());

          it('saves once, delayMs after the last change', () => {
            const save = mock.fn();
            // arrange, change, tick, assert
          });
        });
      `,
      solution: code`
        import { describe, it, beforeEach, afterEach, mock } from 'node:test';
        import assert from 'node:assert/strict';
        import { createAutosave } from './autosave.js';

        describe('createAutosave', () => {
          beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
          afterEach(() => mock.timers.reset());

          it('saves once, delayMs after the last change', () => {
            const save = mock.fn();
            const autosave = createAutosave(save, 500);
            autosave.change('a');
            autosave.change('ab');
            mock.timers.tick(499);
            assert.equal(save.mock.callCount(), 0);
            mock.timers.tick(1);
            assert.deepStrictEqual(save.mock.calls.map((c) => c.arguments), [['ab']]);
          });
          it('flush saves now and cancels the pending save', () => {
            const save = mock.fn();
            const autosave = createAutosave(save, 500);
            autosave.change('draft');
            autosave.flush('final');
            mock.timers.tick(1000);
            assert.deepStrictEqual(save.mock.calls.map((c) => c.arguments), [['final']]);
          });
        });
      `,
      hints: [
        'Tick to `delayMs - 1` and assert nothing was saved, then tick 1 more.',
        'After `flush`, tick well past the delay and check the spy saw exactly one call.',
      ],
      explanation: 'The fake clock lets the test stand on both sides of the boundary (499 ms: nothing; 500 ms: one save) without waiting. Mapping `mock.calls` to their arguments asserts the count and the values in one `deepStrictEqual`. The flush test ticks past the delay on purpose: a pending save that was not cancelled shows up as a second call.',
    }),
    testEx({
      slug: 'test-session-expiry-timers',
      title: 'Test session expiry with a mocked Date',
      subject: 'sessions.js',
      implementation: SESSIONS,
      bugs: [
        { name: 'a session is still valid at its exact expiry time', replace: ['Date.now() >= session.expiresAt', 'Date.now() > session.expiresAt'] },
        { name: 'sessions never expire', replace: ['if (Date.now() >= session.expiresAt) {\n        sessions.delete(id);\n        return null;\n      }\n', ''] },
        { name: 'ttlMs is treated as seconds', replace: ['Date.now() + ttlMs', 'Date.now() + ttlMs * 1000'] },
      ],
      prompt: '`createSessionStore({ ttlMs })` reads `Date.now()` itself. A session is valid until `createdAt + ttlMs` and expired **at** that instant. Do not change the code: in `beforeEach`, call `mock.timers.enable({ apis: ["Date"], now: 0 })` so `Date.now()` starts at 0, move time with `mock.timers.tick(ms)`, and reset in `afterEach`. Check one millisecond before expiry and the exact expiry instant.',
      solution: code`
        import { describe, it, beforeEach, afterEach, mock } from 'node:test';
        import assert from 'node:assert/strict';
        import { createSessionStore } from './sessions.js';

        describe('session expiry', () => {
          beforeEach(() => mock.timers.enable({ apis: ['Date'], now: 0 }));
          afterEach(() => mock.timers.reset());

          it('is valid 1 ms before expiry', () => {
            const store = createSessionStore({ ttlMs: 1000 });
            const id = store.create('ada');
            mock.timers.tick(999);
            assert.equal(store.get(id), 'ada');
          });
          it('expires at exactly ttlMs', () => {
            const store = createSessionStore({ ttlMs: 1000 });
            const id = store.create('ada');
            mock.timers.tick(1000);
            assert.equal(store.get(id), null);
          });
        });
      `,
      hints: ['Ticks of 999 and 1000 bracket the boundary.', 'The seconds bug keeps the session alive at 1000 ms as well.'],
      explanation: 'When code reads `Date.now()` directly and you cannot change it yet, `mock.timers` with the `Date` API is the next best thing to an injected clock: the test sets the start time and moves it by exact amounts. 999 ms proves the session still works and 1000 ms proves it expires at the boundary; both other bugs fail the second test.',
    }),
    explain({
      slug: 'explain-mock-tools',
      title: 'Explain: when to reach for mock.fn and mock.timers',
      prompt: 'In 2–3 sentences, explain what `mock.fn` and `mock.timers` let a test do, what you should assert with a spy, and why every test must reset them.',
      solution: 'mock.fn records each call\'s arguments and result, so a test can check exactly what was sent to a boundary like save or email, and how many times. mock.timers replaces setTimeout or Date so tick() moves time instantly to exact boundaries. Reset both after each test, or the next test runs with a frozen clock or a stub.',
      rubric: [
        ['spy', 'Says mock.fn records calls, and the test asserts the arguments and the count (not just that it was called).'],
        ['timers', 'Says mock.timers fakes setTimeout or Date so tick() moves time without waiting, to exact boundaries.'],
        ['why-reset', 'Says a missing reset leaks the fake clock or stub into later tests.'],
      ],
      hints: ['What would the next test in the file see if the clock stayed frozen?'],
      explanation: 'Both tools turn hidden inputs (calls to a collaborator, the passage of time) into things a test controls. Resetting them is part of the fresh-fixture rule from the node:test lesson.',
    }),
  ]
);
