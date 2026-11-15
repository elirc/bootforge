// C1: the Today home screen and the "clear today's queue" daily goal, plus the practice defaults (seat 4 F5).
import { getExercise, lessonLocation } from './content.ts';
import { db, getDailyNew, getDismissals, getResume, getState, setState, localDay, reviewsClearedOn, stats } from './db.ts';
import { dueReviewGroups, rereadItems, weakSkills } from './learning.ts';
import { practiceSet } from './insights.ts';
import { checkpointRecommendation } from './checkpoints.ts';
import { getChosenPath, pathOverview, placementCourses } from './path.ts';
import { pathById } from '../shared/paths.ts';
import type { DailyQueue, OnboardingState, PracticeMode, TodayOverview } from '../shared/types.ts';

const SELF_RATED = new Set(['flashcard', 'written']);

/**
 * Placement, assessment and retrieval contexts: a first pass made in them is not "new work" for the daily goal.
 * 'recall' (wave 17): a Quick recall item served in a later lesson is retrieval of earlier material, not new material.
 */
export const NOT_NEW_CONTEXTS: ReadonlySet<string> = new Set(['pretest', 'check', 'checkpoint', 'recap', 'recall']);

/**
 * Exercises first solved today (local day): today's "new" work. Not counted: self-rated ones, a first solve that
 * cleared a due review (it already counts as a review), and a first pass made in a pre-test, skill check, checkpoint,
 * recap probe or Quick recall item (server-confirmed contexts, see server/index.ts registerGradeContext).
 */
export function newSolvedToday(now: Date): number {
  const today = localDay(now);
  const since = new Date(now.getTime() - 2 * 86400000).toISOString();
  const rows = db.prepare("SELECT exercise_id, solved_at FROM progress WHERE status = 'solved' AND solved_at >= ?").all(since) as { exercise_id: string; solved_at: string }[];
  const reviewed = reviewsClearedOn(today);
  const firstPassContext = db.prepare('SELECT context FROM submissions WHERE exercise_id = ? AND pass = 1 ORDER BY id LIMIT 1');
  return rows.filter((row) => localDay(row.solved_at) === today && !SELF_RATED.has(getExercise(row.exercise_id)?.type ?? 'flashcard') && !reviewed.has(row.exercise_id) &&
    !NOT_NEW_CONTEXTS.has((firstPassContext.get(row.exercise_id) as { context: string | null } | undefined)?.context ?? '')).length;
}

/** True when the learner has never submitted anything before today (their first day). */
function firstDay(now: Date): boolean {
  const start = new Date(now); start.setHours(0, 0, 0, 0);
  return !db.prepare('SELECT 1 FROM submissions WHERE submitted_at < ? LIMIT 1').get(start.toISOString());
}

/**
 * Today's queue: every due review task (counted once per exercise, F13), every due "re-read" item, and the
 * learner's chosen number of new exercises. The ring shows the share of that queue done today, not XP.
 */
export function dailyQueue(now = new Date()): DailyQueue {
  const newTarget = getDailyNew();
  const reviewsDue = dueReviewGroups(now).length;
  const rereadsDue = rereadItems(now).filter((item) => !item.opened).length;
  const reviewsCleared = reviewsClearedOn(localDay(now)).size;
  const newDone = newSolvedToday(now);
  const total = reviewsCleared + reviewsDue + rereadsDue + newTarget;
  const done = reviewsCleared + Math.min(newDone, newTarget);
  // An empty queue on the learner's first day is not an achievement: nothing was due and nothing was done yet.
  const startHere = reviewsDue === 0 && rereadsDue === 0 && reviewsCleared === 0 && newDone === 0 && firstDay(now);
  const cleared = !startHere && reviewsDue === 0 && rereadsDue === 0 && newDone >= newTarget;
  return { newTarget, newDone, reviewsDue, reviewsCleared, rereadsDue, progress: cleared ? 1 : total ? Math.min(1, done / total) : startHere ? 0 : 1, cleared, todayXp: stats().todayXp,
    ...(startHere ? { startHere: true } : {}) };
}

const EMPTY_ONBOARDING: OnboardingState = { pathId: null, experience: null, minutesPerDay: null, placement: [], completedAt: null, dismissed: false };

export function getOnboarding(): OnboardingState {
  const stored = getState<Partial<OnboardingState>>('onboarding');
  return { ...EMPTY_ONBOARDING, ...(stored && typeof stored === 'object' ? stored : {}) };
}

/** Minutes per day → new exercises per day (about five minutes each, reviews first). */
export function newCountForMinutes(minutes: number): number {
  // 10 minutes used to mean "reviews only", so a brand-new learner's first queue was empty ("cleared" on day one).
  return minutes < 10 ? 0 : minutes <= 20 ? 3 : minutes <= 40 ? 5 : 10;
}

export function saveOnboarding(input: { pathId?: string | null; experience?: OnboardingState['experience']; minutesPerDay?: number | null; dismissed?: boolean }, now = new Date()): OnboardingState {
  const current = getOnboarding();
  const pathId = input.pathId !== undefined ? (pathById(input.pathId) ? input.pathId : null) : current.pathId;
  const next: OnboardingState = {
    ...current,
    pathId,
    experience: input.experience !== undefined ? input.experience : current.experience,
    minutesPerDay: input.minutesPerDay !== undefined ? input.minutesPerDay : current.minutesPerDay,
    dismissed: input.dismissed ?? current.dismissed,
  };
  // New learners start at the beginning; anyone with prior experience is offered a placement check.
  next.placement = next.experience && next.experience !== 'new' ? placementCourses(pathId, 3) : [];
  if (!input.dismissed) next.completedAt = now.toISOString();
  setState('onboarding', next);
  return next;
}

export function todayOverview(now = new Date()): TodayOverview {
  const reviews = dueReviewGroups(now);
  const rereads = rereadItems(now);
  const path = pathOverview();
  const effective = path.paths.find((p) => p.id === path.effectivePathId) ?? null;
  // One shakiest-skill mini drill: the weakest skill that still has unsolved exercises to draw from.
  let drill: TodayOverview['drill'] = null;
  for (const skill of weakSkills(5)) {
    const available = practiceSet({ mode: 'unsolved', skill: skill.id, count: 1 }).available;
    if (available > 0) { drill = { skill, available }; break; }
  }
  const resume = getResume();
  const onboarding = getOnboarding();
  const submissions = (db.prepare('SELECT COUNT(*) AS c FROM submissions').get() as { c: number }).c;
  return {
    queue: dailyQueue(now), reviews, rereads, drill, next: path.recommendation,
    lastVisited: resume ? lessonLocation(resume.courseId, resume.moduleId, resume.lessonId, resume.exerciseId) : null,
    pathId: path.chosenPathId, pathTitle: effective?.title ?? null,
    pathLessons: effective && effective.lessonsTotal ? { done: effective.lessonsDone ?? 0, total: effective.lessonsTotal } : null,
    needsOnboarding: !getChosenPath() && !onboarding.completedAt && !onboarding.dismissed && submissions === 0,
    onboarding, streak: stats().streak,
    // Wave 17 (A13): placement offers already finished or put off, stored on the server (POST /api/dismissals).
    placementDone: getDismissals().placement,
    // Section checkpoint: at most one suggestion per day (server/checkpoints.ts).
    checkpoint: checkpointRecommendation(now),
  };
}

/**
 * Where Practice starts when the URL does not say (F5): due reviews when anything is due; otherwise new
 * material from the chosen path's current course, or from the courses already started. Never a random
 * draw from the whole catalog for a new learner.
 */
export function practiceDefaults(now = new Date()): { mode: PracticeMode; courseId?: string; courseIds?: string[]; reason: 'due' | 'path' | 'started' | 'first' } {
  if (dueReviewGroups(now).length > 0) return { mode: 'daily', reason: 'due' };
  const path = pathOverview();
  const rec = path.recommendation;
  if (path.chosenPathId && rec) return { mode: 'unsolved', courseId: rec.course.id, reason: 'path' };
  if (path.inProgress.length) return { mode: 'unsolved', courseIds: path.inProgress.map((item) => item.id), reason: 'started' };
  return rec ? { mode: 'unsolved', courseId: rec.course.id, reason: 'first' } : { mode: 'unsolved', reason: 'first' };
}
