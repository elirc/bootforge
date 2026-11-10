import { getCourses, toPublic } from './content.ts';
import { db, allProgress, allReviews, activityDays, stats, reviewsCleared, type ProgressRow } from './db.ts';
import { dueReviews } from './learning.ts';
import { allLessons, lessonProgress } from './path.ts';
import { knownLessons } from './db.ts';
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
      coreTotal: exercises.filter((ex) => ex.tier === 'core').length,
      coreSolved: exercises.filter((ex) => ex.tier === 'core' && isSolved(progress.get(ex.id))).length,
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
      totalExercises: all.length, activeDays: days.length, submissions,
    },
    byDifficulty: ([1, 2, 3] as const).map((difficulty) => ({
      difficulty,
      total: all.filter((item) => item.exercise.difficulty === difficulty).length,
      solved: solvedRows.filter((item) => item.exercise.difficulty === difficulty).length,
    })),
    byType: (['code', 'quiz', 'output', 'written', 'flashcard', 'parsons', 'fill', 'spot', 'match', 'steps'] as ExerciseType[]).filter((type) => all.some((item) => item.exercise.type === type)).map((type) => ({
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
  const courses = courseProgress(progress, new Map());
  // Completion means the core set: extra practice and challenges are optional.
  const completedCourses = courses.filter((course) => course.coreTotal > 0 && course.coreSolved === course.coreTotal).length;
  const modules = getCourses().flatMap((course) => course.modules.map((mod) => mod.lessons.flatMap((lesson) => lesson.exercises.filter((ex) => ex.tier === 'core'))));
  const completedModules = modules.filter((exercises) => exercises.length > 0 && exercises.every((ex) => isSolved(progress.get(ex.id)))).length;
  const typesSolved = new Set(solved.map((item) => item.exercise.type)).size;
  const typesAvailable = new Set(all.map((item) => item.exercise.type)).size;
  const coursesTouched = courses.filter((course) => course.solved > 0).length;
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
    badge('streak-3', 'On a Roll', 'Practice 3 days in a row.', '📅', 'consistency', base.bestStreak, 3),
    badge('streak-7', 'Week Warrior', 'Practice 7 days in a row.', '🗓', 'consistency', base.bestStreak, 7),
    badge('streak-30', 'Habit Formed', 'Practice 30 days in a row.', '🏆', 'consistency', base.bestStreak, 30),
    badge('all-formats', 'Well Rounded', 'Complete at least one exercise of every type available.', '🎯', 'coverage', typesSolved, typesAvailable),
    badge('explorer-5', 'Explorer', 'Complete an exercise in 5 different courses.', '🗺', 'coverage', coursesTouched, 5),
    badge('module-1', 'Module Cleared', 'Complete every core exercise in a module.', '📦', 'coverage', completedModules, 1),
    badge('module-10', 'Module Collector', 'Complete every core exercise in 10 modules.', '🗃', 'coverage', completedModules, 10),
    badge('course-1', 'Course Graduate', 'Complete every core exercise in a course.', '🎓', 'coverage', completedCourses, 1),
    badge('course-5', 'Polymath', 'Complete every core exercise in 5 courses.', '🧠', 'coverage', completedCourses, 5),
  ];
}

export interface PracticeFilters { mode?: PracticeMode; courseId?: string; difficulty?: number; type?: string; skill?: string; count?: number }

const REFRESH_AFTER_DAYS = 14;
/** Skill check: quick, objectively graded formats only (no code, written, flashcards or long walkthroughs). */
const CHECK_TYPES = new Set(['quiz', 'output', 'fill', 'match', 'spot', 'parsons']);
/** Lessons per skill-check run; each gets up to two probes. A longer course continues in the next run. */
const CHECK_LESSONS = 12;

/** Random drill set. App code (not course content), so server-side randomness is fine here. */
export function practiceSet(filters: PracticeFilters, random: () => number = Math.random): PracticeSet {
  const mode = filters.mode ?? 'unsolved';
  const count = Math.max(1, Math.min(25, Math.floor(filters.count ?? 10)));
  const progress = new Map(allProgress().map((row) => [row.exercise_id, row]));
  const now = new Date();
  const due = new Set(allReviews().filter((review) => review.due_at <= now.toISOString()).map((review) => review.exercise_id));
  const matches = ({ exercise, courseId }: Located) =>
    (!filters.courseId || courseId === filters.courseId) &&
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
    courseId: item.courseId, moduleId: item.moduleId, lessonId: item.lessonId,
    ...extra,
  });

  if (mode === 'check') {
    // Skill check: up to two probes per lesson of one course, in course order, so the summary can say which
    // lessons the learner already knows. One probe is a quick auto-graded item (not a quiz when the lesson has
    // another kind); the other is the lesson's last core code exercise, because recognising an answer is weaker
    // evidence than writing one. Optional lessons (drills, enrichment), finished lessons and lessons already
    // tested out are skipped, so a long course continues where the previous run stopped.
    const course = filters.courseId ? getCourses().find((c) => c.id === filters.courseId) : undefined;
    if (!course) return { items: [], available: 0 };
    const known = knownLessons();
    const lessons = allLessons().filter((entry) => entry.course === course && entry.core.length > 0 && !known.has(entry.key) && !lessonProgress(entry, progress, known).complete)
      .map((entry) => {
        const quick = entry.lesson.exercises.filter((ex) => CHECK_TYPES.has(ex.type) && ex.difficulty <= 2);
        const nonQuiz = quick.filter((ex) => ex.type !== 'quiz');
        const pool = nonQuiz.length ? nonQuiz : quick;
        const first = pool.length ? pool[Math.floor(random() * pool.length)] : undefined;
        const capstone = [...entry.core].reverse().find((ex) => ex.type === 'code');
        const second = capstone ?? quick.find((ex) => ex !== first && ex.type !== first?.type) ?? quick.find((ex) => ex !== first);
        return { entry, probes: [first, second].filter((ex): ex is Exercise => Boolean(ex)) };
      }).filter((item) => item.probes.length > 0);
    const items = lessons.slice(0, CHECK_LESSONS).flatMap(({ entry, probes }) => probes.map((exercise) =>
      toItem({ exercise, courseId: course.id, courseTitle: course.title, moduleId: entry.mod.id, lessonId: entry.lesson.id, lessonTitle: entry.lesson.title }, { reason: 'check' })));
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
    const stale = all.filter((item) => !seen.has(item.exercise.id) && matches(item) && isSolved(progress.get(item.exercise.id)) &&
      (lastTouched.get(item.exercise.id) ?? progress.get(item.exercise.id)?.solved_at ?? '') < cutoff);
    const reviewSlice = reviews.slice(0, count);
    const refresh = shuffle(stale, Math.min(3, count - reviewSlice.length)).map((item) => toItem(item, { reason: 'refresh' }));
    return { items: [...reviewSlice, ...refresh], available: reviews.length + stale.length };
  }

  const matched = all.filter((item) => {
    if (!matches(item)) return false;
    const row = progress.get(item.exercise.id);
    if (mode === 'unsolved') return !isSolved(row);
    if (mode === 'solved') return isSolved(row);
    if (mode === 'due') return due.has(item.exercise.id);
    return true;
  });
  // New material: prefer extra practice and challenges from lessons whose core is done, so a drill reinforces
  // what was learned instead of spoiling the core exercises of lessons still ahead. An explicit course, skill
  // or type filter is a deliberate choice and is honoured as is.
  let pool = matched;
  // A skill drill without a course filter stays inside courses the learner has started, when it can.
  if (filters.skill && !filters.courseId) {
    const started = new Set(all.filter((item) => progress.has(item.exercise.id)).map((item) => item.courseId));
    const near = matched.filter((item) => started.has(item.courseId));
    if (near.length) pool = near;
  }
  if (mode === 'unsolved' && !filters.courseId && !filters.skill && !filters.type) {
    const known = knownLessons();
    const finished = new Set(allLessons().filter((entry) => lessonProgress(entry, progress, known).complete).map((entry) => entry.key));
    const reinforcing = matched.filter((item) => item.exercise.tier !== 'core' && finished.has(`${item.courseId}/${item.moduleId}/${item.lessonId}`));
    if (reinforcing.length >= count) pool = reinforcing;
  }
  return { items: shuffle(pool, count).map((item) => toItem(item)), available: pool.length };
}
