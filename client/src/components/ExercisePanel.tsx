import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import CodeMirror, { EditorView, keymap, Prec } from '@uiw/react-codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { api, type GradeResult, type MissReason, type PublicExercise, type Submission } from '../api';
import { Markdown } from '../md';
import { useStats } from '../App';
import { useTheme } from '../theme';
import { readDraft, removeDraft, saveDraft } from '../drafts';
import { formatRun } from '../run';
import { methodFor } from '../../../shared/tracks';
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

/** Optional one-tap self-diagnosis after a miss; it sharpens review reasons and the weak-skill ranking. */
function MissReasonPicker({ submissionId, initial }: { submissionId: number; initial?: MissReason }) {
  const [picked, setPicked] = useState<MissReason | undefined>(initial);
  const [error, setError] = useState('');
  const choose = async (reason: MissReason) => {
    setError('');
    try { await api.missReason(submissionId, reason); setPicked(reason); }
    catch (e) { setError(String(e)); }
  };
  return <div className="miss-reason" role="group" aria-label="Why did you miss it? (optional)">
    <span className="muted small">Why did you miss it? <span className="muted">(optional)</span></span>
    {MISS_REASONS.map((reason) => <button key={reason.id} type="button" className={`chip${picked === reason.id ? ' picked' : ''}`}
      aria-pressed={picked === reason.id} onClick={() => void choose(reason.id)}>{reason.label}</button>)}
    {error && <span className="error small" role="alert">{error}</span>}
  </div>;
}

/** Node's assert prefixes ("Expected values to be strictly equal: …") repeat the Expected/Actual rows below them. */
function failureMessage(message: string | undefined, hasValues: boolean): string | undefined {
  const text = message?.trim();
  if (!text || !hasValues) return text;
  return /^Expected values to be (?:strictly |loosely )?(?:deep-)?equal/.test(text) ? undefined : text;
}

function Feedback({ result, missReason, type }: { result: GradeResult; missReason?: MissReason; type: PublicExercise['type'] }) {
  const card = type === 'flashcard';
  return <div className={`grade-result ${result.pass ? 'pass' : 'fail'}`}>
    <strong>{card ? (result.pass ? `Recalled${result.xpAwarded ? ` — +${result.xpAwarded} XP` : ''}` : 'Marked for another look')
      : result.selfAssessed ? (result.pass ? 'Self-assessment recorded' : 'Complete the response and rubric')
      : result.pass ? `Passed${result.xpAwarded ? `! +${result.xpAwarded} XP` : ' — no additional XP'}` : 'Not yet.'}</strong>
    {result.reviewCleared && <p className="small review-cleared">🔁 Review cleared{result.reviewXp ? ` — includes +${result.reviewXp} review XP` : ''}. The next review of this skill is scheduled further out.</p>}
    {result.selfAssessed && <p className="small">{card ? 'Flashcard recall is self-rated, so it counts as assisted practice rather than verified mastery.' : 'Written work is self-assessed, not automatically verified as independent mastery.'}</p>}
    <ul>{result.results.map((r, i) => { const message = failureMessage(r.message, r.expected !== undefined || r.actual !== undefined); return <li key={i} className={r.pass ? 'pass' : 'fail'}>
      <span>{r.pass ? '✓' : '✗'} {r.name}</span>
      {message && <p className="fail-msg">{message}</p>}
      {!r.pass && <dl className="test-details">
        {([['Input / scenario', r.input], ['Expected', r.expected], ['Actual', r.actual]] as const).map(([label, value]) =>
          value !== undefined && <div key={label}><dt>{label}</dt><dd><pre>{value}</pre></dd></div>)}
      </dl>}
    </li>; })}</ul>
    {!result.pass && !result.selfAssessed && type !== 'flashcard' && result.submissionId && <MissReasonPicker key={result.submissionId} submissionId={result.submissionId} initial={missReason} />}
    {(result.stdout || result.stderr) && <details><summary>Console output</summary>
      <pre className="run-output">{result.stdout}{result.stderr && `\n[stderr]\n${result.stderr}`}</pre></details>}
    {result.pass && result.explanation && <div className="explanation">
      <h4>{result.selfAssessed ? 'Review notes' : 'Why this works'}</h4>
      <Markdown source={result.explanation} />
      {result.solution && <details><summary>{result.selfAssessed ? 'Example response' : 'Reference solution'}</summary>
        <pre className="code-display">{result.solution}</pre></details>}
    </div>}
  </div>;
}

export function ExercisePanel({ exercise, onSolved, onNext }: {
  exercise: PublicExercise; onSolved: (mastery?: string) => void; onNext?: () => void;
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
  const editAnswer = (value: string) => { edited.current = true; setAnswer(value); };
  const [criteria, setCriteria] = useState<string[]>(initialDraft?.criteria ?? []);
  const editCriteria = (update: (previous: string[]) => string[]) => { edited.current = true; setCriteria(update); };
  const [saved, setSaved] = useState(true);
  const [result, setResult] = useState<GradeResult | null>(null);
  const [runOut, setRunOut] = useState<string | null>(null);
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
        setResult(s.submissions[0].result);
        if (!initialDraft && !edited.current) setAnswer(s.submissions[0].answer);
      }
    }).catch(e => { if (!cancelled) setHistoryError(`Could not load your history: ${String(e)}`); })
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

  async function submit(rawOverride?: string) {
    setBusy('submit'); setError(''); setRunOut(null);
    try {
      let r: GradeResult;
      if (interactive) r = await api.gradeInteractive(exercise.id, interactivePayload(exercise, rawOverride ?? answer));
      else if (exercise.type === 'code') r = await api.grade(exercise.id, answer);
      else if (exercise.type === 'quiz') r = await api.gradeQuiz(exercise.id, Number(answer));
      else if (exercise.type === 'written') r = await api.gradeWritten(exercise.id, answer, criteria);
      else r = await api.gradeOutput(exercise.id, answer);
      setResult(r); setMastery(r.mastery ?? mastery);
      window.setTimeout(() => resultRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 0);
      setReload(n => n + 1);
      if (r.pass) { removeDraft(exercise.id); onSolved(r.mastery ?? undefined); refresh(); }
    } catch (e) { setError(`Submission failed. Your draft is preserved. ${String(e)}`); }
    finally { setBusy(null); }
  }
  async function runCode() {
    setBusy('run'); setError(''); setRunOut(null);
    try { setRunOut(formatRun(await api.run(answer, exercise.language ?? 'js'))); }
    catch (e) { setError(`Run failed. Your draft is preserved. ${String(e)}`); }
    finally { setBusy(null); }
  }
  async function reveal() {
    setBusy('reveal'); setError('');
    try { setRevealed(await api.reveal(exercise.id)); setWasRevealed(true); }
    catch (e) { setError(`Could not reveal the solution. Please retry. ${String(e)}`); }
    finally { setBusy(null); }
  }
  async function hint() {
    setBusy('hint'); setError('');
    try {
      const r = await api.hint(exercise.id); setHintsShown(r.hintsUsed);
      window.setTimeout(() => hintsRef.current?.lastElementChild?.scrollIntoView({ block: 'nearest' }), 0);
    }
    catch (e) { setError(`Could not save hint use. Please retry. ${String(e)}`); }
    finally { setBusy(null); }
  }
  const rate = (rating: string) => { const raw = JSON.stringify(rating); editAnswer(raw); void submit(raw); };
  const resetToStarter = () => {
    if (!window.confirm('Discard your draft and reset this exercise?')) return;
    editAnswer(interactive ? '' : exercise.starter ?? '');
    editCriteria(() => []);
  };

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
      <CodeMirror value={answer} onChange={editAnswer} theme={theme} minHeight={compactEditor ? '170px' : '220px'}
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
      <textarea id={`output-${exercise.id}`} className="output-input" rows={4} value={answer} onChange={e => editAnswer(e.target.value)} onKeyDown={submitOnModEnter} spellCheck={false} />
      {answer.trim() === '' && <p className="muted small">Enter your predicted output to enable Submit.</p>}
    </>}
    {interactive && <InteractiveInput exercise={exercise} value={answer} onChange={editAnswer} disabled={!!busy} onRate={rate} />}
    {exercise.type === 'parsons' && answer !== '' && !interactiveComplete(exercise, answer) && <p className="muted small">Place exactly {exercise.lineCount} lines to enable Submit.</p>}
    {exercise.type === 'written' && <>
      <label className="editor-label" htmlFor={`written-${exercise.id}`}>Your findings, evidence, and proposed changes</label>
      <textarea id={`written-${exercise.id}`} className="output-input" rows={12} value={answer} onChange={e => editAnswer(e.target.value)} onKeyDown={submitOnModEnter} />
      <p className="muted small">At least 80 characters of your own reasoning · {Math.min(answer.trim().length, 80)}/80</p>
      <fieldset className="review-rubric"><legend>Self-assessment rubric</legend>
        <p className="muted small">Check each item only when your response addresses it. Completion is recorded as assisted/self-assessed.</p>
        {exercise.rubric?.map(item => <label key={item.id}><input type="checkbox" checked={criteria.includes(item.id)}
          onChange={e => editCriteria(previous => e.target.checked ? [...previous, item.id] : previous.filter(id => id !== item.id))} />{item.label}</label>)}
      </fieldset>
    </>}
    <p className={`small ${saved ? 'muted' : 'error'}`} role="status">{saved ? 'Draft saved in this browser. Submitted answers are saved in your learning history.' : 'Browser storage is unavailable. Keep a copy of your draft before leaving.'}</p>
    {(hintsShown > 0 || wasRevealed) && !solved && <p className="muted small">Assistance recorded. You can still complete this exercise; an independent review uses a different exercise.</p>}
    {historyError && <p className="error" role="alert">{historyError} <button className="btn secondary" onClick={() => setReload(n => n + 1)}>Retry history</button></p>}
    {error && <p className="error" role="alert">{error}</p>}
    <div className="ex-actions">
      {exercise.type === 'code' && <button className="btn secondary" disabled={!!busy} onClick={runCode}>{busy === 'run' ? 'Running…' : 'Run'}</button>}
      {exercise.type !== 'flashcard' && <button className="btn primary" onClick={() => void submit()} disabled={submitDisabled} title="Ctrl+Enter">
        {busy === 'submit' ? 'Saving…' : exercise.type === 'written' ? 'Submit self-assessment' : exercise.type === 'steps' ? 'Check my predictions' : 'Submit'}</button>}
      {hintsShown < exercise.hints.length && <button className="btn ghost" disabled={blocked} onClick={hint}>Hint ({exercise.hints.length - hintsShown} left)</button>}
      {!revealed && exercise.type !== 'flashcard' && <button className="btn ghost" disabled={blocked} onClick={reveal}>{busy === 'reveal' ? 'Loading solution…' : wasRevealed || solved ? 'View solution' : 'Reveal solution (assisted)'}</button>}
      {exercise.type !== 'quiz' && exercise.type !== 'flashcard' && answer !== (interactive ? '' : exercise.starter ?? '') && <button className="btn ghost" disabled={!!busy} onClick={resetToStarter}>{exercise.starter ? 'Reset to starter' : 'Clear answer'}</button>}
      {solved && onNext && <button className="btn primary" onClick={onNext}>Next exercise →</button>}
    </div>
    <div ref={hintsRef} aria-live="polite">
      {exercise.hints.slice(0, hintsShown).map((h, i) => <div key={i} className="hint"><Markdown source={h} /></div>)}
    </div>
    {runOut !== null && <pre className="run-output" role="status"><code>{runOut}</code></pre>}
    <div ref={resultRef} aria-live="polite">{result && <><p className="small muted">Feedback for a submitted answer</p><Feedback type={exercise.type} result={result} missReason={history.find((entry) => entry.id === result.submissionId)?.missReason} /></>}</div>
    {revealed && <div className="grade-result"><h4>{exercise.type === 'written' ? 'Example response' : 'Reference solution'}</h4>
      <pre className="code-display">{revealed.solution}</pre><Markdown source={revealed.explanation} /></div>}
    <details className="submission-history"><summary>Submission history{historyLoading ? ' · …' : ` · ${attempts} attempts · ${history.length} saved`}</summary>
      {historyLoading ? <p role="status">Loading submissions…</p> : history.length === 0 ? <p className="muted">Your submitted answers and feedback will appear here. Older attempts may predate history tracking.</p> :
        <ol>{history.map((entry, index) => <li key={entry.id}><details>
          <summary>{new Date(entry.submittedAt).toLocaleString()} · {entry.pass ? 'Completed' : 'Needs work'} · {entry.assisted ? 'Assisted' : 'Unassisted attempt'}{index === 0 ? ' · latest' : ''}</summary>
          <pre className="code-display">{exercise.type === 'quiz' ? exercise.options?.[Number(entry.answer)] ?? entry.answer : interactive ? formatInteractiveAnswer(exercise, entry.answer) : entry.answer}</pre>
          {/* Rubric selections are not stored with submissions, so restoring an answer clears them. */}
          <button className="btn secondary" disabled={!!busy} onClick={() => { editAnswer(entry.answer); editCriteria(() => []); setResult(entry.result); }}>Restore this answer</button>
          <Feedback type={exercise.type} result={entry.result} />
        </details></li>)}</ol>}
    </details>
  </div>;
}
