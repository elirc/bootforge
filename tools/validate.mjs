// Validates content/build/*.json:
// - schema sanity (ids unique, required fields, quiz answer in range)
// - EVERY code exercise's reference solution is run against its own tests
// - every output exercise's `expected` matches nothing-empty
// - interactive formats (parsons, fill, spot, match, flashcard, steps) pass their own reference answer
// - strict courses (order >= 70, or `strict: true` on the course spec) may not make the correct option
//   the longest one, or strictly the shortest one, in more than 35% of quizzes or of steps checkpoints
// - d2+ code exercises meet a floor (2+ hints, 3+ tests, 2+ distinct expected values): a hard error in
//   strict courses, a report for the rest with --report-floor
// - content/retired.json ids must exist; retired exercises are still validated (old progress can reopen them)
// - --max-survivors <n>: also run tools/mutants.mjs on the selected code exercises and fail any exercise
//   with more than n surviving (non-allow-listed) mutants. Slow: use it with --course.
// Usage: node tools/validate.mjs [--course <id>] [--skip-run] [--concurrency <n>] [--no-cache] [--report-tells]
//                                [--report-floor] [--max-survivors <n>]
// Passing code exercises are remembered in .tmp/validate-cache.json and skipped until
// the exercise, the Node or TypeScript version, or the code grader changes.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import esbuild from 'esbuild';
import { gradeCode } from '../server/grade-core.mjs';
import { EXERCISE_FORMATS } from '../content/src/_lib.mjs';
import { INTERACTIVE_TYPES, interactiveErrors } from '../server/interactive-core.mjs';

// ---------- pure helpers (exported for tests) ----------

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const CACHE_VERSION = 2;
export const DEFAULT_CONCURRENCY = 4;
export const TELL_MIN_ORDER = 70;
export const TELL_MAX_RATE = 0.35;
export const TELL_MIN_ITEMS = 10;
/** Cap on "the correct option is strictly the shortest" (the over-correction of the longest-option tell). */
export const SHORTEST_MAX_RATE = 0.35;
/** d2+ code exercise floor (seat 5 F10). */
export const FLOOR = { hints: 2, tests: 3, distinctExpected: 2 };
/** Source files whose text decides a grading result; any edit invalidates every cache entry. */
export const GRADER_SOURCES = ['../server/grade-core.mjs', '../server/interactive-core.mjs', './validate.mjs'];
const TS_VERSION = (() => { try { return createRequire(import.meta.url)('typescript/package.json').version; } catch { return 'none'; } })();

const sha = (text) => crypto.createHash('sha256').update(text).digest('hex');

/** Hash of the runtime + grading code. Read once per process. */
export function graderFingerprint(readFile = (file) => fs.readFileSync(file, 'utf8')) {
  return sha(JSON.stringify([
    CACHE_VERSION, process.version, esbuild.version, TS_VERSION,
    ...GRADER_SOURCES.map((rel) => sha(readFile(path.join(HERE, rel)))),
  ]));
}

/** Cache key for one code exercise: everything that decides whether its solution/starter run passes. */
export function exerciseCacheKey(ex, fingerprint) {
  return sha(JSON.stringify([
    fingerprint, ex.type, ex.language ?? null, ex.solution ?? null, ex.starter ?? null, ex.tests ?? null,
  ]));
}

export const isCacheHit = (entries, ex, fingerprint) => entries?.[ex.id] === exerciseCacheKey(ex, fingerprint);

/**
 * Apply this run's results on top of whatever is on disk now.
 * `updates` maps exercise id -> key (passed) or null (failed / removed: forget it).
 */
export function mergeCacheEntries(diskEntries, updates) {
  const merged = { ...(diskEntries ?? {}) };
  for (const [id, key] of updates instanceof Map ? updates : Object.entries(updates)) {
    if (key) merged[id] = key;
    else delete merged[id];
  }
  return merged;
}

export function readCacheEntries(file) {
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (data?.version === CACHE_VERSION && data.entries && typeof data.entries === 'object') return data.entries;
  } catch { /* a missing or corrupt cache is just an empty cache */ }
  return {};
}

const sleepSync = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/**
 * Merge `updates` into the cache file. Safe when several validators run at once:
 * a short-lived lock serialises read-merge-write, and the write itself is temp file + rename,
 * so a reader never sees a partial file. Failing to get the lock only risks a later re-run.
 */
export function writeCacheEntries(file, updates) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const lock = file + '.lock';
  let locked = false;
  for (let attempt = 0; attempt < 60 && !locked; attempt++) {
    try {
      fs.closeSync(fs.openSync(lock, 'wx'));
      locked = true;
    } catch {
      try { if (Date.now() - fs.statSync(lock).mtimeMs > 15000) fs.rmSync(lock, { force: true }); } catch { /* lock vanished */ }
      sleepSync(50);
    }
  }
  try {
    const entries = mergeCacheEntries(readCacheEntries(file), updates);
    const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ version: CACHE_VERSION, entries }));
    for (let attempt = 0; ; attempt++) {
      try { fs.renameSync(tmp, file); break; } catch (err) {
        // Windows briefly refuses to replace a file another process has open.
        if (attempt >= 20) { fs.rmSync(tmp, { force: true }); throw err; }
        sleepSync(25);
      }
    }
    return entries;
  } finally {
    if (locked) fs.rmSync(lock, { force: true });
  }
}

/** Multiple-choice items (3+ options) a learner could answer by picking the longest option. */
export function tellItems(course) {
  const quiz = [];
  const steps = [];
  for (const m of course.modules ?? [])
    for (const l of m.lessons ?? [])
      for (const ex of l.exercises ?? []) {
        if (ex.type === 'quiz' && Array.isArray(ex.options)) quiz.push({ id: ex.id, options: ex.options, answerIndex: ex.answerIndex });
        else if (ex.type === 'steps' && Array.isArray(ex.steps))
          for (const [i, st] of ex.steps.entries())
            if (Array.isArray(st?.options)) steps.push({ id: `${ex.id}#${i + 1}`, options: st.options, answerIndex: st.answerIndex });
      }
  const usable = (it) => it.options.length >= 3 && Number.isInteger(it.answerIndex) && it.answerIndex >= 0 && it.answerIndex < it.options.length;
  return { quiz: quiz.filter(usable), steps: steps.filter(usable) };
}

/** How often the correct option is strictly the longest (by trimmed text length). */
export function longestOptionStats(items) {
  const offenders = [];
  for (const it of items) {
    const lengths = it.options.map((o) => String(o).trim().length);
    const correct = lengths[it.answerIndex];
    if (lengths.every((n, i) => i === it.answerIndex || n < correct)) offenders.push(it.id);
  }
  return { count: items.length, longest: offenders.length, rate: items.length ? offenders.length / items.length : 0, offenders };
}

/** How often the correct option is strictly the shortest (by trimmed text length). */
export function shortestOptionStats(items) {
  const offenders = [];
  for (const it of items) {
    const lengths = it.options.map((o) => String(o).trim().length);
    const correct = lengths[it.answerIndex];
    if (lengths.every((n, i) => i === it.answerIndex || n > correct)) offenders.push(it.id);
  }
  return { count: items.length, shortest: offenders.length, rate: items.length ? offenders.length / items.length : 0, offenders };
}

export const overTellCap = (stats) => stats.count >= TELL_MIN_ITEMS && stats.rate > TELL_MAX_RATE;
export const overShortestCap = (stats) => stats.count >= TELL_MIN_ITEMS && stats.rate > SHORTEST_MAX_RATE;
const pct = (rate) => `${(rate * 100).toFixed(1)}%`;

/**
 * Strict courses get the answer-tell caps and the d2+ floor as hard errors: every course with order >= 70,
 * plus any course whose spec opts in with `strict: true` (older courses, once retrofitted).
 */
export const isStrictCourse = (course) => course?.order >= TELL_MIN_ORDER || course?.strict === true;

/** Errors for a strict course whose correct answers are too often the longest, or strictly the shortest, option. */
export function tellErrors(course) {
  if (!isStrictCourse(course)) return [];
  const items = tellItems(course);
  const errs = [];
  for (const [label, list] of [['quizzes', items.quiz], ['steps checkpoints', items.steps]]) {
    const stats = longestOptionStats(list);
    if (overTellCap(stats))
      errs.push(`${course.id}: correct option is the longest in ${pct(stats.rate)} of ${label} with 3+ options (${stats.longest}/${stats.count}, cap ${pct(TELL_MAX_RATE)}) — e.g. ${stats.offenders.slice(0, 5).join(', ')}`);
    const short = shortestOptionStats(list);
    if (overShortestCap(short))
      errs.push(`${course.id}: correct option is strictly the shortest in ${pct(short.rate)} of ${label} with 3+ options (${short.shortest}/${short.count}, cap ${pct(SHORTEST_MAX_RATE)}) — e.g. ${short.offenders.slice(0, 5).join(', ')}`);
  }
  return errs;
}

/** Literal expected values a code exercise's tests compare against (fnEx-style and SQL rows), when they can be read. */
export function expectedValues(ex) {
  const out = [];
  for (const t of ex.tests ?? []) {
    if (typeof t.code !== 'string') continue;
    const m = /assert\.deepStrictEqual\((?:got|rows), ([\s\S]*?)\);\s*(?:\n|$)/.exec(t.code);
    if (m) out.push(m[1].trim());
  }
  return out;
}

/** Floor problems for one d2+ code exercise (empty when it meets the floor or is d1). */
export function floorIssues(ex) {
  if (ex.type !== 'code' || !(ex.difficulty >= 2)) return [];
  const issues = [];
  const hints = (ex.hints ?? []).length;
  const tests = (ex.tests ?? []).filter((t) => typeof t.typeTests !== 'string').length;
  if (hints < FLOOR.hints) issues.push(`${hints} hint${hints === 1 ? '' : 's'} (floor ${FLOOR.hints})`);
  if (tests < FLOOR.tests) issues.push(`${tests} test${tests === 1 ? '' : 's'} (floor ${FLOOR.tests})`);
  const expected = expectedValues(ex);
  // Only judged when every runtime test's expected value could be read (fnEx- and SQL-style tests).
  if (expected.length && expected.length === tests && new Set(expected).size < FLOOR.distinctExpected)
    issues.push(`${new Set(expected).size} distinct expected value (floor ${FLOOR.distinctExpected}: a constant could pass)`);
  return issues;
}

/** content/retired.json: an array of exercise ids (or { id, reason } objects). Missing file = nothing retired. */
export function readRetiredIds(file = path.resolve('content/retired.json')) {
  if (!fs.existsSync(file)) return { ids: [], error: null };
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!Array.isArray(data)) return { ids: [], error: 'content/retired.json must be a JSON array of exercise ids' };
    const ids = data.map((item) => (typeof item === 'string' ? item : item?.id));
    const bad = ids.filter((id) => typeof id !== 'string' || !id);
    return { ids: ids.filter((id) => typeof id === 'string' && id), error: bad.length ? `content/retired.json has ${bad.length} entr${bad.length === 1 ? 'y' : 'ies'} without an id` : null };
  } catch (err) {
    return { ids: [], error: `content/retired.json is not valid JSON (${String(err?.message ?? err).slice(0, 80)})` };
  }
}

// ---------- CLI ----------

async function main() {
  const BUILD = path.resolve('content/build');
  const CACHE_FILE = path.resolve('.tmp/validate-cache.json');
  const args = process.argv.slice(2);
  const only = args.includes('--course') ? args[args.indexOf('--course') + 1] : null;
  const skipRun = args.includes('--skip-run');
  const noCache = args.includes('--no-cache');
  const reportTells = args.includes('--report-tells');
  const reportFloor = args.includes('--report-floor');
  const maxSurvivors = args.includes('--max-survivors') ? Number(args[args.indexOf('--max-survivors') + 1]) : null;
  if (maxSurvivors !== null && !(Number.isInteger(maxSurvivors) && maxSurvivors >= 0)) {
    console.error('--max-survivors needs a non-negative integer');
    process.exit(2);
  }
  const retiredFile = readRetiredIds();
  const retired = new Set(retiredFile.ids);
  const floorReport = [];
  const workerCount = args.includes('--concurrency') ? Math.max(1, Number(args[args.indexOf('--concurrency') + 1]) || DEFAULT_CONCURRENCY) : DEFAULT_CONCURRENCY;

  const files = fs
    .readdirSync(BUILD)
    .filter((f) => f.endsWith('.json'))
    .filter((f) => !only || f === `${only}.json`)
    .sort();

  const errors = [];
  const allIds = new Set();
  const codeExercises = [];
  const reviewReferences = [];
  const challengeIds = [];
  const courseIds = [];
  const tellTotals = { quiz: { count: 0, longest: 0 }, steps: { count: 0, longest: 0 } };
  let total = 0;
  let retiredHere = 0;
  if (!files.length) errors.push(`no built courses matched${only ? ` ${only}` : ''}`);
  if (retiredFile.error) errors.push(retiredFile.error);

  for (const f of files) {
    const course = JSON.parse(fs.readFileSync(path.join(BUILD, f), 'utf8'));
    for (const key of ['id', 'title', 'description', 'modules'])
      if (!course[key]) errors.push(`${f}: course missing ${key}`);
    if (course.id) courseIds.push(course.id);
    for (const m of course.modules ?? []) {
      if (!m.lessons?.length) errors.push(`${course.id}/${m.id}: module has no lessons`);
      for (const l of m.lessons ?? []) {
        if (!l.explanation || l.explanation.length < 100)
          errors.push(`${course.id}/${m.id}/${l.id}: explanation missing or too short`);
        if (!l.exercises?.length) errors.push(`${course.id}/${m.id}/${l.id}: no exercises`);
        for (const ex of l.exercises ?? []) {
          total++;
          if (allIds.has(ex.id)) errors.push(`duplicate id: ${ex.id}`);
          allIds.add(ex.id);
          if (!ex.prompt) errors.push(`${ex.id}: missing prompt`);
          if (!ex.explanation) errors.push(`${ex.id}: missing explanation`);
          if (![1, 2, 3].includes(ex.difficulty)) errors.push(`${ex.id}: bad difficulty`);
          if (!(ex.xp > 0)) errors.push(`${ex.id}: bad xp`);
          if (ex.format !== undefined && !EXERCISE_FORMATS.includes(ex.format))
            errors.push(`${ex.id}: unknown format ${ex.format}`);
          if (ex.skills !== undefined && (!Array.isArray(ex.skills) || !ex.skills.length || ex.skills.some((s) => typeof s !== 'string' || !/^[a-z0-9]+(?:[/-][a-z0-9]+)*$/.test(s)) || new Set(ex.skills).size !== ex.skills.length))
            errors.push(`${ex.id}: skills must be unique stable ids`);
          if (ex.reviewOf !== undefined) reviewReferences.push([ex.id, ex.reviewOf]);
          if (retired.has(ex.id)) retiredHere++;
          // A retired challenge no longer needs an alternate.
          if (ex.difficulty === 3 && !retired.has(ex.id)) challengeIds.push(ex.id);
          if (ex.type === 'code' && !retired.has(ex.id)) {
            const issues = floorIssues(ex);
            if (issues.length) {
              if (isStrictCourse(course)) errors.push(`${ex.id}: below the d2+ floor — ${issues.join(', ')}`);
              else floorReport.push({ course: course.id, id: ex.id, issues });
            }
          }
          if (ex.type === 'quiz') {
            if (!(ex.options?.length >= 2)) errors.push(`${ex.id}: quiz needs 2+ options`);
            if (!(ex.answerIndex >= 0 && ex.answerIndex < ex.options.length))
              errors.push(`${ex.id}: answerIndex out of range`);
            if (new Set(ex.options).size !== ex.options.length)
              errors.push(`${ex.id}: duplicate quiz options`);
          } else if (ex.type === 'output') {
            if (!ex.code) errors.push(`${ex.id}: output exercise missing code`);
            if (!ex.expected) errors.push(`${ex.id}: output exercise missing expected`);
          } else if (ex.type === 'code') {
            if (!ex.solution) errors.push(`${ex.id}: missing solution`);
            if (!ex.tests?.length) errors.push(`${ex.id}: missing tests`);
            if (!['js', 'ts'].includes(ex.language)) errors.push(`${ex.id}: bad language`);
            codeExercises.push(ex);
          } else if (ex.type === 'written') {
            if (!ex.solution?.trim()) errors.push(`${ex.id}: written response needs a model answer`);
            if (ex.starter !== undefined && typeof ex.starter !== 'string') errors.push(`${ex.id}: bad written starter`);
            if (!Array.isArray(ex.rubric) || !ex.rubric.length || ex.rubric.some((r) => !r || typeof r.id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(r.id) || typeof r.label !== 'string' || !r.label.trim()) || new Set(ex.rubric.map((r) => r.id)).size !== ex.rubric.length)
              errors.push(`${ex.id}: written rubric needs unique ids and nonempty labels`);
          } else if (INTERACTIVE_TYPES.includes(ex.type)) {
            for (const problem of interactiveErrors(ex)) errors.push(`${ex.id}: ${problem}`);
          } else {
            errors.push(`${ex.id}: unknown type ${ex.type}`);
          }
        }
      }
    }
    // Answer tells: errors for strict courses, an opt-in warning for the others.
    errors.push(...tellErrors(course));
    if (reportTells && !isStrictCourse(course)) {
      const items = tellItems(course);
      const q = longestOptionStats(items.quiz);
      const st = longestOptionStats(items.steps);
      const qs = shortestOptionStats(items.quiz);
      const sts = shortestOptionStats(items.steps);
      tellTotals.quiz.count += q.count; tellTotals.quiz.longest += q.longest; tellTotals.quiz.shortest = (tellTotals.quiz.shortest ?? 0) + qs.shortest;
      tellTotals.steps.count += st.count; tellTotals.steps.longest += st.longest; tellTotals.steps.shortest = (tellTotals.steps.shortest ?? 0) + sts.shortest;
      if (overTellCap(q) || overTellCap(st) || overShortestCap(qs) || overShortestCap(sts))
        console.warn(`warning: ${course.id} (order ${course.order}): correct option is the longest in ${pct(q.rate)} of quizzes (${q.longest}/${q.count}), ${pct(st.rate)} of steps checkpoints (${st.longest}/${st.count}); strictly the shortest in ${pct(qs.rate)} / ${pct(sts.rate)}`);
    }
  }

  // A selected course can review an exercise in another built course.
  const knownIds = only ? new Set(fs.readdirSync(BUILD).filter((f) => f.endsWith('.json')).flatMap((f) => {
    const c = JSON.parse(fs.readFileSync(path.join(BUILD, f), 'utf8'));
    return (c.modules ?? []).flatMap((m) => (m.lessons ?? []).flatMap((l) => (l.exercises ?? []).map((ex) => ex.id)));
  })) : allIds;
  for (const [id, target] of reviewReferences)
    if (typeof target !== 'string' || target === id || !knownIds.has(target)) errors.push(`${id}: reviewOf must reference another existing exercise`);
  // Every challenge needs a designated alternate (an exercise whose reviewOf is the challenge)
  // so the review scheduler can test the same skill with a different task.
  const reviewed = new Set(reviewReferences.map(([, target]) => target));
  for (const id of challengeIds) if (!reviewed.has(id)) errors.push(`${id}: difficulty-3 challenge has no alternate (add reviewOf: '${id}' to another exercise in the course)`);

  // Retired ids must name real exercises (checked against every built course, not just the selected one).
  if (retired.size) {
    const unknown = [...retired].filter((id) => !knownIds.has(id));
    if (unknown.length) errors.push(`content/retired.json lists ${unknown.length} unknown exercise id(s), e.g. ${unknown.slice(0, 3).join(', ')}`);
  }
  if (reportFloor) {
    const byCourse = new Map();
    for (const row of floorReport) byCourse.set(row.course, [...(byCourse.get(row.course) ?? []), row]);
    for (const [courseId, rows] of byCourse) {
      console.warn(`floor: ${courseId}: ${rows.length} d2+ code exercise(s) below the floor`);
      for (const row of rows.slice(0, 8)) console.warn(`  - ${row.id}: ${row.issues.join(', ')}`);
      if (rows.length > 8) console.warn(`  … and ${rows.length - 8} more`);
    }
    console.log(`Floor report (non-strict courses): ${floorReport.length} d2+ code exercises below 2 hints / 3 tests / 2 distinct expected values`);
  }
  if (reportTells) {
    const line = (t) => `longest ${t.count ? pct(t.longest / t.count) : 'n/a'} (${t.longest}/${t.count}), shortest ${t.count ? pct((t.shortest ?? 0) / t.count) : 'n/a'}`;
    console.log(`Answer tells, non-strict courses: quizzes ${line(tellTotals.quiz)}; steps checkpoints ${line(tellTotals.steps)}`);
  }
  console.log(`Schema pass: ${files.length} courses, ${total} exercises${retiredHere ? ` (${retiredHere} retired, still validated)` : ''}, ${errors.length} schema errors`);

  if (!skipRun && codeExercises.length) {
    const fingerprint = graderFingerprint();
    const cached = noCache ? {} : readCacheEntries(CACHE_FILE);
    const queue = codeExercises.filter((ex) => !isCacheHit(cached, ex, fingerprint));
    const hits = codeExercises.length - queue.length;
    const toRun = queue.length;
    // id -> key for clean passes, null for anything the cache must forget.
    const updates = new Map();
    if (!noCache) {
      // Drop entries for exercises that no longer exist in the courses this run validated.
      const live = new Set(codeExercises.map((ex) => ex.id));
      for (const id of Object.keys(cached))
        if (!live.has(id) && courseIds.some((c) => id.startsWith(c + '/'))) updates.set(id, null);
    }
    const flush = () => {
      if (noCache || !updates.size) return;
      try {
        writeCacheEntries(CACHE_FILE, updates);
        updates.clear();
      } catch (err) {
        console.warn(`cache: could not write (${String(err?.message ?? err).slice(0, 120)})`);
      }
    };

    console.log(`Running ${toRun} reference solutions against their tests...`);
    let done = 0;
    const workers = Array.from({ length: workerCount }, async () => {
      while (queue.length) {
        const ex = queue.shift();
        let clean = true;
        const fail = (message) => { clean = false; errors.push(message); };
        try {
          const { pass, results } = await gradeCode(ex.solution, ex.language, ex.tests);
          if (!pass) {
            const failed = results.filter((r) => !r.pass);
            fail(
              `${ex.id}: SOLUTION FAILS — ${failed.map((r) => `${r.name}: ${r.message ?? ''}`).join(' | ').slice(0, 300)}`
            );
          }
          // Every starter must leave real work: it may not already pass the tests.
          if (ex.starter?.trim()) {
            const starterResult = await gradeCode(ex.starter, ex.language, ex.tests);
            if (starterResult.pass) fail(`${ex.id}: starter already passes all tests`);
          }
        } catch (err) {
          fail(`${ex.id}: grader crashed — ${String(err).slice(0, 200)}`);
        }
        // Only a clean pass (solution passes, starter does not) is remembered.
        updates.set(ex.id, clean ? exerciseCacheKey(ex, fingerprint) : null);
        done++;
        if (done % 100 === 0) {
          console.log(`  ${done}/${toRun}`);
          flush(); // keep progress if a long run is interrupted
        }
      }
    });
    await Promise.all(workers);
    flush();
    console.log(noCache ? `cache: disabled, ${toRun} run` : `cache: ${hits} hits, ${toRun} run`);
  }

  if (maxSurvivors !== null && codeExercises.length) {
    const { runMutants } = await import('./mutants.mjs');
    console.log(`Running mutants for ${codeExercises.length} code exercises (max ${maxSurvivors} surviving per exercise)...`);
    const results = await runMutants(codeExercises.filter((ex) => !retired.has(ex.id)), { concurrency: workerCount, useCache: !noCache });
    for (const entry of results)
      if (entry.survivors.length > maxSurvivors)
        errors.push(`${entry.id}: ${entry.survivors.length} surviving mutant(s) (max ${maxSurvivors}) — ${entry.survivors.slice(0, 4).map((m) => `${m.id}: ${m.line.slice(0, 60)}`).join(' | ')}`);
  }

  if (errors.length) {
    console.error(`\n${errors.length} ERRORS:`);
    for (const e of errors) console.error('  - ' + e);
    process.exit(1);
  }
  console.log('\nAll content valid. ✓');
}

// Run the CLI only when executed directly, so tests can import the helpers above.
if (path.basename(process.argv[1] ?? '') === 'validate.mjs') await main();
