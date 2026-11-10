// TypeScript type checker, run in a worker thread (see server/typecheck.mjs).
// A check is synchronous and takes a few hundred ms warm, so it never runs on the Express thread.
// Lib and @types SourceFiles are parsed once and reused by every later program.
import { parentPort } from 'node:worker_threads';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Virtual files live inside the repo so module resolution finds <repo>/node_modules (@types/react, express...).
const VDIR = path.join(REPO, '.tmp', 'typecheck').replace(/\\/g, '/');
const HELPERS = `${VDIR}/bootforge-expect.d.ts`;
const HELPER_SOURCE = `// Helper types for type tests (global).
type Expect<T extends true> = T;
type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false;
type NotEqual<X, Y> = true extends Equal<X, Y> ? false : true;
type IsAny<T> = 0 extends 1 & T ? true : false;
`;

const baseOptions = {
  strict: true,
  noEmit: true,
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  moduleDetection: ts.ModuleDetectionKind.Force,
  types: ['node'],
  skipLibCheck: true,
  esModuleInterop: true,
  allowSyntheticDefaultImports: true,
  // Learner code is written as `./x` imports without extensions; never let it emit or pick up .js.
  allowJs: false,
};
const OPTIONS = {
  ts: { ...baseOptions, lib: ['lib.es2023.d.ts'] },
  tsx: { ...baseOptions, lib: ['lib.es2023.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'], jsx: ts.JsxEmit.ReactJSX },
};

/** Parsed SourceFiles for everything that is not a learner file: lib, @types, node_modules. */
const cache = new Map();
const fsCache = new Map();
const lastProgram = { ts: undefined, tsx: undefined };

function makeHost(options, virtualFiles) {
  const host = ts.createCompilerHost(options, true);
  const norm = (f) => f.replace(/\\/g, '/');
  const realGetSourceFile = host.getSourceFile.bind(host);
  host.getSourceFile = (fileName, languageVersionOrOptions, onError) => {
    const f = norm(fileName);
    if (virtualFiles.has(f)) return ts.createSourceFile(f, virtualFiles.get(f), languageVersionOrOptions, true);
    const key = `${f}|${typeof languageVersionOrOptions === 'object' ? languageVersionOrOptions.impliedNodeFormat ?? '' : languageVersionOrOptions}`;
    let sf = cache.get(key);
    if (!sf) {
      sf = realGetSourceFile(fileName, languageVersionOrOptions, onError);
      if (sf) cache.set(key, sf);
    }
    return sf;
  };
  const inVdir = (f) => f.startsWith(`${VDIR}/`);
  // node_modules and lib do not change while the worker runs: answer repeated probes from memory.
  const remember = (kind, real) => (arg) => {
    const f = norm(arg);
    const key = `${kind}|${f}`;
    if (fsCache.has(key)) return fsCache.get(key);
    const value = real(arg);
    fsCache.set(key, value);
    return value;
  };
  const realFileExists = remember('exists', host.fileExists.bind(host));
  host.fileExists = (fileName) => virtualFiles.has(norm(fileName)) || (!inVdir(norm(fileName)) && realFileExists(fileName));
  const realReadFile = remember('read', host.readFile.bind(host));
  host.readFile = (fileName) => virtualFiles.get(norm(fileName)) ?? (inVdir(norm(fileName)) ? undefined : realReadFile(fileName));
  // The virtual directory does not exist on disk; module resolution asks before probing files in it.
  const realDirectoryExists = host.directoryExists ? remember('dir', host.directoryExists.bind(host)) : () => true;
  host.directoryExists = (dir) => norm(dir).replace(/\/$/, '') === VDIR || realDirectoryExists(dir);
  if (host.realpath) host.realpath = remember('realpath', host.realpath.bind(host));
  host.getCurrentDirectory = () => VDIR;
  host.writeFile = () => {};
  return host;
}

function check({ code, typeTests, jsx }) {
  const kind = jsx ? 'tsx' : 'ts';
  const options = OPTIONS[kind];
  const solution = `${VDIR}/solution.${kind}`;
  const testsFile = `${VDIR}/type-tests.${kind}`;
  const virtualFiles = new Map([[solution, code], [HELPERS, HELPER_SOURCE]]);
  let prefixLines = 0;
  if (typeTests) {
    const prefix = /import\s+\*\s+as\s+mod\s+from\s+['"]\.\/solution['"]/.test(typeTests) ? '' : "import * as mod from './solution';\n";
    prefixLines = prefix ? 1 : 0;
    virtualFiles.set(testsFile, prefix + typeTests);
  }
  const roots = [solution, HELPERS, ...(typeTests ? [testsFile] : [])];
  const host = makeHost(options, virtualFiles);
  const program = ts.createProgram({ rootNames: roots, options, host, oldProgram: lastProgram[kind] });
  lastProgram[kind] = program;
  const all = [
    ...program.getOptionsDiagnostics(),
    ...program.getGlobalDiagnostics(),
    ...program.getSyntacticDiagnostics(),
    ...program.getSemanticDiagnostics(),
  ];
  const labels = typeTests ? typeTestLabels(typeTests) : [];
  const diagnostics = [];
  for (const d of all) {
    const message = ts.flattenDiagnosticMessageText(d.messageText, '\n');
    const fileName = d.file ? d.file.fileName.replace(/\\/g, '/') : undefined;
    let line = 0;
    let column = 0;
    if (d.file && d.start !== undefined) {
      const pos = d.file.getLineAndCharacterOfPosition(d.start);
      line = pos.line + 1;
      column = pos.character + 1;
    }
    if (fileName === solution) diagnostics.push({ file: 'solution', line, column, code: d.code, message });
    else if (fileName === testsFile) {
      const testLine = line - prefixLines;
      const label = [...labels].reverse().find((l) => l.line <= testLine)?.label;
      diagnostics.push({ file: 'typeTests', line: testLine, column, code: d.code, message, ...(label ? { label } : {}) });
    } else if (!fileName) diagnostics.push({ file: 'options', line, column, code: d.code, message });
    // Diagnostics inside lib or node_modules files are skipped (skipLibCheck covers most of them).
  }
  return diagnostics;
}

/** `// test: <label>` comments in type tests, with 1-based line numbers. */
export function typeTestLabels(typeTests) {
  const labels = [];
  typeTests.split('\n').forEach((text, i) => {
    const m = /^\s*\/\/\s*test:\s*(.+?)\s*$/.exec(text);
    if (m) labels.push({ line: i + 1, label: m[1] });
  });
  return labels;
}

parentPort?.on('message', (msg) => {
  if (msg?.type === 'warm') {
    try { check({ code: 'export const warm: number = 1;\n', jsx: Boolean(msg.jsx) }); } catch {}
    parentPort.postMessage({ id: msg.id, diagnostics: [] });
    return;
  }
  try {
    parentPort.postMessage({ id: msg.id, diagnostics: check(msg) });
  } catch (err) {
    parentPort.postMessage({ id: msg.id, error: String(err?.stack ?? err).slice(0, 2000) });
  }
});
