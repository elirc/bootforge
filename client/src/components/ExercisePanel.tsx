import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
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
import { useToasts } from './Toasts';
import { prefersReducedMotion } from './Settings';
import { Icon, MethodIcon } from '../icons';
import './exercise.css';

const FORMATS: Record<string, string> = {
  debugging: 'Debugging ticket', 'test-writing': 'Write the tests', 'pr-review': 'PR review',
  'schema-migration': 'Schema migration', incident: 'Incident investigation', project: 'Project checkpoint', ticket: 'Ticket: change existing code',
};
const MASTERY: Record<string, string> = {
  independent: 'Solved independently', assisted: 'Completed with assistance',
  legacy: 'Previously completed, assistance not recorded',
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

/** Smooth unless the OS or the Settings override asks for less motion. */
const scrollBehavior = (): ScrollBehavior => (prefersReducedMotion() ? 'auto' : 'smooth');

/** The nearest ancestor that scrolls vertically (the lesson column on desktop); null means the page itself scrolls. */
function scrollParent(element: HTMLElement): HTMLElement | null {
  for (let node = element.parentElement; node && node !== document.body; node = node.parentElement) {
    const overflow = getComputedStyle(node).overflowY;
    if ((overflow === 'auto' || overflow === 'scroll') && node.scrollHeight > node.clientHeight) return node;
  }
  return null;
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
  // Collapsed by default so the failure panel stays short; a saved tag keeps it open.
  return <details className="miss-reason-wrap" open={!!initial || undefined}>
    <summary>Tag why (optional)</summary>
    <div className="miss-reason" role="group" aria-label="Why did you miss it? (optional)">
      {reasons.map((reason) => <button key={reason.id} type="button" className={`chip${picked === reason.id ? ' picked' : ''}`}
        aria-pressed={picked === reason.id} onClick={() => void choose(reason.id)}>{reason.label}</button>)}
      {confirmed && <span className="muted small miss-reason-saved">Saved. This sharpens your reviews.</span>}
      {error && <span className="error small" role="alert">{error}</span>}
    </div>
  </details>;
}

/** Node's assert prefixes ("Expected values to be strictly equal: …") repeat the expected/got values shown next to them. */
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

/** Values longer than this, or spanning lines, are shown as stacked blocks instead of in the compact row. */
const LONG_VALUE = 60;
const isLong = (value: string | undefined) => value !== undefined && (value.length > LONG_VALUE || value.includes('\n'));
const DIFF_MAX_LINES = 150;

/** A plain line diff (longest common subsequence) for two multi-line values; null when it would not help. */
function lineDiff(expected: string, actual: string): { mark: ' ' | '-' | '+'; text: string }[] | null {
  const a = expected.split('\n'), b = actual.split('\n');
  if (a.length < 2 || b.length < 2 || a.length > DIFF_MAX_LINES || b.length > DIFF_MAX_LINES) return null;
  const lcs: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) {
    lcs[i]![j] = a[i] === b[j] ? lcs[i + 1]![j + 1]! + 1 : Math.max(lcs[i + 1]![j]!, lcs[i]![j + 1]!);
  }
  const out: { mark: ' ' | '-' | '+'; text: string }[] = [];
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { out.push({ mark: ' ', text: a[i]! }); i++; j++; }
    else if (lcs[i + 1]![j]! >= lcs[i]![j + 1]!) out.push({ mark: '-', text: a[i++]! });
    else out.push({ mark: '+', text: b[j++]! });
  }
  while (i < a.length) out.push({ mark: '-', text: a[i++]! });
  while (j < b.length) out.push({ mark: '+', text: b[j++]! });
  return out;
}

/**
 * One failing check. Short values sit in a compact row (name · expected · got) that wraps on narrow panels;
 * long or multi-line values fall back to stacked blocks. Message and input are behind the row's disclosure.
 */
function FailedCheck({ check, type, hideMessage }: { check: Check; type: PublicExercise['type']; hideMessage: boolean }) {
  const text = TEXT_CHECKS.has(type);
  const hasValues = check.expected !== undefined || check.actual !== undefined;
  const message = hideMessage ? undefined : failureMessage(check.message, hasValues);
  // The input only helps when it adds something beyond the check's own name.
  const input = check.input !== undefined && check.input.trim() !== check.name.trim() ? check.input : undefined;
  const name = checkName(check, type);
  // A missed prediction never comes with the expected output, so the row reads "you wrote …" and the hint sits in the open.
  const prediction = type === 'output' && check.expected === undefined;
  const gotLabel = prediction ? 'you wrote' : text ? 'yours' : 'got';
  const value = (raw: string) => (text ? <span className="check-text">{plainText(raw) || '(empty)'}</span> : <code>{raw === '' ? '(empty)' : raw}</code>);
  const more = (message || input !== undefined) && <div className="check-more">
    {message && <p className="fail-msg">{message}</p>}
    {input !== undefined && <dl className="test-details"><div><dt>Input</dt><dd><pre>{input}</pre></dd></div></dl>}
  </div>;

  if (prediction) {
    return <li className="check-row fail stacked prediction-miss">
      <span className="check-name"><span aria-hidden="true">✗ </span>Your prediction does not match what the program prints</span>
      {message && <p className="fail-msg">{message.replace(/^Output does not match[:.]\s*/, '').replace(/^./, (c) => c.toUpperCase())}</p>}
      {check.actual !== undefined && <dl className="test-details"><div><dt>Your prediction</dt><dd><pre>{check.actual === '' ? '(empty)' : check.actual}</pre></dd></div></dl>}
      <p className="muted small prediction-note">The real output stays hidden until your prediction matches. Edit it and submit again.</p>
    </li>;
  }

  if (hasValues && !isLong(check.expected) && !isLong(check.actual)) {
    const cells = <>
      <span className="check-name"><span aria-hidden="true">✗ </span>{name}</span>
      {check.expected !== undefined && <span className="check-val"><span className="check-label">expected</span>{value(check.expected)}</span>}
      {check.actual !== undefined && <span className="check-val"><span className="check-label">{gotLabel}</span>{value(check.actual)}</span>}
    </>;
    return <li className="check-row fail">
      {more ? <details><summary className="check-grid" title="Show details">{cells}</summary>{more}</details> : <div className="check-grid">{cells}</div>}
    </li>;
  }

  const diff = !text && check.expected !== undefined && check.actual !== undefined ? lineDiff(check.expected, check.actual) : null;
  const rows = ([['Expected', check.expected], [text ? 'Your answer' : 'Got', check.actual]] as [string, string | undefined][]).filter(([, v]) => v !== undefined);
  return <li className="check-row fail stacked">
    <span className="check-name"><span aria-hidden="true">✗ </span>{name}</span>
    {message && <p className="fail-msg">{message}</p>}
    {diff ? <div className="check-diff" role="group" aria-label="Difference between expected and your output">
      <p className="check-label">Difference (− expected, + got)</p>
      <pre>{diff.map((line, i) => <span key={i} className={line.mark === '-' ? 'diff-del' : line.mark === '+' ? 'diff-add' : undefined}>{line.mark === ' ' ? ' ' : line.mark === '-' ? '−' : '+'} {line.text}{'\n'}</span>)}</pre>
    </div> : rows.length > 0 && <dl className={`test-details${text ? ' plain' : ''}`}>
      {rows.map(([label, v]) => <div key={label}><dt>{label}</dt><dd>{text ? <p>{plainText(v ?? '')}</p> : <pre>{v}</pre>}</dd></div>)}
    </dl>}
    {input !== undefined && <details className="check-input"><summary>Input</summary><pre>{input}</pre></details>}
  </li>;
}

function Feedback({ result, missReason, type, stale = false, yours }: {
  result: GradeResult; missReason?: MissReason; type: PublicExercise['type']; stale?: boolean;
  /** The learner's graded code, for the side-by-side comparison with the reference solution. */
  yours?: string;
}) {
  const card = type === 'flashcard';
  // "Again" is an honest self-rating, not a failure: show it neutrally.
  const neutral = card && !result.pass;
  const failures = result.results.filter((check) => !check.pass);
  const passes = result.results.filter((check) => check.pass);
  const total = result.results.length;
  const failMessages = failures.map((check) => failureMessage(check.message, check.expected !== undefined || check.actual !== undefined)?.trim() ?? '');
  // Identical per-row messages ("Not a match.") are shown once above the list instead of on every row.
  const sharedMessage = failures.length > 1 && failMessages[0] && failMessages.every((m) => m === failMessages[0]) ? failMessages[0] : undefined;
  const xp = result.xpAwarded ? ` · +${result.xpAwarded} XP` : '';
  const heading = card ? (result.pass ? `Recalled${xp}` : 'Rated: Again. Scheduled for review.')
    : result.selfAssessed ? (result.pass ? 'Self-assessment recorded' : 'Complete the response and rubric')
    : result.pass ? `Passed${xp || ' · no new XP'}`
    : total > 1 ? `Not yet · ${passes.length} of ${total} checks passed` : 'Not yet';
  // A single passing quiz check adds nothing to the banner; several checks collapse to one line.
  const passedLine = passes.length > 0 && total > 1 && <details className="checks-passed">
    <summary><span aria-hidden="true">✓ </span>{passes.length} passed</summary>
    <ul>{passes.map((check, i) => <li key={i}>{checkName(check, type)}</li>)}</ul>
  </details>;
  return <div className={`grade-result ${neutral ? 'neutral' : result.pass ? 'pass' : 'fail'}${stale ? ' stale' : ''}`}>
    <strong className="grade-heading">{result.pass && !result.selfAssessed && <span aria-hidden="true">✓ </span>}{heading}</strong>
    {result.reviewCleared && <p className="small review-cleared">Review cleared{result.reviewXp ? ` (includes +${result.reviewXp} review XP)` : ''}. The next review of this skill is scheduled further out.</p>}
    {result.selfAssessed && <p className="small">{card ? 'Flashcard recall is self-rated, so it counts as assisted practice rather than verified mastery.' : 'Written work is self-assessed, not automatically verified as independent mastery.'}</p>}
    {result.pass && result.explanation && <div className="explanation">
      <h4>{result.selfAssessed ? 'Review notes' : 'Why this works'}</h4>
      <Markdown source={result.explanation} />
      {/* A flashcard's solution is the back the learner just flipped to; repeating it adds nothing. */}
      {result.solution && !card && <details><summary>{result.selfAssessed ? 'Example response' : yours !== undefined ? 'Reference solution · compare with yours' : 'Reference solution'}</summary>
        {yours !== undefined ? <div className="solution-compare">
          <div><p className="check-label">Yours</p><pre className="code-display">{yours}</pre></div>
          <div><p className="check-label">Reference</p><pre className="code-display">{result.solution}</pre></div>
        </div> : <pre className="code-display">{result.solution}</pre>}</details>}
    </div>}
    {!neutral && !result.pass && <>
      {sharedMessage && <p className="fail-msg shared-fail-msg">{sharedMessage} <span className="muted">({failures.length} items)</span></p>}
      <ul className="check-list">{failures.map((check, i) => <FailedCheck key={i} check={check} type={type} hideMessage={!!sharedMessage} />)}</ul>
    </>}
    {!neutral && passedLine}
    {!result.pass && !result.selfAssessed && !card && result.submissionId && <MissReasonPicker key={result.submissionId} submissionId={result.submissionId} initial={missReason} type={type} />}
    {(result.stdout || result.stderr) && <details className="grade-console"><summary>Console output</summary>
      <pre className="run-output">{result.stdout}{result.stderr && `\n[stderr]\n${result.stderr}`}</pre></details>}
  </div>;
}

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

type DockTab = 'tests' | 'console' | 'preview';
type PreviewState = { status: 'idle' | 'loading' | 'unavailable' } | { status: 'ready'; html: string } | { status: 'error'; message: string };
type PreviewLog = { kind: 'log' | 'error'; text: string };

export function ExercisePanel({ exercise, onSolved, onNext, nextLabel = 'Next exercise →', secondaryNext, onAttempted, lessonMoments = false, resolving = false, neutralTitle }: {
  /** `titleDerived` (set by the server) marks a title made from the slug, which can hint at the answer. */
  exercise: PublicExercise & { titleDerived?: boolean };
  /** True where the point is to solve the exercise again (practice sets): one solved earlier keeps Submit and hints until it is passed in this visit. */
  resolving?: boolean;
  /** Shown instead of a derived title until the exercise is solved, e.g. "Quiz 2". */
  neutralTitle?: string;
  /** Called after a passing submission; `grade` is the full grade response (xpAwarded, reviewCleared, reviewXp, mastery, …). */
  onSolved: (mastery?: string, grade?: GradeResult) => void;
  onNext?: () => void;
  /** Label of the in-panel next button shown once the exercise is solved. */
  nextLabel?: string;
  /** A second, quieter way forward shown beside Next (the lesson page's "Keep practising"). */
  secondaryNext?: { label: string; action: () => void };
  /** Called after a submission that did not pass. */
  onAttempted?: () => void;
  /** True when the host page shows its own lesson-complete card, so the panel does not toast for it. */
  lessonMoments?: boolean;
}) {
  const { refresh } = useStats();
  const { push } = useToasts();
  const { theme } = useTheme();
  const isCode = exercise.type === 'code';
  const language = exercise.language ?? 'js';
  const hasPreview = isCode && (language === 'jsx' || language === 'tsx');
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
  const [dockTab, setDockTab] = useState<DockTab>('tests');
  const [preview, setPreview] = useState<PreviewState>({ status: 'idle' });
  const [previewLogs, setPreviewLogs] = useState<PreviewLog[]>([]);
  const [busy, setBusy] = useState<'submit' | 'run' | 'hint' | 'reveal' | null>(null);
  const [error, setError] = useState('');
  const [historyError, setHistoryError] = useState('');
  const [historyLoading, setHistoryLoading] = useState(true);
  const [history, setHistory] = useState<Submission[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [reload, setReload] = useState(0);
  const [hintsShown, setHintsShown] = useState(0);
  const [wasRevealed, setWasRevealed] = useState(exercise.status === 'revealed');
  const [moreOpen, setMoreOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const [mastery, setMastery] = useState(exercise.mastery ?? '');
  const [revealed, setRevealed] = useState<{ solution: string; explanation: string } | null>(null);
  const restoredLatest = useRef(false);
  const hintsRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const revealedRef = useRef<HTMLDivElement>(null);
  const submitButtonRef = useRef<HTMLButtonElement>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  const editorRef = useRef<ReactCodeMirrorRef>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const interactiveRef = useRef<HTMLDivElement>(null);
  const quizRef = useRef<HTMLFieldSetElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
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

  // The preview frame reports console output and errors with postMessage; accept them from that frame only.
  useEffect(() => {
    if (!hasPreview) return;
    const onMessage = (event: MessageEvent) => {
      const frame = iframeRef.current;
      if (!frame || event.source !== frame.contentWindow) return;
      const data = event.data as { source?: unknown; kind?: unknown; text?: unknown } | null;
      if (!data || typeof data !== 'object' || data.source !== 'bootforge-preview') return;
      if ((data.kind !== 'log' && data.kind !== 'error') || typeof data.text !== 'string') return;
      const entry: PreviewLog = { kind: data.kind, text: data.text.slice(0, 2000) };
      setPreviewLogs((logs) => [...logs.slice(-199), entry]);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [hasPreview]);

  const solved = exercise.status === 'solved' || result?.pass === true || !!mastery;
  // Grading never needs history; only hold Submit while the first load could still overwrite an untouched answer.
  const blocked = !!busy || (historyLoading && !edited.current);
  const needsAnswer = exercise.type === 'quiz' || exercise.type === 'output' || exercise.type === 'written';
  const submitDisabled = blocked || (interactive ? !interactiveComplete(exercise, answer) : needsAnswer && answer.trim() === '');
  const submitRef = useRef(() => {});
  submitRef.current = () => { if (!submitDisabled) void submit(); };
  const runRef = useRef(() => {});
  runRef.current = () => { if (isCode && !busy) void runCode(); };
  const submitOnModEnter = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); submitRef.current(); }
  };
  /** Ctrl+Enter submits and Ctrl+Shift+Enter runs from anywhere in the panel (the editor and text areas handle their own). */
  const onPanelKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.defaultPrevented || !(event.ctrlKey || event.metaKey) || event.key !== 'Enter') return;
    if (event.shiftKey) { if (isCode) { event.preventDefault(); runRef.current(); } return; }
    if (exercise.type === 'flashcard') return;
    event.preventDefault();
    submitRef.current();
  };
  /** Digits pick a quiz option while focus is inside the quiz. */
  const onQuizKeyDown = (event: KeyboardEvent<HTMLFieldSetElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey || !/^[1-9]$/.test(event.key)) return;
    const index = Number(event.key) - 1;
    if (index >= (exercise.options?.length ?? 0)) return;
    event.preventDefault();
    editAnswer(String(index));
    quizRef.current?.querySelectorAll<HTMLInputElement>('input[type=radio]')[index]?.focus();
  };
  const sameAnswer = (a: string, b: string) => a === b
    || (interactive && JSON.stringify(interactivePayload(exercise, a)) === JSON.stringify(interactivePayload(exercise, b)));
  const stale = result !== null && gradedAnswer !== null && !sameAnswer(answer, gradedAnswer);
  const lastResult = result && !stale ? result.results : null;
  const runStale = runOut !== null && answer !== runAnswer;
  const ownChars = exercise.type === 'written' ? ownWrittenChars(answer, exercise.starter ?? '') : 0;

  /**
   * Shows the feedback without cutting the exercise title off. A pass only needs its "Passed" line on screen (the
   * explanation can be taller than the column); a miss shows the whole feedback when that fits. Nothing scrolls if
   * that is already visible; the panel is shown from its title when title and feedback fit together; otherwise
   * only the feedback is brought in.
   */
  function showResult(box: HTMLElement | null, pass: boolean) {
    const panel = panelRef.current;
    if (!panel || !box) return;
    const scroller = scrollParent(panel);
    const frame = scroller?.getBoundingClientRect();
    // Narrow lesson pages keep the Lesson / Exercises switcher stuck to the top of the window.
    const top = frame ? frame.top : Math.max(0, document.querySelector('.lesson-view-switch')?.getBoundingClientRect().bottom ?? 0);
    // The sticky action bar (and the phone tab bar under it) covers the bottom of the visible area.
    // (Desktop: the bar itself is the sticky box. Phones: the bar is layout-transparent and its first row sticks.)
    const bar = Math.max(0, ...[...panel.querySelectorAll<HTMLElement>('.ex-actionbar, .ex-actionbar > .ex-actions:not(.ex-actions-minor)')].map((el) => el.getBoundingClientRect().height));
    const nav = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bottom-nav-h')) || 0;
    const bottom = (frame ? frame.bottom : window.innerHeight - nav) - bar - 12;
    const heading = box.querySelector<HTMLElement>('.grade-heading') ?? box;
    const target = pass || box.getBoundingClientRect().height > bottom - top ? heading : box;
    const targetBox = target.getBoundingClientRect(), panelBox = panel.getBoundingClientRect();
    if (targetBox.top >= top && targetBox.bottom <= bottom) return;
    if (targetBox.bottom - panelBox.top <= bottom - top - 16) panel.scrollIntoView({ block: 'start', behavior: scrollBehavior() });
    else target.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() });
  }

  /** After grading: show the feedback; a pass hands focus to Next, a miss keeps focus where it was (restoring it to Submit if it was lost). */
  function afterGrade(pass: boolean) {
    const box = (isCode ? dockRef.current : resultRef.current) ?? resultRef.current;
    showResult(box, pass);
    const next = nextButtonRef.current;
    if (pass && next) { next.focus({ preventScroll: true }); return; }
    const focused = document.activeElement;
    if (!focused || focused === document.body) (submitButtonRef.current ?? box)?.focus({ preventScroll: true });
  }

  /** One moment per submission: the lesson (shown by the lesson page as a card), else a level, else the daily goal. */
  function celebrate(r: GradeResult) {
    const badges = r.newAchievements ?? [];
    const names = badges.map((b) => b.title).join(', ');
    const badgeText = badges.length ? `${badges.length === 1 ? 'Badge' : 'Badges'} earned: ${names}` : undefined;
    if (r.lessonCompleted) { if (!lessonMoments) push({ id: 'moment', icon: 'check', title: 'Lesson complete', body: badgeText ?? 'Every core exercise in that lesson is solved.' }); }
    else if (r.leveledUp) push({ id: 'moment', icon: 'up', title: `Level ${r.leveledUp} reached`, body: badgeText });
    else if (r.goalReached) push({ id: 'moment', icon: 'practice', title: 'Daily goal reached', body: badgeText ?? 'Anything more today is a bonus.' });
    else if (badges.length) push({ id: 'moment', icon: 'badge', title: badges.length === 1 ? 'Badge earned' : 'Badges earned', body: names });
  }

  async function submit(rawOverride?: string) {
    const raw = rawOverride ?? answer;
    setBusy('submit'); setError('');
    try {
      let r: GradeResult;
      if (interactive) r = await api.gradeInteractive(exercise.id, interactivePayload(exercise, raw));
      else if (exercise.type === 'code') r = await api.grade(exercise.id, raw);
      else if (exercise.type === 'quiz') r = await api.gradeQuiz(exercise.id, Number(raw));
      else if (exercise.type === 'written') r = await api.gradeWritten(exercise.id, raw, criteria);
      else r = await api.gradeOutput(exercise.id, raw);
      setResult(r); setGradedAnswer(raw); setMastery(r.mastery ?? mastery); setDockTab('tests');
      runAfterCommit(() => afterGrade(r.pass));
      setReload(n => n + 1);
      if (r.pass) { setPassedHere(true); removeDraft(exercise.id); onSolved(r.mastery ?? undefined, r); refresh(); celebrate(r); }
      else onAttempted?.();
    } catch (e) { setError(`Submission failed. Your draft is preserved. ${errMsg(e)}`); }
    finally { setBusy(null); }
  }
  async function runCode() {
    const code = answer;
    setBusy('run'); setError('');
    try {
      // The run endpoint knows 'js' and 'ts'; it decides what to do with jsx/tsx sources.
      setRunOut(formatRun(await api.run(code, language as 'js' | 'ts'))); setRunAnswer(code); setDockTab('console');
      runAfterCommit(() => dockRef.current?.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() }));
    }
    catch (e) { setError(`Run failed. Your draft is preserved. ${errMsg(e)}`); }
    finally { setBusy(null); }
  }
  async function loadPreview() {
    setPreview({ status: 'loading' });
    try {
      const { html } = await api.preview(exercise.id, answer);
      setPreviewLogs([]);
      setPreview({ status: 'ready', html });
    } catch (e) {
      // 404/501: the server has no preview endpoint (or none for this exercise).
      if (e instanceof Error && /^(404|501)\b/.test(e.message)) setPreview({ status: 'unavailable' });
      else setPreview({ status: 'error', message: errMsg(e) });
    }
  }
  const openDockTab = (tab: DockTab) => {
    setDockTab(tab);
    if (tab === 'preview' && preview.status === 'idle') void loadPreview();
  };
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
    if (isCode && editorRef.current?.view) { editorRef.current.view.focus(); return; }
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
  // Done: nothing left to do here but move on. Next is then the only primary action and the rest sits behind "More".
  const done = passedHere || (solved && !resolving);
  const showNext = (passedHere || solved) && !!onNext;
  // A reveal forfeits the XP (server: recordSolve returns 0 once revealed). Hints keep the XP and only mark the solve as assisted.
  const xpForfeited = wasRevealed && !solved;
  const hintOnly = hintsShown > 0 && !wasRevealed && !solved;
  const method = methodFor(exercise.type);
  const title = exercise.titleDerived && !solved ? neutralTitle ?? method?.label ?? 'Exercise' : exercise.title;
  const canReset = exercise.type !== 'quiz' && exercise.type !== 'flashcard' && answer !== (interactive ? '' : exercise.starter ?? '');
  const closeMore = (refocus = true) => { setMoreOpen(false); if (refocus) moreButtonRef.current?.focus(); };
  const moreItems: { id: string; label: string; title?: string; off: boolean; run: () => void }[] = !done ? [] : [
    ...(isCode ? [{ id: 'run', label: 'Run', title: 'Ctrl+Shift+Enter', off: !!busy, run: () => runRef.current() }] : []),
    ...(exercise.type !== 'flashcard' ? [{ id: 'submit', label: isCode ? 'Submit again' : 'Check again', title: 'Ctrl+Enter', off: submitDisabled, run: () => submitRef.current() }] : []),
    ...(!revealed && exercise.type !== 'flashcard' ? [{ id: 'reveal', label: 'View solution', off: blocked, run: () => { void reveal(); } }] : []),
    ...(canReset ? [{ id: 'reset', label: exercise.starter ? 'Reset to the starter' : 'Clear my answer', off: !!busy, run: resetToStarter }] : []),
  ];
  const onMoreKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!moreOpen) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeMore(); return; }
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>('.ex-more-item')];
    const index = items.indexOf(document.activeElement as HTMLElement);
    items[(index + step + items.length) % items.length]?.focus();
  };
  // After a pass here the fresh feedback is the point; the draft line would only be noise.
  const passedFresh = passedHere && !stale;
  const missReason = result ? history.find((entry) => entry.id === result.submissionId)?.missReason : undefined;
  const feedback: ReactNode = result && <>
    {stale && <p className="small muted stale-note">Feedback for your previous answer. Submit again to check your edits.</p>}
    <Feedback type={exercise.type} result={result} stale={stale} missReason={missReason} yours={isCode && result.pass && gradedAnswer !== null ? gradedAnswer : undefined} />
  </>;

  const dockTabs: { id: DockTab; label: string }[] = [
    { id: 'tests', label: result && !stale ? (result.pass ? 'Tests ✓' : `Tests · ${result.results.filter((c) => !c.pass).length} failing`) : 'Tests' },
    { id: 'console', label: 'Console' },
    ...(hasPreview ? [{ id: 'preview' as const, label: 'Preview' }] : []),
  ];
  const onDockKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const index = dockTabs.findIndex((tab) => tab.id === dockTab);
    const next = dockTabs[(index + step + dockTabs.length) % dockTabs.length]!;
    openDockTab(next.id);
    event.currentTarget.querySelector<HTMLElement>(`[data-dock-tab="${next.id}"]`)?.focus();
  };
  const hasConsole = runOut !== null || previewLogs.length > 0;
  const submitLabel = exercise.type === 'written' ? 'Submit self-assessment' : exercise.type === 'steps' ? 'Check my predictions' : 'Submit';

  return <div className="ex-panel" ref={panelRef} onKeyDown={onPanelKeyDown}>
    <div className="ex-head">
      <h3>{title}</h3>
      <span className={`diff d${exercise.difficulty}`} title={`Difficulty ${exercise.difficulty}`}>{'●'.repeat(exercise.difficulty)}</span>
      {xpForfeited
        ? <span className="xp-badge forfeited" title="You opened the solution, so solving this earns no XP"><s aria-hidden="true">{exercise.xp} XP</s> no XP<span className="visually-hidden"> (solution opened)</span></span>
        : <span className="xp-badge">{exercise.xp} XP</span>}
    </div>
    <div className="exercise-meta">
      {!isCode && method && <span className="method-badge"><MethodIcon type={exercise.type} size={14} /> {method.label}</span>}
      {exercise.format && <span className="format-badge">{FORMATS[exercise.format]}</span>}
      {solved && <span className="solved-badge">{MASTERY[mastery] ?? 'Completed'}</span>}
    </div>
    <Markdown source={exercise.prompt} className="ex-prompt" />
    {isCode && <>
      <span className="editor-label" id={`editor-${exercise.id}`}>Your implementation</span>
      <CodeMirror ref={editorRef} value={answer} onChange={editAnswer} theme={theme} minHeight={compactEditor ? '170px' : '200px'} maxHeight="40vh"
        extensions={[
          javascript({ typescript: language === 'ts' || language === 'tsx', jsx: language === 'jsx' || language === 'tsx' }),
          EditorView.contentAttributes.of({ 'aria-labelledby': `editor-${exercise.id}` }),
          Prec.high(keymap.of([
            { key: 'Mod-Shift-Enter', run: () => { runRef.current(); return true; } },
            { key: 'Mod-Enter', run: () => { submitRef.current(); return true; } },
          ])),
        ]}
        basicSetup={{ lineNumbers: true, tabSize: 2 }} />
      <div ref={dockRef} className="ex-dock">
        <div className="ex-dock-tabs" role="tablist" aria-label="Results" onKeyDown={onDockKeyDown}>
          {dockTabs.map((tab) => <button key={tab.id} type="button" role="tab" id={`dock-${tab.id}-${exercise.id}`} data-dock-tab={tab.id}
            className={`ex-dock-tab${dockTab === tab.id ? ' active' : ''}${tab.id === 'tests' && result && !stale ? (result.pass ? ' pass' : ' fail') : ''}`}
            aria-selected={dockTab === tab.id} tabIndex={dockTab === tab.id ? 0 : -1} onClick={() => openDockTab(tab.id)}>{tab.label}</button>)}
        </div>
        {/* A pass lifts the height cap so the explanation reads in the column instead of a small box. */}
        <div className={`ex-dock-body${dockTab === 'tests' && result?.pass ? ' uncapped' : ''}`} role="tabpanel" aria-labelledby={`dock-${dockTab}-${exercise.id}`}>
          <div ref={resultRef} tabIndex={-1} className="result-region" aria-live="polite" hidden={dockTab !== 'tests'}>
            {feedback || <div className="ex-dock-empty">
              <p className="muted small">Submit to run {exercise.testNames?.length ? `${exercise.testNames.length === 1 ? 'the check' : `these ${exercise.testNames.length} checks`}` : 'the checks'}. Run only executes your code.</p>
              {!!exercise.testNames?.length && <ul className="test-list">{exercise.testNames.map((t, i) => <li key={i}>{t}</li>)}</ul>}
            </div>}
          </div>
          <div className={`run-block${runStale ? ' stale' : ''}`} hidden={dockTab !== 'console'}>
            {!hasConsole && <p className="muted small ex-dock-empty">Run your code (Ctrl+Shift+Enter) to see what it prints.</p>}
            {runOut !== null && <>
              {runStale && <p className="small muted run-caption">Output from an earlier version. Run again to refresh.</p>}
              <pre className="run-output" role="status"><code>{runOut}</code></pre>
            </>}
            {previewLogs.length > 0 && <>
              <p className="small muted run-caption">Preview console</p>
              <pre className="run-output preview-log">{previewLogs.map((entry, i) => <span key={i} className={entry.kind === 'error' ? 'log-error' : undefined}>{entry.kind === 'error' ? '[error] ' : ''}{entry.text}{'\n'}</span>)}</pre>
            </>}
          </div>
          {hasPreview && <div className="ex-preview" hidden={dockTab !== 'preview'}>
            {preview.status === 'unavailable' ? <p className="muted small ex-dock-empty" role="status">Preview is not available.</p> : <>
              <div className="ex-preview-bar">
                <button type="button" className="btn ghost ex-preview-refresh" {...dim(preview.status === 'loading')} onClick={() => { if (preview.status !== 'loading') void loadPreview(); }}>
                  {preview.status === 'loading' ? 'Rendering…' : preview.status === 'ready' ? 'Refresh preview' : 'Render preview'}</button>
                {preview.status === 'error' && <span className="error small" role="alert">Preview failed: {preview.message}</span>}
              </div>
              {preview.status === 'ready' && <iframe ref={iframeRef} className="ex-preview-frame" title="Component preview" sandbox="allow-scripts" srcDoc={preview.html} />}
            </>}
          </div>}
        </div>
      </div>
    </>}
    {exercise.type === 'quiz' && <fieldset ref={quizRef} className="quiz-options" onKeyDown={onQuizKeyDown}><legend>Choose an answer</legend>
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
    {!isCode && <div ref={resultRef} tabIndex={-1} className="result-region" aria-live="polite">{feedback}</div>}
    {!saved ? <p className="small error" role="status">Browser storage is unavailable. Keep a copy of your draft before leaving.</p>
      : (dirty || initialDraft) && exercise.type !== 'flashcard' && !passedFresh && <p className="small muted draft-note">Draft saved in this browser.</p>}
    {xpForfeited && <p className="muted small assist-note">You opened the solution, so solving this earns no XP and counts as assisted. You can still complete it.</p>}
    {hintOnly && <p className="muted small assist-note">Hint used: you still earn the {exercise.xp} XP, but the solve counts as assisted, not independent.</p>}
    {historyError && <p className="error" role="alert">{historyError} <button className="btn secondary" onClick={() => setReload(n => n + 1)}>Retry history</button></p>}
    {error && <p className="error" role="alert">{error}</p>}
    <div ref={hintsRef} aria-live="polite">
      {exercise.hints.slice(0, hintsShown).map((h, i) => <div key={i} className="hint" tabIndex={-1}>
        <span className="hint-step">Hint {i + 1} of {exercise.hints.length}</span><Markdown source={h} /></div>)}
    </div>
    {revealed && <div ref={revealedRef} tabIndex={-1} className="grade-result revealed"><h4>{exercise.type === 'written' ? 'Example response' : 'Reference solution'}</h4>
      <pre className="code-display">{revealed.solution}</pre><Markdown source={revealed.explanation} /></div>}
    {done ? (showNext || moreItems.length > 0) && <div className="ex-actionbar is-done">
      {/* Solved: one row. Next is the only primary action; everything else is behind "More". */}
      <div className="ex-actions">
        {showNext && <button ref={nextButtonRef} className="btn primary" onClick={onNext}>{nextLabel}</button>}
        {showNext && secondaryNext && <button className="btn secondary" onClick={secondaryNext.action}>{secondaryNext.label}</button>}
        {moreItems.length > 0 && <div className="ex-more" ref={moreRef} onKeyDown={onMoreKeyDown}
          onBlur={(event) => { if (moreOpen && !event.currentTarget.contains(event.relatedTarget as Node | null)) setMoreOpen(false); }}>
          <button ref={moreButtonRef} type="button" className="btn ghost ex-more-toggle" aria-expanded={moreOpen} aria-controls={`more-${exercise.id}`}
            onClick={() => setMoreOpen((open) => !open)}>{busy === 'submit' ? 'Checking…' : busy === 'run' ? 'Running…' : busy === 'reveal' ? 'Loading…' : <><Icon name="more" size={16} /> More</>}</button>
          {/* preventDefault on mousedown keeps focus (and so the menu) in place until the click lands, in every browser. */}
          {moreOpen && <div className="ex-more-menu" id={`more-${exercise.id}`} role="group" aria-label="More actions" onMouseDown={(event) => event.preventDefault()}>
            {moreItems.map((item) => <button key={item.id} ref={item.id === 'submit' ? submitButtonRef : undefined} type="button" className="ex-more-item" title={item.title}
              {...dim(item.off)} onClick={() => { if (item.off) return; closeMore(); item.run(); }}>{item.label}</button>)}
          </div>}
        </div>}
      </div>
    </div> : <div className="ex-actionbar">
      <div className="ex-actions">
        {isCode && <button className="btn secondary" {...dim(!!busy)} onClick={() => runRef.current()} title="Ctrl+Shift+Enter">{busy === 'run' ? 'Running…' : 'Run'}</button>}
        {exercise.type !== 'flashcard' && <button ref={submitButtonRef} className="btn primary" onClick={() => submitRef.current()} {...dim(submitDisabled)} title="Ctrl+Enter">
          {busy === 'submit' ? 'Checking…' : submitLabel}</button>}
        {showNext && <button ref={nextButtonRef} className="btn secondary" onClick={onNext}>{nextLabel}</button>}
        {hintsShown < exercise.hints.length && <button className="btn ghost" {...dim(blocked)} onClick={() => { if (!blocked) void hint(); }}
          title={hintsShown === 0 && !solved ? 'A hint keeps the XP but records the solve as assisted' : undefined}>{busy === 'hint' ? 'Loading hint…' : `Hint ${hintsShown + 1} of ${exercise.hints.length}`}</button>}
      </div>
      {/* Reveal and Reset: beside the main actions on wide screens, below the sticky row on phones. */}
      <div className="ex-actions ex-actions-minor">
        {!revealed && exercise.type !== 'flashcard' && <button className="btn ghost" {...dim(blocked)} onClick={() => { if (!blocked) void reveal(); }}
          title={wasRevealed || solved ? undefined : 'Opening the solution means this exercise earns no XP'}>{busy === 'reveal' ? 'Loading solution…' : wasRevealed || solved ? 'View solution' : 'Reveal solution (no XP)'}</button>}
        {canReset && <button className="btn ghost" {...dim(!!busy)} onClick={() => { if (!busy) resetToStarter(); }}
          title={exercise.starter ? 'Reset to the starter code' : 'Clear your answer'}>{exercise.starter ? 'Reset' : 'Clear'}</button>}
      </div>
    </div>}
    <details className="submission-history"><summary>Submission history{historyLoading ? ' · …' : ` · ${attempts} ${attempts === 1 ? 'attempt' : 'attempts'} · ${history.length} saved`}</summary>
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
