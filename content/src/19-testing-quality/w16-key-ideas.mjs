// Wave 16 key-idea carriers: regression-tests. Same harness idea as suiteEx (the learner's verify(candidate)
// is run against several correct implementations and several defective ones), plus the second half of the
// habit: the learner also exports the fix, which must pass their own suite and the reference checks.
import { codeEx, code } from '../_lib.mjs';

/**
 * candidates: [name, source, isCorrect][]; the reported bug is one of the defective candidates.
 * checks: assertion source run against mod[fn] (the learner's fix).
 */
function regressionEx({ slug, title, fn, report, contract, buggy, solution, candidates, checks, hints, explanation, difficulty = 2 }) {
  return codeEx({
    slug,
    title,
    difficulty,
    format: 'test-writing',
    skills: ['regression-tests', 'testing'],
    prompt:
      `**Bug report:** ${report}\n\n**Contract:** ${contract}\n\n` +
      `The current implementation is in the starter. Do the fix in the order that proves it:\n\n` +
      `1. Export \`verify(candidate)\`, a regression suite written with \`node:assert/strict\`. It must fail (throw, as a failing test does) for the current implementation, reproducing the reported bug, and for other plausible defective versions, and return normally for EVERY correct implementation, so do not pin details the contract leaves open. Assert only on observable behaviour.\n` +
      `2. Export \`${fn}\`, fixed. Your fix must pass your own suite and the reference checks.\n\n` +
      `Each test below names the kind of candidate it supplies.`,
    starter: `import assert from 'node:assert/strict';\n\n// Current implementation (buggy):\n${buggy}\n\nexport function verify(candidate) {\n  // 1. reproduce the bug report as a failing assertion\n  // 2. pin the rest of the contract the fix must not break\n}\n`,
    solution,
    tests: [
      ...candidates.map(([name, source, correct]) => ({
        name,
        input: { candidate: source, expected: correct ? 'verify returns normally' : 'verify throws (the suite fails)' },
        code: `assert.equal(typeof mod.verify, 'function', 'export a function named verify'); const candidate = ${source}; ${
          correct
            ? 'mod.verify(candidate);'
            : "assert.throws(() => mod.verify(candidate), Error, 'your suite must fail for this defective implementation');"
        }`,
      })),
      { name: `your fixed ${fn} passes your own suite`, code: `assert.equal(typeof mod.${fn}, 'function', 'export your fixed ${fn}'); mod.verify(mod.${fn});` },
      { name: `your fixed ${fn} passes the reference checks`, hidden: true, label: 'the fix meets the whole contract', code: `assert.equal(typeof mod.${fn}, 'function', 'export your fixed ${fn}'); const f = mod.${fn};\n${checks}` },
    ],
    hints,
    explanation,
  });
}

// ---------------------------------------------------------------- string-suites
export const stringSuitesExtras = [
  regressionEx({
    slug: 'regress-initials-spaces',
    title: 'Regression test: initials with extra spaces',
    fn: 'initials',
    report: "`initials('Ada  Lovelace')` (two spaces between the names) throws `TypeError: Cannot read properties of undefined (reading 'toUpperCase')`. Names pasted from spreadsheets often contain extra spaces.",
    contract: "`initials(fullName)` returns the first character of every whitespace-separated word, uppercased, joined with no separator: `initials('ada lovelace')` is `'AL'`. Leading, trailing and repeated whitespace is ignored, and a name with no words (`''` or `'   '`) gives `''`.",
    buggy: code`
      export function initials(fullName) {
        return fullName.split(' ').map((w) => w[0].toUpperCase()).join('');
      }
    `,
    solution: code`
      import assert from 'node:assert/strict';

      export function verify(candidate) {
        assert.equal(candidate('Ada  Lovelace'), 'AL');      // the reported bug
        assert.equal(candidate('ada lovelace'), 'AL');       // uppercases
        assert.equal(candidate('  grace   brewster hopper '), 'GBH');
        assert.equal(candidate(''), '');
        assert.equal(candidate('   '), '');
      }

      export function initials(fullName) {
        return fullName
          .split(/\\s+/)
          .filter(Boolean)
          .map((w) => w[0].toUpperCase())
          .join('');
      }
    `,
    candidates: [
      ['accepts the split-and-filter fix', "(s) => s.split(/\\s+/).filter(Boolean).map((w) => w[0].toUpperCase()).join('')", true],
      ['accepts the match fix', "(s) => (s.match(/\\S+/g) ?? []).map((w) => w.charAt(0).toUpperCase()).join('')", true],
      ['accepts a loop that uppercases the whole result at the end', "(s) => { let out = ''; let prev = ' '; for (const ch of s) { if (/\\s/.test(prev) && !/\\s/.test(ch)) out += ch; prev = ch; } return out.toUpperCase(); }", true],
      ['rejects the current implementation (the reported bug)', "(s) => s.split(' ').map((w) => w[0].toUpperCase()).join('')", false],
      ['rejects a fix that forgets to uppercase', "(s) => s.split(' ').filter(Boolean).map((w) => w[0]).join('')", false],
      ['rejects a fix that still crashes on leading spaces and empty names', "(s) => s.split(/\\s+/).map((w) => w[0].toUpperCase()).join('')", false],
    ],
    checks: `assert.equal(f('Ada  Lovelace'), 'AL'); assert.equal(f('ada lovelace'), 'AL'); assert.equal(f(' x '), 'X'); assert.equal(f(''), ''); assert.equal(f('\\t'), ''); assert.equal(f('a\\tb'), 'AB');`,
    hints: [
      'Start with the exact input from the report and the output the contract promises; run it against the starter and watch it fail.',
      'Then add the neighbours a quick fix could break: a lowercase name, leading and trailing spaces, and a name with no words.',
    ],
    explanation:
      'The first assertion is the bug report turned into a test: it fails on the current code for the reason reported, so it proves the fix when it turns green and will catch the bug if it ever returns. The other assertions guard the neighbours of the fix: splitting on runs of whitespace without filtering still crashes on a leading space, and filtering without uppercasing loses half of the contract. Comparing only outputs keeps the suite open to every correct implementation, including one that uppercases at the end.',
  }),
];

// ---------------------------------------------------------------- array-suites
export const arraySuitesExtras = [
  regressionEx({
    slug: 'regress-dedupe-first-wins',
    title: 'Regression test: the first duplicate must win',
    fn: 'dedupeById',
    report: "The contacts import keeps the wrong record: `dedupeById([{ id: 1, name: 'Ann' }, { id: 2, name: 'Bo' }, { id: 1, name: 'Ann (old)' }])` returns `[{ id: 1, name: 'Ann (old)' }, { id: 2, name: 'Bo' }]`. The first record for an id is the one to keep.",
    contract: '`dedupeById(records)` returns a new array with one record per `id`: the FIRST record seen for each id, in the order those first records appear. The input array must not be modified.',
    buggy: code`
      export function dedupeById(records) {
        return [...new Map(records.map((r) => [r.id, r])).values()];
      }
    `,
    solution: code`
      import assert from 'node:assert/strict';

      export function verify(candidate) {
        const input = [{ id: 1, name: 'Ann' }, { id: 2, name: 'Bo' }, { id: 1, name: 'Ann (old)' }];
        assert.deepStrictEqual(candidate(input), [{ id: 1, name: 'Ann' }, { id: 2, name: 'Bo' }]); // the report
        assert.deepStrictEqual(input, [{ id: 1, name: 'Ann' }, { id: 2, name: 'Bo' }, { id: 1, name: 'Ann (old)' }]);
        assert.deepStrictEqual(candidate([{ id: 3, n: 'c' }, { id: 1, n: 'a' }, { id: 3, n: 'x' }]), [{ id: 3, n: 'c' }, { id: 1, n: 'a' }]);
        assert.deepStrictEqual(candidate([]), []);
      }

      export function dedupeById(records) {
        const seen = new Set();
        return records.filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)));
      }
    `,
    candidates: [
      ['accepts the Set filter fix', '(rs) => { const seen = new Set(); return rs.filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true))); }', true],
      ['accepts the Map fix that checks before setting', '(rs) => { const m = new Map(); for (const r of rs) if (!m.has(r.id)) m.set(r.id, r); return [...m.values()]; }', true],
      ['accepts the findIndex fix', '(rs) => rs.filter((r, i) => rs.findIndex((x) => x.id === r.id) === i)', true],
      ['rejects the current implementation (the reported bug)', '(rs) => [...new Map(rs.map((r) => [r.id, r])).values()]', false],
      ['rejects a fix that sorts by id', '(rs) => { const seen = new Set(); return rs.filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true))).sort((a, b) => (a.id > b.id ? 1 : -1)); }', false],
      ['rejects a fix that removes duplicates from the input in place', '(rs) => { for (let i = rs.length - 1; i >= 0; i--) if (rs.findIndex((x) => x.id === rs[i].id) !== i) rs.splice(i, 1); return rs; }', false],
    ],
    checks: `const input = Object.freeze([Object.freeze({ id: 'b' }), Object.freeze({ id: 'a', v: 1 }), Object.freeze({ id: 'a', v: 2 }), Object.freeze({ id: 'b', v: 9 })]);
assert.deepStrictEqual(f(input), [{ id: 'b' }, { id: 'a', v: 1 }]);
assert.deepStrictEqual(f([]), []);
assert.notStrictEqual(f(input), input);`,
    hints: [
      'Turn the report into the first assertion with its exact input and the expected array, and check that the starter fails it.',
      'A correct-looking fix can still reorder the result or edit the caller\'s array: add an input whose ids are not in sorted order, and compare the input with a copy after the call.',
    ],
    explanation:
      'A Map keeps the position of the first insertion but the value of the last `set`, which is exactly the reported symptom, and the first assertion reproduces it. The other assertions pin what a hurried fix tends to break: an input whose first ids are not in ascending order catches the sorting fix, and checking the input afterwards catches the in-place splice. All three correct strategies pass because the suite compares outputs, not how they were produced.',
  }),
];

// ---------------------------------------------------------------- validator-suites
export const validatorSuitesExtras = [
  regressionEx({
    slug: 'regress-quantity-upper-bound',
    title: 'Regression test: the largest quantity is rejected',
    fn: 'isValidQuantity',
    report: 'Customers cannot order 99 of an item: the cart says "Enter a quantity from 1 to 99" when they type 99.',
    contract: '`isValidQuantity(q)` returns `true` when `q` is an integer from 1 to 99 inclusive, and `false` for everything else (0, negatives, 100 and above, fractions, `NaN`, strings).',
    buggy: code`
      export function isValidQuantity(q) {
        return Number.isInteger(q) && q > 0 && q < 99;
      }
    `,
    solution: code`
      import assert from 'node:assert/strict';

      export function verify(candidate) {
        assert.equal(candidate(99), true);   // the reported bug
        assert.equal(candidate(100), false); // one past the limit
        assert.equal(candidate(1), true);
        assert.equal(candidate(0), false);
        assert.equal(candidate(2.5), false);
        assert.equal(candidate('5'), false);
      }

      export function isValidQuantity(q) {
        return Number.isInteger(q) && q >= 1 && q <= 99;
      }
    `,
    candidates: [
      ['accepts the inclusive range fix', '(q) => Number.isInteger(q) && q >= 1 && q <= 99', true],
      ['accepts the typeof and modulo fix', "(q) => typeof q === 'number' && q % 1 === 0 && q > 0 && q < 100", true],
      ['rejects the current implementation (the reported bug)', '(q) => Number.isInteger(q) && q > 0 && q < 99', false],
      ['rejects a fix that moves the bound past 99', '(q) => Number.isInteger(q) && q > 0 && q <= 100', false],
      ['rejects a fix that drops the integer check', '(q) => q >= 1 && q <= 99', false],
      ['rejects a fix that breaks the lower bound', '(q) => Number.isInteger(q) && q >= 0 && q <= 99', false],
    ],
    checks: `for (const [q, want] of [[99, true], [1, true], [50, true], [100, false], [0, false], [-1, false], [1.5, false], [NaN, false], ['5', false], [Infinity, false]]) assert.equal(f(q), want, 'quantity ' + String(q));`,
    hints: [
      'The report names the input: assert `candidate(99)` is true, and run it against the starter to see it fail.',
      'A boundary fix needs both sides of the boundary pinned: 99 valid and 100 invalid, plus 1 and 0 at the other end and one fraction.',
    ],
    explanation:
      'The bug is an off-by-one at the upper boundary, so the regression test is that exact boundary value, and it fails on the current code for the reported reason. The neighbours matter as much: moving `<` to `<=` on the wrong number accepts 100, and rewriting the check without `Number.isInteger` accepts 2.5, both of which a suite with only `99` would let through. Boundary bugs come in pairs, so a regression test for one pins the value on each side.',
  }),
];

// ---------------------------------------------------------------- cart-suites
export const cartSuitesExtras = [
  regressionEx({
    slug: 'regress-discount-rounding',
    title: 'Regression test: the discounted line is a cent short',
    fn: 'lineTotal',
    report: 'A 10% discount on 3 x $3.35 shows a line total of $9.04. Finance says it must be $9.05: the discounted line total is 904.5 cents and halves round up.',
    contract: '`lineTotal(priceCents, qty, discountPct)` returns the line total in integer cents: `priceCents * qty`, reduced by `discountPct` percent (an integer from 0 to 100), rounded once at the end to the nearest cent with halves rounding up.',
    buggy: code`
      export function lineTotal(priceCents, qty, discountPct) {
        return Math.floor((priceCents * qty * (100 - discountPct)) / 100);
      }
    `,
    solution: code`
      import assert from 'node:assert/strict';

      export function verify(candidate) {
        assert.equal(candidate(335, 3, 10), 905);  // the reported bug: 904.5 rounds up
        assert.equal(candidate(999, 1, 10), 899);  // 899.1 rounds down
        assert.equal(candidate(250, 4, 0), 1000);
        assert.equal(candidate(1999, 2, 100), 0);
      }

      export function lineTotal(priceCents, qty, discountPct) {
        return Math.round((priceCents * qty * (100 - discountPct)) / 100);
      }
    `,
    candidates: [
      ['accepts the integer-math fix', '(p, q, d) => Math.round((p * q * (100 - d)) / 100)', true],
      ['accepts the subtract-the-discount fix', '(p, q, d) => { const gross = p * q; return gross - Math.ceil((gross * d - 50) / 100); }', true],
      ['rejects the current implementation (the reported bug)', '(p, q, d) => Math.floor((p * q * (100 - d)) / 100)', false],
      ['rejects a fix that rounds every unit', '(p, q, d) => Math.round((p * (100 - d)) / 100) * q', false],
      ['rejects a fix that always rounds up', '(p, q, d) => Math.ceil((p * q * (100 - d)) / 100)', false],
    ],
    checks: `for (const [args, want] of [[[335, 3, 10], 905], [[999, 1, 10], 899], [[250, 4, 0], 1000], [[1999, 2, 100], 0], [[15, 1, 10], 14], [[333, 3, 50], 500]]) assert.equal(f(...args), want, 'lineTotal(' + args.join(', ') + ')');`,
    hints: [
      'Assert the exact case from the report first (335, 3, 10 gives 905) and watch the starter return 904.',
      'Add a case whose fraction is below one half, so a fix that always rounds up fails, and one with quantity above 1, so rounding each unit fails.',
    ],
    explanation:
      'The reported line is exactly half a cent, so `Math.floor` loses it, and the first assertion reproduces that. A test with only that input cannot tell rounding from always rounding up, so 999 x 1 at 10% (899.1) pins the other direction, and quantity 3 catches rounding each unit, which drifts by a cent per unit. The second correct candidate subtracts the discount rounded half down instead of rounding the total half up; it gives the same totals, which is why the suite asserts results, not formulas.',
  }),
];
