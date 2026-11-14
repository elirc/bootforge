import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import type { ExerciseState, GradeResult, LessonLocation, Mastery, ProjectEvidence, Submission } from '../shared/types.ts';

// Load this recent Node built-in directly; older Vite versions do not recognize
// node:sqlite in their built-in module list when running the backend tests.
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');

const DATA_DIR = path.resolve(process.env.BOOTFORGE_DATA ?? 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, 'progress.db'));

db.exec(`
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
// 'check' marks skill-check probes, which measure placement rather than forgetting.
if (!submissionColumns.has('context')) db.exec('ALTER TABLE submissions ADD COLUMN context TEXT;');

// ---- Wave 15 (e1-engine): per-item scheduling, first try, confidence, verified effort ----
// Every change below is additive (new columns and tables); nothing existing is dropped or rewritten.
// "Sure" / "Not sure" tapped before submitting; NULL when the learner did not choose.
if (!submissionColumns.has('confidence')) db.exec('ALTER TABLE submissions ADD COLUMN confidence TEXT;');
// 1 = auto-graded (tests, answer key); 0 = self-rated (flashcard, written rubric). NULL for rows from before wave 15.
if (!submissionColumns.has('verified')) db.exec('ALTER TABLE submissions ADD COLUMN verified INTEGER;');
// 1 = this submission answered a due review (or a blank-editor redo).
if (!submissionColumns.has('review')) db.exec('ALTER TABLE submissions ADD COLUMN review INTEGER NOT NULL DEFAULT 0;');
{
  const progressColumns = new Set((db.prepare('PRAGMA table_info(progress)').all() as { name: string }[]).map((column) => column.name));
  // 1 = the first submission passed without help; 0 = it failed or used help; NULL = no submission recorded.
  if (!progressColumns.has('first_try')) {
    db.exec(`ALTER TABLE progress ADD COLUMN first_try INTEGER;
      UPDATE progress SET first_try = (SELECT CASE WHEN s.pass = 1 AND (s.assisted = 0 OR instr(s.result_json, '"selfAssessed":true') > 0) THEN 1 ELSE 0 END
        FROM submissions s WHERE s.exercise_id = progress.exercise_id ORDER BY s.id LIMIT 1);`);
  }
  // Last time a hint, a reveal or a "here is why" was used. Help newer than the last pass makes the next pass assisted.
  if (!progressColumns.has('help_at')) {
    db.exec(`ALTER TABLE progress ADD COLUMN help_at TEXT;
      UPDATE progress SET help_at = '2000-01-01T00:00:00.000Z' WHERE (hints_used > 0 OR revealed = 1) AND status != 'solved';`);
  }
}
db.exec(`
  -- One schedule per studied item (FSRS-style stability/difficulty; see server/scheduler.ts).
  CREATE TABLE IF NOT EXISTS review_items (
    exercise_id TEXT PRIMARY KEY,          -- the studied item this schedule belongs to
    serve_id TEXT NOT NULL,                -- the exercise presented when it is due (the item, its alternate, or a sibling)
    due_at TEXT NOT NULL,
    stability REAL NOT NULL DEFAULT 1,     -- days until recall probability falls to 90%
    difficulty REAL NOT NULL DEFAULT 5,    -- 1 (easy) to 10 (hard)
    reps INTEGER NOT NULL DEFAULT 0,       -- reviews answered (first learning not counted)
    lapses INTEGER NOT NULL DEFAULT 0,
    step INTEGER NOT NULL DEFAULT 0,       -- rungs of the fixed re-code ladder (day 1, 7, 30) already passed
    long_passes INTEGER NOT NULL DEFAULT 0,-- consecutive passed reviews after a long interval (retired at 2)
    interval_days REAL NOT NULL DEFAULT 1,
    last_review TEXT,
    last_rating INTEGER,
    reason TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    retired_at TEXT
  );
  CREATE INDEX IF NOT EXISTS review_items_due ON review_items(due_at);
  -- Extra practice queued by miss tags (worked example + extra code after concept gaps, Parsons after syntax slips).
  CREATE TABLE IF NOT EXISTS remediation (
    exercise_id TEXT PRIMARY KEY, lesson_key TEXT NOT NULL, reason TEXT NOT NULL, queued_at TEXT NOT NULL, done_at TEXT
  );
`);
{
  const logColumns = new Set((db.prepare('PRAGMA table_info(review_log)').all() as { name: string }[]).map((column) => column.name));
  if (!logColumns.has('rating')) db.exec('ALTER TABLE review_log ADD COLUMN rating INTEGER;');
  if (!logColumns.has('mode')) db.exec('ALTER TABLE review_log ADD COLUMN mode TEXT;');
  // Days between first learning and this review: a review at 28+ days is a "30-day review".
  if (!logColumns.has('age_days')) db.exec('ALTER TABLE review_log ADD COLUMN age_days REAL;');
}
{
  // x1 (RE-05): the due_at a check's served exercise was picked for. The serve is (re)chosen once per due date, when
  // the item comes due, from the siblings solved by then; NULL or a different due_at means "pick again".
  const itemColumns = new Set((db.prepare('PRAGMA table_info(review_items)').all() as { name: string }[]).map((column) => column.name));
  if (!itemColumns.has('serve_at')) db.exec('ALTER TABLE review_items ADD COLUMN serve_at TEXT;');
}
// k2 (key ideas): one row per credit of a key idea: an answered idea review, a pass of an exercise mapped to the idea, a
// passed project step or a ticked mock rubric item/delta. The idea's schedule itself is a review_items row with id
// `idea:<ideaId>`. Additive; states (verified, mastered, transferred) are derived from these rows.
db.exec(`
  CREATE TABLE IF NOT EXISTS idea_credits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    idea_id TEXT NOT NULL,
    at TEXT NOT NULL,
    source TEXT NOT NULL,                 -- review | exercise | project | mock | self-check | checkpoint
    ref TEXT NOT NULL,                    -- exercise id, project:<id>/<step>, mock:<case>
    rating INTEGER NOT NULL,              -- 1 Again … 4 Easy
    verified INTEGER NOT NULL DEFAULT 0,  -- an unassisted auto-graded pass that verifies the idea (code for pattern ideas)
    transfer INTEGER NOT NULL DEFAULT 0,  -- from a course other than the owner, a project or a mock
    applied INTEGER NOT NULL DEFAULT 0,   -- moved the idea item's schedule (a spaced retrieval)
    interval_days REAL                    -- days since the previous retrieval of the idea, when applied
  );
  CREATE INDEX IF NOT EXISTS idea_credits_idea ON idea_credits(idea_id, at);
`);
// k4 (generated sets): one row per checkpoint, course review or warm-up run. `items` is the served set (JSON of
// GeneratedSetItem[]); `passed`/`score` are NULL until it is finished (and stay NULL for an abandoned run).
// Grade requests during a run store `run:<id>` in submissions.origin. Additive.
db.exec(`
  CREATE TABLE IF NOT EXISTS checkpoint_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL,                   -- checkpoint | course-review | warmup
    course_id TEXT NOT NULL,
    module_id TEXT,
    started_at TEXT NOT NULL,
    finished_at TEXT,
    passed INTEGER,                       -- 1 passed, 0 failed, NULL open or abandoned
    score INTEGER,                        -- items that counted (total = items.length)
    items TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS checkpoint_runs_target ON checkpoint_runs(kind, course_id, module_id);
`);
{
  const columns = new Set((db.prepare('PRAGMA table_info(submissions)').all() as { name: string }[]).map((column) => column.name));
  if (!columns.has('origin')) db.exec('ALTER TABLE submissions ADD COLUMN origin TEXT;');
}
/**
 * k4: the origin (`run:<id>`) of the next submission of `exerciseId`, set by the grade route just before it grades
 * (server/ideas.ts runGradeOptions) and consumed by saveSubmission. One-shot: any save clears it.
 */
let pendingOrigin: { exerciseId: string; origin: string } | null = null;
export function setNextSubmissionOrigin(exerciseId: string, origin: string | null): void {
  pendingOrigin = origin ? { exerciseId, origin } : null;
}
// Events after this moment follow the wave-15 XP and streak rules; earlier totals and streak days are kept as they were.
db.prepare("INSERT INTO learning_state (key, value_json) VALUES ('engineV2At', ?) ON CONFLICT(key) DO NOTHING").run(JSON.stringify(new Date().toISOString()));
export function engineV2At(): string {
  const row = db.prepare("SELECT value_json FROM learning_state WHERE key = 'engineV2At'").get() as { value_json: string } | undefined;
  try { return row ? String(JSON.parse(row.value_json)) : ''; } catch { return ''; }
}

/**
 * One-time move of the old per-lesson/per-concept review rows into per-item schedules. The old `reviews` table is
 * kept as it was (nothing is deleted); each source exercise becomes one item with the earliest due date and the
 * longest interval among its rows. Content-free on purpose: the item kind is derived from content when it is read.
 */
export function migrateLegacyReviews(force = false): number {
  if (!force && db.prepare("SELECT 1 FROM learning_state WHERE key = 'reviewItemsMigrated'").get()) return 0;
  const rows = db.prepare('SELECT * FROM reviews ORDER BY due_at').all() as unknown as ReviewRow[];
  const bySource = new Map<string, ReviewRow & { maxInterval: number }>();
  for (const row of rows) {
    const seen = bySource.get(row.source_exercise_id);
    if (!seen) bySource.set(row.source_exercise_id, { ...row, maxInterval: row.interval_days });
    else seen.maxInterval = Math.max(seen.maxInterval, row.interval_days);
  }
  const insert = db.prepare(`INSERT OR IGNORE INTO review_items (exercise_id, serve_id, due_at, stability, difficulty, reps, step, interval_days, reason, created_at)
    VALUES (?, ?, ?, ?, 5, ?, ?, ?, ?, ?)`);
  let moved = 0;
  for (const row of bySource.values()) {
    const interval = Math.max(1, row.maxInterval);
    const created = new Date(new Date(row.due_at).getTime() - interval * 86400000);
    const step = interval >= 30 ? 2 : interval >= 7 ? 1 : 0;
    moved += Number(insert.run(row.source_exercise_id, row.exercise_id, row.due_at, interval, interval > 1 ? 1 : 0, step, interval, row.reason,
      Number.isNaN(created.getTime()) ? row.due_at : created.toISOString()).changes);
  }
  db.prepare("INSERT INTO learning_state (key, value_json) VALUES ('reviewItemsMigrated', ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json")
    .run(JSON.stringify({ at: new Date().toISOString(), moved }));
  return moved;
}
migrateLegacyReviews();

export function recordAttempt(exerciseId: string): void {
  db.prepare(
    `INSERT INTO progress (exercise_id, attempts) VALUES (?, 1)
     ON CONFLICT(exercise_id) DO UPDATE SET attempts = attempts + 1`
  ).run(exerciseId);
}

/** Marks solved; returns xp awarded (0 if already solved/revealed). */
export function recordSolve(exerciseId: string, xp: number, assisted = false): number {
  const row = db
    .prepare(`SELECT status, mastery, revealed, hints_used FROM progress WHERE exercise_id = ?`)
    .get(exerciseId) as { status: string; mastery: Mastery; revealed: number; hints_used: number } | undefined;
  const now = new Date().toISOString();
  // `assisted` already covers help in this attempt and earlier help (saveSubmission); a later blank-editor redo
  // without help upgrades an assisted item to independent. Independent mastery, once earned, is kept.
  const mastery = row?.mastery === 'independent' ? 'independent' : assisted ? 'assisted' : 'independent';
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

export function recordReveal(exerciseId: string, now = new Date()): void {
  db.prepare(
    `INSERT INTO progress (exercise_id, status, attempts, revealed, help_at) VALUES (?, 'revealed', 0, 1, ?)
     ON CONFLICT(exercise_id) DO UPDATE SET status = CASE WHEN progress.status = 'solved' THEN 'solved' ELSE 'revealed' END, revealed = 1, help_at = excluded.help_at`
  ).run(exerciseId, now.toISOString());
}

export function recordHint(exerciseId: string, maxHints: number, now = new Date()): void {
  db.prepare(`INSERT INTO progress (exercise_id, hints_used, help_at) VALUES (?, ?, ?)
    ON CONFLICT(exercise_id) DO UPDATE SET hints_used = MIN(hints_used + 1, ?), help_at = excluded.help_at`).run(exerciseId, Math.min(1, maxHints), now.toISOString(), maxHints);
}

/** Help that is not a numbered hint (the "Surprised? Here is why" explanation after a confident miss). */
export function recordHelp(exerciseId: string, now = new Date()): void {
  db.prepare(`INSERT INTO progress (exercise_id, help_at) VALUES (?, ?) ON CONFLICT(exercise_id) DO UPDATE SET help_at = excluded.help_at`).run(exerciseId, now.toISOString());
}

export interface ProgressRow {
  exercise_id: string;
  status: string;
  attempts: number;
  solved_at: string | null;
  mastery: Mastery;
  hints_used: number;
  revealed: number;
  /** 1 = first submission passed without help, 0 = it did not, null = no submission recorded. */
  first_try?: number | null;
  help_at?: string | null;
}

export function allProgress(): ProgressRow[] {
  return db.prepare(`SELECT * FROM progress`).all() as unknown as ProgressRow[];
}

export function exerciseState(exerciseId: string): ExerciseState {
  const row = db.prepare('SELECT * FROM progress WHERE exercise_id = ?').get(exerciseId) as unknown as ProgressRow | undefined;
  const submissions = db.prepare('SELECT * FROM submissions WHERE exercise_id = ? ORDER BY id DESC').all(exerciseId) as {
    id: number; submitted_at: string; answer: string; pass: number; assisted: number; result_json: string; miss_reason: string | null; confidence: string | null;
  }[];
  return {
    attempts: row?.attempts ?? 0,
    hintsUsed: row?.hints_used ?? 0, revealed: Boolean(row?.revealed), mastery: row?.mastery ?? null,
    ...(row && row.first_try !== null && row.first_try !== undefined ? { firstTry: Boolean(row.first_try) } : {}),
    submissions: submissions.map((submission): Submission => ({
      id: submission.id, submittedAt: submission.submitted_at, answer: submission.answer,
      pass: Boolean(submission.pass), assisted: Boolean(submission.assisted), result: JSON.parse(submission.result_json),
      ...(submission.miss_reason ? { missReason: submission.miss_reason as Submission['missReason'] } : {}),
      ...(submission.confidence === 'sure' || submission.confidence === 'unsure' ? { confidence: submission.confidence } : {}),
    })),
  };
}

export interface SubmissionOptions {
  /** 'review': answered a due review or a blank-editor redo; 'check': a skill-check probe. */
  context?: 'review' | 'check';
  confidence?: 'sure' | 'unsure';
}

/**
 * Saves one graded submission. Assistance for this attempt:
 * - self-rated formats (flashcard, written rubric) are always assisted for mastery purposes;
 * - help (hint, reveal, "here is why") newer than the last pass makes the attempt assisted;
 * - earlier help on this exercise also does, unless the attempt is a blank-editor redo (context 'review'),
 *   which is how an assisted item earns an independent pass.
 */
export function saveSubmission(exerciseId: string, answer: string, result: GradeResult, xp: number, options: SubmissionOptions = {}): GradeResult {
  const origin = pendingOrigin?.exerciseId === exerciseId ? pendingOrigin.origin : null;
  pendingOrigin = null;
  db.exec('BEGIN IMMEDIATE');
  try {
    const progress = db.prepare('SELECT hints_used, revealed, help_at, first_try FROM progress WHERE exercise_id = ?').get(exerciseId) as { hints_used: number; revealed: number; help_at: string | null; first_try: number | null } | undefined;
    const lastPass = (db.prepare('SELECT MAX(submitted_at) AS t FROM submissions WHERE exercise_id = ? AND pass = 1').get(exerciseId) as { t: string | null }).t;
    const pendingHelp = Boolean(progress?.help_at && (!lastPass || progress.help_at > lastPass));
    const everHelped = Boolean(progress?.hints_used || progress?.revealed || progress?.help_at);
    const helped = pendingHelp || (everHelped && options.context !== 'review');
    const assisted = Boolean(helped || result.selfAssessed);
    recordAttempt(exerciseId);
    if (progress?.first_try === null || progress?.first_try === undefined)
      db.prepare('UPDATE progress SET first_try = ? WHERE exercise_id = ?').run(Number(result.pass && !helped), exerciseId);
    const out = { ...result };
    out.xpAwarded = result.pass ? recordSolve(exerciseId, xp, assisted) : 0;
    out.mastery = (db.prepare('SELECT mastery FROM progress WHERE exercise_id = ?').get(exerciseId) as { mastery: Mastery }).mastery;
    out.firstTry = Boolean((db.prepare('SELECT first_try FROM progress WHERE exercise_id = ?').get(exerciseId) as { first_try: number | null }).first_try);
    if (options.confidence) out.confidence = options.confidence;
    const insert = db.prepare(`INSERT INTO submissions (exercise_id, submitted_at, answer, pass, assisted, result_json, confidence, verified, review, origin) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(exerciseId, new Date().toISOString(), answer, Number(result.pass), Number(assisted), JSON.stringify(out), options.confidence ?? null, Number(!result.selfAssessed), Number(options.context === 'review'), origin);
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
  // A malformed value (for example from a hand-edited import) must not break every page that reads it.
  try { return row ? JSON.parse(row.value_json) : null; } catch { return null; }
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
}

/** A per-item schedule (table review_items). */
export interface ReviewItemRow {
  exercise_id: string; serve_id: string; due_at: string; stability: number; difficulty: number; reps: number; lapses: number;
  step: number; long_passes: number; interval_days: number; last_review: string | null; last_rating: number | null;
  reason: string; created_at: string; retired_at: string | null;
  /** The due_at the serve was picked for (x1, RE-05); null until the item first comes due. */
  serve_at?: string | null;
}

/** Live (not retired) item schedules, soonest first. */
export function allReviewItems(includeRetired = false): ReviewItemRow[] {
  return db.prepare(`SELECT * FROM review_items ${includeRetired ? '' : 'WHERE retired_at IS NULL'} ORDER BY due_at, exercise_id`).all() as unknown as ReviewItemRow[];
}

export function getReviewItem(exerciseId: string): ReviewItemRow | undefined {
  return db.prepare('SELECT * FROM review_items WHERE exercise_id = ?').get(exerciseId) as unknown as ReviewItemRow | undefined;
}

export function saveReviewItem(item: ReviewItemRow): void {
  db.prepare(`INSERT INTO review_items (exercise_id, serve_id, due_at, stability, difficulty, reps, lapses, step, long_passes, interval_days, last_review, last_rating, reason, created_at, retired_at, serve_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(exercise_id) DO UPDATE SET serve_id = excluded.serve_id, due_at = excluded.due_at, stability = excluded.stability,
      difficulty = excluded.difficulty, reps = excluded.reps, lapses = excluded.lapses, step = excluded.step, long_passes = excluded.long_passes,
      interval_days = excluded.interval_days, last_review = excluded.last_review, last_rating = excluded.last_rating, reason = excluded.reason,
      created_at = excluded.created_at, retired_at = excluded.retired_at, serve_at = excluded.serve_at`)
    .run(item.exercise_id, item.serve_id, item.due_at, item.stability, item.difficulty, item.reps, item.lapses, item.step, item.long_passes,
      item.interval_days, item.last_review, item.last_rating, item.reason, item.created_at, item.retired_at, item.serve_at ?? null);
}

export function removeReviewItem(exerciseId: string): void {
  db.prepare('DELETE FROM review_items WHERE exercise_id = ?').run(exerciseId);
}

/**
 * Compatibility view of the live item schedules in the pre-wave-15 row shape (path.ts, practice sets):
 * `skill_id` and `source_exercise_id` are the item, `exercise_id` is the exercise served when it is due.
 */
export function allReviews(): ReviewRow[] {
  return allReviewItems().map((item) => ({
    skill_id: item.exercise_id, source_exercise_id: item.exercise_id, exercise_id: item.serve_id,
    due_at: item.due_at, reason: item.reason, interval_days: item.interval_days,
  }));
}

/** Compatibility writer: creates or moves the item schedule `review.skill_id` (an exercise id). */
export function saveReview(review: ReviewRow): void {
  const existing = getReviewItem(review.skill_id);
  saveReviewItem({
    ...(existing ?? { stability: Math.max(1, review.interval_days), difficulty: 5, reps: 0, lapses: 0, step: 0, long_passes: 0, last_review: null, last_rating: null, created_at: review.due_at, retired_at: null }),
    exercise_id: review.skill_id, serve_id: review.exercise_id, due_at: review.due_at, reason: review.reason, interval_days: review.interval_days,
  } as ReviewItemRow);
}

export function removeReview(skillId: string): void {
  removeReviewItem(skillId);
}

export function stats() {
  const totalXp =
    (db.prepare(`SELECT COALESCE(SUM(xp), 0) AS t FROM xp_events`).get() as { t: number }).t;
  const solved =
    (db.prepare(`SELECT COUNT(*) AS c FROM progress WHERE status = 'solved'`).get() as {
      c: number;
    }).c;
  const { streak, bestStreak } = streaks(streakDays());
  const level = Math.floor(Math.sqrt(totalXp / 50)) + 1;
  const nextLevelXp = 50 * level * level;
  return { totalXp, solved, streak, bestStreak, level, nextLevelXp, todayXp: todayXp(), dailyGoal: getDailyGoal() };
}

/** XP earned today (server-local calendar day). Only the last two UTC days can contain today's events. */
export function todayXp(now = new Date()): number {
  const since = new Date(now.getTime() - 2 * 86400000).toISOString();
  const today = localDay(now);
  const rows = db.prepare('SELECT ts, xp FROM xp_events WHERE ts >= ?').all(since) as { ts: string; xp: number }[];
  return rows.reduce((sum, row) => (localDay(row.ts) === today ? sum + row.xp : sum), 0);
}

/** Allowed daily XP goals; 0 turns the goal off. */
export const DAILY_GOALS = [0, 20, 50, 100, 200] as const;
export const DEFAULT_DAILY_GOAL = 50;

export function getDailyGoal(): number {
  const row = db.prepare("SELECT value_json FROM learning_state WHERE key = 'dailyGoal'").get() as { value_json: string } | undefined;
  let goal = 0;
  // A learner who has never chosen gets a modest default; choosing Off stores 0.
  if (!row) return DEFAULT_DAILY_GOAL;
  try { goal = Number(JSON.parse(row.value_json)); } catch { goal = 0; }
  return (DAILY_GOALS as readonly number[]).includes(goal) ? goal : 0;
}

export function setDailyGoal(goal: number): void {
  db.prepare("INSERT INTO learning_state (key, value_json) VALUES ('dailyGoal', ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json").run(JSON.stringify(goal));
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

export interface ActivityDay { date: string; solves: number; xp: number }

/**
 * Per-day activity, oldest first. A day counts when any exercise was passed (including
 * reviews and assisted completions) or XP was earned; XP-only rows cover data recorded
 * before submission history existed.
 */
export function activityDays(): ActivityDay[] {
  const solves = new Map<string, Set<string>>();
  const xp = new Map<string, number>();
  const passes = db.prepare('SELECT exercise_id, submitted_at FROM submissions WHERE pass = 1').all() as { exercise_id: string; submitted_at: string }[];
  const events = db.prepare('SELECT exercise_id, ts, xp FROM xp_events').all() as { exercise_id: string; ts: string; xp: number }[];
  const touch = (day: string, exerciseId: string) => {
    if (!solves.has(day)) solves.set(day, new Set());
    solves.get(day)!.add(exerciseId);
  };
  for (const row of passes) touch(localDay(row.submitted_at), row.exercise_id);
  for (const row of events) {
    const day = localDay(row.ts);
    touch(day, row.exercise_id);
    xp.set(day, (xp.get(day) ?? 0) + row.xp);
  }
  return [...solves.keys()].sort().map((date) => ({ date, solves: solves.get(date)!.size, xp: xp.get(date) ?? 0 }));
}

/**
 * Days that count toward the streak. Since wave 15 a day needs verified work: an auto-graded pass, a cleared review
 * that is not a flashcard, or a passed project step. A single self-rated flashcard tap no longer keeps it alive.
 * Days before the switch (engineV2At) keep the old rule (any pass or XP), so existing streaks are not rewritten.
 */
export function streakDays(): string[] {
  const cutover = engineV2At();
  const days = new Set<string>();
  const old = [
    ...(db.prepare('SELECT submitted_at AS t FROM submissions WHERE pass = 1 AND submitted_at < ?').all(cutover) as { t: string }[]),
    ...(db.prepare('SELECT ts AS t FROM xp_events WHERE ts < ?').all(cutover) as { t: string }[]),
  ];
  const verified = [
    ...(db.prepare('SELECT submitted_at AS t FROM submissions WHERE pass = 1 AND verified = 1 AND submitted_at >= ?').all(cutover) as { t: string }[]),
    ...(db.prepare("SELECT cleared_at AS t FROM review_log WHERE cleared_at >= ? AND (mode IS NULL OR mode != 'card')").all(cutover) as { t: string }[]),
    ...(db.prepare("SELECT ts AS t FROM xp_events WHERE ts >= ? AND exercise_id LIKE 'project:%'").all(cutover) as { t: string }[]),
  ];
  for (const row of [...old, ...verified]) days.add(localDay(row.t));
  return [...days].sort();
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

/** Review clearances, counted once per exercise per day. Self-rated flashcard ratings are not cleared reviews (as for XP and the streak). */
export function reviewsCleared(): number {
  return (db.prepare("SELECT COUNT(DISTINCT exercise_id || '@' || substr(cleared_at, 1, 10)) AS c FROM review_log WHERE mode IS NULL OR mode != 'card'").get() as { c: number }).c;
}

// ---- Learner profile (onboarding answers) ----

export const PROFILE_GOALS = ['ship', 'interview', 'read', 'ground-up'] as const;
export const PROFILE_LEVELS = ['new', 'working', 'senior'] as const;
export interface Profile { goal: typeof PROFILE_GOALS[number]; level: typeof PROFILE_LEVELS[number]; minutes: 10 | 20 | 40; setAt: string }

export function getProfile(): Profile | null {
  const row = db.prepare("SELECT value_json FROM learning_state WHERE key = 'profile'").get() as { value_json: string } | undefined;
  if (!row) return null;
  try {
    const value = JSON.parse(row.value_json) as Profile;
    return (PROFILE_GOALS as readonly string[]).includes(value?.goal) && (PROFILE_LEVELS as readonly string[]).includes(value?.level) ? value : null;
  } catch { return null; }
}

export function setProfile(profile: Omit<Profile, 'setAt'>): Profile {
  const value: Profile = { ...profile, setAt: new Date().toISOString() };
  db.prepare("INSERT INTO learning_state (key, value_json) VALUES ('profile', ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json").run(JSON.stringify(value));
  return value;
}

export function clearProfile(): void {
  db.prepare("DELETE FROM learning_state WHERE key = 'profile'").run();
}

/** Set by "reset onboarding" so the setup questions show again; cleared when they are answered or skipped. */
export function onboardingPending(): boolean {
  return Boolean(db.prepare("SELECT 1 FROM learning_state WHERE key = 'onboardingPending'").get());
}

export function setOnboardingPending(pending: boolean): void {
  if (pending) db.prepare("INSERT INTO learning_state (key, value_json) VALUES ('onboardingPending', 'true') ON CONFLICT(key) DO NOTHING").run();
  else db.prepare("DELETE FROM learning_state WHERE key = 'onboardingPending'").run();
}

/** True once the learner has chosen a daily goal (including Off); new databases get a default instead. */
export function hasDailyGoal(): boolean {
  return Boolean(db.prepare("SELECT 1 FROM learning_state WHERE key = 'dailyGoal'").get());
}

// ---- Lessons the learner tested out of ----

db.exec(`CREATE TABLE IF NOT EXISTS lesson_status (lesson_key TEXT PRIMARY KEY, status TEXT NOT NULL, set_at TEXT NOT NULL);`);

/** Lesson keys (`course/module/lesson`) marked as already known through a skill check. */
export function knownLessons(): Set<string> {
  return new Set((db.prepare("SELECT lesson_key FROM lesson_status WHERE status = 'known'").all() as { lesson_key: string }[]).map((row) => row.lesson_key));
}

/** k4: when each known lesson was marked (lesson key → ISO time). */
export function knownLessonTimes(): Map<string, string> {
  return new Map((db.prepare("SELECT lesson_key, set_at FROM lesson_status WHERE status = 'known'").all() as { lesson_key: string; set_at: string }[]).map((row) => [row.lesson_key, row.set_at]));
}

export function setLessonKnown(key: string, known: boolean): void {
  if (known) db.prepare("INSERT INTO lesson_status (lesson_key, status, set_at) VALUES (?, 'known', ?) ON CONFLICT(lesson_key) DO UPDATE SET status = 'known', set_at = excluded.set_at").run(key, new Date().toISOString());
  else db.prepare('DELETE FROM lesson_status WHERE lesson_key = ?').run(key);
}

// ---- Backup, export, import ----

const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const BACKUP_KEEP = 14;
// review_items/remediation: wave-15 scheduling; mock_sessions: created by server/mock (m-mock), absent until it exists.
const EXPORT_TABLES = ['progress', 'xp_events', 'submissions', 'learning_state', 'bookmarks', 'project_evidence', 'reviews', 'review_log', 'notes', 'lesson_status', 'project_steps', 'project_workspaces', 'review_items', 'remediation', 'mock_sessions', 'idea_credits', 'checkpoint_runs'] as const;
const REQUIRED_TABLES: readonly string[] = ['progress', 'xp_events', 'submissions', 'learning_state'];
/** Learner-state tables added in wave 15: absent from an (older) export file means empty, not "keep" (RE-08). */
const WAVE15_TABLES: readonly string[] = ['review_items', 'remediation', 'mock_sessions', 'idea_credits', 'checkpoint_runs'];
/** Project tables are created by server/projects.ts, so they may be absent (in tools and some tests). */
const tableExists = (table: string) => Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table));

/** Copies the database into data/backups/ (one file per local day, newest 14 kept). Returns the file path, or null when today's backup exists or there is nothing to back up. */
export function backupDatabase(force = false, now = new Date()): string | null {
  const hasData = (db.prepare('SELECT (SELECT COUNT(*) FROM submissions) + (SELECT COUNT(*) FROM progress) + (SELECT COUNT(*) FROM notes) AS c').get() as { c: number }).c > 0;
  if (!hasData) return null;
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const target = path.join(BACKUP_DIR, `progress-${localDay(now)}${force ? `-${now.getTime()}` : ''}.db`);
  if (fs.existsSync(target)) return null;
  // VACUUM INTO writes a consistent single-file copy even while the WAL holds recent changes.
  db.prepare('VACUUM INTO ?').run(target);
  // Daily and manual (or pre-import) backups are pruned separately, so manual ones never push out the dailies.
  const all = fs.readdirSync(BACKUP_DIR).filter((name) => /^progress-.*\.db$/.test(name)).sort();
  const daily = all.filter((name) => /^progress-\d{4}-\d{2}-\d{2}\.db$/.test(name));
  const manual = all.filter((name) => !daily.includes(name));
  for (const group of [daily, manual])
    for (const name of group.slice(0, Math.max(0, group.length - BACKUP_KEEP))) fs.rmSync(path.join(BACKUP_DIR, name), { force: true });
  return target;
}

export function listBackups(): { name: string; bytes: number }[] {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  return fs.readdirSync(BACKUP_DIR).filter((name) => /^progress-.*\.db$/.test(name)).sort().reverse()
    .map((name) => ({ name, bytes: fs.statSync(path.join(BACKUP_DIR, name)).size }));
}

export interface ExportDocument { app: 'bootforge'; version: 1; exportedAt: string; tables: Record<string, Record<string, unknown>[]> }

export function exportData(): ExportDocument {
  const tables: ExportDocument['tables'] = {};
  for (const table of EXPORT_TABLES) if (tableExists(table)) tables[table] = db.prepare(`SELECT * FROM ${table}`).all() as Record<string, unknown>[];
  return { app: 'bootforge', version: 1, exportedAt: new Date().toISOString(), tables };
}

/** Replaces all learner data with an exported document. Validates the shape first and backs up the current data. */
export function importData(document: unknown): { rows: number } {
  const doc = document as ExportDocument;
  if (!doc || doc.app !== 'bootforge' || doc.version !== 1 || typeof doc.tables !== 'object' || doc.tables === null) throw Object.assign(new Error('This is not a BootForge export file.'), { status: 400 });
  const columnsOf = (table: string) => (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((column) => column.name);
  const plan: { table: string; columns: string[]; rows: Record<string, unknown>[] }[] = [];
  for (const table of EXPORT_TABLES) {
    if (!tableExists(table)) continue;
    // A table missing from the file is left as it is; an import never empties data the file does not describe.
    // Exception (x1, RE-08): the wave-15 tables belong to the learner state the file replaces, so a file from before
    // they existed means "none": they are emptied (review_items is then rebuilt from the file's old reviews).
    if (!(table in doc.tables)) {
      if (REQUIRED_TABLES.includes(table)) throw Object.assign(new Error(`The export is missing the ${table} table.`), { status: 400 });
      if (WAVE15_TABLES.includes(table)) plan.push({ table, columns: [], rows: [] });
      continue;
    }
    const rows = doc.tables[table];
    if (!Array.isArray(rows)) throw Object.assign(new Error(`Export table ${table} is malformed.`), { status: 400 });
    const columns = columnsOf(table);
    for (const row of rows) {
      if (!row || typeof row !== 'object') throw Object.assign(new Error(`Export table ${table} has a malformed row.`), { status: 400 });
      for (const [key, value] of Object.entries(row)) {
        if (!columns.includes(key)) throw Object.assign(new Error(`Export table ${table} has an unknown column ${key}.`), { status: 400 });
        if (value !== null && !['string', 'number'].includes(typeof value)) throw Object.assign(new Error(`Export table ${table} has an unsupported value in ${key}.`), { status: 400 });
      }
    }
    plan.push({ table, columns, rows });
  }
  backupDatabase(true);
  let count = 0;
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const { table, rows } of plan) {
      db.exec(`DELETE FROM ${table}`);
      for (const row of rows) {
        const keys = Object.keys(row);
        if (!keys.length) continue;
        db.prepare(`INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`).run(...keys.map((key) => row[key] as string | number | null));
        count++;
      }
    }
    // An export from before wave 15 has the old per-lesson reviews but no item schedules: rebuild them from it.
    if ('reviews' in doc.tables && !('review_items' in doc.tables)) {
      db.exec('DELETE FROM review_items');
      migrateLegacyReviews(true);
    }
    // An older export has no rule switch date: its history keeps the old streak rule.
    db.prepare("INSERT INTO learning_state (key, value_json) VALUES ('engineV2At', ?) ON CONFLICT(key) DO NOTHING").run(JSON.stringify(new Date().toISOString()));
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    // Constraint and type errors mean the file does not fit the schema: a bad request, not a server fault.
    throw Object.assign(new Error(`The export could not be imported; nothing was changed. ${String((error as Error)?.message ?? error).slice(0, 200)}`), { status: 400 });
  }
  return { rows: count };
}

// ---- Badges already announced ----

/** Ids of badges the learner has been told about; null before the first pass with this feature. */
export function seenBadges(): string[] | null {
  const row = db.prepare("SELECT value_json FROM learning_state WHERE key = 'badgesSeen'").get() as { value_json: string } | undefined;
  if (!row) return null;
  try { const value = JSON.parse(row.value_json); return Array.isArray(value) ? value.filter((id) => typeof id === 'string') : []; } catch { return []; }
}

export function rememberBadges(ids: string[]): void {
  db.prepare("INSERT INTO learning_state (key, value_json) VALUES ('badgesSeen', ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json").run(JSON.stringify([...new Set(ids)]));
}
