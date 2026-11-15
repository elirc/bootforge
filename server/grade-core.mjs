// Core code-grading harness, shared by the live server and the content validator.
// Runs learner code in a separate `node` process with a hard timeout (8 s, counted from the end of the
// child's own start-up, so node boot and library loading on a busy machine do not eat the learner's budget).
//
// - TypeScript is type-checked in strict mode (in this process, one compiler host per process)
//   before it is transpiled with esbuild and run. Type errors fail the submission.
// - A test may be `hidden`: when it fails, the learner sees its label but never its input,
//   expected value or actual value.
// - A test may carry `typeTests` (TypeScript source that imports './solution'); it is checked in
//   the same program as the learner's module and does not run.
// - Learner and test code may import a short allowlist of real libraries (express, react,
//   react-dom) from the repo's node_modules. Tests get two globals: `inject(app, request)` drives
//   an Express app in-process, `render(element)` is react-dom/server's renderToStaticMarkup.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fork } from 'node:child_process';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import esbuild from 'esbuild';

const MARKER = '__BOOTFORGE_RESULTS__';
/** Wall-clock budget for the learner's code and the tests, counted from the moment the child is ready. */
const TIMEOUT_MS = 8000;
/**
 * Cap on the child's own start-up (node boot, module hooks, preloading allowlisted libraries), which runs
 * before any learner code and does not count against TIMEOUT_MS: on a busy machine loading express alone
 * can take several seconds, which used to time out correct solutions.
 */
const STARTUP_TIMEOUT_MS = 60000;
/**
 * Written to stdout once start-up is done (by the test runner just before it imports the learner's module,
 * or by bf-start.mjs for a snippet); stripped from the captured output.
 */
const READY = '__BOOTFORGE_READY__\n';
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const requireFromRepo = createRequire(path.join(REPO_ROOT, 'package.json'));

/** Real libraries learner and test code may import; they resolve to the repo's node_modules. */
export const LIBRARY_ALLOWLIST = ['express', 'react', 'react/jsx-runtime', 'react-dom', 'react-dom/server', 'react-dom/client', '@electric-sql/pglite'];
const LIBRARY_RE_ALL = /(?:from\s*|import\s*\(\s*|import\s+)['"]((?:express|react|react-dom|@electric-sql\/pglite)(?:\/[\w./-]+)?)['"]/g;
/**
 * Which allowlisted libraries the given sources import.
 * @returns {{ libs: Record<string, string>, preload: string[], reactServer: Record<string, string>, pglite: string|null }}
 *   libs: the hook map (empty when no library is imported); preload: file URLs to load during start-up;
 *   reactServer: react-dom/server for render(), present when any React specifier is imported;
 *   pglite: the resolved @electric-sql/pglite URL, instantiated once during start-up (see START) when used.
 */
export function libraryPlan(sources) {
  const used = new Set();
  for (const src of sources) for (const m of String(src).matchAll(LIBRARY_RE_ALL)) used.add(m[1]);
  if (!used.size) return { libs: {}, preload: [], reactServer: {}, pglite: null };
  const libs = libraryUrls();
  const usesReact = [...used].some((s) => s === 'react' || s.startsWith('react/') || s.startsWith('react-dom'));
  const reactServer = usesReact && libs['react-dom/server'] ? { 'react-dom/server': libs['react-dom/server'] } : {};
  const preload = new Set([...used].filter((s) => libs[s]).map((s) => libs[s]));
  for (const url of Object.values(reactServer)) preload.add(url);
  const pglite = [...used].some((s) => s === '@electric-sql/pglite' || s.startsWith('@electric-sql/pglite/')) ? (libs['@electric-sql/pglite'] ?? null) : null;
  // PGlite is instantiated in START, not preloaded as a bare import, so it is not in `preload`.
  if (pglite) preload.delete(pglite);
  return { libs, preload: [...preload], reactServer, pglite };
}
let libraryMap = null;
/** specifier -> file URL, resolved once per process. */
export function libraryUrls() {
  if (libraryMap) return libraryMap;
  libraryMap = {};
  for (const spec of LIBRARY_ALLOWLIST) {
    try { libraryMap[spec] = pathToFileURL(requireFromRepo.resolve(spec)).href; } catch { /* not installed: imports of it fail normally */ }
  }
  return libraryMap;
}

export const TYPECHECK_ROW = 'TypeScript type-checks (strict mode)';
export const HIDDEN_MESSAGE = 'A hidden check failed. Its inputs and expected value stay hidden: re-read the prompt for the rule this case covers.';

// ---------- TypeScript type-checking ----------

const VDIR = path.join(REPO_ROOT, '.bootforge-typecheck').split(path.sep).join('/');
const SOLUTION_FILE = `${VDIR}/solution.ts`;
const TYPE_TESTS_FILE = `${VDIR}/type-tests.ts`;
const MAX_DIAGNOSTICS = 5;
let checker = null;

/** Created once per process: compiler options, a host that caches every lib/@types source file, and the last program for reuse. */
function getChecker() {
  if (checker) return checker;
  const ts = requireFromRepo('typescript');
  const options = {
    strict: true, noEmit: true, skipLibCheck: true, isolatedModules: true,
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
    lib: ['lib.es2022.d.ts', 'lib.dom.d.ts'], types: ['node'], typeRoots: [path.join(REPO_ROOT, 'node_modules', '@types')],
    allowImportingTsExtensions: true,
  };
  const base = ts.createCompilerHost(options);
  const norm = (name) => name.split('\\').join('/');
  const cache = new Map();
  const state = { ts, options, virtual: new Map(), old: undefined };
  state.host = {
    ...base,
    getSourceFile(name, languageVersion, onError) {
      const file = norm(name);
      if (state.virtual.has(file)) return ts.createSourceFile(file, state.virtual.get(file), languageVersion, true);
      let sf = cache.get(file);
      if (!sf) { sf = base.getSourceFile(name, languageVersion, onError); if (sf) cache.set(file, sf); }
      return sf;
    },
    fileExists: (name) => state.virtual.has(norm(name)) || base.fileExists(name),
    readFile: (name) => (state.virtual.has(norm(name)) ? state.virtual.get(norm(name)) : base.readFile(name)),
    directoryExists: (name) => norm(name) === VDIR || (base.directoryExists?.(name) ?? true),
    getCurrentDirectory: () => REPO_ROOT,
    writeFile() {},
  };
  checker = state;
  return checker;
}

function formatDiagnostics(ts, diags) {
  const lines = diags.slice(0, MAX_DIAGNOSTICS).map((d) => {
    const where = d.file && d.start !== undefined ? `line ${d.file.getLineAndCharacterOfPosition(d.start).line + 1}: ` : '';
    return `${where}${ts.flattenDiagnosticMessageText(d.messageText, '\n  ')} (TS${d.code})`;
  });
  if (diags.length > MAX_DIAGNOSTICS) lines.push(`…and ${diags.length - MAX_DIAGNOSTICS} more`);
  return lines.join('\n');
}

/** Synchronous check; runs inside the type-check worker (see typeCheck). */
function typeCheckSync(code, typeTests) {
  const started = performance.now();
  const c = getChecker();
  c.virtual = new Map([[SOLUTION_FILE, code]]);
  if (typeTests) c.virtual.set(TYPE_TESTS_FILE, typeTests);
  const program = c.ts.createProgram({ rootNames: [...c.virtual.keys()], options: c.options, host: c.host, oldProgram: c.old });
  c.old = program;
  const of = (file) => {
    const sf = program.getSourceFile(file);
    if (!sf) return [];
    const diags = [...program.getSyntacticDiagnostics(sf), ...program.getSemanticDiagnostics(sf)];
    return diags.length ? [formatDiagnostics(c.ts, diags)] : [];
  };
  const out = { solution: of(SOLUTION_FILE), typeTests: typeTests ? of(TYPE_TESTS_FILE) : [], ms: 0 };
  // Global (option-level) problems would otherwise be silent.
  const global = program.getGlobalDiagnostics().concat(program.getOptionsDiagnostics());
  if (global.length) out.solution.push(formatDiagnostics(c.ts, global));
  out.ms = performance.now() - started;
  return out;
}

// The checker lives in one worker thread per process: the first check parses lib.dom and @types/node
// (several seconds), which must not block the server's event loop. Later checks reuse every parsed lib
// file and the previous program, so they take tens of milliseconds.
if (!isMainThread && workerData?.bootforgeTypecheck) {
  parentPort.on('message', ({ id, code, typeTests }) => {
    try { parentPort.postMessage({ id, ...typeCheckSync(code, typeTests) }); }
    catch (err) { parentPort.postMessage({ id, error: String(err?.stack ?? err).slice(0, 500) }); }
  });
}

let worker = null;
let nextId = 0;
const pending = new Map();
function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL(import.meta.url), { workerData: { bootforgeTypecheck: true } });
  worker.unref();
  worker.on('message', (msg) => {
    const done = pending.get(msg.id);
    pending.delete(msg.id);
    if (!pending.size) worker.unref();
    if (msg.error) done?.reject(new Error(msg.error));
    else done?.resolve({ solution: msg.solution, typeTests: msg.typeTests, ms: msg.ms });
  });
  const fail = (err) => {
    for (const done of pending.values()) done.reject(err instanceof Error ? err : new Error(String(err)));
    pending.clear();
    worker = null;
  };
  worker.on('error', fail);
  worker.on('exit', (code) => fail(new Error(`type-check worker exited (${code})`)));
  return worker;
}

/**
 * Type-check a TypeScript module (strict, ES2022, bundler resolution, lib es2022 + dom, @types/node),
 * optionally together with type tests that import it as './solution'.
 * @returns {Promise<{ solution: string[], typeTests: string[], ms: number }>} formatted diagnostics (empty arrays = clean)
 */
export function typeCheck(code, typeTests) {
  const w = getWorker();
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    w.ref();
    w.postMessage({ id, code, typeTests });
  });
}

/** Start the type-check worker and parse the lib files ahead of the first TypeScript submission. */
export function warmTypeCheck() {
  return typeCheck('export {};').then(() => undefined, () => undefined);
}

// ---------- child-process runner ----------

/**
 * Resource limits for the learner child (see gradeCode / runSnippet):
 * - V8 old-space cap: an allocation bomb OOM-crashes in a second or two instead of swapping the box.
 *   512 MB leaves ample room for the transpiled module, express, react-dom/server and node:sqlite work;
 *   PGlite's WebAssembly memory lives outside the V8 heap, so the cap does not constrain it. Override with
 *   BOOTFORGE_GRADE_HEAP_MB (e.g. to profile a heavier course).
 * - Captured-output cap: past OUTPUT_CAP bytes the child is killed and the result says "output truncated"
 *   instead of the parent throwing ERR_CHILD_PROCESS_STDIO_MAXBUFFER.
 * - Concurrency: at most GRADE_CONCURRENCY children at once (default 2; BOOTFORGE_GRADE_CONCURRENCY).
 */
const HEAP_MB = Math.max(96, Number(process.env.BOOTFORGE_GRADE_HEAP_MB) || 512);
const OUTPUT_CAP = 1024 * 1024;
const GRADE_CONCURRENCY = Math.max(1, Number(process.env.BOOTFORGE_GRADE_CONCURRENCY) || 2);

/** Environment handed to the child: the minimum Node needs on Windows plus the per-run result secret. */
export function minimalChildEnv(secret) {
  const keep = ['SystemRoot', 'SystemDrive', 'windir', 'TEMP', 'TMP', 'PATH', 'PATHEXT', 'COMSPEC', 'NUMBER_OF_PROCESSORS', 'OS', 'LANG', 'LC_ALL'];
  const env = {};
  for (const k of keep) if (process.env[k] !== undefined) env[k] = process.env[k];
  if (secret) env.BF_SECRET = secret;
  return env;
}

/** A per-run secret the learner never sees: captured in the runner before learner import, scrubbed from env. */
export const newRunSecret = () => crypto.randomBytes(24).toString('hex');

/** Verify an authenticated results message from the child. Returns the results array, or null if unauthenticated. */
export function verifyResultsMessage(msg, secret) {
  if (!msg || msg.__bfResults !== true || typeof msg.payload !== 'string' || typeof msg.mac !== 'string') return null;
  const expected = crypto.createHmac('sha256', secret).update(msg.payload).digest('hex');
  if (expected.length !== msg.mac.length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(msg.mac))) return null;
  try { const r = JSON.parse(msg.payload); return Array.isArray(r) ? r : null; } catch { return null; }
}

/** execArgv for the child: heap cap, plus the start-up import when libraries/PGlite/READY are needed. */
export const childExecArgv = (withStart) => [`--max-old-space-size=${HEAP_MB}`, ...(withStart ? ['--import', './bf-start.mjs'] : [])];

// A small async semaphore so a validator fan-out does not spawn dozens of children at once.
let slotsFree = GRADE_CONCURRENCY;
const slotWaiters = [];
export function withChildSlot(fn) {
  const acquire = () => (slotsFree > 0 ? (slotsFree--, Promise.resolve()) : new Promise((r) => slotWaiters.push(r)));
  const release = () => { slotsFree++; const next = slotWaiters.shift(); if (next) { slotsFree--; next(); } };
  return acquire().then(async () => { try { return await fn(); } finally { release(); } });
}

let sweptStaleDirs = false;
/**
 * Delete abandoned `bootforge-*` temp dirs older than an hour (a child killed mid-run can leave one).
 * Lazy and at-most-once per process; the one-hour floor means a dir a running grade is using is never touched.
 */
export function sweepStaleTempDirs(now = Date.now()) {
  if (sweptStaleDirs) return 0;
  sweptStaleDirs = true;
  let removed = 0;
  try {
    const tmp = os.tmpdir();
    for (const name of fs.readdirSync(tmp)) {
      if (!name.startsWith('bootforge-')) continue;
      const full = path.join(tmp, name);
      try {
        const st = fs.statSync(full);
        if (st.isDirectory() && now - st.mtimeMs > 3600_000) { fs.rmSync(full, { recursive: true, force: true }); removed++; }
      } catch { /* vanished or in use: leave it */ }
    }
  } catch { /* no temp dir access: nothing to sweep */ }
  return removed;
}

const HOOKS = `
let map = {};
export function initialize(data) { map = data ?? {}; }
export async function resolve(specifier, context, next) {
  if (Object.prototype.hasOwnProperty.call(map, specifier)) return { url: map[specifier], shortCircuit: true };
  return next(specifier, context);
}
`;
/**
 * The child's start-up module (`--import ./bf-start.mjs`): registers the library hooks when needed and
 * preloads the libraries the code imports. With `ready`, it then writes READY itself (snippets); the test
 * runner writes READY just before it imports the learner's module. Learner code runs only after READY, and
 * the run budget (TIMEOUT_MS) starts there. A PGlite URL is instantiated here, during start-up, because one
 * `new PGlite()` costs ~12 s (over the run budget) but then answers queries in milliseconds: the instance is
 * stashed on globalThis for the runner to expose as `db` / `sql`.
 */
const START = (map, preload, ready, pgliteUrl) => `
${Object.keys(map).length ? `import { register } from 'node:module';
register(new URL('./bf-hooks.mjs', import.meta.url), { data: ${JSON.stringify(map)} });` : ''}
for (const url of ${JSON.stringify(preload)}) {
  try { await import(url); } catch { /* the learner's own import reports the failure */ }
}
${pgliteUrl ? `try {
  const __m = await import(${JSON.stringify(pgliteUrl)});
  const PGlite = __m.PGlite ?? __m.default?.PGlite ?? __m.default;
  globalThis.__bfDb = new PGlite();
  await globalThis.__bfDb.query('SELECT 1');
} catch { /* a failed PGlite start-up surfaces when the test uses db/sql */ }` : ''}
${ready ? `process.stdout.write(${JSON.stringify(READY)});` : ''}
`;

/** In-process Express driver: a real IncomingMessage/ServerResponse pair with no socket or port. */
const INJECT = `
import http from 'node:http';
import { Duplex } from 'node:stream';
export async function inject(app, { method = 'GET', url = '/', headers = {}, body } = {}) {
  if (typeof app !== 'function') throw new TypeError('inject(app, request): app must be an Express app, Router, or (req, res) handler');
  const socket = new Duplex({ read() {}, write(_c, _e, cb) { cb(); } });
  socket.remoteAddress = '127.0.0.1';
  const req = new http.IncomingMessage(socket);
  req.method = String(method).toUpperCase();
  req.url = url;
  const h = {};
  for (const [k, v] of Object.entries(headers ?? {})) h[k.toLowerCase()] = String(v);
  let payload;
  if (body !== undefined) {
    if (typeof body === 'string' || Buffer.isBuffer(body)) payload = Buffer.from(body);
    else { payload = Buffer.from(JSON.stringify(body)); h['content-type'] ??= 'application/json'; }
    h['content-length'] = String(payload.length);
  }
  req.headers = h;
  req.rawHeaders = Object.entries(h).flat();
  if (payload) req.push(payload);
  req.push(null);
  const res = new http.ServerResponse(req);
  const chunks = [];
  return await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(\`inject: \${req.method} \${url} got no response within 2s (a handler never responded or never called next)\`)), 2000);
    const collect = (chunk, encoding) => { if (chunk != null && typeof chunk !== 'function') chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), typeof encoding === 'string' ? encoding : 'utf8')); };
    res.write = (chunk, encoding, cb) => { collect(chunk, encoding); (typeof encoding === 'function' ? encoding : cb)?.(); return true; };
    res.end = (chunk, encoding, cb) => {
      collect(chunk, encoding);
      clearTimeout(timer);
      const text = Buffer.concat(chunks).toString('utf8');
      const out = {};
      for (const [k, v] of Object.entries(res.getHeaders())) out[k] = Array.isArray(v) ? v.map(String) : String(v);
      let json;
      try { json = text ? JSON.parse(text) : undefined; } catch { json = undefined; }
      res.finished = true;
      resolve({ status: res.statusCode, headers: out, body: text, json });
      res.emit('finish');
      (typeof encoding === 'function' ? encoding : typeof chunk === 'function' ? chunk : cb)?.();
      return res;
    };
    const fallthrough = (err) => { clearTimeout(timer); if (err) reject(err); else resolve({ status: 404, headers: {}, body: '', json: undefined }); };
    try {
      // An Express app ends unmatched requests itself (its own 404 / error page); a Router or plain handler needs a fallback.
      if (typeof app.set === 'function' && typeof app.handle === 'function') app(req, res);
      else app(req, res, fallthrough);
    } catch (err) { fallthrough(err); }
  });
}
`;

/**
 * The grader's own module. Same-process isolation can never be perfect, but this closes the practical
 * tampering routes (reviewer B's B-1 and its neighbours):
 * - Private references to everything the grader uses after the learner import (JSON, the result channel,
 *   crypto for the mac, assert, the inspector) are captured BEFORE the learner module loads, so patching
 *   the globals or the shared modules afterwards changes nothing the grader relies on.
 * - Results travel over the fork IPC channel the learner cannot name, authenticated with a per-run secret
 *   that is read from the environment and deleted before the learner loads. A forged or tampered message
 *   fails the mac check in the parent; a missing/incomplete set is a fail. Rewriting a results file, forging
 *   the stdout marker, patching process.stdout/JSON/assert/fs, or an early process.exit(0) therefore cannot
 *   manufacture a pass.
 * - `Error.prepareStackTrace` is locked and the per-test functions run in strict mode, so a submission can
 *   neither read the calling test's source via `.caller` nor via a CallSite's getFunction(); and the test
 *   expectations are inlined here and this file deletes itself before the learner loads, so they cannot be
 *   read back off disk either.
 */
/**
 * The grader's hardening header, shared by the single-file runner here and the project runner in
 * server/project-core.mjs. It must be the first thing a child runs: it captures private references to
 * everything the grader relies on AFTER the learner loads (so later patching of globals/shared modules is
 * inert), reads and scrubs the per-run result secret, locks Error.prepareStackTrace, and defines the
 * authenticated result channel (`report`) over fork IPC. It declares: __push (index-assign recorder, immune
 * to Array.prototype.push patching), __AsyncFunction (captured constructor), __assertFns (a private callable
 * assert clone), results, describe, report, __stdoutWrite, __unlink.
 */
export const HARDENING_HEADER = `
import crypto from 'node:crypto';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { inspect } from 'node:util';
// --- captured before any learner code runs: later patching of these cannot reach the grader ---
const __stringify = JSON.stringify;
const __createHmac = crypto.createHmac.bind(crypto);
const __send = process.send ? process.send.bind(process) : null;
const __unlink = fs.unlinkSync.bind(fs);
const __stdoutWrite = process.stdout.write.bind(process.stdout);
const __AsyncFunction = (async () => {}).constructor;
const __push = (arr, value) => { arr[arr.length] = value; };
const __assertFns = Object.assign((...a) => assert(...a), ...[assert, assert.strict].filter(Boolean).map((o) => Object.fromEntries(Object.getOwnPropertyNames(o).filter((k) => typeof o[k] === 'function').map((k) => [k, o[k]]))));
const __SECRET = process.env.BF_SECRET;
delete process.env.BF_SECRET;
try { Object.defineProperty(Error, 'prepareStackTrace', { value: undefined, writable: false, configurable: false }); } catch { /* already locked */ }
const results = [];
const describe = (value) => inspect(value, { depth: 5, maxArrayLength: 30, maxStringLength: 1500, customInspect: false, breakLength: 80 }).slice(0, 4000);
const report = () => { const payload = __stringify(results); const mac = __createHmac('sha256', __SECRET).update(payload).digest('hex'); if (__send) __send({ __bfResults: true, mac, payload }); };
`;

const RUNNER = ({ reactServer, usesInject, hasPglite, tests }) => `${HARDENING_HEADER}
const LIBS = ${JSON.stringify(reactServer)};
const tests = ${JSON.stringify(tests)};
let mod;
let reactServer = null;
if (LIBS['react-dom/server']) {
  try { reactServer = await import(LIBS['react-dom/server']); } catch { reactServer = null; }
}
const render = (element) => {
  if (!reactServer) throw new Error('render() needs react-dom/server: import React in your module or the test');
  return reactServer.renderToStaticMarkup(element);
};
const inject = async (...args) => (await import('./bf-inject.mjs')).inject(...args);
globalThis.inject = inject;
globalThis.render = render;
globalThis.bootforge = { inject, render };
${usesInject ? "await import('./bf-inject.mjs');" : ''}
${hasPglite ? `if (globalThis.__bfDb) {
  const __db = globalThis.__bfDb;
  globalThis.db = __db;
  globalThis.sql = async (text, params) => (await __db.query(text, params)).rows;
  globalThis.bootforge.db = __db;
}` : ''}
// Remove our own source so a submission cannot read the test expectations back off disk.
try { __unlink(new URL('./runner.mjs', import.meta.url)); } catch { /* best effort */ }
// Everything above is the grader's own start-up; the learner's time budget starts here.
await new Promise((resolve) => __stdoutWrite(${JSON.stringify(READY)}, resolve));
try {
  // Keep the actual namespace: wrapping exports changes function/object identity.
  // Input diagnostics come from author-supplied case metadata instead.
  mod = await import('./solution.mjs');
} catch (err) {
  __push(results, { name: 'code loads without errors', pass: false, message: String(err?.message ?? err) });
  report();
  process.exit(0);
}
for (const t of tests) {
  try {
    // Strict mode denies the test body's .caller/.arguments, so the expectations after the call stay unreadable.
    const fn = new __AsyncFunction('mod', 'assert', '"use strict";\\n' + t.code);
    await fn(mod, __assertFns);
    __push(results, { name: t.name, pass: true });
  } catch (err) {
    if (t.hidden) {
      // A hidden case reports its label only: no input, expected, actual, or assertion text.
      const isPublic = err && typeof err === 'object' && typeof err.bootforgePublic === 'string';
      const threw = err && typeof err === 'object' && err.name !== 'AssertionError' && !isPublic;
      __push(results, { name: t.name, pass: false, hidden: true,
        message: isPublic ? err.bootforgePublic : threw ? 'Your code threw a ' + String(err?.name ?? 'Error') + ' on a hidden check. Its inputs stay hidden: re-read the prompt for the case this label describes.' : ${JSON.stringify(HIDDEN_MESSAGE)} });
      continue;
    }
    __push(results, {
      name: t.name, pass: false, message: String(err?.message ?? err).slice(0, 2000),
      input: t.input !== undefined ? describe(t.input) : undefined,
      ...((err && typeof err === 'object' && 'expected' in err) ? { expected: describe(err.expected), actual: describe(err.actual), operator: err.operator } : {}),
    });
  }
}
report();
`;

/**
 * @param {string} code learner code (js or ts)
 * @param {'js'|'ts'} language
 * @param {{name: string, code: string, input?: unknown, hidden?: boolean, label?: string, typeTests?: string}[]} tests
 * @returns {Promise<{pass: boolean, results: {name: string, pass: boolean, message?: string, input?: string, expected?: string, actual?: string, operator?: string, hidden?: boolean}[], stdout?:string, stderr?:string, typeCheckMs?: number}>}
 */
export async function gradeCode(code, language, tests) {
  let jsCode = code;
  const typeRows = new Map();
  let typeCheckMs;
  const runtimeTests = tests.filter((t) => typeof t.typeTests !== 'string');
  if (language === 'ts') {
    try {
      const out = await esbuild.transform(code, { loader: 'ts', format: 'esm' });
      jsCode = out.code;
    } catch (err) {
      return {
        pass: false,
        results: [
          {
            name: 'TypeScript compiles',
            pass: false,
            message: String(err?.message ?? err).slice(0, 500),
          },
        ],
      };
    }
  }
  // The type check runs in its worker thread while the child process runs the tests.
  const typesDone = language !== 'ts' ? Promise.resolve() : (async () => {
    const typeTestSource = tests.filter((t) => typeof t.typeTests === 'string').map((t) => t.typeTests).join('\n');
    try {
      const checked = await typeCheck(code, typeTestSource || undefined);
      typeCheckMs = checked.ms;
      typeRows.set(TYPECHECK_ROW, checked.solution.length
        ? { name: TYPECHECK_ROW, pass: false, message: `Fix these type errors (strict mode):\n${checked.solution.join('\n')}` }
        : { name: TYPECHECK_ROW, pass: true });
      for (const t of tests) if (typeof t.typeTests === 'string') typeRows.set(t.name, checked.typeTests.length
        ? { name: t.name, pass: false, message: `Type-level checks failed (an "Unused '@ts-expect-error' directive" means a call that should be a type error compiles):\n${checked.typeTests.join('\n')}` }
        : { name: t.name, pass: true });
    } catch (err) {
      typeRows.set(TYPECHECK_ROW, { name: TYPECHECK_ROW, pass: false, message: `The type checker crashed: ${String(err?.message ?? err).slice(0, 300)}` });
    }
  })();
  const withTypeRows = (runtime) => {
    if (language !== 'ts') return runtime;
    let i = 0;
    const merged = [typeRows.get(TYPECHECK_ROW)];
    for (const t of tests) merged.push(typeof t.typeTests === 'string' ? typeRows.get(t.name) : runtime[i++]);
    return merged.filter(Boolean);
  };
  const finalize = (out) => ({ ...out, ...(typeCheckMs === undefined ? {} : { typeCheckMs }) });

  sweepStaleTempDirs();
  const plan = libraryPlan([jsCode, ...runtimeTests.map((t) => t.code)]);
  const usesInject = runtimeTests.some((t) => /\binject\s*\(/.test(t.code));
  const secret = newRunSecret();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bootforge-'));
  try {
    fs.writeFileSync(path.join(dir, 'solution.mjs'), jsCode);
    // Tests are inlined into runner.mjs (no tests.json on disk), and runner.mjs deletes itself before the
    // learner loads, so the expectations cannot be read off disk.
    fs.writeFileSync(path.join(dir, 'runner.mjs'), RUNNER({ reactServer: plan.reactServer, usesInject, hasPglite: Boolean(plan.pglite), tests: runtimeTests }));
    fs.writeFileSync(path.join(dir, 'bf-inject.mjs'), INJECT);
    const execArgv = childExecArgv(writeStart(dir, plan));
    const { stdout, stderr, timedOut, truncated, exitCode, error, results: childResults } =
      await withChildSlot(() => run('runner.mjs', execArgv, dir, secret));
    await typesDone;
    if (timedOut) {
      return finalize({
        pass: false,
        stdout, stderr,
        results: withTypeRows([]).filter((r) => r.name === TYPECHECK_ROW).concat([
          { name: 'finishes in time', pass: false, message: truncated ? 'Output truncated: your code printed more than 1 MB. Remove debug output or the runaway loop.' : `Timed out after ${TIMEOUT_MS / 1000}s — infinite loop?` },
        ]),
      });
    }
    // childResults is the authenticated result set (null = no/forged/incomplete message, or a crash before reporting).
    if (!Array.isArray(childResults)) {
      return finalize({
        pass: false,
        stdout, stderr,
        results: withTypeRows([]).filter((r) => r.name === TYPECHECK_ROW).concat([
          {
            name: 'code runs',
            pass: false,
            message: (stderr || error || `Process exited with code ${exitCode} before grading finished.`).slice(0, 2000),
          },
        ]),
      });
    }
    try {
      const results = childResults;
      const loadFailure = results?.length === 1 && results[0].name === 'code loads without errors' && results[0].pass === false;
      const valid = Array.isArray(results) && results.length > 0 && results.every(r => typeof r?.name === 'string' && typeof r.pass === 'boolean') &&
        (loadFailure || (results.length === runtimeTests.length && results.every((r, i) => r.name === runtimeTests[i].name)));
      if (!valid && !(runtimeTests.length === 0 && Array.isArray(results) && results.length === 0)) throw new Error('Incomplete or invalid test results');
      const all = loadFailure ? [typeRows.get(TYPECHECK_ROW), ...results].filter(Boolean) : withTypeRows(results);
      return finalize({ pass: all.length > 0 && all.every((r) => r.pass), results: all, stdout, stderr });
    } catch {
      return finalize({ pass: false, results: [{ name: 'grader results', pass: false, message: 'The runner did not produce valid results. Please run your code and retry.' }], stdout, stderr });
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Write the start-up module (and, when libraries are used, the hooks that map the allowlist to the repo's
 * node_modules). Returns true when a start-up import is needed (libraries, PGlite, or the snippet READY).
 */
export function writeStart(dir, plan, ready = false) {
  const { libs = {}, preload = [], pglite = null } = plan;
  if (!Object.keys(libs).length && !preload.length && !pglite && !ready) return false;
  if (Object.keys(libs).length) fs.writeFileSync(path.join(dir, 'bf-hooks.mjs'), HOOKS);
  fs.writeFileSync(path.join(dir, 'bf-start.mjs'), START(libs, preload, ready, pglite));
  return true;
}

/**
 * Run a code snippet and capture stdout (for output-prediction authoring/validation).
 * @returns {Promise<{stdout: string, stderr: string, timedOut: boolean, exitCode: number|null, error?: string}>}
 */
export async function runSnippet(code, language = 'js') {
  let jsCode = code;
  if (language === 'ts') {
    const out = await esbuild.transform(code, { loader: 'ts', format: 'esm' });
    jsCode = out.code;
  }
  sweepStaleTempDirs();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bootforge-'));
  try {
    fs.writeFileSync(path.join(dir, 'snippet.mjs'), jsCode);
    const plan = libraryPlan([jsCode]);
    const execArgv = childExecArgv(writeStart(dir, plan, true));
    return await withChildSlot(() => run('snippet.mjs', execArgv, dir, null));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Fork the child (`entryFile` in `cwd`). Start-up (until READY on stdout) is capped at STARTUP_TIMEOUT_MS;
 * from READY on, the learner's code and tests get TIMEOUT_MS. The child runs with a minimal environment and
 * a V8 heap cap (via execArgv). When `secret` is set, the authenticated results arrive over the IPC channel
 * (which the learner cannot name) and are returned as `results`; an unauthenticated or missing message
 * yields `results: null`. Captured output past OUTPUT_CAP kills the child and sets `truncated`.
 * @returns {Promise<{stdout: string, stderr: string, timedOut: boolean, truncated: boolean, exitCode: number|null, error?: string, results: unknown[]|null}>}
 */
export function run(entryFile, execArgv, cwd, secret) {
  return new Promise((resolve) => {
    let killedByUs = false;
    let truncated = false;
    let timer = null;
    let results = null;
    let stdout = '';
    let stderr = '';
    let settled = false;
    let gotResults = false;
    const arm = (ms) => {
      clearTimeout(timer);
      timer = setTimeout(() => { killedByUs = true; try { child.kill(); } catch { /* already gone */ } }, ms);
    };
    const child = fork(entryFile, [], {
      cwd, windowsHide: true, execArgv,
      env: minimalChildEnv(secret),
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
      serialization: 'json',
    });
    const cap = () => {
      if (stdout.length + stderr.length > OUTPUT_CAP && !killedByUs) { truncated = true; killedByUs = true; try { child.kill(); } catch { /* already gone */ } }
    };
    arm(STARTUP_TIMEOUT_MS);
    let readySeen = false;
    child.stdout?.on('data', (chunk) => {
      stdout += String(chunk);
      if (!readySeen && (stdout.includes(READY) || stdout.length > 4096)) { readySeen = true; arm(TIMEOUT_MS); }
      cap();
    });
    child.stderr?.on('data', (chunk) => { stderr += String(chunk); cap(); });
    // The complete authenticated result set is all the grader needs. Resolve on it and kill the child: a
    // library the learner imported (notably PGlite) can keep the event loop alive so the process would never
    // exit on its own, which must not read as a timeout once grading has actually finished.
    if (secret) child.on('message', (msg) => {
      const r = verifyResultsMessage(msg, secret);
      if (!r || gotResults) return;
      gotResults = true;
      results = r;
      clearTimeout(timer);
      try { child.kill(); } catch { /* already gone */ }
    });
    const finish = (exitCode, error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const at = stdout.indexOf(READY);
      resolve({
        stdout: at === -1 ? stdout : stdout.slice(0, at) + stdout.slice(at + READY.length),
        stderr,
        timedOut: killedByUs && !truncated && !gotResults,
        truncated,
        exitCode,
        error,
        results,
      });
    };
    child.on('error', () => finish(null, 'failed to spawn node'));
    child.on('close', (code, signal) => finish(typeof code === 'number' ? code : null, signal ? `terminated by ${signal}` : undefined));
  });
}

/** Normalize output for comparison: CRLF -> LF, trim trailing whitespace per line and at ends. */
export function normalizeOutput(s) {
  return s
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.replace(/\s+$/, ''))
    .join('\n')
    .replace(/^\n+|\n+$/g, '');
}

/** The in-process Express driver source (bf-inject.mjs), exported so server/project-core.mjs can offer inject() too. */
export const INJECT_SOURCE = INJECT;
/** Grading constants other grader-adjacent modules (e.g. project-core) reuse. */
export const RUN_LIMITS = { TIMEOUT_MS, STARTUP_TIMEOUT_MS, HEAP_MB, OUTPUT_CAP, GRADE_CONCURRENCY, READY, HIDDEN_MESSAGE };
export { HOOKS as HOOKS_SOURCE };

export const _internal = { MARKER, TIMEOUT_MS, STARTUP_TIMEOUT_MS, READY };
