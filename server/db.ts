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
  const mastery = row?.mastery === 'independent' ? 'independent' : assisted || row?.revealed || row?.hints_used ? 'assisted' : 'independent';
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

export function allProgress(): ProgressRow[] {
  return db.prepare(`SELECT * FROM progress`).all() as unknown as ProgressRow[];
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

export function saveSubmission(exerciseId: string, answer: string, result: GradeResult, xp: number): GradeResult {
  db.exec('BEGIN IMMEDIATE');
  try {
    const progress = db.prepare('SELECT hints_used, revealed FROM progress WHERE exercise_id = ?').get(exerciseId) as { hints_used: number; revealed: number } | undefined;
    const assisted = Boolean(progress?.hints_used || progress?.revealed || result.selfAssessed);
    recordAttempt(exerciseId);
    const out = { ...result };
    out.xpAwarded = result.pass ? recordSolve(exerciseId, xp, assisted) : 0;
    out.mastery = (db.prepare('SELECT mastery FROM progress WHERE exercise_id = ?').get(exerciseId) as { mastery: Mastery }).mastery;
    const insert = db.prepare(`INSERT INTO submissions (exercise_id, submitted_at, answer, pass, assisted, result_json) VALUES (?, ?, ?, ?, ?, ?)`)
      .run(exerciseId, new Date().toISOString(), answer, Number(result.pass), Number(assisted), JSON.stringify(out));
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

export function allReviews(): ReviewRow[] {
  return db.prepare('SELECT * FROM reviews ORDER BY due_at').all() as unknown as ReviewRow[];
}

export function saveReview(review: ReviewRow): void {
  db.prepare(`INSERT INTO reviews (skill_id, source_exercise_id, exercise_id, due_at, reason, interval_days) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(skill_id) DO UPDATE SET source_exercise_id = excluded.source_exercise_id, exercise_id = excluded.exercise_id,
    due_at = excluded.due_at, reason = excluded.reason, interval_days = excluded.interval_days`)
    .run(review.skill_id, review.source_exercise_id, review.exercise_id, review.due_at, review.reason, review.interval_days);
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
  const { streak, bestStreak } = streaks(activityDays().map((day) => day.date));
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

export function setLessonKnown(key: string, known: boolean): void {
  if (known) db.prepare("INSERT INTO lesson_status (lesson_key, status, set_at) VALUES (?, 'known', ?) ON CONFLICT(lesson_key) DO UPDATE SET status = 'known', set_at = excluded.set_at").run(key, new Date().toISOString());
  else db.prepare('DELETE FROM lesson_status WHERE lesson_key = ?').run(key);
}

// ---- Backup, export, import ----

const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const BACKUP_KEEP = 14;
const EXPORT_TABLES = ['progress', 'xp_events', 'submissions', 'learning_state', 'bookmarks', 'project_evidence', 'reviews', 'review_log', 'notes', 'lesson_status', 'project_steps', 'project_workspaces'] as const;
const REQUIRED_TABLES: readonly string[] = ['progress', 'xp_events', 'submissions', 'learning_state'];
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
    if (!(table in doc.tables)) {
      if (REQUIRED_TABLES.includes(table)) throw Object.assign(new Error(`The export is missing the ${table} table.`), { status: 400 });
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
