import { useEffect, useRef, useState } from 'react';
import CodeMirror, { EditorView, keymap, Prec } from '@uiw/react-codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { api, errMsg } from '../api';
import { readDraft, saveDraft } from '../drafts';
import { formatRun } from '../run';
import { useTheme } from '../theme';
import { useTitle } from '../title';
import './playground.css';

const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const LANG_KEY = 'bootforge:playground:lang';

/** The scratchpad language has its own key. Older builds kept it in the draft's criteria[0]; read that once as a fallback. */
function initialLang(): 'js' | 'ts' {
  try {
    const stored = localStorage.getItem(LANG_KEY);
    if (stored === 'js' || stored === 'ts') return stored;
  } catch { /* Storage unavailable: fall through to the old draft or the default. */ }
  const legacy = readDraft('playground')?.criteria[0] === 'ts' ? 'ts' : 'js';
  try { localStorage.setItem(LANG_KEY, legacy); } catch { /* Lasts for this visit only. */ }
  return legacy;
}

export function Playground() {
  const { theme } = useTheme();
  useTitle('Playground');
  const [code, setCode] = useState(() => readDraft('playground')?.answer ?? `// Scratchpad — runs in Node\nconsole.log('hello, forge');\n`);
  const [lang, setLang] = useState<'js' | 'ts'>(initialLang);
  const [out, setOut] = useState('');
  // The code and language the visible output came from, so later edits can mark it stale.
  const [ranWith, setRanWith] = useState<{ code: string; lang: 'js' | 'ts' } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(true);
  const edited = useRef(false);
  useEffect(() => { if (edited.current) setSaved(saveDraft('playground', { answer: code, criteria: [] })); }, [code]);
  useEffect(() => { try { localStorage.setItem(LANG_KEY, lang); } catch { /* Lasts for this visit only. */ } }, [lang]);
  const runRef = useRef(() => {});
  runRef.current = () => { if (!busy) void run(); };

  async function run() {
    setBusy(true);
    setError('');
    const snapshot = { code, lang };
    try {
      setOut(formatRun(await api.run(snapshot.code, snapshot.lang)));
      setRanWith(snapshot);
    } catch (e) {
      setOut('');
      setRanWith(null);
      setError(`Run failed. Your code is preserved. ${errMsg(e)}`);
    } finally {
      setBusy(false);
    }
  }

  const stale = !!out && !!ranWith && (ranWith.code !== code || ranWith.lang !== lang);
  const shortcut = MAC ? '⌘ Enter' : 'Ctrl+Enter';

  return (
    <div className="playground">
      <h1>Playground</h1>
      <p className="muted">Scratch space — code runs in a local Node process.</p>
      <div className="ex-actions playground-toolbar" style={{ marginBottom: 8 }}>
        <select aria-label="Code language" value={lang} onChange={(e) => { edited.current = true; setLang(e.target.value as 'js' | 'ts'); }}>
          <option value="js">JavaScript</option>
          <option value="ts">TypeScript (runs without type-checking)</option>
        </select>
        {/* A18: /api/run strips types and runs; only graded exercises type-check. */}
        {lang === 'ts' && <span className="muted small">Types are stripped, not checked: graded TypeScript exercises do check them.</span>}
        <button className="btn primary" onClick={run} disabled={busy} title={shortcut} aria-keyshortcuts="Control+Enter Meta+Enter">
          {busy ? 'Running…' : 'Run ▶'}
        </button>
        <kbd className="playground-shortcut muted small" aria-hidden="true">{shortcut}</kbd>
      </div>
      <CodeMirror
        value={code}
        onChange={(value) => { edited.current = true; setCode(value); }}
        theme={theme}
        minHeight="300px"
        extensions={[
          javascript({ typescript: lang === 'ts' }),
          EditorView.contentAttributes.of({ 'aria-label': 'Playground code editor' }),
          Prec.high(keymap.of([{ key: 'Mod-Enter', run: () => { runRef.current(); return true; } }])),
        ]}
      />
      <p className={saved ? 'muted small' : 'error'} role="status">{saved ? 'Draft saved in this browser.' : 'Unable to save draft. Keep a copy before leaving.'}</p>
      {error && <p className="error" role="alert">{error}</p>}
      {out && (
        <div className={`playground-output${stale ? ' stale' : ''}`}>
          <p className="playground-output-label small" id="playground-output-label">
            Output{stale && <span className="muted"> (stale — code changed since this run; re-run to update)</span>}
          </p>
          <pre className="run-output" role="status" aria-labelledby="playground-output-label">
            <code>{out}</code>
          </pre>
        </div>
      )}
    </div>
  );
}
