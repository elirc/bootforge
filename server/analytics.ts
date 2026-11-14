// Item analytics (review D, R17): how each exercise behaves for the learner, so the bank can calibrate itself.
// Read-only: it queries the shared `db` handle from server/db.ts and never writes.
//
// BootForge has ONE learner, so "learners" are approximated by OCCASIONS: an occasion is the learner's first
// contact with an item on one calendar day (UTC). The first submission of each occasion is a "first try";
// later occasions are mostly reviews and practice sets returning to the item. Skill-check probes
// (context 'check') measure placement, not learning, and are left out of the first-try numbers.
// "Median attempts to pass" is the median, over occasions that reached a pass, of submissions up to and
// including the first pass that day.
import type express from 'express';
import { db } from './db.ts';
import { getExercise } from './content.ts';

export interface ItemStat {
  exerciseId: string;
  courseId: string;
  type: string | null;
  /** Submissions in total (including skill-check probes). */
  attempts: number;
  /** Days on which the learner submitted this item at least once (skill checks excluded). */
  occasions: number;
  /** Occasions whose first submission passed without help that day. */
  firstTryPasses: number;
  /** firstTryPasses / occasions, or null without occasions. */
  firstTryRate: number | null;
  /** Did the very first submission ever pass? null when never submitted outside skill checks. */
  firstEverPass: boolean | null;
  hintsUsed: number;
  revealed: boolean;
  /** Median submissions until the first pass of an occasion (occasions that passed); null if never passed. */
  medianAttemptsToPass: number | null;
  /** Occasions that never reached a pass. */
  unresolvedOccasions: number;
  skillCheckAttempts: number;
  lastSubmittedAt: string | null;
}

export interface ItemStatsReport {
  generatedAt: string;
  method: string;
  items: ItemStat[];
  totals: { items: number; attempts: number; occasions: number; firstTryRate: number | null };
}

interface SubmissionRow { exercise_id: string; submitted_at: string; pass: number; assisted: number; context: string | null }
interface ProgressRow { exercise_id: string; attempts: number; hints_used: number; revealed: number }

export const ITEM_STATS_METHOD = 'One learner: an occasion is the first contact with an item on one UTC day; first-try rate = occasions whose first submission passed unassisted / occasions. Skill-check probes are excluded from occasions.';

function columns(table: string): Set<string> {
  return new Set((db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name));
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Per-exercise statistics from the submissions and progress tables. `courseId` limits the report to one course. */
export function itemStats({ courseId }: { courseId?: string } = {}): ItemStatsReport {
  const subCols = columns('submissions');
  const context = subCols.has('context') ? 'context' : 'NULL AS context';
  const where = courseId ? 'WHERE exercise_id LIKE ? ESCAPE \'\\\'' : '';
  const like = courseId ? [`${courseId.replace(/[\\%_]/g, (c) => `\\${c}`)}/%`] : [];
  const rows = db.prepare(`SELECT exercise_id, submitted_at, pass, assisted, ${context} FROM submissions ${where} ORDER BY exercise_id, id`).all(...like) as unknown as SubmissionRow[];
  const progressCols = columns('progress');
  const progress = new Map<string, ProgressRow>();
  const progressSql = `SELECT exercise_id, attempts, ${progressCols.has('hints_used') ? 'hints_used' : '0 AS hints_used'}, ${progressCols.has('revealed') ? 'revealed' : '0 AS revealed'} FROM progress ${where}`;
  for (const p of db.prepare(progressSql).all(...like) as unknown as ProgressRow[]) progress.set(p.exercise_id, p);

  const byItem = new Map<string, SubmissionRow[]>();
  for (const r of rows) {
    const list = byItem.get(r.exercise_id) ?? [];
    list.push(r);
    byItem.set(r.exercise_id, list);
  }
  for (const id of progress.keys()) if (!byItem.has(id)) byItem.set(id, []);

  const items: ItemStat[] = [];
  for (const [exerciseId, subs] of byItem) {
    const learning = subs.filter((s) => s.context !== 'check');
    const days = new Map<string, SubmissionRow[]>();
    for (const s of learning) {
      const day = s.submitted_at.slice(0, 10);
      const list = days.get(day) ?? [];
      list.push(s);
      days.set(day, list);
    }
    let firstTryPasses = 0;
    let unresolved = 0;
    const toPass: number[] = [];
    for (const list of days.values()) {
      if (list[0].pass && !list[0].assisted) firstTryPasses++;
      const firstPass = list.findIndex((s) => s.pass);
      if (firstPass >= 0) toPass.push(firstPass + 1);
      else unresolved++;
    }
    const p = progress.get(exerciseId);
    const ex = getExercise(exerciseId);
    items.push({
      exerciseId,
      courseId: exerciseId.split('/')[0],
      type: ex?.type ?? null,
      attempts: subs.length,
      occasions: days.size,
      firstTryPasses,
      firstTryRate: days.size ? firstTryPasses / days.size : null,
      firstEverPass: learning.length ? Boolean(learning[0].pass && !learning[0].assisted) : null,
      hintsUsed: p?.hints_used ?? 0,
      revealed: Boolean(p?.revealed),
      medianAttemptsToPass: median(toPass),
      unresolvedOccasions: unresolved,
      skillCheckAttempts: subs.length - learning.length,
      lastSubmittedAt: subs.length ? subs[subs.length - 1].submitted_at : null,
    });
  }
  items.sort((a, b) => a.exerciseId.localeCompare(b.exerciseId));
  const occasions = items.reduce((n, i) => n + i.occasions, 0);
  const firsts = items.reduce((n, i) => n + i.firstTryPasses, 0);
  return {
    generatedAt: new Date().toISOString(),
    method: ITEM_STATS_METHOD,
    items,
    totals: { items: items.length, attempts: items.reduce((n, i) => n + i.attempts, 0), occasions, firstTryRate: occasions ? firstsRate(firsts, occasions) : null },
  };
}

const firstsRate = (passes: number, occasions: number) => Math.round((1000 * passes) / occasions) / 1000;

/** Items to look at: enough occasions and a first-try rate that says too easy or too hard (tools/item-report.mjs). */
export function flaggedItems(report: ItemStatsReport, { minOccasions = 10, high = 0.95, low = 0.15 } = {}) {
  return report.items
    .filter((i) => i.occasions >= minOccasions && i.firstTryRate !== null && (i.firstTryRate > high || i.firstTryRate < low))
    .map((i) => ({ ...i, flag: (i.firstTryRate as number) > high ? 'too-easy' as const : 'too-hard' as const }));
}

/** GET /api/item-stats[?course=<id>] → ItemStatsReport. */
export function registerItemStats(app: express.Express): void {
  app.get('/api/item-stats', (req, res) => {
    const course = typeof req.query.course === 'string' && /^[a-z0-9-]+$/.test(req.query.course) ? req.query.course : undefined;
    res.json(itemStats({ courseId: course }));
  });
}
