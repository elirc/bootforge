import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, errMsg, setGradeContext, type ActivityStats, type CourseSummary, type PracticeMode, type PracticeSet, type PublicExercise } from '../api';
import { ExercisePanel } from '../components/ExercisePanel';
import { prefersReducedMotion } from '../components/Settings';
import { METHODS, TRACKS } from '../../../shared/tracks';
import { Icon, MethodIcon } from '../icons';
import { useTitle } from '../title';
import './practice.css';

const MODES: { id: PracticeMode; label: string; help: string }[] = [
  { id: 'daily', label: 'Daily review', help: 'Due reviews, most overdue first, plus a few solved exercises you have not touched in two weeks.' },
  { id: 'unsolved', label: 'New material', help: 'Exercises you have not completed yet.' },
  { id: 'due', label: 'Due reviews', help: 'Review exercises your schedule says are due now.' },
  { id: 'solved', label: 'Refresh solved work', help: 'Re-solve completed exercises to keep them fresh. No extra XP.' },
  { id: 'any', label: 'Anything', help: 'A random mix from the whole pool.' },
  { id: 'check', label: 'Skill check', help: 'Two quick questions per lesson of the course you pick, up to 12 lessons per run. Lessons you pass can be marked as known so the path skips them. A long course continues where the last run stopped. Difficulty, type and count do not apply.' },
];
const COUNTS = [5, 10, 15, 25];
const ACRONYMS = new Set(['api', 'aria', 'crud', 'css', 'csv', 'dom', 'dto', 'fp', 'html', 'http', 'id', 'io', 'js', 'json', 'jwt', 'lru', 'slo', 'sql', 'sse', 'ts', 'ttl', 'ui', 'url']);
/** Timed mode: seconds per exercise by type. A visible countdown only; nothing is enforced. */
const TIME_LIMIT: Record<string, number> = { code: 300, written: 240, steps: 180 };
const DEFAULT_TIME_LIMIT = 90;

type Outcome = 'passed' | 'skipped';
/** What the last request asked for, so an empty result explains itself even if the form changes afterwards. */
type Query = { mode: PracticeMode; filtered: boolean };
type Item = PracticeSet['items'][number];
type LessonRef = { courseId: string; moduleId: string; lessonId: string };

const prettify = (part: string) => part.split(/[-_.]+/).filter(Boolean)
  .map((word) => ACRONYMS.has(word.toLowerCase()) ? word.toUpperCase() : word[0].toUpperCase() + word.slice(1)).join(' ');
const methodLabel = (type: string) => METHODS.find((m) => m.type === type)?.label ?? type;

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

function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60), s = total % 60;
  return m ? `${m} min${s ? ` ${s} s` : ''}` : `${s} s`;
}
const clock = (seconds: number) => `${Math.floor(Math.abs(seconds) / 60)}:${String(Math.abs(seconds) % 60).padStart(2, '0')}`;

/** Timed mode countdown for one exercise; keyed by exercise id so it restarts on each one. */
function Countdown({ seconds }: { seconds: number }) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => setLeft(seconds - Math.floor((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, [seconds]);
  const up = left <= 0;
  return <span className={`practice-timer${up ? ' up' : left <= 15 ? ' low' : ''}`}>
    <Icon name="clock" size={16} />
    <span role="timer" aria-label={up ? 'Time is up' : `${clock(left)} left`}>{up ? `Time is up · ${clock(left)} over` : `${clock(left)} left`}</span>
    {up && <span className="visually-hidden" role="status">Time is up. Finish when you are ready.</span>}
  </span>;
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
  const [timed, setTimed] = useState(params.get('timed') === '1');
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [activity, setActivity] = useState<ActivityStats | null>(null);
  const [session, setSession] = useState<PracticeSet | null>(null);
  const [query, setQuery] = useState<Query | null>(null);
  const [index, setIndex] = useState(0);
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  // Passes that used hints or a reveal; a skill check only counts unassisted passes as "known".
  const [assisted, setAssisted] = useState<Record<string, true>>({});
  // Exercises with at least one submission that did not pass; skipping one afterwards still counts as not passed.
  const [failed, setFailed] = useState<Record<string, true>>({});
  // XP per exercise from grade responses (a key means a response arrived), and exercises whose pass cleared a review.
  const [xpById, setXpById] = useState<Record<string, number>>({});
  const [cleared, setCleared] = useState<Record<string, true>>({});
  // Session timing: wall clock for the whole set, and time spent on each exercise.
  const [startedAt, setStartedAt] = useState(0);
  const [endedAt, setEndedAt] = useState(0);
  const timeById = useRef<Record<string, number>>({});
  const entered = useRef<{ id: string; at: number } | null>(null);
  // Skill check: lessons marked known from this summary (kept for Undo).
  const [marked, setMarked] = useState<LessonRef[] | null>(null);
  const [markBusy, setMarkBusy] = useState(false);
  const [markError, setMarkError] = useState('');
  const [markNote, setMarkNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const panelRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLOListElement>(null);
  const formHeadingRef = useRef<HTMLHeadingElement>(null);
  const summaryHeadingRef = useRef<HTMLHeadingElement>(null);
  const emptyRef = useRef<HTMLDivElement>(null);
  const undoRef = useRef<HTMLButtonElement>(null);
  const markRef = useRef<HTMLButtonElement>(null);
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
    api.activity().then((value) => { if (alive.current) setActivity(value); }, () => { /* Method chips just show no counts. */ });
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
      // Links from Today, Skills and the course page use ?start=1 to begin a drill immediately.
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
  // Time per exercise: close the previous item's stint whenever the visible item changes.
  useEffect(() => {
    const now = Date.now();
    if (entered.current) timeById.current[entered.current.id] = (timeById.current[entered.current.id] ?? 0) + now - entered.current.at;
    const item = session && index < session.items.length ? session.items[index] : null;
    entered.current = item ? { id: item.exercise.id, at: now } : null;
  }, [index, session]);
  useEffect(() => { if (finished) setEndedAt(Date.now()); }, [finished]);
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
    strip.scrollBy({ left: e.left + e.width / 2 - (s.left + s.width / 2), behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [index, session]);

  const start = async () => {
    setError('');
    setNotice('');
    if (mode === 'check' && !courseId) { setError('Choose a course for the skill check.'); return; }
    setLoading(true);
    try {
      const set = await api.practice({ mode, courseId, difficulty, type, skill, count });
      if (!alive.current) return;
      timeById.current = {};
      entered.current = null;
      setSession(set);
      setQuery({ mode, filtered: !!(courseId || difficulty || type || skill) });
      setIndex(0);
      setOutcomes({});
      setAssisted({});
      setFailed({});
      setXpById({});
      setCleared({});
      setMarked(null); setMarkNote(''); setMarkError('');
      setStartedAt(Date.now());
      setEndedAt(0);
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
  const submit = (event: FormEvent) => { event.preventDefault(); if (!loading) void start(); };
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
    const skipped = items.filter((entry) => outcomes[entry.exercise.id] === 'skipped' && !failed[entry.exercise.id]).length;
    const notPassed = items.length - passed - skipped;
    const xpKnown = Object.keys(xpById).length > 0 || passed === 0;
    const xpTotal = Object.values(xpById).reduce((sum, n) => sum + n, 0);
    const clearedCount = Object.keys(cleared).length;
    const hadReviews = items.some((entry) => entry.reason === 'review');
    const isCheck = items.length > 0 && items.every((entry) => entry.reason === 'check');
    // Lesson URL without the ?exercise= deep link, for "study this lesson" links in the check summary.
    const lessonUrl = (url: string) => url.split('?')[0];
    const recordPass = (id: string, mastery?: string, result?: unknown) => {
      setOutcomes((o) => ({ ...o, [id]: 'passed' }));
      if (mastery === 'assisted') setAssisted((m) => ({ ...m, [id]: true }));
      const info = gradeInfo(result);
      if (!info) return;
      setXpById((m) => ({ ...m, [id]: (m[id] ?? 0) + info.xp }));
      if (info.cleared) setCleared((m) => ({ ...m, [id]: true }));
    };

    // Skill check: group the probes by lesson. A lesson is known only if every probe passed without help.
    // `known` here means eligible: nothing is marked as known until the learner presses the button.
    const lessons: { key: string; ref: LessonRef; title: string; url: string; probes: Item[]; known: boolean; passedCount: number; skippedCount: number; state: 'passed' | 'missed' | 'skipped' }[] = [];
    if (isCheck) {
      for (const entry of items) {
        const key = `${entry.courseId}/${entry.moduleId}/${entry.lessonId}`;
        let lesson = lessons.find((l) => l.key === key);
        if (!lesson) {
          lesson = { key, ref: { courseId: entry.courseId, moduleId: entry.moduleId, lessonId: entry.lessonId }, title: entry.lessonTitle, url: lessonUrl(entry.url), probes: [], known: false, passedCount: 0, skippedCount: 0, state: 'skipped' };
          lessons.push(lesson);
        }
        lesson.probes.push(entry);
      }
      for (const lesson of lessons) {
        lesson.passedCount = lesson.probes.filter((p) => outcomes[p.exercise.id] === 'passed').length;
        lesson.known = lesson.probes.every((p) => outcomes[p.exercise.id] === 'passed' && !assisted[p.exercise.id]);
        // Skipped = left unanswered without a failed attempt; a probe that was failed and then skipped is a miss.
        const missedCount = lesson.probes.filter((p) => outcomes[p.exercise.id] !== 'passed' && failed[p.exercise.id]).length;
        lesson.skippedCount = lesson.probes.length - lesson.passedCount - missedCount;
        lesson.state = lesson.known ? 'passed' : lesson.passedCount === 0 && missedCount === 0 ? 'skipped' : 'missed';
      }
    }
    const knownLessons = lessons.filter((l) => l.known);
    const firstMissed = lessons.find((l) => l.state === 'missed');
    const firstSkipped = lessons.find((l) => l.state === 'skipped');
    const markedKeys = new Set((marked ?? []).map((ref) => `${ref.courseId}/${ref.moduleId}/${ref.lessonId}`));
    const passedLabel = (count: number) => (count === 1 ? 'passed the question' : count === 2 ? 'passed both questions' : `passed all ${count} questions`);
    const canMark = knownLessons.length > 0 && !marked;
    const moreLessons = isCheck ? Math.max(0, session!.available - lessons.length) : 0;

    const markKnown = async () => {
      if (markBusy || !knownLessons.length) return;
      setMarkBusy(true); setMarkError(''); setMarkNote('');
      const refs = knownLessons.map((l) => l.ref);
      try {
        await api.lessonStatus(refs, true);
        setMarked(refs);
        setMarkNote(`Marked ${refs.length} ${refs.length === 1 ? 'lesson' : 'lessons'} as known. The path skips ${refs.length === 1 ? 'it' : 'them'} and shows "Tested out".`);
        window.requestAnimationFrame(() => undoRef.current?.focus());
      } catch (e) { setMarkError(errMsg(e)); }
      finally { setMarkBusy(false); }
    };
    const undoMark = async () => {
      if (markBusy || !marked) return;
      setMarkBusy(true); setMarkError('');
      try {
        await api.lessonStatus(marked, false);
        setMarked(null);
        setMarkNote('Undone. Those lessons are back on your path.');
        window.requestAnimationFrame(() => markRef.current?.focus());
      } catch (e) { setMarkError(errMsg(e)); }
      finally { setMarkBusy(false); }
    };

    // Session summary: time, missed items, and the slowest passes.
    const elapsed = endedAt && startedAt ? endedAt - startedAt : 0;
    const missed = items.filter((entry) => outcomes[entry.exercise.id] !== 'passed');
    const slowest = items.filter((entry) => outcomes[entry.exercise.id] === 'passed' && (timeById.current[entry.exercise.id] ?? 0) >= 20000)
      .sort((a, b) => (timeById.current[b.exercise.id] ?? 0) - (timeById.current[a.exercise.id] ?? 0)).slice(0, 3);
    const outcomeIcon = (id: string) => outcomes[id] === 'passed' ? <Icon name="check" size={16} /> : outcomes[id] === 'skipped' ? '–' : null;

    return <div className="practice-session">
      <p className="breadcrumb"><button className="link-button" onClick={leaveSession}>Practice</button> / {isCheck ? 'Skill check' : 'Session'}</p>
      <ol className="practice-progress" aria-label="Session progress" ref={progressRef}>
        {items.map((entry, i) => <li key={entry.exercise.id}><button type="button"
          className={`ex-tab${i === index ? ' active' : ''}${outcomes[entry.exercise.id] === 'passed' ? ' solved' : ''}${outcomes[entry.exercise.id] === 'skipped' ? ' skipped' : ''}`}
          onClick={() => setIndex(i)} aria-current={i === index ? 'step' : undefined}
          aria-label={`Exercise ${i + 1}: ${entry.exercise.status === 'solved' || outcomes[entry.exercise.id] === 'passed' ? entry.exercise.title : methodLabel(entry.exercise.type)}${outcomes[entry.exercise.id] === 'passed' ? ', passed' : failed[entry.exercise.id] ? ', not passed' : outcomes[entry.exercise.id] ? ', skipped' : ''}`}>
          {outcomeIcon(entry.exercise.id) ?? i + 1}
        </button></li>)}
      </ol>
      {finished ? <div className="surface-card practice-summary">
        <h1 ref={summaryHeadingRef} tabIndex={-1}>{isCheck ? 'Skill check complete' : 'Session complete'}</h1>
        <p className="practice-summary-counts">Passed <strong>{passed}</strong> · not passed <strong>{notPassed}</strong> · skipped <strong>{skipped}</strong> <span className="muted">of {items.length} {items.length === 1 ? 'exercise' : 'exercises'}</span></p>
        <p className="practice-summary-earned">
          {elapsed > 0 && <><Icon name="clock" size={16} /> <strong>{formatDuration(elapsed)}</strong> spent</>}
          {elapsed > 0 && (xpKnown || clearedCount > 0) && ' · '}
          {xpKnown && <><strong>{xpTotal.toLocaleString()} XP</strong> earned</>}
          {xpKnown && (hadReviews || clearedCount > 0) && ' · '}
          {(hadReviews || clearedCount > 0) && <><strong>{clearedCount}</strong> {clearedCount === 1 ? 'review' : 'reviews'} cleared</>}
        </p>
        {isCheck ? <div className="check-result">
          <p>{firstMissed
            ? <>Start with <Link to={firstMissed.url}><strong>{firstMissed.title}</strong></Link>, the first lesson where a question was missed{knownLessons.length ? '. Lessons you passed in full can be marked as known' : ''}.</>
            : firstSkipped
              ? <>No question was missed. Start with <Link to={firstSkipped.url}><strong>{firstSkipped.title}</strong></Link>, the first lesson you skipped{knownLessons.length ? '. Lessons you passed in full can be marked as known' : ''}.</>
              : <>You passed every question in <strong>{items[0].courseTitle}</strong>{moreLessons ? ' so far' : ''}.</>}</p>
          <ol className="check-lessons">
            {lessons.map((lesson) => <li key={lesson.key} className={lesson.state === 'passed' ? 'known' : lesson.state === 'skipped' ? 'skipped' : 'gap'}>
              <span className="check-mark" aria-hidden="true">{lesson.state === 'passed' ? <Icon name="check" size={16} /> : lesson.state === 'skipped' ? '–' : <Icon name="arrow" size={16} />}</span>
              <span className="check-lesson-text">
                <Link to={lesson.url}>{lesson.title}</Link>{' '}
                <span className="muted small">{markedKeys.has(lesson.key) ? 'marked as known'
                  : lesson.state === 'passed' ? passedLabel(lesson.probes.length)
                  : lesson.state === 'skipped' ? 'skipped'
                  : `study it · passed ${lesson.passedCount} of ${lesson.probes.length}${lesson.probes.some((p) => assisted[p.exercise.id]) ? ', with help' : ''}${lesson.skippedCount ? `, skipped ${lesson.skippedCount}` : ''}`}</span>
              </span>
            </li>)}
          </ol>
          <div className="check-mark-row">
            {canMark && <button ref={markRef} type="button" className="btn primary" aria-disabled={markBusy || undefined} onClick={() => void markKnown()}>
              {markBusy ? 'Saving…' : `Mark the ${knownLessons.length} passed ${knownLessons.length === 1 ? 'lesson' : 'lessons'} as known`}</button>}
            {marked && <button ref={undoRef} type="button" className="btn secondary" aria-disabled={markBusy || undefined} onClick={() => void undoMark()}><Icon name="undo" size={16} /> {markBusy ? 'Undoing…' : 'Undo'}</button>}
            <span className="small" role="status">{markNote}</span>
          </div>
          {markError && <p className="error" role="alert">Could not update those lessons: {markError}</p>}
          {moreLessons > 0 && <p className="muted small">This run covered {lessons.length} of the {session!.available} lessons left in this course. Run the check again to continue: lessons marked as known or already finished are skipped.</p>}
        </div> : <>
          {missed.length > 0 && <div className="summary-list">
            <h2>Missed or skipped</h2>
            <ul>{missed.map((entry) => <li key={entry.exercise.id}>
              <MethodIcon type={entry.exercise.type} size={16} />
              <span><Link to={entry.url}>{methodLabel(entry.exercise.type)} in {entry.lessonTitle}</Link> <span className="muted small">{entry.courseTitle}{outcomes[entry.exercise.id] === 'skipped' ? ' · skipped' : ''}</span></span>
            </li>)}</ul>
          </div>}
          {slowest.length > 0 && <div className="summary-list">
            <h2>Slowest passes</h2>
            <ul>{slowest.map((entry) => <li key={entry.exercise.id}>
              <MethodIcon type={entry.exercise.type} size={16} />
              <span><Link to={entry.url}>{entry.exercise.title}</Link> <span className="muted small">{formatDuration(timeById.current[entry.exercise.id] ?? 0)} · {entry.lessonTitle}</span></span>
            </li>)}</ul>
          </div>}
        </>}
        <p className="muted small">{isCheck ? 'Missed check questions are not added to your review queue; passed ones are, so they stay fresh.' : 'Failed or assisted work is scheduled for review automatically.'} See <Link to="/progress?tab=reviews">your review queue</Link>.</p>
        <div className="review-actions">
          {/* One primary action: marking the passed lessons while that is still open, otherwise the next run. */}
          <button className={`btn ${isCheck && canMark ? 'secondary' : 'primary'}`} onClick={() => { if (!loading) void start(); }} aria-disabled={loading || undefined}>{loading ? 'Loading…' : isCheck ? (moreLessons > 0 ? 'Continue the check' : 'Retake the check') : 'Another round, same filters'}</button>
          <button className="btn secondary" onClick={leaveSession}>Change filters</button>
          <Link className="btn ghost inline-button" to="/progress">View progress</Link>
        </div>
        {error && <p className="error" role="alert">Could not build a practice set: {error}</p>}
      </div> : <>
        <div className="practice-context">
          <span className="muted small practice-context-text">{index + 1} of {items.length} · {item.courseTitle} · {item.lessonTitle}</span>
          {timed && <Countdown key={item.exercise.id} seconds={TIME_LIMIT[item.exercise.type] ?? DEFAULT_TIME_LIMIT} />}
          <Link className="small practice-context-link" to={item.url} target="_blank" rel="noopener">Open lesson ↗</Link>
        </div>
        {item.reason === 'review' && <div className="review-banner" role="note"><strong>Review{item.skillTitle && !lessonSkill ? `: ${item.skillTitle}` : ''}.</strong> {item.reviewReason ?? 'Solve this without hints to clear it.'}</div>}
        {item.reason === 'refresh' && <div className="review-banner refresh" role="note"><strong>Refresh.</strong> You solved this a while ago; retrieving it again keeps it fresh.</div>}
        {item.reason === 'check' && <div className="review-banner refresh" role="note"><strong>Skill check.</strong> Answer without hints or reveals so the result shows what you already know. Skip anything you have not learned yet.</div>}
        <div ref={panelRef} tabIndex={-1} className="practice-panel" role="group" aria-label={`Exercise ${index + 1} of ${items.length}`}>
          <ExercisePanel key={item.exercise.id} exercise={item.exercise as unknown as PublicExercise}
            onSolved={(mastery?: string, result?: unknown) => recordPass(item.exercise.id, mastery, result)}
            onAttempted={() => setFailed((m) => ({ ...m, [item.exercise.id]: true }))}
            resolving neutralTitle={`${methodLabel(item.exercise.type)} ${index + 1}`}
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
    if (q.mode === 'check') return <>Nothing left to check in this course: every lesson is finished, tested out, or has no quick questions. Try <button type="button" className="link-button" onClick={() => setMode('unsolved')}>New material</button> instead.</>;
    const review = q.mode === 'due' || q.mode === 'daily';
    const tryNew = <> Try <button type="button" className="link-button" onClick={() => setMode('unsolved')}>New material</button>.</>;
    if (review && !q.filtered) return <>You’re all caught up: nothing is due for review right now.{tryNew}</>;
    if (review) return <>Nothing is due for review with these filters. Widen the course, difficulty, type, or skill, or{' '}
      <button type="button" className="link-button" onClick={() => setMode('unsolved')}>try New material</button>.</>;
    if (q.filtered) return <>No exercises match these filters. Try widening the course, difficulty, type, or skill.</>;
    if (q.mode === 'unsolved') return <>You’ve completed every exercise. Try <button type="button" className="link-button" onClick={() => setMode('solved')}>Refresh solved work</button>.</>;
    if (q.mode === 'solved') return <>You haven’t completed any exercises yet.{tryNew}</>;
    return <>No exercises are available right now.</>;
  };

  const course = courses.find((c) => c.id === courseId);
  const counts = new Map((activity?.byType ?? []).map((row) => [row.type as string, row]));
  const methods = METHODS.filter((m) => (!activity || counts.get(m.type)?.total) && (!course || course.types.includes(m.type)));
  const chipCount = (t: string) => {
    const row = counts.get(t);
    if (!row || course) return null;
    return mode === 'unsolved' ? row.total - row.solved : row.total;
  };
  const picked = METHODS.find((m) => m.type === type);
  const isCheckMode = mode === 'check';

  return <div className="practice-page">
    <h1 ref={formHeadingRef} tabIndex={-1}>Practice</h1>
    <p className="muted">Build a set from anywhere in the curriculum, drill one method, or check what you already know. Grading, XP, and review scheduling work exactly as they do in lessons.</p>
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
      <fieldset className="method-chips" disabled={isCheckMode}>
        <legend className="field-label">Method {isCheckMode && <span className="muted small">(the skill check picks its own)</span>}</legend>
        <label className={`chip method-chip${type === '' ? ' picked' : ''}`}>
          <input type="radio" name="method" value="" checked={type === ''} onChange={() => setType('')} />
          <span>Any method</span>
        </label>
        {methods.map((m) => { const n = chipCount(m.type); return <label key={m.type} className={`chip method-chip${type === m.type ? ' picked' : ''}`} title={m.blurb}>
          <input type="radio" name="method" value={m.type} checked={type === m.type} onChange={() => setType(m.type)} />
          <MethodIcon type={m.type} size={16} /><span>{m.label}</span>{n !== null && <span className="method-count">{n.toLocaleString()}</span>}
        </label>; })}
      </fieldset>
      <p className="muted small method-help" aria-live="polite">{picked && !isCheckMode
        ? <><strong>{picked.method}.</strong> {picked.blurb}</>
        : course ? 'Methods this course does not use are hidden.' : `Counts are ${mode === 'unsolved' ? 'exercises you have not completed' : 'all exercises'} of each method. Mixing methods over a week works better than sticking to one.`}</p>
      <div className="practice-filters">
        <div>
          <label className="field-label" htmlFor="practice-course">Course</label>
          <select id="practice-course" className="text-input" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
            <option value="">{isCheckMode ? 'Choose a course' : 'All courses'}</option>
            {TRACKS.map((t) => { const group = courses.filter((c) => c.track === t.id); return group.length ? <optgroup key={t.id} label={t.title}>
              {group.map((c) => <option key={c.id} value={c.id}>{String(c.order).padStart(2, '0')} · {c.title}</option>)}
            </optgroup> : null; })}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="practice-difficulty">Difficulty</label>
          <select id="practice-difficulty" className="text-input" disabled={isCheckMode} value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
            <option value="">Any</option><option value="1">Warmup</option><option value="2">Standard</option><option value="3">Challenge</option>
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="practice-count">Exercises</label>
          <select id="practice-count" className="text-input" disabled={isCheckMode} value={count} onChange={(e) => setCount(Number(e.target.value))}>
            {COUNTS.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
      </div>
      <label className="practice-timed">
        <input type="checkbox" checked={timed} onChange={(e) => setTimed(e.target.checked)} />
        <span>Timed mode <span className="muted small">Shows a countdown on each exercise (90 s for quick formats, 5 min for code). Nothing happens when it runs out.</span></span>
      </label>
      <button className="btn primary" type="submit" aria-disabled={loading || undefined}>{loading ? 'Building your set…' : isCheckMode ? 'Start the skill check' : 'Start practice'}</button>
    </form>
  </div>;
}
