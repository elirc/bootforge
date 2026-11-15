import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import CodeMirror, { EditorView, keymap, Prec } from '@uiw/react-codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { api, errMsg, type FileTree, type WorkspaceRunResult, type WorkspaceSummary, type WorkspaceView } from '../api';
import { Markdown } from '../md';
import { useStats } from '../App';
import { useTheme } from '../theme';
import { useTitle } from '../title';
import './workspace.css';

const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const PATH_RE = /^(?!.*\.\.)(?!test\/)(?!\/)[A-Za-z0-9_\-./]{1,120}\.(?:js|mjs|ts|json|md)$/;

/** /projects: every project workspace with its milestone progress. */
export function WorkspacesPage() {
  useTitle('Projects');
  const [list, setList] = useState<WorkspaceSummary[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { api.workspaces().then(setList).catch((e) => setError(errMsg(e))); }, []);
  return <div className="workspaces">
    <h1>Projects</h1>
    <p className="muted">Multi-file projects built one milestone at a time. Each milestone runs its own tests plus every earlier milestone's, some of them hidden; the last one adds a hidden end-to-end suite. Your files are saved on this computer and can be exported as a zip.</p>
    {error && <p className="error" role="alert">{error}</p>}
    {!list && !error && <p className="muted" role="status">Loading…</p>}
    {list && list.length === 0 && <p className="muted">No projects are installed.</p>}
    {list && <ul className="workspace-list">
      {list.map((w) => <li key={w.id} className="surface-card">
        <h2><Link to={`/projects/${w.id}`}>{w.title}</Link></h2>
        <p className="muted small">{w.language === 'ts' ? 'TypeScript' : 'JavaScript'} · {w.accepted} of {w.milestones} milestones done</p>
        <p>{w.summary}</p>
        <progress max={w.milestones} value={w.accepted} aria-label={`${w.accepted} of ${w.milestones} milestones done`} />
      </li>)}
    </ul>}
  </div>;
}

/** /projects/:id: the file tree, editor, milestone brief and test runner. */
export function WorkspacePage() {
  const { id = '' } = useParams();
  const { refresh } = useStats();
  const { theme } = useTheme();
  const [view, setView] = useState<WorkspaceView | null>(null);
  const [files, setFiles] = useState<FileTree>({});
  const [active, setActive] = useState('');
  const [milestoneId, setMilestoneId] = useState('');
  const [error, setError] = useState('');
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'unsaved' | 'failed'>('saved');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<WorkspaceRunResult | null>(null);
  const [newPath, setNewPath] = useState('');
  const [pathError, setPathError] = useState('');
  const saveTimer = useRef<number | undefined>(undefined);
  const runRef = useRef<() => void>(() => {});
  useTitle(view ? `${view.title} · Projects` : 'Project');

  const load = async () => {
    try {
      const next = await api.workspace(id);
      setView(next);
      setFiles(next.files);
      const current = next.milestones.find((m) => m.id === next.nextMilestoneId) ?? next.milestones[next.milestones.length - 1];
      setActive((open) => (open && next.files[open] !== undefined ? open : pickFirst(next.files, current.brief)));
      setMilestoneId((chosen) => chosen || current.id);
      setError('');
    } catch (e) { setError(errMsg(e)); }
  };
  useEffect(() => { setView(null); setResult(null); setMilestoneId(''); void load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => window.clearTimeout(saveTimer.current), []);

  const scheduleSave = (next: FileTree) => {
    setSaveState('unsaved');
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      setSaveState('saving');
      api.saveWorkspace(id, next).then(() => setSaveState('saved')).catch(() => setSaveState('failed'));
    }, 800);
  };
  const update = (next: FileTree) => { setFiles(next); scheduleSave(next); };

  const milestone = view?.milestones.find((m) => m.id === milestoneId) ?? null;
  const sortedPaths = useMemo(() => Object.keys(files).sort((a, b) => a.localeCompare(b)), [files]);

  async function run() {
    if (!view || !milestone || running) return;
    window.clearTimeout(saveTimer.current);
    setRunning(true); setError(''); setResult(null);
    try {
      const r = await api.runWorkspace(id, milestone.id, files);
      setResult(r); setSaveState('saved');
      if (r.accepted) { refresh(); await load(); }
    } catch (e) { setError(`Run failed. Your files are kept. ${errMsg(e)}`); }
    finally { setRunning(false); }
  }
  runRef.current = () => { void run(); };

  async function reset() {
    if (!view) return;
    const target = view.startedFrom === 'starter' ? 'the starter files' : `your accepted "${view.milestones.find((m) => m.id === view.startedFrom)?.title}" files`;
    if (!window.confirm(`Replace every file with ${target}? Unsaved and unaccepted changes are lost.`)) return;
    try { const r = await api.resetWorkspace(id); setFiles(r.files); setActive(pickFirst(r.files, milestone?.brief)); setSaveState('saved'); setResult(null); }
    catch (e) { setError(errMsg(e)); }
  }

  function addFile(event: FormEvent) {
    event.preventDefault();
    const p = newPath.trim();
    if (!PATH_RE.test(p)) { setPathError('Use a path like src/util.js: letters, digits, - _ . /, ending in .js, .mjs, .ts, .json or .md, and not under test/.'); return; }
    if (files[p] !== undefined) { setPathError('That file already exists.'); return; }
    if (view && Object.keys(files).length >= view.limits.maxFiles) { setPathError(`A project holds at most ${view.limits.maxFiles} files.`); return; }
    setPathError(''); setNewPath('');
    update({ ...files, [p]: '' });
    setActive(p);
  }

  function removeFile(p: string) {
    if (!window.confirm(`Delete ${p}?`)) return;
    const next = { ...files };
    delete next[p];
    update(next);
    if (active === p) setActive(pickFirst(next, milestone?.brief));
  }

  if (error && !view) return <div className="workspace"><p className="error" role="alert">{error}</p><p><Link to="/projects">← All projects</Link></p></div>;
  if (!view) return <p className="muted" role="status">Loading…</p>;

  const shortcut = MAC ? '⌘ Enter' : 'Ctrl+Enter';
  const language = active.endsWith('.ts') ? 'ts' : 'js';
  const failed = result?.results.filter((r) => !r.pass) ?? [];

  return <div className="workspace">
    <p className="small"><Link to="/projects">← All projects</Link></p>
    <h1>{view.title}</h1>
    <p className="muted">{view.summary}</p>

    <ol className="milestone-steps" aria-label="Milestones">
      {view.milestones.map((m, index) => <li key={m.id}>
        <button type="button" className={`milestone-step${m.id === milestoneId ? ' active' : ''}${m.acceptedAt ? ' done' : ''}`}
          onClick={() => { setMilestoneId(m.id); setResult(null); }} disabled={!m.unlocked} aria-current={m.id === milestoneId ? 'step' : undefined}
          aria-label={`Milestone ${index + 1}: ${m.title}${m.acceptedAt ? ', done' : m.unlocked ? '' : ', locked'}`}>
          <span aria-hidden="true">{m.acceptedAt ? '✓' : m.unlocked ? index + 1 : '🔒'}</span> {m.title}
        </button>
      </li>)}
    </ol>
    {view.complete && <p className="completion-banner" role="status"><strong>Project complete.</strong> Every milestone and the end-to-end suite pass. <a href={api.workspaceExportUrl(view.id)} download>Export your project as a zip</a>.</p>}

    <div className="workspace-grid">
      <section className="surface-card workspace-brief" aria-labelledby="brief-title">
        {milestone && <>
          <h2 id="brief-title">{milestone.title}</h2>
          <Markdown source={milestone.brief} />
          <p className="muted small">
            {Object.keys(milestone.tests).length} visible test file{Object.keys(milestone.tests).length === 1 ? '' : 's'} · {milestone.hiddenCount} hidden · earlier milestones' tests run too
            {view.milestones[view.milestones.length - 1].id === milestone.id && ` · plus the hidden ${view.final.title.toLowerCase()}`} · {milestone.xp} XP the first time it passes
          </p>
          {Object.entries(milestone.tests).map(([p, source]) => <details key={p} className="workspace-tests">
            <summary>{p}</summary>
            <pre className="run-output"><code>{source}</code></pre>
          </details>)}
        </>}
      </section>

      <section className="workspace-editor" aria-label="Project files">
        <div className="workspace-files">
          <ul className="file-list" aria-label="Files">
            {sortedPaths.map((p) => <li key={p} className={p === active ? 'active' : ''}>
              <button type="button" className="link-button file-name" onClick={() => setActive(p)} aria-current={p === active ? 'true' : undefined}>{p}</button>
              <button type="button" className="link-button file-delete" onClick={() => removeFile(p)} aria-label={`Delete ${p}`} title={`Delete ${p}`}>×</button>
            </li>)}
          </ul>
          <form className="file-add" onSubmit={addFile}>
            <label className="small" htmlFor="new-file">New file</label>
            <input id="new-file" value={newPath} onChange={(e) => setNewPath(e.target.value)} placeholder="src/util.js" aria-describedby={pathError ? 'new-file-error' : undefined} />
            <button type="submit" className="btn">Add</button>
            {pathError && <p id="new-file-error" className="error small" role="alert">{pathError}</p>}
          </form>
        </div>
        <div className="workspace-code">
          {active && files[active] !== undefined
            ? <CodeMirror key={active} value={files[active]} theme={theme} minHeight="360px"
              onChange={(value) => update({ ...files, [active]: value })}
              extensions={[
                javascript({ typescript: language === 'ts' }),
                EditorView.contentAttributes.of({ 'aria-label': `Editor for ${active}` }),
                Prec.high(keymap.of([{ key: 'Mod-Enter', run: () => { runRef.current(); return true; } }])),
              ]} />
            : <p className="muted">Add a file to start.</p>}
          <div className="ex-actions workspace-actions">
            <button type="button" className="btn primary" onClick={() => void run()} disabled={running || !milestone || !milestone.unlocked} title={shortcut} aria-keyshortcuts="Control+Enter Meta+Enter">
              {running ? 'Running tests…' : `Run ${milestone ? `"${milestone.title}"` : ''} tests ▶`}
            </button>
            <button type="button" className="btn" onClick={() => void reset()}>Reset files</button>
            <a className="btn" href={api.workspaceExportUrl(view.id)} download>Export zip</a>
            <span className={saveState === 'failed' ? 'error small' : 'muted small'} role="status">
              {saveState === 'saved' ? 'Saved on this computer.' : saveState === 'saving' ? 'Saving…' : saveState === 'unsaved' ? 'Unsaved changes' : 'Could not save. Keep a copy before leaving.'}
            </span>
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          {result && <div className={`grade-result ${result.pass ? 'pass' : 'fail'}`} role="status">
            <p><strong>{result.pass
              ? `Milestone accepted.${result.xpAwarded ? ` +${result.xpAwarded} XP.` : ''} The next milestone starts from these files.`
              : result.timedOut ? 'The tests did not finish in time.' : `${failed.length} of ${result.results.length} tests failed.`}</strong></p>
            <ul>
              {result.results.map((r, i) => <li key={i} className={r.pass ? 'pass' : 'fail'}>
                <span aria-hidden="true">{r.pass ? '✓' : '✗'}</span> {r.name}{r.hidden && <span className="muted small"> (hidden)</span>}
                {!r.pass && r.message && <pre className="run-output small"><code>{r.message}</code></pre>}
                {!r.pass && r.hidden && <span className="muted small"> A hidden test failed: re-read the brief for the case it names.</span>}
              </li>)}
            </ul>
            {result.stdout && <details><summary>Console output</summary><pre className="run-output"><code>{result.stdout}</code></pre></details>}
          </div>}
        </div>
      </section>
    </div>
  </div>;
}

/** The file to open: the first one the milestone brief names, else the first src/ file, else any. */
function pickFirst(files: FileTree, brief = ''): string {
  const paths = Object.keys(files).sort();
  const named = paths.filter((p) => brief.includes(p)).sort((a, b) => brief.indexOf(a) - brief.indexOf(b));
  return named[0] ?? paths.find((p) => p.startsWith('src/')) ?? paths[0] ?? '';
}
