import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, errMsg, ideasApi, readRevisit, IDEA_STATE_LABEL, type CourseDetail, type GeneratedSet, type GeneratedSetKind, type KeyIdeasCourseView, type KeyIdeaView, type KeySkillsView, type LessonLocation, type LessonRow } from '../api';
import { useTitle } from '../title';
import { MethodIcons, timeLeft } from '../components/CourseBits';
import { Icon } from '../icons';
import './browse.css';
import './skills.css';

/** k3: this course's key ideas, its row in /api/key-skills (checkpoint and review states) and its generated sets. */
type CourseIdeas = {
  view: KeyIdeasCourseView;
  skills: KeySkillsView['tracks'][number]['courses'][number] | null;
  checkpoints: Record<string, GeneratedSet | null>;
  review: GeneratedSet | null;
};
type SetState = 'locked' | 'open' | 'passed' | 'failed';

type Row = LessonRow & { moduleId: string; url: string };

/** A lesson that still counts toward the course: has a core set, not finished, not tested out. */
const isOpen = (l: LessonRow) => !l.complete && !l.known && !l.optional;

export function CoursePage() {
  const { courseId } = useParams();
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [resume, setResume] = useState<LessonLocation | null>(null);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [retry, setRetry] = useState(0);
  const [undoing, setUndoing] = useState('');
  const [undoError, setUndoError] = useState('');
  useTitle(course?.title ?? (notFound ? 'Course not found' : undefined));
  useEffect(() => {
    let cancelled = false;
    // A retry after an undo keeps the page on screen; only a new course clears it.
    if (course?.id !== courseId) setCourse(null);
    setError('');
    setNotFound(false);
    if (courseId) api.course(courseId)
      .then((value) => { if (!cancelled) setCourse(value); })
      .catch((e) => {
        if (cancelled) return;
        if (e instanceof Error && /^404\b/.test(e.message)) setNotFound(true);
        else setError(errMsg(e));
      });
    return () => { cancelled = true; };
  }, [courseId, retry]); // eslint-disable-line react-hooks/exhaustive-deps
  // The saved resume point is optional here: without it the CTA falls back to the first unfinished lesson.
  useEffect(() => {
    let cancelled = false;
    api.learning().then((value) => { if (!cancelled) setResume(value.resume); }).catch(() => { /* Optional. */ });
    return () => { cancelled = true; };
  }, [courseId]);
  // k3: key ideas are optional too. A server without them, or a course without an ideas file, adds nothing to the page.
  const [ideas, setIdeas] = useState<CourseIdeas | null>(null);
  useEffect(() => {
    let cancelled = false;
    setIdeas(null);
    if (!courseId) return;
    const quiet = <T,>(pending: Promise<T | null>) => pending.catch(() => null);
    void (async () => {
      const view = await quiet(ideasApi.course(courseId));
      if (cancelled || !view || !view.modules.length) return;
      const [skills, review, ...sets] = await Promise.all([
        quiet(ideasApi.skills()), quiet(ideasApi.courseReview(courseId)),
        ...view.modules.map((m) => quiet(ideasApi.checkpoint(courseId, m.id))),
      ]);
      if (cancelled) return;
      const row = (skills as KeySkillsView | null)?.tracks.flatMap((t) => t.courses).find((c) => c.id === courseId) ?? null;
      setIdeas({ view, skills: row, review: review as GeneratedSet | null, checkpoints: Object.fromEntries(view.modules.map((m, i) => [m.id, sets[i] as GeneratedSet | null])) });
    })();
    return () => { cancelled = true; };
  }, [courseId, retry]);

  if (notFound) return <div className="course-page route-error">
    <h1>Course not found</h1>
    <p className="muted">This course does not exist. It may have moved after a content update.</p>
    <p><Link className="btn primary inline-button" to="/courses">Browse the path</Link></p>
  </div>;
  if (error) return <p className="error" role="alert">Unable to load course: {error} <button className="btn secondary" onClick={() => setRetry((n) => n + 1)}>Try again</button> <Link to="/courses">Browse the path</Link></p>;
  if (!course) return <p className="muted" role="status">Loading course…</p>;

  const lessons: Row[] = course.modules.flatMap((m) => m.lessons.map((l) => ({ ...l, moduleId: m.id, url: `/lesson/${course.id}/${m.id}/${l.id}` })));
  const coreLessons = lessons.filter((l) => !l.optional);
  const coursePct = course.coreTotal ? Math.round((course.coreSolved / course.coreTotal) * 100) : 0;
  const complete = coreLessons.length > 0 && coreLessons.every((l) => l.complete || l.known);
  const nextUp = lessons.find(isOpen);
  const resumeLesson = resume?.courseId === course.id ? lessons.find((l) => l.moduleId === resume.moduleId && l.id === resume.lessonId) : undefined;
  // Resume only when the saved lesson still has core work; otherwise move on to the next open lesson.
  const continueAt = resumeLesson && isOpen(resumeLesson) ? resumeLesson : nextUp;
  const started = course.coreSolved > 0 || lessons.some((l) => l.solved > 0 || l.known);
  const knownCount = lessons.filter((l) => l.known).length;
  const doneCount = coreLessons.filter((l) => l.complete || l.known).length;

  const undoKnown = async (l: Row) => {
    if (undoing) return;
    setUndoing(l.id); setUndoError('');
    try {
      await api.lessonStatus([{ courseId: course.id, moduleId: l.moduleId, lessonId: l.id }], false);
      setCourse({ ...course, modules: course.modules.map((m) => m.id !== l.moduleId ? m : { ...m, lessons: m.lessons.map((x) => x.id === l.id ? { ...x, known: false } : x) }) });
      setRetry((n) => n + 1);
      // The Undo button is gone now; keep focus on the same row.
      requestAnimationFrame(() => document.getElementById(`lesson-${l.moduleId}-${l.id}`)?.focus());
    } catch (e) { setUndoError(errMsg(e)); }
    finally { setUndoing(''); }
  };

  return (
    <div className="course-page">
      <p className="breadcrumb">
        {course.archived ? <><Link to="/archive">Archive</Link> / {course.title}</> : <><Link to="/courses">Path</Link> / {course.title}</>}
      </p>
      <h1>{course.title}</h1>
      <p className="muted course-description">{course.description}</p>
      {course.archived && <div className="archive-banner" role="note">
        <p><strong>Archived.</strong> {course.archived.reason}</p>
        {course.archived.replacedBy.length > 0 && <p className="small muted">Now covered by: {course.archived.replacedBy.map((r, i) => <span key={r.id}>{i > 0 && ', '}<Link to={`/course/${r.id}`}>{r.title}</Link></span>)}. You can still work through this course; Today and the path won't suggest it.</p>}
      </div>}

      {complete ? <section className="surface-card course-complete" aria-labelledby="course-complete-title">
        <h2 id="course-complete-title"><span aria-hidden="true">✓</span> You finished the core of {course.title}</h2>
        <p className="muted">
          {doneCount} {doneCount === 1 ? 'lesson' : 'lessons'} done{knownCount ? ` (${knownCount} tested out)` : ''}.
          The extra practice and optional drills stay open for review.
        </p>
        <p className="course-complete-actions">
          <Link className="btn primary inline-button" to="/courses">Back to your path</Link>
          <Link className="btn secondary inline-button" to={`/practice?mode=drill&course=${encodeURIComponent(course.id)}`}>Drill this course</Link>
        </p>
      </section> : <div className="course-actions">
        {continueAt && <Link className="btn primary inline-button" to={continueAt.url}>{started ? 'Continue' : 'Start'}: {continueAt.title} →</Link>}
        <Link className="btn secondary inline-button" to={`/practice?mode=check&course=${encodeURIComponent(course.id)}&start=1`}
          title="About 15 minutes: one quick question and one short coding task per module, to find what you already know">Placement check</Link>
        <div className="progress-row course-progress">
          <span className="xpbar wide" role="progressbar" aria-label="Core exercises solved" aria-valuemin={0} aria-valuemax={course.coreTotal} aria-valuenow={course.coreSolved}>
            <span className="xpfill" style={{ width: `${coursePct}%` }} />
          </span>
          <span className="muted small">{course.coreSolved.toLocaleString()}/{course.coreTotal.toLocaleString()} core · {doneCount}/{coreLessons.length} lessons · {timeLeft(course.minutesLeft)}</span>
        </div>
      </div>}

      {(course.outcomes.length > 0 || course.prerequisites.length > 0) && <div className="course-meta">
        {course.outcomes.length > 0 && <section className="course-outcomes" aria-labelledby="outcomes-title">
          <h2 id="outcomes-title">You will be able to</h2>
          <ul>{course.outcomes.map((o) => <li key={o}>{o}</li>)}</ul>
        </section>}
        {course.prerequisites.length > 0 && <section className="course-prereqs" aria-labelledby="prereqs-title">
          <h2 id="prereqs-title">Best after</h2>
          <ul>{course.prerequisites.map((p) => <li key={p.id}><Link to={`/course/${p.id}`}>{p.title}</Link></li>)}</ul>
        </section>}
      </div>}
      {undoError && <p className="error small" role="alert">Could not undo: {undoError}</p>}

      {course.modules.length === 0 && <p className="muted">This course has no modules yet. <Link to="/courses">Browse the path</Link></p>}
      {course.modules.filter((m) => !m.optional).map((m) => {
        const mi = course.modules.indexOf(m);
        const rows = lessons.filter((l) => l.moduleId === m.id);
        const moduleSolved = m.lessons.reduce((sum, l) => sum + l.coreSolved, 0);
        const moduleTotal = m.lessons.reduce((sum, l) => sum + l.coreTotal, 0);
        const list = <ul className="lesson-list">
          {rows.map((l) => <LessonItem key={l.id} lesson={l} lastVisited={resumeLesson === l} isNext={continueAt === l}
            undoing={undoing === l.id} onUndo={() => void undoKnown(l)} />)}
        </ul>;
        const number = <span className="muted">{String(mi + 1).padStart(2, '0')}</span>;
        const moduleIdeas = ideas?.view.modules.find((x) => x.id === m.id)?.ideas ?? [];
        const cpState = ideas?.skills?.modules.find((x) => x.id === m.id)?.checkpoint;
        const moduleMastered = moduleIdeas.length > 0 && moduleIdeas.every((i) => i.state === 'mastered') && cpState?.state === 'passed';
        return (
          <section key={m.id} className="module-section">
            <h2>
              {number} {m.title}{' '}
              {moduleTotal > 0 && <><span className="muted small">· {moduleSolved}/{moduleTotal}</span>{' '}
              <span className="xpbar module-bar" aria-hidden="true"><span className="xpfill" style={{ width: `${Math.round((moduleSolved / moduleTotal) * 100)}%` }} /></span></>}
              {moduleMastered && <>{' '}<span className="idea-tag is-mastered-module">Module mastered</span></>}
            </h2>
            {moduleIdeas.length > 0 && <ModuleIdeas ideas={moduleIdeas} />}
            {list}
            {moduleIdeas.length > 0 && <SetRow kind="checkpoint" courseId={course.id} moduleId={m.id} set={ideas?.checkpoints[m.id] ?? null}
              state={cpState?.state} score={cpState?.score} ideas={moduleIdeas} />}
          </section>
        );
      })}
      {ideas && <section className="module-section course-review-section" aria-label="Course review">
        <SetRow kind="course-review" courseId={course.id} set={ideas.review} state={ideas.skills?.review?.state}
          ideas={ideas.view.modules.flatMap((m) => m.ideas)} />
      </section>}
      {/* Practice labs and other drill-only modules: one collapsed group at the end. They feed reviews and drills. */}
      {course.modules.some((m) => m.optional) && (() => {
        const optional = course.modules.filter((m) => m.optional);
        const solved = optional.reduce((sum, m) => sum + m.lessons.reduce((s, l) => s + l.solved, 0), 0);
        const total = optional.reduce((sum, m) => sum + m.lessons.reduce((s, l) => s + l.total, 0), 0);
        return <details className="module-section module-optional module-extra-pool">
          <summary>
            <h2>Extra practice (review pool) <span className="optional-tag small">Optional</span>{' '}
              <span className="muted small">· {solved}/{total} solved</span></h2>
          </summary>
          <p className="muted small module-extra-help">Drills and recall decks for this course. They never block the path; reviews and drills draw on them once you have studied the lessons.</p>
          {optional.map((m) => <div key={m.id} className="module-extra-group">
            <h3 className="small">{m.title}</h3>
            <ul className="lesson-list">
              {lessons.filter((l) => l.moduleId === m.id).map((l) => <LessonItem key={l.id} lesson={l} lastVisited={resumeLesson === l} isNext={continueAt === l}
                undoing={undoing === l.id} onUndo={() => void undoKnown(l)} />)}
            </ul>
          </div>)}
        </details>;
      })()}
    </div>
  );
}

/** k3: "Key ideas (n)" with one state dot per idea (tooltip: the idea); opens to the list with states in words. */
function ModuleIdeas({ ideas }: { ideas: KeyIdeaView[] }) {
  const counts = (Object.keys(IDEA_STATE_LABEL) as KeyIdeaView['state'][]).map((s) => [s, ideas.filter((i) => i.state === s).length] as const).filter(([, n]) => n > 0);
  return <details className="module-ideas">
    <summary>
      <span>Key ideas ({ideas.length})</span>
      <span className="module-ideas-dots" aria-hidden="true">
        {ideas.map((i) => <span key={i.id} className={`idea-dot is-${i.state}`} title={`${i.idea} (${IDEA_STATE_LABEL[i.state]})`} />)}
      </span>
      <span className="visually-hidden">: {counts.map(([s, n]) => `${n} ${IDEA_STATE_LABEL[s].toLowerCase()}`).join(', ')}</span>
    </summary>
    <ul className="module-ideas-list">
      {ideas.map((i) => <li key={i.id}>
        <Link to={i.ownerUrl}>{i.idea}</Link>
        <span className={`idea-state is-${i.state}`}><span className={`idea-dot is-${i.state}`} aria-hidden="true" />{IDEA_STATE_LABEL[i.state]}</span>
      </li>)}
    </ul>
  </details>;
}

const DAY_MS = 86_400_000;
/** Ideas to revisit after a failed run: the ones that run listed (kept in this browser), else those due by tomorrow or slipping. */
function revisitFor(kind: GeneratedSetKind, courseId: string, moduleId: string | undefined, ideas: KeyIdeaView[]) {
  const stored = readRevisit(kind, courseId, moduleId);
  if (stored?.length) return stored;
  const now = new Date();
  const endOfTomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2).getTime();
  return ideas.filter((i) => i.state === 'slipping' || (i.state !== 'mastered' && i.dueAt && new Date(i.dueAt).getTime() < endOfTomorrow && new Date(i.dueAt).getTime() > now.getTime() - 7 * DAY_MS))
    .map((i) => ({ ideaId: i.id, idea: i.idea, ownerUrl: i.ownerUrl }));
}

/** k3: the checkpoint row that ends a module, or the course review row that ends the course. */
function SetRow({ kind, courseId, moduleId, set, state: known, score, ideas }: {
  kind: 'checkpoint' | 'course-review'; courseId: string; moduleId?: string; set: GeneratedSet | null; state?: SetState; score?: number; ideas: KeyIdeaView[];
}) {
  if (!set && !known) return null;
  const label = kind === 'checkpoint' ? 'Checkpoint' : 'Course review';
  const state: SetState = known ?? (set?.available ? 'open' : 'locked');
  // A locked set has no final composition yet, so its size is shown only once it can start.
  const items = set?.available ? set.items.length : 0;
  const head = [label, items ? `${items} items` : '', items && set?.minutes ? `about ${set.minutes} min` : ''].filter(Boolean).join(' · ');
  const url = `/practice?mode=${kind}&course=${encodeURIComponent(courseId)}${moduleId ? `&module=${encodeURIComponent(moduleId)}` : ''}&start=1`;
  const canStart = !!set?.available && items > 0;
  const resume = !!set?.openRunId;
  const revisit = state === 'failed' ? revisitFor(kind, courseId, moduleId, ideas) : [];
  const percent = score !== undefined ? `${Math.round(score * 100)}%` : '';
  return <div className={`set-row is-${state}`}>
    <span className="set-row-icon" aria-hidden="true"><Icon name={state === 'passed' ? 'check' : state === 'locked' ? 'clock' : 'review'} size={18} /></span>
    <div className="set-row-main">
      <span className="set-row-title">{head}</span>
      <span className="set-row-state">
        {state === 'locked' && <><strong>Locked</strong>{set?.reason ? ` · ${set.reason}` : ''}</>}
        {state === 'open' && (resume ? <><strong>In progress</strong> · started today; pick up where you left off.</> : <><strong>Open</strong> · closed book, no hints; 80% to pass{kind === 'checkpoint' ? '. It does not block the path.' : '.'}</>)}
        {state === 'passed' && <><strong>Passed</strong>{percent ? ` · ${percent}` : ''}{kind === 'checkpoint' ? '' : ' · course review done'}</>}
        {state === 'failed' && <><strong>Not passed</strong>{percent ? ` · ${percent}` : ''}{revisit.length ? ` · ${revisit.length} ${revisit.length === 1 ? 'idea' : 'ideas'} to revisit` : ''}{!canStart && set?.reason ? ` · ${set.reason}` : ''}</>}
      </span>
      {revisit.length > 0 && <ul className="set-row-revisit" aria-label="Ideas to revisit">
        {revisit.map((r) => <li key={r.ideaId}><Link to={r.ownerUrl}>{r.idea}</Link></li>)}
      </ul>}
    </div>
    {canStart && <Link className={`btn ${state === 'open' ? 'primary' : 'secondary'} inline-button`} to={url}
      aria-label={`${resume ? 'Resume' : state === 'open' ? 'Start' : 'Retake'} the ${label.toLowerCase()}`}>{resume ? 'Resume' : state === 'open' ? 'Start' : 'Retake'}</Link>}
  </div>;
}

function LessonItem({ lesson: l, lastVisited, isNext, undoing, onUndo }: { lesson: Row; lastVisited: boolean; isNext: boolean; undoing: boolean; onUndo: () => void }) {
  const extra = Math.max(0, l.total - l.coreTotal);
  const state = l.known ? 'known' : l.complete ? 'done' : (l.optional ? l.solved : l.coreSolved) > 0 ? 'partial' : '';
  const label = l.kind === 'warmup' ? 'Warm-up: check you are ready' : l.kind === 'enrichment' ? 'Going further (optional)' : '';
  const stateText = l.known ? 'tested out' : l.complete ? 'complete' : state === 'partial' ? 'in progress' : 'not started';
  return <li className={`lesson-item${l.known ? ' is-known' : ''}`}>
    <div className="lesson-row">
      <span className={`dot ${state}`} role="img" aria-label={stateText} />
      <span className="lesson-title">
        {label && <span className={`lesson-kind kind-${l.kind}`}>{label}</span>}
        <Link to={l.url} id={`lesson-${l.moduleId}-${l.id}`} className="lesson-link" aria-current={lastVisited ? 'location' : undefined}>{l.title}</Link>
        {lastVisited && <> <span className="last-visited small">Last visited</span></>}
        {isNext && !lastVisited && <> <span className="last-visited small">{state === 'partial' ? 'In progress' : 'Up next'}</span></>}
      </span>
      <MethodIcons types={l.types} />
      {l.known ? <span className="lesson-known small">
        <span>Tested out</span>
        <button type="button" className="btn ghost undo-known" aria-disabled={undoing || undefined}
          aria-label={`Undo tested out for ${l.title}`} onClick={onUndo}>{undoing ? 'Undoing…' : 'Undo'}</button>
      </span> : <span className="small lesson-count">
        {l.optional ? <span className="muted">{l.solved}/{l.total}</span> : <>{l.coreSolved}/{l.coreTotal}{extra > 0 && <span className="muted lesson-extra"> +{extra} extra</span>}</>}
      </span>}
    </div>
  </li>;
}
