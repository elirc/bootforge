import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, errMsg, setGradeContext, type CourseSummary, type PracticeMode, type PracticeSet, type PublicExercise } from '../api';
import { ExercisePanel } from '../components/ExercisePanel';
import { METHODS, TRACKS } from '../../../shared/tracks';
import { useTitle } from '../title';
import './practice.css';

const MODES: { id: PracticeMode; label: string; help: string }[] = [
  { id: 'daily', label: 'Daily review', help: 'Due reviews, most overdue first, plus a few solved exercises you have not touched in two weeks.' },
  { id: 'unsolved', label: 'New material', help: 'Exercises you have not completed yet.' },
  { id: 'due', label: 'Due reviews', help: 'Review exercises your schedule says are due now.' },
  { id: 'solved', label: 'Refresh solved work', help: 'Re-solve completed exercises to keep them fresh. No extra XP.' },
  { id: 'any', label: 'Anything', help: 'A random mix from the whole pool.' },
  { id: 'check', label: 'Skill check', help: 'One quick question per lesson of the course you pick below, to find what you already know and where to start. Difficulty and type filters do not apply.' },
];
const COUNTS = [5, 10, 15, 25];
const ACRONYMS = new Set(['api', 'aria', 'crud', 'css', 'csv', 'dom', 'dto', 'fp', 'html', 'http', 'id', 'io', 'js', 'json', 'jwt', 'lru', 'slo', 'sql', 'sse', 'ts', 'ttl', 'ui', 'url']);

type Outcome = 'passed' | 'skipped';
/** What the last request asked for, so an empty result explains itself even if the form changes afterwards. */
type Query = { mode: PracticeMode; filtered: boolean };

const prettify = (part: string) => part.split(/[-_.]+/).filter(Boolean)
  .map((word) => ACRONYMS.has(word.toLowerCase()) ? word.toUpperCase() : word[0].toUpperCase() + word.slice(1)).join(' ');

/** `algorithms/two-pointers` -> "Algorithms › Two Pointers", using the course title when the first segment is a course id. */
function skillLabel(id: string, courses: CourseSummary[]): string {
  const parts = id.split('/').filter(Boolean);
  if (!parts.length) return id;
  const course = parts.length > 1 ? courses.find((c) => c.id === parts[0]) : undefined;
  return [course ? course.title : prettify(parts[0]), ...parts.slice(1).map(prettify)].join(' › ');
}

/** Reads the grade response ExercisePanel may pass along; every field is optional and checked. */
function gradeInfo(result: unknown): { xp: number; cleared: boolean } | null {
  if (!result || typeof result !== 'object') return null;
  const r = result as { xpAwarded?: unknown; reviewCleared?: unknown };
  return { xp: typeof r.xpAwarded === 'number' && Number.isFinite(r.xpAwarded) ? r.xpAwarded : 0, cleared: r.reviewCleared === true };
}

export function PracticePage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const initialMode = MODES.some((m) => m.id === params.get('mode')) ? params.get('mode') as PracticeMode : 'unsolved';
  const [mode, setMode] = useState<PracticeMode>(initialMode);
  const [courseId, setCourseId] = useState(params.get('course') ?? '');
  const [skill, setSkill] = useState(params.get('skill') ?? '');
  const [difficulty, setDifficulty] = useState('');
  const [type, setType] = useState(METHODS.some((m) => m.type === params.get('type')) ? params.get('type')! : '');
  const [count, setCount] = useState(10);
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [session, setSession] = useState<PracticeSet | null>(null);
  const [query, setQuery] = useState<Query | null>(null);
  const [index, setIndex] = useState(0);
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  // XP per exercise from grade responses (a key means a response arrived), and exercises whose pass cleared a review.
  const [xpById, setXpById] = useState<Record<string, number>>({});
  const [cleared, setCleared] = useState<Record<string, true>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const panelRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLOListElement>(null);
  const formHeadingRef = useRef<HTMLHeadingElement>(null);
  const summaryHeadingRef = useRef<HTMLHeadingElement>(null);
  const emptyRef = useRef<HTMLDivElement>(null);
  const autoStart = useRef(params.get('start') === '1');
  // setParams navigates even after unmount (react-router keeps the route alive), so async work must bail.
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  // True while the session's history entry (?session=1) was pushed by this page, so leaving it can pop that entry.
  const pushedSession = useRef(false);

  const active = !!session && session.items.length > 0;
  const finished = active && index >= session!.items.length;
  const view = !active ? 'form' : finished ? 'summary' : 'session';
  const inSessionUrl = params.get('session') === '1';
  const checkSession = active && session!.items.every((entry) => entry.reason === 'check');
  useTitle(view === 'form' ? 'Practice' : view === 'summary' ? `${checkSession ? 'Skill check' : 'Session'} complete · Practice` : `${checkSession ? 'Question' : 'Exercise'} ${index + 1} of ${session!.items.length} · ${checkSession ? 'Skill check' : 'Practice'}`);
  // Grade requests made during a skill check carry context 'check', so failed probes schedule no reviews.
  useEffect(() => { setGradeContext(checkSession ? 'check' : undefined); return () => setGradeContext(undefined); }, [checkSession]);

  /** The current query string minus the one-shot start flag and the session marker. */
  const baseSearch = () => {
    const next = new URLSearchParams(params);
    next.delete('start');
    next.delete('session');
    return next;
  };

  // Load courses first so a deep link with an unknown ?course= is caught before it fails the request.
  useEffect(() => {
    api.courses().then((list) => list, () => null).then((list) => {
      if (!alive.current) return;
      if (list) setCourses(list);
      const requested = params.get('course') ?? '';
      const unknown = !!requested && !!list && !list.some((c) => c.id === requested);
      if (unknown) {
        setCourseId('');
        setNotice(`No course matches “${requested}”, so the course filter was reset to all courses.`);
        const next = baseSearch();
        next.delete('course');
        setParams(next, { replace: true });
      }
      // Study modes link here with ?start=1 to begin a drill immediately.
      if (autoStart.current) {
        autoStart.current = false;
        // An unknown course already dropped start=1 above and does not auto-start. Otherwise drop start=1
        // now (the request below takes a moment, so this replace settles before the session entry is pushed).
        if (!unknown) { setParams(baseSearch(), { replace: true }); void start(); }
      }
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Browser Back from a session pops ?session=1: return to the form. A reload or Forward onto a session
  // that no longer exists in memory just drops the marker.
  useEffect(() => {
    if (!inSessionUrl && active) { pushedSession.current = false; setSession(null); }
    else if (inSessionUrl && !active && !loading) setParams(baseSearch(), { replace: true });
  }, [inSessionUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (session) panelRef.current?.focus(); }, [index, session]);
  // Move focus to the heading of whichever view replaced the previous one.
  const prevView = useRef(view);
  useEffect(() => {
    if (prevView.current === view) return;
    prevView.current = view;
    if (view === 'summary') summaryHeadingRef.current?.focus();
    else if (view === 'form' && !(session && !session.items.length)) formHeadingRef.current?.focus();
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps
  // An empty result renders at the top of the form; focusing it also scrolls it into view on phones.
  useEffect(() => { if (session && !session.items.length) emptyRef.current?.focus(); }, [session]);
  // On phones the progress strip is one sideways-scrolling row; keep the current step centred in it.
  // Only the strip scrolls (never the page), and only when it actually overflows.
  useEffect(() => {
    const strip = progressRef.current;
    const step = strip?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!strip || !step || strip.scrollWidth <= strip.clientWidth) return;
    const s = strip.getBoundingClientRect(), e = step.getBoundingClientRect();
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    strip.scrollBy({ left: e.left + e.width / 2 - (s.left + s.width / 2), behavior: reduce ? 'auto' : 'smooth' });
  }, [index, session]);

  const start = async () => {
    setError('');
    setNotice('');
    if (mode === 'check' && !courseId) { setError('Choose a course for the skill check.'); return; }
    setLoading(true);
    try {
      const set = await api.practice({ mode, courseId, difficulty, type, skill, count });
      if (!alive.current) return;
      setSession(set);
      setQuery({ mode, filtered: !!(courseId || difficulty || type || skill) });
      setIndex(0);
      setOutcomes({});
      setXpById({});
      setCleared({});
      // A new session gets its own history entry (?session=1) so Back returns to the form instead of leaving
      // the page; "Another round" reuses the entry it is already on. Deep links dropped start=1 before the
      // request (see the courses effect), so a reload never silently rolls a new set.
      const base = baseSearch();
      const withSession = new URLSearchParams(base);
      withSession.set('session', '1');
      if (!set.items.length) {
        if (params.has('start') || params.has('session')) setParams(base, { replace: true });
        pushedSession.current = false;
      }
      else if (inSessionUrl) setParams(withSession, { replace: true });
      else { setParams(withSession); pushedSession.current = true; }
    } catch (e) { setError(errMsg(e)); }
    finally { setLoading(false); }
  };
  const submit = (event: FormEvent) => { event.preventDefault(); void start(); };
  const leaveSession = () => {
    if (pushedSession.current) { navigate(-1); return; } // the URL effect clears the session
    setSession(null);
    if (inSessionUrl) setParams(baseSearch(), { replace: true });
  };

  if (active) {
    const items = session!.items;
    const item = items[Math.min(index, items.length - 1)];
    const advance = () => setIndex((i) => i + 1);
    const last = index === items.length - 1;
    const lessonSkill = item.skillTitle === `${item.courseTitle}: ${item.lessonTitle}`;
    const passed = items.filter((entry) => outcomes[entry.exercise.id] === 'passed').length;
    const skipped = items.filter((entry) => outcomes[entry.exercise.id] === 'skipped').length;
    const notPassed = items.length - passed - skipped;
    const xpKnown = Object.keys(xpById).length > 0 || passed === 0;
    const xpTotal = Object.values(xpById).reduce((sum, n) => sum + n, 0);
    const clearedCount = Object.keys(cleared).length;
    const hadReviews = items.some((entry) => entry.reason === 'review');
    const isCheck = items.length > 0 && items.every((entry) => entry.reason === 'check');
    // Lesson URL without the ?exercise= deep link, for "study this lesson" links in the check summary.
    const lessonUrl = (url: string) => url.split('?')[0];
    const firstGap = isCheck ? items.find((entry) => outcomes[entry.exercise.id] !== 'passed') : undefined;
    const recordPass = (id: string, result?: unknown) => {
      setOutcomes((o) => ({ ...o, [id]: 'passed' }));
      const info = gradeInfo(result);
      if (!info) return;
      setXpById((m) => ({ ...m, [id]: (m[id] ?? 0) + info.xp }));
      if (info.cleared) setCleared((m) => ({ ...m, [id]: true }));
    };
    return <div className="practice-session">
      <p className="breadcrumb"><Link to="/">Courses</Link> / <button className="link-button" onClick={leaveSession}>Practice</button> / Session</p>
      <ol className="practice-progress" aria-label="Session progress" ref={progressRef}>
        {items.map((entry, i) => <li key={entry.exercise.id}><button type="button"
          className={`ex-tab${i === index ? ' active' : ''}${outcomes[entry.exercise.id] === 'passed' ? ' solved' : ''}${outcomes[entry.exercise.id] === 'skipped' ? ' skipped' : ''}`}
          onClick={() => setIndex(i)} aria-current={i === index ? 'step' : undefined}
          aria-label={`Exercise ${i + 1}: ${entry.exercise.title}${outcomes[entry.exercise.id] ? `, ${outcomes[entry.exercise.id]}` : ''}`}>
          {outcomes[entry.exercise.id] === 'passed' ? '✓' : outcomes[entry.exercise.id] === 'skipped' ? '–' : i + 1}
        </button></li>)}
      </ol>
      {finished ? <div className="surface-card practice-summary" role="status">
        <h1 ref={summaryHeadingRef} tabIndex={-1}>{isCheck ? 'Skill check complete' : 'Session complete'}</h1>
        <p className="practice-summary-counts">Passed <strong>{passed}</strong> · not passed <strong>{notPassed}</strong> · skipped <strong>{skipped}</strong> <span className="muted">of {items.length} {items.length === 1 ? 'exercise' : 'exercises'}</span></p>
        {(xpKnown || clearedCount > 0) && <p className="practice-summary-earned">
          {xpKnown && <><strong>{xpTotal.toLocaleString()} XP</strong> earned</>}
          {xpKnown && (hadReviews || clearedCount > 0) && ' · '}
          {(hadReviews || clearedCount > 0) && <><strong>{clearedCount}</strong> {clearedCount === 1 ? 'review' : 'reviews'} cleared</>}
        </p>}
        {isCheck && <div className="check-result">
          <p>{firstGap
            ? <>Start with <Link to={lessonUrl(firstGap.url)}><strong>{firstGap.lessonTitle}</strong></Link>, the first lesson you did not pass. Lessons you passed are worth a quick skim rather than a full study.</>
            : <>You passed every lesson probe in <strong>{items[0].courseTitle}</strong>. Go straight to the challenges, or try the Practice Lab to confirm.</>}</p>
          <ol className="check-lessons">
            {items.map((entry) => { const outcome = outcomes[entry.exercise.id]; return <li key={entry.exercise.id} className={outcome === 'passed' ? 'known' : 'gap'}>
              <span aria-hidden="true">{outcome === 'passed' ? '✓' : outcome === 'skipped' ? '–' : '✗'}</span>{' '}
              <Link to={lessonUrl(entry.url)}>{entry.lessonTitle}</Link>{' '}
              <span className="muted small">{outcome === 'passed' ? 'known' : outcome === 'skipped' ? 'skipped: study it' : 'study it'}</span>
            </li>; })}
          </ol>
        </div>}
        <p className="muted small">{isCheck ? 'Missed check questions are not added to your review queue; passed ones are, so they stay fresh.' : 'Failed or assisted work is scheduled for review automatically.'} See <Link to="/learning">My learning</Link> for your queue.</p>
        <div className="review-actions">
          <button className="btn primary" onClick={() => void start()} disabled={loading}>{loading ? 'Loading…' : isCheck ? 'Retake the check' : 'Another round, same filters'}</button>
          <button className="btn secondary" onClick={leaveSession}>Change filters</button>
          <Link className="btn ghost inline-button" to="/stats">View stats</Link>
        </div>
        {error && <p className="error" role="alert">Could not build a practice set: {error}</p>}
      </div> : <>
        <div className="practice-context">
          <span className="muted small practice-context-text">{index + 1} of {items.length} · {item.courseTitle} · {item.lessonTitle}</span>
          <Link className="small practice-context-link" to={item.url} target="_blank" rel="noopener">Open lesson ↗</Link>
        </div>
        {item.reason === 'review' && <div className="review-banner" role="note"><strong>Review{item.skillTitle && !lessonSkill ? `: ${item.skillTitle}` : ''}.</strong> {item.reviewReason ?? 'Solve this without hints to clear it.'}</div>}
        {item.reason === 'refresh' && <div className="review-banner refresh" role="note"><strong>Refresh.</strong> You solved this a while ago; retrieving it again keeps it fresh.</div>}
        {item.reason === 'check' && <div className="review-banner refresh" role="note"><strong>Skill check.</strong> Answer without hints or reveals so the result shows what you already know. Skip anything you have not learned yet.</div>}
        <div ref={panelRef} tabIndex={-1} className="practice-panel" role="group" aria-label={`Exercise ${index + 1} of ${items.length}: ${item.exercise.title}`}>
          <ExercisePanel key={item.exercise.id} exercise={item.exercise as unknown as PublicExercise}
            onSolved={(_mastery?: string, result?: unknown) => recordPass(item.exercise.id, result)}
            onNext={advance} nextLabel={last ? 'Finish session →' : undefined} />
        </div>
        <div className="practice-nav">
          <button className="btn ghost" disabled={index === 0} onClick={() => setIndex((i) => i - 1)}>← Previous</button>
          <span className="spacer" />
          {!outcomes[item.exercise.id] && <button className="btn ghost" onClick={() => { setOutcomes((o) => ({ ...o, [item.exercise.id]: 'skipped' })); advance(); }}>Skip</button>}
          <button className="btn secondary" onClick={advance}>{last ? 'Finish session →' : 'Next →'}</button>
        </div>
      </>}
    </div>;
  }

  const emptyMessage = (q: Query) => {
    if (q.mode === 'check') return <>This course has no quick-check questions. Try <button type="button" className="link-button" onClick={() => setMode('unsolved')}>New material</button> instead.</>;
    const review = q.mode === 'due' || q.mode === 'daily';
    const tryNew = <> Try <button type="button" className="link-button" onClick={() => setMode('unsolved')}>New material</button>.</>;
    if (review && !q.filtered) return <>You’re all caught up — nothing is due for review right now.{tryNew}</>;
    if (review) return <>Nothing is due for review with these filters. Widen the course, difficulty, type, or skill, or{' '}
      <button type="button" className="link-button" onClick={() => setMode('unsolved')}>try New material</button>.</>;
    if (q.filtered) return <>No exercises match these filters. Try widening the course, difficulty, type, or skill.</>;
    if (q.mode === 'unsolved') return <>You’ve completed every exercise. Try <button type="button" className="link-button" onClick={() => setMode('solved')}>Refresh solved work</button>.</>;
    if (q.mode === 'solved') return <>You haven’t completed any exercises yet.{tryNew}</>;
    return <>No exercises are available right now.</>;
  };

  return <div className="practice-page">
    <p className="breadcrumb"><Link to="/">Courses</Link> / Practice</p>
    <h1 ref={formHeadingRef} tabIndex={-1}>Practice drill</h1>
    <p className="muted">Work through a random set of exercises from anywhere in the curriculum. Grading, XP, and review scheduling work exactly as they do in lessons.</p>
    <form className="surface-card practice-form" onSubmit={submit}>
      {session && !session.items.length && query && <div className="empty-state practice-empty" role="status" tabIndex={-1} ref={emptyRef}>{emptyMessage(query)}</div>}
      {error && <p className="error" role="alert">Could not build a practice set: {error}</p>}
      {notice && <p className="small practice-notice" role="status">{notice}</p>}
      <fieldset className="practice-modes">
        <legend className="field-label">What to practice</legend>
        {MODES.map((m) => <label key={m.id} className={`quiz-opt${mode === m.id ? ' picked' : ''}`}>
          <input type="radio" name="mode" value={m.id} checked={mode === m.id} onChange={() => setMode(m.id)} />
          <span><strong>{m.label}</strong><br /><span className="muted small">{m.help}</span></span>
        </label>)}
      </fieldset>
      {skill && <p className="small">Filtered to skill <strong title={skill}>{skillLabel(skill, courses)}</strong> <button type="button" className="link-button" onClick={() => setSkill('')}>Clear</button></p>}
      <div className="practice-filters">
        <div>
          <label className="field-label" htmlFor="practice-course">Course</label>
          <select id="practice-course" className="text-input" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
            <option value="">All courses</option>
            {TRACKS.map((t) => { const items = courses.filter((c) => c.track === t.id); return items.length ? <optgroup key={t.id} label={t.title}>
              {items.map((c) => <option key={c.id} value={c.id}>{String(c.order).padStart(2, '0')} · {c.title}</option>)}
            </optgroup> : null; })}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="practice-difficulty">Difficulty</label>
          <select id="practice-difficulty" className="text-input" disabled={mode === 'check'} value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
            <option value="">Any</option><option value="1">Warmup</option><option value="2">Standard</option><option value="3">Challenge</option>
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="practice-type">Type</label>
          <select id="practice-type" className="text-input" disabled={mode === 'check'} value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">Any</option>{METHODS.map((m) => <option key={m.type} value={m.type}>{m.label}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="practice-count">Exercises</label>
          <select id="practice-count" className="text-input" disabled={mode === 'check'} value={count} onChange={(e) => setCount(Number(e.target.value))}>
            {COUNTS.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
      </div>
      <button className="btn primary" type="submit" disabled={loading}>{loading ? 'Building your set…' : 'Start practice'}</button>
    </form>
  </div>;
}
