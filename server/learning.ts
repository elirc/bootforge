import { conceptMerges, getCourses, getExercise, lessonLocation } from './content.ts';
import { db, allProgress, allProjectEvidence, allReviews, saveReview, removeReview, allBookmarks, getResume, saveSubmission, exerciseState, localDay,
  retiredUnits, retireUnit, resurrectUnit, markTestedOut, testedOutLessons, getState, type ReviewRow } from './db.ts';
import { isRetired, locate, placementIndex } from './completion.ts';
import { probeCandidates } from './probes.ts';
import { isKeyIdea } from '../shared/key-ideas.ts';
import { MAIN_PATH_ID, pathById } from '../shared/paths.ts';
import { countWritten, writtenDiscountNote, writtenMinChars, isSeniorCriterion } from '../shared/written.ts';
import type { Exercise, GradeResult, LearningOverview, MissReason, ReviewGroup, RereadItem, ReviewItem, SkillSummary, WeakSkill } from '../shared/types.ts';

/**
 * Three kinds of skill:
 * - module: `courseId/moduleId`, shown as progress (always present, even for old JSON without metadata)
 * - concept: explicit shared ids that link exercises across courses (shown and reviewed)
 * - lesson: `courseId/moduleId/lessonId`, the review unit for module-level practice (reviewed, not shown)
 * Reviewing per lesson keeps "the thing you got wrong" in focus; concept reviews interleave courses.
 */
export type SkillKind = 'module' | 'concept' | 'lesson';
interface SkillDefinition { id: string; title: string; kind: SkillKind; exercises: Exercise[] }
interface Placement { courseOrder: number; lessonKey: string; courseId: string }

export const REVIEW_XP = 5;
/** Passing solved work again, unassisted, at least REFRESH_GAP_DAYS after its last pass. */
export const REFRESH_XP = 2;
const REFRESH_GAP_DAYS = 7;

/**
 * Failed submissions allowed before a first pass stops counting as independent. Closed-answer formats
 * give feedback precise enough to converge by guessing (and a quiz has only a few options), so a
 * guess-and-retry pass is recorded as assisted. Typed answers (fill) and full reorderings (parsons)
 * get one miss. Code, output (its miss already counts as assistance) and self-assessed work are exempt.
 */
export const RETRY_LIMITS: Partial<Record<Exercise['type'], number>> = { quiz: 0, spot: 0, match: 0, steps: 0, parsons: 1, fill: 1,
  // Newer formats: a Fermi estimate gets one miss, a diagram two (its checks name what is wrong);
  // an interview walk, a calibration and a review are one attempt each. Flashcard: typed recall only (see completeSubmission).
  estimate: 1, diagram: 2, interview: 0, calibrate: 0, review: 0, flashcard: 0 };

let cached: { courses: unknown; catalog: Map<string, SkillDefinition>; placement: Map<string, Placement>; members: Map<string, Set<Exercise>> } | null = null;

function build() {
  const courses = getCourses();
  if (cached?.courses === courses && cached.catalog.size) return cached;
  const catalog = new Map<string, SkillDefinition>();
  const placement = new Map<string, Placement>();
  const moduleTitles = new Map<string, string>();
  for (const course of courses) for (const mod of course.modules) moduleTitles.set(`${course.id}/${mod.id}`, `${course.title}: ${mod.title}`);
  // Membership is tracked in a Set per skill: `exercises.includes` was quadratic for large concept skills.
  const members = new Map<string, Set<Exercise>>();
  const add = (id: string, title: string, kind: SkillKind, ex: Exercise) => {
    let skill = catalog.get(id);
    if (!skill) {
      skill = { id, title, kind, exercises: [] };
      catalog.set(id, skill);
      members.set(id, new Set());
    }
    const seen = members.get(id)!;
    if (seen.has(ex)) return;
    seen.add(ex);
    skill.exercises.push(ex);
  };
  for (const course of courses) for (const mod of course.modules) for (const lesson of mod.lessons) {
    const moduleId = `${course.id}/${mod.id}`;
    const lessonKey = `${moduleId}/${lesson.id}`;
    for (const ex of lesson.exercises) {
      placement.set(ex.id, { courseOrder: course.order, lessonKey, courseId: course.id });
      add(moduleId, moduleTitles.get(moduleId)!, 'module', ex);
      add(lessonKey, `${course.title}: ${lesson.title}`, 'lesson', ex);
      for (const id of new Set(ex.skills ?? [])) {
        if (id === moduleId) continue;
        // A module id reused by another course (e.g. advanced SQL tagging sql-data/queries) stays a module skill.
        const title = moduleTitles.get(id) ?? conceptTitle(id);
        add(id, title, moduleTitles.has(id) ? 'module' : 'concept', ex);
      }
    }
  }
  cached = { courses, catalog, placement, members };
  return cached;
}

/** True when `exerciseId` belongs to skill `skillId` (O(1); the catalog keeps a member set per skill). */
function isMember(skillId: string, exerciseId: string): boolean {
  const { members } = build();
  const ex = getExercise(exerciseId);
  return Boolean(ex && members.get(skillId)?.has(ex));
}

/**
 * Course position for "is this course earlier than that one" (S4): the learner's chosen path (or the main path when
 * none is chosen) orders the courses it lists; a pair not both on that path falls back to catalog order.
 */
function courseRank(): (a: { courseId: string; order: number }, b: { courseId: string; order: number }) => number {
  const chosen = getState<string>('path');
  const steps = (pathById(typeof chosen === 'string' ? chosen : null) ?? pathById(MAIN_PATH_ID))?.steps ?? [];
  const position = new Map(steps.map((step, i) => [step.courseId, i]));
  return (a, b) => {
    const pa = position.get(a.courseId), pb = position.get(b.courseId);
    return pa !== undefined && pb !== undefined ? pa - pb : a.order - b.order;
  };
}
export const _courseRankForTests = courseRank;

/** Review-target formats a guess cannot pass, preferred for key-idea reviews. */
const NON_GUESSABLE = new Set<Exercise['type']>(['code', 'output', 'fill', 'parsons']);
const isKeyIdeaUnit = (unit: SkillDefinition) => unit.kind === 'concept' && isKeyIdea(unit.id);

/** Lesson keys the learner has any progress in (an attempt, a hint, a reveal) or has tested out of. */
function touchedLessons(progress: Map<string, unknown>): Set<string> {
  const { placement } = build();
  const keys = new Set<string>(testedOutLessons().keys());
  for (const id of progress.keys()) { const place = placement.get(id); if (place) keys.add(place.lessonKey); }
  return keys;
}

const ACRONYMS = new Set(['api', 'aria', 'crud', 'css', 'csv', 'dom', 'dto', 'fp', 'html', 'http', 'id', 'io', 'js', 'json', 'jwt', 'lru', 'slo', 'sql', 'sse', 'ts', 'ttl', 'ui', 'url']);

/** `crud-validation` → "CRUD Validation": title-cases a concept id, keeping known acronyms upper-case. */
export function conceptTitle(id: string): string {
  return id.split(/[./_-]+/).filter(Boolean)
    .map((word) => ACRONYMS.has(word.toLowerCase()) ? word.toUpperCase() : word[0].toUpperCase() + word.slice(1)).join(' ');
}

export function skillCatalog(): Map<string, SkillDefinition> {
  return build().catalog;
}

/** Skill ids whose review schedule an exercise affects: its lesson plus its concept skills. */
function reviewUnits(exercise: Exercise): SkillDefinition[] {
  const { catalog, placement } = build();
  const lesson = placement.get(exercise.id);
  const units = lesson ? [catalog.get(lesson.lessonKey)!] : [];
  for (const id of exercise.skills ?? []) {
    const skill = catalog.get(id);
    if (skill?.kind === 'concept') units.push(skill);
  }
  return units;
}

function dayFrom(now: Date, days: number): string {
  return new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
}

/**
 * Interval ladder (days) after independent clears. The first independent pass schedules the first rung; each
 * due, independent clear climbs one rung. A 30-day cap meant ~45 reviews a day for someone who finished the
 * catalog; the long rungs plus retirement keep the steady-state load small.
 */
export const INTERVAL_LADDER = [2, 7, 21, 60, 150] as const;
/** Clears at an interval of at least this many days count toward retirement. */
export const LONG_INTERVAL_DAYS = 60;
/** A unit is retired (no more reviews) after this many long clears; any later miss resurrects it. */
export const RETIRE_AFTER_LONG_CLEARS = 2;
/** Consecutive missed days on a unit's review task that turn it into a "re-read the lesson" item. */
export const LEECH_MISSES = 3;
/** Tested-out lessons get one confirming review this many days later. */
export const TESTED_OUT_REVIEW_DAYS = 7;

/** The rung above `current` (the top rung repeats). */
export function nextInterval(current: number): number {
  return INTERVAL_LADDER.find((days) => days > current) ?? INTERVAL_LADDER[INTERVAL_LADDER.length - 1];
}

/** Deterministic spread so long-interval reviews do not all land on one day: ±1 day, ±5% on the long rungs. */
function jitter(key: string, days: number): number {
  if (days < 7) return days;
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  const spread = Math.max(1, Math.floor(days / 20));
  return days + (Math.abs(hash) % (2 * spread + 1)) - spread;
}

/**
 * Flashcards and written responses are graded by the learner, so every submission of one is stored as
 * `assisted`. They can neither prove independent recall nor clear a review, which makes them unusable
 * as review targets and makes a pass on one a neutral event for the schedule.
 */
function isSelfAssessed(exercise: Exercise): boolean {
  // A typed-recall flashcard (with `accept`) is graded by blankMatches, so it is real retrieval.
  return (exercise.type === 'flashcard' && !exercise.accept?.length) || exercise.type === 'written';
}

/**
 * Picks the task for a review. Ranking, most significant first:
 * 1. tier: a declared variant of the source, then solved-vs-unsolved fit (see below);
 * 2. rotation: the exercise that has cleared the fewest reviews, so successive reviews walk through the
 *    whole lesson/skill instead of bouncing between its two best-scoring exercises;
 * 3. fit: format, difficulty, cross-lesson interleaving;
 * 4. least recently used as a review, then id (deterministic).
 * `excludeId` removes one more exercise from the pool (the review's original source on a retarget).
 */
const RETRIEVAL_FIT: Partial<Record<Exercise['type'], number>> = { output: 4, fill: 3, code: 2 };

function reviewCandidate(source: Exercise, unit: SkillDefinition, passed: boolean, assisted: boolean, excludeId?: string): Exercise | undefined {
  const reviewed = new Map((db.prepare('SELECT exercise_id, COUNT(*) AS uses, MAX(id) AS last FROM review_log GROUP BY exercise_id').all() as { exercise_id: string; uses: number; last: number }[])
    .map((row) => [row.exercise_id, row]));
  const progress = new Map(allProgress().map((row) => [row.exercise_id, row]));
  const { placement } = build();
  const sourcePlace = placement.get(source.id);
  const rank = courseRank();
  const concept = unit.kind === 'concept';
  // Concept reviews interleave courses, but only into lessons the learner has opened work in (or tested out of):
  // a concept review used to send a learner into a d3 challenge of a course they had never started.
  const touched = concept ? touchedLessons(progress) : null;
  const before = (candidate: Exercise) => {
    const place = placement.get(candidate.id);
    if (!sourcePlace) return true;
    return Boolean(place) && rank({ courseId: place!.courseId, order: place!.courseOrder }, { courseId: sourcePlace.courseId, order: sourcePlace.courseOrder }) <= 0;
  };
  // A self-assessed exercise could never clear the review it was chosen for, so it is never a candidate.
  // A skill made only of such exercises therefore gets no review at all rather than an unclearable one.
  const eligible = unit.exercises.filter((candidate) => candidate.id !== source.id && candidate.id !== excludeId && !isSelfAssessed(candidate) && !isRetired(candidate.id) && candidate.prompt.trim() !== source.prompt.trim() &&
    !(candidate.type === 'code' && source.type === 'code' && candidate.solution.trim() === source.solution.trim()) &&
    // Concept reviews never reach ahead into courses later in the path than the source (S4: by path position).
    (!concept || before(candidate)));
  // Fallback when no touched lesson has a candidate: the source's own course, at or below the source's difficulty.
  let candidates = concept ? eligible.filter((candidate) => touched!.has(placement.get(candidate.id)?.lessonKey ?? '')) : eligible;
  if (concept && !candidates.length) candidates = eligible.filter((candidate) => placement.get(candidate.id)?.courseId === sourcePlace?.courseId && candidate.difficulty <= source.difficulty);
  const cheapRetrieval = passed && !assisted;
  const keyIdea = isKeyIdeaUnit(unit);
  // Quizzes are a fallback only: with four options and answer-length tells, most quiz probes can be passed
  // by test-wiseness alone, so any other gradable format outranks them (seat 5, C5).
  const tier = (candidate: Exercise) => (candidate.type === 'quiz' ? 0 : 200) + (candidate.reviewOf === source.id ? 100 : 0) +
    // Key ideas: a format a guess cannot pass, then a different course from the source (cross-course retrieval).
    (keyIdea && NON_GUESSABLE.has(candidate.type) ? 40 : 0) +
    (keyIdea && placement.get(candidate.id)?.courseId !== sourcePlace?.courseId ? 10 : 0) +
    // Concept reviews stay at or below the source's difficulty: no surprise d3 challenge from another course.
    (concept && candidate.difficulty > source.difficulty ? -30 : 0) +
    // After a miss, fresh (unsolved) practice is the most useful. After an independent pass the review is
    // retrieval practice, so prefer work already solved: targeting the next unsolved exercise of the lesson
    // meant simply continuing the lesson "reviewed" it minutes later.
    (Boolean(progress.get(candidate.id)?.mastery) === cheapRetrieval ? 20 : 0);
  const fit = (candidate: Exercise) =>
    // After failure, re-practice the same format; after an independent pass, prefer generative retrieval:
    // predict the output, then fill in the blanks, then write the code.
    (cheapRetrieval ? (RETRIEVAL_FIT[candidate.type] ?? 0) : candidate.type === source.type ? 3 : 0) +
    (concept ? (candidate.difficulty <= source.difficulty ? 1 : 0) : candidate.difficulty >= source.difficulty ? 1 : 0) +
    (concept && placement.get(candidate.id)?.lessonKey !== sourcePlace?.lessonKey ? 2 : 0);
  const uses = (candidate: Exercise) => reviewed.get(candidate.id)?.uses ?? 0;
  const last = (candidate: Exercise) => reviewed.get(candidate.id)?.last ?? 0;
  return candidates.sort((a, b) => tier(b) - tier(a) || uses(a) - uses(b) || fit(b) - fit(a) || last(a) - last(b) || a.id.localeCompare(b.id))[0];
}

/**
 * A pending review whose task was retired (content/retired.json) could never be cleared, so it moves to
 * another task of the same unit (keeping its due date and interval), or is dropped when the unit has none.
 * Retired exercises are never chosen as new candidates (see reviewCandidate).
 */
export function retargetRetiredReviews(): void {
  // Concept ids merged by content/concept-overlay.json: a stored review or retired unit under the old id moves to the
  // new one (kept only when the new id has no pending review of its own: one pending review per unit).
  const merges = conceptMerges();
  const stored = allReviews();
  if (stored.some((review) => merges[review.skill_id]) || (Object.keys(merges).length && retiredUnits().size)) {
    const pendingIds = new Set(stored.map((review) => review.skill_id));
    for (const review of stored) {
      const to = merges[review.skill_id];
      if (!to || skillCatalog().has(review.skill_id)) continue;
      removeReview(review.skill_id);
      if (!pendingIds.has(to) && skillCatalog().get(to)) { saveReview({ ...review, skill_id: to }); pendingIds.add(to); }
    }
    for (const id of retiredUnits()) if (merges[id] && !skillCatalog().has(id)) {
      resurrectUnit(id);
      if (!pendingIds.has(merges[id])) db.prepare('INSERT OR IGNORE INTO retired_units (skill_id, retired_at) VALUES (?, ?)').run(merges[id], new Date().toISOString());
    }
  }
  for (const review of allReviews()) {
    // A concept review whose task lost that concept (overlay `remove`, e.g. `debugging` on spot exercises) retargets too.
    const lostConcept = review.kind !== 'reread' && skillCatalog().get(review.skill_id)?.kind === 'concept' && !isMember(review.skill_id, review.exercise_id);
    if (!isRetired(review.exercise_id) && !lostConcept) continue;
    const unit = skillCatalog().get(review.skill_id);
    const source = getExercise(review.source_exercise_id) ?? getExercise(review.exercise_id);
    const candidate = unit && source ? reviewCandidate(source, unit, false, false, review.exercise_id) : undefined;
    if (candidate) saveReview({ ...review, exercise_id: candidate.id });
    else removeReview(review.skill_id);
  }
}

/**
 * Each review is a different task. Passing the original task cannot clear it.
 *
 * Semantics for a pass on the exercise a review currently targets:
 * - due + independent: the review is cleared (see completeSubmission) and climbs one rung of INTERVAL_LADDER
 *   (2 → 7 → 21 → 60 → 150 days). The second clear made at an interval of 60+ days retires the unit; any
 *   later miss on it resurrects the unit.
 * - NOT yet due + independent (e.g. the learner reaches the target while working through the lesson): nothing
 *   is cleared. The review is only retargeted at a different exercise; due date, interval and reason are kept,
 *   so early practice can neither inflate the interval nor count as a review. The new task is never the
 *   review's own source; if the source is the only other option, the exercise just passed becomes the source,
 *   so `source_exercise_id !== exercise_id` always holds.
 * - self-assessed pass (flashcard/written, only possible for reviews stored before such targets were excluded):
 *   the unclearable review is retargeted the same way, or dropped when the skill has no gradable exercise.
 * A self-assessed pass is otherwise neutral: it never creates a review and never moves an existing one.
 *
 * Leeches: `countMiss` (a graded failed submission, not a hint or reveal) on a unit's own review task counts one
 * missed day. After LEECH_MISSES consecutive missed days the review becomes kind 'reread': it links to the lesson,
 * nothing else moves it, and it clears once the lesson has been opened and its probe is then passed.
 */
export function scheduleReview(exercise: Exercise, passed: boolean, assisted: boolean, now = new Date(), options: { countMiss?: boolean } = {}): void {
  const selfPass = passed && isSelfAssessed(exercise);
  const nowIso = now.toISOString();
  retargetRetiredReviews();
  const pending = new Map(allReviews().map((review) => [review.skill_id, review]));
  const units = reviewUnits(exercise);
  const unitIds = new Set(units.map((unit) => unit.id));
  const retired = retiredUnits();
  // Reviews created before lesson-level scheduling (keyed by module skill) are retired once their task is passed.
  for (const review of pending.values()) {
    if (!unitIds.has(review.skill_id) && review.exercise_id === exercise.id && passed && !assisted && skillCatalog().get(review.skill_id)?.kind !== 'concept') removeReview(review.skill_id);
  }
  for (const skill of units) {
    const existing = pending.get(skill.id);
    if (retired.has(skill.id) && !existing) {
      // A retired unit stays quiet on passes; a miss (failure, hint, reveal, assisted pass) brings it back.
      if (selfPass || (passed && !assisted)) continue;
      resurrectUnit(skill.id);
    }
    if (existing?.kind === 'reread') {
      // A leech waits for the learner to re-open the lesson; until then nothing moves it.
      if (!existing.opened_at) continue;
      if (existing.exercise_id !== exercise.id) continue;
      if (!passed) { saveReview({ ...existing, due_at: dayFrom(now, 1), reason: 'Re-read done: try this question again after a short break' }); continue; }
      if (assisted || selfPass || existing.due_at > nowIso) continue;
      // Opened and passed independently: back on the ladder from the first rung.
      const candidate = reviewCandidate(exercise, skill, true, false);
      if (!candidate) { removeReview(skill.id); continue; }
      saveReview({ skill_id: skill.id, source_exercise_id: exercise.id, exercise_id: candidate.id, due_at: dayFrom(now, INTERVAL_LADDER[0]), interval_days: INTERVAL_LADDER[0],
        reason: 'Back on track after re-reading: keep it fresh', kind: 'exercise', long_clears: 0, miss_streak: 0 });
      continue;
    }
    if (existing && existing.exercise_id !== exercise.id) {
      // Preserve a pending transfer assessment until that actual candidate is passed.
      // Self-assessed work is always recorded as assisted; a pass on it must not pull the review earlier.
      if (selfPass) continue;
      if (!passed || assisted) saveReview({ ...existing, due_at: existing.due_at < dayFrom(now, 1) ? existing.due_at : dayFrom(now, 1), reason: !passed ? 'A recent attempt needs more practice' : 'Practice without hints after assisted work' });
      continue;
    }
    if (existing && !passed) {
      const today = localDay(now);
      const counted = options.countMiss && existing.last_miss_day !== today;
      const streak = (existing.miss_streak ?? 0) + (counted ? 1 : 0);
      if (counted && streak >= LEECH_MISSES) {
        // Three missed days in a row: more retrieval attempts will not help. Send the learner back to the lesson.
        const probe = reviewCandidate(exercise, skill, false, true) ?? exercise;
        saveReview({ ...existing, kind: 'reread', opened_at: null, exercise_id: probe.id, due_at: nowIso, interval_days: 1, miss_streak: streak, last_miss_day: today,
          reason: 'Missed on three separate days: re-read the lesson, then try one question' });
        continue;
      }
      saveReview({ ...existing, due_at: dayFrom(now, 1), reason: 'Try this review again after a short break', interval_days: 1,
        miss_streak: streak, last_miss_day: counted ? today : existing.last_miss_day ?? null });
      continue;
    }
    if (selfPass && !existing) continue;
    if (existing && passed && (selfPass || (!assisted && existing.due_at > nowIso))) {
      // Not a real review (see the function comment): keep the schedule, only swap the task.
      const other = reviewCandidate(exercise, skill, passed, assisted, existing.source_exercise_id);
      const fallback = other ? undefined : reviewCandidate(exercise, skill, passed, assisted);
      if (other) saveReview({ ...existing, exercise_id: other.id });
      else if (fallback) saveReview({ ...existing, source_exercise_id: exercise.id, exercise_id: fallback.id });
      else if (selfPass) removeReview(skill.id);
      continue;
    }
    let days: number;
    let longClears = existing?.long_clears ?? 0;
    if (!passed || assisted) days = 1;
    else if (existing) {
      // A due review cleared independently: climb the ladder, or retire the unit after two long clears.
      if (existing.interval_days >= LONG_INTERVAL_DAYS) longClears++;
      // S1: a key idea never retires for good; it stays on the top rung (one retrieval every ~150 days).
      if (longClears >= RETIRE_AFTER_LONG_CLEARS && !isKeyIdeaUnit(skill)) { removeReview(skill.id); retireUnit(skill.id, now); continue; }
      days = nextInterval(existing.interval_days);
    } else days = INTERVAL_LADDER[0];
    const candidate = reviewCandidate(exercise, skill, passed, assisted);
    if (!candidate) {
      if (existing && passed) removeReview(skill.id);
      continue;
    }
    saveReview({
      skill_id: skill.id, source_exercise_id: exercise.id, exercise_id: candidate.id,
      due_at: dayFrom(now, jitter(`${skill.id}:${exercise.id}`, days)), interval_days: days, kind: 'exercise', long_clears: longClears,
      // An independent clear resets the leech counter; a miss keeps counting from where it was.
      miss_streak: passed && !assisted ? 0 : existing?.miss_streak ?? 0, last_miss_day: passed && !assisted ? null : existing?.last_miss_day ?? null,
      reason: !passed ? 'Revisit a skill from a failed attempt' : assisted ? 'Practice without hints after assisted work' : 'Keep an independently solved skill fresh',
    });
  }
}

/** Lesson to re-read for a leech: the unit's own lesson, or (for a concept) the lesson its source exercise sits in. */
function rereadLessonKey(review: ReviewRow): string | null {
  const skill = skillCatalog().get(review.skill_id);
  if (skill?.kind === 'lesson') return skill.id;
  return placementIndex().get(review.source_exercise_id)?.lessonKey ?? placementIndex().get(review.exercise_id)?.lessonKey ?? null;
}

/** Opening a lesson starts the second half of any leech pointing at it: the probe now clears it. */
export function markRereadOpened(courseId: string, moduleId: string, lessonId: string, now = new Date()): number {
  const key = `${courseId}/${moduleId}/${lessonId}`;
  let opened = 0;
  for (const review of allReviews()) {
    if (review.kind !== 'reread' || review.opened_at || rereadLessonKey(review) !== key) continue;
    saveReview({ ...review, opened_at: now.toISOString(), due_at: review.due_at < now.toISOString() ? review.due_at : now.toISOString() });
    opened++;
  }
  return opened;
}

/**
 * 'check' (skill check) and 'pretest' are placement probes: a miss schedules nothing. 'checkpoint' (section checkpoint)
 * and 'recap' (end-of-module recap probe) are ordinary graded work recorded with their context: a miss is a real miss.
 * 'recall' (wave 17: a Quick recall item the lesson page served) is ordinary graded work too; its context only keeps
 * its first solve out of the daily goal's "new" count.
 */
export type SubmissionContext = 'check' | 'pretest' | 'checkpoint' | 'recap' | 'recall';
export interface CompleteOptions { probe?: boolean; assisted?: boolean; context?: SubmissionContext }

/** True when no passing submission exists yet on any exercise of `courseId` (exercise ids start with `courseId/`). */
function firstPassInCourse(courseId: string): boolean {
  return !db.prepare('SELECT 1 FROM submissions WHERE pass = 1 AND substr(exercise_id, 1, ?) = ? LIMIT 1').get(courseId.length + 1, `${courseId}/`);
}

/**
 * S1, second half: the first pass in a course the learner had not touched brings back every key idea that course
 * carries and the learner already passed elsewhere, if that idea's unit is retired or has no pending review: one
 * review at the first rung, on a carrier from material already worked on (this course or earlier ones).
 * Returns the ids it scheduled. Never creates a second pending review for a unit.
 */
export function seedKeyIdeaReviews(courseId: string, source: Exercise, now = new Date()): string[] {
  const { catalog, placement } = build();
  const pending = new Set(allReviews().map((review) => review.skill_id));
  const retired = retiredUnits();
  const passedElsewhere = new Set((db.prepare('SELECT DISTINCT exercise_id FROM submissions WHERE pass = 1 AND assisted = 0 AND substr(exercise_id, 1, ?) != ?')
    .all(courseId.length + 1, `${courseId}/`) as { exercise_id: string }[]).map((row) => row.exercise_id));
  const seeded: string[] = [];
  for (const unit of catalog.values()) {
    if (!isKeyIdeaUnit(unit) || pending.has(unit.id)) continue;
    if (!unit.exercises.some((ex) => placement.get(ex.id)?.courseId === courseId && !isRetired(ex.id))) continue;
    if (!unit.exercises.some((ex) => passedElsewhere.has(ex.id) && !isSelfAssessed(ex))) continue;
    const candidate = reviewCandidate(source, unit, true, false);
    if (!candidate) continue;
    if (retired.has(unit.id)) resurrectUnit(unit.id);
    saveReview({ skill_id: unit.id, source_exercise_id: source.id, exercise_id: candidate.id, due_at: dayFrom(now, INTERVAL_LADDER[0]), interval_days: INTERVAL_LADDER[0],
      kind: 'exercise', long_clears: 0, miss_streak: 0, last_miss_day: null, reason: 'A new course builds on this key idea: retrieve it again' });
    seeded.push(unit.id);
  }
  return seeded;
}

/**
 * A missed checkpoint (or recap) item: bring the idea's own review unit to the first rung. An existing review keeps
 * its earlier due date (a miss may already have set it to tomorrow); a leech is left alone; a retired unit comes back.
 * Returns the review row now pending, or null when the idea has no other eligible task.
 */
export function scheduleKeyIdeaReview(unitId: string, source: Exercise, now = new Date(), reason = 'Missed in a checkpoint: retrieve it again soon'): ReviewRow | null {
  const unit = skillCatalog().get(unitId);
  if (!unit || unit.kind !== 'concept') return null;
  if (retiredUnits().has(unitId)) resurrectUnit(unitId);
  const existing = allReviews().find((review) => review.skill_id === unitId);
  const firstRung = dayFrom(now, INTERVAL_LADDER[0]);
  if (existing?.kind === 'reread') return existing;
  if (existing) {
    const next = { ...existing, due_at: existing.due_at < firstRung ? existing.due_at : firstRung, interval_days: Math.min(existing.interval_days, INTERVAL_LADDER[0]), long_clears: 0, reason };
    saveReview(next);
    return next;
  }
  const candidate = reviewCandidate(source, unit, false, false);
  if (!candidate) return null;
  const row: ReviewRow = { skill_id: unitId, source_exercise_id: source.id, exercise_id: candidate.id, due_at: firstRung, interval_days: INTERVAL_LADDER[0], kind: 'exercise', long_clears: 0, miss_streak: 0, last_miss_day: null, reason };
  saveReview(row);
  return row;
}

export function completeSubmission(exercise: Exercise, answer: string, result: GradeResult, now = new Date(), options: CompleteOptions = {}): GradeResult {
  const probe = options.probe || options.context === 'check' || options.context === 'pretest';
  const coursePlace = build().placement.get(exercise.id);
  const newCourse = result.pass && !result.selfAssessed && coursePlace ? firstPassInCourse(coursePlace.courseId) : false;
  // Only reviews that are actually due can be cleared. Passing a target early is ordinary practice:
  // no review_log row (it feeds the review badges), no review XP, no "review cleared" (scheduleReview retargets it).
  // A leech ("re-read") review only clears after its lesson was opened.
  const targeted = allReviews().filter((review) => review.exercise_id === exercise.id && review.due_at <= now.toISOString() && (review.kind !== 'reread' || Boolean(review.opened_at)));
  const lastPass = db.prepare('SELECT submitted_at FROM submissions WHERE exercise_id = ? AND pass = 1 ORDER BY id DESC LIMIT 1').get(exercise.id) as { submitted_at: string } | undefined;
  const solvedAt = (db.prepare('SELECT status, solved_at FROM progress WHERE exercise_id = ?').get(exercise.id) as { status: string; solved_at: string | null } | undefined);
  const previousPassAt = lastPass?.submitted_at ?? (solvedAt?.status === 'solved' ? solvedAt.solved_at : null);
  const failedBefore = (db.prepare('SELECT COUNT(*) AS c FROM submissions WHERE exercise_id = ? AND pass = 0').get(exercise.id) as { c: number }).c;
  // Self-rated flashcards earn no XP: XP should stand for work the grader verified. A typed-recall pass is verified.
  const xp = exercise.type === 'flashcard' && result.selfAssessed ? 0 : exercise.xp;
  // Self-rated work is assisted anyway, so the guess-and-retry limit never applies to it.
  const retryLimit = isSelfAssessed(exercise) || result.selfAssessed ? undefined : RETRY_LIMITS[exercise.type];
  // The stored context is a free-text column; db.ts types only the two placement contexts.
  const saved = saveSubmission(exercise.id, answer, result, xp, { retryLimit, assisted: options.assisted, context: options.context ?? (options.probe ? 'check' : undefined), now });
  const state = exerciseState(exercise.id);
  const assisted = state.submissions[0]?.assisted ?? false;
  const persist = () => { if (saved.submissionId) db.prepare('UPDATE submissions SET result_json = ? WHERE id = ?').run(JSON.stringify(saved), saved.submissionId); };
  if (saved.pass && !assisted && !targeted.length && !result.selfAssessed && previousPassAt
    && now.getTime() - new Date(previousPassAt).getTime() >= REFRESH_GAP_DAYS * 86400000) {
    db.prepare('INSERT INTO xp_events (ts, exercise_id, xp) VALUES (?, ?, ?)').run(now.toISOString(), exercise.id, REFRESH_XP);
    saved.xpAwarded += REFRESH_XP;
    saved.refreshXp = REFRESH_XP;
    persist();
  }
  if (saved.pass && !assisted && targeted.length) {
    const clearedAt = now.toISOString();
    for (const review of targeted) db.prepare('INSERT INTO review_log (skill_id, exercise_id, cleared_at) VALUES (?, ?, ?)').run(review.skill_id, exercise.id, clearedAt);
    db.prepare('INSERT INTO xp_events (ts, exercise_id, xp) VALUES (?, ?, ?)').run(clearedAt, exercise.id, REVIEW_XP);
    saved.xpAwarded += REVIEW_XP;
    saved.reviewXp = REVIEW_XP;
    saved.reviewCleared = true;
    if (targeted.some((review) => review.kind === 'reread')) saved.rereadCleared = true;
    persist();
  }
  // A failed skill-check or pretest probe is a placement signal, not a forgotten skill: no review for it.
  if (saved.pass || !probe) scheduleReview(exercise, saved.pass, assisted, now, { countMiss: !saved.pass && !result.selfAssessed });
  if (newCourse && saved.pass && coursePlace) seedKeyIdeaReviews(coursePlace.courseId, exercise, now);
  // Skill check: two first-try passes in a lesson (or every probe it has, if fewer) test the lesson out.
  if (options.context !== 'pretest' && probe && saved.pass && !assisted && failedBefore === 0) {
    const testedOut = recordCheckPass(exercise, now);
    if (testedOut) { saved.testedOut = testedOut; persist(); }
  }
  return saved;
}

/** How many first-try check passes a lesson needs before it counts as tested out. */
export const TEST_OUT_PROBES = 2;

/**
 * Marks the probe's lesson tested out once enough of its probes were passed first try in a skill check, and
 * seeds a single confirming review a week out instead of treating its exercises as new work.
 */
function recordCheckPass(exercise: Exercise, now: Date): { lessonKey: string; title: string } | null {
  const place = placementIndex().get(exercise.id);
  if (!place || place.lab) return null;
  const lesson = place.course.modules.find((mod) => mod.id === place.moduleId)?.lessons.find((l) => l.id === place.lessonId);
  if (!lesson) return null;
  const candidates = probeCandidates(lesson.exercises);
  if (!candidates.some((candidate) => candidate.id === exercise.id)) return null;
  const need = Math.min(TEST_OUT_PROBES, candidates.length);
  // A first-try pass: a passing check submission with no failed submission before it on that exercise.
  const passedFirstTry = candidates.filter((candidate) => {
    const rows = db.prepare('SELECT pass, context FROM submissions WHERE exercise_id = ? ORDER BY id').all(candidate.id) as { pass: number; context: string | null }[];
    const firstFail = rows.findIndex((row) => !row.pass);
    const checkPass = rows.findIndex((row) => row.pass && row.context === 'check');
    return checkPass >= 0 && (firstFail < 0 || firstFail > checkPass);
  });
  if (passedFirstTry.length < need) return null;
  if (!markTestedOut(place.courseId, place.moduleId, place.lessonId, now)) return null;
  const unit = skillCatalog().get(place.lessonKey);
  const existing = allReviews().find((review) => review.skill_id === place.lessonKey);
  // Leave a miss-driven (1-day) review alone; otherwise one confirming retrieval a week later.
  if (unit && (!existing || (existing.kind !== 'reread' && existing.interval_days > 1))) {
    const probeIds = new Set(passedFirstTry.map((candidate) => candidate.id));
    const target = (existing && !probeIds.has(existing.exercise_id) ? getExercise(existing.exercise_id) : undefined) ?? reviewCandidate(exercise, unit, true, false, passedFirstTry.find((c) => c.id !== exercise.id)?.id);
    if (target) saveReview({
      ...(existing ?? {}), skill_id: place.lessonKey, source_exercise_id: exercise.id, exercise_id: target.id,
      due_at: dayFrom(now, TESTED_OUT_REVIEW_DAYS), interval_days: TESTED_OUT_REVIEW_DAYS, kind: 'exercise', reason: 'Tested out: one quick retrieval a week later confirms it',
    });
  }
  return { lessonKey: place.lessonKey, title: lesson.title };
}

export function deferReview(skillId: string, now = new Date()): boolean {
  const review = allReviews().find((item) => item.skill_id === skillId);
  if (!review) return false;
  saveReview({ ...review, due_at: dayFrom(now, 1) });
  return true;
}

const MISS_REASON_TEXT: Record<MissReason, string> = {
  concept: 'You tagged a miss here as a concept gap: revisit the idea itself',
  misread: 'You tagged a misread prompt: restate the requirements before coding',
  syntax: 'You tagged a syntax slip: practice writing it cleanly',
  careless: 'You tagged a careless slip: check edge cases before submitting',
};
export const MISS_REASONS = Object.keys(MISS_REASON_TEXT) as MissReason[];

/** Learner's own diagnosis of a failed submission; it sharpens review reasons and the weak-skill ranking. */
export function tagMissReason(submissionId: number, reason: MissReason): { ok: true } | { error: string; status: number } {
  const row = db.prepare('SELECT exercise_id, pass FROM submissions WHERE id = ?').get(submissionId) as { exercise_id: string; pass: number } | undefined;
  if (!row) return { error: 'submission not found', status: 404 };
  if (row.pass) return { error: 'Only failed submissions can be tagged.', status: 400 };
  db.prepare('UPDATE submissions SET miss_reason = ? WHERE id = ?').run(reason, submissionId);
  for (const review of allReviews()) if (review.source_exercise_id === row.exercise_id) saveReview({ ...review, reason: MISS_REASON_TEXT[reason] });
  return { ok: true };
}

/** A miss that was followed by an independent pass of the same exercise counts this much. */
const RESOLVED_MISS_WEIGHT = 0.5;

/**
 * Skills ranked by the share of attempts that were misses (failed, or passed only with help).
 * - Each attempt counts at most once, so a score never exceeds 1; concept-gap tags rank ties.
 * - Misses on an exercise that was later passed independently count half (they decay, not vanish).
 * - Skills whose misses come from exactly the same exercises (a module and the concept tagged on
 *   those exercises) are the same weakness: only one is listed, preferring the concept.
 */
export function weakSkills(limit = 5, until?: string): WeakSkill[] {
  // `until` (ISO time) ranks the skills as they stood then, e.g. a week ago for the weekly review.
  const rows = (until
    ? db.prepare('SELECT exercise_id, pass, assisted, miss_reason FROM submissions WHERE submitted_at <= ? ORDER BY id').all(until)
    : db.prepare('SELECT exercise_id, pass, assisted, miss_reason FROM submissions ORDER BY id').all()) as { exercise_id: string; pass: number; assisted: number; miss_reason: string | null }[];
  if (!rows.length) return [];
  const byExercise = new Map<string, typeof rows>();
  for (const row of rows) {
    if (!byExercise.has(row.exercise_id)) byExercise.set(row.exercise_id, []);
    byExercise.get(row.exercise_id)!.push(row);
  }
  const ranked: (WeakSkill & { missedIn: string })[] = [];
  for (const skill of skillCatalog().values()) {
    if (skill.kind === 'lesson') continue;
    let attempts = 0, failed = 0, assisted = 0, conceptGaps = 0, weight = 0;
    const missed: string[] = [];
    for (const ex of skill.exercises) {
      const history = byExercise.get(ex.id) ?? [];
      let lastIndependent = -1;
      history.forEach((row, i) => { if (row.pass && !row.assisted) lastIndependent = i; });
      history.forEach((row, i) => {
        attempts++;
        const miss = !row.pass || Boolean(row.assisted);
        if (!row.pass) failed++;
        else if (row.assisted) assisted++;
        if (row.miss_reason === 'concept') conceptGaps++;
        if (miss) weight += i < lastIndependent ? RESOLVED_MISS_WEIGHT : 1;
      });
      if (history.some((row) => !row.pass || row.assisted)) missed.push(ex.id);
    }
    if (attempts < 3 || weight <= 0) continue;
    const score = Math.min(1, weight / attempts);
    ranked.push({ id: skill.id, title: skill.title, kind: skill.kind as WeakSkill['kind'], attempts, failed, assisted, conceptGaps, score: Math.round(score * 100) / 100, missedIn: missed.sort().join('\n') });
  }
  const order = (a: WeakSkill, b: WeakSkill) => b.score - a.score || b.conceptGaps - a.conceptGaps || b.attempts - a.attempts || a.id.localeCompare(b.id);
  ranked.sort(order);
  const kept: typeof ranked = [];
  for (const skill of ranked) {
    const twin = kept.findIndex((other) => other.missedIn === skill.missedIn);
    if (twin < 0) kept.push(skill);
    else if (skill.kind === 'concept' && kept[twin].kind === 'module') kept[twin] = skill;
  }
  return kept.sort(order).slice(0, limit).map(({ missedIn: _missedIn, ...skill }) => skill);
}

function toReviewItem(review: ReviewRow): ReviewItem | null {
  const ex = getExercise(review.exercise_id);
  const location = locate(review.exercise_id);
  const skill = skillCatalog().get(review.skill_id);
  if (!ex || !location || !skill) return null;
  return { skillId: skill.id, skillTitle: skill.title, dueAt: review.due_at, reason: review.reason, exerciseId: ex.id, title: ex.title, url: location.url, sourceExerciseId: review.source_exercise_id,
    ...(review.kind === 'reread' ? { kind: 'reread' as const, opened: Boolean(review.opened_at) } : {}) };
}

/** Due reviews, most overdue first. A leech waiting for its lesson to be re-read is not an exercise yet (see rereadItems). */
export function dueReviews(now = new Date()): ReviewItem[] {
  retargetRetiredReviews();
  return allReviews().filter((review) => review.due_at <= now.toISOString() && (review.kind !== 'reread' || review.opened_at)).flatMap((review) => toReviewItem(review) ?? []);
}

/**
 * Due reviews grouped by task (F13): one failed attempt can schedule a lesson review plus several concept reviews
 * that all land on the same exercise. Everything that counts or lists reviews uses these groups.
 */
export function groupReviews(items: ReviewItem[]): ReviewGroup[] {
  const groups = new Map<string, ReviewGroup>();
  const catalog = skillCatalog();
  for (const item of items) {
    let group = groups.get(item.exerciseId);
    if (!group) {
      const place = placementIndex().get(item.exerciseId);
      group = { exerciseId: item.exerciseId, title: item.title, url: item.url, courseTitle: place?.courseTitle ?? '', lessonTitle: place?.lessonTitle ?? '',
        dueAt: item.dueAt, reason: item.reason, covers: [], skillIds: [] };
      groups.set(item.exerciseId, group);
    }
    const kind = catalog.get(item.skillId)?.kind;
    // The lesson unit is implied by the task's own lesson; concepts are what "Covers:" adds.
    const label = kind === 'lesson' ? (catalog.get(item.skillId)?.title.split(': ').slice(1).join(': ') || item.skillTitle) : item.skillTitle;
    if (kind === 'lesson') group.covers.unshift(label); else group.covers.push(label);
    group.skillIds.push(item.skillId);
    if (item.dueAt < group.dueAt) { group.dueAt = item.dueAt; group.reason = item.reason; }
  }
  for (const group of groups.values()) group.covers = [...new Set(group.covers)];
  return [...groups.values()].sort((a, b) => a.dueAt.localeCompare(b.dueAt) || a.exerciseId.localeCompare(b.exerciseId));
}

/**
 * Due review groups, most overdue first within three bands: the course the learner is working in (the resume point)
 * first, then courses on the chosen (else main) path, then the rest. A long backlog therefore starts with what the
 * learner is studying now instead of a course they finished months ago.
 */
export function dueReviewGroups(now = new Date()): ReviewGroup[] {
  const groups = groupReviews(dueReviews(now));
  const current = getResume()?.courseId;
  const chosen = getState<string>('path');
  const onPath = new Set((pathById(typeof chosen === 'string' ? chosen : null) ?? pathById(MAIN_PATH_ID))?.steps.map((step) => step.courseId) ?? []);
  const band = (group: ReviewGroup) => {
    const courseId = placementIndex().get(group.exerciseId)?.courseId;
    return courseId && courseId === current ? 0 : courseId && onPath.has(courseId) ? 1 : 2;
  };
  return groups.map((group, i) => ({ group, i, band: band(group) })).sort((a, b) => a.band - b.band || a.i - b.i).map((entry) => entry.group);
}

/** Leeches: due "re-read the lesson" items, opened or not. */
export function rereadItems(now = new Date()): RereadItem[] {
  return allReviews().filter((review) => review.kind === 'reread' && review.due_at <= now.toISOString()).flatMap((review) => {
    const key = rereadLessonKey(review);
    const [courseId, moduleId, lessonId] = (key ?? '').split('/');
    const location = key ? lessonLocation(courseId, moduleId, lessonId) : null;
    const skill = skillCatalog().get(review.skill_id);
    if (!location || !skill || !getExercise(review.exercise_id)) return [];
    return [{ skillId: review.skill_id, skillTitle: skill.title, lessonUrl: location.url, lessonTitle: location.title, courseTitle: location.courseTitle,
      exerciseId: review.exercise_id, opened: Boolean(review.opened_at), dueAt: review.due_at }];
  });
}

export function learningOverview(now = new Date()): LearningOverview {
  retargetRetiredReviews();
  const progress = new Map(allProgress().map((row) => [row.exercise_id, row]));
  const evidence = allProjectEvidence();
  const skills: SkillSummary[] = [...skillCatalog().values()].filter((skill) => skill.kind !== 'lesson').map((skill) => ({
    id: skill.id, title: skill.title, kind: skill.kind as 'module' | 'concept', total: skill.exercises.length,
    assisted: skill.exercises.filter((ex) => progress.get(ex.id)?.mastery === 'assisted').length,
    independent: skill.exercises.filter((ex) => progress.get(ex.id)?.mastery === 'independent').length,
    legacy: skill.exercises.filter((ex) => progress.get(ex.id)?.mastery === 'legacy').length,
    projectEvidence: evidence.filter((item) => item.skillId === skill.id),
  }));
  const reviews: ReviewItem[] = [];
  const upcomingReviews: ReviewItem[] = [];
  for (const review of allReviews()) {
    const item = toReviewItem(review);
    if (item) (review.due_at > now.toISOString() ? upcomingReviews : reviews).push(item);
  }
  const resume = getResume();
  return {
    resume: resume ? lessonLocation(resume.courseId, resume.moduleId, resume.lessonId, resume.exerciseId) : null,
    bookmarks: allBookmarks().flatMap((bookmark) => {
      const location = lessonLocation(bookmark.courseId, bookmark.moduleId, bookmark.lessonId);
      return location ? [location] : [];
    }), skills, reviews, upcomingReviews, weakSkills: weakSkills(),
    reviewGroups: groupReviews(reviews.filter((item) => item.kind !== 'reread' || item.opened)),
    upcomingGroups: groupReviews(upcomingReviews), rereads: rereadItems(now),
  };
}

export function gradeWritten(exercise: Extract<Exercise, { type: 'written' }>, answer: string, criteria: string[]): GradeResult {
  // Template headings the learner left in place do not count toward the minimum.
  const count = countWritten(answer, exercise.starter ?? '');
  const own = count.chars;
  const discount = writtenDiscountNote(count);
  const minChars = writtenMinChars(exercise.rubric.length);
  const substantial = own >= minChars;
  // "Senior bar" items describe a stronger answer than the exercise requires. Requiring them made an
  // honest mid-level self-assessment impossible to pass, so they are optional and set the reported level.
  const senior = exercise.rubric.filter((criterion) => isSeniorCriterion(criterion.label));
  const results = [
    { name: 'Written response', pass: substantial, message: substantial ? undefined : `Write at least ${minChars} characters of your own reasoning or implementation notes (template text does not count; ${own} so far).${discount ? ` Not counted: ${discount}` : ''}` },
    ...exercise.rubric.map((criterion) => {
      const checked = criteria.includes(criterion.id);
      const optional = isSeniorCriterion(criterion.label);
      return { name: criterion.label, pass: checked, ...(optional ? { optional: true } : {}),
        message: checked ? undefined : optional ? 'Optional: a Senior-level answer also covers this.' : 'Review your response against this criterion before marking it complete.' };
    }),
  ];
  const pass = results.every((result) => result.pass || ('optional' in result && result.optional));
  const level = senior.length && senior.every((criterion) => criteria.includes(criterion.id)) ? 'senior' as const : 'mid' as const;
  return {
    pass, results, xpAwarded: 0, selfAssessed: true, ...(pass && senior.length ? { level } : {}),
    ...(pass ? { explanation: exercise.explanation, solution: exercise.solution } : {}),
  };
}
