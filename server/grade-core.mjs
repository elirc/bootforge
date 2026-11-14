// Core code-grading harness, shared by the live server and the content validator.
// Runs learner code in a separate `node` process (server/grade-runner.mjs) with a hard timeout.
// TypeScript is type-checked in a worker thread (server/typecheck.mjs) alongside the run.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import esbuild from 'esbuild';
import { typecheck, typeTestLabels, analyzeSource } from './typecheck.mjs';
import { ensureDomBundle } from './dom-setup.mjs';

export { typecheck, warmTypechecker, stopTypechecker, typeTestLabels, analyzeSource } from './typecheck.mjs';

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
async function typeCheckResults(code, language, typeTests, dom = false) {
  let diagnostics;
  try {
    diagnostics = await typecheck({ code, typeTests, jsx: language === 'tsx', dom });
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

// ---- source rules: forbid and structure ----

/** Rules a code exercise may `forbid`, checked on the learner's syntax tree (see analyzeCode in typecheck-worker.mjs). */
export const FORBID_RULES = ['any', 'as', 'non-null', 'ts-ignore'];
export const STRUCTURE_RULES = ['maxFunctionLines', 'maxNesting', 'helpers', 'maxLiteralRepeats', 'allowLiterals'];
const FORBID_LABEL = { any: 'no `any`', as: 'no `as` casts', 'non-null': 'no `!` non-null assertions', 'ts-ignore': 'no `@ts-ignore`' };
const FORBID_ADVICE = {
  any: 'an explicit `any` type. Give the value a real type (or `unknown`, then narrow it).',
  as: 'a type assertion. Make the types line up instead of asserting them (`as const` is allowed).',
  'non-null': 'a `!` non-null assertion. Handle the missing case instead (a check, `?.` or `??`).',
  'ts-ignore': 'a suppression comment. Fix the error the comment hides.',
};

/** Problems with a `forbid` / `structure` declaration (the validator reports them; grading ignores bad entries). */
export function sourceRuleErrors(exercise) {
  const errs = [];
  const { forbid, structure } = exercise ?? {};
  if (forbid !== undefined) {
    if (!Array.isArray(forbid) || !forbid.length || forbid.some((r) => !FORBID_RULES.includes(r))) errs.push(`forbid must be a nonempty list of ${FORBID_RULES.join(', ')}`);
    else if (['any', 'as', 'non-null'].some((r) => forbid.includes(r)) && !TYPECHECK_LANGUAGES.includes(exercise.language)) errs.push('forbid any/as/non-null need language ts or tsx');
  }
  if (structure !== undefined) {
    if (!structure || typeof structure !== 'object' || Array.isArray(structure)) errs.push('structure must be an object');
    else {
      for (const key of Object.keys(structure)) if (!STRUCTURE_RULES.includes(key)) errs.push(`structure: unknown rule ${key}`);
      for (const key of ['maxFunctionLines', 'maxNesting', 'maxLiteralRepeats'])
        if (structure[key] !== undefined && !(Number.isInteger(structure[key]) && structure[key] >= (key === 'maxNesting' ? 0 : 1))) errs.push(`structure.${key} must be a positive integer`);
      if (structure.helpers !== undefined && (!Array.isArray(structure.helpers) || structure.helpers.some((h) => typeof h !== 'string' || !/^[A-Za-z_$][\w$]*$/.test(h)))) errs.push('structure.helpers must be a list of identifiers');
      if (!['maxFunctionLines', 'maxNesting', 'helpers', 'maxLiteralRepeats'].some((k) => structure[k] !== undefined)) errs.push('structure declares no rule');
    }
  }
  return errs;
}

/** Forbid results (always) and structure results (only once the tests pass). */
async function sourceRuleResults(code, language, forbid, structure, wantStructure) {
  let analysis;
  try {
    analysis = await analyzeSource({ code, language, forbid, structure: wantStructure ? structure : undefined });
  } catch (err) {
    return [{ name: 'Code rules', pass: false, infra: true, message: `The code-rule checker could not run (${String(err?.message ?? err).slice(0, 300)}). Submit again.` }];
  }
  const out = [];
  if (forbid.length) {
    const found = analysis.forbid;
    const lines = found.slice(0, 5).map((v) => `Line ${v.line} (\`${v.text}\`): ${FORBID_ADVICE[v.rule]}`);
    if (found.length > 5) lines.push(`… and ${found.length - 5} more`);
    out.push({
      name: `Code rules: ${forbid.map((r) => FORBID_LABEL[r]).join(', ')}`, pass: found.length === 0,
      ...(found.length ? { message: `This exercise forbids ${forbid.map((r) => FORBID_LABEL[r].replace(/^no /, '')).join(', ')}.\n${lines.join('\n')}` } : {}),
    });
  }
  for (const r of analysis.structure) out.push({ name: r.name, pass: r.pass, ...(r.message ? { message: r.message } : {}) });
  return out;
}

// ---- transform and run ----

async function toModule(code, language) {
  if (language === 'js' || !CODE_LANGUAGES.includes(language)) return code;
  const out = await esbuild.transform(code, { loader: language, format: 'esm', jsx: 'automatic', sourcefile: `solution.${language}` });
  return out.code;
}

/**
 * The node:test subset a learner's suite may import (test-writing exercises): test/it, describe/suite,
 * before/beforeEach/afterEach, test.skip/todo/only (only is ignored), and the real `mock`.
 * Registrations go to globalThis.__bootforgeSuite, which suite.run() in grade-runner.mjs resets per run.
 */
export const SUITE_SHIM = `// node:test stand-in for BootForge test-writing exercises.
export { mock } from 'node:test';
const reg = () => globalThis.__bootforgeSuite;
const scopes = [{ name: '', beforeEach: [], afterEach: [] }];
function register(name, options, fn, extra = {}) {
  if (typeof name === 'function') { fn = name; name = fn.name || 'test'; options = {}; }
  if (typeof options === 'function') { fn = options; options = {}; }
  const path = [...scopes.slice(1).map((s) => s.name), String(name)].join(' > ');
  reg().tests.push({
    name: path, fn: typeof fn === 'function' ? fn : () => {}, skip: Boolean(options?.skip || options?.todo || extra.skip),
    beforeEach: scopes.flatMap((s) => s.beforeEach), afterEach: scopes.flatMap((s) => s.afterEach).reverse(),
  });
}
export function test(name, options, fn) { register(name, options, fn); }
test.skip = (name, options, fn) => register(name, options, fn, { skip: true });
test.todo = test.skip;
test.only = test;
export const it = test;
export function describe(name, options, fn) {
  if (typeof options === 'function') fn = options;
  scopes.push({ name: String(name), beforeEach: [], afterEach: [] });
  try { fn?.(); } finally { scopes.pop(); }
}
describe.skip = () => {};
describe.only = describe;
export const suite = describe;
export function before(fn) { reg().before.push(fn); }
export function beforeEach(fn) { scopes[scopes.length - 1].beforeEach.push(fn); }
export function afterEach(fn) { scopes[scopes.length - 1].afterEach.push(fn); }
export function after() {}
export default test;
`;

/** Point a learner suite's node:test imports at the shim. */
export function rewriteNodeTest(jsCode) {
  return String(jsCode).replace(/(\bfrom\s*|\bimport\s*\(\s*|^\s*import\s*)(['"])(?:node:)?test\2/gm, '$1$2./bootforge-test.mjs$2');
}

async function runTests(code, language, tests, { env, html, suite } = {}) {
  let jsCode;
  try {
    jsCode = await toModule(code, language);
  } catch (err) {
    const name = language === 'jsx' ? 'JSX compiles' : language === 'js' ? 'code parses' : 'TypeScript compiles';
    return { pass: false, results: [{ name, pass: false, message: String(err?.message ?? err).slice(0, 500) }] };
  }
  const plainDom = env === 'dom';
  const dom = language === 'jsx' || language === 'tsx' || plainDom;
  let domBundle;
  if (dom) {
    try { domBundle = await ensureDomBundle(); } catch { domBundle = undefined; } // runner falls back to node_modules
  }
  const suiteConfig = suite && typeof suite === 'object'
    ? { subject: String(suite.subject ?? 'subject.js'), files: suite.files ?? {}, ...(Number.isInteger(suite.perTestMs) ? { perTestMs: Math.min(suite.perTestMs, 5000) } : {}) }
    : undefined;
  if (suiteConfig) jsCode = rewriteNodeTest(jsCode);
  const dir = makeGradeDir();
  const nonce = crypto.randomBytes(12).toString('hex');
  try {
    fs.writeFileSync(path.join(dir, 'solution.mjs'), jsCode);
    fs.writeFileSync(path.join(dir, 'tests.json'), JSON.stringify(tests));
    if (suiteConfig) fs.writeFileSync(path.join(dir, 'bootforge-test.mjs'), SUITE_SHIM);
    const preload = importedPackages(jsCode);
    fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({
      dom, domBundle, preload,
      ...(plainDom ? { env: 'dom', html: typeof html === 'string' ? html : '' } : {}),
      ...(suiteConfig ? { suite: suiteConfig } : {}),
    }));
    const { stdout, stderr, timedOut, exitCode, error } = await run([RUNNER, dir], dir, { setupMs: SETUP_MS, timeoutMs: dom ? DOM_TIMEOUT_MS : TIMEOUT_MS, nonce });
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
      const file = JSON.parse(fs.readFileSync(resultPath, 'utf8'));
      // Only the runner holds the nonce (sent over IPC after setup): a results file written by learner code is rejected.
      if (!file || file.nonce !== nonce) throw new Error('results not written by the runner');
      const results = file.results;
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
 * `options` may be the exercise itself (id, typecheck, typeTests, forbid, structure, env, html, suite are read
 * from it) or a bag with those fields:
 *   forbid     ['any'|'as'|'non-null'|'ts-ignore']: rejected from the syntax tree (one "Code rules" result)
 *   structure  { maxFunctionLines?, maxNesting?, helpers?, maxLiteralRepeats?, allowLiterals? }: checked after the tests pass
 *   env 'dom'  tests run in jsdom with DOM Testing Library globals; `html` is the fixture body before each test
 *   suite      { subject, files? }: the learner's code is a test suite (test-writing exercises; see content/src/_testing.mjs)
 * For ts/tsx the type check runs in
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
  const forbid = Array.isArray(opts.forbid) ? opts.forbid.filter((r) => FORBID_RULES.includes(r)) : [];
  const structure = opts.structure && typeof opts.structure === 'object' && !Array.isArray(opts.structure) ? opts.structure : undefined;
  const [typeResults, runtime, forbidResults] = await Promise.all([
    check ? typeCheckResults(String(code), language, opts.typeTests, opts.env === 'dom') : [],
    list.length ? runTests(code, language, list, { env: opts.env, html: opts.html, suite: opts.suite }) : null,
    forbid.length ? sourceRuleResults(String(code), language, forbid, undefined, false) : [],
  ]);
  // typeResults: how many leading results come from the type checker (the validator tells them apart).
  // Order: type checks, run-time tests, code rules (forbid), structure rules (only once everything else passes).
  const base = runtime
    ? { ...runtime, pass: runtime.pass && typeResults.every((r) => r.pass), results: [...typeResults, ...runtime.results] }
    : typeResults.length
      ? { pass: typeResults.every((r) => r.pass), results: typeResults }
      : null;
  if (!base) return { pass: false, results: [{ name: 'grader results', pass: false, message: 'This exercise has no tests.' }], typeResults: 0 };
  let results = [...base.results, ...forbidResults];
  if (structure && base.pass) results = [...results, ...(await sourceRuleResults(String(code), language, [], structure, true))];
  return { ...base, pass: results.every((r) => r.pass), results, typeResults: typeResults.length };
}

/**
 * Grade several versions of one exercise's code in ONE runner process (mutation testing: tools/mutate.mjs).
 * Same checks as gradeCode except `structure` (mutants are about the tests). A batch that times out or
 * crashes is retried one file at a time, so a looping mutant only costs its own timeout.
 * @returns {Promise<{ pass: boolean, results: object[], killedBy?: string }[]>}
 */
export async function gradeBatch(codes, language, tests, options = {}) {
  const opts = options ?? {};
  const list = Array.isArray(tests) ? tests : [];
  if (!list.length || opts.suite) return Promise.all(codes.map((c) => gradeCode(c, language, list, { ...opts, structure: undefined })));
  const check = typecheckEnabled({ id: opts.id, typecheck: opts.typecheck, typeTests: opts.typeTests, language });
  const forbid = Array.isArray(opts.forbid) ? opts.forbid.filter((r) => FORBID_RULES.includes(r)) : [];
  const staticResults = codes.map((c) => Promise.all([
    check ? typeCheckResults(String(c), language, opts.typeTests, opts.env === 'dom') : [],
    forbid.length ? sourceRuleResults(String(c), language, forbid, undefined, false) : [],
  ]));
  const compiled = await Promise.all(codes.map(async (c) => {
    try { return { js: await toModule(c, language) }; } catch (err) { return { error: String(err?.message ?? err).slice(0, 500) }; }
  }));
  const runnable = compiled.map((c, i) => [c, i]).filter(([c]) => c.js !== undefined);
  const runtime = new Array(codes.length);
  for (const [c, i] of compiled.map((c, i) => [c, i])) if (c.error) runtime[i] = { pass: false, results: [{ name: 'code compiles', pass: false, message: c.error }] };
  if (runnable.length) {
    const plainDom = opts.env === 'dom';
    const dom = language === 'jsx' || language === 'tsx' || plainDom;
    let domBundle;
    if (dom) { try { domBundle = await ensureDomBundle(); } catch { domBundle = undefined; } }
    const dir = makeGradeDir();
    const nonce = crypto.randomBytes(12).toString('hex');
    let batch = [];
    try {
      const preload = new Set();
      runnable.forEach(([c], k) => {
        fs.writeFileSync(path.join(dir, `solution-${k}.mjs`), c.js);
        for (const p of importedPackages(c.js)) preload.add(p);
      });
      fs.writeFileSync(path.join(dir, 'tests.json'), JSON.stringify(list));
      fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({
        dom, domBundle, preload: [...preload].slice(0, 20), batch: runnable.length,
        ...(plainDom ? { env: 'dom', html: typeof opts.html === 'string' ? opts.html : '' } : {}),
      }));
      const per = dom ? DOM_TIMEOUT_MS : TIMEOUT_MS;
      // The runner rewrites results.json after each file, so a timeout still leaves every finished file's rows.
      await run([RUNNER, dir], dir, { setupMs: SETUP_MS, timeoutMs: Math.min(per * runnable.length, per + 2000 * runnable.length), nonce });
      try {
        const file = JSON.parse(fs.readFileSync(path.join(dir, 'results.json'), 'utf8'));
        if (file?.nonce === nonce && Array.isArray(file.batch)) batch = file.batch;
      } catch {}
    } finally {
      removeDir(dir);
    }
    for (const [k, [, i]] of runnable.entries()) {
      const rows = batch[k];
      const valid = Array.isArray(rows) && rows.length > 0 && rows.every((r) => typeof r?.name === 'string' && typeof r.pass === 'boolean')
        && ((rows.length === 1 && rows[0].name === 'code loads without errors') || (rows.length === list.length && rows.every((r, j) => r.name === list[j].name)));
      runtime[i] = valid ? { pass: rows.every((r) => r.pass), results: rows } : null;
    }
    // Anything the batch did not finish (a timeout, a crash, process.exit in the code) is graded on its own.
    await Promise.all(runtime.map(async (r, i) => {
      if (r) return;
      runtime[i] = await runTests(codes[i], language, list, { env: opts.env, html: opts.html });
    }));
  }
  const statics = await Promise.all(staticResults);
  return runtime.map((r, i) => {
    const [typeRes, forbidRes] = statics[i];
    const results = [...typeRes, ...r.results, ...forbidRes];
    const firstFail = results.find((x) => !x.pass);
    return { pass: results.every((x) => x.pass), results, typeResults: typeRes.length, ...(firstFail ? { killedBy: firstFail.name } : {}) };
  });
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
function run(args, cwd, { setupMs = 0, timeoutMs = TIMEOUT_MS, nonce } = {}) {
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
      try { child.send({ type: 'bootforge:nonce', value: nonce ?? '' }); } catch {}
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
