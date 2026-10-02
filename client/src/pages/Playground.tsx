import { useState } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { api } from '../api';

export function Playground() {
  const [code, setCode] = useState(`// Scratchpad — runs in Node\nconsole.log('hello, forge');\n`);
  const [lang, setLang] = useState<'js' | 'ts'>('js');
  const [out, setOut] = useState('');
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    try {
      const r = await api.run(code, lang);
      setOut(
        (r.stdout || '') +
          (r.stderr ? `\n[stderr] ${r.stderr}` : '') +
          (r.timedOut ? '\n[timed out after 8s]' : '') || '(no output)'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h1>Playground</h1>
      <p className="muted">Scratch space — code runs on the local Node sandbox.</p>
      <div className="ex-actions" style={{ marginBottom: 8 }}>
        <select value={lang} onChange={(e) => setLang(e.target.value as 'js' | 'ts')}>
          <option value="js">JavaScript</option>
          <option value="ts">TypeScript</option>
        </select>
        <button className="btn primary" onClick={run} disabled={busy}>
          {busy ? 'Running…' : 'Run ▶'}
        </button>
      </div>
      <CodeMirror
        value={code}
        onChange={setCode}
        theme="dark"
        minHeight="300px"
        extensions={[javascript({ typescript: lang === 'ts' })]}
      />
      {out && (
        <pre className="run-output">
          <code>{out}</code>
        </pre>
      )}
    </div>
  );
}
