import { lesson, module_, codeEx, fnEx, quiz, outputEx, code } from '../_lib.mjs';

// ---------- Lesson: strict-equality ----------

const strictEquality = lesson(
  'strict-equality',
  'Equality: identity vs structure',
  `
## Identity or structure: pick the right assertion

Every test ends in a comparison, and node:assert/strict gives you two fundamentally different kinds. \`assert.equal\` (which is \`strictEqual\` in strict mode) compares with Object.is: two copies of the number 4 pass, but two separately built objects never do, because each object literal creates a brand-new reference. \`assert.deepStrictEqual\` instead walks the structure: same keys, same values, same types, regardless of reference.

### Worked example

~~~js
import assert from 'node:assert/strict';

const saved = { id: 7, tags: ['new'] };
const loaded = { id: 7, tags: ['new'] };

assert.deepStrictEqual(loaded, saved); // passes: identical structure
assert.notStrictEqual(loaded, saved);  // passes: two different references
assert.equal(loaded.id, saved.id);     // passes: primitives compare by value
~~~

Line 1 imports the strict flavor — always prefer it. The first assertion passes because every nested key and value matches with matching types. The second passes because the two objects are distinct references, which is exactly why \`assert.equal(loaded, saved)\` would throw. The third works because \`id\` is a primitive number, and primitives compare by value.

When an assertion fails it throws an AssertionError carrying \`name\`, \`message\`, \`actual\`, \`expected\`, and \`operator\`. Reading those fields tells you which value diverged without rerunning the code under a debugger.

### Common mistakes

- Using \`assert.equal\` on objects or arrays — it fails for any two distinct references, even identical ones.
- Reaching for legacy \`deepEqual\`, which coerces types: it treats \`{ n: 1 }\` and \`{ n: '1' }\` as equal. The strict variant does not.
- Comparing \`JSON.stringify\` output, which hides WHICH field differs and breaks on key order.
`,
  [
    quiz({
      slug: 'quiz-equal-objects',
      title: 'Objects under assert.equal',
      prompt: 'Using node:assert/strict, what happens when you run assert.equal({ id: 1 }, { id: 1 })?',
      options: [
        'It passes — the two objects have the same contents',
        'It throws an AssertionError — two separately created objects are compared by reference, not by contents',
        'It throws a TypeError — objects cannot be passed to assert.equal; use assert.deepEqual or JSON.stringify for objects instead',
        'It passes only if both objects are frozen',
      ],
      answer: 1,
      skills: ['assertions'],
      hints: ['Each object literal creates a new object in memory.'],
      explanation:
        'In strict mode assert.equal is strictEqual: it compares with Object.is. Two object literals are two different references, so the assertion fails no matter how similar the contents look. Structural comparison is the job of deepStrictEqual.',
    }),
    quiz({
      slug: 'quiz-deep-strict',
      title: 'Comparing two arrays',
      prompt: 'Two arrays are built independently: const a = [1, 2, 3]; const b = [1, 2, 3];. Which assertion from node:assert/strict passes?',
      options: ['assert.equal(a, b)', 'assert.deepStrictEqual(a, b)', 'assert.strictEqual(a, b)', 'None — arrays can never be compared'],
      answer: 1,
      skills: ['assertions'],
      hints: ['You want to compare contents element by element, not references.'],
      explanation:
        'deepStrictEqual recursively compares length, elements, and element types, so two independently built arrays with the same contents pass. equal and strictEqual both compare references and would throw here.',
    }),
    quiz({
      slug: 'quiz-strict-types',
      title: 'Strict means types too',
      prompt: "Does assert.deepStrictEqual({ n: 1 }, { n: '1' }) pass or throw?",
      options: [
        "It passes — 1 and '1' are loosely equal",
        'It throws — deep STRICT comparison requires matching types, and a number is not a string',
        'It passes — object values are always stringified first',
        'It throws a SyntaxError',
      ],
      answer: 1,
      skills: ['assertions'],
      hints: ['The word strict is the clue: no type coercion anywhere in the structure.'],
      explanation:
        "deepStrictEqual applies strict comparison at every level of the structure, so a number value and a string value never match. The legacy loose deepEqual would coerce and pass — which is exactly why it hides bugs and is best avoided.",
    }),
    outputEx({
      slug: 'output-identity',
      title: 'Reference vs structure',
      code: code`
        import assert from 'node:assert/strict';
        const a = { id: 1 };
        const b = { id: 1 };
        const c = a;
        console.log(a === b);
        console.log(a === c);
        try {
          assert.equal(a, b);
          console.log('equal passed');
        } catch (err) {
          console.log('equal threw: ' + err.name);
        }
        assert.deepStrictEqual(a, b);
        console.log('deepStrictEqual passed');
      `,
      skills: ['assertions'],
      hints: ['a and b are two different objects; c is another name for a.'],
      explanation:
        'a === b is false because each literal creates a fresh object, while a === c is true because c holds the same reference. assert.equal uses that same identity comparison, so it throws an AssertionError for a and b, which the catch block reports. deepStrictEqual compares structure and passes.',
    }),
    outputEx({
      slug: 'output-failure-fields',
      title: 'Anatomy of an AssertionError',
      prompt: 'This snippet catches a failing assertion and prints the diagnostic fields. Predict the output exactly.',
      code: code`
        import assert from 'node:assert/strict';
        try {
          assert.strictEqual(2 + 2, 5);
        } catch (err) {
          console.log(err.name);
          console.log('actual: ' + err.actual);
          console.log('expected: ' + err.expected);
          console.log('operator: ' + err.operator);
        }
      `,
      difficulty: 2,
      skills: ['assertions'],
      hints: ['The error object stores both sides of the failed comparison.', 'The first argument is actual, the second is expected.'],
      explanation:
        'A failed assertion throws an AssertionError whose actual and expected properties hold the two compared values (4 and 5 here) and whose operator names the comparison (strictEqual). Test runners print these fields for you — knowing which side is which stops you from fixing the wrong value.',
    }),
    fnEx({
      slug: 'check-equal-report',
      title: 'Report a strict mismatch',
      prompt:
        'Export checkEqual(actual, expected) that returns null when actual === expected, and otherwise returns the string: expected <expected> but got <actual>, where both values are rendered with JSON.stringify.',
      fn: 'checkEqual',
      skills: ['assertions'],
      starter: 'export function checkEqual(actual, expected) {\n  // return null on match, otherwise the message string\n}\n',
      solution: code`
        export function checkEqual(actual, expected) {
          if (actual === expected) return null;
          return 'expected ' + JSON.stringify(expected) + ' but got ' + JSON.stringify(actual);
        }
      `,
      cases: [
        { args: [4, 4], expect: null },
        { args: ['4', 4], expect: 'expected 4 but got "4"' },
        { args: [true, true], expect: null },
        { args: [null, 0], expect: 'expected 0 but got null' },
      ],
      hints: ['=== performs the strict comparison; JSON.stringify renders strings with quotes.', "JSON.stringify('4') produces the five characters \"4\" including quotes — that is how the message distinguishes types."],
      explanation:
        'This is the heart of every equality assertion: a strict comparison plus a message that shows both sides. Rendering values with JSON.stringify makes the type visible — the string "4" prints with quotes while the number 4 does not, so type-confusion bugs show up immediately in the failure output.',
    }),
    fnEx({
      slug: 'same-items',
      title: 'Flat array equality',
      prompt:
        'Export sameItems(a, b) that returns true when the two arrays have the same length and every element is strictly equal (===) at the same index, otherwise false.',
      fn: 'sameItems',
      skills: ['assertions'],
      starter: 'export function sameItems(a, b) {\n  // compare length first, then each index with ===\n}\n',
      solution: code`
        export function sameItems(a, b) {
          if (a.length !== b.length) return false;
          return a.every((value, i) => value === b[i]);
        }
      `,
      cases: [
        { args: [[1, 2, 3], [1, 2, 3]], expect: true },
        { args: [[1, 2, 3], [1, 2]], expect: false },
        { args: [[], []], expect: true },
        { args: [[1, '2'], [1, 2]], expect: false },
        { args: [[1, 2], [2, 1]], expect: false },
      ],
      hints: ['Two checks: equal lengths, then element-by-element strict equality.', 'Array.prototype.every with an index parameter does the element walk in one line.'],
      explanation:
        'This is a one-level version of what deepStrictEqual does. The length guard matters: without it, every() over the shorter array would compare only the shared prefix. Using === keeps the comparison strict, so the number 2 and the string "2" correctly fail to match.',
    }),
    fnEx({
      slug: 'first-mismatch',
      title: 'Locate the first difference',
      prompt:
        'Export firstMismatch(a, b) that returns the index of the first position where the two arrays differ (comparing with ===). If one array is a strict prefix of the other, return the length of the shorter array. If the arrays are fully equal, return -1.',
      fn: 'firstMismatch',
      difficulty: 2,
      skills: ['assertions'],
      starter: 'export function firstMismatch(a, b) {\n  // walk up to the longer length; report the first differing index\n}\n',
      solution: code`
        export function firstMismatch(a, b) {
          const max = Math.max(a.length, b.length);
          for (let i = 0; i < max; i++) {
            if (a[i] !== b[i]) return i;
          }
          return -1;
        }
      `,
      cases: [
        { args: [[1, 2, 3], [1, 9, 3]], expect: 1 },
        { args: [[1, 2], [1, 2]], expect: -1 },
        { args: [[1, 2, 3], [1, 2]], expect: 2 },
        { args: [[], []], expect: -1 },
        { args: [['a'], ['b']], expect: 0 },
      ],
      hints: ['Loop to the LONGER length so a missing element counts as a mismatch.', 'Indexing past the end of an array yields undefined, which !== any present element.'],
      explanation:
        'Good failure output answers WHERE, not just whether. Looping to the longer length makes a prefix mismatch fall out naturally: index 2 of the shorter array is undefined, which fails the strict comparison against the longer array element at that index. This is the same idea behind the diff markers in deepStrictEqual messages.',
    }),
    fnEx({
      slug: 'failed-names',
      title: 'Collect the failures',
      prompt:
        'A test runner produced an array of results shaped { name, pass }. Export failedNames(results) that returns the names of the failing results, in their original order.',
      fn: 'failedNames',
      skills: ['assertions', 'data-transformation'],
      starter: 'export function failedNames(results) {\n  // keep only failures, then map to names\n}\n',
      solution: code`
        export function failedNames(results) {
          return results.filter((r) => !r.pass).map((r) => r.name);
        }
      `,
      cases: [
        {
          args: [[{ name: 'adds', pass: true }, { name: 'rounds', pass: false }, { name: 'clamps', pass: false }]],
          expect: ['rounds', 'clamps'],
        },
        { args: [[{ name: 'adds', pass: true }]], expect: [] },
        { args: [[]], expect: [] },
      ],
      hints: ['filter then map — or one reduce, but two small steps read better.', "`results.filter((r) => !r.pass).map((r) => r.name)` keeps the original order and returns `[]` when everything passed."],
      explanation:
        'Scanning a wall of runner output for the failures is the first act of reading test results, and this function is exactly that scan. filter keeps the failing entries and map projects their names; preserving order matters because earlier failures often cause later ones.',
    }),
    fnEx({
      slug: 'deep-equal',
      title: 'Challenge: write deepEqual yourself',
      prompt:
        'Export deepEqual(a, b) implementing structural equality for JSON-style data: primitives compare with strict equality, arrays compare element-wise (and only match other arrays), and plain objects compare by having exactly the same keys with deepEqual values. A value and null only match each other.',
      fn: 'deepEqual',
      difficulty: 3,
      skills: ['assertions', 'recursion'],
      starter: code`
        export function deepEqual(a, b) {
          // 1) strict-equal primitives (and identical references) match
          // 2) null, non-objects, or array/object mismatches fail
          // 3) recurse over elements / keys
        }
      `,
      solution: code`
        export function deepEqual(a, b) {
          if (a === b) return true;
          if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
          if (Array.isArray(a) !== Array.isArray(b)) return false;
          const keysA = Object.keys(a);
          const keysB = Object.keys(b);
          if (keysA.length !== keysB.length) return false;
          return keysA.every((k) => Object.hasOwn(b, k) && deepEqual(a[k], b[k]));
        }
      `,
      cases: [
        { args: [3, 3], expect: true },
        { args: [3, '3'], expect: false },
        { args: [{ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] }], expect: true },
        { args: [{ a: 1 }, { a: 1, b: 2 }], expect: false },
        { args: [[1, [2, 3]], [1, [2, 4]]], expect: false },
        { args: [{ a: null }, { a: null }], expect: true },
        { args: [[], {}], expect: false },
      ],
      hints: [
        'Handle the easy exits first: strictly equal values, then anything that is not a comparable pair of objects.',
        'typeof null is "object" — guard against null before touching keys.',
        'Compare key COUNTS, then verify every key of a exists on b with a deepEqual value.',
      ],
      explanation:
        'The recursion mirrors the data: strict equality settles primitives, the Array.isArray guard stops [] from matching {}, and the key-count check catches extra properties without a second loop. Writing this once demystifies deepStrictEqual failures — you know exactly what walk produced them. (The real one also handles Maps, Sets, cycles, and more.)',
    }),
    fnEx({
      slug: 'diff-path',
      title: 'Point at the first difference',
      reviewOf: 'testing-quality/assertions/strict-equality/deep-equal',
      prompt:
        "A failing deep comparison is only useful if it says WHERE the values diverge. Export diffPath(actual, expected) for JSON-style data. Return null when the two values are structurally equal. Otherwise return the path to the FIRST difference as a string: the root is '$', an object key appends '.key', an array index appends '[i]'. Rules: if both are arrays, walk indices 0 up to the longer length; an index missing from either side is itself the difference. If both are plain objects (not null, not arrays), walk expected's keys in order, then actual's extra keys in order; a key missing from either side is itself the difference. In every other case (primitives, null, or an array compared with an object) the current path is the difference unless actual === expected.",
      fn: 'diffPath',
      difficulty: 2,
      skills: ['assertions', 'recursion'],
      starter: code`
        export function diffPath(actual, expected, path = '$') {
          // return null when equal, otherwise the path of the first difference
        }
      `,
      solution: code`
        const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

        export function diffPath(actual, expected, path = '$') {
          if (Array.isArray(actual) && Array.isArray(expected)) {
            const len = Math.max(actual.length, expected.length);
            for (let i = 0; i < len; i++) {
              if (i >= actual.length || i >= expected.length) return path + '[' + i + ']';
              const inner = diffPath(actual[i], expected[i], path + '[' + i + ']');
              if (inner !== null) return inner;
            }
            return null;
          }
          if (isObj(actual) && isObj(expected)) {
            const keys = [...Object.keys(expected), ...Object.keys(actual).filter((k) => !Object.hasOwn(expected, k))];
            for (const k of keys) {
              if (!Object.hasOwn(actual, k) || !Object.hasOwn(expected, k)) return path + '.' + k;
              const inner = diffPath(actual[k], expected[k], path + '.' + k);
              if (inner !== null) return inner;
            }
            return null;
          }
          return actual === expected ? null : path;
        }
      `,
      cases: [
        { args: [{ id: 1, tags: ['a', 'b'] }, { id: 1, tags: ['a', 'b'] }], expect: null },
        { args: [{ user: { name: 'Ana', tags: ['x', 'y'] } }, { user: { name: 'Ana', tags: ['x', 'z'] } }], expect: '$.user.tags[1]' },
        { args: [5, '5'], expect: '$' },
        { args: [[1, 2], [1, 2, 3]], expect: '$[2]' },
        { args: [{ a: 1, extra: true }, { a: 1 }], expect: '$.extra' },
        { args: [{ b: 2 }, { a: 1, b: 2 }], expect: '$.a' },
        { args: [{ list: [] }, { list: {} }], expect: '$.list' },
        { args: [{ a: 1, b: 9 }, { a: 2, b: 8 }], expect: '$.a' },
        { args: [[{ n: null }], [{ n: null }]], expect: null },
      ],
      hints: [
        'Handle the two container cases (both arrays, both plain objects) first; everything else is a leaf compared with ===.',
        'Recurse with an extended path, and return the FIRST non-null result immediately.',
        'For objects, build the key list as expected keys followed by actual-only keys, and treat a key missing on either side as the difference.',
      ],
      explanation:
        'This is the second half of what deepStrictEqual does: not just "equal or not", but a pointer to the divergence, which is what turns a red test into a one-glance diagnosis. The walk is the same recursion as deepEqual, but instead of collapsing to a boolean it threads the path down and short-circuits on the first non-null result. Checking key presence explicitly is what distinguishes { a: undefined } style gaps and extra keys from value mismatches.',
    }),
  ]
);

// ---------- Lesson: errors-and-helpers ----------

const errorsAndHelpers = lesson(
  'errors-and-helpers',
  'Errors, rejections & assertion helpers',
  `
## Asserting that code fails correctly

Half of a contract is what a function does with bad input. \`assert.throws\` verifies sync failures and \`assert.rejects\` verifies async ones — and both have one trap: they need a FUNCTION to call, not the result of a call you already made.

### Worked example

~~~js
import assert from 'node:assert/strict';

function divide(a, b) {
  if (b === 0) throw new RangeError('division by zero');
  return a / b;
}

assert.throws(() => divide(1, 0), RangeError);
assert.throws(() => divide(1, 0), { message: 'division by zero' });
await assert.rejects(Promise.reject(new Error('nope')), { message: 'nope' });
~~~

The arrow on line 8 is essential: it hands assert.throws an unexecuted function, so the assertion can run it inside its own try/catch. Writing \`assert.throws(divide(1, 0))\` would call divide immediately — the error escapes before assert.throws ever runs, and the test blows up instead of passing. Line 9 shows the second argument matching properties of the thrown error, and line 10 is the async twin: assert.rejects returns a promise, so you must await it.

Teams also build small assertion helpers so intent reads in one line. A good helper does two things: it throws (rather than returning false, which a runner would ignore), and its message carries the actual AND expected values so the failure is diagnosable from the output alone.

### Common mistakes

- \`assert.throws(fn())\` instead of \`assert.throws(fn)\` or \`assert.throws(() => fn(args))\`.
- Forgetting to await assert.rejects — the test "passes" before the promise settles.
- Helpers that return booleans: nothing reads the return value, so failures vanish silently.
`,
  [
    quiz({
      slug: 'quiz-pass-function',
      title: 'Why the arrow?',
      prompt: 'Why must you write assert.throws(() => parse("x")) instead of assert.throws(parse("x"))?',
      options: [
        'Arrow functions run faster',
        'The second form calls parse immediately — the error is thrown before assert.throws can observe it',
        'assert.throws only accepts arrow functions, never named ones, because it needs a lexical this binding',
        'There is no difference; both work',
      ],
      answer: 1,
      skills: ['assertions'],
      hints: ['Ask: when does parse("x") actually execute in each form?'],
      explanation:
        'Arguments are evaluated before a function is called, so assert.throws(parse("x")) runs parse first and the exception escapes into your test uncaught. Wrapping the call in an arrow delays execution until assert.throws invokes it inside its own try/catch.',
    }),
    quiz({
      slug: 'quiz-rejects',
      title: 'Asserting an async failure',
      prompt: 'Which line correctly asserts that the async function loadUser(0) rejects?',
      options: [
        'assert.throws(() => loadUser(0))',
        'await assert.rejects(loadUser(0))',
        'assert.rejects(await loadUser(0))',
        'try { loadUser(0) } catch { /* pass */ }',
      ],
      answer: 1,
      skills: ['assertions'],
      hints: ['A rejected promise is not a synchronous throw.', 'assert.rejects itself returns a promise.'],
      explanation:
        'An async function never throws synchronously — it returns a promise that rejects later, which assert.throws cannot see. assert.rejects awaits the promise and asserts it rejects; you must await the assertion itself or the test finishes before the result is known. The try/catch option catches nothing because the rejection happens after the block exits.',
    }),
    outputEx({
      slug: 'output-throws',
      title: 'assert.throws in action',
      code: code`
        import assert from 'node:assert/strict';
        function divide(a, b) {
          if (b === 0) throw new RangeError('division by zero');
          return a / b;
        }
        assert.throws(() => divide(1, 0), RangeError);
        console.log('throw detected');
        try {
          assert.throws(() => divide(4, 2));
        } catch (err) {
          console.log(err.message);
        }
      `,
      difficulty: 2,
      skills: ['assertions'],
      hints: ['The second assert.throws receives a function that does NOT throw.', 'assert.throws fails with a specific message when no exception arrives.'],
      explanation:
        'The first assertion passes because dividing by zero throws a RangeError, so the log line prints. The second call hands assert.throws a function that returns normally, and assert.throws responds by throwing its own AssertionError whose message is "Missing expected exception." — asserting on errors cuts both ways.',
    }),
    outputEx({
      slug: 'output-helper',
      title: 'A helper that explains itself',
      code: code`
        function expectInRange(value, min, max) {
          if (value < min || value > max) {
            throw new Error('expected ' + value + ' to be within [' + min + ', ' + max + ']');
          }
        }
        expectInRange(5, 1, 10);
        console.log('5 is in range');
        try {
          expectInRange(42, 1, 10);
        } catch (err) {
          console.log(err.message);
        }
      `,
      skills: ['assertions'],
      hints: ['Follow both calls: one is inside the range, one is far outside.'],
      explanation:
        'The first call satisfies the range check, returns normally, and the success line prints. The second violates it, so the helper throws an Error whose message embeds the actual value and both bounds — everything needed to diagnose the failure is in one line of output, which is the mark of a good assertion helper.',
    }),
    codeEx({
      slug: 'throws-any',
      title: 'Detect any throw',
      prompt: 'Export throwsAny(fn) that calls the zero-argument function fn and returns true if it throws anything, or false if it returns normally.',
      skills: ['assertions', 'error-handling'],
      starter: 'export function throwsAny(fn) {\n  // call fn inside try/catch\n}\n',
      solution: code`
        export function throwsAny(fn) {
          try {
            fn();
            return false;
          } catch {
            return true;
          }
        }
      `,
      tests: [
        {
          name: 'detects a thrown Error',
          code: "assert.equal(typeof mod.throwsAny, 'function', 'export a function named throwsAny'); assert.equal(mod.throwsAny(() => { throw new Error('boom'); }), true);",
        },
        { name: 'returns false when nothing throws', code: 'assert.equal(mod.throwsAny(() => 42), false);' },
        { name: 'detects built-in failures', code: "assert.equal(mod.throwsAny(() => JSON.parse('{nope')), true);" },
      ],
      hints: ['try/catch around fn(); the catch branch means it threw.', "Return `false` after `fn()` inside the `try` and `true` from the `catch`. A function that throws a non-Error value such as a string still counts as throwing."],
      explanation:
        'This is the skeleton inside assert.throws: run the function under try/catch and report which branch executed. Returning false after a normal call (instead of forgetting that path) is the half that catches functions which SHOULD throw but do not — the bug assert.throws exists to find.',
    }),
    codeEx({
      slug: 'capture-error',
      title: 'Capture the error object',
      prompt: 'Export captureError(fn) that calls the zero-argument function fn and returns the error it throws. If fn returns normally, return null.',
      skills: ['assertions', 'error-handling'],
      starter: 'export function captureError(fn) {\n  // return the caught error, or null\n}\n',
      solution: code`
        export function captureError(fn) {
          try {
            fn();
            return null;
          } catch (err) {
            return err;
          }
        }
      `,
      tests: [
        {
          name: 'returns the thrown error with its type and message',
          code: "assert.equal(typeof mod.captureError, 'function', 'export a function named captureError'); const err = mod.captureError(() => { throw new RangeError('nope'); }); assert.equal(err instanceof RangeError, true); assert.equal(err.message, 'nope');",
        },
        { name: 'returns null for a normal return', code: 'assert.equal(mod.captureError(() => 1), null);' },
        {
          name: 'captures non-Error throws too',
          code: "const v = mod.captureError(() => { throw 'raw string'; }); assert.equal(v, 'raw string');",
        },
      ],
      hints: ['Same try/catch shape as throwsAny, but return the caught value instead of true.', "`try { fn(); return null; } catch (error) { return error; }` returns exactly what was thrown, without wrapping it."],
      explanation:
        'Capturing the error as a value lets a test inspect its class, message, and extra properties with ordinary assertions instead of one opaque matcher. Note that JavaScript lets you throw ANY value — returning whatever was caught, not just Error instances, keeps the helper honest about that.',
    }),
    codeEx({
      slug: 'assert-throws-message',
      reviewOf: 'testing-quality/assertions/errors-and-helpers/assert-shape',
      title: 'Assert a specific failure message',
      prompt:
        "Export assertThrowsMessage(fn, snippet). Call the zero-argument fn: if it throws an error whose .message includes snippet, return normally (return nothing). If fn does NOT throw, throw new Error('expected the function to throw'). If it throws but the message does not include snippet, throw new Error built exactly as: expected message to include \"<snippet>\" but got \"<actual message>\".",
      difficulty: 2,
      skills: ['assertions', 'error-handling'],
      starter: code`
        export function assertThrowsMessage(fn, snippet) {
          // capture the error (or its absence), then enforce both failure modes
        }
      `,
      solution: code`
        export function assertThrowsMessage(fn, snippet) {
          let error = null;
          try {
            fn();
          } catch (err) {
            error = err;
          }
          if (error === null) throw new Error('expected the function to throw');
          const message = String(error.message);
          if (!message.includes(snippet)) {
            throw new Error('expected message to include "' + snippet + '" but got "' + message + '"');
          }
        }
      `,
      tests: [
        {
          name: 'passes when the message matches',
          code: "assert.equal(typeof mod.assertThrowsMessage, 'function', 'export a function named assertThrowsMessage'); mod.assertThrowsMessage(() => { throw new Error('file not found'); }, 'not found');",
        },
        {
          name: 'fails when nothing throws',
          code: "assert.throws(() => mod.assertThrowsMessage(() => 1, 'x'), { message: 'expected the function to throw' });",
        },
        {
          name: 'fails with a diagnostic when the message differs',
          code: "assert.throws(() => mod.assertThrowsMessage(() => { throw new Error('denied'); }, 'not found'), { message: 'expected message to include \"not found\" but got \"denied\"' });",
        },
      ],
      hints: [
        'Run fn in a try/catch and store the error in a variable — deciding what to do comes after.',
        'There are two distinct failure messages; build the second with string concatenation around both values.',
      ],
      explanation:
        'The helper has one success path and two failure paths, and each failure gets its own precise message: no throw at all is a different bug than the wrong message. Capturing the error first and asserting afterwards keeps your own throw statements outside the try block, so the helper cannot accidentally swallow its own failure — a classic self-testing bug.',
    }),
    codeEx({
      slug: 'capture-rejection',
      title: 'Capture an async rejection',
      prompt:
        'Export async captureRejection(promiseFactory) that calls the zero-argument factory, awaits its result, and returns the rejection error. If the promise resolves normally, return null.',
      difficulty: 2,
      skills: ['assertions', 'error-handling'],
      starter: 'export async function captureRejection(promiseFactory) {\n  // await inside try/catch\n}\n',
      solution: code`
        export async function captureRejection(promiseFactory) {
          try {
            await promiseFactory();
            return null;
          } catch (err) {
            return err;
          }
        }
      `,
      tests: [
        {
          name: 'captures a rejection from an async function',
          code: "assert.equal(typeof mod.captureRejection, 'function', 'export a function named captureRejection'); const err = await mod.captureRejection(async () => { throw new Error('denied'); }); assert.equal(err instanceof Error, true); assert.equal(err.message, 'denied');",
        },
        { name: 'returns null when the promise resolves', code: 'const v = await mod.captureRejection(async () => 42); assert.equal(v, null);' },
        {
          name: 'works with an explicitly rejected promise',
          code: "const err = await mod.captureRejection(() => Promise.reject(new Error('offline'))); assert.equal(err.message, 'offline');",
        },
      ],
      hints: ['await converts a rejection into a catchable throw.', 'The shape is captureError with async/await added.'],
      explanation:
        'await is the bridge between promise rejections and try/catch: once awaited, a rejection behaves exactly like a synchronous throw. This is what assert.rejects does internally, and it is why forgetting an await makes rejection tests pass vacuously — nothing was ever converted into a catchable failure.',
    }),
    fnEx({
      slug: 'summarize-results',
      title: 'Summarize a test run',
      prompt:
        "Export summarizeResults(results) that takes an array of { name, pass } objects and returns the string '<passed> passed, <failed> failed' with the two counts.",
      fn: 'summarizeResults',
      skills: ['assertions', 'data-transformation'],
      starter: 'export function summarizeResults(results) {\n  // count both outcomes, then build the string\n}\n',
      solution: code`
        export function summarizeResults(results) {
          const passed = results.filter((r) => r.pass).length;
          const failed = results.length - passed;
          return passed + ' passed, ' + failed + ' failed';
        }
      `,
      cases: [
        { args: [[{ name: 'a', pass: true }, { name: 'b', pass: false }]], expect: '1 passed, 1 failed' },
        { args: [[{ name: 'a', pass: true }, { name: 'b', pass: true }]], expect: '2 passed, 0 failed' },
        { args: [[]], expect: '0 passed, 0 failed' },
      ],
      hints: ['Count the passes; the failures are the rest.', "`const passed = results.filter((r) => r.pass).length;` then build `passed + ' passed, ' + (results.length - passed) + ' failed'`. An empty array gives `'0 passed, 0 failed'`."],
      explanation:
        'Deriving failed from the total minus passed guarantees the two numbers always add up, which one independent count per outcome would not. The empty-run case falls out naturally as "0 passed, 0 failed" — a summary line should never crash on the runs that found nothing to do.',
    }),
    codeEx({
      slug: 'assert-shape',
      title: 'Challenge: assert an object shape',
      prompt:
        "Export assertShape(obj, shape) where shape maps keys to expected typeof strings, e.g. { id: 'number', name: 'string' }. Collect problems in shape-key order: for a key missing from obj push 'missing <key>'; for a present key whose typeof differs push '<key> should be <type>, got <actualType>'. If any problems were collected, throw new Error with them joined by '; '. Otherwise return obj unchanged.",
      difficulty: 3,
      skills: ['assertions', 'error-handling'],
      starter: code`
        export function assertShape(obj, shape) {
          const problems = [];
          // check every entry of shape against obj
          // throw one combined Error, or return obj
        }
      `,
      solution: code`
        export function assertShape(obj, shape) {
          const problems = [];
          for (const [key, type] of Object.entries(shape)) {
            if (!Object.hasOwn(obj, key)) {
              problems.push('missing ' + key);
            } else if (typeof obj[key] !== type) {
              problems.push(key + ' should be ' + type + ', got ' + typeof obj[key]);
            }
          }
          if (problems.length > 0) throw new Error(problems.join('; '));
          return obj;
        }
      `,
      tests: [
        {
          name: 'returns the same object when the shape matches',
          code: "assert.equal(typeof mod.assertShape, 'function', 'export a function named assertShape'); const user = { id: 1, name: 'Ada' }; assert.equal(mod.assertShape(user, { id: 'number', name: 'string' }), user);",
        },
        {
          name: 'reports a missing key',
          code: "assert.throws(() => mod.assertShape({ id: 1 }, { id: 'number', name: 'string' }), { message: 'missing name' });",
        },
        {
          name: 'reports a type mismatch with both types',
          code: "assert.throws(() => mod.assertShape({ id: '1' }, { id: 'number' }), { message: 'id should be number, got string' });",
        },
        {
          name: 'collects every problem in shape-key order',
          code: "assert.throws(() => mod.assertShape({ name: 42 }, { id: 'number', name: 'string' }), { message: 'missing id; name should be string, got number' });",
        },
        {
          name: 'extra keys on the object are allowed',
          code: "const obj = { id: 1, extra: true }; assert.equal(mod.assertShape(obj, { id: 'number' }), obj);",
        },
      ],
      hints: [
        'Object.entries(shape) gives you [key, expectedType] pairs in declaration order.',
        'Object.hasOwn distinguishes a missing key from a key holding undefined.',
        'Collect ALL problems before throwing — one combined message beats failing one key at a time.',
      ],
      explanation:
        'Collect-then-throw is the pattern that makes shape assertions pleasant: one run reports every problem instead of forcing a fix-rerun loop per key. Object.entries preserves shape declaration order, giving deterministic messages, and returning the object on success lets callers chain the helper inline as a validated pass-through.',
    }),
  ]
);

export default module_('assertions', 'Assertion Fundamentals', [strictEquality, errorsAndHelpers]);
