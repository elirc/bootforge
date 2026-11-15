import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import { spawn } from 'node:child_process';

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'bootforge-learning-test-'));
const build = path.join(scratch, 'content');
fs.mkdirSync(build);
const ex = (slug, extra = {}) => ({
  id: `test/core/first/${slug}`, type: 'code', title: slug, prompt: `Implement ${slug} with its distinct edge cases.`,
  difficulty: 2, xp: 10, hints: ['Check the input shape.'], explanation: 'A deliberately private explanation with answer details.',
  language: 'js', starter: '', solution: `export const ${slug} = 1;`, tests: [{ name: 'works', code: 'assert.ok(mod);' }], ...extra,
});
const original = ex('original');
const variant = ex('variant', { reviewOf: original.id });
const fallback = ex('fallback', { skills: ['test/core', 'immutability'] });
const written = ex('written', { type: 'written', format: 'incident', skills: ['operations'], starter: 'Investigate the failure.', rubric: [{ id: 'cause', label: 'Explain the root cause' }, { id: 'recovery', label: 'Describe recovery and verification' }], solution: 'A detailed model incident report.' });
const prediction = ex('prediction', { type: 'output', code: 'console.log(2 + 2);', expected: '4' });
const fixture = {
  id: 'test', order: 1, title: 'Test Course', description: 'A test fixture', modules: [{ id: 'core', title: 'Core', lessons: [
    { id: 'first', title: 'First lesson', explanation: 'Learn about transaction recovery.', exercises: [original, variant, fallback, written, prediction] },
    { id: 'second', title: 'Second lesson', explanation: 'Learn about a later topic.', exercises: [ex('legacy', { id: 'test/core/second/legacy' })] },
  ] }],
};
fs.writeFileSync(path.join(build, 'test.json'), JSON.stringify(fixture));
// A later course sharing the `immutability` concept, to exercise cross-course review interleaving.
const laterEx = (slug) => ({ ...ex(slug), id: `later/state/updates/${slug}`, skills: ['later/state', 'immutability'], prompt: `Update state immutably: ${slug}.` });
const laterA = laterEx('spread-update');
const laterB = laterEx('array-update');
fs.writeFileSync(path.join(build, 'later.json'), JSON.stringify({
  id: 'later', order: 2, title: 'Later Course', description: 'A later fixture', modules: [{ id: 'state', title: 'State', lessons: [
    { id: 'updates', title: 'Updates', explanation: 'Immutable updates.', exercises: [laterA, laterB] },
  ] }],
}));
// Wave 15 "honest mastery": closed-answer formats, flashcards and Mid/Senior rubrics, in a course of their own.
const honestEx = (slug, extra) => ({ ...ex(slug), id: `honest/basics/rules/${slug}`, skills: ['honest/basics'], ...(extra?.type ? { solution: undefined, tests: undefined, starter: undefined, language: undefined } : {}), ...extra });
const honestQuiz = honestEx('pick-one', { type: 'quiz', options: ['a', 'b', 'c', 'd'], answerIndex: 0 });
const honestFill = honestEx('fill-one', { type: 'fill', template: 'const ___ = 1;', blanks: [['x']], mode: 'code' });
const honestCard = honestEx('recall-one', { type: 'flashcard', back: 'The answer.' });
const honestCode = honestEx('write-one');
const leveled = honestEx('leveled', { type: 'written', starter: '', rubric: [
  { id: 'm1', label: 'Mid bar: names the bottleneck' }, { id: 'm2', label: 'Mid bar: gives a number' },
  { id: 's1', label: 'Senior bar: says when the design stops working' },
], solution: 'A model answer.' });
fs.writeFileSync(path.join(build, 'honest.json'), JSON.stringify({
  id: 'honest', order: 3, title: 'Honest Course', description: 'Mastery rules fixture', modules: [{ id: 'basics', title: 'Basics', lessons: [
    { id: 'rules', title: 'Rules', explanation: 'Grading rules.', exercises: [honestQuiz, honestFill, honestCard, honestCode, leveled] },
  ] }],
}));
const oldDb = new DatabaseSync(path.join(scratch, 'progress.db'));
oldDb.exec(`CREATE TABLE progress (exercise_id TEXT PRIMARY KEY, status TEXT NOT NULL DEFAULT 'attempted', attempts INTEGER NOT NULL DEFAULT 0, solved_at TEXT);
  INSERT INTO progress VALUES ('test/core/second/legacy', 'solved', 7, '2026-01-01T00:00:00.000Z');
  INSERT INTO progress VALUES ('historically-revealed', 'revealed', 2, NULL);`);
oldDb.close();

let database, content, learning, insights;
const originalDataEnv = process.env.BOOTFORGE_DATA;
const originalContentEnv = process.env.BOOTFORGE_CONTENT;
beforeAll(async () => {
  process.env.BOOTFORGE_DATA = scratch;
  process.env.BOOTFORGE_CONTENT = build;
  database = await import('../server/db.ts');
  content = await import('../server/content.ts');
  learning = await import('../server/learning.ts');
  insights = await import('../server/insights.ts');
  content.loadContent();
  // Transforming and loading the server modules can take well over vitest's
  // default 10s hook timeout on Windows, especially under concurrent load.
}, 120000);

afterAll(() => {
  database?.db.close();
  if (originalDataEnv === undefined) delete process.env.BOOTFORGE_DATA;
  else process.env.BOOTFORGE_DATA = originalDataEnv;
  if (originalContentEnv === undefined) delete process.env.BOOTFORGE_CONTENT;
  else process.env.BOOTFORGE_CONTENT = originalContentEnv;
  fs.rmSync(scratch, { recursive: true, force: true });
});

describe('durable learning progress', () => {
  beforeEach(() => {
    database.db.exec(`DELETE FROM progress WHERE exercise_id NOT IN ('test/core/second/legacy', 'historically-revealed');
      DELETE FROM submissions; DELETE FROM reviews; DELETE FROM xp_events; DELETE FROM bookmarks;
      DELETE FROM learning_state; DELETE FROM project_evidence; DELETE FROM review_log;`);
  });

  it('migrates old progress conservatively and preserves assistance and attempt counts', () => {
    expect(database.exerciseState('test/core/second/legacy')).toMatchObject({ attempts: 7, mastery: 'legacy', submissions: [] });
    expect(database.exerciseState('historically-revealed')).toMatchObject({ attempts: 2, revealed: true, mastery: null });
    expect(learning.learningOverview().skills.find((skill) => skill.id === 'test/core')).toMatchObject({ legacy: 1, independent: 0 });
  });

  it('keeps failing inputs, outputs, submitted code, and every attempt', () => {
    const result = { pass: false, xpAwarded: 0, stdout: 'debug output', results: [{ name: 'input rejected', pass: false, input: '[null]', expected: '400', actual: '500', operator: 'strictEqual' }] };
    const saved = learning.completeSubmission(original, 'export const answer = 500;', result);
    const state = database.exerciseState(original.id);
    expect(state.attempts).toBe(1);
    expect(state.mastery).toBeNull();
    expect(state.submissions[0]).toMatchObject({ id: saved.submissionId, answer: 'export const answer = 500;', pass: false, assisted: false, result });
  });

  it('allows completion after reveal while withholding XP and labeling assistance', () => {
    database.recordReveal(original.id);
    const saved = learning.completeSubmission(original, original.solution, { pass: true, xpAwarded: 0, results: [] });
    expect(saved).toMatchObject({ pass: true, xpAwarded: 0, mastery: 'assisted' });
    expect(database.allProgress().find((row) => row.exercise_id === original.id).status).toBe('solved');
  });

  it('preserves earned independent mastery when a later attempt uses hints', () => {
    const first = learning.completeSubmission(original, original.solution, { pass: true, xpAwarded: 0, results: [] });
    expect(first).toMatchObject({ xpAwarded: 10, mastery: 'independent' });
    database.recordHint(original.id, 1);
    database.recordHint(original.id, 1);
    const later = learning.completeSubmission(original, original.solution, { pass: true, xpAwarded: 0, results: [] });
    expect(later).toMatchObject({ xpAwarded: 0, mastery: 'independent' });
    expect(database.exerciseState(original.id)).toMatchObject({ attempts: 2, hintsUsed: 1 });
    expect(database.exerciseState(original.id).submissions[0].assisted).toBe(true);
  });

  it('schedules a different prompt and only advances on the selected review submission', () => {
    const now = new Date('2026-10-01T00:00:00.000Z');
    learning.scheduleReview(original, false, false, now);
    expect(learning.learningOverview(now).reviews).toHaveLength(0);
    const due = learning.learningOverview(new Date('2026-10-02T00:00:01.000Z')).reviews;
    expect(due[0]).toMatchObject({ exerciseId: variant.id, sourceExerciseId: original.id });
    learning.scheduleReview(original, true, false, now);
    expect(database.allReviews()[0].exercise_id).toBe(variant.id);
    learning.scheduleReview(variant, false, false, new Date('2026-10-02T00:00:00.000Z'));
    expect(database.allReviews()[0]).toMatchObject({ exercise_id: variant.id, due_at: '2026-10-03T00:00:00.000Z' });
    learning.scheduleReview(variant, true, false, new Date('2026-10-03T00:00:00.000Z'));
    expect(database.allReviews()[0].exercise_id).not.toBe(variant.id);
    // Cleared at the 1-day interval: the next rung of the ladder is 2 days (wave C; it used to be 3).
    expect(database.allReviews()[0].due_at).toBe('2026-10-05T00:00:00.000Z');
    expect(learning.deferReview('test/core/first', new Date('2026-10-08T00:00:00.000Z'))).toBe(true);
    expect(database.allReviews()[0].due_at).toBe('2026-10-09T00:00:00.000Z');
  });

  it('keeps project demonstrations explicitly self-reported and separate from exercise mastery', () => {
    database.addProjectEvidence('operations', 'Recovery drill', './evidence/restore.md', 'Restored a backup and verified record counts.');
    const skill = learning.learningOverview().skills.find((item) => item.id === 'operations');
    expect(skill).toMatchObject({ independent: 0, assisted: 0 });
    expect(skill.projectEvidence[0]).toMatchObject({ selfReported: true, artifact: './evidence/restore.md' });
  });

  it('requires written reasoning and rubric review without claiming automatic independent mastery', () => {
    expect(learning.gradeWritten(written, 'Done', ['cause', 'recovery']).pass).toBe(false);
    const answer = 'The deployment changed a database column before readers were compatible. Restore compatibility, replay the failed jobs, and verify counts and logs.';
    expect(learning.gradeWritten(written, answer, ['cause']).pass).toBe(false);
    const result = learning.completeSubmission(written, answer, learning.gradeWritten(written, answer, ['cause', 'recovery']));
    expect(result).toMatchObject({ pass: true, mastery: 'assisted', selfAssessed: true });
  });

  it('does not count the pre-filled starter template as written reasoning', async () => {
    const { ownWrittenChars } = await import('../shared/written.ts');
    const starter = '## Root cause\n\n## Recovery\n\n## Verification\n';
    const templated = { ...written, starter };
    const criteria = ['cause', 'recovery'];
    const twenty = 'The cache was stale.';
    const eighty = 'A migration renamed the column first; restore it, replay the jobs, compare counts.';
    expect(twenty).toHaveLength(20);
    expect(eighty.length).toBeGreaterThanOrEqual(80);
    // The heading text is removed and (wave 16) whitespace between sentences no longer counts, so the bare template is 0.
    expect(ownWrittenChars(starter, starter)).toBe(0);
    expect(ownWrittenChars('## Root cause', starter)).toBe(0);
    expect(ownWrittenChars(`  ${twenty}  `, '')).toBe(20);
    expect(learning.gradeWritten(templated, starter, criteria).pass).toBe(false);
    expect(learning.gradeWritten(templated, `${starter}${twenty}`, criteria).pass).toBe(false);
    expect(learning.gradeWritten(templated, starter.replace('## Recovery\n', `## Recovery\n${twenty}\n`), criteria).pass).toBe(false);
    expect(learning.gradeWritten(templated, `${starter}${eighty}`, criteria).pass).toBe(true);
    expect(learning.gradeWritten(templated, eighty, criteria).pass).toBe(true);
    expect(learning.gradeWritten(templated, eighty.slice(0, 79), criteria).pass).toBe(false);
  });

  it('caps weak-skill scores, lists one skill per set of misses, and decays after an independent pass', () => {
    const base = new Date('2026-10-01T00:00:00.000Z').getTime();
    const at = (i) => new Date(base + i * 60000);
    const failures = [0, 1, 2].map((i) => learning.completeSubmission(fallback, 'wrong', { pass: false, xpAwarded: 0, results: [] }, at(i)));
    learning.tagMissReason(failures[0].submissionId, 'concept');
    // The test/core module and the immutability concept see exactly the same three misses: list one, the concept.
    let weak = learning.weakSkills();
    expect(weak).toHaveLength(1);
    expect(weak[0]).toMatchObject({ id: 'immutability', kind: 'concept', attempts: 3, failed: 3, conceptGaps: 1, score: 1 });
    // A later independent pass halves the weight of the misses it resolved.
    learning.completeSubmission(fallback, fallback.solution, { pass: true, xpAwarded: 0, results: [] }, at(3));
    weak = learning.weakSkills();
    expect(weak).toHaveLength(1);
    expect(weak[0]).toMatchObject({ id: 'immutability', attempts: 4, failed: 3, score: 0.38 });
    // Misses on a module-only exercise make the module a distinct weakness again.
    for (const i of [4, 5, 6]) learning.completeSubmission(original, 'wrong', { pass: false, xpAwarded: 0, results: [] }, at(i));
    weak = learning.weakSkills();
    expect(weak.map((skill) => skill.id)).toEqual(['test/core', 'immutability']);
    expect(weak.every((skill) => skill.score <= 1)).toBe(true);
    expect(weak[0]).toMatchObject({ attempts: 7, failed: 6, score: 0.64 });
  });

  it('persists resume and bookmarks, provides neighboring lessons, and searches public material only', () => {
    const location = content.lessonLocation('test', 'core', 'first', variant.id);
    database.saveResume(location);
    database.setBookmark(content.lessonLocation('test', 'core', 'first'), true);
    database.setBookmark(content.lessonLocation('test', 'core', 'first'), true);
    expect(learning.learningOverview().resume.url).toContain(encodeURIComponent(variant.id));
    expect(learning.learningOverview().bookmarks).toHaveLength(1);
    expect(content.lessonNeighbors('test', 'core', 'first')).toMatchObject({ previousLesson: null, nextLesson: { lessonId: 'second' } });
    expect(content.searchContent('transaction recovery')[0]).toMatchObject({ kind: 'lesson', title: 'First lesson' });
    expect(content.searchContent('deliberately private')).toHaveLength(0);
    for (const exercise of [original, written]) {
      expect(content.toPublic(exercise)).not.toHaveProperty('solution');
      expect(content.toPublic(exercise)).not.toHaveProperty('explanation');
    }
    database.setBookmark(content.lessonLocation('test', 'core', 'first'), false);
    expect(learning.learningOverview().bookmarks).toHaveLength(0);
  });

  it('reviews per lesson and interleaves concept reviews only from current or earlier courses', () => {
    const now = new Date('2026-10-01T00:00:00.000Z');
    // Wave 16: concept reviews only target lessons the learner has worked in (or tested out of), so open this one.
    database.recordAttempt(fallback.id);
    learning.scheduleReview(fallback, false, false, now);
    // The only earlier-or-same-course immutability exercise is the source itself, so no concept review.
    expect(database.allReviews().map((review) => review.skill_id)).toEqual(['test/core/first']);
    learning.scheduleReview(laterA, false, false, now);
    const concept = database.allReviews().find((review) => review.skill_id === 'immutability');
    expect(concept).toMatchObject({ source_exercise_id: laterA.id, exercise_id: fallback.id });
    const overview = learning.learningOverview();
    expect(overview.skills.find((skill) => skill.id === 'immutability')).toMatchObject({ kind: 'concept', total: 3 });
    expect(overview.skills.some((skill) => skill.id === 'test/core/first')).toBe(false);
  });

  it('awards review XP once when a due review is cleared independently', () => {
    learning.completeSubmission(original, 'wrong', { pass: false, xpAwarded: 0, results: [] }, new Date('2026-10-01T00:00:00.000Z'));
    expect(database.allReviews()[0]).toMatchObject({ skill_id: 'test/core/first', exercise_id: variant.id });
    const cleared = learning.completeSubmission(variant, variant.solution, { pass: true, xpAwarded: 0, results: [] }, new Date('2026-10-03T00:00:00.000Z'));
    expect(cleared).toMatchObject({ pass: true, reviewCleared: true, reviewXp: learning.REVIEW_XP, xpAwarded: 10 + learning.REVIEW_XP });
    expect(database.reviewsCleared()).toBe(1);
    expect(insights.achievements().find((badge) => badge.id === 'review-1')).toMatchObject({ earned: true });
  });

  it('records miss reasons, updates review reasons, and ranks weak skills', () => {
    const failures = [1, 2, 3].map(() => learning.completeSubmission(original, 'wrong', { pass: false, xpAwarded: 0, results: [] }));
    expect(learning.tagMissReason(failures[2].submissionId, 'concept')).toEqual({ ok: true });
    expect(learning.tagMissReason(999999, 'concept')).toMatchObject({ status: 404 });
    expect(database.allReviews()[0].reason).toMatch(/concept gap/);
    expect(database.exerciseState(original.id).submissions[0].missReason).toBe('concept');
    expect(learning.weakSkills()[0]).toMatchObject({ id: 'test/core', attempts: 3, failed: 3, conceptGaps: 1 });
  });

  it('builds a daily review from due reviews first, then stale solved work', () => {
    database.db.prepare("INSERT INTO progress (exercise_id, status, attempts, solved_at, mastery) VALUES (?, 'solved', 1, '2026-01-01T00:00:00.000Z', 'independent')").run(laterB.id);
    learning.scheduleReview(original, false, false, new Date('2026-01-01T00:00:00.000Z'));
    const daily = insights.practiceSet({ mode: 'daily', count: 10 }, () => 0);
    expect(daily.items[0]).toMatchObject({ reason: 'review', exercise: { id: variant.id } });
    expect(daily.items.filter((item) => item.reason === 'refresh').map((item) => item.exercise.id)).toEqual(expect.arrayContaining([laterB.id]));
    expect(daily.items.every((item) => !('solution' in item.exercise))).toBe(true);
    expect(insights.practiceSet({ mode: 'any', skill: 'immutability', count: 25 }).available).toBe(3);
  });
});

describe('learning API contracts', () => {
  let server;
  let base;
  beforeAll(async () => {
    const port = await new Promise((resolve, reject) => {
      const listener = net.createServer();
      listener.on('error', reject);
      listener.listen(0, '127.0.0.1', () => { const selected = listener.address().port; listener.close(() => resolve(selected)); });
    });
    base = `http://127.0.0.1:${port}`;
    server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
      env: { ...process.env, PORT: String(port), BOOTFORGE_DATA: path.join(scratch, 'api'), BOOTFORGE_CONTENT: build }, stdio: 'pipe',
    });
    let logs = '';
    server.stdout.on('data', (chunk) => { logs += String(chunk); });
    server.stderr.on('data', (chunk) => { logs += String(chunk); });
    // Cold startup (tsx transforming server/*.ts plus loading express and sqlite)
    // routinely takes over 10 seconds on Windows, so poll against a wall-clock
    // deadline like tools/smoke.mjs does instead of a fixed number of fast attempts.
    const deadline = Date.now() + 90000;
    while (Date.now() < deadline) {
      try { if ((await fetch(`${base}/api/health`)).ok) return; } catch {}
      if (server.exitCode !== null) throw new Error(`Server exited with code ${server.exitCode}: ${logs}`);
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    throw new Error(`Server did not start within 90s: ${logs}`);
  }, 120000);
  afterAll(async () => {
    if (server && server.exitCode === null) await new Promise((resolve) => { server.once('exit', resolve); server.kill(); });
  });
  const post = (route, body) => fetch(`${base}${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  it('rejects invalid locations and accepts persistent learning actions', async () => {
    expect((await post('/api/resume', { courseId: 'test', moduleId: 'core', lessonId: 'first', exerciseId: 'missing' })).status).toBe(404);
    const location = { courseId: 'test', moduleId: 'core', lessonId: 'first' };
    expect((await post('/api/resume', { ...location, exerciseId: original.id })).status).toBe(200);
    expect((await post('/api/bookmarks', { ...location, bookmarked: true })).status).toBe(200);
    const overview = await (await fetch(`${base}/api/learning`)).json();
    expect(overview.resume.exerciseId).toBe(original.id);
    expect(overview.bookmarks).toHaveLength(1);
    const payload = await (await fetch(`${base}/api/lessons/test/core/first`)).json();
    expect(payload).toMatchObject({ bookmarked: true, previousLesson: null, nextLesson: { lessonId: 'second' } });
    expect(payload.lesson.exercises[0]).not.toHaveProperty('explanation');
    const hint = await (await post('/api/hint', { exerciseId: original.id })).json();
    expect(hint).toMatchObject({ hintsUsed: 1, attempts: 0 });
  });

  it('records written submissions and rejects incomplete project evidence', async () => {
    expect((await post('/api/project-evidence', { skillId: 'operations', title: 'Drill', artifact: '', note: 'recovered' })).status).toBe(400);
    const evidence = await post('/api/project-evidence', { skillId: 'operations', title: 'Drill', artifact: './restore.md', note: 'Recovered and verified the database.' });
    expect(evidence.status).toBe(201);
    expect(await evidence.json()).toMatchObject({ selfReported: true });
    const answer = 'Roll back the incompatible service, verify database integrity, restore the queue consumers, and confirm the user-facing workflow against production health metrics.';
    const result = await (await post('/api/grade-written', { exerciseId: written.id, answer, criteria: ['cause', 'recovery'] })).json();
    expect(result).toMatchObject({ pass: true, mastery: 'assisted', selfAssessed: true });
    const state = await (await fetch(`${base}/api/exercise-state?exerciseId=${encodeURIComponent(written.id)}`)).json();
    expect(state).toMatchObject({ attempts: 1, mastery: 'assisted' });
    expect(state.submissions[0]).toMatchObject({ answer, result: { submissionId: result.submissionId } });
  });

  it('counts the exact expected answer in output feedback as assistance on retry', async () => {
    const failed = await (await post('/api/grade-output', { exerciseId: prediction.id, answer: '5' })).json();
    expect(failed).toMatchObject({ pass: false, results: [{ actual: '5', expected: '4' }] });
    const retry = await (await post('/api/grade-output', { exerciseId: prediction.id, answer: '4' })).json();
    expect(retry).toMatchObject({ pass: true, mastery: 'assisted', xpAwarded: 0 });
    const state = await (await fetch(`${base}/api/exercise-state?exerciseId=${encodeURIComponent(prediction.id)}`)).json();
    expect(state).toMatchObject({ attempts: 2, revealed: true, mastery: 'assisted' });
    expect(state.submissions).toHaveLength(2);
  });

  it.skipIf(!fs.existsSync(path.resolve('client/dist/index.html')))('serves the app shell for deep links but 404s missing files', async () => {
    const deep = await fetch(`${base}/lesson/test/core/first?exercise=x`);
    expect(deep.status).toBe(200);
    expect(deep.headers.get('content-type')).toMatch(/text\/html/);
    expect(deep.headers.get('cache-control')).toBe('no-cache');
    const asset = await fetch(`${base}/assets/index-deadbeef-missing.js`);
    expect(asset.status).toBe(404);
    expect(asset.headers.get('content-type')).not.toMatch(/html|javascript/);
    expect((await fetch(`${base}/missing-file.css`)).status).toBe(404);
    expect((await fetch(`${base}/api/not-a-route`)).status).toBe(404);
  });

  it('serves stats, achievements, and answer-free practice sets', async () => {
    const activity = await (await fetch(`${base}/api/activity`)).json();
    expect(activity.totals.solved).toBeGreaterThanOrEqual(2); // written + prediction passed above
    expect(activity.totals.assisted).toBeGreaterThanOrEqual(2);
    // The written pass is self-assessed, so only the output prediction counts as today's verified solve.
    expect(activity.days.at(-1).solves).toBeGreaterThanOrEqual(1);
    expect(activity.courses).toMatchObject([{ id: 'test', total: 6 }, { id: 'later', total: 2 }, { id: 'honest', total: 5 }]);
    const badges = await (await fetch(`${base}/api/achievements`)).json();
    expect(badges.find((badge) => badge.id === 'first-solve')).toMatchObject({ earned: true });
    expect(badges.find((badge) => badge.id === 'independent-25')).toMatchObject({ earned: false, independentOnly: true });
    expect((await fetch(`${base}/api/practice?mode=bogus`)).status).toBe(400);
    expect((await fetch(`${base}/api/practice?courseId=missing`)).status).toBe(404);
    expect((await fetch(`${base}/api/practice?mode=check`)).status).toBe(400);
    const check = await (await fetch(`${base}/api/practice?mode=check&courseId=test`)).json();
    expect(check.items.length).toBeGreaterThan(0);
    // A failed skill-check probe must not schedule a review; the same miss outside a check does.
    const apiDb = new DatabaseSync(path.join(scratch, 'api', 'progress.db'));
    const reviewCount = () => apiDb.prepare('SELECT COUNT(*) AS n FROM reviews').get().n;
    apiDb.exec('DELETE FROM reviews');
    const gradeOutput = (context) => fetch(`${base}/api/grade-output`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ exerciseId: 'test/core/first/prediction', answer: 'nope', ...(context ? { context } : {}) }) });
    expect((await gradeOutput('check')).status).toBe(200);
    expect(reviewCount()).toBe(0);
    await gradeOutput();
    expect(reviewCount()).toBeGreaterThan(0);
    apiDb.close();
    expect(check.items.every((item) => item.reason === 'check')).toBe(true);
    const put = (url, body) => fetch(`${base}${url}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    expect((await put('/api/notes/test/core/first', { body: 42 })).status).toBe(400);
    expect((await put('/api/notes/test/core/nope', { body: 'x' })).status).toBe(404);
    expect((await put('/api/notes/test/core/first', { body: 'x'.repeat(20001) })).status).toBe(400);
    expect(await (await put('/api/notes/test/core/first', { body: 'My note' })).json()).toMatchObject({ body: 'My note' });
    expect(await (await fetch(`${base}/api/notes/test/core/first`)).json()).toMatchObject({ body: 'My note' });
    expect((await (await fetch(`${base}/api/notes`)).json())[0]).toMatchObject({ lessonTitle: 'First lesson', courseTitle: 'Test Course', missing: false });
    expect((await fetch(`${base}/api/notes/test/core/nope`)).status).toBe(404);
    expect(await (await put('/api/notes/test/core/first', { body: '   ' })).json()).toMatchObject({ body: '', updatedAt: null });
    expect(await (await fetch(`${base}/api/notes`)).json()).toEqual([]);
    expect((await put('/api/notes/gone/old/lesson', { body: '' })).status).toBe(200);
    const goal = (g) => fetch(`${base}/api/daily-goal`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ goal: g }) });
    expect((await goal(33)).status).toBe(400);
    // The goal is now "clear today's queue": due reviews plus N new exercises. Old XP goals still map onto N.
    expect(await (await goal(100)).json()).toMatchObject({ dailyNew: 10 });
    const newCount = (n) => fetch(`${base}/api/daily-goal`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ newCount: n }) });
    expect((await newCount(4)).status).toBe(400);
    expect(await (await newCount(5)).json()).toMatchObject({ dailyNew: 5, queue: { newTarget: 5 } });
    expect(await (await fetch(`${base}/api/stats`)).json()).toMatchObject({ dailyNew: 5, queue: { newTarget: 5 } });
    const set = await (await fetch(`${base}/api/practice?mode=unsolved&count=25`)).json();
    expect(set.items.length).toBe(set.available);
    expect(set.items.map((item) => item.exercise.id)).not.toContain(written.id);
    for (const item of set.items) {
      expect(item.exercise).not.toHaveProperty('solution');
      expect(item.exercise).not.toHaveProperty('explanation');
      expect(item.url).toContain(`?exercise=${encodeURIComponent(item.exercise.id)}`);
    }
    const solved = await (await fetch(`${base}/api/practice?mode=solved&type=output`)).json();
    expect(solved.items.map((item) => item.exercise.id)).toEqual([prediction.id]);
  });
});

describe('streaks', () => {
  it('saves, lists and deletes lesson notes, and tracks the daily goal against the XP earned today', () => {
    database.db.exec('DELETE FROM notes; DELETE FROM xp_events; DELETE FROM learning_state;');
    expect(database.getNote('test', 'core', 'first')).toBeNull();
    const saved = database.saveNote('test', 'core', 'first', 'Remember: absent vs null.');
    expect(saved).toMatchObject({ courseId: 'test', moduleId: 'core', lessonId: 'first', body: 'Remember: absent vs null.' });
    database.saveNote('test', 'core', 'first', 'Edited note');
    expect(database.allNotes().map((n) => n.body)).toEqual(['Edited note']);
    expect(database.saveNote('test', 'core', 'first', '   ')).toBeNull();
    expect(database.allNotes()).toEqual([]);

    expect(database.stats()).toMatchObject({ todayXp: 0, dailyNew: 3 });
    // One-time migration: a stored XP goal becomes a new-exercise count.
    database.db.prepare("INSERT INTO learning_state (key, value_json) VALUES ('dailyGoal', '50')").run();
    const now = new Date();
    database.db.prepare('INSERT INTO xp_events (ts, exercise_id, xp) VALUES (?, ?, ?)').run(now.toISOString(), 'x', 20);
    database.db.prepare('INSERT INTO xp_events (ts, exercise_id, xp) VALUES (?, ?, ?)').run(new Date(now.getTime() - 3 * 86400000).toISOString(), 'y', 999);
    expect(database.stats()).toMatchObject({ todayXp: 20, dailyNew: 5 });
    expect(database.getState('dailyNew')).toBe(5);
    database.setDailyNew(10);
    expect(database.getDailyNew()).toBe(10);
    database.db.exec("UPDATE learning_state SET value_json = '7' WHERE key = 'dailyNew'");
    database.db.exec("DELETE FROM learning_state WHERE key = 'dailyGoal'");
    expect(database.getDailyNew()).toBe(3);
    database.db.exec("UPDATE learning_state SET value_json = 'not json' WHERE key = 'dailyNew'");
    expect(database.getDailyNew()).toBe(3);
    // Local-day boundaries: 00:30 today counts, 23:30 yesterday does not.
    database.db.exec('DELETE FROM xp_events');
    const noon = new Date(2026, 5, 15, 12, 0);
    database.db.prepare('INSERT INTO xp_events (ts, exercise_id, xp) VALUES (?, ?, ?)').run(new Date(2026, 5, 15, 0, 30).toISOString(), 'a', 7);
    database.db.prepare('INSERT INTO xp_events (ts, exercise_id, xp) VALUES (?, ?, ?)').run(new Date(2026, 5, 14, 23, 30).toISOString(), 'b', 100);
    expect(database.todayXp(noon)).toBe(7);
    database.saveNote('gone', 'old', 'lesson', 'orphan');
    expect(database.allNotes()[0]).toMatchObject({ courseId: 'gone', body: 'orphan' });
    database.db.exec('DELETE FROM notes');
  });

  it('records a closed-answer pass after wrong guesses as assisted, with half XP', () => {
    database.db.exec("DELETE FROM submissions; DELETE FROM xp_events; DELETE FROM reviews; DELETE FROM review_log; DELETE FROM progress WHERE exercise_id LIKE 'honest/%';");
    const miss = { pass: false, xpAwarded: 0, results: [] };
    const hit = { pass: true, xpAwarded: 0, results: [] };
    learning.completeSubmission(honestQuiz, '1', miss);
    const guessed = learning.completeSubmission(honestQuiz, '0', hit);
    expect(guessed).toMatchObject({ pass: true, mastery: 'assisted', retried: true, xpAwarded: 5 });
    // A first-try pass is independent with full XP; re-attempts of solved work are never "retried".
    database.db.exec("DELETE FROM progress WHERE exercise_id LIKE 'honest/%'; DELETE FROM submissions;");
    expect(learning.completeSubmission(honestQuiz, '0', hit)).toMatchObject({ mastery: 'independent', xpAwarded: 10 });
    learning.completeSubmission(honestQuiz, '1', miss);
    expect(learning.completeSubmission(honestQuiz, '0', hit)).toMatchObject({ mastery: 'independent', xpAwarded: 0 });
    expect(learning.completeSubmission(honestQuiz, '0', hit)).not.toHaveProperty('retried');
    // Fill gets one free miss; code iterates against tests without penalty.
    learning.completeSubmission(honestFill, '["y"]', miss);
    expect(learning.completeSubmission(honestFill, '["x"]', hit)).toMatchObject({ mastery: 'independent' });
    for (let i = 0; i < 3; i++) learning.completeSubmission(honestCode, 'wrong', miss);
    expect(learning.completeSubmission(honestCode, honestCode.solution, hit)).toMatchObject({ mastery: 'independent', xpAwarded: 10 });
  });

  it('pays no XP for self-rated flashcards and keeps them out of streaks and active days', () => {
    database.db.exec("DELETE FROM submissions; DELETE FROM xp_events; DELETE FROM reviews; DELETE FROM review_log; DELETE FROM progress WHERE exercise_id LIKE 'honest/%';");
    const result = learning.completeSubmission(honestCard, '"good"', { pass: true, xpAwarded: 0, selfAssessed: true, results: [] });
    expect(result).toMatchObject({ pass: true, xpAwarded: 0, mastery: 'assisted' });
    expect(database.stats().streak).toBe(0);
    learning.completeSubmission(honestCode, honestCode.solution, { pass: true, xpAwarded: 0, results: [] });
    expect(database.stats().streak).toBe(1);
  });

  it('honours a client assistance flag and pays refresh XP only for unassisted passes a week apart', () => {
    database.db.exec("DELETE FROM submissions; DELETE FROM xp_events; DELETE FROM reviews; DELETE FROM review_log; DELETE FROM progress WHERE exercise_id LIKE 'honest/%';");
    const hit = { pass: true, xpAwarded: 0, results: [] };
    learning.completeSubmission(honestCode, honestCode.solution, hit);
    const viewed = learning.completeSubmission(honestCode, honestCode.solution, hit, new Date(), { assisted: true });
    expect(viewed).toMatchObject({ pass: true, xpAwarded: 0, mastery: 'independent' });
    expect(database.exerciseState(honestCode.id).submissions[0].assisted).toBe(true);
    // Same week: nothing extra. Eight days later: +2 refresh XP, once.
    expect(learning.completeSubmission(honestCode, honestCode.solution, hit)).not.toHaveProperty('refreshXp');
    database.db.prepare('UPDATE submissions SET submitted_at = ? WHERE exercise_id = ?').run(new Date(Date.now() - 8 * 86400000).toISOString(), honestCode.id);
    expect(learning.completeSubmission(honestCode, honestCode.solution, hit)).toMatchObject({ xpAwarded: 2, refreshXp: 2 });
    expect(learning.completeSubmission(honestCode, honestCode.solution, hit)).not.toHaveProperty('refreshXp');
  });

  it('passes written work on the Mid bar and reports the level from optional Senior bar items', () => {
    const answer = 'The primary database is the bottleneck at about 4,000 writes per second; it stops working past one region.'.padEnd(140, '.');
    expect(learning.gradeWritten(leveled, answer, ['m1']).pass).toBe(false);
    const mid = learning.gradeWritten(leveled, answer, ['m1', 'm2']);
    expect(mid).toMatchObject({ pass: true, level: 'mid' });
    expect(mid.results.find((r) => r.name.startsWith('Senior'))).toMatchObject({ pass: false, optional: true });
    expect(learning.gradeWritten(leveled, answer, ['m1', 'm2', 's1'])).toMatchObject({ pass: true, level: 'senior' });
    // The minimum grows with the rubric: three items need 120 characters of the learner's own text.
    expect(learning.gradeWritten(leveled, answer.slice(0, 119), ['m1', 'm2']).pass).toBe(false);
  });

  it('builds a skill check with two first-try probes per lesson, in course order, preferring output/code over quizzes', () => {
    const check = insights.practiceSet({ mode: 'check', courseId: 'test', count: 10 }, () => 0);
    // Wave C: two probes per lesson (code counts as a probe now); written work never does.
    expect(check.items.map((item) => [item.lessonTitle, item.exercise.type, item.reason])).toEqual([['First lesson', 'output', 'check'], ['First lesson', 'code', 'check'], ['Second lesson', 'code', 'check']]);
    expect(check.available).toBe(2);
    const honest = insights.practiceSet({ mode: 'check', courseId: 'honest', count: 10 }, () => 0);
    expect(honest.items.map((item) => item.exercise.type)).toEqual(['fill', 'code']); // the quiz is only a fallback
    expect(check.items[0].exercise).not.toHaveProperty('expected');
    expect(insights.practiceSet({ mode: 'check', courseId: 'missing', count: 10 })).toEqual({ items: [], available: 0 });
  });

  it('counts the current run ending today or yesterday and the best run ever', () => {
    const today = new Date(2026, 9, 15, 9);
    expect(database.streaks(['2026-10-13', '2026-10-14', '2026-10-15'], today)).toEqual({ streak: 3, bestStreak: 3 });
    expect(database.streaks(['2026-10-13', '2026-10-14'], today)).toEqual({ streak: 2, bestStreak: 2 });
    expect(database.streaks(['2026-09-01', '2026-09-02', '2026-09-03', '2026-09-04', '2026-10-13'], today)).toEqual({ streak: 0, bestStreak: 4 });
    expect(database.streaks(['2026-10-31', '2026-11-01'], new Date(2026, 10, 1, 23))).toEqual({ streak: 2, bestStreak: 2 });
    expect(database.streaks([], today)).toEqual({ streak: 0, bestStreak: 0 });
  });
});

describe('wave C: test-out, pre-tests and completion', () => {
  beforeEach(() => {
    database.db.exec('DELETE FROM progress; DELETE FROM submissions; DELETE FROM reviews; DELETE FROM xp_events; DELETE FROM review_log; DELETE FROM tested_out; DELETE FROM retired_units;');
  });
  const ok = { pass: true, xpAwarded: 0, results: [] };
  const miss = { pass: false, xpAwarded: 0, results: [] };

  it('tests a lesson out after two first-try check passes and seeds one review a week later', () => {
    const now = new Date('2026-10-01T00:00:00.000Z');
    const first = learning.completeSubmission(honestFill, '["x"]', ok, now, { context: 'check' });
    expect(first.testedOut).toBeUndefined();
    const second = learning.completeSubmission(honestCode, 'code', ok, now, { context: 'check' });
    expect(second.testedOut).toMatchObject({ lessonKey: 'honest/basics/rules', title: 'Rules' });
    expect(database.testedOutLessons().has('honest/basics/rules')).toBe(true);
    const review = database.allReviews().find((row) => row.skill_id === 'honest/basics/rules');
    expect(review).toMatchObject({ interval_days: 7, due_at: '2026-10-08T00:00:00.000Z' });
    expect([honestFill.id, honestCode.id]).not.toContain(review.exercise_id);
  });

  it('does not test a lesson out when a probe was missed first', () => {
    learning.completeSubmission(honestFill, '["y"]', miss, undefined, { context: 'check' });
    learning.completeSubmission(honestFill, '["x"]', ok, undefined, { context: 'check' });
    expect(learning.completeSubmission(honestCode, 'code', ok, undefined, { context: 'check' }).testedOut).toBeUndefined();
    expect(database.testedOutLessons().size).toBe(0);
    // A failed check probe schedules no review.
    expect(database.allReviews().some((row) => row.source_exercise_id === honestFill.id && row.reason.includes('failed'))).toBe(false);
  });

  it('a missed pre-test schedules no review, but a missed closed-format probe is not a free guess (wave 16, A7)', () => {
    const missed = learning.completeSubmission(honestQuiz, '1', miss, undefined, { context: 'pretest' });
    expect(missed.pass).toBe(false);
    expect(database.allReviews()).toEqual([]);
    // The quiz allows no wrong answer (RETRY_LIMITS quiz: 0), and the pre-test miss counts, so the later pass is retried.
    const passed = learning.completeSubmission(honestQuiz, '0', ok);
    expect(passed).toMatchObject({ mastery: 'assisted', retried: true, xpAwarded: 5 });
    // A generative probe keeps its allowance: fill gets one miss, so a pass after one pre-test miss is still independent.
    learning.completeSubmission(honestFill, '["y"]', miss, undefined, { context: 'pretest' });
    expect(learning.completeSubmission(honestFill, '["x"]', ok)).toMatchObject({ mastery: 'independent', xpAwarded: 10 });
  });

  it('counts a lesson complete at 80% with its challenge solved, or when tested out', async () => {
    const completion = await import('../server/completion.ts');
    const { lessonComplete } = await import('../shared/paths.ts');
    expect(lessonComplete({ total: 5, solved: 4, challenges: 0, challengesSolved: 0 })).toBe(true);
    expect(lessonComplete({ total: 5, solved: 3, challenges: 0, challengesSolved: 0 })).toBe(false);
    expect(lessonComplete({ total: 10, solved: 9, challenges: 1, challengesSolved: 0 })).toBe(false);
    expect(lessonComplete({ total: 10, solved: 8, challenges: 1, challengesSolved: 1 })).toBe(true);
    expect(lessonComplete({ total: 10, solved: 0, challenges: 1, challengesSolved: 0, testedOut: true })).toBe(true);
    for (const exercise of [honestQuiz, honestFill, honestCard, honestCode]) learning.completeSubmission(exercise, 'x', ok);
    const state = completion.courseStates().find((course) => course.course.id === 'honest');
    expect(state).toMatchObject({ lessonsDone: 1, lessonsTotal: 1, complete: true });
  });
});
