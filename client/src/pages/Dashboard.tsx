import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type CourseSummary } from '../api';

export function Dashboard() {
  const [courses, setCourses] = useState<CourseSummary[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api.courses().then(setCourses).catch((e) => setError(String(e)));
  }, []);

  if (error) return <p className="error">Failed to load courses: {error}</p>;
  if (!courses) return <p className="muted">Loading…</p>;

  return (
    <div>
      <h1>The CRUD Webapp Developer Path</h1>
      <p className="muted">
        JavaScript → TypeScript → Node → HTTP → Express → SQL → React → Full-stack. Work top to
        bottom.
      </p>
      <div className="course-grid">
        {courses.map((c, i) => {
          const pct = c.total ? Math.round((c.solved / c.total) * 100) : 0;
          return (
            <Link key={c.id} to={`/course/${c.id}`} className="course-card">
              <div className="course-num">{String(i + 1).padStart(2, '0')}</div>
              <div className="course-body">
                <h3>{c.title}</h3>
                <p>{c.description}</p>
                <div className="progress-row">
                  <span className="xpbar wide">
                    <span className="xpfill" style={{ width: `${pct}%` }} />
                  </span>
                  <span className="muted small">
                    {c.solved}/{c.total}
                  </span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
