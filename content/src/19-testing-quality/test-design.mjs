import { lesson, module_, codeEx, fnEx, quiz, outputEx, code } from '../_lib.mjs';
import { suiteEx } from './_suite.mjs';

// ---------- Lesson: boundaries ----------

const boundaries = lesson(
  'boundaries',
  'Boundary values',
  `
## Bugs live at the edges

Most functions behave identically for whole ranges of input: a discount rule treats 42 dollars exactly like 43. Where behavior CHANGES — the minimum, the maximum, zero, the empty collection — is where off-by-one mistakes hide, so that is where tests earn their keep. The recipe: for a rule over a range [min, max], probe min-1, min, max, and max+1. Two of those must be accepted and two rejected; any off-by-one in the implementation flips one of them.

### Worked example

Suppose adults are age 18 and over:

~~~js
const isAdult = (age) => age > 18; // BUG: should be >=
~~~

- isAdult(17) → false. Correct — but a test here proves nothing about the boundary.
- isAdult(19) → true. Also correct. The suite is green so far.
- isAdult(18) → false. WRONG — only the exact boundary value exposes the \`>\` vs \`>=\` confusion.

A suite that tests 17 and 19 but not 18 passes the buggy implementation forever. The boundary value is not one more case; it is the one case that distinguishes the two plausible implementations.

The same thinking applies to sizes: a paginator over 10 items with 10 per page (exactly one full page), 11 items (a partial second page), and 0 items (no pages at all) are three different code paths even though the formula looks like one line.

### Common mistakes

- Testing only comfortable mid-range values, where every plausible implementation agrees.
- Forgetting the empty case: empty array, empty string, zero. These flow through different branches.
- Probing min and max but not min-1 and max+1, so an accidentally widened range still passes.
`,
  [
    quiz({
      slug: 'quiz-distinguish',
      title: 'The distinguishing input',
      prompt: 'An implementation should accept ages of 18 and over, but you suspect it was written with age > 18. Which single input distinguishes the correct rule from the buggy one?',
      options: ['17', '18', '19', '100'],
      answer: 1,
      skills: ['edge-cases', 'test-design'],
      hints: ['Find the input where > and >= disagree.'],
      explanation:
        'The two predicates agree everywhere except at exactly 18: the correct rule accepts it, the buggy one rejects it. Every other input passes both implementations and therefore cannot tell them apart — boundary values are where competing implementations diverge.',
    }),
    quiz({
      slug: 'quiz-empty-input',
      title: 'The forgotten case',
      prompt: 'A teammate wrote maxOf(numbers) that loops over the array tracking the largest value seen. Which input is MOST likely to be unhandled?',
      options: ['[5]', '[3, 9, 1]', '[]', '[-2, -7]'],
      answer: 2,
      skills: ['edge-cases', 'test-design'],
      hints: ['What is the largest value of no values?'],
      explanation:
        'With no elements, the loop body never runs and the function returns whatever the tracker was initialized to — often undefined, 0, or -Infinity, none of which the author consciously chose. Empty input is its own equivalence class with its own code path, so it needs its own test. Negative-only arrays are a close second if the tracker started at 0.',
    }),
    outputEx({
      slug: 'output-boundary-bug',
      title: 'Watch a boundary bug',
      code: code`
        const buggy = (age) => age > 18;
        const fixed = (age) => age >= 18;
        for (const age of [17, 18, 19]) {
          console.log(age + ': buggy=' + buggy(age) + ' fixed=' + fixed(age));
        }
      `,
      skills: ['edge-cases'],
      hints: ['The two functions differ for exactly one of the three inputs.'],
      explanation:
        'At 17 both reject and at 19 both accept — those inputs cannot detect the bug. Only the boundary input 18 produces different answers (buggy=false, fixed=true). This is the whole argument for boundary testing in three lines of output.',
    }),
    fnEx({
      slug: 'boundary-probes',
      title: 'Generate boundary probes',
      prompt: 'Export boundaryProbes(min, max) that returns the four classic probes for an inclusive range, in this order: [min - 1, min, max, max + 1].',
      fn: 'boundaryProbes',
      skills: ['edge-cases', 'test-design'],
      starter: 'export function boundaryProbes(min, max) {\n  // just below, at the bottom, at the top, just above\n}\n',
      solution: 'export function boundaryProbes(min, max) {\n  return [min - 1, min, max, max + 1];\n}',
      cases: [
        { args: [1, 10], expect: [0, 1, 10, 11] },
        { args: [0, 5], expect: [-1, 0, 5, 6] },
        { args: [3, 3], expect: [2, 3, 3, 4] },
      ],
      hints: ['Four values, two rejected and two accepted by a correct implementation.'],
      explanation:
        'These four probes are the minimum set that pins down both edges of an inclusive range: min-1 and max+1 must be rejected while min and max must be accepted. A single-point range like [3, 3] still produces all four probes — the degenerate range is itself a boundary case worth testing.',
    }),
    fnEx({
      slug: 'pages-needed',
      title: 'Pages at the boundary',
      prompt: 'Export pagesNeeded(total, perPage) returning how many pages are required to show total items at perPage items per page. Zero items need zero pages; a partial final page still counts as a page.',
      fn: 'pagesNeeded',
      skills: ['edge-cases'],
      starter: 'export function pagesNeeded(total, perPage) {\n  // careful at exact multiples and at zero\n}\n',
      solution: 'export function pagesNeeded(total, perPage) {\n  return Math.ceil(total / perPage);\n}',
      cases: [
        { args: [0, 10], expect: 0 },
        { args: [9, 10], expect: 1 },
        { args: [10, 10], expect: 1 },
        { args: [11, 10], expect: 2 },
        { args: [100, 10], expect: 10 },
      ],
      hints: ['Math.ceil rounds the division up — check what it does at an exact multiple.'],
      explanation:
        'Math.ceil handles every case including zero, but the test cases are the real lesson: 9, 10, and 11 items straddle the exact-multiple boundary where naive formulas like Math.floor(total / perPage) + 1 go wrong (they give 2 pages for 10 items). The cases you choose here are precisely the ones that separate the correct formula from the plausible wrong one.',
    }),
    fnEx({
      slug: 'length-class',
      title: 'Classify against length limits',
      prompt: "Export lengthClass(len, min, max) returning 'too-short' when len < min, 'too-long' when len > max, and 'ok' otherwise (both bounds inclusive).",
      fn: 'lengthClass',
      skills: ['edge-cases'],
      starter: "export function lengthClass(len, min, max) {\n  // 'too-short' | 'ok' | 'too-long'\n}\n",
      solution: code`
        export function lengthClass(len, min, max) {
          if (len < min) return 'too-short';
          if (len > max) return 'too-long';
          return 'ok';
        }
      `,
      cases: [
        { args: [7, 8, 64], expect: 'too-short' },
        { args: [8, 8, 64], expect: 'ok' },
        { args: [64, 8, 64], expect: 'ok' },
        { args: [65, 8, 64], expect: 'too-long' },
        { args: [30, 8, 64], expect: 'ok' },
      ],
      hints: ['Inclusive bounds mean strict < and > in the rejection checks.'],
      explanation:
        'Because the bounds are inclusive, the rejection comparisons must be strict: len < min, not len <= min. The provided cases sit exactly on and exactly beside each bound — the four probes from boundaryProbes applied to a real validation rule, plus one mid-range value to anchor the happy path.',
    }),
    fnEx({
      slug: 'grade-band',
      title: 'Grade bands without gaps',
      prompt: "Export gradeBand(score) for integer scores 0-100: 90 and above is 'A', 80-89 is 'B', 70-79 is 'C', everything below 70 is 'F'.",
      fn: 'gradeBand',
      skills: ['edge-cases'],
      starter: "export function gradeBand(score) {\n  // boundaries: 90, 80, 70\n}\n",
      solution: code`
        export function gradeBand(score) {
          if (score >= 90) return 'A';
          if (score >= 80) return 'B';
          if (score >= 70) return 'C';
          return 'F';
        }
      `,
      cases: [
        { args: [100], expect: 'A' },
        { args: [90], expect: 'A' },
        { args: [89], expect: 'B' },
        { args: [80], expect: 'B' },
        { args: [79], expect: 'C' },
        { args: [70], expect: 'C' },
        { args: [69], expect: 'F' },
        { args: [0], expect: 'F' },
      ],
      hints: ['A descending if-chain with >= keeps each band to one comparison.', 'Every band boundary needs a test on BOTH sides.'],
      explanation:
        'Each cutoff gets probed from both sides — 90/89, 80/79, 70/69 — because each comparison in the chain is an independent opportunity for an off-by-one. The descending >= chain means each band needs only its lower bound; order does the rest. Eight cases feels like a lot for four lines, but every one of them distinguishes a real potential bug.',
    }),
    fnEx({
      slug: 'plan-boundary-tests',
      title: 'Challenge: plan probes for every rule',
      prompt:
        'Export planBoundaryTests(rules) where rules is an array of { name, min, max }. Return an array of { name, probes } in the same order, where probes is [min - 1, min, max, max + 1] for that rule.',
      fn: 'planBoundaryTests',
      difficulty: 3,
      skills: ['edge-cases', 'test-design'],
      starter: 'export function planBoundaryTests(rules) {\n  // map each rule to { name, probes }\n}\n',
      solution: code`
        export function planBoundaryTests(rules) {
          return rules.map((rule) => ({
            name: rule.name,
            probes: [rule.min - 1, rule.min, rule.max, rule.max + 1],
          }));
        }
      `,
      cases: [
        {
          args: [[{ name: 'age', min: 0, max: 130 }]],
          expect: [{ name: 'age', probes: [-1, 0, 130, 131] }],
        },
        {
          args: [[{ name: 'qty', min: 1, max: 99 }, { name: 'percent', min: 0, max: 100 }]],
          expect: [
            { name: 'qty', probes: [0, 1, 99, 100] },
            { name: 'percent', probes: [-1, 0, 100, 101] },
          ],
        },
        { args: [[]], expect: [] },
      ],
      hints: ['You already wrote the probe generator — apply it per rule with map.', 'Preserve input order; the output is a test plan someone will read top to bottom.'],
      explanation:
        'Test planning scales by mechanizing the boundary recipe: given the validation table of a whole form, this function emits the probe list for every field at once. Notice the overlap it surfaces — the qty rule probe 100 is a rejection while the percent probe 100 is an acceptance — exactly the kind of adjacent-rule confusion that hand-picked cases miss.',
    }),
    fnEx({
      slug: 'band-probes',
      title: 'Probe every cutoff in a banded function',
      reviewOf: 'testing-quality/test-design/boundaries/plan-boundary-tests',
      prompt:
        'Functions like gradeBand split integers into bands at cutoffs: with cutoffs [70, 80, 90], 69 and 70 land in different bands, as do 79 and 80. Export bandProbes(cutoffs) where cutoffs is an array of integers in ANY order, possibly with duplicates. Return the test inputs that straddle every cutoff: for each distinct cutoff c include c - 1 (the last value of the band below) and c (the first value of the band above). Return them as one array sorted ascending with no duplicates (adjacent cutoffs like 5 and 6 share the probe 5).',
      fn: 'bandProbes',
      difficulty: 2,
      skills: ['edge-cases', 'test-design'],
      starter: 'export function bandProbes(cutoffs) {\n  // two probes per cutoff, then sort and dedupe\n}\n',
      solution: code`
        export function bandProbes(cutoffs) {
          const probes = new Set();
          for (const c of cutoffs) {
            probes.add(c - 1);
            probes.add(c);
          }
          return [...probes].sort((a, b) => a - b);
        }
      `,
      cases: [
        { args: [[70, 80, 90]], expect: [69, 70, 79, 80, 89, 90] },
        { args: [[90, 70, 80]], expect: [69, 70, 79, 80, 89, 90] },
        { args: [[5, 6]], expect: [4, 5, 6] },
        { args: [[18, 18]], expect: [17, 18] },
        { args: [[0, -10, 100]], expect: [-11, -10, -1, 0, 99, 100] },
        { args: [[]], expect: [] },
      ],
      hints: [
        'A band boundary has two sides: the last value below the cutoff and the cutoff itself.',
        'Collect into a Set to drop duplicates, then sort numerically — the default sort compares strings.',
      ],
      explanation:
        'A banded function has one boundary per cutoff rather than a min/max pair, so the range recipe has to be rethought: each cutoff contributes the pair that sits on either side of it. Off-by-one bugs (>= written as >) only show up on exactly those pairs. Sorting and deduping matters for a readable plan, and the numeric comparator matters because the default sort would put -10 after -1 and 100 before 69.',
    }),
  ]
);

// ---------- Lesson: equivalence ----------

const equivalence = lesson(
  'equivalence',
  'Equivalence classes',
  `
## One representative per class beats ten copies of one case

Inputs that flow through the same logic form an equivalence class: if the code treats 4 and 6 identically (both even, both positive, both small), a test for 6 after a test for 4 buys almost nothing. Strong suites spend their budget on one representative per class plus the boundaries between classes.

### Worked example

Take \`abs(n)\`. The classes are: negative numbers (the sign flips), positive numbers (unchanged), and zero (the boundary between them).

~~~js
assert.equal(abs(-5), 5);  // representative of the negative class
assert.equal(abs(3), 3);   // representative of the positive class
assert.equal(abs(0), 0);   // the boundary class of one
~~~

Three assertions cover the behavior space. Adding abs(-9), abs(-12), and abs(-100) would triple the negative-class count while detecting no bug the -5 case misses — any implementation that handles -5 wrong handles -9 wrong the same way.

Finding classes is a reading exercise: every branch, comparison, and early return in the spec splits the input space. For a list-processing function the usual classes are empty, one element, and many elements; add duplicates if the function dedupes, and already-sorted input if it sorts.

### Common mistakes

- Piling tests into the easy class (five happy-path cases, zero rejection cases).
- Treating classes as fixed: a new branch in the code creates a new class that existing tests do not cover.
- Forgetting that invalid input is also a class — often several (wrong type, out of range, malformed).
`,
  [
    quiz({
      slug: 'quiz-same-class',
      title: 'Spending the test budget',
      prompt: 'You are testing isEven(n) and already assert isEven(4) === true. Which additional input adds the MOST new information?',
      options: ['6', '8', '7', '400'],
      answer: 2,
      skills: ['edge-cases', 'test-design'],
      hints: ['4, 6, 8, and 400 all take the same path through the code.'],
      explanation:
        '6, 8, and 400 are all even — the class already covered by 4, so any implementation passing one passes them all. 7 is the first input from the odd class, which exercises the false branch for the first time. One representative per class, then move on.',
    }),
    quiz({
      slug: 'quiz-new-class',
      title: 'A class the suite misses',
      prompt: "A suite for unique(items) only tests unique(['a', 'b']) === ['a', 'b']. Which input exercises a genuinely NEW class?",
      options: ["['c', 'd']", "['a', 'a']", "['x', 'y']", "['b', 'a']"],
      answer: 1,
      skills: ['edge-cases', 'test-design'],
      hints: ['The function exists to remove duplicates — has the suite ever given it one?'],
      explanation:
        "Every option except ['a', 'a'] is another duplicate-free pair, identical in behavior to the existing test. The suite has never actually exercised deduplication — the function's entire purpose — so an implementation that returns its input unchanged passes. The input with a duplicate is the missing class.",
    }),
    quiz({
      slug: 'quiz-class-boundary',
      title: 'Where classes meet',
      prompt: 'Orders OVER $100 get free shipping. The input classes are "free" and "paid". Which dollar amount is most important to test?',
      options: ['$50', '$99', '$100', '$150'],
      answer: 2,
      skills: ['edge-cases', 'test-design'],
      hints: ['"Over $100" — does $100 itself qualify? That question IS the test.'],
      explanation:
        'Exactly $100 sits on the border between the classes, where "over" (strictly greater) and "at least" (greater or equal) disagree. $50 and $150 are comfortable representatives of their classes, and $99 behaves like $50. The boundary value is the one input that catches the > vs >= misreading of the spec.',
    }),
    fnEx({
      slug: 'classify-number',
      title: 'Sign classes',
      prompt: "Export classifyNumber(n) returning 'negative' for n < 0, 'zero' for exactly 0, and 'positive' for n > 0.",
      fn: 'classifyNumber',
      skills: ['edge-cases'],
      starter: "export function classifyNumber(n) {\n  // 'negative' | 'zero' | 'positive'\n}\n",
      solution: code`
        export function classifyNumber(n) {
          if (n < 0) return 'negative';
          if (n === 0) return 'zero';
          return 'positive';
        }
      `,
      cases: [
        { args: [-3], expect: 'negative' },
        { args: [0], expect: 'zero' },
        { args: [7], expect: 'positive' },
        { args: [-0.5], expect: 'negative' },
        { args: [0.5], expect: 'positive' },
      ],
      hints: ['Zero is its own class — neither comparison with 0 captures it.'],
      explanation:
        'This function IS an equivalence-class map: it names the class each number belongs to. Zero gets an explicit branch because both n < 0 and n > 0 exclude it; forgetting that case is the classic bug this classification exists to prevent. The fractional cases confirm the classes are about sign, not integerness.',
    }),
    fnEx({
      slug: 'classify-list',
      title: 'Size classes',
      prompt: "Export classifyList(items) returning 'empty' for zero elements, 'single' for exactly one, and 'many' for two or more.",
      fn: 'classifyList',
      skills: ['edge-cases'],
      starter: "export function classifyList(items) {\n  // 'empty' | 'single' | 'many'\n}\n",
      solution: code`
        export function classifyList(items) {
          if (items.length === 0) return 'empty';
          if (items.length === 1) return 'single';
          return 'many';
        }
      `,
      cases: [
        { args: [[]], expect: 'empty' },
        { args: [[1]], expect: 'single' },
        { args: [[1, 2]], expect: 'many' },
        { args: [[1, 2, 3]], expect: 'many' },
      ],
      hints: ['Three classes, two length comparisons.'],
      explanation:
        'Empty, one, and many are the canonical size classes for anything list-shaped: empty input skips loops entirely, one element exercises logic without element interaction, and two elements is the smallest "many". [1, 2] and [1, 2, 3] land in the same class — which is why two many-cases in a real suite would be one too many.',
    }),
    fnEx({
      slug: 'classify-string',
      title: 'String content classes',
      prompt: "Export classifyString(s) returning 'empty' when s has length 0, 'blank' when it is nonempty but only whitespace, and 'text' otherwise.",
      fn: 'classifyString',
      skills: ['edge-cases'],
      starter: "export function classifyString(s) {\n  // 'empty' | 'blank' | 'text'\n}\n",
      solution: code`
        export function classifyString(s) {
          if (s.length === 0) return 'empty';
          if (s.trim().length === 0) return 'blank';
          return 'text';
        }
      `,
      cases: [
        { args: [''], expect: 'empty' },
        { args: ['   '], expect: 'blank' },
        { args: [' hi '], expect: 'text' },
        { args: ['a'], expect: 'text' },
      ],
      hints: ["'' and '   ' are different classes — one has length 0, the other trims to length 0."],
      explanation:
        "Form validation constantly confuses these classes: '' fails a length check while '   ' passes it yet contains nothing. Checking raw length first, then trimmed length, separates the three cases cleanly. ' hi ' lands in 'text' because trimming leaves content — padding does not demote real input.",
    }),
    fnEx({
      slug: 'pick-representatives',
      title: 'One representative per class',
      prompt:
        'Export pickRepresentatives(classes) where classes is an object mapping class names to nonempty arrays of example inputs. Return an array containing the FIRST example of each class, in the object key order.',
      fn: 'pickRepresentatives',
      difficulty: 2,
      skills: ['edge-cases', 'test-design'],
      starter: 'export function pickRepresentatives(classes) {\n  // Object.values, then first of each\n}\n',
      solution: code`
        export function pickRepresentatives(classes) {
          return Object.values(classes).map((examples) => examples[0]);
        }
      `,
      cases: [
        { args: [{ negative: [-5, -2], zero: [0], positive: [3, 9] }], expect: [-5, 0, 3] },
        { args: [{ empty: [''], blank: ['   ', ' '], text: ['hi'] }], expect: ['', '   ', 'hi'] },
        { args: [{}], expect: [] },
      ],
      hints: ['Object.values preserves key order for string keys.', 'Each class contributes exactly its first example.'],
      explanation:
        'This mechanizes the budget rule from the lesson: however many examples pile up in a class, exactly one goes into the suite. The leftover examples are not waste — they document the class — but running them would only re-prove what the representative already proved.',
    }),
    suiteEx({
      slug: 'tw-clamp',
      title: 'Challenge: write the clamp test suite',
      difficulty: 3,
      skills: ['testing', 'edge-cases'],
      contract:
        'Candidate signature: clamp(n, min, max) with min <= max. Returns min when n < min, max when n > max, and n itself otherwise. Your boundary and class knowledge is the whole game here: probe both edges and the middle.',
      solution: code`
        import { test } from 'node:test';
        import assert from 'node:assert/strict';
        import { clamp } from './clamp.js';

        const cases = [
          ['inside the range: unchanged', [5, 1, 10], 5],
          ['below the range: min', [0, 1, 10], 1],
          ['above the range: max', [11, 1, 10], 10],
          ['exactly min', [1, 1, 10], 1],
          ['exactly max', [10, 1, 10], 10],
          ['a negative range', [-50, -10, -1], -10],
          ['a single-point range', [3, 3, 3], 3],
        ];
        for (const [name, args, expected] of cases) {
          test(name, () => assert.equal(clamp(...args), expected));
        }
      `,
      candidates: [
        ['accepts the Math.min/Math.max implementation', '(n, min, max) => Math.min(Math.max(n, min), max)', true],
        ['accepts the if-chain implementation', '(n, min, max) => { if (n < min) return min; if (n > max) return max; return n; }', true],
        ['detects a clamp that ignores the upper bound', '(n, min, max) => Math.max(n, min)', false],
        ['detects a clamp that ignores the lower bound', '(n, min, max) => Math.min(n, max)', false],
        ['detects out-of-range values collapsing to min', '(n, min, max) => (n < min || n > max ? min : n)', false],
        ['detects swapped bounds in the composition', '(n, min, max) => Math.max(Math.min(n, min), max)', false],
      ],
      hints: [
        'Start with a mid-range value so an always-throwing suite cannot pass.',
        'One assertion below min and one above max catch each ignored bound separately.',
        'The copy-paste bug returns min for values ABOVE max — an above-max probe with a distinct expected value catches it.',
      ],
      explanation:
        'The three input classes (below, inside, above) plus the two edge values generate a suite that no plausible wrong implementation survives: each faulty candidate disagrees with the contract on at least one probe. The swapped-bounds candidate fails even mid-range cases, while the ignored-bound candidates fail exactly one class each — which is why every class must appear in the suite.',
    }),
    suiteEx({
      slug: 'tw-shipping-cost',
      title: 'Write the shipping-cost test suite',
      difficulty: 2,
      skills: ['testing', 'edge-cases'],
      reviewOf: 'testing-quality/test-design/equivalence/tw-clamp',
      contract:
        "Candidate signature: shippingCost(kg). For a weight kg > 0: up to and including 1 kg costs 5; over 1 kg up to and including 5 kg costs 9; over 5 kg costs 15. A weight of 0 or less is invalid: the function throws a RangeError. Here the classes have different OUTPUTS and one class is a failure, so plan a probe for every class plus both sides of each cutoff, and check the invalid class with assert.throws.",
      solution: code`
        import { describe, it } from 'node:test';
        import assert from 'node:assert/strict';
        import { shippingCost } from './shippingCost.js';

        describe('shippingCost', () => {
          it('charges 5 up to and including 1 kg', () => {
            assert.equal(shippingCost(0.5), 5);
            assert.equal(shippingCost(1), 5);
          });
          it('charges 9 over 1 kg up to and including 5 kg', () => {
            assert.equal(shippingCost(1.5), 9);
            assert.equal(shippingCost(5), 9);
          });
          it('charges 15 over 5 kg', () => {
            assert.equal(shippingCost(5.5), 15);
            assert.equal(shippingCost(40), 15);
          });
          it('throws a RangeError for 0 or a negative weight', () => {
            assert.throws(() => shippingCost(0), RangeError);
            assert.throws(() => shippingCost(-2), RangeError);
          });
        });
      `,
      candidates: [
        ['accepts the if-chain implementation', "(kg) => { if (kg <= 0) throw new RangeError('weight must be positive'); if (kg <= 1) return 5; if (kg <= 5) return 9; return 15; }", true],
        ['accepts the table-lookup implementation', "(kg) => { if (!(kg > 0)) throw new RangeError('bad weight'); const tiers = [[1, 5], [5, 9]]; for (const [max, cost] of tiers) if (kg <= max) return cost; return 15; }", true],
        ['detects an exclusive 1 kg cutoff', "(kg) => { if (kg <= 0) throw new RangeError('x'); if (kg < 1) return 5; if (kg <= 5) return 9; return 15; }", false],
        ['detects an exclusive 5 kg cutoff', "(kg) => { if (kg <= 0) throw new RangeError('x'); if (kg <= 1) return 5; if (kg < 5) return 9; return 15; }", false],
        ['detects accepting a zero weight', "(kg) => { if (kg < 0) throw new RangeError('x'); if (kg <= 1) return 5; if (kg <= 5) return 9; return 15; }", false],
        ['detects returning 0 instead of throwing', '(kg) => { if (kg <= 0) return 0; if (kg <= 1) return 5; if (kg <= 5) return 9; return 15; }', false],
        ['detects a missing top tier', "(kg) => { if (kg <= 0) throw new RangeError('x'); if (kg <= 1) return 5; return 9; }", false],
        ['detects throwing a plain Error', "(kg) => { if (kg <= 0) throw new Error('x'); if (kg <= 1) return 5; if (kg <= 5) return 9; return 15; }", false],
      ],
      hints: [
        'List the classes first: invalid, light, medium, heavy. Each needs at least one probe.',
        'Each cutoff (1 and 5) needs the cutoff value itself AND a value just above it.',
        'The invalid class has its own boundary: 0 must throw, and so must a negative weight. Pass RangeError to assert.throws so the wrong error type is caught too.',
      ],
      explanation:
        'Unlike clamp, where every class returns a number, this contract has a failure class, so the suite needs assert.throws with the expected error type. A suite that only checked "throws something" would accept the plain-Error candidate. The two inclusive cutoffs are where the off-by-one candidates differ from the contract, which is why the probes sit at exactly 1 and 5. The zero-weight candidate is caught only by probing 0 itself, the boundary of the invalid class.',
    }),
  ]
);

// ---------- Lesson: arrange-act-assert ----------

const arrangeActAssert = lesson(
  'arrange-act-assert',
  'Arrange, Act, Assert',
  `
## One shape for every test

Readable tests share a three-beat rhythm. Arrange: build the input data and collaborators. Act: call the one function under test, once. Assert: check the outcome. When every test follows the shape, a failing test reads like a sentence: given THIS, doing THAT should produce THIS.

### Worked example

~~~js
test('total sums quantity times price', () => {
  // arrange
  const cart = [
    { priceCents: 150, qty: 2 },
    { priceCents: 900, qty: 1 },
  ];
  // act
  const total = cartTotal(cart);
  // assert
  assert.equal(total, 1200);
});
~~~

The arrange block builds the smallest cart that still exercises multiplication AND addition — two items, one with qty > 1. The act line calls exactly one function; if the test later fails, there is no doubt about which call failed. The assert states a literal expected value, 1200, computed by hand — not by re-running the same formula the implementation uses, which would pass even if the formula were wrong.

Name tests after the behavior, not the function: "total sums quantity times price" tells you what broke without opening the file; "test cartTotal 1" does not.

### Common mistakes

- Multiple acts in one test — when it fails, which call failed?
- Asserting before acting, or asserting nothing at all (the test can never fail).
- Expected values derived from the implementation. If the test computes 150 * 2 + 900, a broken formula agrees with itself.
- Giant shared fixtures where no reader can tell which fields matter to this test.
`,
  [
    quiz({
      slug: 'quiz-find-act',
      title: 'Spot the act',
      prompt: 'In a test that (1) builds a cart array, (2) calls cartTotal(cart), and (3) checks the result equals 1200 — which line is the "act"?',
      options: [
        'Building the cart array',
        'Calling cartTotal(cart)',
        'Checking the result equals 1200',
        'All three lines together',
      ],
      answer: 1,
      skills: ['test-design'],
      hints: ['The act is the single call whose behavior the test exists to verify.'],
      explanation:
        'The act is the one invocation of the code under test. Building data is arrangement and checking the outcome is assertion — they exist to serve that single call. Keeping exactly one act per test means a failure points at exactly one behavior.',
    }),
    quiz({
      slug: 'quiz-one-behavior',
      title: 'Five assertions, one test',
      prompt: 'A single test calls five unrelated functions and asserts on each. What is the practical problem?',
      options: [
        'It runs slower, because node:test starts a new process for every assertion',
        'One failure hides the other four results, and the name cannot say what broke',
        'node:assert allows only one assertion per test and ignores the rest of them',
        'Nothing: fewer test functions keep the runner output short and easy to scan',
      ],
      answer: 1,
      skills: ['test-design'],
      hints: ['What do you know when the runner prints this test name in red?'],
      explanation:
        'Assertions throw, so the first failure aborts the remaining four checks — one red line might mean one bug or five. And a name covering five behaviors cannot tell you which one regressed. Multiple assertions about ONE behavior are fine; five behaviors want five tests. (node:test runs a whole file in one process, and an assertion library never ignores later asserts.)',
    }),
    quiz({
      slug: 'quiz-test-name',
      title: 'Name the behavior',
      prompt: 'Which test name will be most useful when it shows up red in CI output?',
      options: [
        "'cartTotal handles all the cart cases'",
        "'test cartTotal after the refactor'",
        "'returns 0 for an empty cart'",
        "'cartTotal: regression test #4'",
      ],
      answer: 2,
      skills: ['test-design'],
      hints: ['Imagine reading only the name, with no access to the code.'],
      explanation:
        "'returns 0 for an empty cart' states the input class and the expected outcome, so the failure is diagnosable from the name alone. The others name the function or nothing at all, forcing whoever sees the red line to open the file and reverse-engineer the intent.",
    }),
    outputEx({
      slug: 'output-mini-runner',
      title: 'A test runner in ten lines',
      code: code`
        const tests = [
          ['adds two numbers', () => { if (2 + 2 !== 4) throw new Error('math broke'); }],
          ['concatenates', () => { if ('a' + 'b' !== 'abc') throw new Error('expected abc'); }],
        ];
        for (const [name, fn] of tests) {
          try {
            fn();
            console.log('PASS ' + name);
          } catch (err) {
            console.log('FAIL ' + name + ': ' + err.message);
          }
        }
      `,
      difficulty: 2,
      skills: ['test-design', 'testing'],
      hints: ["Evaluate each test body: is 'a' + 'b' equal to 'abc'?"],
      explanation:
        "A test runner is just: call each function, report pass unless it throws. The first test's condition holds so nothing throws — PASS. The second compares 'ab' to 'abc', throws, and the runner catches it and prints the failure with its message. Every framework is this loop with better reporting.",
    }),
    codeEx({
      slug: 'run-case',
      title: 'Run one case',
      prompt:
        'Export runCase(fn, args, expected) that calls fn(...args) and compares the result to expected with strict equality (===). Return { pass: true } on a match, or { pass: false, actual, expected } on a mismatch.',
      skills: ['testing', 'test-design'],
      starter: 'export function runCase(fn, args, expected) {\n  // act once, then report\n}\n',
      solution: code`
        export function runCase(fn, args, expected) {
          const actual = fn(...args);
          if (actual === expected) return { pass: true };
          return { pass: false, actual, expected };
        }
      `,
      tests: [
        {
          name: 'reports a passing case',
          code: "assert.equal(typeof mod.runCase, 'function', 'export a function named runCase'); assert.deepStrictEqual(mod.runCase((a, b) => a + b, [2, 3], 5), { pass: true });",
        },
        {
          name: 'reports a failing case with both values',
          code: 'assert.deepStrictEqual(mod.runCase((a, b) => a * b, [2, 3], 5), { pass: false, actual: 6, expected: 5 });',
        },
        {
          name: 'spreads the args array into the call',
          code: "assert.deepStrictEqual(mod.runCase((s, n) => s.repeat(n), ['ab', 2], 'abab'), { pass: true });",
        },
      ],
      hints: ['Spread the args array: fn(...args).', 'The failure report carries BOTH values — that is what makes it diagnosable.'],
      explanation:
        'This is one table row of a data-driven test: inputs, one act, one comparison. Returning a result object instead of throwing lets a runner collect every outcome before reporting, and including actual alongside expected in the failure is the difference between a diagnosis and a shrug.',
    }),
    codeEx({
      slug: 'run-suite',
      reviewOf: 'testing-quality/test-design/arrange-act-assert/make-runner',
      title: 'Run a case table',
      prompt:
        'Export runSuite(fn, cases) where cases is an array of { name, args, expect }. Call fn(...args) for each case and compare using JSON.stringify equality (so arrays and objects compare by content). Return { passed, failed } where passed counts the matches and failed is an array of the names of mismatching cases, in order.',
      difficulty: 2,
      skills: ['testing', 'test-design'],
      starter: code`
        export function runSuite(fn, cases) {
          // run every case; count passes, collect failing names
        }
      `,
      solution: code`
        export function runSuite(fn, cases) {
          let passed = 0;
          const failed = [];
          for (const c of cases) {
            const actual = fn(...c.args);
            if (JSON.stringify(actual) === JSON.stringify(c.expect)) passed += 1;
            else failed.push(c.name);
          }
          return { passed, failed };
        }
      `,
      tests: [
        {
          name: 'all cases pass',
          code: "assert.equal(typeof mod.runSuite, 'function', 'export a function named runSuite'); const r = mod.runSuite((a, b) => a + b, [{ name: 'small', args: [1, 2], expect: 3 }, { name: 'zero', args: [0, 0], expect: 0 }]); assert.deepStrictEqual(r, { passed: 2, failed: [] });",
        },
        {
          name: 'collects failing names in order',
          code: "const r = mod.runSuite((a) => a * 2, [{ name: 'doubles 2', args: [2], expect: 4 }, { name: 'doubles 3', args: [3], expect: 7 }, { name: 'doubles 0', args: [0], expect: 1 }]); assert.deepStrictEqual(r, { passed: 1, failed: ['doubles 3', 'doubles 0'] });",
        },
        {
          name: 'compares structures by content',
          code: "const r = mod.runSuite((arr) => arr.map((n) => n + 1), [{ name: 'increments', args: [[1, 2]], expect: [2, 3] }]); assert.deepStrictEqual(r, { passed: 1, failed: [] });",
        },
        { name: 'empty table', code: 'assert.deepStrictEqual(mod.runSuite((x) => x, []), { passed: 0, failed: [] });' },
      ],
      hints: ['Loop the table; each row is arrange (args) + act (one call) + assert (one comparison).', 'JSON.stringify both sides to get structural comparison for this exercise.'],
      explanation:
        'A case table is arrange-act-assert factored into data: each row arranges inputs and states an expectation, while the runner performs the act and comparison uniformly. Running every row even after failures (unlike throwing assertions) gives the full failure list in one pass — useful when one root cause breaks several rows.',
    }),
    fnEx({
      slug: 'is-well-ordered',
      title: 'Check the phase order',
      prompt:
        "Export isWellOrdered(phases) where phases is an array of strings, each 'arrange', 'act', or 'assert'. Return true only when: there is at least one 'act' and at least one 'assert', every 'arrange' comes before every 'act', and every 'act' comes before every 'assert'.",
      fn: 'isWellOrdered',
      difficulty: 2,
      skills: ['test-design'],
      starter: 'export function isWellOrdered(phases) {\n  // compare the last/first indices of each phase\n}\n',
      solution: code`
        export function isWellOrdered(phases) {
          const firstAct = phases.indexOf('act');
          const lastAct = phases.lastIndexOf('act');
          const firstAssert = phases.indexOf('assert');
          if (firstAct === -1 || firstAssert === -1) return false;
          const lastArrange = phases.lastIndexOf('arrange');
          if (lastArrange > firstAct) return false;
          if (lastAct > firstAssert) return false;
          return true;
        }
      `,
      cases: [
        { args: [['arrange', 'act', 'assert']], expect: true },
        { args: [['act', 'arrange', 'assert']], expect: false },
        { args: [['arrange', 'assert']], expect: false },
        { args: [['arrange', 'act', 'assert', 'assert']], expect: true },
        { args: [['act', 'assert']], expect: true },
        { args: [['arrange', 'act', 'assert', 'act']], expect: false },
      ],
      hints: [
        'lastIndexOf of the earlier phase must not exceed indexOf of the later phase.',
        'Missing act or missing assert fails regardless of order.',
      ],
      explanation:
        'Expressing the discipline as index arithmetic makes it checkable: the LAST arrange must precede the FIRST act, and the last act must precede the first assert. The cases encode the review comments you would write by hand — no assertion, acting before arranging, or a second act after assertions already started.',
    }),
    codeEx({
      slug: 'make-runner',
      title: 'Challenge: a reporting test runner',
      prompt:
        "Export makeRunner(reporter). It returns a function run(name, fn) that calls fn(): on a normal return it calls reporter({ name, pass: true }) and returns true; if fn throws, it calls reporter({ name, pass: false, message }) — where message is String(err.message) — and returns false. The reporter must be called exactly once per run.",
      difficulty: 3,
      skills: ['testing', 'test-design', 'closures'],
      starter: code`
        export function makeRunner(reporter) {
          return function run(name, fn) {
            // try the test body; report one result either way
          };
        }
      `,
      solution: code`
        export function makeRunner(reporter) {
          return function run(name, fn) {
            try {
              fn();
              reporter({ name, pass: true });
              return true;
            } catch (err) {
              reporter({ name, pass: false, message: String(err.message) });
              return false;
            }
          };
        }
      `,
      tests: [
        {
          name: 'reports a pass and returns true',
          code: "assert.equal(typeof mod.makeRunner, 'function', 'export a function named makeRunner'); const events = []; const run = mod.makeRunner((e) => events.push(e)); const ok = run('adds', () => {}); assert.equal(ok, true); assert.deepStrictEqual(events, [{ name: 'adds', pass: true }]);",
        },
        {
          name: 'reports a failure with the message and returns false',
          code: "const events = []; const run = mod.makeRunner((e) => events.push(e)); const ok = run('breaks', () => { throw new Error('expected 4'); }); assert.equal(ok, false); assert.deepStrictEqual(events, [{ name: 'breaks', pass: false, message: 'expected 4' }]);",
        },
        {
          name: 'keeps running after a failure and reports once per test',
          code: "const events = []; const run = mod.makeRunner((e) => events.push(e)); run('first', () => { throw new Error('boom'); }); run('second', () => {}); assert.equal(events.length, 2); assert.deepStrictEqual(events.map((e) => e.pass), [false, true]);",
        },
      ],
      hints: [
        'The runner closes over the injected reporter — no global state.',
        'try/catch decides which report shape to emit; both paths call reporter exactly once.',
        'Catching the failure is what lets the NEXT test still run.',
      ],
      explanation:
        'Two testing ideas meet here: the runner catches assertion throws so one failure cannot abort the whole suite, and the reporter is an injected dependency, so the tests for the runner itself just collect events in an array. That second point is a preview of the testable-design module — passing collaborators in makes even a test runner testable.',
    }),
  ]
);

export default module_('test-design', 'Designing Test Cases', [boundaries, equivalence, arrangeActAssert]);
