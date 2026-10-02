import { useEffect, useState, createContext, useContext, useCallback } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { api, type Stats } from './api';

const StatsContext = createContext<{ stats: Stats | null; refresh: () => void }>({
  stats: null,
  refresh: () => {},
});

export const useStats = () => useContext(StatsContext);

export function Layout() {
  const [stats, setStats] = useState<Stats | null>(null);
  const refresh = useCallback(() => {
    api.stats().then(setStats).catch(() => {});
  }, []);
  useEffect(refresh, [refresh]);

  const pct = stats ? Math.min(100, Math.round((stats.totalXp / stats.nextLevelXp) * 100)) : 0;

  return (
    <StatsContext.Provider value={{ stats, refresh }}>
      <header className="topbar">
        <Link to="/" className="logo">
          ⚒ BootForge
        </Link>
        <Link to="/playground" className="nav-link">
          Playground
        </Link>
        <div className="spacer" />
        {stats && (
          <div className="statbar">
            <span className="stat" title="Current streak">
              🔥 {stats.streak}d
            </span>
            <span className="stat" title="Exercises solved">
              ✅ {stats.solved}/{stats.totalExercises}
            </span>
            <span className="stat level" title={`${stats.totalXp} XP — next level at ${stats.nextLevelXp}`}>
              Lv {stats.level}
              <span className="xpbar">
                <span className="xpfill" style={{ width: `${pct}%` }} />
              </span>
              {stats.totalXp} XP
            </span>
          </div>
        )}
      </header>
      <main className="main">
        <Outlet />
      </main>
    </StatsContext.Provider>
  );
}
