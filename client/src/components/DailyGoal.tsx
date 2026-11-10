import { useEffect, useId, useState } from 'react';
import { api, errMsg, DAILY_GOALS } from '../api';
import { useStats } from '../App';
import { ProgressRing } from './CourseBits';

/**
 * Today's XP against the daily goal, as a ring, with a picker to change the goal.
 * Pass `todayXp`/`dailyGoal` when the page already has them (Today does); otherwise the shared stats are used.
 */
export function DailyGoal({ todayXp, dailyGoal, onChange }: { todayXp?: number; dailyGoal?: number; onChange?: (goal: number) => void }) {
  const { stats, refresh } = useStats();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  // The picked value shows immediately; the refetch catches up afterwards.
  const [picked, setPicked] = useState<number | null>(null);
  const selectId = useId();
  const serverGoal = dailyGoal ?? stats?.dailyGoal;
  const today = todayXp ?? stats?.todayXp ?? 0;
  // Once the server value changes (our save landed, or another screen changed it), it wins.
  useEffect(() => { setPicked(null); }, [serverGoal]);
  if (serverGoal === undefined) return null;
  const goal = picked ?? serverGoal;
  const met = goal > 0 && today >= goal;

  const change = async (next: number) => {
    setSaving(true);
    setError('');
    setPicked(next);
    try { await api.setDailyGoal(next); refresh(); onChange?.(next); }
    catch (e) { setPicked(null); setError(errMsg(e)); }
    finally { setSaving(false); }
  };

  return <div className={`daily-goal${goal ? '' : ' is-off'}`}>
    {goal > 0 && <ProgressRing value={today} max={goal} size={46} stroke={5}
      label={`Daily goal: ${Math.min(today, goal)} of ${goal} XP`}>{met ? '✓' : `${Math.min(99, Math.round((today / goal) * 100))}%`}</ProgressRing>}
    <div className="daily-goal-text">
      <strong className="daily-goal-count">{goal > 0 ? <>{today.toLocaleString()} / {goal.toLocaleString()} XP{met && <span className="daily-goal-met"> · goal met</span>}</> : <>{today.toLocaleString()} XP today</>}</strong>
      <span className="daily-goal-picker muted small">
        <label htmlFor={selectId}>{goal > 0 ? 'Daily goal' : 'Set a daily goal'}</label>
        <select id={selectId} value={goal} aria-disabled={saving || undefined}
          onChange={(e) => { if (!saving) void change(Number(e.target.value)); }}>
          {DAILY_GOALS.map((g) => <option key={g} value={g}>{g === 0 ? 'Off' : `${g} XP`}</option>)}
        </select>
      </span>
      {error && <span className="error small" role="alert">Could not save the goal: {error}</span>}
    </div>
  </div>;
}
