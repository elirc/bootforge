import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errMsg, type ActivityStats, type CourseSummary } from '../api';
import { METHODS, TRACKS } from '../../../shared/tracks';
import { useTitle } from '../title';
import './study.css';

/** Pick a teaching method and drill it across the curriculum or within one course. */
export function StudyPage() {
  const [activity, setActivity] = useState<ActivityStats | null>(null);
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [courseId, setCourseId] = useState('');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useTitle('Study modes');

  useEffect(() => {
    let cancelled = false;
    setError('');
    api.activity().then((value) => { if (!cancelled) setActivity(value); }).catch((e) => { if (!cancelled) setError(errMsg(e)); });
    api.courses().then((value) => { if (!cancelled) setCourses(value); }).catch(() => { /* The course filter just stays empty. */ });
    return () => { cancelled = true; };
  }, [retry]);

  const course = courses.find((c) => c.id === courseId);
  const counts = new Map((activity?.byType ?? []).map((row) => [row.type as string, row]));
  const drill = (type: string, mode: 'unsolved' | 'any') => {
    const params = new URLSearchParams({ type, mode, start: '1' });
    if (courseId) params.set('course', courseId);
    return `/practice?${params}`;
  };

  return <div className="study-page">
    <p className="breadcrumb"><Link to="/">Courses</Link> / Study modes</p>
    <h1>Study modes</h1>
    <p className="muted">Every lesson mixes several ways of practicing. Here you can pick one method and drill it on its own.
      Different methods train different parts of a skill: recall, reading code, structuring a solution, or writing it from scratch.
      Mixing them over a week works better than sticking to one.</p>
    <div className="surface-card study-filters">
      <div>
        <label className="field-label" htmlFor="study-course">Draw exercises from</label>
        <select id="study-course" className="text-input" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
          <option value="">All courses</option>
          {TRACKS.map((t) => { const items = courses.filter((c) => c.track === t.id); return items.length ? <optgroup key={t.id} label={t.title}>
            {items.map((c) => <option key={c.id} value={c.id}>{String(c.order).padStart(2, '0')} · {c.title}</option>)}
          </optgroup> : null; })}
        </select>
      </div>
      <p className="muted small">{course ? 'Methods this course does not use are hidden.' : 'Counts cover the whole curriculum.'}
        {' '}<strong>New material</strong> draws only exercises you have not completed; <strong>Mixed practice</strong> mixes new and already-completed ones.</p>
    </div>
    {error && <p className="error" role="alert">Could not load your progress: {error} <button className="btn secondary" onClick={() => setRetry((n) => n + 1)}>Try again</button></p>}
    {!activity && !error && <p className="muted" role="status">Loading study modes…</p>}
    {activity && <div className="study-grid">
      {METHODS.filter((m) => counts.get(m.type)?.total && (!course || course.types.includes(m.type))).map((m) => {
        const row = counts.get(m.type)!;
        return <section key={m.type} className="study-card" aria-labelledby={`study-${m.type}`}>
          <h2 id={`study-${m.type}`}><span className="study-icon" aria-hidden="true">{m.icon}</span>{m.label}</h2>
          <p className="eyebrow">{m.method}</p>
          <p className="small">{m.blurb}</p>
          {!course && <p className="muted small">{row.solved}/{row.total} completed</p>}
          <div className="ex-actions">
            <Link className="btn primary inline-button" to={drill(m.type, 'unsolved')}>New material</Link>
            <Link className="btn secondary inline-button" to={drill(m.type, 'any')}>Mixed practice</Link>
          </div>
        </section>;
      })}
    </div>}
    <p className="small study-more"><Link to="/practice">Need more control? Open the full practice builder →</Link></p>
  </div>;
}
