// Multi-file project runner, built on the hardened child primitives in server/grade-core.mjs.
//
// A later worker builds the project workspace (file tree in the client, a node:test-style runner, a hidden
// integration suite). This module is its grading primitive: given the learner's files and a set of test
// files, it writes the tree to a temp dir and runs the tests in one hardened child — the same per-run
// secret + authenticated IPC result channel, Error.prepareStackTrace lock, minimal environment, V8 heap cap,
// output cap, timeout and library allowlist as gradeCode. It is deliberately NOT a validator GRADER_SOURCE,
// so it can evolve without invalidating the content cache; it imports what it needs from grade-core, which
// is frozen for this wave.
//
// Authoring model for the workspace worker:
// - `files`: the learner's modules, keyed by repo-relative path, e.g. { 'src/cart.js': '...' }.
// - `tests`: the (possibly hidden) test files, keyed by path, e.g. { 'test/cart.test.js': '...' }. Each test
//   file is an ES module that calls the injected `test(name, async () => { ... })` global and uses the
//   injected `assert` (node:assert/strict). Test files import the learner's files by relative path
//   (`import { makeCart } from '../src/cart.js'`). For a TS project (`language: 'ts'`) author imports with
//   the `.js` extension (or extensionless); sources are transpiled and specifiers rewritten before the run.
// - Express/React/PGlite from the allowlist work exactly as in gradeCode; `inject`, `render`, `db`/`sql`
//   are available as globals when the project imports the matching library.
//
// runProject({ files, tests, language }) -> { pass, results: [{ name, pass, message }], stdout, stderr, timedOut }

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import esbuild from 'esbuild';
import {
  HARDENING_HEADER, INJECT_SOURCE, RUN_LIMITS, libraryPlan, writeStart, childExecArgv,
  run, withChildSlot, newRunSecret, sweepStaleTempDirs,
} from './grade-core.mjs';

const READY = RUN_LIMITS.READY;

/** Transpile a .ts/.tsx source to JS and rewrite relative specifiers (./a, ./a.ts) to point at the emitted .js. */
function transpileTs(source) {
  const out = esbuild.transformSync(source, { loader: 'ts', format: 'esm' }).code;
  // Rewrite the specifier in `import ... from '...'`, `export ... from '...'` and dynamic `import('...')`.
  return out.replace(/(\bfrom\s*|\bimport\s*\(\s*)(['"])(\.\.?\/[^'"]+?)\2/g, (m, lead, q, spec) => {
    const rewritten = spec.replace(/\.tsx?$/, '').replace(/\.jsx?$/, '');
    return `${lead}${q}${rewritten}.js${q}`;
  });
}

/** Normalise one authored path/source for the given language: TS becomes .js on disk with rewritten imports. */
function emit(tree, language) {
  const files = {};
  for (const [rel, source] of Object.entries(tree)) {
    if (language === 'ts' && /\.tsx?$/.test(rel)) files[rel.replace(/\.tsx?$/, '.js')] = transpileTs(source);
    else files[rel] = source;
  }
  return files;
}

const RUNNER = ({ reactServer, usesInject, hasPglite, testFiles }) => `${HARDENING_HEADER}
const LIBS = ${JSON.stringify(reactServer)};
const TEST_FILES = ${JSON.stringify(testFiles)};
let reactServer = null;
if (LIBS['react-dom/server']) { try { reactServer = await import(LIBS['react-dom/server']); } catch { reactServer = null; } }
const render = (element) => { if (!reactServer) throw new Error('render() needs react-dom/server: import React in your module or the test'); return reactServer.renderToStaticMarkup(element); };
const inject = async (...args) => (await import('./bf-inject.mjs')).inject(...args);
globalThis.inject = inject;
globalThis.render = render;
globalThis.bootforge = { inject, render };
${usesInject ? "await import('./bf-inject.mjs');" : ''}
${hasPglite ? `if (globalThis.__bfDb) { const __db = globalThis.__bfDb; globalThis.db = __db; globalThis.sql = async (t, p) => (await __db.query(t, p)).rows; globalThis.bootforge.db = __db; }` : ''}
const __registry = [];
globalThis.test = (name, fn) => { __push(__registry, { name: String(name), fn }); };
globalThis.it = globalThis.test;
globalThis.assert = __assertFns;
// Register every test by importing each test file. These imports are the project's own test modules, so the
// time budget has not started yet.
const __loadErrors = [];
for (const f of TEST_FILES) {
  try { await import(f); }
  catch (err) { __push(__loadErrors, { name: 'load ' + f, pass: false, message: String(err?.message ?? err).slice(0, 2000) }); }
}
// Delete our own source and the test files so learner code (which runs only when a test calls into it)
// cannot read the hidden suite's expectations off disk.
try { __unlink(new URL('./runner.mjs', import.meta.url)); } catch {}
for (const f of TEST_FILES) { try { __unlink(new URL(f, import.meta.url)); } catch {} }
await new Promise((resolve) => __stdoutWrite(${JSON.stringify(READY)}, resolve));
for (const e of __loadErrors) __push(results, e);
for (const t of __registry) {
  try { await t.fn(); __push(results, { name: t.name, pass: true }); }
  catch (err) { __push(results, { name: t.name, pass: false, message: String(err?.message ?? err).slice(0, 2000), ...((err && typeof err === 'object' && 'expected' in err) ? { expected: describe(err.expected), actual: describe(err.actual), operator: err.operator } : {}) }); }
}
report();
`;

/**
 * Write the learner's files and the test files to a temp tree, then run the tests in one hardened child.
 * @param {{ files: Record<string,string>, tests: Record<string,string>, language?: 'js'|'ts', timeoutMs?: number }} spec
 * @returns {Promise<{ pass: boolean, results: { name: string, pass: boolean, message?: string }[], stdout: string, stderr: string, timedOut: boolean }>}
 */
export async function runProject({ files = {}, tests = {}, language = 'js' } = {}) {
  if (!Object.keys(tests).length) return { pass: false, results: [{ name: 'tests', pass: false, message: 'runProject needs at least one test file' }], stdout: '', stderr: '', timedOut: false };
  sweepStaleTempDirs();
  const learnerFiles = emit(files, language);
  const testFilesMap = emit(tests, language);
  const allSources = [...Object.values(learnerFiles), ...Object.values(testFilesMap)];
  const plan = libraryPlan(allSources);
  const usesInject = Object.values(testFilesMap).some((s) => /\binject\s*\(/.test(s));
  const testFiles = Object.keys(testFilesMap).map((p) => './' + p.split(path.sep).join('/').replace(/^\.?\/*/, ''));
  const secret = newRunSecret();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bootforge-'));
  try {
    for (const [rel, source] of [...Object.entries(learnerFiles), ...Object.entries(testFilesMap)]) {
      const full = path.join(dir, rel);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, source);
    }
    fs.writeFileSync(path.join(dir, 'runner.mjs'), RUNNER({ reactServer: plan.reactServer, usesInject, hasPglite: Boolean(plan.pglite), testFiles }));
    fs.writeFileSync(path.join(dir, 'bf-inject.mjs'), INJECT_SOURCE);
    const execArgv = childExecArgv(writeStart(dir, plan));
    const { stdout, stderr, timedOut, truncated, exitCode, error, results } =
      await withChildSlot(() => run('runner.mjs', execArgv, dir, secret));
    if (timedOut) return { pass: false, results: [{ name: 'finishes in time', pass: false, message: truncated ? 'Output truncated: the project printed more than 1 MB.' : `Timed out after ${RUN_LIMITS.TIMEOUT_MS / 1000}s.` }], stdout, stderr, timedOut: true };
    if (!Array.isArray(results) || results.length === 0)
      return { pass: false, results: [{ name: 'project runs', pass: false, message: (stderr || error || `The test process exited with code ${exitCode} before reporting results.`).slice(0, 2000) }], stdout, stderr, timedOut: false };
    return { pass: results.every((r) => r.pass), results, stdout, stderr, timedOut: false };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
