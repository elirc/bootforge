// Progress views: the mastery map, the weekly review, Anki export, and the lesson-page extras
// (Quick recall interleaving and the pre-test before reading).
import { getCourse, getCourses, getExercise, getLesson, lessonLocation } from './content.ts';
import { db, allNotes, allProgress, allReviews, progressMap, activityDays, localDay, testedOutLessons, writeGeneration, getDismissals, type ProgressRow } from './db.ts';
import { courseState, isRetired, lessonStateFor, placementIndex } from './completion.ts';
import { skillCatalog, weakSkills } from './learning.ts';
import { pretestProbes } from './probes.ts';
import { ideaCarriers, loadEvidence, statusFor, type Evidence } from './key-ideas.ts';
import { getChosenPath } from './path.ts';
import { allIdeaEntries, type KeyIdea } from '../shared/key-ideas.ts';
import { trackFor } from '../shared/tracks.ts';
import { LAB_MODULE_ID, MAIN_PATH_ID, pathById } from '../shared/paths.ts';
import type { Course, Exercise, Lesson, MasteryCell, MasteryMap, MasteryState, WeekReview } from '../shared/types.ts';

/** Exercises whose first pass came after wrong guesses (recorded as assisted, flagged `retried`). */
function retriedIds(): Set<string> {
  return new Set((db.prepare("SELECT DISTINCT exercise_id FROM submissions WHERE json_extract(result_json, '$.retried') = 1").all() as { exercise_id: string }[]).map((row) => row.exercise_id));
}

/** Lesson keys with a due review: a due lesson unit, or a due task that sits in the lesson. */
function dueLessonKeys(now: Date): Set<string> {
  const keys = new Set<string>();
  const catalog = skillCatalog();
  for (const review of allReviews()) {
    if (review.due_at > now.toISOString()) continue;
    if (catalog.get(review.skill_id)?.kind === 'lesson') keys.add(review.skill_id);
    const place = placementIndex().get(review.exercise_id);
    if (place) keys.add(place.lessonKey);
  }
  return keys;
}

/** Modules × lessons for one course, each cell coloured by how its exercises were solved (feature 5). */
export function masteryMap(courseId: string, now = new Date()): MasteryMap | null {
  const course = getCourse(courseId);
  if (!course) return null;
  const progress = new Map(allProgress().map((row) => [row.exercise_id, row]));
  const retried = retriedIds();
  const due = dueLessonKeys(now);
  const state = courseState(course, progress);
  const byKey = new Map(state.lessons.map((lesson) => [lesson.lessonKey, lesson]));
  return {
    courseId: course.id, courseTitle: course.title,
    modules: course.modules.map((mod) => ({
      id: mod.id, title: mod.title, lab: mod.id === LAB_MODULE_ID,
      lessons: mod.lessons.map((lesson): MasteryCell => {
        const key = `${course.id}/${mod.id}/${lesson.id}`;
        const s = byKey.get(key)!;
        const solved = lesson.exercises.filter((exercise) => progress.get(exercise.id)?.status === 'solved');
        const independent = solved.filter((exercise) => progress.get(exercise.id)?.mastery === 'independent').length;
        const retriedCount = solved.filter((exercise) => retried.has(exercise.id)).length;
        const reviewDue = due.has(key);
        let cell: MasteryState;
        if (reviewDue) cell = 'review-due';
        else if (s.testedOut && !solved.length) cell = 'tested-out';
        else if (!solved.length) cell = lesson.exercises.some((exercise) => progress.has(exercise.id)) ? 'started' : s.testedOut ? 'tested-out' : 'new';
        else if (independent / solved.length >= 0.8) cell = 'independent';
        else if (retriedCount >= solved.length - independent - retriedCount) cell = 'retried';
        else cell = 'assisted';
        return { lessonId: lesson.id, title: lesson.title, url: lessonLocation(course.id, mod.id, lesson.id)!.url, state: cell,
          solved: solved.length, total: lesson.exercises.length, complete: s.complete, testedOut: s.testedOut, reviewDue };
      }),
    })),
  };
}

// ---- Weekly review (/progress/week) ----

export function weekReview(now = new Date()): WeekReview {
  const days: WeekReview['days'] = [];
  for (let i = 6; i >= 0; i--) days.push({ date: localDay(new Date(now.getTime() - i * 86400000)), solves: 0, xp: 0, reviews: 0 });
  const from = days[0].date, to = days[6].date;
  const inRange = (iso: string | null | undefined) => { if (!iso) return false; const day = localDay(iso); return day >= from && day <= to; };
  const activity = new Map(activityDays().map((day) => [day.date, day]));
  for (const day of days) { const a = activity.get(day.date); if (a) { day.solves = a.solves; day.xp = a.xp; day.reviews = a.reviews ?? 0; } }
  const since = new Date(now.getTime() - 9 * 86400000).toISOString();
  const retried = retriedIds();
  let newIndependent = 0, newRetried = 0, newAssisted = 0;
  for (const row of allProgress()) {
    if (row.status !== 'solved' || !inRange(row.solved_at)) continue;
    if (row.mastery === 'independent') newIndependent++;
    else if (retried.has(row.exercise_id)) newRetried++;
    else newAssisted++;
  }
  const misses = db.prepare("SELECT miss_reason, submitted_at FROM submissions WHERE pass = 0 AND submitted_at >= ? AND COALESCE(context, '') IN ('', 'recall', 'recap')").all(since) as { miss_reason: string | null; submitted_at: string }[];
  const reasons = new Map<string, number>();
  for (const miss of misses) if (inRange(miss.submitted_at)) reasons.set(miss.miss_reason ?? 'untagged', (reasons.get(miss.miss_reason ?? 'untagged') ?? 0) + 1);
  const notes = allNotes().filter((note) => inRange(note.updatedAt));
  const testedOut = [...testedOutLessons().values()].filter((row) => inRange(row.tested_at)).length;
  const sessions = db.prepare('SELECT started_at, items_json FROM practice_sessions WHERE timed = 1 AND started_at >= ?').all(since) as { started_at: string; items_json: string }[];
  let ms = 0;
  for (const session of sessions) {
    if (!inRange(session.started_at)) continue;
    try { for (const item of JSON.parse(session.items_json) as { ms?: number }[]) ms += Math.max(0, Number(item.ms) || 0); } catch { /* skip a malformed row */ }
  }
  const weekAgo = new Date(now.getTime() - 7 * 86400000).toISOString();
  return {
    from, to, days,
    totals: {
      activeDays: days.filter((day) => day.solves > 0).length, solves: days.reduce((s, d) => s + d.solves, 0), xp: days.reduce((s, d) => s + d.xp, 0),
      reviewsCleared: days.reduce((s, d) => s + d.reviews, 0), newIndependent, newRetried, newAssisted, notesWritten: notes.length, testedOut, minutesTimed: Math.round(ms / 60000),
    },
    missReasons: [...reasons.entries()].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
    shakiest: { now: weakSkills(5), lastWeek: weakSkills(5, weekAgo) },
    notes: notes.slice(0, 20).flatMap((note) => {
      const location = lessonLocation(note.courseId, note.moduleId, note.lessonId);
      return location ? [{ title: location.title, courseTitle: location.courseTitle, url: location.url, updatedAt: note.updatedAt }] : [];
    }),
  };
}

// ---- Anki export ----

const ankiField = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/\r?\n/g, '<br>').replace(/\t/g, '    ');
const plainMd = (value: string) => value.replace(/~~~viz\n[^\n]*\n~~~/g, '').replace(/```[\w-]*\n?/g, '').trim();

/**
 * TSV for Anki's importer: one note per line, Front / Back / Tags. Flashcards always qualify; quizzes and
 * output predictions only once the learner has missed them (that is where spaced recall pays off).
 * `misses` keeps only what the learner missed (a failed submission, or a flashcard rated "again").
 */
export function ankiExport(filters: { courseId?: string; misses?: boolean }): { tsv: string; count: number } {
  const missed = new Set((db.prepare('SELECT DISTINCT exercise_id FROM submissions WHERE pass = 0').all() as { exercise_id: string }[]).map((row) => row.exercise_id));
  const lines = ['#separator:tab', '#html:true', '#tags column:3'];
  let count = 0;
  const courses: Course[] = filters.courseId ? getCourses().filter((course) => course.id === filters.courseId) : getCourses();
  for (const course of courses) for (const mod of course.modules) for (const lesson of mod.lessons) for (const exercise of lesson.exercises) {
    if (isRetired(exercise.id)) continue;
    const wasMissed = missed.has(exercise.id);
    if (filters.misses && !wasMissed) continue;
    let front = '', back = '';
    if (exercise.type === 'flashcard') { front = plainMd(exercise.prompt); back = plainMd(exercise.back); }
    else if (exercise.type === 'quiz' && wasMissed) {
      front = `${plainMd(exercise.prompt)}\n\n${exercise.options.map((option, i) => `${String.fromCharCode(65 + i)}. ${plainMd(option)}`).join('\n')}`;
      back = `${plainMd(exercise.options[exercise.answerIndex])}\n\n${plainMd(exercise.explanation)}`;
    } else if (exercise.type === 'output' && wasMissed) {
      front = `${plainMd(exercise.prompt)}\n\n${exercise.code}`;
      back = `${exercise.expected}\n\n${plainMd(exercise.explanation)}`;
    } else continue;
    const tags = ['bootforge', course.id, `${course.id}::${mod.id}`, exercise.type, ...(wasMissed ? ['missed'] : [])].map((tag) => tag.replace(/\s+/g, '_'));
    lines.push([ankiField(front), ankiField(back), tags.join(' ')].join('\t'));
    count++;
  }
  return { tsv: `${lines.join('\n')}\n`, count };
}

// ---- Lesson extras ----

/** Courses whose teaching lessons use none of the retrieval formats (in practice courses 1–32). */
const RETRIEVAL_TYPES = new Set(['parsons', 'fill', 'spot', 'match', 'flashcard', 'steps']);
const RECALL_TYPES = new Set(['fill', 'spot', 'parsons', 'match']);
const RECALL_COUNT = 3;
let recallCache: { courses: unknown; needs: Map<string, boolean> } | null = null;

function needsInterleaving(course: Course): boolean {
  const courses = getCourses();
  if (recallCache?.courses !== courses) recallCache = { courses, needs: new Map() };
  let need = recallCache.needs.get(course.id);
  if (need === undefined) {
    need = !course.modules.some((mod) => mod.id !== LAB_MODULE_ID && mod.lessons.some((lesson) => lesson.exercises.some((exercise) => RETRIEVAL_TYPES.has(exercise.type))))
      && course.modules.some((mod) => mod.id === LAB_MODULE_ID);
    recallCache.needs.set(course.id, need);
  }
  return need;
}

const words = (value: string) => new Set(value.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 3));
const hash = (value: string) => { let h = 0; for (const char of value) h = (h * 31 + char.charCodeAt(0)) | 0; return Math.abs(h); };

/**
 * C6, interleaving without moving ids: 2–3 Practice Lab items from the same course that share the lesson's
 * concept tags (then its title words), appended after the lesson's own exercises as "Quick recall". They keep
 * their lab ids, so solving one here is the same progress as solving it in the lab. Deterministic per lesson.
 */
let quickMemo: { courses: unknown; byLesson: WeakMap<Lesson, Map<string, Exercise[]>> } | null = null;
/** Content-only (no learner state), so memoized per lesson object and catalog (wave 17: it re-scored every lab item per request). */
export function quickRecall(courseId: string, moduleId: string, lesson: Lesson, options: { everyCourse?: boolean } = {}): Exercise[] {
  const courses = getCourses();
  if (quickMemo?.courses !== courses) quickMemo = { courses, byLesson: new WeakMap() };
  let perLesson = quickMemo.byLesson.get(lesson);
  if (!perLesson) quickMemo.byLesson.set(lesson, perLesson = new Map());
  const key = `${courseId}/${moduleId}|${options.everyCourse ? 1 : 0}`;
  let picked = perLesson.get(key);
  if (!picked) perLesson.set(key, picked = computeQuickRecall(courseId, moduleId, lesson, options));
  return [...picked];
}

function computeQuickRecall(courseId: string, moduleId: string, lesson: Lesson, options: { everyCourse?: boolean }): Exercise[] {
  const course = getCourse(courseId);
  if (!course || moduleId === LAB_MODULE_ID || (!options.everyCourse && !needsInterleaving(course))) return [];
  const lab = course.modules.find((mod) => mod.id === LAB_MODULE_ID);
  if (!lab) return [];
  const own = new Set(lesson.exercises.flatMap((exercise) => (exercise.skills ?? []).filter((skill) => !skill.includes('/'))));
  const moduleSkill = `${courseId}/${moduleId}`;
  const titleWords = words(`${lesson.title}`);
  const key = `${courseId}/${moduleId}/${lesson.id}`;
  const scored = lab.lessons.flatMap((labLesson) => labLesson.exercises)
    .filter((exercise) => RECALL_TYPES.has(exercise.type) && !isRetired(exercise.id))
    .map((exercise) => {
      const tags = exercise.skills ?? [];
      const shared = tags.filter((tag) => own.has(tag)).length;
      const text = words(`${exercise.title} ${exercise.prompt.slice(0, 400)}`);
      const overlap = [...titleWords].filter((word) => text.has(word)).length;
      return { exercise, score: (tags.includes(moduleSkill) ? 4 : 0) + shared * 2 + overlap * 3, tie: hash(`${key}:${exercise.id}`) };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.tie - b.tie);
  // Mix formats: at most one of each type.
  const picked: Exercise[] = [];
  const types = new Set<string>();
  for (const entry of scored) {
    if (picked.length >= RECALL_COUNT) break;
    if (types.has(entry.exercise.type)) continue;
    types.add(entry.exercise.type);
    picked.push(entry.exercise);
  }
  return picked;
}

// ---- Key-idea quick recall (wave 16) ----

/** Up to this many of the RECALL_COUNT Quick recall slots go to key ideas taught earlier. */
export const KEY_IDEA_RECALL = 2;
/** Formats quick enough for Quick recall (code only at difficulty 1-2). */
const KEY_RECALL_TYPES = new Set(['output', 'fill', 'parsons', 'spot', 'match', 'quiz', 'steps', 'code']);
const STATUS_RANK: Record<string, number> = { shaky: 0, taught: 1, retrieved: 2, mastered: 3 };

let lessonIndex: { courses: unknown; order: Map<string, number> } | null = null;
/** lessonKey -> position of the lesson inside its course (labs included). */
function lessonOrder(): Map<string, number> {
  const courses = getCourses();
  if (lessonIndex?.courses === courses) return lessonIndex.order;
  const order = new Map<string, number>();
  for (const course of courses) {
    let i = 0;
    for (const mod of course.modules) for (const lesson of mod.lessons) order.set(`${course.id}/${mod.id}/${lesson.id}`, i++);
  }
  lessonIndex = { courses, order };
  return order;
}

export interface RecallItem { exercise: Exercise; recallOf?: { id: string; title: string } }

let completion: { key: string; done: Map<string, boolean> } | null = null;
/** lessonKey -> complete, shared until `progress` or `tested_out` is written; only for the shared progress map. */
function completionMemo(rows: Map<string, ProgressRow>): Map<string, boolean> {
  if (rows !== progressMap()) return new Map();
  const key = writeGeneration(['progress', 'tested_out']);
  if (completion?.key !== key) completion = { key, done: new Map() };
  return completion.done;
}

/**
 * Key-idea retrieval for one teaching lesson: up to KEY_IDEA_RECALL items, each a carrier of a key idea that was
 * taught EARLIER than this lesson (by the chosen or main path's course order, then catalog order, then lesson order)
 * and belongs to this course's track or to a track whose teaching course comes earlier on the path. Carriers come
 * from lessons the learner has completed (never this lesson), are not self-assessed, and are quick (code d1-2).
 * Ideas rank shaky > taught > retrieved > mastered; carriers rank not yet solved, then least recently passed; the two
 * items use different formats when possible. Deterministic for a given learner state and local day.
 */
export function keyIdeaRecall(courseId: string, moduleId: string, lesson: Lesson, now = new Date(), progress?: Map<string, ProgressRow>, getEvidence?: () => Evidence): RecallItem[] {
  const course = getCourse(courseId);
  if (!course || moduleId === LAB_MODULE_ID) return [];
  const rows = progress ?? progressMap();
  if (!rows.size) return [];
  const here = `${courseId}/${moduleId}/${lesson.id}`;
  const order = lessonOrder();
  const steps = pathById(getChosenPath() ?? MAIN_PATH_ID)?.steps ?? [];
  const position = new Map(steps.map((step, i) => [step.courseId, i]));
  const courseOrder = (id: string) => getCourse(id)?.order ?? Infinity;
  const earlierCourse = (a: string, b: string) => {
    const pa = position.get(a), pb = position.get(b);
    return pa !== undefined && pb !== undefined ? pa < pb : courseOrder(a) < courseOrder(b);
  };
  const earlier = (key: string) => {
    const c = key.split('/')[0];
    return c === courseId ? (order.get(key) ?? Infinity) < (order.get(here) ?? -1) : earlierCourse(c, courseId);
  };
  const track = trackFor(course);
  const tested = testedOutLessons();
  // Lesson completion depends only on progress and tested-out rows: with the shared progress map it is memoized across
  // requests until either table is written (wave 17); a caller's own progress map gets a per-call cache.
  const completeCache = completionMemo(rows);
  const complete = (key: string) => {
    let done = completeCache.get(key);
    if (done === undefined) {
      const [c, m, l] = key.split('/');
      const found = getLesson(c, m, l);
      done = Boolean(found) && lessonStateFor(c, m, l, found!.lesson.exercises, rows, tested.has(key)).complete;
      completeCache.set(key, done);
    }
    return done;
  };
  // One entry per idea id; this course's track entry wins.
  const entries = new Map<string, { idea: KeyIdea; track: string }>();
  for (const entry of allIdeaEntries()) {
    const home = entry.idea.taughtIn.split('/')[0];
    const own = entry.track === track;
    if (!(own || (home !== courseId && earlierCourse(home, courseId))) || !earlier(entry.idea.taughtIn)) continue;
    if (!entries.has(entry.idea.id) || own) entries.set(entry.idea.id, entry);
  }
  if (!entries.size) return [];
  const carriers = ideaCarriers();
  const candidates: { idea: KeyIdea; track: string; pool: Exercise[] }[] = [];
  for (const entry of entries.values()) {
    const pool: Exercise[] = [];
    for (const [id, carrier] of carriers.get(entry.idea.id) ?? []) {
      if (carrier.lessonKey === here || !KEY_RECALL_TYPES.has(carrier.type) || !complete(carrier.lessonKey)) continue;
      const ex = getExercise(id);
      if (!ex || isRetired(id) || (ex.type === 'code' && ex.difficulty > 2)) continue;
      pool.push(ex);
    }
    if (pool.length) candidates.push({ ...entry, pool });
  }
  if (!candidates.length) return [];
  const evidence = getEvidence ? getEvidence() : loadEvidence(now, rows);
  const day = localDay(now);
  const lastPass = new Map<string, string>();
  for (const event of evidence.events) if (event.pass) lastPass.set(event.exerciseId, event.at);
  // Statuses are computed lazily: ideas with a recent miss (possible "shaky") first, then the rest in seeded order,
  // stopping once enough shaky-or-taught ideas are found (the full ranking would cost one status per candidate).
  const tie = (c: { idea: KeyIdea }) => hash(`${here}:${day}:${c.idea.id}`);
  const since = new Date(now.getTime() - 14 * 86400000).toISOString();
  const missed = new Set(evidence.events.filter((e) => e.at >= since && (!e.pass || e.assisted || e.retried)).map((e) => e.exerciseId));
  const suspectMemo = new Map<string, boolean>();
  const suspect = (c: { idea: KeyIdea }) => {
    let value = suspectMemo.get(c.idea.id);
    if (value === undefined) suspectMemo.set(c.idea.id, value = evidence.reviews.has(c.idea.id) || [...(carriers.get(c.idea.id)?.keys() ?? [])].some((id) => missed.has(id)));
    return value;
  };
  const queue = [...candidates].sort((a, b) => Number(suspect(b)) - Number(suspect(a)) || tie(a) - tie(b));
  const scored: (typeof candidates[number] & { status: string })[] = [];
  for (const c of queue) {
    scored.push({ ...c, status: statusFor(c.idea, c.track, evidence).status });
    if (scored.filter((s) => STATUS_RANK[s.status] <= 1).length >= KEY_IDEA_RECALL && !queue.slice(scored.length).some(suspect)) break;
  }
  const ranked = scored.sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || tie(a) - tie(b));
  const picked: RecallItem[] = [];
  const types = new Set<string>();
  for (const candidate of ranked) {
    if (picked.length >= KEY_IDEA_RECALL) break;
    const key = new Map(candidate.pool.map((ex) => [ex.id, { solved: Number(rows.get(ex.id)?.status === 'solved'), last: lastPass.get(ex.id) ?? '', tie: hash(`${here}:${day}:${ex.id}`) }]));
    const pool = [...candidate.pool].sort((a, b) => {
      const ka = key.get(a.id)!, kb = key.get(b.id)!;
      return ka.solved - kb.solved || Number(types.has(a.type)) - Number(types.has(b.type)) || (ka.last < kb.last ? -1 : ka.last > kb.last ? 1 : 0) || ka.tie - kb.tie;
    });
    const choice = pool.find((ex) => !picked.some((p) => p.exercise.id === ex.id));
    if (!choice) continue;
    types.add(choice.type);
    picked.push({ exercise: choice, recallOf: { id: candidate.idea.id, title: candidate.idea.title } });
  }
  return picked;
}

/** The lesson's Quick recall: key-idea retrieval first, then the same-course Practice Lab pick to fill RECALL_COUNT. */
export function lessonRecall(courseId: string, moduleId: string, lesson: Lesson, now = new Date(), progress?: Map<string, ProgressRow>, getEvidence?: () => Evidence): RecallItem[] {
  const keyItems = keyIdeaRecall(courseId, moduleId, lesson, now, progress, getEvidence);
  const lab = quickRecall(courseId, moduleId, lesson, { everyCourse: true }).filter((ex) => !keyItems.some((item) => item.exercise.id === ex.id));
  return [...keyItems, ...lab.slice(0, Math.max(0, RECALL_COUNT - keyItems.length)).map((exercise) => ({ exercise }))];
}

/**
 * Pre-test probes for a lesson the learner has not started (no attempt on any of its exercises). With
 * `duringPretest`, work done in the pre-test itself does not count as starting the lesson: that is how a grade
 * request is checked against the probes the lesson page served (B-2, see isPretestProbe).
 */
export function pretestFor(lesson: Lesson, options: { duringPretest?: boolean } = {}): Exercise[] {
  const progress = progressMap();
  const pretestOnly = options.duringPretest ? pretestOnlyIds(lesson, progress) : new Set<string>();
  if (lesson.exercises.some((exercise) => progress.has(exercise.id) && !pretestOnly.has(exercise.id))) return [];
  return pretestProbes(lesson.exercises);
}

/** Exercises of a lesson whose whole recorded history is pre-test submissions (no hint, reveal or other attempt). */
function pretestOnlyIds(lesson: Lesson, progress: Map<string, { attempts: number; hints_used: number; revealed: number }>): Set<string> {
  const rows = db.prepare(`SELECT exercise_id, COUNT(*) AS n, SUM(CASE WHEN COALESCE(context, '') = 'pretest' THEN 0 ELSE 1 END) AS other
    FROM submissions WHERE exercise_id IN (SELECT value FROM json_each(?)) GROUP BY exercise_id`).all(JSON.stringify(lesson.exercises.map((exercise) => exercise.id))) as { exercise_id: string; n: number; other: number }[];
  return new Set(rows.filter((row) => {
    const p = progress.get(row.exercise_id);
    return row.other === 0 && !!p && !p.hints_used && !p.revealed && p.attempts === row.n;
  }).map((row) => row.exercise_id));
}

/**
 * B-2: a submission runs as a pre-test only when the exercise is one of the pre-test probes the lesson page
 * serves for a lesson not started yet (pre-test answers aside), and only for its first submission.
 */
export function isPretestProbe(exerciseId: string): boolean {
  const place = placementIndex().get(exerciseId);
  const lesson = place?.course.modules.find((mod) => mod.id === place.moduleId)?.lessons.find((l) => l.id === place.lessonId);
  if (!lesson) return false;
  // A skipped pre-test is not served any more (wave 17: the dismissal lives on the server), so it cannot be claimed.
  if (getDismissals().pretest.includes(place!.lessonKey)) return false;
  if (db.prepare('SELECT 1 AS one FROM submissions WHERE exercise_id = ? LIMIT 1').get(exerciseId)) return false;
  return pretestFor(lesson, { duringPretest: true }).some((exercise) => exercise.id === exerciseId);
}

