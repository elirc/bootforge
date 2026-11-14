import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { Link, useNavigate, useNavigationType, useParams, useSearchParams } from 'react-router-dom';
import { api, dailyApi, errMsg, ideasApi, setGradeContext, type KeyIdeaView, type GradeResult, type LessonMastery, type LessonPayload, type LearningOverview, type PublicExercise, type ReviewMode, type Tier } from '../api';
import { HuntSpoilers, Markdown, huntLines } from '../md';
import { ExercisePanel } from '../components/ExercisePanel';
import { LessonNotes } from '../components/LessonNotes';
import { prefersReducedMotion } from '../components/Settings';
import { Icon, MethodIcon } from '../icons';
import { useTitle } from '../title';
import { IdeaState } from './KeySkillsPage';
import './lesson.css';
import './skills.css';

type LessonView = 'lesson' | 'exercises';
type Exercise = PublicExercise;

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

/** Width of the lesson column as a percentage of the two columns. */
const SPLIT_KEY = 'bootforge:lesson-split';
const SPLIT_DEFAULT = 42, SPLIT_MIN = 25, SPLIT_MAX = 68;
const clampSplit = (value: number) => Math.min(SPLIT_MAX, Math.max(SPLIT_MIN, Math.round(value)));
function readSplit(): number {
  try { const value = Number(localStorage.getItem(SPLIT_KEY)); return value >= SPLIT_MIN && value <= SPLIT_MAX ? value : SPLIT_DEFAULT; }
  catch { return SPLIT_DEFAULT; }
}
function storeSplit(value: number): void {
  try { localStorage.setItem(SPLIT_KEY, String(value)); } catch { /* Storage unavailable; the split resets next visit. */ }
}

/** Step names: `short` numbers an unsolved step ("Quiz 2") without leaking its title; `action` says what the step asks for. */
const STEP: Record<Exercise['type'], { short: string; action: string }> = {
  code: { short: 'Code', action: 'Write code' }, quiz: { short: 'Quiz', action: 'Quiz' },
  output: { short: 'Predict', action: 'Predict the output' }, flashcard: { short: 'Flashcard', action: 'Flashcard' },
  parsons: { short: 'Ordering', action: 'Arrange the lines' }, fill: { short: 'Fill-in', action: 'Fill in the blanks' },
  spot: { short: 'Bug hunt', action: 'Spot the bug' }, match: { short: 'Matching', action: 'Match them up' },
  steps: { short: 'Walkthrough', action: 'Worked example' }, written: { short: 'Written', action: 'Written review' },
  trace: { short: 'Trace', action: 'Trace the state' }, estimate: { short: 'Estimate', action: 'Estimate the number' },
  review: { short: 'Review', action: 'Review the diff' }, branch: { short: 'Debug path', action: 'Debugging session' },
  diagram: { short: 'Diagram', action: 'Draw the design' },
};
const TIER_LABEL: Record<Tier, string> = { core: 'Core', challenge: 'Challenge', extra: 'Extra practice' };
/** The server always sends a tier; an older payload without one keeps the old "everything counts" behaviour. */
const tierOf = (exercise: Exercise): Tier => exercise.tier ?? 'core';
const isOpen = (exercise: Exercise) => exercise.status !== 'solved';

/** "Go deeper": optional in-depth notes under the lesson text, folded until the learner asks for them. */
function DeepDive({ source, spoilsAttempt = false }: { source: string; spoilsAttempt?: boolean }) {
  const [open, setOpen] = useState(false);
  const words = source.split(/\s+/).length;
  // A case-study deep dive discusses the answer, so it waits for the learner's own attempt (C-05), unless they insist.
  if (spoilsAttempt && !open) return (
    <section className="lesson-deep" aria-label="Go deeper">
      <p className="small muted">The in-depth explanation for this case discusses the answer. It opens after you submit your mock answer below.</p>
      <button type="button" className="btn secondary lesson-deep-toggle" aria-expanded={false} onClick={() => setOpen(true)}>Open it anyway</button>
    </section>
  );
  return (
    <section className="lesson-deep" aria-label="Go deeper">
      <button type="button" className="btn secondary lesson-deep-toggle" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {open ? 'Hide the in-depth explanation' : `Go deeper: how it really works (${Math.max(1, Math.round(words / 200))} min read)`}
      </button>
      {open && <Markdown source={source} className="lesson-md lesson-deep-body" />}
    </section>
  );
}

/** Rail order: core steps in lesson order, then challenges, then extra practice. */
function railOf(list: Exercise[]): Exercise[] {
  return [...list.filter((e) => tierOf(e) === 'core'), ...list.filter((e) => tierOf(e) === 'challenge'), ...list.filter((e) => tierOf(e) === 'extra')];
}
/** The step a visit starts on: the first unsolved core step, else (no core set) the first unsolved drill, else the first step. */
function defaultExercise(rail: Exercise[]): Exercise | undefined {
  const core = rail.filter((e) => tierOf(e) === 'core');
  return core.find(isOpen) ?? (core.length ? undefined : rail.find(isOpen)) ?? rail[0];
}

/** The optional pretest (E-19): one quick extra item asked before the lesson text, on a first visit only. */
const PRETEST_TYPES = new Set(['quiz', 'output']);
function pretestOf(value: LessonPayload): Exercise | undefined {
  const list = value.lesson.exercises;
  if (!list.some((e) => tierOf(e) === 'core') || list.some((e) => e.status !== 'new')) return undefined;
  return list.find((e) => tierOf(e) === 'extra' && PRETEST_TYPES.has(e.type) && e.difficulty <= 2);
}
const pretestKey = (lessonKey: string) => `bootforge:pretest:${lessonKey}`;
const pretestSeen = (lessonKey: string) => { try { return sessionStorage.getItem(pretestKey(lessonKey)) === '1'; } catch { return false; } };
const markPretestSeen = (lessonKey: string) => { try { sessionStorage.setItem(pretestKey(lessonKey), '1'); } catch { /* Shown once per visit anyway. */ } };

type CompletedMoment = { badges: NonNullable<GradeResult['newAchievements']>; leveledUp?: number; goalReached?: boolean; streak?: number; summary?: LessonMastery };

export function LessonPage() {
  const { courseId, moduleId, lessonId } = useParams();
  if (!courseId || !moduleId || !lessonId) return <p className="error" role="alert">This lesson address is incomplete. <Link to="/courses">Browse the path</Link>.</p>;
  return <LessonContent key={`${courseId}/${moduleId}/${lessonId}`} courseId={courseId} moduleId={moduleId} lessonId={lessonId} />;
}

/**
 * Narrow screens open on the lesson text unless the visit was clearly about the exercises: an old
 * "#lesson-exercises" anchor, or a ?exercise= link into a lesson whose exercises the learner has already
 * touched (reviews, practice, reloads) or that names an exercise other than the default step.
 * A resume link into a lesson that was only read so far still opens on the lesson.
 */
function initialView(value: LessonPayload, requested: string | null): LessonView {
  if (window.location.hash === '#lesson-exercises') return 'exercises';
  const list = value.lesson.exercises;
  if (!list.some((e) => e.id === requested)) return 'lesson';
  return requested !== defaultExercise(railOf(list))?.id || list.some((e) => e.status !== 'new') ? 'exercises' : 'lesson';
}

/** True while the keyboard is typing into something, so single-key shortcuts stay out of the way. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') return true;
  return target instanceof HTMLInputElement && !['radio', 'checkbox', 'button', 'submit', 'range'].includes(target.type);
}

const SHORTCUTS: [string, string][] = [
  ['Ctrl + Enter', 'Submit your answer'],
  ['Ctrl + Shift + Enter', 'Run your code'],
  ['Alt + → / Alt + ←', 'Next or previous step'],
  ['1 to 9', 'Pick a quiz option (focus in the quiz)'],
  ['← / →', 'Move along the step rail (focus on a step)'],
  ['F', 'Focus mode: hide the lesson text and the top bar'],
  ['?', 'Show or hide this list'],
];

function LessonContent({ courseId, moduleId, lessonId }: { courseId: string; moduleId: string; lessonId: string }) {
  const [data, setData] = useState<LessonPayload | null>(null);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [retry, setRetry] = useState(0);
  const [resumeError, setResumeError] = useState('');
  const [resumeRetry, setResumeRetry] = useState(0);
  const [bookmarkError, setBookmarkError] = useState('');
  const [bookmarkBusy, setBookmarkBusy] = useState(false);
  const [reviews, setReviews] = useState<LearningOverview['reviews']>([]);
  const [params, setParams] = useSearchParams();
  const requestedExercise = params.get('exercise');
  const exercises = data?.lesson.exercises ?? [];
  // Lines of the spot-the-bug items still open: a code map of the same file stays folded until they are solved.
  const huntKey = exercises.filter((e) => e.type === 'spot' && e.status !== 'solved' && e.status !== 'revealed').map((e) => e.id).join('|');
  const huntSpoilers = useMemo(() => ({
    unsolvedHuntLines: new Set(exercises.filter((e) => e.type === 'spot' && e.status !== 'solved' && e.status !== 'revealed').flatMap((e) => huntLines(e.code ?? ''))),
  }), [huntKey, data?.lesson.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const rail = railOf(exercises);
  const core = rail.filter((e) => tierOf(e) === 'core');
  const challenge = rail.filter((e) => tierOf(e) === 'challenge');
  const extra = rail.filter((e) => tierOf(e) === 'extra');
  const active = rail.find((e) => e.id === requestedExercise) ?? defaultExercise(rail);
  const activeIdx = active ? rail.indexOf(active) : -1;
  const [extraOpen, setExtraOpen] = useState(false);
  const [unknownExercise, setUnknownExercise] = useState(false);
  const [split, setSplit] = useState(readSplit);
  const [dragging, setDragging] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  // Set by the submission that finished the core set during this visit; drives the lesson-complete card.
  const [completedNow, setCompletedNow] = useState<CompletedMoment | null>(null);
  // Pretest: the item asked before the lesson text, and whether it is still waiting for an answer.
  const [pretest, setPretest] = useState<{ id: string; state: 'pending' | 'answered' } | null>(null);
  // Closed-book capstone: the learner chose to show the lesson text again for these steps.
  const [bookShown, setBookShown] = useState<Record<string, true>>({});
  const [reflection, setReflection] = useState('');
  const [reflectionState, setReflectionState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  // XP from submissions made during this visit (the lesson payload carries no per-exercise XP history).
  const [visitXp, setVisitXp] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);
  const pendingPanelFocus = useRef(false);
  const stepRefs = useRef(new Map<string, HTMLButtonElement>());
  // ≤1000px the lesson text and the exercises are two views behind a switcher; above that both columns always show.
  const [view, setView] = useState<LessonView | null>(null);
  const shownView: LessonView = view ?? 'lesson';
  const initialExercise = useRef(requestedExercise);
  const pageRef = useRef<HTMLDivElement>(null);
  const layoutRef = useRef<HTMLDivElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);
  const completeCardRef = useRef<HTMLDivElement>(null);
  const shortcutsButtonRef = useRef<HTMLButtonElement>(null);
  const exercisesButtonRef = useRef<HTMLButtonElement>(null);
  const viewScroll = useRef<Partial<Record<LessonView, number>>>({});
  const pendingView = useRef<{ focus: boolean } | null>(null);
  // Page-level shortcuts call through this ref so the listener never holds stale lesson state.
  const keyActions = useRef<{ step: (delta: number) => void }>({ step: () => {} });
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  // Back/Forward into this lesson restores the view last shown in that history entry (see readStoredView).
  const cameBack = useRef(navigationType === 'POP');
  useTitle(data ? `${data.lesson.title} · ${data.courseTitle}` : notFound ? 'Lesson not found' : undefined);

  useEffect(() => {
    let cancelled = false;
    setError('');
    api.lesson(courseId, moduleId, lessonId)
      .then((value) => {
        if (cancelled) return;
        setData(value);
        const requested = initialExercise.current;
        if (requested && !value.lesson.exercises.some((e) => e.id === requested)) setUnknownExercise(true);
        // A first visit (nothing attempted, no deep link) may open with the one-question pretest.
        // (A full page load is also a POP navigation, so "seen" is tracked in sessionStorage rather than by cameBack.)
        const probe = !requested && !pretestSeen(`${courseId}/${moduleId}/${lessonId}`) ? pretestOf(value) : undefined;
        if (probe) setPretest((previous) => previous ?? { id: probe.id, state: 'pending' });
        setView((previous) => previous ?? (cameBack.current ? readStoredView() : null) ?? (probe ? 'exercises' : initialView(value, requested)));
      })
      .catch((e) => {
        if (cancelled) return;
        if (e instanceof Error && /^404\b/.test(e.message)) setNotFound(true);
        else setError(errMsg(e));
      });
    return () => { cancelled = true; };
  }, [courseId, moduleId, lessonId, retry]);

  const pretestPending = pretest?.state === 'pending';
  useEffect(() => {
    if (!pretestPending) return;
    setGradeContext('check');
    return () => setGradeContext(undefined);
  }, [pretestPending]);

  // k3: the module's key ideas (optional: nothing shows without an ideas file or on an older server).
  const [moduleIdeas, setModuleIdeas] = useState<KeyIdeaView[]>([]);
  useEffect(() => {
    let cancelled = false;
    ideasApi.course(courseId).then((view) => {
      if (!cancelled) setModuleIdeas(view?.modules.find((m) => m.id === moduleId)?.ideas ?? []);
    }, () => { /* Optional context. */ });
    return () => { cancelled = true; };
  }, [courseId, moduleId]);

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

  // A new step starts at the top of the exercise column (desktop: the column scrolls, not the page).
  useEffect(() => {
    if (rightRef.current) rightRef.current.scrollTop = 0;
    if (!pendingPanelFocus.current) return;
    pendingPanelFocus.current = false;
    panelRef.current?.focus({ preventScroll: true });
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

  // Desktop: the page fills the viewport below the top bar and each column scrolls on its own. The offset is
  // measured rather than assumed so a taller header never causes a second, document-level scrollbar.
  const loaded = Boolean(data);
  // Focus mode also hides the top bar: a class on <html> that the shell CSS answers to (desktop only), removed on leaving the lesson.
  const focusOn = focusMode && exercises.length > 0;
  useLayoutEffect(() => {
    if (!focusOn) return;
    document.documentElement.classList.add('lesson-focus');
    return () => document.documentElement.classList.remove('lesson-focus');
  }, [focusOn]);
  useLayoutEffect(() => {
    const page = pageRef.current;
    if (!page) return;
    const measure = () => page.style.setProperty('--lesson-top', `${Math.round(page.getBoundingClientRect().top + window.scrollY)}px`);
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [loaded, focusOn]);

  useEffect(() => { if (!dragging) storeSplit(split); }, [split, dragging]);

  // The lesson-complete card appears above the panel; bring it into view once.
  useEffect(() => {
    if (!completedNow) return;
    const card = completeCardRef.current;
    card?.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    // The action bar drops its own Next while the card shows it, so keyboard focus continues on the card.
    card?.querySelector<HTMLElement>('.lesson-complete-actions .btn')?.focus({ preventScroll: true });
  }, [completedNow]);

  useEffect(() => {
    if (!loaded) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
        // Alt+Arrow is also the browser's Back/Forward; inside a lesson it moves between steps instead.
        event.preventDefault();
        keyActions.current.step(event.key === 'ArrowRight' ? 1 : -1);
        return;
      }
      if (event.key === 'Escape') { setShortcutsOpen((open) => { if (open) shortcutsButtonRef.current?.focus(); return false; }); return; }
      if (event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return;
      if (event.key === '?') { event.preventDefault(); setShortcutsOpen((open) => !open); }
      else if (event.key === 'f' || event.key === 'F') { event.preventDefault(); setFocusMode((on) => !on); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [loaded]);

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

  if (notFound) return <div className="lesson-missing route-error">
    <h1>Lesson not found</h1>
    <p className="muted">This lesson does not exist. It may have moved after a content update.</p>
    <p><Link className="btn primary inline-button" to="/courses">Browse the path</Link></p>
  </div>;
  if (error) return <p className="error" role="alert">Unable to load lesson: {error} <button className="btn secondary" onClick={() => setRetry((n) => n + 1)}>Try again</button> <Link to="/courses">Browse the path</Link></p>;
  if (!data) return <p className="muted" role="status">Loading lesson…</p>;
  const { lesson } = data;
  // A lesson is complete when its core set is solved. A lesson without a core set is optional practice and never "complete".
  const optionalLesson = core.length === 0;
  const coreSolved = core.filter((e) => !isOpen(e)).length;
  const complete = !optionalLesson && coreSolved === core.length;
  const solvedAll = exercises.filter((e) => !isOpen(e));
  // A review deep link (?review=1, e.g. a self-served check) answers the due item here, solved or not; without it,
  // only an unsolved due item shows the banner.
  const reviewLink = params.get('review') === '1';
  const activeReview = active && (isOpen(active) || reviewLink) ? reviews.find((review) => review.exerciseId === active.id) : undefined;
  const reviewProps = reviewLink && activeReview ? {
    reviewMode: (activeReview.mode === 'recode' || activeReview.mode === 'alternate' ? activeReview.mode : 'check') as ReviewMode,
    ...(activeReview.starter !== undefined ? { recodeStarter: activeReview.starter } : {}),
  } : {};
  const activeTier = active ? tierOf(active) : 'core';
  const showExtra = extraOpen || optionalLesson || activeTier === 'extra';
  const visibleRail = showExtra ? rail : rail.filter((e) => tierOf(e) !== 'extra');
  // "Code 2": numbered per method within its own rail group (core, challenge, extra), so the core never reads
  // "Code 1, Code 3, Code 5" when extra items sit between core ones in the lesson.
  const typeNumber = new Map<string, number>();
  { const seen = new Map<string, number>(); for (const e of rail) { const key = `${tierOf(e)}:${e.type}`; const n = (seen.get(key) ?? 0) + 1; seen.set(key, n); typeNumber.set(e.id, n); } }
  const stepName = (e: Exercise) => (isOpen(e) ? `${STEP[e.type].short} ${typeNumber.get(e.id)}` : e.title);

  const selectExercise = (exercise: Exercise | undefined, focusPanel = true) => {
    if (!exercise) return;
    pendingPanelFocus.current = focusPanel;
    setUnknownExercise(false);
    setParams((previous) => { const next = new URLSearchParams(previous); next.set('exercise', exercise.id); return next; }, { replace: true });
  };
  keyActions.current.step = (delta) => {
    const target = rail[activeIdx + delta];
    if (!target) return;
    // On narrow screens the step only exists in the Exercises view.
    if (shownView !== 'exercises') { pendingView.current = { focus: false }; setView('exercises'); }
    selectExercise(target);
  };

  const onStepKeyDown = (event: KeyboardEvent<HTMLButtonElement>, exercise: Exercise) => {
    const index = visibleRail.indexOf(exercise), last = visibleRail.length - 1;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const next = event.key === 'ArrowRight' ? (index === last ? 0 : index + 1)
      : event.key === 'ArrowLeft' ? (index === 0 ? last : index - 1)
      : event.key === 'Home' ? 0 : event.key === 'End' ? last : -1;
    const target = visibleRail[next];
    if (!target) return;
    event.preventDefault();
    selectExercise(target, false);
    stepRefs.current.get(target.id)?.focus();
  };

  const patchExercise = (id: string, patch: (exercise: Exercise) => Exercise) => {
    setData((previous) => previous ? {
      ...previous,
      lesson: { ...previous.lesson, exercises: previous.lesson.exercises.map((exercise) => exercise.id === id ? patch(exercise) : exercise) },
    } : previous);
  };
  const markSolved = (id: string, mastery?: string, grade?: GradeResult) => {
    patchExercise(id, (exercise) => ({ ...exercise, status: 'solved', ...(mastery ? { mastery } : {}) }));
    if (grade?.xpAwarded) setVisitXp((xp) => xp + grade.xpAwarded);
    // The server flags the moment only when the solve earned XP; a last core step solved after a reveal
    // still finishes the lesson, so the card also follows the core set itself.
    const finishesCore = !complete && core.length > 0 && core.every((exercise) => exercise.id === id || !isOpen(exercise));
    if (grade?.lessonCompleted || finishesCore) setCompletedNow({
      badges: grade?.newAchievements ?? [], leveledUp: grade?.leveledUp, goalReached: grade?.goalReached, streak: grade?.streakExtended,
      summary: (grade as (GradeResult & { lessonSummary?: LessonMastery }) | undefined)?.lessonSummary,
    });
  };
  const markAttempted = (id: string) => patchExercise(id, (exercise) => (exercise.status === 'new' ? { ...exercise, status: 'attempted' } : exercise));

  const switchView = (next: LessonView, focusSwitcher = false) => {
    if (next === shownView) return;
    viewScroll.current[shownView] = window.scrollY;
    pendingView.current = { focus: focusSwitcher };
    setView(next);
  };

  // The in-panel Next button. Core steps lead to the next open core step and then to the next lesson, with the
  // optional pool as a quieter second choice; optional steps lead through the optional pool.
  const afterActive = (list: Exercise[]) => {
    const index = active ? list.indexOf(active) : -1;
    return [...list.slice(index + 1), ...list.slice(0, Math.max(index, 0))].find(isOpen);
  };
  const optionalPool = [...challenge, ...extra];
  const optionalOpen = optionalPool.filter((e) => isOpen(e) && e !== active);
  // "Next lesson" follows the path (the next unfinished lesson that was not tested out), not the table of contents.
  const pathNext = data.pathNext;
  const toNextLesson: { action: () => void; label: string } = pathNext
    ? { action: () => navigate(pathNext.url), label: 'Next lesson →' }
    : { action: () => navigate('/progress'), label: 'See your progress →' };
  let next: { action: () => void; label?: string };
  let secondaryNext: { action: () => void; label: string } | undefined;
  const nextCore = afterActive(core), nextOptional = afterActive(optionalPool);
  if (activeTier === 'core' && nextCore) next = { action: () => selectExercise(nextCore) };
  else if (activeTier !== 'core' && nextOptional) next = { action: () => selectExercise(nextOptional) };
  else if (activeTier !== 'core' && nextCore) next = { action: () => selectExercise(nextCore), label: 'Back to the core steps →' };
  else {
    next = toNextLesson;
    if (optionalOpen.length) secondaryNext = { action: () => selectExercise(optionalOpen[0]), label: `Keep practising (${optionalOpen.length} extra)` };
  }
  // The fresh lesson-complete card carries "Next lesson" and "Keep practising" itself; the action bar then shows neither.
  const cardHasActions = complete && !!completedNow;
  const barNext = cardHasActions && next === toNextLesson ? undefined : next;

  const toggleBookmark = async () => {
    setBookmarkBusy(true);
    setBookmarkError('');
    try {
      await api.bookmark({ courseId, moduleId, lessonId, bookmarked: !data.bookmarked });
      setData((previous) => previous ? { ...previous, bookmarked: !previous.bookmarked } : previous);
    } catch (e) { setBookmarkError(errMsg(e)); }
    finally { setBookmarkBusy(false); }
  };

  // Split handle: drag with the pointer, or adjust with the arrow keys while it has focus.
  const onSplitPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus();
    setDragging(true);
  };
  const onSplitPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const layout = layoutRef.current;
    if (!dragging || !layout) return;
    const box = layout.getBoundingClientRect();
    if (box.width > 0) setSplit(clampSplit(((event.clientX - box.left) / box.width) * 100));
  };
  const onSplitKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const value = event.key === 'ArrowLeft' ? split - 2 : event.key === 'ArrowRight' ? split + 2
      : event.key === 'Home' ? SPLIT_MIN : event.key === 'End' ? SPLIT_MAX : event.key === 'Enter' ? SPLIT_DEFAULT : null;
    if (value === null || event.altKey) return;
    event.preventDefault();
    setSplit(clampSplit(value));
  };

  const countLabel = optionalLesson ? `${solvedAll.length}/${exercises.length}` : `${coreSolved}/${core.length}`;
  // "Step 3 of 5 · Write code": counted within the active step's own group.
  const activeGroup = optionalLesson ? rail : activeTier === 'core' ? core : activeTier === 'challenge' ? challenge : extra;
  const position = !active ? 'No exercises in this lesson'
    : `${optionalLesson ? 'Optional drill' : activeTier === 'core' ? 'Step' : TIER_LABEL[activeTier]} ${activeGroup.indexOf(active) + 1} of ${activeGroup.length} · ${STEP[active.type].action}`;

  const step = (exercise: Exercise, number: number) => {
    const state = exercise.status === 'solved' ? 'solved' : exercise.status === 'new' ? 'new' : 'attempted';
    const name = stepName(exercise);
    const selected = exercise === active;
    return <button key={exercise.id} type="button" role="tab" id={`ex-tab-${exercise.id}`}
      ref={(el) => { if (el) stepRefs.current.set(exercise.id, el); else stepRefs.current.delete(exercise.id); }}
      className={`ex-step ${state}${selected ? ' active' : ''}`}
      onClick={() => selectExercise(exercise)} onKeyDown={(event) => onStepKeyDown(event, exercise)}
      title={`${number}. ${name}`} aria-selected={selected} tabIndex={selected ? 0 : -1}
      aria-label={`${number}. ${name}, ${state === 'new' ? 'not started' : state}`}>
      <MethodIcon type={exercise.type} size={15} className="ex-step-icon" />
      <span className="ex-step-num" aria-hidden="true">{number}</span>
      <span className="ex-step-state" aria-hidden="true">{state === 'solved' && <Icon name="check" size={10} />}</span>
    </button>;
  };
  const group = (tier: Tier, list: Exercise[], label: string) => list.length > 0 && <div className={`rail-group rail-${tier}`} role="presentation">
    <span className="rail-label" aria-hidden="true">{label}</span>{list.map((exercise, index) => step(exercise, index + 1))}
  </div>;

  // The card is about finishing the lesson, so its counts cover the core set only (extra practice is not part of that).
  const coreDone = core.filter((e) => !isOpen(e));
  const independent = coreDone.filter((e) => e.mastery === 'independent').length;
  const nextLessonLink = (className: string) => pathNext
    ? <Link className={className} to={pathNext.url}>Next lesson: {pathNext.title} →</Link>
    : <Link className={className} to="/progress">See your progress →</Link>;
  const summary = completedNow?.summary;
  // k3: the lesson's key ideas (owner lesson = this one); the module's first lesson lists the whole module.
  const lessonUrl = `/lesson/${courseId}/${moduleId}/${lessonId}`;
  const lessonIdeas = moduleIdeas.filter((i) => i.ownerUrl === lessonUrl || i.ownerUrl === `/lesson/${encodeURIComponent(courseId)}/${encodeURIComponent(moduleId)}/${encodeURIComponent(lessonId)}`);
  const firstOfModule = !data.previousLesson || data.previousLesson.courseId !== courseId || data.previousLesson.moduleId !== moduleId;
  const cardIdeas = firstOfModule ? moduleIdeas : lessonIdeas.slice(0, 3);
  const workWhy = lessonIdeas[0]?.why;
  const ideasCard = cardIdeas.length > 0 && <section className="lesson-ideas" aria-labelledby="lesson-ideas-title">
    <h2 id="lesson-ideas-title">{firstOfModule && moduleIdeas.length > 0 ? <>In this module you will keep… <span className="muted small">{data.moduleTitle}</span></> : 'Key ideas in this lesson'}</h2>
    <ul>{cardIdeas.map((idea) => <li key={idea.id} className={`lesson-idea${firstOfModule && !lessonIdeas.includes(idea) ? ' is-other' : ''}`}>
      <span className="lesson-idea-head"><span className="lesson-idea-text">{idea.idea}</span><IdeaState state={idea.state} /></span>
      {idea.why && <details className="lesson-idea-why"><summary>Why it matters</summary><p>{idea.why}</p></details>}
    </li>)}</ul>
  </section>;
  const saveReflection = async () => {
    if (!reflection.trim() || reflectionState === 'saving') return;
    setReflectionState('saving');
    try { await dailyApi.reflect({ text: reflection, courseId, moduleId, lessonId }); setReflectionState('saved'); }
    catch { setReflectionState('error'); }
  };
  const completeCard = complete && <div ref={completeCardRef} className={`lesson-complete-card${completedNow ? ' fresh' : ''}`} role="status">
    <h2>Lesson complete{summary && summary.toRedo > 0 ? <span className="lesson-complete-redo"> ({summary.toRedo} to redo)</span> : summary?.mastered ? <span className="lesson-complete-redo"> · mastered</span> : null}</h2>
    {lesson.goal && <p className="lesson-complete-recap"><Icon name="check" size={14} /> {lesson.goal.replace(/^After this lesson you can\s*/i, 'You can now ')}</p>}
    {workWhy && <p className="lesson-complete-why"><strong>Why this matters at work</strong>{workWhy}</p>}
    <p className="lesson-complete-stats">
      {visitXp > 0 && <span><strong>+{visitXp.toLocaleString()} XP</strong> earned in this lesson this visit</span>}
      {summary ? <>
        <span><strong>{summary.firstTry}</strong> first try</span>
        <span><strong>{summary.afterRetries}</strong> after retries</span>
        <span><strong>{summary.assisted}</strong> assisted</span>
      </> : <>
        <span><strong>{independent}</strong> of {core.length} core solved independently</span>
        <span><strong>{coreDone.length - independent}</strong> with assistance</span>
      </>}
    </p>
    {summary && summary.toRedo > 0 && <p className="small muted">The {summary.toRedo === 1 ? 'step you had help with comes' : `${summary.toRedo} steps you had help with come`} back tomorrow as a redo from a blank editor.</p>}
    {/* The moments the panel would toast (level up, daily goal, streak) are shown here, not swallowed by the card. */}
    {completedNow && (completedNow.leveledUp || completedNow.goalReached || completedNow.streak) && <ul className="lesson-complete-moments" aria-label="Also reached">
      {completedNow.leveledUp ? <li><Icon name="up" size={14} /> Level {completedNow.leveledUp} reached</li> : null}
      {completedNow.goalReached ? <li><Icon name="practice" size={14} /> Daily goal reached</li> : null}
      {completedNow.streak ? <li><Icon name="flame" size={14} /> {completedNow.streak}-day streak</li> : null}
    </ul>}
    {!!completedNow?.badges.length && <ul className="lesson-complete-badges" aria-label="Badges earned">
      {completedNow.badges.map((badge) => <li key={badge.id}><span aria-hidden="true">{badge.icon}</span> {badge.title}</li>)}
    </ul>}
    {completedNow && <form className="lesson-reflection" onSubmit={(e) => { e.preventDefault(); void saveReflection(); }}>
      <label htmlFor="lesson-reflection-text" className="small">One line: what will you remember from this lesson? <span className="muted">Saved to your notes.</span></label>
      <span className="lesson-reflection-row">
        <input id="lesson-reflection-text" className="text-input" maxLength={300} value={reflection} disabled={reflectionState === 'saved'}
          onChange={(e) => { setReflection(e.target.value); if (reflectionState === 'error') setReflectionState('idle'); }} />
        <button type="submit" className="btn secondary" aria-disabled={!reflection.trim() || reflectionState === 'saving' || reflectionState === 'saved' || undefined}>
          {reflectionState === 'saving' ? 'Saving…' : reflectionState === 'saved' ? 'Saved' : 'Save'}</button>
      </span>
      {reflectionState === 'error' && <span className="error small" role="alert">Could not save the note. Try again.</span>}
    </form>}
    {/* Revisiting a finished lesson: the action bar has Next, so the card below the panel is a summary only. */}
    {cardHasActions && <div className="lesson-complete-actions">
      {nextLessonLink('btn primary')}
      {optionalOpen.length > 0 && <button type="button" className="btn ghost" onClick={() => selectExercise(optionalOpen[0])}>Keep practising ({optionalOpen.length} extra)</button>}
    </div>}
  </div>;

  // Closed book (E-19): the last core step, still open, is tried without the lesson text beside it (desktop); the
  // pretest likewise comes before reading. The learner can bring the text back.
  const lastCore = core[core.length - 1];
  const capstoneClosed = !optionalLesson && core.length >= 3 && !!active && active === lastCore && isOpen(active) && !bookShown[active.id];
  const closedBook = pretestPending || capstoneClosed;
  const pretestItem = pretest ? exercises.find((e) => e.id === pretest.id) : undefined;
  const finishPretest = () => {
    markPretestSeen(`${courseId}/${moduleId}/${lessonId}`);
    setPretest((previous) => previous ? { ...previous, state: 'answered' } : previous);
    switchView('lesson');
  };
  const pageStyle = { '--lesson-left': `${split}fr`, '--lesson-right': `${100 - split}fr` } as CSSProperties;
  return <div className={`lesson-page${dragging ? ' dragging' : ''}`} ref={pageRef} style={pageStyle}
    data-view={exercises.length ? shownView : undefined} data-focus={focusOn ? 'on' : undefined} data-closed={closedBook ? 'on' : undefined}>
    {resumeError && <p className="error" role="alert">Your resume position could not be saved: {resumeError} <button className="btn secondary" onClick={() => setResumeRetry((n) => n + 1)}>Try again</button></p>}
    {exercises.length > 0 && <div className="lesson-view-switch" role="group" aria-label="Lesson view">
      <button type="button" className={`lesson-view-btn${shownView === 'lesson' ? ' active' : ''}`} aria-pressed={shownView === 'lesson'}
        aria-controls="lesson-content" onClick={() => switchView('lesson')}>Lesson</button>
      <button type="button" ref={exercisesButtonRef} className={`lesson-view-btn${shownView === 'exercises' ? ' active' : ''}`} aria-pressed={shownView === 'exercises'}
        aria-controls="lesson-exercises" aria-label={optionalLesson ? `Exercises, ${solvedAll.length} of ${exercises.length} solved` : `Exercises, ${coreSolved} of ${core.length} core steps solved`} onClick={() => switchView('exercises')}>
        Exercises <span className="lesson-view-count">· {countLabel}</span></button>
    </div>}
    <div className="lesson-layout" ref={layoutRef}>
      <div className="lesson-left" id="lesson-content">
        <p className="breadcrumb"><Link to="/courses">Path</Link> / <Link to={`/course/${courseId}`}>{data.courseTitle}</Link> / {data.moduleTitle}</p>
        <h1>{lesson.title}</h1>
        {lesson.goal && <p className="lesson-goal">{lesson.goal}</p>}
        {data.known && <p className="lesson-known small"><span className="lesson-known-tag">Tested out</span> A skill check showed you already know this. The exercises are here if you want them.</p>}
        {optionalLesson && exercises.length > 0 && <p className="lesson-optional small muted">Optional drills. This lesson does not count toward finishing the course.</p>}
        <div className="lesson-toolbar">
          <button className={`btn lesson-bookmark ${data.bookmarked ? 'bookmarked' : 'secondary'}`} aria-pressed={data.bookmarked} aria-disabled={bookmarkBusy || undefined} onClick={() => { if (!bookmarkBusy) void toggleBookmark(); }}>
            <Icon name="bookmark" size={16} /> {bookmarkBusy ? 'Saving…' : data.bookmarked ? 'Bookmarked' : 'Bookmark lesson'}
          </button>
          <Link className="small" to="/progress?tab=skills">Skill progress &amp; reviews</Link>
        </div>
        {bookmarkError && <p className="error" role="alert">Bookmark could not be saved: {bookmarkError}. Try the bookmark button again.</p>}
        {ideasCard}
        <HuntSpoilers.Provider value={huntSpoilers}>
          <Markdown source={lesson.explanation} className="lesson-md" />
          {lesson.deep && <DeepDive key={lesson.id} source={lesson.deep}
            spoilsAttempt={courseId === 'design-mock-loops' && exercises.some((e) => e.type === 'written' && /mock/.test(e.id) && e.status !== 'solved' && e.status !== 'revealed')} />}
        </HuntSpoilers.Provider>
        {exercises.length > 0 && (complete ? <>
          {/* Once the core set is done the next step is the next lesson; more practice is secondary. */}
          {nextLessonLink('btn primary lesson-to-exercises')}
          <button type="button" className="btn secondary lesson-to-exercises lesson-review-exercises" onClick={() => switchView('exercises', true)}>Review the exercises</button>
        </> : <button type="button" className="btn primary lesson-to-exercises" onClick={() => switchView('exercises', true)}>
          {optionalLesson ? `Open the drills (${exercises.length}) →` : coreSolved ? `Continue the exercises (${countLabel}) →` : `Start the exercises (${core.length}) →`}</button>)}
        {courseId && moduleId && lessonId && <LessonNotes key={`${courseId}/${moduleId}/${lessonId}`} courseId={courseId} moduleId={moduleId} lessonId={lessonId} />}
        <nav className="lesson-navigation" aria-label="Lesson navigation">
          {data.previousLesson ? <Link to={data.previousLesson.url} className="lesson-navigation-link"><span className="muted small">← Previous lesson</span><strong>{data.previousLesson.title}</strong>{data.previousLesson.courseId !== courseId && <span className="muted small">{data.previousLesson.courseTitle}</span>}</Link> : <span />}
          {data.nextLesson ? <Link to={data.nextLesson.url} className="lesson-navigation-link next"><span className="muted small">Next lesson →</span><strong>{data.nextLesson.title}</strong>{data.nextLesson.courseId !== courseId && <span className="muted small">{data.nextLesson.courseTitle}</span>}</Link> : <Link className="lesson-navigation-link next" to="/progress"><span className="muted small">End of curriculum</span><strong>See your progress →</strong></Link>}
        </nav>
      </div>
      <div className="lesson-split" role="separator" aria-orientation="vertical" tabIndex={0}
        aria-label="Resize the lesson and exercise columns" aria-valuemin={SPLIT_MIN} aria-valuemax={SPLIT_MAX} aria-valuenow={split}
        title="Drag to resize. Arrow keys adjust, Enter resets."
        onPointerDown={onSplitPointerDown} onPointerMove={onSplitPointerMove}
        onPointerUp={() => setDragging(false)} onPointerCancel={() => setDragging(false)}
        onDoubleClick={() => setSplit(SPLIT_DEFAULT)} onKeyDown={onSplitKeyDown} />
      <div className="lesson-right" id="lesson-exercises" ref={rightRef}>
        <div className="lesson-rail-head">
          <p className="muted small exercise-position" aria-live="polite">{position}{!optionalLesson && active ? ` · ${coreSolved} of ${core.length} core solved` : ''}</p>
          <button type="button" className={`lesson-tool lesson-focus-toggle${focusMode ? ' on' : ''}`} aria-pressed={focusMode} title={focusMode ? 'Leave focus mode: show the lesson text and the top bar (F)' : 'Focus mode: hide the lesson text and the top bar (F)'}
            onClick={() => setFocusMode((on) => !on)}>{focusMode ? 'Exit focus' : 'Focus'}</button>
          <button type="button" ref={shortcutsButtonRef} className="lesson-tool lesson-shortcuts-toggle" aria-expanded={shortcutsOpen} aria-controls="lesson-shortcuts"
            aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)" onClick={() => setShortcutsOpen((open) => !open)}>?</button>
          {shortcutsOpen && <div className="lesson-shortcuts" id="lesson-shortcuts" role="dialog" aria-label="Keyboard shortcuts">
            <div className="lesson-shortcuts-head"><strong>Keyboard shortcuts</strong>
              <button type="button" className="lesson-tool" aria-label="Close keyboard shortcuts" onClick={() => { setShortcutsOpen(false); shortcutsButtonRef.current?.focus(); }}>×</button></div>
            <dl>{SHORTCUTS.map(([keys, what]) => <div key={keys}><dt><kbd>{keys}</kbd></dt><dd>{what}</dd></div>)}</dl>
          </div>}
        </div>
        {pretestPending && pretestItem && <div className="lesson-pretest surface-card">
          <p className="lesson-pretest-head"><strong>Before you read: one question</strong> <span className="muted small">Optional. Guess if you need to: a wrong answer here is fine, it shows you what to look for in the lesson.</span></p>
          <ExercisePanel key={`pretest-${pretestItem.id}`} exercise={pretestItem} allowHelp={false} askConfidence={false}
            onSolved={(mastery, grade) => markSolved(pretestItem.id, mastery, grade)} onAttempted={() => markAttempted(pretestItem.id)}
            neutralTitle="Pretest" onNext={finishPretest} nextLabel="Now read the lesson →" />
          <p className="lesson-pretest-actions"><button type="button" className="btn ghost" onClick={finishPretest}>Go to the lesson →</button></p>
        </div>}
        {capstoneClosed && !pretestPending && <p className="lesson-closed-note small" role="note">
          <strong>Closed book:</strong> try the last core step from memory.{' '}
          <button type="button" className="link-button" onClick={() => active && setBookShown((shown) => ({ ...shown, [active.id]: true }))}>Show the lesson text</button>
        </p>}
        {exercises.length > 0 && !pretestPending && <div className="lesson-rail">
          <div className="exercise-tabs" role="tablist" aria-label="Choose an exercise">
            {group('core', core, 'Core')}
            {group('challenge', challenge, 'Challenge')}
            {showExtra && group('extra', extra, optionalLesson ? 'Drills' : 'Extra')}
          </div>
          {extra.length > 0 && !optionalLesson && <button type="button" className="rail-toggle" aria-expanded={showExtra}
            onClick={() => setExtraOpen(!showExtra)} disabled={showExtra && activeTier === 'extra'}
            title={showExtra && activeTier === 'extra' ? 'Open while an extra exercise is selected' : undefined}>
            {showExtra ? 'Hide extra practice' : `Extra practice (${extra.length})`}</button>}
        </div>}
        {unknownExercise && <p className="lesson-notice small" role="status">That exercise link does not match this lesson, so the next open step is shown instead.</p>}
        {completedNow && completeCard}
        {active && !pretestPending && <div ref={panelRef} tabIndex={-1} role="tabpanel" aria-labelledby={`ex-tab-${active.id}`} className="lesson-panel">
          {activeReview && <div className="review-banner" role="note"><strong>Review: {activeReview.skillTitle}.</strong> {reviewLink ? 'Answer it from memory, without hints, to clear it from your review queue.' : 'Solve this exercise without hints to clear it from your review queue.'}</div>}
          <ExercisePanel key={reviewLink && activeReview ? `${active.id}#review` : active.id} exercise={active} onSolved={(mastery, grade) => markSolved(active.id, mastery, grade)} {...reviewProps}
            onAttempted={() => markAttempted(active.id)} onNext={barNext?.action} nextLabel={barNext?.label} secondaryNext={barNext ? secondaryNext : undefined}
            neutralTitle={`${STEP[active.type].short} ${typeNumber.get(active.id) ?? ''}`.trim()} lessonMoments />
        </div>}
        {!completedNow && completeCard}
      </div>
    </div>
  </div>;
}
