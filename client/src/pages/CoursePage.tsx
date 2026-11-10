import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, errMsg, type CourseDetail, type LessonLocation, type LessonRow } from '../api';
import { useTitle } from '../title';
import { MethodIcons, timeLeft } from '../components/CourseBits';
import './browse.css';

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
        <Link to="/courses">Path</Link> / {course.title}
      </p>
      <h1>{course.title}</h1>
      <p className="muted course-description">{course.description}</p>

      {complete ? <section className="surface-card course-complete" aria-labelledby="course-complete-title">
        <h2 id="course-complete-title"><span aria-hidden="true">✓</span> You finished the core of {course.title}</h2>
        <p className="muted">
          {doneCount} {doneCount === 1 ? 'lesson' : 'lessons'} done{knownCount ? ` (${knownCount} tested out)` : ''}.
          The extra practice and optional drills stay open for review.
        </p>
        <p className="course-complete-actions">
          <Link className="btn primary inline-button" to="/courses">Back to your path</Link>
          <Link className="btn secondary inline-button" to={`/practice?mode=any&course=${encodeURIComponent(course.id)}`}>Practise this course</Link>
        </p>
      </section> : <div className="course-actions">
        {continueAt && <Link className="btn primary inline-button" to={continueAt.url}>{started ? 'Continue' : 'Start'}: {continueAt.title} →</Link>}
        <Link className="btn secondary inline-button" to={`/practice?mode=check&course=${encodeURIComponent(course.id)}&start=1`}
          title="Two quick questions per lesson, to find what you already know">Skill check</Link>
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
      {course.modules.map((m, mi) => {
        const rows = lessons.filter((l) => l.moduleId === m.id);
        const moduleSolved = m.lessons.reduce((sum, l) => sum + l.coreSolved, 0);
        const moduleTotal = m.lessons.reduce((sum, l) => sum + l.coreTotal, 0);
        const list = <ul className="lesson-list">
          {rows.map((l) => <LessonItem key={l.id} lesson={l} lastVisited={resumeLesson === l} isNext={continueAt === l}
            undoing={undoing === l.id} onUndo={() => void undoKnown(l)} />)}
        </ul>;
        const number = <span className="muted">{String(mi + 1).padStart(2, '0')}</span>;
        if (m.optional) {
          const solved = m.lessons.reduce((sum, l) => sum + l.solved, 0);
          const total = m.lessons.reduce((sum, l) => sum + l.total, 0);
          return <details key={m.id} className="module-section module-optional">
            <summary>
              <h2>{number} {m.title} <span className="optional-tag small">Optional drills</span>{' '}
                <span className="muted small">· {solved}/{total} solved</span></h2>
            </summary>
            {list}
          </details>;
        }
        return (
          <section key={m.id} className="module-section">
            <h2>
              {number} {m.title}{' '}
              {moduleTotal > 0 && <><span className="muted small">· {moduleSolved}/{moduleTotal}</span>{' '}
              <span className="xpbar module-bar" aria-hidden="true"><span className="xpfill" style={{ width: `${Math.round((moduleSolved / moduleTotal) * 100)}%` }} /></span></>}
            </h2>
            {list}
          </section>
        );
      })}
    </div>
  );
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
