import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, errMsg, type CourseDetail, type LessonLocation, type PathCourseDetail } from '../api';
import { useTitle } from '../title';
import { MethodIcons } from './Dashboard';
import { KeyIdeasPanel } from '../components/KeyIdeas';
import './browse.css';

export function CoursePage() {
  const { courseId } = useParams();
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [resume, setResume] = useState<LessonLocation | null>(null);
  const [pathInfo, setPathInfo] = useState<PathCourseDetail | null>(null);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [retry, setRetry] = useState(0);
  useTitle(course?.title ?? (notFound ? 'Course not found' : undefined));
  useEffect(() => {
    let cancelled = false;
    setCourse(null);
    setError('');
    setNotFound(false);
    if (courseId) api.course(courseId)
      .then((value) => { if (!cancelled) { setCourse(value); setResume(value.resume ?? null); } })
      .catch((e) => {
        if (cancelled) return;
        if (e instanceof Error && /^404\b/.test(e.message)) setNotFound(true);
        else setError(errMsg(e));
      });
    return () => { cancelled = true; };
  }, [courseId, retry]);
  // The saved resume point arrives with the course (wave 16); without it the CTA falls back to the first unfinished lesson.

  // Prerequisite hints and path membership are optional context too.
  useEffect(() => {
    let cancelled = false;
    setPathInfo(null);
    if (courseId) api.path({ courseId }).then((value) => { if (!cancelled) setPathInfo(value.course ?? null); }).catch(() => { /* Optional. */ });
    return () => { cancelled = true; };
  }, [courseId]);

  if (notFound) return <div className="course-page route-error">
    <h1>Course not found</h1>
    <p className="muted">This course does not exist. It may have moved after a content update.</p>
    <p><Link className="btn primary inline-button" to="/courses">Browse courses</Link></p>
  </div>;
  if (error) return <p className="error" role="alert">Unable to load course: {error} <button className="btn secondary" onClick={() => setRetry((n) => n + 1)}>Try again</button> <Link to="/courses">Browse courses</Link></p>;
  if (!course) return <p className="muted" role="status">Loading course…</p>;

  const lessons = course.modules.flatMap((m) => m.lessons.map((l) => ({ ...l, moduleId: m.id, lab: Boolean(m.lab), url: `/lesson/${course.id}/${m.id}/${l.id}` })));
  const courseSolved = lessons.reduce((sum, l) => sum + l.solved, 0);
  const courseTotal = lessons.reduce((sum, l) => sum + l.total, 0);
  // C4: a lesson is done once learned (≥80% with its challenge, or tested out); the course once every teaching lesson is.
  const isDone = (l: (typeof lessons)[number]) => l.complete ?? (l.total > 0 && l.solved >= l.total);
  const teaching = lessons.filter((l) => !l.lab && l.total > 0);
  const lessonsDone = course.lessonsDone ?? teaching.filter(isDone).length;
  const lessonsTotal = course.lessonsTotal ?? teaching.length;
  const coursePct = lessonsTotal ? Math.round((lessonsDone / lessonsTotal) * 100) : 0;
  const complete = course.complete ?? (courseTotal > 0 && courseSolved >= courseTotal);
  const nextUp = teaching.find((l) => !isDone(l));
  const resumeLesson = resume?.courseId === course.id ? lessons.find((l) => l.moduleId === resume.moduleId && l.id === resume.lessonId) : undefined;
  const resumeUrl = resumeLesson ? resume!.url : '';
  const cta = complete
    ? { url: resumeUrl || lessons[0].url, label: 'Course complete ✓ — Review' }
    : resumeLesson ? { url: resumeUrl, label: `Continue: ${resumeLesson.title} →` }
    : nextUp ? { url: nextUp.url, label: `${courseSolved ? 'Continue' : 'Start course'}: ${nextUp.title} →` }
    : null;

  return (
    <div className="course-page">
      <p className="breadcrumb">
        <Link to="/courses">Courses</Link> / {course.title}
      </p>
      <h1>{course.title}</h1>
      <p className="muted">{course.description}</p>
      {pathInfo && pathInfo.id === course.id && (pathInfo.prereqs.length > 0 || pathInfo.paths.length > 0) && <div className="course-path-hints">
        {pathInfo.prereqs.length > 0 && <p><strong>Best after:</strong>{' '}
          {pathInfo.prereqs.map((p, i) => <span key={p.id}>{i > 0 && ', '}<Link to={`/course/${p.id}`}>{p.title}</Link>{p.complete && <span className="done"> ✓</span>}</span>)}
          <span className="muted"> — a suggestion, nothing is locked.</span></p>}
        {pathInfo.paths.length > 0 && <p><strong>On {pathInfo.paths.length === 1 ? 'path' : 'paths'}:</strong>{' '}
          {pathInfo.paths.map((p, i) => <span key={p.id}>{i > 0 && ' · '}{p.title} <span className="muted">({p.optional ? 'optional, ' : ''}step {p.position} of {p.steps})</span></span>)}
          {' '}<Link to="/courses">Choose a path →</Link></p>}
      </div>}
      <div className="course-actions">
        {cta && <Link className={`btn ${complete ? 'secondary' : 'primary'} inline-button`} to={cta.url}>{cta.label}</Link>}
        <Link className="btn secondary inline-button" to={`/practice?mode=check&course=${encodeURIComponent(course.id)}&start=1`}
          title="Two one-try questions per lesson; pass both to test out of it">Skill check</Link>
        <Link className="btn ghost inline-button" to={`/progress/map?course=${encodeURIComponent(course.id)}`}>Mastery map</Link>
        <div className="progress-row course-progress">
          <span className="xpbar wide" aria-hidden="true"><span className="xpfill" style={{ width: `${coursePct}%` }} /></span>
          <span className="muted small">{lessonsDone}/{lessonsTotal} lessons done · {courseSolved.toLocaleString()}/{courseTotal.toLocaleString()} exercises</span>
        </div>
      </div>
      {course.modules.length === 0 && <p className="muted">This course has no modules yet. <Link to="/courses">Browse courses</Link></p>}
      {course.keyIdeas && <KeyIdeasPanel id="course-ideas" ideas={course.keyIdeas} intro="The ideas from this course to keep for months: they come back in Quick recall, reviews and the section checkpoint." />}
      <p className="muted small course-completion-note">A lesson counts as done at 80% of its exercises with any challenge (●●●) solved, or once you test out of it in the skill check. The rest are optional extras.</p>
      {course.modules.map((m, mi) => {
        const moduleSolved = m.lessons.reduce((sum, l) => sum + l.solved, 0);
        const moduleTotal = m.lessons.reduce((sum, l) => sum + l.total, 0);
        const moduleDone = m.lessons.filter((l) => l.complete ?? (l.total > 0 && l.solved >= l.total)).length;
        return (
          <section key={m.id} className={`module-section${m.lab ? ' mastery-extras' : ''}`}>
            {m.lab && <p className="eyebrow">Mastery extras</p>}
            <h2>
              <span className="muted">{String(mi + 1).padStart(2, '0')}</span> {m.title}{' '}
              <span className="muted small">· {m.lab ? `${moduleSolved}/${moduleTotal} solved` : `${moduleDone}/${m.lessons.length} lessons`}</span>{' '}
              <span className="xpbar module-bar" aria-hidden="true"><span className="xpfill" style={{ width: `${moduleTotal ? Math.round((moduleSolved / moduleTotal) * 100) : 0}%` }} /></span>
            </h2>
            {m.lab && <p className="muted small">Optional, course-wide retrieval practice in every format. It never blocks completion; a few of these items also appear as “Quick recall” at the end of lessons.</p>}
            <ul className="lesson-list">
              {m.lessons.map((l) => {
                const done = l.complete ?? (l.solved === l.total && l.total > 0);
                const lastVisited = resumeLesson?.moduleId === m.id && resumeLesson.id === l.id;
                return (
                  <li key={l.id}>
                    <Link to={`/lesson/${course.id}/${m.id}/${l.id}`} className="lesson-row" aria-current={lastVisited ? 'location' : undefined}>
                      <span className={`dot ${done ? 'done' : l.solved > 0 ? 'partial' : ''}`} />
                      <span className="lesson-title">{l.title}{l.testedOut && <> <span className="tested-out small">Tested out</span></>}{lastVisited && <> <span className="last-visited small">Last visited</span></>}</span>
                      <MethodIcons types={l.types} />
                      <span className="muted small lesson-count">
                        {l.solved}/{l.total}{done && l.extrasLeft ? ` · ${l.extrasLeft} extra` : ''}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
