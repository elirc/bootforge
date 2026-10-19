import { useState } from 'react';
import type { PublicExercise } from '../api';
import { Markdown } from '../md';
import './interactive.css';

/** Teaching-method formats graded by /api/grade-interactive. Answers are kept as JSON strings in drafts and history. */
export const INTERACTIVE = new Set(['parsons', 'fill', 'spot', 'match', 'flashcard', 'steps']);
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

/** The JSON value submitted to the grader. */
export function interactivePayload(ex: PublicExercise, raw: string): unknown {
  switch (ex.type) {
    case 'parsons': return stringList(raw);
    case 'fill': return fillValues(ex, raw);
    case 'spot': return numberList(raw).sort((a, b) => a - b);
    case 'match': return matchValues(ex, raw);
    case 'steps': return stepValues(ex, raw);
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
    default: return raw;
  }
}

interface InputProps { exercise: PublicExercise; value: string; onChange: (raw: string) => void; disabled: boolean }

export function InteractiveInput(props: InputProps & { onRate: (rating: string) => void }) {
  switch (props.exercise.type) {
    case 'parsons': return <Parsons {...props} />;
    case 'fill': return <Fill {...props} />;
    case 'spot': return <Spot {...props} />;
    case 'match': return <Match {...props} />;
    case 'flashcard': return <Flashcard key={props.exercise.id} {...props} />;
    case 'steps': return <Steps key={props.exercise.id} {...props} />;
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
  const set = (next: string[]) => onChange(JSON.stringify(next));
  const move = (from: number, to: number) => { const next = [...placed]; const [line] = next.splice(from, 1); next.splice(to, 0, line); set(next); };
  return <div className="parsons">
    <div className="parsons-col">
      <p className="field-label" id={`pool-${exercise.id}`}>Available lines <span className="muted small">— click to add</span></p>
      <ul className="parsons-list" aria-labelledby={`pool-${exercise.id}`}>
        {pool.map(({ piece, index }) => <li key={index}>
          <button type="button" className="parsons-line" disabled={disabled} onClick={() => set([...placed, piece])} aria-label={`Add line: ${piece.trim()}`}>
            <code>{piece}</code></button></li>)}
        {!pool.length && <li className="muted small">All lines used.</li>}
      </ul>
    </div>
    <div className="parsons-col">
      <p className="field-label" id={`program-${exercise.id}`}>Your program <span className="muted small">— {placed.length}/{exercise.lineCount} lines</span></p>
      <ol className="parsons-list program" aria-labelledby={`program-${exercise.id}`}>
        {placed.map((line, i) => <li key={`${i}-${line}`} className="parsons-placed">
          <span className="line-no" aria-hidden="true">{i + 1}</span>
          <code className="parsons-code">{line}</code>
          <span className="parsons-controls">
            <button type="button" className="icon-btn" disabled={disabled || i === 0} onClick={() => move(i, i - 1)} aria-label={`Move line ${i + 1} up`}>↑</button>
            <button type="button" className="icon-btn" disabled={disabled || i === placed.length - 1} onClick={() => move(i, i + 1)} aria-label={`Move line ${i + 1} down`}>↓</button>
            <button type="button" className="icon-btn" disabled={disabled} onClick={() => set(placed.filter((_, j) => j !== i))} aria-label={`Remove line ${i + 1}`}>✕</button>
          </span>
        </li>)}
        {!placed.length && <li className="muted small parsons-empty">Click lines under Available lines to build the program in order.</li>}
      </ol>
      {pieces.length > (exercise.lineCount ?? 0) && <p className="muted small">Some available lines are distractors and do not belong in the program.</p>}
    </div>
  </div>;
}

function Fill({ exercise, value, onChange, disabled }: InputProps) {
  const values = fillValues(exercise, value);
  const parts = (exercise.template ?? '').split(BLANK);
  const set = (i: number, text: string) => onChange(JSON.stringify(values.map((v, j) => (j === i ? text : v))));
  const body = parts.map((part, i) => <span key={i}>{part}{i < parts.length - 1 &&
    <input className="blank-input" value={values[i]} disabled={disabled} aria-label={`Blank ${i + 1}`} spellCheck={false} autoComplete="off"
      style={{ width: `${Math.max(4, values[i].length + 2)}ch` }} onChange={(e) => set(i, e.target.value)} />}</span>);
  return exercise.mode === 'text' ? <p className="fill-text">{body}</p> : <pre className="code-display fill-code"><code>{body}</code></pre>;
}

function Spot({ exercise, value, onChange, disabled }: InputProps) {
  const picked = new Set(numberList(value));
  const toggle = (n: number) => { const next = new Set(picked); if (next.has(n)) next.delete(n); else next.add(n); onChange(JSON.stringify([...next].sort((a, b) => a - b))); };
  const lines = (exercise.code ?? '').split('\n');
  return <div>
    <p className="muted small">{exercise.bugCount === 1 ? 'Select the one line that causes the bug.' : `Select the ${exercise.bugCount} lines that cause the bug.`} Click a line again to deselect it.</p>
    <div className="spot-code" role="group" aria-label="Code lines">
      {lines.map((line, i) => <button key={i} type="button" className={`spot-line${picked.has(i + 1) ? ' picked' : ''}`} disabled={disabled || !line.trim()}
        aria-pressed={picked.has(i + 1)} aria-label={`Line ${i + 1}: ${line.trim() || 'blank'}`} onClick={() => toggle(i + 1)}>
        <span className="line-no" aria-hidden="true">{i + 1}</span><code>{line || ' '}</code>
      </button>)}
    </div>
  </div>;
}

function Match({ exercise, value, onChange, disabled }: InputProps) {
  const values = matchValues(exercise, value);
  const set = (i: number, choice: string) => onChange(JSON.stringify(values.map((v, j) => (j === i ? choice : v))));
  return <div className="match-grid">
    {(exercise.left ?? []).map((left, i) => <div key={left} className="match-row">
      <label className="match-left" htmlFor={`match-${exercise.id}-${i}`}><Markdown source={left} /></label>
      <select id={`match-${exercise.id}-${i}`} className="text-input" value={values[i]} disabled={disabled} onChange={(e) => set(i, e.target.value)}>
        <option value="">Choose…</option>
        {(exercise.right ?? []).map((right) => <option key={right} value={right}>{right}{values.includes(right) && values[i] !== right ? ' (used)' : ''}</option>)}
      </select>
    </div>)}
  </div>;
}

function Flashcard({ exercise, disabled, onRate }: InputProps & { onRate: (rating: string) => void }) {
  const [flipped, setFlipped] = useState(false);
  return <div className="flashcard">
    {!flipped ? <button type="button" className="btn secondary flip-btn" onClick={() => setFlipped(true)}>Show answer</button> : <>
      <div className="flashcard-back" aria-live="polite"><p className="eyebrow">Answer</p><Markdown source={exercise.back ?? ''} /></div>
      <div className="rating-row" role="group" aria-label="How well did you recall it?">
        <span className="muted small">How well did you recall it?</span>
        <button type="button" className="btn secondary" disabled={disabled} onClick={() => onRate('again')}>Again</button>
        <button type="button" className="btn primary" disabled={disabled} onClick={() => onRate('good')}>Got it</button>
        <button type="button" className="btn secondary" disabled={disabled} onClick={() => onRate('easy')}>Easy</button>
      </div>
    </>}
    {!flipped && <p className="muted small">Say or write your answer first. Retrieval works best when you commit before you look.</p>}
  </div>;
}

function Steps({ exercise, value, onChange, disabled }: InputProps) {
  const steps = exercise.steps ?? [];
  const answers = stepValues(exercise, value);
  // Restore progress: every step through the first unanswered checkpoint is visible.
  const firstOpen = steps.findIndex((s, i) => s.options && answers[i] === null);
  const [shown, setShown] = useState(() => (firstOpen < 0 ? steps.length : firstOpen + 1));
  const answer = (i: number, choice: number) => onChange(JSON.stringify(answers.map((v, j) => (j === i ? choice : v))));
  return <ol className="worked-steps">
    {steps.slice(0, shown).map((step, i) => {
      const locked = i < shown - 1;
      return <li key={i} className="worked-step">
        <p className="eyebrow">Step {i + 1} of {steps.length}</p>
        <Markdown source={step.text} />
        {step.options && <fieldset className="quiz-options checkpoint"><legend><Markdown source={step.question ?? ''} /></legend>
          {step.options.map((opt, j) => <label key={j} className={`quiz-opt ${answers[i] === j ? 'picked' : ''}`}>
            <input type="radio" name={`${exercise.id}-step-${i}`} checked={answers[i] === j} disabled={disabled || locked} onChange={() => answer(i, j)} />
            <Markdown source={opt} />
          </label>)}
        </fieldset>}
        {i === shown - 1 && i < steps.length - 1 && <button type="button" className="btn secondary" disabled={!!step.options && answers[i] === null}
          onClick={() => setShown((n) => n + 1)}>{step.options ? 'Lock in and see the next step →' : 'Next step →'}</button>}
      </li>;
    })}
    {shown >= steps.length && <li className="muted small worked-done">You have seen every step. Submit to check your checkpoint predictions.</li>}
  </ol>;
}
