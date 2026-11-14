// k2: key ideas in the engine: idea items (create, rotate, retire), no double review, credit from exercises,
// projects and mocks, states, views, drills, weakest key ideas, and the upgrade of an older database.
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');

const DAY = 86400000;
const T0 = new Date();
const day = (n) => new Date(T0.getTime() + n * DAY);
const iso = (n) => day(n).toISOString();

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'bootforge-ideas-test-'));
const dirs = Object.fromEntries(['data', 'content', 'ideas', 'projects', 'mocks'].map((name) => [name, path.join(scratch, name)]));
for (const dir of Object.values(dirs)) fs.mkdirSync(dir, { recursive: true });

// ---- Fixture content ----
const base = (id, extra = {}) => ({ id, title: id.split('/').pop(), prompt: `Fixture item ${id}.`, difficulty: 2, xp: 10, hints: ['Think.'], explanation: 'Because.', ...extra });
const code = (id, tier, extra = {}) => base(id, { type: 'code', tier, language: 'js', starter: '', solution: `export const v = 1; // ${id}`, tests: [{ name: 'works', code: 'assert.ok(true);' }], ...extra });
const quiz = (id, tier, extra = {}) => base(id, { type: 'quiz', tier, options: ['a', 'b', 'c'], answerIndex: 0, ...extra });
const output = (id, tier) => base(id, { type: 'output', tier, code: 'console.log(1)', expected: '1' });
const written = (id, tier) => base(id, { type: 'written', tier, starter: '', rubric: [{ id: 'a', label: 'Explains the loop' }], solution: 'A model answer: accumulate into a running total, one element at a time.' });

const A = (lesson, slug) => `alpha/basics/${lesson}/${slug}`;
const alpha = {
  id: 'alpha', order: 1, title: 'Alpha', description: 'Alpha fixture', modules: [
    { id: 'basics', title: 'Basics', lessons: [
      { id: 'loops', title: 'Loops', explanation: 'Loops.', exercises: [
        code(A('loops', 'sum'), 'core'), quiz(A('loops', 'q1'), 'core'), output(A('loops', 'p1'), 'core'),
        quiz(A('loops', 'q2'), 'extra'), output(A('loops', 'p2'), 'extra'), code(A('loops', 'more'), 'extra'),
        quiz(A('loops', 'q3'), 'extra'), written(A('loops', 'w'), 'extra'),
      ] },
      { id: 'words', title: 'Words', explanation: 'Words.', exercises: [quiz(A('words', 'w1'), 'core'), quiz(A('words', 'w2'), 'extra'), output(A('words', 'w3'), 'extra')] },
    ] },
    { id: 'more', title: 'More', lessons: [{ id: 'later', title: 'Later', explanation: 'Later.', exercises: [quiz('alpha/more/later/l1', 'core'), quiz('alpha/more/later/l2', 'extra')] }] },
  ],
};
const beta = {
  id: 'beta', order: 2, title: 'Beta', description: 'No ideas file', modules: [{ id: 'm', title: 'M', lessons: [{ id: 'b', title: 'B', explanation: 'B.', exercises: [
    code('beta/m/b/bcode', 'core'), quiz('beta/m/b/bq', 'core'), quiz('beta/m/b/bq2', 'extra'),
    quiz('beta/m/b/bret', 'extra', { retrieves: 'alpha/basics/sum-loop' }),
  ] }] }],
};
const gamma = {
  id: 'gamma', order: 3, title: 'Gamma', description: 'Upgraded learner', modules: [{ id: 'm', title: 'M', lessons: [{ id: 'g', title: 'G', explanation: 'G.', exercises: [
    code('gamma/m/g/gcode', 'core'), quiz('gamma/m/g/gq', 'core'), quiz('gamma/m/g/gq2', 'extra'),
  ] }] }],
};
const delta = {
  id: 'delta', order: 4, title: 'Delta', description: 'States', modules: [{ id: 'm', title: 'M', lessons: [{ id: 'd', title: 'D', explanation: 'D.', exercises: [
    quiz('delta/m/d/dq1', 'core'), quiz('delta/m/d/dq2', 'core'), quiz('delta/m/d/dq3', 'extra'),
  ] }] }],
};
for (const course of [alpha, beta, gamma, delta]) fs.writeFileSync(path.join(dirs.content, `${course.id}.json`), JSON.stringify(course));

const idea = (id, extra) => ({ id, idea: `The idea ${id}.`, why: 'It matters at work.', laterCourses: [], ...extra });
fs.writeFileSync(path.join(dirs.ideas, 'alpha.json'), JSON.stringify({ course: 'alpha', modules: {
  basics: [
    idea('alpha/basics/sum-loop', { priority: 1, kind: 'pattern', lessons: ['alpha/basics/loops'], exercises: [A('loops', 'sum'), A('loops', 'q1'), A('loops', 'p1'), A('loops', 'q2'), A('loops', 'p2'), A('loops', 'more')] }),
    idea('alpha/basics/explain-loop', { priority: 2, kind: 'concept', lessons: ['alpha/basics/loops'], exercises: [A('loops', 'w')] }),
    idea('alpha/basics/words-idea', { priority: 3, kind: 'concept', lessons: ['alpha/basics/words'], exercises: [A('words', 'w1'), A('words', 'w2'), A('words', 'w3')], aliases: ['alpha/basics/old-words'] }),
  ],
  more: [idea('alpha/more/later-idea', { priority: 2, kind: 'concept', lessons: ['alpha/more/later'], exercises: ['alpha/more/later/l1', 'alpha/more/later/l2'] })],
} }));
fs.writeFileSync(path.join(dirs.ideas, 'gamma.json'), JSON.stringify({ course: 'gamma', modules: {
  m: [idea('gamma/m/g-idea', { priority: 2, kind: 'concept', lessons: ['gamma/m/g'], exercises: ['gamma/m/g/gcode', 'gamma/m/g/gq'], aliases: ['gamma/m/old-alias'] })],
} }));
fs.writeFileSync(path.join(dirs.ideas, 'delta.json'), JSON.stringify({ course: 'delta', modules: {
  m: [idea('delta/m/d-idea', { priority: 2, kind: 'concept', lessons: ['delta/m/d'], exercises: ['delta/m/d/dq1', 'delta/m/d/dq2', 'delta/m/d/dq3'] })],
} }));
// Not live: ignored by the loader.
fs.writeFileSync(path.join(dirs.ideas, '_notes.json'), '{ "course": "beta", "modules": {} }');

// A mock case whose first mid rubric item credits words-idea.
const realMocks = path.resolve('content/mocks');
fs.mkdirSync(path.join(dirs.mocks, 'cases'));
fs.copyFileSync(path.join(realMocks, 'framework.json'), path.join(dirs.mocks, 'framework.json'));
const billing = JSON.parse(fs.readFileSync(path.join(realMocks, 'cases', 'billing.json'), 'utf8'));
const midId = billing.rubric.find((r) => r.level === 'mid').id;
billing.rubric = billing.rubric.map((r) => (r.id === midId ? { ...r, idea: 'alpha/basics/old-words' } : r));
billing.keyIdeas = ['alpha/basics/words-idea'];
fs.writeFileSync(path.join(dirs.mocks, 'cases', 'billing.json'), JSON.stringify(billing));

// ---- A database from before this change (wave-15 e1 schema: no serve_at, no idea_credits) ----
const old = new DatabaseSync(path.join(dirs.data, 'progress.db'));
old.exec(`
  CREATE TABLE progress (exercise_id TEXT PRIMARY KEY, status TEXT NOT NULL DEFAULT 'attempted', attempts INTEGER NOT NULL DEFAULT 0, solved_at TEXT,
    mastery TEXT, hints_used INTEGER NOT NULL DEFAULT 0, revealed INTEGER NOT NULL DEFAULT 0, first_try INTEGER, help_at TEXT);
  CREATE TABLE submissions (id INTEGER PRIMARY KEY AUTOINCREMENT, exercise_id TEXT NOT NULL, submitted_at TEXT NOT NULL, answer TEXT NOT NULL, pass INTEGER NOT NULL,
    assisted INTEGER NOT NULL, result_json TEXT NOT NULL, miss_reason TEXT, context TEXT, confidence TEXT, verified INTEGER, review INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE review_items (exercise_id TEXT PRIMARY KEY, serve_id TEXT NOT NULL, due_at TEXT NOT NULL, stability REAL NOT NULL DEFAULT 1, difficulty REAL NOT NULL DEFAULT 5,
    reps INTEGER NOT NULL DEFAULT 0, lapses INTEGER NOT NULL DEFAULT 0, step INTEGER NOT NULL DEFAULT 0, long_passes INTEGER NOT NULL DEFAULT 0,
    interval_days REAL NOT NULL DEFAULT 1, last_review TEXT, last_rating INTEGER, reason TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, retired_at TEXT);
  CREATE TABLE review_log (id INTEGER PRIMARY KEY AUTOINCREMENT, skill_id TEXT NOT NULL, exercise_id TEXT NOT NULL, cleared_at TEXT NOT NULL, rating INTEGER, mode TEXT, age_days REAL);
`);
for (const id of ['gamma/m/g/gcode', 'gamma/m/g/gq', 'gamma/m/g/gq2']) {
  old.prepare("INSERT INTO progress (exercise_id, status, attempts, solved_at, mastery, first_try) VALUES (?, 'solved', 1, ?, 'independent', 1)").run(id, iso(-3));
  old.prepare("INSERT INTO submissions (exercise_id, submitted_at, answer, pass, assisted, result_json, verified) VALUES (?, ?, 'a', 1, 0, '{\"pass\":true}', 1)").run(id, iso(-3));
}
const oldItem = old.prepare('INSERT INTO review_items (exercise_id, serve_id, due_at, stability, reps, step, interval_days, last_rating, reason, created_at) VALUES (?, ?, ?, 3, 0, 0, 1, 3, ?, ?)');
oldItem.run('gamma/m/g/gcode', 'gamma/m/g/gcode', iso(1), 'code', iso(-3));
oldItem.run('gamma/m/g/gq', 'gamma/m/g/gq2', iso(5), 'check-once', iso(-3));
oldItem.run('gamma/m/g/gq2', 'gamma/m/g/gq', iso(2), 'check-once', iso(-3));
oldItem.run('idea:gamma/m/old-alias', 'gamma/m/g/gq', iso(9), 'an idea row under a merged id', iso(-3));
old.prepare("INSERT INTO review_log (skill_id, exercise_id, cleared_at, rating, mode, age_days) VALUES ('gamma/m/g/gq2', 'gamma/m/g/gq', ?, 3, 'check', 1)").run(iso(-2));
old.close();

let database, content, learning, ideas, scheduler, mock, mockCore, path_;
const saved = {};
const ENV = { BOOTFORGE_DATA: dirs.data, BOOTFORGE_CONTENT: dirs.content, BOOTFORGE_KEY_IDEAS: dirs.ideas, BOOTFORGE_PROJECTS: dirs.projects, BOOTFORGE_MOCKS: dirs.mocks,
  BOOTFORGE_META: path.join(scratch, 'meta.json'), BOOTFORGE_ARCHIVE: path.join(scratch, 'archive.json') };
beforeAll(async () => {
  for (const [key, value] of Object.entries(ENV)) { saved[key] = process.env[key]; process.env[key] = value; }
  database = await import('../server/db.ts');
  content = await import('../server/content.ts');
  learning = await import('../server/learning.ts');
  ideas = await import('../server/ideas.ts');
  scheduler = await import('../server/scheduler.ts');
  mock = await import('../server/mock.ts');
  mockCore = await import('../server/mock-core.mjs');
  path_ = await import('../server/path.ts');
  content.loadContent();
}, 120000);
afterAll(() => {
  database?.db.close();
  for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  fs.rmSync(scratch, { recursive: true, force: true });
});

const ex = (id) => content.getExercise(id);
const pass = { pass: true, xpAwarded: 0, results: [] };
const fail = { pass: false, xpAwarded: 0, results: [] };
const solve = (id, at, options) => learning.completeSubmission(ex(id), 'answer', pass, at, options);
const item = (ideaId) => database.getReviewItem(`idea:${ideaId}`);
const near = (isoValue, target, hours = 1) => Math.abs(new Date(isoValue).getTime() - target.getTime()) <= hours * 3600000;
const dueIdea = (ideaId, at) => learning.dueReviews(at).find((review) => review.ideaId === ideaId);
const credits = (ideaId) => database.db.prepare('SELECT * FROM idea_credits WHERE idea_id = ? ORDER BY id').all(ideaId);

describe('loading and upgrading', () => {
  it('loads live ideas files only, with the index over the loaded courses', () => {
    const index = content.getIdeaIndex();
    expect(index.ideas.map((i) => i.id).sort()).toEqual(['alpha/basics/explain-loop', 'alpha/basics/sum-loop', 'alpha/basics/words-idea', 'alpha/more/later-idea', 'delta/m/d-idea', 'gamma/m/g-idea']);
    expect(index.resolve('alpha/basics/old-words')).toBe('alpha/basics/words-idea');
    expect(index.byExercise.get('beta/m/b/bret').map((i) => i.id)).toEqual(['alpha/basics/sum-loop']);
  });

  it('opens a database from before this change with no lost rows, then folds mapped checks into idea items', () => {
    const count = (table) => database.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
    expect([count('progress'), count('submissions'), count('review_log'), count('review_items')]).toEqual([3, 3, 1, 4]);
    const columns = (table) => database.db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
    expect(columns('review_items')).toContain('serve_at');
    expect(columns('idea_credits')).toEqual(expect.arrayContaining(['idea_id', 'source', 'ref', 'rating', 'verified', 'transfer', 'applied', 'interval_days']));
    learning.cleanupReviews(T0);
    // Idempotent: a second run moves and folds nothing.
    expect(ideas.cleanupIdeaItems(T0)).toEqual({ aliases: 0, folded: 0, created: 0 });
    // The merged id moved to its survivor; the mapped quiz's check-once row folded in and its earlier due date won.
    expect(database.getReviewItem('idea:gamma/m/old-alias')).toBeUndefined();
    expect(database.getReviewItem('gamma/m/g/gq')).toBeUndefined();
    expect(item('gamma/m/g-idea')).toMatchObject({ due_at: iso(5), retired_at: null });
    // Core code keeps its ladder; the unmapped quiz keeps its own check.
    expect(database.getReviewItem('gamma/m/g/gcode')).toMatchObject({ due_at: iso(1) });
    expect(database.getReviewItem('gamma/m/g/gq2')).toMatchObject({ due_at: iso(2) });
    expect([count('progress'), count('submissions'), count('review_log')]).toEqual([3, 3, 1]);
    expect(Object.keys(database.exportData().tables)).toContain('idea_credits');
  });
});

describe('idea items', () => {
  it('is created only once the core of the owner lesson is complete, and is first due the next day', () => {
    solve(A('loops', 'sum'), day(0));
    expect(item('alpha/basics/sum-loop')).toBeUndefined();
    solve(A('loops', 'q1'), day(0));
    expect(item('alpha/basics/sum-loop')).toBeUndefined();
    solve(A('loops', 'p1'), day(0));
    const row = item('alpha/basics/sum-loop');
    expect(row).toBeTruthy();
    expect(near(row.due_at, day(1))).toBe(true);
    expect(item('alpha/basics/explain-loop')).toBeTruthy();
    expect(item('alpha/basics/words-idea')).toBeUndefined();
    expect(item('alpha/more/later-idea')).toBeUndefined();
    // Core code keeps its own re-code ladder.
    expect(database.getReviewItem(A('loops', 'sum'))).toBeTruthy();
  });

  it('leaves no check-once rows for mapped quizzes; unmapped ones and courses without ideas behave as before', () => {
    for (const id of [A('loops', 'q1'), A('loops', 'p1')]) expect(database.getReviewItem(id)).toBeUndefined();
    solve(A('loops', 'q2'), day(0));
    expect(database.getReviewItem(A('loops', 'q2'))).toBeUndefined();
    solve(A('loops', 'q3'), day(0));
    expect(database.getReviewItem(A('loops', 'q3'))).toBeTruthy();
    for (const id of ['beta/m/b/bcode', 'beta/m/b/bq', 'beta/m/b/bq2']) solve(id, day(0));
    expect(database.getReviewItem('beta/m/b/bq')).toBeTruthy();
    expect(database.getReviewItem('beta/m/b/bq2')).toBeTruthy();
  });

  it('rotates: two consecutive reviews serve different exercises, and a pattern idea’s second review is blank-editor code', () => {
    const first = dueIdea('alpha/basics/sum-loop', day(1.1));
    expect(first).toMatchObject({ mode: 'check', itemId: 'idea:alpha/basics/sum-loop', courseId: 'alpha', lessonId: 'loops' });
    expect(first.exerciseId).not.toBe(A('loops', 'sum'));
    expect(first.url).toContain('&review=1');
    const answered = learning.completeSubmission(ex(first.exerciseId), 'answer', pass, day(1.1));
    expect(answered.reviewRating).toBe(3);
    const row = item('alpha/basics/sum-loop');
    expect(row).toMatchObject({ reps: 1, serve_id: first.exerciseId, last_rating: 3 });
    expect(new Date(row.due_at).getTime()).toBeGreaterThan(day(3).getTime());
    const second = dueIdea('alpha/basics/sum-loop', new Date(new Date(row.due_at).getTime() + 0.1 * DAY));
    expect(second.exerciseId).not.toBe(first.exerciseId);
    expect(second.mode).toBe('recode');
    expect(ex(second.exerciseId).type).toBe('code');
    expect(typeof second.starter).toBe('string');
    expect(credits('alpha/basics/sum-loop').some((c) => c.source === 'review' && c.applied === 1)).toBe(true);
  });

  it('serves an all-written idea as a self-check card, rated Again/Good', () => {
    const card = dueIdea('alpha/basics/explain-loop', day(1.1));
    expect(card).toMatchObject({ mode: 'card', exerciseType: 'written', ideaId: 'alpha/basics/explain-loop' });
    expect(card.selfCheck.modelAnswer).toMatch(/running total/);
    // It is listed once: as a due review, not as a flashcard.
    expect(learning.cardsDue(day(1.1)).some((c) => c.itemId === 'idea:alpha/basics/explain-loop')).toBe(false);
    const rated = ideas.selfCheckIdea('alpha/basics/explain-loop', 'good', day(1.1));
    expect(rated.rating).toBe(3);
    expect(new Date(rated.nextReviewAt).getTime()).toBeGreaterThan(day(2).getTime());
    expect(credits('alpha/basics/explain-loop').at(-1)).toMatchObject({ source: 'self-check', verified: 0 });
  });

  it('retires a priority-3 idea after one pass at 21+ days; priority 1 needs two passes at 60+ days', () => {
    solve(A('words', 'w1'), day(0));
    expect(near(item('alpha/basics/words-idea').due_at, day(1))).toBe(true);
    const due = dueIdea('alpha/basics/words-idea', day(25));
    expect(due.exerciseId).not.toBe(A('words', 'w1'));
    learning.completeSubmission(ex(due.exerciseId), 'answer', pass, day(25));
    expect(item('alpha/basics/words-idea').retired_at).not.toBeNull();
    const { review, GOOD } = scheduler;
    const rules = (p) => ({ retention: { 1: 0.9, 2: 0.85, 3: 0.8 }[p], retire: { 1: { passes: 2, minIntervalDays: 60 }, 2: { passes: 2, minIntervalDays: 21 }, 3: { passes: 1, minIntervalDays: 21 } }[p] });
    const start = { stability: 40, difficulty: 5, reps: 3, lapses: 0, step: 0, longPasses: 0 };
    const at30 = review('idea', start, GOOD, 30, false, rules(1));
    expect(at30).toMatchObject({ retired: false, state: { longPasses: 0 } });
    const once = review('idea', start, GOOD, 61, false, rules(1));
    expect(once).toMatchObject({ retired: false, state: { longPasses: 1 } });
    expect(review('idea', once.state, GOOD, 61, false, rules(1)).retired).toBe(true);
    expect(review('idea', start, GOOD, 21, false, rules(3)).retired).toBe(true);
    // Retention by priority: a lower target means a longer interval from the same memory state.
    expect(review('idea', start, GOOD, 10, false, rules(3)).dueInDays).toBeGreaterThan(review('idea', start, GOOD, 10, false, rules(1)).dueInDays);
  });

  it('orders due idea items by overdue ratio × priority weight, leaving other items in place', () => {
    const rows = [
      { exercise_id: 'x/y/z/plain', due_at: iso(-5), last_review: null, created_at: iso(-6), interval_days: 1 },
      { exercise_id: 'idea:alpha/basics/words-idea', due_at: iso(-4), last_review: null, created_at: iso(-6), interval_days: 2 },
      { exercise_id: 'idea:alpha/basics/sum-loop', due_at: iso(-1), last_review: null, created_at: iso(-6), interval_days: 5 },
    ];
    // words-idea: 6/2 × 0.6 = 1.8; sum-loop: 6/5 × 1.5 = 1.8 → tie broken by due date; make sum-loop clearly ahead.
    rows[2].interval_days = 4; // 6/4 × 1.5 = 2.25
    expect(ideas.orderDue(rows, T0).map((r) => r.exercise_id)).toEqual(['x/y/z/plain', 'idea:alpha/basics/sum-loop', 'idea:alpha/basics/words-idea']);
  });
});

describe('credit from other contexts', () => {
  it('a later course’s retrieval item credits the idea (transferred) instead of getting its own check', () => {
    solve('beta/m/b/bret', day(1.2));
    expect(database.getReviewItem('beta/m/b/bret')).toBeUndefined();
    expect(credits('alpha/basics/sum-loop').at(-1)).toMatchObject({ source: 'exercise', ref: 'beta/m/b/bret', rating: 3, transfer: 1 });
  });

  it('a passed project step credits its key ideas and sets transferred', () => {
    const listeners = [];
    ideas.attachIdeaListeners(listeners);
    ideas.attachIdeaListeners(listeners);
    expect(listeners).toHaveLength(1);
    const before = item('alpha/basics/explain-loop');
    listeners[0]({ projectId: 'task-api', stepId: 'crud', keyIdeas: ['alpha/basics/explain-loop', 'nope/nope/nope'], at: day(30) });
    const credit = credits('alpha/basics/explain-loop').at(-1);
    expect(credit).toMatchObject({ source: 'project', ref: 'project:task-api/crud', transfer: 1, verified: 1, applied: 1 });
    // A spaced pass moves the idea's review clock (never sooner than it was).
    const after = item('alpha/basics/explain-loop');
    expect(after.last_review).toBe(day(30).toISOString());
    expect(after.due_at >= before.due_at).toBe(true);
    expect(ideas.ideaStates(day(30)).get('alpha/basics/explain-loop').transferred).toBe(true);
  });

  it('a ticked mock rubric item credits its idea (aliases resolve) and sets transferred; a regrade does not credit twice', () => {
    expect(mock.loadMocks(dirs.mocks).cases).toBe(1);
    const framework = JSON.parse(fs.readFileSync(path.join(dirs.mocks, 'framework.json'), 'utf8'));
    const plan = mockCore.planMock(framework, billing, { minutes: 45, seed: 0 });
    const { id } = mock.saveMockSession(billing, plan, { asked: [], phaseLog: [], notes: {}, diagram: null, followUps: [], redirect: null, elapsed: 600 }, day(31));
    expect(ideas.ideaStates(day(31)).get('alpha/basics/words-idea').transferred).toBe(false);
    mock.gradeMockSession(id, [midId], [], day(31));
    mock.gradeMockSession(id, [midId], [], day(31));
    const mockCredits = credits('alpha/basics/words-idea').filter((c) => c.source === 'mock');
    expect(mockCredits).toHaveLength(1);
    expect(mockCredits[0]).toMatchObject({ ref: 'mock:billing', transfer: 1, verified: 0 });
    expect(ideas.ideaStates(day(31)).get('alpha/basics/words-idea').transferred).toBe(true);
  });

  it('creditIdeas and scheduleIdeaDue (k4): a credit by id, and a failed checkpoint idea due tomorrow', () => {
    expect(ideas.creditIdeas(['gamma/m/old-alias'], { kind: 'checkpoint', ref: 'gamma/m/g/gq' }, day(2))).toBe(1);
    expect(credits('gamma/m/g-idea').at(-1)).toMatchObject({ source: 'checkpoint', ref: 'gamma/m/g/gq', transfer: 0 });
    expect(ideas.scheduleIdeaDue('gamma/m/g-idea', day(3), day(2))).toBe(true);
    expect(item('gamma/m/g-idea').due_at <= iso(3)).toBe(true);
    expect(ideas.scheduleIdeaDue('nope/nope/nope', day(3))).toBe(false);
  });
});

describe('states and views', () => {
  const D = (slug) => `delta/m/d/${slug}`;
  const state = (at) => ideas.ideaStates(at).get('delta/m/d-idea').state;
  it('walks the state table: new → learning → verified → slipping → verified → mastered (cleared at 30+ days) → slipping', () => {
    expect(state(day(0))).toBe('new');
    // Core passed with help: the item exists, nothing verifies the idea yet.
    for (const id of [D('dq1'), D('dq2')]) { database.recordHint(id, 1); solve(id, day(0)); }
    expect(item('delta/m/d-idea')).toBeTruthy();
    expect(state(day(0))).toBe('learning');
    solve(D('dq3'), day(0));
    expect(state(day(0))).toBe('verified');
    // Overdue by more than twice its interval.
    expect(state(day(3.6))).toBe('slipping');
    const first = dueIdea('delta/m/d-idea', day(3.6));
    learning.completeSubmission(ex(first.exerciseId), 'answer', pass, day(3.6), { context: 'review' });
    expect(state(day(3.7))).toBe('verified');
    const second = dueIdea('delta/m/d-idea', day(40));
    expect(second).toBeTruthy();
    learning.completeSubmission(ex(second.exerciseId), 'answer', pass, day(40), { context: 'review' });
    expect(state(day(40.1))).toBe('mastered');
    // A confident miss of a mapped item is Again for the idea.
    learning.completeSubmission(ex(D('dq3')), 'wrong', fail, day(41), { confidence: 'sure' });
    expect(state(day(41))).toBe('slipping');
    expect(item('delta/m/d-idea').last_rating).toBe(1);
  });

  it('ranks weakest key ideas first: verified ideas by first-try misses', () => {
    const weak = learning.weakSkills(5, day(42));
    expect(weak[0]).toMatchObject({ ideaId: 'delta/m/d-idea', id: 'delta/m', kind: 'module' });
    expect(weak.every((w) => !w.ideaId || ideas.getIdea(w.ideaId))).toBe(true);
    // int1: Today passes the idea id through, so the client finds the idea without matching its sentence.
    expect(path_.today(day(42)).weakest).toMatchObject({ id: 'delta/m', ideaId: 'delta/m/d-idea' });
  });

  it('serves the course view, the key skills page and the idea drill', () => {
    const view = ideas.keyIdeasForCourse('alpha', day(42));
    expect(view.modules.map((m) => m.id)).toEqual(['basics', 'more']);
    expect(view.modules[0].ideas[0]).toMatchObject({ id: 'alpha/basics/sum-loop', priority: 1, ownerUrl: '/lesson/alpha/basics/loops' });
    expect(view.modules[1].ideas[0].state).toBe('new');
    expect(ideas.keyIdeasForCourse('beta', day(42)).modules).toEqual([]);
    expect(ideas.keyIdeasForCourse('nope')).toBeNull();
    const skills = ideas.keySkills(day(42));
    expect(skills.tracks.flatMap((t) => t.courses.map((c) => c.id))).toEqual(['alpha', 'gamma', 'delta']);
    expect(skills.mustKeep.total).toBe(0); // no fixture course is on the CORE_PHASES lanes
    expect(skills.tracks[0].courses[0].checkpoint).toBeUndefined();
    const drill = path_.ideaDrill(['alpha/basics/sum-loop'], { count: 25 });
    expect(drill.items.length).toBe(drill.available);
    const pool = content.getIdeaIndex().poolOf('alpha/basics/sum-loop');
    for (const it of drill.items) { expect(pool).toContain(it.exercise.id); expect(it).toMatchObject({ reason: 'drill', ideaId: 'alpha/basics/sum-loop' }); }
    // Nothing unsolved and core.
    expect(drill.items.every((it) => it.exercise.tier !== 'core' || it.exercise.status === 'solved')).toBe(true);
    expect(learning.learningOverview(day(42)).weakSkills[0].ideaId).toBe('delta/m/d-idea');
    const learner = ideas.learnerFacts(day(42));
    expect(learner.completeLessons.has('alpha/basics/loops')).toBe(true);
    expect(learner.stability.get('alpha/basics/sum-loop')).toBeGreaterThan(0);
  });
});
