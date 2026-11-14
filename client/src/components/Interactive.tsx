import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { marked } from 'marked';
import type { PublicExercise } from '../api';
import { Markdown } from '../md';
import './interactive.css';
import { DiagramEditor, diagramComplete, diagramPayload, formatDiagramAnswer } from './DiagramEditor'; // m-mock

/** Teaching-method formats graded by /api/grade-interactive. Answers are kept as JSON strings in drafts and history. */
export const INTERACTIVE = new Set(['parsons', 'fill', 'spot', 'match', 'flashcard', 'steps', 'trace', 'estimate', 'review', 'branch', 'diagram']);
export const isInteractive = (ex: PublicExercise) => INTERACTIVE.has(ex.type);
const BLANK = '___';

export function parseAnswer<T>(raw: string, fallback: T): T {
  try {
    const value = JSON.parse(raw);
    return value === null || value === undefined ? fallback : value as T;
  } catch { return fallback; }
}

const fillValues = (ex: PublicExercise, raw: string) => {
  const parsed = parseAnswer<unknown>(raw, []);
  const list = Array.isArray(parsed) ? parsed.map((v) => (typeof v === 'string' ? v : '')) : [];
  return Array.from({ length: ex.blankCount ?? 0 }, (_, i) => list[i] ?? '');
};
const matchValues = (ex: PublicExercise, raw: string) => {
  const parsed = parseAnswer<unknown>(raw, []);
  const list = Array.isArray(parsed) ? parsed.map((v) => (typeof v === 'string' ? v : '')) : [];
  return (ex.left ?? []).map((_, i) => list[i] ?? '');
};
const stepValues = (ex: PublicExercise, raw: string) => {
  const parsed = parseAnswer<unknown>(raw, []);
  const list = Array.isArray(parsed) ? parsed : [];
  return (ex.steps ?? []).map((_, i) => (Number.isInteger(list[i]) ? list[i] as number : null));
};
const stringList = (raw: string) => { const v = parseAnswer<unknown>(raw, []); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []; };
const numberList = (raw: string) => { const v = parseAnswer<unknown>(raw, []); return Array.isArray(v) ? v.filter((x): x is number => Number.isInteger(x)) : []; };

// ---- f-formats: answer shapes of trace, estimate, review and branch ----
/** trace: one string per variable per checkpoint. */
const traceValues = (ex: PublicExercise, raw: string): string[][] => {
  const parsed = parseAnswer<unknown>(raw, []);
  const list: unknown[] = Array.isArray(parsed) ? parsed : [];
  return (ex.checkpoints ?? []).map((cp, i) => cp.vars.map((_, j) => { const row = list[i]; const v: unknown = Array.isArray(row) ? row[j] : ''; return typeof v === 'string' ? v : ''; }));
};
interface EstimateAnswer { value: string; assumptions: string }
const estimateAnswer = (raw: string): EstimateAnswer => {
  const p = parseAnswer<unknown>(raw, null);
  if (!p || typeof p !== 'object' || Array.isArray(p)) return { value: '', assumptions: '' };
  const o = p as Record<string, unknown>;
  return { value: typeof o.value === 'string' ? o.value : typeof o.value === 'number' ? String(o.value) : '', assumptions: typeof o.assumptions === 'string' ? o.assumptions : '' };
};
interface ReviewFlag { line: number; category: string }
const reviewFlags = (raw: string): ReviewFlag[] => {
  const p = parseAnswer<unknown>(raw, []);
  const list = Array.isArray(p) ? p.filter((f): f is ReviewFlag => !!f && typeof f === 'object' && Number.isInteger((f as ReviewFlag).line) && typeof (f as ReviewFlag).category === 'string') : [];
  return [...new Map(list.map((f) => [f.line, f])).values()].sort((a, b) => a.line - b.line);
};
/** Replays a debugging-session path: the step reached, the picks at each step, and how many moves were detours. */
function replayBranch(ex: PublicExercise, path: string[]) {
  const steps = ex.branchSteps ?? [];
  const picks: string[][] = steps.map(() => []);
  let at = 0;
  let used = 0;
  for (const id of path) {
    if (at >= steps.length) break;
    const option = steps[at].options.find((o) => o.id === id);
    if (!option || picks[at].includes(id)) break;
    picks[at].push(id);
    used++;
    if (option.advances) at++;
  }
  return { at, picks, used, done: steps.length > 0 && at >= steps.length, detours: used - at };
}
const SUFFIX: Record<string, number> = { k: 1e3, m: 1e6, mn: 1e6, mm: 1e6, b: 1e9, bn: 1e9, g: 1e9, t: 1e12, tn: 1e12 };
/** Same reading as parseEstimate in server/interactive-core.mjs: 1200, 1.2k, 3e5, 4 × 10^6, 2,500,000, ~40M. */
export function parseEstimate(raw: string): number {
  const s = raw.trim().replace(/^[~≈≃]\s*/, '').replace(/[,_\s]/g, '');
  if (!s) return NaN;
  const pow = /^([-+]?(?:\d+\.?\d*|\.\d+))(?:[x×*]10\^([-+]?\d+)|e([-+]?\d+))?$/i.exec(s);
  if (pow) return Number(pow[1]) * 10 ** Number(pow[2] ?? pow[3] ?? 0);
  const bare = /^10\^([-+]?\d+)$/.exec(s);
  if (bare) return 10 ** Number(bare[1]);
  const m = /^([-+]?(?:\d+\.?\d*|\.\d+))([a-z]{1,2})$/i.exec(s);
  return m && SUFFIX[m[2].toLowerCase()] !== undefined ? Number(m[1]) * SUFFIX[m[2].toLowerCase()] : NaN;
}
const formatNumber = (n: number) => (Math.abs(n) >= 1e15 || (n !== 0 && Math.abs(n) < 1e-3) ? n.toExponential(2) : n.toLocaleString('en-US', { maximumSignificantDigits: 4 }));
const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;
const checkpointWhere = (cp: { line: number | null; visit: number }) => (cp.line === null ? 'When the program has finished' : `Just before line ${cp.line} runs${cp.visit > 1 ? ` (the ${ordinal(cp.visit)} time)` : ''}`);
const inlineMd = (md: string) => ({ __html: marked.parseInline(md) as string });

/** The JSON value submitted to the grader. */
export function interactivePayload(ex: PublicExercise, raw: string): unknown {
  switch (ex.type) {
    case 'parsons': return stringList(raw);
    case 'fill': return fillValues(ex, raw);
    case 'spot': return numberList(raw).sort((a, b) => a - b);
    case 'match': return matchValues(ex, raw);
    case 'steps': return stepValues(ex, raw);
    case 'trace': return traceValues(ex, raw);
    case 'estimate': return estimateAnswer(raw);
    case 'review': return reviewFlags(raw);
    case 'branch': return stringList(raw).slice(0, replayBranch(ex, stringList(raw)).used);
    case 'diagram': return diagramPayload(ex, raw);
    default: return parseAnswer<string>(raw, '');
  }
}

export function interactiveComplete(ex: PublicExercise, raw: string): boolean {
  switch (ex.type) {
    case 'parsons': return stringList(raw).length === ex.lineCount;
    case 'fill': return fillValues(ex, raw).every((v) => v.trim() !== '');
    case 'spot': return numberList(raw).length > 0;
    case 'match': return matchValues(ex, raw).every(Boolean);
    case 'steps': return (ex.steps ?? []).every((s, i) => !s.options || stepValues(ex, raw)[i] !== null);
    case 'trace': return traceValues(ex, raw).every((row) => row.every((v) => v.trim() !== ''));
    case 'estimate': return Number.isFinite(parseEstimate(estimateAnswer(raw).value));
    case 'review': return reviewFlags(raw).length > 0;
    case 'branch': return replayBranch(ex, stringList(raw)).done;
    case 'diagram': return diagramComplete(ex, raw);
    default: return false;
  }
}

const RATING_LABELS: Record<string, string> = { again: 'Again — I did not recall it', good: 'Got it', easy: 'Easy' };

/** Readable form of a stored answer for submission history. */
export function formatInteractiveAnswer(ex: PublicExercise, raw: string): string {
  switch (ex.type) {
    case 'parsons': return stringList(raw).join('\n') || '(no lines placed)';
    case 'fill': return fillValues(ex, raw).map((v, i) => `Blank ${i + 1}: ${v}`).join('\n');
    case 'spot': { const lines = (ex.code ?? '').split('\n'); return numberList(raw).map((n) => `Line ${n}: ${lines[n - 1]?.trim() ?? ''}`).join('\n'); }
    case 'match': return (ex.left ?? []).map((l, i) => `${l}  →  ${matchValues(ex, raw)[i] || '(none)'}`).join('\n');
    case 'flashcard': return RATING_LABELS[parseAnswer<string>(raw, '')] ?? raw;
    case 'steps': return (ex.steps ?? []).map((s, i) => s.options ? `Checkpoint ${i + 1}: ${s.options[stepValues(ex, raw)[i] ?? -1] ?? '(no answer)'}` : null).filter(Boolean).join('\n');
    case 'trace': { const values = traceValues(ex, raw); return (ex.checkpoints ?? []).map((cp, i) => `Checkpoint ${i + 1}: ${cp.vars.map((name, j) => `${name} = ${values[i][j] || '(empty)'}`).join(', ')}`).join('\n'); }
    case 'estimate': { const a = estimateAnswer(raw); return `${a.value || '(no number)'} ${ex.unit ?? ''}`.trim() + (a.assumptions.trim() ? `\nAssumptions: ${a.assumptions.trim()}` : ''); }
    case 'review': {
      const lines = (ex.code ?? '').split('\n');
      const label = (id: string) => ex.categories?.find((c) => c.id === id)?.label ?? id;
      return reviewFlags(raw).map((f) => `Line ${f.line} [${label(f.category)}]: ${lines[f.line - 1]?.trim() ?? ''}`).join('\n') || '(no lines flagged)';
    }
    case 'branch': {
      const { picks } = replayBranch(ex, stringList(raw));
      return (ex.branchSteps ?? []).map((s, i) => picks[i].length ? `Step ${i + 1}: ${picks[i].map((id) => { const o = s.options.find((x) => x.id === id); return `${o?.text ?? id}${o?.advances ? '' : ' (detour)'}`; }).join(' → ')}` : null).filter(Boolean).join('\n') || '(no moves yet)';
    }
    case 'diagram': return formatDiagramAnswer(ex, raw);
    default: return raw;
  }
}

/** Per-check rows of the latest grade response; null before a submission and after any edit. */
export type InteractiveResults = ReadonlyArray<{ name: string; pass: boolean }> | null;

interface InputProps {
  exercise: PublicExercise; value: string; onChange: (raw: string) => void; disabled: boolean;
  /** Latest grade response's `results`, used to mark wrong fields inline. */
  lastResult?: InteractiveResults;
}

/** Names of the checks that failed in the latest result. */
const failedNames = (results: InteractiveResults | undefined) => new Set((results ?? []).filter((r) => !r.pass).map((r) => r.name));
/** Step indexes whose checkpoint failed ("Checkpoint 3: …" is step index 2). */
const failedCheckpoints = (results: InteractiveResults | undefined) => (results ?? []).flatMap((r) => {
  const m = r.pass ? null : /^Checkpoint (\d+):/.exec(r.name);
  return m ? [Number(m[1]) - 1] : [];
});

export function InteractiveInput(props: InputProps & { onRate: (rating: string) => void }) {
  switch (props.exercise.type) {
    case 'parsons': return <Parsons {...props} />;
    case 'fill': return <Fill {...props} />;
    case 'spot': return <Spot {...props} />;
    case 'match': return <Match {...props} />;
    case 'flashcard': return <Flashcard key={props.exercise.id} {...props} />;
    case 'steps': return <Steps key={props.exercise.id} {...props} />;
    case 'trace': return <TraceState {...props} />;
    case 'estimate': return <Estimate {...props} />;
    case 'review': return <Review key={props.exercise.id} {...props} />;
    case 'branch': return <Branch {...props} />;
    case 'diagram': return <DiagramEditor key={props.exercise.id} exercise={props.exercise} value={props.value} onChange={props.onChange} disabled={props.disabled} />;
    default: return null;
  }
}

function Parsons({ exercise, value, onChange, disabled }: InputProps) {
  const placed = stringList(value);
  const pieces = exercise.pieces ?? [];
  // The pool is every piece not yet placed (pieces may repeat, e.g. closing braces, so count them).
  const remaining = [...placed];
  const pool = pieces.map((piece, index) => ({ piece, index })).filter(({ piece }) => {
    const at = remaining.indexOf(piece);
    if (at < 0) return true;
    remaining.splice(at, 1);
    return false;
  });
  // Rows keep a stable key (the line plus which repeat of it this is) so moving a line does not remount every row.
  const repeats = new Map<string, number>();
  const keys = placed.map((line) => { const n = repeats.get(line) ?? 0; repeats.set(line, n + 1); return `${n}:${line}`; });
  // Every edit re-renders the lists, so after it put focus on the control the learner most likely wants next.
  const root = useRef<HTMLDivElement>(null);
  const focusAfter = useRef<string[] | null>(null);
  useEffect(() => {
    const targets = focusAfter.current;
    focusAfter.current = null;
    for (const selector of targets ?? []) {
      const el = root.current?.querySelector<HTMLButtonElement>(selector);
      if (el && !el.disabled) { el.focus(); return; }
    }
  }, [value]);
  const set = (next: string[], focus: string[]) => { focusAfter.current = focus; onChange(JSON.stringify(next)); };
  const row = (i: number, control: string) => `[data-row="${i}"][data-control="${control}"]`;
  const add = (piece: string, at: number) => set([...placed, piece], [`[data-pool="${at}"]`, `[data-pool="${at - 1}"]`, row(placed.length, 'up'), row(placed.length, 'remove')]);
  const move = (from: number, to: number) => {
    const next = [...placed]; const [line] = next.splice(from, 1); next.splice(to, 0, line);
    const [same, other] = to < from ? ['up', 'down'] : ['down', 'up'];
    set(next, [row(to, same), row(to, other)]);
  };
  const remove = (i: number) => set(placed.filter((_, j) => j !== i), [row(i, 'remove'), row(i - 1, 'remove'), '[data-pool="0"]']);
  return <div className="parsons-wrap" ref={root}><div className="parsons">
    <div className="parsons-col">
      <p className="field-label" id={`pool-${exercise.id}`}>Available lines <span className="muted small">— select a line to add it</span></p>
      <ul className="parsons-list" aria-labelledby={`pool-${exercise.id}`}>
        {pool.map(({ piece, index }, at) => <li key={index}>
          <button type="button" className="parsons-line" data-pool={at} disabled={disabled} onClick={() => add(piece, at)} aria-label={`Add line: ${piece.trim()}`}>
            <code>{piece}</code></button></li>)}
        {!pool.length && <li className="muted small">All lines used.</li>}
      </ul>
    </div>
    <div className="parsons-col">
      <p className="field-label" id={`program-${exercise.id}`}>Your program <span className="muted small">— {placed.length}/{exercise.lineCount} lines</span></p>
      <ol className="parsons-list program" aria-labelledby={`program-${exercise.id}`}>
        {placed.map((line, i) => <li key={keys[i]} className="parsons-placed">
          <span className="line-no" aria-hidden="true">{i + 1}</span>
          <code className="parsons-code">{line}</code>
          <span className="parsons-controls">
            <button type="button" className="icon-btn" data-row={i} data-control="up" disabled={disabled || i === 0} onClick={() => move(i, i - 1)} aria-label={`Move line ${i + 1} up`}>↑</button>
            <button type="button" className="icon-btn" data-row={i} data-control="down" disabled={disabled || i === placed.length - 1} onClick={() => move(i, i + 1)} aria-label={`Move line ${i + 1} down`}>↓</button>
            <button type="button" className="icon-btn" data-row={i} data-control="remove" disabled={disabled} onClick={() => remove(i)} aria-label={`Remove line ${i + 1}`}>✕</button>
          </span>
        </li>)}
        {!placed.length && <li className="muted small parsons-empty">Select lines under Available lines to build the program in order.</li>}
      </ol>
      {pieces.length > (exercise.lineCount ?? 0) && <p className="muted small">Some available lines are distractors and do not belong in the program.</p>}
    </div>
  </div></div>;
}

function Fill({ exercise, value, onChange, disabled, lastResult }: InputProps) {
  const values = fillValues(exercise, value);
  const parts = (exercise.template ?? '').split(BLANK);
  const failed = failedNames(lastResult);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const set = (i: number, text: string) => onChange(JSON.stringify(values.map((v, j) => (j === i ? text : v))));
  const last = parts.length - 2;
  // Enter moves to the next blank, like a form's "next" key on phones.
  const onKeyDown = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    inputs.current[i + 1]?.focus();
  };
  const body = parts.map((part, i) => <span key={i}>{part}{i < parts.length - 1 &&
    <input ref={(el) => { inputs.current[i] = el; }} className="blank-input" value={values[i]} disabled={disabled} aria-label={`Blank ${i + 1}`} spellCheck={false} autoComplete="off"
      aria-invalid={failed.has(`Blank ${i + 1}`) || undefined} enterKeyHint={i < last ? 'next' : 'done'} onKeyDown={(e) => onKeyDown(i, e)}
      style={{ width: `${Math.max(4, values[i].length + 2)}ch` }} onChange={(e) => set(i, e.target.value)} />}</span>);
  return exercise.mode === 'text' ? <p className="fill-text">{body}</p> : <pre className="code-display fill-code"><code>{body}</code></pre>;
}

function Spot({ exercise, value, onChange, disabled }: InputProps) {
  const picked = new Set(numberList(value));
  const toggle = (n: number) => { const next = new Set(picked); if (next.has(n)) next.delete(n); else next.add(n); onChange(JSON.stringify([...next].sort((a, b) => a - b))); };
  const lines = (exercise.code ?? '').split('\n');
  return <div>
    <p className="muted small">{exercise.bugCount === 1 ? 'Select the one line that causes the bug.' : `Select the ${exercise.bugCount} lines that cause the bug.`} Select a line again to deselect it.</p>
    <div className="spot-code" role="group" aria-label="Code lines">
      {lines.map((line, i) => <button key={i} type="button" className={`spot-line${picked.has(i + 1) ? ' picked' : ''}`} disabled={disabled || !line.trim()}
        aria-pressed={picked.has(i + 1)} aria-label={`Line ${i + 1}: ${line.trim() || 'blank'}`} onClick={() => toggle(i + 1)}>
        <span className="line-no" aria-hidden="true">{i + 1}</span><code>{line || ' '}</code>
      </button>)}
    </div>
  </div>;
}

function Match({ exercise, value, onChange, disabled, lastResult }: InputProps) {
  const values = matchValues(exercise, value);
  const left = exercise.left ?? [];
  const set = (i: number, choice: string) => onChange(JSON.stringify(values.map((v, j) => (j === i ? choice : v))));
  // One check per pair, in pair order (names are the left side, possibly with markdown stripped), so match by position.
  const byPosition = !!lastResult && lastResult.length === left.length;
  const wrong = (i: number) => !!lastResult && (byPosition ? !lastResult[i].pass : lastResult.some((r) => !r.pass && r.name === left[i]));
  return <div className="match-grid">
    {left.map((item, i) => <div key={item} className="match-row">
      <label className="match-left" htmlFor={`match-${exercise.id}-${i}`}><Markdown source={item} /></label>
      <select id={`match-${exercise.id}-${i}`} className="text-input" value={values[i]} disabled={disabled} aria-invalid={wrong(i) || undefined} onChange={(e) => set(i, e.target.value)}>
        <option value="">Choose…</option>
        {(exercise.right ?? []).map((right) => <option key={right} value={right}>{right}{values.includes(right) && values[i] !== right ? ' (used)' : ''}</option>)}
      </select>
      {/* Phones clip long choices inside the closed select, so echo the full choice beneath it there. */}
      {values[i] && <span className="match-chosen muted small" aria-hidden="true">{values[i]}</span>}
    </div>)}
  </div>;
}

const RATINGS = [['again', 'Again'], ['good', 'Got it'], ['easy', 'Easy']] as const;

function Flashcard({ exercise, disabled, onRate }: InputProps & { onRate: (rating: string) => void }) {
  const [flipped, setFlipped] = useState(false);
  // The rating given on this visit. Once set, the row shows it and ignores further taps until "Change rating".
  const [rated, setRated] = useState<string | null>(null);
  const back = useRef<HTMLDivElement>(null);
  const buttons = useRef<Record<string, HTMLButtonElement | null>>({});
  // "Show answer" unmounts itself, so hand focus to the revealed answer instead of letting it fall to the page.
  useEffect(() => { if (flipped) back.current?.focus(); }, [flipped]);
  const rate = (rating: string) => { if (rated) return; setRated(rating); onRate(rating); };
  const change = () => { const previous = rated; setRated(null); if (previous) buttons.current[previous]?.focus(); };
  return <div className="flashcard">
    {!flipped ? <button type="button" className="btn secondary flip-btn" onClick={() => setFlipped(true)}>Show answer</button> : <>
      <div className="flashcard-back" ref={back} tabIndex={-1} aria-live="polite"><p className="eyebrow">Answer</p><Markdown source={exercise.back ?? ''} /></div>
      <div className="rating-row" role="group" aria-label="How well did you recall it?">
        <span className="muted small">{rated ? 'You rated this card.' : 'How well did you recall it?'}</span>
        {RATINGS.map(([rating, label]) => {
          const chosen = rated === rating;
          // The chosen button stays focusable (aria-disabled) so focus is not lost when the row locks.
          return <button key={rating} type="button" ref={(el) => { buttons.current[rating] = el; }}
            className={`btn ${chosen || (!rated && rating === 'good') ? 'primary' : 'secondary'}${chosen ? ' rated' : ''}`}
            aria-pressed={chosen} aria-disabled={chosen || undefined} disabled={!chosen && (disabled || !!rated)} onClick={() => rate(rating)}>
            {chosen ? `✓ ${label}` : label}</button>;
        })}
        {rated && <button type="button" className="btn ghost rating-change" disabled={disabled} onClick={change}>Change rating</button>}
      </div>
    </>}
    {!flipped && <p className="muted small">Say or write your answer first. Retrieval works best when you commit before you look.</p>}
  </div>;
}

/** Restored progress: every step through the first unanswered checkpoint is visible (all of them once every checkpoint is answered). */
const visibleSteps = (ex: PublicExercise, raw: string) => {
  const steps = ex.steps ?? [];
  const answers = stepValues(ex, raw);
  const firstOpen = steps.findIndex((s, i) => s.options && answers[i] === null);
  return firstOpen < 0 ? steps.length : firstOpen + 1;
};

function Steps({ exercise, value, onChange, disabled, lastResult }: InputProps) {
  const steps = exercise.steps ?? [];
  const answers = stepValues(exercise, value);
  const [shown, setShown] = useState(() => visibleSteps(exercise, value));
  // Re-derive the visible steps when the value changes from outside (restored submission, "Clear answer",
  // "Restore this answer"), but not for the learner's own picks, which never reveal steps by themselves.
  const [ownValue, setOwnValue] = useState<string | null>(null);
  const [seenValue, setSeenValue] = useState(value);
  // Checkpoints the latest check marked wrong stay unlocked (even after the edit that clears lastResult) until the next check.
  const failedNow = failedCheckpoints(lastResult);
  const resultKey = lastResult ? failedNow.join(',') : null;
  const [seenResultKey, setSeenResultKey] = useState(resultKey);
  const [retry, setRetry] = useState<number[]>(failedNow);
  if (value !== seenValue) {
    setSeenValue(value);
    if (value !== ownValue) {
      setShown(visibleSteps(exercise, value));
      if (!answers.some((a) => a !== null)) setRetry([]);
    }
    // An own pick matches exactly once: "Restore this answer" to the same value must re-derive next time.
    setOwnValue(null);
  }
  if (resultKey !== seenResultKey) {
    setSeenResultKey(resultKey);
    if (resultKey !== null) setRetry(failedNow);
  }
  const answer = (i: number, choice: number) => {
    const next = JSON.stringify(answers.map((v, j) => (j === i ? choice : v)));
    setOwnValue(next); onChange(next);
  };
  const allShown = shown >= steps.length;
  return <ol className="worked-steps">
    {steps.slice(0, shown).map((step, i) => {
      // Earlier predictions lock once the next step is revealed, except ones the last check marked wrong.
      const locked = i < shown - 1 && !retry.includes(i);
      const wrong = failedNow.includes(i);
      return <li key={i} className="worked-step">
        <p className="eyebrow">Step {i + 1} of {steps.length}</p>
        <Markdown source={step.text} />
        {step.options && <fieldset className={`quiz-options checkpoint${wrong ? ' wrong' : ''}`}><legend><Markdown source={step.question ?? ''} /></legend>
          {step.options.map((opt, j) => <label key={j} className={`quiz-opt ${answers[i] === j ? 'picked' : ''}`}>
            <input type="radio" name={`${exercise.id}-step-${i}`} checked={answers[i] === j} disabled={disabled || locked} onChange={() => answer(i, j)} />
            <Markdown source={opt} />
          </label>)}
          {wrong && <p className="checkpoint-retry small">✗ Not this one. Re-read the step and change your prediction.</p>}
        </fieldset>}
        {i === shown - 1 && i < steps.length - 1 && <button type="button" className="btn secondary" disabled={!!step.options && answers[i] === null}
          onClick={() => setShown((n) => n + 1)}>{step.options ? 'Lock in and see the next step →' : 'Next step →'}</button>}
      </li>;
    })}
    <li className="muted small worked-done">{!allShown ? `Work through all ${steps.length} steps to check your predictions.`
      : failedNow.length ? 'Change the predictions marked ✗, then check them again.'
      : 'You have seen every step. Check your predictions to grade the checkpoints.'}</li>
  </ol>;
}

// ---- f-formats (wave 15): trace the state, estimate, diff review, debugging session ----

/** Trace the state: the code with numbered checkpoint badges, and one input per variable per checkpoint. */
function TraceState({ exercise, value, onChange, disabled, lastResult }: InputProps) {
  const checkpoints = exercise.checkpoints ?? [];
  const values = traceValues(exercise, value);
  const failed = failedNames(lastResult);
  const lines = (exercise.code ?? '').split('\n');
  const badges = new Map<number, number[]>();
  checkpoints.forEach((cp, i) => { if (cp.line !== null) badges.set(cp.line, [...(badges.get(cp.line) ?? []), i + 1]); });
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const set = (i: number, j: number, text: string) => onChange(JSON.stringify(values.map((row, a) => row.map((v, b) => (a === i && b === j ? text : v)))));
  const total = checkpoints.reduce((n, cp) => n + cp.vars.length, 0);
  let flat = 0;
  const onKeyDown = (k: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    inputs.current[k + 1]?.focus();
  };
  return <div className="trace-ex">
    <pre className="code-display trace-code" tabIndex={0} aria-label="Code to trace"><code>{lines.map((line, n) => {
      const marks = badges.get(n + 1);
      return <span key={n} className={`trace-line${marks ? ' marked' : ''}`}>
        <span className="line-no" aria-hidden="true">{n + 1}</span>
        <span className="trace-gutter">{marks?.map((k) => <span key={k} className="trace-badge" title={`Checkpoint ${k}`}>{k}</span>)}</span>
        {line || ' '}{'\n'}</span>;
    })}</code></pre>
    <p className="muted small">Type each value as a JavaScript literal: <code>3</code>, <code>"done"</code>, <code>[1, 2]</code>, <code>{'{ id: 1 }'}</code>. Quotes and spacing do not matter.</p>
    <ol className="trace-checkpoints">
      {checkpoints.map((cp, i) => <li key={i}>
        <fieldset className="trace-cp">
          <legend><span className="trace-badge" aria-hidden="true">{i + 1}</span> Checkpoint {i + 1}: {checkpointWhere(cp).toLowerCase()}</legend>
          {cp.vars.map((name, j) => {
            const k = flat++;
            const id = `${exercise.id}-cp${i}-${j}`;
            return <div className="trace-var" key={name}>
              <label htmlFor={id}><code>{name}</code> =</label>
              <input id={id} ref={(el) => { inputs.current[k] = el; }} className="text-input trace-input" value={values[i]?.[j] ?? ''} disabled={disabled}
                spellCheck={false} autoComplete="off" autoCapitalize="off" enterKeyHint={k < total - 1 ? 'next' : 'done'}
                aria-invalid={failed.has(`Checkpoint ${i + 1} · ${name}`) || undefined} onKeyDown={(e) => onKeyDown(k, e)} onChange={(e) => set(i, j, e.target.value)} />
            </div>;
          })}
        </fieldset>
      </li>)}
    </ol>
  </div>;
}

/** Estimate: one number (k/M/e-notation allowed, echoed back as read) and optional assumptions. */
function Estimate({ exercise, value, onChange, disabled, lastResult }: InputProps) {
  const answer = estimateAnswer(value);
  const parsed = parseEstimate(answer.value);
  const set = (patch: Partial<EstimateAnswer>) => onChange(JSON.stringify({ ...answer, ...patch }));
  const id = `${exercise.id}-estimate`;
  const wrong = !!lastResult?.some((r) => !r.pass);
  return <div className="estimate">
    <label className="field-label" htmlFor={id}>Your estimate</label>
    <div className="estimate-row">
      <input id={id} className="text-input estimate-input" inputMode="decimal" autoComplete="off" spellCheck={false} value={answer.value} disabled={disabled}
        aria-describedby={`${id}-read`} aria-invalid={wrong || undefined} placeholder="e.g. 1.2k" onChange={(e) => set({ value: e.target.value })} />
      {exercise.unit && <span className="estimate-unit">{exercise.unit}</span>}
    </div>
    <p id={`${id}-read`} className="muted small">
      {!answer.value.trim() ? 'Write 1200, 1.2k, 3e5 or 4M.' : Number.isFinite(parsed) ? `Reads as ${formatNumber(parsed)}${exercise.unit ? ` ${exercise.unit}` : ''}.` : 'Not a number yet. Try 1200, 1.2k, 3e5 or 4M.'}
      {exercise.toleranceLabel && ` Counts as right ${exercise.toleranceLabel}.`}
    </p>
    {exercise.assumptions !== false && <>
      <label className="field-label" htmlFor={`${id}-notes`}>Your assumptions <span className="muted small">(optional, not graded)</span></label>
      <textarea id={`${id}-notes`} className="text-input estimate-notes" rows={3} maxLength={600} disabled={disabled} value={answer.assumptions}
        placeholder="Users, actions per user, bytes per row, peak factor…" onChange={(e) => set({ assumptions: e.target.value })} />
      <p className="muted small">Write the chain first; compare it with the reference after you check.</p>
    </>}
  </div>;
}

/** Diff review: select a line to flag it, then pick a category for it. */
function Review({ exercise, value, onChange, disabled }: InputProps) {
  const flags = reviewFlags(value);
  const byLine = new Map(flags.map((f) => [f.line, f.category]));
  const categories = exercise.categories ?? [];
  const label = (id: string) => categories.find((c) => c.id === id)?.label ?? id;
  const [open, setOpen] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const lines = (exercise.code ?? '').split('\n');
  const diff = !!exercise.diff;
  useEffect(() => {
    if (open === null) return;
    root.current?.querySelector<HTMLButtonElement>(`[data-picker="${open}"] button[aria-pressed="true"], [data-picker="${open}"] button`)?.focus();
  }, [open]);
  const focusLine = (n: number) => requestAnimationFrame(() => root.current?.querySelector<HTMLButtonElement>(`[data-line="${n}"]`)?.focus());
  const setFlag = (line: number, category: string | null) => {
    const next = flags.filter((f) => f.line !== line);
    if (category) next.push({ line, category });
    next.sort((a, b) => a.line - b.line);
    onChange(JSON.stringify(next));
    setOpen(null);
    focusLine(line);
  };
  const close = (n: number) => { setOpen(null); focusLine(n); };
  const maxFalse = exercise.maxFalse ?? 1;
  return <div className="review-ex" ref={root}>
    <p className="muted small">{exercise.issueCount ? `This change has ${exercise.issueCount} planted issues. ` : ''}Select a line to flag it, then choose a category. Up to {maxFalse} extra flag{maxFalse === 1 ? '' : 's'} on correct lines {maxFalse === 1 ? 'is' : 'are'} allowed.</p>
    <div className={`review-code${diff ? ' is-diff' : ''}`} role="group" aria-label={diff ? 'Lines of the diff' : 'Lines of the file'}>
      {lines.map((line, i) => {
        const n = i + 1;
        const sign = diff ? line[0] ?? ' ' : ' ';
        const hunk = diff && line.startsWith('@@');
        const kind = hunk ? 'hunk' : sign === '+' ? 'add' : sign === '-' ? 'del' : 'ctx';
        const body = diff && !hunk ? line.slice(1) : line;
        const flagged = byLine.get(n);
        return <div key={i} className={`review-row d-${kind}${flagged ? ' flagged' : ''}${open === n ? ' open' : ''}`}>
          <button type="button" className="review-line" data-line={n} disabled={disabled || !body.trim() || hunk} aria-expanded={open === n}
            aria-label={`Line ${n}${kind === 'add' ? ', added' : kind === 'del' ? ', removed' : ''}: ${body.trim() || 'blank'}${flagged ? `. Flagged: ${label(flagged)}` : ''}`}
            onClick={() => (open === n ? close(n) : setOpen(n))}>
            <span className="line-no" aria-hidden="true">{n}</span>
            {diff && <span className="review-sign" aria-hidden="true">{hunk ? '' : sign === '-' ? '−' : sign === '+' ? '+' : ''}</span>}
            <code>{body || ' '}</code>
            {flagged && <span className="review-tag" aria-hidden="true">{label(flagged)}</span>}
          </button>
          {open === n && <div className="review-picker" data-picker={n} role="group" aria-label={`Category for line ${n}`}
            onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); close(n); } }}>
            {categories.map((c) => <button key={c.id} type="button" className={`btn ${flagged === c.id ? 'primary' : 'secondary'} review-cat`} aria-pressed={flagged === c.id}
              onClick={() => setFlag(n, c.id)}>{c.label}</button>)}
            {flagged && <button type="button" className="btn ghost review-cat" onClick={() => setFlag(n, null)}>Remove flag</button>}
            <button type="button" className="btn ghost review-cat" onClick={() => close(n)}>Cancel</button>
          </div>}
        </div>;
      })}
    </div>
    <p className="small review-summary" aria-live="polite">{flags.length ? `Flagged: ${flags.map((f) => `line ${f.line} (${label(f.category)})`).join(', ')}.` : 'No lines flagged yet.'}</p>
  </div>;
}

/** Debugging session: one step at a time; a wrong move shows its consequence and the learner chooses again. */
function Branch({ exercise, value, onChange, disabled }: InputProps) {
  const steps = exercise.branchSteps ?? [];
  const path = stringList(value);
  const { at, picks, used, done, detours } = replayBranch(exercise, path);
  const root = useRef<HTMLDivElement>(null);
  const focusAfter = useRef<string | null>(null);
  useEffect(() => {
    const target = focusAfter.current;
    focusAfter.current = null;
    if (target) root.current?.querySelector<HTMLElement>(target)?.focus();
  }, [value]);
  const choose = (step: number, id: string, advances: boolean) => {
    focusAfter.current = advances ? (step + 1 >= steps.length ? '[data-branch-done]' : `[data-branch-step="${step + 1}"]`) : `[data-branch-result="${step}-${id}"]`;
    onChange(JSON.stringify([...path.slice(0, used), id]));
  };
  const max = exercise.maxDetours ?? 1;
  return <div className="branch-ex" ref={root}>
    <ol className="branch-steps">
      {steps.slice(0, Math.min(at + 1, steps.length)).map((step, i) => {
        const current = i === at && !done;
        return <li key={i} className={`branch-step${current ? ' current' : ''}`}>
          <div className="branch-obs" data-branch-step={i} tabIndex={-1}>
            <p className="eyebrow">Step {i + 1} of {steps.length}</p>
            <Markdown source={step.text} />
          </div>
          <p className="branch-q" id={`${exercise.id}-bq${i}`}>{step.question ? <span dangerouslySetInnerHTML={inlineMd(step.question)} /> : 'What do you do next?'}</p>
          <ul className="branch-options" aria-labelledby={`${exercise.id}-bq${i}`}>
            {step.options.map((o) => {
              const tried = picks[i].includes(o.id);
              const state = tried ? (o.advances ? 'right' : 'wrong') : '';
              return <li key={o.id}>
                <button type="button" className={`branch-opt${state ? ` ${state}` : ''}`} disabled={disabled || !current || tried} aria-pressed={tried}
                  onClick={() => choose(i, o.id, !!o.advances)}>
                  <span className="branch-mark" aria-hidden="true">{state === 'right' ? '✓' : state === 'wrong' ? '✗' : ''}</span>
                  <span className="branch-text" dangerouslySetInnerHTML={inlineMd(o.text)} />
                  {state && <span className="visually-hidden">{state === 'right' ? ' (the move that worked)' : ' (a detour)'}</span>}
                </button>
                {tried && o.result && <div className={`branch-result ${state}`} data-branch-result={`${i}-${o.id}`} tabIndex={-1} aria-live="polite">
                  <Markdown source={o.result} />
                </div>}
              </li>;
            })}
          </ul>
        </li>;
      })}
    </ol>
    {done && exercise.resolution && <div className="branch-resolution" data-branch-done tabIndex={-1}><p className="eyebrow">Fixed</p><Markdown source={exercise.resolution} /></div>}
    <p className="muted small">{detours} detour{detours === 1 ? '' : 's'} so far. Pass with at most {max}.{done ? ' Check your path to record it.' : ''}</p>
  </div>;
}
