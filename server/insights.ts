import { getCourses, toPublic } from './content.ts';
// e1-engine: lesson mastery, outcomes, calibration and skill milestones (activityStats, achievements).
import { lessonMasteryAll, studiedLessons as studiedLessonKeys } from './learning.ts';
import { allProjectEvidence, seenBadges } from './db.ts';
import type { Calibration, CourseGrowth } from '../shared/types.ts';
import { db, allProgress, allReviews, activityDays, stats, reviewsCleared, type ProgressRow } from './db.ts';
import { dueReviews } from './learning.ts';
import { allLessons, lessonProgress } from './path.ts';
import { knownLessons } from './db.ts';
// e2-daily: daily, drill and placement-check sets (practiceSet below).
import { dueQueue, drillable, type LessonEntry } from './path.ts';
import { studiedLessons } from './learning.ts';
// k4: the skill-<course> milestone of a course with key ideas.
import { courseReviewPassed, ideaCourses, ideaClearedLong } from './ideas.ts';
// @ts-ignore - plain JS module shared with tooling
import { estimateMinutes } from './tiers-core.mjs';
import type { PracticeItemV15, PracticeModeV15, PracticeSetV15 } from '../shared/types.ts';
import type { Achievement, ActivityStats, Course, CourseProgress, Exercise, ExerciseType, PracticeItem, PracticeMode, PracticeSet } from '../shared/types.ts';

interface Located { exercise: Exercise; courseId: string; courseTitle: string; moduleId: string; lessonId: string; lessonTitle: string }

function located(): Located[] {
  return getCourses().flatMap((course) => course.modules.flatMap((mod) => mod.lessons.flatMap((lesson) =>
    lesson.exercises.map((exercise) => ({ exercise, courseId: course.id, courseTitle: course.title, moduleId: mod.id, lessonId: lesson.id, lessonTitle: lesson.title })))));
}

const isSolved = (row?: ProgressRow) => row?.status === 'solved';

function courseProgress(progress: Map<string, ProgressRow>, xpByExercise: Map<string, number>): CourseProgress[] {
  // An archived course counts only if the learner worked in it, so its earned progress is never lost.
  const touched = (course: Course) =>
    course.modules.some((mod) => mod.lessons.some((lesson) => lesson.exercises.some((ex) => progress.has(ex.id))));
  return getCourses().filter((course) => !course.archived || touched(course)).map((course) => {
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
  const growth = courseGrowth(progress);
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
    byType: [...new Set(all.map((item) => item.exercise.type))].map((type) => ({
      type: type as ExerciseType,
      total: all.filter((item) => item.exercise.type === type).length,
      solved: solvedRows.filter((item) => item.exercise.type === type).length,
    })).filter((entry) => entry.total > 0),
    courses: courseProgress(progress, xpByExercise()).map((course) => ({ ...course, lessonsStudied: growth.find((row) => row.courseId === course.id)?.studied ?? 0 })),
    growth: growth.filter((row) => row.studied > 0),
    calibration: calibration(),
    evidence: allProjectEvidence(),
  };
}

/**
 * Growth per course, as outcomes reached. Coarse rule (documented): a course's outcomes count as reached once every
 * core lesson in it is mastered (each core item passed without help at least once) or tested out. Courses list
 * their outcomes, not a per-lesson mapping, so partial progress shows as lessons mastered instead.
 */
function courseGrowth(progress: Map<string, ProgressRow>): CourseGrowth[] {
  const known = knownLessons();
  const mastery = lessonMasteryAll(progress, known);
  const studied = studiedLessonKeys();
  return getCourses().map((course) => {
    const keys = course.modules.flatMap((mod) => mod.lessons.map((lesson) => `${course.id}/${mod.id}/${lesson.id}`)).filter((key) => mastery.has(key));
    const states = keys.map((key) => mastery.get(key)!);
    const mastered = states.filter((state) => state.mastered).length;
    return {
      courseId: course.id, title: course.title, order: course.order, lessons: keys.length,
      studied: keys.filter((key) => studied.has(key)).length, complete: states.filter((state) => state.complete).length, mastered,
      toRedo: states.reduce((sum, state) => sum + state.toRedo, 0), outcomes: course.outcomes ?? [], reached: keys.length > 0 && mastered === keys.length,
    };
  });
}

/** How often "Sure" and "Not sure" answers were right (verified formats only), and recent confident misses. */
function calibration(now = new Date()): Calibration {
  const rows = db.prepare("SELECT confidence, pass, submitted_at FROM submissions WHERE confidence IS NOT NULL AND (verified IS NULL OR verified = 1)").all() as { confidence: string; pass: number; submitted_at: string }[];
  const since = new Date(now.getTime() - 30 * 86400000).toISOString();
  const tally = (value: string) => ({ total: rows.filter((row) => row.confidence === value).length, passed: rows.filter((row) => row.confidence === value && row.pass).length });
  return { sure: tally('sure'), unsure: tally('unsure'), surprises: rows.filter((row) => row.confidence === 'sure' && !row.pass && row.submitted_at >= since).length };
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

  // ---- Since wave 15: skill milestones replace volume badges (solve and XP counts). ----
  const mastery = lessonMasteryAll(progress, knownLessons());
  const masteredLessons = [...mastery.values()].filter((state) => state.mastered).length;
  const recodes = (db.prepare("SELECT COUNT(*) AS c FROM review_log WHERE mode IN ('recode', 'alternate')").get() as { c: number }).c;
  // A "30-day review": a code item re-coded from memory 28+ days after it was first learned.
  const monthReviews = db.prepare("SELECT skill_id FROM review_log WHERE mode IN ('recode', 'alternate') AND age_days >= 28").all() as { skill_id: string }[];
  const monthByCourse = new Set(monthReviews.map((row) => row.skill_id.split('/')[0]));
  const seenList = seenBadges();
  const seen = new Set(seenList ?? []);
  const studied = studiedLessonKeys();

  const current = [
    badge('first-solve', 'First Steps', 'Complete your first exercise.', '👣', 'milestones', solved.length, 1),
    badge('mastered-1', 'Clean Sheet', 'Master a lesson: pass every core exercise without hints or a revealed answer.', '🧱', 'mastery', masteredLessons, 1),
    badge('mastered-10', 'Solid Ground', 'Master 10 lessons.', '🏗', 'mastery', masteredLessons, 10),
    badge('recode-1', 'From Memory', 'Re-code an exercise from a blank editor in a review.', '🧠', 'mastery', recodes, 1),
    badge('review-30d', 'Long Memory', 'Re-code an exercise from memory 30 days after you learned it.', '🗓', 'consistency', monthReviews.length, 1),
    badge('review-1', 'Second Look', 'Clear a scheduled review without hints.', '🔁', 'consistency', cleared, 1),
    badge('review-25', 'Spaced Out', 'Clear 25 scheduled reviews without hints.', '🧩', 'consistency', cleared, 25),
    badge('streak-3', 'On a Roll', 'Practice 3 days in a row.', '📅', 'consistency', base.bestStreak, 3),
    badge('streak-7', 'Week Warrior', 'Practice 7 days in a row.', '📆', 'consistency', base.bestStreak, 7),
    badge('streak-30', 'Habit Formed', 'Practice 30 days in a row.', '🏆', 'consistency', base.bestStreak, 30),
    badge('all-formats', 'Well Rounded', 'Complete at least one exercise of every type available.', '🎯', 'coverage', typesSolved, typesAvailable),
    badge('module-1', 'Module Cleared', 'Complete every core exercise in a module.', '📦', 'coverage', completedModules, 1),
    badge('module-10', 'Module Collector', 'Complete every core exercise in 10 modules.', '🗃', 'coverage', completedModules, 10),
    badge('course-1', 'Course Graduate', 'Complete every core exercise in a course.', '🎓', 'coverage', completedCourses, 1),
    badge('course-5', 'Polymath', 'Complete every core exercise in 5 courses.', '🧠', 'coverage', completedCourses, 5),
  ];

  // One milestone per course the learner works in: its outcomes, shown by mastering every core lesson (verified
  // passes without help) plus re-coding one of its exercises from memory 30 days after learning it.
  const skills: Achievement[] = [];
  const withIdeas = ideaCourses();
  for (const course of getCourses()) {
    const keys = course.modules.flatMap((mod) => mod.lessons.map((lesson) => `${course.id}/${mod.id}/${lesson.id}`)).filter((key) => mastery.has(key));
    if (!keys.length || !course.outcomes?.length) continue;
    const done = keys.filter((key) => mastery.get(key)!.mastered).length;
    if (withIdeas.has(course.id)) {
      // k4 (spec 4.4): core mastered + the course review passed + one key-idea review cleared at 28 days or more.
      const review = courseReviewPassed(course.id) ? 1 : 0;
      const long = ideaClearedLong(course.id) ? 1 : 0;
      const earned = done === keys.length && review === 1 && long === 1;
      if (!earned && !keys.some((key) => studied.has(key))) continue;
      skills.push({
        ...badge(`skill-${course.id}`, course.title, `You can now: ${course.outcomes.join('; ')}. Master every core lesson, pass the course review and keep one of its key ideas for 28 days.`, '🛠', 'mastery', done + review + long, keys.length + 2),
        courseId: course.id,
      });
      continue;
    }
    const month = monthByCourse.has(course.id) ? 1 : 0;
    const earned = done === keys.length && month === 1;
    if (!earned && !keys.some((key) => studied.has(key))) continue;
    skills.push({
      ...badge(`skill-${course.id}`, course.title, `You can now: ${course.outcomes.join('; ')}. Master every core lesson and re-code one of its exercises from memory after 30 days.`, '🛠', 'mastery', done + month, keys.length + 1),
      courseId: course.id,
    });
  }

  // Badges from before wave 15 that rewarded volume. Earned ones stay visible as legacy; locked ones are gone.
  const legacy = [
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
    badge('explorer-5', 'Explorer', 'Complete an exercise in 5 different courses.', '🗺', 'coverage', coursesTouched, 5),
    // Only badges already announced count (new solves no longer earn these); before any badge was recorded, the old rule.
  ].filter((item) => (seenList === null ? item.earned : seen.has(item.id))).map((item): Achievement => ({ ...item, earned: true, progress: item.goal, legacy: true }));

  return [...current, ...skills, ...legacy];
}

export interface PracticeFilters { mode?: PracticeMode | PracticeModeV15; courseId?: string; difficulty?: number; type?: string; skill?: string; count?: number; lesson?: string }

const REFRESH_AFTER_DAYS = 14;
/**
 * Placement check quick probes: short, objectively graded formats (no written, flashcards or long walkthroughs).
 * f-formats: `estimate` is quick; a `trace` only with at most 2 checkpoints of one variable each; review/branch are not.
 */
const CHECK_TYPES = new Set(['quiz', 'output', 'fill', 'match', 'spot', 'parsons', 'trace', 'estimate']);
const isQuickProbe = (ex: Exercise) => {
  if (!CHECK_TYPES.has(ex.type) || ex.difficulty > 2) return false;
  const checkpoints = (ex as { checkpoints?: { vars?: unknown[] }[] }).checkpoints ?? [];
  return ex.type !== 'trace' || (checkpoints.length <= 2 && checkpoints.every((cp) => (cp.vars ?? []).length <= 1));
};
/** Placement check: lessons per probe unit (a module, split into groups of at most this many lessons). */
const CHECK_UNIT_LESSONS = 3;
/** Placement check: estimated minutes per run. A longer course continues in the next run. */
const CHECK_BUDGET_MINUTES = 15;
/** Placement check: the last unit of a run may go over the budget by this much (x1, RE-06). */
const CHECK_OVERFLOW_MINUTES = 3;

/** Random drill set. App code (not course content), so server-side randomness is fine here. */
export function practiceSet(filters: PracticeFilters, random: () => number = Math.random): PracticeSetV15 {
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
  const archivedIds = new Set(getCourses().filter((course) => course.archived).map((course) => course.id));
  const shuffle = <T,>(items: T[], take: number) => {
    const picked = [...items];
    // Partial Fisher–Yates: only shuffle the slots we return.
    for (let i = 0; i < Math.min(take, picked.length); i++) {
      const j = i + Math.floor(random() * (picked.length - i));
      [picked[i], picked[j]] = [picked[j], picked[i]];
    }
    return picked.slice(0, take);
  };
  const toItem = (item: Located, extra: Partial<PracticeItemV15> = {}): PracticeItemV15 => ({
    exercise: { ...toPublic(item.exercise), status: (progress.get(item.exercise.id)?.status ?? 'new') as PracticeItem['exercise']['status'], mastery: progress.get(item.exercise.id)?.mastery ?? null },
    url: `/lesson/${encodeURIComponent(item.courseId)}/${encodeURIComponent(item.moduleId)}/${encodeURIComponent(item.lessonId)}?exercise=${encodeURIComponent(item.exercise.id)}`,
    courseTitle: item.courseTitle,
    lessonTitle: item.lessonTitle,
    courseId: item.courseId, moduleId: item.moduleId, lessonId: item.lessonId,
    ...extra,
  });

  if (mode === 'check') {
    // Adaptive placement check (E-05): one unit per module, or per group of up to three lessons in a long module,
    // in course order. Each unit has two probes: a quick auto-graded item from its first lesson (not a quiz when
    // another kind exists), then, on every other unit, a verified code exercise from its last lesson (its quickest
    // core code item), because recognising an answer is weaker evidence than writing one; the other units get a
    // second quick item instead. A unit counts as known after both pass unaided.
    // Units are added until the run's estimate reaches CHECK_BUDGET_MINUTES (at least one unit); the client stops
    // early after two failed units. Optional lessons, finished lessons and tested-out lessons are skipped, so a
    // long course continues where the previous run stopped.
    const course = filters.courseId ? getCourses().find((c) => c.id === filters.courseId) : undefined;
    if (!course) return { items: [], available: 0 };
    const known = knownLessons();
    const open = allLessons().filter((entry) => entry.course === course && entry.core.length > 0 && !known.has(entry.key) && !lessonProgress(entry, progress, known).complete);
    const units: { key: string; title: string; lessons: LessonEntry[] }[] = [];
    for (const mod of course.modules) {
      const lessons = open.filter((entry) => entry.mod === mod);
      const groups = Math.ceil(lessons.length / CHECK_UNIT_LESSONS);
      for (let g = 0; g < groups; g++) {
        const part = lessons.slice(g * CHECK_UNIT_LESSONS, (g + 1) * CHECK_UNIT_LESSONS);
        units.push({ key: `${course.id}/${mod.id}#${g + 1}`, title: groups > 1 ? `${mod.title} (${g + 1} of ${groups})` : mod.title, lessons: part });
      }
    }
    const quickOf = (entry: LessonEntry) => entry.lesson.exercises.filter(isQuickProbe);
    const cost = (probes: Exercise[]) => probes.reduce((sum, ex) => sum + (estimateMinutes(ex) as number), 0);
    const probed = units.map((unit) => {
      const quick = unit.lessons.flatMap(quickOf);
      const firstQuick = quickOf(unit.lessons[0]);
      const pool = firstQuick.filter((ex) => ex.type !== 'quiz').length ? firstQuick.filter((ex) => ex.type !== 'quiz') : firstQuick.length ? firstQuick : quick;
      const probe = pool.length ? pool[Math.floor(random() * pool.length)] : undefined;
      // The code probe: from the unit's last lesson with core code, its quickest core code item (usually the d1
      // entry item, 3 min).
      const codeLesson = [...unit.lessons].reverse().find((entry) => entry.core.some((ex) => ex.type === 'code'));
      const code = codeLesson ? [...codeLesson.core].reverse().filter((ex) => ex.type === 'code')
        .sort((a, b) => (estimateMinutes(a) as number) - (estimateMinutes(b) as number))[0] : undefined;
      // The quick-only variant: a second quick item of another format (any other one when there is none).
      const secondQuick = quick.find((ex) => ex !== probe && ex.type !== probe?.type) ?? quick.find((ex) => ex !== probe);
      const quickProbes = [probe, secondQuick].filter((ex): ex is Exercise => Boolean(ex));
      const codeProbes = code ? [probe, code].filter((ex): ex is Exercise => Boolean(ex)) : quickProbes;
      return { unit, codeProbes, quickProbes };
    }).filter((item) => item.codeProbes.length > 0 || item.quickProbes.length > 0);
    // RE-06: units alternate between the code variant (a quick probe + a short coding task) and the quick-only
    // variant (two quick probes), starting with code, so a 15-minute run covers about three modules instead of one or
    // two at 8 minutes each. A code unit that does not fit falls back to its quick variant; the last unit may run
    // over the budget by CHECK_OVERFLOW_MINUTES; the run stops at the first unit that still does not fit.
    const run: { unit: (typeof probed)[number]['unit']; probes: Exercise[] }[] = [];
    let minutes = 0;
    let codeTurn = true;
    for (const item of probed) {
      if (minutes >= CHECK_BUDGET_MINUTES) break;
      const options: Exercise[][] = (codeTurn ? [item.codeProbes, item.quickProbes] : [item.quickProbes, item.codeProbes]).filter((probes) => probes.length);
      const fits: Exercise[] | undefined = options.find((probes) => !run.length || minutes + cost(probes) <= CHECK_BUDGET_MINUTES + CHECK_OVERFLOW_MINUTES);
      if (!fits) break;
      run.push({ unit: item.unit, probes: fits });
      minutes += cost(fits);
      codeTurn = !fits.some((ex) => ex.type === 'code');
    }
    const items = run.flatMap(({ unit, probes }) => probes.map((exercise) => {
      const entry = unit.lessons.find((l) => l.lesson.exercises.includes(exercise)) ?? unit.lessons[0];
      return toItem({ exercise, courseId: course.id, courseTitle: course.title, moduleId: entry.mod.id, lessonId: entry.lesson.id, lessonTitle: entry.lesson.title }, {
        reason: 'check', minutes: estimateMinutes(exercise) as number,
        unit: { key: unit.key, title: unit.title, lessons: unit.lessons.map((l) => ({ courseId: course.id, moduleId: l.mod.id, lessonId: l.lesson.id, title: l.lesson.title })) },
      });
    }));
    return { items, available: probed.length, budgetMinutes: CHECK_BUDGET_MINUTES, minutes };
  }

  if (mode === 'daily') {
    // Due reviews (most overdue first, one entry per exercise), due flashcards and redo items, then a few
    // long-untouched solved exercises so finished material keeps getting retrieved instead of silently decaying.
    const byId = new Map(all.map((item) => [item.exercise.id, item]));
    const seen = new Set<string>();
    const reviews: PracticeItemV15[] = [];
    for (const due of dueQueue(now)) {
      const item = byId.get(due.exerciseId);
      if (!item || seen.has(due.exerciseId) || !matches(item)) continue;
      seen.add(due.exerciseId);
      const blank = due.mode === 'recode' || due.mode === 'alternate';
      reviews.push(toItem(item, {
        reason: due.kind === 'card' || due.kind === 'redo' ? due.kind : 'review', reviewReason: due.reason, skillTitle: due.skillTitle,
        ...(due.mode ? { reviewMode: due.mode } : {}), ...(blank && item.exercise.type === 'code' ? { recodeStarter: due.starter ?? '' } : {}),
      }));
    }
    const lastTouched = new Map((db.prepare('SELECT exercise_id, MAX(submitted_at) AS t FROM submissions GROUP BY exercise_id').all() as { exercise_id: string; t: string }[]).map((row) => [row.exercise_id, row.t]));
    const cutoff = new Date(now.getTime() - REFRESH_AFTER_DAYS * 86400000).toISOString();
    const stale = all.filter((item) => !seen.has(item.exercise.id) && matches(item) && isSolved(progress.get(item.exercise.id)) &&
      (lastTouched.get(item.exercise.id) ?? progress.get(item.exercise.id)?.solved_at ?? '') < cutoff);
    const reviewSlice = reviews.slice(0, count);
    const refresh = shuffle(stale, Math.min(3, count - reviewSlice.length)).map((item) => toItem(item, { reason: 'refresh' }));
    return { items: [...reviewSlice, ...refresh], available: reviews.length + stale.length };
  }

  if (mode === 'drill') {
    // Drill (E-14): only lessons the learner studied (worked in or tested out), filtered by method, course, skill or
    // one lesson (`lesson` = course/module/lesson). Unsolved core steps stay with their lesson's first pass;
    // archived courses only when chosen explicitly.
    const studied = studiedLessons();
    const drill = all.filter((item) => matches(item) && (!filters.lesson || `${item.courseId}/${item.moduleId}/${item.lessonId}` === filters.lesson) &&
      drillable(item.exercise, studied, progress, Boolean(filters.courseId)));
    return { items: shuffle(drill, count).map((item) => toItem(item, { reason: 'drill' })), available: drill.length };
  }

  const matched = all.filter((item) => {
    if (!matches(item)) return false;
    const row = progress.get(item.exercise.id);
    // Archived courses are only drilled when chosen explicitly, or for work the learner already did there.
    if (!filters.courseId && archivedIds.has(item.courseId) && !progress.has(item.exercise.id)) return false;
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
