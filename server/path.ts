// The guided path: core progress per lesson and course, the "next lesson" rule, and the Today payload.
import { getCourses, getExercise, listTitle } from './content.ts';
import { allProgress, allReviews, activityDays, getProfile, getResume, hasDailyGoal, onboardingPending, knownLessons, localDay, stats, db, type ProgressRow } from './db.ts';
import { weakSkills } from './learning.ts';
import { PATHS } from '../shared/tracks.ts';
// @ts-ignore - plain JS module shared with tooling
import { estimateMinutes, lessonKind } from './tiers-core.mjs';
import type { Course, Exercise, Lesson, LessonKind, Module, Today } from '../shared/types.ts';

export interface LessonEntry {
  course: Course; mod: Module; lesson: Lesson; key: string; kind: LessonKind; url: string;
  core: Exercise[]; extra: Exercise[]; challenge: Exercise[];
}

let cache: { courses: unknown; lessons: LessonEntry[]; byKey: Map<string, LessonEntry>; byExercise: Map<string, LessonEntry> } | null = null;

function index() {
  const courses = getCourses();
  if (cache?.courses === courses && cache.lessons.length) return cache;
  const lessons: LessonEntry[] = [];
  const byExercise = new Map<string, LessonEntry>();
  for (const course of courses) for (const mod of course.modules) for (const lesson of mod.lessons) {
    const entry: LessonEntry = {
      course, mod, lesson, key: `${course.id}/${mod.id}/${lesson.id}`, kind: lessonKind(course, mod, lesson) as LessonKind,
      url: `/lesson/${encodeURIComponent(course.id)}/${encodeURIComponent(mod.id)}/${encodeURIComponent(lesson.id)}`,
      core: lesson.exercises.filter((ex) => ex.tier === 'core'),
      extra: lesson.exercises.filter((ex) => ex.tier === 'extra'),
      challenge: lesson.exercises.filter((ex) => ex.tier === 'challenge'),
    };
    lessons.push(entry);
    for (const ex of lesson.exercises) byExercise.set(ex.id, entry);
  }
  cache = { courses, lessons, byKey: new Map(lessons.map((entry) => [entry.key, entry])), byExercise };
  return cache;
}

export const allLessons = (): LessonEntry[] => index().lessons;
export const lessonEntry = (courseId: string, moduleId: string, lessonId: string) => index().byKey.get(`${courseId}/${moduleId}/${lessonId}`);
export const lessonOfExercise = (exerciseId: string) => index().byExercise.get(exerciseId);

export type ProgressMap = Map<string, ProgressRow>;
export const progressMap = (): ProgressMap => new Map(allProgress().map((row) => [row.exercise_id, row]));
const solved = (progress: ProgressMap, ex: Exercise) => progress.get(ex.id)?.status === 'solved';

export interface LessonProgress {
  total: number; solved: number; coreTotal: number; coreSolved: number; extraTotal: number; challengeTotal: number;
  kind: LessonKind; optional: boolean; known: boolean; complete: boolean;
}

/** A lesson is complete when its core set is solved. Lessons without a core set are optional and never block the path. */
export function lessonProgress(entry: LessonEntry, progress: ProgressMap, known: Set<string>): LessonProgress {
  const coreSolved = entry.core.filter((ex) => solved(progress, ex)).length;
  const optional = entry.core.length === 0;
  return {
    total: entry.lesson.exercises.length, solved: entry.lesson.exercises.filter((ex) => solved(progress, ex)).length,
    coreTotal: entry.core.length, coreSolved, extraTotal: entry.extra.length, challengeTotal: entry.challenge.length,
    kind: entry.kind, optional, known: known.has(entry.key), complete: !optional && coreSolved === entry.core.length,
  };
}

export interface CourseCore { coreTotal: number; coreSolved: number; lessons: number; lessonsDone: number; minutesLeft: number; complete: boolean }

export function courseCore(course: Course, progress: ProgressMap, known: Set<string>): CourseCore {
  let coreTotal = 0, coreSolved = 0, lessons = 0, lessonsDone = 0, minutesLeft = 0;
  for (const entry of allLessons()) {
    if (entry.course !== course || !entry.core.length) continue;
    const state = lessonProgress(entry, progress, known);
    lessons++;
    coreTotal += state.coreTotal;
    coreSolved += state.coreSolved;
    if (state.complete || state.known) lessonsDone++;
    else minutesLeft += entry.core.filter((ex) => !solved(progress, ex)).reduce((sum, ex) => sum + (estimateMinutes(ex) as number), 0);
  }
  return { coreTotal, coreSolved, lessons, lessonsDone, minutesLeft, complete: coreTotal > 0 && coreSolved === coreTotal };
}

/** Courses in the order the learner's goal suggests: the goal's courses first, then the rest of the curriculum. */
export function pathCourses(): Course[] {
  const courses = getCourses();
  const goal = getProfile()?.goal ?? 'ground-up';
  const first = (PATHS.find((p) => p.id === goal)?.courses ?? []).flatMap((id) => courses.find((c) => c.id === id) ?? []);
  return [...first, ...courses.filter((c) => !first.includes(c))];
}

/**
 * The lesson to do next: the resume lesson while its core is unfinished; otherwise the next unfinished,
 * not-tested-out lesson of the same course; otherwise the first such lesson in path order.
 */
export function nextLesson(progress: ProgressMap, known: Set<string>): LessonEntry | null {
  const open = (entry: LessonEntry) => entry.core.length > 0 && !known.has(entry.key) && !lessonProgress(entry, progress, known).complete;
  const resume = getResume();
  const current = resume ? lessonEntry(resume.courseId, resume.moduleId, resume.lessonId) : undefined;
  if (current && open(current)) return current;
  const order = pathCourses();
  const ordered = [...allLessons()].sort((a, b) => order.indexOf(a.course) - order.indexOf(b.course));
  // A learner who has started a course keeps going in it before the path moves them elsewhere.
  if (current) {
    const rest = ordered.filter((entry) => entry.course === current.course);
    const at = rest.indexOf(current);
    const inCourse = [...rest.slice(at + 1), ...rest.slice(0, at)].find(open);
    if (inCourse) return inCourse;
  }
  return ordered.find(open) ?? null;
}

/**
 * Where "Next lesson" goes from a given lesson: the next lesson in curriculum order that has a core set, is not
 * finished and was not tested out. Null at the end of the curriculum.
 */
export function nextAfter(entry: LessonEntry, progress: ProgressMap, known: Set<string>): { title: string; courseId: string; courseTitle: string; url: string } | null {
  const lessons = allLessons();
  const at = lessons.indexOf(entry);
  const next = lessons.slice(at + 1).find((candidate) => candidate.core.length > 0 && !known.has(candidate.key) && !lessonProgress(candidate, progress, known).complete);
  return next ? { title: next.lesson.title, courseId: next.course.id, courseTitle: next.course.title, url: next.url } : null;
}

/** Today shows at most this many due reviews, so the queue never becomes a wall before the lesson. */
export const TODAY_REVIEW_CAP = 10;

export function today(now = new Date()): Today {
  const progress = progressMap();
  const known = knownLessons();
  const base = stats();
  const profile = getProfile();
  const next = nextLesson(progress, known);
  const nowIso = now.toISOString();
  const reviewsDue = allReviews().filter((review) => review.due_at <= nowIso && getExercise(review.exercise_id)).length;
  const days = new Map(activityDays().map((day) => [day.date, day]));
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now); d.setDate(d.getDate() - (6 - i));
    const date = localDay(d);
    return { date, xp: days.get(date)?.xp ?? 0, active: days.has(date) };
  });
  const lessons = allLessons();
  const stretchEntry = lessons.find((entry) => entry.challenge.some((ex) => !solved(progress, ex)) && lessonProgress(entry, progress, known).complete);
  const stretchEx = stretchEntry?.challenge.find((ex) => !solved(progress, ex));
  const weakest = weakSkills(1)[0];
  const isNewLearner = progress.size === 0;
  // Today's activity, for the plan checklist.
  const since = new Date(now.getTime() - 2 * 86400000).toISOString();
  const day = localDay(now);
  const clearedToday = (db.prepare('SELECT cleared_at FROM review_log WHERE cleared_at >= ?').all(since) as { cleared_at: string }[]).filter((row) => localDay(row.cleared_at) === day).length;
  const solvedToday = (db.prepare('SELECT exercise_id, solved_at FROM progress WHERE solved_at >= ?').all(since) as { exercise_id: string; solved_at: string }[]).filter((row) => localDay(row.solved_at) === day);
  const solvedTodayIds = new Set(solvedToday.map((row) => row.exercise_id));
  const finishedToday = lessons.filter((entry) => entry.core.some((ex) => solvedTodayIds.has(ex.id)) && lessonProgress(entry, progress, known).complete);
  const lessonsToday = finishedToday.length;
  const lessonsTodayTitles = finishedToday.map((entry) => entry.lesson.title);
  const challengesToday = solvedToday.filter((row) => getExercise(row.exercise_id)?.tier === 'challenge').length;
  // An experienced learner about to start a course is offered the skill check first.
  let testOut: Today['testOut'] = null;
  if (next && profile && profile.level !== 'new') {
    const untouched = !lessons.some((entry) => entry.course === next.course && entry.lesson.exercises.some((ex) => progress.has(ex.id)));
    const anyKnown = lessons.some((entry) => entry.course === next.course && known.has(entry.key));
    if (untouched && !anyKnown) testOut = { courseId: next.course.id, title: next.course.title };
  }
  const coreLeft = next ? next.core.filter((ex) => !solved(progress, ex)) : [];
  const firstOpen = coreLeft[0];
  return {
    streak: base.streak, bestStreak: base.bestStreak, todayXp: base.todayXp, dailyGoal: base.dailyGoal,
    level: base.level, totalXp: base.totalXp, nextLevelXp: base.nextLevelXp,
    next: next ? {
      courseId: next.course.id, moduleId: next.mod.id, lessonId: next.lesson.id, title: next.lesson.title, courseTitle: next.course.title,
      ...(firstOpen ? { exerciseId: firstOpen.id } : {}),
      url: next.url,
      coreLeft: coreLeft.length, coreTotal: next.core.length,
      minutes: Math.max(1, coreLeft.reduce((sum, ex) => sum + (estimateMinutes(ex) as number), 0)),
      started: next.lesson.exercises.some((ex) => progress.has(ex.id)),
    } : null,
    isNewLearner, needsProfile: !profile && (onboardingPending() || (isNewLearner && !hasDailyGoal())),
    reviewsDue: Math.min(reviewsDue, TODAY_REVIEW_CAP),
    stretch: stretchEntry && stretchEx ? { title: listTitle(stretchEx, stretchEntry.lesson.title, false), lessonTitle: stretchEntry.lesson.title, url: `${stretchEntry.url}?exercise=${encodeURIComponent(stretchEx.id)}` } : null,
    week, weakest: weakest ? { id: weakest.id, title: weakest.title } : null, testOut,
    done: { reviews: clearedToday, lessons: lessonsToday, challenges: challengesToday, lessonTitles: lessonsTodayTitles },
  };
}
