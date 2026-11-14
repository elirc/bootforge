import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { assignTiers, tierErrors, defaultCore, lessonKind, solutionSimilarity, NEAR_DUPLICATE, readingMinutes, lessonMinutes } from '../server/tiers-core.mjs';
import { deriveTitles, humanizeSlug, GENERIC_TITLES } from '../server/titles-core.mjs';

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'bootforge-path-test-'));
const build = path.join(scratch, 'content');
fs.mkdirSync(build);

const ex = (lesson, slug, extra = {}) => ({
  id: `alpha/basics/${lesson}/${slug}`, type: 'code', title: slug, prompt: `Implement ${slug}.`, difficulty: 2, xp: 10, hints: [],
  explanation: 'Because it does.', language: 'js', starter: '', solution: `export const x = 1;`, tests: [{ name: 'works', code: 'assert.ok(mod);' }], ...extra,
});
const quiz = (lesson, slug, extra = {}) => ex(lesson, slug, { type: 'quiz', title: 'Quick check', difficulty: 1, xp: 5, options: ['a', 'b'], answerIndex: 0, ...extra });
const output = (lesson, slug, extra = {}) => ex(lesson, slug, { type: 'output', title: 'Predict the output', code: 'console.log(1)', expected: '1', ...extra });
const card = (lesson, slug) => ex(lesson, slug, { type: 'flashcard', title: 'Recall', difficulty: 1, xp: 5, prompt: 'What does `const` prevent? It is subtle.', back: 'Reassignment.' });

const lessonOne = [
  quiz('one', 'quiz-const-reassign'), quiz('one', 'quiz-let-scope'),
  output('one', 'output-hoisting', { difficulty: 1 }), output('one', 'output-closure-counter'),
  ex('one', 'sum-two', { difficulty: 1 }), ex('one', 'sum-three', { difficulty: 1 }), ex('one', 'format-name'), ex('one', 'format-title'),
  ex('one', 'parse-range'), ex('one', 'parse-range-alt', { reviewOf: 'alpha/basics/one/parse-range-hard' }),
  ex('one', 'parse-range-hard', { difficulty: 3, xp: 35 }), card('one', 'card-const'),
];
const course = () => ({
  id: 'alpha', order: 1, title: 'Alpha', description: 'First sentence. Second sentence that is longer.', modules: [
    { id: 'basics', title: 'Basics', lessons: [
      { id: 'warmup-bridge', title: 'Warm-up', explanation: 'x'.repeat(120), exercises: [quiz('warmup-bridge', 'quiz-a'), ex('warmup-bridge', 'w-one'), ex('warmup-bridge', 'w-two'), ex('warmup-bridge', 'w-three'), ex('warmup-bridge', 'w-four')] },
      { id: 'one', title: 'Lesson one', explanation: 'x'.repeat(120), exercises: structuredClone(lessonOne) },
      { id: 'two', title: 'Lesson two', explanation: 'x'.repeat(120), exercises: [quiz('two', 'quiz-b'), ex('two', 'only-code')] },
      { id: 'systems-view', title: 'Systems view', explanation: 'x'.repeat(120), exercises: [quiz('systems-view', 'quiz-c'), ex('systems-view', 'sv-code')] },
    ] },
    { id: 'practice-lab', title: 'Practice Lab', lessons: [{ id: 'recall-deck', title: 'Recall Deck', explanation: 'x'.repeat(120), exercises: [card('recall-deck', 'card-a'), card('recall-deck', 'card-b')] }] },
  ],
});
fs.writeFileSync(path.join(build, 'alpha.json'), JSON.stringify(course()));
fs.writeFileSync(path.join(build, 'beta.json'), JSON.stringify({
  id: 'read-js', order: 2, title: 'Reading', description: 'Read code.', modules: [{ id: 'm', title: 'M', lessons: [
    { id: 'l', title: 'Reading lesson', explanation: 'x'.repeat(120), exercises: [{ ...quiz('l', 'quiz-r'), id: 'read-js/m/l/quiz-r' }, { ...ex('l', 'fix-it'), id: 'read-js/m/l/fix-it' }] },
  ] }],
}));
// A longer course for the placement check: one module of five lessons (two probe units) and a one-lesson module.
const deltaLesson = (mod, id) => ({ id, title: `Delta ${id}`, explanation: 'word '.repeat(400), exercises: [
  { ...quiz(id, `quiz-${id}`), id: `delta/${mod}/${id}/quiz-${id}` },
  { ...output(id, `output-${id}`, { difficulty: 1 }), id: `delta/${mod}/${id}/output-${id}` },
  { ...ex(id, `code-${id}`, { solution: `export const ${id} = '${id}'.repeat(2);` }), id: `delta/${mod}/${id}/code-${id}` },
] });
fs.writeFileSync(path.join(build, 'delta.json'), JSON.stringify({
  id: 'delta', order: 50, title: 'Delta', description: 'Placement fixture.', modules: [
    { id: 'big', title: 'Big', lessons: ['d1', 'd2', 'd3', 'd4', 'd5'].map((id) => deltaLesson('big', id)) },
    { id: 'small', title: 'Small', lessons: [deltaLesson('small', 's1')] },
  ],
}));
// x1 (RE-05): a lesson whose quick checks are all core, so at learn time no sibling is solved yet.
const epsQuiz = (slug) => ({ ...quiz('q', slug, { tier: 'core', prompt: `Which one is right about ${slug}?` }), id: `epsilon/m/q/${slug}` });
fs.writeFileSync(path.join(build, 'epsilon.json'), JSON.stringify({
  id: 'epsilon', order: 60, title: 'Epsilon', description: 'All-core checks fixture.', modules: [{ id: 'm', title: 'M', lessons: [
    { id: 'q', title: 'All core checks', explanation: 'x'.repeat(120), exercises: [epsQuiz('q1'), epsQuiz('q2'), epsQuiz('q3')] },
  ] }],
}));
// An archived course: loaded and usable, but off the path.
const gammaEx = (lesson, slug, extra = {}) => ({ ...ex(lesson, slug, extra), id: `gamma/m/${lesson}/${slug}` });
fs.writeFileSync(path.join(build, 'gamma.json'), JSON.stringify({
  id: 'gamma', order: 0, title: 'Gamma', description: 'An archived course.', modules: [{ id: 'm', title: 'M', lessons: [
    { id: 'g1', title: 'Gamma one', explanation: 'x'.repeat(120), exercises: [{ ...quiz('g1', 'quiz-g'), id: 'gamma/m/g1/quiz-g' }, gammaEx('g1', 'g-code'), gammaEx('g1', 'g-extra', { difficulty: 1 })] },
    { id: 'g2', title: 'Gamma two', explanation: 'x'.repeat(120), exercises: [{ ...quiz('g2', 'quiz-h'), id: 'gamma/m/g2/quiz-h' }, gammaEx('g2', 'h-code')] },
  ] }],
}));
fs.writeFileSync(path.join(scratch, 'archive.json'), JSON.stringify({ courses: { gamma: { reason: 'Merged into Alpha.', replacedBy: ['alpha', 'missing-course'], date: '2026-11-12' } } }));
fs.writeFileSync(path.join(scratch, 'meta.json'), JSON.stringify({
  courses: { alpha: { summary: 'Short card text.', outcomes: ['Do a thing'], prerequisites: [] } },
  lessons: { 'alpha/basics/one': 'After this lesson you can do one.' },
}));

describe('tiers', () => {
  const tiered = assignTiers(course());
  const lesson = (id) => tiered.modules[0].lessons.find((l) => l.id === id);
  const core = (id) => lesson(id).exercises.filter((e) => e.tier === 'core').map((e) => e.id.split('/').pop());

  it('picks retrieval, prediction, an entry code item and the capstone alternate (at most two code items)', () => {
    expect(core('one')).toEqual(['quiz-const-reassign', 'output-closure-counter', 'sum-two', 'parse-range-alt']);
  });

  it('never puts two near-identical code items in the core', () => {
    const typed = (slug, body, extra = {}) => ex('p', slug, { difficulty: 1, solution: `export function ${slug}(v) {\n  return ${body};\n}`, ...extra });
    const lesson = [quiz('p', 'quiz-typeof'), typed('isString', "typeof v === 'string'"), typed('isBoolean', "typeof v === 'boolean'"),
      typed('isMissing', 'v === null || v === undefined', { difficulty: 2 })];
    expect([...defaultCore(lesson)].map((id) => id.split('/').pop())).toEqual(['quiz-typeof', 'isString', 'isMissing']);
    expect(solutionSimilarity(lesson[1].solution, lesson[2].solution)).toBe(1);
    expect(solutionSimilarity(lesson[1].solution, lesson[3].solution)).toBeLessThan(NEAR_DUPLICATE);
    // Long strings (SQL) are compared by their words, so two different queries are not duplicates.
    expect(solutionSimilarity("db.prepare('SELECT id, title FROM tasks ORDER BY id').all()", "db.prepare('SELECT COUNT(*) AS n FROM tasks WHERE done = 1').get()")).toBeLessThan(NEAR_DUPLICATE);
  });

  it('adds an author-marked explain-back on top of a smaller derived set', () => {
    const lesson = [quiz('e', 'quiz-e'), output('e', 'output-e'), ex('e', 'a', { solution: 'export const a = [1, 2].map((n) => n * 2);' }),
      ex('e', 'b', { solution: 'export function b(list) { let total = 0; for (const n of list) total += n; return total; }' }),
      { ...ex('e', 'explain'), type: 'written', rubric: [], solution: 'Because.', tier: 'core' }];
    expect([...defaultCore(lesson)].map((id) => id.split('/').pop()).sort()).toEqual(['a', 'b', 'explain', 'output-e', 'quiz-e']);
    const crowded = [...lesson.slice(0, 4), { ...ex('e', 'walk'), type: 'steps', steps: [], tier: 'core' }, lesson[4]];
    const picked = [...defaultCore(crowded)].map((id) => id.split('/').pop());
    expect(picked).toHaveLength(5);
    expect(picked).toEqual(expect.arrayContaining(['quiz-e', 'a', 'b', 'walk', 'explain']));
  });

  it('estimates reading time at 200 words a minute', () => {
    expect(readingMinutes({ explanation: 'word '.repeat(400) })).toBe(2);
    expect(readingMinutes({ explanation: '' })).toBe(0);
    expect(lessonMinutes({ explanation: 'word '.repeat(200), exercises: [{ type: 'quiz', tier: 'core' }, { type: 'code', difficulty: 2, tier: 'core' }] })).toBe(9);
  });

  it('marks difficulty 3 as challenge and never makes a flashcard core', () => {
    const byId = Object.fromEntries(lesson('one').exercises.map((e) => [e.id.split('/').pop(), e.tier]));
    expect(byId['parse-range-hard']).toBe('challenge');
    expect(byId['card-const']).toBe('extra');
    expect(byId['quiz-let-scope']).toBe('extra');
  });

  it('gives warm-ups a short core set and leaves drills and enrichment optional', () => {
    expect(core('warmup-bridge')).toHaveLength(3);
    expect(core('systems-view')).toEqual([]);
    expect(tiered.modules[1].lessons[0].exercises.every((e) => e.tier === 'extra')).toBe(true);
    expect(lessonKind(tiered, tiered.modules[1], tiered.modules[1].lessons[0])).toBe('drill');
    expect(lessonKind({ id: 'x', track: 'architecture' }, { id: 'm' }, { id: 'systems-view' })).toBe('lesson');
  });

  it('keeps author-marked core exercises and adds only a retrieval and a prediction item', () => {
    const picked = defaultCore([quiz('z', 'quiz-z'), output('z', 'output-z'), { ...ex('z', 'a'), tier: 'core' }, ex('z', 'b'), ex('z', 'c')]);
    expect([...picked].map((id) => id.split('/').pop())).toEqual(['quiz-z', 'output-z', 'a']);
    const many = defaultCore([quiz('z', 'quiz-z'), ...['a', 'b', 'c', 'd', 'e'].map((s) => ({ ...ex('z', s), tier: 'core' }))]);
    expect([...many].map((id) => id.split('/').pop())).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('reports thin lessons and unknown tiers, and accepts the fixture', () => {
    expect(tierErrors(tiered)).toEqual([]);
    const bad = assignTiers(course());
    bad.modules[0].lessons[1].exercises.forEach((e) => { e.tier = 'extra'; });
    bad.modules[0].lessons[2].exercises[0].tier = 'bogus';
    const errors = tierErrors(bad);
    expect(errors.some((e) => /alpha\/basics\/one: only 0 core/.test(e))).toBe(true);
    expect(errors.some((e) => /unknown tier bogus/.test(e))).toBe(true);
  });
});

describe('derived titles', () => {
  it('replaces helper defaults with readable, unique titles and leaves authored titles alone', () => {
    const titled = deriveTitles(course());
    const titles = titled.modules[0].lessons[1].exercises.map((e) => e.title);
    expect(titles.some((t) => GENERIC_TITLES.has(t))).toBe(false);
    expect(titles).toContain('Const reassign');
    expect(titles).toContain('Predict: closure counter');
    expect(titles).toContain('What does const prevent?');
    expect(titles).toContain('sum-two');
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('humanises slugs and keeps acronyms', () => {
    expect(humanizeSlug('quiz-json-vs-sql')).toBe('JSON vs SQL');
    expect(humanizeSlug('output-async-order')).toBe('Async order');
  });
});

let database, content, learning, insights, pathing;
const saved = { data: process.env.BOOTFORGE_DATA, content: process.env.BOOTFORGE_CONTENT, meta: process.env.BOOTFORGE_META, archive: process.env.BOOTFORGE_ARCHIVE };
beforeAll(async () => {
  process.env.BOOTFORGE_DATA = scratch;
  process.env.BOOTFORGE_CONTENT = build;
  process.env.BOOTFORGE_META = path.join(scratch, 'meta.json');
  process.env.BOOTFORGE_ARCHIVE = path.join(scratch, 'archive.json');
  database = await import('../server/db.ts');
  content = await import('../server/content.ts');
  learning = await import('../server/learning.ts');
  insights = await import('../server/insights.ts');
  pathing = await import('../server/path.ts');
  content.loadContent();
}, 120000);

afterAll(() => {
  database?.db.close();
  for (const [key, name] of [['data', 'BOOTFORGE_DATA'], ['content', 'BOOTFORGE_CONTENT'], ['meta', 'BOOTFORGE_META'], ['archive', 'BOOTFORGE_ARCHIVE']]) {
    if (saved[key] === undefined) delete process.env[name]; else process.env[name] = saved[key];
  }
  fs.rmSync(scratch, { recursive: true, force: true });
});

const pass = (id) => learning.completeSubmission(content.getExercise(id), 'answer', { pass: true, xpAwarded: 0, results: [] });
const reset = () => database.db.exec('DELETE FROM progress; DELETE FROM submissions; DELETE FROM reviews; DELETE FROM xp_events; DELETE FROM learning_state; DELETE FROM review_log; DELETE FROM lesson_status; DELETE FROM notes; DELETE FROM review_items; DELETE FROM remediation;');
const coreIds = (lessonId) => pathing.lessonEntry('alpha', 'basics', lessonId).core.map((e) => e.id);

describe('the guided path', () => {
  beforeEach(reset);

  it('loads tiers, derived titles and course metadata with the content', () => {
    const alpha = content.getCourse('alpha');
    expect(alpha.summary).toBe('Short card text.');
    expect(alpha.modules[0].lessons[1].goal).toBe('After this lesson you can do one.');
    expect(content.getExercise('alpha/basics/one/quiz-const-reassign')).toMatchObject({ tier: 'core', title: 'Const reassign' });
    expect(content.toPublic(content.getExercise('alpha/basics/one/sum-two')).tier).toBe('core');
  });

  it('completes a lesson on its core set and a course on its core lessons', () => {
    const entry = pathing.lessonEntry('alpha', 'basics', 'two');
    const state = () => pathing.lessonProgress(entry, pathing.progressMap(), database.knownLessons());
    expect(state()).toMatchObject({ coreTotal: 2, coreSolved: 0, complete: false, optional: false });
    for (const id of coreIds('two')) pass(id);
    expect(state()).toMatchObject({ coreSolved: 2, complete: true });
    const optional = pathing.lessonProgress(pathing.lessonEntry('alpha', 'basics', 'systems-view'), pathing.progressMap(), new Set());
    expect(optional).toMatchObject({ optional: true, complete: false, kind: 'enrichment' });
    const alpha = content.getCourse('alpha');
    expect(pathing.courseCore(alpha, pathing.progressMap(), new Set())).toMatchObject({ coreTotal: 9, coreSolved: 2, lessons: 3, lessonsDone: 1, complete: false });
    for (const id of [...coreIds('warmup-bridge'), ...coreIds('one')]) pass(id);
    expect(pathing.courseCore(alpha, pathing.progressMap(), new Set())).toMatchObject({ coreSolved: 9, complete: true, minutesLeft: 0 });
    // Extra practice and the challenge are still open, yet the course badge is earned.
    expect(insights.achievements().find((badge) => badge.id === 'course-1')).toMatchObject({ earned: true });
    expect(insights.activityStats().courses.find((c) => c.id === 'alpha')).toMatchObject({ coreTotal: 9, coreSolved: 9 });
  });

  it('starts a new learner at the first core lesson and moves on as lessons finish', () => {
    let today = pathing.today();
    expect(today).toMatchObject({ isNewLearner: true, needsProfile: true, reviewsDue: 0, dailyGoal: 50, stretch: null });
    expect(today.next).toMatchObject({ courseId: 'alpha', lessonId: 'warmup-bridge', coreLeft: 3, started: false });
    expect(today.week).toHaveLength(7);
    for (const id of coreIds('warmup-bridge')) pass(id);
    today = pathing.today();
    expect(today.next).toMatchObject({ lessonId: 'one', coreLeft: 4 });
    expect(today.done.lessons).toBe(1);
    expect(today.isNewLearner).toBe(false);
    for (const id of coreIds('one')) pass(id);
    today = pathing.today();
    expect(today.next.lessonId).toBe('two');
    // The finished lesson's unsolved challenge becomes the stretch.
    expect(today.stretch).toMatchObject({ lessonTitle: 'Lesson one' });
    expect(today.stretch.url).toContain('parse-range-hard');
  });

  it('stays on the resume lesson while its core is open, then continues in that course', () => {
    database.saveResume(content.lessonLocation('alpha', 'basics', 'two'));
    // Only opening (browsing) a lesson does not take over Continue...
    expect(pathing.today().next.lessonId).toBe('warmup-bridge');
    // ...working in it does.
    database.recordAttempt(coreIds('two')[0]);
    expect(pathing.today().next.lessonId).toBe('two');
    for (const id of coreIds('two')) pass(id);
    // Wraps around to the earlier unfinished lesson of the same course before leaving it.
    expect(pathing.today().next).toMatchObject({ courseId: 'alpha', lessonId: 'warmup-bridge' });
  });

  it('skips lessons the learner tested out of without counting them as solved', () => {
    database.setLessonKnown('alpha/basics/warmup-bridge', true);
    database.setLessonKnown('alpha/basics/one', true);
    expect(pathing.today().next.lessonId).toBe('two');
    const alpha = content.getCourse('alpha');
    expect(pathing.courseCore(alpha, pathing.progressMap(), database.knownLessons())).toMatchObject({ lessonsDone: 2, coreSolved: 0, complete: false });
    database.setLessonKnown('alpha/basics/one', false);
    expect(pathing.today().next.lessonId).toBe('one');
  });

  it('puts the goal path first and offers a test-out to an experienced learner', () => {
    database.setProfile({ goal: 'read', level: 'senior', minutes: 20 });
    const today = pathing.today();
    expect(today.needsProfile).toBe(false);
    expect(today.next).toMatchObject({ courseId: 'read-js', lessonId: 'l' });
    expect(today.testOut).toEqual({ courseId: 'read-js', title: 'Reading' });
    database.clearProfile();
    expect(pathing.today().next.courseId).toBe('alpha');
  });

  it('builds a placement check: code and quick-only units alternate, so a 15-minute run covers three units (RE-06)', () => {
    const check = insights.practiceSet({ mode: 'check', courseId: 'alpha', count: 10 }, () => 0);
    // One unit for the module's three core lessons: a quick item from the first, the last lesson's core code.
    expect(check.items.map((item) => item.exercise.id.split('/').pop())).toEqual(['quiz-a', 'only-code']);
    expect(check).toMatchObject({ available: 1, budgetMinutes: 15, minutes: 8 });
    expect(check.items.every((item) => item.reason === 'check' && item.unit.key === 'alpha/basics#1' && item.unit.lessons.length === 3)).toBe(true);
    expect(check.items.some((item) => ['systems-view', 'recall-deck'].includes(item.lessonId))).toBe(false);
    expect(check.items[0].exercise).not.toHaveProperty('expected');
    // A long module splits into units of at most three lessons. Units alternate: code (quick + code, 8 min), then
    // quick-only (two quick items, 4 min); the third unit's code version (8 more) does not fit, its quick one does
    // (the last unit may run over 15 minutes by at most 3).
    const delta = insights.practiceSet({ mode: 'check', courseId: 'delta', count: 10 }, () => 0);
    expect(delta.available).toBe(3);
    expect(delta.items.map((item) => item.exercise.id.split('/').pop())).toEqual(['output-d1', 'code-d3', 'output-d4', 'quiz-d4', 'output-s1', 'quiz-s1']);
    expect(delta.items[0].unit).toMatchObject({ key: 'delta/big#1', title: 'Big (1 of 2)' });
    expect(new Set(delta.items.map((item) => item.unit.key)).size).toBe(3);
    expect(delta.minutes).toBe(16);
    expect(delta.minutes).toBeLessThanOrEqual(18);
    for (const id of ['d1', 'd2', 'd3']) database.setLessonKnown(`delta/big/${id}`, true);
    const next = insights.practiceSet({ mode: 'check', courseId: 'delta', count: 10 }, () => 0);
    // The rest of Big with a coding task, then Small with two quick questions.
    expect(next.available).toBe(2);
    expect(next.items.map((item) => item.unit.key)).toEqual(['delta/big#1', 'delta/big#1', 'delta/small#1', 'delta/small#1']);
    expect(next.items.map((item) => item.exercise.type)).toEqual(['output', 'code', 'output', 'quiz']);
    expect(next.items[0].unit.lessons.map((l) => l.lessonId)).toEqual(['d4', 'd5']);
    database.setLessonKnown('alpha/basics/warmup-bridge', true);
    database.setLessonKnown('alpha/basics/one', true);
    database.setLessonKnown('alpha/basics/two', true);
    expect(insights.practiceSet({ mode: 'check', courseId: 'alpha', count: 10 }, () => 0).items).toEqual([]);
  });

  it('drills only lessons the learner studied, never their unsolved core steps', () => {
    expect(insights.practiceSet({ mode: 'drill', count: 25 }, () => 0)).toEqual({ items: [], available: 0 });
    pass(coreIds('one')[0]);
    const drill = insights.practiceSet({ mode: 'drill', count: 25 }, () => 0);
    expect(drill.items.length).toBeGreaterThan(0);
    expect(drill.items.every((item) => item.lessonId === 'one' && item.reason === 'drill')).toBe(true);
    expect(drill.items.filter((item) => item.exercise.tier === 'core').map((item) => item.exercise.id)).toEqual([coreIds('one')[0]]);
    expect(insights.practiceSet({ mode: 'drill', type: 'quiz', count: 25 }, () => 0).items.every((item) => item.exercise.type === 'quiz')).toBe(true);
    expect(insights.practiceSet({ mode: 'drill', lesson: 'alpha/basics/two', count: 25 }, () => 0).items).toEqual([]);
    expect(pathing.drillCounts()).toMatchObject({ quiz: 2, output: 1 });
  });

  it('composes the daily session: reviews first, then a slice of the next lesson sized to the profile, then a recap', () => {
    database.setProfile({ goal: 'ground-up', level: 'new', minutes: 10 });
    expect(pathing.today().session).toBeNull();
    // A failed quiz in lesson one schedules a review of that lesson.
    learning.completeSubmission(content.getExercise('alpha/basics/one/quiz-const-reassign'), 'wrong', { pass: false, xpAwarded: 0, results: [] });
    const later = new Date(Date.now() + 3 * 86400000);
    const session = pathing.dailySession(later);
    expect(session.budget).toBe(10);
    const kinds = session.items.map((item) => item.reason);
    expect(kinds[0]).not.toBe('lesson');
    expect(kinds.filter((k) => k !== 'lesson' && k !== 'recode').length).toBeLessThanOrEqual(5);
    // The lesson part follows the reviews: the first open lesson on the path, cut to fit ten minutes, and never
    // repeating an exercise already served as a review.
    const lessonItems = session.items.filter((item) => item.reason === 'lesson');
    expect(lessonItems.length).toBeGreaterThan(0);
    expect(lessonItems.length).toBeLessThan(coreIds('warmup-bridge').length);
    expect(new Set(session.items.map((item) => item.exercise.id)).size).toBe(session.items.length);
    expect(session.lesson).toMatchObject({ lessonId: 'warmup-bridge', total: 3, started: false });
    expect(lessonItems.map((item) => item.step)).toEqual(Array.from({ length: lessonItems.length }, (_, i) => session.lesson.from + i));
    expect(session.tomorrow).toMatch(/^(Warm-up, step \d of 3|Lesson one)$/);
    expect(session.recapPrompt).toContain('Warm-up');
    const today = pathing.today(later);
    expect(today.session).toMatchObject({ lessonSteps: { from: session.lesson.from, total: 3 } });
    expect(today.session.minutes).toBe(session.minutes);
    // Finishing the session saves the recap sentence to the lesson notes and closes the day.
    expect(pathing.finishSession({ text: 'Const stops reassignment.', courseId: 'alpha', moduleId: 'basics', lessonId: 'warmup-bridge' }, later)).toEqual({ ok: true, noteSaved: true });
    expect(database.getNote('alpha', 'basics', 'warmup-bridge').body).toMatch(/Session recap \(\d{4}-\d\d-\d\d\):\*\* Const stops reassignment\./);
    expect(pathing.today(later).doneForToday).toBe(true);
    database.clearProfile();
  });

  it('offers the weekly review every seven days and saves its note', () => {
    const now = new Date();
    expect(pathing.weeklyState(now)).toEqual({ due: false, lastAt: null });
    const quizEx = content.getExercise('alpha/basics/two/quiz-b');
    for (let i = 0; i < 2; i++) learning.completeSubmission(quizEx, 'wrong', { pass: false, xpAwarded: 0, results: [] });
    pass('alpha/basics/two/quiz-b');
    expect(pathing.weeklyState(now).due).toBe(false);
    database.db.prepare('UPDATE submissions SET submitted_at = ? WHERE id = (SELECT MIN(id) FROM submissions)').run(new Date(now.getTime() - 8 * 86400000).toISOString());
    expect(pathing.weeklyState(now).due).toBe(true);
    const review = pathing.weeklyReview(now);
    expect(review.misses).toEqual([]); // one miss is now outside the week
    expect(review.moved[0]).toMatchObject({ id: 'alpha/basics', solved: 1 });
    expect(review.noteLesson).toMatchObject({ lessonId: 'two' });
    expect(review.plan.lessons.length).toBeGreaterThan(0);
    learning.completeSubmission(quizEx, 'wrong', { pass: false, xpAwarded: 0, results: [] });
    learning.completeSubmission(quizEx, 'wrong', { pass: false, xpAwarded: 0, results: [] });
    expect(pathing.weeklyReview(now).misses[0]).toMatchObject({ exerciseId: 'alpha/basics/two/quiz-b', misses: 3 });
    expect(pathing.finishWeekly({ text: 'Quizzes check recall.', courseId: 'alpha', moduleId: 'basics', lessonId: 'two' }, now).noteSaved).toBe(true);
    expect(pathing.weeklyState(now).due).toBe(false);
    expect(database.getNote('alpha', 'basics', 'two').body).toContain("what I'd explain to a colleague");
  });

  it('draws new-material drills from finished lessons once there is enough extra practice', () => {
    for (const id of coreIds('one')) pass(id);
    const set = insights.practiceSet({ mode: 'unsolved', count: 3 }, () => 0);
    expect(set.items).toHaveLength(3);
    expect(set.items.every((item) => item.lessonId === 'one' && item.exercise.tier !== 'core')).toBe(true);
  });

  it('keeps archived courses loaded and usable but off the path', () => {
    const gamma = content.getCourse('gamma');
    expect(gamma.archived).toEqual({ reason: 'Merged into Alpha.', replacedBy: ['alpha', 'missing-course'], date: '2026-11-12' });
    expect(content.activeCourses().map((c) => c.id)).not.toContain('gamma');
    // Order 0 would put it first on the path; archived, it is never the next lesson, even as the resume lesson.
    expect(pathing.today().next.courseId).toBe('alpha');
    database.saveResume(content.lessonLocation('gamma', 'm', 'g1'));
    pass('gamma/m/g1/quiz-g');
    expect(pathing.today().next.courseId).toBe('alpha');
    // Inside the archived course, "Next lesson" stays in it.
    expect(pathing.nextAfter(pathing.lessonEntry('gamma', 'm', 'g1'), pathing.progressMap(), new Set())).toMatchObject({ courseId: 'gamma', title: 'Gamma two' });
    // Drills skip it unless chosen explicitly; work already done there stays countable.
    const drill = insights.practiceSet({ mode: 'unsolved', count: 25 }, () => 0);
    expect(drill.items.some((item) => item.courseId === 'gamma')).toBe(false);
    expect(insights.practiceSet({ mode: 'unsolved', courseId: 'gamma', count: 25 }, () => 0).items.length).toBeGreaterThan(0);
    expect(insights.activityStats().courses.some((c) => c.id === 'gamma')).toBe(true);
    // Search keeps it, labelled.
    expect(content.searchContent('Gamma one')[0]).toMatchObject({ courseTitle: 'Gamma (archived)' });
  });
});

describe('x1: the daily loop (RE-01, RE-02, RE-05, RE-09, RE-10, RE-14)', () => {
  beforeEach(reset);
  const DAY = 86400000;
  const passAt = (id, when, options) => learning.completeSubmission(content.getExercise(id), 'answer', { pass: true, xpAwarded: 0, results: [] }, when, options);
  const failAt = (id, when) => learning.completeSubmission(content.getExercise(id), 'wrong', { pass: false, xpAwarded: 0, results: [] }, when);

  it('takes up to three re-codes into the review slots, interleaved, and reports what is left (RE-01)', () => {
    database.setProfile({ goal: 'ground-up', level: 'new', minutes: 20 });
    const start = new Date(Date.now() - 1000);
    // Three lessons studied: their core (five code items) plus one optional code item, so six re-codes come due.
    for (const lesson of ['warmup-bridge', 'one', 'two']) for (const id of coreIds(lesson)) passAt(id, start);
    passAt('alpha/basics/one/sum-three', start);
    const day8 = new Date(start.getTime() + 8.1 * DAY);
    const queue = pathing.dueQueue(day8);
    expect(queue.filter((due) => due.kind === 'recode').length).toBeGreaterThanOrEqual(6);
    const session = pathing.dailySession(day8);
    const kinds = session.items.map((item) => item.reason);
    expect(kinds.filter((k) => k === 'recode').length).toBeGreaterThanOrEqual(3);
    expect(kinds.filter((k) => k === 'recode').length).toBeLessThanOrEqual(pathing.SESSION_RECODES);
    expect(kinds.filter((k) => k !== 'lesson').length).toBeLessThanOrEqual(pathing.SESSION_REVIEWS);
    // Interleaved: re-codes never sit back to back while a quick item is left to put between them.
    const slots = kinds.filter((k) => k !== 'lesson');
    slots.forEach((k, i) => { if (i && k === 'recode' && slots[i - 1] === 'recode') expect(slots.slice(i).every((later) => later === 'recode')).toBe(true); });
    expect(session.moreDue).toBeGreaterThanOrEqual(3);
    expect(session.moreDue).toBe(queue.length - slots.length);
    // The re-codes' minutes count against the budget: the lesson slice shrinks, but never below one step.
    const minutesOf = (items) => items.reduce((sum, item) => sum + item.minutes, 0);
    const lessonItems = session.items.filter((item) => item.reason === 'lesson');
    expect(lessonItems.length).toBeGreaterThanOrEqual(1);
    if (lessonItems.length > 1) expect(minutesOf(session.items) + 2).toBeLessThanOrEqual(session.budget);
    // Today shows the true totals from the same queue (RE-09): reviews + cards + redo = the queue, no cap.
    const today = pathing.today(day8);
    expect(today.reviewsDue + today.cardsDue + today.redoDue).toBe(queue.length);
    expect(today.dueTotal).toBe(queue.length);
    expect(today.moreDue).toBe(session.moreDue);
    const overview = learning.learningOverview(day8);
    expect(overview.reviews.filter((review) => review.mode !== 'card').length).toBe(today.reviewsDue);
    database.clearProfile();
  });

  it('keeps the session tomorrow in the closing state when steps are still open (RE-02)', () => {
    database.setProfile({ goal: 'ground-up', level: 'new', minutes: 10 });
    const start = new Date(Date.now() - 1000);
    for (const lesson of ['one', 'two']) for (const id of coreIds(lesson)) passAt(id, start);
    const later = new Date(start.getTime() + 8.1 * DAY);
    const session = pathing.dailySession(later);
    expect(session.lesson).toMatchObject({ lessonId: 'warmup-bridge', from: 1 });
    expect(session.tomorrow).toBe(`Warm-up, step ${session.lesson.to + 1} of 3`);
    // The learner does the session's lesson steps (the reviews stay due), then finishes the day.
    for (const item of session.items.filter((entry) => entry.reason === 'lesson')) passAt(item.exercise.id, later);
    expect(pathing.dueQueue(later).length).toBeGreaterThan(0);
    pathing.finishSession({}, later);
    const today = pathing.today(later);
    expect(today.doneForToday).toBe(true);
    expect(today.tomorrow).toBe(session.tomorrow);
    // Whatever is still due is one optional number, not unfinished plan rows.
    expect(today.moreDue).toBe(pathing.dueQueue(later).length);
    database.clearProfile();
  });

  it('picks check serves when items come due: unique, never itself while a sibling is solved, one answer per item (RE-05)', () => {
    const start = new Date(Date.now() - 1000);
    const ids = ['q1', 'q2', 'q3'].map((s) => `epsilon/m/q/${s}`);
    for (const id of ids) passAt(id, start);
    // At learn time no sibling was solved: the first item could only have served itself.
    expect(database.getReviewItem(ids[0]).serve_id).toBe(ids[0]);
    const later = new Date(start.getTime() + 10 * DAY);
    const due = learning.dueReviews(later).filter((review) => ids.includes(review.sourceExerciseId));
    expect(due).toHaveLength(3);
    expect(new Set(due.map((review) => review.exerciseId)).size).toBe(3);
    for (const review of due) {
      expect(review.mode).toBe('check');
      expect(review.exerciseId).not.toBe(review.sourceExerciseId);
      expect(review.url).toContain('review=1');
    }
    // Stable: asking again changes nothing.
    expect(learning.dueReviews(later).map((review) => review.exerciseId)).toEqual(due.map((review) => review.exerciseId));
    // One answer clears exactly the item it was served for, and the others keep their serves.
    const first = due[0];
    const result = passAt(first.exerciseId, later, { context: 'review' });
    expect(result.reviewCleared).toBe(true);
    const left = learning.dueReviews(later).filter((review) => ids.includes(review.sourceExerciseId));
    expect(left.map((review) => review.sourceExerciseId)).toEqual(due.slice(1).map((review) => review.sourceExerciseId));
    expect(left.map((review) => review.exerciseId)).toEqual(due.slice(1).map((review) => review.exerciseId));
    // The exported serveFor: a lesson with nothing else serves the item itself; a taken sibling is skipped.
    const progress = new Map(database.allProgress().map((row) => [row.exercise_id, row]));
    const row = database.getReviewItem(ids[0]);
    expect(learning.serveFor(row, progress, new Set()).id).not.toBe(ids[0]);
    expect(learning.serveFor(row, progress, new Set([ids[1]])).id).toBe(ids[2]);
    expect(learning.serveFor(row, progress, new Set([ids[1], ids[2]])).id).toBe(ids[0]);
  });

  it('covers at least three express-api units in one placement run of the real content (RE-06)', async () => {
    // The real build in a child process (this file's server modules are loaded with the fixture content).
    const { spawn } = await import('node:child_process');
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bootforge-path-check-'));
    const env = { ...process.env, BOOTFORGE_DATA: dataDir };
    for (const [key, name] of [['content', 'BOOTFORGE_CONTENT'], ['meta', 'BOOTFORGE_META'], ['archive', 'BOOTFORGE_ARCHIVE']]) {
      if (saved[key] === undefined) delete env[name]; else env[name] = saved[key];
    }
    const url = (file) => new URL(`../server/${file}`, import.meta.url).href;
    const code = `const c = await import(${JSON.stringify(url('content.ts'))}); const i = await import(${JSON.stringify(url('insights.ts'))});
      c.loadContent(); const set = i.practiceSet({ mode: 'check', courseId: 'express-api', count: 10 }, () => 0);
      console.log('RESULT ' + JSON.stringify({ units: new Set(set.items.map((x) => x.unit.key)).size, minutes: set.minutes, code: set.items.filter((x) => x.exercise.type === 'code').length }));`;
    const out = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', code], { env, stdio: ['ignore', 'pipe', 'pipe'] });
      let stdout = '', stderr = '';
      child.stdout.on('data', (d) => { stdout += d; });
      child.stderr.on('data', (d) => { stderr += d; });
      child.on('error', reject);
      child.on('exit', (status) => (status === 0 ? resolve(stdout) : reject(new Error(`exit ${status}: ${stderr.slice(-800)}`))));
    });
    fs.rmSync(dataDir, { recursive: true, force: true });
    const result = JSON.parse(/RESULT (.*)/.exec(out)[1]);
    expect(result.units).toBeGreaterThanOrEqual(3);
    expect(result.code).toBeGreaterThanOrEqual(1);
    expect(result.minutes).toBeLessThanOrEqual(18);
  }, 240000);

  it('counts cleared reviews without flashcard ratings (RE-10)', () => {
    const at = new Date().toISOString();
    const log = database.db.prepare('INSERT INTO review_log (skill_id, exercise_id, cleared_at, rating, mode) VALUES (?, ?, ?, 3, ?)');
    log.run('a', 'alpha/basics/one/card-const', at, 'card');
    log.run('b', 'alpha/basics/two/quiz-b', at, 'check');
    log.run('c', 'alpha/basics/two/only-code', at, null);
    expect(database.reviewsCleared()).toBe(2);
  });

  it('ranks a weak skill only after misses on two different exercises out of three tried (RE-14)', () => {
    const start = new Date(Date.now() - 1000);
    const later = new Date(start.getTime() + 2 * DAY);
    // One exercise missed twice, then passed: a hard exercise, not a weak skill.
    failAt('alpha/basics/two/quiz-b', start);
    failAt('alpha/basics/two/quiz-b', start);
    passAt('alpha/basics/two/quiz-b', start);
    passAt('alpha/basics/two/only-code', start);
    passAt('alpha/basics/warmup-bridge/quiz-a', start);
    expect(learning.weakSkills(5, later)).toEqual([]);
    // A second exercise missed: the module ranks.
    failAt('alpha/basics/warmup-bridge/w-one', start);
    expect(learning.weakSkills(5, later).map((skill) => skill.id)).toContain('alpha/basics');
  });
});

describe('backup, export and import', () => {
  beforeEach(reset);

  it('clears wave-15 tables an older export does not have, and rebuilds item schedules (RE-08)', () => {
    pass('alpha/basics/two/quiz-b');
    database.db.prepare('INSERT INTO remediation (exercise_id, lesson_key, reason, queued_at) VALUES (?, ?, ?, ?)').run('alpha/basics/two/only-code', 'alpha/basics/two', 'x', new Date().toISOString());
    expect(database.allReviewItems().length).toBeGreaterThan(0);
    const exported = JSON.parse(JSON.stringify(database.exportData()));
    // The phase-0 shape: no review_items, remediation or mock_sessions; one old per-lesson review row.
    const old = { ...exported, tables: { ...exported.tables } };
    for (const table of ['review_items', 'remediation', 'mock_sessions']) delete old.tables[table];
    old.tables.reviews = [{ skill_id: 'alpha/basics/two', source_exercise_id: 'alpha/basics/two/quiz-b', exercise_id: 'alpha/basics/two/quiz-b', due_at: '2026-10-05T00:00:00.000Z', reason: 'old review', interval_days: 3 }];
    database.importData(old);
    expect(database.db.prepare('SELECT COUNT(*) AS n FROM remediation').get().n).toBe(0);
    expect(database.allReviewItems().map((item) => item.exercise_id)).toEqual(['alpha/basics/two/quiz-b']);
    expect(database.getReviewItem('alpha/basics/two/quiz-b')).toMatchObject({ due_at: '2026-10-05T00:00:00.000Z', reason: 'old review' });
  });

  it('round-trips learner data and rejects foreign files', () => {
    pass('alpha/basics/two/quiz-b');
    database.saveNote('alpha', 'basics', 'two', 'a note');
    database.setLessonKnown('alpha/basics/one', true);
    const exported = JSON.parse(JSON.stringify(database.exportData()));
    expect(exported).toMatchObject({ app: 'bootforge', version: 1 });
    expect(exported.tables.progress).toHaveLength(1);
    reset();
    expect(database.allProgress()).toHaveLength(0);
    expect(database.importData(exported).rows).toBeGreaterThan(3);
    expect(database.allProgress()[0]).toMatchObject({ exercise_id: 'alpha/basics/two/quiz-b', status: 'solved' });
    expect(database.allNotes()[0].body).toBe('a note');
    expect(database.knownLessons().has('alpha/basics/one')).toBe(true);
    expect(() => database.importData({ app: 'other' })).toThrow(/not a BootForge export/);
    expect(() => database.importData({ app: 'bootforge', version: 1, tables: { progress: [{ nope: 1 }] } })).toThrow(/unknown column/);
    // A rejected import leaves the data as it was.
    expect(database.allProgress()).toHaveLength(1);
  });

  it('writes one backup per day and nothing for an empty database', () => {
    expect(database.backupDatabase()).toBeNull();
    pass('alpha/basics/two/quiz-b');
    const day = new Date(2026, 0, 5, 12);
    const file = database.backupDatabase(false, day);
    expect(file && fs.existsSync(file)).toBe(true);
    expect(path.basename(file)).toBe('progress-2026-01-05.db');
    expect(database.backupDatabase(false, day)).toBeNull();
    expect(database.listBackups().some((b) => b.name === 'progress-2026-01-05.db' && b.bytes > 0)).toBe(true);
  });
});
