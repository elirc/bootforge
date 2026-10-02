import { describe, it, expect } from 'vitest';
import { gradeCode, runSnippet, normalizeOutput } from '../server/grade-core.mjs';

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
      [{ name: 'adds', code: 'assert.equal(mod.add(2, 3), 5);' }]
    );
    expect(r.pass).toBe(false);
    expect(r.results[0].message).toBeTruthy();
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
  });

  it('reports TS syntax errors cleanly', async () => {
    const r = await gradeCode('const x: = 5', 'ts', [{ name: 'x', code: 'assert.ok(true);' }]);
    expect(r.pass).toBe(false);
  });

  it('times out infinite loops', async () => {
    const r = await gradeCode('while (true) {}', 'js', [{ name: 'x', code: 'assert.ok(true);' }]);
    expect(r.pass).toBe(false);
  }, 15000);

  it('supports async tests', async () => {
    const r = await gradeCode(
      'export async function later() { return 7; }',
      'js',
      [{ name: 'awaits', code: 'const v = await mod.later(); assert.equal(v, 7);' }]
    );
    expect(r.pass).toBe(true);
  });
});

describe('runSnippet', () => {
  it('captures stdout', async () => {
    const r = await runSnippet("console.log('a'); console.log(1 + 1);");
    expect(normalizeOutput(r.stdout)).toBe('a\n2');
  });
});

describe('normalizeOutput', () => {
  it('normalizes CRLF and trailing whitespace', () => {
    expect(normalizeOutput('a  \r\nb\r\n\r\n')).toBe('a\nb');
    expect(normalizeOutput('\n\nx\n')).toBe('x');
  });
});
