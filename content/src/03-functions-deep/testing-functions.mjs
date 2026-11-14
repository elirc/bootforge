import { lesson, quiz, outputEx, retrieve, code } from '../_lib.mjs';
import { testEx } from '../_testing.mjs';
import { explainBack } from '../01-js-fundamentals/_explain.mjs';

// ---------- Lesson: testing functions with node:test (A-07; c01) ----------

export default lesson(
  'testing-functions',
  'Testing functions with node:test',
  `
## A test is a function that checks a function

> **Retrieve from course 1.** Tests see only what a function **returns** (or throws), never what it prints; that rule comes from [How exercises work](/lesson/js-fundamentals/values/how-exercises-work). Here you write the tests yourself.

Node ships a test runner. \\\`node:test\\\` gives you \\\`test(name, fn)\\\`, and \\\`node:assert/strict\\\` gives you the checks. Save a file such as \\\`pricing.test.js\\\` and run \\\`node --test\\\`: every \\\`test\\\` that finishes without an exception passes, and every thrown assertion is a failure with a diff.

### Worked example: testing a price function

\\\`\\\`\\\`js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyDiscount } from './pricing.js';

test('takes the percent off, rounded to whole cents', () => {
  assert.equal(applyDiscount(2000, 15), 1700);   // arrange + act + assert in one line
  assert.equal(applyDiscount(5, 50), 3);         // 2.5 rounds to 3
});

test('rejects a percent above 100', () => {
  assert.throws(() => applyDiscount(1000, 101), RangeError);
});
\\\`\\\`\\\`

Line by line: each \\\`test\\\` names **one behaviour**, so a failure tells you which promise broke. \\\`assert.equal\\\` compares primitives with \\\`===\\\`. For arrays and objects use \\\`assert.deepStrictEqual\\\`, because two separate arrays are never \\\`===\\\`. \\\`assert.throws\\\` takes a **function** (pass, don't call) and fails if calling it does not throw. The 5-cent case is there because a plausible bug (\\\`Math.floor\\\` instead of \\\`Math.round\\\`) passes every "nice" input.

### What makes a test worth having

Pick inputs that a realistic bug would get wrong: the boundaries (0, 100, an empty list), a value that must round, the error path. A useful habit: for each test, name the bug it catches. If you cannot, it probably catches nothing. Pure functions (course 3, this module) are the easiest to test: no setup, no mocks, just input and expected output. For code that calls other functions, \\\`mock.fn()\\\` from \\\`node:test\\\` records every call so you can assert how often, and with what, it was called.

### Common mistakes

- Asserting on \\\`console.log\\\` output instead of the returned value.
- \\\`assert.equal([1], [1])\\\`: always fails, because it compares references.
- \\\`assert.throws(fn())\\\`: calls \\\`fn\\\` first, so the error escapes before \\\`assert.throws\\\` runs.
- A \\\`try/catch\\\` test with the assertion inside \\\`catch\\\`: if nothing throws, the test passes anyway.
`,
  [
    retrieve('js-fundamentals/values/return-not-print', quiz({
      slug: 'quiz-test-sees-return',
      title: 'What the test sees',
      prompt: 'From course 1: `function total(items) { console.log(items.length * 5); }` and the test `assert.equal(total([1, 2]), 10)`. The console shows `10`, yet the test fails. Why?',
      options: [
        '`total` returns `undefined`, which is not 10',
        '`assert.equal` compares strings, so 10 must be quoted',
        'The log runs after the assertion has already finished',
        'Tests ignore numbers printed with `console.log` in strict mode',
      ],
      answer: 0,
      hints: ['What value does a function without `return` hand back to its caller?'],
      explanation:
        'Printing and returning are different channels. `total` prints 10 for a human and returns `undefined` to the test, so `assert.equal(undefined, 10)` fails. Return the value and log it at the call site if you want to see it.',
    })),
    quiz({
      slug: 'quiz-equal-vs-deep',
      title: 'Which assertion fits',
      prompt: '`toPair(\'a\', 1)` returns the array `[\'a\', 1]`. Which assertion passes for a correct `toPair`?',
      options: [
        "`assert.deepStrictEqual(toPair('a', 1), ['a', 1])`",
        "`assert.equal(toPair('a', 1), ['a', 1])`",
        "`assert.strictEqual(toPair('a', 1), ['a', 1])`",
        "`assert.deepStrictEqual(toPair('a', 1), ['a', '1'])`",
      ],
      answer: 0,
      hints: ['Two arrays built in different places are never the same reference.'],
      explanation:
        '`equal` and `strictEqual` compare with `===`, and two separate arrays are different objects, so both fail even for a correct function. `deepStrictEqual` compares contents and types: `1` and `\'1\'` differ, so the last option fails too.',
    }),
    outputEx({
      slug: 'output-assert-outcomes',
      difficulty: 2,
      code: code`
        import assert from 'node:assert/strict';

        const check = (label, fn) => {
          try {
            fn();
            console.log(label, 'pass');
          } catch {
            console.log(label, 'fail');
          }
        };
        check('equal', () => assert.equal([1, 2], [1, 2]));
        check('deep', () => assert.deepStrictEqual([1, 2], [1, 2]));
        check('types', () => assert.deepStrictEqual({ n: 1 }, { n: '1' }));
        check('throws', () => assert.throws(() => JSON.parse('{oops')));
      `,
      hints: ['An assertion that fails throws; `check` turns that into "fail".', 'Strict deep equality also compares types.'],
      explanation:
        '`assert.equal` on two array literals compares references, so it fails. `deepStrictEqual` compares contents: the arrays match, but `1` and `\'1\'` do not. `assert.throws` passes because `JSON.parse` throws on the broken text. This is exactly what the runner does with each `test`: no exception means pass.',
    }),
    testEx({
      slug: 'test-apply-discount',
      tier: 'core',
      title: 'Test the discount function',
      subject: 'pricing.js',
      skills: ['testing', 'test-design'],
      prompt: 'The checkout calls `applyDiscount(cents, percent)`. Write tests that pin down its contract: the result is rounded to the nearest cent, `percent` must be 0 to 100, and `cents` must be a non-negative integer (both errors are `RangeError`s).',
      implementation: code`
        export function applyDiscount(cents, percent) {
          if (!Number.isInteger(cents) || cents < 0) throw new RangeError('cents must be a non-negative integer');
          if (percent < 0 || percent > 100) throw new RangeError('percent must be 0-100');
          return Math.round((cents * (100 - percent)) / 100);
        }
      `,
      bugs: [
        { name: 'takes the percent as the price', replace: ['(100 - percent)', 'percent'] },
        { name: 'rounds down instead of to the nearest cent', replace: ['Math.round(', 'Math.floor('] },
        { name: 'accepts a percent above 100', replace: ['percent > 100', 'percent > 1000'] },
        { name: 'accepts negative cents', replace: ['cents < 0', 'cents < -100'], hidden: true },
      ],
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { applyDiscount } from './pricing.js';

        test('takes the percent off', () => {
          assert.equal(applyDiscount(2000, 15), 1700);
          assert.equal(applyDiscount(1000, 0), 1000);
          assert.equal(applyDiscount(1000, 100), 0);
        });

        test('rounds to the nearest cent', () => {
          assert.equal(applyDiscount(5, 50), 3);
        });

        test('rejects a percent outside 0-100', () => {
          assert.throws(() => applyDiscount(1000, 101), RangeError);
          assert.throws(() => applyDiscount(1000, -1), RangeError);
        });

        test('rejects cents that are negative or not whole', () => {
          assert.throws(() => applyDiscount(-1, 10), RangeError);
          assert.throws(() => applyDiscount(9.5, 10), RangeError);
        });
      `,
      hints: [
        'One test per promise: the amount, the rounding, the percent range, the cents check.',
        'Pick an input whose exact result is a half cent, so rounding down and rounding to nearest disagree.',
        'Test just past each boundary: 101 and -1 for the percent, -1 for the cents.',
      ],
      explanation:
        'Each test exists because a plausible bug would pass the others. 2000 at 15% catches the swapped formula; 5 cents at 50% is 2.5, where `Math.floor` and `Math.round` disagree; 101 catches a loose upper bound; -1 cents catches a loose lower bound. The 0% and 100% cases pin the ends of the range. Testing only "nice" inputs such as 1000 at 10% would miss three of the four bugs.',
    }),
    testEx({
      slug: 'test-memoize-calls',
      tier: 'core',
      title: 'Test memoize with mock.fn',
      subject: 'memo.js',
      skills: ['testing', 'memoization'],
      prompt: 'This `memoize` (from the closures lesson) is about to be used for an expensive price lookup. Write tests with `mock.fn()` from `node:test` that prove: a repeated key calls the wrapped function only once, different keys are computed separately, a result of `undefined` is cached too, and two memoized functions do not share a cache. `mock.fn(impl)` returns a function that records its calls: `spy.mock.callCount()`.',
      implementation: code`
        export function memoize(fn) {
          const cache = new Map();
          return (key) => {
            if (cache.has(key)) return cache.get(key);
            const value = fn(key);
            cache.set(key, value);
            return value;
          };
        }
      `,
      bugs: [
        { name: 'never returns the cached value', replace: ['if (cache.has(key)) return cache.get(key);', '// cache lookup removed'] },
        { name: 'treats a cached undefined as a miss', replace: ['if (cache.has(key))', 'if (cache.get(key) !== undefined)'] },
        { name: 'one cache shared by every memoized function', source: code`
          const cache = new Map();
          export function memoize(fn) {
            return (key) => {
              if (cache.has(key)) return cache.get(key);
              const value = fn(key);
              cache.set(key, value);
              return value;
            };
          }
        ` },
        { name: 'returns the first result for every key', hidden: true, source: code`
          export function memoize(fn) {
            let done = false;
            let first;
            return (key) => {
              if (!done) { first = fn(key); done = true; }
              return first;
            };
          }
        ` },
      ],
      starter: code`
        import { test, mock } from 'node:test';
        import assert from 'node:assert/strict';
        import { memoize } from './memo.js';

        test('describe the behaviour you check', () => {
          // const spy = mock.fn((key) => key.length);
          // arrange, call, then assert on results and spy.mock.callCount()
        });
      `,
      solution: code`
        import { test, mock } from 'node:test';
        import assert from 'node:assert/strict';
        import { memoize } from './memo.js';

        test('a repeated key calls fn once', () => {
          const spy = mock.fn((key) => key.length);
          const len = memoize(spy);
          assert.equal(len('abc'), 3);
          assert.equal(len('abc'), 3);
          assert.equal(spy.mock.callCount(), 1);
        });

        test('different keys are computed separately', () => {
          const spy = mock.fn((key) => key.length);
          const len = memoize(spy);
          assert.equal(len('a'), 1);
          assert.equal(len('abcd'), 4);
          assert.equal(spy.mock.callCount(), 2);
        });

        test('an undefined result is cached too', () => {
          const spy = mock.fn(() => undefined);
          const lookup = memoize(spy);
          lookup('x');
          lookup('x');
          assert.equal(spy.mock.callCount(), 1);
        });

        test('two memoized functions keep separate caches', () => {
          const double = memoize((n) => n * 2);
          const square = memoize((n) => n * n);
          assert.equal(double(3), 6);
          assert.equal(square(3), 9);
        });
      `,
      hints: [
        '`const spy = mock.fn((key) => key.length)` behaves like the function and counts its calls.',
        'Call with the same key twice and assert `spy.mock.callCount()` is 1; call with two keys and expect 2.',
        'Make the spy return `undefined` for one test, and memoize two different functions with the same key for another.',
      ],
      explanation:
        'A cache is invisible in return values: a memoize that never caches returns the right answers, only slower. Counting calls with `mock.fn` makes the caching observable. Two different keys catch the "first result for everything" bug; a spy returning `undefined` catches `get(key) !== undefined` used as the hit test; and memoizing two functions with the same key catches a cache that lives outside the factory, which is the closure lesson\'s per-instance state rule as a test.',
    }),
    quiz({
      slug: 'quiz-test-cannot-fail',
      title: 'A test that cannot fail',
      prompt: "```js\ntest('rejects an empty name', () => {\n  try {\n    validateName('');\n  } catch (err) {\n    assert.match(err.message, /empty/);\n  }\n});\n```\n`validateName('')` was broken last week and returned `true` instead of throwing. What did this test report?",
      options: [
        'A pass, because no line of the test threw anything',
        'A failure, because `assert.match` received no error',
        'A failure, because `validateName` returned `true`',
        'An error, because `err` is undefined outside `catch`',
      ],
      answer: 0,
      hints: ['When `validateName` returns normally, which lines of the test run?'],
      explanation:
        'If nothing throws, the `catch` block never runs, so no assertion runs and the test passes. Write `assert.throws(() => validateName(\'\'), /empty/)`, which fails when the call does not throw.',
    }),
    explainBack({
      slug: 'explain-good-test',
      title: 'Explain it back: a test worth having',
      prompt: 'Explain what a unit test checks about a function, and how you choose inputs so that the test would actually catch a bug.',
      rubric: [
        ['returned-value', 'Says a test calls the function and asserts on what it returns or throws (`deepStrictEqual` for objects, `assert.throws` for errors), not on what it prints.'],
        ['bug-driven-inputs', 'Says inputs are chosen for the bugs they catch: boundaries, rounding, empty input, the error path.'],
        ['why-refactor', 'Says why: a suite that fails on plausible bugs is what lets you change the code later without fear.'],
      ],
      model:
        'A unit test calls the function with inputs I choose and asserts on what it returns or throws, never on its logs. I pick inputs a realistic bug would get wrong: the edges of a range, a value that must round, an empty list, the error case. A suite like that lets me change the code later and trust it.',
      explanation: 'Writing the test first for each bug you can imagine is the habit; mutation testing (course 19) measures how many bugs a suite really catches.',
    }),
  ]
);
