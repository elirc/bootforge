import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, dailyApi, errMsg, ideasApi, SET_KIND_LABEL, type KeyIdeaView, type TodayV15, type WeeklyReview } from '../api';
import { useStats } from '../App';
import { useTitle } from '../title';
import { DailyGoal } from '../components/DailyGoal';
import { Onboarding } from '../components/Onboarding';
import { Icon } from '../icons';
import './browse.css';
import './today.css';

const SKIP_KEY = 'bootforge.onboarding-skipped';
const readSkipped = () => { try { return sessionStorage.getItem(SKIP_KEY) === '1'; } catch { return false; } };
const writeSkipped = () => { try { sessionStorage.setItem(SKIP_KEY, '1'); } catch { /* Private mode: the state flag still hides it. */ } };

const WEEKDAY = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const LONG_DAY = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
/** "2026-11-09" as a local date (not UTC midnight). */
const parseDay = (date: string) => { const [y, m, d] = date.split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** "3 reviews · 1 card · steps 1–3 of 5 · 1 re-code": what today's session holds. */
function sessionParts(session: NonNullable<TodayV15['session']>, lessonTitle?: string, generated?: TodayV15['generated']): string[] {
  const parts: string[] = [];
  if (session.reviews) parts.push(plural(session.reviews, 'review'));
  if (session.cards) parts.push(plural(session.cards, 'card'));
  if (session.redo) parts.push(plural(session.redo, 'redo', 'redos'));
  // k3: the day's one checkpoint, course review or warm-up runs between the reviews and the lesson slice.
  if (generated && !generated.done) parts.push(generated.title);
  if (session.lessonSteps) {
    const { from, to, total } = session.lessonSteps;
    parts.push(`${lessonTitle ? `${lessonTitle}: ` : ''}${from === to ? `step ${from}` : `steps ${from}–${to}`} of ${total}`);
  }
  if (session.recode) parts.push(plural(session.recode, 're-code'));
  return parts;
}

export function TodayPage() {
  useTitle('Today');
  const { refresh: refreshStats } = useStats();
  const [params, setParams] = useSearchParams();
  const [today, setToday] = useState<TodayV15 | null>(null);
  const [error, setError] = useState('');
  const [skipped, setSkipped] = useState(readSkipped);
  const ctaRef = useRef<HTMLAnchorElement>(null);
  const focusCta = useRef(false);
  const weeklyOpen = params.get('weekly') === '1';

  const load = useCallback(() => {
    let cancelled = false;
    dailyApi.today().then((value) => { if (!cancelled) { setToday(value); setError(''); } })
      .catch((e) => { if (!cancelled) setError(errMsg(e)); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => load(), [load]);
  // Work done in another tab (or a lesson left open) shows up when the learner comes back.
  useEffect(() => {
    const onFocus = () => { load(); };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [load]);
  useEffect(() => {
    if (focusCta.current && today && !today.needsProfile) { focusCta.current = false; ctaRef.current?.focus(); }
  }, [today]);
  // k3: a weakest skill that is a key idea (k2 ranks those first) shows as "Weakest key idea" with its owner lesson.
  // Today sends { id: course/module, title: the idea sentence, ideaId }; the idea is found in that course's view by id
  // (by sentence for a server without ideaId).
  const [weakIdea, setWeakIdea] = useState<KeyIdeaView | null>(null);
  const weakKey = today?.weakest ? `${today.weakest.id}|${today.weakest.title}|${today.weakest.ideaId ?? ''}` : '';
  useEffect(() => {
    setWeakIdea(null);
    const weak = today?.weakest;
    if (!weak) return;
    let cancelled = false;
    const [courseId, moduleId] = weak.id.split('/');
    if (!courseId || !moduleId) return;
    ideasApi.course(courseId).then((view) => {
      if (cancelled || !view) return;
      const ideas = view.modules.find((m) => m.id === moduleId)?.ideas ?? [];
      const found = (weak.ideaId ? ideas.find((i) => i.id === weak.ideaId) : undefined) ?? ideas.find((i) => i.idea === weak.title) ?? null;
      setWeakIdea(found);
    }, () => { /* Optional. */ });
    return () => { cancelled = true; };
  }, [weakKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error && !today) return <div className="today-page">
    <h1>Today</h1>
    <p className="error" role="alert">Unable to load today's plan: {error} <button className="btn secondary" onClick={load}>Try again</button></p>
  </div>;
  if (!today) return <div className="today-page"><p className="muted" role="status">Loading today's plan…</p></div>;

  if (weeklyOpen) return <div className="today-page">
    <WeeklyPanel onClose={(finished) => { setParams({}, { replace: false }); if (finished) load(); }} />
  </div>;

  const showOnboarding = today.needsProfile && !skipped;
  const skip = () => {
    setSkipped(true);
    writeSkipped();
    focusCta.current = true;
    // A stored goal turns needsProfile off on the server, so skipping is remembered across sessions.
    api.setDailyGoal(today.dailyGoal || 50).then(() => { refreshStats(); load(); }).catch(() => { /* Hidden for this session anyway. */ });
  };
  const saved = () => { focusCta.current = true; refreshStats(); load(); };

  const next = today.next;
  const nextUrl = next ? (next.exerciseId && !next.url.includes('?') ? `${next.url}?exercise=${encodeURIComponent(next.exerciseId)}` : next.url) : '';
  const verb = today.isNewLearner ? 'Start' : 'Continue';
  const session = today.session;
  // Older servers send no session fields: everything below treats them as absent.
  const cardsDue = today.cardsDue ?? 0;
  const redoDue = today.redoDue ?? 0;
  const reviewRow = today.reviewsQueued > 0 || today.done.reviews > 0;
  // An older server sends the count without the titles; the count still gets a row.
  const doneTitles = today.done.lessonTitles ?? [];
  const doneUntitled = Math.max(0, today.done.lessons - doneTitles.length);
  const todayDate = today.week[today.week.length - 1]?.date;
  const weekXp = today.week.reduce((sum, d) => sum + d.xp, 0);
  const activeDays = today.week.filter((d) => d.active).length;
  // After today's session (or once the day's work is done) Today closes the day, with ways to keep going.
  const closing = today.doneForToday;
  // Due items the session leaves for later (all of them once it is done); older servers send nothing.
  const moreDue = today.moreDue ?? 0;
  const dailyReview = '/practice?mode=daily&start=1';
  // k3: today's generated set (older servers send nothing).
  const generated = today.generated ?? null;

  const nextMeta = next && <p className="muted small today-next-meta">
    {plural(next.coreLeft, 'exercise')} left · about {next.minutes} min{!next.started && ' with reading'}
    {next.coreTotal > next.coreLeft && <> · {next.coreTotal - next.coreLeft} of {next.coreTotal} done</>}
  </p>;

  return (
    <div className="today-page">
      {showOnboarding && <Onboarding onSaved={saved} onSkip={skip} />}

      <header className="today-head">
        <div>
          <h1>Today</h1>
          <p className="muted today-streak">
            {today.streak > 0
              ? <><Icon name="flame" size={16} /> {plural(today.streak, 'day')} in a row{today.bestStreak > today.streak ? ` · best ${today.bestStreak}` : ''}</>
              : today.isNewLearner ? 'Solve one exercise to start a streak.' : `No streak yet today${today.bestStreak ? ` · best ${today.bestStreak} days` : ''}. One exercise starts it.`}
          </p>
        </div>
        <DailyGoal todayXp={today.todayXp} dailyGoal={today.dailyGoal} onChange={() => load()} />
      </header>

      <div className="today-grid">
        <div className="today-main">
          <section className={`surface-card today-next${closing ? ' is-closing' : ''}`} aria-labelledby="today-next-title">
            {session && !closing ? <>
              <p className="eyebrow" id="today-next-title">Today's session · about {session.minutes} min</p>
              <Link ref={ctaRef} className="btn primary today-cta" to="/practice?mode=session&start=1">
                <span className="today-cta-verb">Start today's session</span> <span>(≈{session.minutes} min)<span aria-hidden="true">{' '}→</span></span>
              </Link>
              <p className="muted small today-next-meta">{sessionParts(session, next?.title, today.generated).join(' · ')} · then a 2-minute recap</p>
              {moreDue > 0 && <p className="small today-more-due">{moreDue.toLocaleString()} more due: <Link to={dailyReview}>Practice → Daily review</Link></p>}
              {next && <p className="small today-next-alt"><Link to={nextUrl}>Or go straight to the lesson: {next.title} →</Link></p>}
            </> : closing ? <>
              <p className="eyebrow" id="today-next-title">Done for today</p>
              <h2 className="today-finished"><Icon name="check" size={18} /> That's today's work done</h2>
              <p className="muted">
                {[today.done.reviews ? plural(today.done.reviews, 'review') + ' cleared' : '', today.done.lessons ? plural(today.done.lessons, 'lesson') + ' finished' : '', today.todayXp ? `${today.todayXp.toLocaleString()} XP` : ''].filter(Boolean).join(' · ') || 'Nothing left on the plan.'}
              </p>
              {today.tomorrow && <p className="today-tomorrow">Tomorrow you start with <strong>{today.tomorrow}</strong>.</p>}
              <p className="today-finished-links">
                {next && <Link ref={ctaRef} className="btn secondary inline-button" to={nextUrl}>Keep going: {next.title}</Link>}
                {/* The day is closed: what is still due is optional, one link, not a list of unfinished rows. */}
                {moreDue > 0 ? <Link className="btn ghost inline-button" to={dailyReview}>Clear {plural(moreDue, 'more review')} <span className="muted small">(optional)</span></Link>
                  : session ? <Link className="btn ghost inline-button" to="/practice?mode=session&start=1">Another session (≈{session.minutes} min)</Link>
                  : <Link className="btn ghost inline-button" to="/practice">Practice</Link>}
              </p>
            </> : next ? <>
              <p className="eyebrow" id="today-next-title">{today.isNewLearner ? 'Your first lesson' : 'Next up'} · {next.courseTitle}</p>
              <Link ref={ctaRef} className="btn primary today-cta" to={nextUrl}>
                <span className="today-cta-verb">{verb}:</span> <span>{next.title}<span aria-hidden="true">{' '}→</span></span>
              </Link>
              {nextMeta}
            </> : <>
              <p className="eyebrow" id="today-next-title">Core path</p>
              <h2 className="today-finished">You have finished every core lesson</h2>
              <p className="muted">Keep your skills sharp with practice, or build something end to end.</p>
              <p className="today-finished-links">
                <Link ref={ctaRef} className="btn primary inline-button" to="/practice">Practice</Link>
                <Link className="btn secondary inline-button" to="/projects">Projects</Link>
              </p>
            </>}
          </section>

          <section className="today-plan" aria-labelledby="today-plan-title">
            <h2 id="today-plan-title">Today's plan</h2>
            <ul className="plan-list">
              {/* Lessons finished today are their own ticked rows; "Learn" is always the lesson still to do. */}
              {doneTitles.map((title, i) => <PlanRow key={`done-${i}`} done finished label="Done today" text={title} />)}
              {doneUntitled > 0 && <PlanRow done finished label="Done today" text={doneTitles.length ? `${plural(doneUntitled, 'more lesson')}` : plural(doneUntitled, 'lesson')} />}
              {/* Once the day is closed, reviews cleared stay as a ticked row and what is still due is one optional row. */}
              {closing ? <>
                {today.done.reviews > 0 && <PlanRow done label="Review" to="/progress?tab=reviews" text={`${today.done.reviews} cleared`} />}
                {moreDue > 0 && <PlanRow done={false} label="Review" to={dailyReview} text={`Clear ${plural(moreDue, 'more review')}`} note="Practice → Daily review" optional />}
              </> : <>
                {reviewRow && <PlanRow done={today.reviewsQueued === 0} label="Review"
                  to={today.reviewsQueued > 0 ? (session ? '/practice?mode=session&start=1' : dailyReview) : '/progress?tab=reviews'}
                  text={today.reviewsQueued > 0 ? `${today.reviewsQueued.toLocaleString()} due` : `${today.done.reviews} cleared`}
                  note={today.reviewsQueued > 0 && session && session.reviews + session.recode < today.reviewsQueued ? `today's session takes ${session.reviews + session.recode}` : today.reviewsQueued > 0 && today.done.reviews > 0 ? `${today.done.reviews} cleared today` : undefined} />}
                {cardsDue > 0 && <PlanRow done={false} label="Cards due" to={dailyReview} text={`(${cardsDue.toLocaleString()})`} note="flashcards from lessons you finished" />}
                {redoDue > 0 && <PlanRow done={false} label="Redo" to={dailyReview} text={plural(redoDue, 'item')} note="write it again from a blank editor" />}
              </>}
              {/* k3: "Checkpoint: Foundations · about 9 min"; ticked once a run of it finished today. */}
              {generated && <PlanRow done={generated.done} optional={closing && !generated.done} label={SET_KIND_LABEL[generated.kind]}
                to={generated.done ? `/course/${encodeURIComponent(generated.courseId)}` : session ? '/practice?mode=session&start=1' : generated.url}
                text={`${generated.title.replace(new RegExp(`^${SET_KIND_LABEL[generated.kind]}:\\s*`), '')}${generated.done ? '' : ` · about ${generated.minutes} min`}`}
                note={generated.done ? 'done today' : session && !closing ? "in today's session" : undefined} />}
              {next && !closing && <PlanRow done={false} label="Learn" to={nextUrl} text={next.title}
                note={session?.lessonSteps ? `today: ${session.lessonSteps.from === session.lessonSteps.to ? `step ${session.lessonSteps.from}` : `steps ${session.lessonSteps.from}–${session.lessonSteps.to}`}` : next.coreTotal > next.coreLeft ? `${next.coreTotal - next.coreLeft} of ${next.coreTotal} done` : undefined} />}
              {!next && <PlanRow done label="Learn" to="/courses" text="Core path finished" />}
              {today.projectStep && <PlanRow done={false} label="Project" to={today.projectStep.url}
                text={`${today.projectStep.projectTitle}${today.projectStep.stepNumber ? `, step ${today.projectStep.stepNumber}` : ''}: ${today.projectStep.stepTitle}`}
                note={today.projectStep.why} optional />}
              {today.stretch && <PlanRow done={today.done.challenges > 0} label="Stretch" to={today.stretch.url}
                text={today.stretch.title} note={`Challenge from ${today.stretch.lessonTitle}`} optional />}
            </ul>
          </section>
        </div>

        <aside className="today-side" aria-label="This week">
          {today.weekly?.due && <section className="surface-card today-weekly">
            <p><strong>Your weekly review</strong> <span className="muted small">· about 10 min</span></p>
            <p className="muted small">What moved this week, what you keep missing, one thing you would explain to a colleague, and next week's plan.</p>
            <Link className="btn secondary inline-button" to="/?weekly=1">Start the weekly review</Link>
          </section>}
          {today.testOut && <section className="surface-card today-testout">
            <p><strong>Already know {today.testOut.title}?</strong></p>
            <p className="muted small">A placement check of about 15 minutes: quick questions for each module and a short coding task for every other one. Modules you pass are marked as tested out and skipped.</p>
            <Link className="btn secondary inline-button" to={`/practice?mode=check&course=${encodeURIComponent(today.testOut.courseId)}&start=1`}>Take the placement check</Link>
          </section>}

          <section className="surface-card today-week" aria-labelledby="today-week-title">
            <div className="today-week-head">
              <h2 id="today-week-title">This week</h2>
              <span className="muted small">{weekXp.toLocaleString()} XP · {plural(activeDays, 'active day')}</span>
            </div>
            <ol className="week-strip">
              {today.week.map((day) => {
                const date = parseDay(day.date);
                const isToday = day.date === todayDate;
                return <li key={day.date} className={`week-day${day.active ? ' active' : ''}${isToday ? ' today' : ''}`}
                  aria-label={`${LONG_DAY.format(date)}${isToday ? ' (today)' : ''}: ${day.active ? `${day.xp} XP` : 'no activity'}`}>
                  <span className="week-name" aria-hidden="true">{WEEKDAY.format(date).slice(0, 2)}</span>
                  <span className="week-dot" aria-hidden="true" />
                  <span className="week-xp" aria-hidden="true">{day.xp || ''}</span>
                </li>;
              })}
            </ol>
            {today.weakest && weakIdea && <p className="small today-weakest">
              Weakest key idea: <strong>{weakIdea.idea}</strong>{' '}
              <Link to={weakIdea.ownerUrl}>Revisit the lesson →</Link>{' '}
              <Link to={`/practice?mode=drill&ideas=${encodeURIComponent(weakIdea.id)}&start=1`}>Drill it →</Link>
            </p>}
            {today.weakest && !weakIdea && <p className="small today-weakest">
              Weakest skill: <strong>{today.weakest.title}</strong>{' '}
              <Link to={`/practice?mode=drill&skill=${encodeURIComponent(today.weakest.id)}&start=1`}>Drill it →</Link>
            </p>}
          </section>
          {error && <p className="error small" role="alert">Could not refresh: {error}</p>}
        </aside>
      </div>
    </div>
  );
}

function PlanRow({ done, label, text, to, note, optional, finished }: { done: boolean; label: string; text: string; to?: string; note?: string; optional?: boolean; finished?: boolean }) {
  const body = <>
    <span className="plan-label">{label}:</span> <span className="plan-text">{text}</span>
    {done && !finished && <span className="visually-hidden"> (done today)</span>}
    {!done && !optional && <span className="visually-hidden"> (not done yet)</span>}
    {optional && !done && <span className="muted small"> (optional)</span>}
  </>;
  return <li className={`plan-row${done ? ' done' : ''}${finished ? ' finished' : ''}`}>
    <span className="plan-check" aria-hidden="true">{done && <Icon name="check" size={12} />}</span>
    {to ? <Link to={to} className="plan-link">{body}</Link> : <span className="plan-link">{body}</span>}
    {note && <span className="muted small plan-note">{note}</span>}
  </li>;
}

const MISS_LABEL: Record<string, string> = { concept: 'concept gap', misread: 'misread', syntax: 'syntax slip', careless: 'careless slip' };

/** The weekly review ritual (/?weekly=1): what moved, repeated misses, one explanation saved to notes, next week. */
function WeeklyPanel({ onClose }: { onClose: (finished: boolean) => void }) {
  useTitle('Weekly review · Today');
  const [review, setReview] = useState<WeeklyReview | null>(null);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    let cancelled = false;
    dailyApi.weekly().then((value) => { if (!cancelled) setReview(value); }).catch((e) => { if (!cancelled) setError(errMsg(e)); });
    headingRef.current?.focus();
    return () => { cancelled = true; };
  }, []);
  const finish = async (save: boolean) => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const target = review?.noteLesson;
      await dailyApi.finishWeekly(save && target && text.trim() ? { text, courseId: target.courseId, moduleId: target.moduleId, lessonId: target.lessonId } : {});
      onClose(true);
    } catch (e) { setError(errMsg(e)); setBusy(false); }
  };
  return <section className="surface-card today-weekly-panel" aria-labelledby="weekly-title">
    <p className="breadcrumb"><button type="button" className="link-button" onClick={() => onClose(false)}>Today</button> / Weekly review</p>
    <h1 id="weekly-title" ref={headingRef} tabIndex={-1}>Your week in review</h1>
    {!review && !error && <p className="muted" role="status">Gathering your week…</p>}
    {error && <p className="error" role="alert">{error}</p>}
    {review && <>
      <p className="muted small weekly-stats">{plural(review.stats.activeDays, 'active day')} · {review.stats.xp.toLocaleString()} XP · {plural(review.stats.solved, 'exercise')} solved · {plural(review.stats.reviewsCleared, 'review')} cleared · {plural(review.stats.lessonsDone, 'lesson')} finished</p>
      <div className="weekly-grid">
        <section aria-labelledby="weekly-moved">
          <h2 id="weekly-moved">Skills that moved</h2>
          {review.moved.length ? <ul className="weekly-list">{review.moved.map((row) => <li key={row.id}>
            <span className="weekly-item-title">{row.title}</span>
            <span className="muted small">+{row.solved} core · {row.before} → {row.after} of {row.total}</span>
            <span className="xpbar" aria-hidden="true"><span className="xpfill" style={{ width: `${row.total ? Math.round((row.after / row.total) * 100) : 0}%` }} /></span>
          </li>)}</ul> : <p className="muted small">No core progress this week.</p>}
        </section>
        <section aria-labelledby="weekly-misses">
          <h2 id="weekly-misses">Repeated misses</h2>
          {review.misses.length ? <ul className="weekly-list">{review.misses.map((row) => <li key={row.exerciseId}>
            <Link to={row.url} className="weekly-item-title">{row.title}</Link>
            <span className="muted small">{row.lessonTitle} · missed {row.misses}×{row.tags.length ? ` · ${row.tags.map((t) => MISS_LABEL[t] ?? t).join(', ')}` : ''}</span>
          </li>)}</ul> : <p className="muted small">Nothing missed twice. Good.</p>}
        </section>
      </div>
      <section aria-labelledby="weekly-explain" className="weekly-explain">
        <h2 id="weekly-explain">What I'd explain to a colleague</h2>
        {review.noteLesson ? <>
          <label className="muted small" htmlFor="weekly-text">Two or three sentences on one idea from this week. Saved to your notes for <strong>{review.noteLesson.title}</strong>.</label>
          <textarea id="weekly-text" className="text-input" rows={4} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
        </> : <p className="muted small">Work on a lesson this week and this note will be saved with it.</p>}
      </section>
      <section aria-labelledby="weekly-plan">
        <h2 id="weekly-plan">Next week</h2>
        <ul className="weekly-list">
          {review.plan.lessons.map((lesson) => <li key={lesson.url}><Link to={lesson.url} className="weekly-item-title">{lesson.title}</Link> <span className="muted small">{lesson.courseTitle}</span></li>)}
          {review.plan.projectStep && <li><Link to={review.plan.projectStep.url} className="weekly-item-title">{review.plan.projectStep.projectTitle}: {review.plan.projectStep.stepTitle}</Link> <span className="muted small">project</span></li>}
          {review.plan.reviewsNextWeek !== null && <li><span className="weekly-item-title">{plural(review.plan.reviewsNextWeek, 'review')}</span> <span className="muted small">due over the next 7 days</span></li>}
        </ul>
      </section>
      <div className="review-actions weekly-actions">
        <button type="button" className="btn primary" aria-disabled={busy || undefined} onClick={() => void finish(true)}>{busy ? 'Saving…' : text.trim() ? 'Save and finish' : 'Finish the review'}</button>
        <button type="button" className="btn ghost" onClick={() => void finish(false)}>Skip this week</button>
      </div>
    </>}
  </section>;
}
