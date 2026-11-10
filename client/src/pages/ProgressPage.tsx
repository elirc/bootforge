import { useEffect, useRef } from 'react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { useTitle } from '../title';
import { Icon, type IconName } from '../icons';
import { OverviewSection, AchievementsSection } from './StatsPage';
import { SkillsSection, ReviewsSection, LibrarySection } from './LearningPage';
import { Settings } from '../components/Settings';
import './stats.css';

const TABS: { id: string; label: string; icon: IconName }[] = [
  { id: 'overview', label: 'Overview', icon: 'progress' },
  { id: 'skills', label: 'Skills', icon: 'skills' },
  { id: 'reviews', label: 'Reviews', icon: 'review' },
  { id: 'achievements', label: 'Achievements', icon: 'badge' },
  { id: 'library', label: 'Library', icon: 'library' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
];
/** Old My learning anchors; both now live on the Library tab. */
const LIBRARY_HASHES = ['#bookmarks', '#project-evidence'];

/** One page for everything about the learner's progress; the tab is in ?tab= so Back and bookmarks work. */
export function ProgressPage() {
  const [params] = useSearchParams();
  const { hash } = useLocation();
  const requested = params.get('tab') ?? 'overview';
  const tab = TABS.find((t) => t.id === requested) ?? TABS[0];
  useTitle(tab.id === 'overview' ? 'Progress' : `${tab.label} · Progress`);

  // Keep the selected tab visible in the sideways-scrolling tab row on phones (only the row scrolls).
  const tabsRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const row = tabsRef.current;
    const current = row?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!row || !current || row.scrollWidth <= row.clientWidth) return;
    const r = row.getBoundingClientRect(), c = current.getBoundingClientRect();
    if (c.left < r.left) row.scrollLeft -= r.left - c.left + 8;
    else if (c.right > r.right) row.scrollLeft += c.right - r.right + 8;
  }, [tab.id]);

  // /learning#bookmarks arrives as ?tab=skills#bookmarks: send old anchors to the tab that has them.
  if (LIBRARY_HASHES.includes(hash) && tab.id !== 'library') {
    const next = new URLSearchParams(params);
    next.set('tab', 'library');
    return <Navigate to={{ pathname: '/progress', search: `?${next}`, hash }} replace />;
  }

  return <div className="progress-page">
    <h1>Progress</h1>
    <nav className="progress-tabs" aria-label="Progress sections" ref={tabsRef}>
      {TABS.map((t) => <Link key={t.id} to={t.id === 'overview' ? '/progress' : `/progress?tab=${t.id}`}
        className={t.id === tab.id ? 'progress-tab active' : 'progress-tab'} aria-current={t.id === tab.id ? 'page' : undefined}>
        <Icon name={t.icon} size={16} />{t.label}
      </Link>)}
    </nav>
    <div className="progress-panel">
      {tab.id === 'overview' && <OverviewSection />}
      {tab.id === 'skills' && <SkillsSection />}
      {tab.id === 'reviews' && <ReviewsSection />}
      {tab.id === 'achievements' && <AchievementsSection />}
      {tab.id === 'library' && <LibrarySection />}
      {tab.id === 'settings' && <Settings />}
    </div>
  </div>;
}
