import { lesson, module_, codeEx, fnEx, quiz, outputEx, code } from '../_lib.mjs';

// ---------- Lesson: pure-functions ----------

const pureFunctions = lesson(
  'pure-functions',
  'Pure functions & pure cores',
  `
## Pure code is trivially testable

A pure function depends only on its arguments and does nothing but return a value: no clocks, no counters, no console, no mutation of inputs. Testing one is a single line — call it, assert the result — with no setup, no teardown, and no way for test order to matter. Every impurity you remove deletes a category of test problems.

### Worked example

~~~js
// Hard to test: hidden input (the real clock) and a hidden output (mutation)
function tagOverdue(tasks) {
  for (const t of tasks) t.overdue = t.dueMs < Date.now();
  return tasks;
}

// Easy to test: everything flows through the signature
function withOverdue(tasks, nowMs) {
  return tasks.map((t) => ({ ...t, overdue: t.dueMs < nowMs }));
}
~~~

The first version reads Date.now() — a value the test cannot choose — and scribbles on its input, so a test must build fresh fixtures every time and can still flake at midnight. The second takes the time as a PARAMETER and returns NEW objects: a test passes nowMs: 1000 and a task due at 999, and the expected output is fully determined. Same business logic, radically different testability.

The general move is called extracting a pure core: compute the DECISION as plain data in a pure function, and let a thin outer shell perform the side effects (writes, logs, network). The core gets exhaustive cheap tests; the shell gets a few.

### Common mistakes

- Reaching for Date.now(), Math.random(), or module-level mutable state inside logic code.
- Mutating input arguments — callers (and tests) observe the damage later.
- Testing the shell and core together, paying integration-test prices for unit-test questions.
`,
  [
    quiz({
      slug: 'quiz-pure-pick',
      title: 'Spot the pure function',
      prompt: 'Which of these functions is pure?',
      options: [
        'const a = (n) => n * taxRate; // taxRate is a mutable module variable',
        'const b = (n) => n * Date.now();',
        'const c = (n, rate) => n * rate;',
        'const d = (n, log) => { log.push(n); return n * 2; };',
      ],
      answer: 2,
      skills: ['test-design'],
      hints: ['Pure means: output determined by arguments alone, and no observable effects.'],
      explanation:
        'Only c computes its result exclusively from its parameters and leaves the world untouched. a depends on hidden mutable state, b on the real clock, and d mutates an argument — each one forces tests to control or observe something beyond the call itself.',
    }),
    quiz({
      slug: 'quiz-hidden-input',
      title: 'The untestable weekend check',
      prompt: 'isWeekend() reads new Date() internally and returns true on Saturdays and Sundays. Why is it hard to test, and what is the standard fix?',
      options: [
        'It is slow; cache the Date object',
        'Its result depends on when the test runs; pass the date (or a clock function) in as a parameter',
        'Dates cannot be compared in JavaScript; use numeric timestamps in milliseconds everywhere in the code instead',
        'It needs more assertions per test',
      ],
      answer: 1,
      skills: ['test-design'],
      hints: ['What would the expected value of isWeekend() be in an assertion written on a Tuesday?'],
      explanation:
        'The function has a hidden input — the real current date — so the correct expected value changes with the calendar: a test asserting false passes Monday through Friday and fails on the weekend. Making the date a parameter turns the hidden input into a visible one the test can fix to any value, covering both branches any day of the week.',
    }),
    outputEx({
      slug: 'output-impure-demo',
      title: 'Impurity you can watch',
      code: code`
        let calls = 0;
        function impureDouble(n) {
          calls += 1;
          return n * 2 + calls;
        }
        console.log(impureDouble(5));
        console.log(impureDouble(5));

        function pureDouble(n) {
          return n * 2;
        }
        console.log(pureDouble(5));
        console.log(pureDouble(5));
      `,
      skills: ['test-design'],
      hints: ['The counter increments on every call — track its value.'],
      explanation:
        'The impure version gives a different answer to the identical question each time (11, then 12) because a hidden counter leaks into the result — a test asserting impureDouble(5) === 11 passes exactly once, then order and repetition start to matter. The pure version answers 10 every time, so its test can run alone, repeated, or in any order.',
    }),
    fnEx({
      slug: 'add-days',
      title: 'Date math without the clock',
      prompt:
        'Export addDays(epochMs, days) that returns the timestamp days * 86400000 milliseconds after epochMs. Negative day counts move backwards. No Date objects needed — this is plain arithmetic.',
      fn: 'addDays',
      skills: ['test-design', 'date-math'],
      starter: 'export function addDays(epochMs, days) {\n  // one day is 86400000 ms\n}\n',
      solution: 'export function addDays(epochMs, days) {\n  return epochMs + days * 86400000;\n}',
      cases: [
        { args: [0, 1], expect: 86400000 },
        { args: [1700000000000, 2], expect: 1700172800000 },
        { args: [86400000, -1], expect: 0 },
        { args: [1700000000000, 0], expect: 1700000000000 },
      ],
      hints: ['86400000 = 24 * 60 * 60 * 1000.', "Return `epochMs + days * 86400000`. A negative `days` subtracts without any special case."],
      explanation:
        'Because the current time is a parameter rather than a call to the clock, every case is a fixed pair of integers with one hand-computable answer — the test suite is a table. Compare testing a version that computed "days from now" internally: every expected value would expire the moment it was written.',
    }),
    fnEx({
      slug: 'apply-tax',
      title: 'Deterministic money math',
      prompt:
        'Export applyTax(subtotalCents, taxPercent) that returns the total including tax, as Math.round(subtotalCents * (100 + taxPercent) / 100).',
      fn: 'applyTax',
      skills: ['test-design'],
      starter: 'export function applyTax(subtotalCents, taxPercent) {\n  // integer cents in, integer cents out\n}\n',
      solution: 'export function applyTax(subtotalCents, taxPercent) {\n  return Math.round((subtotalCents * (100 + taxPercent)) / 100);\n}',
      cases: [
        { args: [1000, 8], expect: 1080 },
        { args: [999, 8], expect: 1079 },
        { args: [0, 8], expect: 0 },
        { args: [1000, 0], expect: 1000 },
        { args: [150, 33], expect: 200 },
      ],
      hints: ['Work in integer cents and round once, at the end.', '999 * 108 / 100 = 1078.92 — check what Math.round does to it.'],
      explanation:
        'Pure money math makes the rounding rule itself testable: 999 cents at 8% lands on 1078.92, and the case pins round-to-nearest (1079) rather than truncation (1078). The 150/33 case (199.5 rounding to 200) sits exactly on a half-cent, locking the half-up behavior down. These are the cases a suite derived from happy round numbers never exercises.',
    }),
    codeEx({
      slug: 'append-log',
      title: 'Return new state, do not mutate',
      prompt:
        'Export appendLog(log, entry) that returns a NEW array consisting of the existing log entries followed by entry. The input array must not be modified.',
      skills: ['test-design', 'immutability'],
      starter: 'export function appendLog(log, entry) {\n  // return a NEW array; do not call log.push\n}\n',
      solution: 'export function appendLog(log, entry) {\n  return [...log, entry];\n}',
      tests: [
        {
          name: 'appends the entry',
          code: "assert.equal(typeof mod.appendLog, 'function', 'export a function named appendLog'); assert.deepStrictEqual(mod.appendLog(['started'], 'saved'), ['started', 'saved']);",
        },
        {
          name: 'leaves the input array untouched and returns a new one',
          code: "const log = ['a']; const result = mod.appendLog(log, 'b'); assert.deepStrictEqual(log, ['a'], 'the original log must not change'); assert.notStrictEqual(result, log, 'return a new array');",
        },
        { name: 'works from an empty log', code: "assert.deepStrictEqual(mod.appendLog([], 'first'), ['first']);" },
      ],
      hints: ['Spread the old array into a new literal and add the entry at the end.', "`return [...log, entry];` and never call `push` on `log`, which would change the caller's array."],
      explanation:
        'push would be shorter, but it turns the function into a hidden output: every other holder of the same array sees the change. Returning a fresh array keeps old references valid — which is exactly what makes snapshots in tests, undo stacks, and React state updates work. The identity assertion (notStrictEqual) is how a test states that requirement.',
    }),
    codeEx({
      slug: 'with-status',
      title: 'Copy-with-change for objects',
      prompt:
        'Export withStatus(order, status) that returns a NEW object with all of order’s properties plus status set to the given value (overwriting any existing status). The input object must not be modified.',
      skills: ['test-design', 'immutability'],
      starter: 'export function withStatus(order, status) {\n  // spread, then override\n}\n',
      solution: 'export function withStatus(order, status) {\n  return { ...order, status };\n}',
      tests: [
        {
          name: 'sets the status and keeps other fields',
          code: "assert.equal(typeof mod.withStatus, 'function', 'export a function named withStatus'); assert.deepStrictEqual(mod.withStatus({ id: 7, totalCents: 500 }, 'paid'), { id: 7, totalCents: 500, status: 'paid' });",
        },
        {
          name: 'does not mutate the input and returns a new object',
          code: "const order = { id: 1, status: 'new' }; const result = mod.withStatus(order, 'shipped'); assert.deepStrictEqual(order, { id: 1, status: 'new' }, 'input must keep its old status'); assert.notStrictEqual(result, order);",
        },
        {
          name: 'overwrites an existing status',
          code: "assert.equal(mod.withStatus({ id: 2, status: 'new' }, 'cancelled').status, 'cancelled');",
        },
      ],
      hints: ['Spread order first; a later property wins the collision.', "`return { ...order, status };` replaces an existing status in the copy and leaves `order` untouched."],
      explanation:
        'Property order in the literal is the whole trick: spreading first and writing status after means the new value wins. The mutation test is the valuable one — it would catch the tempting order.status = status shortcut, which silently corrupts the caller’s object and every test fixture that gets reused after it.',
    }),
    fnEx({
      slug: 'decide-discount',
      title: 'A decision as data',
      prompt:
        'Export decideDiscount(customer) where customer is { years, orders }. Return the discount percent: 15 when years >= 5; otherwise 10 when orders >= 20; otherwise 0.',
      fn: 'decideDiscount',
      difficulty: 2,
      skills: ['test-design'],
      starter: 'export function decideDiscount(customer) {\n  // loyalty first, then volume, then nothing\n}\n',
      solution: code`
        export function decideDiscount(customer) {
          if (customer.years >= 5) return 15;
          if (customer.orders >= 20) return 10;
          return 0;
        }
      `,
      cases: [
        { args: [{ years: 5, orders: 0 }], expect: 15 },
        { args: [{ years: 4, orders: 20 }], expect: 10 },
        { args: [{ years: 4, orders: 19 }], expect: 0 },
        { args: [{ years: 10, orders: 50 }], expect: 15 },
        { args: [{ years: 0, orders: 0 }], expect: 0 },
      ],
      hints: ['Rule order matters: loyalty beats volume when both apply.', 'The boundary cases are years 5 and orders 20 exactly.'],
      explanation:
        'In production this decision probably sits next to a database read and a price write — but the decision itself is pure, so extracting it lets five one-line cases nail every branch and boundary, including the precedence rule (years 10, orders 50 gets 15, not 25 or 10). The shell that applies the discount then needs only one test proving it passes data through.',
    }),
    fnEx({
      slug: 'validate-order-core',
      reviewOf: 'testing-quality/testable-design/pure-functions/simulate-bank',
      title: 'A pure validation core',
      prompt:
        "Export validateOrder(order) where order is { items } and each item is { sku, qty }. Return an array of error strings, in order: 'no items' if the items array is empty; then for each item whose qty is not a positive integer (in item order), 'invalid qty for <sku>'. A valid order returns [].",
      fn: 'validateOrder',
      difficulty: 2,
      skills: ['test-design', 'edge-cases', 'crud-validation'],
      starter: code`
        export function validateOrder(order) {
          const errors = [];
          // empty check, then per-item qty checks
          return errors;
        }
      `,
      solution: code`
        export function validateOrder(order) {
          const errors = [];
          if (order.items.length === 0) errors.push('no items');
          for (const item of order.items) {
            if (!Number.isInteger(item.qty) || item.qty <= 0) {
              errors.push('invalid qty for ' + item.sku);
            }
          }
          return errors;
        }
      `,
      cases: [
        { args: [{ items: [] }], expect: ['no items'] },
        { args: [{ items: [{ sku: 'a', qty: 2 }] }], expect: [] },
        {
          args: [{ items: [{ sku: 'a', qty: 0 }, { sku: 'b', qty: 2 }, { sku: 'c', qty: 1.5 }] }],
          expect: ['invalid qty for a', 'invalid qty for c'],
        },
        { args: [{ items: [{ sku: 'x', qty: -1 }] }], expect: ['invalid qty for x'] },
      ],
      hints: ['Collect errors in an array instead of throwing on the first one.', 'Number.isInteger plus a positivity check covers 0, negatives, and fractions.'],
      explanation:
        'Returning the full error list as data — rather than throwing on the first problem — makes the validator a pure function a form or an API handler can both reuse, and makes tests plain input/output tables. The mixed case proves ordering and that valid items between invalid ones do not reset or terminate the scan.',
    }),
    fnEx({
      slug: 'simulate-bank',
      title: 'Challenge: a pure transaction fold',
      prompt:
        "Export simulateBank(startBalance, ops) where ops is an array of { type: 'deposit' | 'withdraw', amount } with positive amounts. Process ops in order: deposits always apply; a withdrawal applies only when amount <= current balance, otherwise it is rejected and the balance is unchanged. Return { balance, rejected } where rejected lists the indices of rejected operations in order.",
      fn: 'simulateBank',
      difficulty: 3,
      skills: ['test-design', 'edge-cases', 'reducers'],
      starter: code`
        export function simulateBank(startBalance, ops) {
          // fold over ops, tracking balance and rejected indices
        }
      `,
      solution: code`
        export function simulateBank(startBalance, ops) {
          let balance = startBalance;
          const rejected = [];
          ops.forEach((op, i) => {
            if (op.type === 'deposit') {
              balance += op.amount;
            } else if (op.amount <= balance) {
              balance -= op.amount;
            } else {
              rejected.push(i);
            }
          });
          return { balance, rejected };
        }
      `,
      cases: [
        {
          args: [100, [{ type: 'deposit', amount: 50 }, { type: 'withdraw', amount: 200 }, { type: 'withdraw', amount: 120 }, { type: 'withdraw', amount: 30 }]],
          expect: { balance: 0, rejected: [1] },
        },
        { args: [0, []], expect: { balance: 0, rejected: [] } },
        { args: [50, [{ type: 'withdraw', amount: 50 }]], expect: { balance: 0, rejected: [] } },
        {
          args: [10, [{ type: 'withdraw', amount: 11 }, { type: 'deposit', amount: 1 }, { type: 'withdraw', amount: 11 }]],
          expect: { balance: 0, rejected: [0] },
        },
      ],
      hints: [
        'Track two pieces of state while folding: the running balance and the rejected indices.',
        'A withdrawal of EXACTLY the balance succeeds — amount <= balance, not <.',
        'A rejected withdrawal must leave the balance available to later operations.',
      ],
      explanation:
        'A real bank ledger involves a database and concurrency, but the DECISION sequence is a pure fold: state in, state out, step by step. The first case tells the whole story — the rejected 200 leaves 150 available, so the later 120 and 30 both succeed, ending at exactly 0. The exact-balance case pins the <= boundary, the same class of bug as every other off-by-one in this course.',
    }),
  ]
);

// ---------- Lesson: injected-dependencies ----------

const injectedDependencies = lesson(
  'injected-dependencies',
  'Injecting clocks and loggers',
  `
## If you cannot remove the dependency, inject it

Some logic genuinely needs the time, or needs to report progress. The testable version receives those collaborators as ARGUMENTS — a clock is just a function returning a number, a logger is just a function accepting a message — so production passes the real ones and tests pass fakes they fully control.

### Worked example

~~~js
function isExpired(session, now) {
  return now >= session.createdAt + session.ttlMs;
}

// test: the boundary, one instant before, one instant after
assert.equal(isExpired({ createdAt: 1000, ttlMs: 500 }, 1499), false);
assert.equal(isExpired({ createdAt: 1000, ttlMs: 500 }, 1500), true);
~~~

Because \`now\` is a parameter, the test can stand EXACTLY on the expiry boundary — a feat physically impossible with the real clock, which never holds still. The fake logger follows the same pattern: pass \`(msg) => messages.push(msg)\` and afterwards assert on the messages array, both its contents and its length.

Two design rules make injection pleasant. Inject at the boundary of the unit, not through six layers — if a deep helper needs the time, its callers should take it as a parameter too. And keep fakes dumb: an array-collecting logger or a let-variable clock, not a reimplementation of the real thing.

### Common mistakes

- Defaulting the parameter to Date.now() inside the function and then testing with the default — the hidden input is back.
- Fakes with logic in them, which then need their own tests.
- Asserting the logger was called without asserting WHAT it was called with.
`,
  [
    quiz({
      slug: 'quiz-why-inject',
      title: 'What injection buys',
      prompt: 'Why does passing a now parameter (or clock function) into time-dependent logic make it more testable?',
      options: [
        'It makes the function run faster',
        'Tests can set the time to any fixed instant — including exactly on a boundary — and get deterministic results',
        'It avoids importing the Date module, which is deprecated in current Node versions and will be removed in the next release',
        'It prevents the function from ever being async',
      ],
      answer: 1,
      skills: ['test-design'],
      hints: ['What time is it DURING your test? Can you choose?'],
      explanation:
        'The real clock is a hidden input the test cannot pin down: it advances between arrange and act, and never lands exactly on an expiry instant on demand. An injected time is an ordinary argument, so the test chooses 1499, 1500, and 1501 and asserts three exact answers, forever reproducible.',
    }),
    quiz({
      slug: 'quiz-fake-logger',
      title: 'The simplest fake logger',
      prompt: 'Code under test calls deps.log(message). What is the standard test fake, and what does the test assert?',
      options: [
        'A real file logger writing to a temp directory; assert the file exists, then delete the directory after each test',
        'const messages = []; pass (m) => messages.push(m); assert on the exact contents of messages',
        'console.log, because it is built in',
        'A logger that throws, to prove logging is optional',
      ],
      answer: 1,
      skills: ['test-design', 'testing'],
      hints: ['The fake only needs to RECORD calls so the test can inspect them.'],
      explanation:
        'An array-collecting closure is the whole fake: no files, no framework, no cleanup. The test then asserts the exact messages (and implicitly the call count via length), which checks both that logging happened and that it carried the right content — stronger and simpler than any was-it-called spy flag.',
    }),
    fnEx({
      slug: 'is-expired',
      title: 'Expiry on the exact boundary',
      prompt:
        'Export isExpired(session, now) where session is { createdAt, ttlMs } and now is a timestamp. The session is expired when now >= createdAt + ttlMs (expiry is inclusive: at the exact instant, it is expired).',
      fn: 'isExpired',
      skills: ['test-design', 'edge-cases', 'timestamps'],
      starter: 'export function isExpired(session, now) {\n  // inclusive comparison at the expiry instant\n}\n',
      solution: 'export function isExpired(session, now) {\n  return now >= session.createdAt + session.ttlMs;\n}',
      cases: [
        { args: [{ createdAt: 1000, ttlMs: 500 }, 1499], expect: false },
        { args: [{ createdAt: 1000, ttlMs: 500 }, 1500], expect: true },
        { args: [{ createdAt: 1000, ttlMs: 500 }, 1501], expect: true },
        { args: [{ createdAt: 0, ttlMs: 1 }, 0], expect: false },
      ],
      hints: ['createdAt + ttlMs is the expiry instant; compare now against it with >=.', "`return now >= session.createdAt + session.ttlMs;` so the exact expiry instant already counts as expired."],
      explanation:
        'The three consecutive timestamps 1499/1500/1501 are the signature of injected-clock testing: they bracket the boundary that the contract defines as inclusive, which would be unreachable with a live clock. Session-expiry off-by-ones are real security bugs — a > where >= belongs keeps dead sessions alive for one extra instant.',
    }),
    fnEx({
      slug: 'is-due',
      title: 'Scheduling without timers',
      prompt:
        'Export isDue(lastRun, intervalMs, now) that returns true when at least intervalMs milliseconds have elapsed since lastRun — that is, when now - lastRun >= intervalMs.',
      fn: 'isDue',
      skills: ['test-design', 'edge-cases', 'timestamps'],
      starter: 'export function isDue(lastRun, intervalMs, now) {\n  // elapsed time vs interval\n}\n',
      solution: 'export function isDue(lastRun, intervalMs, now) {\n  return now - lastRun >= intervalMs;\n}',
      cases: [
        { args: [1000, 600, 1599], expect: false },
        { args: [1000, 600, 1600], expect: true },
        { args: [1000, 600, 2000], expect: true },
        { args: [1000, 0, 1000], expect: true },
      ],
      hints: ['Exactly intervalMs elapsed counts as due.', "`return now - lastRun >= intervalMs;`, with `>=` rather than `>`."],
      explanation:
        'Schedulers are usually tested with sleeps and real timers, which makes them slow and flaky; expressed as pure arithmetic over an injected now, the due-check becomes three instant assertions around the boundary. The zero-interval case documents a useful degenerate contract: a task with no interval is always due.',
    }),
    fnEx({
      slug: 'retry-delays',
      title: 'Deterministic backoff',
      prompt:
        'Export retryDelays(attempts, baseMs) that returns an array of attempts delays where delay k (0-based) is baseMs * 2 ** k. retryDelays(3, 100) is [100, 200, 400]; zero attempts yields [].',
      fn: 'retryDelays',
      skills: ['test-design'],
      starter: 'export function retryDelays(attempts, baseMs) {\n  // exponential doubling, no randomness\n}\n',
      solution: code`
        export function retryDelays(attempts, baseMs) {
          return Array.from({ length: attempts }, (_, k) => baseMs * 2 ** k);
        }
      `,
      cases: [
        { args: [3, 100], expect: [100, 200, 400] },
        { args: [1, 250], expect: [250] },
        { args: [0, 100], expect: [] },
        { args: [5, 1], expect: [1, 2, 4, 8, 16] },
      ],
      hints: ['Array.from with a length and a map function builds the sequence in one expression.', "`Array.from({ length: attempts }, (_, k) => baseMs * 2 ** k)` returns `[]` for zero attempts."],
      explanation:
        'Real retry systems add random jitter — and become untestable exactly then, unless the randomness is injected like the clock was. Computing the deterministic schedule as a pure function isolates the doubling logic where a table of cases pins it exactly; jitter can be layered on top as rand-parameterized decoration with its own tests.',
    }),
    codeEx({
      slug: 'stamp-record',
      title: 'Stamp with an injected clock',
      prompt:
        'Export stampRecord(record, clock) where clock is a zero-argument function returning a timestamp. Return a NEW object with all of record’s properties plus createdAt set to clock(). Do not mutate record.',
      skills: ['test-design', 'testing', 'immutability'],
      starter: 'export function stampRecord(record, clock) {\n  // spread + one clock() call\n}\n',
      solution: 'export function stampRecord(record, clock) {\n  return { ...record, createdAt: clock() };\n}',
      tests: [
        {
          name: 'stamps with the injected time',
          code: "assert.equal(typeof mod.stampRecord, 'function', 'export a function named stampRecord'); assert.deepStrictEqual(mod.stampRecord({ id: 1 }, () => 1700000000000), { id: 1, createdAt: 1700000000000 });",
        },
        {
          name: 'different clock, different stamp',
          code: 'assert.equal(mod.stampRecord({}, () => 42).createdAt, 42);',
        },
        {
          name: 'does not mutate the record',
          code: "const record = { id: 2 }; mod.stampRecord(record, () => 5); assert.deepStrictEqual(record, { id: 2 });",
        },
      ],
      hints: ['The clock is already a function — call it once and put the result in the copy.', "`return { ...record, createdAt: clock() };` calls the injected clock exactly once, so a fake clock in the test decides the value."],
      explanation:
        'The test passes () => 1700000000000 and can therefore assert the ENTIRE result object with deepStrictEqual — impossible if the function called Date.now() itself, where the best a test could do is a vague is-it-recent range check. One parameter turns an approximate assertion into an exact one.',
    }),
    codeEx({
      slug: 'process-order',
      reviewOf: 'testing-quality/testable-design/injected-dependencies/create-stopwatch',
      title: 'Clock and logger together',
      prompt:
        "Export processOrder(order, deps) where deps is { now, log }: now is a zero-argument function returning a timestamp, log accepts a string. Return a NEW object with all of order's properties plus status: 'processed' and processedAt: deps.now(). Call deps.log exactly once with the string 'processed <order.id>'. Do not mutate order.",
      difficulty: 2,
      skills: ['test-design', 'testing'],
      starter: code`
        export function processOrder(order, deps) {
          // build the processed copy, log once, return it
        }
      `,
      solution: code`
        export function processOrder(order, deps) {
          const processed = { ...order, status: 'processed', processedAt: deps.now() };
          deps.log('processed ' + order.id);
          return processed;
        }
      `,
      tests: [
        {
          name: 'returns the processed copy and logs the id',
          code: "assert.equal(typeof mod.processOrder, 'function', 'export a function named processOrder'); const logs = []; const result = mod.processOrder({ id: 'o1', totalCents: 500 }, { now: () => 1700000005000, log: (m) => logs.push(m) }); assert.deepStrictEqual(result, { id: 'o1', totalCents: 500, status: 'processed', processedAt: 1700000005000 }); assert.deepStrictEqual(logs, ['processed o1']);",
        },
        {
          name: 'does not mutate the order and logs exactly once',
          code: "const logs = []; const order = { id: 'o2' }; mod.processOrder(order, { now: () => 1, log: (m) => logs.push(m) }); assert.deepStrictEqual(order, { id: 'o2' }, 'do not mutate the order'); assert.equal(logs.length, 1, 'log exactly once');",
        },
        {
          name: 'uses whatever clock it is given',
          code: "const result = mod.processOrder({ id: 'x' }, { now: () => 42, log: () => {} }); assert.equal(result.processedAt, 42);",
        },
      ],
      hints: [
        'Both collaborators arrive in one deps object — destructure or access them directly.',
        'The test counts log calls via the array length; call it once, after building the copy or before returning.',
      ],
      explanation:
        'With both effects injected, the test asserts everything exactly: the full returned object (thanks to the fixed clock) and the full log transcript (thanks to the collecting array, whose length doubles as a call count). Nothing is mocked in the framework sense — the fakes are five characters of closure each — yet every observable behavior of the function is pinned.',
    }),
    codeEx({
      slug: 'create-stopwatch',
      title: 'Challenge: a stopwatch with a fake clock',
      prompt:
        'Export createStopwatch(clock) where clock is a zero-argument function returning the current time in ms. Return an object { start, elapsed }: start() records the current clock time; elapsed() returns clock() minus the recorded start time, or 0 if start was never called. Calling start again restarts the measurement.',
      difficulty: 3,
      skills: ['test-design', 'testing', 'closures'],
      starter: code`
        export function createStopwatch(clock) {
          // keep the start time in a closure variable
          return {
            start() {},
            elapsed() {},
          };
        }
      `,
      solution: code`
        export function createStopwatch(clock) {
          let startedAt = null;
          return {
            start() {
              startedAt = clock();
            },
            elapsed() {
              if (startedAt === null) return 0;
              return clock() - startedAt;
            },
          };
        }
      `,
      tests: [
        {
          name: 'measures time between start and elapsed',
          code: "assert.equal(typeof mod.createStopwatch, 'function', 'export a function named createStopwatch'); let t = 1000; const sw = mod.createStopwatch(() => t); assert.equal(sw.elapsed(), 0, 'before start, elapsed is 0'); sw.start(); t = 1500; assert.equal(sw.elapsed(), 500);",
        },
        {
          name: 'start() restarts the measurement',
          code: 'let t = 0; const sw = mod.createStopwatch(() => t); sw.start(); t = 300; assert.equal(sw.elapsed(), 300); sw.start(); t = 450; assert.equal(sw.elapsed(), 150);',
        },
        {
          name: 'independent stopwatches share the clock but not state',
          code: 'let t = 10; const a = mod.createStopwatch(() => t); const b = mod.createStopwatch(() => t); a.start(); t = 20; b.start(); t = 35; assert.equal(a.elapsed(), 25); assert.equal(b.elapsed(), 15);',
        },
      ],
      hints: [
        'A let variable in the factory closure holds the start time; null means never started.',
        'elapsed() calls the clock AGAIN — the difference between two readings is the measurement.',
        'The test advances a plain let t variable between calls; your code just calls clock().',
      ],
      explanation:
        'The test drives time itself by mutating the variable its fake clock closes over — time travel in three lines, letting it verify restart semantics and instance independence exactly. A stopwatch built on Date.now() could only be tested with real sleeps and tolerance ranges; this one is deterministic because the ONLY time source is the injected clock, read once per call.',
    }),
  ]
);

export default module_('testable-design', 'Testable Design', [pureFunctions, injectedDependencies]);
