import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

// Regression tests for the spaced-review scheduler (server/learning.ts). Scratch data dir only.
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'bootforge-scheduler-test-'));
const build = path.join(scratch, 'content');
fs.mkdirSync(build);

const code = (lesson, slug, extra = {}) => ({
  id: `sched/core/${lesson}/${slug}`, type: 'code', title: slug, prompt: `Implement ${slug} in ${lesson} with its own edge cases.`,
  difficulty: 2, xp: 10, hints: ['Check the input shape.'], explanation: 'Explanation.',
  language: 'js', starter: '', solution: `export const ${slug.replace(/-/g, '_')} = '${lesson}';`, tests: [{ name: 'works', code: 'assert.ok(mod);' }], ...extra,
});
const card = (lesson, slug, extra = {}) => code(lesson, slug, { type: 'flashcard', back: `Back of ${slug}`, solution: undefined, tests: undefined, hints: [], ...extra });
const essay = (lesson, slug, extra = {}) => code(lesson, slug, { type: 'written', format: 'incident', starter: '', rubric: [{ id: 'cause', label: 'Explain the cause' }], solution: 'Model answer.', tests: undefined, ...extra });

// "walk": a lesson solved top to bottom (B1).
const walk = ['one', 'two', 'three', 'four', 'five'].map((slug) => code('walk', slug));
walk[2] = code('walk', 'three', { type: 'output', code: 'console.log(1 + 2);', expected: '3', solution: '3' });
// "mixed": gradable + self-assessed exercises (B2, B3). The flashcard is a declared variant of the code task,
// which would make it the top-scoring review candidate if self-assessed work were still eligible.
const mixedCode = code('mixed', 'alpha');
const mixedOther = code('mixed', 'beta');
const mixedCard = card('mixed', 'card', { reviewOf: mixedCode.id });
const mixedEssay = essay('mixed', 'essay', { reviewOf: mixedCode.id });
// "selfonly": a lesson and a concept made only of self-assessed exercises (B3 fallback).
const soloCard = card('selfonly', 'solo-card', { skills: ['recall-only'] });
const soloEssay = essay('selfonly', 'solo-essay', { skills: ['recall-only', 'shared-idea'] });
// "rotate": 8 gradable exercises (two quick probes) plus a flashcard, for review rotation.
const rotate = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6'].map((slug) => code('rotate', slug));
rotate.push(code('rotate', 'r7', { type: 'output', code: 'console.log(7);', expected: '7', solution: '7' }));
rotate.push(code('rotate', 'r8', { type: 'output', code: 'console.log(8);', expected: '8', solution: '8' }));
rotate.push(card('rotate', 'r-card'));
// "quizzy": one code task, three quizzes and one fill: the fill must win as the retrieval probe.
const quizzy = [code('quizzy', 'q-code'), ...['q1', 'q2', 'q3'].map((slug) => code('quizzy', slug, { type: 'quiz', options: ['a', 'b', 'c', 'd'], answerIndex: 0, solution: undefined, tests: undefined })),
  code('quizzy', 'q-fill', { type: 'fill', template: 'const ___ = 1;', blanks: [['x']], mode: 'code', solution: undefined, tests: undefined })];
// "onlyquiz": a code task whose only other gradable exercise is a quiz (the fallback still works).
const onlyQuiz = [code('onlyquiz', 'oq-code'), code('onlyquiz', 'oq-quiz', { type: 'quiz', options: ['a', 'b'], answerIndex: 0, solution: undefined, tests: undefined })];
// "leech": three exercises, for repeated misses on one review task.
const leech = ['l1', 'l2', 'l3'].map((slug) => code('leech', slug));
// "pair": one gradable exercise next to one flashcard.
const pairCode = code('pair', 'gamma', { skills: ['shared-idea'] });
const pairCard = card('pair', 'pair-card');

fs.writeFileSync(path.join(build, 'sched.json'), JSON.stringify({
  id: 'sched', order: 1, title: 'Scheduler Course', description: 'Scheduler fixture', modules: [{ id: 'core', title: 'Core', lessons: [
    { id: 'walk', title: 'Walk', explanation: 'Walk.', exercises: walk },
    { id: 'mixed', title: 'Mixed', explanation: 'Mixed.', exercises: [mixedCode, mixedOther, mixedCard, mixedEssay] },
    { id: 'selfonly', title: 'Self only', explanation: 'Self.', exercises: [soloCard, soloEssay] },
    { id: 'pair', title: 'Pair', explanation: 'Pair.', exercises: [pairCode, pairCard] },
    { id: 'rotate', title: 'Rotate', explanation: 'Rotate.', exercises: rotate },
    { id: 'quizzy', title: 'Quizzy', explanation: 'Quizzy.', exercises: quizzy },
    { id: 'onlyquiz', title: 'Only quiz', explanation: 'Only quiz.', exercises: onlyQuiz },
    { id: 'leech', title: 'Leech', explanation: 'Leech.', exercises: leech },
  ] }],
}));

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
}, 120000);

afterAll(() => {
  database?.db.close();
  if (originalDataEnv === undefined) delete process.env.BOOTFORGE_DATA;
  else process.env.BOOTFORGE_DATA = originalDataEnv;
  if (originalContentEnv === undefined) delete process.env.BOOTFORGE_CONTENT;
  else process.env.BOOTFORGE_CONTENT = originalContentEnv;
  fs.rmSync(scratch, { recursive: true, force: true });
});

beforeEach(() => {
  database.db.exec(`DELETE FROM progress; DELETE FROM submissions; DELETE FROM reviews; DELETE FROM xp_events; DELETE FROM review_log; DELETE FROM retired_units; DELETE FROM tested_out;`);
});

const DAY = 86400000;
const t0 = new Date('2026-10-01T00:00:00.000Z');
const at = (days, minutes = 0) => new Date(t0.getTime() + days * DAY + minutes * 60000);
const pass = (extra = {}) => ({ pass: true, xpAwarded: 0, results: [], ...extra });
const fail = (extra = {}) => ({ pass: false, xpAwarded: 0, results: [], ...extra });
const review = (skillId) => database.allReviews().find((row) => row.skill_id === skillId);
const logRows = () => database.db.prepare('SELECT COUNT(*) AS n FROM review_log').get().n;
const xpTotal = () => database.db.prepare('SELECT COALESCE(SUM(xp), 0) AS n FROM xp_events').get().n;
const selfTypes = new Set(['flashcard', 'written']);
const typeOf = (id) => content.getExercise(id).type;

describe('B1: early passes of a review target', () => {
  it('solving a lesson in order clears nothing, keeps the interval and earns no review badge or XP', () => {
    const results = walk.map((exercise, i) => learning.completeSubmission(exercise, 'answer', pass(), at(0, i)));
    const first = review('sched/core/walk');
    expect(results.filter((result) => result.reviewCleared)).toHaveLength(0);
    expect(results.every((result) => result.reviewXp === undefined && result.xpAwarded === 10)).toBe(true);
    expect(logRows()).toBe(0);
    expect(database.reviewsCleared()).toBe(0);
    expect(xpTotal()).toBe(walk.length * 10);
    expect(insights.achievements().find((badge) => badge.id === 'review-1')).toMatchObject({ earned: false });
    // Still the review created by the first solve: the first rung of the ladder (2 days), counted from that solve.
    // (Wave C: the old first interval was 7 days; seat 5 C5 moved to 2 → 7 → 21 → 60 → 150.)
    expect(first.interval_days).toBe(learning.INTERVAL_LADDER[0]);
    expect(first.source_exercise_id).toBe(walk[0].id);
    const days = (Date.parse(first.due_at) - at(0, 0).getTime()) / DAY;
    expect(days).toBe(2);
  });

  it('retargets an early-passed review to a different exercise without touching its schedule', () => {
    learning.completeSubmission(walk[0], 'answer', pass(), at(0));
    const before = review('sched/core/walk');
    const target = walk.find((exercise) => exercise.id === before.exercise_id);
    const early = learning.completeSubmission(target, 'answer', pass(), at(1));
    const after = review('sched/core/walk');
    expect(early.reviewCleared).toBeUndefined();
    expect(early.xpAwarded).toBe(10);
    expect(after.exercise_id).not.toBe(target.id);
    expect(after).toMatchObject({ due_at: before.due_at, interval_days: before.interval_days, reason: before.reason, source_exercise_id: before.source_exercise_id });
    // A review is never the task that scheduled it.
    expect(after.exercise_id).not.toBe(after.source_exercise_id);
    expect(logRows()).toBe(0);
  });

  it('never leaves a review whose task is its own source, during or after a lesson walk', () => {
    walk.forEach((exercise, i) => {
      learning.completeSubmission(exercise, 'answer', pass(), at(0, i));
      for (const row of database.allReviews()) expect(row.exercise_id).not.toBe(row.source_exercise_id);
    });
    // Keep passing whatever is targeted, early: still never self-sourced, schedule untouched.
    const start = review('sched/core/walk');
    for (let i = 0; i < 8; i++) {
      const row = review('sched/core/walk');
      learning.completeSubmission(content.getExercise(row.exercise_id), 'answer', pass(), at(1, i));
      const next = review('sched/core/walk');
      expect(next.exercise_id).not.toBe(next.source_exercise_id);
      expect(next.exercise_id).not.toBe(row.exercise_id);
      expect(next).toMatchObject({ due_at: start.due_at, interval_days: start.interval_days });
    }
    expect(logRows()).toBe(0);
  });

  it('in a two-exercise lesson an early pass swaps source and task instead of self-sourcing', () => {
    learning.completeSubmission(mixedCode, 'answer', pass(), at(0));
    const before = review('sched/core/mixed');
    expect(before).toMatchObject({ source_exercise_id: mixedCode.id, exercise_id: mixedOther.id });
    learning.completeSubmission(mixedOther, 'answer', pass(), at(0, 1));
    expect(review('sched/core/mixed')).toMatchObject({ source_exercise_id: mixedOther.id, exercise_id: mixedCode.id, due_at: before.due_at, interval_days: before.interval_days });
  });

  it('rotates due reviews through the lesson instead of looping on two exercises', () => {
    const lesson = [...rotate];
    lesson.forEach((exercise, i) => learning.completeSubmission(exercise, 'answer', pass({ selfAssessed: selfTypes.has(exercise.type) }), at(0, i)));
    const N = 14;
    const targets = [];
    for (let i = 0; i < N; i++) {
      // Keep the unit on a short rung so the ladder's retirement does not end the walk early (tested below).
      database.db.prepare("UPDATE reviews SET interval_days = 2, long_clears = 0 WHERE skill_id = 'sched/core/rotate'").run();
      const row = review('sched/core/rotate');
      const result = learning.completeSubmission(content.getExercise(row.exercise_id), 'answer', pass(), new Date(Date.parse(row.due_at) + 1000));
      expect(result.reviewCleared).toBe(true);
      expect(row.exercise_id).not.toBe(row.source_exercise_id);
      targets.push(row.exercise_id);
    }
    const gradable = lesson.filter((exercise) => !selfTypes.has(exercise.type));
    expect(gradable).toHaveLength(8);
    expect(new Set(targets).size).toBeGreaterThanOrEqual(Math.min(N, gradable.length - 1));
    // Even rotation: no exercise is reviewed more than one time more often than any other.
    const counts = gradable.map((exercise) => targets.filter((id) => id === exercise.id).length);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
    expect(targets.some((id) => selfTypes.has(typeOf(id)))).toBe(false);
  });

  it('still clears a due review: log row, review XP and the next rung of the ladder', () => {
    learning.completeSubmission(walk[0], 'answer', pass(), at(0));
    const before = review('sched/core/walk');
    const target = walk.find((exercise) => exercise.id === before.exercise_id);
    const dueDay = new Date(Date.parse(before.due_at) + 1000);
    const cleared = learning.completeSubmission(target, 'answer', pass(), dueDay);
    expect(cleared).toMatchObject({ reviewCleared: true, reviewXp: learning.REVIEW_XP, xpAwarded: 10 + learning.REVIEW_XP });
    expect(logRows()).toBe(1);
    const after = review('sched/core/walk');
    expect(after.interval_days).toBe(7);
    expect(after.exercise_id).not.toBe(target.id);
    expect(insights.achievements().find((badge) => badge.id === 'review-1')).toMatchObject({ earned: true });
  });

  it('does not double the interval when scheduleReview is called directly for a not-yet-due target', () => {
    learning.scheduleReview(walk[0], true, false, at(0));
    const before = review('sched/core/walk');
    const target = walk.find((exercise) => exercise.id === before.exercise_id);
    for (let i = 1; i <= 3; i++) {
      const current = review('sched/core/walk');
      learning.scheduleReview(walk.find((exercise) => exercise.id === current.exercise_id), true, false, at(0, i));
    }
    expect(target).toBeDefined();
    expect(review('sched/core/walk')).toMatchObject({ due_at: before.due_at, interval_days: 2 });
  });
});

describe('B2: self-assessed passes are neutral', () => {
  it.each([['flashcard', () => mixedCard], ['written', () => mixedEssay]])('a passed %s leaves an existing review untouched', (_type, pick) => {
    learning.completeSubmission(mixedCode, 'answer', pass(), at(0));
    const before = review('sched/core/mixed');
    expect(before.interval_days).toBe(2);
    const result = learning.completeSubmission(pick(), 'easy', pass({ selfAssessed: true }), at(0, 5));
    expect(result).toMatchObject({ pass: true, mastery: 'assisted' });
    expect(review('sched/core/mixed')).toEqual(before);
    expect(database.allReviews().some((row) => /assisted work/.test(row.reason))).toBe(false);
  });

  it('a passed flashcard or written exercise schedules no review of its own', () => {
    learning.completeSubmission(mixedCard, 'easy', pass({ selfAssessed: true }), at(0));
    learning.completeSubmission(mixedEssay, 'essay', pass({ selfAssessed: true }), at(0, 1));
    expect(database.allReviews()).toEqual([]);
  });

  it('a failed flashcard still schedules next-day practice on a gradable exercise', () => {
    learning.completeSubmission(mixedCard, 'again', fail({ selfAssessed: true }), at(0));
    const row = review('sched/core/mixed');
    expect(row).toMatchObject({ interval_days: 1, due_at: at(1).toISOString(), reason: 'Revisit a skill from a failed attempt' });
    expect(selfTypes.has(typeOf(row.exercise_id))).toBe(false);
  });
});

describe('B3: self-assessed exercises are never review targets', () => {
  it('skips flashcard/written candidates even when they are the declared variant', () => {
    for (const [passed, assisted] of [[false, false], [true, true], [true, false]]) {
      database.db.exec('DELETE FROM reviews');
      learning.scheduleReview(mixedCode, passed, assisted, at(0));
      expect(review('sched/core/mixed').exercise_id).toBe(mixedOther.id);
    }
  });

  it('schedules no review when a skill has only self-assessed exercises', () => {
    learning.completeSubmission(soloCard, 'again', fail({ selfAssessed: true }), at(0));
    learning.completeSubmission(soloEssay, 'short', fail({ selfAssessed: true }), at(0, 1));
    expect(database.allReviews().filter((row) => row.skill_id !== 'shared-idea')).toEqual([]);
    database.db.exec('DELETE FROM reviews');
    // The only other exercise in the lesson is a flashcard, and the only other one in its concept is
    // written: no review rather than an unclearable one.
    learning.completeSubmission(pairCode, 'wrong', fail(), at(0, 2));
    learning.completeSubmission(pairCode, 'answer', pass(), at(0, 3));
    expect(database.allReviews()).toEqual([]);
  });

  it('a lesson without gradable exercises is still covered by a concept review after a miss', () => {
    learning.completeSubmission(soloEssay, 'short', fail({ selfAssessed: true }), at(0));
    expect(database.allReviews().map((row) => [row.skill_id, row.exercise_id, row.interval_days])).toEqual([['shared-idea', pairCode.id, 1]]);
  });

  it('every review produced by mixed activity can be cleared', () => {
    const all = [mixedCode, mixedOther, mixedCard, mixedEssay, soloCard, soloEssay, pairCode, pairCard, ...walk];
    all.forEach((exercise, i) => learning.completeSubmission(exercise, 'x', i % 3 ? pass({ selfAssessed: selfTypes.has(exercise.type) }) : fail({ selfAssessed: selfTypes.has(exercise.type) }), at(0, i)));
    const rows = database.allReviews();
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.filter((row) => selfTypes.has(typeOf(row.exercise_id)))).toEqual([]);
  });

  it('repairs a stored review that targets a self-assessed exercise', () => {
    const stuck = { skill_id: 'sched/core/mixed', source_exercise_id: mixedCode.id, exercise_id: mixedCard.id, due_at: at(-2).toISOString(), interval_days: 7, reason: 'Keep an independently solved skill fresh' };
    database.saveReview(stuck);
    const result = learning.completeSubmission(mixedCard, 'easy', pass({ selfAssessed: true }), at(0));
    expect(result.reviewCleared).toBeUndefined();
    expect(logRows()).toBe(0);
    const repaired = review('sched/core/mixed');
    expect(selfTypes.has(typeOf(repaired.exercise_id))).toBe(false);
    expect(repaired).toMatchObject({ due_at: stuck.due_at, interval_days: 7, reason: stuck.reason });
    // With no gradable exercise to move to, the unclearable review is dropped.
    database.saveReview({ ...stuck, skill_id: 'sched/core/selfonly', source_exercise_id: soloEssay.id, exercise_id: soloCard.id });
    learning.completeSubmission(soloCard, 'easy', pass({ selfAssessed: true }), at(0, 1));
    expect(review('sched/core/selfonly')).toBeUndefined();
  });
});

describe('K: skill catalog membership', () => {
  it('lists each exercise once per skill', () => {
    const catalog = learning.skillCatalog();
    expect(catalog.get('sched/core').exercises).toHaveLength(22 + quizzy.length + onlyQuiz.length + leech.length);
    expect(catalog.get('recall-only').exercises.map((exercise) => exercise.id)).toEqual([soloCard.id, soloEssay.id]);
    for (const skill of catalog.values()) expect(new Set(skill.exercises).size).toBe(skill.exercises.length);
  });
});

describe('C5: interval ladder, retirement, leeches, probe formats', () => {
  const clearDue = (unit) => {
    const row = review(unit);
    return learning.completeSubmission(content.getExercise(row.exercise_id), 'answer', pass(), new Date(Date.parse(row.due_at) + 1000));
  };

  it('climbs 2 → 7 → 21 → 60 → 150 days on independent clears, then retires the unit after two long clears', () => {
    learning.completeSubmission(walk[0], 'answer', pass(), at(0));
    const rungs = [review('sched/core/walk').interval_days];
    for (let i = 0; i < 4; i++) { expect(clearDue('sched/core/walk').reviewCleared).toBe(true); rungs.push(review('sched/core/walk').interval_days); }
    expect(rungs).toEqual([2, 7, 21, 60, 150]);
    expect(review('sched/core/walk').long_clears).toBe(1); // the clear made at 60 days
    const due = review('sched/core/walk');
    const days = (Date.parse(due.due_at) - Date.parse(database.db.prepare('SELECT MAX(cleared_at) AS t FROM review_log').get().t)) / DAY;
    expect(Math.abs(days - 150)).toBeLessThanOrEqual(7); // ±5% spread on the long rungs
    // Second long clear (at 150 days): retired, no review left.
    expect(clearDue('sched/core/walk').reviewCleared).toBe(true);
    expect(review('sched/core/walk')).toBeUndefined();
    expect(database.retiredUnits().has('sched/core/walk')).toBe(true);
    // Passing more of the lesson keeps it quiet...
    learning.completeSubmission(walk[3], 'answer', pass(), at(400));
    expect(review('sched/core/walk')).toBeUndefined();
    // ...and any later miss resurrects it with a next-day review.
    learning.completeSubmission(walk[4], 'wrong', fail(), at(401));
    expect(database.retiredUnits().has('sched/core/walk')).toBe(false);
    expect(review('sched/core/walk')).toMatchObject({ interval_days: 1 });
  });

  it('prefers fill, output and code over quizzes as the retrieval probe, using a quiz only as the fallback', () => {
    learning.completeSubmission(quizzy[0], 'answer', pass(), at(0));
    expect(typeOf(review('sched/core/quizzy').exercise_id)).toBe('fill');
    learning.completeSubmission(onlyQuiz[0], 'answer', pass(), at(0, 1));
    expect(typeOf(review('sched/core/onlyquiz').exercise_id)).toBe('quiz');
  });

  it('turns three missed days on a review task into a re-read item that clears only after the lesson is opened', () => {
    learning.completeSubmission(leech[0], 'wrong', fail(), at(0));
    const target = () => content.getExercise(review('sched/core/leech').exercise_id);
    // Several misses on one day count once (iterating on code is normal).
    learning.completeSubmission(target(), 'wrong', fail(), at(1));
    learning.completeSubmission(target(), 'wrong', fail(), at(1, 5));
    expect(review('sched/core/leech')).toMatchObject({ kind: 'exercise', miss_streak: 1 });
    learning.completeSubmission(target(), 'wrong', fail(), at(2));
    expect(review('sched/core/leech').miss_streak).toBe(2);
    learning.completeSubmission(target(), 'wrong', fail(), at(3));
    const leechRow = review('sched/core/leech');
    expect(leechRow).toMatchObject({ kind: 'reread', opened_at: null, miss_streak: 3 });
    expect(learning.rereadItems(at(3, 1))).toMatchObject([{ skillId: 'sched/core/leech', opened: false, lessonUrl: '/lesson/sched/core/leech' }]);
    // Not an exercise in the daily queue until the lesson is re-read.
    expect(learning.dueReviews(at(3, 1)).some((item) => item.skillId === 'sched/core/leech')).toBe(false);
    // Passing the probe before opening the lesson clears nothing.
    const probe = content.getExercise(leechRow.exercise_id);
    expect(learning.completeSubmission(probe, 'answer', pass(), at(3, 2)).reviewCleared).toBeUndefined();
    expect(review('sched/core/leech').kind).toBe('reread');
    // Opening the lesson, then passing a probe, clears it and puts the unit back on the first rung.
    expect(learning.markRereadOpened('sched', 'core', 'leech', at(3, 3))).toBe(1);
    const again = content.getExercise(review('sched/core/leech').exercise_id);
    const cleared = learning.completeSubmission(again, 'answer', pass(), at(3, 4));
    expect(cleared).toMatchObject({ reviewCleared: true, rereadCleared: true });
    expect(review('sched/core/leech')).toMatchObject({ kind: 'exercise', interval_days: 2, miss_streak: 0 });
  });

  it('an independent clear resets the leech counter', () => {
    learning.completeSubmission(leech[0], 'wrong', fail(), at(0));
    const target = () => content.getExercise(review('sched/core/leech').exercise_id);
    learning.completeSubmission(target(), 'wrong', fail(), at(1));
    learning.completeSubmission(target(), 'wrong', fail(), at(2));
    expect(review('sched/core/leech').miss_streak).toBe(2);
    learning.completeSubmission(target(), 'answer', pass(), at(3, 0));
    expect(review('sched/core/leech')).toMatchObject({ kind: 'exercise', miss_streak: 0 });
  });

  it('groups due reviews by task, so one exercise with several units is one card', () => {
    database.saveReview({ skill_id: 'sched/core/pair', source_exercise_id: pairCard.id, exercise_id: pairCode.id, due_at: at(-1).toISOString(), reason: 'r', interval_days: 1 });
    database.saveReview({ skill_id: 'shared-idea', source_exercise_id: soloEssay.id, exercise_id: pairCode.id, due_at: at(-1).toISOString(), reason: 'r', interval_days: 1 });
    const groups = learning.dueReviewGroups(at(0));
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ exerciseId: pairCode.id, covers: ['Pair', 'Shared Idea'] });
  });
});
