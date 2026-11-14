import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  errMsg, mockApi, type DiagramGraph, type MockCaseSummary, type MockFrameworkPhase, type MockGrade, type MockPlan, type MockPublicCase,
  type MockReveal, type MockScore, type MockSessionSummary, type MockSubmission,
} from '../api';
import { GraphEditor, GraphView, emptyGraph } from '../components/DiagramEditor';
import { useTitle } from '../title';
import './mock.css';

// m-mock (wave 15): mock interview mode. Pick a case, run a timed 45- or 25-minute mock with a clarifying-question
// menu, phase budgets, injected follow-ups and a redirect, then reveal the model answer, self-grade against the
// Mid/Senior rubric, and compare a mid and a senior answer. Audio recordings stay in this tab only.

type Framework = { phases: MockFrameworkPhase[]; overBudget: string };
type RunData = { case: MockPublicCase; plan: MockPlan; framework: Framework };
type Result = {
  id: number; title: string; caseId: string; minutes: number; finishedAt: string | null;
  answer: MockSubmission; score: MockScore; reveal: MockReveal; case: MockPublicCase; plan: MockPlan; grade: MockGrade | null;
};

const clock = (sec: number) => { const s = Math.max(0, Math.round(Math.abs(sec))); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const minutesText = (sec: number) => { const m = Math.round(sec / 60); return m ? `${m} min` : `${Math.round(sec)} s`; };
const LEVEL: Record<string, string> = { senior: 'Senior bar', mid: 'Mid bar', 'not-yet': 'Below the Mid bar' };
const phaseAtTime = (plan: MockPlan, sec: number) => plan.phases.findIndex((p) => sec >= p.start && sec < p.end);
const dateText = (iso: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '');

export function MockPage() {
  const [params, setParams] = useSearchParams();
  const sessionParam = Number(params.get('session')) || null;
  const [run, setRun] = useState<RunData | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useTitle(run ? `Mock: ${run.case.title}` : result ? `Mock review: ${result.title}` : 'Mock interview');

  useEffect(() => {
    if (!sessionParam || result?.id === sessionParam) return;
    setError('');
    mockApi.session(sessionParam).then((s) => setResult({ id: s.id, title: s.title, caseId: s.caseId, minutes: s.minutes, finishedAt: s.finishedAt, answer: s.answer, score: s.score, reveal: s.reveal, case: s.case, plan: s.plan, grade: s.grade }))
      .catch((e) => setError(errMsg(e)));
  }, [sessionParam, result?.id]);

  const start = async (caseId: string, minutes: number) => {
    setBusy(true); setError('');
    try { setRun(await mockApi.start(caseId, minutes)); setResult(null); window.scrollTo(0, 0); }
    catch (e) { setError(errMsg(e)); }
    finally { setBusy(false); }
  };
  const finish = async (submission: MockSubmission) => {
    const saved = await mockApi.finish(submission);
    setResult({ id: saved.id, title: run!.case.title, caseId: submission.caseId, minutes: submission.minutes, finishedAt: new Date().toISOString(), answer: submission, score: saved.score, reveal: saved.reveal, case: run!.case, plan: run!.plan, grade: null });
    setRun(null);
    setParams({ session: String(saved.id) }, { replace: true });
    window.scrollTo(0, 0);
  };
  const back = () => { setResult(null); setRun(null); setParams({}, { replace: true }); };

  return <div className="mock-page">
    {error && <p className="error" role="alert">{error}</p>}
    {run ? <MockRun key={`${run.case.id}-${run.plan.seed}-${run.plan.minutes}`} data={run} onFinish={finish} onQuit={() => setRun(null)} />
      : result ? <MockResult result={result} onBack={back} onGraded={(grade) => setResult({ ...result, grade })} />
      : sessionParam ? <p className="muted" role="status">Loading the mock…</p>
      : <MockPicker busy={busy} onStart={start} onOpen={(id) => setParams({ session: String(id) })} />}
  </div>;
}

// ---------- picking a case ----------

function MockPicker({ busy, onStart, onOpen }: { busy: boolean; onStart: (caseId: string, minutes: number) => void; onOpen: (id: number) => void }) {
  const [data, setData] = useState<{ cases: MockCaseSummary[]; framework: Framework } | null>(null);
  const [history, setHistory] = useState<MockSessionSummary[]>([]);
  // null = each case on its own clock (45 minutes, 25 for a mid-level round); 45 or 25 = every case at that length.
  const [minutes, setMinutes] = useState<number | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    mockApi.cases().then(setData).catch((e) => setError(errMsg(e)));
    mockApi.history().then(setHistory).catch(() => setHistory([]));
  }, []);
  return <>
    <header className="mock-head">
      <p className="eyebrow">Practice</p>
      <h1>Mock interview</h1>
      <p className="mock-lede">A timed system design round. Ask clarifying questions from a menu (the interviewer's scripted answers reveal hidden requirements only if you ask), keep notes per phase, draw the design, and answer the follow-ups the interviewer injects. Then the model answer and the Mid/Senior rubric are revealed and you grade yourself.</p>
    </header>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="mock-length" role="radiogroup" aria-label="Length">
      <span className="field-label">Length</span>
      {[null, 45, 25].map((m) => <label key={m ?? 'case'} className={`mock-pill${minutes === m ? ' on' : ''}`}>
        <input type="radio" name="mock-length" checked={minutes === m} onChange={() => setMinutes(m)} /> {m === null ? "The case's length" : `${m} minutes${m === 25 ? ' (short)' : ''}`}
      </label>)}
    </div>
    {data && <p className="muted small">Phases: {data.framework.phases.map((p) => `${p.title} ${minutes === 25 ? p.short : minutes === 45 ? p.minutes : `${p.minutes}/${p.short}`}`).join(' · ')} min{minutes === null ? ' (full loop / 25-minute round)' : ''}.</p>}
    {!data && !error && <p className="muted" role="status">Loading cases…</p>}
    <ul className="mock-cases">
      {data?.cases.map((c) => <li key={c.id} className="mock-card">
        <div className="mock-card-head"><h2>{c.title}</h2>{c.sessions > 0 && <span className="mock-badge">{c.sessions} done</span>}</div>
        <p className="mock-card-level small"><span className={`mock-level${c.level === 'mid' ? ' mid' : ''}`}>{c.level === 'mid' ? 'Mid-level round' : 'Full loop'}</span> · {c.minutes ?? 45} min{c.level === 'mid' ? ' · API and data model' : ''}</p>
        <p>{c.summary}</p>
        {c.last && <p className="muted small">Last: {c.last.found}/{c.last.total} hidden requirements found{c.last.level ? ` · ${LEVEL[c.last.level]}` : ' · not graded yet'}</p>}
        <button type="button" className="btn primary" disabled={busy} onClick={() => onStart(c.id, minutes ?? c.minutes ?? 45)}>Start {minutes ?? c.minutes ?? 45}-minute mock</button>
      </li>)}
    </ul>
    <section className="mock-history" aria-labelledby="mock-history-title">
      <h2 id="mock-history-title">Score history</h2>
      {!history.length ? <p className="muted">No mocks yet. Your sessions, hidden requirements found, time per phase and self-grades appear here.</p> :
        <div className="mock-table-wrap"><table className="mock-table">
          <thead><tr><th scope="col">When</th><th scope="col">Case</th><th scope="col">Hidden found</th><th scope="col">Phases on budget</th><th scope="col">Self-grade</th><th scope="col"><span className="visually-hidden">Open</span></th></tr></thead>
          <tbody>{history.map((h) => <tr key={h.id}>
            <td>{dateText(h.finishedAt)}<span className="muted small"> · {h.minutes} min</span></td>
            <td>{h.title}</td>
            <td>{h.found}/{h.total}{h.noise ? <span className="muted small"> · {h.noise} noise</span> : null}</td>
            <td>{h.phases.filter((p) => p.spent > 0 && p.spent <= p.budget * 1.2).length}/{h.phases.length}</td>
            <td>{h.level ? `${LEVEL[h.level]} (${h.mid}/${h.midTotal} mid, ${h.senior}/${h.seniorTotal} senior)` : <span className="muted">not graded</span>}</td>
            <td><button type="button" className="btn ghost" onClick={() => onOpen(h.id)}>Review</button></td>
          </tr>)}</tbody>
        </table></div>}
    </section>
  </>;
}

// ---------- the clock ----------

function useClock() {
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const acc = useRef(0);
  const since = useRef(Date.now());
  useEffect(() => {
    if (paused) return;
    since.current = Date.now();
    const tick = () => setElapsed(Math.floor(acc.current + (Date.now() - since.current) / 1000));
    const timer = window.setInterval(tick, 500);
    return () => { window.clearInterval(timer); acc.current += (Date.now() - since.current) / 1000; };
  }, [paused]);
  return { elapsed, paused, setPaused };
}

// ---------- local audio recording (N-5): never uploaded or stored ----------

function useRecorder() {
  const supported = typeof window !== 'undefined' && typeof window.MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  const [recording, setRecording] = useState<string | null>(null);
  const [clips, setClips] = useState<Record<string, string[]>>({});
  const [error, setError] = useState('');
  const rec = useRef<MediaRecorder | null>(null);
  const urls = useRef<string[]>([]);
  const stop = useCallback(() => { rec.current?.state === 'recording' && rec.current.stop(); }, []);
  const start = async (phase: string) => {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: Blob[] = [];
      const r = new MediaRecorder(stream);
      r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const url = URL.createObjectURL(new Blob(chunks, { type: r.mimeType || 'audio/webm' }));
        urls.current.push(url);
        setClips((c) => ({ ...c, [phase]: [...(c[phase] ?? []), url] }));
        setRecording(null);
      };
      rec.current = r;
      r.start();
      setRecording(phase);
    } catch (e) { setError(e instanceof Error && e.name === 'NotAllowedError' ? 'Microphone access was not allowed.' : 'Recording is not available here.'); }
  };
  useEffect(() => () => { if (rec.current?.state === 'recording') rec.current.stop(); urls.current.forEach((u) => URL.revokeObjectURL(u)); }, []);
  return { supported, recording, clips, error, start, stop };
}

// ---------- running a mock ----------

function MockRun({ data, onFinish, onQuit }: { data: RunData; onFinish: (s: MockSubmission) => Promise<void>; onQuit: () => void }) {
  const { case: mock, plan, framework } = data;
  const phases = plan.phases;
  const total = plan.minutes * 60;
  const { elapsed, paused, setPaused } = useClock();
  const [current, setCurrent] = useState(0);
  const log = useRef<{ id: string; start: number; end: number | null }[]>([{ id: phases[0].id, start: 0, end: null }]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [diagram, setDiagram] = useState<DiagramGraph>(emptyGraph());
  const [asked, setAsked] = useState<{ id: string; at: number }[]>([]);
  const [shown, setShown] = useState<string[]>([]);
  const [eventAnswers, setEventAnswers] = useState<Record<string, string>>({});
  const [announce, setAnnounce] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const recorder = useRecorder();
  const eventRef = useRef<HTMLDivElement>(null);

  // Leaving mid-mock loses the session: ask first.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  // Inject the interviewer's follow-ups and redirect at their set times.
  useEffect(() => {
    const due = plan.events.filter((e) => e.at <= elapsed && !shown.includes(e.id));
    if (!due.length) return;
    setShown((s) => [...s, ...due.map((e) => e.id)]);
    const first = due[0];
    const text = first.kind === 'redirect' ? mock.redirects.find((r) => r.id === first.id)?.say : mock.followUps.find((f) => f.id === first.id)?.ask;
    setAnnounce(`The interviewer interrupts: ${text ?? ''}`);
    window.setTimeout(() => eventRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 50);
  }, [elapsed, plan.events, shown, mock]);

  const spentIn = (i: number) => log.current.filter((l) => l.id === phases[i].id).reduce((s, l) => s + ((l.end ?? elapsed) - l.start), 0);
  const goPhase = (i: number) => {
    if (i === current || i < 0 || i >= phases.length) return;
    const last = log.current[log.current.length - 1];
    last.end = elapsed;
    log.current.push({ id: phases[i].id, start: elapsed, end: null });
    setCurrent(i);
    if (recorder.recording) recorder.stop();
  };
  const ask = (id: string) => { if (!asked.some((a) => a.id === id)) setAsked((a) => [...a, { id, at: elapsed }]); };
  const clockPhase = phaseAtTime(plan, elapsed);
  const budget = phases[current].end - phases[current].start;
  const over = spentIn(current) - budget;
  const timeUp = elapsed >= total;
  const phaseMeta = framework.phases.find((p) => p.id === phases[current].id);

  const submit = async () => {
    if (!timeUp && !window.confirm('Finish the mock now? The model answer is revealed and the session is saved.')) return;
    setSaving(true); setError('');
    const phaseLog = log.current.map((l) => ({ id: l.id, start: l.start, end: l.end ?? elapsed }));
    const events = plan.events.filter((e) => shown.includes(e.id));
    const redirect = events.find((e) => e.kind === 'redirect');
    try {
      recorder.stop();
      await onFinish({
        caseId: mock.id, minutes: plan.minutes, seed: plan.seed, elapsed, asked, phaseLog, notes,
        diagram: diagram.elements.length ? diagram : null,
        followUps: events.filter((e) => e.kind === 'followup').map((e) => ({ id: e.id, answer: eventAnswers[e.id] ?? '' })),
        redirect: redirect ? { id: redirect.id, answer: eventAnswers[redirect.id] ?? '' } : null,
      });
    } catch (e) { setError(errMsg(e)); setSaving(false); }
  };

  const shownEvents = plan.events.filter((e) => shown.includes(e.id));
  return <div className="mock-run">
    <div className="mock-clockbar" aria-label="Mock clock">
      <div className="mock-clock">
        <span className={`mock-time${timeUp ? ' up' : total - elapsed <= 300 ? ' low' : ''}`} role="timer" aria-live="off">
          {timeUp ? `Time is up · ${clock(elapsed - total)} over` : `${clock(total - elapsed)} left`}
        </span>
        <span className="muted small">{clock(elapsed)} elapsed{paused ? ' · paused' : ''}</span>
      </div>
      <ol className="mock-phasebar" aria-label="Phases">
        {phases.map((p, i) => {
          const len = p.end - p.start;
          return <li key={p.id} style={{ flexGrow: len }} className={`${i === current ? 'cur' : ''}${i === clockPhase ? ' clock' : ''}${spentIn(i) > len ? ' over' : ''}`}>
            <button type="button" onClick={() => goPhase(i)} aria-current={i === current ? 'step' : undefined}
              aria-label={`${p.title}, budget ${minutesText(len)}${i === clockPhase ? ', where the clock is' : ''}${i === current ? ', your current phase' : ''}`}>
              <span className="mock-phase-name">{p.title}</span><span className="mock-phase-min">{Math.round(len / 60)}′</span>
            </button>
          </li>;
        })}
      </ol>
      <div className="mock-clock-actions">
        <button type="button" className="btn ghost" onClick={() => setPaused(!paused)}>{paused ? 'Resume' : 'Pause'}</button>
        <button type="button" className="btn primary" disabled={saving} onClick={submit}>{saving ? 'Saving…' : 'Finish and reveal'}</button>
      </div>
    </div>
    <p className="visually-hidden" role="status" aria-live="assertive">{announce}</p>
    {timeUp && <p className="mock-nudge" role="status">Time is up. Wrap up in a sentence or two, then finish to see the reveal.</p>}
    {error && <p className="error" role="alert">{error}</p>}

    <div className="mock-grid">
      <div className="mock-main">
        <section className="mock-prompt surface-card" aria-labelledby="mock-prompt-title">
          <p className="eyebrow" id="mock-prompt-title">The prompt · {mock.title}{mock.level === 'mid' ? ' · mid-level round' : ''}</p>
          <p className="mock-quote"><strong>Interviewer:</strong> "{mock.prompt}"</p>
          <p className="small mock-jump"><a href="#mock-clarify-title">Ask clarifying questions</a></p>
        </section>

        {shownEvents.length > 0 && <div ref={eventRef} className="mock-events">
          {[...shownEvents].reverse().map((e) => {
            const text = e.kind === 'redirect' ? mock.redirects.find((r) => r.id === e.id)?.say : mock.followUps.find((f) => f.id === e.id)?.ask;
            return <section key={e.id} className={`mock-event ${e.kind}`} aria-label={e.kind === 'redirect' ? 'Interviewer redirect' : 'Interviewer follow-up'}>
              <p className="eyebrow">{e.kind === 'redirect' ? 'Redirect' : 'Follow-up'} · at {clock(e.at)}</p>
              <p className="mock-quote"><strong>Interviewer:</strong> "{text}"</p>
              <label className="field-label" htmlFor={`ev-${e.id}`}>Your answer (key points)</label>
              <textarea id={`ev-${e.id}`} className="text-input mock-notes small-notes" rows={4} value={eventAnswers[e.id] ?? ''}
                onChange={(ev) => setEventAnswers((a) => ({ ...a, [e.id]: ev.target.value }))} />
            </section>;
          })}
        </div>}

        <section className="mock-phase surface-card" aria-labelledby="mock-phase-title">
          <div className="mock-phase-head">
            <h2 id="mock-phase-title">{phases[current].title}</h2>
            <span className="muted small">{minutesText(spentIn(current))} of {minutesText(budget)}</span>
          </div>
          <p className="mock-phase-prompt">{phases[current].prompt}</p>
          {over > 0 && current < phases.length - 1 && <p className="mock-nudge" role="status">
            {framework.overBudget.replace('{phase}', phases[current].title.toLowerCase())}{' '}
            <button type="button" className="link-button" onClick={() => goPhase(current + 1)}>Move to {phases[current + 1].title}</button>
          </p>}
          <label className="field-label" htmlFor={`notes-${phases[current].id}`}>Notes for {phases[current].title.toLowerCase()} <span className="muted small">({phaseMeta?.notes})</span></label>
          <textarea id={`notes-${phases[current].id}`} className="text-input mock-notes" rows={8} value={notes[phases[current].id] ?? ''}
            onChange={(e) => setNotes((n) => ({ ...n, [phases[current].id]: e.target.value }))} />
          <div className="mock-phase-nav">
            <button type="button" className="btn secondary" disabled={current === 0} onClick={() => goPhase(current - 1)}>← {current > 0 ? phases[current - 1].title : 'Back'}</button>
            {current < phases.length - 1 && <button type="button" className="btn primary" onClick={() => goPhase(current + 1)}>Next: {phases[current + 1].title} →</button>}
          </div>
          {recorder.supported ? <div className="mock-rec">
            <span className="field-label">Speak it aloud <span className="muted small">(optional; the recording stays in this tab and is never uploaded or saved)</span></span>
            {recorder.recording === phases[current].id
              ? <button type="button" className="btn secondary rec-on" onClick={recorder.stop}>■ Stop recording</button>
              : <button type="button" className="btn secondary" disabled={!!recorder.recording} onClick={() => recorder.start(phases[current].id)}>● Record this phase</button>}
            {recorder.error && <p className="error small">{recorder.error}</p>}
            {(recorder.clips[phases[current].id] ?? []).map((url, i) => <audio key={url} controls src={url} aria-label={`Recording ${i + 1} of ${phases[current].title}`} />)}
          </div> : <p className="muted small">Audio recording is not supported in this browser.</p>}
        </section>

        <section className="mock-diagram surface-card" aria-labelledby="mock-diagram-title">
          <h2 id="mock-diagram-title">Diagram</h2>
          <p className="muted small">Draw the write and read paths during the high-level phase; keep refining it in the deep dive.</p>
          <GraphEditor graph={diagram} onChange={setDiagram} label="Your mock design" />
        </section>
      </div>

      <aside className="mock-side">
        <section className="surface-card mock-clarify" aria-labelledby="mock-clarify-title">
          <h2 id="mock-clarify-title">Ask the interviewer</h2>
          <p className="muted small">Pick the questions you would ask. Some change the design; some change nothing. {clockPhase > 0 ? 'Questions asked now count as late.' : ''}</p>
          <ul className="mock-qs">
            {mock.clarify.map((q) => {
              const a = asked.find((x) => x.id === q.id);
              return <li key={q.id} className={a ? 'asked' : ''}>
                {a ? <div className="mock-qa">
                  <p className="mock-q"><span className="visually-hidden">You asked: </span>{q.q} <span className="muted small">({clock(a.at)})</span></p>
                  <p className="mock-a"><strong>Interviewer:</strong> {q.a}</p>
                </div> : <button type="button" className="mock-ask" onClick={() => ask(q.id)}>{q.q}</button>}
              </li>;
            })}
          </ul>
        </section>
        <section className="surface-card mock-help">
          <h2>How it works</h2>
          <ul className="small">
            <li>Phases are a compass: move on with "Next", go back any time.</li>
            <li>The interviewer will interrupt during the deep dive and at wrap-up. Answer in the box that appears.</li>
            <li>When you finish, you see which hidden requirements you surfaced, your time per phase, and the model answer.</li>
          </ul>
          <button type="button" className="btn ghost" onClick={() => { if (window.confirm('Leave this mock? Nothing is saved.')) onQuit(); }}>Abandon mock</button>
        </section>
      </aside>
    </div>
  </div>;
}

// ---------- the reveal ----------

function MockResult({ result, onBack, onGraded }: { result: Result; onBack: () => void; onGraded: (g: MockGrade) => void }) {
  const { score, reveal, answer, plan } = result;
  const [ticks, setTicks] = useState<string[]>(result.grade?.rubric ?? []);
  const [deltas, setDeltas] = useState<string[]>(result.grade?.deltas ?? []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const nav = score.navigation;
  const toggle = (list: string[], set: (v: string[]) => void, id: string) => set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const save = async () => {
    setSaving(true); setError('');
    try { onGraded(await mockApi.grade(result.id, ticks, deltas)); }
    catch (e) { setError(errMsg(e)); }
    finally { setSaving(false); }
  };
  const events = plan.events.filter((e) => e.kind === 'redirect' ? answer.redirect?.id === e.id : answer.followUps.some((f) => f.id === e.id));
  const grade = result.grade;
  const contrastItem = (id: string) => grade?.contrast.items.find((i) => i.id === id);
  const lessonUrl = `/lesson/${reveal.source.course}/${reveal.source.module}/${reveal.source.lesson}`;

  return <div className="mock-result">
    <header className="mock-head">
      <p className="eyebrow">Mock review · {result.minutes} minutes{result.finishedAt ? ` · ${dateText(result.finishedAt)}` : ''}</p>
      <h1>{result.title}</h1>
      <p><button type="button" className="btn secondary" onClick={onBack}>← All cases</button></p>
    </header>

    <section className="mock-stats" aria-label="Summary">
      <div className="mock-stat"><span className="mock-stat-num">{nav.found}/{nav.total}</span><span className="muted small">hidden requirements found</span></div>
      <div className="mock-stat"><span className="mock-stat-num">{nav.asked}</span><span className="muted small">questions asked{nav.noise ? ` (${nav.noise} changed nothing)` : ''}{nav.late ? `, ${nav.late} late` : ''}</span></div>
      <div className="mock-stat"><span className="mock-stat-num">{clock(answer.elapsed)}</span><span className="muted small">total time</span></div>
      <div className="mock-stat"><span className="mock-stat-num">{score.followUpsAnswered}/{events.length}</span><span className="muted small">interruptions answered</span></div>
    </section>

    <section className="surface-card" aria-labelledby="r-hidden">
      <h2 id="r-hidden">Hidden requirements</h2>
      <ul className="mock-hidden">
        {nav.hidden.map((h) => {
          const askedBy = reveal.hidden.find((x) => x.id === h.id)?.askedBy ?? [];
          return <li key={h.id} className={h.found ? 'found' : 'missed'}>
            <span className="mock-mark" aria-hidden="true">{h.found ? '✓' : '✗'}</span>
            <div><p className="mock-hidden-text"><span className="visually-hidden">{h.found ? 'Found: ' : 'Missed: '}</span>{h.text}{h.found && h.at !== null ? <span className="muted small"> · found at {clock(h.at)}</span> : null}</p>
              {!h.found && askedBy.length > 0 && <p className="muted small">The question that surfaces it: "{askedBy[0]}"</p>}</div>
          </li>;
        })}
      </ul>
      {!nav.numbers && <p className="muted small">You never asked for the numbers. The interviewer would have given: {reveal.numbers}</p>}
      {nav.numbers && <p className="small"><strong>Numbers:</strong> {reveal.numbers}</p>}
    </section>

    <section className="surface-card" aria-labelledby="r-time">
      <h2 id="r-time">Time per phase</h2>
      <div className="mock-table-wrap"><table className="mock-table">
        <thead><tr><th scope="col">Phase</th><th scope="col">Budget</th><th scope="col">Spent</th><th scope="col"><span className="visually-hidden">Compared with the budget</span></th></tr></thead>
        <tbody>{score.phases.map((p) => <tr key={p.id} className={p.spent > p.budget * 1.2 ? 'over' : p.spent === 0 ? 'skipped' : ''}>
          <td>{p.title}</td><td>{minutesText(p.budget)}</td><td>{p.spent ? clock(p.spent) : '—'}</td>
          <td><span className="mock-bar" aria-hidden="true"><span style={{ width: `${Math.min(100, (p.spent / Math.max(1, p.budget)) * 50)}%` }} /></span>
            <span className="small muted">{p.spent === 0 ? 'skipped' : p.spent > p.budget * 1.2 ? `${minutesText(p.over)} over` : 'on budget'}</span></td>
        </tr>)}</tbody>
      </table></div>
    </section>

    <section className="surface-card" aria-labelledby="r-answer">
      <h2 id="r-answer">Your answer and the model answer</h2>
      <div className="mock-compare">
        <div>
          <h3>Your notes</h3>
          {plan.phases.filter((p) => answer.notes[p.id]?.trim()).map((p) => <div key={p.id} className="mock-note"><p className="eyebrow">{p.title}</p><p className="mock-pre">{answer.notes[p.id]}</p></div>)}
          {!plan.phases.some((p) => answer.notes[p.id]?.trim()) && <p className="muted">No notes were written.</p>}
          {answer.diagram && <div className="mock-note"><p className="eyebrow">Your diagram</p><div className="dg-canvas"><GraphView graph={answer.diagram} label="Your mock design" /></div></div>}
          {score.diagram && <div className="mock-note"><p className="eyebrow">Diagram hints (not graded)</p>
            <ul className="mock-checks">{score.diagram.map((c) => <li key={c.name} className={c.pass ? 'pass' : 'fail'}><span aria-hidden="true">{c.pass ? '✓' : '○'}</span> {c.name}{!c.pass && c.message ? <span className="muted small"> · {c.message}</span> : null}</li>)}</ul></div>}
        </div>
        <div>
          <h3>Model answer</h3>
          {reveal.modelAnswer.map((s, i) => <div key={i} className="mock-note">{s.title && <p className="eyebrow">{s.title}</p>}<p className="mock-pre">{s.text}</p></div>)}
        </div>
      </div>
    </section>

    {events.length > 0 && <section className="surface-card" aria-labelledby="r-events">
      <h2 id="r-events">The interruptions</h2>
      {events.map((e) => {
        const fu = e.kind === 'followup' ? reveal.followUps.find((f) => f.id === e.id) : null;
        const rd = e.kind === 'redirect' ? reveal.redirects.find((r) => r.id === e.id) : null;
        const mine = e.kind === 'redirect' ? answer.redirect?.answer : answer.followUps.find((f) => f.id === e.id)?.answer;
        return <div key={e.id} className="mock-event-review">
          <p className="eyebrow">{e.kind === 'redirect' ? 'Redirect' : `Follow-up · ${fu?.structureTitle ?? ''}`}</p>
          <p className="mock-quote">"{fu?.ask ?? rd?.say}"</p>
          <div className="mock-compare">
            <div><h3>Your answer</h3><p className="mock-pre">{mine?.trim() || <span className="muted">(no answer)</span>}</p>
              {fu && fu.steps.length > 0 && <><h4>The answer structure</h4><ol className="small">{fu.steps.map((s) => <li key={s}>{s}</li>)}</ol></>}</div>
            <div><h3>What a strong answer covers</h3><ul className="small">{(fu?.lookFor ?? rd?.lookFor ?? []).map((l) => <li key={l}>{l}</li>)}</ul>
              <h4>Model answer</h4><p className="mock-pre">{fu?.model ?? rd?.model}</p></div>
          </div>
        </div>;
      })}
    </section>}

    <section className="surface-card" aria-labelledby="r-grade">
      <h2 id="r-grade">Grade yourself</h2>
      <p className="muted small">Tick what your answer actually did, comparing it with the model. Every Mid bar item is a solid mid-level answer; the Senior bar also needs most Senior items.</p>
      {(['mid', 'senior'] as const).map((level) => <fieldset key={level} className="mock-rubric">
        <legend>{level === 'mid' ? 'Mid bar' : 'Senior bar'}</legend>
        {reveal.rubric.filter((r) => r.level === level).map((r) => <label key={r.id} className="mock-check">
          <input type="checkbox" checked={ticks.includes(r.id)} onChange={() => toggle(ticks, setTicks, r.id)} /> {r.label}
        </label>)}
      </fieldset>)}

      <h3>Contrasting cases</h3>
      <p className="muted small">Both answers below pass. Read them side by side, then mark each statement that only the senior answer makes.</p>
      <div className="mock-compare">
        <div><h4>A mid-level answer</h4><p className="mock-pre">{reveal.contrast.mid}</p></div>
        <div><h4>A senior answer</h4><p className="mock-pre">{reveal.contrast.senior}</p></div>
      </div>
      <fieldset className="mock-rubric">
        <legend>Only the senior answer…</legend>
        {reveal.contrast.deltas.map((d) => {
          const item = contrastItem(d.id);
          return <div key={d.id} className={`mock-delta${item ? (item.correct ? ' right' : ' wrong') : ''}`}>
            <label className="mock-check"><input type="checkbox" checked={deltas.includes(d.id)} onChange={() => toggle(deltas, setDeltas, d.id)} /> {d.text}</label>
            {item && <p className="small mock-why"><span aria-hidden="true">{item.correct ? '✓' : '✗'}</span> <span className="visually-hidden">{item.correct ? 'Correct.' : 'Not quite.'}</span> {item.senior ? 'Senior only.' : 'Both answers do this.'} {item.why}</p>}
          </div>;
        })}
      </fieldset>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="mock-save">
        <button type="button" className="btn primary" disabled={saving} onClick={save}>{saving ? 'Saving…' : grade ? 'Update self-grade' : 'Save self-grade'}</button>
        {grade && <p className="mock-verdict" role="status"><strong>{LEVEL[grade.level]}</strong> · {grade.mid}/{grade.midTotal} mid, {grade.senior}/{grade.seniorTotal} senior · contrast {grade.contrast.correct}/{grade.contrast.total}</p>}
      </div>
    </section>

    <details className="surface-card mock-more">
      <summary>Mid versus senior, and common mistakes</summary>
      {reveal.midSenior.length > 0 && <div className="mock-table-wrap"><table className="mock-table">
        <thead><tr><th scope="col">A mid answer says</th><th scope="col">A senior answer adds</th></tr></thead>
        <tbody>{reveal.midSenior.map((r, i) => <tr key={i}><td>{r.mid}</td><td>{r.senior}</td></tr>)}</tbody>
      </table></div>}
      {reveal.mistakes.length > 0 && <><h3>Common mistakes</h3><ul>{reveal.mistakes.map((m) => <li key={m}>{m}</li>)}</ul></>}
      <p className="small"><Link to={lessonUrl}>Study this case in its lesson</Link></p>
    </details>
  </div>;
}
