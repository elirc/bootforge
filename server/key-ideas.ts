// Key-idea status (wave 16): what the learner's own history says about each key idea in shared/key-ideas.ts.
// `ideaState` is a pure function of the evidence (unit-tested in tests/key-ideas.test.mjs); the rest is a thin
// wrapper that reads submissions, progress and reviews once per call.
import { getCourse, getCourses, getExercise, getLesson, lessonLocation } from './content.ts';
import { db, allReviews, progressMap, testedOutLessons, writeGeneration, type ProgressRow, type ReviewRow } from './db.ts';
import { lessonStateFor } from './completion.ts';
import { skillCatalog } from './learning.ts';
import { KEY_IDEAS, GENERATIVE_TYPES, allIdeaEntries, ideasForCourse, ideasForTrack, taughtModule, type KeyIdea } from '../shared/key-ideas.ts';
import { TRACKS, trackFor } from '../shared/tracks.ts';
import type { Exercise, KeyIdeaCounts, KeyIdeaEvidence, KeyIdeaStatus, KeyIdeaStatusName, KeyIdeaTrack } from '../shared/types.ts';

const DAY = 86400000;
/** A retrieval must come this long after the idea was first passed (otherwise it is still the same study session). */
export const RETRIEVAL_GAP_DAYS = 2;
/** `retrieved` lasts this long after the latest qualifying retrieval. */
export const RETRIEVED_WINDOW_DAYS = 45;
/** Misses this recent make an idea shaky (unless two independent passes followed). */
export const SHAKY_WINDOW_DAYS = 14;
/** Mastery needs first-try passes spread over at least this many days. */
export const MASTERY_SPREAD_DAYS = 14;
/** A pending review this many days past due makes the idea shaky. */
export const OVERDUE_DAYS = 3;

export interface IdeaEvent {
  exerciseId: string; at: string; pass: boolean; assisted: boolean; retried: boolean;
  /** Submission context: null (ordinary), 'check', 'pretest', 'checkpoint', 'recap'. */
  context: string | null;
}
export interface IdeaCarrier { lessonKey: string; type: Exercise['type'] }
export interface IdeaStateInput {
  taughtIn: string;
  lessonComplete: boolean;
  /** Carriers of the idea that count as evidence (no self-assessed or typed-recall flashcards). */
  carriers: Map<string, IdeaCarrier>;
  /** Submissions on any exercise, oldest first (non-carriers are ignored). */
  events: IdeaEvent[];
  review?: Pick<ReviewRow, 'due_at' | 'kind'> | null;
  now: Date;
}

/**
 * Status rules (most significant first):
 * - not-started: the taughtIn lesson is not complete and no carrier was passed independently.
 * - shaky: a miss (failed, or passed only with help or after retries) on a carrier in the last 14 days that was not
 *   followed by two independent passes, or the idea's review is a leech ("re-read") or 3+ days overdue.
 *   Failed skill-check and pre-test probes are placement, not forgetting, and never count as misses.
 * - mastered: first-try passes on 3+ distinct carriers in 2+ lessons, spread over 14+ days, including two generative
 *   (code/output/fill/parsons/estimate/diagram) first-try passes on different days, and no miss in the last 14 days.
 * - retrieved: in the last 45 days, a first-try pass on a carrier outside the taughtIn lesson, made 2+ days after the
 *   idea was first passed (a checkpoint pass always qualifies): one in a generative format, or two closed-format ones
 *   on distinct carriers. A guessable click alone never makes an idea retrieved.
 * - taught: the lesson is complete or a carrier was passed independently.
 * "First try": an independent pass with no failed submission on that exercise in the 24 hours before it.
 */
export function ideaState(input: IdeaStateInput): { status: KeyIdeaStatusName; evidence: KeyIdeaEvidence } {
  const { carriers, now } = input;
  const nowMs = now.getTime();
  const events = input.events.filter((event) => carriers.has(event.exerciseId));
  const independent = (e: IdeaEvent) => e.pass && !e.assisted && !e.retried;
  const placement = (e: IdeaEvent) => e.context === 'check' || e.context === 'pretest';
  const isMiss = (e: IdeaEvent) => (!e.pass && !placement(e)) || (e.pass && (e.assisted || e.retried));
  const lastFail = new Map<string, number>();
  const firstTry: IdeaEvent[] = [];
  for (const e of events) {
    const t = Date.parse(e.at);
    if (independent(e) && !(lastFail.has(e.exerciseId) && t - lastFail.get(e.exerciseId)! < DAY)) firstTry.push(e);
    if (!e.pass) lastFail.set(e.exerciseId, t);
  }
  const passes = events.filter((e) => e.pass);
  const firstPassAt = passes.length ? Math.min(...passes.map((e) => Date.parse(e.at))) : null;
  const indep = events.filter(independent);
  const perDay = new Set(indep.map((e) => `${e.exerciseId}@${e.at.slice(0, 10)}`));
  const lessons = new Set(indep.map((e) => carriers.get(e.exerciseId)!.lessonKey));
  const generative = (e: IdeaEvent) => GENERATIVE_TYPES.has(carriers.get(e.exerciseId)!.type);

  // Retrieval events, newest first.
  const retrievals = firstTry.filter((e) => {
    const t = Date.parse(e.at);
    if (nowMs - t > RETRIEVED_WINDOW_DAYS * DAY) return false;
    if (e.context === 'checkpoint') return true;
    return carriers.get(e.exerciseId)!.lessonKey !== input.taughtIn && firstPassAt !== null && t - firstPassAt >= RETRIEVAL_GAP_DAYS * DAY;
  }).sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  const generativeRetrieval = retrievals.find(generative);
  const closedRetrievals = retrievals.filter((e) => !generative(e));
  const closedPair = new Set(closedRetrievals.map((e) => e.exerciseId)).size >= 2;
  const retrieved = Boolean(generativeRetrieval) || closedPair;
  const lastRetrievedAt = retrieved ? (retrievals[0]?.at ?? null) : null;

  const recent = (e: IdeaEvent) => nowMs - Date.parse(e.at) <= SHAKY_WINDOW_DAYS * DAY;
  const misses = events.filter((e) => isMiss(e) && recent(e));
  const unresolved = misses.some((miss) => indep.filter((e) => e.at > miss.at).length < 2);
  const review = input.review;
  const reviewTrouble = Boolean(review && (review.kind === 'reread' || nowMs - Date.parse(review.due_at) > OVERDUE_DAYS * DAY));

  const masteryCarriers = new Set(firstTry.map((e) => e.exerciseId));
  const masteryLessons = new Set(firstTry.map((e) => carriers.get(e.exerciseId)!.lessonKey));
  const times = firstTry.map((e) => Date.parse(e.at));
  const spread = times.length ? Math.max(...times) - Math.min(...times) : 0;
  const genDays = [...new Set(firstTry.filter(generative).map((e) => Math.floor(Date.parse(e.at) / DAY)))];
  const mastered = masteryCarriers.size >= 3 && masteryLessons.size >= 2 && spread >= MASTERY_SPREAD_DAYS * DAY &&
    genDays.length >= 2 && Math.max(...genDays) - Math.min(...genDays) >= 1 && misses.length === 0;

  const taught = input.lessonComplete || indep.length > 0;
  const status: KeyIdeaStatusName = !taught ? 'not-started' : (misses.length && unresolved) || reviewTrouble ? 'shaky' : mastered ? 'mastered' : retrieved ? 'retrieved' : 'taught';
  return {
    status,
    evidence: { independentPasses: perDay.size, distinctLessons: lessons.size, lastRetrievedAt, recentMisses: misses.length, nextReviewAt: review?.due_at ?? null },
  };
}

// ---- Indexes (rebuilt when the catalog changes) ----

/** Formats that count as evidence for an idea: not self-assessed, and not typed-recall flashcards (their answer is public). */
const EVIDENCE_EXCLUDED = new Set<Exercise['type']>(['flashcard', 'written']);

let index: { catalog: unknown; carriers: Map<string, Map<string, IdeaCarrier & { courseId: string }>> } | null = null;

/** Concept id -> active evidence carriers (lessonKey, type, course). */
export function ideaCarriers(): Map<string, Map<string, IdeaCarrier & { courseId: string }>> {
  const catalog = skillCatalog();
  if (index?.catalog === catalog) return index.carriers;
  const lessonOf = new Map<string, string>();
  for (const course of getCourses()) for (const mod of course.modules) for (const lesson of mod.lessons) for (const ex of lesson.exercises) lessonOf.set(ex.id, `${course.id}/${mod.id}/${lesson.id}`);
  const carriers = new Map<string, Map<string, IdeaCarrier & { courseId: string }>>();
  for (const { idea } of allIdeaEntries()) {
    if (carriers.has(idea.id)) continue;
    const map = new Map<string, IdeaCarrier & { courseId: string }>();
    for (const ex of skillCatalog().get(idea.id)?.exercises ?? []) {
      const lessonKey = lessonOf.get(ex.id);
      if (!lessonKey || EVIDENCE_EXCLUDED.has(ex.type)) continue;
      map.set(ex.id, { lessonKey, type: ex.type, courseId: lessonKey.split('/')[0] });
    }
    carriers.set(idea.id, map);
  }
  index = { catalog, carriers };
  return carriers;
}

// ---- Learner evidence (one read per request) ----

export interface Evidence {
  now: Date;
  events: IdeaEvent[];
  /** The same events per exercise, oldest first (statusFor reads only the carriers it needs). */
  byExercise: Map<string, IdeaEvent[]>;
  progress: Map<string, ProgressRow>;
  reviews: Map<string, ReviewRow>;
  tested: ReturnType<typeof testedOutLessons>;
}

/**
 * Wave 17: the submissions read (the expensive part of every key-idea request) plus the reviews and tested-out maps
 * are cached under a key that changes with every write to `submissions`, `reviews` or `tested_out` (db.ts
 * writeGeneration: per-table write counters kept by triggers, plus `data_version` for other connections) and with
 * MAX(submissions.id). `now` and `progress` are per call. The cached arrays and maps are shared: read them, never edit them.
 */
let evidenceCache: { key: string; events: IdeaEvent[]; byExercise: Map<string, IdeaEvent[]>; reviews: Map<string, ReviewRow>; tested: ReturnType<typeof testedOutLessons> } | null = null;
const maxSubmission = () => (db.prepare('SELECT MAX(id) AS id FROM submissions').get() as { id: number | null }).id ?? 0;
/** The cache key of loadEvidence (exported for tests). */
export const evidenceKey = () => `${writeGeneration(['submissions', 'reviews', 'tested_out'])}|${maxSubmission()}`;

export function loadEvidence(now = new Date(), progress?: Map<string, ProgressRow>): Evidence {
  const key = evidenceKey();
  if (evidenceCache?.key !== key) {
    // `retried` is only ever written as true (db.ts saveSubmission); instr() avoids parsing every result_json.
    const rows = db.prepare(`SELECT exercise_id, submitted_at, pass, assisted, context, instr(result_json, '"retried":true') > 0 AS retried
      FROM submissions ORDER BY id`).all() as { exercise_id: string; submitted_at: string; pass: number; assisted: number; context: string | null; retried: number }[];
    const events = rows.map((row) => ({ exerciseId: row.exercise_id, at: row.submitted_at, pass: Boolean(row.pass), assisted: Boolean(row.assisted), retried: Boolean(row.retried), context: row.context }));
    const byExercise = new Map<string, IdeaEvent[]>();
    for (const event of events) { const list = byExercise.get(event.exerciseId); if (list) list.push(event); else byExercise.set(event.exerciseId, [event]); }
    evidenceCache = { key, events, byExercise, reviews: new Map(allReviews().map((review) => [review.skill_id, review])), tested: testedOutLessons() };
  }
  const { events, byExercise, reviews, tested } = evidenceCache;
  return { now, events, byExercise, progress: progress ?? progressMap(), reviews, tested };
}

function lessonCompleteFor(key: string, evidence: Evidence): boolean {
  const [courseId, moduleId, lessonId] = key.split('/');
  const found = getLesson(courseId, moduleId, lessonId);
  if (!found) return false;
  return lessonStateFor(courseId, moduleId, lessonId, found.lesson.exercises, evidence.progress, evidence.tested.has(key)).complete;
}

/** The learner's events on these carriers only, oldest first (submission time, then insertion order). */
function eventsFor(carriers: Map<string, unknown>, evidence: Evidence): IdeaEvent[] {
  const out: IdeaEvent[] = [];
  for (const id of carriers.keys()) { const list = evidence.byExercise.get(id); if (list) out.push(...list); }
  return out.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
}

/** Status of one registry entry (a track's view of an idea). */
export function statusFor(idea: KeyIdea, track: string, evidence: Evidence): KeyIdeaStatus {
  const carriers = ideaCarriers().get(idea.id) ?? new Map();
  const { status, evidence: ev } = ideaState({
    taughtIn: idea.taughtIn, lessonComplete: lessonCompleteFor(idea.taughtIn, evidence), carriers, events: eventsFor(carriers, evidence),
    review: evidence.reviews.get(idea.id) ?? null, now: evidence.now,
  });
  const [courseId, moduleId, lessonId] = idea.taughtIn.split('/');
  const location = lessonLocation(courseId, moduleId, lessonId);
  const solved = [...carriers.keys()].filter((id) => evidence.progress.get(id)?.status === 'solved').length;
  return {
    id: idea.id, title: idea.title, statement: idea.statement, track, taughtIn: idea.taughtIn, taughtUrl: location?.url ?? null, taughtTitle: location?.title ?? null,
    status, carriers: carriers.size, evidence: ev,
    practiceUrl: `/practice?concept=${encodeURIComponent(idea.id)}&mode=${solved >= 3 ? 'solved' : 'unsolved'}`,
  };
}

export function countStatuses(ideas: KeyIdeaStatus[]): KeyIdeaCounts {
  const n = (s: KeyIdeaStatusName) => ideas.filter((idea) => idea.status === s).length;
  return { total: ideas.length, mastered: n('mastered'), retrieved: n('retrieved'), shaky: n('shaky'), taught: n('taught'), notStarted: n('not-started') };
}

export function trackStatuses(track: string, evidence = loadEvidence()): KeyIdeaStatus[] {
  return ideasForTrack(track).map((idea) => statusFor(idea, track, evidence));
}

export function allTrackStatuses(evidence = loadEvidence()): KeyIdeaTrack[] {
  return TRACKS.filter((t) => KEY_IDEAS[t.id]?.length).map((t) => {
    const ideas = trackStatuses(t.id, evidence);
    return { track: t.id, title: t.title, ideas, counts: countStatuses(ideas) };
  });
}

/** The course page's ideas: taught in the course, plus its track's ideas that the course carries. */
export function courseStatuses(courseId: string, evidence = loadEvidence()): KeyIdeaStatus[] {
  const course = getCourse(courseId);
  if (!course) return [];
  const track = trackFor(course);
  const carries = (id: string) => [...(ideaCarriers().get(id)?.values() ?? [])].some((c) => c.courseId === courseId);
  return ideasForCourse(courseId, track, carries).map((idea) => statusFor(idea, idea.sharedFrom ? track : trackOf(idea), evidence));
}

function trackOf(idea: KeyIdea): string {
  for (const [track, ideas] of Object.entries(KEY_IDEAS)) if (ideas.includes(idea)) return track;
  return 'more';
}

const RECAP_RANK: Partial<Record<Exercise['type'], number>> = { output: 0, fill: 1, parsons: 2, code: 3 };

/**
 * End-of-module recap probes: at most one per idea (up to 3), never from the lesson just finished, from courses the
 * learner has started, generative formats only (output, then fill, parsons, code d1-2), unsolved first. A miss is an
 * ordinary miss, so it schedules that idea's review (unlike a skill check).
 */
export function recapProbes(ideaIds: string[], lessonKey: string, progress: Map<string, ProgressRow>): { exercise: Exercise; recallOf: { id: string; title: string } }[] {
  const started = new Set([...progress.keys()].map((id) => id.split('/')[0]));
  const out: { exercise: Exercise; recallOf: { id: string; title: string } }[] = [];
  for (const id of ideaIds) {
    if (out.length >= 3) break;
    const pool: Exercise[] = [];
    for (const [exId, carrier] of ideaCarriers().get(id) ?? []) {
      if (carrier.lessonKey === lessonKey || RECAP_RANK[carrier.type] === undefined || !started.has(carrier.courseId)) continue;
      const ex = getExercise(exId);
      if (!ex || (ex.type === 'code' && ex.difficulty > 2)) continue;
      pool.push(ex);
    }
    pool.sort((a, b) => Number(progress.get(a.id)?.status === 'solved') - Number(progress.get(b.id)?.status === 'solved') || RECAP_RANK[a.type]! - RECAP_RANK[b.type]! || a.id.localeCompare(b.id));
    const idea = allIdeaEntries().find((entry) => entry.idea.id === id)?.idea;
    if (pool[0] && idea && !out.some((item) => item.exercise.id === pool[0].id)) out.push({ exercise: pool[0], recallOf: { id, title: idea.title } });
  }
  return out;
}

/** Recap for a module: the ideas whose taughtIn lesson sits in `courseId/moduleId` (one entry per id). */
export function moduleRecap(courseId: string, moduleId: string, evidence = loadEvidence()): KeyIdeaStatus[] {
  const key = `${courseId}/${moduleId}`;
  const seen = new Set<string>();
  const out: KeyIdeaStatus[] = [];
  for (const { track, idea } of allIdeaEntries()) {
    if (taughtModule(idea) !== key || seen.has(idea.id)) continue;
    seen.add(idea.id);
    out.push(statusFor(idea, track, evidence));
  }
  return out;
}
