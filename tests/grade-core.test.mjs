import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  gradeCode, runSnippet, normalizeOutput, typecheckEnabled, setTypecheckOptOutFile, stopTypechecker,
  importedPackages, sweepGradeDirs, GRADE_ROOT, TYPECHECK_RESULT,
} from '../server/grade-core.mjs';

// The first type check parses lib + @types/node and the first jsx grade builds the DOM bundle:
// seconds on an idle machine, much longer on a busy one.
const SLOW = 180000;
afterAll(() => stopTypechecker());

describe('gradeCode', () => {
  it('passes a correct solution', async () => {
    const r = await gradeCode(
      'export function add(a, b) { return a + b; }',
      'js',
      [{ name: 'adds', code: 'assert.equal(mod.add(2, 3), 5);' }]
    );
    expect(r.pass).toBe(true);
    expect(r.results).toHaveLength(1);
  });

  it('fails a wrong solution with the assertion message', async () => {
    const r = await gradeCode(
      'export function add(a, b) { return a - b; }',
      'js',
      [{ name: 'adds', input: [2, 3], code: 'assert.equal(mod.add(2, 3), 5);' }]
    );
    expect(r.pass).toBe(false);
    expect(r.results[0].message).toBeTruthy();
    expect(r.results[0].input).toBe('[ 2, 3 ]');
    expect(r.results[0].expected).toBe('5');
    expect(r.results[0].actual).toBe('-1');
  });

  it('reports syntax errors as a load failure, not a crash', async () => {
    const r = await gradeCode('export function {', 'js', [
      { name: 'x', code: 'assert.ok(true);' },
    ]);
    expect(r.pass).toBe(false);
    expect(r.results[0].name).toMatch(/loads/);
  });

  it('transpiles TypeScript', async () => {
    const r = await gradeCode(
      'export function id<T>(x: T): T { return x; }',
      'ts',
      [{ name: 'identity', code: "assert.equal(mod.id('a'), 'a');" }]
    );
    expect(r.pass).toBe(true);
    expect(r.results.map((x) => x.name)).toEqual([TYPECHECK_RESULT, 'identity']);
  }, SLOW);

  it('reports TS syntax errors cleanly', async () => {
    const r = await gradeCode('const x: = 5', 'ts', [{ name: 'x', code: 'assert.ok(true);' }]);
    expect(r.pass).toBe(false);
  }, SLOW);

  it('times out infinite loops', async () => {
    const r = await gradeCode('while (true) {}', 'js', [{ name: 'x', code: 'assert.ok(true);' }]);
    expect(r.pass).toBe(false);
    expect(r.results[0].name).toBe('finishes in time');
  }, 60000);

  it('supports async tests', async () => {
    const r = await gradeCode(
      'export async function later() { return 7; }',
      'js',
      [{ name: 'awaits', code: 'const v = await mod.later(); assert.equal(v, 7);' }]
    );
    expect(r.pass).toBe(true);
  });

  it('keeps learner output separate from test results', async () => {
    const r = await gradeCode('console.log("__BOOTFORGE_RESULTS__[]"); export const answer = 1;', 'js', [
      { name: 'correct answer', input: { request: 'answer' }, code: 'assert.equal(mod.answer, 2);' },
    ]);
    expect(r.pass).toBe(false);
    expect(r.results).toHaveLength(1);
    expect(r.results[0].input).toContain('answer');
    expect(r.stdout).toContain('__BOOTFORGE_RESULTS__[]');
  });

  it('preserves export identity through aliases, default objects, and return values', async () => {
    const r = await gradeCode('export const a = () => a; export { a as b }; export default { a };', 'js', [
      { name: 'aliases', code: 'assert.strictEqual(mod.a, mod.b); assert.strictEqual(mod.default.a, mod.a); assert.strictEqual(mod.a(), mod.a);' },
    ]);
    expect(r.pass).toBe(true);
  });

  it('does not mistake an early successful exit for completed tests', async () => {
    const r = await gradeCode('process.exit(0);', 'js', [{ name: 'must run', code: 'assert.fail();' }]);
    expect(r.pass).toBe(false);
    expect(r.results[0].message).toContain('before grading finished');
  });

  it('captures circular values without breaking feedback', async () => {
    const r = await gradeCode('export function value() { const x = {}; x.self = x; return x; }', 'js', [
      { name: 'object shape', code: 'assert.deepStrictEqual(mod.value(), {});' },
    ]);
    expect(r.pass).toBe(false);
    expect(r.results[0].actual).toContain('Circular');
    expect(r.results[0].expected).toBe('{}');
  });
});

describe('TypeScript type checking (E1)', () => {
  const sumTests = [{ name: 'adds', code: 'assert.equal(mod.sum([1, 2]), 3);' }];

  it('fails a type error with a readable message and still runs the tests', async () => {
    const r = await gradeCode('export function sum(xs: number[]): number { return xs.reduce((a, b) => a + b, 0); }\nexport const label: string = sum([1]);', 'ts', sumTests);
    expect(r.pass).toBe(false);
    expect(r.results.map((x) => x.name)).toEqual([TYPECHECK_RESULT, 'adds']);
    expect(r.results[0].pass).toBe(false);
    expect(r.results[0].message).toMatch(/1 type error:\n2:14 TS2322 Type 'number' is not assignable to type 'string'\./);
    expect(r.results[1].pass).toBe(true);
    expect(r.typeResults).toBe(1);
  }, SLOW);

  it('catches an any-typed signature through typeTests, graded by the compiler alone', async () => {
    const typeTests = [
      '// test: sum takes an array of numbers',
      'const p: Expect<Equal<Parameters<typeof mod.sum>, [xs: number[]]>> = true;',
      '// test: sum returns a number',
      'const r: Expect<Equal<ReturnType<typeof mod.sum>, number>> = true;',
      '// test: rejects strings',
      '// @ts-expect-error',
      "mod.sum(['1']);",
    ].join('\n');
    const loose = await gradeCode('export function sum(xs: any): any { return xs.reduce((a: any, b: any) => a + b, 0); }', 'ts', [], { typeTests });
    expect(loose.pass).toBe(false);
    expect(loose.results.map((x) => x.name)).toEqual([TYPECHECK_RESULT, 'sum takes an array of numbers', 'sum returns a number', 'rejects strings']);
    expect(loose.results[0].pass).toBe(true); // `any` is legal under strict; only the type tests catch it
    expect(loose.results.slice(1).every((x) => !x.pass)).toBe(true);
    expect(loose.results[3].message).toMatch(/expected to be a type error, but it compiles/);
    const typed = await gradeCode('export function sum(xs: number[]): number { return xs.reduce((a, b) => a + b, 0); }', 'ts', [], { typeTests });
    expect(typed.pass).toBe(true);
    expect(typed.results).toHaveLength(4);
  }, SLOW);

  it('reports type-test diagnostics under the nearest preceding label', async () => {
    const typeTests = '// test: id is a number\nconst a: Expect<Equal<typeof mod.user.id, number>> = true;\n\n// test: name is a string\nconst b: Expect<Equal<typeof mod.user.name, string>> = true;';
    const r = await gradeCode('export const user = { id: 1, name: 2 };', 'ts', [], { typeTests });
    const byName = Object.fromEntries(r.results.map((x) => [x.name, x]));
    expect(byName['id is a number'].pass).toBe(true);
    expect(byName['name is a string'].pass).toBe(false);
    expect(byName['name is a string'].message).toMatch(/^5:\d+ TS\d+ /);
  }, SLOW);

  it('rejects @ts-nocheck and @ts-ignore in learner code', async () => {
    for (const directive of ['// @ts-nocheck', '// @ts-ignore', '/* @ts-expect-error */']) {
      const r = await gradeCode(`${directive}\nexport const n: number = 'one' as any as number;\nexport function sum(xs: number[]) { return xs.reduce((a, b) => a + b, 0); }`, 'ts', sumTests);
      expect(r.pass).toBe(false);
      expect(r.results[0]).toMatchObject({ name: TYPECHECK_RESULT, pass: false });
      expect(r.results[0].message).toMatch(new RegExp(`Remove the ${directive.replace(/[/* ]/g, '')} comment`));
      expect(r.results[1].pass).toBe(true);
    }
  }, SLOW);

  it('applies the default policy and honours typecheck: false and the opt-out file', async () => {
    expect(typecheckEnabled({ language: 'js' })).toBe(false);
    expect(typecheckEnabled({ language: 'ts' })).toBe(true);
    expect(typecheckEnabled({ language: 'tsx', typecheck: false })).toBe(false);
    expect(typecheckEnabled({ language: 'ts', typecheck: false, typeTests: '// test: x' })).toBe(false);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bf-optout-'));
    const file = path.join(dir, 'optout.json');
    fs.writeFileSync(file, JSON.stringify(['course/mod/lesson/loose']));
    try {
      setTypecheckOptOutFile(file);
      const ex = { id: 'course/mod/lesson/loose', language: 'ts' };
      expect(typecheckEnabled(ex)).toBe(false);
      expect(typecheckEnabled(ex, { optOut: false })).toBe(true);
      expect(typecheckEnabled({ ...ex, typecheck: true })).toBe(true);
      const sloppy = 'export function sum(xs: number[]): number { return xs.reduce((a, b) => a + b, 0); }\nexport const label: string = sum([1]);';
      const opted = await gradeCode(sloppy, 'ts', sumTests, ex);
      expect(opted.pass).toBe(true);
      expect(opted.results.map((x) => x.name)).toEqual(['adds']);
      const checked = await gradeCode(sloppy, 'ts', sumTests, { ...ex, id: 'course/mod/lesson/other' });
      expect(checked.pass).toBe(false);
    } finally {
      setTypecheckOptOutFile();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }, SLOW);
});

describe('React components in jsdom (E2)', () => {
  it('grades a jsx counter by clicking the real button', async () => {
    const tests = [
      { name: 'starts at zero', code: "rtl.render(React.createElement(mod.Counter)); assert.ok(rtl.screen.getByRole('button', { name: 'Count: 0' }));" },
      { name: 'increments on click', code: "rtl.render(React.createElement(mod.Counter)); await rtl.userEvent.click(rtl.screen.getByRole('button')); assert.ok(rtl.screen.getByRole('button', { name: 'Count: 1' }));" },
      { name: 'each test starts from a clean document', code: "assert.equal(document.body.innerHTML, '');" },
    ];
    const good = await gradeCode("import { useState } from 'react';\nexport function Counter() {\n  const [n, setN] = useState(0);\n  return <button onClick={() => setN(n + 1)}>Count: {n}</button>;\n}", 'jsx', tests);
    expect(good.results).toEqual(tests.map((t) => ({ name: t.name, pass: true })));
    expect(good.pass).toBe(true);
    const stuck = await gradeCode('export function Counter() {\n  return <button>Count: 0</button>;\n}', 'jsx', tests);
    expect(stuck.pass).toBe(false);
    expect(stuck.results[1]).toMatchObject({ name: 'increments on click', pass: false });
  }, SLOW);

  it('tests useEffect cleanup by unmounting', async () => {
    const tests = [{
      name: 'unsubscribes on unmount',
      code: [
        'const calls = [];',
        "const source = { subscribe(fn) { calls.push('sub'); return () => calls.push('unsub'); } };",
        "const view = rtl.render(React.createElement(mod.Ticker, { source }));",
        "assert.deepStrictEqual(calls, ['sub']);",
        'view.unmount();',
        "assert.deepStrictEqual(calls, ['sub', 'unsub']);",
      ].join('\n'),
    }];
    const ok = await gradeCode("import { useEffect } from 'react';\nexport function Ticker({ source }: { source: { subscribe(fn: () => void): () => void } }) {\n  useEffect(() => source.subscribe(() => {}), [source]);\n  return <p>ticking</p>;\n}", 'tsx', tests);
    expect(ok.results.map((x) => x.name)).toEqual([TYPECHECK_RESULT, 'unsubscribes on unmount']);
    expect(ok.pass).toBe(true);
    const leaky = await gradeCode("import { useEffect } from 'react';\nexport function Ticker({ source }: { source: { subscribe(fn: () => void): () => void } }) {\n  useEffect(() => { source.subscribe(() => {}); }, [source]);\n  return <p>ticking</p>;\n}", 'tsx', tests);
    expect(leaky.pass).toBe(false);
    expect(leaky.results[1].message).toMatch(/unsub/);
  }, SLOW);
});

describe('real HTTP for Express (E3)', () => {
  const app = [
    "import express from 'express';",
    'export function createApp() {',
    '  const app = express();',
    '  app.use(express.json());',
    '  const tasks = [];',
    "  app.post('/tasks', (req, res) => {",
    "    if (typeof req.body?.title !== 'string') return res.status(400).json({ error: 'title is required' });",
    '    const task = { id: tasks.length + 1, title: req.body.title };',
    '    tasks.push(task);',
    "    res.status(201).location(`/tasks/${task.id}`).json(task);",
    '  });',
    "  app.get('/tasks', (req, res) => res.json(tasks));",
    '  return app;',
    '}',
  ].join('\n');

  it('asserts a 201 with a Location header and a 400 body against real Express', async () => {
    const tests = [
      { name: 'creates a task', code: "await http.serve(mod.createApp(), async (client) => {\n  const res = await client.post('/tasks', { json: { title: 'Write tests' } });\n  assert.equal(res.status, 201);\n  assert.equal(res.headers.location, '/tasks/1');\n  assert.deepStrictEqual(res.json, { id: 1, title: 'Write tests' });\n  const list = await client.get('/tasks');\n  assert.deepStrictEqual(list.json, [{ id: 1, title: 'Write tests' }]);\n});" },
      { name: 'rejects a missing title', code: "const client = await http.listen(mod.createApp());\nconst res = await http.request(client, 'POST', '/tasks', { json: {} });\nassert.equal(res.status, 400);\nassert.deepStrictEqual(res.json, { error: 'title is required' });" },
    ];
    const r = await gradeCode(app, 'js', tests);
    expect(r.results).toEqual([{ name: 'creates a task', pass: true }, { name: 'rejects a missing title', pass: true }]);
    const wrong = await gradeCode(app.replace('res.status(201).location(`/tasks/${task.id}`)', 'res'), 'js', tests);
    expect(wrong.pass).toBe(false);
    expect(wrong.results[0].message).toMatch(/201/);
  }, SLOW);

  it('reports a handler that never responds instead of hanging', async () => {
    const tests = [{ name: 'responds', code: "await http.serve(mod.createApp(), async (c) => { await c.get('/hang', { timeout: 500 }); });" }];
    const r = await gradeCode("import express from 'express';\nexport function createApp() { const app = express(); app.get('/hang', () => {}); return app; }", 'js', tests);
    expect(r.pass).toBe(false);
    expect(r.results[0].message).toMatch(/no response within 500 ms/);
  }, SLOW);
});

describe('grade directories and helpers', () => {
  it('finds bare package imports to preload', () => {
    expect(importedPackages("import express from 'express';\nimport { x } from './local.js';\nimport fs from 'node:fs';\nconst r = await import('react');\nimport 'side-effect';"))
      .toEqual(['express', 'react', 'side-effect']);
  });
  it('sweeps only grade dirs older than the cutoff', () => {
    fs.mkdirSync(GRADE_ROOT, { recursive: true });
    const old = fs.mkdtempSync(path.join(GRADE_ROOT, 'test-old-'));
    const fresh = fs.mkdtempSync(path.join(GRADE_ROOT, 'test-new-'));
    const past = new Date(Date.now() - 11 * 60 * 1000);
    fs.utimesSync(old, past, past);
    try {
      sweepGradeDirs();
      expect(fs.existsSync(old)).toBe(false);
      expect(fs.existsSync(fresh)).toBe(true);
    } finally {
      fs.rmSync(old, { recursive: true, force: true });
      fs.rmSync(fresh, { recursive: true, force: true });
    }
  });
  it('runs jsx snippets with react resolvable from the grade dir', async () => {
    const r = await runSnippet("import { renderToStaticMarkup } from 'react-dom/server';\nconsole.log(renderToStaticMarkup(<p>hi {1 + 1}</p>));", 'jsx');
    expect(normalizeOutput(r.stdout)).toBe('<p>hi 2</p>');
  }, 60000);
});

describe('runSnippet', () => {
  it('captures stdout', async () => {
    const r = await runSnippet("console.log('a'); console.log(1 + 1);");
    expect(normalizeOutput(r.stdout)).toBe('a\n2');
  });
  it('reports nonzero exits without falsely labeling them timeouts', async () => {
    const r = await runSnippet('process.exit(7);');
    expect(r.exitCode).toBe(7);
    expect(r.timedOut).toBe(false);
  });
});

describe('normalizeOutput', () => {
  it('normalizes CRLF and trailing whitespace', () => {
    expect(normalizeOutput('a  \r\nb\r\n\r\n')).toBe('a\nb');
    expect(normalizeOutput('\n\nx\n')).toBe('x');
  });
});

describe('type-check suppression directives', () => {
  it.each([
    ['a JSDoc comment', '/** @ts-ignore */\nexport const x: number = "a";'],
    ['a multi-line comment', '/*\n * @ts-expect-error */\nexport const x: number = "a";'],
    ['a line comment', '// @ts-nocheck\nexport const x: number = "a";'],
  ])('rejects a directive in %s', async (_label, code) => {
    const graded = await gradeCode(code, 'ts', [], { typecheck: true });
    expect(graded.pass).toBe(false);
    expect(graded.results[0].message).toMatch(/Remove the @ts-/);
  }, 120000);
});
