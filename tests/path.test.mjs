import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { assignTiers, tierErrors, defaultCore, lessonKind } from '../server/tiers-core.mjs';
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
fs.writeFileSync(path.join(scratch, 'meta.json'), JSON.stringify({
  courses: { alpha: { summary: 'Short card text.', outcomes: ['Do a thing'], prerequisites: [] } },
  lessons: { 'alpha/basics/one': 'After this lesson you can do one.' },
}));

describe('tiers', () => {
  const tiered = assignTiers(course());
  const lesson = (id) => tiered.modules[0].lessons.find((l) => l.id === id);
  const core = (id) => lesson(id).exercises.filter((e) => e.tier === 'core').map((e) => e.id.split('/').pop());

  it('picks retrieval, prediction, entry, a different middle and the capstone alternate', () => {
    expect(core('one')).toEqual(['quiz-const-reassign', 'output-closure-counter', 'sum-two', 'format-name', 'parse-range-alt']);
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
const saved = { data: process.env.BOOTFORGE_DATA, content: process.env.BOOTFORGE_CONTENT, meta: process.env.BOOTFORGE_META };
beforeAll(async () => {
  process.env.BOOTFORGE_DATA = scratch;
  process.env.BOOTFORGE_CONTENT = build;
  process.env.BOOTFORGE_META = path.join(scratch, 'meta.json');
  database = await import('../server/db.ts');
  content = await import('../server/content.ts');
  learning = await import('../server/learning.ts');
  insights = await import('../server/insights.ts');
  pathing = await import('../server/path.ts');
  content.loadContent();
}, 120000);

afterAll(() => {
  database?.db.close();
  for (const [key, name] of [['data', 'BOOTFORGE_DATA'], ['content', 'BOOTFORGE_CONTENT'], ['meta', 'BOOTFORGE_META']]) {
    if (saved[key] === undefined) delete process.env[name]; else process.env[name] = saved[key];
  }
  fs.rmSync(scratch, { recursive: true, force: true });
});

const pass = (id) => learning.completeSubmission(content.getExercise(id), 'answer', { pass: true, xpAwarded: 0, results: [] });
const reset = () => database.db.exec('DELETE FROM progress; DELETE FROM submissions; DELETE FROM reviews; DELETE FROM xp_events; DELETE FROM learning_state; DELETE FROM review_log; DELETE FROM lesson_status; DELETE FROM notes;');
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
    expect(pathing.courseCore(alpha, pathing.progressMap(), new Set())).toMatchObject({ coreTotal: 10, coreSolved: 2, lessons: 3, lessonsDone: 1, complete: false });
    for (const id of [...coreIds('warmup-bridge'), ...coreIds('one')]) pass(id);
    expect(pathing.courseCore(alpha, pathing.progressMap(), new Set())).toMatchObject({ coreSolved: 10, complete: true, minutesLeft: 0 });
    // Extra practice and the challenge are still open, yet the course badge is earned.
    expect(insights.achievements().find((badge) => badge.id === 'course-1')).toMatchObject({ earned: true });
    expect(insights.activityStats().courses.find((c) => c.id === 'alpha')).toMatchObject({ coreTotal: 10, coreSolved: 10 });
  });

  it('starts a new learner at the first core lesson and moves on as lessons finish', () => {
    let today = pathing.today();
    expect(today).toMatchObject({ isNewLearner: true, needsProfile: true, reviewsDue: 0, dailyGoal: 50, stretch: null });
    expect(today.next).toMatchObject({ courseId: 'alpha', lessonId: 'warmup-bridge', coreLeft: 3, started: false });
    expect(today.week).toHaveLength(7);
    for (const id of coreIds('warmup-bridge')) pass(id);
    today = pathing.today();
    expect(today.next).toMatchObject({ lessonId: 'one', coreLeft: 5 });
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

  it('builds a skill check with a quick probe and the capstone code exercise per unfinished lesson', () => {
    const check = insights.practiceSet({ mode: 'check', courseId: 'alpha', count: 10 }, () => 0);
    const byLesson = (id) => check.items.filter((item) => item.lessonId === id).map((item) => item.exercise.id.split('/').pop());
    expect(byLesson('one')).toEqual(['output-hoisting', 'parse-range-alt']);
    expect(byLesson('two')).toEqual(['quiz-b', 'only-code']);
    expect(check.items.every((item) => item.reason === 'check' && item.courseId === 'alpha' && item.moduleId === 'basics')).toBe(true);
    expect(check.items.some((item) => ['systems-view', 'recall-deck'].includes(item.lessonId))).toBe(false);
    expect(check.items[0].exercise).not.toHaveProperty('expected');
    database.setLessonKnown('alpha/basics/one', true);
    const again = insights.practiceSet({ mode: 'check', courseId: 'alpha', count: 10 }, () => 0);
    expect(again.items.some((item) => item.lessonId === 'one')).toBe(false);
  });

  it('draws new-material drills from finished lessons once there is enough extra practice', () => {
    for (const id of coreIds('one')) pass(id);
    const set = insights.practiceSet({ mode: 'unsolved', count: 3 }, () => 0);
    expect(set.items).toHaveLength(3);
    expect(set.items.every((item) => item.lessonId === 'one' && item.exercise.tier !== 'core')).toBe(true);
  });
});

describe('backup, export and import', () => {
  beforeEach(reset);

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
