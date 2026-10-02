import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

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

export function recordAttempt(exerciseId: string): void {
  db.prepare(
    `INSERT INTO progress (exercise_id, attempts) VALUES (?, 1)
     ON CONFLICT(exercise_id) DO UPDATE SET attempts = attempts + 1`
  ).run(exerciseId);
}

/** Marks solved; returns xp awarded (0 if already solved/revealed). */
export function recordSolve(exerciseId: string, xp: number): number {
  const row = db
    .prepare(`SELECT status FROM progress WHERE exercise_id = ?`)
    .get(exerciseId) as { status: string } | undefined;
  if (row && row.status !== 'attempted') return 0;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO progress (exercise_id, status, attempts, solved_at) VALUES (?, 'solved', 1, ?)
     ON CONFLICT(exercise_id) DO UPDATE SET status = 'solved', solved_at = ?`
  ).run(exerciseId, now, now);
  db.prepare(`INSERT INTO xp_events (ts, exercise_id, xp) VALUES (?, ?, ?)`).run(
    now,
    exerciseId,
    xp
  );
  return xp;
}

export function recordReveal(exerciseId: string): void {
  const row = db
    .prepare(`SELECT status FROM progress WHERE exercise_id = ?`)
    .get(exerciseId) as { status: string } | undefined;
  if (row?.status === 'solved') return;
  db.prepare(
    `INSERT INTO progress (exercise_id, status, attempts) VALUES (?, 'revealed', 0)
     ON CONFLICT(exercise_id) DO UPDATE SET status = 'revealed'`
  ).run(exerciseId);
}

export interface ProgressRow {
  exercise_id: string;
  status: string;
  attempts: number;
  solved_at: string | null;
}

export function allProgress(): ProgressRow[] {
  return db.prepare(`SELECT * FROM progress`).all() as unknown as ProgressRow[];
}

export function stats() {
  const totalXp =
    (db.prepare(`SELECT COALESCE(SUM(xp), 0) AS t FROM xp_events`).get() as { t: number }).t;
  const solved =
    (db.prepare(`SELECT COUNT(*) AS c FROM progress WHERE status = 'solved'`).get() as {
      c: number;
    }).c;
  // Streak: consecutive days (ending today or yesterday) with at least one solve.
  const days = (
    db.prepare(`SELECT DISTINCT substr(ts, 1, 10) AS d FROM xp_events ORDER BY d DESC`).all() as {
      d: string;
    }[]
  ).map((r) => r.d);
  let streak = 0;
  if (days.length > 0) {
    const today = new Date();
    const dayStr = (offset: number) => {
      const d = new Date(today);
      d.setDate(d.getDate() - offset);
      return d.toISOString().slice(0, 10);
    };
    let offset = days[0] === dayStr(0) ? 0 : days[0] === dayStr(1) ? 1 : -1;
    if (offset >= 0) {
      for (const d of days) {
        if (d === dayStr(offset)) {
          streak++;
          offset++;
        } else break;
      }
    }
  }
  const level = Math.floor(Math.sqrt(totalXp / 50)) + 1;
  const nextLevelXp = 50 * level * level;
  return { totalXp, solved, streak, level, nextLevelXp };
}
