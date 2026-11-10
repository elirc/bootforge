// Core code-grading harness, shared by the live server and the content validator.
// Runs learner code in a separate `node` process (server/grade-runner.mjs) with a hard timeout.
// TypeScript is type-checked in a worker thread (server/typecheck.mjs) alongside the run.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import esbuild from 'esbuild';
import { typecheck, typeTestLabels } from './typecheck.mjs';
import { ensureDomBundle } from './dom-setup.mjs';

export { typecheck, warmTypechecker, stopTypechecker, typeTestLabels } from './typecheck.mjs';

const MARKER = '__BOOTFORGE_RESULTS__';
const TIMEOUT_MS = 8000;
// Component tests render through jsdom, where the first render alone can take seconds on a busy machine.
const DOM_TIMEOUT_MS = 20000;
/** Cap on loading jsdom/React/express before the 8 s budget starts (see run()). */
const SETUP_MS = 60000;
const MAX_OUTPUT = 1024 * 1024;

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/** Grade dirs live inside the repo so `import 'react'` / `import express` resolve from node_modules. */
export const GRADE_ROOT = path.join(REPO_ROOT, '.tmp', 'grade');
const RUNNER = fileURLToPath(new URL('./grade-runner.mjs', import.meta.url));
const COMPILE_CACHE = path.join(REPO_ROOT, '.tmp', 'compile-cache');
const SWEEP_AGE_MS = 10 * 60 * 1000;

export const CODE_LANGUAGES = ['js', 'ts', 'jsx', 'tsx'];
export const TYPECHECK_LANGUAGES = ['ts', 'tsx'];
/** Exercise fields the client must never see (toPublic should drop them). */
export const PUBLIC_STRIP = ['typeTests'];
export const TYPECHECK_RESULT = 'TypeScript type-checks';

// ---- grade directories ----

/** Remove grade dirs left by a crash. Only old ones: a validator may be grading right now. */
export function sweepGradeDirs(maxAgeMs = SWEEP_AGE_MS) {
  let removed = 0;
  let entries = [];
  try { entries = fs.readdirSync(GRADE_ROOT, { withFileTypes: true }); } catch { return 0; }
  const cutoff = Date.now() - maxAgeMs;
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const full = path.join(GRADE_ROOT, e.name);
    try {
      if (fs.statSync(full).mtimeMs < cutoff) { fs.rmSync(full, { recursive: true, force: true, maxRetries: 3 }); removed++; }
    } catch {}
  }
  return removed;
}

let swept = false;
function makeGradeDir() {
  if (!swept) { swept = true; sweepGradeDirs(); }
  fs.mkdirSync(GRADE_ROOT, { recursive: true });
  return fs.mkdtempSync(path.join(GRADE_ROOT, 'g-'));
}
function removeDir(dir) {
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch {}
}

// ---- type-check policy ----

export const TYPECHECK_OPTOUT_FILE = path.join(REPO_ROOT, 'content', 'typecheck-optout.json');
let optOutFile = TYPECHECK_OPTOUT_FILE;
let optOut = null;

/** Ids of exercises whose reference solutions do not pass strict checking (content/typecheck-optout.json). */
export function typecheckOptOut() {
  if (!optOut) {
    try {
      const list = JSON.parse(fs.readFileSync(optOutFile, 'utf8'));
      optOut = new Set(Array.isArray(list) ? list.filter((id) => typeof id === 'string') : []);
    } catch { optOut = new Set(); }
  }
  return optOut;
}
/** For tests and tools: read the opt-out list from another file (resets the cache). */
export function setTypecheckOptOutFile(file = TYPECHECK_OPTOUT_FILE) { optOutFile = file; optOut = null; }

/**
 * Whether grading type-checks this exercise. ON for ts/tsx unless the exercise says `typecheck: false`
 * or its id is in the opt-out file. An explicit boolean wins; typeTests force it on.
 * @param {{ id?: string, language?: string, typecheck?: boolean, typeTests?: string }} exercise
 * @param {{ optOut?: boolean }} [opts] optOut: false ignores the opt-out file (the validator uses it to rebuild the list)
 */
export function typecheckEnabled(exercise, { optOut: useOptOut = true } = {}) {
  if (!exercise || !TYPECHECK_LANGUAGES.includes(exercise.language)) return false;
  if (typeof exercise.typecheck === 'boolean') return exercise.typecheck;
  if (exercise.typeTests) return true;
  return !(useOptOut && typeof exercise.id === 'string' && typecheckOptOut().has(exercise.id));
}

// TypeScript honours these directives in any comment form (//, /* */, /** */, multi-line), so the directive
// text is rejected wherever it appears in an answer.
const SUPPRESSION = /(@ts-(?:nocheck|ignore|expect-error))\b/;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function formatDiagnostics(list) {
  const lines = list.slice(0, 5).map((d) => {
    const text = d.code === 2578 ? 'This line was expected to be a type error, but it compiles.' : d.message;
    return `${d.line}:${d.column} TS${d.code} ${text}`;
  });
  if (list.length > 5) lines.push(`… and ${list.length - 5} more`);
  return lines.join('\n').slice(0, 2000);
}

/** The type-check results that precede the run-time results: one for the learner file, one per type-test label. */
async function typeCheckResults(code, language, typeTests) {
  let diagnostics;
  try {
    diagnostics = await typecheck({ code, typeTests, jsx: language === 'tsx' });
  } catch (err) {
    // `infra` marks a grader failure (not a wrong answer) so tools never treat it as a verdict on the code.
    return [{ name: TYPECHECK_RESULT, pass: false, infra: true, message: `The type checker could not run (${String(err?.message ?? err).slice(0, 300)}). Submit again.` }];
  }
  const own = diagnostics.filter((d) => d.file !== 'typeTests');
  const suppressed = SUPPRESSION.exec(code);
  const messages = [];
  if (suppressed) messages.push(`Remove the ${suppressed[1]} comment: answers must type-check without suppressing errors.`);
  if (own.length) messages.push(`${plural(own.length, 'type error')}:\n${formatDiagnostics(own)}`);
  const results = [{ name: TYPECHECK_RESULT, pass: !suppressed && own.length === 0, ...(messages.length ? { message: messages.join('\n') } : {}) }];
  if (typeTests) {
    const testDiags = diagnostics.filter((d) => d.file === 'typeTests');
    const labels = [...new Set(typeTestLabels(typeTests).map((l) => l.label))];
    const unlabelled = testDiags.filter((d) => !d.label);
    if (!labels.length || unlabelled.length)
      results.push({ name: 'type tests', pass: unlabelled.length === 0, ...(unlabelled.length ? { message: formatDiagnostics(unlabelled) } : {}) });
    for (const label of labels) {
      const mine = testDiags.filter((d) => d.label === label);
      results.push({ name: label, pass: mine.length === 0, ...(mine.length ? { message: formatDiagnostics(mine) } : {}) });
    }
  }
  return results;
}

// ---- transform and run ----

async function toModule(code, language) {
  if (language === 'js' || !CODE_LANGUAGES.includes(language)) return code;
  const out = await esbuild.transform(code, { loader: language, format: 'esm', jsx: 'automatic', sourcefile: `solution.${language}` });
  return out.code;
}

async function runTests(code, language, tests) {
  let jsCode;
  try {
    jsCode = await toModule(code, language);
  } catch (err) {
    const name = language === 'jsx' ? 'JSX compiles' : 'TypeScript compiles';
    return { pass: false, results: [{ name, pass: false, message: String(err?.message ?? err).slice(0, 500) }] };
  }
  const dom = language === 'jsx' || language === 'tsx';
  let domBundle;
  if (dom) {
    try { domBundle = await ensureDomBundle(); } catch { domBundle = undefined; } // runner falls back to node_modules
  }
  const dir = makeGradeDir();
  try {
    fs.writeFileSync(path.join(dir, 'solution.mjs'), jsCode);
    fs.writeFileSync(path.join(dir, 'tests.json'), JSON.stringify(tests));
    fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ dom, domBundle, preload: importedPackages(jsCode) }));
    const { stdout, stderr, timedOut, exitCode, error } = await run([RUNNER, dir], dir, { setupMs: SETUP_MS, timeoutMs: dom ? DOM_TIMEOUT_MS : TIMEOUT_MS });
    if (timedOut) {
      return {
        pass: false, stdout, stderr,
        results: [{ name: 'finishes in time', pass: false, message: `Timed out after ${(dom ? DOM_TIMEOUT_MS : TIMEOUT_MS) / 1000}s — infinite loop?` }],
      };
    }
    const resultPath = path.join(dir, 'results.json');
    if (!fs.existsSync(resultPath) || exitCode !== 0) {
      return {
        pass: false, stdout, stderr,
        results: [{ name: 'code runs', pass: false, message: (stderr || error || `Process exited with code ${exitCode} before grading finished.`).slice(0, 2000) }],
      };
    }
    try {
      const results = JSON.parse(fs.readFileSync(resultPath, 'utf8'));
      const loadFailure = results?.length === 1 && results[0].name === 'code loads without errors' && results[0].pass === false;
      const valid = Array.isArray(results) && results.length > 0 && results.every((r) => typeof r?.name === 'string' && typeof r.pass === 'boolean') &&
        (loadFailure || (results.length === tests.length && results.every((r, i) => r.name === tests[i].name)));
      if (!valid) throw new Error('Incomplete or invalid test results');
      return { pass: results.every((r) => r.pass), results, stdout, stderr };
    } catch {
      return { pass: false, results: [{ name: 'grader results', pass: false, message: 'The runner did not produce valid results. Please run your code and retry.' }], stdout, stderr };
    }
  } finally {
    removeDir(dir);
  }
}

/**
 * Grade learner code against an exercise's tests.
 * `options` may be the exercise itself (id, typecheck, typeTests are read from it) or a bag
 * `{ typecheck?: boolean, typeTests?: string, id?: string }`. For ts/tsx the type check runs in
 * parallel with the tests and its results come first; an exercise with typeTests and no tests is
 * graded by the compiler alone.
 * @param {string} code learner code
 * @param {'js'|'ts'|'jsx'|'tsx'} language
 * @param {{name: string, code: string, input?: unknown}[]} tests
 * @param {{ id?: string, typecheck?: boolean, typeTests?: string }} [options]
 * @returns {Promise<{pass: boolean, results: {name: string, pass: boolean, message?: string, input?: string, expected?: string, actual?: string, operator?: string}[], stdout?:string, stderr?:string, typeResults: number}>}
 */
export async function gradeCode(code, language, tests, options = {}) {
  const opts = options ?? {};
  const list = Array.isArray(tests) ? tests : [];
  const check = typecheckEnabled({ id: opts.id, typecheck: opts.typecheck, typeTests: opts.typeTests, language });
  const [typeResults, runtime] = await Promise.all([
    check ? typeCheckResults(String(code), language, opts.typeTests) : [],
    list.length ? runTests(code, language, list) : null,
  ]);
  // typeResults: how many leading results come from the type checker (the validator tells them apart).
  if (!runtime) {
    if (!typeResults.length) return { pass: false, results: [{ name: 'grader results', pass: false, message: 'This exercise has no tests.' }], typeResults: 0 };
    return { pass: typeResults.every((r) => r.pass), results: typeResults, typeResults: typeResults.length };
  }
  return { ...runtime, pass: runtime.pass && typeResults.every((r) => r.pass), results: [...typeResults, ...runtime.results], typeResults: typeResults.length };
}

/**
 * Run a code snippet and capture stdout (for output-prediction authoring/validation and the playground).
 * Accepts js, ts, jsx and tsx (JSX compiles to react/jsx-runtime; there is no DOM).
 * @returns {Promise<{stdout: string, stderr: string, timedOut: boolean, exitCode: number|null, error?: string}>}
 */
export async function runSnippet(code, language = 'js') {
  const jsCode = await toModule(code, language);
  const dir = makeGradeDir();
  try {
    const file = path.join(dir, 'snippet.mjs');
    fs.writeFileSync(file, jsCode);
    return await run([file], dir);
  } finally {
    removeDir(dir);
  }
}

/** Bare package specifiers a module imports (express, react/jsx-runtime...), for the runner to preload. */
export function importedPackages(jsCode) {
  const found = new Set();
  const re = /(?:\bfrom\s*|\bimport\s*\(\s*|^\s*import\s*)['"]([^'"\s]+)['"]/gm;
  for (const m of String(jsCode).matchAll(re)) {
    const spec = m[1];
    if (/^(?:\.|\/|node:|[a-zA-Z]:|file:|data:|https?:)/.test(spec)) continue;
    found.add(spec);
  }
  return [...found].slice(0, 20);
}

/**
 * Run node with a hard timeout. With `setupMs`, the child gets an IPC channel and the TIMEOUT_MS budget
 * starts when it sends 'bootforge:ready' (after loading jsdom, React, express...); setup itself is capped
 * at `setupMs`. Without it the budget starts at spawn.
 */
function run(args, cwd, { setupMs = 0, timeoutMs = TIMEOUT_MS } = {}) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', ...args], {
        // NODE_COMPILE_CACHE: V8 bytecode for jsdom, React, express... is kept on disk between runs.
        cwd, windowsHide: true, env: { ...process.env, NODE_ENV: 'test', NODE_COMPILE_CACHE: COMPILE_CACHE },
        stdio: ['ignore', 'pipe', 'pipe', ...(setupMs ? ['ipc'] : [])],
      });
    } catch {
      return resolve({ stdout: '', stderr: 'failed to spawn node', timedOut: false, exitCode: null });
    }
    let stdout = '';
    let stderr = '';
    let size = 0;
    let timedOut = false;
    let overflow = false;
    let ready = false;
    const kill = () => { try { child.kill(); } catch {} };
    let timer = setTimeout(() => { timedOut = true; kill(); }, setupMs || timeoutMs);
    if (setupMs) child.on('message', (msg) => {
      if (msg !== 'bootforge:ready' || ready) return;
      ready = true;
      clearTimeout(timer);
      timer = setTimeout(() => { timedOut = true; kill(); }, timeoutMs);
    });
    const collect = (append) => (chunk) => {
      if (overflow) return;
      size += chunk.length;
      if (size > MAX_OUTPUT) { overflow = true; kill(); return; }
      append(chunk);
    };
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', collect((c) => { stdout += c; }));
    child.stderr.on('data', collect((c) => { stderr += c; }));
    child.on('error', () => { clearTimeout(timer); resolve({ stdout: '', stderr: 'failed to spawn node', timedOut: false, exitCode: null }); });
    child.on('close', (code) => {
      clearTimeout(timer);
      const exitCode = overflow || timedOut ? null : code;
      resolve({
        stdout, stderr,
        timedOut: timedOut && !overflow,
        exitCode,
        error: overflow ? 'Output limit exceeded (1 MB): is something printing in a loop?'
          : exitCode === 0 ? undefined : timedOut ? `Timed out after ${timeoutMs / 1000}s` : `Process exited with code ${code}`,
      });
    });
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

export const _internal = { MARKER, TIMEOUT_MS, RUNNER, SUPPRESSION };
