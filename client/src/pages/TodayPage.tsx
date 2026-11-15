import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { api, addDismissals, errMsg, type PathOverview, type PracticeMode, type PracticeSet, type TodayOverview } from '../api';
import { PracticeSession } from '../components/PracticeSession';
import { DailyGoal } from '../components/DailyGoal';
import { useStats } from '../App';
import { useTitle } from '../title';
import './today.css';

/** Placement offers finished or put off are stored on the server (wave 17); a failed save only costs a repeat offer. */
const writePlacementDone = (ids: string[]) => { void addDismissals({ placement: ids }).catch(() => { /* offered again next visit */ }); };

type Running = { set: PracticeSet; mode: PracticeMode; title: string; placementCourse?: string; rerun: () => Promise<PracticeSet> };

/**
 * Today (C1): one place that says what to do now. Due reviews (one card per task), one shakiest-skill
 * drill, then the next lesson on your path. Sessions run inline with the same machinery as Practice.
 */
export function TodayPage() {
  const location = useLocation();
  // Old links to the course catalog at "/" (?q=, ?track=) now live at /courses.
  const legacy = new URLSearchParams(location.search);
  if (legacy.has('q') || legacy.has('track')) return <Navigate to={`/courses${location.search}`} replace />;
  return <Today />;
}

function Today() {
  const { refresh: refreshStats } = useStats();
  const [data, setData] = useState<TodayOverview | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [running, setRunning] = useState<Running | null>(null);
  const [runKey, setRunKey] = useState(0);
  const [starting, setStarting] = useState('');
  const [startError, setStartError] = useState('');
  const [placementDone, setPlacementDone] = useState<string[]>([]);
  const headingRef = useRef<HTMLHeadingElement>(null);
  useTitle(running ? `${running.title} · Today` : 'Today');

  useEffect(() => {
    let cancelled = false;
    setError('');
    api.today().then((value) => { if (!cancelled) { setData(value); setPlacementDone((local) => [...new Set([...local, ...(value.placementDone ?? [])])]); } }).catch((e) => { if (!cancelled) setError(errMsg(e)); });
    return () => { cancelled = true; };
  }, [retry]);

  const run = async (key: string, title: string, mode: PracticeMode, load: () => Promise<PracticeSet>, placementCourse?: string) => {
    setStarting(key); setStartError('');
    try {
      const set = await load();
      if (!set.items.length) { setStartError('Nothing to practice there right now.'); setRetry((n) => n + 1); return; }
      setRunning({ set, mode, title, placementCourse, rerun: load });
      setRunKey((n) => n + 1);
      window.scrollTo(0, 0);
    } catch (e) { setStartError(errMsg(e)); }
    finally { setStarting(''); }
  };
  const exitSession = () => { setRunning(null); setRetry((n) => n + 1); refreshStats(); window.requestAnimationFrame(() => headingRef.current?.focus()); };

  if (running) {
    const next = running.placementCourse && data ? data.onboarding.placement.find((id) => id !== running.placementCourse && !placementDone.includes(id)) : undefined;
    return <PracticeSession key={runKey} set={running.set} mode={running.mode} exitLabel="Back to Today" onExit={exitSession}
      onRestart={running.mode === 'daily' ? undefined : () => void run('rerun', running.title, running.mode, running.rerun, running.placementCourse)}
      restartLabel={running.mode === 'check' ? 'Retake this check' : 'Another round'}
      onFinished={() => {
        if (!running.placementCourse) return;
        const done = [...new Set([...placementDone, running.placementCourse])];
        setPlacementDone(done); writePlacementDone(done);
      }}
      afterSummary={() => next ? <p><button type="button" className="btn primary" onClick={() => void run(`check:${next}`, 'Placement check', 'check', () => api.practice({ mode: 'check', courseId: next, count: 25 }), next)}>
        Next placement check →</button></p> : null}
      breadcrumb={<p className="breadcrumb"><button type="button" className="link-button" onClick={exitSession}>Today</button> / {running.title}</p>} />;
  }

  if (error && !data) return <p className="error" role="alert">Unable to load today's queue: {error} <button className="btn secondary" onClick={() => setRetry((n) => n + 1)}>Try again</button></p>;
  if (!data) return <p className="muted" role="status">Loading today…</p>;

  const { queue, reviews, rereads, drill, next } = data;
  const reviewCount = reviews.length;
  const startReview = () => run('reviews', 'Daily review', 'daily', () => api.practice({ mode: 'daily', count: 25 }));
  const pendingRereads = rereads.filter((item) => !item.opened);
  const placement = data.onboarding.placement.filter((id) => !placementDone.includes(id));

  return <div className="today-page">
    <div className="today-head">
      <div>
        <h1 ref={headingRef} tabIndex={-1}>Today</h1>
        <p className="muted">{queue.cleared ? 'Queue cleared. Anything more is a bonus.' : queue.startHere ? 'Day one: your goal today is the first lesson on your path (step 3 below).' : 'Reviews first, then one weak spot, then the next lesson on your path.'}</p>
      </div>
      <DailyGoal compact queue={queue} onChange={() => setRetry((n) => n + 1)} />
    </div>
    {error && <p className="error" role="alert">Could not refresh: {error}</p>}
    {startError && <p className="error" role="alert">{startError}</p>}

    {data.needsOnboarding && <Onboarding onDone={() => setRetry((n) => n + 1)} />}

    {placement.length > 0 && <section className="surface-card today-section" aria-labelledby="placement-title">
      <h2 id="placement-title">Skip what you already know</h2>
      <p className="muted small">A placement check asks two one-try questions per lesson. Pass both and the lesson counts as done on your path (a quick review in a week confirms it). Missed questions cost nothing.</p>
      <ul className="today-list">{placement.map((id) => {
        const title = data.next?.course.id === id ? data.next.course.title : id;
        return <li key={id} className="today-row">
          <span><strong><CourseName id={id} fallback={title} /></strong></span>
          <button type="button" className="btn secondary" disabled={Boolean(starting)} onClick={() => void run(`check:${id}`, 'Placement check', 'check', () => api.practice({ mode: 'check', courseId: id, count: 25 }), id)}>
            {starting === `check:${id}` ? 'Loading…' : 'Take the check'}</button>
        </li>;
      })}</ul>
      <p className="small"><button type="button" className="link-button" onClick={() => { const done = [...new Set([...placementDone, ...placement])]; setPlacementDone(done); writePlacementDone(done); }}>Not now</button></p>
    </section>}

    <section className="surface-card today-section" aria-labelledby="reviews-title">
      <div className="today-section-head">
        <h2 id="reviews-title">1 · Due reviews <span className="muted small">{reviewCount ? `${reviewCount} ${reviewCount === 1 ? 'task' : 'tasks'}` : 'none due'}</span></h2>
        {reviewCount > 0 && <button type="button" className="btn primary" disabled={Boolean(starting)} onClick={() => void startReview()}>{starting === 'reviews' ? 'Loading…' : `Start review (${reviewCount})`}</button>}
      </div>
      {pendingRereads.length > 0 && <ul className="today-list rereads">
        {pendingRereads.map((item) => <li key={item.skillId} className="today-row reread">
          <span><span className="eyebrow">Re-read · {item.courseTitle}</span><strong>{item.lessonTitle}</strong>
            <span className="muted small">Missed on three separate days. Re-read the lesson; then one question clears it.</span></span>
          <Link className="btn secondary inline-button" to={item.lessonUrl}>Re-read the lesson →</Link>
        </li>)}
      </ul>}
      {reviewCount > 0 ? <ul className="today-list">
        {reviews.slice(0, 8).map((group) => <li key={group.exerciseId} className="today-row">
          <span><span className="eyebrow">{group.courseTitle}</span><strong>{group.title}</strong>
            <span className="muted small">Covers: {group.covers.join(', ')}{group.reason ? ` · ${group.reason}` : ''}</span></span>
        </li>)}
        {Math.min(reviewCount, 25) > 8 && <li className="muted small">+{Math.min(reviewCount, 25) - 8} more in the session</li>}
      </ul> : !pendingRereads.length && <p className="muted">{queue.reviewsCleared ? `All caught up: ${queue.reviewsCleared} cleared today.` : 'Nothing is due. Skills you practice now come back here when they need a refresh.'}</p>}
    </section>

    <section className="surface-card today-section" aria-labelledby="drill-title">
      <div className="today-section-head">
        <h2 id="drill-title">2 · Shakiest skill</h2>
        {drill && <button type="button" className="btn secondary" disabled={Boolean(starting)} onClick={() => void run('drill', `Drill: ${drill.skill.title}`, 'unsolved', () => api.practice({ mode: 'unsolved', skill: drill.skill.id, count: 5 }))}>
          {starting === 'drill' ? 'Loading…' : `Drill ${Math.min(5, drill.available)} new ${Math.min(5, drill.available) === 1 ? 'exercise' : 'exercises'}`}</button>}
      </div>
      {drill ? <p><strong>{drill.skill.title}</strong> <span className="muted small">{drill.skill.failed} failed · {drill.skill.assisted} assisted{drill.skill.conceptGaps ? ` · ${drill.skill.conceptGaps} tagged concept gaps` : ''} · {drill.skill.attempts} attempts</span></p>
        : <p className="muted">No weak spot stands out yet. Misses and assisted passes show up here as you practice.</p>}
    </section>

    <section className="surface-card today-section" aria-labelledby="next-title">
      <h2 id="next-title">3 · Next on your path</h2>
      {next ? <div className="today-next">
        <span className="eyebrow">{next.reason === 'path' && next.pathTitle ? next.pathTitle : 'Suggested next'}</span>
        <Link className="btn primary inline-button" to={next.lesson?.url ?? next.course.url}>{next.lesson ? `${next.lesson.exerciseId ? 'Continue' : 'Start'}: ${next.lesson.title}` : next.course.title} →</Link>
        <span className="muted small">{next.course.title}{next.course.lessonsTotal ? ` · ${next.course.lessonsDone ?? 0}/${next.course.lessonsTotal} lessons done` : ''}{next.note ? ` · ${next.note}` : ''}</span>
        {next.unmetPrereqs.length > 0 && <span className="muted small">Best after: {next.unmetPrereqs.map((p, i) => <span key={p.id}>{i > 0 && ', '}<Link to={`/course/${p.id}`}>{p.title}</Link></span>)}</span>}
      </div> : <p><strong>Every course is complete ✓</strong></p>}
      {data.pathLessons && <div className="progress-row today-path-progress">
        <span className="xpbar wide" aria-hidden="true"><span className="xpfill" style={{ width: `${Math.round((data.pathLessons.done / Math.max(1, data.pathLessons.total)) * 100)}%` }} /></span>
        <span className="muted small">{data.pathTitle}: {data.pathLessons.done.toLocaleString()}/{data.pathLessons.total.toLocaleString()} lessons</span>
      </div>}
    </section>

    {data.checkpoint && <section className="surface-card today-section" aria-labelledby="checkpoint-title">
      <h2 id="checkpoint-title">Section checkpoint: {data.checkpoint.title}</h2>
      <p className="muted small">A one-try check over the {data.checkpoint.ideasTaught} key ideas of this section you have been taught so far shows what has stuck. Misses go back into your reviews.</p>
      <Link className="btn secondary inline-button" to={`/checkpoint/${encodeURIComponent(data.checkpoint.track)}`}>Take the checkpoint →</Link>
    </section>}

    <p className="small today-links">
      {data.lastVisited && <Link to={data.lastVisited.url}>Last visited: {data.lastVisited.title} →</Link>}
      <Link to="/courses">Browse courses →</Link>
      <Link to="/practice">Custom practice →</Link>
      <Link to="/progress/week">This week →</Link>
      <Link to="/progress/key-ideas">Key ideas →</Link>
    </p>
  </div>;
}

/** Course titles for placement rows, loaded once. */
let courseTitles: Promise<Map<string, string>> | null = null;
function CourseName({ id, fallback }: { id: string; fallback: string }) {
  const [title, setTitle] = useState(fallback);
  useEffect(() => {
    courseTitles ??= api.courses().then((list) => new Map(list.map((c) => [c.id, c.title]))).catch(() => new Map());
    let cancelled = false;
    void courseTitles.then((map) => { if (!cancelled && map.get(id)) setTitle(map.get(id)!); });
    return () => { cancelled = true; };
  }, [id]);
  return <>{title}</>;
}

const EXPERIENCE = [
  { id: 'new', label: 'New to programming', help: 'Start at the beginning of your path.' },
  { id: 'some', label: 'I have written some JavaScript', help: 'Take a short placement check to skip what you know.' },
  { id: 'pro', label: 'I build web apps for work', help: 'Placement checks on the first courses, then straight to the gaps.' },
] as const;
const MINUTES = [10, 15, 30, 60];

/** First-run setup (C3): path, prior experience and minutes per day. Experienced learners are offered a placement check. */
function Onboarding({ onDone }: { onDone: () => void }) {
  const [paths, setPaths] = useState<PathOverview['paths']>([]);
  const [pathId, setPathId] = useState('');
  const [experience, setExperience] = useState<'new' | 'some' | 'pro'>('new');
  const [minutes, setMinutes] = useState(15);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    api.path().then((value) => { setPaths(value.paths); setPathId((current) => current || value.effectivePathId); }).catch((e) => setError(errMsg(e)));
  }, []);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true); setError('');
    try { await api.saveOnboarding({ pathId, experience, minutesPerDay: minutes }); onDone(); }
    catch (e) { setError(errMsg(e)); setBusy(false); }
  };
  const skip = async () => {
    setBusy(true);
    try { await api.saveOnboarding({ dismissed: true }); onDone(); } catch (e) { setError(errMsg(e)); setBusy(false); }
  };
  return <form className="surface-card today-section onboarding" onSubmit={submit} aria-labelledby="onboarding-title">
    <h2 id="onboarding-title">Welcome to BootForge</h2>
    <p className="muted">Three quick questions so Today can line up the right work. You can change all of it later.</p>
    <fieldset className="onboarding-group">
      <legend className="field-label">1. Where are you headed?</legend>
      {paths.map((p) => <label key={p.id} className={`quiz-opt${pathId === p.id ? ' picked' : ''}`}>
        <input type="radio" name="onboarding-path" value={p.id} checked={pathId === p.id} onChange={() => setPathId(p.id)} />
        <span><strong>{p.title}</strong><br /><span className="muted small">{p.audience} About {p.estWeeks} weeks.</span></span>
      </label>)}
      {!paths.length && !error && <p className="muted small" role="status">Loading paths…</p>}
    </fieldset>
    <fieldset className="onboarding-group">
      <legend className="field-label">2. How much do you already know?</legend>
      {EXPERIENCE.map((option) => <label key={option.id} className={`quiz-opt${experience === option.id ? ' picked' : ''}`}>
        <input type="radio" name="onboarding-experience" value={option.id} checked={experience === option.id} onChange={() => setExperience(option.id)} />
        <span><strong>{option.label}</strong><br /><span className="muted small">{option.help}</span></span>
      </label>)}
    </fieldset>
    <fieldset className="onboarding-group onboarding-minutes">
      <legend className="field-label">3. Minutes per day</legend>
      {MINUTES.map((n) => <label key={n} className={`chip${minutes === n ? ' picked' : ''}`}>
        <input type="radio" name="onboarding-minutes" value={n} checked={minutes === n} onChange={() => setMinutes(n)} /> {n} min
      </label>)}
      <p className="muted small">Sets how many new exercises join your daily queue (reviews always come first).</p>
    </fieldset>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="review-actions">
      <button className="btn primary" type="submit" disabled={busy || !pathId}>{busy ? 'Saving…' : 'Set up my plan'}</button>
      <button className="btn ghost" type="button" disabled={busy} onClick={() => void skip()}>Skip for now</button>
    </div>
  </form>;
}
