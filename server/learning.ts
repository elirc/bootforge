import { getCourses, getExercise, exerciseLocation, lessonLocation, listTitle } from './content.ts';
import { db, allProgress, allProjectEvidence, allReviews, saveReview, removeReview, allBookmarks, getResume, saveSubmission, exerciseState, type ReviewRow } from './db.ts';
import { ownWrittenChars, WRITTEN_MIN_CHARS } from '../shared/written.ts';
import type { Exercise, GradeResult, LearningOverview, MissReason, ReviewItem, SkillSummary, WeakSkill } from '../shared/types.ts';

/**
 * Three kinds of skill:
 * - module: `courseId/moduleId`, shown as progress (always present, even for old JSON without metadata)
 * - concept: explicit shared ids that link exercises across courses (shown and reviewed)
 * - lesson: `courseId/moduleId/lessonId`, the review unit for module-level practice (reviewed, not shown)
 * Reviewing per lesson keeps "the thing you got wrong" in focus; concept reviews interleave courses.
 */
export type SkillKind = 'module' | 'concept' | 'lesson';
interface SkillDefinition { id: string; title: string; kind: SkillKind; exercises: Exercise[] }
interface Placement { courseOrder: number; lessonKey: string }

export const REVIEW_XP = 5;

let cached: { courses: unknown; catalog: Map<string, SkillDefinition>; placement: Map<string, Placement> } | null = null;

function build() {
  const courses = getCourses();
  if (cached?.courses === courses && cached.catalog.size) return cached;
  const catalog = new Map<string, SkillDefinition>();
  const placement = new Map<string, Placement>();
  const moduleTitles = new Map<string, string>();
  for (const course of courses) for (const mod of course.modules) moduleTitles.set(`${course.id}/${mod.id}`, `${course.title}: ${mod.title}`);
  const add = (id: string, title: string, kind: SkillKind, ex: Exercise) => {
    if (!catalog.has(id)) catalog.set(id, { id, title, kind, exercises: [] });
    const skill = catalog.get(id)!;
    if (!skill.exercises.includes(ex)) skill.exercises.push(ex);
  };
  for (const course of courses) for (const mod of course.modules) for (const lesson of mod.lessons) {
    const moduleId = `${course.id}/${mod.id}`;
    const lessonKey = `${moduleId}/${lesson.id}`;
    for (const ex of lesson.exercises) {
      placement.set(ex.id, { courseOrder: course.order, lessonKey });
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
  cached = { courses, catalog, placement };
  return cached;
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

/** Deterministic ±1 day spread so long-interval reviews do not all land on one day. */
function jitter(key: string, days: number): number {
  if (days < 7) return days;
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return days + (Math.abs(hash) % 3) - 1;
}

function reviewCandidate(source: Exercise, unit: SkillDefinition, passed: boolean, assisted: boolean): Exercise | undefined {
  const progress = new Map(allProgress().map((row) => [row.exercise_id, row]));
  const { placement } = build();
  const sourcePlace = placement.get(source.id);
  const candidates = unit.exercises.filter((candidate) => candidate.id !== source.id && candidate.prompt.trim() !== source.prompt.trim() &&
    !(candidate.type === 'code' && source.type === 'code' && candidate.solution.trim() === source.solution.trim()) &&
    // Concept reviews never reach ahead into courses later in the path than the source.
    (unit.kind !== 'concept' || !sourcePlace || (placement.get(candidate.id)?.courseOrder ?? Infinity) <= sourcePlace.courseOrder));
  const cheapRetrieval = passed && !assisted;
  // The designated alternate wins, unless the learner already solved it on their own (it can be a lesson's core capstone).
  const score = (candidate: Exercise) => (candidate.reviewOf === source.id ? (progress.get(candidate.id)?.mastery === 'independent' ? 10 : 100) : 0) +
    (!progress.get(candidate.id)?.mastery ? 20 : 0) +
    // After failure, re-practice the same format; after an independent pass, a quick quiz/output probe is enough.
    (cheapRetrieval ? (candidate.type === 'quiz' || candidate.type === 'output' ? 4 : 0) : candidate.type === source.type ? 3 : 0) +
    (candidate.difficulty >= source.difficulty ? 1 : 0) +
    // Reviews draw on the extra-practice pool first, leaving core exercises for a lesson's first pass.
    (candidate.tier === 'extra' ? 5 : 0) +
    (unit.kind === 'concept' && placement.get(candidate.id)?.lessonKey !== sourcePlace?.lessonKey ? 2 : 0);
  return candidates.sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id))[0];
}

/** Each review is a different task. Passing the original task cannot clear it. */
export function scheduleReview(exercise: Exercise, passed: boolean, assisted: boolean, now = new Date()): void {
  const pending = new Map(allReviews().map((review) => [review.skill_id, review]));
  const units = reviewUnits(exercise);
  const unitIds = new Set(units.map((unit) => unit.id));
  // Reviews created before lesson-level scheduling (keyed by module skill) are retired once their task is passed.
  for (const review of pending.values()) {
    if (!unitIds.has(review.skill_id) && review.exercise_id === exercise.id && passed && !assisted && skillCatalog().get(review.skill_id)?.kind !== 'concept') removeReview(review.skill_id);
  }
  for (const skill of units) {
    const existing = pending.get(skill.id);
    if (existing && existing.exercise_id !== exercise.id) {
      // Preserve a pending transfer assessment until that actual candidate is passed.
      if (!passed || assisted) saveReview({ ...existing, due_at: existing.due_at < dayFrom(now, 1) ? existing.due_at : dayFrom(now, 1), reason: !passed ? 'A recent attempt needs more practice' : 'Practice without hints after assisted work' });
      continue;
    }
    if (existing && !passed) {
      saveReview({ ...existing, due_at: dayFrom(now, 1), reason: 'Try this review again after a short break', interval_days: 1 });
      continue;
    }
    const candidate = reviewCandidate(exercise, skill, passed, assisted);
    if (!candidate) {
      if (existing && passed) removeReview(skill.id);
      continue;
    }
    const days = !passed || assisted ? 1 : existing ? Math.min(30, Math.max(3, existing.interval_days * 2)) : 7;
    saveReview({
      skill_id: skill.id, source_exercise_id: exercise.id, exercise_id: candidate.id,
      due_at: dayFrom(now, jitter(`${skill.id}:${exercise.id}`, days)), interval_days: days,
      reason: !passed ? 'Revisit a skill from a failed attempt' : assisted ? 'Practice without hints after assisted work' : 'Keep an independently solved skill fresh',
    });
  }
}

export function completeSubmission(exercise: Exercise, answer: string, result: GradeResult, now = new Date(), options: { probe?: boolean } = {}): GradeResult {
  const targeted = allReviews().filter((review) => review.exercise_id === exercise.id);
  const saved = saveSubmission(exercise.id, answer, result, exercise.xp);
  const state = exerciseState(exercise.id);
  const assisted = state.submissions[0]?.assisted ?? false;
  if (saved.pass && !assisted && targeted.length) {
    const clearedAt = now.toISOString();
    for (const review of targeted) db.prepare('INSERT INTO review_log (skill_id, exercise_id, cleared_at) VALUES (?, ?, ?)').run(review.skill_id, exercise.id, clearedAt);
    // Only a review that was actually due earns the bonus; practicing early still clears it.
    if (targeted.some((review) => review.due_at <= clearedAt)) {
      db.prepare('INSERT INTO xp_events (ts, exercise_id, xp) VALUES (?, ?, ?)').run(clearedAt, exercise.id, REVIEW_XP);
      saved.xpAwarded += REVIEW_XP;
      saved.reviewXp = REVIEW_XP;
    }
    saved.reviewCleared = true;
    if (saved.submissionId) db.prepare('UPDATE submissions SET result_json = ? WHERE id = ?').run(JSON.stringify(saved), saved.submissionId);
  }
  // A failed skill-check probe is a placement signal, not a forgotten skill: no review for it.
  if (saved.pass || !options.probe) scheduleReview(exercise, saved.pass, assisted, now);
  // Probes are marked so a failed one (material not studied yet) is not counted as a weakness.
  if (options.probe && saved.submissionId) db.prepare("UPDATE submissions SET context = 'check' WHERE id = ?").run(saved.submissionId);
  return saved;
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
export function weakSkills(limit = 5): WeakSkill[] {
  const rows = db.prepare("SELECT exercise_id, pass, assisted, miss_reason FROM submissions WHERE context IS NULL OR pass = 1 ORDER BY id").all() as { exercise_id: string; pass: number; assisted: number; miss_reason: string | null }[];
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
  const location = exerciseLocation(review.exercise_id);
  const skill = skillCatalog().get(review.skill_id);
  if (!ex || !location || !skill) return null;
  return { skillId: skill.id, skillTitle: skill.title, dueAt: review.due_at, reason: review.reason, exerciseId: ex.id, title: listTitle(ex, location.title, false), url: location.url, sourceExerciseId: review.source_exercise_id };
}

/** Due reviews, most overdue first. */
export function dueReviews(now = new Date()): ReviewItem[] {
  return allReviews().filter((review) => review.due_at <= now.toISOString()).flatMap((review) => toReviewItem(review) ?? []);
}

export function learningOverview(now = new Date()): LearningOverview {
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
  };
}

export function gradeWritten(exercise: Extract<Exercise, { type: 'written' }>, answer: string, criteria: string[]): GradeResult {
  // Template headings the learner left in place do not count toward the minimum.
  const own = ownWrittenChars(answer, exercise.starter ?? '');
  const substantial = own >= WRITTEN_MIN_CHARS;
  const results = [
    { name: 'Written response', pass: substantial, message: substantial ? undefined : `Write at least ${WRITTEN_MIN_CHARS} characters of your own reasoning or implementation notes (template text does not count; ${own} so far).` },
    ...exercise.rubric.map((criterion) => ({ name: criterion.label, pass: criteria.includes(criterion.id), message: criteria.includes(criterion.id) ? undefined : 'Review your response against this criterion before marking it complete.' })),
  ];
  const pass = results.every((result) => result.pass);
  return {
    pass, results, xpAwarded: 0, selfAssessed: true,
    ...(pass ? { explanation: exercise.explanation, solution: exercise.solution } : {}),
  };
}
