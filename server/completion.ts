// Wave C completion model (C4) and small catalog indexes shared by the path, Today and progress views.
// "Complete" means learned: a teaching lesson is complete at ≥80% of its exercises solved with any d3 challenge
// solved, or when tested out; a course is complete when all its teaching lessons are. Practice Lab lessons and
// retired exercises never count against completion.
import * as content from './content.ts';
import { getCourses, lessonLocation } from './content.ts';
import { allProgress, testedOutLessons, type ProgressRow } from './db.ts';
import { LAB_MODULE_ID, courseComplete, lessonComplete } from '../shared/paths.ts';
import type { Course, Exercise, LessonLocation } from '../shared/types.ts';

/**
 * Retired exercises (content/retired.json) stay loadable so old progress keeps its meaning, but they are
 * not teaching material. The grading-integrity work adds `isRetired` to content.ts; until it exists nothing is retired.
 */
export function isRetired(exerciseId: string): boolean {
  const check = (content as unknown as { isRetired?: (id: string) => boolean }).isRetired;
  return typeof check === 'function' ? Boolean(check(exerciseId)) : false;
}

export interface Placement {
  course: Course; courseId: string; courseOrder: number; courseTitle: string;
  moduleId: string; moduleTitle: string; lessonId: string; lessonTitle: string; lessonKey: string; lab: boolean;
}

let indexed: { courses: unknown; byExercise: Map<string, Placement> } | null = null;

/** exercise id -> where it lives. Rebuilt only when the loaded catalog changes. */
export function placementIndex(): Map<string, Placement> {
  const courses = getCourses();
  if (indexed?.courses === courses) return indexed.byExercise;
  const byExercise = new Map<string, Placement>();
  for (const course of courses) for (const mod of course.modules) for (const lesson of mod.lessons) {
    const place: Placement = {
      course, courseId: course.id, courseOrder: course.order, courseTitle: course.title, moduleId: mod.id, moduleTitle: mod.title,
      lessonId: lesson.id, lessonTitle: lesson.title, lessonKey: `${course.id}/${mod.id}/${lesson.id}`, lab: mod.id === LAB_MODULE_ID,
    };
    for (const exercise of lesson.exercises) byExercise.set(exercise.id, place);
  }
  indexed = { courses, byExercise };
  return byExercise;
}

/** Fast replacement for content.exerciseLocation (which scans the whole catalog). */
export function locate(exerciseId: string): LessonLocation | null {
  const place = placementIndex().get(exerciseId);
  return place ? lessonLocation(place.courseId, place.moduleId, place.lessonId, exerciseId) : null;
}

export interface LessonState {
  courseId: string; moduleId: string; lessonId: string; lessonKey: string; title: string; lab: boolean;
  /** Teaching exercises (retired excluded). */
  total: number; solved: number; challenges: number; challengesSolved: number;
  testedOut: boolean; complete: boolean; started: boolean;
  /** First unsolved, non-retired exercise, for "continue here" links. */
  firstOpen: string | null;
  /** Unsolved exercises left once the lesson is complete: optional mastery extras. */
  extrasLeft: number;
  lastSolvedAt: string | null;
}

const teaching = (exercises: Exercise[]) => exercises.filter((exercise) => !isRetired(exercise.id));

export function lessonStateFor(courseId: string, moduleId: string, lessonId: string, exercises: Exercise[], progress: Map<string, ProgressRow>, testedOut: boolean): LessonState {
  const list = teaching(exercises);
  let solved = 0, challenges = 0, challengesSolved = 0, started = false, firstOpen: string | null = null, lastSolvedAt: string | null = null;
  for (const exercise of list) {
    const row = progress.get(exercise.id);
    const done = row?.status === 'solved';
    if (row) started = true;
    if (done) {
      solved++;
      if (row!.solved_at && (!lastSolvedAt || row!.solved_at > lastSolvedAt)) lastSolvedAt = row!.solved_at;
    } else firstOpen ??= exercise.id;
    if (exercise.difficulty === 3) { challenges++; if (done) challengesSolved++; }
  }
  const tally = { total: list.length, solved, challenges, challengesSolved, testedOut };
  const complete = lessonComplete(tally);
  return {
    courseId, moduleId, lessonId, lessonKey: `${courseId}/${moduleId}/${lessonId}`, title: '', lab: moduleId === LAB_MODULE_ID,
    ...tally, testedOut, complete, started: started || testedOut, firstOpen, extrasLeft: complete ? list.length - solved : 0, lastSolvedAt,
  };
}

export interface CourseState {
  course: Course;
  lessons: LessonState[];
  /** Teaching (non-lab) lessons. */
  lessonsTotal: number; lessonsDone: number;
  /** Exercise counts over the whole course (labs included), for the familiar x/y bars. */
  total: number; solved: number;
  complete: boolean;
  lastSolvedAt: string | null;
}

/** Completion state of every loaded course. One progress read; callers pass their own maps to avoid re-reading. */
export function courseStates(progress = new Map(allProgress().map((row) => [row.exercise_id, row])), tested = testedOutLessons()): CourseState[] {
  return getCourses().map((course) => courseState(course, progress, tested));
}

export function courseState(course: Course, progress: Map<string, ProgressRow>, tested = testedOutLessons()): CourseState {
  const lessons: LessonState[] = [];
  let total = 0, solved = 0, lastSolvedAt: string | null = null;
  for (const mod of course.modules) for (const lesson of mod.lessons) {
    const state = lessonStateFor(course.id, mod.id, lesson.id, lesson.exercises, progress, tested.has(`${course.id}/${mod.id}/${lesson.id}`));
    state.title = lesson.title;
    lessons.push(state);
    total += lesson.exercises.length;
    solved += lesson.exercises.filter((exercise) => progress.get(exercise.id)?.status === 'solved').length;
    if (state.lastSolvedAt && (!lastSolvedAt || state.lastSolvedAt > lastSolvedAt)) lastSolvedAt = state.lastSolvedAt;
  }
  const teachingLessons = lessons.filter((lesson) => !lesson.lab && lesson.total > 0);
  return {
    course, lessons, lessonsTotal: teachingLessons.length, lessonsDone: teachingLessons.filter((lesson) => lesson.complete).length,
    total, solved, complete: courseComplete(teachingLessons), lastSolvedAt,
  };
}
