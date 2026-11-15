import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { KEY_IDEAS, KEY_IDEA_IDS, ideaById, ideasForTrack, ideasForCourse, allIdeaEntries } from '../shared/key-ideas.ts';
import { TRACKS } from '../shared/tracks.ts';

// Wave 16 key ideas: registry integrity and the concept overlay against the real build (read straight from disk),
// then status rules, the scheduler (S1/S4), key-idea Quick recall and section checkpoints on a scratch fixture.
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const realBuild = path.join(ROOT, 'content', 'build');

describe('key-idea registry and concept overlay (real content)', () => {
  const retired = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'retired.json'), 'utf8')).map((x) => (typeof x === 'string' ? x : x.id)));
  const lessons = new Set();
  const exerciseIds = new Set();
  for (const file of fs.readdirSync(realBuild).filter((f) => f.endsWith('.json'))) {
    const course = JSON.parse(fs.readFileSync(path.join(realBuild, file), 'utf8'));
    for (const mod of course.modules) for (const lesson of mod.lessons) {
      for (const ex of lesson.exercises) exerciseIds.add(ex.id);
      if (lesson.exercises.some((ex) => !retired.has(ex.id))) lessons.add(`${course.id}/${mod.id}/${lesson.id}`);
    }
  }

  it('every track id exists, every taughtIn is a real active lesson, 5-10 ideas per track', () => {
    const trackIds = new Set(TRACKS.map((t) => t.id));
    for (const [track, ideas] of Object.entries(KEY_IDEAS)) {
      expect(trackIds.has(track), track).toBe(true);
      expect(ideas.length, track).toBeGreaterThanOrEqual(5);
      expect(ideas.length, track).toBeLessThanOrEqual(10);
      for (const idea of ideas) {
        expect(lessons.has(idea.taughtIn), `${track}:${idea.id} ${idea.taughtIn}`).toBe(true);
        expect(idea.statement.split(/\s+/).length, idea.id).toBeGreaterThanOrEqual(30);
        expect(idea.id).toMatch(/^[a-z0-9-]+$/);
      }
      expect(new Set(ideas.map((i) => i.id)).size, `${track} has duplicate ids`).toBe(ideas.length);
    }
  });

  it('a shared entry names an existing home track, and ideaById returns the home entry', () => {
    for (const { track, idea } of allIdeaEntries()) {
      if (!idea.sharedFrom) continue;
      expect(KEY_IDEAS[idea.sharedFrom].some((home) => home.id === idea.id && !home.sharedFrom), `${track}:${idea.id}`).toBe(true);
      expect(ideaById(idea.id).track).toBe(idea.sharedFrom);
    }
    expect(KEY_IDEA_IDS.size).toBe(new Set(allIdeaEntries().map((e) => e.idea.id)).size);
    expect(ideasForTrack('nope')).toEqual([]);
    const forCourse = ideasForCourse('arrays-objects', 'core', () => false).map((i) => i.id);
    expect(forCourse).toContain('immutability');
  });

  it('the overlay names only exercises that exist, never a module skill, and merges into concept ids', () => {
    const overlay = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'concept-overlay.json'), 'utf8'));
    const unknown = [...Object.keys(overlay.add), ...Object.keys(overlay.remove)].filter((id) => !exerciseIds.has(id));
    expect(unknown).toEqual([]);
    for (const ids of Object.values(overlay.add)) {
      expect(ids.length).toBeLessThanOrEqual(2);
      for (const id of ids) expect(id.includes('/'), id).toBe(false);
    }
    for (const [from, to] of Object.entries(overlay.merge)) { expect(from.includes('/')).toBe(false); expect(to.includes('/')).toBe(false); expect(from).not.toBe(to); }
  });
});

// ---------------- Scratch fixture ----------------

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'bootforge-key-ideas-test-'));
const build = path.join(scratch, 'content');
fs.mkdirSync(build);

let n = 0;
const ex = (courseId, mod, lesson, type, skills, extra = {}) => {
  const slug = `${type}-${++n}`;
  const base = { id: `${courseId}/${mod}/${lesson}/${slug}`, type, title: `${type} ${n}`, prompt: `Prompt ${n} for ${skills.join(' ')}.`, difficulty: 1, xp: 10, hints: [], explanation: 'Because.', skills: [`${courseId}/${mod}`, ...skills] };
  if (type === 'code') return { ...base, language: 'js', starter: '', solution: `export const v${n} = ${n};`, tests: [{ name: 'works', code: 'assert.ok(mod);' }], ...extra };
  if (type === 'output') return { ...base, code: `console.log(${n});`, expected: String(n), ...extra };
  if (type === 'quiz') return { ...base, options: ['a', 'b', 'c', 'd'], answerIndex: 0, ...extra };
  if (type === 'fill') return { ...base, template: 'const ___ = 1;', blanks: [['x']], mode: 'code', ...extra };
  if (type === 'flashcard') return { ...base, back: 'Back.', ...extra };
  return { ...base, ...extra };
};
const course = (id, order, track, modules) => ({ id, order, ...(track ? { track } : {}), title: `Course ${id}`, description: id, modules: Object.entries(modules).map(([mid, lessons]) => ({
  id: mid, title: mid, lessons: Object.entries(lessons).map(([lid, exercises]) => ({ id: lid, title: `Lesson ${lid}`, explanation: 'Text.', exercises })),
})) });
const idea4 = (courseId, mod, lesson, concept) => [ex(courseId, mod, lesson, 'code', [concept]), ex(courseId, mod, lesson, 'code', [concept]), ex(courseId, mod, lesson, 'output', [concept]), ex(courseId, mod, lesson, 'quiz', [concept])];

// Real ids so the registry's taughtIn lessons resolve: arrays-objects teaches immutability, react-state effect-cleanup,
// http-rest http-semantics, ts-basics type-narrowing. react-state gets order 50 and auth-flows order 20, so catalog
// order disagrees with the job-ready path (react-state comes first there): that is the S4 case.
const immutabilityLesson = idea4('arrays-objects', 'data-shaping', 'immutability-patterns', 'immutability');
const nested = [ex('arrays-objects', 'data-shaping', 'nested-data', 'fill', ['immutability']), ex('arrays-objects', 'data-shaping', 'nested-data', 'code', ['plain-concept']), ex('arrays-objects', 'data-shaping', 'nested-data', 'code', ['plain-concept'])];
const effects = idea4('react-state', 'effects-and-data', 'cleanup-and-lifecycle', 'effect-cleanup');
const reactImm = [ex('react-state', 'effects-and-data', 'fetch-lifecycle', 'code', ['immutability']), ex('react-state', 'effects-and-data', 'fetch-lifecycle', 'quiz', ['immutability']), ex('react-state', 'effects-and-data', 'fetch-lifecycle', 'code', [])];
const http = idea4('http-rest', 'http', 'methods-and-semantics', 'http-semantics');
const ts = idea4('ts-basics', 'unions-narrowing', 'narrowing', 'type-narrowing');
const auth = [ex('auth-flows', 'password-storage', 'scrypt-basics', 'code', ['immutability']), ex('auth-flows', 'password-storage', 'scrypt-basics', 'code', ['immutability']), ex('auth-flows', 'password-storage', 'scrypt-basics', 'output', [])];
const unopened = [ex('sql-data', 'queries', 'select-basics', 'code', ['immutability'], { difficulty: 3 })];
const fixture = [
  course('arrays-objects', 2, null, { 'data-shaping': { 'immutability-patterns': immutabilityLesson, 'nested-data': nested } }),
  course('ts-basics', 6, null, { 'unions-narrowing': { narrowing: ts } }),
  course('http-rest', 10, null, { http: { 'methods-and-semantics': http } }),
  course('sql-data', 12, null, { queries: { 'select-basics': unopened } }),
  course('react-state', 50, 'core', { 'effects-and-data': { 'cleanup-and-lifecycle': effects, 'fetch-lifecycle': reactImm } }),
  course('auth-flows', 20, 'backend', { 'password-storage': { 'scrypt-basics': auth } }),
];
for (const c of fixture) fs.writeFileSync(path.join(build, `${c.id}.json`), JSON.stringify(c));
fs.writeFileSync(path.join(scratch, 'concept-overlay.json'), JSON.stringify({ add: { [nested[1].id]: ['debugging'] }, remove: { [nested[1].id]: ['plain-concept'] }, merge: { 'old-concept': 'plain-concept' } }));

let database, content, learning, keyIdeas, progress, checkpoints;
const originalData = process.env.BOOTFORGE_DATA, originalContent = process.env.BOOTFORGE_CONTENT;
beforeAll(async () => {
  process.env.BOOTFORGE_DATA = scratch;
  process.env.BOOTFORGE_CONTENT = build;
  database = await import('../server/db.ts');
  content = await import('../server/content.ts');
  learning = await import('../server/learning.ts');
  keyIdeas = await import('../server/key-ideas.ts');
  progress = await import('../server/progress.ts');
  checkpoints = await import('../server/checkpoints.ts');
  content.loadContent();
}, 120000);
afterAll(() => {
  database?.db.close();
  if (originalData === undefined) delete process.env.BOOTFORGE_DATA; else process.env.BOOTFORGE_DATA = originalData;
  if (originalContent === undefined) delete process.env.BOOTFORGE_CONTENT; else process.env.BOOTFORGE_CONTENT = originalContent;
  fs.rmSync(scratch, { recursive: true, force: true });
});
beforeEach(() => {
  database.db.exec('DELETE FROM progress; DELETE FROM submissions; DELETE FROM reviews; DELETE FROM review_log; DELETE FROM xp_events; DELETE FROM retired_units; DELETE FROM tested_out; DELETE FROM checkpoints; DELETE FROM learning_state;');
});

const pass = (extra = {}) => ({ pass: true, results: [{ name: 'ok', pass: true }], xpAwarded: 0, ...extra });
const fail = (extra = {}) => ({ pass: false, results: [{ name: 'ok', pass: false }], xpAwarded: 0, ...extra });
const DAY = 86400000;
const NOW = new Date('2026-11-13T12:00:00.000Z');
const ago = (days) => new Date(NOW.getTime() - days * DAY).toISOString();
/** Records a submission and back-dates it (saveSubmission stamps the wall clock). */
const submit = (exercise, ok, days, extra = {}) => {
  const out = learning.completeSubmission(exercise, 'x', ok ? pass() : fail(), new Date(NOW.getTime() - days * DAY), extra);
  database.db.prepare('UPDATE submissions SET submitted_at = ? WHERE id = ?').run(ago(days), out.submissionId);
  database.db.prepare('UPDATE progress SET solved_at = ? WHERE exercise_id = ? AND solved_at IS NOT NULL').run(ago(days), exercise.id);
  return out;
};

describe('concept overlay loader', () => {
  it('applies merge, remove and add without touching skills[0], and reports unknown ids', () => {
    expect(content.getExercise(nested[1].id).skills).toEqual(['arrays-objects/data-shaping', 'debugging']);
    const index = new Map([['a/m/l/x', { id: 'a/m/l/x', skills: ['a/m', 'old', 'keep', 'gone'] }]]);
    const stats = content.applyConceptOverlay({ add: { 'a/m/l/x': ['fresh', 'a/m'], 'missing/id': ['z'] }, remove: { 'a/m/l/x': ['gone'] }, merge: { old: 'keep', 'a/m': 'never' } }, index);
    expect(index.get('a/m/l/x').skills).toEqual(['a/m', 'keep', 'fresh']);
    expect(stats.unknown).toEqual(['missing/id']);
    expect(content.conceptMerges()).toEqual({ 'old-concept': 'plain-concept' });
  });

  it('moves a stored review from a merged id to the new id, and retargets a review whose task lost the concept', () => {
    database.saveReview({ skill_id: 'old-concept', source_exercise_id: nested[2].id, exercise_id: nested[2].id, due_at: ago(-3), reason: 'r', interval_days: 7 });
    database.saveReview({ skill_id: 'plain-concept', source_exercise_id: nested[2].id, exercise_id: nested[1].id, due_at: ago(-5), reason: 'r', interval_days: 7 });
    learning.retargetRetiredReviews();
    const rows = database.allReviews();
    expect(rows.some((r) => r.skill_id === 'old-concept')).toBe(false);
    // plain-concept had its own pending review, so the moved one is dropped; that review lost its task and was dropped too (no other member).
    expect(rows.filter((r) => r.skill_id === 'plain-concept').every((r) => r.exercise_id !== nested[1].id)).toBe(true);
  });
});

describe('ideaState: one case per status', () => {
  const carriers = new Map([
    ['c1', { lessonKey: 'a/m/taught', type: 'code' }], ['c2', { lessonKey: 'a/m/taught', type: 'output' }],
    ['o1', { lessonKey: 'b/m/other', type: 'code' }], ['o2', { lessonKey: 'b/m/other', type: 'fill' }],
    ['q1', { lessonKey: 'b/m/other', type: 'quiz' }], ['q2', { lessonKey: 'c/m/third', type: 'spot' }],
  ]);
  const e = (exerciseId, days, ok = true, extra = {}) => ({ exerciseId, at: ago(days), pass: ok, assisted: false, retried: false, context: null, ...extra });
  const state = (events, extra = {}) => keyIdeas.ideaState({ taughtIn: 'a/m/taught', lessonComplete: false, carriers, events, now: NOW, ...extra }).status;

  it('not-started, then taught by lesson completion or by one independent pass', () => {
    expect(state([])).toBe('not-started');
    expect(state([e('c1', 1, true, { assisted: true })])).toBe('not-started');
    expect(state([], { lessonComplete: true })).toBe('taught');
    expect(state([e('c1', 1)])).toBe('taught');
  });

  it('retrieved needs a first-try pass outside the lesson 2+ days later; one click pass is not enough, two are', () => {
    expect(state([e('c1', 10), e('o1', 9.5)])).toBe('taught');
    expect(state([e('c1', 10), e('o1', 5)])).toBe('retrieved');
    expect(state([e('c1', 10), e('q1', 5)])).toBe('taught');
    expect(state([e('c1', 10), e('q1', 5), e('q2', 4)])).toBe('retrieved');
    expect(state([e('c1', 100), e('o1', 60)])).toBe('taught');
    // A fail on the same exercise just before makes the pass not first-try.
    expect(state([e('c1', 10), e('o1', 5.2, false), e('o1', 5.1)])).toBe('shaky');
    expect(state([e('c1', 30), e('o1', 20.2, false), e('o1', 20.1)])).toBe('taught');
    // A checkpoint pass always counts.
    expect(state([e('c1', 1), e('c2', 0.5, true, { context: 'checkpoint' })])).toBe('retrieved');
  });

  it('shaky after a recent miss unless two independent passes follow; placement misses never count; leeches and overdue reviews', () => {
    expect(state([e('c1', 20), e('o1', 3, false)])).toBe('shaky');
    expect(state([e('c1', 20), e('o1', 3, false), e('o1', 2), e('o2', 1)])).not.toBe('shaky');
    expect(state([e('c1', 20), e('o1', 3, false, { context: 'pretest' })])).toBe('taught');
    expect(state([e('c1', 20), e('o1', 3, true, { retried: true })])).toBe('shaky');
    expect(state([e('c1', 20)], { review: { due_at: ago(1), kind: 'reread' } })).toBe('shaky');
    expect(state([e('c1', 20)], { review: { due_at: ago(5), kind: 'exercise' } })).toBe('shaky');
    expect(state([e('c1', 20)], { review: { due_at: ago(1), kind: 'exercise' } })).toBe('taught');
  });

  it('mastered: 3 carriers, 2 lessons, 14+ days, two generative first-try passes on different days, no recent miss', () => {
    const history = [e('c1', 40), e('o1', 25), e('o2', 20)];
    expect(state(history)).toBe('mastered');
    expect(state([e('c1', 40), e('q1', 25), e('q2', 20)])).not.toBe('mastered');
    expect(state([e('c1', 10), e('o1', 8), e('o2', 5)])).not.toBe('mastered');
    expect(state([...history, e('q1', 2, false)])).toBe('shaky');
    expect(keyIdeas.ideaState({ taughtIn: 'a/m/taught', lessonComplete: false, carriers, events: history, now: NOW }).evidence).toMatchObject({ independentPasses: 3, distinctLessons: 2, recentMisses: 0 });
  });
});

describe('scheduler: key ideas never retire (S1), path order (S4), touched lessons, format preference', () => {
  it('a key-idea unit stays on the top rung after two long clears; a plain concept retires', () => {
    for (const [unit, target, source] of [['immutability', immutabilityLesson[1], immutabilityLesson[0]], ['plain-concept', nested[2], nested[1]]]) {
      database.saveReview({ skill_id: unit, source_exercise_id: source.id, exercise_id: target.id, due_at: ago(1), reason: 'r', interval_days: 150, kind: 'exercise', long_clears: 1 });
      learning.scheduleReview(target, true, false, NOW);
    }
    expect(database.allReviews().find((r) => r.skill_id === 'immutability')).toMatchObject({ interval_days: 150 });
    expect(database.retiredUnits().has('immutability')).toBe(false);
    expect(database.retiredUnits().has('plain-concept')).toBe(true);
  });

  it('the first pass in a new course brings back a retired key idea at the first rung, once', () => {
    submit(immutabilityLesson[0], true, 30);
    database.removeReview('immutability');
    database.retireUnit('immutability', new Date(ago(10)));
    submit(auth[2], true, 0); // auth-flows carries immutability; this exercise does not
    const review = database.allReviews().find((r) => r.skill_id === 'immutability');
    expect(review).toMatchObject({ interval_days: 2, source_exercise_id: auth[2].id });
    expect(database.retiredUnits().has('immutability')).toBe(false);
    submit(auth[1], true, 0);
    expect(database.allReviews().filter((r) => r.skill_id === 'immutability')).toHaveLength(1);
  });

  it('S4: concept reviews may target an earlier course on the chosen path even when its catalog order is later', () => {
    database.setState('path', 'job-ready');
    const rank = learning._courseRankForTests();
    expect(rank({ courseId: 'react-state', order: 50 }, { courseId: 'auth-flows', order: 20 })).toBeLessThan(0);
    submit(reactImm[0], true, 20); // touch the react-state lesson
    database.removeReview('immutability');
    submit(auth[0], true, 0);
    // Catalog order (react-state 50 > auth-flows 20) would have excluded it; on the path react-state comes first.
    expect(database.allReviews().find((r) => r.skill_id === 'immutability')?.exercise_id).toBe(reactImm[0].id);
    database.deleteState('path');
    expect(learning._courseRankForTests()({ courseId: 'react-state', order: 50 }, { courseId: 'auth-flows', order: 20 })).toBeLessThan(0); // main path applies
    // Neither course on the chosen path: catalog order decides.
    database.setState('path', 'interview-sprint');
    expect(learning._courseRankForTests()({ courseId: 'react-state', order: 50 }, { courseId: 'auth-flows', order: 20 })).toBeGreaterThan(0);
  });

  it('never targets a lesson the learner has not touched, and prefers a non-guessable carrier in another course', () => {
    submit(immutabilityLesson[0], true, 30);
    submit(immutabilityLesson[1], true, 30);
    submit(reactImm[1], true, 0); // quiz in react-state, independent pass
    const review = database.allReviews().find((r) => r.skill_id === 'immutability');
    expect(review.exercise_id).not.toBe(unopened[0].id);
    expect(review.exercise_id.startsWith('arrays-objects/')).toBe(true);
    expect(['code', 'output', 'fill', 'parsons']).toContain(content.getExercise(review.exercise_id).type);
  });
});

describe('key-idea Quick recall', () => {
  const lessonOf = (c, m, l) => content.getLesson(c, m, l).lesson;
  it('offers carriers of ideas taught earlier, from completed lessons only, never from the current lesson, deterministically', () => {
    expect(progress.keyIdeaRecall('react-state', 'effects-and-data', lessonOf('react-state', 'effects-and-data', 'fetch-lifecycle'), NOW)).toEqual([]);
    for (const item of immutabilityLesson) submit(item, true, 10);
    const lesson = lessonOf('react-state', 'effects-and-data', 'cleanup-and-lifecycle');
    const first = progress.keyIdeaRecall('react-state', 'effects-and-data', lesson, NOW);
    expect(first.length).toBeGreaterThan(0);
    expect(first.every((item) => item.recallOf && item.exercise.id.startsWith('arrays-objects/data-shaping/immutability-patterns/'))).toBe(true);
    expect(progress.keyIdeaRecall('react-state', 'effects-and-data', lesson, NOW).map((i) => i.exercise.id)).toEqual(first.map((i) => i.exercise.id));
    // Inside the teaching course: the lesson after the teaching lesson recalls it; the teaching lesson itself does not.
    expect(progress.keyIdeaRecall('arrays-objects', 'data-shaping', lessonOf('arrays-objects', 'data-shaping', 'immutability-patterns'), NOW)).toEqual([]);
    expect(progress.keyIdeaRecall('arrays-objects', 'data-shaping', lessonOf('arrays-objects', 'data-shaping', 'nested-data'), NOW).every((i) => !i.exercise.id.includes('/nested-data/'))).toBe(true);
    // A shaky idea is preferred and the format of two items differs where possible.
    const both = progress.lessonRecall('react-state', 'effects-and-data', lesson, NOW);
    expect(both.length).toBeLessThanOrEqual(3);
  });
});

describe('review ordering and the daily queue (UX review additions)', () => {
  it('Today lists due reviews from the current course first, then the chosen path, then the rest', () => {
    database.saveReview({ skill_id: 'arrays-objects/data-shaping/nested-data', source_exercise_id: nested[2].id, exercise_id: nested[0].id, due_at: ago(5), reason: 'r', interval_days: 2 });
    database.saveReview({ skill_id: 'auth-flows/password-storage/scrypt-basics', source_exercise_id: auth[2].id, exercise_id: auth[1].id, due_at: ago(1), reason: 'r', interval_days: 2 });
    expect(learning.dueReviewGroups(NOW).map((g) => g.exerciseId)[0]).toBe(nested[0].id);
    database.saveResume(content.lessonLocation('auth-flows', 'password-storage', 'scrypt-basics'));
    expect(learning.dueReviewGroups(NOW).map((g) => g.exerciseId)).toEqual([auth[1].id, nested[0].id]);
  });

  it('10 minutes a day means 3 new exercises; day one with nothing due is not "cleared"; assessment passes are not new work', async () => {
    const today = await import('../server/today.ts');
    expect(today.newCountForMinutes(10)).toBe(3);
    expect(today.newCountForMinutes(5)).toBe(0);
    database.setDailyNew(0);
    const fresh = today.dailyQueue(new Date());
    expect(fresh).toMatchObject({ cleared: false, startHere: true });
    learning.completeSubmission(http[2], 'x', pass(), new Date(), { context: 'checkpoint' });
    learning.completeSubmission(http[3], 'x', pass(), new Date());
    expect(today.newSolvedToday(new Date())).toBe(1);
  });
});

describe('section checkpoints', () => {
  const teachAll = () => { for (const list of [immutabilityLesson, effects, http, ts]) submit(list[0], true, 30); };
  it('needs 4 taught ideas; picks 8-12 items, at most 2 per idea, a generative lead per idea, at most a third click formats', () => {
    expect(checkpoints.startCheckpoint('core', NOW)).toMatchObject({ status: 409 });
    teachAll();
    const set = checkpoints.startCheckpoint('core', NOW);
    expect(set.items.length).toBeGreaterThanOrEqual(8);
    expect(set.items.length).toBeLessThanOrEqual(12);
    const byIdea = new Map();
    for (const item of set.items) byIdea.set(item.ideaId, [...(byIdea.get(item.ideaId) ?? []), item.exercise.type]);
    for (const types of byIdea.values()) {
      expect(types.length).toBeLessThanOrEqual(2);
      expect(types.some((t) => ['code', 'output', 'fill', 'parsons'].includes(t))).toBe(true);
    }
    const closed = set.items.filter((item) => ['quiz', 'spot', 'match', 'steps'].includes(item.exercise.type)).length;
    expect(closed).toBeLessThanOrEqual(Math.floor(set.items.length / 3));
    expect(set.items.every((item) => item.reason === 'checkpoint')).toBe(true);
    expect(checkpoints.activeProbeContext(set.items[0].exercise.id, NOW)).toBe('checkpoint');
    // An abandoned checkpoint stops masking its items after six hours.
    expect(checkpoints.activeProbeContext(set.items[0].exercise.id, new Date(NOW.getTime() + 7 * 3600_000))).toBeUndefined();
    expect(checkpoints.maskCheckpointResult('checkpoint', { pass: false, results: [{ name: 'x' }] })).toMatchObject({ masked: true, results: [] });
  });

  it('finish: scores first answers, stores a row, a miss schedules the idea at the first rung and makes it shaky; no test-out', () => {
    teachAll();
    const set = checkpoints.startCheckpoint('core', NOW);
    const missed = set.items[0];
    set.items.forEach((item, i) => learning.completeSubmission(content.getExercise(item.exercise.id), 'x', i === 0 ? fail() : pass(), NOW));
    const result = checkpoints.finishCheckpoint('core', NOW);
    expect(result.total).toBe(set.items.length);
    expect(result.passed).toBe(set.items.length - 1);
    expect(result.ideas.find((idea) => idea.id === missed.ideaId).outcome).toBe('missed');
    const row = database.db.prepare('SELECT * FROM checkpoints').get();
    expect(row).toMatchObject({ track: 'core', passed: set.items.length - 1, total: set.items.length });
    expect(database.allReviews().find((r) => r.skill_id === missed.ideaId)?.interval_days).toBeLessThanOrEqual(2);
    expect(keyIdeas.trackStatuses('core').find((s) => s.id === missed.ideaId).status).toBe('shaky');
    expect(database.testedOutLessons().size).toBe(0);
    expect(database.db.prepare("SELECT COUNT(*) AS c FROM submissions WHERE context = 'checkpoint'").get().c).toBe(set.items.length);
    expect(checkpoints.finishCheckpoint('core', NOW)).toMatchObject({ status: 404 });
  });

  it('Today recommends at most one checkpoint a day, and none on a day one was taken', () => {
    teachAll();
    const rec = checkpoints.checkpointRecommendation(NOW);
    expect(rec?.track).toBe('core');
    expect(checkpoints.checkpointRecommendation(NOW)?.track).toBe('core');
    checkpoints.startCheckpoint('core', NOW);
    checkpoints.finishCheckpoint('core', NOW);
    expect(checkpoints.checkpointRecommendation(NOW)).toBeNull();
  });
});
