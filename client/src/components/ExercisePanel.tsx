import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import CodeMirror, { EditorView, keymap, Prec, type ReactCodeMirrorRef } from '@uiw/react-codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { api, errMsg, getGradeContext, type GradeContext, type GradeResult, type MissReason, type PublicExercise, type Submission } from '../api';
import { Markdown } from '../md';
import { useStats } from '../App';
import { useTheme } from '../theme';
import { readDraft, removeDraft, saveDraft } from '../drafts';
import { formatRun } from '../run';
import { methodFor } from '../../../shared/tracks';
import { countWritten, writtenDiscountNote, writtenMinChars, isSeniorCriterion } from '../../../shared/written';
import { InteractiveInput, formatInteractiveAnswer, interactiveComplete, interactivePayload, isInteractive } from './Interactive';
import './exercise.css';

const FORMATS: Record<string, string> = {
  debugging: 'Debugging ticket', 'test-writing': 'Write the tests', 'pr-review': 'PR review',
  'schema-migration': 'Schema migration', incident: 'Incident investigation', project: 'Project checkpoint',
};
const MASTERY: Record<string, string> = {
  independent: 'Solved independently', assisted: 'Completed with assistance',
  legacy: 'Previously completed — assistance not recorded',
};

const MISS_REASONS: { id: MissReason; label: string }[] = [
  { id: 'concept', label: "Didn't know the concept" }, { id: 'misread', label: 'Misread the prompt' },
  { id: 'syntax', label: 'Syntax slip' }, { id: 'careless', label: 'Careless mistake' },
];
/** Exercises with no code to type, where a "syntax slip" cannot be the reason for a miss. */
const NO_SYNTAX = new Set<PublicExercise['type']>(['quiz', 'output']);
/** Formats whose check values are prose or option text rather than program values. */
const TEXT_CHECKS = new Set<PublicExercise['type']>(['quiz', 'match', 'steps', 'flashcard']);

/** Tracks a CSS media query; false where matchMedia is unavailable. */
function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches);
  useEffect(() => {
    const list = window.matchMedia?.(query);
    if (!list) return;
    const update = () => setMatches(list.matches);
    update();
    list.addEventListener('change', update);
    return () => list.removeEventListener('change', update);
  }, [query]);
  return matches;
}

const scrollBehavior = (): ScrollBehavior => (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
/** Height of the fixed mobile bottom nav (0 on desktop). */
function bottomInset(): number {
  const value = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bottom-nav-h'));
  return Number.isFinite(value) ? value : 0;
}
/** Option text arrives as raw markdown; show it as plain text without code markers. */
const plainText = (value: string) => value.replace(/```[\w-]*\n?/g, '').replace(/`([^`\n]*)`/g, '$1');

/** Optional one-tap self-diagnosis after a miss; it sharpens review reasons and the weak-skill ranking. */
function MissReasonPicker({ submissionId, initial, type }: { submissionId: number; initial?: MissReason; type: PublicExercise['type'] }) {
  const [picked, setPicked] = useState<MissReason | undefined>(initial);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState('');
  const reasons = NO_SYNTAX.has(type) ? MISS_REASONS.filter((reason) => reason.id !== 'syntax') : MISS_REASONS;
  const choose = async (reason: MissReason) => {
    setError(''); setConfirmed(false);
    try { await api.missReason(submissionId, reason); setPicked(reason); setConfirmed(true); }
    catch (e) { setError(errMsg(e)); }
  };
  return <div className="miss-reason" role="group" aria-label="Why did you miss it? (optional)">
    <span className="muted small">Why did you miss it? <span className="muted">(optional)</span></span>
    {reasons.map((reason) => <button key={reason.id} type="button" className={`chip${picked === reason.id ? ' picked' : ''}`}
      aria-pressed={picked === reason.id} onClick={() => void choose(reason.id)}>{reason.label}</button>)}
    {confirmed && <span className="muted small miss-reason-saved">Saved — this sharpens your reviews.</span>}
    {error && <span className="error small" role="alert">{error}</span>}
  </div>;
}

/** Node's assert prefixes ("Expected values to be strictly equal: …") repeat the Expected/Actual rows below them. */
function failureMessage(message: string | undefined, hasValues: boolean): string | undefined {
  const text = message?.trim();
  if (!text || !hasValues) return text;
  return /^Expected values to be (?:strictly |loosely )?(?:deep-)?equal/.test(text) ? undefined : text;
}

type Check = GradeResult['results'][number];

/** A history entry that shows the answer: a pass, or feedback with the explanation, reference, card back or expected output. */
function revealsAnswer(entry: Submission): boolean {
  const r = entry.result;
  return entry.pass || !!r.explanation || !!r.solution || !!r.back || r.results.some((check) => check.expected !== undefined && check.name === 'output matches');
}

function checkName(check: Check, type: PublicExercise['type']): string {
  // 'correct answer' is the pre-wave-9 server name, kept for answers restored from history.
  if (type === 'quiz' && (check.name === 'Your answer' || check.name === 'correct answer')) return check.pass ? 'Correct answer' : 'Not the correct answer';
  return TEXT_CHECKS.has(type) ? plainText(check.name) : check.name;
}

function CheckItem({ check, type, hideMessage }: { check: Check; type: PublicExercise['type']; hideMessage: boolean }) {
  const text = TEXT_CHECKS.has(type);
  const message = hideMessage ? undefined : failureMessage(check.message, check.expected !== undefined || check.actual !== undefined);
  const rows = ([['Input / scenario', check.input], ['Expected', check.expected], [text ? 'Your answer' : 'Actual', check.actual]] as [string, string | undefined][])
    // The scenario row only helps when it adds something beyond the check's own name.
    .filter(([label, value]) => value !== undefined && !(label === 'Input / scenario' && value.trim() === check.name.trim()));
  // An unticked optional item (a Senior bar rubric line) is not a failure.
  const open = !check.pass && check.optional;
  return <li className={check.pass ? 'pass' : open ? 'optional' : 'fail'}>
    <span>{check.pass ? '✓' : open ? '○' : '✗'} {checkName(check, type)}</span>
    {message && <p className="fail-msg">{message}</p>}
    {!check.pass && rows.length > 0 && <dl className={`test-details${text ? ' plain' : ''}`}>
      {rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{text ? <p>{plainText(value ?? '')}</p> : <pre>{value}</pre>}</dd></div>)}
    </dl>}
  </li>;
}

function Feedback({ result, missReason, type, stale = false, pretest = false }: { result: GradeResult; missReason?: MissReason; type: PublicExercise['type']; stale?: boolean; pretest?: boolean }) {
  // A typed-recall flashcard is graded (not self-rated), so its result reads like any other check.
  const card = type === 'flashcard' && !!result.selfAssessed;
  // "Again" is an honest self-rating, not a failure: show it neutrally.
  const neutral = card && !result.pass;
  const failures = result.results.filter((check) => !check.pass && !check.optional);
  const total = result.results.filter((check) => !check.optional).length;
  const failMessages = failures.map((check) => failureMessage(check.message, check.expected !== undefined || check.actual !== undefined)?.trim() ?? '');
  // Identical per-row messages ("Not a match.") are shown once above the list instead of on every row.
  const sharedMessage = failures.length > 1 && failMessages[0] && failMessages.every((m) => m === failMessages[0]) ? failMessages[0] : undefined;
  const collapsed = new Set(failures.slice(2));
  const heading = card ? (result.pass ? `Recalled${result.xpAwarded ? ` — +${result.xpAwarded} XP` : ''}` : 'Rated: Again — scheduled for review')
    : result.selfAssessed ? (result.pass ? 'Self-assessment recorded' : 'Complete the response and rubric')
    : result.pass ? `Passed${result.xpAwarded ? `! +${result.xpAwarded} XP` : ' — no additional XP'}`
    : total > 1 ? `Not yet — ${total - failures.length} of ${total} checks passed` : 'Not yet.';
  return <div className={`grade-result ${neutral ? 'neutral' : result.pass ? 'pass' : 'fail'}${stale ? ' stale' : ''}`}>
    <strong>{heading}</strong>
    {result.reviewCleared && <p className="small review-cleared">🔁 Review cleared{result.reviewXp ? ` — includes +${result.reviewXp} review XP` : ''}. The next review of this skill is scheduled further out.</p>}
    {result.refreshXp ? <p className="small review-cleared">🌱 Still fresh a week or more later — includes +{result.refreshXp} refresh XP.</p> : null}
    {result.retried && <p className="small">Passed after earlier wrong answers, so this counts as assisted (half XP). A review with a different exercise is scheduled to confirm it.</p>}
    {result.testedOut && <p className="small review-cleared">🎓 Tested out of <strong>{result.testedOut.title}</strong>: it counts as done on your path, and one quick review in a week confirms it.</p>}
    {result.rereadCleared && <p className="small review-cleared">📖 Re-read paid off: this skill is back on its normal review schedule.</p>}
    {pretest && !result.pass && <p className="small">No penalty: this was a try-first question. The lesson explains it, and nothing was recorded against you.</p>}
    {result.selfAssessed && <p className="small">{card ? 'Flashcard recall is self-rated, so it earns no XP and counts as assisted practice rather than verified mastery.' : 'Written work is self-assessed, not automatically verified as independent mastery.'}</p>}
    {result.pass && result.level && <p className="small">Self-assessed level: <strong>{result.level === 'senior' ? 'Senior bar' : 'Mid bar'}</strong>{result.level === 'mid' ? ' — the open Senior bar items show what a senior answer would add.' : ''}</p>}
    {type === 'output' && !result.pass && !pretest && <p className="small">Seeing the expected output counts as assistance.</p>}
    {!neutral && <>
      {sharedMessage && <p className="fail-msg shared-fail-msg">{sharedMessage} <span className="muted">({failures.length} items)</span></p>}
      <ul>{result.results.filter((check) => !collapsed.has(check)).map((check, i) => <CheckItem key={i} check={check} type={type} hideMessage={!!sharedMessage && !check.pass} />)}</ul>
      {collapsed.size > 0 && <details className="more-failures"><summary>Show {collapsed.size} more failed {collapsed.size === 1 ? 'check' : 'checks'}</summary>
        <ul>{[...collapsed].map((check, i) => <CheckItem key={i} check={check} type={type} hideMessage={!!sharedMessage} />)}</ul></details>}
    </>}
    {!result.pass && !pretest && !result.selfAssessed && !card && result.submissionId && <MissReasonPicker key={result.submissionId} submissionId={result.submissionId} initial={missReason} type={type} />}
    {(result.stdout || result.stderr) && <details><summary>Console output</summary>
      <pre className="run-output">{result.stdout}{result.stderr && `\n[stderr]\n${result.stderr}`}</pre></details>}
    {result.pass && result.explanation && <div className="explanation">
      <h4>{result.selfAssessed ? 'Review notes' : 'Why this works'}</h4>
      <Markdown source={result.explanation} />
      {/* A flashcard's solution is the back the learner just flipped to; repeating it adds nothing. */}
      {result.solution && !card && <details><summary>{result.selfAssessed ? 'Example response' : 'Reference solution'}</summary>
        <pre className="code-display">{result.solution}</pre></details>}
    </div>}
    {!result.pass && result.explanation && <div className="explanation">
      <h4>Why</h4>
      <Markdown source={result.explanation} />
      <p className="muted small">A pass after a miss is recorded as assisted, so reading this costs nothing extra.</p>
    </div>}
  </div>;
}

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function ExercisePanel({ exercise, onSolved, onNext, nextLabel = 'Next exercise →', onAttempt, oneShot = false, gradeContext, lessonKey, hotkeys = false }: {
  exercise: PublicExercise;
  /** Called after a passing submission; `grade` is the full grade response (xpAwarded, reviewCleared, reviewXp, mastery, …). */
  onSolved: (mastery?: string, grade?: GradeResult) => void;
  onNext?: () => void;
  /** Label of the in-panel next button shown once the exercise is solved. */
  nextLabel?: string;
  /** Called after every graded submission, pass or fail. */
  onAttempt?: (pass: boolean) => void;
  /** Skill-check probes: one submission, no hints, no reveal, so the result reflects what the learner already knows. */
  oneShot?: boolean;
  /** A per-panel grade context: 'pretest' for the lesson's try-first questions (no review, no penalty). */
  gradeContext?: GradeContext;
  /** With gradeContext 'recall' or 'recap': the lesson page that served this item (the server checks it). */
  lessonKey?: string;
  /** Lesson keyboard flow: H shows the next hint, N goes to the next exercise (ignored while typing). */
  hotkeys?: boolean;
}) {
  const { refresh } = useStats();
  const { theme } = useTheme();
  const context = gradeContext ?? getGradeContext();
  const probe = oneShot || context === 'check' || context === 'pretest';
  const pretest = context === 'pretest';
  // True once this visit showed an answer for already-solved work (restored a passing answer, viewed the
  // solution). Those are not recorded as hints or reveals, so the grade request carries the flag instead.
  const visitAssisted = useRef(false);
  const [submittedHere, setSubmittedHere] = useState(false);
  const [freshStart, setFreshStart] = useState(false);
  const [initialDraft] = useState(() => readDraft(exercise.id));
  const [answer, setAnswer] = useState(() => {
    // Quiz drafts store the option text, not the index, so reordered options never restore the wrong choice.
    if (exercise.type === 'quiz') {
      const index = initialDraft ? exercise.options?.indexOf(initialDraft.answer) ?? -1 : -1;
      return index >= 0 ? String(index) : '';
    }
    return initialDraft?.answer ?? (isInteractive(exercise) ? '' : exercise.starter ?? '');
  });
  const interactive = isInteractive(exercise);
  const edited = useRef(false);
  // Mirrors `edited` for rendering: the draft notice only appears once the learner has changed something.
  const [dirty, setDirty] = useState(false);
  const editAnswer = (value: string) => { edited.current = true; setDirty(true); setAnswer(value); };
  const [criteria, setCriteria] = useState<string[]>(initialDraft?.criteria ?? []);
  const editCriteria = (update: (previous: string[]) => string[]) => { edited.current = true; setDirty(true); setCriteria(update); };
  const [saved, setSaved] = useState(true);
  const [result, setResult] = useState<GradeResult | null>(null);
  // A pass during THIS visit. Historically-solved items (practice "refresh solved work") keep hints and a primary Submit.
  const [passedHere, setPassedHere] = useState(false);
  // The answer the current result grades, so edits made afterwards mark that feedback as stale.
  const [gradedAnswer, setGradedAnswer] = useState<string | null>(null);
  const [runOut, setRunOut] = useState<string | null>(null);
  const [runAnswer, setRunAnswer] = useState('');
  const [busy, setBusy] = useState<'submit' | 'run' | 'hint' | 'reveal' | null>(null);
  const [error, setError] = useState('');
  const [historyError, setHistoryError] = useState('');
  const [historyLoading, setHistoryLoading] = useState(true);
  const [history, setHistory] = useState<Submission[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [reload, setReload] = useState(0);
  const [hintsShown, setHintsShown] = useState(0);
  // B-5: hint texts are not in the lesson payload; each comes from POST /api/hint (which records it), and the ones
  // already taken come back with the exercise state. `exercise.hints` is only a fallback for an older server.
  const [hintTexts, setHintTexts] = useState<string[]>([]);
  const hintCount = exercise.hintCount ?? exercise.hints.length;
  const [wasRevealed, setWasRevealed] = useState(false);
  const [mastery, setMastery] = useState(exercise.mastery ?? '');
  const [revealed, setRevealed] = useState<{ solution: string; explanation: string } | null>(null);
  const restoredLatest = useRef(false);
  const hintsRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const revealedRef = useRef<HTMLDivElement>(null);
  const runRef = useRef<HTMLDivElement>(null);
  const submitButtonRef = useRef<HTMLButtonElement>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  const editorRef = useRef<ReactCodeMirrorRef>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const interactiveRef = useRef<HTMLDivElement>(null);
  // Focus and scroll moves that need the next render's DOM (the Next button, revealed solution, …) run after commit.
  const afterCommit = useRef<(() => void) | null>(null);
  const [commitTick, setCommitTick] = useState(0);
  const runAfterCommit = (task: () => void) => { afterCommit.current = task; setCommitTick((n) => n + 1); };
  useEffect(() => {
    const task = afterCommit.current;
    afterCommit.current = null;
    task?.();
  }, [commitTick]);
  // A shorter editor on phones leaves room for the on-screen keyboard; minHeight is an inline style, so set it here.
  const compactEditor = useMediaQuery('(max-width: 700px)');

  useEffect(() => {
    if (!edited.current) return;
    const draftAnswer = exercise.type === 'quiz' ? exercise.options?.[Number(answer)] ?? answer : answer;
    setSaved(saveDraft(exercise.id, { answer: draftAnswer, criteria }));
  }, [exercise.id, exercise.type, exercise.options, answer, criteria]);
  useEffect(() => {
    let cancelled = false;
    setHistoryLoading(true);
    setHistoryError('');
    api.exerciseState(exercise.id).then(s => {
      if (cancelled) return;
      setHistory(s.submissions); setAttempts(s.attempts ?? s.submissions.length); setCheckpointPending(!!s.checkpointPending);
      setHintsShown(s.hintsUsed); setHintTexts(s.hintTexts ?? exercise.hints.slice(0, s.hintsUsed)); setWasRevealed(s.revealed); setMastery(s.mastery ?? '');
      if (!restoredLatest.current && s.submissions[0]) {
        restoredLatest.current = true;
        // Solved work starts from a blank answer: reopening it (a review, a refresh, a revisit) should test
        // recall, not show the passing answer. Unsolved work restores the last attempt to keep going.
        if (s.mastery) setFreshStart(true);
        else {
          setResult(s.submissions[0].result); setGradedAnswer(s.submissions[0].answer);
          if (!initialDraft && !edited.current) setAnswer(s.submissions[0].answer);
        }
      }
    }).catch(e => { if (!cancelled) setHistoryError(`Could not load your history: ${errMsg(e)}`); })
      .finally(() => { if (!cancelled) setHistoryLoading(false); });
    return () => { cancelled = true; };
  }, [exercise.id, reload, initialDraft]);

  // A checkpoint answer comes back masked (pass: true, no results) until the checkpoint ends: show no verdict.
  const masked = !!result?.masked;
  const [checkpointPending, setCheckpointPending] = useState(false);
  const solved = exercise.status === 'solved' || (result?.pass === true && !masked) || !!mastery;
  // Grading never needs history; only hold Submit while the first load could still overwrite an untouched answer.
  const blocked = !!busy || (historyLoading && !edited.current);
  const needsAnswer = exercise.type === 'quiz' || exercise.type === 'output' || exercise.type === 'written';
  const submitDisabled = blocked || (oneShot && submittedHere) || (interactive ? !interactiveComplete(exercise, answer) : needsAnswer && answer.trim() === '');
  const submitRef = useRef(() => {});
  submitRef.current = () => { if (!submitDisabled) void submit(); };
  const submitOnModEnter = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); submitRef.current(); }
  };
  const sameAnswer = (a: string, b: string) => a === b
    || (interactive && JSON.stringify(interactivePayload(exercise, a)) === JSON.stringify(interactivePayload(exercise, b)));
  const stale = result !== null && gradedAnswer !== null && !sameAnswer(answer, gradedAnswer);
  const lastResult = result && !stale ? result.results : null;
  const runStale = runOut !== null && answer !== runAnswer;
  const writtenCount = exercise.type === 'written' ? countWritten(answer, exercise.starter ?? '') : null;
  const ownChars = writtenCount?.chars ?? 0;
  const writtenNote = writtenCount ? writtenDiscountNote(writtenCount) : '';
  const WRITTEN_MIN = writtenMinChars(exercise.rubric?.length ?? 0);

  /** After grading: a pass hands focus to Next; a miss keeps focus where it was (restoring it to Submit if it was lost). */
  function afterGrade(pass: boolean) {
    const behavior = scrollBehavior();
    const box = resultRef.current;
    const next = nextButtonRef.current;
    if (pass && next) {
      const limit = window.innerHeight - bottomInset();
      const n = next.getBoundingClientRect();
      const top = box?.getBoundingClientRect().top ?? n.bottom;
      // Keep Next and the start of the feedback on screen together.
      if (n.top < 64 || n.bottom > limit || top + 48 > limit) next.scrollIntoView({ block: 'start', behavior });
      next.focus({ preventScroll: true });
      return;
    }
    box?.scrollIntoView({ block: 'nearest', behavior });
    const focused = document.activeElement;
    if (!focused || focused === document.body) (submitButtonRef.current ?? box)?.focus({ preventScroll: true });
  }

  async function submit(rawOverride?: string) {
    const raw = rawOverride ?? answer;
    setBusy('submit'); setError(''); setRunOut(null);
    try {
      let r: GradeResult;
      const options = { assisted: visitAssisted.current, ...(gradeContext ? { context: gradeContext } : {}), ...(lessonKey ? { lessonKey } : {}) };
      if (interactive) r = await api.gradeInteractive(exercise.id, interactivePayload(exercise, raw), options);
      else if (exercise.type === 'code') r = await api.grade(exercise.id, raw, options);
      else if (exercise.type === 'quiz') r = await api.gradeQuiz(exercise.id, Number(raw), options);
      else if (exercise.type === 'written') r = await api.gradeWritten(exercise.id, raw, criteria, options);
      else r = await api.gradeOutput(exercise.id, raw, options);
      setResult(r); setGradedAnswer(raw); setMastery(r.mastery ?? mastery); setSubmittedHere(true);
      runAfterCommit(() => afterGrade(r.pass));
      setReload(n => n + 1);
      onAttempt?.(r.pass);
      if (r.pass) { setPassedHere(true); removeDraft(exercise.id); onSolved(r.mastery ?? undefined, r); refresh(); }
    } catch (e) { setError(`Submission failed. Your draft is preserved. ${errMsg(e)}`); }
    finally { setBusy(null); }
  }
  async function runCode() {
    const code = answer;
    setBusy('run'); setError(''); setRunOut(null);
    try {
      setRunOut(formatRun(await api.run(code, exercise.language ?? 'js'))); setRunAnswer(code);
      runAfterCommit(() => runRef.current?.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() }));
    }
    catch (e) { setError(`Run failed. Your draft is preserved. ${errMsg(e)}`); }
    finally { setBusy(null); }
  }
  async function reveal() {
    setBusy('reveal'); setError('');
    try {
      // The server only records a reveal on unsolved work; on solved work the flag rides on the next grade.
      if (solved) visitAssisted.current = true;
      setRevealed(await api.reveal(exercise.id, gradeContext)); setWasRevealed(true);
      // The Reveal button unmounts; move focus to the solution it revealed.
      runAfterCommit(() => {
        const block = revealedRef.current;
        block?.focus({ preventScroll: true });
        block?.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() });
      });
    }
    catch (e) { setError(`Could not reveal the solution. Please retry. ${errMsg(e)}`); }
    finally { setBusy(null); }
  }
  async function hint() {
    setBusy('hint'); setError('');
    try {
      const r = await api.hint(exercise.id, gradeContext); setHintsShown(r.hintsUsed);
      setHintTexts(r.hintTexts ?? exercise.hints.slice(0, r.hintsUsed));
      runAfterCommit(() => {
        const last = hintsRef.current?.lastElementChild as HTMLElement | null | undefined;
        last?.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() });
        // The Hint button unmounts after the last hint; keep keyboard focus on the hint it showed.
        if (r.hintsUsed >= hintCount) last?.focus({ preventScroll: true });
      });
    }
    catch (e) { setError(`Could not save hint use. Please retry. ${errMsg(e)}`); }
    finally { setBusy(null); }
  }
  const rate = (rating: string) => { const raw = JSON.stringify(rating); editAnswer(raw); void submit(raw); };
  const focusAnswer = () => {
    if (exercise.type === 'code' && editorRef.current?.view) { editorRef.current.view.focus(); return; }
    if (textareaRef.current) { textareaRef.current.focus(); return; }
    const field = interactiveRef.current?.querySelector<HTMLElement>(FOCUSABLE);
    (field ?? submitButtonRef.current)?.focus();
  };
  const resetToStarter = () => {
    if (!window.confirm('Discard your draft and reset this exercise?')) return;
    editAnswer(interactive ? '' : exercise.starter ?? '');
    editCriteria(() => []);
    // The Reset button unmounts once the answer matches the starter; continue in the answer field.
    runAfterCommit(focusAnswer);
  };
  // Busy buttons use aria-disabled (not disabled) so they keep keyboard focus; each handler guards itself.
  const dim = (off: boolean) => (off ? { 'aria-disabled': true as const } : {});
  const showNext = (passedHere || solved) && !!onNext;
  // A9: grading code takes seconds (a TypeScript submission is type-checked first), so say what is happening.
  const submittingLabel = exercise.type === 'code' ? (exercise.language === 'ts' ? 'Type-checking and running tests…' : 'Running tests…') : 'Saving…';

  // "Ask for help" (local-first AI tutor hook): after a failed code submission, build a prompt with the task,
  // the learner's code, the failing checks and their own miss tag, and copy it. Copying counts as assistance:
  // the flag rides on the next grade request (visitAssisted), exactly like viewing an earlier answer.
  const [helpStatus, setHelpStatus] = useState('');
  const askForHelp = async () => {
    if (!result) return;
    const failing = result.results.filter((check) => !check.pass && !check.optional).slice(0, 8);
    const tag = history.find((entry) => entry.id === result.submissionId)?.missReason;
    const prompt = [
      `I'm practising "${exercise.title}" (${exercise.language === 'ts' ? 'TypeScript' : 'JavaScript'}). Please help me understand why my solution fails. Give hints and explain the concept; do not just write the solution.`,
      '', '## Task', exercise.prompt.trim(),
      '', '## My code', '```' + (exercise.language ?? 'js'), (gradedAnswer ?? answer).trim(), '```',
      '', '## Failing checks', ...failing.map((check) => [`- ${check.name}`, check.message ? `  message: ${check.message.trim().slice(0, 400)}` : '', check.expected !== undefined ? `  expected: ${check.expected.slice(0, 300)}` : '', check.actual !== undefined ? `  actual: ${check.actual.slice(0, 300)}` : ''].filter(Boolean).join('\n')),
      ...(result.stderr ? ['', '## Error output', result.stderr.trim().slice(0, 800)] : []),
      ...(tag ? ['', `My own guess at why I missed it: ${MISS_REASONS.find((reason) => reason.id === tag)?.label ?? tag}.`] : []),
    ].join('\n');
    visitAssisted.current = true;
    try {
      await navigator.clipboard.writeText(prompt);
      setHelpStatus('Prompt copied. Paste it into your assistant. This attempt now counts as assisted.');
    } catch {
      const area = document.createElement('textarea');
      area.value = prompt; area.setAttribute('readonly', ''); area.style.position = 'fixed'; area.style.opacity = '0';
      document.body.appendChild(area); area.select();
      const ok = document.execCommand('copy');
      area.remove();
      setHelpStatus(ok ? 'Prompt copied. Paste it into your assistant. This attempt now counts as assisted.' : 'Could not copy automatically. Your browser blocked clipboard access.');
    }
  };
  const canAskForHelp = exercise.type === 'code' && !probe && !!result && !result.pass && !stale;

  // Keyboard flow (lesson pages): H = next hint, N = next exercise. Never while typing in a field or the editor.
  const hotkeyRef = useRef<(key: string) => void>(() => {});
  hotkeyRef.current = (key: string) => {
    if (key === 'h' && !probe && !passedHere && hintsShown < hintCount && !blocked) void hint();
    else if (key === 'n' && showNext && onNext) onNext();
  };
  useEffect(() => {
    if (!hotkeys) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.closest('input, textarea, select, [contenteditable="true"], .cm-editor') || target.isContentEditable)) return;
      const key = event.key.toLowerCase();
      if (key === 'h' || key === 'n') { event.preventDefault(); hotkeyRef.current(key); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hotkeys]);

  return <div className="ex-panel">
    <div className="ex-head">
      <h3>{exercise.title}</h3>
      <span className={`diff d${exercise.difficulty}`} title={`Difficulty ${exercise.difficulty}`}>{'●'.repeat(exercise.difficulty)}</span>
      {/* A16: a self-rated card earns no XP (only typed recall is verified), so it does not advertise any. */}
      {exercise.type === 'flashcard' && !exercise.typed
        ? <span className="xp-badge" title="Self-rated recall earns no XP">self-rated, no XP</span>
        : <span className="xp-badge">{exercise.xp} XP</span>}
    </div>
    <div className="exercise-meta">
      {exercise.type !== 'code' && methodFor(exercise.type) && <span className="method-badge">{methodFor(exercise.type)!.icon} {methodFor(exercise.type)!.label}</span>}
      {exercise.format && <span className="format-badge">{FORMATS[exercise.format]}</span>}
      {solved && !masked && <span className="solved-badge">{MASTERY[mastery] ?? 'Completed'}</span>}
    </div>
    <Markdown source={exercise.prompt} className="ex-prompt" />
    {exercise.type === 'code' && <>
      <span className="editor-label" id={`editor-${exercise.id}`}>Your implementation</span>
      <CodeMirror ref={editorRef} value={answer} onChange={editAnswer} theme={theme} minHeight={compactEditor ? '170px' : '220px'}
        extensions={[
          javascript({ typescript: exercise.language === 'ts' }),
          EditorView.contentAttributes.of({ 'aria-labelledby': `editor-${exercise.id}` }),
          Prec.high(keymap.of([{ key: 'Mod-Enter', run: () => { submitRef.current(); return true; } }])),
        ]}
        basicSetup={{ lineNumbers: true, tabSize: 2 }} />
      {!!exercise.testNames?.length && <details className="test-list"><summary>{exercise.testNames.length} checks</summary>
        <ul>{exercise.testNames.map((t, i) => <li key={i}>{t}</li>)}</ul></details>}
    </>}
    {exercise.type === 'quiz' && <fieldset className="quiz-options"><legend>Choose an answer</legend>
      {exercise.options?.map((opt, i) => <label key={i} className={`quiz-opt ${answer === String(i) ? 'picked' : ''}`}>
        <input type="radio" name={exercise.id} checked={answer === String(i)} onChange={() => editAnswer(String(i))} />
        <Markdown source={opt} />
      </label>)}
    </fieldset>}
    {exercise.type === 'output' && <>
      <pre className="code-display"><code>{exercise.code}</code></pre>
      <label className="editor-label" htmlFor={`output-${exercise.id}`}>Predicted output (one line per console.log)</label>
      <textarea ref={textareaRef} id={`output-${exercise.id}`} className="output-input" rows={4} value={answer} onChange={e => editAnswer(e.target.value)} onKeyDown={submitOnModEnter} spellCheck={false} />
      {answer.trim() === '' && <p className="muted small">Enter your predicted output to enable Submit.</p>}
    </>}
    {interactive && <div ref={interactiveRef} className="ex-interactive">
      <InteractiveInput exercise={exercise} value={answer} onChange={editAnswer} disabled={!!busy} onRate={rate} lastResult={lastResult}
        cardBack={result?.back} />
    </div>}
    {exercise.type === 'parsons' && answer !== '' && !interactiveComplete(exercise, answer) && <p className="muted small">Place exactly {exercise.lineCount} lines to enable Submit.</p>}
    {exercise.type === 'written' && <>
      <label className="editor-label" htmlFor={`written-${exercise.id}`}>Your findings, evidence, and proposed changes</label>
      <textarea ref={textareaRef} id={`written-${exercise.id}`} className="output-input" rows={12} value={answer} onChange={e => editAnswer(e.target.value)} onKeyDown={submitOnModEnter} />
      <p className="muted small">At least {WRITTEN_MIN} characters of your own reasoning{exercise.starter ? ' (the template text does not count)' : ''} · {Math.min(ownChars, WRITTEN_MIN)}/{WRITTEN_MIN}{ownChars < WRITTEN_MIN ? ` · ${WRITTEN_MIN - ownChars} to go` : ' ✓'}</p>
      {writtenNote && ownChars < WRITTEN_MIN && <p className="muted small" role="status">Not counted: {writtenNote}</p>}
      <fieldset className="review-rubric"><legend>Self-assessment rubric</legend>
        <p className="muted small">Check each item only when your response addresses it. Completion is recorded as assisted/self-assessed.{exercise.rubric?.some((item) => isSeniorCriterion(item.label)) ? ' Mid bar items are required; Senior bar items are optional and set the level you report.' : ''}</p>
        {exercise.rubric?.map(item => <label key={item.id}><input type="checkbox" checked={criteria.includes(item.id)}
          onChange={e => editCriteria(previous => e.target.checked ? [...previous, item.id] : previous.filter(id => id !== item.id))} />{item.label}{isSeniorCriterion(item.label) && <span className="muted small"> (optional)</span>}</label>)}
      </fieldset>
    </>}
    {!saved ? <p className="small error" role="status">Browser storage is unavailable. Keep a copy of your draft before leaving.</p>
      : (dirty || initialDraft) && exercise.type !== 'flashcard' && <p className="small muted">Draft saved in this browser. Submitted answers are saved in your learning history.</p>}
    {freshStart && !submittedHere && <p className="muted small">You solved this before, so it starts blank: answering from memory is what keeps it fresh. Your earlier answers are under Submission history.</p>}
    {oneShot && submittedHere && <p className="muted small">Skill check: one try per question, so the result shows what you already know.</p>}
    {(hintsShown > 0 || wasRevealed) && !solved && <p className="muted small">Assistance recorded. You can still complete this exercise; an independent review uses a different exercise.</p>}
    {historyError && <p className="error" role="alert">{historyError} <button className="btn secondary" onClick={() => setReload(n => n + 1)}>Retry history</button></p>}
    {error && <p className="error" role="alert">{error}</p>}
    <div className="ex-actions">
      {showNext && passedHere && <button ref={nextButtonRef} className="btn primary" onClick={onNext}>{nextLabel}</button>}
      {exercise.type === 'code' && <button className="btn secondary" {...dim(!!busy)} onClick={() => { if (!busy) void runCode(); }}>{busy === 'run' ? 'Running…' : 'Run'}</button>}
      {exercise.type !== 'flashcard' && <button ref={submitButtonRef} className={`btn ${passedHere ? 'secondary' : 'primary'}`} onClick={() => submitRef.current()} {...dim(submitDisabled)} title="Ctrl+Enter">
        {busy === 'submit' ? submittingLabel : exercise.type === 'written' ? 'Submit self-assessment' : exercise.type === 'steps' ? 'Check my predictions' : 'Submit'}</button>}
      {showNext && !passedHere && <button ref={nextButtonRef} className="btn secondary" onClick={onNext}>{nextLabel}</button>}
      {!probe && !masked && !checkpointPending && !passedHere && hintsShown < hintCount && <button className="btn ghost" {...dim(blocked)} onClick={() => { if (!blocked) void hint(); }}>{busy === 'hint' ? 'Loading hint…' : `Hint (${hintCount - hintsShown} left)`}</button>}
      {!probe && !masked && !checkpointPending && !revealed && exercise.type !== 'flashcard' && <button className="btn ghost" {...dim(blocked)} onClick={() => { if (!blocked) void reveal(); }}>{busy === 'reveal' ? 'Loading solution…' : wasRevealed || solved ? 'View solution' : 'Reveal solution (assisted)'}</button>}
      {exercise.type !== 'quiz' && exercise.type !== 'flashcard' && answer !== (interactive ? '' : exercise.starter ?? '') && <button className="btn ghost" {...dim(!!busy)} onClick={() => { if (!busy) resetToStarter(); }}>{exercise.starter ? 'Reset to starter' : 'Clear answer'}</button>}
    </div>
    <div ref={hintsRef} aria-live="polite">
      {hintTexts.slice(0, hintsShown).map((h, i) => <div key={i} className="hint" tabIndex={-1}><Markdown source={h} /></div>)}
    </div>
    {runOut !== null && <div ref={runRef} className={`run-block${runStale ? ' stale' : ''}`}>
      <p className="small muted run-caption">Output{runStale ? ' (stale — re-run)' : ''}</p>
      <pre className="run-output" role="status"><code>{runOut}</code></pre>
    </div>}
    <div ref={resultRef} tabIndex={-1} className="result-region" aria-live="polite">{result && masked && <div className="grade-result neutral" role="status">
      <strong>Answer recorded.</strong> Results come at the end of the checkpoint.</div>}{result && !masked && <>
      <p className="small muted">{stale ? 'Feedback for your previous answer — submit again to check your edits' : 'Feedback for a submitted answer'}</p>
      <Feedback type={exercise.type} result={result} stale={stale} pretest={pretest} missReason={history.find((entry) => entry.id === result.submissionId)?.missReason} />
      {canAskForHelp && <div className="ask-help">
        <button type="button" className="btn ghost" onClick={() => void askForHelp()} title="Copies a prompt with the task, your code and the failing checks; counts as assistance">🤝 Ask for help</button>
        {helpStatus && <span className="muted small" role="status">{helpStatus}</span>}
      </div>}</>}</div>
    {revealed && <div ref={revealedRef} tabIndex={-1} className="grade-result revealed"><h4>{exercise.type === 'written' ? 'Example response' : 'Reference solution'}</h4>
      <pre className="code-display">{revealed.solution}</pre><Markdown source={revealed.explanation} /></div>}
    {!masked && !checkpointPending && <details className="submission-history"><summary>Submission history{historyLoading ? ' · …' : ` · ${attempts} attempts · ${history.length} saved`}</summary>
      {historyLoading ? <p role="status">Loading submissions…</p> : history.length === 0 ? <p className="muted">Your submitted answers and feedback will appear here. Older attempts may predate history tracking.</p> :
        <ol>{history.map((entry, index) => {
          // A3: on solved work an earlier passing answer (or feedback carrying the explanation, reference or expected
          // output) IS the answer. It stays collapsed, and opening it counts as assistance, exactly like Restore.
          const gated = solved && revealsAnswer(entry);
          return <li key={entry.id}><details onToggle={(event) => { if (gated && event.currentTarget.open) visitAssisted.current = true; }}>
          <summary>{new Date(entry.submittedAt).toLocaleString()} · {entry.pass ? 'Completed' : 'Needs work'} · {entry.assisted ? 'Assisted' : 'Unassisted attempt'}{index === 0 ? ' · latest' : ''}
            {gated && <span className="muted"> · Show my previous answer (counts as assisted)</span>}</summary>
          <pre className="code-display">{exercise.type === 'quiz' ? exercise.options?.[Number(entry.answer)] ?? entry.answer : interactive ? formatInteractiveAnswer(exercise, entry.answer) : entry.answer}</pre>
          {/* Written submissions store the ticked rubric items with the result (P3-30), so restoring brings them back. */}
          <button className="btn secondary" disabled={!!busy} onClick={() => { if (solved) visitAssisted.current = true; editAnswer(entry.answer); editCriteria(() => entry.result.criteria ?? []); setResult(entry.result); setGradedAnswer(entry.answer); }}>{solved ? 'Restore this answer (counts as assisted)' : 'Restore this answer'}</button>
          <Feedback type={exercise.type} result={entry.result} />
        </details></li>;
        })}</ol>}
    </details>}
  </div>;
}
