import { getCourses, lessonLocation } from './content.ts';
import { db, getState, setState, deleteState } from './db.ts';
import { courseStates as completionStates, type CourseState as Completion, type LessonState } from './completion.ts';
import { trackFor } from '../shared/tracks.ts';
import { MAIN_PATH_ID, PATHS, nextInPath, pathById, pathLessonProgress, pathProgress, pathsIncluding, prereqsFor, recommendNext } from '../shared/paths.ts';
import type { Course, LessonLocation, PathContinueItem, PathCourse, PathCourseDetail, PathOverview, PathRecommendation, PathSummary } from '../shared/types.ts';

/** How many unfinished lessons the course detail lists. */
const REMAINING_LESSON_CAP = 5;
const PATH_KEY = 'path';

/** The learner's chosen path, stored server-side (learning_state 'path') so it travels with exports. */
export function getChosenPath(): string | null {
  const id = getState<string>(PATH_KEY);
  return typeof id === 'string' && pathById(id) ? id : null;
}
export function setChosenPath(id: string | null): void {
  if (id) setState(PATH_KEY, id); else deleteState(PATH_KEY);
}

interface CourseState extends PathCourse {
  course: Course;
  completion: Completion;
  /** Teaching lessons not yet complete, in course order, each pointing at its first unsolved exercise. */
  open: { moduleId: string; lessonId: string; exerciseId: string | null; left: number }[];
  firstLesson: { moduleId: string; lessonId: string } | null;
  lastSolvedAt: string | null;
}

/**
 * Per-course progress. "Complete" (C4) means every teaching lesson is complete: ≥80% solved with its d3
 * challenge solved, or tested out. Practice Lab lessons are mastery extras and never block completion.
 */
function courseStates(): CourseState[] {
  return completionStates().map((completion) => {
    const { course } = completion;
    const teaching = completion.lessons.filter((lesson) => !lesson.lab && lesson.total > 0);
    const open = teaching.filter((lesson) => !lesson.complete)
      .map((lesson: LessonState) => ({ moduleId: lesson.moduleId, lessonId: lesson.lessonId, exerciseId: lesson.firstOpen, left: lesson.total - lesson.solved }));
    const first = completion.lessons[0];
    return {
      course, completion, id: course.id, title: course.title, order: course.order, track: trackFor(course),
      total: completion.total, solved: completion.solved, complete: completion.complete, url: `/course/${encodeURIComponent(course.id)}`,
      lessonsDone: completion.lessonsDone, lessonsTotal: completion.lessonsTotal,
      open, firstLesson: first ? { moduleId: first.moduleId, lessonId: first.lessonId } : null, lastSolvedAt: completion.lastSolvedAt,
    };
  });
}

const summary = ({ id, title, order, track, total, solved, complete, url, lessonsDone, lessonsTotal }: CourseState): PathCourse =>
  ({ id, title, order, track, total, solved, complete, url, lessonsDone, lessonsTotal });

/** Where to go next inside a course: its first unfinished lesson, else (complete or empty) its first lesson. */
function entryLesson(state: CourseState): LessonLocation | null {
  const next = state.open[0];
  // A started course links to the exact exercise; an untouched one opens on the lesson text.
  if (next) return lessonLocation(state.id, next.moduleId, next.lessonId, state.solved && next.exerciseId ? next.exerciseId : undefined);
  return state.firstLesson ? lessonLocation(state.id, state.firstLesson.moduleId, state.firstLesson.lessonId) : null;
}

function xpEarned(state: CourseState): number {
  const ids = new Set(state.course.modules.flatMap((mod) => mod.lessons.flatMap((lesson) => lesson.exercises.map((exercise) => exercise.id))));
  const rows = db.prepare('SELECT exercise_id, SUM(xp) AS xp FROM xp_events GROUP BY exercise_id').all() as { exercise_id: string; xp: number }[];
  return rows.reduce((sum, row) => (ids.has(row.exercise_id) ? sum + row.xp : sum), 0);
}

/**
 * Everything the path-aware views need. `chosen` overrides the stored path for this request (unknown ids are
 * ignored); when it is undefined the stored choice applies. `courseId` adds detail for one course. Path steps
 * and prerequisites that name a course which is not loaded are skipped.
 */
export function pathOverview(chosen?: string, courseId?: string): PathOverview {
  const states = courseStates();
  const byId = new Map(states.map((state) => [state.id, state]));
  const completed = new Set(states.filter((state) => state.complete).map((state) => state.id));
  const isAvailable = (id: string) => byId.has(id);
  const chosenPath = pathById(chosen === undefined ? getChosenPath() : chosen);
  const effective = chosenPath ?? pathById(MAIN_PATH_ID) ?? PATHS[0];

  const inProgress: PathContinueItem[] = states
    .filter((state) => (state.solved > 0 || (state.lessonsDone ?? 0) > 0) && !state.complete && state.open.length > 0)
    .sort((a, b) => (b.lastSolvedAt ?? '').localeCompare(a.lastSolvedAt ?? '') || a.order - b.order)
    .flatMap((state) => {
      const nextLesson = entryLesson(state);
      return nextLesson ? [{ ...summary(state), nextLesson, lessonsLeft: state.open.length, lastSolvedAt: state.lastSolvedAt }] : [];
    });

  const lessonCounts = (id: string) => { const state = byId.get(id); return state ? { done: state.lessonsDone ?? 0, total: state.lessonsTotal ?? 0 } : undefined; };
  const paths: PathSummary[] = PATHS.map((path) => ({
    id: path.id, title: path.title, blurb: path.blurb, audience: path.audience, estWeeks: path.estWeeks,
    steps: path.steps.map((step) => {
      const state = byId.get(step.courseId);
      return { ...step, available: Boolean(state), title: state?.title ?? step.courseId, solved: state?.solved ?? 0, total: state?.total ?? 0, complete: state?.complete ?? false };
    }),
    ...pathProgress(path, completed, isAvailable),
    ...pathLessonProgress(path, lessonCounts),
    nextCourseId: nextInPath(path, completed, isAvailable)?.courseId ?? null,
  }));

  const pick = recommendNext(effective.id, states, completed);
  const picked = pick ? byId.get(pick.courseId) : undefined;
  const recommendation: PathRecommendation | null = pick && picked ? {
    course: summary(picked), lesson: entryLesson(picked), reason: pick.reason,
    pathId: pick.pathId, pathTitle: pathById(pick.pathId)?.title ?? null, note: pick.step?.note ?? null,
    unmetPrereqs: prereqsFor(picked.id).flatMap((id) => { const state = byId.get(id); return state && !state.complete ? [{ id, title: state.title }] : []; }),
  } : null;

  const overview: PathOverview = { chosenPathId: chosenPath?.id ?? null, effectivePathId: effective.id, inProgress, paths, recommendation };
  const detailState = courseId ? byId.get(courseId) : undefined;
  if (detailState) {
    const detail: PathCourseDetail = {
      ...summary(detailState),
      xpEarned: xpEarned(detailState),
      lessonsLeft: detailState.open.length,
      remainingLessons: detailState.open.slice(0, REMAINING_LESSON_CAP).flatMap((lesson) => {
        const location = lessonLocation(detailState.id, lesson.moduleId, lesson.lessonId, lesson.exerciseId ?? undefined);
        return location ? [{ ...location, left: lesson.left }] : [];
      }),
      prereqs: prereqsFor(detailState.id).flatMap((id) => { const state = byId.get(id); return state ? [{ id, title: state.title, complete: state.complete }] : []; }),
      paths: pathsIncluding(detailState.id).map(({ path, index, step }) => ({
        id: path.id, title: path.title, position: index + 1, steps: path.steps.length, optional: Boolean(step.optional), note: step.note ?? null,
      })),
    };
    overview.course = detail;
  }
  return overview;
}

/** The first `count` loaded courses of a path that are not complete yet: what onboarding offers to place out of. */
export function placementCourses(pathId: string | null, count = 3): string[] {
  const path = pathById(pathId) ?? pathById(MAIN_PATH_ID) ?? PATHS[0];
  const loaded = new Set(getCourses().map((course) => course.id));
  return path.steps.filter((step) => !step.optional && loaded.has(step.courseId)).slice(0, count).map((step) => step.courseId);
}
