import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, type CourseDetail } from '../api';
import { MethodIcons } from './Dashboard';
import './browse.css';

export function CoursePage() {
  const { courseId } = useParams();
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setCourse(null);
    setError('');
    if (courseId) api.course(courseId)
      .then((value) => { if (!cancelled) setCourse(value); })
      .catch((e) => { if (!cancelled) setError(String(e)); });
    return () => { cancelled = true; };
  }, [courseId, retry]);

  if (error) return <p className="error" role="alert">Unable to load course: {error} <button className="btn secondary" onClick={() => setRetry((n) => n + 1)}>Try again</button> <Link to="/">Browse courses</Link></p>;
  if (!course) return <p className="muted" role="status">Loading course…</p>;

  const lessons = course.modules.flatMap((m) => m.lessons);
  const courseSolved = lessons.reduce((sum, l) => sum + l.solved, 0);
  const courseTotal = lessons.reduce((sum, l) => sum + l.total, 0);
  const coursePct = courseTotal ? Math.round((courseSolved / courseTotal) * 100) : 0;
  const nextUp = course.modules.flatMap((m) => m.lessons.map((l) => ({ ...l, url: `/lesson/${course.id}/${m.id}/${l.id}` })))
    .find((l) => l.solved < l.total);

  return (
    <div className="course-page">
      <p className="breadcrumb">
        <Link to="/">Courses</Link> / {course.title}
      </p>
      <h1>{course.title}</h1>
      <p className="muted">{course.description}</p>
      <div className="course-actions">
        {nextUp && <Link className="btn primary inline-button" to={nextUp.url}>{courseSolved ? 'Continue' : 'Start course'}: {nextUp.title} →</Link>}
        <div className="progress-row course-progress">
          <span className="xpbar wide" aria-hidden="true"><span className="xpfill" style={{ width: `${coursePct}%` }} /></span>
          <span className="muted small">{courseSolved}/{courseTotal} completed</span>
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
              <span className="xpbar" aria-hidden="true"><span className="xpfill" style={{ width: `${moduleTotal ? Math.round((moduleSolved / moduleTotal) * 100) : 0}%` }} /></span>
            </h2>
            <ul className="lesson-list">
              {m.lessons.map((l) => {
                const done = l.solved === l.total && l.total > 0;
                return (
                  <li key={l.id}>
                    <Link to={`/lesson/${course.id}/${m.id}/${l.id}`} className="lesson-row">
                      <span className={`dot ${done ? 'done' : l.solved > 0 ? 'partial' : ''}`} />
                      <span className="lesson-title">{l.title}</span>
                      <MethodIcons types={l.types} />
                      <span className="muted small">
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
