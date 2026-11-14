import { lesson, module_, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import systemsLesson from './systems-view.mjs';

const rubric = (items) => items.map(([id, label]) => ({ id, label }));

// ---------- Lesson: smells-and-myths ----------

const smellsAndMyths = lesson(
  'smells-and-myths',
  'Coverage myths, flaky tests & test smells',
  `
## Green is not the same as good

A test suite can be 100% green, report high coverage, and still protect nothing. Judging suite QUALITY means asking a different question than "does it pass?" — it means asking "which defects would make it fail?"

Coverage first: line coverage records which lines EXECUTED during tests, not which outcomes were CHECKED. A test that calls every function and asserts nothing reaches high coverage with zero protection. Coverage is useful as a gap detector (0% on a module is real information); it is meaningless as a quality score.

Flakiness second: a flaky test passes and fails without code changes. The usual causes are hidden inputs — real time, real randomness, shared mutable fixtures, test-order dependence, and timing races around sleeps. Each is curable by the techniques from the previous module: inject the clock, fix the seed, build fresh fixtures per test.

### Worked example

~~~js
const fixture = { items: ['a'] };          // shared across tests
test('adds an item', () => {
  fixture.items.push('b');                 // mutates the shared object
  assert.equal(fixture.items.length, 2);   // passes
});
test('starts with one item', () => {
  assert.equal(fixture.items.length, 1);   // FAILS — but only when run after the first
});
~~~

Run alone, the second test passes; run after the first, it fails. Neither test is wrong about the code — they are coupled through the fixture. Fresh data per test (a function returning a new fixture) removes the coupling entirely.

### Common mistakes

- Treating a coverage percentage as a quality target and writing assertion-free tests to reach it.
- "Fixing" a flaky test by rerunning until green or widening sleeps.
- Asserting internal call sequences, so every refactor breaks tests while behavior never changed.
`,
  [
    quiz({
      slug: 'quiz-coverage-myth',
      title: 'What 100% coverage guarantees',
      prompt: 'A suite reaches 100% line coverage. Which statement is actually guaranteed?',
      options: [
        'Every behavior of the code has been checked by at least one assertion',
        'Every line ran at least once during the test run',
        'The covered lines have no bugs left that a unit test could still find',
        'Every branch, including each else and each early return, was taken',
      ],
      answer: 1,
      skills: ['testing', 'test-design'],
      hints: ['Coverage tools count execution, not verification.'],
      explanation:
        'Coverage instruments which lines ran — nothing more. A suite that calls everything and asserts nothing scores 100% while catching zero defects. The honest use of coverage is negative: uncovered code is definitely unverified. Covered code might be.',
    }),
    quiz({
      slug: 'quiz-assertion-free',
      title: 'The test that cannot fail',
      prompt: "A test calls exportReport(data) and contains no assertions. When is this test's pass meaningful?",
      options: [
        'Always: node:test fails a test that returns a wrong value',
        'Only as proof that the call did not throw',
        'Never: node:test skips tests that contain no assertions at all',
        'Only when the coverage report shows every line of exportReport ran',
      ],
      answer: 1,
      skills: ['testing'],
      hints: ['What outcomes would make this test red?'],
      explanation:
        'With no assertions, the only failure mode left is an exception (node:test never inspects return values, and it runs assertion-free tests like any other), so the test is a smoke test: it proves the function runs, not that it is right. exportReport could return an empty report, mangle every field, or quietly do nothing — all green. Smoke tests have a place, but counting them as behavioral coverage is self-deception.',
    }),
    quiz({
      slug: 'quiz-flaky-cause',
      title: 'Diagnosing a flake',
      prompt: 'A test passes locally every time but fails in CI roughly one run in ten, with no code changes between runs. Which diagnosis fits best?',
      options: [
        'The CI image has a different Node version that changes assert behavior',
        'The test depends on an input it does not control, such as time or order',
        'The assertions are too strict for CI and should compare with a tolerance',
        'The CI runner caches an old build, so one run in ten tests stale code',
      ],
      answer: 1,
      skills: ['testing'],
      hints: ['Same code, different outcomes — so some INPUT must be varying. Which inputs are invisible?'],
      explanation:
        'Intermittent failure without code change means a hidden input is varying: wall-clock time, scheduling, run order, leftover state from other tests. Loosening assertions hides the symptom and keeps the disease. The fix is to find the hidden input and inject or isolate it — fixed clocks, fresh fixtures, no sleeps.',
    }),
    quiz({
      slug: 'quiz-sleep-smell',
      title: 'The sleep-based wait',
      prompt: "A test starts an async operation, sleeps 500ms, then asserts the result is ready. What is wrong with this design?",
      options: [
        'Nothing, as long as 500ms is enough on the slowest machine the team uses',
        'It is slow on every run and still fails when the machine is loaded',
        'The sleep should be raised to 5000ms so that CI load can never matter',
        'The sleep should come before starting the operation so the work is warm',
      ],
      answer: 1,
      skills: ['testing'],
      hints: ['Consider both the fast machine and the overloaded CI runner.'],
      explanation:
        'A fixed sleep encodes a guess about scheduling: too short and the test flakes under load, long enough and every run pays the full wait even when the work finished in 5ms. The cure is to await the actual completion — the promise, an event, an injected scheduler — so the test is exactly as slow as the work and no more. Increasing the sleep trades more wasted time for a lower (never zero) flake rate.',
    }),
    quiz({
      slug: 'quiz-internals-smell',
      title: 'Testing the inside',
      prompt: 'A test asserts that sortUsers internally calls compareNames exactly twice. The team refactors to a different sorting approach; behavior is identical, but the test fails. What is the lesson?',
      options: [
        'Refactors must keep every internal call the same, or the tests are worthless',
        'The test pinned an implementation detail instead of the output order',
        'The test should count calls with mock.fn instead of a hand-written counter',
        'Sort functions should be tested only end to end, through the user list page',
      ],
      answer: 1,
      difficulty: 2,
      skills: ['testing', 'test-design'],
      hints: ['Did any USER-observable behavior change when the test broke?'],
      explanation:
        'The contract of sortUsers is its output order, not its call graph. A test pinned to internals fails on harmless refactors (false alarms) and can still pass when the output is wrong (missed defects) — the worst of both worlds. Assert on what callers can observe; let implementations change freely underneath.',
    }),
    quiz({
      slug: 'quiz-order-dependence',
      title: 'Passes together, fails alone',
      prompt: 'Test B passes in the full suite run but fails when run by itself. What is the most likely cause?',
      options: [
        'node:test needs at least two tests in a file before it reports anything',
        'B relies on state that an earlier test left behind',
        'B finishes so fast alone that its async assertions never get to run',
        'B uses assert.equal, which compares differently when a test runs alone',
      ],
      answer: 1,
      difficulty: 2,
      skills: ['testing'],
      hints: ['What exists before B in a full run that is missing in a solo run?'],
      explanation:
        'If isolation changes the outcome, B is consuming another test’s side effects — a record inserted, a module variable mutated, a cache warmed. Such coupling makes the suite order-sensitive and unparallelizable, and it hides real bugs in B’s own arrangement. Every test must build (and own) the state it needs.',
    }),
    outputEx({
      slug: 'output-shared-fixture',
      title: 'Watch fixture pollution happen',
      code: code`
        const fixture = { items: ['a'] };
        function testAddsItem() {
          fixture.items.push('b');
          console.log('adds an item: ' + (fixture.items.length === 2 ? 'PASS' : 'FAIL'));
        }
        function testStartsWithOne() {
          console.log('starts with one: ' + (fixture.items.length === 1 ? 'PASS' : 'FAIL'));
        }
        testAddsItem();
        testStartsWithOne();
      `,
      difficulty: 2,
      skills: ['testing'],
      hints: ['The first test mutates the fixture the second one reads.'],
      explanation:
        'The first test pushes into the SHARED fixture, so by the time the second test reads it, the length is 2 and its check fails — even though the expectation "starts with one item" was true when the fixture was written. Swap the call order and the results flip. A fixture factory returning a fresh object per test makes both pass in any order.',
    }),
    quiz({
      slug: 'quiz-strengthen-suite',
      title: 'Challenge: spend one test wisely',
      prompt:
        'applyDiscount(totalCents, percent) rounds half-up. Its current suite asserts only applyDiscount(1000, 10) === 900. You may add ONE test. Which addition detects the most plausible undetected bugs?',
      options: [
        'applyDiscount(2000, 10) === 1800, a second case on a bigger cart',
        'applyDiscount(150, 33) === 101, a half-cent case',
        'applyDiscount(1000, 10) called twice, asserting both results match',
        'applyDiscount(1000, 50) === 500, the most common discount in practice',
      ],
      answer: 1,
      difficulty: 3,
      skills: ['testing', 'test-design', 'edge-cases'],
      hints: [
        'Which option lands in a NEW equivalence class?',
        'floor, round, and truncate all agree on 1000/10 — find where they disagree.',
      ],
      explanation:
        'The existing case divides evenly, so floor, ceil, round, and truncate all return 900 — the suite cannot see the rounding rule at all. 150 at 33% leaves 100.5, where half-up (101) separates from floor (100): one assertion, one entire bug family covered. The 2000/10 and 1000/50 cases also divide evenly, so they sit in the class the suite already covers, and calling the same case twice tests nothing new.',
    }),
    quiz({
      slug: 'quiz-missing-rejection',
      title: 'The suite that never says no',
      reviewOf: 'testing-quality/quality-judgment/smells-and-myths/quiz-strengthen-suite',
      prompt:
        'isValidUsername(name) must accept names of 3 to 16 characters and reject everything else. The current suite asserts only that "ana", "bob_smith" and "sixteen_chars_ok" are accepted, and every assertion expects true. You may add ONE test. Which addition catches the most plausible undetected bugs?',
      options: [
        'Assert that "carol" is accepted, a fourth valid name in the middle range',
        'Assert that "al" (2 characters) is rejected',
        'Assert that "" is rejected, the empty string with no characters at all',
        'Assert that isValidUsername returns a boolean, not a string, for "ana"',
      ],
      answer: 1,
      difficulty: 2,
      skills: ['testing', 'test-design'],
      hints: [
        'A function that always returns true passes the current suite. What is the first thing the new test must be able to do?',
        'Among the tests that expect false, which one also sits on a boundary?',
      ],
      explanation:
        'Every existing assertion expects true, so an implementation that returns true for everything is green. The first priority is a test that expects false. Both "al" and "" do that, but "al" also sits just below the minimum: it catches the always-true bug, a minimum written as >= 2, and a check that only rejects the empty string. The empty-string test would let all of those through except always-true. Another valid name adds nothing, and a type check proves nothing about the length rule.',
    }),
  ]
);

// ---------- Lesson: reviewing-suites ----------

const reviewingSuites = lesson(
  'reviewing-suites',
  'Reviewing test suites',
  `
## Review the tests like they are the product

When a PR adds or changes tests, the review question is not "do they pass?" — CI already knows. The question is "what do these tests PROVE, and what defects would still ship?" Good suite reviews read the contract first, then audit the assertions against it: which input classes appear, which boundaries are probed, whether expected values are independent of the implementation, and whether anything hidden (time, order, shared state) can change the verdict.

### Worked example

A reviewer reading this test should object twice:

~~~js
test('discount works', () => {
  assert.equal(applyDiscount(1000, 10), (1000 * (100 - 10)) / 100);
});
~~~

First, the expected value is COMPUTED WITH THE SAME FORMULA the implementation uses — if the formula misreads the spec, test and code agree on the same wrong answer. The fix is a hand-computed literal: 900. Second, the single case sits in the easiest equivalence class; the rounding rule, the percent boundaries 0 and 100, and invalid input never appear. "discount works" also names no behavior, so a future red run says nothing.

Write review findings the way you would want to receive them: name the gap, show a concrete input that slips through it, propose the specific missing test, and state whether the gap blocks merging.

### Common mistakes

- Approving because the diff is green — absence of failures is not presence of evidence.
- Nitpicking style while a tautological assertion sails past.
- Demanding one more happy-path case instead of the missing input class.

These reviews are self-assessed against a rubric after you write them. Check an item only when your response actually contains what it describes.
`,
  [
    quiz({
      slug: 'quiz-review-first-question',
      title: 'The reviewer question',
      prompt: 'You open a PR that adds a test suite for a new pricing function. CI is green. What is the highest-value question to ask first?',
      options: [
        'Do the test names follow the team convention for describe and it blocks?',
        'Which plausible pricing bug would these tests miss?',
        'Is line coverage of the pricing module above the repository threshold?',
        'Do the tests run in under a second, so CI stays fast as the suite grows?',
      ],
      answer: 1,
      skills: ['testing', 'test-design'],
      hints: ['Green already answers "do they pass". What does green NOT answer?'],
      explanation:
        'A suite’s value is the set of defects it can detect, so the review simulates bugs: wrong boundary, missing rounding, swapped arguments — would anything here go red? Naming and thresholds matter, but they are secondary to whether the assertions discriminate. Coverage in particular can be high while detection is zero.',
    }),
    writtenEx({
      slug: 'review-discount-suite',
      title: 'Review: a green but hollow suite',
      format: 'pr-review',
      skills: ['testing', 'test-design'],
      prompt: code`
        You are reviewing PR #88, "Add shipping discount + tests". The product contract: applyDiscount(totalCents, percent)
        takes integer cents and an integer percent 0-100, and returns the discounted total in cents, rounded half-up
        (Math.round semantics). percent 0 returns the total unchanged; percent 100 returns 0. Out-of-range percent is
        rejected by validation elsewhere and is NOT this function's concern.

        The implementation in the PR:
        1 export function applyDiscount(totalCents, percent) {
        2   return Math.floor((totalCents * (100 - percent)) / 100);
        3 }

        The complete test file in the PR (CI is green):
        1 test('discount works', () => {
        2   assert.equal(applyDiscount(1000, 10), (1000 * (100 - 10)) / 100);
        3 });
        4 test('bigger carts', () => {
        5   assert.equal(applyDiscount(2000, 10), applyDiscount(1000, 10) * 2);
        6 });
        7 test('no crash on zero', () => {
        8   applyDiscount(0, 10);
        9 });

        Write a review: identify every weakness in the SUITE (be specific about why each test proves little),
        demonstrate with a concrete input that the implementation on line 2 violates the contract while the suite stays green,
        propose a replacement test list with hand-computed literal expected values, and state a merge recommendation.
      `,
      starter: 'Recommendation:\n\nSuite weaknesses:\n\nConcrete escaping defect:\n\nReplacement tests:\n',
      solution:
        'Request changes. The suite is green while the implementation is wrong: line 2 uses Math.floor, but the contract requires half-up rounding. Concrete escape: applyDiscount(150, 33) must be Math.round(100.5) = 101, but the code returns 100 — no current test can see this because every tested input divides evenly. The suite has three structural weaknesses. Test 1 is tautological: its expected value re-derives (1000 * 90) / 100 with the same formula as the implementation, so a misread contract passes its own mirror; the expected value must be the hand-computed literal 900. Test 2 is self-referential: it compares the function against itself, so any consistently wrong implementation passes; it also only re-tests the same input class. Test 3 asserts nothing — it only proves the call does not throw. Missing classes: the boundaries percent 0 (expect the exact total back) and percent 100 (expect 0), and a rounding-sensitive input. Replacement tests, all with literal expectations: applyDiscount(1000, 10) === 900; applyDiscount(150, 33) === 101 (half-cent rounds up); applyDiscount(999, 5) === 949; applyDiscount(1000, 0) === 1000; applyDiscount(1000, 100) === 0; applyDiscount(0, 10) === 0 with an assertion. With those in place the floor bug fails immediately; fix line 2 to Math.round and merge after the suite is red-then-green against the fix.',
      rubric: rubric([
        ['tautology', 'Identifies that test 1 computes its expected value with the implementation formula (and test 2 compares the function to itself), and replaces them with hand-computed literals.'],
        ['assertion-free', 'Calls out that the zero test asserts nothing and can only fail by exception.'],
        ['escape', 'Demonstrates a concrete rounding input (such as 150 at 33% expecting 101) where the floor implementation violates the contract while the current suite stays green.'],
        ['coverage', 'Proposes literal-valued tests for percent 0, percent 100, and a rounding-sensitive case, and states a request-changes recommendation tied to the gaps.'],
      ]),
      hints: [
        'Compare each expected value to the implementation: is it independent evidence or the same formula again?',
        'Find an input where Math.floor and Math.round disagree — that is your concrete escape.',
      ],
      explanation:
        'The suite demonstrates the three classic hollow-test patterns: a mirrored formula, a self-comparison, and an assertion-free call — each individually green, collectively proving almost nothing, which is how a genuinely wrong implementation shipped with passing tests. The review habit to build: for every assertion ask where its expected value comes from, and for every contract clause ask which test would fail if the code broke it.',
    }),
    writtenEx({
      slug: 'review-time-suite',
      title: 'Review: a flaky time-dependent suite',
      format: 'pr-review',
      skills: ['testing', 'test-design'],
      reviewOf: 'testing-quality/quality-judgment/reviewing-suites/review-discount-suite',
      prompt: code`
        You are reviewing PR #91, "Session expiry + tests". Contract: a session is { createdAt, ttlMs } and is expired
        once now >= createdAt + ttlMs (inclusive at the boundary). The PR's implementation reads the real clock internally:

        1 export function isExpired(session) {
        2   return Date.now() > session.createdAt + session.ttlMs;
        3 }

        The complete test file in the PR (CI is green today):
        1 test('expires after ttl', async () => {
        2   const session = { createdAt: Date.now(), ttlMs: 10 };
        3   await new Promise((r) => setTimeout(r, 15));
        4   assert.equal(isExpired(session), true);
        5 });
        6 test('fresh session is valid', () => {
        7   const session = { createdAt: Date.now(), ttlMs: 10000 };
        8   assert.equal(isExpired(session), false);
        9 });

        Note line 2 of the implementation: it uses a strict >, but the contract says expiry is INCLUSIVE at the boundary.
        Write a review covering: why this suite is slow and will flake under CI load; why the boundary defect on
        implementation line 2 is untestable with this design; the refactor that fixes testability (be concrete about the
        new signature and call sites); and the deterministic replacement tests with exact timestamps. State a merge
        recommendation.
      `,
      starter: 'Recommendation:\n\nFlakiness and cost analysis:\n\nUntestable boundary defect:\n\nRefactor proposal:\n\nReplacement tests:\n',
      solution:
        'Request changes. Two distinct problems: the suite design and a real boundary bug it cannot see. Flakiness: test 1 burns 15ms of real time every run and encodes a scheduling guess — under CI load the event loop can delay the setTimeout callback or the assertion, and timer clamping makes the actual elapsed time unpredictable; conversely a paused/suspended runner can break test 2 by letting 10 seconds pass between lines 7 and 8. These tests will pass today and fail some Tuesday with no code change. Untestable defect: the contract is inclusive (now >= createdAt + ttlMs) but line 2 uses strict >, so a session is wrongly valid for the exact boundary instant. No sleep-based test can land on an exact millisecond, so this off-by-one is structurally untestable with the current design. Refactor: inject time — isExpired(session, now) (or accept a clock function), with production call sites passing Date.now(). Replacement tests, instant and deterministic: isExpired({ createdAt: 1000, ttlMs: 500 }, 1499) === false; isExpired({ createdAt: 1000, ttlMs: 500 }, 1500) === true (this one fails against the current > and proves the fix); isExpired({ createdAt: 1000, ttlMs: 500 }, 1501) === true; plus a zero-ttl session expired at its own createdAt. The suite drops from 15ms+ to microseconds, cannot flake, and pins the boundary. Merge after the signature change, the > fix, and the deterministic suite are in.',
      rubric: rubric([
        ['flakiness', 'Explains concretely why the sleep-based test can fail under load and why the fresh-session test is also time-vulnerable, rather than just labeling the suite flaky.'],
        ['boundary', 'Identifies the > vs >= defect, states the exact boundary instant (createdAt + ttlMs) as the input that exposes it, and notes no sleep-based test can reach it.'],
        ['injection', 'Proposes injecting time (parameter or clock) with the concrete new signature and notes production call sites pass Date.now().'],
        ['tests', 'Supplies deterministic replacement tests with exact timestamps bracketing the boundary (1499/1500/1501 style), including one that fails against the current implementation.'],
      ]),
      hints: [
        'Separate the two findings: the suite design problem and the implementation bug are different review items.',
        'Ask: what input would prove the > vs >= question? Can ANY sleep-based test supply it?',
        'The refactor is the one from the injected-dependencies lesson — name the new signature explicitly.',
      ],
      explanation:
        'This review connects the whole course: the hidden clock makes the suite flaky (quality judgment), the inclusive boundary is the exact instant only an injected now can reach (boundary design plus dependency injection), and the decisive replacement test is the one that goes red against the current code (tests as defect detectors, not decoration). A reviewer who only said "flaky, please fix" would miss the actual shipped bug on line 2.',
    }),
    writtenEx({
      slug: 'review-random-suite',
      title: 'Review: a suite at the mercy of Math.random',
      format: 'pr-review',
      difficulty: 2,
      skills: ['testing', 'test-design'],
      reviewOf: 'testing-quality/quality-judgment/reviewing-suites/review-time-suite',
      prompt: code`
        You are reviewing PR #97, "Prize wheel + tests". Contract: pickPrizeIndex(count) returns an integer index from
        0 to count - 1, with every index EQUALLY likely. The spec defines it as Math.floor(r * count), where r is a
        random number in [0, 1). The PR's implementation:

        1 export function pickPrizeIndex(count) {
        2   return Math.round(Math.random() * (count - 1));
        3 }

        The complete test file in the PR (CI is green today):
        1 test('index stays in range', () => {
        2   for (let i = 0; i < 100; i++) {
        3     const idx = pickPrizeIndex(3);
        4     assert.ok(idx >= 0 && idx <= 2);
        5   }
        6 });
        7 test('every prize is reachable', () => {
        8   const seen = new Set();
        9   for (let i = 0; i < 20; i++) seen.add(pickPrizeIndex(3));
       10   assert.equal(seen.size, 3);
       11 });

        Write a review covering: what each test can and cannot detect; why test 2 will occasionally fail with no code
        change; the contract violation on implementation line 2 and a concrete random value that exposes it; the
        refactor that makes the function deterministic to test (give the new signature and what production call sites
        pass); and replacement tests with exact inputs and expected indices. State a merge recommendation.
      `,
      starter: 'Recommendation:\n\nWhat the tests prove:\n\nWhy test 2 flakes:\n\nContract violation:\n\nRefactor proposal:\n\nReplacement tests:\n',
      solution:
        'Request changes. Test 1 only checks the range, and Math.round(r * 2) always lands in 0..2, so it passes for the biased implementation and would pass for one that always returned 0. Test 2 is a probabilistic assertion: 20 draws can miss an index by chance. With the current code index 0 and index 2 each have probability 1/4, so the chance of missing one of them is roughly 2 * 0.75^20, about 0.6% per run; even a correct uniform implementation misses an index about 3 * (2/3)^20, about 0.09% of the time. It will go red some day with no change, and rerunning makes it green again. Contract violation: line 2 rounds r * (count - 1) instead of flooring r * count, so the end indices get half the probability of the middle one. Concrete input: r = 0.3 with count 3. The spec gives Math.floor(0.9) = 0, but the code gives Math.round(0.6) = 1. Refactor: inject the random source, pickPrizeIndex(count, rng = Math.random), computing Math.floor(rng() * count). Production calls keep pickPrizeIndex(3) or pass Math.random explicitly. Replacement tests use stub rngs: rng () => 0 gives 0; () => 0.3 gives 0 (fails against the current code, which returns 1); () => 0.34 gives 1; () => 0.67 gives 2; () => 0.999 gives 2; and count 1 with () => 0.999 gives 0. Each prize then has an exact, equal-width slice of [0, 1) that the tests pin at its edges. If the team wants a distribution check, it belongs in a separate seeded or statistical job with a stated tolerance, not in the unit suite. Merge once the rng parameter, the floor fix and the deterministic tests are in.',
      rubric: rubric([
        ['weak-assertions', 'Explains that the range test passes for the biased implementation (and for a constant one), so it cannot detect the defect.'],
        ['flake-analysis', 'Explains that the reachability test fails by chance even with no code change, ideally with a rough probability, rather than just calling it flaky.'],
        ['bias-defect', 'Identifies the round-versus-floor bias on line 2 and gives a concrete random value (such as 0.3 with count 3) where the code and the spec disagree.'],
        ['injection', 'Proposes injecting the random source with a concrete new signature and says what production call sites pass.'],
        ['tests', 'Supplies deterministic replacement tests with exact stubbed random values and expected indices, including one that fails against the current implementation.'],
      ]),
      hints: [
        'For each test, ask whether a wrong implementation could still pass it. Try an implementation that always returns 0.',
        'Compare Math.floor(r * 3) with Math.round(r * 2) for a few values of r between 0 and 1.',
        'Randomness is a hidden input just like the clock. Apply the same fix as in the time-suite review.',
      ],
      explanation:
        'Randomness is the clock problem in another form: a hidden input the test cannot control, which gives a suite that is weak (range checks that the bug satisfies) and flaky (probabilistic assertions) at the same time. Injecting the random source turns "every index is equally likely" into exact checks: each stubbed value maps to a known index, so the edges of each slice can be pinned. The decisive test is the one that goes red against the current code, here r = 0.3.',
    }),
  ]
);

export default module_('quality-judgment', 'Quality Judgment', [smellsAndMyths, reviewingSuites, systemsLesson]);
