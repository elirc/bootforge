import { useState } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { api, type GradeResult, type PublicExercise } from '../api';
import { Markdown } from '../md';
import { useStats } from '../App';

const DIFF = { 1: '●', 2: '●●', 3: '●●●' } as const;

export function ExercisePanel({
  exercise,
  onSolved,
  onNext,
}: {
  exercise: PublicExercise;
  onSolved: () => void;
  onNext?: () => void;
}) {
  const { refresh } = useStats();
  const [code, setCode] = useState(exercise.starter ?? '');
  const [quizPick, setQuizPick] = useState<number | null>(null);
  const [outputAnswer, setOutputAnswer] = useState('');
  const [result, setResult] = useState<GradeResult | null>(null);
  const [runOut, setRunOut] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hintsShown, setHintsShown] = useState(0);
  const [revealed, setRevealed] = useState<{ solution: string; explanation: string } | null>(null);

  const solved = exercise.status === 'solved' || result?.pass === true;

  async function submit() {
    setBusy(true);
    setRunOut(null);
    try {
      let r: GradeResult;
      if (exercise.type === 'code') r = await api.grade(exercise.id, code);
      else if (exercise.type === 'quiz') {
        if (quizPick === null) return;
        r = await api.gradeQuiz(exercise.id, quizPick);
      } else r = await api.gradeOutput(exercise.id, outputAnswer);
      setResult(r);
      if (r.pass) {
        onSolved();
        refresh();
      }
    } catch (e) {
      setResult({
        pass: false,
        results: [{ name: 'request', pass: false, message: String(e) }],
        xpAwarded: 0,
      });
    } finally {
      setBusy(false);
    }
  }

  async function runCode() {
    setBusy(true);
    try {
      const r = await api.run(code, exercise.language ?? 'js');
      setRunOut(
        (r.stdout || '') +
          (r.stderr ? `\n[stderr] ${r.stderr}` : '') +
          (r.timedOut ? '\n[timed out]' : '') || '(no output)'
      );
    } finally {
      setBusy(false);
    }
  }

  async function reveal() {
    const r = await api.reveal(exercise.id);
    setRevealed(r);
  }

  return (
    <div className="ex-panel">
      <div className="ex-head">
        <h3>{exercise.title}</h3>
        <span className={`diff d${exercise.difficulty}`} title={`Difficulty ${exercise.difficulty}`}>
          {DIFF[exercise.difficulty]}
        </span>
        <span className="xp-badge">{exercise.xp} XP</span>
        {solved && <span className="solved-badge">Solved</span>}
      </div>
      <Markdown source={exercise.prompt} className="ex-prompt" />

      {exercise.type === 'code' && (
        <>
          <CodeMirror
            value={code}
            onChange={setCode}
            theme="dark"
            height="auto"
            minHeight="180px"
            extensions={[javascript({ typescript: exercise.language === 'ts' })]}
            basicSetup={{ lineNumbers: true, tabSize: 2 }}
          />
          {exercise.testNames && exercise.testNames.length > 0 && !result && (
            <details className="test-list">
              <summary>{exercise.testNames.length} checks</summary>
              <ul>
                {exercise.testNames.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}

      {exercise.type === 'quiz' && (
        <div className="quiz-options">
          {exercise.options?.map((opt, i) => (
            <label key={i} className={`quiz-opt ${quizPick === i ? 'picked' : ''}`}>
              <input
                type="radio"
                name={exercise.id}
                checked={quizPick === i}
                onChange={() => setQuizPick(i)}
              />
              <Markdown source={opt} />
            </label>
          ))}
        </div>
      )}

      {exercise.type === 'output' && (
        <>
          <pre className="code-display">
            <code>{exercise.code}</code>
          </pre>
          <p className="muted small">What does this print? (exact output, one line per console.log)</p>
          <textarea
            className="output-input"
            rows={4}
            value={outputAnswer}
            onChange={(e) => setOutputAnswer(e.target.value)}
            placeholder="Predicted output…"
            spellCheck={false}
          />
        </>
      )}

      <div className="ex-actions">
        {exercise.type === 'code' && (
          <button onClick={runCode} disabled={busy} className="btn secondary">
            Run
          </button>
        )}
        <button
          onClick={submit}
          disabled={busy || (exercise.type === 'quiz' && quizPick === null)}
          className="btn primary"
        >
          {busy ? 'Grading…' : 'Submit'}
        </button>
        {hintsShown < exercise.hints.length && (
          <button onClick={() => setHintsShown(hintsShown + 1)} className="btn ghost">
            Hint ({exercise.hints.length - hintsShown} left)
          </button>
        )}
        {!solved && !revealed && (
          <button onClick={reveal} className="btn ghost danger">
            Give up — show solution
          </button>
        )}
        {solved && onNext && (
          <button onClick={onNext} className="btn primary">
            Next →
          </button>
        )}
      </div>

      {exercise.hints.slice(0, hintsShown).map((h, i) => (
        <div key={i} className="hint">
          <Markdown source={h} />
        </div>
      ))}

      {runOut !== null && (
        <pre className="run-output">
          <code>{runOut}</code>
        </pre>
      )}

      {result && (
        <div className={`grade-result ${result.pass ? 'pass' : 'fail'}`}>
          <strong>
            {result.pass
              ? result.xpAwarded > 0
                ? `Passed! +${result.xpAwarded} XP`
                : 'Passed! (no XP — solution was revealed or already solved)'
              : 'Not yet.'}
          </strong>
          <ul>
            {result.results.map((r, i) => (
              <li key={i} className={r.pass ? 'pass' : 'fail'}>
                {r.pass ? '✓' : '✗'} {r.name}
                {r.message && <span className="fail-msg"> — {r.message}</span>}
              </li>
            ))}
          </ul>
          {result.pass && result.explanation && (
            <div className="explanation">
              <h4>Why this works</h4>
              <Markdown source={result.explanation} />
              {result.solution && (
                <details>
                  <summary>Reference solution</summary>
                  <pre className="code-display">
                    <code>{result.solution}</code>
                  </pre>
                </details>
              )}
            </div>
          )}
        </div>
      )}

      {revealed && (
        <div className="grade-result fail">
          <h4>Solution</h4>
          <pre className="code-display">
            <code>{revealed.solution}</code>
          </pre>
          <Markdown source={revealed.explanation} />
        </div>
      )}
    </div>
  );
}
