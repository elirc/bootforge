import { describe, expect, it } from 'vitest';
import { gradeInteractive, interactiveErrors, referenceAnswer, solutionText, blankMatches, shuffleFor, optionOrder, stepsToAuthored, stripInlineMarkdown, stripCodeTicks, traceValueMatches, parseEstimate } from '../server/interactive-core.mjs';
import { quiz, codeEx, fnEx } from '../content/src/_lib.mjs';
import { parsonsEx, fillEx, spotEx, matchEx, flashcard, stepsEx, traceStateEx, estimateEx, reviewEx, branchEx } from '../content/src/_lib.mjs';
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

describe('parsons groups and fill tolerance (wave 15)', () => {
  const grouped = withId(parsonsEx({ slug: 'pg', ...common, lines: ['function f(a, b) {', '  const x = a * 2;', '  const y = b * 3;', '  return x + y;', '}'], groups: [['  const x = a * 2;', 3]] }));

  it('accepts any order inside a group and nothing else', () => {
    expect(grouped.groups).toEqual([[2, 3]]);
    expect(interactiveErrors(grouped)).toEqual([]);
    expect(gradeInteractive(grouped, ['function f(a, b) {', '  const y = b * 3;', '  const x = a * 2;', '  return x + y;', '}']).pass).toBe(true);
    const outside = gradeInteractive(grouped, ['function f(a, b) {', '  const x = a * 2;', '  return x + y;', '  const y = b * 3;', '}']);
    expect(outside.pass).toBe(false);
    expect(outside.results[0].message).toMatch(/3 of 5 lines/);
    expect(toPublic(grouped)).not.toHaveProperty('groups');
  });

  it('flags bad groups', () => {
    expect(interactiveErrors({ ...grouped, groups: [[2]] })).toContainEqual(expect.stringMatching(/groups/));
    expect(interactiveErrors({ ...grouped, groups: [[2, 3], [3, 4]] })).toContainEqual(expect.stringMatching(/disjoint/));
    expect(() => parsonsEx({ slug: 'x', ...common, lines: ['a', 'b', 'c'], groups: [['zz', 'b']] })).toThrow(/exactly one/);
  });

  it('code blanks accept any quote style and ignore only harmless whitespace', () => {
    expect(blankMatches('"A%"', ["'A%'"], true)).toBe(true);
    expect(blankMatches('`A%`', ["'A%'"], true)).toBe(true);
    expect(blankMatches("require( 'node:fs' )", ['require("node:fs")'], true)).toBe(true);
    expect(blankMatches("'a b'", ["'ab'"], true)).toBe(false);
    expect(blankMatches('typeofx', ['typeof x'], true)).toBe(false);
    expect(blankMatches('a=>a*2', ['a => a * 2'], true)).toBe(true);
    expect(blankMatches('`${a}`', ["'${a}'"], true)).toBe(false);
    expect(blankMatches('a + +b', ['a++b'], true)).toBe(false);
    // Per-blank alternatives and text mode still work.
    expect(blankMatches('const', ['let', 'const'], true)).toBe(true);
    expect(blankMatches('Event Loop', ['event loop'], false, 'text')).toBe(true);
  });
});

describe('trace, estimate, review and branch formats (wave 15)', () => {
  it('traceStateEx reads values from a real run and grades normalized values', async () => {
    const ex = withId(await traceStateEx({ slug: 't', explanation: 'why',
      code: 'let total = 0;\nconst seen = [];\nfor (const n of [2, 3]) {\n  total += n;\n  seen.push({ n });\n}\nconsole.log(total);',
      probes: { 4: ['total', 'seen'], 7: ['total', 'seen'] },
      ask: [{ line: 4, visit: 2, vars: ['total', 'seen'] }, { line: 7 }] }));
    expect(ex.checkpoints).toEqual([
      { line: 4, visit: 2, vars: [{ name: 'total', value: '2' }, { name: 'seen', value: '[ { n: 2 } ]' }] },
      { line: 7, visit: 1, vars: [{ name: 'total', value: '5' }, { name: 'seen', value: '[ { n: 2 }, { n: 3 } ]' }] },
    ]);
    expect(interactiveErrors(ex)).toEqual([]);
    expect(ex.explanation).toContain('~~~viz');
    expect(gradeInteractive(ex, [['2', '[{"n":2}]'], ['5.0', '[{ n: 2 }, { n: 3, }]']]).pass).toBe(true);
    const wrong = gradeInteractive(ex, [['5', '[{"n":2}]'], ['5', '']]);
    expect(wrong.results.map((r) => r.pass)).toEqual([false, true, true, false]);
    expect(wrong.results[0]).toMatchObject({ name: 'Checkpoint 1 · total', actual: '5' });
    expect(wrong.results[0].message).toMatch(/line 4 runs \(the 2nd time\)/);
    const pub = toPublic(ex);
    expect(pub.checkpoints).toEqual([{ line: 4, visit: 2, vars: ['total', 'seen'] }, { line: 7, visit: 1, vars: ['total', 'seen'] }]);
    expect(JSON.stringify(pub)).not.toContain('{ n: 3 }');
    expect(pub).not.toHaveProperty('explanation');
    await expect(traceStateEx({ slug: 'b', explanation: 'e', code: 'let a = 1;\nconsole.log(a);', probes: { 2: ['a'] }, ask: [{ line: 2 }, { line: 2, visit: 2 }] })).rejects.toThrow(/fires 1 time/);
    await expect(traceStateEx({ slug: 'b', explanation: 'e', code: 'let a = 1;\nconsole.log(a);', probes: { 2: ['a'] }, ask: [{ line: 2, vars: ['zz'] }, { step: 1 }] })).rejects.toThrow(/not recorded/);
  });

  it('trace values compare as data, not text', () => {
    expect(traceValueMatches('"hi"', "'hi'")).toBe(true);
    expect(traceValueMatches('hi', "'hi'")).toBe(true);
    expect(traceValueMatches('Map { "a" => 1 }', "Map(1) { 'a' => 1 }")).toBe(true);
    expect(traceValueMatches('{"a": 1, "b": [1,2]}', '{ a: 1, b: [ 1, 2 ] }')).toBe(true);
    expect(traceValueMatches("'a b'", "'ab'")).toBe(false);
    expect(traceValueMatches('2', "'2'")).toBe(false);
    expect(traceValueMatches('undefined', 'null')).toBe(false);
  });

  it('estimate passes within the tolerance and parses k/M/e notation', () => {
    const ex = withId(estimateEx({ slug: 'e', prompt: 'Peak writes per second?', unit: 'writes/s', answer: 1200, chain: '1M users × 10 writes / 86,400 s × 10 peak', decides: 'One primary is enough.' }));
    expect(interactiveErrors(ex)).toEqual([]);
    expect(ex.explanation).toMatch(/What does this number decide\?/);
    expect(gradeInteractive(ex, { value: '1.2k', assumptions: 'peak 10x' }).pass).toBe(true);
    expect(gradeInteractive(ex, { value: '3,500' }).pass).toBe(true);
    expect(gradeInteractive(ex, '400').pass).toBe(true);
    expect(gradeInteractive(ex, { value: '1e4' }).results[0].message).toMatch(/Too high/);
    expect(gradeInteractive(ex, { value: '300' }).results[0].message).toMatch(/Too low/);
    expect(gradeInteractive(ex, { value: 'lots' }).pass).toBe(false);
    expect(parseEstimate('4 × 10^6')).toBe(4e6);
    expect(parseEstimate('~40M')).toBe(4e7);
    const rel = withId(estimateEx({ slug: 'r', prompt: 'p', unit: 'ms', answer: 100, tolerance: { rel: 0.2 }, chain: 'c', decides: 'd' }));
    expect(gradeInteractive(rel, { value: '119' }).pass).toBe(true);
    expect(gradeInteractive(rel, { value: '121' }).pass).toBe(false);
    expect(interactiveErrors({ ...ex, tolerance: { factor: 1 } })).toContainEqual(expect.stringMatching(/greater than 1/));
    const pub = toPublic(ex);
    for (const key of ['answer', 'tolerance', 'chain', 'decides', 'explanation']) expect(pub).not.toHaveProperty(key);
    expect(pub.toleranceLabel).toBe('within 3× of the reference');
  });

  it('review grades precision and recall with categories', () => {
    const ex = withId(reviewEx({ slug: 'rv', lang: 'js',
      before: 'function load(id) {\n  return db.get(id);\n}',
      after: 'function load(id, user) {\n  const sql = `SELECT * FROM t WHERE id = ${id}`;\n  const rows = db.all(sql);\n  for (const r of rows) db.get(r.id);\n  return rows[0];\n}',
      issues: [{ match: 'SELECT', category: 'security', note: 'String-built SQL.' }, { match: 'for (const r', category: 'performance', note: 'N+1 lookups.' }] }));
    expect(ex.diff).toBe(true);
    expect(interactiveErrors(ex)).toEqual([]);
    const lines = ex.code.split('\n');
    const sqlLine = lines.findIndex((l) => l.includes('SELECT')) + 1;
    const loopLine = lines.findIndex((l) => l.includes('for (const r')) + 1;
    expect(gradeInteractive(ex, referenceAnswer(ex)).pass).toBe(true);
    expect(gradeInteractive(ex, [{ line: sqlLine, category: 'security' }, { line: loopLine, category: 'performance' }, { line: 1, category: 'naming' }]).pass).toBe(true);
    const twoFalse = gradeInteractive(ex, [{ line: sqlLine, category: 'security' }, { line: loopLine, category: 'performance' }, { line: 1, category: 'naming' }, { line: 2, category: 'bug' }]);
    expect(twoFalse.pass).toBe(false);
    expect(twoFalse.results.at(-1).message).toMatch(/2 flagged lines/);
    const missed = gradeInteractive(ex, [{ line: sqlLine, category: 'bug' }]);
    expect(missed.results[0].message).toMatch(/flagged it as bug/);
    expect(missed.results[1].message).toBe('Missed: a performance issue.');
    expect(solutionText(ex)).toMatch(/\[Security\]/);
    const pub = toPublic(ex);
    expect(pub).not.toHaveProperty('issues');
    expect(pub.issueCount).toBe(2);
    expect(pub.categories.map((c) => c.id)).toEqual(['bug', 'security', 'performance', 'naming', 'test-gap']);
    expect(() => reviewEx({ slug: 'x', explanation: 'e', code: 'a\nb\na', issues: [{ match: 'a', category: 'bug', note: 'n' }, { line: 2, category: 'bug', note: 'n' }] })).toThrow(/unique/);
  });

  it('branch grades the path taken, detours included', () => {
    const ex = withId(branchEx({ slug: 'br', prompt: 'Checkout returns 500 since the deploy.', resolution: 'Rolled back; the null check ships with a test.', steps: [
      { text: 'Errors started at 14:02.', options: [{ text: 'Check what deployed at 14:00', correct: true, result: 'A release went out at 14:00.' }, { text: 'Restart the database', result: 'Nothing changes; you lost 5 minutes.' }, { text: 'Add more servers', result: 'Errors continue at the same rate.' }] },
      { text: 'The release touched the cart code.', answer: 1, options: [{ text: 'Rewrite the cart', result: 'Too slow while users fail.' }, { text: 'Roll back the release', result: 'Errors stop.' }, { text: 'Wait and watch', result: 'More failed checkouts.' }] },
    ] }));
    expect(interactiveErrors(ex)).toEqual([]);
    expect(referenceAnswer(ex)).toEqual(['a', 'b']);
    expect(gradeInteractive(ex, ['b', 'a', 'b']).pass).toBe(true);
    const two = gradeInteractive(ex, ['b', 'c', 'a', 'b']);
    expect(two.pass).toBe(false);
    expect(two.results[1].message).toMatch(/step 1/);
    expect(gradeInteractive(ex, ['a']).results[0]).toMatchObject({ name: 'Reached the fix', pass: false });
    expect(gradeInteractive(ex, ['a', 'zz']).pass).toBe(false);
    const pub = toPublic(ex);
    expect(pub).not.toHaveProperty('steps');
    expect(pub.branchSteps[0].options.map((o) => o.id).sort()).toEqual(['a', 'b', 'c']);
    expect(pub.branchSteps[1].options.find((o) => o.advances).id).toBe('b');
    expect(() => branchEx({ slug: 'x', prompt: 'p', explanation: 'e', resolution: 'r', steps: [{ text: 't', options: [{ text: 'a' }, { text: 'b', result: 'r' }, { text: 'c', result: 'r' }] }, { text: 't', options: [] }] })).toThrow(/right move|3-4 options/);
  });

  it('code helpers keep grader options (forbid, structure, env, html, suite, refactor)', () => {
    const opts = { forbid: ['as'], structure: { maxNesting: 2 }, env: 'dom', html: '<p></p>', suite: { subject: 's.js' }, refactor: true };
    const fn = fnEx({ slug: 'f', title: 't', prompt: 'p', explanation: 'e', fn: 'id', language: 'ts', solution: 'export const id = (x: number) => x;', cases: [{ args: [1], expect: 1 }], ...opts });
    const c = codeEx({ slug: 'c', title: 't', prompt: 'p', explanation: 'e', solution: 'x', tests: [{ name: 'n', code: '' }], skills: ['a'], ...opts });
    for (const ex of [fn, c]) expect(ex).toMatchObject(opts);
    expect(codeEx({ slug: 'c', title: 't', prompt: 'p', explanation: 'e', solution: 'x', tests: [{ name: 'n', code: '' }] })).not.toHaveProperty('forbid');
  });

  it('every new type rejects malformed answers without throwing', () => {
    const est = withId(estimateEx({ slug: 'e2', prompt: 'p', unit: 'u', answer: 10, chain: 'c', decides: 'd' }));
    for (const answer of [null, 5, 'x', [], {}, [[1]], [{ line: 'a' }]]) {
      expect(() => gradeInteractive(est, answer)).not.toThrow();
      expect(() => gradeInteractive({ type: 'branch', steps: [{ options: [] }] }, answer)).not.toThrow();
      expect(() => gradeInteractive({ type: 'review', issues: [], code: '' }, answer)).not.toThrow();
      expect(() => gradeInteractive({ type: 'trace', checkpoints: [{ vars: [] }] }, answer)).not.toThrow();
    }
  });
});
