// k4: generated sets on the server: module checkpoints, course reviews and warm-ups (clock rules, runs scored from
// submissions with their origin, the daily session's one slot), the skill milestone and the checkpoint_runs export.
import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const DAY = 86400000;
const T0 = new Date();
const day = (n) => new Date(T0.getTime() + n * DAY);
const iso = (n) => day(n).toISOString();
const localDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'bootforge-generated-test-'));
const dirs = Object.fromEntries(['data', 'content', 'ideas', 'projects', 'mocks'].map((name) => [name, path.join(scratch, name)]));
for (const dir of Object.values(dirs)) fs.mkdirSync(dir, { recursive: true });

// ---- Fixture content ----
const base = (id, extra = {}) => ({ id, title: id.split('/').pop(), prompt: `Fixture item ${id}.`, difficulty: 2, xp: 10, hints: ['Think.'], explanation: 'Because.', ...extra });
const code = (id, tier) => base(id, { type: 'code', tier, language: 'js', starter: '', solution: `export const v = 1; // ${id}`, tests: [{ name: 'works', code: 'assert.ok(true);' }] });
const quiz = (id, tier) => base(id, { type: 'quiz', tier, options: ['a', 'b', 'c'], answerIndex: 0 });
const output = (id, tier) => base(id, { type: 'output', tier, code: 'console.log(1)', expected: '1' });
const written = (id, tier) => base(id, { type: 'written', tier, starter: '', rubric: [{ id: 'a', label: 'Explains it' }], solution: 'A model answer that explains the idea in a sentence or two.' });

const a = (mod, lesson, slug) => `alpha/${mod}/${lesson}/${slug}`;
const alpha = {
  id: 'alpha', order: 1, title: 'Alpha', description: 'Alpha fixture', modules: [
    { id: 'm1', title: 'First', lessons: [
      { id: 'l1', title: 'L1', explanation: 'One.', exercises: [
        code(a('m1', 'l1', 'c1'), 'core'), quiz(a('m1', 'l1', 'q1'), 'core'), output(a('m1', 'l1', 'o1'), 'core'),
        quiz(a('m1', 'l1', 'q1x'), 'extra'), output(a('m1', 'l1', 'o1x'), 'extra'), code(a('m1', 'l1', 'c1x'), 'extra'),
      ] },
      { id: 'l2', title: 'L2', explanation: 'Two.', exercises: [
        code(a('m1', 'l2', 'c2'), 'core'), quiz(a('m1', 'l2', 'q2'), 'core'),
        quiz(a('m1', 'l2', 'q2x'), 'extra'), output(a('m1', 'l2', 'o2x'), 'extra'), code(a('m1', 'l2', 'c2x'), 'extra'), written(a('m1', 'l2', 'w2'), 'extra'),
      ] },
    ] },
    { id: 'm2', title: 'Second', lessons: [
      { id: 'l3', title: 'L3', explanation: 'Three.', exercises: [
        code(a('m2', 'l3', 'c3'), 'core'), quiz(a('m2', 'l3', 'q3'), 'core'),
        quiz(a('m2', 'l3', 'q3x'), 'extra'), output(a('m2', 'l3', 'o3x'), 'extra'), code(a('m2', 'l3', 'c3x'), 'extra'),
      ] },
    ] },
  ],
};
const beta = {
  id: 'beta', order: 2, title: 'Beta', description: 'Starts after alpha', modules: [{ id: 'm', title: 'M', lessons: [{ id: 'b1', title: 'B1', explanation: 'B.', exercises: [
    code('beta/m/b1/bc', 'core'), quiz('beta/m/b1/bq', 'core'), quiz('beta/m/b1/bq2', 'extra'), output('beta/m/b1/bo', 'extra'),
  ] }] }],
};
const zeta = {
  id: 'zeta', order: 3, title: 'Zeta', description: 'No ideas file', modules: [{ id: 'm', title: 'M', lessons: [{ id: 'z1', title: 'Z1', explanation: 'Z.', exercises: [
    code('zeta/m/z1/zc', 'core'), quiz('zeta/m/z1/zq', 'core'), quiz('zeta/m/z1/zq2', 'extra'),
  ] }] }],
};
for (const course of [alpha, beta, zeta]) fs.writeFileSync(path.join(dirs.content, `${course.id}.json`), JSON.stringify(course));
fs.writeFileSync(path.join(scratch, 'meta.json'), JSON.stringify({ courses: {
  alpha: { outcomes: ['Do alpha things'] }, beta: { outcomes: ['Do beta things'], prerequisites: ['alpha'] }, zeta: { outcomes: ['Do zeta things'] },
} }));
fs.writeFileSync(path.join(scratch, 'archive.json'), JSON.stringify({ courses: {} }));

const idea = (id, extra) => ({ id, idea: `The idea ${id}.`, why: 'It matters at work.', laterCourses: [], ...extra });
fs.writeFileSync(path.join(dirs.ideas, 'alpha.json'), JSON.stringify({ course: 'alpha', modules: {
  m1: [
    // A lists the core quiz of a later lesson (l3): a checkpoint of m1 must never serve it while it is unsolved.
    idea('alpha/m1/a', { priority: 1, kind: 'pattern', lessons: ['alpha/m1/l1'], exercises: [a('m1', 'l1', 'c1'), a('m1', 'l1', 'c1x'), a('m1', 'l1', 'o1x'), a('m2', 'l3', 'q3')] }),
    idea('alpha/m1/b', { priority: 1, kind: 'concept', lessons: ['alpha/m1/l1'], exercises: [a('m1', 'l1', 'q1'), a('m1', 'l1', 'o1'), a('m1', 'l1', 'q1x')] }),
    idea('alpha/m1/c', { priority: 2, kind: 'concept', lessons: ['alpha/m1/l2'], exercises: [a('m1', 'l2', 'q2'), a('m1', 'l2', 'q2x'), a('m1', 'l2', 'o2x')] }),
    idea('alpha/m1/d', { priority: 2, kind: 'pattern', lessons: ['alpha/m1/l2'], exercises: [a('m1', 'l2', 'c2'), a('m1', 'l2', 'c2x'), a('m1', 'l2', 'w2')] }),
  ],
  m2: [
    idea('alpha/m2/e', { priority: 1, kind: 'concept', lessons: ['alpha/m2/l3'], exercises: [a('m2', 'l3', 'q3'), a('m2', 'l3', 'q3x'), a('m2', 'l3', 'o3x')] }),
    idea('alpha/m2/f', { priority: 2, kind: 'pattern', lessons: ['alpha/m2/l3'], exercises: [a('m2', 'l3', 'c3'), a('m2', 'l3', 'c3x')] }),
  ],
} }));
fs.writeFileSync(path.join(dirs.ideas, 'beta.json'), JSON.stringify({ course: 'beta', modules: {
  m: [idea('beta/m/g', { priority: 1, kind: 'concept', lessons: ['beta/m/b1'], exercises: ['beta/m/b1/bq', 'beta/m/b1/bq2', 'beta/m/b1/bo'] })],
} }));

let database, content, learning, ideas, path_, insights;
const saved = {};
const ENV = { BOOTFORGE_DATA: dirs.data, BOOTFORGE_CONTENT: dirs.content, BOOTFORGE_KEY_IDEAS: dirs.ideas, BOOTFORGE_PROJECTS: dirs.projects, BOOTFORGE_MOCKS: dirs.mocks,
  BOOTFORGE_META: path.join(scratch, 'meta.json'), BOOTFORGE_ARCHIVE: path.join(scratch, 'archive.json') };
beforeAll(async () => {
  for (const [key, value] of Object.entries(ENV)) { saved[key] = process.env[key]; process.env[key] = value; }
  database = await import('../server/db.ts');
  content = await import('../server/content.ts');
  learning = await import('../server/learning.ts');
  ideas = await import('../server/ideas.ts');
  path_ = await import('../server/path.ts');
  insights = await import('../server/insights.ts');
  content.loadContent();
}, 120000);
afterAll(() => {
  database?.db.close();
  for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  fs.rmSync(scratch, { recursive: true, force: true });
});

const TABLES = ['progress', 'submissions', 'review_items', 'review_log', 'idea_credits', 'checkpoint_runs', 'lesson_status', 'xp_events', 'remediation', 'learning_state', 'reviews'];
beforeEach(() => { for (const table of TABLES) database.db.exec(`DELETE FROM ${table}`); });

const ex = (id) => content.getExercise(id);
const PASS = { pass: true, xpAwarded: 0, results: [] };
const FAIL = { pass: false, xpAwarded: 0, results: [] };
/** What recordGrade does: the run options line, then completeSubmission. */
const grade = (id, pass, at, origin) => {
  const options = ideas.runGradeOptions(id, origin, pass, { probe: false, context: 'review', confidence: undefined });
  return learning.completeSubmission(ex(id), 'answer', pass ? PASS : FAIL, at, options);
};
const coreOf = (lessonPath) => {
  const [c, m, l] = lessonPath.split('/');
  return content.getCourses().find((x) => x.id === c).modules.find((x) => x.id === m).lessons.find((x) => x.id === l).exercises.filter((e) => e.tier === 'core').map((e) => e.id);
};
/** Solves the core of each lesson at `at` and back-dates the solves (solved_at) to `at`. */
const completeLessons = (lessons, at) => {
  for (const lp of lessons) for (const id of coreOf(lp)) {
    learning.completeSubmission(ex(id), 'answer', PASS, at, {});
    database.db.prepare('UPDATE progress SET solved_at = ? WHERE exercise_id = ?').run(at.toISOString(), id);
  }
};
const ALPHA = ['alpha/m1/l1', 'alpha/m1/l2', 'alpha/m2/l3'];
const pushIdeaItemsOut = (days) => database.db.prepare("UPDATE review_items SET due_at = ? WHERE exercise_id LIKE 'idea:%'").run(iso(days));
const solvedCore = () => new Set(database.db.prepare("SELECT exercise_id FROM progress WHERE status = 'solved'").all().map((r) => r.exercise_id));

describe('module checkpoint', () => {
  it('is locked until the module core lessons are complete, then holds 5 items and never an unsolved core item', () => {
    const locked = ideas.generatedSet('checkpoint', 'alpha', 'm1', day(0));
    expect(locked.available).toBe(false);
    expect(locked.reason).toMatch(/Finish the module/);
    expect(ideas.startRun('checkpoint', 'alpha', 'm1', day(0)).status).toBe(409);
    expect(ideas.generatedSet('checkpoint', 'alpha', 'nope', day(0))).toBeNull();
    expect(ideas.generatedSet('checkpoint', 'zeta', 'm', day(0))).toMatchObject({ available: false, reason: 'This module has no key ideas yet.' });

    completeLessons(['alpha/m1/l1', 'alpha/m1/l2'], day(0));
    const set = ideas.generatedSet('checkpoint', 'alpha', 'm1', day(0));
    expect(set.available).toBe(true);
    expect(set.items).toHaveLength(5);
    expect(new Set(set.items.map((i) => i.exerciseId)).size).toBe(5);
    const solved = solvedCore();
    for (const item of set.items) {
      expect(item.exerciseId).not.toBe(a('m2', 'l3', 'q3'));
      if (ex(item.exerciseId).tier === 'core') expect(solved.has(item.exerciseId)).toBe(true);
    }
    expect(set.items.some((i) => i.mode === 'recode')).toBe(true);
    // A key-skills view shows it open.
    const mod = ideas.keySkills(day(0)).tracks.flatMap((t) => t.courses).find((c) => c.id === 'alpha').modules.find((m) => m.id === 'm1');
    expect(mod.checkpoint).toEqual({ state: 'open' });
  });

  it('serves recode items with a blank-editor starter (int1), never stored with the run', async () => {
    const routes = await import('../server/learning-routes.ts');
    completeLessons(['alpha/m1/l1', 'alpha/m1/l2'], day(0));
    const set = routes.withRecodeStarters(ideas.generatedSet('checkpoint', 'alpha', 'm1', day(0)));
    const recodes = set.items.filter((i) => i.mode === 'recode');
    expect(recodes.length).toBeGreaterThan(0);
    for (const item of recodes) expect(item.starter).toBe(learning.recodeStarter(ex(item.exerciseId)));
    for (const item of set.items.filter((i) => i.mode !== 'recode')) expect(item).not.toHaveProperty('starter');
    const started = ideas.startRun('checkpoint', 'alpha', 'm1', day(0));
    expect(started.status).toBe(200);
    const stored = database.db.prepare('SELECT items FROM checkpoint_runs WHERE id = ?').get(started.body.runId).items;
    expect(stored).not.toContain('"starter"');
    expect(routes.withRecodeStarters(undefined)).toBeUndefined();
  });

  it('passes at 4 of 5 unassisted, fails at 3 of 5 and makes the two missed ideas due tomorrow', () => {
    completeLessons(['alpha/m1/l1', 'alpha/m1/l2'], day(0));
    // Pass: 4 of 5.
    const first = ideas.startRun('checkpoint', 'alpha', 'm1', day(0));
    expect(first.status).toBe(200);
    const runId = first.body.runId;
    // Resuming the same day returns the same run.
    expect(ideas.startRun('checkpoint', 'alpha', 'm1', day(0)).body.runId).toBe(runId);
    expect(ideas.generatedSet('checkpoint', 'alpha', 'm1', day(0)).openRunId).toBe(runId);
    const items = first.body.set.items;
    items.forEach((item, i) => grade(item.exerciseId, i !== 0, day(0), `run:${runId}`));
    expect(database.db.prepare('SELECT COUNT(*) AS n FROM submissions WHERE origin = ?').get(`run:${runId}`).n).toBe(5);
    const passed = ideas.finishRun(runId, day(0));
    expect(passed).toMatchObject({ passed: true, score: 4, total: 5 });
    expect(passed.revisit.map((r) => r.ideaId)).toEqual([items[0].ideaId]);
    expect(passed.revisit[0].ownerUrl).toMatch(/^\/lesson\/alpha\/m1\//);
    // Finishing twice changes nothing.
    expect(ideas.finishRun(runId, day(0))).toEqual(passed);
    // A finished run no longer takes grades.
    grade(items[1].exerciseId, true, day(0), `run:${runId}`);
    expect(database.db.prepare('SELECT origin FROM submissions ORDER BY id DESC LIMIT 1').get().origin).toBeNull();

    // Fail: 3 of 5; the two missed items have distinct ideas that no passed item shares.
    pushIdeaItemsOut(30);
    const second = ideas.startRun('checkpoint', 'alpha', 'm1', day(0)).body;
    expect(second.runId).not.toBe(runId);
    const counts = new Map();
    for (const item of second.set.items) counts.set(item.ideaId, (counts.get(item.ideaId) ?? 0) + 1);
    const missIdeas = [...counts].filter(([, n]) => n === 1).map(([id]) => id).slice(0, 2);
    expect(missIdeas).toHaveLength(2);
    for (const item of second.set.items) grade(item.exerciseId, !missIdeas.includes(item.ideaId), day(0), `run:${second.runId}`);
    const failed = ideas.finishRun(second.runId, day(0));
    expect(failed).toMatchObject({ passed: false, score: 3, total: 5 });
    expect(failed.revisit.map((r) => r.ideaId).sort()).toEqual([...missIdeas].sort());
    const tomorrow = localDay(day(1));
    for (const id of missIdeas) expect(localDay(new Date(database.getReviewItem(`idea:${id}`).due_at))).toBe(tomorrow);
    for (const id of [...counts.keys()].filter((id) => !missIdeas.includes(id))) expect(localDay(new Date(database.getReviewItem(`idea:${id}`).due_at))).toBe(localDay(day(30)));
    // A passed checkpoint stays passed in the key-skills view.
    const mod = ideas.keySkills(day(0)).tracks.flatMap((t) => t.courses).find((c) => c.id === 'alpha').modules.find((m) => m.id === 'm1');
    expect(mod.checkpoint).toEqual({ state: 'passed', score: 0.8 });
  });

  it('does not count an assisted pass, and ignores an origin that is not an open run', () => {
    completeLessons(['alpha/m1/l1', 'alpha/m1/l2'], day(0));
    const { runId, set } = ideas.startRun('checkpoint', 'alpha', 'm1', day(0)).body;
    // Help (a hint) before the first item makes its pass assisted.
    // (Help newer than the item's last pass: the lesson solve happened a moment ago in real time.)
    database.recordHint(set.items[0].exerciseId, 1, new Date(Date.now() + 1000));
    set.items.forEach((item, i) => grade(item.exerciseId, i !== 1, day(0), `run:${runId}`));
    expect(database.db.prepare('SELECT assisted FROM submissions WHERE origin = ? AND exercise_id = ?').get(`run:${runId}`, set.items[0].exerciseId).assisted).toBe(1);
    expect(ideas.finishRun(runId, day(0))).toMatchObject({ passed: false, score: 3, total: 5 });
    expect(ideas.keySkills(day(0)).tracks.flatMap((t) => t.courses).find((c) => c.id === 'alpha').modules.find((m) => m.id === 'm1').checkpoint).toEqual({ state: 'failed', score: 0.6 });
    for (const origin of ['run:999', 'nonsense', `run:${runId}`]) {
      grade(set.items[2].exerciseId, true, day(0), origin);
      expect(database.db.prepare('SELECT origin FROM submissions ORDER BY id DESC LIMIT 1').get().origin).toBeNull();
    }
    // An open run, but an exercise that is not one of its items.
    const other = ideas.startRun('checkpoint', 'alpha', 'm1', day(0)).body;
    const stranger = ['q1x', 'o1x', 'c1x', 'q1', 'o1'].map((slug) => a('m1', 'l1', slug)).concat(['q2x', 'o2x', 'c2x', 'q2'].map((slug) => a('m1', 'l2', slug))).find((id) => !other.set.items.some((i) => i.exerciseId === id));
    grade(stranger, true, day(0), `run:${other.runId}`);
    expect(database.db.prepare('SELECT origin FROM submissions ORDER BY id DESC LIMIT 1').get().origin).toBeNull();
  });
});

describe('the daily session slot', () => {
  it('offers a checkpoint the day after module completion, not the same day, and never two sets in a day', () => {
    completeLessons(['alpha/m2/l3'], day(-2));
    completeLessons(['alpha/m1/l1', 'alpha/m1/l2'], day(0));
    // Beta (next on the path) had its warm-up already, so the warm-up is not offered again.
    database.db.prepare("INSERT INTO checkpoint_runs (kind, course_id, module_id, started_at, finished_at, passed, score, items) VALUES ('warmup', 'beta', NULL, ?, ?, 1, 4, '[]')").run(iso(-5), iso(-5));
    // m2 is due already (completed two days ago); m1 only from tomorrow.
    const today = path_.dailySession(day(0));
    expect(today.generated).toMatchObject({ kind: 'checkpoint', courseId: 'alpha', moduleId: 'm2', url: '/practice?mode=checkpoint&course=alpha&module=m2' });
    expect(today.generated.minutes).toBeGreaterThan(0);
    expect(today.minutes).toBeGreaterThanOrEqual(today.generated.minutes);
    // Today's plan line.
    expect(path_.today(day(0)).generated).toMatchObject({ kind: 'checkpoint', moduleId: 'm2', done: false });
    // Run and finish it today: no second set today, though m1 is due tomorrow... and m2 is still offered? No: one per day.
    const { runId, set } = ideas.startRun('checkpoint', 'alpha', 'm2', day(0)).body;
    // While it is open the session keeps offering that run.
    expect(path_.dailySession(day(0)).generated).toMatchObject({ moduleId: 'm2' });
    for (const item of set.items) grade(item.exerciseId, true, day(0), `run:${runId}`);
    expect(ideas.finishRun(runId, day(0)).passed).toBe(true);
    expect(path_.dailySession(day(0)).generated).toBeUndefined();
    expect(path_.today(day(0)).generated).toMatchObject({ moduleId: 'm2', done: true });
    // m1 the next day (one local day after completion), not on its completion day.
    const next = path_.dailySession(day(1));
    expect(next.generated).toMatchObject({ kind: 'checkpoint', moduleId: 'm1' });
  });

  it('does not offer a checkpoint on the completion day', () => {
    completeLessons(['alpha/m1/l1', 'alpha/m1/l2'], day(0));
    expect(path_.dailySession(day(0)).generated).toBeUndefined();
    expect(ideas.generatedOffer(day(1))).toMatchObject({ kind: 'checkpoint', moduleId: 'm1' });
  });

  it('shrinks the lesson slice to fit the set, keeping at least one step', () => {
    database.setProfile?.({ goal: 'ground-up', level: 'new', minutes: 10 });
    completeLessons(['alpha/m1/l1', 'alpha/m1/l2', 'alpha/m2/l3'], day(-3));
    const session = path_.dailySession(day(0));
    expect(session.generated).toBeTruthy();
    expect(session.lesson?.courseId).toBe('beta');
    expect(session.items.filter((item) => item.reason === 'lesson').length).toBeGreaterThanOrEqual(1);
    database.clearProfile?.();
  });
});

describe('course review', () => {
  it('is due 3 days after the last core lesson; a failed one can be retaken after 7 days', () => {
    expect(ideas.generatedSet('course-review', 'zeta', undefined, day(0))).toMatchObject({ available: false, reason: 'This course has no key ideas yet.' });
    completeLessons(ALPHA, day(0));
    const early = ideas.generatedSet('course-review', 'alpha', undefined, day(2));
    expect(early.available).toBe(false);
    expect(early.reason).toMatch(/^Your course review opens on .+: 3 days after your last lesson\.$/);
    expect(ideas.reviewState('alpha', day(2))).toEqual({ state: 'locked' });
    const due = ideas.generatedSet('course-review', 'alpha', undefined, day(3));
    expect(due.available).toBe(true);
    expect(due.items.length).toBeGreaterThanOrEqual(5);
    expect(due.items.filter((i) => i.mode === 'self-check')).toHaveLength(1);
    expect(ideas.reviewState('alpha', day(3))).toEqual({ state: 'open' });
    // Fail it on day 3 (nothing answered).
    const run = ideas.startRun('course-review', 'alpha', undefined, day(3)).body;
    expect(ideas.finishRun(run.runId, day(3))).toMatchObject({ passed: false, score: 0 });
    expect(ideas.reviewState('alpha', day(4))).toEqual({ state: 'failed' });
    const wait = ideas.generatedSet('course-review', 'alpha', undefined, day(9));
    expect(wait.available).toBe(false);
    expect(wait.reason).toMatch(/^You can retake this review on .+, 7 days after the last try\.$/);
    expect(ideas.generatedSet('course-review', 'alpha', undefined, day(10)).available).toBe(true);
    expect(ideas.startRun('course-review', 'alpha', undefined, day(9)).status).toBe(409);
  });

  it('counts its explain-back by the self-grade', () => {
    completeLessons(ALPHA, day(-5));
    const { runId, set } = ideas.startRun('course-review', 'alpha', undefined, day(0)).body;
    for (const item of set.items) grade(item.exerciseId, true, day(0), `run:${runId}`);
    const out = ideas.finishRun(runId, day(0));
    expect(out).toMatchObject({ passed: true, score: set.items.length, total: set.items.length });
    expect(ideas.courseReviewPassed('alpha')).toBe(true);
  });
});

describe('warm-up', () => {
  it('is offered when the learner starts a course and grades a wrong answer as a pretest', () => {
    completeLessons(ALPHA, day(-10));
    // Every checkpoint and the review passed already, so only the warm-up is left to offer.
    for (const [kind, mod] of [['checkpoint', 'm1'], ['checkpoint', 'm2'], ['course-review', null]])
      database.db.prepare("INSERT INTO checkpoint_runs (kind, course_id, module_id, started_at, finished_at, passed, score, items) VALUES (?, 'alpha', ?, ?, ?, 1, 5, '[]')").run(kind, mod, iso(-5), iso(-5));
    const offer = path_.dailySession(day(0)).generated;
    expect(offer).toMatchObject({ kind: 'warmup', courseId: 'beta', url: '/practice?mode=warmup&course=beta' });
    expect(offer.title).toBe('Retrieve from course 1');
    const { runId, set } = ideas.startRun('warmup', 'beta', undefined, day(0)).body;
    expect(set.items.length).toBeGreaterThan(0);
    expect(set.items.length).toBeLessThanOrEqual(4);
    pushIdeaItemsOut(30);
    const before = database.db.prepare("SELECT exercise_id, due_at FROM review_items ORDER BY exercise_id").all();
    const wrong = set.items[0];
    grade(wrong.exerciseId, false, day(0), `run:${runId}`);
    const sub = database.db.prepare('SELECT origin, context FROM submissions ORDER BY id DESC LIMIT 1').get();
    expect(sub).toEqual({ origin: `run:${runId}`, context: 'check' });
    const out = ideas.finishRun(runId, day(0));
    expect(out.passed).toBe(false);
    expect(out.revisit.map((r) => r.ideaId)).toContain(wrong.ideaId);
    // Nothing was scheduled: the same review items, the same due dates.
    expect(database.db.prepare("SELECT exercise_id, due_at FROM review_items ORDER BY exercise_id").all()).toEqual(before);
    // Offered once per course.
    expect(ideas.generatedOffer(day(1), { startingCourse: 'beta' })?.kind).not.toBe('warmup');
  });

  it("is skipped when every source idea is mastered: \"You're set\"", () => {
    completeLessons(ALPHA, day(-60));
    for (const id of ['alpha/m1/a', 'alpha/m1/b', 'alpha/m1/c', 'alpha/m1/d', 'alpha/m2/e', 'alpha/m2/f']) {
      database.db.prepare("INSERT INTO idea_credits (idea_id, at, source, ref, rating, verified, transfer, applied, interval_days) VALUES (?, ?, 'review', 'x', 3, 1, 0, 1, 31)").run(id, iso(-1));
      database.db.prepare('UPDATE review_items SET due_at = ?, last_rating = 3, interval_days = 40 WHERE exercise_id = ?').run(iso(30), `idea:${id}`);
    }
    const set = ideas.generatedSet('warmup', 'beta', undefined, day(0));
    expect(set.available).toBe(false);
    expect(set.reason).toBe("You're set: 6/6 ideas from course 1 are mastered.");
    expect(ideas.generatedOffer(day(0), { startingCourse: 'beta' })?.kind).not.toBe('warmup');
  });
});

describe('skill milestone', () => {
  const skill = (id) => insights.achievements().find((b) => b.id === `skill-${id}`);
  it('needs core mastered, the course review passed and an idea cleared at 28+ days', () => {
    completeLessons(ALPHA, day(-40));
    expect(skill('alpha').earned).toBe(false);
    database.db.prepare("INSERT INTO checkpoint_runs (kind, course_id, module_id, started_at, finished_at, passed, score, items) VALUES ('course-review', 'alpha', NULL, ?, ?, 1, 8, '[]')").run(iso(-30), iso(-30));
    expect(skill('alpha').earned).toBe(false);
    database.db.prepare("INSERT INTO idea_credits (idea_id, at, source, ref, rating, verified, transfer, applied, interval_days) VALUES ('alpha/m1/b', ?, 'review', 'x', 3, 1, 0, 1, 27.5)").run(iso(-1));
    expect(skill('alpha').earned).toBe(false);
    database.db.prepare("INSERT INTO idea_credits (idea_id, at, source, ref, rating, verified, transfer, applied, interval_days) VALUES ('alpha/m1/b', ?, 'review', 'x', 3, 1, 0, 1, 28.2)").run(iso(0));
    expect(skill('alpha')).toMatchObject({ earned: true, goal: 3 + 2 });
  });

  it('keeps the old rule for a course without an ideas file', () => {
    completeLessons(['zeta/m/z1'], day(-40));
    expect(skill('zeta').earned).toBe(false);
    database.db.prepare("INSERT INTO review_log (skill_id, exercise_id, cleared_at, rating, mode, age_days) VALUES ('zeta/m/z1/zc', 'zeta/m/z1/zc', ?, 3, 'recode', 30)").run(iso(0));
    expect(skill('zeta')).toMatchObject({ earned: true, goal: 1 + 1 });
  });
});

describe('export and import', () => {
  it('round-trips checkpoint_runs and submission origins; an older export empties the runs', () => {
    completeLessons(['alpha/m1/l1', 'alpha/m1/l2'], day(0));
    const { runId, set } = ideas.startRun('checkpoint', 'alpha', 'm1', day(0)).body;
    for (const item of set.items) grade(item.exerciseId, true, day(0), `run:${runId}`);
    ideas.finishRun(runId, day(0));
    const doc = database.exportData();
    expect(doc.tables.checkpoint_runs).toHaveLength(1);
    const rows = database.db.prepare('SELECT * FROM checkpoint_runs').all();
    database.db.exec('DELETE FROM checkpoint_runs');
    database.importData(JSON.parse(JSON.stringify(doc)));
    expect(database.db.prepare('SELECT * FROM checkpoint_runs').all()).toEqual(rows);
    expect(database.db.prepare('SELECT COUNT(*) AS n FROM submissions WHERE origin = ?').get(`run:${runId}`).n).toBe(5);
    expect(ideas.checkpointState('alpha', 'm1').state).toBe('passed');
    const older = JSON.parse(JSON.stringify(doc));
    delete older.tables.checkpoint_runs;
    database.importData(older);
    expect(database.db.prepare('SELECT COUNT(*) AS n FROM checkpoint_runs').get().n).toBe(0);
  });
});
