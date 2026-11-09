import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, errMsg, type CourseSummary, type LearningOverview, type SearchResult } from '../api';
import { useTitle } from '../title';
import { METHODS, TRACKS } from '../../../shared/tracks';
import { DailyGoal } from '../components/DailyGoal';
import './browse.css';

/** The server returns at most this many search results. */
const SEARCH_CAP = 60;
/** In the "All sections" view each track shows this many course cards until expanded. */
const COURSE_CARD_CAP = 6;

type SearchState = { term: string; items: SearchResult[]; error: string };

export function Dashboard() {
  useTitle();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const trackFilter = TRACKS.some((t) => t.id === params.get('track')) ? params.get('track')! : 'all';
  const chooseTrack = (id: string) => setParams((previous) => { const next = new URLSearchParams(previous); if (id === 'all') next.delete('track'); else next.set('track', id); return next; }, { replace: true });
  const [courses, setCourses] = useState<CourseSummary[] | null>(null);
  const [learning, setLearning] = useState<LearningOverview | null>(null);
  const [error, setError] = useState('');
  const [learningError, setLearningError] = useState('');
  const [reload, setReload] = useState(0);
  const [startUrl, setStartUrl] = useState('');
  const [expandedTracks, setExpandedTracks] = useState<string[]>([]);
  const toggleTrack = (id: string) => setExpandedTracks((previous) => previous.includes(id) ? previous.filter((t) => t !== id) : [...previous, id]);

  // The search box mirrors ?q= (replace-style) so Back restores the query and its results.
  // The input stays bound to local state: router updates land a tick later and would move the caret.
  const urlQuery = params.get('q') ?? '';
  const [query, setQueryState] = useState(urlQuery);
  const pendingWrites = useRef<string[]>([]);
  const setQuery = (value: string) => {
    setQueryState(value);
    pendingWrites.current.push(value);
    setParams((previous) => { const next = new URLSearchParams(previous); if (value) next.set('q', value); else next.delete('q'); return next; }, { replace: true });
  };
  useEffect(() => {
    const index = pendingWrites.current.indexOf(urlQuery);
    if (index >= 0) { pendingWrites.current.splice(0, index + 1); return; }
    // The URL changed from outside (e.g. the Courses nav link): follow it.
    pendingWrites.current = [];
    setQueryState(urlQuery);
  }, [urlQuery]);

  const searchInput = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState<SearchState | null>(null);
  const [searchRetry, setSearchRetry] = useState(0);
  const term = query.trim();
  // Results are only shown (and Enter only navigates) when they belong to the current term.
  const current = search && search.term === term ? search : null;
  const searchReady = Boolean(current);
  const results = current ? current.items : [];
  const searchError = current ? current.error : '';
  const searching = term.length >= 2 && !searchReady;
  const searchNow = useRef(term.length >= 2); // A query restored from the URL runs without the typing debounce.

  const trackNav = useRef<HTMLElement>(null);

  useEffect(() => {
    let cancelled = false;
    setError('');
    setLearningError('');
    api.courses().then((value) => { if (!cancelled) setCourses(value); })
      .catch((e) => { if (!cancelled) setError(errMsg(e)); });
    api.learning().then((value) => { if (!cancelled) setLearning(value); })
      .catch((e) => { if (!cancelled) setLearningError(errMsg(e)); });
    return () => { cancelled = true; };
  }, [reload]);

  useEffect(() => {
    let cancelled = false;
    setSearch(null);
    if (term.length < 2) return;
    const delay = searchNow.current ? 0 : 250;
    searchNow.current = false;
    const timeout = window.setTimeout(() => {
      api.search(term).then((value) => { if (!cancelled) setSearch({ term, items: value, error: '' }); })
        .catch((e) => { if (!cancelled) setSearch({ term, items: [], error: errMsg(e) }); });
    }, delay);
    return () => { cancelled = true; window.clearTimeout(timeout); };
  }, [term, searchRetry]);

  const firstCourse = courses?.length ? [...courses].sort((a, b) => a.order - b.order)[0] : undefined;
  const needsStart = Boolean(learning && !learning.resume);
  // New learners get a direct link to the very first lesson instead of an empty resume card.
  useEffect(() => {
    if (!needsStart || !firstCourse) return;
    let cancelled = false;
    api.course(firstCourse.id).then((detail) => {
      const first = detail.modules.find((m) => m.lessons.length);
      if (!cancelled && first) setStartUrl(`/lesson/${detail.id}/${first.id}/${first.lessons[0].id}`);
    }).catch(() => { /* The button falls back to the course page. */ });
    return () => { cancelled = true; };
  }, [needsStart, firstCourse?.id]);

  // Keep the picked track chip visible in the swipeable row. Only the row scrolls, never the page.
  useEffect(() => {
    const nav = trackNav.current;
    const chip = nav?.querySelector<HTMLElement>('.chip.picked');
    if (!nav || !chip || nav.scrollWidth <= nav.clientWidth) return;
    const row = nav.getBoundingClientRect();
    const box = chip.getBoundingClientRect();
    if (box.left < row.left) nav.scrollLeft -= row.left - box.left + 6;
    else if (box.right > row.right) nav.scrollLeft += box.right - row.right + 6;
  }, [trackFilter, Boolean(courses?.length)]);

  return (
    <div className="dashboard-page">
      <h1>The CRUD Webapp Developer Path</h1>
      <p className="muted">Build your skills from JavaScript to full-stack applications. Continue a lesson, find a topic, or revisit a skill.</p>
      <div className="dashboard-top">
        <section className="search-panel" aria-labelledby="search-title">
          <label id="search-title" htmlFor="curriculum-search" className="field-label">Search lessons and exercises</label>
          <form className="search-input-row" role="search" onSubmit={(e) => { e.preventDefault(); if (searchReady && results[0]) navigate(results[0].url); }}>
            <input id="curriculum-search" ref={searchInput} className="text-input" type="search" placeholder="e.g. transactions, React forms"
              value={query} onChange={(e) => setQuery(e.target.value)} aria-describedby="search-help" />
            {query && <button type="button" className="btn ghost" onClick={() => { setQuery(''); searchInput.current?.focus(); }}>Clear</button>}
          </form>
          <p id="search-help" className="muted small">Enter at least 2 characters. Exercise results open the exact task.</p>
          <div aria-live="polite" aria-busy={searching}>
            {searching && <p className="muted">Searching the curriculum…</p>}
            {searchReady && !searchError && !results.length && <p className="muted">No matches for “{term}”. Try a broader topic.</p>}
            {results.length > 0 && <p className="muted small">{results.length >= SEARCH_CAP ? `Top ${SEARCH_CAP} matches` : `${results.length} ${results.length === 1 ? 'result' : 'results'}`}</p>}
          </div>
          {searchError && <p className="error" role="alert">Search failed: {searchError} <button className="btn secondary" onClick={() => setSearchRetry((n) => n + 1)}>Try again</button></p>}
          {results.length > 0 && <ul className="result-list">
            {results.map((result) => <li key={`${result.kind}-${result.url}`}>
              <Link className="search-result" to={result.url}>
                <span className="eyebrow">{result.kind} · {result.courseTitle}</span>
                <strong>{result.title}</strong>
                <span className="muted small">{result.excerpt}</span>
              </Link>
            </li>)}
          </ul>}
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
            </> : <>
              <p className="muted">New here? Begin with the first lesson. Your place is saved automatically as you go.</p>
              {firstCourse && <Link className="btn primary inline-button" to={startUrl || `/course/${firstCourse.id}`}>Start with {firstCourse.title} →</Link>}
            </>}
            <p className="small dashboard-links">
              <Link to="/learning">Skill progress &amp; reviews{learning.reviews.length ? ` (${learning.reviews.length} due)` : ''} →</Link>
              <Link to={learning.reviews.length ? '/practice?mode=daily&start=1' : '/practice'}>{learning.reviews.length ? `Daily review (${Math.min(learning.reviews.length, 10)})` : 'Start a practice drill'} →</Link>
              <Link to="/stats">Stats &amp; achievements →</Link>
              <Link to="/notes">My notes →</Link>
            </p>
            <DailyGoal />
          </section>
          <section className={`surface-card bookmarks-card${learning.bookmarks.length ? '' : ' is-empty'}`} aria-labelledby="bookmarks-title">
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
      {courses && courses.length > 0 && <nav ref={trackNav} className="track-nav" aria-label="Curriculum sections">
        {[{ id: 'all', title: 'All sections', count: courses.length }, ...TRACKS.map((t) => ({ id: t.id, title: t.title, count: courses.filter((c) => c.track === t.id).length }))]
          .filter((t) => t.count).map((t) => <button key={t.id} type="button" className={`chip${trackFilter === t.id ? ' picked' : ''}`} aria-pressed={trackFilter === t.id}
            onClick={() => chooseTrack(t.id)}>{t.title} <span className="muted">{t.count}</span></button>)}
      </nav>}
      {courses && courses.length > 0 && TRACKS.filter((t) => trackFilter === 'all' || t.id === trackFilter)
        .map((t) => ({ ...t, items: courses.filter((c) => c.track === t.id) }))
        .filter((group) => group.items.length).map((group) => {
        const solved = group.items.reduce((sum, c) => sum + c.solved, 0);
        const total = group.items.reduce((sum, c) => sum + c.total, 0);
        const cappable = trackFilter === 'all' && group.items.length > COURSE_CARD_CAP;
        const expanded = expandedTracks.includes(group.id);
        const shown = cappable && !expanded ? group.items.slice(0, COURSE_CARD_CAP) : group.items;
        return <section key={group.id} className="course-group" aria-label={group.title}>
        <h3 className="course-group-title">{group.title} <span className="muted small">{group.help} · {group.items.length} {group.items.length === 1 ? 'course' : 'courses'} · {solved.toLocaleString()}/{total.toLocaleString()} completed</span></h3>
        <div className="course-grid">
          {shown.map((c) => {
            const pct = c.total ? Math.round((c.solved / c.total) * 100) : 0;
            return <Link key={c.id} to={`/course/${c.id}`} className="course-card">
              <div className="course-num">{String(c.order).padStart(2, '0')}</div>
              <div className="course-body">
                <h4>{c.title}</h4><p>{c.description}</p>
                <div className="progress-row">
                  <span className="xpbar wide" aria-hidden="true"><span className="xpfill" style={{ width: `${pct}%` }} /></span>
                  <span className="muted small">{c.solved.toLocaleString()}/{c.total.toLocaleString()} completed · {c.moduleCount} {c.moduleCount === 1 ? 'module' : 'modules'}</span>
                </div>
                <MethodIcons types={c.types} />
              </div>
            </Link>;
          })}
        </div>
        {cappable && <p className="course-more"><button type="button" className="btn secondary" aria-expanded={expanded} onClick={() => toggleTrack(group.id)}>{expanded ? 'Show fewer courses' : `Show all ${group.items.length} courses →`}</button></p>}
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
