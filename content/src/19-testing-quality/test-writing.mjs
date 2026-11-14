import { lesson, module_, quiz, code } from '../_lib.mjs';
import { suiteEx } from './_suite.mjs';

const ref = (lessonId, slug) => `testing-quality/test-writing/${lessonId}/${slug}`;

// ---------- Lesson: string-suites ----------

const stringSuites = lesson(
  'string-suites',
  'Testing string utilities',
  `
## The suite is the deliverable

These exercises flip the usual arrangement: you write the TEST FILE, and implementations are the test data. You get a contract (not the code) and write ordinary \`node:test\` tests that import the function. The grader runs your file against several correct implementations of the contract (every test must pass for each) and against several deliberately defective ones (at least one test must fail for each). This is mutation testing, the same check \`tools/mutate.mjs\` runs on BootForge's own tests.

That double requirement is what makes a suite strong. A suite that always fails rejects the bugs but also blocks working software; a suite that never asserts accepts everything. Neither can pass here.

### Worked example

Suppose the contract is \`repeatTwice(s)\` returns s concatenated with itself.

~~~js
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { repeatTwice } from './repeatTwice.js';

describe('repeatTwice', () => {
  it('doubles an ordinary string', () => assert.equal(repeatTwice('ab'), 'abab'));
  it('keeps the empty string empty', () => assert.equal(repeatTwice(''), ''));
  it('doubles a single character', () => assert.equal(repeatTwice('x'), 'xx'));
});
~~~

The first test anchors ordinary behavior, so a suite that always fails is caught at once by the correct implementation. The second probes the empty string, a class where sloppy implementations misbehave. The third uses the shortest nonempty input, where index arithmetic bugs surface. Each input was chosen because some PLAUSIBLE wrong implementation disagrees with the contract on it, and each test name says which behaviour broke when it goes red.

### Common mistakes

- Testing one input: a hardcoded \`return 'abab'\` would pass.
- Asserting properties so loose (result is a string, result is longer) that wrong outputs slip through.
- Testing the function's name, length, or source text — behavior is the only legitimate subject.
`,
  [
    quiz({
      slug: 'quiz-why-correct-candidates',
      title: 'Why run correct candidates at all?',
      prompt: 'The grader runs your suite against correct implementations as well as defective ones. What does the correct-implementation requirement prevent?',
      options: [
        'A suite slower than the two-second limit per test',
        'A suite that fails everything counting as strong',
        'A suite that imports the function under a different name',
        'A suite that uses describe blocks instead of plain test calls',
      ],
      answer: 1,
      skills: ['testing', 'test-design'],
      hints: ["Imagine a file whose only test is test('x', () => assert.fail())."],
      explanation:
        'Rejecting defective implementations is trivially achieved by failing everything, and accepting correct ones is trivially achieved by asserting nothing. Only the combination forces real discrimination: assertions tight enough to catch bugs, accurate enough to pass working code. One side without the other proves nothing.',
    }),
    suiteEx({
      slug: 'tw-capitalize',
      title: 'Write the capitalize suite',
      contract:
        "Candidate signature: capitalize(s). Returns s with its FIRST character uppercased and every other character UNCHANGED. capitalize('') returns ''. The input is always a string.",
      solution: code`
        import { describe, it } from 'node:test';
        import assert from 'node:assert/strict';
        import { capitalize } from './capitalize.js';

        describe('capitalize', () => {
          it('uppercases the first letter of a word', () => assert.equal(capitalize('hello'), 'Hello'));
          it('returns an empty string unchanged', () => assert.equal(capitalize(''), ''));
          it('handles a single character', () => assert.equal(capitalize('a'), 'A'));
          it('changes only the first word', () => assert.equal(capitalize('hello world'), 'Hello world'));
          it('leaves the rest of the string untouched', () => assert.equal(capitalize('hello World'), 'Hello World'));
          it('keeps an already capitalized string', () => assert.equal(capitalize('Already'), 'Already'));
        });
      `,
      candidates: [
        ['accepts the charAt implementation', "(s) => s.charAt(0).toUpperCase() + s.slice(1)", true],
        ['accepts the guarded index implementation', "(s) => (s ? s[0].toUpperCase() + s.slice(1) : '')", true],
        ['detects uppercasing the whole string', '(s) => s.toUpperCase()', false],
        ['detects lowercasing the rest', '(s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()', false],
        ['detects the do-nothing implementation', '(s) => s', false],
        ['detects title-casing every word', "(s) => s.split(' ').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')", false],
      ],
      hints: [
        'Anchor the happy path first: a plain lowercase word.',
        "An input with a SECOND word distinguishes first-char-only from title-case and from uppercase-everything.",
        "Include a mixed-case input like 'hello World' — the rest must stay unchanged, not be lowercased.",
      ],
      explanation:
        "Each input targets a specific plausible bug: 'hello' catches the no-op, 'hello world' catches title-casing and whole-string uppercasing, 'hello World' catches implementations that normalize the tail, and '' guards the empty class. Six assertions, each one load-bearing — remove any one and some defective candidate squeaks through.",
    }),
    suiteEx({
      slug: 'tw-truncate',
      reviewOf: 'testing-quality/test-writing/string-suites/tw-slugify',
      title: 'Write the truncate suite',
      contract:
        "Candidate signature: truncate(s, max) with max >= 1. When s.length <= max, returns s unchanged. Otherwise returns the first max - 1 characters of s followed by the single character '…' (U+2026), so the result length is exactly max.",
      solution: code`
        import { describe, it } from 'node:test';
        import assert from 'node:assert/strict';
        import { truncate } from './truncate.js';

        describe('truncate', () => {
          it('returns a short string unchanged', () => assert.equal(truncate('ab', 5), 'ab'));
          it('keeps a string of exactly max characters', () => assert.equal(truncate('abcd', 4), 'abcd'));
          it('cuts to max - 1 characters plus an ellipsis', () => {
            const result = truncate('abcdef', 4);
            assert.equal(result, 'abc…');
            assert.equal(result.length, 4);
          });
          it('returns an empty string unchanged', () => assert.equal(truncate('', 3), ''));
        });
      `,
      candidates: [
        ['accepts the slice implementation', "(s, max) => (s.length <= max ? s : s.slice(0, max - 1) + '…')", true],
        ['accepts the substring implementation', "(s, max) => (s.length > max ? s.substring(0, max - 1) + '…' : s)", true],
        ['detects keeping max chars before the ellipsis', "(s, max) => (s.length <= max ? s : s.slice(0, max) + '…')", false],
        ['detects truncating at exactly max length', "(s, max) => (s.length < max ? s : s.slice(0, max - 1) + '…')", false],
        ['detects dropping the ellipsis', '(s, max) => s.slice(0, max)', false],
        ['detects appending the ellipsis unconditionally', "(s, max) => s.slice(0, max - 1) + '…'", false],
      ],
      hints: [
        'The boundary s.length === max is the heart of this contract — test it with a literal expected value.',
        'Assert the exact truncated string AND its length; the off-by-one candidate produces length max + 1.',
        'A short string must come back untouched — that catches the unconditional-append bug.',
      ],
      explanation:
        "This is boundary design applied to a suite: 'abcd' with max 4 sits exactly on the length boundary, where the < vs <= confusion lives, and the explicit .length assertion makes the keep-max-chars bug fail even for someone skimming the ellipsis. The unchanged short string and the empty string cover the classes where truncation must NOT happen.",
    }),
    suiteEx({
      slug: 'tw-slugify',
      title: 'Challenge: write the slugify suite',
      difficulty: 3,
      contract:
        "Candidate signature: slugify(s). Lowercases s, replaces every maximal run of characters that are not a-z or 0-9 with a single '-', then strips leading and trailing '-'. Examples: ' Hello,  World! ' → 'hello-world', 'JS 101' → 'js-101', '' → ''.",
      solution: code`
        import { describe, it } from 'node:test';
        import assert from 'node:assert/strict';
        import { slugify } from './slugify.js';

        describe('slugify', () => {
          it('keeps a plain lowercase word', () => assert.equal(slugify('hi'), 'hi'));
          it('lowercases and hyphenates', () => assert.equal(slugify('JS 101'), 'js-101'));
          it('collapses a run of separators into one hyphen', () => assert.equal(slugify('a & b'), 'a-b'));
          it('strips leading and trailing separators', () => assert.equal(slugify(' Hello,  World! '), 'hello-world'));
          it('returns an empty string for empty input', () => assert.equal(slugify(''), ''));
          it('keeps hyphens that are already in place', () => assert.equal(slugify('already-fine'), 'already-fine'));
        });
      `,
      candidates: [
        ['accepts the replace implementation', "(s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')", true],
        ['accepts the split/filter implementation', "(s) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).join('-')", true],
        ['detects one hyphen per character instead of per run', "(s) => s.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/^-+|-+$/g, '')", false],
        ['detects a slug that keeps uppercase letters', "(s) => s.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '')", false],
        ['detects leading/trailing hyphens surviving', "(s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-')", false],
        ['detects separators being deleted instead of hyphenated', "(s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '')", false],
      ],
      hints: [
        "An input with TWO adjacent separator characters ('a & b' has space-ampersand-space) separates run-collapsing from per-character replacement.",
        'Leading and trailing junk (spaces, punctuation) catches the missing strip step.',
        'An uppercase input verifies the lowercase step actually happened.',
      ],
      explanation:
        "slugify chains four small transformations, and each candidate omits exactly one — so the suite needs one input per transformation: 'JS 101' for lowercasing, 'a & b' for run collapsing (the ampersand flanked by spaces makes a 3-character run), the padded ' Hello,  World! ' for edge stripping, and the deletion candidate turns 'a & b' into 'ab'. Passing 'already-fine' unchanged confirms hyphens that belong are kept.",
    }),
  ]
);

// ---------- Lesson: array-suites ----------

const arraySuites = lesson(
  'array-suites',
  'Testing array utilities',
  `
## Order, identity, and mutation

Array contracts have three dimensions that string contracts do not. First, ORDER: does the function preserve input order, or impose its own? \`deepStrictEqual\` compares arrays positionally, so a single assertion pins the order down — provided your input is NOT already sorted, or you cannot tell. Second, IDENTITY: "returns a new array" is testable with \`assert.notStrictEqual(result, input)\`. Third, MUTATION: snapshot the input before the call, and compare after.

### Worked example

~~~js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unique } from './unique.js';

test('unique keeps first occurrences in order and leaves the input alone', () => {
  const input = ['b', 'a', 'b'];
  const snapshot = [...input];               // arrange, and record the input
  const result = unique(input);              // act once
  assert.deepStrictEqual(result, ['b', 'a']); // value AND order
  assert.notStrictEqual(result, input);      // a new array, not the input
  assert.deepStrictEqual(input, snapshot);   // input untouched
});
~~~

The fixture starts with 'b' deliberately: the expected output ['b', 'a'] differs from its sorted form ['a', 'b'], so an implementation that sorts its result gets caught by the very same assertion that checks the values. (\`Object.freeze(input)\` is a stricter alternative: an in-place change then throws a TypeError inside the call.) The snapshot is taken BEFORE the act — copying afterwards would happily snapshot the damage and compare it to itself.

### Common mistakes

- Sorted fixtures: unique([1, 2, 3]) cannot detect a sorting candidate; unique([2, 1, 2]) can.
- Asserting only result.length — a wrong-but-right-sized answer passes.
- Snapshotting with a reference (const snap = input) instead of a copy ([...input]), which makes the mutation check vacuous.
`,
  [
    quiz({
      slug: 'quiz-detect-mutation',
      title: 'Catching a mutating sort',
      prompt: 'Which test design detects that a "sortedCopy" function secretly mutates its input array?',
      options: [
        'Assert that the result is in ascending order and has the same length as the input',
        'Copy the input before the call, then compare the input with the copy',
        'Call the function twice on the same array and assert both results are equal',
        'Assert that the result is a new array with assert.notStrictEqual(result, input)',
      ],
      answer: 1,
      skills: ['testing', 'test-design'],
      hints: ['You need a record of what the input looked like before the act.'],
      explanation:
        'Mutation can only be observed against a record of the prior state, so the snapshot must be taken before the call and compared after. The other checks all pass for a mutating implementation: the result is sorted and right-sized, a second call on the now-sorted input returns the same answer, and `items.sort(); return [...items]` returns a new array while still sorting the caller\'s array in place.',
    }),
    suiteEx({
      slug: 'tw-unique',
      reviewOf: 'testing-quality/test-writing/array-suites/tw-chunk',
      skills: ['testing', 'test-design', 'immutability'],
      title: 'Write the unique suite',
      contract:
        'Candidate signature: unique(items). Returns a NEW array with duplicates removed, keeping the FIRST occurrence of each value, in original order. Never mutates items, and returns a new array even when items already has no duplicates.',
      solution: code`
        import { describe, it } from 'node:test';
        import assert from 'node:assert/strict';
        import { unique } from './unique.js';

        describe('unique', () => {
          it('keeps the first occurrence of each value, in order', () => {
            assert.deepStrictEqual(unique(['b', 'a', 'b', 'c', 'a']), ['b', 'a', 'c']);
          });
          it('does not change the input', () => {
            const input = ['b', 'a', 'b', 'c', 'a'];
            const snapshot = [...input];
            unique(input);
            assert.deepStrictEqual(input, snapshot);
          });
          it('returns a new array even without duplicates', () => {
            const clean = ['x', 'y'];
            const result = unique(clean);
            assert.deepStrictEqual(result, ['x', 'y']);
            assert.notStrictEqual(result, clean);
          });
          it('returns [] for an empty array', () => assert.deepStrictEqual(unique([]), []));
        });
      `,
      candidates: [
        ['accepts the Set implementation', '(items) => [...new Set(items)]', true],
        ['accepts the indexOf filter implementation', '(items) => items.filter((v, i) => items.indexOf(v) === i)', true],
        ['detects keeping the LAST occurrence instead of the first', '(items) => items.filter((v, i) => items.lastIndexOf(v) === i)', false],
        ['detects sorting the result', '(items) => [...new Set(items)].sort()', false],
        ['detects returning the input array when it has no duplicates', '(items) => (new Set(items).size === items.length ? items : [...new Set(items)])', false],
        ['detects in-place duplicate removal', '(items) => { for (let i = items.length - 1; i > 0; i--) { if (items.indexOf(items[i]) !== i) items.splice(i, 1); } return items; }', false],
      ],
      hints: [
        "Choose a fixture whose correct answer is NOT alphabetical — ['b', 'a', 'b', 'c', 'a'] works; ['a', 'b', 'a'] barely does.",
        'first-occurrence vs last-occurrence only differ when a value repeats across other values — the fixture must interleave duplicates.',
        'The returns-input bug only shows on duplicate-FREE input: check notStrictEqual there.',
      ],
      explanation:
        "The interleaved fixture ['b', 'a', 'b', 'c', 'a'] makes first-keep (['b', 'a', 'c']) and last-keep (['b', 'c', 'a']) produce different answers AND differs from sorted order, so one deepStrictEqual catches two candidates. The identity check runs on clean input because that is the only class where the lazy returns-input shortcut activates, and the snapshot comparison catches the splicing candidate which otherwise returns the right values.",
    }),
    suiteEx({
      slug: 'tw-sorted-numbers',
      title: 'Write the numeric sort suite',
      contract:
        'Candidate signature: sortedNumbers(items). Returns a NEW array of the numbers sorted in ascending numeric order. Never mutates items. Must handle negative numbers and multi-digit numbers correctly.',
      solution: code`
        import { describe, it } from 'node:test';
        import assert from 'node:assert/strict';
        import { sortedNumbers } from './sortedNumbers.js';

        describe('sortedNumbers', () => {
          it('sorts numerically, negatives and multi-digit numbers included', () => {
            assert.deepStrictEqual(sortedNumbers([10, 2, -5, 1]), [-5, 1, 2, 10]);
          });
          it('returns a new array and leaves the input in its order', () => {
            const input = [10, 2, -5, 1];
            const result = sortedNumbers(input);
            assert.notStrictEqual(result, input);
            assert.deepStrictEqual(input, [10, 2, -5, 1]);
          });
          it('returns [] for an empty array', () => assert.deepStrictEqual(sortedNumbers([]), []));
        });
      `,
      candidates: [
        ['accepts the spread-and-compare implementation', '(items) => [...items].sort((a, b) => a - b)', true],
        ['accepts the slice-then-sort implementation', '(items) => { const copy = items.slice(); copy.sort((a, b) => a - b); return copy; }', true],
        ['detects the default lexicographic sort', '(items) => [...items].sort()', false],
        ['detects sorting the input in place', '(items) => items.sort((a, b) => a - b)', false],
        ['detects descending order', '(items) => [...items].sort((a, b) => b - a)', false],
      ],
      hints: [
        'Include a number with more digits than another (10 vs 2): the default sort compares strings and puts 10 first.',
        'The in-place candidate returns a CORRECTLY sorted array — only the identity and snapshot checks catch it.',
      ],
      explanation:
        "The fixture is engineered so every candidate separates: 10 vs 2 defeats lexicographic sorting ('10' < '2' as strings), a negative defeats naive assumptions, and the in-place candidate returns a perfectly sorted result that only assert.notStrictEqual and the snapshot comparison can distinguish from the contract. Sorting is the canonical example of a function whose VALUE can be right while its BEHAVIOR is wrong.",
    }),
    suiteEx({
      slug: 'tw-chunk',
      title: 'Challenge: write the chunk suite',
      difficulty: 3,
      contract:
        'Candidate signature: chunk(items, size) with size >= 1. Splits items into consecutive subarrays of length size, in order; the final chunk may be shorter. chunk([], size) returns []. Never mutates items.',
      solution: code`
        import { describe, it } from 'node:test';
        import assert from 'node:assert/strict';
        import { chunk } from './chunk.js';

        describe('chunk', () => {
          it('keeps a shorter final chunk', () => {
            const input = Object.freeze([1, 2, 3, 4, 5]);
            assert.deepStrictEqual(chunk(input, 2), [[1, 2], [3, 4], [5]]);
          });
          it('splits an exact multiple evenly', () => assert.deepStrictEqual(chunk([1, 2, 3, 4], 2), [[1, 2], [3, 4]]));
          it('returns [] for an empty array', () => assert.deepStrictEqual(chunk([], 3), []));
          it('returns one chunk when size exceeds the length', () => assert.deepStrictEqual(chunk([1, 2], 5), [[1, 2]]));
          it('makes singleton chunks for size 1', () => assert.deepStrictEqual(chunk([7], 1), [[7]]));
        });
      `,
      candidates: [
        ['accepts the slice-loop implementation', '(items, size) => { const out = []; for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size)); return out; }', true],
        ['accepts the reduce implementation', '(items, size) => items.reduce((out, v, i) => { if (i % size === 0) out.push([]); out[out.length - 1].push(v); return out; }, [])', true],
        ['detects dropping the partial final chunk', '(items, size) => { const out = []; for (let i = 0; i + size <= items.length; i += size) out.push(items.slice(i, i + size)); return out; }', false],
        ['detects oversized chunks', '(items, size) => { const out = []; for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size + 1)); return out; }', false],
        ['detects ignoring size and wrapping everything once', '(items, size) => [items.slice()]', false],
        ['detects skipping the first element', '(items, size) => { const out = []; for (let i = 1; i < items.length; i += size) out.push(items.slice(i, i + size)); return out; }', false],
      ],
      hints: [
        'An ODD-length input with size 2 produces a partial final chunk — the case the drop-partial bug erases.',
        'An exact-multiple input (4 items, size 2) covers the other boundary.',
        'size larger than the array, and the empty array, are two more classes with one-line answers.',
      ],
      explanation:
        'chunk has a two-dimensional input space (length x size) and the suite samples each boundary of it: partial final chunk (5/2), exact multiple (4/2), size exceeding length (2/5), singleton chunks (1/1), and empty input. The wrap-everything candidate even fails the empty case — [[]] is not [] — showing how cheap the empty-class assertion is relative to what it catches.',
    }),
  ]
);

// ---------- Lesson: validator-suites ----------

const validatorSuites = lesson(
  'validator-suites',
  'Testing validators',
  `
## Test both verdicts

A validator has two jobs: accept the good and reject the bad. Suites routinely cover only acceptance — and then \`(x) => true\` passes every test. For each rule in the contract, assert one input that violates ONLY that rule, and make sure at least one valid input passes. The rejection cases are where the discrimination lives.

### Worked example

Contract: a PIN is a string of exactly 4 digits.

~~~js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPin } from './isPin.js';

const cases = [
  ['accepts a valid PIN', '0412', true],
  ['rejects 3 digits (length rule only)', '041', false],
  ['rejects 5 digits (length rule only)', '04123', false],
  ['rejects a letter (charset rule only)', '04a2', false],
  ['rejects the empty string', '', false],
];
for (const [name, input, expected] of cases) {
  test(name, () => assert.equal(isPin(input), expected));
}
~~~

This is a **table-driven** suite: one named row per case, one \`test()\` per row, so the runner reports exactly which row failed. Each rejection input violates exactly one rule, so an implementation missing that one check fails exactly that one row — failures point straight at the missing rule. If an input violated two rules at once (say 'a'), an implementation missing the length check would still reject it for the charset, and the gap would slip through.

For validators returning structured verdicts like { valid, reason }, assert with deepStrictEqual so the reason is checked too: callers branch on it.

### Common mistakes

- Only acceptance cases (or only rejection cases — then (x) => false passes).
- Rejection inputs that violate several rules at once, masking missing checks.
- Forgetting boundary lengths: for "3 to 16 characters", test 2, 3, 16, and 17.
`,
  [
    quiz({
      slug: 'quiz-both-verdicts',
      title: 'The validator that cannot fail',
      prompt: 'A suite for isValidEmail only asserts that several valid addresses return true. Which broken implementation passes the whole suite?',
      options: [
        '(s) => false',
        '(s) => true',
        '(s) => s.length',
        'None — valid addresses are enough',
      ],
      answer: 1,
      skills: ['testing', 'test-design'],
      hints: ['Every assertion expects true. Which implementation always delivers that?'],
      explanation:
        'With only acceptance cases, the constant-true function satisfies every assertion while validating nothing. Each rule of the contract needs an input that violates it and an assertion expecting false. Symmetrically, a rejection-only suite is passed by the constant-false function — both verdicts need coverage.',
    }),
    suiteEx({
      slug: 'tw-username',
      title: 'Write the username suite',
      contract:
        'Candidate signature: isValidUsername(s). Returns true exactly when s is 3 to 16 characters long (inclusive) and every character is a lowercase letter a-z, a digit 0-9, or an underscore. Returns false otherwise. Input is always a string.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { isValidUsername } from './isValidUsername.js';

        const cases = [
          ['accepts the 3-character minimum', 'abc', true],
          ['rejects 2 characters', 'ab', false],
          ['accepts the 16-character maximum', 'a'.repeat(16), true],
          ['rejects 17 characters', 'a'.repeat(17), false],
          ['accepts digits and underscores', 'user_42', true],
          ['rejects an uppercase letter', 'User42', false],
          ['rejects a space inside a valid run', 'user 42', false],
          ['rejects the empty string', '', false],
        ];
        for (const [name, input, expected] of cases) {
          test(name, () => assert.equal(isValidUsername(input), expected));
        }
      `,
      candidates: [
        ['accepts the anchored regex implementation', '(s) => /^[a-z0-9_]{3,16}$/.test(s)', true],
        ["accepts the manual loop implementation", "(s) => s.length >= 3 && s.length <= 16 && [...s].every((ch) => (ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9') || ch === '_')", true],
        ['detects a regex without anchors', '(s) => /[a-z0-9_]{3,16}/.test(s)', false],
        ['detects a minimum length of 4', '(s) => /^[a-z0-9_]{4,16}$/.test(s)', false],
        ['detects a missing maximum length', '(s) => /^[a-z0-9_]{3,}$/.test(s)', false],
        ['detects case-insensitive matching', '(s) => /^[a-z0-9_]{3,16}$/i.test(s)', false],
      ],
      hints: [
        "Probe all four length boundaries: 2, 3, 16, and 17 characters ('a'.repeat(n) builds them cleanly).",
        "The unanchored regex accepts any string CONTAINING a valid run — 'user 42' exposes it.",
        'An uppercase letter is the one-rule violation that catches the /i flag.',
      ],
      explanation:
        "The length boundaries 2/3/16/17 pin both ends of the range against off-by-one quantifiers, and each remaining rejection violates a single rule: 'User42' is only a case violation, 'user 42' only a charset violation. The unanchored candidate is the subtlest — it returns true for 'user 42' because the substring 'user' matches, which is why anchor bugs are a classic validator escape.",
    }),
    suiteEx({
      slug: 'tw-password-policy',
      reviewOf: 'testing-quality/test-writing/validator-suites/tw-validate-age',
      title: 'Write the password policy suite',
      contract:
        'Candidate signature: meetsPolicy(s). Returns true exactly when s is at least 10 characters long, contains at least one digit (0-9), and contains at least one letter (a-z or A-Z). Returns false otherwise. Input is always a string.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { meetsPolicy } from './meetsPolicy.js';

        const cases = [
          ['accepts exactly 10 characters with a digit and a letter', 'abcdefghi1', true],
          ['rejects 9 characters', 'abcdefgh1', false],
          ['rejects letters without a digit', 'abcdefghij', false],
          ['rejects digits without a letter', '1234567890', false],
          ['allows spaces, which the policy does not forbid', 'pass word 1', true],
          ['rejects the empty string', '', false],
        ];
        for (const [name, input, expected] of cases) {
          test(name, () => assert.equal(meetsPolicy(input), expected));
        }
      `,
      candidates: [
        ['accepts the regex-pair implementation', '(s) => s.length >= 10 && /[0-9]/.test(s) && /[a-zA-Z]/.test(s)', true],
        ['accepts the scanning implementation', "(s) => { let digit = false, letter = false; for (const ch of s) { if (ch >= '0' && ch <= '9') digit = true; else if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z')) letter = true; } return s.length >= 10 && digit && letter; }", true],
        ['detects requiring MORE than 10 characters', '(s) => s.length > 10 && /[0-9]/.test(s) && /[a-zA-Z]/.test(s)', false],
        ['detects a missing digit requirement', '(s) => s.length >= 10 && /[a-zA-Z]/.test(s)', false],
        ['detects a missing letter requirement', '(s) => s.length >= 10 && /[0-9]/.test(s)', false],
        ['detects length-only checking', '(s) => s.length >= 10', false],
      ],
      hints: [
        'A valid password of EXACTLY 10 characters is the boundary that catches > vs >=.',
        'One input with letters but no digit, and one with digits but no letter — each violates exactly one rule.',
      ],
      explanation:
        "The exactly-10 valid password does double duty: it anchors acceptance and defeats the strict-inequality candidate in one assertion. 'abcdefghij' (letters only) and '1234567890' (digits only) each isolate one missing requirement, and the length-only candidate fails both. Note what is NOT asserted: nothing in the contract forbids spaces, so 'pass word 1' must pass — suites must not invent rules the contract does not state.",
    }),
    suiteEx({
      slug: 'tw-validate-age',
      skills: ['testing', 'test-design', 'crud-validation'],
      title: 'Challenge: write the structured age-validator suite',
      difficulty: 3,
      reviewOf: ref('validator-suites', 'tw-username'),
      contract:
        "Candidate signature: validateAge(value). Returns a verdict object, checking rules in this order: if value is not a finite number (wrong type, NaN, or infinite) return { valid: false, reason: 'not-a-number' }; else if it is not an integer return { valid: false, reason: 'not-an-integer' }; else if it is below 0 return { valid: false, reason: 'negative' }; else if it is above 130 return { valid: false, reason: 'too-large' }; otherwise return { valid: true }.",
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { validateAge } from './validateAge.js';

        const ok = { valid: true };
        const no = (reason) => ({ valid: false, reason });
        const cases = [
          ['an ordinary age', 30, ok],
          ['0 is the lowest valid age', 0, ok],
          ['130 is the highest valid age', 130, ok],
          ['131 is too large', 131, no('too-large')],
          ['-1 is negative', -1, no('negative')],
          ['3.5 is not an integer', 3.5, no('not-an-integer')],
          ['a numeric string is not a number', '42', no('not-a-number')],
          ['NaN is not a number', NaN, no('not-a-number')],
        ];
        for (const [name, input, expected] of cases) {
          test(name, () => assert.deepStrictEqual(validateAge(input), expected));
        }
      `,
      candidates: [
        ['accepts the if-chain implementation', "(v) => { if (typeof v !== 'number' || !Number.isFinite(v)) return { valid: false, reason: 'not-a-number' }; if (!Number.isInteger(v)) return { valid: false, reason: 'not-an-integer' }; if (v < 0) return { valid: false, reason: 'negative' }; if (v > 130) return { valid: false, reason: 'too-large' }; return { valid: true }; }", true],
        ['accepts the ternary implementation', "(v) => { if (typeof v !== 'number' || Number.isNaN(v) || v === Infinity || v === -Infinity) return { valid: false, reason: 'not-a-number' }; if (Math.trunc(v) !== v) return { valid: false, reason: 'not-an-integer' }; return v < 0 ? { valid: false, reason: 'negative' } : v > 130 ? { valid: false, reason: 'too-large' } : { valid: true }; }", true],
        ['detects coercing numeric strings', "(v) => { const n = Number(v); if (Number.isNaN(n)) return { valid: false, reason: 'not-a-number' }; if (!Number.isInteger(n)) return { valid: false, reason: 'not-an-integer' }; if (n < 0) return { valid: false, reason: 'negative' }; if (n > 130) return { valid: false, reason: 'too-large' }; return { valid: true }; }", false],
        ['detects rejecting exactly 130', "(v) => { if (typeof v !== 'number' || !Number.isFinite(v)) return { valid: false, reason: 'not-a-number' }; if (!Number.isInteger(v)) return { valid: false, reason: 'not-an-integer' }; if (v < 0) return { valid: false, reason: 'negative' }; if (v >= 130) return { valid: false, reason: 'too-large' }; return { valid: true }; }", false],
        ['detects treating 0 as negative', "(v) => { if (typeof v !== 'number' || !Number.isFinite(v)) return { valid: false, reason: 'not-a-number' }; if (!Number.isInteger(v)) return { valid: false, reason: 'not-an-integer' }; if (v <= 0) return { valid: false, reason: 'negative' }; if (v > 130) return { valid: false, reason: 'too-large' }; return { valid: true }; }", false],
        ['detects a missing integer check', "(v) => { if (typeof v !== 'number' || !Number.isFinite(v)) return { valid: false, reason: 'not-a-number' }; if (v < 0) return { valid: false, reason: 'negative' }; if (v > 130) return { valid: false, reason: 'too-large' }; return { valid: true }; }", false],
      ],
      hints: [
        'deepStrictEqual on the whole verdict object checks valid AND reason in one assertion.',
        "The string '42' is the decisive type case — a coercing implementation says it is valid.",
        'Boundaries again: 0 and 130 must be valid, -1 and 131 must carry the right reasons.',
      ],
      explanation:
        'Structured verdicts raise the bar: asserting the full object catches a candidate that rejects correctly but blames the wrong rule. Every rejection input violates exactly one rule, so each defective candidate fails on precisely the input probing its missing or distorted check — the numeric string for coercion, 130 for the boundary, 0 for the sign confusion, 3.5 for the skipped integer test.',
    }),
  ]
);

// ---------- Lesson: cart-suites ----------

const cartSuites = lesson(
  'cart-suites',
  'Testing a cart calculator',
  `
## Money, rounding, and composite results

Cart logic concentrates three testing problems. MONEY: amounts live in integer cents precisely because floating-point dollars drift (0.1 + 0.2 !== 0.3); suites must assert exact integers. ROUNDING: a percentage discount of an odd amount lands between cents, and Math.round vs Math.floor is a real observable difference — your suite needs an input where they disagree, like 33% off 150 cents (100.5 rounds to 101, floors to 100). COMPOSITE RESULTS: a receipt bundles per-line values and a total; assert the whole structure with deepStrictEqual so the pieces cannot silently disagree.

### Worked example

~~~js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cartTotal } from './cartTotal.js';

test('multiplies price by quantity', () => {
  assert.equal(cartTotal([{ name: 'pen', priceCents: 150, qty: 2 }]), 300);
});
test('an empty cart totals 0', () => assert.equal(cartTotal([]), 0));
~~~

The single-item cart with qty 2 is the smallest input proving multiplication happens — an implementation summing only prices returns 150, not 300. The empty cart pins the identity element: implementations that reduce without an initial value throw on it, and ones initialized wrong return NaN or undefined. Two assertions, two classes, two real bug families.

Hand-compute every expected value. If the suite computes 150 * 2 the same way the implementation does, a shared misunderstanding passes both.

### Common mistakes

- Expected values derived from the implementation formula instead of computed by hand.
- Every fixture with qty 1, so price-only summation is indistinguishable from the contract.
- No rounding-sensitive case, letting floor/round confusion ship.
`,
  [
    quiz({
      slug: 'quiz-integer-cents',
      title: 'Why integer cents?',
      prompt: 'Why do money-handling functions (and their tests) prefer integer cents over floating-point dollars?',
      options: [
        'Integer arithmetic is faster, and test suites over large carts finish sooner',
        'Most decimal fractions have no exact binary form, so dollar sums drift',
        'JSON cannot serialize decimal numbers, so API responses would lose the cents',
        'Intl.NumberFormat only formats integers, so dollars could not be displayed',
      ],
      answer: 1,
      skills: ['testing'],
      hints: ['Evaluate 0.1 + 0.2 === 0.3 in your head — then in a REPL.'],
      explanation:
        'Decimal fractions like 0.1 have no exact binary representation, so arithmetic accumulates tiny errors: 0.1 + 0.2 is 0.30000000000000004 and strict equality fails. Integer cents make every amount and sum exact, which is what lets a test assert equality instead of some fuzzy tolerance.',
    }),
    suiteEx({
      slug: 'tw-cart-total',
      title: 'Write the cart total suite',
      contract:
        'Candidate signature: cartTotal(items) where each item is { priceCents, qty }. Returns the sum of priceCents * qty over all items. An empty cart totals 0.',
      solution: code`
        import { describe, it } from 'node:test';
        import assert from 'node:assert/strict';
        import { cartTotal } from './cartTotal.js';

        describe('cartTotal', () => {
          it('totals an empty cart as 0', () => assert.equal(cartTotal([]), 0));
          it('multiplies price by quantity', () => assert.equal(cartTotal([{ priceCents: 500, qty: 2 }]), 1000));
          it('sums every line, the first included', () => {
            assert.equal(cartTotal([{ priceCents: 199, qty: 1 }, { priceCents: 250, qty: 3 }]), 949);
          });
        });
      `,
      candidates: [
        ['accepts the reduce implementation', '(items) => items.reduce((sum, it) => sum + it.priceCents * it.qty, 0)', true],
        ['accepts the loop implementation', '(items) => { let sum = 0; for (const it of items) sum += it.priceCents * it.qty; return sum; }', true],
        ['detects ignoring quantity', '(items) => items.reduce((sum, it) => sum + it.priceCents, 0)', false],
        ['detects skipping the first item', '(items) => items.slice(1).reduce((sum, it) => sum + it.priceCents * it.qty, 0)', false],
        ['detects adding qty instead of multiplying', '(items) => items.reduce((sum, it) => sum + it.priceCents + it.qty, 0)', false],
      ],
      hints: [
        'A single item with qty 2 distinguishes multiplying from price-only summing — and from skip-the-first.',
        'Hand-compute the two-item total: 199 + 750 = 949. Do not let the formula compute it for you.',
      ],
      explanation:
        'The {500, qty: 2} fixture catches three candidates at once: price-only gives 500, skip-first gives 0, add-qty gives 502 — none is 1000. The two-item cart then proves summation across items with a hand-computed 949. Every expected value is a literal, so no shared formula bug can satisfy both suite and implementation.',
    }),
    suiteEx({
      slug: 'tw-apply-discount',
      reviewOf: 'testing-quality/test-writing/cart-suites/tw-receipt',
      title: 'Write the discount suite',
      contract:
        'Candidate signature: applyDiscount(totalCents, percent) with percent an integer 0-100. Returns Math.round(totalCents * (100 - percent) / 100) — the discounted total in cents, rounded half-up to the nearest cent. percent 0 returns the total unchanged; percent 100 returns 0.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { applyDiscount } from './applyDiscount.js';

        const cases = [
          ['0% keeps the total', 1000, 0, 1000],
          ['100% makes it free', 1000, 100, 0],
          ['10% off 1000 cents', 1000, 10, 900],
          ['rounds half a cent up (100.5 → 101)', 150, 33, 101],
          ['rounds 949.05 down to 949', 999, 5, 949],
        ];
        for (const [name, total, percent, expected] of cases) {
          test(name, () => assert.equal(applyDiscount(total, percent), expected));
        }
      `,
      candidates: [
        ['accepts the direct formula', '(t, p) => Math.round((t * (100 - p)) / 100)', true],
        ['accepts the keep-fraction variant', '(t, p) => { const keep = 100 - p; return Math.round((t * keep) / 100); }', true],
        ['detects flooring instead of rounding', '(t, p) => Math.floor((t * (100 - p)) / 100)', false],
        ['detects subtracting percent as cents', '(t, p) => t - p', false],
        ['detects treating percent as a multiplier', '(t, p) => Math.round(t * (1 - p))', false],
        ['detects returning the discount instead of the discounted total', '(t, p) => Math.round((t * p) / 100)', false],
      ],
      hints: [
        'The boundaries percent 0 and percent 100 each kill a different candidate family.',
        'You need an input where round and floor disagree: 33% off 150 cents leaves 100.5.',
      ],
      explanation:
        'Percent 0 catches the returns-the-discount candidate (which gives 0) and percent 100 catches subtract-as-cents (which gives 900 instead of 0). The 150/33 case is the rounding probe: 100.5 rounds to 101 but floors to 100, an off-by-one cent that is invisible at every percent where the division comes out even. Rounding rules are contract, and only a half-cent input tests them.',
    }),
    suiteEx({
      slug: 'tw-receipt',
      title: 'Challenge: write the receipt suite',
      difficulty: 3,
      reviewOf: ref('cart-suites', 'tw-cart-total'),
      contract:
        'Candidate signature: receipt(items) where each item is { name, priceCents, qty }. Returns { lines, totalCents }: lines holds { name, lineTotal } per item in INPUT ORDER with lineTotal = priceCents * qty, and totalCents is the sum of the line totals. An empty cart returns { lines: [], totalCents: 0 }. Must not mutate items or the item objects.',
      solution: code`
        import { describe, it, beforeEach } from 'node:test';
        import assert from 'node:assert/strict';
        import { receipt } from './receipt.js';

        describe('receipt', () => {
          let items;
          beforeEach(() => {
            items = [
              { name: 'pen', priceCents: 150, qty: 2 },
              { name: 'book', priceCents: 900, qty: 1 },
              { name: 'apple', priceCents: 50, qty: 3 },
            ];
          });
          it('lists lines in input order with their totals', () => {
            assert.deepStrictEqual(receipt(items), {
              lines: [
                { name: 'pen', lineTotal: 300 },
                { name: 'book', lineTotal: 900 },
                { name: 'apple', lineTotal: 150 },
              ],
              totalCents: 1350,
            });
          });
          it('leaves the item objects untouched', () => {
            const snapshot = structuredClone(items);
            receipt(items);
            assert.deepStrictEqual(items, snapshot);
          });
          it('handles an empty cart', () => assert.deepStrictEqual(receipt([]), { lines: [], totalCents: 0 }));
          it('totals a single line', () => {
            assert.deepStrictEqual(receipt([{ name: 'pen', priceCents: 150, qty: 2 }]), { lines: [{ name: 'pen', lineTotal: 300 }], totalCents: 300 });
          });
        });
      `,
      candidates: [
        ['accepts the map-plus-reduce implementation', "(items) => { const lines = items.map((it) => ({ name: it.name, lineTotal: it.priceCents * it.qty })); return { lines, totalCents: lines.reduce((s, l) => s + l.lineTotal, 0) }; }", true],
        ['accepts the single-loop implementation', "(items) => { const lines = []; let total = 0; for (const it of items) { const lineTotal = it.priceCents * it.qty; lines.push({ name: it.name, lineTotal }); total += lineTotal; } return { lines, totalCents: total }; }", true],
        ['detects sorting lines by name', "(items) => { const lines = items.map((it) => ({ name: it.name, lineTotal: it.priceCents * it.qty })).sort((a, b) => (a.name < b.name ? -1 : 1)); return { lines, totalCents: lines.reduce((s, l) => s + l.lineTotal, 0) }; }", false],
        ['detects line totals that ignore quantity', "(items) => { const lines = items.map((it) => ({ name: it.name, lineTotal: it.priceCents })); return { lines, totalCents: lines.reduce((s, l) => s + l.lineTotal, 0) }; }", false],
        ['detects scribbling lineTotal onto the input items', "(items) => { let total = 0; const lines = items.map((it) => { it.lineTotal = it.priceCents * it.qty; total += it.lineTotal; return { name: it.name, lineTotal: it.lineTotal }; }); return { lines, totalCents: total }; }", false],
        ['detects a total that misses the last line', "(items) => { const lines = items.map((it) => ({ name: it.name, lineTotal: it.priceCents * it.qty })); let total = 0; for (let i = 0; i < lines.length - 1; i++) total += lines[i].lineTotal; return { lines, totalCents: total }; }", false],
      ],
      hints: [
        "Pick item names that are NOT alphabetical in input order — 'pen', 'book', 'apple' — so sorted output differs.",
        'structuredClone the fixture before the act: the scribbling candidate adds a lineTotal property to your input objects.',
        'A single-item cart makes the missing-last-line total return 0 — unmissable.',
      ],
      explanation:
        'One deepStrictEqual over the whole result checks line order, per-line math, and the cross-check between lines and total simultaneously — the sorted and qty-ignoring candidates both die there. The deliberately non-alphabetical names are what make order observable at all. The deep snapshot (structuredClone, not a shallow spread) catches the candidate that mutates the item OBJECTS rather than the array, and the single-item cart turns the drop-last-line bug into an obvious zero.',
    }),
  ]
);

export default module_('test-writing', 'Test-Writing Drills', [stringSuites, arraySuites, validatorSuites, cartSuites]);
