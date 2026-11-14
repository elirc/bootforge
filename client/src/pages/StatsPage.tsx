import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { api, errMsg, type ActivityStats, type Achievement, type Calibration, type CourseGrowth } from '../api';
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

/** "You can now: …": course outcomes reached (every core lesson mastered), and the courses on their way there. */
function Growth({ growth }: { growth: CourseGrowth[] }) {
  const reached = growth.filter((course) => course.reached && course.outcomes.length);
  const going = growth.filter((course) => !course.reached && course.lessons > 0).sort((a, b) => b.mastered / b.lessons - a.mastered / a.lessons || a.order - b.order);
  if (!reached.length && !going.length) return null;
  return <section className="learning-section" aria-labelledby="growth-title">
    <h2 id="growth-title">What you can do now</h2>
    {reached.length ? <ul className="growth-list">
      {reached.map((course) => <li key={course.courseId} className="surface-card growth-card reached">
        <span className="eyebrow">{course.title}</span>
        <ul className="growth-outcomes">{course.outcomes.map((outcome) => <li key={outcome}><span aria-hidden="true">✓ </span>{outcome}</li>)}</ul>
      </li>)}
    </ul> : <p className="muted">A course's outcomes count as reached once every core lesson in it is mastered: each core exercise passed without hints or a revealed answer at least once.</p>}
    {going.length > 0 && <ul className="growth-list">
      {going.map((course) => <li key={course.courseId} className="surface-card growth-card">
        <Link to={`/course/${course.courseId}`} className="eyebrow">{course.title}</Link>
        <span className="xpbar wide" role="img" aria-label={`${course.mastered} of ${course.lessons} lessons mastered`}><span className="xpfill" style={{ width: `${pct(course.mastered, course.lessons)}%` }} /></span>
        <span className="small">{course.mastered} of {course.lessons} lessons mastered{course.complete > course.mastered ? <span className="muted"> · {course.complete} complete{course.toRedo ? ` (${course.toRedo} to redo)` : ''}</span> : null}</span>
        {course.outcomes.length > 0 && <details className="growth-next"><summary className="small">On the way to</summary>
          <ul className="growth-outcomes muted small">{course.outcomes.map((outcome) => <li key={outcome}>{outcome}</li>)}</ul></details>}
      </li>)}
    </ul>}
  </section>;
}

/** How often "Sure" was right, and how often "Not sure" was right anyway. */
function CalibrationTile({ calibration }: { calibration: Calibration }) {
  const { sure, unsure, surprises } = calibration;
  if (sure.total + unsure.total === 0) return <div className="surface-card calibration-card"><strong>Calibration</strong>
    <span className="muted small">Tap Sure or Not sure before you submit, and this shows how well your confidence matches your results.</span></div>;
  return <div className="surface-card calibration-card">
    <strong>{sure.total ? `${pct(sure.passed, sure.total)}%` : '–'}</strong><span>right when you were sure</span>
    <span className="muted small">{unsure.total ? `${pct(unsure.passed, unsure.total)}% right when not sure · ` : ''}{surprises} confident {surprises === 1 ? 'miss' : 'misses'} in 30 days</span>
  </div>;
}

export function OverviewSection() {
  const { data, error, retry } = useLoad(api.activity);

  if (error) return <p className="error" role="alert">Unable to load your stats: {error} <button className="btn secondary" onClick={retry}>Try again</button></p>;
  if (!data) return <p className="muted" role="status">Loading your stats…</p>;

  const t = data.totals;
  if (t.solved === 0) {
    return <div className="stats-page">
      <div className="surface-card first-solve">
        <span className="first-solve-icon" aria-hidden="true"><Icon name="practice" size={28} /></span>
        <div>
          <h2>Solve your first exercise</h2>
          <p className="muted">Your level, streak, activity and course progress show up here once you pass an exercise. A lesson's core set takes about 15 to 25 minutes.</p>
          <div className="review-actions">
            <Link className="btn primary inline-button" to="/">Go to Today</Link>
            <Link className="btn secondary inline-button" to="/courses">Browse the path</Link>
          </div>
        </div>
      </div>
    </div>;
  }

  // Only courses with lesson progress: a review or a drill in a course the learner never opened does not list it.
  const shownCourses = data.courses.filter((course) => (course.lessonsStudied ?? (course.solved > 0 ? 1 : 0)) > 0);
  const levelPct = Math.min(100, pct(t.totalXp, t.nextLevelXp));

  return <div className="stats-page">
    <div className="learning-metrics stats-metrics">
      <div className="surface-card"><strong>Level {t.level}</strong><span>{t.totalXp.toLocaleString()} XP</span>
        <span className="xpbar wide" aria-hidden="true"><span className="xpfill" style={{ width: `${levelPct}%` }} /></span>
        <span className="muted small">Next level at {t.nextLevelXp.toLocaleString()} XP</span></div>
      <div className="surface-card"><strong>{t.streak}d</strong><span>Current streak</span><span className="muted small">Best: {t.bestStreak} {t.bestStreak === 1 ? 'day' : 'days'}</span></div>
      <div className="surface-card"><strong>{t.solved.toLocaleString()}</strong><span>Exercises completed</span><span className="muted small">{t.independent.toLocaleString()} without help</span></div>
      {data.calibration ? <CalibrationTile calibration={data.calibration} />
        : <div className="surface-card"><strong>{t.activeDays}</strong><span>Active days</span><span className="muted small">{t.submissions.toLocaleString()} submissions</span></div>}
    </div>

    {data.growth && <Growth growth={data.growth} />}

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
        {!shownCourses.length && <p className="muted small">Courses appear here once you work in one of their lessons.</p>}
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
  // Skill milestones (one per course you work in) and legacy volume badges get their own groups.
  const groups = [
    { id: 'skills', title: 'Skill milestones', note: 'Course outcomes you have shown: every core lesson mastered, and one exercise re-coded from memory 30 days after you learned it.', items: achievements.filter((badge) => badge.courseId && !badge.legacy) },
    ...CATEGORIES.map((category) => ({ id: category.id, title: category.title, note: '', items: achievements.filter((badge) => badge.category === category.id && !badge.courseId && !badge.legacy) })),
    { id: 'legacy', title: 'Legacy', note: 'Badges for exercise and XP counts from before skill milestones. You keep the ones you earned; they are no longer awarded.', items: achievements.filter((badge) => badge.legacy) },
  ];
  return <>{groups.map((category) => {
    const items = category.items;
    if (!items.length) return null;
    return <div key={category.id} className={`badge-category${category.id === 'legacy' ? ' legacy' : ''}`}>
      <h3>{category.title}</h3>
      {category.note && <p className="muted small">{category.note}</p>}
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
  const current = data.filter((badge) => !badge.legacy);
  const earned = current.filter((badge) => badge.earned).length;
  return <div className="stats-page">
    <p className="muted"><strong className="badge-count">{earned} of {current.length}</strong> earned. Badges stand for skills: mastered lessons, code re-written from memory, reviews kept up. Tested-out lessons count as mastered.</p>
    <AchievementGrid achievements={data} />
  </div>;
}
