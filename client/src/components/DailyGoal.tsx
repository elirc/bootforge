import { useState } from 'react';
import { api, errMsg, DAILY_NEW_OPTIONS, type DailyQueue } from '../api';
import { useStats } from '../App';
import './daily-goal.css';

/** A circular progress ring: the share of today's queue that is done (0..1). */
export function QueueRing({ progress, size = 56, label }: { progress: number; size?: number; label: string }) {
  const pct = Math.max(0, Math.min(100, Math.round((Number.isFinite(progress) ? progress : 0) * 100)));
  const stroke = Math.max(4, Math.round(size / 9));
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  return <span className={`queue-ring${pct >= 100 ? ' done' : ''}`} role="progressbar" aria-label={label}
    aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} style={{ width: size, height: size }}>
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle className="queue-ring-track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} fill="none" />
      <circle className="queue-ring-fill" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} fill="none"
        strokeDasharray={circumference} strokeDashoffset={circumference * (1 - pct / 100)}
        transform={`rotate(-90 ${size / 2} ${size / 2})`} strokeLinecap="round" />
    </svg>
    <span className="queue-ring-text" aria-hidden="true">{pct >= 100 ? '✓' : `${pct}%`}</span>
  </span>;
}

/** Items in today's queue (cleared + still due + new target) and how many are done. */
export function queueCounts(queue: DailyQueue) {
  const total = queue.reviewsCleared + queue.reviewsDue + queue.rereadsDue + queue.newTarget;
  const done = queue.reviewsCleared + Math.min(queue.newDone, queue.newTarget);
  return { total, done };
}

/** Today's queue (due reviews + N new exercises) as a ring, with a picker for N. XP is shown as flavour only. */
export function DailyGoal({ compact = false, queue: override, onChange }: { compact?: boolean; queue?: DailyQueue; onChange?: () => void }) {
  const { stats, refresh } = useStats();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  // The picked value shows immediately; the stats refresh catches up afterwards.
  const [picked, setPicked] = useState<number | null>(null);
  const queue = override ?? stats?.queue;
  if (!queue) return null;
  const target = picked ?? queue.newTarget;
  const shown = { ...queue, newTarget: target };
  const { total, done } = queueCounts(shown);
  const cleared = queue.cleared && picked === null;
  const progress = cleared ? 1 : total ? done / total : 1;

  const change = async (next: number) => {
    setSaving(true);
    setError('');
    setPicked(next);
    try { await api.setDailyNew(next); refresh(); onChange?.(); setPicked(null); }
    catch (e) { setPicked(null); setError(errMsg(e)); }
    finally { setSaving(false); }
  };

  return <div className={`daily-goal${compact ? ' compact' : ''}`}>
    <div className="daily-goal-main">
      <QueueRing progress={progress} size={compact ? 44 : 64} label="Today's queue" />
      <div className="daily-goal-text">
        <span className="field-label">Today's queue</span>
        <strong role="status">{cleared ? 'Queue cleared ✓' : `${done} of ${total} done`}</strong>
        <span className="muted small">Reviews: {queue.reviewsDue} due · {queue.reviewsCleared} cleared{queue.rereadsDue ? ` · ${queue.rereadsDue} to re-read` : ''}</span>
        <span className="muted small">New: {Math.min(queue.newDone, target)} / {target}{queue.newDone > target ? ` (+${queue.newDone - target} extra)` : ''}</span>
        {queue.todayXp > 0 && <span className="muted small daily-goal-xp">+{queue.todayXp.toLocaleString()} XP today</span>}
      </div>
    </div>
    <label className="muted small daily-goal-picker">
      New exercises per day{' '}
      <select className="text-input" value={target} disabled={saving} onChange={(e) => void change(Number(e.target.value))}>
        {DAILY_NEW_OPTIONS.map((n) => <option key={n} value={n}>{n === 0 ? 'Reviews only' : n}</option>)}
      </select>
    </label>
    {error && <p className="error small" role="alert">Could not save the goal: {error}</p>}
  </div>;
}
