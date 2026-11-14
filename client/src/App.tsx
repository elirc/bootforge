import { useEffect, useState, createContext, useContext, useCallback, useRef } from 'react';
import { Link, Outlet, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { api, type Stats } from './api';
import { useTheme } from './theme';
import { ToastProvider } from './components/Toasts';
import { CommandPalette } from './components/CommandPalette';
import { applyPrefs } from './components/Settings';
import { Icon, type IconName } from './icons';

const StatsContext = createContext<{ stats: Stats | null; refresh: () => void }>({
  stats: null,
  refresh: () => {},
});

export const useStats = () => useContext(StatsContext);

const NAV: { to: string; label: string; short: string; icon: IconName }[] = [
  { to: '/', label: 'Today', short: 'Today', icon: 'today' },
  { to: '/courses', label: 'Path', short: 'Path', icon: 'path' },
  { to: '/practice', label: 'Practice', short: 'Practice', icon: 'practice' },
  { to: '/projects', label: 'Projects', short: 'Projects', icon: 'projects' },
  { to: '/progress', label: 'Progress', short: 'Progress', icon: 'progress' },
  { to: '/playground', label: 'Playground', short: 'Play', icon: 'playground' },
];

const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/** Typing targets where "/" is a character, not the search shortcut. */
function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || !el.tagName) return false;
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || Boolean(el.closest?.('.cm-editor'));
}

/** Today's XP toward the daily goal as a small ring. */
function GoalRing({ value, goal }: { value: number; goal: number }) {
  const r = 7;
  const c = 2 * Math.PI * r;
  const share = Math.min(1, goal ? value / goal : 0);
  return <svg className="goal-ring" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" focusable="false">
    <circle className="goal-ring-track" cx="9" cy="9" r={r} />
    <circle className="goal-ring-fill" cx="9" cy="9" r={r} strokeDasharray={c} strokeDashoffset={c * (1 - share)} transform="rotate(-90 9 9)" />
  </svg>;
}

// Editor font size and the motion override live in localStorage; apply them before the first render.
applyPrefs();

export function Layout() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const { theme, toggle } = useTheme();
  const [stats, setStats] = useState<Stats | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  const openPalette = () => { setPaletteQuery(''); setPaletteOpen(true); };
  const searchButton = useRef<HTMLButtonElement>(null);
  const refresh = useCallback(() => {
    api.stats().then(setStats).catch(() => {});
  }, []);
  useEffect(refresh, [refresh]);
  useEffect(() => {
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [refresh]);
  const navigationType = useNavigationType();
  // Back/Forward (POP) keeps the browser's restored scroll position; only fresh navigations start at the top.
  useEffect(() => { if (navigationType !== 'POP') window.scrollTo(0, 0); }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ctrl+K / Cmd+K anywhere, and "/" when not typing, open the search palette.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); return; }
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !isTypingTarget(e.target)) { e.preventDefault(); openPalette(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // The Path page no longer has a search box of its own: an old /courses?q=… link opens the palette with that query.
  useEffect(() => {
    if (pathname !== '/courses') return;
    const params = new URLSearchParams(search);
    const q = params.get('q');
    if (q === null) return;
    params.delete('q');
    const rest = params.toString();
    navigate({ pathname, search: rest ? `?${rest}` : '' }, { replace: true });
    if (q.trim()) { setPaletteQuery(q); setPaletteOpen(true); }
  }, [pathname, search, navigate]);

  // Course and lesson pages belong to "Path" (/courses); the key-skills page (/skills) belongs to "Progress", which
  // links it from its Skills tab (a seventh tab would crowd the phone tab bar). NavLink can't express that, so active
  // state is computed by hand.
  const inCourse = /^\/(course|lesson)\//.test(pathname);
  const isActive = (to: string) =>
    to === '/' ? pathname === '/' : to === '/courses' ? pathname === '/courses' || inCourse
      : to === '/progress' ? pathname === '/progress' || pathname === '/skills' || pathname.startsWith('/skills/')
        : pathname === to || pathname.startsWith(`${to}/`);
  const pct = stats ? Math.min(100, Math.round((stats.totalXp / stats.nextLevelXp) * 100)) : 0;
  const goal = stats?.dailyGoal ?? 0;
  const todayXp = stats?.todayXp ?? 0;
  const goalMet = goal > 0 && todayXp >= goal;
  const shortcut = MAC ? '⌘K' : 'Ctrl K';

  return (
    <StatsContext.Provider value={{ stats, refresh }}>
    <ToastProvider>
      {/* Focus <main> directly so the router never sees a #main hash navigation. */}
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a>
      <header className="topbar">
        <Link to="/" className="logo">
          <Icon name="logo" size={20} className="logo-mark" /> BootForge
        </Link>
        <nav className="topbar-nav" aria-label="Main navigation">
          {NAV.map(({ to, label }) => (
            <Link key={to} to={to} className={isActive(to) ? 'nav-link active' : 'nav-link'}
              aria-current={isActive(to) ? 'page' : undefined}>{label}</Link>
          ))}
        </nav>
        <div className="spacer" />
        {stats && (
          <div className="statbar">
            <span className="stat streak" role="img" title={`Current streak, best ${stats.bestStreak} days`} aria-label={`${stats.streak} day streak, best ${stats.bestStreak} days`}>
              <Icon name="flame" size={16} /> {stats.streak}d
            </span>
            {goal > 0 && (
              <Link to="/progress?tab=settings" className={goalMet ? 'stat daily-goal-stat met' : 'stat daily-goal-stat'}
                title={goalMet ? `Daily goal met: ${todayXp} of ${goal} XP today` : `Daily goal: ${todayXp} of ${goal} XP today`}
                aria-label={`Daily goal: ${todayXp} of ${goal} XP today${goalMet ? ', met' : ''}. Change the goal in settings`}>
                <GoalRing value={todayXp} goal={goal} /> {goalMet ? <>Goal met<span className="goal-extra"> · {todayXp.toLocaleString()} XP today</span></> : `${todayXp}/${goal} XP`}
              </Link>
            )}
            <span className="stat level" role="img" title={`${stats.totalXp} XP, next level at ${stats.nextLevelXp}`} aria-label={`Level ${stats.level}, ${stats.totalXp} XP, next level at ${stats.nextLevelXp}`}>
              Lv {stats.level}
              <span className="xpbar">
                <span className="xpfill" style={{ width: `${pct}%` }} />
              </span>
              {stats.totalXp} XP
            </span>
          </div>
        )}
        <button ref={searchButton} className="btn ghost search-trigger" type="button" onClick={openPalette}
          aria-haspopup="dialog" aria-expanded={paletteOpen} aria-keyshortcuts="Control+K Meta+K /" aria-label="Search lessons and commands" title={`Search (${shortcut} or /)`}>
          <Icon name="search" size={18} /><span className="search-label" aria-hidden="true">Search</span><kbd className="search-kbd" aria-hidden="true">{shortcut}</kbd>
        </button>
        <button className="btn ghost theme-toggle" type="button" onClick={toggle}
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
        </button>
      </header>
      <main className="main" id="main" tabIndex={-1}>
        <Outlet />
      </main>
      {/* Phone-width replacement for .topbar-nav; CSS shows exactly one of the two. */}
      <nav className="bottom-nav" aria-label="Primary">
        {NAV.map(({ to, label, short, icon }) => (
          <Link key={to} to={to} aria-label={short === label ? undefined : label}
            className={isActive(to) ? 'tab-link active' : 'tab-link'}
            aria-current={isActive(to) ? 'page' : undefined}>
            <Icon name={icon} size={22} className="tab-icon" />
            <span className="tab-label">{short}</span>
          </Link>
        ))}
      </nav>
      {paletteOpen && <CommandPalette initialQuery={paletteQuery} onClose={() => setPaletteOpen(false)} />}
    </ToastProvider>
    </StatsContext.Provider>
  );
}
