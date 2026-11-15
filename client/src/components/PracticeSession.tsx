import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { api, setGradeContext, type PracticeMode, type PracticeSet, type PublicExercise } from '../api';
import { ExercisePanel } from './ExercisePanel';

export type Outcome = 'passed' | 'missed' | 'skipped';

/** Reads the grade response ExercisePanel may pass along; every field is optional and checked. */
function gradeInfo(result: unknown): { xp: number; cleared: boolean; testedOut: string | null } | null {
  if (!result || typeof result !== 'object') return null;
  const r = result as { xpAwarded?: unknown; reviewCleared?: unknown; testedOut?: { title?: unknown } };
  return {
    xp: typeof r.xpAwarded === 'number' && Number.isFinite(r.xpAwarded) ? r.xpAwarded : 0,
    cleared: r.reviewCleared === true,
    testedOut: r.testedOut && typeof r.testedOut.title === 'string' ? r.testedOut.title : null,
  };
}

const formatMs = (ms: number) => {
  const seconds = Math.round(ms / 1000);
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;
};

export interface SessionSummaryInfo { passed: number; missed: number; skipped: number; total: number; cleared: number; xp: number; testedOut: string[] }

/**
 * Runs one practice set item by item: the progress strip, the exercise panels, Skip/Next, and the summary
 * (with the skill-check placement report). Used by Practice and by the Today screen, so every session in the
 * app behaves the same. Optional timed mode: a countdown for the whole session, time per item recorded and
 * shown in the summary; nothing is penalised.
 */
export function PracticeSession({ set, mode, onExit, onRestart, restartLabel, exitLabel = 'Change filters', timeLimitSeconds, breadcrumb, afterSummary, onFinished }: {
  set: PracticeSet;
  mode: PracticeMode;
  onExit: () => void;
  onRestart?: () => void;
  restartLabel?: string;
  exitLabel?: string;
  /** Timed mode: total seconds for the session (a countdown; going over is fine and just shown). */
  timeLimitSeconds?: number | null;
  breadcrumb?: ReactNode;
  /** Extra actions under the summary (e.g. "check the next placement course"). */
  afterSummary?: (summary: SessionSummaryInfo) => ReactNode;
  onFinished?: (summary: SessionSummaryInfo) => void;
}) {
  const items = set.items;
  const [index, setIndex] = useState(0);
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  const [xpById, setXpById] = useState<Record<string, number>>({});
  const [cleared, setCleared] = useState<Record<string, true>>({});
  const [testedOut, setTestedOut] = useState<string[]>([]);
  // Time spent per item (ms), accumulated while that item is on screen.
  const [timeById, setTimeById] = useState<Record<string, number>>({});
  const shownAt = useRef(Date.now());
  const sessionStart = useRef(Date.now());
  const [now, setNow] = useState(Date.now());
  const panelRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLOListElement>(null);
  const summaryHeadingRef = useRef<HTMLHeadingElement>(null);
  const logged = useRef(false);
  const finished = index >= items.length;
  const isCheck = items.length > 0 && items.every((entry) => entry.reason === 'check');
  // Section checkpoint (wave 16): one try per item like a skill check, and no per-item verdict until the result screen.
  const isCheckpoint = items.length > 0 && items.every((entry) => entry.reason === 'checkpoint');
  const oneTry = isCheck || isCheckpoint;
  const timed = Boolean(timeLimitSeconds);

  // Grade requests made during a skill check carry context 'check', so failed probes schedule no reviews.
  useEffect(() => { setGradeContext(isCheck ? 'check' : isCheckpoint ? 'checkpoint' : undefined); return () => setGradeContext(undefined); }, [isCheck, isCheckpoint]);
  useEffect(() => { if (!finished) panelRef.current?.focus(); }, [index, finished]);
  useEffect(() => { if (finished) summaryHeadingRef.current?.focus(); }, [finished]);
  useEffect(() => {
    if (!timed || finished) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [timed, finished]);
  // On phones the progress strip is one sideways-scrolling row; keep the current step centred in it.
  useEffect(() => {
    const strip = progressRef.current;
    const step = strip?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!strip || !step || strip.scrollWidth <= strip.clientWidth) return;
    const s = strip.getBoundingClientRect(), e = step.getBoundingClientRect();
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    strip.scrollBy({ left: e.left + e.width / 2 - (s.left + s.width / 2), behavior: reduce ? 'auto' : 'smooth' });
  }, [index]);

  /** Book the time on the current item, then move. */
  const goTo = (next: number) => {
    const current = items[index];
    const spent = Date.now() - shownAt.current;
    if (current && !finished) setTimeById((m) => ({ ...m, [current.exercise.id]: (m[current.exercise.id] ?? 0) + spent }));
    shownAt.current = Date.now();
    setIndex(next);
  };
  const advance = () => goTo(index + 1);

  const passed = items.filter((entry) => outcomes[entry.exercise.id] === 'passed').length;
  const skipped = items.filter((entry) => outcomes[entry.exercise.id] === 'skipped').length;
  const notPassed = items.length - passed - skipped;
  const xpTotal = Object.values(xpById).reduce((sum, n) => sum + n, 0);
  const clearedCount = Object.keys(cleared).length;
  const summary: SessionSummaryInfo = { passed, missed: notPassed, skipped, total: items.length, cleared: clearedCount, xp: xpTotal, testedOut };

  useEffect(() => {
    if (!finished || logged.current || !items.length) return;
    logged.current = true;
    onFinished?.(summary);
    // Recorded for the weekly review (timed minutes); no penalty and nothing depends on it.
    void api.logSession({ mode, timed, ...(timeLimitSeconds ? { limitSeconds: timeLimitSeconds } : {}),
      items: items.map((entry) => ({ exerciseId: entry.exercise.id, ms: timeById[entry.exercise.id] ?? 0, outcome: outcomes[entry.exercise.id] ?? null })) }).catch(() => {});
  }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!items.length) return null;
  const item = items[Math.min(index, items.length - 1)];
  const last = index === items.length - 1;
  const lessonSkill = item.skillTitle === `${item.courseTitle}: ${item.lessonTitle}`;
  const hadReviews = items.some((entry) => entry.reason === 'review');
  // Lesson URL without the ?exercise= deep link, for "study this lesson" links in the check summary.
  const lessonUrl = (url: string) => url.split('?')[0];
  const firstGap = isCheck ? items.find((entry) => outcomes[entry.exercise.id] !== 'passed') : undefined;
  const recordPass = (id: string, result?: unknown) => {
    // A skill-check probe is decided by its single try; a pass can't overwrite a miss.
    setOutcomes((o) => (oneTry && o[id] === 'missed' ? o : { ...o, [id]: 'passed' }));
    const info = gradeInfo(result);
    if (!info) return;
    setXpById((m) => ({ ...m, [id]: (m[id] ?? 0) + info.xp }));
    if (info.cleared) setCleared((m) => ({ ...m, [id]: true }));
    if (info.testedOut) setTestedOut((list) => (list.includes(info.testedOut!) ? list : [...list, info.testedOut!]));
  };
  const elapsed = now - sessionStart.current;
  const remaining = timeLimitSeconds ? timeLimitSeconds * 1000 - elapsed : 0;
  // Check summary: one row per lesson (two probes each).
  const checkLessons = isCheck ? [...new Map(items.map((entry) => [lessonUrl(entry.url), entry])).values()].map((entry) => {
    const probes = items.filter((other) => lessonUrl(other.url) === lessonUrl(entry.url));
    const passedAll = probes.every((probe) => outcomes[probe.exercise.id] === 'passed');
    const anySkipped = probes.some((probe) => outcomes[probe.exercise.id] === 'skipped');
    return { entry, passedAll, anySkipped, tested: testedOut.includes(entry.lessonTitle) };
  }) : [];
  const totalTime = Object.values(timeById).reduce((sum, ms) => sum + ms, 0);

  return <div className="practice-session">
    {breadcrumb}
    {timed && !finished && <p className={`session-timer small${remaining < 0 ? ' over' : ''}`} role="timer" aria-live="off">
      ⏱ {remaining >= 0 ? `${formatMs(remaining)} left` : `${formatMs(-remaining)} over — no penalty, keep going`}</p>}
    <ol className="practice-progress" aria-label="Session progress" ref={progressRef}>
      {items.map((entry, i) => <li key={entry.exercise.id}><button type="button"
        className={`ex-tab${i === index ? ' active' : ''}${outcomes[entry.exercise.id] === 'passed' ? ' solved' : ''}${outcomes[entry.exercise.id] === 'skipped' ? ' skipped' : ''}`}
        onClick={() => goTo(i)} aria-current={i === index ? 'step' : undefined}
        aria-label={`Exercise ${i + 1}: ${entry.exercise.title}${outcomes[entry.exercise.id] ? `, ${isCheckpoint && outcomes[entry.exercise.id] !== 'skipped' ? 'answered' : outcomes[entry.exercise.id]}` : ''}`}>
        {isCheckpoint && outcomes[entry.exercise.id] && outcomes[entry.exercise.id] !== 'skipped' ? '•' : outcomes[entry.exercise.id] === 'passed' ? '✓' : outcomes[entry.exercise.id] === 'skipped' ? '–' : outcomes[entry.exercise.id] === 'missed' ? '✗' : i + 1}
      </button></li>)}
    </ol>
    {finished ? <div className="surface-card practice-summary" role="status">
      <h1 ref={summaryHeadingRef} tabIndex={-1}>{isCheck ? 'Skill check complete' : isCheckpoint ? 'Checkpoint complete' : 'Session complete'}</h1>
      {isCheckpoint ? <p className="practice-summary-counts">Answered <strong>{items.length - skipped}</strong> · skipped <strong>{skipped}</strong> <span className="muted">of {items.length}</span></p>
      : <p className="practice-summary-counts">Passed <strong>{passed}</strong> · not passed <strong>{notPassed}</strong> · skipped <strong>{skipped}</strong> <span className="muted">of {items.length} {items.length === 1 ? 'exercise' : 'exercises'}</span></p>}
      <p className="practice-summary-earned">
        <><strong>{xpTotal.toLocaleString()} XP</strong> earned</>
        {(hadReviews || clearedCount > 0) && <> · <strong>{clearedCount}</strong> {clearedCount === 1 ? 'review' : 'reviews'} cleared</>}
        {totalTime > 0 && <> · {formatMs(totalTime)} total</>}
      </p>
      {timed && <details className="session-times" open>
        <summary>Time per item{timeLimitSeconds ? ` (limit ${Math.round(timeLimitSeconds / 60)} min)` : ''}</summary>
        <ol className="compact-list">{items.map((entry) => <li key={entry.exercise.id}>
          <span>{entry.exercise.title}</span> <span className="muted small">{formatMs(timeById[entry.exercise.id] ?? 0)} · {outcomes[entry.exercise.id] ?? 'not answered'}</span>
        </li>)}</ol>
        <p className="muted small">Timing is recorded for your weekly review only. Nothing is penalised.</p>
      </details>}
      {isCheck && (set.closedOnlyLessons ?? 0) > 0 && <p className="muted small">{set.closedOnlyLessons} {set.closedOnlyLessons === 1 ? 'lesson has' : 'lessons have'} only multiple-choice-style questions, so {set.closedOnlyLessons === 1 ? 'it' : 'they'} can't be tested out.</p>}
      {isCheck && <div className="check-result">
        <p>{testedOut.length > 0 && <><strong>Tested out of {testedOut.length} {testedOut.length === 1 ? 'lesson' : 'lessons'}.</strong> They count as done on your path; a quick review in a week confirms them.<br /></>}
          {firstGap
            ? <>Start with <Link to={lessonUrl(firstGap.url)}><strong>{firstGap.lessonTitle}</strong></Link>, the first lesson you did not pass.</>
            : <>You passed every lesson probe in <strong>{items[0].courseTitle}</strong>.</>}</p>
        <ol className="check-lessons">
          {checkLessons.map(({ entry, passedAll, anySkipped, tested }) => <li key={entry.url} className={passedAll ? 'known' : 'gap'}>
            <span aria-hidden="true">{passedAll ? '✓' : anySkipped ? '–' : '✗'}</span>{' '}
            <Link to={lessonUrl(entry.url)}>{entry.lessonTitle}</Link>{' '}
            <span className="muted small">{tested ? 'tested out' : passedAll ? 'known' : anySkipped ? 'skipped: study it' : 'study it'}</span>
          </li>)}
        </ol>
      </div>}
      {!isCheckpoint && <p className="muted small">{isCheck ? 'Missed check questions are not added to your review queue; passed ones are, so they stay fresh.' : 'Failed or assisted work is scheduled for review automatically.'} See <Link to="/progress/learning">Skills &amp; reviews</Link> for your queue.</p>}
      {afterSummary?.(summary)}
      <div className="review-actions">
        {onRestart && <button className="btn primary" onClick={onRestart}>{restartLabel ?? (isCheck ? 'Retake the check' : 'Another round, same filters')}</button>}
        <button className="btn secondary" onClick={onExit}>{exitLabel}</button>
        <Link className="btn ghost inline-button" to="/progress">View progress</Link>
      </div>
    </div> : <>
      <div className="practice-context">
        <span className="muted small practice-context-text">{index + 1} of {items.length} · {item.courseTitle} · {item.lessonTitle}</span>
        <Link className="small practice-context-link" to={item.url} target="_blank" rel="noopener">Open lesson ↗</Link>
      </div>
      {item.reason === 'review' && <div className="review-banner" role="note"><strong>Review{item.skillTitle && !lessonSkill ? `: ${item.skillTitle}` : ''}.</strong> {item.reviewReason ?? 'Solve this without hints to clear it.'}</div>}
      {item.reason === 'refresh' && <div className="review-banner refresh" role="note"><strong>Refresh.</strong> You solved this a while ago; retrieving it again keeps it fresh.</div>}
      {item.reason === 'checkpoint' && <div className="review-banner refresh" role="note"><strong>Checkpoint{item.ideaTitle ? `: ${item.ideaTitle}` : ''}.</strong> One try, no hints. Results for every key idea come at the end; skip anything you have not learned yet.</div>}
      {item.reason === 'check' && <div className="review-banner refresh" role="note"><strong>Skill check.</strong> One try, no hints, so the result shows what you already know. Pass both questions of a lesson to test out of it. Skip anything you have not learned yet.</div>}
      <div ref={panelRef} tabIndex={-1} className="practice-panel" role="group" aria-label={`Exercise ${index + 1} of ${items.length}: ${item.exercise.title}`}>
        <ExercisePanel key={item.exercise.id} exercise={item.exercise as unknown as PublicExercise}
          onSolved={(_mastery?: string, result?: unknown) => recordPass(item.exercise.id, result)}
          oneShot={item.reason === 'check' || item.reason === 'checkpoint'}
          onAttempt={(pass) => { if (!pass) setOutcomes((o) => ({ ...o, [item.exercise.id]: o[item.exercise.id] ?? 'missed' })); }}
          onNext={advance} nextLabel={last ? 'Finish session →' : undefined} />
      </div>
      <div className="practice-nav">
        <button className="btn ghost" disabled={index === 0} onClick={() => goTo(index - 1)}>← Previous</button>
        <span className="spacer" />
        {!outcomes[item.exercise.id] && <button className="btn ghost" onClick={() => { setOutcomes((o) => ({ ...o, [item.exercise.id]: 'skipped' })); advance(); }}>Skip</button>}
        <button className="btn secondary" onClick={advance}>{last ? 'Finish session →' : 'Next →'}</button>
      </div>
    </>}
  </div>;
}
