import { useState } from 'react';
import { api, errMsg, DAILY_GOALS } from '../api';
import { useStats } from '../App';

/** Today's XP against an optional daily goal, with a picker to change the goal. */
export function DailyGoal() {
  const { stats, refresh } = useStats();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  // The picked value shows immediately; the stats refresh catches up afterwards.
  const [picked, setPicked] = useState<number | null>(null);
  if (!stats) return null;
  const goal = picked ?? stats.dailyGoal ?? 0;
  const today = stats.todayXp ?? 0;
  const pct = goal ? Math.min(100, Math.round((today / goal) * 100)) : 0;
  const met = goal > 0 && today >= goal;

  const change = async (next: number) => {
    setSaving(true);
    setError('');
    setPicked(next);
    try { await api.setDailyGoal(next); refresh(); }
    catch (e) { setPicked(null); setError(errMsg(e)); }
    finally { setSaving(false); }
  };

  return <div className="daily-goal">
    <div className="daily-goal-head">
      <span className="field-label">Today</span>
      <label className="muted small daily-goal-picker">
        Daily goal{' '}
        <select className="text-input" value={goal} disabled={saving}
          onChange={(e) => void change(Number(e.target.value))}>
          {DAILY_GOALS.map((g) => <option key={g} value={g}>{g === 0 ? 'Off' : `${g} XP`}</option>)}
        </select>
      </label>
    </div>
    {goal > 0 ? <>
      <div className="progress-row">
        <span className="xpbar wide" role="progressbar" aria-label="Daily goal progress" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(today, goal)}>
          <span className="xpfill" style={{ width: `${pct}%` }} />
        </span>
        <span className="small"><strong>{today.toLocaleString()}</strong> / {goal.toLocaleString()} XP</span>
      </div>
      <p className="muted small daily-goal-note" role="status">{met ? 'Goal met for today. Nice work.' : `${(goal - today).toLocaleString()} XP to go. A quick practice drill usually covers it.`}</p>
    </> : <p className="muted small daily-goal-note">{today.toLocaleString()} XP earned today. Set a goal to build a steady habit.</p>}
    {error && <p className="error small" role="alert">Could not save the goal: {error}</p>}
  </div>;
}
