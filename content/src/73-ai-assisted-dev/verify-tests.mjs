import { lesson, module_, quiz, outputEx, reviewEx, retrieve, code } from '../_lib.mjs';
import { testEx, refactorEx } from '../_testing.mjs';
import { huntTest } from '../_reading.mjs';
import { serviceHunts } from './review-diffs.mjs';
import { EXPLAIN_BACKS } from './explain-backs.mjs';

// AI-assisted development (73), module 3: verifying generated code with tests first, and refactoring it under
// green tests (c20, wave 15).

// ---------------------------------------------------------------- lesson: tests first
const LIST_QUERY = code`
  const SORTS = ['created', 'due', 'title'];

  export function parseListQuery(query) {
    const errors = [];
    let limit = 20;
    if (query.limit !== undefined) {
      const n = Number(query.limit);
      if (!Number.isInteger(n) || n < 1) errors.push('limit');
      else limit = Math.min(n, 50);
    }
    let after = 0;
    if (query.after !== undefined) {
      if (!/^\\d+$/.test(query.after)) errors.push('after');
      else after = Number(query.after);
    }
    const sort = query.sort ?? 'created';
    if (!SORTS.includes(sort)) errors.push('sort');
    return errors.length ? { ok: false, errors } : { ok: true, value: { limit, after, sort } };
  }
`;

const testsFirstMd = `
## Verifying generated code with tests first

The fastest way to check generated code is to decide what "correct" means **before** the code exists. Write (or pick) the failing test first, watch it fail for the right reason, then let the assistant make it pass, and check that it did so without touching the test.

> **Recap.** A suite is judged by the plausible bugs it catches: it must pass every correct version and fail every buggy one, whatever its coverage ([Test suites judged by bugs caught](/lesson/testing-quality/test-writing/string-suites)). Generated code makes that rule practical: you know the bug shapes it produces, so you can plant them.

### The loop

1. **Red.** Write the test from the brief's acceptance checks and run it. It must fail with the assertion you expect (\`expected 50, got 500\`), not with \`ReferenceError\` or an import error. A test that fails for the wrong reason proves nothing.
2. **Generate.** Hand the assistant the brief and the failing test.
3. **Green, honestly.** The new code passes and the test file is unchanged. A diff that edits the test and the code together is the classic way generated code "passes": the expected value moves to match the bug.
4. **Check the tests too.** If the assistant also wrote tests, plant bugs (the shapes from module 1) and confirm each one turns the suite red. Generated tests often assert that something exists rather than what it is.

### Worked example

The brief asks for \`parseListQuery(query)\`: \`limit\` defaults to 20, must be a positive integer and is clamped to 50; \`after\` is a string of digits; \`sort\` is one of \`created\`, \`due\`, \`title\`; every problem is listed in \`errors\`. Before any code exists, write the tests:

\`\`\`js
test('clamps the limit to 50', () => {
  assert.deepEqual(parseListQuery({ limit: '500' }), { ok: true, value: { limit: 50, after: 0, sort: 'created' } });
});
test('rejects a cursor with trailing junk', () => {
  assert.deepEqual(parseListQuery({ after: '12abc' }), { ok: false, errors: ['after'] });
});
\`\`\`

Run them against an empty stub that returns \`{ ok: true, value: {} }\`: both fail with an assertion error showing the expected and actual objects, which is the right reason. Now generate. A plausible implementation parses the cursor with \`parseInt\`, which reads \`'12abc'\` as 12, and the second test catches it. Notice what makes these tests strong: they compare the **whole** result, and they sit on the boundaries (500, trailing junk) where generated code cuts corners. \`assert.ok(result.ok)\` would have passed against both bugs.

### Common mistakes

- Writing the test after the code, from the code: it then checks what the code does, bugs included.
- Accepting a red test that fails with \`TypeError\` or \`ReferenceError\`: fix the test until it fails on the assertion.
- Accepting a diff that changes an expected value "to match the new behaviour" without asking which behaviour is right.
- Keeping generated tests that never fail: plant a bug and see.
`;

const quizSuites = retrieve('testing-quality/test-writing/suites-judged-by-bugs-caught', quiz({
  slug: 'quiz-generated-suite-worth', title: 'Is the generated suite worth keeping?', difficulty: 1, tier: 'core', skills: ['ai-assisted-dev', 'testing'],
  prompt: 'The assistant wrote 14 tests with its code; they all pass and line coverage is 96%. How do you decide whether the suite is worth keeping?',
  options: [
    'Keep it: 96% line coverage means almost every line of the code is checked',
    'Plant plausible bugs in the code and check that each one makes a test fail',
    'Count the assertions: a suite with more assertions than tests is thorough',
    'Ask the assistant to rate its own tests and keep the ones it rates highly',
  ],
  answer: 1,
  hints: ['Coverage says a line ran, not that a wrong result on that line would fail a test.'],
  explanation: 'A suite is judged by the bugs it catches. Coverage counts executed lines, so `assert.ok(result)` covers a line without checking it, and assertion counts measure the same thing. Planting the bug shapes you expect (off-by-one, missing check, dropped await) and watching the suite go red is the direct test of the tests.',
}));

const quizEditedTest = quiz({
  slug: 'quiz-test-edited-to-pass', title: 'The test changed with the code', difficulty: 1, skills: ['ai-assisted-dev', 'testing'],
  prompt: 'You gave the assistant a failing test `assert.equal(total, 1050)`. Its diff fixes the code **and** changes the line to `assert.equal(total, 1000)`. All tests pass. What do you do?',
  options: [
    'Accept it, since the assistant may well have found a real error in the test',
    'Reject the test change and ask for code that passes the test as written',
    'Delete the test, since it clearly confuses both you and the assistant now',
    'Accept it if the coverage percentage stayed the same or went up',
  ],
  answer: 1,
  hints: ['Who decided that 1050 is the right total, and from what?'],
  explanation: 'The test came from the brief, so it is the specification; the code has to meet it. An expected value that moves to match the implementation is the classic way generated code "passes". If you think the test is wrong, settle that separately from the code change, against the requirement, not against what the code now returns.',
});

const quizRightReason = quiz({
  slug: 'quiz-red-for-right-reason', title: 'Red, but for which reason?', difficulty: 2, skills: ['ai-assisted-dev', 'testing'],
  prompt: 'You wrote the test first and ran it. It fails with `TypeError: parseListQuery is not a function`. Is the red step done?',
  options: [
    'Yes: the test fails, which is all the red step requires',
    'Yes, as long as the error message names the function you are testing',
    'No: it must fail on the assertion, with expected and actual values',
    'No: a test written first should already pass before any code is written',
  ],
  answer: 2,
  hints: ['Would this test also fail against a completely wrong implementation? Against a correct one with a typo in the import?'],
  explanation: 'A test that fails because the function is missing proves only that the function is missing. Export a stub and run again until the failure is the assertion you wrote (`expected { limit: 50 } …, got …`). Only then do you know the test checks the behaviour, so its turning green means something.',
});

const outputWrongReason = outputEx({
  slug: 'output-failing-for-what', title: 'Which tests fail, and why?', difficulty: 2, skills: ['ai-assisted-dev', 'testing'],
  prompt: 'You wrote three tests before asking for `slugify`, and ran them against the stub. Predict exactly what this prints.',
  code: code`
    import assert from 'node:assert/strict';

    function check(name, fn) {
      try { fn(); console.log('pass', name); } catch (e) { console.log('FAIL', name, '-', e.constructor.name); }
    }

    const slugify = (s) => s.toLowerCase(); // the stub

    check('lowercases', () => assert.equal(slugify('Hi'), 'hi'));
    check('dashes spaces', () => assert.equal(slugify('a b'), 'a-b'));
    check('trims', () => assert.equal(slugfy(' a '), 'a'));
  `,
  hints: ['The stub really does lowercase.', 'Read the third test\'s function name letter by letter.'],
  explanation: 'The first test already passes against the stub, so it says nothing about the code you are about to generate. The second fails on its assertion: the right reason. The third fails with `ReferenceError` because of the typo `slugfy`; it would stay red whatever the assistant writes, and "fixing" it is where a generated diff edits the test. Run the red step and read why each test fails.',
});

const testListQuery = retrieve('testing-quality/test-writing/suites-judged-by-bugs-caught', testEx({
  slug: 'test-list-query-first', title: 'Tests first: the list query parser', difficulty: 2, tier: 'core', subject: 'list-query.js',
  skills: ['ai-assisted-dev', 'testing', 'crud-validation'],
  implementation: LIST_QUERY,
  bugs: [
    { name: 'never clamps the limit', replace: ['else limit = Math.min(n, 50);', 'else limit = n;'] },
    { name: 'accepts a limit of 0', replace: ['n < 1) errors.push', 'n < 0) errors.push'] },
    { name: 'reads "12abc" as cursor 12', replace: ["if (!/^\\d+$/.test(query.after)) errors.push('after');\n    else after = Number(query.after);", "if (Number.isNaN(parseInt(query.after, 10))) errors.push('after');\n    else after = parseInt(query.after, 10);"] },
    { name: 'accepts any sort column', replace: ["if (!SORTS.includes(sort)) errors.push('sort');", "if (typeof sort !== 'string') errors.push('sort');"] },
    { name: 'reports only the first error', replace: ['{ ok: false, errors }', '{ ok: false, errors: errors.slice(0, 1) }'], hidden: true },
    { name: 'defaults to 10 per page', replace: ['let limit = 20;', 'let limit = 10;'], hidden: true },
  ],
  prompt: 'The brief for `parseListQuery(query)`: `limit` defaults to 20, must be a positive integer and is clamped to 50; `after` defaults to 0 and must be a string of digits; `sort` defaults to `created` and must be `created`, `due` or `title`; the result is `{ ok: true, value: { limit, after, sort } }`, or `{ ok: false, errors }` listing **every** field that failed, in the order limit, after, sort. Write the tests before the code is generated. The grader runs them against the reference and against six plausible generated versions.',
  solution: code`
    import { test } from 'node:test';
    import assert from 'node:assert/strict';
    import { parseListQuery } from './list-query.js';

    test('defaults', () => {
      assert.deepEqual(parseListQuery({}), { ok: true, value: { limit: 20, after: 0, sort: 'created' } });
    });

    test('limit is clamped to 50 and must be at least 1', () => {
      assert.equal(parseListQuery({ limit: '500' }).value.limit, 50);
      assert.equal(parseListQuery({ limit: '1' }).value.limit, 1);
      assert.deepEqual(parseListQuery({ limit: '0' }), { ok: false, errors: ['limit'] });
    });

    test('the cursor must be digits only', () => {
      assert.equal(parseListQuery({ after: '12' }).value.after, 12);
      assert.deepEqual(parseListQuery({ after: '12abc' }), { ok: false, errors: ['after'] });
    });

    test('sort is allowlisted, and every error is reported', () => {
      assert.deepEqual(parseListQuery({ sort: 'password' }), { ok: false, errors: ['sort'] });
      assert.deepEqual(parseListQuery({ limit: 'x', after: '-1', sort: 'id' }), { ok: false, errors: ['limit', 'after', 'sort'] });
    });
  `,
  hints: ['Test the defaults with an empty query and a whole-object comparison.', 'Sit on the boundaries: 0, 1, 50 and something above 50; a cursor with trailing junk.', 'One query with three bad fields checks that every error is reported.'],
  explanation: 'Each bug is a shape generated parsers really have: no clamp, an off-by-one lower bound, `parseInt` reading a prefix, no allowlist, an early return after the first error, a different default. Whole-object comparisons and boundary values catch all six, which is what makes the tests a usable specification to generate against.',
}));

const testArchiveFirst = await huntTest(serviceHunts, {
  slug: 'test-service-before-accepting', title: 'Write the tests before accepting the service', difficulty: 2, subject: 'service.js', exports: ['openDb', 'createService'],
  retrieves: 'testing-quality/test-design/test-boundaries', skills: ['ai-assisted-dev', 'testing'],
  bugs: [
    { variant: 'spot-page-repeat', name: 'repeats the cursor row on every page' },
    { variant: 'spot-archive-foreach', name: 'resolves archiveDone before the log writes finish' },
    { variant: 'spot-complete-unscoped', name: 'lets anyone complete any task' },
    { name: 'never reports a next page', replace: ['.all(ownerId, after, limit + 1);', '.all(ownerId, after, limit);'], hidden: true },
  ],
  prompt: 'This is the generated tasks service from module 1, in its correct form. Before you accept the next generated change to it, write the tests that would catch the plausible regressions: walk every page, archive with a **slow** fake log (a log whose `write` waits for a timer before recording the id), and try to complete another owner\'s task. Each test can build its own database with `createService(openDb(), { archiveLog })`.',
  solution: code`
    import { test } from 'node:test';
    import assert from 'node:assert/strict';
    import { openDb, createService } from './service.js';

    function slowLog() {
      return { entries: [], async write(id) { await new Promise((r) => setTimeout(r, 0)); this.entries.push(id); } };
    }

    function seeded(log = slowLog()) {
      const svc = createService(openDb(), { archiveLog: log });
      for (const title of ['a', 'b', 'c']) svc.create(1, title);
      svc.create(2, 'theirs');
      return svc;
    }

    test('walking the pages visits every task once', () => {
      const svc = seeded();
      const ids = [];
      let after = 0;
      for (let i = 0; i < 10 && after !== null; i++) {
        const page = svc.list(1, { after, limit: 2 });
        ids.push(...page.items.map((t) => t.id));
        after = page.next;
      }
      assert.deepEqual(ids, [1, 2, 3]);
    });

    test('archiveDone resolves after every log write', async () => {
      const log = slowLog();
      const svc = seeded(log);
      svc.complete({ id: 1 }, 1);
      svc.complete({ id: 1 }, 2);
      assert.equal(await svc.archiveDone(1), 2);
      assert.deepEqual(log.entries, [1, 2]);
    });

    test('another owner cannot complete my task', () => {
      assert.deepEqual(seeded().complete({ id: 2 }, 1), { status: 404 });
    });
  `,
  hints: ['A fast fake log hides the floating-promise bug. Make `write` wait for a timer.', 'Walk every page and compare the ids with the ones you created.'],
  explanation: 'Each test is aimed at a bug shape from module 1. The slow fake is the important design choice: with a log that records synchronously, `forEach(async …)` would look correct. Testing the archive needs a dependency that behaves like the real one in the way that matters, here "takes time".',
});

const reviewGeneratedTests = reviewEx({
  slug: 'review-generated-tests', title: 'Review: the tests that came with the code', tier: 'core', skills: ['ai-assisted-dev', 'testing'],
  prompt: 'The assistant wrote `parseListQuery` and these tests with it, and says they all pass. Review the test file: flag each line that would let a broken implementation pass, and tag it (most are test gaps; one is a bug in the test itself).',
  code: code`
    import { test } from 'node:test';
    import assert from 'node:assert/strict';
    import { parseListQuery } from './list-query.js';

    test('parses the limit', () => {
      const r = parseListQuery({ limit: '30' });
      assert.ok(r);
    });

    test('rejects a bad sort', () => {
      try {
        parseListQuery({ sort: 'password' });
      } catch (e) {
        assert.match(e.message, /sort/);
      }
    });

    test('reads the cursor', () => {
      const r = parseListQuery({ after: '12' });
      setTimeout(() => assert.equal(r.value.after, 12), 0);
    });

    test('uses the defaults', () => {
      assert.deepEqual(parseListQuery({}), { ok: true, value: { limit: 20, after: 0, sort: 'created' } });
    });

    test.skip('clamps the limit to 50', () => {
      assert.equal(parseListQuery({ limit: '500' }).value.limit, 50);
    });
  `,
  issues: [
    { match: 'assert.ok(r);', category: 'test-gap', note: 'Every result object is truthy, including `{ ok: false }`. Compare the value: `assert.equal(r.value.limit, 30)`.' },
    { match: 'assert.match(e.message, /sort/);', category: 'test-gap', note: '`parseListQuery` returns errors, it never throws, so the `catch` never runs and the test passes vacuously. Assert the returned `{ ok: false, errors: [\'sort\'] }`.' },
    { match: 'setTimeout(() => assert.equal', category: 'bug', note: 'The assertion runs after the test has finished, so a failure cannot fail this test. Assert synchronously (or await the promise).' },
    { match: "test.skip('clamps the limit to 50'", category: 'test-gap', note: 'The only boundary test is skipped, so "all tests pass" excludes it. Generated suites skip the test that failed rather than fix the code.' },
  ],
  hints: ['For each test, imagine an implementation that is wrong in exactly that area. Does the test still pass?', 'One test passes vacuously because a block never runs.'],
  explanation: 'Only the defaults test would catch a real bug. The rest pass against broken code: a truthiness check, a `catch` that never runs, an assertion after the test ends, and a skipped boundary. "All tests pass" is a claim about this file, so review the file before you trust the claim.',
});

const testsFirst = lesson('tests-first', 'Verifying Generated Code with Tests First', testsFirstMd, [
  quizSuites,
  outputWrongReason,
  quizRightReason,
  quizEditedTest,
  testListQuery,
  testArchiveFirst,
  reviewGeneratedTests,
  EXPLAIN_BACKS['verify-with-tests/tests-first'],
]);

// ---------------------------------------------------------------- lesson: refactor under green
const refactorMd = `
## Refactoring generated code under green tests

Generated code tends to be long, nested and repetitive: the same literal ten times, an \`if\` inside an \`else\` inside an \`if\`, one function doing four things. It works, and you will keep it, so at some point you, or the assistant, will restructure it. The rule is the one you already know, with one addition for generated diffs.

> **Recap.** Refactor in small behaviour-preserving steps under green tests, and keep refactor commits apart from behaviour changes ([Refactoring safely](/lesson/read-codebase/refactor-review/refactor-safely)). Here the new angle is checking a refactor you did not write.

### Checking a generated refactor

1. **Run before trusting.** "Behaviour unchanged, all tests pass" is a claim. Run the suite yourself, before and after, on your machine. Assistants report success they did not verify.
2. **The tests did not move.** A refactor diff that touches a test file is not a pure refactor. Look for edited expected values, deleted cases and new \`skip\`s.
3. **Small "modernizations" change behaviour.** \`||\` to \`??\`, \`==\` to \`===\`, \`for\` to \`forEach\`, \`parseInt\` to \`Number\`: each is a refactor only for some inputs. Run the edge inputs (0, \`''\`, \`null\`) through both versions.
4. **Make the structure goal objective.** "Clean it up" cannot be checked. "No function over 12 lines, nesting at most 2, a \`money\` helper used everywhere" can, by a tool, every time.

### Worked example

The assistant was asked to "tidy" this line-total function and called the change behaviour-preserving:

\`\`\`js
const before = (item) => (item.qty || 1) * item.cents;
const after = (item) => (item.qty ?? 1) * item.cents; // "modernized"
\`\`\`

Run both on the edge inputs: \`{ cents: 100 }\` gives 100 and 100; \`{ qty: 0, cents: 100 }\` gives **100** before and **0** after. \`||\` replaces every falsy value with 1, \`??\` only \`null\` and \`undefined\`. Which one is right is a product question (is a zero-quantity line free, or a data error?), and it does not belong inside a refactor. The review comment is: "this changes behaviour for qty 0; split it into its own change with a test for qty 0".

### Common mistakes

- Taking "all tests pass" from the assistant's message instead of from your own run.
- Letting a refactor and a behaviour change land in one diff, so neither can be reviewed.
- Accepting a diff that adds \`test.skip\` or deletes a case "because it was flaky".
- Asking for "cleaner code" without a checkable target.
`;

const quizRefactorGreen = retrieve('read-codebase/refactor-review/refactor-under-green', quiz({
  slug: 'quiz-refactor-and-fix', title: 'One diff, two kinds of change', difficulty: 1, tier: 'core', skills: ['ai-assisted-dev', 'refactoring'],
  prompt: 'The assistant\'s "refactor" of the checkout module also fixes a rounding bug it noticed on the way. What do you ask for?',
  options: [
    'Nothing: one diff with both changes is less work to review and merge',
    'Two changes: the pure refactor under unchanged tests, then the fix with its test',
    'Revert the rounding fix and never mention it, since it was out of scope',
    'Keep the fix but delete the old rounding test, since it now fails',
  ],
  answer: 1,
  hints: ['In the combined diff, how would you tell an intended behaviour change from an accidental one?'],
  explanation: 'A refactor is reviewed by checking that behaviour did not change; a fix by checking that it changed in exactly one way, proven by a new test. Mixed together, neither check works. Splitting them keeps the refactor verifiable and gives the fix its own test, instead of losing it or deleting the test that pins the old behaviour.',
}));

const quizRunFirst = quiz({
  slug: 'quiz-all-tests-pass-claim', title: '"All tests pass"', difficulty: 1, skills: ['ai-assisted-dev', 'testing'],
  prompt: 'The assistant ends its message with "Refactor complete. All 48 tests pass and behaviour is unchanged." What is the next step?',
  options: [
    'Merge it, since the assistant ran the suite and says it passed',
    'Read the summary again and merge if it sounds right to you',
    'Ask the assistant to confirm once more that every test passed',
    'Run the suite yourself, then check the diff for edited tests',
  ],
  answer: 3,
  hints: ['Which of these gives you evidence the assistant did not produce?'],
  explanation: 'The message is a claim, not a test run: assistants report success they did not verify, or ran a different command. Your own run is the evidence, and the diff tells you whether the 48 tests are still the same tests (no edited expectations, no new skips). Asking again only produces another claim.',
});

const outputModernized = outputEx({
  slug: 'output-modernized-default', title: 'Is the "modernized" version the same?', difficulty: 2, tier: 'core', skills: ['ai-assisted-dev', 'refactoring'],
  prompt: 'The assistant replaced `||` with `??` and called it a behaviour-preserving refactor. Run the edge cases through both versions: predict exactly what this prints.',
  code: code`
    const before = (item) => (item.qty || 1) * item.cents;
    const after = (item) => (item.qty ?? 1) * item.cents;

    for (const item of [{ qty: 2, cents: 100 }, { cents: 100 }, { qty: 0, cents: 100 }, { qty: null, cents: 100 }]) {
      console.log(before(item), after(item));
    }
  `,
  hints: ['`||` replaces every falsy value. Which values does `??` replace?'],
  explanation: '`||` falls back for every falsy value, `??` only for `null` and `undefined`. They agree on 2, a missing qty and `null`, and disagree on 0 (100 before, 0 after). One edge input is enough to show the "refactor" changes behaviour, which is why you run the edge cases yourself instead of trusting the label.',
});

const SUMMARY_STARTER = code`
  export function summarize(orders) {
    const out = { paid: 0, refunded: 0, pending: 0, totalCents: 0 };
    for (const o of orders) {
      if (o) {
        if (o.status === 'paid') {
          out.paid = out.paid + 1;
          out.totalCents = out.totalCents + o.cents;
        } else {
          if (o.status === 'refunded') {
            out.refunded = out.refunded + 1;
            out.totalCents = out.totalCents - o.cents;
          } else {
            if (o.status === 'pending') {
              out.pending = out.pending + 1;
            }
          }
        }
      }
    }
    return out;
  }
`;

const refactorSummary = refactorEx({
  slug: 'refactor-generated-summary', title: 'Flatten the generated order summary', difficulty: 2, tier: 'core', skills: ['ai-assisted-dev', 'refactoring'],
  prompt: 'The assistant generated `summarize(orders)`. It works and its tests pass, but it nests five levels deep. Refactor it without changing any result: nesting at most 2 (a loop with one `if` inside), no function over 12 lines. `null` entries and unknown statuses are ignored, refunds subtract from the total, pending orders add nothing to it.',
  starter: SUMMARY_STARTER,
  solution: code`
    const EFFECT = { paid: 1, refunded: -1, pending: 0 };

    export function summarize(orders) {
      const out = { paid: 0, refunded: 0, pending: 0, totalCents: 0 };
      for (const o of orders) {
        if (!o || !Object.hasOwn(EFFECT, o.status)) continue;
        out[o.status] += 1;
        out.totalCents += EFFECT[o.status] * o.cents;
      }
      return out;
    }
  `,
  tests: [
    { name: 'counts and totals every status', code: "assert.equal(typeof mod.summarize, 'function', 'export a function named summarize');\nassert.deepStrictEqual(mod.summarize([{ status: 'paid', cents: 500 }, { status: 'refunded', cents: 200 }, { status: 'pending', cents: 900 }, { status: 'paid', cents: 100 }]), { paid: 2, refunded: 1, pending: 1, totalCents: 400 });" },
    { name: 'ignores null entries and unknown statuses', code: "assert.deepStrictEqual(mod.summarize([null, { status: 'void', cents: 999 }, { status: 'paid', cents: 50 }, undefined]), { paid: 1, refunded: 0, pending: 0, totalCents: 50 });" },
    { name: 'an empty list', code: 'assert.deepStrictEqual(mod.summarize([]), { paid: 0, refunded: 0, pending: 0, totalCents: 0 });' },
    { name: 'refunds can make the total negative', code: "assert.deepStrictEqual(mod.summarize([{ status: 'refunded', cents: 300 }]), { paid: 0, refunded: 1, pending: 0, totalCents: -300 });" },
    { name: 'the input list is left unchanged', code: "const orders = Object.freeze([Object.freeze({ status: 'paid', cents: 10 })]);\nassert.deepStrictEqual(mod.summarize(orders), { paid: 1, refunded: 0, pending: 0, totalCents: 10 });" },
  ],
  structure: { maxNesting: 2, maxFunctionLines: 12 },
  hints: ['Turn the nested checks into one guard clause: skip what you ignore, then handle what is left.', 'A table from status to its effect on the total (+1, -1, 0) replaces the if/else chain.'],
  explanation: 'The tests pin every result the generated version produced, including the quiet ones (ignored entries, negative totals), so you can restructure freely as long as they stay green. A guard clause removes three nesting levels and a status table removes the chain. The structure rules make "flatter" a check the grader runs, not a matter of taste.',
});

const VALIDATE_STARTER = code`
  export function validateTask(body) {
    const errors = [];
    if (typeof body.title !== 'string' || body.title.trim() === '') errors.push({ field: 'title', code: 'required', message: 'title is required' });
    else if (body.title.length > 120) errors.push({ field: 'title', code: 'too_long', message: 'title is too long' });
    if (body.priority !== undefined && ![1, 2, 3].includes(body.priority)) errors.push({ field: 'priority', code: 'invalid', message: 'priority is invalid' });
    if (body.due !== undefined && body.due !== null && typeof body.due !== 'string') errors.push({ field: 'due', code: 'invalid', message: 'due is invalid' });
    if (body.owner_id !== undefined) errors.push({ field: 'owner_id', code: 'forbidden', message: 'owner_id is forbidden' });
    return errors;
  }
`;

const refactorValidate = refactorEx({
  slug: 'refactor-generated-validator', title: 'One helper for the generated error objects', difficulty: 2, skills: ['ai-assisted-dev', 'refactoring', 'crud-validation'],
  reviewOf: 'ai-assisted-dev/verify-with-tests/refactor-under-green/refactor-generated-summary',
  prompt: 'The generated `validateTask(body)` repeats the shape of every error object by hand, and its message strings by hand. Keep every result identical, but build each error with a helper `fieldError(field, code)` that returns `{ field, code, message }`, where the message is `<field> is <code>` with underscores read as spaces (`too_long` → "title is too long"), so every message is built in one place. No string literal may appear more than twice.',
  starter: VALIDATE_STARTER,
  solution: code`
    export function fieldError(field, code) {
      return { field, code, message: field + ' is ' + code.replaceAll('_', ' ') };
    }

    export function validateTask(body) {
      const errors = [];
      if (typeof body.title !== 'string' || body.title.trim() === '') errors.push(fieldError('title', 'required'));
      else if (body.title.length > 120) errors.push(fieldError('title', 'too_long'));
      if (body.priority !== undefined && ![1, 2, 3].includes(body.priority)) errors.push(fieldError('priority', 'invalid'));
      if (body.due !== undefined && body.due !== null && typeof body.due !== 'string') errors.push(fieldError('due', 'invalid'));
      if (body.owner_id !== undefined) errors.push(fieldError('owner_id', 'forbidden'));
      return errors;
    }
  `,
  tests: [
    { name: 'a valid body has no errors', code: "assert.equal(typeof mod.validateTask, 'function', 'export a function named validateTask');\nassert.deepStrictEqual(mod.validateTask({ title: 'Ship', priority: 2, due: null }), []);" },
    { name: 'a missing or blank title', code: "assert.deepStrictEqual(mod.validateTask({}), [{ field: 'title', code: 'required', message: 'title is required' }]);\nassert.deepStrictEqual(mod.validateTask({ title: '   ' }), [{ field: 'title', code: 'required', message: 'title is required' }]);" },
    { name: 'a title over 120 characters', code: "assert.deepStrictEqual(mod.validateTask({ title: 'x'.repeat(121) }), [{ field: 'title', code: 'too_long', message: 'title is too long' }]);\nassert.deepStrictEqual(mod.validateTask({ title: 'x'.repeat(120) }), []);" },
    { name: 'every other rule, in order', code: "assert.deepStrictEqual(mod.validateTask({ title: 'a', priority: 4, due: 5, owner_id: 9 }), [{ field: 'priority', code: 'invalid', message: 'priority is invalid' }, { field: 'due', code: 'invalid', message: 'due is invalid' }, { field: 'owner_id', code: 'forbidden', message: 'owner_id is forbidden' }]);" },
    { name: 'a null due date is allowed, a string is accepted as is', code: "assert.deepStrictEqual(mod.validateTask({ title: 'a', due: '2026-01-01', priority: 1 }), []);\nassert.deepStrictEqual(mod.validateTask({ title: 'a', priority: 0 }), [{ field: 'priority', code: 'invalid', message: 'priority is invalid' }]);" },
  ],
  structure: { helpers: ['fieldError'], maxLiteralRepeats: 2 },
  hints: ['Write `fieldError` first and check it against one existing error object.', 'The message can be built from the field and the code alone.'],
  explanation: 'The helper rule makes sure the new function exists and is actually used, and the literal-repeat rule keeps hand-written copies from creeping back. Behaviour is pinned by the original tests, so a message that changes by one word fails. This is the kind of refactor worth delegating, because its correctness is fully checked by tests and rules you control.',
});

const reviewRefactorPr = reviewEx({
  slug: 'review-generated-refactor', title: 'Review: "refactor, no behaviour change"', tier: 'core', skills: ['ai-assisted-dev', 'refactoring', 'testing'],
  prompt: 'The assistant describes this PR as "refactor only, no behaviour change, all tests pass". Review the diff (code and tests) and flag each line that breaks that claim.',
  before: code`
    export function lineTotal(item) {
      return (item.qty || 1) * item.cents;
    }

    export function orderTotal(items) {
      let sum = 0;
      for (const item of items) sum += lineTotal(item);
      return sum;
    }

    test('a missing qty counts as 1', () => assert.equal(lineTotal({ cents: 100 }), 100));
    test('qty 0 counts as 1', () => assert.equal(lineTotal({ qty: 0, cents: 100 }), 100));
    test('sums every line', () => assert.equal(orderTotal([{ qty: 2, cents: 100 }, { cents: 50 }]), 250));
  `,
  after: code`
    export const lineTotal = (item) => (item.qty ?? 1) * item.cents;

    export const orderTotal = (items) => items.slice(1).reduce((sum, item) => sum + lineTotal(item), 0);

    test('a missing qty counts as 1', () => assert.equal(lineTotal({ cents: 100 }), 100));
    test.skip('qty 0 counts as 1', () => assert.equal(lineTotal({ qty: 0, cents: 100 }), 100));
    test('sums every line', () => assert.equal(orderTotal([{ qty: 2, cents: 100 }, { cents: 50 }]), 50));
  `,
  issues: [
    { match: '(item.qty ?? 1) * item.cents', category: 'bug', note: '`??` keeps 0, so a qty of 0 now gives 0 instead of 100. That is a behaviour change inside a "refactor".' },
    { match: 'items.slice(1).reduce', category: 'bug', note: '`slice(1)` drops the first line from every total.' },
    { match: "test.skip('qty 0 counts as 1'", category: 'test-gap', note: 'The test that pins the qty-0 behaviour was skipped, which is how "all tests pass" stayed true.' },
    { match: '{ cents: 50 }]), 50));', category: 'test-gap', note: 'The expected total was edited from 250 to 50 to match the new code. A refactor never changes an expected value.' },
  ],
  hints: ['A pure refactor changes no test file. Start with the test lines.', 'Run the old tests in your head against the new code.'],
  explanation: 'Both code changes are behaviour changes, and both test edits hide them: a skip and an expected value moved to match the bug. The fastest review of a claimed refactor is to look at the test diff first; in a pure refactor it is empty.',
});

const refactorGreen = lesson('refactor-under-green', 'Refactoring Generated Code Under Green Tests', refactorMd, [
  quizRefactorGreen,
  outputModernized,
  quizRunFirst,
  refactorSummary,
  refactorValidate,
  reviewRefactorPr,
  EXPLAIN_BACKS['verify-with-tests/refactor-under-green'],
]);

export default module_('verify-with-tests', 'Verifying Generated Code', [testsFirst, refactorGreen]);
