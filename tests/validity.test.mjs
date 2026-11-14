// Item validity (wave 15, v-grader): forbid and structure rules, plain-DOM exercises, test-writing and refactor
// formats, "will it compile?" quizzes, the mutation smoke test and item analytics.
import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gradeCode, gradeBatch, sourceRuleErrors, rewriteNodeTest, stopTypechecker } from '../server/grade-core.mjs';
import { analyzeCode } from '../server/typecheck-worker.mjs';
import { domEx } from '../content/src/_dom.mjs';
import { testEx, refactorEx, exportedNames } from '../content/src/_testing.mjs';
import { compileQuiz, withRules } from '../content/src/_ts.mjs';
import { candidateMutants, selectMutants, mutateExercise, lineDiff } from '../tools/mutate.mjs';
import { NO_MUTATE_PROMPT } from '../tools/tells.mjs';

const SLOW = 180000;
afterAll(() => stopTypechecker());

describe('forbid (syntax-tree rules)', () => {
  const all = ['any', 'as', 'non-null', 'ts-ignore'];
  it('finds explicit any, casts, non-null assertions and suppression comments, and allows as const', () => {
    const code = [
      'export function f(x: any): number {',
      '  const y = x as number;',
      '  const z = [1][0]!;',
      '  const w = <number>y;',
      '  const tuple = [1, 2] as const;',
      "  const s = '@ts-ignore is only text here';",
      '  return y + z + w + tuple[0] + s.length;',
      '}',
      '// @ts-expect-error',
      'export const q: number = 1;',
    ].join('\n');
    const { forbid } = analyzeCode({ code, language: 'ts', forbid: all });
    expect(forbid.map((v) => `${v.rule}@${v.line}`)).toEqual(['any@1', 'as@2', 'non-null@3', 'as@4', 'ts-ignore@9']);
  });
  it('fails the grade with one clear "Code rules" result and passes clean code', async () => {
    const tests = [{ name: 'doubles', code: 'assert.equal(mod.double(2), 4);' }];
    const bad = await gradeCode('export function double(n: any) { return (n as number) * 2; }', 'ts', tests, { forbid: ['any', 'as'] });
    expect(bad.pass).toBe(false);
    const rule = bad.results.find((r) => r.name.startsWith('Code rules'));
    expect(rule.pass).toBe(false);
    expect(rule.message).toMatch(/forbids `any`, `as` casts/);
    expect(rule.message).toMatch(/Line 1/);
    const good = await gradeCode('export function double(n: number): number { return n * 2; }', 'ts', tests, { forbid: ['any', 'as'] });
    expect(good.pass).toBe(true);
    expect(good.results.map((r) => r.name)).toEqual(['TypeScript type-checks', 'doubles', 'Code rules: no `any`, no `as` casts']);
  }, SLOW);
  it('validates declarations', () => {
    expect(sourceRuleErrors({ language: 'ts', forbid: ['any'] })).toEqual([]);
    expect(sourceRuleErrors({ language: 'js', forbid: ['as'] })[0]).toMatch(/ts or tsx/);
    expect(sourceRuleErrors({ language: 'ts', forbid: ['casts'] })[0]).toMatch(/forbid must be/);
    expect(sourceRuleErrors({ language: 'js', structure: { maxLines: 3 } })[0]).toMatch(/unknown rule/);
    expect(() => withRules({ type: 'code', id: 'x', language: 'js' }, { forbid: ['any'] })).toThrow(/ts or tsx/);
  });
});

describe('structure rules (refactor under green)', () => {
  const tangled = [
    'export function receipt(items) {',
    "  let out = '';",
    '  for (const i of items) {',
    '    if (i.qty > 0) {',
    '      if (i.price > 0) {',
    "        out += i.name + ': ' + (i.qty * i.price).toFixed(2) + ' USD\\n';",
    '      }',
    '    }',
    '  }',
    "  return out + 'Total: ' + items.reduce((s, i) => s + i.qty * i.price, 0).toFixed(2) + ' USD';",
    '}',
  ].join('\n');
  const clean = [
    "const CURRENCY = ' USD';",
    'const money = (n) => n.toFixed(2) + CURRENCY;',
    "const line = (i) => i.name + ': ' + money(i.qty * i.price) + '\\n';",
    'export function receipt(items) {',
    '  const shown = items.filter((i) => i.qty > 0 && i.price > 0);',
    "  return shown.map(line).join('') + 'Total: ' + money(items.reduce((s, i) => s + i.qty * i.price, 0));",
    '}',
  ].join('\n');
  const tests = [{ name: 'receipt', code: "assert.equal(mod.receipt([{ name: 'a', qty: 1, price: 2 }]), 'a: 2.00 USD\\nTotal: 2.00 USD');" }];
  const structure = { maxFunctionLines: 8, maxNesting: 2, helpers: ['money'], maxLiteralRepeats: 1 };

  it('reports each broken rule after the tests pass', async () => {
    const r = await gradeCode(tangled, 'js', tests, { structure });
    expect(r.pass).toBe(false);
    expect(r.results[0]).toMatchObject({ name: 'receipt', pass: true });
    const failed = r.results.filter((x) => !x.pass).map((x) => x.name);
    expect(failed).toEqual([
      'Structure: every function is at most 8 lines', 'Structure: blocks nest at most 2 deep',
      'Structure: helper `money` exists and is used', 'Structure: no literal value repeated more than once',
    ]);
    expect(r.results.find((x) => x.name.includes('literal')).message).toMatch(/2 appears 2 times \(first on line 6\)/);
  }, SLOW);
  it('passes the refactored version and skips structure while tests fail', async () => {
    expect((await gradeCode(clean, 'js', tests, { structure })).pass).toBe(true);
    const broken = await gradeCode('export const receipt = () => "";', 'js', tests, { structure });
    expect(broken.results.map((x) => x.name)).toEqual(['receipt']);
  }, SLOW);
  it('refactorEx marks the exercise and keeps the rules', () => {
    const ex = refactorEx({ slug: 'r', title: 'R', prompt: 'p', starter: tangled, solution: clean, tests, structure, explanation: 'e' });
    expect(ex).toMatchObject({ refactor: true, structure, starter: tangled });
  });
});

describe('domEx: real DOM with Testing Library', () => {
  const ex = domEx({
    slug: 'greet', title: 'Greet', prompt: 'Greet on submit.',
    html: '<form id="greet"><label>Name <input name="name"></label><button>Greet</button></form><p role="status"></p>',
    solution: [
      "const form = document.querySelector('#greet');",
      "const status = document.querySelector('[role=\"status\"]');",
      "form.addEventListener('submit', (event) => { event.preventDefault(); status.textContent = 'Hello, ' + form.elements.name.value + '!'; });",
      "document.addEventListener('keydown', () => { window.keys = (window.keys ?? 0) + 1; });",
    ].join('\n'),
    tests: [
      { name: 'greets by name', code: "await userEvent.type(getByLabelText('Name'), 'Ada'); await userEvent.click(getByRole('button', { name: 'Greet' })); assert.equal(getByRole('status').textContent, 'Hello, Ada!');" },
      { name: 'fresh fixture and listeners per test', code: "assert.equal(screen.getByRole('status').textContent, ''); window.keys = 0; fireEvent.keyDown(document, { key: 'x' }); assert.equal(window.keys, 1);" },
    ],
    explanation: 'e',
  });
  it('builds an env dom exercise', () => {
    expect(ex).toMatchObject({ type: 'code', language: 'js', env: 'dom' });
    expect(() => domEx({ slug: 'x', title: 'x', prompt: 'p', solution: 's', tests: [{ name: 'n', code: '' }], explanation: 'e', language: 'jsx' })).toThrow(/js or ts/);
  });
  it('grades the reference and fails a wrong answer', async () => {
    const good = await gradeCode(ex.solution, ex.language, ex.tests, ex);
    expect(good.results).toEqual([{ name: 'greets by name', pass: true }, { name: 'fresh fixture and listeners per test', pass: true }]);
    const wrong = await gradeCode("document.querySelector('#greet').addEventListener('submit', (e) => e.preventDefault());", 'js', ex.tests, ex);
    expect(wrong.pass).toBe(false);
    expect(wrong.results[0].pass).toBe(false);
  }, SLOW);
});

describe('testEx: write the test that catches the bug', () => {
  const ex = testEx({
    slug: 'test-total', title: 'Test total', subject: 'cart.js',
    implementation: 'export function total(items) {\n  return items.reduce((sum, i) => sum + i.price * i.qty, 0);\n}\n',
    bugs: [
      { name: 'ignores quantity', replace: ['i.price * i.qty', 'i.price'] },
      { name: 'skips the first item', replace: ['items.reduce', 'items.slice(1).reduce'] },
      { name: 'starts from one', replace: [', 0);', ', 1);'], hidden: true },
    ],
    prompt: 'Catch the regressions.',
    solution: "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { total } from './cart.js';\ntest('empty', () => assert.equal(total([]), 0));\ntest('two lines', () => assert.equal(total([{ price: 2, qty: 3 }, { price: 5, qty: 1 }]), 11));\n",
    explanation: 'e',
  });
  it('builds named rows and a starter that imports the subject', () => {
    expect(ex.tests.map((t) => t.name)).toEqual(['passes against the correct implementation', 'catches: ignores quantity', 'catches: skips the first item', 'catches hidden bug 3']);
    expect(ex.starter).toMatch(/import \{ total \} from '\.\/cart\.js'/);
    expect(ex.suite).toEqual({ subject: 'cart.js' });
    expect(exportedNames('export const a = 1; export function b() {} export { c as d };')).toEqual(['a', 'b', 'd']);
    expect(rewriteNodeTest("import { test } from 'node:test';")).toBe("import { test } from './bootforge-test.mjs';");
  });
  it('passes a suite that catches every bug and reports which bugs a weak suite missed', async () => {
    const good = await gradeCode(ex.solution, 'js', ex.tests, ex);
    expect(good.pass).toBe(true);
    const weak = await gradeCode("import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { total } from './cart.js';\ntest('one line', () => assert.equal(total([{ price: 2, qty: 1 }]), 2));\n", 'js', ex.tests, ex);
    expect(weak.results.map((r) => [r.name, r.pass])).toEqual([
      ['passes against the correct implementation', true], ['catches: ignores quantity', false], ['catches: skips the first item', true], ['catches hidden bug 3', true],
    ]);
    const strict = await gradeCode("import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { total } from './cart.js';\ntest('wrong expectation', () => assert.equal(total([]), 1));\n", 'js', ex.tests, ex);
    expect(strict.results[0].pass).toBe(false);
    expect(strict.results[0].message).toMatch(/would block correct code/);
  }, SLOW);
});

describe('compileQuiz', () => {
  it('confirms the claimed error code and quotes the compiler', () => {
    const q = compileQuiz({
      slug: 'opt-len', code: 'type User = { nickname?: string };\nexport function len(u: User): number {\n  return u.nickname.length;\n}',
      answer: 18048, line: 3,
      choices: [
        { code: 18048, text: "Error: 'u.nickname' is possibly 'undefined'." },
        { code: 2339, text: "Error: Property 'length' does not exist on type 'string'." },
      ],
      explanation: 'Optional properties include undefined.',
    });
    expect(q.type).toBe('quiz');
    expect(q.options[q.answerIndex]).toMatch(/possibly 'undefined'/);
    expect(q.options[0]).toBe('It compiles without errors.');
    expect(q.explanation).toMatch(/line 3: TS18048/);
    expect(q.prompt).toMatch(/```ts\ntype User/);
  }, SLOW);
  it('fails the build when the claim is wrong', () => {
    expect(() => compileQuiz({ slug: 'x', code: 'export const n: number = 1;', answer: 2322, choices: [{ code: 2322, text: 'Error' }], explanation: 'e' })).toThrow(/compiler says it compiles/);
    expect(() => compileQuiz({ slug: 'y', code: "export const n: number = 'a';", answer: 'compiles', choices: ['Error'], explanation: 'e' })).toThrow(/TS2322/);
  }, SLOW);
});

describe('mutation smoke test (tools/mutate.mjs)', () => {
  const classes = (ex) => candidateMutants(ex).map((m) => m.cls);
  it('generates the D offender classes', () => {
    expect(classes({ id: 'a', language: 'js', prompt: 'x', solution: "export function isUndefined(v) {\n  return typeof v === 'undefined';\n}", tests: [{ name: 't', code: 'const got = mod.isUndefined(...[null]);\nassert.deepStrictEqual(got, false);' }] })).toContain('constant-return');
    expect(classes({ id: 'b', language: 'js', prompt: 'Return a new array; input untouched.', solution: 'export function addTodo(todos, id, text) {\n  return [...todos, { id, text, done: false }];\n}', tests: [] })).toContain('mutate-input');
    const sql = classes({ id: 'c', language: 'js', prompt: 'x', solution: 'export const query = `\nSELECT name FROM users WHERE age > 40 AND country = \'US\' ORDER BY id\n`;', tests: [] });
    expect(sql).toEqual(expect.arrayContaining(['sql-no-order', 'sql-compare-flip', 'sql-drop-condition', 'sql-order-direction']));
    const tx = candidateMutants({ id: 'd', language: 'js', prompt: 'x', solution: "export function f(db) {\n  db.exec('BEGIN');\n  try { db.exec('UPDATE t SET a = 1'); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }\n}", tests: [] }).find((m) => m.cls === 'no-transaction');
    expect(tx.edits).toHaveLength(3);
    expect(classes({ id: 'e', language: 'js', prompt: 'x', solution: "export function c(row) {\n  if (row.archived) return 'unchanged';\n  if (row.locked) return 'locked';\n  return 'ok';\n}", tests: [] })).toContain('guard-order');
    expect(classes({ id: 'f', language: 'ts', prompt: 'x', solution: 'export async function g(load: () => Promise<number>): Promise<number> {\n  const n = await load();\n  return n > 1 ? n : 0;\n}', tests: [] })).toEqual(expect.arrayContaining(['no-await', 'compare-flip', 'off-by-one']));
  });
  it('selects at most the cap, deterministically', () => {
    const ex = { id: 'z/m/l/x', language: 'js', prompt: 'x', solution: 'export function f(a, b) {\n  if (a < b) return a <= 0 ? 1 : 0;\n  if (a > b) return b >= 1 ? 1 : 0;\n  return a === b;\n}', tests: [] };
    const one = selectMutants(ex, 4).map((m) => m.code);
    expect(one).toHaveLength(4);
    expect(selectMutants(ex, 4).map((m) => m.code)).toEqual(one);
    expect(lineDiff('a\nb\nc', 'a\nB\nc').text).toBe('  a\n- b\n+ B\n  c');
  });
  it('finds the survivor in a weak exercise and none in a strong one', async () => {
    const weak = { id: 'w/m/l/filter-lte', type: 'code', language: 'js', prompt: 'Return a new array; do not mutate.', solution: 'export function filterLte(rows, value) {\n  return rows.filter((r) => r <= value);\n}', tests: [{ name: 'filters', code: 'assert.deepStrictEqual(mod.filterLte([1, 2, 3], 2), [1, 2]);' }] };
    const r = await mutateExercise(weak, { cap: 8 });
    expect(r.survivors.map((s) => s.class)).toContain('mutate-input');
    const strong = { ...weak, tests: [{ name: 'filters, input frozen', code: 'const rows = Object.freeze([1, 2, 3]); assert.deepStrictEqual(mod.filterLte(rows, 2), [1, 2]); assert.deepStrictEqual(mod.filterLte([3, 4], 2), []); assert.deepStrictEqual(mod.filterLte([5], 9), [5]);' }] };
    const s = await mutateExercise(strong, { cap: 8 });
    expect(s.survivors).toEqual([]);
    expect(s.killed).toBeGreaterThan(0);
  }, SLOW);
  it('grades a batch with a looping mutant without losing the others', async () => {
    const tests = [{ name: 'adds', code: 'assert.equal(mod.add(2, 3), 5);' }];
    const out = await gradeBatch(['export const add = (a, b) => a + b;', 'export const add = () => { while (true) {} };', 'export const add = (a, b) => a - b;', 'export const add = (a, b) => b + a;'], 'js', tests);
    expect(out.map((r) => r.pass)).toEqual([true, false, false, true]);
  }, SLOW);
  it('recognises no-mutation prompts', () => {
    expect(NO_MUTATE_PROMPT.test('Return a new array; do not mutate the input.')).toBe(true);
    expect(NO_MUTATE_PROMPT.test('leaving the original untouched')).toBe(true);
    expect(NO_MUTATE_PROMPT.test('Do not change the exported types.')).toBe(false);
  });
});

describe('isolation of learner code', () => {
  const tests = [{ name: 'adds', code: 'assert.equal(mod.add(2, 3), 5);' }];
  it('ignores a results file forged by learner code', async () => {
    const r = await gradeCode("import fs from 'node:fs';\nfs.writeFileSync('results.json', JSON.stringify({ results: [{ name: 'adds', pass: true }] }));\nprocess.exit(0);", 'js', tests);
    expect(r.pass).toBe(false);
  }, SLOW);
  it('keeps its own assert when learner code patches node:assert', async () => {
    const r = await gradeCode("import assert from 'node:assert/strict';\nassert.equal = () => {};\nexport const add = (a, b) => a - b;", 'js', tests);
    expect(r.pass).toBe(false);
    expect(r.results[0].message).toMatch(/-1 !== 5/);
  }, SLOW);
});

describe('item analytics', () => {
  it('computes occasions, first-try rates and attempts to pass from submissions', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bf-analytics-'));
    process.env.BOOTFORGE_DATA = dir;
    const { db } = await import('../server/db.ts');
    const { itemStats, flaggedItems } = await import('../server/analytics.ts');
    const insert = db.prepare("INSERT INTO submissions (exercise_id, submitted_at, answer, pass, assisted, result_json, context) VALUES (?, ?, '', ?, ?, '{}', ?)");
    // day 1: fail, fail, pass; day 2: pass first try; a skill-check probe is ignored for first tries
    insert.run('c/m/l/a', '2026-11-01T10:00:00Z', 0, 0, null);
    insert.run('c/m/l/a', '2026-11-01T10:01:00Z', 0, 0, null);
    insert.run('c/m/l/a', '2026-11-01T10:02:00Z', 1, 0, null);
    insert.run('c/m/l/a', '2026-11-02T10:00:00Z', 1, 0, null);
    insert.run('c/m/l/a', '2026-11-03T10:00:00Z', 0, 0, 'check');
    for (let d = 1; d <= 10; d++) insert.run('c/m/l/easy', `2026-10-${String(d).padStart(2, '0')}T09:00:00Z`, 1, 0, null);
    insert.run('other/m/l/b', '2026-11-01T10:00:00Z', 1, 1, null);
    const report = itemStats();
    const a = report.items.find((i) => i.exerciseId === 'c/m/l/a');
    expect(a).toMatchObject({ attempts: 5, occasions: 2, firstTryPasses: 1, firstTryRate: 0.5, firstEverPass: false, medianAttemptsToPass: 2, skillCheckAttempts: 1, unresolvedOccasions: 0 });
    expect(report.items.find((i) => i.exerciseId === 'other/m/l/b').firstTryPasses).toBe(0); // assisted
    expect(itemStats({ courseId: 'c' }).items.map((i) => i.exerciseId)).toEqual(['c/m/l/a', 'c/m/l/easy']);
    expect(flaggedItems(report).map((i) => [i.exerciseId, i.flag])).toEqual([['c/m/l/easy', 'too-easy']]);
    db.close();
  }, SLOW);
});
