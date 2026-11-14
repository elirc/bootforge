import { quiz, writtenEx, reviewEx, retrieve, code } from '../_lib.mjs';
import { testEx } from '../_testing.mjs';

// Wave 15 core shape for Testing in Practice (c13a): every core code item is a node:test file graded against
// correct and buggy implementations (testEx), one explain-back per core lesson (each states one key idea, with its
// "why" in the rubric), explicit core picks, retrievals of ideas other courses own, and extra tests for the
// mutation survivors.

const explain = ({ slug, title, prompt, solution, rubric, hints = [], explanation, skills = ['testing'] }) =>
  writtenEx({ slug, title, prompt, solution, rubric: rubric.map(([id, label]) => ({ id, label })), hints, explanation, skills, starter: '', difficulty: 2, tier: 'core' });

// ---------------------------------------------------------------- new items per existing lesson

const USERS = code`
  export function toPublicUser(row) {
    return { id: row.id, name: row.name, email: row.email };
  }

  export function withRole(user, role) {
    return { ...user, role };
  }
`;

const CONFIG = code`
  export function parsePort(text) {
    if (!/^\\d+$/.test(String(text).trim())) throw new TypeError('port must be a whole number');
    const port = Number(text);
    if (port < 1 || port > 65535) {
      const err = new RangeError('port out of range: ' + port);
      err.code = 'ERR_PORT_RANGE';
      throw err;
    }
    return port;
  }

  export async function loadPort(readEnv) {
    const value = await readEnv('PORT');
    if (value === undefined) throw new Error('PORT is not set');
    return parsePort(value);
  }
`;

const PAGES = code`
  export function pageCount(total, perPage) {
    return Math.ceil(total / perPage);
  }

  export function pageItems(items, page, perPage) {
    if (page < 1 || page > pageCount(items.length, perPage)) return [];
    const start = (page - 1) * perPage;
    return items.slice(start, start + perPage);
  }
`;

const COUPON = code`
  export function cartTotal(lines, couponPercent = 0) {
    const subtotal = lines.reduce((sum, line) => sum + line.priceCents * line.qty, 0);
    return Math.round((subtotal * (100 - couponPercent)) / 100);
  }
`;

const LATE_FEE = code`
  const DAY = 86_400_000;

  export function lateFee(invoice, today) {
    if (invoice.paid) return 0;
    const daysLate = Math.floor((Date.parse(today) - Date.parse(invoice.dueOn)) / DAY);
    if (daysLate <= 0) return 0;
    if (daysLate <= 14) return 500;
    return Math.min(500 + (daysLate - 14) * 100, 3000);
  }
`;

const REMINDERS = code`
  export function createReminders({ now, send }) {
    const reminders = [];
    return {
      add(text, dueAt) {
        reminders.push({ text, dueAt, sent: false });
      },
      run() {
        let count = 0;
        for (const r of reminders) {
          if (!r.sent && r.dueAt <= now()) {
            send(r.text);
            r.sent = true;
            count++;
          }
        }
        return count;
      },
    };
  }
`;

const SHIPPING = code`
  export function isFreeShipping(cart) {
    if (cart.member) return true;
    const subtotal = cart.lines.reduce((sum, l) => sum + l.priceCents * l.qty, 0);
    return subtotal >= 5000;
  }
`;

const ADDED = {
  'assertions/strict-equality': [
    testEx({
      slug: 'test-to-public-user',
      title: 'Write the tests: identity or structure?',
      tier: 'core',
      skills: ['testing', 'assertions'],
      subject: 'users.js',
      implementation: USERS,
      bugs: [
        { name: 'leaks every column, the password hash included', replace: ['return { id: row.id, name: row.name, email: row.email };', 'return { ...row };'] },
        { name: 'turns the id into a string', replace: ['id: row.id,', 'id: String(row.id),'] },
        { name: 'withRole changes the user it was given', replace: ['return { ...user, role };', 'user.role = role;\n  return user;'] },
      ],
      prompt: '`toPublicUser(row)` turns a database row into the public shape `{ id, name, email }` (nothing else). `withRole(user, role)` returns a **new** user with `role` set and leaves the original alone. Pick the assertion that states each requirement: `deepStrictEqual` for the shape (it fails on extra keys and on `7` versus `"7"`), `notStrictEqual` and a check of the original for "a new object".',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { toPublicUser, withRole } from './users.js';

        test('toPublicUser keeps exactly id, name and email', () => {
          const row = { id: 7, name: 'Ada', email: 'ada@example.com', passwordHash: 'x9' };
          assert.deepStrictEqual(toPublicUser(row), { id: 7, name: 'Ada', email: 'ada@example.com' });
        });
        test('withRole returns a new user and leaves the original alone', () => {
          const user = { id: 7, name: 'Ada' };
          const admin = withRole(user, 'admin');
          assert.deepStrictEqual(admin, { id: 7, name: 'Ada', role: 'admin' });
          assert.notStrictEqual(admin, user);
          assert.deepStrictEqual(user, { id: 7, name: 'Ada' });
        });
      `,
      hints: ['Give the row an extra `passwordHash` field: only a whole-object comparison notices it is passed through.', 'Keep a reference to the original user and check it after the call.'],
      explanation: 'Each bug maps onto an assertion choice. `deepStrictEqual` on the whole result fails on the extra `passwordHash` key and on the string id (strict means types match). Checking each field with `assert.equal` would miss the leak. For "returns a new user", `notStrictEqual(admin, user)` proves a new reference and the check of `user` proves it was not changed.',
    }),
    explain({
      slug: 'explain-identity-vs-structure',
      title: 'Explain: equal or deepStrictEqual?',
      prompt: 'In 2–3 sentences, explain when a test should use `assert.equal` (strictEqual) and when `assert.deepStrictEqual`, and what goes wrong with the wrong choice.',
      solution: 'assert.equal compares primitives and references, so use it for numbers, strings and "is this the same object". deepStrictEqual compares structure and types, so use it for objects and arrays, where it also fails on extra keys or 7 versus "7". With equal on two equal objects a test fails on correct code; field checks pass a leaked extra field.',
      rubric: [
        ['equal', 'Says assert.equal (strictEqual) is for primitives and identity (same reference).'],
        ['deep', 'Says deepStrictEqual compares structure with strict types, for objects and arrays.'],
        ['why', 'Says the wrong choice fails correct code (equal on objects) or passes broken copies (missing an extra key or a type).'],
      ],
      hints: ['What does each assertion do with two separately built `{ id: 1 }` objects?'],
      explanation: 'Choosing the assertion is stating the requirement. "Same values" and "same object" are different requirements, and the test should say which one it means.',
    }),
  ],
  'assertions/errors-and-helpers': [
    quiz({
      slug: 'quiz-builder-overrides',
      title: 'Repeated setup without hiding intent',
      prompt: 'Twelve tests each build the same 10-field user object and change one field. Which refactor removes the repetition and keeps each test readable?',
      options: [
        'One shared `const user` at the top of the file that each test edits before it runs',
        'A `makeUser(overrides)` builder: defaults plus the fields each test names',
        'One test that loops over twelve cases and uses if statements to pick the expected result',
        'Keep the copies: a test file should never contain any helper functions at all',
      ],
      answer: 1,
      skills: ['testing', 'test-design'],
      hints: ['Which option makes each test show only the field it is about?'],
      explanation: '`makeUser({ email: "" })` returns a fresh object with sensible defaults and the one field the test cares about, so the test reads as its own specification. A shared object couples tests through mutation, and branching inside tests is untested logic.',
    }),
    testEx({
      slug: 'test-parse-port',
      title: 'Write the error tests: assert the right failure',
      tier: 'core',
      skills: ['testing', 'error-handling'],
      subject: 'config.js',
      implementation: CONFIG,
      bugs: [
        { name: 'accepts port 0', replace: ['port < 1 ||', 'port < 0 ||'] },
        { name: 'accepts port 65536', replace: ['port > 65535', 'port > 65536'] },
        { name: 'throws a plain Error for a range problem', replace: ["new RangeError('port out of range: ' + port)", "new Error('port out of range: ' + port)"] },
        { name: 'drops the ERR_PORT_RANGE code', replace: ["err.code = 'ERR_PORT_RANGE';\n    ", ''] },
        { name: 'a missing PORT resolves to undefined', replace: ["if (value === undefined) throw new Error('PORT is not set');", 'if (value === undefined) return undefined;'] },
        { name: 'accepts text that is not a number', replace: ["if (!/^\\d+$/.test(String(text).trim())) throw new TypeError('port must be a whole number');\n  ", ''], hidden: true },
      ],
      prompt: '`parsePort(text)` returns a port from 1 to 65535. Text that is not a whole number throws a `TypeError`; a number out of range throws a `RangeError` with `code: "ERR_PORT_RANGE"`. `loadPort(readEnv)` is async and rejects with "PORT is not set" when `readEnv("PORT")` gives `undefined`. Test the failures precisely: pass a function to `assert.throws`, match the error type and code (`{ name, code }`), and `await assert.rejects` for the async case. Probe both ends of the range.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { parsePort, loadPort } from './config.js';

        test('accepts both ends of the range', () => {
          assert.equal(parsePort('1'), 1);
          assert.equal(parsePort('65535'), 65535);
        });
        test('rejects 0 and 65536 with ERR_PORT_RANGE', () => {
          for (const text of ['0', '65536']) {
            assert.throws(() => parsePort(text), { name: 'RangeError', code: 'ERR_PORT_RANGE' });
          }
        });
        test('rejects text that is not a number with a TypeError', () => {
          assert.throws(() => parsePort('80abc'), TypeError);
        });
        test('loadPort rejects when PORT is not set', async () => {
          await assert.rejects(() => loadPort(async () => undefined), { message: 'PORT is not set' });
        });
        test('loadPort parses the value it reads', async () => {
          assert.equal(await loadPort(async () => '8080'), 8080);
        });
      `,
      hints: ['An object matcher checks several properties at once: `{ name: "RangeError", code: "ERR_PORT_RANGE" }`.', 'The range bugs only show at 0, 1, 65535 and 65536.'],
      explanation: '"Throws something" would pass three of these bugs. Matching `{ name, code }` catches the plain `Error` and the missing code, the four boundary values catch both widened ranges, and awaiting `assert.rejects` is what lets the async test fail at all. A good error test says which failure, not just that one happened.',
    }),
    explain({
      slug: 'explain-assert-the-error',
      title: 'Explain: assert the error, not just a throw',
      prompt: 'In 2–3 sentences, explain how to test that code fails correctly with `assert.throws` and `assert.rejects`, and why a test should check the error type or code.',
      solution: 'Pass assert.throws a function, like () => parsePort("0"), so it can call it and catch the throw, and await assert.rejects for async code, or the test ends before it checks. Match the type or code, such as { name: "RangeError", code: "ERR_PORT_RANGE" }, because a test that accepts any error also passes when the code crashes for an unrelated reason.',
      rubric: [
        ['function', 'Says assert.throws needs a function (not the result of a call).'],
        ['await', 'Says assert.rejects must be awaited.'],
        ['why-match', 'Says to match the type, code or message, because "any error" also passes for the wrong failure.'],
      ],
      hints: ['What would `assert.throws(fn)` with no matcher accept?'],
      explanation: 'Error paths are half of every contract. The matcher turns "it failed" into "it failed the way the contract says".',
    }),
  ],
  'test-design/boundaries': [
    testEx({
      slug: 'test-pagination-bounds',
      title: 'Write the boundary tests: pagination',
      tier: 'core',
      skills: ['testing', 'edge-cases', 'pagination'],
      subject: 'pages.js',
      implementation: PAGES,
      bugs: [
        { name: 'pageCount uses floor + 1', replace: ['Math.ceil(total / perPage)', 'Math.floor(total / perPage) + 1'] },
        { name: 'page numbers start at 0', replace: ['const start = (page - 1) * perPage;', 'const start = page * perPage;'] },
        { name: 'the last page comes back empty', replace: ['page > pageCount(items.length, perPage)', 'page >= pageCount(items.length, perPage)'] },
        { name: 'one item too many on a page', replace: ['start + perPage);', 'start + perPage + 1);'] },
        { name: 'zero items still make one page', replace: ['return Math.ceil(total / perPage);', 'return Math.max(1, Math.ceil(total / perPage));'], hidden: true },
      ],
      prompt: '`pageCount(total, perPage)` is the number of pages (a partial last page counts; 0 items is 0 pages). `pageItems(items, page, perPage)` returns the items on a **1-based** page, or `[]` for a page outside `1..pageCount`. Write boundary tests: exact multiples and one more (10 and 11 items with 5 per page), zero items, the first page, the last partial page, page 0 and the page after the last.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { pageCount, pageItems } from './pages.js';

        const items = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

        test('pageCount at an exact multiple and one more', () => {
          assert.equal(pageCount(10, 5), 2);
          assert.equal(pageCount(11, 5), 3);
        });
        test('pageCount of zero items is 0', () => assert.equal(pageCount(0, 5), 0));
        test('page 1 holds the first perPage items', () => assert.deepStrictEqual(pageItems(items, 1, 5), [1, 2, 3, 4, 5]));
        test('the last page holds the remainder', () => assert.deepStrictEqual(pageItems(items, 3, 5), [11]));
        test('page 0 and the page after the last are empty', () => {
          assert.deepStrictEqual(pageItems(items, 0, 5), []);
          assert.deepStrictEqual(pageItems(items, 4, 5), []);
        });
      `,
      hints: ['10 and 11 items straddle the exact-multiple boundary.', 'Test the last page itself, then the page after it.'],
      explanation: 'Every bug lives on a boundary: the exact multiple (floor + 1 says 3 pages for 10 items), the first page (0-based start skips it), the last page (`>=` refuses it), the slice end (one extra item) and page 0. A mid-range page like page 2 of 100 items would pass all five. Pagination is where off-by-one bugs ship most often.',
    }),
    explain({
      slug: 'explain-test-boundaries',
      title: 'Explain: where to put the tests',
      prompt: 'In 2–3 sentences, explain which inputs boundary testing picks for a rule like "pages 1 to pageCount", and why those inputs find more bugs than mid-range ones.',
      solution: 'Test at and around every edge: empty, the first value, the last value, one past each end, and exact multiples next to one more. Every plausible implementation agrees in the middle of a range, so only edge inputs tell > from >= or ceil from floor + 1; that is where off-by-one bugs live, as in pagination and limits.',
      rubric: [
        ['inputs', 'Names edge inputs: empty, first, last, one past each end (and exact multiple vs one more).'],
        ['why', 'Says correct and buggy versions agree mid-range and differ only at edges (off-by-one, > vs >=).'],
      ],
      hints: ['Where do `page > last` and `page >= last` give different answers?'],
      explanation: 'Boundary tests are the cheapest bug detectors there are: a handful of inputs, each chosen because some plausible wrong version disagrees with the contract on it.',
    }),
  ],
  'test-design/equivalence': [
    explain({
      slug: 'explain-classes-as-tests',
      title: 'Explain: one class, one named test',
      prompt: 'In 2–3 sentences, explain how equivalence classes decide which tests to write, and how each test should be laid out (arrange, act, assert).',
      solution: 'Inputs that take the same path through the code form a class, so one representative per class, the invalid classes included, plus the boundaries between them covers the behaviour with few tests. Each test arranges its input, acts once, asserts a hand-computed literal, and is named after its class, so a red test says which class broke.',
      rubric: [
        ['classes', 'Says one representative per class (including invalid classes) instead of many cases from one class.'],
        ['aaa', 'Says each test arranges, acts once, and asserts a literal expected value.'],
        ['why', 'Says this gives coverage with few tests and failures that name the broken class.'],
      ],
      hints: ['Why does a fourth "light parcel" test add nothing to shippingCost?'],
      explanation: 'Classes decide what to test; arrange-act-assert decides how each test reads. Together they give small suites that cover the contract and explain their own failures.',
    }),
  ],
  'test-design/arrange-act-assert': [
    quiz({
      slug: 'quiz-literal-expected',
      title: 'Independent evidence',
      prompt: 'A cart holds `{ priceCents: 150, qty: 2 }` and `{ priceCents: 900, qty: 1 }`, and the test does `const total = cartTotal(cart)`. Which assertion can catch a wrong formula in `cartTotal`?',
      options: [
        'assert.equal(total, cart.reduce((s, l) => s + l.priceCents * l.qty, 0))',
        'assert.equal(total, 1200)',
        'assert.equal(total, cartTotal(cart))',
        'assert.ok(total > 0 && Number.isInteger(total))',
      ],
      answer: 1,
      skills: ['testing', 'test-design'],
      hints: ['Which expected value did not come from the same formula?'],
      explanation: '1200 was computed by hand from the spec (150 × 2 + 900), so it disagrees with any wrong formula. Recomputing with a reduce repeats the implementation\'s reasoning (and its mistakes), comparing the function with itself proves nothing, and "a positive integer" accepts almost every wrong answer.',
    }),
    testEx({
      slug: 'test-cart-coupon-aaa',
      title: 'Rewrite a vague test as arrange-act-assert',
      tier: 'core',
      skills: ['testing', 'test-design'],
      subject: 'cart.js',
      implementation: COUPON,
      bugs: [
        { name: 'ignores quantity', replace: ['line.priceCents * line.qty', 'line.priceCents'] },
        { name: 'subtracts the percent as cents', replace: ['Math.round((subtotal * (100 - couponPercent)) / 100)', 'subtotal - couponPercent'] },
        { name: 'rounds down', replace: ['Math.round(', 'Math.floor('] },
        { name: 'no coupon gives NaN', replace: ['couponPercent = 0', 'couponPercent'] },
      ],
      prompt: 'The starter test is green but proves almost nothing: it has three acts, `ok()` checks and an expected value computed by calling the function again. Rewrite it as separate arrange-act-assert tests, one behaviour each, with expected values you computed by hand. `cartTotal(lines, couponPercent = 0)` sums `priceCents * qty` and applies the coupon, rounding half up to the cent.',
      starter: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { cartTotal } from './cart.js';

        test('cart', () => {
          const lines = [{ priceCents: 250, qty: 2 }];
          assert.ok(cartTotal(lines, 0) > 0);
          assert.ok(cartTotal(lines, 10));
          assert.equal(cartTotal([]), cartTotal([]));
        });
      `,
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { cartTotal } from './cart.js';

        test('multiplies price by quantity without a coupon', () => {
          // arrange
          const lines = [{ priceCents: 250, qty: 2 }];
          // act
          const total = cartTotal(lines);
          // assert
          assert.equal(total, 500);
        });
        test('applies a percentage coupon', () => {
          const lines = [{ priceCents: 1000, qty: 1 }];
          const total = cartTotal(lines, 10);
          assert.equal(total, 900);
        });
        test('rounds half a cent up', () => {
          const lines = [{ priceCents: 150, qty: 1 }];
          const total = cartTotal(lines, 33);
          assert.equal(total, 101);
        });
      `,
      hints: ['Call `cartTotal(lines)` with no coupon in one test.', '150 cents at 33% off is 100.5 cents.', 'Each test: build the input, call once, compare with a number you worked out.'],
      explanation: 'The vague test passes every bug: `ok(x > 0)` accepts any positive total, `ok(cartTotal(lines, 10))` accepts any non-zero number, and comparing a call with itself proves nothing. Three small tests with literal expected values each pin one behaviour, and their names say which one broke.',
    }),
    explain({
      slug: 'explain-arrange-act-assert',
      title: 'Explain: why literal expected values',
      prompt: 'In 2–3 sentences, explain the arrange-act-assert shape and why the expected value should be a literal you computed by hand rather than a formula.',
      solution: 'Arrange builds the smallest input that shows the behaviour, act calls the code once, and assert compares the result with an expected value. The value should be a literal worked out by hand, like 500 or 101, because a test that recomputes it with the same formula agrees with a wrong implementation and can never fail.',
      rubric: [
        ['shape', 'Describes arrange (input), one act (single call) and assert (comparison).'],
        ['why-literal', 'Says a formula in the test can share the bug and so cannot catch it; a hand-computed literal can.'],
      ],
      hints: ['What does `assert.equal(cartTotal(x), cartTotal(x))` prove?'],
      explanation: 'A test is independent evidence only when its expected value did not come from the code under test.',
    }),
  ],
  'test-writing/string-suites': [
    explain({
      slug: 'explain-suite-strength',
      title: 'Explain: how a suite is judged',
      prompt: 'In 2–3 sentences, explain how the test-writing grader (and a good reviewer) judges a suite, and why both the correct and the buggy implementations are needed.',
      solution: 'A suite is judged by which plausible bugs it catches: it must pass against every correct implementation and fail against every buggy one. Without the correct ones, a suite that fails everything would win; without the buggy ones, a suite that asserts nothing would. Coverage counts lines run, not bugs caught.',
      rubric: [
        ['judged', 'Says a suite is judged by the plausible bugs (mutants) it catches.'],
        ['both', 'Says it must pass correct implementations and fail buggy ones.'],
        ['why', 'Says why both: always-failing or assertion-free suites would otherwise score as strong (coverage would not tell).'],
      ],
      hints: ['Which useless suite does each half of the check rule out?'],
      explanation: 'This is mutation testing in one sentence, and it is how `tools/mutate.mjs` judges BootForge\'s own tests.',
    }),
  ],
  'test-writing/array-suites': [
    explain({
      slug: 'explain-order-identity-mutation',
      title: 'Explain: order, identity and mutation',
      prompt: 'In 2–3 sentences, explain what a test for an array function like `unique(items)` must check besides the values, and how.',
      solution: 'Check the order with deepStrictEqual on an input that is not already sorted, so a sorting bug changes the answer. Check identity with notStrictEqual when the contract promises a new array, and mutation by copying or freezing the input before the call and comparing after. Each check catches a bug whose values look right.',
      rubric: [
        ['order', 'Says to use an unsorted fixture so order is observable.'],
        ['identity-mutation', 'Says to check a new array (notStrictEqual) and an untouched input (snapshot or freeze).'],
        ['why', 'Says these bugs return correct-looking values, so a values-only test misses them.'],
      ],
      hints: ['Which buggy `sortedNumbers` returns a perfectly sorted array?'],
      explanation: 'Array functions can be right about values and wrong about behaviour. The fixture and the two extra checks are what make that observable.',
    }),
  ],
  'test-writing/validator-suites': [
    explain({
      slug: 'explain-both-verdicts',
      title: 'Explain: test both verdicts',
      prompt: 'In 2–3 sentences, explain how to test a validator, and why each rejection case should break exactly one rule.',
      solution: 'Assert that a valid input passes and, for each rule, one input that breaks only that rule is rejected, with the boundary lengths on both sides. Tests that only expect true are passed by a validator that accepts everything, and an input that breaks two rules still gets rejected when one check is missing, so the gap slips through.',
      rubric: [
        ['both', 'Says to test acceptance and rejection (one rejection per rule).'],
        ['one-rule', 'Says each rejection input should break only one rule.'],
        ['why', 'Says why: an always-true validator passes acceptance-only suites, and multi-rule inputs mask a missing check.'],
      ],
      hints: ['Which username rule does "a" break?'],
      explanation: 'Error paths are where incidents start, and validators are mostly error paths. A table with one named row per rule keeps the suite readable.',
    }),
  ],
  'test-writing/cart-suites': [
    explain({
      slug: 'explain-money-tests',
      title: 'Explain: testing money math',
      prompt: 'In 2–3 sentences, explain how to test cart and discount math so rounding and quantity bugs cannot slip through.',
      solution: 'Work in integer cents and assert exact numbers you computed by hand. Use a quantity above 1 so price-only sums fail, an empty cart, and one input that lands on half a cent, like 33% off 150, where round and floor disagree. Round numbers like 10% off 1000 hide every rounding bug.',
      rubric: [
        ['cents', 'Says to assert exact integer cents computed by hand.'],
        ['inputs', 'Names qty > 1, the empty cart and a half-cent rounding case.'],
        ['why', 'Says evenly dividing inputs make floor, round and ceil agree, hiding rounding bugs.'],
      ],
      hints: ['Where do Math.floor and Math.round disagree?'],
      explanation: 'Money bugs are cent-sized and rare per order, which is exactly why the suite must contain the inputs that expose them.',
    }),
  ],
  'testable-design/pure-functions': [
    testEx({
      slug: 'test-late-fee',
      title: 'Test a pure core with a case table',
      tier: 'core',
      skills: ['testing', 'edge-cases'],
      subject: 'fees.js',
      implementation: LATE_FEE,
      bugs: [
        { name: 'charges on the due date', replace: ['if (daysLate <= 0) return 0;', 'if (daysLate < 0) return 0;'] },
        { name: 'counts the extra days from day 14', replace: ['(daysLate - 14) * 100', '(daysLate - 13) * 100'] },
        { name: 'no cap on the fee', replace: ['return Math.min(500 + (daysLate - 14) * 100, 3000);', 'return 500 + (daysLate - 14) * 100;'] },
        { name: 'charges paid invoices', replace: ['if (invoice.paid) return 0;\n  ', ''] },
        { name: 'caps at 2000', replace: [', 3000);', ', 2000);'], hidden: true },
      ],
      prompt: '`lateFee(invoice, today)` is a pure core: no clock, no I/O. A paid invoice costs 0. Otherwise, counting whole days after `invoice.dueOn`: 0 days late costs 0, 1 to 14 days costs 500 cents, and from day 15 each extra day adds 100, capped at 3000. Write a **case table**: one named row per class and boundary (for a due date of 2026-05-01, try 05-01, 05-02, 05-15, 05-16, a date far past the cap, and a paid invoice).',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { lateFee } from './fees.js';

        const due = { paid: false, dueOn: '2026-05-01' };
        const cases = [
          ['nothing on the due date', due, '2026-05-01', 0],
          ['500 one day late', due, '2026-05-02', 500],
          ['still 500 on day 14', due, '2026-05-15', 500],
          ['600 on day 15', due, '2026-05-16', 600],
          ['capped at 3000', due, '2026-06-30', 3000],
          ['nothing for a paid invoice', { ...due, paid: true }, '2026-06-30', 0],
        ];
        for (const [name, invoice, today, expected] of cases) {
          test(name, () => assert.equal(lateFee(invoice, today), expected));
        }
      `,
      hints: ['Day 14 (05-15) and day 15 (05-16) straddle the escalation.', 'Far past the cap (06-30 is day 60), the uncapped fee would be 5100.'],
      explanation: 'Because `today` is an argument, the table can stand on every boundary with no setup, no clock and no mocks. Each row is one class or edge with a literal expected fee, so each bug fails exactly one named row. That is the payoff of a pure core: its tests are data.',
    }),
    explain({
      slug: 'explain-pure-core-tests',
      title: 'Explain: testing the pure core and the shell',
      prompt: 'In 2–3 sentences, explain how you test a pure core differently from the I/O shell around it, and why the split makes tests faster and more reliable.',
      solution: 'The pure core is tested with a case table of input and hand-computed output, with no setup, no mocks and no clock, so every boundary gets a row. The thin shell that reads, saves and logs needs only one or two tests with fakes. Most logic then runs in fast deterministic tests instead of slow ones with real I/O.',
      rubric: [
        ['core', 'Says the pure core gets table-driven input/output tests with no setup or mocks.'],
        ['shell', 'Says the I/O shell needs only a few tests, with fakes.'],
        ['why', 'Says the split makes most tests fast and deterministic.'],
      ],
      hints: ['What does a test of lateFee need that a test of the code that emails invoices does not?'],
      explanation: 'Design for testability is mostly about where the decisions live. Pure decisions are cheap to test exhaustively; I/O is expensive to test at all.',
    }),
  ],
  'testable-design/injected-dependencies': [
    retrieve('engineering-practice/code-design/inject-dependencies', quiz({
      slug: 'quiz-inject-signature',
      title: 'Which signature can a test control?',
      prompt: '`stampOrder(order)` calls `Date.now()` and `logger.info()` inside. Which signature lets a test control both without a mocking library?',
      options: [
        'stampOrder(order), with a global flag that switches Date.now() to a test clock',
        'stampOrder(order, { now, log })',
        'stampOrder(order, Date.now()), and the logger stays imported at the top of the module',
        'stampOrder(order) unchanged, but the test file replaces the logger module with a stub',
      ],
      answer: 1,
      skills: ['testing', 'test-design'],
      hints: ['Which collaborators can the test hand in?'],
      explanation: 'Passing both collaborators as parameters (production passes `Date.now` and the real logger) lets a test hand in a fixed clock and a recording fake. Passing only the time still leaves the logger hidden, and global switches or module stubs couple tests to how the module is built. ([Engineering Practice: dependency injection](/lesson/engineering-practice/code-design/dependency-injection))',
    })),
    testEx({
      slug: 'test-reminders-injected',
      title: 'Test with an injected clock and a fake sender',
      tier: 'core',
      skills: ['testing', 'timestamps'],
      subject: 'reminders.js',
      implementation: REMINDERS,
      bugs: [
        { name: 'sends one tick late', replace: ['r.dueAt <= now()', 'r.dueAt < now()'] },
        { name: 'reads the real clock instead of now()', replace: ['r.dueAt <= now()', 'r.dueAt <= Date.now()'] },
        { name: 'sends again on every run', replace: ['r.sent = true;\n          ', ''] },
        { name: 'run() returns the total, not the number sent', replace: ['return count;', 'return reminders.length;'], hidden: true },
      ],
      prompt: '`createReminders({ now, send })` takes an injected clock `now()` and a `send(text)` function. `run()` sends every unsent reminder whose `dueAt` is at or before `now()`, marks it sent, and returns how many it sent. Write tests with a fake clock you move by hand (`let t = 1000; const now = () => t;`) and a fake sender that pushes into an array. Check the exact due instant, a reminder that is not due yet, and a second `run()`.',
      solution: code`
        import { describe, it, beforeEach } from 'node:test';
        import assert from 'node:assert/strict';
        import { createReminders } from './reminders.js';

        describe('createReminders', () => {
          let t, sent, reminders;
          beforeEach(() => {
            t = 1000;
            sent = [];
            reminders = createReminders({ now: () => t, send: (text) => sent.push(text) });
          });

          it('sends at the exact due time, once', () => {
            reminders.add('pay rent', 1000);
            assert.equal(reminders.run(), 1);
            assert.equal(reminders.run(), 0);
            assert.deepStrictEqual(sent, ['pay rent']);
          });
          it('waits for a reminder that is not due', () => {
            reminders.add('later', 2000);
            reminders.run();
            assert.deepStrictEqual(sent, []);
            t = 2000;
            reminders.run();
            assert.deepStrictEqual(sent, ['later']);
          });
        });
      `,
      hints: ['A reminder due exactly at `t` must be sent.', 'A reminder due in the future catches code that ignores the injected clock.'],
      explanation: 'The injected clock lets the test stand on the exact due instant and move time by assignment, and the array sender records exactly what went out. The future reminder is what catches the real-clock bug: real `Date.now()` is far past 2000, so that version sends it early. Asserting the whole `sent` array checks the content and the count at once.',
    }),
    explain({
      slug: 'explain-inject-the-clock',
      title: 'Explain: inject time and randomness',
      prompt: 'In 2–3 sentences, explain why logic should receive the clock (and random source) as a parameter, and what a test gains from it.',
      solution: 'Code that reads Date.now() or Math.random() has a hidden input the test cannot choose, so expected values change from run to run and boundaries are unreachable. Injected, the test passes a fixed or hand-moved clock and stands exactly on the due instant, deterministically; production passes the real clock.',
      rubric: [
        ['hidden-input', 'Says the real clock or random source is a hidden input the test cannot control.'],
        ['test-gain', 'Says an injected clock lets the test pick exact instants, including boundaries.'],
        ['why', 'Says this makes tests deterministic (no flakes), while production passes the real one.'],
      ],
      hints: ['How would you test "due at exactly 1000 ms" with Date.now()?'],
      explanation: 'Time and randomness are the two biggest sources of flaky tests. Passing them in costs one parameter and removes the flake for good.',
    }),
  ],
  'quality-judgment/smells-and-myths': [
    reviewEx({
      slug: 'review-flaky-suite',
      title: 'Review: a green suite with four smells',
      tier: 'core',
      skills: ['testing', 'code-review'],
      prompt: 'This test file is green on your machine today. Flag every line you would block the merge for and pick the category of each problem.',
      code: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { createCart } from './cart.js';

        const cart = createCart();

        test('adds an item', () => {
          cart.add({ sku: 'pen', priceCents: 150 });
          assert.equal(cart.count(), 1);
        });

        test('applies the weekend discount', () => {
          const today = new Date().getDay();
          if (today === 0 || today === 6) assert.equal(cart.total(), 135);
        });

        test('saves the cart', async () => {
          cart.save();
          await new Promise((resolve) => setTimeout(resolve, 1000));
          assert.equal(cart.saved, true);
        });

        test('checks out', () => {
          cart.checkout();
        });
      `,
      issues: [
        { match: 'const cart = createCart();', category: 'bug', note: 'One cart shared by every test: each test sees the items and state the previous ones left, so results depend on order. Build a fresh cart in beforeEach.' },
        { match: 'new Date().getDay()', category: 'test-gap', note: 'A hidden clock plus a conditional assertion: on weekdays the test asserts nothing and passes. Inject the date (or use mock.timers) and assert both the weekday and weekend totals.' },
        { match: 'setTimeout(resolve, 1000)', category: 'performance', note: 'A fixed one-second sleep on every run, and still a guess about when the save finishes. Await the save itself (make save return its promise).' },
        { match: 'cart.checkout();', category: 'test-gap', note: 'No assertion: the test only proves checkout does not throw. Assert the order it creates or the cart state afterwards.' },
      ],
      explanation: 'Each flagged line hides a defect: shared state (order-dependent results), a hidden clock behind an `if` (a test that cannot fail on weekdays), a sleep (slow and still flaky), and an assertion-free test. All four are green today, which is exactly why a suite has to be reviewed by asking "what bug would get through?"',
    }),
    explain({
      slug: 'explain-flaky-causes',
      title: 'Explain: where flaky tests come from',
      prompt: 'In 2–3 sentences, explain where flaky tests come from, why retrying them is the wrong fix, and what coverage does and does not tell you.',
      solution: 'A flaky test depends on an input it does not control: the real clock, random values, test order or shared state, or a race hidden behind a sleep. Retrying it until green hides a real race that production will hit. Coverage only says which lines ran, not which behaviours were asserted, so a flaky or assertion-free test still counts.',
      rubric: [
        ['causes', 'Names hidden inputs: time, randomness, order or shared state, timing races.'],
        ['why-not-retry', 'Says retries hide real races instead of fixing the cause.'],
        ['coverage', 'Says coverage shows lines run, not behaviours checked.'],
      ],
      hints: ['What changes between two runs of the same code?'],
      explanation: 'Flakiness and coverage-chasing are the two ways a green suite lies. Both are fixed by asking what the test actually controls and asserts.',
    }),
  ],
  'quality-judgment/reviewing-suites': [
    testEx({
      slug: 'test-the-missing-case',
      title: 'Find the bugs this suite lets through',
      tier: 'core',
      skills: ['testing', 'code-review'],
      subject: 'shipping.js',
      implementation: SHIPPING,
      bugs: [
        { name: 'uses > instead of >=', replace: ['subtotal >= 5000', 'subtotal > 5000'], hidden: true },
        { name: 'members pay shipping', replace: ['if (cart.member) return true;\n  ', ''], hidden: true },
        { name: 'ignores quantity', replace: ['l.priceCents * l.qty', 'l.priceCents'], hidden: true },
      ],
      prompt: 'A PR adds `isFreeShipping(cart)`: members always ship free; everyone else ships free when the subtotal (`priceCents * qty` summed) is **at least** 5000 cents. The starter is the PR\'s test file, and it is green. Three plausible bugs would also pass it. Review it the way the lesson describes (which bug would get through?), then add the tests that catch them. Keep the existing tests.',
      starter: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { isFreeShipping } from './shipping.js';

        test('a small cart pays shipping', () => {
          assert.equal(isFreeShipping({ member: false, lines: [{ priceCents: 1000, qty: 1 }] }), false);
        });
        test('a big cart ships free', () => {
          assert.equal(isFreeShipping({ member: false, lines: [{ priceCents: 8000, qty: 1 }] }), true);
        });
      `,
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { isFreeShipping } from './shipping.js';

        test('a small cart pays shipping', () => {
          assert.equal(isFreeShipping({ member: false, lines: [{ priceCents: 1000, qty: 1 }] }), false);
        });
        test('a big cart ships free', () => {
          assert.equal(isFreeShipping({ member: false, lines: [{ priceCents: 8000, qty: 1 }] }), true);
        });
        test('exactly 5000 cents ships free', () => {
          assert.equal(isFreeShipping({ member: false, lines: [{ priceCents: 5000, qty: 1 }] }), true);
        });
        test('quantity counts toward the threshold', () => {
          assert.equal(isFreeShipping({ member: false, lines: [{ priceCents: 2500, qty: 2 }] }), true);
        });
        test('a member ships free with a small cart', () => {
          assert.equal(isFreeShipping({ member: true, lines: [{ priceCents: 100, qty: 1 }] }), true);
        });
      `,
      hints: ['Read the contract clause by clause. Which clause has no test?', '"At least" has a boundary; quantity and membership are each a clause.'],
      explanation: 'The two existing tests sit comfortably inside their classes, so they cannot see the boundary (`>` versus `>=` at exactly 5000), the quantity (every line has qty 1), or the member rule (no member at all). Reviewing a suite means walking the contract clause by clause and asking which plausible bug each test would miss, then adding exactly those cases.',
    }),
    explain({
      slug: 'explain-review-by-missing-bug',
      title: 'Explain: reviewing a test suite',
      prompt: 'In 2–3 sentences, explain the first question to ask when reviewing a test suite in a PR, and how to turn the answer into a review comment.',
      solution: 'Ask which plausible bug would still pass these tests: walk the contract clause by clause and check that each boundary, class and rule has a test with an independent expected value. The comment names the gap, gives a concrete input that would slip through, and proposes the missing test, because green CI only says the tests pass.',
      rubric: [
        ['question', 'Says the first question is which plausible bug the suite would miss.'],
        ['comment', 'Says the comment names the gap, a concrete escaping input, and the missing test.'],
        ['why', 'Says green CI cannot tell you what the tests fail to check.'],
      ],
      hints: ['What does a green CI run not tell you?'],
      explanation: 'A suite review is a bug hunt with the tests as the subject. The deliverable is the missing test, not a style note.',
    }),
  ],
};

// ---------------------------------------------------------------- core picks, retrievals and survivor tests

/** Slugs marked core, per lesson (on top of the core items above). */
const CORE = {
  'assertions/warmup-bridge': ['quiz-catching-input', 'output-equal-vs-deep', 'test-reproduce-price-bug'],
  'assertions/node-test-runner': ['test-load-profile-async'],
  'assertions/errors-and-helpers': ['quiz-builder-overrides'],
  'test-writing/string-suites': ['tw-capitalize', 'tw-truncate'],
  'test-writing/array-suites': ['tw-unique', 'tw-sorted-numbers'],
  'test-writing/validator-suites': ['tw-username', 'tw-password-policy'],
  'test-writing/cart-suites': ['quiz-integer-cents', 'tw-cart-total', 'tw-apply-discount'],
  'test-design/equivalence': ['tw-shipping-cost'],
  'testable-design/pure-functions': ['quiz-pure-pick'],
  'integration/http-sqlite': ['quiz-port-zero'],
  'quality-judgment/reviewing-suites': ['review-random-suite'],
};

/** Items that retrieve an idea another lesson owns (they keep their place in the lesson). */
const RETRIEVE = {
  'testable-design/pure-functions': {
    'quiz-pure-pick': 'functions-deep/applied-patterns/pure-core',
    'output-impure-demo': 'functions-deep/applied-patterns/pure-core',
  },
  'quality-judgment/smells-and-myths': {
    'quiz-order-dependence': 'testing-quality/assertions/node-test-structure',
  },
  'test-writing/cart-suites': {
    'quiz-integer-cents': 'js-fundamentals/values/integer-cents',
  },
};

/** Extra tests for mutation survivors (impl/mutants/testing-quality.json) and frozen-input checks. */
const EXTRA_TESTS = {
  'assertions/strict-equality/diff-path': [
    { name: 'an element missing from either side is the difference, even when the other side holds undefined', code: "assert.equal(mod.diffPath([1], [1, undefined]), '$[1]');\nassert.equal(mod.diffPath([1, undefined], [1]), '$[1]');" },
  ],
  'testable-design/pure-functions/validate-order-core': [
    { name: 'a quantity of exactly 1 is valid', code: "assert.deepStrictEqual(mod.validateOrder({ items: [{ sku: 'a', qty: 1 }] }), []);" },
  ],
  'testable-design/injected-dependencies/stamp-record': [
    { name: 'leaves a frozen record untouched', code: "const record = Object.freeze({ id: 3, tags: Object.freeze(['a']) });\nconst out = mod.stampRecord(record, () => 9);\nassert.deepStrictEqual(out, { id: 3, tags: ['a'], createdAt: 9 });\nassert.notStrictEqual(out, record);" },
  ],
  'testable-design/injected-dependencies/process-order': [
    { name: 'works on a frozen order', code: "const order = Object.freeze({ id: 'o9', totalCents: 100 });\nconst out = mod.processOrder(order, { now: () => 5, log: () => {} });\nassert.deepStrictEqual(out, { id: 'o9', totalCents: 100, status: 'processed', processedAt: 5 });\nassert.deepStrictEqual(order, { id: 'o9', totalCents: 100 });" },
  ],
  'quality-judgment/systems-view/canary-verdict': [
    { name: 'a baseline with a single request still has an error rate', code: "assert.equal(mod.canaryVerdict({ requests: 1, errors: 1, p95: 100 }, { requests: 100, errors: 50, p95: 100 }, { minRequests: 100, maxErrorDelta: 0.01, maxLatencyRatio: 1.2 }), 'promote');" },
  ],
};

export function applyWave15(course) {
  const used = new Set();
  for (const m of course.modules) for (const l of m.lessons) {
    const key = `${m.id}/${l.id}`;
    if (ADDED[key]) l.exercises = [...l.exercises, ...ADDED[key]];
    const wraps = RETRIEVE[key] ?? {};
    l.exercises = l.exercises.map((e) => (wraps[e.id] ? retrieve(wraps[e.id], e) : e));
    for (const slug of CORE[key] ?? []) {
      const ex = l.exercises.find((e) => e.id === slug);
      if (!ex) throw new Error(`testing-quality: no exercise ${key}/${slug} to mark core`);
      ex.tier = 'core';
    }
    for (const ex of l.exercises) {
      const extra = EXTRA_TESTS[`${key}/${ex.id}`];
      if (extra) { ex.tests = [...ex.tests, ...extra]; used.add(`${key}/${ex.id}`); }
    }
    // Retrieval items open the lesson (owner rule).
    l.exercises = [...l.exercises.filter((e) => e.retrieves), ...l.exercises.filter((e) => !e.retrieves)];
  }
  const unused = Object.keys(EXTRA_TESTS).filter((k) => !used.has(k));
  if (unused.length) throw new Error(`testing-quality: EXTRA_TESTS for unknown exercises: ${unused.join(', ')}`);
  const missing = [...Object.keys(ADDED), ...Object.keys(CORE)].filter((k) => !course.modules.some((m) => m.lessons.some((l) => `${m.id}/${l.id}` === k)));
  if (missing.length) throw new Error(`testing-quality: unknown lessons ${missing.join(', ')}`);
  return course;
}
