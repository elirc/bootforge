import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ExerciseState, GradeResult, LessonLocation, Mastery, ProjectEvidence, Submission } from '../shared/types.ts';

// Load this recent Node built-in directly; older Vite versions do not recognize
// node:sqlite in their built-in module list when running the backend tests.
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');

// The default lives next to the code, NOT under the current working directory: starting the
// server from another folder used to silently create a second, empty progress.db there.
const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA_DIR = process.env.BOOTFORGE_DATA ? path.resolve(process.env.BOOTFORGE_DATA) : path.join(PROJECT_ROOT, 'data');
export const DB_PATH = path.join(DATA_DIR, 'progress.db');
fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

/** Baseline schema version. Bump it (and add a guarded migration) when a change is not purely additive. */
export const SCHEMA_VERSION = 1;

db.exec(`
  PRAGMA busy_timeout = 5000;
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS progress (
    exercise_id TEXT PRIMARY KEY,
    status TEXT NOT NULL DEFAULT 'attempted', -- attempted | solved | revealed
    attempts INTEGER NOT NULL DEFAULT 0,
    solved_at TEXT
  );
  CREATE TABLE IF NOT EXISTS xp_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts TEXT NOT NULL,
    exercise_id TEXT NOT NULL,
    xp INTEGER NOT NULL
  );
`);

// Additive migration: keep existing progress and XP, without claiming old solves
// were independent when the previous application did not record assistance.
const columns = new Set((db.prepare('PRAGMA table_info(progress)').all() as { name: string }[]).map((column) => column.name));
if (!columns.has('mastery')) {
  db.exec("ALTER TABLE progress ADD COLUMN mastery TEXT; UPDATE progress SET mastery = 'legacy' WHERE status = 'solved';");
}
if (!columns.has('hints_used')) db.exec('ALTER TABLE progress ADD COLUMN hints_used INTEGER NOT NULL DEFAULT 0;');
if (!columns.has('revealed')) db.exec("ALTER TABLE progress ADD COLUMN revealed INTEGER NOT NULL DEFAULT 0; UPDATE progress SET revealed = 1 WHERE status = 'revealed';");
db.exec(`
  CREATE TABLE IF NOT EXISTS submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    exercise_id TEXT NOT NULL,
    submitted_at TEXT NOT NULL,
    answer TEXT NOT NULL,
    pass INTEGER NOT NULL,
    assisted INTEGER NOT NULL,
    result_json TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS submissions_exercise ON submissions(exercise_id, id DESC);
  CREATE TABLE IF NOT EXISTS learning_state (key TEXT PRIMARY KEY, value_json TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS bookmarks (lesson_key TEXT PRIMARY KEY, location_json TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS project_evidence (
    id INTEGER PRIMARY KEY AUTOINCREMENT, skill_id TEXT NOT NULL, title TEXT NOT NULL,
    artifact TEXT NOT NULL, note TEXT NOT NULL, created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS reviews (
    skill_id TEXT PRIMARY KEY, source_exercise_id TEXT NOT NULL, exercise_id TEXT NOT NULL,
    due_at TEXT NOT NULL, reason TEXT NOT NULL, interval_days INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE IF NOT EXISTS review_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT, skill_id TEXT NOT NULL, exercise_id TEXT NOT NULL, cleared_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS notes (
    lesson_key TEXT PRIMARY KEY, course_id TEXT NOT NULL, module_id TEXT NOT NULL, lesson_id TEXT NOT NULL,
    body TEXT NOT NULL, updated_at TEXT NOT NULL
  );
`);
const submissionColumns = new Set((db.prepare('PRAGMA table_info(submissions)').all() as { name: string }[]).map((column) => column.name));
if (!submissionColumns.has('miss_reason')) db.exec('ALTER TABLE submissions ADD COLUMN miss_reason TEXT;');
// 'check' (skill check probe) or 'pretest' (try-first before reading); null for ordinary work.
if (!submissionColumns.has('context')) db.exec('ALTER TABLE submissions ADD COLUMN context TEXT;');
// Scheduler state per review unit (all additive, with defaults, so older exports still import):
// kind 'reread' = leech: re-read the lesson, then pass one probe; long_clears = clears at an interval of 60+ days;
// miss_streak/last_miss_day = consecutive missed days on the unit's review task; opened_at = when a reread lesson was opened.
const reviewColumns = new Set((db.prepare('PRAGMA table_info(reviews)').all() as { name: string }[]).map((column) => column.name));
if (!reviewColumns.has('kind')) db.exec("ALTER TABLE reviews ADD COLUMN kind TEXT NOT NULL DEFAULT 'exercise';");
if (!reviewColumns.has('long_clears')) db.exec('ALTER TABLE reviews ADD COLUMN long_clears INTEGER NOT NULL DEFAULT 0;');
if (!reviewColumns.has('miss_streak')) db.exec('ALTER TABLE reviews ADD COLUMN miss_streak INTEGER NOT NULL DEFAULT 0;');
if (!reviewColumns.has('last_miss_day')) db.exec('ALTER TABLE reviews ADD COLUMN last_miss_day TEXT;');
if (!reviewColumns.has('opened_at')) db.exec('ALTER TABLE reviews ADD COLUMN opened_at TEXT;');
db.exec(`
  CREATE TABLE IF NOT EXISTS retired_units (skill_id TEXT PRIMARY KEY, retired_at TEXT NOT NULL, long_clears INTEGER NOT NULL DEFAULT 2);
  CREATE TABLE IF NOT EXISTS tested_out (
    lesson_key TEXT PRIMARY KEY, course_id TEXT NOT NULL, module_id TEXT NOT NULL, lesson_id TEXT NOT NULL, tested_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS practice_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT, started_at TEXT NOT NULL, mode TEXT NOT NULL, timed INTEGER NOT NULL DEFAULT 0,
    limit_seconds INTEGER, items_json TEXT NOT NULL
  );
`);
// Databases created before versioning report 0; everything above is idempotent, so they are at the baseline now.
if ((db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version < SCHEMA_VERSION) db.exec(`PRAGMA user_version = ${SCHEMA_VERSION};`);

// ---- Write generations (wave 17): cache keys that no write can slip past ----
// A TEMP table (never part of the database file, exports or backups) counts row writes per table through TEMP
// triggers, so every INSERT, UPDATE or DELETE made through this connection (grading, scheduling, a checkpoint that
// relabels a submission's context, an import or a restore) bumps its table's counter. `PRAGMA data_version` changes
// whenever ANOTHER connection commits (a script editing the file while the server runs), which the triggers cannot see.
// Caches compare the whole key, so a stale read is impossible: any write to a listed table changes it.
export const GENERATION_TABLES = ['progress', 'submissions', 'reviews', 'tested_out', 'retired_units'] as const;
export type GenerationTable = typeof GENERATION_TABLES[number];
db.exec('CREATE TEMP TABLE IF NOT EXISTS write_generation (tbl TEXT PRIMARY KEY, n INTEGER NOT NULL)');
for (const table of GENERATION_TABLES) {
  db.prepare('INSERT OR IGNORE INTO temp.write_generation (tbl, n) VALUES (?, 0)').run(table);
  for (const op of ['INSERT', 'UPDATE', 'DELETE'])
    db.exec(`CREATE TEMP TRIGGER IF NOT EXISTS write_generation_${table}_${op.toLowerCase()} AFTER ${op} ON main.${table} BEGIN UPDATE write_generation SET n = n + 1 WHERE tbl = '${table}'; END;`);
}
const generationRows = db.prepare('SELECT tbl, n FROM temp.write_generation');
const dataVersion = db.prepare('PRAGMA main.data_version');
/** A key that changes whenever any of `tables` is written (by this connection or another one). */
export function writeGeneration(tables: readonly GenerationTable[]): string {
  const counts = new Map((generationRows.all() as { tbl: string; n: number }[]).map((row) => [row.tbl, row.n]));
  return `${(dataVersion.get() as { data_version: number }).data_version}|${tables.map((table) => counts.get(table) ?? 0).join(',')}`;
}

export function recordAttempt(exerciseId: string): void {
  db.prepare(
    `INSERT INTO progress (exercise_id, attempts) VALUES (?, 1)
     ON CONFLICT(exercise_id) DO UPDATE SET attempts = attempts + 1`
  ).run(exerciseId);
}

/**
 * Marks solved; returns xp awarded (0 if already solved/revealed).
 * B-3: mastery is set by the FIRST solve. Assisted (or legacy) work never becomes independent by being
 * resubmitted; only `promote` (an unassisted first-try pass that clears a due review of this exercise, see
 * saveSubmission) upgrades it. Independent mastery is never downgraded.
 */
export function recordSolve(exerciseId: string, xp: number, assisted = false, promote = false): number {
  const row = db
    .prepare(`SELECT status, mastery, revealed, hints_used FROM progress WHERE exercise_id = ?`)
    .get(exerciseId) as { status: string; mastery: Mastery; revealed: number; hints_used: number } | undefined;
  const now = new Date().toISOString();
  const unassisted = !(assisted || row?.revealed || row?.hints_used);
  const mastery = row?.mastery === 'independent' ? 'independent'
    : row?.status === 'solved' && row.mastery ? (promote && unassisted ? 'independent' : row.mastery)
    : unassisted ? 'independent' : 'assisted';
  db.prepare(
    `INSERT INTO progress (exercise_id, status, attempts, solved_at, mastery) VALUES (?, 'solved', 1, ?, ?)
     ON CONFLICT(exercise_id) DO UPDATE SET status = 'solved', solved_at = COALESCE(progress.solved_at, excluded.solved_at), mastery = excluded.mastery`
  ).run(exerciseId, now, mastery);
  if (row?.status === 'solved' || row?.revealed || row?.status === 'revealed') return 0;
  db.prepare(`INSERT INTO xp_events (ts, exercise_id, xp) VALUES (?, ?, ?)`).run(
    now,
    exerciseId,
    xp
  );
  return xp;
}

export function recordReveal(exerciseId: string): void {
  db.prepare(
    `INSERT INTO progress (exercise_id, status, attempts, revealed) VALUES (?, 'revealed', 0, 1)
     ON CONFLICT(exercise_id) DO UPDATE SET status = CASE WHEN progress.status = 'solved' THEN 'solved' ELSE 'revealed' END, revealed = 1`
  ).run(exerciseId);
}

export function recordHint(exerciseId: string, maxHints: number): void {
  db.prepare(`INSERT INTO progress (exercise_id, hints_used) VALUES (?, ?)
    ON CONFLICT(exercise_id) DO UPDATE SET hints_used = MIN(hints_used + 1, ?)`).run(exerciseId, Math.min(1, maxHints), maxHints);
}

export interface ProgressRow {
  exercise_id: string;
  status: string;
  attempts: number;
  solved_at: string | null;
  mastery: Mastery;
  hints_used: number;
  revealed: number;
}

let progressCache: { key: string; rows: ProgressRow[]; byId: Map<string, ProgressRow> } | null = null;
function progressSnapshot() {
  const key = writeGeneration(['progress']);
  if (progressCache?.key !== key) {
    const rows = db.prepare(`SELECT * FROM progress`).all() as unknown as ProgressRow[];
    progressCache = { key, rows, byId: new Map(rows.map((row) => [row.exercise_id, row])) };
  }
  return progressCache;
}
/** Every progress row (re-read only after a write to `progress`; callers get their own array and must not edit the rows). */
export function allProgress(): ProgressRow[] {
  return [...progressSnapshot().rows];
}
/** Progress rows by exercise id, shared read-only between callers until the next write to `progress`. */
export function progressMap(): Map<string, ProgressRow> {
  return progressSnapshot().byId;
}

export function exerciseState(exerciseId: string): ExerciseState {
  const row = db.prepare('SELECT * FROM progress WHERE exercise_id = ?').get(exerciseId) as unknown as ProgressRow | undefined;
  const submissions = db.prepare('SELECT * FROM submissions WHERE exercise_id = ? ORDER BY id DESC').all(exerciseId) as {
    id: number; submitted_at: string; answer: string; pass: number; assisted: number; result_json: string; miss_reason: string | null;
  }[];
  return {
    attempts: row?.attempts ?? 0,
    hintsUsed: row?.hints_used ?? 0, revealed: Boolean(row?.revealed), mastery: row?.mastery ?? null,
    submissions: submissions.map((submission): Submission => ({
      id: submission.id, submittedAt: submission.submitted_at, answer: submission.answer,
      pass: Boolean(submission.pass), assisted: Boolean(submission.assisted), result: JSON.parse(submission.result_json),
      ...(submission.miss_reason ? { missReason: submission.miss_reason as Submission['missReason'] } : {}),
    })),
  };
}

export interface SubmissionOptions {
  /**
   * Closed-answer formats (quiz, spot, match, steps, parsons, fill) can be solved by guessing from the
   * grader's own feedback. A first pass that comes after more than this many failed submissions is
   * recorded as assisted ("retried") and earns half XP. Omitted for code, output and self-assessed work.
   */
  retryLimit?: number;
  /** The learner saw an answer during this visit (an earlier passing answer restored, or the solution viewed). */
  assisted?: boolean;
  /**
   * A server-verified grade context ('check', 'pretest', or a later one such as 'checkpoint'; see
   * server/probes.ts resolveGradeContext). Never the client's claim alone. Wrong answers in every context,
   * the pre-test included, count toward the retry limit (B-2 / A7).
   */
  context?: string;
  /** Clock for the due-review promotion check (defaults to now). */
  now?: Date;
}

/** Contexts in which a pass is a probe (skill check, pre-test): it must never wash out earlier misses. */
const PROBE_CONTEXTS = new Set(['check', 'pretest']);

/**
 * B-3: true when this pass is the first submission on the exercise since a review targeting it fell due,
 * which is the only way assisted work can be promoted to independent (recordSolve `promote`).
 */
function clearsDueReviewFirstTry(exerciseId: string, now: Date): boolean {
  const due = db.prepare(`SELECT MIN(due_at) AS due FROM reviews WHERE exercise_id = ? AND due_at <= ? AND (COALESCE(kind, 'exercise') != 'reread' OR opened_at IS NOT NULL)`)
    .get(exerciseId, now.toISOString()) as { due: string | null };
  if (!due.due) return false;
  return !db.prepare('SELECT 1 AS one FROM submissions WHERE exercise_id = ? AND submitted_at >= ? LIMIT 1').get(exerciseId, due.due);
}

export function saveSubmission(exerciseId: string, answer: string, result: GradeResult, xp: number, options: SubmissionOptions = {}): GradeResult {
  db.exec('BEGIN IMMEDIATE');
  try {
    const progress = db.prepare('SELECT status, hints_used, revealed FROM progress WHERE exercise_id = ?').get(exerciseId) as { status: string; hints_used: number; revealed: number } | undefined;
    const firstSolve = progress?.status !== 'solved';
    // Every earlier miss counts, whatever context it was made in (a pre-test miss is no longer a free guess).
    const failedBefore = (db.prepare('SELECT COUNT(*) AS c FROM submissions WHERE exercise_id = ? AND pass = 0').get(exerciseId) as { c: number }).c;
    // A probe pass (skill check / pre-test) after any earlier miss is never independent with full XP.
    const probeAfterMiss = PROBE_CONTEXTS.has(options.context ?? '') && failedBefore > 0;
    const retried = Boolean(result.pass && firstSolve && ((options.retryLimit !== undefined && failedBefore > options.retryLimit) || probeAfterMiss));
    const assisted = Boolean(progress?.hints_used || progress?.revealed || result.selfAssessed || options.assisted || retried);
    const promote = Boolean(result.pass && !firstSolve && !assisted && clearsDueReviewFirstTry(exerciseId, options.now ?? new Date()));
    recordAttempt(exerciseId);
    const out = { ...result };
    if (retried) out.retried = true;
    out.xpAwarded = result.pass ? recordSolve(exerciseId, retried ? Math.floor(xp / 2) : xp, assisted, promote) : 0;
    out.mastery = (db.prepare('SELECT mastery FROM progress WHERE exercise_id = ?').get(exerciseId) as { mastery: Mastery }).mastery;
    const insert = db.prepare(`INSERT INTO submissions (exercise_id, submitted_at, answer, pass, assisted, result_json, context) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(exerciseId, new Date().toISOString(), answer, Number(result.pass), Number(assisted), JSON.stringify(out), options.context ?? null);
    out.submissionId = Number(insert.lastInsertRowid);
    db.prepare('UPDATE submissions SET result_json = ? WHERE id = ?').run(JSON.stringify(out), out.submissionId);
    db.exec('COMMIT');
    return out;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function saveResume(location: LessonLocation): void {
  db.prepare(`INSERT INTO learning_state (key, value_json) VALUES ('resume', ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`).run(JSON.stringify(location));
}

export function getResume(): LessonLocation | null {
  const row = db.prepare("SELECT value_json FROM learning_state WHERE key = 'resume'").get() as { value_json: string } | undefined;
  return row ? JSON.parse(row.value_json) : null;
}

function lessonKey(location: Pick<LessonLocation, 'courseId' | 'moduleId' | 'lessonId'>): string {
  return `${location.courseId}/${location.moduleId}/${location.lessonId}`;
}

export function setBookmark(location: LessonLocation, bookmarked: boolean): void {
  if (bookmarked) db.prepare('INSERT OR IGNORE INTO bookmarks (lesson_key, location_json, created_at) VALUES (?, ?, ?)').run(lessonKey(location), JSON.stringify(location), new Date().toISOString());
  else db.prepare('DELETE FROM bookmarks WHERE lesson_key = ?').run(lessonKey(location));
}

export function allBookmarks(): LessonLocation[] {
  return (db.prepare('SELECT location_json FROM bookmarks ORDER BY created_at DESC').all() as { location_json: string }[]).map((row) => JSON.parse(row.location_json));
}

export function isBookmarked(courseId: string, moduleId: string, lessonId: string): boolean {
  return Boolean(db.prepare('SELECT lesson_key FROM bookmarks WHERE lesson_key = ?').get(lessonKey({ courseId, moduleId, lessonId })));
}

export function addProjectEvidence(skillId: string, title: string, artifact: string, note: string): ProjectEvidence {
  const createdAt = new Date().toISOString();
  const result = db.prepare('INSERT INTO project_evidence (skill_id, title, artifact, note, created_at) VALUES (?, ?, ?, ?, ?)').run(skillId, title, artifact, note, createdAt);
  return { id: Number(result.lastInsertRowid), skillId, title, artifact, note, createdAt, selfReported: true };
}

export function allProjectEvidence(): ProjectEvidence[] {
  return (db.prepare('SELECT * FROM project_evidence ORDER BY id DESC').all() as { id: number; skill_id: string; title: string; artifact: string; note: string; created_at: string }[]).map((row) => ({
    id: row.id, skillId: row.skill_id, title: row.title, artifact: row.artifact, note: row.note, createdAt: row.created_at, selfReported: true,
  }));
}

export interface ReviewRow {
  skill_id: string;
  source_exercise_id: string;
  exercise_id: string;
  due_at: string;
  reason: string;
  interval_days: number;
  /** 'exercise' (default) or 'reread' (leech: re-read the lesson, then pass the probe in exercise_id). */
  kind?: 'exercise' | 'reread';
  /** Clears made at an interval of 60+ days; two retire the unit. */
  long_clears?: number;
  /** Consecutive days with a miss on this unit's review task (3 make it a leech). */
  miss_streak?: number;
  last_miss_day?: string | null;
  /** When the learner opened the lesson of a 'reread' review. */
  opened_at?: string | null;
}

export function allReviews(): ReviewRow[] {
  return db.prepare('SELECT * FROM reviews ORDER BY due_at').all() as unknown as ReviewRow[];
}

export function saveReview(review: ReviewRow): void {
  db.prepare(`INSERT INTO reviews (skill_id, source_exercise_id, exercise_id, due_at, reason, interval_days, kind, long_clears, miss_streak, last_miss_day, opened_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(skill_id) DO UPDATE SET source_exercise_id = excluded.source_exercise_id, exercise_id = excluded.exercise_id,
    due_at = excluded.due_at, reason = excluded.reason, interval_days = excluded.interval_days, kind = excluded.kind,
    long_clears = excluded.long_clears, miss_streak = excluded.miss_streak, last_miss_day = excluded.last_miss_day, opened_at = excluded.opened_at`)
    .run(review.skill_id, review.source_exercise_id, review.exercise_id, review.due_at, review.reason, review.interval_days,
      review.kind ?? 'exercise', review.long_clears ?? 0, review.miss_streak ?? 0, review.last_miss_day ?? null, review.opened_at ?? null);
}

// ---- Retired review units and tested-out lessons ----

export function retiredUnits(): Set<string> {
  return new Set((db.prepare('SELECT skill_id FROM retired_units').all() as { skill_id: string }[]).map((row) => row.skill_id));
}
export function retireUnit(skillId: string, now = new Date()): void {
  db.prepare('INSERT INTO retired_units (skill_id, retired_at) VALUES (?, ?) ON CONFLICT(skill_id) DO UPDATE SET retired_at = excluded.retired_at').run(skillId, now.toISOString());
}
export function resurrectUnit(skillId: string): boolean {
  return Number(db.prepare('DELETE FROM retired_units WHERE skill_id = ?').run(skillId).changes) > 0;
}

export interface TestedOutRow { lesson_key: string; course_id: string; module_id: string; lesson_id: string; tested_at: string }
export function testedOutLessons(): Map<string, TestedOutRow> {
  return new Map((db.prepare('SELECT * FROM tested_out').all() as unknown as TestedOutRow[]).map((row) => [row.lesson_key, row]));
}
export function markTestedOut(courseId: string, moduleId: string, lessonId: string, now = new Date()): boolean {
  const key = `${courseId}/${moduleId}/${lessonId}`;
  return Number(db.prepare('INSERT OR IGNORE INTO tested_out (lesson_key, course_id, module_id, lesson_id, tested_at) VALUES (?, ?, ?, ?, ?)')
    .run(key, courseId, moduleId, lessonId, now.toISOString()).changes) > 0;
}

// ---- Generic learner settings (learning_state rows) ----

export function getState<T>(key: string): T | undefined {
  const row = db.prepare('SELECT value_json FROM learning_state WHERE key = ?').get(key) as { value_json: string } | undefined;
  if (!row) return undefined;
  try { return JSON.parse(row.value_json) as T; } catch { return undefined; }
}
export function setState(key: string, value: unknown): void {
  db.prepare('INSERT INTO learning_state (key, value_json) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json').run(key, JSON.stringify(value));
}
export function deleteState(key: string): void {
  db.prepare('DELETE FROM learning_state WHERE key = ?').run(key);
}

// ---- Dismissed cards (wave 17, audit A13): stored here, so they are in exports, backups and restores ----
// placement: course ids whose placement-check offer on Today was finished or put off ("Not now");
// pretest: lesson keys whose "Try first" pre-test was skipped or finished. Lists only grow (newest kept).
export interface Dismissals { placement: string[]; pretest: string[] }
const DISMISSALS_KEY = 'dismissals';
export const DISMISSALS_MAX = 1000;
export function getDismissals(): Dismissals {
  const stored = getState<Partial<Dismissals>>(DISMISSALS_KEY);
  const list = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);
  return { placement: list(stored?.placement), pretest: list(stored?.pretest) };
}
/** Adds to the dismissal lists (callers validate the ids); never removes one. Returns the stored lists. */
export function addDismissals(add: Partial<Dismissals>): Dismissals {
  const current = getDismissals();
  const merge = (old: string[], extra: string[] = []) => [...new Set([...old, ...extra])].slice(-DISMISSALS_MAX);
  const next = { placement: merge(current.placement, add.placement), pretest: merge(current.pretest, add.pretest) };
  if (JSON.stringify(next) !== JSON.stringify(current)) setState(DISMISSALS_KEY, next);
  return next;
}

export function removeReview(skillId: string): void {
  db.prepare('DELETE FROM reviews WHERE skill_id = ?').run(skillId);
}

export function stats() {
  const totalXp =
    (db.prepare(`SELECT COALESCE(SUM(xp), 0) AS t FROM xp_events`).get() as { t: number }).t;
  const solved =
    (db.prepare(`SELECT COUNT(*) AS c FROM progress WHERE status = 'solved'`).get() as {
      c: number;
    }).c;
  // A streak day needs at least one verified pass; XP alone (for example from a self-assessed write-up) does not count.
  const { streak, bestStreak } = streaks(activityDays().filter((day) => day.solves > 0).map((day) => day.date));
  const level = Math.floor(Math.sqrt(totalXp / 50)) + 1;
  const nextLevelXp = 50 * level * level;
  return { totalXp, solved, streak, bestStreak, level, nextLevelXp, todayXp: todayXp(), dailyNew: getDailyNew() };
}

/** XP earned today (server-local calendar day). Only the last two UTC days can contain today's events. */
export function todayXp(now = new Date()): number {
  const since = new Date(now.getTime() - 2 * 86400000).toISOString();
  const today = localDay(now);
  const rows = db.prepare('SELECT ts, xp FROM xp_events WHERE ts >= ?').all(since) as { ts: string; xp: number }[];
  return rows.reduce((sum, row) => (localDay(row.ts) === today ? sum + row.xp : sum), 0);
}

/**
 * The daily goal is "clear today's queue": every due review plus this many NEW exercises.
 * (Until wave C it was an XP target; XP is still shown, as flavour.)
 */
export const DAILY_NEW_OPTIONS = [0, 3, 5, 10] as const;
export const DEFAULT_DAILY_NEW = 3;
/** The pre-wave-C XP goals, still accepted from old clients and mapped onto DAILY_NEW_OPTIONS. */
export const LEGACY_XP_GOALS = [0, 20, 50, 100, 200] as const;

/** Old XP goal -> new-exercise count: off stays "reviews only", small goals ask for 3, larger ones 5 or 10. */
export function newCountForXpGoal(goal: number): number {
  return goal <= 0 ? 0 : goal <= 20 ? 3 : goal <= 50 ? 5 : 10;
}

export function getDailyNew(): number {
  const stored = getState<number>('dailyNew');
  if (typeof stored === 'number' && (DAILY_NEW_OPTIONS as readonly number[]).includes(stored)) return stored;
  // One-time migration from the stored XP goal (only when the learner had actually picked one).
  const legacy = getState<number>('dailyGoal');
  if (typeof legacy === 'number' && (LEGACY_XP_GOALS as readonly number[]).includes(legacy)) {
    const migrated = newCountForXpGoal(legacy);
    setState('dailyNew', migrated);
    return migrated;
  }
  return DEFAULT_DAILY_NEW;
}

export function setDailyNew(count: number): void {
  setState('dailyNew', count);
}

// ---- Lesson notes ----

export interface NoteRow { courseId: string; moduleId: string; lessonId: string; body: string; updatedAt: string }
export const NOTE_MAX_CHARS = 20000;

const toNote = (row: { course_id: string; module_id: string; lesson_id: string; body: string; updated_at: string }): NoteRow =>
  ({ courseId: row.course_id, moduleId: row.module_id, lessonId: row.lesson_id, body: row.body, updatedAt: row.updated_at });

export function getNote(courseId: string, moduleId: string, lessonId: string): NoteRow | null {
  const row = db.prepare('SELECT * FROM notes WHERE lesson_key = ?').get(lessonKey({ courseId, moduleId, lessonId })) as Parameters<typeof toNote>[0] | undefined;
  return row ? toNote(row) : null;
}

/** Saves a note; an empty (whitespace-only) body deletes it. Returns the stored note or null. */
export function saveNote(courseId: string, moduleId: string, lessonId: string, body: string): NoteRow | null {
  const key = lessonKey({ courseId, moduleId, lessonId });
  if (!body.trim()) {
    db.prepare('DELETE FROM notes WHERE lesson_key = ?').run(key);
    return null;
  }
  const updatedAt = new Date().toISOString();
  db.prepare('INSERT INTO notes (lesson_key, course_id, module_id, lesson_id, body, updated_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(lesson_key) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at')
    .run(key, courseId, moduleId, lessonId, body, updatedAt);
  return { courseId, moduleId, lessonId, body, updatedAt };
}

export function allNotes(): NoteRow[] {
  return (db.prepare('SELECT * FROM notes ORDER BY updated_at DESC').all() as Parameters<typeof toNote>[0][]).map(toNote);
}

/** Calendar day in the server's local time zone (the learner's machine), as YYYY-MM-DD. */
export function localDay(value: string | Date): string {
  const d = typeof value === 'string' ? new Date(value) : value;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export interface ActivityDay { date: string; solves: number; xp: number; /** Distinct review tasks cleared that day. */ reviews?: number }

/**
 * Per-day activity, oldest first. A day counts when any exercise was passed (including
 * reviews and assisted completions) or XP was earned; XP-only rows cover data recorded
 * before submission history existed.
 */
export function activityDays(): ActivityDay[] {
  const solves = new Map<string, Set<string>>();
  const xp = new Map<string, number>();
  // Self-rated passes (flashcards, written rubrics) are practice, but they are not verified work,
  // so they neither count as solves nor keep a streak alive on their own.
  const passes = db.prepare(`SELECT exercise_id, submitted_at FROM submissions
    WHERE pass = 1 AND COALESCE(json_extract(result_json, '$.selfAssessed'), 0) = 0`).all() as { exercise_id: string; submitted_at: string }[];
  const events = db.prepare('SELECT exercise_id, ts, xp FROM xp_events').all() as { exercise_id: string; ts: string; xp: number }[];
  // XP rows stand in for solves only for work recorded before submission history existed.
  const withHistory = new Set((db.prepare('SELECT DISTINCT exercise_id FROM submissions').all() as { exercise_id: string }[]).map((row) => row.exercise_id));
  const touch = (day: string, exerciseId: string) => {
    if (!solves.has(day)) solves.set(day, new Set());
    solves.get(day)!.add(exerciseId);
  };
  for (const row of passes) touch(localDay(row.submitted_at), row.exercise_id);
  for (const row of events) {
    const day = localDay(row.ts);
    if (!withHistory.has(row.exercise_id)) touch(day, row.exercise_id);
    else if (!solves.has(day)) solves.set(day, new Set());
    xp.set(day, (xp.get(day) ?? 0) + row.xp);
  }
  const reviews = new Map<string, Set<string>>();
  for (const row of db.prepare('SELECT exercise_id, cleared_at FROM review_log').all() as { exercise_id: string; cleared_at: string }[]) {
    const day = localDay(row.cleared_at);
    if (!reviews.has(day)) reviews.set(day, new Set());
    reviews.get(day)!.add(row.exercise_id);
  }
  return [...solves.keys()].sort().map((date) => ({ date, solves: solves.get(date)!.size, xp: xp.get(date) ?? 0, reviews: reviews.get(date)?.size ?? 0 }));
}

/** Distinct review tasks cleared on one local calendar day. */
export function reviewsClearedOn(day: string): Set<string> {
  const since = new Date(Date.parse(`${day}T00:00:00`) - 86400000).toISOString();
  const rows = db.prepare('SELECT exercise_id, cleared_at FROM review_log WHERE cleared_at >= ?').all(since) as { exercise_id: string; cleared_at: string }[];
  return new Set(rows.filter((row) => localDay(row.cleared_at) === day).map((row) => row.exercise_id));
}

/** Current streak (ending today or yesterday) and best-ever run of consecutive active days. */
export function streaks(days: string[], today = new Date()): { streak: number; bestStreak: number } {
  const active = new Set(days);
  const shift = (date: Date, offset: number) => { const d = new Date(date); d.setDate(d.getDate() + offset); return d; };
  let streak = 0;
  let cursor = active.has(localDay(today)) ? today : shift(today, -1);
  while (active.has(localDay(cursor))) { streak++; cursor = shift(cursor, -1); }
  let bestStreak = 0;
  for (const day of active) {
    const [y, m, d] = day.split('-').map(Number);
    const date = new Date(y, m - 1, d, 12);
    if (active.has(localDay(shift(date, -1)))) continue; // only count runs from their first day
    let run = 0;
    for (let c = date; active.has(localDay(c)); c = shift(c, 1)) run++;
    bestStreak = Math.max(bestStreak, run);
  }
  return { streak, bestStreak };
}

/** Review clearances, counted once per exercise per day. */
export function reviewsCleared(): number {
  return (db.prepare("SELECT COUNT(DISTINCT exercise_id || '@' || substr(cleared_at, 1, 10)) AS c FROM review_log").get() as { c: number }).c;
}
