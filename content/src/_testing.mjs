// Test-writing and refactoring formats (review D "missing formats" 2 and 4, B-10).
//   testEx      the learner writes node:test + node:assert tests for a module; graded against the correct
//               module (must pass) and each buggy variant (must fail)
//   refactorEx  the starter already passes the tests; the learner restructures it under `structure` rules
// Both are code exercises run by server/grade-core.mjs. See the matching sections of CONTENT_GUIDE.md.
//
// testEx generalizes testing-quality's suiteEx (`verify(candidate)` against candidate FUNCTIONS): the subject is a
// whole module the learner imports by path, the learner uses real `node:test` syntax, and bugs can be written as
// single edits of the correct module (like hunt() variants in _reading.mjs).
import { codeEx } from './_lib.mjs';
import { withRules } from './_ts.mjs';

const fence = (language, code) => `\`\`\`${language}\n${String(code).replace(/^\n+|\s+$/g, '')}\n\`\`\``;

/** Exported names of a module source (function, const/let, class), for the starter's import line. */
export function exportedNames(source) {
  const names = new Set();
  for (const m of String(source).matchAll(/\bexport\s+(?:default\s+)?(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/g)) names.add(m[1]);
  for (const m of String(source).matchAll(/\bexport\s*\{([^}]*)\}/g)) for (const part of m[1].split(',')) {
    const name = part.trim().split(/\s+as\s+/).pop()?.trim();
    if (name && name !== 'default') names.add(name);
  }
  return [...names];
}

function applyReplace(slug, source, [from, to], bugName) {
  const first = source.indexOf(from);
  if (first < 0) throw new Error(`testEx ${slug}: bug "${bugName}": replace text not found in the implementation`);
  if (source.indexOf(from, first + 1) >= 0) throw new Error(`testEx ${slug}: bug "${bugName}": replace text occurs more than once`);
  return source.slice(0, first) + to + source.slice(first + from.length);
}

/**
 * "Write the test that catches this bug." The learner's file is a test suite:
 *
 *   import { test } from 'node:test';
 *   import assert from 'node:assert/strict';
 *   import { total } from './cart.js';
 *   test('multiplies price by quantity', () => { assert.equal(total([{ price: 2, qty: 3 }]), 6); });
 *
 * Grading imports the suite once per implementation: the correct `implementation` (and any `alsoCorrect`
 * versions) must pass every test; each entry of `bugs` must make at least one test fail (an assertion, a throw,
 * or a top-level error). Results are one row per implementation: "passes against the correct implementation",
 * "catches: <bug name>" (or "catches hidden bug 2" with `hidden: true`), so the learner sees which bugs slipped by.
 *
 *   testEx({
 *     slug: 'test-cart-total', title: 'Test the cart total',
 *     subject: 'cart.js',
 *     implementation: code`
 *       export function total(items) {
 *         return items.reduce((sum, i) => sum + i.price * i.qty, 0);
 *       }
 *     `,
 *     bugs: [
 *       { name: 'ignores quantity', replace: ['i.price * i.qty', 'i.price'] },
 *       { name: 'skips the first item', replace: ['items.reduce', 'items.slice(1).reduce'] },
 *       { name: 'starts from 1', replace: [', 0);', ', 1);'], hidden: true },
 *     ],
 *     prompt: 'A teammate broke `total` twice last month. Write tests that would have caught both regressions.',
 *     solution: code`
 *       import { test } from 'node:test';
 *       import assert from 'node:assert/strict';
 *       import { total } from './cart.js';
 *       test('empty cart', () => assert.equal(total([]), 0));
 *       test('price times quantity, every line', () => {
 *         assert.equal(total([{ price: 2, qty: 3 }, { price: 5, qty: 1 }]), 11);
 *       });
 *     `,
 *     explanation: '...',
 *   })
 *
 * Supported node:test API (a shim; the real runner never starts): test/it (with options { skip }),
 * describe/suite (synchronous bodies), beforeEach/afterEach (scoped to describe), before, test.skip/todo,
 * and the real `mock` (mock.fn, mock.method, mock.timers). Each test has a 2 s limit (`perTestMs`).
 * Bugs: `source` (a whole module) or `replace: [from, to]` (one exact edit of the implementation, must occur once).
 * `files` adds shared modules next to the subject (e.g. { 'money.js': '...' }). The prompt shows the correct
 * implementation unless `showSource: false`; the starter imports every export of it unless you pass `starter`.
 * Language js (or ts with typecheck off: the subject is not visible to the type checker).
 */
export function testEx({ slug, subject = 'subject.js', implementation, alsoCorrect = [], bugs, files, showSource = true, prompt, starter, language = 'js', perTestMs, skills = ['testing', 'test-design'], ...rest }) {
  if (!slug) throw new Error('testEx: missing slug');
  if (!/^[\w.-]+\.m?js$/.test(subject)) throw new Error(`testEx ${slug}: subject must be a file name like cart.js`);
  if (typeof implementation !== 'string' || !implementation.trim()) throw new Error(`testEx ${slug}: missing implementation`);
  if (!Array.isArray(bugs) || !bugs.length) throw new Error(`testEx ${slug}: needs at least one bug`);
  if (!['js', 'ts'].includes(language)) throw new Error(`testEx ${slug}: language must be js or ts`);
  if (files !== undefined && (typeof files !== 'object' || Object.entries(files).some(([k, v]) => !/^[\w.-]+\.m?js$/.test(k) || typeof v !== 'string' || k === subject))) throw new Error(`testEx ${slug}: files maps other module names to source strings`);
  const correct = [implementation, ...alsoCorrect];
  const variants = bugs.map((b, i) => {
    if (!b || typeof b.name !== 'string' || !b.name.trim()) throw new Error(`testEx ${slug}: bug ${i + 1} needs a name`);
    const source = typeof b.source === 'string' ? b.source : Array.isArray(b.replace) ? applyReplace(slug, implementation, b.replace, b.name) : null;
    if (source === null) throw new Error(`testEx ${slug}: bug "${b.name}" needs source or replace`);
    if (correct.includes(source)) throw new Error(`testEx ${slug}: bug "${b.name}" is identical to a correct implementation`);
    return { name: b.hidden ? `catches hidden bug ${i + 1}` : `catches: ${b.name}`, source, label: b.hidden ? `hidden bug ${i + 1}` : b.name };
  });
  const names = variants.map((v) => v.name);
  if (new Set(names).size !== names.length) throw new Error(`testEx ${slug}: bug names must be unique`);
  const tests = [
    ...correct.map((src, i) => ({
      name: correct.length > 1 ? `passes against correct version ${i + 1}` : 'passes against the correct implementation',
      input: { implementation: subject, expected: 'every test passes' },
      code: `suite.expectPass(await suite.run(${JSON.stringify(src)}), ${JSON.stringify(correct.length > 1 ? `correct version ${i + 1}` : 'the correct implementation')});`,
    })),
    ...variants.map((v) => ({
      name: v.name,
      input: { implementation: `${subject} with a bug`, expected: 'at least one test fails' },
      code: `suite.expectFail(await suite.run(${JSON.stringify(v.source)}), ${JSON.stringify(v.label)});`,
    })),
  ];
  const exportsList = exportedNames(implementation);
  const defaultStarter = [
    "import { test, describe } from 'node:test';",
    "import assert from 'node:assert/strict';",
    exportsList.length ? `import { ${exportsList.join(', ')} } from './${subject}';` : `import * as subject from './${subject}';`,
    '',
    "test('describe the behaviour you check', () => {",
    '  // arrange inputs, call the function, assert the exact result',
    '});',
    '',
  ].join('\n');
  const fullPrompt = [
    prompt,
    showSource ? `\`${subject}\` (the correct version):\n\n${fence('js', implementation)}` : null,
    `Write tests with \`node:test\` and \`node:assert/strict\` that import from \`./${subject}\`. The grader runs your file against the correct module (every test must pass) and against ${variants.length === 1 ? 'a buggy version' : `${variants.length} buggy versions`} (at least one test must fail for each).`,
  ].filter(Boolean).join('\n\n');
  const ex = codeEx({
    slug, language, prompt: fullPrompt, tests, skills,
    starter: starter ?? defaultStarter,
    format: 'test-writing',
    ...(language === 'ts' ? { typecheck: false } : {}),
    ...rest,
  });
  return { ...ex, suite: { subject, ...(files ? { files } : {}), ...(perTestMs ? { perTestMs } : {}) } };
}

/**
 * "Refactor while keeping the tests green." The starter is working but tangled code that already passes the
 * tests; grading runs the tests, then the `structure` rules (see withRules in _ts.mjs), so the learner must
 * restructure without changing behaviour. The validator checks that the starter passes the tests and breaks
 * at least one rule, and that the solution passes everything.
 *
 *   refactorEx({
 *     slug: 'refactor-receipt', title: 'Untangle the receipt',
 *     prompt: 'Keep the output identical. Extract a `money(cents)` helper, keep functions under 12 lines.',
 *     starter: messyReceiptSource, solution: cleanReceiptSource,
 *     tests: [...], structure: { helpers: ['money'], maxFunctionLines: 12, maxLiteralRepeats: 1 },
 *     explanation: '...',
 *   })
 */
export function refactorEx({ structure, forbid, starter, ...rest }) {
  if (!structure) throw new Error(`refactorEx ${rest.slug}: needs structure rules`);
  if (typeof starter !== 'string' || !starter.trim()) throw new Error(`refactorEx ${rest.slug}: the starter is the code to refactor`);
  return { ...withRules(codeEx({ ...rest, starter }), { forbid, structure }), refactor: true };
}
