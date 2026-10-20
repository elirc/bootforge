import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import CodeMirror, { EditorView, keymap, Prec, type ReactCodeMirrorRef } from '@uiw/react-codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { api, errMsg, type GradeResult, type MissReason, type PublicExercise, type Submission } from '../api';
import { Markdown } from '../md';
import { useStats } from '../App';
import { useTheme } from '../theme';
import { readDraft, removeDraft, saveDraft } from '../drafts';
import { formatRun } from '../run';
import { methodFor } from '../../../shared/tracks';
import { ownWrittenChars, WRITTEN_MIN_CHARS as WRITTEN_MIN } from '../../../shared/written';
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
  return <li className={check.pass ? 'pass' : 'fail'}>
    <span>{check.pass ? '✓' : '✗'} {checkName(check, type)}</span>
    {message && <p className="fail-msg">{message}</p>}
    {!check.pass && rows.length > 0 && <dl className={`test-details${text ? ' plain' : ''}`}>
      {rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{text ? <p>{plainText(value ?? '')}</p> : <pre>{value}</pre>}</dd></div>)}
    </dl>}
  </li>;
}

function Feedback({ result, missReason, type, stale = false }: { result: GradeResult; missReason?: MissReason; type: PublicExercise['type']; stale?: boolean }) {
  const card = type === 'flashcard';
  // "Again" is an honest self-rating, not a failure: show it neutrally.
  const neutral = card && !result.pass;
  const failures = result.results.filter((check) => !check.pass);
  const total = result.results.length;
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
    {result.selfAssessed && <p className="small">{card ? 'Flashcard recall is self-rated, so it counts as assisted practice rather than verified mastery.' : 'Written work is self-assessed, not automatically verified as independent mastery.'}</p>}
    {type === 'output' && !result.pass && <p className="small">Seeing the expected output counts as assistance.</p>}
    {!neutral && <>
      {sharedMessage && <p className="fail-msg shared-fail-msg">{sharedMessage} <span className="muted">({failures.length} items)</span></p>}
      <ul>{result.results.filter((check) => !collapsed.has(check)).map((check, i) => <CheckItem key={i} check={check} type={type} hideMessage={!!sharedMessage && !check.pass} />)}</ul>
      {collapsed.size > 0 && <details className="more-failures"><summary>Show {collapsed.size} more failed {collapsed.size === 1 ? 'check' : 'checks'}</summary>
        <ul>{[...collapsed].map((check, i) => <CheckItem key={i} check={check} type={type} hideMessage={!!sharedMessage} />)}</ul></details>}
    </>}
    {!result.pass && !result.selfAssessed && !card && result.submissionId && <MissReasonPicker key={result.submissionId} submissionId={result.submissionId} initial={missReason} type={type} />}
    {(result.stdout || result.stderr) && <details><summary>Console output</summary>
      <pre className="run-output">{result.stdout}{result.stderr && `\n[stderr]\n${result.stderr}`}</pre></details>}
    {result.pass && result.explanation && <div className="explanation">
      <h4>{result.selfAssessed ? 'Review notes' : 'Why this works'}</h4>
      <Markdown source={result.explanation} />
      {/* A flashcard's solution is the back the learner just flipped to; repeating it adds nothing. */}
      {result.solution && !card && <details><summary>{result.selfAssessed ? 'Example response' : 'Reference solution'}</summary>
        <pre className="code-display">{result.solution}</pre></details>}
    </div>}
  </div>;
}

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function ExercisePanel({ exercise, onSolved, onNext, nextLabel = 'Next exercise →' }: {
  exercise: PublicExercise;
  /** Called after a passing submission; `grade` is the full grade response (xpAwarded, reviewCleared, reviewXp, mastery, …). */
  onSolved: (mastery?: string, grade?: GradeResult) => void;
  onNext?: () => void;
  /** Label of the in-panel next button shown once the exercise is solved. */
  nextLabel?: string;
}) {
  const { refresh } = useStats();
  const { theme } = useTheme();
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
      setHistory(s.submissions); setAttempts(s.attempts ?? s.submissions.length);
      setHintsShown(s.hintsUsed); setWasRevealed(s.revealed); setMastery(s.mastery ?? '');
      if (!restoredLatest.current && s.submissions[0]) {
        restoredLatest.current = true;
        setResult(s.submissions[0].result); setGradedAnswer(s.submissions[0].answer);
        if (!initialDraft && !edited.current) setAnswer(s.submissions[0].answer);
      }
    }).catch(e => { if (!cancelled) setHistoryError(`Could not load your history: ${errMsg(e)}`); })
      .finally(() => { if (!cancelled) setHistoryLoading(false); });
    return () => { cancelled = true; };
  }, [exercise.id, reload, initialDraft]);

  const solved = exercise.status === 'solved' || result?.pass === true || !!mastery;
  // Grading never needs history; only hold Submit while the first load could still overwrite an untouched answer.
  const blocked = !!busy || (historyLoading && !edited.current);
  const needsAnswer = exercise.type === 'quiz' || exercise.type === 'output' || exercise.type === 'written';
  const submitDisabled = blocked || (interactive ? !interactiveComplete(exercise, answer) : needsAnswer && answer.trim() === '');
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
  const ownChars = exercise.type === 'written' ? ownWrittenChars(answer, exercise.starter ?? '') : 0;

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
      if (interactive) r = await api.gradeInteractive(exercise.id, interactivePayload(exercise, raw));
      else if (exercise.type === 'code') r = await api.grade(exercise.id, raw);
      else if (exercise.type === 'quiz') r = await api.gradeQuiz(exercise.id, Number(raw));
      else if (exercise.type === 'written') r = await api.gradeWritten(exercise.id, raw, criteria);
      else r = await api.gradeOutput(exercise.id, raw);
      setResult(r); setGradedAnswer(raw); setMastery(r.mastery ?? mastery);
      runAfterCommit(() => afterGrade(r.pass));
      setReload(n => n + 1);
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
      setRevealed(await api.reveal(exercise.id)); setWasRevealed(true);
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
      const r = await api.hint(exercise.id); setHintsShown(r.hintsUsed);
      runAfterCommit(() => {
        const last = hintsRef.current?.lastElementChild as HTMLElement | null | undefined;
        last?.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() });
        // The Hint button unmounts after the last hint; keep keyboard focus on the hint it showed.
        if (r.hintsUsed >= exercise.hints.length) last?.focus({ preventScroll: true });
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

  return <div className="ex-panel">
    <div className="ex-head">
      <h3>{exercise.title}</h3>
      <span className={`diff d${exercise.difficulty}`} title={`Difficulty ${exercise.difficulty}`}>{'●'.repeat(exercise.difficulty)}</span>
      <span className="xp-badge">{exercise.xp} XP</span>
    </div>
    <div className="exercise-meta">
      {exercise.type !== 'code' && methodFor(exercise.type) && <span className="method-badge">{methodFor(exercise.type)!.icon} {methodFor(exercise.type)!.label}</span>}
      {exercise.format && <span className="format-badge">{FORMATS[exercise.format]}</span>}
      {solved && <span className="solved-badge">{MASTERY[mastery] ?? 'Completed'}</span>}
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
      <InteractiveInput exercise={exercise} value={answer} onChange={editAnswer} disabled={!!busy} onRate={rate} lastResult={lastResult} />
    </div>}
    {exercise.type === 'parsons' && answer !== '' && !interactiveComplete(exercise, answer) && <p className="muted small">Place exactly {exercise.lineCount} lines to enable Submit.</p>}
    {exercise.type === 'written' && <>
      <label className="editor-label" htmlFor={`written-${exercise.id}`}>Your findings, evidence, and proposed changes</label>
      <textarea ref={textareaRef} id={`written-${exercise.id}`} className="output-input" rows={12} value={answer} onChange={e => editAnswer(e.target.value)} onKeyDown={submitOnModEnter} />
      <p className="muted small">At least {WRITTEN_MIN} characters of your own reasoning{exercise.starter ? ' (the template text does not count)' : ''} · {Math.min(ownChars, WRITTEN_MIN)}/{WRITTEN_MIN}{ownChars < WRITTEN_MIN ? ` · ${WRITTEN_MIN - ownChars} to go` : ' ✓'}</p>
      <fieldset className="review-rubric"><legend>Self-assessment rubric</legend>
        <p className="muted small">Check each item only when your response addresses it. Completion is recorded as assisted/self-assessed.</p>
        {exercise.rubric?.map(item => <label key={item.id}><input type="checkbox" checked={criteria.includes(item.id)}
          onChange={e => editCriteria(previous => e.target.checked ? [...previous, item.id] : previous.filter(id => id !== item.id))} />{item.label}</label>)}
      </fieldset>
    </>}
    {!saved ? <p className="small error" role="status">Browser storage is unavailable. Keep a copy of your draft before leaving.</p>
      : (dirty || initialDraft) && exercise.type !== 'flashcard' && <p className="small muted">Draft saved in this browser. Submitted answers are saved in your learning history.</p>}
    {(hintsShown > 0 || wasRevealed) && !solved && <p className="muted small">Assistance recorded. You can still complete this exercise; an independent review uses a different exercise.</p>}
    {historyError && <p className="error" role="alert">{historyError} <button className="btn secondary" onClick={() => setReload(n => n + 1)}>Retry history</button></p>}
    {error && <p className="error" role="alert">{error}</p>}
    <div className="ex-actions">
      {showNext && passedHere && <button ref={nextButtonRef} className="btn primary" onClick={onNext}>{nextLabel}</button>}
      {exercise.type === 'code' && <button className="btn secondary" {...dim(!!busy)} onClick={() => { if (!busy) void runCode(); }}>{busy === 'run' ? 'Running…' : 'Run'}</button>}
      {exercise.type !== 'flashcard' && <button ref={submitButtonRef} className={`btn ${passedHere ? 'secondary' : 'primary'}`} onClick={() => submitRef.current()} {...dim(submitDisabled)} title="Ctrl+Enter">
        {busy === 'submit' ? 'Saving…' : exercise.type === 'written' ? 'Submit self-assessment' : exercise.type === 'steps' ? 'Check my predictions' : 'Submit'}</button>}
      {showNext && !passedHere && <button ref={nextButtonRef} className="btn secondary" onClick={onNext}>{nextLabel}</button>}
      {!passedHere && hintsShown < exercise.hints.length && <button className="btn ghost" {...dim(blocked)} onClick={() => { if (!blocked) void hint(); }}>{busy === 'hint' ? 'Loading hint…' : `Hint (${exercise.hints.length - hintsShown} left)`}</button>}
      {!revealed && exercise.type !== 'flashcard' && <button className="btn ghost" {...dim(blocked)} onClick={() => { if (!blocked) void reveal(); }}>{busy === 'reveal' ? 'Loading solution…' : wasRevealed || solved ? 'View solution' : 'Reveal solution (assisted)'}</button>}
      {exercise.type !== 'quiz' && exercise.type !== 'flashcard' && answer !== (interactive ? '' : exercise.starter ?? '') && <button className="btn ghost" {...dim(!!busy)} onClick={() => { if (!busy) resetToStarter(); }}>{exercise.starter ? 'Reset to starter' : 'Clear answer'}</button>}
    </div>
    <div ref={hintsRef} aria-live="polite">
      {exercise.hints.slice(0, hintsShown).map((h, i) => <div key={i} className="hint" tabIndex={-1}><Markdown source={h} /></div>)}
    </div>
    {runOut !== null && <div ref={runRef} className={`run-block${runStale ? ' stale' : ''}`}>
      <p className="small muted run-caption">Output{runStale ? ' (stale — re-run)' : ''}</p>
      <pre className="run-output" role="status"><code>{runOut}</code></pre>
    </div>}
    <div ref={resultRef} tabIndex={-1} className="result-region" aria-live="polite">{result && <>
      <p className="small muted">{stale ? 'Feedback for your previous answer — submit again to check your edits' : 'Feedback for a submitted answer'}</p>
      <Feedback type={exercise.type} result={result} stale={stale} missReason={history.find((entry) => entry.id === result.submissionId)?.missReason} /></>}</div>
    {revealed && <div ref={revealedRef} tabIndex={-1} className="grade-result revealed"><h4>{exercise.type === 'written' ? 'Example response' : 'Reference solution'}</h4>
      <pre className="code-display">{revealed.solution}</pre><Markdown source={revealed.explanation} /></div>}
    <details className="submission-history"><summary>Submission history{historyLoading ? ' · …' : ` · ${attempts} attempts · ${history.length} saved`}</summary>
      {historyLoading ? <p role="status">Loading submissions…</p> : history.length === 0 ? <p className="muted">Your submitted answers and feedback will appear here. Older attempts may predate history tracking.</p> :
        <ol>{history.map((entry, index) => <li key={entry.id}><details>
          <summary>{new Date(entry.submittedAt).toLocaleString()} · {entry.pass ? 'Completed' : 'Needs work'} · {entry.assisted ? 'Assisted' : 'Unassisted attempt'}{index === 0 ? ' · latest' : ''}</summary>
          <pre className="code-display">{exercise.type === 'quiz' ? exercise.options?.[Number(entry.answer)] ?? entry.answer : interactive ? formatInteractiveAnswer(exercise, entry.answer) : entry.answer}</pre>
          {/* Rubric selections are not stored with submissions, so restoring an answer clears them. */}
          <button className="btn secondary" disabled={!!busy} onClick={() => { editAnswer(entry.answer); editCriteria(() => []); setResult(entry.result); setGradedAnswer(entry.answer); }}>Restore this answer</button>
          <Feedback type={exercise.type} result={entry.result} />
        </details></li>)}</ol>}
    </details>
  </div>;
}
