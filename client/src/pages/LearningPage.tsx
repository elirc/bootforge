import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { api, errMsg, ideasApi, type KeySkillsView, type LearningOverview } from '../api';
import { NotesSection } from './NotesPage';

// k3: the key skills list (same chunk as /skills); the Progress Skills tab shows it in place of the module cards.
const KeySkillsBody = lazy(() => import('./KeySkillsPage').then((m) => ({ default: m.KeySkillsBody })));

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
const MODE_LABELS: Record<string, string> = { recode: 'Re-code', alternate: 'Re-code (twin)', card: 'Card', check: 'Check' };

/** Reviews and cards falling due on each of the next 14 days (today includes everything overdue). */
function Forecast({ days }: { days: { date: string; reviews: number; cards: number }[] }) {
  const max = Math.max(1, ...days.map((day) => day.reviews + day.cards));
  const label = (date: string, i: number) => i === 0 ? 'Today' : new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' });
  const totalAhead = days.slice(1).reduce((sum, day) => sum + day.reviews + day.cards, 0);
  return <div className="surface-card forecast">
    <h3 className="forecast-title">Next 14 days <span className="muted small">{totalAhead} more coming</span></h3>
    <ol className="forecast-list">
      {days.map((day, i) => <li key={day.date} className="forecast-day">
        <span className="forecast-label small">{label(day.date, i)}</span>
        <span className="forecast-bar" aria-hidden="true">
          <span className="forecast-reviews" style={{ width: `${day.reviews / max * 100}%` }} />
          <span className="forecast-cards" style={{ width: `${day.cards / max * 100}%` }} />
        </span>
        <span className="forecast-count small">{day.reviews}{day.cards ? <span className="muted"> + {day.cards} {day.cards === 1 ? 'card' : 'cards'}</span> : null}</span>
      </li>)}
    </ol>
  </div>;
}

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
  // k3: key skills, when the server has any (null: no feature or no ideas file; the page then stays as it was).
  const [keySkills, setKeySkills] = useState<KeySkillsView | null>(null);
  useEffect(() => {
    let cancelled = false;
    ideasApi.skills().then((value) => { if (!cancelled) setKeySkills(value && value.tracks.length ? value : null); }, () => { /* Optional. */ });
    return () => { cancelled = true; };
  }, []);
  const ideaById = new Map((keySkills?.tracks ?? []).flatMap((t) => t.courses.flatMap((c) => c.modules.flatMap((m) => m.ideas))).map((i) => [i.id, i]));

  if (!data && error) return <p className="error" role="alert">Unable to load your skills: {error} <button className="btn secondary" onClick={reload}>Try again</button></p>;
  if (!data) return <p className="muted" role="status">Loading your skill progress…</p>;

  // Module skills only: cross-course concept cards ("42/872") gave no sense of growth (E-15).
  const modules = data.skills.filter((skill) => skill.kind !== 'concept');
  const independent = modules.filter((skill) => skill.independent > 0).length;
  const mastered = modules.filter((skill) => (skill.lessons ?? 0) > 0 && skill.lessonsMastered === skill.lessons).length;
  const hasLegacy = modules.some((skill) => skill.legacy > 0);
  const demonstrated = data.skills.filter((skill) => skill.projectEvidence.length > 0).length;
  const hasActivity = (skill: LearningOverview['skills'][number]) => skill.independent + skill.assisted + skill.legacy > 0 || skill.projectEvidence.length > 0;
  const anyActivity = modules.some(hasActivity);
  const filter = skillFilter ?? (anyActivity ? 'activity' : 'all');
  const visibleSkills = modules.filter((skill) => {
    const matchesTitle = skill.title.toLowerCase().includes(skillQuery.trim().toLowerCase());
    const matchesFilter = filter === 'all' || (filter === 'activity' && hasActivity(skill)) || (filter === 'evidence' && skill.projectEvidence.length > 0) ||
      (filter === 'mastered' && (skill.lessons ?? 0) > 0 && skill.lessonsMastered === skill.lessons);
    return matchesTitle && matchesFilter;
  });
  const shownSkills = showAllSkills ? visibleSkills : visibleSkills.slice(0, SKILL_CARD_CAP);

  return <div className="learning-sections">
    {anyActivity && <div className="learning-metrics skills-metrics">
      <div className="surface-card"><strong>{mastered}</strong><span>Modules mastered</span><span className="muted small">Every core lesson passed without help</span></div>
      <div className="surface-card"><strong>{independent}</strong><span>Modules practiced on your own</span></div>
      <div className="surface-card"><strong>{demonstrated}</strong><span>Skills shown in a project</span><span className="muted small">From passed project steps</span></div>
    </div>}
    {hasLegacy && <p className="muted small">Earlier completions are kept separately because help was not tracked when you completed them.</p>}

    {Boolean(data.weakSkills?.length) && <section className="learning-section" aria-labelledby="weak-title">
      <h2 id="weak-title">{data.weakSkills!.every((s) => s.ideaId) ? 'Weakest key ideas' : data.weakSkills!.some((s) => s.ideaId) ? 'Weakest key ideas and skills' : 'Your shakiest skills'}</h2>
      <p className="muted">Ranked by failed attempts, assisted passes, and misses you tagged as concept gaps. Practice one with a fresh set of exercises.</p>
      <ul className="review-grid">
        {data.weakSkills!.map((skill) => {
          // k3: a weak key idea links to its owner lesson and drills the idea itself.
          const idea = skill.ideaId ? ideaById.get(skill.ideaId) : undefined;
          return <li key={skill.ideaId ?? skill.id} className="surface-card review-card">
            <span className="eyebrow">{skill.ideaId ? 'Key idea' : skill.kind === 'concept' ? 'Cross-course concept' : 'Module'}</span>
            <h3>{skill.title}</h3>
            <p className="muted small">{skill.failed} failed · {skill.assisted} assisted{skill.conceptGaps ? ` · ${skill.conceptGaps} tagged concept gap${skill.conceptGaps === 1 ? '' : 's'}` : ''} · {skill.attempts} attempts</p>
            <div className="review-actions">{skill.ideaId
              ? <>{idea && <Link className="btn secondary inline-button" to={idea.ownerUrl}>Revisit the lesson</Link>}
                <Link className="btn ghost inline-button" to={`/practice?mode=drill&ideas=${encodeURIComponent(skill.ideaId)}&start=1`}>Drill this idea</Link></>
              : <Link className="btn secondary inline-button" to={`/practice?mode=any&skill=${encodeURIComponent(skill.id)}&start=1`}>Practice this skill</Link>}</div>
          </li>;
        })}
      </ul>
    </section>}

    {keySkills && <section className="learning-section" aria-labelledby="key-skills-title">
      <h2 id="key-skills-title">Key skills</h2>
      <p className="muted skills-progress-link">The ideas each course wants you to keep. <Link to="/skills">Open the key skills page</Link>. Module cards are below, under "Module progress".</p>
      <Suspense fallback={<p className="muted" role="status">Loading your key skills…</p>}><KeySkillsBody data={keySkills} headingLevel={3} /></Suspense>
    </section>}

    <ModuleCards keyed={!!keySkills}>
    <section className="learning-section" aria-labelledby="skills-title">
      <h2 id="skills-title">{keySkills ? 'Module progress' : 'Skill progress'}</h2>
      <p className="muted">One card per course module. A lesson is mastered once every core exercise in it has a pass without hints or a revealed answer. Project evidence comes from passed project steps.</p>
      <div className="skill-filters">
        <div><label className="field-label" htmlFor="skill-search">Find a module</label><input className="text-input" id="skill-search" type="search" value={skillQuery} onChange={(e) => { setSkillQuery(e.target.value); setShowAllSkills(false); }} placeholder="Filter by name" /></div>
        <div><label className="field-label" htmlFor="skill-filter">Show</label><select id="skill-filter" value={filter} onChange={(e) => { setSkillFilter(e.target.value); setShowAllSkills(false); }}><option value="all">All modules</option><option value="activity">Modules with activity</option><option value="mastered">Mastered modules</option><option value="evidence">Modules with project evidence</option></select></div>
      </div>
      <p className="muted small" role="status">{visibleSkills.length === modules.length
        ? `Showing ${shownSkills.length.toLocaleString()} of ${modules.length.toLocaleString()} modules`
        : `${visibleSkills.length.toLocaleString()} of ${modules.length.toLocaleString()} modules match${shownSkills.length < visibleSkills.length ? ` · showing the first ${shownSkills.length}` : ''}`}</p>
      {visibleSkills.length ? <><div className="skill-grid">
        {shownSkills.map((skill) => {
          const lessons = skill.lessons ?? 0;
          const masteredLessons = skill.lessonsMastered ?? 0;
          const complete = skill.lessonsComplete ?? 0;
          return <article key={skill.id} className="surface-card skill-card">
            <div className="skill-heading"><h3>{skill.title}</h3><span className="muted small">{lessons ? `${masteredLessons}/${lessons} lessons mastered` : 'Optional practice'}</span></div>
            {lessons > 0 && <div className="skill-progress" role="img" aria-label={`${masteredLessons} mastered and ${Math.max(0, complete - masteredLessons)} complete with items to redo, of ${lessons} lessons`}>
              <span className="independent" style={{ width: `${masteredLessons / lessons * 100}%` }} />
              <span className="assisted" style={{ width: `${Math.max(0, complete - masteredLessons) / lessons * 100}%` }} />
            </div>}
            <div className="skill-counts">
              {lessons > 0 && <span className="independent-text">{masteredLessons} mastered</span>}
              {complete > masteredLessons && <span className="assisted-text">{complete - masteredLessons} complete, items to redo</span>}
              {skill.independent > 0 && <span className="muted">{skill.independent} exercises on your own</span>}
              {skill.legacy > 0 && <span className="muted">{skill.legacy} earlier</span>}
            </div>
            {skill.projectEvidence.length > 0 && <p className="skill-footer small"><span className="muted">{skill.projectEvidence.length} project {skill.projectEvidence.length === 1 ? 'step' : 'steps'}</span>
              <Link to={evidenceLink(skill.id)}>See evidence</Link></p>}
          </article>;
        })}
      </div>
      {visibleSkills.length > SKILL_CARD_CAP && <p className="skill-more"><button type="button" className="btn secondary" aria-expanded={showAllSkills} onClick={() => setShowAllSkills((value) => !value)}>{showAllSkills ? 'Show fewer modules' : `Show all ${visibleSkills.length.toLocaleString()} modules`}</button></p>}
      </> : <p className="muted">{!modules.length ? 'No skills are available yet.' : filter === 'activity' && !anyActivity && !skillQuery.trim() ? 'No activity yet. Solve an exercise to see modules here.' : 'No modules match these filters. Try another name or show all modules.'}</p>}
    </section>
    </ModuleCards>
  </div>;
}

/** k3: with key skills on the tab, the module cards fold away behind one toggle (they stay for courses without ideas). */
function ModuleCards({ keyed, children }: { keyed: boolean; children: ReactNode }) {
  if (!keyed) return <>{children}</>;
  return <details className="module-cards-fold">
    <summary className="btn secondary">Module progress cards (every module)</summary>
    {children}
  </details>;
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
  const redo = data.redo ?? [];
  const shown = showAll ? reviews : reviews.slice(0, REVIEW_CAP);
  const skillIds = [...new Set(reviews.map((r) => r.skillId))];
  const cards = reviews.filter((r) => r.mode === 'card').length;
  const recodes = reviews.filter((r) => r.mode === 'recode' || r.mode === 'alternate').length;
  const total = reviews.length + redo.length;

  return <div className="learning-sections">
    <section aria-labelledby="reviews-title">
      <div className="page-heading reviews-heading">
        <h2 id="reviews-title">Due now <span className="muted small">{total}</span></h2>
        {total > 0 && <div className="review-actions">
          <Link className="btn primary inline-button" to="/practice?mode=daily&start=1">Start today's reviews</Link>
          {reviews.length > 0 && <button type="button" className="btn ghost" aria-disabled={Boolean(busy) || undefined} onClick={() => void defer(skillIds, '*')}>{busy === '*' ? 'Snoozing…' : 'Snooze all until tomorrow'}</button>}
        </div>}
      </div>
      <p className="muted">{total > 0 ? <>The whole queue: {reviews.length - cards} {reviews.length - cards === 1 ? 'review' : 'reviews'} ({recodes} re-coded from memory), {cards} {cards === 1 ? 'card' : 'cards'}{data.newCards ? ` plus ${data.newCards} new` : ''}, and {redo.length} {redo.length === 1 ? 'redo' : 'redos'}. A daily session takes a few at a time. </> : null}
        Code you learned comes back on day 1, 7 and 30 to re-write from a blank editor, then at growing intervals with no cap; an item retires after two passes at long intervals. Quick formats get one next-day check.</p>
      {data.forecast && data.forecast.length > 0 && <Forecast days={data.forecast} />}
      {redo.length > 0 && <section className="learning-section" aria-labelledby="redo-title">
        <h3 id="redo-title">To redo <span className="muted small">{redo.length}</span></h3>
        <p className="muted small">Core exercises you passed with help (a hint, the solution, a copied answer), and extra practice your miss tags asked for. Redo them from a blank editor to master their lessons. The path does not wait for them.</p>
        <ul className="compact-list surface-card upcoming-list">{redo.map((item) => <li key={item.exerciseId} className="upcoming-review-row">
          <div><strong>{item.lessonTitle}</strong><span className="muted small">{item.title}</span><span className="muted small">{item.reason}</span></div>
          <div><span className="muted small">{item.kind === 'redo' ? 'Redo' : 'Extra practice'}</span></div>
        </li>)}</ul>
      </section>}
      {actionError && <p className="error" role="alert">Could not update the review schedule: {actionError}</p>}
      {note && <p className="success-text" role="status">{note}</p>}
      {reviews.length ? <>
        <ul className="review-grid" id="review-list">
          {shown.map((review) => <li className="surface-card review-card" key={`${review.skillId}-${review.sourceExerciseId}-${review.exerciseId}`}>
            <span className="eyebrow">{review.skillTitle}</span><h3>{review.title}</h3>
            <p className="muted small"><span className="review-mode-tag">{MODE_LABELS[review.mode] ?? 'Review'}</span> {review.reason}</p>
            <p className="muted small">Due {displayDate(review.dueAt)}</p>
            {/* Every due item is answered in the daily review, which presents it the way it counts (blank editor for
                re-codes, from memory for checks); the lesson page shows your old answer. */}
            <div className="review-actions"><Link className="btn secondary inline-button" to="/practice?mode=daily&start=1">{review.mode === 'recode' || review.mode === 'alternate' ? 'Re-code in a session' : 'Review in a session'}</Link>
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
  // A module card's "See evidence" link names a skill; its rows are listed first.
  const requestedSkill = params.get('evidence') ?? '';
  const [bookmarkBusy, setBookmarkBusy] = useState('');
  const [bookmarkError, setBookmarkError] = useState('');

  useEffect(() => {
    if (!data || !['#bookmarks', '#project-evidence'].includes(hash)) return;
    const frame = window.requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView());
    return () => window.cancelAnimationFrame(frame);
  }, [Boolean(data), hash]); // eslint-disable-line react-hooks/exhaustive-deps

  const removeBookmark = async (bookmark: LearningOverview['bookmarks'][number]) => {
    if (bookmarkBusy) return;
    setBookmarkBusy(bookmark.url); setBookmarkError('');
    try {
      await api.bookmark({ courseId: bookmark.courseId, moduleId: bookmark.moduleId, lessonId: bookmark.lessonId, bookmarked: false });
      setData((previous) => previous ? { ...previous, bookmarks: previous.bookmarks.filter((item) => item.url !== bookmark.url) } : previous);
    } catch (e) { setBookmarkError(errMsg(e)); }
    finally { setBookmarkBusy(''); }
  };

  // Evidence is recorded automatically when a project step passes its checks (artifact "project:<id>/<step>");
  // entries from the old manual form are kept and marked as self-reported.
  const evidence = (data?.skills ?? []).flatMap((skill) => skill.projectEvidence.map((item) => ({ ...item, skillTitle: skill.title })))
    .sort((a, b) => Number(b.skillId === requestedSkill) - Number(a.skillId === requestedSkill) || b.createdAt.localeCompare(a.createdAt));
  // One project step records a row per skill: show the step once, with its skills.
  const steps = new Map<string, { title: string; note: string; artifact: string; createdAt: string; automatic: boolean; skills: string[] }>();
  for (const item of evidence) {
    const automatic = item.artifact.startsWith('project:');
    const key = automatic ? item.artifact : `manual:${item.id}`;
    const entry = steps.get(key) ?? { title: item.title, note: item.note, artifact: item.artifact, createdAt: item.createdAt, automatic, skills: [] };
    if (!entry.skills.includes(item.skillTitle)) entry.skills.push(item.skillTitle);
    steps.set(key, entry);
  }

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
        <div className="evidence-heading"><h2 id="evidence-title">Project evidence</h2></div>
        <p className="muted small">Recorded for you when a project step passes its checks (<code>bf check</code>), against the skills that step uses. It does not change lesson completion.</p>
        {steps.size > 0 ? <ul className="evidence-list">{[...steps.entries()].map(([key, item]) => {
          const href = safeArtifactLink(item.artifact);
          return <li key={key}><span className="eyebrow">{item.skills.join(' · ')}</span><strong>{item.title}</strong>
            {!item.automatic && <p className="artifact-reference">{href ? <a href={href} target="_blank" rel="noopener noreferrer">{item.artifact}</a> : item.artifact}</p>}
            <p className="evidence-note">{item.note}</p>
            <span className="muted small">{item.automatic ? 'Passed' : 'Added (self-reported)'} {displayDate(item.createdAt)}</span></li>;
        })}</ul> : <p className="muted">Nothing yet. Pass a step of a <Link to="/projects">project</Link> and it shows up here.</p>}
      </section>
    </div>}
    <NotesSection />
  </div>;
}
