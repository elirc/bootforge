import { describe, it, expect } from 'vitest';
import {
  codeEx, fnEx, quiz, outputEx, writtenEx, lesson, variants, code, AUTO,
  parsonsEx, fillEx, spotEx, matchEx, flashcard, stepsEx, typeEx, componentEx, httpEx,
} from '../content/src/_lib.mjs';

describe('engine flags pass through every helper', () => {
  const flags = { tier: 'core', typecheck: false, typeTests: '// test: x\nconst a: Expect<Equal<1, 1>> = true;', previewEntry: 'root.render(<mod.App />)' };
  const common = { slug: 's', title: 't', prompt: 'p', explanation: 'e', ...flags };
  const builders = {
    codeEx: () => codeEx({ ...common, solution: 'export const a = 1;', tests: [{ name: 'n', code: 'assert.ok(true);' }] }),
    fnEx: () => fnEx({ ...common, fn: 'f', cases: [{ args: [1], expect: 1 }], solution: 'export const f = (x) => x;' }),
    quiz: () => quiz({ ...common, options: ['a', 'b'], answer: 0 }),
    outputEx: () => outputEx({ ...common, code: 'console.log(1)' }),
    writtenEx: () => writtenEx({ ...common, solution: 'answer', rubric: [{ id: 'r', label: 'R' }] }),
    parsonsEx: () => parsonsEx({ ...common, lines: ['a', 'b', 'c'] }),
    fillEx: () => fillEx({ ...common, template: 'x = ___', blanks: ['1'] }),
    spotEx: () => spotEx({ ...common, code: 'a\nb', bugLines: 2 }),
    matchEx: () => matchEx({ ...common, pairs: [['a', '1'], ['b', '2'], ['c', '3']] }),
    flashcard: () => flashcard({ ...common, front: 'f', back: 'b' }),
    stepsEx: () => stepsEx({ ...common, steps: [{ text: 'one' }, { text: 'two' }] }),
  };
  for (const [name, build] of Object.entries(builders)) {
    it(`${name} keeps tier, typecheck, typeTests and previewEntry`, () => {
      expect(build()).toMatchObject(flags);
    });
  }
  it('omits flags that were not given', () => {
    const ex = quiz({ slug: 'q', prompt: 'p', options: ['a', 'b'], answer: 0, explanation: 'e' });
    for (const key of Object.keys(flags)) expect(ex).not.toHaveProperty(key);
  });
  it('rejects invalid flag values', () => {
    const q = { slug: 'q', prompt: 'p', options: ['a', 'b'], answer: 0, explanation: 'e' };
    expect(() => quiz({ ...q, tier: 'bonus' })).toThrow(/tier/);
    expect(() => quiz({ ...q, typecheck: 'yes' })).toThrow(/typecheck/);
    expect(() => quiz({ ...q, typeTests: '' })).toThrow(/typeTests/);
    expect(() => flashcard({ slug: 'f', front: 'f', back: 'b', explanation: 'e', previewEntry: 3 })).toThrow(/previewEntry/);
  });
});

describe('typeEx, componentEx, httpEx', () => {
  const base = { slug: 's', title: 't', prompt: 'p', explanation: 'e', solution: 'export const a = 1;' };
  it('typeEx needs labelled type tests and allows no run-time tests', () => {
    const ex = typeEx({ ...base, typeTests: '// test: a is 1\nconst x: Expect<Equal<typeof mod.a, 1>> = true;' });
    expect(ex).toMatchObject({ type: 'code', language: 'ts', tests: [] });
    expect(ex.typeTests).toContain('// test: a is 1');
    expect(() => typeEx({ ...base, typeTests: 'const x = 1;' })).toThrow(/test:/);
    expect(() => typeEx({ ...base })).toThrow(/typeTests/);
    expect(() => typeEx({ ...base, language: 'js', typeTests: '// test: x\n' })).toThrow(/language/);
    expect(() => codeEx({ ...base, tests: [] })).toThrow(/no tests/);
  });
  it('componentEx defaults to jsx and rejects other languages', () => {
    const ex = componentEx({ ...base, tests: [{ name: 'renders', code: 'rtl.render(React.createElement(mod.App));' }], previewEntry: '<mod.App />' });
    expect(ex).toMatchObject({ language: 'jsx', previewEntry: '<mod.App />' });
    expect(componentEx({ ...base, language: 'tsx', tests: ex.tests }).language).toBe('tsx');
    expect(() => componentEx({ ...base, language: 'ts', tests: ex.tests })).toThrow(/jsx or tsx/);
  });
  it('httpEx turns declarative requests into test code over real HTTP', () => {
    const ex = httpEx({ ...base, tests: [
      { name: 'creates a task', requests: [{ method: 'post', path: '/tasks', json: { title: 'x' }, expect: { status: 201, headers: { Location: /^\/tasks\/\d+$/ }, json: { id: 1, title: 'x' } } }] },
      { name: 'raw', code: 'assert.ok(http);' },
    ] });
    expect(ex.tests[0].code).toContain("client.request(\"POST\", \"/tasks\"");
    expect(ex.tests[0].code).toContain('assert.match(String(res.headers["location"]');
    expect(ex.tests[0].input).toEqual([{ method: 'POST', path: '/tasks', json: { title: 'x' } }]);
    expect(ex.tests[1]).toEqual({ name: 'raw', code: 'assert.ok(http);' });
    expect(() => httpEx({ ...base, tests: [{ name: 'empty' }] })).toThrow(/requests/);
  });
});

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
