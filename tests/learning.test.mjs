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
// Wave-15 engine fixture with explicit tiers: a code lesson, a lesson without code, and a practice-lab Recall Deck.
const E = (lesson, slug, extra = {}) => {
  const item = { ...ex(slug), id: `eng/basics/${lesson}/${slug}`, prompt: `Engine fixture ${lesson} ${slug}.`, hints: ['Think about it.'], ...extra };
  // Code-only fields stay off the other formats, as in real content.
  if (item.type !== 'code') for (const key of ['solution', 'tests', 'language', 'starter']) if (!(key in extra)) delete item[key];
  return item;
};
const quiz = (lesson, slug, extra = {}) => E(lesson, slug, { type: 'quiz', options: ['a', 'b', 'c'], answerIndex: 0, difficulty: 2, xp: 15, ...extra });
const sum = E('loops', 'sum', { tier: 'core', difficulty: 2, xp: 20, starter: 'export function sum(/* ... */) {\n  // your code here\n}',
  solution: "import { strict } from 'node:assert';\n\nconst ZERO = 0;\n\nexport function sum(list) {\n  let total = ZERO;\n  for (const n of list) total += n;\n  return total;\n}\n" });
const sumTwin = E('loops', 'sum-twin', { tier: 'extra', reviewOf: sum.id, solution: 'export function total(list) {\n  return list.reduce((a, b) => a + b, 0);\n}' });
const q1 = quiz('loops', 'q1', { tier: 'core' });
const q2 = quiz('loops', 'q2', { tier: 'extra' });
const predict = E('loops', 'predict', { tier: 'core', type: 'output', code: 'console.log(1)', expected: '1', difficulty: 2, xp: 20 });
const sumParsons = E('loops', 'sum-parsons', { tier: 'extra', type: 'parsons', lines: ['a', 'b'], reviewOf: sum.id, difficulty: 2, xp: 20 });
const walk = E('loops', 'walk', { tier: 'extra', type: 'steps', steps: [{ text: 'Look.', question: 'Which?', options: ['x', 'y', 'z'], answerIndex: 0 }], difficulty: 2, xp: 20 });
const more = E('loops', 'more', { tier: 'extra', solution: 'export const more = (a) => a + 1;' });
const w1 = quiz('words', 'w1', { tier: 'core' });
const w2 = quiz('words', 'w2', { tier: 'extra' });
const card = (slug) => ({ ...E('recall', slug, { type: 'flashcard', back: 'The back.', difficulty: 1, xp: 5 }), id: `eng/practice-lab/recall/${slug}` });
const c1 = card('c1'), c2 = card('c2');
fs.writeFileSync(path.join(build, 'eng.json'), JSON.stringify({
  id: 'eng', order: 3, title: 'Engine Course', description: 'Engine fixture', modules: [
    { id: 'basics', title: 'Basics', lessons: [
      { id: 'loops', title: 'Loops', explanation: 'Loops.', exercises: [sum, sumTwin, q1, q2, predict, sumParsons, walk, more] },
      { id: 'words', title: 'Words', explanation: 'Words.', exercises: [w1, w2] },
    ] },
    { id: 'practice-lab', title: 'Practice Lab', lessons: [{ id: 'recall', title: 'Recall Deck', explanation: 'Cards.', exercises: [c1, c2] }] },
  ],
}));

// A database from before wave 15: old progress/submissions schema and per-lesson review rows, upgraded in place.
const oldDb = new DatabaseSync(path.join(scratch, 'progress.db'));
oldDb.exec(`CREATE TABLE progress (exercise_id TEXT PRIMARY KEY, status TEXT NOT NULL DEFAULT 'attempted', attempts INTEGER NOT NULL DEFAULT 0, solved_at TEXT);
  INSERT INTO progress VALUES ('test/core/second/legacy', 'solved', 7, '2026-01-01T00:00:00.000Z');
  INSERT INTO progress VALUES ('historically-revealed', 'revealed', 2, NULL);
  INSERT INTO progress VALUES ('test/core/first/prediction', 'solved', 1, '2026-01-02T00:00:00.000Z');
  CREATE TABLE submissions (id INTEGER PRIMARY KEY AUTOINCREMENT, exercise_id TEXT NOT NULL, submitted_at TEXT NOT NULL, answer TEXT NOT NULL, pass INTEGER NOT NULL, assisted INTEGER NOT NULL, result_json TEXT NOT NULL);
  INSERT INTO submissions (exercise_id, submitted_at, answer, pass, assisted, result_json) VALUES ('test/core/first/prediction', '2026-01-02T00:00:00.000Z', '4', 1, 0, '{"pass":true}');
  CREATE TABLE reviews (skill_id TEXT PRIMARY KEY, source_exercise_id TEXT NOT NULL, exercise_id TEXT NOT NULL, due_at TEXT NOT NULL, reason TEXT NOT NULL, interval_days INTEGER NOT NULL DEFAULT 1);
  INSERT INTO reviews VALUES ('test/core/first', 'test/core/first/original', 'test/core/first/variant', '2026-10-05T00:00:00.000Z', 'old lesson review', 7);
  INSERT INTO reviews VALUES ('immutability', 'test/core/first/original', 'test/core/first/fallback', '2026-10-03T00:00:00.000Z', 'old concept review', 3);`);
oldDb.close();

let database, content, learning, insights, scheduler;
const originalDataEnv = process.env.BOOTFORGE_DATA;
const originalContentEnv = process.env.BOOTFORGE_CONTENT;
beforeAll(async () => {
  process.env.BOOTFORGE_DATA = scratch;
  process.env.BOOTFORGE_CONTENT = build;
  database = await import('../server/db.ts');
  content = await import('../server/content.ts');
  learning = await import('../server/learning.ts');
  insights = await import('../server/insights.ts');
  scheduler = await import('../server/scheduler.ts');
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

describe('upgrading a pre-wave-15 database in place', () => {
  it('moves per-lesson review rows into per-item schedules and keeps the old rows', () => {
    // Both old rows had the same source exercise: one item, earliest due date, longest interval, that row's served exercise.
    expect(database.getReviewItem(original.id)).toMatchObject({ serve_id: fallback.id, due_at: '2026-10-03T00:00:00.000Z', interval_days: 7, step: 1, retired_at: null });
    expect(database.allReviewItems()).toHaveLength(1);
    expect(database.db.prepare('SELECT COUNT(*) AS n FROM reviews').get().n).toBe(2);
    // Compatibility view used by older callers.
    expect(database.allReviews()[0]).toMatchObject({ skill_id: original.id, source_exercise_id: original.id, exercise_id: fallback.id });
    // Running the migration again (without force) changes nothing.
    expect(database.migrateLegacyReviews()).toBe(0);
  });

  it('backfills first-try, adds the new columns, and keeps every existing row', () => {
    expect(database.allProgress().find((row) => row.exercise_id === prediction.id)).toMatchObject({ status: 'solved', first_try: 1 });
    expect(database.allProgress().find((row) => row.exercise_id === 'test/core/second/legacy')).toMatchObject({ attempts: 7, first_try: null });
    // Help on an unsolved item before the upgrade still counts as pending help.
    expect(database.allProgress().find((row) => row.exercise_id === 'historically-revealed').help_at).toBe('2000-01-01T00:00:00.000Z');
    const columns = (table) => database.db.prepare(`PRAGMA table_info(${table})`).all().map((column) => column.name);
    expect(columns('submissions')).toEqual(expect.arrayContaining(['confidence', 'verified', 'review', 'miss_reason', 'context']));
    expect(columns('review_log')).toEqual(expect.arrayContaining(['rating', 'mode', 'age_days']));
    expect(database.engineV2At()).toMatch(/^\d{4}-/);
  });

  it('exports the new tables and rebuilds item schedules from an old export', () => {
    const doc = database.exportData();
    expect(Object.keys(doc.tables)).toEqual(expect.arrayContaining(['review_items', 'remediation', 'reviews']));
    // mock_sessions is created by another module; absent here, so it is simply skipped.
    expect(doc.tables).not.toHaveProperty('mock_sessions');
    const old = { ...doc, tables: { ...doc.tables } };
    delete old.tables.review_items;
    database.db.exec('DELETE FROM review_items');
    database.importData(old);
    expect(database.getReviewItem(original.id)).toMatchObject({ serve_id: fallback.id });
  });
});

describe('durable learning progress', () => {
  beforeEach(() => {
    database.db.exec(`DELETE FROM progress WHERE exercise_id NOT IN ('test/core/second/legacy', 'historically-revealed');
      DELETE FROM submissions; DELETE FROM reviews; DELETE FROM xp_events; DELETE FROM bookmarks;
      DELETE FROM learning_state; DELETE FROM project_evidence; DELETE FROM review_log; DELETE FROM review_items; DELETE FROM remediation;`);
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
    // Only the heading text is subtracted; the 4 blank-line separators inside the trimmed answer still count.
    expect(ownWrittenChars(starter, starter)).toBe(4);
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
    // During the learner's first day nothing ranks as weak: corrected first attempts are learning.
    expect(learning.weakSkills()).toEqual([]);
    const later = new Date(Date.now() + 2 * 86400000);
    // One exercise missed three times is a hard exercise, not a weak skill (RE-14: 2+ missed of 3+ tried).
    expect(learning.weakSkills(5, later)).toEqual([]);
    // The immutability concept now has misses on two of three exercises tried; test/core and later/state do not.
    learning.completeSubmission(laterA, 'wrong', { pass: false, xpAwarded: 0, results: [] }, at(3));
    learning.completeSubmission(laterB, laterB.solution, { pass: true, xpAwarded: 0, results: [] }, at(4));
    let weak = learning.weakSkills(5, later);
    expect(weak).toHaveLength(1);
    expect(weak[0]).toMatchObject({ id: 'immutability', kind: 'concept', attempts: 5, failed: 4, conceptGaps: 1, score: 0.8 });
    // A later independent pass halves the weight of the misses it resolved.
    learning.completeSubmission(fallback, fallback.solution, { pass: true, xpAwarded: 0, results: [] }, at(5));
    weak = learning.weakSkills(5, later);
    expect(weak).toHaveLength(1);
    expect(weak[0]).toMatchObject({ id: 'immutability', attempts: 6, failed: 4, score: 0.42 });
    // Misses on module-only exercises make the module a distinct weakness.
    for (const i of [6, 7, 8]) learning.completeSubmission(original, 'wrong', { pass: false, xpAwarded: 0, results: [] }, at(i));
    learning.completeSubmission(variant, 'wrong', { pass: false, xpAwarded: 0, results: [] }, at(9));
    weak = learning.weakSkills(5, later);
    expect(weak.map((skill) => skill.id)).toEqual(['test/core', 'immutability']);
    expect(weak.every((skill) => skill.score <= 1)).toBe(true);
    expect(weak[0]).toMatchObject({ attempts: 8, failed: 7, score: 0.69 });
  });

  it('does not turn self-rated passes into weak skills', () => {
    // Self-rated passes (written rubric, flashcards) count as attempts, not misses, even though mastery records them as assisted.
    for (let i = 0; i < 4; i++) database.saveSubmission(written.id, 'answer', { pass: true, xpAwarded: 0, results: [], selfAssessed: true }, 10);
    expect(database.exerciseState(written.id).submissions[0].assisted).toBe(true);
    const later = new Date(Date.now() + 2 * 86400000);
    expect(learning.weakSkills(5, later).map((skill) => skill.id)).not.toContain('operations');
    // The same assisted passes on a verified format do rank as a weakness.
    // (Across exercises: a weak skill needs misses on two of at least three exercises tried.)
    for (let i = 0; i < 3; i++) { database.recordHint(fallback.id, 1); database.saveSubmission(fallback.id, 'x', { pass: true, xpAwarded: 0, results: [] }, 10); }
    database.recordHint(laterA.id, 1); database.saveSubmission(laterA.id, 'x', { pass: true, xpAwarded: 0, results: [] }, 10);
    database.saveSubmission(laterB.id, 'x', { pass: true, xpAwarded: 0, results: [] }, 10);
    expect(learning.weakSkills(5, later).map((skill) => skill.id)).toContain('immutability');
  });

  it('grades written answers at the Mid bar and reports Senior items as optional', () => {
    const tiered = { ...written, solution: 'x'.repeat(1000), rubric: [{ id: 'm1', label: 'Mid bar: names the outbox' }, { id: 'm2', label: 'Mid bar: sizes the queue' }, { id: 's1', label: 'Senior bar: plans the backfill' }] };
    const answer = 'An outbox row is written in the same transaction as the order. '.repeat(5);
    // 30% of the model answer: 300 characters of the learner's own text.
    expect(learning.gradeWritten(tiered, 'asdf qwer zxcv '.repeat(6), ['m1', 'm2', 's1']).pass).toBe(false);
    expect(learning.gradeWritten(tiered, answer, ['m1']).pass).toBe(false);
    const mid = learning.gradeWritten(tiered, answer, ['m1', 'm2']);
    expect(mid.pass).toBe(true);
    expect(mid.results.at(-1)).toMatchObject({ name: 'Senior bar (optional): 0 of 1 covered', pass: true });
    expect(content.toPublic(tiered)).toMatchObject({ minChars: 300 });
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

  it('never keeps a review of a lesson the learner has not studied, and re-targets served exercises', () => {
    const now = new Date('2026-10-01T00:00:00.000Z');
    // Old scheduling could point a review into an unstudied lesson; the cleanup re-targets or removes it.
    database.saveSubmission(laterA.id, 'x', { pass: false, xpAwarded: 0, results: [] }, 10);
    database.saveReview({ skill_id: laterA.id, source_exercise_id: laterA.id, exercise_id: fallback.id, due_at: now.toISOString(), interval_days: 7, reason: 'old' });
    database.saveReview({ skill_id: 'test/core/second/legacy', source_exercise_id: 'test/core/second/legacy', exercise_id: 'test/core/second/legacy', due_at: now.toISOString(), interval_days: 7, reason: 'old' });
    expect(learning.cleanupReviews()).toEqual({ removed: 1, retargeted: 1 });
    expect(database.allReviewItems()).toHaveLength(1);
    expect(database.getReviewItem(laterA.id)).toMatchObject({ serve_id: laterA.id });
    expect(learning.cleanupReviews()).toEqual({ removed: 0, retargeted: 0 });
  });

  it('awards review XP once when a due review is cleared independently', () => {
    learning.completeSubmission(original, 'wrong', { pass: false, xpAwarded: 0, results: [] }, new Date('2026-10-01T00:00:00.000Z'));
    expect(database.getReviewItem(original.id)).toMatchObject({ due_at: '2026-10-02T00:00:00.000Z', last_rating: 1 });
    const cleared = learning.completeSubmission(original, original.solution, { pass: true, xpAwarded: 0, results: [] }, new Date('2026-10-03T00:00:00.000Z'), { context: 'review' });
    expect(cleared).toMatchObject({ pass: true, reviewCleared: true, reviewXp: learning.REVIEW_XP, xpAwarded: 10 + learning.REVIEW_XP, reviewRating: 3 });
    expect(database.reviewsCleared()).toBe(1);
    expect(insights.achievements().find((badge) => badge.id === 'review-1')).toMatchObject({ earned: true });
  });

  it('records miss reasons, updates review reasons, and ranks weak skills', () => {
    const failures = [1, 2, 3].map(() => learning.completeSubmission(original, 'wrong', { pass: false, xpAwarded: 0, results: [] }));
    expect(learning.tagMissReason(failures[2].submissionId, 'concept')).toEqual({ ok: true });
    expect(learning.tagMissReason(999999, 'concept')).toMatchObject({ status: 404 });
    expect(database.allReviews()[0].reason).toMatch(/concept gap/);
    expect(database.exerciseState(original.id).submissions[0].missReason).toBe('concept');
    // RE-14: one exercise missed three times ranks nothing; a second missed exercise of three tried does.
    expect(learning.weakSkills(5, new Date(Date.now() + 2 * 86400000))).toEqual([]);
    learning.completeSubmission(variant, 'wrong', { pass: false, xpAwarded: 0, results: [] });
    learning.completeSubmission(prediction, '4', { pass: true, xpAwarded: 0, results: [] });
    expect(learning.weakSkills(5, new Date(Date.now() + 2 * 86400000))[0]).toMatchObject({ id: 'test/core', attempts: 5, failed: 4, conceptGaps: 1 });
  });

  it('builds a daily review from due reviews first, then stale solved work', () => {
    database.db.prepare("INSERT INTO progress (exercise_id, status, attempts, solved_at, mastery) VALUES (?, 'solved', 1, '2026-01-01T00:00:00.000Z', 'independent')").run(laterB.id);
    // The twin is a core item: it may serve the review only once it is solved (never spoil a lesson's first pass).
    database.db.prepare("INSERT INTO progress (exercise_id, status, attempts, solved_at, mastery) VALUES (?, 'solved', 1, '2026-01-01T00:00:00.000Z', 'independent')").run(variant.id);
    database.saveReview({ skill_id: original.id, source_exercise_id: original.id, exercise_id: variant.id, due_at: '2026-01-02T00:00:00.000Z', interval_days: 1, reason: 'due' });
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

  it('does not show the expected output on a miss, so a retry still earns full credit', async () => {
    const failed = await (await post('/api/grade-output', { exerciseId: prediction.id, answer: '5' })).json();
    expect(failed).toMatchObject({ pass: false, results: [{ actual: '5' }] });
    expect(JSON.stringify(failed)).not.toContain('"expected"');
    const retry = await (await post('/api/grade-output', { exerciseId: prediction.id, answer: '4' })).json();
    expect(retry).toMatchObject({ pass: true, mastery: 'independent' });
    expect(retry.xpAwarded).toBeGreaterThan(0);
    const state = await (await fetch(`${base}/api/exercise-state?exerciseId=${encodeURIComponent(prediction.id)}`)).json();
    expect(state).toMatchObject({ attempts: 2, revealed: false, mastery: 'independent' });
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
    expect(activity.totals.assisted).toBeGreaterThanOrEqual(1); // the written response is self-assessed
    expect(activity.days.at(-1).solves).toBeGreaterThanOrEqual(2);
    expect(activity.courses).toMatchObject([{ id: 'test', total: 6 }, { id: 'later', total: 2 }, { id: 'eng', total: 12 }]);
    // Growth lists only courses with lesson progress; calibration and project evidence ride along.
    expect(activity.growth.map((row) => row.courseId)).toEqual(['test']);
    expect(activity.calibration).toMatchObject({ sure: { total: 0 }, unsure: { total: 0 } });
    expect(Array.isArray(activity.evidence)).toBe(true);
    const badges = await (await fetch(`${base}/api/achievements`)).json();
    expect(badges.find((badge) => badge.id === 'first-solve')).toMatchObject({ earned: true });
    // Volume badges are gone unless earned before (then shown as legacy); skill milestones replace them.
    expect(badges.find((badge) => badge.id === 'independent-25')).toBeUndefined();
    expect(badges.find((badge) => badge.id === 'mastered-1')).toMatchObject({ category: 'mastery' });
    const queue = await (await fetch(`${base}/api/reviews/queue`)).json();
    expect(queue).toMatchObject({ reviews: expect.any(Array), cards: expect.any(Array), redo: expect.any(Array) });
    expect(queue.forecast).toHaveLength(14);
    expect((await post('/api/explain-miss', { exerciseId: prediction.id })).status).toBe(404);
    expect((await fetch(`${base}/api/lesson-mastery/test/core/first`)).status).toBe(200);
    expect((await fetch(`${base}/api/practice?mode=bogus`)).status).toBe(400);
    expect((await fetch(`${base}/api/practice?courseId=missing`)).status).toBe(404);
    expect((await fetch(`${base}/api/practice?mode=check`)).status).toBe(400);
    const check = await (await fetch(`${base}/api/practice?mode=check&courseId=test`)).json();
    expect(check.items.length).toBeGreaterThan(0);
    // A failed skill-check probe must not schedule a review; the same miss outside a check does.
    const apiDb = new DatabaseSync(path.join(scratch, 'api', 'progress.db'));
    const reviewCount = () => apiDb.prepare('SELECT COUNT(*) AS n FROM review_items').get().n;
    apiDb.exec('DELETE FROM review_items');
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
    expect(await (await goal(100)).json()).toEqual({ dailyGoal: 100 });
    expect(await (await fetch(`${base}/api/stats`)).json()).toMatchObject({ dailyGoal: 100 });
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

    // A learner who never chose a goal gets the default.
    expect(database.stats()).toMatchObject({ todayXp: 0, dailyGoal: 50 });
    database.setDailyGoal(0);
    expect(database.getDailyGoal()).toBe(0);
    database.setDailyGoal(50);
    const now = new Date();
    database.db.prepare('INSERT INTO xp_events (ts, exercise_id, xp) VALUES (?, ?, ?)').run(now.toISOString(), 'x', 20);
    database.db.prepare('INSERT INTO xp_events (ts, exercise_id, xp) VALUES (?, ?, ?)').run(new Date(now.getTime() - 3 * 86400000).toISOString(), 'y', 999);
    expect(database.stats()).toMatchObject({ todayXp: 20, dailyGoal: 50 });
    database.db.exec("UPDATE learning_state SET value_json = '7' WHERE key = 'dailyGoal'");
    expect(database.getDailyGoal()).toBe(0);
    database.db.exec("UPDATE learning_state SET value_json = 'not json' WHERE key = 'dailyGoal'");
    expect(database.getDailyGoal()).toBe(0);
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

  it('builds a skill check for one course and nothing for an unknown one (details in path.test.mjs)', () => {
    const check = insights.practiceSet({ mode: 'check', courseId: 'test', count: 10 }, () => 0);
    expect(check.items.length).toBeGreaterThan(0);
    expect(check.items.every((item) => item.reason === 'check' && item.courseId === 'test')).toBe(true);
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

describe('wave-15 engine: scheduler, re-coding, confidence, mastery, XP', () => {
  const T0 = new Date('2026-10-01T09:00:00.000Z');
  const at = (days) => new Date(T0.getTime() + days * 86400000);
  const pass = { pass: true, xpAwarded: 0, results: [] };
  const fail = { pass: false, xpAwarded: 0, results: [{ name: 'works', pass: false, input: 'sum([1, 2])', expected: '3', actual: '0' }] };
  beforeEach(() => {
    database.db.exec(`DELETE FROM progress WHERE exercise_id LIKE 'eng/%'; DELETE FROM submissions; DELETE FROM review_items; DELETE FROM review_log;
      DELETE FROM remediation; DELETE FROM xp_events; DELETE FROM lesson_status;`);
  });

  it('FSRS memory model: Good grows stability, Again shrinks it, and intervals are not capped at 30 days', () => {
    const { learn, review, nextState, initialState, intervalFor, ratingFor, cardRating, GOOD, AGAIN, HARD, EASY } = scheduler;
    const first = initialState(GOOD);
    expect(first.stability).toBeCloseTo(3.71, 1);
    expect(nextState(first, GOOD, 4).stability).toBeGreaterThan(first.stability * 2);
    expect(nextState(first, AGAIN, 4).stability).toBeLessThan(first.stability);
    expect(intervalFor(100)).toBeCloseTo(100, 0);
    // A card rated Good again and again: 4, then well past 30 days, then retired after two long-interval passes.
    let outcome = learn('card', GOOD);
    expect(outcome.dueInDays).toBe(4);
    const intervals = [];
    while (!outcome.retired && intervals.length < 10) {
      const elapsed = outcome.dueInDays;
      outcome = review('card', outcome.state, GOOD, elapsed);
      intervals.push(outcome.dueInDays);
    }
    expect(Math.max(...intervals)).toBeGreaterThan(30);
    expect(outcome.retired).toBe(true);
    expect(learn('card', EASY).dueInDays).toBeGreaterThan(learn('card', HARD).dueInDays);
    expect(ratingFor({ pass: false, assisted: false, firstTry: true })).toBe(AGAIN);
    expect(ratingFor({ pass: true, assisted: true, firstTry: true })).toBe(AGAIN);
    expect(ratingFor({ pass: true, assisted: false, firstTry: false })).toBe(HARD);
    expect(ratingFor({ pass: true, assisted: false, firstTry: true, confidence: 'unsure' })).toBe(HARD);
    expect(ratingFor({ pass: true, assisted: false, firstTry: true, confidence: 'sure' })).toBe(GOOD);
    expect(cardRating('"easy"')).toBe(EASY);
    expect(cardRating('again')).toBe(AGAIN);
  });

  it('re-codes a core code item from a blank editor on day 1, 7 and 30, then by FSRS until it retires', () => {
    const first = learning.completeSubmission(sum, sum.solution, pass, T0);
    expect(first).toMatchObject({ pass: true, firstTry: true, mastery: 'independent', xpAwarded: 20 });
    expect(database.getReviewItem(sum.id)).toMatchObject({ serve_id: sum.id, step: 0, due_at: at(1).toISOString() });
    expect(learning.dueReviews(at(0.5))).toHaveLength(0);
    const [due] = learning.dueReviews(at(1));
    expect(due).toMatchObject({ mode: 'recode', exerciseId: sum.id, itemId: sum.id, lessonTitle: 'Loops', exerciseType: 'code' });
    expect(due.starter).toContain('export function sum(/* ... */) {');
    expect(due.starter).not.toContain('total');
    // Re-solving it in the lesson (pre-filled) is practice, not the review.
    learning.completeSubmission(sum, sum.solution, pass, at(1));
    expect(database.getReviewItem(sum.id).step).toBe(0);
    // From the blank editor it counts: next rung in 6 days, served as its reviewOf twin.
    const day1 = learning.completeSubmission(sum, sum.solution, pass, at(1), { context: 'review' });
    expect(day1).toMatchObject({ reviewCleared: true, reviewXp: learning.REVIEW_XP, reviewRating: 3 });
    expect(database.getReviewItem(sum.id)).toMatchObject({ step: 1, serve_id: sumTwin.id, due_at: at(7).toISOString() });
    expect(learning.dueReviews(at(7))[0]).toMatchObject({ mode: 'alternate', exerciseId: sumTwin.id, itemId: sum.id });
    // The twin answers it without a review context (it was never pre-filled); it opens no schedule of its own.
    learning.completeSubmission(sumTwin, sumTwin.solution, pass, at(7));
    expect(database.getReviewItem(sum.id)).toMatchObject({ step: 2, due_at: at(30).toISOString() });
    expect(database.getReviewItem(sumTwin.id)).toBeUndefined();
    learning.completeSubmission(sum, sum.solution, pass, at(30), { context: 'review' });
    const after30 = database.getReviewItem(sum.id);
    expect(after30).toMatchObject({ step: 3, long_passes: 1, retired_at: null });
    const next = (new Date(after30.due_at).getTime() - at(30).getTime()) / 86400000;
    expect(next).toBeGreaterThan(30);
    // The 30-day re-code is on record for the "Long Memory" badge and the course milestone.
    expect(database.db.prepare('SELECT age_days, mode FROM review_log ORDER BY id DESC LIMIT 1').get()).toMatchObject({ mode: 'recode' });
    expect(database.db.prepare('SELECT MAX(age_days) AS a FROM review_log').get().a).toBeGreaterThanOrEqual(28);
    expect(insights.achievements().find((badge) => badge.id === 'review-30d')).toMatchObject({ earned: true });
    // A second long-interval pass retires it; a later miss in practice brings it back.
    learning.completeSubmission(sum, sum.solution, pass, new Date(after30.due_at), { context: 'review' });
    expect(database.getReviewItem(sum.id).retired_at).not.toBeNull();
    expect(learning.dueReviews(at(400))).toHaveLength(0);
    learning.completeSubmission(sum, 'wrong', fail, at(401));
    expect(database.getReviewItem(sum.id)).toMatchObject({ retired_at: null, due_at: at(402).toISOString() });
  });

  it('gives quick formats one next-day check in a code lesson (with a sibling), and FSRS checks elsewhere', () => {
    learning.completeSubmission(q1, '0', pass, T0);
    expect(database.getReviewItem(q1.id)).toMatchObject({ serve_id: q2.id, due_at: at(1).toISOString() });
    expect(learning.dueReviews(at(1)).find((item) => item.itemId === q1.id)).toMatchObject({ mode: 'check', exerciseId: q2.id });
    learning.completeSubmission(q2, '0', pass, at(1));
    expect(database.getReviewItem(q1.id).retired_at).not.toBeNull();
    // Words has no code: its quiz keeps coming back at growing intervals.
    learning.completeSubmission(w1, '0', pass, T0);
    learning.completeSubmission(w2, '0', pass, at(1));
    const w = database.getReviewItem(w1.id);
    expect(w.retired_at).toBeNull();
    expect(w.interval_days).toBeGreaterThan(1);
  });

  it('records confidence; a confident miss comes back sooner and explains itself (which counts as help)', () => {
    const missed = learning.completeSubmission(q1, '1', { pass: false, xpAwarded: 0, results: [] }, T0, { confidence: 'sure' });
    expect(missed).toMatchObject({ pass: false, confidentMiss: true, confidence: 'sure' });
    expect(database.db.prepare('SELECT confidence FROM submissions WHERE id = ?').get(missed.submissionId).confidence).toBe('sure');
    expect(database.getReviewItem(q1.id).due_at).toBe(at(0.25).toISOString());
    expect(learning.explainMiss(q1.id)).toMatchObject({ explanation: q1.explanation });
    const passed = learning.completeSubmission(q1, '0', pass, T0);
    expect(passed).toMatchObject({ mastery: 'assisted', firstTry: false });
    // Calibration: one sure answer, wrong.
    expect(insights.activityStats().calibration).toMatchObject({ sure: { total: 1, passed: 0 }, surprises: 1 });
    // No explanation without a confident miss.
    expect(learning.explainMiss(w1.id)).toBeNull();
  });

  it('counts first-try / after-retries / assisted, gates mastery, and queues a blank-editor redo for the next day', () => {
    learning.completeSubmission(sum, sum.solution, pass, T0);
    learning.completeSubmission(predict, '2', { pass: false, xpAwarded: 0, results: [] }, T0);
    learning.completeSubmission(predict, '1', pass, T0);
    database.recordHint(q1.id, 1);
    const last = learning.completeSubmission(q1, '0', pass, T0);
    expect(last.lessonSummary).toMatchObject({ lessonKey: 'eng/basics/loops', coreTotal: 3, firstTry: 1, afterRetries: 1, assisted: 1, toRedo: 1, complete: true, mastered: false });
    // The hinted item waits in the redo queue for the next local day, and is not also listed as a review.
    const tomorrow = new Date(Date.now() + 86400000 + 1000);
    expect(learning.redoQueue(new Date())).toHaveLength(0);
    expect(learning.redoQueue(tomorrow)).toMatchObject([{ kind: 'redo', exerciseId: q1.id, blank: true, lessonTitle: 'Loops' }]);
    expect(learning.dueReviews(tomorrow).some((item) => item.itemId === q1.id)).toBe(false);
    // Re-opening it in the lesson does not upgrade it; a redo from a blank editor without help does.
    learning.completeSubmission(q1, '0', pass, tomorrow);
    expect(learning.lessonMastery('eng/basics/loops').mastered).toBe(false);
    const redo = learning.completeSubmission(q1, '0', pass, tomorrow, { context: 'review' });
    expect(redo.mastery).toBe('independent');
    expect(learning.lessonMastery('eng/basics/loops')).toMatchObject({ mastered: true, toRedo: 0 });
    expect(learning.redoQueue(new Date(Date.now() + 2 * 86400000))).toHaveLength(0);
    expect(insights.achievements().find((badge) => badge.id === 'mastered-1')).toMatchObject({ earned: true });
  });

  it('pays XP for verified effort: code at least twice a quick item, less after wrong tries, cards once', () => {
    expect(learning.effortXp(sum)).toBe(20);
    expect(learning.effortXp(q1)).toBe(10);
    expect(learning.effortXp(q1, 1)).toBe(5);
    expect(learning.effortXp(q1, 3)).toBe(2);
    expect(learning.effortXp(predict)).toBe(10);
    expect(learning.effortXp(c1)).toBe(2);
    learning.completeSubmission(w1, '1', { pass: false, xpAwarded: 0, results: [] }, T0);
    expect(learning.completeSubmission(w1, '0', pass, T0).xpAwarded).toBe(5);
    expect(learning.completeSubmission(c1, '"good"', { ...pass, selfAssessed: true }, T0).xpAwarded).toBe(2);
    expect(learning.completeSubmission(c1, '"good"', { ...pass, selfAssessed: true }, T0).xpAwarded).toBe(0);
  });

  it('schedules flashcards per card from the rating, and opens a course Recall Deck once its lessons are done', () => {
    const easy = learning.completeSubmission(c1, '"easy"', { ...pass, selfAssessed: true }, T0);
    expect(easy.mastery).toBe('assisted');
    const again = learning.completeSubmission(c2, '"again"', { pass: false, xpAwarded: 0, selfAssessed: true, results: [] }, T0);
    const days = (id) => (new Date(database.getReviewItem(id).due_at).getTime() - T0.getTime()) / 86400000;
    expect(days(c1.id)).toBeGreaterThan(10);
    expect(days(c2.id)).toBe(1);
    expect(again.confidentMiss).toBeUndefined();
    expect(learning.cardsDue(at(1)).filter((item) => item.reason !== 'New card in your deck').map((item) => item.exerciseId)).toEqual([c2.id]);
    expect(learning.dueReviews(at(1)).some((item) => item.mode === 'card')).toBe(false);
    // Rating the due card answers it (no review XP for a self-rated card).
    const rated = learning.completeSubmission(c2, '"good"', { ...pass, selfAssessed: true }, at(1));
    expect(rated).toMatchObject({ reviewCleared: true, reviewRating: 3 });
    expect(rated.reviewXp).toBeUndefined();
    // New cards: none until the course's core lessons are complete; then the deck offers them.
    database.db.exec("DELETE FROM review_items WHERE exercise_id LIKE 'eng/practice-lab/%'");
    expect(learning.cardsDue(at(3))).toHaveLength(0);
    for (const item of [sum, q1, predict, w1]) learning.completeSubmission(item, 'x', pass, at(2));
    expect(learning.cardsDue(at(3)).filter((item) => item.reason === 'New card in your deck').map((item) => item.exerciseId)).toEqual([c1.id, c2.id]);
    const forecast = learning.reviewForecast(14, at(2));
    expect(forecast).toHaveLength(14);
    expect(forecast[1].reviews).toBeGreaterThan(0);
  });

  it('queues remediation from miss tags: a worked example and extra code after two concept gaps, Parsons after a syntax slip', () => {
    const a = learning.completeSubmission(sum, 'x', fail, T0);
    const b = learning.completeSubmission(predict, 'x', { pass: false, xpAwarded: 0, results: [] }, T0);
    learning.tagMissReason(a.submissionId, 'concept', T0);
    expect(learning.redoQueue(at(1))).toHaveLength(0);
    learning.tagMissReason(b.submissionId, 'concept', T0);
    learning.tagMissReason(a.submissionId, 'syntax', T0);
    const queued = learning.redoQueue(at(1)).map((item) => [item.kind, item.exerciseId]);
    expect(queued).toEqual(expect.arrayContaining([['remediation', walk.id], ['remediation', more.id], ['remediation', sumParsons.id]]));
    expect(learning.redoQueue(T0)).toHaveLength(0);
    learning.completeSubmission(walk, '[0]', pass, at(1));
    expect(learning.redoQueue(at(2)).map((item) => item.exerciseId)).not.toContain(walk.id);
  });

  it('builds the blank-editor starter from imports and signatures only', () => {
    const blank = learning.recodeStarter({ ...sum, starter: '' });
    expect(blank).toContain("import { strict } from 'node:assert';");
    expect(blank).toContain('export function sum(list) {');
    expect(blank).not.toMatch(/total|ZERO/);
    expect(learning.recodeStarter(more)).toBe('export const more = (a) => {\n  // your code here\n};\n');
    const ts = { ...sum, starter: '', language: 'ts', solution: 'export interface Item { id: number }\n\nexport function byId(items: Item[], id: number): Item | undefined {\n  return items.find((item) => item.id === id);\n}\n' };
    expect(learning.recodeStarter(ts)).toBe('export interface Item { id: number }\n\nexport function byId(items: Item[], id: number): Item | undefined {\n  // your code here\n}\n');
    // Fix-the-code exercises restart from their original (buggy) starter.
    const debug = { ...sum, format: 'debugging', starter: 'export function sum(list) {\n  return 0;\n}' };
    expect(learning.recodeStarter(debug)).toBe(debug.starter);
    const component = { ...sum, starter: '', solution: 'export default function Counter() {\n  const [n, setN] = useState(0);\n  return <button onClick={() => setN(n + 1)}>{n}</button>;\n}\n' };
    expect(learning.recodeStarter(component)).toBe('export default function Counter() {\n  // your code here\n}\n');
  });

  it('counts a streak day only for verified work since the switch, and keeps older days', () => {
    database.db.prepare("INSERT INTO learning_state (key, value_json) VALUES ('engineV2At', ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json").run(JSON.stringify('2026-06-01T00:00:00.000Z'));
    const insert = database.db.prepare('INSERT INTO submissions (exercise_id, submitted_at, answer, pass, assisted, result_json, verified) VALUES (?, ?, ?, 1, 1, ?, ?)');
    insert.run(c1.id, '2026-05-10T12:00:00.000Z', '"good"', '{}', 0); // before the switch: a card still counts
    insert.run(c1.id, '2026-07-10T12:00:00.000Z', '"good"', '{}', 0); // after: a lone card does not
    insert.run(q1.id, '2026-07-11T12:00:00.000Z', '0', '{}', 1); // after: a verified pass does
    const days = database.streakDays();
    expect(days).toContain(database.localDay('2026-05-10T12:00:00.000Z'));
    expect(days).not.toContain(database.localDay('2026-07-10T12:00:00.000Z'));
    expect(days).toContain(database.localDay('2026-07-11T12:00:00.000Z'));
  });
});
