import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errMsg, type ActivityStats, type Achievement } from '../api';
import { METHODS } from '../../../shared/tracks';
import { useTitle } from '../title';
import { ProgressTabs } from './ProgressPage';
import './stats.css';
import './progress.css';

const WEEKS = 52;
const DIFFICULTY = { 1: 'Warmups', 2: 'Standard drills', 3: 'Challenges' } as const;
const TYPES: Record<string, string> = Object.fromEntries(METHODS.map((m) => [m.type, `${m.icon} ${m.label}`]));
/** Types are listed in the shared METHODS order, matching Study modes and the practice type filter. */
const methodRank = (type: string) => { const i = METHODS.findIndex((m) => m.type === type); return i < 0 ? METHODS.length : i; };
const CATEGORIES: { id: Achievement['category']; title: string }[] = [
  { id: 'milestones', title: 'Milestones' }, { id: 'mastery', title: 'Mastery' },
  { id: 'consistency', title: 'Consistency' }, { id: 'coverage', title: 'Coverage' },
];

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Heatmap intensity by XP, so a d3 challenge weighs more than a flashcard flip (F18). */
const level = (xp: number, solves: number) => xp <= 0 ? (solves > 0 ? 1 : 0) : xp <= 20 ? 1 : xp <= 60 ? 2 : xp <= 150 ? 3 : 4;
const pct = (part: number, whole: number) => whole ? Math.round(part / whole * 100) : 0;

type Day = ActivityStats['days'][number] & { reviews?: number };

function Heatmap({ days, showReviews }: { days: Day[]; showReviews: boolean }) {
  const { weeks, months, total, activeInRange, reviewTotal } = useMemo(() => {
    const byDate = new Map<string, Day>(days.map((day) => [day.date, day]));
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    const start = new Date(today);
    start.setDate(start.getDate() - (WEEKS - 1) * 7 - start.getDay()); // a Sunday, so rows are weekdays
    const weeks: { date: string; solves: number; xp: number; reviews: number; future: boolean }[][] = [];
    const months: { week: number; label: string }[] = [];
    let total = 0;
    let activeInRange = 0;
    let reviewTotal = 0;
    for (let w = 0; w < WEEKS; w++) {
      const week = [];
      for (let d = 0; d < 7; d++) {
        const date = new Date(start);
        date.setDate(start.getDate() + w * 7 + d);
        const key = dayKey(date);
        const entry = byDate.get(key);
        const future = date > today;
        if (!future && entry) { total += entry.solves; activeInRange++; reviewTotal += entry.reviews ?? 0; }
        week.push({ date: key, solves: future ? 0 : entry?.solves ?? 0, xp: future ? 0 : entry?.xp ?? 0, reviews: future ? 0 : entry?.reviews ?? 0, future });
        if (date.getDate() === 1 || (w === 0 && d === 0)) months.push({ week: w, label: date.toLocaleDateString(undefined, { month: 'short' }) });
      }
      weeks.push(week);
    }
    // The partial first month's label would collide with the next one.
    if (months.length > 1 && months[1].week - months[0].week < 3) months.shift();
    return { weeks, months, total, activeInRange, reviewTotal };
  }, [days]);
  // On narrow screens the year scrolls sideways; start at the most recent weeks (before paint, so the oldest weeks never flash).
  const scrollRef = useRef<HTMLDivElement>(null);
  // Whether the view is at the newest week; a manual scroll back through the year turns it off.
  const pinned = useRef(true);
  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollLeft = scrollRef.current.scrollWidth;
    pinned.current = true;
  }, [weeks]);
  // Re-pin after a resize or rotation changes the visible width, unless the learner scrolled away.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => { pinned.current = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2; };
    el.addEventListener('scroll', onScroll, { passive: true });
    const observer = typeof ResizeObserver === 'undefined' ? null
      : new ResizeObserver(() => { if (pinned.current) el.scrollLeft = el.scrollWidth; });
    observer?.observe(el);
    return () => { el.removeEventListener('scroll', onScroll); observer?.disconnect(); };
  }, []);
  const todayKey = dayKey(new Date());
  const recent = weeks.flat().filter((day) => !day.future).slice(-7);
  const busiest = weeks.flat().reduce<{ date: string; solves: number } | null>((best, day) => !day.future && day.solves > (best?.solves ?? 0) ? day : best, null);

  return <div className="heatmap-wrap">
    <div className="heatmap-scroll" ref={scrollRef}>
      <div className="heatmap-months" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${WEEKS}, var(--cell))` }}>
        {months.map((month, i) => <span key={`${month.label}-${i}`} style={{ gridColumnStart: month.week + 1 }}>{month.label}</span>)}
      </div>
      <div className="heatmap" role="img" aria-label={`${total} exercises passed on ${activeInRange} active days in the last ${WEEKS} weeks${showReviews ? `, ${reviewTotal} reviews cleared` : ''}. Darker days earned more XP.`}>
        {weeks.map((week, w) => <div className="heatmap-week" key={w}>
          {week.map((day) => <span key={day.date} className={`heat-cell l${level(day.xp, day.solves)}${day.future ? ' future' : ''}${day.date === todayKey ? ' today' : ''}${showReviews && day.reviews > 0 ? ' has-reviews' : ''}`}
            title={day.future ? undefined : `${day.date}${day.date === todayKey ? ' (today)' : ''}: ${day.solves} ${day.solves === 1 ? 'exercise' : 'exercises'} passed${day.xp ? `, ${day.xp} XP` : ''}${day.reviews ? `, ${day.reviews} ${day.reviews === 1 ? 'review' : 'reviews'} cleared` : ''}`} />)}
        </div>)}
      </div>
    </div>
    {/* 364 focusable cells would be a keyboard trap, so screen readers get the useful slice as text instead. */}
    <div className="sr-summary">
      <p>Last 7 days: {recent.map((day) => `${new Date(`${day.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}, ${day.solves} passed${day.xp ? ` (${day.xp} XP)` : ''}${day.reviews ? `, ${day.reviews} reviews cleared` : ''}`).join('; ')}.</p>
      {showReviews && <p>{reviewTotal} reviews cleared in the last {WEEKS} weeks.</p>}
      {busiest && <p>Busiest day: {busiest.date}, {busiest.solves} {busiest.solves === 1 ? 'exercise' : 'exercises'} passed.</p>}
    </div>
    <div className="heatmap-legend muted small" aria-hidden="true">
      <span>{total} passed in the last {WEEKS} weeks{showReviews ? ` · ${reviewTotal} reviews cleared` : ''}</span><span className="spacer" />
      Less XP {[0, 1, 2, 3, 4].map((l) => <span key={l} className={`heat-cell l${l}`} />)} More XP
      {showReviews && <><span className="heat-cell l0 has-reviews" /> review cleared</>}
    </div>
  </div>;
}

function Breakdown({ rows }: { rows: { label: string; solved: number; total: number }[] }) {
  return <ul className="breakdown">
    {rows.map((row) => <li key={row.label}>
      <div className="breakdown-label"><span>{row.label}</span><span className="muted small">{row.solved}/{row.total} · {pct(row.solved, row.total)}%</span></div>
      <span className="xpbar wide breakdown-bar" aria-hidden="true"><span className="xpfill" style={{ width: `${pct(row.solved, row.total)}%` }} /></span>
    </li>)}
  </ul>;
}

export function AchievementGrid({ achievements }: { achievements: Achievement[] }) {
  return <>{CATEGORIES.map((category) => {
    const items = achievements.filter((badge) => badge.category === category.id);
    if (!items.length) return null;
    return <div key={category.id} className="badge-category">
      <h3>{category.title}</h3>
      <ul className="badge-grid">
        {items.map((badge) => <li key={badge.id} className={`badge-card${badge.earned ? ' earned' : ''}`}
          aria-label={`${badge.title}: ${badge.earned ? 'earned' : `locked, ${badge.progress} of ${badge.goal}`}. ${badge.description}`}>
          <span className="badge-icon" aria-hidden="true">{badge.icon}</span>
          <div className="badge-body">
            <strong>{badge.title}</strong>
            <span className="muted small">{badge.description}</span>
            {badge.independentOnly && <span className="badge-tag small">Independent solves only</span>}
            {!badge.earned && <div className="badge-progress" aria-hidden="true">
              <span className="xpbar wide"><span className="xpfill" style={{ width: `${pct(badge.progress, badge.goal)}%` }} /></span>
              <span className="muted small">{badge.progress.toLocaleString()}/{badge.goal.toLocaleString()}</span>
            </div>}
          </div>
        </li>)}
      </ul>
    </div>;
  })}</>;
}

export function StatsPage() {
  const [data, setData] = useState<ActivityStats | null>(null);
  const [badges, setBadges] = useState<Achievement[] | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [showAllCourses, setShowAllCourses] = useState(false);
  const [showReviews, setShowReviews] = useState(false);
  useTitle('Progress');

  useEffect(() => {
    let cancelled = false;
    setError('');
    Promise.all([api.activity(), api.achievements()])
      .then(([activity, achievements]) => { if (!cancelled) { setData(activity); setBadges(achievements); } })
      .catch((e) => { if (!cancelled) setError(errMsg(e)); });
    return () => { cancelled = true; };
  }, [retry]);

  if (error) return <p className="error" role="alert">Unable to load your stats: {error} <button className="btn secondary" onClick={() => setRetry((n) => n + 1)}>Try again</button></p>;
  if (!data || !badges) return <p className="muted" role="status">Loading your stats…</p>;

  const t = data.totals;
  const earned = badges.filter((badge) => badge.earned).length;
  const started = data.courses.filter((course) => course.solved > 0);

  return <div className="stats-page">
    <p className="breadcrumb"><Link to="/">Today</Link> / Progress</p>
    <ProgressTabs />
    <div className="page-heading">
      <div><h1>Progress</h1><p className="muted">Your activity, progress across the curriculum, and badges earned along the way.</p></div>
      <Link to="/" className="btn primary inline-button">Today's queue</Link>
    </div>

    <div className="learning-metrics stats-metrics">
      <div className="surface-card"><strong>{t.totalXp.toLocaleString()}</strong><span>Total XP</span><span className="muted small">Level {t.level} · next at {t.nextLevelXp.toLocaleString()}</span></div>
      <div className="surface-card"><strong>{t.solved.toLocaleString()}</strong><span>Exercises completed</span><span className="muted small">{pct(t.solved, t.totalExercises)}% of {t.totalExercises.toLocaleString()}</span></div>
      <div className="surface-card"><strong>{t.streak}d</strong><span>Current streak</span><span className="muted small">Best: {t.bestStreak} {t.bestStreak === 1 ? 'day' : 'days'}</span></div>
      <div className="surface-card"><strong>{t.activeDays}</strong><span>Active days</span><span className="muted small">{t.submissions.toLocaleString()} submissions</span></div>
    </div>

    <section className="learning-section" aria-labelledby="activity-title">
      <div className="page-heading"><h2 id="activity-title">Activity</h2>
        <button type="button" className={`btn ${showReviews ? 'secondary' : 'ghost'}`} aria-pressed={showReviews} onClick={() => setShowReviews((v) => !v)}>
          {showReviews ? '✓ ' : ''}Show reviews cleared</button></div>
      <p className="muted small">Colour shows XP earned that day, so a challenge counts for more than a flashcard flip.</p>
      <div className="surface-card"><Heatmap days={data.days as Day[]} showReviews={showReviews} /></div>
    </section>

    <section className="learning-section stats-two-col" aria-label="Completion breakdowns">
      <div className="surface-card">
        <h2>How you solved</h2>
        <div className="skill-progress" role="img" aria-label={`${t.independent} independent, ${t.assisted} assisted, ${t.legacy} earlier completions`}>
          <span className="independent" style={{ width: `${pct(t.independent, t.solved)}%` }} />
          <span className="assisted" style={{ width: `${pct(t.assisted, t.solved)}%` }} />
          <span className="legacy" style={{ width: `${pct(t.legacy, t.solved)}%` }} />
        </div>
        <div className="skill-counts"><span className="independent-text">{t.independent} independent</span><span className="assisted-text">{t.assisted} assisted</span>{t.legacy > 0 && <span className="muted">{t.legacy} earlier</span>}</div>
        <h3 className="breakdown-heading">By difficulty</h3>
        <Breakdown rows={data.byDifficulty.map((row) => ({ label: DIFFICULTY[row.difficulty], solved: row.solved, total: row.total }))} />
        <h3 className="breakdown-heading">By exercise type</h3>
        <Breakdown rows={[...data.byType].sort((a, b) => methodRank(a.type) - methodRank(b.type)).map((row) => ({ label: TYPES[row.type] ?? row.type, solved: row.solved, total: row.total }))} />
      </div>
      <div className="surface-card">
        <h2>Courses</h2>
        {started.length ? <>
          <ul className="course-progress-list" id="stats-course-list">
            {(showAllCourses ? data.courses : started).map((course) => {
              const p = pct(course.solved, course.total);
              return <li key={course.id} className={course.solved ? '' : 'untouched'}>
                <Link to={`/course/${course.id}`} className="course-progress-title"><span className="muted">{String(course.order).padStart(2, '0')}</span> {course.title}</Link>
                <span className="xpbar wide" aria-hidden="true"><span className="xpfill" style={{ width: `${p}%` }} /></span>
                <span className="muted small course-progress-count">{course.solved}/{course.total} · {course.xp.toLocaleString()} XP</span>
              </li>;
            })}
          </ul>
          {started.length < data.courses.length && <button type="button" className="link-button course-progress-toggle" aria-controls="stats-course-list"
            aria-expanded={showAllCourses} onClick={() => setShowAllCourses((v) => !v)}>
            {showAllCourses ? `Show only the ${started.length} started ${started.length === 1 ? 'course' : 'courses'}` : `Show all ${data.courses.length} courses`}
          </button>}
        </> : <div className="empty-state">No course progress yet. <Link to="/courses">Pick a course</Link> to get started.</div>}
      </div>
    </section>

    <section className="learning-section" aria-labelledby="badges-title">
      <h2 id="badges-title">Achievements <span className="muted small">{earned}/{badges.length} earned</span></h2>
      <p className="muted">Assisted completions count toward totals; badges marked “independent solves only” need work done without hints or revealed answers.</p>
      <AchievementGrid achievements={badges} />
    </section>
  </div>;
}
