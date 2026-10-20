import { describe, expect, it } from 'vitest';
import { gradeInteractive, interactiveErrors, referenceAnswer, solutionText, blankMatches, shuffleFor, optionOrder, stepsToAuthored, stripInlineMarkdown, stripCodeTicks } from '../server/interactive-core.mjs';
import { quiz } from '../content/src/_lib.mjs';
import { parsonsEx, fillEx, spotEx, matchEx, flashcard, stepsEx } from '../content/src/_lib.mjs';
import { toPublic } from '../server/content.ts';

const withId = (ex) => ({ ...ex, id: `c/m/l/${ex.id}` });
const common = { hints: [], explanation: 'why' };
const parsons = withId(parsonsEx({ slug: 'p', ...common, lines: ['function f() {', '  let x = 1;', '  return x;', '}'], distractors: ['  const x = 1;'] }));
const fill = withId(fillEx({ slug: 'f', ...common, template: 'const y = xs.___((n) => n * 2);\n___ total = 0;', blanks: [['map'], ['let']] }));
const prose = withId(fillEx({ slug: 'fp', ...common, mode: 'text', template: 'Values that become false are ___.', blanks: [['falsy', 'falsey']] }));
const spot = withId(spotEx({ slug: 's', ...common, prompt: 'Find it', code: 'a\nb\nc\nd', bugLines: [2, 4] }));
const match = withId(matchEx({ slug: 'm', ...common, pairs: [['a', '1'], ['b', '2'], ['c', '3']] }));
const card = withId(flashcard({ slug: 'k', ...common, front: 'Q?', back: 'A.' }));
const steps = withId(stepsEx({ slug: 'w', ...common, prompt: 'Goal', steps: [
  { text: 'one', question: 'next?', options: ['x', 'y'], answer: 'y' }, { text: 'two' }, { text: 'three', question: 'then?', options: ['p', 'q', 'r'], answer: 0 },
] }));
const all = [parsons, fill, prose, spot, match, card, steps];

describe('interactive exercise grading', () => {
  it('every reference answer passes and every exercise is schema-valid', () => {
    for (const ex of all) {
      expect(interactiveErrors(ex), ex.id).toEqual([]);
      expect(gradeInteractive(ex, referenceAnswer(ex)).pass, ex.id).toBe(true);
    }
  });

  it('parsons requires exact order and rejects distractors without printing the answer', () => {
    const swapped = gradeInteractive(parsons, ['function f() {', '  return x;', '  let x = 1;', '}']);
    expect(swapped.pass).toBe(false);
    expect(swapped.results[0].message).toMatch(/2 of 4 lines.*line 2/);
    const distractor = gradeInteractive(parsons, ['function f() {', '  const x = 1;', '  return x;', '}']);
    expect(distractor.pass).toBe(false);
    expect(distractor.results[1]).toMatchObject({ name: 'No distractor lines used', pass: false });
    expect(JSON.stringify(swapped)).not.toContain('let x = 1;"]');
  });

  it('fill accepts whitespace and trailing-semicolon variants but stays case-sensitive for code', () => {
    expect(gradeInteractive(fill, [' map ', 'let']).pass).toBe(true);
    expect(gradeInteractive(fill, ['Map', 'let']).pass).toBe(false);
    expect(gradeInteractive(fill, ['map', '']).results[1].message).toMatch(/empty/);
    expect(gradeInteractive(prose, ['FALSEY']).pass).toBe(true);
    expect(blankMatches('a=>a*2', ['a => a * 2'], true)).toBe(true);
    expect(blankMatches('x;', ['x'], true)).toBe(true);
    expect(gradeInteractive(fill, ['map']).pass).toBe(false);
  });

  it('spot needs exactly the buggy lines', () => {
    expect(gradeInteractive(spot, [4, 2]).pass).toBe(true);
    expect(gradeInteractive(spot, [2]).results[0].message).toMatch(/1 buggy line not selected/);
    expect(gradeInteractive(spot, [1, 2, 4]).results[0].message).toMatch(/correct as written/);
  });

  it('match, flashcard, and steps grade each part', () => {
    expect(gradeInteractive(match, ['1', '3', '2']).results.map((r) => r.pass)).toEqual([true, false, false]);
    expect(gradeInteractive(card, 'again')).toMatchObject({ pass: false, selfAssessed: true });
    expect(gradeInteractive(card, 'easy').pass).toBe(true);
    expect(gradeInteractive(card, 'maybe').pass).toBe(false);
    expect(gradeInteractive(steps, [1, null, 2]).results.map((r) => r.pass)).toEqual([true, false]);
    expect(gradeInteractive(steps, 'nope').pass).toBe(false);
  });

  it('result labels are plain text without inline markdown', () => {
    const md = withId(stepsEx({ slug: 'md', ...common, prompt: 'Goal', steps: [
      { text: 'one', question: 'What is `7 % 5`?', options: ['`2`', '`1`'], answer: 0 }, { text: 'two' },
    ] }));
    expect(gradeInteractive(md, [1, null]).results[0]).toMatchObject({ name: 'Checkpoint 1: What is 7 % 5?', pass: false, actual: '1' });
    const mdMatch = withId(matchEx({ slug: 'mm', ...common, pairs: [['`map`', 'transforms'], ['**filter**', 'keeps'], ['[reduce](https://x.dev)', 'folds']] }));
    expect(gradeInteractive(mdMatch, referenceAnswer(mdMatch)).results.map((r) => r.name)).toEqual(['map', 'filter', 'reduce']);
    expect(stripInlineMarkdown('Use *only* `a * b` here')).toBe('Use only a * b here');
    expect(stripInlineMarkdown('2**3**2 and a * b * c')).toBe('2**3**2 and a * b * c');
    expect(stripCodeTicks('`Promise.any`')).toBe('Promise.any');
    expect(stripCodeTicks('**not** touched')).toBe('**not** touched');
  });

  it('solution text is readable', () => {
    expect(solutionText(fill)).toBe('const y = xs.map((n) => n * 2);\nlet total = 0;');
    expect(solutionText(spot)).toBe('Line 2: b\nLine 4: d');
    expect(solutionText(steps)).toBe('Step 1: y\nStep 3: p');
  });

  it('flags invalid specs', () => {
    expect(interactiveErrors({ ...fill, blanks: [['map']] })).toContainEqual(expect.stringMatching(/accepted-answer list per blank/));
    expect(interactiveErrors({ ...spot, bugLines: [9] })).toContainEqual(expect.stringMatching(/bugLines/));
    expect(interactiveErrors({ ...parsons, distractors: ['  let x = 1;'] })).toContainEqual(expect.stringMatching(/duplicates/));
  });

  it('deterministic shuffles never return the original order', () => {
    for (const id of ['a', 'b', 'c/d', 'long/exercise/id']) {
      const items = ['1', '2', '3'];
      const shuffled = shuffleFor(id, items);
      expect(shuffled).not.toEqual(items);
      expect([...shuffled].sort()).toEqual(items);
      expect(shuffleFor(id, items)).toEqual(shuffled);
    }
  });

  it('serves options in a shuffled order and maps public positions back for grading', () => {
    const q = withId(quiz({ slug: 'q', ...common, prompt: 'Pick', options: ['right', 'w1', 'w2', 'w3'], answer: 0 }));
    const pub = toPublic(q);
    expect([...pub.options].sort()).toEqual([...q.options].sort());
    expect(optionOrder(q.id, 4).map((i) => q.options[i])).toEqual(pub.options);
    // Picking the public position that shows "right" must grade as the authored answer.
    const publicSteps = toPublic(steps).steps;
    const picks = publicSteps.map((s, i) => s.options ? s.options.indexOf(steps.steps[i].options[steps.steps[i].answerIndex]) : null);
    expect(gradeInteractive(steps, stepsToAuthored(steps, picks)).pass).toBe(true);
    // Option order must not systematically favor position 0 across many exercises.
    const firsts = Array.from({ length: 400 }, (_, i) => optionOrder(`ex${i}`, 4).indexOf(0));
    expect(firsts.filter((p) => p === 0).length).toBeLessThan(140);
  });

  it('public payloads never include answer keys', () => {
    const p = toPublic(parsons), f = toPublic(fill), s = toPublic(spot), m = toPublic(match), w = toPublic(steps);
    expect(p).not.toHaveProperty('lines');
    expect(p).not.toHaveProperty('distractors');
    expect(p.pieces).toHaveLength(5);
    expect(p.lineCount).toBe(4);
    expect(f).not.toHaveProperty('blanks');
    expect(f.blankCount).toBe(2);
    expect(s).not.toHaveProperty('bugLines');
    expect(s.bugCount).toBe(2);
    expect(m).not.toHaveProperty('pairs');
    expect(m.left).toEqual(['a', 'b', 'c']);
    expect(w.steps.every((step) => !('answerIndex' in step))).toBe(true);
    for (const ex of [p, f, s, m, w, toPublic(card)]) expect(ex).not.toHaveProperty('explanation');
  });
});
