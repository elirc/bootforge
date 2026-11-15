import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api, errMsg, type LearningOverview, type ReviewGroup } from '../api';
import { useTitle } from '../title';
import { ProgressTabs } from './ProgressPage';
import './browse.css';
import './progress.css';

function safeArtifactLink(artifact: string) {
  try { const url = new URL(artifact); return ['https:', 'http:'].includes(url.protocol) ? url.href : null; }
  catch { return null; }
}

function displayDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

/** Groups review items by their task when the server did not (older server): one card per exercise (F13). */
function groupByTask(items: LearningOverview['reviews']): ReviewGroup[] {
  const groups = new Map<string, ReviewGroup>();
  for (const item of items) {
    const group = groups.get(item.exerciseId) ?? { exerciseId: item.exerciseId, title: item.title, url: item.url, courseTitle: '', lessonTitle: '', dueAt: item.dueAt, reason: item.reason, covers: [], skillIds: [] };
    if (!group.covers.includes(item.skillTitle)) group.covers.push(item.skillTitle);
    group.skillIds.push(item.skillId);
    if (item.dueAt < group.dueAt) { group.dueAt = item.dueAt; group.reason = item.reason; }
    groups.set(item.exerciseId, group);
  }
  return [...groups.values()];
}

/** Skill cards rendered before "Show all"; the full list runs to hundreds of cards. */
const SKILL_CARD_CAP = 24;

export function LearningPage() {
  useTitle('Skills & reviews · Progress');
  const { hash } = useLocation();
  const [data, setData] = useState<LearningOverview | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [skillId, setSkillId] = useState('');
  const [title, setTitle] = useState('');
  const [artifact, setArtifact] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [evidenceError, setEvidenceError] = useState('');
  const [saved, setSaved] = useState('');
  const [bookmarkBusy, setBookmarkBusy] = useState('');
  const [bookmarkError, setBookmarkError] = useState('');
  const [skillQuery, setSkillQuery] = useState('');
  // null = not chosen yet: defaults to "Skills with activity" once there is any activity.
  const [skillFilter, setSkillFilter] = useState<string | null>(null);
  const [showAllSkills, setShowAllSkills] = useState(false);
  const evidenceSkillSelect = useRef<HTMLSelectElement>(null);
  const [reviewBusy, setReviewBusy] = useState('');
  const [reviewError, setReviewError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setError('');
    api.learning().then((value) => {
      if (!cancelled) {
        setData(value);
        setSkillId((current) => current || value.skills[0]?.id || '');
      }
    }).catch((e) => { if (!cancelled) setError(errMsg(e)); });
    return () => { cancelled = true; };
  }, [retry]);

  useEffect(() => {
    if (!data || !['#bookmarks', '#project-evidence'].includes(hash)) return;
    const frame = window.requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView());
    return () => window.cancelAnimationFrame(frame);
  }, [Boolean(data), hash]);

  const addEvidence = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setEvidenceError('');
    setSaved('');
    try {
      await api.projectEvidence({ skillId, title: title.trim(), artifact: artifact.trim(), note: note.trim() });
      setSaved('Project evidence saved.');
      setTitle(''); setArtifact(''); setNote('');
      setRetry((value) => value + 1);
    } catch (e) { setEvidenceError(errMsg(e)); }
    finally { setSaving(false); }
  };

  const removeBookmark = async (bookmark: NonNullable<LearningOverview['bookmarks']>[number]) => {
    setBookmarkBusy(bookmark.url);
    setBookmarkError('');
    try {
      await api.bookmark({ courseId: bookmark.courseId, moduleId: bookmark.moduleId, lessonId: bookmark.lessonId, bookmarked: false });
      setData((previous) => previous ? { ...previous, bookmarks: previous.bookmarks.filter((item) => item.url !== bookmark.url) } : previous);
    } catch (e) { setBookmarkError(errMsg(e)); }
    finally { setBookmarkBusy(''); }
  };

  /** Defers every unit of one task, so the card disappears until tomorrow as a whole. */
  const deferReview = async (group: ReviewGroup) => {
    setReviewBusy(group.exerciseId);
    setReviewError('');
    try {
      for (const id of group.skillIds) await api.deferReview(id);
      setRetry((value) => value + 1);
    } catch (e) { setReviewError(errMsg(e)); }
    finally { setReviewBusy(''); }
  };

  if (!data && error) return <p className="error" role="alert">Unable to load your learning: {error} <button className="btn secondary" onClick={() => setRetry((value) => value + 1)}>Try again</button></p>;
  if (!data) return <p className="muted" role="status">Loading your skill progress…</p>;

  const dueGroups = data.reviewGroups ?? groupByTask(data.reviews.filter((review) => review.kind !== 'reread' || review.opened));
  const upcomingGroups = data.upcomingGroups ?? groupByTask(data.upcomingReviews ?? []);
  const rereads = data.rereads ?? [];
  const independent = data.skills.filter((skill) => skill.independent > 0).length;
  const assisted = data.skills.filter((skill) => skill.assisted > 0).length;
  const hasLegacy = data.skills.some((skill) => skill.legacy > 0);
  const demonstrated = data.skills.filter((skill) => skill.projectEvidence.length > 0).length;
  const hasActivity = (skill: LearningOverview['skills'][number]) => skill.independent + skill.assisted + skill.legacy > 0 || skill.projectEvidence.length > 0;
  const anyActivity = data.skills.some(hasActivity);
  const filter = skillFilter ?? (anyActivity ? 'activity' : 'all');
  const visibleSkills = data.skills.filter((skill) => {
    const matchesTitle = skill.title.toLowerCase().includes(skillQuery.trim().toLowerCase());
    const matchesFilter = filter === 'all' || (filter === 'activity' && hasActivity(skill)) || (filter === 'evidence' && skill.projectEvidence.length > 0) || (filter === 'concept' && skill.kind === 'concept') || (filter === 'module' && skill.kind === 'module');
    return matchesTitle && matchesFilter;
  });
  const shownSkills = showAllSkills ? visibleSkills : visibleSkills.slice(0, SKILL_CARD_CAP);
  const chooseEvidenceSkill = (id: string) => {
    setSkillId(id);
    setSaved('');
    // Let the #project-evidence jump happen first, then put focus on the form it leads to.
    window.requestAnimationFrame(() => evidenceSkillSelect.current?.focus({ preventScroll: true }));
  };

  return <div className="learning-page">
    <p className="breadcrumb"><Link to="/">Today</Link> / <Link to="/progress">Progress</Link> / Skills &amp; reviews</p>
    <ProgressTabs />
    <div className="page-heading"><div><h1>Skills &amp; reviews</h1><p className="muted">Track how you solved a task, practice weak skills, and collect evidence from real projects. Your lesson notes are on <Link to="/notes">My notes</Link>.</p></div>{data.resume && <Link to={data.resume.url} className="btn primary inline-button">Last visited: {data.resume.title}</Link>}</div>
    {error && <p className="error" role="alert">Could not refresh your progress: {error} <button className="btn secondary" onClick={() => setRetry((value) => value + 1)}>Try again</button></p>}
    <div className="learning-metrics">
      <div className="surface-card"><strong>{independent}</strong><span>Skills practiced independently</span></div>
      <div className="surface-card"><strong>{assisted}</strong><span>Skills practiced with assistance</span></div>
      <div className="surface-card"><strong>{demonstrated}</strong><span>Skills demonstrated in a project</span><span className="muted small">Self-reported evidence</span></div>
      <div className="surface-card"><strong>{dueGroups.length + rereads.filter((item) => !item.opened).length}</strong><span>Reviews due</span><span className="muted small">Counted once per task</span></div>
    </div>
    {hasLegacy && <p className="muted small">Earlier completions are preserved separately because assistance was not tracked when you completed them.</p>}

    {Boolean(data.weakSkills?.length) && <section className="learning-section" aria-labelledby="weak-title">
      <h2 id="weak-title">Your shakiest skills</h2>
      <p className="muted">Ranked by failed attempts, assisted passes, and misses you tagged as concept gaps. Practice one with a fresh set of exercises.</p>
      <ul className="review-grid">
        {data.weakSkills!.map((skill) => <li key={skill.id} className="surface-card review-card">
          <span className="eyebrow">{skill.kind === 'concept' ? 'Cross-course concept' : 'Module'}</span>
          <h3>{skill.title}</h3>
          <p className="muted small">{skill.failed} failed · {skill.assisted} assisted{skill.conceptGaps ? ` · ${skill.conceptGaps} tagged concept gap${skill.conceptGaps === 1 ? '' : 's'}` : ''} · {skill.attempts} attempts</p>
          <div className="review-actions"><Link className="btn secondary inline-button" to={`/practice?mode=unsolved&skill=${encodeURIComponent(skill.id)}&start=1`}>Practice this skill →</Link></div>
        </li>)}
      </ul>
    </section>}

    <section className="learning-section" aria-labelledby="reviews-title">
      <div className="page-heading"><h2 id="reviews-title">Review queue</h2>{dueGroups.length > 0 && <Link className="btn primary inline-button" to="/">Start daily review ({dueGroups.length})</Link>}</div>
      <p className="muted">Revisit a weak skill with a different exercise. Solve it to build fresh evidence of what you can do. Concept reviews may come from an earlier course that practices the same idea. Clearing a due review without hints earns bonus XP.</p>
      {reviewError && <p className="error" role="alert">Unable to update the review schedule: {reviewError} <button className="btn secondary" onClick={() => setRetry((value) => value + 1)}>Refresh schedule</button></p>}
      {rereads.length > 0 && <ul className="review-grid reread-grid">
        {rereads.map((item) => <li className="surface-card review-card reread-card" key={item.skillId}>
          <span className="eyebrow">{item.skillTitle}</span>
          <h3>Re-read: {item.lessonTitle}</h3>
          <p className="muted small">{item.opened ? 'Lesson opened — answer one question in Today’s review to clear it.' : 'Missed on three separate days; open the lesson, then one question clears it.'}</p>
          <div className="review-actions"><Link className="btn secondary inline-button" to={item.opened ? '/' : item.lessonUrl}>{item.opened ? 'Answer it in Today →' : 'Open the lesson →'}</Link></div>
        </li>)}
      </ul>}
      {dueGroups.length ? <ul className="review-grid">
        {dueGroups.map((group) => <li className="surface-card review-card" key={group.exerciseId}>
          <span className="eyebrow">{group.courseTitle || group.covers[0]}</span><h3>{group.title}</h3>
          {group.covers.length > 0 && <p className="small review-covers">Covers: {group.covers.join(', ')}</p>}
          <p className="muted small">{group.reason}</p>
          <p className="muted small">Due {displayDate(group.dueAt)}</p>
          <div className="review-actions"><Link className="btn secondary inline-button" to={group.url}>Open this review →</Link><button className="btn ghost" disabled={Boolean(reviewBusy)} onClick={() => deferReview(group)} aria-label={`Review ${group.title} tomorrow`}>{reviewBusy === group.exerciseId ? 'Saving…' : 'Tomorrow'}</button></div>
        </li>)}
      </ul> : !rereads.length && <div className="empty-state">No reviews are due. Keep practicing; skills that need more work will appear here.</div>}
      {upcomingGroups.length > 0 && <details className="upcoming-reviews">
        <summary>{upcomingGroups.length} upcoming {upcomingGroups.length === 1 ? 'review' : 'reviews'}</summary>
        <ul className="compact-list">{upcomingGroups.map((group) => <li key={group.exerciseId} className="upcoming-review-row"><div><strong>{group.title}</strong>{group.covers.length > 0 && <span className="muted small">Covers: {group.covers.join(', ')}</span>}<span className="muted small">{group.reason}</span></div><div><span className="muted small">Due {displayDate(group.dueAt)}</span><Link className="small" to={group.url}>Practice early →</Link></div></li>)}</ul>
      </details>}
    </section>

    <div className="learning-bottom-grid">
      <section id="bookmarks" className="surface-card" aria-labelledby="saved-title">
        <h2 id="saved-title">Bookmarked lessons</h2>
        {bookmarkError && <p className="error" role="alert">Bookmark could not be removed: {bookmarkError}</p>}
        {data.bookmarks.length ? <ul className="compact-list">
          {data.bookmarks.map((bookmark) => <li key={bookmark.url} className="bookmark-row"><div><Link to={bookmark.url}>{bookmark.title}</Link><span className="muted small">{bookmark.courseTitle}</span></div><button className="btn ghost" aria-label={`Remove bookmark: ${bookmark.title}`} disabled={Boolean(bookmarkBusy)} onClick={() => removeBookmark(bookmark)}>{bookmarkBusy === bookmark.url ? 'Removing…' : 'Remove'}</button></li>)}
        </ul> : <p className="muted">No bookmarks yet. Bookmark a lesson to return to it easily.</p>}
      </section>
      <section id="project-evidence" className="surface-card" aria-labelledby="evidence-title">
        <h2 id="evidence-title">Demonstrated in a project</h2>
        <p className="muted small">Record your own evidence: a repository, PR, deployed feature, or local project. Explain what you built and how you verified it. This does not change exercise completion or award XP.</p>
        <form onSubmit={addEvidence} className="evidence-form">
          <label className="field-label" htmlFor="evidence-skill">Skill</label>
          <select id="evidence-skill" ref={evidenceSkillSelect} value={skillId} onChange={(e) => setSkillId(e.target.value)} required disabled={saving || !data.skills.length}>
            {([['concept', 'Cross-course concepts'], ['module', 'Course modules']] as const).map(([kind, label]) => <optgroup key={kind} label={label}>
              {data.skills.filter((skill) => skill.kind === kind).sort((a, b) => a.title.localeCompare(b.title))
                .map((skill) => <option key={skill.id} value={skill.id}>{skill.title}</option>)}
            </optgroup>)}
          </select>
          <label className="field-label" htmlFor="evidence-project">Project or feature</label>
          <input className="text-input" id="evidence-project" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={160} placeholder="Inventory app: prevent overselling" disabled={saving} />
          <label className="field-label" htmlFor="evidence-artifact">Artifact URL or project path</label>
          <input className="text-input" id="evidence-artifact" value={artifact} onChange={(e) => setArtifact(e.target.value)} required maxLength={1000} placeholder="https://github.com/you/project/pull/42" disabled={saving} />
          <label className="field-label" htmlFor="evidence-note">What did you demonstrate and verify?</label>
          <textarea className="text-input" id="evidence-note" value={note} onChange={(e) => setNote(e.target.value)} required maxLength={4000} rows={4} placeholder="Describe your contribution, tradeoffs, and tests or outcomes." disabled={saving} />
          {evidenceError && <p className="error" role="alert">Evidence could not be saved: {evidenceError}</p>}
          {saved && <p className="success-text" role="status">{saved}</p>}
          <button className="btn primary" type="submit" disabled={saving || !data.skills.length}>{saving ? 'Saving evidence…' : 'Save project evidence'}</button>
        </form>
      </section>
    </div>

    <section className="learning-section" aria-labelledby="skills-title">
      <h2 id="skills-title">Skill progress</h2>
      <p className="muted">Independent and assisted completions describe exercise work. Project evidence records where you applied a skill beyond the exercises.</p>
      <div className="skill-filters">
        <div><label className="field-label" htmlFor="skill-search">Find a skill</label><input className="text-input" id="skill-search" type="search" value={skillQuery} onChange={(e) => { setSkillQuery(e.target.value); setShowAllSkills(false); }} placeholder="Filter by skill name" /></div>
        <div><label className="field-label" htmlFor="skill-filter">Show</label><select id="skill-filter" value={filter} onChange={(e) => { setSkillFilter(e.target.value); setShowAllSkills(false); }}><option value="all">All skills</option><option value="activity">Skills with activity</option><option value="concept">Cross-course concepts</option><option value="module">Course modules</option><option value="evidence">Skills with project evidence</option></select></div>
      </div>
      <p className="muted small" role="status">{visibleSkills.length === data.skills.length
        ? `Showing ${shownSkills.length.toLocaleString()} of ${data.skills.length.toLocaleString()} skills`
        : `${visibleSkills.length.toLocaleString()} of ${data.skills.length.toLocaleString()} skills match${shownSkills.length < visibleSkills.length ? ` · showing the first ${shownSkills.length}` : ''}`}</p>
      {visibleSkills.length ? <><div className="skill-grid">
        {shownSkills.map((skill) => {
          const completed = skill.independent + skill.assisted + skill.legacy;
          return <article key={skill.id} className="surface-card skill-card">
            <div className="skill-heading"><h3>{skill.title}{skill.kind === 'concept' && <> <span className="concept-tag small">concept</span></>}</h3><span className="muted small">{completed}/{skill.total} completed</span></div>
            <div className="skill-progress" role="img" aria-label={`${skill.independent} independent, ${skill.assisted} assisted, ${skill.legacy} earlier completions out of ${skill.total} exercises`}>
              <span className="independent" style={{ width: `${skill.total ? skill.independent / skill.total * 100 : 0}%` }} />
              <span className="assisted" style={{ width: `${skill.total ? skill.assisted / skill.total * 100 : 0}%` }} />
              <span className="legacy" style={{ width: `${skill.total ? skill.legacy / skill.total * 100 : 0}%` }} />
            </div>
            <div className="skill-counts"><span className="independent-text">{skill.independent} independent</span><span className="assisted-text">{skill.assisted} assisted</span>{skill.legacy > 0 && <span className="muted">{skill.legacy} earlier</span>}</div>
            {skill.projectEvidence.length ? <details className="evidence-details"><summary>{skill.projectEvidence.length} project {skill.projectEvidence.length === 1 ? 'demonstration' : 'demonstrations'} · self-reported</summary>
              <ul className="evidence-list">{skill.projectEvidence.map((evidence) => {
                const href = safeArtifactLink(evidence.artifact);
                return <li key={evidence.id}><strong>{evidence.title}</strong><p className="artifact-reference">{href ? <a href={href} target="_blank" rel="noopener noreferrer">{evidence.artifact}</a> : evidence.artifact}</p><p className="evidence-note">{evidence.note}</p><span className="muted small">Added {displayDate(evidence.createdAt)}</span></li>;
              })}</ul>
            </details> : null}
            <p className="skill-footer small">{!skill.projectEvidence.length && <span className="muted">No project evidence yet.</span>}
              <a href="#project-evidence" onClick={() => chooseEvidenceSkill(skill.id)}>Add project evidence →</a></p>
          </article>;
        })}
      </div>
      {visibleSkills.length > SKILL_CARD_CAP && <p className="skill-more"><button type="button" className="btn secondary" aria-expanded={showAllSkills} onClick={() => setShowAllSkills((value) => !value)}>{showAllSkills ? 'Show fewer skills' : `Show all ${visibleSkills.length.toLocaleString()} skills`}</button></p>}
      </> : <p className="muted">{!data.skills.length ? 'No skills are available yet.' : filter === 'activity' && !anyActivity && !skillQuery.trim() ? 'No activity yet — solve an exercise to see skills here.' : 'No skills match these filters. Try another name or show all skills.'}</p>}
    </section>
  </div>;
}
