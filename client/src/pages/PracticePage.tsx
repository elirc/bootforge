import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, dailyApi, errMsg, ideasApi, rememberRevisit, setGradeContext, setGradeOrigin, SET_KIND_LABEL, type CourseSummary, type DailySession, type GeneratedRunResult, type GeneratedSet, type GeneratedSetKind, type PracticeItemV15, type PublicExercise, type ReviewMode, type TodayV15 } from '../api';
import { ExercisePanel } from '../components/ExercisePanel';
import { prefersReducedMotion } from '../components/Settings';
import { Markdown } from '../md';
import { METHODS, TRACKS } from '../../../shared/tracks';
import { Icon, MethodIcon } from '../icons';
import { useTitle } from '../title';
import './practice.css';

/** k3: generated sets (k4) reached from the course page, /skills and Today: /practice?mode=<kind>&course=<id>[&module=<id>]. */
const RUN_MODES: readonly GeneratedSetKind[] = ['checkpoint', 'course-review', 'warmup'];
const isRunMode = (value: string | null): value is GeneratedSetKind => !!value && (RUN_MODES as readonly string[]).includes(value);
/** The Practice modes (E-14). `session` is Today's playlist and is reached from Today, not picked here. */
type Mode = 'daily' | 'drill' | 'check' | 'timed' | 'session' | GeneratedSetKind;
const MODES: { id: Exclude<Mode, 'session'>; label: string; help: string }[] = [
  { id: 'daily', label: 'Daily review', help: 'Due reviews, flashcards and redo items, most overdue first, plus a few solved exercises you have not touched in two weeks.' },
  { id: 'drill', label: 'Drill', help: 'Practise lessons you have studied, by method. Pick a course, a skill or one method; unsolved core steps stay in their lessons.' },
  { id: 'check', label: 'Placement check', help: 'About 15 minutes for the course you pick: quick questions for each module and a short coding task for every other one, no hints. Modules you pass can be marked as known. It stops early after two modules you have not learned yet; a long course continues in the next run.' },
  { id: 'timed', label: 'Timed round', help: 'Interview prep: a drill with a clock on each item (90 s for quick formats, 5 min for code). The summary shows your time per item.' },
];
/** Older links: due and refresh are part of Daily; "anything" and "new material" became Drill. */
const LEGACY: Record<string, Mode> = { due: 'daily', solved: 'daily', any: 'drill', unsolved: 'drill' };
const readMode = (value: string | null, timed: boolean): Mode => {
  const mode = value === 'session' || isRunMode(value) || MODES.some((m) => m.id === value) ? value as Mode : value && LEGACY[value] ? LEGACY[value] : 'daily';
  return timed && mode === 'drill' ? 'timed' : mode;
};
const COUNTS = [5, 10, 15, 25];
const ACRONYMS = new Set(['api', 'aria', 'crud', 'css', 'csv', 'dom', 'dto', 'fp', 'html', 'http', 'id', 'io', 'js', 'json', 'jwt', 'lru', 'slo', 'sql', 'sse', 'ts', 'ttl', 'ui', 'url']);
/** Timed mode: seconds per exercise by type. A visible countdown only; nothing is enforced. */
const TIME_LIMIT: Record<string, number> = { code: 300, written: 240, steps: 180, trace: 120, estimate: 120, review: 240, branch: 180 };
const DEFAULT_TIME_LIMIT = 90;
/** Placement check: stop after this many modules that were missed or skipped. */
const CHECK_STOP_AFTER = 2;
/** Practice → Daily review, started at once. */
const DAILY_REVIEW = '/practice?mode=daily&start=1';

type Outcome = 'passed' | 'skipped';
/** What the last request asked for, so an empty result explains itself even if the form changes afterwards. */
type Query = { mode: Mode; filtered: boolean };
/** k3: run items remember their set item mode (check, recode, self-check). */
type Item = PracticeItemV15 & { runMode?: 'check' | 'recode' | 'self-check' };
/** k3: a started generated-set run (POST /api/generated-runs) and, once finished, its server-side result. */
type RunInfo = {
  runId: number; kind: GeneratedSetKind; courseId: string; moduleId?: string; title: string;
  ids: string[]; result: GeneratedRunResult | null; finishing: boolean; error: string;
};
type Session = { items: Item[]; available: number; daily?: DailySession; run?: RunInfo };
type LessonRef = { courseId: string; moduleId: string; lessonId: string };

/**
 * k3: a generated set's items as playlist items. Exercise content comes from the lessons they live in (ids are
 * course/module/lesson/slug); items whose lesson or exercise is gone are dropped.
 */
async function runItems(set: GeneratedSet): Promise<Item[]> {
  const lessonOf = (id: string) => id.split('/').slice(0, 3);
  const keys = [...new Set(set.items.map((i) => lessonOf(i.exerciseId).join('/')))].filter((k) => k.split('/').length === 3);
  const loaded = new Map(await Promise.all(keys.map(async (key) => {
    const [c, m, l] = key.split('/');
    return [key, await api.lesson(c, m, l).catch(() => null)] as const;
  })));
  return set.items.flatMap((entry): Item[] => {
    const [c, m, l] = lessonOf(entry.exerciseId);
    const payload = loaded.get(`${c}/${m}/${l}`);
    const ex = payload?.lesson.exercises.find((e) => e.id === entry.exerciseId);
    if (!payload || !ex) return [];
    const recode = entry.mode === 'recode' && ex.type === 'code';
    return [{
      exercise: ex as unknown as Item['exercise'], url: `/lesson/${c}/${m}/${l}?exercise=${encodeURIComponent(ex.id)}`,
      courseTitle: payload.courseTitle, lessonTitle: payload.lesson.title, courseId: c, moduleId: m, lessonId: l,
      reason: 'review', reviewMode: recode ? 'recode' : 'check', ...(recode ? { recodeStarter: entry.starter ?? ex.starter ?? '' } : {}),
      ideaId: entry.ideaId, runMode: entry.mode,
    }];
  });
}
const runFromStart = (kind: GeneratedSetKind, courseId: string, moduleId: string | undefined, runId: number, set: GeneratedSet, items: Item[]): RunInfo =>
  ({ runId, kind, courseId, moduleId, title: set.title, ids: items.map((i) => i.exercise.id), result: null, finishing: false, error: '' });

const prettify = (part: string) => part.split(/[-_.]+/).filter(Boolean)
  .map((word) => ACRONYMS.has(word.toLowerCase()) ? word.toUpperCase() : word[0].toUpperCase() + word.slice(1)).join(' ');
const methodLabel = (type: string) => METHODS.find((m) => m.type === type)?.label ?? type;
const isBlank = (item: Item) => item.reviewMode === 'recode' || item.reviewMode === 'alternate';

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
  const [mode, setMode] = useState<Mode>(() => readMode(params.get('mode'), params.get('timed') === '1'));
  const [courseId, setCourseId] = useState(params.get('course') ?? '');
  const [skill, setSkill] = useState(params.get('skill') ?? '');
  const [lesson, setLesson] = useState(params.get('lesson') ?? '');
  // k3: ?module= (checkpoints) and ?ideas=<id,id> (a drill over key ideas, from /skills).
  const [moduleId] = useState(params.get('module') ?? '');
  const [ideaFilter, setIdeaFilter] = useState(params.get('ideas') ?? '');
  const [run, setRun] = useState<RunInfo | null>(null);
  // The run's set before it starts (the intro card), or why it cannot start.
  const [runPreview, setRunPreview] = useState<GeneratedSet | null>(null);
  const [runBlocked, setRunBlocked] = useState<{ title: string; reason: string } | null>(null);
  const [difficulty, setDifficulty] = useState('');
  const [type, setType] = useState(METHODS.some((m) => m.type === params.get('type')) ? params.get('type')! : '');
  const [count, setCount] = useState(10);
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [drillCounts, setDrillCounts] = useState<Record<string, number> | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [query, setQuery] = useState<Query | null>(null);
  const [index, setIndex] = useState(0);
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  // Passes that used hints or a reveal; a placement check only counts unassisted passes as "known".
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
  // Placement check: lessons marked known from this summary (kept for Undo), and an early stop.
  const [marked, setMarked] = useState<LessonRef[] | null>(null);
  const [markBusy, setMarkBusy] = useState(false);
  const [markError, setMarkError] = useState('');
  const [markNote, setMarkNote] = useState('');
  const [stoppedEarly, setStoppedEarly] = useState(false);
  // Summary extras: where to continue, and the session recap.
  const [continueTo, setContinueTo] = useState<TodayV15['next'] | null>(null);
  const [recap, setRecap] = useState('');
  const [recapBusy, setRecapBusy] = useState(false);
  const [recapError, setRecapError] = useState('');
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
  const sessionKind = query?.mode ?? mode;
  const runName = checkSession ? 'Placement check' : sessionKind === 'session' ? "Today's session" : sessionKind === 'timed' ? 'Timed round' : isRunMode(sessionKind) ? (run?.title ?? SET_KIND_LABEL[sessionKind]) : 'Practice';
  // k3: grade requests for the run item on screen carry origin run:<id> and context 'review' (until the run is scored).
  const runItemOnScreen = !!run && !run.result && active && !finished && run.ids.includes(session!.items[index].exercise.id);
  useEffect(() => { setGradeOrigin(runItemOnScreen && run ? `run:${run.runId}` : undefined); return () => setGradeOrigin(undefined); }, [runItemOnScreen, run?.runId]); // eslint-disable-line react-hooks/exhaustive-deps
  const finishRun = async (info: RunInfo) => {
    if (info.result || info.finishing) return;
    setRun((prev) => prev && prev.runId === info.runId ? { ...prev, finishing: true, error: '' } : prev);
    try {
      const result = await ideasApi.finishRun(info.runId);
      if (!alive.current) return;
      if (result) rememberRevisit(info.kind, info.courseId, info.moduleId, result.revisit, result.passed);
      setRun((prev) => prev && prev.runId === info.runId ? { ...prev, finishing: false, result, error: result ? '' : 'This run was not found on the server.' } : prev);
    } catch (e) {
      if (alive.current) setRun((prev) => prev && prev.runId === info.runId ? { ...prev, finishing: false, error: errMsg(e) } : prev);
    }
  };
  // The run is scored when the playlist ends (or, in Today's session, when the learner moves on from its last item).
  useEffect(() => { if (finished && run && !run.result && !run.finishing && !run.error) void finishRun(run); }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps
  // The intro card of a /practice?mode=<kind> link: the set as it stands, or why it is not available.
  const runIntro = isRunMode(mode) && !active;
  useEffect(() => {
    if (!runIntro || !isRunMode(mode) || autoStart.current) return;
    let cancelled = false;
    if (!courseId || (mode === 'checkpoint' && !moduleId)) { setRunBlocked({ title: SET_KIND_LABEL[mode], reason: mode === 'checkpoint' ? 'This link needs a course and a module.' : 'This link needs a course.' }); return; }
    ideasApi.set(mode, courseId, moduleId || undefined).then((set) => {
      if (cancelled) return;
      if (!set) setRunBlocked({ title: SET_KIND_LABEL[mode], reason: 'This course or module was not found, or it has no key ideas yet.' });
      else if (!set.available && !set.openRunId) setRunBlocked({ title: set.title, reason: set.reason ?? 'This set is not available yet.' });
      else { setRunBlocked(null); setRunPreview(set); }
    }, (e) => { if (!cancelled) setError(errMsg(e)); });
    return () => { cancelled = true; };
  }, [runIntro, mode, courseId, moduleId]); // eslint-disable-line react-hooks/exhaustive-deps
  useTitle(view === 'form' ? 'Practice' : view === 'summary' ? `${runName} complete · Practice` : `${checkSession ? 'Question' : 'Exercise'} ${index + 1} of ${session!.items.length} · ${runName}`);
  // Grade requests made during a placement check carry context 'check', so failed probes schedule no reviews.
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
      // Links from Today, Skills and the course page use ?start=1 to begin a drill immediately.
      if (autoStart.current) {
        autoStart.current = false;
        // An unknown course already dropped start=1 above and does not auto-start. Otherwise drop start=1
        // now (the request below takes a moment, so this replace settles before the session entry is pushed).
        if (!unknown) { setParams(baseSearch(), { replace: true }); void start(); }
      }
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Drill chips count only what a drill can serve: lessons the learner studied (optionally one course).
  const drillish = mode === 'drill' || mode === 'timed';
  useEffect(() => {
    if (!drillish) return;
    let cancelled = false;
    dailyApi.drillCounts(courseId || undefined).then((value) => { if (!cancelled) setDrillCounts(value); }, () => { if (!cancelled) setDrillCounts(null); });
    return () => { cancelled = true; };
  }, [drillish, courseId]);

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
  useEffect(() => {
    if (!finished) return;
    setEndedAt(Date.now());
    // Reviews and the session end on the way back to the lesson (E-12): fetch what Continue points at.
    if (!checkSession) dailyApi.today().then((value) => { if (alive.current) setContinueTo(value.next); }, () => { /* The link is optional. */ });
  }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps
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

  const fetchSet = async (): Promise<Session> => {
    if (mode === 'session') {
      const daily = await dailyApi.session();
      // k3: today's one generated set (k4) plays after the due items and before the lesson steps.
      const slot = daily.generated;
      if (slot) {
        const started = await ideasApi.startRun({ kind: slot.kind, courseId: slot.courseId, ...(slot.moduleId ? { moduleId: slot.moduleId } : {}) }).catch(() => null);
        const extra = started?.ok ? await runItems(started.set).catch(() => [] as Item[]) : [];
        if (started?.ok && extra.length) {
          const ids = new Set(extra.map((i) => i.exercise.id));
          const rest: Item[] = daily.items.filter((i) => !ids.has(i.exercise.id));
          const at = rest.findIndex((i) => i.reason === 'lesson');
          const items = at < 0 ? [...rest, ...extra] : [...rest.slice(0, at), ...extra, ...rest.slice(at)];
          return { items, available: items.length, daily, run: runFromStart(slot.kind, slot.courseId, slot.moduleId, started.runId, started.set, extra) };
        }
      }
      return { items: daily.items, available: daily.items.length, daily };
    }
    if (isRunMode(mode)) {
      if (!courseId || (mode === 'checkpoint' && !moduleId)) throw new Error(mode === 'checkpoint' ? 'Choose a course and a module for the checkpoint.' : 'Choose a course.');
      const started = await ideasApi.startRun({ kind: mode, courseId, ...(mode === 'checkpoint' ? { moduleId } : {}) });
      if (!started) throw new Error('This course or module was not found, or it has no key ideas yet.');
      if (!started.ok) { setRunBlocked({ title: started.set?.title ?? SET_KIND_LABEL[mode], reason: started.reason }); return { items: [], available: 0 }; }
      const items = await runItems(started.set);
      if (!items.length) throw new Error('The exercises of this set could not be loaded. Try again after a reload.');
      return { items, available: items.length, run: runFromStart(mode, courseId, mode === 'checkpoint' ? moduleId : undefined, started.runId, started.set, items) };
    }
    if ((mode === 'drill' || mode === 'timed') && ideaFilter) {
      return ideasApi.drill(ideaFilter.split(',').filter(Boolean), { type, difficulty, count: mode === 'timed' ? Math.min(count, 10) : count });
    }
    if (mode === 'drill' || mode === 'timed') return dailyApi.drill({ courseId, difficulty, type, skill, lesson, count: mode === 'timed' ? Math.min(count, 10) : count });
    return dailyApi.practice({ mode, courseId, difficulty, type, skill, count });
  };

  const start = async () => {
    setError('');
    setNotice('');
    if (mode === 'check' && !courseId) { setError('Choose a course for the placement check.'); return; }
    setLoading(true);
    try {
      const set = await fetchSet();
      if (!alive.current) return;
      timeById.current = {};
      entered.current = null;
      setSession(set);
      setRun(set.run ?? null);
      setQuery({ mode, filtered: !!(courseId || difficulty || type || skill || lesson || ideaFilter) });
      setIndex(0);
      setOutcomes({});
      setAssisted({});
      setFailed({});
      setXpById({});
      setCleared({});
      setMarked(null); setMarkNote(''); setMarkError(''); setStoppedEarly(false);
      setContinueTo(null); setRecap(''); setRecapError('');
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
    const daily = session!.daily;
    const isSession = !!daily;
    const isTimed = query?.mode === 'timed';
    const last = index === items.length - 1;
    const lessonSkill = item.skillTitle === `${item.courseTitle}: ${item.lessonTitle}`;
    const passed = items.filter((entry) => outcomes[entry.exercise.id] === 'passed').length;
    // Unanswered items count as skipped, so finishing early never reports "not passed" for unseen work.
    const notPassed = items.filter((entry) => outcomes[entry.exercise.id] !== 'passed' && failed[entry.exercise.id]).length;
    const skipped = items.length - passed - notPassed;
    const xpKnown = Object.keys(xpById).length > 0 || passed === 0;
    const xpTotal = Object.values(xpById).reduce((sum, n) => sum + n, 0);
    const clearedCount = Object.keys(cleared).length;
    // k3: the generated-set run inside this playlist (all of it for /practice?mode=<kind>, a block in Today's session).
    const runIds = new Set(run?.ids ?? []);
    const inRun = (entry: Item) => runIds.has(entry.exercise.id);
    const runOnly = !!run && items.every(inRun);
    const closedBookRun = !!run && run.kind !== 'warmup';
    const itemInRun = inRun(item);
    const lastRunIndex = run ? items.reduce((last, entry, i) => (inRun(entry) ? i : last), -1) : -1;
    const runPassed = items.filter((entry) => inRun(entry) && outcomes[entry.exercise.id] === 'passed').length;
    const runCount = items.filter(inRun).length;
    const hadReviews = items.some((entry) => !inRun(entry) && (entry.reason === 'review' || entry.reason === 'card' || entry.reason === 'redo' || entry.reason === 'recode'));
    const isCheck = items.length > 0 && items.every((entry) => entry.reason === 'check');
    const recordPass = (id: string, mastery?: string, result?: unknown) => {
      setOutcomes((o) => ({ ...o, [id]: 'passed' }));
      if (mastery === 'assisted') setAssisted((m) => ({ ...m, [id]: true }));
      const info = gradeInfo(result);
      if (!info) return;
      setXpById((m) => ({ ...m, [id]: (m[id] ?? 0) + info.xp }));
      if (info.cleared) setCleared((m) => ({ ...m, [id]: true }));
    };

    // Placement check: group the probes by unit (a module, or up to three lessons of a long one). A unit is
    // known only if every probe passed without help; `known` means eligible until the learner presses the button.
    type Unit = { key: string; title: string; lessons: (LessonRef & { title: string })[]; url: string; probes: Item[]; known: boolean; passedCount: number; skippedCount: number; state: 'passed' | 'missed' | 'skipped' };
    const units: Unit[] = [];
    if (isCheck) {
      for (const entry of items) {
        const key = entry.unit?.key ?? `${entry.courseId}/${entry.moduleId}/${entry.lessonId}`;
        let unit = units.find((u) => u.key === key);
        if (!unit) {
          const lessons = entry.unit?.lessons ?? [{ courseId: entry.courseId, moduleId: entry.moduleId, lessonId: entry.lessonId, title: entry.lessonTitle }];
          const first = lessons[0];
          unit = { key, title: entry.unit?.title ?? entry.lessonTitle, lessons, url: `/lesson/${encodeURIComponent(first.courseId)}/${encodeURIComponent(first.moduleId)}/${encodeURIComponent(first.lessonId)}`, probes: [], known: false, passedCount: 0, skippedCount: 0, state: 'skipped' };
          units.push(unit);
        }
        unit.probes.push(entry);
      }
      for (const unit of units) {
        unit.passedCount = unit.probes.filter((p) => outcomes[p.exercise.id] === 'passed').length;
        unit.known = unit.probes.every((p) => outcomes[p.exercise.id] === 'passed' && !assisted[p.exercise.id]);
        // Skipped = left unanswered without a failed attempt; a probe that was failed and then skipped is a miss.
        const missedCount = unit.probes.filter((p) => outcomes[p.exercise.id] !== 'passed' && failed[p.exercise.id]).length;
        unit.skippedCount = unit.probes.length - unit.passedCount - missedCount;
        unit.state = unit.known ? 'passed' : unit.passedCount === 0 && missedCount === 0 ? 'skipped' : 'missed';
      }
    }
    const knownUnits = units.filter((u) => u.known);
    const firstMissed = units.find((u) => u.state === 'missed');
    const firstSkipped = units.find((u) => u.state === 'skipped');
    const markedKeys = new Set((marked ?? []).map((ref) => `${ref.courseId}/${ref.moduleId}/${ref.lessonId}`));
    const passedLabel = (n: number) => (n === 1 ? 'passed the question' : n === 2 ? 'passed both questions' : `passed all ${n} questions`);
    const canMark = knownUnits.length > 0 && !marked;
    const moreUnits = isCheck ? Math.max(0, session!.available - units.length) : 0;
    const knownLessonRefs = knownUnits.flatMap((u) => u.lessons.map(({ courseId: c, moduleId: m, lessonId: l }) => ({ courseId: c, moduleId: m, lessonId: l })));

    /** A placement-check unit that was failed or skipped, counting the current item's outcome. */
    const unitFailed = (key: string, extra: Record<string, Outcome> = {}) => {
      const probes = items.filter((p) => (p.unit?.key ?? p.lessonId) === key);
      const all = { ...outcomes, ...extra };
      return probes.some((p) => failed[p.exercise.id] && all[p.exercise.id] !== 'passed') || probes.some((p) => all[p.exercise.id] === 'skipped');
    };
    const advance = (extra: Record<string, Outcome> = {}) => {
      if (isCheck) {
        // Stop early after two modules the learner has not learned yet (missed or skipped), once the current
        // unit's probes are done: the rest of the run would only confirm it.
        const key = item.unit?.key ?? item.lessonId;
        const nextItem = items[index + 1];
        const unitDone = !nextItem || (nextItem.unit?.key ?? nextItem.lessonId) !== key;
        const failedUnits = [...new Set(items.slice(0, index + 1).map((p) => p.unit?.key ?? p.lessonId))].filter((k) => unitFailed(k, extra)).length;
        if (unitDone && nextItem && failedUnits >= CHECK_STOP_AFTER) { setStoppedEarly(true); setIndex(items.length); return; }
      }
      // k3: moving on from the run's last item scores it (the end of the playlist does too).
      if (run && index === lastRunIndex && index < items.length - 1) void finishRun(run);
      setIndex((i) => i + 1);
    };

    const markKnown = async () => {
      if (markBusy || !knownLessonRefs.length) return;
      setMarkBusy(true); setMarkError(''); setMarkNote('');
      try {
        await api.lessonStatus(knownLessonRefs, true);
        setMarked(knownLessonRefs);
        setMarkNote(`Marked ${knownLessonRefs.length} ${knownLessonRefs.length === 1 ? 'lesson' : 'lessons'} as known. The path skips ${knownLessonRefs.length === 1 ? 'it' : 'them'} and shows "Tested out".`);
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
    const finishDay = async (then?: string) => {
      if (recapBusy) return;
      setRecapBusy(true); setRecapError('');
      const target = daily?.lesson;
      try {
        await dailyApi.finishSession(target && recap.trim() ? { text: recap, courseId: target.courseId, moduleId: target.moduleId, lessonId: target.lessonId } : {});
        // The daily review starts on page load (?start=1), so it needs a fresh load of this page.
        if (then) { window.location.assign(then); return; }
        navigate('/');
      } catch (e) { setRecapError(errMsg(e)); setRecapBusy(false); }
    };

    // Session summary: time, missed items, and the slowest passes (timed rounds list every item).
    const elapsed = endedAt && startedAt ? endedAt - startedAt : 0;
    const missed = items.filter((entry) => outcomes[entry.exercise.id] !== 'passed');
    const slowest = items.filter((entry) => outcomes[entry.exercise.id] === 'passed' && (timeById.current[entry.exercise.id] ?? 0) >= 20000)
      .sort((a, b) => (timeById.current[b.exercise.id] ?? 0) - (timeById.current[a.exercise.id] ?? 0)).slice(0, 3);
    const outcomeIcon = (id: string) => outcomes[id] === 'passed' ? <Icon name="check" size={16} /> : outcomes[id] === 'skipped' ? '–' : null;
    const lessonSteps = items.filter((entry) => entry.reason === 'lesson');
    const stepsDone = lessonSteps.filter((entry) => outcomes[entry.exercise.id] === 'passed').length;
    const continueLink = continueTo && <Link className={`btn ${isSession ? 'secondary' : 'primary'} inline-button`} to={continueTo.exerciseId && !continueTo.url.includes('?') ? `${continueTo.url}?exercise=${encodeURIComponent(continueTo.exerciseId)}` : continueTo.url}>Continue: {continueTo.title} →</Link>;
    // The lesson text rides along with the lesson steps: open on the first step of a lesson not started yet.
    const showLessonText = isSession && item.reason === 'lesson' && !!daily?.lesson;
    const bannerFor = (entry: Item) => {
      if (run && inRun(entry)) {
        const n = items.filter(inRun).indexOf(entry) + 1;
        if (run.result) return <><strong>{run.title}: scored.</strong> Answers now count as ordinary practice.</>;
        if (run.kind === 'warmup') return <><strong>{run.title} · {n} of {runCount}.</strong> Retrieve what you learned earlier before the new course builds on it. A wrong answer here schedules nothing.</>;
        return <><strong>{run.title} · {n} of {runCount} · closed book.</strong> No hints or solutions: an assisted pass does not count. 80% passes; a missed idea comes back tomorrow.</>;
      }
      if (entry.reason === 'check') return <><strong>Placement check.</strong> No hints or reveals, so the result shows what you already know. Skip anything you have not learned yet.</>;
      if (entry.reason === 'refresh') return <><strong>Refresh.</strong> You solved this a while ago; retrieving it again keeps it fresh.</>;
      if (entry.reason === 'lesson') return <><strong>Today's lesson: step {entry.step} of {entry.stepOf}.</strong> {entry.lessonTitle}</>;
      if (entry.reason === 'card') return <><strong>Flashcard.</strong> Recall the answer before you flip it, then rate how well you knew it.</>;
      if (entry.reason === 'redo') return isBlank(entry) ? null : <><strong>Redo.</strong> {entry.reviewReason ?? 'Practise this once more without help.'}</>;
      if ((entry.reason === 'review' || entry.reason === 'recode') && !isBlank(entry)) return <><strong>Review{entry.skillTitle && !lessonSkill ? `: ${entry.skillTitle}` : ''}.</strong> {entry.reviewReason ?? 'Solve this without hints to clear it.'}</>;
      return null;
    };
    const banner = bannerFor(item);
    // k3: the run's score, pass or fail, and its ideas to revisit (owner lesson links).
    const runCopy = (kind: GeneratedSetKind, passedRun: boolean) => kind === 'warmup'
      ? (passedRun ? 'You still have these, so the new course can build on them.' : 'Warm-ups schedule nothing. Skim the lessons below before you start: the new course builds on them.')
      : kind === 'checkpoint'
        ? (passedRun ? "The module's ideas are credited. The checkpoint stays open if you want to retake it." : 'Each missed idea is due tomorrow in your reviews. Retake the checkpoint whenever you like; Today offers it again in 3 days.')
        : (passedRun ? 'Course review passed: it counts toward the skill milestone of this course.' : 'Each missed idea is due tomorrow in your reviews. You can retake the course review in 7 days.');
    const runResult = run && <section className={`run-result${run.result ? (run.result.passed ? ' is-passed' : ' is-failed') : ''}`} aria-labelledby="run-result-title">
      {!runOnly && <h2 id="run-result-title">{run.title}</h2>}
      {run.finishing && <p className="muted" role="status">Scoring your answers…</p>}
      {run.error && <p className="error" role="alert">Could not score it: {run.error} <button type="button" className="btn secondary" onClick={() => void finishRun(run)}>Try again</button></p>}
      {!run.result && !run.finishing && !run.error && <p className="muted small">{runPassed} of {runCount} passed so far. It is scored when you move on from its last item.</p>}
      {run.result && <>
        <p className="run-score"><strong>{run.result.score} of {run.result.total}</strong> · <span className="run-verdict">{run.result.passed ? 'Passed' : 'Not passed'}</span> <span className="muted small">(80% passes{closedBookRun ? ', unassisted only' : ''})</span></p>
        <p className="small">{runCopy(run.kind, run.result.passed)}</p>
        {run.result.revisit.length > 0 && <>
          <h3 className="run-revisit-title">{run.result.revisit.length === 1 ? 'An idea to revisit' : `${run.result.revisit.length} ideas to revisit`}</h3>
          <ul className="run-revisit">{run.result.revisit.map((r) => <li key={r.ideaId}><Link to={r.ownerUrl}>{r.idea}</Link></li>)}</ul>
        </>}
      </>}
    </section>;
    const selfCheck = itemInRun && item.runMode === 'self-check' && !run?.result;

    return <div className="practice-session">
      <p className="breadcrumb"><button className="link-button" onClick={leaveSession}>Practice</button> / {runName}</p>
      <ol className="practice-progress" aria-label="Session progress" ref={progressRef}>
        {items.map((entry, i) => <li key={entry.exercise.id}><button type="button"
          className={`ex-tab${i === index ? ' active' : ''}${outcomes[entry.exercise.id] === 'passed' ? ' solved' : ''}${outcomes[entry.exercise.id] === 'skipped' ? ' skipped' : ''}${entry.reason === 'lesson' ? ' is-lesson' : ''}`}
          onClick={() => setIndex(i)} aria-current={i === index ? 'step' : undefined}
          aria-label={`${entry.reason === 'lesson' ? 'Lesson step' : 'Exercise'} ${i + 1}: ${entry.exercise.status === 'solved' || outcomes[entry.exercise.id] === 'passed' ? entry.exercise.title : methodLabel(entry.exercise.type)}${outcomes[entry.exercise.id] === 'passed' ? ', passed' : failed[entry.exercise.id] ? ', not passed' : outcomes[entry.exercise.id] ? ', skipped' : ''}`}>
          {outcomeIcon(entry.exercise.id) ?? i + 1}
        </button></li>)}
      </ol>
      {finished ? <div className="surface-card practice-summary">
        <h1 ref={summaryHeadingRef} tabIndex={-1} id={runOnly ? 'run-result-title' : undefined}>{runOnly ? `${run!.title}: result` : isCheck ? (stoppedEarly ? 'Placement check: stopped early' : 'Placement check complete') : isSession ? 'Session recap' : isTimed ? 'Timed round complete' : 'Session complete'}</h1>
        {runOnly && runResult}
        {!runOnly && <p className="practice-summary-counts">Passed <strong>{passed}</strong> · not passed <strong>{notPassed}</strong> · skipped <strong>{skipped}</strong> <span className="muted">of {items.length} {items.length === 1 ? 'exercise' : 'exercises'}</span></p>}
        <p className="practice-summary-earned">
          {elapsed > 0 && <><Icon name="clock" size={16} /> <strong>{formatDuration(elapsed)}</strong> spent</>}
          {elapsed > 0 && (xpKnown || clearedCount > 0) && ' · '}
          {xpKnown && <><strong>{xpTotal.toLocaleString()} XP</strong> earned</>}
          {xpKnown && (hadReviews || clearedCount > 0) && ' · '}
          {(hadReviews || clearedCount > 0) && <><strong>{clearedCount}</strong> {clearedCount === 1 ? 'review' : 'reviews'} cleared</>}
        </p>
        {isCheck ? <div className="check-result">
          {stoppedEarly && <p className="small">Two modules in a row need study first, so the check stopped there. The rest would only confirm it.</p>}
          <p>{firstMissed
            ? <>Start with <Link to={firstMissed.url}><strong>{firstMissed.title}</strong></Link>, the first module where a question was missed{knownUnits.length ? '. Modules you passed in full can be marked as known' : ''}.</>
            : firstSkipped
              ? <>No question was missed. Start with <Link to={firstSkipped.url}><strong>{firstSkipped.title}</strong></Link>, the first module you skipped{knownUnits.length ? '. Modules you passed in full can be marked as known' : ''}.</>
              : <>You passed every question in <strong>{items[0].courseTitle}</strong>{moreUnits ? ' so far' : ''}.</>}</p>
          <ol className="check-lessons">
            {units.map((unit) => <li key={unit.key} className={unit.state === 'passed' ? 'known' : unit.state === 'skipped' ? 'skipped' : 'gap'}>
              <span className="check-mark" aria-hidden="true">{unit.state === 'passed' ? <Icon name="check" size={16} /> : unit.state === 'skipped' ? '–' : <Icon name="arrow" size={16} />}</span>
              <span className="check-lesson-text">
                <Link to={unit.url}>{unit.title}</Link>{' '}
                <span className="muted small">{unit.lessons.every((l) => markedKeys.has(`${l.courseId}/${l.moduleId}/${l.lessonId}`)) ? 'marked as known'
                  : unit.state === 'passed' ? passedLabel(unit.probes.length)
                  : unit.state === 'skipped' ? 'skipped'
                  : `study it · passed ${unit.passedCount} of ${unit.probes.length}${unit.probes.some((p) => assisted[p.exercise.id]) ? ', with help' : ''}${unit.skippedCount ? `, skipped ${unit.skippedCount}` : ''}`}
                  {unit.lessons.length > 1 && <> · {unit.lessons.length} lessons</>}</span>
              </span>
            </li>)}
          </ol>
          <div className="check-mark-row">
            {canMark && <button ref={markRef} type="button" className="btn primary" aria-disabled={markBusy || undefined} onClick={() => void markKnown()}>
              {markBusy ? 'Saving…' : `Mark the ${knownLessonRefs.length} ${knownLessonRefs.length === 1 ? 'lesson' : 'lessons'} you passed as known`}</button>}
            {marked && <button ref={undoRef} type="button" className="btn secondary" aria-disabled={markBusy || undefined} onClick={() => void undoMark()}><Icon name="undo" size={16} /> {markBusy ? 'Undoing…' : 'Undo'}</button>}
            <span className="small" role="status">{markNote}</span>
          </div>
          {markError && <p className="error" role="alert">Could not update those lessons: {markError}</p>}
          {moreUnits > 0 && !stoppedEarly && <p className="muted small">This run covered {units.length} of the {session!.available} modules left in this course (about 15 minutes per run). Run the check again to continue: lessons marked as known or already finished are skipped.</p>}
        </div> : isSession ? <div className="session-recap">
          <h2>What you did</h2>
          <ul className="session-recap-list">
            {hadReviews && <li>{passed - stepsDone - runPassed} of {items.length - lessonSteps.length - runCount} reviews and redos passed{clearedCount ? `, ${clearedCount} cleared from the queue` : ''}</li>}
            {run && <li>{run.title}: {run.result ? `${run.result.score} of ${run.result.total}, ${run.result.passed ? 'passed' : 'not passed'}` : run.finishing ? 'scoring…' : `${runPassed} of ${runCount} passed`}</li>}
            {daily?.lesson && <li>{daily.lesson.title}: {stepsDone} of {lessonSteps.length} {lessonSteps.length === 1 ? 'step' : 'steps'} today{stepsDone === lessonSteps.length && daily.lesson.to === daily.lesson.total ? ' — lesson finished' : ''}</li>}
          </ul>
          {daily?.recapPrompt && daily.lesson && <div className="session-recap-explain">
            <label htmlFor="recap-text"><strong>{daily.recapPrompt}</strong> <span className="muted small">Saved to your notes for this lesson.</span></label>
            <textarea id="recap-text" className="text-input" rows={2} maxLength={600} value={recap} onChange={(e) => setRecap(e.target.value)} />
          </div>}
          {runResult}
          {daily?.tomorrow && <p className="session-tomorrow">Tomorrow you start with <strong>{daily.tomorrow}</strong>.</p>}
          {(daily?.moreDue ?? 0) > 0 && <p className="small session-more-due">{daily!.moreDue.toLocaleString()} more due (optional): <button type="button" className="link-button" aria-disabled={recapBusy || undefined} onClick={() => void finishDay(DAILY_REVIEW)}>Practice → Daily review</button> <span className="muted">(saves the recap first)</span></p>}
          {recapError && <p className="error" role="alert">Could not save: {recapError}</p>}
        </div> : runOnly ? null : <>
          {isTimed && <div className="summary-list timed-round">
            <h2>Round times</h2>
            <ol>{items.map((entry) => <li key={entry.exercise.id}>
              <MethodIcon type={entry.exercise.type} size={16} />
              <span><Link to={entry.url}>{outcomes[entry.exercise.id] === 'passed' ? entry.exercise.title : methodLabel(entry.exercise.type)}</Link>{' '}
                <span className="muted small">{formatDuration(timeById.current[entry.exercise.id] ?? 0)} of {clock(TIME_LIMIT[entry.exercise.type] ?? DEFAULT_TIME_LIMIT)}{(timeById.current[entry.exercise.id] ?? 0) > (TIME_LIMIT[entry.exercise.type] ?? DEFAULT_TIME_LIMIT) * 1000 ? ' · over time' : ''} · {outcomes[entry.exercise.id] === 'passed' ? 'passed' : failed[entry.exercise.id] ? 'not passed' : 'skipped'}</span></span>
            </li>)}</ol>
            {passed > 0 && <p className="muted small">Average per passed item: {formatDuration(items.filter((e) => outcomes[e.exercise.id] === 'passed').reduce((s, e) => s + (timeById.current[e.exercise.id] ?? 0), 0) / passed)}.</p>}
          </div>}
          {missed.length > 0 && !isTimed && <div className="summary-list">
            <h2>Missed or skipped</h2>
            <ul>{missed.map((entry) => <li key={entry.exercise.id}>
              <MethodIcon type={entry.exercise.type} size={16} />
              <span><Link to={entry.url}>{methodLabel(entry.exercise.type)} in {entry.lessonTitle}</Link> <span className="muted small">{entry.courseTitle}{outcomes[entry.exercise.id] !== 'passed' && !failed[entry.exercise.id] ? ' · skipped' : ''}</span></span>
            </li>)}</ul>
          </div>}
          {slowest.length > 0 && !isTimed && <div className="summary-list">
            <h2>Slowest passes</h2>
            <ul>{slowest.map((entry) => <li key={entry.exercise.id}>
              <MethodIcon type={entry.exercise.type} size={16} />
              <span><Link to={entry.url}>{entry.exercise.title}</Link> <span className="muted small">{formatDuration(timeById.current[entry.exercise.id] ?? 0)} · {entry.lessonTitle}</span></span>
            </li>)}</ul>
          </div>}
        </>}
        {!runOnly && <p className="muted small">{isCheck ? 'Missed check questions are not added to your review queue; passed ones are, so they stay fresh.' : 'Failed or assisted work is scheduled for review automatically.'} See <Link to="/progress?tab=reviews">your review queue</Link>.</p>}
        <div className="review-actions">
          {runOnly ? <>
            <Link className="btn primary inline-button" to={`/course/${encodeURIComponent(run!.courseId)}`}>{run!.kind === 'warmup' ? 'Go to' : 'Back to'} {courses.find((c) => c.id === run!.courseId)?.title ?? 'the course'}</Link>
            <Link className="btn secondary inline-button" to="/skills">Key skills</Link>
          </> : isSession ? <>
            <button type="button" className="btn primary" aria-disabled={recapBusy || undefined} onClick={() => void finishDay()}>{recapBusy ? 'Saving…' : 'Finish for today'}</button>
            {continueLink}
          </> : <>
            {/* One primary action: marking the passed lessons while that is still open, else Continue the lesson, else the next run. */}
            {!isCheck && continueLink}
            <button className={`btn ${(isCheck && canMark) || (!isCheck && continueTo) ? 'secondary' : 'primary'}`} onClick={() => { if (!loading) void start(); }} aria-disabled={loading || undefined}>{loading ? 'Loading…' : isCheck ? (moreUnits > 0 ? 'Continue the check' : 'Retake the check') : 'Another round, same filters'}</button>
            <button className="btn secondary" onClick={leaveSession}>Change filters</button>
          </>}
          <Link className="btn ghost inline-button" to={isSession ? '/' : '/progress'}>{isSession ? 'Back to Today' : 'View progress'}</Link>
        </div>
        {error && <p className="error" role="alert">Could not build a practice set: {error}</p>}
      </div> : <>
        <div className="practice-context">
          <span className="muted small practice-context-text">{index + 1} of {items.length} · {item.courseTitle} · {item.lessonTitle}</span>
          {isTimed && <Countdown key={item.exercise.id} seconds={TIME_LIMIT[item.exercise.type] ?? DEFAULT_TIME_LIMIT} />}
          {/* Closed book: no lesson link while re-coding from memory or taking the placement check. */}
          {!isBlank(item) && item.reason !== 'check' && !(itemInRun && closedBookRun && !run?.result) && <Link className="small practice-context-link" to={item.url} target="_blank" rel="noopener">Open lesson ↗</Link>}
        </div>
        {banner && <div className={`review-banner${item.reason === 'review' || item.reason === 'redo' ? '' : ' refresh'}`} role="note">{banner}</div>}
        {run?.result && !itemInRun && index === lastRunIndex + 1 && <p className="small run-inline-result" role="status">
          {run.title}: <strong>{run.result.score} of {run.result.total}</strong>, {run.result.passed ? 'passed' : 'not passed'}{run.result.revisit.length ? ` · ${run.result.revisit.length} to revisit (listed in the recap)` : ''}.</p>}
        {selfCheck && <div className="run-self-check surface-card" role="note">
          <p><strong>Self-check: explain it in your own words.</strong> Then tick the rubric points your answer covers and submit: that is your <em>Good</em>, and the example answer appears. Cannot explain it yet? Choose <em>Again</em>.</p>
          <button type="button" className="btn ghost" onClick={() => { setFailed((m) => ({ ...m, [item.exercise.id]: true })); advance(); }}>Again: I could not explain it</button>
        </div>}
        {showLessonText && daily?.lesson && <details key={`text-${item.exercise.id}`} className="session-lesson-text surface-card" open={item === lessonSteps[0] && !daily.lesson.started}>
          <summary><strong>Read first: {daily.lesson.title}</strong> <span className="muted small">{daily.lesson.readingMinutes ? `about ${Math.max(1, Math.round(daily.lesson.readingMinutes))} min` : ''}</span></summary>
          {daily.lesson.goal && <p className="lesson-goal small">{daily.lesson.goal}</p>}
          <Markdown source={daily.lesson.explanation} className="lesson-md" />
        </details>}
        <div ref={panelRef} tabIndex={-1} className="practice-panel" role="group" aria-label={`Exercise ${index + 1} of ${items.length}`}>
          <ExercisePanel key={item.exercise.id} exercise={item.exercise as unknown as PublicExercise}
            onSolved={(mastery?: string, result?: unknown) => recordPass(item.exercise.id, mastery, result)}
            onAttempted={() => setFailed((m) => ({ ...m, [item.exercise.id]: true }))}
            resolving neutralTitle={item.reason === 'lesson' ? `Step ${item.step}` : `${methodLabel(item.exercise.type)} ${index + 1}`}
            allowHelp={!isCheck && !(itemInRun && closedBookRun && !run?.result)}
            {...(item.reviewMode ? { reviewMode: item.reviewMode as ReviewMode } : {})}
            {...(item.recodeStarter !== undefined ? { recodeStarter: item.recodeStarter } : {})}
            onNext={() => advance()} nextLabel={last ? (isSession ? 'Go to the recap →' : runOnly ? 'See the result →' : 'Finish session →') : undefined} />
        </div>
        <div className="practice-nav">
          <button className="btn ghost" disabled={index === 0} onClick={() => setIndex((i) => i - 1)}>← Previous</button>
          <span className="spacer" />
          {!outcomes[item.exercise.id] && <button className="btn ghost" onClick={() => { setOutcomes((o) => ({ ...o, [item.exercise.id]: 'skipped' })); advance({ [item.exercise.id]: 'skipped' }); }}>Skip</button>}
          <button className="btn secondary" onClick={() => advance()}>{last ? (isSession ? 'Go to the recap →' : runOnly ? 'See the result →' : 'Finish session →') : 'Next →'}</button>
        </div>
      </>}
    </div>;
  }

  // k3: /practice?mode=checkpoint|course-review|warmup: an intro card (what the set holds, the rules), or why it is not available.
  if (isRunMode(mode)) {
    const kindLabel = SET_KIND_LABEL[mode];
    const title = runBlocked?.title ?? runPreview?.title ?? kindLabel;
    const back = courseId ? `/course/${encodeURIComponent(courseId)}` : '/courses';
    const rules = mode === 'checkpoint' ? [
      "One item per key idea of the module, plus one from earlier material.",
      'Closed book: no hints, no solutions, no lesson link. A pass with help does not count.',
      '80% passes (4 of 5). Each missed idea comes back tomorrow in your reviews.',
      'It never blocks the path. A module counts as mastered once its ideas are mastered and this is passed.',
    ] : mode === 'course-review' ? [
      "The course's must-keep ideas, two items from earlier courses, at least two code items and one explanation you grade yourself.",
      'Closed book: no hints, no solutions, no lesson link. A pass with help does not count.',
      '80% passes. Each missed idea comes back tomorrow; a failed review can be retaken after 7 days.',
    ] : [
      'A few ideas from earlier courses that this course builds on.',
      'A wrong answer here schedules nothing and does not count as a weakness.',
    ];
    return <div className="practice-page run-intro-page">
      <p className="breadcrumb"><Link to="/practice">Practice</Link> / {title}</p>
      <h1 ref={formHeadingRef} tabIndex={-1}>{title}</h1>
      {error && <p className="error" role="alert">Could not start it: {error}</p>}
      {runBlocked ? <div className="surface-card run-intro" role="status">
        <p>{runBlocked.reason}</p>
        <p className="review-actions"><Link className="btn primary inline-button" to={back}>Back to the course</Link> <Link className="btn ghost inline-button" to="/practice">Other practice</Link></p>
      </div> : !runPreview ? (!error && <p className="muted" role="status">Loading…</p>) : <div className="surface-card run-intro">
        <p className="run-intro-meta"><strong>{runPreview.items.length} {runPreview.items.length === 1 ? 'item' : 'items'}</strong> · about {runPreview.minutes} min{runPreview.openRunId ? ' · started today, your answers so far are kept' : ''}</p>
        <ul className="run-intro-rules">{rules.map((rule) => <li key={rule}>{rule}</li>)}</ul>
        <p className="review-actions">
          <button type="button" className="btn primary" aria-disabled={loading || undefined} onClick={() => { if (!loading) void start(); }}>{loading ? 'Starting…' : runPreview.openRunId ? `Resume the ${kindLabel.toLowerCase()}` : `Start the ${kindLabel.toLowerCase()}`}</button>
          <Link className="btn ghost inline-button" to={back}>Back to the course</Link>
        </p>
      </div>}
    </div>;
  }

  const emptyMessage = (q: Query) => {
    const tryDrill = <> Try a <button type="button" className="link-button" onClick={() => setMode('drill')}>Drill</button> of a lesson you have studied.</>;
    if (q.mode === 'check') return <>Nothing left to check in this course: every lesson is finished, tested out, or has no quick questions.</>;
    if (q.mode === 'session') return <>Nothing is due and there is no lesson left on your path. <Link to="/">Back to Today</Link>.</>;
    if (q.mode === 'daily' && !q.filtered) return <>You’re all caught up: nothing is due for review right now.{tryDrill}</>;
    if (q.mode === 'daily') return <>Nothing is due for review with these filters. Widen the course, difficulty, type, or skill.</>;
    if (q.filtered) return <>Nothing you have studied matches these filters. Drills draw only on lessons you have worked in or tested out; try widening the course, method or skill.</>;
    return <>Drills draw on lessons you have studied, and you have not started one yet. <Link to="/">Start today's lesson</Link> first.</>;
  };

  const course = courses.find((c) => c.id === courseId);
  const isCheckMode = mode === 'check';
  const isDaily = mode === 'daily' || mode === 'session';
  // Method chips filter drills; counts are scoped to studied lessons. Daily and the check choose their own items.
  const methods = METHODS.filter((m) => (!drillish || !drillCounts || (drillCounts[m.type] ?? 0) > 0) && (!course || course.types.includes(m.type)));
  const chipCount = (t: string) => (drillish && drillCounts ? drillCounts[t] ?? 0 : null);
  const picked = METHODS.find((m) => m.type === type);
  const methodsDisabled = isCheckMode || isDaily;

  return <div className="practice-page">
    <h1 ref={formHeadingRef} tabIndex={-1}>Practice</h1>
    <p className="muted">Review what is due, drill what you have studied, check what you already know, or run a timed round. Grading, XP, and review scheduling work exactly as they do in lessons.</p>
    <form className="surface-card practice-form" onSubmit={submit}>
      {session && !session.items.length && query && <div className="empty-state practice-empty" role="status" tabIndex={-1} ref={emptyRef}>{emptyMessage(query)}</div>}
      {error && <p className="error" role="alert">Could not build a practice set: {error}</p>}
      {notice && <p className="small practice-notice" role="status">{notice}</p>}
      {mode === 'session' && <p className="small practice-notice">Today's session: due reviews first, then the next steps of your lesson and a short recap. <button type="button" className="link-button" onClick={() => setMode('daily')}>Choose a mode instead</button></p>}
      <fieldset className="practice-modes">
        <legend className="field-label">What to practice</legend>
        {MODES.map((m) => <label key={m.id} className={`quiz-opt${mode === m.id ? ' picked' : ''}`}>
          <input type="radio" name="mode" value={m.id} checked={mode === m.id} onChange={() => setMode(m.id)} />
          <span><strong>{m.label}</strong><br /><span className="muted small">{m.help}</span></span>
        </label>)}
      </fieldset>
      {skill && <p className="small">Filtered to skill <strong title={skill}>{skillLabel(skill, courses)}</strong> <button type="button" className="link-button" onClick={() => setSkill('')}>Clear</button></p>}
      {lesson && <p className="small">Filtered to one lesson <button type="button" className="link-button" onClick={() => setLesson('')}>Clear</button></p>}
      {ideaFilter && drillish && <p className="small">Filtered to {ideaFilter.split(',').filter(Boolean).length} key ideas from <Link to="/skills">Key skills</Link> <button type="button" className="link-button" onClick={() => {
        setIdeaFilter(''); const next = baseSearch(); next.delete('ideas'); setParams(next, { replace: true });
      }}>Clear</button></p>}
      <fieldset className="method-chips" disabled={methodsDisabled}>
        <legend className="field-label">Method {methodsDisabled && <span className="muted small">({isCheckMode ? 'the placement check picks its own' : 'the daily review picks what is due'})</span>}</legend>
        <label className={`chip method-chip${type === '' ? ' picked' : ''}`}>
          <input type="radio" name="method" value="" checked={type === ''} onChange={() => setType('')} />
          <span>Any method</span>
        </label>
        {methods.map((m) => { const n = chipCount(m.type); return <label key={m.type} className={`chip method-chip${type === m.type ? ' picked' : ''}`} title={m.blurb}>
          <input type="radio" name="method" value={m.type} checked={type === m.type} onChange={() => setType(m.type)} />
          <MethodIcon type={m.type} size={16} /><span>{m.label}</span>{n !== null && <span className="method-count">{n.toLocaleString()}</span>}
        </label>; })}
      </fieldset>
      <p className="muted small method-help" aria-live="polite">{picked && !methodsDisabled
        ? <><strong>{picked.method}.</strong> {picked.blurb}</>
        : drillish ? 'Counts are exercises from lessons you have studied. Mixing methods over a week works better than sticking to one.' : course ? 'Methods this course does not use are hidden.' : ''}</p>
      <div className="practice-filters">
        <div>
          <label className="field-label" htmlFor="practice-course">Course</label>
          <select id="practice-course" className="text-input" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
            <option value="">{isCheckMode ? 'Choose a course' : 'All courses'}</option>
            {TRACKS.map((t) => { const group = courses.filter((c) => c.track === t.id && (!c.archived || c.id === courseId)); return group.length ? <optgroup key={t.id} label={t.title}>
              {group.map((c) => <option key={c.id} value={c.id}>{String(c.order).padStart(2, '0')} · {c.title}</option>)}
            </optgroup> : null; })}
            {/* Archived courses stay drillable when chosen explicitly. */}
            {courses.some((c) => c.archived && c.id !== courseId) && <optgroup label="Archive">
              {courses.filter((c) => c.archived && c.id !== courseId).map((c) => <option key={c.id} value={c.id}>{String(c.order).padStart(2, '0')} · {c.title} (archived)</option>)}
            </optgroup>}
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
          <select id="practice-count" className="text-input" disabled={isCheckMode || mode === 'session'} value={count} onChange={(e) => setCount(Number(e.target.value))}>
            {COUNTS.filter((n) => mode !== 'timed' || n <= 10).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
      </div>
      <button className="btn primary" type="submit" aria-disabled={loading || undefined}>{loading ? 'Building your set…' : isCheckMode ? 'Start the placement check' : mode === 'session' ? "Start today's session" : mode === 'timed' ? 'Start the timed round' : 'Start practice'}</button>
    </form>
    <section className="surface-card practice-mock" aria-labelledby="practice-mock-title">
      <h2 id="practice-mock-title">Mock interview</h2>
      <p className="muted small">A full design round against the clock: clarifying questions, an estimate, a diagram, follow-ups, then the model answer and rubric.</p>
      <Link className="btn secondary inline-button" to="/mock">Open mock interviews</Link>
    </section>
  </div>;
}
