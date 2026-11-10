import { useEffect, useRef, useState } from 'react';
import CodeMirror, { EditorView, keymap, Prec } from '@uiw/react-codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { api, errMsg } from '../api';
import { readDraft, removeDraft, saveDraft } from '../drafts';
import { formatRun } from '../run';
import { useTheme } from '../theme';
import { useTitle } from '../title';
import './playground.css';

const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

type Lang = 'js' | 'ts';
const DEFAULT_SNIPPET: Record<Lang, string> = {
  js: `// Scratchpad: runs in Node\nconsole.log('hello, forge');\n`,
  ts: `// TypeScript scratchpad: runs in Node\nconst greet = (name: string): string => \`hello, \${name}\`;\nconsole.log(greet('forge'));\n`,
};
/** The last snippet per language lives in the draft store under playground:js / playground:ts. */
const snippetKey = (lang: Lang) => `playground:${lang}`;
const LANG_KEY = 'bootforge:playground:lang';

/**
 * Initial state. The plain `playground` draft (the old single-snippet store, which "Send to playground" may
 * also write) wins once: it is moved into its language's slot and that language opens.
 */
function initialState(): { lang: Lang; code: string } {
  const inbox = readDraft('playground');
  if (inbox) {
    const lang: Lang = inbox.criteria[0] === 'ts' ? 'ts' : 'js';
    saveDraft(snippetKey(lang), { answer: inbox.answer, criteria: [lang] });
    removeDraft('playground');
    try { localStorage.setItem(LANG_KEY, lang); } catch { /* Language choice lasts for this visit only. */ }
    return { lang, code: inbox.answer };
  }
  let lang: Lang = 'js';
  try { lang = localStorage.getItem(LANG_KEY) === 'ts' ? 'ts' : 'js'; } catch { /* Default to JavaScript. */ }
  return { lang, code: readDraft(snippetKey(lang))?.answer ?? DEFAULT_SNIPPET[lang] };
}

export function Playground() {
  const { theme } = useTheme();
  useTitle('Playground');
  const [initial] = useState(initialState);
  const [code, setCode] = useState(initial.code);
  const [lang, setLangState] = useState<Lang>(initial.lang);
  const [out, setOut] = useState('');
  // The code and language the visible output came from, so later edits can mark it stale.
  const [ranWith, setRanWith] = useState<{ code: string; lang: Lang } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(true);
  const edited = useRef(false);
  useEffect(() => { if (edited.current) setSaved(saveDraft(snippetKey(lang), { answer: code, criteria: [lang] })); }, [code]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Switching language keeps each language's last snippet. */
  const setLang = (next: Lang) => {
    if (next === lang) return;
    setSaved(saveDraft(snippetKey(lang), { answer: code, criteria: [lang] }));
    try { localStorage.setItem(LANG_KEY, next); } catch { /* Language choice lasts for this visit only. */ }
    setLangState(next);
    setCode(readDraft(snippetKey(next))?.answer ?? DEFAULT_SNIPPET[next]);
  };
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
      <p className="muted">Scratch space. Code runs in a local Node process; the last snippet for each language is kept in this browser.</p>
      <div className="ex-actions playground-toolbar" style={{ marginBottom: 8 }}>
        <select aria-label="Code language" value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
          <option value="js">JavaScript</option>
          <option value="ts">TypeScript</option>
        </select>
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
            Output{stale && <span className="muted"> (stale: the code changed since this run; run again to update)</span>}
          </p>
          <pre className="run-output" role="status" aria-labelledby="playground-output-label">
            <code>{out}</code>
          </pre>
        </div>
      )}
    </div>
  );
}
