import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { api, errMsg, type ActivityStats, type Achievement } from '../api';
import { METHODS } from '../../../shared/tracks';
import { Icon, MethodIcon } from '../icons';
import './stats.css';

/* Sections of the Progress page: Overview (level, streak, heatmap, breakdowns, courses) and Achievements. */

const WEEKS = 52;
const DIFFICULTY = { 1: 'Warmups', 2: 'Standard drills', 3: 'Challenges' } as const;
const TYPE_LABELS: Record<string, string> = Object.fromEntries(METHODS.map((m) => [m.type, m.label]));
/** Types are listed in the shared METHODS order, matching the practice method chips. */
const methodRank = (type: string) => { const i = METHODS.findIndex((m) => m.type === type); return i < 0 ? METHODS.length : i; };
const CATEGORIES: { id: Achievement['category']; title: string }[] = [
  { id: 'milestones', title: 'Milestones' }, { id: 'mastery', title: 'Mastery' },
  { id: 'consistency', title: 'Consistency' }, { id: 'coverage', title: 'Coverage' },
];

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const level = (solves: number) => solves === 0 ? 0 : solves <= 2 ? 1 : solves <= 5 ? 2 : solves <= 10 ? 3 : 4;
const pct = (part: number, whole: number) => whole ? Math.round(part / whole * 100) : 0;

function Heatmap({ days }: { days: ActivityStats['days'] }) {
  const { weeks, months, total, activeInRange } = useMemo(() => {
    const byDate = new Map(days.map((day) => [day.date, day]));
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    const start = new Date(today);
    start.setDate(start.getDate() - (WEEKS - 1) * 7 - start.getDay()); // a Sunday, so rows are weekdays
    const weeks: { date: string; solves: number; xp: number; future: boolean }[][] = [];
    const months: { week: number; label: string }[] = [];
    let total = 0;
    let activeInRange = 0;
    for (let w = 0; w < WEEKS; w++) {
      const week = [];
      for (let d = 0; d < 7; d++) {
        const date = new Date(start);
        date.setDate(start.getDate() + w * 7 + d);
        const key = dayKey(date);
        const entry = byDate.get(key);
        const future = date > today;
        if (!future && entry) { total += entry.solves; activeInRange++; }
        week.push({ date: key, solves: future ? 0 : entry?.solves ?? 0, xp: future ? 0 : entry?.xp ?? 0, future });
        if (date.getDate() === 1 || (w === 0 && d === 0)) months.push({ week: w, label: date.toLocaleDateString(undefined, { month: 'short' }) });
      }
      weeks.push(week);
    }
    // The partial first month's label would collide with the next one.
    if (months.length > 1 && months[1].week - months[0].week < 3) months.shift();
    return { weeks, months, total, activeInRange };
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
      <div className="heatmap" role="img" aria-label={`${total} exercises passed on ${activeInRange} active days in the last ${WEEKS} weeks`}>
        {weeks.map((week, w) => <div className="heatmap-week" key={w}>
          {week.map((day) => <span key={day.date} className={`heat-cell l${level(day.solves)}${day.future ? ' future' : ''}${day.date === todayKey ? ' today' : ''}`}
            title={day.future ? undefined : `${day.date}${day.date === todayKey ? ' (today)' : ''}: ${day.solves} ${day.solves === 1 ? 'exercise' : 'exercises'} passed${day.xp ? `, ${day.xp} XP` : ''}`} />)}
        </div>)}
      </div>
    </div>
    {/* 364 focusable cells would be a keyboard trap, so screen readers get the useful slice as text instead. */}
    <div className="sr-summary">
      <p>Last 7 days: {recent.map((day) => `${new Date(`${day.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}, ${day.solves} passed${day.xp ? ` (${day.xp} XP)` : ''}`).join('; ')}.</p>
      {busiest && <p>Busiest day: {busiest.date}, {busiest.solves} {busiest.solves === 1 ? 'exercise' : 'exercises'} passed.</p>}
    </div>
    <div className="heatmap-legend muted small" aria-hidden="true">
      <span>{total} passed in the last {WEEKS} weeks</span><span className="spacer" />
      Less {[0, 1, 2, 3, 4].map((l) => <span key={l} className={`heat-cell l${l}`} />)} More
    </div>
  </div>;
}

function Breakdown({ rows }: { rows: { key: string; label: ReactNode; text: string; solved: number; total: number }[] }) {
  return <ul className="breakdown">
    {rows.map((row) => <li key={row.key}>
      <div className="breakdown-label"><span>{row.label}</span><span className="muted small">{row.solved}/{row.total} · {pct(row.solved, row.total)}%</span></div>
      <span className="xpbar wide breakdown-bar" aria-hidden="true"><span className="xpfill" style={{ width: `${pct(row.solved, row.total)}%` }} /></span>
    </li>)}
  </ul>;
}

function useLoad<T>(load: () => Promise<T>): { data: T | null; error: string; retry: () => void } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setError('');
    load().then((value) => { if (!cancelled) setData(value); }, (e) => { if (!cancelled) setError(errMsg(e)); });
    return () => { cancelled = true; };
  }, [attempt]); // eslint-disable-line react-hooks/exhaustive-deps
  return { data, error, retry: () => setAttempt((n) => n + 1) };
}

export function OverviewSection() {
  const { data, error, retry } = useLoad(api.activity);
  const [showAllCourses, setShowAllCourses] = useState(false);

  if (error) return <p className="error" role="alert">Unable to load your stats: {error} <button className="btn secondary" onClick={retry}>Try again</button></p>;
  if (!data) return <p className="muted" role="status">Loading your stats…</p>;

  const t = data.totals;
  if (t.solved === 0) {
    return <div className="stats-page">
      <div className="surface-card first-solve">
        <span className="first-solve-icon" aria-hidden="true"><Icon name="practice" size={28} /></span>
        <div>
          <h2>Solve your first exercise</h2>
          <p className="muted">Your level, streak, activity and course progress show up here once you pass an exercise. A lesson's core set takes about ten minutes.</p>
          <div className="review-actions">
            <Link className="btn primary inline-button" to="/">Go to Today</Link>
            <Link className="btn secondary inline-button" to="/courses">Browse the path</Link>
          </div>
        </div>
      </div>
    </div>;
  }

  const started = data.courses.filter((course) => course.solved > 0);
  const shownCourses = showAllCourses ? data.courses : started;
  const levelPct = Math.min(100, pct(t.totalXp, t.nextLevelXp));

  return <div className="stats-page">
    <div className="learning-metrics stats-metrics">
      <div className="surface-card"><strong>Level {t.level}</strong><span>{t.totalXp.toLocaleString()} XP</span>
        <span className="xpbar wide" aria-hidden="true"><span className="xpfill" style={{ width: `${levelPct}%` }} /></span>
        <span className="muted small">Next level at {t.nextLevelXp.toLocaleString()} XP</span></div>
      <div className="surface-card"><strong>{t.streak}d</strong><span>Current streak</span><span className="muted small">Best: {t.bestStreak} {t.bestStreak === 1 ? 'day' : 'days'}</span></div>
      <div className="surface-card"><strong>{t.solved.toLocaleString()}</strong><span>Exercises completed</span><span className="muted small">{t.independent.toLocaleString()} without help</span></div>
      <div className="surface-card"><strong>{t.activeDays}</strong><span>Active days</span><span className="muted small">{t.submissions.toLocaleString()} submissions</span></div>
    </div>

    <section className="learning-section" aria-labelledby="activity-title">
      <h2 id="activity-title">Activity</h2>
      <div className="surface-card"><Heatmap days={data.days} /></div>
    </section>

    <section className="learning-section stats-two-col" aria-label="Progress breakdowns">
      <div className="surface-card">
        <h2>Courses</h2>
        <p className="muted small course-progress-note">Bars show the core set, the exercises that finish each lesson. All-exercise totals are in grey.</p>
        <ul className="course-progress-list" id="stats-course-list">
          {shownCourses.map((course) => {
            const core = course.coreTotal > 0;
            const p = core ? pct(course.coreSolved, course.coreTotal) : pct(course.solved, course.total);
            return <li key={course.id} className={course.solved ? '' : 'untouched'}>
              <Link to={`/course/${course.id}`} className="course-progress-title"><span className="muted">{String(course.order).padStart(2, '0')}</span> {course.title}</Link>
              <span className="xpbar wide" role="img" aria-label={`${p}% of the core set`}><span className="xpfill" style={{ width: `${p}%` }} /></span>
              <span className="small course-progress-count">
                {core ? <>{course.coreSolved}/{course.coreTotal} core</> : <>{course.solved}/{course.total}</>}
                <span className="muted"> · {course.solved}/{course.total} all</span>
              </span>
            </li>;
          })}
        </ul>
        {started.length < data.courses.length && <button type="button" className="link-button course-progress-toggle" aria-controls="stats-course-list"
          aria-expanded={showAllCourses} onClick={() => setShowAllCourses((v) => !v)}>
          {showAllCourses ? `Show only the ${started.length} started ${started.length === 1 ? 'course' : 'courses'}` : `Show all ${data.courses.length} courses`}
        </button>}
      </div>
      <div className="surface-card">
        <h2>How you solved</h2>
        <div className="skill-progress" role="img" aria-label={`${t.independent} independent, ${t.assisted} assisted, ${t.legacy} earlier completions`}>
          <span className="independent" style={{ width: `${pct(t.independent, t.solved)}%` }} />
          <span className="assisted" style={{ width: `${pct(t.assisted, t.solved)}%` }} />
          <span className="legacy" style={{ width: `${pct(t.legacy, t.solved)}%` }} />
        </div>
        <div className="skill-counts"><span className="independent-text">{t.independent} independent</span><span className="assisted-text">{t.assisted} assisted</span>{t.legacy > 0 && <span className="muted">{t.legacy} earlier</span>}</div>
        <h3 className="breakdown-heading">By difficulty</h3>
        <Breakdown rows={data.byDifficulty.map((row) => ({ key: String(row.difficulty), label: DIFFICULTY[row.difficulty], text: DIFFICULTY[row.difficulty], solved: row.solved, total: row.total }))} />
        <h3 className="breakdown-heading">By exercise type</h3>
        <Breakdown rows={[...data.byType].sort((a, b) => methodRank(a.type) - methodRank(b.type)).map((row) => ({
          key: row.type, text: TYPE_LABELS[row.type] ?? row.type, solved: row.solved, total: row.total,
          label: <span className="method-label"><MethodIcon type={row.type} size={16} />{TYPE_LABELS[row.type] ?? row.type}</span>,
        }))} />
      </div>
    </section>
  </div>;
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
          {/* The server's emoji sits in a fixed tile so every badge lines up; the corner mark says earned or not. */}
          <span className="badge-tile" aria-hidden="true">
            <span className="badge-emoji">{badge.icon || <Icon name="badge" size={22} />}</span>
            {badge.earned && <span className="badge-mark"><Icon name="check" size={12} /></span>}
          </span>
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

export function AchievementsSection() {
  const { data, error, retry } = useLoad(api.achievements);
  if (error) return <p className="error" role="alert">Unable to load achievements: {error} <button className="btn secondary" onClick={retry}>Try again</button></p>;
  if (!data) return <p className="muted" role="status">Loading achievements…</p>;
  const earned = data.filter((badge) => badge.earned).length;
  return <div className="stats-page">
    <p className="muted"><strong className="badge-count">{earned} of {data.length}</strong> earned. Assisted completions count toward totals; badges marked “independent solves only” need work done without hints or revealed answers. Tested-out lessons do not count.</p>
    <AchievementGrid achievements={data} />
  </div>;
}
