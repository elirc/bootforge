import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Link, useNavigate, useNavigationType, useParams, useSearchParams } from 'react-router-dom';
import { api, addDismissals, errMsg, type LessonLocation, type LessonPayload, type LearningOverview, type PathOverview, type PublicExercise } from '../api';
import { lessonComplete } from '../../../shared/paths';
import { Markdown } from '../md';
import { ExercisePanel } from '../components/ExercisePanel';
import { LessonNotes } from '../components/LessonNotes';
import { KeyIdeaCard } from '../components/KeyIdeas';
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
  if (!courseId || !moduleId || !lessonId) return <p className="error" role="alert">This lesson address is incomplete. <Link to="/courses">Browse courses</Link>.</p>;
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
  const bookmarkedRef = useRef(false);
  const [shortcuts, setShortcuts] = useState(false);
  // The server hides dismissed pre-tests (data.pretestDismissed); this only hides one the learner skips right now.
  const [pretestSkipped, setPretestSkipped] = useState('');
  const pretestDismissed = pretestSkipped === `${courseId}/${moduleId}/${lessonId}`;
  const [reviews, setReviews] = useState<LearningOverview['reviews']>([]);
  // Course progress and the path-aware recommendation, fetched only on a course's last lesson. `at` is the
  // solved count it was fetched for, so a stale answer is never shown after another exercise is solved.
  const [pathInfo, setPathInfo] = useState<{ at: number; info: PathOverview } | null>(null);
  const [params, setParams] = useSearchParams();
  const requestedExercise = params.get('exercise');
  // The lesson's own exercises, then (courses 1–32) 2–3 Practice Lab items as "Quick recall" (C6). They keep their
  // lab ids, so progress is shared with the lab; counts and completion use the lesson's own exercises only.
  const lessonExercises = data?.lesson.exercises ?? [];
  const recall = data?.lesson.recall ?? [];
  const exercises = recall.length ? [...lessonExercises, ...recall] : lessonExercises;
  const requestedIdx = exercises.findIndex((e) => e.id === requestedExercise);
  const firstUnsolved = lessonExercises.findIndex((e) => e.status !== 'solved');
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
        // Due reviews on this page come with the lesson (wave 16; this used to be a full /api/learning fetch).
        setReviews(value.reviews ?? []);
        bookmarkedRef.current = value.bookmarked;
        setView((previous) => previous ?? (cameBack.current ? readStoredView() : null) ?? initialView(value, initialExercise.current));
      })
      .catch((e) => { if (!cancelled) setError(errMsg(e)); });
    return () => { cancelled = true; };
  }, [courseId, moduleId, lessonId, retry]);

  useEffect(() => { void api.lessonOpened(courseId, moduleId, lessonId).catch(() => { /* optional */ }); }, [courseId, moduleId, lessonId]);

  // The next lesson (by catalog order) belongs to another course, or there is none: this lesson ends its course.
  const endsCourse = Boolean(data) && (!data!.nextLesson || data!.nextLesson.courseId !== courseId);
  const solvedNow = lessonExercises.filter((e) => e.status === 'solved').length;
  useEffect(() => {
    if (!endsCourse) return;
    let cancelled = false;
    api.path({ courseId }).then((info) => { if (!cancelled) setPathInfo({ at: solvedNow, info }); })
      .catch(() => { /* Optional: the links fall back to the course overview. */ });
    return () => { cancelled = true; };
  }, [endsCourse, courseId, solvedNow]);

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

  const keysRef = useRef<(key: string) => void>(() => {});
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.closest('input, textarea, select, [contenteditable="true"], .cm-editor') || target.isContentEditable)) return;
      if (['j', 'k', '?', 'escape'].includes(event.key.toLowerCase())) keysRef.current(event.key.toLowerCase());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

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

  if (error) return <p className="error" role="alert">Unable to load lesson: {error} <button className="btn secondary" onClick={() => setRetry((n) => n + 1)}>Try again</button> <Link to="/courses">Browse courses</Link></p>;
  if (!data) return <p className="muted" role="status">Loading lesson…</p>;
  const { lesson } = data;
  // C4: learned = ≥80% of the lesson's exercises with any d3 challenge solved, or tested out.
  const complete = lessonComplete({
    total: lessonExercises.length, solved: solvedNow,
    challenges: lessonExercises.filter((e) => e.difficulty === 3).length,
    challengesSolved: lessonExercises.filter((e) => e.difficulty === 3 && e.status === 'solved').length,
    testedOut: data.testedOut,
  });
  const allSolved = lessonExercises.length > 0 && lessonExercises.every((exercise) => exercise.status === 'solved');
  const isRecall = (index: number) => index >= lessonExercises.length;
  // Review targets are often exercises already solved; the banner shows until a pass here clears or retargets the review.
  const activeReview = active ? reviews.find((review) => review.exerciseId === active.id) : undefined;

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
    const update = (list?: PublicExercise[]) => list?.map((exercise) => exercise.id === id ? { ...exercise, status: 'solved' as const, ...(mastery ? { mastery } : {}) } : exercise);
    setData((previous) => previous ? {
      ...previous,
      lesson: { ...previous.lesson, exercises: update(previous.lesson.exercises)!, recall: update(previous.lesson.recall), pretest: update(previous.lesson.pretest) },
    } : previous);
  };

  keysRef.current = (key: string) => {
    if (key === '?') setShortcuts((v) => !v);
    else if (key === 'escape') setShortcuts(false);
    else if (key === 'j' && activeIdx < exercises.length - 1) { switchView('exercises'); selectExercise(activeIdx + 1); }
    else if (key === 'k' && activeIdx > 0) { switchView('exercises'); selectExercise(activeIdx - 1); }
  };
  const pretest = (data.lesson.pretest ?? []);
  const showPretest = pretest.length > 0 && !pretestDismissed;
  const dismissPretest = () => { const key = `${courseId}/${moduleId}/${lessonId}`; setPretestSkipped(key); void addDismissals({ pretest: [key] }).catch(() => { /* shown again next visit */ }); };

  const switchView = (next: LessonView, focusSwitcher = false) => {
    if (next === shownView) return;
    viewScroll.current[shownView] = window.scrollY;
    pendingView.current = { focus: focusSwitcher };
    setView(next);
  };
  const solvedCount = solvedNow;
  // On a course's last lesson the way forward is never a silent hop into the next course by catalog order:
  // it is what is still open in this course, else the recommended next course (see CourseEnd).
  const endInfo = endsCourse && pathInfo?.at === solvedCount ? pathInfo.info : null;
  const courseInfo = endInfo?.course?.id === courseId ? endInfo.course : null;
  const openElsewhere = (courseInfo?.remainingLessons ?? []).filter((l) => !(l.moduleId === moduleId && l.lessonId === lessonId));
  const recommendation = endInfo?.recommendation ?? null;
  const forward: { url: string; label: string } = !courseInfo ? { url: `/course/${courseId}`, label: 'Course overview →' }
    : !courseInfo.complete ? (openElsewhere[0] ? { url: openElsewhere[0].url, label: `Finish the course: ${openElsewhere[0].title} →` } : { url: `/course/${courseId}`, label: 'Course overview →' })
    : recommendation ? { url: recommendation.lesson?.url ?? recommendation.course.url, label: `Course complete ✓ Next: ${recommendation.course.title} →` }
    : { url: '/progress/learning', label: 'Review your skill progress →' };
  // The in-panel Next button: the following exercise, else the first one still open, else the next lesson,
  // so finishing the last exercise always leaves a visible way forward right next to the feedback.
  const otherUnsolved = lessonExercises.findIndex((e, i) => i !== activeIdx && e.status !== 'solved');
  const next: { action: () => void; label?: string } = activeIdx < exercises.length - 1 ? { action: () => selectExercise(activeIdx + 1) }
    : otherUnsolved >= 0 ? { action: () => selectExercise(otherUnsolved), label: 'Next open exercise →' }
    : endsCourse ? { action: () => navigate(forward.url), label: forward.label }
    : { action: () => navigate(data.nextLesson!.url), label: 'Next lesson →' };

  const toggleBookmark = async () => {
    if (bookmarkBusy) return;
    // P3-2: decide from the latest state (a ref), not the value captured when this render's handler was made.
    const nextValue = !bookmarkedRef.current;
    setBookmarkBusy(true);
    setBookmarkError('');
    try {
      await api.bookmark({ courseId, moduleId, lessonId, bookmarked: nextValue });
      bookmarkedRef.current = nextValue;
      setData((previous) => previous ? { ...previous, bookmarked: nextValue } : previous);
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
        aria-controls="lesson-exercises" aria-label={`Exercises, ${solvedCount} of ${lessonExercises.length} completed`} onClick={() => switchView('exercises')}>
        Exercises <span className="lesson-view-count">· {solvedCount}/{lessonExercises.length}</span></button>
    </div>}
    <div className="lesson-layout">
      <div className="lesson-left" id="lesson-content">
        <p className="breadcrumb"><Link to="/courses">Courses</Link> / <Link to={`/course/${courseId}`}>{data.courseTitle}</Link> / {data.moduleTitle}</p>
        <h1>{lesson.title}</h1>
        <div className="lesson-toolbar">
          <button className={`btn ${data.bookmarked ? 'bookmarked' : 'secondary'}`} aria-pressed={data.bookmarked} onClick={toggleBookmark} disabled={bookmarkBusy}>
            {bookmarkBusy ? 'Saving…' : data.bookmarked ? '★ Bookmarked' : '☆ Bookmark lesson'}
          </button>
          <Link className="small" to="/progress/learning">Skill progress &amp; reviews</Link>
          <button type="button" className="link-button small" onClick={() => setShortcuts((v) => !v)} aria-expanded={shortcuts}>Keyboard shortcuts (?)</button>
          {data.testedOut && <span className="tested-out-badge small">Tested out ✓</span>}
        </div>
        {shortcuts && <div className="surface-card shortcut-sheet" role="region" aria-label="Keyboard shortcuts">
          <ul className="compact-list">
            <li><kbd>J</kbd> / <kbd>K</kbd> next / previous exercise</li>
            <li><kbd>H</kbd> show the next hint (counts as assistance)</li>
            <li><kbd>N</kbd> next exercise once this one is solved</li>
            <li><kbd>Ctrl</kbd>+<kbd>Enter</kbd> submit</li>
            <li><kbd>Ctrl</kbd>+<kbd>K</kbd> search and commands</li>
            <li><kbd>?</kbd> show or hide this sheet · <kbd>Esc</kbd> close it</li>
          </ul>
          <p className="muted small">Shortcuts are off while you type in an answer field or the editor.</p>
        </div>}
        {bookmarkError && <p className="error" role="alert">Bookmark could not be saved: {bookmarkError}. Try the bookmark button again.</p>}
        {showPretest && <section className="surface-card pretest" aria-labelledby="pretest-title">
          <div className="pretest-head">
            <h2 id="pretest-title">Try first</h2>
            <button type="button" className="btn ghost" onClick={dismissPretest}>Skip, read the lesson</button>
          </div>
          <p className="muted small">Guessing before you read makes the explanation stick. One try each. A miss schedules no review, but a guessed multiple-choice answer won't count as independent later.</p>
          {pretest.map((exercise) => <div key={exercise.id} className="pretest-item">
            <ExercisePanel exercise={exercise} oneShot gradeContext="pretest" onSolved={(mastery?: string) => markSolved(exercise.id, mastery)} />
          </div>)}
          <p><button type="button" className="btn secondary" onClick={dismissPretest}>Done — read the lesson ↓</button></p>
        </section>}
        <Markdown source={lesson.explanation} className="lesson-md" />
        {exercises.length > 0 && (complete ? <>
          {/* Once every exercise is done the next step is the next lesson; reviewing the exercises is secondary. */}
          {endsCourse ? <Link className="btn primary lesson-to-exercises" to={forward.url}>{forward.label}</Link>
            : <Link className="btn primary lesson-to-exercises" to={data.nextLesson!.url}>Next lesson: {data.nextLesson!.title} →</Link>}
          <button type="button" className="btn secondary lesson-to-exercises lesson-review-exercises" onClick={() => switchView('exercises', true)}>Review the exercises</button>
        </> : <button type="button" className="btn primary lesson-to-exercises" onClick={() => switchView('exercises', true)}>
          {solvedCount ? `Continue the exercises (${solvedCount}/${lessonExercises.length}) →` : `Start the exercises (${lessonExercises.length}) →`}</button>)}
        {complete && !allSolved && <p className="muted small">Lesson done: the remaining exercises are optional extras for mastery.</p>}
        {(data.recap?.length ?? 0) > 0 && <ModuleRecap recap={data.recap!} probes={data.recapProbes ?? []} moduleTitle={data.moduleTitle} lessonKey={`${courseId}/${moduleId}/${lessonId}`} onSolved={markSolved} />}
        {courseId && moduleId && lessonId && <LessonNotes key={`${courseId}/${moduleId}/${lessonId}`} courseId={courseId} moduleId={moduleId} lessonId={lessonId} />}
        <nav className="lesson-navigation" aria-label="Lesson navigation">
          {data.previousLesson ? <Link to={data.previousLesson.url} className="lesson-navigation-link"><span className="muted small">← Previous lesson</span><strong>{data.previousLesson.title}</strong>{data.previousLesson.courseId !== courseId && <span className="muted small">{data.previousLesson.courseTitle}</span>}</Link> : <span />}
          {data.nextLesson ? <Link to={data.nextLesson.url} className="lesson-navigation-link next"><span className="muted small">{data.nextLesson.courseId !== courseId ? 'Next course in order →' : 'Next lesson →'}</span><strong>{data.nextLesson.title}</strong>{data.nextLesson.courseId !== courseId && <span className="muted small">{data.nextLesson.courseTitle}</span>}</Link> : <Link className="lesson-navigation-link next" to="/progress/learning"><span className="muted small">End of curriculum</span><strong>Review your skill progress →</strong></Link>}
        </nav>
      </div>
      <div className="lesson-right" id="lesson-exercises">
        <p className="muted small exercise-position" aria-live="polite">{active ? (isRecall(activeIdx) ? `Quick recall ${activeIdx - lessonExercises.length + 1} of ${recall.length}` : `Exercise ${activeIdx + 1} of ${lessonExercises.length} · ${solvedCount} completed`) : 'No exercises in this lesson'}</p>
        <div className="exercise-tabs" role="tablist" aria-label="Choose an exercise">
          {exercises.map((exercise, index) => <button key={exercise.id} role="tab" id={`ex-tab-${exercise.id}`}
            ref={(el) => { tabRefs.current[index] = el; }}
            className={`ex-tab ${index === activeIdx ? 'active' : ''} ${exercise.status === 'solved' ? 'solved' : ''}${isRecall(index) ? ' recall' : ''}${index === lessonExercises.length ? ' recall-first' : ''}`}
            onClick={() => selectExercise(index)} onKeyDown={(event) => onTabKeyDown(event, index)}
            title={isRecall(index) ? `Quick recall: ${exercise.title}` : exercise.title} aria-selected={index === activeIdx} tabIndex={index === activeIdx ? 0 : -1}
            aria-label={isRecall(index) ? `Quick recall ${index - lessonExercises.length + 1}: ${exercise.title}${exercise.status === 'solved' ? ', completed' : ''}` : `Exercise ${index + 1}: ${exercise.title}${exercise.status === 'solved' ? ', completed' : ''}`}>
            {exercise.status === 'solved' ? '✓' : isRecall(index) ? `R${index - lessonExercises.length + 1}` : index + 1}
          </button>)}
        </div>
        {active && <div ref={panelRef} tabIndex={-1} role="tabpanel" aria-labelledby={`ex-tab-${active.id}`}>
          {activeReview && <div className="review-banner" role="note"><strong>Review: {activeReview.skillTitle}.</strong> Solve this exercise without hints to clear it from your review queue.</div>}
          {isRecall(activeIdx) && (recall[activeIdx - lessonExercises.length]?.recallOf
            ? <div className="review-banner refresh" role="note"><strong>Key idea recall: <span className="recall-of">{recall[activeIdx - lessonExercises.length].recallOf!.title}</span>.</strong> An exercise from a lesson you finished earlier, mixed in so the idea stays retrievable. Solving it here counts as ordinary progress; it is not needed to complete this lesson.</div>
            : <div className="review-banner refresh" role="note"><strong>Quick recall.</strong> A Practice Lab item on this lesson's ideas, mixed in for retrieval practice. Your progress is shared with the lab; it is not needed to complete the lesson.</div>)}
          <ExercisePanel key={active.id} exercise={active} hotkeys onSolved={(mastery?: string) => { markSolved(active.id, mastery); setReviews((list) => list.filter((review) => review.exerciseId !== active.id)); }}
            onNext={next.action} nextLabel={next.label}
            {...(isRecall(activeIdx) ? { gradeContext: 'recall' as const, lessonKey: `${courseId}/${moduleId}/${lessonId}` } : {})} />
        </div>}
        {complete && !endsCourse && <div className="completion-banner lesson-completion" role="status"><strong>Lesson completed.</strong> <Link to={data.nextLesson!.url}>Continue to {data.nextLesson!.title} →</Link></div>}
        {complete && endsCourse && <CourseEnd courseId={courseId} courseTitle={data.courseTitle} info={endInfo} open={openElsewhere} nextInOrder={data.nextLesson} />}
      </div>
    </div>
    </div>
  </>;
}

/**
 * End-of-module recap (wave 16): the module's key ideas with the learner's status, plus up to three one-try probes
 * (one per idea, from other lessons). A missed probe is an ordinary miss, so it schedules that idea's review.
 */
function ModuleRecap({ recap, probes, moduleTitle, lessonKey, onSolved }: { recap: NonNullable<LessonPayload['recap']>; probes: NonNullable<LessonPayload['recapProbes']>; moduleTitle: string; lessonKey: string; onSolved: (id: string, mastery?: string) => void }) {
  return <section className="surface-card recap-card" aria-labelledby="recap-title">
    <h2 id="recap-title">Key ideas from this module</h2>
    <p className="muted small">{moduleTitle}: the ideas to keep. Each one comes back later in Quick recall, reviews and the section checkpoint.</p>
    {recap.map((idea) => <KeyIdeaCard key={idea.id} idea={idea} />)}
    {probes.length > 0 && <div className="recap-probes">
      <h3>Check yourself: one try each</h3>
      <p className="muted small">No hints. A miss puts the idea in your review queue, which is the point.</p>
      {probes.map((probe) => <div key={probe.id}>
        {probe.recallOf && <p className="recap-probe-label small"><strong>{probe.recallOf.title}</strong></p>}
        <ExercisePanel exercise={probe} oneShot gradeContext="recap" lessonKey={lessonKey} onSolved={(mastery?: string) => onSolved(probe.id, mastery)} />
      </div>)}
    </div>}
  </section>;
}

/**
 * Shown when the last lesson of a course is finished. It only says "course complete" when every exercise in
 * the course is solved; otherwise it lists what is still open. The way forward is the path-aware
 * recommendation, with the next course by catalog order as a secondary link.
 */
function CourseEnd({ courseId, courseTitle, info, open, nextInOrder }: {
  courseId: string; courseTitle: string; info: PathOverview | null;
  open: (LessonLocation & { left: number })[]; nextInOrder: LessonLocation | null;
}) {
  const course = info?.course?.id === courseId ? info.course : null;
  const overviewLink = <Link to={`/course/${courseId}`}>Course overview</Link>;
  if (!info || !course) return <div className="completion-banner lesson-completion course-end" role="status">
    <strong>Lesson completed.</strong> This was the last lesson of {courseTitle}.
    <p className="small course-end-links">{overviewLink}</p>
  </div>;

  const count = `${course.solved.toLocaleString()}/${course.total.toLocaleString()} exercises solved`;
  if (!course.complete) {
    const left = course.total - course.solved;
    return <div className="completion-banner lesson-completion course-end" role="status">
      <strong>Lesson completed: the last lesson of {courseTitle}.</strong>
      <p>{count}. The course is not complete yet: {left.toLocaleString()} {left === 1 ? 'exercise is' : 'exercises are'} still open in {course.lessonsLeft} {course.lessonsLeft === 1 ? 'lesson' : 'lessons'}.</p>
      <ul className="course-end-open">
        {open.slice(0, 3).map((lesson) => <li key={lesson.url}><Link to={lesson.url}>{lesson.title}</Link> <span className="muted small">{lesson.left} left</span></li>)}
      </ul>
      <p className="small course-end-links">
        {course.lessonsLeft > Math.min(open.length, 3) ? <Link to={`/course/${courseId}`}>See everything still open →</Link> : overviewLink}
        {nextInOrder && <Link to={nextInOrder.url}>Skip ahead to the next course in order: {nextInOrder.courseTitle} →</Link>}
      </p>
    </div>;
  }

  const rec = info.recommendation;
  return <div className="completion-banner lesson-completion course-end" role="status">
    <strong>Course complete ✓ {courseTitle}</strong>
    <p>{count}{course.xpEarned > 0 ? ` · ${course.xpEarned.toLocaleString()} XP earned` : ''}.</p>
    {rec ? <div className="course-end-next">
      <span className="eyebrow">{rec.reason === 'path' && rec.pathTitle ? `Next on the path: ${rec.pathTitle}` : 'Suggested next course'}</span>
      <Link className="btn primary inline-button" to={rec.lesson?.url ?? rec.course.url}>{rec.course.solved ? 'Continue' : 'Start'}: {rec.course.title} →</Link>
      {rec.note && <span className="muted small">{rec.note}</span>}
      {rec.unmetPrereqs.length > 0 && <span className="muted small">Best after: {rec.unmetPrereqs.map((p, i) => <span key={p.id}>{i > 0 && ', '}<Link to={`/course/${p.id}`}>{p.title}</Link></span>)}</span>}
    </div> : <p>That was the last unfinished course. <Link to="/progress/learning">Review your skill progress →</Link></p>}
    <p className="small course-end-links">
      {nextInOrder && nextInOrder.courseId !== rec?.course.id && <Link to={nextInOrder.url}>Next course in order: {nextInOrder.courseTitle} →</Link>}
      <Link to="/courses">Choose a different path</Link>
      {overviewLink}
    </p>
  </div>;
}

