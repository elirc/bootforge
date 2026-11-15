// Wave D retirement plan: computes which exercises to hide and writes content/retired.json.
//
// Exercise ids carry learner progress, so nothing is ever deleted or moved. A retired exercise stays
// resolvable by id (old progress, history and reviews still point at it) but leaves lessons, practice,
// search, counts and completion (see server/content.ts). This script is the single source of the list.
// Each entry is `{ id, rule, reason }`, which the loader, the validator and tools/stats.mjs all accept.
//
// The guard (wave 17). Re-running the rules on a tree with new exercises used to retire some of the new
// ones and swap earlier picks (wave 16: 2,152 -> 2,161 entries). The plan is now pinned:
//   - every entry already in content/retired.json stays, with its rule and reason;
//   - content/retire-baseline.json lists the ids that had been considered when the plan was last decided
//     (one line per lesson). A baseline id that is not retired was kept, and stays kept;
//   - an id that is not in the baseline is new: a normal run never retires it;
//   - content/retire-keep.json (`{ "keep": { "<id>": "why" } }`) is an explicit keep list: those ids are
//     never retired, and a listed id that is pinned as retired comes back (a reviewable un-retire);
//   - exercises that carry a key-idea concept id (shared/key-ideas.ts, after content/concept-overlay.json)
//     are never retired by a new decision.
// So a normal run on any tree reproduces the pinned list (minus explicit keeps). New retirements happen only
// with `--extend`: the rules then run over the new ids only (pinned entries and kept ids are fixed inputs),
// print every proposed entry, and on a write add them to retired.json and add every current id to the
// baseline, so the change is one reviewable diff in two files.
//
// Rules, from report/04-council-review-2026-11.md (Wave D) and the seat reports, applied in this order
// (an exercise is claimed by the first rule that retires it):
//   exact-duplicate  the same exercise (same type and content) in two courses: keep the earlier course's.
//   retaught         material taught twice, keeping the home course's copy: sql-advanced's GROUP BY/HAVING
//                    lesson (near-twins in sql-data), git-workflow's bisect lesson (near-twins in debugging-craft),
//                    realtime-events' job-queue module (near-twins in background-jobs), errors-modules'
//                    closures-for-encapsulation (near-twins in functions-deep).
//   design-spec      design and architecture courses (29-32, 54-62): code exercises whose prompt spells the
//                    decision rule out as a list or table ("decision-as-spec") or gives the formula to transcribe.
//                    Mechanism simulators (state across calls, closures with methods, databases, timers) are kept.
//   near-duplicate   code drills in one lesson whose learner-written code (solution minus starter, normalized)
//                    is structurally near-identical: handler-* one-liners, status classifiers, LIKE drills,
//                    single-action reducers, element builders. Keep 1 per cluster of 2-3 and 2 per larger
//                    cluster, preferring more tests. Fix-the-bug and formatted tasks are not clustered.
//   systems-view     "Systems view" lessons outside the design track (1-28): keep about 8 (the d3 challenge, its
//                    alternate, the closing item, then the most varied of the rest).
//   reimplemented    a code exercise that rebuilds a function (same exported name, similar code or text) from a
//                    course its learners have already taken (a transitive PREREQS ancestor). Warmup bridges,
//                    systems-view copies, TypeScript retypings, projects and interview drills are left alone.
//   lab-recall       Practice Lab recall decks: at most 12 flashcards per course (typed-recall cards first, then
//                    the cards whose ideas are least covered elsewhere in the lab).
//   lab-trim         Practice Labs in the former electives and the design courses (17-32, 54-62): one review deck
//                    (the recall deck above); every other lab lesson keeps only its floor of the most varied items.
//
// Never retired: d3 challenges and their designated alternates, any `reviewOf` target, written exercises,
// test-writing exercises, the newer graded formats, anything in courses 63 and later, the last exercise of
// a lesson, and (guard) explicit keeps, key-idea carriers, kept baseline ids and, without --extend, new ids.
// Every lesson keeps at least 4 exercises (all of them when it has fewer) and at least one code exercise when
// it had one, so no lesson disappears.
//
// Usage: node tools/retire-plan.mjs [--dry] [--extend] [--fresh --dry] [--content <dir>] [--build <dir>]
//                                   [--clusters] [--sample <rule>[:<n>]] [--course <id>]   (npm run retire:plan)
//   --dry           print the summary without writing anything
//   --extend        let the rules consider ids that are new since the baseline (prints each proposal; a write
//                   updates content/retired.json and content/retire-baseline.json)
//   --fresh         ignore pins and the baseline and compute the plan from the content alone (the pre-guard
//                   behaviour, for comparison). Only allowed with --dry.
//   --init-baseline write content/retire-baseline.json from the current build when it does not exist yet
//   --content <dir> read build/, retired.json, retire-baseline.json, retire-keep.json, concept-overlay.json from
//                   <dir> instead of content/ (for a scratch copy); --build <dir> overrides only the build dir
//   --clusters      print every near-duplicate cluster (kept ids after +, retired after -)
//   --sample        print the prompts of n (default 12) retired exercises of one rule, spread across courses
//   --course        limit --clusters/--sample output to one course (the plan itself always covers everything)
//   --twins, --spec-debug   print the similarity behind the retaught rule / every design-spec match
//   --near <t>      try another near-duplicate threshold (default 0.78) without editing the script
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// ---------- tunables ----------
const LESSON_FLOOR = 4;
const RECALL_KEEP = 12;
const SYSTEMS_VIEW_KEEP = 8;
const DEFAULT_NEAR_DUP_THRESHOLD = 0.78; // structural similarity of normalized solutions
// SQL drills differ by a clause (ON vs WHERE, LAG vs LEAD), so they need to be closer to count as one drill.
const SQL_NEAR_DUP_THRESHOLD = 0.9;
const REIMPLEMENT_THRESHOLD = 0.6; // same exported name in an earlier course: structural or text similarity
const PROTECTED_FROM_ORDER = 63; // courses 63+ are reference quality (seat 2) or brand new
const DESIGN_ORDERS = new Set([29, 30, 31, 32, 54, 55, 56, 57, 58, 59, 60, 61, 62]);
const LAB_TRIM_ORDERS = new Set([17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 54, 55, 56, 57, 58, 59, 60, 61, 62]);
const LAB = 'practice-lab';
const RECALL_LESSON = 'recall-deck';
const SAFE_TYPES = new Set(['written', 'estimate', 'diagram', 'interview', 'calibrate', 'review']);
export const RULES = ['exact-duplicate', 'retaught', 'design-spec', 'near-duplicate', 'systems-view', 'reimplemented', 'lab-recall', 'lab-trim'];
/** Guard labels (see protection()); counted in the summary. */
export const GUARD_LABELS = ['explicit keep', 'kept by an earlier plan', 'new since the plan baseline', 'key-idea carrier'];

// ---------- inputs ----------
export function loadCourses(buildDir) {
  return fs.readdirSync(buildDir).filter((f) => f.endsWith('.json')).sort()
    .map((f) => JSON.parse(fs.readFileSync(path.join(buildDir, f), 'utf8')))
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

/** shared/paths.ts PREREQS ("best after" hints) as a Map courseId -> [courseId]. */
export function readPrereqs(file) {
  const source = fs.readFileSync(file, 'utf8');
  const block = source.slice(source.indexOf('export const PREREQS'), source.indexOf('};', source.indexOf('export const PREREQS')));
  const map = new Map();
  for (const m of block.matchAll(/'([\w-]+)':\s*\[([^\]]*)\]/g)) map.set(m[1], [...m[2].matchAll(/'([\w-]+)'/g)].map((x) => x[1]));
  return map;
}

/** Every concept id in shared/key-ideas.ts KEY_IDEAS (home entries and track repeats share ids). */
export function readKeyIdeaIds(file) {
  const source = fs.readFileSync(file, 'utf8');
  const start = source.indexOf('export const KEY_IDEAS');
  const block = source.slice(start, source.indexOf('\n};', start));
  return new Set([...block.matchAll(/\{\s*id:\s*["']([\w-]+)["']/g)].map((m) => m[1]));
}

const readJson = (file, fallback) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback);

/** content/retired.json -> Map id -> entry without the id (key order kept, so a rewrite is byte-identical). */
export function parseRetired(list) {
  const map = new Map();
  for (const entry of list ?? []) {
    if (typeof entry === 'string') { map.set(entry, {}); continue; }
    const { id, ...rest } = entry;
    map.set(id, rest);
  }
  return map;
}

/** content/retire-baseline.json -> Set of ids. Shape: { about, lessons: { "course/module/lesson": [slug, ...] } }. */
export function parseBaseline(json) {
  const ids = new Set();
  for (const [key, slugs] of Object.entries(json?.lessons ?? {})) for (const slug of slugs) ids.add(`${key}/${slug}`);
  return ids;
}
export function renderBaseline(ids) {
  const lessons = new Map();
  for (const id of ids) {
    const parts = id.split('/');
    const key = parts.slice(0, 3).join('/');
    if (!lessons.has(key)) lessons.set(key, []);
    lessons.get(key).push(parts.slice(3).join('/'));
  }
  const keys = [...lessons.keys()].sort();
  const about = 'Exercise ids the retirement plan had considered when it was last decided (tools/retire-plan.mjs). An id listed here and not in retired.json was kept and stays kept; an id missing here is new and is only considered by `--extend`. One line per lesson: "course/module/lesson": [slugs].';
  return '{\n  "about": ' + JSON.stringify(about) + ',\n  "lessons": {\n'
    + keys.map((k) => '    ' + JSON.stringify(k) + ': ' + JSON.stringify([...lessons.get(k)].sort())).join(',\n')
    + '\n  }\n}\n';
}

/** content/retire-keep.json -> Set of ids. Shape: { about, keep: { "<id>": "why" } } (an array of ids also works). */
export function parseKeep(json) {
  const keep = json?.keep ?? [];
  return new Set(Array.isArray(keep) ? keep : Object.keys(keep));
}

/** The concept ids an exercise carries once the concept overlay is applied (mirrors server/content.ts applyConceptOverlay). */
export function conceptsOf(ex, overlay = {}) {
  const skills = ex.skills ?? [];
  const merge = overlay.merge ?? {};
  const drop = new Set(overlay.remove?.[ex.id] ?? []);
  const out = new Set(skills.slice(0, 1));
  for (const id of skills.slice(1)) { const renamed = merge[id] ?? id; if (!drop.has(renamed) && !drop.has(id)) out.add(renamed); }
  for (const id of overlay.add?.[ex.id] ?? []) if (!drop.has(id)) out.add(id);
  return out;
}

// ---------- text similarity (TF-IDF cosine over prompt + code words) ----------
const STOP = new Set('the a an and or of to in is it that this for on with as be by are at from not your you its into when what which than then them they their was were has have had but if so do does can will one two each every only use used using return returns export function const let var true false null undefined new'.split(' '));
function textOf(ex) {
  const parts = [ex.prompt, ex.code, ex.solution, ex.template, ex.back, ex.expected];
  if (Array.isArray(ex.lines)) parts.push(ex.lines.join('\n'));
  if (Array.isArray(ex.options)) parts.push(ex.options.join('\n'));
  if (Array.isArray(ex.pairs)) parts.push(ex.pairs.map((p) => (Array.isArray(p) ? p.join(' ') : Object.values(p ?? {}).join(' '))).join('\n'));
  if (Array.isArray(ex.blanks)) parts.push(ex.blanks.map((b) => (typeof b === 'string' ? b : JSON.stringify(b))).join(' '));
  if (Array.isArray(ex.steps)) parts.push(ex.steps.map((s) => JSON.stringify(s)).join('\n'));
  return parts.filter((p) => typeof p === 'string').join('\n');
}
function words(text) {
  return (text.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? [])
    .flatMap((w) => w.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[\s_]+/))
    .map((w) => w.toLowerCase()).filter((w) => w.length > 1 && !STOP.has(w));
}
function cosine(a, b) {
  const [small, big] = a.vec.size < b.vec.size ? [a.vec, b.vec] : [b.vec, a.vec];
  let dot = 0;
  for (const [w, v] of small) { const u = big.get(w); if (u) dot += u * v; }
  return dot;
}

// ---------- structural similarity of code solutions ----------
const JS_KEYWORDS = new Set('async await break case catch class const continue default delete do else export extends finally for function if import in instanceof let new of return static super switch this throw try typeof var void while yield null undefined true false NaN Infinity'.split(' '));
const GLOBALS = new Set('Math Number String Object Array JSON Date Promise Map Set Error TypeError RangeError Symbol BigInt RegExp Intl console structuredClone parseInt parseFloat isNaN encodeURIComponent decodeURIComponent URL URLSearchParams Buffer crypto setTimeout clearTimeout process require module'.split(' '));
const SQL_WORDS = new Set('select from where and or not like in is null between order by group having limit offset join left right inner outer on as distinct count sum avg min max upper lower length coalesce insert into values update set delete create table primary key integer text real default unique check foreign references index if exists returning conflict do nothing case when then else end union all with asc desc cast round strftime date julianday ifnull nullif over partition rows range preceding following unbounded current row recursive row_number rank dense_rank ntile lag lead first_value last_value group_concat substr instr replace trim iif any glob escape collate nocase cascade restrict action'.split(' '));
function sqlTokens(s) {
  return (s.match(/'(?:[^']|'')*'|\d+(?:\.\d+)?|[A-Za-z_][A-Za-z0-9_]*|<=|>=|<>|!=|\|\||[^\s\w]/g) ?? [])
    .map((t) => (t[0] === "'" ? 'S' : /^\d/.test(t) ? 'N' : /^[A-Za-z_]/.test(t) ? (SQL_WORDS.has(t.toLowerCase()) ? t.toUpperCase() : 'I') : t));
}
const looksSql = (s) => /\b(SELECT|INSERT|UPDATE|DELETE|CREATE|WITH)\b/i.test(s) && /\b(FROM|INTO|SET|TABLE|AS)\b/i.test(s);
function structTokens(src) {
  const code = String(src ?? '').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/.*$/gm, '$1');
  const re = /`(?:\\[\s\S]|\$\{[^}]*\}|[^`\\])*`|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|\d[\d_]*(?:\.\d+)?(?:e\d+)?n?|[A-Za-z_$][\w$]*|=>|===|!==|==|!=|<=|>=|&&|\|\||\?\?|\?\.|\.\.\.|\+\+|--|[+\-*/%]=?|[^\s\w]/g;
  const out = [];
  const raw = code.match(re) ?? [];
  for (let i = 0; i < raw.length; i++) {
    const t = raw[i];
    const prev = raw[i - 1];
    const next = raw[i + 1];
    if (/^[`'"]/.test(t)) { const inner = t.slice(1, -1); out.push(...(looksSql(inner) ? sqlTokens(inner) : ['S'])); continue; }
    if (/^\d/.test(t)) { out.push('N'); continue; }
    if (/^[A-Za-z_$]/.test(t)) {
      if (JS_KEYWORDS.has(t) || GLOBALS.has(t)) out.push(t);
      else if (prev === '.' || prev === '?.') out.push(t); // property and method names carry the meaning (map vs filter)
      else if (next === ':' && (prev === '{' || prev === ',')) out.push('K'); // object keys are data
      else out.push('I');
      continue;
    }
    out.push(t);
  }
  return out;
}
function shingles(tokens, n = 3) {
  const bag = new Map();
  for (let i = 0; i + n <= tokens.length; i++) { const k = tokens.slice(i, i + n).join(' '); bag.set(k, (bag.get(k) ?? 0) + 1); }
  if (!bag.size && tokens.length) bag.set(tokens.join(' '), 1);
  return bag;
}
function bagJaccard(a, b) {
  let inter = 0, union = 0;
  for (const [k, v] of a) { const u = b.get(k) ?? 0; inter += Math.min(u, v); union += Math.max(u, v); }
  for (const [k, v] of b) if (!a.has(k)) union += v;
  return union ? inter / union : 0;
}
/** The part of a solution the learner writes: its lines minus the starter's (shared given helpers are not the drill). */
function learnerPart(ex) {
  const given = new Map();
  for (const line of String(ex.starter ?? '').split('\n')) { const t = line.trim(); if (t) given.set(t, (given.get(t) ?? 0) + 1); }
  return String(ex.solution ?? '').split('\n').filter((line) => {
    const t = line.trim();
    const n = given.get(t) ?? 0;
    if (n > 0) { given.set(t, n - 1); return false; }
    return true;
  }).join('\n');
}
function structSim(a, b) {
  a.struct ??= structTokens(learnerPart(a.ex));
  b.struct ??= structTokens(learnerPart(b.ex));
  const la = a.struct.length, lb = b.struct.length;
  if (!la || !lb || Math.min(la, lb) / Math.max(la, lb) < 0.75) return 0;
  a.shingles ??= shingles(a.struct);
  b.shingles ??= shingles(b.struct);
  return bagJaccard(a.shingles, b.shingles);
}

// ---------- design-spec detection ----------
function designSpecKind(ex) {
  if (ex.type !== 'code') return null;
  const sol = String(ex.solution ?? '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  const prompt = String(ex.prompt ?? '');
  // A mechanism simulator keeps state across calls or does I/O: classes, closures with methods, databases, timers.
  const stateful = /\bclass\s|\bthis\.|\bdb\b|\.prepare\(|\.exec\(|\bawait\b|\bsetTimeout\b|\byield\b|createHash|return\s*\{[^}]*\b\w+\s*\([^)]*\)\s*\{/.test(sol);
  if (stateful) return null;
  // ...or walks a structure. A decision rule may still loop over its inputs; a transcribed formula does not.
  const walks = /\bfor\s*\(|\bwhile\s*\(|\bnew (Map|Set|WeakMap)\b/.test(sol);
  const lines = sol.split('\n').filter((l) => l.trim()).length;
  const listed = (prompt.match(/^\s*(\d+[.)]|[-*•])\s+/gm) ?? []).length;
  const arrows = (prompt.match(/→|->/g) ?? []).length;
  const firstMatch = /first (matching )?rule|first match|in this order|rules?,? in order|checked in order|in priority order|the first rule that|top to bottom|first that applies|in order:/i.test(prompt);
  const condWords = (prompt.match(/\b(if|when|otherwise|unless|else)\b/gi) ?? []).length;
  // Outputs that are fixed labels: return 'x', = 'x', push('x'), ? 'x' : 'y'.
  const labels = (sol.match(/(return|=|push\(|\?|:)\s*(['"])[^'"\n]{2,}['"]/g) ?? []).length;
  const branches = (sol.match(/\bif\s*\(|\?\s*['"\w(]/g) ?? []).length;
  const table = /exactly this table|this table|following table/i.test(prompt) && /^\s*\|.*\|.*\|/m.test(prompt);
  const ruleList = table || firstMatch || arrows >= 2 || (listed >= 3 && condWords >= 2) || condWords >= 4;
  if (lines <= 30 && ((ruleList && labels >= (walks ? 3 : 2) && branches >= 2) || (table && labels >= 3))) return 'decision-as-spec';
  // A formula in a code span: an assignment with arithmetic, a Math.* call, or a bare arithmetic expression.
  const spans = (prompt.match(/`[^`\n]+`/g) ?? []).filter((span) => !/:\/\/|^`\//.test(span));
  const isFormula = (span) =>
    (/\w\s*=\s*[^=]/.test(span) && /[*/+]|\s-\s/.test(span)) ||
    /Math\.(ceil|floor|round|log2?|pow|sqrt|min|max)\(/.test(span) ||
    /[\w)]\s+[*/+]\s+[\w(]|[\w)]\s+-\s+[\w(]|\w\s*\*\*?\s*\w|\w\s*\/\s*\(/.test(span);
  const formulas = spans.filter(isFormula).length;
  if (formulas && !walks && lines <= (formulas >= 2 ? 16 : 12) && branches <= 3) return 'formula-transcription';
  return null;
}

const BRIDGE = 'warmup-bridge';
const GENERIC_EXPORTS = new Set(['query', 'ddl', 'sql', 'schema', 'handler', 'main', 'solve', 'reducer', 'app', 'run', 'migrate', 'seed', 'indexSql', 'statements', 'routes', 'config', 'create', 'parse', 'format', 'validate', 'render']);
const exportsOf = (ex) => [...String(ex.solution ?? '').matchAll(/export\s+(?:async\s+)?(?:function\*?|const|class)\s+([A-Za-z_$][\w$]*)/g)].map((m) => m[1]).filter((name) => !GENERIC_EXPORTS.has(name));
const isRecall = (rec) => rec.ex.type === 'flashcard' || rec.ex.type === 'quiz';
const CONCEPT = (skill) => !skill.includes('/');

/**
 * Computes the plan.
 * opts:
 *   prereqs      Map courseId -> [courseId] (shared/paths.ts PREREQS)
 *   pinned       Map id -> { rule, reason, ... } from content/retired.json; null = fresh plan (no guard)
 *   baseline     Set of ids considered by the last decided plan; null = fresh plan (no guard)
 *   extend       true lets the rules retire ids that are not in the baseline
 *   keep         Set of explicitly kept ids (never retired; a pinned one comes back)
 *   keyIdeaIds   Set of key-idea concept ids; carriers are never retired by a new decision
 *   overlay      content/concept-overlay.json (used to find carriers)
 *   nearThreshold, debug: { twins, specDebug }
 * Returns { records, lessons, retired: Map id -> entry, fresh: Set of ids retired by this run's rules,
 *   unretired: [id] (pinned but explicitly kept), unknownPinned: [id], clusters, guardCounts }.
 */
export function computePlan(courses, opts = {}) {
  const prereqs = opts.prereqs ?? new Map();
  const keep = opts.keep ?? new Set();
  const keyIdeaIds = opts.keyIdeaIds ?? new Set();
  const overlay = opts.overlay ?? {};
  const guarded = opts.pinned != null || opts.baseline != null;
  if (guarded && (!opts.pinned || !opts.baseline)) throw new Error('a guarded plan needs both the pinned list and the baseline');
  const baseline = opts.baseline ?? new Set();
  const extend = Boolean(opts.extend);
  const NEAR_DUP_THRESHOLD = opts.nearThreshold ?? DEFAULT_NEAR_DUP_THRESHOLD;
  const debug = opts.debug ?? {};
  const log = opts.log ?? console.log;

  /** One record per exercise, in catalog order. */
  const records = [];
  const lessons = [];
  const byId = new Map();
  for (const course of courses) for (const mod of course.modules) for (const lesson of mod.lessons) {
    const entry = { course, mod, lesson, key: `${course.id}/${mod.id}/${lesson.id}`, lab: mod.id === LAB, items: [] };
    lessons.push(entry);
    lesson.exercises.forEach((ex, index) => {
      const rec = { ex, id: ex.id, course, order: course.order, lessonEntry: entry, index, last: index === lesson.exercises.length - 1 };
      entry.items.push(rec);
      records.push(rec);
      byId.set(ex.id, rec);
    });
  }

  // TF-IDF vectors. Document frequencies come only from the courses the plan can touch, so authoring a protected course (63+) never shifts the plan.
  const df = new Map();
  for (const rec of records) {
    rec.words = words(textOf(rec.ex));
    if (rec.order < PROTECTED_FROM_ORDER) for (const w of new Set(rec.words)) df.set(w, (df.get(w) ?? 0) + 1);
  }
  const N = records.filter((rec) => rec.order < PROTECTED_FROM_ORDER).length;
  for (const rec of records) {
    const tf = new Map();
    for (const w of rec.words) tf.set(w, (tf.get(w) ?? 0) + 1);
    let norm = 0;
    const vec = new Map();
    for (const [w, n] of tf) { if (!df.has(w)) continue; const v = (1 + Math.log(n)) * Math.log(N / df.get(w)); vec.set(w, v); norm += v * v; }
    norm = Math.sqrt(norm) || 1;
    for (const [w, v] of vec) vec.set(w, v / norm);
    rec.vec = vec;
    delete rec.words;
  }

  // ---------- pins ----------
  const retired = new Map(); // id -> entry (rule, reason, ...)
  const unretired = [];
  const unknownPinned = [];
  if (guarded) {
    for (const [id, entry] of opts.pinned) {
      if (keep.has(id)) { unretired.push(id); continue; }
      if (!byId.has(id)) unknownPinned.push(id);
      retired.set(id, entry);
    }
  }

  // ---------- protections ----------
  const reviewTargets = new Set(records.map((r) => r.ex.reviewOf).filter(Boolean));
  const carries = (rec) => { for (const c of conceptsOf(rec.ex, overlay)) if (keyIdeaIds.has(c)) return true; return false; };
  function protection(rec) {
    const ex = rec.ex;
    if (keep.has(rec.id)) return 'explicit keep';
    if (guarded) {
      if (baseline.has(rec.id)) { if (!retired.has(rec.id)) return 'kept by an earlier plan'; }
      else if (!extend) return 'new since the plan baseline';
    }
    if (keyIdeaIds.size && carries(rec)) return 'key-idea carrier';
    if (rec.order >= PROTECTED_FROM_ORDER) return 'course 63+';
    if (ex.difficulty === 3) return 'd3 challenge';
    if (SAFE_TYPES.has(ex.type)) return `${ex.type} exercise`;
    if (ex.format === 'test-writing') return 'test-writing';
    if (reviewTargets.has(ex.id)) return 'reviewOf target';
    if (ex.reviewOf && byId.get(ex.reviewOf)?.ex.difficulty === 3) return 'alternate of a d3 challenge';
    if (rec.last) return 'last exercise of its lesson';
    return null;
  }
  const guardCounts = Object.fromEntries(GUARD_LABELS.map((l) => [l, 0]));
  for (const rec of records) {
    rec.protected = protection(rec);
    if (rec.protected in guardCounts && !retired.has(rec.id)) guardCounts[rec.protected]++; // pinned entries are not counted
  }

  // ---------- retirement with the lesson floor ----------
  const fresh = new Set();
  const live = (entry) => entry.items.filter((r) => !retired.has(r.id));
  function canRetire(rec) {
    if (rec.protected || retired.has(rec.id)) return false;
    const entry = rec.lessonEntry;
    const left = live(entry);
    if (left.length - 1 < Math.min(LESSON_FLOOR, entry.items.length)) return false;
    if (rec.ex.type === 'code' && entry.items.some((r) => r.ex.type === 'code') && left.filter((r) => r.ex.type === 'code').length <= 1) return false;
    return true;
  }
  function retire(rec, rule, reason) {
    if (!canRetire(rec)) return false;
    retired.set(rec.id, { rule, reason });
    fresh.add(rec.id);
    return true;
  }

  /**
   * Pick `keep` items from a list, most varied first: protected items always stay; then each round adds the item
   * that brings a new exercise type, or else is least similar to what is kept (ties: more tests, earlier position).
   */
  function pickVaried(items, keepCount, score = () => 0) {
    const kept = items.filter((r) => r.protected);
    const rest = items.filter((r) => !r.protected);
    while (kept.length < keepCount && rest.length) {
      let best = -1, bestScore = -Infinity;
      rest.forEach((r, i) => {
        const types = new Set(kept.map((k) => k.ex.type));
        const novelty = kept.length ? 1 - Math.max(...kept.map((k) => cosine(k, r))) : 1;
        const s = (types.has(r.ex.type) ? 0 : 2) + novelty + score(r) + (r.ex.tests?.length ?? 0) * 0.01 - i * 1e-6;
        if (s > bestScore) { bestScore = s; best = i; }
      });
      kept.push(...rest.splice(best, 1));
    }
    return { kept, dropped: rest };
  }

  // ---------- rule: exact duplicates across courses ----------
  function fingerprint(ex) {
    const norm = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
    switch (ex.type) {
      case 'fill': return `fill|${[...new Set(words(norm(ex.template)))].sort().join(' ')}|${JSON.stringify(ex.blanks)}`;
      case 'code': return `code|${norm(ex.solution)}|${(ex.tests ?? []).map((t) => norm(t.code)).join('|')}`;
      case 'output': return `output|${norm(ex.code)}`;
      case 'quiz': return `quiz|${norm(ex.prompt)}|${(ex.options ?? []).map(norm).join('|')}`;
      case 'flashcard': return `flashcard|${norm(ex.prompt)}|${norm(ex.back)}`;
      case 'parsons': return `parsons|${(ex.lines ?? []).map(norm).join('|')}`;
      case 'spot': return `spot|${norm(ex.code)}|${JSON.stringify(ex.bugLines)}`;
      case 'match': return `match|${JSON.stringify(ex.pairs)}`;
      case 'steps': return `steps|${JSON.stringify(ex.steps)}`;
      default: return `${ex.type}|${ex.id}`;
    }
  }
  const firstSeen = new Map();
  for (const rec of records) {
    const fp = fingerprint(rec.ex);
    const first = firstSeen.get(fp);
    if (!first) { firstSeen.set(fp, rec); continue; }
    if (first.course.id === rec.course.id) continue; // same-course repeats are handled as near-duplicates
    retire(rec, 'exact-duplicate', `identical to ${first.id}`);
  }

  // ---------- rule: re-taught material ----------
  const lessonsMatching = (courseId, test) => lessons.filter((e) => e.course.id === courseId && test(e));
  // `threshold` is the TF-IDF cosine to the nearest same-format item in the course that keeps the material.
  function retireTwins(sourceEntries, twinEntries, why, threshold) {
    const twins = twinEntries.flatMap((e) => e.items);
    for (const entry of sourceEntries) for (const rec of entry.items) {
      let best = null, bestSim = 0;
      for (const twin of twins) { if (twin.ex.type !== rec.ex.type && !(isRecall(twin) && isRecall(rec))) continue; const s = cosine(rec, twin); if (s > bestSim) { bestSim = s; best = twin; } }
      if (debug.twins) log(`twin ${bestSim.toFixed(2)} ${rec.id} ~ ${best?.id}`);
      if (best && bestSim >= threshold) retire(rec, 'retaught', `${why}: near-twin of ${best.id} (${bestSim.toFixed(2)})`);
    }
  }
  retireTwins(
    lessonsMatching('sql-advanced', (e) => !e.lab && /group[- ]?by|grouping|having/i.test(e.lesson.id + ' ' + e.lesson.title)),
    lessonsMatching('sql-data', (e) => !e.lab && /group[- ]?by|grouping|having|aggregat/i.test(e.lesson.id + ' ' + e.lesson.title)),
    'GROUP BY/HAVING is taught in sql-data', 0.6); // seat 2 measured the re-teach at >= 0.6
  retireTwins(
    lessonsMatching('git-workflow', (e) => !e.lab && /bisect/i.test(e.lesson.id + ' ' + e.lesson.title)),
    lessonsMatching('debugging-craft', (e) => !e.lab && /bisect/i.test(e.lesson.id + ' ' + e.lesson.title)),
    'bisect is taught in debugging-craft', 0.4); // the two lessons share most slugs; the lesson pair measures 0.45
  retireTwins(
    lessonsMatching('realtime-events', (e) => !e.lab && /queue|job/i.test(e.mod.id + ' ' + e.mod.title)),
    lessonsMatching('background-jobs', (e) => !e.lab),
    'job queues are taught in background-jobs', 0.35); // the module moves to 40 wholesale; the floor keeps a stub
  retireTwins(
    lessonsMatching('errors-modules', (e) => e.lesson.id === 'closures-for-encapsulation'),
    lessonsMatching('functions-deep', (e) => !e.lab),
    'closures are taught in functions-deep', 0.5); // output-two-counters, once and the stack are byte-identical

  // ---------- rule: design-spec (decision-as-spec and formula transcription) ----------
  for (const rec of records) {
    if (!DESIGN_ORDERS.has(rec.order) || rec.lessonEntry.lab) continue;
    const kind = designSpecKind(rec.ex);
    if (!kind) continue;
    const done = retire(rec, 'design-spec', kind === 'decision-as-spec' ? 'decision-as-spec: the prompt lists the rule to transcribe' : 'formula transcription: the prompt gives the formula');
    if (debug.specDebug) log(`spec ${kind} ${done ? 'retired' : `kept (${rec.protected ?? 'lesson floor'})`} ${rec.id}`);
  }

  // ---------- rule: near-duplicate drills in one lesson ----------
  const isSqlDrill = (rec) => looksSql(String(rec.ex.solution ?? ''));
  const clusters = [];
  for (const entry of lessons) {
    if (entry.lab || entry.course.order >= PROTECTED_FROM_ORDER) continue;
    // Fix-the-bug and other formatted tasks start from given code, so their short diffs look alike without being drills.
    const code = entry.items.filter((r) => r.ex.type === 'code' && !retired.has(r.id) && !r.ex.format && !/^fix-|-fix$/.test(r.id.split('/').pop()));
    if (code.length < 2) continue;
    const parent = code.map((_, i) => i);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    for (let i = 0; i < code.length; i++) for (let j = i + 1; j < code.length; j++)
      if (structSim(code[i], code[j]) >= (isSqlDrill(code[i]) || isSqlDrill(code[j]) ? SQL_NEAR_DUP_THRESHOLD : NEAR_DUP_THRESHOLD)) parent[find(j)] = find(i);
    const groups = new Map();
    code.forEach((r, i) => { const root = find(i); if (!groups.has(root)) groups.set(root, []); groups.get(root).push(r); });
    for (const members of groups.values()) {
      if (members.length < 2) continue;
      const keepCount = members.length >= 4 ? 2 : 1;
      const ranked = [...members].sort((a, b) => (b.protected ? 1 : 0) - (a.protected ? 1 : 0) || (b.ex.tests?.length ?? 0) - (a.ex.tests?.length ?? 0) || b.ex.difficulty - a.ex.difficulty || a.index - b.index);
      const kept = ranked.filter((r, i) => r.protected || i < keepCount);
      const cluster = { entry, keep: kept, retired: [] };
      for (const rec of ranked) if (!kept.includes(rec) && retire(rec, 'near-duplicate', `same structure as ${kept[0].id.split('/').pop()} in this lesson`)) cluster.retired.push(rec);
      clusters.push(cluster);
    }
  }

  // ---------- rule: systems-view lessons ----------
  for (const entry of lessons) {
    if (entry.lab || DESIGN_ORDERS.has(entry.course.order) || entry.course.order >= PROTECTED_FROM_ORDER) continue;
    if (!/systems?-view/.test(entry.lesson.id) && !/systems view/i.test(entry.lesson.title)) continue;
    const { dropped } = pickVaried(live(entry), SYSTEMS_VIEW_KEEP);
    for (const rec of dropped) retire(rec, 'systems-view', 'systems-view lesson trimmed to about 8 items; the design track teaches this in depth');
  }

  // ---------- rule: the same exported function rebuilt in a later course ----------
  // Seat 3 counted 21 functions rebuilt across the design courses (peakQps, serversNeeded, serialAvailability,
  // criticalPath, placeOrder, buildRing, percentile, ...). A later copy is retired only when the earlier course is one
  // its learners have already taken: a transitive "best after" prerequisite in shared/paths.ts (PREREQS). Warmup
  // bridges re-test earlier skills on purpose and are left alone on both sides.
  const ancestorCache = new Map();
  function ancestors(courseId) {
    if (ancestorCache.has(courseId)) return ancestorCache.get(courseId);
    const seen = new Set();
    const stack = [...(prereqs.get(courseId) ?? [])];
    while (stack.length) { const id = stack.pop(); if (seen.has(id)) continue; seen.add(id); stack.push(...(prereqs.get(id) ?? [])); }
    ancestorCache.set(courseId, seen);
    return seen;
  }
  const exporters = new Map(); // name -> earliest code records
  for (const rec of records) {
    if (rec.ex.type !== 'code') continue;
    for (const name of exportsOf(rec.ex)) { if (!exporters.has(name)) exporters.set(name, []); exporters.get(name).push(rec); }
  }
  for (const rec of records) {
    // Debugging and other formatted tasks practise a different skill; projects and interview drills recombine on purpose.
    if (rec.ex.type !== 'code' || rec.ex.format || retired.has(rec.id) || rec.lessonEntry.lesson.id === BRIDGE || (rec.order >= 47 && rec.order <= 53)) continue;
    let twin = null, best = 0;
    for (const name of exportsOf(rec.ex)) for (const other of exporters.get(name) ?? []) {
      // The earlier copy must stay live, in a teaching lesson, in the same language (a TypeScript retyping teaches types).
      if (other.order >= rec.order || !ancestors(rec.course.id).has(other.course.id) || retired.has(other.id) || other.lessonEntry.lesson.id === BRIDGE || /systems?-view/.test(other.lessonEntry.lesson.id) || other.ex.language !== rec.ex.language) continue;
      const s = Math.max(structSim(rec, other), cosine(rec, other));
      if (s > best) { best = s; twin = other; }
    }
    if (twin && best >= REIMPLEMENT_THRESHOLD) retire(rec, 'reimplemented', `rebuilds ${twin.id} from a prerequisite course (${best.toFixed(2)})`);
  }

  // ---------- rule: lab recall decks ----------
  for (const course of courses) {
    if (course.order >= PROTECTED_FROM_ORDER) continue;
    const labEntries = lessons.filter((e) => e.course === course && e.lab);
    const cards = labEntries.flatMap((e) => live(e)).filter((r) => r.ex.type === 'flashcard');
    if (cards.length <= RECALL_KEEP) continue;
    const others = labEntries.flatMap((e) => e.items).filter((r) => r.ex.type !== 'flashcard');
    const otherConcepts = new Set(others.flatMap((r) => (r.ex.skills ?? []).filter(CONCEPT)));
    const unique = (card) => {
      const covered = others.length ? Math.max(...others.map((o) => cosine(card, o))) : 0;
      const newConcept = (card.ex.skills ?? []).filter(CONCEPT).some((s) => !otherConcepts.has(s)) ? 0.5 : 0;
      return (card.ex.accept ? 10 : 0) + newConcept + (1 - covered);
    };
    const ranked = [...cards].sort((a, b) => (b.protected ? 1 : 0) - (a.protected ? 1 : 0) || unique(b) - unique(a) || a.index - b.index);
    for (const rec of ranked.slice(RECALL_KEEP)) retire(rec, 'lab-recall', `recall deck trimmed to ${RECALL_KEEP} cards; this one is the most covered elsewhere in the lab`);
  }

  // ---------- rule: lab trim in elective and design courses ----------
  for (const entry of lessons) {
    if (!entry.lab || !LAB_TRIM_ORDERS.has(entry.course.order) || entry.lesson.id === RECALL_LESSON) continue;
    const items = live(entry);
    const { dropped } = pickVaried(items, Math.min(LESSON_FLOOR, items.length));
    for (const rec of dropped) retire(rec, 'lab-trim', 'one review deck per course: lab lesson trimmed to its most varied items');
  }

  return { records, lessons, retired, fresh, unretired, unknownPinned, clusters, guardCounts, live };
}

/** The retired.json text: entries in catalog order, then pinned ids the catalog no longer has (in their old order). */
export function renderRetired(plan) {
  const out = plan.records.filter((r) => plan.retired.has(r.id)).map((r) => ({ id: r.id, ...plan.retired.get(r.id) }));
  for (const id of plan.unknownPinned) out.push({ id, ...plan.retired.get(id) });
  return '[\n' + out.map((e) => '  ' + JSON.stringify(e)).join(',\n') + '\n]\n';
}

// ---------- CLI ----------
function main() {
  const args = process.argv.slice(2);
  const flag = (name) => args.includes(name);
  const option = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
  const contentDir = path.resolve(option('--content') ?? 'content');
  const BUILD = path.resolve(option('--build') ?? path.join(contentDir, 'build'));
  const OUT = path.join(contentDir, 'retired.json');
  const BASELINE = path.join(contentDir, 'retire-baseline.json');
  const KEEP = path.join(contentDir, 'retire-keep.json');
  const OVERLAY = path.join(contentDir, 'concept-overlay.json');
  const rel = (p) => path.relative(process.cwd(), p);
  const dry = flag('--dry');
  const freshMode = flag('--fresh');
  const extend = flag('--extend');
  if (freshMode && !dry) { console.error('--fresh ignores every earlier decision, so it only runs with --dry.'); process.exit(2); }
  if (freshMode && extend) { console.error('--fresh and --extend do not combine.'); process.exit(2); }

  const courses = loadCourses(BUILD);
  if (flag('--init-baseline')) {
    if (fs.existsSync(BASELINE)) { console.error(`${rel(BASELINE)} already exists; it only changes through --extend.`); process.exit(2); }
    const ids = courses.flatMap((c) => c.modules.flatMap((m) => m.lessons.flatMap((l) => l.exercises.map((e) => e.id))));
    fs.writeFileSync(BASELINE, renderBaseline(ids));
    console.log(`Wrote ${rel(BASELINE)} (${ids.length} ids).`);
    return;
  }
  if (!freshMode && !fs.existsSync(BASELINE)) {
    console.error(`${rel(BASELINE)} is missing. Without it every exercise would look new. Restore it, or create it once with --init-baseline.`);
    process.exit(2);
  }
  const baseline = freshMode ? null : parseBaseline(readJson(BASELINE));
  const pinned = freshMode ? null : parseRetired(readJson(OUT, []));
  const keep = parseKeep(readJson(KEEP, {}));
  const overlay = readJson(OVERLAY, {});
  const keyIdeaIds = readKeyIdeaIds(path.resolve('shared/key-ideas.ts'));
  const plan = computePlan(courses, {
    prereqs: readPrereqs(path.resolve('shared/paths.ts')),
    pinned, baseline, extend, keep, keyIdeaIds, overlay,
    nearThreshold: option('--near') != null ? Number(option('--near')) : undefined,
    debug: { twins: flag('--twins'), specDebug: flag('--spec-debug') },
  });
  const { records, lessons, retired, clusters } = plan;

  // ---------- report ----------
  const perCourse = courses.map((course) => {
    const recs = records.filter((r) => r.course === course);
    const row = { order: course.order, id: course.id, total: recs.length, retired: 0 };
    for (const rule of RULES) row[rule] = 0;
    for (const r of recs) { const hit = retired.get(r.id); if (hit) { if (hit.rule in row) row[hit.rule]++; row.retired++; } }
    return row;
  });
  const shortRule = { 'exact-duplicate': 'dup', 'reimplemented': 'reimpl', 'retaught': 'retaught', 'design-spec': 'spec', 'near-duplicate': 'near', 'systems-view': 'sysview', 'lab-recall': 'recall', 'lab-trim': 'labtrim' };
  const pad = (s, n) => String(s).padEnd(n);
  const lpad = (s, n) => String(s).padStart(n);
  const header = pad('#', 4) + pad('course', 28) + lpad('total', 7) + RULES.map((r) => lpad(shortRule[r], 9)).join('') + lpad('retired', 9) + lpad('kept', 7) + lpad('%', 6);
  console.log(header);
  const totals = { total: 0, retired: 0 };
  for (const rule of RULES) totals[rule] = 0;
  for (const row of perCourse) {
    for (const k of Object.keys(totals)) totals[k] += row[k];
    console.log(pad(row.order, 4) + pad(row.id, 28) + lpad(row.total, 7) + RULES.map((r) => lpad(row[r] || '.', 9)).join('') + lpad(row.retired, 9) + lpad(row.total - row.retired, 7) + lpad(row.total ? ((100 * row.retired) / row.total).toFixed(0) : 0, 6));
  }
  console.log('-'.repeat(header.length));
  console.log(pad('', 4) + pad('TOTAL', 28) + lpad(totals.total, 7) + RULES.map((r) => lpad(totals[r], 9)).join('') + lpad(totals.retired, 9) + lpad(totals.total - totals.retired, 7) + lpad(((100 * totals.retired) / totals.total).toFixed(1), 6));
  const emptyLessons = lessons.filter((e) => plan.live(e).length === 0).length;
  console.log(`\nRetired ${totals.retired} of ${totals.total} exercises (${((100 * totals.retired) / totals.total).toFixed(1)}%). Lessons left empty: ${emptyLessons}. Near-duplicate clusters: ${clusters.length}.`);
  if (freshMode) console.log('Mode: --fresh (no guard: earlier decisions ignored, nothing written).');
  else {
    const newIds = records.filter((r) => !baseline.has(r.id)).length;
    console.log(`Mode: ${extend ? '--extend' : 'pinned'}. Pinned entries: ${pinned.size}. New since the baseline: ${newIds}${extend ? '' : ' (not considered; run --extend --dry to see what the rules would do with them)'}.`);
    console.log(`Guard protections: ${GUARD_LABELS.map((l) => `${l} ${plan.guardCounts[l]}`).join(', ')}.`);
    if (plan.unknownPinned.length) console.log(`Warning: ${plan.unknownPinned.length} pinned id(s) are not in the build (kept in the file): ${plan.unknownPinned.slice(0, 5).join(', ')}`);
    for (const id of plan.unretired) console.log(`- un-retired by ${rel(KEEP)}: ${id}`);
    for (const id of plan.fresh) { const e = retired.get(id); console.log(`+ ${id} [${e.rule}] ${e.reason}`); }
    if (plan.fresh.size) console.log(`${plan.fresh.size} new retirement(s) proposed.`);
  }

  const onlyCourse = option('--course');
  if (flag('--clusters')) {
    for (const c of clusters) {
      if (onlyCourse && c.entry.course.id !== onlyCourse) continue;
      const name = (r) => `${r.id.split('/').pop()}(${r.ex.tests?.length ?? 0}t)`;
      console.log(`${c.entry.key}: + ${c.keep.map(name).join(' ')}  - ${c.retired.map(name).join(' ') || '(floor kept the rest)'}`);
    }
  }
  const sample = option('--sample');
  if (sample) {
    const [rule, n = '12'] = sample.split(':');
    const hits = records.filter((r) => retired.get(r.id)?.rule === rule && (!onlyCourse || r.course.id === onlyCourse));
    const step = Math.max(1, Math.floor(hits.length / Number(n)));
    for (let i = 0; i < hits.length && i / step < Number(n); i += step) {
      const r = hits[i];
      console.log(`\n=== ${r.id} [${retired.get(r.id).reason}]\n${String(r.ex.prompt).slice(0, 600)}`);
      if (r.ex.solution) console.log(`--- solution\n${String(r.ex.solution).slice(0, 500)}`);
    }
  }

  if (dry) return;
  const writeIfChanged = (file, text, what) => {
    const before = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    if (before === text) console.log(`${rel(file)} is already up to date (${what}).`);
    else { fs.writeFileSync(file, text); console.log(`Wrote ${rel(file)} (${what}).`); }
  };
  writeIfChanged(OUT, renderRetired(plan), `${retired.size} entries`);
  if (extend) {
    const ids = new Set([...baseline, ...records.map((r) => r.id)]);
    writeIfChanged(BASELINE, renderBaseline(ids), `${ids.size} ids`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
