import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { api, errMsg, type LearningOverview } from '../api';
import { NotesSection } from './NotesPage';

/* Sections of the Progress page built on /api/learning: Skills, Reviews, and Library (bookmarks, notes, evidence). */

function safeArtifactLink(artifact: string) {
  try { const url = new URL(artifact); return ['https:', 'http:'].includes(url.protocol) ? url.href : null; }
  catch { return null; }
}

function displayDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

/** Skill cards rendered before "Show all"; the full list runs to hundreds of cards. */
const SKILL_CARD_CAP = 24;
/** Due reviews listed before "Show all". */
const REVIEW_CAP = 10;

function useLearning() {
  const [data, setData] = useState<LearningOverview | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setError('');
    api.learning().then((value) => { if (!cancelled) setData(value); }, (e) => { if (!cancelled) setError(errMsg(e)); });
    return () => { cancelled = true; };
  }, [attempt]);
  return { data, setData, error, reload: () => setAttempt((n) => n + 1) };
}

const evidenceLink = (skillId: string) => `/progress?tab=library&evidence=${encodeURIComponent(skillId)}#project-evidence`;

export function SkillsSection() {
  const { data, error, reload } = useLearning();
  const [skillQuery, setSkillQuery] = useState('');
  // null = not chosen yet: defaults to "Skills with activity" once there is any activity.
  const [skillFilter, setSkillFilter] = useState<string | null>(null);
  const [showAllSkills, setShowAllSkills] = useState(false);

  if (!data && error) return <p className="error" role="alert">Unable to load your skills: {error} <button className="btn secondary" onClick={reload}>Try again</button></p>;
  if (!data) return <p className="muted" role="status">Loading your skill progress…</p>;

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

  return <div className="learning-sections">
    {anyActivity && <div className="learning-metrics skills-metrics">
      <div className="surface-card"><strong>{independent}</strong><span>Skills practiced on your own</span></div>
      <div className="surface-card"><strong>{assisted}</strong><span>Skills practiced with help</span></div>
      <div className="surface-card"><strong>{demonstrated}</strong><span>Skills shown in a project</span><span className="muted small">Self-reported</span></div>
    </div>}
    {hasLegacy && <p className="muted small">Earlier completions are kept separately because help was not tracked when you completed them.</p>}

    {Boolean(data.weakSkills?.length) && <section className="learning-section" aria-labelledby="weak-title">
      <h2 id="weak-title">Your shakiest skills</h2>
      <p className="muted">Ranked by failed attempts, assisted passes, and misses you tagged as concept gaps. Practice one with a fresh set of exercises.</p>
      <ul className="review-grid">
        {data.weakSkills!.map((skill) => <li key={skill.id} className="surface-card review-card">
          <span className="eyebrow">{skill.kind === 'concept' ? 'Cross-course concept' : 'Module'}</span>
          <h3>{skill.title}</h3>
          <p className="muted small">{skill.failed} failed · {skill.assisted} assisted{skill.conceptGaps ? ` · ${skill.conceptGaps} tagged concept gap${skill.conceptGaps === 1 ? '' : 's'}` : ''} · {skill.attempts} attempts</p>
          <div className="review-actions"><Link className="btn secondary inline-button" to={`/practice?mode=any&skill=${encodeURIComponent(skill.id)}&start=1`}>Practice this skill</Link></div>
        </li>)}
      </ul>
    </section>}

    <section className="learning-section" aria-labelledby="skills-title">
      <h2 id="skills-title">Skill progress</h2>
      <p className="muted">Independent and assisted completions describe exercise work. Project evidence records where you used a skill outside the exercises.</p>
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
            <p className="skill-footer small">
              <span className="muted">{skill.projectEvidence.length ? `${skill.projectEvidence.length} project ${skill.projectEvidence.length === 1 ? 'demonstration' : 'demonstrations'}` : 'No project evidence yet.'}</span>
              <Link to={evidenceLink(skill.id)} aria-label={`Add project evidence for ${skill.title}`}>Add project evidence</Link>
            </p>
          </article>;
        })}
      </div>
      {visibleSkills.length > SKILL_CARD_CAP && <p className="skill-more"><button type="button" className="btn secondary" aria-expanded={showAllSkills} onClick={() => setShowAllSkills((value) => !value)}>{showAllSkills ? 'Show fewer skills' : `Show all ${visibleSkills.length.toLocaleString()} skills`}</button></p>}
      </> : <p className="muted">{!data.skills.length ? 'No skills are available yet.' : filter === 'activity' && !anyActivity && !skillQuery.trim() ? 'No activity yet. Solve an exercise to see skills here.' : 'No skills match these filters. Try another name or show all skills.'}</p>}
    </section>
  </div>;
}

export function ReviewsSection() {
  const { data, error, reload } = useLearning();
  const [busy, setBusy] = useState('');
  const [actionError, setActionError] = useState('');
  const [note, setNote] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [showAllUpcoming, setShowAllUpcoming] = useState(false);

  const defer = async (skillIds: string[], key: string) => {
    if (busy) return;
    setBusy(key); setActionError(''); setNote('');
    let done = 0;
    try {
      for (const id of skillIds) { await api.deferReview(id); done++; }
      if (skillIds.length > 1) setNote(`Snoozed ${done} ${done === 1 ? 'skill' : 'skills'} until tomorrow.`);
    } catch (e) { setActionError(errMsg(e)); }
    finally { setBusy(''); reload(); }
  };

  if (!data && error) return <p className="error" role="alert">Unable to load your reviews: {error} <button className="btn secondary" onClick={reload}>Try again</button></p>;
  if (!data) return <p className="muted" role="status">Loading your review queue…</p>;

  const reviews = data.reviews;
  const upcoming = data.upcomingReviews ?? [];
  const shown = showAll ? reviews : reviews.slice(0, REVIEW_CAP);
  const skillIds = [...new Set(reviews.map((r) => r.skillId))];

  return <div className="learning-sections">
    <section aria-labelledby="reviews-title">
      <div className="page-heading reviews-heading">
        <h2 id="reviews-title">Due now <span className="muted small">{reviews.length}</span></h2>
        {reviews.length > 0 && <div className="review-actions">
          <Link className="btn primary inline-button" to="/practice?mode=daily&start=1">Start daily review ({Math.min(reviews.length, 10)})</Link>
          <button type="button" className="btn ghost" aria-disabled={Boolean(busy) || undefined} onClick={() => void defer(skillIds, '*')}>{busy === '*' ? 'Snoozing…' : 'Snooze all until tomorrow'}</button>
        </div>}
      </div>
      <p className="muted">Each review revisits a skill with a different exercise. Concept reviews may come from an earlier course that practices the same idea. Clearing a due review without hints earns bonus XP.</p>
      {actionError && <p className="error" role="alert">Could not update the review schedule: {actionError}</p>}
      {note && <p className="success-text" role="status">{note}</p>}
      {reviews.length ? <>
        <ul className="review-grid" id="review-list">
          {shown.map((review) => <li className="surface-card review-card" key={`${review.skillId}-${review.sourceExerciseId}-${review.exerciseId}`}>
            <span className="eyebrow">{review.skillTitle}</span><h3>{review.title}</h3>
            <p className="muted small">{review.reason}</p>
            <p className="muted small">Due {displayDate(review.dueAt)}</p>
            <div className="review-actions"><Link className="btn secondary inline-button" to={review.url}>Practice</Link>
              <button className="btn ghost" aria-disabled={Boolean(busy) || undefined} onClick={() => void defer([review.skillId], review.skillId)} aria-label={`Review ${review.skillTitle} tomorrow`}>{busy === review.skillId ? 'Saving…' : 'Tomorrow'}</button></div>
          </li>)}
        </ul>
        {reviews.length > REVIEW_CAP && <p className="skill-more"><button type="button" className="btn secondary" aria-controls="review-list" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>{showAll ? `Show the first ${REVIEW_CAP}` : `Show all ${reviews.length} due reviews`}</button></p>}
      </> : <div className="empty-state">No reviews are due. Skills that need more work appear here after you practice them.</div>}
    </section>
    <section className="learning-section" aria-labelledby="upcoming-title">
      <h2 id="upcoming-title">Upcoming</h2>
      {upcoming.length ? <>
        <ul className="compact-list surface-card upcoming-list" id="upcoming-list">{(showAllUpcoming ? upcoming : upcoming.slice(0, REVIEW_CAP)).map((review) => <li key={`${review.skillId}-${review.exerciseId}`} className="upcoming-review-row">
          <div><strong>{review.skillTitle}</strong><span className="muted small">{review.title}</span><span className="muted small">{review.reason}</span></div>
          <div><span className="muted small">Due {displayDate(review.dueAt)}</span><Link className="small" to={review.url}>Practice early</Link></div>
        </li>)}</ul>
        {upcoming.length > REVIEW_CAP && <p className="skill-more"><button type="button" className="btn secondary" aria-controls="upcoming-list" aria-expanded={showAllUpcoming} onClick={() => setShowAllUpcoming((v) => !v)}>{showAllUpcoming ? `Show the first ${REVIEW_CAP}` : `Show all ${upcoming.length} upcoming`}</button></p>}
      </> : <p className="muted">Nothing is scheduled yet.</p>}
    </section>
  </div>;
}

export function LibrarySection() {
  const { data, setData, error, reload } = useLearning();
  const { hash } = useLocation();
  const [params] = useSearchParams();
  const requestedSkill = params.get('evidence') ?? '';
  const [skillId, setSkillId] = useState(requestedSkill);
  const [formOpen, setFormOpen] = useState(Boolean(requestedSkill));
  const [title, setTitle] = useState('');
  const [artifact, setArtifact] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [evidenceError, setEvidenceError] = useState('');
  const [saved, setSaved] = useState('');
  const [bookmarkBusy, setBookmarkBusy] = useState('');
  const [bookmarkError, setBookmarkError] = useState('');
  const evidenceSkillSelect = useRef<HTMLSelectElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);

  // A skill card's "Add project evidence" link opens the form with that skill picked.
  useEffect(() => { if (requestedSkill) { setSkillId(requestedSkill); setFormOpen(true); setSaved(''); } }, [requestedSkill]);
  useEffect(() => { if (data && !skillId) setSkillId(data.skills[0]?.id ?? ''); }, [data, skillId]);

  useEffect(() => {
    if (!data || !['#bookmarks', '#project-evidence'].includes(hash)) return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(hash.slice(1))?.scrollIntoView();
      if (hash === '#project-evidence' && requestedSkill) evidenceSkillSelect.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [Boolean(data), hash, requestedSkill]); // eslint-disable-line react-hooks/exhaustive-deps

  const addEvidence = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true); setEvidenceError(''); setSaved('');
    try {
      await api.projectEvidence({ skillId, title: title.trim(), artifact: artifact.trim(), note: note.trim() });
      setSaved('Project evidence saved.');
      setTitle(''); setArtifact(''); setNote('');
      setFormOpen(false);
      window.requestAnimationFrame(() => addButton.current?.focus());
      reload();
    } catch (e) { setEvidenceError(errMsg(e)); }
    finally { setSaving(false); }
  };

  const removeBookmark = async (bookmark: LearningOverview['bookmarks'][number]) => {
    if (bookmarkBusy) return;
    setBookmarkBusy(bookmark.url); setBookmarkError('');
    try {
      await api.bookmark({ courseId: bookmark.courseId, moduleId: bookmark.moduleId, lessonId: bookmark.lessonId, bookmarked: false });
      setData((previous) => previous ? { ...previous, bookmarks: previous.bookmarks.filter((item) => item.url !== bookmark.url) } : previous);
    } catch (e) { setBookmarkError(errMsg(e)); }
    finally { setBookmarkBusy(''); }
  };

  const evidence = (data?.skills ?? []).flatMap((skill) => skill.projectEvidence.map((item) => ({ ...item, skillTitle: skill.title })))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return <div className="learning-sections">
    {error && <p className="error" role="alert">Unable to load your library: {error} <button className="btn secondary" onClick={reload}>Try again</button></p>}
    {!data && !error && <p className="muted" role="status">Loading your library…</p>}
    {data && <div className="learning-bottom-grid">
      <section id="bookmarks" className="surface-card" aria-labelledby="saved-title">
        <h2 id="saved-title">Bookmarked lessons</h2>
        {bookmarkError && <p className="error" role="alert">Bookmark could not be removed: {bookmarkError}</p>}
        {data.bookmarks.length ? <ul className="compact-list">
          {data.bookmarks.map((bookmark) => <li key={bookmark.url} className="bookmark-row"><div><Link to={bookmark.url}>{bookmark.title}</Link><span className="muted small">{bookmark.courseTitle}</span></div><button className="btn ghost" aria-label={`Remove bookmark: ${bookmark.title}`} aria-disabled={Boolean(bookmarkBusy) || undefined} onClick={() => void removeBookmark(bookmark)}>{bookmarkBusy === bookmark.url ? 'Removing…' : 'Remove'}</button></li>)}
        </ul> : <p className="muted">No bookmarks yet. Bookmark a lesson to come back to it quickly.</p>}
      </section>
      <section id="project-evidence" className="surface-card" aria-labelledby="evidence-title">
        <div className="evidence-heading">
          <h2 id="evidence-title">Project evidence</h2>
          {!formOpen && <button ref={addButton} type="button" className="btn secondary" aria-expanded={false} aria-controls="evidence-form" onClick={() => { setFormOpen(true); setSaved(''); window.requestAnimationFrame(() => evidenceSkillSelect.current?.focus()); }}>Add evidence</button>}
        </div>
        <p className="muted small">Where you used a skill outside the exercises: a repository, PR, deployed feature, or local project. It does not change completion or award XP.</p>
        {saved && <p className="success-text" role="status">{saved}</p>}
        {formOpen && <form id="evidence-form" onSubmit={addEvidence} className="evidence-form">
          <label className="field-label" htmlFor="evidence-skill">Skill</label>
          <select id="evidence-skill" ref={evidenceSkillSelect} value={skillId} onChange={(e) => setSkillId(e.target.value)} required disabled={!data.skills.length}>
            {([['concept', 'Cross-course concepts'], ['module', 'Course modules']] as const).map(([kind, label]) => <optgroup key={kind} label={label}>
              {data.skills.filter((skill) => skill.kind === kind).sort((a, b) => a.title.localeCompare(b.title))
                .map((skill) => <option key={skill.id} value={skill.id}>{skill.title}</option>)}
            </optgroup>)}
          </select>
          <label className="field-label" htmlFor="evidence-project">Project or feature</label>
          <input className="text-input" id="evidence-project" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={160} placeholder="Inventory app: prevent overselling" readOnly={saving} />
          <label className="field-label" htmlFor="evidence-artifact">Artifact URL or project path</label>
          <input className="text-input" id="evidence-artifact" value={artifact} onChange={(e) => setArtifact(e.target.value)} required maxLength={1000} placeholder="https://github.com/you/project/pull/42" readOnly={saving} />
          <label className="field-label" htmlFor="evidence-note">What did you demonstrate and verify?</label>
          <textarea className="text-input" id="evidence-note" value={note} onChange={(e) => setNote(e.target.value)} required maxLength={4000} rows={4} placeholder="Describe your contribution, tradeoffs, and tests or outcomes." readOnly={saving} />
          {evidenceError && <p className="error" role="alert">Evidence could not be saved: {evidenceError}</p>}
          <div className="review-actions">
            <button className="btn primary" type="submit" aria-disabled={saving || !data.skills.length || undefined}>{saving ? 'Saving…' : 'Save evidence'}</button>
            <button className="btn ghost" type="button" onClick={() => { setFormOpen(false); window.requestAnimationFrame(() => addButton.current?.focus()); }}>Cancel</button>
          </div>
        </form>}
        {evidence.length > 0 && <ul className="evidence-list">{evidence.map((item) => {
          const href = safeArtifactLink(item.artifact);
          return <li key={item.id}><span className="eyebrow">{item.skillTitle}</span><strong>{item.title}</strong>
            <p className="artifact-reference">{href ? <a href={href} target="_blank" rel="noopener noreferrer">{item.artifact}</a> : item.artifact}</p>
            <p className="evidence-note">{item.note}</p><span className="muted small">Added {displayDate(item.createdAt)}</span></li>;
        })}</ul>}
        {!evidence.length && !formOpen && <p className="muted">Nothing recorded yet.</p>}
      </section>
    </div>}
    <NotesSection />
  </div>;
}
