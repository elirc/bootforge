import { describe, it, expect } from 'vitest';
import { codeEx, fnEx, quiz, outputEx, writtenEx, lesson, variants, code, AUTO } from '../content/src/_lib.mjs';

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
    expect(ex.tests[0].input).toEqual([1, 2]);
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

describe('workflow exercise authoring', () => {
  const fields = { slug: 'review', title: 'Review a change', prompt: 'Review this diff.', solution: 'Explain the evidence.', explanation: 'Compare a reasoned response against an explicit rubric.' };
  it('preserves written rubrics and alternate-review metadata', () => {
    const ex = writtenEx({ ...fields, format: 'pr-review', skills: ['authorization', 'data-integrity'], reviewOf: 'course/module/lesson/original', rubric: [{ id: 'scope', label: 'Scopes the update to the authenticated organization.' }] });
    expect(ex).toMatchObject({ type: 'written', format: 'pr-review', starter: '', skills: ['authorization', 'data-integrity'], reviewOf: 'course/module/lesson/original' });
    expect(ex.rubric[0].id).toBe('scope');
    expect(ex.solution).toBe(fields.solution);
  });
  it('rejects an empty or ambiguous rubric', () => {
    expect(() => writtenEx({ ...fields, rubric: [] })).toThrow(/rubric/);
    expect(() => writtenEx({ ...fields, rubric: [{ id: 'same', label: 'One' }, { id: 'same', label: 'Two' }] })).toThrow(/rubric/);
    expect(() => writtenEx({ ...fields, rubric: [{ id: 'missing', label: '' }] })).toThrow(/rubric/);
  });
  it('keeps metadata through the function helper and rejects accidental skill ids', () => {
    const input = { slug: 'f', title: 'f', prompt: 'Export f.', fn: 'f', cases: [{ args: [1], expect: 1 }], solution: 'export const f = x => x', explanation: 'Return its input.', format: 'debugging', skills: ['crud-validation'] };
    expect(fnEx(input)).toMatchObject({ format: 'debugging', skills: ['crud-validation'] });
    expect(() => fnEx({ ...input, skills: ['Not a stable id'] })).toThrow(/skills/);
    expect(() => fnEx({ ...input, format: 'accidental-format' })).toThrow(/format/);
  });
});
