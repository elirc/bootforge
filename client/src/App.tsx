import { useEffect, useState, createContext, useContext, useCallback } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { api, type Stats } from './api';
import { useTheme } from './theme';

const StatsContext = createContext<{ stats: Stats | null; refresh: () => void }>({
  stats: null,
  refresh: () => {},
});

export const useStats = () => useContext(StatsContext);

const NAV = [
  { to: '/', label: 'Courses', short: 'Courses', icon: '📚' },
  { to: '/learning', label: 'My learning', short: 'Learning', icon: '🎓' },
  { to: '/practice', label: 'Practice', short: 'Practice', icon: '🎯' },
  { to: '/study', label: 'Study modes', short: 'Study', icon: '🧠' },
  { to: '/stats', label: 'Stats', short: 'Stats', icon: '📊' },
  { to: '/playground', label: 'Playground', short: 'Play', icon: '🧪' },
];

export function Layout() {
  const { pathname } = useLocation();
  const { theme, toggle } = useTheme();
  const [stats, setStats] = useState<Stats | null>(null);
  const refresh = useCallback(() => {
    api.stats().then(setStats).catch(() => {});
  }, []);
  useEffect(refresh, [refresh]);
  useEffect(() => {
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [refresh]);
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  const inCourse = /^\/(course|lesson)\//.test(pathname);
  const pct = stats ? Math.min(100, Math.round((stats.totalXp / stats.nextLevelXp) * 100)) : 0;

  return (
    <StatsContext.Provider value={{ stats, refresh }}>
      <header className="topbar">
        <Link to="/" className="logo">
          ⚒ BootForge
        </Link>
        <nav className="topbar-nav" aria-label="Main navigation">
          {NAV.map(({ to, label }) => <NavLink key={to} to={to} end={to === '/'} className="nav-link">{label}</NavLink>)}
        </nav>
        <div className="spacer" />
        {stats && (
          <div className="statbar">
            <span className="stat" role="img" title={`Current streak — best ${stats.bestStreak} days`} aria-label={`${stats.streak} day streak, best ${stats.bestStreak} days`}>
              🔥 {stats.streak}d
            </span>
            <span className="stat" role="img" title="Exercises solved" aria-label={`${stats.solved} of ${stats.totalExercises} exercises solved`}>
              ✅ {stats.solved}/{stats.totalExercises}
            </span>
            <span className="stat level" role="img" title={`${stats.totalXp} XP — next level at ${stats.nextLevelXp}`} aria-label={`Level ${stats.level}, ${stats.totalXp} XP, next level at ${stats.nextLevelXp}`}>
              Lv {stats.level}
              <span className="xpbar">
                <span className="xpfill" style={{ width: `${pct}%` }} />
              </span>
              {stats.totalXp} XP
            </span>
          </div>
        )}
        <button className="btn ghost theme-toggle" type="button" onClick={toggle}
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
          {theme === 'dark' ? '☀' : '🌙'}
        </button>
      </header>
      <main className="main">
        <Outlet />
      </main>
      {/* Phone-width replacement for .topbar-nav; CSS shows exactly one of the two. */}
      <nav className="bottom-nav" aria-label="Primary">
        {NAV.map(({ to, label, short, icon }) => (
          <NavLink key={to} to={to} end={to === '/'} aria-label={short === label ? undefined : label}
            className={({ isActive }) => isActive || (to === '/' && inCourse) ? 'tab-link active' : 'tab-link'}>
            <span className="tab-icon" aria-hidden="true">{icon}</span>
            <span className="tab-label">{short}</span>
          </NavLink>
        ))}
      </nav>
    </StatsContext.Provider>
  );
}
