// Section checkpoints (wave 16): a cumulative, one-shot check per track over the key ideas taught so far.
// Start draws a fixed item set (stored server-side), the PracticeSession runner plays it first-try only, and finish
// reads the learner's own submissions on exactly those items, so the result never depends on what the client says.
import { getExercise, getLesson, toPublic } from './content.ts';
import { db, getState, setState, deleteState, localDay } from './db.ts';
import { courseStates, isRetired, placementIndex } from './completion.ts';
import { scheduleKeyIdeaReview } from './learning.ts';
import { ideaCarriers, loadEvidence, statusFor, type Evidence } from './key-ideas.ts';
import { GENERATIVE_TYPES, CLOSED_TYPES, KEY_IDEAS, ideasForTrack, taughtCourse, type KeyIdea } from '../shared/key-ideas.ts';
import { TRACKS, trackFor } from '../shared/tracks.ts';
import type { CheckpointResult, CheckpointResultIdea, CheckpointSummary, Exercise, PracticeItem, PracticeSet } from '../shared/types.ts';

export const CHECKPOINT_MIN_IDEAS = 4;
export const CHECKPOINT_MIN_ITEMS = 8;
export const CHECKPOINT_MAX_ITEMS = 12;
/** Items passed this recently are avoided when the idea has alternatives. */
export const CHECKPOINT_FRESH_DAYS = 14;
const ITEM_TYPES = new Set<Exercise['type']>(['code', 'output', 'fill', 'parsons', 'quiz', 'spot', 'match', 'steps']);
const STATUS_RANK: Record<string, number> = { shaky: 0, taught: 1, retrieved: 2, mastered: 3, 'not-started': 4 };
const DAY = 86400000;
const activeKey = (track: string) => `checkpoint:active:${track}`;
const REC_KEY = 'checkpoint:recommendation';

db.exec(`CREATE TABLE IF NOT EXISTS checkpoints (
  id INTEGER PRIMARY KEY AUTOINCREMENT, track TEXT NOT NULL, started_at TEXT NOT NULL, taken_at TEXT NOT NULL, attempt INTEGER NOT NULL,
  items_json TEXT NOT NULL, ideas_json TEXT NOT NULL, passed INTEGER NOT NULL, total INTEGER NOT NULL, score REAL NOT NULL
)`);

interface ActiveCheckpoint { track: string; attempt: number; startedAt: string; items: { exerciseId: string; ideaId: string }[] }
interface CheckpointRow { id: number; track: string; started_at: string; taken_at: string; attempt: number; items_json: string; ideas_json: string; passed: number; total: number; score: number }

const hash = (value: string) => { let h = 0; for (const char of value) h = (h * 31 + char.charCodeAt(0)) | 0; return Math.abs(h); };
const rows = (track: string) => db.prepare('SELECT * FROM checkpoints WHERE track = ? ORDER BY id').all(track) as unknown as CheckpointRow[];

/** Courses the learner has any progress in. */
function startedCourses(evidence: Evidence): Set<string> {
  const started = new Set<string>();
  for (const id of evidence.progress.keys()) { const place = placementIndex().get(id); if (place) started.add(place.courseId); }
  for (const row of evidence.tested.values()) started.add(row.course_id);
  return started;
}

/** Ideas of a track the learner has been taught: their taughtIn lesson is complete, or its course is started. */
export function taughtIdeas(track: string, evidence: Evidence): { idea: KeyIdea; status: string }[] {
  const started = startedCourses(evidence);
  return ideasForTrack(track).map((idea) => ({ idea, status: statusFor(idea, track, evidence).status }))
    .filter(({ idea, status }) => status !== 'not-started' || started.has(taughtCourse(idea)));
}

/** Eligible checkpoint items for one idea: quick, gradable carriers in courses the learner has started. */
function itemPool(idea: KeyIdea, evidence: Evidence, started: Set<string>): Exercise[] {
  const out: Exercise[] = [];
  for (const [id, carrier] of ideaCarriers().get(idea.id) ?? []) {
    if (!started.has(carrier.courseId) || !ITEM_TYPES.has(carrier.type) || isRetired(id)) continue;
    const ex = getExercise(id);
    if (!ex || (ex.type === 'code' && ex.difficulty > 2)) continue;
    out.push(ex);
  }
  return out;
}

/**
 * The fixed item set for attempt `attempt` (seeded by it): 8-12 items over the taught ideas, shakiest first, at most two
 * per idea. Each idea leads with a generative item (code d1-2, output, fill, parsons) when it has one; an idea with
 * only click formats gets two of them (never a lone quiz); click formats stay at or under a third of the set.
 * Items passed in the last 14 days are used only when the idea has nothing else.
 */
export function selectCheckpointItems(track: string, attempt: number, evidence: Evidence): { exercise: Exercise; idea: KeyIdea }[] {
  const started = startedCourses(evidence);
  const recentPass = new Set(evidence.events.filter((e) => e.pass && evidence.now.getTime() - Date.parse(e.at) < CHECKPOINT_FRESH_DAYS * DAY).map((e) => e.exerciseId));
  const seed = (id: string) => hash(`${track}:${attempt}:${id}`);
  const ideas = taughtIdeas(track, evidence).map(({ idea, status }) => {
    const pool = itemPool(idea, evidence, started);
    const fresh = pool.filter((ex) => !recentPass.has(ex.id));
    const use = (list: Exercise[]) => [...list].sort((a, b) => seed(a.id) - seed(b.id));
    return { idea, status, gen: use((fresh.some((ex) => GENERATIVE_TYPES.has(ex.type)) ? fresh : pool).filter((ex) => GENERATIVE_TYPES.has(ex.type))),
      closed: use((fresh.some((ex) => CLOSED_TYPES.has(ex.type)) ? fresh : pool).filter((ex) => CLOSED_TYPES.has(ex.type))) };
  }).filter((entry) => entry.gen.length || entry.closed.length >= 2)
    .sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || seed(a.idea.id) - seed(b.idea.id));
  if (ideas.length < CHECKPOINT_MIN_IDEAS) return [];
  const target = Math.max(CHECKPOINT_MIN_ITEMS, Math.min(CHECKPOINT_MAX_ITEMS, ideas.length * 2));
  const closedBudget = Math.floor(target / 3);
  const picked: { exercise: Exercise; idea: KeyIdea }[] = [];
  let closedUsed = 0;
  const take = (entry: typeof ideas[number], ex: Exercise) => { picked.push({ exercise: ex, idea: entry.idea }); if (CLOSED_TYPES.has(ex.type)) closedUsed++; };
  // Round 1: one lead item per idea (generative), or a pair of click items for an idea without generative carriers.
  for (const entry of ideas) {
    if (picked.length >= target) break;
    if (entry.gen.length) take(entry, entry.gen.shift()!);
    else if (closedUsed + 2 <= closedBudget && picked.length + 2 <= target) { take(entry, entry.closed.shift()!); take(entry, entry.closed.shift()!); }
  }
  // Round 2: a second item per idea (a click item within budget, else another generative one).
  for (const entry of ideas) {
    if (picked.length >= target) break;
    if (picked.filter((p) => p.idea.id === entry.idea.id).length !== 1) continue;
    if (entry.closed.length && closedUsed < closedBudget) take(entry, entry.closed.shift()!);
    else if (entry.gen.length) take(entry, entry.gen.shift()!);
  }
  return picked.length >= CHECKPOINT_MIN_ITEMS || picked.length >= ideas.length ? picked : [];
}

function toItem(exercise: Exercise, idea: KeyIdea, evidence: Evidence): PracticeItem {
  const place = placementIndex().get(exercise.id)!;
  const row = evidence.progress.get(exercise.id);
  return {
    exercise: { ...toPublic(exercise), status: (row?.status ?? 'new') as PracticeItem['exercise']['status'], mastery: row?.mastery ?? null },
    url: `/lesson/${encodeURIComponent(place.courseId)}/${encodeURIComponent(place.moduleId)}/${encodeURIComponent(place.lessonId)}?exercise=${encodeURIComponent(exercise.id)}`,
    courseTitle: place.courseTitle, lessonTitle: place.lessonTitle, reason: 'checkpoint', ideaId: idea.id, ideaTitle: idea.title,
  };
}

const trackTitle = (track: string) => TRACKS.find((t) => t.id === track)?.title ?? track;

export function checkpointSummaries(now = new Date(), evidence = loadEvidence(now)): CheckpointSummary[] {
  const states = courseStates(evidence.progress, evidence.tested);
  return TRACKS.filter((t) => KEY_IDEAS[t.id]?.length).map((t) => {
    const history = rows(t.id);
    const last = history[history.length - 1];
    const taught = taughtIdeas(t.id, evidence);
    const available = taught.length >= CHECKPOINT_MIN_IDEAS;
    const completedSince = states.some((s) => trackFor(s.course) === t.id && s.complete && (!last || (s.lastSolvedAt ?? '') > last.taken_at));
    return {
      track: t.id, title: t.title, available, ideasTaught: taught.length, ideasTotal: ideasForTrack(t.id).length, attempts: history.length,
      last: last ? { takenAt: last.taken_at, score: last.score, passed: last.passed, total: last.total } : null,
      recommended: available && (!last || completedSince),
    };
  });
}

/** Today's checkpoint suggestion: at most one per local day, none on a day a checkpoint was already taken. */
export function checkpointRecommendation(now = new Date(), evidence = loadEvidence(now)): CheckpointSummary | null {
  const today = localDay(now);
  const takenToday = (db.prepare('SELECT taken_at FROM checkpoints ORDER BY id DESC LIMIT 20').all() as { taken_at: string }[]).some((row) => localDay(row.taken_at) === today);
  if (takenToday) return null;
  const summaries = checkpointSummaries(now, evidence);
  const stored = getState<{ day: string; track: string | null }>(REC_KEY);
  if (stored?.day === today) return summaries.find((s) => s.track === stored.track && s.recommended) ?? null;
  const pick = summaries.filter((s) => s.recommended).sort((a, b) => b.ideasTaught - a.ideasTaught)[0] ?? null;
  setState(REC_KEY, { day: today, track: pick?.track ?? null });
  return pick;
}

export function startCheckpoint(track: string, now = new Date()): (PracticeSet & { track: string; attempt: number }) | { error: string; status: number } {
  if (!KEY_IDEAS[track]?.length) return { error: 'unknown track', status: 404 };
  const evidence = loadEvidence(now);
  const attempt = rows(track).length + 1;
  const picked = selectCheckpointItems(track, attempt, evidence);
  if (!picked.length) return { error: `A checkpoint needs at least ${CHECKPOINT_MIN_IDEAS} key ideas you have been taught in this section.`, status: 409 };
  const active: ActiveCheckpoint = { track, attempt, startedAt: now.toISOString(), items: picked.map(({ exercise, idea }) => ({ exerciseId: exercise.id, ideaId: idea.id })) };
  setState(activeKey(track), active);
  return { track, attempt, items: picked.map(({ exercise, idea }) => toItem(exercise, idea, evidence)), available: picked.length };
}

const ACTIVE_CHECKPOINT_HOURS = 6;

/** The checkpoint item set a grade request belongs to, if any (server-authoritative context; see activeProbeContext). */
export function activeCheckpointFor(exerciseId: string, now = new Date()): ActiveCheckpoint | null {
  for (const t of TRACKS) {
    const active = getState<ActiveCheckpoint>(activeKey(t.id));
    // An abandoned checkpoint stops masking its items after ACTIVE_CHECKPOINT_HOURS; finishing it later still scores what was answered.
    if (active && now.getTime() - Date.parse(active.startedAt) > ACTIVE_CHECKPOINT_HOURS * 3600_000) continue;
    if (active?.items.some((item) => item.exerciseId === exerciseId)) return active;
  }
  return null;
}

/**
 * Hook for the grade endpoints: 'checkpoint' when this exercise is an item of a started, unfinished checkpoint and has
 * no submission since it started (first try only), else undefined. A client-supplied context is never trusted.
 */
export function activeProbeContext(exerciseId: string, now = new Date()): 'checkpoint' | undefined {
  const active = activeCheckpointFor(exerciseId, now);
  if (!active) return undefined;
  const answered = db.prepare('SELECT 1 FROM submissions WHERE exercise_id = ? AND submitted_at >= ? LIMIT 1').get(exerciseId, active.startedAt);
  return answered ? undefined : 'checkpoint';
}

/**
 * Hook for the grade endpoints: under the checkpoint context nothing about correctness leaves the server until the
 * checkpoint is finished (the result screen shows everything). `pass` stays so the runner can advance, but is reported
 * as true; per-test results, expected values, explanations and solutions are dropped.
 */
export function maskCheckpointResult<T extends { pass: boolean }>(context: string | undefined, result: T): T | { pass: true; masked: true; results: []; xpAwarded: 0 } {
  return context === 'checkpoint' ? { pass: true, masked: true, results: [], xpAwarded: 0 } : result;
}

export function finishCheckpoint(track: string, now = new Date()): CheckpointResult | { error: string; status: number } {
  const active = getState<ActiveCheckpoint>(activeKey(track));
  if (!active) return { error: 'No checkpoint in progress for this track.', status: 404 };
  const evidence = loadEvidence(now);
  const items: CheckpointResult['items'] = [];
  for (const item of active.items) {
    const first = db.prepare('SELECT id, pass, assisted, context FROM submissions WHERE exercise_id = ? AND submitted_at >= ? ORDER BY id LIMIT 1').get(item.exerciseId, active.startedAt) as { id: number; pass: number; assisted: number; context: string | null } | undefined;
    // The first answer after the start is the checkpoint answer: stamp its context so it counts as checkpoint evidence.
    if (first && !first.context) db.prepare("UPDATE submissions SET context = 'checkpoint' WHERE id = ?").run(first.id);
    const ex = getExercise(item.exerciseId);
    const place = placementIndex().get(item.exerciseId);
    items.push({ exerciseId: item.exerciseId, title: ex?.title ?? item.exerciseId, ideaId: item.ideaId,
      outcome: !first ? 'skipped' : first.pass && !first.assisted ? 'passed' : 'missed',
      url: place ? `/lesson/${encodeURIComponent(place.courseId)}/${encodeURIComponent(place.moduleId)}/${encodeURIComponent(place.lessonId)}?exercise=${encodeURIComponent(item.exerciseId)}` : '' });
  }
  const ideas: CheckpointResultIdea[] = [];
  for (const idea of ideasForTrack(track)) {
    const own = items.filter((item) => item.ideaId === idea.id);
    if (!own.length) continue;
    const passed = own.filter((item) => item.outcome === 'passed').length;
    const outcome = own.some((item) => item.outcome === 'missed') ? 'missed' : passed ? 'passed' : 'skipped';
    const entry: CheckpointResultIdea = { id: idea.id, title: idea.title, outcome, items: own.length, passed };
    if (outcome === 'missed') {
      const source = getExercise(own.find((item) => item.outcome === 'missed')!.exerciseId);
      if (source) scheduleKeyIdeaReview(idea.id, source, now);
    }
    // Passed everything on an idea whose lesson the learner has not started: offer that course's skill check (no auto test-out).
    if (outcome === 'passed' && passed === own.length) {
      const [courseId, moduleId, lessonId] = idea.taughtIn.split('/');
      const found = getLesson(courseId, moduleId, lessonId);
      const notStarted = found && !found.lesson.exercises.some((ex) => evidence.progress.has(ex.id)) && !evidence.tested.has(idea.taughtIn);
      if (notStarted) entry.skillCheckUrl = `/practice?mode=check&course=${encodeURIComponent(courseId)}`;
    }
    ideas.push(entry);
  }
  const passed = items.filter((item) => item.outcome === 'passed').length;
  const score = items.length ? Math.round((passed / items.length) * 100) / 100 : 0;
  db.prepare('INSERT INTO checkpoints (track, started_at, taken_at, attempt, items_json, ideas_json, passed, total, score) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(track, active.startedAt, now.toISOString(), active.attempt, JSON.stringify(items.map(({ exerciseId, ideaId, outcome }) => ({ exerciseId, ideaId, outcome }))),
      JSON.stringify(ideas.map(({ id, outcome, items: n, passed: p }) => ({ id, outcome, items: n, passed: p }))), passed, items.length, score);
  deleteState(activeKey(track));
  return { track, title: trackTitle(track), takenAt: now.toISOString(), score, passed, total: items.length, ideas, items };
}
