import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { errMsg, ideasApi, IDEA_PRIORITY_LABEL, IDEA_STATE_LABEL, type KeyIdeaState, type KeyIdeaView, type KeySkillsView } from '../api';
import { useTitle } from '../title';
import './skills.css';

/* k3 (wave 15, round 2): the key skills page (/skills) and its body, which the Progress Skills tab also shows. */

/** "Drill these" takes at most this many ideas. */
export const DRILL_IDEA_CAP = 12;
const DAY = 86_400_000;
const SHORT_DATE = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

/** A state dot with its text label (the label is the accessible name; the dot is decoration). */
export function IdeaState({ state, hideText = false }: { state: KeyIdeaState; hideText?: boolean }) {
  return <span className={`idea-state is-${state}`}>
    <span className={`idea-dot is-${state}`} aria-hidden="true" />
    {hideText ? <span className="visually-hidden">{IDEA_STATE_LABEL[state]}</span> : IDEA_STATE_LABEL[state]}
  </span>;
}

/** "due today", "due tomorrow", "due Nov 20", "overdue 3 days" (local calendar days). */
export function dueLabel(dueAt: string | undefined, now = new Date()): { text: string; overdue: boolean } | null {
  if (!dueAt) return null;
  const due = new Date(dueAt);
  if (Number.isNaN(due.getTime())) return null;
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(due) - startOf(now)) / DAY);
  if (days < 0) return { text: `overdue ${-days} ${days === -1 ? 'day' : 'days'}`, overdue: true };
  if (days === 0) return { text: 'due today', overdue: due.getTime() <= now.getTime() };
  if (days === 1) return { text: 'due tomorrow', overdue: false };
  return { text: `due ${SHORT_DATE.format(due)}`, overdue: false };
}

type SetState = 'locked' | 'open' | 'passed' | 'failed';
const pct = (score: number | undefined) => (score === undefined ? '' : ` · ${Math.round(score * 100)}%`);
/** Checkpoint / course review state in words. */
export function setStateText(kind: 'Checkpoint' | 'Course review', state: SetState, score?: number): string {
  if (state === 'locked') return `${kind} locked`;
  if (state === 'open') return `${kind} open`;
  if (state === 'passed') return `${kind} passed${pct(score)}`;
  return `${kind} not passed${pct(score)}`;
}

/** Ideas the drill link may take: visible, not mastered, already studied (a drill serves studied lessons only). */
export function drillIdeas(ideas: KeyIdeaView[]): KeyIdeaView[] {
  const rank: Record<KeyIdeaState, number> = { slipping: 0, learning: 1, verified: 2, mastered: 9, new: 9 };
  return ideas.filter((i) => i.state !== 'mastered' && i.state !== 'new')
    .sort((a, b) => rank[a.state] - rank[b.state] || a.priority - b.priority).slice(0, DRILL_IDEA_CAP);
}
export const drillUrl = (ideas: KeyIdeaView[]) => `/practice?mode=drill&ideas=${encodeURIComponent(ideas.map((i) => i.id).join(','))}&start=1`;

type Priority = 'all' | '1' | '2' | '3';

/** The grouped list with its filters; `data` comes from GET /api/key-skills. */
export function KeySkillsBody({ data, headingLevel = 2 }: { data: KeySkillsView; headingLevel?: 2 | 3 }) {
  const [priority, setPriority] = useState<Priority>('all');
  const [slippingOnly, setSlippingOnly] = useState(false);
  const filtered = priority !== 'all' || slippingOnly;
  const keep = (idea: KeyIdeaView) => (priority === 'all' || String(idea.priority) === priority) && (!slippingOnly || idea.state === 'slipping');
  const tracks = useMemo(() => data.tracks.map((track) => ({
    ...track,
    courses: track.courses.map((course) => ({
      ...course,
      modules: course.modules.map((module) => ({ ...module, shown: module.ideas.filter(keep) })).filter((module) => module.shown.length > 0),
    })).filter((course) => course.modules.length > 0),
  })).filter((track) => track.courses.length > 0), [data, priority, slippingOnly]); // eslint-disable-line react-hooks/exhaustive-deps
  const visible = tracks.flatMap((t) => t.courses.flatMap((c) => c.modules.flatMap((m) => m.shown)));
  const all = data.tracks.flatMap((t) => t.courses.flatMap((c) => c.modules.flatMap((m) => m.ideas)));
  const toDrill = drillIdeas(visible);
  const slipping = all.filter((i) => i.state === 'slipping').length;
  const H = `h${headingLevel}` as 'h2' | 'h3';
  const Hc = `h${headingLevel + 1}` as 'h3' | 'h4';
  const Hm = `h${headingLevel + 2}` as 'h4' | 'h5';
  const { mastered, total } = data.mustKeep;

  return <div className="skills-body">
    <div className="skills-head">
      <span className="skills-head-count"><strong>Core path: {mastered.toLocaleString()}/{total.toLocaleString()}</strong> must-keep ideas mastered</span>
      {total > 0 && <span className="xpbar wide" role="progressbar" aria-label="Must-keep ideas mastered" aria-valuemin={0} aria-valuemax={total} aria-valuenow={mastered}>
        <span className="xpfill" style={{ width: `${Math.round((mastered / total) * 100)}%` }} /></span>}
      {slipping > 0 && <span className="idea-state is-slipping"><span className="idea-dot is-slipping" aria-hidden="true" /> {slipping.toLocaleString()} slipping</span>}
    </div>
    <div className="surface-card skills-filters" role="group" aria-label="Filter key ideas">
      <div>
        <label className="field-label" htmlFor="skills-priority">Priority</label>
        <select id="skills-priority" className="text-input" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
          <option value="all">All priorities</option>
          <option value="1">{IDEA_PRIORITY_LABEL[1]}</option>
          <option value="2">{IDEA_PRIORITY_LABEL[2]}</option>
          <option value="3">{IDEA_PRIORITY_LABEL[3]}</option>
        </select>
      </div>
      <label className="skills-check"><input type="checkbox" checked={slippingOnly} onChange={(e) => setSlippingOnly(e.target.checked)} /> Slipping only</label>
      <div className="skills-drill">
        {toDrill.length > 0
          ? <Link className="btn primary inline-button" to={drillUrl(toDrill)}>Drill these ({toDrill.length})</Link>
          : <span className="muted small">Nothing to drill here yet: drills use ideas you have studied and not mastered.</span>}
      </div>
    </div>
    <p className="muted small" role="status">{filtered ? `${visible.length.toLocaleString()} of ${all.length.toLocaleString()} ideas match` : `${all.length.toLocaleString()} key ideas`}
      {toDrill.length > 0 && <> · "Drill these" takes the {toDrill.length === 1 ? 'one' : toDrill.length} you studied and have not mastered{toDrill.length === DRILL_IDEA_CAP ? ` (the first ${DRILL_IDEA_CAP}, slipping first)` : ''}</>}</p>
    {tracks.length === 0 && <div className="empty-state skills-empty">{slippingOnly ? 'Nothing is slipping. Ideas show up here after a missed review, or when one is more than twice its interval overdue.' : 'No key ideas match this filter.'}</div>}
    {tracks.map((track) => <section key={track.id} className="skills-track" aria-label={track.title}>
      <H>{track.title} <span className="muted small">{track.courses.reduce((n, c) => n + c.modules.reduce((s, m) => s + m.shown.filter((i) => i.state === 'mastered').length, 0), 0)} of {track.courses.reduce((n, c) => n + c.modules.reduce((s, m) => s + m.shown.length, 0), 0)} mastered</span></H>
      {track.courses.map((course) => {
        const ideas = course.modules.flatMap((m) => m.shown);
        const started = ideas.some((i) => i.state !== 'new');
        return <details key={`${course.id}:${priority}:${slippingOnly}`} className="skills-course" open={filtered || started}>
          <summary>
            <Hc>{course.title}</Hc>
            <span className="muted small">{ideas.filter((i) => i.state === 'mastered').length}/{ideas.length} mastered</span>
            {course.review && <span className={`idea-tag${course.review.state === 'passed' ? ' is-transfer' : ''}`}>{setStateText('Course review', course.review.state)}</span>}
          </summary>
          <div className="skills-course-body">
            {course.modules.map((module) => {
              const cp = module.checkpoint;
              const moduleMastered = module.ideas.length > 0 && module.ideas.every((i) => i.state === 'mastered') && cp?.state === 'passed';
              return <div key={module.id} className="skills-module">
                <Hm>
                  <Link to={`/course/${encodeURIComponent(course.id)}`}>{module.title}</Link>
                  {moduleMastered && <span className="idea-tag is-mastered-module">Module mastered</span>}
                  {cp && <span className="muted small">{setStateText('Checkpoint', cp.state, cp.score)}
                    {(cp.state === 'open' || cp.state === 'failed') && <> · <Link to={`/practice?mode=checkpoint&course=${encodeURIComponent(course.id)}&module=${encodeURIComponent(module.id)}`}>{cp.state === 'failed' ? 'Retake' : 'Take it'}</Link></>}</span>}
                </Hm>
                <ul className="skills-ideas">
                  {module.shown.map((idea) => <IdeaRow key={idea.id} idea={idea} />)}
                </ul>
              </div>;
            })}
          </div>
        </details>;
      })}
    </section>)}
  </div>;
}

function IdeaRow({ idea }: { idea: KeyIdeaView }) {
  const due = dueLabel(idea.dueAt);
  return <li className="skills-idea">
    <IdeaState state={idea.state} />
    <span className="skills-idea-text"><Link to={idea.ownerUrl}>{idea.idea}</Link></span>
    <span className="skills-idea-meta">
      <span className={`idea-tag is-p${idea.priority}`}>{IDEA_PRIORITY_LABEL[idea.priority]}</span>
      {idea.transferred && <span className="idea-tag is-transfer" title="Passed in a different context: a later course, a project step or a mock interview">Transferred</span>}
      {due && <span className={`skills-idea-due${due.overdue ? ' is-overdue' : ''}`}>{due.text}</span>}
    </span>
  </li>;
}

/** /skills */
export function KeySkillsPage() {
  useTitle('Key skills');
  const [data, setData] = useState<KeySkillsView | null | undefined>(undefined);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setError('');
    ideasApi.skills().then((value) => { if (!cancelled) setData(value); }, (e) => { if (!cancelled) setError(errMsg(e)); });
    return () => { cancelled = true; };
  }, [retry]);
  const empty = data === null || (data !== undefined && data.tracks.length === 0);
  return <div className="skills-page">
    <p className="breadcrumb"><Link to="/progress?tab=skills">Progress</Link> / Key skills</p>
    <h1>Key skills</h1>
    <p className="muted">The ideas each course wants you to keep, and how well you keep them. An idea is <strong>verified</strong> after a pass without help (code for patterns), <strong>mastered</strong> once you still have it after a month, and <strong>slipping</strong> after a missed review or when it is long overdue.</p>
    {error && <p className="error" role="alert">Unable to load your key skills: {error} <button className="btn secondary" onClick={() => setRetry((n) => n + 1)}>Try again</button></p>}
    {data === undefined && !error && <p className="muted" role="status">Loading your key skills…</p>}
    {empty && <div className="empty-state skills-empty">No course has key ideas yet. Your module progress is on <Link to="/progress?tab=skills">Progress → Skills</Link>.</div>}
    {data && data.tracks.length > 0 && <KeySkillsBody data={data} />}
  </div>;
}
