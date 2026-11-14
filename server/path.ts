// The guided path: core progress per lesson and course, the "next lesson" rule, the Today payload, the daily
// session playlist and the weekly review.
import { activeCourses, getCourses, getExercise, listTitle, toPublic } from './content.ts';
import { allProgress, allReviews, activityDays, getProfile, getResume, hasDailyGoal, onboardingPending, knownLessons, localDay, stats, db, getNote, saveNote, NOTE_MAX_CHARS, type ProgressRow } from './db.ts';
import * as learning from './learning.ts';
import * as projects from './projects.ts';
import { ideaDrillPool } from './ideas.ts';
import { generatedOffer, slippedSince, todayGenerated } from './ideas.ts';
import { PATHS } from '../shared/tracks.ts';
// @ts-ignore - plain JS module shared with tooling
import { estimateMinutes, lessonKind, readingMinutes } from './tiers-core.mjs';
import type { Course, DailySession, Exercise, Lesson, LessonKind, MissReason, Module, PracticeItemV15, SessionItemKind, Today, TodayProjectStep, TodayV15, WeeklyReview } from '../shared/types.ts';
import type { GeneratedSlot } from '../shared/types.ts';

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
const minutesOf = (ex: Exercise) => estimateMinutes(ex) as number;
/** Reading time of a lesson's text (200 wpm), counted while the learner has not started the lesson. */
export const lessonReadingMinutes = (entry: LessonEntry) => readingMinutes(entry.lesson) as number;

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
    else {
      minutesLeft += entry.core.filter((ex) => !solved(progress, ex)).reduce((sum, ex) => sum + minutesOf(ex), 0);
      if (!entry.lesson.exercises.some((ex) => progress.has(ex.id))) minutesLeft += lessonReadingMinutes(entry);
    }
  }
  return { coreTotal, coreSolved, lessons, lessonsDone, minutesLeft: Math.round(minutesLeft), complete: coreTotal > 0 && coreSolved === coreTotal };
}

/** Courses in the order the learner's goal suggests: the goal's courses first, then the rest of the curriculum. */
export function pathCourses(): Course[] {
  // Archived courses never appear on the path; they are opened from the Archive page.
  const courses = activeCourses();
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
  const resumed = resume ? lessonEntry(resume.courseId, resume.moduleId, resume.lessonId) : undefined;
  // Only a lesson the learner has worked in steers the path. Browsing or reading a lesson (from search,
  // a review link, the catalog) must not replace the guided Continue.
  const current = resumed && !resumed.course.archived && resumed.lesson.exercises.some((ex) => progress.has(ex.id)) ? resumed : undefined;
  if (current && open(current)) return current;
  const ordered = lessonsInPathOrder();
  // A learner who has started a course keeps going in it before the path moves them elsewhere.
  if (current) {
    const rest = ordered.filter((entry) => entry.course === current.course);
    const at = rest.indexOf(current);
    const inCourse = [...rest.slice(at + 1), ...rest.slice(0, at)].find(open);
    if (inCourse) return inCourse;
  }
  return ordered.find(open) ?? null;
}

/** Every lesson, ordered by the learner's goal path (curriculum order within each course). */
export function lessonsInPathOrder(): LessonEntry[] {
  const order = pathCourses();
  return allLessons().filter((entry) => order.includes(entry.course)).sort((a, b) => order.indexOf(a.course) - order.indexOf(b.course));
}

/**
 * Where "Next lesson" goes from a given lesson: the next lesson in goal-path order that has a core set, is not
 * finished and was not tested out. Null at the end of the path.
 */
export function nextAfter(entry: LessonEntry, progress: ProgressMap, known: Set<string>): { title: string; courseId: string; courseTitle: string; url: string } | null {
  // Inside an archived course, "Next" stays in that course; elsewhere it follows the path.
  const lessons = entry.course.archived ? allLessons().filter((candidate) => candidate.course === entry.course) : lessonsInPathOrder();
  const at = lessons.indexOf(entry);
  const next = lessons.slice(at + 1).find((candidate) => candidate.core.length > 0 && !known.has(candidate.key) && !lessonProgress(candidate, progress, known).complete);
  return next ? { title: next.lesson.title, courseId: next.course.id, courseTitle: next.course.title, url: next.url } : null;
}

/** Today shows at most this many due reviews, so the queue never becomes a wall before the lesson. */
export const TODAY_REVIEW_CAP = 10;

// ---- Due work: reviews, cards, redo items (engine functions from e1-engine are used when they exist) ----

type Optional = Record<string, unknown>;
/** Calls an engine function that a newer learning.ts provides; returns undefined while it does not exist. */
function engine<T>(name: string, ...args: unknown[]): T | undefined {
  const fn = (learning as unknown as Optional)[name];
  if (typeof fn !== 'function') return undefined;
  try { return fn(...args) as T; } catch (error) { console.warn(`[path] ${name} failed:`, error); return undefined; }
}
/** An exercise id from whatever shape an engine queue item has. */
function idOf(item: unknown): string | undefined {
  if (typeof item === 'string') return item;
  if (!item || typeof item !== 'object') return undefined;
  const o = item as { exerciseId?: unknown; exercise_id?: unknown; id?: unknown; exercise?: { id?: unknown } };
  const id = o.exerciseId ?? o.exercise_id ?? o.exercise?.id ?? o.id;
  return typeof id === 'string' ? id : undefined;
}

/**
 * One due item. `mode` is the engine's review format (e1-engine's ReviewMode); `starter` is its blank-editor
 * starter for recode/alternate reviews and blank redos.
 */
export interface DueItem { exerciseId: string; kind: SessionItemKind; mode?: string; reason?: string; skillTitle?: string; starter?: string }

const str = (value: unknown) => (typeof value === 'string' ? value : undefined);

/**
 * Everything due now, one entry per exercise, in the engine's order: reviews (most overdue first), then
 * flashcards (cardsDue), then redo items (redoQueue). Recode and alternate reviews (blank editor) are kind 'recode'.
 */
export function dueQueue(now = new Date()): DueItem[] {
  const out: DueItem[] = [];
  const seen = new Set<string>();
  const add = (exerciseId: string | undefined, kind: SessionItemKind, extra: Partial<DueItem> = {}) => {
    if (!exerciseId || seen.has(exerciseId) || !getExercise(exerciseId)) return;
    seen.add(exerciseId);
    out.push({ exerciseId, kind, ...extra });
  };
  const fields = (item: unknown) => item && typeof item === 'object' ? item as Record<string, unknown> : {};
  for (const review of learning.dueReviews(now)) {
    const extra = fields(review);
    const mode = str(extra.mode);
    const kind: SessionItemKind = mode === 'recode' || mode === 'alternate' ? 'recode' : mode === 'card' ? 'card' : 'review';
    add(review.exerciseId, kind, { mode, reason: review.reason, skillTitle: review.skillTitle, starter: str(extra.starter) });
  }
  for (const card of engine<unknown[]>('cardsDue', now) ?? []) {
    const extra = fields(card);
    add(idOf(card), 'card', { mode: 'card', reason: str(extra.reason), skillTitle: str(extra.skillTitle) });
  }
  for (const redo of engine<unknown[]>('redoQueue', now) ?? []) {
    const extra = fields(redo);
    const blank = extra.blank !== false;
    add(idOf(redo), 'redo', {
      ...(blank ? { mode: 'recode', starter: str(extra.starter) } : {}),
      reason: str(extra.reason) ?? 'You finished this one with help: write it again from a blank editor.',
    });
  }
  return out;
}

/** p-projects' nextProjectStep(), normalised; null while it does not exist or nothing is unlocked. */
export function projectStep(): TodayProjectStep | null {
  const fn = (projects as unknown as Optional).nextProjectStep;
  if (typeof fn !== 'function') return null;
  try {
    // p-projects' NextProjectStep: { projectId, title (project), step: { number, title, total }, url, why }.
    const found = fn() as Record<string, unknown> | null | undefined;
    if (!found || typeof found !== 'object') return null;
    const step = (found.step && typeof found.step === 'object' ? found.step : {}) as Record<string, unknown>;
    const projectId = str(found.projectId) ?? '';
    const stepTitle = str(step.title);
    if (!stepTitle) return null;
    return {
      projectId, projectTitle: str(found.title) ?? 'Project', stepTitle,
      url: str(found.url) ?? (projectId ? `/projects/${encodeURIComponent(projectId)}` : '/projects'),
      ...(typeof step.number === 'number' ? { stepNumber: step.number } : {}),
      ...(typeof step.total === 'number' ? { stepTotal: step.total } : {}),
      ...(str(found.why) ? { why: str(found.why) } : {}),
    };
  } catch (error) { console.warn('[path] nextProjectStep failed:', error); return null; }
}

// ---- The daily session ----

/** Session shape: at most this many review slots (re-codes, checks, cards and redo items), then lesson steps and a recap. */
export const SESSION_REVIEWS = 5;
/** At most this many of the review slots are re-codes (x1, RE-01): the ladder creates about six a lesson. */
export const SESSION_RECODES = 3;
export const RECAP_MINUTES = 2;

/**
 * Step 1 of a session, the review slots (RE-01): walks the due queue in order (most overdue first) and takes up to
 * SESSION_REVIEWS items, at most SESSION_RECODES of them re-codes, then interleaves re-codes with the quick items
 * (starting with whichever kind is more overdue) so two long code items rarely sit back to back.
 */
export function reviewSlots(queue: DueItem[]): DueItem[] {
  const recodes: DueItem[] = [], others: DueItem[] = [];
  for (const due of queue) {
    if (recodes.length + others.length >= SESSION_REVIEWS) break;
    if (due.kind === 'recode') { if (recodes.length < SESSION_RECODES) recodes.push(due); }
    else others.push(due);
  }
  const out: DueItem[] = [];
  let recodeTurn = recodes.length > 0 && (!others.length || queue.indexOf(recodes[0]) < queue.indexOf(others[0]));
  for (let r = 0, o = 0; r < recodes.length || o < others.length; recodeTurn = !recodeTurn) {
    if ((recodeTurn && r < recodes.length) || o >= others.length) out.push(recodes[r++]);
    else out.push(others[o++]);
  }
  return out;
}
const DEFAULT_BUDGET = 20;

function practiceItem(ex: Exercise, entry: LessonEntry, progress: ProgressMap, extra: Partial<PracticeItemV15>): PracticeItemV15 {
  const row = progress.get(ex.id);
  return {
    exercise: { ...toPublic(ex), status: (row?.status ?? 'new') as PracticeItemV15['exercise']['status'], mastery: row?.mastery ?? null },
    url: `${entry.url}?exercise=${encodeURIComponent(ex.id)}`,
    courseTitle: entry.course.title, lessonTitle: entry.lesson.title,
    courseId: entry.course.id, moduleId: entry.mod.id, lessonId: entry.lesson.id,
    minutes: minutesOf(ex),
    ...extra,
  };
}

/** A blank-editor item: the engine's starter (the due item's, else recodeStarter), served as `recodeStarter`. */
function blankStarter(item: PracticeItemV15, ex: Exercise, starter?: string): PracticeItemV15 {
  if (ex.type !== 'code') return item;
  const blank = starter ?? engine<string>('recodeStarter', ex);
  return { ...item, recodeStarter: typeof blank === 'string' ? blank : '' };
}

/** The lesson slice of a session: the next open core steps that fit the minutes left (at least one). */
function lessonSlice(entry: LessonEntry, progress: ProgressMap, minutesLeft: number, skip: Set<string> = new Set()) {
  const started = entry.lesson.exercises.some((ex) => progress.has(ex.id));
  const reading = started ? 0 : lessonReadingMinutes(entry);
  const open = entry.core.map((ex, i) => ({ ex, step: i + 1 })).filter(({ ex }) => !solved(progress, ex) && !skip.has(ex.id));
  const picked: typeof open = [];
  let used = reading;
  for (const item of open) {
    const cost = minutesOf(item.ex);
    if (picked.length && used + cost > minutesLeft) break;
    picked.push(item);
    used += cost;
  }
  return { started, reading, picked, open, minutes: used };
}

export function dailySession(now = new Date()): DailySession {
  const progress = progressMap();
  const known = knownLessons();
  const budget = getProfile()?.minutes ?? DEFAULT_BUDGET;
  const queue = dueQueue(now);
  const items: PracticeItemV15[] = [];
  const toItem = (due: DueItem) => {
    const ex = getExercise(due.exerciseId)!;
    const entry = lessonOfExercise(ex.id);
    if (!entry) return null;
    const base = practiceItem(ex, entry, progress, { reason: due.kind, reviewReason: due.reason, skillTitle: due.skillTitle, ...(due.mode ? { reviewMode: due.mode } : {}) });
    return due.mode === 'recode' || due.mode === 'alternate' ? blankStarter(base, ex, due.starter) : base;
  };
  // 1. Review slots: up to 5 due items, at most 3 of them re-codes, interleaved.
  const slots = reviewSlots(queue);
  for (const due of slots) { const item = toItem(due); if (item) items.push(item); }
  // 2. k4: at most one generated set (warm-up of the course being started, a checkpoint a day after the module, a due
  //    course review). It is not a playlist item (the client runs it at its url); its minutes shrink the lesson slice.
  const generated = generatedSlot(now, progress, known);
  // 3. The trailing re-code only when no re-code made it into the slots (five more overdue quick items came first).
  const trailing = slots.some((due) => due.kind === 'recode') ? undefined : queue.find((due) => due.kind === 'recode' && !slots.includes(due));
  const recodeItem = trailing ? toItem(trailing) : null;
  // Review minutes (re-codes included) count against the budget: a heavy review day shrinks the lesson slice.
  const usedByReviews = [...items, ...(recodeItem ? [recodeItem] : [])].reduce((sum, item) => sum + (item.minutes ?? 0), 0) + (generated?.minutes ?? 0);

  // 4. The lesson slice: the next open core steps that fit what is left (at least one).
  const next = nextLesson(progress, known);
  let lesson: DailySession['lesson'] = null;
  let tomorrow: string | null = null;
  // An exercise appears once per session: a lesson step already served as a review is left to the review.
  const inReviews = new Set([...items, ...(recodeItem ? [recodeItem] : [])].map((item) => item.exercise.id));
  if (next) {
    const slice = lessonSlice(next, progress, budget - usedByReviews - RECAP_MINUTES, inReviews);
    const total = next.core.length;
    if (slice.picked.length) {
      lesson = {
        courseId: next.course.id, moduleId: next.mod.id, lessonId: next.lesson.id, title: next.lesson.title, courseTitle: next.course.title,
        url: next.url, goal: next.lesson.goal ?? null, from: slice.picked[0].step, to: slice.picked[slice.picked.length - 1].step, total,
        started: slice.started, readingMinutes: slice.reading, explanation: next.lesson.explanation,
      };
      for (const { ex, step } of slice.picked) items.push(practiceItem(ex, next, progress, { reason: 'lesson', step, stepOf: total }));
      const after = slice.open[slice.picked.length];
      if (after) tomorrow = `${next.lesson.title}, step ${after.step} of ${total}`;
      else {
        const following = nextAfter(next, progress, known);
        tomorrow = following ? following.title : null;
      }
    }
  }
  if (recodeItem) items.push(recodeItem);
  // 5. Recap (client side), then what the queue still holds.
  const minutes = Math.max(1, Math.round(items.reduce((sum, item) => sum + (item.minutes ?? 0), 0) + (lesson?.readingMinutes ?? 0) + (generated?.minutes ?? 0) + RECAP_MINUTES));
  const count = (kind: SessionItemKind) => items.filter((item) => item.reason === kind).length;
  const served = new Set(items.filter((item) => item.reason !== 'lesson').map((item) => item.exercise.id));
  return {
    budget, minutes, items,
    counts: { reviews: count('review'), cards: count('card'), redo: count('redo'), recode: count('recode'), lessonSteps: count('lesson') },
    lesson, tomorrow,
    recapPrompt: lesson ? `In one sentence, explain the main idea of “${lesson.title}” to a colleague.` : null,
    moreDue: queue.filter((due) => !served.has(due.exerciseId)).length,
    ...(generated ? { generated } : {}),
  };
}

/**
 * k4: the session's generated set (ideas.ts generatedOffer). The warm-up is offered while the next lesson starts a
 * course the learner has not worked in (no attempt, no tested-out lesson).
 */
function generatedSlot(now: Date, progress: ProgressMap, known: Set<string>): GeneratedSlot | null {
  const next = nextLesson(progress, known);
  const startingCourse = next && !allLessons().some((entry) => entry.course === next.course && (known.has(entry.key) || entry.lesson.exercises.some((ex) => progress.has(ex.id))))
    ? next.course.id : null;
  try { return generatedOffer(now, { startingCourse }); } catch (error) { console.warn('[path] generatedOffer failed:', error); return null; }
}

/** "Lesson, step 3 of 5" for the first open core step of the next lesson (its title when not started yet). */
function nextStepLine(progress: ProgressMap, known: Set<string>): string | null {
  const next = nextLesson(progress, known);
  if (!next) return null;
  const firstOpen = next.core.find((ex) => !solved(progress, ex));
  const started = next.lesson.exercises.some((ex) => progress.has(ex.id));
  return firstOpen && started ? `${next.lesson.title}, step ${next.core.indexOf(firstOpen) + 1} of ${next.core.length}` : next.lesson.title;
}

// ---- Learner state kept in learning_state (no schema change) ----

function stateValue<T>(key: string): T | null {
  const row = db.prepare('SELECT value_json FROM learning_state WHERE key = ?').get(key) as { value_json: string } | undefined;
  if (!row) return null;
  try { return JSON.parse(row.value_json) as T; } catch { return null; }
}
function setStateValue(key: string, value: unknown): void {
  db.prepare('INSERT INTO learning_state (key, value_json) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json').run(key, JSON.stringify(value));
}

/** Appends a dated entry to a lesson's notes (the note keeps everything the learner wrote before). */
export function appendNote(courseId: string, moduleId: string, lessonId: string, heading: string, text: string, now = new Date()): boolean {
  const body = text.trim();
  if (!body || !lessonEntry(courseId, moduleId, lessonId)) return false;
  const previous = getNote(courseId, moduleId, lessonId)?.body ?? '';
  const entry = `**${heading} (${localDay(now)}):** ${body}`;
  const next = previous.trim() ? `${previous.replace(/\s+$/, '')}\n\n${entry}` : entry;
  if (next.length > NOTE_MAX_CHARS) return false;
  saveNote(courseId, moduleId, lessonId, next);
  return true;
}

/** The session's recap: optionally saves the one-sentence explanation to the lesson notes, and closes today. */
export function finishSession(input: { text?: string; courseId?: string; moduleId?: string; lessonId?: string; tomorrow?: string }, now = new Date()): { ok: true; noteSaved: boolean } {
  const { text, courseId, moduleId, lessonId } = input;
  const noteSaved = Boolean(text && courseId && moduleId && lessonId && appendNote(courseId, moduleId, lessonId, 'Session recap', text, now));
  const day = localDay(now);
  setStateValue('sessionDoneOn', day);
  // RE-02: the closing state keeps the session's "tomorrow": the first core step still open after the session (an
  // explain-back left open stays tomorrow's start), not a recomputed slice. A caller may pass the session's own line.
  const tomorrow = typeof input.tomorrow === 'string' && input.tomorrow.trim() ? input.tomorrow.trim().slice(0, 300) : nextStepLine(progressMap(), knownLessons());
  setStateValue('sessionTomorrow', { day, tomorrow });
  return { ok: true, noteSaved };
}

const WEEK_MS = 7 * 86400000;

export function weeklyState(now = new Date()): TodayV15['weekly'] {
  const lastAt = stateValue<string>('weeklyReviewAt');
  const first = (db.prepare('SELECT MIN(submitted_at) AS t FROM submissions').get() as { t: string | null }).t;
  if (!first) return { due: false, lastAt };
  const anchor = lastAt ?? first;
  const recent = (db.prepare('SELECT 1 FROM submissions WHERE submitted_at >= ? LIMIT 1').get(new Date(now.getTime() - WEEK_MS).toISOString())) !== undefined;
  return { due: recent && now.getTime() - new Date(anchor).getTime() >= WEEK_MS, lastAt };
}

export function weeklyReview(now = new Date()): WeeklyReview {
  const since = new Date(now.getTime() - WEEK_MS).toISOString();
  const progress = progressMap();
  const known = knownLessons();
  // Modules whose core moved this week.
  const moved = new Map<string, WeeklyReview['moved'][number]>();
  for (const entry of allLessons()) {
    if (!entry.core.length) continue;
    const id = `${entry.course.id}/${entry.mod.id}`;
    const row = moved.get(id) ?? { id, title: `${entry.course.title}: ${entry.mod.title}`, solved: 0, before: 0, after: 0, total: 0 };
    for (const ex of entry.core) {
      row.total++;
      const at = progress.get(ex.id)?.status === 'solved' ? progress.get(ex.id)?.solved_at ?? '' : '';
      if (!at) continue;
      row.after++;
      if (at >= since) row.solved++; else row.before++;
    }
    moved.set(id, row);
  }
  // Repeated misses (failed at least twice this week, outside skill checks).
  const failed = db.prepare('SELECT exercise_id, miss_reason FROM submissions WHERE pass = 0 AND context IS NULL AND submitted_at >= ?').all(since) as { exercise_id: string; miss_reason: string | null }[];
  const missMap = new Map<string, { count: number; tags: Set<MissReason> }>();
  for (const row of failed) {
    const item = missMap.get(row.exercise_id) ?? { count: 0, tags: new Set<MissReason>() };
    item.count++;
    if (row.miss_reason) item.tags.add(row.miss_reason as MissReason);
    missMap.set(row.exercise_id, item);
  }
  const misses: WeeklyReview['misses'] = [];
  for (const [exerciseId, item] of missMap) {
    const ex = getExercise(exerciseId);
    const entry = lessonOfExercise(exerciseId);
    if (!ex || !entry || item.count < 2) continue;
    misses.push({ exerciseId, title: listTitle(ex, entry.lesson.title, solved(progress, ex)), lessonTitle: entry.lesson.title, url: `${entry.url}?exercise=${encodeURIComponent(exerciseId)}`, misses: item.count, tags: [...item.tags] });
  }
  misses.sort((a, b) => b.misses - a.misses || a.exerciseId.localeCompare(b.exerciseId));
  // The lesson worked on most this week holds the note.
  const worked = db.prepare('SELECT exercise_id, COUNT(*) AS n FROM submissions WHERE submitted_at >= ? GROUP BY exercise_id').all(since) as { exercise_id: string; n: number }[];
  const byLesson = new Map<LessonEntry, number>();
  for (const row of worked) { const entry = lessonOfExercise(row.exercise_id); if (entry) byLesson.set(entry, (byLesson.get(entry) ?? 0) + row.n); }
  const top = [...byLesson.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  // Next week: the next three open lessons in path order, the review load and the next project step.
  const open = (entry: LessonEntry) => entry.core.length > 0 && !known.has(entry.key) && !lessonProgress(entry, progress, known).complete;
  const first = nextLesson(progress, known);
  const ordered = lessonsInPathOrder();
  const upcoming = first ? [first, ...ordered.slice(ordered.indexOf(first) + 1).filter(open)].slice(0, 3) : [];
  const forecast = engine<unknown>('reviewForecast', 7);
  const horizon = new Date(now.getTime() + WEEK_MS).toISOString();
  const reviewsNextWeek = typeof forecast === 'number' ? forecast
    : Array.isArray(forecast) ? forecast.reduce((sum: number, day) => sum + (typeof day === 'number' ? day : Number((day as { count?: unknown })?.count) || 0), 0)
    : allReviews().filter((review) => review.due_at <= horizon && getExercise(review.exercise_id)).length;
  const xp = (db.prepare('SELECT COALESCE(SUM(xp), 0) AS xp FROM xp_events WHERE ts >= ?').get(since) as { xp: number }).xp;
  const cleared = (db.prepare('SELECT COUNT(*) AS n FROM review_log WHERE cleared_at >= ?').get(since) as { n: number }).n;
  const solvedWeek = (db.prepare("SELECT COUNT(*) AS n FROM progress WHERE status = 'solved' AND solved_at >= ?").get(since) as { n: number }).n;
  const lessonsDone = allLessons().filter((entry) => lessonProgress(entry, progress, known).complete && entry.core.some((ex) => (progress.get(ex.id)?.solved_at ?? '') >= since)).length;
  const sinceDay = localDay(since);
  return {
    since,
    moved: [...moved.values()].filter((row) => row.solved > 0).sort((a, b) => b.solved - a.solved || a.id.localeCompare(b.id)).slice(0, 8),
    misses: misses.slice(0, 8),
    noteLesson: top ? { courseId: top.course.id, moduleId: top.mod.id, lessonId: top.lesson.id, title: top.lesson.title } : null,
    plan: { lessons: upcoming.map((entry) => ({ title: entry.lesson.title, courseTitle: entry.course.title, url: entry.url })), reviewsNextWeek, projectStep: projectStep() },
    stats: { activeDays: activityDays().filter((day) => day.date > sinceDay).length, xp, solved: solvedWeek, reviewsCleared: cleared, lessonsDone },
    // k4: key ideas that slipped this week.
    slipped: slippedSince(since, now),
  };
}

/** Closes the weekly review (or skips it for this week): saves the colleague explanation to the lesson notes. */
export function finishWeekly(input: { text?: string; courseId?: string; moduleId?: string; lessonId?: string }, now = new Date()): { ok: true; noteSaved: boolean } {
  const { text, courseId, moduleId, lessonId } = input;
  const noteSaved = Boolean(text && courseId && moduleId && lessonId && appendNote(courseId, moduleId, lessonId, "Weekly review: what I'd explain to a colleague", text, now));
  setStateValue('weeklyReviewAt', now.toISOString());
  return { ok: true, noteSaved };
}

// ---- Drills: studied lessons only ----

/**
 * True when an exercise can be drilled: its lesson was studied (worked in or tested out) and it is not an
 * unsolved core step (those belong to the lesson's first pass). Archived courses only when chosen explicitly.
 */
export function drillable(ex: Exercise, studied: Set<string>, progress: ProgressMap, explicitCourse = false): boolean {
  const entry = lessonOfExercise(ex.id);
  if (!entry || !studied.has(entry.key)) return false;
  if (entry.course.archived && !explicitCourse) return false;
  return ex.tier !== 'core' || solved(progress, ex);
}

/**
 * k2: GET /api/drill?ideas=<id,id>: the drill set limited to servable items of those key ideas (their exercises and
 * retrieval items; never an unsolved core step, only studied lessons). Optional type/difficulty filters; shuffled.
 */
export function ideaDrill(ideaIds: string[], filters: { type?: string; difficulty?: number; count?: number } = {}, random: () => number = Math.random): { items: PracticeItemV15[]; available: number } {
  const studied = learning.studiedLessons();
  const progress = progressMap();
  const pool = ideaDrillPool(ideaIds).flatMap(({ exerciseId, ideaId }) => {
    const ex = getExercise(exerciseId);
    const entry = ex ? lessonOfExercise(ex.id) : undefined;
    if (!ex || !entry || !drillable(ex, studied, progress, true)) return [];
    if ((filters.type && ex.type !== filters.type) || (filters.difficulty && ex.difficulty !== filters.difficulty)) return [];
    return [{ ex, entry, ideaId }];
  });
  const count = Math.max(1, Math.min(25, Math.floor(filters.count ?? 10)));
  for (let i = 0; i < Math.min(count, pool.length); i++) {
    const j = i + Math.floor(random() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return { items: pool.slice(0, count).map(({ ex, entry, ideaId }) => practiceItem(ex, entry, progress, { reason: 'drill', ideaId })), available: pool.length };
}

/** Per-method counts for the Practice page's drill chips: studied lessons only. */
export function drillCounts(courseId?: string): Record<string, number> {
  const studied = learning.studiedLessons();
  const progress = progressMap();
  const counts: Record<string, number> = {};
  for (const entry of allLessons()) {
    if (courseId && entry.course.id !== courseId) continue;
    if (!studied.has(entry.key)) continue;
    for (const ex of entry.lesson.exercises) if (drillable(ex, studied, progress, Boolean(courseId))) counts[ex.type] = (counts[ex.type] ?? 0) + 1;
  }
  return counts;
}

// ---- Today ----

export function today(now = new Date()): TodayV15 {
  const progress = progressMap();
  const known = knownLessons();
  const base = stats();
  const profile = getProfile();
  const next = nextLesson(progress, known);
  const days = new Map(activityDays().map((day) => [day.date, day]));
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now); d.setDate(d.getDate() - (6 - i));
    const date = localDay(d);
    return { date, xp: days.get(date)?.xp ?? 0, active: days.has(date) };
  });
  const lessons = allLessons();
  // The stretch comes from the most recently finished lesson that still has an open challenge, not course 1.
  const lastSolved = (entry: LessonEntry) => entry.core.reduce((latest, ex) => { const at = progress.get(ex.id)?.solved_at ?? ''; return at > latest ? at : latest; }, '');
  const stretchEntry = lessons.filter((entry) => !entry.course.archived && entry.challenge.some((ex) => !solved(progress, ex)) && lessonProgress(entry, progress, known).complete)
    .sort((a, b) => lastSolved(b).localeCompare(lastSolved(a)))[0];
  const stretchEx = stretchEntry?.challenge.find((ex) => !solved(progress, ex));
  const weakest = learning.weakSkills(1, now)[0];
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
  const started = next ? next.lesson.exercises.some((ex) => progress.has(ex.id)) : false;

  // The session: offered whenever something is due (reviews, cards, redo items).
  const queue = dueQueue(now);
  const count = (kind: SessionItemKind) => queue.filter((item) => item.kind === kind).length;
  // RE-09: every count comes from dueQueue(now), uncapped: reviews (re-codes included) + cards + redo = the queue.
  const reviewsDue = count('review') + count('recode');
  // k4: a due checkpoint, course review or warm-up alone also makes a session.
  const plan = queue.length || generatedSlot(now, progress, known) ? dailySession(now) : null;
  const session: TodayV15['session'] = plan ? {
    minutes: plan.minutes, reviews: plan.counts.reviews, cards: plan.counts.cards, redo: plan.counts.redo, recode: plan.counts.recode,
    lessonSteps: plan.lesson ? { from: plan.lesson.from, to: plan.lesson.to, total: plan.lesson.total } : null,
  } : null;
  const goalMet = base.dailyGoal > 0 && base.todayXp >= base.dailyGoal;
  const sessionDone = stateValue<string>('sessionDoneOn') === day;
  const doneForToday = sessionDone || (!queue.length && goalMet && (lessonsToday > 0 || clearedToday > 0));
  // RE-02: once today's session is finished, "tomorrow" is the one stored with it.
  const stored = sessionDone ? stateValue<{ day: string; tomorrow: string | null }>('sessionTomorrow') : null;
  const tomorrow = stored && stored.day === day ? stored.tomorrow
    : plan?.tomorrow ?? (next ? (firstOpen && started ? `${next.lesson.title}, step ${next.core.indexOf(firstOpen) + 1} of ${next.core.length}` : next.lesson.title) : null);

  return {
    streak: base.streak, bestStreak: base.bestStreak, todayXp: base.todayXp, dailyGoal: base.dailyGoal,
    level: base.level, totalXp: base.totalXp, nextLevelXp: base.nextLevelXp,
    next: next ? {
      courseId: next.course.id, moduleId: next.mod.id, lessonId: next.lesson.id, title: next.lesson.title, courseTitle: next.course.title,
      ...(firstOpen ? { exerciseId: firstOpen.id } : {}),
      url: next.url,
      coreLeft: coreLeft.length, coreTotal: next.core.length,
      // Reading time counts while the lesson has not been started.
      minutes: Math.max(1, Math.round(coreLeft.reduce((sum, ex) => sum + minutesOf(ex), 0) + (started ? 0 : lessonReadingMinutes(next)))),
      started,
    } : null,
    isNewLearner, needsProfile: !profile && (onboardingPending() || (isNewLearner && !hasDailyGoal())),
    reviewsDue, reviewsQueued: reviewsDue,
    stretch: stretchEntry && stretchEx ? { title: listTitle(stretchEx, stretchEntry.lesson.title, false), lessonTitle: stretchEntry.lesson.title, url: `${stretchEntry.url}?exercise=${encodeURIComponent(stretchEx.id)}` } : null,
    week, weakest: weakest ? { id: weakest.id, title: weakest.title, ...(weakest.ideaId ? { ideaId: weakest.ideaId } : {}) } : null, testOut,
    done: { reviews: clearedToday, lessons: lessonsToday, challenges: challengesToday, lessonTitles: lessonsTodayTitles },
    session, cardsDue: count('card'), redoDue: count('redo'), projectStep: projectStep(),
    weekly: weeklyState(now), doneForToday, tomorrow,
    // x1: due items today's session does not take (all of them once the session is done), and the whole queue.
    moreDue: sessionDone ? queue.length : plan?.moreDue ?? 0, dueTotal: queue.length,
    // k4: the plan line of today's generated set ("done" once a run of it finished today).
    generated: todayGenerated(plan?.generated ?? null, now),
  };
}
