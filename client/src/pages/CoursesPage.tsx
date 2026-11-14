import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, errMsg, type CourseSummary, type Profile } from '../api';
import { useTitle } from '../title';
import { CORE_PHASES, PATHS, TRACKS } from '../../../shared/tracks';
import { ProgressRing, timeLeft } from '../components/CourseBits';
import './browse.css';

type CourseState = 'done' | 'progress' | 'new';

const stateOf = (c: CourseSummary): CourseState =>
  c.lessons > 0 && c.lessonsDone >= c.lessons ? 'done' : c.lessonsDone > 0 || c.coreSolved > 0 ? 'progress' : 'new';
const STATE_LABEL: Record<CourseState, string> = { done: 'Done', progress: 'In progress', new: 'Not started' };
const extraOf = (c: CourseSummary) => Math.max(0, c.total - c.coreTotal);

export function CoursesPage() {
  useTitle('Path');
  const [params] = useSearchParams();
  const trackParam = params.get('track') ?? '';
  const [courses, setCourses] = useState<CourseSummary[] | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [expanded, setExpanded] = useState<string[]>(() => (trackParam && trackParam !== 'core' ? [trackParam] : []));
  const toggleShelf = (id: string) => setExpanded((previous) => previous.includes(id) ? previous.filter((t) => t !== id) : [...previous, id]);

  // Search lives in the top bar palette (Ctrl+K or /). An old /courses?q=… link opens it with that query (see App.tsx).

  useEffect(() => {
    let cancelled = false;
    setError('');
    api.courses().then((value) => { if (!cancelled) setCourses(value); })
      .catch((e) => { if (!cancelled) setError(errMsg(e)); });
    api.profile().then((value) => { if (!cancelled) setProfile(value.profile); }).catch(() => { /* Shelf order falls back to the default. */ });
    return () => { cancelled = true; };
  }, [reload]);

  // ?track=<id> (from links elsewhere): open that shelf and bring it into view once the courses are in.
  useEffect(() => {
    if (!courses || !trackParam) return;
    if (trackParam !== 'core') setExpanded((previous) => previous.includes(trackParam) ? previous : [...previous, trackParam]);
    const frame = requestAnimationFrame(() => {
      const target = document.getElementById(trackParam === 'core' ? 'core-path' : `shelf-${trackParam}`);
      if (!target) return;
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    });
    return () => cancelAnimationFrame(frame);
  }, [courses, trackParam]);

  // Archived courses leave the roadmap and shelves; the Archive page lists them.
  const active = useMemo(() => courses?.filter((c) => !c.archived) ?? null, [courses]);
  const archivedCount = (courses?.length ?? 0) - (active?.length ?? 0);
  const byId = useMemo(() => new Map((active ?? []).map((c) => [c.id, c])), [active]);

  // Shelves: every track except the core path. A chosen goal puts the tracks holding its courses first.
  const shelves = useMemo(() => {
    const courses = active;
    if (!courses) return [];
    const goalCourses = PATHS.find((p) => p.id === profile?.goal)?.courses ?? [];
    const rank = (trackId: string) => {
      const hits = goalCourses.map((id, i) => (byId.get(id)?.track === trackId ? i : -1)).filter((i) => i >= 0);
      return hits.length ? Math.min(...hits) : Number.POSITIVE_INFINITY;
    };
    return TRACKS.filter((t) => t.id !== 'core')
      .map((t, index) => ({ ...t, index, rank: rank(t.id), items: courses.filter((c) => c.track === t.id).sort((a, b) => a.order - b.order) }))
      .filter((shelf) => shelf.items.length)
      .sort((a, b) => a.rank - b.rank || a.index - b.index);
  }, [active, profile?.goal, byId]);
  const goalPath = PATHS.find((p) => p.id === profile?.goal && p.courses.length);

  // Courses on the core path that CORE_PHASES does not name still appear, in a final phase.
  const phases = useMemo(() => {
    const courses = active;
    if (!courses) return [];
    const named = new Set(CORE_PHASES.flatMap((p) => p.lanes.flatMap((l) => l.courses)));
    const unplaced = courses.filter((c) => c.track === 'core' && !named.has(c.id)).sort((a, b) => a.order - b.order).map((c) => c.id);
    const all = unplaced.length ? [...CORE_PHASES, { title: 'More core courses', help: 'Also on the core path.', lanes: [{ courses: unplaced }] }] : CORE_PHASES;
    return all.map((phase) => ({ ...phase, lanes: phase.lanes.map((lane) => ({ ...lane, items: lane.courses.map((id) => byId.get(id)).filter((c): c is CourseSummary => Boolean(c)) })).filter((lane) => lane.items.length) }))
      .filter((phase) => phase.lanes.length);
  }, [active, byId]);
  const coreCourses = phases.flatMap((p) => p.lanes.flatMap((l) => l.items));
  const coreDone = coreCourses.filter((c) => stateOf(c) === 'done').length;
  // The one course to highlight: the first on the path that is not done (the path is taken in order).
  const focusCourse = coreCourses.find((c) => stateOf(c) !== 'done');

  return (
    <div className="courses-page">
      <header className="courses-head">
        <div className="courses-title">
          <h1>Your path</h1>
          <p className="muted">The core path takes you from JavaScript to full-stack CRUD. The shelves below go deeper.</p>
        </div>
      </header>

      {error && <p className="error" role="alert">Failed to load courses: {error} <button className="btn secondary" onClick={() => setReload((n) => n + 1)}>Try again</button></p>}
      {!courses && !error && <p className="muted" role="status">Loading courses…</p>}
      {courses?.length === 0 && <p className="muted">No courses are available yet.</p>}

      {phases.length > 0 && <section id="core-path" className="roadmap" aria-labelledby="core-path-title">
        <div className="roadmap-head">
          <h2 id="core-path-title">Core path</h2>
          <span className="muted small">{coreDone} of {coreCourses.length} courses done · take the phases in order</span>
        </div>
        <ol className="roadmap-phases">
          {phases.map((phase, pi) => <li key={phase.title} className={`roadmap-phase lanes-${phase.lanes.length}`}>
            <div className="phase-head">
              <span className="phase-num" aria-hidden="true">{pi + 1}</span>
              <div>
                <h3>{phase.title}</h3>
                <p className="muted small">{phase.help}</p>
              </div>
            </div>
            <div className="phase-lanes">
              {phase.lanes.map((lane, li) => <div key={lane.title ?? li} className="roadmap-lane">
                {lane.title && <p className="lane-title">{lane.title}</p>}
                <ol className="lane-nodes">
                  {lane.items.map((c) => {
                    const state = stateOf(c);
                    return <li key={c.id}>
                      <Link to={`/course/${c.id}`} className={`roadmap-node is-${state}${c === focusCourse ? ' is-next' : ''}`}
                        aria-label={`${c.order}. ${c.title}: ${STATE_LABEL[state]}, ${c.coreSolved} of ${c.coreTotal} core exercises${c === focusCourse && state === 'new' ? ', start here' : ''}`}>
                        <ProgressRing value={state === 'done' ? 1 : c.coreSolved} max={state === 'done' ? 1 : c.coreTotal} size={34} stroke={3.5}>
                          {state === 'done' ? '✓' : c.order}
                        </ProgressRing>
                        <span className="node-body" aria-hidden="true">
                          <span className="node-title">{c.title}</span>
                          <span className="node-meta">{c === focusCourse ? <strong className="node-next">{state === 'new' ? 'Start here' : 'In progress'}</strong> : STATE_LABEL[state]}{state !== 'done' && c.coreTotal > 0 && <> · {c.coreSolved}/{c.coreTotal}</>}</span>
                        </span>
                      </Link>
                    </li>;
                  })}
                </ol>
              </div>)}
            </div>
          </li>)}
        </ol>
      </section>}

      {shelves.length > 0 && <section className="shelves" aria-labelledby="shelves-title">
        <div className="roadmap-head">
          <h2 id="shelves-title">More tracks</h2>
          {goalPath && <span className="muted small">Ordered for your goal: {goalPath.title.toLowerCase()}.</span>}
        </div>
        {shelves.map((shelf) => {
          const open = expanded.includes(shelf.id);
          const coreSolved = shelf.items.reduce((sum, c) => sum + c.coreSolved, 0);
          const coreTotal = shelf.items.reduce((sum, c) => sum + c.coreTotal, 0);
          const pct = coreTotal ? Math.round((coreSolved / coreTotal) * 100) : 0;
          const panelId = `shelf-panel-${shelf.id}`;
          return <section key={shelf.id} id={`shelf-${shelf.id}`} className={`shelf${open ? ' open' : ''}`} aria-labelledby={`shelf-title-${shelf.id}`}>
            <h3 className="shelf-heading" id={`shelf-title-${shelf.id}`}>
              <button type="button" className="shelf-toggle" aria-expanded={open} aria-controls={panelId} onClick={() => toggleShelf(shelf.id)}>
                <span className="shelf-chevron" aria-hidden="true">▸</span>
                <span className="shelf-text">
                  <span className="shelf-title">{shelf.title}{goalPath && Number.isFinite(shelf.rank) && <span className="shelf-badge">For your goal</span>}</span>
                  <span className="shelf-help muted small">{shelf.help}</span>
                </span>
                <span className="shelf-meta small">
                  <span className="muted">{shelf.items.length} {shelf.items.length === 1 ? 'course' : 'courses'}</span>
                  <span className="xpbar" aria-hidden="true"><span className="xpfill" style={{ width: `${pct}%` }} /></span>
                  <span className="muted">{coreSolved.toLocaleString()}/{coreTotal.toLocaleString()}</span>
                </span>
              </button>
            </h3>
            <div id={panelId} className="course-grid" hidden={!open}>
              {open && shelf.items.map((c) => <CourseCard key={c.id} course={c} />)}
            </div>
          </section>;
        })}
      </section>}

      {archivedCount > 0 && <section className="archive-link" aria-labelledby="archive-link-title">
        <h2 id="archive-link-title">Archive</h2>
        <p className="muted small">{archivedCount} {archivedCount === 1 ? 'course has' : 'courses have'} moved off the path. They still open, and your progress in them is kept.</p>
        <Link className="btn secondary inline-button" to="/archive">Browse the archive</Link>
      </section>}
    </div>
  );
}

/** /archive: courses that left the guided path. Still fully usable; Today and the path skip them. */
export function ArchivePage() {
  useTitle('Archive');
  const [courses, setCourses] = useState<CourseSummary[] | null>(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setError('');
    api.courses().then((value) => { if (!cancelled) setCourses(value.filter((c) => c.archived)); })
      .catch((e) => { if (!cancelled) setError(errMsg(e)); });
    return () => { cancelled = true; };
  }, [reload]);
  return (
    <div className="courses-page archive-page">
      <p className="breadcrumb"><Link to="/courses">Path</Link> / Archive</p>
      <header className="courses-head">
        <div className="courses-title">
          <h1>Archive</h1>
          <p className="muted">Courses that were cut or merged in a curriculum review. Everything still works: open any lesson, finish exercises, keep your progress. Today, the path and practice drills no longer suggest them.</p>
        </div>
      </header>
      {error && <p className="error" role="alert">Failed to load the archive: {error} <button className="btn secondary" onClick={() => setReload((n) => n + 1)}>Try again</button></p>}
      {!courses && !error && <p className="muted" role="status">Loading the archive…</p>}
      {courses?.length === 0 && <p className="muted">Nothing is archived.</p>}
      {courses && courses.length > 0 && <ul className="archive-list">
        {courses.map((c) => <li key={c.id} className="archive-item">
          <CourseCard course={c} />
          <div className="archive-note small">
            <p>{c.archived!.reason}</p>
            {c.archived!.replacedBy.length > 0 && <p className="muted">Now covered by: {c.archived!.replacedBy.map((r, i) => <span key={r.id}>{i > 0 && ', '}<Link to={`/course/${r.id}`}>{r.title}</Link></span>)}</p>}
          </div>
        </li>)}
      </ul>}
    </div>
  );
}

function CourseCard({ course: c }: { course: CourseSummary }) {
  const pct = c.coreTotal ? Math.round((c.coreSolved / c.coreTotal) * 100) : 0;
  const state = stateOf(c);
  const extra = extraOf(c);
  return <Link to={`/course/${c.id}`} className="course-card">
    <div className="course-num">{String(c.order).padStart(2, '0')}</div>
    <div className="course-body">
      <h4>{c.title}</h4>
      <p className="course-summary">{c.summary || c.description}</p>
      <div className="progress-row">
        <span className="xpbar wide" aria-hidden="true"><span className="xpfill" style={{ width: `${pct}%` }} /></span>
        <span className="small course-stats">
          {c.coreSolved.toLocaleString()}/{c.coreTotal.toLocaleString()} core · {state === 'done' ? 'done' : timeLeft(c.minutesLeft)}
          {extra > 0 && <span className="muted"> · +{extra.toLocaleString()} extra</span>}
        </span>
      </div>
    </div>
  </Link>;
}
