import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, type CourseDetail } from '../api';

export function CoursePage() {
  const { courseId } = useParams();
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (courseId) api.course(courseId).then(setCourse).catch((e) => setError(String(e)));
  }, [courseId]);

  if (error) return <p className="error">{error}</p>;
  if (!course) return <p className="muted">Loading…</p>;

  return (
    <div>
      <p className="breadcrumb">
        <Link to="/">Courses</Link> / {course.title}
      </p>
      <h1>{course.title}</h1>
      <p className="muted">{course.description}</p>
      {course.modules.map((m, mi) => (
        <section key={m.id} className="module-section">
          <h2>
            <span className="muted">{String(mi + 1).padStart(2, '0')}</span> {m.title}
          </h2>
          <ul className="lesson-list">
            {m.lessons.map((l) => {
              const done = l.solved === l.total && l.total > 0;
              return (
                <li key={l.id}>
                  <Link to={`/lesson/${course.id}/${m.id}/${l.id}`} className="lesson-row">
                    <span className={`dot ${done ? 'done' : l.solved > 0 ? 'partial' : ''}`} />
                    <span className="lesson-title">{l.title}</span>
                    <span className="muted small">
                      {l.solved}/{l.total}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
