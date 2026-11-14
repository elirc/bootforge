import { quiz, outputEx, writtenEx, traceStateEx, reviewEx, retrieve, code } from '../_lib.mjs';
import { testEx, refactorEx } from '../_testing.mjs';

// Wave 15 core shape for Reading a Codebase (c18). The strategy modules come from course 53 (Reading Unfamiliar
// Code, archived); its tracing module is dropped because Reading JavaScript (66) owns tracing, which the data-flow and
// entry-point lessons now retrieve. Here: one explain-back per lesson, a core item for the contract-summary,
// house-style and refactor-under-green ideas, one core new-format item per module (trace, review, testEx, refactorEx,
// review), stronger tests for the mutation survivors of course 53, explicit core picks, and the practice-lab cuts.

const C = 'read-codebase';

const explain = ({ slug, title, prompt, solution, rubric, hints, explanation }) =>
  writtenEx({ slug, title, prompt, solution, rubric, hints, explanation, starter: '', difficulty: 2, tier: 'core', skills: ['code-reading'] });

// ---------------------------------------------------------------- cuts (tracing items and text-mode fills)

export const CUT = {
  'practice-lab/recall-deck': ['card-shallow-copy', 'card-event-loop-order', 'card-var-closure'],
  'practice-lab/parsons': ['parsons-lab-promise-all'],
  'practice-lab/fill-in': ['fill-lab-grid', 'fill-lab-let-loop', 'fill-lab-await-all', 'fill-lab-vocab-contracts', 'fill-lab-vocab-reading'],
  'practice-lab/spot-the-bug': ['spot-lab-trace-loop', 'spot-lab-shallow-copy', 'spot-lab-microtask'],
  'practice-lab/worked-examples': ['worked-lab-trace-async'],
};

// ---------------------------------------------------------------- retrievals: tracing is read-js's

const RETRIEVE = {
  'strategies/entry-points': {
    recap: 'Tracing one run by hand is taught in [Reading JavaScript: the event loop](/lesson/read-js/async-order/event-loop) and its neighbours. Here you use it at a larger scale: pick one real request and follow it from the entry point.',
    items: [retrieve('read-js/async-order/predict-real-async-order', outputEx({
      slug: 'output-retrieve-request-order', title: 'One request, in order', difficulty: 2,
      code: code`
        const log = [];
        const repo = { find: async (id) => { log.push('repo ' + id); return { id }; } };
        async function handler(req) {
          log.push('handler');
          const task = await repo.find(req.id);
          log.push('respond ' + task.id);
        }
        setTimeout(() => log.push('timer'), 0);
        handler({ id: 7 }).then(() => console.log(log.join(', ')));
        log.push('after call');`,
      hints: ['An async function runs synchronously until its first await.'],
      explanation: 'The handler starts at once and runs into `repo.find`, which logs before its first await, so "handler" and "repo 7" come before "after call". The rest of the handler is a microtask and runs before the 0 ms timer. Following one request this way is the reading strategy; the event-loop rules are read-js\'s.',
      skills: ['code-reading'],
    }))],
  },
  'strategies/names-and-data-flow': {
    recap: 'References and shallow copies are taught in [Reading JavaScript: references](/lesson/read-js/trace-state/references): two names can point at one object, and a spread copies only the top level. Shape-tracking below assumes it.',
    items: [retrieve('read-js/trace-state/aliasing-and-shallow-copies', outputEx({
      slug: 'output-retrieve-shared-row', title: 'Whose row changed?', difficulty: 1,
      code: code`
        const rows = [{ name: 'ana', tags: ['a'] }];
        const copy = rows.map((r) => ({ ...r }));
        copy[0].name = 'ANA';
        copy[0].tags.push('b');
        console.log(rows[0].name, rows[0].tags.join('+'));`,
      hints: ['The spread copies the row object, not the array inside it.'],
      explanation: 'Each row was copied, so renaming the copy leaves `ana` alone, but `tags` is still the same array in both rows, so the push shows up in the original: `ana a+b`. When you track a shape through a pipeline, note which steps copy and which share.',
      skills: ['code-reading'],
    }))],
  },
};

// ---------------------------------------------------------------- explain-backs

export const EXPLAIN_BACKS = {
  'strategies/entry-points': explain({
    slug: 'explain-entry-first',
    title: 'Explain: where you start reading',
    prompt: 'In 2–3 sentences, explain where you start reading an unfamiliar service to fix one bug, what you write down as you go, and why you do not read it top to bottom.',
    solution: 'I start at the entry point for the failing behaviour, such as the route, CLI command or job, and follow one real request through the calls it makes. As I go I sketch a small map: modules, data stores and external calls. Reading top to bottom wastes time on code the request never reaches and gives no order of importance.',
    rubric: [
      { id: 'entry', label: 'Starts from the entry point of the failing behaviour and follows one request.' },
      { id: 'map', label: 'Sketches a map (modules, stores, external calls) while reading.' },
      { id: 'why-not-linear', label: 'Says why: file order is not importance, and most code is off the path.' },
    ],
    hints: ['Which function runs first when the bug happens?'],
    explanation: 'Entry points give the code an order. A map you check against one real run is worth more than an hour of scrolling.',
  }),
  'strategies/names-and-data-flow': explain({
    slug: 'explain-track-shapes',
    title: 'Explain: track shapes, not names',
    prompt: 'In 2–3 sentences, explain what you track when data flows through a pipeline of unfamiliar functions, and why names alone are not enough.',
    solution: 'I write down the shape of the data after each step, such as an array of { name, cents } rows or a Map from name to totals, and check it against a real payload or test. Names drift: getUser may fetch from the network, and data may mean anything. Types, tests and actual values tell the truth.',
    rubric: [
      { id: 'shape', label: 'Writes down the data shape after each step.' },
      { id: 'evidence', label: 'Checks it against a real payload, a type or a test.' },
      { id: 'why-names', label: 'Says why: names drift or lie; shapes and values do not.' },
    ],
    hints: ['What does a function called `getUser` actually return?'],
    explanation: 'Most reading bugs are shape mistakes: a string where you expected a number, one key where there are two. Writing the shape down turns guesses into checks.',
  }),
  'summarizing/summarize-function': explain({
    slug: 'explain-one-sentence',
    title: 'Explain: the one-sentence contract',
    prompt: 'In 2–3 sentences, explain what a one-sentence summary of a function must contain before you change it, and why the side effects matter most.',
    solution: 'The summary names the inputs, the output, every side effect (writes, network calls, emitted events) and the rule it keeps, for example "returns the late fee in cents, capped at the amount, and changes nothing". Side effects are what break when the code changes, so a summary that misses one hides the riskiest part.',
    rubric: [
      { id: 'parts', label: 'Names inputs, output, side effects and the rule the function keeps.' },
      { id: 'example', label: 'Gives or implies a concrete example summary.' },
      { id: 'why-effects', label: 'Says why side effects matter: they are what a change breaks.' },
    ],
    hints: ['What would a caller need to know to call it safely?'],
    explanation: 'If you cannot write the sentence, you do not understand the function yet, and that is the moment to read its tests or trace one call before editing.',
  }),
  'summarizing/invariants': explain({
    slug: 'explain-invariant-check',
    title: 'Explain: checking an invariant',
    prompt: 'In 2–3 sentences, explain what an invariant is in a module you are reading, how you check whether new code keeps it, and why that beats testing a few examples.',
    solution: 'An invariant is what must always be true, such as "the list stays sorted" or "the balance equals the sum of entries". I find every write path and check that each one keeps it, then add a test that asserts it after every operation. Examples only cover the cases you thought of; the invariant covers every write.',
    rubric: [
      { id: 'define', label: 'Defines an invariant with an example.' },
      { id: 'write-paths', label: 'Checks every write path against it (and asserts it in a test).' },
      { id: 'why-invariant', label: 'Says why: it covers all writes, not just the examples you picked.' },
    ],
    hints: ['Which methods of the ledger change the balance?'],
    explanation: 'Invariants are the fastest bug finder in unfamiliar code: one sentence, then one check per write path.',
  }),
  'tests-and-features/reading-tests': explain({
    slug: 'explain-tests-as-spec',
    title: 'Explain: reading the tests first',
    prompt: 'In 2–3 sentences, explain what you learn from a module\'s tests before reading its code, and what a missing test tells you.',
    solution: 'The tests show the intended behaviour with real inputs and outputs, including the edge cases the author cared about, so they are executable documentation. A behaviour with no test is unspecified: it may be accidental, so I pin it with a characterization test before changing anything near it.',
    rubric: [
      { id: 'spec', label: 'Says tests show intended behaviour and edge cases with real values.' },
      { id: 'gap', label: 'Treats an untested behaviour as unspecified.' },
      { id: 'why-pin', label: 'Says why to pin it first: a change could silently alter it.' },
    ],
    hints: ['Which question about `nextDelay` did no test answer?'],
    explanation: 'Tests are the cheapest reliable documentation, and their gaps are a to-do list for the change you are about to make.',
  }),
  'tests-and-features/extending-modules': explain({
    slug: 'explain-house-style',
    title: 'Explain: extending in the house style',
    prompt: 'In 2–3 sentences, explain how you add a feature to a module you did not write, and why you follow its existing pattern even if you would design it differently.',
    solution: 'I find the seam where similar features live, such as the rules table or the switch on action type, write a failing test first, and add the new case the same way the others are written. Following the house style keeps the module consistent for the next reader and keeps existing behaviour, such as tie-breaking order, intact.',
    rubric: [
      { id: 'seam', label: 'Finds the existing seam and adds the feature there.' },
      { id: 'test-first', label: 'Writes a failing test first.' },
      { id: 'why-style', label: 'Says why: consistency for readers, and existing behaviour stays the same.' },
    ],
    hints: ['Where did the last person add a discount code?'],
    explanation: 'A second pattern for the same job doubles what every future reader must learn. Redesigns are a separate, explicit change.',
  }),
  'refactor-review/refactor-safely': explain({
    slug: 'explain-refactor-green',
    title: 'Explain: refactoring under green tests',
    prompt: 'In 2–3 sentences, explain how you refactor legacy code safely, and why the refactor goes in a separate commit from any behaviour change.',
    solution: 'First I pin the current behaviour with characterization tests, then change the structure in small steps (extract a helper, add a guard clause), running the tests after each one. Refactor commits stay separate from fixes, so a reviewer can check "no behaviour changed" and a later bisect points at a single kind of change.',
    rubric: [
      { id: 'pin', label: 'Pins behaviour with tests before changing structure.' },
      { id: 'small-steps', label: 'Moves in small steps, running the tests after each.' },
      { id: 'why-separate', label: 'Says why commits stay separate: reviewable "no change" and clean bisects.' },
    ],
    hints: ['How would a reviewer know an extraction changed nothing?'],
    explanation: 'Green tests are the safety net; small steps keep the net close. Mixing a fix into a refactor removes the one thing reviewers can check quickly.',
  }),
  'refactor-review/reviewing-diffs': explain({
    slug: 'explain-review-order',
    title: 'Explain: what you review first',
    prompt: 'In 2–3 sentences, explain what you look for first when reviewing a diff, and what you check about its tests.',
    solution: 'I read for behaviour changes first: changed conditions, renamed fields other code still reads, new error paths and missing cases. Then I check that the tests would fail without the change and that none were weakened or deleted. Style comes last or goes to the linter, because a style comment never caught a production bug.',
    rubric: [
      { id: 'behaviour', label: 'Looks for behaviour changes and error paths first.' },
      { id: 'tests', label: 'Checks the tests fail without the change and were not weakened.' },
      { id: 'why-style-last', label: 'Says why style comes last: it does not catch bugs.' },
    ],
    hints: ['Which line of the rename diff breaks the profile page?'],
    explanation: 'A review has limited attention. Spending it on behaviour and tests finds the issues that would otherwise reach users.',
  }),
};

// ---------------------------------------------------------------- core new-format items

const legacyFormat = "export function formatName(user, style) {\n  const first = (user.first || '').trim();\n  const last = (user.last || '').trim();\n  if (style === 'formal') return last ? last.toUpperCase() + ', ' + first : first;\n  if (style === 'initials') return (first[0] || '') + (last[0] || '');\n  return [first, last].filter(Boolean).join(' ');\n}\n";

const NEW_CORE = {
  'strategies/entry-points': await traceStateEx({
    slug: 'trace-request-path', title: 'Trace: follow one request', tier: 'core', skills: ['code-reading'],
    code: code`
      const calls = [];
      const repo = { load: (id) => { calls.push('repo.load'); return { id, unread: [3, 4] }; } };
      const mailer = { send: (to, n) => { calls.push('mailer.send'); return n > 0; } };
      function render(user) { calls.push('render'); return user.unread.length; }
      function sendDigest(id) {
        const user = repo.load(id);
        const count = render(user);
        const sent = mailer.send(id, count);
        return sent ? count : 0;
      }
      const result = sendDigest(9);
      console.log(result, calls.join(' > '));
    `,
    probes: { 8: ['count', 'calls'], 9: ['sent'] },
    end: ['result'],
    ask: [{ line: 8 }, { line: 9 }, { end: true }],
    hints: ['Start at the exported entry, `sendDigest`, and follow each call in order.'],
    explanation: 'Following the one entry point gives the call order directly: load, render, send. That order is the reading map: the bug in a digest email is in one of these three calls, and the rest of the module can wait.',
  }),
  'summarizing/summarize-function': reviewEx({
    slug: 'review-doc-vs-code', title: 'Review: does the comment tell the truth?', tier: 'core', skills: ['code-reading'],
    prompt: 'Before you change `applyCredit`, check its doc comment against the code. Flag every line where the comment\'s contract and the code disagree, and tag it.',
    code: code`
      // applyCredit(account, cents): returns a NEW account with the credit applied.
      // Never changes its input. Credits above 10,000 cents are rejected.
      export function applyCredit(account, cents) {
        if (cents > 100000) throw new RangeError('credit too large');
        account.balance += cents;
        account.history.push({ type: 'credit', cents });
        notifyBilling(account.id, cents);
        return account;
      }
    `,
    issues: [
      { match: 'if (cents > 100000)', category: 'bug', note: 'The limit is 100,000 cents, ten times the documented 10,000. Either the comment or the check is wrong: find out which before changing anything.' },
      { match: 'account.balance += cents;', category: 'bug', note: 'It mutates its input, although the contract promises a new account. Callers that kept the old object see it change.' },
      { match: 'notifyBilling(account.id, cents);', category: 'bug', note: 'An undocumented side effect: a network call to billing. A summary that misses it hides the riskiest part of the function.' },
    ],
    maxFalse: 1,
    hints: ['Check the numbers, the "never changes" promise and anything that leaves the function.'],
    explanation: 'A one-sentence contract is only useful if it matches the code. Here the comment is wrong three times: a limit, a mutation and a hidden side effect. Write the true summary before you edit: "mutates the account, notifies billing, rejects credits above 100,000 cents".',
  }),
  'tests-and-features/reading-tests': testEx({
    slug: 'test-pin-format-name', title: 'Pin the legacy behaviour before you touch it', tier: 'core', subject: 'names.js',
    prompt: 'You will refactor `formatName` next week. Write characterization tests that pin what it does **today** (including the odd cases), so any behaviour change during the refactor fails a test.',
    implementation: legacyFormat,
    bugs: [
      { name: 'formal style forgets the comma', replace: ["last.toUpperCase() + ', ' + first", "last.toUpperCase() + ' ' + first"] },
      { name: 'formal style with no last name returns an empty string', replace: [': first;', ": '';"] },
      { name: 'whitespace is no longer trimmed', replace: ["const first = (user.first || '').trim();", "const first = user.first || '';"] },
      { name: 'initials crash on a missing last name', replace: ["(last[0] || '')", 'last[0].toString()'] },
    ],
    solution: code`
      import { test } from 'node:test';
      import assert from 'node:assert/strict';
      import { formatName } from './names.js';
      test('default style joins the trimmed parts', () => {
        assert.equal(formatName({ first: ' Ada ', last: 'Lovelace' }), 'Ada Lovelace');
      });
      test('formal style puts the last name first, upper case', () => {
        assert.equal(formatName({ first: 'Ada', last: 'Lovelace' }, 'formal'), 'LOVELACE, Ada');
        assert.equal(formatName({ first: 'Ada' }, 'formal'), 'Ada');
      });
      test('initials, with a missing part', () => {
        assert.equal(formatName({ first: 'Ada', last: 'Lovelace' }, 'initials'), 'AL');
        assert.equal(formatName({ first: 'Ada' }, 'initials'), 'A');
      });
    `,
    explanation: 'Characterization tests record behaviour, not intent: even the oddities (formal style with no last name returns just the first name) are pinned, because a caller may depend on them. With them in place, the refactor can only change structure.',
  }),
  'refactor-review/refactor-safely': refactorEx({
    slug: 'refactor-receipt-green', title: 'Untangle the receipt, tests stay green', tier: 'core',
    prompt: 'The starter `receipt(items)` works and its tests pass. Refactor it without changing a single output: extract a `money(cents)` helper that formats cents as `$12.34`, keep every function under 8 lines, and do not repeat the `\'$\'` literal.',
    starter: code`
      export function receipt(items) {
        let lines = [];
        let total = 0;
        for (const item of items) {
          const line = item.qty * item.cents;
          total += line;
          lines.push(item.name + ' x' + item.qty + ' ' + '$' + (line / 100).toFixed(2));
        }
        lines.push('TOTAL ' + '$' + (total / 100).toFixed(2));
        return lines.join('\\n');
      }
    `,
    solution: code`
      export function money(cents) {
        return '$' + (cents / 100).toFixed(2);
      }

      export function receipt(items) {
        const lines = items.map((item) => item.name + ' x' + item.qty + ' ' + money(item.qty * item.cents));
        const total = items.reduce((sum, item) => sum + item.qty * item.cents, 0);
        return [...lines, 'TOTAL ' + money(total)].join('\\n');
      }
    `,
    tests: [
      { name: 'two items and the total', code: "assert.equal(mod.receipt([{ name: 'tea', qty: 2, cents: 250 }, { name: 'cake', qty: 1, cents: 399 }]), 'tea x2 $5.00\\ncake x1 $3.99\\nTOTAL $8.99');" },
      { name: 'an empty receipt still has a total', code: "assert.equal(mod.receipt([]), 'TOTAL $0.00');" },
      { name: 'cents round as before', code: "assert.equal(mod.receipt([{ name: 'gum', qty: 3, cents: 5 }]), 'gum x3 $0.15\\nTOTAL $0.15');" },
    ],
    structure: { helpers: ['money'], maxFunctionLines: 8, maxLiteralRepeats: 1 },
    explanation: 'The tests were green before and stay green after every step: extract `money`, then replace both formatting expressions, then shorten the loop. That is refactoring under green: structure changes, outputs do not, and the structure rules prove the cleanup actually happened.',
  }),
  'refactor-review/reviewing-diffs': reviewEx({
    slug: 'review-free-shipping-diff', title: 'Review: "simplify the shipping check"', tier: 'core', skills: ['code-reading'],
    prompt: 'This PR is described as "a pure simplification, no behaviour change". Review it for behaviour changes and test problems, and tag each one.',
    before: code`
      export function shippingCents(order) {
        if (order.items.length === 0) return 0;
        if (order.subtotal >= 5000) return 0;
        return order.express ? 1500 : 500;
      }

      test('free shipping from $50', () => assert.equal(shippingCents({ items: [1], subtotal: 5000 }), 0));
    `,
    after: code`
      export function shippingCents(order) {
        if (order.subtotal > 5000) return 0;
        return order.express ? 1500 : 500;
      }

      test('free shipping above $50', () => assert.equal(shippingCents({ items: [1], subtotal: 6000 }), 0));
    `,
    issues: [
      { match: 'if (order.subtotal > 5000) return 0;', category: 'bug', note: 'An order of exactly $50.00 now pays shipping: `>=` became `>`. That is a behaviour change in a PR that claims none.' },
      { match: "test('free shipping above $50'", category: 'test-gap', note: 'The test was moved off the boundary (5000 → 6000), so it no longer catches the change above. A test edited to pass is a red flag.' },
      { match: 'if (order.items.length === 0) return 0;', category: 'bug', note: 'The empty-order guard was deleted: an empty cart is now charged shipping.' },
    ],
    hints: ['Compare each removed line with what replaced it.', 'Would the new test have failed on the old code? On the new code with the old boundary?'],
    explanation: 'Behaviour hides in "simplifications": a boundary operator and a deleted guard. The edited test is the giveaway: it was changed to pass instead of failing on the change, which is exactly what tests-must-fail-without-change is about.',
  }),
};

// ---------------------------------------------------------------- explicit core picks (the derived ones)

export const CORE_CODE = {
  'strategies/entry-points': ['callers-of', 'reading-order'],
  'strategies/names-and-data-flow': ['shape-of', 'untangle-stock'],
  'summarizing/summarize-function': ['untangle-chunk', 'untangle-late-fee'],
  'summarizing/invariants': ['count-in-range', 'interval-problems'],
  'tests-and-features/reading-tests': ['from-tests-slugify'],
  'tests-and-features/extending-modules': ['extend-discount-rules', 'extend-ledger-reverse'],
  'refactor-review/refactor-safely': ['refactor-extract-helpers'],
  'refactor-review/reviewing-diffs': ['diff-stats', 'apply-patch-mismatch'],
};

// ---------------------------------------------------------------- stronger tests (course 53's survivors)

const row = (fn, args, expect) => ({
  name: `${fn}(${args.map((a) => JSON.stringify(a)).join(', ')}) → ${JSON.stringify(expect)}`,
  input: args,
  code: `assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');\nassert.deepStrictEqual(mod.${fn}(...${JSON.stringify(args)}), ${JSON.stringify(expect)});`,
});
const plain = (fn, name, body) => () => ({ name, code: `assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');\n${body}` });

export const EXTRA_TESTS = {
  'summarizing/invariants/interval-problems': [() => row('intervalProblems', [[[1, 2], [1, 3]]], ['overlap at 1'])],
  'refactor-review/reviewing-diffs/changed-files': [() => row('changedFiles', ['--- a/x'], [])],
  'summarizing/invariants/add-interval': [plain('addInterval', 'leaves a frozen schedule unchanged', "const deepFreeze = (v) => { if (v && typeof v === 'object') { Object.values(v).forEach(deepFreeze); Object.freeze(v); } return v; };\nconst input = deepFreeze([[1, 2], [5, 6]]);\nlet got;\nassert.doesNotThrow(() => { got = mod.addInterval(input, [3, 3]); }, 'do not modify the input schedule');\nassert.deepStrictEqual(got, [[1, 2], [3, 3], [5, 6]]);\nassert.doesNotThrow(() => { got = mod.addInterval(input, [2, 5]); });\nassert.deepStrictEqual(got, [[1, 6]]);")],
  'summarizing/invariants/cart-violations': [plain('cartViolations', 'a discount equal to the subtotal is allowed', "assert.deepStrictEqual(mod.cartViolations({ items: [{ id: 'a', qty: 1, price: 500 }], subtotal: 500, discount: 500, total: 0 }), []);")],
  'tests-and-features/reading-tests/from-tests-mask-card': [plain('maskCard', 'exactly 12 digits is long enough', "assert.equal(mod.maskCard('123456789012'), '**** **** 9012');")],
  'tests-and-features/reading-tests/from-tests-wrap': [plain('wrap', 'a width of 1 is allowed', "assert.equal(mod.wrap('a b', 1), 'a\\nb');")],
  'tests-and-features/extending-modules/extend-reducer': [plain('cartReducer', 'SET_QTY 1 keeps the item; an unknown id with qty 0 is the same state; ADD_ITEM never mutates', "const s = { items: [{ id: 'a', qty: 2 }] };\nassert.deepStrictEqual(mod.cartReducer(s, { type: 'SET_QTY', id: 'a', qty: 1 }).items, [{ id: 'a', qty: 1 }]);\nassert.equal(mod.cartReducer(s, { type: 'SET_QTY', id: 'zzz', qty: 0 }), s);\nconst frozen = Object.freeze({ items: Object.freeze([Object.freeze({ id: 'a', qty: 2 })]) });\nassert.deepStrictEqual(mod.cartReducer(frozen, { type: 'ADD_ITEM', id: 'a' }).items, [{ id: 'a', qty: 3 }]);")],
  'summarizing/summarize-function/untangle-shipping-quote': [() => row('quoteShipping', [{ zone: 'local', flags: 'member', items: [{ grams: 6500 }] }], { cents: 0, label: 'Free' })],
  'tests-and-features/extending-modules/extend-discount-rules': [plain('bestDiscount', 'TENOFF applies at exactly 5000', "assert.deepStrictEqual(mod.bestDiscount({ items: [{ price: 5000, qty: 1 }], shipping: 0 }, ['TENOFF']), { code: 'TENOFF', amount: 1000 });")],
  'tests-and-features/extending-modules/extend-validation-rules': [plain('validate', 'a value exactly minLength long passes', "assert.deepStrictEqual(mod.validate({ name: 'Ali' }, { name: ['minLength:3'] }), {});")],
  'refactor-review/refactor-safely/refactor-invoice': [plain('invoice', 'a one-cent tax still gets its line', "assert.deepStrictEqual(mod.invoice([{ name: 'Gum', cents: 20, qty: 1 }], 'CA'), ['1 x Gum @ 0.20', 'Subtotal 0.20', 'Tax 0.01', 'Total 0.21']);")],
  'refactor-review/refactor-safely/refactor-guard-clauses': [plain('blockReason', 'stock equal to the quantity is enough', "assert.equal(mod.blockReason({ verified: true, country: 'US' }, { items: [{ stock: 2, qty: 2 }] }), null);")],
};

/** Applies everything above (mutates and returns the course). */
export function applyCoreShape(course) {
  const used = new Set();
  for (const m of course.modules) for (const l of m.lessons) {
    const key = `${m.id}/${l.id}`;
    const cut = CUT[key] ?? [];
    for (const slug of cut) if (!l.exercises.some((e) => e.id === slug)) throw new Error(`${C}: nothing to cut at ${key}/${slug}`);
    l.exercises = l.exercises.filter((e) => !cut.includes(e.id));
    if (NEW_CORE[key]) l.exercises = [...l.exercises, NEW_CORE[key]];
    for (const slug of CORE_CODE[key] ?? []) {
      const ex = l.exercises.find((e) => e.id === slug);
      if (!ex || ex.type !== 'code') throw new Error(`${C}: no code exercise ${key}/${slug} to mark core`);
      ex.tier = 'core';
    }
    const eb = EXPLAIN_BACKS[key];
    if (eb) {
      const at = l.exercises.findIndex((e) => e.type === 'code' && e.tier === 'core');
      l.exercises.splice(at < 0 ? l.exercises.length : at, 0, eb);
    }
    const r = RETRIEVE[key];
    if (r) {
      l.exercises = [...r.items, ...l.exercises];
      l.explanation = l.explanation.replace(/^(\s*## [^\n]*\n)/, `$1\n${r.recap}\n`);
    }
    for (const ex of l.exercises) {
      const extra = EXTRA_TESTS[`${key}/${ex.id}`];
      if (extra) { ex.tests = [...ex.tests, ...extra.map((make) => make(ex))]; used.add(`${key}/${ex.id}`); }
    }
  }
  const missing = Object.keys(EXTRA_TESTS).filter((k) => !used.has(k));
  if (missing.length) throw new Error(`${C}: extra tests for unknown exercises: ${missing.join(', ')}`);
  return course;
}
