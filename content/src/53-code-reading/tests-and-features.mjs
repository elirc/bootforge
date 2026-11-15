import { lesson, module_, codeEx, quiz, outputEx, flashcard, parsonsEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, fence } from './_cr.mjs';
import { readingTestsExtras, extendingExtras } from './w16-key-ideas.mjs';

const M = 'tests-and-features';

/** Replace exactly one occurrence of `from` in `src`, failing loudly if it is missing. */
function patch(src, from, to) {
  if (src.split(from).length !== 2) throw new Error('patch target not found exactly once: ' + from.slice(0, 60));
  return src.replace(from, () => to);
}

/**
 * A "test file" exercise: renders the test file the learner reads and the grader tests that
 * run the very same assertions against the learner's exports.
 */
function testFile(fns, file, cases) {
  const header = "import assert from 'node:assert/strict';\nimport { " + fns.join(', ') + " } from './" + file + "';\n\n";
  const body = cases.map(([name, src]) => "test('" + name + "', () => {\n" + src.split('\n').map((l) => '  ' + l).join('\n') + '\n});').join('\n\n');
  const tests = cases.map(([name, src]) => t(name, fns.map((f) => has(f)).join('') + 'const { ' + fns.join(', ') + ' } = mod;\n' + src));
  return { shown: fence(header + body), tests };
}

// ---------- Lesson 1: reading tests to learn code ----------

const SLUGIFY = testFile(['slugify'], 'slugify.js', [
  ['lowercases and joins words with hyphens', "assert.equal(slugify('Hello World'), 'hello-world');"],
  ['trims and collapses whitespace', "assert.equal(slugify('  Many   spaces here '), 'many-spaces-here');"],
  ['drops punctuation', "assert.equal(slugify('Hello, World! (2024)'), 'hello-world-2024');"],
  ['keeps hyphens but never doubles them', "assert.equal(slugify('re-use -- it'), 're-use-it');"],
  ['removes leading and trailing hyphens', "assert.equal(slugify('--Draft--'), 'draft');"],
  ['strips accents', "assert.equal(slugify('Café Crème'), 'cafe-creme');"],
  ['returns an empty string when nothing is left', "assert.equal(slugify('!!!'), '');"],
]);

const PRICE = testFile(['parsePrice'], 'price.js', [
  ['parses dollars and cents into integer cents', "assert.equal(parsePrice('$12.34'), 1234);"],
  ['allows a missing dollar sign or missing cents', "assert.equal(parsePrice('12'), 1200);\nassert.equal(parsePrice('0.5'), 50);"],
  ['ignores thousands separators and surrounding spaces', "assert.equal(parsePrice(' $1,234.50 '), 123450);"],
  ['avoids floating point drift', "assert.equal(parsePrice('19.99'), 1999);\nassert.equal(parsePrice('1.15'), 115);"],
  ['rejects more than two decimals', "assert.throws(() => parsePrice('1.234'), /invalid price/);"],
  ['rejects negatives and junk', "for (const bad of ['-5', 'abc', '', '$', '1.2.3']) {\n  assert.throws(() => parsePrice(bad), /invalid price/, bad);\n}"],
]);

const MASK = testFile(['maskCard'], 'mask.js', [
  ['masks all but the last four digits, in groups of four', "assert.equal(maskCard('4242424242424242'), '**** **** **** 4242');"],
  ['ignores spaces and hyphens in the input', "assert.equal(maskCard('4242-4242 4242-4242'), '**** **** **** 4242');"],
  ['groups are counted from the end', "assert.equal(maskCard('378282246310005'), '*** **** **** 0005');\nassert.equal(maskCard('1234567890123'), '* **** **** 0123');"],
  ['rejects fewer than 12 digits', "assert.throws(() => maskCard('4242 4242 424'), /too short/);"],
  ['rejects other characters', "assert.throws(() => maskCard('4242x4242424242424'), /invalid/);\nassert.throws(() => maskCard(''), /invalid/);"],
]);

const BACKOFF = testFile(['nextDelay'], 'backoff.js', [
  ['starts at the base delay', 'assert.equal(nextDelay(1), 100);'],
  ['doubles on each attempt', 'assert.equal(nextDelay(2), 200);\nassert.equal(nextDelay(4), 800);'],
  ['never exceeds the cap', 'assert.equal(nextDelay(20), 10000);\nassert.equal(nextDelay(3, { max: 300 }), 300);'],
  ['accepts a custom base and factor', 'assert.equal(nextDelay(3, { base: 50, factor: 3 }), 450);'],
  ['attempt 0 or less means no delay', 'assert.equal(nextDelay(0), 0);\nassert.equal(nextDelay(-2), 0);'],
  ['rejects non-integer attempts', 'assert.throws(() => nextDelay(1.5), TypeError);'],
]);

const RELATIVE = testFile(['relativeTime'], 'relative.js', [
  ['under a minute is just now', "assert.equal(relativeTime(0), 'just now');\nassert.equal(relativeTime(59), 'just now');"],
  ['minutes round down', "assert.equal(relativeTime(60), '1 minute ago');\nassert.equal(relativeTime(150), '2 minutes ago');"],
  ['hours round down', "assert.equal(relativeTime(3600), '1 hour ago');\nassert.equal(relativeTime(7199), '1 hour ago');"],
  ['days keep counting past a week', "assert.equal(relativeTime(86400 * 3), '3 days ago');\nassert.equal(relativeTime(86400 * 20), '20 days ago');"],
  ['negative ages are in the future', "assert.equal(relativeTime(-5), 'in the future');"],
]);

const DURATION = testFile(['parseDuration'], 'duration.js', [
  ['single units', "assert.equal(parseDuration('45s'), 45000);\nassert.equal(parseDuration('2h'), 7200000);\nassert.equal(parseDuration('500ms'), 500);\nassert.equal(parseDuration('1d'), 86400000);\nassert.equal(parseDuration('3m'), 180000);"],
  ['combined units, largest first', "assert.equal(parseDuration('1h30m'), 5400000);\nassert.equal(parseDuration('1d2h3m4s5ms'), 93784005);"],
  ['spaces between parts are allowed', "assert.equal(parseDuration('1h 30m'), 5400000);\nassert.equal(parseDuration(' 2m '), 120000);"],
  ['decimals are allowed', "assert.equal(parseDuration('1.5h'), 5400000);\nassert.equal(parseDuration('0.5s'), 500);"],
  ['rejects empty or unit-less input', "for (const bad of ['', '   ', 'h', '10']) assert.throws(() => parseDuration(bad), /invalid duration/, bad);"],
  ['rejects unknown units', "for (const bad of ['10x', '5sec', '1w']) assert.throws(() => parseDuration(bad), /invalid duration/, bad);"],
  ['rejects repeated or out-of-order units', "for (const bad of ['1h1h', '30m1h', '5ms1s']) assert.throws(() => parseDuration(bad), /invalid duration/, bad);"],
]);

const FORMAT_DURATION = testFile(['formatDuration'], 'duration.js', [
  ['zero is 0s', "assert.equal(formatDuration(0), '0s');"],
  ['seconds only', "assert.equal(formatDuration(45000), '45s');"],
  ['mixed units, largest first', "assert.equal(formatDuration(5400000), '1h 30m');\nassert.equal(formatDuration(93784005), '1d 2h 3m 4s');"],
  ['drops milliseconds', "assert.equal(formatDuration(1999), '1s');\nassert.equal(formatDuration(999), '0s');"],
  ['skips zero units in the middle', "assert.equal(formatDuration(3605000), '1h 5s');"],
  ['rejects negatives', 'assert.throws(() => formatDuration(-1), RangeError);'],
]);

const WRAP = testFile(['wrap'], 'wrap.js', [
  ['keeps short text on one line', "assert.equal(wrap('hello world', 20), 'hello world');"],
  ['breaks between words', "assert.equal(wrap('the quick brown fox', 10), 'the quick\\nbrown fox');"],
  ['never breaks inside a word, even a long one', "assert.equal(wrap('a supercalifragilistic word', 8), 'a\\nsupercalifragilistic\\nword');"],
  ['collapses runs of whitespace', "assert.equal(wrap('one   two\\n three', 20), 'one two three');"],
  ['a line may be exactly width long', "assert.equal(wrap('abcd efgh', 4), 'abcd\\nefgh');\nassert.equal(wrap('ab cd', 5), 'ab cd');"],
  ['empty input gives an empty string', "assert.equal(wrap('', 10), '');\nassert.equal(wrap('   ', 10), '');"],
  ['rejects a width below 1', "assert.throws(() => wrap('x', 0), RangeError);"],
]);

const readingTests = lesson('reading-tests', 'Reading Tests to Learn Code', `
## Tests are executable documentation

Documentation drifts. Tests cannot drift without failing. That makes a test file the most trustworthy description of what code is supposed to do, and often the fastest way into an unfamiliar module.

Read a test file in three passes:

1. **Names only.** The list of test names is a feature list: "trims whitespace", "rejects negatives", "is case-insensitive".
2. **Inputs and expected outputs.** Each assertion is a worked example of the contract. Edge-case tests (empty input, zero, invalid values) tell you exactly where the boundaries are.
3. **What is missing.** No test for an empty list? Then nobody has promised what happens, and you should check the code before relying on it.

Most tests follow **Arrange, Act, Assert**: set up data, call the code once, check the result. If you can find the Act line, you know which function the test is about.

### Worked example

~~~js
test('ignores thousands separators and surrounding spaces', () => {
  assert.equal(parsePrice(' $1,234.50 '), 123450);
});
test('rejects more than two decimals', () => {
  assert.throws(() => parsePrice('1.234'), /invalid price/);
});
~~~

Test 1, line 2: the input has spaces, a dollar sign, and a comma, and the output is a whole number. So the function trims, strips \`$\` and \`,\`, and returns **integer cents** (123450, not 1234.5). Test 2: three decimals are an error, and the message contains "invalid price". You have learned the return unit, the accepted formats, and the error contract without opening the implementation.

### Common mistakes

- Reading only the happy-path tests and missing the error contract.
- Trusting a test that cannot fail: an assertion inside a callback that never runs, or a missing \`await\` on an async check.
- Assuming behavior that no test pins down. Absence of a test is absence of a promise.
`, [
  quiz({
    slug: 'quiz-test-reveals', title: 'What does this test tell you?', skills: ['code-reading', 'testing'],
    prompt: 'You have not seen `slugify`, only this test. Which conclusion is justified?\n\n' + fence("assert.equal(slugify('  Hello, World!  '), 'hello-world');"),
    options: [
      'It trims, lowercases, drops punctuation, and joins words with a hyphen',
      'It replaces every character with a hyphen',
      'It removes all vowels',
      'It only works on strings without spaces, and throws a TypeError otherwise',
    ],
    answer: 0,
    hints: ['Compare the input and output character by character.'],
    explanation: 'The outer spaces vanished (trim), capitals became lowercase, `,` and `!` are gone, and the single remaining gap became `-`. One good test teaches four behaviors. It does not tell you about accents or repeated hyphens; you would need more tests for those.',
  }),
  flashcard({
    slug: 'card-tests-as-docs',
    front: 'What should you read first in an unfamiliar test file, and why?',
    back: 'The **test names**. Together they form a feature list of the module. Then read the inputs and expected outputs, then look for what no test covers.',
    explanation: 'Names give the map, assertions give exact examples, and gaps show where the contract is undefined.',
    skills: ['testing'],
  }),
  outputEx({
    slug: 'trace-mini-runner', title: 'Which tests fail?', difficulty: 2, skills: ['code-reading', 'testing'],
    prompt: 'This file contains a tiny test runner, the code under test, and four tests. Predict exactly what it prints.',
    code: code`
      const results = [];

      function test(name, fn) {
        try {
          fn();
          results.push('ok   ' + name);
        } catch (e) {
          results.push('FAIL ' + name + ': ' + e.message);
        }
      }

      function expectEqual(actual, expected) {
        if (actual !== expected) {
          throw new Error('expected ' + JSON.stringify(expected) + ', got ' + JSON.stringify(actual));
        }
      }

      function initials(name) {
        return name.split(' ').map((part) => part[0].toUpperCase()).join('');
      }

      test('two words', () => expectEqual(initials('ada lovelace'), 'AL'));
      test('extra spaces', () => expectEqual(initials('ada  lovelace'), 'AL'));
      test('one word', () => expectEqual(initials('plato'), 'P'));
      test('arrays', () => expectEqual([1], [1]));
      console.log(results.join('\\n'));
    `,
    hints: ['`"ada  lovelace".split(" ")` contains an empty string.', '`!==` compares arrays by reference.'],
    explanation: 'The double space produces an empty part, and `""[0]` is `undefined`, so calling `toUpperCase` throws a TypeError that the runner reports. The last test fails because two separate arrays are never `===`, even with the same contents. The failing tests document a real gap in `initials` and a misuse of the helper.',
  }),
  stepsEx({
    slug: 'worked-read-test-file', title: 'Learning a module from its tests', skills: ['code-reading', 'testing'],
    prompt: 'You must call `nextDelay` from a new job runner. There is no documentation, only its tests:\n\n' + BACKOFF.shown,
    steps: [
      { text: 'Pass 1, names only: there is a base delay, doubling, a cap, custom options, a "no delay" case, and an error case. That is the whole feature list.',
        question: 'From the first two tests, what are the default base and factor?', options: ['Base 100, factor 2', 'Base 200, factor 2', 'Base 100, factor 4'], answer: 0 },
      { text: 'Attempt 1 gives 100 and each attempt doubles (200, then 800 at attempt 4), so the delay is `100 * 2^(attempt - 1)`.',
        question: 'What does `nextDelay(20)` return?', options: ['10000', '52428800', 'It throws'], answer: 0 },
      { text: 'The cap test says 10000 is the default maximum, and `max` can lower it. Now look for missing promises.',
        question: 'Which behavior does **no** test pin down?', options: ['Whether the delay includes random jitter', 'What attempt 0 returns', 'What a non-integer attempt such as 1.5 does'], answer: 0 },
      { text: 'Attempt 0 and non-integers are covered. Jitter is not mentioned, and every expected value is exact, so the current code has none. If your job runner needs jitter to avoid many clients retrying at once, add it in your code or add a test-backed option here. Tests told you the contract **and** its limits.' },
    ],
    hints: ['Treat each assertion as a worked example of a formula.'],
    explanation: 'Reading names, then assertions, then gaps gives you a usable contract in minutes. The gap matters as much as the rest: exact expected values imply no randomness, which is a design fact a caller needs to know.',
  }),
  spotEx({
    slug: 'spot-vacuous-test', title: 'A test that cannot fail',
    prompt: 'This test still passes after someone breaks `load` so that it resolves `{ id: 2, name: "Ghost" }` instead of rejecting. Click the lines that make the test unable to fail.',
    code: code`
      test('rejects unknown users', async () => {
        const repo = makeRepo([{ id: 1, name: 'Ana' }]);
        const result = repo.load(2).catch((err) => err.message);
        assert.ok(result);
      });`,
    bugLines: [3, 4],
    hints: ['What is `result` without `await`?', 'Even with `await`, what would `assert.ok` accept?'],
    explanation: 'Line 3 has no `await`, so `result` is a Promise, which is always truthy. Line 4 is too weak to catch the regression: even with `await`, a resolved user object is truthy too. Use `await assert.rejects(repo.load(2), /not found/)`, or await the value and compare it exactly.',
    skills: ['debugging', 'testing'],
  }),
  parsonsEx({
    slug: 'parsons-aaa-test', title: 'Arrange, Act, Assert',
    prompt: 'Arrange the lines into a test that checks that reserving stock lowers availability.',
    lines: [
      "test('reserving stock lowers availability', () => {",
      '  const inventory = createInventory({ sku1: 5 });',
      "  inventory.reserve('sku1', 2);",
      "  const left = inventory.available('sku1');",
      '  assert.equal(left, 3);',
      '});',
    ],
    distractors: ["  assert.equal(inventory.available('sku1'), 5);"],
    hints: ['Arrange the data, act once, then assert on the result.'],
    explanation: 'Arrange creates the inventory, Act reserves two units, and Assert checks the observable result. The distractor asserts the original stock, which would either fail after the reserve or, if placed first, test nothing about reserving.',
    skills: ['testing'],
  }),
  matchEx({
    slug: 'match-test-clues', title: 'What a test reveals',
    prompt: 'Match each thing you see in a test with what it tells you about the code.',
    pairs: [
      ['`assert.throws(() => f(-1), RangeError)`', 'Negative input is rejected with a specific error type'],
      ['`assert.deepStrictEqual(f([]), [])`', 'Empty input is valid and gives an empty result'],
      ["A test named 'is case-insensitive'", 'Letter case does not change the result'],
      ['A fake clock passed into the code', 'The behavior depends on the current time'],
      ['`assert.equal(sendEmail.calls.length, 1)`', 'A collaborator must be called exactly once'],
    ],
    hints: ['Each clue is a promise the code makes.'],
    explanation: 'Tests encode decisions: error types, empty-input behavior, normalization, time dependence, and interaction counts. Reading them this way gives you the contract without reading the implementation.',
    skills: ['testing'],
  }),
  codeEx({
    slug: 'from-tests-slugify', title: 'Implement slugify from its tests',
    prompt: 'The implementation of `slugify` was lost, but its tests survived. Read them and export a `slugify(text)` that passes every one.\n\n' + SLUGIFY.shown,
    starter: S('slugify(text)'),
    solution: code`
      export function slugify(text) {
        return text
          .normalize('NFD')
          .replace(/[\\u0300-\\u036f]/g, '')
          .toLowerCase()
          .replace(/[^a-z0-9\\s-]/g, '')
          .trim()
          .replace(/[\\s-]+/g, '-')
          .replace(/^-+|-+$/g, '');
      }
    `,
    tests: SLUGIFY.tests,
    hints: ['`normalize("NFD")` splits "é" into "e" plus a combining accent you can remove.', 'Remove disallowed characters first, then turn runs of spaces and hyphens into one hyphen.', 'Trim hyphens from both ends last.'],
    explanation: 'Each test maps to one step: strip accents, lowercase, drop punctuation, collapse whitespace and hyphens, trim hyphens. Ordering matters: punctuation must go before collapsing, so `"Hello, World!"` cannot leave a stray hyphen.',
    skills: ['testing'],
  }),
  codeEx({
    slug: 'from-tests-parse-price', title: 'Implement parsePrice from its tests',
    prompt: 'Export `parsePrice(text)` that satisfies this test file.\n\n' + PRICE.shown,
    starter: S('parsePrice(text)'),
    solution: code`
      export function parsePrice(text) {
        const cleaned = text.trim().replace(/^\\$/, '').replace(/,/g, '');
        if (!/^\\d+(\\.\\d{1,2})?$/.test(cleaned)) throw new Error('invalid price: ' + text);
        const [dollars, cents = ''] = cleaned.split('.');
        return Number(dollars) * 100 + Number(cents.padEnd(2, '0'));
      }
    `,
    tests: PRICE.tests,
    hints: ['Validate the cleaned string with one regular expression before converting anything.', 'Split on `.` and treat the cents as a string, so "1.15" never goes through floating point.'],
    explanation: 'The "floating point drift" test rules out `Math.floor(Number(s) * 100)`: `1.15 * 100` is 114.99999999999999. Parsing dollars and cents as separate integer strings is exact. One anchored regex enforces the format tests at once: digits, an optional dot, and at most two decimals.',
    skills: ['testing', 'crud-validation'],
  }),
  codeEx({
    slug: 'from-tests-mask-card', title: 'Implement maskCard from its tests',
    prompt: 'Export `maskCard(input)` that satisfies this test file. Read the "groups are counted from the end" test carefully.\n\n' + MASK.shown,
    starter: S('maskCard(input)'),
    solution: code`
      export function maskCard(input) {
        const digits = input.replace(/[\\s-]/g, '');
        if (!/^\\d+$/.test(digits)) throw new Error('invalid card number');
        if (digits.length < 12) throw new Error('card number too short');
        const masked = '*'.repeat(digits.length - 4) + digits.slice(-4);
        const groups = [];
        for (let end = masked.length; end > 0; end -= 4) {
          groups.unshift(masked.slice(Math.max(0, end - 4), end));
        }
        return groups.join(' ');
      }
    `,
    tests: MASK.tests,
    hints: ['Remove spaces and hyphens, then validate digits and length.', 'Build the groups by walking backward from the end in steps of 4.'],
    explanation: 'The 15- and 13-digit tests show that grouping starts at the end, so the last four digits always form a complete group. The empty string is rejected as invalid before the length check, which matches the order the tests imply.',
    skills: ['testing'],
  }),
  codeEx({
    slug: 'from-tests-backoff', title: 'Implement nextDelay from its tests',
    prompt: 'Export `nextDelay(attempt, options)` that satisfies the test file from the worked example.\n\n' + BACKOFF.shown,
    starter: S('nextDelay(attempt, options = {})'),
    solution: code`
      export function nextDelay(attempt, { base = 100, factor = 2, max = 10000 } = {}) {
        if (!Number.isInteger(attempt)) throw new TypeError('attempt must be an integer');
        if (attempt <= 0) return 0;
        return Math.min(max, base * factor ** (attempt - 1));
      }
    `,
    tests: BACKOFF.tests,
    hints: ['Destructure the options with defaults: base 100, factor 2, max 10000.', 'Check the integer rule before the "attempt <= 0" rule.'],
    explanation: 'The tests fully determine the formula: `base * factor^(attempt-1)`, capped at `max`, with zero for non-positive attempts and a TypeError for non-integers. Defaults in the destructuring pattern keep every option independent, so `{ max: 300 }` keeps the default base and factor.',
    skills: ['testing', 'reliability'],
  }),
  codeEx({
    slug: 'from-tests-relative-time', title: 'Implement relativeTime from its tests',
    prompt: 'Export `relativeTime(seconds)`, where `seconds` is how long ago something happened. Satisfy this test file.\n\n' + RELATIVE.shown,
    starter: S('relativeTime(seconds)'),
    solution: code`
      export function relativeTime(seconds) {
        if (seconds < 0) return 'in the future';
        if (seconds < 60) return 'just now';
        const units = [['day', 86400], ['hour', 3600], ['minute', 60]];
        for (const [name, size] of units) {
          if (seconds >= size) {
            const n = Math.floor(seconds / size);
            return n + ' ' + name + (n === 1 ? '' : 's') + ' ago';
          }
        }
      }
    `,
    tests: RELATIVE.tests,
    hints: ['Check the largest unit first.', 'Pluralize only when the count is not 1.'],
    explanation: 'The tests say there is no "week" unit and that values round down, so a table of units from largest to smallest with `Math.floor` fits. The edge tests at 59 and 7199 seconds confirm the rounding direction.',
    skills: ['testing'],
  }),
  codeEx({
    slug: 'from-tests-wrap', title: 'Implement wrap from its tests',
    prompt: 'Export `wrap(text, width)`, a word-wrapper. The tests are the only specification.\n\n' + WRAP.shown,
    starter: S('wrap(text, width)'),
    solution: code`
      export function wrap(text, width) {
        if (width < 1) throw new RangeError('width must be at least 1');
        const words = text.split(/\\s+/).filter(Boolean);
        const lines = [];
        let current = '';
        for (const word of words) {
          if (current === '') current = word;
          else if (current.length + 1 + word.length <= width) current += ' ' + word;
          else {
            lines.push(current);
            current = word;
          }
        }
        if (current) lines.push(current);
        return lines.join('\\n');
      }
    `,
    tests: WRAP.tests,
    hints: ['Split on any whitespace and drop empty strings.', 'Add a word to the current line only if the line plus a space plus the word fits.', 'A word longer than the width still gets its own line.'],
    explanation: 'The tests settle every judgment call: lines may be exactly `width` long (`<=`), long words are never split, and all whitespace, including newlines, collapses to single spaces. Without the "long word" test you could not know whether to split words or overflow.',
    skills: ['testing'],
  }),
  ...readingTestsExtras,
  codeEx({
    slug: 'from-tests-parse-duration', title: 'Challenge: implement parseDuration from its tests', difficulty: 3,
    prompt: 'Export `parseDuration(text)`, which converts a duration string to milliseconds. Every rule is in the tests, including the error cases.\n\n' + DURATION.shown,
    starter: S('parseDuration(text)'),
    solution: code`
      const UNITS = { d: 86400000, h: 3600000, m: 60000, s: 1000, ms: 1 };
      const ORDER = ['d', 'h', 'm', 's', 'ms'];

      export function parseDuration(text) {
        const input = text.trim();
        if (!input) throw new Error('invalid duration: ' + text);
        const part = /(\\d+(?:\\.\\d+)?)\\s*(ms|d|h|m|s)\\s*/y;
        let total = 0;
        let lastRank = -1;
        let pos = 0;
        while (pos < input.length) {
          part.lastIndex = pos;
          const m = part.exec(input);
          if (!m) throw new Error('invalid duration: ' + text);
          const rank = ORDER.indexOf(m[2]);
          if (rank <= lastRank) throw new Error('invalid duration: ' + text);
          lastRank = rank;
          total += Number(m[1]) * UNITS[m[2]];
          pos = part.lastIndex;
        }
        return Math.round(total);
      }
    `,
    tests: DURATION.tests,
    hints: ['Parse number-unit pairs repeatedly from the current position; the whole string must be consumed.', 'Put `ms` before `m` and `s` in the alternation, or `500ms` will parse as minutes.', 'Give each unit a rank; each new unit must have a higher rank than the last. That rejects both repeats and wrong order.'],
    explanation: 'The tests define a small grammar: one or more number-unit pairs, units strictly descending, optional spaces. A sticky regex (`y` flag) matches only at the current position, so any leftover junk fails. One rank check covers both "repeated" and "out of order", which the tests group together for exactly that reason.',
    skills: ['testing'],
  }),
  codeEx({
    slug: 'from-tests-format-duration', title: 'Implement formatDuration from its tests',
    reviewOf: ref(M, 'reading-tests', 'from-tests-parse-duration'),
    prompt: 'The same module needs the reverse direction. Export `formatDuration(ms)` that satisfies this test file.\n\n' + FORMAT_DURATION.shown,
    starter: S('formatDuration(ms)'),
    solution: code`
      const UNITS = [['d', 86400000], ['h', 3600000], ['m', 60000], ['s', 1000]];

      export function formatDuration(ms) {
        if (ms < 0) throw new RangeError('duration must be >= 0');
        let rest = Math.floor(ms / 1000) * 1000;
        const parts = [];
        for (const [unit, size] of UNITS) {
          const n = Math.floor(rest / size);
          if (n > 0) parts.push(n + unit);
          rest -= n * size;
        }
        return parts.length ? parts.join(' ') : '0s';
      }
    `,
    tests: FORMAT_DURATION.tests,
    hints: ['Drop the milliseconds first, then peel off days, hours, minutes, and seconds.', 'Skip units whose count is 0, but return "0s" when nothing is left.'],
    explanation: 'The tests pin down three decisions: milliseconds are truncated (not rounded), zero units are skipped anywhere, and an empty result becomes `"0s"`. Note the asymmetry with `parseDuration`: formatting cannot produce `ms`, so the two are not perfect inverses, which a reader learns only from the tests.',
    skills: ['testing'],
  }),
]);

// ---------- Lesson 2: adding a feature to an existing module ----------

const DISCOUNT_STARTER = code`
  // Each rule: { code, applies(cart), amount(cart) }, amounts in cents.
  const RULES = [
    {
      code: 'TENOFF',
      applies: (cart) => subtotal(cart) >= 5000,
      amount: () => 1000,
    },
    {
      code: 'HALFSHIP',
      applies: (cart) => cart.shipping > 0,
      amount: (cart) => Math.floor(cart.shipping / 2),
    },
  ];

  export function subtotal(cart) {
    return cart.items.reduce((sum, item) => sum + item.price * item.qty, 0);
  }

  export function listCodes() {
    return RULES.map((rule) => rule.code);
  }

  // Only one code can be used: pick the applicable one worth the most.
  // On a tie, the rule listed first wins.
  export function bestDiscount(cart, codes) {
    let best = { code: null, amount: 0 };
    for (const rule of RULES) {
      if (!codes.includes(rule.code) || !rule.applies(cart)) continue;
      const amount = rule.amount(cart);
      if (amount > best.amount) best = { code: rule.code, amount };
    }
    return best;
  }
`;

const TASKS_STARTER = code`
  const COMPARATORS = {
    due: (a, b) => compareDue(a, b),
    title: (a, b) => a.title.localeCompare(b.title),
  };

  // Tasks without a due date (due === null) sort last.
  // Dates are 'YYYY-MM-DD' strings, so string comparison orders them.
  function compareDue(a, b) {
    if (a.due === b.due) return 0;
    if (a.due === null) return 1;
    if (b.due === null) return -1;
    return a.due < b.due ? -1 : 1;
  }

  export function sortTasks(tasks, by = 'due') {
    const compare = COMPARATORS[by];
    if (!compare) throw new Error('unknown sort: ' + by);
    return [...tasks].sort(compare);
  }

  export function sortOptions() {
    return Object.keys(COMPARATORS);
  }
`;

const REDUCER_STARTER = code`
  export const initialState = { items: [] };

  export function cartReducer(state, action) {
    switch (action.type) {
      case 'ADD_ITEM': {
        const existing = state.items.find((i) => i.id === action.id);
        if (existing) {
          return {
            ...state,
            items: state.items.map((i) => (i.id === action.id ? { ...i, qty: i.qty + 1 } : i)),
          };
        }
        return { ...state, items: [...state.items, { id: action.id, qty: 1 }] };
      }
      case 'REMOVE_ITEM':
        return { ...state, items: state.items.filter((i) => i.id !== action.id) };
      default:
        return state;
    }
  }
`;

const REPORT_STARTER = code`
  // rows: [{ name, count, revenue }], revenue in cents
  const FORMATTERS = {
    text(rows) {
      return rows.map((r) => r.name + ': ' + r.count + ' sold, ' + money(r.revenue)).join('\\n');
    },
    csv(rows) {
      const lines = rows.map((r) => [csvCell(r.name), r.count, (r.revenue / 100).toFixed(2)].join(','));
      return ['name,count,revenue', ...lines].join('\\n');
    },
  };

  function money(cents) {
    return '$' + (cents / 100).toFixed(2);
  }

  function csvCell(value) {
    return /[",\\n]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value;
  }

  export function formatReport(rows, format = 'text') {
    const formatter = FORMATTERS[format];
    if (!formatter) throw new Error('unknown format: ' + format);
    return formatter(rows);
  }

  export function formats() {
    return Object.keys(FORMATTERS);
  }
`;

const VALIDATE_STARTER = code`
  // schema: { field: ['required', 'minLength:3', ...] }
  const RULES = {
    required: (value) => (value === undefined || value === null || value === '' ? 'is required' : null),
    minLength: (value, n) => (typeof value === 'string' && value.length < Number(n) ? 'must be at least ' + n + ' characters' : null),
    email: (value) => (typeof value === 'string' && /^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(value) ? null : 'must be an email'),
  };

  const isEmpty = (value) => value === undefined || value === null || value === '';

  // Returns { field: 'field message' } with the first failing rule per field.
  export function validate(data, schema) {
    const errors = {};
    for (const [field, rules] of Object.entries(schema)) {
      for (const spec of rules) {
        const [name, arg] = spec.split(':');
        const rule = RULES[name];
        if (!rule) throw new Error('unknown rule: ' + name);
        const value = data[field];
        if (name !== 'required' && isEmpty(value)) continue; // optional and empty: skip other rules
        const message = rule(value, arg);
        if (message) {
          errors[field] = field + ' ' + message;
          break;
        }
      }
    }
    return errors;
  }
`;

const ORDERS_STARTER = code`
  // orders: [{ id, status, totalCents }], sorted by id ascending
  export function listOrders(orders, { status } = {}) {
    const matching = status ? orders.filter((o) => o.status === status) : orders;
    return { items: matching.map(toSummary) };
  }

  export function findOrder(orders, id) {
    const order = orders.find((o) => o.id === id);
    return order ? toSummary(order) : null;
  }

  function toSummary(order) {
    return { id: order.id, status: order.status, total: '$' + (order.totalCents / 100).toFixed(2) };
  }
`;

const EDITOR_STARTER = code`
  export function createEditor(initial = '') {
    let text = initial;

    const commands = {
      insert({ at, value }) {
        text = text.slice(0, at) + value + text.slice(at);
      },
      delete({ at, length }) {
        text = text.slice(0, at) + text.slice(at + length);
      },
    };

    return {
      apply(cmd) {
        const run = commands[cmd.type];
        if (!run) throw new Error('unknown command: ' + cmd.type);
        run(cmd);
        return text;
      },
      text: () => text,
    };
  }
`;

const LEDGER_STARTER = code`
  export function createLedger() {
    const entries = [];
    let nextId = 1;

    function post({ account, cents, memo = '' }) {
      if (!Number.isInteger(cents) || cents === 0) throw new Error('cents must be a non-zero integer');
      const entry = { id: nextId++, account, cents, memo };
      entries.push(entry);
      return { ...entry };
    }

    function balance(account) {
      return entries.filter((e) => e.account === account).reduce((sum, e) => sum + e.cents, 0);
    }

    function history(account) {
      return entries.filter((e) => e.account === account).map((e) => ({ ...e }));
    }

    return { post, balance, history };
  }
`;

const extending = lesson('extending-modules', 'Adding a Feature to an Existing Module', `
## Fit in before you add

Most of your work in a real codebase is not writing new modules. It is adding one more case to a module someone else wrote. The goal is a change that looks as if the original author made it.

1. **Find the seam.** Look for where similar features already live: a rules table, a \`switch\`, a map of handlers, a list of formatters. A new feature usually belongs next to its siblings.
2. **Copy the pattern.** Use the same shape, naming, and error style as the existing entries. If every rule is \`{ code, applies, amount }\`, yours is too.
3. **Respect the module's invariants and contracts.** Does the module promise immutability? Tie-breaking? A specific error message?
4. **Keep the existing tests green** and add tests for the new behavior, including its edge cases.

### Worked example

~~~js
const RULES = [
  { code: 'TENOFF', applies: (cart) => subtotal(cart) >= 5000, amount: () => 1000 },
  { code: 'HALFSHIP', applies: (cart) => cart.shipping > 0, amount: (cart) => Math.floor(cart.shipping / 2) },
];
~~~

The task is "add a BULK code worth 10% off orders of 10 or more items". Reading the module first shows that \`bestDiscount\` loops over \`RULES\` and \`listCodes\` maps over it. So the whole feature is one more entry:

~~~js
{
  code: 'BULK',
  applies: (cart) => cart.items.reduce((n, item) => n + item.qty, 0) >= 10,
  amount: (cart) => Math.floor(subtotal(cart) / 10),
},
~~~

It reuses \`subtotal\`, rounds down like \`HALFSHIP\`, and appears in \`listCodes\` automatically. No \`if (code === 'BULK')\` sprinkled through \`bestDiscount\`.

### Common mistakes

- Adding a special case in the caller instead of an entry in the table, so the next reader finds the feature in two places.
- Ignoring a contract in a comment, such as "on a tie, the rule listed first wins", and placing your entry where it changes old results.
- Mutating state in a module where everything else is immutable.
- Forgetting a \`return\` or \`break\` in a new \`switch\` case, so it falls through into the next one.
`, [
  quiz({
    slug: 'quiz-find-seam', title: 'Where does the feature go?', skills: ['code-reading'],
    prompt: 'A report module has `const FORMATTERS = { text(rows) {...}, csv(rows) {...} }` and `formatReport(rows, format)` looks up `FORMATTERS[format]`. You need a Markdown format. Where should it go?',
    options: [
      'A new `markdown(rows)` entry in `FORMATTERS`',
      'An `if (format === "markdown")` branch at the top of `formatReport`',
      'A separate `formatMarkdownReport` function that callers must know about',
      'Inside the `csv` formatter, behind a flag',
    ],
    answer: 0,
    hints: ['How did the author add the existing two formats?'],
    explanation: 'The lookup table is the seam: each format is one entry, and both `formatReport` and any `formats()` listing pick it up automatically. A special branch would work, but it splits the feature across two patterns.',
  }),
  flashcard({
    slug: 'card-follow-pattern',
    front: 'Before adding a feature to an existing module, what should you look for?',
    back: 'The **seam**: where similar features already live (a table, a switch, a handler map), and the pattern they follow. Add yours in the same place and the same shape.',
    explanation: 'Following the existing pattern keeps the module readable for the next person, who will look for your feature next to its siblings.',
    skills: ['code-reading'],
  }),
  outputEx({
    slug: 'trace-pipeline-hooks', title: 'Hooks run in which order?', difficulty: 2, skills: ['code-reading', 'higher-order-functions'],
    prompt: 'Before adding a hook to this pipeline, trace how hooks are ordered. Predict exactly what it prints.',
    code: code`
      function createPipeline() {
        const hooks = { before: [], after: [] };
        return {
          use(stage, name, fn) {
            hooks[stage].push({ name, fn });
            return this;
          },
          run(input) {
            let value = input;
            const trail = [];
            for (const h of hooks.before) { value = h.fn(value); trail.push(h.name); }
            value = value.trim();
            trail.push('core');
            for (const h of hooks.after) { value = h.fn(value); trail.push(h.name); }
            return { value, trail: trail.join(' > ') };
          },
        };
      }

      const p = createPipeline()
        .use('after', 'shout', (s) => s.toUpperCase())
        .use('before', 'pad', (s) => '  ' + s + '  ')
        .use('after', 'bang', (s) => s + '!')
        .use('before', 'squash', (s) => s.replace(/(\\w)\\1+/g, '$1'));

      const r = p.run('hello');
      console.log(r.value);
      console.log(r.trail);
    `,
    hints: ['Hooks are grouped by stage, then run in registration order within the stage.', '`squash` collapses repeated letters, so "ll" becomes "l".'],
    explanation: 'Registration order only matters within a stage: all `before` hooks run, then the core `trim`, then all `after` hooks. So `pad` and `squash` produce `"  helo  "`, the core trims it, and `shout` and `bang` give `HELO!`. A new hook that must run before trimming belongs in `before`.',
  }),
  stepsEx({
    slug: 'worked-add-rule', title: 'Adding a rule without breaking ties', skills: ['code-reading'],
    prompt: 'You are adding a `BULK` code (10% off for 10 or more items) to the discount module from the lesson. `bestDiscount` uses `if (amount > best.amount)` and its comment says "On a tie, the rule listed first wins."',
    steps: [
      { text: 'First, read how codes are chosen: `bestDiscount` walks `RULES` in order and keeps the largest amount. Strict `>` means an equal amount found later does not replace the earlier one.',
        question: 'A cart qualifies for TENOFF (1000) and BULK (also exactly 1000). Which wins if BULK is added at the **start** of `RULES`?', options: ['BULK', 'TENOFF', 'Whichever code the customer typed first'], answer: 0 },
      { text: 'Listed first wins, so putting BULK at the start would change the result for existing tie cases from TENOFF to BULK. That is a behavior change nobody asked for.',
        question: 'Where should BULK go to keep every old result the same?', options: ['At the end of `RULES`', 'At the start of `RULES`', 'In a separate array checked first'], answer: 0 },
      { text: 'Appending keeps every existing tie resolving the same way, and `listCodes()` will show BULK last. Next, decide how to round 10%.',
        question: 'How should the amount be rounded to match the existing rules?', options: ['Down with `Math.floor`, like HALFSHIP', 'Up with `Math.ceil`', 'Not at all; return the fractional cents'], answer: 0 },
      { text: 'HALFSHIP rounds down, and amounts are integer cents, so BULK uses `Math.floor(subtotal(cart) / 10)`. Finally, add tests: BULK applies at exactly 10 items, not at 9, and the old TENOFF tie case still picks TENOFF.' },
    ],
    hints: ['Read the tie-breaking comment before you choose where the new entry goes.'],
    explanation: 'Even a one-entry change has to respect the module\'s contract. Here the contract is the tie-breaking order, and the safe placement is the end of the table. Matching the rounding of the existing rules keeps amounts consistent.',
  }),
  spotEx({
    slug: 'spot-new-case-fallthrough', title: 'Archiving also completes',
    prompt: 'A developer added an `archive` action. Now dispatching `{ type: "archive", id: 2 }` marks task 2 as archived **and** flips its `done` flag. Click the line that causes it.',
    code: code`
      function taskReducer(state, action) {
        switch (action.type) {
          case 'add':
            return [...state, { id: action.id, title: action.title, done: false }];
          case 'archive':
            state = state.map((t) => (t.id === action.id ? { ...t, archived: true } : t));
          case 'toggle':
            return state.map((t) => (t.id === action.id ? { ...t, done: !t.done } : t));
          default:
            return state;
        }
      }`,
    bugLines: [6],
    hints: ['What happens after line 6 finishes? There is no `return` or `break`.'],
    explanation: 'The `archive` case assigns to `state` but never returns, so execution falls through into the `toggle` case, which flips `done`. Every other case in this reducer returns its new state, and line 6 should do the same: `return state.map(...)`.',
    skills: ['debugging', 'reducers'],
  }),
  parsonsEx({
    slug: 'parsons-add-paging', title: 'Add paging to a list function',
    prompt: 'Arrange the lines into a version of `listOrders` that adds a `limit` (default 20) and returns `nextCursor`: the id of the last item on the page when more items remain, otherwise `null`.',
    lines: [
      'function listOrders(orders, { status, limit = 20 } = {}) {',
      '  const matching = status ? orders.filter((o) => o.status === status) : orders;',
      '  const page = matching.slice(0, limit);',
      '  const more = matching.length > page.length;',
      '  return { items: page, nextCursor: more ? page[page.length - 1].id : null };',
      '}',
    ],
    distractors: ['  const page = orders.slice(0, limit);'],
    hints: ['The status filter must apply before paging.'],
    explanation: 'The existing filter stays first, so paging works on the matching orders only. The distractor pages over all orders, which would mix statuses into the page. `more` compares the page with everything that matched.',
    skills: ['pagination'],
  }),
  codeEx({
    slug: 'extend-discount-rules', title: 'Add a BULK discount',
    prompt: 'Add a `BULK` code to this module: it applies when the cart has **10 or more items in total** (sum of `qty`) and is worth 10% of the subtotal, rounded down. Follow the existing pattern, and keep every existing behavior, including tie-breaking. `listCodes()` must return `["TENOFF", "HALFSHIP", "BULK"]`.',
    starter: DISCOUNT_STARTER,
    solution: patch(DISCOUNT_STARTER,
      "    amount: (cart) => Math.floor(cart.shipping / 2),\n  },\n];",
      "    amount: (cart) => Math.floor(cart.shipping / 2),\n  },\n  {\n    code: 'BULK',\n    applies: (cart) => cart.items.reduce((n, item) => n + item.qty, 0) >= 10,\n    amount: (cart) => Math.floor(subtotal(cart) / 10),\n  },\n];",
    ),
    tests: [
      t('existing codes still work', `${has('bestDiscount')}
        const cart = { items: [{ price: 3000, qty: 2 }], shipping: 900 };
        assert.deepStrictEqual(mod.bestDiscount(cart, ['TENOFF']), { code: 'TENOFF', amount: 1000 });
        assert.deepStrictEqual(mod.bestDiscount(cart, ['HALFSHIP']), { code: 'HALFSHIP', amount: 450 });
        assert.deepStrictEqual(mod.bestDiscount(cart, []), { code: null, amount: 0 });`),
      t('BULK applies at 10 items, not 9', `${has('bestDiscount')}
        const ten = { items: [{ price: 999, qty: 4 }, { price: 1, qty: 6 }], shipping: 0 };
        assert.deepStrictEqual(mod.bestDiscount(ten, ['BULK']), { code: 'BULK', amount: 400 });
        const nine = { items: [{ price: 999, qty: 9 }], shipping: 0 };
        assert.deepStrictEqual(mod.bestDiscount(nine, ['BULK']), { code: null, amount: 0 });`),
      t('ties still go to the rule listed first', `${has('bestDiscount')}
        const cart = { items: [{ price: 1000, qty: 10 }], shipping: 0 };
        assert.deepStrictEqual(mod.bestDiscount(cart, ['BULK', 'TENOFF']), { code: 'TENOFF', amount: 1000 });
        const big = { items: [{ price: 2000, qty: 10 }], shipping: 0 };
        assert.deepStrictEqual(mod.bestDiscount(big, ['TENOFF', 'BULK']), { code: 'BULK', amount: 2000 });`),
      t('listCodes includes BULK last', `${has('listCodes')}
        assert.deepStrictEqual(mod.listCodes(), ['TENOFF', 'HALFSHIP', 'BULK']);`),
    ],
    hints: ['The whole feature is one new entry in `RULES`.', 'Add it at the end of the array so ties resolve as before.'],
    explanation: 'Because `bestDiscount` and `listCodes` both work from `RULES`, a single appended entry is the complete feature. Appending preserves the documented tie-breaking, so a cart where TENOFF and BULK are both worth 1000 still gets TENOFF.',
  }),
  codeEx({
    slug: 'extend-task-sort', title: 'Add a priority sort',
    prompt: 'Add a `priority` sort option to this module. Order: `"high"`, then `"medium"`, then `"low"`; a task with no `priority` field counts as `"low"`. Break ties by due date using the existing rules (no due date last), then by title. `sortOptions()` must list `"priority"` after the existing options.',
    starter: TASKS_STARTER,
    solution: patch(TASKS_STARTER,
      "  title: (a, b) => a.title.localeCompare(b.title),\n};",
      "  title: (a, b) => a.title.localeCompare(b.title),\n  priority: (a, b) => rank(a) - rank(b) || compareDue(a, b) || a.title.localeCompare(b.title),\n};\n\nconst PRIORITY_RANK = { high: 0, medium: 1, low: 2 };\nconst rank = (task) => PRIORITY_RANK[task.priority ?? 'low'];",
    ),
    tests: [
      t('existing sorts still work', `${has('sortTasks')}
        const tasks = [{ title: 'b', due: null }, { title: 'a', due: '2024-05-02' }, { title: 'c', due: '2024-05-01' }];
        assert.deepStrictEqual(mod.sortTasks(tasks).map((x) => x.title), ['c', 'a', 'b']);
        assert.deepStrictEqual(mod.sortTasks(tasks, 'title').map((x) => x.title), ['a', 'b', 'c']);
        assert.throws(() => mod.sortTasks(tasks, 'size'), /unknown sort/);`),
      t('priority order with ties broken by due date, then title', `${has('sortTasks')}
        const tasks = [
          { title: 'write docs', due: '2024-06-01', priority: 'low' },
          { title: 'fix login', due: null, priority: 'high' },
          { title: 'deploy', due: '2024-05-20', priority: 'high' },
          { title: 'review', due: '2024-05-25', priority: 'medium' },
          { title: 'archive', due: '2024-06-01' },
          { title: 'alpha', due: '2024-05-20', priority: 'high' },
        ];
        assert.deepStrictEqual(mod.sortTasks(tasks, 'priority').map((x) => x.title), ['alpha', 'deploy', 'fix login', 'review', 'archive', 'write docs']);`),
      t('does not mutate and is listed', `${has('sortTasks')}${has('sortOptions')}
        const tasks = [{ title: 'x', due: null, priority: 'low' }, { title: 'y', due: null, priority: 'high' }];
        mod.sortTasks(tasks, 'priority');
        assert.equal(tasks[0].title, 'x');
        assert.deepStrictEqual(mod.sortOptions(), ['due', 'title', 'priority']);`),
    ],
    hints: ['Add one comparator to `COMPARATORS`; map priority names to numbers.', 'Chain comparisons with `||`: a non-zero result decides, zero falls through to the next rule.', 'Reuse `compareDue` for the tie-break instead of rewriting date logic.'],
    explanation: 'The new comparator lives next to its siblings and reuses `compareDue`, so "no due date sorts last" stays defined in one place. Chaining with `||` reads as a list of tie-breakers. Because `sortTasks` already copies the array, the new option inherits the no-mutation guarantee for free.',
  }),
  codeEx({
    slug: 'extend-reducer', title: 'Add a SET_QTY action',
    prompt: 'Add a `SET_QTY` action `{ type: "SET_QTY", id, qty }` to this reducer. Rules: a `qty` of 0 or less removes the item; a non-integer `qty` or an unknown `id` returns the **same** state object unchanged; otherwise set the item\'s quantity. Like the existing cases, never mutate the previous state.',
    starter: REDUCER_STARTER,
    solution: patch(REDUCER_STARTER,
      "    default:\n      return state;",
      "    case 'SET_QTY': {\n      if (!Number.isInteger(action.qty)) return state;\n      if (!state.items.some((i) => i.id === action.id)) return state;\n      if (action.qty <= 0) return { ...state, items: state.items.filter((i) => i.id !== action.id) };\n      return { ...state, items: state.items.map((i) => (i.id === action.id ? { ...i, qty: action.qty } : i)) };\n    }\n    default:\n      return state;",
    ),
    tests: [
      t('existing actions still work', `${has('cartReducer')}
        let s = mod.cartReducer(mod.initialState, { type: 'ADD_ITEM', id: 'a' });
        s = mod.cartReducer(s, { type: 'ADD_ITEM', id: 'a' });
        s = mod.cartReducer(s, { type: 'ADD_ITEM', id: 'b' });
        assert.deepStrictEqual(s.items, [{ id: 'a', qty: 2 }, { id: 'b', qty: 1 }]);
        assert.deepStrictEqual(mod.cartReducer(s, { type: 'REMOVE_ITEM', id: 'a' }).items, [{ id: 'b', qty: 1 }]);`),
      t('SET_QTY sets and removes', `${has('cartReducer')}
        const s = { items: [{ id: 'a', qty: 2 }, { id: 'b', qty: 1 }] };
        assert.deepStrictEqual(mod.cartReducer(s, { type: 'SET_QTY', id: 'b', qty: 5 }).items, [{ id: 'a', qty: 2 }, { id: 'b', qty: 5 }]);
        assert.deepStrictEqual(mod.cartReducer(s, { type: 'SET_QTY', id: 'a', qty: 0 }).items, [{ id: 'b', qty: 1 }]);
        assert.deepStrictEqual(mod.cartReducer(s, { type: 'SET_QTY', id: 'a', qty: -3 }).items, [{ id: 'b', qty: 1 }]);`),
      t('invalid input returns the same state', `${has('cartReducer')}
        const s = { items: [{ id: 'a', qty: 2 }] };
        assert.equal(mod.cartReducer(s, { type: 'SET_QTY', id: 'zzz', qty: 3 }), s);
        assert.equal(mod.cartReducer(s, { type: 'SET_QTY', id: 'a', qty: 1.5 }), s);
        assert.equal(mod.cartReducer(s, { type: 'SET_QTY', id: 'a', qty: '4' }), s);`),
      t('never mutates', `${has('cartReducer')}
        const item = { id: 'a', qty: 2 };
        const s = Object.freeze({ items: Object.freeze([Object.freeze(item)]) });
        const next = mod.cartReducer(s, { type: 'SET_QTY', id: 'a', qty: 7 });
        assert.deepStrictEqual(next.items, [{ id: 'a', qty: 7 }]);
        assert.equal(item.qty, 2);`),
    ],
    hints: ['Add a new `case` with its own block and make every path `return`.', 'Check the invalid cases first and return `state` itself.', 'Use `filter` and `map` with spreads, like the other cases.'],
    explanation: 'The new case follows the existing style: block scope, early returns, and spread-based copies. Returning the same object for no-op actions matters in reducer-based UIs, because an unchanged reference tells the view nothing needs to re-render.',
    skills: ['reducers', 'immutability'],
  }),
  codeEx({
    slug: 'extend-report-format', title: 'Add a Markdown report',
    prompt: 'Add a `markdown` format to this report module. Output, one line each, joined with `\\n`:\n\n- header `| Product | Sold | Revenue |`\n- separator `| --- | ---: | ---: |`\n- one row per item: `| <name> | <count> | $<dollars> |`, with any `|` inside a name escaped as `\\|`\n\nWith no rows, output only the header and separator. `formats()` must list it after `csv`. Reuse the module\'s existing helpers where they fit.',
    starter: REPORT_STARTER,
    solution: patch(REPORT_STARTER,
      "    return ['name,count,revenue', ...lines].join('\\n');\n  },\n};",
      "    return ['name,count,revenue', ...lines].join('\\n');\n  },\n  markdown(rows) {\n    const lines = rows.map((r) => '| ' + r.name.replace(/\\|/g, '\\\\|') + ' | ' + r.count + ' | ' + money(r.revenue) + ' |');\n    return ['| Product | Sold | Revenue |', '| --- | ---: | ---: |', ...lines].join('\\n');\n  },\n};",
    ),
    tests: [
      t('existing formats still work', `${has('formatReport')}
        const rows = [{ name: 'Mug, large', count: 3, revenue: 4500 }];
        assert.equal(mod.formatReport(rows), 'Mug, large: 3 sold, $45.00');
        assert.equal(mod.formatReport(rows, 'csv'), 'name,count,revenue\\n"Mug, large",3,45.00');
        assert.throws(() => mod.formatReport(rows, 'pdf'), /unknown format/);`),
      t('markdown table', `${has('formatReport')}
        const rows = [{ name: 'Mug', count: 3, revenue: 4500 }, { name: 'Tea | green', count: 10, revenue: 1999 }];
        assert.equal(mod.formatReport(rows, 'markdown'), [
          '| Product | Sold | Revenue |',
          '| --- | ---: | ---: |',
          '| Mug | 3 | $45.00 |',
          '| Tea \\\\| green | 10 | $19.99 |',
        ].join('\\n'));`),
      t('empty report and listing', `${has('formatReport')}${has('formats')}
        assert.equal(mod.formatReport([], 'markdown'), '| Product | Sold | Revenue |\\n| --- | ---: | ---: |');
        assert.deepStrictEqual(mod.formats(), ['text', 'csv', 'markdown']);`),
    ],
    hints: ['Add a `markdown(rows)` entry to `FORMATTERS`, after `csv`.', 'The existing `money` helper already formats `$45.00`.', 'Escape with `name.replace(/\\|/g, "\\\\|")`.'],
    explanation: 'The new formatter sits in the table with its siblings and reuses `money`, so currency formatting stays consistent across formats. Escaping `|` is the Markdown equivalent of the CSV quoting the module already does: every output format has its own special characters.',
  }),
  codeEx({
    slug: 'extend-validation-rules', title: 'Add two validation rules',
    prompt: 'Add two rules to this validator, following the pattern of the existing ones:\n\n- `integer` → message `"must be a whole number"` unless the value is an integer number\n- `oneOf:a|b|c` → message `"must be one of a, b, c"` unless the value is one of the listed strings\n\nThe existing behavior must not change: empty optional fields skip every rule except `required`, and only the first failing rule per field is reported.',
    starter: VALIDATE_STARTER,
    solution: patch(VALIDATE_STARTER,
      "  email: (value) => (typeof value === 'string' && /^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(value) ? null : 'must be an email'),\n};",
      "  email: (value) => (typeof value === 'string' && /^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(value) ? null : 'must be an email'),\n  integer: (value) => (Number.isInteger(value) ? null : 'must be a whole number'),\n  oneOf: (value, list) => {\n    const allowed = list.split('|');\n    return allowed.includes(value) ? null : 'must be one of ' + allowed.join(', ');\n  },\n};",
    ),
    tests: [
      t('existing rules still work', `${has('validate')}
        const schema = { name: ['required', 'minLength:3'], email: ['email'] };
        assert.deepStrictEqual(mod.validate({ name: 'Al', email: 'nope' }, schema), { name: 'name must be at least 3 characters', email: 'email must be an email' });
        assert.deepStrictEqual(mod.validate({ name: 'Alma' }, schema), {});
        assert.deepStrictEqual(mod.validate({}, schema), { name: 'name is required' });`),
      t('integer', `${has('validate')}
        const schema = { qty: ['required', 'integer'] };
        assert.deepStrictEqual(mod.validate({ qty: 3 }, schema), {});
        assert.deepStrictEqual(mod.validate({ qty: 2.5 }, schema), { qty: 'qty must be a whole number' });
        assert.deepStrictEqual(mod.validate({ qty: '3' }, schema), { qty: 'qty must be a whole number' });`),
      t('oneOf', `${has('validate')}
        const schema = { size: ['oneOf:s|m|l'] };
        assert.deepStrictEqual(mod.validate({ size: 'm' }, schema), {});
        assert.deepStrictEqual(mod.validate({ size: 'xl' }, schema), { size: 'size must be one of s, m, l' });
        assert.deepStrictEqual(mod.validate({}, schema), {}, 'optional and empty: skipped');`),
      t('first failing rule wins', `${has('validate')}
        const schema = { plan: ['required', 'oneOf:free|pro', 'minLength:10'] };
        assert.deepStrictEqual(mod.validate({ plan: 'gold' }, schema), { plan: 'plan must be one of free, pro' });`),
    ],
    hints: ['Each rule receives `(value, arg)`; for `oneOf` the arg is the text after the colon.', 'Split the arg on `|` and join with `", "` for the message.'],
    explanation: 'The `validate` loop already parses `name:arg`, skips empty optional values, and stops at the first failure, so new rules only need to implement `(value, arg) => message | null`. Reading the loop first tells you that the rules never see empty values, which is why `integer` does not need its own emptiness check.',
    skills: ['crud-validation'],
  }),
  codeEx({
    slug: 'extend-list-paging', title: 'Add cursor paging',
    prompt: 'Extend `listOrders(orders, options)` with cursor paging while keeping the existing status filter and summary shape. New options: `limit` (default 20, capped at 100) and `after` (an order id; return only orders with a larger id). Return `{ items, nextCursor }`, where `nextCursor` is the id of the last returned order if more matching orders remain, otherwise `null`. Do not change `findOrder`.',
    starter: ORDERS_STARTER,
    solution: code`
      // orders: [{ id, status, totalCents }], sorted by id ascending
      export function listOrders(orders, { status, limit = 20, after } = {}) {
        const size = Math.min(limit, 100);
        let matching = status ? orders.filter((o) => o.status === status) : orders;
        if (after !== undefined) matching = matching.filter((o) => o.id > after);
        const page = matching.slice(0, size);
        const nextCursor = matching.length > page.length ? page[page.length - 1].id : null;
        return { items: page.map(toSummary), nextCursor };
      }

      export function findOrder(orders, id) {
        const order = orders.find((o) => o.id === id);
        return order ? toSummary(order) : null;
      }

      function toSummary(order) {
        return { id: order.id, status: order.status, total: '$' + (order.totalCents / 100).toFixed(2) };
      }
    `,
    tests: [
      t('the status filter and summary shape still work', `${has('listOrders')}${has('findOrder')}
        const orders = [{ id: 1, status: 'paid', totalCents: 500 }, { id: 2, status: 'open', totalCents: 1250 }];
        assert.deepStrictEqual(mod.listOrders(orders, { status: 'open' }), { items: [{ id: 2, status: 'open', total: '$12.50' }], nextCursor: null });
        assert.deepStrictEqual(mod.findOrder(orders, 1), { id: 1, status: 'paid', total: '$5.00' });`),
      t('pages with a cursor', `${has('listOrders')}
        const orders = Array.from({ length: 7 }, (_, i) => ({ id: i + 1, status: i % 2 ? 'open' : 'paid', totalCents: 100 }));
        const p1 = mod.listOrders(orders, { limit: 3 });
        assert.deepStrictEqual(p1.items.map((o) => o.id), [1, 2, 3]);
        assert.equal(p1.nextCursor, 3);
        const p2 = mod.listOrders(orders, { limit: 3, after: p1.nextCursor });
        assert.deepStrictEqual(p2.items.map((o) => o.id), [4, 5, 6]);
        const p3 = mod.listOrders(orders, { limit: 3, after: p2.nextCursor });
        assert.deepStrictEqual(p3.items.map((o) => o.id), [7]);
        assert.equal(p3.nextCursor, null);`),
      t('paging combines with the status filter', `${has('listOrders')}
        const orders = Array.from({ length: 7 }, (_, i) => ({ id: i + 1, status: i % 2 ? 'open' : 'paid', totalCents: 100 }));
        const p = mod.listOrders(orders, { status: 'paid', limit: 2, after: 1 });
        assert.deepStrictEqual(p.items.map((o) => o.id), [3, 5]);
        assert.equal(p.nextCursor, 5);
        assert.equal(mod.listOrders(orders, { status: 'paid', limit: 4 }).nextCursor, null);`),
      t('default and maximum limits', `${has('listOrders')}
        const orders = Array.from({ length: 150 }, (_, i) => ({ id: i + 1, status: 'paid', totalCents: 1 }));
        assert.equal(mod.listOrders(orders).items.length, 20);
        assert.equal(mod.listOrders(orders, { limit: 500 }).items.length, 100);`),
    ],
    hints: ['Filter by status first, then by `after`, then slice.', 'There are more results exactly when the filtered list is longer than the page.', 'The cursor is an id, so the next request filters with `id > after`.'],
    explanation: 'The feature slots into the existing pipeline: filter, then page, then summarize. Using the last id as the cursor works because the orders are sorted by id, an invariant stated in the module comment. Without that invariant, an id cursor would skip or repeat orders.',
    skills: ['pagination'],
  }),
  ...extendingExtras,
  codeEx({
    slug: 'extend-editor-undo', title: 'Challenge: add undo and redo', difficulty: 3,
    prompt: 'Add `undo()` and `redo()` to the editor returned by `createEditor`.\n\n- `undo()` reverts the most recent applied (not yet undone) command and returns the text. With nothing to undo, it returns the text unchanged.\n- `redo()` re-applies the most recently undone command and returns the text. With nothing to redo, it returns the text unchanged.\n- Applying a new command clears the redo history.\n\nKeep `apply` and `text` working as before, including the error for unknown commands (which must not touch the history).',
    starter: EDITOR_STARTER,
    solution: code`
      export function createEditor(initial = '') {
        let text = initial;
        const done = [];
        const undone = [];

        // Each command runs and returns its inverse, so undo is just "apply the inverse".
        const commands = {
          insert({ at, value }) {
            text = text.slice(0, at) + value + text.slice(at);
            return { type: 'delete', at, length: value.length };
          },
          delete({ at, length }) {
            const removed = text.slice(at, at + length);
            text = text.slice(0, at) + text.slice(at + length);
            return { type: 'insert', at, value: removed };
          },
        };

        function run(cmd) {
          const handler = commands[cmd.type];
          if (!handler) throw new Error('unknown command: ' + cmd.type);
          return handler(cmd);
        }

        return {
          apply(cmd) {
            const inverse = run(cmd);
            done.push({ cmd, inverse });
            undone.length = 0;
            return text;
          },
          undo() {
            const last = done.pop();
            if (!last) return text;
            run(last.inverse);
            undone.push(last);
            return text;
          },
          redo() {
            const last = undone.pop();
            if (!last) return text;
            last.inverse = run(last.cmd);
            done.push(last);
            return text;
          },
          text: () => text,
        };
      }
    `,
    tests: [
      t('apply still works', `${has('createEditor')}
        const ed = mod.createEditor('hello');
        assert.equal(ed.apply({ type: 'insert', at: 5, value: ' world' }), 'hello world');
        assert.equal(ed.apply({ type: 'delete', at: 0, length: 6 }), 'world');
        assert.throws(() => ed.apply({ type: 'shout' }), /unknown command/);
        assert.equal(ed.text(), 'world');`),
      t('undo reverts inserts and deletes in reverse order', `${has('createEditor')}
        const ed = mod.createEditor('abc');
        ed.apply({ type: 'insert', at: 1, value: 'XY' });
        ed.apply({ type: 'delete', at: 0, length: 2 });
        assert.equal(ed.text(), 'Ybc');
        assert.equal(ed.undo(), 'aXYbc');
        assert.equal(ed.undo(), 'abc');
        assert.equal(ed.undo(), 'abc', 'nothing left to undo');`),
      t('redo re-applies, and a new command clears redo', `${has('createEditor')}
        const ed = mod.createEditor('');
        ed.apply({ type: 'insert', at: 0, value: 'cat' });
        ed.apply({ type: 'insert', at: 3, value: 's' });
        ed.undo();
        ed.undo();
        assert.equal(ed.redo(), 'cat');
        assert.equal(ed.redo(), 'cats');
        assert.equal(ed.redo(), 'cats', 'nothing left to redo');
        ed.undo();
        ed.apply({ type: 'insert', at: 0, value: 'a ' });
        assert.equal(ed.text(), 'a cat');
        assert.equal(ed.redo(), 'a cat', 'redo history was cleared');
        assert.equal(ed.undo(), 'cat');`),
      t('an unknown command does not touch history', `${has('createEditor')}
        const ed = mod.createEditor('x');
        ed.apply({ type: 'insert', at: 1, value: 'y' });
        assert.throws(() => ed.apply({ type: 'nope' }));
        assert.equal(ed.undo(), 'x');`),
    ],
    hints: ['Make each command return its inverse: an insert is undone by a delete of the same length; a delete is undone by inserting the removed text.', 'Keep two stacks: commands done and commands undone.', 'Validate the command before touching either stack, so an unknown type changes nothing.'],
    explanation: 'Reading the module shows that all edits flow through one `commands` table, which is the seam: if each command also returns its inverse, undo becomes "run the inverse" and needs no knowledge of specific command types. A delete must capture the removed text at the moment it runs, because that text is gone afterwards.',
    skills: ['design-patterns'],
  }),
  codeEx({
    slug: 'extend-ledger-reverse', title: 'Add reversals to a ledger',
    reviewOf: ref(M, 'extending-modules', 'extend-editor-undo'),
    prompt: 'Ledgers never delete entries; mistakes are fixed with a compensating entry. Add `reverse(id)` to this ledger:\n\n- post a new entry for the same account with `cents: -original.cents`, `memo: "reversal of #<id>"`, and `reverses: <id>`, and return a copy of it\n- mark the original with `reversedBy: <new id>` (visible in `history`)\n- throw `"no such entry"` for an unknown id, `"already reversed"` if it was reversed before, and `"cannot reverse a reversal"` for an entry that is itself a reversal\n\nKeep the module\'s style: callers only ever receive copies.',
    starter: LEDGER_STARTER,
    solution: code`
      export function createLedger() {
        const entries = [];
        let nextId = 1;

        function post({ account, cents, memo = '' }) {
          if (!Number.isInteger(cents) || cents === 0) throw new Error('cents must be a non-zero integer');
          const entry = { id: nextId++, account, cents, memo };
          entries.push(entry);
          return { ...entry };
        }

        function reverse(id) {
          const original = entries.find((e) => e.id === id);
          if (!original) throw new Error('no such entry');
          if (original.reverses !== undefined) throw new Error('cannot reverse a reversal');
          if (original.reversedBy !== undefined) throw new Error('already reversed');
          const entry = { id: nextId++, account: original.account, cents: -original.cents, memo: 'reversal of #' + id, reverses: id };
          entries.push(entry);
          original.reversedBy = entry.id;
          return { ...entry };
        }

        function balance(account) {
          return entries.filter((e) => e.account === account).reduce((sum, e) => sum + e.cents, 0);
        }

        function history(account) {
          return entries.filter((e) => e.account === account).map((e) => ({ ...e }));
        }

        return { post, reverse, balance, history };
      }
    `,
    tests: [
      t('posting and balances still work', `${has('createLedger')}
        const l = mod.createLedger();
        l.post({ account: 'cash', cents: 500 });
        l.post({ account: 'cash', cents: -200, memo: 'coffee' });
        assert.equal(l.balance('cash'), 300);
        assert.throws(() => l.post({ account: 'cash', cents: 0 }), /non-zero/);`),
      t('reverse posts a compensating entry', `${has('createLedger')}
        const l = mod.createLedger();
        const e = l.post({ account: 'cash', cents: 750, memo: 'sale' });
        const r = l.reverse(e.id);
        assert.deepStrictEqual(r, { id: 2, account: 'cash', cents: -750, memo: 'reversal of #1', reverses: 1 });
        assert.equal(l.balance('cash'), 0);
        assert.deepStrictEqual(l.history('cash'), [
          { id: 1, account: 'cash', cents: 750, memo: 'sale', reversedBy: 2 },
          { id: 2, account: 'cash', cents: -750, memo: 'reversal of #1', reverses: 1 },
        ]);`),
      t('errors', `${has('createLedger')}
        const l = mod.createLedger();
        const e = l.post({ account: 'cash', cents: 100 });
        assert.throws(() => l.reverse(99), /no such entry/);
        const r = l.reverse(e.id);
        assert.throws(() => l.reverse(e.id), /already reversed/);
        assert.throws(() => l.reverse(r.id), /cannot reverse a reversal/);
        assert.equal(l.history('cash').length, 2);`),
      t('callers get copies', `${has('createLedger')}
        const l = mod.createLedger();
        const e = l.post({ account: 'cash', cents: 100 });
        const r = l.reverse(e.id);
        r.cents = 999;
        l.history('cash')[0].cents = 5;
        assert.equal(l.balance('cash'), 0);`),
    ],
    hints: ['Look up the original by id and check the three error cases before posting anything.', 'Reuse the existing id counter and entry shape, then set `reversedBy` on the stored original.', 'Return `{ ...entry }`, like `post` does.'],
    explanation: 'The module\'s rules are visible from reading it: ids come from one counter, entries are never removed, and callers only get copies. A reversal follows all three. Checking every error before mutating anything keeps a failed call from leaving the ledger half-updated.',
  }),
]);

export default module_(M, 'Learning From Tests and Extending Code', [readingTests, extending]);
