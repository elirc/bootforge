import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errMsg, type Today } from '../api';
import { useStats } from '../App';
import { useTitle } from '../title';
import { DailyGoal } from '../components/DailyGoal';
import { Onboarding } from '../components/Onboarding';
import { Icon } from '../icons';
import './browse.css';
import './today.css';

const SKIP_KEY = 'bootforge.onboarding-skipped';
const readSkipped = () => { try { return sessionStorage.getItem(SKIP_KEY) === '1'; } catch { return false; } };
const writeSkipped = () => { try { sessionStorage.setItem(SKIP_KEY, '1'); } catch { /* Private mode: the state flag still hides it. */ } };

const WEEKDAY = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const LONG_DAY = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
/** "2026-11-09" as a local date (not UTC midnight). */
const parseDay = (date: string) => { const [y, m, d] = date.split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

export function TodayPage() {
  useTitle('Today');
  const { refresh: refreshStats } = useStats();
  const [today, setToday] = useState<Today | null>(null);
  const [error, setError] = useState('');
  const [skipped, setSkipped] = useState(readSkipped);
  const ctaRef = useRef<HTMLAnchorElement>(null);
  const focusCta = useRef(false);

  const load = useCallback(() => {
    let cancelled = false;
    api.today().then((value) => { if (!cancelled) { setToday(value); setError(''); } })
      .catch((e) => { if (!cancelled) setError(errMsg(e)); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => load(), [load]);
  // Work done in another tab (or a lesson left open) shows up when the learner comes back.
  useEffect(() => {
    const onFocus = () => { load(); };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [load]);
  useEffect(() => {
    if (focusCta.current && today && !today.needsProfile) { focusCta.current = false; ctaRef.current?.focus(); }
  }, [today]);

  if (error && !today) return <div className="today-page">
    <h1>Today</h1>
    <p className="error" role="alert">Unable to load today's plan: {error} <button className="btn secondary" onClick={load}>Try again</button></p>
  </div>;
  if (!today) return <div className="today-page"><p className="muted" role="status">Loading today's plan…</p></div>;

  const showOnboarding = today.needsProfile && !skipped;
  const skip = () => {
    setSkipped(true);
    writeSkipped();
    focusCta.current = true;
    // A stored goal turns needsProfile off on the server, so skipping is remembered across sessions.
    api.setDailyGoal(today.dailyGoal || 50).then(() => { refreshStats(); load(); }).catch(() => { /* Hidden for this session anyway. */ });
  };
  const saved = () => { focusCta.current = true; refreshStats(); load(); };

  const next = today.next;
  const nextUrl = next ? (next.exerciseId && !next.url.includes('?') ? `${next.url}?exercise=${encodeURIComponent(next.exerciseId)}` : next.url) : '';
  const verb = today.isNewLearner ? 'Start' : 'Continue';
  const reviewRow = today.reviewsDue > 0 || today.done.reviews > 0;
  // An older server sends the count without the titles; the count still gets a row.
  const doneTitles = today.done.lessonTitles ?? [];
  const doneUntitled = Math.max(0, today.done.lessons - doneTitles.length);
  const todayDate = today.week[today.week.length - 1]?.date;
  const weekXp = today.week.reduce((sum, d) => sum + d.xp, 0);
  const activeDays = today.week.filter((d) => d.active).length;

  return (
    <div className="today-page">
      {showOnboarding && <Onboarding onSaved={saved} onSkip={skip} />}

      <header className="today-head">
        <div>
          <h1>Today</h1>
          <p className="muted today-streak">
            {today.streak > 0
              ? <><Icon name="flame" size={16} /> {plural(today.streak, 'day')} in a row{today.bestStreak > today.streak ? ` · best ${today.bestStreak}` : ''}</>
              : today.isNewLearner ? 'Solve one exercise to start a streak.' : `No streak yet today${today.bestStreak ? ` · best ${today.bestStreak} days` : ''}. One exercise starts it.`}
          </p>
        </div>
        <DailyGoal todayXp={today.todayXp} dailyGoal={today.dailyGoal} onChange={() => load()} />
      </header>

      <div className="today-grid">
        <div className="today-main">
          <section className="surface-card today-next" aria-labelledby="today-next-title">
            {next ? <>
              <p className="eyebrow" id="today-next-title">{today.isNewLearner ? 'Your first lesson' : 'Next up'} · {next.courseTitle}</p>
              <Link ref={ctaRef} className="btn primary today-cta" to={nextUrl}>
                <span className="today-cta-verb">{verb}:</span> <span>{next.title}<span aria-hidden="true">{' '}→</span></span>
              </Link>
              <p className="muted small today-next-meta">
                {plural(next.coreLeft, 'exercise')} left · about {next.minutes} min
                {next.coreTotal > next.coreLeft && <> · {next.coreTotal - next.coreLeft} of {next.coreTotal} done</>}
              </p>
            </> : <>
              <p className="eyebrow" id="today-next-title">Core path</p>
              <h2 className="today-finished">You have finished every core lesson</h2>
              <p className="muted">Keep your skills sharp with practice, or build something end to end.</p>
              <p className="today-finished-links">
                <Link ref={ctaRef} className="btn primary inline-button" to="/practice">Practice</Link>
                <Link className="btn secondary inline-button" to="/projects">Projects</Link>
              </p>
            </>}
          </section>

          <section className="today-plan" aria-labelledby="today-plan-title">
            <h2 id="today-plan-title">Today's plan</h2>
            <ul className="plan-list">
              {/* Lessons finished today are their own ticked rows; "Learn" is always the lesson still to do. */}
              {doneTitles.map((title, i) => <PlanRow key={`done-${i}`} done finished label="Done today" text={title} />)}
              {doneUntitled > 0 && <PlanRow done finished label="Done today" text={doneTitles.length ? `${plural(doneUntitled, 'more lesson')}` : plural(doneUntitled, 'lesson')} />}
              {next && <PlanRow done={false} label="Learn" to={nextUrl} text={next.title}
                note={next.coreTotal > next.coreLeft ? `${next.coreTotal - next.coreLeft} of ${next.coreTotal} done` : undefined} />}
              {!next && <PlanRow done label="Learn" to="/courses" text="Core path finished" />}
              {reviewRow && <PlanRow done={today.reviewsDue === 0} label="Review"
                to={today.reviewsDue > 0 ? '/practice?mode=daily&start=1' : '/progress?tab=skills'}
                text={today.reviewsDue > 0 ? `${today.reviewsDue} due` : `${today.done.reviews} cleared`}
                note={today.reviewsDue > 0 && today.done.reviews > 0 ? `${today.done.reviews} cleared today` : undefined} />}
              {today.stretch && <PlanRow done={today.done.challenges > 0} label="Stretch" to={today.stretch.url}
                text={today.stretch.title} note={`Challenge from ${today.stretch.lessonTitle}`} optional />}
            </ul>
          </section>
        </div>

        <aside className="today-side" aria-label="This week">
          {today.testOut && <section className="surface-card today-testout">
            <p><strong>Already know {today.testOut.title}?</strong></p>
            <p className="muted small">Two quick questions per lesson. Lessons you pass are marked as tested out and skipped.</p>
            <Link className="btn secondary inline-button" to={`/practice?mode=check&course=${encodeURIComponent(today.testOut.courseId)}&start=1`}>Take the skill check</Link>
          </section>}

          <section className="surface-card today-week" aria-labelledby="today-week-title">
            <div className="today-week-head">
              <h2 id="today-week-title">This week</h2>
              <span className="muted small">{weekXp.toLocaleString()} XP · {plural(activeDays, 'active day')}</span>
            </div>
            <ol className="week-strip">
              {today.week.map((day) => {
                const date = parseDay(day.date);
                const isToday = day.date === todayDate;
                return <li key={day.date} className={`week-day${day.active ? ' active' : ''}${isToday ? ' today' : ''}`}
                  aria-label={`${LONG_DAY.format(date)}${isToday ? ' (today)' : ''}: ${day.active ? `${day.xp} XP` : 'no activity'}`}>
                  <span className="week-name" aria-hidden="true">{WEEKDAY.format(date).slice(0, 2)}</span>
                  <span className="week-dot" aria-hidden="true" />
                  <span className="week-xp" aria-hidden="true">{day.xp || ''}</span>
                </li>;
              })}
            </ol>
            {today.weakest && <p className="small today-weakest">
              Weakest skill: <strong>{today.weakest.title}</strong>{' '}
              <Link to={`/practice?mode=any&skill=${encodeURIComponent(today.weakest.id)}&start=1`}>Practise it →</Link>
            </p>}
          </section>
          {error && <p className="error small" role="alert">Could not refresh: {error}</p>}
        </aside>
      </div>
    </div>
  );
}

function PlanRow({ done, label, text, to, note, optional, finished }: { done: boolean; label: string; text: string; to?: string; note?: string; optional?: boolean; finished?: boolean }) {
  const body = <>
    <span className="plan-label">{label}:</span> <span className="plan-text">{text}</span>
    {done && !finished && <span className="visually-hidden"> (done today)</span>}
    {!done && <span className="visually-hidden"> (not done yet)</span>}
    {optional && !done && <span className="muted small"> (optional)</span>}
  </>;
  return <li className={`plan-row${done ? ' done' : ''}${finished ? ' finished' : ''}`}>
    <span className="plan-check" aria-hidden="true">{done && <Icon name="check" size={12} />}</span>
    {to ? <Link to={to} className="plan-link">{body}</Link> : <span className="plan-link">{body}</span>}
    {note && <span className="muted small plan-note">{note}</span>}
  </li>;
}
