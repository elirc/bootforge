import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Link, useNavigate, useNavigationType, useParams, useSearchParams } from 'react-router-dom';
import { api, errMsg, type LessonPayload, type LearningOverview } from '../api';
import { Markdown } from '../md';
import { ExercisePanel } from '../components/ExercisePanel';
import { LessonNotes } from '../components/LessonNotes';
import { useTitle } from '../title';
import './lesson.css';

type LessonView = 'lesson' | 'exercises';

/**
 * The view last shown in this history entry, so Back returns to it instead of re-deriving it. Keyed by the
 * router's history index (stable across replace navigations) plus the path; only consulted on POP.
 */
const viewKey = () => `bootforge:lesson-view:${(window.history.state as { idx?: number } | null)?.idx ?? ''}:${window.location.pathname}`;
function readStoredView(): LessonView | null {
  try { const value = sessionStorage.getItem(viewKey()); return value === 'lesson' || value === 'exercises' ? value : null; }
  catch { return null; }
}
function storeView(view: LessonView): void {
  try { sessionStorage.setItem(viewKey(), view); } catch { /* Storage unavailable; Back falls back to the derived view. */ }
}

export function LessonPage() {
  const { courseId, moduleId, lessonId } = useParams();
  if (!courseId || !moduleId || !lessonId) return <p className="error" role="alert">This lesson address is incomplete. <Link to="/">Browse courses</Link>.</p>;
  return <LessonContent key={`${courseId}/${moduleId}/${lessonId}`} courseId={courseId} moduleId={moduleId} lessonId={lessonId} />;
}

/**
 * Narrow screens open on the lesson text unless the visit was clearly about the exercises: an old
 * "#lesson-exercises" anchor, or a ?exercise= link into a lesson whose exercises the learner has already
 * touched (reviews, practice, reloads) or that names an exercise other than the default first unsolved one.
 * A resume link into a lesson that was only read so far still opens on the lesson.
 */
function initialView(value: LessonPayload, requested: string | null): LessonView {
  if (window.location.hash === '#lesson-exercises') return 'exercises';
  const list = value.lesson.exercises;
  const requestedIdx = list.findIndex((e) => e.id === requested);
  if (requestedIdx < 0) return 'lesson';
  const defaultIdx = Math.max(0, list.findIndex((e) => e.status !== 'solved'));
  return requestedIdx !== defaultIdx || list.some((e) => e.status !== 'new') ? 'exercises' : 'lesson';
}

function LessonContent({ courseId, moduleId, lessonId }: { courseId: string; moduleId: string; lessonId: string }) {
  const [data, setData] = useState<LessonPayload | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [resumeError, setResumeError] = useState('');
  const [resumeRetry, setResumeRetry] = useState(0);
  const [bookmarkError, setBookmarkError] = useState('');
  const [bookmarkBusy, setBookmarkBusy] = useState(false);
  const [reviews, setReviews] = useState<LearningOverview['reviews']>([]);
  const [params, setParams] = useSearchParams();
  const requestedExercise = params.get('exercise');
  const exercises = data?.lesson.exercises ?? [];
  const requestedIdx = exercises.findIndex((e) => e.id === requestedExercise);
  const firstUnsolved = exercises.findIndex((e) => e.status !== 'solved');
  const activeIdx = requestedIdx >= 0 ? requestedIdx : Math.max(0, firstUnsolved);
  const active = exercises[activeIdx];
  const panelRef = useRef<HTMLDivElement>(null);
  const pendingPanelFocus = useRef(false);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  // ≤1000px the lesson text and the exercises are two views behind a switcher; above that both columns always show.
  const [view, setView] = useState<LessonView | null>(null);
  const shownView: LessonView = view ?? 'lesson';
  const initialExercise = useRef(requestedExercise);
  const pageRef = useRef<HTMLDivElement>(null);
  const exercisesButtonRef = useRef<HTMLButtonElement>(null);
  const viewScroll = useRef<Partial<Record<LessonView, number>>>({});
  const pendingView = useRef<{ focus: boolean } | null>(null);
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  // Back/Forward into this lesson restores the view last shown in that history entry (see readStoredView).
  const cameBack = useRef(navigationType === 'POP');
  useTitle(data ? `${data.lesson.title} · ${data.courseTitle}` : undefined);

  useEffect(() => {
    let cancelled = false;
    setError('');
    api.lesson(courseId, moduleId, lessonId)
      .then((value) => {
        if (cancelled) return;
        setData(value);
        setView((previous) => previous ?? (cameBack.current ? readStoredView() : null) ?? initialView(value, initialExercise.current));
      })
      .catch((e) => { if (!cancelled) setError(errMsg(e)); });
    return () => { cancelled = true; };
  }, [courseId, moduleId, lessonId, retry]);

  useEffect(() => {
    let cancelled = false;
    api.learning().then((value) => { if (!cancelled) setReviews(value.reviews); })
      .catch(() => { /* The review banner is optional context; skip it if the fetch fails. */ });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!active || requestedExercise === active.id) return;
    setParams((previous) => { const next = new URLSearchParams(previous); next.set('exercise', active.id); return next; }, { replace: true });
  }, [active?.id, requestedExercise, setParams]);

  useEffect(() => { if (view) storeView(view); }, [view]);

  useEffect(() => {
    if (!pendingPanelFocus.current) return;
    pendingPanelFocus.current = false;
    panelRef.current?.focus();
  }, [active?.id]);

  // Old "#lesson-exercises" links keep working: the anchor opens the Exercises view on narrow screens.
  useEffect(() => {
    const onHash = () => { if (window.location.hash === '#lesson-exercises') { pendingView.current = { focus: false }; setView('exercises'); } };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // After a view switch, return to where the learner left that view (or its top on first visit), before paint.
  useLayoutEffect(() => {
    const pending = pendingView.current;
    if (!pending) return;
    pendingView.current = null;
    const page = pageRef.current;
    if (page && window.matchMedia?.('(max-width: 1000px)').matches) {
      const top = page.getBoundingClientRect().top + window.scrollY;
      const saved = viewScroll.current[shownView];
      if (saved !== undefined) window.scrollTo({ top: saved });
      else if (window.scrollY > top) window.scrollTo({ top });
    }
    if (pending.focus) exercisesButtonRef.current?.focus({ preventScroll: true });
  }, [shownView]);

  // On phones the exercise tabs scroll sideways; keep the active one in view without moving the page.
  useEffect(() => {
    const tab = tabRefs.current[activeIdx];
    const strip = tab?.parentElement;
    if (!tab || !strip || strip.scrollWidth <= strip.clientWidth) return;
    const s = strip.getBoundingClientRect(), t = tab.getBoundingClientRect();
    if (t.left < s.left) strip.scrollLeft -= s.left - t.left + 8;
    else if (t.right > s.right) strip.scrollLeft += t.right - s.right + 8;
  }, [activeIdx, shownView, exercises.length]);

  useEffect(() => {
    if (!data) return;
    let cancelled = false;
    setResumeError('');
    const timeout = window.setTimeout(() => {
      api.saveResume({ courseId, moduleId, lessonId, ...(active ? { exerciseId: active.id } : {}) })
        .catch((e) => { if (!cancelled) setResumeError(errMsg(e)); });
    }, 150);
    return () => { cancelled = true; window.clearTimeout(timeout); };
  }, [courseId, moduleId, lessonId, active?.id, Boolean(data), resumeRetry]);

  if (error) return <p className="error" role="alert">Unable to load lesson: {error} <button className="btn secondary" onClick={() => setRetry((n) => n + 1)}>Try again</button> <Link to="/">Browse courses</Link></p>;
  if (!data) return <p className="muted" role="status">Loading lesson…</p>;
  const { lesson } = data;
  const complete = exercises.length > 0 && exercises.every((exercise) => exercise.status === 'solved');
  const activeReview = active && active.status !== 'solved' ? reviews.find((review) => review.exerciseId === active.id) : undefined;

  const selectExercise = (index: number, focusPanel = true) => {
    const exercise = exercises[index];
    if (!exercise) return;
    pendingPanelFocus.current = focusPanel;
    setParams((previous) => { const next = new URLSearchParams(previous); next.set('exercise', exercise.id); return next; }, { replace: true });
  };

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = exercises.length - 1;
    const next = event.key === 'ArrowRight' ? (index === last ? 0 : index + 1)
      : event.key === 'ArrowLeft' ? (index === 0 ? last : index - 1)
      : event.key === 'Home' ? 0 : event.key === 'End' ? last : -1;
    if (next < 0) return;
    event.preventDefault();
    selectExercise(next, false);
    tabRefs.current[next]?.focus();
  };

  const markSolved = (id: string, mastery?: string) => {
    setData((previous) => previous ? {
      ...previous,
      lesson: { ...previous.lesson, exercises: previous.lesson.exercises.map((exercise) => exercise.id === id ? { ...exercise, status: 'solved', ...(mastery ? { mastery } : {}) } : exercise) },
    } : previous);
  };

  const switchView = (next: LessonView, focusSwitcher = false) => {
    if (next === shownView) return;
    viewScroll.current[shownView] = window.scrollY;
    pendingView.current = { focus: focusSwitcher };
    setView(next);
  };
  const solvedCount = exercises.filter((e) => e.status === 'solved').length;
  // The in-panel Next button: the following exercise, else the first one still open, else the next lesson,
  // so finishing the last exercise always leaves a visible way forward right next to the feedback.
  const otherUnsolved = exercises.findIndex((e, i) => i !== activeIdx && e.status !== 'solved');
  const next: { action: () => void; label?: string } = activeIdx < exercises.length - 1 ? { action: () => selectExercise(activeIdx + 1) }
    : otherUnsolved >= 0 ? { action: () => selectExercise(otherUnsolved), label: 'Next open exercise →' }
    : data.nextLesson ? { action: () => navigate(data.nextLesson!.url), label: 'Next lesson →' }
    : { action: () => navigate('/learning'), label: 'Review your skill progress →' };

  const toggleBookmark = async () => {
    setBookmarkBusy(true);
    setBookmarkError('');
    try {
      await api.bookmark({ courseId, moduleId, lessonId, bookmarked: !data.bookmarked });
      setData((previous) => previous ? { ...previous, bookmarked: !previous.bookmarked } : previous);
    } catch (e) { setBookmarkError(errMsg(e)); }
    finally { setBookmarkBusy(false); }
  };

  return <>
    {resumeError && <p className="error" role="alert">Your resume position could not be saved: {resumeError} <button className="btn secondary" onClick={() => setResumeRetry((n) => n + 1)}>Try again</button></p>}
    <div className="lesson-page" ref={pageRef} data-view={exercises.length ? shownView : undefined}>
    {exercises.length > 0 && <div className="lesson-view-switch" role="group" aria-label="Lesson view">
      <button type="button" className={`lesson-view-btn${shownView === 'lesson' ? ' active' : ''}`} aria-pressed={shownView === 'lesson'}
        aria-controls="lesson-content" onClick={() => switchView('lesson')}>Lesson</button>
      <button type="button" ref={exercisesButtonRef} className={`lesson-view-btn${shownView === 'exercises' ? ' active' : ''}`} aria-pressed={shownView === 'exercises'}
        aria-controls="lesson-exercises" aria-label={`Exercises, ${solvedCount} of ${exercises.length} completed`} onClick={() => switchView('exercises')}>
        Exercises <span className="lesson-view-count">· {solvedCount}/{exercises.length}</span></button>
    </div>}
    <div className="lesson-layout">
      <div className="lesson-left" id="lesson-content">
        <p className="breadcrumb"><Link to="/">Courses</Link> / <Link to={`/course/${courseId}`}>{data.courseTitle}</Link> / {data.moduleTitle}</p>
        <h1>{lesson.title}</h1>
        <div className="lesson-toolbar">
          <button className={`btn ${data.bookmarked ? 'bookmarked' : 'secondary'}`} aria-pressed={data.bookmarked} onClick={toggleBookmark} disabled={bookmarkBusy}>
            {bookmarkBusy ? 'Saving…' : data.bookmarked ? '★ Bookmarked' : '☆ Bookmark lesson'}
          </button>
          <Link className="small" to="/learning">Skill progress &amp; reviews</Link>
        </div>
        {bookmarkError && <p className="error" role="alert">Bookmark could not be saved: {bookmarkError}. Try the bookmark button again.</p>}
        <Markdown source={lesson.explanation} className="lesson-md" />
        {exercises.length > 0 && (complete ? <>
          {/* Once every exercise is done the next step is the next lesson; reviewing the exercises is secondary. */}
          {data.nextLesson ? <Link className="btn primary lesson-to-exercises" to={data.nextLesson.url}>Next lesson: {data.nextLesson.title} →</Link>
            : <Link className="btn primary lesson-to-exercises" to="/learning">Review your skill progress →</Link>}
          <button type="button" className="btn secondary lesson-to-exercises lesson-review-exercises" onClick={() => switchView('exercises', true)}>Review the exercises</button>
        </> : <button type="button" className="btn primary lesson-to-exercises" onClick={() => switchView('exercises', true)}>
          {solvedCount ? `Continue the exercises (${solvedCount}/${exercises.length}) →` : `Start the exercises (${exercises.length}) →`}</button>)}
        {courseId && moduleId && lessonId && <LessonNotes key={`${courseId}/${moduleId}/${lessonId}`} courseId={courseId} moduleId={moduleId} lessonId={lessonId} />}
        <nav className="lesson-navigation" aria-label="Lesson navigation">
          {data.previousLesson ? <Link to={data.previousLesson.url} className="lesson-navigation-link"><span className="muted small">← Previous lesson</span><strong>{data.previousLesson.title}</strong>{data.previousLesson.courseId !== courseId && <span className="muted small">{data.previousLesson.courseTitle}</span>}</Link> : <span />}
          {data.nextLesson ? <Link to={data.nextLesson.url} className="lesson-navigation-link next"><span className="muted small">Next lesson →</span><strong>{data.nextLesson.title}</strong>{data.nextLesson.courseId !== courseId && <span className="muted small">{data.nextLesson.courseTitle}</span>}</Link> : <Link className="lesson-navigation-link next" to="/learning"><span className="muted small">End of curriculum</span><strong>Review your skill progress →</strong></Link>}
        </nav>
      </div>
      <div className="lesson-right" id="lesson-exercises">
        <p className="muted small exercise-position" aria-live="polite">{active ? `Exercise ${activeIdx + 1} of ${exercises.length} · ${solvedCount} completed` : 'No exercises in this lesson'}</p>
        <div className="exercise-tabs" role="tablist" aria-label="Choose an exercise">
          {exercises.map((exercise, index) => <button key={exercise.id} role="tab" id={`ex-tab-${exercise.id}`}
            ref={(el) => { tabRefs.current[index] = el; }}
            className={`ex-tab ${index === activeIdx ? 'active' : ''} ${exercise.status === 'solved' ? 'solved' : ''}`}
            onClick={() => selectExercise(index)} onKeyDown={(event) => onTabKeyDown(event, index)}
            title={exercise.title} aria-selected={index === activeIdx} tabIndex={index === activeIdx ? 0 : -1}
            aria-label={`Exercise ${index + 1}: ${exercise.title}${exercise.status === 'solved' ? ', completed' : ''}`}>
            {exercise.status === 'solved' ? '✓' : index + 1}
          </button>)}
        </div>
        {active && <div ref={panelRef} tabIndex={-1} role="tabpanel" aria-labelledby={`ex-tab-${active.id}`}>
          {activeReview && <div className="review-banner" role="note"><strong>Review: {activeReview.skillTitle}.</strong> Solve this exercise without hints to clear it from your review queue.</div>}
          <ExercisePanel key={active.id} exercise={active} onSolved={(mastery?: string) => markSolved(active.id, mastery)}
            onNext={next.action} nextLabel={next.label} />
        </div>}
        {complete && <div className="completion-banner lesson-completion" role="status"><strong>Lesson completed.</strong> {data.nextLesson ? <Link to={data.nextLesson.url}>Continue to {data.nextLesson.title} →</Link> : <Link to="/learning">Review your skill progress →</Link>}</div>}
      </div>
    </div>
    </div>
  </>;
}
