import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, errMsg, type CourseSummary, type PracticeMode, type PracticeSet } from '../api';
import { PracticeSession } from '../components/PracticeSession';
import { METHODS, TRACKS } from '../../../shared/tracks';
import { ideaById } from '../../../shared/key-ideas';
import { useTitle } from '../title';
import './practice.css';

/** The modes the UI offers. 'due' and 'any' were cut (seat 4 F4): old links still work and map onto these. */
type UiMode = 'daily' | 'unsolved' | 'solved' | 'check';
const MODES: { id: UiMode; label: string; help: string }[] = [
  { id: 'daily', label: 'Daily review', help: 'Everything due for review, most overdue first, plus a few solved exercises you have not touched in two weeks.' },
  { id: 'unsolved', label: 'New material', help: 'Exercises you have not completed yet.' },
  { id: 'solved', label: 'Refresh solved work', help: 'Re-solve completed exercises from memory to keep them fresh.' },
  { id: 'check', label: 'Skill check', help: 'Two one-try questions per lesson of the course you pick below. Pass both to test out of a lesson. Difficulty and format filters do not apply.' },
];
const LEGACY_MODES: Record<string, UiMode> = { due: 'daily', any: 'unsolved' };
const COUNTS = [5, 10, 15, 25];
const TIME_LIMITS = [5, 10, 15, 20, 30];
const ACRONYMS = new Set(['api', 'aria', 'crud', 'css', 'csv', 'dom', 'dto', 'fp', 'html', 'http', 'id', 'io', 'js', 'json', 'jwt', 'lru', 'slo', 'sql', 'sse', 'ts', 'ttl', 'ui', 'url']);

/** What the last request asked for, so an empty result explains itself even if the form changes afterwards. */
type Query = { mode: UiMode; filtered: boolean };

const prettify = (part: string) => part.split(/[-_.]+/).filter(Boolean)
  .map((word) => ACRONYMS.has(word.toLowerCase()) ? word.toUpperCase() : word[0].toUpperCase() + word.slice(1)).join(' ');

/** `algorithms/two-pointers` -> "Algorithms › Two Pointers", using the course title when the first segment is a course id. */
function skillLabel(id: string, courses: CourseSummary[]): string {
  const parts = id.split('/').filter(Boolean);
  if (!parts.length) return id;
  const course = parts.length > 1 ? courses.find((c) => c.id === parts[0]) : undefined;
  return [course ? course.title : prettify(parts[0]), ...parts.slice(1).map(prettify)].join(' › ');
}

const parseMode = (value: string | null): UiMode | null => (value && MODES.some((m) => m.id === value) ? value as UiMode : value ? LEGACY_MODES[value] ?? null : null);

export function PracticePage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const urlMode = parseMode(params.get('mode'));
  const [mode, setMode] = useState<UiMode>(urlMode ?? 'unsolved');
  const [courseId, setCourseId] = useState(params.get('course') ?? '');
  // The default scope for a learner without a path course: the courses they have started (F5).
  const [courseIds, setCourseIds] = useState<string[]>([]);
  // ?concept=<id> ("Practice this idea" on key-idea cards) is the same filter as ?skill=<id>.
  const [skill, setSkill] = useState(params.get('skill') ?? params.get('concept') ?? '');
  const [difficulty, setDifficulty] = useState('');
  const [type, setType] = useState(METHODS.some((m) => m.type === params.get('type')) ? params.get('type')! : '');
  const [count, setCount] = useState(10);
  const [timed, setTimed] = useState(false);
  const [minutes, setMinutes] = useState(10);
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [session, setSession] = useState<PracticeSet | null>(null);
  const [sessionKey, setSessionKey] = useState(0);
  const [sessionMode, setSessionMode] = useState<PracticeMode>('unsolved');
  const [sessionLimit, setSessionLimit] = useState<number | null>(null);
  const [query, setQuery] = useState<Query | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const formHeadingRef = useRef<HTMLHeadingElement>(null);
  const emptyRef = useRef<HTMLDivElement>(null);
  const autoStart = useRef(params.get('start') === '1');
  // setParams navigates even after unmount (react-router keeps the route alive), so async work must bail.
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  // True while the session's history entry (?session=1) was pushed by this page, so leaving it can pop that entry.
  const pushedSession = useRef(false);

  const active = !!session && session.items.length > 0;
  const inSessionUrl = params.get('session') === '1';
  useTitle(active ? 'Session · Practice' : 'Practice');

  /** The current query string minus the one-shot start flag and the session marker. */
  const baseSearch = () => {
    const next = new URLSearchParams(params);
    next.delete('start');
    next.delete('session');
    return next;
  };

  // Load courses first so a deep link with an unknown ?course= is caught before it fails the request.
  // Without a mode in the URL, ask the server where to start (due reviews, else the path's course or the started ones).
  useEffect(() => {
    Promise.all([api.courses().catch(() => null), urlMode || params.get('course') || params.get('skill') || params.get('concept') ? Promise.resolve(null) : api.practiceDefaults().catch(() => null)]).then(([list, defaults]) => {
      if (!alive.current) return;
      if (list) setCourses(list);
      const requested = params.get('course') ?? '';
      const unknown = !!requested && !!list && !list.some((c) => c.id === requested);
      if (unknown) {
        setCourseId('');
        setNotice(`No course matches “${requested}”, so the course filter was reset.`);
        const next = baseSearch();
        next.delete('course');
        setParams(next, { replace: true });
      }
      if (defaults) {
        const title = (id?: string) => list?.find((c) => c.id === id)?.title ?? id;
        if (defaults.mode === 'daily') { setMode('daily'); setNotice('You have reviews due, so Practice starts with your daily review.'); }
        else if (defaults.courseId) { setMode('unsolved'); setCourseId(defaults.courseId); setNotice(defaults.reason === 'path' ? `Scoped to ${title(defaults.courseId)}, your current course on your path.` : `Scoped to ${title(defaults.courseId)}, the first course on the suggested path.`); }
        else if (defaults.courseIds?.length) { setMode('unsolved'); setCourseIds(defaults.courseIds); setNotice(`Scoped to the ${defaults.courseIds.length === 1 ? 'course' : `${defaults.courseIds.length} courses`} you have started.`); }
      }
      // Links can carry ?start=1 to begin a drill immediately.
      if (autoStart.current) {
        autoStart.current = false;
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

  useEffect(() => { if (session && !session.items.length) emptyRef.current?.focus(); }, [session]);
  const wasActive = useRef(active);
  useEffect(() => { if (wasActive.current && !active) formHeadingRef.current?.focus(); wasActive.current = active; }, [active]);

  const start = async () => {
    setError('');
    if (mode === 'check' && !courseId) { setError('Choose a course for the skill check.'); return; }
    setLoading(true);
    try {
      const scope = courseId ? { courseId } : courseIds.length && mode !== 'daily' ? { courseIds } : {};
      const set = await api.practice({ mode, ...scope, difficulty, type, skill, count });
      if (!alive.current) return;
      setSession(set);
      setSessionKey((n) => n + 1);
      setSessionMode(mode);
      setSessionLimit(timed && mode !== 'check' ? minutes * 60 : null);
      setQuery({ mode, filtered: !!(courseId || courseIds.length || difficulty || type || skill) });
      // A new session gets its own history entry (?session=1) so Back returns to the form instead of leaving
      // the page; "Another round" reuses the entry it is already on.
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
    return <PracticeSession key={sessionKey} set={session!} mode={sessionMode} timeLimitSeconds={sessionLimit}
      onExit={leaveSession} onRestart={() => void start()}
      breadcrumb={<p className="breadcrumb"><Link to="/">Today</Link> / <button className="link-button" onClick={leaveSession}>Practice</button> / Session</p>} />;
  }

  const emptyMessage = (q: Query) => {
    if (q.mode === 'check') return <>This course has no skill-check questions: its lessons offer no output, fill-in or code probes{session?.closedOnlyLessons ? ` (${session.closedOnlyLessons} ${session.closedOnlyLessons === 1 ? 'lesson has' : 'lessons have'} only multiple-choice-style questions, which can't test you out)` : ''}. Try <button type="button" className="link-button" onClick={() => setMode('unsolved')}>New material</button> instead.</>;
    const tryNew = <> Try <button type="button" className="link-button" onClick={() => setMode('unsolved')}>New material</button>.</>;
    if (q.mode === 'daily' && !q.filtered) return <>You’re all caught up — nothing is due for review right now.{tryNew}</>;
    if (q.mode === 'daily') return <>Nothing is due for review with these filters. Widen the course, difficulty, format, or skill, or{' '}
      <button type="button" className="link-button" onClick={() => setMode('unsolved')}>try New material</button>.</>;
    if (q.filtered) return <>No exercises match these filters. Try widening the course, difficulty, format, or skill.</>;
    if (q.mode === 'unsolved') return <>You’ve completed every exercise. Try <button type="button" className="link-button" onClick={() => setMode('solved')}>Refresh solved work</button>.</>;
    if (q.mode === 'solved') return <>You haven’t completed any exercises yet.{tryNew}</>;
    return <>No exercises are available right now.</>;
  };
  const scopeTitles = courseIds.map((id) => courses.find((c) => c.id === id)?.title ?? id);

  return <div className="practice-page">
    <p className="breadcrumb"><Link to="/">Today</Link> / Practice</p>
    <h1 ref={formHeadingRef} tabIndex={-1}>Practice</h1>
    <p className="muted">Build a custom drill. Grading, XP and review scheduling work exactly as they do in lessons. Your daily queue lives on <Link to="/">Today</Link>.</p>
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
      {/* Study modes, folded in: one chip per format (seat 4: the Study page was only a launcher for this filter). */}
      <div className="format-row" role="group" aria-label="Format">
        <span className="field-label">Format</span>
        <div className="format-chips">
          <button type="button" className={`chip${type === '' ? ' picked' : ''}`} aria-pressed={type === ''} disabled={mode === 'check'} onClick={() => setType('')}>All formats</button>
          {METHODS.map((m) => <button key={m.type} type="button" className={`chip${type === m.type ? ' picked' : ''}`} aria-pressed={type === m.type} disabled={mode === 'check'}
            title={`${m.method}: ${m.blurb}`} onClick={() => setType(m.type)}><span aria-hidden="true">{m.icon}</span> {m.label}</button>)}
        </div>
        {type && mode !== 'check' && <p className="muted small">{METHODS.find((m) => m.type === type)?.method}: {METHODS.find((m) => m.type === type)?.blurb}</p>}
      </div>
      {skill && <p className="small">Filtered to {ideaById(skill) ? 'key idea' : 'skill'} <strong title={skill}>{ideaById(skill)?.title ?? skillLabel(skill, courses)}</strong> <button type="button" className="link-button" onClick={() => setSkill('')}>Clear</button></p>}
      {!courseId && courseIds.length > 0 && <p className="small">Drawing from your started {courseIds.length === 1 ? 'course' : 'courses'}: {scopeTitles.slice(0, 4).join(', ')}{scopeTitles.length > 4 ? ` and ${scopeTitles.length - 4} more` : ''}. <button type="button" className="link-button" onClick={() => setCourseIds([])}>Use all courses</button></p>}
      <div className="practice-filters">
        <div>
          <label className="field-label" htmlFor="practice-course">Course</label>
          <select id="practice-course" className="text-input" value={courseId} onChange={(e) => { setCourseId(e.target.value); setCourseIds([]); }}>
            <option value="">{courseIds.length ? 'Started courses' : 'All courses'}</option>
            {TRACKS.map((t) => { const items = courses.filter((c) => c.track === t.id); return items.length ? <optgroup key={t.id} label={t.title}>
              {items.map((c) => <option key={c.id} value={c.id}>{String(c.order).padStart(2, '0')} · {c.title}</option>)}
            </optgroup> : null; })}
            {/* Courses whose track this build does not know still appear. */}
            {courses.filter((c) => !TRACKS.some((t) => t.id === c.track)).map((c) => <option key={c.id} value={c.id}>{String(c.order).padStart(2, '0')} · {c.title}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="practice-difficulty">Difficulty</label>
          <select id="practice-difficulty" className="text-input" disabled={mode === 'check'} value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
            <option value="">Any</option><option value="1">Warmup</option><option value="2">Standard</option><option value="3">Challenge</option>
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="practice-count">Exercises</label>
          <select id="practice-count" className="text-input" disabled={mode === 'check'} value={count} onChange={(e) => setCount(Number(e.target.value))}>
            {COUNTS.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
        <div>
          <span className="field-label">Timed</span>
          <label className="small practice-timed"><input type="checkbox" checked={timed} disabled={mode === 'check'} onChange={(e) => setTimed(e.target.checked)} /> Countdown</label>
          {timed && <select aria-label="Minutes for the session" className="text-input" disabled={mode === 'check'} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
            {TIME_LIMITS.map((n) => <option key={n} value={n}>{n} min</option>)}
          </select>}
        </div>
      </div>
      {timed && mode !== 'check' && <p className="muted small">A timed session shows a countdown and your time per exercise at the end. Running over is fine: nothing is penalised.</p>}
      <button className="btn primary" type="submit" disabled={loading}>{loading ? 'Building your set…' : 'Start practice'}</button>
    </form>
  </div>;
}
