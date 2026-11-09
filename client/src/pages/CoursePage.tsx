import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, errMsg, type CourseDetail, type LessonLocation } from '../api';
import { useTitle } from '../title';
import { MethodIcons } from './Dashboard';
import './browse.css';

export function CoursePage() {
  const { courseId } = useParams();
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [resume, setResume] = useState<LessonLocation | null>(null);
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
      .then((value) => { if (!cancelled) setCourse(value); })
      .catch((e) => {
        if (cancelled) return;
        if (e instanceof Error && /^404\b/.test(e.message)) setNotFound(true);
        else setError(errMsg(e));
      });
    return () => { cancelled = true; };
  }, [courseId, retry]);
  // The saved resume point is optional here: without it the CTA falls back to the first unfinished lesson.
  useEffect(() => {
    let cancelled = false;
    api.learning().then((value) => { if (!cancelled) setResume(value.resume); }).catch(() => { /* Optional. */ });
    return () => { cancelled = true; };
  }, [courseId]);

  if (notFound) return <div className="course-page route-error">
    <h1>Course not found</h1>
    <p className="muted">This course does not exist. It may have moved after a content update.</p>
    <p><Link className="btn primary inline-button" to="/">Browse courses</Link></p>
  </div>;
  if (error) return <p className="error" role="alert">Unable to load course: {error} <button className="btn secondary" onClick={() => setRetry((n) => n + 1)}>Try again</button> <Link to="/">Browse courses</Link></p>;
  if (!course) return <p className="muted" role="status">Loading course…</p>;

  const lessons = course.modules.flatMap((m) => m.lessons.map((l) => ({ ...l, moduleId: m.id, url: `/lesson/${course.id}/${m.id}/${l.id}` })));
  const courseSolved = lessons.reduce((sum, l) => sum + l.solved, 0);
  const courseTotal = lessons.reduce((sum, l) => sum + l.total, 0);
  const coursePct = courseTotal ? Math.round((courseSolved / courseTotal) * 100) : 0;
  const complete = courseTotal > 0 && courseSolved >= courseTotal;
  const nextUp = lessons.find((l) => l.solved < l.total);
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
        <Link to="/">Courses</Link> / {course.title}
      </p>
      <h1>{course.title}</h1>
      <p className="muted">{course.description}</p>
      <div className="course-actions">
        {cta && <Link className={`btn ${complete ? 'secondary' : 'primary'} inline-button`} to={cta.url}>{cta.label}</Link>}
        <Link className="btn secondary inline-button" to={`/practice?mode=check&course=${encodeURIComponent(course.id)}&start=1`}
          title="One quick question per lesson, to find what you already know">Skill check</Link>
        <div className="progress-row course-progress">
          <span className="xpbar wide" aria-hidden="true"><span className="xpfill" style={{ width: `${coursePct}%` }} /></span>
          <span className="muted small">{courseSolved.toLocaleString()}/{courseTotal.toLocaleString()} completed</span>
        </div>
      </div>
      {course.modules.length === 0 && <p className="muted">This course has no modules yet. <Link to="/">Browse courses</Link></p>}
      {course.modules.map((m, mi) => {
        const moduleSolved = m.lessons.reduce((sum, l) => sum + l.solved, 0);
        const moduleTotal = m.lessons.reduce((sum, l) => sum + l.total, 0);
        return (
          <section key={m.id} className="module-section">
            <h2>
              <span className="muted">{String(mi + 1).padStart(2, '0')}</span> {m.title}{' '}
              <span className="muted small">· {moduleSolved}/{moduleTotal}</span>{' '}
              <span className="xpbar module-bar" aria-hidden="true"><span className="xpfill" style={{ width: `${moduleTotal ? Math.round((moduleSolved / moduleTotal) * 100) : 0}%` }} /></span>
            </h2>
            <ul className="lesson-list">
              {m.lessons.map((l) => {
                const done = l.solved === l.total && l.total > 0;
                const lastVisited = resumeLesson?.moduleId === m.id && resumeLesson.id === l.id;
                return (
                  <li key={l.id}>
                    <Link to={`/lesson/${course.id}/${m.id}/${l.id}`} className="lesson-row" aria-current={lastVisited ? 'location' : undefined}>
                      <span className={`dot ${done ? 'done' : l.solved > 0 ? 'partial' : ''}`} />
                      <span className="lesson-title">{l.title}{lastVisited && <> <span className="last-visited small">Last visited</span></>}</span>
                      <MethodIcons types={l.types} />
                      <span className="muted small lesson-count">
                        {l.solved}/{l.total}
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
