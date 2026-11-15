import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, errMsg, type CourseSummary, type KeyIdeaTrack, type LearningOverview, type PathOverview, type SearchResult } from '../api';
import { KeyIdeasPanel } from '../components/KeyIdeas';
import { useTitle } from '../title';
import { METHODS, TRACKS } from '../../../shared/tracks';
import './browse.css';

/** The server returns at most this many search results. */
const SEARCH_CAP = 60;
/** In the "All sections" view each track shows this many course cards until expanded. */
const COURSE_CARD_CAP = 6;
/** Courses whose track this build does not know still get a section (they used to disappear). */
const OTHER_TRACK = { id: 'other', title: 'Other courses', help: 'Courses not placed in a section yet.' };
const inGroup = (course: CourseSummary, id: string) => id === OTHER_TRACK.id ? !TRACKS.some((t) => t.id === course.track) : course.track === id;
/** The Continue shelf lists this many started courses, most recently worked on first. */
const CONTINUE_CAP = 4;

type SearchState = { term: string; items: SearchResult[]; error: string };

/** The course catalog (/courses): search, the Continue shelf and path card, then every course by track. Today (/) is the home screen. */
export function Dashboard() {
  useTitle('Courses');
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const trackFilter = [...TRACKS, OTHER_TRACK].some((t) => t.id === params.get('track')) ? params.get('track')! : 'all';
  const chooseTrack = (id: string) => setParams((previous) => { const next = new URLSearchParams(previous); if (id === 'all') next.delete('track'); else next.set('track', id); return next; }, { replace: true });
  const [courses, setCourses] = useState<CourseSummary[] | null>(null);
  const [learning, setLearning] = useState<LearningOverview | null>(null);
  const [ideaTracks, setIdeaTracks] = useState<KeyIdeaTrack[]>([]);
  const [error, setError] = useState('');
  const [learningError, setLearningError] = useState('');
  const [reload, setReload] = useState(0);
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
    // Key ideas per section are optional context.
    api.keyIdeas().then((value) => { if (!cancelled) setIdeaTracks(value.tracks); }).catch(() => { /* optional */ });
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
      <h1>Courses</h1>
      <p className="muted">From JavaScript to full-stack CRUD applications. Your daily queue is on <Link to="/">Today</Link>; press {navigator.platform?.includes('Mac') ? '⌘K' : 'Ctrl+K'} to search from anywhere.</p>
      <div className="dashboard-top">
        <section className="search-panel" aria-labelledby="search-title">
          <label id="search-title" htmlFor="curriculum-search" className="field-label">Search courses, lessons and exercises</label>
          <form className="search-input-row" role="search" onSubmit={(e) => { e.preventDefault(); if (searchReady && results[0]) navigate(results[0].url); }}>
            <input id="curriculum-search" ref={searchInput} className="text-input" type="search" placeholder="e.g. transactions, React forms"
              value={query} onChange={(e) => setQuery(e.target.value)} aria-describedby="search-help" />
            {query && <button type="button" className="btn ghost" onClick={() => { setQuery(''); searchInput.current?.focus(); }}>Clear</button>}
          </form>
          <p id="search-help" className="muted small">Enter at least 2 characters. Words match from their start, so “map” finds map and mapping, not sitemap.</p>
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
          {/* P3-28: this is the lesson you opened last, so it says so; "what next" lives on Today. */}
          {learning.resume && <section className="surface-card resume-card" aria-labelledby="resume-title">
            <h2 id="resume-title">Last visited</h2>
            <p className="muted small">{learning.resume.courseTitle}</p>
            <h3>{learning.resume.title}</h3>
            <Link className="btn secondary inline-button" to={learning.resume.url}>Open it again</Link>
            <p className="small dashboard-links">
              <Link to="/">Today's queue{learning.reviewGroups?.length ? ` (${learning.reviewGroups.length} due)` : ''} →</Link>
              <Link to="/progress/learning">Skills &amp; reviews →</Link>
            </p>
          </section>}
          <section className={`surface-card bookmarks-card${learning.bookmarks.length ? '' : ' is-empty'}`} aria-labelledby="bookmarks-title">
            <h2 id="bookmarks-title">Bookmarked lessons</h2>
            {learning.bookmarks.length ? <ul className="compact-list">
              {learning.bookmarks.slice(0, 5).map((bookmark) => <li key={bookmark.url}>
                <Link to={bookmark.url}>{bookmark.title}</Link>
                <span className="muted small">{bookmark.courseTitle}</span>
              </li>)}
            </ul> : <p className="muted">Use “Bookmark lesson” on any lesson to keep it here.</p>}
            {learning.bookmarks.length > 5 && <Link className="small" to="/progress/learning#bookmarks">View all {learning.bookmarks.length} bookmarks →</Link>}
          </section>
        </div>}
        <PathShelf reload={reload} />
      </div>
      <h2 id="curriculum-title">Explore the curriculum</h2>
      <p className="small dashboard-links"><Link to="/practice">Prefer a particular way to learn? Practice by format →</Link></p>
      {error && <p className="error" role="alert">Failed to load courses: {error} <button className="btn secondary" onClick={() => setReload((n) => n + 1)}>Try again</button></p>}
      {!courses && !error && <p className="muted" role="status">Loading courses…</p>}
      {courses?.length === 0 && <p className="muted">No courses are available yet.</p>}
      {courses && courses.length > 0 && <nav ref={trackNav} className="track-nav" aria-label="Curriculum sections">
        {[{ id: 'all', title: 'All sections', count: courses.length }, ...[...TRACKS, OTHER_TRACK].map((t) => ({ id: t.id, title: t.title, count: courses.filter((c) => inGroup(c, t.id)).length }))]
          .filter((t) => t.count).map((t) => <button key={t.id} type="button" className={`chip${trackFilter === t.id ? ' picked' : ''}`} aria-pressed={trackFilter === t.id}
            onClick={() => chooseTrack(t.id)}>{t.title} <span className="muted">{t.count}</span></button>)}
      </nav>}
      {courses && courses.length > 0 && [...TRACKS, OTHER_TRACK].filter((t) => trackFilter === 'all' || t.id === trackFilter)
        .map((t) => ({ ...t, items: courses.filter((c) => inGroup(c, t.id)) }))
        .filter((group) => group.items.length).map((group) => {
        const solved = group.items.reduce((sum, c) => sum + c.solved, 0);
        const total = group.items.reduce((sum, c) => sum + c.total, 0);
        const cappable = trackFilter === 'all' && group.items.length > COURSE_CARD_CAP;
        const expanded = expandedTracks.includes(group.id);
        const shown = cappable && !expanded ? group.items.slice(0, COURSE_CARD_CAP) : group.items;
        return <section key={group.id} className="course-group" aria-label={group.title}>
        <h3 className="course-group-title">{group.title} <span className="muted small">{group.help} · {group.items.length} {group.items.length === 1 ? 'course' : 'courses'} · {solved.toLocaleString()}/{total.toLocaleString()} completed</span></h3>
        {(() => { const ideas = ideaTracks.find((t) => t.track === group.id)?.ideas ?? []; return ideas.length ? <KeyIdeasPanel id={`ideas-${group.id}`} ideas={ideas} level={4} title={`Key ideas: ${group.title}`} /> : null; })()}
        <div className="course-grid">
          {shown.map((c) => {
            // C4: progress is counted in lessons learned; the exercise count stays as detail.
            const pct = c.lessonsTotal ? Math.round(((c.lessonsDone ?? 0) / c.lessonsTotal) * 100) : c.total ? Math.round((c.solved / c.total) * 100) : 0;
            return <Link key={c.id} to={`/course/${c.id}`} className="course-card">
              <div className="course-num">{String(c.order).padStart(2, '0')}</div>
              <div className="course-body">
                <h4>{c.title}</h4><p>{c.description}</p>
                <div className="progress-row">
                  <span className="xpbar wide" aria-hidden="true"><span className="xpfill" style={{ width: `${pct}%` }} /></span>
                  <span className="muted small">{c.complete ? 'Complete ✓ · ' : ''}{c.lessonsTotal ? `${c.lessonsDone ?? 0}/${c.lessonsTotal} lessons` : `${c.solved.toLocaleString()}/${c.total.toLocaleString()} completed`} · {c.solved.toLocaleString()}/{c.total.toLocaleString()} exercises · {c.moduleCount} {c.moduleCount === 1 ? 'module' : 'modules'}</span>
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

/**
 * The "Continue" shelf (every started course with its next lesson) and the path card (pick a role-based
 * path, see its progress and the next course on it). Optional context: it renders nothing until loaded
 * and stays hidden if the request fails. The chosen path is remembered in this browser (see getChosenPath).
 */
function PathShelf({ reload }: { reload: number }) {
  const [data, setData] = useState<PathOverview | null>(null);
  const [version, setVersion] = useState(0);
  const [chooseError, setChooseError] = useState('');
  useEffect(() => {
    let cancelled = false;
    api.path().then((value) => { if (!cancelled) setData(value); })
      .catch(() => { if (!cancelled) setData(null); });
    return () => { cancelled = true; };
  }, [reload, version]);
  if (!data) return null;

  // The choice is stored on the server, so it follows exports and other devices.
  const choose = (id: string) => { setChooseError(''); api.choosePath(id).then(() => setVersion((n) => n + 1), (e) => setChooseError(errMsg(e))); };
  const active = data.paths.find((p) => p.id === data.effectivePathId) ?? data.paths[0];
  const following = Boolean(data.chosenPathId);
  const shown = data.inProgress.slice(0, CONTINUE_CAP);
  const hidden = data.inProgress.length - shown.length;
  const rec = data.recommendation;
  const pathDone = active && active.requiredTotal > 0 && active.requiredDone >= active.requiredTotal;
  // C4: path progress is shown in lessons, so it moves from the first day instead of reading 0/28 courses for a month.
  const pct = active?.lessonsTotal ? Math.round(((active.lessonsDone ?? 0) / active.lessonsTotal) * 100) : active?.requiredTotal ? Math.round((active.requiredDone / active.requiredTotal) * 100) : 0;

  return <div className="path-row">
    {shown.length > 0 && <section className="surface-card continue-card" aria-labelledby="continue-title">
      <h2 id="continue-title">Continue <span className="muted small">{data.inProgress.length} {data.inProgress.length === 1 ? 'course' : 'courses'} in progress</span></h2>
      <ul className="continue-list">
        {shown.map((item) => <li key={item.id}>
          <Link className="continue-item" to={item.nextLesson.url}>
            <span className="eyebrow">{item.title}</span>
            <strong>{item.nextLesson.title}</strong>
            <span className="progress-row">
              <span className="xpbar wide" aria-hidden="true"><span className="xpfill" style={{ width: `${item.lessonsTotal ? Math.round(((item.lessonsDone ?? 0) / item.lessonsTotal) * 100) : 0}%` }} /></span>
              <span className="muted small">{item.lessonsDone ?? 0}/{item.lessonsTotal ?? 0} lessons · {item.lessonsLeft} {item.lessonsLeft === 1 ? 'lesson' : 'lessons'} left</span>
            </span>
          </Link>
        </li>)}
      </ul>
      {hidden > 0 && <p className="muted small">+{hidden} more started. <Link to="/progress">See all started courses →</Link></p>}
    </section>}
    {active && <section className="surface-card path-card" aria-labelledby="path-title">
      <h2 id="path-title">{following ? 'Your path' : 'Choose a path'}</h2>
      {!following && <p className="muted small">Not sure where to go next? Follow a path and the app will line up your next course. The suggested one covers the whole road to a mid-level role.</p>}
      <div className="path-picker">
        <label className="field-label" htmlFor="path-picker">Learning path</label>
        <select id="path-picker" className="text-input" value={active.id} onChange={(e) => choose(e.target.value)}>
          {data.paths.map((p) => <option key={p.id} value={p.id}>{p.title}{!following && p.id === active.id ? ' (suggested)' : ''}</option>)}
        </select>
        {!following && <button type="button" className="btn secondary" onClick={() => choose(active.id)}>Follow this path</button>}
      </div>
      {chooseError && <p className="error small" role="alert">Could not save the path: {chooseError}</p>}
      <p className="muted small path-blurb">{active.blurb} <strong>For:</strong> {active.audience} About {active.estWeeks} weeks.</p>
      {active.requiredTotal > 0 ? <div className="progress-row">
        <span className="xpbar wide" aria-hidden="true"><span className="xpfill" style={{ width: `${pct}%` }} /></span>
        <span className="muted small">{active.lessonsTotal ? `${(active.lessonsDone ?? 0).toLocaleString()}/${active.lessonsTotal.toLocaleString()} lessons · ` : ''}{active.requiredDone}/{active.requiredTotal} courses completed</span>
      </div> : <p className="muted small">None of this path's courses are available yet.</p>}
      {rec && <div className="path-next">
        <span className="eyebrow">{rec.reason === 'path' ? 'Next up on this path' : pathDone ? 'Path complete ✓ · suggested next' : 'Suggested next'}</span>
        <Link className="path-next-link" to={rec.lesson?.url ?? rec.course.url}><strong>{rec.course.title}</strong> →</Link>
        <span className="muted small">{rec.course.lessonsTotal ? `${rec.course.lessonsDone ?? 0}/${rec.course.lessonsTotal} lessons` : `${rec.course.total.toLocaleString()} exercises`}{rec.note ? ` · ${rec.note}` : ''}</span>
        {rec.unmetPrereqs.length > 0 && <span className="muted small">Best after: {rec.unmetPrereqs.map((p, i) => <span key={p.id}>{i > 0 && ', '}<Link to={`/course/${p.id}`}>{p.title}</Link></span>)}</span>}
      </div>}
      {!rec && <p className="path-next"><strong>Every course is complete ✓</strong></p>}
      <details className="path-steps">
        <summary>All {active.steps.length} courses on this path</summary>
        <ol>
          {active.steps.map((step) => <li key={step.courseId} className={step.complete ? 'done' : undefined}>
            {step.available ? <Link to={`/course/${step.courseId}`}>{step.title}</Link> : <span className="muted">{step.title}</span>}
            {step.complete && <span className="path-tag done"> ✓ complete</span>}
            {step.available && !step.complete && step.solved > 0 && <span className="path-tag"> in progress</span>}
            {step.optional && <span className="path-tag"> optional</span>}
            {!step.available && <span className="path-tag"> coming soon</span>}
            {step.note && <span className="muted small path-note">{step.note}</span>}
          </li>)}
        </ol>
      </details>
    </section>}
  </div>;
}

/** Compact row of icons for the teaching methods a course or lesson uses. */
export function MethodIcons({ types }: { types?: string[] }) {
  const methods = METHODS.filter((m) => types?.includes(m.type));
  if (!methods.length) return null;
  return <span className="method-icons" role="img" aria-label={`Formats: ${methods.map((m) => m.label).join(', ')}`}>
    {methods.map((m) => <span key={m.type} title={m.label} aria-hidden="true">{m.icon}</span>)}
  </span>;
}
