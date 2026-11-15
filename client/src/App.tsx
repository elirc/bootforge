import { useEffect, useState, createContext, useContext, useCallback, useRef } from 'react';
import { Link, Outlet, useLocation, useNavigationType } from 'react-router-dom';
import { api, migrateChosenPath, migrateDismissals, type Stats } from './api';
import { useTheme } from './theme';
import { CommandPalette } from './components/CommandPalette';
// Eager on purpose: holds the scoped topbar rules for the settings gear as well as the lazy page's styles.
import './pages/settings.css';

const StatsContext = createContext<{ stats: Stats | null; refresh: () => void }>({
  stats: null,
  refresh: () => {},
});

export const useStats = () => useContext(StatsContext);

/** Primary destinations (C2). Playground and Settings live in the overflow menu. */
const NAV = [
  { to: '/', label: 'Today', short: 'Today', icon: '☀️' },
  { to: '/courses', label: 'Courses', short: 'Courses', icon: '📚' },
  { to: '/practice', label: 'Practice', short: 'Practice', icon: '🎯' },
  { to: '/progress', label: 'Progress', short: 'Progress', icon: '📊' },
  { to: '/notes', label: 'Notes', short: 'Notes', icon: '📝' },
];
const MORE = [
  { to: '/projects', label: 'Projects', icon: '🧱' },
  { to: '/playground', label: 'Playground', icon: '🧪' },
  { to: '/settings', label: 'Settings', icon: '⚙️' },
];
const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/** The overflow menu: Playground, Settings, search and the theme toggle. Used by the top bar and the phone tab bar. */
function MoreMenu({ variant, onSearch, active }: { variant: 'top' | 'tab'; onSearch: () => void; active: boolean }) {
  const [open, setOpen] = useState(false);
  const { theme, toggle } = useTheme();
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => { if (!ref.current?.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); buttonRef.current?.focus(); } };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>('.more-menu a, .more-menu button')?.focus());
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  return <div className={`more ${variant === 'tab' ? 'more-tab' : 'more-top'}`} ref={ref}>
    <button ref={buttonRef} type="button" className={variant === 'tab' ? `tab-link${active ? ' active' : ''}` : `nav-link more-button${active ? ' active' : ''}`}
      aria-haspopup="true" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
      {variant === 'tab' ? <><span className="tab-icon" aria-hidden="true">⋯</span><span className="tab-label">More</span></> : <>More <span aria-hidden="true">▾</span></>}
    </button>
    {open && <div className="more-menu" role="menu">
      {MORE.map((item) => <Link key={item.to} role="menuitem" to={item.to} className="more-item"><span aria-hidden="true">{item.icon}</span> {item.label}</Link>)}
      <button type="button" role="menuitem" className="more-item" onClick={() => { setOpen(false); onSearch(); }}><span aria-hidden="true">🔎</span> Search &amp; commands <kbd>{MAC ? '⌘K' : 'Ctrl+K'}</kbd></button>
      <button type="button" role="menuitem" className="more-item" onClick={() => { toggle(); setOpen(false); }}><span aria-hidden="true">{theme === 'dark' ? '☀️' : '🌙'}</span> {theme === 'dark' ? 'Light theme' : 'Dark theme'}</button>
    </div>}
  </div>;
}

export function Layout() {
  const { pathname } = useLocation();
  const { theme, toggle } = useTheme();
  const [stats, setStats] = useState<Stats | null>(null);
  const [palette, setPalette] = useState(false);
  const refresh = useCallback(() => {
    api.stats().then(setStats).catch(() => {});
  }, []);
  useEffect(() => { void Promise.all([migrateChosenPath(), migrateDismissals()]).finally(refresh); }, [refresh]);
  useEffect(() => {
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [refresh]);
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') { event.preventDefault(); setPalette((v) => !v); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const navigationType = useNavigationType();
  // Back/Forward (POP) keeps the browser's restored scroll position; only fresh navigations start at the top.
  useEffect(() => { if (navigationType !== 'POP') window.scrollTo(0, 0); }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  // Course and lesson pages belong to "Courses"; NavLink can't express that, so active state is computed by hand.
  const inCourse = /^\/(course|lesson)\//.test(pathname);
  const isActive = (to: string) =>
    to === '/' ? pathname === '/' : to === '/courses' ? pathname === '/courses' || inCourse : pathname === to || pathname.startsWith(`${to}/`);
  const moreActive = MORE.some((item) => isActive(item.to));
  const pct = stats ? Math.min(100, Math.round((stats.totalXp / stats.nextLevelXp) * 100)) : 0;
  const queue = stats?.queue;

  return (
    <StatsContext.Provider value={{ stats, refresh }}>
      {/* Focus <main> directly so the router never sees a #main hash navigation. */}
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a>
      <header className="topbar">
        <Link to="/" className="logo">
          ⚒ BootForge
        </Link>
        <nav className="topbar-nav" aria-label="Main navigation">
          {NAV.map(({ to, label }) => (
            <Link key={to} to={to} className={isActive(to) ? 'nav-link active' : 'nav-link'}
              aria-current={isActive(to) ? 'page' : undefined}>{label}</Link>
          ))}
          <MoreMenu variant="top" onSearch={() => setPalette(true)} active={moreActive} />
        </nav>
        <div className="spacer" />
        {stats && (
          <div className="statbar">
            {queue && <Link to="/" className="stat queue-stat" title="Today's queue: due reviews plus new exercises"
              aria-label={queue.cleared ? "Today's queue cleared" : `Today's queue ${Math.round(queue.progress * 100)} percent done`}>
              {queue.cleared ? '✓ Queue' : `📋 ${Math.round(queue.progress * 100)}%`}
            </Link>}
            <span className="stat" role="img" title={`Current streak — best ${stats.bestStreak} days`} aria-label={`${stats.streak} day streak, best ${stats.bestStreak} days`}>
              🔥 {stats.streak}d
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
        <div className="topbar-actions">
          <button className="btn ghost theme-toggle search-toggle" type="button" onClick={() => setPalette(true)}
            title={`Search and commands (${MAC ? '⌘K' : 'Ctrl+K'})`} aria-label="Search and commands" aria-keyshortcuts="Control+K Meta+K">
            <span aria-hidden="true">🔎</span>
          </button>
          <button className="btn ghost theme-toggle" type="button" onClick={toggle}
            title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
            {theme === 'dark' ? '☀️' : '🌙'}
          </button>
        </div>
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
            <span className="tab-icon" aria-hidden="true">{icon}</span>
            <span className="tab-label">{short}</span>
          </Link>
        ))}
        <MoreMenu variant="tab" onSearch={() => setPalette(true)} active={moreActive} />
      </nav>
      <CommandPalette open={palette} onClose={() => setPalette(false)} />
    </StatsContext.Provider>
  );
}
