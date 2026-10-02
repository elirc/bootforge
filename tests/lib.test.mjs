import { describe, it, expect } from 'vitest';
import { codeEx, fnEx, quiz, outputEx, lesson, variants, code, AUTO } from '../content/src/_lib.mjs';

describe('fnEx', () => {
  it('builds tests from cases', () => {
    const ex = fnEx({
      slug: 's',
      title: 't',
      prompt: 'p',
      fn: 'add',
      cases: [{ args: [1, 2], expect: 3 }],
      solution: 'export const add = (a, b) => a + b;',
      explanation: 'e',
    });
    expect(ex.type).toBe('code');
    expect(ex.tests).toHaveLength(1);
    expect(ex.tests[0].code).toContain('mod.add');
    expect(ex.xp).toBe(20);
  });
});

describe('quiz', () => {
  it('resolves string answers to index', () => {
    const q = quiz({ slug: 'q', prompt: 'p', options: ['a', 'b'], answer: 'b', explanation: 'e' });
    expect(q.answerIndex).toBe(1);
  });
  it('rejects out-of-range answers', () => {
    expect(() =>
      quiz({ slug: 'q', prompt: 'p', options: ['a', 'b'], answer: 5, explanation: 'e' })
    ).toThrow();
  });
});

describe('outputEx', () => {
  it('defaults expected to AUTO', () => {
    const o = outputEx({ slug: 'o', code: 'console.log(1)', explanation: 'e' });
    expect(o.expected).toBe(AUTO);
  });
});

describe('lesson', () => {
  it('rejects duplicate slugs', () => {
    const mk = () => outputEx({ slug: 'dup', code: 'x', explanation: 'e' });
    expect(() => lesson('l', 't', 'x'.repeat(200), [mk(), mk()])).toThrow(/duplicate/);
  });
});

describe('variants', () => {
  it('expands params', () => {
    const exs = variants([1, 2, 3], (n) =>
      outputEx({ slug: `v${n}`, code: `console.log(${n})`, explanation: 'e' })
    );
    expect(exs.map((e) => e.id)).toEqual(['v1', 'v2', 'v3']);
  });
});

describe('code tag', () => {
  it('dedents', () => {
    const s = code`
      function f() {
        return 1;
      }
    `;
    expect(s).toBe('function f() {\n  return 1;\n}');
  });
});
