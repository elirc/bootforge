import { lesson, module_, quiz, fnEx, outputEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { fixEx } from '../_reading.mjs';
import { ref, rubric, t, has, S, verifyEx } from './_local.mjs';

const M = 'verifying';

// ---------------------------------------------------------------------------------------------
// Lesson 1: write the test that exposes the bug
// ---------------------------------------------------------------------------------------------

const testsMd = `
## A test you wrote is evidence. A test you were handed is a claim.

When an assistant returns a function together with its tests, both came from the same source, with the same misunderstandings. If the function treats page numbers as 0-based, the tests it wrote probably do too. So the most valuable tests for generated code are the ones **you** derive from the ask, before or without reading the implementation.

*Testing & Code Quality* teaches how to write tests, and *Engineering Practice* introduced the drill used here: you write \`verify(candidate)\`, and the grader runs it against several implementations. Your suite must pass on every correct one and fail on each subtly wrong one. That is exactly the position you are in with generated code: you do not yet know which kind you were given.

### From sentences to cases

Take the ask one sentence at a time and ask "what input would a plausible wrong implementation get wrong?"

| Sentence in the ask | Likely wrong implementation | Case that separates them |
|---|---|---|
| "\`page\` is 1-based" | treats it as 0-based | page 1 returns the **first** items |
| "the last page may be shorter" | drops partial pages | 5 items, size 2, page 3 → one item |
| "returns \`null\` for invalid input" | returns 0 or NaN | \`"abc"\` → exactly \`null\` |
| "does not modify its input" | sorts or splices in place | compare the input afterwards |

### Worked example

The ask: *"\`clampQty(n)\` returns \`n\` limited to the range 1 to 99."* A first test:

~~~js
function verify(candidate) {
  assert.equal(candidate(5), 5);
}
~~~

Line by line: it calls the function with a typical value and checks the result. It passes for the correct implementation, and also for \`(n) => n\`, for \`(n) => Math.max(1, n)\`, and for \`(n) => Math.min(99, n)\`. A test that every candidate passes tells you nothing. Add the boundaries from the sentence:

~~~js
function verify(candidate) {
  assert.equal(candidate(5), 5);
  assert.equal(candidate(0), 1);
  assert.equal(candidate(1), 1);
  assert.equal(candidate(99), 99);
  assert.equal(candidate(250), 99);
}
~~~

Now the identity function fails at \`candidate(0)\`, the lower-clamp-only version fails at \`candidate(250)\`, and the upper-only version fails at \`candidate(0)\`. Each added line exists to reject one specific wrong implementation.

### Common mistakes

- Deriving the expected values by running the generated code and pasting its output. That records the bug as the requirement.
- Only happy-path cases. They are the ones generated code already gets right.
- Never seeing the test fail. If it has not failed for a wrong implementation, you do not know that it can.
- Asserting on implementation details (which helper was called) instead of results, so a correct rewrite fails.
`;

const A = "import assert from 'node:assert/strict';\n\n";

const tests = lesson('tests-that-expose', 'Write the Test That Exposes the Bug', testsMd, [
  quiz({
    slug: 'quiz-same-source', title: 'Tests from the same source',
    prompt: 'An assistant generated `paginate` and five tests for it in one go. All five pass. Why is that weaker evidence than five passing tests you wrote from the ask?',
    options: [
      'Generated tests usually run more slowly than hand-written ones',
      'Generated tests are usually syntactically invalid',
      'The tests can share the function\'s misreading of the ask',
      'Five tests are never enough for any function',
    ],
    answer: 2,
    hints: ['If the function assumes 0-based pages, what will its tests assume?'],
    explanation: 'Code and tests produced together encode one interpretation of the ask. If that interpretation is wrong, both are wrong in the same direction and agree with each other. Tests derived independently from the ask can disagree with the implementation, and disagreement is the only thing a test is for.',
    skills: ['testing'],
  }),
  outputEx({
    slug: 'out-three-tests', title: 'Which tests can see the bug?',
    prompt: 'The ask was: *round a price to the **nearest** 5 cents*. The generated `roundPrice` rounds down. Three tests are run against it. Predict the output.',
    code: code`
      const roundPrice = (cents) => Math.floor(cents / 5) * 5;

      const eq = (actual, expected) => { if (actual !== expected) throw new Error('mismatch'); };
      const run = (name, test) => {
        try { test(); console.log('pass', name); } catch { console.log('FAIL', name); }
      };

      run('mirror', () => eq(roundPrice(13), Math.floor(13 / 5) * 5));
      run('typical', () => eq(roundPrice(11), 10));
      run('boundary', () => eq(roundPrice(13), 15));
    `,
    hints: ['Evaluate `roundPrice(13)` and `roundPrice(11)` with the rounding-down code.', 'Which expected values were written from the ask, and which from the code?'],
    explanation: 'The mirror test recomputes the implementation, so it passes with any formula. The typical test uses 11, where rounding down and rounding to nearest agree. Only the boundary test uses an input where the two differ (13 should become 15) with an expected value taken from the ask, so it is the only one that fails. Two green tests and a wrong function.',
    skills: ['testing'],
  }),
  flashcard({
    slug: 'card-test-must-fail', front: 'What must be true of a test before its passing counts as evidence?',
    back: 'It must be able to fail: there is a plausible wrong implementation for which it goes red. Ideally you have seen it fail.',
    explanation: 'A test that passes for every implementation, such as one that asserts only that a value is returned, cannot distinguish right from wrong.',
    skills: ['testing'],
  }),
  fillEx({
    slug: 'fill-expected-from-ask', title: 'Expected values come from the ask',
    prompt: 'The ask: *`paginate(items, page, pageSize)` returns the items of the 1-based `page`; the last page may be shorter; a page past the end is an empty array.* Fill in the expected values by reasoning from the ask, not from any implementation.',
    template: 'assert.deepEqual(paginate([10, 20, 30, 40, 50], 1, 2), ___);\nassert.deepEqual(paginate([10, 20, 30, 40, 50], 3, 2), ___);\nassert.deepEqual(paginate([10, 20, 30, 40, 50], 4, 2), ___);',
    blanks: [['[10, 20]', '[10,20]'], ['[50]'], ['[]']],
    hints: ['Pages of two: [10, 20], [30, 40], then whatever is left.'],
    explanation: 'Page 1 is the first two items, page 3 is the single leftover item, and page 4 is past the end. These three literals reject a 0-based implementation (page 1 would be `[30, 40]`), one that drops partial pages, and one that throws past the end.',
    skills: ['testing', 'pagination'],
  }),
  verifyEx({
    slug: 'verify-paginate', title: 'Expose the paging bug', skills: ['testing', 'pagination'],
    prompt: '**The ask the code was generated for:** *`paginate(items, page, pageSize)` returns a new array with the items of the 1-based `page`. The last page may be shorter than `pageSize`. A page past the end returns `[]`. The `items` array is not modified.*\n\nYou have been handed an implementation and do not know whether it is right.',
    solution: A + `export function verify(candidate) {
  const items = [1, 2, 3, 4, 5];
  assert.deepEqual(candidate(items, 1, 2), [1, 2]);
  assert.deepEqual(candidate(items, 2, 2), [3, 4]);
  assert.deepEqual(candidate(items, 3, 2), [5]);
  assert.deepEqual(candidate(items, 4, 2), []);
  assert.deepEqual(items, [1, 2, 3, 4, 5]);
}
`,
    candidates: [
      ['slice with (page - 1) * pageSize', `(items, page, size) => items.slice((page - 1) * size, page * size)`, true],
      ['a loop that copies the page', `(items, page, size) => { const out = []; for (let i = (page - 1) * size; i < Math.min(items.length, page * size); i++) out.push(items[i]); return out; }`, true],
      ['treats page as 0-based', `(items, page, size) => items.slice(page * size, (page + 1) * size)`, false],
      ['uses pageSize as the end index', `(items, page, size) => items.slice((page - 1) * size, size)`, false],
      ['drops a partial last page', `(items, page, size) => { const p = items.slice((page - 1) * size, page * size); return p.length === size ? p : []; }`, false],
      ['removes the page from the input array', `(items, page, size) => items.splice((page - 1) * size, size)`, false],
    ],
    hints: ['Write one assertion per sentence of the ask: first page, a later full page, the short last page, a page past the end.', 'To catch an implementation that modifies its input, keep the array in a variable and assert its contents after the calls.'],
    explanation: 'Page 1 rejects the 0-based version. Page 2 rejects the version that passes `pageSize` as the end index, which is correct for page 1 only. The short last page rejects the version that insists on full pages, and comparing `items` afterwards rejects `splice`, which returns the right values while destroying the caller\'s array. Each assertion corresponds to one sentence of the ask and one plausible defect.',
  }),
  verifyEx({
    slug: 'verify-parse-qty', title: 'Expose the lenient parser', skills: ['testing', 'crud-validation'],
    prompt: '**The ask the code was generated for:** *`parseQty(raw)` takes the string from a quantity field. Surrounding whitespace is allowed. If what remains consists only of digits and is a whole number from 1 to 999, return it as a number. In every other case (empty, letters, trailing junk, decimals, signs, 0, more than 999) return `null`.*',
    solution: A + `export function verify(candidate) {
  assert.equal(candidate('3'), 3);
  assert.equal(candidate(' 12 '), 12);
  assert.equal(candidate('1'), 1);
  assert.equal(candidate('999'), 999);
  assert.equal(candidate('1000'), null);
  assert.equal(candidate('0'), null);
  assert.equal(candidate('-2'), null);
  assert.equal(candidate('3abc'), null);
  assert.equal(candidate('2.5'), null);
  assert.equal(candidate(''), null);
  assert.equal(candidate('abc'), null);
}
`,
    candidates: [
      ['regular expression, then range check', `(raw) => { const s = raw.trim(); if (!/^[0-9]+$/.test(s)) return null; const n = Number(s); return n >= 1 && n <= 999 ? n : null; }`, true],
      ['character loop, then parseInt', `(raw) => { const s = raw.trim(); if (s === '' || [...s].some((ch) => ch < '0' || ch > '9')) return null; const n = parseInt(s, 10); return n < 1 || n > 999 ? null : n; }`, true],
      ['parseInt accepts trailing junk and decimals', `(raw) => { const n = parseInt(raw, 10); return n >= 1 && n <= 999 ? n : null; }`, false],
      ['accepts zero', `(raw) => { const s = raw.trim(); if (!/^[0-9]+$/.test(s)) return null; const n = Number(s); return n >= 0 && n <= 999 ? n : null; }`, false],
      ['no upper limit', `(raw) => { const s = raw.trim(); if (!/^[0-9]+$/.test(s)) return null; const n = Number(s); return n >= 1 ? n : null; }`, false],
      ['returns 0 instead of null for invalid input', `(raw) => { const s = raw.trim(); if (!/^[0-9]+$/.test(s)) return 0; const n = Number(s); return n >= 1 && n <= 999 ? n : 0; }`, false],
      ['does not allow surrounding whitespace', `(raw) => { if (!/^[0-9]+$/.test(raw)) return null; const n = Number(raw); return n >= 1 && n <= 999 ? n : null; }`, false],
    ],
    hints: ['List the "every other case" examples from the ask and assert `null` for each one. Use `assert.equal(x, null)`, which under `node:assert/strict` does not accept `0` or `undefined`.', 'Test both edges of the range from both sides: `"1"` and `"0"`, `"999"` and `"1000"`. Add a valid value with spaces around it.'],
    explanation: 'The most common generated parser is `parseInt`, which happily reads `"3abc"` as 3 and `"2.5"` as 2, so those two inputs are the heart of the suite. The range needs four probes (0, 1, 999, 1000), and the strict comparison with `null` rejects the version that reports invalid input as 0, a silent fallback. The padded value keeps a too-strict implementation from passing.',
  }),
  verifyEx({
    slug: 'verify-can-edit', title: 'Expose the missing scope', skills: ['testing', 'authorization'],
    prompt: '**The ask the code was generated for:** *`canEdit(user, doc)` returns `true` when the user owns the document (`doc.ownerId === user.id`), or when the user has role `"admin"` **in the same organisation** as the document (`user.orgId === doc.orgId`). Otherwise `false`, including when `user` is `null`.*',
    solution: A + `export function verify(candidate) {
  const doc = { id: 1, ownerId: 7, orgId: 'a' };
  assert.equal(candidate({ id: 7, role: 'member', orgId: 'a' }, doc), true);
  assert.equal(candidate({ id: 8, role: 'admin', orgId: 'a' }, doc), true);
  assert.equal(candidate({ id: 8, role: 'member', orgId: 'a' }, doc), false);
  assert.equal(candidate({ id: 9, role: 'admin', orgId: 'b' }, doc), false);
  assert.equal(candidate(null, doc), false);
}
`,
    candidates: [
      ['one boolean expression', `(user, doc) => Boolean(user) && (doc.ownerId === user.id || (user.role === 'admin' && user.orgId === doc.orgId))`, true],
      ['early returns', `(user, doc) => { if (!user) return false; if (doc.ownerId === user.id) return true; return user.role === 'admin' && user.orgId === doc.orgId; }`, true],
      ['admins of any organisation may edit', `(user, doc) => Boolean(user) && (doc.ownerId === user.id || user.role === 'admin')`, false],
      ['every member of the organisation may edit', `(user, doc) => Boolean(user) && (doc.ownerId === user.id || user.orgId === doc.orgId)`, false],
      ['requires owner AND admin', `(user, doc) => Boolean(user) && doc.ownerId === user.id && user.role === 'admin' && user.orgId === doc.orgId`, false],
      ['crashes for a signed-out user', `(user, doc) => doc.ownerId === user.id || (user.role === 'admin' && user.orgId === doc.orgId)`, false],
    ],
    hints: ['You need users that differ in exactly one property: the owner, a same-organisation admin, a same-organisation member, an admin from elsewhere, and nobody.', 'Most of the value is in the `false` cases. An implementation that returns `true` too often passes every "allowed" test.'],
    explanation: 'The two `true` cases prove the rule is not too strict (they reject "owner and admin"). The three `false` cases are where the security is: a plain member of the same organisation, an admin from another organisation, and `null`. A demo shows the allowed cases; only a test with the wrong user shows that the check exists. A candidate that throws for `null` is also caught, because the exception propagates out of `verify`.',
  }),
  verifyEx({
    slug: 'verify-dedupe-emails', title: 'Expose the lossy dedupe', skills: ['testing', 'data-transformation'],
    reviewOf: ref(M, 'tests-that-expose', 'verify-merge-settings'),
    prompt: '**The ask the code was generated for:** *`dedupeEmails(list)` returns a new array without duplicate addresses. Two entries are the same address when they are equal after trimming and lower-casing. Keep the **first** occurrence exactly as it was written, and keep the original order. The input array is not modified.*',
    solution: A + `export function verify(candidate) {
  const list = ['zed@x.com', 'Ana@x.com', 'ZED@x.com', ' ana@x.com ', 'bo@x.com'];
  const copy = [...list];
  assert.deepEqual(candidate(list), ['zed@x.com', 'Ana@x.com', 'bo@x.com']);
  assert.deepEqual(list, copy);
  assert.deepEqual(candidate([]), []);
}
`,
    candidates: [
      ['a Set of normalised keys', `(list) => { const seen = new Set(); const out = []; for (const e of list) { const k = e.trim().toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(e); } } return out; }`, true],
      ['filter with findIndex', `(list) => list.filter((e, i) => list.findIndex((x) => x.trim().toLowerCase() === e.trim().toLowerCase()) === i)`, true],
      ['compares case-sensitively', `(list) => [...new Set(list)]`, false],
      ['returns the normalised strings instead of the originals', `(list) => [...new Set(list.map((e) => e.trim().toLowerCase()))]`, false],
      ['sorts the result', `(list) => { const seen = new Set(); const out = []; for (const e of list) { const k = e.trim().toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(e); } } return out.sort(); }`, false],
      ['keeps the last occurrence', `(list) => { const byKey = new Map(); for (const e of list) { const k = e.trim().toLowerCase(); byKey.delete(k); byKey.set(k, e); } return [...byKey.values()]; }`, false],
      ['forgets to trim before comparing',`(list) => { const seen = new Set(); const out = []; for (const e of list) { const k = e.toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(e); } } return out; }`, false],
      ['removes duplicates from the input array in place', `(list) => { const seen = new Set(); for (let i = 0; i < list.length; i++) { const k = list[i].trim().toLowerCase(); if (seen.has(k)) { list.splice(i, 1); i--; } else seen.add(k); } return list; }`, false],
    ],
    hints: ['Build one input list in which a duplicate differs by case and another differs by spaces, and in which the first occurrence has capital letters.', 'Choose an order that sorting would change, and compare the input with a copy afterwards.'],
    explanation: 'One carefully built list does most of the work: a duplicate that differs by case, one that differs by spaces, a first occurrence with a capital letter (so returning lower-cased strings is visible), and an order that is not alphabetical (so sorting is visible). The copy comparison catches in-place editing. A list such as `["a@x.com", "a@x.com"]` would let nearly every defective version through.',
  }),
  verifyEx({
    slug: 'verify-merge-settings', title: 'Expose the settings merge', difficulty: 3, skills: ['testing', 'immutability'],
    prompt: '**The ask the code was generated for:** *`mergeSettings(defaults, overrides)` returns a **new** object with exactly the keys of `defaults`. For each key: if `overrides` has a value other than `null` or `undefined`, use it, including falsy values such as `0`, `false` and `""`; otherwise use the default (`null` means "reset to default"). Keys that exist only in `overrides` are ignored. Neither argument is modified.*\n\nThis ask has five separate rules. Generated implementations tend to get three or four of them.',
    solution: A + `export function verify(candidate) {
  const defaults = { theme: 'light', pageSize: 20, emails: true, signature: 'Regards', title: 'Mx' };
  const overrides = { theme: 'dark', pageSize: 0, emails: false, signature: null, title: '', beta: true };
  const d = structuredClone(defaults);
  const o = structuredClone(overrides);
  const merged = candidate(defaults, overrides);
  assert.deepEqual(merged, { theme: 'dark', pageSize: 0, emails: false, signature: 'Regards', title: '' });
  assert.notEqual(merged, defaults);
  assert.deepEqual(defaults, d);
  assert.deepEqual(overrides, o);
  assert.deepEqual(candidate({ a: 1, b: 2 }, { a: undefined }), { a: 1, b: 2 });
  assert.deepEqual(candidate({ a: 1 }, {}), { a: 1 });
}
`,
    candidates: [
      ['loop over the keys of defaults', `(d, o) => { const out = {}; for (const k of Object.keys(d)) out[k] = o[k] === null || o[k] === undefined ? d[k] : o[k]; return out; }`, true],
      ['fromEntries with ??', `(d, o) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, o[k] ?? v]))`, true],
      ['uses || so falsy overrides are lost', `(d, o) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, o[k] || v]))`, false],
      ['object spread: unknown keys leak in and null is kept', `(d, o) => ({ ...d, ...o })`, false],
      ['keeps null instead of resetting to the default', `(d, o) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, Object.hasOwn(o, k) && o[k] !== undefined ? o[k] : v]))`, false],
      ['copies unknown keys from overrides', `(d, o) => { const out = { ...o }; for (const k of Object.keys(d)) out[k] = o[k] ?? d[k]; return out; }`, false],
      ['writes the result into defaults', `(d, o) => { for (const k of Object.keys(d)) d[k] = o[k] ?? d[k]; return d; }`, false],
      ['an explicit undefined override wins over the default', `(d, o) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, Object.hasOwn(o, k) && o[k] !== null ? o[k] : v]))`, false],
    ],
    hints: ['Give every rule its own key in one pair of objects: a normal override, a falsy override (`0`, `false`, `""`), a `null`, and a key that exists only in `overrides`.', 'Take `structuredClone` copies of both arguments before the call and compare afterwards. Also assert that the result is not the same object as `defaults`.', 'An explicit `undefined` value is different from an absent key for `Object.hasOwn`. Test `{ a: undefined }` as overrides.'],
    explanation: 'Each key in the test data targets one rule: `pageSize: 0`, `emails: false` and `title: ""` reject `||`; `signature: null` rejects implementations that keep `null`; `beta` rejects spreads that leak unknown keys. The clones reject the version that writes into `defaults`, which otherwise returns a perfectly correct-looking object. The explicit `undefined` case separates "absent" from "present but undefined". Spread and `||` are the two most likely generated answers, and both fail.',
  }),
  parsonsEx({
    slug: 'parsons-negative-test', title: 'Arrange a denied-case test',
    prompt: 'Arrange the lines into a test that proves a non-owner cannot delete a document **and** that the document is still there. One line is a hollow assertion: leave it out.',
    lines: [
      'function testNonOwnerCannotDelete(deleteDoc) {',
      '  const docs = new Map([[1, { id: 1, ownerId: 7 }]]);',
      '  const result = deleteDoc(docs, { id: 8 }, 1);',
      '  assert.deepEqual([result.status, docs.has(1)], [403, true]);',
      '}',
    ],
    distractors: ['  assert.ok(result);'],
    hints: ['Arrange, act, assert.', 'The assertion must mention both the status and the stored data.'],
    explanation: 'The test arranges a document owned by user 7, acts as user 8, and asserts two facts: the response was 403 and the document still exists. Checking the stored data matters because a handler can return 403 after it has already deleted the row. `assert.ok(result)` would pass for any response object at all.',
    skills: ['testing', 'authorization'],
  }),
  matchEx({
    slug: 'match-defect-to-case', title: 'Which case catches which defect?',
    prompt: 'The ask: *`formatName(user)` returns `"Last, First"`; when `first` is missing or blank it returns just `Last`.* Match each defective implementation to the one input that exposes it.',
    pairs: [
      ['Swaps the order: `"First, Last"`', '{ first: "Ana", last: "Lopez" }'],
      ['Leaves a dangling comma when `first` is absent', '{ last: "Lopez" }'],
      ['Treats a first name of spaces as present', '{ first: "   ", last: "Lopez" }'],
      ['Crashes on `null` first name with `.trim()`', '{ first: null, last: "Lopez" }'],
    ],
    hints: ['Find, for each defect, the input on which it behaves differently from a correct implementation.'],
    explanation: 'Every defect has inputs it survives and at least one that exposes it. The swapped order shows on any complete name; the dangling comma needs a missing first name; the whitespace bug needs a blank string; the crash needs `null`. A suite with only the first input would pass three of the four defective versions.',
    skills: ['testing'],
  }),
  stepsEx({
    slug: 'steps-cases-from-ask', title: 'Worked example: cases from sentences',
    prompt: 'The ask: *"`daysOverdue(dueDay, today)` takes two `YYYY-MM-DD` strings and returns how many whole days the invoice is overdue. Not yet due, or due today, is 0."* Derive the test cases before looking at any code.',
    steps: [
      { text: 'Start with the plainest case to prove the suite is not always failing: due `2026-03-01`, today `2026-03-04`.',
        question: 'What should the function return?', options: ['2', '3', '4'], answer: 1 },
      { text: 'Three days after the due day is 3 days overdue. That case passes for almost any implementation. The ask contains a boundary: "due today is 0".',
        question: 'Which wrong implementation does the due-today case catch?', options: ['One that counts the due day itself as overdue', 'One that returns a string', 'One that swaps the year and the month when parsing the dates'], answer: 0 },
      { text: 'An implementation that adds 1 "to be inclusive" returns 1 for due-today. Next sentence: "not yet due is 0". Try due `2026-03-10`, today `2026-03-04`.',
        question: 'What would a naive subtraction return here?', options: ['0', '+6', '-6'], answer: 2 },
      { text: 'A plain difference gives -6; the ask wants 0, so the suite needs one future-due case. Finally, think about what is *between* the lines: the dates are day strings.',
        question: 'Which extra case is worth adding?', options: ['A pair that crosses a month end', 'A pair of identical years', 'A pair written in capital letters'], answer: 0 },
      { text: 'Due `2026-02-27`, today `2026-03-02` is 3 days: it catches string or day-of-month arithmetic that ignores month lengths. The suite now has four cases: typical (3), due today (0), not yet due (0), across a month end (3). Each one came from a sentence of the ask or a property of the input type, and none came from reading an implementation.' },
    ],
    hints: ['For each sentence ask: which plausible implementation gets this wrong?'],
    explanation: 'Four cases cover the ask because each was chosen to separate the intended behaviour from one specific wrong implementation: inclusive counting, a negative result, and arithmetic on day numbers. Deriving cases before reading code keeps the code\'s assumptions out of your expectations.',
    skills: ['testing', 'date-math'],
  }),
  quiz({
    slug: 'quiz-paste-output', title: 'Where expected values come from',
    prompt: 'A teammate writes tests for a generated `taxFor(order)` by calling it with a few orders and pasting whatever it returned as the expected values. What have these tests established?',
    options: ['That `taxFor` computes tax correctly', 'That `taxFor` will keep returning what it returns today', 'That the tax rules written in the ask are complete and correct', 'That the function has no side effects'],
    answer: 1,
    hints: ['If the function is wrong today, what do the pasted values say?'],
    explanation: 'Pasted outputs pin down current behaviour, right or wrong. Such tests are useful for detecting later *changes* (they are sometimes called characterisation tests), but they say nothing about correctness, because the bug, if there is one, has been written down as the requirement.',
    skills: ['testing'],
  }),
]);

// ---------------------------------------------------------------------------------------------
// Lesson 2: reproduce first, read the diff, check the claims
// ---------------------------------------------------------------------------------------------

const evidenceMd = `
## Reproduce first, read the diff, check the claims

An assistant's work usually arrives with a message: "Fixed the rounding bug. Added tests. All tests pass." That message is a set of **claims**. Your job is to match each claim to **evidence** you can see: a failing test that now passes, the lines that changed, the output of a command.

### Reproduce first

Before any fix for a bug, capture the bug in a test (or a script) and watch it **fail for the right reason**. *Debugging Craft* teaches the general method; with an assistant it has an extra benefit. A failing test is an objective target: the fix is done when that test passes and nothing else broke. Without it, "fixed" means "changed something near the problem".

The order is: reproduce → see red → fix → see green → run everything.

### Read the diff, not the summary

A summary describes what the author intended or believes. The diff is what happened. They differ in three typical ways: files changed that the summary does not mention, behaviour changed that was not asked for, and tests **edited** so that they pass.

### Check the claims

"All tests pass" is true when the tests were deleted. Ask: which command, how many tests ran, how many were skipped, and is that number lower than before?

### Worked example

The summary: *"Fixed the shipping calculation for empty carts. All 14 tests pass."* The run output attached to it:

~~~text
tests 14
pass 12
fail 0
skipped 2
~~~

Read each line against the claim. "All 14 pass" is not what the output says: 12 passed and 2 were skipped. Nothing failed, so the run is green in the narrow sense, but two tests did not run. The next question is *which* two, and whether they were skipped before this change. If the diff contains \`test.skip('charges shipping below the free limit'\`, then the fix was made to pass by switching off the test that disagreed with it. Before the change the same suite ran 14 and passed 14, which is why the count matters as much as the colour.

### Common mistakes

- Accepting a fix for a bug nobody reproduced.
- Reading only the summary because the diff is long. (A diff too long to read is itself a finding; see the next module.)
- Counting "0 failed" as "all passed".
- Not noticing an expected value that changed inside a test file.
- Re-running the assistant's command in the assistant's environment and calling it independent. Run it yourself.
`;

const evidence = lesson('evidence-over-claims', 'Reproduce First, Read the Diff, Check the Claims', evidenceMd, [
  quiz({
    slug: 'quiz-why-reproduce', title: 'Why reproduce before fixing?',
    prompt: 'An assistant proposes a fix for a bug that nobody has reproduced. The change looks reasonable. What is the main thing you cannot know?',
    options: ['Whether the code still compiles', 'Whether the change addresses the reported bug', 'Whether the code style matches the project', 'Whether the assistant understood the language'],
    answer: 1,
    hints: ['What would a failing test have told you after the fix?'],
    explanation: 'Without a reproduction there is no before-and-after. The change may fix a different problem near the same code, or nothing at all, and "looks reasonable" cannot tell these apart. A test that fails before the fix and passes after it is the only direct evidence that this bug was the one fixed.',
    skills: ['debugging'],
  }),
  parsonsEx({
    slug: 'parsons-red-green', title: 'The reproduce-first loop',
    prompt: 'Arrange the steps of a reproduce-first fix in order.',
    lines: [
      '1. Write a test that performs the exact steps from the bug report.',
      '2. Run it and confirm it fails with the reported symptom.',
      '3. Make (or request) the smallest change that addresses the cause.',
      '4. Run the new test and confirm it now passes.',
      '5. Run the whole suite and read the diff before merging.',
    ].map((l) => l.slice(3)),
    hints: ['You cannot confirm a failure before the test exists, and "green" means little unless you saw "red".'],
    explanation: 'The failing run in step 2 is what gives step 4 its meaning: the same test, red before and green after, with only the fix in between. If the new test passes immediately, it does not reproduce the bug. The final step catches a fix that repaired one behaviour by breaking another.',
    skills: ['debugging', 'testing'],
  }),
  flashcard({
    slug: 'card-right-reason', front: 'Your reproduction test fails. What must you check before using it as the target for a fix?',
    back: 'That it fails **for the right reason**: with the reported symptom, not because of a typo, a missing import or wrong test data.',
    explanation: 'A test that is red for an unrelated reason will turn green for an unrelated reason too.',
    skills: ['debugging'],
  }),
  fixEx({
    slug: 'fix-business-days', title: 'Fix it against the reproduction', skills: ['debugging', 'date-math'],
    prompt: '**The ask the code was generated for:** *`invoiceDueDay(day, count)` takes a `YYYY-MM-DD` day and returns the day `count` business days later. Saturdays and Sundays are not business days. `count` 0 returns the same day.*\n\n*(Business-day arithmetic itself is taught in* Dates, Time & Formatting. *Here the function is a generated helper under review; the exercise is the reproduce-first loop.)*\n\n**Bug report:** "Invoices created on a Friday with 1-day terms are due on Saturday. `invoiceDueDay(\'2026-03-06\', 1)` returns `2026-03-07`; it should return Monday `2026-03-09`."\n\nThe first test below is that reproduction. Run the tests to see it fail, then fix the function. (6 March 2026 is a Friday.)',
    buggy: `export function invoiceDueDay(day, count) {
  const date = new Date(day + 'T00:00:00Z');
  let left = count;
  while (left > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    // skip the weekend
    if (date.getUTCDay() !== 0) left--;
  }
  return date.toISOString().slice(0, 10);
}
`,
    fixed: `export function invoiceDueDay(day, count) {
  const date = new Date(day + 'T00:00:00Z');
  let left = count;
  while (left > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    // skip the weekend
    if (date.getUTCDay() !== 0 && date.getUTCDay() !== 6) left--;
  }
  return date.toISOString().slice(0, 10);
}
`,
    tests: [
      t('reproduction: Friday + 1 business day is Monday', has('invoiceDueDay') + "assert.equal(mod.invoiceDueDay('2026-03-06', 1), '2026-03-09');"),
      t('Thursday + 1 is Friday', has('invoiceDueDay') + "assert.equal(mod.invoiceDueDay('2026-03-05', 1), '2026-03-06');"),
      t('Friday + 5 is the following Friday', has('invoiceDueDay') + "assert.equal(mod.invoiceDueDay('2026-03-06', 5), '2026-03-13');"),
      t('Wednesday + 3 crosses the weekend', has('invoiceDueDay') + "assert.equal(mod.invoiceDueDay('2026-03-04', 3), '2026-03-09');"),
      t('count 0 returns the same day', has('invoiceDueDay') + "assert.equal(mod.invoiceDueDay('2026-03-07', 0), '2026-03-07');"),
      t('crosses a month end', has('invoiceDueDay') + "assert.equal(mod.invoiceDueDay('2026-03-30', 2), '2026-04-01');"),
    ],
    hints: ['`getUTCDay()` returns 0 for Sunday. Which number is Saturday?', 'The comment says "skip the weekend". Count how many days of the week the condition actually skips.'],
    explanation: '`getUTCDay()` numbers the days 0 (Sunday) to 6 (Saturday), and the generated condition excluded only 0. The comment "skip the weekend" described the intention and half of it was implemented. The reproduction from the bug report made the defect concrete: one input, one wrong output, and a test that turns green only when Saturday is skipped too. The other tests confirm that the fix did not disturb ordinary weekdays.',
  }),
  fnEx({
    slug: 'summarize-run', title: 'Read a test run honestly', fn: 'summarizeRun', skills: ['testing'],
    prompt: 'Turn a list of test results into the facts you need before believing "all tests pass".\n\nWrite `summarizeRun(results)`, where each result is `{ name, status }` and `status` is `"pass"`, `"fail"` or `"skip"`. Return `{ passed, failed, skipped, verdict }` with the three counts and:\n\n- `"no-tests"` when the list is empty,\n- `"red"` when at least one test failed,\n- `"incomplete"` when nothing failed but at least one test was skipped,\n- `"green"` otherwise.',
    starter: S('summarizeRun(results)'),
    solution: `export function summarizeRun(results) {
  const count = (status) => results.filter((r) => r.status === status).length;
  const passed = count('pass');
  const failed = count('fail');
  const skipped = count('skip');
  let verdict = 'green';
  if (results.length === 0) verdict = 'no-tests';
  else if (failed > 0) verdict = 'red';
  else if (skipped > 0) verdict = 'incomplete';
  return { passed, failed, skipped, verdict };
}
`,
    cases: [
      { args: [[{ name: 'a', status: 'pass' }, { name: 'b', status: 'pass' }]], expect: { passed: 2, failed: 0, skipped: 0, verdict: 'green' } },
      { args: [[]], expect: { passed: 0, failed: 0, skipped: 0, verdict: 'no-tests' } },
      { args: [[{ name: 'a', status: 'pass' }, { name: 'b', status: 'skip' }]], expect: { passed: 1, failed: 0, skipped: 1, verdict: 'incomplete' } },
      { args: [[{ name: 'a', status: 'skip' }, { name: 'b', status: 'fail' }, { name: 'c', status: 'pass' }]], expect: { passed: 1, failed: 1, skipped: 1, verdict: 'red' } },
      { args: [[{ name: 'a', status: 'skip' }]], expect: { passed: 0, failed: 0, skipped: 1, verdict: 'incomplete' } },
      { args: [[{ name: 'a', status: 'fail' }]], expect: { passed: 0, failed: 1, skipped: 0, verdict: 'red' } },
    ],
    hints: ['Count each status first; the verdict is then a chain of conditions in priority order.', 'Order matters: an empty list is `"no-tests"` before anything else, and a failure outranks a skip.'],
    explanation: 'A run has four honest outcomes, not two. "0 failed" covers three of them: a genuinely green run, a run where tests were skipped, and a run where no tests were found at all (a wrong path or filter produces exactly that). Separating them is what lets you answer "all tests pass" with "12 of 14 ran".',
  }),
  fnEx({
    slug: 'unmentioned-files', title: 'Summary versus diff', fn: 'compareClaim', skills: ['code-reading'],
    prompt: 'A summary lists the files it says were changed. The diff lists the files that really changed.\n\nWrite `compareClaim(claimedFiles, diffFiles)` returning `{ unmentioned, phantom }`:\n\n- `unmentioned`: files in the diff that the summary does not mention,\n- `phantom`: files the summary mentions that are not in the diff.\n\nBoth lists are sorted alphabetically and contain no duplicates, even if the inputs do.',
    starter: S('compareClaim(claimedFiles, diffFiles)'),
    solution: `export function compareClaim(claimedFiles, diffFiles) {
  const claimed = new Set(claimedFiles);
  const changed = new Set(diffFiles);
  return {
    unmentioned: [...changed].filter((file) => !claimed.has(file)).sort(),
    phantom: [...claimed].filter((file) => !changed.has(file)).sort(),
  };
}
`,
    cases: [
      { args: [['src/cart.js'], ['src/cart.js']], expect: { unmentioned: [], phantom: [] } },
      { args: [['src/cart.js'], ['test/cart.test.js', 'src/cart.js', 'package.json']], expect: { unmentioned: ['package.json', 'test/cart.test.js'], phantom: [] } },
      { args: [['src/cart.js', 'src/tax.js'], ['src/cart.js']], expect: { unmentioned: [], phantom: ['src/tax.js'] } },
      { args: [['b.js', 'a.js'], ['d.js', 'c.js', 'd.js']], expect: { unmentioned: ['c.js', 'd.js'], phantom: ['a.js', 'b.js'] } },
      { args: [[], []], expect: { unmentioned: [], phantom: [] } },
      { args: [['a.js', 'a.js', 'z.js'], ['a.js']], expect: { unmentioned: [], phantom: ['z.js'] } },
    ],
    hints: ['Two set differences: diff minus claimed, and claimed minus diff.', 'Build a `Set` from each input (this also removes duplicates), filter one against the other, then `sort()` each result.'],
    explanation: 'Both differences are findings. An unmentioned file means the change is larger than described: often a test file, a config file or `package.json`. A phantom file means the summary describes work that did not happen. Neither proves anything bad by itself; each tells you exactly where to look in the diff.',
  }),
  fnEx({
    slug: 'weakened-tests', title: 'Which tests stopped running?', fn: 'weakenedTests', skills: ['testing'],
    prompt: 'Compare the test results from before a change with the results after it.\n\nWrite `weakenedTests(before, after)`. Both are arrays of `{ name, status }` with `status` `"pass"`, `"fail"` or `"skip"`. Return the sorted names of tests that were in `before` and either\n\n- do not exist in `after` (deleted or renamed), or\n- are `"skip"` in `after` although they were not `"skip"` in `before`.\n\nNew tests in `after` are not reported.',
    starter: S('weakenedTests(before, after)'),
    solution: `export function weakenedTests(before, after) {
  const now = new Map(after.map((r) => [r.name, r.status]));
  return before
    .filter((r) => !now.has(r.name) || (now.get(r.name) === 'skip' && r.status !== 'skip'))
    .map((r) => r.name)
    .sort();
}
`,
    cases: [
      { args: [[{ name: 'adds shipping', status: 'pass' }, { name: 'empty cart', status: 'fail' }], [{ name: 'adds shipping', status: 'pass' }, { name: 'empty cart', status: 'pass' }]], expect: [] },
      { args: [[{ name: 'adds shipping', status: 'pass' }, { name: 'empty cart', status: 'fail' }], [{ name: 'empty cart', status: 'pass' }]], expect: ['adds shipping'] },
      { args: [[{ name: 'b', status: 'pass' }, { name: 'a', status: 'fail' }], [{ name: 'a', status: 'skip' }, { name: 'b', status: 'skip' }, { name: 'c', status: 'pass' }]], expect: ['a', 'b'] },
      { args: [[{ name: 'slow', status: 'skip' }, { name: 'fast', status: 'pass' }], [{ name: 'slow', status: 'skip' }, { name: 'fast', status: 'pass' }]], expect: [] },
      { args: [[], [{ name: 'new', status: 'pass' }]], expect: [] },
      { args: [[{ name: 'z', status: 'pass' }, { name: 'm', status: 'pass' }, { name: 'k', status: 'skip' }], [{ name: 'm', status: 'skip' }]], expect: ['k', 'm', 'z'] },
    ],
    hints: ['Index the `after` results by name with a `Map`, then filter the `before` list.', 'Two conditions joined by "or": the name is missing from the map, or it is now `"skip"` and was not before. A test that was already skipped and still is does not count.'],
    explanation: 'A suite can go from red to green in two ways: the code was fixed, or the failing test stopped running. Comparing names and statuses across the change separates the two. A deleted test and a newly skipped test are reported the same way, because in both cases a check that used to run no longer does. Whether that was justified is a question for the review, but it must be a visible question.',
  }),
  spotEx({
    slug: 'spot-edited-expectation', title: 'What the summary left out', format: 'pr-review', skills: ['code-reading', 'testing'],
    prompt: '**The ask:** *"`checkoutTotal` crashes on an empty cart. Return 0 for an empty cart. Nothing else should change."*\n\n**The summary that came back:** *"Handled the empty cart in `checkoutTotal`. Updated tests. All tests pass."*\n\nAfter merging, customers under the free-shipping limit are no longer charged shipping. Click the **two added lines** (`+`) in this diff that go beyond the ask.',
    code: [
      '--- a/src/checkout.js',
      '+++ b/src/checkout.js',
      ' function checkoutTotal(cart) {',
      '+  if (cart.items.length === 0) return 0;',
      '   const subtotal = cart.items.reduce((sum, item) => sum + item.cents * item.qty, 0);',
      '-  return subtotal + shipping(subtotal);',
      '+  return subtotal;',
      ' }',
      '--- a/test/checkout.test.js',
      '+++ b/test/checkout.test.js',
      " test('adds shipping below the free-shipping limit', () => {",
      '-  assert.equal(checkoutTotal(cartOf(2000)), 2500);',
      '+  assert.equal(checkoutTotal(cartOf(2000)), 2000);',
      ' });',
      "+test('empty cart is free', () => {",
      '+  assert.equal(checkoutTotal(cartOf(0)), 0);',
      '+});',
    ].join('\n'),
    bugLines: [7, 13],
    hints: ['Which added lines implement "return 0 for an empty cart"? Set those aside.', 'One test did not get a new case. It got a new expected value.'],
    explanation: 'Line 4 and the new test are the ask. Line 7 removes shipping from every order, and line 13 changes the existing shipping test to expect the new, wrong total. "Updated tests" in the summary is accurate, and it is the warning: a pre-existing expected value was edited so that the suite would agree with the change. A modified assertion in a diff always deserves the question "did the requirement change, or did the test get in the way?".',
  }),
  quiz({
    slug: 'quiz-all-tests-pass', title: 'Checking "all tests pass"',
    prompt: 'A change arrives with the claim "all tests pass". Which piece of evidence is the most informative single thing to look at?',
    options: [
      'The assistant\'s confirmation, when asked, that they do pass',
      'A count of how many test files exist in the repository',
      'The run output with its counts, compared with before',
      'The length of the test file compared with the source file',
    ],
    answer: 2,
    hints: ['Which option would reveal skipped or deleted tests?'],
    explanation: 'The run output, produced by a command you ran, shows what actually executed. Comparing its counts with the previous run reveals skipped and deleted tests, and a total of zero reveals a filter that matched nothing. A repeated assurance adds no information, and file counts or lengths do not show what ran.',
    skills: ['testing'],
  }),
  quiz({
    slug: 'quiz-summary-vs-diff', title: 'Summary or diff?',
    prompt: 'You have ten minutes to review a generated change: a 6-line summary and a 90-line diff. How should you spend the time?',
    options: ['Read the summary carefully, then spot-check a few diff lines', 'Read the diff; treat the summary as claims to check', 'Read the summary twice and approve if it is consistent', 'Ask the assistant to write a longer, more detailed summary'],
    answer: 1,
    hints: ['Which of the two is the thing that will run in production?'],
    explanation: 'The diff is the change. The summary is a description of it, generated with the same fluency whether or not it is accurate, and it tends to omit exactly the parts that were not asked for. Ninety lines can be read in ten minutes. If a diff cannot be read in the time available, the right move is a smaller change, not a longer summary.',
  }),
  flashcard({
    slug: 'card-zero-tests', front: 'A test command prints "0 failed". Name two situations in which that does **not** mean the code is verified.',
    back: 'Tests were skipped or deleted, or no tests ran at all (for example a path or filter that matched nothing). Always read the number that **ran**.',
    explanation: '"0 failed" is a statement about failures, not about coverage.',
    skills: ['testing'],
  }),
  matchEx({
    slug: 'match-claim-evidence', title: 'Claim → evidence',
    prompt: 'Match each claim from a change summary to the evidence that would actually support it.',
    pairs: [
      ['"Fixed the duplicate-email bug"', 'A test that failed before and passes now'],
      ['"No behaviour changes outside the cart"', 'The list of files and lines in the diff'],
      ['"All tests pass"', 'Run output with counts, from your machine'],
      ['"Uses the existing retry helper"', 'The import and call site in the diff'],
      ['"Faster than before"', 'A measurement of old and new'],
    ],
    hints: ['Ask what you could look at that does not come from the author of the claim.'],
    explanation: 'Each kind of claim has its own kind of proof: a red-to-green test for a fix, the diff itself for scope, run output for test status, a call site for reuse, and a measurement for speed. None of them is "the summary says so". Naming the evidence you want is also a good thing to put in the brief, as its "done when" line.',
  }),
  stepsEx({
    slug: 'steps-check-the-claim', title: 'Worked example: "all tests pass"',
    prompt: 'A change comes back with: *"Refactored the discount module. All tests pass."* Check the claim step by step.',
    steps: [
      { text: 'Yesterday\'s run on the main branch printed: `tests 31, pass 31, fail 0, skipped 0`. You check out the change and run the same command yourself.',
        question: 'Why run it yourself instead of reading the pasted output?', options: ['Pasted output is formatted differently', 'It is evidence about this exact code', 'Running tests twice makes them more reliable'], answer: 1 },
      { text: 'Your run prints: `tests 27, pass 27, fail 0, skipped 0`. Everything that ran passed.',
        question: 'What is the finding?', options: ['Nothing: 27 of 27 is a perfect result', 'The suite became faster', 'Four tests no longer exist'], answer: 2 },
      { text: '31 became 27. "All tests pass" is literally true and four checks are gone. You look at the diff of the test directory: `discount-stacking.test.js` was deleted.',
        question: 'What do you do next?', options: ['Restore the file and run it against the new code', 'Assume the tests were obsolete after the refactor', 'Approve, since nothing is failing'], answer: 0 },
      { text: 'With the file restored, 3 of its 4 tests fail: the refactor changed how two discounts combine. A refactor, by definition, must not change behaviour, so this is a real regression that the deleted file was guarding against. The claim was checked with three pieces of evidence: your own run, the count compared with the previous run, and the diff of the test directory.' },
    ],
    hints: ['Compare counts, not just colours.'],
    explanation: 'The claim survived a naive check (nothing failed) and collapsed under a count. Deleting or skipping the tests that disagree is a known way for an automated change to reach green, usually without any intent to deceive: the tests were simply in the way of the goal it was given. Restoring them and running them against the new code turned a vague suspicion into three concrete failures.',
    skills: ['testing'],
  }),
  writtenEx({
    slug: 'respond-ready-to-merge', title: 'Respond to "ready to merge"', difficulty: 2, format: 'pr-review', skills: ['testing'],
    prompt: 'You asked an assistant to fix this bug: *"Exporting orders fails with a 500 when an order has no customer (guest checkout)."*\n\nIt replied: *"Fixed the export crash for guest orders by adding a null check. Also cleaned up the date formatting and improved error handling. Added tests. All tests pass. Ready to merge."*\n\nWhat you can see:\n\n- The diff touches `export.js`, `dates.js`, `errors.js` and `export.test.js`.\n- In `export.js`, the export call is now wrapped in `try { ... } catch { return []; }`.\n- `export.test.js` has one new test: it exports a list of orders that all have customers and asserts `result.length > 0`.\n- Run output: `tests 18, pass 17, fail 0, skipped 1`. Before the change: `tests 18, pass 18`.\n\nWrite your reply. Say what you accept, what you do not accept and why, and exactly what you need before this can merge.',
    starter: 'What the evidence shows:\n\nWhat I do not accept, and why:\n\nWhat I need before merging:\n',
    solution: 'What the evidence shows: the claim is "fixed, tested, all pass", but there is no test that exports a guest order, so nothing demonstrates that the reported bug is fixed. The one new test uses only orders with customers and asserts result.length > 0, which passed before the change too. The run shows 17 passed and 1 skipped, where 18 passed before, so one test stopped running.\n\nWhat I do not accept, and why:\n1. The try/catch returning [] in export.js. If the export fails, the user now gets an empty file instead of an error. That may be the entire "fix": the crash is hidden, not repaired. A guest order must appear in the export, not make it empty.\n2. The changes to dates.js and errors.js. They were not asked for, they are not described beyond "cleaned up" and "improved", and they make the diff larger than the bug. Please remove them from this change; propose them separately if they are worth doing.\n3. "All tests pass": one test is now skipped. Which one, and why?\n\nWhat I need before merging:\n- A test that exports a list containing a guest order (customer null) and asserts the exact row produced for it. I want to see it fail on the old code and pass on the new.\n- The catch removed, or narrowed so that unexpected errors still surface.\n- The skipped test running again, or an explanation I can verify.\n- A diff limited to export.js and export.test.js. I will then run the suite myself and read every line.',
    rubric: rubric([
      ['no-repro', 'Points out that no test exercises a guest order, so the fix for the reported bug is not demonstrated.'],
      ['hollow-test', 'Points out that the new test (customers present, length > 0) would have passed before the change.'],
      ['swallow', 'Identifies the catch returning [] as hiding the failure rather than fixing it.'],
      ['skipped', 'Notices that one test went from passing to skipped and asks which one and why.'],
      ['scope', 'Rejects or questions the unrequested changes to dates.js and errors.js.'],
      ['needs', 'States concrete conditions for merging, including a red-then-green test with a guest order.'],
    ]),
    hints: ['Match each sentence of the reply to something in the evidence list.', 'Compare the test counts before and after.', 'Would the new test have failed before the fix?'],
    explanation: 'Every claim in the reply fails against the evidence: the fix is undemonstrated, the test is hollow, "all pass" hides a skip, and "improved error handling" is a swallowed error. A useful response does not argue about intent. It lists what was observed and names the evidence required: a reproduction that goes from red to green, a diff limited to the ask, and a full run.',
  }),
]);

export default module_(M, 'Verify Before Trusting', [tests, evidence]);
