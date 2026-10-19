import { useEffect, useRef, useState } from 'react';
import CodeMirror, { EditorView, keymap, Prec } from '@uiw/react-codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { api } from '../api';
import { readDraft, saveDraft } from '../drafts';
import { formatRun } from '../run';
import { useTheme } from '../theme';
import './playground.css';

export function Playground() {
  const { theme } = useTheme();
  const [code, setCode] = useState(() => readDraft('playground')?.answer ?? `// Scratchpad — runs in Node\nconsole.log('hello, forge');\n`);
  // The language rides in criteria[0] so the scratchpad can reuse the exercise draft store.
  const [lang, setLang] = useState<'js' | 'ts'>(() => readDraft('playground')?.criteria[0] === 'ts' ? 'ts' : 'js');
  const [out, setOut] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(true);
  const edited = useRef(false);
  useEffect(() => { if (edited.current) setSaved(saveDraft('playground', { answer: code, criteria: [lang] })); }, [code, lang]);
  const runRef = useRef(() => {});
  runRef.current = () => { if (!busy) void run(); };

  async function run() {
    setBusy(true);
    setError('');
    try {
      setOut(formatRun(await api.run(code, lang)));
    } catch (e) {
      setOut('');
      setError(`Run failed. Your code is preserved. ${String(e)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="playground">
      <h1>Playground</h1>
      <p className="muted">Scratch space — code runs in a local Node process.</p>
      <div className="ex-actions playground-toolbar" style={{ marginBottom: 8 }}>
        <select aria-label="Code language" value={lang} onChange={(e) => { edited.current = true; setLang(e.target.value as 'js' | 'ts'); }}>
          <option value="js">JavaScript</option>
          <option value="ts">TypeScript</option>
        </select>
        <button className="btn primary" onClick={run} disabled={busy} title="Ctrl+Enter">
          {busy ? 'Running…' : 'Run ▶'}
        </button>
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
        <pre className="run-output" role="status">
          <code>{out}</code>
        </pre>
      )}
    </div>
  );
}
