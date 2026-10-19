import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, type CourseSummary, type LearningOverview, type SearchResult } from '../api';
import { METHODS, TRACKS } from '../../../shared/tracks';
import './browse.css';

export function Dashboard() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const trackFilter = TRACKS.some((t) => t.id === params.get('track')) ? params.get('track')! : 'all';
  const chooseTrack = (id: string) => setParams((previous) => { const next = new URLSearchParams(previous); if (id === 'all') next.delete('track'); else next.set('track', id); return next; }, { replace: true });
  const [courses, setCourses] = useState<CourseSummary[] | null>(null);
  const [learning, setLearning] = useState<LearningOverview | null>(null);
  const [error, setError] = useState('');
  const [learningError, setLearningError] = useState('');
  const [reload, setReload] = useState(0);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [searchRetry, setSearchRetry] = useState(0);
  const term = query.trim();

  useEffect(() => {
    let cancelled = false;
    setError('');
    setLearningError('');
    api.courses().then((value) => { if (!cancelled) setCourses(value); })
      .catch((e) => { if (!cancelled) setError(String(e)); });
    api.learning().then((value) => { if (!cancelled) setLearning(value); })
      .catch((e) => { if (!cancelled) setLearningError(String(e)); });
    return () => { cancelled = true; };
  }, [reload]);

  useEffect(() => {
    let cancelled = false;
    setSearchError('');
    if (term.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const timeout = window.setTimeout(() => {
      api.search(term).then((value) => { if (!cancelled) setResults(value); })
        .catch((e) => { if (!cancelled) setSearchError(String(e)); })
        .finally(() => { if (!cancelled) setSearching(false); });
    }, 250);
    return () => { cancelled = true; window.clearTimeout(timeout); };
  }, [term, searchRetry]);

  return (
    <div className="dashboard-page">
      <h1>The CRUD Webapp Developer Path</h1>
      <p className="muted">Build your skills from JavaScript to full-stack applications. Continue a lesson, find a topic, or revisit a skill.</p>
      <div className="dashboard-top">
        <section className="search-panel" aria-labelledby="search-title">
          <label id="search-title" htmlFor="curriculum-search" className="field-label">Search lessons and exercises</label>
          <form className="search-input-row" role="search" onSubmit={(e) => { e.preventDefault(); if (results[0]) navigate(results[0].url); }}>
            <input id="curriculum-search" className="text-input" type="search" placeholder="Try transactions, React forms, or debugging…"
              value={query} onChange={(e) => setQuery(e.target.value)} aria-describedby="search-help" />
            {query && <button type="button" className="btn ghost" onClick={() => setQuery('')}>Clear</button>}
          </form>
          <p id="search-help" className="muted small">Enter at least 2 characters. Exercise results open the exact task.</p>
          <div aria-live="polite" aria-busy={searching}>
            {searching && <p className="muted">Searching the curriculum…</p>}
            {searchError && <p className="error" role="alert">Search failed: {searchError} <button className="btn secondary" onClick={() => setSearchRetry((n) => n + 1)}>Try again</button></p>}
            {!searching && !searchError && term.length >= 2 && !results.length && <p className="muted">No matches for “{term}”. Try a broader topic.</p>}
            {results.length > 0 && <><p className="muted small">{results.length} results</p><ul className="result-list">
              {results.map((result) => <li key={`${result.kind}-${result.url}`}>
                <Link className="search-result" to={result.url}>
                  <span className="eyebrow">{result.kind} · {result.courseTitle}</span>
                  <strong>{result.title}</strong>
                  <span className="muted small">{result.excerpt}</span>
                </Link>
              </li>)}
            </ul></>}
          </div>
        </section>
        {learningError && <p className="error" role="alert">Unable to load your saved learning: {learningError} <button className="btn secondary" onClick={() => setReload((n) => n + 1)}>Try again</button></p>}
        {!learning && !learningError && <p className="muted" role="status">Loading your learning activity…</p>}
        {learning && <div className="dashboard-tools">
          <section className="surface-card resume-card" aria-labelledby="resume-title">
            <h2 id="resume-title">Pick up where you left off</h2>
            {learning.resume ? <>
              <p className="muted small">{learning.resume.courseTitle}</p>
              <h3>{learning.resume.title}</h3>
              <Link className="btn primary inline-button" to={learning.resume.url}>Resume learning</Link>
            </> : <p className="muted">Open a lesson to save your place automatically.</p>}
            <p className="small dashboard-links">
              <Link to="/learning">Skill progress &amp; reviews{learning.reviews.length ? ` (${learning.reviews.length} due)` : ''} →</Link>
              <Link to={learning.reviews.length ? '/practice?mode=daily' : '/practice'}>{learning.reviews.length ? `Daily review (${Math.min(learning.reviews.length, 10)})` : 'Start a practice drill'} →</Link>
              <Link to="/stats">Stats &amp; achievements →</Link>
            </p>
          </section>
          <section className="surface-card bookmarks-card" aria-labelledby="bookmarks-title">
            <h2 id="bookmarks-title">Bookmarked lessons</h2>
            {learning.bookmarks.length ? <ul className="compact-list">
              {learning.bookmarks.slice(0, 5).map((bookmark) => <li key={bookmark.url}>
                <Link to={bookmark.url}>{bookmark.title}</Link>
                <span className="muted small">{bookmark.courseTitle}</span>
              </li>)}
            </ul> : <p className="muted">Use “Bookmark lesson” on any lesson to keep it here.</p>}
            {learning.bookmarks.length > 5 && <Link className="small" to="/learning#bookmarks">View all {learning.bookmarks.length} bookmarks →</Link>}
          </section>
        </div>}
      </div>
      <h2 id="curriculum-title">Explore the curriculum</h2>
      <p className="small dashboard-links"><Link to="/study">Prefer a particular way to learn? Browse study modes →</Link></p>
      {error && <p className="error" role="alert">Failed to load courses: {error} <button className="btn secondary" onClick={() => setReload((n) => n + 1)}>Try again</button></p>}
      {!courses && !error && <p className="muted" role="status">Loading courses…</p>}
      {courses?.length === 0 && <p className="muted">No courses are available yet.</p>}
      {courses && courses.length > 0 && <nav className="track-nav" aria-label="Curriculum sections">
        {[{ id: 'all', title: 'All sections', count: courses.length }, ...TRACKS.map((t) => ({ id: t.id, title: t.title, count: courses.filter((c) => c.track === t.id).length }))]
          .filter((t) => t.count).map((t) => <button key={t.id} type="button" className={`chip${trackFilter === t.id ? ' picked' : ''}`} aria-pressed={trackFilter === t.id}
            onClick={() => chooseTrack(t.id)}>{t.title} <span className="muted">{t.count}</span></button>)}
      </nav>}
      {courses && courses.length > 0 && TRACKS.filter((t) => trackFilter === 'all' || t.id === trackFilter)
        .map((t) => ({ ...t, items: courses.filter((c) => c.track === t.id) }))
        .filter((group) => group.items.length).map((group) => {
        const solved = group.items.reduce((sum, c) => sum + c.solved, 0);
        const total = group.items.reduce((sum, c) => sum + c.total, 0);
        return <section key={group.id} className="course-group" aria-label={group.title}>
        <h3 className="course-group-title">{group.title} <span className="muted small">{group.help} · {group.items.length} {group.items.length === 1 ? 'course' : 'courses'} · {solved}/{total} completed</span></h3>
        <div className="course-grid">
          {group.items.map((c) => {
            const pct = c.total ? Math.round((c.solved / c.total) * 100) : 0;
            return <Link key={c.id} to={`/course/${c.id}`} className="course-card">
              <div className="course-num">{String(c.order).padStart(2, '0')}</div>
              <div className="course-body">
                <h3>{c.title}</h3><p>{c.description}</p>
                <div className="progress-row">
                  <span className="xpbar wide" aria-hidden="true"><span className="xpfill" style={{ width: `${pct}%` }} /></span>
                  <span className="muted small">{c.solved}/{c.total} completed · {c.moduleCount} {c.moduleCount === 1 ? 'module' : 'modules'}</span>
                </div>
                <MethodIcons types={c.types} />
              </div>
            </Link>;
          })}
        </div>
      </section>; })}
    </div>
  );
}

/** Compact row of icons for the teaching methods a course or lesson uses. */
export function MethodIcons({ types }: { types?: string[] }) {
  const methods = METHODS.filter((m) => types?.includes(m.type));
  if (!methods.length) return null;
  return <span className="method-icons" role="img" aria-label={`Formats: ${methods.map((m) => m.label).join(', ')}`}>
    {methods.map((m) => <span key={m.type} title={m.label} aria-hidden="true">{m.icon}</span>)}
  </span>;
}
