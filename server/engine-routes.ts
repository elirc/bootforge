// Grader-related routes beyond plain grading (type-check diagnostics, component preview).
// Routes are registered from server/index.ts.
import type { Express, Request, Response } from 'express';
import esbuild from 'esbuild';
import { getExercise } from './content.ts';
// @ts-ignore - plain JS module shared with tooling
import { REPO_ROOT, typecheck, warmTypechecker, sweepGradeDirs } from './grade-core.mjs';
// @ts-ignore - plain JS module shared with tooling
import { ensureDomBundle } from './dom-setup.mjs';

const MAX_CODE = 100_000;
const LOADERS: Record<string, esbuild.Loader> = { js: 'jsx', jsx: 'jsx', ts: 'ts', tsx: 'tsx' };

interface Diagnostic { file: string; line: number; column: number; code: number; message: string; label?: string }

/** Exported names in source order (`export function A`, `export const B`, `export { C }`, `export default`). */
export function exportNames(code: string): string[] {
  const names: string[] = [];
  const add = (n: string) => { if (!names.includes(n)) names.push(n); };
  const re = /\bexport\s*\{([^}]*)\}|\bexport\s+(default\b)?\s*(?:async\s+)?(?:function\*?|class|const|let|var)?\s*([A-Za-z_$][\w$]*)?/g;
  for (const m of code.matchAll(re)) {
    if (m[1] !== undefined) {
      for (const part of m[1].split(',')) {
        const item = part.trim();
        if (!item || /^type\s/.test(item)) continue;
        const alias = item.split(/\s+as\s+/).pop()?.trim();
        if (alias) add(alias);
      }
    } else if (m[2]) add('default');
    else if (m[3] && !['function', 'class', 'const', 'let', 'var', 'async', 'type', 'interface', 'enum', 'declare', 'abstract'].includes(m[3])) add(m[3]);
  }
  return names;
}

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
const inlineScript = (js: string) => js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');

// Runs first in the iframe: forwards console output and errors to the parent page.
const FORWARDER = `(function () {
  function send(kind, text) { try { parent.postMessage({ source: 'bootforge-preview', kind: kind, text: String(text).slice(0, 4000) }, '*'); } catch (e) {} }
  function show(v) {
    if (typeof v === 'string') return v;
    if (v instanceof Error) return v.stack || String(v);
    try { return JSON.stringify(v); } catch (e) { return String(v); }
  }
  function format(args) {
    args = Array.prototype.slice.call(args);
    if (typeof args[0] === 'string' && /%[sdoO]/.test(args[0])) {
      var first = args.shift();
      first = first.replace(/%[sdoO]/g, function () { return args.length ? show(args.shift()) : ''; });
      args.unshift(first);
    }
    return args.map(show).join(' ');
  }
  ['log', 'info', 'debug'].forEach(function (m) { var o = console[m]; console[m] = function () { send('log', format(arguments)); return o.apply(console, arguments); }; });
  ['warn', 'error'].forEach(function (m) { var o = console[m]; console[m] = function () { send('error', format(arguments)); return o.apply(console, arguments); }; });
  window.addEventListener('error', function (e) { send('error', (e.error && e.error.stack) || e.message); });
  window.addEventListener('unhandledrejection', function (e) { var r = e.reason; send('error', 'Unhandled promise rejection: ' + ((r && r.stack) || String(r))); });
})();`;

// The preview follows the app theme (the client mirrors it in the bootforge-theme cookie), not the OS:
// the frame is white in light mode, so a 'light dark' scheme made text invisible on a dark OS (E-17).
const LIGHT_SCHEME = ':root{color-scheme:light}html{background:#ffffff;color:#1f2328}';
const DARK_SCHEME = ':root{color-scheme:dark}html{background:#0d1117;color:#e6edf3}';
const previewTheme = (req: Request) => (/(?:^|;\s*)bootforge-theme=dark(?:;|$)/.test(String(req.headers.cookie ?? '')) ? 'dark' : 'light');
const themed = (html: string, theme: 'dark' | 'light') => (theme === 'dark' ? html.replace(LIGHT_SCHEME, DARK_SCHEME) : html);

function page(body: string, script = ''): string {
  return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:">
<style>${LIGHT_SCHEME}body{font-family:system-ui,sans-serif;margin:12px;line-height:1.45}.bf-error{color:#c0262d;white-space:pre-wrap;font:13px/1.45 ui-monospace,SFMono-Regular,Consolas,monospace;margin:0}</style>
<script>${inlineScript(FORWARDER)}</script>
</head><body>${body}${script ? `<script>${inlineScript(script)}</script>` : ''}</body></html>`;
}

function errorPage(text: string): string {
  const report = `parent.postMessage({ source: 'bootforge-preview', kind: 'error', text: ${JSON.stringify(text.slice(0, 4000))} }, '*');`;
  return page(`<pre class="bf-error">${escapeHtml(text)}</pre>`, report);
}

/** Entry that mounts the learner's component into #root. `previewEntry` may call root.render(...) or be an expression. */
function entrySource(names: string[], previewEntry?: string): string {
  const mount = previewEntry
    ? (/\broot\s*\.\s*render\s*\(/.test(previewEntry) ? previewEntry : `root.render(${previewEntry});`)
    : `const Component = pick();
if (Component) root.render(React.createElement(Component));
else console.error('Nothing to preview: export a component (a function that returns JSX).');`;
  return `import * as mod from 'bootforge:learner';
export {};
import * as React from 'react';
import { createRoot } from 'react-dom/client';
const root = createRoot(document.getElementById('root'));
const names = ${JSON.stringify(names)};
function pick() {
  const m = mod as Record<string, unknown>;
  if (typeof m.default === 'function') return m.default as React.ComponentType;
  for (const n of names) if (/^[A-Z]/.test(n) && typeof m[n] === 'function') return m[n] as React.ComponentType;
  for (const n of names) if (typeof m[n] === 'function') return m[n] as React.ComponentType;
  return null;
}
void pick;
${mount}
`;
}

// One incremental esbuild context per process: react-dom is parsed once, later builds only redo the
// two virtual modules (the entry and the learner's file). Builds run one at a time.
const current = { entry: '', code: '', loader: 'tsx' as esbuild.Loader };
let context: Promise<esbuild.BuildContext> | null = null;
let queue: Promise<unknown> = Promise.resolve();

function previewContext(): Promise<esbuild.BuildContext> {
  if (context) return context;
  const virtual: esbuild.Plugin = {
    name: 'bootforge-preview',
    setup(build) {
      build.onResolve({ filter: /^bootforge:(entry|learner)$/ }, (args) => ({ path: args.path.slice('bootforge:'.length), namespace: 'bootforge' }));
      build.onLoad({ filter: /^entry$/, namespace: 'bootforge' }, () => ({ contents: current.entry, loader: 'tsx', resolveDir: REPO_ROOT }));
      build.onLoad({ filter: /^learner$/, namespace: 'bootforge' }, () => ({ contents: current.code, loader: current.loader, resolveDir: REPO_ROOT }));
    },
  };
  context = esbuild.context({
    entryPoints: ['bootforge:entry'],
    bundle: true, format: 'iife', platform: 'browser', target: 'es2020', jsx: 'automatic', write: false,
    absWorkingDir: REPO_ROOT, define: { 'process.env.NODE_ENV': '"development"' }, plugins: [virtual],
    logLevel: 'silent', legalComments: 'none', outfile: 'preview.js',
  });
  context.catch(() => { context = null; });
  return context;
}

/** Bundle learner code into a self-contained HTML page for a sandboxed iframe. Build errors become an error page. */
export function buildPreview(code: string, language: string, previewEntry?: string): Promise<string> {
  const job = queue.then(() => buildOnce(code, language, previewEntry));
  queue = job.catch(() => undefined);
  return job;
}

async function buildOnce(code: string, language: string, previewEntry?: string): Promise<string> {
  current.entry = entrySource(exportNames(code), previewEntry);
  current.code = code;
  current.loader = LOADERS[language] ?? 'tsx';
  try {
    const out = await (await previewContext()).rebuild();
    const js = out.outputFiles?.find((f) => f.path.endsWith('.js'))?.text ?? '';
    return page('<div id="root"></div>', js);
  } catch (err) {
    const errors = (err as { errors?: esbuild.Message[] })?.errors;
    const text = errors?.length
      ? (await esbuild.formatMessages(errors, { kind: 'error', color: false })).join('\n').replace(/bootforge:learner/g, 'your code').replace(/bootforge:entry/g, 'preview entry')
      : String((err as Error)?.message ?? err);
    return errorPage(text.trim().slice(0, 8000));
  }
}

function readBody(req: Request): { code?: string; language?: string; exerciseId?: string } {
  const body = (req.body ?? {}) as Record<string, unknown>;
  return {
    code: typeof body.code === 'string' ? body.code : undefined,
    language: typeof body.language === 'string' ? body.language : undefined,
    exerciseId: typeof body.exerciseId === 'string' ? body.exerciseId : undefined,
  };
}

function exerciseFor(id?: string): { language?: string; previewEntry?: string } | undefined {
  const ex = id ? getExercise(id) : undefined;
  return ex && ex.type === 'code' ? (ex as unknown as { language?: string; previewEntry?: string }) : undefined;
}

export function registerEngineRoutes(app: Express): void {
  // Stale grade dirs from a crash (only ones older than 10 minutes), then warm the engine in the background.
  try { sweepGradeDirs(); } catch {}
  if (process.env.BOOTFORGE_WARM !== '0') {
    setTimeout(() => {
      ensureDomBundle().catch(() => {});
      warmTypechecker().catch(() => {});
    }, 3000).unref();
  }

  app.post('/api/preview', async (req: Request, res: Response) => {
    const { code, language, exerciseId } = readBody(req);
    if (typeof code !== 'string') return res.status(400).json({ error: 'code required' });
    if (code.length > MAX_CODE) return res.json({ html: themed(errorPage('The code is too long to preview.'), previewTheme(req)) });
    const ex = exerciseFor(exerciseId);
    const lang = language ?? ex?.language ?? 'jsx';
    if (!LOADERS[lang]) return res.status(400).json({ error: 'language must be js, jsx, ts or tsx' });
    res.json({ html: themed(await buildPreview(code, lang, ex?.previewEntry), previewTheme(req)) });
  });

  app.post('/api/typecheck', async (req: Request, res: Response) => {
    const { code, language, exerciseId } = readBody(req);
    if (typeof code !== 'string') return res.status(400).json({ error: 'code required' });
    const lang = language ?? exerciseFor(exerciseId)?.language;
    if (lang !== 'ts' && lang !== 'tsx') return res.json({ diagnostics: [] });
    if (code.length > MAX_CODE) return res.status(413).json({ error: 'code too long' });
    try {
      const all = (await typecheck({ code, jsx: lang === 'tsx' })) as Diagnostic[];
      res.json({ diagnostics: all.filter((d) => d.file === 'solution').map(({ line, column, code: tsCode, message }) => ({ line, column, code: tsCode, message })) });
    } catch (err) {
      res.status(503).json({ error: `The type checker is not available: ${String((err as Error)?.message ?? err)}` });
    }
  });
}
