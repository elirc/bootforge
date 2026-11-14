// Key ideas in the engine (k2, wave 15 round 2; spec opus55review/r2/rv-reinforce-a.md 4.5 and 4.6).
//
// - One review_items row per studied key idea, id `idea:<ideaId>` (scheduler kind 'idea'). It is created when the core
//   of the idea's first owner lesson is complete (or tested out) and is first due the next day. Retention, retirement
//   and due-order weight come from the priority tables in ideas-core.mjs.
// - A due idea item is served by rotating through the idea's exercises (ideas-core serveIdea), unique within the due
//   set (x1's rule); an idea whose servable items are all written is a self-check card.
// - An exercise mapped to an idea no longer gets its own check/check-once item (core code keeps its ladder); a pass
//   of it credits the idea instead. Projects (onStepPassed) and mocks (rubric ticks) credit ideas too.
// - Every credit is a row in idea_credits; the key-skill states (learning, verified, mastered, slipping, transferred)
//   are derived from those rows and the item.
// Pure logic lives in ideas-core.mjs; this module does the I/O. It imports nothing from learning.ts or path.ts.
import { getCourses, getExercise, getIdeaIndex } from './content.ts';
import { db, allProgress, allReviewItems, getReviewItem, knownLessons, removeReviewItem, saveReviewItem, type ProgressRow, type ReviewItemRow } from './db.ts';
import { AGAIN, GOOD, cardRating, learn, ratingFor, retrievability, review, type IdeaRules, type ItemState, type Rating } from './scheduler.ts';
// @ts-ignore - plain JS module shared with tooling
import { IDEA_ITEM_PREFIX, RETENTION, RETIRE, dueWeight, ideaItemId, ideaStateOf, isTransfer, servable, serveIdea, verifies } from './ideas-core.mjs';
// @ts-ignore - plain JS module shared with tooling (k4: generated sets)
import { PASS_MARK, checkpointSet, courseReviewSet, warmupSet } from './ideas-core.mjs';
// @ts-ignore - plain JS module shared with tooling
import { estimateMinutes as estimateOf } from './tiers-core.mjs';
import { knownLessonTimes, localDay, setNextSubmissionOrigin } from './db.ts';
import { CORE_PHASES, TRACKS, trackFor } from '../shared/tracks.ts';
import type { Course, Exercise, KeyIdea, KeyIdeaFile, KeyIdeaState, KeyIdeaView, KeyIdeasCourseView, KeySkillsView, Lesson, Module, WeakSkill } from '../shared/types.ts';
import type { GeneratedRunResult, GeneratedSet, GeneratedSetItem, GeneratedSetKind, GeneratedSlot, WeeklyReview } from '../shared/types.ts';

// ---- The index (ideas-core.mjs indexIdeas), typed ----

export interface IdeaRecord extends KeyIdea { courseId: string; moduleId: string; order: number; seq: number }
export interface IdeaExerciseInfo { id: string; ex: Exercise; courseId: string; moduleId: string; lesson: string; kind: string; order: number; seq: number }
export interface IdeaLessonInfo { path: string; courseId: string; moduleId: string; lessonId: string; lesson: Lesson; kind: string; seq: number; order: number }
export interface IdeaSite { kind: 'exercise' | 'project' | 'mock'; ref: string }
export interface IdeaIndex {
  files: KeyIdeaFile[]; ideas: IdeaRecord[]; courses: Course[]; courseById: Map<string, Course>;
  byId: Map<string, IdeaRecord>; byLesson: Map<string, IdeaRecord[]>; byModule: Map<string, IdeaRecord[]>; byExercise: Map<string, IdeaRecord[]>;
  aliases: Map<string, string>; exercises: Map<string, IdeaExerciseInfo>; lessons: Map<string, IdeaLessonInfo>;
  modules: Map<string, { key: string; courseId: string; moduleId: string; module: Module; index: number; lessons: string[]; teaching: boolean }>;
  resolve(id: string): string | null; get(id: string): IdeaRecord | null; sitesOf(id: string): IdeaSite[]; poolOf(id: string): string[];
  prerequisitesOf(courseId: string): string[];
}
/** ideas-core's learner (the set builders and serveIdea take it). */
export interface Learner {
  solved: Set<string>; completeLessons: Set<string>; stability: Map<string, number>; lastServed: Map<string, string>;
  mastered: Set<string>; seed: number;
}

const index = (): IdeaIndex => getIdeaIndex();

export const IDEA_PREFIX: string = IDEA_ITEM_PREFIX;
export const isIdeaItemId = (id: string): boolean => id.startsWith(IDEA_PREFIX);
export const ideaIdOfItem = (itemId: string): string => itemId.slice(IDEA_PREFIX.length);
const itemIdOf = (ideaId: string): string => ideaItemId(ideaId);

/** The idea of an idea item row (aliases resolve), or null for an unknown idea or a non-idea row. */
export function ideaOfItem(row: Pick<ReviewItemRow, 'exercise_id'>): IdeaRecord | null {
  return isIdeaItemId(row.exercise_id) ? index().get(ideaIdOfItem(row.exercise_id)) : null;
}
export const getIdea = (ideaId: string): IdeaRecord | null => index().get(ideaId);
/** Ideas whose item pool holds this exercise (its `exercises` or a `retrieves` site). */
export const ideasOfExercise = (exerciseId: string): IdeaRecord[] => index().byExercise.get(exerciseId) ?? [];
/** Courses that have a live ideas file with at least one idea. */
export const ideaCourses = (): Set<string> => new Set(index().ideas.map((idea) => idea.courseId));

const rulesOf = (idea: IdeaRecord | null): IdeaRules => {
  const p = (idea?.priority ?? 2) as 1 | 2 | 3;
  return { retention: (RETENTION as Record<number, number>)[p] ?? 0.85, retire: (RETIRE as Record<number, IdeaRules['retire']>)[p] ?? RETIRE[2] };
};

// ---- Small helpers ----

const DAY_MS = 86400000;
const addDays = (now: Date, days: number) => new Date(now.getTime() + days * DAY_MS).toISOString();
const daysBetween = (from: string, to: Date) => Math.max(0, (to.getTime() - new Date(from).getTime()) / DAY_MS);
/** Credits that come less than this many days after the previous retrieval are recorded but do not move the item. */
export const SPACED_CREDIT_DAYS = 1;
const REASONS = {
  idea: 'Key idea: retrieve it from memory',
  again: 'Key idea missed at the last try: back for another go',
  surprise: 'You were sure, and it was wrong: this key idea comes back soon',
  checkpoint: 'A checkpoint missed this key idea: back for another look',
};
/** Deterministic ±1 day spread for intervals of a week or more (same rule as learning.ts). */
function jitter(key: string, days: number): number {
  if (days < 7) return days;
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return days + (Math.abs(hash) % 3) - 1;
}
const stateOf = (item: ReviewItemRow): ItemState => ({ stability: item.stability, difficulty: item.difficulty, reps: item.reps, lapses: item.lapses, step: item.step, longPasses: item.long_passes });
const progressMap = (): Map<string, ProgressRow> => new Map(allProgress().map((row) => [row.exercise_id, row]));
const solvedRow = (row?: ProgressRow) => row?.status === 'solved';
const lessonUrl = (path: string) => `/lesson/${path.split('/').map(encodeURIComponent).join('/')}`;

/** Lessons whose core set is solved, or that were tested out. */
function completeLessonsOf(progress: Map<string, ProgressRow>, known: Set<string>): Set<string> {
  const out = new Set<string>();
  for (const info of index().lessons.values()) {
    if (known.has(info.path)) { out.add(info.path); continue; }
    const core = (info.lesson.exercises ?? []).filter((ex) => ex.tier === 'core');
    if (core.length && core.every((ex) => solvedRow(progress.get(ex.id)))) out.add(info.path);
  }
  return out;
}

/** The idea's first owner lesson (by curriculum position). */
export function firstOwnerLesson(idea: IdeaRecord): IdeaLessonInfo | null {
  const lessons = (idea.lessons ?? []).map((lp) => index().lessons.get(lp)).filter((info): info is IdeaLessonInfo => Boolean(info));
  return lessons.sort((a, b) => a.seq - b.seq)[0] ?? null;
}

/** Course, module and lesson of the idea's first owner lesson, for review items and links. */
export function ownerOf(idea: IdeaRecord): { courseId: string; moduleId: string; lessonId: string; courseTitle: string; lessonTitle: string; url: string } {
  const info = firstOwnerLesson(idea);
  const course = index().courseById.get(idea.courseId);
  if (!info) return { courseId: idea.courseId, moduleId: idea.moduleId, lessonId: '', courseTitle: course?.title ?? idea.courseId, lessonTitle: '', url: `/course/${encodeURIComponent(idea.courseId)}` };
  return { courseId: info.courseId, moduleId: info.moduleId, lessonId: info.lessonId, courseTitle: course?.title ?? info.courseId, lessonTitle: info.lesson.title, url: lessonUrl(info.path) };
}

// ---- Learner facts (the `learner` argument of ideas-core's set builders) ----

const learnerMemo = new WeakMap<Map<string, ProgressRow>, Learner>();

function learnerFrom(progress: Map<string, ProgressRow>, known: Set<string>, seed: number, mastered = new Set<string>()): Learner {
  const solved = new Set([...progress.values()].filter((row) => solvedRow(row)).map((row) => row.exercise_id));
  const stability = new Map<string, number>();
  const lastServed = new Map<string, string>();
  for (const row of allReviewItems(true)) {
    if (!isIdeaItemId(row.exercise_id)) continue;
    const id = index().resolve(ideaIdOfItem(row.exercise_id)) ?? ideaIdOfItem(row.exercise_id);
    stability.set(id, row.stability);
    lastServed.set(id, row.serve_id);
  }
  return { solved, completeLessons: completeLessonsOf(progress, known), stability, lastServed, mastered, seed };
}

/**
 * The learner for ideas-core (checkpointSet, courseReviewSet, warmupSet, serveIdea): solved exercises, complete or
 * tested-out lessons, each idea item's stability and last served exercise, mastered ideas. `seed` rotates choices.
 */
export function learnerFacts(now = new Date(), seed = 1): Learner {
  const mastered = new Set([...ideaStates(now)].filter(([, view]) => view.state === 'mastered').map(([id]) => id));
  return learnerFrom(progressMap(), knownLessons(), seed, mastered);
}

// ---- Creating and folding idea items ----

/** Creates an idea item (Good first learning, due the next day unless `dueAt` is given). */
function createIdeaItem(idea: IdeaRecord, now: Date, options: { dueAt?: string; createdAt?: string; serveId?: string; reason?: string } = {}): void {
  const outcome = learn('idea', GOOD);
  const pool = index().poolOf(idea.id);
  const owner = firstOwnerLesson(idea);
  // The serve recorded at creation is "the last served" for the first rotation: the item just met in the lesson.
  const serveId = options.serveId ?? (idea.exercises ?? []).find((id) => index().exercises.has(id)) ?? pool[0] ?? owner?.lesson.exercises?.[0]?.id ?? '';
  saveReviewItem({
    exercise_id: itemIdOf(idea.id), serve_id: serveId, due_at: options.dueAt ?? addDays(now, outcome.dueInDays),
    stability: outcome.state.stability, difficulty: outcome.state.difficulty, reps: 0, lapses: 0, step: 0, long_passes: 0,
    interval_days: outcome.intervalDays, last_review: null, last_rating: GOOD, reason: options.reason ?? REASONS.idea,
    created_at: options.createdAt ?? now.toISOString(), retired_at: null, serve_at: null,
  });
}

/**
 * Creates the item of every idea whose first owner lesson's core is complete (or tested out) and that has none yet.
 * `lesson` limits the scan to the ideas owned by that lesson. Returns how many were created.
 */
export function ensureIdeaItems(now = new Date(), lesson?: string): number {
  const idx = index();
  const candidates = lesson ? idx.byLesson.get(lesson) ?? [] : idx.ideas;
  if (!candidates.length) return 0;
  const existing = new Set(allReviewItems(true).filter((row) => isIdeaItemId(row.exercise_id)).map((row) => idx.resolve(ideaIdOfItem(row.exercise_id)) ?? ideaIdOfItem(row.exercise_id)));
  const complete = completeLessonsOf(progressMap(), knownLessons());
  let created = 0;
  for (const idea of candidates) {
    if (existing.has(idea.id)) continue;
    const owner = firstOwnerLesson(idea);
    if (!owner || !complete.has(owner.path)) continue;
    createIdeaItem(idea, now);
    existing.add(idea.id);
    created++;
  }
  return created;
}

/**
 * True when a (non-code-ladder) exercise's own check item is replaced by idea items: it is mapped to an idea whose
 * item exists, or it sits in an owner lesson of a mapped idea (the item comes when that lesson's core is complete).
 * Otherwise (a retrieval item in a course studied before the owner lesson) it keeps its own check until the next
 * server start folds it into the idea item.
 */
export function replacedByIdea(ex: Exercise, lessonPath?: string): boolean {
  const ideas = ideasOfExercise(ex.id);
  if (!ideas.length) return false;
  const lesson = lessonPath ?? index().exercises.get(ex.id)?.lesson;
  return ideas.some((idea) => (lesson && (idea.lessons ?? []).includes(lesson)) || Boolean(getReviewItem(itemIdOf(idea.id))));
}

/**
 * Server start: existing check/check-once rows of exercises mapped to ideas are folded into the idea items (an idea
 * item takes the earlier due date; one is created from a live row when the idea has none). Core code (ladder) and
 * flashcards keep their rows. Returns the number of rows folded.
 */
export function foldMappedChecks(now = new Date()): number {
  const idx = index();
  if (!idx.ideas.length) return 0;
  let folded = 0;
  for (const row of allReviewItems(true)) {
    if (isIdeaItemId(row.exercise_id)) continue;
    const ex = getExercise(row.exercise_id);
    if (!ex || ex.type === 'flashcard' || (ex.type === 'code' && ex.tier === 'core')) continue;
    const ideas = idx.byExercise.get(ex.id) ?? [];
    if (!ideas.length) continue;
    for (const idea of ideas) {
      if (row.retired_at) continue;
      const item = getReviewItem(itemIdOf(idea.id));
      if (!item) createIdeaItem(idea, now, { dueAt: row.due_at, createdAt: row.created_at, serveId: row.serve_id });
      else if (item.retired_at || row.due_at < item.due_at) saveReviewItem({ ...item, due_at: row.due_at < item.due_at || item.retired_at ? row.due_at : item.due_at, retired_at: null });
    }
    removeReviewItem(row.exercise_id);
    folded++;
  }
  return folded;
}

/** Merged ideas: `idea:<alias>` rows and credits move to the surviving id (the earlier due date wins). */
export function retargetIdeaAliases(): number {
  const idx = index();
  let moved = 0;
  for (const row of allReviewItems(true)) {
    if (!isIdeaItemId(row.exercise_id)) continue;
    const old = ideaIdOfItem(row.exercise_id);
    if (idx.byId.has(old)) continue;
    const survivor = idx.aliases.get(old);
    if (!survivor) continue;
    const target = getReviewItem(itemIdOf(survivor));
    if (!target) saveReviewItem({ ...row, exercise_id: itemIdOf(survivor) });
    else if (!row.retired_at && (target.retired_at || row.due_at < target.due_at)) saveReviewItem({ ...target, due_at: row.due_at, retired_at: null });
    removeReviewItem(row.exercise_id);
    moved++;
  }
  for (const [alias, survivor] of idx.aliases) db.prepare('UPDATE idea_credits SET idea_id = ? WHERE idea_id = ?').run(survivor, alias);
  return moved;
}

/** Server-start upkeep of idea items: aliases, folds, missing items. */
export function cleanupIdeaItems(now = new Date()): { aliases: number; folded: number; created: number } {
  if (!index().ideas.length) return { aliases: 0, folded: 0, created: 0 };
  const aliases = retargetIdeaAliases();
  const folded = foldMappedChecks(now);
  const created = ensureIdeaItems(now);
  return { aliases, folded, created };
}

// ---- Serving ----

/**
 * The exercise to present for a due idea item (x1's serveFor contract for 'idea' rows): ideas-core serveIdea at step
 * = reviews so far, skipping the last served exercise and anything already serving another due item (`taken`); when
 * every candidate is taken it shares one. Null when nothing is servable.
 */
export function serveIdeaItem(row: ReviewItemRow, progress: Map<string, ProgressRow>, taken: Set<string>): Exercise | null {
  const idea = ideaOfItem(row);
  if (!idea) return null;
  let learner = learnerMemo.get(progress);
  if (!learner) { learner = learnerFrom(progress, knownLessons(), 1); learnerMemo.set(progress, learner); }
  const view: Learner = { ...learner, lastServed: new Map([[idea.id, row.serve_id]]) };
  const idx = index();
  const free = { ...idx, poolOf: (id: string) => idx.poolOf(id).filter((exId) => !taken.has(exId)) };
  const pick = (serveIdea(idea, free, view, row.reps) ?? serveIdea(idea, idx, view, row.reps)) as { exerciseId: string } | null;
  return pick ? getExercise(pick.exerciseId) ?? null : null;
}

/** The review mode of an idea item served by `served`: a code item from a blank editor, a self-check card, or a check. */
export const ideaModeOf = (served: Exercise): 'recode' | 'card' | 'check' => (served.type === 'code' ? 'recode' : served.type === 'written' ? 'card' : 'check');

/**
 * Due order of idea items (spec 4.5): overdue ratio × priority weight, where the ratio is the time since the last
 * retrieval over the interval. Other items keep their order (most overdue first); idea items are re-ordered among
 * the positions they hold, so a course without ideas sees exactly the old order.
 */
export function orderDue<T extends Pick<ReviewItemRow, 'exercise_id' | 'due_at' | 'last_review' | 'created_at' | 'interval_days'>>(rows: T[], now = new Date()): T[] {
  const positions = rows.map((row, i) => (isIdeaItemId(row.exercise_id) ? i : -1)).filter((i) => i >= 0);
  if (positions.length < 2) return rows;
  const score = (row: T) => dueWeight(ideaOfItem(row)?.priority ?? 2, daysBetween(row.last_review ?? row.created_at, now) / Math.max(1, row.interval_days)) as number;
  const ideas = positions.map((i) => rows[i]).sort((a, b) => score(b) - score(a) || a.due_at.localeCompare(b.due_at));
  const out = [...rows];
  positions.forEach((pos, k) => { out[pos] = ideas[k]; });
  return out;
}

// ---- Answering and credit ----

interface CreditInput {
  source: 'review' | 'exercise' | 'project' | 'mock' | 'self-check' | 'checkpoint';
  ref: string; rating: Rating; exercise?: Exercise; assisted?: boolean; surprised?: boolean;
}

function recordCredit(idea: IdeaRecord, input: CreditInput, now: Date, applied: boolean, intervalDays: number | null): void {
  const pass = input.rating !== AGAIN;
  const verified = pass && !input.assisted && (input.source === 'project' ? true : input.exercise ? Boolean(verifies(idea, input.exercise, { assisted: false })) : false);
  const transfer = pass && (input.source === 'project' || input.source === 'mock' || (input.exercise ? Boolean(isTransfer(index(), idea.id, input.exercise.id)) : false));
  db.prepare('INSERT INTO idea_credits (idea_id, at, source, ref, rating, verified, transfer, applied, interval_days) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(idea.id, now.toISOString(), input.source, input.ref, input.rating, Number(verified), Number(transfer), Number(applied), intervalDays);
}

/** A credit from outside a due review: moves the idea item when it is a spaced retrieval, and records it. */
function creditOne(idea: IdeaRecord, input: CreditInput, now: Date): void {
  const item = getReviewItem(itemIdOf(idea.id));
  const nowIso = now.toISOString();
  let applied = false;
  let interval: number | null = null;
  if (item) {
    const elapsed = daysBetween(item.last_review ?? item.created_at, now);
    if (input.rating === AGAIN) {
      // A confident miss of a mapped item is Again for the idea too: back soon (a retired idea comes back).
      const outcome = review('idea', stateOf(item), AGAIN, elapsed, Boolean(input.surprised), rulesOf(idea));
      const due = addDays(now, outcome.dueInDays);
      saveReviewItem({ ...item, stability: outcome.state.stability, difficulty: outcome.state.difficulty, reps: outcome.state.reps, lapses: outcome.state.lapses,
        long_passes: 0, interval_days: outcome.intervalDays, last_review: nowIso, last_rating: AGAIN, retired_at: null,
        due_at: item.retired_at || due < item.due_at ? due : item.due_at, reason: input.surprised ? REASONS.surprise : REASONS.again });
      applied = true;
    } else if (!item.retired_at && (item.due_at <= nowIso || elapsed >= SPACED_CREDIT_DAYS)) {
      // A spaced pass (a project step, a mock, a later course's retrieval item) resets the idea's review clock; it
      // never brings the next review sooner than it already was.
      const outcome = review('idea', stateOf(item), input.rating, elapsed, false, rulesOf(idea));
      const next = outcome.retired ? nowIso : addDays(now, jitter(item.exercise_id, outcome.dueInDays));
      const due = !outcome.retired && item.due_at > nowIso && item.due_at > next ? item.due_at : next;
      saveReviewItem({ ...item, stability: outcome.state.stability, difficulty: outcome.state.difficulty, reps: outcome.state.reps, lapses: outcome.state.lapses,
        long_passes: outcome.state.longPasses, interval_days: outcome.intervalDays, last_review: nowIso, last_rating: input.rating,
        retired_at: outcome.retired ? nowIso : null, due_at: due, reason: REASONS.idea });
      applied = true;
      interval = Math.round(elapsed * 10) / 10;
    }
  }
  recordCredit(idea, input, now, applied, interval);
}

/**
 * Answers a due idea item with the exercise it served. Verified formats are rated like any review (miss or help →
 * Again, retries or "Not sure" → Hard, clean → Good); a self-check (written) is Again/Good from the learner's rating
 * (`answer` = '"again"' | '"good"'), else from the rubric pass. Logs the clearance; returns the rating.
 */
export function answerIdeaItem(row: ReviewItemRow, served: Exercise, input: { pass: boolean; assisted: boolean; confidence?: 'sure' | 'unsure'; answer?: string }, now = new Date()): Rating {
  const idea = ideaOfItem(row);
  const selfRated = served.type === 'written' || served.type === 'flashcard';
  let rating: Rating;
  if (selfRated) {
    const said = input.answer !== undefined ? cardRating(input.answer) : null;
    rating = said !== null ? (said === AGAIN ? AGAIN : GOOD) : input.pass ? GOOD : AGAIN;
  } else rating = ratingFor({ pass: input.pass, assisted: input.assisted, firstTry: true, confidence: input.confidence });
  const surprised = !input.pass && input.confidence === 'sure' && !selfRated;
  const elapsed = daysBetween(row.last_review ?? row.created_at, now);
  const outcome = review('idea', stateOf(row), rating, elapsed, surprised, rulesOf(idea));
  const days = outcome.retired ? 0 : jitter(row.exercise_id, outcome.dueInDays);
  saveReviewItem({
    ...row, serve_id: served.id, due_at: addDays(now, days), stability: outcome.state.stability, difficulty: outcome.state.difficulty,
    reps: outcome.state.reps, lapses: outcome.state.lapses, step: outcome.state.step, long_passes: outcome.state.longPasses,
    interval_days: outcome.intervalDays, last_review: now.toISOString(), last_rating: rating,
    reason: rating === AGAIN ? (surprised ? REASONS.surprise : REASONS.again) : REASONS.idea, retired_at: outcome.retired ? now.toISOString() : null,
  });
  if (idea) recordCredit(idea, { source: selfRated ? 'self-check' : 'review', ref: served.id, rating, exercise: served, assisted: input.assisted || selfRated }, now, true,
    rating === AGAIN ? null : Math.round(elapsed * 10) / 10);
  if (rating !== AGAIN) {
    db.prepare('INSERT INTO review_log (skill_id, exercise_id, cleared_at, rating, mode, age_days) VALUES (?, ?, ?, ?, ?, ?)')
      .run(row.exercise_id, served.id, now.toISOString(), rating, ideaModeOf(served), Math.round(daysBetween(row.created_at, now) * 10) / 10);
  }
  return rating;
}

/**
 * Credit from a lesson or practice submission of an exercise mapped to ideas (not the ideas whose due item this
 * submission answered, `skip`): an unassisted pass is Good, a confident miss is Again. Self-rated written passes
 * credit without verifying; flashcards never credit.
 */
export function creditFromSubmission(ex: Exercise, outcome: { pass: boolean; assisted: boolean; confidence?: 'sure' | 'unsure'; selfAssessed?: boolean }, now = new Date(), skip: Set<string> = new Set()): number {
  if (ex.type === 'flashcard') return 0;
  let n = 0;
  for (const idea of ideasOfExercise(ex.id)) {
    if (skip.has(idea.id)) continue;
    if (outcome.pass && (!outcome.assisted || outcome.selfAssessed)) {
      creditOne(idea, { source: 'exercise', ref: ex.id, rating: GOOD, exercise: ex, assisted: Boolean(outcome.selfAssessed) }, now);
      n++;
    } else if (!outcome.pass && outcome.confidence === 'sure' && !outcome.selfAssessed) {
      creditOne(idea, { source: 'exercise', ref: ex.id, rating: AGAIN, exercise: ex, surprised: true }, now);
      n++;
    }
  }
  return n;
}

/**
 * Credits ideas from another context (k4's checkpoints, projects, mocks, or an exercise by id). Unknown ids are
 * skipped; aliases resolve. `opts.rating` 'again' records a miss (Again) instead of a pass. A credit from a course
 * other than the owner, a project or a mock sets `transferred`. Returns the number of ideas credited.
 */
export function creditIdeas(ideaIds: string[], source: { kind: 'exercise' | 'project' | 'mock' | 'checkpoint'; ref: string }, now = new Date(), opts: { rating?: 'again' | 'good'; assisted?: boolean } = {}): number {
  const idx = index();
  const exercise = source.kind === 'exercise' || source.kind === 'checkpoint' ? getExercise(source.ref) : undefined;
  let n = 0;
  for (const id of new Set(ideaIds)) {
    const resolved = typeof id === 'string' ? idx.resolve(id) : null;
    const idea = resolved ? idx.byId.get(resolved) : undefined;
    if (!idea) continue;
    const rating = opts.rating === 'again' ? AGAIN : GOOD;
    if (rating === GOOD && opts.assisted) { recordCredit(idea, { source: source.kind, ref: source.ref, rating, exercise, assisted: true }, now, false, null); n++; continue; }
    creditOne(idea, { source: source.kind, ref: source.ref, rating, exercise }, now);
    n++;
  }
  return n;
}

/** pj1's onStepPassed listener: a passed project step credits its key ideas (transferred). */
export function projectStepListener(event: { projectId: string; stepId: string; keyIdeas: string[]; at: Date }): void {
  if (event.keyIdeas?.length) creditIdeas(event.keyIdeas, { kind: 'project', ref: `project:${event.projectId}/${event.stepId}` }, event.at);
}

/** Registers the listener once on pj1's onStepPassed array (server/projects.ts). */
export function attachIdeaListeners(onStepPassed: Array<(event: { projectId: string; stepId: string; keyIdeas: string[]; at: Date }) => void>): void {
  if (!onStepPassed.includes(projectStepListener)) onStepPassed.push(projectStepListener);
}

/**
 * k4: makes an idea due at `at` (a failed checkpoint item becomes due tomorrow). An earlier due date is kept; a
 * retired item comes back; a studied idea without an item gets one. Returns false for an unknown idea.
 */
export function scheduleIdeaDue(ideaId: string, at: Date, now = new Date()): boolean {
  const idea = index().get(ideaId);
  if (!idea) return false;
  const item = getReviewItem(itemIdOf(idea.id));
  const atIso = at.toISOString();
  if (!item) { createIdeaItem(idea, now, { dueAt: atIso, reason: REASONS.checkpoint }); return true; }
  saveReviewItem({ ...item, due_at: item.retired_at || atIso < item.due_at ? atIso : item.due_at, retired_at: null, long_passes: 0, reason: REASONS.checkpoint });
  return true;
}

/**
 * The self-check card of an all-written idea: the learner revealed the model answer and rated it. Answers the idea
 * item (due or not) with its served written exercise. Null when the idea has no item.
 */
export function selfCheckIdea(ideaId: string, rating: 'again' | 'good', now = new Date()): { rating: Rating; nextReviewAt: string | null } | null {
  const idea = index().get(ideaId);
  const row = idea ? getReviewItem(itemIdOf(idea.id)) : undefined;
  if (!idea || !row) return null;
  const served = getExercise(row.serve_id) ?? index().poolOf(idea.id).map((id) => getExercise(id)).find((ex) => ex?.type === 'written');
  if (!served) return null;
  const result = answerIdeaItem(row, served, { pass: rating === 'good', assisted: true, answer: JSON.stringify(rating) }, now);
  const after = getReviewItem(itemIdOf(idea.id));
  return { rating: result, nextReviewAt: after && !after.retired_at ? after.due_at : null };
}

// ---- States and views (spec 4.6) ----

interface IdeaFacts { hasItem: boolean; verified: boolean; transferred: boolean; maxClearedIntervalDays: number; lastAgain: boolean; overdueDays: number; intervalDays: number; row?: ReviewItemRow }

function allFacts(now: Date): Map<string, IdeaFacts> {
  const idx = index();
  const out = new Map<string, IdeaFacts>();
  const rows = new Map<string, ReviewItemRow>();
  for (const row of allReviewItems(true)) if (isIdeaItemId(row.exercise_id)) rows.set(idx.resolve(ideaIdOfItem(row.exercise_id)) ?? ideaIdOfItem(row.exercise_id), row);
  const credits = new Map<string, { verified: boolean; transferred: boolean; maxCleared: number }>();
  for (const c of db.prepare('SELECT idea_id, rating, verified, transfer, applied, interval_days FROM idea_credits').all() as { idea_id: string; rating: number; verified: number; transfer: number; applied: number; interval_days: number | null }[]) {
    const id = idx.resolve(c.idea_id) ?? c.idea_id;
    const agg = credits.get(id) ?? { verified: false, transferred: false, maxCleared: 0 };
    if (c.verified) agg.verified = true;
    if (c.transfer && c.rating > AGAIN) agg.transferred = true;
    if (c.applied && c.rating > AGAIN && c.interval_days !== null) agg.maxCleared = Math.max(agg.maxCleared, c.interval_days);
    credits.set(id, agg);
  }
  for (const idea of idx.ideas) {
    const row = rows.get(idea.id);
    const agg = credits.get(idea.id);
    out.set(idea.id, {
      hasItem: Boolean(row), verified: Boolean(agg?.verified), transferred: Boolean(agg?.transferred), maxClearedIntervalDays: agg?.maxCleared ?? 0,
      lastAgain: row?.last_rating === AGAIN,
      overdueDays: row && !row.retired_at ? Math.max(0, (now.getTime() - new Date(row.due_at).getTime()) / DAY_MS) : 0,
      intervalDays: row && !row.retired_at ? row.interval_days : 0, row,
    });
  }
  return out;
}

function viewOf(idea: IdeaRecord, facts: IdeaFacts | undefined): KeyIdeaView {
  const state = ideaStateOf(facts ?? {}) as KeyIdeaState;
  return {
    id: idea.id, idea: idea.idea, why: idea.why, priority: idea.priority, kind: idea.kind, courseId: idea.courseId, moduleId: idea.moduleId,
    state, transferred: Boolean(facts?.transferred),
    ...(facts?.row && !facts.row.retired_at ? { dueAt: facts.row.due_at } : {}),
    ownerUrl: ownerOf(idea).url,
  };
}

/** Every idea's view (state, transferred badge, next due date, owner link), keyed by idea id. */
export function ideaStates(now = new Date()): Map<string, KeyIdeaView> {
  const facts = allFacts(now);
  return new Map(index().ideas.map((idea) => [idea.id, viewOf(idea, facts.get(idea.id))]));
}

/** GET /api/key-ideas/:courseId. Null for an unknown course; a course without an ideas file has no modules. */
export function keyIdeasForCourse(courseId: string, now = new Date()): KeyIdeasCourseView | null {
  const course = getCourses().find((c) => c.id === courseId);
  if (!course) return null;
  const states = ideaStates(now);
  const idx = index();
  return {
    courseId, title: course.title,
    modules: course.modules.filter((mod) => idx.byModule.get(`${courseId}/${mod.id}`)?.length)
      .map((mod) => ({ id: mod.id, title: mod.title, ideas: idx.byModule.get(`${courseId}/${mod.id}`)!.map((idea) => states.get(idea.id)!) })),
  };
}

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * GET /api/key-skills: tracks in CORE_PHASES lane order ("JavaScript core", "TypeScript", "Backend", "Frontend",
 * "Full stack"; ids `core-<slug>`), then the TRACKS sections for the other courses; only active courses with ideas.
 * `mustKeep` counts the priority-1 ideas of the core path. k4 fills each module's `checkpoint` and each course's `review`.
 */
export function keySkills(now = new Date()): KeySkillsView {
  const idx = index();
  const states = ideaStates(now);
  const courses = getCourses().filter((course) => !course.archived && idx.ideas.some((idea) => idea.courseId === course.id));
  const byId = new Map(courses.map((course) => [course.id, course]));
  const lanes = CORE_PHASES.flatMap((phase) => phase.lanes.map((lane) => ({ id: `core-${slug(lane.title ?? phase.title)}`, title: lane.title ?? phase.title, courses: lane.courses })));
  const inLanes = new Set(lanes.flatMap((lane) => lane.courses));
  const rest = TRACKS.map((track) => ({ id: track.id, title: track.title, courses: courses.filter((course) => !inLanes.has(course.id) && trackFor(course) === track.id).map((course) => course.id) }));
  const ctx = doneContext();
  const tracks = [...lanes, ...rest].map((track) => ({
    id: track.id, title: track.title,
    courses: track.courses.flatMap((id) => byId.get(id) ?? []).map((course) => ({
      id: course.id, title: course.title,
      // k4: the course review's state and each module's checkpoint state.
      review: reviewState(course.id, now, ctx),
      modules: course.modules.filter((mod) => idx.byModule.get(`${course.id}/${mod.id}`)?.length)
        .map((mod) => ({ id: mod.id, title: mod.title, ideas: idx.byModule.get(`${course.id}/${mod.id}`)!.map((idea) => states.get(idea.id)!),
          checkpoint: checkpointState(course.id, mod.id, ctx) })),
    })),
  })).filter((track) => track.courses.length);
  const mustKeep = idx.ideas.filter((idea) => idea.priority === 1 && inLanes.has(idea.courseId) && byId.has(idea.courseId));
  return { mustKeep: { mastered: mustKeep.filter((idea) => states.get(idea.id)?.state === 'mastered').length, total: mustKeep.length }, tracks };
}

// ---- Weakest key ideas (spec 4.5 "Strength") ----

/**
 * Verified ideas ranked by first-try misses on their items (plus lapses of the idea item), then by the lowest
 * retrievability now. Listed only with a miss, or once retrievability is below the idea's target retention.
 */
export function weakIdeas(limit = 5, now = new Date()): WeakSkill[] {
  const idx = index();
  if (!idx.ideas.length) return [];
  const facts = allFacts(now);
  const progress = progressMap();
  const stats = new Map((db.prepare(`SELECT exercise_id, COUNT(*) AS n, SUM(CASE WHEN pass = 0 THEN 1 ELSE 0 END) AS failed,
    SUM(CASE WHEN pass = 1 AND assisted = 1 THEN 1 ELSE 0 END) AS assisted, SUM(CASE WHEN miss_reason = 'concept' THEN 1 ELSE 0 END) AS gaps
    FROM submissions WHERE context IS NULL OR pass = 1 GROUP BY exercise_id`).all() as { exercise_id: string; n: number; failed: number; assisted: number; gaps: number }[])
    .map((row) => [row.exercise_id, row]));
  const ranked: (WeakSkill & { r: number; misses: number })[] = [];
  for (const idea of idx.ideas) {
    const f = facts.get(idea.id);
    if (!f?.verified) continue;
    const pool = idx.poolOf(idea.id);
    const firstMisses = pool.filter((id) => progress.get(id)?.first_try === 0 && getExercise(id)?.type !== 'written').length;
    const misses = firstMisses + (f.row?.lapses ?? 0);
    const r = f.row ? retrievability(daysBetween(f.row.last_review ?? f.row.created_at, now), f.row.stability) : 1;
    if (misses <= 0 && r >= ((RETENTION as Record<number, number>)[idea.priority] ?? 0.85)) continue;
    let attempts = 0, failed = 0, assisted = 0, gaps = 0, tried = 0;
    for (const id of pool) { const s = stats.get(id); if (!s) continue; tried++; attempts += s.n; failed += s.failed; assisted += s.assisted; gaps += s.gaps; }
    ranked.push({ id: `${idea.courseId}/${idea.moduleId}`, ideaId: idea.id, title: idea.idea, kind: 'module', attempts, failed, assisted, conceptGaps: gaps,
      score: Math.round(Math.min(1, misses / Math.max(1, tried + (f.row?.reps ?? 0))) * 100) / 100, r, misses });
  }
  ranked.sort((a, b) => b.misses - a.misses || a.r - b.r || a.ideaId!.localeCompare(b.ideaId!));
  return ranked.slice(0, limit).map(({ r: _r, misses: _m, ...skill }) => skill);
}

// ---- Drills over ideas ----

/** Exercises a drill of these ideas may use: the ideas' pools, servable for this learner (ideas-core rule). */
export function ideaDrillPool(ideaIds: string[], now = new Date()): { exerciseId: string; ideaId: string }[] {
  const idx = index();
  const learner = learnerFacts(now);
  const out: { exerciseId: string; ideaId: string }[] = [];
  const seen = new Set<string>();
  for (const raw of ideaIds) {
    const id = idx.resolve(raw);
    if (!id) continue;
    for (const exId of idx.poolOf(id)) {
      if (seen.has(exId) || !servable(idx, exId, learner)) continue;
      seen.add(exId);
      out.push({ exerciseId: exId, ideaId: id });
    }
  }
  return out;
}

// ---- k4: generated sets (module checkpoint, course review, warm-up): clock rules, runs, the session's slot ----
//
// ideas-core builds the sets (content readiness and the warm-up skip); this section adds the clock rules, stores
// runs in checkpoint_runs, scores them from the submissions graded with their origin (`run:<id>`) and offers at most
// one set a day to the daily session. Contracts: opus55review/impl/k4.md.

/** The daily session offers a checkpoint this many local days after the module's core lessons were completed. */
export const CHECKPOINT_DELAY_DAYS = 1;
/** A failed checkpoint is offered again by the session after this many local days (the route always serves it). */
export const CHECKPOINT_RETAKE_DAYS = 3;
/** A course review is due this many local days after the course's last core lesson. */
export const REVIEW_DUE_DAYS = 3;
/** A failed course review can be retaken after this many local days. */
export const REVIEW_RETAKE_DAYS = 7;
/** The skill-<course> milestone needs one idea review cleared at an interval of at least this many days. */
export const MILESTONE_INTERVAL_DAYS = 28;

export interface RunRow {
  id: number; kind: GeneratedSetKind; course_id: string; module_id: string | null; started_at: string; finished_at: string | null;
  passed: number | null; score: number | null; items: string;
}

/** Local calendar days from `from` to `to` (DST-safe). */
function localDaysBetween(from: string | Date, to: string | Date): number {
  const dayNumber = (value: string | Date) => { const d = new Date(value); return Math.round(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / DAY_MS); };
  return dayNumber(to) - dayNumber(from);
}
/** Local midnight `days` days after `value`. */
function localMidnightAfter(value: string | Date, days: number): Date {
  const d = new Date(value);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
}
const dateLabel = (d: Date) => d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
const parseItems = (run: Pick<RunRow, 'items'>): GeneratedSetItem[] => { try { const items = JSON.parse(run.items); return Array.isArray(items) ? items : []; } catch { return []; } };
const practiceUrl = (kind: GeneratedSetKind, courseId: string, moduleId?: string | null) =>
  `/practice?mode=${kind}&course=${encodeURIComponent(courseId)}${moduleId ? `&module=${encodeURIComponent(moduleId)}` : ''}`;

export function getRun(runId: number): RunRow | undefined {
  return db.prepare('SELECT * FROM checkpoint_runs WHERE id = ?').get(runId) as RunRow | undefined;
}
/** Runs of one set (kind, course, module), oldest first. */
function runsOf(kind: GeneratedSetKind, courseId: string, moduleId?: string | null): RunRow[] {
  return db.prepare("SELECT * FROM checkpoint_runs WHERE kind = ? AND course_id = ? AND COALESCE(module_id, '') = ? ORDER BY id").all(kind, courseId, moduleId ?? '') as unknown as RunRow[];
}
const scored = (runs: RunRow[]) => runs.filter((run) => run.finished_at && run.passed !== null);
/** An unfinished run of this set started today (local day). */
function openRunToday(kind: GeneratedSetKind, courseId: string, moduleId: string | null | undefined, now: Date): RunRow | undefined {
  const day = localDay(now);
  return [...runsOf(kind, courseId, moduleId)].reverse().find((run) => !run.finished_at && localDay(run.started_at) === day);
}

// When lessons were completed (core solved, or tested out), for the clock rules.
interface DoneContext { progress: Map<string, ProgressRow>; knownAt: Map<string, string> }
const doneContext = (): DoneContext => ({ progress: progressMap(), knownAt: knownLessonTimes() });
const EPOCH = new Date(0).toISOString();

function lessonDoneAt(info: IdeaLessonInfo, ctx: DoneContext): string | null {
  const known = ctx.knownAt.get(info.path);
  if (known) return known;
  const core = (info.lesson.exercises ?? []).filter((ex) => ex.tier === 'core');
  if (!core.length) return null;
  let latest = '';
  for (const ex of core) {
    const row = ctx.progress.get(ex.id);
    if (!solvedRow(row)) return null;
    const at = row!.solved_at ?? EPOCH;
    if (at > latest) latest = at;
  }
  return latest;
}
/** When the last teaching lesson of a module (or of the whole course) was completed; null while one is open. */
function teachingDoneAt(courseId: string, moduleId: string | undefined, ctx: DoneContext): string | null {
  let latest = '';
  let any = false;
  for (const info of index().lessons.values()) {
    if (info.courseId !== courseId || (moduleId !== undefined && info.moduleId !== moduleId) || info.kind !== 'lesson') continue;
    any = true;
    const at = lessonDoneAt(info, ctx);
    if (!at) return null;
    if (at > latest) latest = at;
  }
  return any ? latest : null;
}
export const moduleDoneAt = (courseId: string, moduleId: string, ctx = doneContext()): string | null => teachingDoneAt(courseId, moduleId, ctx);
export const courseDoneAt = (courseId: string, ctx = doneContext()): string | null => teachingDoneAt(courseId, undefined, ctx);

/** ideas-core's set for this learner, before the clock rules. */
function buildSet(kind: GeneratedSetKind, courseId: string, moduleId: string | undefined, learner: Learner): GeneratedSet {
  const idx = index();
  if (kind === 'checkpoint') return checkpointSet(idx, courseId, moduleId, learner) as GeneratedSet;
  if (kind === 'course-review') return courseReviewSet(idx, courseId, learner) as GeneratedSet;
  return warmupSet(idx, courseId, learner) as GeneratedSet;
}

/** The course review's clock: not due before REVIEW_DUE_DAYS after the last lesson; a failed one waits REVIEW_RETAKE_DAYS. */
function reviewClock(courseId: string, now: Date, ctx: DoneContext): string | null {
  const runs = scored(runsOf('course-review', courseId));
  if (runs.some((run) => run.passed === 1)) return null;
  const done = courseDoneAt(courseId, ctx);
  if (done && localDaysBetween(done, now) < REVIEW_DUE_DAYS)
    return `Your course review opens on ${dateLabel(localMidnightAfter(done, REVIEW_DUE_DAYS))}: ${REVIEW_DUE_DAYS} days after your last lesson.`;
  const lastFail = [...runs].reverse().find((run) => run.passed === 0);
  if (lastFail && localDaysBetween(lastFail.finished_at!, now) < REVIEW_RETAKE_DAYS)
    return `You can retake this review on ${dateLabel(localMidnightAfter(lastFail.finished_at!, REVIEW_RETAKE_DAYS))}, ${REVIEW_RETAKE_DAYS} days after the last try.`;
  return null;
}

/**
 * GET /api/checkpoint, /api/course-review, /api/warmup: the set for this learner with the clock rules applied (a course
 * review waits 3 days after the last lesson, a failed one 7 days). An unfinished run started today is returned with
 * its frozen items and `openRunId`. Null for an unknown course or module.
 */
export function generatedSet(kind: GeneratedSetKind, courseId: string, moduleId?: string, now = new Date()): GeneratedSet | null {
  const idx = index();
  if (!idx.courseById.has(courseId)) return null;
  if (kind === 'checkpoint' && (!moduleId || !idx.modules.has(`${courseId}/${moduleId}`))) return null;
  const mod = kind === 'checkpoint' ? moduleId : undefined;
  const set = buildSet(kind, courseId, mod, learnerFacts(now));
  const open = openRunToday(kind, courseId, mod, now);
  if (open) {
    const { reason: _reason, ...rest } = set;
    const items = parseItems(open);
    return { ...rest, items, minutes: setMinutesOf(items), available: true, openRunId: open.id };
  }
  if (kind === 'course-review' && set.available) {
    const wait = reviewClock(courseId, now, doneContext());
    if (wait) return { ...set, available: false, reason: wait };
  }
  return set;
}

function setMinutesOf(items: GeneratedSetItem[]): number {
  // Same estimate as ideas-core's sets (estimateMinutes sum), via the index's exercises.
  return Math.round(items.reduce((sum, item) => sum + (estimateOf(index().exercises.get(item.exerciseId)?.ex) ?? 0), 0));
}
/**
 * POST /api/generated-runs: starts a run of the set and freezes its items (resumes today's unfinished run of the same
 * set). An unfinished run from an earlier day is closed as abandoned. Status 404 unknown target, 409 not available.
 */
export function startRun(kind: GeneratedSetKind, courseId: string, moduleId: string | undefined, now = new Date()):
  { status: 200; body: { runId: number; set: GeneratedSet } } | { status: 404 | 409; body: { error: string; set?: GeneratedSet } } {
  const mod = kind === 'checkpoint' ? moduleId : undefined;
  const set = generatedSet(kind, courseId, mod, now);
  if (!set) return { status: 404, body: { error: kind === 'checkpoint' ? 'course or module not found' : 'course not found' } };
  if (set.openRunId) return { status: 200, body: { runId: set.openRunId, set } };
  if (!set.available || !set.items.length) return { status: 409, body: { error: set.reason ?? 'This set is not available.', set } };
  const nowIso = now.toISOString();
  db.prepare("UPDATE checkpoint_runs SET finished_at = ? WHERE kind = ? AND course_id = ? AND COALESCE(module_id, '') = ? AND finished_at IS NULL").run(nowIso, kind, courseId, mod ?? '');
  const runId = Number(db.prepare('INSERT INTO checkpoint_runs (kind, course_id, module_id, started_at, items) VALUES (?, ?, ?, ?, ?)')
    .run(kind, courseId, mod ?? null, nowIso, JSON.stringify(set.items)).lastInsertRowid);
  return { status: 200, body: { runId, set: { ...set, openRunId: runId } } };
}

/**
 * The grade routes' options (server/index.ts recordGrade): when `origin` is `run:<id>` of an open run that holds this
 * exercise, the submission is saved with that origin; a wrong warm-up answer is graded as a probe (pretest style: it
 * schedules nothing and is no weakness). Any other origin is ignored.
 */
export function runGradeOptions<T extends { probe: boolean }>(exerciseId: string, origin: unknown, pass: boolean, options: T): T {
  setNextSubmissionOrigin(exerciseId, null);
  const match = typeof origin === 'string' ? /^run:(\d{1,12})$/.exec(origin) : null;
  if (!match) return options;
  const run = getRun(Number(match[1]));
  if (!run || run.finished_at || !parseItems(run).some((item) => item.exerciseId === exerciseId)) return options;
  setNextSubmissionOrigin(exerciseId, `run:${run.id}`);
  return run.kind === 'warmup' && !pass ? { ...options, probe: true } : options;
}

interface RunSubmission { exercise_id: string; pass: number; assisted: number }
/**
 * Does an item count? Checks: the first submission in the run passed unassisted. Code: a pass, and no assisted
 * submission in the run (re-running tests is fine, help is not). Self-check (written): a self-graded pass.
 */
function itemCounts(item: GeneratedSetItem, subs: RunSubmission[]): boolean {
  const mine = subs.filter((sub) => sub.exercise_id === item.exerciseId);
  if (!mine.length) return false;
  if (item.mode === 'self-check') return mine.some((sub) => sub.pass === 1);
  if (item.mode === 'recode') return mine.some((sub) => sub.pass === 1) && !mine.some((sub) => sub.assisted === 1);
  return mine[0].pass === 1 && mine[0].assisted === 0;
}

/**
 * POST /api/generated-runs/:runId/finish. Score = items that count; passed at PASS_MARK (80%). First finish of an open
 * run: checkpoint and course review make each missed idea due at the start of tomorrow and credit the passed ones
 * (unless the grade already did); a warm-up schedules nothing. Later calls return the same numbers without effects.
 * Null for an unknown run.
 */
export function finishRun(runId: number, now = new Date()): GeneratedRunResult | null {
  const run = getRun(runId);
  if (!run) return null;
  const items = parseItems(run);
  const subs = db.prepare('SELECT exercise_id, pass, assisted FROM submissions WHERE origin = ? ORDER BY id').all(`run:${run.id}`) as unknown as RunSubmission[];
  const results = items.map((item) => ({ item, ok: itemCounts(item, subs) }));
  const score = results.filter((r) => r.ok).length;
  const total = items.length;
  const passed = total > 0 && score / total >= PASS_MARK;
  const idx = index();
  const missed = [...new Set(results.filter((r) => !r.ok).map((r) => idx.resolve(r.item.ideaId) ?? r.item.ideaId))];
  if (!run.finished_at) {
    db.prepare('UPDATE checkpoint_runs SET finished_at = ?, passed = ?, score = ? WHERE id = ?').run(now.toISOString(), Number(passed), score, run.id);
    if (run.kind !== 'warmup') {
      const tomorrow = localMidnightAfter(now, 1);
      for (const ideaId of missed) scheduleIdeaDue(ideaId, tomorrow, now);
      for (const { item } of results.filter((r) => r.ok)) {
        const ideaId = idx.resolve(item.ideaId) ?? item.ideaId;
        if (missed.includes(ideaId)) continue;
        const credited = db.prepare('SELECT 1 FROM idea_credits WHERE idea_id = ? AND ref = ? AND at >= ? LIMIT 1').get(ideaId, item.exerciseId, run.started_at);
        if (!credited) creditIdeas([ideaId], { kind: 'checkpoint', ref: item.exerciseId }, now, { assisted: item.mode === 'self-check' });
      }
    }
  }
  const revisit = missed.flatMap((ideaId) => { const idea = idx.get(ideaId); return idea ? [{ ideaId: idea.id, idea: idea.idea, ownerUrl: ownerOf(idea).url }] : []; });
  return { passed, score, total, revisit };
}

type SetState = 'locked' | 'open' | 'passed' | 'failed';
const ratio = (run: RunRow) => { const total = parseItems(run).length; return total ? Math.round(((run.score ?? 0) / total) * 100) / 100 : 0; };

/** KeySkillsView module checkpoint: passed (best passed run's score), failed (latest), open (lessons done), locked. */
export function checkpointState(courseId: string, moduleId: string, ctx = doneContext()): { state: SetState; score?: number } {
  const runs = scored(runsOf('checkpoint', courseId, moduleId));
  const passedRuns = runs.filter((run) => run.passed === 1);
  if (passedRuns.length) return { state: 'passed', score: Math.max(...passedRuns.map(ratio)) };
  if (runs.length) return { state: 'failed', score: ratio(runs[runs.length - 1]) };
  return { state: moduleDoneAt(courseId, moduleId, ctx) ? 'open' : 'locked' };
}

/** KeySkillsView course review: passed, failed (last try failed), open (due: 3 days after the last lesson), locked. */
export function reviewState(courseId: string, now = new Date(), ctx = doneContext()): { state: SetState } {
  const runs = scored(runsOf('course-review', courseId));
  if (runs.some((run) => run.passed === 1)) return { state: 'passed' };
  if (runs.length) return { state: 'failed' };
  const done = courseDoneAt(courseId, ctx);
  return { state: done && localDaysBetween(done, now) >= REVIEW_DUE_DAYS ? 'open' : 'locked' };
}

/** Milestone rule (insights.ts): the course review was passed. */
export const courseReviewPassed = (courseId: string): boolean => scored(runsOf('course-review', courseId)).some((run) => run.passed === 1);
/** Milestone rule: an idea review of this course was cleared at an interval of 28 days or more. */
export function ideaClearedLong(courseId: string, days = MILESTONE_INTERVAL_DAYS): boolean {
  const idx = index();
  const rows = db.prepare('SELECT idea_id FROM idea_credits WHERE applied = 1 AND rating > 1 AND interval_days >= ?').all(days) as { idea_id: string }[];
  return rows.some((row) => idx.get(row.idea_id)?.courseId === courseId);
}

const slotOf = (kind: GeneratedSetKind, courseId: string, moduleId: string | null | undefined, title: string, minutes: number): GeneratedSlot => ({
  kind, courseId, ...(moduleId ? { moduleId } : {}), title, minutes, url: practiceUrl(kind, courseId, moduleId),
});
function slotOfRun(run: RunRow, now = new Date()): GeneratedSlot {
  const items = parseItems(run);
  const idx = index();
  const title = run.kind === 'checkpoint' ? `Checkpoint: ${idx.modules.get(`${run.course_id}/${run.module_id}`)?.module.title ?? run.module_id}`
    : run.kind === 'course-review' ? `Course review: ${idx.courseById.get(run.course_id)?.title ?? run.course_id}`
    : buildSet('warmup', run.course_id, undefined, learnerFacts(now)).title;
  return slotOf(run.kind, run.course_id, run.module_id, title, setMinutesOf(items));
}
/** Runs started on the local day of `now`. */
const runsStartedOn = (now: Date): RunRow[] =>
  (db.prepare('SELECT * FROM checkpoint_runs WHERE started_at >= ? ORDER BY id').all(new Date(now.getTime() - 2 * DAY_MS).toISOString()) as unknown as RunRow[])
    .filter((run) => localDay(run.started_at) === localDay(now));

/**
 * The daily session's one generated set (spec 4.7 step 2), or null. Never two in a day: once a run was started today
 * only that run is offered, while it is unfinished. Otherwise, in this order:
 * 1. the warm-up of the course the learner is about to start (`startingCourse`), once per course (it expires);
 * 2. the checkpoint of the earliest-completed module, at least CHECKPOINT_DELAY_DAYS local days after completion,
 *    not passed, and a failed one only CHECKPOINT_RETAKE_DAYS after the last try;
 * 3. a due course review (3 days after the last lesson; a failed one 7 days after the last try).
 * Archived courses and courses without ideas are skipped.
 */
export function generatedOffer(now = new Date(), opts: { startingCourse?: string | null } = {}): GeneratedSlot | null {
  const idx = index();
  if (!idx.ideas.length) return null;
  const today = runsStartedOn(now);
  if (today.length) {
    const open = today.find((run) => !run.finished_at);
    return open ? slotOfRun(open, now) : null;
  }
  let learner: Learner | null = null;
  const facts = () => (learner ??= learnerFacts(now));
  const active = (courseId: string) => { const course = idx.courseById.get(courseId); return Boolean(course && !course.archived); };
  // 1. Warm-up for the course being started.
  const starting = opts.startingCourse;
  if (starting && active(starting) && !runsOf('warmup', starting).length) {
    const set = buildSet('warmup', starting, undefined, facts());
    if (set.available && set.items.length) return slotOf('warmup', starting, null, set.title, set.minutes);
  }
  const ctx = doneContext();
  // 2. Checkpoints, earliest-completed module first.
  const modules = [...new Set(idx.ideas.map((idea) => `${idea.courseId}/${idea.moduleId}`))].flatMap((key) => {
    const mod = idx.modules.get(key);
    if (!mod || !active(mod.courseId)) return [];
    const done = moduleDoneAt(mod.courseId, mod.moduleId, ctx);
    if (!done || localDaysBetween(done, now) < CHECKPOINT_DELAY_DAYS) return [];
    const runs = scored(runsOf('checkpoint', mod.courseId, mod.moduleId));
    if (runs.some((run) => run.passed === 1)) return [];
    const last = runs[runs.length - 1];
    if (last && localDaysBetween(last.finished_at!, now) < CHECKPOINT_RETAKE_DAYS) return [];
    return [{ mod, done }];
  }).sort((a, b) => a.done.localeCompare(b.done) || a.mod.key.localeCompare(b.mod.key));
  for (const { mod } of modules) {
    const set = buildSet('checkpoint', mod.courseId, mod.moduleId, facts());
    if (set.available && set.items.length) return slotOf('checkpoint', mod.courseId, mod.moduleId, set.title, set.minutes);
  }
  // 3. Course reviews, earliest-completed course first.
  const courses = [...new Set(idx.ideas.map((idea) => idea.courseId))].flatMap((courseId) => {
    if (!active(courseId)) return [];
    const done = courseDoneAt(courseId, ctx);
    return done && !reviewClock(courseId, now, ctx) && !courseReviewPassed(courseId) ? [{ courseId, done }] : [];
  }).sort((a, b) => a.done.localeCompare(b.done) || a.courseId.localeCompare(b.courseId));
  for (const { courseId } of courses) {
    const set = buildSet('course-review', courseId, undefined, facts());
    if (set.available && set.items.length) return slotOf('course-review', courseId, null, set.title, set.minutes);
  }
  return null;
}

/** Today's plan line: the session's offer (incl. an open run), else the set finished today (done). */
export function todayGenerated(offer: GeneratedSlot | null | undefined, now = new Date()): (GeneratedSlot & { done: boolean }) | null {
  if (offer) return { ...offer, done: false };
  const finished = runsStartedOn(now).filter((run) => run.finished_at && run.passed !== null).pop();
  return finished ? { ...slotOfRun(finished, now), done: true } : null;
}

/** Weekly review (k4 stretch): ideas slipping now that slipped this week (an Again since `since`, or newly 2× overdue). */
export function slippedSince(since: string, now = new Date()): NonNullable<WeeklyReview['slipped']> {
  const idx = index();
  if (!idx.ideas.length) return [];
  const facts = allFacts(now);
  const againSince = new Set((db.prepare('SELECT idea_id FROM idea_credits WHERE rating = 1 AND at >= ?').all(since) as { idea_id: string }[]).map((row) => idx.resolve(row.idea_id) ?? row.idea_id));
  const out: NonNullable<WeeklyReview['slipped']> = [];
  for (const idea of idx.ideas) {
    const f = facts.get(idea.id);
    if (!f || ideaStateOf(f) !== 'slipping') continue;
    const crossed = f.row && !f.row.retired_at ? new Date(new Date(f.row.due_at).getTime() + 2 * f.row.interval_days * DAY_MS).toISOString() >= since : false;
    if (!againSince.has(idea.id) && !(f.row?.last_rating === AGAIN && (f.row.last_review ?? '') >= since) && !crossed) continue;
    out.push({ ideaId: idea.id, idea: idea.idea, courseTitle: idx.courseById.get(idea.courseId)?.title ?? idea.courseId, ownerUrl: ownerOf(idea).url });
  }
  return out.slice(0, 8);
}
