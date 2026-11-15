import { lesson, module_, quiz, code } from '../_lib.mjs';
import { suiteEx } from './_suite.mjs';
import { stringSuitesExtras, arraySuitesExtras, validatorSuitesExtras, cartSuitesExtras } from './w16-key-ideas.mjs';

const ref = (lessonId, slug) => `testing-quality/test-writing/${lessonId}/${slug}`;

// ---------- Lesson: string-suites ----------

const stringSuites = lesson(
  'string-suites',
  'Testing string utilities',
  `
## The suite is the deliverable

These exercises flip the usual arrangement: you write the TEST SUITE, and implementations are the test data. You export \`verify(candidate)\`, and the grader runs it against several correct implementations of the contract — your suite must accept all of them — and several deliberately defective ones — your suite must reject each with a failing assertion.

That double requirement is what makes a suite strong. A suite that always throws rejects the bugs but also rejects working software; a suite that never asserts accepts everything. Neither can pass here.

### Worked example

Suppose the contract is \`repeatTwice(s)\` returns s concatenated with itself.

~~~js
import assert from 'node:assert/strict';

export function verify(candidate) {
  assert.equal(candidate('ab'), 'abab'); // happy path first
  assert.equal(candidate(''), '');       // the empty class
  assert.equal(candidate('x'), 'xx');    // single char: catches off-by-one slicing
}
~~~

Line 1 imports strict assert — your assertions are what throw. The first assertion anchors ordinary behavior, so an always-throwing suite fails immediately against a correct candidate. The second probes the empty string, a class where sloppy implementations misbehave. The third uses the shortest nonempty input, where index arithmetic bugs surface. Each input was chosen because some PLAUSIBLE wrong implementation disagrees with the contract on it.

### Common mistakes

- Testing one input: a hardcoded \`return 'abab'\` would pass.
- Asserting properties so loose (result is a string, result is longer) that wrong outputs slip through.
- Testing the function's name, length, or source text — behavior is the only legitimate subject.
`,
  [
    quiz({
      slug: 'quiz-why-correct-candidates',
      title: 'Why run correct candidates at all?',
      prompt: 'The grader runs your suite against correct implementations as well as defective ones. What does the correct-candidate requirement prevent?',
      options: [
        'Suites that run too slowly',
        'A suite that rejects everything — e.g. one that always throws — from counting as a strong suite',
        'Suites written in TypeScript',
        'Nothing; it is only a convention',
      ],
      answer: 1,
      skills: ['testing', 'test-design'],
      hints: ['Imagine verify() containing only: throw new assert.AssertionError(...).'],
      explanation:
        'Rejecting defective candidates is trivially achieved by failing everything, and accepting correct ones is trivially achieved by asserting nothing. Only the combination forces real discrimination: assertions tight enough to catch bugs, accurate enough to pass working code. One side without the other proves nothing.',
    }),
    suiteEx({
      slug: 'tw-capitalize',
      title: 'Write the capitalize suite',
      contract:
        "Candidate signature: capitalize(s). Returns s with its FIRST character uppercased and every other character UNCHANGED. capitalize('') returns ''. The input is always a string.",
      solution: code`
        import assert from 'node:assert/strict';
        export function verify(candidate) {
          assert.equal(candidate('hello'), 'Hello');
          assert.equal(candidate(''), '');
          assert.equal(candidate('a'), 'A');
          assert.equal(candidate('hello world'), 'Hello world');
          assert.equal(candidate('hello World'), 'Hello World');
          assert.equal(candidate('Already'), 'Already');
        }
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
        import assert from 'node:assert/strict';
        export function verify(candidate) {
          assert.equal(candidate('ab', 5), 'ab');
          assert.equal(candidate('abcd', 4), 'abcd');
          assert.equal(candidate('abcdef', 4), 'abc…');
          assert.equal(candidate('abcdef', 4).length, 4);
          assert.equal(candidate('', 3), '');
        }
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
    ...stringSuitesExtras,
    suiteEx({
      slug: 'tw-slugify',
      title: 'Challenge: write the slugify suite',
      difficulty: 3,
      contract:
        "Candidate signature: slugify(s). Lowercases s, replaces every maximal run of characters that are not a-z or 0-9 with a single '-', then strips leading and trailing '-'. Examples: ' Hello,  World! ' → 'hello-world', 'JS 101' → 'js-101', '' → ''.",
      solution: code`
        import assert from 'node:assert/strict';
        export function verify(candidate) {
          assert.equal(candidate('hi'), 'hi');
          assert.equal(candidate('JS 101'), 'js-101');
          assert.equal(candidate('a & b'), 'a-b');
          assert.equal(candidate(' Hello,  World! '), 'hello-world');
          assert.equal(candidate(''), '');
          assert.equal(candidate('already-fine'), 'already-fine');
        }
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
import assert from 'node:assert/strict';

export function verify(candidate) {
  const input = ['b', 'a', 'b'];
  const snapshot = [...input];
  const result = candidate(input);        // act once
  assert.deepStrictEqual(result, ['b', 'a']); // value AND order
  assert.notStrictEqual(result, input);   // a new array, not the input
  assert.deepStrictEqual(input, snapshot); // input untouched
}
~~~

The fixture starts with 'b' deliberately: the expected output ['b', 'a'] differs from its sorted form ['a', 'b'], so a candidate that sorts its result gets caught by the very same assertion that checks the values. The snapshot is taken BEFORE the act — copying afterwards would happily snapshot the damage and compare it to itself.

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
        'Assert that the result is sorted',
        'Assert that the result has the same length as the input, which proves nothing was changed in place',
        'Copy the input before the call, then deepStrictEqual the input against the copy after the call',
        'Call the function twice and compare the two results',
      ],
      answer: 2,
      skills: ['testing', 'test-design'],
      hints: ['You need a record of what the input looked like before the act.'],
      explanation:
        'Mutation can only be observed against a record of the prior state, so the snapshot must be taken before the call and compared after. The other checks all pass for a mutating implementation: the result is sorted and right-sized, and a second call on the now-sorted input returns the same answer.',
    }),
    suiteEx({
      slug: 'tw-unique',
      reviewOf: 'testing-quality/test-writing/array-suites/tw-chunk',
      skills: ['testing', 'test-design', 'immutability'],
      title: 'Write the unique suite',
      contract:
        'Candidate signature: unique(items). Returns a NEW array with duplicates removed, keeping the FIRST occurrence of each value, in original order. Never mutates items, and returns a new array even when items already has no duplicates.',
      solution: code`
        import assert from 'node:assert/strict';
        export function verify(candidate) {
          const input = ['b', 'a', 'b', 'c', 'a'];
          const snapshot = [...input];
          const result = candidate(input);
          assert.deepStrictEqual(result, ['b', 'a', 'c']);
          assert.deepStrictEqual(input, snapshot);
          const clean = ['x', 'y'];
          const cleanResult = candidate(clean);
          assert.deepStrictEqual(cleanResult, ['x', 'y']);
          assert.notStrictEqual(cleanResult, clean);
          assert.deepStrictEqual(candidate([]), []);
        }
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
        import assert from 'node:assert/strict';
        export function verify(candidate) {
          const input = [10, 2, -5, 1];
          const snapshot = [...input];
          const result = candidate(input);
          assert.deepStrictEqual(result, [-5, 1, 2, 10]);
          assert.notStrictEqual(result, input);
          assert.deepStrictEqual(input, snapshot);
          assert.deepStrictEqual(candidate([]), []);
        }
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
    ...arraySuitesExtras,
    suiteEx({
      slug: 'tw-chunk',
      title: 'Challenge: write the chunk suite',
      difficulty: 3,
      contract:
        'Candidate signature: chunk(items, size) with size >= 1. Splits items into consecutive subarrays of length size, in order; the final chunk may be shorter. chunk([], size) returns []. Never mutates items.',
      solution: code`
        import assert from 'node:assert/strict';
        export function verify(candidate) {
          const input = [1, 2, 3, 4, 5];
          const snapshot = [...input];
          assert.deepStrictEqual(candidate(input, 2), [[1, 2], [3, 4], [5]]);
          assert.deepStrictEqual(input, snapshot);
          assert.deepStrictEqual(candidate([1, 2, 3, 4], 2), [[1, 2], [3, 4]]);
          assert.deepStrictEqual(candidate([], 3), []);
          assert.deepStrictEqual(candidate([1, 2], 5), [[1, 2]]);
          assert.deepStrictEqual(candidate([7], 1), [[7]]);
        }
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
import assert from 'node:assert/strict';

export function verify(candidate) {
  assert.equal(candidate('0412'), true);   // accepts a valid PIN
  assert.equal(candidate('041'), false);   // too short — length rule only
  assert.equal(candidate('04123'), false); // too long — length rule only
  assert.equal(candidate('04a2'), false);  // non-digit — charset rule only
  assert.equal(candidate(''), false);      // empty, the degenerate class
}
~~~

Each rejection input violates exactly one rule, so a candidate missing that one check fails exactly that one assertion — failures point straight at the missing rule. If an input violated two rules at once (say 'a'), a candidate missing the length check would still reject it for the charset, and the gap would slip through.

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
        import assert from 'node:assert/strict';
        export function verify(candidate) {
          assert.equal(candidate('abc'), true);
          assert.equal(candidate('ab'), false);
          assert.equal(candidate('a'.repeat(16)), true);
          assert.equal(candidate('a'.repeat(17)), false);
          assert.equal(candidate('user_42'), true);
          assert.equal(candidate('User42'), false);
          assert.equal(candidate('user 42'), false);
          assert.equal(candidate(''), false);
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
        import assert from 'node:assert/strict';
        export function verify(candidate) {
          assert.equal(candidate('abcdefghi1'), true);
          assert.equal(candidate('abcdefgh1'), false);
          assert.equal(candidate('abcdefghij'), false);
          assert.equal(candidate('1234567890'), false);
          assert.equal(candidate('pass word 1'), true);
          assert.equal(candidate(''), false);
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
    ...validatorSuitesExtras,
    suiteEx({
      slug: 'tw-validate-age',
      skills: ['testing', 'test-design', 'crud-validation'],
      title: 'Challenge: write the structured age-validator suite',
      difficulty: 3,
      reviewOf: ref('validator-suites', 'tw-username'),
      contract:
        "Candidate signature: validateAge(value). Returns a verdict object, checking rules in this order: if value is not a finite number (wrong type, NaN, or infinite) return { valid: false, reason: 'not-a-number' }; else if it is not an integer return { valid: false, reason: 'not-an-integer' }; else if it is below 0 return { valid: false, reason: 'negative' }; else if it is above 130 return { valid: false, reason: 'too-large' }; otherwise return { valid: true }.",
      solution: code`
        import assert from 'node:assert/strict';
        export function verify(candidate) {
          assert.deepStrictEqual(candidate(30), { valid: true });
          assert.deepStrictEqual(candidate(0), { valid: true });
          assert.deepStrictEqual(candidate(130), { valid: true });
          assert.deepStrictEqual(candidate(131), { valid: false, reason: 'too-large' });
          assert.deepStrictEqual(candidate(-1), { valid: false, reason: 'negative' });
          assert.deepStrictEqual(candidate(3.5), { valid: false, reason: 'not-an-integer' });
          assert.deepStrictEqual(candidate('42'), { valid: false, reason: 'not-a-number' });
          assert.deepStrictEqual(candidate(NaN), { valid: false, reason: 'not-a-number' });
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
import assert from 'node:assert/strict';

export function verify(candidate) {
  const items = [{ name: 'pen', priceCents: 150, qty: 2 }];
  assert.equal(candidate(items), 300);  // qty multiplies
  assert.equal(candidate([]), 0);       // empty cart
}
~~~

The single-item cart with qty 2 is the smallest input proving multiplication happens — a candidate summing only prices returns 150, not 300. The empty cart pins the identity element: implementations that reduce without an initial value throw on it, and ones initialized wrong return NaN or undefined. Two assertions, two classes, two real bug families.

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
        'Integers use less memory',
        'Binary floating point cannot represent most decimal fractions exactly, so sums like 0.1 + 0.2 drift and equality assertions become unreliable',
        'JavaScript cannot multiply decimals at all',
        'Currency symbols only work with integers',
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
        import assert from 'node:assert/strict';
        export function verify(candidate) {
          assert.equal(candidate([]), 0);
          assert.equal(candidate([{ priceCents: 500, qty: 2 }]), 1000);
          assert.equal(candidate([{ priceCents: 199, qty: 1 }, { priceCents: 250, qty: 3 }]), 949);
        }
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
        import assert from 'node:assert/strict';
        export function verify(candidate) {
          assert.equal(candidate(1000, 0), 1000);
          assert.equal(candidate(1000, 100), 0);
          assert.equal(candidate(1000, 10), 900);
          assert.equal(candidate(150, 33), 101);
          assert.equal(candidate(999, 5), 949);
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
    ...cartSuitesExtras,
    suiteEx({
      slug: 'tw-receipt',
      title: 'Challenge: write the receipt suite',
      difficulty: 3,
      reviewOf: ref('cart-suites', 'tw-cart-total'),
      contract:
        'Candidate signature: receipt(items) where each item is { name, priceCents, qty }. Returns { lines, totalCents }: lines holds { name, lineTotal } per item in INPUT ORDER with lineTotal = priceCents * qty, and totalCents is the sum of the line totals. An empty cart returns { lines: [], totalCents: 0 }. Must not mutate items or the item objects.',
      solution: code`
        import assert from 'node:assert/strict';
        export function verify(candidate) {
          const items = [
            { name: 'pen', priceCents: 150, qty: 2 },
            { name: 'book', priceCents: 900, qty: 1 },
            { name: 'apple', priceCents: 50, qty: 3 },
          ];
          const snapshot = structuredClone(items);
          const result = candidate(items);
          assert.deepStrictEqual(result, {
            lines: [
              { name: 'pen', lineTotal: 300 },
              { name: 'book', lineTotal: 900 },
              { name: 'apple', lineTotal: 150 },
            ],
            totalCents: 1350,
          });
          assert.deepStrictEqual(items, snapshot);
          assert.deepStrictEqual(candidate([]), { lines: [], totalCents: 0 });
          assert.deepStrictEqual(candidate([{ name: 'pen', priceCents: 150, qty: 2 }]), {
            lines: [{ name: 'pen', lineTotal: 300 }],
            totalCents: 300,
          });
        }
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
