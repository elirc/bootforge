import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, type CourseSummary, type PracticeMode, type PracticeSet, type PublicExercise } from '../api';
import { ExercisePanel } from '../components/ExercisePanel';
import { METHODS } from '../../../shared/tracks';
import './practice.css';

const MODES: { id: PracticeMode; label: string; help: string }[] = [
  { id: 'daily', label: 'Daily review', help: 'Due reviews, most overdue first, plus a few solved exercises you have not touched in two weeks.' },
  { id: 'unsolved', label: 'New material', help: 'Exercises you have not completed yet.' },
  { id: 'due', label: 'Due reviews', help: 'Review exercises your schedule says are due now.' },
  { id: 'solved', label: 'Refresh solved work', help: 'Re-solve completed exercises to keep them fresh. No extra XP.' },
  { id: 'any', label: 'Anything', help: 'A random mix from the whole pool.' },
];
const COUNTS = [5, 10, 15, 25];

type Outcome = 'passed' | 'skipped';

export function PracticePage() {
  const [params] = useSearchParams();
  const initialMode = MODES.some((m) => m.id === params.get('mode')) ? params.get('mode') as PracticeMode : 'unsolved';
  const [mode, setMode] = useState<PracticeMode>(initialMode);
  const [courseId, setCourseId] = useState(params.get('course') ?? '');
  const [skill, setSkill] = useState(params.get('skill') ?? '');
  const [difficulty, setDifficulty] = useState('');
  const [type, setType] = useState(METHODS.some((m) => m.type === params.get('type')) ? params.get('type')! : '');
  const [count, setCount] = useState(10);
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [session, setSession] = useState<PracticeSet | null>(null);
  const [index, setIndex] = useState(0);
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const panelRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLOListElement>(null);

  useEffect(() => { api.courses().then(setCourses).catch(() => { /* Course filter just stays empty. */ }); }, []);
  // Study modes link here with ?start=1 to begin a drill immediately.
  useEffect(() => { if (params.get('start') === '1') void start(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (session) panelRef.current?.focus(); }, [index, session]);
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

  const start = async (event?: FormEvent) => {
    event?.preventDefault();
    setLoading(true);
    setError('');
    try {
      const set = await api.practice({ mode, courseId, difficulty, type, skill, count });
      setSession(set);
      setIndex(0);
      setOutcomes({});
    } catch (e) { setError(String(e)); }
    finally { setLoading(false); }
  };

  if (session && session.items.length) {
    const finished = index >= session.items.length;
    const passed = Object.values(outcomes).filter((o) => o === 'passed').length;
    const item = session.items[Math.min(index, session.items.length - 1)];
    const advance = () => setIndex((i) => i + 1);
    return <div className="practice-session">
      <p className="breadcrumb"><Link to="/">Courses</Link> / <button className="link-button" onClick={() => setSession(null)}>Practice</button> / Session</p>
      <ol className="practice-progress" aria-label="Session progress" ref={progressRef}>
        {session.items.map((entry, i) => <li key={entry.exercise.id}><button type="button"
          className={`ex-tab${i === index ? ' active' : ''}${outcomes[entry.exercise.id] === 'passed' ? ' solved' : ''}${outcomes[entry.exercise.id] === 'skipped' ? ' skipped' : ''}`}
          onClick={() => setIndex(i)} aria-current={i === index ? 'step' : undefined}
          aria-label={`Exercise ${i + 1}: ${entry.exercise.title}${outcomes[entry.exercise.id] ? `, ${outcomes[entry.exercise.id]}` : ''}`}>
          {outcomes[entry.exercise.id] === 'passed' ? '✓' : outcomes[entry.exercise.id] === 'skipped' ? '–' : i + 1}
        </button></li>)}
      </ol>
      {finished ? <div className="surface-card practice-summary" role="status">
        <h1>Session complete</h1>
        <p>You passed <strong>{passed}</strong> of {session.items.length} exercises{passed < session.items.length ? `, skipped ${session.items.length - passed}` : ''}.</p>
        <p className="muted small">Failed or assisted work is scheduled for review automatically. See <Link to="/learning">My learning</Link> for your queue.</p>
        <div className="review-actions">
          <button className="btn primary" onClick={() => void start()} disabled={loading}>{loading ? 'Loading…' : 'Another round, same filters'}</button>
          <button className="btn secondary" onClick={() => setSession(null)}>Change filters</button>
          <Link className="btn ghost inline-button" to="/stats">View stats</Link>
        </div>
      </div> : <>
        <div className="practice-context">
          <span className="muted small practice-context-text">{index + 1} of {session.items.length} · {item.courseTitle} · {item.lessonTitle}</span>
          <Link className="small practice-context-link" to={item.url} target="_blank" rel="noopener">Open lesson ↗</Link>
        </div>
        {item.reason === 'review' && <div className="review-banner" role="note"><strong>Review{item.skillTitle ? `: ${item.skillTitle}` : ''}.</strong> {item.reviewReason ?? 'Solve this without hints to clear it.'}</div>}
        {item.reason === 'refresh' && <div className="review-banner refresh" role="note"><strong>Refresh.</strong> You solved this a while ago; retrieving it again keeps it fresh.</div>}
        <div ref={panelRef} tabIndex={-1} className="practice-panel">
          <ExercisePanel key={item.exercise.id} exercise={item.exercise as unknown as PublicExercise}
            onSolved={() => setOutcomes((o) => ({ ...o, [item.exercise.id]: 'passed' }))}
            onNext={advance} />
        </div>
        <div className="practice-nav">
          <button className="btn ghost" disabled={index === 0} onClick={() => setIndex((i) => i - 1)}>← Previous</button>
          <span className="spacer" />
          {!outcomes[item.exercise.id] && <button className="btn ghost" onClick={() => { setOutcomes((o) => ({ ...o, [item.exercise.id]: 'skipped' })); advance(); }}>Skip</button>}
          <button className="btn secondary" onClick={advance}>{index === session.items.length - 1 ? 'Finish session' : 'Next →'}</button>
        </div>
      </>}
    </div>;
  }

  return <div className="practice-page">
    <p className="breadcrumb"><Link to="/">Courses</Link> / Practice</p>
    <h1>Practice drill</h1>
    <p className="muted">Work through a random set of exercises from anywhere in the curriculum. Grading, XP, and review scheduling work exactly as they do in lessons.</p>
    <form className="surface-card practice-form" onSubmit={start}>
      <fieldset className="practice-modes">
        <legend className="field-label">What to practice</legend>
        {MODES.map((m) => <label key={m.id} className={`quiz-opt${mode === m.id ? ' picked' : ''}`}>
          <input type="radio" name="mode" value={m.id} checked={mode === m.id} onChange={() => setMode(m.id)} />
          <span><strong>{m.label}</strong><br /><span className="muted small">{m.help}</span></span>
        </label>)}
      </fieldset>
      {skill && <p className="small">Filtered to skill <strong>{skill}</strong> <button type="button" className="link-button" onClick={() => setSkill('')}>Clear</button></p>}
      <div className="practice-filters">
        <div>
          <label className="field-label" htmlFor="practice-course">Course</label>
          <select id="practice-course" className="text-input" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
            <option value="">All courses</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{String(c.order).padStart(2, '0')} · {c.title}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="practice-difficulty">Difficulty</label>
          <select id="practice-difficulty" className="text-input" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
            <option value="">Any</option><option value="1">Warmup</option><option value="2">Standard</option><option value="3">Challenge</option>
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="practice-type">Type</label>
          <select id="practice-type" className="text-input" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">Any</option>{METHODS.map((m) => <option key={m.type} value={m.type}>{m.label}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="practice-count">Exercises</label>
          <select id="practice-count" className="text-input" value={count} onChange={(e) => setCount(Number(e.target.value))}>
            {COUNTS.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
      </div>
      {error && <p className="error" role="alert">Could not build a practice set: {error}</p>}
      {session && !session.items.length && <div className="empty-state" role="status">
        No exercises match these filters{mode === 'due' || mode === 'daily' ? ' — nothing is due for review right now' : ''}. Try widening the course, difficulty, or type.
      </div>}
      <button className="btn primary" type="submit" disabled={loading}>{loading ? 'Building your set…' : 'Start practice'}</button>
    </form>
  </div>;
}
