import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { KeyIdeaCard, IDEA_STATUS, countLine } from '../components/KeyIdeas';
import { api, errMsg, type CheckpointSummary, type KeyIdeaStatusName, type KeyIdeaTrack, type CourseSummary, type MasteryMap, type MasteryState, type WeekReview, type WeakSkill } from '../api';
import { TRACKS } from '../../../shared/tracks';
import { useTitle } from '../title';
import './stats.css';
import './progress.css';

const TABS = [
  { to: '/progress', label: 'Stats' },
  { to: '/progress/learning', label: 'Skills & reviews' },
  { to: '/progress/map', label: 'Mastery map' },
  { to: '/progress/week', label: 'This week' },
  { to: '/progress/key-ideas', label: 'Key ideas' },
];

/** The Progress area's section switcher (Stats and My learning merged, C2). Plain links, so each tab is a URL. */
export function ProgressTabs() {
  const { pathname } = useLocation();
  const current = pathname.replace(/\/+$/, '') || '/progress';
  return <nav className="progress-tabs" aria-label="Progress sections">
    {TABS.map((tab) => <Link key={tab.to} to={tab.to} className={`progress-tab${current === tab.to ? ' active' : ''}`}
      aria-current={current === tab.to ? 'page' : undefined}>{tab.label}</Link>)}
  </nav>;
}

// ---- Mastery map ----

export const STATE_LABEL: Record<MasteryState, string> = {
  independent: 'Solved independently', assisted: 'Solved with help', retried: 'Passed after retries',
  'tested-out': 'Tested out', 'review-due': 'Review due', started: 'Started', new: 'Not started',
};
const STATE_ORDER: MasteryState[] = ['independent', 'assisted', 'retried', 'tested-out', 'review-due', 'started', 'new'];

function CoursePicker({ courses, value, onChange, id }: { courses: CourseSummary[]; value: string; onChange: (id: string) => void; id: string }) {
  return <select id={id} className="text-input" value={value} onChange={(e) => onChange(e.target.value)}>
    {TRACKS.map((t) => { const items = courses.filter((c) => c.track === t.id); return items.length ? <optgroup key={t.id} label={t.title}>
      {items.map((c) => <option key={c.id} value={c.id}>{String(c.order).padStart(2, '0')} · {c.title}</option>)}
    </optgroup> : null; })}
    {/* Courses whose track is unknown to this build still appear. */}
    {courses.filter((c) => !TRACKS.some((t) => t.id === c.track)).map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
  </select>;
}

export function MasteryMapPage() {
  useTitle('Mastery map · Progress');
  const [params, setParams] = useSearchParams();
  const [courses, setCourses] = useState<CourseSummary[] | null>(null);
  const [map, setMap] = useState<MasteryMap | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [filter, setFilter] = useState('');
  const requested = params.get('course') ?? '';

  useEffect(() => {
    let cancelled = false;
    api.courses().then((list) => { if (!cancelled) setCourses(list); }).catch((e) => { if (!cancelled) setError(errMsg(e)); });
    return () => { cancelled = true; };
  }, [retry]);

  const sorted = useMemo(() => [...(courses ?? [])].sort((a, b) => a.order - b.order), [courses]);
  const courseId = sorted.some((c) => c.id === requested) ? requested
    : (sorted.find((c) => c.solved > 0) ?? sorted[0])?.id ?? '';

  useEffect(() => {
    if (!courseId) return;
    let cancelled = false;
    setMap(null);
    setError('');
    api.masteryMap(courseId).then((value) => { if (!cancelled) setMap(value); }).catch((e) => { if (!cancelled) setError(errMsg(e)); });
    return () => { cancelled = true; };
  }, [courseId, retry]);

  const choose = (id: string) => setParams((previous) => { const next = new URLSearchParams(previous); next.set('course', id); return next; }, { replace: true });
  const cells = map ? map.modules.flatMap((mod) => mod.lessons.map((lesson) => ({ ...lesson, moduleTitle: mod.lab ? 'Mastery extras' : mod.title }))) : [];
  const term = filter.trim().toLowerCase();
  const listed = cells.filter((cell) => !term || cell.title.toLowerCase().includes(term) || STATE_LABEL[cell.state].toLowerCase().includes(term) || cell.moduleTitle.toLowerCase().includes(term));
  const counts = STATE_ORDER.map((state) => ({ state, n: cells.filter((cell) => cell.state === state).length }));

  return <div className="progress-page mastery-page">
    <p className="breadcrumb"><Link to="/courses">Courses</Link> / <Link to="/progress">Progress</Link> / Mastery map</p>
    <ProgressTabs />
    <h1>Mastery map</h1>
    <p className="muted">Every lesson of a course, coloured by how you solved it. Open a cell to go to the lesson.</p>
    {error && <p className="error" role="alert">Unable to load the mastery map: {error} <button type="button" className="btn secondary" onClick={() => setRetry((n) => n + 1)}>Try again</button></p>}
    {!courses && !error && <p className="muted" role="status">Loading courses…</p>}
    {sorted.length > 0 && <div className="surface-card mastery-controls">
      <label className="field-label" htmlFor="mastery-course">Course</label>
      <CoursePicker id="mastery-course" courses={sorted} value={courseId} onChange={choose} />
    </div>}
    <ul className="mastery-legend" aria-label="Legend">
      {counts.map(({ state, n }) => <li key={state}><span className={`mastery-swatch ms-${state}`} aria-hidden="true" />{STATE_LABEL[state]}{map ? <span className="muted small"> · {n}</span> : null}</li>)}
      <li><span className="mastery-check" aria-hidden="true">✓</span> Complete (80% with its challenge, or tested out)</li>
    </ul>
    {courseId && !map && !error && <p className="muted" role="status">Loading the map…</p>}
    {map && <div className="mastery-grid">
      {map.modules.map((mod) => <section key={mod.id} className={`mastery-row${mod.lab ? ' lab' : ''}`} aria-label={mod.lab ? 'Mastery extras (Practice Lab)' : mod.title}>
        <h2 className="mastery-module">{mod.lab ? 'Mastery extras (Practice Lab)' : mod.title}</h2>
        <ul className="mastery-cells">
          {mod.lessons.map((cell) => {
            const label = `${cell.title}: ${STATE_LABEL[cell.state]}, ${cell.solved}/${cell.total}${cell.complete ? ', complete' : ''}`;
            return <li key={cell.lessonId}><Link to={cell.url} className={`mastery-cell ms-${cell.state}`} aria-label={label} title={label}>
              {cell.complete && <span className="mastery-check" aria-hidden="true">✓</span>}
            </Link></li>;
          })}
        </ul>
      </section>)}
    </div>}
    {map && <section className="learning-section" aria-labelledby="mastery-list-title">
      <h2 id="mastery-list-title">Lessons</h2>
      <label className="field-label" htmlFor="mastery-filter">Filter by lesson, module or state</label>
      <input id="mastery-filter" className="text-input" type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="e.g. review due, closures" />
      <p className="muted small" role="status">{listed.length} of {cells.length} lessons</p>
      <ul className="compact-list mastery-list">
        {listed.map((cell) => <li key={`${cell.moduleTitle}/${cell.lessonId}`}>
          <span className={`mastery-swatch ms-${cell.state}`} aria-hidden="true" />
          <Link to={cell.url}>{cell.title}</Link>
          <span className="muted small">{cell.moduleTitle} · {STATE_LABEL[cell.state]} · {cell.solved}/{cell.total}{cell.complete ? ' · complete ✓' : ''}</span>
        </li>)}
      </ul>
    </section>}
  </div>;
}

// ---- Weekly review ----

const MISS_LABEL: Record<string, string> = {
  concept: "Didn't know the concept", misread: 'Misread the prompt', syntax: 'Syntax slip', careless: 'Careless mistake', untagged: 'Not tagged',
};
const weekday = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

/** How each skill moved: new this week, or its score went down (improved) or up. */
function skillTrend(skill: WeakSkill, lastWeek: WeakSkill[]): 'new' | 'better' | 'worse' | 'same' {
  const before = lastWeek.find((other) => other.id === skill.id);
  if (!before) return 'new';
  return skill.score < before.score ? 'better' : skill.score > before.score ? 'worse' : 'same';
}

function weekMarkdown(week: WeekReview): string {
  const t = week.totals;
  const lines = [
    `# BootForge week ${week.from} to ${week.to}`, '',
    `- Active days: ${t.activeDays}/7`, `- Exercises passed: ${t.solves}`, `- XP: ${t.xp}`, `- Reviews cleared: ${t.reviewsCleared}`,
    `- New work: ${t.newIndependent} independent, ${t.newRetried} after retries, ${t.newAssisted} with help`,
    `- Lessons tested out: ${t.testedOut}`, `- Notes written: ${t.notesWritten}`, ...(t.minutesTimed ? [`- Timed practice: ${t.minutesTimed} min`] : []), '',
    '## Days', '', '| Day | Passed | Reviews | XP |', '|---|---|---|---|',
    ...week.days.map((day) => `| ${weekday(day.date)} | ${day.solves} | ${day.reviews} | ${day.xp} |`), '',
  ];
  if (week.missReasons.length) lines.push('## Why I missed', '', ...week.missReasons.map((m) => `- ${MISS_LABEL[m.reason] ?? m.reason}: ${m.count}`), '');
  lines.push('## Shakiest skills', '', ...(week.shakiest.now.length ? week.shakiest.now.map((s) => `- ${s.title} (${Math.round(s.score * 100)}% misses, ${skillTrend(s, week.shakiest.lastWeek)})`) : ['- None yet']), '');
  if (week.notes.length) lines.push('## Notes written', '', ...week.notes.map((n) => `- ${n.title} (${n.courseTitle})`), '');
  return lines.join('\n');
}

async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall back below */ }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch { return false; }
}

export function WeekPage() {
  useTitle('This week · Progress');
  const [week, setWeek] = useState<WeekReview | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [copied, setCopied] = useState<'' | 'ok' | 'fail'>('');

  useEffect(() => {
    let cancelled = false;
    setError('');
    api.week().then((value) => { if (!cancelled) setWeek(value); }).catch((e) => { if (!cancelled) setError(errMsg(e)); });
    return () => { cancelled = true; };
  }, [retry]);

  const copy = async () => {
    if (!week) return;
    setCopied((await copyText(weekMarkdown(week))) ? 'ok' : 'fail');
  };

  const head = <>
    <p className="breadcrumb"><Link to="/courses">Courses</Link> / <Link to="/progress">Progress</Link> / This week</p>
    <ProgressTabs />
  </>;
  if (error) return <div className="progress-page">{head}<p className="error" role="alert">Unable to load your week: {error} <button type="button" className="btn secondary" onClick={() => setRetry((n) => n + 1)}>Try again</button></p></div>;
  if (!week) return <div className="progress-page">{head}<p className="muted" role="status">Loading your week…</p></div>;
  const t = week.totals;
  const maxDay = Math.max(1, ...week.days.map((day) => day.solves + day.reviews));
  const newTotal = t.newIndependent + t.newRetried + t.newAssisted;
  const share = (n: number) => (newTotal ? `${Math.round((n / newTotal) * 100)}%` : '0%');

  return <div className="progress-page week-page">
    {head}
    <div className="page-heading">
      <div><h1>This week</h1><p className="muted">{weekday(week.from)} – {weekday(week.to)}. A look back you can paste into a journal.</p></div>
      <div className="week-copy">
        <button type="button" className="btn primary" onClick={() => void copy()}>Copy as Markdown</button>
        <span className="muted small" role="status">{copied === 'ok' ? 'Copied to the clipboard.' : copied === 'fail' ? 'Could not copy; your browser blocked the clipboard.' : ''}</span>
      </div>
    </div>

    <div className="learning-metrics stats-metrics">
      <div className="surface-card"><strong>{t.activeDays}/7</strong><span>Active days</span></div>
      <div className="surface-card"><strong>{t.solves}</strong><span>Exercises passed</span><span className="muted small">{t.xp.toLocaleString()} XP</span></div>
      <div className="surface-card"><strong>{t.reviewsCleared}</strong><span>Reviews cleared</span></div>
      <div className="surface-card"><strong>{t.testedOut}</strong><span>Lessons tested out</span><span className="muted small">{t.notesWritten} notes written{t.minutesTimed ? ` · ${t.minutesTimed} min timed` : ''}</span></div>
    </div>

    <section className="learning-section" aria-labelledby="week-days-title">
      <h2 id="week-days-title">Day by day</h2>
      <ol className="surface-card week-days">
        {week.days.map((day) => <li key={day.date} aria-label={`${weekday(day.date)}: ${day.solves} passed, ${day.reviews} reviews cleared, ${day.xp} XP`}>
          <span className="week-bar" aria-hidden="true">
            <span className="week-bar-reviews" style={{ height: `${(day.reviews / maxDay) * 100}%` }} />
            <span className="week-bar-solves" style={{ height: `${(Math.max(0, day.solves - day.reviews) / maxDay) * 100}%` }} />
          </span>
          <span className="small week-day-label" aria-hidden="true">{weekday(day.date)}</span>
          <span className="muted small" aria-hidden="true">{day.solves} · {day.reviews}↻</span>
        </li>)}
      </ol>
      <p className="muted small"><span className="week-key reviews" aria-hidden="true" /> reviews cleared <span className="week-key solves" aria-hidden="true" /> other passes</p>
    </section>

    <section className="learning-section stats-two-col" aria-label="How the week went">
      <div className="surface-card">
        <h2>New work</h2>
        {newTotal ? <>
          <div className="skill-progress" role="img" aria-label={`${t.newIndependent} independent, ${t.newRetried} after retries, ${t.newAssisted} with help`}>
            <span className="independent" style={{ width: share(t.newIndependent) }} />
            <span className="retried" style={{ width: share(t.newRetried) }} />
            <span className="assisted" style={{ width: share(t.newAssisted) }} />
          </div>
          <div className="skill-counts"><span className="independent-text">{t.newIndependent} independent</span><span className="retried-text">{t.newRetried} after retries</span><span className="assisted-text">{t.newAssisted} with help</span></div>
        </> : <p className="muted">No new exercises completed this week.</p>}
        <h3 className="breakdown-heading">Why you missed</h3>
        {week.missReasons.length ? <ul className="breakdown">
          {week.missReasons.map((miss) => <li key={miss.reason}><div className="breakdown-label"><span>{MISS_LABEL[miss.reason] ?? miss.reason}</span><span className="muted small">{miss.count}</span></div></li>)}
        </ul> : <p className="muted small">No misses this week.</p>}
        {week.missReasons.some((miss) => miss.reason === 'untagged') && <p className="muted small">Tag a miss right after it (“Why did you miss it?”) to sharpen your reviews.</p>}
      </div>
      <div className="surface-card">
        <h2>Shakiest skills</h2>
        <div className="week-skills">
          <div><h3 className="breakdown-heading">Now</h3>
            {week.shakiest.now.length ? <ol className="compact-list">{week.shakiest.now.map((skill) => {
              const trend = skillTrend(skill, week.shakiest.lastWeek);
              return <li key={skill.id}><span>{skill.title}</span>
                <span className="muted small">{Math.round(skill.score * 100)}% misses{trend === 'new' ? ' · new this week' : trend === 'better' ? ' · improving' : trend === 'worse' ? ' · slipping' : ''}</span>
                <Link className="small" to={`/practice?mode=unsolved&skill=${encodeURIComponent(skill.id)}&start=1`}>Drill it →</Link></li>;
            })}</ol> : <p className="muted small">Nothing stands out yet.</p>}
          </div>
          <div><h3 className="breakdown-heading">A week ago</h3>
            {week.shakiest.lastWeek.length ? <ol className="compact-list">{week.shakiest.lastWeek.map((skill) => <li key={skill.id}><span>{skill.title}</span>
              <span className="muted small">{Math.round(skill.score * 100)}% misses{!week.shakiest.now.some((other) => other.id === skill.id) ? ' · no longer in the top 5' : ''}</span></li>)}</ol>
              : <p className="muted small">No data from a week ago.</p>}
          </div>
        </div>
      </div>
    </section>

    <section className="learning-section" aria-labelledby="week-notes-title">
      <h2 id="week-notes-title">Notes written</h2>
      {week.notes.length ? <ul className="compact-list">{week.notes.map((note) => <li key={note.url}><Link to={note.url}>{note.title}</Link><span className="muted small">{note.courseTitle} · {new Date(note.updatedAt).toLocaleDateString()}</span></li>)}</ul>
        : <p className="muted">No notes this week. <Link to="/notes">See all notes →</Link></p>}
    </section>
  </div>;
}

// ---- Key ideas (wave 16) ----

const FILTERS: (KeyIdeaStatusName | 'all')[] = ['all', 'shaky', 'not-started', 'taught', 'retrieved', 'mastered'];

/** Every track's key ideas with the learner's status, a status filter, and each section's checkpoint. */
export function KeyIdeasPage() {
  useTitle('Key ideas · Progress');
  const [params, setParams] = useSearchParams();
  const [tracks, setTracks] = useState<KeyIdeaTrack[] | null>(null);
  const [checkpoints, setCheckpoints] = useState<CheckpointSummary[]>([]);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const requested = params.get('status') ?? '';
  const filter = (FILTERS as string[]).includes(requested) ? requested as KeyIdeaStatusName | 'all' : 'all';
  const setFilter = (value: string) => setParams((previous) => { const next = new URLSearchParams(previous); if (value === 'all') next.delete('status'); else next.set('status', value); return next; }, { replace: true });
  useEffect(() => {
    let cancelled = false;
    setError('');
    api.keyIdeas().then((value) => { if (!cancelled) setTracks(value.tracks); }).catch((e) => { if (!cancelled) setError(errMsg(e)); });
    api.checkpoints().then((value) => { if (!cancelled) setCheckpoints(value); }).catch(() => { /* optional */ });
    return () => { cancelled = true; };
  }, [retry]);
  const all = tracks?.flatMap((t) => t.ideas) ?? [];
  const count = (status: KeyIdeaStatusName | 'all') => new Set((status === 'all' ? all : all.filter((i) => i.status === status)).map((i) => i.id)).size;
  return <div className="progress-page key-ideas-page">
    <p className="breadcrumb"><Link to="/courses">Courses</Link> / <Link to="/progress">Progress</Link> / Key ideas</p>
    <ProgressTabs />
    <h1>Key ideas</h1>
    <p className="muted">The few ideas per section worth owning for months. They come back in Quick recall, reviews and section checkpoints until you can retrieve them cold.</p>
    {error && <p className="error" role="alert">Could not load key ideas: {error} <button type="button" className="btn secondary" onClick={() => setRetry((n) => n + 1)}>Try again</button></p>}
    {!tracks && !error && <p className="muted" role="status">Loading key ideas…</p>}
    {tracks && <>
      <div className="key-ideas-filters" role="group" aria-label="Filter by status">
        {FILTERS.map((f) => <button key={f} type="button" className={`chip${filter === f ? ' picked' : ''}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>
          {f === 'all' ? 'All' : <><span aria-hidden="true">{IDEA_STATUS[f].mark}</span> {IDEA_STATUS[f].label}</>} <span className="muted">{count(f)}</span></button>)}
      </div>
      {checkpoints.some((c) => c.available) && <section className="surface-card key-ideas-track" aria-labelledby="checkpoints-title">
        <h2 id="checkpoints-title">Section checkpoints</h2>
        <ul className="checkpoint-list">
          {checkpoints.filter((c) => c.available).map((c) => <li key={c.track}>
            <span><strong>{c.title}</strong> <span className="muted small">{c.ideasTaught}/{c.ideasTotal} ideas taught{c.last ? ` · last ${c.last.passed}/${c.last.total} on ${new Date(c.last.takenAt).toLocaleDateString()}` : ''}{c.recommended ? ' · recommended now' : ''}</span></span>
            <Link className={`btn ${c.recommended ? 'primary' : 'secondary'} inline-button`} to={`/checkpoint/${encodeURIComponent(c.track)}`}>{c.last ? 'Retake' : 'Take'} the checkpoint</Link>
          </li>)}
        </ul>
      </section>}
      {tracks.map((t) => {
        const ideas = filter === 'all' ? t.ideas : t.ideas.filter((i) => i.status === filter);
        if (!ideas.length) return null;
        return <section key={t.track} className="surface-card key-ideas-track" aria-labelledby={`ideas-${t.track}`}>
          <h2 id={`ideas-${t.track}`}>{t.title} <span className="muted small">{countLine(t.counts)}</span></h2>
          {ideas.map((idea) => <KeyIdeaCard key={idea.id} idea={idea} />)}
        </section>;
      })}
      {filter !== 'all' && !count(filter) && <p className="muted">No key ideas are {IDEA_STATUS[filter].label.toLowerCase()} right now.</p>}
    </>}
  </div>;
}
