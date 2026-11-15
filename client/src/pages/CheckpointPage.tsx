import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, errMsg, type CheckpointResult, type CheckpointSummary, type PracticeSet } from '../api';
import { PracticeSession } from '../components/PracticeSession';
import { useTitle } from '../title';
import '../components/key-ideas.css';
import './practice.css';

const OUTCOME: Record<'passed' | 'missed' | 'skipped', { mark: string; label: string }> = {
  passed: { mark: '✓', label: 'passed' }, missed: { mark: '✗', label: 'missed: back in your reviews soon' }, skipped: { mark: '–', label: 'skipped' },
};

/**
 * Section checkpoint (wave 16): a cumulative, one-try check over the key ideas of one track taught so far. The server
 * picks the items and scores the first answer to each; this page only starts it, runs it and shows the result.
 */
export function CheckpointPage() {
  const { track = '' } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [summary, setSummary] = useState<CheckpointSummary | null>(null);
  const [set, setSet] = useState<PracticeSet | null>(null);
  const [result, setResult] = useState<CheckpointResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useTitle(summary ? `Checkpoint · ${summary.title}` : 'Checkpoint');

  useEffect(() => {
    let cancelled = false;
    api.checkpoints().then((list) => {
      if (cancelled) return;
      const found = list.find((s) => s.track === track) ?? null;
      setSummary(found);
      if (!found) setError('There is no checkpoint for this section.');
      else if (params.get('start') === '1' && found.available) void start();
    }).catch((e) => { if (!cancelled) setError(errMsg(e)); });
    return () => { cancelled = true; };
  }, [track]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = async () => {
    setBusy(true); setError(''); setResult(null);
    try { setSet(await api.startCheckpoint(track)); } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  };
  const finish = async () => {
    try { setResult(await api.finishCheckpoint(track)); } catch (e) { setError(errMsg(e)); }
  };

  if (set && set.items.length) {
    return <PracticeSession key={set.items.map((i) => i.exercise.id).join(',')} set={set} mode="any" exitLabel="Back to key ideas"
      onExit={() => navigate('/progress/key-ideas')} onFinished={() => void finish()}
      breadcrumb={<p className="breadcrumb"><Link to="/">Today</Link> / <Link to="/progress/key-ideas">Key ideas</Link> / Checkpoint</p>}
      afterSummary={() => <CheckpointReport result={result} error={error} />} />;
  }

  return <div className="practice-page">
    <p className="breadcrumb"><Link to="/">Today</Link> / <Link to="/progress/key-ideas">Key ideas</Link> / Checkpoint</p>
    <h1>{summary ? `Checkpoint: ${summary.title}` : 'Checkpoint'}</h1>
    {error && <p className="error" role="alert">{error}</p>}
    {summary && <section className="surface-card">
      <p>A one-try check over the key ideas of this section that you have been taught so far: 8 to 12 questions, mostly code, output, fill-in and Parsons, at most two per idea. No hints, and no right-or-wrong until the end.</p>
      <p className="muted small">{summary.ideasTaught} of {summary.ideasTotal} ideas taught{summary.last ? ` · last taken ${new Date(summary.last.takenAt).toLocaleDateString()}, ${summary.last.passed}/${summary.last.total}` : ' · never taken'}.
        A missed idea goes back into your review queue; nothing is tested out automatically.</p>
      {summary.available
        ? <button type="button" className="btn primary" disabled={busy} onClick={() => void start()}>{busy ? 'Picking questions…' : 'Start the checkpoint'}</button>
        : <p>Available once at least 4 of this section's key ideas are taught. <Link to="/progress/key-ideas">See the key ideas →</Link></p>}
    </section>}
  </div>;
}

function CheckpointReport({ result, error }: { result: CheckpointResult | null; error: string }) {
  if (error) return <p className="error" role="alert">The result could not be saved: {error}</p>;
  if (!result) return <p className="muted" role="status">Scoring your answers…</p>;
  return <div className="checkpoint-result">
    <p><strong>{result.passed} of {result.total}</strong> passed first try ({Math.round(result.score * 100)}%).</p>
    <h2>By key idea</h2>
    <ul className="checkpoint-ideas">
      {result.ideas.map((idea) => <li key={idea.id} className={idea.outcome}>
        <span className="mark" aria-hidden="true">{OUTCOME[idea.outcome].mark}</span>
        <strong>{idea.title}</strong> <span className="muted small">{idea.passed}/{idea.items} · {OUTCOME[idea.outcome].label}</span>
        {idea.skillCheckUrl && <> · <Link className="small" to={idea.skillCheckUrl}>You know this already: try that course's skill check →</Link></>}
      </li>)}
    </ul>
    <details>
      <summary>Every question</summary>
      <ul className="checkpoint-ideas">
        {result.items.map((item) => <li key={item.exerciseId} className={item.outcome}>
          <span className="mark" aria-hidden="true">{OUTCOME[item.outcome].mark}</span>
          <Link to={item.url}>{item.title}</Link> <span className="muted small">{item.outcome}</span>
        </li>)}
      </ul>
    </details>
  </div>;
}
