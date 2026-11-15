import { getCourses, toPublic } from './content.ts';
import { db, allProgress, allReviews, activityDays, stats, reviewsCleared, retiredUnits, type ProgressRow } from './db.ts';
import { dueReviews } from './learning.ts';
import { isRetired, courseStates as completionStates } from './completion.ts';
import { pickProbes, probeCandidates } from './probes.ts';
import { LAB_MODULE_ID } from '../shared/paths.ts';
import type { Achievement, ActivityStats, CourseProgress, Exercise, ExerciseType, PracticeItem, PracticeMode, PracticeSet } from '../shared/types.ts';

interface Located { exercise: Exercise; courseId: string; courseTitle: string; moduleId: string; lessonId: string; lessonTitle: string }

function located(): Located[] {
  return getCourses().flatMap((course) => course.modules.flatMap((mod) => mod.lessons.flatMap((lesson) =>
    lesson.exercises.map((exercise) => ({ exercise, courseId: course.id, courseTitle: course.title, moduleId: mod.id, lessonId: lesson.id, lessonTitle: lesson.title })))));
}

const isSolved = (row?: ProgressRow) => row?.status === 'solved';

function courseProgress(progress: Map<string, ProgressRow>, xpByExercise: Map<string, number>): CourseProgress[] {
  return getCourses().map((course) => {
    const exercises = course.modules.flatMap((mod) => mod.lessons.flatMap((lesson) => lesson.exercises));
    return {
      id: course.id, order: course.order, title: course.title, total: exercises.length,
      solved: exercises.filter((ex) => isSolved(progress.get(ex.id))).length,
      independent: exercises.filter((ex) => progress.get(ex.id)?.mastery === 'independent').length,
      xp: exercises.reduce((sum, ex) => sum + (xpByExercise.get(ex.id) ?? 0), 0),
    };
  });
}

function xpByExercise(): Map<string, number> {
  const rows = db.prepare('SELECT exercise_id, SUM(xp) AS xp FROM xp_events GROUP BY exercise_id').all() as { exercise_id: string; xp: number }[];
  return new Map(rows.map((row) => [row.exercise_id, row.xp]));
}

export function activityStats(): ActivityStats {
  const all = located();
  const progress = new Map(allProgress().map((row) => [row.exercise_id, row]));
  const base = stats();
  const solvedRows = all.filter((item) => isSolved(progress.get(item.exercise.id)));
  const countMastery = (mastery: string) => solvedRows.filter((item) => progress.get(item.exercise.id)?.mastery === mastery).length;
  const days = activityDays();
  const submissions = (db.prepare('SELECT COUNT(*) AS c FROM submissions').get() as { c: number }).c;
  return {
    days,
    totals: {
      totalXp: base.totalXp, level: base.level, nextLevelXp: base.nextLevelXp, streak: base.streak, bestStreak: base.bestStreak,
      solved: solvedRows.length, independent: countMastery('independent'), assisted: countMastery('assisted'), legacy: countMastery('legacy'),
      totalExercises: all.length, activeDays: days.filter((day) => day.solves > 0).length, submissions,
    },
    byDifficulty: ([1, 2, 3] as const).map((difficulty) => ({
      difficulty,
      total: all.filter((item) => item.exercise.difficulty === difficulty).length,
      solved: solvedRows.filter((item) => item.exercise.difficulty === difficulty).length,
    })),
    byType: (['code', 'quiz', 'output', 'written', 'flashcard', 'parsons', 'fill', 'spot', 'match', 'steps', 'estimate', 'diagram', 'interview', 'calibrate', 'review'] as ExerciseType[]).filter((type) => all.some((item) => item.exercise.type === type)).map((type) => ({
      type,
      total: all.filter((item) => item.exercise.type === type).length,
      solved: solvedRows.filter((item) => item.exercise.type === type).length,
    })).filter((entry) => entry.total > 0),
    courses: courseProgress(progress, xpByExercise()),
  };
}

/** Badges are derived from existing progress on every request; nothing extra is stored. */
export function achievements(): Achievement[] {
  const all = located();
  const progress = new Map(allProgress().map((row) => [row.exercise_id, row]));
  const base = stats();
  const solved = all.filter((item) => isSolved(progress.get(item.exercise.id)));
  const independent = solved.filter((item) => progress.get(item.exercise.id)?.mastery === 'independent');
  // "Complete" means learned (C4): every teaching lesson at ≥80% with its challenge solved, or tested out.
  const states = completionStates(progress);
  const completedCourses = states.filter((state) => state.complete).length;
  const completedModules = states.reduce((sum, state) => {
    const byModule = new Map<string, boolean[]>();
    for (const lesson of state.lessons) if (!lesson.lab && lesson.total > 0) byModule.set(lesson.moduleId, [...(byModule.get(lesson.moduleId) ?? []), lesson.complete]);
    return sum + [...byModule.values()].filter((flags) => flags.every(Boolean)).length;
  }, 0);
  const typesSolved = new Set(solved.map((item) => item.exercise.type)).size;
  const typesAvailable = new Set(all.map((item) => item.exercise.type)).size;
  const independentChallenges = independent.filter((item) => item.exercise.difficulty === 3).length;
  const cleared = reviewsCleared();
  const independentTs = independent.filter((item) => item.exercise.type === 'code' && item.exercise.language === 'ts').length;

  const badge = (id: string, title: string, description: string, icon: string, category: Achievement['category'], progressValue: number, goal: number, independentOnly = false): Achievement =>
    ({ id, title, description, icon, category, progress: Math.min(progressValue, goal), goal, earned: progressValue >= goal, ...(independentOnly ? { independentOnly } : {}) });

  return [
    badge('first-solve', 'First Steps', 'Complete your first exercise.', '👣', 'milestones', solved.length, 1),
    badge('solves-10', 'Warming Up', 'Complete 10 exercises.', '🔨', 'milestones', solved.length, 10),
    badge('solves-50', 'Apprentice', 'Complete 50 exercises.', '⚒', 'milestones', solved.length, 50),
    badge('solves-100', 'Journeyman', 'Complete 100 exercises.', '🛠', 'milestones', solved.length, 100),
    badge('solves-500', 'Craftsperson', 'Complete 500 exercises.', '🏗', 'milestones', solved.length, 500),
    badge('solves-1000', 'Master Smith', 'Complete 1,000 exercises.', '🏛', 'milestones', solved.length, 1000),
    badge('xp-1000', 'Kindling', 'Earn 1,000 XP.', '✨', 'milestones', base.totalXp, 1000),
    badge('xp-5000', 'Blaze', 'Earn 5,000 XP.', '🔥', 'milestones', base.totalXp, 5000),
    badge('xp-20000', 'Inferno', 'Earn 20,000 XP.', '🌋', 'milestones', base.totalXp, 20000),
    badge('independent-25', 'No Training Wheels', 'Solve 25 exercises without hints or revealed answers.', '🚲', 'mastery', independent.length, 25, true),
    badge('independent-250', 'Self-Reliant', 'Solve 250 exercises without hints or revealed answers.', '🧭', 'mastery', independent.length, 250, true),
    badge('challenges-10', 'Challenge Accepted', 'Solve 10 challenge (d3) exercises independently.', '⛰', 'mastery', independentChallenges, 10, true),
    badge('typescript-50', 'Type Safe', 'Solve 50 TypeScript code exercises independently.', '🔷', 'mastery', independentTs, 50, true),
    badge('review-1', 'Second Look', 'Clear a scheduled review without hints.', '🔁', 'consistency', cleared, 1),
    badge('review-25', 'Spaced Out', 'Clear 25 scheduled reviews without hints.', '🧩', 'consistency', cleared, 25),
    badge('review-100', 'Kept Fresh', 'Clear 100 scheduled reviews without hints.', '🌱', 'consistency', cleared, 100),
    // Retention, not volume: a unit retires after two independent clears at intervals of 60+ days.
    badge('retired-10', 'Long-Term Memory', 'Keep 10 skills fresh long enough to retire their reviews (two clears 60+ days apart).', '⏳', 'consistency', retiredUnits().size, 10),
    badge('streak-3', 'On a Roll', 'Practice 3 days in a row.', '📅', 'consistency', base.bestStreak, 3),
    badge('streak-7', 'Week Warrior', 'Practice 7 days in a row.', '🗓', 'consistency', base.bestStreak, 7),
    badge('streak-30', 'Habit Formed', 'Practice 30 days in a row.', '🏆', 'consistency', base.bestStreak, 30),
    badge('all-formats', 'Well Rounded', 'Complete at least one exercise of every type available.', '🎯', 'coverage', typesSolved, typesAvailable),
    badge('module-1', 'Module Cleared', 'Complete every lesson in a module.', '📦', 'coverage', completedModules, 1),
    badge('module-10', 'Module Collector', 'Complete every lesson in 10 modules.', '🗃', 'coverage', completedModules, 10),
    badge('course-1', 'Course Graduate', 'Complete every lesson in a course (labs and extra variants are optional).', '🎓', 'coverage', completedCourses, 1),
    badge('course-5', 'Polymath', 'Complete 5 courses.', '🧠', 'coverage', completedCourses, 5),
  ];
}

export interface PracticeFilters {
  mode?: PracticeMode; courseId?: string; difficulty?: number; type?: string; skill?: string; count?: number;
  /** Restrict to these courses (the practice default for a learner with no path course: their started courses). */
  courseIds?: string[];
}

const REFRESH_AFTER_DAYS = 14;
/** Lessons sampled per skill check, and first-try probes per lesson (C3: two, so one lucky guess cannot test a lesson out). */
const CHECK_MAX = 25;
export const CHECK_PROBES_PER_LESSON = 2;

/** Random drill set. App code (not course content), so server-side randomness is fine here. */
export function practiceSet(filters: PracticeFilters, random: () => number = Math.random): PracticeSet {
  const mode = filters.mode ?? 'unsolved';
  const count = Math.max(1, Math.min(25, Math.floor(filters.count ?? 10)));
  const progress = new Map(allProgress().map((row) => [row.exercise_id, row]));
  const now = new Date();
  const due = new Set(allReviews().filter((review) => review.due_at <= now.toISOString()).map((review) => review.exercise_id));
  const scope = filters.courseIds?.length ? new Set(filters.courseIds) : null;
  // Retired exercises are never drawn as new practice; a review that already targets one still shows (so it can clear).
  const matches = ({ exercise, courseId }: Located) =>
    (!filters.courseId || courseId === filters.courseId) &&
    (!scope || scope.has(courseId)) &&
    (!filters.difficulty || exercise.difficulty === filters.difficulty) &&
    (!filters.type || exercise.type === filters.type) &&
    (!filters.skill || (exercise.skills ?? []).includes(filters.skill) || filters.skill === `${courseId}/${exercise.id.split('/')[1]}`);
  const all = located();
  const shuffle = <T,>(items: T[], take: number) => {
    const picked = [...items];
    // Partial Fisher–Yates: only shuffle the slots we return.
    for (let i = 0; i < Math.min(take, picked.length); i++) {
      const j = i + Math.floor(random() * (picked.length - i));
      [picked[i], picked[j]] = [picked[j], picked[i]];
    }
    return picked.slice(0, take);
  };
  const toItem = (item: Located, extra: Partial<PracticeItem> = {}): PracticeItem => ({
    exercise: { ...toPublic(item.exercise), status: (progress.get(item.exercise.id)?.status ?? 'new') as PracticeItem['exercise']['status'], mastery: progress.get(item.exercise.id)?.mastery ?? null },
    url: `/lesson/${encodeURIComponent(item.courseId)}/${encodeURIComponent(item.moduleId)}/${encodeURIComponent(item.lessonId)}?exercise=${encodeURIComponent(item.exercise.id)}`,
    courseTitle: item.courseTitle,
    lessonTitle: item.lessonTitle,
    ...extra,
  });

  if (mode === 'check') {
    // Skill check: up to two first-try probes per lesson of one course, in course order, preferring
    // output/fill/code over quizzes (see probes.ts). Passing every probe of a lesson tests it out.
    // Practice labs are course-wide review, so they are skipped. Long courses are sampled evenly down to CHECK_MAX lessons.
    const course = filters.courseId ? getCourses().find((c) => c.id === filters.courseId) : undefined;
    if (!course) return { items: [], available: 0 };
    const lessons = course.modules.filter((mod) => mod.id !== LAB_MODULE_ID)
      .flatMap((mod) => mod.lessons.map((lesson) => ({ mod, lesson })))
      .map(({ mod, lesson }) => ({ mod, lesson, probes: probeCandidates(lesson.exercises) }))
      .filter((entry) => entry.probes.length > 0);
    const picked = lessons.length <= CHECK_MAX ? lessons
      : Array.from({ length: CHECK_MAX }, (_, i) => lessons[Math.round((i * (lessons.length - 1)) / (CHECK_MAX - 1))]);
    const items = picked.flatMap(({ mod, lesson }) => pickProbes(lesson.exercises, CHECK_PROBES_PER_LESSON, random).map((exercise) =>
      toItem({ exercise, courseId: course.id, courseTitle: course.title, moduleId: mod.id, lessonId: lesson.id, lessonTitle: lesson.title }, { reason: 'check' })));
    return { items, available: lessons.length };
  }

  if (mode === 'daily') {
    // Due reviews (most overdue first, one entry per exercise), then a few long-untouched solved
    // exercises so finished material keeps getting retrieved instead of silently decaying.
    const byId = new Map(all.map((item) => [item.exercise.id, item]));
    const seen = new Set<string>();
    const reviews: PracticeItem[] = [];
    for (const review of dueReviews(now)) {
      const item = byId.get(review.exerciseId);
      if (!item || seen.has(review.exerciseId) || !matches(item)) continue;
      seen.add(review.exerciseId);
      reviews.push(toItem(item, { reason: 'review', reviewReason: review.reason, skillTitle: review.skillTitle }));
    }
    const lastTouched = new Map((db.prepare('SELECT exercise_id, MAX(submitted_at) AS t FROM submissions GROUP BY exercise_id').all() as { exercise_id: string; t: string }[]).map((row) => [row.exercise_id, row.t]));
    const cutoff = new Date(now.getTime() - REFRESH_AFTER_DAYS * 86400000).toISOString();
    const stale = all.filter((item) => !seen.has(item.exercise.id) && matches(item) && !isRetired(item.exercise.id) && isSolved(progress.get(item.exercise.id)) &&
      (lastTouched.get(item.exercise.id) ?? progress.get(item.exercise.id)?.solved_at ?? '') < cutoff);
    const reviewSlice = reviews.slice(0, count);
    const refresh = shuffle(stale, Math.min(3, count - reviewSlice.length)).map((item) => toItem(item, { reason: 'refresh' }));
    return { items: [...reviewSlice, ...refresh], available: reviews.length + stale.length };
  }

  const pool = all.filter((item) => {
    if (!matches(item) || isRetired(item.exercise.id)) return false;
    const row = progress.get(item.exercise.id);
    if (mode === 'unsolved') return !isSolved(row);
    if (mode === 'solved') return isSolved(row);
    if (mode === 'due') return due.has(item.exercise.id);
    return true;
  });
  return { items: shuffle(pool, count).map((item) => toItem(item)), available: pool.length };
}
