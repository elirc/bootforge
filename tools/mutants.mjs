// Mutation testing for code exercises: does each exercise's test suite reject plausible one-edit bugs?
// For every code exercise, single-token mutants of the reference solution (boundaries, rounding, copies,
// .trim(), &&/||, ±1 on numeric literals, a dropped one-line guard; ORDER BY, LEFT JOIN, NOT NULL... for SQL)
// are graded with the real grader. A mutant that still passes is a "survivor": a bug the tests miss.
//
// Usage: node tools/mutants.mjs [--course <id>] [--id <exercise id>] [--json out.json] [--concurrency <n>]
//                               [--no-cache] [--limit <n exercises>] [--quiet]
// Known-equivalent classes are never generated (=== -> ==, ?? -> ||). Mutants an author has checked and found
// equivalent can be listed in content/mutants-allow.json: { "<exercise id>": ["<mutant id>", ...] }.
// Results are cached in .tmp/mutants-cache.json per exercise until its solution/tests or the grader change.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { gradeCode } from '../server/grade-core.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const MUTANTS_VERSION = 1;
/** At most this many sites per operator per exercise (first ones in source order). */
export const SITES_PER_OPERATOR = 2;
const sha = (text) => crypto.createHash('sha256').update(text).digest('hex');

// ---------- source masking: operators must not fire inside strings, comments, or regex literals ----------

/** Returns a copy of `src` of the same length where string/template/comment/regex contents are replaced by spaces. */
export function maskSource(src) {
  const out = src.split('');
  const blank = (from, to) => { for (let i = from; i < to; i++) if (out[i] !== '\n') out[i] = ' '; };
  let i = 0;
  let prevSignificant = '';
  while (i < src.length) {
    const c = src[i];
    const next = src[i + 1];
    if (c === '/' && next === '/') { const end = src.indexOf('\n', i); const stop = end < 0 ? src.length : end; blank(i, stop); i = stop; continue; }
    if (c === '/' && next === '*') { const end = src.indexOf('*/', i + 2); const stop = end < 0 ? src.length : end + 2; blank(i, stop); i = stop; continue; }
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      while (j < src.length && src[j] !== c) { if (src[j] === '\\') j++; j++; }
      blank(i + 1, j);
      i = j + 1;
      prevSignificant = c;
      continue;
    }
    // A regex literal can start where an expression is expected.
    if (c === '/' && (prevSignificant === '' || '(,=:[!&|?{};+-*%<>~^'.includes(prevSignificant) || /\breturn\s*$/.test(src.slice(Math.max(0, i - 8), i)))) {
      let j = i + 1;
      let inClass = false;
      while (j < src.length && src[j] !== '\n') {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === '[') inClass = true;
        else if (src[j] === ']') inClass = false;
        else if (src[j] === '/' && !inClass) break;
        j++;
      }
      if (src[j] === '/') { blank(i + 1, j); i = j + 1; prevSignificant = '/'; continue; }
    }
    if (!/\s/.test(c)) prevSignificant = c;
    i++;
  }
  return out.join('');
}

// ---------- operators ----------

/** [id, regex (global), replacement] applied to masked JS/TS source. */
export const JS_OPERATORS = [
  ['lt->le', / < /g, ' <= '], ['le->lt', / <= /g, ' < '], ['gt->ge', / > /g, ' >= '], ['ge->gt', / >= /g, ' > '],
  ['round->floor', /Math\.round\(/g, 'Math.floor('], ['floor->round', /Math\.floor\(/g, 'Math.round('],
  ['ceil->floor', /Math\.ceil\(/g, 'Math.floor('], ['floor->ceil', /Math\.floor\(/g, 'Math.ceil('],
  ['spread-array-alias', /\[\.\.\.([\w.$]+)\]/g, '$1'], ['spread-object-alias', /\{ ?\.\.\.([\w.$]+) ?\}/g, '$1'],
  ['slice-alias', /\.slice\(\)/g, ''], ['clone-alias', /structuredClone\(([\w.$]+)\)/g, '$1'],
  ['toSorted->sort', /\.toSorted\(/g, '.sort('], ['toReversed->reverse', /\.toReversed\(\)/g, '.reverse()'],
  ['drop-trim', /\.trim\(\)/g, ''], ['drop-toLowerCase', /\.toLowerCase\(\)/g, ''],
  ['and->or', / && /g, ' || '], ['or->and', / \|\| /g, ' && '],
  ['every->some', /\.every\(/g, '.some('], ['some->every', /\.some\(/g, '.every('],
  ['literal+1', /(?<![\w$.])(\d+)(?![\w.$])/g, (m) => String(Number(m) + 1)],
  ['literal-1', /(?<![\w$.])([1-9]\d*)(?![\w.$])/g, (m) => String(Number(m) - 1)],
  ['drop-guard', /^[ \t]*if \([^\n]*\) (?:return|throw)\b[^\n]*;[ \t]*$/gm, ''],
];

/** SQL operators, applied to the SQL text of query/DDL exercises (unmasked: the SQL lives in a template string). */
export const SQL_OPERATORS = [
  ['drop-order-by', /\s+ORDER BY\s+[^;`]*?(?=\s+LIMIT\b|\s*;|\s*`|\s*\)|$)/gi, ''],
  ['left->inner-join', /\bLEFT (?:OUTER )?JOIN\b/gi, 'JOIN'],
  ['count-col->count-star', /\bCOUNT\(\s*(?!\*)(?!DISTINCT)[\w.]+\s*\)/gi, 'COUNT(*)'],
  ['ge->gt', />=/g, '>'], ['le->lt', /<=/g, '<'],
  ['drop-desc', /\s+DESC\b/gi, ''],
  ['drop-not-null', /\s+NOT NULL\b/gi, ''], ['drop-unique', /\s+UNIQUE\b(?!\s*\()/gi, ''],
  ['drop-cascade', /\s+ON DELETE CASCADE\b/gi, ''], ['drop-check', /\s*CHECK\s*\((?:[^()]|\([^()]*\))*\)/gi, ''],
  ['drop-distinct', /\bDISTINCT\s+/gi, ''], ['having->where-and', /\bHAVING\b/gi, 'AND'],
  ['is-null->eq-null', /\bIS NULL\b/gi, '= NULL'], ['drop-coalesce', /\bCOALESCE\(([^,()]+),\s*0\)/gi, '$1'],
];

export const isSqlSolution = (solution) => /^export const (query|ddl|sql|migration|QUERY|SQL)\s*=\s*`/m.test(solution) && !/\bfunction\b|=>/.test(solution);

function applyAt(src, match, re, rep) {
  const single = new RegExp(re.source, re.flags.replace('g', ''));
  const replaced = typeof rep === 'function' ? rep(match[0]) : match[0].replace(single, rep);
  return src.slice(0, match.index) + replaced + src.slice(match.index + match[0].length);
}

const lineAt = (src, index) => src.slice(src.lastIndexOf('\n', index - 1) + 1, src.indexOf('\n', index) < 0 ? src.length : src.indexOf('\n', index)).trim();

/**
 * Single-edit mutants of a reference solution.
 * @returns {{ id: string, op: string, line: string, src: string }[]}
 */
export function generateMutants(solution, { sitesPerOperator = SITES_PER_OPERATOR } = {}) {
  const sql = isSqlSolution(solution);
  const scan = sql ? solution : maskSource(solution);
  const out = [];
  const seen = new Set([solution]);
  for (const [op, re, rep] of sql ? SQL_OPERATORS : JS_OPERATORS) {
    let k = 0;
    for (const match of scan.matchAll(re)) {
      if (k >= sitesPerOperator) break;
      // Literal ±1: skip array indexes like [0] → [1] only when the result is identical; keep everything else.
      const original = { 0: solution.slice(match.index, match.index + match[0].length), index: match.index };
      const src = applyAt(solution, original, re, rep);
      if (seen.has(src)) continue;
      seen.add(src);
      out.push({ id: `${op}@${k}`, op, line: lineAt(solution, match.index), src });
      k++;
    }
  }
  return out;
}

// ---------- grading ----------

const INVALID = new Set(['code loads without errors', 'TypeScript compiles', 'code runs', 'grader results']);
/** A mutant that cannot even load says nothing about the tests. */
export const isInvalidRun = (r) => !r.pass && r.results.length >= 1 && r.results.every((x) => x.pass || INVALID.has(x.name)) && r.results.some((x) => INVALID.has(x.name));

export function mutantsFingerprint(readFile = (f) => fs.readFileSync(f, 'utf8')) {
  return sha(JSON.stringify([MUTANTS_VERSION, process.version, esbuild.version, sha(readFile(path.join(HERE, '../server/grade-core.mjs'))), sha(readFile(path.join(HERE, 'mutants.mjs')))]));
}
export const exerciseKey = (ex, fingerprint) => sha(JSON.stringify([fingerprint, ex.language ?? null, ex.solution, ex.tests]));

export function readAllowList(file = path.resolve('content/mutants-allow.json')) {
  try { const data = JSON.parse(fs.readFileSync(file, 'utf8')); return data && typeof data === 'object' ? data : {}; } catch { return {}; }
}

function readCache(file) {
  try { const data = JSON.parse(fs.readFileSync(file, 'utf8')); if (data?.version === MUTANTS_VERSION && data.entries) return data.entries; } catch { /* empty cache */ }
  return {};
}
function writeCache(file, updates) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const entries = { ...readCache(file), ...updates };
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ version: MUTANTS_VERSION, entries }));
  for (let attempt = 0; ; attempt++) {
    try { fs.renameSync(tmp, file); return; } catch (err) { if (attempt > 20) { fs.rmSync(tmp, { force: true }); throw err; } Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25); }
  }
}

/**
 * Grade every mutant of every exercise. Returns one entry per exercise:
 * { id, course, mutants: [{ id, op, line, survived, invalid, allowed }], survivors: [...] }.
 */
export async function runMutants(exercises, { concurrency = 2, cacheFile = path.resolve('.tmp/mutants-cache.json'), useCache = true, allow = readAllowList(), onProgress } = {}) {
  const fingerprint = mutantsFingerprint();
  const cache = useCache ? readCache(cacheFile) : {};
  const updates = {};
  const results = [];
  const jobs = [];
  for (const ex of exercises) {
    const key = exerciseKey(ex, fingerprint);
    const entry = { id: ex.id, course: ex.id.split('/')[0], mutants: [] };
    results.push(entry);
    if (cache[ex.id]?.key === key) { entry.mutants = cache[ex.id].mutants; continue; }
    const mutants = generateMutants(ex.solution);
    entry.pending = mutants.length;
    entry.key = key;
    if (!mutants.length) { updates[ex.id] = { key, mutants: [] }; continue; }
    for (const m of mutants) jobs.push({ ex, entry, m });
  }
  let done = 0;
  const total = jobs.length;
  let sinceFlush = 0;
  const flush = () => { if (useCache && Object.keys(updates).length) { writeCache(cacheFile, updates); for (const k of Object.keys(updates)) delete updates[k]; } };
  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, async () => {
    while (jobs.length) {
      const { ex, entry, m } = jobs.shift();
      let r;
      try { r = await gradeCode(m.src, ex.language, ex.tests); } catch { r = { pass: false, results: [{ name: 'code runs', pass: false }] }; }
      entry.mutants.push({ id: m.id, op: m.op, line: m.line, survived: r.pass, invalid: isInvalidRun(r) });
      if (--entry.pending === 0) {
        entry.mutants.sort((a, b) => a.id.localeCompare(b.id));
        updates[ex.id] = { key: entry.key, mutants: entry.mutants };
        if (++sinceFlush >= 25) { sinceFlush = 0; flush(); }
      }
      onProgress?.(++done, total);
    }
  }));
  flush();
  for (const entry of results) {
    delete entry.pending;
    delete entry.key;
    const allowed = new Set(allow[entry.id] ?? []);
    for (const m of entry.mutants) m.allowed = allowed.has(m.id);
    entry.survivors = entry.mutants.filter((m) => m.survived && !m.allowed);
  }
  return results;
}

/** Per-course totals: valid (loadable) mutants, survivors (not allow-listed), rate, exercises with any survivor. */
export function summarize(results) {
  const byCourse = new Map();
  for (const entry of results) {
    const c = byCourse.get(entry.course) ?? { course: entry.course, exercises: 0, valid: 0, survivors: 0, exercisesWithSurvivors: 0 };
    c.exercises++;
    c.valid += entry.mutants.filter((m) => !m.invalid && !m.allowed).length;
    c.survivors += entry.survivors.length;
    if (entry.survivors.length) c.exercisesWithSurvivors++;
    byCourse.set(entry.course, c);
  }
  return [...byCourse.values()].map((c) => ({ ...c, rate: c.valid ? c.survivors / c.valid : 0 }));
}

/** Every built code exercise, optionally limited to one course or one id. */
export function loadCodeExercises({ buildDir = path.resolve('content/build'), course, id } = {}) {
  const out = [];
  for (const f of fs.readdirSync(buildDir).filter((name) => name.endsWith('.json')).sort()) {
    if (course && f !== `${course}.json`) continue;
    const c = JSON.parse(fs.readFileSync(path.join(buildDir, f), 'utf8'));
    for (const m of c.modules ?? []) for (const l of m.lessons ?? []) for (const ex of l.exercises ?? [])
      if (ex.type === 'code' && (!id || ex.id === id)) out.push(ex);
  }
  return out;
}

// ---------- CLI ----------

async function main() {
  const args = process.argv.slice(2);
  const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const course = opt('--course');
  const id = opt('--id');
  const jsonOut = opt('--json');
  const limit = opt('--limit') ? Number(opt('--limit')) : Infinity;
  const concurrency = Math.max(1, Number(opt('--concurrency')) || 2);
  const quiet = args.includes('--quiet');
  let exercises = loadCodeExercises({ course, id });
  if (Number.isFinite(limit)) exercises = exercises.slice(0, limit);
  if (!exercises.length) { console.error(`no code exercises matched${course ? ` course ${course}` : ''}${id ? ` id ${id}` : ''}`); process.exit(1); }
  const started = Date.now();
  let lastLog = 0;
  const results = await runMutants(exercises, {
    concurrency, useCache: !args.includes('--no-cache'),
    onProgress: (done, total) => { if (!quiet && (done === total || Date.now() - lastLog > 10000)) { lastLog = Date.now(); console.log(`  ${done}/${total} mutants graded`); } },
  });
  if (!quiet) for (const entry of results) {
    if (!entry.survivors.length) continue;
    console.log(`\n${entry.id}: ${entry.survivors.length} surviving of ${entry.mutants.filter((m) => !m.invalid).length}`);
    for (const m of entry.survivors) console.log(`  ${m.id.padEnd(26)} ${m.line.slice(0, 110)}`);
  }
  const summary = summarize(results);
  console.log('\ncourse                         exercises  valid  survivors  rate    exercises-with-survivors');
  for (const c of summary) console.log(`${c.course.padEnd(31)}${String(c.exercises).padEnd(11)}${String(c.valid).padEnd(7)}${String(c.survivors).padEnd(11)}${(c.rate * 100).toFixed(1).padStart(5)}%  ${c.exercisesWithSurvivors}`);
  const all = summary.reduce((t, c) => ({ valid: t.valid + c.valid, survivors: t.survivors + c.survivors }), { valid: 0, survivors: 0 });
  console.log(`TOTAL: ${all.survivors}/${all.valid} valid mutants survive (${all.valid ? ((all.survivors / all.valid) * 100).toFixed(1) : '0.0'}%), ${Math.round((Date.now() - started) / 1000)}s`);
  if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify({ summary, results }, null, 1));
}

if (path.basename(process.argv[1] ?? '') === 'mutants.mjs') await main();
