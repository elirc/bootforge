import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import type { PublicExercise } from '../api';
import { Markdown } from '../md';
import './interactive.css';

/** Teaching-method formats graded by /api/grade-interactive. Answers are kept as JSON strings in drafts and history. */
export const INTERACTIVE = new Set(['parsons', 'fill', 'spot', 'match', 'flashcard', 'steps', 'estimate', 'diagram', 'interview', 'calibrate', 'review']);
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
const objectValue = (raw: string): Record<string, unknown> => { const v = parseAnswer<unknown>(raw, null); return v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {}; };
/** Typed-recall flashcards submit { typed } through the rating callback, as a JSON string inside the stored JSON. */
const typedRecall = (ex: PublicExercise, raw: string): string | null => {
  const v = parseAnswer<unknown>(raw, '');
  if (!ex.typed || typeof v !== 'string' || !v.startsWith('{')) return null;
  const o = objectValue(v);
  return typeof o.typed === 'string' ? o.typed : null;
};

/** The JSON value submitted to the grader. */
export function interactivePayload(ex: PublicExercise, raw: string): unknown {
  switch (ex.type) {
    case 'parsons': return stringList(raw);
    case 'fill': return fillValues(ex, raw);
    case 'spot': return numberList(raw).sort((a, b) => a - b);
    case 'match': return matchValues(ex, raw);
    case 'steps': return stepValues(ex, raw);
    case 'flashcard': { const typed = typedRecall(ex, raw); return typed === null ? parseAnswer<string>(raw, '') : { typed }; }
    case 'estimate': { const d = estimateDraft(raw); return { assumptions: d.assumptions, value: parseEstimate(d.text) ?? 0, unit: d.unit, ...(d.seconds !== undefined ? { seconds: d.seconds } : {}) }; }
    case 'diagram': return graphValue(ex, raw);
    case 'interview': { const d = interviewDraft(raw); return { asked: d.asked, choices: d.choices }; }
    case 'calibrate': return calibrateValues(ex, raw);
    case 'review': return reviewValues(raw).map(({ line, category, comment }) => ({ line, category, ...(comment?.trim() ? { comment: comment.trim() } : {}) }));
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
    case 'estimate': { const d = estimateDraft(raw); return parseEstimate(d.text) !== null && (ex.units ?? []).includes(d.unit); }
    case 'diagram': { const g = graphValue(ex, raw); return g.nodes.length >= 2 && g.edges.length >= 1; }
    case 'interview': return publicWalk(ex, interviewDraft(raw)).ended;
    case 'calibrate': return calibrateValues(ex, raw).every((row) => row.every((v) => v !== null));
    case 'review': { const flags = reviewValues(raw); return flags.length > 0 && flags.every((f) => f.category !== ''); }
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
    case 'flashcard': { const typed = typedRecall(ex, raw); return typed !== null ? `Typed: ${typed}` : RATING_LABELS[parseAnswer<string>(raw, '')] ?? raw; }
    case 'estimate': { const d = estimateDraft(raw); return `Estimate: ${d.text || '(none)'} ${d.unit}${d.seconds !== undefined ? ` · after ${formatClock(d.seconds)}` : ''}\nAssumptions:\n${d.assumptions.trim() || '(none written)'}`; }
    case 'diagram': { const g = graphValue(ex, raw); const labels = nodeLabels(ex.palette ?? [], g);
      return [`Components: ${g.nodes.map((n) => labels.get(n.id)).join(', ') || '(none)'}`, ...g.edges.map((e) => `${labels.get(e.from)} → ${labels.get(e.to)} (${e.mode}, ${OP_LABELS[e.op]})`)].join('\n'); }
    case 'interview': { const d = interviewDraft(raw); const walk = publicWalk(ex, d);
      return [...d.asked.map((id) => `Asked: ${ex.clarify?.questions.find((q) => q.id === id)?.text ?? id}`), ...walk.turns.flatMap((t) => t.response ? [`You: ${t.response.text}`] : [])].join('\n') || '(not started)'; }
    case 'calibrate': { const values = calibrateValues(ex, raw);
      return (ex.samples ?? []).map((s, i) => `${s.title}: ${(ex.dimensions ?? []).map((d, j) => `${d.label} ${values[i][j] ?? '-'}`).join(', ')}`).join('\n'); }
    case 'review': { const label = new Map((ex.categories ?? []).map((c) => [c.id, c.label])); const lines = ex.diffLines ?? [];
      return reviewValues(raw).map((f) => `${lines[f.line - 1]?.text.trim() ?? `Line ${f.line}`}  →  ${label.get(f.category) ?? '(no category)'}${f.comment?.trim() ? `: ${f.comment.trim()}` : ''}`).join('\n') || '(no lines flagged)'; }
    case 'steps': return (ex.steps ?? []).map((s, i) => s.options ? `Checkpoint ${i + 1}: ${s.options[stepValues(ex, raw)[i] ?? -1] ?? '(no answer)'}` : null).filter(Boolean).join('\n');
    default: return raw;
  }
}

/** Per-check rows of the latest grade response; null before a submission and after any edit. */
export type InteractiveResults = ReadonlyArray<{ name: string; pass: boolean; message?: string; optional?: boolean }> | null;

interface InputProps {
  exercise: PublicExercise; value: string; onChange: (raw: string) => void; disabled: boolean;
  /** Latest grade response's `results`, used to mark wrong fields inline. */
  lastResult?: InteractiveResults;
  /** Typed-recall flashcard: the back of the card from the grade response (the lesson payload never carries it). */
  cardBack?: string;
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
    case 'estimate': return <Estimate key={props.exercise.id} {...props} />;
    case 'diagram': return <Diagram key={props.exercise.id} {...props} />;
    case 'interview': return <Interview key={props.exercise.id} {...props} />;
    case 'calibrate': return <Calibrate {...props} />;
    case 'review': return <Review {...props} />;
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

function Flashcard({ exercise, disabled, onRate, lastResult, cardBack }: InputProps & { onRate: (rating: string) => void }) {
  const [flipped, setFlipped] = useState(false);
  // The rating given on this visit. Once set, the row shows it and ignores further taps until "Change rating".
  const [rated, setRated] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [checked, setChecked] = useState(false);
  const back = useRef<HTMLDivElement>(null);
  const buttons = useRef<Record<string, HTMLButtonElement | null>>({});
  const inputId = useId();
  // "Show answer" unmounts itself, so hand focus to the revealed answer instead of letting it fall to the page.
  useEffect(() => { if (flipped) back.current?.focus(); }, [flipped]);
  const rate = (rating: string) => { if (rated) return; setRated(rating); onRate(rating); };
  const change = () => { const previous = rated; setRated(null); if (previous) buttons.current[previous]?.focus(); };
  // B-6: a typed card's back arrives with the grade (cardBack); a self-rated card keeps it in the payload and flips.
  const backText = exercise.typed ? cardBack ?? exercise.back : exercise.back;
  const backFace = <div className="flashcard-back" ref={back} tabIndex={-1} aria-live="polite"><p className="eyebrow">Answer</p>
    {backText ? <Markdown source={backText} /> : <p className="muted small" role="status">{disabled ? 'Checking…' : 'The answer appears once your answer is checked.'}</p>}</div>;
  if (exercise.typed) {
    // Typed recall: commit to an answer, then check it. The grader compares it like a prose blank.
    const check = () => { if (disabled || !typed.trim() || checked) return; setChecked(true); setFlipped(true); onRate(JSON.stringify({ typed })); };
    const verdict = checked && lastResult?.length ? lastResult[0] : null;
    return <div className="flashcard">
      {!flipped ? <form className="typed-recall" onSubmit={(e) => { e.preventDefault(); check(); }}>
        <label className="field-label" htmlFor={inputId}>Your answer</label>
        <div className="typed-row">
          <input id={inputId} className="text-input" value={typed} autoComplete="off" autoCapitalize="off" spellCheck={false} enterKeyHint="done"
            disabled={disabled} onChange={(e) => setTyped(e.target.value)} />
          <button type="submit" className="btn primary" disabled={disabled || !typed.trim()}>Check</button>
        </div>
        <p className="muted small">Type it from memory, then check. A typed match counts as verified recall.</p>
      </form> : <>
        <p className="small typed-echo">You typed: <code>{typed}</code></p>
        {backFace}
        {verdict && !verdict.pass && verdict.name === 'Typed recall' && <div className="rating-row">
          <button type="button" ref={(el) => { buttons.current.good = el; }} className={`btn secondary${rated ? ' rated' : ''}`} aria-pressed={!!rated}
            aria-disabled={rated ? true : undefined} disabled={!rated && disabled} onClick={() => rate('good')}>
            {rated ? '✓ Counted as recalled (self-rated)' : 'My answer meant the same — count it (self-rated, no XP)'}</button>
        </div>}
      </>}
    </div>;
  }
  return <div className="flashcard">
    {!flipped ? <button type="button" className="btn secondary flip-btn" onClick={() => setFlipped(true)}>Show answer</button> : <>
      {backFace}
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

/** A DOM-id-safe form of a React useId value (colons break url(#id) references). */
const useSafeId = () => useId().replace(/[^a-zA-Z0-9_-]/g, '');
const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
const formatClock = (seconds: number) => { const s = Math.max(0, Math.round(seconds)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const NUMBER_FORMAT = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 4 });
const formatEstimate = (n: number) => (n >= 1e15 || n < 1e-3 ? n.toExponential(2).replace('e+', 'e') : NUMBER_FORMAT.format(n));

// ---- Fermi estimate ----

interface EstimateDraft { assumptions: string; text: string; unit: string; seconds?: number }
function estimateDraft(raw: string): EstimateDraft {
  const v = objectValue(raw);
  return { assumptions: typeof v.assumptions === 'string' ? v.assumptions : '', text: typeof v.text === 'string' ? v.text : '', unit: typeof v.unit === 'string' ? v.unit : '',
    ...(typeof v.seconds === 'number' ? { seconds: v.seconds } : {}) };
}
const SUFFIX: Record<string, number> = { k: 1e3, m: 1e6, b: 1e9, t: 1e12 };
/** "1,200", "1.2e3", "1.2k", "3M", "2B", "3×10^12" → a positive number, or null. */
export function parseEstimate(text: string): number | null {
  const t = text.trim().replace(/[,_\s]/g, '').replace(/[x×*]10\^/i, 'e');
  const m = /^(\d+(?:\.\d*)?|\.\d+)(?:e([+-]?\d+))?([kmbt])?$/i.exec(t);
  if (!m) return null;
  const v = Number(m[1]) * 10 ** Number(m[2] ?? 0) * (m[3] ? SUFFIX[m[3].toLowerCase()] : 1);
  return Number.isFinite(v) && v > 0 ? v : null;
}

/** Suggested time: shown and recorded, never enforced. */
function Countdown({ seconds, started }: { seconds: number; started: number }) {
  const [now, setNow] = useState(() => Date.now());
  const [hidden, setHidden] = useState(false);
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(t); }, []);
  const left = seconds - Math.max(0, Math.floor((now - started) / 1000));
  return <div className={`countdown${left < 0 ? ' over' : ''}`}>
    {!hidden && <span className="countdown-clock" role="timer" aria-live="off">{left >= 0 ? `${formatClock(left)} left` : `${formatClock(-left)} over`}</span>}
    <span className="muted small">{left < 0 && !hidden ? 'Keep going: nothing locks. ' : ''}Suggested {formatClock(seconds)}; your time is recorded, not graded.</span>
    <button type="button" className="btn ghost countdown-toggle" aria-pressed={hidden} onClick={() => setHidden((h) => !h)}>{hidden ? 'Show timer' : 'Hide timer'}</button>
  </div>;
}

function Estimate({ exercise, value, onChange, disabled, lastResult }: InputProps) {
  const draft = estimateDraft(value);
  const started = useRef(Date.now());
  const id = useSafeId();
  const set = (patch: Partial<EstimateDraft>) => onChange(JSON.stringify({ ...draft, ...patch, seconds: Math.round((Date.now() - started.current) / 1000) }));
  const parsed = parseEstimate(draft.text);
  const tol = exercise.tolerance ?? 2;
  const failed = failedNames(lastResult);
  const badNumber = draft.text.trim() !== '' && parsed === null;
  return <div className="estimate">
    {exercise.suggestedSeconds ? <Countdown seconds={exercise.suggestedSeconds} started={started.current} /> : null}
    {!!exercise.givens?.length && <div className="estimate-givens"><p className="field-label">Givens</p>
      <ul>{exercise.givens.map((g, i) => <li key={i}><Markdown source={g} /></li>)}</ul></div>}
    <label className="field-label" htmlFor={`${id}-assumptions`}>Your assumptions <span className="muted small">— saved with your answer, not graded</span></label>
    {exercise.assumptionsPrompt && <p className="muted small estimate-help" id={`${id}-assumptions-help`}>{exercise.assumptionsPrompt}</p>}
    <textarea id={`${id}-assumptions`} className="output-input estimate-assumptions" rows={4} maxLength={4000} value={draft.assumptions} disabled={disabled}
      aria-describedby={exercise.assumptionsPrompt ? `${id}-assumptions-help` : undefined} placeholder="One per line, e.g. 10M daily users × 20 requests each ÷ 86,400 s"
      onChange={(e) => set({ assumptions: e.target.value })} />
    <div className="estimate-answer">
      <div className="estimate-field">
        <label className="field-label" htmlFor={`${id}-value`}>Your estimate</label>
        <input id={`${id}-value`} className="text-input" inputMode="decimal" autoComplete="off" spellCheck={false} value={draft.text} disabled={disabled}
          aria-invalid={badNumber || failed.has(`Within ${tol}× of the reference estimate`) || undefined} aria-describedby={`${id}-value-help`}
          onChange={(e) => set({ text: e.target.value })} />
      </div>
      <div className="estimate-field estimate-unit">
        <label className="field-label" htmlFor={`${id}-unit`}>Unit</label>
        <select id={`${id}-unit`} className="text-input" value={draft.unit} disabled={disabled} aria-invalid={failed.has('Unit') || undefined} onChange={(e) => set({ unit: e.target.value })}>
          <option value="">Choose…</option>
          {(exercise.units ?? []).map((u) => <option key={u} value={u}>{u}</option>)}
        </select>
      </div>
    </div>
    <p className={`small ${badNumber ? 'estimate-bad' : 'muted'}`} id={`${id}-value-help`} aria-live="polite">
      {draft.text.trim() === '' ? 'Write numbers like 1200, 1.2e3, 1.2k, 3M or 2B.' : parsed === null ? 'Not a number yet: try 1200, 1.2e3, 1.2k, 3M or 2B.'
        : `Reads as ${formatEstimate(parsed)}${draft.unit ? ` ${draft.unit}` : ''}.`}</p>
    <p className="muted small">Passes within {tol}× of the reference in the right unit; within 10× is reported as the right order of magnitude.</p>
  </div>;
}

// ---- Design diagram ----

type Graph = NonNullable<PublicExercise['starterGraph']>;
type Edge = Graph['edges'][number];
type Palette = NonNullable<PublicExercise['palette']>;
const OP_LABELS: Record<Edge['op'], string> = { read: 'read', write: 'write', both: 'read + write' };
/** Mirrors DIAGRAM_EDGES_PER_NODE in server/interactive-core.mjs (graded on every diagram). */
const EDGES_PER_NODE = 2;
const isEdge = (e: unknown): e is Edge => !!e && typeof e === 'object' && typeof (e as Edge).from === 'string' && typeof (e as Edge).to === 'string'
  && ((e as Edge).mode === 'sync' || (e as Edge).mode === 'async') && ['read', 'write', 'both'].includes((e as Edge).op);

function graphValue(ex: PublicExercise, raw: string): Graph {
  const v = objectValue(raw);
  if (!Array.isArray(v.nodes) || !Array.isArray(v.edges)) return ex.starterGraph ?? { nodes: [], edges: [] };
  const nodes = (v.nodes as unknown[]).filter((n): n is Graph['nodes'][number] => !!n && typeof n === 'object' && typeof (n as { id: unknown }).id === 'string' && typeof (n as { kind: unknown }).kind === 'string');
  const ids = new Set(nodes.map((n) => n.id));
  return { nodes, edges: (v.edges as unknown[]).filter(isEdge).filter((e) => ids.has(e.from) && ids.has(e.to)) };
}

/** Mirrors server/interactive-core.mjs nodeLabels: the palette label, numbered when a kind repeats. */
function nodeLabels(palette: Palette, g: Graph): Map<string, string> {
  const label = new Map(palette.map((p) => [p.kind, p.label]));
  const total = new Map<string, number>(); const seen = new Map<string, number>();
  for (const n of g.nodes) total.set(n.kind, (total.get(n.kind) ?? 0) + 1);
  return new Map(g.nodes.map((n) => {
    const i = (seen.get(n.kind) ?? 0) + 1; seen.set(n.kind, i);
    const base = label.get(n.kind) ?? n.kind;
    return [n.id, (total.get(n.kind) ?? 0) > 1 ? `${base} ${i}` : base];
  }));
}

/** Mirrors server/interactive-core.mjs diagramMetrics (ungraded): the slowest synchronous request path. */
function diagramMetrics(palette: Palette, g: Graph): { latencyMs: number; availability: number; path: string[] } | null {
  if (!palette.some((p) => p.availability !== undefined || p.latencyMs !== undefined) || !g.nodes.length) return null;
  const spec = new Map(palette.map((p) => [p.kind, p]));
  const kindOf = new Map(g.nodes.map((n) => [n.id, n.kind]));
  const sync = g.edges.filter((e) => e.mode === 'sync');
  const hasIncoming = new Set(sync.map((e) => e.to));
  const clients = g.nodes.filter((n) => n.kind === 'client').map((n) => n.id);
  const starts = clients.length ? clients : g.nodes.filter((n) => !hasIncoming.has(n.id)).map((n) => n.id);
  let best: { latencyMs: number; availability: number; path: string[] } | null = null;
  let explored = 0;
  const score = (path: string[]) => {
    let latency = 0; let availability = 1;
    path.forEach((id, i) => {
      const p = spec.get(kindOf.get(id) ?? '');
      latency += p?.latencyMs ?? 0;
      const peers = i === 0 ? 1 : new Set(sync.filter((e) => e.from === path[i - 1] && kindOf.get(e.to) === kindOf.get(id)).map((e) => e.to)).size;
      availability *= 1 - (1 - (p?.availability ?? 1)) ** Math.max(1, peers);
    });
    if (!best || latency > best.latencyMs + 1e-9 || (Math.abs(latency - best.latencyMs) <= 1e-9 && availability < best.availability)) best = { latencyMs: latency, availability, path: [...path] };
  };
  const visit = (id: string, path: string[], visited: Set<string>) => {
    if (++explored > 5000) return;
    const next = sync.filter((e) => e.from === id && !visited.has(e.to));
    if (!next.length) { score(path); return; }
    for (const e of next) { visited.add(e.to); path.push(e.to); visit(e.to, path, visited); path.pop(); visited.delete(e.to); }
  };
  for (const s of starts) visit(s, [s], new Set([s]));
  return best;
}
const formatAvailability = (a: number) => `${(a * 100).toFixed(3).replace(/\.?0+$/, '')}%`;

/** Longest-path layers (top to bottom); cycles are cut off at the node count. */
function layersOf(g: Graph): Map<string, number> {
  const layer = new Map(g.nodes.map((n) => [n.id, 0]));
  for (let round = 0; round < g.nodes.length; round++) {
    let changed = false;
    for (const e of g.edges) {
      const l = (layer.get(e.from) ?? 0) + 1;
      if (l > (layer.get(e.to) ?? 0) && l < g.nodes.length) { layer.set(e.to, l); changed = true; }
    }
    if (!changed) break;
  }
  return layer;
}

const NODE_W = 124; const NODE_H = 38; const COL_W = 144; const ROW_H = 84;

function DiagramPreview({ g, labels, summary }: { g: Graph; labels: Map<string, string>; summary: string }) {
  const id = useSafeId();
  const layer = layersOf(g);
  const rows: string[][] = [];
  for (const n of g.nodes) (rows[layer.get(n.id) ?? 0] ??= []).push(n.id);
  const dense = rows.filter(Boolean);
  const cols = Math.max(1, ...dense.map((r) => r.length));
  const width = cols * COL_W;
  const pos = new Map<string, { x: number; y: number }>();
  dense.forEach((row, r) => row.forEach((nodeId, i) => pos.set(nodeId, { x: (width - row.length * COL_W) / 2 + (i + 0.5) * COL_W, y: 16 + r * ROW_H + NODE_H / 2 })));
  const height = Math.max(1, dense.length) * ROW_H;
  const clip = (text: string) => (text.length > 16 ? `${text.slice(0, 15)}…` : text);
  return <figure className="diagram-preview">
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={summary} preserveAspectRatio="xMidYMin meet" style={{ maxWidth: `${Math.max(width, 280)}px` }}>
      <defs>{(['read', 'write', 'both'] as const).map((op) => <marker key={op} id={`${id}-${op}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M0,0 L10,5 L0,10 z" className={`diagram-arrow ${op}`} /></marker>)}</defs>
      {g.edges.map((e, i) => {
        const a = pos.get(e.from); const b = pos.get(e.to);
        if (!a || !b) return null;
        const down = b.y > a.y;
        const y1 = a.y + (down ? NODE_H / 2 : b.y < a.y ? -NODE_H / 2 : 0);
        const y2 = b.y + (down ? -NODE_H / 2 : b.y < a.y ? NODE_H / 2 : 0);
        const x1 = a.x + (a.y === b.y ? Math.sign(b.x - a.x) * NODE_W / 2 : 0);
        const x2 = b.x - (a.y === b.y ? Math.sign(b.x - a.x) * NODE_W / 2 : 0);
        // Upward and same-row connections bow sideways so they do not run through other boxes.
        const bend = down ? 0 : 40 + (i % 3) * 12;
        const d = bend ? `M${x1},${y1} Q${(x1 + x2) / 2 + bend},${(y1 + y2) / 2 - (a.y === b.y ? 30 : 0)} ${x2},${y2}` : `M${x1},${y1} L${x2},${y2}`;
        return <path key={i} d={d} className={`diagram-edge ${e.op} ${e.mode}`} markerEnd={`url(#${id}-${e.op})`} />;
      })}
      {g.nodes.map((n) => {
        const p = pos.get(n.id);
        if (!p) return null;
        return <g key={n.id} className={`diagram-node kind-${n.kind}`}>
          <rect x={p.x - NODE_W / 2} y={p.y - NODE_H / 2} width={NODE_W} height={NODE_H} rx={7} />
          <text x={p.x} y={p.y} dominantBaseline="central" textAnchor="middle">{clip(labels.get(n.id) ?? n.kind)}</text>
        </g>;
      })}
    </svg>
    <figcaption className="diagram-legend small muted" aria-hidden="true">
      <span><i className="legend-line read" /> read</span><span><i className="legend-line write" /> write</span><span><i className="legend-line both" /> read + write</span><span><i className="legend-line async" /> async (dashed)</span>
    </figcaption>
  </figure>;
}

function Diagram({ exercise, value, onChange, disabled }: InputProps) {
  const g = graphValue(exercise, value);
  const palette = exercise.palette ?? [];
  const limit = exercise.nodeLimit ?? 16;
  const labels = nodeLabels(palette, g);
  const given = new Set((exercise.starterGraph?.nodes ?? []).map((n) => n.id));
  const id = useSafeId();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [mode, setMode] = useState<Edge['mode']>('sync');
  const [op, setOp] = useState<Edge['op']>('read');
  const [note, setNote] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const focusAfter = useRef<string | null>(null);
  useEffect(() => {
    const selector = focusAfter.current;
    focusAfter.current = null;
    if (selector) root.current?.querySelector<HTMLElement>(selector)?.focus();
  }, [value]);
  const save = (next: Graph, message: string, focus?: string) => { focusAfter.current = focus ?? null; setNote(message); onChange(JSON.stringify(next)); };
  const addNode = (kind: string) => {
    if (g.nodes.length >= limit) { setNote(`This design allows at most ${limit} components.`); return; }
    let i = 1;
    while (g.nodes.some((n) => n.id === `${kind}-${i}`)) i++;
    const next = { ...g, nodes: [...g.nodes, { id: `${kind}-${i}`, kind }] };
    save(next, `Added ${nodeLabels(palette, next).get(`${kind}-${i}`)}.`);
  };
  const removeNode = (nodeId: string) => {
    const label = labels.get(nodeId);
    if (from === nodeId) setFrom('');
    if (to === nodeId) setTo('');
    save({ nodes: g.nodes.filter((n) => n.id !== nodeId), edges: g.edges.filter((e) => e.from !== nodeId && e.to !== nodeId) }, `Removed ${label} and its connections.`, `[data-diagram="add-node"]`);
  };
  const addEdge = () => {
    if (!from || !to) { setNote('Choose where the connection starts and ends.'); return; }
    if (from === to) { setNote('A connection must join two different components.'); return; }
    if (g.edges.some((e) => e.from === from && e.to === to && e.mode === mode && e.op === op)) { setNote('That connection already exists.'); return; }
    save({ ...g, edges: [...g.edges, { from, to, mode, op }] }, `Connected ${labels.get(from)} → ${labels.get(to)} (${mode}, ${OP_LABELS[op]}).`);
  };
  const removeEdge = (i: number) => {
    const e = g.edges[i];
    save({ ...g, edges: g.edges.filter((_, j) => j !== i) }, `Removed ${labels.get(e.from)} → ${labels.get(e.to)}.`, `[data-edge="${Math.max(0, i - 1)}"], [data-diagram="add-edge"]`);
  };
  const metrics = diagramMetrics(palette, g);
  const summary = `Preview of your design: ${plural(g.nodes.length, 'component')} and ${plural(g.edges.length, 'connection')}. The lists describe the same design.`;
  const nodeOptions = g.nodes.map((n) => <option key={n.id} value={n.id}>{labels.get(n.id)}</option>);
  return <div className="diagram-wrap" ref={root}><div className="diagram">
    <div className="diagram-editor">
      <div className="diagram-section">
        <p className="field-label" id={`${id}-palette`}>Add a component <span className="muted small">— {g.nodes.length}/{limit} used</span></p>
        <div className="diagram-palette" role="group" aria-labelledby={`${id}-palette`}>
          {palette.map((p, i) => <button key={p.kind} type="button" className="chip diagram-chip" data-diagram={i === 0 ? 'add-node' : undefined}
            disabled={disabled || g.nodes.length >= limit} onClick={() => addNode(p.kind)}>+ {p.label}</button>)}
        </div>
      </div>
      <div className="diagram-section">
        <p className="field-label" id={`${id}-nodes`}>Components</p>
        <ul className="diagram-list" aria-labelledby={`${id}-nodes`}>
          {g.nodes.map((n) => <li key={n.id}><span className={`diagram-swatch kind-${n.kind}`} aria-hidden="true" /><span className="diagram-item">{labels.get(n.id)}</span>
            {given.has(n.id) ? <span className="muted small">given</span>
              : <button type="button" className="icon-btn" disabled={disabled} onClick={() => removeNode(n.id)} aria-label={`Remove ${labels.get(n.id)}`}>✕</button>}</li>)}
          {!g.nodes.length && <li className="muted small">No components yet. Add them from the palette above.</li>}
        </ul>
      </div>
      <fieldset className="diagram-section diagram-edge-form" disabled={disabled}>
        <legend className="field-label">Add a connection</legend>
        <label>From<select className="text-input" value={from} onChange={(e) => setFrom(e.target.value)}><option value="">Choose…</option>{nodeOptions}</select></label>
        <label>To<select className="text-input" value={to} onChange={(e) => setTo(e.target.value)}><option value="">Choose…</option>{nodeOptions}</select></label>
        <label>Call<select className="text-input" value={mode} onChange={(e) => setMode(e.target.value as Edge['mode'])}><option value="sync">sync (waits)</option><option value="async">async (fire and forget)</option></select></label>
        <label>Carries<select className="text-input" value={op} onChange={(e) => setOp(e.target.value as Edge['op'])}><option value="read">reads</option><option value="write">writes</option><option value="both">reads + writes</option></select></label>
        <button type="button" className="btn secondary" data-diagram="add-edge" onClick={addEdge} disabled={g.nodes.length < 2}>Add connection</button>
      </fieldset>
      <p className="small muted diagram-note" role="status">{note}</p>
      <div className="diagram-section">
        <p className="field-label" id={`${id}-edges`}>Connections <span className="muted small">— {g.edges.length}/{EDGES_PER_NODE * g.nodes.length} allowed ({EDGES_PER_NODE} per component)</span></p>
        <ul className="diagram-list" aria-labelledby={`${id}-edges`}>
          {g.edges.map((e, i) => <li key={`${e.from}-${e.to}-${e.mode}-${e.op}`}>
            <span className="diagram-item">{labels.get(e.from)} → {labels.get(e.to)}</span>
            <span className={`edge-tag ${e.mode}`}>{e.mode}</span><span className={`edge-tag ${e.op}`}>{OP_LABELS[e.op]}</span>
            <button type="button" className="icon-btn" data-edge={i} disabled={disabled} onClick={() => removeEdge(i)} aria-label={`Remove connection ${labels.get(e.from)} to ${labels.get(e.to)}, ${e.mode} ${OP_LABELS[e.op]}`}>✕</button>
          </li>)}
          {!g.edges.length && <li className="muted small">No connections yet.</li>}
        </ul>
      </div>
    </div>
    <div className="diagram-side">
      {g.nodes.length ? <DiagramPreview g={g} labels={labels} summary={summary} /> : <p className="muted small diagram-empty">Your diagram appears here as you add components.</p>}
      {metrics && <p className="small diagram-metrics" aria-live="polite">Slowest request path (not graded): {metrics.path.map((nodeId) => labels.get(nodeId)).join(' → ')}
        {' · '}<strong>{formatEstimate(metrics.latencyMs)} ms</strong> · <strong>{formatAvailability(metrics.availability)}</strong> availability</p>}
    </div>
  </div></div>;
}

// ---- Scripted interview ----

type InterviewNode = NonNullable<PublicExercise['nodes']>[number];
interface InterviewDraft { asked: string[]; started: boolean; choices: number[] }
function interviewDraft(raw: string): InterviewDraft {
  const v = objectValue(raw);
  const asked = Array.isArray(v.asked) ? v.asked.filter((x): x is string => typeof x === 'string') : [];
  const choices = Array.isArray(v.choices) ? v.choices.filter((x): x is number => Number.isInteger(x)) : [];
  return { asked, choices, started: v.started === true || choices.length > 0 };
}
/** Replays the stored walk over the public graph (the server replays it again when grading). */
function publicWalk(ex: PublicExercise, d: InterviewDraft) {
  const nodes = ex.nodes ?? [];
  const byId = (id: string | null) => (id ? nodes.find((n) => n.id === id) ?? null : null);
  const turns: { node: InterviewNode; response?: { text: string; next: string | null } }[] = [];
  let node = byId(ex.start ?? null);
  for (const choice of d.choices) {
    const response = node?.responses?.[choice];
    if (!node || !response) return { turns, current: null, ended: false, broken: true };
    turns.push({ node, response });
    node = byId(response.next);
  }
  if (node && !node.responses?.length) { turns.push({ node }); node = null; }
  const ended = !node && turns.length > 0;
  return { turns, current: node, ended, broken: false };
}

function Interview({ exercise, value, onChange, disabled }: InputProps) {
  const draft = interviewDraft(value);
  const clarify = exercise.clarify;
  const max = clarify?.maxQuestions ?? 0;
  const walk = publicWalk(exercise, draft);
  const id = useSafeId();
  const [pick, setPick] = useState<{ turn: number; choice: number } | null>(null);
  const picked = pick?.turn === draft.choices.length ? pick.choice : null;
  const latest = useRef<HTMLDivElement>(null);
  const focusLatest = useRef(false);
  useEffect(() => { if (focusLatest.current) { focusLatest.current = false; latest.current?.focus(); } }, [value]);
  const save = (next: InterviewDraft, focus = false) => { focusLatest.current = focus; onChange(JSON.stringify(next)); };
  const inClarify = !!clarify && !draft.started;
  const dims = exercise.dimensions ?? [];
  const lastTurn = walk.turns.length - 1;
  const turnBlock = (node: InterviewNode, isLatest: boolean) => <div className="interview-turn interviewer" ref={isLatest ? latest : undefined} tabIndex={isLatest ? -1 : undefined}>
    <p className="eyebrow">Interviewer</p><Markdown source={node.text} /></div>;
  return <div className="interview">
    <p className="muted small">Scored on {dims.map((d) => `${d.label}${d.floor ? ` (at least ${d.floor})` : ''}`).join(', ')}; pass at {exercise.threshold ?? 0} points in total. Each answer is final, like a real interview.</p>
    {clarify && <section className="interview-clarify" aria-labelledby={`${id}-clarify`}>
      <p className="field-label" id={`${id}-clarify`}>Clarifying questions <span className="muted small">— {draft.asked.length}/{max} asked</span></p>
      {inClarify && <p className="muted small">Ask up to {plural(max, 'question')}. Each answer appears when you ask; questions that do not change the design cost points.</p>}
      <ul className="interview-questions">
        {clarify.questions.map((q) => {
          const asked = draft.asked.includes(q.id);
          if (!asked && !inClarify) return null;
          return <li key={q.id} className={asked ? 'asked' : undefined}>
            {asked ? <><div className="interview-turn you"><p className="eyebrow">You ask</p><Markdown source={q.text} /></div>
              <div className="interview-turn interviewer" aria-live="polite"><p className="eyebrow">Interviewer</p><Markdown source={q.answer} /></div></>
              : <button type="button" className="interview-ask" disabled={disabled || draft.asked.length >= max} onClick={() => save({ ...draft, asked: [...draft.asked, q.id] })}>
                <span className="interview-ask-label">Ask</span><Markdown source={q.text} /></button>}
          </li>;
        })}
      </ul>
      {inClarify && <button type="button" className="btn secondary" disabled={disabled} onClick={() => save({ ...draft, started: true }, true)}>
        {draft.asked.length ? 'Done asking — start the interview →' : 'Skip the questions — start the interview →'}</button>}
    </section>}
    {(!clarify || draft.started) && <ol className="interview-transcript" aria-label="Interview transcript">
      {walk.turns.map((t, i) => <li key={i}>
        {turnBlock(t.node, walk.ended && i === lastTurn)}
        {t.response && <div className="interview-turn you"><p className="eyebrow">You</p><Markdown source={t.response.text} /></div>}
      </li>)}
      {walk.current && <li>
        {turnBlock(walk.current, true)}
        <fieldset className="quiz-options interview-responses" disabled={disabled}>
          <legend className="field-label">Your answer</legend>
          {(walk.current.responses ?? []).map((r, j) => <label key={j} className={`quiz-opt ${picked === j ? 'picked' : ''}`}>
            <input type="radio" name={`${id}-turn-${draft.choices.length}`} checked={picked === j} onChange={() => setPick({ turn: draft.choices.length, choice: j })} />
            <Markdown source={r.text} />
          </label>)}
        </fieldset>
        <button type="button" className="btn secondary" disabled={disabled || picked === null}
          onClick={() => { if (picked !== null) save({ ...draft, started: true, choices: [...draft.choices, picked] }, true); }}>Say this →</button>
      </li>}
      {walk.ended && <li className="muted small interview-done">The interview is over. Submit to see your scorecard for each dimension.</li>}
      {walk.broken && <li className="small estimate-bad">This saved walk no longer matches the interview. Clear your answer to start again.</li>}
    </ol>}
  </div>;
}

// ---- Rubric calibration ----

const SCORES = [0, 1, 2, 3];
function calibrateValues(ex: PublicExercise, raw: string): (number | null)[][] {
  const v = parseAnswer<unknown>(raw, []);
  const rows = Array.isArray(v) ? v : [];
  return (ex.samples ?? []).map((_, i) => (ex.dimensions ?? []).map((_, j) => {
    const x: unknown = Array.isArray(rows[i]) ? rows[i][j] : null;
    return typeof x === 'number' && SCORES.includes(x) ? x : null;
  }));
}

function Calibrate({ exercise, value, onChange, disabled, lastResult }: InputProps) {
  const values = calibrateValues(exercise, value);
  const dims = exercise.dimensions ?? [];
  const samples = exercise.samples ?? [];
  const id = useSafeId();
  const set = (i: number, j: number, score: number) => onChange(JSON.stringify(values.map((row, a) => row.map((v, b) => (a === i && b === j ? score : v)))));
  // One result row per sample, in order, then the ranking row (when the reference separates samples) and the mean-error row.
  const verdicts = lastResult && lastResult.length > samples.length && lastResult.length <= samples.length + 2 ? lastResult : null;
  const guide = dims.filter((d) => d.anchors?.length);
  return <div className="calibrate">
    <p className="muted small">Score each sample from 0 (missing) to 3 (strong) on every dimension. You pass when every score is within 1 of the reference, the average gap is at most {exercise.maxMeanError ?? 0.5}, and a clearly stronger sample gets a higher total than a weaker one. The reference scores appear after you submit.</p>
    {guide.length > 0 && <details className="calibrate-guide"><summary>Scoring guide</summary>
      {guide.map((d) => <div key={d.id}><p className="field-label">{d.label}</p><ol className="calibrate-anchors">{d.anchors!.map((a, k) => <li key={k}><strong>{k}</strong> {a}</li>)}</ol></div>)}
    </details>}
    {samples.map((s, i) => {
      const r = verdicts?.[i];
      return <section key={i} className={`calibrate-sample${r ? (r.pass ? ' ok' : ' off') : ''}`} aria-labelledby={`${id}-s${i}`}>
        <h4 id={`${id}-s${i}`}>{s.title}{r && <span className="small calibrate-verdict"> {r.pass ? '✓ within 1' : '✗ more than 1 off'}</span>}</h4>
        <div className="calibrate-text"><Markdown source={s.text} /></div>
        <div className="calibrate-scores">
          {dims.map((d, j) => <fieldset key={d.id} className="score-row" disabled={disabled}>
            <legend>{d.label}</legend>
            <div className="score-options">
              {SCORES.map((k) => <label key={k} className={`score-opt${values[i][j] === k ? ' picked' : ''}`}>
                <input type="radio" name={`${id}-${i}-${d.id}`} checked={values[i][j] === k} onChange={() => set(i, j, k)} aria-label={`${d.label}: ${k}${d.anchors?.[k] ? `, ${d.anchors[k]}` : ''}`} />
                <span aria-hidden="true">{k}</span></label>)}
            </div>
          </fieldset>)}
        </div>
        {r?.message && <p className="small calibrate-reveal">{r.message}</p>}
      </section>;
    })}
  </div>;
}

// ---- Code review of a diff ----

interface ReviewFlag { line: number; category: string; comment?: string }
function reviewValues(raw: string): ReviewFlag[] {
  const v = parseAnswer<unknown>(raw, []);
  if (!Array.isArray(v)) return [];
  const seen = new Set<number>();
  return v.flatMap((f) => {
    if (!f || typeof f !== 'object' || !Number.isInteger(f.line) || seen.has(f.line)) return [];
    seen.add(f.line);
    return [{ line: f.line as number, category: typeof f.category === 'string' ? f.category : '', ...(typeof f.comment === 'string' ? { comment: f.comment } : {}) }];
  }).sort((a, b) => a.line - b.line);
}
const DIFF_WORD: Record<string, string> = { add: 'Added', del: 'Removed', context: 'Unchanged' };

function Review({ exercise, value, onChange, disabled }: InputProps) {
  const flags = reviewValues(value);
  const byLine = new Map(flags.map((f) => [f.line, f]));
  const lines = exercise.diffLines ?? [];
  const categories = exercise.categories ?? [];
  const id = useSafeId();
  const root = useRef<HTMLDivElement>(null);
  const focusAfter = useRef<string | null>(null);
  useEffect(() => {
    const selector = focusAfter.current;
    focusAfter.current = null;
    if (selector) root.current?.querySelector<HTMLElement>(selector)?.focus();
  }, [value]);
  const save = (next: ReviewFlag[], focus?: string) => { focusAfter.current = focus ?? null; onChange(JSON.stringify([...next].sort((a, b) => a.line - b.line))); };
  const toggle = (n: number) => (byLine.has(n) ? save(flags.filter((f) => f.line !== n)) : save([...flags, { line: n, category: '' }], `[data-review-category="${n}"]`));
  const update = (n: number, patch: Partial<ReviewFlag>) => save(flags.map((f) => (f.line === n ? { ...f, ...patch } : f)));
  const missing = flags.filter((f) => !f.category).length;
  const extra = exercise.allowedExtra ?? 1;
  const count = exercise.issueCount ?? 0;
  return <div className="review" ref={root}>
    <p className="muted small">{count === 1 ? 'One line needs a comment.' : `${count} lines need a comment.`} Select a line to flag it, then say what kind of issue it is. {extra
      ? `Up to ${plural(extra, 'comment')} on lines that are fine is tolerated.` : 'Comments on lines that are fine count against you.'} Select a flagged line again to unflag it.</p>
    <div className="review-diff" role="group" aria-label="Diff lines">
      {lines.map((l) => {
        const f = byLine.get(l.n);
        const numbers = <><span className="review-no" aria-hidden="true">{l.oldNo ?? ''}</span><span className="review-no" aria-hidden="true">{l.newNo ?? ''}</span></>;
        if (!l.selectable) return <div key={l.n} className={`review-line static ${l.kind}`}>{numbers}<code>{l.text || ' '}</code></div>;
        const anchor = l.newNo ?? l.oldNo;
        return <div key={l.n} className={`review-row${f ? ' flagged' : ''}`}>
          <button type="button" className={`review-line ${l.kind}`} aria-pressed={!!f} disabled={disabled} onClick={() => toggle(l.n)}
            aria-label={`${DIFF_WORD[l.kind]} line ${anchor}: ${l.text.slice(1).trim()}`}>{numbers}<code>{l.text}</code></button>
          {f && <div className="review-comment">
            <label className="review-field">Issue
              <select className="text-input" data-review-category={l.n} value={f.category} disabled={disabled} aria-invalid={!f.category || undefined} onChange={(e) => update(l.n, { category: e.target.value })}>
                <option value="">Choose…</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select></label>
            <label className="review-field review-text">Comment <span className="muted small">(optional, not graded)</span>
              <input className="text-input" maxLength={300} value={f.comment ?? ''} disabled={disabled} onChange={(e) => update(l.n, { comment: e.target.value })} /></label>
          </div>}
        </div>;
      })}
    </div>
    <p className="muted small" id={`${id}-status`} aria-live="polite">{flags.length ? `${plural(flags.length, 'line')} flagged${missing ? ` · ${missing} still need${missing === 1 ? 's' : ''} a category` : ''}.` : 'No lines flagged yet.'}</p>
  </div>;
}
